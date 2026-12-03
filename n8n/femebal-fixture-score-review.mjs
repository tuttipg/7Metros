#!/usr/bin/env node
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { pathToFileURL } from 'node:url';

const MAX_BYTES = 8 * 1024 * 1024;
const MAX_FIXTURES = 12000;
const MAX_OBSERVATIONS = 1000;
const DATA_KINDS = new Set(['synthetic', 'local_export']);
const ALLOWED_KEYS = new Set(['schemaVersion', 'dataKind', 'fixtures', 'observations']);
const OFFICIAL_HOSTS = new Set(['femebal.com', 'www.femebal.com']);
const STATUSES = ['unique_exact_context', 'ambiguous_local_fixture', 'no_exact_match', 'conflicting_public_evidence'];

function object(value, field) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error(field + ' debe ser un objeto');
  }
  return value;
}

function string(value, field) {
  if (typeof value !== 'string' || !value.trim() || value.length > 200) {
    throw new Error(field + ' debe ser texto (hasta 200 caracteres)');
  }
  return value;
}

function name(value, field) {
  const normalized = string(value, field).normalize('NFKC').trim().replace(/\s+/gu, ' ').toLowerCase();
  if (!normalized || normalized.length > 200 || /\p{C}/u.test(normalized)) {
    throw new Error(field + ' contiene caracteres no admitidos o supera 200 caracteres');
  }
  return normalized;
}

function keyPart(value, field) {
  if (typeof value !== 'string' || !/^[a-z0-9][a-z0-9_-]{0,79}$/.test(value)) {
    throw new Error(field + ' debe ser una clave canónica');
  }
  return value;
}

function calendarDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new Error('date debe ser una fecha local YYYY-MM-DD');
  }
  const utc = new Date(value);
  if (Number.isNaN(utc.valueOf()) || utc.toISOString().slice(0, 10) !== value) {
    throw new Error('date no es una fecha de calendario válida');
  }
  return value;
}

function contextFor(row) {
  const context = {
    season_key: keyPart(row.seasonKey, 'seasonKey'),
    competition_key: keyPart(row.competitionKey, 'competitionKey'),
    date: calendarDate(row.date),
    home_team_key: name(row.home, 'home'),
    away_team_key: name(row.away, 'away'),
  };
  if (context.home_team_key === context.away_team_key) {
    throw new Error('local y visitante no pueden ser el mismo equipo');
  }
  return [JSON.stringify(Object.values(context)), context];
}

function source(value, dataKind) {
  const raw = string(value, 'sourceUrl');
  if (/[\x00-\x20\x7f\\?#]/.test(raw)) throw new Error('sourceUrl contiene caracteres no admitidos');
  let url;
  try { url = new URL(raw); }
  catch { throw new Error('sourceUrl debe ser una URL pública oficial HTTPS'); }
  const knownHost = dataKind === 'synthetic'
    ? url.hostname === 'example.invalid'
    : OFFICIAL_HOSTS.has(url.hostname);
  if (url.protocol !== 'https:' || !knownHost || url.port || url.username || url.password
      || !/^\/tournament-tracker\/[A-Za-z0-9_-]+(?:=|%3D){0,2}\/?$/i.test(url.pathname)) {
    throw new Error('sourceUrl debe apuntar al TournamentTracker público, sin consultas ni credenciales');
  }
  return url.href;
}

function goals(value, field) {
  if (!Number.isSafeInteger(value) || value < 0) throw new Error(field + ' debe ser entero no negativo');
  return value;
}

function localRef(value) {
  if (typeof value !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9._:-]{0,79}$/.test(value)) {
    throw new Error('localRef debe ser una referencia local de texto, sin espacios');
  }
  return value;
}

function forRows(manifest, field, limit, processRow) {
  if (!Array.isArray(manifest[field]) || manifest[field].length > limit) {
    throw new Error(field + ': se requiere un array de hasta ' + limit + ' filas');
  }
  manifest[field].forEach((value, index) => {
    try {
      processRow(object(value, 'Fila'));
    } catch (error) {
      throw new Error(field + '[' + index + ']: ' + error.message, { cause: error });
    }
  });
}

export function reviewFixtureScores(input) {
  const manifest = object(input, 'Manifest');
  if (Object.keys(manifest).some(key => !ALLOWED_KEYS.has(key))) {
    throw new Error('Manifest contiene campos no admitidos');
  }
  if (manifest.schemaVersion !== 1 || !DATA_KINDS.has(manifest.dataKind)) {
    throw new Error('Se requiere schemaVersion 1 y dataKind synthetic o local_export');
  }

  const refs = new Set();
  const fixtureIndex = new Map();
  forRows(manifest, 'fixtures', MAX_FIXTURES, (row) => {
    const [key] = contextFor(row);
    const ref = localRef(row.localRef);
    if (refs.has(ref)) throw new Error('localRef repetida: ' + ref);
    refs.add(ref);
    if (!fixtureIndex.has(key)) fixtureIndex.set(key, []);
    fixtureIndex.get(key).push(ref);
  });

  const observations = new Map();
  forRows(manifest, 'observations', MAX_OBSERVATIONS, (row) => {
    const [key, context] = contextFor(row);
    const score = object(row.score, 'score');
    const home = goals(score.home, 'score.home');
    const away = goals(score.away, 'score.away');
    const url = source(row.sourceUrl, manifest.dataKind);
    if (!observations.has(key)) observations.set(key, { context, variants: new Map() });
    const variants = observations.get(key).variants;
    const scoreKey = home + ':' + away;
    if (!variants.has(scoreKey)) variants.set(scoreKey, { home, away, sources: new Set() });
    variants.get(scoreKey).sources.add(url);
  });

  const summary = Object.fromEntries(STATUSES.map(status => [status, 0]));
  const matches = [...observations.keys()].sort().map((key) => {
    const { context, variants } = observations.get(key);
    const candidate_local_refs = (fixtureIndex.get(key) ?? []).sort();
    const candidateCount = candidate_local_refs.length;
    const status = variants.size > 1 ? 'conflicting_public_evidence'
      : candidateCount === 1 ? 'unique_exact_context'
        : candidateCount > 1 ? 'ambiguous_local_fixture' : 'no_exact_match';
    summary[status]++;
    return {
      ...context,
      status,
      candidate_local_refs,
      observed_scores: [...variants.values()]
        .sort((a, b) => a.home - b.home || a.away - b.away)
        .map(({home, away, sources}) => ({home, away, source_urls: [...sources].sort()})),
      official_match_id: null,
      import_eligible: false,
    };
  });

  return {
    schema_version: 1,
    data_kind: manifest.dataKind,
    review_only: true,
    source_verified_by_this_tool: false,
    write_enabled: false,
    import_eligible: false,
    observation_row_count: manifest.observations.length,
    fixture_row_count: manifest.fixtures.length,
    summary,
    reviews: matches,
  };
}

export async function main(args, { stdin = process.stdin, stdout = process.stdout } = {}) {
  if (args.length !== 1 || (args[0] !== '-' && args[0].startsWith('-'))) {
    throw new Error('Uso: node n8n/femebal-fixture-score-review.mjs <manifest.json|->');
  }
  const chunks = [];
  let size = 0;
  for await (const chunk of args[0] === '-' ? stdin : createReadStream(args[0])) {
    const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    size += bytes.length;
    if (size > MAX_BYTES) throw new Error('El manifest supera 8 MiB');
    chunks.push(bytes);
  }
  const input = Buffer.concat(chunks, size);
  let manifest;
  try {
    manifest = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(input));
  } catch {
    throw new Error('El manifest debe ser JSON válido codificado en UTF-8');
  }
  const reviews = reviewFixtureScores(manifest);
  reviews.input_sha256 = createHash('sha256').update(input).digest('hex');
  stdout.write(JSON.stringify(reviews, null, 2) + '\n');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).catch((error) => {
    console.error('FEMEBAL REVISIÓN: ' + error.message);
    process.exitCode = 1;
  });
}

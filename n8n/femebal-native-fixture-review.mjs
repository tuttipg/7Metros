#!/usr/bin/env node
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { reviewFixtureScores } from './femebal-fixture-score-review.mjs';

const INPUT_KEYS = new Set(['schemaVersion','dataKind','scope','equipos','partidos','observations']);
const MAX_BYTES = 8 * 1024 * 1024;
const LIMIT = 12000;

function object(value, label) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error(label + ' debe ser un objeto');
  return value;
}

function id(value) {
  if (typeof value !== 'number' && typeof value !== 'string') return null;
  const raw = String(value);
  return /^[1-9]\d*$/.test(raw) && Number.isSafeInteger(Number(raw)) ? raw : null;
}

function text(value) {
  if (typeof value !== 'string' || value.length > 200) return null;
  const normalized = value.normalize('NFKC').trim().replace(/\s+/gu, ' ');
  return normalized && normalized.length <= 200 && !/\p{C}/u.test(normalized) ? normalized : null;
}

function scopeTuple(value) {
  const rama = text(value.rama)?.toUpperCase();
  const categoria = text(value.categoria)?.toLowerCase();
  const division = text(value.division)?.toLowerCase();
  return (rama === 'M' || rama === 'F') && categoria && division
    ? JSON.stringify([rama, categoria, division])
    : null;
}

function calendarDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(value);
  return !Number.isNaN(parsed.valueOf()) && parsed.toISOString().slice(0, 10) === value;
}

function teamRef(row, key, legacy) {
  const hasCanonical = row[key] !== null && row[key] !== undefined;
  const hasLegacy = row[legacy] !== null && row[legacy] !== undefined;
  const canonical = id(row[key]);
  const alternate = id(row[legacy]);
  if (hasCanonical && (!canonical || (hasLegacy && alternate !== canonical))) return null;
  return hasCanonical ? canonical : alternate;
}

function unambiguousTeamLabel(team, label) {
  const code = text(team.equipo_codigo)?.toUpperCase();
  return Boolean(code && /^[A-Z]$/.test(code) && (code === 'A' || label.toUpperCase().endsWith(' ' + code)));
}

function canonicalKey(value) {
  return typeof value === 'string' && /^[a-z0-9][a-z0-9_-]{0,79}$/.test(value);
}

function rows(value, label) {
  if (!Array.isArray(value) || value.length > LIMIT) throw new Error(label + ': se requiere un array de hasta ' + LIMIT + ' filas');
  return value;
}

function indexedRows(items, label) {
  const index = new Map();
  items.forEach((value, i) => {
    const row = object(value, label + '[' + i + ']');
    const key = id(row.id);
    if (!key) throw new Error(label + '[' + i + '].id inválido');
    if (index.has(key)) throw new Error(label + '.id repetido: ' + key);
    index.set(key, row);
  });
  return index;
}

export function reviewNativeFixtureExport(input) {
  const manifest = object(input, 'Entrada');
  if (Object.keys(manifest).some(k => !INPUT_KEYS.has(k))) throw new Error('Entrada contiene campos no admitidos');
  if (manifest.schemaVersion !== 1 || !['synthetic', 'local_export'].includes(manifest.dataKind)) {
    throw new Error('Se requiere schemaVersion 1 y dataKind synthetic o local_export');
  }
  const scope = object(manifest.scope, 'scope');
  const seasonId = id(scope.temporadaId);
  const requestedTuple = scopeTuple(scope);
  if (!seasonId || !requestedTuple || !canonicalKey(scope.seasonKey) || !canonicalKey(scope.competitionKey)) {
    throw new Error('scope inválido: requiere temporadaId, rama M/F, categoria, division, seasonKey y competitionKey');
  }
  if (!Array.isArray(manifest.observations) || manifest.observations.length > 1000) {
    throw new Error('observations: se requiere un array de hasta 1000 filas');
  }
  manifest.observations.forEach((value, index) => {
    const obs = object(value, 'observations[' + index + ']');
    if (obs.seasonKey !== scope.seasonKey || obs.competitionKey !== scope.competitionKey) {
      throw new Error('observations[' + index + '] no pertenece al scope elegido');
    }
  });
  const teams = indexedRows(rows(manifest.equipos, 'equipos'), 'equipos');
  const matches = indexedRows(rows(manifest.partidos, 'partidos'), 'partidos');
  const fixtures = [];
  const excluded = [];
  const exclusionCounts = {
    outside_scope: 0,
    invalid_match_season: 0,
    invalid_team_ref: 0,
    missing_team: 0,
    invalid_team_scope: 0,
    cross_scope: 0,
    ambiguous_team_label: 0,
    missing_or_equal_names: 0,
    invalid_date: 0,
  };
  function skip(local_ref, reason) {
    exclusionCounts[reason]++;
    if (reason !== 'outside_scope') excluded.push({ local_ref, reason });
  }
  for (const matchId of [...matches.keys()].sort()) {
    const match = matches.get(matchId);
    const localRef = 'partidos:' + matchId;
    const matchSeason = id(match.temporada_id);
    if (!matchSeason) { skip(localRef,'invalid_match_season'); continue; }
    if (matchSeason !== seasonId) { skip(localRef,'outside_scope'); continue; }
    const homeId = teamRef(match, 'local_equipo_id', 'local_id');
    const awayId = teamRef(match, 'visitante_equipo_id', 'visitante_id');
    if (!homeId || !awayId || homeId === awayId) { skip(localRef,'invalid_team_ref'); continue; }
    const homeTeam = teams.get(homeId);
    const awayTeam = teams.get(awayId);
    if (!homeTeam || !awayTeam) { skip(localRef,'missing_team'); continue; }

    const homeSeason = id(homeTeam.temporada_id);
    const awaySeason = id(awayTeam.temporada_id);
    const homeTuple = scopeTuple(homeTeam);
    const awayTuple = scopeTuple(awayTeam);
    if (!homeSeason || !awaySeason || !homeTuple || !awayTuple) { skip(localRef,'invalid_team_scope'); continue; }
    if (homeSeason !== seasonId || awaySeason !== seasonId || homeTuple !== awayTuple) { skip(localRef,'cross_scope'); continue; }
    if (homeTuple !== requestedTuple) { skip(localRef,'outside_scope'); continue; }
    const home = text(homeTeam.nombre_femebal);
    const away = text(awayTeam.nombre_femebal);
    if (!home || !away || home.toLowerCase() === away.toLowerCase()) { skip(localRef,'missing_or_equal_names'); continue; }
    if (!unambiguousTeamLabel(homeTeam, home) || !unambiguousTeamLabel(awayTeam, away)) {
      skip(localRef,'ambiguous_team_label'); continue;
    }
    if (!calendarDate(match.fecha)) { skip(localRef,'invalid_date'); continue; }

    fixtures.push({localRef, seasonKey: scope.seasonKey, competitionKey: scope.competitionKey, date: match.fecha, home, away});
  }

  const summary = reviewFixtureScores({
    schemaVersion: 1,
    dataKind: manifest.dataKind,
    fixtures,
    observations: manifest.observations,
  });
  return {
    ...summary,
    adapter: {
      verdict: excluded.length > 0 ? 'incomplete_local_export'
        : fixtures.length > 0 ? 'converted_for_review_only' : 'no_rows_in_selected_scope',
      local_matches_read: matches.size,
      fixture_rows_converted: fixtures.length,
      excluded_counts: exclusionCounts,
      excluded_for_review: excluded,
    },
  };
}

export async function main(args, { stdin = process.stdin, stdout = process.stdout } = {}) {
  if (args.length !== 1 || (args[0] !== '-' && args[0].startsWith('-'))) {
    throw new Error('Uso: node n8n/femebal-native-fixture-review.mjs <local-review.json|->');
  }
  const chunks = [];
  let size = 0;
  for await (const chunk of args[0] === '-' ? stdin : createReadStream(args[0])) {
    const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    size += bytes.length;
    if (size > MAX_BYTES) throw new Error('La entrada supera 8 MiB');
    chunks.push(bytes);
  }
  const input = Buffer.concat(chunks, size);
  let payload;
  try { payload = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(input)); }
  catch { throw new Error('La entrada debe ser JSON válido codificado en UTF-8'); }
  const report = reviewNativeFixtureExport(payload);
  report.input_sha256 = createHash('sha256').update(input).digest('hex');
  stdout.write(JSON.stringify(report, null, 2) + '\n');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).catch((error) => {
    console.error('7METROS REVISIÓN: ' + error.message);
    process.exitCode = 1;
  });
}

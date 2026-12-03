import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const STATUS = [
  'missing',
  'invalid_url',
  'http_url',
  'not_observed',
  'observed_load_error',
  'observed_loaded',
  'conflicting_observations',
];

function requireObject(row, label) {
  if (!row || typeof row !== 'object' || Array.isArray(row)) {
    throw new TypeError(label + ' debe ser un objeto');
  }
}

function positiveId(raw, label) {
  const id = typeof raw === 'string' && /^[1-9]\d*$/.test(raw) ? Number(raw) : raw;
  if (typeof id !== 'number' || !Number.isSafeInteger(id) || id < 1) {
    throw new TypeError(label + ' debe ser un ID entero positivo');
  }
  return id;
}

function rawLogo(row, label) {
  if (row.logo_url == null) return '';
  if (typeof row.logo_url !== 'string') {
    throw new TypeError(label + '.logo_url debe ser texto o null');
  }
  return row.logo_url.trim();
}

function classifyUrl(raw) {
  if (!raw) return { status: 'missing' };
  if (!/^https?:\/\/[^/]/i.test(raw) || /[\u0000-\u001f\u007f\\]/.test(raw)) {
    return { status: 'invalid_url' };
  }
  try {
    const url = new URL(raw);
    if (!url.hostname || url.username || url.password) return { status: 'invalid_url' };
    // Do not echo URLs or their query strings. The club ID locates the row in the export.
    return {
      status: url.protocol === 'https:' ? 'not_observed' : 'http_url',
      host: url.hostname,
      fingerprint_sha256: createHash('sha256').update(raw).digest('hex'),
    };
  } catch {
    return { status: 'invalid_url' };
  }
}

// Exact configured URL matches; do not infer the image, attribution, or a replacement.
export function sharedLogoUrlGroups(rows) {
  const groups = new Map();
  for (const row of rows) {
    const fingerprint = row.fingerprint_sha256;
    if (typeof fingerprint !== 'string' || !/^[a-f0-9]{64}$/.test(fingerprint)
      || row.status === 'missing' || row.status === 'invalid_url') continue;
    if (!groups.has(fingerprint)) groups.set(fingerprint, []);
    groups.get(fingerprint).push(row.id);
  }
  return [...groups.values()].filter(ids => ids.length > 1)
    .map(ids => ids.sort((a, b) => a - b)).sort((a, b) => a[0] - b[0]);
}

export function auditClubLogos(clubs, observations = []) {
  if (!Array.isArray(clubs) || !Array.isArray(observations)) {
    throw new TypeError('Los clubes y las observaciones deben ser arrays JSON');
  }
  const current = new Map();
  for (const [i, row] of clubs.entries()) {
    const label = 'clubes[' + i + ']';
    requireObject(row, label);
    const id = positiveId(row.id, label + '.id');
    if (current.has(id)) throw new TypeError(label + ' repite un ID de club');
    if (typeof row.nombre !== 'string' || !row.nombre.trim()) {
      throw new TypeError(label + '.nombre debe ser texto no vacío');
    }
    const raw = rawLogo(row, label);
    current.set(id, { id, nombre: row.nombre.trim(), raw, summary: classifyUrl(raw), evidence: [] });
  }

  let staleObservations = 0;
  let unknownClubObservations = 0;
  for (const [i, row] of observations.entries()) {
    const label = 'observaciones[' + i + ']';
    requireObject(row, label);
    const id = positiveId(row.club_id, label + '.club_id');
    const raw = rawLogo(row, label);
    if (!raw || !['loaded', 'load_error'].includes(row.outcome)) {
      throw new TypeError(label + ' requiere logo_url y outcome loaded o load_error');
    }
    if (typeof row.observed_at !== 'string'
      || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(row.observed_at)
      || !Number.isFinite(Date.parse(row.observed_at))
      || new Date(row.observed_at).toISOString() !== row.observed_at) {
      throw new TypeError(label + '.observed_at debe usar fecha UTC ISO con milisegundos');
    }
    if (typeof row.evidence_ref !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9._-]{0,79}$/.test(row.evidence_ref)) {
      throw new TypeError(label + '.evidence_ref debe ser un identificador opaco');
    }
    const club = current.get(id);
    if (!club) {
      unknownClubObservations++;
    } else if (raw !== club.raw || !club.summary.host) {
      staleObservations++;
    } else {
      club.evidence.push({ outcome: row.outcome, observed_at: row.observed_at, evidence_ref: row.evidence_ref });
    }
  }

  const counts = Object.fromEntries(STATUS.map(status => [status, 0]));
  const rows = [...current.values()].sort((a, b) => a.id - b.id).map(club => {
    const { status: urlStatus, ...urlMetadata } = club.summary;
    const stableKey = item => item.observed_at + '\0' + item.evidence_ref + '\0' + item.outcome;
    const deduplicated = new Map(club.evidence.map(item => [stableKey(item), item]));
    const evidence = [...deduplicated.keys()].sort().map(key => deduplicated.get(key));
    const outcomes = new Set(evidence.map(item => item.outcome));
    const observation = outcomes.size > 1 ? 'conflicting' : [...outcomes][0] ?? 'none';
    // Keep HTTP and malformed URLs independent of browser behavior: a Chrome upgrade
    // or cache hit doesn't turn an HTTP source into a verified HTTPS source.
    const status = urlStatus !== 'not_observed' ? urlStatus
      : observation === 'conflicting' ? 'conflicting_observations'
      : observation === 'loaded' ? 'observed_loaded'
      : observation === 'load_error' ? 'observed_load_error' : 'not_observed';
    counts[status]++;
    return { id: club.id, nombre: club.nombre, status, observation, ...urlMetadata, evidence };
  });

  return {
    mode: 'offline_no_writes',
    total: rows.length,
    counts,
    shared_configured_url_groups: sharedLogoUrlGroups(rows),
    ignored_observations: { stale_or_ineligible_url: staleObservations, unknown_club: unknownClubObservations },
    rows,
  };
}

export async function runClubLogoAudit(args, read = path => readFile(path, 'utf8')) {
  if (!Array.isArray(args) || args.length < 1 || args.length > 2 || args.some(arg => !arg || arg.startsWith('--'))) {
    throw new Error('Uso: node club-logo-audit.mjs clubes.json [observaciones.json]');
  }
  const inputs = await Promise.all(args.map(async path => JSON.parse(await read(path))));
  return JSON.stringify(auditClubLogos(...inputs), null, 2) + '\n';
}

if (process.argv[1] && import.meta.url.startsWith('file:')
    && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  try {
    process.stdout.write(await runClubLogoAudit(process.argv.slice(2)));
  } catch (error) {
    process.stderr.write('Auditoría de escudos: ' + error.message + '\n');
    process.exitCode = 1;
  }
}

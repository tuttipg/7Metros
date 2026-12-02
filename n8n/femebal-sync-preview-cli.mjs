#!/usr/bin/env node
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { pathToFileURL } from 'node:url';
import {
  buildMatchResultPreviewDryRun,
  buildClubLogoPreviewDryRun,
  buildIntegrationBatchPreview,
} from './femebal-sync-preview-core.mjs';

const MAX_BYTES = 4 * 1024 * 1024;
const MAX_ROWS_PER_KIND = 1000;
const DATA_KINDS = new Set(['synthetic', 'local_export']);
const INPUT_KEYS = new Set(['schemaVersion', 'dataKind', 'results', 'logos']);

function requireObject(value, label) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error(label + ' debe ser un objeto');
  }
  return value;
}

function canonicalId(value, label) {
  if (typeof value !== 'number' && typeof value !== 'string') {
    throw new Error(label + ' debe ser un ID entero positivo');
  }
  const id = String(value).trim();
  if (!/^[1-9]\d*$/.test(id) || !Number.isSafeInteger(Number(id))) {
    throw new Error(label + ' debe ser un ID entero positivo seguro');
  }
  return id;
}

function sameId(actual, expected, label) {
  const id = canonicalId(actual, label);
  if (id !== expected) throw new Error(label + ' no coincide con el registro');
}

function oneRowPerId(seenIds, id, label) {
  if (seenIds.has(id)) throw new Error(label + ' repetido en el lote: ' + id);
  seenIds.add(id);
}

function rows(manifest, key) {
  const items = manifest[key];
  if (!Array.isArray(items) || items.length > MAX_ROWS_PER_KIND) {
    throw new Error(key + ': se requiere un array de hasta ' + MAX_ROWS_PER_KIND + ' registros');
  }
  return items;
}

function rowError(group, index, error) {
  return new Error(group + '[' + index + ']: ' + error.message, { cause: error });
}

export function previewManifest(manifest) {
  requireObject(manifest, 'Manifest');
  if (Object.keys(manifest).some((key) => !INPUT_KEYS.has(key))) {
    throw new Error('Manifest contiene campos no admitidos');
  }
  if (manifest.schemaVersion !== 1) throw new Error('schemaVersion debe ser 1');
  if (!DATA_KINDS.has(manifest.dataKind)) {
    throw new Error('dataKind debe ser synthetic o local_export');
  }
  const resultRows = rows(manifest, 'results');
  const logoRows = rows(manifest, 'logos');
  const internalMatches = new Set();
  const officialMatches = new Set();
  const internalClubs = new Set();
  const officialClubs = new Set();
  const resultPreviews = resultRows.map((value, index) => {
    try {
      const row = requireObject(value, 'Registro');
      const internal = requireObject(row.internalMatch, 'internalMatch');
      const map = requireObject(row.idMap, 'idMap');
      const finding = requireObject(row.finding, 'finding');
      const internalId = canonicalId(internal.partidoId, 'internalMatch.partidoId');
      sameId(map.partidoId, internalId, 'idMap.partidoId');
      oneRowPerId(internalMatches, internalId, 'partidoId interno');
      if (finding.matchId !== null && finding.matchId !== undefined && finding.matchId !== '') {
        const officialId = canonicalId(finding.matchId, 'finding.matchId');
        sameId(map.matchId, officialId, 'idMap.matchId');
        oneRowPerId(officialMatches, officialId, 'matchId oficial');
      }
      return buildMatchResultPreviewDryRun(row);
    } catch (error) {
      throw rowError('results', index, error);
    }
  });
  const logoPreviews = logoRows.map((value, index) => {
    try {
      const row = requireObject(value, 'Registro');
      const preview = buildClubLogoPreviewDryRun(row);
      oneRowPerId(internalClubs, preview.internalClubId, 'clubId interno');
      oneRowPerId(officialClubs, preview.femebalClubId, 'clubId oficial');
      return preview;
    } catch (error) {
      throw rowError('logos', index, error);
    }
  });

  return {
    schema_version: 1,
    data_kind: manifest.dataKind,
    source_verified_by_this_tool: false,
    ...buildIntegrationBatchPreview({ resultPreviews, logoPreviews }),
    results: resultPreviews,
    logos: logoPreviews,
  };
}

export async function main(args, { stdin = process.stdin, stdout = process.stdout } = {}) {
  if (args.length !== 1 || (args[0] !== '-' && args[0].startsWith('-'))) {
    throw new Error('Uso: node n8n/femebal-sync-preview-cli.mjs <manifest.json|->');
  }
  const stream = args[0] === '-' ? stdin : createReadStream(args[0]);
  const chunks = [];
  let size = 0;
  for await (const chunk of stream) {
    const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    size += bytes.length;
    if (size > MAX_BYTES) throw new Error('El manifest supera 4 MiB');
    chunks.push(bytes);
  }

  const input = Buffer.concat(chunks, size);
  let manifest;
  try {
    // Accept the UTF-8 BOM commonly emitted by Windows PowerShell.
    manifest = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(input));
  } catch {
    throw new Error('El manifest debe ser JSON válido codificado en UTF-8');
  }

  const preview = previewManifest(manifest);
  preview.input_sha256 = createHash('sha256').update(input).digest('hex');
  stdout.write(JSON.stringify(preview, null, 2) + '\n');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).catch((error) => {
    console.error('FEMEBAL DRY RUN: ' + error.message);
    process.exitCode = 1;
  });
}

// Check the two already documented public PDFs, without parsing player sections.
import { createHash } from 'node:crypto';
import { readFileSync, statSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const schedule = JSON.parse(readFileSync(new URL(
  './fixtures/femebal-clausura-fecha-15-primera-femenina-schedule-review.json', import.meta.url
), 'utf8'));
const scores = JSON.parse(readFileSync(new URL(
  './fixtures/femebal-clausura-fecha-15-primera-femenina-public-score-observations.json', import.meta.url
), 'utf8'));
const verified = new Map([
  ['3d54ee473ea50ae1bfa0c268bf9e687cbd05da3d9163abf6f1aa9ecea7f62e96', {
    url: 'https://djfhz848yeeat.cloudfront.net/pdf_planillas/a/e/d/aedb92f9c9d6a993.pdf',
    time: '18:00', verifiedHomeGoals: 24, verifiedAwayGoals: 31, home: 'C.A. Temperley', away: 'A.A. Argentinos Juniors B',
    pdfHome: 'C.A. Temperley', pdfAway: 'A.A. Argentinos Juniors',
  }],
  ['cc48635fbbcf0c6948b640a18927f184f3be83a63bd68f6c9a81b94ae274857b', {
    url: 'https://djfhz848yeeat.cloudfront.net/pdf_planillas/b/0/6/b068b0d0da66fce6.pdf',
    time: '19:45', verifiedHomeGoals: 21, verifiedAwayGoals: 25, home: 'S.A.G. Villa Ballester B', away: 'S.E.C.L.A.',
    pdfHome: 'S.A.G. Villa Ballester B', pdfAway: 'S.E.C.L.A.',
  }],
]);
// These are recorded sample links, not a fresh PDF verification or match IDs.
export function documentedHeaderSamples() {
  return [...verified].map(([sha256, item]) => ({ sha256, ...item }));
}

const norm = label => label.normalize('NFKC').replace(/\s+/g, ' ').trim();
const metadata = /\b(20\d{2}-\d{2}-\d{2})\s+((?:[01]\d|2[0-3]):[0-5]\d):00\s+Mayores\s*-\s*1º División\s{2,}(\d{1,3})\s*$/u;

export function reviewHeader(text, sha) {
  const expected = verified.get(sha);
  if (!expected || typeof text !== 'string') throw new Error('Fuera de la muestra de PDFs verificados');
  const [fixture] = schedule.fixtures.filter(f => f.home === expected.home && f.away === expected.away && f.time === expected.time);
  const [observation] = scores.observations.filter(f => f.home === expected.home && f.away === expected.away && f.date === fixture?.date);
  if (!fixture || !observation) throw new Error('Falta la fila de programación o de marcador');
  const lines = text.split(/\r?\n/);
  const meta = lines.map(line => line.match(metadata)).filter(Boolean);
  const matchingScoreRows = lines.map(line => line.trim().split(/\s{2,}/)).filter(cells =>
    cells.length === 4 && norm(cells[0]) === expected.pdfHome && norm(cells[2]) === expected.pdfAway &&
    /^\d{1,3}$/.test(cells[1]) && /^\d{1,3}$/.test(cells[3]));
  if (meta.length !== 1 || matchingScoreRows.length !== 1) throw new Error('Encabezado no único o incompleto');
  const [, date, time, printedNumber] = meta[0];
  const [, home, , away] = matchingScoreRows[0];
  if (date !== fixture.date || time !== fixture.time || printedNumber !== '15' ||
      Number(home) !== observation.score.home || Number(away) !== observation.score.away) {
    throw new Error('La planilla no coincide con el calendario y marcador relevados');
  }
  return {
    status: 'PUBLIC_PLANILLA_HEADER_REVIEW_ONLY', import_eligible: false, write_enabled: false,
    source_pdf: expected.url, source_sha256: sha,
    date, time, category: 'Mayores', division: '1º División',
    home: expected.pdfHome, away: expected.pdfAway,
    score: { home: Number(home), away: Number(away) },
    printed_match_number: printedNumber, printed_number_is_match_identity: false,
    tracker_home: fixture.home, tracker_away: fixture.away,
  };
}

function run(file) {
  const stat = statSync(file);
  if (!stat.isFile() || stat.size > 1024 * 1024) throw new Error('Se requiere una planilla local de hasta 1 MiB');
  const pdf = readFileSync(file);
  const sha = createHash('sha256').update(pdf).digest('hex');
  if (!verified.has(sha)) throw new Error('El archivo no tiene el SHA-256 de una de las dos planillas verificadas');
  const crop = execFileSync('pdftotext', [
    '-f', '1', '-l', '1', '-r', '72', '-x', '0', '-y', '0', '-W', '610', '-H', '158', '-layout', '-', '-',
  ], { input: pdf, encoding: 'utf8', maxBuffer: 256 * 1024, timeout: 15000 });
  process.stdout.write(JSON.stringify(reviewHeader(crop, sha), null, 2) + '\n');
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    if (process.argv.length !== 3) throw new Error('Uso: node n8n/femebal-fecha15-planilla-header-review.mjs <planilla-local.pdf>');
    run(process.argv[2]);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 2;
  }
}

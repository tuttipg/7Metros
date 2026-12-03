import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { loadReviewEvidence, reviewCrossEvidence } from './femebal-fecha15-cross-evidence.mjs';

const input = loadReviewEvidence();
const report = reviewCrossEvidence(input);
const cli = new URL('./femebal-fecha15-cross-evidence.mjs', import.meta.url);
const run = args => spawnSync(process.execPath, [fileURLToPath(cli), ...args], { encoding: 'utf8' });
const ok = run([]);
assert.deepEqual([ok.status, ok.stdout], [0, report]);
const unsupported = run(['--write']);
assert.equal(unsupported.status, 2);
assert.equal(unsupported.stdout, '');
assert.match(report, /no habilita importación ni escritura/);
assert.match(report, /Sin IDs oficiales de partido o equipo/);
assert.match(report, /No se volvieron a abrir ni verificar los PDFs/);
const lines = report.split('\n').filter(line => /^\d\d:\d\d ·/.test(line));
assert.deepEqual(lines.map(line => line.match(/(\d+–\d+)/)[1]), ['24–31', '21–25', '32–26', '32–28', '25–22', '20–33', '39–23', '35–18']);
assert.match(lines[0], /Temperley \(equipos:760 \[A\*\]\).*Argentinos Juniors B \(equipos:757 \[B\]\)/);
assert.deepEqual(lines.map(line => line.endsWith('cotejo documentado')), [true, true, false, false, false, false, false, false]);

function reject(edit, message) {
  const bad = structuredClone(input);
  edit(bad);
  assert.throws(() => reviewCrossEvidence(bad), message);
}
reject(e => { e.candidates.teams.pop(); }, /Paquete de candidatos/);
reject(e => { e.candidates.teams[1][1] = e.candidates.teams[0][1]; }, /Candidato duplicado/);
reject(e => { e.candidates.teams[1][0] = e.candidates.teams[0][0]; }, /Candidato duplicado/);
reject(e => { e.candidates.teams[1][2] = 'A'; }, /código en conflicto/);
reject(e => { e.candidates.teams[0][0] = 'Otro club'; }, /sin candidato/);
reject(e => { e.schedule.fixtures[7].away = e.schedule.fixtures[0].away; }, /repetida/);
reject(e => { e.candidates.import_eligible = true; }, /Paquete de candidatos/);
reject(e => { e.schedule.official_match_ids_verified = true; }, /alcance/);
reject(e => { e.scores.observations[7] = e.scores.observations[0]; }, /duplicada/);
reject(e => {
  const row = e.scores.observations[0];
  [row.home, row.away] = [row.away, row.home];
}, /orden local–visitante/);
reject(e => { e.scores.observations[0].score.away++; }, /encabezado documentado/);
reject(e => { e.headers[0].time = '21:00'; }, /hora del encabezado/);
reject(e => { e.headers[1].sha256 = e.headers[0].sha256; }, /Encabezado documentado duplicado/);
reject(e => { e.headers[1].home = 'Otro club'; }, /sin un cruce exacto/);
console.log('Fecha 15: cruce offline de calendario, marcadores, candidatos y encabezados OK');

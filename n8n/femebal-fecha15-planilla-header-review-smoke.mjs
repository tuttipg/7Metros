import assert from 'node:assert/strict';
import { reviewHeader } from './femebal-fecha15-planilla-header-review.mjs';

const hash1 = '3d54ee473ea50ae1bfa0c268bf9e687cbd05da3d9163abf6f1aa9ecea7f62e96';
const hash2 = 'cc48635fbbcf0c6948b640a18927f184f3be83a63bd68f6c9a81b94ae274857b';
const meta = time => `2026-11-21    ${time}:00    Mayores - 1º División    15`;
const score1 = 'C.A. Temperley       24       A.A. Argentinos Juniors      31';
const score2 = 'S.A.G. Villa Ballester B       21       S.E.C.L.A.      25';
const a = reviewHeader(meta('18:00') + '\n' + score1 + '\nPersona ficticia fuera del marcador', hash1);
const b = reviewHeader(meta('19:45') + '\n' + score2, hash2);
assert.deepEqual(a.score, { home: 24, away: 31 });
assert.deepEqual(b.score, { home: 21, away: 25 });
assert.equal(a.tracker_away, a.away + ' B');
assert.equal(b.tracker_home, b.home);
assert.equal(a.printed_match_number, b.printed_match_number);
assert.notEqual(a.source_sha256, b.source_sha256);
for (const result of [a, b]) {
  assert.equal(result.printed_number_is_match_identity, false);
  assert.equal(result.write_enabled, false);
  assert.equal(result.import_eligible, false);
  assert.doesNotMatch(JSON.stringify(result), /Persona ficticia/);
}
assert.throws(() => reviewHeader(meta('18:00') + '\n' + score1, hash2), /no único/);
assert.throws(() => reviewHeader(meta('18:00') + '\n' + score1, 'f'.repeat(64)), /Fuera de la muestra/);
assert.throws(() => reviewHeader(meta('18:01') + '\n' + score1, hash1), /no coincide/);
assert.throws(() => reviewHeader(meta('18:00') + '\n' + score1.replace('31', '30'), hash1), /no coincide/);
assert.throws(() => reviewHeader(meta('18:00') + '\n' + score1 + '\n' + score1, hash1), /no único/);
console.log('Fecha 15: comprobación de encabezados sin leer jugadores ni inferir identidad.');

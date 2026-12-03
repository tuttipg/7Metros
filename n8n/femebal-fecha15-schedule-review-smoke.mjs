import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { reviewSchedule } from './femebal-fecha15-schedule-review.mjs';

const load = name => JSON.parse(readFileSync(new URL('./fixtures/' + name, import.meta.url), 'utf8'));
const { observations } = load('femebal-clausura-fecha-15-primera-femenina-public-score-observations.json');
const expected = load('femebal-clausura-fecha-15-primera-femenina-schedule-review.json');
const pages = Array.from({ length: 17 }, (_, i) => i === 0 ? ['21 de noviembre de 2026'] : []);
for (const row of expected.fixtures) {
  pages[row.schedule_page - 1].push(
    ['Mayores', '1º Division', row.time, 'F', row.pdf_home, row.pdf_away, 'PERSONA NO PUBLICAR'].join('    ')
  );
}
const text = pages.map(lines => lines.join('\n')).join('\f');
const result = reviewSchedule(text, observations);
assert.deepEqual(result, expected);
assert.equal(result.fixtures.length, 8);
assert.equal(result.fixtures.filter(r => /suffix/.test(r.pdf_home_comparison + r.pdf_away_comparison)).length, 5);
assert.ok(!JSON.stringify(result).includes('PERSONA NO PUBLICAR'));
assert.ok(result.fixtures.every(row => !('score' in row) && !('match_id' in row)));
assert.equal(result.import_eligible, false);
assert.equal(result.write_enabled, false);
assert.throws(() => reviewSchedule(text.replace('21 de noviembre', '22 de noviembre'), observations), /fecha/);
assert.throws(() => reviewSchedule(text.replace('18:00', '24:00'), observations), /hora/);
assert.throws(() => reviewSchedule(text.replace('C.A. Temperley', 'Otro club'), observations), /fila única/);
assert.throws(() => reviewSchedule(text, [observations[0], observations[0], ...observations.slice(2)]), /fila única/);
assert.throws(() => reviewSchedule(text, [{ ...observations[0], home: observations[0].away, away: observations[0].home }, ...observations.slice(1)]), /fila única/);
console.log('Fecha 15: fila única, localía, horario, sufijos y salida sin datos de árbitros ni importación.');

import assert from 'node:assert/strict';
import { readMatchListFilters, withMatchListFilters } from './match-list-query.mjs';
assert.deepEqual(readMatchListFilters('?estado=sin-resultado&club=24&orden=asc'), {
  status: 'Sin resultado', club: '24', order: 'asc',
});
for (const bad of ['?estado=__proto__&club=1e2&orden=invalido', '?club=01', '?club=9007199254740992',
  '?estado=programados&estado=finalizados&club=1&club=2&orden=asc&orden=desc']) {
  assert.deepEqual(readMatchListFilters(bad), { status: '', club: '', order: 'desc' });
}
const initial = 'https://example.test/partidos.html?rama=F&other=present#calendario';
const result = withMatchListFilters(initial, { status: 'Programado', club: '12', order: 'asc' },
  { rama: 'M', division: 'LHC Hipotecario', categoria: 'Mayores' });
assert.equal(result.searchParams.get('other'), 'present');
assert.equal(result.searchParams.get('rama'), 'M');
assert.equal(result.searchParams.get('division'), 'LHC Hipotecario');
assert.equal(result.hash, '#calendario');
assert.deepEqual(readMatchListFilters(result.search), { status: 'Programado', club: '12', order: 'asc' });
const reset = withMatchListFilters(result.href, { status: '', club: '', order: 'desc' });
for (const key of ['estado', 'orden', 'club']) assert.equal(reset.searchParams.has(key), false);
assert.equal(reset.searchParams.get('rama'), 'M');
console.log('Match-list shareable filters: OK');

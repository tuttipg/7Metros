import assert from 'node:assert/strict';
import { matchDetailHref, matchListBackHref, readMatchListFilters, withMatchListFilters } from './match-list-query.mjs';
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
const scope = { rama: 'F', categoria: 'Mayores', division: 'LHC Hipotecario' };
const origin = 'https://example.test/site/partidos.html?debug=1';
const selected = { status: 'Finalizado', club: '24', order: 'asc' };
const detail = new URL(matchDetailHref(42, selected, scope, origin), origin);
assert.equal(detail.pathname, '/site/partido.html');
assert.equal(detail.searchParams.get('id'), '42');
assert.equal(detail.searchParams.has('debug'), false);
const list = new URL(matchListBackHref(detail.href + '&team=7&next=https://example.org#top', scope), origin);
assert.equal(list.pathname, '/site/partidos.html');
assert.equal(list.hash, '');
assert.deepEqual(Object.fromEntries(list.searchParams), {
  estado: 'finalizados', club: '24', orden: 'asc', ...scope,
});
assert.equal(matchListBackHref('https://example.test/partido.html?id=42&club=1&club=2'), 'partidos.html');
console.log('Match-list shareable filters: OK');

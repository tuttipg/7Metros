import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import fixture from './fixtures/femebal-native-fixture-review-synthetic.json' with {type: 'json'};
import { reviewNativeFixtureExport } from './femebal-native-fixture-review.mjs';

const entry = fileURLToPath(new URL('./femebal-native-fixture-review.mjs', import.meta.url));
const run = input => spawnSync(process.execPath, [entry,'-'], {input,encoding:'utf8'});
const payload = JSON.stringify(fixture);
const result = run(payload);
assert.equal(result.status,0,result.stderr);
const report = JSON.parse(result.stdout);
assert.equal(report.input_sha256,createHash('sha256').update(payload).digest('hex'));
assert.equal(report.adapter.verdict,'incomplete_local_export');
assert.equal(report.adapter.local_matches_read,13);
assert.equal(report.adapter.fixture_rows_converted,2);
assert.deepEqual(report.adapter.excluded_counts,{
  outside_scope:2,
  invalid_match_season:1,
  invalid_team_ref:1,
  missing_team:1,
  invalid_team_scope:1,
  cross_scope:2,
  ambiguous_team_label:1,
  missing_or_equal_names:1,
  invalid_date:1,
});
assert.equal(report.adapter.excluded_for_review.length,9);
assert.equal(report.reviews[0].status,'unique_exact_context');
assert.deepEqual(report.reviews[0].candidate_local_refs,['partidos:101']);
assert.equal(report.reviews[0].official_match_id,null);
assert.equal(report.reviews[0].import_eligible,false);
assert.equal(report.review_only,true);
assert.equal(report.write_enabled,false);
assert.equal(report.import_eligible,false);

const clean = {...fixture,partidos:fixture.partidos.filter(r => [101,102,110,112].includes(r.id))};
assert.equal(reviewNativeFixtureExport(clean).adapter.verdict,'converted_for_review_only');
assert.equal(reviewNativeFixtureExport({...clean,partidos:clean.partidos.filter(r => r.id===102)}).adapter.verdict,'no_rows_in_selected_scope');
const duplicatedFixture={...clean,partidos:[...clean.partidos,{...clean.partidos[0],id:114}]};
assert.deepEqual(reviewNativeFixtureExport(duplicatedFixture).reviews[0].candidate_local_refs,['partidos:101','partidos:114']);
assert.equal(reviewNativeFixtureExport(duplicatedFixture).reviews[0].status,'ambiguous_local_fixture');

const reordered = {...fixture, equipos:fixture.equipos.toReversed(),partidos:fixture.partidos.toReversed()};
assert.deepEqual(reviewNativeFixtureExport(fixture),reviewNativeFixtureExport(reordered));
assert.equal(run('\uFEFF'+payload).status,0);
const bad = (input, expected) => {
  const r = run(input);
  assert.equal(r.status,1,r.stderr);
  assert.equal(r.stdout,'');
  assert.match(r.stderr,expected);
};
bad('not JSON',/JSON válido/);
bad(JSON.stringify({...fixture,jugadores:[{}]}),/campos no admitidos/);
bad(JSON.stringify({...fixture,scope:{...fixture.scope,division:''}}),/scope inválido/);
bad(JSON.stringify({...fixture,equipos:[...fixture.equipos,{...fixture.equipos[0],id:'100'}]}),/equipos.id repetido/);
bad(JSON.stringify({...fixture,partidos:[...fixture.partidos,fixture.partidos[0]]}),/partidos.id repetido/);
bad(JSON.stringify({...fixture,observations:[{...fixture.observations[0],competitionKey:'otro'}]}),/no pertenece al scope/);
console.log('✓ Adaptador nativo de fixture: cruces, alcance, exclusiones, evidencia por contexto, sin importación.');

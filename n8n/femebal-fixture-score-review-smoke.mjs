import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import fixture from './fixtures/femebal-fixture-score-review-synthetic.json' with { type: 'json' };
import { reviewFixtureScores } from './femebal-fixture-score-review.mjs';

const entry = fileURLToPath(new URL('./femebal-fixture-score-review.mjs', import.meta.url));
const run = input => spawnSync(process.execPath, [entry, '-'], { input, encoding: 'utf8' });
const serialized = JSON.stringify(fixture);
const result = run(serialized);
assert.equal(result.status, 0, result.stderr);
assert.equal(result.stderr, '');
const report = JSON.parse(result.stdout);
assert.equal(report.input_sha256, createHash('sha256').update(serialized).digest('hex'));
assert.equal(report.review_only, true);
assert.equal(report.import_eligible, false);
assert.equal(report.write_enabled, false);
assert.equal(report.source_verified_by_this_tool, false);
assert.equal(report.observation_row_count, 6);
assert.equal(report.reviews.length, 4);
assert.deepEqual(report.summary, {
  unique_exact_context: 1,
  ambiguous_local_fixture: 1,
  no_exact_match: 1,
  conflicting_public_evidence: 1,
});
const byStatus = Object.fromEntries(report.reviews.map(rev => [rev.status,rev]));
assert.deepEqual(byStatus.unique_exact_context.candidate_local_refs, ['fixture-example-1']);
assert.equal(byStatus.unique_exact_context.observed_scores[0].source_urls.length, 1);
assert.deepEqual(byStatus.ambiguous_local_fixture.candidate_local_refs, ['fixture-example-2','fixture-example-3']);
assert.deepEqual(byStatus.no_exact_match.candidate_local_refs, []);
assert.deepEqual(byStatus.conflicting_public_evidence.observed_scores.map(x => x.home), [20,22]);
for (const rev of report.reviews) {
  assert.equal(rev.official_match_id, null);
  assert.equal(rev.import_eligible, false);
}
const reordered = { ...fixture, fixtures: fixture.fixtures.toReversed(), observations: fixture.observations.toReversed() };
assert.deepEqual(reviewFixtureScores(fixture), reviewFixtureScores(reordered));
assert.equal(run('\uFEFF' + serialized).status, 0);

function fail(input, expected) {
  const result = run(input);
  assert.equal(result.status, 1, result.stderr);
  assert.equal(result.stdout, '');
  assert.match(result.stderr, expected);
}
const modify = (fn) => {
  const input = structuredClone(fixture);
  fn(input);
  return input;
};
const failFixture = (fn, expected) => fail(JSON.stringify(modify(fn)), expected);

fail('not JSON', /JSON válido/);
fail(Buffer.from([0xff]), /UTF-8/);
fail(Buffer.alloc(8 * 1024 * 1024 + 1, 32), /supera 8 MiB/);
failFixture(m => { m.write_enabled = true; }, /campos no admitidos/);
failFixture(m => { m.fixtures[0].localRef = m.fixtures[1].localRef; }, /fixtures\[1\].*localRef repetida/);
failFixture(m => { m.observations[0].date = '2026-02-30'; }, /observations\[0\].*calendario/);
failFixture(m => { m.observations[0].score.home = '19'; }, /score.home.*entero/);
failFixture(m => { m.observations[0].score.home = -1; }, /score.home.*entero/);
failFixture(m => { m.observations[0].home = 'Club Índigo'; }, /mismo equipo/);
failFixture(m => { m.observations[0].sourceUrl += '?auth=private'; }, /sourceUrl/);
failFixture(m => { m.observations[0].sourceUrl = 'https://example.invalid/tournament-tracker/'; }, /sourceUrl/);
failFixture(m => { m.observations[0].sourceUrl = 'http://example.invalid/tournament-tracker/test'; }, /sourceUrl/);
failFixture(m => { m.observations[0].sourceUrl = 'https://example.invalid/otra-ruta/token'; }, /sourceUrl/);
failFixture(m => { m.fixtures = Array(12001).fill({}); }, /hasta 12000/);

for (const mutate of [
  x => { x.date = '2026-11-04'; },
  x => { x.seasonKey = '2026-apertura'; },
  x => { x.competitionKey = 'mayores-primera-masculino'; },
  x => { [x.home, x.away] = [x.away, x.home]; },
  x => { x.home += ' B'; },
  x => { x.away = 'Club Indigo'; },
]) {
  const modified = modify(m => mutate(m.fixtures[0]));
  const group = reviewFixtureScores(modified).reviews.find(x => x.home_team_key === 'club naranja');
  assert.equal(group.status, 'no_exact_match');
}

const reviewed = modify(m => {
  m.dataKind = 'local_export';
  for (const row of m.observations) {
    row.sourceUrl = 'https://www.femebal.com/tournament-tracker/RUdVX3RkflE%3D';
  }
});
assert.equal(reviewFixtureScores(reviewed).source_verified_by_this_tool, false);
reviewed.observations[0].sourceUrl = 'https://example.invalid/tournament-tracker/fixture';
assert.throws(() => reviewFixtureScores(reviewed), /sourceUrl/);

console.log('✓ Revisión local de fixture: cuatro estados, orden estable, separación por contexto y sin elegibilidad de importación.');

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import fixture from './fixtures/femebal-sync-preview-synthetic.json' with { type: 'json' };

const entry = fileURLToPath(new URL('./femebal-sync-preview-cli.mjs', import.meta.url));
const run = (input, args = ['-']) => spawnSync(process.execPath, [entry, ...args], { input, encoding: 'utf8' });
const serialize = (input) => JSON.stringify(input);
const validInput = serialize(fixture);
const first = run(validInput);
assert.equal(first.status, 0, first.stderr);
assert.equal(first.stderr, '');
assert.equal(run(validInput).stdout, first.stdout);
const output = JSON.parse(first.stdout);
assert.equal(output.data_kind, 'synthetic');
assert.equal(output.source_verified_by_this_tool, false);
assert.equal(output.input_sha256, createHash('sha256').update(validInput).digest('hex'));
assert.equal(output.dry_run, true);
assert.equal(output.write_enabled, false);
assert.equal(output.can_write_automatically, false);
assert.equal(output.results[0].action, 'would_update_result');
assert.equal(output.results[0].proposed.goles_local, 14);
assert.equal(output.results[1].action, 'blocked_missing_official_match_id');
assert.equal(output.logos[0].action, 'would_fill_missing_logo');
assert.equal(output.blocked_count, 1);
assert.equal(output.approval_required_count, 2);
assert.equal(run('\uFEFF' + validInput).status, 0);

function fail(input, problem, args) {
  const result = run(input, args);
  assert.equal(result.status, 1, result.stderr);
  assert.equal(result.stdout, '');
  assert.match(result.stderr, problem);
}

fail('{bad json', /JSON válido/);
fail(Buffer.from([0xff]), /UTF-8/);
fail(Buffer.alloc(4 * 1024 * 1024 + 1, 32), /supera 4 MiB/);
fail('', /Uso:/, [ ]);
fail(serialize({ ...fixture, write_enabled: true }), /campos no admitidos/);
fail(serialize({ ...fixture, schemaVersion: 2 }), /schemaVersion/);
fail(serialize({ ...fixture, results: Array(1001).fill(null) }), /hasta 1000/);

const change = (apply) => {
  const input = structuredClone(fixture);
  apply(input);
  return serialize(input);
};
fail(change((m) => { delete m.results[0].idMap.matchId; }), /results\[0\].*idMap.matchId/);
fail(change((m) => { m.results[0].idMap.matchId += 1; }), /idMap.matchId no coincide/);
fail(change((m) => { m.results[0].idMap.partidoId += 1; }), /idMap.partidoId no coincide/);
fail(change((m) => {
  // One internal match cannot be assigned two different official identities.
  const row = m.results[0];
  m.results.push({ ...row, idMap: { ...row.idMap, matchId: 100 }, finding: { ...row.finding, matchId: 100 } });
}), /partidoId interno repetido/);
fail(change((m) => {
  // An official match cannot be assigned to multiple internal matches.
  const row = m.results[0];
  m.results.push({ ...row, internalMatch: { ...row.internalMatch, partidoId: 503 }, idMap: { ...row.idMap, partidoId: 503 } });
}), /matchId oficial repetido/);
fail(change((m) => {
  // Two different score versions for one match never become two proposals.
  const row = m.results[0];
  const finding = { ...row.finding, homeScore: 15, participantSummary: { homeGoals: 15, awayGoals: 13 } };
  m.results.push({ ...row, finding });
}), /partidoId interno repetido/);
fail(change((m) => {
  const row = m.logos[0];
  m.logos.push({ ...row, finding: { ...row.finding, logoUrl: 'https://example.invalid/other.png' } });
}), /clubId interno repetido/);
fail(change((m) => {
  const row = m.logos[0];
  m.logos.push({ ...row, internalClub: { ...row.internalClub, clubId: 13 }, idMap: { ...row.idMap, internalClubId: 13 } });
}), /clubId oficial repetido/);

console.log('✓ FEMEBAL DRY RUN CLI: archivo de ejemplo, resultados/escudos, cruces explícitos, conflictos y límites.');

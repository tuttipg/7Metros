import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { auditClubLogos, runClubLogoAudit } from './club-logo-audit.mjs';

const current = 'https://crests.example.test/club.png?example=not-for-the-report';
const https = path => 'https://crests.example.test/' + path;
const clubs = [
  { id: 7, nombre: 'Contradicción', logo_url: https('different.png') },
  { id: '2', nombre: 'Inválida', logo_url: 'javascript:alert(0)' },
  { id: 1, nombre: 'Sin carga', logo_url: null },
  { id: 3, nombre: 'HTTP', logo_url: 'http://crests.example.test/legacy.png' },
  { id: 4, nombre: 'Pendiente', logo_url: https('unobserved.png') },
  { id: 5, nombre: 'Error observado', logo_url: current },
  { id: 6, nombre: 'Carga observada', logo_url: https('loaded.png') },
];
const t = '2026-12-02T17:00:00.000Z';
const obs = (id, logo, outcome, ref = 'qa-portrait') => ({
  club_id: id, logo_url: logo, outcome, observed_at: t, evidence_ref: ref,
});
const observations = [
  obs(3, clubs[3].logo_url, 'loaded'),
  obs(4, https('prior.png'), 'load_error'),
  obs(5, current, 'load_error'),
  obs(5, current, 'load_error'), // duplicate is not a separate evidence item
  obs(6, https('loaded.png'), 'loaded'),
  obs(7, https('different.png'), 'loaded', 'qa-z'),
  obs(7, https('different.png'), 'load_error', 'qa-a'),
  obs(70, https('unknown.png'), 'loaded'),
];
const report = auditClubLogos(clubs, observations);
assert.deepEqual(report.rows.map(club => club.id), [1, 2, 3, 4, 5, 6, 7]);
assert.deepEqual(report.rows.map(club => club.status), [
  'missing', 'invalid_url', 'http_url', 'not_observed', 'observed_load_error',
  'observed_loaded', 'conflicting_observations',
]);
assert.deepEqual(Object.values(report.counts), [1, 1, 1, 1, 1, 1, 1]);
assert.deepEqual(report.ignored_observations, { stale_or_ineligible_url: 1, unknown_club: 1 });
assert.equal(report.rows[2].observation, 'loaded');
assert.deepEqual(report.rows[3].evidence, []);
assert.deepEqual(report.rows[4].evidence, [{ outcome: 'load_error', observed_at: t, evidence_ref: 'qa-portrait' }]);
assert.equal(report.rows[4].fingerprint_sha256, createHash('sha256').update(current).digest('hex'));
assert.equal(report.rows[4].host, 'crests.example.test');
assert.deepEqual(report.rows[6].evidence.map(row => row.evidence_ref), ['qa-a', 'qa-z']);
assert.doesNotMatch(JSON.stringify(report), /not-for-the-report|club\.png/);
assert.deepEqual(auditClubLogos([...clubs].reverse(), [...observations].reverse()), report);
assert.equal(auditClubLogos([]).total, 0);
for (const invalid of ['https:///fake.test/a.png', 'https://user:pass@example.test/a.png', 'https://example.test\\asset.png']) {
  assert.equal(auditClubLogos([{ id: 1, nombre: 'Club', logo_url: invalid }]).rows[0].status, 'invalid_url');
}
assert.throws(() => auditClubLogos([clubs[0], clubs[0]]), /repite/);
assert.throws(() => auditClubLogos([{ id: '01', nombre: 'Club' }]), /ID entero positivo/);
assert.throws(() => auditClubLogos([{ id: 1, nombre: 'Club', logo_url: 123 }]), /logo_url/);
assert.throws(() => auditClubLogos(clubs, [{ ...observations[0], observed_at: '2026-02-30T17:00:00.000Z' }]), /observed_at/);
assert.throws(() => auditClubLogos(clubs, [{ ...observations[0], evidence_ref: 'https://example.test/private' }]), /evidence_ref/);
const overlap = auditClubLogos([
  { id: 13, nombre: 'Segundo', logo_url: current },
  { id: 12, nombre: 'Primero', logo_url: ' ' + current + ' ' },
  { id: 14, nombre: 'Otra URL', logo_url: current + '&variation=1' },
  { id: 21, nombre: 'Otro segundo', logo_url: https('shared.png') },
  { id: 22, nombre: 'Otro primero', logo_url: https('shared.png') },
  { id: 31, nombre: 'Sin escudo 1', logo_url: null },
  { id: 32, nombre: 'Sin escudo 2', logo_url: null },
  { id: 41, nombre: 'Inválida 1', logo_url: 'not a URL' },
  { id: 42, nombre: 'Inválida 2', logo_url: 'not a URL' },
], [obs(12, current, 'loaded'), obs(13, current, 'load_error')]);
assert.deepEqual(overlap.shared_configured_url_groups, [[12, 13], [21, 22]]);
assert.deepEqual(overlap.rows.slice(0, 2).map(row => row.status), ['observed_loaded', 'observed_load_error']);
assert.doesNotMatch(JSON.stringify(overlap), /not-for-the-report|variation=1/);

const inputs = new Map([['clubs.json', clubs], ['evidence.json', observations]]);
const read = async path => JSON.stringify(inputs.get(path));
assert.deepEqual(JSON.parse(await runClubLogoAudit(['clubs.json', 'evidence.json'], read)), report);
assert.equal(JSON.parse(await runClubLogoAudit(['clubs.json'], read)).rows[4].status, 'not_observed');
await assert.rejects(runClubLogoAudit([], read), /Uso/);
await assert.rejects(runClubLogoAudit(['--fetch'], read), /Uso/);
console.log('Club logo audit smoke: coverage, observations, determinism, CLI parsing OK');

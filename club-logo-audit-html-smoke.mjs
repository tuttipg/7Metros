import assert from 'node:assert/strict';
import { auditClubLogos } from './club-logo-audit.mjs';
import { renderClubLogoAuditHtml, runClubLogoAuditHtml } from './club-logo-audit-html.mjs';

const base = 'https://crests.example.test/';
const src = id => base + id + '.png?private=never-print-this';
const clubs = [
  { id: 17, nombre: 'Claro & Verde', logo_url: src(17) },
  { id: 2, nombre: 'Peña <img src="invalid">', logo_url: null },
  { id: 3, nombre: "Club 'Prueba'", logo_url: 'http://crests.example.test/3.png' },
  { id: 1, nombre: 'Un club', logo_url: null },
  { id: 19, nombre: 'Discordancia', logo_url: src(19) },
  { id: 29, nombre: 'En espera', logo_url: src(29) },
  { id: 30, nombre: 'Error', logo_url: src(30) },
  { id: 32, nombre: 'Inválida', logo_url: 'no hay URL' },
];
const obs = (club_id, outcome, evidence_ref, logo_url = src(club_id)) => ({
  club_id, logo_url, outcome, observed_at: '2026-12-02T15:10:00.000Z', evidence_ref,
});
const report = auditClubLogos(clubs, [
  obs(17, 'loaded', 'cap-17'),
  obs(19, 'loaded', 'cap-a'),
  obs(19, 'load_error', 'cap-b'),
  obs(30, 'load_error', 'cap-30'),
  obs(99, 'load_error', 'cap-unknown'),
  obs(29, 'loaded', 'cap-old', base + 'old.png'),
]);
const html = renderClubLogoAuditHtml(report);
assert.equal((html.match(/class="review"/g) ?? []).length, 7);
assert.equal((html.match(/<th scope="row">/g) ?? []).length, clubs.length);
assert.match(html, /<h2 id="group-0">Falta una URL \(2\)<\/h2>/);
assert.ok(html.indexOf('Un club') < html.indexOf('Peña'));
assert.match(html, /Peña &lt;img src=&quot;invalid&quot;&gt;/);
assert.match(html, /Claro &amp; Verde/);
assert.match(html, /Club &#39;Prueba&#39;/);
assert.match(html, /2026-12-02T15:10:00.000Z/);
assert.match(html, /cap-a[\s\S]*cap-b/);
assert.match(html, /<strong>1<\/strong> para URLs viejas o no elegibles, <strong>1<\/strong> para clubes fuera del export/);
assert.match(html, /<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'"/);
assert.match(html, /@media print/);
assert.doesNotMatch(html, /never-print-this|<script|<img|<iframe|<link|<a |@import|https?:\/\//i);
assert.match(renderClubLogoAuditHtml(auditClubLogos([])), /No hay clubes en este export/);
assert.throws(() => renderClubLogoAuditHtml({ ...report, total: 2 }), /salida JSON/);
assert.throws(() => renderClubLogoAuditHtml({ ...report, counts: { ...report.counts, missing: 5 } }), /totales no coinciden/);
const inconsistent = structuredClone(report);
inconsistent.rows.find(row => row.id === 17).evidence = [];
assert.throws(() => renderClubLogoAuditHtml(inconsistent), /evidencia no coincide/);
const unsafeHost = structuredClone(report);
unsafeHost.rows.find(row => row.id === 17).host = 'https://bad.example.test/?token=drop';
assert.doesNotMatch(renderClubLogoAuditHtml(unsafeHost), /bad\.example\.test|token=drop/);
const shared = auditClubLogos([
  { id: 99, nombre: 'Segundo & Club', logo_url: src(17) },
  { id: 17, nombre: 'Primero <Club>', logo_url: src(17) },
  { id: 2, nombre: 'Tercero', logo_url: src(2) },
]);
const sharedHtml = renderClubLogoAuditHtml(shared);
assert.match(sharedHtml, /Misma URL configurada en varios clubes \(1\)/);
assert.match(sharedHtml, /Primero &lt;Club&gt; <code>#17<\/code> · Segundo &amp; Club <code>#99<\/code>/);
assert.doesNotMatch(sharedHtml, /never-print-this|https?:\/\//i);
assert.doesNotMatch(html, /id="shared-urls-title"/);
// Older audit JSON has the same fingerprints and remains printable.
delete shared.shared_configured_url_groups;
assert.equal(renderClubLogoAuditHtml(shared), sharedHtml);
assert.equal(await runClubLogoAuditHtml(['audit.json'], async () => JSON.stringify(report)), html);
await assert.rejects(runClubLogoAuditHtml([], async () => '{}'), /Uso/);
await assert.rejects(runClubLogoAuditHtml(['--online'], async () => '{}'), /Uso/);
console.log('Club logo HTML smoke: seven statuses, print, escaping, offline policy and audit input OK');

// Offline crosswalk for the eight schedule-only Primera Femenina observations.
// A name/code match is a review lead, never a portable FEMEBAL team ID.
import { readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const scope = { temporada_id: 3, rama: 'F', categoria: 'Mayores', division: '1º Division' };
const scheduleFile = new URL('./fixtures/femebal-clausura-fecha-15-primera-femenina-schedule-review.json', import.meta.url);
const expected = JSON.parse(readFileSync(scheduleFile, 'utf8'));
const id = value => Number.isSafeInteger(value) && value > 0;
const key = value => typeof value === 'string'
  ? value.normalize('NFKD').replace(/[\p{Mark}.\s]/gu, '').toLowerCase() : '';
// Documented public fixture label vs. local club spelling. This alias is
// evidence for review on this packet, not a global club identity rule.
const aliases = new Map([[key('A.A. Argentinos Juniors'), key('Argentinos Juniors')]]);

export function reviewTeamCandidates(snapshot) {
  const { clubes, equipos } = snapshot || {};
  if (!Array.isArray(clubes) || !Array.isArray(equipos) || !clubes.length || !equipos.length ||
      clubes.length > 100 || equipos.length > 100) throw new Error('Export de clubes y equipos inválido');
  const clubIndex = new Map();
  const teamIds = new Set();
  for (const club of clubes) {
    if (!id(club?.id) || !key(club.nombre) || clubIndex.has(club.id)) throw new Error('Club repetido o incompleto');
    clubIndex.set(club.id, club);
  }
  for (const row of equipos) {
    if (!id(row?.id) || teamIds.has(row.id) || !clubIndex.has(row.club_id) ||
        !Object.entries(scope).every(([k, v]) => row[k] === v) ||
        !key(row.nombre_femebal) || !/^[A-Z]$/.test(row.equipo_codigo ?? '')) {
      throw new Error('Equipo repetido, incompleto o fuera del alcance');
    }
    teamIds.add(row.id);
  }

  function review(label) {
    const suffix = label.match(/ ([A-D])$/)?.[1] ?? null;
    const exactKey = key(suffix ? label.slice(0, -2) : label);
    const aliasKey = aliases.get(exactKey);
    const candidates = [];
    for (const row of equipos) {
      // An unsuffixed tracker label only nominates a local A team for review.
      // It does not prove the official suffix. Explicit B/C never falls to A.
      if (row.equipo_codigo !== (suffix ?? 'A')) continue;
      const clubKey = key(clubIndex.get(row.club_id).nombre);
      const teamKey = key(row.nombre_femebal);
      const keys = [clubKey, teamKey];
      const fullTeamKey = key((suffix ? label.slice(0, -2) : label) + ' ' + row.equipo_codigo);
      const matchKind = keys.includes(exactKey) || teamKey === fullTeamKey ? 'normalized_label_and_local_code'
        : aliasKey && keys.includes(aliasKey) ? 'documented_spelling_alias_and_local_code' : null;
      if (matchKind) candidates.push({ local_candidate_ref: 'equipos:' + row.id, local_code: row.equipo_codigo, evidence: matchKind });
    }
    return {
      tracker_label: label, tracker_suffix: suffix,
      status: candidates.length === 1 ? 'unique_review_candidate' : candidates.length ? 'ambiguous' : 'not_found',
      candidate: candidates.length === 1 ? candidates[0] : null,
    };
  }
  const rows = expected.fixtures.map(row => ({
    date: row.date, time: row.time, home: review(row.home), away: review(row.away),
  }));
  const refs = rows.flatMap(row => [row.home, row.away])
    .map(side => side.candidate?.local_candidate_ref).filter(Boolean);
  if (refs.length !== new Set(refs).size) throw new Error('Un mismo equipo local se asignó a más de una etiqueta de la jornada');
  return {
    status: 'LOCAL_TEAM_CANDIDATES_REVIEW_ONLY',
    import_eligible: false, write_enabled: false, official_team_ids_verified: false,
    teams_in_export: equipos.length, unique_review_candidates: refs.length, rows,
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    if (process.argv.length !== 3) throw new Error('Uso: node n8n/femebal-fecha15-team-review.mjs <export-local.json>');
    if (!statSync(process.argv[2]).isFile() || statSync(process.argv[2]).size > 1024 * 1024) throw new Error('Se requiere un export local de hasta 1 MiB');
    const input = readFileSync(process.argv[2]);
    if (input.length > 1024 * 1024) throw new Error('Export supera 1 MiB');
    process.stdout.write(JSON.stringify(reviewTeamCandidates(JSON.parse(input)), null, 2) + '\n');
  } catch (error) {
    console.error(error.message);
    process.exitCode = 2;
  }
}

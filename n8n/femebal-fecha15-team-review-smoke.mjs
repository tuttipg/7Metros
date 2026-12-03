import assert from 'node:assert/strict';
import { reviewTeamCandidates } from './femebal-fecha15-team-review.mjs';

const scope = { temporada_id: 3, rama: 'F', categoria: 'Mayores', division: '1º Division' };
const synthetic = {
  clubes: [
    { id: 9001, nombre: 'C.A. Temperley' },
    { id: 9002, nombre: 'Argentinos Juniors' },
    { id: 9003, nombre: 'SAG Villa Ballester' },
  ],
  equipos: [
    { ...scope, id: 9101, club_id: 9001, nombre_femebal: 'C A TEMPERLEY', equipo_codigo: 'A' },
    { ...scope, id: 9102, club_id: 9002, nombre_femebal: 'Argentinos Juniors', equipo_codigo: 'A' },
    { ...scope, id: 9103, club_id: 9002, nombre_femebal: 'Argentinos Juniors', equipo_codigo: 'B' },
    { ...scope, id: 9104, club_id: 9003, nombre_femebal: 'SAG Villa Ballester', equipo_codigo: 'B' },
  ],
};
const result = reviewTeamCandidates(synthetic);
assert.equal(result.unique_review_candidates, 3);
assert.equal(result.rows[0].home.candidate.local_candidate_ref, 'equipos:9101');
assert.equal(result.rows[0].home.tracker_suffix, null);
assert.equal(result.rows[0].away.candidate.local_candidate_ref, 'equipos:9103');
assert.equal(result.rows[0].away.candidate.evidence, 'documented_spelling_alias_and_local_code');
assert.equal(result.rows[1].home.candidate.local_candidate_ref, 'equipos:9104');
for (const key of ['write_enabled', 'import_eligible', 'official_team_ids_verified']) assert.equal(result[key], false);

const copy = () => structuredClone(synthetic);
let input = copy();
input.equipos = input.equipos.filter(t => t.id !== 9103);
assert.deepEqual(reviewTeamCandidates(input).rows[0].away,
  { tracker_label: 'A.A. Argentinos Juniors B', tracker_suffix: 'B', status: 'not_found', candidate: null });
input = copy();
input.equipos.push({ ...input.equipos[2], id: 9999 });
assert.equal(reviewTeamCandidates(input).rows[0].away.status, 'ambiguous');
assert.equal(reviewTeamCandidates(input).rows[0].away.candidate, null);
input.equipos[0].rama = 'M';
assert.throws(() => reviewTeamCandidates(input), /fuera del alcance/);
console.log('Fecha 15: los candidatos no mezclan rama, códigos A/B ni homónimos.');

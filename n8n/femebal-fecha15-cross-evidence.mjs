// Read only committed F15 evidence; never fetch, open PDFs or output an import payload.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { documentedHeaderSamples } from './femebal-fecha15-planilla-header-review.mjs';

const fixture = name => JSON.parse(readFileSync(new URL('./fixtures/' + name, import.meta.url), 'utf8'));
export function loadReviewEvidence() {
  return {
    schedule: fixture('femebal-clausura-fecha-15-primera-femenina-schedule-review.json'),
    scores: fixture('femebal-clausura-fecha-15-primera-femenina-public-score-observations.json'),
    candidates: fixture('femebal-fecha15-team-candidates-reviewed.json'),
    headers: documentedHeaderSamples(),
  };
}

function expect(condition, text) {
  if (!condition) throw new Error(text);
}

const date = '2026-11-21';
const key = (home, away) => JSON.stringify([home, away]);
const ref = /^equipos:[1-9]\d*$/;
const sha = /^[a-f\d]{64}$/;
const time = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
const goals = count => Number.isInteger(count) && count >= 0 && count <= 999;
const nonempty = value => typeof value === 'string' && value.length > 0 && !/[\r\n]/.test(value);

export function reviewCrossEvidence({ schedule, scores, candidates, headers }) {
  expect(schedule?.status === 'PUBLIC_SCHEDULE_REVIEW_ONLY' && schedule.import_eligible === false &&
    schedule.write_enabled === false && schedule.official_match_ids_verified === false &&
    schedule.season === '2026-clausura' && schedule.division === '1º Division' &&
    schedule.category === 'Mayores' && schedule.branch === 'F' && schedule.round === 15 &&
    sha.test(schedule.source?.schedule_sha256 ?? '') && nonempty(schedule.source?.tracker_url) &&
    Array.isArray(schedule.fixtures) && schedule.fixtures.length === 8, 'Calendario o alcance de revisión inválido');

  expect(candidates?.status === 'LOCAL_TEAM_CANDIDATES_REVIEW_ONLY' && candidates.write_enabled === false &&
    candidates.import_eligible === false && candidates.official_team_ids_verified === false &&
    Array.isArray(candidates.teams) && candidates.teams.length === 16, 'Paquete de candidatos inválido');
  const candidateByLabel = new Map();
  const refs = new Set();
  for (const row of candidates.teams) {
    expect(Array.isArray(row) && row.length === 3, 'Fila de candidato inválida');
    const [label, localRef, code] = row;
    expect(nonempty(label) && typeof localRef === 'string' && ref.test(localRef) && !refs.has(localRef) &&
      !candidateByLabel.has(label) && code === (label.match(/ ([A-D])$/)?.[1] ?? 'A'),
    'Candidato duplicado, incompleto o con código en conflicto');
    candidateByLabel.set(label, { localRef, code });
    refs.add(localRef);
  }

  expect(scores?.schemaVersion === 1 && scores.dataKind === 'local_export' &&
    Array.isArray(scores.fixtures) && !scores.fixtures.length &&
    Array.isArray(scores.observations) && scores.observations.length === 8, 'Paquete de marcadores inválido');
  const scoreByPair = new Map();
  for (const row of scores.observations) {
    expect(row?.date === date && row.seasonKey === schedule.season && row.competitionKey === 'mayores-primera-femenino' &&
      row.sourceUrl === schedule.source.tracker_url && nonempty(row.home) && nonempty(row.away) &&
      goals(row.score?.home) && goals(row.score?.away), 'Observación de marcador incompleta o fuera del alcance');
    const pair = key(row.home, row.away);
    expect(!scoreByPair.has(pair), 'Observación de marcador duplicada o contradictoria');
    scoreByPair.set(pair, row.score);
  }

  expect(Array.isArray(headers) && headers.length === 2, 'Muestra de encabezados inesperada');
  const headerByPair = new Map();
  const hashes = new Set();
  for (const row of headers) {
    const pair = key(row?.home, row?.away);
    expect(sha.test(row?.sha256 ?? '') && !hashes.has(row.sha256) && !headerByPair.has(pair),
      'Encabezado documentado duplicado o sin SHA-256');
    hashes.add(row.sha256);
    headerByPair.set(pair, row);
  }

  const usedTeams = new Set();
  const result = schedule.fixtures.map(row => {
    expect(row?.date === date && time.test(row.time) && Number.isInteger(row.schedule_page) &&
      row.schedule_page >= 1, 'Fecha, hora o página de programación inválida');
    const pair = key(row.home, row.away);
    const sides = [row.home, row.away].map(label => {
      expect(candidateByLabel.has(label) && !usedTeams.has(label), 'Etiqueta de calendario repetida o sin candidato');
      usedTeams.add(label);
      return candidateByLabel.get(label);
    });
    const score = scoreByPair.get(pair);
    expect(score, 'El marcador no coincide con el orden local–visitante del calendario');
    scoreByPair.delete(pair);
    const header = headerByPair.get(pair);
    if (header) {
      expect(header.time === row.time, 'La hora del encabezado documentado no coincide con el calendario');
      expect(header.verifiedHomeGoals === score.home && header.verifiedAwayGoals === score.away,
        'El marcador no coincide con el encabezado documentado');
      headerByPair.delete(pair);
    }
    return { home: row.home, away: row.away, time: row.time, page: row.schedule_page, sides, score, header: Boolean(header) };
  });
  expect(usedTeams.size === 16 && scoreByPair.size === 0 && headerByPair.size === 0, 'Quedó evidencia sin un cruce exacto');

  return [
    'FEMEBAL · Clausura 2026 · Primera Femenina · Fecha 15 · 21/11/2026',
    'REVISIÓN LOCAL: no habilita importación ni escritura.',
    '8 cruces con programación y marcador público; 16 candidatos internos; 2 encabezados ya cotejados.',
    'Sin IDs oficiales de partido o equipo. No se volvieron a abrir ni verificar los PDFs.',
    'Pág. = programación; [A*] = candidato interno A, sin sufijo oficial acreditado.',
    '«Sin cotejo» no significa que no exista planilla.',
    '',
    ...result.map(row => {
      const subject = (side, candidate) =>
        `${side} (${candidate.localRef} [${candidate.code}${side.endsWith(' ' + candidate.code) ? '' : '*'}])`;
      return `${row.time} · pág. ${row.page} · ${subject(row.home, row.sides[0])} ${row.score.home}–${row.score.away} ${subject(row.away, row.sides[1])} · encabezado: ${row.header ? 'cotejo documentado' : 'sin cotejo'}`;
    }),
  ].join('\n') + '\n';
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    if (process.argv.length !== 2) throw new Error('Uso: node n8n/femebal-fecha15-cross-evidence.mjs');
    process.stdout.write(reviewCrossEvidence(loadReviewEvidence()));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 2;
  }
}

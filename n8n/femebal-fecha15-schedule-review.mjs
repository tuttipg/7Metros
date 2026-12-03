// Reproduce the eight public Primera Femenina schedule observations. This is
// deliberately not an importer, a team-ID resolver, or a general PDF parser.
import { createHash } from 'node:crypto';
import { readFileSync, statSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const scheduleUrl = 'https://femebal.com/wp-content/uploads/2026/11/Fecha-15-Sabado-21-CA.pdf';
const scheduleHash = 'b7aa703b0507c9d5fcba7ab11c4affd121c2ffd2737d2160535c15f923c1b2e4';
const trackerUrl = 'https://www.femebal.com/tournament-tracker/RUdVX3Rkfl0%3D';
const date = '2026-11-21';
const observedName = value => value.normalize('NFKD').replace(/\p{Mark}/gu, '')
  .trim().replace(/\s+/g, ' ').toLowerCase();

function validatedName(name) {
  if (typeof name !== 'string' || !name.trim() || name.length > 100 ||
      !/^[\p{L}\p{M}\p{N} .'-]+$/u.test(name)) throw new Error('Etiqueta de equipo no válida');
  return name;
}

function consistentClubLabels(trackerName, pdfName) {
  const tracker = observedName(trackerName);
  const pdf = observedName(pdfName);
  if (tracker === pdf) return 'same_label';
  // The scheduling document sometimes omits a team suffix present in the
  // published tracker. This corroborates the CLUB, never identifies a team.
  return tracker.replace(/ [abcd]$/, '') === pdf ? 'tracker_suffix_absent_in_pdf' : null;
}

export function reviewSchedule(text, observations) {
  if (typeof text !== 'string' || /^\s*21 de noviembre de 2026\s*$/mi.test(text) === false ||
      !Array.isArray(observations) || observations.length !== 8) {
    throw new Error('Se requieren la fecha y las ocho observaciones del piloto');
  }
  const schedule = text.split('\f').flatMap((page, i) => page.split(/\r?\n/).flatMap(line => {
    if (!/^\s*Mayores\s{2,}1º Division\s{2,}/.test(line)) return [];
    const [,, time, branch, home, away] = line.trim().split(/\s{2,}/);
    if (branch === 'M') return [];
    if (branch !== 'F' || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time)) {
      throw new Error('Fila de Primera con hora o rama inesperada');
    }
    return [{ page: i + 1, time, home: validatedName(home), away: validatedName(away) }];
  }));
  if (schedule.length !== observations.length) throw new Error('Cobertura no esperada en el PDF');
  const usedPagesAndRows = new Set();
  const fixtures = observations.map(obs => {
    if (obs?.date !== date || obs.seasonKey !== '2026-clausura' ||
        obs.competitionKey !== 'mayores-primera-femenino' || obs.sourceUrl !== trackerUrl) {
      throw new Error('Observación fuera del alcance acordado');
    }
    const home = validatedName(obs.home);
    const away = validatedName(obs.away);
    const candidates = schedule.flatMap((row, idx) => {
      const homeLabel = consistentClubLabels(home, row.home);
      const awayLabel = consistentClubLabels(away, row.away);
      return homeLabel && awayLabel ? [{ row, idx, homeLabel, awayLabel }] : [];
    });
    if (candidates.length !== 1 || usedPagesAndRows.has(candidates[0].idx)) {
      throw new Error('No se encontró una fila única y distinta del PDF por observación');
    }
    const { row, idx, homeLabel, awayLabel } = candidates[0];
    usedPagesAndRows.add(idx);
    return {
      date, time: row.time, home, away, schedule_page: row.page,
      pdf_home: row.home, pdf_away: row.away,
      pdf_home_comparison: homeLabel, pdf_away_comparison: awayLabel,
    };
  });
  return {
    status: 'PUBLIC_SCHEDULE_REVIEW_ONLY',
    write_enabled: false, import_eligible: false, official_match_ids_verified: false,
    season: '2026-clausura', category: 'Mayores', division: '1º Division', branch: 'F', round: 15,
    source: { schedule_url: scheduleUrl, schedule_sha256: scheduleHash, tracker_url: trackerUrl },
    fixtures,
  };
}

function run(pdfPath) {
  if (!pdfPath || !statSync(pdfPath).isFile() || statSync(pdfPath).size > 8 * 1024 * 1024) {
    throw new Error('Se requiere una copia local del PDF oficial (máximo 8 MiB)');
  }
  const pdf = readFileSync(pdfPath);
  const sha = createHash('sha256').update(pdf).digest('hex');
  if (sha !== scheduleHash) throw new Error('El SHA-256 no coincide con el PDF relevado');
  const text = execFileSync('pdftotext', ['-layout', '-', '-'], {
    input: pdf, encoding: 'utf8', maxBuffer: 4 * 1024 * 1024, timeout: 15000,
  });
  const file = new URL('./fixtures/femebal-clausura-fecha-15-primera-femenina-public-score-observations.json', import.meta.url);
  const { observations } = JSON.parse(readFileSync(file, 'utf8'));
  process.stdout.write(JSON.stringify(reviewSchedule(text, observations), null, 2) + '\n');
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    if (process.argv.length !== 3) throw new Error('Uso: node n8n/femebal-fecha15-schedule-review.mjs <pdf-local>');
    run(process.argv[2]);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 2;
  }
}

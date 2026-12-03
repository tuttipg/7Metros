import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { sharedLogoUrlGroups } from './club-logo-audit.mjs';

const categories = [
  ['missing', 'Falta una URL', 'Buscar una fuente oficial y conservar las iniciales mientras no se confirme.'],
  ['invalid_url', 'URL inválida', 'Revisar el dato configurado antes de intentar cargar la imagen.'],
  ['observed_load_error', 'Fallo de carga observado', 'Reprobar en 7Metros y documentar cualquier posible reemplazo.'],
  ['conflicting_observations', 'Evidencia contradictoria', 'Repetir la prueba y comparar cuándo y dónde ocurrió cada resultado.'],
  ['http_url', 'URL con HTTP', 'Verificar si existe una versión HTTPS oficial. HTTP no implica por sí solo un fallo.'],
  ['not_observed', 'HTTPS sin evidencia', 'Comprobar la imagen configurada en un navegador con datos habilitados.'],
  ['observed_loaded', 'Carga observada', 'No priorizar cambios. La carga no confirma la procedencia ni el permiso de uso.'],
];

const observationNames = {
  loaded: 'Cargó',
  load_error: 'Falló',
  conflicting: 'Contradictoria',
  none: 'Sin observación',
};

const html = value => String(value).replace(/[&<>"']/g, char => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]
));
const nonNegative = value => Number.isSafeInteger(value) && value >= 0;

function validate(report) {
  if (report?.mode !== 'offline_no_writes' || !Array.isArray(report.rows)
    || report.total !== report.rows.length || !report.counts) {
    throw new TypeError('Se esperaba la salida JSON de club-logo-audit.mjs');
  }
  const grouped = new Map(categories.map(([status]) => [status, []]));
  const ids = new Set();
  for (const row of report.rows) {
    if (!grouped.has(row?.status) || !Number.isSafeInteger(row.id) || row.id < 1
      || ids.has(row.id) || typeof row.nombre !== 'string' || !row.nombre.trim()
      || !Object.hasOwn(observationNames, row.observation) || !Array.isArray(row.evidence)) {
      throw new TypeError('Fila de club inválida o duplicada');
    }
    for (const observation of row.evidence) {
      if (!['loaded', 'load_error'].includes(observation?.outcome)
        || typeof observation.observed_at !== 'string'
        || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(observation.observed_at)
        || typeof observation.evidence_ref !== 'string'
        || !/^[A-Za-z0-9][A-Za-z0-9._-]{0,79}$/.test(observation.evidence_ref)) {
        throw new TypeError('Evidencia del club inválida: ' + row.id);
      }
    }
    const outcomes = new Set(row.evidence.map(item => item.outcome));
    const expectedObservation = outcomes.size > 1 ? 'conflicting' : [...outcomes][0] ?? 'none';
    const evidenceStatus = {
      observed_loaded: 'loaded',
      observed_load_error: 'load_error',
      conflicting_observations: 'conflicting',
      not_observed: 'none',
      missing: 'none',
      invalid_url: 'none',
    };
    if (row.observation !== expectedObservation
      || (Object.hasOwn(evidenceStatus, row.status) && expectedObservation !== evidenceStatus[row.status])) {
      throw new TypeError('La evidencia no coincide con el estado del club: ' + row.id);
    }
    ids.add(row.id);
    grouped.get(row.status).push(row);
  }
  for (const [status, rows] of grouped) {
    if (report.counts[status] !== rows.length) {
      throw new TypeError('Los totales no coinciden para ' + status);
    }
    rows.sort((a, b) => a.id - b.id);
  }
  const ignored = report.ignored_observations;
  if (!nonNegative(ignored?.stale_or_ineligible_url) || !nonNegative(ignored?.unknown_club)) {
    throw new TypeError('Conteo de observaciones ignoradas inválido');
  }
  return { grouped, ignored };
}

function rowHtml(row) {
  // Only pass through a host, never a full URL or other connection details.
  const host = typeof row.host === 'string' && /^[a-z0-9.:[\]_-]+$/i.test(row.host) ? row.host : '—';
  const evidence = row.evidence.length
    ? '<ul class="observations">' + row.evidence.map(item => (
      '<li>' + html(observationNames[item.outcome]) + ' · '
      + '<time datetime="' + html(item.observed_at) + '">' + html(item.observed_at) + '</time> · '
      + '<code>' + html(item.evidence_ref) + '</code></li>'
    )).join('') + '</ul>'
    : html(observationNames[row.observation]);
  return '<tr><td>' + html(row.id) + '</td><th scope="row">' + html(row.nombre)
    + '</th><td>' + html(host) + '</td><td>' + evidence + '</td></tr>';
}

function sharedUrlReview(rows) {
  const groups = sharedLogoUrlGroups(rows);
  if (!groups.length) return '';
  const clubs = new Map(rows.map(row => [row.id, row.nombre]));
  return '<section class="review shared-urls" aria-labelledby="shared-urls-title">'
    + '<h2 id="shared-urls-title">Misma URL configurada en varios clubes (' + groups.length + ')</h2>'
    + '<p>Revisá la atribución aunque la imagen cargue. Compartir URL no prueba que un escudo sea incorrecto.</p>'
    + '<ol>' + groups.map(ids => '<li>' + ids.map(id => html(clubs.get(id)) + ' <code>#' + id + '</code>').join(' · ') + '</li>').join('')
    + '</ol></section>';
}

export function renderClubLogoAuditHtml(report) {
  const { grouped, ignored } = validate(report);
  const summary = categories.map(([status, title]) => (
    '<div><dt>' + html(title) + '</dt><dd>' + html(grouped.get(status).length) + '</dd></div>'
  )).join('\n');
  const sections = categories.filter(([status]) => grouped.get(status).length).map(([status, title, action], index) => (
    '<section class="review" aria-labelledby="group-' + index + '">'
    + '<h2 id="group-' + index + '">' + html(title) + ' (' + html(grouped.get(status).length) + ')</h2>'
    + '<p>' + html(action) + '</p>'
    + '<div class="table-scroll" tabindex="0" role="region" aria-labelledby="group-' + index + '">'
    + '<table><thead><tr><th scope="col">ID</th><th scope="col">Club</th><th scope="col">Dominio</th>'
    + '<th scope="col">Observaciones registradas</th></tr></thead><tbody>'
    + grouped.get(status).map(rowHtml).join('\n') + '</tbody></table></div></section>'
  )).join('\n');

  return [
    '<!doctype html><html lang="es"><head><meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; base-uri \'none\'; form-action \'none\'">',
    '<title>7Metros | Auditoría de escudos</title>',
    '<style>',
    ':root{color-scheme:light;font:16px/1.5 system-ui,sans-serif;background:#edf2f6;color:#14263b}',
    '*{box-sizing:border-box}body{margin:0}main{max-width:78rem;margin:auto;padding:clamp(1rem,4vw,3rem)}',
    'h1{font-size:clamp(1.7rem,4vw,2.5rem);line-height:1.1;margin:.3rem 0 .7rem}h2{font-size:1.2rem;margin:0}',
    '.tag{font-size:.82rem;font-weight:700;letter-spacing:.08em;color:#8d4700}.intro{max-width:65ch}',
    '.summary{display:grid;grid-template-columns:repeat(auto-fit,minmax(10rem,1fr));gap:.65rem;margin:1.4rem 0}',
    '.summary div,.review{border:1px solid #bac9d8;border-radius:.65rem;background:#fff;padding:.75rem 1rem}',
    'dt{font-size:.9rem}dd{font-size:1.55rem;font-weight:700;margin:0;font-variant-numeric:tabular-nums}',
    '.review{margin:1rem 0}.review p{margin:.25rem 0 .85rem}.table-scroll{overflow-x:auto}',
    '.table-scroll:focus-visible{outline:3px solid #1c679d;outline-offset:2px}',
    'table{width:100%;border-collapse:collapse;min-width:29rem;text-align:left}',
    'th,td{padding:.45rem .55rem;vertical-align:top;border-top:1px solid #d0dce6;overflow-wrap:anywhere}',
    'thead{background:#e9eff6}th[scope=row]{font-weight:600}ul.observations{margin:0;padding-left:1rem}',
    'time,code{font-size:.82em}',
    '@media print{html{background:#fff}main{max-width:none;padding:0}.summary div,.review{background:#fff}',
    '.summary{grid-template-columns:repeat(4,1fr);break-inside:avoid}.review h2,.review p{break-after:avoid}',
    '.table-scroll{overflow:visible}table{min-width:0}thead{display:table-header-group}tr{break-inside:avoid}}',
    '</style></head><body><main><header>',
    '<div class="tag">7METROS · REVISIÓN OFFLINE</div><h1>Auditoría de escudos</h1>',
    '<p class="intro">Este informe sólo describe el export de clubes y las observaciones suministradas. No consulta la base en vivo, no descarga imágenes y no autoriza reemplazos.</p>',
    '<p><strong>' + html(report.total) + '</strong> clubes en el export.</p></header>',
    '<dl class="summary" aria-label="Estados de los escudos">' + summary + '</dl>',
    '<p>Observaciones ignoradas: <strong>' + html(ignored.stale_or_ineligible_url)
    + '</strong> para URLs viejas o no elegibles, <strong>' + html(ignored.unknown_club)
    + '</strong> para clubes fuera del export.</p>',
    sharedUrlReview(report.rows),
    sections || '<p>No hay clubes en este export.</p>',
    '</main></body></html>\n',
  ].join('\n');
}

export async function runClubLogoAuditHtml(args, read = path => readFile(path, 'utf8')) {
  if (!Array.isArray(args) || args.length !== 1 || !args[0] || args[0].startsWith('-')) {
    throw new Error('Uso: node club-logo-audit-html.mjs estado-escudos.json');
  }
  return renderClubLogoAuditHtml(JSON.parse(await read(args[0])));
}

if (process.argv[1] && import.meta.url.startsWith('file:')
    && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  try {
    process.stdout.write(await runClubLogoAuditHtml(process.argv.slice(2)));
  } catch (error) {
    process.stderr.write('Informe de escudos: ' + error.message + '\n');
    process.exitCode = 1;
  }
}

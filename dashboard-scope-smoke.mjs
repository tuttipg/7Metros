import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';

const pages = fs.readFileSync(new URL('./pages.js', import.meta.url), 'utf8');
const store = fs.readFileSync(new URL('./store.js', import.meta.url), 'utf8');
const index = fs.readFileSync(new URL('./index.html', import.meta.url), 'utf8');
const script = fs.readFileSync(new URL('./script.js', import.meta.url), 'utf8');

assert.match(
  index,
  /script\.js\?v=20260919-home4/,
  'Home: el bootstrap debe versionarse para evitar HTML nuevo con JS viejo en GitHub Pages'
);
assert.match(
  script,
  /import\(['"]\.\/pages\.js['"]\)/,
  'Bootstrap: pages.js debe cargarse mediante su URL canónica'
);
assert.match(
  script,
  /import\(['"]\.\/features\.js['"]\)/,
  'Bootstrap: features.js debe cargarse mediante su URL canónica'
);

assert.match(
  pages,
  /export function renderDashboardSummary/,
  'Dashboard: debe permitir pintar el resumen global antes del dataset detallado'
);
assert.match(
  script,
  /loadGlobalSummaryFast\(\)/,
  'Bootstrap: Inicio debe pedir el resumen global rápido durante la carga'
);
assert.match(
  script,
  /import\(['"]\.\/api\.js['"]\)/,
  'Bootstrap: api.js debe conservar una única identidad de módulo'
);
assert.doesNotMatch(
  script,
  /import\(['"]\.\/api\.js\?v=/,
  'Bootstrap: api.js no debe cargarse una segunda vez mediante cache-buster'
);
assert.match(
  script,
  /typeof api\.loadGlobalSummaryFast === ['"]function['"]/,
  'Bootstrap: una API vieja en caché nunca debe romper la navegación'
);

const dashboardMatch = pages.match(/function renderDashboard\(\) \{([\s\S]*?)\n\}\n\nfunction renderClubes/);
assert.ok(dashboardMatch, 'pages.js: no se encontró renderDashboard');
const dashboard = dashboardMatch[1];

assert.match(
  dashboard,
  /const summary = globalDataSummary\(\)/,
  'Dashboard: los KPI iniciales deben usar el resumen global, no los filtros de competencia'
);
assert.doesNotMatch(
  dashboard,
  /const summary = dataSummary\(\)/,
  'Dashboard: los KPI globales no deben volver a depender de dataSummary filtrado'
);
assert.match(
  dashboard,
  /const matches = getTopDivisionMatches\(\)/,
  'Dashboard: últimos y próximos partidos deben limitarse a Liga de Honor'
);
assert.match(
  dashboard,
  /m\.status === 'Programado' && m\.date >= localISODate\(\)/,
  'Dashboard: solo los partidos programados deben aparecer como próximos'
);
assert.match(
  dashboard,
  /getTopDivisionStandings\(['"]M['"]\)/,
  'Dashboard: debe mostrar posiciones LHC'
);
assert.match(
  dashboard,
  /getTopDivisionStandings\(['"]F['"]\)/,
  'Dashboard: debe mostrar posiciones LHD'
);
assert.match(
  dashboard,
  /const players = getTopDivisionPlayers\(\)/,
  'Dashboard: destacados deben limitarse a Liga de Honor'
);
assert.match(
  pages,
  /data-health-finished/,
  'Dashboard: la portada debe exponer cuántos partidos ya tienen resultado'
);
assert.match(
  pages,
  /data-health-scheduled/,
  'Dashboard: la portada debe exponer cuántos partidos aún no tienen resultado'
);
assert.match(
  dashboard,
  /Resultados LHC\/LHD pendientes/,
  'Dashboard: el vacío de resultados debe explicar que la importación está pendiente'
);
assert.match(
  dashboard,
  /Sin fechas futuras cargadas/,
  'Dashboard: el vacío de calendario debe explicar el límite de cobertura'
);

const matchScope = store.match(/export function getMatchesForTeamIds\(teamIds\) \{([\s\S]*?)\n\}/);
assert.ok(matchScope, 'store.js: no se encontró getMatchesForTeamIds');
assert.match(
  matchScope[1],
  /allowed\.has\(Number\(match\.homeTeamId\)\)\s*&&\s*allowed\.has\(Number\(match\.awayTeamId\)\)/,
  'store.js: un partido de competencia sólo debe entrar si ambos equipos pertenecen al alcance'
);

const topDivision = store.match(/function isTopHonorTeam\(team\) \{([\s\S]*?)\n\}/);
assert.ok(topDivision, 'store.js: no se encontró isTopHonorTeam');
assert.match(topDivision[1], /categoria\) !== ['"]mayores['"]/, 'Liga de Honor debe restringirse a Mayores');
assert.match(topDivision[1], /includes\(['"]plata['"]\)/, 'Liga de Honor debe excluir explícitamente Plata');
assert.match(topDivision[1], /lh\[cd\]/, 'Liga de Honor debe reconocer LHC/LHD');

assert.match(index, /id="data-health-scheduled">—<\/b><small>sin resultado<\/small>/, 'Dashboard: los no finalizados no siempre están programados (pueden estar suspendidos o cancelados)');
assert.match(pages, /const withoutResult = Math\.max\(0, matches - finished\)/, 'Dashboard: mostrar partidos sin resultado, no inferir estado programado');
assert.doesNotMatch(index, /id="data-health-scheduled">—<\/b><small>programados<\/small>/, 'Dashboard: no etiquetar todo partido sin resultado como programado');


// Exercise the actual bootstrap with independent, controlled summary/detail
// promises so both network completion orders are checked without live data.
const autoStart = script.match(/async function autoStart\(\) \{[\s\S]+$/)?.[0];
assert.ok(autoStart);
const injectedStart = autoStart.replace(/await Promise\.all\(\[[\s\S]*?\]\);/, 'fakeModules;');
assert.notEqual(injectedStart, autoStart);
function bootstrapHarness() {
  let resolveSummary, rejectDetail;
  const summary = new Promise(resolve => { resolveSummary = resolve; });
  const detail = new Promise((_, reject) => { rejectDetail = reject; });
  const elements = {
    'data-health-label': { textContent: 'Conectando…' },
    'data-health-meta': { textContent: 'Cargando la cobertura disponible' }
  };
  const noop = () => {};
  const fakeModules = [
    { state: { loaded: false }, loadData: () => detail },
    { renderShell: noop, initSettingsPage: noop, initReports: noop, renderLoadingStatus: noop, renderErrorStatus: noop },
    { renderDashboardSummary: () => {
      elements['data-health-label'].textContent = '12 partidos cargados';
      elements['data-health-meta'].textContent = 'cargando calendario…';
    }},
    {}, {}, { loadGlobalSummaryFast: () => summary },
  ];
  const ready = vm.runInNewContext(injectedStart + '\nautoStart()', {
    fakeModules, disposeBootstrapMenu: noop,
    console: { error: noop },
    showBootstrapError: error => { throw error; },
    document: {
      body: { dataset: { page: 'inicio' }, setAttribute: noop, removeAttribute: noop },
      getElementById: id => elements[id] ?? null,
      addEventListener: noop,
    },
  });
  return { resolveSummary, rejectDetail, ready, elements };
}

const noData = bootstrapHarness();
noData.rejectDetail(Error('offline'));
await noData.ready;
assert.equal(noData.elements['data-health-label'].textContent, 'Datos no disponibles');
assert.match(noData.elements['data-health-meta'].textContent, /reintentar/);
noData.resolveSummary(null);

const fastSummary = bootstrapHarness();
fastSummary.resolveSummary({});
await Promise.resolve();
fastSummary.rejectDetail(Error('detail failed'));
await fastSummary.ready;
assert.equal(fastSummary.elements['data-health-label'].textContent, '12 partidos cargados');
assert.match(fastSummary.elements['data-health-meta'].textContent, /no se pudo cargar el calendario/);

const slowSummary = bootstrapHarness();
slowSummary.rejectDetail(Error('detail failed'));
await slowSummary.ready;
slowSummary.resolveSummary({});
await Promise.resolve();
assert.equal(slowSummary.elements['data-health-label'].textContent, '12 partidos cargados');
assert.match(slowSummary.elements['data-health-meta'].textContent, /no se pudo cargar el calendario/);

console.log('Dashboard scope smoke test: OK');

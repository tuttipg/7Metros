import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { spawn, spawnSync } from 'node:child_process';
import { extname, join, normalize } from 'node:path';

const ROOT = process.cwd();
const USE_DEMO = process.argv.includes('--demo');
const USE_SAFE_PREVIEW = USE_DEMO || process.env.BROWSER_SMOKE_SAFE_PREVIEW === '1';
const PORT = USE_SAFE_PREVIEW ? 8765 : 4173;
const MIMES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp'
};

function findChrome() {
  if (process.env.CHROME_BIN) return process.env.CHROME_BIN;
  for (const command of ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser']) {
    const probe = spawnSync('which', [command], { encoding: 'utf8' });
    if (probe.status === 0 && probe.stdout.trim()) return probe.stdout.trim();
  }
  throw new Error('No se encontró Chrome/Chromium en el runner');
}

const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url || '/', `http://127.0.0.1:${PORT}`);
    const requested = decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname);
    const relative = normalize(requested).replace(/^[/\\]+/, '');
    if (!relative || relative.startsWith('..')) {
      res.writeHead(400); res.end('bad path'); return;
    }
    const data = await readFile(join(ROOT, relative));
    res.writeHead(200, {
      'Content-Type': MIMES[extname(relative).toLowerCase()] || 'application/octet-stream',
      'Cache-Control': 'no-store'
    });
    res.end(data);
  } catch {
    res.writeHead(404); res.end('not found');
  }
});

const chromeExecutable = findChrome();
let previewProcess = null;
if (USE_SAFE_PREVIEW) {
  previewProcess = spawn('python', ['preview_safe.py', '--port', String(PORT), ...(USE_DEMO ? ['--demo'] : [])], {
    stdio: ['ignore', 'ignore', 'pipe']
  });
  const deadline = Date.now() + 10000;
  let ready = false;
  while (Date.now() < deadline) {
    if (previewProcess.exitCode !== null) break;
    try {
      const response = await fetch(`http://127.0.0.1:${PORT}/index.html`, { signal: AbortSignal.timeout(750) });
      if (response.ok) { ready = true; break; }
    } catch {}
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  if (!ready) {
    previewProcess.kill('SIGTERM');
    throw new Error('preview_safe.py no inició correctamente');
  }
} else {
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(PORT, '127.0.0.1', resolve);
  });
}

const chromeProfile = await mkdtemp(join(tmpdir(), '7metros-browser-smoke-'));
const chrome = spawn(chromeExecutable, [
  '--headless=new',
  '--no-sandbox',
  '--disable-gpu',
  '--disable-dev-shm-usage',
  // Defense in depth: even apart from the demo CSP, make off-host traffic fail.
  ...(USE_DEMO ? ['--proxy-server=http://127.0.0.1:1'] : []),
  '--remote-debugging-port=0',
  '--remote-debugging-address=127.0.0.1',
  `--user-data-dir=${chromeProfile}`,
  'about:blank'
], { stdio: ['ignore', 'ignore', 'pipe'] });

let chromeError = null;
let startupLog = '';
chrome.once('error', error => { chromeError = error; });
chrome.stderr.setEncoding('utf8');
chrome.stderr.on('data', chunk => { startupLog = (startupLog + chunk).slice(-3000); });
const chromeClosed = new Promise(resolve => chrome.once('close', resolve));

async function waitForDebugger() {
  const deadline = Date.now() + 25000;
  while (Date.now() < deadline && !chromeError && chrome.exitCode === null && chrome.signalCode === null) {
    try {
      // Chrome writes its selected ephemeral port to this run's private profile.
      const active = await readFile(join(chromeProfile, 'DevToolsActivePort'), 'utf8');
      const port = active.split(/\r?\n/)[0];
      if (/^[1-9]\d{0,4}$/.test(port) && Number(port) <= 65535) {
        const origin = `http://127.0.0.1:${port}`;
        const response = await fetch(origin + '/json/version', { signal: AbortSignal.timeout(750) });
        if (response.ok && (await response.json()).webSocketDebuggerUrl?.startsWith(`ws://127.0.0.1:${port}/`)) {
          return origin;
        }
      }
    } catch {}
    await new Promise(resolve => setTimeout(resolve, 150));
  }
  throw new Error(`Chrome no abrió un puerto DevTools propio (código: ${chrome.exitCode ?? 'sin salida'}; señal: ${chrome.signalCode ?? 'ninguna'}).
${chromeError?.message || startupLog.trim() || 'No hubo diagnóstico de Chrome.'}`);
}

class Cdp {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.nextId = 1;
    this.pending = new Map();
    this.exceptions = [];
    this.requests = [];
  }
  async open() {
    await new Promise((resolve, reject) => {
      this.ws.addEventListener('open', resolve, { once: true });
      this.ws.addEventListener('error', reject, { once: true });
    });
    this.ws.addEventListener('message', event => {
      const message = JSON.parse(String(event.data));
      if (message.id && this.pending.has(message.id)) {
        const { resolve, reject } = this.pending.get(message.id);
        this.pending.delete(message.id);
        if (message.error) reject(new Error(message.error.message));
        else resolve(message.result || {});
        return;
      }
      if (message.method === 'Network.requestWillBeSent') {
        this.requests.push(message.params.request.url);
      }
      if (message.method === 'Runtime.exceptionThrown') {
        const detail = message.params?.exceptionDetails;
        this.exceptions.push(detail?.exception?.description || detail?.text || 'Runtime exception');
      }
    });
  }
  send(method, params = {}) {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  close() { this.ws.close(); }
}

async function createTab(debugOrigin) {
  const response = await fetch(debugOrigin + '/json/new?about:blank', { method: 'PUT', signal: AbortSignal.timeout(5000) });
  assert.ok(response.ok, 'Chrome debe permitir crear una pestaña de prueba');
  const target = await response.json();
  const cdp = new Cdp(target.webSocketDebuggerUrl);
  await cdp.open();
  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');
  if (USE_DEMO) await cdp.send('Network.enable');
  await cdp.send('Emulation.setDeviceMetricsOverride', {
    width: 412, height: 915, deviceScaleFactor: 2, mobile: true
  });
  return cdp;
}

async function loadPage(cdp, pathname, readyExpression, probeExpression = 'null') {
  cdp.exceptions = [];
  {
    await cdp.send('Page.navigate', { url: `http://127.0.0.1:${PORT}${pathname}` });
    const expression = `(async () => {
      const deadline = Date.now() + 30000;
      while (Date.now() < deadline) {
        try {
          if (${readyExpression}) break;
        } catch {}
        await new Promise(resolve => setTimeout(resolve, 150));
      }
      await new Promise(resolve => setTimeout(resolve, 300));
      return {
        ready: (() => { try { return Boolean(${readyExpression}); } catch { return false; } })(),
        html: document.documentElement.outerHTML,
        title: document.title,
        busy: document.body?.getAttribute('aria-busy') || '',
        probe: (() => { try { return (${probeExpression}); } catch { return null; } })()
      };
    })()`;
    const result = await cdp.send('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true
    });
    const value = result.result?.value;
    assert.ok(value?.ready, `${pathname}: la UI dinámica no llegó al estado esperado`);
    assert.equal(value.busy, '', `${pathname}: la página quedó marcada como cargando`);
    assert.deepEqual(cdp.exceptions, [], `${pathname}: no debe lanzar excepciones JS`);
    return value;
  }
}

async function evaluate(cdp, expression) {
  const response = await cdp.send('Runtime.evaluate', { expression, returnByValue: true });
  return response.result?.value;
}

async function waitForDemo(cdp, expression, message) {
  for (let attempt = 0; attempt < 70; attempt++) {
    try {
      if (await evaluate(cdp, expression)) return;
    } catch {
      // The current page may be changing while Chrome restores navigation.
    }
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  assert.fail(message);
}

async function runDemo(cdp) {
  const home = await loadPage(cdp, '/index.html',
    `document.querySelector('#data-health-label')?.textContent === '6 partidos cargados'`);
  assert.match(home.html, /data-preview-mode="demo"/);
  assert.match(home.html, /data-kpi="goals"[^>]*>97</);
  await evaluate(cdp, `(() => {
    document.querySelector('#mobile-search').click();
    const input = document.querySelector('#global-search-input');
    input.value = 'Horizonte';
    input.dispatchEvent(new Event('input', { bubbles: true }));
  })()`);
  await waitForDemo(cdp,
    `document.querySelector('#global-search-results a[href^="club.html"]')?.textContent.includes('Club Demo Horizonte')`,
    'La búsqueda móvil debe mostrar el club ficticio');
  await evaluate(cdp, `document.querySelector('#global-search-results a[href^="club.html"]').click()`);
  await waitForDemo(cdp,
    `location.pathname === '/club.html' && document.querySelector('#club-detail')?.textContent.includes('Club Demo Horizonte')`,
    'El resultado de búsqueda debe abrir una ficha con datos');
  const history = await cdp.send('Page.getNavigationHistory');
  await cdp.send('Page.navigateToHistoryEntry', { entryId: history.entries[history.currentIndex - 1].id });
  await waitForDemo(cdp,
    `location.pathname === '/index.html' && document.querySelector('#data-health-label')?.textContent === '6 partidos cargados'`,
    'Atrás debe recuperar la portada con datos');

  const matches = await loadPage(cdp, '/partidos.html', `document.querySelector('.match-row .vs')`);
  assert.match(matches.html, /<strong>27<span>–<\/span>24<\/strong>/, 'Mostrar el resultado ficticio 27–24');
  assert.match(matches.html, /<strong class="vs">VS<\/strong>/, 'El pendiente debe mostrar VS');
  assert.doesNotMatch(matches.html, /<strong>\s*0<span>–<\/span>0\s*<\/strong>/, 'No fabricar un 0–0');
  assert.match(matches.html, /<small>Programado<\/small><span class="match-time">18:30<\/span>/,
    'El horario debe acompañar el estado del partido programado');
  for (const width of [320, 390, 650, 940]) {
    await cdp.send('Emulation.setDeviceMetricsOverride', { width, height: 850, deviceScaleFactor: 1, mobile: true });
    await waitForDemo(cdp, `innerWidth === ${width}`, 'Chrome debe aplicar el ancho solicitado');
    const fits = await evaluate(cdp, `[...document.querySelectorAll('.match-row')].every(row => {
      const link = row.querySelector('.match-link');
      const names = [...row.querySelectorAll('.match-team > span:not(.mini-badge)')];
      return document.documentElement.scrollWidth <= innerWidth + 1 &&
        getComputedStyle(row.querySelector('.match-meta')).display !== 'none' &&
        link.getBoundingClientRect().height >= 44 &&
        names.length === 2 && names.every(name => name.scrollWidth <= name.clientWidth + 1);
    })`);
    assert.equal(fits, true, `Calendario legible y detalle accesible en ${width}px`);
  }
  await evaluate(cdp, `(() => {
    const filter = document.querySelector('#match-status');
    filter.value = 'Programado';
    filter.dispatchEvent(new Event('change', { bubbles: true }));
    const round = document.querySelector('#match-round');
    round.value = '2';
    round.dispatchEvent(new Event('change', { bubbles: true }));
  })()`);
  await waitForDemo(cdp, `document.querySelectorAll('.match-row').length === 1 &&
    document.querySelector('#match-count').textContent === '1 partido'`, 'El filtro debe actualizar el listado y conteo');
  assert.equal(await evaluate(cdp, `new URLSearchParams(location.search).get('estado')`), 'programados');
  assert.equal(await evaluate(cdp, `new URLSearchParams(location.search).get('rama')`), 'M');
  assert.equal(await evaluate(cdp, `new URLSearchParams(location.search).get('jornada')`), '2');
  await evaluate(cdp, `document.querySelector('.match-link').click()`);
  await waitForDemo(cdp, `location.pathname === '/partido.html' && new URLSearchParams(location.search).get('id') === '42' &&
    new URLSearchParams(location.search).get('estado') === 'programados' &&
    document.querySelector('.pro-match-score strong')?.textContent === 'VS' &&
    document.querySelector('[data-match-status]')?.textContent === 'PROGRAMADO'`, 'El botón móvil debe abrir la ficha programada');
  const matchHistory = await cdp.send('Page.getNavigationHistory');
  await cdp.send('Page.navigateToHistoryEntry', { entryId: matchHistory.entries[matchHistory.currentIndex - 1].id });
  await waitForDemo(cdp, `location.pathname === '/partidos.html' &&
    document.querySelector('#match-status')?.value === 'Programado' &&
    document.querySelector('#match-round')?.value === '2' &&
    document.querySelectorAll('.match-row').length === 1`, 'Atrás debe recuperar el filtro aplicado');
  const listReady = `location.pathname === '/partidos.html' &&
    new URLSearchParams(location.search).get('rama') === 'F' &&
    document.querySelector('#match-status')?.value === 'Finalizado' &&
    document.querySelector('#match-club')?.value === '1' &&
    document.querySelector('#match-order')?.value === 'asc' &&
    document.querySelector('#match-round')?.value === '1' &&
    document.querySelectorAll('.match-row').length === 1`;
  await loadPage(cdp, '/partidos.html?rama=F&estado=finalizados&club=1&orden=asc&jornada=1', listReady);
  // Navigate directly to simulate opening the detail link in a new tab.
  const detailPath = await evaluate(cdp, `document.querySelector('.match-link').getAttribute('href')`);
  await loadPage(cdp, '/' + detailPath, `document.querySelector('.pro-match-score strong')?.textContent === '23–23'`);
  assert.equal(await evaluate(cdp, `new URL(document.querySelector('#match-list-back').href).searchParams.has('id')`), false);
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1100, height: 850, deviceScaleFactor: 1, mobile: false });
  const writes = await evaluate(cdp, `(() => {
    // CI has no reliable OS clipboard; assert the value handed to the browser API.
    const writes = [];
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: {
      writeText: value => { writes.push(value); return Promise.resolve(); },
    } });
    document.querySelector('#match-share-button').click();
    return writes;
  })()`);
  await waitForDemo(cdp, `document.querySelector('#match-share-feedback').textContent === 'Enlace copiado.' &&
    document.querySelector('#match-share-fallback').hidden`,
    'El escritorio debe confirmar la copia cuando la API la acepta');
  const shared = new URL('/partido.html', `http://127.0.0.1:${PORT}`);
  shared.search = new URLSearchParams({ id: '43', rama: 'F', categoria: 'Mayores', division: '1º Division' });
  assert.deepEqual(writes, [shared.href], 'Debe intentar una sola copia con el enlace exacto de la ficha');
  assert.equal(await evaluate(cdp, `new URLSearchParams(location.search).get('club')`), '1',
    'Copiar no debe cambiar los filtros en la ficha de origen');
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 320, height: 850, deviceScaleFactor: 1, mobile: true });
  await evaluate(cdp, `(() => {
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: {
      writeText: async () => { throw new DOMException('denied for this test', 'NotAllowedError'); },
    } });
    document.querySelector('#match-share-button').click();
  })()`);
  await waitForDemo(cdp, `!document.querySelector('#match-share-fallback').hidden &&
    document.querySelector('#match-share-feedback').textContent.includes('No se pudo copiar')`,
    'Al denegar el portapapeles, debe ofrecer una URL con selección manual');
  const fallback = await evaluate(cdp, `(() => {
    const input = document.querySelector('#match-share-url');
    const button = document.querySelector('#match-share-button');
    return { url: input.value, selected: document.activeElement === input &&
      input.selectionStart === 0 && input.selectionEnd === input.value.length,
      fits: document.documentElement.scrollWidth <= innerWidth + 1 && button.getBoundingClientRect().height >= 44 };
  })()`);
  assert.deepEqual(fallback, { url: shared.href, selected: true, fits: true });
  await evaluate(cdp, `delete navigator.clipboard`);
  await evaluate(cdp, `document.querySelector('#match-list-back').click()`);
  await waitForDemo(cdp, listReady, 'Volver a partidos debe recuperar estado, club y orden sin depender de Atrás');
  await loadPage(cdp, shared.pathname + shared.search, `document.querySelector('.pro-match-score strong')?.textContent === '23–23' &&
    new URLSearchParams(document.querySelector('#match-list-back').search).get('rama') === 'F'`);
  await loadPage(cdp, '/partido.html?id=999999', `document.querySelector('#match-detail .empty-state') &&
    !document.querySelector('#match-share-button')`);
  await loadPage(cdp, '/partidos.html?rama=F&estado=finalizados&club=1&orden=asc&jornada=1', listReady);
  await evaluate(cdp, `(() => {
    const round = document.querySelector('#match-round');
    round.value = '';
    round.dispatchEvent(new Event('change', { bubbles: true }));
    const filter = document.querySelector('#match-status');
    filter.value = 'Programado';
    filter.dispatchEvent(new Event('change', { bubbles: true }));
  })()`);
  await waitForDemo(cdp, `document.querySelectorAll('.match-row').length === 2 &&
    document.querySelector('.match-row[data-result-pending] .result small')?.textContent === 'Resultado pendiente'`,
    'El partido pasado debe conservar su etiqueta al cambiar los filtros');
  await loadPage(cdp, '/partido.html?id=45&rama=F',
    `document.querySelector('[data-match-status]')?.textContent === 'RESULTADO PENDIENTE' &&
      document.querySelector('.pro-match-score strong')?.textContent === 'VS'`);
  await loadPage(cdp, '/partido.html?id=46&rama=F',
    `document.querySelector('[data-match-status]')?.textContent === 'SIN RESULTADO' &&
      document.querySelector('.pro-match-score strong')?.textContent === 'VS'`);
  await loadPage(cdp, '/partidos.html?rama=F&categoria=Mayores&division=1%C2%BA+Division&jornada=15&estado=finalizados&club=1&orden=asc',
    `document.querySelector('#match-round')?.value === '15' &&
      document.querySelector('#match-count')?.textContent === '0 partidos' &&
      document.querySelectorAll('.match-row').length === 0 &&
      document.querySelector('#matches-list')?.textContent.includes('No hay encuentros cargados para esta jornada')`);
  assert.ok(await evaluate(cdp, `(() => {
    const reset = document.querySelector('#match-reset');
    return !reset.hidden && reset.getBoundingClientRect().height >= 44 &&
      document.documentElement.scrollWidth <= innerWidth + 1 &&
      document.querySelector('#match-count').getAttribute('role') === 'status';
  })()`), 'La recuperación tiene un blanco táctil y anuncia el número de partidos');
  await evaluate(cdp, `document.querySelector('#match-reset').focus()`);
  await cdp.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: ' ', code: 'Space', windowsVirtualKeyCode: 32 });
  await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: ' ', code: 'Space', windowsVirtualKeyCode: 32 });
  await waitForDemo(cdp, `document.querySelectorAll('.match-row').length > 0 &&
    document.querySelector('#match-count').textContent !== '0 partidos' &&
    getComputedStyle(document.querySelector('#match-reset')).display === 'none' && document.activeElement?.id === 'match-status' &&
    document.querySelector('#match-status').value === '' && document.querySelector('#match-club').value === '' &&
    document.querySelector('#match-round').value === '' && document.querySelector('#match-order').value === 'desc'`,
  'Limpiar filtros debe recuperar los partidos con el teclado sin perder el foco');
  assert.deepEqual(await evaluate(cdp, `Object.fromEntries(new URLSearchParams(location.search))`),
    { rama: 'F', categoria: 'Mayores', division: '1º Division' });
  await loadPage(cdp, '/clubes.html?rama=F', `(() => {
    const badges = [...document.querySelectorAll('.club-card .club-badge')];
    const valid = badges.find(b => b.querySelector('span')?.textContent === 'HZ');
    const missing = badges.find(b => b.querySelector('span')?.textContent === 'RC');
    return valid?.querySelector('img.is-loaded')?.naturalWidth > 0 &&
      getComputedStyle(valid.querySelector('span')).visibility === 'hidden' &&
      Boolean(missing) && !missing.querySelector('img') &&
      getComputedStyle(missing.querySelector('span')).visibility === 'visible';
  })()`);
  await loadPage(cdp, '/jugador.html?id=21', `document.querySelector('#player-detail')?.textContent.includes('Alex Demo')`);
  const tie = await loadPage(cdp, '/posiciones.html?rama=F&division=1%C2%BA+Division',
    `document.querySelector('#standings-rule')?.textContent.includes('Igualdad provisional') &&
      [...document.querySelectorAll('#standings-body .standing-pos')].map(x => x.textContent).join(',') === '1,1'`);
  assert.match(tie.html, /No determina un campeón/);
  await loadPage(cdp, '/posiciones.html?rama=M&division=LHC+Hipotecario+Seguros',
    `document.querySelector('#standings-body')?.textContent.includes('Club Demo') &&
      !document.querySelector('#standings-rule section') &&
      [...document.querySelectorAll('#standings-body .standing-pos')].map(x => x.textContent).join(',') === '1,2'`);
  for (const sample of [
    { id: 41, team: 11, score: [27, 24], width: 320 },
    { id: 43, team: 13, score: [23, 23], width: 390 },
  ]) {
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: sample.width, height: 850, deviceScaleFactor: 1, mobile: true });
    await loadPage(cdp, '/partido.html?id=' + sample.id + '&team=' + sample.team,
      `document.querySelectorAll('.participation-panel .match-sheet-scroll').length === 2 &&
        document.querySelector('.pro-match-score strong')?.textContent === '${sample.score.join('–')}'`);
    const results = await evaluate(cdp, `[...document.querySelectorAll('.participation-panel .match-sheet-scroll')].map(sheet => {
      const table = sheet.querySelector('table');
      const bounds = sheet.getBoundingClientRect();
      const hint = document.getElementById(sheet.getAttribute('aria-describedby'));
      const goals = [...table.tBodies[0].rows].map(row => Number(row.cells[3].textContent));
      sheet.scrollLeft = sheet.scrollWidth;
      return {
        goals: goals.reduce((sum, n) => sum + n, 0), rows: goals.length,
        scrolls: sheet.scrollWidth > sheet.clientWidth && sheet.scrollLeft > 0,
        endVisible: table.tHead.rows[0].cells[6].getBoundingClientRect().right <= bounds.right + 1,
        playerPinned: table.tHead.rows[0].cells[1].getBoundingClientRect().left >= bounds.left - 1,
        hint: Boolean(hint?.getClientRects().length), keyboard: sheet.tabIndex === 0,
        pageFits: document.documentElement.scrollWidth <= innerWidth + 1 && scrollX === 0,
      };
    })`);
    assert.deepEqual(results, sample.score.map(goals => ({ goals, rows: 7, scrolls: true, endVisible: true,
      playerPinned: true, hint: true, keyboard: true, pageFits: true })),
      'Planillas con totales correctos y scroll independiente en ' + sample.width + 'px');
  }
  await loadPage(cdp, '/partido.html?id=42&team=12',
    `document.querySelector('.participation-panel')?.textContent.includes('Estadísticas pendientes')`);
  assert.equal(await evaluate(cdp, `document.querySelectorAll('.participation-panel .match-sheet-scroll').length`), 0,
    'Un partido sin resultado no muestra planillas de jugadores');
  const prefix = `http://127.0.0.1:${PORT}/`;
  assert.ok(cdp.requests.includes(prefix + 'preview-club-demo.svg'), 'El escudo ficticio válido se comprobó en Chrome');
  assert.ok(cdp.requests.includes(prefix + 'preview-missing-club-demo.svg'), 'El fallback debe cubrir una solicitud de imagen fallida');
  assert.ok(cdp.requests.some(url => url === prefix + 'preview-demo.mjs'), 'Debe utilizar el proveedor ficticio');
  assert.deepEqual(cdp.requests.filter(url => !url.startsWith(prefix)), [], 'No debe salir tráfico de la demo');
  assert.deepEqual(cdp.exceptions, []);
  console.log(`Browser demo smoke: búsqueda, fichas, partidos, posiciones y Atrás; ${cdp.requests.length} solicitudes locales.`);
}

async function runLive(cdp) {
  const scope = { rama: 'M', categoria: 'Mayores', division: 'LHC Hipotecario Seguros' };
  const scopedQuery = '?' + new URLSearchParams(scope);
  const verifiedClubId = '14'; // N. S. de Luján in the public LHC fixture.
  const matchesResult = await loadPage(cdp, '/partidos.html' + scopedQuery,
    `document.querySelector('#match-count')?.textContent?.trim() !== '—' && document.querySelector('.match-row')`);
  const matches = matchesResult.html;
  assert.match(matches, /<strong class="vs">VS<\/strong>/,
    'Partidos actuales sin marcador deben renderizar VS');
  assert.match(matches, /RESULTADO PENDIENTE|Resultado pendiente/i,
    'La interfaz debe comunicar que el resultado está pendiente');
  assert.doesNotMatch(matches, /<strong>\s*0<span>–<\/span>0\s*<\/strong>/,
    'No debe aparecer un 0–0 inventado');

  const standingsResult = await loadPage(cdp, '/posiciones.html',
    `document.querySelector('#standings-body')?.textContent?.trim().length > 0`);
  const standings = standingsResult.html;
  assert.match(standings, /Sin posiciones/,
    'La temporada sin resultados verificados no debe producir una tabla deportiva de ceros');

  const statsResult = await loadPage(cdp, '/estadisticas.html',
    `document.querySelector('#goals-list')?.textContent?.trim().length > 0`);
  const stats = statsResult.html;
  assert.match(stats, /Sin datos|Todavía no hay registros|Sin balance/i,
    'Sin participaciones verificadas de la temporada, los rankings deben quedar vacíos');

  const clubsResult = await loadPage(
    cdp,
    '/clubes.html' + scopedQuery,
    `document.querySelector('#club-count')?.textContent?.trim() !== '—' && document.querySelector('.club-card')`,
    `(() => {
      const cards = [...document.querySelectorAll('.club-card')];
      const clubId = node => new URL(node.href, location.href).searchParams.get('id');
      const card = cards.find(node => clubId(node) === ${JSON.stringify(verifiedClubId)});
      const badge = card?.querySelector('.club-badge');
      const img = badge?.querySelector('img');
      const fallback = badge?.querySelector(':scope > span');
      return {
        found: Boolean(card && badge && fallback),
        imagePresent: Boolean(img),
        imageLoaded: Boolean(img?.classList.contains('is-loaded')),
        imageOpacity: img ? getComputedStyle(img).opacity : null,
        fallbackVisibility: fallback ? getComputedStyle(fallback).visibility : null,
        fallbackOpacity: fallback ? getComputedStyle(fallback).opacity : null,
        href: card?.getAttribute('href') || '',
        scope: {
          rama: document.querySelector('#branch-select')?.value,
          categoria: document.querySelector('#category-select')?.value,
          division: document.querySelector('#division-select')?.value
        },
        cardIds: cards.map(clubId)
      };
    })()`
  );
  const clubs = clubsResult.html;
  assert.match(clubs, /Sin resultados verificados/,
    'Clubes sin resultados verificados deben comunicarlo en lugar de mostrar 0-0 derivados');
  const clubProbe = clubsResult.probe;
  assert.deepEqual(clubProbe?.scope, scope, 'El directorio debe respetar el alcance verificado');
  assert.equal(clubProbe?.found, true,
    `N. S. de Luján debe tener un badge/fallback en ese alcance (IDs visibles: ${clubProbe?.cardIds?.join(', ') || 'ninguno'})`);
  console.log(`Clubes (${USE_SAFE_PREVIEW ? 'preview seguro' : 'servidor estático'}): ${JSON.stringify(clubProbe.scope)}; ${clubProbe.cardIds.length} clubes; Luján id=${verifiedClubId}.`);
  if (clubsResult.probe?.imagePresent && !clubsResult.probe?.imageLoaded) {
    assert.equal(clubsResult.probe.imageOpacity, '0',
      'un escudo remoto que todavía no cargó debe ser invisible');
    assert.notEqual(clubsResult.probe.fallbackVisibility, 'hidden',
      'las iniciales deben seguir visibles mientras el escudo no cargue');
    assert.notEqual(clubsResult.probe.fallbackOpacity, '0',
      'el fallback no debe desaparecer por una imagen rota');
  }

  assert.ok(clubsResult.probe?.href, 'Clubes debe generar un enlace navegable para N. S. de Luján');
  const generatedClubUrl = new URL(clubsResult.probe.href, `http://127.0.0.1:${PORT}/clubes.html`);
  const clubProfilePath = generatedClubUrl.pathname + generatedClubUrl.search;
  const clubProfileResult = await loadPage(cdp, clubProfilePath,
    `document.querySelector('#club-detail .pro-club-hero') || document.querySelector('#club-detail .empty-state')`,
    `({
      hasProfile: Boolean(document.querySelector('#club-detail .pro-club-hero')),
      text: document.querySelector('#club-detail')?.textContent || '',
      href: location.pathname + location.search
    })`
  );
  assert.equal(clubProfileResult.probe?.hasProfile, true,
    `El enlace generado por Clubes debe abrir la ficha enriquecida; quedó en ${clubProfileResult.probe?.href}: ${clubProfileResult.probe?.text}`);
  const clubProfile = clubProfileResult.html;
  assert.match(clubProfile, /Estadísticas pendientes|Pendiente de planilla digital/,
    'La ficha enriquecida del club debe expresar que faltan datos deportivos oficiales');
  assert.doesNotMatch(clubProfile, /null goles|null PJ|undefined goles|undefined PJ/,
    'Las capas enriquecidas no deben imprimir valores nulos como estadísticas');
  assert.doesNotMatch(clubProfile, /<small>PTS<\/small><b>0<\/b>|<small>PJ<\/small><b>0<\/b>/,
    'Sin resultados verificados, el marcador del club debe usar guiones y no ceros');

  // Navigate to the previous browser history entry (real Chrome Back semantics).
  const historyState = await cdp.send('Page.getNavigationHistory');
  const previousEntry = historyState.entries?.[historyState.currentIndex - 1];
  assert.ok(previousEntry, 'La ficha del club debe tener una entrada anterior en Chrome');
  assert.match(previousEntry.url, /\/clubes\.html(?:[?#]|$)/,
    'La entrada anterior debe ser el listado de clubes');
  await cdp.send('Page.navigateToHistoryEntry', { entryId: previousEntry.id });
  let restored = false;
  for (let attempt = 0; attempt < 50; attempt++) {
    try {
      const state = await cdp.send('Runtime.evaluate', {
        expression: `({ path: location.pathname, hasCards: Boolean(document.querySelector('.club-card')) })`,
        returnByValue: true
      });
      if (state.result?.value?.path === '/clubes.html' && state.result.value.hasCards) {
        restored = true;
        break;
      }
    } catch {
      // Chrome may replace the execution context during history navigation.
    }
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  assert.equal(restored, true, 'Atrás de Chrome debe restaurar el listado de clubes');
  assert.deepEqual(cdp.exceptions, [], 'Atrás de Chrome no debe producir excepciones JS');

  const homeResult = await loadPage(cdp, '/index.html',
    `document.querySelector('[data-kpi="clubs"]')?.textContent?.trim() !== '—' && document.querySelector('#dashboard-highlights')?.textContent?.trim().length > 0`);
  const home = homeResult.html;
  assert.match(home, /Sin estadísticas verificadas de Liga de Honor/,
    'La portada no debe elegir líderes desde planteles sin participaciones oficiales');

  console.log('Browser smoke: Chrome Android viewport + Supabase read-only OK');
}

let cdp;
try {
  const debugOrigin = await waitForDebugger();
  cdp = await createTab(debugOrigin);
  if (USE_DEMO) await runDemo(cdp);
  else await runLive(cdp);
} finally {
  cdp?.close();
  if (!chromeError && chrome.exitCode === null && chrome.signalCode === null) chrome.kill('SIGTERM');
  await chromeClosed;
  if (previewProcess) previewProcess.kill('SIGTERM');
  else await new Promise(resolve => server.close(resolve));
  await rm(chromeProfile, { recursive: true, force: true, maxRetries: 3 });
}

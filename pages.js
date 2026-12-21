import {
  state, getPlayers, getPlayer, getPlayerMatchRows, getClubs, getClub, getMatches, getBaseClub,
  getMatch, getMatchParticipations, getStandings, dataSummary, filteredTeams,
  globalDataSummary, getTopDivisionMatches, getTopDivisionPlayers, getTopDivisionStandings
} from './store.js';
import {
  esc, initials, formatDateISO, formatShortDate, formatDayMonthISO, localISODate, metric, ageFromBirthDate,
  safeHttpUrl, normalizeText, bySpanishName, plural
} from './utils.js';
import { clubBadge, icon, dataFreshnessLabel } from './ui.js';
import { SEASON_ID } from './config.js';
import { CLAUSURA_2026_PLAYOFF_SOURCE, firstPlacePlayoffRule, hasVerifiedStandings } from './standings-core.mjs';
import { matchUiStatus } from './match-freshness-core.mjs';
import { matchDetailHref, matchListBackHref, matchRoundKey, readMatchListFilters, withMatchListFilters } from './match-list-query.mjs';

function emptyState(title, text = '', action = '') {
  return `<div class="empty-state"><span class="empty-icon">${icon('info')}</span><b>${esc(title)}</b>${text ? `<p>${esc(text)}</p>` : ''}${action}</div>`;
}

function resultPill(value) {
  if (!value) return '';
  const label = value === 'W' ? 'G' : value === 'D' ? 'E' : 'P';
  return `<span class="form-dot ${value.toLowerCase()}" title="${value === 'W' ? 'Ganado' : value === 'D' ? 'Empatado' : 'Perdido'}">${label}</span>`;
}

function clubLink(club) {
  if (!club) return '—';
  return `<a class="inline-club" href="club.html?id=${club.id}">${clubBadge(club, true)}<span>${esc(club.name)}</span></a>`;
}

function playerLink(player) {
  return `<a class="player-cell-link" href="jugador.html?id=${player.id}"><span class="avatar">${esc(initials(player.name))}</span><span><b>${esc(player.name)}</b><small>${esc(player.position || '')}</small></span></a>`;
}

function statMetric(value, digits = 0) {
  return value === null || value === undefined ? '—' : metric(value, digits);
}

function playerStatsLabel(player) {
  return player?.hasOfficialStats
    ? `${statMetric(player.goals)} goles · ${statMetric(player.matchesPlayed)} PJ`
    : 'Estadísticas pendientes';
}

function matchCard(match, listFilters, today) {
  const homeClub = getBaseClub(match.homeClubId) || { id: match.homeClubId, name: match.home, abbr: initials(match.home) };
  const awayClub = getBaseClub(match.awayClubId) || { id: match.awayClubId, name: match.away, abbr: initials(match.away) };
  const d = formatShortDate(match.date);
  const status = matchUiStatus(match, today);
  const middle = status.code === 'final'
    ? `<strong>${match.homeScore}<span>–</span>${match.awayScore}</strong><small>FINAL</small>`
    : `<strong class="vs">VS</strong><small>${esc(status.label)}</small>${status.code === 'scheduled'
      ? `<span class="match-time">${esc(match.time || 'Horario a confirmar')}</span>` : ''}`;

  return `<article class="card match-row"${status.code === 'result-pending' ? ' data-result-pending="true"' : ''}>
    <div class="match-date-box"><span>${d.day}</span><small>${d.month}</small></div>
    <div class="match-meta"><b>${esc(match.roundLabel)}</b><small>${formatDateISO(match.date)}</small></div>
    <div class="match-team home">${clubBadge(homeClub, true)}<span>${esc(match.home)}</span></div>
    <div class="result">${middle}</div>
    <div class="match-team away"><span>${esc(match.away)}</span>${clubBadge(awayClub, true)}</div>
    <a class="match-link" href="${esc(matchDetailHref(match.id, listFilters, state.filters, location.href))}" aria-label="Ver detalle de ${esc(match.home)} contra ${esc(match.away)}">Detalle →</a>
  </article>`;
}

function compactMatch(match) {
  const homeClub = getBaseClub(match.homeClubId) || { id: match.homeClubId, name: match.home, abbr: initials(match.home) };
  const awayClub = getBaseClub(match.awayClubId) || { id: match.awayClubId, name: match.away, abbr: initials(match.away) };
  const d = formatShortDate(match.date);
  const score = match.status === 'Finalizado' ? `${match.homeScore}–${match.awayScore}` : (match.status === 'Programado' ? (match.time || 'VS') : match.status);
  return `<a class="compact-match" href="partido.html?id=${match.id}"><span class="date-box"><b>${d.day}</b><small>${d.month}</small></span><span class="compact-team">${clubBadge(homeClub, true)}${esc(match.home)}</span><strong>${esc(score)}</strong><span class="compact-team right">${esc(match.away)}${clubBadge(awayClub, true)}</span></a>`;
}

function miniStandingsGroup(title, standings) {
  if (!hasVerifiedStandings(standings)) return `<section class="home-standings-group"><h3>${esc(title)}</h3>${emptyState('Sin posiciones', 'Todavía no hay resultados suficientes.')}</section>`;
  return `<section class="home-standings-group"><h3>${esc(title)}</h3><div class="mini-standings">${standings.slice(0, 5).map((club, i) => `<a href="club.html?id=${club.id}" class="mini-standing-row"><span class="standing-pos">${i + 1}</span>${clubBadge(club, true)}<b>${esc(club.name)}</b><span>${club.played} PJ</span><strong>${club.points} pts</strong></a>`).join('')}</div></section>`;
}

export function renderDashboardSummary(summary, { loadingDetail = false } = {}) {
  const safeSummary = summary || {};
  const clubs = Number(safeSummary.clubs || 0);
  const players = Number(safeSummary.players || 0);
  const matches = Number(safeSummary.matches || 0);
  const finished = Number(safeSummary.finished || 0);
  const goals = Number(safeSummary.goals || 0);
  const avgGoals = safeSummary.avgGoals === null || safeSummary.avgGoals === undefined
    ? null
    : Number(safeSummary.avgGoals);

  document.querySelector('[data-kpi="clubs"]')?.replaceChildren(document.createTextNode(metric(clubs)));
  document.querySelector('[data-kpi="players"]')?.replaceChildren(document.createTextNode(metric(players)));
  document.querySelector('[data-kpi="matches"]')?.replaceChildren(document.createTextNode(metric(matches)));
  document.querySelector('[data-kpi="goals"]')?.replaceChildren(document.createTextNode(metric(goals)));
  document.querySelector('[data-kpi="avgGoals"]')?.replaceChildren(document.createTextNode(avgGoals === null ? '—' : metric(avgGoals, 1)));

  const healthLabel = document.getElementById('data-health-label');
  const healthMeta = document.getElementById('data-health-meta');
  const healthFinished = document.getElementById('data-health-finished');
  const healthScheduled = document.getElementById('data-health-scheduled');
  const withoutResult = Math.max(0, matches - finished);

  if (healthLabel) healthLabel.textContent = matches ? `${metric(matches)} partidos cargados` : 'Base conectada';
  if (healthMeta) {
    healthMeta.textContent = loadingDetail
      ? `${metric(players)} jugadores · ${metric(clubs)} clubes · cargando calendario…`
      : `${metric(players)} jugadores · ${metric(clubs)} clubes · ${dataFreshnessLabel()}`;
  }
  if (healthFinished) healthFinished.textContent = metric(finished);
  if (healthScheduled) healthScheduled.textContent = metric(withoutResult);
}

function renderDashboard() {
  // Los cinco KPI del inicio son deliberadamente GLOBALES.
  const summary = globalDataSummary();
  renderDashboardSummary(summary);

  // La portada deportiva se concentra por defecto en las dos ramas de Liga de Honor.
  const matches = getTopDivisionMatches();
  const finished = matches.filter(m => m.status === 'Finalizado').sort((a, b) => `${b.date}${b.time}`.localeCompare(`${a.date}${a.time}`));
  const upcoming = matches.filter(m => m.status === 'Programado' && m.date >= localISODate()).sort((a, b) => `${a.date}${a.time}`.localeCompare(`${b.date}${b.time}`));

  const last = document.getElementById('dashboard-last');
  if (last) {
    last.innerHTML = finished.slice(0, 3).map(compactMatch).join('') || emptyState('Resultados LHC/LHD pendientes', 'El calendario está cargado, pero los resultados oficiales todavía no fueron importados.', '<a class="text-link" href="partidos.html">Ver calendario cargado →</a>');
  }

  const next = document.getElementById('dashboard-next');
  if (next) next.innerHTML = upcoming.slice(0, 4).map(compactMatch).join('') || emptyState('Sin fechas futuras cargadas', 'La programación LHC/LHD disponible no incluye encuentros posteriores a hoy.', '<a class="text-link" href="partidos.html">Explorar todos los partidos →</a>');

  const standingsRoot = document.getElementById('dashboard-standings');
  if (standingsRoot) {
    const lhc = getTopDivisionStandings('M');
    const lhd = getTopDivisionStandings('F');
    standingsRoot.innerHTML = `<div class="home-standings-groups">${miniStandingsGroup('LHC · Caballeros', lhc)}${miniStandingsGroup('LHD · Damas', lhd)}</div>`;
  }

  const high = document.getElementById('dashboard-highlights');
  if (high) {
    const players = getTopDivisionPlayers().filter(player => player.hasOfficialStats);
    if (!players.length) high.innerHTML = emptyState('Sin estadísticas verificadas de Liga de Honor', 'Los líderes de LHC y LHD aparecerán cuando existan participaciones asociadas a resultados finales verificados.');
    else {
      const goals = players.slice().sort((a, b) => Number(b.goals ?? -1) - Number(a.goals ?? -1))[0];
      const rate = players.filter(p => Number(p.matchesPlayed) > 0).slice().sort((a, b) => Number(b.goalsPerMatch ?? -1) - Number(a.goalsPerMatch ?? -1))[0] || goals;
      const played = players.slice().sort((a, b) => Number(b.matchesPlayed ?? -1) - Number(a.matchesPlayed ?? -1))[0];
      const discipline = players.slice().sort((a, b) => Number(b.sanctions ?? -1) - Number(a.sanctions ?? -1))[0];
      const cards = [
        [goals, 'GOLEADOR LIGA DE HONOR', goals?.goals, 'goles'],
        [rate, 'GOLES / PARTIDO', rate?.goalsPerMatch, 'promedio'],
        [played, 'MÁS PARTIDOS', played?.matchesPlayed, 'partidos'],
        [discipline, 'SANCIONES', discipline?.sanctions, 'totales']
      ];
      high.innerHTML = cards.map(([p, label, value, unit]) => `<a class="highlight-item" href="jugador.html?id=${p.id}"><span class="highlight-kicker">${label}</span><span class="avatar large">${esc(initials(p.name))}</span><b class="highlight-name">${esc(p.name)}</b><span class="highlight-club">${esc(p.club)} · ${p.branch === 'F' ? 'LHD' : 'LHC'}</span><strong class="highlight-number">${value === null || value === undefined ? '—' : (typeof value === 'number' && !Number.isInteger(value) ? metric(value, 1) : metric(value))}</strong><span class="highlight-unit">${unit}</span></a>`).join('');
    }
  }
}

function renderClubes() {
  const grid = document.getElementById('club-grid');
  if (!grid) return;
  const search = document.getElementById('club-search');
  const sort = document.getElementById('club-sort');
  const count = document.getElementById('club-count');

  if (search && !search.dataset.bound) { search.dataset.bound = '1'; search.addEventListener('input', renderClubes); }
  if (sort && !sort.dataset.bound) { sort.dataset.bound = '1'; sort.addEventListener('change', renderClubes); }

  const term = normalizeText(search?.value || '');
  let clubs = getClubs().filter(c => normalizeText(c.name).includes(term));
  const mode = sort?.value || 'points';
  clubs.sort((a, b) => mode === 'name'
    ? bySpanishName(a.name, b.name)
    : mode === 'goals'
      ? Number(b.gf ?? -1) - Number(a.gf ?? -1)
      : Number(b.points ?? -1) - Number(a.points ?? -1) || Number(b.gd ?? -1) - Number(a.gd ?? -1) || bySpanishName(a.name, b.name));

  if (count) count.textContent = plural(clubs.length, 'club', 'clubes');
  if (!clubs.length) { grid.innerHTML = emptyState('No encontramos clubes', term ? 'Probá con otra búsqueda.' : 'No hay clubes para estos filtros.'); return; }

  grid.innerHTML = clubs.map(club => {
    const hasResults = club.played > 0;
    const summary = hasResults ? `${club.played} partidos · ${club.gf} GF · ${club.ga} GC` : 'Sin resultados verificados';
    const points = hasResults ? club.points : '—';
    const gd = hasResults ? `${club.gd >= 0 ? '+' : ''}${club.gd}` : '—';
    return `<a class="card club-card" href="club.html?id=${club.id}"><div class="club-card-head">${clubBadge(club)}<div><span class="mini-label">CLUB</span><h3>${esc(club.name)}</h3><p>${summary}</p></div></div><div class="club-card-stats"><span><b>${points}</b>Puntos</span><span><b>${club.players}</b>Jugadores</span><span><b>${gd}</b>Diferencia</span></div><div class="club-card-form"><span>Forma</span><div>${club.form.length ? club.form.map(resultPill).join('') : '<small>Sin resultados</small>'}</div><strong>Ver club →</strong></div></a>`;
  }).join('');
}

// Los enlaces internos generan IDs decimales canónicos. Number(...) solo
// aceptaría también "01", "1e2" o IDs duplicados, resolviendo otra ficha.
function routeEntityId() {
  const ids = new URLSearchParams(location.search).getAll('id');
  if (ids.length !== 1 || !/^[1-9][0-9]*$/.test(ids[0])) return null;
  const id = Number(ids[0]);
  return Number.isSafeInteger(id) ? id : null;
}

function renderClubDetail() {
  const root = document.getElementById('club-detail');
  if (!root) return;
  const id = routeEntityId();
  const club = id === null ? null : getClub(id);
  if (!club) { root.innerHTML = emptyState('Club no disponible', 'No encontramos este club en la competencia seleccionada.', '<a class="btn" href="clubes.html">Volver a clubes</a>'); return; }

  const header = document.querySelector('.page-header h1');
  const sub = document.querySelector('.page-header p');
  if (header) header.textContent = club.name;
  if (sub) sub.textContent = club.played
    ? `Ficha del club · ${club.played} partidos con resultado verificado`
    : 'Ficha del club · sin resultados verificados cargados';
  document.title = `${club.name} — 7Metros`;

  const players = getPlayers().filter(p => p.clubId === club.id).sort((a, b) => Number(b.goals ?? -1) - Number(a.goals ?? -1) || bySpanishName(a.name, b.name));
  const statPlayers = players.filter(player => player.hasOfficialStats);
  const matches = getMatches().filter(m => m.homeClubId === club.id || m.awayClubId === club.id).sort((a, b) => `${b.date}${b.time}`.localeCompare(`${a.date}${a.time}`));
  const positions = ['Arquero', 'Extremo', 'Lateral', 'Central', 'Pivote', 'Sin posición'];

  root.innerHTML = `
    <section class="card club-hero">
      <div class="club-hero-main">${clubBadge(club)}<div><span class="section-kicker">CLUB</span><h2>${esc(club.name)}</h2><div class="form-line"><span>Últimos resultados</span>${club.form.length ? club.form.map(resultPill).join('') : '<small>Sin resultados</small>'}</div></div></div>
      <div class="hero-stat-grid"><div><small>PTS</small><b>${club.played ? club.points : '—'}</b></div><div><small>PJ</small><b>${club.played || '—'}</b></div><div><small>PG</small><b>${club.played ? club.won : '—'}</b></div><div><small>GF</small><b>${club.played ? club.gf : '—'}</b></div><div><small>GC</small><b>${club.played ? club.ga : '—'}</b></div><div><small>DIF</small><b>${club.played ? `${club.gd >= 0 ? '+' : ''}${club.gd}` : '—'}</b></div></div>
    </section>
    <section class="club-detail-grid">
      <article class="card section-card"><div class="section-head"><div><span class="section-kicker">RENDIMIENTO</span><h2>Goleadores del club</h2></div><a href="estadisticas.html">Estadísticas</a></div><div class="leader-list">${statPlayers.slice(0, 5).map((p, i) => `<a class="leader-row" href="jugador.html?id=${p.id}"><span class="rank">${i + 1}</span><span class="leader-name">${esc(p.name)}<small>#${esc(p.number)} · ${esc(p.position)}</small></span><span class="leader-value">${statMetric(p.goals)}<small>goles</small></span></a>`).join('') || emptyState('Sin estadísticas oficiales', 'Todavía no hay participaciones de partidos con resultado verificado para este club.')}</div></article>
      <article class="card section-card"><div class="section-head"><div><span class="section-kicker">CALENDARIO</span><h2>Últimos partidos</h2></div><a href="partidos.html">Ver todos</a></div><div>${matches.slice(0, 5).map(compactMatch).join('') || emptyState('Sin partidos', 'No hay encuentros para este club.')}</div></article>
    </section>
    <section class="card section-card roster-section"><div class="section-head"><div><span class="section-kicker">PLANTEL</span><h2>${players.length} jugadores</h2></div><a href="planteles.html">Ver planteles</a></div><div class="roster-grid compact-roster">${positions.map(pos => { const list = players.filter(p => p.position === pos); if (!list.length) return ''; return `<section class="position-column"><h3>${esc(pos.toUpperCase())}<span>${list.length}</span></h3>${list.map(p => `<a class="roster-player" href="jugador.html?id=${p.id}"><span class="avatar number">${esc(p.number)}</span><div><b>${esc(p.name)}</b><small>${playerStatsLabel(p)}</small></div></a>`).join('')}</section>`; }).join('')}</div></section>`;
}

function renderJugadores() {
  const tbody = document.getElementById('players-body');
  if (!tbody) return;
  const search = document.getElementById('player-search');
  const clubSelect = document.getElementById('player-club');
  const positionSelect = document.getElementById('player-position');
  const sortSelect = document.getElementById('player-sort');
  const count = document.getElementById('player-count');

  if (clubSelect) {
    const current = clubSelect.value;
    const options = getClubs().slice().sort((a, b) => bySpanishName(a.name, b.name));
    clubSelect.innerHTML = '<option value="">Todos los clubes</option>' + options.map(c => `<option value="${c.id}" ${String(c.id) === current ? 'selected' : ''}>${esc(c.name)}</option>`).join('');
  }
  [[search, 'input'], [clubSelect, 'change'], [positionSelect, 'change'], [sortSelect, 'change']].forEach(([el, event]) => {
    if (el && !el.dataset.bound) { el.dataset.bound = '1'; el.addEventListener(event, renderJugadores); }
  });

  const term = normalizeText(search?.value || '');
  const clubId = Number(clubSelect?.value || 0);
  const pos = positionSelect?.value || '';
  const mode = sortSelect?.value || 'goals';
  let players = getPlayers().filter(p => (!term || normalizeText(`${p.name} ${p.club}`).includes(term)) && (!clubId || p.clubId === clubId) && (!pos || p.position === pos));
  players.sort((a, b) => mode === 'name'
    ? bySpanishName(a.name, b.name)
    : mode === 'matches'
      ? Number(b.matchesPlayed ?? -1) - Number(a.matchesPlayed ?? -1) || Number(b.goals ?? -1) - Number(a.goals ?? -1)
      : Number(b.goals ?? -1) - Number(a.goals ?? -1) || Number(b.matchesPlayed ?? -1) - Number(a.matchesPlayed ?? -1));
  if (count) count.textContent = plural(players.length, 'jugador', 'jugadores');

  tbody.innerHTML = players.map(p => `<tr><td>${playerLink(p)}</td><td><a href="club.html?id=${p.clubId}">${esc(p.club)}</a></td><td><span class="dorsal">${esc(p.number)}</span></td><td><span class="tag">${esc(p.position)}</span></td><td>${statMetric(p.matchesPlayed)}</td><td><b>${statMetric(p.goals)}</b></td><td>${statMetric(p.goalsPerMatch, 1)}</td><td>${statMetric(p.sanctions)}</td><td><a class="row-action" href="jugador.html?id=${p.id}">Ver →</a></td></tr>`).join('') || `<tr><td colspan="9">${emptyState('No encontramos jugadores', term ? 'Probá con otros filtros.' : 'No hay planteles cargados para esta selección.')}</td></tr>`;
}

function renderPlayerDetail() {
  const root = document.getElementById('player-detail');
  if (!root) return;
  const id = routeEntityId();
  const player = id === null ? null : getPlayer(id);
  if (!player) { root.innerHTML = emptyState('Jugador no disponible', 'No encontramos este jugador en la competencia seleccionada.'); return; }
  const age = ageFromBirthDate(player.birthDate);
  const rows = getPlayerMatchRows(player.id);
  const club = getClub(player.clubId) || { id: player.clubId, name: player.club, abbr: initials(player.club) };
  const header = document.querySelector('.page-header h1');
  const sub = document.querySelector('.page-header p');
  if (header) header.textContent = player.name;
  if (sub) sub.textContent = `${player.club} · ${player.position}`;
  document.title = `${player.name} — 7Metros`;

  const recent = rows.slice(0, 8);
  const recentGoals = recent.filter(row => Number.isFinite(row.goals));
  const maxGoals = Math.max(1, ...recentGoals.map(r => r.goals));
  root.innerHTML = `
    <section class="card player-hero">
      <div class="player-identity"><span class="player-avatar-xl">${esc(initials(player.name))}</span><div><span class="section-kicker">JUGADOR</span><h2>${esc(player.name)}</h2><a class="player-club-link" href="club.html?id=${club.id}">${clubBadge(club, true)}${esc(player.club)}</a><div class="player-tags"><span>#${esc(player.number)}</span><span>${esc(player.position)}</span>${player.dominantArm ? `<span>Brazo ${esc(player.dominantArm)}</span>` : ''}</div></div></div>
      <div class="player-bio">${age !== null ? `<div><small>EDAD</small><b>${age}</b></div>` : ''}${player.height ? `<div><small>ALTURA</small><b>${player.height} cm</b></div>` : ''}${player.weight ? `<div><small>PESO</small><b>${player.weight} kg</b></div>` : ''}</div>
    </section>
    <section class="player-kpi-grid">
      <article class="card player-kpi"><span>PJ</span><b>${statMetric(player.matchesPlayed)}</b><small>con participación oficial</small></article>
      <article class="card player-kpi featured"><span>GOLES</span><b>${statMetric(player.goals)}</b><small>en planillas verificadas</small></article>
      <article class="card player-kpi"><span>G / PARTIDO</span><b>${statMetric(player.goalsPerMatch, 1)}</b><small>promedio verificado</small></article>
      <article class="card player-kpi"><span>SANCIONES</span><b>${statMetric(player.sanctions)}</b><small>${player.hasOfficialStats ? `${statMetric(player.twoMin)}×2min · ${statMetric(player.red)} rojas` : 'sin datos oficiales'}</small></article>
    </section>
    <section class="player-detail-grid">
      <article class="card section-card"><div class="section-head"><div><span class="section-kicker">FORMA RECIENTE</span><h2>Goles por partido</h2></div></div>${recentGoals.length ? `<div class="spark-bars">${recentGoals.slice().reverse().map(r => `<a href="partido.html?id=${r.match.id}" class="spark-item" title="${esc(r.match.home)} vs ${esc(r.match.away)}: ${r.goals} goles"><div class="spark-track"><span style="--h:${Math.max(8, Math.round((r.goals / maxGoals) * 100))}%"></span></div><b>${r.goals}</b><small>${formatDayMonthISO(r.match.date)}</small></a>`).join('')}</div>` : emptyState('Sin goles verificados', 'No hay participaciones oficiales con goles disponibles para graficar.')}</article>
      <article class="card section-card"><div class="section-head"><div><span class="section-kicker">DISCIPLINA</span><h2>Sanciones</h2></div></div><div class="discipline-grid"><div><span class="tag gold">2 MIN</span><b>${statMetric(player.twoMin)}</b></div><div><span class="tag yellow">AMARILLAS</span><b>${statMetric(player.yellow)}</b></div><div><span class="tag red">ROJAS</span><b>${statMetric(player.red)}</b></div></div></article>
    </section>
    <section class="card section-card"><div class="section-head"><div><span class="section-kicker">PARTIDOS</span><h2>Rendimiento reciente</h2></div></div><div class="table-scroll"><table class="data-table"><thead><tr><th>FECHA</th><th>PARTIDO</th><th>RESULTADO</th><th>GOLES</th><th>2MIN</th><th></th></tr></thead><tbody>${recent.map(r => { const m = r.match; const score = m.status === 'Finalizado' ? `${m.homeScore}–${m.awayScore}` : esc(m.status); return `<tr><td>${formatDateISO(m.date)}</td><td><b>${esc(m.home)}</b> vs ${esc(m.away)}</td><td>${score}</td><td><b>${statMetric(r.goals)}</b></td><td>${statMetric(r.twoMin)}</td><td><a class="row-action" href="partido.html?id=${m.id}">Ver partido →</a></td></tr>`; }).join('') || `<tr><td colspan="6">${emptyState('Sin participaciones', 'Todavía no hay partidos asociados a este jugador.')}</td></tr>`}</tbody></table></div></section>
    <section class="card advanced-player-teaser"><div class="teaser-target">${icon('goal')}</div><div><span class="section-kicker">PRÓXIMAMENTE CON VIDEO</span><h2>Mapa de lanzamiento, zonas y clips</h2><p>La ficha está preparada para incorporar tiros, efectividad, ubicación en cancha y acceso al timestamp del video cuando el pipeline de IA genere esos eventos.</p></div></section>`;
}

function renderPlanteles() {
  const select = document.getElementById('roster-club');
  const root = document.getElementById('roster-wrap');
  if (!root || !select) return;
  const clubs = getClubs().slice().sort((a, b) => bySpanishName(a.name, b.name));
  const current = Number(select.value || 0);
  select.innerHTML = clubs.map(c => `<option value="${c.id}" ${c.id === current ? 'selected' : ''}>${esc(c.name)}</option>`).join('');
  if (!select.dataset.bound) { select.dataset.bound = '1'; select.addEventListener('change', renderPlanteles); }
  if (!clubs.length) { root.innerHTML = emptyState('Sin planteles', 'No hay clubes disponibles con estos filtros.'); return; }
  const clubId = Number(select.value || clubs[0].id);
  if (!clubs.some(c => c.id === clubId)) select.value = String(clubs[0].id);
  const actualId = Number(select.value || clubs[0].id);
  const club = getClub(actualId) || clubs[0];
  const players = getPlayers().filter(p => p.clubId === actualId).sort((a, b) => Number(a.number || 999) - Number(b.number || 999));
  const positions = ['Arquero', 'Extremo', 'Lateral', 'Central', 'Pivote', 'Sin posición'];
  document.getElementById('roster-title').textContent = `Plantel — ${club.name}`;
  document.getElementById('roster-count').textContent = plural(players.length, 'jugador', 'jugadores');
  root.innerHTML = positions.map(pos => { const list = players.filter(p => p.position === pos); if (!list.length) return ''; return `<section class="card position-column"><h3>${esc(pos.toUpperCase())}<span>${list.length}</span></h3>${list.map(p => `<a class="roster-player" href="jugador.html?id=${p.id}"><span class="avatar number">${esc(p.number)}</span><div><b>${esc(p.name)}</b><small>${playerStatsLabel(p)}</small></div><span class="row-chevron">›</span></a>`).join('')}</section>`; }).join('') || emptyState('Plantel vacío', 'No hay jugadores cargados para este club.');
}

function renderPartidos() {
  const root = document.getElementById('matches-list');
  if (!root) return;
  const status = document.getElementById('match-status');
  const clubSelect = document.getElementById('match-club');
  const order = document.getElementById('match-order');
  const roundSelect = document.getElementById('match-round');
  const count = document.getElementById('match-count');
  const reset = document.getElementById('match-reset');
  const initial = root.dataset.filtersBound ? null : readMatchListFilters(location.search);
  const scopeBefore = root.dataset.scope;
  const scopeNow = JSON.stringify([state.filters.rama, state.filters.categoria, state.filters.division]);
  if (initial && status) status.value = initial.status;
  if (initial && order) order.value = initial.order;
  if (clubSelect) {
    const current = initial?.club ?? clubSelect.value;
    clubSelect.innerHTML = '<option value="">Todos los clubes</option>' + getClubs().slice().sort((a,b)=>bySpanishName(a.name,b.name)).map(c => `<option value="${c.id}" ${String(c.id) === current ? 'selected' : ''}>${esc(c.name)}</option>`).join('');
  }
  const scopedMatches = getMatches();
  if (roundSelect) {
    const selected = initial?.round ?? roundSelect.value;
    const observed = new Set(scopedMatches.map(match => matchRoundKey(match.round)));
    const roundKeys = [...observed].filter(key => key !== 'sin-jornada').sort((a, b) => Number(a) - Number(b));
    if (observed.has('sin-jornada')) roundKeys.push('sin-jornada');
    if (selected && !observed.has(selected)) roundKeys.push(selected);
    roundSelect.innerHTML = '<option value="">Todas las jornadas</option>' + roundKeys.map(key => {
      const label = key === 'sin-jornada' ? 'Sin número de jornada' : `Fecha ${key}`;
      return `<option value="${key}">${label}${observed.has(key) ? '' : ' (sin partidos cargados)'}</option>`;
    }).join('');
    roundSelect.value = selected;
  }
  root.dataset.scope = scopeNow;
  function syncMatchListUrl() {
    const next = withMatchListFilters(location.href, {
      status: status?.value || '', club: clubSelect?.value || '', order: order?.value || 'desc',
      round: roundSelect?.value || '',
    }, state.filters);
    if (next.href === location.href) return;
    try {
      history.replaceState(history.state, '', next.pathname + next.search + next.hash);
    } catch {
      // Filters remain usable if the environment disallows history changes.
    }
  }
  if (scopeBefore && scopeBefore !== scopeNow) syncMatchListUrl();
  if (!root.dataset.filtersBound) {
    root.dataset.filtersBound = '1';
    reset?.addEventListener('click', () => {
      for (const select of [status, clubSelect, roundSelect]) {
        if (select) select.value = '';
      }
      if (order) order.value = 'desc';
      // Keep keyboard focus inside the toolbar when the reset button disappears.
      status?.focus();
      syncMatchListUrl();
      renderPartidos();
    });
    for (const el of [status, clubSelect, roundSelect, order]) {
      el?.addEventListener('change', () => {
        syncMatchListUrl();
        renderPartidos();
      });
    }
  }
  const statusValue = status?.value || '';
  const clubId = Number(clubSelect?.value || 0);
  const roundValue = roundSelect?.value || '';
  const matches = scopedMatches.filter(m => (!statusValue || m.status === statusValue) &&
    (!clubId || m.homeClubId === clubId || m.awayClubId === clubId) &&
    (!roundValue || matchRoundKey(m.round) === roundValue));
  const dir = order?.value || 'desc';
  if (reset) reset.hidden = !(statusValue || clubId || roundValue || dir !== 'desc');
  matches.sort((a,b) => dir === 'asc' ? `${a.date}${a.time}`.localeCompare(`${b.date}${b.time}`) : `${b.date}${b.time}`.localeCompare(`${a.date}${a.time}`));
  if (count) count.textContent = plural(matches.length, 'partido', 'partidos');
  const listFilters = { status: statusValue, club: clubSelect?.value || '', round: roundValue, order: dir };
  const today = localISODate();
  root.innerHTML = matches.map(match => matchCard(match, listFilters, today)).join('') || emptyState('No hay partidos', roundValue && !scopedMatches.some(match => matchRoundKey(match.round) === roundValue)
    ? 'No hay encuentros cargados para esta jornada en la competencia seleccionada.'
    : 'No encontramos encuentros con estos filtros.');
}

function participationTable(rows, title, club) {
  const goalValues = rows.map(row => row.goals).filter(value => Number.isFinite(value));
  const total = rows.length && goalValues.length === rows.length
    ? goalValues.reduce((sum, value) => sum + value, 0)
    : null;
  const summary = total === null ? 'Goles sin consolidar' : `${total} goles en planilla`;
  return `<article class="card section-card match-team-stats"><div class="section-head"><div>${clubBadge(club, true)}<div><span class="section-kicker">${esc(title)}</span><h2>${esc(club.name)}</h2></div></div><span>${summary}</span></div>${rows.length ? `<p class="match-sheet-hint" id="match-sheet-hint-${title.toLowerCase()}">Deslizá la planilla hacia los costados para ver todas las columnas.</p>` : ''}<div class="table-scroll match-sheet-scroll"${rows.length ? ` tabindex="0" role="region" aria-label="Planilla ${title.toLowerCase()}: ${esc(club.name)}" aria-describedby="match-sheet-hint-${title.toLowerCase()}"` : ''}><table class="data-table compact"><thead><tr><th>#</th><th>JUGADOR</th><th>POS.</th><th>G</th><th>2MIN</th><th>TA</th><th>TR</th></tr></thead><tbody>${rows.map(r => `<tr><td><span class="dorsal">${esc(r.number)}</span></td><td><a href="jugador.html?id=${r.playerId}"><b>${esc(r.playerName)}</b></a></td><td>${esc(r.position)}</td><td><b>${statMetric(r.goals)}</b></td><td>${statMetric(r.twoMin)}</td><td>${statMetric(r.yellow)}</td><td>${statMetric(r.red)}</td></tr>`).join('') || `<tr><td colspan="7">${emptyState('Sin detalle de jugadores', 'No hay participaciones oficiales disponibles para este equipo en el partido.')}</td></tr>`}</tbody></table></div></article>`;
}

function renderMatchDetail() {
  const root = document.getElementById('match-detail');
  if (!root) return;
  const back = document.getElementById('match-list-back');
  if (back) back.href = matchListBackHref(location.href, state.filters);
  const id = routeEntityId();
  const match = id === null ? null : getMatch(id);
  if (!match) { root.innerHTML = emptyState('Partido no disponible', 'No encontramos este partido en la competencia seleccionada.'); return; }
  const home = getBaseClub(match.homeClubId) || { id: match.homeClubId, name: match.home, abbr: initials(match.home) };
  const away = getBaseClub(match.awayClubId) || { id: match.awayClubId, name: match.away, abbr: initials(match.away) };
  const homeRows = getMatchParticipations(match.id, match.homeTeamId);
  const awayRows = getMatchParticipations(match.id, match.awayTeamId);
  const status = matchUiStatus(match, localISODate());
  const planilla = safeHttpUrl(match.planillaUrl);
  const video = safeHttpUrl(match.videoUrl);
  const header = document.querySelector('.page-header h1');
  const sub = document.querySelector('.page-header p');
  if (header) header.textContent = `${match.home} vs ${match.away}`;
  if (sub) sub.textContent = `${match.roundLabel} · ${formatDateISO(match.date)}${match.time ? ` · ${match.time}` : ''}`;
  document.title = `${match.home} vs ${match.away} — 7Metros`;

  const sourceActions = [
    planilla ? `<a class="btn light" href="${esc(planilla)}" target="_blank" rel="noopener noreferrer">${icon('clipboard')}Planilla oficial${icon('external')}</a>` : '',
    video ? `<a class="btn light" href="${esc(video)}" target="_blank" rel="noopener noreferrer">${icon('ball')}Ver video${icon('external')}</a>` : ''
  ].filter(Boolean).join('');

  root.innerHTML = `
    <section class="card match-hero">
      <div class="match-hero-meta"><span>${esc(match.roundLabel)}</span><b>${formatDateISO(match.date)}</b><small>${esc(match.time || 'Horario no informado')}</small></div>
      <div class="match-hero-team home">${clubBadge(home)}<a href="club.html?id=${home.id}">${esc(match.home)}</a></div>
      <div class="match-hero-score"><strong>${match.status === 'Finalizado' ? `${match.homeScore}<i>–</i>${match.awayScore}` : '<span class="vs">VS</span>'}</strong><span class="status-pill ${match.status === 'Finalizado' ? '' : 'gold'}">${esc(status.label.toUpperCase())}</span></div>
      <div class="match-hero-team away">${clubBadge(away)}<a href="club.html?id=${away.id}">${esc(match.away)}</a></div>
    </section>
    ${(sourceActions || match.notes) ? `<section class="match-source-row">${sourceActions}<div class="source-note"><span>${icon('info')}</span><p>${match.notes ? esc(match.notes) : 'Las fuentes vinculadas permiten volver al documento o video original del partido.'}</p></div></section>` : ''}
    ${match.status === 'Finalizado'
      ? `<section class="match-stats-grid">${participationTable(homeRows, 'LOCAL', home)}${participationTable(awayRows, 'VISITANTE', away)}</section>`
      : `<section class="card info-callout"><span>${icon('info')}</span><div><b>Estadísticas pendientes</b><p>7Metros no publica goles, sanciones ni rendimiento individual hasta que el partido tenga un marcador final verificado.</p></div></section>`}
    <section class="card section-card traceability-card"><div class="trace-icon">${icon('database')}</div><div><span class="section-kicker">TRAZABILIDAD 7METROS</span><h2>Partido → participación → fuente</h2><p>Esta ficha conserva la relación entre el resultado, los jugadores registrados y las fuentes disponibles. El mismo principio se usará para enlazar eventos de IA con timestamps de video.</p></div></section>`;
}

function renderStandings() {
  const tbody = document.getElementById('standings-body');
  if (!tbody) return;
  const standings = getStandings();
  if (!hasVerifiedStandings(standings)) {
    const notice = document.getElementById('standings-rule');
    if (notice) notice.innerHTML = '';
    tbody.innerHTML = `<tr><td colspan="11">${emptyState('Sin tabla de posiciones verificadas', 'Hay equipos y calendario cargados, pero todavía no hay resultados finales oficiales. No mostramos una clasificación basada en ceros.')}</td></tr>`;
    return;
  }
  const rule = firstPlacePlayoffRule(standings, { ...state.filters, seasonId: SEASON_ID });
  const notice = document.getElementById('standings-rule');
  if (notice) notice.innerHTML = rule.applies ? `<section class="card info-callout">
    <span>${icon('info')}</span><div><b>${rule.tiedForFirst ? 'Igualdad provisional en el primer puesto' : 'Regla especial del Clausura 2026'}</b>
    <p>Si la competencia termina con exactamente dos equipos empatados en el primer puesto, se define con un partido desempate. No se aplica a otros puestos ni a empates entre tres o más equipos.</p>
    ${rule.tiedForFirst ? '<p>La tabla estadística muestra la igualdad con los resultados disponibles. No determina un campeón ni confirma un desempate.</p>' : ''}
    <p><a href="${CLAUSURA_2026_PLAYOFF_SOURCE}" target="_blank" rel="noopener noreferrer">Ver adenda oficial de FEMEBAL</a></p></div>
  </section>` : '';
  tbody.innerHTML = standings.map((c, i) => `<tr><td><span class="standing-pos ${i < 3 ? 'top' : ''}">${rule.tiedForFirst && i < 2 ? 1 : i + 1}</span></td><td>${clubLink(c)}</td><td>${c.played}</td><td>${c.won}</td><td>${c.drawn}</td><td>${c.lost}</td><td>${c.gf}</td><td>${c.ga}</td><td><b class="gd ${c.gd > 0 ? 'positive' : c.gd < 0 ? 'negative' : ''}">${c.gd > 0 ? '+' : ''}${c.gd}</b></td><td><strong class="points">${c.points}</strong></td><td><div class="form-dots">${c.form.map(resultPill).join('') || '—'}</div></td></tr>`).join('') || `<tr><td colspan="11">${emptyState('Sin posiciones', 'Se necesitan clubes y resultados finalizados para calcular la tabla.')}</td></tr>`;
}

function renderParticipaciones() {
  const tbody = document.getElementById('participations-body');
  if (!tbody) return;
  const search = document.getElementById('participation-search');
  const count = document.getElementById('participation-count');
  if (search && !search.dataset.bound) { search.dataset.bound = '1'; search.addEventListener('input', renderParticipaciones); }
  const term = normalizeText(search?.value || '');
  const players = getPlayers()
    .filter(p => p.hasOfficialStats)
    .filter(p => !term || normalizeText(`${p.name} ${p.club}`).includes(term))
    .sort((a,b) => Number(b.goals ?? -1) - Number(a.goals ?? -1) || Number(b.matchesPlayed ?? -1) - Number(a.matchesPlayed ?? -1));
  if (count) count.textContent = plural(players.length, 'jugador', 'jugadores');
  tbody.innerHTML = players.map((p,i) => `<tr><td>${i+1}</td><td>${playerLink(p)}</td><td><a href="club.html?id=${p.clubId}">${esc(p.club)}</a></td><td>${statMetric(p.matchesPlayed)}</td><td><b>${statMetric(p.goals)}</b></td><td>${statMetric(p.goalsPerMatch,1)}</td><td>${statMetric(p.twoMin)}</td><td>${statMetric(p.yellow)}</td><td>${statMetric(p.red)}</td></tr>`).join('') || `<tr><td colspan="9">${emptyState('Sin participaciones', 'No hay registros disponibles para estos filtros.')}</td></tr>`;
}

function leaderRows(players, getter, formatter = value => metric(value), sub = p => p.club) {
  return players.slice(0,5).map((p,i) => `<a class="leader-row" href="jugador.html?id=${p.id}"><span class="rank">${i+1}</span><span class="leader-name">${esc(p.name)}<small>${esc(sub(p))}</small></span><span class="leader-value">${formatter(getter(p))}</span></a>`).join('') || emptyState('Sin datos', 'Todavía no hay registros para esta métrica.');
}

function renderStats() {
  const players = getPlayers().filter(player => player.hasOfficialStats);
  const goals = players.slice().sort((a,b)=>Number(b.goals ?? -1)-Number(a.goals ?? -1));
  const rate = players.filter(p=>Number(p.matchesPlayed)>0).slice().sort((a,b)=>Number(b.goalsPerMatch ?? -1)-Number(a.goalsPerMatch ?? -1)||Number(b.goals ?? -1)-Number(a.goals ?? -1));
  const played = players.slice().sort((a,b)=>Number(b.matchesPlayed ?? -1)-Number(a.matchesPlayed ?? -1)||Number(b.goals ?? -1)-Number(a.goals ?? -1));
  const sanctions = players.slice().sort((a,b)=>Number(b.sanctions ?? -1)-Number(a.sanctions ?? -1)||Number(b.twoMin ?? -1)-Number(a.twoMin ?? -1));
  const map = {
    'goals-list': leaderRows(goals,p=>p.goals,v=>`${metric(v)} <small>G</small>`),
    'rate-list': leaderRows(rate,p=>p.goalsPerMatch,v=>`${v===null?'—':metric(v,1)} <small>G/P</small>`),
    'played-list': leaderRows(played,p=>p.matchesPlayed,v=>`${metric(v)} <small>PJ</small>`),
    'sanctions-list': leaderRows(sanctions,p=>p.sanctions,v=>`${metric(v)} <small>S</small>`)
  };
  Object.entries(map).forEach(([id,html])=>{const el=document.getElementById(id);if(el)el.innerHTML=html;});

  const clubs = getClubs().filter(club => club.played > 0).slice().sort((a,b)=>b.gf-a.gf);
  const goalsChart = document.getElementById('club-goals-chart');
  if (goalsChart) {
    const max = Math.max(1,...clubs.map(c=>c.gf));
    goalsChart.innerHTML = clubs.map(c=>`<a class="bar-row" href="club.html?id=${c.id}"><span>${esc(c.name)}</span><div class="bar-track"><div class="bar-fill" style="--w:${Math.round(c.gf/max*100)}%"></div></div><strong>${c.gf}</strong></a>`).join('') || emptyState('Sin datos de goles','No hay partidos finalizados.');
  }
  const balance = document.getElementById('club-balance-chart');
  if (balance) balance.innerHTML = clubs.slice().sort((a,b)=>b.gd-a.gd).map(c=>`<a class="balance-row" href="club.html?id=${c.id}"><div>${clubBadge(c,true)}<b>${esc(c.name)}</b></div><span><small>GF</small>${c.gf}</span><span><small>GC</small>${c.ga}</span><strong class="gd ${c.gd>0?'positive':c.gd<0?'negative':''}">${c.gd>0?'+':''}${c.gd}</strong></a>`).join('') || emptyState('Sin balance','No hay partidos finalizados.');
}

export function renderCurrentPage() {
  if (!state.loaded) return;
  const page = document.body.dataset.page || 'inicio';
  if (page === 'inicio') renderDashboard();
  if (page === 'clubes') { renderClubes(); renderClubDetail(); }
  if (page === 'jugadores') { renderJugadores(); renderPlayerDetail(); }
  if (page === 'planteles') renderPlanteles();
  if (page === 'partidos') { renderPartidos(); renderMatchDetail(); }
  if (page === 'posiciones') renderStandings();
  if (page === 'participaciones') renderParticipaciones();
  if (page === 'estadisticas') renderStats();
}

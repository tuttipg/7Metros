import { canonicalPositiveId } from './route-id-core.mjs';

const statuses = new Map([
  ['programados', 'Programado'], ['finalizados', 'Finalizado'], ['sin-resultado', 'Sin resultado'],
]);
const statusSlugs = new Map([...statuses].map(([slug, label]) => [label, slug]));

function uniqueParam(query, key) {
  const values = query.getAll(key);
  return values.length === 1 ? values[0] : '';
}

function clubId(value) {
  return typeof value === 'string' && /^[1-9]\d*$/.test(value) && Number.isSafeInteger(Number(value)) ? value : '';
}

function roundParam(value) {
  return typeof value === 'string' && (value === 'sin-jornada' || /^[1-9]\d{0,2}$/.test(value)) ? value : '';
}

export function matchRoundKey(round) {
  const value = typeof round === 'string' || typeof round === 'number' ? String(round).trim() : '';
  return /^[1-9]\d{0,2}$/.test(value) ? value : 'sin-jornada';
}

export function readMatchListFilters(search) {
  const query = new URLSearchParams(search);
  return {
    status: statuses.get(uniqueParam(query, 'estado')) || '',
    club: clubId(uniqueParam(query, 'club')),
    round: roundParam(uniqueParam(query, 'jornada')),
    order: uniqueParam(query, 'orden') === 'asc' ? 'asc' : 'desc',
  };
}

export function withMatchListFilters(href, { status, club, order, round }, scope) {
  const url = new URL(href);
  const values = { estado: statusSlugs.get(status), club: clubId(club), jornada: roundParam(round), orden: order === 'asc' ? 'asc' : '' };
  for (const [key, value] of Object.entries(values)) {
    if (value) url.searchParams.set(key, value);
    else url.searchParams.delete(key);
  }
  for (const key of ['rama', 'categoria', 'division']) {
    if (typeof scope?.[key] === 'string' && scope[key].trim()) url.searchParams.set(key, scope[key]);
  }
  return url;
}

// Use fixed destinations and rebuild the query from known filters; never accept a return URL.
export function matchDetailHref(id, filters, scope, currentHref) {
  const url = new URL('partido.html', currentHref);
  url.searchParams.set('id', String(id));
  return 'partido.html' + withMatchListFilters(url.href, filters, scope).search;
}

export function matchListBackHref(currentHref, scope) {
  const current = new URL(currentHref);
  const url = new URL('partidos.html', current);
  return 'partidos.html' + withMatchListFilters(url.href, readMatchListFilters(current.search), scope).search;
}

// Build an absolute link from the current origin and fixed path, without list filters.
export function matchShareHref(id, scope, currentHref) {
  const matchId = canonicalPositiveId(id);
  if (matchId === null) return '';
  const current = new URL(currentHref);
  if (!['http:', 'https:'].includes(current.protocol)) return '';
  return new URL(matchDetailHref(matchId, {}, scope, current.href), current.href).href;
}

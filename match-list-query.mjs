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

export function readMatchListFilters(search) {
  const query = new URLSearchParams(search);
  return {
    status: statuses.get(uniqueParam(query, 'estado')) || '',
    club: clubId(uniqueParam(query, 'club')),
    order: uniqueParam(query, 'orden') === 'asc' ? 'asc' : 'desc',
  };
}

export function withMatchListFilters(href, { status, club, order }, scope) {
  const url = new URL(href);
  const values = { estado: statusSlugs.get(status), club: clubId(club), orden: order === 'asc' ? 'asc' : '' };
  for (const [key, value] of Object.entries(values)) {
    if (value) url.searchParams.set(key, value);
    else url.searchParams.delete(key);
  }
  for (const key of ['rama', 'categoria', 'division']) {
    if (typeof scope?.[key] === 'string' && scope[key].trim()) url.searchParams.set(key, scope[key]);
  }
  return url;
}

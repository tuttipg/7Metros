// Synthetic browser fixtures for preview_safe.py --demo. No live data or fetch.
import { localISODate } from './utils.js';

function dayOffset(days) {
  const date = new Date(localISODate() + 'T00:00:00Z');
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export async function loadPublicDataset(season) {
  if (season !== 3) throw new Error('La demo solo contiene una temporada ficticia.');
  const clubes = [
    { id: 1, nombre: 'Club Demo Horizonte', abreviatura: 'HZ', ciudad: 'Ciudad Demo', logo_url: new URL('./preview-club-demo.svg', import.meta.url).href },
    { id: 2, nombre: 'Club Demo Río Claro', abreviatura: 'RC', ciudad: 'Ciudad Demo', logo_url: new URL('./preview-missing-club-demo.svg', import.meta.url).href },
  ];
  const equipos = [
    { id: 11, club_id: 1, rama: 'M', division: 'LHC Hipotecario Seguros' },
    { id: 12, club_id: 2, rama: 'M', division: 'LHC Hipotecario Seguros' },
    { id: 13, club_id: 1, rama: 'F', division: '1º Division' },
    { id: 14, club_id: 2, rama: 'F', division: '1º Division' },
  ].map(team => ({ ...team, categoria: 'Mayores', equipo_codigo: 'A', temporada_id: season }));
  const names = [
    ['Alex', 'Bruno', 'Ciro', 'Diego', 'Elián', 'Facu', 'Gael'],
    ['Sol', 'Iván', 'Julián', 'Leo', 'Mateo', 'Nico', 'Pablo'],
    ['Vale', 'Cami', 'Eva', 'Iara', 'Julia', 'Lara', 'Mica'],
    ['Dani', 'Alma', 'Belén', 'Flor', 'Inés', 'Luz', 'Rocío'],
  ];
  const positions = ['Central', 'Lateral izquierdo', 'Lateral derecho', 'Extremo izquierdo',
    'Extremo derecho', 'Pivote', 'Arquero'];
  const rosters = equipos.flatMap((team, i) => names[i].map((nombre, j) => ({
    id: j === 0 ? i + 21 : 25 + (i * 6) + j - 1,
    nombre, apellido: i < 2 ? 'Demo' : 'Ejemplo', equipo_id: team.id,
    dorsal: j + 7, posicion: positions[j],
  })));
  const jugadores = rosters.map(({ id, nombre, apellido }) => ({ id, nombre, apellido }));
  const planteles = rosters.map(({ id, equipo_id, dorsal, posicion }, index) => ({
    id: index + 51, jugador_id: id, equipo_id, dorsal, posicion,
  }));
  const partidos = [
    { id: 41, local_equipo_id: 11, visitante_equipo_id: 12, fecha: dayOffset(-7), hora: '19:30', jornada: 1, estado: 'finalizado', goles_local: 27, goles_visitante: 24 },
    { id: 42, local_equipo_id: 12, visitante_equipo_id: 11, fecha: dayOffset(7), hora: '18:30', jornada: 2, estado: 'programado', goles_local: null, goles_visitante: null },
    { id: 43, local_equipo_id: 13, visitante_equipo_id: 14, fecha: dayOffset(-5), hora: '20:30', jornada: 1, estado: 'finalizado', goles_local: 23, goles_visitante: 23 },
    { id: 44, local_equipo_id: 14, visitante_equipo_id: 13, fecha: dayOffset(8), hora: '21:00', jornada: 2, estado: 'programado', goles_local: null, goles_visitante: null },
    { id: 45, local_equipo_id: 13, visitante_equipo_id: 14, fecha: dayOffset(-2), hora: '19:30', jornada: 3, estado: 'programado', goles_local: null, goles_visitante: null },
    { id: 46, local_equipo_id: 14, visitante_equipo_id: 13, fecha: dayOffset(-1), jornada: 4, estado: 'finalizado', goles_local: null, goles_visitante: null },
  ].map(match => ({ ...match, temporada_id: season }));
  const scoresheets = {
    41: [[7, 6, 4, 4, 3, 3, 0], [6, 5, 5, 4, 3, 1, 0]],
    43: [[6, 5, 4, 3, 3, 2, 0], [7, 5, 4, 3, 2, 2, 0]],
  };
  const finished = partidos.filter(match => match.estado === 'finalizado' &&
    Number.isInteger(match.goles_local) && Number.isInteger(match.goles_visitante));
  const rows = finished.flatMap(match => [match.local_equipo_id, match.visitante_equipo_id]
    .flatMap((equipo_id, side) => rosters.filter(player => player.equipo_id === equipo_id)
      .map((player, i) => ({
        jugador_id: player.id, equipo_id, partido_id: match.id, goles: scoresheets[match.id][side][i],
      }))));
  const participaciones = rows.map((row, i) => ({ id: i + 101, ...row }));
  const goals = finished.reduce((sum, match) => sum + match.goles_local + match.goles_visitante, 0);
  return { clubes, equipos, jugadores, planteles, partidos, participaciones,
    globalSummary: { clubs: clubes.length, players: jugadores.length, matches: partidos.length,
      finished: finished.length, goals, avgGoals: finished.length ? goals / finished.length : null } };
}

export async function loadGlobalSummaryFast() {
  return (await loadPublicDataset(3)).globalSummary;
}

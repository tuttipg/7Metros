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
    { id: 13, club_id: 1, rama: 'F', division: 'LHD Hipotecario Seguros' },
    { id: 14, club_id: 2, rama: 'F', division: 'LHD Hipotecario Seguros' },
  ].map(team => ({ ...team, categoria: 'Mayores', equipo_codigo: 'A', temporada_id: season }));
  const jugadores = [
    { id: 21, nombre: 'Alex', apellido: 'Demo' },
    { id: 22, nombre: 'Sol', apellido: 'Demo' },
    { id: 23, nombre: 'Vale', apellido: 'Ejemplo' },
    { id: 24, nombre: 'Dani', apellido: 'Ejemplo' },
  ];
  const planteles = jugadores.map((player, i) => ({
    id: i + 31, jugador_id: player.id, equipo_id: equipos[i].id, dorsal: i + 7,
    posicion: i % 2 ? 'Arquero' : 'Central',
  }));
  const partidos = [
    { id: 41, local_equipo_id: 11, visitante_equipo_id: 12, fecha: dayOffset(-7), hora: '19:30', jornada: 1, estado: 'finalizado', goles_local: 27, goles_visitante: 24 },
    { id: 42, local_equipo_id: 12, visitante_equipo_id: 11, fecha: dayOffset(7), hora: '18:30', jornada: 2, estado: 'programado', goles_local: null, goles_visitante: null },
    { id: 43, local_equipo_id: 13, visitante_equipo_id: 14, fecha: dayOffset(-5), hora: '20:30', jornada: 1, estado: 'finalizado', goles_local: 23, goles_visitante: 23 },
    { id: 44, local_equipo_id: 14, visitante_equipo_id: 13, fecha: dayOffset(8), hora: '21:00', jornada: 2, estado: 'programado', goles_local: null, goles_visitante: null },
    { id: 45, local_equipo_id: 13, visitante_equipo_id: 14, fecha: dayOffset(-2), hora: '19:30', jornada: 3, estado: 'programado', goles_local: null, goles_visitante: null },
    { id: 46, local_equipo_id: 14, visitante_equipo_id: 13, fecha: dayOffset(-1), jornada: 4, estado: 'finalizado', goles_local: null, goles_visitante: null },
  ].map(match => ({ ...match, temporada_id: season }));
  const participaciones = planteles.map((player, i) => ({
    id: i + 51, jugador_id: player.jugador_id, equipo_id: player.equipo_id,
    partido_id: i < 2 ? 41 : 43, goles: i + 1,
  }));
  return { clubes, equipos, jugadores, planteles, partidos, participaciones,
    globalSummary: { clubs: 2, players: 4, matches: 6, finished: 2, goals: 97, avgGoals: 48.5 } };
}

export async function loadGlobalSummaryFast() {
  return (await loadPublicDataset(3)).globalSummary;
}

# Primera Femenina, fecha 15: falta el fixture en 7Metros

Comprobado el 02/12/2026. Los [ocho resultados públicos](./femebal-clausura-2026-fecha-15-primera-femenina-evidencia-publica.md) y las [dos planillas oficiales verificadas](./femebal-clausura-2026-fecha-15-planillas-publicas.md) corresponden al 21/11/2026. En la fuente pública que usa 7Metros **no hay ningún partido de esa fecha en la temporada 3**. Para esta muestra, el problema no se resuelve rellenando goles: primero faltan filas del calendario.

## Comprobación de solo lectura

Se usó el [acceso público del frontend](../api.js) con GET y la clave publicable ya configurada. No se consultaron jugadores, planteles, participaciones ni vistas privadas; no hubo escrituras. Se comprobó que el total reportado por la API coincidiera con el número de filas devuelto en cada consulta. No se conserva el export ni la clave en este informe.

| Filtro aplicado | Resultado |
|---|---:|
| `equipos`: temporada 3, rama F, Mayores, división interna literal `1º Division` | 16 equipos |
| `partidos`: temporada 3, ambos equipos del alcance anterior | 41 partidos |
| `partidos`: temporada 3, `fecha = 2026-11-21`, sin filtrar por equipo | 0 partidos |
| Jornada 15 entre los 41 partidos de la división | 0 filas |
| Marcador completo entre los 41 partidos de la división | 0 filas |

Las 41 filas devueltas están en estado `programado` y tienen ambos goles nulos. Las fechas van del 08/08/2026 al 11/09/2026. El rango no implica cobertura completa: hay 35 filas con jornadas 1–5 y 6 sin jornada. Es una observación sobre la vista pública consultada, no sobre tablas privadas ni otras temporadas.

## Cotejo con los ocho marcadores

El [adaptador nativo](./femebal-native-fixture-review.md) leyó los 41 partidos de la división, convirtió 20 y excluyó 21 por `ambiguous_team_label` (la etiqueta local no conserva una identificación inequívoca del equipo). Las ocho observaciones terminaron en `no_exact_match`. La ausencia de filas del 21/11 está comprobada por separado, antes del adaptador: no es consecuencia del filtro de nombres. Las pruebas locales del adaptador y del cotejo pasaron.

**Orden para un siguiente DRY RUN:** primero preparar la cobertura faltante de calendario con fecha, categoría, rama, división y equipos oficiales con sus sufijos. Luego comprobar identidad estable y cruce con filas internas. Solo después revisar marcadores y planillas. Ni una coincidencia de nombres ni el rótulo repetido `Partido: 15` habilitan una importación. No se propusieron escrituras.

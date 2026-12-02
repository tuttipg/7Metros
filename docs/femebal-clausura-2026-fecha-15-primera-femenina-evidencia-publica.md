# Fecha 15: marcadores públicos de Primera División Femenina (solo revisión)

Relevado el 02/12/2026. Alcance: Torneo Metropolitano Clausura 2026, Mayores, Primera División, rama femenina. Los ocho cruces de la muestra se muestran el sábado 21/11/2026.

- **Fuente de los marcadores:** [TournamentTracker público de FEMEBAL](https://www.femebal.com/tournament-tracker/RUdVX3Rkfl0%3D), vista indexada con leyenda de actualización del 30/11/2026, 06:12 (zona horaria no indicada). Se conserva la localía y el nombre de cada equipo tal como aparece en el marcador, incluidos los sufijos B/C.
- **Corroboración del fixture, no del marcador:** [publicación oficial de fecha 15](https://femebal.com/programacion-fecha-15-torneo-metropolitano-clausura-2026/) y su [PDF del sábado 21](https://femebal.com/wp-content/uploads/2026/11/Fecha-15-Sabado-21-CA.pdf). El PDF verifica categoría, división, rama, nombres de los clubes, orden local/visitante y horario de las ocho filas; omite algunos sufijos de equipo y tildes que sí se ven en el marcador. No se infiere un ID ni se igualan planteles por nombre.

El PDF público respondió HTTP 200 (`application/pdf`); tamaño: 519889 bytes; SHA-256 de la copia comprobada: `b7aa703b0507c9d5fcba7ab11c4affd121c2ffd2737d2160535c15f923c1b2e4`.

| Hora | Local | Marcador mostrado | Visitante | PDF |
|---|---|---:|---|---|
| 18:00 | C.A. Temperley | 24–31 | A.A. Argentinos Juniors B | [p. 1](https://femebal.com/wp-content/uploads/2026/11/Fecha-15-Sabado-21-CA.pdf#page=1) |
| 19:45 | S.A.G. Villa Ballester B | 21–25 | S.E.C.L.A. | [p. 16](https://femebal.com/wp-content/uploads/2026/11/Fecha-15-Sabado-21-CA.pdf#page=16) |
| 19:45 | Ateneo Don Bosco | 32–26 | Muñiz Handball | [p. 1](https://femebal.com/wp-content/uploads/2026/11/Fecha-15-Sabado-21-CA.pdf#page=1) |
| 16:45 | Municipalidad de Vicente López B | 32–28 | C.A. Talleres | [p. 12](https://femebal.com/wp-content/uploads/2026/11/Fecha-15-Sabado-21-CA.pdf#page=12) |
| 16:15 | C. A. All Boys | 25–22 | San Fernando Handball | [p. 17](https://femebal.com/wp-content/uploads/2026/11/Fecha-15-Sabado-21-CA.pdf#page=17) |
| 18:00 | Sagrado Corazón | 20–33 | Dorrego Handball B | [p. 9](https://femebal.com/wp-content/uploads/2026/11/Fecha-15-Sabado-21-CA.pdf#page=9) |
| 18:00 | S.A.G. Polvorines | 39–23 | C.S. y C. Deportivo Laferrere | [p. 15](https://femebal.com/wp-content/uploads/2026/11/Fecha-15-Sabado-21-CA.pdf#page=15) |
| 18:00 | Ferro Carril Oeste C | 35–18 | A.F.A.L.P. | [p. 7](https://femebal.com/wp-content/uploads/2026/11/Fecha-15-Sabado-21-CA.pdf#page=7) |

## Límites y uso

El HTML de la consulta directa al TournamentTracker requiere JavaScript y no muestra filas o enlaces individuales de planilla. Ni la vista indexada consultada ni las filas del cronograma aportan `matchId`, `teamId` o `matchSheetId`. El token de la URL identifica la vista de torneo, no los partidos. El PDF enlazado es un cronograma, no una planilla individual. No se probaron rutas privadas ni se atribuyeron IDs.

La [muestra JSON](../n8n/fixtures/femebal-clausura-fecha-15-primera-femenina-public-score-observations.json) sirve para el [cotejo local](./femebal-fixture-score-review.md). Se entrega con `fixtures: []` porque no hay un export local de 7Metros usado en esta verificación. Ejecutarla así devuelve 8 `no_exact_match` por falta de filas locales, no por una discrepancia observada. **Ninguna fila es importable.** No se cambió ninguna base ni se importó ningún marcador.

**Verificación posterior con el sitio renderizado:** la interfaz pública sí expone «Ver planilla» por fila. Hay [dos planillas verificadas con encabezado, marcador y hash](./femebal-clausura-2026-fecha-15-planillas-publicas.md). La evidencia sigue sin un ID oficial inequívoco de partido.

**Cotejo posterior con el calendario público de 7Metros:** [la temporada consultada no contiene filas del 21/11](./femebal-clausura-2026-fecha-15-cobertura-7metros.md). Primero falta completar el calendario; sigue sin haber filas elegibles para importar marcadores.

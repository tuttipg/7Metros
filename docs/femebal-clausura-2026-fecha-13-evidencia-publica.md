# FEMEBAL Clausura 2026: marcadores públicos para revisión (no importables)

Relevado: 2026-12-02. Alcance: una muestra de tres filas de la fecha 13 del Torneo Metropolitano Clausura, Mayores masculino, Liga de Honor Caballeros Hipotecario Seguros.

**Fuente de los marcadores:** versión indexada del [TournamentTracker publicado en el sitio de FEMEBAL](https://www.femebal.com/tournament-tracker/RUdVX3RkflE%3D). Esa vista mostraba «Actualizado: 16/11/2026 01:01», sin zona horaria indicada. Se transcribieron los valores de la vista indexada, no de un PDF ni de un endpoint JSON. [Programación oficial de la fecha 13](https://femebal.com/programacion-fecha-13-torneo-metropolitano-clausura-2026/) aporta el contexto de temporada y ronda, no confirma esos tanteos.

| Día y hora mostrados | Local | Marcador mostrado | Visitante |
|---|---|---|---|
| 04/11, 21:30 | S.A.G.A.B. | 28–28 | S.A.G. Villa Ballester |
| 05/11, 21:45 | Colegio Ward | 28–30 | A.A. Argentinos Juniors |
| 05/11, 20:00 | Municipalidad de Vicente López | 27–30 | Ferro Carril Oeste |

## Límites

- La consulta directa de la página devuelve el contenedor que requiere JavaScript, sin las filas de la vista indexada en el HTML. Esto no es un origen estructurado reproducible por el descargador actual.
- En la evidencia revisada no constan `matchId`, `teamId`, `matchSheetId` ni enlaces individuales de planilla. El token opaco de la página identifica la vista publicada, no un partido: no se decodifica ni se usa como ID.
- **No usar estos pares de nombres y fechas para atribuir marcadores automáticamente a las filas internas.** Los tres quedan solo para revisión y sin autorizar importación. El lote CLI requiere un cruce explícito de IDs internos y oficiales para proponer un cambio, y no escribe en la base.
- No se consultaron rutas protegidas ni se descargaron planillas. No se afirman cobertura completa de la fecha ni estado actual de toda la temporada.

Para cotejar estas tres observaciones con un fixture exportado localmente, ver [cotejo local de marcadores](./femebal-fixture-score-review.md). No cambia el estado de revisión ni habilita importarlas.

# Cotejar marcadores públicos con un fixture local (solo revisión)

Este paso ayuda a encontrar la fila local que merece revisión cuando el marcador se ve públicamente pero el extracto no trae `matchId`. **No asigna IDs FEMEBAL, no produce propuestas para importar ni habilita escrituras.** Es distinto del [preview de integración por IDs](./femebal-integration-coordination-2026-11-08.md).

## Ejecutar sin red

```sh
node n8n/femebal-fixture-score-review.mjs n8n/fixtures/femebal-fixture-score-review-synthetic.json
node n8n/femebal-fixture-score-review-smoke.mjs
```

La salida es JSON en stdout. Puede recibir también `-` para leer stdin. Si la entrada no cumple el contrato, sale con código 1 y sin informe parcial. Los datos del ejemplo son ficticios y las URLs terminan en `.invalid`.

## Contrato de entrada

JSON UTF-8: `schemaVersion: 1`, `dataKind: "local_export"`, `fixtures` (hasta 12.000 filas locales) y `observations` (hasta 1.000 observaciones públicas). Límite de 8 MiB por archivo.

Campos comunes por fila:

- `seasonKey` y `competitionKey`: claves canónicas acordadas para la misma temporada y competencia exacta. La segunda debe representar la rama, categoría y división/fase (ej. `mayores-honor-masculino`). No corresponde a un ID oficial FEMEBAL.
- `date`: día local de calendario, `YYYY-MM-DD`. Una reprogramación en día distinto no se vincula.
- `home` y `away`: nombres incluyendo sufijos de plantel (por ejemplo, «B»), en orden local/visitante. Solo se normalizan Unicode, mayúsculas y espacios. No se borran acentos ni puntuación, no hay fuzzy matching, ni se invierte la localía.

Cada fila en `fixtures` agrega `localRef` único (texto del export local). Cada fila en `observations` agrega `score: {"home": 0, "away": 0}` y `sourceUrl`. Para datos locales, el enlace debe tener la forma pública de TournamentTracker en `femebal.com` / `www.femebal.com`, sin consultas ni credenciales. El programa no abre ni verifica ese enlace.

## Leer el informe

| Estado | Qué indica |
|---|---|
| `unique_exact_context` | Hay una fila local con la misma temporada, competencia, fecha, nombres y localía. No confirma identidad oficial. |
| `ambiguous_local_fixture` | Coinciden dos o más referencias locales. Muestra todas, sin elegir una. |
| `no_exact_match` | No hay coincidencia exacta. Verificar nombres/contexto o buscar una reprogramación independiente. |
| `conflicting_public_evidence` | Llegaron marcadores distintos para el mismo contexto. Este estado tiene prioridad aunque coincida una fila local; muestra ambas variantes y sus fuentes. |

Observaciones con el mismo marcador y misma URL no multiplican la evidencia. Los grupos y las referencias tienen orden estable; el SHA-256 corresponde a los bytes exactos de entrada y no autentica fuentes. Todas las filas mantienen `official_match_id: null` e `import_eligible: false`. Para proponer un marcador en el flujo por IDs se requiere confirmar por separado el ID estable de FEMEBAL y su relación con el registro interno. La [muestra pública de fecha 13](./femebal-clausura-2026-fecha-13-evidencia-publica.md) sigue en revisión; este cambio no ejecutó el cotejo con un export real.

Como punto de partida, [la muestra estructurada de fecha 13](../n8n/fixtures/femebal-clausura-fecha-13-public-score-observations.json) ya contiene las tres observaciones de la fuente pública. Tiene `fixtures: []`: una ejecución sin completar un export local producirá tres `no_exact_match`, lo cual **no dice nada sobre el fixture real**. Para el cotejo, completar `fixtures` en una copia local, conservar los nombres y la localía, y no subir al repositorio un export con datos privados.

Si ya disponés del JSON local en formato `equipos` y `partidos`, el [adaptador de fixture nativo](./femebal-native-fixture-review.md) hace la unión y el cotejo en un paso sin red.

También hay [ocho observaciones de la fecha 15 de Primera División Femenina](./femebal-clausura-2026-fecha-15-primera-femenina-evidencia-publica.md), corroboradas contra la programación pública, en un archivo separado y sin IDs de partido.

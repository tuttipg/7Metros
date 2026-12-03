# Revisar marcadores a partir del formato nativo de 7Metros

El adaptador une las dos listas JSON de fixture ya usadas por 7Metros (`equipos` y `partidos`) y ejecuta el [cotejo local de marcadores](./femebal-fixture-score-review.md) directamente. No supone un proveedor para el archivo: se usa un export **local ya autorizado**. No tiene acceso a Supabase, no carga URLs, no escribe archivos y no puede importar marcadores.

El formato de referencia está en [api.js](../api.js), que obtiene esas listas con sus IDs y campos de competición, y [store.js](../store.js), que relaciona partidos con equipos a través de sus IDs de local y visitante. El adaptador no requiere ninguna tabla de jugadores, planteles, clubes o participaciones: no incluirlas en el archivo.

## Ejecutar

```sh
node n8n/femebal-native-fixture-review.mjs n8n/fixtures/femebal-native-fixture-review-synthetic.json
node n8n/femebal-native-fixture-review-smoke.mjs
```

Puede leer un archivo o stdin (`-`), con límite de 8 MiB. El fixture del ejemplo es sintético. Para una comparación real, preparar una copia local con:

- `schemaVersion: 1`, `dataKind: "local_export"`.
- `scope`: temporada interna `temporadaId`, `rama`, `categoria`, `division`, y las claves de revisión `seasonKey` y `competitionKey`. Una competición por ejecución. La temporada interna no se deduce de la fecha.
- `equipos`: filas con `id`, `temporada_id`, `rama`, `categoria`, `division`, `nombre_femebal`, `equipo_codigo`. Para el equipo B, C, etc., el nombre debe conservar el sufijo como palabra final; si no está, la fila no se usa (no se inventan alias). El ejemplo incluye casos excluidos para practicar.
- `partidos`: filas con `id`, `temporada_id`, `local_equipo_id`, `visitante_equipo_id`, `fecha`. Se admite el par legado `local_id` / `visitante_id`, pero no si contradice los campos canónicos. Sin inventar fechas, equipos ni marcadores.
- `observations`: filas del [formato de revisión](./femebal-fixture-score-review.md) para ese alcance. Hay [tres observaciones públicas de fecha 13](../n8n/fixtures/femebal-clausura-fecha-13-public-score-observations.json) listas para copiar en esta propiedad.

No subir al repositorio un export de trabajo con datos privados. El SHA-256 identifica los bytes de la entrada, no certifica las fuentes ni el origen del export.

## Resultado determinista

- `converted_for_review_only`: hay filas convertidas sin inconsistencias detectadas.
- `no_rows_in_selected_scope`: no hay filas convertidas de esa competición en el archivo.
- `incomplete_local_export`: faltan equipos, hay campos incompletos/ambiguos o los alcances internos se contradicen. Inspeccionar el listado de excluidos; una coincidencia «exacta» es solo entre las filas que el export permitió convertir.
- IDs repetidos o una entrada inválida bloquean todo el informe. Partidos normalmente fuera del alcance aparecen solo en el contador, no como faltante.

`partidos:123` identifica exclusivamente una fila de 7Metros. No es un ID FEMEBAL. El informe sigue marcando todas las filas como no importables, incluso si encuentra una coincidencia única.

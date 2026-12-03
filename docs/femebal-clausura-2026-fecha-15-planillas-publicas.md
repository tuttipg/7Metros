# Fecha 15: planillas enlazadas desde el fixture público

Verificación realizada el 02/12/2026 en el [TournamentTracker oficial de Primera División Femenina](https://www.femebal.com/tournament-tracker/RUdVX3Rkfl0%3D). Ruta visible sin iniciar sesión: **Fixture → Principal → fecha 15 → Ver planilla** en la fila de cada encuentro. El marcador renderizado mostraba actualización del 02/12/2026 a las 15:57 (sin zona horaria indicada). La inspección previa del HTML estático no veía estos controles; sí aparecen al renderizar el sitio.

La acción pública abrió estos dos destinos, sin construir URLs ni consultar rutas internas. Cada uno respondió HTTP 200 y `application/pdf` en su URL visible:

| Fila en el fixture (21/11/2026) | Marcador del fixture y encabezado del PDF | Enlace abierto por la fila | Tamaño / páginas | SHA-256 de los bytes inspeccionados |
|---|---:|---|---|---|
| 18:00 · C.A. Temperley vs. A.A. Argentinos Juniors B | 24–31 | [Planilla de las 18:00](https://djfhz848yeeat.cloudfront.net/pdf_planillas/a/e/d/aedb92f9c9d6a993.pdf) | 135823 bytes / 2 | `3d54ee473ea50ae1bfa0c268bf9e687cbd05da3d9163abf6f1aa9ecea7f62e96` |
| 19:45 · S.A.G. Villa Ballester B vs. S.E.C.L.A. | 21–25 | [Planilla de las 19:45](https://djfhz848yeeat.cloudfront.net/pdf_planillas/b/0/6/b068b0d0da66fce6.pdf) | 108833 bytes / 1 | `cc48635fbbcf0c6948b640a18927f184f3be83a63bd68f6c9a81b94ae274857b` |

El encabezado de ambos documentos coincide con la fecha, hora, división, orden local/visitante y tanteo del [fixture y programación ya relevados](./femebal-clausura-2026-fecha-15-primera-femenina-evidencia-publica.md). La primera planilla muestra «A.A. Argentinos Juniors» sin la B que sí identifica al equipo visitante en la fila que la abre; la segunda sí conserva la B de Villa Ballester. La asociación es por el control público de cada fila, no una unión por los nombres.

## Límite de identidad

- Dos partidos distintos y dos PDFs con hashes distintos llevan ambos `Partido: 15`. **Ese campo no identifica el encuentro individual de forma única.**
- No se encontró un `matchId` o `matchSheetId` etiquetado en el texto inspeccionado. Las URLs opacas identifican los documentos observados y el SHA-256 identifica sus bytes, pero ninguno se usa como ID de partido ni se presume que sea una clave inmutable del sistema.
- Solo se verificaron las dos planillas enlazadas de la tabla. No se copiaron binarios, datos personales ni listados de jugadores. No se importaron resultados. Sigue faltando el identificador oficial inequívoco del encuentro y su cruce con el registro interno para autorizar cualquier propuesta de escritura.

## Comprobación reproducible de encabezados

El [verificador local](../n8n/femebal-fecha15-planilla-header-review.mjs) exige uno de los dos SHA-256 de arriba. Con `pdftotext` instalado, recorta el encabezado de la primera página y compara fecha, hora, equipos y goles con el paquete de calendario y la observación pública correspondiente. Probado contra ambos PDF reales: **24–31** y **21–25**, cada uno en su fila. Conserva por separado el nombre del PDF y el del tracker, sin agregar una B al PDF ni quitarla al tracker.

```sh
node n8n/femebal-fecha15-planilla-header-review.mjs ruta/planilla-local.pdf
node n8n/femebal-fecha15-planilla-header-review-smoke.mjs
```

No descarga archivos, no extrae filas de jugadores y no produce una importación. Contiene el número impreso solamente a título de evidencia; no lo usa como llave. Se rechazan otros documentos, duplicados de encabezado y diferencias de marcador u hora. Esta muestra no prueba compatibilidad con todos los formatos de planillas.

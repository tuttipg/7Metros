# Auditoría offline de escudos

Este comando responde **qué escudos faltan y cuáles tienen un fallo de carga observado**. No descarga imágenes, no consulta ni actualiza Supabase y no propone reemplazos. El frontend conserva su fallback de iniciales.

```sh
node club-logo-audit.mjs clubes.json > estado-escudos.json
node club-logo-audit.mjs clubes.json observaciones.json > estado-escudos.json
node club-logo-audit-smoke.mjs
node club-logo-audit-html.mjs estado-escudos.json > estado-escudos.html
node club-logo-audit-html-smoke.mjs
```

`clubes.json` es un array de filas del alcance a auditar. Ejemplo ilustrativo:

```json
[
  {"id":42,"nombre":"Club de ejemplo","logo_url":"https://example.test/club.svg"},
  {"id":43,"nombre":"Otro club","logo_url":null}
]
```

`observaciones.json` es opcional. Registrá una observación real en el navegador sobre el `<img>` del escudo (no sobre el texto de iniciales), con ID de club y URL exacta configurada:

```json
[
  {
    "club_id":42,
    "logo_url":"https://example.test/club.svg",
    "outcome":"load_error",
    "observed_at":"2026-12-02T17:00:00.000Z",
    "evidence_ref":"chrome-20261202-club42"
  }
]
```

Usá `loaded` cuando el navegador haya pintado la imagen y `load_error` cuando haya evidencia de fallo, no cuando aún esté cargando, fuera de pantalla o cuando se testeó en una vista offline. Guardá la evidencia (captura o registro de consola) fuera del reporte con esa referencia. Un HTTP 200 suelto no es prueba de renderizado ni de procedencia oficial.

- `missing`: no hay URL. `invalid_url`: no es una URL web aceptada por el informe. `http_url`: clasificada por separado para revisar transporte; no afirma que el escudo esté roto.
- `not_observed`: HTTPS sintácticamente válido sin una observación que coincida con la URL actual. `observed_load_error` y `observed_loaded` indican el resultado de las observaciones aportadas.
- `conflicting_observations`: hay carga y fallo observados para el mismo URL; volver a medir y documentar el contexto antes de decidir. Las fechas no convierten una observación en verificación oficial.
- Los clubes fuera del export y las evidencias de URLs antiguas se contabilizan por separado, sin reasignar resultados. El reporte no vuelve a imprimir URLs ni parámetros: muestra host y hash SHA-256 del valor configurado (sin espacios de borde). El ID permite buscar la URL en el export original.
- **Misma URL en varios clubes**: el JSON lista grupos de IDs en `shared_configured_url_groups` y el HTML muestra los nombres. Se comparan hashes de URLs válidas exactamente iguales (sin espacios de borde). No se comparan imágenes: una URL compartida puede ser un placeholder legítimo o una atribución para revisar, aun cuando cargue. Los estados de carga no cambian.
- La selección de un posible reemplazo oficial, verificación de procedencia y revisión antes de una escritura pertenecen al flujo FEMEBAL SAFE/DRY RUN, no a este informe.

Los resultados describen **el export y las observaciones suministradas**, no la base en vivo.

Para ejemplos y límites de procedencia antes de proponer reemplazos, ver el [piloto de fuentes públicas](club-logo-source-pilot-2026-12-02.md).

Abrí `estado-escudos.html` como archivo local para revisar o imprimir. Agrupa los clubes por próxima acción sugerida, conserva las referencias y fechas de las observaciones y no contiene enlaces activos, imágenes ni dependencias de red. No sustituye la validación de procedencia o permisos antes de incorporar un escudo.

[Revisión del Clausura 2026 con 107 clubes](./club-logo-coverage-clausura-2026-12-03.md): cobertura de configuración y coincidencias exactas, sin prueba de carga.

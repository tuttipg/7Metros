# Fecha 15: los 16 equipos tienen un candidato en 7Metros

Comprobado la noche del 02 al 03/12/2026. Se cruzó el [paquete de calendario de primera femenina](./femebal-clausura-2026-fecha-15-cobertura-7metros.md) con las 16 filas públicas de equipos de temporada 3 / F / Mayores / `1º Division` y los nombres públicos de esos clubes. Solo se usó GET y se comprobó el conteo completo. No se consultaron jugadores ni se guardó el export crudo.

| Cruce | Candidato local | Candidato visitante |
|---|---|---|
| Temperley – Argentinos Juniors B | `equipos:760` | `equipos:757` |
| Villa Ballester B – SECLA | `equipos:764` | `equipos:744` |
| Ateneo Don Bosco – Muñiz | `equipos:755` | `equipos:742` |
| Vicente López B – Talleres | `equipos:759` | `equipos:1165` |
| All Boys – San Fernando | `equipos:756` | `equipos:761` |
| Sagrado Corazón – Dorrego B | `equipos:183` | `equipos:209` |
| Polvorines – Laferrere | `equipos:185` | `equipos:758` |
| Ferro C – AFALP | `equipos:195` | `equipos:741` |

Los cinco equipos con sufijo B/C del marcador tienen el mismo código explícito en la columna pública `equipo_codigo`, aunque el nombre local no incluya ese sufijo. Once etiquetas sin sufijo tienen candidato local A; eso no prueba que FEMEBAL asigne oficialmente una A. Quince candidatos usaron etiqueta normalizada (acentos, espacios, mayúsculas y puntos). Argentinos Juniors requirió registrar la diferencia de grafía «A.A. Argentinos Juniors» frente a «Argentinos Juniors».

El cotejo se reproduce localmente con `node n8n/femebal-fecha15-team-review.mjs export-local.json`. El export autorizado debe contener únicamente `clubes` (`id,nombre`) y `equipos` (`id,club_id,nombre_femebal,equipo_codigo,temporada_id,rama,categoria,division`) en el alcance indicado. La herramienta no usa internet ni puede escribir. Devuelve cero candidatos para una etiqueta sin coincidencia o ambigua. El smoke local usa IDs ficticios.

**Siguen faltando** la identidad oficial de cada partido y una aprobación de altas/datos. Los candidatos son IDs internos, no IDs de FEMEBAL. El calendario de esa fecha no se cargó y no se importó ningún marcador.

## Revisión conjunta, sin export ni conexión

```sh
node n8n/femebal-fecha15-cross-evidence.mjs
node n8n/femebal-fecha15-cross-evidence-smoke.mjs
```

El informe lee solo la evidencia versionada: programación, observaciones de marcador y los 16 candidatos de la tabla, reproducidos en un [archivo mínimo de revisión](../n8n/fixtures/femebal-fecha15-team-candidates-reviewed.json). Compara los ocho cruces en orden local–visitante y señala los dos [encabezados ya cotejados](./femebal-clausura-2026-fecha-15-planillas-publicas.md) solo si coinciden hora y marcador. Un duplicado, candidato faltante, sufijo en conflicto o cruce invertido detiene la revisión sin entregar un informe parcial. No vuelve a consultar fuentes ni abre PDFs; no ofrece una decisión de importación.

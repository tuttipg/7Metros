# Medición reproducible: pelota, posesión y CONTROL CHANGE — 29/10/2026

Estado: fuente confirmada, scope limitado, no nuevo modelo ni inferencia. PR Draft; sin producción.

- GT semántico humano: frames 145–164 (20 frames). Evento humano: frame 164, cambio entre compañeros. Predicción histórica: frame 151, cambio entre rivales. Con tolerancia de 2 frames y clases exactas, TP=0, FP=1, FN=1; precision=recall=F1=0% **sólo en este intervalo**.
- Pelota: muestra revisada independiente de 53 positivos y 60 negativos, IoU >= 0.5, desde evidence/ball/handball_v2_yolo11n_e5_comparison_2026-10-03.json. Baseline YOLO11n strong: 24 TP, 3 FP, 29 FN; P=88.89%, R=45.28%, F1=60.00%. YOLO11n+court guard+dos etapas: 33 TP, 1 FP, 20 FN; P=97.06%, R=62.26%, F1=75.86%. Fine-tune handball v2+dos etapas: 16 TP, 29 FP, 37 FN; P=35.56%, R=30.19%, F1=32.65%.
- Posesión: **NO calculable**. Hay GT humano confirmado de 20 frames, pero el PR no conserva una salida fuente-matched frame por frame con mapping de IDs para ese intervalo. Los totales antiguos de POS? de 105 frames no sirven para establecer TP/FP/FN.
- Los frames 326–340 del gol no son negativos de pelota: fueron marcados ambiguos.
- No afirmar precisión del partido completo ni promover modelos, tracking o clasificación con esta evidencia de un partido.

Reproducción desde raíz del repositorio (no ejecuta inferencia):

    PYTHONPATH=ai python ai/score_reviewed_semantics.py --gt ai/evidence/semantic/ferro_lujan_semantic_pilot_145_164_2026-10-06.json --candidate-evidence ai/evidence/ball/event_candidates_gt1_2026-10-01.json --ball-comparison ai/evidence/ball/handball_v2_yolo11n_e5_comparison_2026-10-03.json --output /tmp/7metros_reviewed_semantic_scoring.json

La siguiente medición de posesión requiere regenerar y retener sus 20 predicciones exactas más correspondencia de IDs verificada.


## Nueva ejecución reproducible de POS? (29/10/2026)

Se reconstruyó un clip FFV1 de 180 cuadros de la fuente original desde su frame 900, con 180/180 decodificaciones pixel-idénticas. Se ejecutó el código HEAD 1d3c7093 con YOLO11n SHA 0ebbc80d..., Ultralytics 8.4.163, tracker two_stage y los módulos reales de continuidad de pelota y POS?. Se conservaron hashes y los 20 estados frame a frame en ai/evidence/semantic/possession_replay_145_164_2026-10-29.json.

El GT confirma control en 145–147 y 164. Las predicciones indican control en 148–149, 151–155 y 161. Resultado CONTROLADO vs NO CONTROLADO de ESTE piloto: TP=0, FP=8, FN=4, precision=0%, recall=0%, F1=0%. No se mide identidad del poseedor: track_id != player_gt_id. Antes de esta nueva ejecución la métrica era null por ausencia de stream retenido; el nuevo replay resuelve esa falta exclusivamente en 145–164.

El stream nuevo reproduce un CONTROL CHANGE? opositor en frame 151, pero el GT humano confirma cambio entre compañeros en 164. Se mantiene el resultado TP=0, FP=1, FN=1, F1=0% en esta ventana. No aplicar conclusiones a partidos completos.

La heurística de POS? se conserva como experimental; esta muestra demuestra que no puede alimentar estadísticas oficiales. La corrección de equipos desconocidos protege clasificación, pero no explica ni corrige por sí misma el error 151.

Reproducir con el flag --possession-replay apuntando al JSON de evidencia; se valida hash original, offset y 20 frames completos. No se tocaron Supabase ni producción.

## Diagnóstico por frame de los errores de POS?

Con `--possession-replay`, el comando agrega `possession_diagnostics` al informe:
listas de frames para cada combinación útil de GT humano y estado del replay.
No modifica el F1 ni las reglas de asociación. Sin el replay, el informe no
incluye estos diagnósticos.

En el piloto Ferro–Luján, los cuatro controles omitidos (145, 146, 147 y
164) coinciden con ausencia de observación de pelota en el replay. Por
separado, ocho frames etiquetados como pelota libre quedaron marcados como
control por el modelo (148, 149, 151–155 y 161). El replay reportó alguna
observación de pelota en 14/20 frames en los que la revisión humana la vio:
eso no demuestra que la detección se ubique en la pelota real. Estos dos
grupos permiten priorizar la revisión de clips sin ajustar umbrales sobre
la misma muestra de evaluación. No se valida identidad ni se infiere la
causa del error.

## Preparar una evaluación fuera del piloto

`validate_heldout_semantics.py` comprueba el manifiesto **antes** de calcular
métricas. Un manifiesto vacío, de ejemplo, contiene:

    {"schema":"sevenmetros.semantic-holdout-manifest/v1","clips":[]}

Cada entrada de `clips` debe contener `gt` (ruta relativa al manifiesto del
JSON `sevenmetros.semantic-gt/v1`) y `gt_sha256` (hash SHA-256 de esos bytes).
Ejecutar desde la raíz:

    PYTHONPATH=ai python ai/validate_heldout_semantics.py /ruta/al/manifest.json

El preflight excluye automáticamente el video original del piloto
Ferro–Luján. Pasar `--exclude-gt /ruta/al/gt.json` por cada fuente adicional
usada para desarrollar o elegir parámetros, incluso si el GT no está
confirmado. Es responsabilidad del equipo inventariar todas esas fuentes.
El verificador compara los hashes de origen declarados; no lee los videos
originales ni puede detectar copias recodificadas con otro hash.

El mínimo de preparación es tres videos fuente distintos, con un clip
revisado por video, al menos un caso confirmado de cada tipo de cambio de
control, cuadros de control y pelota libre, y una ventana confirmada sin
eventos. El mínimo comprueba cobertura del protocolo, no tamaño de muestra
para afirmar precisión general. `READY_FOR_SCORING` no aprueba el modelo:
todavía hay que congelar parámetros, generar predicciones y puntuar. El
manifiesto vacío y el piloto por sí solos quedan `BLOCKED` (salida 1).

### Preparar cada clip para revisión humana

Desde la raíz, crear un borrador con el archivo **original** (no recodificar
ni pasar el clip recortado). Ejemplo: el clip empieza en el cuadro 450 del
original, y se revisan sus cuadros 12 a 35 inclusive:

    PYTHONPATH=ai python ai/prepare_semantic_annotation.py create --source-video original.mp4 --original-frame-count 8000 --clip-offset 450 --start-frame 12 --end-frame-exclusive 36 --output evaluacion/clip.json

El contador original lo declara quien selecciona el video. Los índices del
JSON quedan en coordenadas del clip; fuente original = offset + índice.
La herramienta calcula SHA-256 localmente, no inspecciona contenido visual
y no sobrescribe archivos existentes. No hace falta incluir el video ni su
ruta absoluta en el manifiesto.

1. Completar `ball_state` (`visible`, `out_of_frame`, `occluded` o
   `ambiguous`) y `possession_state` en todos los cuadros. Usar
   `controlled` solo con control visible; asignar un ID humano de jugador
   en `possessor_ref`, nunca uno del tracker. Usar `free` para pelota
   visible sin control y `unknown` cuando no se puede determinar; dejar
   `possessor_ref: null` si no hay control.
2. Completar `events` con el primer cuadro donde se confirma cada cambio
   (`same_team_control_change` u `opponent_control_change`, con
   `frame_index`). Reemplazar `events: null` por `[]` **solo** tras
   confirmar que no hubo eventos en toda la ventana.
3. Después de revisar, la persona cambia `status` a
   `HUMAN_REVIEW_COMPLETE` y `human_review.status` a `CONFIRMED`.
   Ningún comando lo hace automáticamente. Validar y copiar únicamente
   el objeto `manifest_entry` al arreglo `clips` del manifiesto:

       PYTHONPATH=ai python ai/prepare_semantic_annotation.py check evaluacion/clip.json --manifest-dir evaluacion --source-video original.mp4

El ejemplo ilustra los índices, **no** inscribe el piloto ya usado;
el preflight lo sigue excluyendo aunque su anotación esté confirmada.

Para seleccionar archivos y comprobar los permisos antes de anotar, ver
[Fuentes candidatas para GT semántico independiente](SEMANTIC_HOLDOUT_SOURCES.md).

### Opción local: editar el borrador en una planilla (CSV)

Conservar el JSON original sin editar para que la planilla quede vinculada
a ese clip. Los comandos no abren la red ni el video:

    PYTHONPATH=ai python ai/edit_semantic_annotation_csv.py export evaluacion/clip.json --output evaluacion/clip.csv

En la planilla, completar las columnas de pelota, posesión y poseedor según
la guía arriba. En `control_change` escribir `none` cuando ya se verificó
que el cuadro no contiene un cambio, o el tipo de cambio en el primer cuadro
donde se establece control. Un campo vacío no equivale a ausencia de evento.
No alterar `frame_index`, el orden, ni `draft_key`.
Guardar en formato CSV UTF-8 (se acepta coma o punto y coma). Antes de importar,
se puede consultar cuántos cuadros están completos y cuáles tienen campos vacíos
o etiquetas incoherentes:

    PYTHONPATH=ai python ai/edit_semantic_annotation_csv.py check evaluacion/clip.json evaluacion/clip.csv

En un cuadro sin cambio de control, escribir `none` en lugar de dejar la celda
vacía. `possessor_ref` es obligatorio únicamente para `controlled`. El informe
no crea archivos ni confirma etiquetas. Cuando la planilla esté lista, volver a JSON:

    PYTHONPATH=ai python ai/edit_semantic_annotation_csv.py import evaluacion/clip.json evaluacion/clip.csv --output evaluacion/clip-revisado.json

El resultado sigue `HUMAN_REVIEW_PENDING`: la persona confirma el archivo
tras revisarlo y recién entonces usa `prepare_semantic_annotation.py check`.
Para corregir antes de confirmar, editar el CSV y repetir la importación con
un nombre de salida nuevo. Ningún comando sobrescribe archivos.


### Ver los cuadros exactos junto a la planilla

Con FFmpeg en el PATH y una copia local autorizada del mismo video original:

    PYTHONPATH=ai python ai/render_semantic_review.py evaluacion/clip.json --source-video original.mp4 --output-dir evaluacion/cuadros

Abrir `evaluacion/cuadros/index.html` en el navegador. El primer número de
cada imagen corresponde a `frame_index` en el CSV; el segundo identifica
el cuadro en el original. En «Ir al cuadro del clip» elegí el número del
CSV. Usá «Anterior» y «Siguiente» debajo de la imagen para comparar cuadros
consecutivos, o «Índice» para volver a la lista. La galería extrae los cuadros sin usar resultados
del modelo y sin recortar ni bajar la resolución. No usa internet ni modifica
el borrador. No se genera si el original no coincide por SHA-256 o faltan
cuadros. Usar ventanas cortas: los PNG a resolución completa ocupan espacio.
No subir el video ni la galería; usar únicamente fuentes con permiso.

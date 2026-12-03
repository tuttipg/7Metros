# Fuentes candidatas para GT semántico independiente

Comprobado el 2 de diciembre de 2026. Esto es una lista de fuentes, **no** un
manifiesto de GT listo para puntuar. No se descargaron ni visionaron videos,
no se anotaron cuadros y no se midió el modelo. Se excluye Ferro–Luján.

## Ruta disponible: investigación no comercial en EIGD-H

[Biermann et al., EIGD](https://doi.org/10.25835/djskjoey) publica fragmentos
de cinco partidos distintos de la Handball-Bundesliga 2019/20 en el
[repositorio oficial de Leibniz Universität Hannover](https://data.uni-hannover.de/en/dataset/eigd).
La [documentación de los autores](https://github.com/MM4SPA/eigd#license)
identifica a Kinexon como proveedor autorizado por la HBL y registra
[CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/).
Atribuir a HBL y a Biermann et al.; mantener esta ruta separada del producto.
No importar ni usar estos clips en producción o con finalidad comercial sin
permiso separado. No redistribuir videos o derivados desde este PR.

Leí únicamente los directorios centrales de los ZIP mediante una solicitud
por rango. Los siguientes archivos y grupos de partido existen en el
catálogo institucional; **sus jugadas y su calidad no fueron revisadas**.

| Orden | ID de partido | Recurso oficial | MP4 candidato |
| --- | --- | --- | --- |
| 1 | `ec7a6a` | [Parte 0](https://data.uni-hannover.de/en/dataset/eigd/resource/7ce00147-f97a-44e0-9058-d1bb3bbe2229) | `ec7a6a_00-30-00.mp4` |
| 2 | `48dcd3` | [Parte 1](https://data.uni-hannover.de/en/dataset/eigd/resource/8d1b00e0-56f5-4524-a9f3-6cc22a6301c3) | `48dcd3_00-06-00.mp4` |
| 3 | `ad969d` | [Parte 2](https://data.uni-hannover.de/en/dataset/eigd/resource/1b49f55b-f0ae-497a-80e2-9edc042a8909) | `ad969d_00-15-00.mp4` |

Se eligió un fragmento por partido, sin mirar salidas del modelo y sin
reutilizar diferentes cortes de una misma transmisión como fuentes
independientes. La liga, temporada y formato de grabación difieren de
FEMEBAL: incluso si se completa la evaluación, no será evidencia de
rendimiento en la liga local. Para ese caso usar la siguiente ruta.

## Ruta local: tres cruces de adultos, originales pendientes

La [crónica oficial del Nacional Adultos A 2025](https://handballargentina.org/cah/2025/10/el-nacional-adultos-a-entra-en-etapa-de-semifinales/)
confirma estos cruces y que el torneo se transmitió en el
[canal oficial de la CAH](https://www.youtube.com/@handball.argentina).
Son partidos distintos, sin los equipos del piloto, y cubren ambas ramas.

| Partido | Rama | Estado |
| --- | --- | --- |
| Dorrego–Alianza de Villa María | Masculina | Original y autorización de uso no verificados |
| River–Municipalidad de Alta Gracia | Masculina | Original y autorización de uso no verificados |
| Jockey Club–Universitario | Femenina | Original y autorización de uso no verificados |

La nota y el canal son pistas de identificación, no enlaces a MP4 ni una
licencia de descarga o análisis. No extraer transmisiones de YouTube.
Para considerar estas fuentes se necesita un archivo entregado por su
titular y constancia de permiso para el uso previsto.

## Cómo pasar de candidato a muestra

1. Confirmar alcance de uso, partido y archivo. Para EIGD-H, conservar el
   MP4 publicado intacto como fuente de hash. No tratar dos segmentos con
   el mismo ID de partido como originales independientes aunque sus hashes
   difieran. Para un video local, guardar la constancia de permiso por separado.
2. Elegir ventanas con juego continuo, pelota distinguible y sin cortes,
   sin consultar las predicciones. Registrar fuente, ID de partido, rango y
   decisión de inclusión. Buscar cobertura de los dos tipos de cambio y de
   una ventana sin eventos; no asumir qué contiene cada candidato.
3. Seguir la [guía de anotación](REVIEWED_SEMANTIC_SCORING_2026-10-29.md#preparar-cada-clip-para-revisión-humana).
   Para el MP4 publicado intacto, usar su propio conteo de cuadros y offset
   cero; para un clip derivado, registrar el offset respecto de ese MP4.
   Las etiquetas del corpus no se importan como GT de 7Metros.
4. Después de revisión humana, correr `prepare_semantic_annotation.py check`
   y recién entonces copiar su `manifest_entry` a `clips`. El manifiesto de
   puntuación sigue vacío hasta ese momento.

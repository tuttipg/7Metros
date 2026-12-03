# Primera Femenina, fecha 14: faltan siete cruces publicados

El 03/12/2026 cotejamos la [programación oficial de fecha 14](https://femebal.com/programacion-fecha-14-torneo-metropolitano-clausura-2026/) con el calendario público que usa 7Metros. En los dos PDFs del fin de semana, **siete cruces de Mayores, Primera Femenina están programados para el 14/11**. No se encontró ninguno en ese alcance en el PDF del 15/11. La API pública de 7Metros no devolvió partidos de la temporada 3 en ninguna de esas dos fechas.

| Hora (Argentina) | Local según la programación | Visitante según la programación | Página del sábado |
|---|---|---|---:|
| 16:15 | Argentinos Juniors | Villa Ballester | 1 |
| 18:00 | AFALP | Temperley | 2 |
| 18:00 | Talleres | All Boys | 3 |
| 18:00 | Dorrego Handball | Polvorines | 6 |
| 16:15 | Deportivo Laferrere | Ferro Carril Oeste | 10 |
| 18:00 | Muñiz Handball | Municipalidad de Vicente López | 11 |
| 18:00 | San Fernando Handball | Sagrado Corazón | 15 |

Son horarios publicados, **no** evidencia de que se jugaron ni de sus marcadores. Los nombres están abreviados para lectura y no son identificadores. Los PDFs no aportan los sufijos de equipo necesarios para un cruce inequívoco. No se supone un octavo cruce ni se descartan partidos reprogramados o jugados en otra fecha. No se verificaron resultados ni planillas digitales para fecha 14.

## Cómo reproducir el conteo

- [Sábado 14/11](https://femebal.com/wp-content/uploads/2026/11/Fecha-14-Sabado-con-Arbitros.pdf), SHA-256 `718eb1e90e3cc3932668a48663df4839df448fb6705afe5120f5de25e0ed0436`.
- [Domingo 15/11](https://femebal.com/wp-content/uploads/2026/11/Fecha-14-Domingo-con-Arbitros.pdf), SHA-256 `ed047cfa7a0f915e54f785b466b15e59f218b9c7b89529f6a44b5b51a7c28b2a`.
- En la salida de `pdftotext -layout`, separar páginas por salto de página y celdas por dos o más espacios. Contar filas con categoría `Mayores`, división `1º Division` y rama `F`. Usar sólo la hora y los equipos. No se guardaron copias de los PDFs ni se conservaron nombres de árbitros.
- En la [configuración pública del frontend revisado](https://github.com/tuttipg/7Metros/blob/f3c752d35b37b98d094c6b11561846d0840ae712/script.js), el GET a `partidos` se limitó a `select=id,fecha`, `temporada_id=eq.3`, `fecha=in.(2026-11-14,2026-11-15)` y `Prefer: count=exact`. Respondió HTTP 200 con `Content-Range: */0` y lista vacía. Consulta de sólo lectura, sin jugadores ni tablas privadas.

La falta de calendario no es exclusiva de [fecha 15](./femebal-clausura-2026-fecha-15-cobertura-7metros.md): ya hay evidencia para dos fines de semana. No se asignaron IDs oficiales, no se dio de alta ningún partido y no se importaron marcadores.

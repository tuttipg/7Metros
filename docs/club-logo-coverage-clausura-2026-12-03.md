# Cobertura pública de escudos · Clausura 2026

Consulta de solo lectura del 03/12/2026. La temporada 3 devuelve **1.152 equipos**, correspondientes a **107 IDs distintos de club**. Se encontraron las 107 filas públicas de clubes para ese conjunto.

| Estado de las URLs configuradas | Clubes |
|---|---:|
| Sin URL | 19 |
| HTTPS válido sintácticamente, sin prueba de carga en esta revisión | 88 |
| URL no válida sintácticamente | 0 |
| Sólo HTTP | 0 |

El informe encontró **una URL exacta compartida** entre dos filas públicas: ID 51, *Club Atlético Huracán*, e ID 61, *C.A. HURACAN*. No se concluye que sean dos instituciones distintas ni que una fila sea duplicada: hace falta cotejar la identidad oficial antes de unificar, borrar o cambiar algo. Que la URL sea igual tampoco prueba que cargue o que exista permiso para usar la imagen.

## Alcance de la comprobación

- Se utilizó el [acceso público configurado para el frontend de revisión](https://github.com/tuttipg/7Metros/blob/f3c752d35b37b98d094c6b11561846d0840ae712/script.js). GET a `equipos` limitado a `id,club_id` con `temporada_id=eq.3`; después GET a `clubes` limitado a `id,nombre,logo_url` para esos 107 IDs.
- Se pidió `Prefer: count=exact`, se comprobó el total de filas y que los IDs de clubes devueltos coincidieran exactamente con el conjunto de equipos. Sobre las filas en memoria se ejecutó [la auditoría offline](./club-logo-audit.md), sin pasarle observaciones de navegador.
- No se conservaron las URLs, la clave pública, el export ni imágenes. No se hizo GET a los escudos, no se consultaron jugadores y no se actualizó ningún registro.

Próximo paso: corroborar la identidad de ambos IDs con una fuente oficial y probar el render de URLs ya configuradas por separado. Por ahora, conservar las iniciales donde falte imagen y no reemplazar ni fusionar clubes.

## Revisión de identidad de los dos «Huracán»

Un GET adicional al catálogo público de `equipos` devolvió 20 filas completas para `temporada_id=eq.3` y `club_id=in.(51,61)`. Las dos filas de club tienen alcances deportivos distintos, sin superposición en rama, categoría y división:

| ID en 7Metros | Equipos en la temporada | Mayores femeninas en 7Metros | Etiqueta compatible en la programación de FEMEBAL |
|---|---:|---|---|
| 51 | 14 | Liga de Honor Plata y 3.ª | DB Handball Huracán de San Justo |
| 61 | 6 | 2.ª | C. A. Huracán |

En la [programación del 23/11, página 1](https://femebal.com/wp-content/uploads/2026/11/Programacion-Lunes-23.pdf#page=1), FEMEBAL distingue al equipo de San Justo en 3.ª y a C. A. Huracán en 2.ª. En [la programación de fecha 13, página 13](https://femebal.com/wp-content/uploads/2026/11/Fecha-13-Sabado.pdf#page=13), el nombre de San Justo figura también en Honor Plata. Por separado, el [sitio oficial de C. A. Huracán](https://cahuracan.com/actividades/handball-femenino) identifica su actividad con el club de Parque Patricios.

**Inferencia para revisar:** el ID 51 es candidato a corresponder al equipo de San Justo y el 61 al de Parque Patricios. La diferencia entre las dos etiquetas es comprobable en el calendario, pero el vínculo con los IDs internos se infiere de sus competencias y no cuenta con un ID oficial cruzado. No fusionar las filas ni considerar la URL compartida como evidencia de identidad. Antes de reemplazar el escudo, confirmar el vínculo con identificadores oficiales y la procedencia y permiso de la imagen. No se cambiaron nombres, escudos ni asignaciones.

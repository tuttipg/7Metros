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

# Trazabilidad

## Requisito → gate → evidencia

La siguiente matriz relaciona los requisitos no funcionales de `POST /habilitados` con controles automatizados y evidencias disponibles en GitHub Actions.

| Requisito | Gate o prueba (herramienta y umbral) | Bloquea / avisa | Etapa | Run fallido / evidencia de fallo | Run corregido |
| --- | --- | --- | --- | --- | --- |
| El campo `aprobados` debe existir y ser un arreglo de strings. | Jest + Supertest: HTTP 400 para campo ausente, tipo incorrecto y elementos no string. | Bloquea si falla una prueba. | Pull Request y push a `main`. | Casos de campo ausente, `aprobados` como string y elemento no string en `tests/habilitados.test.js`. | [CI exitoso #2](https://github.com/iGorillaVR/INF384-lab6-base/actions/runs/45909962830) |
| Los códigos deben cumplir el formato y la respuesta no debe reflejar valores inválidos ni detalles internos. | Jest + Supertest: código inválido devuelve HTTP 400; respuesta sin el valor recibido ni stack trace. | Bloquea si falla una prueba. | Pull Request y push a `main`. | Pruebas de formato inválido y payload XSS en `tests/habilitados.test.js` y `tests/formato.test.js`. | [CI exitoso #2](https://github.com/iGorillaVR/INF384-lab6-base/actions/runs/45909962830) |
| La lista debe tener un máximo de 100 elementos para mitigar entradas excesivas. | Jest + Supertest / fast-check: listas de más de 100 elementos devuelven HTTP 400 antes de validar formatos individuales. | Bloquea si falla una prueba. | Pull Request y push a `main`. | Property test `Property 6: Size limit enforcement`. | [CI exitoso #2](https://github.com/iGorillaVR/INF384-lab6-base/actions/runs/45909962830) |
| Los errores inesperados no deben exponer mensajes internos, stack traces ni rutas del servidor. | Jest + Supertest: excepción simulada del repositorio devuelve HTTP 500 con mensaje genérico. | Bloquea si falla una prueba. | Pull Request y push a `main`. | Prueba de error inesperado del repositorio en `tests/habilitados.test.js`. | [CI exitoso #2](https://github.com/iGorillaVR/INF384-lab6-base/actions/runs/45909962830) |
| No incorporar dependencias con vulnerabilidades altas o críticas. | SCA: `npm audit --audit-level=high`. Umbral: cero vulnerabilidades High o Critical. | Bloquea el workflow. | Pull Request y push a `main`. | No se observó un run fallido por SCA en las ejecuciones consultadas. | [CI exitososo #2](https://github.com/iGorillaVR/INF384-lab6-base/actions/runs/45909962830) |
| No publicar secretos ni claves en el repositorio. | Gitleaks (`gitleaks/gitleaks-action@v2`). Umbral: cero secretos detectados. | Bloquea ante cualquier hallazgo. | Push a `main` y Pull Request, según el workflow. | [CI fallido #1](https://github.com/iGorillaVR/INF384-lab6-base/actions/runs/45909680356): detectó `generic-api-key` en `config/ejemplo.env`, línea 4. | [CI exitoso #2](https://github.com/iGorillaVR/INF384-lab6-base/actions/runs/45909962830): tras reemplazar el valor por un placeholder, Gitleaks reportó `No leaks detected`. |
| La cobertura de líneas en `src/` debe ser como mínimo 80 %. | Jest: `collectCoverageFrom: ['src/**/*.js']` y `coverageThreshold.global.lines = 80`. | Bloquea si queda por debajo del 80 %. | Pull Request y push a `main`. | No se observó un run fallido por cobertura en las ejecuciones consultadas. | [CI exitoso #2](https://github.com/iGorillaVR/INF384-lab6-base/actions/runs/45909962830). Kiro reportó 94.28 % de cobertura local. |

## Evidencia de ejecuciones de GitHub Actions

- **Ejecución fallida (#1):** [feat: implement habilitados endpoint and security gates](https://github.com/iGorillaVR/INF384-lab6-base/actions/runs/45909680356). Falló porque Gitleaks detectó un posible secreto en `config/ejemplo.env`, línea 4.
- **Ejecución corregida (#2):** [Replace CATALOGO_API_KEY with placeholder](https://github.com/iGorillaVR/INF384-lab6-base/actions/runs/45909962830). Terminó con `success`; SCA, Secret Detection y Tests con cobertura finalizaron correctamente.

## Cambios a la propuesta de Kiro

| Documento | Qué propuso Kiro | Qué cambiamos | Por qué |
| --- | --- | --- | --- |
| `requirements.md` | La propuesta inicial consideraba habilitados todos los cursos cuando `aprobados` estaba vacío. | Se estableció que con una lista vacía solo se habilitan cursos sin prerrequisitos. | Un curso con prerrequisitos no debe habilitarse si ninguno ha sido aprobado. |
| `requirements.md` | La propuesta inicial utilizaba `^[0-9][A-Z]{3}[0-9]{2}$` para validar códigos. | Se cambió por `^[A-Z0-9]{6}$`. | Los códigos reales del catálogo tienen seis caracteres alfanuméricos en mayúsculas; el patrón inicial rechazaba códigos válidos. |

## Estado de la evidencia

La ejecución #2 confirma que GitHub Actions terminó exitosamente y que los tres gates configurados pasaron: SCA, detección de secretos y tests con cobertura. Kiro reportó 94.28 % de cobertura local, por encima del umbral del 80 %.

Las pruebas de validación y manejo de errores se evidencian mediante los tests de Jest y Supertest del repositorio. Para los requisitos donde no hubo una ejecución fallida observada, se indica el nombre o tipo de prueba en lugar de inventar un enlace de fallo.

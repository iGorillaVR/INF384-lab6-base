# Implementation Plan: POST /habilitados

## Overview

Implementación incremental del endpoint `POST /habilitados` sobre el stack Node.js 22 / CommonJS / Express 4 / Jest + Supertest.

Las tareas siguen este orden: Infraestructura → Lógica core → Validación → Tests → CI/CD. Cada tarea especifica los archivos involucrados y su criterio de completitud.

Las siete pruebas basadas en propiedades (Properties 1–7) son obligatorias. No deben omitirse.

---

## Tasks

- [ ] 1. Preparar infraestructura del proyecto
  - Instalar `fast-check` como dependencia de desarrollo ejecutando:
    ```bash
    npm install --save-dev fast-check
    ```
  - Verificar que `package.json` y `package-lock.json` reflejan la dependencia instalada.
  - No agregar `fast-check` como dependencia de producción.
  - _Requirements: 7.1_

- [ ] 2. Configurar cobertura en Jest
  - [ ] 2.1 Configurar el umbral global de cobertura en `jest.config.js`
    - Dentro del objeto de configuración existente, agregar:
      ```js
      collectCoverage: true,
      collectCoverageFrom: ['src/**/*.js'],
      coverageThreshold: {
        global: {
          lines: 80
        }
      }
      ```
    - La recopilación debe incluir todos los archivos JavaScript bajo `src/`, incluido `src/server.js`. No excluir archivos de producción.
    - Verificar que `npm test -- --coverage` termina con código 0 cuando la cobertura alcanza al menos el 80 % y con código distinto de 0 cuando no alcanza el umbral.
    - _Requirements: 7.1_

- [ ] 3. Implementar la lógica de elegibilidad pura
  - [ ] 3.1 Crear `src/routes/habilitados.js` con la función `calcularHabilitados`
    - Crear el archivo `src/routes/habilitados.js`.
    - Declarar la constante `SIZE_LIMIT = 100`.
    - Implementar y exportar la función pura:
      ```js
      function calcularHabilitados(aprobados, catalogo) {
        const aprobadosSet = new Set(aprobados);

        return catalogo.filter(curso =>
          !aprobadosSet.has(curso.id) &&
          curso.prerequisites.every(req =>
            aprobadosSet.has(req)
          )
        );
      }
      ```
    - No conectar todavía la función al handler HTTP ni al repositorio.
    - Criterio: la función devuelve correctamente los 27 cursos para `["1INF25", "1INF27", "1INF49"]` cuando se invoca con el catálogo real.
    - _Requirements: 1.1, 1.2, 1.3, 1.5_

  - [ ] 3.2 Escribir property test: Property 1 — Partition completeness
    - En `tests/habilitados.test.js`, crear el bloque `describe('PBT – lógica pura')` si todavía no existe.
    - Agregar el comentario:
      ```js
      // Feature: habilitados, Property 1: Partition completeness
      ```
    - Usar `fc.subarray` sobre los IDs del catálogo real, con al menos 100 iteraciones.
    - Verificar que cada curso del catálogo pertenece exactamente a una de estas categorías: aprobado, habilitado o bloqueado.
    - _Validates: Requirements 1.1, 1.2, 1.3_

  - [ ] 3.3 Escribir property test: Property 2 — Monotonicity
    - Agregar el comentario:
      ```js
      // Feature: habilitados, Property 2: Monotonicity
      ```
    - Generar pares `(A, B)` de subconjuntos de IDs del catálogo donde `A` sea subconjunto de `B`, con al menos 100 iteraciones.
    - Verificar que todo curso en `habilitados(A)` cuyo ID no esté en `B` también pertenece a `habilitados(B)`.
    - _Validates: Requirements 1.1, 1.2_

  - [ ] 3.4 Escribir property test: Property 3 — Self-exclusion
    - Agregar el comentario:
      ```js
      // Feature: habilitados, Property 3: Self-exclusion
      ```
    - Para cualquier subconjunto `A` de IDs del catálogo, verificar que ningún curso devuelto tenga su ID dentro de `A`.
    - _Validates: Requirement 1.2_

  - [ ] 3.5 Escribir property test: Property 4 — Prerequisites satisfaction
    - Agregar el comentario:
      ```js
      // Feature: habilitados, Property 4: Prerequisites satisfaction
      ```
    - Para cualquier subconjunto `A` de IDs del catálogo, verificar que todo curso devuelto tenga todos sus prerrequisitos dentro de `A`.
    - _Validates: Requirement 1.2_

  - [ ] 3.6 Escribir property test: Property 5 — Empty prerequisites
    - Agregar el comentario:
      ```js
      // Feature: habilitados, Property 5: Empty prerequisites
      ```
    - Para cualquier subconjunto `A`, verificar que todo curso con `prerequisites=[]` cuyo ID no esté en `A` aparezca en el resultado.
    - _Validates: Requirement 1.3_

- [ ] 4. Implementar el Validator y el handler HTTP
  - [ ] 4.1 Agregar el handler `POST /habilitados` a `src/routes/habilitados.js`
    - Importar `repositorio` desde `../data/repositorio`.
    - Crear el router Express y definir `router.post('/', handler)`.
    - Implementar las validaciones en este orden exacto:
      1. Campo `aprobados` ausente → HTTP 400: `"el campo aprobados es obligatorio"`.
      2. `aprobados` no es un array → HTTP 400: `"aprobados debe ser un arreglo"`.
      3. Algún elemento no es string → HTTP 400: `"aprobados debe ser un arreglo de strings"`.
      4. Longitud mayor que `SIZE_LIMIT` → HTTP 400: `"aprobados supera el límite máximo de elementos"`.
      5. Algún código no cumple `/^[A-Z0-9]{6}$/` → HTTP 400: `"uno o más códigos tienen formato inválido"`.
    - El chequeo del límite debe ocurrir antes de validar individualmente los formatos de los códigos.
    - Envolver la consulta del repositorio y el cálculo en `try/catch`. Ante una excepción inesperada, responder HTTP 500 con `{ "error": "error interno del servidor" }`.
    - Invocar `calcularHabilitados` y devolver `{ habilitados: [...] }` con HTTP 200.
    - No incluir valores inválidos recibidos, mensajes internos de excepción, stack traces ni rutas internas en las respuestas.
    - Exportar el router mediante `module.exports = router`.
    - _Requirements: 1.1, 1.2, 1.3, 1.5, 2.1, 2.2, 2.3, 2.4, 3.1, 3.2, 3.3, 4.1, 4.2, 4.3, 4.4, 5.1, 5.2, 5.3, 6.1, 6.2_

  - [ ] 4.2 Montar el router en `src/app.js`
    - Localizar el comentario placeholder existente para montar routers.
    - Añadir:
      ```js
      app.use('/habilitados', require('./routes/habilitados'));
      ```
    - No modificar ninguna otra línea de `src/app.js`.
    - Criterio: `src/app.js` carga sin errores y el endpoint responde a `POST /habilitados`.
    - _Requirements: 1.1_

- [ ] 5. Checkpoint — verificar lógica e integración básica
  - Ejecutar las pruebas existentes y las nuevas pruebas implementadas hasta este punto.
  - Confirmar que la lógica de elegibilidad y la integración básica funcionan antes de continuar.
  - Resolver cualquier fallo antes de avanzar.
  - No continuar si las pruebas no pasan.

- [ ] 6. Completar los tests de ejemplo y casos límite con Supertest
  - [ ] 6.1 Completar `tests/habilitados.test.js` con tests de ejemplo y casos límite
    - Completar el archivo creado en la tarea 3.2; no crear un segundo archivo ni duplicar la suite de pruebas.
    - Importar `supertest` y `src/app.js`.
    - Importar `calcularHabilitados` desde `src/routes/habilitados` para los tests de lógica pura.
    - Agregar el bloque `describe('POST /habilitados – casos de ejemplo')` con estos tests:
      - `aprobados=["1INF25","1INF27","1INF49"]` → HTTP 200, 27 cursos, incluidos `1INF29`, `1INF30`, `1INF31` y `1INF32`.
      - `aprobados=[]` → HTTP 200, solo cursos con `prerequisites=[]`.
      - `aprobados` contiene los 87 IDs del catálogo → HTTP 200, `habilitados=[]`.
      - Código válido inexistente en el catálogo (por ejemplo, `"ZZZZZZ"`) → HTTP 200, sin error interno.
      - Payload XSS `"1INF30<script>"` → HTTP 400; el body no contiene el string recibido ni `<script>` y no expone stack trace.
      - Campo `aprobados` ausente → HTTP 400 con `{ "error": "el campo aprobados es obligatorio" }`.
      - `aprobados` como string → HTTP 400 con `{ "error": "aprobados debe ser un arreglo" }`.
      - Elemento no-string en array (por ejemplo, `[42]`) → HTTP 400 con `{ "error": "aprobados debe ser un arreglo de strings" }`.
      - Lista de 101 elementos → HTTP 400 con `{ "error": "aprobados supera el límite máximo de elementos" }`.
      - Mock de `repositorio.listar()` que lanza una excepción → HTTP 500 con `{ "error": "error interno del servidor" }`.
    - _Requirements: 1.1, 1.3, 1.4, 2.3, 3.1, 3.2, 3.3, 4.1, 4.2, 4.3, 4.4, 5.1, 6.1, 6.2_

  - [ ] 6.2 Verificar preservación de campos en la respuesta
    - En el mismo archivo de tests, agregar una prueba que compruebe que, para cada curso devuelto por `aprobados=["1INF25","1INF27","1INF49"]`, los campos `id`, `name`, `credits`, `cycle`, `type` y `prerequisites` coinciden exactamente con los del catálogo obtenido mediante `repositorio.listar()`.
    - _Requirements: 2.2_

- [ ] 7. Escribir property tests de seguridad HTTP con Supertest y fast-check
  - [ ] 7.1 Escribir property test: Property 6 — Size limit enforcement
    - En el bloque `describe('PBT – HTTP')` de `tests/habilitados.test.js`, agregar:
      ```js
      // Feature: habilitados, Property 6: Size limit enforcement
      ```
    - Generar arrays de longitud mayor que 100 con strings arbitrarios, con al menos 100 iteraciones.
    - Verificar HTTP 400 y el mensaje de error correspondiente al tamaño excedido.
    - Comprobar que el rechazo por tamaño ocurre antes de validar el formato individual de los códigos.
    - _Validates: Requirements 5.1, 5.3_

  - [ ] 7.2 Escribir property test: Property 7 — Code format enforcement
    - Agregar:
      ```js
      // Feature: habilitados, Property 7: Code format enforcement
      ```
    - Generar arrays de tamaño menor o igual a 100 que contengan al menos un string que no cumpla `/^[A-Z0-9]{6}$/`, con al menos 100 iteraciones.
    - Verificar HTTP 400 y que el body no contiene el string inválido recibido.
    - _Validates: Requirements 4.1, 4.2_

- [ ] 8. Checkpoint — cobertura y tests completos
  - Ejecutar `npm test -- --coverage`.
  - Confirmar que todas las pruebas de ejemplo y las siete propiedades pasan.
  - Confirmar que la cobertura global de líneas es al menos 80 % en todos los archivos JavaScript bajo `src/`.
  - Resolver cualquier fallo antes de continuar.

- [ ] 9. Configurar gates de seguridad en CI
  - [ ] 9.1 Agregar SCA gate a `.github/workflows/ci.yml`
    - En el job existente, después del paso `npm ci`, añadir:
      ```yaml
      - name: Software Composition Analysis
        run: npm audit --audit-level=high
      ```
    - Criterio: el pipeline falla si hay dependencias con severidad High o Critical.
    - _Requirements: Gate SCA_

  - [ ] 9.2 Agregar Gitleaks secret detection a `.github/workflows/ci.yml`
    - Añadir un paso de Gitleaks usando la acción `gitleaks/gitleaks-action@v2` (o una alternativa equivalente compatible con el workflow existente):
      ```yaml
      - name: Secret Detection
        uses: gitleaks/gitleaks-action@v2
        env:
          GITHUB_TOKEN: ${{ secrets.GITHUB_TOKEN }}
      ```
    - Criterio: el pipeline falla si se detecta algún secreto en el repositorio.
    - _Requirements: Gate Secret Detection_

  - [ ] 9.3 Habilitar cobertura en el comando de tests de CI
    - Localizar el paso que ejecuta `npm test` en `.github/workflows/ci.yml`.
    - Reemplazarlo por:
      ```yaml
      - name: Tests con cobertura
        run: npm test -- --coverage
      ```
    - Gracias al `coverageThreshold` configurado en la tarea 2.1, Jest debe fallar con código distinto de 0 si la cobertura es inferior al 80 %.
    - _Requirements: 7.1, Gate Test Coverage_

- [ ] 10. Checkpoint final — pipeline completo
  - Ejecutar el workflow de GitHub Actions.
  - Confirmar que los tests, el umbral de cobertura, SCA y Secret Detection terminan correctamente.
  - Revisar que los tres gates estén activos y que un fallo en cualquiera de ellos haga fallar el workflow.
  - Resolver cualquier fallo antes de considerar completa la implementación.

---

## Notes

- Todas las tareas numeradas son obligatorias, incluidas las siete pruebas basadas en propiedades (Properties 1–7).
- Cada tarea referencia los requisitos específicos para mantener la trazabilidad.
- Los checkpoints requieren validar incrementalmente antes de avanzar a la siguiente fase.
- Las pruebas basadas en propiedades verifican garantías generales de correctitud; los tests de ejemplo verifican escenarios concretos y casos límite.
- El orden obligatorio de validación en el handler es: presencia del campo → tipo array → elementos string → límite de tamaño → formato de códigos.
- `src/data/repositorio.js` no debe modificarse en ninguna tarea.
- No deben añadirse dependencias de producción para implementar esta funcionalidad.
- Las tareas de CI deben conservar la configuración existente del workflow y agregar los gates sin eliminar pasos necesarios.

---

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1"] },
    { "id": 1, "tasks": ["2.1", "3.1"] },
    { "id": 2, "tasks": ["3.2", "3.3", "3.4", "3.5", "3.6"] },
    { "id": 3, "tasks": ["4.1"] },
    { "id": 4, "tasks": ["4.2"] },
    { "id": 5, "tasks": ["5"] },
    { "id": 6, "tasks": ["6.1"] },
    { "id": 7, "tasks": ["6.2", "7.1", "7.2"] },
    { "id": 8, "tasks": ["8"] },
    { "id": 9, "tasks": ["9.1", "9.2", "9.3"] },
    { "id": 10, "tasks": ["10"] }
  ]
}
```

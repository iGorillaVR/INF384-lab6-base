# Diseño: POST /habilitados

## Overview

Este componente añade el endpoint `POST /habilitados` a la API Malla
INF. Recibe los códigos de cursos aprobados (`aprobados`) y devuelve los
cursos del catálogo para los cuales el alumno cumple la regla de
elegibilidad: el curso no ha sido aprobado y todos sus prerrequisitos
sí. Los cursos sin prerrequisitos están habilitados si todavía no han
sido aprobados.

La implementación utiliza exclusivamente `src/data/repositorio.js` para
acceder al catálogo. También aborda los tres hallazgos de seguridad del
laboratorio: listas excesivamente grandes, códigos malformados que
pueden exponer errores internos y solicitudes con tipos de datos
incorrectos.

------------------------------------------------------------------------

## Architecture

``` text
Cliente HTTP
  POST /habilitados
       |
       v
src/app.js (monta el router)
       |
       v
src/routes/habilitados.js
  Validator -> repositorio.listar()
            -> calcularHabilitados()
            -> respuesta HTTP
       |
       v
src/data/repositorio.js
       |
       v
data/cursos.json (solo lectura)
```

El flujo valida estructura, tipos, tamaño y formato antes de calcular la
elegibilidad. No se accede directamente a `data/cursos.json` desde el
endpoint.

------------------------------------------------------------------------

## Components and Interfaces

  -------------------------------------------------------------------------------------------------------------------
  Archivo                       Tipo                    Responsabilidad
  ----------------------------- ----------------------- -------------------------------------------------------------
  `src/routes/habilitados.js`   Nuevo                   Define `POST /habilitados`, validación, función de
                                                        elegibilidad y handler HTTP.

  `src/app.js`                  Modificado              Monta el router mediante
                                                        `app.use('/habilitados', require('./routes/habilitados'))`.

  `tests/habilitados.test.js`   Nuevo                   Pruebas de ruta con Supertest y pruebas de lógica.

  `jest.config.js`              Modificado              Configura cobertura de todos los archivos de `src/` y umbral
                                                        global del 80 %.

  `package.json`                Modificado              Agrega `fast-check` como dependencia de desarrollo.

  `package-lock.json`           Modificado              Registra la dependencia instalada.

  `.github/workflows/ci.yml`    Modificado              Incorpora pruebas, SCA y detección de secretos.
  -------------------------------------------------------------------------------------------------------------------

### Interfaces principales

**Validator:** recibe `req.body` y comprueba que exista `aprobados`, que
sea un array, que todos sus elementos sean strings, que no supere el
límite y que cada código cumpla el formato.

**EligibilityEngine:** función pura
`calcularHabilitados(aprobados, catalogo)`, que devuelve los cursos que
cumplen la regla de elegibilidad.

**Handler HTTP:** coordina validación, consulta del repositorio, cálculo
y respuesta HTTP.

------------------------------------------------------------------------

## Data Models

El endpoint utiliza los objetos existentes que devuelve
`repositorio.listar()`.

Ejemplo de Course:

``` json
{
  "id": "1INF30",
  "name": "Programación 3",
  "credits": 5.0,
  "cycle": 6,
  "type": "obligatorio",
  "prerequisites": ["1INF25"]
}
```

`cycle` puede ser un entero o `null`, según el catálogo.

Request:

``` json
{
  "aprobados": ["1INF25", "1INF27", "1INF49"]
}
```

`aprobados` es un array de strings. Cada código debe cumplir
`^[A-Z0-9]{6}$` y se permiten como máximo 100 elementos.

Response 200:

``` json
{
  "habilitados": [
    {
      "id": "1INF30",
      "name": "Programación 3",
      "credits": 5.0,
      "cycle": 6,
      "type": "obligatorio",
      "prerequisites": ["1INF25"]
    }
  ]
}
```

Los objetos se devuelven sin transformar ni añadir campos.

------------------------------------------------------------------------

## Algoritmo de elegibilidad

La función `calcularHabilitados(aprobados, catalogo)` recibe los IDs
aprobados y el catálogo:

``` javascript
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

### Complejidad

La construcción del `Set` cuesta O(a), donde `a` es la cantidad de
códigos aprobados. El filtrado cuesta O(n \* p), donde `n` es el número
de cursos (87 en el catálogo actual) y `p` el promedio de prerrequisitos
por curso. La complejidad total es O(a + n \* p). Las búsquedas con
`Set.has()` tienen costo promedio O(1), pero eso no convierte la
operación completa en O(1).

### Separación handler / lógica

`calcularHabilitados` es una función pura, sin I/O ni efectos
secundarios. El handler valida, llama a `repositorio.listar()`, invoca
la función y devuelve la respuesta. Esto permite probar la lógica
directamente, además de probar la ruta con Supertest.

------------------------------------------------------------------------

## Validación de entrada

### Orden de validaciones

1.  Si falta `aprobados`, responder HTTP 400.
2.  Si `aprobados` no es un array, responder HTTP 400.
3.  Si algún elemento no es string, responder HTTP 400.
4.  Si la longitud supera `SIZE_LIMIT`, responder HTTP 400.
5.  Si algún código no cumple el regex, responder HTTP 400.
6.  Si todas las validaciones pasan, calcular elegibilidad.

El límite se comprueba antes de iterar los códigos y ejecutar
expresiones regulares, para rechazar rápidamente listas como la de 5,000
elementos del incidente.

### Mensajes de error exactos

  --------------------------------------------------------------------------------------------------------------------
  Condición                                     HTTP Body
  --------------------- ---------------------------- -----------------------------------------------------------------
  Campo ausente                                  400 `{ "error": "el campo aprobados es obligatorio" }`

  No es array                                    400 `{ "error": "aprobados debe ser un arreglo" }`

  Elemento no-string                             400 `{ "error": "aprobados debe ser un arreglo de strings" }`

  Supera el límite                               400 `{ "error": "aprobados supera el límite máximo de elementos" }`

  Código inválido                                400 `{ "error": "uno o más códigos tienen formato inválido" }`
  --------------------------------------------------------------------------------------------------------------------

### Formato de código

``` javascript
/^[A-Z0-9]{6}$/
```

Exige exactamente seis caracteres alfanuméricos en mayúsculas. Los
valores inválidos, incluidos HTML y scripts, se rechazan. El valor
proporcionado por el usuario nunca se incluye en el mensaje de error.

Un código con formato válido que no exista en el catálogo se procesa
normalmente y no provoca un error interno.

### Size Limit: 100 elementos

El límite establecido es 100 elementos.

Justificación:

-   El catálogo contiene 87 cursos.
-   El incidente de 5,000 códigos produjo aproximadamente 40 segundos de
    bloqueo del hilo de Node.js.
-   El límite de 100 ofrece un margen aproximado del 15 % sobre los 87
    cursos y permite tolerar duplicados.
-   Es un valor sencillo de comunicar y mantener.
-   Las solicitudes superiores al límite se rechazan antes de validar
    individualmente los códigos.

El valor debe implementarse como una constante `SIZE_LIMIT = 100`.

------------------------------------------------------------------------

## Contrato HTTP

Request:

``` http
POST /habilitados
Content-Type: application/json
```

``` json
{
  "aprobados": ["1INF25", "1INF27", "1INF49"]
}
```

Éxito (200):

``` json
{
  "habilitados": []
}
```

La respuesta contiene la colección de cursos elegibles bajo la propiedad
`habilitados`. Si no hay cursos elegibles, devuelve un array vacío.

Error de validación (400):

``` json
{
  "error": "mensaje exacto según tabla de validación"
}
```

Error interno (500):

``` json
{
  "error": "error interno del servidor"
}
```

  Escenario                               HTTP
  ------------------------------------- ------
  Entrada válida con cursos elegibles      200
  Entrada válida sin cursos elegibles      200
  Campo ausente                            400
  Valor no-array                           400
  Elemento no-string                       400
  Lista superior al límite                 400
  Código con formato inválido              400
  Excepción inesperada                     500

------------------------------------------------------------------------

## Error Handling

El handler utiliza `try/catch` para controlar excepciones inesperadas.
Ante una excepción responde HTTP 500 con
`{ "error": "error interno del servidor" }`.

``` javascript
try {
  // Validar, calcular y responder.
} catch (_err) {
  res.status(500).json({ error: 'error interno del servidor' });
}
```

La respuesta no debe incluir `err.message`, `err.stack`, rutas del
sistema de archivos, nombres de módulos internos, valores recibidos del
usuario ni otros detalles de implementación.

------------------------------------------------------------------------

## Correctness Properties

Las siguientes propiedades deben verificarse mediante pruebas
automatizadas. Las siete propiedades principales corresponden a las
definidas en `requirements.md`.

### Property 1: Partition completeness

Para cada curso del catálogo y cada array válido `A`, el curso pertenece
exactamente a una categoría: aprobado (`id` está en `A`), habilitado
(`id` no está en `A` y todos los prerrequisitos están en `A`) o
bloqueado (`id` no está en `A` y al menos un prerrequisito no está en
`A`).

**Validates: Requirements 1.1, 1.2, 1.3**

### Property 2: Monotonicity (subset invariant)

Para arrays válidos `A` y `B`, si `A` es subconjunto de `B`, todo curso
de `habilitados(A)` cuyo ID no esté en `B` también debe pertenecer a
`habilitados(B)`. Aprobar cursos adicionales no elimina la elegibilidad
de cursos que aún no se han aprobado.

**Validates: Requirements 1.1, 1.2**

### Property 3: Self-exclusion

Para cualquier array válido `A`, ningún curso devuelto en
`habilitados(A)` puede tener su ID dentro de `A`.

**Validates: Requirements 1.2**

### Property 4: Prerequisites satisfaction

Todo curso devuelto en `habilitados(A)` debe tener todos sus
prerrequisitos dentro de `A`.

**Validates: Requirements 1.2**

### Property 5: Empty prerequisites

Todo curso con `prerequisites` vacío debe aparecer en `habilitados(A)`
siempre que su ID no esté en `A`.

**Validates: Requirements 1.3**

### Property 6: Size limit enforcement

Cualquier array con longitud superior a `SIZE_LIMIT` debe ser rechazado
con HTTP 400 antes de validar individualmente los códigos o calcular
elegibilidad.

**Validates: Requirements 5.1, 5.3**

### Property 7: Code format enforcement

Cualquier array que contenga un string que no cumpla `^[A-Z0-9]{6}$`
debe ser rechazado con HTTP 400 y el cuerpo de respuesta no debe
reflejar el valor inválido.

**Validates: Requirements 4.1, 4.2**

### Propiedades adicionales de validación y seguridad

-   **Preservación de campos:** los campos `id`, `name`, `credits`,
    `cycle`, `type` y `prerequisites` de cada curso devuelto deben
    coincidir con los del catálogo.
-   **Rechazo de tipo no-array:** cualquier valor de `aprobados` que no
    sea array debe producir HTTP 400 con el mensaje definido.
-   **Rechazo de elemento no-string:** cualquier array con un elemento
    no-string debe producir HTTP 400 con el mensaje definido.
-   **Sin reflexión del input:** el cuerpo de error no debe contener los
    strings inválidos recibidos, incluidos payloads HTML o scripts.

------------------------------------------------------------------------

## Testing Strategy

### Archivo: `tests/habilitados.test.js`

Las pruebas de ruta utilizan Supertest sobre `src/app.js`, sin levantar
el servidor. `calcularHabilitados` se importa directamente para probar
la lógica pura.

Se utiliza `fast-check` como dependencia de desarrollo. Cada prueba
basada en propiedades ejecuta al menos 100 iteraciones.

### Tests de propiedad

  -----------------------------------------------------------------------
  Test                    Propiedad               Arbitrario generado
  ----------------------- ----------------------- -----------------------
  Completitud de          Property 1              Subconjuntos de IDs del
  partición                                       catálogo

  Monotonicidad           Property 2              Pares A y B donde A es
                                                  subconjunto de B

  Exclusión de aprobados  Property 3              Subconjuntos de IDs del
                                                  catálogo

  Satisfacción de         Property 4              Subconjuntos de IDs del
  prerrequisitos                                  catálogo

  Cursos sin              Property 5              Subconjuntos de IDs del
  prerrequisitos                                  catálogo

  Rechazo por tamaño      Property 6              Arrays de longitud
                                                  superior a 100

  Rechazo de formato      Property 7              Arrays con strings que
                                                  no cumplen el regex
  -----------------------------------------------------------------------

Pruebas adicionales:

  -----------------------------------------------------------------------
  Test                                Comportamiento
  ----------------------------------- -----------------------------------
  Preservación de campos              Los campos devueltos coinciden con
                                      el catálogo

  Rechazo de valores no-array         HTTP 400 para strings, números,
                                      booleanos, objetos y null

  Rechazo de elementos no-string      HTTP 400

  Sin reflexión del input             HTTP 400 sin incluir valores
                                      recibidos
  -----------------------------------------------------------------------

Cada prueba de propiedad debe incluir un comentario identificador:

``` javascript
// Feature: habilitados, Property N: <texto de la propiedad>
```

### Tests de ejemplo y casos límite

  ------------------------------------------------------------------------------
  Test                                       Resultado esperado
  ------------------------------------------ -----------------------------------
  `aprobados=["1INF25","1INF27","1INF49"]`   27 cursos, incluidos 1INF29,
                                             1INF30, 1INF31 y 1INF32

  `aprobados=[]`                             Solo cursos con `prerequisites=[]`

  `aprobados` contiene los 87 IDs            `habilitados=[]`

  Código válido inexistente                  HTTP 200, sin error interno

  Payload XSS                                HTTP 400, sin stack trace ni
                                             reflexión

  Campo `aprobados` ausente                  HTTP 400 con mensaje exacto

  `aprobados` no es array                    HTTP 400 con mensaje exacto

  Elemento no-string                         HTTP 400 con mensaje exacto

  Lista de 101 elementos                     HTTP 400 con mensaje exacto

  `repositorio.listar()` lanza excepción     HTTP 500 con mensaje genérico
  ------------------------------------------------------------------------------

### Cobertura

Se ejecuta con:

``` bash
npm test -- --coverage
```

La configuración de Jest debe recopilar cobertura de todos los archivos
JavaScript bajo `src/`, sin excluir `src/server.js` ni otros archivos de
producción.

Configuración requerida en `jest.config.js`:

``` javascript
collectCoverage: true,
collectCoverageFrom: ['src/**/*.js'],
coverageThreshold: {
  global: {
    lines: 80
  }
}
```

El umbral global exige al menos 80 % de cobertura de líneas. Si la
cobertura es inferior, Jest debe finalizar con un código distinto de
cero, provocando que CI falle.

La suite se ejecuta en cada Pull Request hacia `main` y en cada push a
`main`.

------------------------------------------------------------------------

## CI/CD Security Gates

El pipeline CI incorpora controles automáticos para evitar que cambios
inseguros lleguen a la rama principal. Cada gate debe ejecutarse
automáticamente y bloquear la integración si no cumple su umbral.

### Gate 1: Software Composition Analysis (SCA)

**Objetivo:** identificar vulnerabilidades conocidas en las
dependencias.

**Herramienta:** `npm audit`.

**Comando:**

``` bash
npm audit --audit-level=high
```

**Umbral:**

-   No se permiten vulnerabilidades High.
-   No se permiten vulnerabilidades Critical.
-   Las vulnerabilidades Low y Moderate pueden reportarse sin bloquear.

**Comportamiento:** Blocking gate. Un hallazgo High o Critical debe
hacer fallar el comando y el pipeline.

**Etapa:** Pull Request hacia `main` y push a `main`.

**Justificación:** las dependencias externas pueden contener
vulnerabilidades conocidas. SCA permite detectarlas antes de integrar
cambios. El análisis se ejecuta después de `npm ci` y utiliza
`package-lock.json` como referencia reproducible.

### Gate 2: Secret Detection

**Objetivo:** detectar credenciales, tokens, claves API y otros secretos
expuestos en el repositorio.

**Herramienta:** Gitleaks.

**Mecanismo:** escaneo automatizado del repositorio y de los cambios
incorporados.

**Umbral:** cero secretos o credenciales detectados.

**Comportamiento:** Blocking gate. Cualquier hallazgo debe hacer fallar
el pipeline.

**Etapa:** Pull Request hacia `main` y push a `main`.

**Justificación:** la exposición de credenciales puede permitir accesos
no autorizados a servicios, repositorios o infraestructura. La detección
automática reduce el riesgo de incorporar secretos al repositorio.

### Gate 3: Test Coverage

**Objetivo:** garantizar el nivel mínimo de pruebas automatizadas
exigido por la política de TI.

**Herramienta:** Jest.

**Comando:**

``` bash
npm test -- --coverage
```

**Umbral:** mínimo 80 % de cobertura global de líneas en todos los
archivos JavaScript de `src/`.

**Comportamiento:** Blocking gate. Si la cobertura es inferior al 80 %,
Jest debe finalizar con error y bloquear el pipeline.

**Etapa:** Pull Request hacia `main` y push a `main`.

**Justificación:** la política del laboratorio exige al menos 80 % de
cobertura. El umbral configurado en Jest permite verificarlo
automáticamente.

### Resumen de gates

  --------------------------------------------------------------------------------
  Gate           Herramienta    Umbral             Comportamiento   Etapa
  -------------- -------------- ------------------ ---------------- --------------
  SCA            npm audit      Sin                Blocking         PR y main
                                vulnerabilidades                    
                                High o Critical                     

  Secret         Gitleaks       Cero secretos      Blocking         PR y main
  Detection                     detectados                          

  Test Coverage  Jest           Mínimo 80 % de     Blocking         PR y main
                                cobertura de                        
                                líneas                              
  --------------------------------------------------------------------------------

La implementación concreta de los controles se realizará modificando
`.github/workflows/ci.yml`. Un fallo en cualquiera de los gates debe
producir un resultado global fallido del workflow.

------------------------------------------------------------------------

## Traceability

La siguiente tabla relaciona los requisitos con los componentes, pruebas
y controles que permiten verificar su cumplimiento.

  -----------------------------------------------------------------------------
  Requisito               Componente o mecanismo        Evidencia de
                                                        verificación
  ----------------------- ----------------------------- -----------------------
  Requirement 1: Compute  `calcularHabilitados()` en    Pruebas de
  eligible courses        `src/routes/habilitados.js`   elegibilidad, resultado
                                                        esperado de 27 cursos y
                                                        propiedades PBT 1 a 5

  Requirement 2: Response Handler HTTP                  Pruebas de estructura
  structure                                             JSON, preservación de
                                                        campos y respuesta
                                                        vacía

  Requirement 3: Input    Validator                     Pruebas de campo
  validation ---                                        ausente, valor no-array
  structure                                             y elementos no-string

  Requirement 4: Input    Validator y manejo de errores Pruebas de regex,
  validation --- code                                   payloads HTML/script y
  format and information                                ausencia de reflexión
  leakage                                               

  Requirement 5: DoS      Validator y constante         Pruebas con arrays
  protection ---          `SIZE_LIMIT`                  superiores a 100
  list-size limit                                       elementos y orden de
                                                        validación

  Requirement 6: Error    Handler HTTP y `try/catch`    Prueba de excepción del
  handling                                              repositorio con HTTP
                                                        500 genérico

  Requirement 7: Test     Jest y pipeline CI            Umbral global de 80 %
  coverage                                              

  Gate SCA                `npm audit` en                Ejecución satisfactoria
                          `.github/workflows/ci.yml`    del análisis de
                                                        dependencias

  Gate Secret Detection   Gitleaks en                   Ejecución satisfactoria
                          `.github/workflows/ci.yml`    del análisis de
                                                        secretos

  Gate Test Coverage      Jest en                       Ejecución satisfactoria
                          `.github/workflows/ci.yml`    con cobertura mínima
                                                        del 80 %
  -----------------------------------------------------------------------------

Esta matriz permite identificar qué componente o mecanismo verifica cada
requisito y qué evidencia debe recopilarse durante la implementación y
ejecución del pipeline.

------------------------------------------------------------------------

## Decisiones de diseño

**Sin dependencias nuevas en producción.** `fast-check` se agrega solo
como `devDependency` para los property tests; no tiene impacto en
producción. El código de producción utiliza Node.js, Express y
`repositorio.js`.

**Size Limit de 100.** El catálogo contiene 87 cursos. Se establece un
límite de 100 para tolerar duplicados y rechazar solicitudes
excesivamente grandes, abordando el incidente de 5,000 códigos que
produjo aproximadamente 40 segundos de bloqueo.

**Función `calcularHabilitados` separada del handler.** La función pura
permite probar la lógica directamente, sin HTTP ni I/O, y facilita las
pruebas basadas en propiedades con fast-check.

**Set en lugar de Array.includes.** `Array.includes` tiene costo O(a)
por búsqueda, donde `a` es el tamaño del array. `Set.has()` tiene costo
promedio O(1), por lo que resulta adecuado para comprobar pertenencia.

**Respuesta con envolvente `habilitados`.** Se establece un campo de
nivel superior `habilitados` para mantener una estructura uniforme,
incluso cuando no existen cursos elegibles.

**Validación del tamaño antes del formato.** El límite se comprueba
antes de ejecutar expresiones regulares sobre cada código, reduciendo el
trabajo ante solicitudes excesivamente grandes.

**Controles de seguridad como blocking gates.** SCA y Secret Detection
bloquean la integración ante vulnerabilidades High/Critical o secretos
detectados.

**Cobertura global mínima de 80 %.** La cobertura se mide sobre todos
los archivos JavaScript de `src/`. Jest debe devolver un error si no se
alcanza el umbral, permitiendo que CI bloquee los cambios que incumplan
la política.

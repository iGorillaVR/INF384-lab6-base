'use strict';

const request = require('supertest');
const fc = require('fast-check');
const app = require('../src/app');
const repositorio = require('../src/data/repositorio');
const { calcularHabilitados } = require('../src/routes/habilitados');

const catalogo = repositorio.listar();
const todoIds = catalogo.map(c => c.id);

// ─── Sanity check for task 3.1 ───────────────────────────────────────────────
describe('calcularHabilitados – criterio de completitud (tarea 3.1)', () => {
  test('devuelve exactamente 27 cursos para ["1INF25","1INF27","1INF49"]', () => {
    const aprobados = ['1INF25', '1INF27', '1INF49'];
    const resultado = calcularHabilitados(aprobados, catalogo);
    expect(resultado).toHaveLength(27);
  });

  test('incluye 1INF29, 1INF30, 1INF31 y 1INF32 en el resultado', () => {
    const aprobados = ['1INF25', '1INF27', '1INF49'];
    const resultado = calcularHabilitados(aprobados, catalogo);
    const ids = resultado.map(c => c.id);
    expect(ids).toContain('1INF29');
    expect(ids).toContain('1INF30');
    expect(ids).toContain('1INF31');
    expect(ids).toContain('1INF32');
  });
});

// ─── PBT – lógica pura ────────────────────────────────────────────────────────
describe('PBT – lógica pura', () => {

  // Feature: habilitados, Property 1: Partition completeness
  test('Property 1: Partition completeness', () => {
    fc.assert(
      fc.property(
        fc.subarray(todoIds),
        (aprobados) => {
          const aprobadosSet = new Set(aprobados);
          const habilitados = calcularHabilitados(aprobados, catalogo);
          const habilitadosSet = new Set(habilitados.map(c => c.id));

          for (const curso of catalogo) {
            const esAprobado = aprobadosSet.has(curso.id);
            const esHabilitado = habilitadosSet.has(curso.id);
            const esBloqueado = !esAprobado && !esHabilitado;

            // Exactly one of the three categories must hold
            const count = [esAprobado, esHabilitado, esBloqueado].filter(Boolean).length;
            if (count !== 1) return false;
          }
          return true;
        }
      ),
      { numRuns: 100 }
    );
  });

  // Feature: habilitados, Property 2: Monotonicity
  test('Property 2: Monotonicity', () => {
    fc.assert(
      fc.property(
        fc.subarray(todoIds).chain(a =>
          fc.subarray(todoIds).map(extra => {
            // B = A ∪ extra  → A ⊆ B
            const b = Array.from(new Set([...a, ...extra]));
            return [a, b];
          })
        ),
        ([a, b]) => {
          const bSet = new Set(b);
          const habilitadosA = calcularHabilitados(a, catalogo);
          const habilitadosB = calcularHabilitados(b, catalogo);
          const habilitadosBSet = new Set(habilitadosB.map(c => c.id));

          // Every course in habilitados(A) whose id is NOT in B must be in habilitados(B)
          for (const curso of habilitadosA) {
            if (!bSet.has(curso.id)) {
              if (!habilitadosBSet.has(curso.id)) return false;
            }
          }
          return true;
        }
      ),
      { numRuns: 100 }
    );
  });

  // Feature: habilitados, Property 3: Self-exclusion
  test('Property 3: Self-exclusion', () => {
    fc.assert(
      fc.property(
        fc.subarray(todoIds),
        (aprobados) => {
          const aprobadosSet = new Set(aprobados);
          const habilitados = calcularHabilitados(aprobados, catalogo);

          return habilitados.every(curso => !aprobadosSet.has(curso.id));
        }
      ),
      { numRuns: 100 }
    );
  });

  // Feature: habilitados, Property 4: Prerequisites satisfaction
  test('Property 4: Prerequisites satisfaction', () => {
    fc.assert(
      fc.property(
        fc.subarray(todoIds),
        (aprobados) => {
          const aprobadosSet = new Set(aprobados);
          const habilitados = calcularHabilitados(aprobados, catalogo);

          return habilitados.every(curso =>
            curso.prerequisites.every(req => aprobadosSet.has(req))
          );
        }
      ),
      { numRuns: 100 }
    );
  });

  // Feature: habilitados, Property 5: Empty prerequisites
  test('Property 5: Empty prerequisites', () => {
    fc.assert(
      fc.property(
        fc.subarray(todoIds),
        (aprobados) => {
          const aprobadosSet = new Set(aprobados);
          const habilitados = calcularHabilitados(aprobados, catalogo);
          const habilitadosSet = new Set(habilitados.map(c => c.id));

          const cursosConPrereqVacio = catalogo.filter(c => c.prerequisites.length === 0);

          return cursosConPrereqVacio.every(curso => {
            if (!aprobadosSet.has(curso.id)) {
              return habilitadosSet.has(curso.id);
            }
            return true;
          });
        }
      ),
      { numRuns: 100 }
    );
  });

});

// ─── POST /habilitados – casos de ejemplo ─────────────────────────────────────
describe('POST /habilitados – casos de ejemplo', () => {
  const catalogo = repositorio.listar();

  test('aprobados=["1INF25","1INF27","1INF49"] → 200, 27 cursos, incluye 1INF29/30/31/32', async () => {
    const res = await request(app)
      .post('/habilitados')
      .send({ aprobados: ['1INF25', '1INF27', '1INF49'] });
    expect(res.status).toBe(200);
    expect(res.body.habilitados).toHaveLength(27);
    const ids = res.body.habilitados.map(c => c.id);
    expect(ids).toContain('1INF29');
    expect(ids).toContain('1INF30');
    expect(ids).toContain('1INF31');
    expect(ids).toContain('1INF32');
  });

  test('aprobados=[] → 200, solo cursos con prerequisites=[]', async () => {
    const res = await request(app)
      .post('/habilitados')
      .send({ aprobados: [] });
    expect(res.status).toBe(200);
    const sinReq = catalogo.filter(c => c.prerequisites.length === 0);
    expect(res.body.habilitados).toHaveLength(sinReq.length);
    res.body.habilitados.forEach(c => expect(c.prerequisites).toEqual([]));
  });

  test('aprobados con los 87 IDs → 200, habilitados=[]', async () => {
    const todosIds = catalogo.map(c => c.id);
    const res = await request(app)
      .post('/habilitados')
      .send({ aprobados: todosIds });
    expect(res.status).toBe(200);
    expect(res.body.habilitados).toEqual([]);
  });

  test('código válido inexistente "ZZZZZZ" → 200, sin error interno', async () => {
    const res = await request(app)
      .post('/habilitados')
      .send({ aprobados: ['ZZZZZZ'] });
    expect(res.status).toBe(200);
    expect(res.body).not.toHaveProperty('error');
  });

  test('XSS "1INF30<script>" → 400, sin el string recibido ni stack trace', async () => {
    const res = await request(app)
      .post('/habilitados')
      .send({ aprobados: ['1INF30<script>'] });
    expect(res.status).toBe(400);
    const body = JSON.stringify(res.body);
    expect(body).not.toContain('1INF30<script>');
    expect(body).not.toContain('<script>');
    expect(body).not.toContain('Error');
  });

  test('campo aprobados ausente → 400 con mensaje obligatorio', async () => {
    const res = await request(app)
      .post('/habilitados')
      .send({});
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: 'el campo aprobados es obligatorio' });
  });

  test('aprobados como string → 400 con mensaje de tipo', async () => {
    const res = await request(app)
      .post('/habilitados')
      .send({ aprobados: 'INF123' });
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: 'aprobados debe ser un arreglo' });
  });

  test('elemento no-string [42] → 400 con mensaje de strings', async () => {
    const res = await request(app)
      .post('/habilitados')
      .send({ aprobados: [42] });
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: 'aprobados debe ser un arreglo de strings' });
  });

  test('lista de 101 elementos → 400 con mensaje de límite', async () => {
    const listaValida = Array.from({ length: 101 }, (_, i) =>
      'A' + String(i).padStart(5, '0')
    );
    const res = await request(app)
      .post('/habilitados')
      .send({ aprobados: listaValida });
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: 'aprobados supera el límite máximo de elementos' });
  });

  test('repositorio.listar() lanza excepción → 500 con mensaje de error interno', async () => {
    const spy = jest.spyOn(repositorio, 'listar').mockImplementationOnce(() => {
      throw new Error('DB error');
    });
    const res = await request(app)
      .post('/habilitados')
      .send({ aprobados: ['1INF25'] });
    spy.mockRestore();
    expect(res.status).toBe(500);
    expect(res.body).toEqual({ error: 'error interno del servidor' });
  });
});

// ─── POST /habilitados – preservación de campos ───────────────────────────────
describe('POST /habilitados – preservación de campos', () => {
  test('los campos id, name, credits, cycle, type y prerequisites coinciden exactamente con el catálogo', async () => {
    const res = await request(app)
      .post('/habilitados')
      .send({ aprobados: ['1INF25', '1INF27', '1INF49'] });
    expect(res.status).toBe(200);

    const catalogoMap = new Map(repositorio.listar().map(c => [c.id, c]));

    for (const curso of res.body.habilitados) {
      const ref = catalogoMap.get(curso.id);
      expect(ref).toBeDefined();
      expect(curso.id).toBe(ref.id);
      expect(curso.name).toBe(ref.name);
      expect(curso.credits).toBe(ref.credits);
      expect(curso.cycle).toBe(ref.cycle);
      expect(curso.type).toBe(ref.type);
      expect(curso.prerequisites).toEqual(ref.prerequisites);
    }
  });
});

// ─── PBT – HTTP ───────────────────────────────────────────────────────────────
describe('PBT – HTTP', () => {

  // Feature: habilitados, Property 6: Size limit enforcement
  test('Property 6: Size limit enforcement', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.array(fc.string(), { minLength: 101 }),
        async (aprobados) => {
          const res = await request(app)
            .post('/habilitados')
            .send({ aprobados });
          // Must reject with 400 and the size-limit message
          if (res.status !== 400) return false;
          if (res.body.error !== 'aprobados supera el límite máximo de elementos') return false;
          // Must NOT return the format-error message (size check is first)
          if (res.body.error === 'uno o más códigos tienen formato inválido') return false;
          return true;
        }
      ),
      { numRuns: 100 }
    );
  }, 60000);

  // Feature: habilitados, Property 7: Code format enforcement
  test('Property 7: Code format enforcement', async () => {
    // Generator for a string that does NOT match /^[A-Z0-9]{6}$/
    const invalidCode = fc.oneof(
      // wrong length (< 6 or > 6)
      fc.stringMatching(/^[A-Z0-9]{1,5}$/),
      fc.stringMatching(/^[A-Z0-9]{7,10}$/),
      // contains lowercase or special chars
      fc.stringMatching(/^[a-z!@#$%^&*]{6}$/)
    );

    await fc.assert(
      fc.asyncProperty(
        // Array of ≤ 100 elements with at least one invalid code
        fc.integer({ min: 1, max: 100 }).chain(size =>
          fc.integer({ min: 0, max: size - 1 }).chain(invalidPos =>
            fc.array(fc.stringMatching(/^[A-Z0-9]{6}$/), { minLength: size, maxLength: size })
              .chain(validArr =>
                invalidCode.map(bad => {
                  const arr = [...validArr];
                  arr[invalidPos] = bad;
                  return arr;
                })
              )
          )
        ),
        async (aprobados) => {
          // Collect the invalid strings for later assertion
          const invalidStrings = aprobados.filter(s => !/^[A-Z0-9]{6}$/.test(s));

          const res = await request(app)
            .post('/habilitados')
            .send({ aprobados });

          if (res.status !== 400) return false;
          if (res.body.error !== 'uno o más códigos tienen formato inválido') return false;

          // Response body must NOT contain any of the invalid input values
          const bodyStr = JSON.stringify(res.body);
          for (const invalid of invalidStrings) {
            if (bodyStr.includes(invalid)) return false;
          }
          return true;
        }
      ),
      { numRuns: 100 }
    );
  }, 60000);

});

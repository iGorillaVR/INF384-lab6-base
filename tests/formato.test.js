'use strict';

const {
  formatearNombre,
  formatearCreditos,
  formatearCiclo,
  formatearTipo,
  resumenCurso,
  totalCreditos,
  agruparPorCiclo,
  ordenarPorCreditos,
  listaRequisitos,
} = require('../src/util/formato');

describe('formato – utilidades de presentación', () => {
  describe('formatearNombre', () => {
    test('capitaliza cada palabra', () => {
      expect(formatearNombre('programación orientada a objetos')).toBe('Programación Orientada A Objetos');
    });
    test('maneja mayúsculas de entrada', () => {
      expect(formatearNombre('CÁLCULO')).toBe('Cálculo');
    });
  });

  describe('formatearCreditos', () => {
    test('formatea un número entero con un decimal', () => {
      expect(formatearCreditos(4)).toBe('4.0 créditos');
    });
    test('formatea un número decimal', () => {
      expect(formatearCreditos(3.5)).toBe('3.5 créditos');
    });
  });

  describe('formatearCiclo', () => {
    test('devuelve "Ciclo N" para un número', () => {
      expect(formatearCiclo(5)).toBe('Ciclo 5');
    });
    test('devuelve "Electivo" para null', () => {
      expect(formatearCiclo(null)).toBe('Electivo');
    });
    test('devuelve "Electivo" para undefined', () => {
      expect(formatearCiclo(undefined)).toBe('Electivo');
    });
  });

  describe('formatearTipo', () => {
    test('devuelve "Obligatorio" para tipo obligatorio', () => {
      expect(formatearTipo('obligatorio')).toBe('Obligatorio');
    });
    test('devuelve "Electivo" para cualquier otro tipo', () => {
      expect(formatearTipo('electivo')).toBe('Electivo');
    });
  });

  describe('resumenCurso', () => {
    test('genera un resumen legible del curso', () => {
      const curso = { id: '1INF25', name: 'Programación 1', credits: 4 };
      expect(resumenCurso(curso)).toBe('1INF25 · Programación 1 · 4.0 créditos');
    });
  });

  describe('totalCreditos', () => {
    test('suma los créditos de una lista', () => {
      const cursos = [{ credits: 4 }, { credits: 3 }, { credits: 2 }];
      expect(totalCreditos(cursos)).toBe(9);
    });
    test('devuelve 0 para lista vacía', () => {
      expect(totalCreditos([])).toBe(0);
    });
  });

  describe('agruparPorCiclo', () => {
    test('agrupa cursos por ciclo formateado', () => {
      const cursos = [
        { id: 'A', cycle: 5, credits: 4 },
        { id: 'B', cycle: 5, credits: 3 },
        { id: 'C', cycle: null, credits: 2 },
      ];
      const grupos = agruparPorCiclo(cursos);
      expect(grupos['Ciclo 5']).toHaveLength(2);
      expect(grupos['Electivo']).toHaveLength(1);
    });
  });

  describe('ordenarPorCreditos', () => {
    test('ordena de mayor a menor créditos', () => {
      const cursos = [
        { id: 'A', credits: 2 },
        { id: 'B', credits: 4 },
        { id: 'C', credits: 3 },
      ];
      const ordenados = ordenarPorCreditos(cursos);
      expect(ordenados[0].credits).toBe(4);
      expect(ordenados[2].credits).toBe(2);
    });
  });

  describe('listaRequisitos', () => {
    test('devuelve "Sin requisitos" para arreglo vacío', () => {
      expect(listaRequisitos([])).toBe('Sin requisitos');
    });
    test('une los códigos en orden', () => {
      expect(listaRequisitos(['1INF30', '1INF25'])).toBe('1INF25, 1INF30');
    });
  });
});

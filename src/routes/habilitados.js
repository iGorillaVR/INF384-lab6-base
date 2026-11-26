'use strict';

const express = require('express');
const repositorio = require('../data/repositorio');

const SIZE_LIMIT = 100;

function calcularHabilitados(aprobados, catalogo) {
  const aprobadosSet = new Set(aprobados);

  return catalogo.filter(curso =>
    !aprobadosSet.has(curso.id) &&
    curso.prerequisites.every(req =>
      aprobadosSet.has(req)
    )
  );
}

const router = express.Router();

const CODIGO_RE = /^[A-Z0-9]{6}$/;

router.post('/', (req, res) => {
  const { aprobados } = req.body;

  // 1. Campo ausente
  if (aprobados === undefined) {
    return res.status(400).json({ error: 'el campo aprobados es obligatorio' });
  }

  // 2. No es array
  if (!Array.isArray(aprobados)) {
    return res.status(400).json({ error: 'aprobados debe ser un arreglo' });
  }

  // 3. Algún elemento no es string
  if (aprobados.some(el => typeof el !== 'string')) {
    return res.status(400).json({ error: 'aprobados debe ser un arreglo de strings' });
  }

  // 4. Límite de tamaño (antes de validar formatos individuales)
  if (aprobados.length > SIZE_LIMIT) {
    return res.status(400).json({ error: 'aprobados supera el límite máximo de elementos' });
  }

  // 5. Formato de cada código
  if (aprobados.some(codigo => !CODIGO_RE.test(codigo))) {
    return res.status(400).json({ error: 'uno o más códigos tienen formato inválido' });
  }

  try {
    const catalogo = repositorio.listar();
    const habilitados = calcularHabilitados(aprobados, catalogo);
    return res.status(200).json({ habilitados });
  } catch (_err) {
    return res.status(500).json({ error: 'error interno del servidor' });
  }
});

module.exports = router;
module.exports.calcularHabilitados = calcularHabilitados;
module.exports.SIZE_LIMIT = SIZE_LIMIT;

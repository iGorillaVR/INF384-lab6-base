const path = require('path');
const express = require('express');
const repositorio = require('./data/repositorio');

const app = express();

app.use(express.json());
app.use(express.static(path.join(__dirname, '..', 'public')));

app.get('/health', (req, res) => {
  res.json({ status: 'ok', cursos: repositorio.listar().length });
});

// Aquí se montará el router de cursos: app.use('/cursos', require('./routes/cursos'));
app.use('/habilitados', require('./routes/habilitados'));

module.exports = app;

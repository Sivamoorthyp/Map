const express = require('express');
const { query, queryOne, run } = require('../db');

const router = express.Router();

// GET /api/v1/diseases/
router.get('/', (req, res) => {
  res.json(query('SELECT * FROM diseases'));
});

// POST /api/v1/diseases/
router.post('/', (req, res) => {
  const { name, category, symptoms, warning_threshold, recommended_medicines, containment_guidelines } = req.body;

  if (queryOne('SELECT id FROM diseases WHERE name = ?', [name])) {
    return res.status(400).json({ detail: 'Disease already exists in database' });
  }

  const result = run(
    'INSERT INTO diseases (name, category, symptoms, warning_threshold, recommended_medicines, containment_guidelines) VALUES (?,?,?,?,?,?)',
    [name, category, symptoms, warning_threshold || 10, recommended_medicines, containment_guidelines]
  );

  return res.json(queryOne('SELECT * FROM diseases WHERE id = ?', [result.lastInsertRowid]));
});

// GET /api/v1/diseases/:id
router.get('/:id', (req, res) => {
  const disease = queryOne('SELECT * FROM diseases WHERE id = ?', [req.params.id]);
  if (!disease) return res.status(404).json({ detail: 'Disease not found' });
  res.json(disease);
});

module.exports = router;

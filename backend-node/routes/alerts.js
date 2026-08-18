const express = require('express');
const { query, queryOne, run } = require('../db');

const router = express.Router();

// GET /api/v1/alerts/
router.get('/', (req, res) => {
  const { district, level, active_only = 'true' } = req.query;

  let sql = 'SELECT a.*, d.name as disease_name FROM alerts a JOIN diseases d ON a.disease_id = d.id WHERE 1=1';
  const params = [];

  if (district) { sql += ' AND a.district = ?'; params.push(district); }
  if (level) { sql += ' AND a.level = ?'; params.push(level); }
  if (active_only === 'true') { sql += ' AND a.is_active = 1'; }

  sql += ' ORDER BY a.created_at DESC';
  res.json(query(sql, params));
});

// PUT /api/v1/alerts/:id/resolve
router.put('/:id/resolve', (req, res) => {
  const alert = queryOne('SELECT id FROM alerts WHERE id = ?', [req.params.id]);
  if (!alert) return res.status(404).json({ detail: 'Alert not found' });

  run('UPDATE alerts SET is_active = 0 WHERE id = ?', [req.params.id]);
  return res.json({ message: 'Alert resolved successfully', id: parseInt(req.params.id) });
});

module.exports = router;

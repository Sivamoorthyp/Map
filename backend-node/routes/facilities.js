const express = require('express');
const { query, queryOne, run } = require('../db');

const router = express.Router();

function haversineKm(lat1, lon1, lat2, lon2) {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
    Math.cos((lat2 * Math.PI) / 180) *
    Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

// GET /api/v1/facilities/
router.get('/', (req, res) => {
  const { district, block, type } = req.query;

  let sql = 'SELECT * FROM facilities WHERE 1=1';
  const params = [];

  if (district) { sql += ' AND district = ?'; params.push(district); }
  if (block) { sql += ' AND block = ?'; params.push(block); }
  if (type) { sql += ' AND type = ?'; params.push(type); }

  res.json(query(sql, params));
});

// GET /api/v1/facilities/nearby
router.get('/nearby', (req, res) => {
  const { lat, lng, limit = 5 } = req.query;

  const facilities = query('SELECT * FROM facilities');
  const withDist = facilities.map(f => ({
    ...f,
    _dist: haversineKm(parseFloat(lat), parseFloat(lng), f.latitude, f.longitude)
  }));
  withDist.sort((a, b) => a._dist - b._dist);
  res.json(withDist.slice(0, parseInt(limit)).map(({ _dist, ...rest }) => rest));
});

// POST /api/v1/facilities/
router.post('/', (req, res) => {
  const { name, type, district, block, latitude, longitude, bed_count, doctor_count } = req.body;

  const result = run(
    'INSERT INTO facilities (name, type, district, block, latitude, longitude, bed_count, doctor_count) VALUES (?,?,?,?,?,?,?,?)',
    [name, type, district, block, latitude, longitude, bed_count || 10, doctor_count || 2]
  );

  res.json(queryOne('SELECT * FROM facilities WHERE id = ?', [result.lastInsertRowid]));
});

module.exports = router;

const express = require('express');
const { query, queryOne, run } = require('../db');
const { broadcastJson } = require('../websocket');

const router = express.Router();

function evaluateAlerts(diseaseId, district, block) {
  const disease = queryOne('SELECT * FROM diseases WHERE id = ?', [diseaseId]);
  if (!disease) return;

  const sevenDaysAgo = new Date();
  sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
  const sevenDaysStr = sevenDaysAgo.toISOString().split('T')[0];

  const recentCount = queryOne(
    "SELECT COUNT(*) as c FROM case_reports WHERE disease_id = ? AND district = ? AND block = ? AND report_date >= ? AND status IN ('Confirmed', 'Suspected')",
    [diseaseId, district, block, sevenDaysStr]
  );

  const threshold = disease.warning_threshold;
  let level = null;

  if (recentCount.c >= threshold) level = 'Red';
  else if (recentCount.c >= Math.floor(threshold * 0.6)) level = 'Orange';
  else if (recentCount.c >= Math.floor(threshold * 0.3)) level = 'Yellow';

  if (!level) return;

  const msg = `${level} Alert: Abnormal increase of ${disease.name} cases (${recentCount.c} active cases in last 7 days) in ${block} block, ${district} district.`;

  const twoDaysAgo = new Date();
  twoDaysAgo.setDate(twoDaysAgo.getDate() - 2);
  const twoDaysStr = twoDaysAgo.toISOString();

  const existing = queryOne(
    'SELECT id FROM alerts WHERE disease_id = ? AND district = ? AND block = ? AND level = ? AND created_at >= ?',
    [diseaseId, district, block, level, twoDaysStr]
  );

  if (!existing) {
    const result = run(
      'INSERT INTO alerts (disease_id, district, block, level, message, is_active) VALUES (?,?,?,?,?,1)',
      [diseaseId, district, block, level, msg]
    );

    broadcastJson({
      type: 'NEW_ALERT',
      data: {
        id: result.lastInsertRowid,
        disease_name: disease.name,
        district, block, level, message: msg,
        created_at: new Date().toISOString()
      }
    });
  }
}

// GET /api/v1/cases/
router.get('/', (req, res) => {
  const { district, block, village, disease_id, severity, status, gender, age_min, age_max, date_start, date_end } = req.query;

  let sql = `SELECT cr.*, d.name as disease_name, d.id as d_id FROM case_reports cr JOIN diseases d ON cr.disease_id = d.id WHERE 1=1`;
  const params = [];

  if (district) { sql += ' AND cr.district = ?'; params.push(district); }
  if (block) { sql += ' AND cr.block = ?'; params.push(block); }
  if (village) { sql += ' AND cr.village = ?'; params.push(village); }
  if (disease_id) { sql += ' AND cr.disease_id = ?'; params.push(disease_id); }
  if (severity) { sql += ' AND cr.severity = ?'; params.push(severity); }
  if (status) { sql += ' AND cr.status = ?'; params.push(status); }
  if (gender) { sql += ' AND cr.gender = ?'; params.push(gender); }
  if (age_min) { sql += ' AND cr.age >= ?'; params.push(age_min); }
  if (age_max) { sql += ' AND cr.age <= ?'; params.push(age_max); }
  if (date_start) { sql += ' AND cr.report_date >= ?'; params.push(date_start); }
  if (date_end) { sql += ' AND cr.report_date <= ?'; params.push(date_end); }

  const cases = query(sql, params);
  const result = cases.map(c => ({ ...c, disease: { id: c.disease_id, name: c.disease_name } }));
  res.json(result);
});

// POST /api/v1/cases/
router.post('/', (req, res) => {
  const { disease_id, patient_id, symptoms, severity, age, gender, village,
    gram_panchayat, block, district, latitude, longitude, status, clinical_status,
    is_vaccinated, travel_history, asha_name, doctor_name, hospital_name } = req.body;

  const disease = queryOne('SELECT * FROM diseases WHERE id = ?', [disease_id]);
  if (!disease) return res.status(404).json({ detail: 'Disease type not found in database' });

  const today = new Date().toISOString().split('T')[0];

  const result = run(
    `INSERT INTO case_reports (
      patient_id, disease_id, symptoms, severity, age, gender, village, gram_panchayat,
      block, district, latitude, longitude, report_date, status, clinical_status,
      is_vaccinated, travel_history, asha_name, doctor_name, hospital_name
    ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    [patient_id, disease_id, symptoms, severity, age, gender, village, gram_panchayat || 'GP-01',
      block, district, latitude, longitude, today, status, clinical_status,
      is_vaccinated ? 1 : 0, travel_history, asha_name, doctor_name, hospital_name]
  );

  const newCase = queryOne('SELECT * FROM case_reports WHERE id = ?', [result.lastInsertRowid]);
  const parsedCase = { ...newCase, disease: { id: disease.id, name: disease.name } };

  broadcastJson({ type: 'NEW_CASE', data: { ...parsedCase, disease_name: disease.name } });
  setImmediate(() => evaluateAlerts(disease_id, district, block));

  return res.json(parsedCase);
});

// GET /api/v1/cases/clusters
router.get('/clusters', (req, res) => {
  const { disease_id, eps_km = 5.0, min_samples = 3 } = req.query;

  let sql = "SELECT cr.*, d.name as disease_name FROM case_reports cr JOIN diseases d ON cr.disease_id = d.id WHERE cr.status IN ('Confirmed', 'Suspected')";
  const params = [];
  if (disease_id) { sql += ' AND cr.disease_id = ?'; params.push(disease_id); }

  const cases = query(sql, params);
  if (cases.length < parseInt(min_samples)) return res.json([]);

  const eps = parseFloat(eps_km) / 111.32;
  const clusters = [];
  const visited = new Set();

  cases.forEach((c, i) => {
    if (visited.has(i)) return;
    visited.add(i);

    const neighbors = cases.filter((nc, ni) => {
      if (ni === i) return false;
      const dist = Math.sqrt(Math.pow(c.latitude - nc.latitude, 2) + Math.pow(c.longitude - nc.longitude, 2));
      return dist <= eps;
    });

    if (neighbors.length + 1 >= parseInt(min_samples)) {
      const clusterCases = [c, ...neighbors];
      neighbors.forEach((_, ni) => visited.add(ni));

      const centerLat = clusterCases.reduce((s, cc) => s + cc.latitude, 0) / clusterCases.length;
      const centerLng = clusterCases.reduce((s, cc) => s + cc.longitude, 0) / clusterCases.length;

      const diseaseCounts = {};
      clusterCases.forEach(cc => {
        diseaseCounts[cc.disease_name] = (diseaseCounts[cc.disease_name] || 0) + 1;
      });
      const primaryDisease = Object.entries(diseaseCounts).sort((a, b) => b[1] - a[1])[0]?.[0] || 'Unknown';

      clusters.push({
        cluster_id: clusters.length,
        center_lat: centerLat, center_lng: centerLng,
        radius_km: parseFloat(eps_km), case_count: clusterCases.length,
        primary_disease: primaryDisease,
        risk_score: Math.min(100, Math.round((clusterCases.length / 20) * 100))
      });
    }
  });

  res.json(clusters);
});

// GET /api/v1/cases/forecast/:district
router.get('/forecast/:district', (req, res) => {
  const district = req.params.district;

  const activeCases = queryOne("SELECT COUNT(*) as c FROM case_reports WHERE district = ? AND status IN ('Confirmed', 'Suspected')", [district]);
  const weekAgo = new Date();
  weekAgo.setDate(weekAgo.getDate() - 7);
  const weekStr = weekAgo.toISOString().split('T')[0];
  const weeklyCases = queryOne('SELECT COUNT(*) as c FROM case_reports WHERE district = ? AND report_date >= ?', [district, weekStr]);

  const active = activeCases ? activeCases.c : 0;
  const weekly = weeklyCases ? weeklyCases.c : 0;
  const predicted = Math.round(weekly * 1.2);
  const riskScore = Math.min(100, Math.round((active / 50) * 100));
  const trend = weekly > 5 ? 'increasing' : weekly > 2 ? 'stable' : 'decreasing';

  const directives = active === 0 ? [
    'Standard surveillance active. No high-risk outbreak triggers detected.',
    'Monitor local ASHA health logs for abnormal spike indicators.'
  ] : [
    `Enforce active surveillance within a 2km radius of reported cases in ${district}.`,
    'Deploy ASHA workers for daily door-to-door temperature and symptom audits.',
    'Ensure local PHCs have adequate stocks of standard treatment protocols.'
  ];

  res.json({
    district, current_active_cases: active, predicted_cases_next_week: predicted,
    growth_rate_trend: trend,
    confidence_level: active > 10 ? 'High' : active > 3 ? 'Medium' : 'Low',
    risk_score: riskScore, suggested_containment_zones: directives
  });
});

// GET /api/v1/cases/:id
router.get('/:id', (req, res) => {
  const c = queryOne('SELECT cr.*, d.name as disease_name FROM case_reports cr JOIN diseases d ON cr.disease_id = d.id WHERE cr.id = ?', [req.params.id]);
  if (!c) return res.status(404).json({ detail: 'Case report not found' });
  res.json({ ...c, disease: { id: c.disease_id, name: c.disease_name } });
});

module.exports = router;

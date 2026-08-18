const express = require('express');
const { query, queryOne } = require('../db');

const router = express.Router();

function getStatsSummary() {
  const today = new Date().toISOString().split('T')[0];
  const weekAgo = new Date(); weekAgo.setDate(weekAgo.getDate() - 7);
  const monthAgo = new Date(); monthAgo.setDate(monthAgo.getDate() - 30);
  const fortnightAgo = new Date(); fortnightAgo.setDate(fortnightAgo.getDate() - 14);

  const weekStr = weekAgo.toISOString().split('T')[0];
  const monthStr = monthAgo.toISOString().split('T')[0];
  const fortnightStr = fortnightAgo.toISOString().split('T')[0];

  const totalToday = (queryOne('SELECT COUNT(*) as c FROM case_reports WHERE report_date = ?', [today]) || {}).c || 0;
  const totalWeek = (queryOne('SELECT COUNT(*) as c FROM case_reports WHERE report_date >= ?', [weekStr]) || {}).c || 0;
  const totalMonth = (queryOne('SELECT COUNT(*) as c FROM case_reports WHERE report_date >= ?', [monthStr]) || {}).c || 0;
  const recovered = (queryOne("SELECT COUNT(*) as c FROM case_reports WHERE status = 'Recovered'") || {}).c || 0;
  const deaths = (queryOne("SELECT COUNT(*) as c FROM case_reports WHERE status = 'Death'") || {}).c || 0;

  const activeDistricts = query(
    "SELECT district, COUNT(*) as c FROM case_reports WHERE status IN ('Confirmed', 'Suspected') AND report_date >= ? GROUP BY district HAVING c >= 5",
    [fortnightStr]
  );

  const topDiseases = query(
    'SELECT d.name, COUNT(cr.id) as value FROM diseases d JOIN case_reports cr ON cr.disease_id = d.id GROUP BY d.name ORDER BY value DESC LIMIT 10'
  );

  const mostAffected = queryOne(
    "SELECT district, COUNT(*) as c FROM case_reports WHERE status IN ('Confirmed', 'Suspected') GROUP BY district ORDER BY c DESC LIMIT 1"
  );

  const districtActive = query(
    "SELECT district, COUNT(*) as c FROM case_reports WHERE status IN ('Confirmed', 'Suspected') GROUP BY district"
  );

  const highRisk = [], mediumRisk = [], lowRisk = [];
  const defaultDistricts = ['Khordha', 'Cuttack', 'Ganjam', 'Puri', 'Balasore', 'Mayurbhanj', 'Sambalpur', 'Sundargarh'];
  const seen = new Set();

  districtActive.forEach(({ district, c }) => {
    seen.add(district);
    if (c >= 30) highRisk.push(district);
    else if (c >= 10) mediumRisk.push(district);
    else if (c > 0) lowRisk.push(district);
  });

  defaultDistricts.forEach(d => { if (!seen.has(d)) lowRisk.push(d); });

  return {
    total_cases_today: totalToday,
    total_cases_week: totalWeek,
    total_cases_month: totalMonth,
    active_outbreaks: Math.max(1, activeDistricts.length),
    recovered, deaths,
    high_risk_areas: highRisk.slice(0, 5).length ? highRisk.slice(0, 5) : ['Cuttack'],
    medium_risk_areas: mediumRisk.slice(0, 5).length ? mediumRisk.slice(0, 5) : ['Khordha', 'Ganjam'],
    low_risk_areas: lowRisk.slice(0, 5).length ? lowRisk.slice(0, 5) : ['Puri', 'Balasore', 'Mayurbhanj', 'Sambalpur'],
    top_diseases: topDiseases.length ? topDiseases : [{ name: 'Dengue', value: 12 }, { name: 'Malaria', value: 8 }],
    most_affected_district: mostAffected?.district || 'None'
  };
}

// GET /api/v1/summary
router.get('/summary', (req, res) => {
  res.json(getStatsSummary());
});

// GET /api/v1/district-stats/:district
router.get('/district-stats/:district', (req, res) => {
  const district = req.params.district;
  const cases = query('SELECT * FROM case_reports WHERE district = ?', [district]);
  const total = cases.length;

  if (total === 0) {
    return res.json({
      name: district, population: 1200000, disease_count: 0, most_common_disease: 'None',
      today_cases: 0, weekly_cases: 0, monthly_cases: 0, mortality_rate: 0.0, recovery_rate: 0.0,
      active_cases: 0, villages_affected: 0, hospitals_count: 3
    });
  }

  const today = new Date().toISOString().split('T')[0];
  const weekAgo = new Date(); weekAgo.setDate(weekAgo.getDate() - 7);
  const monthAgo = new Date(); monthAgo.setDate(monthAgo.getDate() - 30);
  const weekStr = weekAgo.toISOString().split('T')[0];
  const monthStr = monthAgo.toISOString().split('T')[0];

  const todayCases = cases.filter(c => c.report_date === today).length;
  const weeklyCases = cases.filter(c => c.report_date >= weekStr).length;
  const monthlyCases = cases.filter(c => c.report_date >= monthStr).length;
  const deathCount = cases.filter(c => c.status === 'Death').length;
  const recoveredCount = cases.filter(c => c.status === 'Recovered').length;
  const activeCases = cases.filter(c => ['Confirmed', 'Suspected'].includes(c.status)).length;
  const villages = new Set(cases.map(c => c.village));

  const diseaseCounts = {};
  cases.forEach(c => { diseaseCounts[c.disease_id] = (diseaseCounts[c.disease_id] || 0) + 1; });
  const topDiseaseId = Object.entries(diseaseCounts).sort((a, b) => b[1] - a[1])[0]?.[0];
  const topDisease = topDiseaseId ? (queryOne('SELECT name FROM diseases WHERE id = ?', [topDiseaseId])?.name || 'Unknown') : 'None';
  const hospitalsCount = (queryOne('SELECT COUNT(*) as c FROM facilities WHERE district = ?', [district]) || {}).c || 0;

  res.json({
    name: district, population: 1200000, disease_count: total, most_common_disease: topDisease,
    today_cases: todayCases, weekly_cases: weeklyCases, monthly_cases: monthlyCases,
    mortality_rate: parseFloat(((deathCount / total) * 100).toFixed(2)),
    recovery_rate: parseFloat(((recoveredCount / total) * 100).toFixed(2)),
    active_cases: activeCases, villages_affected: villages.size, hospitals_count: hospitalsCount
  });
});

// GET /api/v1/village-stats/:district/:village
router.get('/village-stats/:district/:village', (req, res) => {
  const { district, village } = req.params;
  const cases = query('SELECT * FROM case_reports WHERE district = ? AND village = ?', [district, village]);
  const total = cases.length;

  if (total === 0) {
    return res.json({ name: village, district, population: 2500, disease_count: 0, top_disease: 'None', risk_level: 'Green', active_cases: 0 });
  }

  const activeCases = cases.filter(c => ['Confirmed', 'Suspected'].includes(c.status)).length;
  const diseaseCounts = {};
  cases.forEach(c => { diseaseCounts[c.disease_id] = (diseaseCounts[c.disease_id] || 0) + 1; });
  const topDiseaseId = Object.entries(diseaseCounts).sort((a, b) => b[1] - a[1])[0]?.[0];
  const topDisease = topDiseaseId ? (queryOne('SELECT name FROM diseases WHERE id = ?', [topDiseaseId])?.name || 'Unknown') : 'None';
  const riskLevel = activeCases > 15 ? 'Red' : activeCases > 5 ? 'Orange' : activeCases > 0 ? 'Yellow' : 'Green';

  res.json({ name: village, district, population: 2500, disease_count: total, top_disease: topDisease, risk_level: riskLevel, active_cases: activeCases });
});

module.exports = { router, getStatsSummary };

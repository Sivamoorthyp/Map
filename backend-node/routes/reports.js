const express = require('express');
const { query, queryOne } = require('../db');
const { getStatsSummary } = require('./analytics');

const router = express.Router();

// POST /api/v1/reports/export/csv
router.post('/export/csv', (req, res) => {
  const { district, disease_id, local_cases = [] } = req.body;

  let sql = `SELECT cr.id, cr.patient_id, d.name as disease, cr.severity, cr.age, cr.gender,
    cr.village, cr.block, cr.district, cr.latitude, cr.longitude, cr.status,
    cr.clinical_status, cr.report_date, cr.hospital_name
    FROM case_reports cr JOIN diseases d ON cr.disease_id = d.id WHERE 1=1`;
  const params = [];
  if (district) { sql += ' AND cr.district = ?'; params.push(district); }
  if (disease_id) { sql += ' AND cr.disease_id = ?'; params.push(disease_id); }

  const cases = query(sql, params);
  const filteredLocal = district
    ? local_cases.filter(c => c.place?.toLowerCase() === district.toLowerCase())
    : local_cases;

  const headers = ['Report ID', 'Patient ID', 'Disease', 'Severity', 'Age', 'Gender',
    'Village', 'Block', 'District', 'Latitude', 'Longitude', 'Status',
    'Clinical Status', 'Date Reported', 'Hospital'];

  const rows = [headers];
  cases.forEach(c => {
    rows.push([c.id, c.patient_id, c.disease, c.severity, c.age, c.gender,
      c.village, c.block, c.district, c.latitude, c.longitude, c.status,
      c.clinical_status, c.report_date, c.hospital_name || '']);
  });
  filteredLocal.forEach((c, idx) => {
    rows.push([`LOCAL-${idx}`, c.patient_id || `P-LOCAL-${idx}`, c.disease || 'Unknown',
      c.severity || 'Medium', 0, 'Unknown', '', '', c.place || 'Unknown',
      0, 0, 'Active', 'Stable', c.registeredAt || new Date().toISOString(), '']);
  });

  const csv = rows.map(row => row.map(v => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\r\n');
  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', 'attachment; filename=odisha_disease_surveillance_report.csv');
  res.send(csv);
});

// POST /api/v1/reports/export/excel
router.post('/export/excel', (req, res) => {
  const XLSX = require('xlsx');
  const { district, disease_id, local_cases = [] } = req.body;

  let sql = `SELECT cr.id as "Report ID", cr.patient_id as "Patient ID", d.name as "Disease",
    cr.severity as "Severity", cr.age as "Age", cr.gender as "Gender",
    cr.village as "Village", cr.block as "Block", cr.district as "District",
    cr.latitude as "Latitude", cr.longitude as "Longitude", cr.status as "Status",
    cr.clinical_status as "Clinical Status", cr.report_date as "Date Reported",
    cr.hospital_name as "Hospital"
    FROM case_reports cr JOIN diseases d ON cr.disease_id = d.id WHERE 1=1`;
  const params = [];
  if (district) { sql += ' AND cr.district = ?'; params.push(district); }
  if (disease_id) { sql += ' AND cr.disease_id = ?'; params.push(disease_id); }

  const cases = query(sql, params);
  const filteredLocal = district
    ? local_cases.filter(c => c.place?.toLowerCase() === district.toLowerCase())
    : local_cases;

  const localRows = filteredLocal.map((c, idx) => ({
    'Report ID': `LOCAL-${idx}`, 'Patient ID': c.patient_id || `P-LOCAL-${idx}`,
    'Disease': c.disease || 'Unknown', 'Severity': c.severity || 'Medium',
    'Age': 0, 'Gender': 'Unknown', 'Village': '', 'Block': '', 'District': c.place || 'Unknown',
    'Latitude': 0, 'Longitude': 0, 'Status': 'Active', 'Clinical Status': 'Stable',
    'Date Reported': c.registeredAt || new Date().toISOString(), 'Hospital': ''
  }));

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet([...cases, ...localRows]);
  XLSX.utils.book_append_sheet(wb, ws, 'Surveillance Data');
  const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });

  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', 'attachment; filename=odisha_disease_surveillance_report.xlsx');
  res.send(buf);
});

// POST /api/v1/reports/export/pdf
router.post('/export/pdf', (req, res) => {
  const PDFDocument = require('pdfkit');
  const { district, local_cases = [] } = req.body;

  const stats = getStatsSummary();
  const filteredLocal = district
    ? local_cases.filter(c => c.place?.toLowerCase() === district.toLowerCase())
    : local_cases;

  const localTotal = filteredLocal.reduce((s, c) => s + (c.count || 1), 0);
  if (localTotal > 0) {
    stats.total_cases_today += localTotal;
    stats.total_cases_week += localTotal;
  }

  const doc = new PDFDocument({ margin: 36 });
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', 'attachment; filename=odisha_disease_surveillance_report.pdf');
  doc.pipe(res);

  doc.fontSize(18).font('Helvetica-Bold').fillColor('#0b2545')
    .text('GOVERNMENT OF ODISHA', { align: 'center' });
  doc.fontSize(14).text('DEPARTMENT OF HEALTH & FAMILY WELFARE', { align: 'center' });
  doc.fontSize(12).text('INTELLIGENT DISEASE SURVEILLANCE & OUTBREAK REPORT', { align: 'center' });
  doc.fontSize(10).font('Helvetica').fillColor('#555555')
    .text(`Report Generated: ${new Date().toLocaleString('en-IN', { dateStyle: 'long', timeStyle: 'short' })}`, { align: 'center' });

  doc.moveDown(1);
  doc.fontSize(13).font('Helvetica-Bold').fillColor('#f26419').text('1. State-wide Surveillance Summary (Today)');
  doc.moveDown(0.3);
  doc.fontSize(10).font('Helvetica').fillColor('#333333');
  [`Total Cases Today: ${stats.total_cases_today}    |    Recovered Cases: ${stats.recovered}`,
    `Weekly Case Trend: ${stats.total_cases_week}    |    Mortalities (Deaths): ${stats.deaths}`,
    `Active Outbreak Clusters: ${stats.active_outbreaks}    |    Most Affected Region: ${stats.most_affected_district}`
  ].forEach(l => doc.text(l));

  doc.moveDown(1);
  doc.fontSize(13).font('Helvetica-Bold').fillColor('#f26419').text('2. Threat Analysis & Alert Status');
  doc.moveDown(0.3);
  doc.fontSize(10).font('Helvetica').fillColor('#333333');
  doc.text(`High-Risk Containment Zones: ${stats.high_risk_areas.join(', ')}`);
  doc.text(`Medium-Alert Districts: ${stats.medium_risk_areas.join(', ')}`);
  doc.text(`Low-Risk Operations: ${stats.low_risk_areas.join(', ')}`);

  doc.moveDown(1);
  doc.fontSize(13).font('Helvetica-Bold').fillColor('#f26419').text('3. Top 5 Vector-Borne & Infectious Pathogens Reported');
  doc.moveDown(0.3);
  doc.fontSize(10).font('Helvetica').fillColor('#333333');
  stats.top_diseases.slice(0, 5).forEach((d, i) => {
    doc.text(`${i + 1}. ${d.name} — ${d.value} cases`);
  });

  doc.moveDown(2);
  doc.fontSize(9).font('Helvetica').fillColor('#777777').text(
    'This document is a certified report from the Integrated Disease Surveillance Portal.',
    { align: 'center' }
  );

  doc.end();
});

module.exports = router;

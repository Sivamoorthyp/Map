const express = require('express');
const { query, queryOne } = require('../db');

const router = express.Router();

router.post('/chatbot', (req, res) => {
  const { message, district } = req.body;
  const q = (message || '').toLowerCase();

  const totalCases = (queryOne("SELECT COUNT(*) as c FROM case_reports WHERE status IN ('Confirmed', 'Suspected')") || {}).c || 0;
  const topDisease = query('SELECT d.name, COUNT(cr.id) as c FROM diseases d JOIN case_reports cr ON cr.disease_id = d.id GROUP BY d.name ORDER BY c DESC LIMIT 1')[0];

  let reply = '';

  if (q.includes('dengue')) {
    reply = `Dengue Surveillance Update: ${totalCases} active cases are being monitored. Key prevention: eliminate standing water, use insecticide-treated mosquito nets, and report fever lasting 3+ days to your ASHA worker. Paracetamol and ORS are the recommended first-line treatment.`;
  } else if (q.includes('malaria')) {
    reply = `Malaria Control Directive: ACT (Artesunate-Sulfadoxine-Pyrimethamine) therapy is recommended for confirmed cases. ASHA workers are conducting Indoor Residual Spraying in high-risk blocks. Report any cyclic fever with chills to your nearest PHC.`;
  } else if (q.includes('cholera') || q.includes('diarrhea') || q.includes('water')) {
    reply = `Waterborne Disease Alert: Ensure all drinking water is chlorinated. ORS distribution is active in affected blocks. Avoid open defecation and use only boiled or treated water. Report any rice-water diarrhea immediately.`;
  } else if (q.includes('hospital') || q.includes('bed') || q.includes('facility')) {
    const facilities = query('SELECT name, type, district, bed_count, doctor_count FROM facilities LIMIT 3');
    const facList = facilities.map(f => `${f.name} (${f.district}): ${f.bed_count} beds, ${f.doctor_count} doctors`).join('; ');
    reply = `Nearest Government Facilities: ${facList}. For emergency, call 104 (State Health Helpline) or visit your nearest PHC.`;
  } else if (q.includes('outbreak') || q.includes('alert') || q.includes('containment')) {
    const alerts = query("SELECT district, level, message FROM alerts WHERE is_active = 1 ORDER BY created_at DESC LIMIT 2");
    if (alerts.length > 0) {
      reply = `Active Containment Alerts: ${alerts.map(a => `[${a.level}] ${a.district}: ${a.message}`).join(' | ')}.`;
    } else {
      reply = `No active outbreak alerts at this time. Routine surveillance is active across all districts.`;
    }
  } else if (q.includes('cases') || q.includes('statistics') || q.includes('data')) {
    const districtFilter = district ? ` AND district = '${district.replace(/'/g, "''")}'` : '';
    const count = (queryOne(`SELECT COUNT(*) as c FROM case_reports WHERE status IN ('Confirmed', 'Suspected')${districtFilter}`) || {}).c || 0;
    reply = `Current Surveillance Data: ${count} active confirmed/suspected cases${district ? ` in ${district}` : ' across Odisha'}. ${topDisease ? `Most reported pathogen: ${topDisease.name} (${topDisease.c} cases).` : ''}`;
  } else if (q.includes('asha') || q.includes('worker') || q.includes('health worker')) {
    reply = `ASHA Worker Guidance: All ASHA workers should report new cases through the Case Report Form. Use Employee ID for secure login. Field visits should include temperature checks, symptom screening, and ORS distribution.`;
  } else if (q.includes('prevention') || q.includes('safety') || q.includes('protect')) {
    reply = `Disease Prevention Guidelines: 1) Boil drinking water or use chlorine tablets. 2) Sleep under insecticide-treated bed nets. 3) Wash hands with soap before meals. 4) Avoid stagnant water near residences. 5) Report any fever or unusual symptoms to your local ASHA worker immediately.`;
  } else {
    reply = `Odisha Disease Surveillance AI: ${totalCases} cases are currently being monitored state-wide. ${topDisease ? `The primary pathogen is ${topDisease.name}.` : ''} I can answer questions about: outbreak statistics, disease prevention, hospital facilities, containment directives, or ASHA worker protocols. For emergency, call the State Health Helpline at 104.`;
  }

  res.json({ reply });
});

module.exports = router;

const initSqlJs = require('sql.js');
const bcrypt = require('bcryptjs');
const fs = require('fs');
const path = require('path');

// Support optional .env config
try { require('dotenv').config(); } catch (_) {}

// Database file path - configurable via env or defaults to local file
const DB_PATH = process.env.DB_PATH || path.join(__dirname, 'odisha_surveillance.db');

let db = null;
let SQL = null;

function saveDb() {
  if (db && DB_PATH) {
    const data = db.export();
    const buffer = Buffer.from(data);
    fs.writeFileSync(DB_PATH, buffer);
  }
}

// Auto-save every 30 seconds
setInterval(saveDb, 30000);

// Graceful shutdown
process.on('exit', saveDb);
process.on('SIGINT', () => { saveDb(); process.exit(); });

async function initDb() {
  SQL = await initSqlJs();

  if (fs.existsSync(DB_PATH)) {
    const fileBuffer = fs.readFileSync(DB_PATH);
    db = new SQL.Database(fileBuffer);
  } else {
    db = new SQL.Database();
  }

  // Create tables
  db.run(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT UNIQUE,
      phone TEXT UNIQUE,
      emp_id TEXT UNIQUE,
      hashed_password TEXT NOT NULL,
      name TEXT NOT NULL,
      role TEXT NOT NULL,
      district TEXT,
      block TEXT,
      village TEXT,
      is_active INTEGER DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS diseases (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT UNIQUE NOT NULL,
      category TEXT NOT NULL,
      symptoms TEXT,
      warning_threshold INTEGER DEFAULT 10,
      recommended_medicines TEXT,
      containment_guidelines TEXT
    );

    CREATE TABLE IF NOT EXISTS case_reports (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      patient_id TEXT NOT NULL,
      disease_id INTEGER NOT NULL REFERENCES diseases(id),
      symptoms TEXT,
      severity TEXT NOT NULL,
      age INTEGER NOT NULL,
      gender TEXT NOT NULL,
      village TEXT NOT NULL,
      gram_panchayat TEXT NOT NULL,
      block TEXT NOT NULL,
      district TEXT NOT NULL,
      latitude REAL NOT NULL,
      longitude REAL NOT NULL,
      report_date TEXT DEFAULT (date('now')),
      status TEXT NOT NULL,
      clinical_status TEXT NOT NULL,
      is_vaccinated INTEGER DEFAULT 0,
      travel_history TEXT,
      photo_url TEXT,
      lab_report_url TEXT,
      reported_by_user_id INTEGER REFERENCES users(id),
      hospital_name TEXT,
      doctor_name TEXT,
      asha_name TEXT
    );

    CREATE TABLE IF NOT EXISTS alerts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      disease_id INTEGER NOT NULL REFERENCES diseases(id),
      district TEXT NOT NULL,
      block TEXT,
      level TEXT NOT NULL,
      message TEXT NOT NULL,
      created_at TEXT DEFAULT (datetime('now')),
      is_active INTEGER DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS facilities (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      type TEXT NOT NULL,
      district TEXT NOT NULL,
      block TEXT NOT NULL,
      latitude REAL NOT NULL,
      longitude REAL NOT NULL,
      bed_count INTEGER DEFAULT 10,
      doctor_count INTEGER DEFAULT 2
    );
  `);

  seedDatabase();
  saveDb();
  return db;
}

// sql.js wrapper to provide similar API to better-sqlite3
function query(sql, params = []) {
  const stmt = db.prepare(sql);
  stmt.bind(params);
  const rows = [];
  while (stmt.step()) {
    rows.push(stmt.getAsObject());
  }
  stmt.free();
  return rows;
}

function queryOne(sql, params = []) {
  const rows = query(sql, params);
  return rows.length > 0 ? rows[0] : null;
}

function run(sql, params = []) {
  db.run(sql, params);
  // Get last insert rowid
  const result = queryOne('SELECT last_insert_rowid() as id');
  return { lastInsertRowid: result ? result.id : null, changes: db.getRowsModified() };
}

function seedDatabase() {
  const diseaseCount = queryOne('SELECT COUNT(*) as c FROM diseases');
  if (!diseaseCount || diseaseCount.c === 0) {
    const diseases = [
      ['Dengue', 'Vector-borne', 'High fever, severe headache, pain behind eyes, joint/muscle pain, rash', 8, 'Paracetamol, Oral Rehydration Salts (ORS)', 'Focal insecticide fogging, elimination of standing water, distribute LLIN mosquito nets.'],
      ['Malaria', 'Vector-borne', 'Fever, chills, headache, sweats, nausea/vomiting', 10, 'Artesunate-Sulfadoxine-Pyrimethamine (ACT), Chloroquine, Primaquine', 'Indoor Residual Spraying (IRS), distribute LLIN bed nets, mass blood surveys.'],
      ['Typhoid', 'Water-borne', 'Sustained high fever, weakness, stomach pain, headache, loss of appetite', 12, 'Ceftriaxone, Azithromycin, Ciprofloxacin', 'Chlorination of drinking water, inspection of local food stalls, sanitation audits.'],
      ['Cholera', 'Water-borne', 'Profuse watery diarrhea (rice-water stools), vomiting, rapid dehydration', 5, 'Doxycycline, Azithromycin, zinc supplements, ORS', 'Establish water purification points, distribution of halogen tablets, isolation units.'],
      ['COVID-19', 'Airborne', 'Fever, cough, tiredness, loss of taste or smell, breathing difficulties', 15, 'Remdesivir, Paxlovid, Paracetamol, cough syrup', 'Mandatory mask-wearing, contact tracing, localized lockdowns, quarantine zones.'],
      ['Tuberculosis', 'Airborne', 'Cough lasting >3 weeks, chest pain, coughing blood, fatigue, night sweats', 20, 'Isoniazid, Rifampicin, Pyrazinamide, Ethambutol (DOTS therapy)', 'Sputum microscopy camps, contact testing, BCG vaccination verification.'],
      ['Japanese Encephalitis', 'Vector-borne', 'Fever, headache, neck stiffness, seizures, mental confusion', 4, 'Supportive care, fluids, anti-seizure meds', 'Vaccination campaigns, vector control around pig farms, mosquito netting.'],
      ['Diarrhea', 'Water-borne', 'Loose watery stools, abdominal cramps, dehydration', 25, 'ORS, Zinc sulphate tablets', 'Super-chlorination of local water tanks, sanitation awareness camps.']
    ];
    diseases.forEach(d => {
      run('INSERT OR IGNORE INTO diseases (name, category, symptoms, warning_threshold, recommended_medicines, containment_guidelines) VALUES (?,?,?,?,?,?)', d);
    });
  }

  const userCount = queryOne('SELECT COUNT(*) as c FROM users');
  if (!userCount || userCount.c === 0) {
    const users = [
      ['admin@odisha.gov.in', '9999999999', 'EMP-ADMIN-01', 'AdminPassword123', 'Super Admin', 'Super Admin', null, null, null],
      ['officer.state@odisha.gov.in', '9876543210', 'EMP-STATE-01', 'StateOfficer123', 'Dr. Bijay Kumar Mohapatra', 'State Health Officer', null, null, null],
      ['officer.khordha@odisha.gov.in', '9876543211', 'EMP-DIST-21', 'KhordhaOfficer123', 'Dr. Artabandhu Nayak', 'District Health Officer', 'Khordha', null, null],
      ['admin.capital@odisha.gov.in', '9876543212', 'EMP-HOSP-12', 'CapitalAdmin123', 'Capital Hospital Admin', 'Hospital Administrator', 'Khordha', 'Bhubaneswar', null],
      ['doctor.cuttack@odisha.gov.in', '9876543213', 'EMP-DOC-34', 'DoctorPass123', 'Dr. Sambit Patra', 'Doctor', 'Cuttack', 'Cuttack Sadar', null],
      ['asha.khordha@odisha.gov.in', '9876543214', 'EMP-ASHA-05', 'AshaPass123', 'Subhasini Sahoo', 'ASHA Worker', 'Khordha', 'Bhubaneswar', 'Jatani'],
      ['siva.asha@odisha.gov.in', '9876543215', 'EMP-ASHA-205', 'si@2607', 'Siva ASHA', 'ASHA Worker', 'Khordha', 'Bhubaneswar', 'Jatani'],
      ['siva.asha96@odisha.gov.in', '9345828471', 'EMP-ASHA-267', 'siva@2607', 'S ASHA', 'ASHA Worker', 'Khordha', 'Bhubaneswar', 'Jatani']
    ];
    users.forEach(u => {
      const hashed = bcrypt.hashSync(u[3], 10);
      run('INSERT OR IGNORE INTO users (email, phone, emp_id, hashed_password, name, role, district, block, village) VALUES (?,?,?,?,?,?,?,?,?)',
        [u[0], u[1], u[2], hashed, u[4], u[5], u[6], u[7], u[8]]);
    });
  }

  const facilityCount = queryOne('SELECT COUNT(*) as c FROM facilities');
  if (!facilityCount || facilityCount.c === 0) {
    const facilities = [
      ['SCB Medical College & Hospital', 'Medical College', 'Cuttack', 'Cuttack Sadar', 20.4704, 85.8906, 1200, 250],
      ['Capital Hospital Bhubaneswar', 'Hospital', 'Khordha', 'Bhubaneswar', 20.2584, 85.8193, 600, 95],
      ['Jatani PHC', 'PHC', 'Khordha', 'Bhubaneswar', 20.1601, 85.7032, 15, 3],
      ['Puri District Hospital', 'District Hospital', 'Puri', 'Puri Sadar', 19.8134, 85.8315, 250, 40],
      ['Berhampur City Hospital', 'Hospital', 'Ganjam', 'Berhampur', 19.3130, 84.7951, 180, 22],
      ['Balasore District HQ Hospital', 'District Hospital', 'Balasore', 'Balasore Sadar', 21.4922, 86.9290, 300, 55]
    ];
    facilities.forEach(f => {
      run('INSERT OR IGNORE INTO facilities (name, type, district, block, latitude, longitude, bed_count, doctor_count) VALUES (?,?,?,?,?,?,?,?)', f);
    });
  }
}

// Export db helper (initialized async)
module.exports = { initDb, query, queryOne, run, saveDb };

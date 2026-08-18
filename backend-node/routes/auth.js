const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { query, queryOne, run } = require('../db');

const router = express.Router();
const SECRET = process.env.JWT_SECRET || 'ODISHA_SURVEILLANCE_SECRET_KEY_2026_SECURE_TOKEN_JWT';
const TOKEN_EXPIRE = '7d'; // 7 days, matching Python backend

// POST /api/v1/auth/login
router.post('/login', (req, res) => {
  const { email, phone, emp_id, password, otp } = req.body;

  let user = null;
  if (email) {
    user = queryOne('SELECT * FROM users WHERE email = ?', [email]);
  } else if (phone) {
    user = queryOne('SELECT * FROM users WHERE phone = ?', [phone]);
  } else if (emp_id) {
    user = queryOne('SELECT * FROM users WHERE emp_id = ?', [emp_id]);
  }

  if (!user) {
    return res.status(401).json({ detail: 'Invalid credentials. Employee ID / Email / Phone not registered.' });
  }

  // OTP login (demo: any OTP = 123456)
  if (otp) {
    if (otp !== '123456') {
      return res.status(401).json({ detail: 'Invalid OTP code. Use 123456 for demo authentication.' });
    }
  } else {
    if (!password || !bcrypt.compareSync(password, user.hashed_password)) {
      return res.status(401).json({ detail: 'Incorrect password.' });
    }
  }

  const token = jwt.sign(
    { sub: user.email || user.phone || user.emp_id, role: user.role, name: user.name, district: user.district },
    SECRET,
    { expiresIn: TOKEN_EXPIRE }
  );

  return res.json({
    access_token: token,
    token_type: 'bearer',
    role: user.role,
    name: user.name,
    email: user.email,
    phone: user.phone,
    emp_id: user.emp_id,
    district: user.district
  });
});

// POST /api/v1/auth/register
router.post('/register', (req, res) => {
  const { email, phone, emp_id, password, name, role, district, block, village } = req.body;

  if (email && queryOne('SELECT id FROM users WHERE email = ?', [email])) {
    return res.status(400).json({ detail: 'Email already registered' });
  }
  if (phone && queryOne('SELECT id FROM users WHERE phone = ?', [phone])) {
    return res.status(400).json({ detail: 'Phone number already registered' });
  }
  if (emp_id && queryOne('SELECT id FROM users WHERE emp_id = ?', [emp_id])) {
    return res.status(400).json({ detail: 'Employee ID already registered' });
  }

  const hashed = bcrypt.hashSync(password, 10);
  const result = run(
    'INSERT INTO users (email, phone, emp_id, hashed_password, name, role, district, block, village) VALUES (?,?,?,?,?,?,?,?,?)',
    [email, phone, emp_id, hashed, name, role, district, block, village]
  );

  const newUser = queryOne('SELECT id, email, phone, emp_id, name, role, district, block, village FROM users WHERE id = ?', [result.lastInsertRowid]);
  return res.json(newUser);
});

module.exports = router;

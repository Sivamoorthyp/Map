const http = require('http');
const express = require('express');
const cors = require('cors');

// Load .env if present
try { require('dotenv').config(); } catch (_) {}

const { initDb } = require('./db');
const { initWebSocket } = require('./websocket');

const app = express();
const PORT = process.env.PORT || 3001;
const API_PREFIX = '/api/v1';

// Middleware
app.use(cors({ origin: '*', methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'], allowedHeaders: ['*'] }));
app.use(express.json({ limit: '10mb' }));

// Health check
app.get('/', (req, res) => {
  res.json({
    status: 'running',
    name: 'Odisha Disease Surveillance API (Node.js/Express)',
    version: '1.0.0',
    port: PORT
  });
});

// Initialize DB then start server
initDb().then(() => {
  // Import routes AFTER DB is initialized (so db.js is ready)
  const authRouter = require('./routes/auth');
  const diseasesRouter = require('./routes/diseases');
  const casesRouter = require('./routes/cases');
  const alertsRouter = require('./routes/alerts');
  const facilitiesRouter = require('./routes/facilities');
  const { router: analyticsRouter } = require('./routes/analytics');
  const chatbotRouter = require('./routes/chatbot');
  const reportsRouter = require('./routes/reports');

  // Mount routes
  app.use(`${API_PREFIX}/auth`, authRouter);
  app.use(`${API_PREFIX}/diseases`, diseasesRouter);
  app.use(`${API_PREFIX}/cases`, casesRouter);
  app.use(`${API_PREFIX}/alerts`, alertsRouter);
  app.use(`${API_PREFIX}/facilities`, facilitiesRouter);
  app.use(`${API_PREFIX}`, analyticsRouter);
  app.use(`${API_PREFIX}`, chatbotRouter);
  app.use(`${API_PREFIX}/reports`, reportsRouter);

  // 404 handler
  app.use((req, res) => {
    res.status(404).json({ detail: `Route not found: ${req.method} ${req.path}` });
  });

  // Error handler
  app.use((err, req, res, next) => {
    console.error('Server error:', err);
    res.status(500).json({ detail: 'Internal server error', error: err.message });
  });

  // Create HTTP server and attach WebSocket
  const server = http.createServer(app);
  initWebSocket(server);

  server.listen(PORT, () => {
    console.log(`
╔══════════════════════════════════════════════════════════╗
║   🛡️  Odisha Disease Surveillance API                   ║
║   Node.js / Express.js Backend                          ║
║   Running on: http://localhost:${PORT}                    ║
║   WebSocket:  ws://localhost:${PORT}/ws                   ║
╚══════════════════════════════════════════════════════════╝
    `);
  });
}).catch(err => {
  console.error('Failed to initialize database:', err);
  process.exit(1);
});

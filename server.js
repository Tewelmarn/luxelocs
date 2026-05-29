// ── Core imports ─────────────────────────────────────────────
require('dotenv').config();
const express    = require('express');
const session    = require('express-session');
const path       = require('path');

// ── Create the Express app ───────────────────────────────────
const app = express();

// ── Middleware: parse form data & JSON ───────────────────────
app.use(express.urlencoded({ extended: true }));
app.use(express.json());

// ── Middleware: serve static files ───────────────────────────
// CSS, JS, and uploaded images are served from /public
app.use(express.static(path.join(__dirname, 'public')));

// ── Middleware: session setup ────────────────────────────────
app.use(session({
  secret: process.env.SESSION_SECRET || 'luxelocs_fallback_secret',
  resave: false,
  saveUninitialized: false,
  cookie: {
    maxAge: 1000 * 60 * 60 * 2,
    httpOnly: true
  }
}));

// ── Route imports ─────────────────────────────────────────────
const pageRoutes  = require('./routes/pageRoutes');
const adminRoutes = require('./routes/adminRoutes');
const apiRoutes   = require('./routes/apiRoutes');

// ── Mount routes ──────────────────────────────────────────────
app.use('/', pageRoutes);          // Public pages
app.use('/admin', adminRoutes);    // Admin login & dashboard
app.use('/api', apiRoutes);        // CRUD API endpoints

// ── 404 Handler ───────────────────────────────────────────────
app.use((req, res) => {
  res.status(404).send(`
    <div style="font-family:sans-serif; text-align:center; padding:60px;">
      <h1>404 — Page Not Found</h1>
      <p><a href="/">← Back to LuxeLocs Home</a></p>
    </div>
  `);
});

// ── Start the server ──────────────────────────────────────────
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`
  ╔══════════════════════════════════════╗
  ║   LuxeLocs server running            ║
  ║   http://localhost:${PORT}              ║
  ╚══════════════════════════════════════╝
  `);
});
// routes/adminRoutes.js
const express   = require('express');
const router    = express.Router();
const bcrypt    = require('bcryptjs');
const db        = require('../database/db');
const { isAdmin } = require('../middleware/auth');

// ── GET /admin/login ─────────────────────────────────────────
// Show the login page
router.get('/login', (req, res) => {
  // If already logged in, go straight to dashboard
  if (req.session && req.session.isAdmin) {
    return res.redirect('/admin/dashboard');
  }
  res.sendFile(require('path').join(__dirname, '..', 'views', 'admin', 'login.html'));
});

// ── POST /admin/login ────────────────────────────────────────
// Handle login form submission
router.post('/login', (req, res) => {
  const { username, password } = req.body;

  // Basic validation
  if (!username || !password) {
    return res.redirect('/admin/login?error=Please+fill+in+all+fields');
  }

  // Look up admin in database
  const admin = db.prepare('SELECT * FROM admin WHERE username = ?').get(username);

  if (!admin) {
    return res.redirect('/admin/login?error=Invalid+username+or+password');
  }

  // Compare submitted password against hashed password in DB
  const passwordMatch = bcrypt.compareSync(password, admin.password);

  if (!passwordMatch) {
    return res.redirect('/admin/login?error=Invalid+username+or+password');
  }

  // ✅ Login successful — create session
  req.session.isAdmin   = true;
  req.session.adminUser = admin.username;

  res.redirect('/admin/dashboard');
});

// ── GET /admin/dashboard ─────────────────────────────────────
// Protected — requires login
router.get('/dashboard', isAdmin, (req, res) => {
  res.sendFile(require('path').join(__dirname, '..', 'views', 'admin', 'dashboard.html'));
});

// ── GET /admin/logout ────────────────────────────────────────
router.get('/logout', (req, res) => {
  req.session.destroy(() => {
    res.redirect('/admin/login');
  });
});

module.exports = router;
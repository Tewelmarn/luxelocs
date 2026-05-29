// middleware/auth.js
// Protects any route that requires admin login.
// Usage: add isAdmin as middleware to any protected route.

function isAdmin(req, res, next) {
  if (req.session && req.session.isAdmin === true) {
    // Session exists and is authenticated — allow through
    return next();
  }
  // Not logged in — redirect to login page
  res.redirect('/admin/login');
}

module.exports = { isAdmin };
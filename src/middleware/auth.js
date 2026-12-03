const jwt = require('jsonwebtoken');
const db = require('../db');
const config = require('../config');

// Verifies the "Authorization: Bearer <token>" header.
function authenticate(req, res, next) {
  const [scheme, token] = (req.headers.authorization || '').split(' ');
  if (scheme !== 'Bearer' || !token) {
    return res.status(401).json({ error: 'Authentication token required' });
  }

  let payload;
  try {
    payload = jwt.verify(token, config.jwtSecret, { algorithms: ['HS256'] });
  } catch (err) {
    const message = err.name === 'TokenExpiredError' ? 'Token expired' : 'Invalid token';
    return res.status(401).json({ error: message });
  }

  // Read the user from the database so deleted or demoted accounts lose access at once.
  const user = db
    .prepare('SELECT id, name, email, role FROM users WHERE id = ?')
    .get(Number(payload.sub));
  if (!user) return res.status(401).json({ error: 'User no longer exists' });

  req.user = user;
  next();
}

function requireAdmin(req, res, next) {
  if (req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Admin access required' });
  }
  next();
}

module.exports = { authenticate, requireAdmin };

const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const db = require('../db');
const config = require('../config');
const { authenticate } = require('../middleware/auth');
const { validate, text, email, password } = require('../validate');

const router = express.Router();

// Compared against when the email is unknown, so both failures take similar time.
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', 12);

const publicUser = ({ id, name, email, role }) => ({ id, name, email, role });

const signToken = (user) =>
  jwt.sign({ role: user.role }, config.jwtSecret, {
    algorithm: 'HS256',
    subject: String(user.id),
    expiresIn: config.jwtExpiresIn,
  });

router.post('/register', async (req, res) => {
  // "role" is not in the schema, so nobody can register themselves as admin.
  const { data, errors } = validate(req.body, { name: text(2, 100), email, password });
  if (errors) return res.status(400).json({ error: 'Validation failed', details: errors });

  const hash = await bcrypt.hash(data.password, 12);
  const info = db
    .prepare('INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)')
    .run(data.name, data.email, hash);

  const user = { id: Number(info.lastInsertRowid), name: data.name, email: data.email, role: 'user' };
  res.status(201).json({ user, token: signToken(user) });
});

router.post('/login', async (req, res) => {
  const { data, errors } = validate(req.body, { email, password });
  if (errors) return res.status(400).json({ error: 'Validation failed', details: errors });

  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(data.email);
  const matches = await bcrypt.compare(data.password, user ? user.password_hash : DUMMY_HASH);
  if (!user || !matches) {
    return res.status(401).json({ error: 'Invalid email or password' });
  }

  res.json({ user: publicUser(user), token: signToken(user) });
});

router.get('/me', authenticate, (req, res) => res.json({ user: req.user }));

module.exports = router;

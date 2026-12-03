const fs = require('fs');
const path = require('path');
const { DatabaseSync } = require('node:sqlite');
const bcrypt = require('bcryptjs');
const config = require('./config');

if (config.dbFile !== ':memory:') {
  fs.mkdirSync(path.dirname(config.dbFile), { recursive: true });
}

const db = new DatabaseSync(config.dbFile);

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    name          TEXT NOT NULL,
    email         TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    role          TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
    created_at    TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS students (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    enrollment_no TEXT NOT NULL UNIQUE COLLATE NOCASE,
    name          TEXT NOT NULL,
    email         TEXT NOT NULL UNIQUE,
    course        TEXT NOT NULL,
    year          INTEGER NOT NULL CHECK (year BETWEEN 1 AND 6),
    section       TEXT,
    created_at    TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at    TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
`);

// Creates the first admin from .env. An existing account is never changed.
function seedAdmin() {
  const { name, email, password } = config.admin;
  if (!email || !password) return;
  if (password.length < 8 || Buffer.byteLength(password) > 72) {
    throw new Error('ADMIN_PASSWORD must be 8 to 72 characters');
  }

  const normalized = email.trim().toLowerCase();
  const existing = db.prepare('SELECT role FROM users WHERE email = ?').get(normalized);
  if (existing) {
    if (existing.role !== 'admin') {
      console.warn(`Warning: ${normalized} is already a normal user, so no admin was created.`);
    }
    return;
  }

  db.prepare("INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, 'admin')")
    .run(name, normalized, bcrypt.hashSync(password, 12));
  console.log(`Admin account created: ${normalized}`);
}

seedAdmin();

module.exports = db;

require('dotenv').config({ quiet: true });

const config = {
  port: Number(process.env.PORT) || 3000,
  jwtSecret: process.env.JWT_SECRET || '',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '1h',
  dbFile: process.env.DB_FILE || 'data/students.db',
  admin: {
    name: process.env.ADMIN_NAME || 'Admin',
    email: process.env.ADMIN_EMAIL,
    password: process.env.ADMIN_PASSWORD,
  },
};

if (config.jwtSecret.length < 32) {
  throw new Error('JWT_SECRET must be set in .env (at least 32 characters)');
}

module.exports = config;

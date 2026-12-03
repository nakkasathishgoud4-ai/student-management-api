const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');

// Test settings: a throwaway in-memory database and random secrets.
const adminPassword = crypto.randomBytes(12).toString('hex');
process.env.JWT_SECRET = crypto.randomBytes(32).toString('hex');
process.env.JWT_EXPIRES_IN = '1h';
process.env.DB_FILE = ':memory:';
process.env.ADMIN_EMAIL = 'admin@test.com';
process.env.ADMIN_PASSWORD = adminPassword;

const jwt = require('jsonwebtoken');
const app = require('../src/app');

let server, base, adminToken, userToken, id;

test.before(async () => {
  server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  base = `http://localhost:${server.address().port}/api`;
});
test.after(() => server.close());

async function call(method, url, { body, token, raw } = {}) {
  const headers = {};
  if (body !== undefined || raw !== undefined) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(base + url, {
    method,
    headers,
    body: raw ?? (body === undefined ? undefined : JSON.stringify(body)),
  });
  return { status: res.status, body: await res.json() };
}

const student = {
  enrollmentNo: 'EN001', name: 'Asha Rao', email: 'asha@test.com',
  course: 'B.Tech AI/ML', year: 3, section: 'B',
};

test('register, login and profile', async () => {
  const account = { name: 'Ravi', email: 'ravi@test.com', password: 'password123' };
  const reg = await call('POST', '/auth/register', { body: account });
  assert.equal(reg.status, 201);
  assert.equal(reg.body.user.role, 'user');
  assert.ok(reg.body.token);
  assert.equal(reg.body.user.password_hash, undefined);

  assert.equal((await call('POST', '/auth/register', { body: account })).status, 409);
  assert.equal((await call('POST', '/auth/register', {
    body: { ...account, email: 'x@test.com', role: 'admin' },
  })).status, 400);
  assert.equal((await call('POST', '/auth/register', { body: {} })).status, 400);

  const login = await call('POST', '/auth/login', {
    body: { email: account.email, password: account.password },
  });
  assert.equal(login.status, 200);
  userToken = login.body.token;

  for (const email of [account.email, 'nobody@test.com']) {
    const bad = await call('POST', '/auth/login', { body: { email, password: 'wrongpassword' } });
    assert.equal(bad.status, 401);
  }

  const admin = await call('POST', '/auth/login', {
    body: { email: 'admin@test.com', password: adminPassword },
  });
  assert.equal(admin.body.user.role, 'admin');
  adminToken = admin.body.token;

  const me = await call('GET', '/auth/me', { token: userToken });
  assert.equal(me.body.user.email, account.email);
});

test('student routes are admin only', async () => {
  const routes = [
    ['GET', '/students'], ['POST', '/students'], ['GET', '/students/1'],
    ['PUT', '/students/1'], ['PATCH', '/students/1'], ['DELETE', '/students/1'],
  ];
  for (const [method, url] of routes) {
    assert.equal((await call(method, url)).status, 401, `${method} ${url} without token`);
    assert.equal((await call(method, url, { token: userToken })).status, 403, `${method} ${url} as user`);
  }
});

test('forged and expired tokens are rejected', async () => {
  const forged = jwt.sign({ role: 'admin' }, 'x'.repeat(32), { subject: '1' });
  const expired = jwt.sign({ exp: 1 }, process.env.JWT_SECRET, { subject: '1' });
  const unsigned = jwt.sign({ role: 'admin' }, null, { algorithm: 'none', subject: '1' });
  for (const token of [forged, expired, unsigned, 'garbage']) {
    assert.equal((await call('GET', '/students', { token })).status, 401);
  }
});

test('add student', async () => {
  const res = await call('POST', '/students', { token: adminToken, body: student });
  assert.equal(res.status, 201);
  assert.equal(res.body.student.name, student.name);
  id = res.body.student.id;

  assert.equal((await call('POST', '/students', { token: adminToken, body: student })).status, 409);
  assert.equal((await call('POST', '/students', {
    token: adminToken, body: { ...student, year: 9 },
  })).status, 400);
  assert.equal((await call('POST', '/students', { token: adminToken, raw: '{bad' })).status, 400);
});

test('view students', async () => {
  const list = await call('GET', '/students?search=asha&year=3', { token: adminToken });
  assert.equal(list.body.total, 1);
  const wildcard = await call('GET', '/students?search=%25', { token: adminToken });
  assert.equal(wildcard.body.total, 0);
  assert.equal((await call('GET', `/students/${id}`, { token: adminToken })).status, 200);
  assert.equal((await call('GET', '/students/999', { token: adminToken })).status, 404);
  assert.equal((await call('GET', '/students/abc', { token: adminToken })).status, 400);
});

test('update student', async () => {
  const patch = await call('PATCH', `/students/${id}`, { token: adminToken, body: { year: 4 } });
  assert.equal(patch.body.student.year, 4);
  assert.equal(patch.body.student.name, student.name);

  const { section, ...withoutSection } = student;
  const put = await call('PUT', `/students/${id}`, {
    token: adminToken, body: { ...withoutSection, name: 'Asha R' },
  });
  assert.equal(put.status, 200);
  assert.equal(put.body.student.name, 'Asha R');
  assert.equal(put.body.student.section, null);

  for (const body of [{}, { id: 5 }, { name: null }]) {
    assert.equal((await call('PATCH', `/students/${id}`, { token: adminToken, body })).status, 400);
  }
  assert.equal((await call('PUT', `/students/${id}`, { token: adminToken, body: { year: 2 } })).status, 400);
  assert.equal((await call('PATCH', '/students/999', { token: adminToken, body: { year: 2 } })).status, 404);
});

test('delete student', async () => {
  assert.equal((await call('DELETE', `/students/${id}`, { token: adminToken })).status, 200);
  assert.equal((await call('GET', `/students/${id}`, { token: adminToken })).status, 404);
  assert.equal((await call('DELETE', `/students/${id}`, { token: adminToken })).status, 404);
});

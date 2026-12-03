const express = require('express');
const db = require('../db');
const { authenticate, requireAdmin } = require('../middleware/auth');
const { validate, text, email, integer, optional } = require('../validate');

const router = express.Router();

// Every student route needs a valid token AND the admin role.
router.use(authenticate, requireAdmin);

const schema = {
  enrollmentNo: text(3, 30),
  name: text(2, 100),
  email,
  course: text(2, 100),
  year: integer(1, 6),
  section: optional(text(1, 10)),
};

// API field name -> database column. Only these names ever reach the SQL text.
const columns = {
  enrollmentNo: 'enrollment_no',
  name: 'name',
  email: 'email',
  course: 'course',
  year: 'year',
  section: 'section',
};

const SELECT = `
  SELECT id, enrollment_no AS enrollmentNo, name, email, course, year, section,
         created_at AS createdAt, updated_at AS updatedAt
  FROM students`;

const findById = (id) => db.prepare(`${SELECT} WHERE id = ?`).get(id);

router.param('id', (req, res, next, value) => {
  if (!/^[1-9]\d{0,14}$/.test(value)) {
    return res.status(400).json({ error: 'Student id must be a positive whole number' });
  }
  req.studentId = Number(value);
  next();
});

// ADD
router.post('/', (req, res) => {
  const { data, errors } = validate(req.body, schema);
  if (errors) return res.status(400).json({ error: 'Validation failed', details: errors });

  const info = db
    .prepare(`INSERT INTO students (enrollment_no, name, email, course, year, section)
              VALUES (@enrollmentNo, @name, @email, @course, @year, @section)`)
    .run(data);

  res.status(201).json({ student: findById(info.lastInsertRowid) });
});

// VIEW ALL (pagination, search, filters)
router.get('/', (req, res) => {
  const page = Math.min(Math.max(parseInt(req.query.page, 10) || 1, 1), 1_000_000);
  const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 10, 1), 100);

  const where = [];
  const params = {};

  if (typeof req.query.search === 'string' && req.query.search.trim()) {
    // Escape % and _ so they are searched as ordinary characters.
    const term = req.query.search.trim().replace(/[\\%_]/g, '\\$&');
    params.search = `%${term}%`;
    where.push(`(name LIKE @search ESCAPE '\\' OR enrollment_no LIKE @search ESCAPE '\\'
                 OR email LIKE @search ESCAPE '\\')`);
  }
  if (typeof req.query.course === 'string' && req.query.course) {
    params.course = req.query.course;
    where.push('course = @course COLLATE NOCASE');
  }
  if (req.query.year !== undefined) {
    const year = Number(req.query.year);
    if (!Number.isInteger(year) || year < 1 || year > 6) {
      return res.status(400).json({ error: 'year must be a whole number from 1 to 6' });
    }
    params.year = year;
    where.push('year = @year');
  }

  const clause = where.length ? ` WHERE ${where.join(' AND ')}` : '';
  const { total } = db.prepare(`SELECT COUNT(*) AS total FROM students${clause}`).get(params);
  const students = db
    .prepare(`${SELECT}${clause} ORDER BY id LIMIT @limit OFFSET @offset`)
    .all({ ...params, limit, offset: (page - 1) * limit });

  res.json({ page, limit, total, totalPages: Math.ceil(total / limit), students });
});



// VIEW ONE
router.get('/:id', (req, res) => {
  const student = findById(req.studentId);

  if (!student) {
    return res.status(404).json({ error: 'Student not found' });
  }

  res.json({ student });
});



// UPDATE: PUT replaces the whole record, PATCH changes only the fields sent.
function update(partial) {
  return (req, res) => {
    const { data, errors } = validate(req.body, schema, { partial });
    if (errors) return res.status(400).json({ error: 'Validation failed', details: errors });

    const assignments = Object.keys(data).map((key) => `${columns[key]} = @${key}`);
    const info = db
      .prepare(`UPDATE students SET ${assignments.join(', ')}, updated_at = CURRENT_TIMESTAMP
                WHERE id = @id`)
      .run({ ...data, id: req.studentId });

    if (info.changes === 0) return res.status(404).json({ error: 'Student not found' });
    res.json({ student: findById(req.studentId) });
  };
}

router.put('/:id', update(false));
router.patch('/:id', update(true));

// DELETE
router.delete('/:id', (req, res) => {
  const info = db.prepare('DELETE FROM students WHERE id = ?').run(req.studentId);
  if (info.changes === 0) return res.status(404).json({ error: 'Student not found' });
  res.json({ message: 'Student deleted' });
});

module.exports = router;

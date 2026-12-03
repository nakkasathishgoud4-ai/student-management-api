# Student Records API

REST API to add, view, update and delete student records, with JWT login.
Only admins can access student records.

**Stack:** Node.js, Express, SQLite (built into Node.js), jsonwebtoken, bcryptjs

## Setup

Needs Node.js 22.13 or newer. Node may print an "SQLite is an experimental feature"
warning on some versions; it is harmless.

```bash
npm install
cp .env.example .env      # Windows: copy .env.example .env
```

Open `.env` and fill in:

- `JWT_SECRET`: generate with `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`
- `ADMIN_PASSWORD`: your own password, at least 8 characters

```bash
npm start       # http://localhost:3000
npm test        # automated tests (use a temporary in-memory database)
```

The admin account is created on first start. Changing `ADMIN_PASSWORD` later does not
change an existing account; delete the `data` folder to reset everything.

## Endpoints

| Method | URL                  | Access          | Purpose                     |
|--------|----------------------|-----------------|-----------------------------|
| GET    | /api/health          | Public          | Server check                |
| POST   | /api/auth/register   | Public          | Register a user             |
| POST   | /api/auth/login      | Public          | Login and get a token       |
| GET    | /api/auth/me         | Logged-in user  | Current user                |
| POST   | /api/students        | Admin           | Add a student               |
| GET    | /api/students        | Admin           | View all students           |
| GET    | /api/students/:id    | Admin           | View one student            |
| PUT    | /api/students/:id    | Admin           | Replace a record            |
| PATCH  | /api/students/:id    | Admin           | Update some fields          |
| DELETE | /api/students/:id    | Admin           | Delete a student            |

List filters: `?page=1&limit=10&search=asha&course=B.Tech%20AI/ML&year=3`

Send the token on protected routes:

```
Authorization: Bearer <token>
```

## Request bodies

Register (login takes only `email` and `password`):

```json
{ "name": "Ravi Kumar", "email": "ravi@example.com", "password": "password123" }
```

Student (`section` is optional):

```json
{
  "enrollmentNo": "EN001",
  "name": "Asha Rao",
  "email": "asha@example.com",
  "course": "B.Tech AI/ML",
  "year": 3,
  "section": "B"
}
```

## Status codes

| Code | Meaning |
|------|---------|
| 200 / 201 | Success / created |
| 400 | Invalid input |
| 401 | Missing, invalid or expired token, or wrong login |
| 403 | Logged in but not an admin |
| 404 | Not found |
| 409 | Duplicate email or enrollment number |

## Project structure

```
src/
  server.js          starts the server
  app.js             Express app and error handling
  config.js          settings from .env
  db.js              tables and first admin
  validate.js        input checks
  middleware/auth.js JWT check and admin check
  routes/auth.js     register, login, profile
  routes/students.js student CRUD
test/api.test.js     automated tests
requests.http        sample requests for VS Code REST Client
```

## Security notes

- Passwords are stored as bcrypt hashes.
- Registration always creates a normal user; sending `role` is rejected.
- The user's role is read from the database on every request.
- SQL values are passed as parameters.
- Before real deployment, add HTTPS and login rate limiting.

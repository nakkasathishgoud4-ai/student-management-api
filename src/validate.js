const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Each rule returns { value } when valid, or { error } when not.
const text = (min, max) => (v) =>
  typeof v === 'string' && v.trim().length >= min && v.trim().length <= max
    ? { value: v.trim() }
    : { error: `must be text of ${min} to ${max} characters` };

const email = (v) =>
  typeof v === 'string' && v.trim().length <= 254 && EMAIL.test(v.trim())
    ? { value: v.trim().toLowerCase() }
    : { error: 'must be a valid email address' };

// bcrypt only reads the first 72 bytes, so longer passwords are rejected.
const password = (v) =>
  typeof v === 'string' && v.length >= 8 && Buffer.byteLength(v) <= 72
    ? { value: v }
    : { error: 'must be 8 to 72 characters' };

const integer = (min, max) => (v) =>
  Number.isInteger(v) && v >= min && v <= max
    ? { value: v }
    : { error: `must be a whole number from ${min} to ${max}` };

const optional = (rule) => {
  const wrapped = (v) => (v === null || v === '' ? { value: null } : rule(v));
  wrapped.isOptional = true;
  return wrapped;
};

/**
 * Checks a request body against a schema.
 * partial = true (PATCH) allows any subset of fields.
 */
function validate(body, schema, { partial = false } = {}) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { errors: { body: 'must be a JSON object' } };
  }

  const data = {};
  const errors = {};

  for (const key of Object.keys(body)) {
    if (!Object.hasOwn(schema, key)) errors[key] = 'is not an allowed field';
  }

  for (const [key, rule] of Object.entries(schema)) {
    if (!Object.hasOwn(body, key)) {
      if (partial) continue;
      if (rule.isOptional) data[key] = null;
      else errors[key] = 'is required';
      continue;
    }
    const result = rule(body[key]);
    if (result.error) errors[key] = result.error;
    else data[key] = result.value;
  }

  if (partial && Object.keys(body).length === 0) {
    errors.body = 'must contain at least one field';
  }

  return Object.keys(errors).length ? { errors } : { data };
}

module.exports = { validate, text, email, password, integer, optional };

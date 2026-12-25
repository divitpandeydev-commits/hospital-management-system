// Authentication business logic.
//
// Day 4: public registration. Self-registration always creates a *patient*
// account — accepting a client-supplied role here would let anyone register
// themselves as an admin. Staff accounts (admin/doctor/receptionist) are
// created by an admin through a protected endpoint in a later phase, so a
// non-patient role in the request is rejected loudly instead of silently
// ignored (a silent ignore would hide client bugs).
//
// The User model is injectable so route tests can run against an in-memory
// fake without a database; production uses the real Mongoose model, whose
// pre-save hook bcrypt-hashes the password (see models/User.js).
const ApiError = require('../utils/ApiError');
const { User } = require('../models/User');

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
// Optional phone: leading + or digit, then digits/spaces/hyphens.
const PHONE_PATTERN = /^[+\d][\d\s-]{6,19}$/;

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/**
 * Validate and normalise a registration payload.
 * Collects every problem and reports them together (400 with `details`)
 * so the client can fix the whole form in one round trip.
 * Returns the clean fields to persist; never returns a client-chosen role.
 */
function validateRegisterInput(input) {
  if (!isPlainObject(input)) {
    throw new ApiError(400, 'Request body must be a JSON object');
  }

  const details = [];

  const name = typeof input.name === 'string' ? input.name.trim() : '';
  if (name.length < 2 || name.length > 80) {
    details.push('Name must be between 2 and 80 characters');
  }

  const email =
    typeof input.email === 'string' ? input.email.trim().toLowerCase() : '';
  if (!email || email.length > 254 || !EMAIL_PATTERN.test(email)) {
    details.push('Email must be a valid email address');
  }

  const password = typeof input.password === 'string' ? input.password : '';
  if (password.length < 8 || password.length > 128) {
    details.push('Password must be between 8 and 128 characters');
  }

  let phone = '';
  if (input.phone !== undefined && input.phone !== null && input.phone !== '') {
    phone = typeof input.phone === 'string' ? input.phone.trim() : '';
    if (!PHONE_PATTERN.test(phone)) {
      details.push('Phone must be a valid phone number');
    }
  }

  if (
    input.role !== undefined &&
    input.role !== null &&
    input.role !== '' &&
    input.role !== 'patient'
  ) {
    details.push(
      'Public registration creates patient accounts only; staff accounts are created by an administrator'
    );
  }

  if (details.length > 0) {
    throw new ApiError(400, 'Validation failed', details);
  }

  return { name, email, password, phone, role: 'patient' };
}

/**
 * Register a new patient account.
 * 400 on invalid input, 409 when the email is already registered
 * (checked up front for a friendly error, and again via the unique-index
 * duplicate-key error so two simultaneous registrations cannot both win).
 * Returns the created user; its toJSON never contains the password hash.
 */
async function registerUser(input, { UserModel = User } = {}) {
  const fields = validateRegisterInput(input);

  const existing = await UserModel.findOne({ email: fields.email });
  if (existing) {
    throw new ApiError(409, 'An account with this email already exists');
  }

  try {
    return await UserModel.create(fields);
  } catch (err) {
    if (err && err.code === 11000) {
      throw new ApiError(409, 'An account with this email already exists');
    }
    if (err && err.name === 'ValidationError') {
      const details = Object.values(err.errors || {}).map((e) => e.message);
      throw new ApiError(400, 'Validation failed', details);
    }
    throw err;
  }
}

module.exports = { registerUser, validateRegisterInput };

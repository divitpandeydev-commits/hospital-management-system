// User account model — the single identity record for every role.
//
// Roles: admin, doctor, receptionist, patient. Role-specific data (a
// doctor's specialisation, a patient's demographics) lives in its own
// model linked back to this one, so authentication stays in one place.
//
// Passwords are never stored in plain text: a pre-save hook bcrypt-hashes
// the password whenever it changes, the field is excluded from query
// results by default (select: false), and toJSON strips it so it can
// never leak through an API response.
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const ROLES = Object.freeze(['admin', 'doctor', 'receptionist', 'patient']);

// 12 rounds is the current OWASP-recommended bcrypt work factor.
const SALT_ROUNDS = 12;

// Matches a bcrypt hash ($2a$/$2b$/$2y$ + cost + 53 chars). Used to make
// hashing idempotent: an already-hashed value is never hashed again,
// which would silently break every login for that account.
const BCRYPT_HASH_PATTERN = /^\$2[aby]\$\d{2}\$[./A-Za-z0-9]{53}$/;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

async function hashPassword(plainPassword) {
  if (typeof plainPassword !== 'string' || plainPassword.length === 0) {
    throw new TypeError('Password must be a non-empty string');
  }
  if (BCRYPT_HASH_PATTERN.test(plainPassword)) return plainPassword;
  const salt = await bcrypt.genSalt(SALT_ROUNDS);
  return bcrypt.hash(plainPassword, salt);
}

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Name is required'],
      trim: true,
      minlength: [2, 'Name must be at least 2 characters'],
      maxlength: [80, 'Name must be at most 80 characters'],
    },
    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      lowercase: true,
      trim: true,
      maxlength: [254, 'Email must be at most 254 characters'],
      match: [EMAIL_PATTERN, 'Email must be a valid email address'],
      index: true,
    },
    password: {
      type: String,
      required: [true, 'Password is required'],
      minlength: [8, 'Password must be at least 8 characters'],
      // Upper bound applies to the plain password on the way in; a bcrypt
      // hash is 60 characters, well under this limit.
      maxlength: [128, 'Password must be at most 128 characters'],
      select: false,
    },
    role: {
      type: String,
      enum: { values: ROLES, message: 'Role must be one of: {VALUE} is not valid' },
      default: 'patient',
      index: true,
    },
    phone: {
      type: String,
      trim: true,
      maxlength: [20, 'Phone must be at most 20 characters'],
      default: '',
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    lastLoginAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(doc, ret) {
        delete ret.password;
        delete ret.__v;
        return ret;
      },
    },
  }
);

// Hash the password only when it was set/changed on this save. Saving an
// unrelated field (e.g. lastLoginAt) must not re-hash the stored hash.
userSchema.pre('save', async function hashPasswordOnSave() {
  if (!this.isModified('password')) return;
  this.password = await hashPassword(this.password);
});

// Constant-time comparison via bcrypt. Returns false (never throws) for a
// missing candidate or a user loaded without the password field, so the
// login flow can treat every failure the same way.
userSchema.methods.comparePassword = async function comparePassword(candidate) {
  if (typeof candidate !== 'string' || candidate.length === 0) return false;
  if (!this.password) return false;
  return bcrypt.compare(candidate, this.password);
};

const User = mongoose.models.User || mongoose.model('User', userSchema);

module.exports = { User, ROLES, SALT_ROUNDS, hashPassword };

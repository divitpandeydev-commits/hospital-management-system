// HTTP layer for authentication endpoints. Business rules live in
// services/authService.js; this file only maps req/res to that service.
// The handler factory lets tests inject a service backed by a fake model.
const { registerUser } = require('../services/authService');

function createRegisterHandler(register = registerUser) {
  return async function registerHandler(req, res, next) {
    try {
      const user = await register(req.body);
      // No token yet: login + JWT issue land on Day 5. Registration only
      // creates the account. user.toJSON() strips the password hash.
      res.status(201).json({
        message: 'Registration successful. Please log in.',
        user,
      });
    } catch (err) {
      next(err);
    }
  };
}

const register = createRegisterHandler();

module.exports = { register, createRegisterHandler };

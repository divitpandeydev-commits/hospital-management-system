// HTTP layer for authentication endpoints. Business rules live in
// services/authService.js; this file only maps req/res to that service.
// The handler factories let tests inject a service backed by a fake model.
const { registerUser, loginUser } = require('../services/authService');
const { AUTH_COOKIE_NAME, authCookieOptions } = require('../utils/token');

function createRegisterHandler(register = registerUser) {
  return async function registerHandler(req, res, next) {
    try {
      const user = await register(req.body);
      // Registration only creates the account; the client logs in next.
      // user.toJSON() strips the password hash.
      res.status(201).json({
        message: 'Registration successful. Please log in.',
        user,
      });
    } catch (err) {
      next(err);
    }
  };
}

function createLoginHandler(login = loginUser, cookieOptions = authCookieOptions) {
  return async function loginHandler(req, res, next) {
    try {
      const { user, token } = await login(req.body);
      // Browser client: httpOnly cookie (invisible to page JavaScript).
      // Bearer clients: the same token in the body, sent back as
      // `Authorization: Bearer <token>`. Either is accepted from Day 6.
      res.cookie(AUTH_COOKIE_NAME, token, cookieOptions());
      res.status(200).json({
        message: 'Login successful',
        token,
        user,
      });
    } catch (err) {
      next(err);
    }
  };
}

const register = createRegisterHandler();
const login = createLoginHandler();

module.exports = { register, login, createRegisterHandler, createLoginHandler };

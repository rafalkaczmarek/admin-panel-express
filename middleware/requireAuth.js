const { verifyAccessToken } = require('../lib/tokens');
const { AuthError } = require('../services/authService');

function requireAuth(req, res, next) {
  const header = req.get('authorization') || '';
  const [scheme, token] = header.split(' ');

  if (scheme !== 'Bearer' || !token) {
    return next(new AuthError(401, 'INVALID_SESSION', 'Missing access token.'));
  }

  try {
    const payload = verifyAccessToken(token);
    req.user = { id: payload.sub, email: payload.email, roles: payload.roles || [] };
    next();
  } catch {
    next(new AuthError(401, 'INVALID_SESSION', 'Invalid access token.'));
  }
}

module.exports = requireAuth;

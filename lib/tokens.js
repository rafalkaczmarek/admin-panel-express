const crypto = require('crypto');
const jwt = require('jsonwebtoken');

const DEFAULT_ACCESS_TTL = '15m';
const REFRESH_BYTES = 48;

function getAccessSecret() {
  const secret = process.env.JWT_ACCESS_SECRET;
  if (!secret) {
    throw new Error('JWT_ACCESS_SECRET is not configured.');
  }
  return secret;
}

function getAccessTtl() {
  return process.env.JWT_ACCESS_TTL || DEFAULT_ACCESS_TTL;
}

function signAccessToken(user) {
  const token = jwt.sign(
    {
      sub: user.id,
      email: user.email,
      roles: user.roles,
    },
    getAccessSecret(),
    { expiresIn: getAccessTtl() },
  );

  const decoded = jwt.decode(token);
  const expiresAt = new Date(decoded.exp * 1000).toISOString();

  return { accessToken: token, expiresAt };
}

function verifyAccessToken(token) {
  return jwt.verify(token, getAccessSecret());
}

function generateRefreshToken() {
  return crypto.randomBytes(REFRESH_BYTES).toString('base64url');
}

function hashRefreshToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function refreshExpiry(rememberMe) {
  const days = rememberMe
    ? Number(process.env.REFRESH_TTL_REMEMBER_DAYS || 30)
    : Number(process.env.REFRESH_TTL_DAYS || 7);
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000);
}

module.exports = {
  signAccessToken,
  verifyAccessToken,
  generateRefreshToken,
  hashRefreshToken,
  refreshExpiry,
};

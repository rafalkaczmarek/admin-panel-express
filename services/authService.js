const prisma = require('../lib/prisma');
const { verifyPassword } = require('../lib/passwords');
const {
  signAccessToken,
  generateRefreshToken,
  hashRefreshToken,
  refreshExpiry,
} = require('../lib/tokens');

class AuthError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

function toPublicUser(user) {
  return { email: user.email, roles: user.roles };
}

async function issueSession(user, rememberMe) {
  const { accessToken, expiresAt } = signAccessToken(user);

  const refreshToken = generateRefreshToken();
  await prisma.refreshToken.create({
    data: {
      tokenHash: hashRefreshToken(refreshToken),
      userId: user.id,
      expiresAt: refreshExpiry(rememberMe),
    },
  });

  return {
    refreshToken,
    response: {
      accessToken,
      expiresAt,
      user: toPublicUser(user),
    },
  };
}

async function login({ email, password, rememberMe }) {
  const normalizedEmail = String(email || '').trim().toLowerCase();
  const user = await prisma.user.findUnique({ where: { email: normalizedEmail } });

  const passwordOk = user
    ? await verifyPassword(password, user.passwordHash)
    : false;

  if (!user || !passwordOk) {
    throw new AuthError(401, 'INVALID_CREDENTIALS', 'Incorrect email or password.');
  }

  return issueSession(user, Boolean(rememberMe));
}

async function refresh(rawRefreshToken) {
  if (!rawRefreshToken) {
    throw new AuthError(401, 'INVALID_SESSION', 'Missing refresh token.');
  }

  const tokenHash = hashRefreshToken(rawRefreshToken);
  const stored = await prisma.refreshToken.findUnique({
    where: { tokenHash },
    include: { user: true },
  });

  if (!stored || stored.expiresAt <= new Date()) {
    if (stored) {
      await prisma.refreshToken.delete({ where: { id: stored.id } }).catch(() => undefined);
    }
    throw new AuthError(401, 'INVALID_SESSION', 'Session expired.');
  }

  // Rotate: delete the used token before issuing a new one.
  await prisma.refreshToken.delete({ where: { id: stored.id } });

  return issueSession(stored.user, false);
}

async function logout(rawRefreshToken) {
  if (!rawRefreshToken) {
    return;
  }
  const tokenHash = hashRefreshToken(rawRefreshToken);
  await prisma.refreshToken
    .delete({ where: { tokenHash } })
    .catch(() => undefined);
}

module.exports = {
  AuthError,
  login,
  refresh,
  logout,
};

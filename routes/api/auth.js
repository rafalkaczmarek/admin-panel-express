const express = require('express');

const authService = require('../../services/authService');

const router = express.Router();

const REFRESH_COOKIE = 'refreshToken';

function refreshCookieOptions(expiresAt) {
  return {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/api/auth',
    expires: expiresAt,
  };
}

router.post('/login', async (req, res, next) => {
  try {
    const { email, password, rememberMe } = req.body || {};

    if (!email || !password) {
      return res
        .status(400)
        .json({ code: 'BAD_REQUEST', message: 'Email and password are required.' });
    }

    const { refreshToken, response } = await authService.login({
      email,
      password,
      rememberMe,
    });

    res.cookie(
      REFRESH_COOKIE,
      refreshToken,
      refreshCookieOptions(new Date(response.expiresAt)),
    );

    res.json(response);
  } catch (error) {
    next(error);
  }
});

router.post('/refresh', async (req, res, next) => {
  try {
    const rawToken = req.cookies?.[REFRESH_COOKIE];
    const { refreshToken, response } = await authService.refresh(rawToken);

    res.cookie(
      REFRESH_COOKIE,
      refreshToken,
      refreshCookieOptions(new Date(response.expiresAt)),
    );

    res.json(response);
  } catch (error) {
    next(error);
  }
});

router.post('/logout', async (req, res, next) => {
  try {
    const rawToken = req.cookies?.[REFRESH_COOKIE];
    await authService.logout(rawToken);
    res.clearCookie(REFRESH_COOKIE, { path: '/api/auth' });
    res.sendStatus(204);
  } catch (error) {
    next(error);
  }
});

module.exports = router;

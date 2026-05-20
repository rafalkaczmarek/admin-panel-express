import { describe, it, expect, beforeEach, beforeAll, vi } from 'vitest';
import request from 'supertest';
import bcrypt from 'bcrypt';

process.env.JWT_ACCESS_SECRET = 'test-secret';
process.env.JWT_ACCESS_TTL = '15m';
process.env.REFRESH_TTL_DAYS = '7';
process.env.REFRESH_TTL_REMEMBER_DAYS = '30';
process.env.CORS_ORIGIN = 'http://localhost:4200';

const prismaMock = {
  user: { findUnique: vi.fn() },
  refreshToken: {
    create: vi.fn(),
    findUnique: vi.fn(),
    delete: vi.fn(),
  },
};

let app;
let DEMO_USER;

function getRefreshCookie(res) {
  const setCookie = res.headers['set-cookie'] || [];
  const cookie = setCookie.find((c) => c.startsWith('refreshToken='));
  if (!cookie) {
    return null;
  }
  const match = cookie.match(/refreshToken=([^;]+)/);
  return match ? match[1] : null;
}

beforeAll(async () => {
  const prismaMod = await import('../lib/prisma.js');
  prismaMod.default.__setForTests(prismaMock);

  const appMod = await import('../app.js');
  app = appMod.default;

  const passwordHash = await bcrypt.hash('admin123', 4);
  DEMO_USER = {
    id: 'user-1',
    email: 'admin@dashstack.com',
    passwordHash,
    roles: ['admin'],
  };
});

beforeEach(() => {
  Object.values(prismaMock).forEach((model) => {
    Object.values(model).forEach((fn) => fn.mockReset && fn.mockReset());
  });
});

describe('POST /api/auth/login', () => {
  it('returns 200 with accessToken, sets refresh cookie on valid credentials', async () => {
    prismaMock.user.findUnique.mockResolvedValue(DEMO_USER);
    prismaMock.refreshToken.create.mockResolvedValue({ id: 'rt-1' });

    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'admin@dashstack.com', password: 'admin123' });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      accessToken: expect.any(String),
      expiresAt: expect.any(String),
      user: { email: 'admin@dashstack.com', roles: ['admin'] },
    });
    expect(getRefreshCookie(res)).toBeTruthy();
    expect(prismaMock.refreshToken.create).toHaveBeenCalledTimes(1);
  });

  it('normalizes email before lookup', async () => {
    prismaMock.user.findUnique.mockResolvedValue(DEMO_USER);
    prismaMock.refreshToken.create.mockResolvedValue({ id: 'rt-1' });

    await request(app)
      .post('/api/auth/login')
      .send({ email: '  ADMIN@DashStack.com  ', password: 'admin123' });

    expect(prismaMock.user.findUnique).toHaveBeenCalledWith({
      where: { email: 'admin@dashstack.com' },
    });
  });

  it('returns 401 INVALID_CREDENTIALS for wrong password', async () => {
    prismaMock.user.findUnique.mockResolvedValue(DEMO_USER);

    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'admin@dashstack.com', password: 'wrong' });

    expect(res.status).toBe(401);
    expect(res.body).toEqual({
      code: 'INVALID_CREDENTIALS',
      message: 'Incorrect email or password.',
    });
    expect(prismaMock.refreshToken.create).not.toHaveBeenCalled();
  });

  it('returns 401 INVALID_CREDENTIALS for unknown user', async () => {
    prismaMock.user.findUnique.mockResolvedValue(null);

    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'nobody@x.com', password: 'whatever' });

    expect(res.status).toBe(401);
    expect(res.body.code).toBe('INVALID_CREDENTIALS');
  });

  it('returns 400 when email or password is missing', async () => {
    const res = await request(app).post('/api/auth/login').send({});
    expect(res.status).toBe(400);
    expect(res.body.code).toBe('BAD_REQUEST');
  });
});

describe('POST /api/auth/refresh', () => {
  it('returns 200 with new token when cookie is valid; rotates refresh token', async () => {
    const futureExpiry = new Date(Date.now() + 24 * 60 * 60 * 1000);
    prismaMock.refreshToken.findUnique.mockResolvedValue({
      id: 'rt-old',
      tokenHash: 'hash',
      expiresAt: futureExpiry,
      user: DEMO_USER,
    });
    prismaMock.refreshToken.delete.mockResolvedValue({});
    prismaMock.refreshToken.create.mockResolvedValue({ id: 'rt-new' });

    const res = await request(app)
      .post('/api/auth/refresh')
      .set('Cookie', ['refreshToken=any-raw-token']);

    expect(res.status).toBe(200);
    expect(res.body.accessToken).toEqual(expect.any(String));
    expect(prismaMock.refreshToken.delete).toHaveBeenCalledWith({ where: { id: 'rt-old' } });
    expect(prismaMock.refreshToken.create).toHaveBeenCalledTimes(1);
    expect(getRefreshCookie(res)).toBeTruthy();
  });

  it('returns 401 INVALID_SESSION when cookie is missing', async () => {
    const res = await request(app).post('/api/auth/refresh');
    expect(res.status).toBe(401);
    expect(res.body).toEqual({
      code: 'INVALID_SESSION',
      message: 'Missing refresh token.',
    });
  });

  it('returns 401 and deletes the record when token is expired', async () => {
    const pastExpiry = new Date(Date.now() - 60 * 1000);
    prismaMock.refreshToken.findUnique.mockResolvedValue({
      id: 'rt-old',
      tokenHash: 'hash',
      expiresAt: pastExpiry,
      user: DEMO_USER,
    });
    prismaMock.refreshToken.delete.mockResolvedValue({});

    const res = await request(app)
      .post('/api/auth/refresh')
      .set('Cookie', ['refreshToken=any-raw-token']);

    expect(res.status).toBe(401);
    expect(res.body.code).toBe('INVALID_SESSION');
    expect(prismaMock.refreshToken.delete).toHaveBeenCalledWith({ where: { id: 'rt-old' } });
  });

  it('returns 401 when the token is not found in DB', async () => {
    prismaMock.refreshToken.findUnique.mockResolvedValue(null);

    const res = await request(app)
      .post('/api/auth/refresh')
      .set('Cookie', ['refreshToken=unknown']);

    expect(res.status).toBe(401);
    expect(res.body.code).toBe('INVALID_SESSION');
  });
});

describe('POST /api/auth/logout', () => {
  it('deletes the refresh token and returns 204', async () => {
    prismaMock.refreshToken.delete.mockResolvedValue({});

    const res = await request(app)
      .post('/api/auth/logout')
      .set('Cookie', ['refreshToken=raw-token']);

    expect(res.status).toBe(204);
    expect(prismaMock.refreshToken.delete).toHaveBeenCalledTimes(1);
  });

  it('returns 204 even without a cookie (idempotent)', async () => {
    const res = await request(app).post('/api/auth/logout');
    expect(res.status).toBe(204);
    expect(prismaMock.refreshToken.delete).not.toHaveBeenCalled();
  });

  it('returns 204 even when DB delete throws (best-effort cleanup)', async () => {
    prismaMock.refreshToken.delete.mockRejectedValue(new Error('not found'));

    const res = await request(app)
      .post('/api/auth/logout')
      .set('Cookie', ['refreshToken=raw-token']);

    expect(res.status).toBe(204);
  });
});

describe('CORS', () => {
  it('responds with credentials header for the configured origin', async () => {
    const res = await request(app)
      .options('/api/auth/login')
      .set('Origin', 'http://localhost:4200')
      .set('Access-Control-Request-Method', 'POST');

    expect(res.headers['access-control-allow-origin']).toBe('http://localhost:4200');
    expect(res.headers['access-control-allow-credentials']).toBe('true');
  });
});

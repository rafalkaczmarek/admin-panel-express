# admin-panel-express

Backend REST API for [admin-panel-web](../admin-panel-web). Provides the `/api/auth/*` endpoints (JWT access token + httpOnly refresh cookie) that the Angular client expects from its `AuthRepository`.

The original Express generator scaffold (Jade views under `/`) is kept so the project can still serve simple HTML pages alongside the JSON API.

## Tech stack

- Node.js + Express 4
- PostgreSQL via Prisma ORM
- `bcrypt` for password hashing, `jsonwebtoken` for access tokens
- `cors`, `cookie-parser` for cross-origin cookie-based sessions
- Vitest + supertest for tests

## Prerequisites

- Node.js 22 LTS or newer
- A reachable PostgreSQL instance (local install, Docker, or hosted)

The quickest local DB:

```bash
docker run --name admin-panel-pg -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=admin_panel -p 5432:5432 -d postgres:16
```

## Setup

1. Copy the env template and fill in the values you need:

   ```bash
   cp .env.example .env
   ```

   At minimum set `DATABASE_URL` and replace `JWT_ACCESS_SECRET` with a long random string.

2. Install dependencies and generate the Prisma client:

   ```bash
   npm install
   npm run prisma:generate
   ```

3. Apply migrations and seed the demo user:

   ```bash
   npm run prisma:migrate
   npm run prisma:seed
   ```

   The seed creates `admin@dashstack.com` / `admin123` with role `admin`, matching the demo credentials baked into the Angular client.

4. Start the server:

   ```bash
   npm run dev
   ```

   The API listens on `http://localhost:4000` by default. `npm start` works too if you do not need the watcher.

## API contract

All endpoints live under `/api/auth`. JSON errors are returned as `{ "code": string, "message": string }`.

| Method | Path | Body | Success | Errors |
|--------|------|------|---------|--------|
| POST | `/api/auth/login` | `{ email, password, rememberMe? }` | `200` `{ accessToken, expiresAt, user }` + `Set-Cookie: refreshToken=...` | `400 BAD_REQUEST`, `401 INVALID_CREDENTIALS` |
| POST | `/api/auth/refresh` | none (cookie required) | `200` (same shape as login, refresh token is rotated) | `401 INVALID_SESSION` |
| POST | `/api/auth/logout` | none | `204` (refresh token revoked, cookie cleared) | `401` ignored client-side |

The refresh cookie is `HttpOnly`, `SameSite=Lax`, scoped to `/api/auth`, and marked `Secure` automatically when `NODE_ENV=production`.

Access tokens are short-lived JWTs (default `15m`); refresh tokens are opaque random strings stored only as SHA-256 hashes in the `RefreshToken` table.

## Integration with admin-panel-web

The Angular client already implements the matching `AuthRepository` and HTTP interceptors. To run end-to-end against this backend:

1. Make sure PostgreSQL is running and `npm run prisma:migrate && npm run prisma:seed` have been executed.
2. Start this API on port 4000 (`npm run dev`).
3. In [admin-panel-web/src/environments/environment.ts](../admin-panel-web/src/environments/environment.ts), set `useMockAuth: false` (the `apiBaseUrl` is already `http://localhost:4000/api`).
4. From `admin-panel-web`, run `npm start`. Sign in with `admin@dashstack.com` / `admin123`.

For Playwright e2e in admin-panel-web, export `E2E_USER_EMAIL` and `E2E_USER_PASSWORD` pointing at a seeded account. See [admin-panel-web/README.md](../admin-panel-web/README.md).

## Testing

```bash
npm test
```

The suite uses Vitest and supertest. Prisma is swapped for an in-memory mock through `lib/prisma.js`'s `__setForTests` hook, so the tests run without a live database.

For full integration tests against a real PostgreSQL (recommended for CI), point `DATABASE_URL` at a disposable schema and remove the `__setForTests` call from `tests/auth.api.test.mjs` — the same supertest requests will hit the real Prisma client.

## Environment variables

| Variable | Default | Purpose |
|----------|---------|---------|
| `PORT` | `4000` | HTTP port |
| `NODE_ENV` | `development` | Toggles secure cookies and verbose errors |
| `DATABASE_URL` | (required) | Prisma PostgreSQL connection string |
| `JWT_ACCESS_SECRET` | (required) | HMAC secret for access tokens |
| `JWT_ACCESS_TTL` | `15m` | Access token lifetime |
| `REFRESH_TTL_DAYS` | `7` | Refresh token lifetime |
| `REFRESH_TTL_REMEMBER_DAYS` | `30` | Refresh lifetime when `rememberMe: true` |
| `CORS_ORIGIN` | `http://localhost:4200` | Allowed front-end origin (must echo back exactly for cookies to work) |

## Project layout

```text
.
├── app.js              # Express setup, mounts /api before the Jade routes
├── bin/www             # Server entry point (defaults to PORT=4000)
├── lib/
│   ├── prisma.js       # Prisma singleton with a test-only override hook
│   ├── tokens.js       # Access/refresh token helpers
│   └── passwords.js    # bcrypt hash/verify
├── middleware/
│   ├── cors.js
│   ├── apiError.js     # JSON 404 + JSON error handler scoped to /api
│   └── requireAuth.js  # Bearer-JWT guard for future protected routes
├── prisma/
│   ├── schema.prisma
│   └── seed.js
├── routes/
│   ├── api/
│   │   ├── auth.js     # login, refresh, logout
│   │   └── index.js
│   ├── index.js        # legacy Jade home
│   └── users.js
└── tests/
    └── auth.api.test.mjs
```

## Notes and next steps

- Rate limiting (e.g. `express-rate-limit`) on `/api/auth/login` is recommended before exposing this publicly.
- The `requireAuth` middleware is ready to guard future business endpoints (`/api/favourites`, `/api/products`, ...).
- The TypeScript migration sketched in [views/AGENTS.md](views/AGENTS.md) is intentionally out of scope for this MVP; the directory layout already mirrors that target so a port can happen incrementally.

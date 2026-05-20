const { PrismaClient } = require('@prisma/client');

const STATE_KEY = Symbol.for('admin-panel-express.prisma');

function state() {
  if (!globalThis[STATE_KEY]) {
    globalThis[STATE_KEY] = { client: null };
  }
  return globalThis[STATE_KEY];
}

function getClient() {
  const s = state();
  if (!s.client) {
    s.client = new PrismaClient();
  }
  return s.client;
}

// Proxy lets us expose the same `prisma.user.findUnique(...)` API while still
// allowing tests to swap the underlying client via `__setForTests` without
// reaching for Vitest's CJS module mocking (which is unreliable here).
const prisma = new Proxy(
  {},
  {
    get(_target, prop) {
      if (prop === '__setForTests') {
        return (mock) => {
          state().client = mock;
        };
      }
      if (prop === '__reset') {
        return () => {
          state().client = null;
        };
      }
      return getClient()[prop];
    },
  },
);

module.exports = prisma;

// Shared test setup: replaces the database and Firebase with in-memory fakes,
// then loads the real Express app. Import this before anything else in a test file.
//
// Run with: npm test   (needs Node 22.3+ for module mocks)

import { mock } from 'node:test';

// ---- Fake Firebase: a token string maps to a Firebase user ----
export const TOKENS = {
  'student-token': { uid: 'uid-student', email: 'student@test.com' },
  'student2-token': { uid: 'uid-student2', email: 'student2@test.com' },
  'teacher-token': { uid: 'uid-teacher', email: 'teacher@test.com' },
  'teacher2-token': { uid: 'uid-teacher2', email: 'teacher2@test.com' },
  'admin-token': { uid: 'uid-admin', email: 'admin@test.com' },
  'newuser-token': { uid: 'uid-new', email: 'new@test.com' },
};

// ---- CodeQuest users (users table rows), keyed by firebase uid ----
export const USERS = {
  'uid-student': { id: 1, email: 'student@test.com', role: 'student' },
  'uid-student2': { id: 2, email: 'student2@test.com', role: 'student' },
  'uid-teacher': { id: 10, email: 'teacher@test.com', role: 'teacher' },
  'uid-teacher2': { id: 11, email: 'teacher2@test.com', role: 'teacher' },
  'uid-admin': { id: 99, email: 'admin@test.com', role: 'admin' },
};

export const auth = (name) => ({ Authorization: `Bearer ${name}-token` });

mock.module('firebase-admin', {
  defaultExport: {
    apps: [{}],
    initializeApp() {},
    credential: { cert() {} },
    auth: () => ({
      verifyIdToken: async (token) => {
        if (!TOKENS[token]) throw new Error('invalid token');
        return TOKENS[token];
      },
    }),
  },
});

// ---- Fake database ----
// Tests register handlers with db.on(pattern, fn). The first handler whose
// pattern matches the SQL (whitespace collapsed) answers the query.
// Unmatched queries return no rows, and every query is logged in db.queries.
export const db = {
  handlers: [],
  queries: [],
  on(pattern, fn) {
    this.handlers.push({ pattern, fn });
  },
  reset() {
    this.handlers = [];
    this.queries = [];
    registerDefaults();
  },
  async run(sql, params = []) {
    const text = sql.replace(/\s+/g, ' ').trim();
    this.queries.push({ sql: text, params });
    for (const { pattern, fn } of this.handlers) {
      const hit = typeof pattern === 'string' ? text.includes(pattern) : pattern.test(text);
      if (hit) return { rowCount: 0, rows: [], ...(await fn(params, text)) };
    }
    return { rows: [], rowCount: 0 };
  },
};

function registerDefaults() {
  db.on('SELECT id, email, role FROM users WHERE firebase_uid = $1', ([uid]) => ({
    rows: USERS[uid] ? [USERS[uid]] : [],
  }));
  db.on(/^(BEGIN|COMMIT|ROLLBACK)$/, () => ({}));
}
registerDefaults();

const fakePool = {
  query: (sql, params) => db.run(sql, params),
  connect: async () => ({ query: (sql, params) => db.run(sql, params), release() {} }),
};

mock.module(new URL('../config/db.js', import.meta.url).href, { defaultExport: fakePool });

process.env.GEMINI_API_KEY = 'test-key';

export const { default: app } = await import('../app.js');

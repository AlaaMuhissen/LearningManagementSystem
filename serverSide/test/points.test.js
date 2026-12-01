import { app, db, auth } from './setup.js';
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';

// In-memory versions of the question, answer, hint_usage, points_award and student tables
const QUESTIONS = {
  1: { id: 1, reward: 10, level: 1 },
  2: { id: 2, reward: 10, level: 2 },
  3: { id: 3, reward: 10, level: 3 },
  4: { id: 4, reward: 10, level: 3 },
};
const ANSWERS = {
  2: [{ id: 21, value: '<h1>' }, { id: 22, value: 'Hello' }],
  3: [{ id: 31, value: '<h1>Hello</h1>' }, { id: 32, value: "<p class='intro'>" }],
  4: [],
};
let awarded;
let total;
let hintsUsedOn;

beforeEach(() => {
  db.reset();
  awarded = new Set();
  total = 100;
  hintsUsedOn = new Set();

  db.on('SELECT id, reward, level FROM question', ([id]) => ({
    rows: QUESTIONS[id] ? [QUESTIONS[id]] : [],
  }));
  db.on('SELECT id, value FROM answer WHERE question_id', ([id]) => ({ rows: ANSWERS[id] || [] }));
  db.on('SELECT 1 FROM hint_usage', ([, questionId]) => ({
    rows: hintsUsedOn.has(questionId) ? [{}] : [],
  }));
  db.on('INSERT INTO points_award', ([userId, type, sourceId]) => {
    const key = `${userId}:${type}:${sourceId}`;
    if (awarded.has(key)) return { rowCount: 0 };
    awarded.add(key);
    return { rowCount: 1 };
  });
  db.on('UPDATE student SET "Points"', ([points]) => {
    total += points;
    return { rows: [{ Points: total }] };
  });
  db.on('SELECT "Points" FROM student', () => ({ rows: [{ Points: total }] }));
});

const complete = (body) =>
  request(app).post('/api/progress/completeQuestion').set(auth('student')).send(body);

test('there is no endpoint that lets the client set points', async () => {
  const res = await request(app)
    .put('/api/user/updateStudentPoints/1')
    .set(auth('student'))
    .send({ points: 99999 });
  assert.equal(res.status, 404);
});

test('a question pays its database reward once', async () => {
  const first = await complete({ question_id: 1, points: 5000 });
  assert.deepEqual(first.body, { awarded: 10, total: 110 });

  const again = await complete({ question_id: 1 });
  assert.deepEqual(again.body, { awarded: 0, total: 110 });
});

test('level 2 needs exactly the right blocks', async () => {
  assert.equal((await complete({ question_id: 2, answer_ids: [21] })).status, 400);
  assert.equal((await complete({ question_id: 2, answer_ids: [21, 21] })).status, 400);
  assert.equal((await complete({ question_id: 2, answer_ids: [21, 23] })).status, 400);

  const ok = await complete({ question_id: 2, answer_ids: [22, 21] });
  assert.equal(ok.status, 200);
  assert.equal(ok.body.awarded, 10);
});

test('level 3 code must contain every stored answer snippet', async () => {
  const missing = await complete({ question_id: 3, code: '<h1>Hello</h1> and a lot more text here to be long' });
  assert.equal(missing.status, 400);

  // Different spacing, case and quote style still count
  const ok = await complete({ question_id: 3, code: '<H1> Hello </H1>\n<p class="intro">Welcome</p>' });
  assert.equal(ok.status, 200);
  assert.equal(ok.body.awarded, 10);
});

test('level 3 questions without answer snippets fall back to the length rule', async () => {
  assert.equal((await complete({ question_id: 4, code: 'too short' })).status, 400);
  const ok = await complete({ question_id: 4, code: '<section><h2>About me</h2><p>I like code</p></section>' });
  assert.equal(ok.status, 200);
});

test('using the hint gives 70% of the reward', async () => {
  hintsUsedOn.add(1);
  const res = await complete({ question_id: 1 });
  assert.equal(res.body.awarded, 7);
});

test('unknown questions and missing ids are rejected', async () => {
  assert.equal((await complete({ question_id: 999 })).status, 404);
  assert.equal((await complete({})).status, 400);
});

test('completing a question needs a login', async () => {
  const res = await request(app).post('/api/progress/completeQuestion').send({ question_id: 1 });
  assert.equal(res.status, 401);
});

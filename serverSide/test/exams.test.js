import { app, db, auth } from './setup.js';
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';

// Assignment 1 belongs to student 1 (exam 3, which contains exercise 4).
// Exercise 4 is a level 1 exercise whose correct order is "<h1>", "Hi".
let savedAnswers;

beforeEach(() => {
  db.reset();
  savedAnswers = [];

  db.on('SELECT student_id AS owner FROM exam_assignment WHERE id = $1', ([id]) => ({
    rows: String(id) === '1' ? [{ owner: 1 }] : [],
  }));
  db.on('SELECT 1 FROM exam_assignment ea JOIN teacher_exam_exercise', ([, exerciseId]) => ({
    rows: String(exerciseId) === '4' ? [{}] : [],
  }));
  db.on('FROM teacher_exercise te LEFT JOIN teacher_exercise_block', () => ({
    rows: [{
      level: 1, language: 'html', reward: 8,
      blocks: [{ id: 1, value: '<h1>' }, { id: 2, value: 'Hi' }],
    }],
  }));
  db.on('INSERT INTO exam_student_answer', (p) => {
    savedAnswers.push(p[3]);
    return {};
  });
  db.on('SELECT 1 FROM hint_usage', () => ({ rows: [] }));
  db.on('INSERT INTO points_award', () => ({ rowCount: 1 }));
  db.on('UPDATE student SET "Points"', () => ({ rows: [{ Points: 58 }] }));
  db.on('SELECT COUNT(*)::int AS score FROM exam_student_answer', () => ({
    rows: [{ score: savedAnswers.filter(Boolean).length }],
  }));
});

const right = JSON.stringify([{ value: '<h1>' }, { value: 'Hi' }]);
const wrong = JSON.stringify([{ value: 'Hi' }, { value: '<h1>' }]);
const submit = (who, body) =>
  request(app).post('/api/teacher/submitAnswer').set(auth(who)).send(body);

test("a student cannot submit answers to someone else's exam", async () => {
  const res = await submit('student2', { assignment_id: 1, exercise_id: 4, answer: right });
  assert.equal(res.status, 403);
});

test('an exercise that is not in the exam is rejected', async () => {
  const res = await submit('student', { assignment_id: 1, exercise_id: 5, answer: right });
  assert.equal(res.status, 400);
});

test('the server grades the answer and ignores is_correct from the client', async () => {
  const cheat = await submit('student', { assignment_id: 1, exercise_id: 4, answer: wrong, is_correct: true });
  assert.equal(cheat.body.is_correct, false);

  const honest = await submit('student', { assignment_id: 1, exercise_id: 4, answer: right, is_correct: false });
  assert.equal(honest.body.is_correct, true);
  assert.equal(honest.body.awarded, 8);
  assert.equal(honest.body.total, 58);
});

test('a skipped exercise is never marked correct', async () => {
  const res = await submit('student', { assignment_id: 1, exercise_id: 4, answer: right, skipped: true });
  assert.equal(res.body.is_correct, false);
});

test('the exam score is counted on the server', async () => {
  await submit('student', { assignment_id: 1, exercise_id: 4, answer: right });
  const res = await request(app)
    .put('/api/teacher/completeExam/1')
    .set(auth('student'))
    .send({ score: 100 });
  assert.equal(res.status, 200);
  assert.equal(res.body.score, 1);
});

test('students do not receive the answer key, and only see exams assigned to them', async () => {
  db.on('SELECT EXISTS', (params) => ({
    rows: [{ is_owner: false, is_assigned: String(params[1]) === '1' }],
  }));
  const blocks = Array.from({ length: 8 }, (_, i) => ({ id: i + 1, value: `line ${i + 1}` }));
  db.on('FROM teacher_exam_exercise tee JOIN teacher_exercise', () => ({
    rows: [{ id: 4, question_text: 'q', expected_output: '<h1>Hi</h1>', test_cases: '["x"]', blocks }],
  }));

  const assigned = await request(app).get('/api/teacher/examExercises/3').set(auth('student'));
  assert.equal(assigned.status, 200);
  assert.equal(assigned.body[0].expected_output, undefined);
  assert.equal(assigned.body[0].test_cases, undefined);

  // Same blocks, but ids are not the stored ones and the order is not a giveaway
  const sent = assigned.body[0].blocks;
  assert.deepEqual(sent.map((b) => b.value).sort(), blocks.map((b) => b.value).sort());
  assert.ok(sent.every((b) => typeof b.id === 'string' && !blocks.some((o) => String(o.id) === b.id)));
  let sameOrder = 0;
  for (let i = 0; i < 20; i++) {
    const again = await request(app).get('/api/teacher/examExercises/3').set(auth('student'));
    if (again.body[0].blocks.map((b) => b.value).join() === blocks.map((b) => b.value).join()) sameOrder++;
  }
  assert.ok(sameOrder < 3, 'blocks should come back shuffled');

  const notAssigned = await request(app).get('/api/teacher/examExercises/3').set(auth('student2'));
  assert.equal(notAssigned.status, 403);
});

test('grading uses slot order, so filling slots in any order works', async () => {
  // The client now sends blocks in slot order with text only; ids are irrelevant
  const res = await submit('student', {
    assignment_id: 1, exercise_id: 4, answer: JSON.stringify([{ value: '<h1>' }, { value: 'Hi' }]),
  });
  assert.equal(res.body.is_correct, true);
});

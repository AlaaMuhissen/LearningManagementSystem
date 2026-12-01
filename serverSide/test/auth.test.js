import { app, db, auth } from './setup.js';
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';

beforeEach(() => db.reset());

test('requests without a token are rejected', async () => {
  const res = await request(app).get('/api/user/getStudentPoints/1');
  assert.equal(res.status, 401);
});

test('an invalid token is rejected', async () => {
  const res = await request(app)
    .get('/api/user/getStudentPoints/1')
    .set({ Authorization: 'Bearer forged' });
  assert.equal(res.status, 401);
});

test('a valid login with no CodeQuest account is rejected', async () => {
  const res = await request(app).get('/api/user/getStudentPoints/1').set(auth('newuser'));
  assert.equal(res.status, 403);
});

test('a student can read their own points', async () => {
  db.on('SELECT "Points" FROM student', () => ({ rows: [{ Points: 40 }] }));
  const res = await request(app).get('/api/user/getStudentPoints/1').set(auth('student'));
  assert.equal(res.status, 200);
  assert.equal(res.body.points, 40);
});

test("a student cannot read another student's points or profile", async () => {
  for (const path of ['/api/user/getStudentPoints/2', '/api/user/fetchUserProfile/2']) {
    const res = await request(app).get(path).set(auth('student'));
    assert.equal(res.status, 403, path);
  }
});

test("a student cannot read another student's progress", async () => {
  const res = await request(app)
    .get('/api/progress/getTopicProgress/2/1/1')
    .set(auth('student'));
  assert.equal(res.status, 403);
});

test("a student cannot update someone else's progress through the body", async () => {
  const res = await request(app)
    .put('/api/progress/updateProgress')
    .set(auth('student'))
    .send({ student_id: 2, syllabus_id: 1, language_id: 1, topic_name: 'x', level: 1 });
  assert.equal(res.status, 403);
});

test('a student cannot use teacher routes', async () => {
  const res = await request(app).get('/api/teacher/students/10').set(auth('student'));
  assert.equal(res.status, 403);
});

test("a teacher cannot read another teacher's class", async () => {
  const res = await request(app).get('/api/teacher/students/11').set(auth('teacher'));
  assert.equal(res.status, 403);
});

test("a teacher can only delete their own exam", async () => {
  db.on('SELECT teacher_id AS owner FROM teacher_exam WHERE id = $1', ([id]) => ({
    rows: id === '5' ? [{ owner: 10 }] : [],
  }));

  const notMine = await request(app).delete('/api/teacher/exams/5').set(auth('teacher2'));
  assert.equal(notMine.status, 403);

  const missing = await request(app).delete('/api/teacher/exams/6').set(auth('teacher'));
  assert.equal(missing.status, 404);

  const mine = await request(app).delete('/api/teacher/exams/5').set(auth('teacher'));
  assert.equal(mine.status, 200);
  assert.ok(db.queries.some((q) => q.sql.startsWith('DELETE FROM teacher_exam')));
});

test('new exercises belong to the logged-in teacher, not the teacher_id in the body', async () => {
  db.on('INSERT INTO teacher_exercise', () => ({ rows: [{ id: 3 }] }));
  const res = await request(app)
    .post('/api/teacher/exercises')
    .set(auth('teacher'))
    .send({ teacher_id: 11, question_text: 'q', level: 1, language: 'html', blocks: [] });
  assert.equal(res.status, 201);
  const insert = db.queries.find((q) => q.sql.startsWith('INSERT INTO teacher_exercise'));
  assert.equal(insert.params[0], 10);
});

test('publishing skips students who are not in the teacher class', async () => {
  db.on('SELECT teacher_id AS owner FROM teacher_exercise', () => ({ rows: [{ owner: 10 }] }));
  db.on('FROM teacher_student WHERE teacher_id', () => ({ rows: [{ student_id: 1 }] }));
  await request(app)
    .put('/api/teacher/exercises/3/publish')
    .set(auth('teacher'))
    .send({ student_ids: [1, 2] })
    .expect(200);
  const inserts = db.queries.filter((q) => q.sql.startsWith('INSERT INTO exercise_assignment'));
  assert.deepEqual(inserts.map((q) => q.params[1]), [1]);
});

test('only admins can delete accounts', async () => {
  const asTeacher = await request(app).delete('/api/user/deleteStudent/student@test.com').set(auth('teacher'));
  assert.equal(asTeacher.status, 403);

  db.on('SELECT s.id, s.user_id FROM student s', () => ({ rows: [{ id: 5, user_id: 1 }] }));
  const asAdmin = await request(app).delete('/api/user/deleteStudent/student@test.com').set(auth('admin'));
  assert.equal(asAdmin.status, 200);
});

test('the old unprotected /api/students routes no longer exist', async () => {
  const res = await request(app).delete('/api/students/deleteStudent/student@test.com');
  assert.equal(res.status, 404);
});

test('you can only look up the account for your own email', async () => {
  const other = await request(app).get('/api/user/getStudent/student2@test.com').set(auth('student'));
  assert.equal(other.status, 403);

  db.on('SELECT * FROM users WHERE LOWER(email)', () => ({
    rows: [{ id: 1, email: 'student@test.com', role: 'student', password: 'firebase-auth' }],
  }));
  const own = await request(app).get('/api/user/getStudent/student@test.com').set(auth('student'));
  assert.equal(own.status, 200);
  assert.equal(own.body.password, undefined, 'password column must not be sent');
});

test('signup uses the email and uid from the token and ignores role in the body', async () => {
  db.on('SELECT id FROM syllabus', () => ({ rows: [{ id: 1 }] }));
  db.on('INSERT INTO users', () => ({ rows: [{ id: 50 }] }));
  const res = await request(app)
    .post('/api/user/addNewStudent')
    .set(auth('newuser'))
    .send({ username: 'n', email: 'victim@test.com', role: 'admin' });
  assert.equal(res.status, 201);
  const insert = db.queries.find((q) => q.sql.startsWith('INSERT INTO users'));
  assert.equal(insert.params[2], 'new@test.com');
  assert.equal(insert.params[5], 'uid-new');
  assert.ok(!insert.sql.includes('role'));
});

test('profile updates keep the verified Firebase email', async () => {
  db.on('UPDATE users SET username', () => ({ rowCount: 1 }));
  await request(app)
    .put('/api/user/updateStudentDetails/1')
    .set(auth('student'))
    .send({ username: 'me', email: 'teacher@test.com' })
    .expect(200);
  const update = db.queries.find((q) => q.sql.startsWith('UPDATE users SET username'));
  assert.equal(update.params[1], 'student@test.com');
});

test('AI routes need a login', async () => {
  const res = await request(app).post('/api/ai/chat').send({ message: 'hi' });
  assert.equal(res.status, 401);
});

import { app, db, auth } from './setup.js';
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import request from 'supertest';
import { passedMissions, SITE_MISSIONS } from '../services/siteMissions.js';

// In-memory student_site, points_award and student tables
let sites;
let awarded;
let total;

beforeEach(() => {
  db.reset();
  sites = {};
  awarded = new Map(); // `${userId}:${missionId}` -> points
  total = 100;

  db.on('SELECT mode, blocks, html, css, updated_at FROM student_site', ([userId]) => ({
    rows: sites[userId] ? [sites[userId]] : [],
  }));
  db.on('INSERT INTO student_site', ([userId, mode, blocks, html, css]) => {
    sites[userId] = { mode, blocks: JSON.parse(blocks), html, css, updated_at: 'now' };
    return { rows: [{ updated_at: 'now' }] };
  });
  db.on("SELECT source_id FROM points_award WHERE user_id = $1 AND source_type = 'site_mission'", ([userId]) => ({
    rows: [...awarded.keys()].filter((k) => k.startsWith(`${userId}:`)).map((k) => ({ source_id: Number(k.split(':')[1]) })),
  }));
  db.on('INSERT INTO points_award', ([userId, type, sourceId, points]) => {
    assert.equal(type, 'site_mission');
    const key = `${userId}:${sourceId}`;
    if (awarded.has(key)) return { rowCount: 0 };
    awarded.set(key, points);
    return { rowCount: 1 };
  });
  db.on('UPDATE student SET "Points"', ([points]) => {
    total += points;
    return { rows: [{ Points: total }] };
  });
  db.on('SELECT "Points" FROM student', () => ({ rows: [{ Points: total }] }));
});

const FULL_PAGE = {
  html: `<h1>Lina's page</h1>
<p>I am twelve and I love cats</p>
<div class="stickers"><span class="sticker">🐱</span><span class="sticker">🌈</span><span class="sticker">⚽</span></div>
<ul><li>Cats</li><li>Pizza</li><li>Football</li></ul>
<button>Say hi</button>`,
  css: `body { background-color: #fef3c7; }
p { color: purple; }`,
};

test('mission checks: a full page passes all seven', () => {
  assert.deepEqual(passedMissions(FULL_PAGE), [1, 2, 3, 4, 5, 6, 7]);
});

test('mission checks: an empty page passes none', () => {
  assert.deepEqual(passedMissions({ html: '', css: '' }), []);
});

test('mission checks: near misses do not count', () => {
  const page = {
    html: `<h1>   </h1>
<p>Too short here</p>
<span class="sticker">🐱</span><span class="sticker">🌈</span>
<ul><li>One</li><li>Two</li></ul>
<button></button>
<!-- <h1>Hidden in a comment</h1> -->`,
    css: `body { background-color: white; }
.text p { }
/* p { color: red; } */`,
  };
  assert.deepEqual(passedMissions(page), []);
});

test('mission checks: background shorthand and ordered lists count', () => {
  const page = {
    html: '<ol><li>a</li><li>b</li><li>c</li></ol>',
    css: 'body{background:linear-gradient(red, blue)}',
  };
  assert.deepEqual(passedMissions(page), [3, 5]);
});

test('the client and server mission files are identical', () => {
  const server = readFileSync(new URL('../services/siteMissions.js', import.meta.url), 'utf8');
  const client = readFileSync(
    new URL('../../clientSide/src/Components/WebsiteBuilder/siteMissions.js', import.meta.url),
    'utf8'
  );
  assert.equal(client, server);
});

test('saving needs a login', async () => {
  const res = await request(app).put('/api/site/me').send({ mode: 'blocks', blocks: {}, ...FULL_PAGE });
  assert.equal(res.status, 401);
});

test('saving checks the body', async () => {
  const bad = [
    { mode: 'other', blocks: {}, html: '', css: '' },
    { mode: 'code', blocks: {}, html: 5, css: '' },
    { mode: 'code', blocks: [], html: '', css: '' },
  ];
  for (const body of bad) {
    const res = await request(app).put('/api/site/me').set(auth('student')).send(body);
    assert.equal(res.status, 400);
  }
  const big = await request(app)
    .put('/api/site/me')
    .set(auth('student'))
    .send({ mode: 'code', blocks: {}, html: 'x'.repeat(61_000), css: '' });
  assert.equal(big.status, 413);
});

test('saving a page gives XP once per mission', async () => {
  const first = await request(app)
    .put('/api/site/me')
    .set(auth('student'))
    .send({ mode: 'code', blocks: { theme: {}, blocks: [] }, ...FULL_PAGE });
  assert.equal(first.status, 200);
  const xp = SITE_MISSIONS.reduce((sum, m) => sum + m.xp, 0);
  assert.equal(first.body.newlyCompleted.length, 7);
  assert.equal(first.body.total, 100 + xp);
  assert.deepEqual(first.body.missions.sort(), [1, 2, 3, 4, 5, 6, 7]);

  const again = await request(app)
    .put('/api/site/me')
    .set(auth('student'))
    .send({ mode: 'code', blocks: {}, ...FULL_PAGE });
  assert.equal(again.body.newlyCompleted.length, 0);
  assert.equal(again.body.total, 100 + xp);

  const mine = await request(app).get('/api/site/me').set(auth('student'));
  assert.equal(mine.body.site.html, FULL_PAGE.html);
  assert.equal(mine.body.missions.length, 7);
});

test('each student only sees their own page', async () => {
  await request(app).put('/api/site/me').set(auth('student')).send({ mode: 'code', blocks: {}, ...FULL_PAGE });
  const other = await request(app).get('/api/site/me').set(auth('student2'));
  assert.equal(other.body.site, null);
});

test('teachers get no XP for their own test page', async () => {
  const res = await request(app)
    .put('/api/site/me')
    .set(auth('teacher'))
    .send({ mode: 'code', blocks: {}, ...FULL_PAGE });
  assert.equal(res.status, 200);
  assert.equal(res.body.newlyCompleted.length, 0);
  assert.equal(awarded.size, 0);
});

test('class sites: only that teacher, and not students', async () => {
  db.on('FROM teacher_student ts JOIN users u ON u.id = ts.student_id LEFT JOIN student_site', ([teacherId]) => ({
    rows: teacherId === '10' ? [{ id: 1, username: 'Lina', html: '<h1>Hi</h1>', css: '', missions_done: 1 }] : [],
  }));
  const ok = await request(app).get('/api/site/class/10').set(auth('teacher'));
  assert.equal(ok.status, 200);
  assert.equal(ok.body.sites[0].username, 'Lina');
  assert.equal(ok.body.missionCount, 7);

  const otherTeacher = await request(app).get('/api/site/class/10').set(auth('teacher2'));
  assert.equal(otherTeacher.status, 403);
  const student = await request(app).get('/api/site/class/10').set(auth('student'));
  assert.equal(student.status, 403);
});

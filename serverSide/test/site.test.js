import { app, db, auth } from './setup.js';
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import request from 'supertest';
import { passedMissions, SITE_MISSIONS, level2Unlocked } from '../services/siteMissions.js';

// Must match PUBLIC_SITE_CSP in controller/site.js. (Importing the controller
// here would load the real database module before setup.js mocks it.)
const PUBLIC_SITE_CSP = "sandbox allow-scripts allow-modals; default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'";

// Test users from setup.js: student id 1, student2 id 2, teacher id 10, teacher2 id 11
let sites;     // user_id -> student_site row
let awarded;   // `${userId}:${missionId}` -> points
let classes;   // [teacherId, studentId]
let total;

beforeEach(() => {
  db.reset();
  sites = {};
  awarded = new Map();
  classes = [[10, 1]];
  total = 100;

  db.on('SELECT mode, blocks, html, css, js, updated_at, slug, live_at, review_at FROM student_site', ([userId]) => ({
    rows: sites[userId] ? [sites[userId]] : [],
  }));
  db.on('INSERT INTO student_site', ([userId, mode, blocks, html, css, js]) => {
    sites[userId] = { ...(sites[userId] || {}), user_id: userId, mode, blocks: JSON.parse(blocks), html, css, js, updated_at: 'now' };
    return { rows: [{ updated_at: 'now' }] };
  });
  db.on('SET slug = $2, review_html = html', ([userId, slug]) => {
    const row = sites[userId];
    if (!row) return { rows: [] };
    if (Object.values(sites).some((s) => s.user_id !== userId && s.slug === slug)) {
      const err = new Error('duplicate key');
      err.code = '23505';
      throw err;
    }
    Object.assign(row, { slug, review_html: row.html, review_css: row.css, review_js: row.js, review_at: 'now' });
    return { rows: [{ slug, review_at: 'now', live_at: row.live_at || null }] };
  });
  db.on('SET live_html = review_html', ([userId]) => {
    const row = sites[userId];
    if (!row?.review_at) return { rows: [] };
    Object.assign(row, { live_html: row.review_html, live_css: row.review_css, live_js: row.review_js, live_at: 'now', review_html: null, review_css: null, review_js: null, review_at: null });
    return { rows: [{ slug: row.slug, live_at: 'now', review_at: null }] };
  });
  db.on('SET live_html = NULL, live_css = NULL, live_js = NULL, live_at = NULL, review_html', ([userId]) => {
    if (sites[userId]) Object.assign(sites[userId], { live_at: null, live_html: null, review_at: null });
    return { rows: [] };
  });
  db.on('SET review_html = NULL', ([userId]) => {
    const row = sites[userId];
    if (!row?.review_at) return { rows: [] };
    Object.assign(row, { review_html: null, review_at: null });
    return { rows: [{ slug: row.slug, live_at: row.live_at || null, review_at: null }] };
  });
  db.on('SET live_html = NULL', ([userId]) => {
    const row = sites[userId];
    if (!row?.live_at) return { rows: [] };
    Object.assign(row, { live_html: null, live_at: null });
    return { rows: [{ slug: row.slug, live_at: null, review_at: row.review_at || null }] };
  });
  db.on('SELECT slug, live_html, live_css, live_js FROM student_site WHERE slug = $1', ([slug]) => ({
    rows: Object.values(sites).filter((s) => s.slug === slug && s.live_at),
  }));
  db.on('SELECT 1 FROM teacher_student WHERE student_id = $1', ([studentId]) => ({
    rows: classes.some(([, s]) => s === studentId) ? [{}] : [],
  }));
  db.on('SELECT 1 FROM teacher_student WHERE teacher_id = $1 AND student_id = $2', ([t, s]) => ({
    rows: classes.some(([tt, ss]) => tt === t && ss === s) ? [{}] : [],
  }));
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

const LEVEL1_PAGE = {
  html: `<h1>Lina's page</h1>
<p>I am twelve and I love cats</p>
<div class="stickers"><span class="sticker">🐱</span><span class="sticker">🌈</span><span class="sticker">⚽</span></div>
<ul><li>Cats</li><li>Pizza</li><li>Football</li></ul>
<button>Say hi</button>`,
  css: `body { background-color: #fef3c7; }
p { color: purple; }`,
  js: '',
};

const LEVEL2_JS = `const title = document.querySelector('h1');
let clicks = 0;
const colors = ['gold', 'pink', 'skyblue'];

function surprise() {
  const pick = colors[Math.floor(Math.random() * colors.length)];
  document.body.style.backgroundColor = pick;
}

document.querySelector('button').addEventListener('click', () => {
  clicks++;
  title.textContent = 'Clicked ' + clicks + ' times';
  if (clicks === 5) {
    surprise();
  }
});`;

const save = (who, page) =>
  request(app).put('/api/site/me').set(auth(who)).send({ mode: 'code', blocks: {}, ...page });

// ---------- Mission checks ----------

test('level 1: a full page passes all seven', () => {
  assert.deepEqual(passedMissions(LEVEL1_PAGE), [1, 2, 3, 4, 5, 6, 7]);
});

test('level 1: an empty page passes none', () => {
  assert.deepEqual(passedMissions({ html: '', css: '', js: '' }), []);
});

test('level 1: near misses do not count', () => {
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
    js: '',
  };
  assert.deepEqual(passedMissions(page), []);
});

test('level 1: background shorthand and ordered lists count', () => {
  const page = { html: '<ol><li>a</li><li>b</li><li>c</li></ol>', css: 'body{background:linear-gradient(red, blue)}', js: '' };
  assert.deepEqual(passedMissions(page), [3, 5]);
});

test('level 2: a full script passes all six', () => {
  assert.deepEqual(passedMissions({ html: '', css: '', js: LEVEL2_JS }), [8, 9, 10, 11, 12, 13]);
});

test('level 2: other ways of writing it count too', () => {
  const html = '<button onclick="grow()">Grow</button>';
  const js = `var size = 10;
const grow = () => {
  size += 5;
  document.querySelector('h1').classList.toggle('big');
};`;
  assert.deepEqual(passedMissions({ html, css: '', js }), [6, 8, 9, 10, 12]);
});

test('level 2: comments, comparisons and unused functions do not count', () => {
  const js = `// document.body.addEventListener('click', go)
/* if (x) { Math.random() } */
let n = 0;
const same = n == 2;
console.log(title.textContent == 'hi');
function neverUsed() {}
const url = 'https://example.com'; // if (a) {}`;
  assert.deepEqual(passedMissions({ html: '', css: '', js }), []);
});

test('level 2 opens only after all of level 1', () => {
  assert.equal(level2Unlocked([1, 2, 3, 4, 5, 6]), false);
  assert.equal(level2Unlocked([1, 2, 3, 4, 5, 6, 7, 9]), true);
});

test('the client and server mission files are identical', () => {
  const server = readFileSync(new URL('../services/siteMissions.js', import.meta.url), 'utf8');
  const client = readFileSync(
    new URL('../../clientSide/src/Components/WebsiteBuilder/siteMissions.js', import.meta.url),
    'utf8'
  );
  assert.equal(client, server);
});

// ---------- Saving and XP ----------

test('saving needs a login', async () => {
  const res = await request(app).put('/api/site/me').send({ mode: 'blocks', blocks: {}, ...LEVEL1_PAGE });
  assert.equal(res.status, 401);
});

test('saving checks the body', async () => {
  const bad = [
    { mode: 'other', blocks: {}, html: '', css: '' },
    { mode: 'code', blocks: {}, html: 5, css: '' },
    { mode: 'code', blocks: {}, html: '', css: '', js: 7 },
    { mode: 'code', blocks: [], html: '', css: '' },
  ];
  for (const body of bad) {
    const res = await request(app).put('/api/site/me').set(auth('student')).send(body);
    assert.equal(res.status, 400);
  }
  const big = await save('student', { html: 'x'.repeat(30_000), css: '', js: 'y'.repeat(31_000) });
  assert.equal(big.status, 413);
});

test('old clients without js still save', async () => {
  const res = await request(app).put('/api/site/me').set(auth('student')).send({ mode: 'blocks', blocks: {}, html: '<h1>Hi</h1>', css: '' });
  assert.equal(res.status, 200);
  assert.equal(sites[1].js, '');
});

test('level 1 XP is given once per mission', async () => {
  const first = await save('student', LEVEL1_PAGE);
  assert.equal(first.status, 200);
  assert.equal(first.body.newlyCompleted.length, 7);
  assert.equal(first.body.total, 100 + 80);

  const again = await save('student', LEVEL1_PAGE);
  assert.equal(again.body.newlyCompleted.length, 0);
  assert.equal(again.body.total, 180);
});

test('level 2 missions give no XP while level 1 is unfinished', async () => {
  const res = await save('student', { html: '<h1>Hi</h1>', css: '', js: LEVEL2_JS });
  assert.deepEqual(res.body.newlyCompleted.map((m) => m.id), [1]);
  assert.ok(![...awarded.keys()].some((k) => Number(k.split(':')[1]) >= 8));
});

test('finishing level 1 and writing JS in the same save gives both', async () => {
  const res = await save('student', { ...LEVEL1_PAGE, js: LEVEL2_JS });
  assert.equal(res.body.newlyCompleted.length, 13);
  const xp = SITE_MISSIONS.reduce((sum, m) => sum + m.xp, 0);
  assert.equal(res.body.total, 100 + xp);
});

test('each student only sees their own page', async () => {
  await save('student', LEVEL1_PAGE);
  const other = await request(app).get('/api/site/me').set(auth('student2'));
  assert.equal(other.body.site, null);
  assert.equal(other.body.publish.hasTeacher, false);
});

test('teachers get no XP for their own test page', async () => {
  const res = await save('teacher', LEVEL1_PAGE);
  assert.equal(res.status, 200);
  assert.equal(res.body.newlyCompleted.length, 0);
  assert.equal(awarded.size, 0);
});

// ---------- Publishing ----------

const publish = (who, slug) => request(app).post('/api/site/me/publish').set(auth(who)).send({ slug });
const review = (who, studentId, action) =>
  request(app).post(`/api/site/review/${studentId}`).set(auth(who)).send({ action });

test('publishing needs level 1 done and a teacher', async () => {
  await save('student', { html: '<h1>Hi</h1>', css: '', js: '' });
  assert.equal((await publish('student', 'lina-cats')).status, 403);

  await save('student2', LEVEL1_PAGE);
  const noTeacher = await publish('student2', 'omar-space');
  assert.equal(noTeacher.status, 409);
  assert.match(noTeacher.body.message, /teacher/);

  assert.equal((await publish('teacher', 'teacher-site')).status, 403);
});

test('publish names are checked', async () => {
  await save('student', LEVEL1_PAGE);
  for (const slug of ['ab', 'Has Space', 'under_score', '-dash', 'dash-', 'a--b', 'x'.repeat(31), 'admin']) {
    const res = await publish('student', slug);
    assert.ok([400, 409].includes(res.status), `${slug} -> ${res.status}`);
  }
  assert.equal((await publish('student', 'Lina-Cats')).body.slug, 'lina-cats');
});

test('a taken name is refused', async () => {
  sites[2] = { user_id: 2, slug: 'lina-cats' };
  await save('student', LEVEL1_PAGE);
  const res = await publish('student', 'lina-cats');
  assert.equal(res.status, 409);
  assert.match(res.body.message, /taken/);
});

test('the full flow: request, teacher approves, page is public and locked down', async () => {
  await save('student', { ...LEVEL1_PAGE, js: LEVEL2_JS });
  const req = await publish('student', 'lina-cats');
  assert.equal(req.status, 200);
  assert.equal(req.body.pending, true);

  // Not public before approval
  assert.equal((await request(app).get('/s/lina-cats')).status, 404);

  // Only the student's own teacher can approve
  assert.equal((await review('teacher2', 1, 'approve')).status, 403);
  assert.equal((await review('student', 1, 'approve')).status, 403);
  const ok = await review('teacher', 1, 'approve');
  assert.equal(ok.status, 200);
  assert.equal(ok.body.live, true);

  const page = await request(app).get('/s/lina-cats');
  assert.equal(page.status, 200);
  assert.match(page.headers['content-type'], /text\/html/);
  assert.equal(page.headers['content-security-policy'], PUBLIC_SITE_CSP);
  assert.match(page.headers['content-security-policy'], /^sandbox allow-scripts allow-modals;/);
  assert.match(page.headers['content-security-policy'], /default-src 'none'/);
  assert.equal(page.headers['x-content-type-options'], 'nosniff');
  assert.match(page.text, /<h1>Lina's page<\/h1>/);
  assert.match(page.text, /addEventListener\('click'/);

  // Later edits are not public until approved again
  await save('student', { ...LEVEL1_PAGE, html: '<h1>Changed</h1>', js: '' });
  assert.match((await request(app).get('/s/lina-cats')).text, /Lina's page/);

  const status = await request(app).get('/api/site/me').set(auth('student'));
  assert.deepEqual(
    { slug: status.body.publish.slug, live: status.body.publish.live, pending: status.body.publish.pending },
    { slug: 'lina-cats', live: true, pending: false }
  );
});

test('a script cannot end the page early', async () => {
  sites[1] = { user_id: 1, slug: 'tricky', live_at: 'now', live_html: '<p>x</p>', live_css: 'p{}</style><h1>x', live_js: "alert('</script><h1>x')" };
  const page = await request(app).get('/s/tricky');
  assert.equal((page.text.match(/<\/script>/g) || []).length, 1);
  assert.equal((page.text.match(/<\/style>/g) || []).length, 1);
});

test('teacher can reject a request and take a live site down; student can unpublish', async () => {
  await save('student', LEVEL1_PAGE);
  await publish('student', 'lina-cats');
  assert.equal((await review('teacher', 1, 'reject')).body.pending, false);
  assert.equal((await review('teacher', 1, 'reject')).status, 404);

  await publish('student', 'lina-cats');
  await review('teacher', 1, 'approve');
  assert.equal((await review('teacher', 1, 'unpublish')).body.live, false);
  assert.equal((await request(app).get('/s/lina-cats')).status, 404);

  await publish('student', 'lina-cats');
  await review('teacher', 1, 'approve');
  await request(app).delete('/api/site/me/publish').set(auth('student'));
  assert.equal((await request(app).get('/s/lina-cats')).status, 404);
});

test('bad review requests', async () => {
  assert.equal((await review('teacher', 1, 'delete-everything')).status, 400);
  assert.equal((await review('teacher', 'abc', 'approve')).status, 400);
});

test('unknown and malformed addresses get the not-found page', async () => {
  for (const path of ['/s/nobody-here', '/s/..%2F..%2Fetc', '/s/A']) {
    const res = await request(app).get(path);
    assert.equal(res.status, 404);
    assert.match(res.text, /not online/);
    assert.equal(res.headers['content-security-policy'], PUBLIC_SITE_CSP);
  }
});

// ---------- Teacher class view ----------

test('class sites: only that teacher, and not students', async () => {
  db.on('FROM teacher_student ts JOIN users u ON u.id = ts.student_id LEFT JOIN student_site', ([teacherId]) => ({
    rows: teacherId === '10' ? [{ id: 1, username: 'Lina', html: '<h1>Hi</h1>', css: '', js: '', missions_done: 1 }] : [],
  }));
  const ok = await request(app).get('/api/site/class/10').set(auth('teacher'));
  assert.equal(ok.status, 200);
  assert.equal(ok.body.sites[0].username, 'Lina');
  assert.equal(ok.body.missionCount, 13);

  assert.equal((await request(app).get('/api/site/class/10').set(auth('teacher2'))).status, 403);
  assert.equal((await request(app).get('/api/site/class/10').set(auth('student'))).status, 403);
});

test('vercel.json sends /s/ pages to the server with the same locked-down policy', () => {
  const vercel = JSON.parse(readFileSync(new URL('../../clientSide/vercel.json', import.meta.url), 'utf8'));
  const rewrites = vercel.rewrites.map((r) => r.source);
  assert.ok(rewrites.indexOf('/s/:slug') !== -1, 'rewrite for /s/:slug');
  assert.ok(rewrites.indexOf('/s/:slug') < rewrites.indexOf('/(.*)'), '/s/ must come before the app catch-all');
  const csp = vercel.headers.find((h) => h.source === '/s/(.*)').headers.find((h) => h.key === 'Content-Security-Policy');
  assert.equal(csp.value, PUBLIC_SITE_CSP);
});

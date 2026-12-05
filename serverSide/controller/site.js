import pool from '../config/db.js';
import { awardPoints } from '../services/points.js';
import { SITE_MISSIONS, passedMissions, level2Unlocked } from '../services/siteMissions.js';

// Limits keep one page from filling the database
const MAX_CODE = 60_000;   // characters of HTML + CSS + JS
const MAX_BLOCKS = 60_000; // characters of block JSON

// Public address names: 3 to 30 lowercase letters, numbers and dashes
export const SLUG_RE = /^[a-z0-9](?:[a-z0-9-]{1,28})[a-z0-9]$/;
const RESERVED_SLUGS = new Set(['admin', 'api', 'app', 'codequest', 'dashboard', 'help', 'login', 'signup', 'support', 'teacher', 'www']);

async function completedMissions(userId) {
  const { rows } = await pool.query(
    `SELECT source_id FROM points_award WHERE user_id = $1 AND source_type = 'site_mission'`,
    [userId]
  );
  return rows.map((r) => r.source_id);
}

async function hasTeacher(studentId) {
  const { rows } = await pool.query(`SELECT 1 FROM teacher_student WHERE student_id = $1 LIMIT 1`, [studentId]);
  return rows.length > 0;
}

/** GET /api/site/me: the logged-in user's page, finished missions and publishing state */
export const getMySite = async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      `SELECT mode, blocks, html, css, js, updated_at, slug, live_at, review_at
       FROM student_site WHERE user_id = $1`,
      [req.user.id]
    );
    const row = rows[0];
    res.json({
      site: row
        ? { mode: row.mode, blocks: row.blocks, html: row.html, css: row.css, js: row.js || '', updated_at: row.updated_at }
        : null,
      missions: await completedMissions(req.user.id),
      publish: {
        slug: row?.slug || null,
        live: !!row?.live_at,
        live_at: row?.live_at || null,
        pending: !!row?.review_at,
        review_at: row?.review_at || null,
        hasTeacher: await hasTeacher(req.user.id),
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * PUT /api/site/me  body: { mode, blocks, html, css, js }
 * Saves the page, then checks the missions on the saved code and gives XP
 * for each mission passed for the first time. Level 2 missions only count
 * once all of Level 1 is done. Students only get XP.
 */
export const saveMySite = async (req, res, next) => {
  const { mode, blocks, html, css } = req.body || {};
  const js = req.body?.js ?? '';

  if (!['blocks', 'code'].includes(mode)) {
    return res.status(400).json({ message: 'mode must be blocks or code' });
  }
  if (typeof html !== 'string' || typeof css !== 'string' || typeof js !== 'string') {
    return res.status(400).json({ message: 'html, css and js must be text' });
  }
  if (blocks === null || typeof blocks !== 'object' || Array.isArray(blocks)) {
    return res.status(400).json({ message: 'blocks must be an object' });
  }
  const blocksJson = JSON.stringify(blocks);
  if (html.length + css.length + js.length > MAX_CODE || blocksJson.length > MAX_BLOCKS) {
    return res.status(413).json({ message: 'Your page is too big to save' });
  }

  try {
    const { rows } = await pool.query(
      `INSERT INTO student_site (user_id, mode, blocks, html, css, js, updated_at)
       VALUES ($1, $2, $3::jsonb, $4, $5, $6, NOW())
       ON CONFLICT (user_id) DO UPDATE
         SET mode = EXCLUDED.mode, blocks = EXCLUDED.blocks, html = EXCLUDED.html,
             css = EXCLUDED.css, js = EXCLUDED.js, updated_at = NOW()
       RETURNING updated_at`,
      [req.user.id, mode, blocksJson, html, css, js]
    );

    const newlyCompleted = [];
    let total;
    if (req.user.role === 'student') {
      const done = await completedMissions(req.user.id);
      // SITE_MISSIONS lists Level 1 first, so finishing Level 1 in this save
      // already opens Level 2 for the same save
      for (const id of passedMissions({ html, css, js })) {
        const mission = SITE_MISSIONS.find((m) => m.id === id);
        if (mission.level === 2 && !level2Unlocked(done)) continue;
        const result = await awardPoints({
          userId: req.user.id,
          sourceType: 'site_mission',
          sourceId: id,
          basePoints: mission.xp,
        });
        total = result.total;
        if (!done.includes(id)) done.push(id);
        if (result.awarded > 0) newlyCompleted.push({ id, awarded: result.awarded });
      }
    }

    res.json({
      updated_at: rows[0]?.updated_at,
      newlyCompleted,
      missions: await completedMissions(req.user.id),
      total,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/site/me/publish  body: { slug }
 * Sends the saved page to the student's teacher. It goes live at /s/<slug>
 * only after the teacher approves it.
 */
export const requestPublish = async (req, res, next) => {
  const slug = String(req.body?.slug || '').trim().toLowerCase();
  if (!SLUG_RE.test(slug) || slug.includes('--')) {
    return res.status(400).json({ message: 'Use 3 to 30 letters, numbers or dashes' });
  }
  if (RESERVED_SLUGS.has(slug)) {
    return res.status(409).json({ message: 'That name is taken. Try another one.' });
  }

  try {
    if (req.user.role !== 'student') {
      return res.status(403).json({ message: 'Only students can publish a website' });
    }
    if (!level2Unlocked(await completedMissions(req.user.id))) {
      return res.status(403).json({ message: 'Finish all Level 1 missions first' });
    }
    if (!(await hasTeacher(req.user.id))) {
      return res.status(409).json({ message: 'Join a teacher first. Your teacher checks your site before it goes online.' });
    }

    let result;
    try {
      result = await pool.query(
        `UPDATE student_site
         SET slug = $2, review_html = html, review_css = css, review_js = js, review_at = NOW()
         WHERE user_id = $1
         RETURNING slug, review_at, live_at`,
        [req.user.id, slug]
      );
    } catch (error) {
      if (error.code === '23505') {
        return res.status(409).json({ message: 'That name is taken. Try another one.' });
      }
      throw error;
    }
    if (!result.rows.length) {
      return res.status(404).json({ message: 'Save your website first' });
    }
    const row = result.rows[0];
    res.json({ slug: row.slug, pending: true, review_at: row.review_at, live: !!row.live_at, live_at: row.live_at });
  } catch (error) {
    next(error);
  }
};

/** DELETE /api/site/me/publish: the student takes their site offline (and cancels any request) */
export const unpublishMySite = async (req, res, next) => {
  try {
    await pool.query(
      `UPDATE student_site
       SET live_html = NULL, live_css = NULL, live_js = NULL, live_at = NULL,
           review_html = NULL, review_css = NULL, review_js = NULL, review_at = NULL
       WHERE user_id = $1`,
      [req.user.id]
    );
    res.json({ live: false, pending: false });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/site/review/:student_id  body: { action: 'approve' | 'reject' | 'unpublish' }
 * A teacher decides on a student's publish request, or takes a live site down.
 */
export const reviewSite = async (req, res, next) => {
  const studentId = Number(req.params.student_id);
  const { action } = req.body || {};
  if (!Number.isInteger(studentId)) return res.status(400).json({ message: 'Bad student id' });
  if (!['approve', 'reject', 'unpublish'].includes(action)) {
    return res.status(400).json({ message: 'action must be approve, reject or unpublish' });
  }

  try {
    if (req.user.role !== 'admin') {
      const { rows } = await pool.query(
        `SELECT 1 FROM teacher_student WHERE teacher_id = $1 AND student_id = $2`,
        [req.user.id, studentId]
      );
      if (!rows.length) return res.status(403).json({ message: 'This student is not in your class' });
    }

    const sql = {
      approve: `UPDATE student_site
                SET live_html = review_html, live_css = review_css, live_js = review_js, live_at = NOW(),
                    review_html = NULL, review_css = NULL, review_js = NULL, review_at = NULL
                WHERE user_id = $1 AND review_at IS NOT NULL
                RETURNING slug, live_at, review_at`,
      reject: `UPDATE student_site
               SET review_html = NULL, review_css = NULL, review_js = NULL, review_at = NULL
               WHERE user_id = $1 AND review_at IS NOT NULL
               RETURNING slug, live_at, review_at`,
      unpublish: `UPDATE student_site
                  SET live_html = NULL, live_css = NULL, live_js = NULL, live_at = NULL
                  WHERE user_id = $1 AND live_at IS NOT NULL
                  RETURNING slug, live_at, review_at`,
    }[action];

    const { rows } = await pool.query(sql, [studentId]);
    if (!rows.length) return res.status(404).json({ message: 'Nothing to do for this student' });
    res.json({ slug: rows[0].slug, live: !!rows[0].live_at, pending: !!rows[0].review_at, live_at: rows[0].live_at });
  } catch (error) {
    next(error);
  }
};

/** GET /api/site/class/:teacher_id: the sites of a teacher's students, with publish requests */
export const getClassSites = async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      `SELECT u.id, u.username, s.html, s.css, s.js, s.updated_at,
              s.slug, s.live_at, s.review_at, s.review_html, s.review_css, s.review_js,
              (SELECT COUNT(*)::int FROM points_award p
                WHERE p.user_id = u.id AND p.source_type = 'site_mission') AS missions_done
       FROM teacher_student ts
       JOIN users u ON u.id = ts.student_id
       LEFT JOIN student_site s ON s.user_id = u.id
       WHERE ts.teacher_id = $1
       ORDER BY s.review_at DESC NULLS LAST, s.updated_at DESC NULLS LAST, u.username`,
      [req.params.teacher_id]
    );
    res.json({ sites: rows, missionCount: SITE_MISSIONS.length });
  } catch (error) {
    next(error);
  }
};

// ---------------- Public hosted pages ----------------

const escapeHtml = (s) =>
  String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/**
 * The page is served in CSP sandbox mode: the browser gives it a unique,
 * empty origin, so its scripts cannot read anything that belongs to the
 * domain (no cookies, no storage, no CodeQuest login), and every outside
 * request is blocked. alert() and prompt() still work.
 */
export const PUBLIC_SITE_CSP = [
  'sandbox allow-scripts allow-modals',
  "default-src 'none'",
  "script-src 'unsafe-inline'",
  "style-src 'unsafe-inline'",
  'img-src data:',
  "base-uri 'none'",
  "form-action 'none'",
].join('; ');

export function publicPage({ slug, html, css, js }) {
  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(slug)}</title>
<style>${String(css || '').replace(/<\/style/gi, '<\\/style')}</style>
</head>
<body>
${html || ''}
<footer style="all: initial; display: block; margin: 40px 0 12px; text-align: center; font: 12px system-ui, sans-serif; color: #888;">Made with CodeQuest ✨</footer>
<script>
${String(js || '').replace(/<\/script/gi, '<\\/script')}
</script>
</body>
</html>`;
}

const notFoundPage = `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Not found</title></head>
<body style="font-family: system-ui, sans-serif; text-align: center; padding: 60px 20px; color: #444;">
<div style="font-size: 56px">🔍</div><h1>This website is not online</h1><p>Check the address, or ask the student to publish it again.</p></body></html>`;

/** GET /s/:slug: a student's approved website, for anyone */
export const servePublicSite = async (req, res, next) => {
  res.set({
    'Content-Security-Policy': PUBLIC_SITE_CSP,
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    'Content-Type': 'text/html; charset=utf-8',
  });

  const slug = String(req.params.slug || '').toLowerCase();
  if (!SLUG_RE.test(slug)) return res.status(404).send(notFoundPage);

  try {
    const { rows } = await pool.query(
      `SELECT slug, live_html, live_css, live_js FROM student_site WHERE slug = $1 AND live_at IS NOT NULL`,
      [slug]
    );
    if (!rows.length) return res.status(404).send(notFoundPage);
    const r = rows[0];
    res.set('Cache-Control', 'public, max-age=60');
    res.send(publicPage({ slug: r.slug, html: r.live_html, css: r.live_css, js: r.live_js }));
  } catch (error) {
    next(error);
  }
};

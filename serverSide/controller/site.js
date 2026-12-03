import pool from '../config/db.js';
import { awardPoints } from '../services/points.js';
import { SITE_MISSIONS, passedMissions } from '../services/siteMissions.js';

// Limits keep one page from filling the database
const MAX_CODE = 60_000;   // characters of HTML + CSS
const MAX_BLOCKS = 60_000; // characters of block JSON

async function completedMissions(userId) {
  const { rows } = await pool.query(
    `SELECT source_id FROM points_award WHERE user_id = $1 AND source_type = 'site_mission'`,
    [userId]
  );
  return rows.map((r) => r.source_id);
}

/** GET /api/site/me: the logged-in user's page and finished missions */
export const getMySite = async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      `SELECT mode, blocks, html, css, updated_at FROM student_site WHERE user_id = $1`,
      [req.user.id]
    );
    res.json({ site: rows[0] || null, missions: await completedMissions(req.user.id) });
  } catch (error) {
    next(error);
  }
};

/**
 * PUT /api/site/me  body: { mode, blocks, html, css }
 * Saves the page, then checks the missions on the saved HTML and CSS and
 * gives XP for each mission passed for the first time. Students only get XP.
 */
export const saveMySite = async (req, res, next) => {
  const { mode, blocks, html, css } = req.body || {};

  if (!['blocks', 'code'].includes(mode)) {
    return res.status(400).json({ message: 'mode must be blocks or code' });
  }
  if (typeof html !== 'string' || typeof css !== 'string') {
    return res.status(400).json({ message: 'html and css must be text' });
  }
  if (blocks === null || typeof blocks !== 'object' || Array.isArray(blocks)) {
    return res.status(400).json({ message: 'blocks must be an object' });
  }
  const blocksJson = JSON.stringify(blocks);
  if (html.length + css.length > MAX_CODE || blocksJson.length > MAX_BLOCKS) {
    return res.status(413).json({ message: 'Your page is too big to save' });
  }

  try {
    const { rows } = await pool.query(
      `INSERT INTO student_site (user_id, mode, blocks, html, css, updated_at)
       VALUES ($1, $2, $3::jsonb, $4, $5, NOW())
       ON CONFLICT (user_id) DO UPDATE
         SET mode = EXCLUDED.mode, blocks = EXCLUDED.blocks,
             html = EXCLUDED.html, css = EXCLUDED.css, updated_at = NOW()
       RETURNING updated_at`,
      [req.user.id, mode, blocksJson, html, css]
    );

    const newlyCompleted = [];
    let total;
    if (req.user.role === 'student') {
      for (const id of passedMissions({ html, css })) {
        const mission = SITE_MISSIONS.find((m) => m.id === id);
        const result = await awardPoints({
          userId: req.user.id,
          sourceType: 'site_mission',
          sourceId: id,
          basePoints: mission.xp,
        });
        total = result.total;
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

/** GET /api/site/class/:teacher_id: the sites of a teacher's students */
export const getClassSites = async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      `SELECT u.id, u.username, s.html, s.css, s.updated_at,
              (SELECT COUNT(*)::int FROM points_award p
                WHERE p.user_id = u.id AND p.source_type = 'site_mission') AS missions_done
       FROM teacher_student ts
       JOIN users u ON u.id = ts.student_id
       LEFT JOIN student_site s ON s.user_id = u.id
       WHERE ts.teacher_id = $1
       ORDER BY s.updated_at DESC NULLS LAST, u.username`,
      [req.params.teacher_id]
    );
    res.json({ sites: rows, missionCount: SITE_MISSIONS.length });
  } catch (error) {
    next(error);
  }
};

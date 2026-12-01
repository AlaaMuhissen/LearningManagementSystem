import pool from '../config/db.js';

// Using a hint lowers the reward to 70%. The HintButton on the client shows the same number.
export const HINT_MULTIPLIER = 0.7;

/**
 * Did this student reveal the hint for this game question / teacher exercise?
 * hint_usage.student_id is users.id.
 */
export async function hintWasUsed(userId, { questionId = null, exerciseId = null }) {
  const { rows } = await pool.query(
    `SELECT 1 FROM hint_usage
     WHERE student_id = $1
       AND (($2::int IS NOT NULL AND question_id = $2) OR ($3::int IS NOT NULL AND exercise_id = $3))
     LIMIT 1`,
    [userId, questionId, exerciseId]
  );
  return rows.length > 0;
}

/**
 * Give a student the reward for one question or teacher exercise, at most once.
 * The amount always comes from the database, never from the client.
 *
 * Returns { awarded, total }: awarded is 0 if this reward was already given.
 */
export async function awardPoints({ userId, sourceType, sourceId, basePoints, hintUsed = false }) {
  const base = Number(basePoints) || 0;
  const points = Math.max(0, Math.floor(hintUsed ? base * HINT_MULTIPLIER : base));

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const { rowCount } = await client.query(
      `INSERT INTO points_award (user_id, source_type, source_id, points)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (user_id, source_type, source_id) DO NOTHING`,
      [userId, sourceType, sourceId, points]
    );

    const isNew = rowCount === 1;
    const { rows } = isNew
      ? await client.query(
          `UPDATE student SET "Points" = COALESCE("Points", 0) + $1
           WHERE user_id = $2 RETURNING "Points"`,
          [points, userId]
        )
      : await client.query(`SELECT "Points" FROM student WHERE user_id = $1`, [userId]);

    await client.query('COMMIT');
    return { awarded: isNew ? points : 0, total: rows[0]?.Points ?? 0 };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

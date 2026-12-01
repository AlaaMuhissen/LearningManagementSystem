import pool from '../../config/db.js';
import { awardPoints, hintWasUsed } from '../../services/points.js';

/**
 * Same rules the game uses on the client today, now enforced on the server:
 *  - Level 1 (guided drag and drop): the UI only accepts the right blocks, so finishing counts.
 *  - Level 2 (build before run): the placed block ids must be exactly the question's answer ids.
 *  - Level 3 (free code): there is no answer key yet, so the code must be substantial (> 30 chars).
 *    This is the weak spot; see the roadmap item on real checks for free coding.
 */
async function isAnswerAccepted(question, { answer_ids, code }) {
  const level = Number(question.level);

  if (level === 1) return true;

  if (level === 2) {
    const { rows } = await pool.query(`SELECT id FROM answer WHERE question_id = $1`, [question.id]);
    const expected = new Set(rows.map((r) => String(r.id)));
    const given = Array.isArray(answer_ids) ? answer_ids.map(String) : [];
    return (
      given.length === expected.size &&
      new Set(given).size === given.length &&
      given.every((id) => expected.has(id))
    );
  }

  return typeof code === 'string' && code.replace(/\s/g, '').length > 30;
}

// POST /api/progress/completeQuestion
// body: { question_id, answer_ids?: number[], code?: string }
// Checks the answer and gives the question's reward once. Returns { awarded, total }.
export const completeQuestion = async (req, res) => {
  const { question_id, answer_ids, code } = req.body;
  if (!question_id) return res.status(400).json({ error: 'question_id is required' });

  try {
    const { rows } = await pool.query(
      `SELECT id, reward, level FROM question WHERE id = $1`,
      [question_id]
    );
    if (rows.length === 0) return res.status(404).json({ error: 'Question not found' });
    const question = rows[0];

    if (!(await isAnswerAccepted(question, { answer_ids, code }))) {
      return res.status(400).json({ error: 'That answer is not correct', awarded: 0 });
    }

    const result = await awardPoints({
      userId: req.user.id,
      sourceType: 'question',
      sourceId: question.id,
      basePoints: question.reward,
      hintUsed: await hintWasUsed(req.user.id, { questionId: question.id }),
    });
    res.status(200).json(result);
  } catch (error) {
    console.error('Error completing question:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

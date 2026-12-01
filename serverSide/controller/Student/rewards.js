import pool from '../../config/db.js';
import { awardPoints, hintWasUsed } from '../../services/points.js';

// Lowercase, unify quote styles and drop all whitespace, so formatting
// differences ("<h1>" vs "< h1 >", 'a' vs "a") don't fail a correct answer.
export const ALTERNATIVE_SEPARATOR = ' || ';

export const normalizeCode = (s) =>
  String(s).toLowerCase().replace(/['`]/g, '"').replace(/\s+/g, '');

/**
 * Same rules the game uses on the client, enforced on the server:
 *  - Level 1 (guided drag and drop): the UI only accepts the right blocks, so finishing counts.
 *  - Level 2 (build before run): the placed block ids must be exactly the question's answer ids.
 *  - Level 3 (free code): the code must contain every answer snippet stored for the question.
 *    One answer row can list alternatives separated by " || " (spaces around the bars):
 *    "new Set( || .filter(" passes if the code contains either one.
 *    Questions with no stored answer snippets fall back to "code is substantial" (> 30 chars).
 */
async function isAnswerAccepted(question, { answer_ids, code }) {
  const level = Number(question.level);

  if (level === 1) return true;

  const { rows } = await pool.query(`SELECT id, value FROM answer WHERE question_id = $1`, [question.id]);

  if (level === 2) {
    const expected = new Set(rows.map((r) => String(r.id)));
    const given = Array.isArray(answer_ids) ? answer_ids.map(String) : [];
    return (
      given.length === expected.size &&
      new Set(given).size === given.length &&
      given.every((id) => expected.has(id))
    );
  }

  if (typeof code !== 'string') return false;
  const requirements = rows
    .map((r) => String(r.value ?? '').split(ALTERNATIVE_SEPARATOR).map(normalizeCode).filter(Boolean))
    .filter((options) => options.length > 0);
  if (requirements.length === 0) return code.replace(/\s/g, '').length > 30;
  const written = normalizeCode(code);
  return requirements.every((options) => options.some((snippet) => written.includes(snippet)));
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

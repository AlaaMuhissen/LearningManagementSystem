import pool from '../../config/db.js';

export const getAllQuestionAndAnswer = async (req, res) => {
  const { syllabusId, languageName, topic_name } = req.params;


  try {
    // Find topic — try exact match first, then case-insensitive
    const { rows: topicRows } = await pool.query(
      `SELECT id FROM topics 
       WHERE syllabus_id = $1 
       AND (topic_name = $2 OR LOWER(topic_name) = LOWER($2))
       LIMIT 1`,
      [syllabusId, topic_name]
    );


    if (topicRows.length === 0) {
      return res.status(404).json({ error: `Topic not found: ${topic_name}` });
    }

    const { rows: results } = await pool.query(`
      SELECT q.id AS question_id, q.question_text, q.reward, q.level, q.hint,
             a.id AS answer_id, a.value AS answer_value
      FROM question q
      LEFT JOIN answer a ON q.id = a.question_id
      WHERE q.syllabus_id = $1
        AND q."lanName" = $2
        AND q.topic_id = $3
      ORDER BY q.level, q.id, a.id
    `, [syllabusId, languageName, topicRows[0].id]);
 

    const questionsByLevel = {};
    results.forEach((row) => {
      const { question_id, question_text, reward, level, hint, answer_id, answer_value } = row;
      if (!questionsByLevel[level]) questionsByLevel[level] = [];
      const existing = questionsByLevel[level].find(q => q.question_id === question_id);
      // Level 3 answers are the server's answer key (see rewards.js), never sent to the browser.
      const sendAnswer = answer_id && Number(level) < 3;
      if (existing) {
        if (sendAnswer) existing.answer_values.push({ id: answer_id, value: answer_value });
      } else {
        questionsByLevel[level].push({
          question_id,
          question_text,
          reward,
          hint,
          answer_values: sendAnswer ? [{ id: answer_id, value: answer_value }] : []
        });
      }
    });

    // Test cases for level 3 questions (migration 005). Students see these:
    // they are examples of what the code must do, not the answer.
    const level3 = questionsByLevel[3] || [];
    if (level3.length > 0) {
      try {
        const { rows: tests } = await pool.query(
          `SELECT question_id, call_expr, inputs, expected
           FROM question_test
           WHERE question_id = ANY($1::int[])
           ORDER BY question_id, position`,
          [level3.map((q) => q.question_id)]
        );
        for (const q of level3) {
          q.tests = tests
            .filter((t) => t.question_id === q.question_id)
            .map((t) => ({ call: t.call_expr || undefined, inputs: t.inputs || [], expected: t.expected }));
        }
      } catch (error) {
        // 42P01: the question_test table doesn't exist yet. Questions still work without tests.
        if (error.code !== '42P01') throw error;
      }
    }

    res.json(questionsByLevel);
  } catch (error) {
    console.error('Error fetching questions and answers:', error);
    res.status(500).json({ error: 'Error fetching questions and answers from the database' });
  }
};
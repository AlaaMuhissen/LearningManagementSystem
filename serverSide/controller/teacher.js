import pool from '../config/db.js';
import crypto from 'crypto';
import { awardPoints, hintWasUsed } from '../services/points.js';

// What a student may see of an exercise: no answer key, and blocks shuffled
// with throwaway ids, because the stored block ids are in answer order.
// Grading only uses the block text, so the ids don't need to survive.
function forStudent({ expected_output, test_cases, example_solution, ...exercise }) {
  if (!Array.isArray(exercise.blocks)) return exercise;
  const blocks = exercise.blocks.map((b) => ({ id: crypto.randomBytes(6).toString('hex'), value: b.value }));
  for (let i = blocks.length - 1; i > 0; i--) {
    const j = crypto.randomInt(i + 1);
    [blocks[i], blocks[j]] = [blocks[j], blocks[i]];
  }
  return { ...exercise, blocks };
}

// Keep only the ids in `studentIds` that are linked to this teacher.
async function onlyMyStudents(teacherId, studentIds) {
  if (!Array.isArray(studentIds) || studentIds.length === 0) return [];
  const { rows } = await pool.query(
    `SELECT student_id FROM teacher_student WHERE teacher_id = $1 AND student_id = ANY($2::int[])`,
    [teacherId, studentIds]
  );
  return rows.map((r) => r.student_id);
}

// True if every exercise id belongs to this teacher.
async function ownsAllExercises(teacherId, exerciseIds) {
  if (!Array.isArray(exerciseIds) || exerciseIds.length === 0) return true;
  const { rows } = await pool.query(
    `SELECT COUNT(DISTINCT id)::int AS n FROM teacher_exercise
     WHERE teacher_id = $1 AND id = ANY($2::int[])`,
    [teacherId, exerciseIds]
  );
  return rows[0].n === new Set(exerciseIds.map(String)).size;
}

// =============================================
// JOIN CODES
// =============================================

export const generateJoinCode = async (req, res) => {
  const { teacher_id } = req.params;
  try {
    // Check if teacher already has a code
    const { rows: existing } = await pool.query(
      `SELECT code FROM join_codes WHERE teacher_id = $1`, [teacher_id]
    );
    if (existing.length > 0) {
      return res.status(200).json({ code: existing[0].code });
    }
    // Generate unique 6-char code
    const code = crypto.randomBytes(3).toString('hex').toUpperCase();
    const { rows } = await pool.query(
      `INSERT INTO join_codes (teacher_id, code) VALUES ($1, $2) RETURNING code`,
      [teacher_id, code]
    );
    res.status(201).json({ code: rows[0].code });
  } catch (error) {
    console.error('Error generating join code:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

export const joinTeacher = async (req, res) => {
  const { code } = req.body;
  const student_id = req.user.id;
  try {
    // Find teacher by code
    const { rows: codeRows } = await pool.query(
      `SELECT teacher_id FROM join_codes WHERE code = $1`, [code]
    );
    if (codeRows.length === 0) {
      return res.status(404).json({ error: 'Invalid join code' });
    }
    const teacher_id = codeRows[0].teacher_id;

    // Link student to teacher
    await pool.query(
      `INSERT INTO teacher_student (teacher_id, student_id)
       VALUES ($1, $2) ON CONFLICT DO NOTHING`,
      [teacher_id, student_id]
    );
    res.status(200).json({ message: 'Joined teacher successfully', teacher_id });
  } catch (error) {
    console.error('Error joining teacher:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

export const getTeacherStudents = async (req, res) => {
  const { teacher_id } = req.params;
  try {
    const { rows } = await pool.query(
      `SELECT u.id, u.username, u.email, u.phone, ts.joined_at
       FROM teacher_student ts
       JOIN users u ON ts.student_id = u.id
       WHERE ts.teacher_id = $1
       ORDER BY ts.joined_at DESC`,
      [teacher_id]
    );
    res.status(200).json(rows);
  } catch (error) {
    console.error('Error fetching teacher students:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

// =============================================
// TEACHER EXERCISES
// =============================================

export const getTeacherExercises = async (req, res) => {
  const { teacher_id } = req.params;
  try {
    const { rows } = await pool.query(
      `SELECT te.*, 
              json_agg(json_build_object('id', teb.id, 'value', teb.value) ORDER BY teb.id) 
                FILTER (WHERE teb.id IS NOT NULL) AS blocks
       FROM teacher_exercise te
       LEFT JOIN teacher_exercise_block teb ON te.id = teb.exercise_id
       WHERE te.teacher_id = $1
       GROUP BY te.id
       ORDER BY te.created_at DESC`,
      [teacher_id]
    );
    res.status(200).json(rows);
  } catch (error) {
    console.error('Error fetching exercises:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

export const createTeacherExercise = async (req, res) => {
  const { question_text, level, language, reward, blocks, hint, deadline, allow_retry } = req.body;
  const teacher_id = req.user.id;
  try {
    const { rows } = await pool.query(
      `INSERT INTO teacher_exercise (teacher_id, question_text, level, language, reward, hint, deadline, allow_retry)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id`,
      [teacher_id, question_text, level, language, reward || 5, hint || null, deadline || null, allow_retry ?? true]
    );
    const exercise_id = rows[0].id;

    // Insert blocks for level 1 & 2
    if (blocks && blocks.length > 0) {
      for (const block of blocks) {
        await pool.query(
          `INSERT INTO teacher_exercise_block (exercise_id, value) VALUES ($1, $2)`,
          [exercise_id, block]
        );
      }
    }
    res.status(201).json({ message: 'Exercise created', exercise_id });
  } catch (error) {
    console.error('Error creating exercise:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

export const updateTeacherExercise = async (req, res) => {
  const { exercise_id } = req.params;
  const { question_text, level, language, reward, blocks, expected_output, test_cases, hint, deadline, allow_retry } = req.body;
  try {
    await pool.query(
      `UPDATE teacher_exercise 
       SET question_text=$1, level=$2, language=$3, reward=$4, expected_output=$5, test_cases=$6, hint=$7, deadline=$8, allow_retry=$9
       WHERE id=$10`,
      [question_text, level, language, reward, expected_output, 
       test_cases ? JSON.stringify(test_cases) : null, hint || null, deadline || null, allow_retry ?? true, exercise_id]
    );
    await pool.query(`DELETE FROM teacher_exercise_block WHERE exercise_id=$1`, [exercise_id]);
    if (blocks && blocks.length > 0) {
      for (const block of blocks) {
        await pool.query(
          `INSERT INTO teacher_exercise_block (exercise_id, value) VALUES ($1, $2)`,
          [exercise_id, block]
        );
      }
    }
    res.status(200).json({ message: 'Exercise updated' });
  } catch (error) {
    console.error('Error updating exercise:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

/**
 * Grades a student's answer to a teacher exercise.
 * Returns null if the exercise does not exist, otherwise { is_correct, reward }.
 */
export async function evaluateTeacherExercise(exercise_id, student_answer) {
  const { rows } = await pool.query(
    `SELECT te.level, te.language, te.reward, te.expected_output, te.test_cases,
            json_agg(json_build_object('id', teb.id, 'value', teb.value) ORDER BY teb.id)
              FILTER (WHERE teb.id IS NOT NULL) AS blocks
     FROM teacher_exercise te
     LEFT JOIN teacher_exercise_block teb ON te.id = teb.exercise_id
     WHERE te.id = $1 GROUP BY te.id`,
    [exercise_id]
  );
  if (rows.length === 0) return null;
  const ex = rows[0];
  const answer = typeof student_answer === 'string' ? student_answer : '';

  let is_correct = false;
  if (ex.level <= 2) {
    // Block order must match the order the teacher entered them in
    const correctOrder = ex.blocks?.map(b => b.value) || [];
    let studentOrder = [];
    try { studentOrder = JSON.parse(answer || '[]'); } catch { studentOrder = []; }
    is_correct = correctOrder.length > 0 &&
      Array.isArray(studentOrder) &&
      JSON.stringify(correctOrder) === JSON.stringify(studentOrder.map(b => b?.value));
  } else if (ex.level === 3) {
    const htmlCss = ['html', 'css'].includes(ex.language);
    if (htmlCss && ex.expected_output) {
      // Normalize both outputs for comparison (strip whitespace)
      const normalize = s => s.replace(/\s+/g, '').toLowerCase();
      is_correct = normalize(answer) === normalize(ex.expected_output);
    } else if (ex.test_cases) {
      // Check all test cases appear in student output
      const cases = Array.isArray(ex.test_cases) ? ex.test_cases : JSON.parse(ex.test_cases);
      is_correct = cases.every(tc => answer.includes(tc));
    } else {
      // No answer key: pass if code is substantial
      is_correct = answer.trim().length > 30;
    }
  }

  return { is_correct, reward: ex.reward };
}

// Practice check: tells the student if they are right. Gives no points.
export const checkExerciseAnswer = async (req, res) => {
  const { exercise_id, student_answer } = req.body;
  try {
    const result = await evaluateTeacherExercise(exercise_id, student_answer);
    if (!result) return res.status(404).json({ error: 'Exercise not found' });
    res.status(200).json({ is_correct: result.is_correct });
  } catch (error) {
    console.error('Error checking answer:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

export const deleteTeacherExercise = async (req, res) => {
  const { exercise_id } = req.params;
  try {
    await pool.query(`DELETE FROM teacher_exercise WHERE id=$1`, [exercise_id]);
    res.status(200).json({ message: 'Exercise deleted' });
  } catch (error) {
    console.error('Error deleting exercise:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

// =============================================
// TEACHER EXAMS
// =============================================

export const getTeacherExams = async (req, res) => {
  const { teacher_id } = req.params;
  try {
    const { rows } = await pool.query(
      `SELECT te.*,
              json_agg(json_build_object('id', tee.exercise_id, 'order', tee.order_num) ORDER BY tee.order_num)
                FILTER (WHERE tee.id IS NOT NULL) AS exercises
       FROM teacher_exam te
       LEFT JOIN teacher_exam_exercise tee ON te.id = tee.exam_id
       WHERE te.teacher_id = $1
       GROUP BY te.id
       ORDER BY te.created_at DESC`,
      [teacher_id]
    );
    res.status(200).json(rows);
  } catch (error) {
    console.error('Error fetching exams:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

export const createTeacherExam = async (req, res) => {
  const { title, description, time_limit, exercise_ids, deadline, allow_retry } = req.body;
  const teacher_id = req.user.id;
  try {
    if (!(await ownsAllExercises(teacher_id, exercise_ids))) {
      return res.status(403).json({ error: 'You can only add your own exercises to an exam' });
    }
    const { rows } = await pool.query(
      `INSERT INTO teacher_exam (teacher_id, title, description, time_limit, deadline, allow_retry)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
      [teacher_id, title, description, time_limit, deadline || null, allow_retry ?? false]
    );
    const exam_id = rows[0].id;

    if (exercise_ids && exercise_ids.length > 0) {
      for (let i = 0; i < exercise_ids.length; i++) {
        await pool.query(
          `INSERT INTO teacher_exam_exercise (exam_id, exercise_id, order_num) VALUES ($1, $2, $3)`,
          [exam_id, exercise_ids[i], i + 1]
        );
      }
    }
    res.status(201).json({ message: 'Exam created', exam_id });
  } catch (error) {
    console.error('Error creating exam:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

export const publishExamToStudents = async (req, res) => {
  const { exam_id } = req.params;
  try {
    const student_ids = await onlyMyStudents(req.user.id, req.body.student_ids);
    for (const student_id of student_ids) {
      await pool.query(
        `INSERT INTO exam_assignment (exam_id, student_id, published)
         VALUES ($1, $2, true)
         ON CONFLICT (exam_id, student_id) DO UPDATE SET published = true`,
        [exam_id, student_id]
      );
    }
    await pool.query(
      `UPDATE teacher_exam SET published = true WHERE id = $1`, [exam_id]
    );
    res.status(200).json({ message: 'Exam published to students' });
  } catch (error) {
    console.error('Error publishing exam:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

export const updateTeacherExam = async (req, res) => {
  const { exam_id } = req.params;
  const { title, description, time_limit, deadline, allow_retry, exercise_ids } = req.body;
  try {
    if (!(await ownsAllExercises(req.user.id, exercise_ids))) {
      return res.status(403).json({ error: 'You can only add your own exercises to an exam' });
    }
    await pool.query(
      `UPDATE teacher_exam SET title=$1, description=$2, time_limit=$3, deadline=$4, allow_retry=$5 WHERE id=$6`,
      [title, description, time_limit, deadline || null, allow_retry, exam_id]
    );
    // Replace exercises
    await pool.query(`DELETE FROM teacher_exam_exercise WHERE exam_id=$1`, [exam_id]);
    if (exercise_ids && exercise_ids.length > 0) {
      for (let i = 0; i < exercise_ids.length; i++) {
        await pool.query(
          `INSERT INTO teacher_exam_exercise (exam_id, exercise_id, order_num) VALUES ($1, $2, $3)`,
          [exam_id, exercise_ids[i], i + 1]
        );
      }
    }
    res.status(200).json({ message: 'Exam updated' });
  } catch (error) {
    console.error('Error updating exam:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

export const deleteTeacherExam = async (req, res) => {
  const { exam_id } = req.params;
  try {
    await pool.query(`DELETE FROM teacher_exam WHERE id=$1`, [exam_id]);
    res.status(200).json({ message: 'Exam deleted' });
  } catch (error) {
    console.error('Error deleting exam:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

// =============================================
// STUDENT - get assigned exams
// =============================================

export const getStudentExams = async (req, res) => {
  const { student_id } = req.params;
  try {
    const { rows } = await pool.query(
      `SELECT te.id, te.title, te.description, te.time_limit,
              ea.published, ea.score, ea.started_at, ea.completed_at,
              ea.id AS assignment_id,
              u.username AS teacher_name
       FROM exam_assignment ea
       JOIN teacher_exam te ON ea.exam_id = te.id
       JOIN users u ON te.teacher_id = u.id
       WHERE ea.student_id = $1 AND ea.published = true
       ORDER BY ea.id DESC`,
      [student_id]
    );
    res.status(200).json(rows);
  } catch (error) {
    console.error('Error fetching student exams:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

export const getExamExercises = async (req, res) => {
  const { exam_id } = req.params;
  try {
    // Allowed: the teacher who owns the exam, an admin, or a student it was published to
    const { rows: access } = await pool.query(
      `SELECT
         EXISTS (SELECT 1 FROM teacher_exam WHERE id = $1 AND teacher_id = $2) AS is_owner,
         EXISTS (SELECT 1 FROM exam_assignment WHERE exam_id = $1 AND student_id = $2 AND published = true) AS is_assigned`,
      [exam_id, req.user.id]
    );
    const { is_owner, is_assigned } = access[0];
    const canSeeAnswers = is_owner || req.user.role === 'admin';
    if (!canSeeAnswers && !is_assigned) {
      return res.status(403).json({ error: 'This exam was not assigned to you' });
    }

    const { rows } = await pool.query(
      `SELECT te.*, 
              json_agg(json_build_object('id', teb.id, 'value', teb.value) ORDER BY teb.id)
                FILTER (WHERE teb.id IS NOT NULL) AS blocks,
              tee.order_num
       FROM teacher_exam_exercise tee
       JOIN teacher_exercise te ON tee.exercise_id = te.id
       LEFT JOIN teacher_exercise_block teb ON te.id = teb.exercise_id
       WHERE tee.exam_id = $1
       GROUP BY te.id, tee.order_num
       ORDER BY tee.order_num`,
      [exam_id]
    );
    // Students must not receive the answer key
    const result = canSeeAnswers ? rows : rows.map(forStudent);
    res.status(200).json(result);
  } catch (error) {
    console.error('Error fetching exam exercises:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

// The route has already checked that assignment_id belongs to the logged-in student.
// The server grades the answer; any is_correct sent by the client is ignored.
export const submitExamAnswer = async (req, res) => {
  const { assignment_id, exercise_id, answer, skipped } = req.body;
  try {
    const { rows: inExam } = await pool.query(
      `SELECT 1 FROM exam_assignment ea
       JOIN teacher_exam_exercise tee ON tee.exam_id = ea.exam_id
       WHERE ea.id = $1 AND tee.exercise_id = $2`,
      [assignment_id, exercise_id]
    );
    if (inExam.length === 0) {
      return res.status(400).json({ error: 'This exercise is not part of your exam' });
    }

    const graded = await evaluateTeacherExercise(exercise_id, answer);
    if (!graded) return res.status(404).json({ error: 'Exercise not found' });
    const is_correct = skipped ? false : graded.is_correct;

    await pool.query(
      `INSERT INTO exam_student_answer (assignment_id, exercise_id, answer, is_correct)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT DO NOTHING`,
      [assignment_id, exercise_id, answer, is_correct]
    );

    let points = { awarded: 0, total: undefined };
    if (is_correct) {
      points = await awardPoints({
        userId: req.user.id,
        sourceType: 'teacher_exercise',
        sourceId: Number(exercise_id),
        basePoints: graded.reward || 5,
        hintUsed: await hintWasUsed(req.user.id, { exerciseId: Number(exercise_id) }),
      });
    }

    res.status(200).json({ message: 'Answer submitted', is_correct, ...points });
  } catch (error) {
    console.error('Error submitting answer:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

// Score = number of correct answers the server recorded. The client does not send it.
export const completeExam = async (req, res) => {
  const { assignment_id } = req.params;
  try {
    const { rows } = await pool.query(
      `SELECT COUNT(*)::int AS score FROM exam_student_answer
       WHERE assignment_id = $1 AND is_correct = true`,
      [assignment_id]
    );
    const score = rows[0].score;
    await pool.query(
      `UPDATE exam_assignment SET score=$1, completed_at=NOW() WHERE id=$2`,
      [score, assignment_id]
    );
    res.status(200).json({ message: 'Exam completed', score });
  } catch (error) {
    console.error('Error completing exam:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

export const getAssignment = async (req, res) => {
  const { exam_id, student_id } = req.params;
  try {
    const { rows } = await pool.query(
      `SELECT id FROM exam_assignment WHERE exam_id = $1 AND student_id = $2`,
      [exam_id, student_id]
    );
    if (rows.length === 0) return res.status(404).json({ error: 'Assignment not found' });
    res.status(200).json(rows[0]);
  } catch (error) {
    console.error('Error fetching assignment:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

// =============================================
// PRACTICE EXERCISE ASSIGNMENTS
// =============================================

export const publishExerciseToStudents = async (req, res) => {
  const { exercise_id } = req.params;
  try {
    const student_ids = await onlyMyStudents(req.user.id, req.body.student_ids);
    for (const student_id of student_ids) {
      await pool.query(
        `INSERT INTO exercise_assignment (exercise_id, student_id)
         VALUES ($1, $2)
         ON CONFLICT (exercise_id, student_id) DO NOTHING`,
        [exercise_id, student_id]
      );
    }
    res.status(200).json({ message: 'Exercise published to students' });
  } catch (error) {
    console.error('Error publishing exercise:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

export const getStudentPracticeExercises = async (req, res) => {
  const { student_id } = req.params;
  try {
    const { rows } = await pool.query(
      `SELECT te.*, ea.completed, ea.id AS assignment_id,
              u.username AS teacher_name,
              te.deadline, te.allow_retry,
       json_agg(json_build_object('id', teb.id, 'value', teb.value) ORDER BY teb.id)
                FILTER (WHERE teb.id IS NOT NULL) AS blocks
       FROM exercise_assignment ea
       JOIN teacher_exercise te ON ea.exercise_id = te.id
       JOIN users u ON te.teacher_id = u.id
       LEFT JOIN teacher_exercise_block teb ON te.id = teb.exercise_id
       WHERE ea.student_id = $1
       GROUP BY te.id, ea.completed, ea.id, u.username
       ORDER BY ea.assigned_at DESC`,
      [student_id]
    );
    // Students must not receive the answer key
    res.status(200).json(rows.map(forStudent));
  } catch (error) {
    console.error('Error fetching practice exercises:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

export const completePracticeExercise = async (req, res) => {
  const { assignment_id } = req.params;
  try {
    await pool.query(
      `UPDATE exercise_assignment SET completed = true WHERE id = $1`,
      [assignment_id]
    );
    res.status(200).json({ message: 'Exercise marked as completed' });
  } catch (error) {
    console.error('Error completing exercise:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

// =============================================
// TEACHER SUBMISSIONS VIEW
// =============================================

export const getExerciseSubmissions = async (req, res) => {
  const { teacher_id } = req.params;
  try {
    const { rows } = await pool.query(
      `SELECT 
         ea.id AS assignment_id,
         te.question_text, te.language, te.level, te.reward,
         u.username AS student_name, u.email AS student_email,
         ea.completed, ea.assigned_at
       FROM exercise_assignment ea
       JOIN teacher_exercise te ON ea.exercise_id = te.id
       JOIN users u ON ea.student_id = u.id
       WHERE te.teacher_id = $1
       ORDER BY ea.assigned_at DESC`,
      [teacher_id]
    );
    res.status(200).json(rows);
  } catch (error) {
    console.error('Error fetching exercise submissions:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

export const getExamSubmissions = async (req, res) => {
  const { teacher_id } = req.params;
  try {
    const { rows } = await pool.query(
      `SELECT 
         ea.id AS assignment_id,
         te.title AS exam_title, te.id AS exam_id,
         (SELECT COUNT(*) FROM teacher_exam_exercise WHERE exam_id = te.id) AS total_exercises,
         u.username AS student_name, u.email AS student_email,
         ea.published, ea.score, ea.completed_at, ea.assigned_at
       FROM exam_assignment ea
       JOIN teacher_exam te ON ea.exam_id = te.id
       JOIN users u ON ea.student_id = u.id
       WHERE te.teacher_id = $1
       ORDER BY ea.assigned_at DESC`,
      [teacher_id]
    );
    res.status(200).json(rows);
  } catch (error) {
    console.error('Error fetching exam submissions:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

// =============================================
// HINT & RETRY TRACKING
// =============================================

export const trackHintUsage = async (req, res) => {
  const { question_id, exercise_id } = req.body;
  const student_id = req.user.id;
  try {
    await pool.query(
      `INSERT INTO hint_usage (student_id, question_id, exercise_id)
       VALUES ($1, $2, $3)`,
      [student_id, question_id || null, exercise_id || null]
    );
    res.status(200).json({ message: 'Hint usage tracked' });
  } catch (error) {
    console.error('Error tracking hint:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

export const getHintUsageForTeacher = async (req, res) => {
  const { teacher_id } = req.params;
  try {
    const { rows } = await pool.query(
      `SELECT 
         te.id AS exercise_id,
         te.question_text,
         te.language,
         te.level,
         COUNT(hu.id) AS total_hint_uses,
         json_agg(json_build_object(
           'student_name', u.username,
           'student_email', u.email,
           'used_at', hu.used_at
         ) ORDER BY hu.used_at DESC) AS students_who_used_hint
       FROM teacher_exercise te
       LEFT JOIN hint_usage hu ON te.id = hu.exercise_id
       LEFT JOIN users u ON hu.student_id = u.id
       WHERE te.teacher_id = $1
       GROUP BY te.id
       HAVING COUNT(hu.id) > 0
       ORDER BY total_hint_uses DESC`,
      [teacher_id]
    );
    res.status(200).json(rows);
  } catch (error) {
    console.error('Error fetching hint usage:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

export const incrementRetryCount = async (req, res) => {
  const { assignment_id, type } = req.body; // type: 'exercise' or 'exam'
  try {
    const table = type === 'exam' ? 'exam_assignment' : 'exercise_assignment';
    const { rowCount } = await pool.query(
      `UPDATE ${table} SET attempt_count = attempt_count + 1 WHERE id = $1 AND student_id = $2`,
      [assignment_id, req.user.id]
    );
    if (rowCount === 0) return res.status(404).json({ error: 'Assignment not found' });
    res.status(200).json({ message: 'Retry count updated' });
  } catch (error) {
    console.error('Error incrementing retry:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

export const getRetryStats = async (req, res) => {
  const { teacher_id } = req.params;
  try {
    const { rows: exerciseRetries } = await pool.query(
      `SELECT 
         te.question_text, te.language, te.level,
         u.username AS student_name, u.email AS student_email,
         ea.attempt_count, ea.completed
       FROM exercise_assignment ea
       JOIN teacher_exercise te ON ea.exercise_id = te.id
       JOIN users u ON ea.student_id = u.id
       WHERE te.teacher_id = $1 AND ea.attempt_count > 1
       ORDER BY ea.attempt_count DESC`,
      [teacher_id]
    );

    const { rows: examRetries } = await pool.query(
      `SELECT 
         te.title AS exam_title,
         u.username AS student_name, u.email AS student_email,
         ea.attempt_count, ea.score, ea.completed_at
       FROM exam_assignment ea
       JOIN teacher_exam te ON ea.exam_id = te.id
       JOIN users u ON ea.student_id = u.id
       WHERE te.teacher_id = $1 AND ea.attempt_count > 1
       ORDER BY ea.attempt_count DESC`,
      [teacher_id]
    );

    res.status(200).json({ exerciseRetries, examRetries });
  } catch (error) {
    console.error('Error fetching retry stats:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};
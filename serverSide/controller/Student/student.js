import pool from '../../config/db.js';

// Never send the password column back, even though it only holds a placeholder.
const withoutPassword = ({ password, ...user }) => user;

export const queryStudentTable = async (req, res) => {
  try {
    const { rows } = await pool.query(`SELECT * FROM users WHERE role = 'student'`);
    res.json(rows.map(withoutPassword));
  } catch (error) {
    console.error('Error fetching students from database:', error);
    res.status(500).json({ error: 'Error fetching students from database' });
  }
};

// Called right after login. The route has already checked that :email is the
// email on the token. Also matches by firebase_uid, so a user whose Firebase
// email changed but whose DB row still has the old one is still found.
export const getStudentByEmail = async (req, res) => {
  const { email } = req.params;
  try {
    const { rows } = await pool.query(
      `SELECT * FROM users WHERE LOWER(email) = LOWER($1) OR firebase_uid = $2
       ORDER BY (firebase_uid = $2) DESC NULLS LAST
       LIMIT 1`,
      [email, req.firebaseUser.uid]
    );
    if (rows.length === 0) {
      return res.status(404).json({ error: 'Student not found' });
    }
    res.json(withoutPassword(rows[0]));
  } catch (error) {
    console.error('Error fetching student:', error);
    res.status(500).json({ error: 'Internal Server Error' });
  }
};

// Signup. Email and uid come from the verified Firebase token, not the body,
// so nobody can create an account for an email they don't own. Role is never
// taken from the body either: every signup is a student.
export const createNewStudent = async (req, res) => {
  const { username, phone, address } = req.body;
  const { uid, email } = req.firebaseUser;

  if (!email) return res.status(400).json({ error: 'Your login has no email address' });

  const client = await pool.connect();
  try {
    const { rows: existing } = await client.query(
      `SELECT id FROM users WHERE firebase_uid = $1 OR LOWER(email) = LOWER($2) LIMIT 1`,
      [uid, email]
    );
    if (existing.length > 0) {
      return res.status(409).json({ error: 'An account already exists for this login' });
    }

    const { rows: syllabusRows } = await client.query(
      `SELECT id FROM syllabus WHERE syllabus_creator = 'CodeQuest' LIMIT 1`
    );
    if (syllabusRows.length === 0) throw new Error('Default syllabus not found');

    await client.query('BEGIN');
    const { rows: userRows } = await client.query(
      `INSERT INTO users (username, phone, email, password, address, firebase_uid)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
      [username, phone, email, 'firebase-auth', address, uid]
    );
    const userId = userRows[0].id;

    await client.query(
      `INSERT INTO student (user_id, topic_id, level_id, question_id, completed, current_question)
       VALUES ($1, $2, $3, $4, FALSE, 1)`,
      [userId, 1, 1, 1]
    );
    await client.query('COMMIT');

    res.status(201).json({ id: userId, username, email, phone, address });
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    console.error('Error creating new student:', error);
    res.status(500).json({ error: 'Internal Server Error' });
  } finally {
    client.release();
  }
};

// The email column always follows the verified Firebase email. Changing your
// email goes through Firebase's verification flow first (see UserProfile.jsx),
// so the body's email is ignored here.
export const updateStudent = async (req, res) => {
  const { user_id } = req.params;
  const { name, username, phone, address } = req.body;
  try {
    const { rowCount } = await pool.query(
      `UPDATE users SET username = $1, email = $2, phone = $3, address = $4 WHERE id = $5`,
      [name || username, req.firebaseUser.email, phone, address, user_id]
    );
    if (rowCount === 1) {
      res.status(200).json({ message: 'Student record updated successfully' });
    } else {
      res.status(404).json({ error: 'Student not found' });
    }
  } catch (error) {
    if (error.code === '23505') {
      return res.status(409).json({ error: 'That email is already used by another account' });
    }
    console.error('Error updating student record:', error);
    res.status(500).json({ error: 'Internal Server Error' });
  }
};

export const deleteStudent = async (req, res) => {
  const { email } = req.params;
  const client = await pool.connect();
  try {
    const { rows } = await client.query(`
      SELECT s.id, s.user_id FROM student s
      JOIN users u ON s.user_id = u.id
      WHERE u.email = $1`,
      [email]
    );

    if (rows.length === 0) return res.status(404).json({ error: 'Student not found' });

    const { id: studentId, user_id: userId } = rows[0];

    await client.query('BEGIN');
    await client.query(`DELETE FROM student WHERE id = $1`, [studentId]);
    await client.query(`DELETE FROM users WHERE id = $1`, [userId]);
    await client.query('COMMIT');

    res.status(200).json({ message: 'The student and user deleted successfully' });
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    console.error('Error deleting student and user:', error);
    res.status(500).json({ error: 'Internal Server Error' });
  } finally {
    client.release();
  }
};

export const getPointsForStudent = async (req, res) => {
  const { user_id } = req.params;
  try {
    const { rows } = await pool.query(
      `SELECT "Points" FROM student WHERE user_id = $1`,
      [user_id]
    );
    if (rows.length === 0) return res.status(404).json({ error: 'No points found for the user_id' });
    res.status(200).json({ points: rows[0].Points });
  } catch (error) {
    console.error('Error fetching points:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

// There is deliberately no "set points" endpoint any more.
// Points are only added by services/points.js after the server checks an answer.

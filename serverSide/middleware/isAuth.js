import admin from 'firebase-admin';
import dotenv from 'dotenv';
import pool from '../config/db.js';

dotenv.config();

if (!admin.apps.length) {
  try {
    const serviceAccount = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT || '{}');
    admin.initializeApp({
      credential: admin.credential.cert(serviceAccount),
    });
  } catch (err) {
    console.error('Firebase Admin initialization error:', err.message);
    console.warn('Firebase Admin not initialized: FIREBASE_SERVICE_ACCOUNT missing or invalid');
  }
}

const isAdmin = (req) => req.user?.role === 'admin';

/**
 * Step 1: checks the Firebase ID token.
 * Sets req.firebaseUser = { uid, email, ... }.
 * Use this alone only where the user may not have a CodeQuest account yet
 * (signup, first login lookup). Everything else should use `authenticate`.
 */
export const verifyToken = async (req, res, next) => {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ message: 'Unauthorized: no token provided' });
  }

  try {
    req.firebaseUser = await admin.auth().verifyIdToken(authHeader.split(' ')[1]);
    next();
  } catch (error) {
    console.error('Firebase token verification failed:', error.message);
    return res.status(401).json({ message: 'Unauthorized: invalid or expired token' });
  }
};

/**
 * Step 2: finds the CodeQuest user behind the token.
 * Sets req.user = { id, email, role } from the users table.
 *
 * Users are matched by firebase_uid. Accounts created before that column
 * existed are matched once by email and then linked to their uid, so an
 * email change in Firebase no longer locks anyone out.
 */
export const loadUser = async (req, res, next) => {
  const { uid, email } = req.firebaseUser || {};
  if (!uid) return res.status(401).json({ message: 'Unauthorized' });

  try {
    let { rows } = await pool.query(
      `SELECT id, email, role FROM users WHERE firebase_uid = $1`,
      [uid]
    );

    if (rows.length === 0 && email) {
      ({ rows } = await pool.query(
        `UPDATE users SET firebase_uid = $1
         WHERE id = (
           SELECT id FROM users
           WHERE LOWER(email) = LOWER($2) AND firebase_uid IS NULL
           ORDER BY id LIMIT 1
         )
         RETURNING id, email, role`,
        [uid, email]
      ));
    }

    if (rows.length === 0) {
      return res.status(403).json({ message: 'No CodeQuest account is linked to this login' });
    }

    req.user = rows[0];
    next();
  } catch (error) {
    next(error);
  }
};

/** Token check + user lookup. Spread it into a route: router.get(path, ...authenticate, handler) */
export const authenticate = [verifyToken, loadUser];

/** Only these roles may continue. Admins are not let through automatically. */
export const requireRole = (...roles) => (req, res, next) => {
  if (roles.includes(req.user?.role)) return next();
  return res.status(403).json({ message: 'You do not have permission to do this' });
};

/**
 * The user id in req[source][name] must be the logged-in user (or an admin).
 * Example: requireSelf('teacher_id') on /students/:teacher_id
 */
export const requireSelf = (name, source = 'params') => (req, res, next) => {
  const value = req[source]?.[name];
  if (isAdmin(req) || (value !== undefined && String(value) === String(req.user.id))) {
    return next();
  }
  return res.status(403).json({ message: 'You can only access your own data' });
};

/** The email in the URL must be the email on the token. Used before an account exists. */
export const requireOwnEmail = (name = 'email') => (req, res, next) => {
  const value = decodeURIComponent(req.params[name] || '').toLowerCase();
  if (value && value === (req.firebaseUser?.email || '').toLowerCase()) return next();
  return res.status(403).json({ message: 'You can only look up your own account' });
};

// Each entry returns the user id that owns a row. Table names are fixed here,
// never taken from the request.
const OWNER_QUERIES = {
  teacher_exercise: `SELECT teacher_id AS owner FROM teacher_exercise WHERE id = $1`,
  teacher_exam: `SELECT teacher_id AS owner FROM teacher_exam WHERE id = $1`,
  exam_assignment: `SELECT student_id AS owner FROM exam_assignment WHERE id = $1`,
  exercise_assignment: `SELECT student_id AS owner FROM exercise_assignment WHERE id = $1`,
};

/**
 * The row identified by req[source][name] must belong to the logged-in user (or an admin).
 * Example: requireOwner('teacher_exam', 'exam_id') on DELETE /exams/:exam_id
 */
export const requireOwner = (resource, name, source = 'params') => {
  const sql = OWNER_QUERIES[resource];
  if (!sql) throw new Error(`requireOwner: unknown resource "${resource}"`);

  return async (req, res, next) => {
    const id = req[source]?.[name];
    if (id === undefined || id === null || id === '') {
      return res.status(400).json({ message: `${name} is required` });
    }
    try {
      const { rows } = await pool.query(sql, [id]);
      if (rows.length === 0) return res.status(404).json({ message: 'Not found' });
      if (isAdmin(req) || String(rows[0].owner) === String(req.user.id)) return next();
      return res.status(403).json({ message: 'This does not belong to you' });
    } catch (error) {
      next(error);
    }
  };
};

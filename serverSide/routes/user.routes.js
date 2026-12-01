import { Router } from 'express';
import {
  queryStudentTable,
  getStudentByEmail,
  createNewStudent,
  deleteStudent,
  updateStudent,
  getPointsForStudent,
} from '../controller/Student/student.js';
import {
  verifyToken, authenticate, requireRole, requireSelf, requireOwnEmail,
} from '../middleware/isAuth.js';
import { fetchUserProfile } from '../controller/user.js';

const router = Router();

// Before an account exists: only a valid Firebase token is needed.
router.post('/addNewStudent', verifyToken, createNewStudent);
router.get('/getStudent/:email', verifyToken, requireOwnEmail('email'), getStudentByEmail);

// Your own data
router.get('/fetchUserProfile/:userId', ...authenticate, requireSelf('userId'), fetchUserProfile);
router.put('/updateStudentDetails/:user_id', ...authenticate, requireSelf('user_id'), updateStudent);
router.get('/getStudentPoints/:user_id', ...authenticate, requireSelf('user_id'), getPointsForStudent);

// Staff only
router.get('/getAllStudents', ...authenticate, requireRole('teacher', 'admin'), queryStudentTable);
router.delete('/deleteStudent/:email', ...authenticate, requireRole('admin'), deleteStudent);

export default router;

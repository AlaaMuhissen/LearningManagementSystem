import { Router } from 'express';
import { getAllExams, getExamById, createNewExam, updateExamDetails, deleteExam } from '../controller/exam.js';
import { authenticate, requireRole } from '../middleware/isAuth.js';

// Legacy content tables. Reads are public, changes are for teachers and admins.
const staff = [...authenticate, requireRole('teacher', 'admin')];

const router = Router();

router.get('/getAllExams', getAllExams);
router.get('/getExam/:id', getExamById);
router.post('/addNewExam', staff, createNewExam);
router.put('/updateExamDetails/:id', staff, updateExamDetails);
router.delete('/deleteExam/:id', staff, deleteExam);

export default router;
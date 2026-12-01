import { Router } from 'express';
import { getAllLessons, getLessonById, createNewLesson, updateLessonDetails, deleteLesson } from '../controller/lesson.js';
import { authenticate, requireRole } from '../middleware/isAuth.js';

// Legacy content tables. Reads are public, changes are for teachers and admins.
const staff = [...authenticate, requireRole('teacher', 'admin')];

const router = Router();

router.get('/getAllLessons', getAllLessons);
router.get('/getLesson/:id', getLessonById);
router.post('/addNewLesson', staff, createNewLesson);
router.put('/updateLessonDetails/:id', staff, updateLessonDetails);
router.delete('/deleteLesson/:id', staff, deleteLesson);

export default router;
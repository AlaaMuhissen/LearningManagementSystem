import { Router } from 'express';
import { getAllExercises, getExerciseById, createNewExercise, updateExerciseDetails, deleteExercise } from '../controller/exercise.js';
import { authenticate, requireRole } from '../middleware/isAuth.js';

// Legacy content tables. Reads are public, changes are for teachers and admins.
const staff = [...authenticate, requireRole('teacher', 'admin')];

const router = Router();

router.get('/getAllExercises', getAllExercises);
router.get('/getExercise/:id', getExerciseById);
router.post('/addNewExercise', staff, createNewExercise);
router.put('/updateExercise/:id', staff, updateExerciseDetails);
router.delete('/deleteExercise/:id', staff, deleteExercise);

export default router;
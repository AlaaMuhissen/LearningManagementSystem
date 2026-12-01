import { Router } from 'express';
import { authenticate, requireRole, requireSelf, requireOwner } from '../middleware/isAuth.js';
import {
  generateJoinCode, joinTeacher, getTeacherStudents,
  getTeacherExercises, createTeacherExercise, updateTeacherExercise,
  deleteTeacherExercise, checkExerciseAnswer,
  getTeacherExams, createTeacherExam, updateTeacherExam, publishExamToStudents, deleteTeacherExam,
  getStudentExams, getExamExercises, submitExamAnswer, completeExam, getAssignment,
  publishExerciseToStudents, getStudentPracticeExercises, completePracticeExercise,
  getExerciseSubmissions, getExamSubmissions,
  trackHintUsage, getHintUsageForTeacher, incrementRetryCount, getRetryStats
} from '../controller/teacher.js';

const router = Router();

const teacher = [...authenticate, requireRole('teacher', 'admin')];
const ownTeacherId = requireSelf('teacher_id');
const ownStudentId = requireSelf('student_id');
const ownExercise = requireOwner('teacher_exercise', 'exercise_id');
const ownExam = requireOwner('teacher_exam', 'exam_id');

// ---- Teacher side ----

// Join codes and class list
router.get('/joinCode/:teacher_id', teacher, ownTeacherId, generateJoinCode);
router.get('/students/:teacher_id', teacher, ownTeacherId, getTeacherStudents);

// Exercises (teacher_id for new exercises comes from the token)
router.get('/exercises/:teacher_id', teacher, ownTeacherId, getTeacherExercises);
router.post('/exercises', teacher, createTeacherExercise);
router.put('/exercises/:exercise_id', teacher, ownExercise, updateTeacherExercise);
router.delete('/exercises/:exercise_id', teacher, ownExercise, deleteTeacherExercise);
router.put('/exercises/:exercise_id/publish', teacher, ownExercise, publishExerciseToStudents);

// Exams
router.get('/exams/:teacher_id', teacher, ownTeacherId, getTeacherExams);
router.post('/exams', teacher, createTeacherExam);
router.put('/exams/:exam_id', teacher, ownExam, updateTeacherExam);
router.put('/exams/:exam_id/publish', teacher, ownExam, publishExamToStudents);
router.delete('/exams/:exam_id', teacher, ownExam, deleteTeacherExam);

// Analytics
router.get('/exerciseSubmissions/:teacher_id', teacher, ownTeacherId, getExerciseSubmissions);
router.get('/examSubmissions/:teacher_id', teacher, ownTeacherId, getExamSubmissions);
router.get('/hintUsage/:teacher_id', teacher, ownTeacherId, getHintUsageForTeacher);
router.get('/retryStats/:teacher_id', teacher, ownTeacherId, getRetryStats);

// ---- Student side ----

router.post('/join', ...authenticate, joinTeacher);
router.post('/exercises/check', ...authenticate, checkExerciseAnswer);

router.get('/studentExams/:student_id', ...authenticate, ownStudentId, getStudentExams);
router.get('/examExercises/:exam_id', ...authenticate, getExamExercises); // access checked in controller
router.get('/getAssignment/:exam_id/:student_id', ...authenticate, ownStudentId, getAssignment);
router.post('/submitAnswer', ...authenticate, requireOwner('exam_assignment', 'assignment_id', 'body'), submitExamAnswer);
router.put('/completeExam/:assignment_id', ...authenticate, requireOwner('exam_assignment', 'assignment_id'), completeExam);

router.get('/studentExercises/:student_id', ...authenticate, ownStudentId, getStudentPracticeExercises);
router.put('/completeExercise/:assignment_id', ...authenticate, requireOwner('exercise_assignment', 'assignment_id'), completePracticeExercise);

router.post('/trackHint', ...authenticate, trackHintUsage);
router.post('/incrementRetry', ...authenticate, incrementRetryCount);

export default router;

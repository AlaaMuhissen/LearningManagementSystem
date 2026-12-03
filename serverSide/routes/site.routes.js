import { Router } from 'express';
import { authenticate, requireRole, requireSelf } from '../middleware/isAuth.js';
import { getMySite, saveMySite, getClassSites } from '../controller/site.js';

const router = Router();

// A student's own website
router.get('/me', ...authenticate, getMySite);
router.put('/me', ...authenticate, saveMySite);

// A teacher sees the websites of the students in their class
router.get('/class/:teacher_id', ...authenticate, requireRole('teacher', 'admin'), requireSelf('teacher_id'), getClassSites);

export default router;

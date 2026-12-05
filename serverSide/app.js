import express from 'express';
import dotenv from 'dotenv';
import cors from 'cors';
import { errorHandler } from './middleware/errorHandler.js';
import TopicsRoutes from './routes/Student/topics.routes.js';
import SyllabusRoutes from './routes/syllabus.routes.js';
import QuestionAndAnswerRoutes from './routes/Student/questionAndAnswer.routes.js';
import ProgressRoutes from './routes/Student/studentProgress.routes.js';
import UserRoutes from './routes/user.routes.js';
import TeacherRoutes from './routes/teacher.routes.js';
import AiExerciseRoutes from './routes/aiExercise.routes.js';
import SiteRoutes from './routes/site.routes.js';
import { servePublicSite } from './controller/site.js';
dotenv.config();

// The Express app without listen(), so tests can import it.
const app = express();

app.use(cors());
app.use(express.json({ limit: '200kb' }));

app.use('/api/topics', TopicsRoutes);
app.use('/api/syllabus', SyllabusRoutes);
app.use('/api/QA', QuestionAndAnswerRoutes);
app.use('/api/progress', ProgressRoutes);
app.use('/api/user', UserRoutes);
app.use('/api/teacher', TeacherRoutes);
app.use('/api/ai', AiExerciseRoutes);
app.use('/api/site', SiteRoutes);

// Students' published websites (no login needed)
app.get('/s/:slug', servePublicSite);

app.use(errorHandler);

export default app;

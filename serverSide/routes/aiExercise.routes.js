// routes/aiExercise.routes.js
// Requires GEMINI_API_KEY in your .env (see geminiService.js for setup).

import express from 'express';
import { generateExercise, chatWithBot } from '../services/geminiService.js';
import { authenticate } from '../middleware/isAuth.js';
import { rateLimitPerUser } from '../middleware/rateLimit.js';

const router = express.Router();

// Logged-in users only, and a per-user cap so nobody can drain the Gemini quota.
router.use(...authenticate, rateLimitPerUser({ max: 30, windowMs: 15 * 60 * 1000 }));

// POST /api/ai/generate-exercise
// body: { language: 'html'|'css'|'javascript'|'python'|'java', level: 1|2|3, topic?: string }
//
// Returns a full exercise object (question_text, blocks, hint, expected_output,
// test_cases, reward). This does NOT save anything to the database:
//   - TeacherExerciseForm pre-fills its create form with this, teacher reviews/edits/saves
//   - StudentPractice uses it directly as an ephemeral question (no points are given for these)
router.post('/generate-exercise', async (req, res) => {
  const { language, level, topic } = req.body;

  if (!language || !level) {
    return res.status(400).json({ error: 'language and level are required' });
  }

  try {
    const exercise = await generateExercise({ language, level, topic });
    res.json(exercise);
  } catch (error) {
    console.error('AI exercise generation failed:', error.message);
    res.status(500).json({ error: 'Failed to generate exercise. Please try again.' });
  }
});

// POST /api/ai/chat
// body: { message: string, history?: [{role:'user'|'bot', text}], context?: object }
//
// Mode comes from the user's role, not the request:
//  - students get tutor mode (guides, never hands over the finished solution)
//  - teachers and admins get advisor mode
router.post('/chat', async (req, res) => {
  const { message, history, context } = req.body;

  if (!message?.trim()) {
    return res.status(400).json({ error: 'message is required' });
  }

  const role = ['teacher', 'admin'].includes(req.user.role) ? 'teacher' : 'student';

  try {
    const reply = await chatWithBot({ role, message, history, context });
    res.json({ reply });
  } catch (error) {
    console.error('AI chat failed:', error.message);
    res.status(500).json({ error: 'The robot is having trouble responding right now.' });
  }
});

export default router;

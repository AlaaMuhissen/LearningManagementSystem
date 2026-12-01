import { Router } from "express";
import { getAllQuestionAndAnswer } from "../../controller/Student/questionAndAnswer.js";

const router = Router();


router.get("/getAllQuestionAndAnswer/:syllabusId/:languageName/:topic_name" , getAllQuestionAndAnswer);

export default router;

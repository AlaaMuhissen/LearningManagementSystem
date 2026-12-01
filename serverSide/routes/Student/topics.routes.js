import { Router } from "express";
import { getTopicsBasedOnLanguage ,getLevelAndQuestionNumForTopic,getTopicsBasedOnSyllabusId} from '../../controller/Student/topics.js'
const router = Router();


router.get("/getTopicsAndLevelsBasedOnLanguage/:syllabusId/:languageName" , getTopicsBasedOnLanguage);
router.get("/getLevelAndQuestionNumForTopic/:syllabusId/:languageName/:topic_name" , getLevelAndQuestionNumForTopic);
router.get("/getTopicsBasedOnSyllabusId/:syllabusId" , getTopicsBasedOnSyllabusId);

export default router;

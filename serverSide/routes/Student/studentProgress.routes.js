import { Router } from "express";
import {
  insertStudentProgress, checkAndUpdateProgress, updateLevelProgress, getTopicStatus,
  updateLanguageStatus, getLanguageStatus, getLevelProgress, getTopicProgress,
  getLevelStatus, getQuestionsNum, ifThereIsStatus,
} from "../../controller/Student/studentProgress.js";
import { completeQuestion } from "../../controller/Student/rewards.js";
import { authenticate, requireSelf } from "../../middleware/isAuth.js";

const router = Router();

// Every student_id here is users.id and must be the logged-in user.
const own = requireSelf('student_id');
const ownInBody = requireSelf('student_id', 'body');

router.get("/getQuestionNum/:syllabus_id/:language_id/:topic_id/:current_Level", getQuestionsNum); // content only

router.post("/createStudentProgress/:studentId/:syllabus_id", ...authenticate, requireSelf('studentId'), insertStudentProgress);
router.get("/getTopicStatus/:syllabus_id/:language_id/:topicName/:student_id", ...authenticate, own, getTopicStatus);
router.get("/getLevelStatus/:syllabus_id/:language_id/:topic_name/:level_id/:student_id", ...authenticate, own, getLevelStatus);
router.get("/getLanguageStatus/:student_id/syllabus/:syllabus_id/language/:language_id", ...authenticate, own, getLanguageStatus);
router.get("/getLevelProgress/:student_id/:syllabus_id/:topic_id", ...authenticate, own, getLevelProgress);
router.get("/ifThereIsStatus/:student_id/:syllabus_id", ...authenticate, own, ifThereIsStatus);
router.get("/getTopicProgress/:student_id/:syllabus_id/:language_id", ...authenticate, own, getTopicProgress);

router.put("/updateProgress", ...authenticate, ownInBody, checkAndUpdateProgress);
router.put("/updateLevel", ...authenticate, ownInBody, updateLevelProgress);
router.put("/updateLanguageStatus/:student_id", ...authenticate, own, updateLanguageStatus);

// Checks the answer and gives the question's points once
router.post("/completeQuestion", ...authenticate, completeQuestion);

export default router;

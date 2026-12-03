import API_URL from '../../config/api.js';
import CodeRunner from '../../Components/CodeRunner/CodeRunner';
import TerminalPreview from '../../Components/Game/TerminalPreview';
import { isLineLayout, joinBlocks } from '../../Components/CodeRunner/blockLayout';
import { runnerKind } from '../../Components/CodeRunner/runnerKind';
import GameDndProvider from '../../Components/Game/GameDndProvider';
import apiFetch from '../../config/apiFetch.js';
import { useState, useEffect, useRef, useCallback } from 'react';
import { Box, Typography, CircularProgress, LinearProgress, Button, Paper, Chip } from '@mui/material';
import { useParams, useNavigate } from 'react-router-dom';
import { useAuth } from '../../Components/Login/AuthContext';
import ExamDropSlot from '../../Components/Game/ExamDropSlot';
import BlocksDiv from '../../Components/Game/BlocksDiv';
import Editor from '../../Components/CodeEditor/CodeEditor';
import AccessTimeIcon from '@mui/icons-material/AccessTime';
import { toast, ToastContainer } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';
import { usePoints } from '../../Components/PointsContext';
import Phone from '../../Components/Game/Phone';

function ExamPage() {
  const { exam_id } = useParams();
  const navigate = useNavigate();
  const { userData } = useAuth();
  const { setTotalFromServer } = usePoints();
  const [exercises, setExercises] = useState([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [loading, setLoading] = useState(true);
  // Drag exercises: userAnswer[i] is the block in slot i (or empty)
  const [userAnswer, setUserAnswer] = useState([]);
  const [freeCode, setFreeCode] = useState('');
  const [runKey, setRunKey] = useState(0);
  const [timeLeft, setTimeLeft] = useState(null);
  const [assignmentId, setAssignmentId] = useState(null);
  const [answers, setAnswers] = useState([]);
  const [resultCode, setResultCode] = useState(null); // { language, code } shown in the phone
  const [showPhone, setShowPhone] = useState(false);
  const timerRef = useRef(null);

  useEffect(() => {
    const fetchExam = async () => {
      try {
        // Get exam details for time limit
        const examRes = await apiFetch(`${API_URL}/api/teacher/studentExams/${userData.id}`);
        const exams = await examRes.json();
        const exam = exams.find(e => e.id === parseInt(exam_id));

        if (exam?.time_limit) {
          setTimeLeft(exam.time_limit * 60);
        }

        // Get assignment id
        const assignRes = await apiFetch(`${API_URL}/api/teacher/getAssignment/${exam_id}/${userData.id}`);
        const assignData = await assignRes.json();
        setAssignmentId(assignData.id);

        // Get exercises
        const exRes = await apiFetch(`${API_URL}/api/teacher/examExercises/${exam_id}`);
        const exData = await exRes.json();
        setExercises(Array.isArray(exData) ? exData : []);
        if (exData[0]?.level === 3) setFreeCode('');
      } catch (error) {
        console.error('Error fetching exam:', error);
      } finally {
        setLoading(false);
      }
    };
    if (userData?.id) fetchExam();
  }, [exam_id, userData?.id]);

  // Timer
  useEffect(() => {
    if (timeLeft === null) return;
    if (timeLeft <= 0) { handleFinishExam(); return; }
    timerRef.current = setTimeout(() => setTimeLeft(t => t - 1), 1000);
    return () => clearTimeout(timerRef.current);
  }, [timeLeft]);

  const formatTime = (seconds) => {
    const m = Math.floor(seconds / 60).toString().padStart(2, '0');
    const s = (seconds % 60).toString().padStart(2, '0');
    return `${m}:${s}`;
  };

  const currentExercise = exercises[currentIndex];
  const isLastExercise = currentIndex === exercises.length - 1;

  const checkAnswer = async (answerValue) => {
    try {
      const res = await apiFetch(`${API_URL}/api/teacher/exercises/check`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ exercise_id: currentExercise.id, student_answer: answerValue }),
      });
      const data = await res.json();
      return data.is_correct;
    } catch {
      return false;
    }
  };

  // In an assigned exam the server grades, saves and rewards in one call.
  // Without an assignment (teacher preview) we only ask the server to check.
  const gradeAnswer = async (answerValue, skipped) => {
    if (!assignmentId) return skipped ? false : checkAnswer(answerValue);
    try {
      const res = await apiFetch(`${API_URL}/api/teacher/submitAnswer`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          assignment_id: assignmentId,
          exercise_id: currentExercise.id,
          answer: answerValue,
          skipped,
        }),
      });
      const data = await res.json().catch(() => ({}));
      setTotalFromServer(data.total);
      return data.is_correct === true;
    } catch {
      return false;
    }
  };

  const handleCorrectAnswer = async (answerValue, skipCheck = false) => {
    const isCorrect = await gradeAnswer(answerValue, skipCheck);
    const newAnswer = {
      exercise_id: currentExercise.id,
      answer: answerValue,
      is_correct: isCorrect,
    };
    const newAnswers = [...answers, newAnswer];
    setAnswers(newAnswers);

    if (isCorrect) {
      toast.success('Correct! 🎉');
      // Show the correct answer running in the phone
      const language = (currentExercise?.language || 'html').toLowerCase();
      const placed = userAnswer.filter(Boolean).map(b => b.value);
      const code = placed.length
        ? joinBlocks(placed, isLineLayout(currentExercise?.blocks, language))
        : freeCode;
      setResultCode({ language, code });
      setShowPhone(true);
    } else {
      toast.error('Not quite right');
    }

    setTimeout(() => {
      if (isLastExercise) {
        handleFinishExam(newAnswers);
      } else {
        setCurrentIndex(i => i + 1);
        setUserAnswer([]);
        setFreeCode('');
        setRunKey(0);
        setShowPhone(false);
        setResultCode(null);
      }
    }, 1500);
  };

  const handleFinishExam = async (finalAnswers = answers) => {
    clearTimeout(timerRef.current);
    let score = finalAnswers.filter(a => a.is_correct).length;
    if (assignmentId) {
      // The server counts the correct answers it recorded; that is the real score
      try {
        const res = await apiFetch(`${API_URL}/api/teacher/completeExam/${assignmentId}`, { method: 'PUT' });
        const data = await res.json().catch(() => ({}));
        if (typeof data.score === 'number') score = data.score;
      } catch (error) {
        console.error('Error completing exam:', error);
      }
    }
    navigate(`/examResult/${exam_id}/${score}/${exercises.length}`);
  };

  // Put a block in a slot. A block can only be in one slot, so moving it
  // from slot 2 to slot 4 empties slot 2.
  const placeBlock = useCallback((index, block) => {
    setUserAnswer(prev => {
      const next = [...prev];
      for (let i = 0; i < next.length; i++) {
        if (next[i]?.id === block.id) next[i] = null;
      }
      next[index] = block;
      return next;
    });
  }, []);

  // Send the blocks in slot order. The server grades by the block text.
  const handleDragSubmit = () => {
    const slotCount = currentExercise.blocks?.length || 0;
    const filled = Array.from({ length: slotCount }, (_, i) => userAnswer[i]);
    if (filled.some(b => !b)) {
      toast.warning('Fill every slot before submitting');
      return;
    }
    handleCorrectAnswer(JSON.stringify(filled.map(b => ({ value: b.value }))));
  };

  const handleFreeCodeSubmit = () => {
    handleCorrectAnswer(freeCode);
  };

  if (loading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '60vh' }}>
        <CircularProgress />
      </Box>
    );
  }

  if (exercises.length === 0) {
    return (
      <Box sx={{ p: 3 }}>
        <Typography color="#fff">No exercises found for this exam.</Typography>
      </Box>
    );
  }

  return (
    <Box sx={{ p: 2, color: '#fff' }}>
      <ToastContainer />

      {/* Header */}
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
        <Typography variant="h5" fontWeight="bold">
          Exercise {currentIndex + 1} of {exercises.length}
        </Typography>
        {timeLeft !== null && (
          <Chip
            icon={<AccessTimeIcon />}
            label={formatTime(timeLeft)}
            color={timeLeft < 60 ? 'error' : 'primary'}
            sx={{ fontSize: 18, p: 1 }}
          />
        )}
      </Box>

      {/* Progress bar */}
      <LinearProgress
        variant="determinate"
        value={(currentIndex / exercises.length) * 100}
        sx={{ mb: 3, height: 8, borderRadius: 4 }}
      />

      {/* Exercise */}
      <Paper sx={{ p: 3, bgcolor: '#193255', minHeight: 400 }}>
        <Typography variant="h6" sx={{ mb: 3, color: '#a0c4ff' }}>
          {currentExercise?.question_text}
        </Typography>

        <Chip
          label={`${currentExercise?.language?.toUpperCase()} — Level ${currentExercise?.level}`}
          sx={{ mb: 3, bgcolor: '#0d1d32', color: '#5698f0' }}
        />

        {/* Level 1 & 2 — Drag & Drop */}
        {currentExercise?.level <= 2 && (
          <GameDndProvider>
            <Box sx={{ display: 'flex', flexDirection: { xs: 'column', lg: 'row' }, gap: 4 }}>
              <Box sx={{ flex: 1 }}>
                <Typography variant="body2" color="#a0c4ff" sx={{ mb: 1 }}>
                  Put the blocks in the right order, then submit:
                </Typography>
                <Box
                  className={isLineLayout(currentExercise.blocks, currentExercise.language) ? 'drop-zones-lines' : undefined}
                  sx={isLineLayout(currentExercise.blocks, currentExercise.language)
                    ? { display: 'flex', flexDirection: 'column', alignItems: 'stretch', gap: 0.75 }
                    : { display: 'flex', flexWrap: 'wrap', gap: 1 }}
                >
                  {currentExercise.blocks?.map((_, i) => (
                    <ExamDropSlot
                      key={i}
                      index={i}
                      block={userAnswer[i]}
                      blocks={currentExercise.blocks}
                      onPlace={placeBlock}
                    />
                  ))}
                </Box>
                <Button variant="contained" sx={{ mt: 2 }} onClick={handleDragSubmit}>
                  ✓ Submit
                </Button>
              </Box>
              <Box sx={{ flex: 1 }}>
                <BlocksDiv availableBlocks={currentExercise.blocks || []} />
              </Box>
            </Box>
          </GameDndProvider>
        )}

        {/* Level 3 — Free Coding */}
        {currentExercise?.level === 3 && (
          <Box sx={{ display: 'flex', gap: 3, flexDirection: { xs: 'column', lg: 'row' } }}>
            <Box sx={{ flex: 1 }}>
              <Editor
                height="300px"
                language={currentExercise.language || 'html'}
                theme="vs-dark"
                value={freeCode}
                onChange={val => setFreeCode(val || '')}
                options={{ fontSize: 13, minimap: { enabled: false }, wordWrap: 'on' }}
              />
              <Box sx={{ display: 'flex', gap: 2, mt: 2 }}>
                <Button variant="outlined" onClick={() => setRunKey(k => k + 1)}>▶ Run</Button>
                <Button variant="contained" onClick={handleFreeCodeSubmit}>✓ Submit</Button>
              </Box>
            </Box>
            <Box sx={{ flex: 1 }}>
              <Typography variant="caption" color="#a0c4ff">Result</Typography>
              <CodeRunner language={currentExercise.language || 'html'} code={freeCode} runKey={runKey} height={300} />
            </Box>
          </Box>
        )}
      </Paper>

      <Button
        variant="text"
        sx={{ mt: 2, color: '#a0c4ff' }}
        onClick={() => handleCorrectAnswer('skipped', true)}
      >
        Skip this exercise →
      </Button>
      {showPhone && resultCode && (
        runnerKind(resultCode.language, resultCode.code) === 'console'
          ? <TerminalPreview language={resultCode.language} code={resultCode.code} onClose={() => setShowPhone(false)} />
          : <Phone language={resultCode.language} code={resultCode.code} onClose={() => setShowPhone(false)} />
      )}
    </Box>
  );
}

export default ExamPage;
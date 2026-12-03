import API_URL from '../../config/api.js';
import apiFetch from '../../config/apiFetch.js';
import { useEffect, useState } from 'react';
import Editor from '../CodeEditor/CodeEditor';
import { useNavigate } from 'react-router-dom';
import { ToastContainer, toast } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';
import { useAuth } from '../Login/AuthContext';
import HintButton from './HintButton';
import { usePoints } from '../PointsContext';
import CodeRunner from '../CodeRunner/CodeRunner';
import { runnerKind } from '../CodeRunner/runnerKind';
import { runTests } from '../CodeRunner/runTests';
import TestResults from '../CodeRunner/TestResults';
import { preloadPython } from '../CodeRunner/runPython';

// Editor language and starter text for each course language
const EDITOR = {
  html: { monaco: 'html', starter: '<!-- Write your HTML here -->\n' },
  css: { monaco: 'css', starter: '/* Write your CSS here */\n' },
  javascript: { monaco: 'javascript', starter: '// Write your JavaScript here\n' },
  python: { monaco: 'python', starter: '# Write your Python here\n' },
};

export default function CodeLevel({
  syllabusId,
  question,
  level,
  qNum,
  lan,
  lanId,
  topic,
  allQuestionNum,
  reward,
  hint,
  onHintUsed,
  questionId,
  tests = [],
}) {
  const language = String(lan || 'html').toLowerCase();
  const editor = EDITOR[language] || EDITOR.html;
  const [code, setCode] = useState(editor.starter);
  const [runKey, setRunKey] = useState(0);
  const [testResults, setTestResults] = useState(null);
  const [checking, setChecking] = useState(false);
  // JavaScript / Python questions with test cases are checked by running them
  const hasTests = tests.length > 0 && (language === 'javascript' || language === 'python');
  const [hasRun, setHasRun] = useState(false);
  const [isCorrect, setIsCorrect] = useState(false);
  const navigate = useNavigate();
  const { userData } = useAuth();
  const { claimQuestionReward } = usePoints();
  const userId = userData?.id;

  // Start downloading Python while the student reads the question
  useEffect(() => {
    if (language === 'python') preloadPython();
  }, [language]);

  const runCode = () => {
    setRunKey((k) => k + 1);
    setHasRun(true);
  };

  const saveProgress = async () => {
    try {
      await apiFetch(`${API_URL}/api/progress/updateProgress`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          student_id: userId,
          syllabus_id: syllabusId,
          language_id: lanId,
          topic_name: topic,
          level,
          questionNum: allQuestionNum
        })
      });
    } catch (error) {
      console.error('Error saving progress:', error);
    }
  };

  const handleSubmit = async () => {
    if (!hasRun && !hasTests) {
      toast.warning('Run your code first!');
      return;
    }

    if (hasTests) {
      setChecking(true);
      setTestResults([]);
      const results = await runTests(language, code, tests, { onProgress: setTestResults });
      setChecking(false);
      const passed = results.filter((r) => r.passed).length;
      if (passed < results.length) {
        toast.error(`${passed} of ${results.length} checks passed. Look at the ones marked ❌.`);
        return;
      }
    }

    // The server checks the code and gives this question's points once
    const result = await claimQuestionReward({ question_id: questionId, code });
    if (!result.ok) {
      toast.error(result.status !== 400
        ? 'Could not check your answer right now. Please try again.'
        : hasTests
          ? 'Your code passes the checks, but it misses something the task asks for (like a loop, a function or a list comprehension). Re-read the task.'
          : 'Not quite yet. Re-read the task and check your code covers every part of it.');
      return;
    }

    setIsCorrect(true);
    toast.success('Great job! Moving to next challenge...');
    await saveProgress();

    setTimeout(() => {
      if (qNum >= allQuestionNum) {
        navigate(`/dashboard/${syllabusId}/${lan}/${topic}/levels/${parseInt(level) + 1}/challenges/1`);
        window.location.reload();
      } else {
        navigate(`/dashboard/${syllabusId}/${lan}/${topic}/levels/${level}/challenges/${qNum + 1}`);
        window.location.reload();
      }
    }, 2000);
  };

  return (
    <div className="flex flex-col lg:flex-row gap-4 w-full h-full text-white">
      {/* Left: question + editor */}
      <div className="flex flex-col gap-4 flex-1">
        <div className="bg-[#1e3a5f] rounded-lg p-4">
          <p className="font-bold text-base md:text-lg">{question}</p>
          <HintButton hint={hint} reward={reward} onHintUsed={onHintUsed} questionId={questionId} />
        </div>

        {hasTests && <TestResults tests={tests} results={testResults} running={checking} />}

        <div className="rounded-lg overflow-hidden border border-[#2d4a6e]">
          <Editor
            height="350px"
            language={editor.monaco}
            theme="vs-dark"
            value={code}
            onChange={(val) => setCode(val || '')}
            options={{
              fontSize: 14,
              minimap: { enabled: false },
              scrollBeyondLastLine: false,
              wordWrap: 'on',
            }}
          />
        </div>

        <div className="flex gap-3">
          <button
            onClick={runCode}
            className="bg-[#4E75FF] hover:bg-[#3a5fd9] text-white font-bold py-2 px-6 rounded-lg transition-colors"
          >
            ▶ Run
          </button>
          <button
            onClick={handleSubmit}
            disabled={isCorrect || checking}
            className="bg-[#FF4CB7] hover:bg-[#e03da0] disabled:opacity-50 text-white font-bold py-2 px-6 rounded-lg transition-colors"
          >
            ✓ Submit
          </button>
        </div>
      </div>

      {/* Right: result of running the code */}
      <div className="flex flex-col flex-1 gap-2">
        <p className="font-bold text-sm text-gray-400 uppercase tracking-wider">
          {runnerKind(language, code) === 'console' ? 'Output' : 'Preview'}
        </p>
        <CodeRunner language={language} code={code} runKey={runKey} height={350} />
      </div>

      <ToastContainer />
    </div>
  );
}
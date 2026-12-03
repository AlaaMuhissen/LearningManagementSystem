import { useEffect, useRef, useState } from 'react';
import { runJavaScript } from './runJavaScript';
import { runPython } from './runPython';
import { buildCssDoc, buildDomJsDoc, buildHtmlDoc } from './previewDocs';
import { LOOP_TIMEOUT_MESSAGE } from './loopGuard';
import { lang, runnerKind, usesInput } from './runnerKind';
import './codeRunner.css';

// A short tip for the errors beginners hit most
const HINTS = [
  [/IndentationError|unexpected indent|expected an indented block/i, 'Check the spaces at the start of your lines. Code inside if, for, while and def must be indented.'],
  [/SyntaxError/i, 'Check for a missing bracket, quote, colon or comma near this line.'],
  [/NameError|ReferenceError|is not defined/i, 'Check the spelling, and make sure you created it before using it.'],
  [/TypeError.*(concatenate|can only|unsupported operand)/i, 'You may be mixing text and numbers. Convert with int() or str().'],
  [/TypeError.*null|Cannot read properties of null/i, "The element wasn't found. Check the id in getElementById or querySelector."],
  [/ValueError: invalid literal for int/i, "int() got text that isn't a whole number. Check your input."],
  [/ZeroDivisionError/i, "You divided by zero, which isn't allowed."],
  [/IndexError|out of range/i, "You used a position that doesn't exist in the list. Remember, the first item is at 0."],
  [/ran for too long/i, 'Make sure the condition of your loop becomes false at some point.'],
  [/Inputs box is empty/i, 'Type the values your program needs in the Inputs box, one per line.'],
];
const hintFor = (message) => HINTS.find(([re]) => re.test(message))?.[1];

// Sample answers for every input() when the student can't type any (drag and drop)
const AUTO_INPUTS = Array.from({ length: 50 }, () => '5');

let tokenCounter = 0;

// A stopped loop is reported without a line (the line would be our guard's),
// and only line numbers inside the student's code are shown
const normalizeError = (error) => {
  if (!error) return error;
  if (String(error.message).includes(LOOP_TIMEOUT_MESSAGE)) return { message: LOOP_TIMEOUT_MESSAGE };
  return { ...error, line: error.line > 0 ? error.line : undefined };
};

/**
 * Runs the student's code and shows the result.
 *
 * Props:
 *  language     'html' | 'css' | 'javascript' | 'python'
 *  code         the code to run
 *  runKey       run again whenever this number changes (0 = not yet)
 *  autoInputs   answer every input() with "5" instead of showing an Inputs box
 *  showCodeOnError  show the code instead of an error (drag-and-drop answers are fragments)
 *  errorNote    show this calm note instead of an error
 *  emptyNote    show this when the code printed nothing
 *  variant      'panel' (default), 'phone' or 'terminal'
 *  height       height of the preview / console
 *  onFinished   ({ ok, output, error }) after each run; output is everything printed
 */
export default function CodeRunner({
  language,
  code,
  runKey = 0,
  autoInputs = false,
  showCodeOnError = false,
  errorNote,
  emptyNote,
  variant = 'panel',
  height = 320,
  onFinished,
}) {
  const [entries, setEntries] = useState([]);
  const [status, setStatus] = useState('idle'); // idle | loading | running | done
  const [error, setError] = useState(null);
  const [page, setPage] = useState(null); // { doc, token }
  const [inputsText, setInputsText] = useState('');
  const [ranCode, setRanCode] = useState('');
  const outputRef = useRef([]);
  const finishedRef = useRef(onFinished);
  finishedRef.current = onFinished;

  const needsInputs = !autoInputs && usesInput(language, code);

  // Run whenever runKey changes
  useEffect(() => {
    if (!runKey) return undefined;
    const kind = runnerKind(language, code);
    const inputs = autoInputs ? AUTO_INPUTS : inputsText.split('\n').filter((l, i, all) => l !== '' || i < all.length - 1);
    let cancelled = false;

    outputRef.current = [];
    setEntries([]);
    setError(null);
    setRanCode(code);

    const push = (entry) => {
      if (cancelled) return;
      outputRef.current.push(entry);
      setEntries((prev) => [...prev, entry]);
    };
    const report = (result) => {
      if (cancelled) return;
      setStatus('done');
      result = { ...result, error: normalizeError(result.error) };
      if (!result.ok) setError(result.error);
      const output = outputRef.current
        .filter((e) => e.type === 'stdout' || e.type === 'input')
        .map((e) => e.text).join('');
      finishedRef.current?.({ ok: result.ok, output, error: result.error });
    };

    if (kind === 'unsupported') {
      setPage(null);
      report({ ok: false, error: { message: `${language} can't run in the browser yet.` } });
      return () => { cancelled = true; };
    }

    if (kind === 'page') {
      const token = `cq-${Date.now()}-${++tokenCounter}`;
      const l = lang(language);
      const doc = l === 'css' ? buildCssDoc(code, token)
        : l === 'html' || /^\s*</.test(code) ? buildHtmlDoc(code, token, inputs)
          : buildDomJsDoc(code, token, inputs);
      setStatus('running');
      setPage({ doc, token });

      let settle = null;
      let pageError = null;
      const onMessage = (event) => {
        const data = event.data;
        if (!data || data.__cq !== token) return;
        if (data.type === 'loaded') {
          settle = setTimeout(() => report(pageError ? { ok: false, error: pageError } : { ok: true }), 400);
        } else if (data.type === 'error') {
          pageError = normalizeError(JSON.parse(data.text));
          setError(pageError);
        } else {
          push({ type: data.type, text: data.text });
        }
      };
      window.addEventListener('message', onMessage);
      return () => {
        cancelled = true;
        clearTimeout(settle);
        window.removeEventListener('message', onMessage);
      };
    }

    // Console: JavaScript in a worker, or Python
    setPage(null);
    setStatus('running');
    const options = { inputs, onOutput: push, onStatus: (s) => !cancelled && setStatus(s) };
    const runner = lang(language) === 'python' ? runPython : runJavaScript;
    runner(code, options).then(report);
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [runKey]);

  const isPhone = variant === 'phone' || variant === 'terminal';
  const kind = page ? 'page' : 'console';
  const showConsole = kind === 'console' || entries.length > 0 || (error && !showCodeOnError);

  return (
    <div className={`cq-runner cq-runner-${variant}`} style={isPhone ? undefined : { minHeight: height }}>
      {needsInputs && !isPhone && (
        <label className="cq-inputs">
          <span className="cq-inputs-label">Inputs, one per line (what your program reads with {lang(language) === 'python' ? 'input()' : 'prompt()'})</span>
          <textarea
            value={inputsText}
            onChange={(e) => setInputsText(e.target.value)}
            rows={3}
            placeholder={'Lina\n12'}
            spellCheck={false}
          />
        </label>
      )}

      {status === 'idle' && (
        <div className="cq-placeholder" style={isPhone ? undefined : { minHeight: height }}>
          Press ▶ Run to see your output
        </div>
      )}

      {page && (
        <iframe
          key={page.token}
          title="Preview"
          className="cq-page"
          srcDoc={page.doc}
          sandbox="allow-scripts allow-forms"
          style={isPhone ? undefined : { height: kind === 'page' && showConsole ? Math.round(height * 0.62) : height }}
        />
      )}

      {status !== 'idle' && showCodeOnError && error ? (
        <div className="cq-console">
          <div className="cq-system">{"Here's the code you built:"}</div>
          <pre className="cq-code">{ranCode}</pre>
        </div>
      ) : status !== 'idle' && showConsole && (
        <div className="cq-console" style={isPhone || page ? undefined : { minHeight: height }}>
          <div className="cq-console-title">{page ? 'Console' : 'Output'}</div>
          {status === 'loading' && <div className="cq-system">Starting Python… (only slow the first time)</div>}
          <pre className="cq-output">
            {entries.map((e, i) => <span key={i} className={`cq-${e.type}`}>{e.text}</span>)}
          </pre>
          {error && errorNote && <div className="cq-system">{errorNote}</div>}
          {error && !errorNote && (
            <div className="cq-error">
              <div>⚠ {error.line ? `Line ${error.line}: ` : ''}{error.message}</div>
              {hintFor(error.message) && <div className="cq-hint">💡 {hintFor(error.message)}</div>}
            </div>
          )}
          {status === 'done' && !error && entries.length === 0 && (
            <div className="cq-system">{emptyNote || `Your code ran, but didn't print anything. Use ${lang(language) === 'python' ? 'print()' : 'console.log()'} to show a result.`}</div>
          )}
          {status === 'running' && <div className="cq-system">Running…</div>}
        </div>
      )}
    </div>
  );
}

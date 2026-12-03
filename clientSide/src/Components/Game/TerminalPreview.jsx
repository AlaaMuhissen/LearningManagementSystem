import { useState } from 'react';
import CodeRunner from '../CodeRunner/CodeRunner';
import '../../styles/phone.css';
import '../../styles/terminal.css';

/**
 * After a correct drag-and-drop answer in JavaScript or Python: a terminal
 * window with the code the student built, the command that runs it, and what
 * it printed. (HTML and CSS answers use the Phone instead.)
 */
export default function TerminalPreview({ language, code, onClose }) {
  const [runCount, setRunCount] = useState(1);
  const isPython = language === 'python';
  const file = isPython ? 'main.py' : 'main.js';
  const lines = code.split('\n');

  return (
    <div className="phone-overlay">
      <div className="phone-backdrop" onClick={onClose} />

      <div className="phone-topbar">
        <div className="phone-success-banner">
          <span className="phone-success-icon">💻</span>
          <div>
            <div className="phone-success-title">{"Correct! Here's your code running"}</div>
            <div className="phone-success-sub">This is what a programmer sees in the terminal</div>
          </div>
        </div>
        <button className="phone-close-btn" onClick={onClose} title="Close and continue">
          ✕ Next
        </button>
      </div>

      <div className="term-window">
        <div className="term-titlebar">
          <span className="term-dot term-red" />
          <span className="term-dot term-yellow" />
          <span className="term-dot term-green" />
          <span className="term-title">{file}</span>
          <button className="term-rerun" onClick={() => setRunCount((n) => n + 1)} title="Run again">↻ Run again</button>
        </div>

        <div className="term-editor">
          {lines.map((line, i) => (
            <div key={i} className="term-line">
              <span className="term-gutter">{i + 1}</span>
              <span className="term-code">{line || ' '}</span>
            </div>
          ))}
        </div>

        <div className="term-shell">
          <div className="term-prompt">
            <span className="term-path">~/codequest</span> $ {isPython ? 'python' : 'node'} {file}
          </div>
          <CodeRunner
            key={runCount}
            language={language}
            code={code}
            runKey={1}
            autoInputs
            variant="terminal"
            emptyNote="✓ Ran with no errors (this code doesn't print anything)"
            errorNote="This piece needs more code around it to run on its own, but you put it together correctly ✓"
          />
        </div>
      </div>
    </div>
  );
}

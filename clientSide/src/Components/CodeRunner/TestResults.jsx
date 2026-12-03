import { describeTest } from './runTests';
import './codeRunner.css';

/**
 * The checks a question's code must pass.
 * Before submitting: the list of checks (as examples of what the code should do).
 * After: ✅ / ❌ for each, with what was expected and what the code printed.
 */
export default function TestResults({ tests, results, running }) {
  if (!tests?.length) return null;
  const byIndex = (i) => results?.[i];
  const passedCount = results?.filter((r) => r.passed).length ?? 0;

  return (
    <div className="cq-tests">
      <div className="cq-tests-title">
        {results?.length === tests.length && !running
          ? `${passedCount} of ${tests.length} checks passed`
          : running ? 'Checking your code…' : 'Your code will be checked with'}
      </div>
      <ul>
        {tests.map((test, i) => {
          const r = byIndex(i);
          const icon = !r ? (running ? '⏳' : '•') : r.passed ? '✅' : '❌';
          return (
            <li key={i} className={r ? (r.passed ? 'cq-test-pass' : 'cq-test-fail') : undefined}>
              <span className="cq-test-icon">{icon}</span>
              <div>
                <code>{describeTest(test)}</code>
                {r && !r.passed && (
                  <div className="cq-test-detail">
                    {r.error
                      ? `⚠ ${r.error.line ? `Line ${r.error.line}: ` : ''}${r.error.message}`
                      : test.call
                        ? `Your code gave: ${r.got || '(nothing)'}`
                        : `Your program printed: ${r.got ? r.got.split('\n').join(' / ') : '(nothing)'}`}
                    {r.hint && <div className="cq-hint">💡 {r.hint}</div>}
                  </div>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

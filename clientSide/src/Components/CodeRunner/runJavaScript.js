import { consoleRuntime } from './consoleRuntime';
import { addLoopGuards, LOOP_GUARD_RUNTIME, LOOP_TIMEOUT_MESSAGE } from './loopGuard';

// How long code may run in total, including timers it started
const RUN_LIMIT_MS = 5000;
// After the code finishes, keep listening this long for setTimeout callbacks
const SETTLE_MS = 400;

function buildWorkerSource(code, inputs) {
  const prelude =
    'var __cqSend = function (type, text) { postMessage({ type: type, text: text }); };\n' +
    consoleRuntime(JSON.stringify(inputs)) + '\n' +
    LOOP_GUARD_RUNTIME + '\n';
  const preludeLines = prelude.split('\n').length - 1;
  const source = prelude + addLoopGuards(code) + "\n;postMessage({ type: 'done' });\n";
  return { source, preludeLines };
}

// "Uncaught ReferenceError: x is not defined" -> "ReferenceError: x is not defined"
const cleanMessage = (message) => String(message || 'Error').replace(/^Uncaught\s+/, '');

/**
 * Run plain JavaScript (no page) in a Web Worker: isolated from the app, no
 * access to the login, and stoppable. Output arrives through onOutput({type, text})
 * with type 'stdout' | 'stderr' | 'warn' | 'input'.
 * Resolves to { ok, error?: { message, line? } }.
 */
export function runJavaScript(code, { inputs = [], onOutput = () => {} } = {}) {
  const { source, preludeLines } = buildWorkerSource(code, inputs);
  const url = URL.createObjectURL(new Blob([source], { type: 'text/javascript' }));
  const worker = new Worker(url);

  return new Promise((resolve) => {
    let finished = false;
    let settleTimer = null;

    const finish = (result) => {
      if (finished) return;
      finished = true;
      clearTimeout(limitTimer);
      clearTimeout(settleTimer);
      worker.terminate();
      URL.revokeObjectURL(url);
      resolve(result);
    };

    const limitTimer = setTimeout(
      () => finish({ ok: false, error: { message: LOOP_TIMEOUT_MESSAGE } }),
      RUN_LIMIT_MS,
    );

    worker.onmessage = ({ data }) => {
      if (data.type === 'done') {
        settleTimer = setTimeout(() => finish({ ok: true }), SETTLE_MS);
        return;
      }
      onOutput(data);
    };

    // Syntax errors and uncaught runtime errors (also inside timers)
    worker.onerror = (event) => {
      event.preventDefault();
      const line = event.lineno ? event.lineno - preludeLines : undefined;
      finish({
        ok: false,
        error: { message: cleanMessage(event.message), line: line > 0 ? line : undefined },
      });
    };
  });
}

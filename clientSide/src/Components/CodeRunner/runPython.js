import { INPUT_MISSING_MESSAGE } from './consoleRuntime';
import { LOOP_TIMEOUT_MESSAGE } from './loopGuard';

// Pyodide (Python in the browser), loaded from jsDelivr's mirror of the npm
// package the first time a student runs Python. About 12 MB, cached afterwards.
// Override with VITE_PYODIDE_INDEX_URL to self-host it.
export const PYODIDE_INDEX_URL =
  import.meta.env.VITE_PYODIDE_INDEX_URL || 'https://cdn.jsdelivr.net/npm/pyodide@0.29.5/';

// Time a program may run, counted after Python has loaded
const RUN_LIMIT_MS = 6000;

let worker = null;
const getWorker = () => {
  if (!worker) {
    worker = new Worker(new URL('./pythonWorker.js', import.meta.url));
  }
  return worker;
};

// Load Python in the background (e.g. when a Python page opens) so the first Run is fast
export function preloadPython() {
  return runPython('');
}

let queue = Promise.resolve();
let nextId = 1;

/**
 * Run Python code. onOutput({type, text}) streams 'stdout' | 'stderr' | 'input'.
 * onStatus('loading' | 'running') tells the UI when Python is still downloading.
 * Resolves to { ok, error?: { message, line? } }. Runs are queued one at a time.
 */
export function runPython(code, { inputs = [], onOutput = () => {}, onStatus = () => {} } = {}) {
  const run = () => new Promise((resolve) => {
    const w = getWorker();
    const id = nextId++;
    let limitTimer = null;

    const finish = (result) => {
      clearTimeout(limitTimer);
      w.removeEventListener('message', onMessage);
      resolve(result);
    };

    function onMessage({ data }) {
      if (data.id !== id) return;
      if (data.type === 'status') {
        onStatus(data.text);
        if (data.text === 'running') {
          limitTimer = setTimeout(() => {
            // The only way to stop running Python is to stop its worker
            w.terminate();
            worker = null;
            finish({ ok: false, error: { message: LOOP_TIMEOUT_MESSAGE } });
          }, RUN_LIMIT_MS);
        }
        return;
      }
      if (data.type === 'done') return finish({ ok: true });
      if (data.type === 'error') return finish({ ok: false, error: JSON.parse(data.text) });
      onOutput(data);
    }

    w.addEventListener('message', onMessage);
    w.postMessage({ id, code, inputs, indexURL: PYODIDE_INDEX_URL, missingInputMessage: INPUT_MISSING_MESSAGE });
  });

  queue = queue.then(run, run);
  return queue;
}

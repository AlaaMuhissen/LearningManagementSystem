/* eslint-disable no-restricted-globals */
/* global loadPyodide, importScripts */
// Runs Python with Pyodide (real CPython compiled to WebAssembly) off the main
// thread, so a slow or endless program can't freeze the page.

let pyodidePromise = null;
const decoder = new TextDecoder();

// input() reads from the student's Inputs box and echoes like a terminal
const SETUP = `
import builtins, json, sys
_cq_inputs = iter(json.loads(_cq_inputs_json))
def _cq_input(prompt=''):
    sys.stdout.write(str(prompt))
    sys.stdout.flush()
    try:
        value = next(_cq_inputs)
    except StopIteration:
        raise EOFError(_cq_missing_input) from None
    _cq_echo(value + '\\n')
    return value
builtins.input = _cq_input
`;

let runId = 0;
const send = (type, text) => self.postMessage({ id: runId, type, text });

self.onmessage = async ({ data }) => {
  const { id, code, inputs, indexURL, missingInputMessage } = data;
  runId = id;

  let py;
  try {
    if (!pyodidePromise) {
      send('status', 'loading');
      importScripts(`${indexURL}pyodide.js`);
      pyodidePromise = loadPyodide({ indexURL });
    }
    py = await pyodidePromise;
  } catch (error) {
    pyodidePromise = null;
    send('error', JSON.stringify({ message: `Python couldn't start (${error.message}). Check your connection and try again.` }));
    return;
  }

  send('status', 'running');
  py.setStdout({ write: (buf) => { send('stdout', decoder.decode(buf)); return buf.length; } });
  py.setStderr({ write: (buf) => { send('stderr', decoder.decode(buf)); return buf.length; } });
  py.globals.set('_cq_inputs_json', JSON.stringify(inputs || []));
  py.globals.set('_cq_missing_input', missingInputMessage);
  py.globals.set('_cq_echo', (text) => send('input', text));

  // Each run gets a fresh set of variables
  const namespace = py.globals.get('dict')();
  try {
    await py.runPythonAsync(SETUP);
    await py.runPythonAsync(code, { globals: namespace, filename: '<main>' });
    await py.runPythonAsync('import sys\nsys.stdout.flush()\nsys.stderr.flush()');
    send('done', '');
  } catch (error) {
    try { await py.runPythonAsync('import sys\nsys.stdout.flush()'); } catch { /* ignore */ }
    send('error', JSON.stringify(parsePythonError(String(error.message || error))));
  } finally {
    namespace.destroy();
  }
};

// Turn a traceback into "line 3" + "NameError: name 'x' is not defined"
function parsePythonError(traceback) {
  const lines = traceback.trim().split('\n');
  let line;
  for (const l of lines) {
    const m = /File "<main>", line (\d+)/.exec(l);
    if (m) line = Number(m[1]);
  }
  const message = lines[lines.length - 1] || 'Error';
  return { message, line };
}

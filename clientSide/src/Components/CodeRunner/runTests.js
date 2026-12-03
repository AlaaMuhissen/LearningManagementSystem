import { runJavaScript } from './runJavaScript';
import { runPython } from './runPython';

/*
 * Checks a student's program against test cases by running it.
 *
 * Two kinds of test (from the question_test table):
 *  - call:    { call: "largest([3, 9, 2])", expected: "9" }
 *             The student's code runs, then the call is printed; the last line
 *             printed must equal `expected`.
 *  - program: { inputs: ["3", "9", "7"], expected: "Too low\nToo high\nCorrect" }
 *             The program runs with these inputs; each expected line must appear
 *             in the output, in that order (inside a longer line is fine).
 *
 * Comparisons ignore case, spaces, the kind of quotes, and a trailing ".0"
 * on whole numbers (80.0 = 80), so formatting differences don't fail a test.
 */

// For values: "['a', 'b']" == '["a","b"]', "80.0" == "80"
export const normalizeValue = (text) =>
  String(text)
    .toLowerCase()
    .replace(/["`]/g, "'")
    .replace(/(\d)\.0(?!\d)/g, '$1')
    .replace(/\s+/g, '');

// For printed lines: keep letters, digits, and . - * only ("0: apple" contains "0 apple")
const normalizeLine = (text) => String(text).toLowerCase().replace(/[^a-z0-9.*-]/g, '');

const lastLine = (output) => {
  const lines = output.split('\n').map((l) => l.trim()).filter(Boolean);
  return lines[lines.length - 1] ?? '';
};

function linesAppearInOrder(output, expected) {
  const outLines = output.split('\n').map(normalizeLine).filter(Boolean);
  let from = 0;
  for (const want of expected.split('\n').map(normalizeLine).filter(Boolean)) {
    const at = outLines.findIndex((line, i) => i >= from && line.includes(want));
    if (at === -1) return false;
    from = at + 1;
  }
  return true;
}

function programFor(language, code, test) {
  if (!test.call) return code;
  return language === 'python'
    ? `${code}\nprint(${test.call})`
    : `${code}\n;console.log(${test.call});`;
}

/** Describe a test for the student: "largest([3, 9, 2]) → 9" */
export function describeTest(test) {
  if (test.description) return test.description;
  if (test.call) return `${test.call} → ${test.expected}`;
  const inputs = test.inputs?.length ? `With inputs ${test.inputs.join(', ')}, prints` : 'Prints';
  return `${inputs}: ${test.expected.split('\n').join(' / ')}`;
}

/**
 * Run every test, one after another. onProgress(results) is called after each.
 * Returns [{ test, passed, got, error, hint }].
 */
export async function runTests(language, code, tests, { onProgress = () => {} } = {}) {
  const lang = String(language).toLowerCase();
  const runner = lang === 'python' ? runPython : runJavaScript;
  const results = [];

  for (const test of tests) {
    let output = '';
    const onOutput = (e) => { if (e.type === 'stdout') output += e.text; };
    const result = await runner(programFor(lang, code, test), { inputs: test.inputs || [], onOutput });

    let passed = false;
    let got = test.call ? lastLine(output) : output.trim();
    let hint;
    if (!result.ok) {
      got = '';
    } else if (test.call) {
      passed = normalizeValue(got) === normalizeValue(test.expected);
      if (!passed && /^(none|undefined)$/i.test(got)) {
        hint = lang === 'python'
          ? 'Your function gave back None. Use return instead of print to give back the result.'
          : 'Your function gave back undefined. Use return to give back the result.';
      }
    } else {
      passed = linesAppearInOrder(output, test.expected);
    }

    results.push({
      test,
      passed,
      got,
      hint,
      error: result.ok ? undefined : {
        message: result.error?.message,
        // The call line we add is after the student's code: don't blame a line they can't see
        line: test.call && result.error?.line > code.split('\n').length ? undefined : result.error?.line,
      },
    });
    onProgress([...results]);
  }
  return results;
}

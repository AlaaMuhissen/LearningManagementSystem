// Stops code that never ends (while (true) {}, a loop whose counter never
// changes...) instead of letting it freeze the student's browser.
//
// addLoopGuards() puts a call to __cqLoopCheck() at the start of every
// for / while / do loop body. LOOP_GUARD_RUNTIME defines that function: a
// timer marks every 200 ms that the page is still responsive; when a loop
// keeps the page busy for more than 2.5 s without letting the timer run, the
// check throws and the loop stops with a message the student understands.

export const LOOP_TIMEOUT_MESSAGE =
  'Your code ran for too long and was stopped. Does one of your loops never end?';

export const LOOP_GUARD_RUNTIME = `
var __cqAlive = Date.now(), __cqTicks = 0;
setInterval(function () { __cqAlive = Date.now(); }, 200);
function __cqLoopCheck() {
  if ((++__cqTicks & 1023) === 0 && Date.now() - __cqAlive > 2500) {
    throw new RangeError(${JSON.stringify(LOOP_TIMEOUT_MESSAGE)});
  }
}`;

const GUARD = ' __cqLoopCheck();';

// Index just past a string or template literal starting at `start`
function skipString(code, start) {
  const quote = code[start];
  let i = start + 1;
  while (i < code.length && code[i] !== quote) {
    if (code[i] === '\\') i++;
    i++;
  }
  return i + 1;
}

function skipSpace(code, i) {
  while (i < code.length && /\s/.test(code[i])) i++;
  return i;
}

/**
 * Insert a loop check after the opening brace of each for/while/do loop.
 * Comments and strings are copied untouched. Loops whose body has no braces
 * (`while (x) x--;`) are left alone; in a Web Worker the run timeout still
 * stops them.
 */
export function addLoopGuards(code) {
  let out = '';
  let i = 0;
  const n = code.length;

  while (i < n) {
    const c = code[i];

    if (c === '/' && code[i + 1] === '/') {
      const end = code.indexOf('\n', i);
      const j = end === -1 ? n : end;
      out += code.slice(i, j);
      i = j;
      continue;
    }
    if (c === '/' && code[i + 1] === '*') {
      const end = code.indexOf('*/', i + 2);
      const j = end === -1 ? n : end + 2;
      out += code.slice(i, j);
      i = j;
      continue;
    }
    if (c === '"' || c === "'" || c === '`') {
      const j = skipString(code, i);
      out += code.slice(i, j);
      i = j;
      continue;
    }

    const keyword = /^(for|while|do)\b/.exec(code.slice(i, i + 6));
    const atWordStart = !/[\w$.]/.test(code[i - 1] || '');
    if (keyword && atWordStart) {
      const kw = keyword[1];
      let k = skipSpace(code, i + kw.length);

      if (kw === 'do') {
        if (code[k] === '{') {
          out += code.slice(i, k + 1) + GUARD;
          i = k + 1;
          continue;
        }
      } else if (code[k] === '(') {
        // Find the matching ")" of the loop header
        let depth = 0;
        let p = k;
        while (p < n) {
          const ch = code[p];
          if (ch === '"' || ch === "'" || ch === '`') {
            p = skipString(code, p);
            continue;
          }
          if (ch === '(') depth++;
          else if (ch === ')' && --depth === 0) break;
          p++;
        }
        const q = skipSpace(code, p + 1);
        if (code[q] === '{') {
          out += code.slice(i, q + 1) + GUARD;
          i = q + 1;
          continue;
        }
      }
      out += kw;
      i += kw.length;
      continue;
    }

    out += c;
    i++;
  }
  return out;
}

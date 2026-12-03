// Drag-and-drop blocks are laid out the way the code is written: blocks that
// belong to the same line of code share a row, and each new line starts a new
// row. So `let | name | = | "Alaa" | ;` is one row, while
// `function area(w, h) { | return w * h; | }` is three rows, one under another,
// and `display: | flex;` stays together on one row inside a CSS rule.
//
// The rows are worked out from the correct answer, so the slots form the same
// rows for every student.

// Brackets ( and [ still open after this text (strings are skipped)
function openBrackets(text) {
  let depth = 0;
  let quote = null;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quote) {
      if (c === '\\') i++;
      else if (c === quote) quote = null;
      continue;
    }
    if (c === '"' || c === "'" || c === '`') quote = c;
    else if (c === '(' || c === '[') depth++;
    else if (c === ')' || c === ']') depth--;
  }
  return depth;
}

// ---- Python ----
const PY_COMPOUND = /^\s*(if|elif|else|for|while|def|class|with|try|except|finally)\b/;
const pyLineDone = (line) => {
  if (openBrackets(line) > 0) return false;
  // `for i in` is not done until `range(1, 6):` arrives
  if (PY_COMPOUND.test(line) && !/:\s*$/.test(line)) return false;
  return true;
};
const pyStartsStatement = (block) =>
  /^\s+\S/.test(block) // indented: a new line inside a block
  || (PY_COMPOUND.test(block) && /:\s*$/.test(block)) // `else:` yes, `else "Minor"` (an expression) no
  || /^\s*(return|print|import|from|pass|break|continue)\b/.test(block)
  || /^\s*[\w.[\]'"]+(\s*,\s*[\w.]+)*\s*(=|\+=|-=|\*=|\/=)(?!=)/.test(block) // assignment
  || /^\s*[\w.]+\(/.test(block); // a call

// ---- JavaScript / CSS ----
const braceLineDone = (line) => openBrackets(line) <= 0 && /[;{}]\s*$/.test(line);

// ---- HTML ----
const VOID = /^(img|input|br|hr|meta|link|source)$/i;
const CONTAINER = /^(html|head|body|div|section|header|footer|main|nav|ul|ol|table|thead|tbody|tr|form|select|figure|article|aside)$/i;
const tagsIn = (text) => [...text.matchAll(/<(\/?)([a-zA-Z][\w-]*)[^>]*>/g)].map((m) => ({ close: !!m[1], name: m[2] }));
function htmlBreakAfter(line, next) {
  if (!next.trim().startsWith('<')) return false;
  if ((line.match(/</g) || []).length > (line.match(/>/g) || []).length) return false; // inside a tag
  const tags = tagsIn(line);
  const last = tags[tags.length - 1];
  if (!last) return false;
  // Keep a closing tag on the line that opened its element: <a href="#"> <img> </a>
  const closing = /^<\/([a-zA-Z][\w-]*)/.exec(next.trim());
  if (closing) {
    const open = tags.filter((t) => !t.close && t.name === closing[1]).length;
    const closed = tags.filter((t) => t.close && t.name === closing[1]).length;
    if (open > closed) return false;
  }
  if (last.close) return true; // </li> | <li>
  if (VOID.test(last.name) && /<[^>]*>\s*$/.test(line)) return true; // <img ...> | <figcaption>
  if (CONTAINER.test(last.name) && tags.length === 1) return true; // <ul> | <li>
  return false;
}

/**
 * Split the blocks of a correct answer into rows (lines of code).
 * Returns an array of rows, each an array of block indexes.
 */
export function groupIntoLines(blocks, language) {
  const lang = String(language || '').toLowerCase();
  const values = (blocks || []).map((b) => String(b?.value ?? b ?? ''));
  const rows = [];
  let row = [];
  let line = '';

  values.forEach((value, i) => {
    row.push(i);
    line = line ? `${line} ${value.trim()}` : value;
    const next = values[i + 1];
    if (next === undefined) return;

    let breakHere;
    if (lang === 'python') breakHere = pyLineDone(line) && pyStartsStatement(next);
    else if (lang === 'html') breakHere = htmlBreakAfter(line, next);
    else breakHere = braceLineDone(line);

    if (breakHere) {
      rows.push(row);
      row = [];
      line = '';
    }
  });
  if (row.length) rows.push(row);
  return rows;
}

/** Code from the blocks placed in the slots: blocks in a row joined with spaces, rows with line breaks. */
export function joinRows(rows, valueAt) {
  return rows
    .map((row) => row.map((i, k) => (k === 0 ? valueAt(i) : valueAt(i).trim())).join(' '))
    .join('\n');
}

// ---- Exams ----
// Exam blocks arrive shuffled (the correct order is secret), so rows can't be
// worked out from the answer. Instead: if most blocks look like whole lines,
// stack the slots; otherwise keep one row.

const NEUTRAL = /^[{}()[\];,]+$/;

function looksLikeLine(value, language) {
  const v = value.trim();
  if (/\S\s+\S/.test(v)) return true;                      // several words: return w * h;
  if (/^[\w.$]+\(.*\)\s*;?$/.test(v)) return true;         // a call: print(unique), console.log(i);
  if (/[;{]$/.test(v) && /[(.=]/.test(v)) return true;     // a statement: x=1;
  if (/<(\w+)[^>]*>.*<\/\1>/.test(v)) return true;         // a whole element: <td>Lina</td>
  if (language === 'python' && /^(else|try|finally)\s*:$/.test(v)) return true;
  return false;
}

/** True when most blocks are whole lines of code (order doesn't matter). */
export function isLineLayout(blocks, language) {
  const lang = String(language || '').toLowerCase();
  const values = (blocks || [])
    .map((b) => String(b?.value ?? b ?? ''))
    .filter((v) => v.trim() && !NEUTRAL.test(v.trim()));
  if (values.length < 2) return false;
  const lines = values.filter((v) => looksLikeLine(v, lang)).length;
  return lines / values.length >= 0.6;
}

/** Join placed exam blocks: line breaks when stacked, spaces when in one row. */
export function joinBlocks(values, lineLayout) {
  return values.join(lineLayout ? '\n' : ' ');
}

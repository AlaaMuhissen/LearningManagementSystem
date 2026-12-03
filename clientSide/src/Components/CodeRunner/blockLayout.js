// Drag-and-drop blocks come in two styles:
//  - tokens:  let | name | = | "Alaa" | ;          -> one row, joined with spaces
//  - lines:   function area(w, h) { | return w * h; | }   -> one under another, joined with line breaks
// A question is laid out as lines when most of its blocks look like whole lines of code.

// Lone punctuation ( } ); ; ) fits either style, so it doesn't count
const NEUTRAL = /^[{}()[\];,]+$/;

function looksLikeLine(value, language) {
  const v = value.trim();
  if (/\S\s+\S/.test(v)) return true;                              // several words: return w * h;
  if (/^[\w.$]+\(.*\)\s*;?$/.test(v)) return true;                 // a call: print(unique), console.log(i);
  if (/[;{]$/.test(v) && /[(.=]/.test(v)) return true;             // a statement: x=1;
  if (/<(\w+)[^>]*>.*<\/\1>/.test(v)) return true;                 // a whole element: <td>Lina</td>
  if (language === 'python' && /^(else|try|finally)\s*:$/.test(v)) return true;
  return false;
}

/** True when the blocks of this question are whole lines of code. */
export function isLineLayout(blocks, language) {
  const lang = String(language || '').toLowerCase();
  const values = (blocks || [])
    .map((b) => String(b?.value ?? b ?? ''))
    .filter((v) => v.trim() && !NEUTRAL.test(v.trim()));
  if (values.length < 2) return false;
  const lines = values.filter((v) => looksLikeLine(v, lang)).length;
  return lines / values.length >= 0.6;
}

/** Put the placed blocks together into code the same way they are laid out. */
export function joinBlocks(values, lineLayout) {
  return values.join(lineLayout ? '\n' : ' ');
}

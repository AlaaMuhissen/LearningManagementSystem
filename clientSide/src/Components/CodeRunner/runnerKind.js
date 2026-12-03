export const lang = (language) => String(language || '').toLowerCase();

/** JavaScript that touches the page needs a page to run on. */
export const isDomJavaScript = (code) =>
  /\bdocument\b|\bwindow\s*\.|getElementById|querySelector|addEventListener|innerHTML|textContent|classList/.test(code || '');

/**
 * How code is shown:
 *  'page'    HTML / CSS, or JavaScript that uses the page: a live preview
 *  'console' JavaScript / Python output, like a terminal
 */
export function runnerKind(language, code) {
  const l = lang(language);
  if (l === 'html' || l === 'css') return 'page';
  if (l === 'javascript' || l === 'js') {
    if (/^\s*</.test(code || '')) return 'page'; // they wrote an HTML page with a script
    return isDomJavaScript(code) ? 'page' : 'console';
  }
  if (l === 'python') return 'console';
  return 'unsupported';
}

/** Does the program read input (Python input(), JavaScript prompt())? */
export function usesInput(language, code) {
  const l = lang(language);
  if (l === 'python') return /\binput\s*\(/.test(code || '');
  if (l === 'javascript' || l === 'js') return /\bprompt\s*\(/.test(code || '');
  return false;
}

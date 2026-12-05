// Turns the block list into HTML and CSS, and builds the preview page.

import { addLoopGuards, LOOP_GUARD_RUNTIME } from '../CodeRunner/loopGuard';
import { FORMAT_RUNTIME } from '../CodeRunner/consoleRuntime';

export const STICKERS = [
  '⭐', '🌈', '🐱', '🐶', '🦄', '🐼', '🦊', '🐢',
  '⚽', '🏀', '🎮', '🎨', '🎵', '📚', '🚀', '🌍',
  '🍕', '🍦', '🍩', '🍉', '🌸', '🌻', '🔥', '💎',
  '❤️', '😎', '🤖', '👾', '🏆', '🎉',
];

export const FONTS = {
  fun: { label: 'Fun', css: '"Comic Sans MS", "Chalkboard SE", "Comic Neue", cursive' },
  clean: { label: 'Clean', css: 'system-ui, -apple-system, "Segoe UI", sans-serif' },
  classic: { label: 'Classic', css: 'Georgia, "Times New Roman", serif' },
  code: { label: 'Code', css: '"Courier New", monospace' },
};

export const COLORS = {
  background: ['#ffffff', '#fef3c7', '#dbeafe', '#dcfce7', '#fce7f3', '#ede9fe', '#1e293b', '#0f172a'],
  text: ['#1f2937', '#ffffff', '#7c2d12', '#1e3a8a', '#14532d'],
  accent: ['#6366f1', '#ef4444', '#f97316', '#10b981', '#ec4899', '#0ea5e9', '#eab308'],
};

// What each block is, what it starts with, and how it is described in the editor
export const BLOCK_TYPES = {
  title: { label: 'Title', emoji: '🔠', tag: 'h1', make: () => ({ text: 'My awesome website' }) },
  heading: { label: 'Heading', emoji: '🔤', tag: 'h2', make: () => ({ text: 'About me' }) },
  text: { label: 'Text', emoji: '📝', tag: 'p', make: () => ({ text: '' }) },
  stickers: { label: 'Stickers', emoji: '⭐', tag: 'div', make: () => ({ items: [] }) },
  list: { label: 'List', emoji: '📋', tag: 'ul', make: () => ({ items: ['', '', ''], ordered: false }) },
  button: { label: 'Button', emoji: '🔘', tag: 'button', make: () => ({ text: 'Click me' }) },
  divider: { label: 'Line', emoji: '➖', tag: 'hr', make: () => ({}) },
};

export const DEFAULT_THEME = {
  background: '#ffffff',
  text: '#1f2937',
  accent: '#6366f1',
  font: 'fun',
};

export const emptySite = () => ({ theme: { ...DEFAULT_THEME }, blocks: [] });

let nextId = 0;
export const newBlock = (type) => ({
  id: `${Date.now().toString(36)}-${(nextId++).toString(36)}`,
  type,
  ...BLOCK_TYPES[type].make(),
});

/** Accepts whatever came back from the server and returns a valid site. */
export function normalizeSite(data) {
  const theme = { ...DEFAULT_THEME, ...(data?.theme || {}) };
  const blocks = Array.isArray(data?.blocks)
    ? data.blocks.filter((b) => b && BLOCK_TYPES[b.type]).map((b) => ({ ...b, id: b.id || newBlock(b.type).id }))
    : [];
  return { theme, blocks };
}

const esc = (s) =>
  String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

function blockHtml(block) {
  switch (block.type) {
    case 'title':
      return `<h1>${esc(block.text)}</h1>`;
    case 'heading':
      return `<h2>${esc(block.text)}</h2>`;
    case 'text':
      return `<p>${esc(block.text).replace(/\n/g, '<br>')}</p>`;
    case 'stickers': {
      const items = (block.items || []).map((s) => `  <span class="sticker">${esc(s)}</span>`);
      return `<div class="stickers">\n${items.join('\n')}\n</div>`;
    }
    case 'list': {
      const tag = block.ordered ? 'ol' : 'ul';
      const items = (block.items || []).map((s) => `  <li>${esc(s)}</li>`);
      return `<${tag}>\n${items.join('\n')}\n</${tag}>`;
    }
    case 'button':
      return `<button>${esc(block.text)}</button>`;
    case 'divider':
      return '<hr>';
    default:
      return '';
  }
}

export function siteHtml(site) {
  return site.blocks.map(blockHtml).join('\n\n');
}

// Readable CSS, because kids see it when they switch to code mode.
// It has no rule for p on purpose: writing one is a code-mode mission.
export function siteCss(site) {
  const t = site.theme;
  const font = (FONTS[t.font] || FONTS.fun).css;
  return `body {
  background-color: ${t.background};
  color: ${t.text};
  font-family: ${font};
  text-align: center;
  margin: 0;
  padding: 24px;
}

h1 {
  color: ${t.accent};
  font-size: 40px;
}

h2 {
  color: ${t.accent};
}

.stickers {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 12px;
}

.sticker {
  font-size: 48px;
}

ul, ol {
  display: table;
  margin: 16px auto;
  text-align: left;
  font-size: 18px;
}

button {
  background-color: ${t.accent};
  color: white;
  border: none;
  border-radius: 12px;
  padding: 12px 24px;
  font-size: 18px;
  font-family: inherit;
}

hr {
  border: none;
  border-top: 3px dashed ${t.accent};
  margin: 24px 0;
}
`;
}

const escapeStyle = (css) => String(css || '').replace(/<\/style/gi, '<\\/style');
const escapeScript = (js) => String(js || '').replace(/<\/script/gi, '<\\/script');

// Sends console output and errors to the builder's console panel. One line,
// so it never shifts the line numbers of the kid's script.
const bridge = (token, lineOffset) => {
  const script = `var __cqSend = function (t, x) { parent.postMessage({ __site: ${JSON.stringify(token)}, type: t, text: x }, '*'); };`
    + FORMAT_RUNTIME
    + `console.log = function () { __cqSend('log', __cqArgs(arguments)); }; console.info = console.log;`
    + `console.warn = function () { __cqSend('warn', __cqArgs(arguments)); };`
    + `console.error = function () { __cqSend('error', __cqArgs(arguments)); };`
    + LOOP_GUARD_RUNTIME
    + `window.onerror = function (m, s, l) { __cqSend('error', (l && l > ${lineOffset} ? 'Line ' + (l - ${lineOffset}) + ': ' : '') + String(m).replace(/^Uncaught /, '')); return true; };`;
  return `<script>${script.replace(/\n/g, ' ')}</script>`;
};

/**
 * The full page for the preview iframe. The iframe has no access to
 * CodeQuest (sandboxed, without allow-same-origin), and this policy blocks
 * every outside request (pictures, fonts, fetch), so a page can only show
 * what the kid wrote. With `token`, the kid's JavaScript runs with loop
 * protection and its console output is sent to the builder.
 */
export function previewDocument({ html, css, js = '', token = null }) {
  const head = `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:">
<meta name="viewport" content="width=device-width, initial-scale=1">
BRIDGE
<style>${escapeStyle(css)}</style>
</head>
<body>
${html || ''}
`;
  if (!token || !js.trim()) {
    return head.replace('BRIDGE', () => '') + '</body>\n</html>';
  }
  const before = head + '<script>\n';
  const offset = before.split('\n').length - 1;
  return before.replace('BRIDGE', () => bridge(token, offset))
    + escapeScript(addLoopGuards(js))
    + '\n</script>\n</body>\n</html>';
}

// Starter snippets for code mode
export const HTML_SNIPPETS = [
  { label: 'Title', code: '<h1>My title</h1>' },
  { label: 'Text', code: '<p>Write something about yourself here</p>' },
  { label: 'Sticker', code: '<span class="sticker">⭐</span>' },
  { label: 'List', code: '<ul>\n  <li>First</li>\n  <li>Second</li>\n  <li>Third</li>\n</ul>' },
  { label: 'Button', code: '<button>Click me</button>' },
];

// JavaScript starters: building blocks, not answers (Level 2 is the hard level)
export const JS_SNIPPETS = [
  { label: 'Find an element', code: "const title = document.querySelector('h1');" },
  { label: 'When clicked', code: "document.querySelector('button').addEventListener('click', () => {\n  // what should happen?\n});" },
  { label: 'Message', code: "alert('Hi!');" },
  { label: 'Console', code: "console.log('It works!');" },
];

export const CSS_SNIPPETS = [
  { label: 'Text color', code: 'p {\n  color: purple;\n}' },
  { label: 'Background', code: 'body {\n  background-color: lightblue;\n}' },
  { label: 'Big title', code: 'h1 {\n  font-size: 56px;\n}' },
  { label: 'Round button', code: 'button {\n  border-radius: 30px;\n}' },
];

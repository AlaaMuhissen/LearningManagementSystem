import { useRef } from 'react';
import './phoneCodeEditor.css';

// Symbols that are slow to find on a phone keyboard, per language
const KEYS = {
  html: ['<', '>', '/', '=', '"', '!', '-'],
  css: ['{', '}', ':', ';', '#', '.', '-', '%'],
  javascript: ['(', ')', '{', '}', '[', ']', ';', '=', '"', '\'', '+', '<', '>'],
  python: ['(', ')', ':', '=', '"', '\'', '[', ']', '+', '<', '>', '#'],
};

const indentUnit = (language) => (language === 'python' ? '    ' : '  ');

// A plain textarea editor for touch screens: the phone keyboard, autocorrect
// and text selection all behave normally, which Monaco does not manage.
export default function PhoneCodeEditor({ height, language, value = '', onChange, readOnly }) {
  const taRef = useRef(null);
  const gutterRef = useRef(null);
  const lang = (language || '').toLowerCase();
  const lineCount = Math.max(1, value.split('\n').length);

  const replaceSelection = (text) => {
    const ta = taRef.current;
    if (!ta || readOnly) return;
    const start = ta.selectionStart;
    const end = ta.selectionEnd;
    const next = value.slice(0, start) + text + value.slice(end);
    onChange?.(next);
    const caret = start + text.length;
    // Put the caret back after React updates the textarea
    requestAnimationFrame(() => {
      ta.focus();
      ta.setSelectionRange(caret, caret);
    });
  };

  const handleKeyDown = (e) => {
    if (readOnly) return;
    if (e.key === 'Tab') {
      e.preventDefault();
      replaceSelection(indentUnit(lang));
    } else if (e.key === 'Enter') {
      // Keep the indentation of the current line, and indent one more
      // level after a line that opens a block
      const ta = e.currentTarget;
      const lineStart = value.lastIndexOf('\n', ta.selectionStart - 1) + 1;
      const line = value.slice(lineStart, ta.selectionStart);
      let indent = line.match(/^[ \t]*/)[0];
      const trimmed = line.trimEnd();
      if ((lang === 'python' && trimmed.endsWith(':')) || trimmed.endsWith('{')) {
        indent += indentUnit(lang);
      }
      e.preventDefault();
      replaceSelection('\n' + indent);
    }
  };

  // Typing a closing brace on an otherwise empty line moves it back one level
  const handleChange = (e) => {
    const ta = e.target;
    let next = ta.value;
    const caret = ta.selectionStart;
    if (next.length === value.length + 1 && next[caret - 1] === '}') {
      const lineStart = next.lastIndexOf('\n', caret - 2) + 1;
      const before = next.slice(lineStart, caret - 1);
      const unit = indentUnit(lang);
      if (before.length >= unit.length && /^ +$/.test(before)) {
        next = next.slice(0, caret - 1 - unit.length) + next.slice(caret - 1);
        const pos = caret - unit.length;
        requestAnimationFrame(() => ta.setSelectionRange(pos, pos));
      }
    }
    onChange?.(next);
  };

  const syncGutter = (e) => {
    if (gutterRef.current) gutterRef.current.scrollTop = e.currentTarget.scrollTop;
  };

  const keys = KEYS[lang] || KEYS.javascript;

  return (
    <div className="phone-editor" style={{ height }}>
      <div className="phone-editor-body">
        <div className="phone-editor-gutter" ref={gutterRef} aria-hidden="true">
          {Array.from({ length: lineCount }, (_, i) => (
            <div key={i}>{i + 1}</div>
          ))}
        </div>
        <textarea
          ref={taRef}
          className="phone-editor-text"
          value={value}
          onChange={handleChange}
          onKeyDown={handleKeyDown}
          onScroll={syncGutter}
          readOnly={readOnly}
          spellCheck={false}
          autoCapitalize="off"
          autoCorrect="off"
          autoComplete="off"
          wrap="off"
          aria-label="Code editor"
          placeholder={readOnly ? '' : 'Write your code here'}
        />
      </div>
      {!readOnly && (
        <div className="phone-editor-keys">
          <button
            type="button"
            className="phone-editor-key phone-editor-key-wide"
            // preventDefault keeps the textarea focused, so the keyboard stays open
            onPointerDown={(e) => e.preventDefault()}
            onClick={() => replaceSelection(indentUnit(lang))}
          >
            Tab
          </button>
          {keys.map((k) => (
            <button
              key={k}
              type="button"
              className="phone-editor-key"
              onPointerDown={(e) => e.preventDefault()}
              onClick={() => replaceSelection(k)}
            >
              {k}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

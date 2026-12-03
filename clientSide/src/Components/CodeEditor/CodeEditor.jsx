import { lazy, Suspense } from 'react';
import PhoneCodeEditor from './PhoneCodeEditor';

// Monaco is big and does not support phone browsers (typing, selection and
// the on-screen keyboard misbehave), so it only loads on devices with a mouse.
const MonacoEditor = lazy(() => import('@monaco-editor/react'));

// Decided once when the app loads, so the editor never swaps mid-lesson.
// iPads report themselves as Macs, so they are found by their touch points.
const IS_TOUCH_DEVICE = (() => {
  if (typeof window === 'undefined') return false;
  const ua = navigator.userAgent || '';
  const mobileUa = /Android|iPhone|iPad|iPod|Mobile/i.test(ua) ||
    (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  const touchOnly = window.matchMedia?.('(pointer: coarse)').matches &&
    !window.matchMedia?.('(pointer: fine)').matches;
  return mobileUa || !!touchOnly;
})();

// Same props as @monaco-editor/react's Editor, so pages can swap it in.
export default function CodeEditor({ height = '300px', language, value, onChange, options = {}, theme = 'vs-dark' }) {
  if (IS_TOUCH_DEVICE) {
    return (
      <PhoneCodeEditor
        height={height}
        language={language}
        value={value}
        onChange={onChange}
        readOnly={!!options.readOnly}
      />
    );
  }

  return (
    <Suspense fallback={<div style={{ height, background: '#1e1e1e' }} />}>
      <MonacoEditor
        height={height}
        language={language}
        theme={theme}
        value={value}
        onChange={onChange}
        options={options}
      />
    </Suspense>
  );
}

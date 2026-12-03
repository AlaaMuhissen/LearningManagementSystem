import { lazy, Suspense } from 'react';
import PhoneCodeEditor from './PhoneCodeEditor';

// Monaco is big and does not support phone browsers (typing, selection and
// the on-screen keyboard misbehave), so it only loads on devices with a mouse.
const MonacoEditor = lazy(() => import('@monaco-editor/react'));

const isTouchDevice = () =>
  typeof window !== 'undefined' &&
  window.matchMedia?.('(pointer: coarse)').matches &&
  !window.matchMedia?.('(pointer: fine)').matches;

// Same props as @monaco-editor/react's Editor, so pages can swap it in.
export default function CodeEditor({ height = '300px', language, value, onChange, options = {}, theme = 'vs-dark' }) {
  if (isTouchDevice()) {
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

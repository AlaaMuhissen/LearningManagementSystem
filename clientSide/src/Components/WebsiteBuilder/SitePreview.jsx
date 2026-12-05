import { useEffect, useMemo, useRef, useState } from 'react';
import { Box } from '@mui/material';
import { previewDocument } from './siteBuilder';

// Wait this long after the last keystroke before re-running the page, so
// half-typed JavaScript does not fill the console with errors
const SCRIPT_DELAY = 700;

/**
 * Shows a page in a sandboxed iframe. It never gets access to CodeQuest
 * (no allow-same-origin), and previewDocument blocks outside requests.
 * With runScripts, the page's JavaScript runs and console output and errors
 * go to onConsole({ type, text }). `runKey` re-runs the page when it changes.
 */
export default function SitePreview({
  html, css, js = '', runScripts = false, onConsole, runKey = 0,
  height = 480, title = 'Website preview', scale = 1,
}) {
  const iframeRef = useRef(null);
  const onConsoleRef = useRef(onConsole);
  useEffect(() => {
    onConsoleRef.current = onConsole;
  }, [onConsole]);

  const withScripts = runScripts && !!js.trim();
  const [page, setPage] = useState({ html, css, js });

  // Update right away without scripts; wait for a pause in typing with them
  useEffect(() => {
    if (!withScripts) {
      setPage({ html, css, js });
      return undefined;
    }
    const timer = setTimeout(() => setPage({ html, css, js }), SCRIPT_DELAY);
    return () => clearTimeout(timer);
  }, [html, css, js, withScripts]);

  const token = useMemo(
    () => (withScripts ? `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}` : null),
    // A new token for every run, so messages from an old run are ignored
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [withScripts, page, runKey]
  );

  const doc = useMemo(
    () => previewDocument({ html: page.html || '', css: page.css || '', js: page.js || '', token }),
    [page, token]
  );

  useEffect(() => {
    if (!token) return undefined;
    // A new run starts with an empty console
    onConsoleRef.current?.({ type: 'clear', text: '' });
    const onMessage = (e) => {
      if (e.source !== iframeRef.current?.contentWindow) return;
      if (!e.data || e.data.__site !== token) return;
      onConsoleRef.current?.({ type: e.data.type, text: String(e.data.text) });
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [token]);

  return (
    <Box
      sx={{
        height,
        borderRadius: '12px',
        overflow: 'hidden',
        background: '#fff',
        border: '1px solid rgba(255,255,255,0.12)',
        position: 'relative',
      }}
    >
      <iframe
        ref={iframeRef}
        key={token || 'static'}
        title={title}
        sandbox={withScripts ? 'allow-scripts allow-modals' : ''}
        srcDoc={doc}
        style={{
          border: 0,
          width: `${100 / scale}%`,
          height: `${100 / scale}%`,
          transform: scale === 1 ? undefined : `scale(${scale})`,
          transformOrigin: '0 0',
          display: 'block',
        }}
      />
    </Box>
  );
}

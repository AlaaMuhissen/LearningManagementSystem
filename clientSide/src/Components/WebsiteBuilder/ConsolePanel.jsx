import { useEffect, useRef } from 'react';
import { Box } from '@mui/material';

const COLORS = { log: '#d4d4d4', warn: '#fbbf24', error: '#f87171' };

/** What the page's JavaScript printed with console.log, and any errors. */
export default function ConsolePanel({ lines, onRerun }) {
  const boxRef = useRef(null);
  // Keep the newest line in view (without scrolling the whole page)
  useEffect(() => {
    if (boxRef.current) boxRef.current.scrollTop = boxRef.current.scrollHeight;
  }, [lines]);

  return (
    <Box sx={{ mt: 1, borderRadius: '10px', background: '#111', border: '1px solid #2d2d2d', overflow: 'hidden' }}>
      <Box sx={{ display: 'flex', alignItems: 'center', px: 1.25, py: 0.5, borderBottom: '1px solid #2d2d2d' }}>
        {/* Button on the left: the floating robot covers the right edge on phones */}
        <Box
          component="button"
          type="button"
          onClick={onRerun}
          sx={{ background: 'none', border: 0, color: '#64ffda', fontSize: 12, cursor: 'pointer', fontFamily: 'inherit', p: 0.5, mr: 1.5 }}
        >
          ↻ Run again
        </Box>
        <Box sx={{ flex: 1, fontSize: 12, color: 'rgba(255,255,255,0.45)' }}>CONSOLE</Box>
      </Box>
      <Box
        ref={boxRef}
        sx={{
          maxHeight: 140, minHeight: 44, overflowY: 'auto', px: 1.25, py: 0.75,
          fontFamily: '"JetBrains Mono", Menlo, monospace', fontSize: 13, whiteSpace: 'pre-wrap', wordBreak: 'break-word',
        }}
      >
        {lines.length === 0 ? (
          <Box sx={{ color: 'rgba(255,255,255,0.3)' }}>console.log() shows up here</Box>
        ) : (
          lines.map((l, i) => (
            <Box key={i} sx={{ color: COLORS[l.type] || COLORS.log }}>
              {l.type === 'error' ? '⚠ ' : ''}{l.text}
            </Box>
          ))
        )}
      </Box>
    </Box>
  );
}

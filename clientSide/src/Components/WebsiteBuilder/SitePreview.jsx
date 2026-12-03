import { useMemo } from 'react';
import { Box } from '@mui/material';
import { previewDocument } from './siteBuilder';

/**
 * Shows a page in a sandboxed iframe: no scripts, no access to CodeQuest,
 * and (through the policy in previewDocument) no outside requests.
 */
export default function SitePreview({ html, css, height = 480, title = 'Website preview', scale = 1 }) {
  const doc = useMemo(() => previewDocument({ html: html || '', css: css || '' }), [html, css]);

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
        title={title}
        sandbox=""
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

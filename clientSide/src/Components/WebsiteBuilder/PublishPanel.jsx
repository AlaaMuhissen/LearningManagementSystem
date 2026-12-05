import { useState } from 'react';
import { Box, TextField, Button, CircularProgress } from '@mui/material';
import { panel, builderInput } from './styles';

const SLUG_RE = /^[a-z0-9](?:[a-z0-9-]{1,28})[a-z0-9]$/;

// Lowercase, dashes for spaces, only letters, numbers and dashes
const cleanSlug = (s) =>
  s.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '').replace(/-{2,}/g, '-').slice(0, 30);

export const publicUrl = (slug) => `${window.location.origin}/s/${slug}`;

/**
 * Putting the website online. The student picks an address and sends the
 * page to their teacher; it goes live once the teacher approves it.
 */
export default function PublishPanel({ publish, level1Done, suggestedSlug, onRequest, onTakeDown }) {
  const [slug, setSlug] = useState(publish?.slug || cleanSlug(suggestedSlug || ''));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);

  const run = async (fn) => {
    setBusy(true);
    setError('');
    try {
      await fn();
    } catch (e) {
      setError(e.message || 'Something went wrong. Try again.');
    } finally {
      setBusy(false);
    }
  };

  const copy = async (url) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError('Could not copy. Long-press the link to copy it.');
    }
  };

  const heading = (
    <Box sx={{ fontSize: 13, fontWeight: 700, color: '#4ade80', mb: 1.25 }}>🚀 PUT YOUR WEBSITE ONLINE</Box>
  );

  if (!level1Done) {
    return (
      <Box sx={panel}>
        {heading}
        <Box sx={{ fontSize: 14, color: 'rgba(255,255,255,0.6)' }}>
          🔒 Finish all Level 1 missions, then you can give your site a real address and share it with friends and family.
        </Box>
      </Box>
    );
  }

  if (!publish?.hasTeacher) {
    return (
      <Box sx={panel}>
        {heading}
        <Box sx={{ fontSize: 14, color: 'rgba(255,255,255,0.6)' }}>
          Join a teacher first (Join Teacher in the menu). Your teacher checks your site before it goes online.
        </Box>
      </Box>
    );
  }

  const valid = SLUG_RE.test(slug) && !slug.includes('--');
  const liveUrl = publish.slug ? publicUrl(publish.slug) : '';

  return (
    <Box sx={panel}>
      {heading}

      {publish.live && (
        <Box sx={{ mb: 2, p: 1.5, borderRadius: '10px', background: 'rgba(74,222,128,0.08)', border: '1px solid rgba(74,222,128,0.3)' }}>
          <Box sx={{ fontSize: 14, fontWeight: 700, color: '#4ade80', mb: 0.5 }}>🟢 Your website is online!</Box>
          <Box
            component="a"
            href={liveUrl}
            target="_blank"
            rel="noopener noreferrer"
            sx={{ color: '#64ffda', fontSize: 14, wordBreak: 'break-all' }}
          >
            {liveUrl}
          </Box>
          <Box sx={{ display: 'flex', gap: 1, mt: 1.25, flexWrap: 'wrap' }}>
            <Button size="small" variant="outlined" onClick={() => copy(liveUrl)} sx={{ color: '#64ffda', borderColor: 'rgba(100,255,218,0.4)' }}>
              {copied ? '✓ Copied' : 'Copy link'}
            </Button>
            <Button size="small" color="error" disabled={busy} onClick={() => run(onTakeDown)}>
              Take it offline
            </Button>
          </Box>
        </Box>
      )}

      {publish.pending ? (
        <Box sx={{ p: 1.5, borderRadius: '10px', background: 'rgba(251,191,36,0.08)', border: '1px solid rgba(251,191,36,0.3)' }}>
          <Box sx={{ fontSize: 14, fontWeight: 700, color: '#fbbf24' }}>⏳ Waiting for your teacher</Box>
          <Box sx={{ fontSize: 13, color: 'rgba(255,255,255,0.6)', mt: 0.5 }}>
            {publish.live
              ? 'Your new changes go online when your teacher approves them. Until then, the old version stays online.'
              : `Your site will be at ${publicUrl(publish.slug)} once your teacher approves it.`}
          </Box>
          {!publish.live && (
            <Button size="small" color="error" disabled={busy} onClick={() => run(onTakeDown)} sx={{ mt: 1 }}>
              Cancel request
            </Button>
          )}
        </Box>
      ) : (
        <>
          {!publish.live && (
            <>
              <Box sx={{ fontSize: 13, color: 'rgba(255,255,255,0.6)', mb: 1 }}>Choose your website&apos;s address:</Box>
              <Box sx={{ fontSize: 12, color: 'rgba(255,255,255,0.4)', mb: 0.5, wordBreak: 'break-all' }}>
                {window.location.origin}/s/
              </Box>
              <TextField
                fullWidth
                size="small"
                value={slug}
                onChange={(e) => setSlug(cleanSlug(e.target.value))}
                placeholder="lina-cats"
                inputProps={{ autoCapitalize: 'off', autoCorrect: 'off', spellCheck: false, 'aria-label': 'Website address' }}
                helperText={slug && !valid ? '3 to 30 letters, numbers or dashes. No dash at the start or end.' : ' '}
                FormHelperTextProps={{ sx: { color: '#fca5a5' } }}
                sx={builderInput}
              />
            </>
          )}
          <Button
            fullWidth
            variant="contained"
            disabled={busy || (!publish.live && !valid)}
            onClick={() => run(() => onRequest(publish.live ? publish.slug : slug))}
            sx={{ mt: 1, background: '#4ade80', color: '#052e16', fontWeight: 800, '&:hover': { background: '#22c55e' } }}
          >
            {busy ? <CircularProgress size={20} sx={{ color: '#052e16' }} /> : publish.live ? 'Send my new changes to my teacher' : 'Send to my teacher to approve'}
          </Button>
        </>
      )}

      {error && <Box sx={{ mt: 1, fontSize: 13, color: '#fca5a5' }}>{error}</Box>}
    </Box>
  );
}

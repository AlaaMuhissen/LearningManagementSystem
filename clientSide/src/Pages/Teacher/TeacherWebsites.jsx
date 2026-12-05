import API_URL from '../../config/api.js';
import apiFetch from '../../config/apiFetch.js';
import { useState, useEffect, useCallback } from 'react';
import {
  Box, Typography, CircularProgress, Dialog, DialogTitle, DialogContent, DialogActions,
  IconButton, Button, useMediaQuery,
} from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import { useAuth } from '../../Components/Login/AuthContext';
import SitePreview from '../../Components/WebsiteBuilder/SitePreview';
import { publicUrl } from '../../Components/WebsiteBuilder/PublishPanel';

const card = {
  background: 'rgba(255,255,255,0.03)',
  border: '1px solid rgba(255,255,255,0.08)',
  borderRadius: '16px',
  overflow: 'hidden',
  cursor: 'pointer',
  transition: 'transform 0.2s, border-color 0.2s',
  '&:hover': { transform: 'translateY(-3px)', borderColor: 'rgba(100,255,218,0.35)' },
};

const badge = (color) => ({
  display: 'inline-block', fontSize: 11, fontWeight: 700, px: 1, py: 0.25, borderRadius: '8px',
  color, border: `1px solid ${color}`, whiteSpace: 'nowrap',
});

const when = (date) => (date ? new Date(date).toLocaleDateString() : '');

function SiteCard({ site, missionCount, onOpen, review = false }) {
  const html = review ? site.review_html : site.html;
  const css = review ? site.review_css : site.css;
  return (
    <Box sx={card} onClick={onOpen} role="button" tabIndex={0} onKeyDown={(e) => { if (e.key === 'Enter') onOpen(); }}>
      {/* A still picture of the page: scripts only run in the big view */}
      <Box sx={{ pointerEvents: 'none' }}>
        <SitePreview html={html} css={css} height={200} scale={0.5} title={`${site.username}'s website`} />
      </Box>
      <Box sx={{ p: 1.5, display: 'flex', alignItems: 'center', gap: 1 }}>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Box sx={{ fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{site.username}</Box>
          <Box sx={{ fontSize: 12, color: 'rgba(255,255,255,0.4)' }}>
            {review ? `Sent ${when(site.review_at)} · /s/${site.slug}` : `Updated ${when(site.updated_at)}`}
          </Box>
        </Box>
        {!review && site.live_at && <Box sx={badge('#4ade80')}>🟢 Online</Box>}
        {!review && site.review_at && <Box sx={badge('#fbbf24')}>⏳ Waiting</Box>}
        <Box sx={{ fontSize: 13, fontWeight: 700, color: '#ffd700', whiteSpace: 'nowrap' }}>
          🏆 {site.missions_done}/{missionCount}
        </Box>
      </Box>
    </Box>
  );
}

export default function TeacherWebsites() {
  const { userData } = useAuth();
  const isPhone = useMediaQuery('(max-width:600px)');
  const [data, setData] = useState(null);
  const [error, setError] = useState(false);
  const [open, setOpen] = useState(null); // { site, review }
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState('');

  const load = useCallback(() => {
    if (!userData?.id) return;
    apiFetch(`${API_URL}/api/site/class/${userData.id}`)
      .then((res) => {
        if (!res.ok) throw new Error(`status ${res.status}`);
        return res.json();
      })
      .then(setData)
      .catch((err) => {
        console.error('Error loading class websites:', err);
        setError(true);
      });
  }, [userData?.id]);

  useEffect(load, [load]);

  const act = async (action) => {
    setBusy(true);
    setActionError('');
    try {
      const res = await apiFetch(`${API_URL}/api/site/review/${open.site.id}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action }),
      });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).message || 'Something went wrong');
      setOpen(null);
      load();
    } catch (e) {
      setActionError(e.message);
    } finally {
      setBusy(false);
    }
  };

  if (error) {
    return <Box sx={{ p: 3, color: '#f87171' }}>Could not load the websites. Try again later.</Box>;
  }
  if (!data) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', py: 10 }}>
        <CircularProgress sx={{ color: '#64ffda' }} />
      </Box>
    );
  }

  const waiting = data.sites.filter((s) => s.review_at);
  const built = data.sites.filter((s) => s.html);
  const notYet = data.sites.filter((s) => !s.html);
  const grid = { display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr', lg: 'repeat(3, 1fr)' }, gap: 2 };

  const shown = open && {
    html: open.review ? open.site.review_html : open.site.html,
    css: open.review ? open.site.review_css : open.site.css,
    js: (open.review ? open.site.review_js : open.site.js) || '',
  };

  return (
    <Box sx={{ p: { xs: 0.5, md: 2 }, color: '#fff' }}>
      <Typography sx={{ fontSize: { xs: 22, md: 26 }, fontWeight: 800, color: '#64ffda' }}>Student Websites 🌐</Typography>
      <Box sx={{ fontSize: 14, color: 'rgba(255,255,255,0.45)', mb: 3 }}>
        {built.length} of {data.sites.length} students have started their page
      </Box>

      {waiting.length > 0 && (
        <Box sx={{ mb: 4 }}>
          <Box sx={{ fontSize: 15, fontWeight: 800, color: '#fbbf24', mb: 0.5 }}>⏳ Waiting for your approval ({waiting.length})</Box>
          <Box sx={{ fontSize: 13, color: 'rgba(255,255,255,0.5)', mb: 1.5 }}>
            These go online for anyone with the link once you approve them. Check for full names, addresses, phone numbers or anything unkind.
          </Box>
          <Box sx={grid}>
            {waiting.map((s) => (
              <SiteCard key={`r${s.id}`} site={s} review missionCount={data.missionCount} onOpen={() => setOpen({ site: s, review: true })} />
            ))}
          </Box>
        </Box>
      )}

      {data.sites.length === 0 && (
        <Box sx={{ color: 'rgba(255,255,255,0.5)' }}>No students in your class yet. Share your join code first.</Box>
      )}

      {built.length > 0 && waiting.length > 0 && (
        <Box sx={{ fontSize: 15, fontWeight: 800, color: '#64ffda', mb: 1.5 }}>All websites</Box>
      )}
      <Box sx={grid}>
        {built.map((s) => (
          <SiteCard key={s.id} site={s} missionCount={data.missionCount} onOpen={() => setOpen({ site: s, review: false })} />
        ))}
      </Box>

      {notYet.length > 0 && (
        <Box sx={{ mt: 3, fontSize: 14, color: 'rgba(255,255,255,0.5)' }}>
          Not started yet: {notYet.map((s) => s.username).join(', ')}
        </Box>
      )}

      <Dialog
        open={!!open}
        onClose={() => { setOpen(null); setActionError(''); }}
        fullScreen={isPhone}
        maxWidth="md"
        fullWidth
        PaperProps={{ sx: { background: '#0d1228', color: '#fff' } }}
      >
        <DialogTitle sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <Box sx={{ flex: 1, minWidth: 0 }}>
            {open?.site.username}&apos;s website
            {open?.review && (
              <Box sx={{ fontSize: 13, color: '#fbbf24' }}>Asks to go online at {publicUrl(open.site.slug)}</Box>
            )}
            {!open?.review && open?.site.live_at && (
              <Box
                component="a"
                href={publicUrl(open.site.slug)}
                target="_blank"
                rel="noopener noreferrer"
                sx={{ display: 'block', fontSize: 13, color: '#4ade80', wordBreak: 'break-all' }}
              >
                🟢 Online: {publicUrl(open.site.slug)}
              </Box>
            )}
          </Box>
          <IconButton onClick={() => setOpen(null)} sx={{ color: '#fff' }} aria-label="Close">
            <CloseIcon />
          </IconButton>
        </DialogTitle>
        <DialogContent>
          {open && (
            <SitePreview
              html={shown.html}
              css={shown.css}
              js={shown.js}
              runScripts
              height={isPhone ? 'calc(100dvh - 190px)' : 520}
              title={`${open.site.username}'s website`}
            />
          )}
          {actionError && <Box sx={{ mt: 1, color: '#fca5a5', fontSize: 14 }}>{actionError}</Box>}
        </DialogContent>
        {open && (open.review || open.site.live_at) && (
          <DialogActions sx={{ px: 3, pb: 2, flexWrap: 'wrap', gap: 1 }}>
            {open.review ? (
              <>
                <Button color="error" disabled={busy} onClick={() => act('reject')}>Not yet</Button>
                <Button
                  variant="contained"
                  disabled={busy}
                  onClick={() => act('approve')}
                  sx={{ background: '#4ade80', color: '#052e16', fontWeight: 800, '&:hover': { background: '#22c55e' } }}
                >
                  Approve and put online
                </Button>
              </>
            ) : (
              <Button color="error" disabled={busy} onClick={() => act('unpublish')}>Take it offline</Button>
            )}
          </DialogActions>
        )}
      </Dialog>
    </Box>
  );
}

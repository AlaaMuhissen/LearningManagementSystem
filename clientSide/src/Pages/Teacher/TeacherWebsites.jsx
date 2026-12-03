import API_URL from '../../config/api.js';
import apiFetch from '../../config/apiFetch.js';
import { useState, useEffect } from 'react';
import { Box, Typography, CircularProgress, Dialog, DialogTitle, DialogContent, IconButton, useMediaQuery } from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import { useAuth } from '../../Components/Login/AuthContext';
import SitePreview from '../../Components/WebsiteBuilder/SitePreview';

const card = {
  background: 'rgba(255,255,255,0.03)',
  border: '1px solid rgba(255,255,255,0.08)',
  borderRadius: '16px',
  overflow: 'hidden',
  cursor: 'pointer',
  transition: 'transform 0.2s, border-color 0.2s',
  '&:hover': { transform: 'translateY(-3px)', borderColor: 'rgba(100,255,218,0.35)' },
};

const when = (date) => (date ? new Date(date).toLocaleDateString() : '');

export default function TeacherWebsites() {
  const { userData } = useAuth();
  const isPhone = useMediaQuery('(max-width:600px)');
  const [data, setData] = useState(null);
  const [error, setError] = useState(false);
  const [open, setOpen] = useState(null);

  useEffect(() => {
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

  const built = data.sites.filter((s) => s.html);
  const notYet = data.sites.filter((s) => !s.html);

  return (
    <Box sx={{ p: { xs: 0.5, md: 2 }, color: '#fff' }}>
      <Typography sx={{ fontSize: { xs: 22, md: 26 }, fontWeight: 800, color: '#64ffda' }}>Student Websites 🌐</Typography>
      <Box sx={{ fontSize: 14, color: 'rgba(255,255,255,0.45)', mb: 3 }}>
        {built.length} of {data.sites.length} students have started their page
      </Box>

      {data.sites.length === 0 && (
        <Box sx={{ color: 'rgba(255,255,255,0.5)' }}>No students in your class yet. Share your join code first.</Box>
      )}

      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr', lg: 'repeat(3, 1fr)' }, gap: 2 }}>
        {built.map((s) => (
          <Box key={s.id} sx={card} onClick={() => setOpen(s)} role="button" tabIndex={0}
            onKeyDown={(e) => { if (e.key === 'Enter') setOpen(s); }}>
            {/* Clicks go to the card, not into the small preview */}
            <Box sx={{ pointerEvents: 'none' }}>
              <SitePreview html={s.html} css={s.css} height={200} scale={0.5} title={`${s.username}'s website`} />
            </Box>
            <Box sx={{ p: 1.5, display: 'flex', alignItems: 'center', gap: 1 }}>
              <Box sx={{ flex: 1, minWidth: 0 }}>
                <Box sx={{ fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{s.username}</Box>
                <Box sx={{ fontSize: 12, color: 'rgba(255,255,255,0.4)' }}>Updated {when(s.updated_at)}</Box>
              </Box>
              <Box sx={{ fontSize: 13, fontWeight: 700, color: '#ffd700', whiteSpace: 'nowrap' }}>
                🏆 {s.missions_done}/{data.missionCount}
              </Box>
            </Box>
          </Box>
        ))}
      </Box>

      {notYet.length > 0 && (
        <Box sx={{ mt: 3, fontSize: 14, color: 'rgba(255,255,255,0.5)' }}>
          Not started yet: {notYet.map((s) => s.username).join(', ')}
        </Box>
      )}

      <Dialog open={!!open} onClose={() => setOpen(null)} fullScreen={isPhone} maxWidth="md" fullWidth
        PaperProps={{ sx: { background: '#0d1228', color: '#fff' } }}>
        <DialogTitle sx={{ display: 'flex', alignItems: 'center' }}>
          <Box sx={{ flex: 1 }}>{open?.username}&apos;s website</Box>
          <IconButton onClick={() => setOpen(null)} sx={{ color: '#fff' }} aria-label="Close">
            <CloseIcon />
          </IconButton>
        </DialogTitle>
        <DialogContent>
          {open && <SitePreview html={open.html} css={open.css} height={isPhone ? 'calc(100dvh - 120px)' : 560} title={`${open.username}'s website`} />}
        </DialogContent>
      </Dialog>
    </Box>
  );
}

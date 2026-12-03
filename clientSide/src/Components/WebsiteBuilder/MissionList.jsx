import { Box, LinearProgress } from '@mui/material';
import { SITE_MISSIONS } from './siteMissions';
import { panel } from './styles';

export default function MissionList({ completed }) {
  const done = SITE_MISSIONS.filter((m) => completed.includes(m.id)).length;

  return (
    <Box sx={panel}>
      <Box sx={{ display: 'flex', alignItems: 'center', mb: 1 }}>
        <Box sx={{ flex: 1, fontSize: 13, fontWeight: 700, color: '#ffd700' }}>🏆 MISSIONS</Box>
        <Box sx={{ fontSize: 13, color: 'rgba(255,255,255,0.6)' }}>
          {done} / {SITE_MISSIONS.length}
        </Box>
      </Box>
      <LinearProgress
        variant="determinate"
        value={(done / SITE_MISSIONS.length) * 100}
        sx={{ height: 6, borderRadius: 3, mb: 1.5, background: 'rgba(255,255,255,0.08)', '& .MuiLinearProgress-bar': { background: '#ffd700' } }}
      />
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
        {SITE_MISSIONS.map((m) => {
          const isDone = completed.includes(m.id);
          return (
            <Box
              key={m.id}
              sx={{
                display: 'flex', gap: 1.25, alignItems: 'flex-start', p: 1.25, borderRadius: '10px',
                background: isDone ? 'rgba(16,185,129,0.1)' : 'rgba(255,255,255,0.02)',
                border: `1px solid ${isDone ? 'rgba(16,185,129,0.35)' : 'rgba(255,255,255,0.06)'}`,
              }}
            >
              <Box sx={{ fontSize: 18, lineHeight: 1.3 }}>{isDone ? '✅' : '⬜'}</Box>
              <Box sx={{ flex: 1, minWidth: 0 }}>
                <Box sx={{ fontSize: 14, fontWeight: 600, color: isDone ? '#6ee7b7' : '#e6f1ff' }}>{m.title}</Box>
                {!isDone && <Box sx={{ fontSize: 12, color: 'rgba(255,255,255,0.45)', mt: 0.25 }}>{m.tip}</Box>}
              </Box>
              <Box sx={{ fontSize: 12, fontWeight: 700, color: '#ffd700', whiteSpace: 'nowrap' }}>+{m.xp} XP</Box>
            </Box>
          );
        })}
      </Box>
    </Box>
  );
}

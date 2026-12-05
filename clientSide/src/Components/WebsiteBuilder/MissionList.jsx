import { Box, LinearProgress } from '@mui/material';
import { SITE_MISSIONS, level2Unlocked } from './siteMissions';
import { panel } from './styles';

const LEVELS = [
  { level: 1, title: 'LEVEL 1: HTML & CSS', color: '#ffd700' },
  { level: 2, title: 'LEVEL 2: JAVASCRIPT (HARD)', color: '#f472b6' },
];

function Mission({ mission, done, locked }) {
  return (
    <Box
      sx={{
        display: 'flex', gap: 1.25, alignItems: 'flex-start', p: 1.25, borderRadius: '10px',
        background: done ? 'rgba(16,185,129,0.1)' : 'rgba(255,255,255,0.02)',
        border: `1px solid ${done ? 'rgba(16,185,129,0.35)' : 'rgba(255,255,255,0.06)'}`,
        opacity: locked ? 0.45 : 1,
      }}
    >
      <Box sx={{ fontSize: 18, lineHeight: 1.3 }}>{done ? '✅' : locked ? '🔒' : '⬜'}</Box>
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Box sx={{ fontSize: 14, fontWeight: 600, color: done ? '#6ee7b7' : '#e6f1ff' }}>{mission.title}</Box>
        {!done && !locked && (
          <Box sx={{ fontSize: 12, color: 'rgba(255,255,255,0.45)', mt: 0.25, overflowWrap: 'anywhere' }}>{mission.tip}</Box>
        )}
      </Box>
      <Box sx={{ fontSize: 12, fontWeight: 700, color: '#ffd700', whiteSpace: 'nowrap' }}>+{mission.xp} XP</Box>
    </Box>
  );
}

export default function MissionList({ completed }) {
  const unlocked = level2Unlocked(completed);

  return (
    <Box sx={{ ...panel, display: 'flex', flexDirection: 'column', gap: 2 }}>
      {LEVELS.map(({ level, title, color }) => {
        const missions = SITE_MISSIONS.filter((m) => m.level === level);
        const done = missions.filter((m) => completed.includes(m.id)).length;
        const locked = level === 2 && !unlocked;
        return (
          <Box key={level}>
            <Box sx={{ display: 'flex', alignItems: 'center', mb: 1 }}>
              <Box sx={{ flex: 1, fontSize: 13, fontWeight: 700, color }}>
                {locked ? '🔒' : '🏆'} {title}
              </Box>
              <Box sx={{ fontSize: 13, color: 'rgba(255,255,255,0.6)' }}>
                {done} / {missions.length}
              </Box>
            </Box>
            <LinearProgress
              variant="determinate"
              value={(done / missions.length) * 100}
              sx={{ height: 6, borderRadius: 3, mb: 1.5, background: 'rgba(255,255,255,0.08)', '& .MuiLinearProgress-bar': { background: color } }}
            />
            {locked && (
              <Box sx={{ fontSize: 13, color: '#f9a8d4', mb: 1.25 }}>
                Finish all Level 1 missions to open the JavaScript level. You&apos;ll write real code that makes your page react!
              </Box>
            )}
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
              {missions.map((m) => (
                <Mission key={m.id} mission={m} done={completed.includes(m.id)} locked={locked} />
              ))}
            </Box>
          </Box>
        );
      })}
    </Box>
  );
}

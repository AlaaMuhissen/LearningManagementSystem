import { Box } from '@mui/material';
import { COLORS, FONTS } from './siteBuilder';
import { panel, chip } from './styles';

function Swatches({ label, colors, value, onPick }) {
  return (
    <Box sx={{ mb: 1.5 }}>
      <Box sx={{ fontSize: 12, color: 'rgba(255,255,255,0.5)', mb: 0.75 }}>{label}</Box>
      <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
        {colors.map((c) => (
          <Box
            key={c}
            component="button"
            type="button"
            aria-label={`${label} ${c}`}
            onClick={() => onPick(c)}
            sx={{
              width: 34, height: 34, borderRadius: '50%', cursor: 'pointer', background: c,
              border: value === c ? '3px solid #64ffda' : '2px solid rgba(255,255,255,0.25)',
              boxShadow: value === c ? '0 0 0 2px #0d1228 inset' : 'none',
            }}
          />
        ))}
      </Box>
    </Box>
  );
}

export default function ThemePanel({ theme, onChange }) {
  const set = (key) => (value) => onChange({ ...theme, [key]: value });
  return (
    <Box sx={panel}>
      <Box sx={{ fontSize: 13, fontWeight: 700, color: '#64ffda', mb: 1.5 }}>🎨 PAGE STYLE</Box>
      <Swatches label="Background" colors={COLORS.background} value={theme.background} onPick={set('background')} />
      <Swatches label="Text" colors={COLORS.text} value={theme.text} onPick={set('text')} />
      <Swatches label="Titles and buttons" colors={COLORS.accent} value={theme.accent} onPick={set('accent')} />
      <Box sx={{ fontSize: 12, color: 'rgba(255,255,255,0.5)', mb: 0.75 }}>Font</Box>
      <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
        {Object.entries(FONTS).map(([key, f]) => (
          <Box
            key={key}
            component="button"
            type="button"
            onClick={() => set('font')(key)}
            sx={{
              ...chip,
              fontFamily: f.css,
              ...(theme.font === key && { background: 'rgba(100,255,218,0.25)', borderColor: '#64ffda' }),
            }}
          >
            {f.label}
          </Box>
        ))}
      </Box>
    </Box>
  );
}

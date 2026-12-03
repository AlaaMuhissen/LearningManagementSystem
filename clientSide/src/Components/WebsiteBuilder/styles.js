// Shared sx styles for the website builder

export const panel = {
  background: 'rgba(255,255,255,0.03)',
  border: '1px solid rgba(255,255,255,0.08)',
  borderRadius: '14px',
  p: { xs: 1.5, sm: 2 },
};

export const chip = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: 0.5,
  px: 1.5,
  height: 36,
  borderRadius: '18px',
  border: '1px solid rgba(100,255,218,0.25)',
  background: 'rgba(100,255,218,0.06)',
  color: '#e6f1ff',
  fontSize: 14,
  fontFamily: 'inherit',
  cursor: 'pointer',
  whiteSpace: 'nowrap',
  '&:hover': { background: 'rgba(100,255,218,0.14)' },
  '&:disabled': { opacity: 0.4, cursor: 'default' },
};

// Text fields on the dark background. 16px on phones so iOS does not zoom in.
export const builderInput = {
  '& .MuiOutlinedInput-root': {
    color: '#e6f1ff',
    background: 'rgba(255,255,255,0.04)',
    borderRadius: '10px',
    fontSize: { xs: 16, sm: 15 },
    '& fieldset': { borderColor: 'rgba(255,255,255,0.12)' },
    '&:hover fieldset': { borderColor: 'rgba(100,255,218,0.35)' },
    '&.Mui-focused fieldset': { borderColor: '#64ffda' },
  },
};

import { Box, TextField, IconButton, Tooltip, Switch, FormControlLabel } from '@mui/material';
import ArrowUpwardIcon from '@mui/icons-material/ArrowUpward';
import ArrowDownwardIcon from '@mui/icons-material/ArrowDownward';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import AddIcon from '@mui/icons-material/Add';
import CloseIcon from '@mui/icons-material/Close';
import { BLOCK_TYPES, STICKERS, newBlock } from './siteBuilder';
import { builderInput, panel, chip } from './styles';

const MAX_STICKERS = 8;
const MAX_LIST_ITEMS = 10;

function BlockFields({ block, update }) {
  switch (block.type) {
    case 'title':
    case 'heading':
    case 'button':
      return (
        <TextField
          fullWidth
          size="small"
          value={block.text}
          onChange={(e) => update({ text: e.target.value })}
          placeholder={BLOCK_TYPES[block.type].label}
          inputProps={{ maxLength: 80 }}
          sx={builderInput}
        />
      );
    case 'text':
      return (
        <TextField
          fullWidth
          multiline
          minRows={2}
          size="small"
          value={block.text}
          onChange={(e) => update({ text: e.target.value })}
          placeholder="Write about yourself, your hobbies, your pet..."
          inputProps={{ maxLength: 500 }}
          sx={builderInput}
        />
      );
    case 'stickers': {
      const items = block.items || [];
      return (
        <Box>
          <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5, mb: 1, minHeight: 40 }}>
            {items.length === 0 && (
              <Box sx={{ fontSize: 13, color: 'rgba(255,255,255,0.4)', alignSelf: 'center' }}>Tap stickers below to add them</Box>
            )}
            {items.map((s, i) => (
              <Box
                key={i}
                component="button"
                type="button"
                onClick={() => update({ items: items.filter((_, j) => j !== i) })}
                aria-label={`Remove ${s}`}
                sx={{ fontSize: 28, lineHeight: 1, p: 0.5, border: 0, borderRadius: 1, background: 'rgba(255,255,255,0.08)', cursor: 'pointer' }}
              >
                {s}
              </Box>
            ))}
          </Box>
          <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(40px, 1fr))', gap: 0.5 }}>
            {STICKERS.map((s) => (
              <Box
                key={s}
                component="button"
                type="button"
                disabled={items.length >= MAX_STICKERS}
                onClick={() => update({ items: [...items, s] })}
                sx={{
                  fontSize: 24, height: 40, border: '1px solid rgba(255,255,255,0.08)', borderRadius: 1,
                  background: 'rgba(255,255,255,0.03)', cursor: 'pointer',
                  '&:disabled': { opacity: 0.3, cursor: 'default' },
                }}
              >
                {s}
              </Box>
            ))}
          </Box>
        </Box>
      );
    }
    case 'list': {
      const items = block.items || [];
      return (
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
          {items.map((item, i) => (
            <Box key={i} sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
              <Box sx={{ color: 'rgba(255,255,255,0.4)', width: 18, textAlign: 'right', fontSize: 14 }}>
                {block.ordered ? `${i + 1}.` : '•'}
              </Box>
              <TextField
                fullWidth
                size="small"
                value={item}
                placeholder={`Thing ${i + 1}`}
                onChange={(e) => update({ items: items.map((x, j) => (j === i ? e.target.value : x)) })}
                inputProps={{ maxLength: 80 }}
                sx={builderInput}
              />
              <IconButton
                size="small"
                aria-label="Remove item"
                onClick={() => update({ items: items.filter((_, j) => j !== i) })}
                sx={{ color: 'rgba(255,255,255,0.4)' }}
              >
                <CloseIcon fontSize="small" />
              </IconButton>
            </Box>
          ))}
          <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 1 }}>
            <Box
              component="button"
              type="button"
              disabled={items.length >= MAX_LIST_ITEMS}
              onClick={() => update({ items: [...items, ''] })}
              sx={chip}
            >
              + Item
            </Box>
            <FormControlLabel
              control={<Switch size="small" checked={!!block.ordered} onChange={(e) => update({ ordered: e.target.checked })} />}
              label="Numbered"
              sx={{ color: 'rgba(255,255,255,0.6)', '& .MuiFormControlLabel-label': { fontSize: 13 } }}
            />
          </Box>
        </Box>
      );
    }
    case 'divider':
      return <Box sx={{ borderTop: '3px dashed rgba(255,255,255,0.25)', my: 1 }} />;
    default:
      return null;
  }
}

export default function BlockEditor({ blocks, onChange }) {
  const add = (type) => onChange([...blocks, newBlock(type)]);
  const update = (id, patch) => onChange(blocks.map((b) => (b.id === id ? { ...b, ...patch } : b)));
  const remove = (id) => onChange(blocks.filter((b) => b.id !== id));
  const move = (index, delta) => {
    const next = [...blocks];
    const [b] = next.splice(index, 1);
    next.splice(index + delta, 0, b);
    onChange(next);
  };

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
      {blocks.length === 0 && (
        <Box sx={{ ...panel, textAlign: 'center', color: 'rgba(255,255,255,0.55)', py: 4 }}>
          <Box sx={{ fontSize: 36, mb: 1 }}>🧱</Box>
          Your page is empty. Add your first block below!
        </Box>
      )}

      {blocks.map((block, i) => {
        const type = BLOCK_TYPES[block.type];
        return (
          <Box key={block.id} sx={panel}>
            <Box sx={{ display: 'flex', alignItems: 'center', mb: 1 }}>
              <Box sx={{ flex: 1, fontSize: 13, fontWeight: 700, color: '#64ffda', letterSpacing: 0.5 }}>
                {type.emoji} {type.label.toUpperCase()}
                <Box component="span" sx={{ ml: 1, color: 'rgba(255,255,255,0.3)', fontFamily: 'monospace', fontWeight: 400 }}>
                  &lt;{block.type === 'list' && block.ordered ? 'ol' : type.tag}&gt;
                </Box>
              </Box>
              <Tooltip title="Move up">
                <span>
                  <IconButton size="small" disabled={i === 0} onClick={() => move(i, -1)} sx={{ color: 'rgba(255,255,255,0.6)' }} aria-label="Move up">
                    <ArrowUpwardIcon fontSize="small" />
                  </IconButton>
                </span>
              </Tooltip>
              <Tooltip title="Move down">
                <span>
                  <IconButton size="small" disabled={i === blocks.length - 1} onClick={() => move(i, 1)} sx={{ color: 'rgba(255,255,255,0.6)' }} aria-label="Move down">
                    <ArrowDownwardIcon fontSize="small" />
                  </IconButton>
                </span>
              </Tooltip>
              <Tooltip title="Delete">
                <IconButton size="small" onClick={() => remove(block.id)} sx={{ color: '#f87171' }} aria-label="Delete block">
                  <DeleteOutlineIcon fontSize="small" />
                </IconButton>
              </Tooltip>
            </Box>
            <BlockFields block={block} update={(patch) => update(block.id, patch)} />
          </Box>
        );
      })}

      <Box sx={{ ...panel, borderStyle: 'dashed' }}>
        <Box sx={{ fontSize: 12, color: 'rgba(255,255,255,0.45)', mb: 1, display: 'flex', alignItems: 'center', gap: 0.5 }}>
          <AddIcon sx={{ fontSize: 16 }} /> ADD A BLOCK
        </Box>
        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
          {Object.entries(BLOCK_TYPES).map(([key, t]) => (
            <Box key={key} component="button" type="button" onClick={() => add(key)} sx={chip}>
              {t.emoji} {t.label}
            </Box>
          ))}
        </Box>
      </Box>
    </Box>
  );
}

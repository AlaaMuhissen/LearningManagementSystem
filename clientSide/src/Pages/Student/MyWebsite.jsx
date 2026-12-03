import API_URL from '../../config/api.js';
import apiFetch from '../../config/apiFetch.js';
import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import {
  Box, Typography, ToggleButton, ToggleButtonGroup, Tabs, Tab, CircularProgress,
  Snackbar, Alert, Dialog, DialogTitle, DialogContent, DialogActions, Button, useMediaQuery,
} from '@mui/material';
import Editor from '../../Components/CodeEditor/CodeEditor';
import BlockEditor from '../../Components/WebsiteBuilder/BlockEditor';
import ThemePanel from '../../Components/WebsiteBuilder/ThemePanel';
import SitePreview from '../../Components/WebsiteBuilder/SitePreview';
import MissionList from '../../Components/WebsiteBuilder/MissionList';
import { SITE_MISSIONS } from '../../Components/WebsiteBuilder/siteMissions';
import {
  emptySite, normalizeSite, siteHtml, siteCss, HTML_SNIPPETS, CSS_SNIPPETS,
} from '../../Components/WebsiteBuilder/siteBuilder';
import { panel, chip } from '../../Components/WebsiteBuilder/styles';
import { usePoints } from '../../Components/PointsContext';

const SAVE_DELAY = 1500;

const STATUS_TEXT = {
  idle: '',
  saving: 'Saving...',
  saved: '✓ Saved',
  error: 'Could not save. Check your connection.',
  big: 'Your page is too big to save.',
};

export default function MyWebsite() {
  const { setTotalFromServer } = usePoints();
  const isNarrow = useMediaQuery('(max-width:900px)');

  const [loaded, setLoaded] = useState(false);
  const [mode, setMode] = useState('blocks');
  const [site, setSite] = useState(emptySite);
  const [code, setCode] = useState({ html: '', css: '' });
  const [codeTab, setCodeTab] = useState('html');
  const [mobileTab, setMobileTab] = useState('build');
  const [missions, setMissions] = useState([]);
  const [status, setStatus] = useState('idle');
  const [celebrate, setCelebrate] = useState(null);
  const [confirmBlocks, setConfirmBlocks] = useState(false);
  const skipNextSave = useRef(true);

  const generated = useMemo(() => ({ html: siteHtml(site), css: siteCss(site) }), [site]);
  const page = mode === 'blocks' ? generated : code;

  // Load the saved page
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await apiFetch(`${API_URL}/api/site/me`);
        if (!res.ok) throw new Error(`status ${res.status}`);
        const data = await res.json();
        if (cancelled) return;
        if (data.site) {
          setMode(data.site.mode === 'code' ? 'code' : 'blocks');
          setSite(normalizeSite(data.site.blocks));
          setCode({ html: data.site.html || '', css: data.site.css || '' });
        }
        setMissions(data.missions || []);
      } catch (error) {
        console.error('Error loading website:', error);
      } finally {
        if (!cancelled) setLoaded(true);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  const save = useCallback(async (payload) => {
    setStatus('saving');
    try {
      const res = await apiFetch(`${API_URL}/api/site/me`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (res.status === 413) return setStatus('big');
      if (!res.ok) throw new Error(`status ${res.status}`);
      const data = await res.json();
      setMissions(data.missions || []);
      if (typeof data.total === 'number') setTotalFromServer(data.total);
      if (data.newlyCompleted?.length) {
        const xp = data.newlyCompleted.reduce((sum, m) => sum + m.awarded, 0);
        const first = SITE_MISSIONS.find((m) => m.id === data.newlyCompleted[0].id);
        setCelebrate(
          data.newlyCompleted.length === 1
            ? `Mission done: ${first?.title}! +${xp} XP`
            : `${data.newlyCompleted.length} missions done! +${xp} XP`
        );
      }
      setStatus('saved');
    } catch (error) {
      console.error('Error saving website:', error);
      setStatus('error');
    }
  }, [setTotalFromServer]);

  // Save a moment after the last change
  useEffect(() => {
    if (!loaded) return undefined;
    if (skipNextSave.current) {
      skipNextSave.current = false;
      return undefined;
    }
    const timer = setTimeout(() => save({ mode, blocks: site, html: page.html, css: page.css }), SAVE_DELAY);
    return () => clearTimeout(timer);
  }, [loaded, mode, site, page, save]);

  const switchMode = (_, next) => {
    if (!next || next === mode) return;
    if (next === 'code') {
      // Start code mode from what the blocks make
      setCode(generated);
      setMode('code');
    } else if (code.html === generated.html && code.css === generated.css) {
      setMode('blocks');
    } else {
      setConfirmBlocks(true);
    }
  };

  const addSnippet = (snippet) => {
    setCode((c) => {
      const key = codeTab;
      const current = c[key].trimEnd();
      return { ...c, [key]: `${current}${current ? '\n\n' : ''}${snippet}\n` };
    });
  };

  if (!loaded) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', py: 10 }}>
        <CircularProgress sx={{ color: '#64ffda' }} />
      </Box>
    );
  }

  const builder = (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
      {mode === 'blocks' ? (
        <>
          <BlockEditor blocks={site.blocks} onChange={(blocks) => setSite((s) => ({ ...s, blocks }))} />
          <ThemePanel theme={site.theme} onChange={(theme) => setSite((s) => ({ ...s, theme }))} />
        </>
      ) : (
        <Box sx={panel}>
          <Tabs
            value={codeTab}
            onChange={(_, v) => setCodeTab(v)}
            sx={{
              minHeight: 40, mb: 1,
              '& .MuiTab-root': { minHeight: 40, color: 'rgba(255,255,255,0.5)', fontWeight: 700, textTransform: 'none' },
              '& .Mui-selected': { color: '#64ffda !important' },
              '& .MuiTabs-indicator': { background: '#64ffda' },
            }}
          >
            <Tab value="html" label="HTML" />
            <Tab value="css" label="CSS" />
          </Tabs>
          <Editor
            key={codeTab}
            height="360px"
            language={codeTab}
            value={code[codeTab]}
            onChange={(val) => setCode((c) => ({ ...c, [codeTab]: val || '' }))}
            options={{ fontSize: 14, minimap: { enabled: false }, wordWrap: 'on', scrollBeyondLastLine: false }}
          />
          <Box sx={{ fontSize: 12, color: 'rgba(255,255,255,0.45)', mt: 1.5, mb: 0.75 }}>
            ADD TO YOUR {codeTab.toUpperCase()}
          </Box>
          <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
            {(codeTab === 'html' ? HTML_SNIPPETS : CSS_SNIPPETS).map((s) => (
              <Box key={s.label} component="button" type="button" onClick={() => addSnippet(s.code)} sx={chip}>
                + {s.label}
              </Box>
            ))}
          </Box>
        </Box>
      )}
    </Box>
  );

  const preview = (
    <Box>
      <Box sx={{ fontSize: 12, color: 'rgba(255,255,255,0.45)', mb: 0.75 }}>👀 LIVE PREVIEW</Box>
      <SitePreview html={page.html} css={page.css} height={isNarrow ? 520 : 460} />
    </Box>
  );

  const missionList = <MissionList completed={missions} />;

  return (
    <Box sx={{ p: { xs: 0.5, md: 2 }, color: '#fff' }}>
      {/* Header */}
      <Box sx={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 1.5, mb: 2 }}>
        <Box sx={{ flex: 1, minWidth: 180 }}>
          <Typography sx={{
            fontSize: { xs: 22, md: 26 }, fontWeight: 800,
            background: 'linear-gradient(90deg, #64ffda, #4fc3f7)',
            WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent',
          }}>
            My Website 🌐
          </Typography>
          <Box sx={{ fontSize: 13, color: 'rgba(255,255,255,0.45)', minHeight: 18 }}>
            {STATUS_TEXT[status] || 'Build your own page, block by block'}
          </Box>
        </Box>
        <ToggleButtonGroup
          exclusive
          value={mode}
          onChange={switchMode}
          size="small"
          sx={{
            background: 'rgba(255,255,255,0.04)', borderRadius: '12px',
            '& .MuiToggleButton-root': {
              color: 'rgba(255,255,255,0.55)', border: '1px solid rgba(255,255,255,0.1)',
              textTransform: 'none', fontWeight: 700, px: 2,
            },
            '& .Mui-selected': { color: '#0b0920 !important', background: '#64ffda !important' },
          }}
        >
          <ToggleButton value="blocks">🧩 Blocks</ToggleButton>
          <ToggleButton value="code">{'</>'} Code</ToggleButton>
        </ToggleButtonGroup>
      </Box>

      {isNarrow ? (
        <>
          <Tabs
            value={mobileTab}
            onChange={(_, v) => setMobileTab(v)}
            variant="fullWidth"
            sx={{
              mb: 1.5, minHeight: 40, background: 'rgba(255,255,255,0.03)', borderRadius: '12px',
              '& .MuiTab-root': { minHeight: 40, color: 'rgba(255,255,255,0.5)', fontWeight: 700, textTransform: 'none' },
              '& .Mui-selected': { color: '#64ffda !important' },
              '& .MuiTabs-indicator': { background: '#64ffda' },
            }}
          >
            <Tab value="build" label="🛠️ Build" />
            <Tab value="preview" label="👀 Preview" />
            <Tab value="missions" label={`🏆 ${missions.length}/${SITE_MISSIONS.length}`} />
          </Tabs>
          {mobileTab === 'build' && builder}
          {mobileTab === 'preview' && preview}
          {mobileTab === 'missions' && missionList}
        </>
      ) : (
        <Box sx={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: 2.5, alignItems: 'start' }}>
          {builder}
          <Box sx={{ position: 'sticky', top: 80, display: 'flex', flexDirection: 'column', gap: 2 }}>
            {preview}
            {missionList}
          </Box>
        </Box>
      )}

      <Snackbar
        open={!!celebrate}
        autoHideDuration={4000}
        onClose={() => setCelebrate(null)}
        anchorOrigin={{ vertical: 'top', horizontal: 'center' }}
      >
        <Alert severity="success" variant="filled" onClose={() => setCelebrate(null)} sx={{ fontWeight: 700 }}>
          🎉 {celebrate}
        </Alert>
      </Snackbar>

      <Dialog open={confirmBlocks} onClose={() => setConfirmBlocks(false)}>
        <DialogTitle>Go back to blocks?</DialogTitle>
        <DialogContent>
          The changes you made in code mode will be lost. Your page will go back to what your blocks make.
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setConfirmBlocks(false)}>Stay in code</Button>
          <Button
            color="error"
            onClick={() => {
              setConfirmBlocks(false);
              setMode('blocks');
            }}
          >
            Use blocks
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}

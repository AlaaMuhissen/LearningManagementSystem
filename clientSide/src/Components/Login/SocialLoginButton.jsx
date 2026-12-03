import { useEffect, useState } from 'react';
import {
  signInWithPopup, signInWithRedirect, getRedirectResult,
  GoogleAuthProvider, FacebookAuthProvider,
} from 'firebase/auth';
import { useNavigate } from 'react-router-dom';
import API_URL from '../../config/api.js';
import apiFetch from '../../config/apiFetch.js';
import { auth, usesSameSiteAuth } from '../../config/firebase';
import {
  isInAppBrowser, isSafari, IN_APP_BROWSER_MESSAGE, socialAuthErrorMessage,
} from './socialAuthHelpers';
import BoyAvatar from '/boy.png';
import GirlAvatar from '/girl.png';

const PROVIDERS = {
  'google.com': { name: 'Google', create: () => new GoogleAuthProvider() },
  'facebook.com': { name: 'Facebook', create: () => new FacebookAuthProvider() },
};

const AVATAR_OPTIONS = [
  { id: 'boy', label: 'Boy', src: BoyAvatar },
  { id: 'girl', label: 'Girl', src: GirlAvatar },
];

// Which provider started a redirect, so only that button reports its result or error.
const REDIRECT_KEY = 'cq_social_redirect';

// getRedirectResult must run once per page load, but both buttons can be on the page.
let redirectResultPromise = null;
const sharedRedirectResult = () => {
  if (!redirectResultPromise) redirectResultPromise = getRedirectResult(auth);
  return redirectResultPromise;
};

// Parse a response as JSON without crashing on an empty body
async function safeJson(response) {
  const text = await response.text();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

/**
 * "Continue with Google / Facebook".
 * Chrome and most browsers: popup. Safari: full-page redirect, because Safari
 * blocks the popup from reporting back (only on hosts set up for same-site
 * sign-in, see config/firebase.js). Inside other apps' built-in browsers
 * sign-in is blocked by Google, so we ask the user to open a real browser.
 */
export default function SocialLoginButton({ providerId, className = 'social-btn', icon }) {
  const { name, create } = PROVIDERS[providerId];
  const navigate = useNavigate();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [pendingUserId, setPendingUserId] = useState(null); // set once a NEW account is created
  const [avatarChoice, setAvatarChoice] = useState('boy');

  // After signing in: find or create the CodeQuest account, then go to the dashboard
  const finish = async (user) => {
    const res = await apiFetch(`${API_URL}/api/user/getStudent/${encodeURIComponent(user.email)}`);
    const data = res.ok ? await safeJson(res) : null;

    if (data) {
      navigate(data.role === 'teacher' || data.role === 'admin' ? '/teacher-dashboard' : '/dashboard');
      return;
    }

    if (res.status !== 404) {
      // Not "no account yet": don't create a duplicate for someone who exists
      setError(`Something went wrong signing in (server answered ${res.status}). Please try again.`);
      return;
    }

    const createRes = await apiFetch(`${API_URL}/api/user/addNewStudent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: user.displayName || user.email.split('@')[0],
        phone: '',
        address: '',
      }),
    });

    if (!createRes.ok) {
      setError(`Couldn't finish setting up your account (server answered ${createRes.status}). Please try again in a moment.`);
      return;
    }

    // Brand-new account: show the avatar picker before going on
    const created = await safeJson(createRes);
    if (created?.id) setPendingUserId(created.id);
    else navigate('/dashboard');
  };

  // Coming back from a redirect sign-in
  useEffect(() => {
    if (sessionStorage.getItem(REDIRECT_KEY) !== providerId) return;
    let cancelled = false;
    setBusy(true);
    sharedRedirectResult()
      .then(async (result) => {
        sessionStorage.removeItem(REDIRECT_KEY);
        if (!cancelled && result?.user) await finish(result.user);
      })
      .catch((err) => {
        sessionStorage.removeItem(REDIRECT_KEY);
        console.error(`${name} redirect sign-in failed:`, err.code, err.message);
        if (!cancelled) setError(socialAuthErrorMessage(err, name));
      })
      .finally(() => { if (!cancelled) setBusy(false); });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [providerId]);

  const startRedirect = async (provider) => {
    sessionStorage.setItem(REDIRECT_KEY, providerId);
    await signInWithRedirect(auth, provider); // leaves the page
  };

  const signIn = async () => {
    setError('');
    if (isInAppBrowser()) {
      setError(IN_APP_BROWSER_MESSAGE);
      return;
    }
    const provider = create();
    try {
      if (usesSameSiteAuth && isSafari()) {
        await startRedirect(provider);
        return;
      }
      const result = await signInWithPopup(auth, provider);
      setBusy(true);
      await finish(result.user);
    } catch (err) {
      if (err.code === 'auth/popup-blocked' && usesSameSiteAuth) {
        await startRedirect(provider);
        return;
      }
      console.error(`Error signing in with ${name}:`, err.code, err.message);
      setError(socialAuthErrorMessage(err, name));
    } finally {
      setBusy(false);
    }
  };

  const finishSignup = () => {
    window.localStorage.setItem(`avatar_pref_${pendingUserId}`, avatarChoice);
    navigate('/dashboard');
  };

  return (
    <>
      <button className={className} onClick={signIn} type="button" disabled={busy}>
        {icon}
        {busy ? 'Signing in…' : `Continue with ${name}`}
      </button>
      {error && <div className="login-error">⚠️ {error}</div>}

      {/* Avatar picker: only right after a brand-new account is created */}
      {pendingUserId && (
        <div style={{
          position: 'fixed', inset: 0, zIndex: 2000,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          background: 'rgba(5,8,20,0.75)', backdropFilter: 'blur(4px)',
        }}>
          <div style={{
            width: 320, padding: 28, borderRadius: 20, textAlign: 'center',
            background: 'linear-gradient(160deg, #131a3a 0%, #0d1228 100%)',
            border: '1px solid rgba(100,255,218,0.15)',
          }}>
            <div style={{ fontSize: 15, fontWeight: 700, color: '#e6f1ff', marginBottom: 4 }}>
              Welcome! 🎉
            </div>
            <div style={{ fontSize: 12.5, color: 'rgba(255,255,255,0.4)', marginBottom: 18 }}>
              Choose your avatar to get started
            </div>
            <div style={{ display: 'flex', justifyContent: 'center', gap: 14, marginBottom: 20 }}>
              {AVATAR_OPTIONS.map(opt => (
                <div
                  key={opt.id}
                  onClick={() => setAvatarChoice(opt.id)}
                  style={{
                    display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4,
                    cursor: 'pointer', padding: 10, borderRadius: 12,
                    border: `1px solid ${avatarChoice === opt.id ? '#64ffda' : 'rgba(255,255,255,0.12)'}`,
                    background: avatarChoice === opt.id ? 'rgba(100,255,218,0.08)' : 'rgba(255,255,255,0.02)',
                  }}
                >
                  <div style={{
                    width: 52, height: 52, borderRadius: '50%', overflow: 'hidden',
                    background: '#0d1228', display: 'flex', alignItems: 'center', justifyContent: 'center',
                  }}>
                    <img src={opt.src} alt={opt.label} style={{ width: '72%', height: '72%', objectFit: 'contain' }} />
                  </div>
                  <span style={{ fontSize: 12, color: avatarChoice === opt.id ? '#64ffda' : 'rgba(255,255,255,0.5)' }}>
                    {opt.label}
                  </span>
                </div>
              ))}
            </div>
            <button
              type="button"
              onClick={finishSignup}
              style={{
                width: '100%', padding: '10px 0', border: 'none', cursor: 'pointer',
                borderRadius: 10, fontWeight: 700, fontSize: 13.5,
                color: '#0d1228', background: 'linear-gradient(135deg, #64ffda, #4fc3f7)',
              }}
            >
              Continue →
            </button>
          </div>
        </div>
      )}
    </>
  );
}

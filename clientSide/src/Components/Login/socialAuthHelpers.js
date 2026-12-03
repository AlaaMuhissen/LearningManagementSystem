// Shared helpers for "Continue with Google / Facebook".

/**
 * True inside the built-in browsers of apps like Instagram, Facebook, LinkedIn,
 * TikTok, Snapchat, Line or an Android WebView. Google blocks sign-in there
 * ("disallowed_useragent") and popups usually can't open.
 */
export function isInAppBrowser() {
  const ua = navigator.userAgent || '';
  return (
    /FBAN|FBAV|FB_IAB|Instagram|LinkedInApp|Line\/|Snapchat|TikTok|musical_ly|Twitter|MicroMessenger/i.test(ua) ||
    // Android WebView adds "; wv)"
    /; wv\)/.test(ua)
  );
}

export const IN_APP_BROWSER_MESSAGE =
  "Google and Facebook sign-in don't work inside other apps. " +
  'Open this page in Chrome or Safari (menu ⋮ or ··· → "Open in browser"), then try again.';

/** Turn a Firebase auth error into a message a student can act on. */
export function socialAuthErrorMessage(error, providerName) {
  const code = error?.code || '';
  // fetch() to our own API failed (server asleep, offline, CORS)
  if (!code && error?.name === 'TypeError') {
    return "Signed in with " + providerName + ", but couldn't reach the CodeQuest server. Wait a few seconds and try again.";
  }
  switch (code) {
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return ''; // the user closed the window: not an error worth showing
    case 'auth/popup-blocked':
      return `Your browser blocked the ${providerName} sign-in window. Allow pop-ups for this site and try again.`;
    case 'auth/operation-not-supported-in-environment':
    case 'auth/web-storage-unsupported':
      return isInAppBrowser()
        ? IN_APP_BROWSER_MESSAGE
        : `${providerName} sign-in isn't supported in this browser mode (private mode or blocked cookies). Try a normal Chrome or Safari window.`;
    case 'auth/unauthorized-domain':
      return `${providerName} sign-in isn't enabled for this web address yet (${window.location.hostname}).`;
    case 'auth/network-request-failed':
      return 'No connection to the sign-in service. Check your internet and try again.';
    case 'auth/account-exists-with-different-credential':
      return 'This email is already registered with a different sign-in method. Use that one instead.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Wait a minute and try again.';
    default:
      return `Something went wrong signing in with ${providerName}${code ? ` (${code})` : ''}. Please try again.`;
  }
}

/**
 * Safari (iPhone, iPad and Mac), but not Chrome/Firefox/Edge on iPhone, which
 * report "CriOS" / "FxiOS" / "EdgiOS". Safari blocks the sign-in popup from
 * talking to our page, so it signs in with a full-page redirect instead.
 */
export function isSafari() {
  const ua = navigator.userAgent || '';
  return /Safari/i.test(ua) && !/Chrome|Chromium|CriOS|FxiOS|EdgiOS|OPiOS|Android/i.test(ua);
}

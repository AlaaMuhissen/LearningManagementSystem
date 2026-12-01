import { auth } from './firebase';

/**
 * fetch() that adds the logged-in user's Firebase ID token.
 * getIdToken() returns a cached token and refreshes it when it expires,
 * so this is cheap to call on every request.
 * If the caller already set an Authorization header, it is left alone.
 */
export default async function apiFetch(url, options = {}) {
  const headers = new Headers(options.headers || {});
  const user = auth.currentUser;

  if (user && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${await user.getIdToken()}`);
  }

  return fetch(url, { ...options, headers });
}

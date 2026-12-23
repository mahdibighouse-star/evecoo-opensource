// "Continue with Google" by full-page redirect (OpenID Connect, response_type=id_token): no Google script on our pages.
// One random value is both state and nonce; it stays in this tab's sessionStorage, so a token this tab did not ask for
// is ignored. Google returns to /login/#id_token=...&state=... and the server verifies the token.
const KEY = 'evecoo_google';

export type GoogleReturn = { credential: string; nonce: string } | { failed: true } | null;

export function googleAuthUrl(clientId: string, origin: string, nonce: string): string {
  return 'https://accounts.google.com/o/oauth2/v2/auth?' + new URLSearchParams({
    client_id: clientId,
    redirect_uri: `${origin}/login/`,
    response_type: 'id_token',
    scope: 'openid email',
    prompt: 'select_account',
    state: nonce,
    nonce,
  });
}

export function parseGoogleReturn(hash: string, expected: string | null): GoogleReturn {
  const p = new URLSearchParams(hash.replace(/^#/, ''));
  const credential = p.get('id_token');
  if (!credential && !p.has('error')) return null;
  if (p.get('error') === 'access_denied') return null; // the user pressed cancel
  if (!credential || !expected || p.get('state') !== expected) return { failed: true };
  return { credential, nonce: expected };
}

export function startGoogleLogin(clientId: string): void {
  const nonce = Array.from(crypto.getRandomValues(new Uint8Array(24)), (b) => b.toString(16).padStart(2, '0')).join('');
  sessionStorage.setItem(KEY, nonce);
  window.location.assign(googleAuthUrl(clientId, window.location.origin, nonce));
}

/** Reads the answer once and removes the token from the address bar and history. */
export function takeGoogleReturn(): GoogleReturn {
  if (!/[#&](id_token|error)=/.test(window.location.hash)) return null;
  const expected = sessionStorage.getItem(KEY);
  sessionStorage.removeItem(KEY);
  const r = parseGoogleReturn(window.location.hash, expected);
  window.history.replaceState(window.history.state, '', window.location.pathname);
  return r;
}

/**
 * RFC 7636 Proof Key for Code Exchange helpers.
 * The client ID is public; no client secret is needed in a browser app.
 */
export function createVerifier() {
  const bytes = new Uint8Array(64);
  globalThis.crypto.getRandomValues(bytes);
  return Array.from(bytes, (value) => value.toString(16).padStart(2, '0')).join('');
}

export async function createChallenge(verifier) {
  const bytes = new TextEncoder().encode(verifier);
  const hash = await globalThis.crypto.subtle.digest('SHA-256', bytes);
  const binary = String.fromCharCode(...new Uint8Array(hash));
  return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}

export function buildAuthorizationUrl({ clientId, redirectUri, scopes, state, challenge }) {
  const url = new URL('https://accounts.spotify.com/authorize');
  url.search = new URLSearchParams({
    client_id: clientId,
    response_type: 'code',
    redirect_uri: redirectUri,
    scope: scopes.join(' '),
    state,
    code_challenge_method: 'S256',
    code_challenge: challenge
  }).toString();
  return url.toString();
}

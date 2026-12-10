import { createVerifier, createChallenge, buildAuthorizationUrl } from './pkce.mjs';

const SESSION_KEY = 'david_spotify_session_v2';
const VERIFIER_KEY = 'david_spotify_verifier';
const STATE_KEY = 'david_spotify_state';
const SCOPES = [
  'streaming',
  'user-read-private',
  'user-modify-playback-state',
  'user-read-playback-state',
  'user-library-modify'
];
let pendingRefresh = null;

export function isConfigured() {
  const id = import.meta.env.VITE_SPOTIFY_CLIENT_ID;
  return Boolean(id && id !== 'YOUR_SPOTIFY_CLIENT_ID');
}

function clientId() {
  if (!isConfigured()) {
    throw new Error('Set VITE_SPOTIFY_CLIENT_ID in .env.local or your hosting environment.');
  }
  return import.meta.env.VITE_SPOTIFY_CLIENT_ID;
}

// Spotify requires an exact HTTPS redirect URI on production and 127.0.0.1 locally.
// Register the full URL, including its trailing slash, in your Spotify app settings.
function redirectUri() {
  return window.location.origin + '/';
}

function getSession() {
  try {
    return JSON.parse(sessionStorage.getItem(SESSION_KEY) || 'null');
  } catch {
    return null;
  }
}

function setSession(tokens) {
  const previous = getSession() || {};
  const next = {
    ...previous,
    ...tokens,
    expires_at: Date.now() + (Number(tokens.expires_in) || 3600) * 1000
  };
  sessionStorage.setItem(SESSION_KEY, JSON.stringify(next));
  return next;
}

export function disconnect() {
  sessionStorage.removeItem(SESSION_KEY);
  sessionStorage.removeItem(VERIFIER_KEY);
  sessionStorage.removeItem(STATE_KEY);
}

async function tokenRequest(parameters) {
  const response = await fetch('https://accounts.spotify.com/api/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(parameters)
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error_description || data.error || 'Spotify sign-in failed.');
  }
  return data;
}

export async function signIn() {
  const verifier = createVerifier();
  const state = createVerifier().slice(0, 32);
  const challenge = await createChallenge(verifier);
  sessionStorage.setItem(VERIFIER_KEY, verifier);
  sessionStorage.setItem(STATE_KEY, state);
  window.location.assign(buildAuthorizationUrl({
    clientId: clientId(),
    redirectUri: redirectUri(),
    scopes: SCOPES,
    state,
    challenge
  }));
}

export async function finishSignIn() {
  const params = new URLSearchParams(window.location.search);
  if (!params.has('code') && !params.has('error')) return Boolean(getSession());

  // An authorization code can only be exchanged once. Remove it before awaiting.
  window.history.replaceState({}, '', window.location.pathname);
  const savedState = sessionStorage.getItem(STATE_KEY);
  const verifier = sessionStorage.getItem(VERIFIER_KEY);
  sessionStorage.removeItem(STATE_KEY);
  sessionStorage.removeItem(VERIFIER_KEY);

  if (params.has('error')) throw new Error('Spotify sign-in was declined: ' + params.get('error'));
  if (!savedState || !verifier || savedState !== params.get('state')) {
    throw new Error('Spotify sign-in verification failed. Please try again.');
  }

  const tokens = await tokenRequest({
    client_id: clientId(),
    grant_type: 'authorization_code',
    code: params.get('code'),
    redirect_uri: redirectUri(),
    code_verifier: verifier
  });
  setSession(tokens);
  return true;
}

async function refreshAccessToken() {
  const session = getSession();
  if (!session?.refresh_token) throw new Error('Your Spotify session expired. Sign in again.');
  try {
    const tokens = await tokenRequest({
      client_id: clientId(),
      grant_type: 'refresh_token',
      refresh_token: session.refresh_token
    });
    return setSession(tokens).access_token;
  } catch (error) {
    disconnect();
    throw error;
  }
}

export async function getAccessToken(forceRefresh = false) {
  const session = getSession();
  if (!session?.access_token) throw new Error('Sign in with Spotify to continue.');
  if (!forceRefresh && session.expires_at > Date.now() + 60_000) {
    return session.access_token;
  }
  if (!pendingRefresh) {
    pendingRefresh = refreshAccessToken().finally(() => { pendingRefresh = null; });
  }
  return pendingRefresh;
}

export async function spotifyRequest(path, options = {}) {
  const { method = 'GET', body, signal } = options;
  const perform = (token) => fetch('https://api.spotify.com/v1' + path, {
    method,
    headers: {
      Authorization: 'Bearer ' + token,
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' })
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    signal
  });

  let response = await perform(await getAccessToken());
  if (response.status === 401) {
    response = await perform(await getAccessToken(true));
  }
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    const detail = data.error?.message || data.error_description || 'Request failed';
    if (response.status === 403) {
      throw new Error('Spotify denied access (403). Check Premium, the app allowlist, and your authorized scopes. ' + detail);
    }
    if (response.status === 429) {
      throw new Error('Spotify rate limit reached. Wait before searching again.');
    }
    throw new Error('Spotify API (' + response.status + '): ' + detail);
  }
  if (response.status === 204) return null;
  return response.json();
}

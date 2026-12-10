import test from 'node:test';
import assert from 'node:assert/strict';
import { buildAuthorizationUrl, createChallenge, createVerifier } from '../src/pkce.mjs';

test('PKCE challenge matches RFC 7636 test vector', async () => {
  const verifier = 'dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk';
  assert.equal(await createChallenge(verifier), 'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM');
});

test('generated verifier has valid size and characters', () => {
  const verifier = createVerifier();
  assert.equal(verifier.length, 128);
  assert.match(verifier, /^[A-Za-z0-9\-._~]{43,128}$/);
  assert.notEqual(verifier, createVerifier());
});

test('authorization URL uses PKCE, the exact redirect URL, and scopes', () => {
  const url = new URL(buildAuthorizationUrl({
    clientId: 'test-client',
    redirectUri: 'http://127.0.0.1:5173/',
    scopes: ['streaming', 'user-library-modify'],
    state: 'test-state',
    challenge: 'test-challenge'
  }));
  assert.equal(url.hostname, 'accounts.spotify.com');
  assert.equal(url.searchParams.get('response_type'), 'code');
  assert.equal(url.searchParams.get('client_id'), 'test-client');
  assert.equal(url.searchParams.get('redirect_uri'), 'http://127.0.0.1:5173/');
  assert.equal(url.searchParams.get('code_challenge_method'), 'S256');
  assert.equal(url.searchParams.get('code_challenge'), 'test-challenge');
  assert.equal(url.searchParams.get('state'), 'test-state');
  assert.equal(url.searchParams.get('scope'), 'streaming user-library-modify');
});

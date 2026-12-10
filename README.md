# David's Spotify Studio — React Rebuild (2026)

A modern rebuild of my original React/Express Spotify music player. I originally built this project while learning React, JavaScript, and the Spotify Web API. The new version preserves **music search**, **Spotify Premium playback in the browser**, **album artwork**, and **saving songs** while replacing the broken login/backend flow.

![Original project screenshot](images/snip1.PNG)

## What changed (and why)

| Original app | Rebuilt app |
| --- | --- |
| React 17 and Create React App 4 | React 19 and Vite 7 |
| Node/Express on Heroku | Static React app suitable for Vercel |
| Hard-coded Heroku login/refresh endpoints | OAuth Authorization Code + PKCE in the browser |
| A Spotify Client Secret committed in server.js | No server-side client secret; public Client ID supplied by environment variable |
| Manually scheduled token refresh | Automatic refresh just before expiration, plus one retry on HTTP 401 |
| spotify-web-api-node in the browser | Native fetch with the supported Spotify Web API endpoints |
| Old save-track endpoint via playback library | New PUT /me/library endpoint (2026 Spotify API) |
| Lyrics finder server endpoint | Link to the track in Spotify, where lyrics may be available; no unauthorized lyrics scraping |

**Security notice:** The original repository committed a Spotify **Client Secret** in its historical server.js. The new tree removes that file but **does not erase Git history**. Rotate/revoke the exposed Client Secret in the [Spotify Developer Dashboard](https://developer.spotify.com/dashboard). Never commit a new Client Secret or tokens.

## Features

- Secure Spotify OAuth PKCE sign-in with CSRF state verification
- Access token refresh when the token approaches expiration
- Search for Spotify tracks or artists (up to 10 results per query under the 2026 Personal API limits)
- Track artwork, artist, album, and duration
- Browser audio player using the official Spotify Web Playback SDK (Spotify Premium required)
- Save a song to your Spotify library with the 2026 API
- Links to Spotify for supported lyrics and full track details
- Responsive dark UI, keyboard-accessible controls, loading and error states

## Setup

### 1. Install prerequisites

- [Node.js 22.12+](https://nodejs.org/)
- An existing or new [Spotify Developer application](https://developer.spotify.com/dashboard)
- Spotify Premium for the developer account and browser playback

### 2. Rotate the old secret and obtain a Client ID

Open the [Spotify Developer Dashboard](https://developer.spotify.com/dashboard). Locate your original Spotify application and **rotate the secret committed in the old server.js**. The new browser-only app uses the *public Client ID*, never the Client Secret.

In your Spotify application's settings, add this **exact** development redirect URI (including trailing slash):

    http://127.0.0.1:5173/

Do not substitute localhost. Spotify requires an explicit loopback IP for local HTTP redirects and HTTPS in production.

### 3. Install and run

    git clone https://github.com/davidmstanleyjr/spotify-react-app.git
    cd spotify-react-app
    npm install
    cp .env.example .env.local

Open .env.local and replace YOUR_SPOTIFY_CLIENT_ID with the Spotify Client ID.

    npm test
    npm run dev

Open http://127.0.0.1:5173/ (exactly that host, not localhost). Click **Connect with Spotify**, approve the requested permissions, and search for a track. Select a result and use the bottom Play button to start playback.

If the browser player cannot start, confirm your Spotify Premium subscription, the app's allowlist, and that the browser supports DRM/protected content and audio playback.

### 4. How authentication works, step by step

1. Clicking Connect generates a cryptographically random 128-character PKCE code verifier and a unique CSRF state.
2. The app hashes the verifier with SHA-256 and sends the challenge, state, Client ID, redirect URI, and required scopes to Spotify.
3. Spotify redirects the browser to the registered redirect URI with a one-time authorization code.
4. The app verifies that the returned state matches the original state, then exchanges the code plus verifier at Spotify's token endpoint. No Client Secret is transmitted.
5. Access and refresh tokens are saved only in **sessionStorage** for that browser tab (not committed to the repository).
6. Requests to Spotify use the access token. The app refreshes expiring tokens and retries one unauthorized request. Revoked/expired refresh tokens require a new sign-in.
7. Sign out deletes local session data. It does not revoke the app's permission on Spotify; users can revoke it via Spotify account settings.

### 5. How playback and library saving work

1. Enter at least two characters in the search field. The app waits briefly to avoid excessive requests, then calls GET /v1/search?type=track&limit=10 with a bearer token.
2. Choose a result to show its artwork, artist, album, and duration.
3. The Web Playback SDK creates a Spotify Connect device for the browser. Wait until the player is ready.
4. Press Play. The app activates the SDK on the user gesture, transfers playback to the browser device, and starts the track through PUT /me/player/play.
5. Play/Pause and volume are controlled by the Web Playback SDK.
6. Save to Library calls PUT /me/library?uris=... with user-library-modify authorization.

Spotify does not provide a general-purpose lyrics endpoint through the Web API. The old lyrics-finder integration depended on an unrelated third-party service and is not retained as a reliable or licensed lyrics provider. The rebuilt app offers an Open in Spotify link instead.

### 6. Deploy the website live on Vercel

1. Merge the rebuild pull request into main after checking the code and CI.
2. Sign in at [vercel.com](https://vercel.com/) and choose **Add New → Project**.
3. Import **davidmstanleyjr/spotify-react-app** from GitHub.
4. Choose **Framework Preset: Vite**, Root Directory: repository root, Build Command: npm run build, Output Directory: dist.
5. In Vercel's Environment Variables, set VITE_SPOTIFY_CLIENT_ID to your **public Client ID**. Do **not** add your Spotify Client Secret.
6. Click Deploy. Copy the resulting HTTPS URL. For example, if your actual domain is https://YOUR-PROJECT.vercel.app, add this **exact** redirect URI in Spotify Developer Dashboard:

       https://YOUR-PROJECT.vercel.app/

   The exact URL **must** match the deployed origin and include the trailing slash.
7. Redeploy if you changed environment variables. Visit the production URL, connect Spotify, test searching, playback, saving tracks, and refreshing the page.
8. Optional: connect a custom HTTPS domain in Vercel and register its exact redirect URI in Spotify as well.

**Important:** Vercel does not automatically provision Spotify API credentials or register redirect URIs. Those steps must be done in your Spotify dashboard. For live URLs beyond your development redirect, add each exact origin you intend to use. Preview deployment URLs may change, so prefer a stable production URL.

### Spotify access restrictions (2026)

Publishing the site publicly **does not** mean everyone can log in. Spotify Personal/Development access requires a Premium developer account and limits which Spotify accounts can use the app. Add tester accounts in Spotify Dashboard **User Management**. Broader/public Spotify API access requires the appropriate approved Spotify tier; a public Vercel URL by itself does not grant it.

Spotify's Web Playback SDK also requires Spotify Premium and a compatible browser. Spotify's policy restricts commercial streaming applications.

### Troubleshooting

| Problem | Fix |
| --- | --- |
| INVALID_CLIENT: Invalid redirect URI | Register http://127.0.0.1:5173/ locally, or your actual production HTTPS origin followed by /. Match capitalization, protocol, path, and slash exactly. |
| Can't see the Spotify Connect button | Configure VITE_SPOTIFY_CLIENT_ID and restart the Vite server or redeploy Vercel. |
| 403 after signing in | Confirm Premium and that this account is allowlisted in Spotify Dashboard; verify scopes. |
| 401 or a failed refresh | Sign out and reconnect; refresh tokens may be revoked or expire. |
| Playback won't start | Use a Premium account, wait for the browser device to become ready, click Play in a supported browser, and check DRM/audio permissions. |
| Rate limit | Wait and retry. The search field already debounces requests. |
| Lyrics not shown | Spotify Web API has no general-purpose lyrics endpoint; use the track's Spotify link. |

## Build and tests

    npm test
    npm run build
    npm run preview

GitHub Actions runs unit tests and a Vite production build on PRs and on pushes to main.

## Project layout

    src/pkce.mjs       OAuth PKCE cryptography and URL construction
    src/spotify.js     Spotify login, token management, and Web API wrapper
    src/App.jsx        Search UI, selected track, library save controls
    src/Player.jsx     Spotify Web Playback SDK
    src/styles.css     Responsive visual design
    tests/             PKCE unit tests
    vercel.json        Static Vercel build settings

## References

- [Spotify PKCE tutorial](https://developer.spotify.com/personal/documentation/web-api/tutorials/user-authorization-with-pkce)
- [Spotify Web Playback SDK](https://developer.spotify.com/documentation/web-playback-sdk)
- [Spotify search endpoint](https://developer.spotify.com/personal/documentation/web-api/reference/search)
- [Spotify save-to-library endpoint](https://developer.spotify.com/personal/documentation/web-api/reference/save-library-items)
- [Spotify application quotas](https://developer.spotify.com/personal/documentation/web-api/concepts/quota-modes)

## Original project

The first version of this app was built to practice React, JavaScript, Express, and deploying to Heroku. Its original implementation remains accessible in repository history. This rebuild retains the spirit of the music player while replacing unsupported deployment and authentication patterns.

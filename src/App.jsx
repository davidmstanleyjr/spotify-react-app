import React, { useEffect, useState } from 'react';
import Player from './Player.jsx';
import { disconnect, finishSignIn, getAccessToken, isConfigured, signIn, spotifyRequest } from './spotify.js';

function formatDuration(ms) {
  const seconds = Math.floor((ms || 0) / 1000);
  return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
}

function TrackRow({ track, selected, onSelect }) {
  return (
    <button type="button" className={'track-row' + (selected ? ' is-selected' : '')}
      onClick={() => onSelect(track)} aria-pressed={selected}>
      {track.album?.images?.[0]?.url
        ? <img src={track.album.images[0].url} alt="" loading="lazy" />
        : <div className="track-placeholder" aria-hidden="true">♫</div>}
      <span className="track-details">
        <strong>{track.name}</strong>
        <small>{track.artists?.map((artist) => artist.name).join(', ')}</small>
      </span>
      <span className="track-duration">{formatDuration(track.duration_ms)}</span>
      <span className="track-arrow" aria-hidden="true">↗</span>
    </button>
  );
}

export default function App() {
  const [auth, setAuth] = useState({ status: 'loading', name: '' });
  const [query, setQuery] = useState('');
  const [tracks, setTracks] = useState([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState('');
  const [selected, setSelected] = useState(null);
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');

  useEffect(() => {
    let cancelled = false;
    async function initialize() {
      if (!isConfigured()) {
        if (!cancelled) setAuth({ status: 'unconfigured', name: '' });
        return;
      }
      try {
        const hasSession = await finishSignIn();
        if (!hasSession) {
          if (!cancelled) setAuth({ status: 'signed-out', name: '' });
          return;
        }
        await getAccessToken();
        const profile = await spotifyRequest('/me');
        if (!cancelled) setAuth({ status: 'ready', name: profile.display_name || profile.id || 'Spotify listener' });
      } catch (err) {
        if (!cancelled) setAuth({ status: 'error', name: '', message: err.message });
      }
    }
    initialize();
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (auth.status !== 'ready' || query.trim().length < 2) {
      setTracks([]);
      setSearching(false);
      setSearchError('');
      return;
    }

    const controller = new AbortController();
    setSearching(true);
    setSearchError('');
    const timer = setTimeout(async () => {
      try {
        const data = await spotifyRequest('/search?q=' + encodeURIComponent(query.trim()) + '&type=track&limit=10', {
          signal: controller.signal
        });
        if (!controller.signal.aborted) setTracks(data.tracks?.items || []);
      } catch (err) {
        if (!controller.signal.aborted) {
          setTracks([]);
          setSearchError(err.message);
        }
      } finally {
        if (!controller.signal.aborted) setSearching(false);
      }
    }, 350);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [auth.status, query]);

  function selectTrack(track) {
    setSelected(track);
    setSaved(false);
    setSaveError('');
  }

  async function saveTrack() {
    if (!selected || saving || saved) return;
    setSaving(true);
    setSaveError('');
    try {
      await spotifyRequest('/me/library?uris=' + encodeURIComponent(selected.uri), { method: 'PUT' });
      setSaved(true);
    } catch (err) {
      setSaveError(err.message);
    } finally {
      setSaving(false);
    }
  }

  function signOut() {
    disconnect();
    window.location.assign('/');
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand"><span className="brand-icon" aria-hidden="true">♫</span><span>SPOTIFY <em>STUDIO</em></span></div>
        <div className="sidebar-section">YOUR SPACE</div>
        <div className="sidebar-link active"><span aria-hidden="true">◉</span> Discover music</div>
        <div className="sidebar-link"><span aria-hidden="true">⌕</span> Search tracks</div>
        <div className="sidebar-note">
          <span className="note-symbol" aria-hidden="true">✳</span>
          <strong>Made for music lovers.</strong>
          <p>A modern rebuild of my original React and Spotify project.</p>
        </div>
        <div className="sidebar-bottom">BUILT BY DAVID STANLEY · 2026</div>
      </aside>

      <main className="main-content">
        <header className="topbar">
          <div className="eyebrow"><span className="online-dot" /> CONNECTED TO THE MUSIC</div>
          {auth.status === 'ready'
            ? <div className="account"><span aria-hidden="true">●</span> {auth.name} <button type="button" onClick={signOut}>Sign out</button></div>
            : <span className="topbar-caption">A SPOTIFY WEB APP</span>}
        </header>

        <section className="hero">
          <div className="hero-kicker">YOUR SOUNDTRACK STARTS HERE</div>
          <h1>Discover your <span>next favorite.</span></h1>
          <p>Search the Spotify catalog, find what moves you, and listen right here in your browser.</p>
          <div className="hero-decoration" aria-hidden="true"><span>♫</span></div>
        </section>

        {auth.status !== 'ready' ? (
          <section className="login-panel">
            {auth.status === 'loading' && <p>Checking your Spotify session…</p>}
            {auth.status === 'unconfigured' && <>
              <h2>One-time setup required</h2>
              <p>Set <code>VITE_SPOTIFY_CLIENT_ID</code> in your environment and register this exact redirect URI in your Spotify dashboard:</p>
              <code className="uri-code">{window.location.origin + '/'}</code>
              <p>See <a href="https://github.com/davidmstanleyjr/spotify-react-app#setup" target="_blank" rel="noreferrer">README setup instructions</a>.</p>
            </>}
            {auth.status === 'error' && <>
              <h2>Spotify sign-in needs attention</h2>
              <p role="alert" className="error-text">{auth.message}</p>
              <button className="spotify-button" type="button" onClick={() => signIn().catch((err) => setAuth({ status: 'error', message: err.message }))}>Try signing in again</button>
            </>}
            {auth.status === 'signed-out' && <>
              <div className="login-icon" aria-hidden="true">♫</div>
              <h2>Connect your Spotify account</h2>
              <p>You'll need a Spotify Premium account with access to this developer application.</p>
              <button className="spotify-button" type="button" onClick={() => signIn().catch((err) => setAuth({ status: 'error', message: err.message }))}>Connect with Spotify <span aria-hidden="true">↗</span></button>
            </>}
          </section>
        ) : (
          <>
            <section className="search-section" aria-label="Music search">
              <label htmlFor="music-search">SEARCH THE CATALOG</label>
              <div className="search-box"><span aria-hidden="true">⌕</span><input id="music-search" type="search" value={query}
                onChange={(event) => setQuery(event.target.value)} placeholder="Search for a song or artist…" autoComplete="off" />
              </div>
              <div className="search-hint">Search for an artist, album, or track name. Results appear as you type.</div>
            </section>
            <div className="content-grid">
              <section className="results-panel">
                <div className="section-heading"><h2>{query.length >= 2 ? 'Search results' : 'Find your rhythm'}</h2><span>{tracks.length ? tracks.length + ' TRACKS' : 'SPOTIFY CATALOG'}</span></div>
                {searchError && <p className="error-text" role="alert">{searchError}</p>}
                {searching && <p className="empty-state">Searching Spotify…</p>}
                {!searching && tracks.length > 0 && <div className="track-list">{tracks.map((track) =>
                  <TrackRow key={track.id} track={track} selected={selected?.uri === track.uri} onSelect={selectTrack} />
                )}</div>}
                {!searching && !tracks.length && !searchError && <div className="empty-state">
                  <span className="empty-icon" aria-hidden="true">♪</span>
                  <strong>{query.trim().length >= 2 ? 'No tracks found' : 'Your next favorite song is waiting.'}</strong>
                  <p>{query.trim().length >= 2 ? 'Try another artist or a shorter search.' : 'Type something in the search bar to explore Spotify.'}</p>
                </div>}
              </section>
              <section className="details-panel">
                <div className="section-heading"><h2>Selected track</h2><span>ON DECK</span></div>
                {selected ? <>
                  {selected.album?.images?.[0]?.url
                    ? <img className="selected-art" src={selected.album.images[0].url} alt={'Album cover for ' + selected.album.name} />
                    : <div className="selected-art selected-placeholder" aria-hidden="true">♫</div>}
                  <h3>{selected.name}</h3>
                  <p className="selected-artist">{selected.artists?.map((artist) => artist.name).join(', ')}</p>
                  <div className="track-meta"><span>ALBUM</span><strong>{selected.album?.name || 'Unknown album'}</strong></div>
                  <div className="track-meta"><span>DURATION</span><strong>{formatDuration(selected.duration_ms)}</strong></div>
                  <button className="save-button" type="button" disabled={saved || saving} onClick={saveTrack}>
                    {saved ? '✓ Saved to library' : saving ? 'Saving…' : '+ Save to Spotify library'}
                  </button>
                  {saveError && <p role="alert" className="error-text">{saveError}</p>}
                  <a className="lyrics-link" href={selected.external_urls?.spotify || 'https://open.spotify.com/track/' + selected.id}
                    target="_blank" rel="noreferrer">Open in Spotify for lyrics ↗</a>
                  <p className="details-caption">Select Play below to stream this track in your browser.</p>
                </> : <div className="details-empty"><span aria-hidden="true">♫</span><p>Choose a track from your search results to see it here.</p></div>}
              </section>
            </div>
          </>
        )}
      </main>
      {auth.status === 'ready' && <Player track={selected} />}
    </div>
  );
}

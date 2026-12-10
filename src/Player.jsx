import React, { useEffect, useRef, useState } from 'react';
import { getAccessToken, spotifyRequest } from './spotify.js';

export default function Player({ track }) {
  const playerRef = useRef(null);
  const [deviceId, setDeviceId] = useState('');
  const [playing, setPlaying] = useState(false);
  const [volume, setVolume] = useState(65);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let player;

    function setup() {
      if (cancelled || !window.Spotify?.Player || player) return;
      player = new window.Spotify.Player({
        name: "David's Spotify Studio",
        getOAuthToken: async (callback) => {
          try {
            callback(await getAccessToken());
          } catch (err) {
            if (!cancelled) setError(err.message);
          }
        },
        volume: 0.65
      });
      playerRef.current = player;
      player.addListener('ready', ({ device_id }) => {
        if (!cancelled) setDeviceId(device_id);
      });
      player.addListener('not_ready', () => {
        if (!cancelled) setDeviceId('');
      });
      player.addListener('player_state_changed', (state) => {
        if (!cancelled) setPlaying(Boolean(state && !state.paused));
      });
      for (const event of ['initialization_error', 'authentication_error', 'account_error', 'playback_error']) {
        player.addListener(event, ({ message }) => {
          if (!cancelled) setError(message || 'Spotify playback error');
        });
      }
      player.connect().then((connected) => {
        if (!connected && !cancelled) setError('Could not connect the browser player.');
      }).catch((err) => {
        if (!cancelled) setError(err.message);
      });
    }

    if (window.Spotify?.Player) {
      setup();
    } else {
      window.onSpotifyWebPlaybackSDKReady = setup;
      if (!document.querySelector('script[data-spotify-sdk]')) {
        const script = document.createElement('script');
        script.src = 'https://sdk.scdn.co/spotify-player.js';
        script.async = true;
        script.dataset.spotifySdk = 'true';
        script.onerror = () => { if (!cancelled) setError('Could not load Spotify playback SDK.'); };
        document.body.appendChild(script);
      }
    }

    return () => {
      cancelled = true;
      if (window.onSpotifyWebPlaybackSDKReady === setup) {
        window.onSpotifyWebPlaybackSDKReady = undefined;
      }
      if (player) player.disconnect();
      playerRef.current = null;
    };
  }, []);

  useEffect(() => {
    setError('');
  }, [track?.uri]);

  async function startPlayback() {
    if (!track || !deviceId || !playerRef.current) return;
    setBusy(true);
    setError('');
    try {
      // Activation must begin in the user's click handler (autoplay restrictions).
      await playerRef.current.activateElement();
      await spotifyRequest('/me/player?device_id=' + encodeURIComponent(deviceId), {
        method: 'PUT',
        body: { device_ids: [deviceId], play: false }
      });
      await spotifyRequest('/me/player/play?device_id=' + encodeURIComponent(deviceId), {
        method: 'PUT',
        body: { uris: [track.uri] }
      });
      setPlaying(true);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function toggle() {
    setError('');
    try {
      await playerRef.current?.togglePlay();
    } catch (err) {
      setError(err.message);
    }
  }

  function changeVolume(value) {
    const number = Number(value);
    setVolume(number);
    playerRef.current?.setVolume(number / 100).catch((err) => setError(err.message));
  }

  return (
    <footer className="player-shell" aria-label="Spotify browser player">
      <div className="now-playing">
        {track?.album?.images?.[0]?.url
          ? <img src={track.album.images[0].url} alt="" />
          : <div className="album-placeholder" aria-hidden="true">♫</div>}
        <div>
          <div className="mini-label">NOW PLAYING</div>
          <strong>{track?.name || 'Pick a song'}</strong>
          <small>{track?.artists?.map((artist) => artist.name).join(', ') || 'Search to get started'}</small>
        </div>
      </div>
      <div className="player-center">
        <div className="play-controls">
          <button type="button" className="play-button" onClick={playing ? toggle : startPlayback}
            disabled={!track || !deviceId || busy} aria-label={playing ? 'Pause' : 'Play in browser'}>
            {playing ? 'Ⅱ' : '▶'}
          </button>
          <span className="player-status">{!deviceId ? 'Connecting to Spotify…' : playing ? 'Playing in this browser' : track ? 'Ready to play' : 'Select a track'}</span>
        </div>
        {error && <small className="error-text" role="alert">{error}</small>}
      </div>
      <label className="volume-control">
        Volume
        <input aria-label="Volume" type="range" min="0" max="100" value={volume}
          onChange={(event) => changeVolume(event.target.value)} />
      </label>
    </footer>
  );
}

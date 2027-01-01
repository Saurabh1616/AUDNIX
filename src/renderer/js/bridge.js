'use strict';

/**
 * Tauri v2 IPC bridge exposing window.audnix cleanly to the vanilla JS UI.
 * Falls back gracefully when opened in a normal browser for previews/screenshots.
 */
(function () {
  const tauri = window.__TAURI__;
  if (!tauri?.core?.invoke) {
    // Plain browser preview mode (no Tauri runtime)
    return;
  }

  const invoke = tauri.core.invoke;
  const listen = tauri.event.listen;

  window.audnix = {
    isTauri: true,
    isDemo: false,
    getState: () => invoke('state_get'),
    updateSettings: (patch) => invoke('settings_update', { patch }),
    saveLibrary: (lib) => invoke('library_save', { lib }),
    saveHistory: (hist) => invoke('history_save', { hist }),
    saveSession: (sess) => invoke('session_save', { sess }),

    setExpanded: (expanded) => invoke('window_set_expanded', { expanded: Boolean(expanded) }),
    setEdge: (edge, offset) => invoke('window_set_edge', { edge, offset: offset ?? null }),
    dragNotchStart: () => invoke('window_drag_start'),
    dragNotchMove: (screenX, screenY) => invoke('window_drag_move', { screenX, screenY }),
    dragNotchEnd: () => invoke('window_drag_end'),

    search: (query) => invoke('yt_search', { query }),
    suggestions: (query) => invoke('yt_suggestions', { query }),
    explore: (category) => invoke('yt_explore', { category: category || 'trending' }),
    resolveStream: (videoId) => invoke('yt_stream', { videoId }),
    getRelated: (videoId) => invoke('yt_related', { videoId }),
    getLyrics: (title, artist, durationSec) =>
      invoke('yt_lyrics', { title, artist: artist || '', durationSec: Math.round(durationSec || 0) }),

    mediaCommand: (cmd) => invoke('media_command', { cmd }),
    mediaSetVolume: (volume, muted) => invoke('media_set_volume', { volume: volume ?? null, muted: muted ?? null }),
    mediaPoll: () => invoke('media_poll'),

    spotifyStatus: () => invoke('spotify_status'),
    spotifyQueue: () => invoke('spotify_queue'),
    spotifySearch: (query) => invoke('spotify_search', { query }),
    spotifyPlayUri: (uri) => invoke('spotify_play_uri', { uri }),
    spotifyToggleLike: (like) => invoke('spotify_toggle_like', { like: Boolean(like) }),
    spotifyDisconnect: () => invoke('spotify_disconnect'),
    spotifyConnectStart: (codeChallenge, verifier) =>
      invoke('spotify_connect_start', { codeChallenge, verifier }),

    openExternal: (url) => invoke('sys_open_external', { url }),
    checkUpdate: () => invoke('sys_check_update'),
    installUpdate: (downloadUrl, assetName) =>
      invoke('sys_install_update', { downloadUrl, assetName }),
    quit: () => invoke('sys_quit'),

    on: (channel, cb) => {
      const allowed = ['notch:toggle', 'media:key', 'media:sync', 'window:edgeChanged', 'spotify:connected'];
      if (!allowed.includes(channel)) return () => {};
      let unlisten = null;
      listen(channel, (ev) => cb(ev.payload)).then((fn) => { unlisten = fn; });
      return () => { if (typeof unlisten === 'function') unlisten(); };
    },
  };
})();

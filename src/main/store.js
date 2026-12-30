'use strict';

const fs = require('fs');
const path = require('path');
const { app } = require('electron');

const DEFAULT_SETTINGS = {
  edge: 'right',          // 'left' | 'top' | 'right'
  edgeOffset: 0.42,       // 0.08..0.92 along the chosen edge
  displayId: null,        // null = primary display
  themeMode: 'cover',     // 'cover' | 'custom'
  customAccent: '#ff8a4c',
  glassOpacity: 0.72,
  bigCover: false,
  showLyricsOnNotch: true,
  normalizeVolume: true,
  crossfadeSec: 2,
  volume: 0.78,
  muted: false,
  shuffle: false,
  repeat: 'off',          // 'off' | 'all' | 'one'
  pinOpen: false,
  autoHideDelayMs: 420,
  hotkeyToggle: 'CommandOrControl+Shift+A',
  audioOutputId: 'default',
  launchAtLogin: false,
};

const DEFAULT_LIBRARY = {
  liked: [],       // Array<Track>
  artists: [],     // Array<Artist>
  playlists: [],   // Array<{id, name, createdAt, tracks: Array<Track>}>
};

const DEFAULT_HISTORY = []; // Array<Track & {playedAt}>

const DEFAULT_SESSION = {
  currentTrack: null,
  positionSec: 0,
  queue: [],       // User-added tracks
  autoQueue: [],   // Context / similar tracks
  contextLabel: 'Up next',
};

class Store {
  constructor() {
    this.dir = path.join(app.getPath('userData'), 'data');
    this.files = {
      settings: path.join(this.dir, 'settings.json'),
      library: path.join(this.dir, 'library.json'),
      history: path.join(this.dir, 'history.json'),
      session: path.join(this.dir, 'session.json'),
    };
    this._ensureDir();
    this.settings = this._load('settings', DEFAULT_SETTINGS, true);
    this.library = this._load('library', DEFAULT_LIBRARY, false);
    this.history = this._load('history', DEFAULT_HISTORY, false);
    this.session = this._load('session', DEFAULT_SESSION, false);
    this._backupLibrary();
  }

  _ensureDir() {
    if (!fs.existsSync(this.dir)) {
      fs.mkdirSync(this.dir, { recursive: true });
    }
  }

  _load(key, fallback, mergeObj) {
    const file = this.files[key];
    const bak = file + '.bak';
    for (const candidate of [file, bak]) {
      try {
        if (!fs.existsSync(candidate)) continue;
        const raw = fs.readFileSync(candidate, 'utf8');
        const parsed = JSON.parse(raw);
        if (mergeObj && parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          return { ...fallback, ...parsed };
        }
        if (parsed !== null && parsed !== undefined) {
          return parsed;
        }
      } catch {
        // try backup
      }
    }
    return JSON.parse(JSON.stringify(fallback));
  }

  _save(key, value) {
    this._ensureDir();
    const file = this.files[key];
    const tmp = file + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(value, null, 2), 'utf8');
    fs.renameSync(tmp, file);
  }

  _backupLibrary() {
    try {
      if (fs.existsSync(this.files.library)) {
        fs.copyFileSync(this.files.library, this.files.library + '.bak');
      }
    } catch {
      // non-fatal
    }
  }

  getAll() {
    return {
      settings: this.settings,
      library: this.library,
      history: this.history,
      session: this.session,
      dataDir: this.dir,
    };
  }

  updateSettings(patch) {
    this.settings = { ...this.settings, ...patch };
    this._save('settings', this.settings);
    return this.settings;
  }

  saveLibrary(next) {
    this.library = {
      liked: Array.isArray(next.liked) ? next.liked : [],
      artists: Array.isArray(next.artists) ? next.artists : [],
      playlists: Array.isArray(next.playlists) ? next.playlists : [],
    };
    this._save('library', this.library);
    return this.library;
  }

  saveHistory(next) {
    this.history = Array.isArray(next) ? next.slice(0, 100) : [];
    this._save('history', this.history);
    return this.history;
  }

  saveSession(next) {
    this.session = { ...DEFAULT_SESSION, ...next };
    this._save('session', this.session);
    return this.session;
  }

  exportLibraryToFile(targetPath) {
    const payload = {
      app: 'AUDNIX',
      version: app.getVersion(),
      exportedAt: new Date().toISOString(),
      library: this.library,
    };
    fs.writeFileSync(targetPath, JSON.stringify(payload, null, 2), 'utf8');
    return true;
  }

  importLibraryFromFile(sourcePath) {
    const raw = fs.readFileSync(sourcePath, 'utf8');
    const parsed = JSON.parse(raw);
    const incoming = parsed.library || parsed;

    const likedMap = new Map(this.library.liked.map((t) => [t.id, t]));
    for (const t of incoming.liked || []) {
      if (t && t.id && !likedMap.has(t.id)) likedMap.set(t.id, t);
    }

    const artistMap = new Map(this.library.artists.map((a) => [a.id || a.name, a]));
    for (const a of incoming.artists || []) {
      const k = a && (a.id || a.name);
      if (k && !artistMap.has(k)) artistMap.set(k, a);
    }

    const plMap = new Map(this.library.playlists.map((p) => [p.name.toLowerCase(), p]));
    for (const p of incoming.playlists || []) {
      if (!p || !p.name) continue;
      const key = p.name.toLowerCase();
      if (!plMap.has(key)) {
        plMap.set(key, p);
      } else {
        const existing = plMap.get(key);
        const ids = new Set((existing.tracks || []).map((t) => t.id));
        for (const t of p.tracks || []) {
          if (t && t.id && !ids.has(t.id)) {
            existing.tracks.push(t);
            ids.add(t.id);
          }
        }
      }
    }

    this.library = {
      liked: Array.from(likedMap.values()),
      artists: Array.from(artistMap.values()),
      playlists: Array.from(plMap.values()),
    };
    this._save('library', this.library);
    return this.library;
  }
}

module.exports = { Store, DEFAULT_SETTINGS };

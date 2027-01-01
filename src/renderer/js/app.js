'use strict';

(function () {
  const api = window.audnix || null;
  const color = window.AudnixColor;
  const demo = window.AudnixDemo;
  const audio = new window.AudnixAudio();

  const PLAY_SVG = `<path d="M7.5 4.8v14.4a1 1 0 0 0 1.5.86l12-7.2a1 1 0 0 0 0-1.72l-12-7.2a1 1 0 0 0-1.5.86Z"/>`;
  const PAUSE_SVG = `<rect x="6.5" y="4.5" width="4" height="15" rx="1.2"/><rect x="13.5" y="4.5" width="4" height="15" rx="1.2"/>`;

  const state = {
    mode: 'collapsed', // 'collapsed' | 'expanded'
    view: 'now',       // 'now' | 'lyrics' | 'search' | 'queue' | 'library' | 'collection'
    prevView: 'now',
    settings: {
      edge: 'right',
      edgeOffset: 0.42,
      themeMode: 'cover',
      customAccent: '#e88a4f',
      glassOpacity: 0.88,
      bigCover: false,
      showLyricsOnNotch: true,
      normalizeVolume: true,
      crossfadeSec: 2,
      volume: 0.78,
      muted: false,
      shuffle: false,
      repeat: 'off',
      pinOpen: false,
      hotkeyToggle: 'CommandOrControl+Shift+A',
      audioOutputId: 'default',
      launchAtLogin: false,
      syncSpotify: true,
    },
    library: { liked: [], artists: [], playlists: [] },
    history: [],
    currentTrack: null,
    queue: [],
    autoQueue: [],
    playing: false,
    simTime: 0,
    simTimer: null,
    isLiveStream: false,
    syncActive: false,
    syncSource: '',
    syncTrackKey: '',
    syncLastPos: 0,
    syncLastDur: 0,
    syncLastStamp: 0,
    spotifyConnected: false,
    spotifyTrackLiked: false,
    spotifyQueueTracks: [],
    syncTickId: null,
    onlineCategory: 'trending',
    onlineTracks: [],
    lyrics: { synced: false, lines: [] },
    activeLyricIdx: -1,
    searchResults: { artist: null, tracks: [] },
    collection: { title: '', tracks: [], kind: 'liked', playlistId: null },
    sleepTimerId: null,
    sleepMinutes: 0,
    hideTimer: null,
    dragIndex: null,
  };

  const $ = (id) => document.getElementById(id);
  const els = {
    body: document.body,
    notch: $('notch'),
    notchCover: $('notchCover'),
    notchLyric: $('notchLyric'),
    notchBars: $('notchBars'),
    player: $('player'),
    bigCoverImg: $('bigCoverImg'),
    coverBtn: $('coverBtn'),
    coverImg: $('coverImg'),
    searchInput: $('searchInput'),
    searchClear: $('searchClear'),
    suggestionsBox: $('suggestionsBox'),
    trackTitle: $('trackTitle'),
    trackArtist: $('trackArtist'),
    syncBadge: $('syncBadge'),
    syncSourceLbl: $('syncSourceLbl'),
    lyricTrackTitle: $('lyricTrackTitle'),
    lyricTrackArtist: $('lyricTrackArtist'),
    miniBar: $('miniBar'),
    miniCover: $('miniCover'),
    miniTitle: $('miniTitle'),
    miniArtist: $('miniArtist'),
    timeCur: $('timeCur'),
    timeDur: $('timeDur'),
    timeCurL: $('timeCurL'),
    timeDurL: $('timeDurL'),
    seekSlider: $('seekSlider'),
    seekSliderL: $('seekSliderL'),
    volSlider: $('volSlider'),
    volSliderL: $('volSliderL'),
    playIcon: $('playIcon'),
    playIconL: $('playIconL'),
    miniPlayIcon: $('miniPlayIcon'),
    lyricsScroller: $('lyricsScroller'),
    searchResults: $('searchResults'),
    queueList: $('queueList'),
    libraryBody: $('libraryBody'),
    colTitle: $('colTitle'),
    colList: $('colList'),
    menuPopover: $('menuPopover'),
    playlistModal: $('playlistModal'),
    plPickerList: $('plPickerList'),
    newPlInput: $('newPlInput'),
    toast: $('toast'),
  };

  function fmtTime(sec) {
    const s = Math.max(0, Math.floor(sec || 0));
    const m = Math.floor(s / 60);
    const r = String(s % 60).padStart(2, '0');
    return `${m}:${r}`;
  }

  let toastTimeout = null;
  function showToast(msg) {
    els.toast.textContent = msg;
    els.toast.hidden = false;
    clearTimeout(toastTimeout);
    toastTimeout = setTimeout(() => { els.toast.hidden = true; }, 2200);
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function setView(v) {
    if (v !== state.view && v !== 'search' && v !== 'collection') {
      state.prevView = state.view;
    }
    state.view = v;
    els.body.dataset.view = v;
    const showMini = ['search', 'queue', 'library', 'collection'].includes(v);
    els.miniBar.hidden = !showMini;
    els.suggestionsBox.hidden = true;

    if (v === 'queue') {
      renderQueue();
      if (state.syncActive && state.spotifyConnected && api?.spotifyQueue) {
        api.spotifyQueue().then((q) => {
          if (Array.isArray(q)) {
            state.spotifyQueueTracks = q;
            if (state.view === 'queue') renderQueue();
          }
        }).catch(() => {});
      }
    }
    if (v === 'library') renderLibrary();
    if (v === 'collection') renderCollection();
    if (v === 'lyrics') renderLyrics();
  }

  function setMode(mode) {
    state.mode = mode;
    els.body.dataset.mode = mode;
    if (mode === 'collapsed') {
      els.menuPopover.hidden = true;
      els.playlistModal.hidden = true;
      els.suggestionsBox.hidden = true;
    }
    api?.setExpanded(mode === 'expanded');
  }

  function setEdge(edge) {
    state.settings.edge = edge;
    els.body.dataset.edge = edge;
    syncOptionsUI();
  }

  async function applyTrackTheme(track) {
    if (state.settings.themeMode === 'custom') {
      color.applyTheme(color.hexToRgb(state.settings.customAccent), state.settings.glassOpacity);
      return;
    }
    if (track?.accent) {
      color.applyTheme(color.hexToRgb(track.accent), state.settings.glassOpacity);
      return;
    }
    const rgb = await color.extractFromImage(track?.cover, '#d9823b');
    color.applyTheme(rgb, state.settings.glassOpacity);
  }

  function isLiked(track) {
    if (state.syncActive && state.spotifyConnected) return state.spotifyTrackLiked;
    return Boolean(track && state.library.liked.some((t) => t.id === track.id));
  }

  function syncLikeButtons() {
    const liked = isLiked(state.currentTrack);
    ['btnLikeMain', 'btnLikeBig', 'btnLikeLyrics'].forEach((id) => {
      const btn = $(id);
      if (btn) btn.classList.toggle('liked', liked);
    });
  }

  function syncPlayButtons() {
    const svg = state.playing ? PAUSE_SVG : PLAY_SVG;
    els.playIcon.innerHTML = svg;
    els.playIconL.innerHTML = svg;
    els.miniPlayIcon.innerHTML = svg;
    els.notchBars.classList.toggle('animating', state.playing && !state.isLiveStream);
  }

  function syncTransportFlags() {
    ['btnShuffle', 'btnShuffleBig', 'btnShuffleL'].forEach((id) => {
      $(id)?.classList.toggle('active-accent', state.settings.shuffle);
    });
    ['btnRepeat', 'btnRepeatBig', 'btnRepeatL'].forEach((id) => {
      $(id)?.classList.toggle('active-accent', state.settings.repeat !== 'off');
      if ($(id)) $(id).title = `Repeat: ${state.settings.repeat}`;
    });
  }

  function syncVolumeSliders() {
    const v = state.settings.muted ? 0 : state.settings.volume;
    const pct = `${Math.round(v * 100)}%`;
    els.volSlider.value = String(v);
    els.volSlider.style.setProperty('--pct', pct);
    els.volSliderL.value = String(v);
    els.volSliderL.style.setProperty('--pct', pct);
  }

  function updateTrackUI(track) {
    if (!track) return;
    const cover = track.cover || demo.COVERS.amber;
    els.coverImg.src = cover;
    els.bigCoverImg.src = cover;
    els.notchCover.src = cover;
    els.miniCover.src = cover;

    els.trackTitle.textContent = track.title;
    els.trackArtist.textContent = track.artist;
    els.lyricTrackTitle.textContent = track.title;
    els.lyricTrackArtist.textContent = track.artist;
    els.miniTitle.textContent = track.title;
    els.miniArtist.textContent = track.artist;

    const dur = track.durationSec || 0;
    els.timeDur.textContent = dur ? fmtTime(dur) : track.duration || '0:00';
    els.timeDurL.textContent = dur ? fmtTime(dur) : track.duration || '0:00';
    syncLikeButtons();
    applyTrackTheme(track);
  }

  function updateProgress(cur, dur) {
    const safeDur = dur > 0 ? dur : (state.currentTrack?.durationSec || 1);
    const pct = Math.max(0, Math.min(100, (cur / safeDur) * 100));
    els.timeCur.textContent = fmtTime(cur);
    els.timeCurL.textContent = fmtTime(cur);
    els.timeDur.textContent = fmtTime(safeDur);
    els.timeDurL.textContent = fmtTime(safeDur);
    els.seekSlider.value = String(pct);
    els.seekSlider.style.setProperty('--pct', `${pct}%`);
    els.seekSliderL.value = String(pct);
    els.seekSliderL.style.setProperty('--pct', `${pct}%`);

    updateActiveLyric(cur);
  }

  function startSimClock() {
    stopSimClock();
    state.simTimer = setInterval(() => {
      if (!state.playing || state.isLiveStream) return;
      state.simTime += 0.5;
      const dur = state.currentTrack?.durationSec || 200;
      if (state.simTime >= dur) {
        handleTrackEnd();
      } else {
        updateProgress(state.simTime, dur);
      }
    }, 500);
  }

  function stopSimClock() {
    if (state.simTimer) {
      clearInterval(state.simTimer);
      state.simTimer = null;
    }
  }

  function recordHistory(track) {
    if (!track?.id) return;
    state.history = [{ ...track, playedAt: Date.now() }, ...state.history.filter((t) => t.id !== track.id)].slice(0, 60);
    api?.saveHistory(state.history);
  }

  function saveSession() {
    api?.saveSession({
      currentTrack: state.currentTrack,
      positionSec: state.isLiveStream ? audio.el.currentTime : state.simTime,
      queue: state.queue,
      autoQueue: state.autoQueue,
    });
  }

  async function loadLyrics(track) {
    if (Array.isArray(track.lyrics) && track.lyrics.length) {
      state.lyrics = { synced: true, lines: track.lyrics };
      state.activeLyricIdx = -1;
      renderLyrics();
      return;
    }
    state.lyrics = { synced: false, lines: [] };
    renderLyrics('Finding lyrics…');
    if (api && track.source === 'ytmusic') {
      const res = await api.getLyrics(track.title, track.artist, track.durationSec);
      state.lyrics = res || { synced: false, lines: [] };
    }
    state.activeLyricIdx = -1;
    renderLyrics();
  }

  function renderLyrics(loadingMsg) {
    if (loadingMsg) {
      els.lyricsScroller.innerHTML = `<div class="lyrics-empty">${escapeHtml(loadingMsg)}</div>`;
      return;
    }
    if (!state.lyrics.lines.length) {
      els.lyricsScroller.innerHTML = `<div class="lyrics-empty">No synced lyrics found for this track.</div>`;
      els.notchLyric.hidden = true;
      return;
    }
    els.lyricsScroller.innerHTML = state.lyrics.lines
      .map((line, i) => `<div class="lyric-line" data-idx="${i}" data-time="${line.time}">${escapeHtml(line.text)}</div>`)
      .join('');
    els.lyricsScroller.querySelectorAll('.lyric-line').forEach((node) => {
      node.addEventListener('click', () => {
        const t = Number(node.dataset.time);
        if (t >= 0) seekTo(t);
      });
    });
    updateActiveLyric(state.isLiveStream ? audio.el.currentTime : state.simTime, true);
  }

  function updateActiveLyric(curSec, force = false) {
    if (!state.lyrics.synced || !state.lyrics.lines.length) return;
    let idx = -1;
    for (let i = 0; i < state.lyrics.lines.length; i++) {
      if (state.lyrics.lines[i].time <= curSec + 0.3) idx = i;
      else break;
    }
    if (idx === state.activeLyricIdx && !force) return;
    state.activeLyricIdx = idx;

    const nodes = els.lyricsScroller.querySelectorAll('.lyric-line');
    nodes.forEach((n, i) => {
      n.classList.toggle('active', i === idx);
      n.classList.toggle('past', i < idx);
    });
    if (idx >= 0 && nodes[idx]) {
      nodes[idx].scrollIntoView({ block: 'center', behavior: 'smooth' });
      if (state.settings.showLyricsOnNotch && state.settings.edge === 'top') {
        els.notchLyric.textContent = state.lyrics.lines[idx].text;
        els.notchLyric.hidden = false;
      }
    }
  }

  async function playTrack(track, autoPlay = true) {
    if (!track) return;
    // If this track came from Spotify search/queue, play it directly on Spotify!
    if (track.source === 'spotify' && api?.spotifyPlayUri && state.spotifyConnected) {
      try {
        await api.spotifyPlayUri(track.id);
        showToast(`Playing on Spotify: ${track.title}`);
        return;
      } catch {
        showToast('Open Spotify on a device to play');
      }
    }
    // User chose an in-app track -> temporarily pause external Spotify mirroring
    state.syncActive = false;
    state.syncTrackKey = '';
    if (els.syncBadge) els.syncBadge.hidden = true;

    state.currentTrack = track;
    state.simTime = 0;
    state.isLiveStream = false;
    audio.pause();
    updateTrackUI(track);
    updateProgress(0, track.durationSec || 200);
    recordHistory(track);
    loadLyrics(track);

    if (autoPlay && api && track.source === 'ytmusic' && !api.isDemo) {
      try {
        showToast(`Loading ${track.title}…`);
        const stream = await api.resolveStream(track.id);
        state.isLiveStream = true;
        await audio.playUrl(stream.localUrl, 0, stream.loudnessDb);
        state.playing = true;
        syncPlayButtons();
        api.getRelated(track.id).then((rel) => {
          if (rel?.length) {
            state.autoQueue = rel;
            if (state.view === 'queue') renderQueue();
          }
        });
        saveSession();
        return;
      } catch (err) {
        showToast(`Stream error: ${String(err?.message || err).slice(0, 40)}`);
      }
    }

    state.playing = autoPlay;
    syncPlayButtons();
    if (autoPlay) startSimClock();
    saveSession();
  }

  async function togglePlay() {
    if (state.syncActive && api?.mediaCommand) {
      await api.mediaCommand('playpause');
      return;
    }
    if (!state.currentTrack) return;
    if (state.isLiveStream) {
      state.playing = await audio.togglePlay();
    } else {
      state.playing = !state.playing;
      if (state.playing) startSimClock();
      else stopSimClock();
    }
    syncPlayButtons();
    saveSession();
  }

  function seekTo(sec) {
    const dur = state.syncActive
      ? (state.syncLastDur || 1)
      : state.isLiveStream
        ? (audio.el.duration || state.currentTrack?.durationSec || 1)
        : (state.currentTrack?.durationSec || 200);
    const clamped = Math.max(0, Math.min(dur, sec));
    if (state.syncActive && api?.mediaCommand) {
      api.mediaCommand(`seek:${clamped.toFixed(1)}`);
      state.syncLastPos = clamped;
      updateProgress(clamped, dur);
      return;
    }
    if (state.isLiveStream) audio.seek(clamped);
    else state.simTime = clamped;
    updateProgress(clamped, dur);
  }

  function handleExternalMedia(media) {
    if (!state.settings.syncSpotify) {
      if (state.syncActive) {
        state.syncActive = false;
        if (els.syncBadge) els.syncBadge.hidden = true;
      }
      return;
    }
    if (!media || !media.active || !media.title) {
      if (state.syncActive && !state.isLiveStream) {
        state.syncActive = false;
        if (els.syncBadge) els.syncBadge.hidden = true;
      }
      return;
    }
    // Don't hijack audio if user is actively streaming a song inside AUDNIX
    if (state.isLiveStream && !audio.el.paused && !state.syncActive) {
      return;
    }
    if (!media.playing && state.isLiveStream) return;

    const key = `${media.sourceApp}:${media.title}:${media.artist}`;
    const isNew = key !== state.syncTrackKey;
    state.syncActive = true;
    state.syncSource = media.sourceApp || 'Spotify';
    state.syncTrackKey = key;
    state.syncLastPos = Number(media.positionSec || 0);
    state.syncLastDur = Number(media.durationSec || 0);
    state.syncLastStamp = performance.now();
    state.playing = Boolean(media.playing);
    state.isLiveStream = false;
    stopSimClock();
    audio.pause();

    // Sync real Spotify per-app volume into slider (when user isn't dragging it)
    if (typeof media.volume === 'number' && Number.isFinite(media.volume)) {
      if (document.activeElement !== els.volSlider && document.activeElement !== els.volSliderL) {
        state.settings.volume = Math.max(0, Math.min(1, media.volume));
        state.settings.muted = Boolean(media.muted);
        syncVolumeSliders();
      }
    }

    // Start crisp 150ms local lyrics clock for zero lag on Top notch & Lyrics view!
    if (!state.syncTickId) {
      state.syncTickId = setInterval(() => {
        if (!state.syncActive || !state.playing) return;
        const elapsed = (performance.now() - state.syncLastStamp) / 1000;
        const est = Math.min(state.syncLastDur || 9999, state.syncLastPos + elapsed);
        updateProgress(est, state.syncLastDur || 1);
      }, 150);
    }

    if (els.syncBadge) {
      els.syncBadge.hidden = false;
      els.syncSourceLbl.textContent = state.syncSource;
    }

    if (isNew) {
      const syncedTrack = {
        id: `sync-${key}`,
        title: media.title,
        artist: media.artist || state.syncSource,
        duration: fmtTime(state.syncLastDur),
        durationSec: state.syncLastDur,
        cover: media.cover || state.currentTrack?.cover || demo.COVERS.amber,
        source: 'sync',
      };
      state.currentTrack = syncedTrack;
      updateTrackUI(syncedTrack);
      // Fetch live synced LRCLIB lyrics automatically for the Spotify song!
      state.lyrics = { synced: false, lines: [] };
      renderLyrics('Syncing lyrics…');
      api?.getLyrics(syncedTrack.title, syncedTrack.artist, syncedTrack.durationSec).then((res) => {
        if (state.syncTrackKey === key) {
          state.lyrics = res || { synced: false, lines: [] };
          state.activeLyricIdx = -1;
          renderLyrics();
        }
      });
      // Check real Spotify Like status & Queue if connected
      if (api?.spotifyStatus && media.sourceApp === 'Spotify') {
        api.spotifyStatus().then((st) => {
          state.spotifyConnected = Boolean(st?.connected);
          state.spotifyTrackLiked = Boolean(st?.liked);
          syncLikeButtons();
        }).catch(() => {});
        api.spotifyQueue?.().then((q) => {
          if (Array.isArray(q)) {
            state.spotifyQueueTracks = q;
            if (state.view === 'queue') renderQueue();
          }
        }).catch(() => {});
      }
    } else if (media.cover && state.currentTrack && !state.currentTrack.cover) {
      state.currentTrack.cover = media.cover;
      updateTrackUI(state.currentTrack);
    }

    syncPlayButtons();
    updateProgress(state.syncLastPos, state.syncLastDur || 1);
  }

  function handleTrackEnd() {
    if (state.settings.repeat === 'one') {
      seekTo(0);
      if (state.isLiveStream) audio.el.play().catch(() => {});
      return;
    }
    nextTrack();
  }

  function nextTrack() {
    if (state.syncActive && api?.mediaCommand) {
      api.mediaCommand('next');
      return;
    }
    if (state.queue.length > 0) {
      const next = state.queue.shift();
      playTrack(next, true);
      if (state.view === 'queue') renderQueue();
      return;
    }
    if (state.settings.shuffle && state.autoQueue.length > 1) {
      const idx = Math.floor(Math.random() * state.autoQueue.length);
      const next = state.autoQueue.splice(idx, 1)[0];
      playTrack(next, true);
      return;
    }
    if (state.autoQueue.length > 0) {
      const next = state.autoQueue.shift();
      playTrack(next, true);
      if (state.view === 'queue') renderQueue();
      return;
    }
    const pool = demo.DEMO_TRACKS;
    const i = pool.findIndex((t) => t.id === state.currentTrack?.id);
    playTrack(pool[(i + 1) % pool.length], true);
  }

  function prevTrack() {
    if (state.syncActive && api?.mediaCommand) {
      api.mediaCommand('prev');
      return;
    }
    const cur = state.isLiveStream ? audio.el.currentTime : state.simTime;
    if (cur > 3) {
      seekTo(0);
      return;
    }
    if (state.history.length > 1) {
      playTrack(state.history[1], true);
      return;
    }
    const pool = demo.DEMO_TRACKS;
    const i = pool.findIndex((t) => t.id === state.currentTrack?.id);
    playTrack(pool[(i - 1 + pool.length) % pool.length], true);
  }

  async function toggleLike() {
    const t = state.currentTrack;
    if (!t) return;
    // If synced with Spotify and connected via Spotify API -> like/unlike directly on Spotify!
    if (state.syncActive && state.spotifyConnected && api?.spotifyToggleLike) {
      const nextLike = !state.spotifyTrackLiked;
      try {
        await api.spotifyToggleLike(nextLike);
        state.spotifyTrackLiked = nextLike;
        syncLikeButtons();
        showToast(nextLike ? 'Liked on Spotify ♥' : 'Removed from Spotify Likes');
        return;
      } catch (err) {
        showToast(`Spotify like failed: ${String(err).slice(0, 32)}`);
      }
    }
    if (isLiked(t)) {
      state.library.liked = state.library.liked.filter((x) => x.id !== t.id);
      showToast('Removed from Liked songs');
    } else {
      state.library.liked.unshift({ ...t });
      showToast(state.syncActive ? 'Saved locally (connect Spotify in ···)' : 'Saved to Liked songs');
    }
    api?.saveLibrary(state.library);
    syncLikeButtons();
    if (state.view === 'library') renderLibrary();
  }

  function renderTrackRow(t, opts = {}) {
    const isPlaying = state.currentTrack?.id === t.id;
    return `<div class="track-row ${isPlaying ? 'playing' : ''}" data-id="${escapeHtml(t.id)}" ${opts.draggable ? 'draggable="true"' : ''} data-idx="${opts.idx ?? ''}">
      <img class="row-cover" src="${escapeHtml(t.cover || demo.COVERS.amber)}" alt="" loading="lazy">
      <div class="row-meta">
        <div class="row-title">${escapeHtml(t.title)}</div>
        <div class="row-artist">${escapeHtml(t.artist)}</div>
      </div>
      ${opts.removable ? `<button class="row-rm" type="button" data-rm="${opts.idx}" aria-label="Remove">×</button>` : `<span class="row-dur">${escapeHtml(t.duration || '0:00')}</span>`}
    </div>`;
  }

  function bindTrackRows(container, tracks, opts = {}) {
    container.querySelectorAll('.track-row').forEach((row) => {
      const idx = Number(row.dataset.idx);
      const track = tracks[idx] || tracks.find((t) => t.id === row.dataset.id);
      row.addEventListener('click', (e) => {
        if (e.target.closest('.row-rm')) return;
        playTrack(track, true);
        if (!opts.stay) setView('now');
      });
      if (opts.removable) {
        row.querySelector('.row-rm')?.addEventListener('click', (e) => {
          e.stopPropagation();
          opts.onRemove(idx);
        });
      }
      if (opts.draggable) {
        row.addEventListener('dragstart', () => {
          state.dragIndex = idx;
          row.classList.add('dragging');
        });
        row.addEventListener('dragend', () => row.classList.remove('dragging'));
        row.addEventListener('dragover', (e) => e.preventDefault());
        row.addEventListener('drop', (e) => {
          e.preventDefault();
          if (state.dragIndex === null || state.dragIndex === idx) return;
          const [moved] = state.queue.splice(state.dragIndex, 1);
          state.queue.splice(idx, 0, moved);
          state.dragIndex = null;
          saveSession();
          renderQueue();
        });
      }
    });
  }

  function renderSearchResults() {
    const { artist, tracks } = state.searchResults;
    let html = '';
    if (artist) {
      html += `<button class="artist-row" type="button" data-artist="${escapeHtml(artist.name)}">
        <img class="artist-avatar" src="${escapeHtml(artist.avatar || demo.COVERS.slate)}" alt="">
        <div class="artist-info">
          <div class="artist-name">${escapeHtml(artist.name)}</div>
          <div class="artist-sub">${escapeHtml(artist.subtitle || 'Artist')}</div>
        </div>
        <svg class="chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="m9 6 6 6-6 6"/></svg>
      </button>`;
    }
    if (tracks.length) {
      html += tracks.map((t, i) => renderTrackRow(t, { idx: i })).join('');
    } else {
      html += `<div class="empty-state">No songs matched your search.</div>`;
    }
    els.searchResults.innerHTML = html;
    bindTrackRows(els.searchResults, tracks, { stay: true });
    els.searchResults.querySelector('.artist-row')?.addEventListener('click', () => {
      if (artist && !state.library.artists.some((a) => a.name === artist.name)) {
        state.library.artists.unshift(artist);
        api?.saveLibrary(state.library);
        showToast(`Saved ${artist.name} to Library`);
      }
    });
  }

  async function runSearch(q) {
    const query = (q || '').trim();
    if (!query) return;
    els.suggestionsBox.hidden = true;
    setView('search');
    els.searchResults.innerHTML = `<div class="empty-state">Searching…</div>`;

    // When playing from Spotify & connected, search Spotify itself first!
    if (state.syncActive && state.spotifyConnected && api?.spotifySearch) {
      try {
        const sp = await api.spotifySearch(query);
        if (sp?.tracks?.length || sp?.artist) {
          state.searchResults = sp;
          renderSearchResults();
          return;
        }
      } catch {
        // fallback cleanly to YouTube Music library
      }
    }

    if (api && !api.isDemo) {
      try {
        const res = await api.search(query);
        if (res?.tracks?.length || res?.artist) {
          state.searchResults = res;
          renderSearchResults();
          return;
        }
      } catch {
        // fallback to local demo search
      }
    }

    const low = query.toLowerCase();
    const matchedTracks = demo.DEMO_TRACKS.filter(
      (t) => t.title.toLowerCase().includes(low) || t.artist.toLowerCase().includes(low)
    );
    const matchedArtist = demo.DEMO_ARTISTS.find((a) => a.name.toLowerCase().includes(low)) || demo.DEMO_ARTISTS[1];
    state.searchResults = {
      artist: matchedArtist,
      tracks: matchedTracks.length ? matchedTracks : demo.DEMO_TRACKS,
    };
    renderSearchResults();
  }

  function renderQueue() {
    let html = '';
    if (state.syncActive && state.spotifyConnected && state.spotifyQueueTracks.length) {
      html += `<div class="list-section-head"><span>Spotify Queue</span><span>${state.spotifyQueueTracks.length}</span></div>`;
      html += `<div id="spQueueWrap">${state.spotifyQueueTracks.map((t, i) => renderTrackRow(t, { idx: i })).join('')}</div>`;
      els.queueList.innerHTML = html;
      const spWrap = $('spQueueWrap');
      if (spWrap) bindTrackRows(spWrap, state.spotifyQueueTracks, { stay: true });
      return;
    }
    if (state.queue.length) {
      html += `<div class="list-section-head"><span>Up next</span><span>${state.queue.length}</span></div>`;
      html += `<div id="userQueueWrap">${state.queue.map((t, i) => renderTrackRow(t, { idx: i, draggable: true, removable: true })).join('')}</div>`;
    }
    const label = state.syncActive ? 'Related songs (connect Spotify in ··· for live queue)' : 'Similar songs';
    html += `<div class="list-section-head"><span>${label}</span></div>`;
    const sim = state.autoQueue.length ? state.autoQueue : demo.DEMO_TRACKS.filter((t) => t.id !== state.currentTrack?.id);
    html += `<div id="simQueueWrap">${sim.map((t, i) => renderTrackRow(t, { idx: i })).join('')}</div>`;
    els.queueList.innerHTML = html;

    const uWrap = $('userQueueWrap');
    if (uWrap) {
      bindTrackRows(uWrap, state.queue, {
        draggable: true,
        removable: true,
        stay: true,
        onRemove: (idx) => {
          state.queue.splice(idx, 1);
          saveSession();
          renderQueue();
        },
      });
    }
    const sWrap = $('simQueueWrap');
    if (sWrap) bindTrackRows(sWrap, sim, { stay: true });
  }

  function renderLibrary() {
    const likedCount = state.library.liked.length;
    const recentCount = state.history.length;
    const artists = state.library.artists.length ? state.library.artists : demo.DEMO_ARTISTS;

    let html = `
      <button class="lib-tile" type="button" id="openLiked">
        <div class="lib-icon pink">
          <svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 20.5s-7.5-4.7-9.3-9C1.2 7.8 3.6 4.5 7 4.5c2 0 3.6 1 5 2.7 1.4-1.7 3-2.7 5-2.7 3.4 0 5.8 3.3 4.3 7-1.8 4.3-9.3 9-9.3 9Z"/></svg>
        </div>
        <div class="row-meta">
          <div class="row-title">Liked songs</div>
          <div class="row-artist">${likedCount} song${likedCount === 1 ? '' : 's'}</div>
        </div>
      </button>
      <button class="lib-tile" type="button" id="openRecent">
        <div class="lib-icon slate">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></svg>
        </div>
        <div class="row-meta">
          <div class="row-title">Recently played</div>
          <div class="row-artist">${recentCount} song${recentCount === 1 ? '' : 's'}</div>
        </div>
      </button>
      <div class="list-section-head"><span>Artists</span></div>
      <div class="artists-strip">
        ${artists.slice(0, 4).map((a) => `
          <button class="artist-card" type="button" data-artist-q="${escapeHtml(a.name)}">
            <img src="${escapeHtml(a.avatar || demo.COVERS.slate)}" alt="">
            <span>${escapeHtml(a.name)}</span>
          </button>`).join('')}
      </div>
      <div class="list-section-head">
        <span>Playlists</span>
        <button id="btnNewPlInline" class="icon-btn" type="button" title="Create playlist" aria-label="Create playlist">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>
        </button>
      </div>
    `;

    if (state.library.playlists.length) {
      html += state.library.playlists
        .map((p) => `
          <button class="lib-tile" type="button" data-pl-id="${escapeHtml(p.id)}">
            <div class="lib-icon slate">
              ${p.tracks?.[0]?.cover ? `<img src="${escapeHtml(p.tracks[0].cover)}" alt="">` : `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M4 6h12M4 12h12M4 18h8"/></svg>`}
            </div>
            <div class="row-meta">
              <div class="row-title">${escapeHtml(p.name)}</div>
              <div class="row-artist">${p.tracks?.length || 0} songs</div>
            </div>
          </button>`).join('');
    } else {
      html += `<div class="empty-state" style="padding:10px;">Click + to create your first playlist.</div>`;
    }

    // Online Discover Library (no login required!)
    const moods = ['trending', 'pop', 'chill', 'lo-fi', 'hip-hop', 'bollywood'];
    html += `
      <div class="list-section-head"><span>Online Library</span><span style="font-size:10.5px;color:var(--dim);font-weight:500;">No login</span></div>
      <div class="mood-chips">
        ${moods.map((m) => `<button type="button" class="mood-chip ${state.onlineCategory === m ? 'active' : ''}" data-mood="${m}">${m[0].toUpperCase() + m.slice(1)}</button>`).join('')}
      </div>
      <div id="onlineTracksWrap">${
        state.onlineTracks.length
          ? state.onlineTracks.slice(0, 12).map((t, i) => renderTrackRow(t, { idx: i })).join('')
          : `<div class="empty-state" style="padding:14px;">Loading online tracks…</div>`
      }</div>
    `;

    els.libraryBody.innerHTML = html;

    els.libraryBody.querySelectorAll('[data-mood]').forEach((chip) => {
      chip.addEventListener('click', () => {
        state.onlineCategory = chip.dataset.mood;
        loadOnlineLibrary(state.onlineCategory);
      });
    });
    const oWrap = $('onlineTracksWrap');
    if (oWrap && state.onlineTracks.length) {
      bindTrackRows(oWrap, state.onlineTracks.slice(0, 12), { stay: false });
    }
    if (!state.onlineTracks.length && api?.explore) {
      loadOnlineLibrary(state.onlineCategory);
    }

    $('openLiked')?.addEventListener('click', () => {
      state.collection = { title: 'Liked songs', tracks: state.library.liked, kind: 'liked' };
      setView('collection');
    });
    $('openRecent')?.addEventListener('click', () => {
      state.collection = { title: 'Recently played', tracks: state.history, kind: 'recent' };
      setView('collection');
    });
    $('btnNewPlInline')?.addEventListener('click', openPlaylistModal);

    els.libraryBody.querySelectorAll('[data-artist-q]').forEach((b) => {
      b.addEventListener('click', () => {
        els.searchInput.value = b.dataset.artistQ;
        els.searchClear.hidden = false;
        runSearch(b.dataset.artistQ);
      });
    });
    els.libraryBody.querySelectorAll('[data-pl-id]').forEach((b) => {
      b.addEventListener('click', () => {
        const pl = state.library.playlists.find((p) => p.id === b.dataset.plId);
        if (!pl) return;
        state.collection = { title: pl.name, tracks: pl.tracks || [], kind: 'playlist', playlistId: pl.id };
        setView('collection');
      });
    });
  }

  async function loadOnlineLibrary(category = 'trending') {
    if (!api?.explore) {
      state.onlineTracks = demo.DEMO_TRACKS;
      if (state.view === 'library') renderLibrary();
      return;
    }
    state.onlineTracks = [];
    if (state.view === 'library') {
      const wrap = $('onlineTracksWrap');
      if (wrap) wrap.innerHTML = `<div class="empty-state" style="padding:14px;">Loading ${escapeHtml(category)}…</div>`;
    }
    try {
      const list = await api.explore(category);
      state.onlineTracks = Array.isArray(list) && list.length ? list : demo.DEMO_TRACKS;
    } catch {
      state.onlineTracks = demo.DEMO_TRACKS;
    }
    if (state.view === 'library') renderLibrary();
  }

  function renderCollection() {
    els.colTitle.textContent = state.collection.title;
    const tracks = state.collection.tracks || [];
    if (!tracks.length) {
      els.colList.innerHTML = `<div class="empty-state">Nothing here yet.</div>`;
      return;
    }
    els.colList.innerHTML = tracks.map((t, i) => renderTrackRow(t, { idx: i })).join('');
    bindTrackRows(els.colList, tracks, { stay: false });
  }

  function openPlaylistModal() {
    els.playlistModal.hidden = false;
    els.menuPopover.hidden = true;
    els.plPickerList.innerHTML = state.library.playlists.length
      ? state.library.playlists
          .map((p) => `<button class="pl-pick-item" type="button" data-pick-pl="${escapeHtml(p.id)}">
            <span>${escapeHtml(p.name)}</span>
            <span class="row-dur">${p.tracks?.length || 0}</span>
          </button>`).join('')
      : `<div class="empty-state" style="padding:14px;">Create a playlist above to add this song.</div>`;

    els.plPickerList.querySelectorAll('[data-pick-pl]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const pl = state.library.playlists.find((p) => p.id === btn.dataset.pickPl);
        if (pl && state.currentTrack) {
          if (!pl.tracks.some((t) => t.id === state.currentTrack.id)) {
            pl.tracks.push({ ...state.currentTrack });
            api?.saveLibrary(state.library);
            showToast(`Added to ${pl.name}`);
          } else {
            showToast(`Already in ${pl.name}`);
          }
        }
        els.playlistModal.hidden = true;
      });
    });
  }

  function syncOptionsUI() {
    document.querySelectorAll('[data-edge-btn]').forEach((b) => {
      b.classList.toggle('active', b.dataset.edgeBtn === state.settings.edge);
    });
    document.querySelectorAll('[data-cover-btn]').forEach((b) => {
      b.classList.toggle('active', (b.dataset.coverBtn === 'big') === Boolean(state.settings.bigCover));
    });
    document.querySelectorAll('[data-cf]').forEach((b) => {
      b.classList.toggle('active', Number(b.dataset.cf) === Number(state.settings.crossfadeSec));
    });
    document.querySelectorAll('[data-sleep]').forEach((b) => {
      b.classList.toggle('active', Number(b.dataset.sleep) === state.sleepMinutes);
    });
    $('swatchAuto')?.classList.toggle('active', state.settings.themeMode === 'cover');
    document.querySelectorAll('.swatch').forEach((s) => {
      s.classList.toggle('active', state.settings.themeMode === 'custom' && s.dataset.color === state.settings.customAccent);
    });
    $('optSyncSpotify').checked = Boolean(state.settings.syncSpotify);
    $('optNotchLyrics').checked = Boolean(state.settings.showLyricsOnNotch);
    $('optNormalize').checked = Boolean(state.settings.normalizeVolume);
    $('optPin').checked = Boolean(state.settings.pinOpen);
    $('btnPinTop')?.classList.toggle('active-amber', Boolean(state.settings.pinOpen));
    $('optStartup').checked = Boolean(state.settings.launchAtLogin);
    els.body.dataset.bigcover = String(Boolean(state.settings.bigCover));
  }

  function setSleepTimer(minutes) {
    clearTimeout(state.sleepTimerId);
    state.sleepMinutes = minutes;
    syncOptionsUI();
    if (minutes <= 0) {
      showToast('Sleep timer off');
      return;
    }
    showToast(`Sleep timer set for ${minutes} min`);
    state.sleepTimerId = setTimeout(() => {
      let step = 20;
      const fade = setInterval(() => {
        step -= 1;
        audio.setFadeMultiplier(step / 20);
        if (step <= 0) {
          clearInterval(fade);
          state.playing = false;
          audio.pause();
          audio.setFadeMultiplier(1);
          stopSimClock();
          syncPlayButtons();
          state.sleepMinutes = 0;
          syncOptionsUI();
        }
      }, 250);
    }, minutes * 60 * 1000);
  }

  async function populateAudioOutputs() {
    const sel = $('outputSelect');
    if (!navigator.mediaDevices?.enumerateDevices) return;
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const outs = devices.filter((d) => d.kind === 'audiooutput');
      sel.innerHTML = `<option value="default">System default</option>` +
        outs.filter((o) => o.deviceId !== 'default').map((o) => `<option value="${escapeHtml(o.deviceId)}">${escapeHtml(o.label || 'Speaker')}</option>`).join('');
      sel.value = state.settings.audioOutputId || 'default';
    } catch {
      // ignore
    }
  }

  function bindEvents() {
    // Notch expand + smooth pointer-captured drag-along-edge (works on collapsed pill & expanded header)
    const DRAG_THRESHOLD = 5;
    const HOVER_EXPAND_DELAY_MS = 220;
    let dragTarget = null;
    let dragPointerId = null;
    let dragStartX = 0;
    let dragStartY = 0;
    let dragLastX = 0;
    let dragLastY = 0;
    let dragRaf = 0;
    let dragging = false;
    let moved = false;
    let hoverTimer = null;
    let suppressHoverUntil = 0;

    const flushDragMove = () => {
      dragRaf = 0;
      if (!dragging) return;
      api?.dragNotchMove(dragLastX, dragLastY);
    };

    const endDrag = (allowClickOpen) => {
      if (dragPointerId === null) return;
      const target = dragTarget;
      const pid = dragPointerId;
      const wasDragging = dragging;
      const wasMoved = moved;

      if (dragRaf) {
        cancelAnimationFrame(dragRaf);
        dragRaf = 0;
      }
      dragTarget = null;
      dragPointerId = null;
      dragging = false;
      moved = false;

      if (target) {
        try {
          if (target.hasPointerCapture?.(pid)) target.releasePointerCapture(pid);
        } catch {
          // ignore if capture was already released by OS
        }
      }

      if (wasDragging) {
        els.body.classList.remove('is-dragging');
        suppressHoverUntil = performance.now() + 350;
        api?.dragNotchEnd();
      } else if (allowClickOpen && !wasMoved) {
        setMode('expanded');
      }
    };

    const startTrackDrag = (target, e) => {
      if (e.button !== 0 || dragPointerId !== null) return;
      clearTimeout(hoverTimer);
      hoverTimer = null;
      clearTimeout(state.hideTimer);
      dragTarget = target;
      dragPointerId = e.pointerId;
      dragStartX = e.screenX;
      dragStartY = e.screenY;
      dragLastX = e.screenX;
      dragLastY = e.screenY;
      dragging = false;
      moved = false;
      try {
        target.setPointerCapture?.(e.pointerId);
      } catch {
        // fallback gracefully if pointer capture is unavailable
      }
    };

    const onDragMove = (e) => {
      if (dragPointerId === null || e.pointerId !== dragPointerId) return;
      // Failsafe: if OS released mouse button outside the window, end drag immediately.
      if ((e.buttons & 1) === 0) {
        endDrag(false);
        return;
      }
      dragLastX = e.screenX;
      dragLastY = e.screenY;
      if (!dragging) {
        const dist = Math.hypot(e.screenX - dragStartX, e.screenY - dragStartY);
        if (dist < DRAG_THRESHOLD) return;
        dragging = true;
        moved = true;
        clearTimeout(hoverTimer);
        hoverTimer = null;
        els.body.classList.add('is-dragging');
        api?.dragNotchStart();
      }
      if (!dragRaf) {
        dragRaf = requestAnimationFrame(flushDragMove);
      }
    };

    els.notch.addEventListener('pointerdown', (e) => startTrackDrag(els.notch, e));
    els.notch.addEventListener('pointermove', onDragMove);
    els.notch.addEventListener('pointerup', (e) => {
      if (dragPointerId === null || e.pointerId !== dragPointerId) return;
      endDrag(true);
    });
    els.notch.addEventListener('pointercancel', () => endDrag(false));
    els.notch.addEventListener('lostpointercapture', () => endDrag(false));
    els.notch.addEventListener('click', (e) => {
      // Mouse clicks are handled cleanly on pointerup so drags never trigger clicks; keep keyboard activation working.
      if (e.detail !== 0) {
        e.preventDefault();
        return;
      }
      setMode('expanded');
    });

    // Also allow dragging the expanded player from empty space in the top bar (works when pinned open too!)
    const topbar = document.querySelector('.topbar');
    if (topbar) {
      topbar.addEventListener('pointerdown', (e) => {
        if (e.target.closest('button, input, a, .search-pill, .top-actions')) return;
        startTrackDrag(topbar, e);
      });
      topbar.addEventListener('pointermove', onDragMove);
      topbar.addEventListener('pointerup', (e) => {
        if (dragPointerId === null || e.pointerId !== dragPointerId) return;
        endDrag(false);
      });
      topbar.addEventListener('pointercancel', () => endDrag(false));
      topbar.addEventListener('lostpointercapture', () => endDrag(false));
    }

    window.addEventListener('blur', () => endDrag(false));

    els.notch.addEventListener('mouseenter', () => {
      if (!api || state.settings.pinOpen || dragging || dragPointerId !== null) return;
      if (performance.now() < suppressHoverUntil) return;
      clearTimeout(state.hideTimer);
      clearTimeout(hoverTimer);
      hoverTimer = setTimeout(() => {
        hoverTimer = null;
        if (!dragging && dragPointerId === null && !state.settings.pinOpen && state.mode === 'collapsed') {
          setMode('expanded');
        }
      }, HOVER_EXPAND_DELAY_MS);
    });
    els.notch.addEventListener('mouseleave', () => {
      clearTimeout(hoverTimer);
      hoverTimer = null;
    });
    els.player.addEventListener('mouseleave', () => {
      if (!api || state.settings.pinOpen || dragging || dragPointerId !== null) return;
      if (performance.now() < suppressHoverUntil) return;
      if (!els.menuPopover.hidden || !els.playlistModal.hidden || !$('updateModal')?.hidden) return;
      if (document.activeElement === els.searchInput) return;
      clearTimeout(state.hideTimer);
      state.hideTimer = setTimeout(() => setMode('collapsed'), state.settings.autoHideDelayMs || 420);
    });
    els.player.addEventListener('mouseenter', () => clearTimeout(state.hideTimer));

    // Top navigation
    $('btnPinTop')?.addEventListener('click', () => {
      state.settings.pinOpen = !state.settings.pinOpen;
      api?.updateSettings({ pinOpen: state.settings.pinOpen });
      syncOptionsUI();
      showToast(state.settings.pinOpen ? 'Pinned open' : 'Unpinned — hides on hover out');
    });
    $('btnHome').addEventListener('click', () => setView(state.view === 'library' ? 'now' : 'library'));
    $('btnQueueTop').addEventListener('click', () => setView(state.view === 'queue' ? 'now' : 'queue'));
    $('btnMenu').addEventListener('click', () => {
      els.menuPopover.hidden = !els.menuPopover.hidden;
      els.playlistModal.hidden = true;
      if (!els.menuPopover.hidden) {
        syncOptionsUI();
        populateAudioOutputs();
        if (typeof refreshSpotifyUi === 'function') refreshSpotifyUi();
      }
    });
    $('btnClose').addEventListener('click', () => setMode('collapsed'));
    $('popClose').addEventListener('click', () => { els.menuPopover.hidden = true; });
    $('plModalClose').addEventListener('click', () => { els.playlistModal.hidden = true; });

    // Cover click toggles Big Cover
    els.coverBtn.addEventListener('click', () => {
      state.settings.bigCover = !state.settings.bigCover;
      els.body.dataset.bigcover = String(state.settings.bigCover);
      api?.updateSettings({ bigCover: state.settings.bigCover });
      syncOptionsUI();
    });

    // Search input + live suggestions
    let sugTimer = null;
    els.searchInput.addEventListener('input', () => {
      const val = els.searchInput.value;
      els.searchClear.hidden = !val;
      clearTimeout(sugTimer);
      if (!val.trim()) {
        els.suggestionsBox.hidden = true;
        return;
      }
      sugTimer = setTimeout(async () => {
        if (!api || api.isDemo) return;
        const list = await api.suggestions(val);
        if (!list?.length || document.activeElement !== els.searchInput) {
          els.suggestionsBox.hidden = true;
          return;
        }
        els.suggestionsBox.innerHTML = list.map((s) => `<button class="suggestion-item" type="button">${escapeHtml(s)}</button>`).join('');
        els.suggestionsBox.hidden = false;
        els.suggestionsBox.querySelectorAll('.suggestion-item').forEach((b) => {
          b.addEventListener('click', () => {
            els.searchInput.value = b.textContent;
            els.searchClear.hidden = false;
            runSearch(b.textContent);
          });
        });
      }, 220);
    });
    els.searchInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') runSearch(els.searchInput.value);
      if (e.key === 'Escape') {
        els.suggestionsBox.hidden = true;
        els.searchInput.blur();
      }
    });
    els.searchClear.addEventListener('click', () => {
      els.searchInput.value = '';
      els.searchClear.hidden = true;
      els.suggestionsBox.hidden = true;
      if (state.view === 'search') setView('now');
    });

    // Playback controls across Now / Big / Lyrics / Mini
    ['btnPlay', 'btnPlayL', 'miniPlay'].forEach((id) => $(id).addEventListener('click', togglePlay));
    ['btnPrev', 'btnPrevL'].forEach((id) => $(id).addEventListener('click', prevTrack));
    ['btnNext', 'btnNextL', 'miniNext'].forEach((id) => $(id).addEventListener('click', nextTrack));
    ['btnLikeMain', 'btnLikeBig', 'btnLikeLyrics'].forEach((id) => $(id).addEventListener('click', toggleLike));
    ['btnShuffle', 'btnShuffleBig', 'btnShuffleL'].forEach((id) => $(id).addEventListener('click', () => {
      state.settings.shuffle = !state.settings.shuffle;
      api?.updateSettings({ shuffle: state.settings.shuffle });
      syncTransportFlags();
    }));
    ['btnRepeat', 'btnRepeatBig', 'btnRepeatL'].forEach((id) => $(id).addEventListener('click', () => {
      const order = ['off', 'all', 'one'];
      state.settings.repeat = order[(order.indexOf(state.settings.repeat) + 1) % order.length];
      api?.updateSettings({ repeat: state.settings.repeat });
      syncTransportFlags();
    }));

    $('btnLyrics').addEventListener('click', () => setView('lyrics'));
    $('btnLyricsClose').addEventListener('click', () => setView('now'));
    ['btnQueueUtil', 'btnQueueBig', 'btnQueueL'].forEach((id) => $(id).addEventListener('click', () => setView('queue')));
    ['btnAddPlaylist', 'btnAddPlaylistL'].forEach((id) => $(id).addEventListener('click', openPlaylistModal));
    $('btnBackQueue').addEventListener('click', () => setView('now'));
    $('btnBackCol').addEventListener('click', () => setView('library'));
    $('miniOpen').addEventListener('click', () => setView('now'));

    // Seek sliders
    [els.seekSlider, els.seekSliderL].forEach((sl) => {
      sl.addEventListener('input', () => {
        const dur = state.isLiveStream ? (audio.el.duration || state.currentTrack?.durationSec || 1) : (state.currentTrack?.durationSec || 200);
        seekTo((Number(sl.value) / 100) * dur);
      });
    });

    // Volume & mute (controls REAL Spotify volume when synced!)
    [els.volSlider, els.volSliderL].forEach((sl) => {
      sl.addEventListener('input', () => {
        state.settings.volume = Number(sl.value);
        state.settings.muted = state.settings.volume === 0;
        if (state.syncActive && api?.mediaSetVolume) {
          api.mediaSetVolume(state.settings.volume, state.settings.muted);
        } else {
          audio.setVolume(state.settings.volume);
          audio.setMuted(state.settings.muted);
        }
        api?.updateSettings({ volume: state.settings.volume, muted: state.settings.muted });
        syncVolumeSliders();
      });
    });
    ['btnMute', 'btnMuteL'].forEach((id) => $(id).addEventListener('click', () => {
      state.settings.muted = !state.settings.muted;
      if (state.syncActive && api?.mediaSetVolume) {
        api.mediaSetVolume(null, state.settings.muted);
      } else {
        audio.setMuted(state.settings.muted);
      }
      api?.updateSettings({ muted: state.settings.muted });
      syncVolumeSliders();
    }));

    // True 1-click Spotify PKCE Login (built-in Client ID, zero setup!)
    const spBtn = $('btnSpotifyConnect');
    const spBtnText = $('spotifyBtnText');
    const spStatus = $('spotifyConnStatus');
    const setSpBtnState = (connected) => {
      if (spBtnText) spBtnText.textContent = connected ? 'Spotify Connected (Log out)' : 'Log in with Spotify';
      if (spBtn) spBtn.style.background = connected ? 'rgba(29,185,84,0.22)' : '#1db954';
      if (spBtn) spBtn.style.color = connected ? '#b6f8cc' : '#08120c';
    };
    const refreshSpotifyUi = async () => {
      if (!api?.spotifyStatus) return;
      try {
        const st = await api.spotifyStatus();
        state.spotifyConnected = Boolean(st?.connected);
        setSpBtnState(state.spotifyConnected);
        if (spStatus) {
          spStatus.textContent = state.spotifyConnected
            ? 'Connected! Live Queue, Like & Search active.'
            : 'One-click browser login for live Queue, Like & Search.';
        }
      } catch {}
    };
    spBtn?.addEventListener('click', async () => {
      if (state.spotifyConnected) {
        await api?.spotifyDisconnect?.();
        state.spotifyConnected = false;
        setSpBtnState(false);
        showToast('Spotify disconnected');
        return;
      }
      try {
        const rand = new Uint8Array(32);
        crypto.getRandomValues(rand);
        const verifier = btoa(String.fromCharCode(...rand)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
        const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
        const challenge = btoa(String.fromCharCode(...new Uint8Array(hash))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
        await api.spotifyConnectStart(challenge, verifier);
        showToast('Complete Spotify login in browser…');
      } catch (err) {
        showToast(`Connect error: ${String(err).slice(0, 32)}`);
      }
    });
    api?.on?.('spotify:connected', () => {
      state.spotifyConnected = true;
      showToast('Spotify connected! Queue, Like & Search live.');
      refreshSpotifyUi();
    });

    // Create playlist
    $('btnCreatePl').addEventListener('click', () => {
      const name = els.newPlInput.value.trim();
      if (!name) return;
      const pl = { id: `pl-${Date.now()}`, name, createdAt: Date.now(), tracks: state.currentTrack ? [{ ...state.currentTrack }] : [] };
      state.library.playlists.push(pl);
      els.newPlInput.value = '';
      api?.saveLibrary(state.library);
      els.playlistModal.hidden = true;
      showToast(`Created "${name}"`);
      if (state.view === 'library') renderLibrary();
    });

    // Options drawer controls
    document.querySelectorAll('[data-edge-btn]').forEach((b) => {
      b.addEventListener('click', () => {
        const edge = b.dataset.edgeBtn;
        setEdge(edge);
        api?.setEdge(edge);
      });
    });
    document.querySelectorAll('[data-cover-btn]').forEach((b) => {
      b.addEventListener('click', () => {
        state.settings.bigCover = b.dataset.coverBtn === 'big';
        api?.updateSettings({ bigCover: state.settings.bigCover });
        syncOptionsUI();
      });
    });
    $('swatchAuto').addEventListener('click', () => {
      state.settings.themeMode = 'cover';
      api?.updateSettings({ themeMode: 'cover' });
      applyTrackTheme(state.currentTrack);
      syncOptionsUI();
    });
    document.querySelectorAll('.swatch').forEach((s) => {
      s.addEventListener('click', () => {
        state.settings.themeMode = 'custom';
        state.settings.customAccent = s.dataset.color;
        api?.updateSettings({ themeMode: 'custom', customAccent: state.settings.customAccent });
        applyTrackTheme(state.currentTrack);
        syncOptionsUI();
      });
    });
    $('optSyncSpotify').addEventListener('change', (e) => {
      state.settings.syncSpotify = e.target.checked;
      api?.updateSettings({ syncSpotify: e.target.checked });
      if (!e.target.checked) {
        state.syncActive = false;
        if (els.syncBadge) els.syncBadge.hidden = true;
      }
    });
    $('optNotchLyrics').addEventListener('change', (e) => {
      state.settings.showLyricsOnNotch = e.target.checked;
      api?.updateSettings({ showLyricsOnNotch: e.target.checked });
      if (!e.target.checked) els.notchLyric.hidden = true;
    });
    $('optNormalize').addEventListener('change', (e) => {
      state.settings.normalizeVolume = e.target.checked;
      audio.setNormalize(e.target.checked);
      api?.updateSettings({ normalizeVolume: e.target.checked });
    });
    $('optPin').addEventListener('change', (e) => {
      state.settings.pinOpen = e.target.checked;
      api?.updateSettings({ pinOpen: e.target.checked });
      syncOptionsUI();
    });
    $('optStartup').addEventListener('change', (e) => {
      state.settings.launchAtLogin = e.target.checked;
      api?.updateSettings({ launchAtLogin: e.target.checked });
    });
    document.querySelectorAll('[data-cf]').forEach((b) => {
      b.addEventListener('click', () => {
        state.settings.crossfadeSec = Number(b.dataset.cf);
        api?.updateSettings({ crossfadeSec: state.settings.crossfadeSec });
        syncOptionsUI();
      });
    });
    document.querySelectorAll('[data-sleep]').forEach((b) => {
      b.addEventListener('click', () => setSleepTimer(Number(b.dataset.sleep)));
    });
    $('outputSelect').addEventListener('change', (e) => {
      state.settings.audioOutputId = e.target.value;
      audio.setOutputDevice(e.target.value);
      api?.updateSettings({ audioOutputId: e.target.value });
    });
    // In-app Auto-Update popup logic
    let pendingUpdate = null;
    const showUpdateModal = (info) => {
      pendingUpdate = info;
      const modal = $('updateModal');
      if (!modal) return;
      $('updTitle').textContent = `AUDNIX v${info.latest} is available (you have v${info.current})`;
      $('updNotes').textContent = (info.notes || 'Bug fixes, lighter performance, and new improvements.').replace(/[#*`]/g, '');
      els.menuPopover.hidden = true;
      modal.hidden = false;
      if (state.mode === 'collapsed') setMode('expanded');
    };
    const hideUpdateModal = () => {
      const modal = $('updateModal');
      if (modal) modal.hidden = true;
    };
    $('updClose')?.addEventListener('click', hideUpdateModal);
    $('btnUpdLater')?.addEventListener('click', hideUpdateModal);
    $('btnUpdNow')?.addEventListener('click', async () => {
      if (!pendingUpdate) return;
      const btn = $('btnUpdNow');
      if (btn) { btn.disabled = true; btn.textContent = 'Downloading…'; }
      try {
        if (pendingUpdate.downloadUrl && api?.installUpdate) {
          showToast(`Downloading v${pendingUpdate.latest}…`);
          await api.installUpdate(pendingUpdate.downloadUrl, pendingUpdate.assetName || '');
          showToast('Installing update…');
        } else if (pendingUpdate.url) {
          api?.openExternal(pendingUpdate.url);
          hideUpdateModal();
        }
      } catch (err) {
        showToast(`Update error: ${String(err).slice(0, 32)}`);
        if (btn) { btn.disabled = false; btn.textContent = 'Update now'; }
      }
    });

    $('btnCheckUpd').addEventListener('click', async () => {
      showToast('Checking for updates…');
      const res = await api?.checkUpdate();
      if (!res?.ok) showToast('Could not reach GitHub');
      else if (res.hasUpdate) showUpdateModal(res);
      else showToast(`You're on the latest v${res.current}`);
    });
    $('btnSite').addEventListener('click', () => api?.openExternal('https://saurabh1616.github.io/AUDNIX/'));
    $('btnQuit').addEventListener('click', () => api?.quit());

    // Keyboard shortcuts inside window
    window.addEventListener('keydown', (e) => {
      if (document.activeElement === els.searchInput || document.activeElement === els.newPlInput) return;
      if (e.code === 'Space') { e.preventDefault(); togglePlay(); }
      if (e.code === 'ArrowRight') seekTo((state.isLiveStream ? audio.el.currentTime : state.simTime) + 5);
      if (e.code === 'ArrowLeft') seekTo((state.isLiveStream ? audio.el.currentTime : state.simTime) - 5);
    });

    // Audio element events
    audio.el.addEventListener('timeupdate', () => {
      if (!state.isLiveStream) return;
      updateProgress(audio.el.currentTime, audio.el.duration);
    });
    audio.el.addEventListener('ended', handleTrackEnd);

    // Live 5-bar notch equalizer
    audio.onBars = (bars) => {
      const spans = els.notchBars.querySelectorAll('span');
      spans.forEach((sp, i) => {
        const h = Math.round(5 + (bars[i] || 0.2) * 16);
        sp.style.height = `${h}px`;
      });
    };

    // Main-process events
    api?.on('notch:toggle', (expanded) => setMode(expanded ? 'expanded' : 'collapsed'));
    api?.on('media:sync', (media) => handleExternalMedia(media));
    api?.on('media:key', (action) => {
      if (action === 'playpause') togglePlay();
      if (action === 'next') nextTrack();
      if (action === 'prev') prevTrack();
      if (action === 'stop') { state.playing = false; audio.pause(); stopSimClock(); syncPlayButtons(); }
    });
    api?.on('window:edgeChanged', ({ edge, offset }) => {
      setEdge(edge);
      if (typeof offset === 'number' && Number.isFinite(offset)) {
        state.settings.edgeOffset = offset;
      }
    });
    api?.on('settings:changed', (s) => {
      state.settings = { ...state.settings, ...s };
      syncOptionsUI();
    });
  }

  async function init() {
    if (api) {
      try {
        const saved = await api.getState();
        if (saved?.settings) state.settings = { ...state.settings, ...saved.settings };
        if (saved?.library) state.library = saved.library;
        if (Array.isArray(saved?.history)) state.history = saved.history;
        if (saved?.session?.currentTrack) {
          state.currentTrack = saved.session.currentTrack;
          state.queue = saved.session.queue || [];
          state.autoQueue = saved.session.autoQueue || [];
        }
      } catch {
        // fallback defaults
      }
    }

    // Seed gorgeous default state if brand new
    if (!state.currentTrack) {
      state.currentTrack = demo.DEMO_TRACKS[0];
      state.autoQueue = demo.DEMO_TRACKS.slice(1);
    }
    if (!state.library.liked.length && !state.library.artists.length && (!api || api.isDemo)) {
      state.library = {
        liked: demo.DEMO_TRACKS.slice(0, 3),
        artists: demo.DEMO_ARTISTS,
        playlists: [
          { id: 'pl-late-night', name: 'Late Night Drives', tracks: demo.DEMO_TRACKS.slice(0, 3) },
          { id: 'pl-focus', name: 'Deep Focus', tracks: demo.DEMO_TRACKS.slice(2, 5) },
        ],
      };
      if (!state.history.length) state.history = [...demo.DEMO_TRACKS];
    }

    setEdge(state.settings.edge || 'right');
    audio.setVolume(state.settings.volume);
    audio.setMuted(state.settings.muted);
    audio.setNormalize(state.settings.normalizeVolume);
    syncVolumeSliders();
    syncTransportFlags();
    syncOptionsUI();
    updateTrackUI(state.currentTrack);
    updateProgress(0, state.currentTrack.durationSec || 200);
    loadLyrics(state.currentTrack);
    bindEvents();

    // Seed online library right away so users have music without logging in
    if (api?.explore) {
      loadOnlineLibrary('trending');
    }
    // Check immediately if Spotify is already playing
    if (api?.mediaPoll && state.settings.syncSpotify) {
      api.mediaPoll().then((m) => handleExternalMedia(m)).catch(() => {});
      api.spotifyStatus?.().then((st) => {
        state.spotifyConnected = Boolean(st?.connected);
        const t = $('spotifyBtnText');
        const b = $('btnSpotifyConnect');
        if (t) t.textContent = state.spotifyConnected ? 'Spotify Connected (Log out)' : 'Log in with Spotify';
        if (b) {
          b.style.background = state.spotifyConnected ? 'rgba(29,185,84,0.22)' : '#1db954';
          b.style.color = state.spotifyConnected ? '#b6f8cc' : '#08120c';
        }
      }).catch(() => {});
    }

    // Silent background auto-update check 4s after launch
    if (api?.checkUpdate && !api.isDemo) {
      setTimeout(() => {
        api.checkUpdate().then((res) => {
          if (res?.ok && res.hasUpdate) showUpdateModal(res);
        }).catch(() => {});
      }, 4000);
    }

    // URL query parameters enable deterministic headless showcase capture!
    const qs = new URLSearchParams(window.location.search);
    if (qs.has('mode')) {
      state.mode = qs.get('mode');
      els.body.dataset.mode = state.mode;
    } else if (!api) {
      // Browser preview defaults to expanded
      state.mode = 'expanded';
      els.body.dataset.mode = 'expanded';
    }
    if (qs.has('edge')) setEdge(qs.get('edge'));
    if (qs.has('track')) {
      const idx = Number(qs.get('track')) || 0;
      const tr = demo.DEMO_TRACKS[idx % demo.DEMO_TRACKS.length];
      state.currentTrack = tr;
      updateTrackUI(tr);
      await loadLyrics(tr);
    }
    if (qs.has('big')) {
      state.settings.bigCover = qs.get('big') === '1';
      syncOptionsUI();
    }
    if (qs.has('time')) {
      state.simTime = Number(qs.get('time')) || 0;
      updateProgress(state.simTime, state.currentTrack.durationSec || 200);
    }
    if (qs.has('playing')) {
      state.playing = qs.get('playing') === '1';
      syncPlayButtons();
    }
    if (qs.has('query')) {
      els.searchInput.value = qs.get('query');
      els.searchClear.hidden = false;
      state.searchResults = {
        artist: demo.DEMO_ARTISTS[1],
        tracks: demo.DEMO_TRACKS,
      };
      renderSearchResults();
    }
    if (qs.has('view')) {
      setView(qs.get('view'));
    }
  }

  // Expose tiny controller hook for automated showcase recording
  window.__AUDNIX__ = {
    state,
    setView,
    setMode,
    setEdge,
    setBigCover: (b) => { state.settings.bigCover = Boolean(b); syncOptionsUI(); },
    setTrack: async (idx, sec = 52) => {
      const tr = demo.DEMO_TRACKS[idx % demo.DEMO_TRACKS.length];
      state.currentTrack = tr;
      state.simTime = sec;
      updateTrackUI(tr);
      await loadLyrics(tr);
      updateProgress(sec, tr.durationSec || 200);
    },
    setPlaying: (p) => { state.playing = Boolean(p); syncPlayButtons(); },
    setSearch: (q) => {
      els.searchInput.value = q;
      els.searchClear.hidden = !q;
      state.searchResults = { artist: demo.DEMO_ARTISTS[1], tracks: demo.DEMO_TRACKS };
      renderSearchResults();
      setView('search');
    },
    setOptionsOpen: (open) => { els.menuPopover.hidden = !open; if (open) syncOptionsUI(); },
  };

  init();
})();

'use strict';

/**
 * Clean, lightweight YouTube Music InnerTube web API + LRCLIB synced lyrics client.
 * Zero external runtime dependencies — uses Node's built-in fetch.
 */

const INNERTUBE_BASE = 'https://music.youtube.com/youtubei/v1';
const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const WEB_REMIX_CONTEXT = {
  client: {
    clientName: 'WEB_REMIX',
    clientVersion: '1.20250115.01.00',
    hl: 'en',
    gl: 'US',
  },
};

const ANDROID_CONTEXT = {
  client: {
    clientName: 'ANDROID_MUSIC',
    clientVersion: '7.27.52',
    androidSdkVersion: 34,
    hl: 'en',
    gl: 'US',
  },
};

function parseDuration(str) {
  if (!str || typeof str !== 'string') return 0;
  const parts = str.trim().split(':').map(Number);
  if (parts.some(Number.isNaN)) return 0;
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  return 0;
}

function bestThumb(thumbnails) {
  if (!Array.isArray(thumbnails) || thumbnails.length === 0) return '';
  const sorted = [...thumbnails].sort((a, b) => (b.width || 0) - (a.width || 0));
  let url = sorted[0].url || '';
  if (url.startsWith('//')) url = 'https:' + url;
  // Upgrade googleusercontent thumbnails for crisp cover art
  if (url.includes('lh3.googleusercontent.com') && /=w\d+-h\d+/.test(url)) {
    url = url.replace(/=w\d+-h\d+/, '=w544-h544');
  }
  return url;
}

async function innertubePost(endpoint, body, useAndroid = false) {
  const url = `${INNERTUBE_BASE}/${endpoint}?prettyPrint=false`;
  const headers = {
    'Content-Type': 'application/json',
    'User-Agent': useAndroid
      ? 'com.google.android.apps.youtube.music/7.27.52 (Linux; U; Android 14)'
      : USER_AGENT,
    Origin: 'https://music.youtube.com',
    Referer: 'https://music.youtube.com/',
  };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 9000);
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        context: useAndroid ? ANDROID_CONTEXT : WEB_REMIX_CONTEXT,
        ...body,
      }),
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`InnerTube ${endpoint} HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

function extractRunsText(runs) {
  if (!Array.isArray(runs)) return '';
  return runs.map((r) => r.text || '').join('');
}

function parseListItem(item) {
  if (!item) return null;
  const videoId =
    item.playlistItemData?.videoId ||
    item.overlay?.musicItemThumbnailOverlayRenderer?.content?.musicPlayButtonRenderer?.playNavigationEndpoint?.watchEndpoint?.videoId;

  const flex = item.flexColumns || [];
  const titleRuns = flex[0]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs || [];
  const subRuns = flex[1]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs || [];
  const title = extractRunsText(titleRuns).trim();
  const cover = bestThumb(item.thumbnail?.musicThumbnailRenderer?.thumbnail?.thumbnails);

  const nav =
    titleRuns[0]?.navigationEndpoint ||
    item.navigationEndpoint;

  // Detect artist card
  if (nav?.browseEndpoint?.browseId?.startsWith('UC') && !videoId) {
    const subText = extractRunsText(subRuns).trim();
    return {
      kind: 'artist',
      id: nav.browseEndpoint.browseId,
      name: title,
      subtitle: subText || 'Artist',
      avatar: cover,
    };
  }

  if (!videoId || !title) return null;

  // Parse artist, album, duration from secondary runs
  const subParts = extractRunsText(subRuns)
    .split('•')
    .map((s) => s.trim())
    .filter(Boolean);

  let artist = 'Unknown Artist';
  let durationSec = 0;
  let duration = '0:00';

  const typePrefixes = new Set(['Song', 'Video', 'Single', 'EP', 'Album']);
  const cleaned = subParts.filter((p) => !typePrefixes.has(p));

  for (const part of cleaned) {
    if (/^\d{1,2}:\d{2}(:\d{2})?$/.test(part)) {
      duration = part;
      durationSec = parseDuration(part);
    }
  }
  const nonTime = cleaned.filter((p) => !/^\d{1,2}:\d{2}(:\d{2})?$/.test(p));
  if (nonTime.length > 0) artist = nonTime[0];

  const artistRun = subRuns.find((r) => r.navigationEndpoint?.browseEndpoint?.browseId?.startsWith('UC'));

  return {
    kind: 'track',
    id: videoId,
    title,
    artist,
    artistId: artistRun?.navigationEndpoint?.browseEndpoint?.browseId || '',
    artistAvatar: '',
    duration,
    durationSec,
    cover,
    source: 'ytmusic',
  };
}

async function getSuggestions(query) {
  if (!query || !query.trim()) return [];
  try {
    const data = await innertubePost('music/get_search_suggestions', { input: query.trim() });
    const sections = data?.contents || [];
    const results = [];
    for (const sec of sections) {
      const items = sec.searchSuggestionsSectionRenderer?.contents || [];
      for (const it of items) {
        const txt = extractRunsText(it.searchSuggestionRenderer?.suggestion?.runs);
        if (txt && !results.includes(txt)) results.push(txt);
      }
    }
    return results.slice(0, 6);
  } catch {
    return [];
  }
}

async function search(query) {
  const q = (query || '').trim();
  if (!q) return { artist: null, tracks: [] };

  // Handle direct YouTube / YouTube Music URL pasted into search box
  const urlMatch = q.match(/(?:v=|youtu\.be\/|music\.youtube\.com\/watch\?v=)([A-Za-z0-9_-]{11})/);
  if (urlMatch) {
    const info = await getTrackInfo(urlMatch[1]);
    return { artist: null, tracks: info ? [info] : [] };
  }

  const data = await innertubePost('search', { query: q });
  const tabs = data?.contents?.tabbedSearchResultsRenderer?.tabs || [];
  const sections = tabs[0]?.tabRenderer?.content?.sectionListRenderer?.contents || [];

  let topArtist = null;
  const tracks = [];
  const seenIds = new Set();

  for (const sec of sections) {
    // Top card shelf (artist highlight)
    const card = sec.musicCardShelfRenderer;
    if (card && !topArtist) {
      const title = extractRunsText(card.title?.runs).trim();
      const subtitle = extractRunsText(card.subtitle?.runs).trim();
      const browseId = card.title?.runs?.[0]?.navigationEndpoint?.browseEndpoint?.browseId || '';
      const thumb = bestThumb(card.thumbnail?.musicThumbnailRenderer?.thumbnail?.thumbnails);
      if (browseId.startsWith('UC') || /artist/i.test(subtitle)) {
        topArtist = {
          kind: 'artist',
          id: browseId || title,
          name: title,
          subtitle: subtitle || 'Artist',
          avatar: thumb,
        };
      } else {
        const vid = card.title?.runs?.[0]?.navigationEndpoint?.watchEndpoint?.videoId;
        if (vid && !seenIds.has(vid)) {
          seenIds.add(vid);
          tracks.push({
            kind: 'track',
            id: vid,
            title,
            artist: subtitle.replace(/^Song\s*•\s*/i, '').split('•')[0].trim() || 'Unknown Artist',
            duration: '',
            durationSec: 0,
            cover: thumb,
            source: 'ytmusic',
          });
        }
      }
    }

    const shelf = sec.musicShelfRenderer;
    if (!shelf) continue;
    for (const c of shelf.contents || []) {
      const parsed = parseListItem(c.musicResponsiveListItemRenderer);
      if (!parsed) continue;
      if (parsed.kind === 'artist' && !topArtist) {
        topArtist = parsed;
      } else if (parsed.kind === 'track' && !seenIds.has(parsed.id)) {
        seenIds.add(parsed.id);
        tracks.push(parsed);
      }
    }
  }

  return { artist: topArtist, tracks: tracks.slice(0, 20) };
}

async function getTrackInfo(videoId) {
  try {
    const data = await innertubePost('player', { videoId }, true);
    const details = data?.videoDetails;
    if (!details) return null;
    const sec = Number(details.lengthSeconds || 0);
    const mins = Math.floor(sec / 60);
    const rem = String(sec % 60).padStart(2, '0');
    return {
      kind: 'track',
      id: details.videoId || videoId,
      title: details.title || 'Untitled',
      artist: details.author || 'Unknown Artist',
      artistId: details.channelId || '',
      duration: sec ? `${mins}:${rem}` : '0:00',
      durationSec: sec,
      cover: bestThumb(details.thumbnail?.thumbnails),
      source: 'ytmusic',
    };
  } catch {
    return null;
  }
}

async function resolveStream(videoId) {
  const data = await innertubePost('player', { videoId }, true);
  const adaptive = data?.streamingData?.adaptiveFormats || [];
  const audioFormats = adaptive
    .filter((f) => typeof f.mimeType === 'string' && f.mimeType.startsWith('audio/') && f.url)
    .sort((a, b) => {
      // Prefer mp4/m4a or webm/opus at clean ~128-160kbps bitrate
      const aMp4 = a.mimeType.includes('mp4') ? 1 : 0;
      const bMp4 = b.mimeType.includes('mp4') ? 1 : 0;
      if (aMp4 !== bMp4) return bMp4 - aMp4;
      return (b.bitrate || 0) - (a.bitrate || 0);
    });

  if (!audioFormats.length) {
    throw new Error('No direct audio stream available for this track');
  }

  const chosen = audioFormats[0];
  return {
    url: chosen.url,
    mimeType: chosen.mimeType.split(';')[0],
    loudnessDb: data?.playerConfig?.audioConfig?.loudnessDb ?? null,
    durationSec: Number(data?.videoDetails?.lengthSeconds || 0),
  };
}

async function getRelated(videoId) {
  try {
    const data = await innertubePost('next', { videoId, playlistId: `RDAMVM${videoId}` });
    const tabs = data?.contents?.singleColumnMusicWatchNextResultsRenderer?.tabbedRenderer?.watchNextTabbedResultsRenderer?.tabs || [];
    const queue =
      tabs[0]?.tabRenderer?.content?.musicQueueRenderer?.content?.playlistPanelRenderer?.contents || [];
    const tracks = [];
    for (const item of queue) {
      const r = item.playlistPanelVideoRenderer;
      if (!r || !r.videoId || r.videoId === videoId) continue;
      const title = extractRunsText(r.title?.runs).trim();
      const sub = extractRunsText(r.longBylineText?.runs || r.shortBylineText?.runs).trim();
      const artist = sub.split('•')[0].trim() || 'Unknown Artist';
      const duration = extractRunsText(r.lengthText?.runs).trim() || '0:00';
      tracks.push({
        kind: 'track',
        id: r.videoId,
        title,
        artist,
        duration,
        durationSec: parseDuration(duration),
        cover: bestThumb(r.thumbnail?.thumbnails),
        source: 'ytmusic',
      });
    }
    return tracks.slice(0, 15);
  } catch {
    return [];
  }
}

function parseLrc(lrcText) {
  const lines = [];
  const regex = /\[(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?\]\s*(.*)/;
  for (const raw of (lrcText || '').split('\n')) {
    const m = raw.match(regex);
    if (!m) continue;
    const min = Number(m[1]);
    const sec = Number(m[2]);
    const ms = m[3] ? Number(m[3].padEnd(3, '0')) : 0;
    const text = (m[4] || '').trim();
    lines.push({
      time: min * 60 + sec + ms / 1000,
      text: text || '♪',
    });
  }
  return lines;
}

async function getLyrics(title, artist, durationSec) {
  if (!title) return { synced: false, lines: [] };
  const params = new URLSearchParams({
    track_name: title,
    artist_name: artist || '',
  });
  if (durationSec > 0) params.set('duration', String(Math.round(durationSec)));

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 7000);
  try {
    const res = await fetch(`https://lrclib.net/api/get?${params.toString()}`, {
      headers: { 'User-Agent': 'AUDNIX/1.0 (https://github.com/Saurabh1616/AUDNIX)' },
      signal: controller.signal,
    });
    if (res.ok) {
      const json = await res.json();
      if (json.syncedLyrics) {
        return { synced: true, lines: parseLrc(json.syncedLyrics) };
      }
      if (json.plainLyrics) {
        const plain = json.plainLyrics
          .split('\n')
          .map((t) => ({ time: -1, text: t.trim() || '♪' }));
        return { synced: false, lines: plain };
      }
    }
    // Fallback to search endpoint
    const sRes = await fetch(
      `https://lrclib.net/api/search?q=${encodeURIComponent(`${title} ${artist || ''}`)}`,
      {
        headers: { 'User-Agent': 'AUDNIX/1.0 (https://github.com/Saurabh1616/AUDNIX)' },
        signal: controller.signal,
      }
    );
    if (sRes.ok) {
      const arr = await sRes.json();
      const first = arr.find((x) => x.syncedLyrics) || arr[0];
      if (first?.syncedLyrics) return { synced: true, lines: parseLrc(first.syncedLyrics) };
      if (first?.plainLyrics) {
        return {
          synced: false,
          lines: first.plainLyrics.split('\n').map((t) => ({ time: -1, text: t.trim() || '♪' })),
        };
      }
    }
  } catch {
    // ignore network failure
  } finally {
    clearTimeout(timer);
  }
  return { synced: false, lines: [] };
}

module.exports = {
  search,
  getSuggestions,
  getTrackInfo,
  resolveStream,
  getRelated,
  getLyrics,
  parseLrc,
};

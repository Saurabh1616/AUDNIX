'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('audnix', {
  platform: process.platform,
  isDemo: process.argv.includes('--demo'),
  getState: () => ipcRenderer.invoke('state:get'),
  updateSettings: (patch) => ipcRenderer.invoke('settings:update', patch),
  saveLibrary: (lib) => ipcRenderer.invoke('library:save', lib),
  saveHistory: (hist) => ipcRenderer.invoke('history:save', hist),
  saveSession: (sess) => ipcRenderer.invoke('session:save', sess),
  exportLibrary: () => ipcRenderer.invoke('library:export'),
  importLibrary: () => ipcRenderer.invoke('library:import'),

  // Window notch geometry & docking
  setExpanded: (expanded) => ipcRenderer.invoke('window:setExpanded', expanded),
  setIgnoreMouse: (ignore) => ipcRenderer.send('window:ignoreMouse', ignore),
  getDisplays: () => ipcRenderer.invoke('displays:list'),
  setEdge: (edge, offset) => ipcRenderer.invoke('window:setEdge', { edge, offset }),
  dragNotchStart: (screenX, screenY) => ipcRenderer.send('window:dragStart', { screenX, screenY }),
  dragNotchMove: (screenX, screenY) => ipcRenderer.send('window:dragMove', { screenX, screenY }),
  dragNotchEnd: () => ipcRenderer.send('window:dragEnd'),

  // Music & lyrics APIs
  search: (query) => ipcRenderer.invoke('yt:search', query),
  suggestions: (query) => ipcRenderer.invoke('yt:suggestions', query),
  resolveStream: (videoId) => ipcRenderer.invoke('yt:stream', videoId),
  getRelated: (videoId) => ipcRenderer.invoke('yt:related', videoId),
  getLyrics: (title, artist, durationSec) =>
    ipcRenderer.invoke('yt:lyrics', { title, artist, durationSec }),

  // System & Updates
  openExternal: (url) => ipcRenderer.invoke('sys:openExternal', url),
  checkUpdate: () => ipcRenderer.invoke('sys:checkUpdate'),
  quit: () => ipcRenderer.invoke('sys:quit'),

  // Main -> Renderer events
  on: (channel, cb) => {
    const allowed = ['notch:toggle', 'media:key', 'settings:changed', 'window:edgeChanged'];
    if (!allowed.includes(channel)) return () => {};
    const handler = (_evt, payload) => cb(payload);
    ipcRenderer.on(channel, handler);
    return () => ipcRenderer.removeListener(channel, handler);
  },
});

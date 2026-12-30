'use strict';

const path = require('path');
const {
  app,
  BrowserWindow,
  ipcMain,
  screen,
  Tray,
  Menu,
  nativeImage,
  globalShortcut,
  dialog,
  shell,
} = require('electron');
const { Store } = require('./store');
const yt = require('./ytmusic');
const { StreamProxy } = require('./proxy');

const REPO = 'Saurabh1616/AUDNIX';
const EXPANDED_W = 348;
const EXPANDED_H = 472;
const NOTCH_THIN = 66;
const NOTCH_LONG = 188;
const NOTCH_LYRIC_LONG = 250;
const PAD = 16; // shadow margin inside transparent window

let mainWin = null;
let tray = null;
let store = null;
let proxy = null;
let isExpanded = false;
let dragState = null;

function getIconPath() {
  const ico = path.join(__dirname, '..', '..', 'assets', 'icons', 'icon.ico');
  const png = path.join(__dirname, '..', '..', 'assets', 'icons', 'icon.png');
  return process.platform === 'win32' ? ico : png;
}

function getTargetDisplay() {
  const displays = screen.getAllDisplays();
  const saved = store?.settings?.displayId;
  if (saved != null) {
    const found = displays.find((d) => d.id === saved);
    if (found) return found;
  }
  return screen.getPrimaryDisplay();
}

function computeBounds(expanded) {
  const display = getTargetDisplay();
  const area = display.workArea;
  const edge = store.settings.edge || 'right';
  const offset = Math.max(0.08, Math.min(0.92, Number(store.settings.edgeOffset ?? 0.42)));

  if (!expanded) {
    const lyric = Boolean(store.settings.showLyricsOnNotch);
    const longDim = lyric ? NOTCH_LYRIC_LONG : NOTCH_LONG;
    if (edge === 'top') {
      const w = longDim + PAD * 2;
      const h = NOTCH_THIN + PAD;
      const x = Math.round(area.x + (area.width - w) * offset);
      const y = area.y;
      return { x, y, width: w, height: h };
    }
    const w = NOTCH_THIN + PAD;
    const h = longDim + PAD * 2;
    const y = Math.round(area.y + (area.height - h) * offset);
    const x = edge === 'left' ? area.x : area.x + area.width - w;
    return { x, y, width: w, height: h };
  }

  const w = EXPANDED_W + PAD * 2;
  const h = EXPANDED_H + PAD * 2;
  if (edge === 'top') {
    const x = Math.round(
      Math.max(area.x, Math.min(area.x + area.width - w, area.x + (area.width - w) * offset))
    );
    return { x, y: area.y, width: w, height: h };
  }
  const y = Math.round(
    Math.max(area.y, Math.min(area.y + area.height - h, area.y + (area.height - h) * offset))
  );
  const x = edge === 'left' ? area.x : area.x + area.width - w;
  return { x, y, width: w, height: h };
}

function applyBounds(expanded, animate = false) {
  if (!mainWin || mainWin.isDestroyed()) return;
  isExpanded = expanded;
  const b = computeBounds(expanded);
  mainWin.setBounds(b, animate);
}

function createWindow() {
  const startExpanded = process.argv.includes('--dev') || process.argv.includes('--open');
  const bounds = computeBounds(startExpanded);
  isExpanded = startExpanded;

  mainWin = new BrowserWindow({
    ...bounds,
    frame: false,
    transparent: true,
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    hasShadow: false,
    show: false,
    roundedCorners: false,
    backgroundColor: '#00000000',
    icon: getIconPath(),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  mainWin.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  mainWin.setAlwaysOnTop(true, 'screen-saver');
  mainWin.loadFile(path.join(__dirname, '..', 'renderer', 'index.html'));

  mainWin.once('ready-to-show', () => {
    mainWin.show();
    if (process.argv.includes('--dev')) {
      mainWin.webContents.openDevTools({ mode: 'detach' });
    }
  });

  mainWin.on('closed', () => {
    mainWin = null;
  });
}

function createTray() {
  let img;
  try {
    img = nativeImage.createFromPath(getIconPath());
    if (process.platform === 'darwin') {
      img = img.resize({ width: 18, height: 18 });
    } else {
      img = img.resize({ width: 20, height: 20 });
    }
  } catch {
    img = nativeImage.createEmpty();
  }

  tray = new Tray(img);
  tray.setToolTip('AUDNIX — Edge Music Player');

  const rebuildMenu = () => {
    const edge = store.settings.edge;
    const menu = Menu.buildFromTemplate([
      {
        label: isExpanded ? 'Collapse notch' : 'Open AUDNIX',
        click: () => toggleExpanded(),
      },
      { type: 'separator' },
      {
        label: 'Dock edge',
        submenu: [
          { label: 'Right edge', type: 'radio', checked: edge === 'right', click: () => changeEdge('right') },
          { label: 'Top edge', type: 'radio', checked: edge === 'top', click: () => changeEdge('top') },
          { label: 'Left edge', type: 'radio', checked: edge === 'left', click: () => changeEdge('left') },
        ],
      },
      {
        label: 'Keep open (Pin)',
        type: 'checkbox',
        checked: Boolean(store.settings.pinOpen),
        click: (it) => {
          store.updateSettings({ pinOpen: it.checked });
          mainWin?.webContents.send('settings:changed', store.settings);
          if (it.checked) applyBounds(true);
        },
      },
      { type: 'separator' },
      {
        label: 'Play / Pause',
        click: () => mainWin?.webContents.send('media:key', 'playpause'),
      },
      {
        label: 'Next track',
        click: () => mainWin?.webContents.send('media:key', 'next'),
      },
      {
        label: 'Previous track',
        click: () => mainWin?.webContents.send('media:key', 'prev'),
      },
      { type: 'separator' },
      {
        label: 'GitHub Page',
        click: () => shell.openExternal('https://saurabh1616.github.io/AUDNIX/'),
      },
      {
        label: 'Quit AUDNIX',
        click: () => app.quit(),
      },
    ]);
    tray.setContextMenu(menu);
  };

  rebuildMenu();
  tray.on('click', () => toggleExpanded());
  tray.on('right-click', () => {
    rebuildMenu();
    tray.popUpContextMenu();
  });
}

function toggleExpanded() {
  if (!mainWin || mainWin.isDestroyed()) return;
  const next = !isExpanded;
  applyBounds(next);
  if (next) mainWin.focus();
  mainWin.webContents.send('notch:toggle', next);
}

function changeEdge(edge, offset) {
  const patch = { edge };
  if (typeof offset === 'number' && !Number.isNaN(offset)) {
    patch.edgeOffset = Math.max(0.08, Math.min(0.92, offset));
  }
  store.updateSettings(patch);
  applyBounds(isExpanded);
  mainWin?.webContents.send('window:edgeChanged', { edge: store.settings.edge, offset: store.settings.edgeOffset });
  mainWin?.webContents.send('settings:changed', store.settings);
}

function registerShortcuts() {
  globalShortcut.unregisterAll();
  const combo = store.settings.hotkeyToggle || 'CommandOrControl+Shift+A';
  try {
    globalShortcut.register(combo, () => toggleExpanded());
  } catch {
    // ignore invalid hotkey
  }
  // Hardware media keys
  const mediaMap = {
    MediaPlayPause: 'playpause',
    MediaNextTrack: 'next',
    MediaPreviousTrack: 'prev',
    MediaStop: 'stop',
  };
  for (const [key, action] of Object.entries(mediaMap)) {
    try {
      globalShortcut.register(key, () => mainWin?.webContents.send('media:key', action));
    } catch {
      // might be claimed by OS
    }
  }
}

function setupIPC() {
  ipcMain.handle('state:get', () => store.getAll());

  ipcMain.handle('settings:update', (_e, patch) => {
    const prevHotkey = store.settings.hotkeyToggle;
    const prevEdge = store.settings.edge;
    const prevOffset = store.settings.edgeOffset;
    const prevDisplay = store.settings.displayId;
    const prevLogin = store.settings.launchAtLogin;

    const updated = store.updateSettings(patch);

    if (updated.hotkeyToggle !== prevHotkey) registerShortcuts();
    if (updated.edge !== prevEdge || updated.edgeOffset !== prevOffset || updated.displayId !== prevDisplay) {
      applyBounds(isExpanded);
    }
    if (updated.launchAtLogin !== prevLogin) {
      try {
        app.setLoginItemSettings({ openAtLogin: Boolean(updated.launchAtLogin) });
      } catch {
        // unsupported on some Linux DEs
      }
    }
    return updated;
  });

  ipcMain.handle('library:save', (_e, lib) => store.saveLibrary(lib));
  ipcMain.handle('history:save', (_e, hist) => store.saveHistory(hist));
  ipcMain.handle('session:save', (_e, sess) => store.saveSession(sess));

  ipcMain.handle('library:export', async () => {
    const res = await dialog.showSaveDialog(mainWin, {
      title: 'Export AUDNIX Library',
      defaultPath: 'audnix-library.json',
      filters: [{ name: 'JSON', extensions: ['json'] }],
    });
    if (res.canceled || !res.filePath) return { ok: false };
    store.exportLibraryToFile(res.filePath);
    return { ok: true, path: res.filePath };
  });

  ipcMain.handle('library:import', async () => {
    const res = await dialog.showOpenDialog(mainWin, {
      title: 'Import AUDNIX Library',
      properties: ['openFile'],
      filters: [{ name: 'JSON', extensions: ['json'] }],
    });
    if (res.canceled || !res.filePaths[0]) return { ok: false };
    const lib = store.importLibraryFromFile(res.filePaths[0]);
    return { ok: true, library: lib };
  });

  ipcMain.handle('window:setExpanded', (_e, expanded) => {
    applyBounds(Boolean(expanded));
    return { expanded: isExpanded };
  });

  ipcMain.on('window:ignoreMouse', (_e, ignore) => {
    if (mainWin && !mainWin.isDestroyed()) {
      mainWin.setIgnoreMouseEvents(Boolean(ignore), { forward: true });
    }
  });

  ipcMain.handle('displays:list', () => {
    return screen.getAllDisplays().map((d, i) => ({
      id: d.id,
      label: d.label || `Display ${i + 1}`,
      width: d.bounds.width,
      height: d.bounds.height,
      primary: d.id === screen.getPrimaryDisplay().id,
    }));
  });

  ipcMain.handle('window:setEdge', (_e, { edge, offset }) => {
    changeEdge(edge, offset);
    return { edge: store.settings.edge, offset: store.settings.edgeOffset };
  });

  // Smooth drag-to-snap along Left, Top, or Right edge of any display
  ipcMain.on('window:dragStart', (_e, { screenX, screenY }) => {
    dragState = { startX: screenX, startY: screenY };
  });
  ipcMain.on('window:dragMove', (_e, { screenX, screenY }) => {
    if (!dragState) return;
    const display = screen.getDisplayNearestPoint({ x: screenX, y: screenY });
    const a = display.workArea;
    const relX = (screenX - a.x) / a.width;
    const relY = (screenY - a.y) / a.height;

    let edge = 'right';
    let offset = relY;
    if (relY < 0.14 && relX > 0.12 && relX < 0.88) {
      edge = 'top';
      offset = relX;
    } else if (relX < 0.5) {
      edge = 'left';
      offset = relY;
    } else {
      edge = 'right';
      offset = relY;
    }
    store.updateSettings({ displayId: display.id, edge, edgeOffset: Math.max(0.08, Math.min(0.92, offset)) });
    applyBounds(isExpanded);
    mainWin?.webContents.send('window:edgeChanged', { edge, offset });
  });
  ipcMain.on('window:dragEnd', () => {
    dragState = null;
  });

  // Music & lyrics IPC
  ipcMain.handle('yt:search', (_e, query) => yt.search(query));
  ipcMain.handle('yt:suggestions', (_e, query) => yt.getSuggestions(query));
  ipcMain.handle('yt:stream', async (_e, videoId) => {
    const info = await yt.resolveStream(videoId);
    const localUrl = proxy.register(info.url, info.mimeType);
    return { ...info, localUrl };
  });
  ipcMain.handle('yt:related', (_e, videoId) => yt.getRelated(videoId));
  ipcMain.handle('yt:lyrics', (_e, { title, artist, durationSec }) =>
    yt.getLyrics(title, artist, durationSec)
  );

  ipcMain.handle('sys:openExternal', (_e, url) => {
    if (typeof url === 'string' && /^https?:\/\//.test(url)) {
      shell.openExternal(url);
    }
  });

  ipcMain.handle('sys:checkUpdate', async () => {
    try {
      const res = await fetch(`https://api.github.com/repos/${REPO}/releases/latest`, {
        headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'AUDNIX' },
      });
      if (!res.ok) return { ok: false, current: app.getVersion() };
      const rel = await res.json();
      const latest = (rel.tag_name || '').replace(/^v/, '');
      return {
        ok: true,
        current: app.getVersion(),
        latest,
        hasUpdate: Boolean(latest && latest !== app.getVersion()),
        url: rel.html_url || `https://github.com/${REPO}/releases/latest`,
      };
    } catch {
      return { ok: false, current: app.getVersion() };
    }
  });

  ipcMain.handle('sys:quit', () => app.quit());
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWin) {
      applyBounds(true);
      mainWin.focus();
      mainWin.webContents.send('notch:toggle', true);
    }
  });

  app.whenReady().then(async () => {
    store = new Store();
    proxy = new StreamProxy();
    await proxy.start();
    setupIPC();
    createWindow();
    createTray();
    registerShortcuts();

    if (process.platform === 'darwin' && app.dock) {
      app.dock.hide();
    }

    screen.on('display-metrics-changed', () => applyBounds(isExpanded));
    screen.on('display-removed', () => applyBounds(isExpanded));
  });

  app.on('will-quit', () => {
    globalShortcut.unregisterAll();
    proxy?.stop();
  });

  app.on('window-all-closed', () => {
    // Keep alive in tray on macOS/Windows/Linux
  });
}

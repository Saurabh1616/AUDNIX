import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const rendererUrl = `file:///${path.join(root, 'src', 'renderer', 'index.html').replace(/\\/g, '/')}`;
const outDir = path.join(root, 'docs', 'assets');
const tmpDir = path.join(root, 'tmp-showcase');

fs.mkdirSync(outDir, { recursive: true });
fs.mkdirSync(tmpDir, { recursive: true });

const browser = [
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
].find((p) => fs.existsSync(p));

if (!browser) throw new Error('Chrome/Edge not found');

function shot(url, dest, width, height, transparent = true) {
  const args = [
    '--headless=new',
    '--disable-gpu',
    '--hide-scrollbars',
    '--allow-file-access-from-files',
    '--force-device-scale-factor=2',
    '--virtual-time-budget=2500',
    `--window-size=${width},${height}`,
    `--screenshot=${dest}`,
  ];
  if (transparent) args.push('--default-background-color=00000000');
  args.push(url);
  execFileSync(browser, args, { stdio: 'ignore' });
}

function writeHtmlAndShot(html, name, dest, width, height, transparent = false) {
  const file = path.join(tmpDir, name);
  fs.writeFileSync(file, html, 'utf8');
  shot(`file:///${file.replace(/\\/g, '/')}`, dest, width, height, transparent);
}

console.log('1/5 Capturing 6 individual AUDNIX player views...');
const views = [
  { file: 'audnix-now-playing.png', qs: 'mode=expanded&view=now&track=0&big=0&time=53&playing=1' },
  { file: 'audnix-big-cover.png', qs: 'mode=expanded&view=now&track=1&big=1&time=79&playing=1' },
  { file: 'audnix-lyrics.png', qs: 'mode=expanded&view=lyrics&track=2&time=36&playing=1' },
  { file: 'audnix-search.png', qs: 'mode=expanded&view=search&track=1&query=soren%20sky&playing=1' },
  { file: 'audnix-queue.png', qs: 'mode=expanded&view=queue&track=1&playing=1' },
  { file: 'audnix-library.png', qs: 'mode=expanded&view=library&track=1&playing=1' },
];

// On Windows headless Chrome, window-size must be slightly wider than device width;
// crop exact centered player frame with ffmpeg for razor-sharp, unclipped cards!
function shotPlayer(qs, dest) {
  const raw = path.join(tmpDir, 'raw-' + path.basename(dest));
  shot(`${rendererUrl}?${qs}`, raw, 540, 580, true);
  execFileSync('ffmpeg', ['-y', '-i', raw, '-vf', 'crop=760:1010:(iw-760)/2:(ih-1010)/2', dest], { stdio: 'ignore' });
}

for (const v of views) {
  shotPlayer(v.qs, path.join(outDir, v.file));
}

// Capture collapsed slim notches cleanly with roomy viewport and ffmpeg iw/ih edge crops
const nrRaw = path.join(tmpDir, 'raw-nr.png');
shot(`${rendererUrl}?mode=collapsed&edge=right&track=1&playing=1`, nrRaw, 540, 220, true);
execFileSync('ffmpeg', ['-y', '-i', nrRaw, '-vf', 'crop=84:268:iw-84:(ih-268)/2', path.join(tmpDir, 'notch-right.png')], { stdio: 'ignore' });

const nlRaw = path.join(tmpDir, 'raw-nl.png');
shot(`${rendererUrl}?mode=collapsed&edge=left&track=0&playing=1`, nlRaw, 540, 220, true);
execFileSync('ffmpeg', ['-y', '-i', nlRaw, '-vf', 'crop=84:268:0:(ih-268)/2', path.join(tmpDir, 'notch-left.png')], { stdio: 'ignore' });

const ntRaw = path.join(tmpDir, 'raw-nt.png');
shot(`${rendererUrl}?mode=collapsed&edge=top&track=2&time=36&playing=1`, ntRaw, 540, 180, true);
execFileSync('ffmpeg', ['-y', '-i', ntRaw, '-vf', 'crop=520:82:(iw-520)/2:0', path.join(tmpDir, 'notch-top.png')], { stdio: 'ignore' });

const wpUrl = `file:///${path.join(root, 'assets', 'wallpaper.jpg').replace(/\\/g, '/')}`;
const iconUrl = `file:///${path.join(root, 'assets', 'icons', 'icon.png').replace(/\\/g, '/')}`;
const assetUrl = (name) => `file:///${path.join(outDir, name).replace(/\\/g, '/')}`;
const tmpUrl = (name) => `file:///${path.join(tmpDir, name).replace(/\\/g, '/')}`;

console.log('2/5 Composing 6-view showcase grid (audnix-pages.png)...');
const pagesHtml = `<!doctype html><html><head><meta charset="utf-8"><style>
  *{box-sizing:border-box;margin:0;padding:0;}
  body{
    width:1280px;height:1120px;overflow:hidden;
    font-family:"Inter","Segoe UI Variable Display","Segoe UI",system-ui,sans-serif;
    background:
      radial-gradient(900px 560px at 14% 12%, rgba(217,122,43,0.22), transparent 62%),
      radial-gradient(880px 560px at 88% 82%, rgba(169,72,220,0.24), transparent 62%),
      #101018;
    color:#f6f4f0;
    display:grid;
    grid-template-columns:repeat(3,1fr);
    gap:26px 22px;
    padding:44px 42px 36px;
    align-items:center;
    justify-items:center;
  }
  .cell{display:flex;flex-direction:column;align-items:center;gap:14px;}
  .cell img{width:362px;height:auto;filter:drop-shadow(0 22px 40px rgba(0,0,0,0.52));}
  .lbl{font-size:21px;font-weight:750;letter-spacing:-0.02em;color:#f5ede0;}
</style></head><body>
  <div class="cell"><img src="${assetUrl('audnix-now-playing.png')}"><div class="lbl">Now playing</div></div>
  <div class="cell"><img src="${assetUrl('audnix-big-cover.png')}"><div class="lbl">Or a big cover</div></div>
  <div class="cell"><img src="${assetUrl('audnix-lyrics.png')}"><div class="lbl">Lyrics</div></div>
  <div class="cell"><img src="${assetUrl('audnix-search.png')}"><div class="lbl">Search</div></div>
  <div class="cell"><img src="${assetUrl('audnix-queue.png')}"><div class="lbl">Queue</div></div>
  <div class="cell"><img src="${assetUrl('audnix-library.png')}"><div class="lbl">Library</div></div>
</body></html>`;
writeHtmlAndShot(pagesHtml, 'pages.html', path.join(outDir, 'audnix-pages.png'), 1280, 1120, false);

console.log('3/5 Composing 3-edge docking showcase (audnix-sides.png)...');
const sidesHtml = `<!doctype html><html><head><meta charset="utf-8"><style>
  *{box-sizing:border-box;margin:0;padding:0;}
  body{
    width:1400px;height:780px;overflow:hidden;position:relative;
    background:#0c0c14;font-family:"Inter","Segoe UI Variable Display","Segoe UI",system-ui,sans-serif;
  }
  .bg{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;filter:brightness(0.84);}
  .edge-left{position:absolute;left:18px;top:138px;width:316px;filter:drop-shadow(0 20px 44px rgba(0,0,0,0.55));}
  .edge-top{position:absolute;left:50%;top:12px;transform:translateX(-50%);width:308px;filter:drop-shadow(0 18px 36px rgba(0,0,0,0.65));}
  .edge-right{position:absolute;right:18px;top:138px;width:316px;filter:drop-shadow(0 20px 44px rgba(0,0,0,0.55));}
  .center-badge{
    position:absolute;left:50%;top:46%;transform:translate(-50%,-50%);
    text-align:center;color:#fff;
    text-shadow:0 6px 24px rgba(0,0,0,0.55);
  }
  .center-badge h2{font-size:40px;font-weight:800;letter-spacing:-0.03em;margin-bottom:8px;}
  .center-badge p{font-size:17px;color:rgba(255,255,255,0.86);}
  .pill-row{display:flex;gap:10px;justify-content:center;margin-top:16px;}
  .pill{padding:7px 14px;border-radius:999px;background:rgba(12,12,20,0.56);backdrop-filter:blur(12px);border:1px solid rgba(255,255,255,0.18);font-size:13px;font-weight:600;}
</style></head><body>
  <img class="bg" src="${wpUrl}">
  <img class="edge-top" src="${tmpUrl('notch-top.png')}">
  <img class="edge-left" src="${assetUrl('audnix-now-playing.png')}">
  <img class="edge-right" src="${assetUrl('audnix-big-cover.png')}">
  <div class="center-badge">
    <h2>Left, Top, or Right.</h2>
    <p>Drag the notch to any edge of any monitor.</p>
    <div class="pill-row">
      <span class="pill">Left edge</span>
      <span class="pill">Top lyric ticker</span>
      <span class="pill">Right edge</span>
    </div>
  </div>
</body></html>`;
writeHtmlAndShot(sidesHtml, 'sides.html', path.join(outDir, 'audnix-sides.png'), 1400, 780, false);

console.log('4/5 Composing flagship hero banner (audnix-hero.png)...');
const heroHtml = `<!doctype html><html><head><meta charset="utf-8"><style>
  *{box-sizing:border-box;margin:0;padding:0;}
  body{
    width:1400px;height:780px;overflow:hidden;position:relative;
    font-family:"Inter","Segoe UI Variable Display","Segoe UI",system-ui,sans-serif;
    background:
      radial-gradient(920px 640px at 84% 24%, rgba(169,72,220,0.44), transparent 62%),
      radial-gradient(840px 580px at 18% 82%, rgba(229,122,61,0.34), transparent 64%),
      linear-gradient(135deg,#12121a 0%,#161321 55%,#1b1524 100%);
    color:#f6f1e9;
  }
  .left{position:absolute;left:74px;top:50%;transform:translateY(-50%);width:520px;}
  .logo-row{display:flex;align-items:center;gap:18px;margin-bottom:24px;}
  .logo-row img{width:88px;height:88px;border-radius:22px;box-shadow:0 16px 40px rgba(0,0,0,0.5);}
  h1{font-size:82px;font-weight:850;letter-spacing:-0.04em;line-height:0.96;background:linear-gradient(120deg,#ffffff 0%,#ffe1c2 55%,#d59aff 100%);-webkit-background-clip:text;background-clip:text;color:transparent;}
  .tagline{font-size:28px;font-weight:450;color:rgba(255,255,255,0.82);line-height:1.3;margin:18px 0 30px;}
  .pills{display:flex;gap:10px;flex-wrap:wrap;}
  .pill{padding:9px 16px;border-radius:999px;background:rgba(255,255,255,0.09);border:1px solid rgba(255,255,255,0.16);font-size:14.5px;font-weight:600;color:#f7eee2;}
  .by{margin-top:26px;font-size:14px;color:rgba(255,255,255,0.52);letter-spacing:0.01em;}
  .player-back{position:absolute;right:336px;top:128px;width:330px;opacity:0.96;transform:rotate(-3deg);filter:drop-shadow(0 28px 60px rgba(0,0,0,0.62));}
  .player-front{position:absolute;right:82px;top:116px;width:358px;filter:drop-shadow(0 32px 72px rgba(0,0,0,0.72));}
  .notch-edge{position:absolute;right:0;top:296px;width:54px;filter:drop-shadow(-8px 16px 28px rgba(0,0,0,0.65));}
</style></head><body>
  <div class="left">
    <div class="logo-row">
      <img src="${iconUrl}">
    </div>
    <h1>AUDNIX</h1>
    <p class="tagline">Your music, tucked into<br>the edge of your screen.</p>
    <div class="pills">
      <span class="pill">~5.8 MB · Rust</span>
      <span class="pill">Spotify Login</span>
      <span class="pill">Win · Mac · Linux</span>
    </div>
    <div class="by">v1.0.0 · Auto-updates · Online library · Crafted by Saurabh Rajpoot</div>
  </div>
  <img class="player-back" src="${assetUrl('audnix-lyrics.png')}">
  <img class="player-front" src="${assetUrl('audnix-now-playing.png')}">
  <img class="notch-edge" src="${tmpUrl('notch-right.png')}">
</body></html>`;
writeHtmlAndShot(heroHtml, 'hero.html', path.join(outDir, 'audnix-hero.png'), 1400, 780, false);

console.log('5/5 Generating smooth 1080p-style MP4 screen recording demo (audnix-demo.mp4)...');
const scenes = [
  { img: path.join(tmpDir, 'scene1.png'), title: 'Ultra-slim edge notch', sub: 'Hover or press Ctrl+Shift+A · Pin open anytime from the top bar', overlay: tmpUrl('notch-right.png'), cls: 'notch-pos', dur: 3 },
  { img: path.join(tmpDir, 'scene2.png'), title: 'Built with Tauri v2 + Rust', sub: 'Just ~5.8 MB on Windows with adaptive frosted-glass colors', overlay: assetUrl('audnix-now-playing.png'), cls: 'right-pos', dur: 3 },
  { img: path.join(tmpDir, 'scene3.png'), title: '1-click Spotify login & sync', sub: 'Live Queue, Like ♥, Search, and real Spotify per-app volume', overlay: assetUrl('audnix-big-cover.png'), cls: 'right-pos', dur: 3 },
  { img: path.join(tmpDir, 'scene4.png'), title: 'Zero-lag synced lyrics', sub: 'Beat-accurate lyrics on both the player and the top notch ticker', overlay: assetUrl('audnix-lyrics.png'), cls: 'right-pos', dur: 3 },
  { img: path.join(tmpDir, 'scene5.png'), title: 'Online library — no login', sub: 'Stream trending music & search YouTube Music directly inside AUDNIX', overlay: assetUrl('audnix-search.png'), cls: 'right-pos', dur: 3 },
  { img: path.join(tmpDir, 'scene6.png'), title: 'Queue, playlists & history', sub: 'Switch effortlessly between Spotify and built-in standalone mode', overlay: assetUrl('audnix-library.png'), cls: 'right-pos', dur: 3 },
  { img: path.join(tmpDir, 'scene7.png'), title: 'Auto-updates on every OS', sub: 'Windows · macOS · Linux — Free & MIT Open Source by Saurabh Rajpoot', overlay: iconUrl, cls: 'icon-pos', dur: 3 },
];

for (const sc of scenes) {
  const sHtml = `<!doctype html><html><head><meta charset="utf-8"><style>
    *{box-sizing:border-box;margin:0;padding:0;}
    body{width:1280px;height:720px;overflow:hidden;position:relative;font-family:"Inter","Segoe UI Variable Display","Segoe UI",system-ui,sans-serif;background:#090910;color:#fff;}
    .bg{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;filter:brightness(0.76) blur(1px);}
    .scrim{position:absolute;inset:0;background:linear-gradient(90deg,rgba(8,8,14,0.82) 0%,rgba(8,8,14,0.34) 55%,rgba(8,8,14,0.18) 100%);}
    .brand{position:absolute;left:64px;top:52px;display:flex;align-items:center;gap:12px;font-weight:800;font-size:20px;letter-spacing:0.04em;}
    .brand img{width:36px;height:36px;border-radius:10px;}
    .copy{position:absolute;left:64px;top:50%;transform:translateY(-44%);max-width:540px;}
    .kicker{font-family:ui-monospace,Consolas,monospace;font-size:13px;letter-spacing:0.12em;text-transform:uppercase;color:#ffb07c;margin-bottom:12px;}
    h1{font-size:48px;font-weight:800;letter-spacing:-0.03em;line-height:1.08;margin-bottom:14px;}
    p{font-size:20px;color:rgba(255,255,255,0.82);line-height:1.4;}
    .right-pos{position:absolute;right:56px;top:50%;transform:translateY(-50%);width:356px;filter:drop-shadow(0 28px 60px rgba(0,0,0,0.68));}
    .notch-pos{position:absolute;right:0;top:50%;transform:translateY(-50%);width:106px;filter:drop-shadow(-10px 20px 36px rgba(0,0,0,0.68));}
    .icon-pos{position:absolute;right:150px;top:50%;transform:translateY(-50%);width:220px;border-radius:48px;filter:drop-shadow(0 28px 60px rgba(0,0,0,0.72));}
  </style></head><body>
    <img class="bg" src="${wpUrl}">
    <div class="scrim"></div>
    <div class="brand"><img src="${iconUrl}"><span>AUDNIX</span></div>
    <div class="copy">
      <div class="kicker">AUDNIX · Edge Music Player</div>
      <h1>${sc.title}</h1>
      <p>${sc.sub}</p>
    </div>
    <img class="${sc.cls}" src="${sc.overlay}">
  </body></html>`;
  writeHtmlAndShot(sHtml, path.basename(sc.img, '.png') + '.html', sc.img, 1280, 720, false);
}

// Stitch smooth crossfading MP4 using ffmpeg
const mp4Path = path.join(outDir, 'audnix-demo.mp4');
const inputs = scenes.flatMap((s) => ['-loop', '1', '-t', String(s.dur), '-i', s.img]);
const f = 0.55; // crossfade duration
const filterParts = [];
let prev = '0:v';
for (let i = 1; i < scenes.length; i++) {
  const offset = scenes.slice(0, i).reduce((acc, s) => acc + s.dur, 0) - i * f;
  const outLabel = i === scenes.length - 1 ? 'vout' : `v${i}`;
  filterParts.push(`[${prev}][${i}:v]xfade=transition=fade:duration=${f}:offset=${offset.toFixed(2)}[${outLabel}]`);
  prev = outLabel;
}
// Normalize pixel format & resolution cleanly
const filter = filterParts.join(';') + ';[vout]scale=1280:720,format=yuv420p[final]';

execFileSync(
  'ffmpeg',
  [
    '-y',
    ...inputs,
    '-filter_complex', filter,
    '-map', '[final]',
    '-r', '30',
    '-c:v', 'libx264',
    '-preset', 'medium',
    '-crf', '21',
    '-movflags', '+faststart',
    mp4Path,
  ],
  { stdio: 'ignore' }
);

// Clean temporary files
fs.rmSync(tmpDir, { recursive: true, force: true });
console.log('DONE! Generated showcase images & audnix-demo.mp4 in docs/assets/');

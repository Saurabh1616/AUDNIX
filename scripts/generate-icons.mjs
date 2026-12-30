import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const svgPath = path.join(root, 'assets', 'icons', 'icon.svg');
const installerSvgPath = path.join(root, 'assets', 'icons', 'installer.svg');
const outPng512 = path.join(root, 'assets', 'icons', 'icon.png');
const outPng256 = path.join(root, 'assets', 'icons', 'icon-256.png');
const outIco = path.join(root, 'assets', 'icons', 'icon.ico');
const outInstallerIco = path.join(root, 'assets', 'icons', 'installer.ico');
const outInstallerPng = path.join(root, 'assets', 'icons', 'installer.png');
const outDocsIcon = path.join(root, 'docs', 'images', 'icon.png');
const tauriIconsDir = path.join(root, 'src-tauri', 'icons');
const tmpDir = path.join(root, 'tmp-icons');

fs.mkdirSync(tmpDir, { recursive: true });
fs.mkdirSync(tauriIconsDir, { recursive: true });

const browser = [
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
].find((p) => fs.existsSync(p));

if (!browser) throw new Error('No Chromium/Chrome/Edge browser found.');

function renderSvgSize(srcSvg, size, dest) {
  const svgContent = fs.readFileSync(srcSvg, 'utf8');
  const html = `<!doctype html><html><body style="margin:0;padding:0;background:transparent;overflow:hidden;">${svgContent.replace(/width="512"\s+height="512"/, `width="${size}" height="${size}" style="display:block;"`)}</body></html>`;
  const tmpHtml = path.join(tmpDir, `render-${size}.html`);
  fs.writeFileSync(tmpHtml, html, 'utf8');

  // Render at roomy viewport then crop exact top-left size so Windows headless Chrome never pads
  const raw = path.join(tmpDir, `raw-${size}.png`);
  const vw = Math.max(520, size);
  const vh = Math.max(520, size);
  execFileSync(
    browser,
    [
      '--headless=new',
      '--disable-gpu',
      '--hide-scrollbars',
      '--default-background-color=00000000',
      `--window-size=${vw},${vh}`,
      `--screenshot=${raw}`,
      `file:///${tmpHtml.replace(/\\/g, '/')}`,
    ],
    { stdio: 'ignore' }
  );
  execFileSync('ffmpeg', ['-y', '-i', raw, '-vf', `crop=${size}:${size}:0:0`, dest], { stdio: 'ignore' });
}

// Multi-resolution PNG-in-ICO builder (16, 32, 48, 64, 128, 256) for razor-sharp Windows Explorer & NSIS icons!
function writeMultiIco(pngFiles, dest) {
  const count = pngFiles.length;
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(count, 4);

  const entries = [];
  const dataBuffers = [];
  let offset = 6 + count * 16;

  for (const { size, file } of pngFiles) {
    const buf = fs.readFileSync(file);
    const entry = Buffer.alloc(16);
    entry.writeUInt8(size >= 256 ? 0 : size, 0);
    entry.writeUInt8(size >= 256 ? 0 : size, 1);
    entry.writeUInt8(0, 2);
    entry.writeUInt8(0, 3);
    entry.writeUInt16LE(1, 4);
    entry.writeUInt16LE(32, 6);
    entry.writeUInt32LE(buf.length, 8);
    entry.writeUInt32LE(offset, 12);
    entries.push(entry);
    dataBuffers.push(buf);
    offset += buf.length;
  }
  fs.writeFileSync(dest, Buffer.concat([header, ...entries, ...dataBuffers]));
}

try {
  const sizes = [16, 32, 48, 64, 128, 256];

  // App icon (multi-size)
  const appFrames = sizes.map((sz) => {
    const f = path.join(tmpDir, `app-${sz}.png`);
    renderSvgSize(svgPath, sz, f);
    return { size: sz, file: f };
  });
  renderSvgSize(svgPath, 512, outPng512);
  fs.copyFileSync(path.join(tmpDir, 'app-256.png'), outPng256);
  fs.copyFileSync(outPng512, outDocsIcon);
  writeMultiIco(appFrames, outIco);

  // Premium installer icon (multi-size)
  const instFrames = sizes.map((sz) => {
    const f = path.join(tmpDir, `inst-${sz}.png`);
    renderSvgSize(installerSvgPath, sz, f);
    return { size: sz, file: f };
  });
  renderSvgSize(installerSvgPath, 512, outInstallerPng);
  writeMultiIco(instFrames, outInstallerIco);

  // Sync into src-tauri/icons/
  fs.copyFileSync(outPng512, path.join(tauriIconsDir, 'icon.png'));
  fs.copyFileSync(outIco, path.join(tauriIconsDir, 'icon.ico'));
  fs.copyFileSync(outInstallerIco, path.join(tauriIconsDir, 'installer.ico'));
  fs.copyFileSync(path.join(tmpDir, 'app-32.png'), path.join(tauriIconsDir, '32x32.png'));
  fs.copyFileSync(path.join(tmpDir, 'app-128.png'), path.join(tauriIconsDir, '128x128.png'));
  fs.copyFileSync(path.join(tmpDir, 'app-256.png'), path.join(tauriIconsDir, '128x128@2x.png'));

  console.log('Generated crisp multi-size app & installer icons!');
} finally {
  fs.rmSync(tmpDir, { recursive: true, force: true });
}

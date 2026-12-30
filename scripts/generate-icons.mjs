import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const svgPath = path.join(root, 'assets', 'icons', 'icon.svg');
const outPng512 = path.join(root, 'assets', 'icons', 'icon.png');
const outPng256 = path.join(root, 'assets', 'icons', 'icon-256.png');
const outIco = path.join(root, 'assets', 'icons', 'icon.ico');
const outDocsIcon = path.join(root, 'docs', 'images', 'icon.png');

const chromeCandidates = [
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
];

const browser = chromeCandidates.find((p) => fs.existsSync(p));
if (!browser) {
  throw new Error('No Chromium/Chrome/Edge browser found for icon rendering.');
}

const svgContent = fs.readFileSync(svgPath, 'utf8');
const html = `<!doctype html><html><body style="margin:0;padding:0;background:transparent;overflow:hidden;">${svgContent.replace('width="512" height="512"', 'width="100%" height="100%" style="display:block;"')}</body></html>`;
const tmpHtml = path.join(root, 'tmp-icon.html');
fs.writeFileSync(tmpHtml, html, 'utf8');

const renderSize = (size, dest) => {
  execFileSync(
    browser,
    [
      '--headless=new',
      '--disable-gpu',
      '--hide-scrollbars',
      '--default-background-color=00000000',
      `--window-size=${size},${size}`,
      `--screenshot=${dest}`,
      `file:///${tmpHtml.replace(/\\/g, '/')}`,
    ],
    { stdio: 'ignore' }
  );
};

// Build a clean ICO container embedding PNG (supported on Windows Vista+)
function writeIcoFromPng(pngBuf, dest, size = 256) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // ICO type
  header.writeUInt16LE(1, 4); // 1 image

  const entry = Buffer.alloc(16);
  entry.writeUInt8(size >= 256 ? 0 : size, 0);
  entry.writeUInt8(size >= 256 ? 0 : size, 1);
  entry.writeUInt8(0, 2);
  entry.writeUInt8(0, 3);
  entry.writeUInt16LE(1, 4); // color planes
  entry.writeUInt16LE(32, 6); // bpp
  entry.writeUInt32LE(pngBuf.length, 8);
  entry.writeUInt32LE(22, 12); // offset after header+entry

  fs.writeFileSync(dest, Buffer.concat([header, entry, pngBuf]));
}

try {
  renderSize(512, outPng512);
  renderSize(256, outPng256);
  fs.copyFileSync(outPng512, outDocsIcon);
  writeIcoFromPng(fs.readFileSync(outPng256), outIco, 256);
  console.log('Generated icons:', { outPng512, outPng256, outIco, outDocsIcon });
} finally {
  if (fs.existsSync(tmpHtml)) fs.unlinkSync(tmpHtml);
}

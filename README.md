<div align="center">

<img src="docs/images/icon.png" width="108" alt="AUDNIX icon">

<h1>AUDNIX</h1>

<p><b>A minimal frosted-glass music player that lives at the edge of your screen.</b><br>
Hover the notch, search any song, follow synced lyrics, and get back to work. Free, open source, no account.</p>

<p>
<a href="https://github.com/Saurabh1616/AUDNIX/releases/latest"><img src="https://img.shields.io/github/v/release/Saurabh1616/AUDNIX?color=e57a3d&label=release" alt="Latest release"></a>
<img src="https://img.shields.io/badge/Windows-10%20%2F%2011-e57a3d" alt="Windows 10/11">
<img src="https://img.shields.io/badge/macOS-11%2B-a855f7" alt="macOS 11+">
<img src="https://img.shields.io/badge/Linux-AppImage%20%7C%20deb-38bdf8" alt="Linux">
<a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-38c172" alt="MIT license"></a>
<a href="#support-development"><img src="https://img.shields.io/badge/Sponsor-UPI%20%7C%20GitHub-ea4aaa?logo=githubsponsors&logoColor=white" alt="Sponsor"></a>
</p>

<p>
<a href="https://saurabh1616.github.io/AUDNIX/"><b>Website &amp; Live Demo</b></a> ·
<a href="https://github.com/Saurabh1616/AUDNIX/releases/latest/download/AUDNIX-win-x64-Setup.exe"><b>Windows</b></a> ·
<a href="https://github.com/Saurabh1616/AUDNIX/releases/latest/download/AUDNIX-mac-arm64.dmg"><b>macOS</b></a> ·
<a href="https://github.com/Saurabh1616/AUDNIX/releases/latest/download/AUDNIX-linux-x86_64.AppImage"><b>Linux</b></a> ·
<a href="#features">Features</a> ·
<a href="#support-development">Sponsor</a>
</p>

<img src="docs/assets/audnix-hero.png" width="880" alt="AUDNIX edge-notch music player showcase">

<p><sub>▶ <a href="https://saurabh1616.github.io/AUDNIX/#demo"><b>Watch the demo video</b></a> · or open <a href="docs/assets/audnix-demo.mp4">audnix-demo.mp4</a></sub></p>

</div>

## Put it on any side

<div align="center">
<img src="docs/assets/audnix-sides.png" width="880" alt="AUDNIX docked on the left, top, and right edges of your screen">
</div>

## All six views

<div align="center">
<img src="docs/assets/audnix-pages.png" width="880" alt="Now Playing, Big Cover, Synced Lyrics, Search, Queue, and Library views">
</div>

## Features

| | |
|---|---|
| **Adaptive frosted glass** | Dynamically tints the player glass, seek track, and live spectrum bars to match each album cover — or choose a custom accent swatch |
| **Big Cover mode** | Click any album cover to expand it edge-to-edge behind soft translucent gradients |
| **Synced lyrics** | Time-aligned lyrics via LRCLIB with smooth auto-scroll, click-to-seek, and optional top-notch lyric ticker |
| **Search & links** | Search songs, artists, and albums with live type-ahead suggestions — or paste YouTube / YouTube Music links directly |
| **Queue & auto-fill** | Drag to reorder your upcoming queue, remove tracks, and keep listening with automatic similar-song radio |
| **Local library** | Liked songs, saved artists, custom playlists, and play history stored locally as JSON with `.bak` recovery and export/import |
| **Dock anywhere** | Drag the notch to the **left**, **top**, or **right** edge of any monitor |
| **Audio polish** | Volume normalization, crossfade selector, audio output switcher, and fade-out sleep timer |
| **Cross-platform** | Built cleanly with Electron for **Windows**, **macOS**, and **Linux** with tray controls, global shortcut (`Ctrl/Cmd+Shift+A`), and media keys |

## Install

Visit **[saurabh1616.github.io/AUDNIX](https://saurabh1616.github.io/AUDNIX/)** for automatic OS detection, or grab your build directly:

### Windows (10 / 11)
- **x64 Installer (recommended):** [AUDNIX-win-x64-Setup.exe](https://github.com/Saurabh1616/AUDNIX/releases/latest/download/AUDNIX-win-x64-Setup.exe) (90.9 MB)
- **x64 Portable:** [AUDNIX-win-x64.exe](https://github.com/Saurabh1616/AUDNIX/releases/latest/download/AUDNIX-win-x64.exe) (83.7 MB)
- **ARM64 (Snapdragon):** [AUDNIX-win-arm64-Setup.exe](https://github.com/Saurabh1616/AUDNIX/releases/latest/download/AUDNIX-win-arm64-Setup.exe) · [Portable](https://github.com/Saurabh1616/AUDNIX/releases/latest/download/AUDNIX-win-arm64.exe)
- Because community builds aren't code-signed yet, click **More info › Run anyway** if SmartScreen prompts.

### macOS (11+, Apple Silicon & Intel)
- **Apple Silicon (M1–M4):** [AUDNIX-mac-arm64.dmg](https://github.com/Saurabh1616/AUDNIX/releases/latest/download/AUDNIX-mac-arm64.dmg) (106.7 MB) · [ZIP](https://github.com/Saurabh1616/AUDNIX/releases/latest/download/AUDNIX-mac-arm64.zip)
- **Intel Mac:** [AUDNIX-mac-x64.dmg](https://github.com/Saurabh1616/AUDNIX/releases/latest/download/AUDNIX-mac-x64.dmg) (110.9 MB) · [ZIP](https://github.com/Saurabh1616/AUDNIX/releases/latest/download/AUDNIX-mac-x64.zip)
- On first launch, open **System Settings › Privacy & Security** and click **Open Anyway**.

### Linux
- **Universal AppImage:** [AUDNIX-linux-x86_64.AppImage](https://github.com/Saurabh1616/AUDNIX/releases/latest/download/AUDNIX-linux-x86_64.AppImage) (111.2 MB) — `chmod +x` and run
- **Debian / Ubuntu:** [AUDNIX-linux-amd64.deb](https://github.com/Saurabh1616/AUDNIX/releases/latest/download/AUDNIX-linux-amd64.deb) (88.4 MB) — `sudo dpkg -i AUDNIX-linux-amd64.deb`
- **Portable archive:** [AUDNIX-linux-x64.tar.gz](https://github.com/Saurabh1616/AUDNIX/releases/latest/download/AUDNIX-linux-x64.tar.gz) (105.4 MB)
- **Verify downloads:** [SHA256SUMS.txt](https://github.com/Saurabh1616/AUDNIX/releases/latest/download/SHA256SUMS.txt) · [All Releases](https://github.com/Saurabh1616/AUDNIX/releases)

## Build from source

Requires [Node.js 20+](https://nodejs.org/).

```bash
git clone https://github.com/Saurabh1616/AUDNIX.git
cd AUDNIX
npm install
npm start        # Run AUDNIX
npm run demo     # Run with built-in demo catalog
npm run check    # Syntax-check all modules
```

Package installers for your platform:

```bash
npm run build:win    # Windows (.exe NSIS + portable)
npm run build:mac    # macOS (.dmg + .zip)
npm run build:linux  # Linux (.AppImage + .deb + .tar.gz)
```

Every git tag matching `v*` triggers [GitHub Actions](.github/workflows/release.yml) to build Windows, macOS, and Linux binaries plus `SHA256SUMS.txt` automatically.

## Keyboard shortcuts

| Shortcut | Action |
|---|---|
| `Ctrl + Shift + A` / `Cmd + Shift + A` | Toggle expand / collapse from anywhere |
| `Space` | Play / Pause (when player focused) |
| `←` / `→` | Seek backward / forward 5s |
| Hardware media keys | Play/Pause, Next, Previous, Stop |

## Project structure

```
src/
├── main/
│   ├── main.js          # Transparent always-on-top edge window, tray, docking, shortcuts
│   ├── preload.js       # Secure contextBridge IPC layer
│   ├── store.js         # Persistent local JSON storage with backup & export/import
│   ├── ytmusic.js       # InnerTube search, metadata, stream resolver & LRCLIB lyrics
│   └── proxy.js         # Loopback HTTP Range streaming proxy (nothing saved to disk)
└── renderer/
    ├── index.html       # 6-view frosted glass player + collapsed edge notch
    ├── styles/main.css  # Dynamic glass morphism, sliders, lyrics mask & notch geometry
    └── js/
        ├── app.js       # State manager, navigation, drag queue, playlists & options
        ├── audio.js     # Web Audio API engine, 5-band analyser, loudness normalization
        ├── color.js     # Adaptive cover color extraction & glass gradient theming
        └── demo-data.js # Original built-in demo catalog & lyrics
```

## Privacy

- **Zero accounts, zero telemetry, zero ads.**
- Library, settings, history, and session are stored locally in your OS user-data directory (`%APPDATA%\AUDNIX` on Windows, `~/Library/Application Support/AUDNIX` on macOS, `~/.config/AUDNIX` on Linux).
- Streams flow directly through an in-memory local loopback proxy and are never written to disk.

## Support development

AUDNIX is free and open source under the MIT License. If you enjoy using it, you can support ongoing development directly:

- **UPI (India · 0% fee):** `dinosaur08@slc` — or scan below ([support page](https://saurabh1616.github.io/AUDNIX/#support))
- **GitHub Sponsors:** [github.com/sponsors/Saurabh1616](https://github.com/sponsors/Saurabh1616)

<p align="center"><img src="docs/images/upi-qr.png" width="152" alt="UPI QR code for dinosaur08@slc"></p>

## Author

Built by **Saurabh Rajpoot** ([@Saurabh1616](https://github.com/Saurabh1616)) · [sprsaurabh4444@gmail.com](mailto:sprsaurabh4444@gmail.com)

Also check out **[Amplura for Windows](https://saurabh1616.github.io/Amplura-Windows/)** — lightweight per-app audio mixer, EQ & earbud controls in Rust.

## Disclaimer

AUDNIX is an independent open-source project and is not affiliated with or endorsed by Google or YouTube. Please respect the terms of service of any streaming source you connect to.

## License

[MIT](LICENSE) © 2026 Saurabh Rajpoot

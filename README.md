<div align="center">

<img src="docs/images/icon.png" width="108" alt="AUDNIX icon">

<h1>AUDNIX</h1>

<p><b>An ultra-lightweight (~5.8 MB) frosted-glass sidetouch edge music player built with Tauri v2 + Rust.</b><br>
Hover the slim notch on any screen edge for live Spotify sync, zero-lag synced lyrics, and online streaming without login. Free and open source.</p>

<p>
<a href="https://github.com/Saurabh1616/AUDNIX/releases/latest"><img src="https://img.shields.io/github/v/release/Saurabh1616/AUDNIX?color=e57a3d&label=release" alt="Latest release"></a>
<img src="https://img.shields.io/badge/Tauri%20v2-Rust-orange" alt="Tauri v2 + Rust">
<img src="https://img.shields.io/badge/Windows-10%20%2F%2011-e57a3d" alt="Windows 10/11">
<img src="https://img.shields.io/badge/macOS-11%2B%20(Apple%20Silicon)-a855f7" alt="macOS 11+">
<img src="https://img.shields.io/badge/Linux-deb%20%7C%20AppImage-38bdf8" alt="Linux">
<a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-38c172" alt="MIT license"></a>
<a href="#support-development"><img src="https://img.shields.io/badge/Sponsor-UPI%20%7C%20GitHub-ea4aaa?logo=githubsponsors&logoColor=white" alt="Sponsor"></a>
</p>

<p>
<a href="https://saurabh1616.github.io/AUDNIX/"><b>Website &amp; Live Demo</b></a> ·
<a href="https://github.com/Saurabh1616/AUDNIX/releases/latest/download/AUDNIX_2.3.0_x64-setup.exe"><b>Windows (5.8 MB)</b></a> ·
<a href="https://github.com/Saurabh1616/AUDNIX/releases/latest/download/AUDNIX_2.3.0_aarch64.dmg"><b>macOS (6.7 MB)</b></a> ·
<a href="https://github.com/Saurabh1616/AUDNIX/releases/latest/download/AUDNIX_2.3.0_amd64.deb"><b>Linux (7.0 MB)</b></a> ·
<a href="#features">Features</a> ·
<a href="#whats-new-in-v220">Changelog</a> ·
<a href="#support-development">Sponsor</a>
</p>

<img src="docs/assets/audnix-hero.png" width="880" alt="AUDNIX sidetouch edge-notch music player showcase">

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
| **Sidetouch edge notch** | Ultra-slim halo-free notch tucked flush against the **left**, **top**, or **right** edge of any monitor — hover to expand, drag to dock anywhere |
| **Adaptive frosted glass** | Dynamically tints the player glass, seek track, and live spectrum bars to match each album cover — or choose a custom accent swatch |
| **Big Cover mode** | Click any album cover to expand it edge-to-edge behind soft translucent gradients |
| **Zero-lag synced lyrics** | Time-aligned lyrics via LRCLIB with smooth interpolation, auto-scroll, click-to-seek, and optional top-notch lyric ticker |
| **Live Spotify sync & PKCE** | Syncs with running Spotify / OS media playback with real Spotify volume control, plus optional PKCE login for Queue, Like, and Search |
| **Online streaming & search** | Built-in search with live type-ahead suggestions and no-login streaming via YouTube Music / InnerTube (paste track links directly too) |
| **Queue & auto-fill** | Drag to reorder your upcoming queue, remove tracks, and keep listening with automatic similar-song radio |
| **Local library** | Liked songs, saved artists, custom playlists, and play history stored locally as JSON with automatic `.bak` recovery |
| **Pin mode & auto-updates** | One-click **Pin open** button right on the top bar, plus an in-app update popup that downloads and launches the latest installer |
| **Audio polish** | Volume normalization, crossfade selector, audio output switcher, and fade-out sleep timer |
| **Tauri v2 + Rust** | Tiny native installers (~5.8 MB Windows, ~6.7 MB macOS, ~7.0 MB Linux) with system tray controls, global shortcut (`Ctrl/Cmd+Shift+A`), autostart, and media keys |

## What's new in v2.2.0

- **Main-bar Pin button** — keep the player open without opening the settings popover.
- **In-app Auto-Update popup & installer** — detects newer GitHub Releases, downloads the matching asset, and installs automatically (silent NSIS upgrade on Windows).
- **Cleaner Spotify login** — dedicated **Log in with Spotify** button with collapsible Client ID configuration (`http://127.0.0.1:43821/callback`).
- **Streamlined local storage** — removed redundant manual import/export dialogs while keeping automatic `.bak` backup recovery.
- Includes all **v2.0 / v2.1** upgrades: Tauri v2 + Rust migration (~94% smaller installers), halo-free slim notch, zero-lag lyrics sync, real Spotify volume control, and PKCE Queue/Like/Search.

## Install

Visit **[saurabh1616.github.io/AUDNIX](https://saurabh1616.github.io/AUDNIX/)** for automatic OS detection, or grab your build directly:

### Windows (10 / 11, x64)
- **Installer (recommended):** [AUDNIX_2.3.0_x64-setup.exe](https://github.com/Saurabh1616/AUDNIX/releases/latest/download/AUDNIX_2.3.0_x64-setup.exe) (**5.8 MB**)
- **MSI Installer:** [AUDNIX_2.3.0_x64_en-US.msi](https://github.com/Saurabh1616/AUDNIX/releases/latest/download/AUDNIX_2.3.0_x64_en-US.msi) (6.6 MB)
- **Portable:** [AUDNIX-win-portable.exe](https://github.com/Saurabh1616/AUDNIX/releases/latest/download/AUDNIX-win-portable.exe) (9.6 MB)
- Because community builds aren't code-signed yet, click **More info › Run anyway** if SmartScreen prompts.

### macOS (11+, Apple Silicon)
- **Apple Silicon DMG:** [AUDNIX_2.3.0_aarch64.dmg](https://github.com/Saurabh1616/AUDNIX/releases/latest/download/AUDNIX_2.3.0_aarch64.dmg) (**6.7 MB**)
- On first launch, open **System Settings › Privacy & Security** and click **Open Anyway**.

### Linux (amd64)
- **Debian / Ubuntu:** [AUDNIX_2.3.0_amd64.deb](https://github.com/Saurabh1616/AUDNIX/releases/latest/download/AUDNIX_2.3.0_amd64.deb) (**7.0 MB**) — `sudo dpkg -i AUDNIX_2.3.0_amd64.deb`
- **Universal AppImage:** [AUDNIX_2.3.0_amd64.AppImage](https://github.com/Saurabh1616/AUDNIX/releases/latest/download/AUDNIX_2.3.0_amd64.AppImage) (81.7 MB) — `chmod +x` and run
- **Verify downloads:** [SHA256SUMS.txt](https://github.com/Saurabh1616/AUDNIX/releases/latest/download/SHA256SUMS.txt) · [All Releases](https://github.com/Saurabh1616/AUDNIX/releases)

## Build from source

Requires [Rust (stable)](https://rustup.rs/), [Node.js 20+](https://nodejs.org/), and the [Tauri v2 CLI](https://v2.tauri.app/start/prerequisites/) (`cargo install tauri-cli --version "^2" --locked`).

On Ubuntu/Debian, install the system libraries first:

```bash
sudo apt-get install -y libwebkit2gtk-4.1-dev libappindicator3-dev librsvg2-dev patchelf libssl-dev pkg-config playerctl
```

Then clone and run:

```bash
git clone https://github.com/Saurabh1616/AUDNIX.git
cd AUDNIX
npm install
npm run check    # Syntax-check all frontend JS modules
npm run dev      # Run AUDNIX in development mode (cargo tauri dev)
npm run build    # Build native release installers (cargo tauri build)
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
src-tauri/
├── Cargo.toml           # Tauri v2 + Rust dependencies & size-optimized release profile
├── tauri.conf.json      # Transparent frameless window & bundle config
└── src/
    ├── main.rs          # Binary entrypoint
    ├── lib.rs           # Window docking, tray icon, global shortcut, updater & IPC commands
    ├── media_sync.rs    # OS media session & real Spotify per-app volume control
    ├── spotify_api.rs   # Spotify OAuth PKCE client (Queue, Like, Search, Play URI)
    ├── ytmusic.rs       # InnerTube search, metadata, stream resolver & LRCLIB lyrics
    ├── proxy.rs         # In-memory loopback HTTP Range streaming proxy
    └── store.rs         # Local JSON storage with automatic .bak backup recovery

src/renderer/
├── index.html           # 6-view frosted glass player, edge notch, update modal & popovers
├── styles/main.css      # Halo-free glass morphism, sliders, lyrics mask & notch geometry
└── js/
    ├── bridge.js        # Tauri invoke/event IPC bridge
    ├── app.js           # State manager, navigation, Spotify sync, pin mode & drag queue
    ├── audio.js         # Web Audio API engine, spectrum analyser & loudness normalization
    ├── color.js         # Adaptive cover color extraction & glass gradient theming
    └── demo-data.js     # Built-in demo catalog & lyrics
```

## Privacy

- **Zero accounts required, zero telemetry, zero ads.**
- Library, settings, history, and session are stored locally in your OS data directory (`%APPDATA%\AUDNIX\data` on Windows, `~/Library/Application Support/AUDNIX/data` on macOS, `~/.local/share/AUDNIX/data` on Linux) with automatic `.bak` backups.
- Optional Spotify PKCE login communicates directly between your device and Spotify (`http://127.0.0.1:43821/callback`) using your own Client ID.
- Audio streams flow directly through an in-memory local loopback proxy and are never written to disk.

## Support development

AUDNIX is free and open source under the MIT License. If you enjoy using it, you can support ongoing development directly:

- **UPI (India · 0% fee):** `dinosaur08@slc` — or scan below ([support page](https://saurabh1616.github.io/AUDNIX/#support))
- **GitHub Sponsors:** [github.com/sponsors/Saurabh1616](https://github.com/sponsors/Saurabh1616)

<p align="center"><img src="docs/images/upi-qr.png" width="152" alt="UPI QR code for dinosaur08@slc"></p>

## Author

Built by **Saurabh Rajpoot** ([@Saurabh1616](https://github.com/Saurabh1616)) · [sprsaurabh4444@gmail.com](mailto:sprsaurabh4444@gmail.com)

Also check out **[Amplura for Windows](https://saurabh1616.github.io/Amplura-Windows/)** — lightweight per-app audio mixer, EQ & earbud controls in Rust.

## Disclaimer

AUDNIX is an independent open-source project and is not affiliated with or endorsed by Spotify, Google, or YouTube. Please respect the terms of service of any streaming source you connect to.

## License

[MIT](LICENSE) © 2026 Saurabh Rajpoot

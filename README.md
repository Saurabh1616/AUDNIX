<div align="center">

<img src="docs/images/icon.png" width="108" alt="AUDNIX icon">

<h1>AUDNIX</h1>

<p><b>Ultra-lightweight frosted-glass music player at the edge of your screen (~5.8 MB).</b><br>
Use it as a <b>standalone online player</b> with zero login — or click <b>Log in with Spotify</b> to sync live Queue, Likes, Search, volume &amp; beat-accurate lyrics.</p>

<p>
<a href="https://github.com/Saurabh1616/AUDNIX/releases/latest"><img src="https://img.shields.io/github/v/release/Saurabh1616/AUDNIX?color=e57a3d&label=release" alt="Latest release"></a>
<img src="https://img.shields.io/badge/Windows-5.8%20MB-e57a3d" alt="Windows 5.8 MB">
<img src="https://img.shields.io/badge/macOS-6.7%20MB-a855f7" alt="macOS 6.7 MB">
<img src="https://img.shields.io/badge/Linux-7.0%20MB-38bdf8" alt="Linux 7.0 MB">
<img src="https://img.shields.io/badge/Tauri%20v2-Rust-f59e0b" alt="Tauri v2 + Rust">
<a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-38c172" alt="MIT license"></a>
<a href="#support-development"><img src="https://img.shields.io/badge/Sponsor-UPI%20%7C%20PayPal%20%7C%20GitHub-ea4aaa?logo=githubsponsors&logoColor=white" alt="Sponsor via UPI, PayPal, or GitHub Sponsors"></a>
</p>

<p>
<a href="https://saurabh1616.github.io/AUDNIX/"><b>Website &amp; Live Demo</b></a> ·
<a href="https://github.com/Saurabh1616/AUDNIX/releases/latest/download/AUDNIX_1.0.0_x64-setup.exe"><b>Windows (5.8 MB)</b></a> ·
<a href="https://github.com/Saurabh1616/AUDNIX/releases/latest/download/AUDNIX_1.0.0_aarch64.dmg"><b>macOS (6.7 MB)</b></a> ·
<a href="https://github.com/Saurabh1616/AUDNIX/releases/latest/download/AUDNIX_1.0.0_amd64.deb"><b>Linux (7.0 MB)</b></a> ·
<a href="#features">Features</a> ·
<a href="#support-development">Sponsor</a>
</p>

<img src="docs/assets/audnix-hero.png" width="880" alt="AUDNIX frosted-glass edge-notch music player showcase">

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

## Two ways to listen

1. **Standalone Online Player (Zero Login)** — Open the built-in **Online Library** (Trending, Pop, Chill, Lo-fi, Hip-Hop, Bollywood), search any song or paste a YouTube Music link, and stream real audio directly inside AUDNIX with synced lyrics and local playlists.
2. **1-Click Spotify Login & Live Sync** — AUDNIX automatically follows Spotify (plus Apple Music, Chrome, VLC via OS media APIs) for live cover art, adaptive frosted glass, zero-lag synced lyrics, real per-app Spotify volume control, and Play/Pause/Prev/Next/Seek. Click **`··· › Log in with Spotify`** for direct browser OAuth to unlock live **Spotify Queue**, **Like ♥ sync**, and **Spotify-native Search**!

## Features

| | |
|---|---|
| **Tiny Tauri v2 + Rust** | **~5.8 MB** installer on Windows, **~6.7 MB** DMG on macOS, **~7.0 MB** `.deb` on Linux — drastically lighter RAM and disk usage than Electron |
| **Ultra-slim edge notch** | Razor-clean `38×126` px vertical pill on Left/Right edges or `36` px lyric-ticker pill at the Top — zero grey halo or hover title bugs |
| **Top-bar Pin button** | One click on the header pin icon keeps the player open while you work |
| **Adaptive frosted glass** | Dynamically tints the player glass, seek bar, and 5-bar waveform to match every album cover — or choose a custom color swatch |
| **Big Cover mode** | Click any album cover to expand edge-to-edge behind soft translucent gradients |
| **Zero-lag synced lyrics** | Time-aligned lyrics via LRCLIB with sub-second position interpolation, click-to-seek, and top-notch lyric ticker |
| **1-click Spotify login** | Open Spotify in your browser to sync live **Queue**, **Like ♥**, and **Search** — no Client ID box to configure |
| **Real Spotify volume** | Native per-app Windows Core Audio (`ISimpleAudioVolume`), macOS AppleScript, and Linux `playerctl` volume sync |
| **In-app auto-updates** | Silently checks GitHub Releases on startup and pops up a 1-click **`Update now`** dialog that downloads and installs updates automatically |
| **Cross-platform** | **Windows**, **macOS**, and **Linux** with tray menu, global hotkey (`Ctrl/Cmd+Shift+A`), and hardware media keys |

## Install (`v1.0.0`)

Visit **[saurabh1616.github.io/AUDNIX](https://saurabh1616.github.io/AUDNIX/)** for automatic OS detection, or grab your build directly:

### Windows (10 / 11)
- **Installer (recommended):** [AUDNIX_1.0.0_x64-setup.exe](https://github.com/Saurabh1616/AUDNIX/releases/latest/download/AUDNIX_1.0.0_x64-setup.exe) (~5.8 MB)
- **MSI Installer:** [AUDNIX_1.0.0_x64_en-US.msi](https://github.com/Saurabh1616/AUDNIX/releases/latest/download/AUDNIX_1.0.0_x64_en-US.msi) (~6.6 MB)
- **Portable:** [AUDNIX-win-portable.exe](https://github.com/Saurabh1616/AUDNIX/releases/latest/download/AUDNIX-win-portable.exe) (~9.6 MB)
- Because community builds aren't code-signed yet, click **More info › Run anyway** if SmartScreen prompts.

### macOS (11+, Apple Silicon)
- **DMG:** [AUDNIX_1.0.0_aarch64.dmg](https://github.com/Saurabh1616/AUDNIX/releases/latest/download/AUDNIX_1.0.0_aarch64.dmg) (~6.7 MB)
- On first launch, open **System Settings › Privacy & Security** and click **Open Anyway**.

### Linux
- **Debian / Ubuntu:** [AUDNIX_1.0.0_amd64.deb](https://github.com/Saurabh1616/AUDNIX/releases/latest/download/AUDNIX_1.0.0_amd64.deb) (~7.0 MB) — `sudo dpkg -i AUDNIX_1.0.0_amd64.deb`
- **Universal AppImage:** [AUDNIX_1.0.0_amd64.AppImage](https://github.com/Saurabh1616/AUDNIX/releases/latest/download/AUDNIX_1.0.0_amd64.AppImage) — `chmod +x` and run
- **Checksums:** [SHA256SUMS.txt](https://github.com/Saurabh1616/AUDNIX/releases/latest/download/SHA256SUMS.txt)

## Keyboard shortcuts

| Shortcut | Action |
|---|---|
| `Ctrl + Shift + A` / `Cmd + Shift + A` | Expand / collapse from anywhere |
| `Space` | Play / Pause (when player focused) |
| `←` / `→` | Seek backward / forward 5s |
| Hardware media keys | Play/Pause, Next, Previous |

## Build from source

Requires [Rust](https://rustup.rs/) + Tauri CLI (`cargo install tauri-cli --version "^2"`):

```bash
git clone https://github.com/Saurabh1616/AUDNIX.git
cd AUDNIX
cargo tauri dev      # Run locally
cargo tauri build    # Package native binary & installer
```

Every `v*` tag triggers [GitHub Actions](.github/workflows/release.yml) to build Windows, macOS, and Linux binaries + `SHA256SUMS.txt` automatically.

## Support development

AUDNIX is free and open source under the MIT License. If you enjoy using it, you can support ongoing development directly:

- **UPI (India · 0% fee):** `dinosaur08@slc` — or scan below ([support page](https://saurabh1616.github.io/AUDNIX/#support))
- **PayPal (International):** [Support via PayPal](https://www.paypal.com/ncp/payment/PFAQUDGC3TBXA)
- **GitHub Sponsors:** [github.com/sponsors/Saurabh1616](https://github.com/sponsors/Saurabh1616)

<p align="center"><img src="docs/images/upi-qr.png" width="152" alt="UPI QR code for dinosaur08@slc"></p>

## Author

Built by **Saurabh Rajpoot** ([@Saurabh1616](https://github.com/Saurabh1616)) · [sprsaurabh4444@gmail.com](mailto:sprsaurabh4444@gmail.com)

Also check out **[Amplura for Windows](https://saurabh1616.github.io/Amplura-Windows/)** — lightweight per-app audio mixer, EQ & earbud controls in Rust.

## License

[MIT](LICENSE) © 2026 Saurabh Rajpoot

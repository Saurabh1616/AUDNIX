mod media_sync;
mod proxy;
mod spotify_api;
mod store;
mod ytmusic;

use proxy::StreamProxy;
use serde_json::{json, Value};
use std::sync::Arc;
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::Duration;
use store::{AppStore, Settings};
use tauri::menu::{Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Emitter, Manager, Monitor, PhysicalPosition, PhysicalSize, WebviewWindow};
use tauri_plugin_autostart::ManagerExt as AutostartExt;
use tauri_plugin_global_shortcut::{Code, GlobalShortcutExt, Modifiers, Shortcut, ShortcutState};
use tauri_plugin_shell::ShellExt;
use tokio::sync::Mutex as AsyncMutex;

// EXACT 1:1 window sizes matching CSS — zero ugly grey shadow halo around notch or player!
const NOTCH_THIN_V: f64 = 38.0;
const NOTCH_LONG_V: f64 = 126.0;
const NOTCH_THIN_H: f64 = 36.0;
const NOTCH_LONG_H: f64 = 256.0;
const EXPANDED_W: f64 = 348.0;
const EXPANDED_H: f64 = 472.0;

struct AppState {
    store: Arc<AppStore>,
    proxy: Arc<AsyncMutex<Option<StreamProxy>>>,
    expanded: AtomicBool,
    dragging: AtomicBool,
    drag_grab: std::sync::Mutex<Option<(f64, f64)>>,
}

fn notch_size(edge: &str, expanded: bool) -> (f64, f64) {
    if !expanded {
        if edge == "top" {
            (NOTCH_LONG_H, NOTCH_THIN_H)
        } else {
            (NOTCH_THIN_V, NOTCH_LONG_V)
        }
    } else {
        (EXPANDED_W, EXPANDED_H)
    }
}

fn monitor_work_area(m: &Monitor) -> (f64, f64, f64, f64, f64) {
    let sc = m.scale_factor();
    let area = m.work_area();
    (
        area.position.x as f64 / sc,
        area.position.y as f64 / sc,
        area.size.width as f64 / sc,
        area.size.height as f64 / sc,
        sc,
    )
}

fn pick_edge_with_hysteresis(cur_edge: &str, rel_x: f64, rel_y: f64) -> &'static str {
    match cur_edge {
        "top" => {
            if rel_y > 0.18 || rel_x < 0.06 || rel_x > 0.94 {
                if rel_x < 0.5 { "left" } else { "right" }
            } else {
                "top"
            }
        }
        "left" => {
            if rel_y < 0.09 && rel_x > 0.10 && rel_x < 0.90 {
                "top"
            } else if rel_x > 0.62 {
                "right"
            } else {
                "left"
            }
        }
        _ => {
            if rel_y < 0.09 && rel_x > 0.10 && rel_x < 0.90 {
                "top"
            } else if rel_x < 0.38 {
                "left"
            } else {
                "right"
            }
        }
    }
}

fn place_on_monitor(win: &WebviewWindow, m: Option<&Monitor>, edge: &str, offset: f64, expanded: bool, resize: bool) {
    let (w, h) = notch_size(edge, expanded);
    let offset = offset.clamp(0.02, 0.98);
    let (ax, ay, aw, ah, sc) = if let Some(mon) = m {
        let a = mon.work_area();
        (a.position.x, a.position.y, a.size.width as i32, a.size.height as i32, mon.scale_factor())
    } else {
        (0, 0, 1920, 1080, 1.0)
    };
    let pw = (w * sc).round() as i32;
    let ph = (h * sc).round() as i32;
    let (px, py) = if edge == "top" {
        let free_w = (aw - pw).max(0);
        let x = ax + (free_w as f64 * offset).round() as i32;
        (x.clamp(ax, ax + free_w), ay)
    } else {
        let free_h = (ah - ph).max(0);
        let y = ay + (free_h as f64 * offset).round() as i32;
        let x = if edge == "left" { ax } else { ax + (aw - pw).max(0) };
        (x, y.clamp(ay, ay + free_h))
    };
    if resize {
        let _ = win.set_size(PhysicalSize::new(pw as u32, ph as u32));
    }
    let _ = win.set_position(PhysicalPosition::new(px, py));
}

fn apply_bounds(win: &WebviewWindow, store: &AppStore, expanded: bool) {
    let s = store.settings.lock().unwrap().clone();
    let monitor = win
        .current_monitor()
        .ok()
        .flatten()
        .or_else(|| win.primary_monitor().ok().flatten());
    let _ = win.set_title("");
    place_on_monitor(win, monitor.as_ref(), s.edge.as_str(), s.edge_offset, expanded, true);
}

#[tauri::command]
fn state_get(state: tauri::State<'_, AppState>) -> Value {
    state.store.get_all()
}

#[tauri::command]
fn settings_update(
    app: AppHandle,
    state: tauri::State<'_, AppState>,
    patch: Value,
) -> Settings {
    let prev = state.store.settings.lock().unwrap().clone();
    let next = state.store.update_settings(patch);
    if prev.edge != next.edge || (prev.edge_offset - next.edge_offset).abs() > 0.001 {
        if let Some(win) = app.get_webview_window("main") {
            apply_bounds(&win, &state.store, state.expanded.load(Ordering::Relaxed));
        }
    }
    if prev.launch_at_login != next.launch_at_login {
        let auto = app.autolaunch();
        if next.launch_at_login {
            let _ = auto.enable();
        } else {
            let _ = auto.disable();
        }
    }
    next
}

#[tauri::command]
fn library_save(state: tauri::State<'_, AppState>, lib: Value) -> Value {
    state.store.save_library(lib)
}

#[tauri::command]
fn history_save(state: tauri::State<'_, AppState>, hist: Value) -> Value {
    state.store.save_history(hist)
}

#[tauri::command]
fn session_save(state: tauri::State<'_, AppState>, sess: Value) -> Value {
    state.store.save_session(sess)
}

#[tauri::command]
fn window_set_expanded(
    app: AppHandle,
    state: tauri::State<'_, AppState>,
    expanded: bool,
) -> Value {
    state.expanded.store(expanded, Ordering::Relaxed);
    if let Some(win) = app.get_webview_window("main") {
        // Never force focus on hover — prevents Windows DWM title-bar flash!
        apply_bounds(&win, &state.store, expanded);
    }
    json!({ "expanded": expanded })
}

#[tauri::command]
fn window_set_edge(
    app: AppHandle,
    state: tauri::State<'_, AppState>,
    edge: String,
    offset: Option<f64>,
) -> Value {
    let mut patch = json!({ "edge": edge });
    if let Some(off) = offset {
        patch["edgeOffset"] = json!(off.clamp(0.02, 0.98));
    }
    let next = state.store.update_settings(patch);
    if let Some(win) = app.get_webview_window("main") {
        apply_bounds(&win, &state.store, state.expanded.load(Ordering::Relaxed));
    }
    let _ = app.emit(
        "window:edgeChanged",
        json!({ "edge": next.edge, "offset": next.edge_offset }),
    );
    json!({ "edge": next.edge, "offset": next.edge_offset })
}

#[tauri::command]
fn window_drag_start(app: AppHandle, state: tauri::State<'_, AppState>) {
    state.dragging.store(true, Ordering::Relaxed);
    let grab = app.get_webview_window("main").and_then(|win| {
        let cp = win.cursor_position().ok()?;
        let wp = win.outer_position().ok()?;
        let sc = win.scale_factor().unwrap_or(1.0);
        let cur_edge = state.store.settings.lock().unwrap().edge.clone();
        let (w, h) = notch_size(&cur_edge, state.expanded.load(Ordering::Relaxed));
        let gx = ((cp.x - wp.x as f64) / sc).clamp(0.0, w);
        let gy = ((cp.y - wp.y as f64) / sc).clamp(0.0, h);
        Some((gx, gy))
    });
    *state.drag_grab.lock().unwrap() = grab;
}

#[tauri::command]
fn window_drag_move(
    app: AppHandle,
    state: tauri::State<'_, AppState>,
    screen_x: f64,
    screen_y: f64,
) {
    if !state.dragging.load(Ordering::Relaxed) {
        return;
    }
    let win = match app.get_webview_window("main") {
        Some(w) => w,
        None => return,
    };

    // Prefer OS physical cursor coordinates — immune to WebView2 screenX/screenY drift while moving a transparent window.
    let phys_cursor = win.cursor_position().ok();
    let monitor = if let Some(cp) = phys_cursor {
        win.monitor_from_point(cp.x, cp.y)
            .ok()
            .flatten()
            .or_else(|| win.current_monitor().ok().flatten())
            .or_else(|| win.primary_monitor().ok().flatten())
    } else {
        win.current_monitor()
            .ok()
            .flatten()
            .or_else(|| win.primary_monitor().ok().flatten())
    };

    let (sx, sy, sw, sh, sc) = if let Some(m) = monitor.as_ref() {
        monitor_work_area(m)
    } else {
        (0.0, 0.0, 1920.0, 1080.0, 1.0)
    };
    let (cx, cy) = if let Some(cp) = phys_cursor {
        (cp.x / sc, cp.y / sc)
    } else {
        (screen_x, screen_y)
    };

    let rel_x = ((cx - sx) / sw.max(1.0)).clamp(0.0, 1.0);
    let rel_y = ((cy - sy) / sh.max(1.0)).clamp(0.0, 1.0);

    let expanded = state.expanded.load(Ordering::Relaxed);
    let cur_edge = state.store.settings.lock().unwrap().edge.clone();
    let next_edge = pick_edge_with_hysteresis(&cur_edge, rel_x, rel_y);
    let (w, h) = notch_size(next_edge, expanded);
    let edge_changed = next_edge != cur_edge;

    let (gx, gy) = if edge_changed {
        let prev_gy = state.drag_grab.lock().unwrap().map(|(_, y)| y);
        let next_grab = if cur_edge != "top" && next_edge != "top" {
            (w * 0.5, prev_gy.unwrap_or(h * 0.5).clamp(0.0, h))
        } else {
            (w * 0.5, h * 0.5)
        };
        *state.drag_grab.lock().unwrap() = Some(next_grab);
        next_grab
    } else {
        state.drag_grab.lock().unwrap().unwrap_or((w * 0.5, h * 0.5))
    };

    let offset = if next_edge == "top" {
        ((cx - sx - gx) / (sw - w).max(1.0)).clamp(0.02, 0.98)
    } else {
        ((cy - sy - gy) / (sh - h).max(1.0)).clamp(0.02, 0.98)
    };

    let next = state.store.set_edge_memory(next_edge, offset);
    place_on_monitor(&win, monitor.as_ref(), next_edge, offset, expanded, edge_changed);
    if edge_changed {
        let _ = app.emit(
            "window:edgeChanged",
            json!({ "edge": next.edge, "offset": next.edge_offset }),
        );
    }
}

#[tauri::command]
fn window_drag_end(app: AppHandle, state: tauri::State<'_, AppState>) {
    if !state.dragging.swap(false, Ordering::Relaxed) {
        return;
    }
    *state.drag_grab.lock().unwrap() = None;
    state.store.persist_settings();
    let s = state.store.settings.lock().unwrap().clone();
    let _ = app.emit(
        "window:edgeChanged",
        json!({ "edge": s.edge, "offset": s.edge_offset }),
    );
}

#[tauri::command]
async fn yt_search(query: String) -> Result<ytmusic::SearchResponse, String> {
    ytmusic::search(&query).await
}

#[tauri::command]
async fn yt_suggestions(query: String) -> Vec<String> {
    ytmusic::get_suggestions(&query).await
}

#[tauri::command]
async fn yt_explore(category: String) -> Result<Vec<ytmusic::Track>, String> {
    ytmusic::get_explore(&category).await
}

#[tauri::command]
async fn yt_stream(
    state: tauri::State<'_, AppState>,
    video_id: String,
) -> Result<Value, String> {
    let info = ytmusic::resolve_stream(&video_id).await?;
    let guard = state.proxy.lock().await;
    let proxy = guard
        .as_ref()
        .ok_or_else(|| "Stream proxy not ready".to_string())?;
    let local_url = proxy
        .register(info.url.clone(), info.mime_type.clone(), info.user_agent.clone())
        .await;
    Ok(json!({
        "localUrl": local_url,
        "mimeType": info.mime_type,
        "loudnessDb": info.loudness_db,
        "durationSec": info.duration_sec,
    }))
}

#[tauri::command]
async fn yt_related(video_id: String) -> Vec<ytmusic::Track> {
    ytmusic::get_related(&video_id).await
}

#[tauri::command]
async fn yt_lyrics(title: String, artist: String, duration_sec: u64) -> ytmusic::LyricsResponse {
    ytmusic::get_lyrics(&title, &artist, duration_sec).await
}

#[tauri::command]
async fn media_command(cmd: String) -> bool {
    tokio::task::spawn_blocking(move || media_sync::send_command(&cmd))
        .await
        .unwrap_or(false)
}

#[tauri::command]
async fn media_set_volume(volume: Option<f32>, muted: Option<bool>) -> bool {
    tokio::task::spawn_blocking(move || media_sync::set_app_volume(volume, muted))
        .await
        .unwrap_or(false)
}

#[tauri::command]
async fn media_poll() -> Option<media_sync::ExternalMedia> {
    tokio::task::spawn_blocking(media_sync::get_current_media)
        .await
        .unwrap_or(None)
}

#[tauri::command]
async fn spotify_status(state: tauri::State<'_, AppState>) -> Result<Value, String> {
    if spotify_api::get_valid_token(&state.store).await.is_none() {
        return Ok(json!({ "connected": false, "id": null, "liked": false }));
    }
    spotify_api::current_track_info(&state.store).await
}

#[tauri::command]
async fn spotify_queue(state: tauri::State<'_, AppState>) -> Result<Vec<ytmusic::Track>, String> {
    spotify_api::get_queue(&state.store).await
}

#[tauri::command]
async fn spotify_search(
    state: tauri::State<'_, AppState>,
    query: String,
) -> Result<ytmusic::SearchResponse, String> {
    spotify_api::search(&state.store, &query).await
}

#[tauri::command]
async fn spotify_play_uri(state: tauri::State<'_, AppState>, uri: String) -> Result<bool, String> {
    spotify_api::play_uri(&state.store, &uri).await
}

#[tauri::command]
async fn spotify_toggle_like(state: tauri::State<'_, AppState>, like: bool) -> Result<Value, String> {
    spotify_api::toggle_like_current(&state.store, like).await
}

#[tauri::command]
fn spotify_disconnect(state: tauri::State<'_, AppState>) -> bool {
    state.store.update_settings(json!({
        "spotifyAccessToken": "",
        "spotifyRefreshToken": "",
        "spotifyTokenExpiresAt": 0,
    }));
    true
}

#[tauri::command]
async fn spotify_connect_start(
    app: AppHandle,
    state: tauri::State<'_, AppState>,
    code_challenge: String,
    verifier: String,
) -> Result<bool, String> {
    use tokio::io::{AsyncReadExt, AsyncWriteExt};
    use tokio::net::TcpListener;

    let cid = spotify_api::DEFAULT_CLIENT_ID.to_string();
    state.store.update_settings(json!({ "spotifyClientId": cid }));

    let scope = "user-read-playback-state user-modify-playback-state user-read-currently-playing user-library-read user-library-modify";
    let auth_url = format!(
        "https://accounts.spotify.com/authorize?client_id={}&response_type=code&redirect_uri={}&code_challenge_method=S256&code_challenge={}&scope={}",
        urlencoding::encode(&cid),
        urlencoding::encode("http://127.0.0.1:43821/callback"),
        urlencoding::encode(&code_challenge),
        urlencoding::encode(scope),
    );

    let listener = TcpListener::bind("127.0.0.1:43821")
        .await
        .map_err(|e| format!("Callback port busy: {}", e))?;

    let _ = app.shell().open(auth_url, None);

    let store_bg = state.store.clone();
    let app_bg = app.clone();
    tauri::async_runtime::spawn(async move {
        let accepted = tokio::time::timeout(Duration::from_secs(180), listener.accept()).await;
        if let Ok(Ok((mut sock, _))) = accepted {
            let mut buf = vec![0u8; 4096];
            if let Ok(n) = sock.read(&mut buf).await {
                let req = String::from_utf8_lossy(&buf[..n]);
                let path = req.lines().next().and_then(|l| l.split_whitespace().nth(1)).unwrap_or("");
                let code = path
                    .split("code=")
                    .nth(1)
                    .map(|s| s.split('&').next().unwrap_or("").to_string())
                    .unwrap_or_default();
                let html = if !code.is_empty() {
                    let _ = spotify_api::exchange_code(&store_bg, cid, code, verifier).await;
                    let _ = app_bg.emit("spotify:connected", true);
                    "<html><body style='background:#0b0c12;color:#fff;font-family:sans-serif;text-align:center;padding:80px'><h2>Spotify Connected!</h2><p>You can close this tab and return to AUDNIX.</p></body></html>"
                } else {
                    "<html><body style='background:#0b0c12;color:#fff;font-family:sans-serif;text-align:center;padding:80px'><h2>Authorization cancelled.</h2></body></html>"
                };
                let resp = format!("HTTP/1.1 200 OK\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{}", html.len(), html);
                let _ = sock.write_all(resp.as_bytes()).await;
            }
        }
    });

    Ok(true)
}

#[tauri::command]
fn sys_open_external(app: AppHandle, url: String) {
    if url.starts_with("https://") || url.starts_with("http://") {
        let _ = app.shell().open(url, None);
    }
}

#[tauri::command]
async fn sys_check_update() -> Value {
    let cur = env!("CARGO_PKG_VERSION").to_string();
    let client = reqwest::Client::new();
    let res = client
        .get("https://api.github.com/repos/Saurabh1616/AUDNIX/releases/latest")
        .header("Accept", "application/vnd.github+json")
        .header("User-Agent", "AUDNIX")
        .send()
        .await;
    if let Ok(r) = res {
        if let Ok(j) = r.json::<Value>().await {
            let latest = j["tag_name"]
                .as_str()
                .unwrap_or("")
                .trim_start_matches('v')
                .to_string();
            let has_update = !latest.is_empty() && is_newer_version(&latest, &cur);
            let url = j["html_url"]
                .as_str()
                .unwrap_or("https://github.com/Saurabh1616/AUDNIX/releases/latest")
                .to_string();
            let notes = j["body"]
                .as_str()
                .unwrap_or("")
                .chars()
                .take(260)
                .collect::<String>();

            let mut download_url = String::new();
            let mut asset_name = String::new();
            if let Some(assets) = j["assets"].as_array() {
                for a in assets {
                    let name = a["name"].as_str().unwrap_or("");
                    let dl = a["browser_download_url"].as_str().unwrap_or("");
                    let matched = if cfg!(target_os = "windows") {
                        name.ends_with("-setup.exe") || name.eq_ignore_ascii_case("AUDNIX-win-portable.exe")
                    } else if cfg!(target_os = "macos") {
                        name.ends_with(".dmg")
                    } else {
                        name.ends_with(".deb") || name.ends_with(".AppImage")
                    };
                    if matched {
                        // Prefer setup.exe on Windows and .deb on Linux
                        let is_preferred = (cfg!(target_os = "windows") && name.ends_with("-setup.exe"))
                            || (cfg!(target_os = "macos") && name.ends_with(".dmg"))
                            || (cfg!(target_os = "linux") && name.ends_with(".deb"));
                        if download_url.is_empty() || is_preferred {
                            download_url = dl.to_string();
                            asset_name = name.to_string();
                        }
                    }
                }
            }

            return json!({
                "ok": true,
                "current": cur,
                "latest": latest,
                "hasUpdate": has_update,
                "url": url,
                "notes": notes,
                "downloadUrl": download_url,
                "assetName": asset_name,
            });
        }
    }
    json!({ "ok": false, "current": cur })
}

fn is_newer_version(latest: &str, current: &str) -> bool {
    let parse = |s: &str| -> Vec<u32> {
        s.split('.').filter_map(|p| p.parse::<u32>().ok()).collect()
    };
    let l = parse(latest);
    let c = parse(current);
    for i in 0..3 {
        let lv = l.get(i).copied().unwrap_or(0);
        let cv = c.get(i).copied().unwrap_or(0);
        if lv > cv {
            return true;
        }
        if lv < cv {
            return false;
        }
    }
    false
}

#[tauri::command]
async fn sys_install_update(
    app: AppHandle,
    download_url: String,
    asset_name: String,
) -> Result<bool, String> {
    if !download_url.starts_with("https://github.com/Saurabh1616/AUDNIX/") {
        return Err("Untrusted update source".into());
    }
    let clean_name = asset_name
        .chars()
        .filter(|c| c.is_alphanumeric() || *c == '.' || *c == '-' || *c == '_')
        .collect::<String>();
    let file_name = if clean_name.is_empty() {
        "AUDNIX-update.bin".to_string()
    } else {
        clean_name
    };
    let target = std::env::temp_dir().join(&file_name);

    let res = reqwest::Client::new()
        .get(&download_url)
        .header("User-Agent", "AUDNIX-Updater")
        .send()
        .await
        .map_err(|e| e.to_string())?;
    if !res.status().is_success() {
        return Err(format!("Download failed: HTTP {}", res.status()));
    }
    let bytes = res.bytes().await.map_err(|e| e.to_string())?;
    std::fs::write(&target, &bytes).map_err(|e| e.to_string())?;

    // Launch the downloaded installer and exit AUDNIX cleanly so swap succeeds
    #[cfg(target_os = "windows")]
    {
        let mut cmd = std::process::Command::new(&target);
        if file_name.ends_with("-setup.exe") {
            cmd.arg("/S"); // Silent automatic NSIS upgrade!
        }
        cmd.spawn().map_err(|e| e.to_string())?;
    }
    #[cfg(target_os = "macos")]
    {
        std::process::Command::new("open")
            .arg(&target)
            .spawn()
            .map_err(|e| e.to_string())?;
    }
    #[cfg(target_os = "linux")]
    {
        std::process::Command::new("xdg-open")
            .arg(&target)
            .spawn()
            .map_err(|e| e.to_string())?;
    }

    let app_quit = app.clone();
    tauri::async_runtime::spawn(async move {
        tokio::time::sleep(Duration::from_millis(600)).await;
        app_quit.exit(0);
    });
    Ok(true)
}

#[tauri::command]
fn sys_quit(app: AppHandle) {
    app.exit(0);
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let store = Arc::new(AppStore::new());
    let proxy_slot = Arc::new(AsyncMutex::new(None));

    tauri::Builder::default()
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        .plugin(tauri_plugin_autostart::init(
            tauri_plugin_autostart::MacosLauncher::LaunchAgent,
            None,
        ))
        .plugin(tauri_plugin_shell::init())
        .manage(AppState {
            store: store.clone(),
            proxy: proxy_slot.clone(),
            expanded: AtomicBool::new(false),
            dragging: AtomicBool::new(false),
            drag_grab: std::sync::Mutex::new(None),
        })
        .setup(move |app| {
            let handle = app.handle().clone();

            // Start loopback streaming proxy on Tauri's Tokio runtime
            let proxy_bg = proxy_slot.clone();
            tauri::async_runtime::spawn(async move {
                let p = StreamProxy::start().await;
                *proxy_bg.lock().await = Some(p);
            });

            // Position the slim edge notch flush on startup
            if let Some(win) = app.get_webview_window("main") {
                let _ = win.set_title("");
                apply_bounds(&win, &store, false);
            }

            // Hide dock icon on macOS
            #[cfg(target_os = "macos")]
            {
                let _ = app.set_activation_policy(tauri::ActivationPolicy::Accessory);
            }

            // System tray
            let open_item = MenuItem::with_id(app, "toggle", "Open / Collapse AUDNIX", true, None::<&str>)?;
            let sep1 = PredefinedMenuItem::separator(app)?;
            let pp_item = MenuItem::with_id(app, "playpause", "Play / Pause", true, None::<&str>)?;
            let next_item = MenuItem::with_id(app, "next", "Next track", true, None::<&str>)?;
            let prev_item = MenuItem::with_id(app, "prev", "Previous track", true, None::<&str>)?;
            let sep2 = PredefinedMenuItem::separator(app)?;
            let quit_item = MenuItem::with_id(app, "quit", "Quit AUDNIX", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&open_item, &sep1, &pp_item, &next_item, &prev_item, &sep2, &quit_item])?;

            let mut tray_builder = TrayIconBuilder::new()
                .menu(&menu)
                .tooltip("AUDNIX")
                .on_menu_event(|app, ev| match ev.id.as_ref() {
                    "toggle" => {
                        let st = app.state::<AppState>();
                        let next = !st.expanded.load(Ordering::Relaxed);
                        st.expanded.store(next, Ordering::Relaxed);
                        if let Some(win) = app.get_webview_window("main") {
                            apply_bounds(&win, &st.store, next);
                        }
                        let _ = app.emit("notch:toggle", next);
                    }
                    "playpause" => { let _ = app.emit("media:key", "playpause"); }
                    "next" => { let _ = app.emit("media:key", "next"); }
                    "prev" => { let _ = app.emit("media:key", "prev"); }
                    "quit" => app.exit(0),
                    _ => {}
                })
                .on_tray_icon_event(|tray, event| {
                    if let TrayIconEvent::Click {
                        button: MouseButton::Left,
                        button_state: MouseButtonState::Up,
                        ..
                    } = event
                    {
                        let app = tray.app_handle();
                        let st = app.state::<AppState>();
                        let next = !st.expanded.load(Ordering::Relaxed);
                        st.expanded.store(next, Ordering::Relaxed);
                        if let Some(win) = app.get_webview_window("main") {
                            apply_bounds(&win, &st.store, next);
                        }
                        let _ = app.emit("notch:toggle", next);
                    }
                });
            if let Some(icon) = app.default_window_icon() {
                tray_builder = tray_builder.icon(icon.clone());
            }
            let _tray = tray_builder.build(app)?;

            // Global shortcut (Ctrl+Shift+A / Cmd+Shift+A) + media keys
            let gs = app.global_shortcut();
            let toggle_sc = Shortcut::new(Some(Modifiers::CONTROL | Modifiers::SHIFT), Code::KeyA);
            let _ = gs.on_shortcut(toggle_sc, |app, _sc, ev| {
                if ev.state() == ShortcutState::Pressed {
                    let st = app.state::<AppState>();
                    let next = !st.expanded.load(Ordering::Relaxed);
                    st.expanded.store(next, Ordering::Relaxed);
                    if let Some(win) = app.get_webview_window("main") {
                        apply_bounds(&win, &st.store, next);
                    }
                    let _ = app.emit("notch:toggle", next);
                }
            });

            // Background Spotify / OS Media Sync loop (600ms + LastUpdatedTime interpolation = zero lyrics lag!)
            let store_sync = store.clone();
            tauri::async_runtime::spawn(async move {
                let mut ticker = tokio::time::interval(Duration::from_millis(600));
                loop {
                    ticker.tick().await;
                    let enabled = store_sync.settings.lock().unwrap().sync_spotify;
                    if !enabled {
                        continue;
                    }
                    let media = tokio::task::spawn_blocking(media_sync::get_current_media)
                        .await
                        .unwrap_or(None);
                    let _ = handle.emit("media:sync", media);
                }
            });

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            state_get,
            settings_update,
            library_save,
            history_save,
            session_save,
            window_set_expanded,
            window_set_edge,
            window_drag_start,
            window_drag_move,
            window_drag_end,
            yt_search,
            yt_suggestions,
            yt_explore,
            yt_stream,
            yt_related,
            yt_lyrics,
            media_command,
            media_set_volume,
            media_poll,
            spotify_status,
            spotify_queue,
            spotify_search,
            spotify_play_uri,
            spotify_toggle_like,
            spotify_disconnect,
            spotify_connect_start,
            sys_open_external,
            sys_check_update,
            sys_install_update,
            sys_quit,
        ])
        .run(tauri::generate_context!())
        .expect("error while running AUDNIX");
}

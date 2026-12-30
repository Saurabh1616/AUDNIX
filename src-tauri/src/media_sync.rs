use serde::{Deserialize, Serialize};
use std::time::{SystemTime, UNIX_EPOCH};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ExternalMedia {
    pub active: bool,
    pub source_app: String,
    pub title: String,
    pub artist: String,
    pub album: String,
    pub cover: String,
    pub playing: bool,
    pub position_sec: f64,
    pub duration_sec: f64,
    pub volume: Option<f32>,
    pub muted: Option<bool>,
}

fn now_filetime_100ns() -> i64 {
    let unix_100ns = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| (d.as_nanos() / 100) as i64)
        .unwrap_or(0);
    unix_100ns + 116_444_736_000_000_000
}

#[cfg(target_os = "windows")]
fn find_spotify_volume_iface() -> Option<(f32, bool)> {
    use windows::core::{Interface, PWSTR};
    use windows::Win32::Foundation::CloseHandle;
    use windows::Win32::Media::Audio::{
        eMultimedia, eRender, IAudioSessionControl2, IAudioSessionManager2, IMMDeviceEnumerator,
        ISimpleAudioVolume, MMDeviceEnumerator,
    };
    use windows::Win32::System::Com::{
        CoCreateInstance, CoInitializeEx, CLSCTX_ALL, COINIT_MULTITHREADED,
    };
    use windows::Win32::System::Threading::{
        OpenProcess, QueryFullProcessImageNameW, PROCESS_NAME_WIN32,
        PROCESS_QUERY_LIMITED_INFORMATION,
    };

    unsafe {
        let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
        let enumerator: IMMDeviceEnumerator =
            CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_ALL).ok()?;
        let device = enumerator
            .GetDefaultAudioEndpoint(eRender, eMultimedia)
            .ok()?;
        let mgr: IAudioSessionManager2 = device.Activate(CLSCTX_ALL, None).ok()?;
        let list = mgr.GetSessionEnumerator().ok()?;
        let count = list.GetCount().ok()?;
        for i in 0..count {
            let Ok(ctrl) = list.GetSession(i) else { continue };
            let Ok(ctrl2): Result<IAudioSessionControl2, _> = ctrl.cast() else { continue };
            let pid = ctrl2.GetProcessId().unwrap_or(0);
            if pid == 0 {
                continue;
            }
            let Ok(proc_h) = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid) else {
                continue;
            };
            let mut buf = [0u16; 260];
            let mut len = buf.len() as u32;
            let ok = QueryFullProcessImageNameW(proc_h, PROCESS_NAME_WIN32, PWSTR(buf.as_mut_ptr()), &mut len).is_ok();
            let _ = CloseHandle(proc_h);
            if !ok {
                continue;
            }
            let exe = String::from_utf16_lossy(&buf[..len as usize]).to_lowercase();
            if exe.ends_with("spotify.exe") {
                if let Ok(vol_iface): Result<ISimpleAudioVolume, _> = ctrl.cast() {
                    let vol = vol_iface.GetMasterVolume().unwrap_or(1.0);
                    let muted = vol_iface.GetMute().map(|b| b.as_bool()).unwrap_or(false);
                    return Some((vol, muted));
                }
            }
        }
    }
    None
}

#[cfg(target_os = "windows")]
pub fn set_app_volume(volume: Option<f32>, muted: Option<bool>) -> bool {
    use windows::core::{Interface, PWSTR};
    use windows::Win32::Foundation::CloseHandle;
    use windows::Win32::Media::Audio::{
        eMultimedia, eRender, IAudioSessionControl2, IAudioSessionManager2, IMMDeviceEnumerator,
        ISimpleAudioVolume, MMDeviceEnumerator,
    };
    use windows::Win32::System::Com::{
        CoCreateInstance, CoInitializeEx, CLSCTX_ALL, COINIT_MULTITHREADED,
    };
    use windows::Win32::System::Threading::{
        OpenProcess, QueryFullProcessImageNameW, PROCESS_NAME_WIN32,
        PROCESS_QUERY_LIMITED_INFORMATION,
    };

    let mut changed = false;
    unsafe {
        let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
        let Ok(enumerator): Result<IMMDeviceEnumerator, _> =
            CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_ALL)
        else {
            return false;
        };
        let Ok(device) = enumerator.GetDefaultAudioEndpoint(eRender, eMultimedia) else {
            return false;
        };
        let Ok(mgr): Result<IAudioSessionManager2, _> = device.Activate(CLSCTX_ALL, None) else {
            return false;
        };
        let Ok(list) = mgr.GetSessionEnumerator() else {
            return false;
        };
        let count = list.GetCount().unwrap_or(0);
        for i in 0..count {
            let Ok(ctrl) = list.GetSession(i) else { continue };
            let Ok(ctrl2): Result<IAudioSessionControl2, _> = ctrl.cast() else { continue };
            let pid = ctrl2.GetProcessId().unwrap_or(0);
            if pid == 0 {
                continue;
            }
            let Ok(proc_h) = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid) else {
                continue;
            };
            let mut buf = [0u16; 260];
            let mut len = buf.len() as u32;
            let ok = QueryFullProcessImageNameW(proc_h, PROCESS_NAME_WIN32, PWSTR(buf.as_mut_ptr()), &mut len).is_ok();
            let _ = CloseHandle(proc_h);
            if !ok {
                continue;
            }
            let exe = String::from_utf16_lossy(&buf[..len as usize]).to_lowercase();
            if exe.ends_with("spotify.exe") {
                if let Ok(vol_iface): Result<ISimpleAudioVolume, _> = ctrl.cast() {
                    if let Some(v) = volume {
                        let _ = vol_iface.SetMasterVolume(v.clamp(0.0, 1.0), std::ptr::null());
                        changed = true;
                    }
                    if let Some(m) = muted {
                        let _ = vol_iface.SetMute(m, std::ptr::null());
                        changed = true;
                    }
                }
            }
        }
    }
    changed
}

#[cfg(target_os = "windows")]
pub fn get_current_media() -> Option<ExternalMedia> {
    use base64::Engine;
    use windows::Media::Control::{
        GlobalSystemMediaTransportControlsSessionManager,
        GlobalSystemMediaTransportControlsSessionPlaybackStatus,
    };
    use windows::Storage::Streams::DataReader;

    let manager = GlobalSystemMediaTransportControlsSessionManager::RequestAsync()
        .ok()?
        .get()
        .ok()?;

    let mut chosen = None;
    if let Ok(sessions) = manager.GetSessions() {
        let count = sessions.Size().unwrap_or(0);
        for i in 0..count {
            if let Ok(sess) = sessions.GetAt(i) {
                let id = sess
                    .SourceAppUserModelId()
                    .map(|s| s.to_string_lossy().to_lowercase())
                    .unwrap_or_default();
                if id.contains("spotify") {
                    chosen = Some(sess);
                    break;
                }
            }
        }
    }
    let session = chosen.or_else(|| manager.GetCurrentSession().ok())?;

    let app_id = session
        .SourceAppUserModelId()
        .map(|s| s.to_string_lossy())
        .unwrap_or_default();
    let is_spotify = app_id.to_lowercase().contains("spotify");
    let source_app = if is_spotify {
        "Spotify".to_string()
    } else if app_id.to_lowercase().contains("chrome") {
        "Chrome".to_string()
    } else if app_id.to_lowercase().contains("edge") {
        "Edge".to_string()
    } else if app_id.to_lowercase().contains("music") {
        "Music".to_string()
    } else {
        app_id
            .split('!')
            .next()
            .unwrap_or("Media")
            .replace(".exe", "")
    };

    let props = session.TryGetMediaPropertiesAsync().ok()?.get().ok()?;
    let title = props.Title().map(|s| s.to_string_lossy()).unwrap_or_default();
    if title.trim().is_empty() {
        return None;
    }
    let artist = props.Artist().map(|s| s.to_string_lossy()).unwrap_or_default();
    let album = props
        .AlbumTitle()
        .map(|s| s.to_string_lossy())
        .unwrap_or_default();

    let mut cover = String::new();
    if let Ok(thumb_ref) = props.Thumbnail() {
        if let Ok(stream_op) = thumb_ref.OpenReadAsync() {
            if let Ok(stream) = stream_op.get() {
                let size = stream.Size().unwrap_or(0) as u32;
                if size > 0 && size < 2_500_000 {
                    if let Ok(reader) = DataReader::CreateDataReader(&stream) {
                        if let Ok(load_op) = reader.LoadAsync(size) {
                            let loaded = load_op.get().unwrap_or(0);
                            if loaded > 0 {
                                let mut buf = vec![0u8; loaded as usize];
                                if reader.ReadBytes(&mut buf).is_ok() {
                                    let mime = if buf.starts_with(&[0x89, b'P', b'N', b'G']) {
                                        "image/png"
                                    } else {
                                        "image/jpeg"
                                    };
                                    let b64 = base64::engine::general_purpose::STANDARD.encode(&buf);
                                    cover = format!("data:{};base64,{}", mime, b64);
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    let playing = session
        .GetPlaybackInfo()
        .and_then(|p| p.PlaybackStatus())
        .map(|s| s == GlobalSystemMediaTransportControlsSessionPlaybackStatus::Playing)
        .unwrap_or(false);

    // Sub-second exact position using LastUpdatedTime interpolation (fixes lyrics delay!)
    let (position_sec, duration_sec) = session
        .GetTimelineProperties()
        .map(|tl| {
            let base_pos = tl.Position().map(|t| t.Duration as f64 / 10_000_000.0).unwrap_or(0.0);
            let end = tl.EndTime().map(|t| t.Duration as f64 / 10_000_000.0).unwrap_or(0.0);
            let delta = if playing {
                if let Ok(lut) = tl.LastUpdatedTime() {
                    let diff = (now_filetime_100ns() - lut.UniversalTime) as f64 / 10_000_000.0;
                    diff.clamp(0.0, 30.0)
                } else {
                    0.0
                }
            } else {
                0.0
            };
            let pos = (base_pos + delta).max(0.0);
            let clamped = if end > 0.0 { pos.min(end) } else { pos };
            (clamped, end.max(0.0))
        })
        .unwrap_or((0.0, 0.0));

    let (volume, muted) = if is_spotify {
        match find_spotify_volume_iface() {
            Some((v, m)) => (Some(v), Some(m)),
            None => (None, None),
        }
    } else {
        (None, None)
    };

    Some(ExternalMedia {
        active: true,
        source_app,
        title,
        artist,
        album,
        cover,
        playing,
        position_sec,
        duration_sec,
        volume,
        muted,
    })
}

#[cfg(target_os = "windows")]
pub fn send_command(cmd: &str) -> bool {
    use windows::Media::Control::GlobalSystemMediaTransportControlsSessionManager;

    let manager = match GlobalSystemMediaTransportControlsSessionManager::RequestAsync()
        .ok()
        .and_then(|op| op.get().ok())
    {
        Some(m) => m,
        None => return false,
    };

    let mut chosen = None;
    if let Ok(sessions) = manager.GetSessions() {
        let count = sessions.Size().unwrap_or(0);
        for i in 0..count {
            if let Ok(sess) = sessions.GetAt(i) {
                let id = sess
                    .SourceAppUserModelId()
                    .map(|s| s.to_string_lossy().to_lowercase())
                    .unwrap_or_default();
                if id.contains("spotify") {
                    chosen = Some(sess);
                    break;
                }
            }
        }
    }
    let session = match chosen.or_else(|| manager.GetCurrentSession().ok()) {
        Some(s) => s,
        None => return false,
    };

    if let Some(seek_s) = cmd.strip_prefix("seek:") {
        if let Ok(sec) = seek_s.parse::<f64>() {
            let ticks = (sec.max(0.0) * 10_000_000.0) as i64;
            return session
                .TryChangePlaybackPositionAsync(ticks)
                .ok()
                .and_then(|op| op.get().ok())
                .unwrap_or(false);
        }
    }

    match cmd {
        "playpause" => session
            .TryTogglePlayPauseAsync()
            .ok()
            .and_then(|op| op.get().ok())
            .unwrap_or(false),
        "next" => session
            .TrySkipNextAsync()
            .ok()
            .and_then(|op| op.get().ok())
            .unwrap_or(false),
        "prev" => session
            .TrySkipPreviousAsync()
            .ok()
            .and_then(|op| op.get().ok())
            .unwrap_or(false),
        _ => false,
    }
}

#[cfg(target_os = "macos")]
pub fn set_app_volume(volume: Option<f32>, muted: Option<bool>) -> bool {
    use std::process::Command;
    let target = if muted == Some(true) {
        0
    } else if let Some(v) = volume {
        (v.clamp(0.0, 1.0) * 100.0).round() as i32
    } else {
        return false;
    };
    Command::new("osascript")
        .arg("-e")
        .arg(format!("tell application \"Spotify\" to set sound volume to {}", target))
        .status()
        .map(|s| s.success())
        .unwrap_or(false)
}

#[cfg(target_os = "macos")]
pub fn get_current_media() -> Option<ExternalMedia> {
    use std::process::Command;
    let script = r#"
if application "Spotify" is running then
  tell application "Spotify"
    if player state is stopped then return ""
    set st to "paused"
    if player state is playing then set st to "playing"
    return "Spotify|||" & (name of current track) & "|||" & (artist of current track) & "|||" & (album of current track) & "|||" & (artwork url of current track) & "|||" & st & "|||" & (player position) & "|||" & ((duration of current track) / 1000) & "|||" & (sound volume)
  end tell
end if
return ""
"#;
    let out = Command::new("osascript").arg("-e").arg(script).output().ok()?;
    let txt = String::from_utf8_lossy(&out.stdout).trim().to_string();
    let p: Vec<&str> = txt.split("|||").collect();
    if p.len() < 9 || p[1].trim().is_empty() {
        return None;
    }
    let vol = p[8].parse::<f32>().ok().map(|v| (v / 100.0).clamp(0.0, 1.0));
    Some(ExternalMedia {
        active: true,
        source_app: p[0].into(),
        title: p[1].into(),
        artist: p[2].into(),
        album: p[3].into(),
        cover: p[4].into(),
        playing: p[5] == "playing",
        position_sec: p[6].parse().unwrap_or(0.0),
        duration_sec: p[7].parse().unwrap_or(0.0),
        volume: vol,
        muted: vol.map(|v| v <= 0.001),
    })
}

#[cfg(target_os = "macos")]
pub fn send_command(cmd: &str) -> bool {
    use std::process::Command;
    let body = if let Some(s) = cmd.strip_prefix("seek:") {
        format!("tell application \"Spotify\" to set player position to {}", s)
    } else {
        match cmd {
            "playpause" => "tell application \"Spotify\" to playpause".into(),
            "next" => "tell application \"Spotify\" to next track".into(),
            "prev" => "tell application \"Spotify\" to previous track".into(),
            _ => return false,
        }
    };
    Command::new("osascript").arg("-e").arg(body).status().map(|s| s.success()).unwrap_or(false)
}

#[cfg(target_os = "linux")]
pub fn set_app_volume(volume: Option<f32>, muted: Option<bool>) -> bool {
    use std::process::Command;
    let target = if muted == Some(true) {
        "0".to_string()
    } else if let Some(v) = volume {
        format!("{:.2}", v.clamp(0.0, 1.0))
    } else {
        return false;
    };
    Command::new("playerctl")
        .args(["-p", "spotify,%any", "volume", &target])
        .status()
        .map(|s| s.success())
        .unwrap_or(false)
}

#[cfg(target_os = "linux")]
pub fn get_current_media() -> Option<ExternalMedia> {
    use std::process::Command;
    let fmt = "{{playerName}}|||{{title}}|||{{artist}}|||{{album}}|||{{mpris:artUrl}}|||{{status}}|||{{position}}|||{{mpris:length}}|||{{volume}}";
    let out = Command::new("playerctl")
        .args(["-p", "spotify,%any", "metadata", "--format", fmt])
        .output()
        .ok()?;
    if !out.status.success() {
        return None;
    }
    let txt = String::from_utf8_lossy(&out.stdout).trim().to_string();
    let p: Vec<&str> = txt.split("|||").collect();
    if p.len() < 9 || p[1].trim().is_empty() {
        return None;
    }
    let source = if p[0].to_lowercase().contains("spotify") {
        "Spotify".to_string()
    } else {
        p[0].to_string()
    };
    let vol = p[8].parse::<f32>().ok().map(|v| v.clamp(0.0, 1.0));
    Some(ExternalMedia {
        active: true,
        source_app: source,
        title: p[1].into(),
        artist: p[2].into(),
        album: p[3].into(),
        cover: p[4].into(),
        playing: p[5].eq_ignore_ascii_case("playing"),
        position_sec: p[6].parse::<f64>().unwrap_or(0.0) / 1_000_000.0,
        duration_sec: p[7].parse::<f64>().unwrap_or(0.0) / 1_000_000.0,
        volume: vol,
        muted: vol.map(|v| v <= 0.001),
    })
}

#[cfg(target_os = "linux")]
pub fn send_command(cmd: &str) -> bool {
    use std::process::Command;
    let args: Vec<&str> = if let Some(s) = cmd.strip_prefix("seek:") {
        return Command::new("playerctl")
            .args(["-p", "spotify,%any", "position", s])
            .status()
            .map(|st| st.success())
            .unwrap_or(false);
    } else {
        match cmd {
            "playpause" => vec!["-p", "spotify,%any", "play-pause"],
            "next" => vec!["-p", "spotify,%any", "next"],
            "prev" => vec!["-p", "spotify,%any", "previous"],
            _ => return false,
        }
    };
    Command::new("playerctl").args(args).status().map(|st| st.success()).unwrap_or(false)
}

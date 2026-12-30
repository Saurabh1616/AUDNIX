use serde::{Deserialize, Serialize};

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

    // Prioritize Spotify if open, otherwise use the active OS media session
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
    let source_app = if app_id.to_lowercase().contains("spotify") {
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

    let (position_sec, duration_sec) = session
        .GetTimelineProperties()
        .map(|tl| {
            let pos = tl.Position().map(|t| t.Duration as f64 / 10_000_000.0).unwrap_or(0.0);
            let end = tl.EndTime().map(|t| t.Duration as f64 / 10_000_000.0).unwrap_or(0.0);
            (pos.max(0.0), end.max(0.0))
        })
        .unwrap_or((0.0, 0.0));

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
    })
}

#[cfg(target_os = "windows")]
pub fn send_command(cmd: &str) -> bool {
    use windows::Foundation::TimeSpan;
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

    let _ = TimeSpan { Duration: 0 };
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
pub fn get_current_media() -> Option<ExternalMedia> {
    use std::process::Command;
    let script = r#"
if application "Spotify" is running then
  tell application "Spotify"
    if player state is stopped then return ""
    set st to "paused"
    if player state is playing then set st to "playing"
    return "Spotify|||" & (name of current track) & "|||" & (artist of current track) & "|||" & (album of current track) & "|||" & (artwork url of current track) & "|||" & st & "|||" & (player position) & "|||" & ((duration of current track) / 1000)
  end tell
end if
return ""
"#;
    let out = Command::new("osascript").arg("-e").arg(script).output().ok()?;
    let txt = String::from_utf8_lossy(&out.stdout).trim().to_string();
    if txt.is_empty() {
        return None;
    }
    let p: Vec<&str> = txt.split("|||").collect();
    if p.len() < 8 {
        return None;
    }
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
pub fn get_current_media() -> Option<ExternalMedia> {
    use std::process::Command;
    let fmt = "{{playerName}}|||{{title}}|||{{artist}}|||{{album}}|||{{mpris:artUrl}}|||{{status}}|||{{position}}|||{{mpris:length}}";
    let out = Command::new("playerctl")
        .args(["-p", "spotify,%any", "metadata", "--format", fmt])
        .output()
        .ok()?;
    if !out.status.success() {
        return None;
    }
    let txt = String::from_utf8_lossy(&out.stdout).trim().to_string();
    let p: Vec<&str> = txt.split("|||").collect();
    if p.len() < 8 || p[1].trim().is_empty() {
        return None;
    }
    let source = if p[0].to_lowercase().contains("spotify") {
        "Spotify".to_string()
    } else {
        p[0].to_string()
    };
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

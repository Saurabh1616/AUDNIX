use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::fs;
use std::path::PathBuf;
use std::sync::Mutex;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Settings {
    pub edge: String,
    pub edge_offset: f64,
    pub theme_mode: String,
    pub custom_accent: String,
    pub glass_opacity: f64,
    pub big_cover: bool,
    pub show_lyrics_on_notch: bool,
    pub normalize_volume: bool,
    pub crossfade_sec: u32,
    pub volume: f64,
    pub muted: bool,
    pub shuffle: bool,
    pub repeat: String,
    pub pin_open: bool,
    pub auto_hide_delay_ms: u32,
    pub hotkey_toggle: String,
    pub audio_output_id: String,
    pub launch_at_login: bool,
    pub sync_spotify: bool,
    #[serde(default)]
    pub spotify_client_id: String,
    #[serde(default)]
    pub spotify_access_token: String,
    #[serde(default)]
    pub spotify_refresh_token: String,
    #[serde(default)]
    pub spotify_token_expires_at: u64,
}

impl Default for Settings {
    fn default() -> Self {
        Self {
            edge: "right".into(),
            edge_offset: 0.42,
            theme_mode: "cover".into(),
            custom_accent: "#e88a4f".into(),
            glass_opacity: 0.88,
            big_cover: false,
            show_lyrics_on_notch: true,
            normalize_volume: true,
            crossfade_sec: 2,
            volume: 0.82,
            muted: false,
            shuffle: false,
            repeat: "off".into(),
            pin_open: false,
            auto_hide_delay_ms: 420,
            hotkey_toggle: "CommandOrControl+Shift+A".into(),
            audio_output_id: "default".into(),
            launch_at_login: false,
            sync_spotify: true,
            spotify_client_id: String::new(),
            spotify_access_token: String::new(),
            spotify_refresh_token: String::new(),
            spotify_token_expires_at: 0,
        }
    }
}

pub struct AppStore {
    pub dir: PathBuf,
    pub settings: Mutex<Settings>,
    pub library: Mutex<Value>,
    pub history: Mutex<Value>,
    pub session: Mutex<Value>,
}

impl AppStore {
    pub fn new() -> Self {
        let base = dirs::data_dir()
            .or_else(dirs::config_dir)
            .unwrap_or_else(|| PathBuf::from("."));
        let dir = base.join("AUDNIX").join("data");
        let _ = fs::create_dir_all(&dir);

        let settings: Settings = Self::load_json(&dir.join("settings.json"))
            .and_then(|v| serde_json::from_value(v).ok())
            .unwrap_or_default();

        let library = Self::load_json(&dir.join("library.json"))
            .unwrap_or_else(|| json!({ "liked": [], "artists": [], "playlists": [] }));
        let history = Self::load_json(&dir.join("history.json")).unwrap_or_else(|| json!([]));
        let session = Self::load_json(&dir.join("session.json")).unwrap_or_else(|| {
            json!({ "currentTrack": null, "positionSec": 0, "queue": [], "autoQueue": [] })
        });

        let lib_file = dir.join("library.json");
        if lib_file.exists() {
            let _ = fs::copy(&lib_file, dir.join("library.json.bak"));
        }

        Self {
            dir,
            settings: Mutex::new(settings),
            library: Mutex::new(library),
            history: Mutex::new(history),
            session: Mutex::new(session),
        }
    }

    fn load_json(path: &PathBuf) -> Option<Value> {
        let bak = path.with_file_name(format!(
            "{}.bak",
            path.file_name()?.to_string_lossy()
        ));
        for p in [path, &bak] {
            if let Ok(raw) = fs::read_to_string(p) {
                if let Ok(val) = serde_json::from_str::<Value>(&raw) {
                    return Some(val);
                }
            }
        }
        None
    }

    fn save_json(path: &PathBuf, val: &Value) {
        if let Some(parent) = path.parent() {
            let _ = fs::create_dir_all(parent);
        }
        let tmp = path.with_extension("tmp");
        if let Ok(txt) = serde_json::to_string_pretty(val) {
            if fs::write(&tmp, txt).is_ok() {
                let _ = fs::rename(&tmp, path);
            }
        }
    }

    pub fn get_all(&self) -> Value {
        json!({
            "settings": self.settings.lock().unwrap().clone(),
            "library": self.library.lock().unwrap().clone(),
            "history": self.history.lock().unwrap().clone(),
            "session": self.session.lock().unwrap().clone(),
            "dataDir": self.dir.to_string_lossy(),
        })
    }

    pub fn update_settings(&self, patch: Value) -> Settings {
        let mut s = self.settings.lock().unwrap();
        if let Ok(mut cur) = serde_json::to_value(&*s) {
            if let (Some(cobj), Some(pobj)) = (cur.as_object_mut(), patch.as_object()) {
                for (k, v) in pobj {
                    cobj.insert(k.clone(), v.clone());
                }
                if let Ok(next) = serde_json::from_value::<Settings>(cur) {
                    *s = next;
                }
            }
        }
        if let Ok(val) = serde_json::to_value(&*s) {
            Self::save_json(&self.dir.join("settings.json"), &val);
        }
        s.clone()
    }

    pub fn save_library(&self, lib: Value) -> Value {
        let mut l = self.library.lock().unwrap();
        *l = lib;
        Self::save_json(&self.dir.join("library.json"), &l);
        l.clone()
    }

    pub fn save_history(&self, hist: Value) -> Value {
        let mut h = self.history.lock().unwrap();
        *h = hist;
        Self::save_json(&self.dir.join("history.json"), &h);
        h.clone()
    }

    pub fn save_session(&self, sess: Value) -> Value {
        let mut ss = self.session.lock().unwrap();
        *ss = sess;
        Self::save_json(&self.dir.join("session.json"), &ss);
        ss.clone()
    }

    pub fn export_library(&self, target: &str) -> Result<(), String> {
        let payload = json!({
            "app": "AUDNIX",
            "version": env!("CARGO_PKG_VERSION"),
            "library": self.library.lock().unwrap().clone(),
        });
        let txt = serde_json::to_string_pretty(&payload).map_err(|e| e.to_string())?;
        fs::write(target, txt).map_err(|e| e.to_string())
    }

    pub fn import_library(&self, source: &str) -> Result<Value, String> {
        let raw = fs::read_to_string(source).map_err(|e| e.to_string())?;
        let parsed: Value = serde_json::from_str(&raw).map_err(|e| e.to_string())?;
        let incoming = parsed.get("library").cloned().unwrap_or(parsed);
        let mut lib = self.library.lock().unwrap();
        *lib = incoming;
        Self::save_json(&self.dir.join("library.json"), &lib);
        Ok(lib.clone())
    }
}

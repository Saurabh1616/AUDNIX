use crate::store::AppStore;
use crate::ytmusic::{ArtistCard, SearchResponse, Track};
use serde_json::{json, Value};
use std::time::{Duration, SystemTime, UNIX_EPOCH};

const API: &str = "https://api.spotify.com/v1";
const REDIRECT: &str = "http://127.0.0.1:43821/callback";
pub const DEFAULT_CLIENT_ID: &str = "98c41181e9d14a43a88a0bd4f081a14c";

fn now_sec() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0)
}

fn fmt_dur(ms: u64) -> String {
    let sec = ms / 1000;
    format!("{}:{:02}", sec / 60, sec % 60)
}

fn parse_spotify_track(t: &Value) -> Option<Track> {
    let id = t.get("id")?.as_str()?.to_string();
    let uri = t.get("uri").and_then(|v| v.as_str()).unwrap_or("").to_string();
    let title = t.get("name")?.as_str()?.to_string();
    let artist = t
        .get("artists")
        .and_then(|a| a.as_array())
        .map(|arr| {
            arr.iter()
                .filter_map(|x| x.get("name").and_then(|n| n.as_str()))
                .collect::<Vec<_>>()
                .join(", ")
        })
        .unwrap_or_else(|| "Unknown Artist".into());
    let ms = t.get("duration_ms").and_then(|v| v.as_u64()).unwrap_or(0);
    let cover = t
        .pointer("/album/images/0/url")
        .or_else(|| t.pointer("/album/images/1/url"))
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .to_string();
    Some(Track {
        kind: "track".into(),
        id: if uri.is_empty() { id } else { uri },
        title,
        artist,
        duration: fmt_dur(ms),
        duration_sec: ms / 1000,
        cover,
        source: "spotify".into(),
    })
}

pub async fn get_valid_token(store: &AppStore) -> Option<String> {
    let (stored_cid, access, refresh, exp) = {
        let s = store.settings.lock().unwrap();
        (
            s.spotify_client_id.clone(),
            s.spotify_access_token.clone(),
            s.spotify_refresh_token.clone(),
            s.spotify_token_expires_at,
        )
    };
    let client_id = if stored_cid.trim().is_empty() {
        DEFAULT_CLIENT_ID.to_string()
    } else {
        stored_cid
    };
    if !access.is_empty() && exp > now_sec() + 60 {
        return Some(access);
    }
    if refresh.is_empty() || client_id.is_empty() {
        return None;
    }

    let c = reqwest::Client::builder()
        .timeout(Duration::from_secs(10))
        .build()
        .ok()?;
    let res = c
        .post("https://accounts.spotify.com/api/token")
        .form(&[
            ("grant_type", "refresh_token"),
            ("refresh_token", &refresh),
            ("client_id", &client_id),
        ])
        .send()
        .await
        .ok()?;
    if !res.status().is_success() {
        return None;
    }
    let j: Value = res.json().await.ok()?;
    let new_access = j.get("access_token")?.as_str()?.to_string();
    let expires_in = j.get("expires_in").and_then(|v| v.as_u64()).unwrap_or(3600);
    let new_refresh = j
        .get("refresh_token")
        .and_then(|v| v.as_str())
        .map(|s| s.to_string())
        .unwrap_or(refresh);

    store.update_settings(json!({
        "spotifyAccessToken": new_access,
        "spotifyRefreshToken": new_refresh,
        "spotifyTokenExpiresAt": now_sec() + expires_in,
    }));
    Some(new_access)
}

pub async fn exchange_code(
    store: &AppStore,
    client_id: String,
    code: String,
    verifier: String,
) -> Result<bool, String> {
    let c = reqwest::Client::builder()
        .timeout(Duration::from_secs(10))
        .build()
        .map_err(|e| e.to_string())?;
    let res = c
        .post("https://accounts.spotify.com/api/token")
        .form(&[
            ("client_id", client_id.as_str()),
            ("grant_type", "authorization_code"),
            ("code", code.as_str()),
            ("redirect_uri", REDIRECT),
            ("code_verifier", verifier.as_str()),
        ])
        .send()
        .await
        .map_err(|e| e.to_string())?;
    if !res.status().is_success() {
        let body = res.text().await.unwrap_or_default();
        return Err(format!("Spotify token error: {}", body));
    }
    let j: Value = res.json().await.map_err(|e| e.to_string())?;
    let access = j["access_token"].as_str().unwrap_or("").to_string();
    let refresh = j["refresh_token"].as_str().unwrap_or("").to_string();
    let exp = j["expires_in"].as_u64().unwrap_or(3600);
    store.update_settings(json!({
        "spotifyClientId": client_id,
        "spotifyAccessToken": access,
        "spotifyRefreshToken": refresh,
        "spotifyTokenExpiresAt": now_sec() + exp,
    }));
    Ok(true)
}

pub async fn get_queue(store: &AppStore) -> Result<Vec<Track>, String> {
    let token = get_valid_token(store)
        .await
        .ok_or_else(|| "Spotify not connected".to_string())?;
    let res = reqwest::Client::new()
        .get(format!("{}/me/player/queue", API))
        .bearer_auth(token)
        .send()
        .await
        .map_err(|e| e.to_string())?;
    if !res.status().is_success() {
        return Err(format!("Queue HTTP {}", res.status()));
    }
    let j: Value = res.json().await.map_err(|e| e.to_string())?;
    let items = j
        .get("queue")
        .and_then(|v| v.as_array())
        .cloned()
        .unwrap_or_default();
    Ok(items.iter().filter_map(parse_spotify_track).collect())
}

pub async fn search(store: &AppStore, query: &str) -> Result<SearchResponse, String> {
    let token = get_valid_token(store)
        .await
        .ok_or_else(|| "Spotify not connected".to_string())?;
    let url = format!(
        "{}/search?type=track,artist&limit=15&q={}",
        API,
        urlencoding::encode(query)
    );
    let res = reqwest::Client::new()
        .get(url)
        .bearer_auth(token)
        .send()
        .await
        .map_err(|e| e.to_string())?;
    if !res.status().is_success() {
        return Err(format!("Search HTTP {}", res.status()));
    }
    let j: Value = res.json().await.map_err(|e| e.to_string())?;
    let artist = j.pointer("/artists/items/0").and_then(|a| {
        Some(ArtistCard {
            kind: "artist".into(),
            id: a.get("id")?.as_str()?.into(),
            name: a.get("name")?.as_str()?.into(),
            subtitle: "Spotify Artist".into(),
            avatar: a
                .pointer("/images/0/url")
                .and_then(|u| u.as_str())
                .unwrap_or("")
                .into(),
        })
    });
    let tracks = j
        .pointer("/tracks/items")
        .and_then(|v| v.as_array())
        .map(|arr| arr.iter().filter_map(parse_spotify_track).collect())
        .unwrap_or_default();
    Ok(SearchResponse { artist, tracks })
}

pub async fn play_uri(store: &AppStore, uri: &str) -> Result<bool, String> {
    let token = get_valid_token(store)
        .await
        .ok_or_else(|| "Spotify not connected".to_string())?;
    let res = reqwest::Client::new()
        .put(format!("{}/me/player/play", API))
        .bearer_auth(token)
        .json(&json!({ "uris": [uri] }))
        .send()
        .await
        .map_err(|e| e.to_string())?;
    Ok(res.status().is_success())
}

pub async fn current_track_info(store: &AppStore) -> Result<Value, String> {
    let token = get_valid_token(store)
        .await
        .ok_or_else(|| "Spotify not connected".to_string())?;
    let c = reqwest::Client::new();
    let res = c
        .get(format!("{}/me/player/currently-playing", API))
        .bearer_auth(&token)
        .send()
        .await
        .map_err(|e| e.to_string())?;
    if res.status().as_u16() == 204 || !res.status().is_success() {
        return Ok(json!({ "connected": true, "id": null, "liked": false }));
    }
    let j: Value = res.json().await.map_err(|e| e.to_string())?;
    let id = j
        .pointer("/item/id")
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .to_string();
    let mut liked = false;
    if !id.is_empty() {
        if let Ok(chk) = c
            .get(format!("{}/me/tracks/contains?ids={}", API, id))
            .bearer_auth(&token)
            .send()
            .await
        {
            if let Ok(arr) = chk.json::<Vec<bool>>().await {
                liked = arr.first().copied().unwrap_or(false);
            }
        }
    }
    Ok(json!({ "connected": true, "id": id, "liked": liked }))
}

pub async fn toggle_like_current(store: &AppStore, like: bool) -> Result<Value, String> {
    let token = get_valid_token(store)
        .await
        .ok_or_else(|| "Spotify not connected".to_string())?;
    let info = current_track_info(store).await?;
    let id = info["id"]
        .as_str()
        .filter(|s| !s.is_empty())
        .ok_or_else(|| "No active Spotify track".to_string())?
        .to_string();
    let url = format!("{}/me/tracks?ids={}", API, id);
    let c = reqwest::Client::new();
    let req = if like { c.put(url) } else { c.delete(url) };
    let res = req.bearer_auth(token).send().await.map_err(|e| e.to_string())?;
    if !res.status().is_success() {
        return Err(format!("Like HTTP {}", res.status()));
    }
    Ok(json!({ "ok": true, "id": id, "liked": like }))
}

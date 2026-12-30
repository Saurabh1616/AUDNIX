use regex::Regex;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::collections::HashSet;
use std::time::Duration;

const INNERTUBE_BASE: &str = "https://music.youtube.com/youtubei/v1";
const WEB_UA: &str = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
pub const IOS_UA: &str =
    "com.google.ios.youtube/20.10.4 (iPhone16,2; U; CPU iOS 18_3_2 like Mac OS X;)";

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Track {
    pub kind: String,
    pub id: String,
    pub title: String,
    pub artist: String,
    pub duration: String,
    pub duration_sec: u64,
    pub cover: String,
    pub source: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ArtistCard {
    pub kind: String,
    pub id: String,
    pub name: String,
    pub subtitle: String,
    pub avatar: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SearchResponse {
    pub artist: Option<ArtistCard>,
    pub tracks: Vec<Track>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct StreamInfo {
    pub url: String,
    pub mime_type: String,
    pub loudness_db: Option<f64>,
    pub duration_sec: u64,
    pub user_agent: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LyricLine {
    pub time: f64,
    pub text: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LyricsResponse {
    pub synced: bool,
    pub lines: Vec<LyricLine>,
}

fn client() -> reqwest::Client {
    reqwest::Client::builder()
        .timeout(Duration::from_secs(10))
        .build()
        .unwrap()
}

fn web_context() -> Value {
    json!({
        "client": {
            "clientName": "WEB_REMIX",
            "clientVersion": "1.20250115.01.00",
            "hl": "en",
            "gl": "US"
        }
    })
}

fn ios_context() -> Value {
    json!({
        "client": {
            "clientName": "IOS",
            "clientVersion": "20.10.4",
            "deviceMake": "Apple",
            "deviceModel": "iPhone16,2",
            "osName": "iPhone",
            "osVersion": "18.3.2.22D82",
            "hl": "en",
            "gl": "US"
        }
    })
}

fn extract_runs(val: Option<&Value>) -> String {
    val.and_then(|v| v.as_array())
        .map(|arr| {
            arr.iter()
                .filter_map(|r| r.get("text").and_then(|t| t.as_str()))
                .collect::<Vec<_>>()
                .join("")
        })
        .unwrap_or_default()
        .trim()
        .to_string()
}

fn best_thumb(val: Option<&Value>) -> String {
    let arr = match val.and_then(|v| v.as_array()) {
        Some(a) if !a.is_empty() => a,
        _ => return String::new(),
    };
    let best = arr
        .iter()
        .max_by_key(|t| t.get("width").and_then(|w| w.as_u64()).unwrap_or(0));
    let mut url = best
        .and_then(|b| b.get("url"))
        .and_then(|u| u.as_str())
        .unwrap_or("")
        .to_string();
    if url.starts_with("//") {
        url = format!("https:{}", url);
    }
    if url.contains("lh3.googleusercontent.com") {
        if let Ok(re) = Regex::new(r"=w\d+-h\d+") {
            url = re.replace(&url, "=w544-h544").to_string();
        }
    }
    url
}

fn parse_duration(s: &str) -> u64 {
    let parts: Vec<u64> = s
        .trim()
        .split(':')
        .filter_map(|p| p.parse::<u64>().ok())
        .collect();
    match parts.len() {
        2 => parts[0] * 60 + parts[1],
        3 => parts[0] * 3600 + parts[1] * 60 + parts[2],
        _ => 0,
    }
}

fn fmt_duration(sec: u64) -> String {
    if sec == 0 {
        return "0:00".into();
    }
    format!("{}:{:02}", sec / 60, sec % 60)
}

async fn post_web(endpoint: &str, mut body: Value) -> Result<Value, String> {
    body["context"] = web_context();
    let res = client()
        .post(format!("{}/{}?prettyPrint=false", INNERTUBE_BASE, endpoint))
        .header("User-Agent", WEB_UA)
        .header("Origin", "https://music.youtube.com")
        .header("Referer", "https://music.youtube.com/")
        .json(&body)
        .send()
        .await
        .map_err(|e| e.to_string())?;
    if !res.status().is_success() {
        return Err(format!("InnerTube {} HTTP {}", endpoint, res.status()));
    }
    res.json::<Value>().await.map_err(|e| e.to_string())
}

fn parse_list_item(item: &Value) -> (Option<ArtistCard>, Option<Track>) {
    let vid = item
        .pointer("/playlistItemData/videoId")
        .or_else(|| {
            item.pointer("/overlay/musicItemThumbnailOverlayRenderer/content/musicPlayButtonRenderer/playNavigationEndpoint/watchEndpoint/videoId")
        })
        .and_then(|v| v.as_str())
        .map(|s| s.to_string());

    let flex = match item.get("flexColumns").and_then(|v| v.as_array()) {
        Some(f) => f,
        None => return (None, None),
    };
    let title = extract_runs(
        flex.get(0)
            .and_then(|c| c.pointer("/musicResponsiveListItemFlexColumnRenderer/text/runs")),
    );
    let sub_text = extract_runs(
        flex.get(1)
            .and_then(|c| c.pointer("/musicResponsiveListItemFlexColumnRenderer/text/runs")),
    );
    let cover = best_thumb(item.pointer("/thumbnail/musicThumbnailRenderer/thumbnail/thumbnails"));

    let browse_id = flex
        .get(0)
        .and_then(|c| {
            c.pointer("/musicResponsiveListItemFlexColumnRenderer/text/runs/0/navigationEndpoint/browseEndpoint/browseId")
        })
        .and_then(|v| v.as_str())
        .unwrap_or("");

    if browse_id.starts_with("UC") && vid.is_none() && !title.is_empty() {
        return (
            Some(ArtistCard {
                kind: "artist".into(),
                id: browse_id.into(),
                name: title,
                subtitle: if sub_text.is_empty() {
                    "Artist".into()
                } else {
                    sub_text
                },
                avatar: cover,
            }),
            None,
        );
    }

    let video_id = match vid {
        Some(id) if !title.is_empty() => id,
        _ => return (None, None),
    };

    let mut artist = "Unknown Artist".to_string();
    let mut duration = "0:00".to_string();
    let mut duration_sec = 0u64;
    let time_re = Regex::new(r"^\d{1,2}:\d{2}(:\d{2})?$").unwrap();
    let skip = ["Song", "Video", "Single", "EP", "Album"];

    let non_time: Vec<String> = sub_text
        .split('•')
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty() && !skip.contains(&s.as_str()))
        .filter(|s| {
            if time_re.is_match(s) {
                duration = s.clone();
                duration_sec = parse_duration(s);
                false
            } else {
                true
            }
        })
        .collect();
    if let Some(a) = non_time.first() {
        artist = a.clone();
    }

    (
        None,
        Some(Track {
            kind: "track".into(),
            id: video_id,
            title,
            artist,
            duration,
            duration_sec,
            cover,
            source: "ytmusic".into(),
        }),
    )
}

pub async fn get_suggestions(query: &str) -> Vec<String> {
    let q = query.trim();
    if q.is_empty() {
        return vec![];
    }
    let data = match post_web("music/get_search_suggestions", json!({ "input": q })).await {
        Ok(d) => d,
        Err(_) => return vec![],
    };
    let mut out = Vec::new();
    if let Some(contents) = data.get("contents").and_then(|v| v.as_array()) {
        for sec in contents {
            if let Some(items) = sec
                .pointer("/searchSuggestionsSectionRenderer/contents")
                .and_then(|v| v.as_array())
            {
                for it in items {
                    let txt = extract_runs(it.pointer("/searchSuggestionRenderer/suggestion/runs"));
                    if !txt.is_empty() && !out.contains(&txt) {
                        out.push(txt);
                    }
                }
            }
        }
    }
    out.truncate(6);
    out
}

pub async fn search(query: &str) -> Result<SearchResponse, String> {
    let q = query.trim();
    if q.is_empty() {
        return Ok(SearchResponse {
            artist: None,
            tracks: vec![],
        });
    }

    // Direct YouTube / YouTube Music link
    if let Ok(re) = Regex::new(r"(?:v=|youtu\.be/|music\.youtube\.com/watch\?v=)([A-Za-z0-9_-]{11})")
    {
        if let Some(cap) = re.captures(q) {
            if let Ok(t) = get_track_info(&cap[1]).await {
                return Ok(SearchResponse {
                    artist: None,
                    tracks: vec![t],
                });
            }
        }
    }

    let data = post_web("search", json!({ "query": q })).await?;
    let sections = data
        .pointer("/contents/tabbedSearchResultsRenderer/tabs/0/tabRenderer/content/sectionListRenderer/contents")
        .and_then(|v| v.as_array())
        .cloned()
        .unwrap_or_default();

    let mut top_artist: Option<ArtistCard> = None;
    let mut tracks = Vec::new();
    let mut seen = HashSet::new();

    for sec in &sections {
        if let Some(card) = sec.get("musicCardShelfRenderer") {
            let title = extract_runs(card.pointer("/title/runs"));
            let sub = extract_runs(card.pointer("/subtitle/runs"));
            let thumb =
                best_thumb(card.pointer("/thumbnail/musicThumbnailRenderer/thumbnail/thumbnails"));
            let bid = card
                .pointer("/title/runs/0/navigationEndpoint/browseEndpoint/browseId")
                .and_then(|v| v.as_str())
                .unwrap_or("");
            if top_artist.is_none() && (bid.starts_with("UC") || sub.to_lowercase().contains("artist"))
            {
                top_artist = Some(ArtistCard {
                    kind: "artist".into(),
                    id: if bid.is_empty() {
                        title.clone()
                    } else {
                        bid.into()
                    },
                    name: title,
                    subtitle: sub,
                    avatar: thumb,
                });
            } else if let Some(vid) = card
                .pointer("/title/runs/0/navigationEndpoint/watchEndpoint/videoId")
                .and_then(|v| v.as_str())
            {
                if seen.insert(vid.to_string()) {
                    let clean_artist = sub
                        .split('•')
                        .map(|s| s.trim())
                        .find(|s| !["Song", "Video", "Single", "EP"].contains(s))
                        .unwrap_or("Unknown Artist")
                        .to_string();
                    tracks.push(Track {
                        kind: "track".into(),
                        id: vid.into(),
                        title,
                        artist: clean_artist,
                        duration: "0:00".into(),
                        duration_sec: 0,
                        cover: thumb,
                        source: "ytmusic".into(),
                    });
                }
            }
        }

        if let Some(contents) = sec
            .pointer("/musicShelfRenderer/contents")
            .and_then(|v| v.as_array())
        {
            for c in contents {
                if let Some(item) = c.get("musicResponsiveListItemRenderer") {
                    let (a, t) = parse_list_item(item);
                    if top_artist.is_none() {
                        top_artist = a;
                    }
                    if let Some(tr) = t {
                        if seen.insert(tr.id.clone()) {
                            tracks.push(tr);
                        }
                    }
                }
            }
        }
    }

    tracks.truncate(24);
    Ok(SearchResponse {
        artist: top_artist,
        tracks,
    })
}

/// Online Discover / Trending library (zero login required!)
pub async fn get_explore(category: &str) -> Result<Vec<Track>, String> {
    let cat = category.trim();
    if !cat.is_empty() && !cat.eq_ignore_ascii_case("trending") {
        let q = format!("{} top songs", cat);
        return Ok(search(&q).await?.tracks);
    }

    // Pull live trending songs directly from FEmusic_explore
    let data = post_web("browse", json!({ "browseId": "FEmusic_explore" })).await?;
    let mut tracks = Vec::new();
    let mut seen = HashSet::new();
    collect_tracks_recursive(&data, &mut tracks, &mut seen);
    if tracks.is_empty() {
        return Ok(search("global top hits songs").await?.tracks);
    }
    tracks.truncate(30);
    Ok(tracks)
}

fn collect_tracks_recursive(val: &Value, out: &mut Vec<Track>, seen: &mut HashSet<String>) {
    if out.len() >= 30 {
        return;
    }
    match val {
        Value::Object(map) => {
            if let Some(item) = map.get("musicResponsiveListItemRenderer") {
                let (_, t) = parse_list_item(item);
                if let Some(tr) = t {
                    if !tr.cover.is_empty() && seen.insert(tr.id.clone()) {
                        out.push(tr);
                    }
                }
                return;
            }
            if let Some(two_row) = map.get("musicTwoRowItemRenderer") {
                if let Some(vid) = two_row
                    .pointer("/navigationEndpoint/watchEndpoint/videoId")
                    .and_then(|v| v.as_str())
                {
                    let title = extract_runs(two_row.pointer("/title/runs"));
                    let sub = extract_runs(two_row.pointer("/subtitle/runs"));
                    let artist = sub.split('•').next().unwrap_or("Unknown Artist").trim().to_string();
                    let cover = best_thumb(
                        two_row.pointer("/thumbnailRenderer/musicThumbnailRenderer/thumbnail/thumbnails"),
                    );
                    if !title.is_empty() && !cover.is_empty() && seen.insert(vid.to_string()) {
                        out.push(Track {
                            kind: "track".into(),
                            id: vid.into(),
                            title,
                            artist,
                            duration: "0:00".into(),
                            duration_sec: 0,
                            cover,
                            source: "ytmusic".into(),
                        });
                    }
                }
                return;
            }
            for v in map.values() {
                collect_tracks_recursive(v, out, seen);
            }
        }
        Value::Array(arr) => {
            for v in arr {
                collect_tracks_recursive(v, out, seen);
            }
        }
        _ => {}
    }
}

pub async fn get_track_info(video_id: &str) -> Result<Track, String> {
    let body = json!({
        "context": ios_context(),
        "videoId": video_id
    });
    let res = client()
        .post(format!("{}/player?prettyPrint=false", INNERTUBE_BASE))
        .header("User-Agent", IOS_UA)
        .json(&body)
        .send()
        .await
        .map_err(|e| e.to_string())?;
    let data: Value = res.json().await.map_err(|e| e.to_string())?;
    let d = data
        .get("videoDetails")
        .ok_or_else(|| "Missing video details".to_string())?;
    let sec = d
        .get("lengthSeconds")
        .and_then(|v| v.as_str())
        .and_then(|s| s.parse::<u64>().ok())
        .unwrap_or(0);
    Ok(Track {
        kind: "track".into(),
        id: d
            .get("videoId")
            .and_then(|v| v.as_str())
            .unwrap_or(video_id)
            .into(),
        title: d
            .get("title")
            .and_then(|v| v.as_str())
            .unwrap_or("Untitled")
            .into(),
        artist: d
            .get("author")
            .and_then(|v| v.as_str())
            .unwrap_or("Unknown Artist")
            .into(),
        duration: fmt_duration(sec),
        duration_sec: sec,
        cover: best_thumb(d.pointer("/thumbnail/thumbnails")),
        source: "ytmusic".into(),
    })
}

/// Verified working IOS client audio stream resolver (HTTP 206 audio/mp4!)
pub async fn resolve_stream(video_id: &str) -> Result<StreamInfo, String> {
    let body = json!({
        "context": ios_context(),
        "videoId": video_id,
        "contentCheckOk": true,
        "racyCheckOk": true
    });
    let res = client()
        .post(format!("{}/player?prettyPrint=false", INNERTUBE_BASE))
        .header("User-Agent", IOS_UA)
        .json(&body)
        .send()
        .await
        .map_err(|e| e.to_string())?;
    let data: Value = res.json().await.map_err(|e| e.to_string())?;

    let formats = data
        .pointer("/streamingData/adaptiveFormats")
        .and_then(|v| v.as_array())
        .ok_or_else(|| "No adaptive formats returned".to_string())?;

    let mut audio_formats: Vec<&Value> = formats
        .iter()
        .filter(|f| {
            f.get("mimeType")
                .and_then(|m| m.as_str())
                .map(|m| m.starts_with("audio/"))
                .unwrap_or(false)
                && f.get("url").and_then(|u| u.as_str()).is_some()
        })
        .collect();

    audio_formats.sort_by_key(|f| {
        let mime = f.get("mimeType").and_then(|m| m.as_str()).unwrap_or("");
        let is_mp4 = if mime.contains("mp4") { 1 } else { 0 };
        let br = f.get("bitrate").and_then(|b| b.as_u64()).unwrap_or(0);
        std::cmp::Reverse((is_mp4, br))
    });

    let chosen = audio_formats
        .first()
        .ok_or_else(|| "No playable audio stream found for this track".to_string())?;

    let url = chosen["url"].as_str().unwrap().to_string();
    let mime_type = chosen["mimeType"]
        .as_str()
        .unwrap_or("audio/mp4")
        .split(';')
        .next()
        .unwrap_or("audio/mp4")
        .to_string();
    let loudness_db = data
        .pointer("/playerConfig/audioConfig/loudnessDb")
        .and_then(|v| v.as_f64());
    let duration_sec = data
        .pointer("/videoDetails/lengthSeconds")
        .and_then(|v| v.as_str())
        .and_then(|s| s.parse::<u64>().ok())
        .unwrap_or(0);

    Ok(StreamInfo {
        url,
        mime_type,
        loudness_db,
        duration_sec,
        user_agent: IOS_UA.to_string(),
    })
}

pub async fn get_related(video_id: &str) -> Vec<Track> {
    let data = match post_web(
        "next",
        json!({
            "videoId": video_id,
            "playlistId": format!("RDAMVM{}", video_id)
        }),
    )
    .await
    {
        Ok(d) => d,
        Err(_) => return vec![],
    };

    let contents = data
        .pointer("/contents/singleColumnMusicWatchNextResultsRenderer/tabbedRenderer/watchNextTabbedResultsRenderer/tabs/0/tabRenderer/content/musicQueueRenderer/content/playlistPanelRenderer/contents")
        .and_then(|v| v.as_array())
        .cloned()
        .unwrap_or_default();

    let mut tracks = Vec::new();
    for item in contents {
        if let Some(r) = item.get("playlistPanelVideoRenderer") {
            let vid = match r.get("videoId").and_then(|v| v.as_str()) {
                Some(id) if id != video_id => id.to_string(),
                _ => continue,
            };
            let title = extract_runs(r.pointer("/title/runs"));
            let sub = extract_runs(
                r.pointer("/longBylineText/runs")
                    .or_else(|| r.pointer("/shortBylineText/runs")),
            );
            let artist = sub
                .split('•')
                .next()
                .unwrap_or("Unknown Artist")
                .trim()
                .to_string();
            let duration = extract_runs(r.pointer("/lengthText/runs"));
            let dur_sec = parse_duration(&duration);
            tracks.push(Track {
                kind: "track".into(),
                id: vid,
                title,
                artist,
                duration: if duration.is_empty() {
                    "0:00".into()
                } else {
                    duration
                },
                duration_sec: dur_sec,
                cover: best_thumb(r.pointer("/thumbnail/thumbnails")),
                source: "ytmusic".into(),
            });
        }
    }
    tracks.truncate(16);
    tracks
}

fn parse_lrc(text: &str) -> Vec<LyricLine> {
    let re = Regex::new(r"\[(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?\]\s*(.*)").unwrap();
    let mut lines = Vec::new();
    for raw in text.lines() {
        if let Some(cap) = re.captures(raw) {
            let min: f64 = cap[1].parse().unwrap_or(0.0);
            let sec: f64 = cap[2].parse().unwrap_or(0.0);
            let ms: f64 = cap
                .get(3)
                .map(|m| {
                    let s = format!("{:0<3}", m.as_str());
                    s.parse::<f64>().unwrap_or(0.0)
                })
                .unwrap_or(0.0);
            let t = cap[4].trim();
            lines.push(LyricLine {
                time: min * 60.0 + sec + ms / 1000.0,
                text: if t.is_empty() { "♪".into() } else { t.into() },
            });
        }
    }
    lines
}

pub async fn get_lyrics(title: &str, artist: &str, duration_sec: u64) -> LyricsResponse {
    if title.trim().is_empty() {
        return LyricsResponse {
            synced: false,
            lines: vec![],
        };
    }

    let c = client();
    let mut url = format!(
        "https://lrclib.net/api/get?track_name={}&artist_name={}",
        urlencoding::encode(title),
        urlencoding::encode(artist)
    );
    if duration_sec > 0 {
        url.push_str(&format!("&duration={}", duration_sec));
    }

    if let Ok(res) = c
        .get(&url)
        .header("User-Agent", "AUDNIX/2.0 (https://github.com/Saurabh1616/AUDNIX)")
        .send()
        .await
    {
        if res.status().is_success() {
            if let Ok(j) = res.json::<Value>().await {
                if let Some(lrc) = j.get("syncedLyrics").and_then(|v| v.as_str()) {
                    let lines = parse_lrc(lrc);
                    if !lines.is_empty() {
                        return LyricsResponse {
                            synced: true,
                            lines,
                        };
                    }
                }
                if let Some(plain) = j.get("plainLyrics").and_then(|v| v.as_str()) {
                    let lines = plain
                        .lines()
                        .map(|l| LyricLine {
                            time: -1.0,
                            text: if l.trim().is_empty() {
                                "♪".into()
                            } else {
                                l.trim().into()
                            },
                        })
                        .collect();
                    return LyricsResponse {
                        synced: false,
                        lines,
                    };
                }
            }
        }
    }

    // Fallback search endpoint
    let s_url = format!(
        "https://lrclib.net/api/search?q={}",
        urlencoding::encode(&format!("{} {}", title, artist))
    );
    if let Ok(res) = c
        .get(&s_url)
        .header("User-Agent", "AUDNIX/2.0 (https://github.com/Saurabh1616/AUDNIX)")
        .send()
        .await
    {
        if let Ok(arr) = res.json::<Vec<Value>>().await {
            if let Some(first) = arr
                .iter()
                .find(|x| x.get("syncedLyrics").and_then(|v| v.as_str()).is_some())
                .or_else(|| arr.first())
            {
                if let Some(lrc) = first.get("syncedLyrics").and_then(|v| v.as_str()) {
                    let lines = parse_lrc(lrc);
                    if !lines.is_empty() {
                        return LyricsResponse {
                            synced: true,
                            lines,
                        };
                    }
                }
                if let Some(plain) = first.get("plainLyrics").and_then(|v| v.as_str()) {
                    return LyricsResponse {
                        synced: false,
                        lines: plain
                            .lines()
                            .map(|l| LyricLine {
                                time: -1.0,
                                text: if l.trim().is_empty() {
                                    "♪".into()
                                } else {
                                    l.trim().into()
                                },
                            })
                            .collect(),
                    };
                }
            }
        }
    }

    LyricsResponse {
        synced: false,
        lines: vec![],
    }
}

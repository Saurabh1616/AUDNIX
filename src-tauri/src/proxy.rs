use futures_util::StreamExt;
use std::collections::HashMap;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Arc;
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::{TcpListener, TcpStream};
use tokio::sync::RwLock;

#[derive(Clone)]
struct StreamEntry {
    url: String,
    mime: String,
    user_agent: String,
}

pub struct StreamProxy {
    port: u16,
    tokens: Arc<RwLock<HashMap<String, StreamEntry>>>,
    counter: Arc<AtomicU64>,
}

impl StreamProxy {
    pub async fn start() -> Self {
        let listener = TcpListener::bind("127.0.0.1:0")
            .await
            .expect("bind loopback stream proxy");
        let port = listener.local_addr().unwrap().port();
        let tokens: Arc<RwLock<HashMap<String, StreamEntry>>> =
            Arc::new(RwLock::new(HashMap::new()));
        let tokens_bg = tokens.clone();
        let client = reqwest::Client::builder()
            .build()
            .expect("build proxy reqwest client");

        tokio::spawn(async move {
            loop {
                if let Ok((stream, _)) = listener.accept().await {
                    let t = tokens_bg.clone();
                    let c = client.clone();
                    tokio::spawn(async move {
                        let _ = handle_conn(stream, t, c).await;
                    });
                }
            }
        });

        Self {
            port,
            tokens,
            counter: Arc::new(AtomicU64::new(1)),
        }
    }

    pub async fn register(&self, url: String, mime: String, user_agent: String) -> String {
        let id = self.counter.fetch_add(1, Ordering::Relaxed);
        let token = format!("{:x}", id);
        let mut map = self.tokens.write().await;
        if map.len() > 24 {
            map.clear();
        }
        map.insert(
            token.clone(),
            StreamEntry {
                url,
                mime,
                user_agent,
            },
        );
        format!("http://127.0.0.1:{}/stream/{}", self.port, token)
    }
}

async fn handle_conn(
    mut socket: TcpStream,
    tokens: Arc<RwLock<HashMap<String, StreamEntry>>>,
    client: reqwest::Client,
) -> Result<(), ()> {
    let mut buf = vec![0u8; 8192];
    let n = socket.read(&mut buf).await.map_err(|_| ())?;
    if n == 0 {
        return Ok(());
    }
    let req_text = String::from_utf8_lossy(&buf[..n]);
    let first_line = req_text.lines().next().unwrap_or("");
    let mut parts = first_line.split_whitespace();
    let method = parts.next().unwrap_or("GET");
    let path = parts.next().unwrap_or("/");

    if method == "OPTIONS" {
        let resp = "HTTP/1.1 204 No Content\r\nAccess-Control-Allow-Origin: *\r\nAccess-Control-Allow-Headers: Range\r\nAccess-Control-Allow-Methods: GET, HEAD, OPTIONS\r\n\r\n";
        let _ = socket.write_all(resp.as_bytes()).await;
        return Ok(());
    }

    let token = match path.strip_prefix("/stream/") {
        Some(t) => t.split('?').next().unwrap_or("").to_string(),
        None => {
            let _ = socket
                .write_all(b"HTTP/1.1 404 Not Found\r\nContent-Length: 0\r\n\r\n")
                .await;
            return Ok(());
        }
    };

    let entry = {
        let map = tokens.read().await;
        map.get(&token).cloned()
    };

    let entry = match entry {
        Some(e) => e,
        None => {
            let _ = socket
                .write_all(b"HTTP/1.1 404 Not Found\r\nContent-Length: 0\r\n\r\n")
                .await;
            return Ok(());
        }
    };

    let mut range_hdr: Option<String> = None;
    for line in req_text.lines().skip(1) {
        if let Some((k, v)) = line.split_once(':') {
            if k.trim().eq_ignore_ascii_case("range") {
                range_hdr = Some(v.trim().to_string());
            }
        }
    }

    let mut up = client
        .get(&entry.url)
        .header("User-Agent", &entry.user_agent)
        .header("Accept", "*/*");
    if let Some(r) = range_hdr {
        up = up.header("Range", r);
    }

    let res = match up.send().await {
        Ok(r) => r,
        Err(_) => {
            let _ = socket
                .write_all(b"HTTP/1.1 502 Bad Gateway\r\nContent-Length: 0\r\n\r\n")
                .await;
            return Ok(());
        }
    };

    let status = res.status().as_u16();
    let status_text = res.status().canonical_reason().unwrap_or("OK");
    let content_type = res
        .headers()
        .get("content-type")
        .and_then(|v| v.to_str().ok())
        .unwrap_or(&entry.mime)
        .to_string();
    let content_len = res
        .headers()
        .get("content-length")
        .and_then(|v| v.to_str().ok())
        .map(|s| s.to_string());
    let content_range = res
        .headers()
        .get("content-range")
        .and_then(|v| v.to_str().ok())
        .map(|s| s.to_string());

    let mut header = format!(
        "HTTP/1.1 {} {}\r\nContent-Type: {}\r\nAccept-Ranges: bytes\r\nAccess-Control-Allow-Origin: *\r\nAccess-Control-Expose-Headers: Content-Range, Content-Length, Accept-Ranges\r\nCache-Control: no-store\r\nConnection: close\r\n",
        status, status_text, content_type
    );
    if let Some(cl) = content_len {
        header.push_str(&format!("Content-Length: {}\r\n", cl));
    }
    if let Some(cr) = content_range {
        header.push_str(&format!("Content-Range: {}\r\n", cr));
    }
    header.push_str("\r\n");

    if socket.write_all(header.as_bytes()).await.is_err() {
        return Ok(());
    }
    if method == "HEAD" {
        return Ok(());
    }

    let mut body = res.bytes_stream();
    while let Some(chunk) = body.next().await {
        match chunk {
            Ok(bytes) => {
                if socket.write_all(&bytes).await.is_err() {
                    break;
                }
            }
            Err(_) => break,
        }
    }

    Ok(())
}

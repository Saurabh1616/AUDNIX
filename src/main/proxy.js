'use strict';

/**
 * Local loopback streaming proxy for clean HTTP Range audio playback
 * inside Electron without CORS/Origin blocks. Nothing is ever saved to disk.
 */

const http = require('http');
const https = require('https');
const crypto = require('crypto');

class StreamProxy {
  constructor() {
    this.tokens = new Map();
    this.server = null;
    this.port = 0;
  }

  start() {
    return new Promise((resolve) => {
      if (this.server) return resolve(this.port);
      this.server = http.createServer((req, res) => this._handle(req, res));
      this.server.listen(0, '127.0.0.1', () => {
        this.port = this.server.address().port;
        resolve(this.port);
      });
    });
  }

  register(remoteUrl, mimeType = 'audio/mp4') {
    const token = crypto.randomBytes(12).toString('hex');
    this.tokens.set(token, { url: remoteUrl, mimeType, ts: Date.now() });
    // Keep only recent 20 stream entries
    if (this.tokens.size > 20) {
      const oldest = Array.from(this.tokens.keys())[0];
      this.tokens.delete(oldest);
    }
    return `http://127.0.0.1:${this.port}/stream/${token}`;
  }

  _handle(req, res) {
    const match = (req.url || '').match(/^\/stream\/([a-f0-9]+)$/);
    if (!match) {
      res.writeHead(404);
      res.end('Not found');
      return;
    }
    const entry = this.tokens.get(match[1]);
    if (!entry) {
      res.writeHead(404);
      res.end('Stream expired');
      return;
    }

    const parsed = new URL(entry.url);
    const client = parsed.protocol === 'https:' ? https : http;
    const headers = {
      'User-Agent': 'com.google.android.apps.youtube.music/7.27.52 (Linux; U; Android 14)',
      Accept: '*/*',
    };
    if (req.headers.range) {
      headers.Range = req.headers.range;
    }

    const upstream = client.request(
      parsed,
      { method: 'GET', headers },
      (upRes) => {
        const outHeaders = {
          'Content-Type': upRes.headers['content-type'] || entry.mimeType,
          'Accept-Ranges': 'bytes',
          'Access-Control-Allow-Origin': '*',
          'Cache-Control': 'no-store',
        };
        if (upRes.headers['content-length']) {
          outHeaders['Content-Length'] = upRes.headers['content-length'];
        }
        if (upRes.headers['content-range']) {
          outHeaders['Content-Range'] = upRes.headers['content-range'];
        }
        res.writeHead(upRes.statusCode || 200, outHeaders);
        upRes.pipe(res);
      }
    );

    upstream.on('error', () => {
      if (!res.headersSent) res.writeHead(502);
      res.end('Upstream error');
    });

    req.on('close', () => {
      upstream.destroy();
    });

    upstream.end();
  }

  stop() {
    if (this.server) {
      this.server.close();
      this.server = null;
    }
  }
}

module.exports = { StreamProxy };

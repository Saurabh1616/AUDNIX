'use strict';

/**
 * Reliable cross-platform HTML5 + optional Web Audio playback engine.
 * Never silences audio if AudioContext suspends or CORS restricts analyser reads.
 */
(function (global) {
  class AudioEngine {
    constructor() {
      this.el = new Audio();
      this.el.preload = 'auto';
      // Local loopback proxy sends Access-Control-Allow-Origin: *, so anonymous works cleanly
      this.el.crossOrigin = 'anonymous';

      this.baseVolume = 0.82;
      this.muted = false;
      this.normalizeDb = 0;
      this.normalizeEnabled = true;
      this.fadeMultiplier = 1;
      this.ctx = null;
      this.analyser = null;
      this.freqData = null;
      this.usingWebAudio = false;
      this.rafId = null;
      this.onBars = null;
    }

    _applyVolume() {
      const base = this.muted ? 0 : this.baseVolume * this.fadeMultiplier;
      let norm = 1;
      if (this.normalizeEnabled && typeof this.normalizeDb === 'number' && this.normalizeDb !== 0) {
        const delta = Math.max(-6, Math.min(4, -this.normalizeDb));
        norm = Math.pow(10, delta / 28);
      }
      // Always keep plain element volume audible and clamped 0..1 when not routed through GainNode
      const vol = Math.max(0, Math.min(1, base * norm));
      this.el.volume = vol;
      this.el.muted = this.muted;
    }

    _tryConnectAnalyser() {
      if (this.usingWebAudio) {
        if (this.ctx?.state === 'suspended') this.ctx.resume().catch(() => {});
        return;
      }
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        this.ctx = new AC();
        if (this.ctx.state === 'suspended') {
          this.ctx.resume().catch(() => {});
        }
        const src = this.ctx.createMediaElementSource(this.el);
        this.analyser = this.ctx.createAnalyser();
        this.analyser.fftSize = 64;
        this.analyser.smoothingTimeConstant = 0.74;
        this.freqData = new Uint8Array(this.analyser.frequencyBinCount);
        src.connect(this.analyser);
        this.analyser.connect(this.ctx.destination);
        this.usingWebAudio = true;
      } catch {
        this.usingWebAudio = false;
      }
    }

    setVolume(v) {
      this.baseVolume = Math.max(0, Math.min(1, Number(v)));
      this._applyVolume();
    }

    setMuted(m) {
      this.muted = Boolean(m);
      this._applyVolume();
    }

    setNormalize(enabled, loudnessDb = null) {
      this.normalizeEnabled = Boolean(enabled);
      if (typeof loudnessDb === 'number') this.normalizeDb = loudnessDb;
      this._applyVolume();
    }

    setFadeMultiplier(mult) {
      this.fadeMultiplier = Math.max(0, Math.min(1, mult));
      this._applyVolume();
    }

    async setOutputDevice(deviceId) {
      if (typeof this.el.setSinkId === 'function' && deviceId) {
        try {
          await this.el.setSinkId(deviceId);
        } catch {}
      }
    }

    async playUrl(url, startSec = 0, loudnessDb = null) {
      this.normalizeDb = typeof loudnessDb === 'number' ? loudnessDb : 0;
      this.el.src = url;
      this.el.currentTime = Math.max(0, startSec || 0);
      this._applyVolume();

      // Play first so sound ALWAYS starts cleanly on WebView2/WKWebView/WebKitGTK
      await this.el.play();
      // Attach analyser only after audio is verified running (best-effort)
      this._tryConnectAnalyser();
      this._startMeter();
    }

    async togglePlay() {
      if (this.el.paused) {
        this._applyVolume();
        await this.el.play();
        if (this.ctx?.state === 'suspended') this.ctx.resume().catch(() => {});
        this._startMeter();
        return true;
      } else {
        this.el.pause();
        return false;
      }
    }

    pause() {
      this.el.pause();
    }

    seek(sec) {
      if (!Number.isFinite(sec)) return;
      this.el.currentTime = Math.max(0, Math.min(this.el.duration || 0, sec));
    }

    _startMeter() {
      if (this.rafId || !this.onBars) return;
      const tick = () => {
        if (!this.el.paused && this.analyser && this.freqData) {
          this.analyser.getByteFrequencyData(this.freqData);
          const idx = [1, 3, 5, 8, 12];
          const bars = idx.map((k) => Math.max(0.18, (this.freqData[k] || 0) / 255));
          const sum = bars.reduce((a, b) => a + b, 0);
          if (sum > 1.0) this.onBars(bars, true);
        }
        this.rafId = requestAnimationFrame(tick);
      };
      this.rafId = requestAnimationFrame(tick);
    }

    stopMeter() {
      if (this.rafId) {
        cancelAnimationFrame(this.rafId);
        this.rafId = null;
      }
    }
  }

  global.AudnixAudio = AudioEngine;
})(window);

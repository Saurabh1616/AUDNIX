'use strict';

/**
 * Web Audio playback engine with live 5-band notch spectrum analyser,
 * loudness normalization, smooth fade-in/out, sleep-timer fade, and output device routing.
 */
(function (global) {
  class AudioEngine {
    constructor() {
      this.el = new Audio();
      this.el.crossOrigin = 'anonymous';
      this.el.preload = 'auto';

      this.ctx = null;
      this.source = null;
      this.gainNode = null;
      this.analyser = null;
      this.freqData = null;

      this.baseVolume = 0.78;
      this.muted = false;
      this.normalizeDb = 0;
      this.normalizeEnabled = true;
      this.fadeMultiplier = 1;
      this.rafId = null;
      this.onBars = null;
    }

    _ensureGraph() {
      if (this.ctx) {
        if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
        return;
      }
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        this.ctx = new AC();
        this.source = this.ctx.createMediaElementSource(this.el);
        this.gainNode = this.ctx.createGain();
        this.analyser = this.ctx.createAnalyser();
        this.analyser.fftSize = 64;
        this.analyser.smoothingTimeConstant = 0.76;
        this.freqData = new Uint8Array(this.analyser.frequencyBinCount);

        this.source.connect(this.gainNode);
        this.gainNode.connect(this.analyser);
        this.analyser.connect(this.ctx.destination);
        this._applyGain();
      } catch {
        // Fallback to native element volume
      }
    }

    _applyGain() {
      const target = this.muted ? 0 : this.baseVolume * this.fadeMultiplier;
      let normFactor = 1;
      if (this.normalizeEnabled && typeof this.normalizeDb === 'number') {
        // Map YouTube loudnessDb toward -14 LUFS gently
        const delta = Math.max(-9, Math.min(6, -this.normalizeDb));
        normFactor = Math.pow(10, delta / 26);
      }
      const finalGain = Math.max(0, Math.min(1.5, target * normFactor));
      if (this.gainNode && this.ctx) {
        this.gainNode.gain.setTargetAtTime(finalGain, this.ctx.currentTime, 0.04);
        this.el.volume = 1;
      } else {
        this.el.volume = Math.max(0, Math.min(1, target));
      }
    }

    setVolume(v) {
      this.baseVolume = Math.max(0, Math.min(1, Number(v)));
      this._applyGain();
    }

    setMuted(m) {
      this.muted = Boolean(m);
      this._applyGain();
    }

    setNormalize(enabled, loudnessDb = null) {
      this.normalizeEnabled = Boolean(enabled);
      if (typeof loudnessDb === 'number') this.normalizeDb = loudnessDb;
      this._applyGain();
    }

    setFadeMultiplier(mult) {
      this.fadeMultiplier = Math.max(0, Math.min(1, mult));
      this._applyGain();
    }

    async setOutputDevice(deviceId) {
      if (typeof this.el.setSinkId === 'function' && deviceId) {
        try {
          await this.el.setSinkId(deviceId);
        } catch {
          // unsupported
        }
      }
    }

    async playUrl(url, startSec = 0, loudnessDb = null) {
      this._ensureGraph();
      this.normalizeDb = typeof loudnessDb === 'number' ? loudnessDb : 0;
      this.el.src = url;
      this.el.currentTime = Math.max(0, startSec || 0);
      this._applyGain();
      await this.el.play();
      this._startMeter();
    }

    async togglePlay() {
      this._ensureGraph();
      if (this.el.paused) {
        await this.el.play();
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
          const buckets = [1, 3, 5, 8, 12];
          const bars = buckets.map((idx) => Math.max(0.18, (this.freqData[idx] || 0) / 255));
          this.onBars(bars, true);
        } else {
          this.onBars([0.2, 0.25, 0.22, 0.28, 0.18], !this.el.paused);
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

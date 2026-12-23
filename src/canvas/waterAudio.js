/* ==========================================================================
   Procedural Water Acoustics (Web Audio API, Zero External Files)
   Muted by default; when toggled on, produces delicate crystal droplets,
   soft glass chimes, and airy micro-effervescence.
   ========================================================================== */

(function (global) {
  'use strict';

  const AquaAudio = {
    ctx: null,
    enabled: false,

    ensureContext() {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return null;
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    },

    toggle() {
      this.enabled = !this.enabled;
      if (this.enabled) {
        this.ensureContext();
        this.playDroplet(0.5);
      }
      return this.enabled;
    },

    // Authentic rising pitch chirp of a resonant water droplet
    playDroplet(panNorm = 0.5) {
      if (!this.enabled) return;
      const ctx = this.ensureContext();
      if (!ctx) return;

      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const baseFreq = 520 + panNorm * 320 + (Math.random() - 0.5) * 80;

      osc.type = 'sine';
      osc.frequency.setValueAtTime(baseFreq * 0.72, now);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.85, now + 0.085);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.065, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.18);
    },

    // Soft crystal glass resonance on opening a bottle dossier
    playGlassChime(isSparkling = false) {
      if (!this.enabled) return;
      const ctx = this.ensureContext();
      if (!ctx) return;

      const now = ctx.currentTime;
      const freqs = isSparkling ? [1046.5, 1567.98] : [880, 1318.5];
      freqs.forEach((f, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(f, now + idx * 0.02);
        gain.gain.setValueAtTime(0.0001, now + idx * 0.02);
        gain.gain.exponentialRampToValueAtTime(0.032 / (idx + 1), now + idx * 0.02 + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.02 + 0.55);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + idx * 0.02);
        osc.stop(now + idx * 0.02 + 0.58);
      });

      if (isSparkling) {
        // Subtle high-pass filtered effervescence shimmer
        const bufSize = Math.floor(ctx.sampleRate * 0.28);
        const noiseBuf = ctx.createBuffer(1, bufSize, ctx.sampleRate);
        const data = noiseBuf.getChannelData(0);
        for (let i = 0; i < bufSize; i++) {
          data[i] = (Math.random() * 2 - 1) * (Math.random() > 0.72 ? 1 : 0.15);
        }
        const src = ctx.createBufferSource();
        src.buffer = noiseBuf;
        const hp = ctx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.setValueAtTime(5600, now);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, now);
        g.gain.exponentialRampToValueAtTime(0.025, now + 0.04);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);
        src.connect(hp);
        hp.connect(g);
        g.connect(ctx.destination);
        src.start(now);
      }
    },
  };

  global.AquaAudio = AquaAudio;
})(window);

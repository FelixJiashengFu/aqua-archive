/* ==========================================================================
   Optical Water Surface & Effervescence Engine
   Real 2D wave-equation heightfield + sunlit caustic light filaments +
   calibrated CO2 micro-bubble buoyancy physics.
   ========================================================================== */

(function (global) {
  'use strict';

  const AquaWaterEngine = {
    heroCanvas: null,
    ctx: null,
    width: 0,
    height: 0,
    dpr: 1,
    rafId: null,
    reducedMotion: false,
    time: 0,

    // Interactive 2D ripple grid (coarse resolution for silky 60fps everywhere)
    gridW: 112,
    gridH: 64,
    bufA: null,
    bufB: null,
    damping: 0.968,

    // Dynamic ambient tint & carbonation theme controlled by Hero Featured Pour
    theme: {
      tintRGB: [46, 162, 184],    // Caustic aqua default
      accentRGB: [12, 105, 132],
      effervescence: 0.18,        // 0..1 bubble density
      bubbleScale: 1.0,
      targetTintRGB: [46, 162, 184],
      targetEff: 0.18,
    },

    // Micro-bubbles / suspended luminous motes
    bubbles: [],
    ripples: [], // Expanding analytical crisp Fresnel rings layered over wave caustics
    lastPointer: { x: -999, y: -999, t: 0 },

    init(canvasId) {
      this.heroCanvas = document.getElementById(canvasId);
      if (!this.heroCanvas) return;
      this.ctx = this.heroCanvas.getContext('2d', { alpha: true });
      this.reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

      this.bufA = new Float32Array(this.gridW * this.gridH);
      this.bufB = new Float32Array(this.gridW * this.gridH);

      this.resize();
      this.seedBubbles();
      this.bindEvents();

      // Gentle welcoming ripple shortly after load
      setTimeout(() => {
        if (!this.reducedMotion) {
          this.drop(this.width * 0.68, this.height * 0.48, 1.0, true);
        }
      }, 420);

      if (this.reducedMotion) {
        this.renderStaticFrame();
      } else {
        this.loop();
      }
    },

    setWaterMood(opts) {
      if (!opts) return;
      if (opts.tintRGB) this.theme.targetTintRGB = opts.tintRGB.slice();
      if (typeof opts.effervescence === 'number') this.theme.targetEff = opts.effervescence;
      if (typeof opts.bubbleScale === 'number') this.theme.bubbleScale = opts.bubbleScale;
      // Trigger a serene visual wave when switching featured pour
      if (this.width && this.height && !this.reducedMotion) {
        this.drop(this.width * 0.72, this.height * 0.5, 1.15, true);
      }
    },

    resize() {
      if (!this.heroCanvas) return;
      const rect = this.heroCanvas.parentElement.getBoundingClientRect();
      this.width = Math.max(320, rect.width);
      this.height = Math.max(480, rect.height);
      this.dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.heroCanvas.width = Math.round(this.width * this.dpr);
      this.heroCanvas.height = Math.round(this.height * this.dpr);
      this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    },

    seedBubbles() {
      this.bubbles = [];
      const count = 52;
      for (let i = 0; i < count; i++) {
        this.bubbles.push(this.makeBubble(true));
      }
    },

    makeBubble(randomY) {
      const fine = Math.random();
      return {
        x: Math.random() * this.width,
        y: randomY ? Math.random() * this.height : this.height + 10 + Math.random() * 60,
        r: 1.1 + Math.pow(fine, 2.2) * 4.2,
        vy: 14 + Math.random() * 28,
        vxAmp: 4 + Math.random() * 12,
        phase: Math.random() * Math.PI * 2,
        freq: 0.7 + Math.random() * 1.4,
        alpha: 0.16 + Math.random() * 0.34,
      };
    },

    bindEvents() {
      let resizeTimer = null;
      window.addEventListener('resize', () => {
        clearTimeout(resizeTimer);
        resizeTimer = setTimeout(() => {
          this.resize();
          if (this.reducedMotion) this.renderStaticFrame();
        }, 120);
      });

      const hero = this.heroCanvas.parentElement;
      if (!hero) return;

      hero.addEventListener('pointermove', (e) => {
        if (this.reducedMotion) return;
        const rect = hero.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;
        const now = performance.now();
        const dx = x - this.lastPointer.x;
        const dy = y - this.lastPointer.y;
        const dist = Math.hypot(dx, dy);
        if (dist > 14 && now - this.lastPointer.t > 24) {
          this.disturbGrid(x, y, Math.min(1.0, dist / 45) * 0.65);
          if (dist > 34) {
            this.ripples.push({
              x, y, r: 4, maxR: 85 + Math.random() * 45,
              alpha: 0.26, speed: 52 + Math.random() * 20, width: 1.0,
            });
          }
          this.lastPointer = { x, y, t: now };
        }
      }, { passive: true });

      hero.addEventListener('pointerdown', (e) => {
        // Ignore direct clicks on buttons/controls so they feel crisp without clutter
        if (e.target && e.target.closest('button, a, input, select')) return;
        const rect = hero.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;
        this.drop(x, y, 1.25, false);
        if (global.AquaAudio && global.AquaAudio.enabled) {
          global.AquaAudio.playDroplet(x / Math.max(1, this.width));
        }
      });
    },

    disturbGrid(x, y, strength) {
      const gx = Math.floor((x / this.width) * (this.gridW - 2)) + 1;
      const gy = Math.floor((y / this.height) * (this.gridH - 2)) + 1;
      const radius = 2;
      for (let j = -radius; j <= radius; j++) {
        for (let i = -radius; i <= radius; i++) {
          const ix = gx + i;
          const iy = gy + j;
          if (ix > 1 && ix < this.gridW - 2 && iy > 1 && iy < this.gridH - 2) {
            const falloff = Math.max(0, 1 - Math.hypot(i, j) / (radius + 0.6));
            this.bufA[iy * this.gridW + ix] += strength * 3.8 * falloff;
          }
        }
      }
    },

    drop(x, y, strength = 1.0, silent = false) {
      this.disturbGrid(x, y, strength * 1.4);
      // 3 nested concentric capillary wave rings
      for (let k = 0; k < 3; k++) {
        this.ripples.push({
          x,
          y,
          r: 4 + k * 9,
          maxR: (190 + k * 55) * strength,
          alpha: (0.42 - k * 0.11),
          speed: 78 - k * 8,
          width: 1.5 - k * 0.35,
          delay: k * 0.08,
        });
      }
      if (!silent && this.ripples.length > 36) {
        this.ripples.splice(0, this.ripples.length - 36);
      }
    },

    stepWaveGrid() {
      const w = this.gridW;
      const h = this.gridH;
      const a = this.bufA;
      const b = this.bufB;
      const damp = this.damping;

      for (let y = 1; y < h - 1; y++) {
        const row = y * w;
        for (let x = 1; x < w - 1; x++) {
          const idx = row + x;
          const val = (a[idx - 1] + a[idx + 1] + a[idx - w] + a[idx + w]) * 0.5 - b[idx];
          b[idx] = val * damp;
        }
      }
      // Swap buffers
      this.bufA = b;
      this.bufB = a;
    },

    drawCausticField(ctx, t) {
      const w = this.width;
      const h = this.height;
      const [tr, tg, tb] = this.theme.tintRGB;

      // Soft luminous sunlit pool gradient
      const bgGrad = ctx.createRadialGradient(
        w * 0.72 + Math.sin(t * 0.25) * 30,
        h * 0.26 + Math.cos(t * 0.21) * 20,
        20,
        w * 0.55,
        h * 0.5,
        Math.max(w, h) * 0.9
      );
      bgGrad.addColorStop(0, `rgba(${tr}, ${tg}, ${tb}, 0.13)`);
      bgGrad.addColorStop(0.45, `rgba(${tr}, ${tg}, ${tb}, 0.045)`);
      bgGrad.addColorStop(1, 'rgba(247, 251, 253, 0)');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, w, h);

      // Organic sunlit caustic ribbons (superposition of refracted harmonic waves)
      ctx.save();
      ctx.globalCompositeOperation = 'screen';

      const ribbons = 7;
      for (let i = 0; i < ribbons; i++) {
        const ratio = i / ribbons;
        const baseY = h * (0.12 + ratio * 0.82);
        ctx.beginPath();
        const steps = 28;
        for (let s = 0; s <= steps; s++) {
          const u = s / steps;
          const x = u * w;
          const wave1 = Math.sin(u * 4.8 + t * (0.42 + i * 0.05) + i * 1.3) * (24 + i * 3);
          const wave2 = Math.cos(u * 8.2 - t * (0.31 + i * 0.04) + i * 0.8) * 14;
          const wave3 = Math.sin(u * 2.4 + t * 0.19) * 18;
          const y = baseY + wave1 + wave2 + wave3;
          if (s === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = `rgba(255, 255, 255, ${0.26 + (i % 3) * 0.08})`;
        ctx.lineWidth = 1.6 + (i % 2) * 1.4;
        ctx.stroke();

        // Companion tinted caustic shimmer offset by 3px (chromatic dispersion)
        ctx.strokeStyle = `rgba(${tr}, ${tg}, ${tb}, ${0.085 + (i % 2) * 0.03})`;
        ctx.lineWidth = 6 + (i % 3) * 3;
        ctx.stroke();
      }

      // Luminous caustic lenses (soft swimming pools of refracted sunlight)
      for (let c = 0; c < 9; c++) {
        const cx = ((c * 0.137 + 0.07) * w) + Math.sin(t * (0.28 + c * 0.04) + c * 2.1) * 62;
        const cy = ((c * 0.193 + 0.14) % 0.82) * h + Math.cos(t * (0.22 + c * 0.03) + c * 1.7) * 44;
        const rx = 68 + Math.sin(t * 0.5 + c) * 24;
        const ry = 32 + Math.cos(t * 0.45 + c * 1.4) * 12;
        const angle = Math.sin(t * 0.2 + c) * 0.45;

        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(angle);
        const rad = ctx.createRadialGradient(0, 0, 2, 0, 0, rx);
        rad.addColorStop(0, 'rgba(255, 255, 255, 0.30)');
        rad.addColorStop(0.55, `rgba(${tr}, ${tg}, ${tb}, 0.075)`);
        rad.addColorStop(1, 'rgba(255, 255, 255, 0)');
        ctx.fillStyle = rad;
        ctx.scale(1, ry / rx);
        ctx.beginPath();
        ctx.arc(0, 0, rx, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      ctx.restore();

      // Subtle soft caustic shimmer halos where interactive waves are most active (no discrete grid dots!)
      const gw = this.gridW;
      const gh = this.gridH;
      const cellW = w / gw;
      const cellH = h / gh;
      const a = this.bufA;
      let peakEnergy = 0;
      let peakX = w * 0.5;
      let peakY = h * 0.5;

      for (let y = 3; y < gh - 3; y += 3) {
        const row = y * gw;
        for (let x = 3; x < gw - 3; x += 3) {
          const idx = row + x;
          const dx = a[idx + 1] - a[idx - 1];
          const dy = a[idx + gw] - a[idx - gw];
          const energy = dx * dx + dy * dy;
          if (energy > peakEnergy) {
            peakEnergy = energy;
            peakX = x * cellW;
            peakY = y * cellH;
          }
        }
      }

      if (peakEnergy > 0.04) {
        const glowAlpha = Math.min(0.18, Math.sqrt(peakEnergy) * 0.07);
        const glowR = 90 + Math.min(110, Math.sqrt(peakEnergy) * 36);
        const shimmer = ctx.createRadialGradient(peakX, peakY, 4, peakX, peakY, glowR);
        shimmer.addColorStop(0, `rgba(255, 255, 255, ${glowAlpha * 1.4})`);
        shimmer.addColorStop(0.45, `rgba(${tr}, ${tg}, ${tb}, ${glowAlpha * 0.55})`);
        shimmer.addColorStop(1, 'rgba(255, 255, 255, 0)');
        ctx.fillStyle = shimmer;
        ctx.beginPath();
        ctx.arc(peakX, peakY, glowR, 0, Math.PI * 2);
        ctx.fill();
      }
    },

    drawRipples(ctx, dt) {
      const [tr, tg, tb] = this.theme.tintRGB;
      for (let i = this.ripples.length - 1; i >= 0; i--) {
        const rp = this.ripples[i];
        if (rp.delay && rp.delay > 0) {
          rp.delay -= dt;
          continue;
        }
        rp.r += rp.speed * dt;
        const progress = rp.r / rp.maxR;
        if (progress >= 1) {
          this.ripples.splice(i, 1);
          continue;
        }
        const fade = Math.pow(1 - progress, 1.7) * rp.alpha;
        // Outer refractive teal ring
        ctx.beginPath();
        ctx.arc(rp.x, rp.y, rp.r, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(${tr}, ${tg}, ${tb}, ${fade * 0.75})`;
        ctx.lineWidth = rp.width * (1 + progress * 0.6);
        ctx.stroke();

        // Inner specular white crest offset slightly for sunlit refraction
        ctx.beginPath();
        ctx.arc(rp.x - 1.2, rp.y - 1.2, Math.max(1, rp.r - 1.8), -Math.PI * 0.85, Math.PI * 0.15);
        ctx.strokeStyle = `rgba(255, 255, 255, ${fade * 1.4})`;
        ctx.lineWidth = rp.width;
        ctx.stroke();
      }
    },

    drawBubbles(ctx, dt, t) {
      const eff = this.theme.effervescence;
      const activeCount = Math.floor(10 + eff * (this.bubbles.length - 10));
      const [tr, tg, tb] = this.theme.tintRGB;

      for (let i = 0; i < activeCount; i++) {
        const b = this.bubbles[i];
        const speedMult = 0.5 + eff * 1.55;
        b.y -= b.vy * speedMult * dt;
        const wobbleX = Math.sin(t * b.freq + b.phase) * b.vxAmp;
        const px = b.x + wobbleX;
        const py = b.y;

        if (py < -16) {
          this.bubbles[i] = this.makeBubble(false);
          continue;
        }

        const r = b.r * (0.75 + this.theme.bubbleScale * 0.35);
        const edgeFade = Math.min(1, py / 90, (this.height - py) / 70);
        const alpha = b.alpha * Math.max(0, edgeFade) * (0.45 + eff * 0.75);

        // Translucent pearl bubble with specular highlight dot
        ctx.beginPath();
        ctx.arc(px, py, r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(255, 255, 255, ${alpha * 0.45})`;
        ctx.fill();
        ctx.strokeStyle = `rgba(${tr}, ${tg}, ${tb}, ${alpha * 0.7})`;
        ctx.lineWidth = 0.85;
        ctx.stroke();

        // Specular glint
        ctx.beginPath();
        ctx.arc(px - r * 0.32, py - r * 0.32, Math.max(0.5, r * 0.28), 0, Math.PI * 2);
        ctx.fillStyle = `rgba(255, 255, 255, ${Math.min(0.95, alpha * 1.8)})`;
        ctx.fill();
      }
    },

    renderStaticFrame() {
      if (!this.ctx) return;
      this.ctx.clearRect(0, 0, this.width, this.height);
      this.drawCausticField(this.ctx, 1.4);
      this.drawBubbles(this.ctx, 0, 1.4);
    },

    loop() {
      let last = performance.now();
      const tick = (now) => {
        const dt = Math.min(0.05, (now - last) / 1000);
        last = now;
        this.time += dt;

        // Smoothly interpolate tint & effervescence
        for (let k = 0; k < 3; k++) {
          this.theme.tintRGB[k] += (this.theme.targetTintRGB[k] - this.theme.tintRGB[k]) * Math.min(1, dt * 3.5);
        }
        this.theme.effervescence += (this.theme.targetEff - this.theme.effervescence) * Math.min(1, dt * 3.0);

        // Subtle periodic natural droplet in background
        if (Math.random() < dt * 0.22) {
          this.disturbGrid(
            this.width * (0.2 + Math.random() * 0.7),
            this.height * (0.15 + Math.random() * 0.7),
            0.45
          );
        }

        this.stepWaveGrid();

        const ctx = this.ctx;
        ctx.clearRect(0, 0, this.width, this.height);
        this.drawCausticField(ctx, this.time);
        this.drawRipples(ctx, dt);
        this.drawBubbles(ctx, dt, this.time);

        this.rafId = requestAnimationFrame(tick);
      };
      this.rafId = requestAnimationFrame(tick);
    },
  };

  global.AquaWaterEngine = AquaWaterEngine;
})(window);

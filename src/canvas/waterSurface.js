/* ==========================================================================
   Optical Water Surface & Effervescence Engine
   A wave height field for the reflection, perspective crests and droplet lenses.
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

    // Interactive 2D ripple grid for local water slopes
    gridW: 112,
    gridH: 64,
    bufA: null,
    bufB: null,
    damping: 0.968,

    // Carbonation responds to the featured water.
    theme: {
      effervescence: 0.18,        // 0..1 bubble density
      bubbleScale: 1.0,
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
      const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
      this.reducedMotion = motion.matches;
      this.photo = this.heroCanvas.parentElement.querySelector('.glacier');
      this.photo.addEventListener('load', () => this.measure());
      this.bufA = new Float32Array(this.gridW * this.gridH);
      this.bufB = new Float32Array(this.gridW * this.gridH);
      this.resize();
      this.seedBubbles();
      this.bindEvents();
      this.visible = true;
      motion.addEventListener('change', e => {
        this.reducedMotion = e.matches;
        this.playback();
      });
      new IntersectionObserver(([entry]) => {
        this.visible = entry.isIntersecting;
        this.playback();
      }).observe(this.heroCanvas);
      document.addEventListener('visibilitychange', () => this.playback());
      new ResizeObserver(() => this.resize()).observe(this.heroCanvas.parentElement);
    },

    playback() {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
      if (!this.pour || !this.visible || document.hidden) return;
      if (this.reducedMotion) this.renderStaticFrame();
      else this.loop();
    },

    setWaterMood(water) {
      if (!this.ctx) return;
      this.theme.targetEff = water.effervescence;
      if (this.reducedMotion) this.theme.effervescence = water.effervescence;
      this.theme.bubbleScale = water.bubbleScale;
      const bottle = document.querySelector('.hero-bottle');
      const ready = () => {
        if (!bottle.isConnected) return;
        this.measure();
        if (this.pour && !this.reducedMotion) this.drop(this.pour.x, this.pour.y, 1.25);
      };
      if (bottle.complete) ready();
      else bottle.addEventListener('load', ready, { once: true });
    },

    measure() {
      const image = document.querySelector('.hero-bottle');
      if (!image?.naturalWidth || !this.ctx) return;
      const scene = this.heroCanvas.getBoundingClientRect();
      const rect = image.parentElement.getBoundingClientRect();
      const bg = this.photo.getBoundingClientRect();
      this.pour = {
        x: rect.left + rect.width / 2 - scene.left, y: rect.bottom - scene.top,
        w: rect.width, h: rect.height, image,
      };
      this.frame = { left: bg.left - scene.left, top: bg.top - scene.top, width: bg.width, height: bg.height };
      this.playback();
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
      this.measure();
    },

    seedBubbles() {
      this.bubbles = [];
      const count = 29;
      for (let i = 0; i < count; i++) {
        this.bubbles.push(this.makeBubble());
      }
    },

    makeBubble() {
      const fine = Math.random();
      return {
        r: 1.1 + Math.pow(fine, 2.2) * 4.2,
        vy: 14 + Math.random() * 28,
        vxAmp: 4 + Math.random() * 12,
      };
    },

    bindEvents() {
      const hero = this.heroCanvas.parentElement;
      if (!hero) return;

      hero.addEventListener('pointermove', (e) => {
        if (this.reducedMotion || e.target.closest('button, a')) return;
        const rect = hero.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;
        const now = performance.now();
        const dx = x - this.lastPointer.x;
        const dy = y - this.lastPointer.y;
        const dist = Math.hypot(dx, dy);
        if (dist > 14 && now - this.lastPointer.t > 24) {
          this.disturbGrid(x, y, Math.min(1.0, dist / 45) * 0.65);
          if (dist > 27 && this.ripples.length < 36) {
            this.ripples.push({
              x, y, r: 4, maxR: 85 + Math.random() * 45,
              alpha: 0.55, speed: 78 + Math.random() * 20,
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
        if (!this.reducedMotion) this.drop(x, y, 1.25);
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

    drop(x, y, strength = 1.0) {
      this.disturbGrid(x, y, strength * 1.4);
      // 3 nested concentric capillary wave rings
      for (let k = 0; k < 3; k++) {
        this.ripples.push({
          x,
          y,
          r: 4 + k * 9,
          maxR: (190 + k * 55) * strength,
          alpha: (0.98 - k * 0.21),
          speed: 120 - k * 8,
          delay: k * 0.08,
        });
      }
      if (this.ripples.length > 36) {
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

    // The moving reflection samples the active bottle, never a baked-in label.
    // Horizontal strip offsets follow the local slope of the wave simulation.
    drawReflection(ctx, t) {
      const { x, y, w, h, image } = this.pour;
      if (!image.naturalWidth || !w) return;
      const length = Math.min(this.height - y, h * .43);
      const column = Math.round(x / this.width * (this.gridW - 1));
      ctx.save();
      ctx.translate(x, y - h * .047);
      ctx.scale(1, -1);
      const scaleY = image.naturalHeight / h;
      for (let i = 0; i < length; i += 2) {
        const v = i / length;
        const cell = Math.min(this.gridH - 2, Math.floor((y + i) / this.height * this.gridH)) * this.gridW + column;
        const slope = this.bufA[cell + 1] - this.bufA[cell - 1];
        const wave = Math.sin(i * .24 - t * 1.65) + .62 * Math.sin(i * .83 + t * 2.1);
        const shift = (wave * w * .075 + slope * 4) * Math.min(1, v * 4);
        const sy = image.naturalHeight - (i * 1.22 + 4 + 7 * wave * v) * scaleY;
        ctx.globalAlpha = .52 * (1 - v) ** 1.9;
        ctx.drawImage(image, 0, sy, image.naturalWidth, 3 * scaleY, -w / 2 + shift, -i - 2, w, 2.1);
      }
      ctx.restore();
    },

    // A droplet acts as a spherical lens. An inverted patch of the panorama
    // behind it supplies the horizon, with a bright rim and a window glint.
    drawLens(ctx, x, y, radius, alpha) {
      const { photo, frame } = this;
      if (!photo.naturalWidth || !frame.width) return;
      const size = radius * 5;
      const sx = (x - frame.left - size / 2) * photo.naturalWidth / frame.width;
      const sy = (y - frame.top) * photo.naturalHeight / frame.height;
      ctx.save();
      ctx.translate(x, y);
      ctx.globalAlpha = alpha;
      ctx.beginPath();
      ctx.arc(0, 0, radius, 0, 2 * Math.PI);
      ctx.clip();
      ctx.save();
      ctx.scale(1, -1);
      ctx.globalAlpha = alpha * .62;
      ctx.drawImage(photo, sx, Math.max(0, sy - 130), size, 420, -radius, -radius, 2 * radius, 2 * radius);
      ctx.restore();
      const rim = ctx.createRadialGradient(-radius * .23, -radius * .32, 0, 0, 0, radius);
      rim.addColorStop(0, '#e4faff40');
      rim.addColorStop(.57, '#d7f5ff20');
      rim.addColorStop(.82, '#176a9c70');
      rim.addColorStop(.91, '#6fc2eb88');
      rim.addColorStop(1, '#fffffffa');
      ctx.fillStyle = rim;
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(-radius * .36, -radius * .46, radius * .3, radius * .15, -.59, 0, Math.PI * 2);
      ctx.fillStyle = '#fff';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(0, 0, radius * .77, .38, 1.61);
      ctx.strokeStyle = '#eafcff';
      ctx.lineWidth = radius * .11;
      ctx.stroke();
      ctx.restore();
    },

    drawCausticField(ctx, t) {
      if (!this.pour) return;
      const { x, y, h, w } = this.pour;
      const mobile = this.width <= 740;
      this.drawReflection(ctx, t);

      // Specular highlights sweep along the perspective ellipses of the pool.
      const scale = this.frame.height / this.frame.width * .38;
      ctx.save();
      for (let i = 0; i < 6; i++) {
        const phase = (i + t * .52) % 6;
        const r = w * .45 + (phase + .09 * phase ** 2) * this.frame.width * .026;
        const intensity = Math.sin(phase / 6 * Math.PI) ** 2;
        this.crest(ctx, x, y - h * .007, r, Math.min(.24, scale), intensity * .57, t + i);
      }
      for (let i = 0; i < 26; i++) {
        const light = Math.sin(t * .85 + i * 1.78) ** 16;
        if (light < .04) continue;
        const left = ((i * .618 + .167) % 1) * this.width;
        const top = y + Math.cos(i * 4.1) * h * .22 + h * .1;
        ctx.fillStyle = `rgba(255,255,255,${light * .9})`;
        ctx.beginPath();
        ctx.ellipse(left, top, light * 4 + 1, 1.2, -.07, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      const beads = mobile
        ? [[-.30, -.67, .031], [.23, -.88, .023], [-.26, -.29, .013]]
        : [[-.35, -.72, .033], [-.3, -.79, .013], [.22, -.89, .021], [.29, -.32, .012], [-.42, -.32, .017]];
      beads.forEach(([dx, dy, r], i) => {
        const rise = Math.sin(.6 * t + i * 1.7) * h * .009;
        this.drawLens(ctx, x + dx * h, y + dy * h + rise, h * r, .88);
      });
    },

    crest(ctx, x, y, r, ratio, alpha, phase) {
      // Fresnel highlight and shadow are strongest along the facing arc.
      const glint = ctx.createLinearGradient(x - r, y, x + r, y);
      const peak = .42 + .23 * Math.sin(phase * .74);
      glint.addColorStop(0, '#e5faff88');
      glint.addColorStop(peak - .12, '#daffff15');
      glint.addColorStop(peak, '#fff');
      glint.addColorStop(peak + .14, '#bfe5ff38');
      glint.addColorStop(.92, '#fff');
      glint.addColorStop(1, '#d5fafe55');
      ctx.globalAlpha = alpha;
      ctx.beginPath();
      ctx.ellipse(x, y + 1.7, r, r * ratio, 0, 0, Math.PI * 2);
      ctx.strokeStyle = '#04436155';
      ctx.lineWidth = 2.7;
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(x, y, r, r * ratio, 0, 0, Math.PI * 2);
      ctx.strokeStyle = glint;
      ctx.lineWidth = 1.65;
      ctx.stroke();
    },

    drawRipples(ctx, dt) {
      ctx.save();
      this.ripples = this.ripples.filter(rp => {
        if (rp.delay > 0) {
          rp.delay -= dt;
          return true;
        }
        rp.r += rp.speed * dt;
        const progress = rp.r / rp.maxR;
        if (progress >= 1) return false;
        const depth = (rp.y - this.frame.top) / this.frame.height;
        const ratio = depth < .5 ? .82 : Math.min(.47, .19 + (depth - .5) * .55);
        this.crest(ctx, rp.x, rp.y, rp.r, ratio, (1 - progress) ** 1.5 * rp.alpha, this.time);
        return true;
      });
      ctx.restore();
    },

    drawBubbles(ctx, dt, t) {
      const { x, y, w, h } = this.pour;
      const eff = this.theme.effervescence;
      if (eff < .15) return;
      for (let i = 0; i < Math.floor(this.bubbles.length * eff); i++) {
        const bubble = this.bubbles[i];
        const progress = (t * bubble.vy / h + i * .618) % 1;
        const left = x + (i % 2 ? -1 : 1) * (w * .59 + bubble.vxAmp * 1.5) + Math.sin(t + i) * 6;
        const top = y - progress * h * .72;
        this.drawLens(ctx, left, top, bubble.r * this.theme.bubbleScale, Math.sin(progress * Math.PI) * .87);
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
        if (now - last < 30) {
          this.rafId = requestAnimationFrame(tick);
          return;
        }
        const dt = Math.min(0.05, (now - last) / 1000);
        last = now;
        this.time += dt;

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

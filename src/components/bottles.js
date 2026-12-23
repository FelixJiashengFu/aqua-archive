/* ==========================================================================
   Real Bottle Studio Showcase Renderer
   Renders high-resolution transparent studio photography for all 15 iconic
   mineral waters floating over luminous refracted caustic water puddles,
   complete with calibrated floating CO2 micro-bubbles for sparkling waters.
   ========================================================================== */

(function (global) {
  'use strict';

  function renderSparklingAura(water) {
    if (!water || water.carbonationKey === 'still') return '';
    const count = water.id === 'oku-aizu' ? 6 : 8;
    const items = [];
    for (let i = 0; i < count; i++) {
      const left = 18 + ((i * 23) % 64);
      const size = water.id === 'oku-aizu' ? (3 + (i % 2) * 1.5) : (3.5 + (i % 3) * 1.6);
      const dur = (2.8 + (i % 4) * 0.7).toFixed(2);
      const delay = (-(i * 0.55)).toFixed(2);
      items.push(
        `<span class="photo-bubble" style="left:${left}%;width:${size}px;height:${size}px;animation-duration:${dur}s;animation-delay:${delay}s;"></span>`
      );
    }
    return `<div class="photo-bubbles" aria-hidden="true">${items.join('')}</div>`;
  }

  function renderBottleSVG(water, opts = {}) {
    const height = opts.height || 184;
    const context = opts.context || 'card';
    const photos = global.AquaBottlePhotos || {};
    const src = photos[water.id] || '';
    const rgb = (water.tintRGB || [46, 162, 184]).join(',');

    // For tiny flight slot thumbnails, omit extra bubble overlay for razor-clean crispness
    const showBubbles = context !== 'slot';
    const showRipple = context !== 'slot';

    return `
      <div class="bottle-stage bottle-stage--${context}" style="--bottle-h:${height}px;--bottle-rgb:${rgb};">
        ${showRipple ? `<div class="bottle-caustic-pool" aria-hidden="true"></div>` : ''}
        ${showBubbles ? renderSparklingAura(water) : ''}
        <img
          class="bottle-photo"
          src="${src}"
          alt="${water.nameEn} (${water.nameZh}) bottle"
          loading="${context === 'hero' ? 'eager' : 'lazy'}"
          decoding="async"
          style="height:${height}px;"
        />
      </div>
    `;
  }

  global.AquaBottles = { renderBottleSVG };
})(window);

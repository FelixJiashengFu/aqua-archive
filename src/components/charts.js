/* ==========================================================================
   AQUA ARCHIVE · 水鉴 — Interactive Hydrological & Sensory SVG Charts
   1. Mineral Spectrum Scatter Plot (TDS × pH, Ca × Mg, SiO2 × Na)
   2. Sensory Radar Chart (Single Dossier & Multi-Water Tasting Flight)
   ========================================================================== */

(function (global) {
  'use strict';

  const SENSORY_AXES = [
    { key: 'purity',        zh: '澄净度', en: 'Purity' },
    { key: 'silkiness',     zh: '丝滑度', en: 'Silkiness' },
    { key: 'minerality',    zh: '矿物感', en: 'Minerality' },
    { key: 'salinity',      zh: '咸鲜度', en: 'Salinity' },
    { key: 'effervescence', zh: '气泡力', en: 'Perlage' },
  ];

  function labelForLang(zh, en, lang) {
    if (lang === 'zh') return zh;
    if (lang === 'en') return en;
    return `${zh} · ${en}`;
  }

  function shortLabel(zh, en, lang) {
    if (lang === 'zh') return zh;
    if (lang === 'en') return en;
    return `${zh} / ${en}`;
  }

  // Logarithmic mapping helper
  function mapLog(val, min, max, outMin, outMax) {
    const clamped = Math.max(min, Math.min(max, val));
    const t = (Math.log10(clamped) - Math.log10(min)) / (Math.log10(max) - Math.log10(min));
    return outMin + t * (outMax - outMin);
  }

  function mapLin(val, min, max, outMin, outMax) {
    const clamped = Math.max(min, Math.min(max, val));
    const t = (clamped - min) / (max - min);
    return outMin + t * (outMax - outMin);
  }

  /* ------------------------------------------------------------------------
     1. Interactive Hydrological Spectrum Scatter Plot
     ------------------------------------------------------------------------ */
  function renderSpectrumChart(container, waters, opts = {}) {
    if (!container) return;
    const mode = opts.mode || 'tds-ph';
    const lang = opts.lang || 'dual';
    const selectedId = opts.selectedId || null;

    const W = 880;
    const H = 446;
    const pad = { top: 54, right: 48, bottom: 56, left: 68 };
    const plotW = W - pad.left - pad.right;
    const plotH = H - pad.top - pad.bottom;

    let xTicks = [];
    let yTicks = [];
    let xTitle = '';
    let yTitle = '';
    let bandsHtml = '';
    let refLineHtml = '';
    let points = [];

    if (mode === 'tds-ph') {
      const minX = 7, maxX = 10000;
      const minY = 5.0, maxY = 8.4;
      xTitle = shortLabel('矿化度 TDS (mg/L · 对数刻度)', 'Total Dissolved Solids — TDS (mg/L, log scale)', lang);
      yTitle = shortLabel('酸碱度 pH', 'Acidity / Alkalinity (pH)', lang);
      xTicks = [10, 25, 60, 150, 350, 800, 1800, 7500];
      yTicks = [5.5, 6.0, 6.5, 7.0, 7.5, 8.0];

      // Shaded TDS geological bands
      const zones = [
        { from: 7, to: 50, zh: '极低', en: 'Super Low', fill: 'rgba(58,157,181,0.06)' },
        { from: 50, to: 250, zh: '轻柔', en: 'Low', fill: 'rgba(31,127,153,0.04)' },
        { from: 250, to: 800, zh: '均衡', en: 'Medium', fill: 'rgba(44,109,122,0.05)' },
        { from: 800, to: 1500, zh: '丰沛', en: 'High', fill: 'rgba(29,90,109,0.065)' },
        { from: 1500, to: 10000, zh: '极高', en: 'Very High', fill: 'rgba(139,109,63,0.075)' },
      ];
      bandsHtml = zones.map((z) => {
        const x1 = mapLog(z.from, minX, maxX, pad.left, pad.left + plotW);
        const x2 = mapLog(z.to, minX, maxX, pad.left, pad.left + plotW);
        const bw = x2 - x1;
        const mid = (x1 + x2) / 2;
        const compact = bw < 84;
        const lbl = lang === 'zh' ? z.zh : lang === 'en' ? z.en : (compact ? `${z.zh}·${z.en}` : `${z.zh} · ${z.en}`);
        return `
          <rect x="${x1.toFixed(1)}" y="${pad.top}" width="${bw.toFixed(1)}" height="${plotH}" fill="${z.fill}"/>
          <rect x="${x1.toFixed(1)}" y="16" width="${bw.toFixed(1)}" height="28" fill="${z.fill}" stroke="rgba(11,31,42,0.05)" stroke-width="0.7"/>
          <text x="${mid.toFixed(1)}" y="34" text-anchor="middle" class="chart-zone-label" ${compact ? 'style="font-size:8.8px;letter-spacing:0.01em;"' : ''}>${lbl}</text>
        `;
      }).join('');

      const y7 = mapLin(7.0, minY, maxY, pad.top + plotH, pad.top);
      refLineHtml = `
        <line x1="${pad.left}" y1="${y7.toFixed(1)}" x2="${pad.left + plotW}" y2="${y7.toFixed(1)}" stroke="rgba(12,105,132,0.34)" stroke-dasharray="5 5" stroke-width="1.1"/>
        <text x="${pad.left + plotW - 14}" y="${(y7 - 9).toFixed(1)}" text-anchor="end" class="chart-ref-label">${shortLabel('中性水线 pH 7.0', 'Neutral Waterline pH 7.0', lang)}</text>
      `;

      points = waters.map((w) => ({
        water: w,
        cx: mapLog(w.tds, minX, maxX, pad.left, pad.left + plotW),
        cy: mapLin(w.ph, minY, maxY, pad.top + plotH, pad.top),
        xVal: `${w.tds.toLocaleString()} mg/L`,
        yVal: `pH ${w.ph.toFixed(1)}`,
        available: true,
      }));
    } else if (mode === 'ca-mg') {
      const minX = 0.2, maxX = 1000;
      const minY = 0.05, maxY = 2000;
      xTitle = shortLabel('钙离子 Ca²⁺ (mg/L · 对数刻度)', 'Calcium Ca²⁺ (mg/L, log scale)', lang);
      yTitle = shortLabel('镁离子 Mg²⁺ (mg/L · 对数)', 'Magnesium Mg²⁺ (mg/L, log)', lang);
      xTicks = [0.5, 2, 10, 30, 80, 200, 600];
      yTicks = [0.1, 1, 5, 20, 50, 200, 1000];

      points = waters.map((w) => ({
        water: w,
        cx: mapLog(Math.max(minX, w.minerals.ca || minX), minX, maxX, pad.left, pad.left + plotW),
        cy: mapLog(Math.max(minY, w.minerals.mg || minY), minY, maxY, pad.top + plotH, pad.top),
        xVal: `Ca ${w.minerals.ca} mg/L`,
        yVal: `Mg ${w.minerals.mg} mg/L`,
        available: w.minerals.ca != null && w.minerals.mg != null,
      }));
    } else {
      // sio2-na
      const minX = 0.4, maxX = 2200;
      const minY = 0.01, maxY = 120;
      xTitle = shortLabel('钠离子 Na⁺ (mg/L · 对数刻度)', 'Sodium Na⁺ (mg/L, log scale)', lang);
      yTitle = shortLabel('偏硅酸 / SiO₂ (mg/L)', 'Silica / SiO₂ (mg/L)', lang);
      xTicks = [0.5, 2, 5, 15, 40, 200, 1500];
      yTicks = [0, 20, 40, 60, 80, 100];

      const y30 = mapLin(30, 0, maxY, pad.top + plotH, pad.top);
      refLineHtml = `
        <line x1="${pad.left}" y1="${y30.toFixed(1)}" x2="${pad.left + plotW}" y2="${y30.toFixed(1)}" stroke="rgba(46,162,184,0.38)" stroke-dasharray="5 5" stroke-width="1.1"/>
        <text x="${pad.left + plotW - 6}" y="${(y30 - 6).toFixed(1)}" text-anchor="end" class="chart-ref-label">${shortLabel('丝滑高硅阈值 ≥ 30 mg/L', 'Silky Silica Threshold ≥ 30 mg/L', lang)}</text>
      `;

      points = waters
        .filter((w) => w.minerals.sio2 != null)
        .map((w) => ({
          water: w,
          cx: mapLog(Math.max(minX, w.minerals.na || minX), minX, maxX, pad.left, pad.left + plotW),
          cy: mapLin(w.minerals.sio2, 0, maxY, pad.top + plotH, pad.top),
          xVal: `Na ${w.minerals.na} mg/L`,
          yVal: `SiO₂ ${w.minerals.sio2} mg/L`,
          available: true,
        }));
    }

    // X Gridlines & Labels
    const xGridHtml = xTicks.map((t) => {
      const minX = mode === 'tds-ph' ? 7 : mode === 'ca-mg' ? 0.2 : 0.4;
      const maxX = mode === 'tds-ph' ? 10000 : mode === 'ca-mg' ? 1000 : 2200;
      const x = mapLog(t, minX, maxX, pad.left, pad.left + plotW);
      return `
        <line x1="${x.toFixed(1)}" y1="${pad.top}" x2="${x.toFixed(1)}" y2="${pad.top + plotH}" stroke="rgba(11,31,42,0.07)" stroke-width="1"/>
        <text x="${x.toFixed(1)}" y="${pad.top + plotH + 20}" text-anchor="middle" class="chart-tick">${t.toLocaleString()}</text>
      `;
    }).join('');

    // Y Gridlines & Labels
    const yGridHtml = yTicks.map((t) => {
      let y;
      if (mode === 'tds-ph') y = mapLin(t, 5.0, 8.4, pad.top + plotH, pad.top);
      else if (mode === 'ca-mg') y = mapLog(t, 0.05, 2000, pad.top + plotH, pad.top);
      else y = mapLin(t, 0, 120, pad.top + plotH, pad.top);
      return `
        <line x1="${pad.left}" y1="${y.toFixed(1)}" x2="${pad.left + plotW}" y2="${y.toFixed(1)}" stroke="rgba(11,31,42,0.07)" stroke-width="1"/>
        <text x="${pad.left - 10}" y="${(y + 4).toFixed(1)}" text-anchor="end" class="chart-tick">${t}</text>
      `;
    }).join('');

    // Small custom label offsets to prevent any overlap across all 3 modes (15 waters)
    const labelOffsets = {
      'tds-ph': {
        berg: [0, -16],
        svalbardi: [0, -16],
        voss: [0, 22],
        moya: [-16, -15],
        eska: [-14, -15],
        antipodes: [0, 23],
        'acqua-panna': [18, -14],
        'oku-aizu': [0, -16],
        fiji: [16, -15],
        'solan-de-cabras': [-15, 4, 'end'],
        evian: [34, -8],
        'san-pellegrino': [-18, -16],
        'saint-justin': [0, 23],
        chateldon: [0, -16],
        roi: [-10, 23],
      },
      'ca-mg': {
        berg: [16, -14],
        svalbardi: [16, 21],
        voss: [-22, -14],
        eska: [-16, -15],
        'saint-justin': [0, -16],
        antipodes: [26, 22],
        'oku-aizu': [-20, -15],
        moya: [14, 21],
        fiji: [0, -15],
        'acqua-panna': [12, 21],
        'solan-de-cabras': [-20, -15],
        evian: [18, 21],
        'san-pellegrino': [0, -15],
        chateldon: [0, 21],
        roi: [-12, -15],
      },
      'sio2-na': {
        svalbardi: [8, -15],
        moya: [0, -15],
        'solan-de-cabras': [-42, -16],
        'acqua-panna': [30, -28],
        evian: [28, 22],
        antipodes: [0, -15],
        fiji: [0, -15],
        'san-pellegrino': [0, -15],
        chateldon: [0, -15],
      },
    };

    const pointsHtml = points.map((p) => {
      const w = p.water;
      const isSparkling = w.carbonationKey !== 'still';
      const isSelected = w.id === selectedId;
      const r = isSelected ? 10.5 : 8.5;
      const off = (labelOffsets[mode] && labelOffsets[mode][w.id]) || [0, -16];
      const anchor = off[2] || 'middle';
      const shortName = lang === 'zh' ? w.nameZh.split(' ')[0].replace(/·.*/, '') : w.nameEn.replace('Nongfu Spring · ', '');

      return `
        <g class="spectrum-node ${isSelected ? 'is-selected' : ''}"
           data-water-id="${w.id}"
           data-xval="${p.xVal}"
           data-yval="${p.yVal}"
           tabindex="0"
           role="button"
           aria-label="${w.nameEn} (${p.xVal}, ${p.yVal})">
          <!-- Outer ripple aura -->
          <circle cx="${p.cx.toFixed(1)}" cy="${p.cy.toFixed(1)}" r="${r + 7}" fill="${w.accentHex}" opacity="${isSelected ? 0.2 : 0.08}" class="node-aura"/>
          <!-- Sparkling ring halo -->
          ${isSparkling ? `<circle cx="${p.cx.toFixed(1)}" cy="${p.cy.toFixed(1)}" r="${r + 3.2}" fill="none" stroke="${w.accentHex}" stroke-width="1.2" stroke-dasharray="2.4 2.2" opacity="0.78"/>` : ''}
          <!-- Translucent liquid droplet -->
          <circle cx="${p.cx.toFixed(1)}" cy="${p.cy.toFixed(1)}" r="${r}" fill="${w.accentHex}" fill-opacity="0.86" stroke="#ffffff" stroke-width="2" class="node-core"/>
          <!-- Specular droplet glint -->
          <circle cx="${(p.cx - 2.6).toFixed(1)}" cy="${(p.cy - 2.6).toFixed(1)}" r="2.2" fill="rgba(255,255,255,0.88)" pointer-events="none"/>
          <!-- Water name label -->
          <text x="${(p.cx + off[0]).toFixed(1)}" y="${(p.cy + off[1]).toFixed(1)}" text-anchor="${anchor}" class="chart-node-label">${shortName}</text>
        </g>
      `;
    }).join('');

    const missingNote = mode === 'sio2-na'
      ? `<text x="${pad.left + plotW}" y="${H - 8}" text-anchor="end" class="chart-footnote">${shortLabel('注：BERG、VOSS、Eska、奥会津金山、Saint-Justin 与 ROI 未单列 SiO₂，仅绘公开实测款', 'Note: BERG, VOSS, Eska, Oku-Aizu, Saint-Justin & ROI do not publish SiO₂ separately.', lang)}</text>`
      : '';

    container.innerHTML = `
      <svg class="spectrum-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Hydrological mineral spectrum plot">
        ${bandsHtml}
        ${xGridHtml}
        ${yGridHtml}
        ${refLineHtml}
        <!-- Axes frame -->
        <line x1="${pad.left}" y1="${pad.top + plotH}" x2="${pad.left + plotW}" y2="${pad.top + plotH}" stroke="rgba(11,31,42,0.22)" stroke-width="1.1"/>
        <line x1="${pad.left}" y1="${pad.top}" x2="${pad.left}" y2="${pad.top + plotH}" stroke="rgba(11,31,42,0.22)" stroke-width="1.1"/>
        <!-- Axis titles -->
        <text x="${pad.left + plotW / 2}" y="${H - 12}" text-anchor="middle" class="chart-axis-title">${xTitle}</text>
        <text x="18" y="${pad.top + plotH / 2}" text-anchor="middle" transform="rotate(-90 18 ${pad.top + plotH / 2})" class="chart-axis-title">${yTitle}</text>
        ${missingNote}
        ${pointsHtml}
      </svg>
    `;
  }

  /* ------------------------------------------------------------------------
     2. Sensory Radar Chart (1 Water for Dossier OR up to 3 for Flight)
     ------------------------------------------------------------------------ */
  function renderRadarSVG(waterList, opts = {}) {
    const lang = opts.lang || 'dual';
    const maxWidth = opts.size || 292;
    const vbW = 368;
    const vbH = 290;
    const cx = vbW / 2;
    const cy = vbH / 2 + 6;
    const maxR = 88;
    const count = SENSORY_AXES.length;

    const palette = [
      { stroke: '#0c6984', fill: 'rgba(12, 105, 132, 0.22)' },
      { stroke: '#9c7e4c', fill: 'rgba(156, 126, 76, 0.22)' },
      { stroke: '#238564', fill: 'rgba(35, 133, 100, 0.20)' },
    ];

    function polar(axisIdx, normVal) {
      const angle = -Math.PI / 2 + (axisIdx * Math.PI * 2) / count;
      return {
        x: cx + Math.cos(angle) * maxR * normVal,
        y: cy + Math.sin(angle) * maxR * normVal,
      };
    }

    // Concentric pentagon rings
    const rings = [0.25, 0.5, 0.75, 1.0].map((lvl) => {
      const pts = SENSORY_AXES.map((_, i) => {
        const p = polar(i, lvl);
        return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
      }).join(' ');
      return `<polygon points="${pts}" fill="${lvl === 1 ? 'rgba(255,255,255,0.45)' : 'none'}" stroke="rgba(11,31,42,0.11)" stroke-width="${lvl === 1 ? 1.1 : 0.8}"/>`;
    }).join('');

    // Spokes & Labels
    const spokes = SENSORY_AXES.map((axis, i) => {
      const end = polar(i, 1.0);
      const lblPos = polar(i, 1.22);
      const anchor = Math.abs(lblPos.x - cx) < 12 ? 'middle' : lblPos.x > cx ? 'start' : 'end';
      const labelTxt = lang === 'zh' ? axis.zh : lang === 'en' ? axis.en : axis.zh;
      const subTxt = lang === 'dual' ? axis.en : '';
      return `
        <line x1="${cx}" y1="${cy}" x2="${end.x.toFixed(1)}" y2="${end.y.toFixed(1)}" stroke="rgba(11,31,42,0.10)" stroke-width="0.9"/>
        <text x="${lblPos.x.toFixed(1)}" y="${(lblPos.y + 3).toFixed(1)}" text-anchor="${anchor}" class="radar-label">${labelTxt}</text>
        ${subTxt ? `<text x="${lblPos.x.toFixed(1)}" y="${(lblPos.y + 15).toFixed(1)}" text-anchor="${anchor}" class="radar-sublabel">${subTxt}</text>` : ''}
      `;
    }).join('');

    // Data Polygons
    const polygons = waterList.map((w, idx) => {
      const col = waterList.length === 1
        ? { stroke: w.accentHex || '#0c6984', fill: `rgba(${w.tintRGB.join(',')}, 0.24)` }
        : palette[idx % palette.length];
      const pts = SENSORY_AXES.map((axis, i) => {
        const p = polar(i, Math.max(0.06, (w.sensory[axis.key] || 0) / 100));
        return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
      }).join(' ');
      const dots = SENSORY_AXES.map((axis, i) => {
        const p = polar(i, Math.max(0.06, (w.sensory[axis.key] || 0) / 100));
        return `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="3.2" fill="#ffffff" stroke="${col.stroke}" stroke-width="1.8"/>`;
      }).join('');
      return `
        <polygon points="${pts}" fill="${col.fill}" stroke="${col.stroke}" stroke-width="2" stroke-linejoin="round"/>
        ${dots}
      `;
    }).join('');

    return `
      <svg class="radar-svg" viewBox="0 0 ${vbW} ${vbH}" style="width:100%;max-width:${maxWidth}px;height:auto;overflow:visible;" role="img" aria-label="${labelForLang('感官雷达图', 'Sensory Profile Radar', lang)}">
        ${rings}
        ${spokes}
        ${polygons}
      </svg>
    `;
  }

  global.AquaCharts = {
    renderSpectrumChart,
    renderRadarSVG,
    SENSORY_AXES,
  };
})(window);

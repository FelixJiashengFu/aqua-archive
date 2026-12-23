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

    const W = 1060;
    const H = 564;
    const pad = { top: 54, right: 48, bottom: 76, left: 68 };
    const plotW = W - pad.left - pad.right;
    const plotH = H - pad.top - pad.bottom;

    let xTicks = [];
    let yTicks = [];
    let xTitle = '';
    let yTitle = '';
    let bandsHtml = '';
    let refLineHtml = '', referenceY;
    let points = [];

    if (mode === 'tds-ph') {
      const minX = 7, maxX = 10000;
      const minY = 5.0, maxY = 9.0;
      xTitle = shortLabel('矿化度 TDS (mg/L · 对数刻度)', 'Total Dissolved Solids — TDS (mg/L, log scale)', lang);
      yTitle = shortLabel('酸碱度 pH', 'Acidity / Alkalinity (pH)', lang);
      xTicks = [10, 25, 60, 150, 350, 800, 1800, 7500];
      yTicks = [5.5, 6.0, 6.5, 7.0, 7.5, 8.0, 8.5];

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
      referenceY = y7 - 9;
      refLineHtml = `
        <line x1="${pad.left}" y1="${y7.toFixed(1)}" x2="${pad.left + plotW}" y2="${y7.toFixed(1)}" stroke="rgba(12,105,132,0.34)" stroke-dasharray="5 5" stroke-width="1.1"/>
        <text x="${pad.left + plotW - 14}" y="${(y7 - 9).toFixed(1)}" text-anchor="end" class="chart-ref-label">${shortLabel('中性水线 pH 7.0', 'Neutral Waterline pH 7.0', lang)}</text>
      `;

      points = waters.map((w) => ({
        water: w,
        cx: mapLog(w.tds, minX, maxX, pad.left, pad.left + plotW),
        cy: mapLin(w.ph ?? w.phRange[1], minY, maxY, pad.top + plotH, pad.top),
        rangeEnd: w.phRange && mapLin(w.phRange[0], minY, maxY, pad.top + plotH, pad.top),
        xVal: `${w.tds.toLocaleString()} mg/L`,
        yVal: `pH ${global.AquaData.formatPH(w)}`,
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
      yTitle = shortLabel('二氧化硅 / SiO₂ (mg/L)', 'Silica / SiO₂ (mg/L)', lang);
      xTicks = [0.5, 2, 5, 15, 40, 200, 1500];
      yTicks = [0, 20, 40, 60, 80, 100];

      const y30 = mapLin(30, 0, maxY, pad.top + plotH, pad.top);
      referenceY = y30 - 6;
      refLineHtml = `
        <line x1="${pad.left}" y1="${y30.toFixed(1)}" x2="${pad.left + plotW}" y2="${y30.toFixed(1)}" stroke="rgba(46,162,184,0.38)" stroke-dasharray="5 5" stroke-width="1.1"/>
        <text x="${pad.left + plotW - 6}" y="${(y30 - 6).toFixed(1)}" text-anchor="end" class="chart-ref-label">${shortLabel('参考线 30 mg/L', 'Reference 30 mg/L', lang)}</text>
      `;

      points = waters
        .filter((w) => w.minerals.sio2 != null && w.minerals.na > 0)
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
      if (mode === 'tds-ph') y = mapLin(t, 5.0, 9.0, pad.top + plotH, pad.top);
      else if (mode === 'ca-mg') y = mapLog(t, 0.05, 2000, pad.top + plotH, pad.top);
      else y = mapLin(t, 0, 120, pad.top + plotH, pad.top);
      return `
        <line x1="${pad.left}" y1="${y.toFixed(1)}" x2="${pad.left + plotW}" y2="${y.toFixed(1)}" stroke="rgba(11,31,42,0.07)" stroke-width="1"/>
        <text x="${pad.left - 10}" y="${(y + 4).toFixed(1)}" text-anchor="end" class="chart-tick">${t}</text>
      `;
    }).join('');

    // Keep marks at measured coordinates. Fit labels into free space around them.
    points = points.filter(p => p.available);
    const occupied = points.map(p => ({
      x: p.cx - 10, y: p.cy - 11, right: p.cx + 10, bottom: (p.rangeEnd || p.cy) + 11,
    }));
    if (referenceY != null) {
      occupied.push({ x: W - 342, y: referenceY - 12, right: W - pad.right, bottom: referenceY + 4 });
    }
    const measure = document.createElement('canvas').getContext('2d');
    measure.font = '600 11px -apple-system, BlinkMacSystemFont, sans-serif';
    function placeLabel(p, text) {
      const half = Math.ceil(measure.measureText(text).width / 2) + 5;
      const offsets = [[0, -20], [0, 20], [half + 12, 0], [-half - 12, 0],
        [half - 7, -20], [7 - half, -20], [half - 7, 20], [7 - half, 20]];
      for (const [dx, dy] of offsets) {
        const x = p.cx + dx, y = p.cy + dy;
        if (x - half < pad.left || x + half > W - pad.right ||
            y < pad.top + 5 || y + 9 > pad.top + plotH) continue;
        if (occupied.some(box => box.right > x - half && box.x < x + half &&
            box.bottom > y - 6 && box.y < y + 7)) continue;
        occupied.push({ x: x - half, y: y - 8, right: x + half, bottom: y + 8 });
        return `<text x="${x}" y="${y + 4}" text-anchor="middle" class="chart-node-label">${text}</text>`;
      }
      return ''; // The accessible name and focus/hover tooltip still identify the point.
    }

    const pointsHtml = points.map((p) => {
      const w = p.water;
      const isSparkling = w.carbonationKey !== 'still';
      const isSelected = w.id === selectedId;
      const r = isSelected ? 9 : 6.5;
      const shortName = lang === 'zh' ? w.nameZh.split(' ')[0].replace(/·.*/, '') : w.nameEn.replace('Nongfu Spring · ', '');

      return `
        <g class="spectrum-node ${isSelected ? 'is-selected' : ''}"
           data-water-id="${w.id}"
           data-xval="${p.xVal}"
           data-yval="${p.yVal}"
           tabindex="0"
           role="button"
           aria-label="${w.nameEn} (${p.xVal}, ${p.yVal})">
          ${p.rangeEnd ? `
            <path d="M${p.cx} ${p.cy}V${p.rangeEnd}m-5 0h10M${p.cx - 5} ${p.cy}h10"
              stroke="${w.accentHex}" stroke-width="2.5" class="node-range"/>
            <path d="M${p.cx} ${p.cy}V${p.rangeEnd}" stroke="transparent" stroke-width="14"/>` : `
            <circle cx="${p.cx}" cy="${p.cy}" r="${r + 4}" fill="${w.accentHex}" opacity="0.1" class="node-aura"/>
            ${isSparkling ? `<circle cx="${p.cx}" cy="${p.cy}" r="${r + 3}" fill="none" stroke="${w.accentHex}" stroke-width="1.2" stroke-dasharray="2.4 2.2"/>` : ''}
            <circle cx="${p.cx}" cy="${p.cy}" r="${r}" fill="${w.accentHex}" stroke="white" stroke-width="1.6" class="node-core"/>
            <circle cx="${p.cx - 2}" cy="${p.cy - 2}" r="1.6" fill="white" opacity=".85" pointer-events="none"/>`}
          ${placeLabel(p, shortName)}
        </g>
      `;
    }).join('');

    const note = mode === 'tds-ph'
      ? shortLabel('竖线表示 pH 范围', 'Vertical bars show pH ranges', lang)
      : shortLabel('仅绘制两项均有数值的水款', 'Only pairs of reported values are plotted', lang);
    const missingNote = `<text x="${pad.left + plotW / 2}" y="${H - 9}" text-anchor="middle" class="chart-footnote">${points.length} / ${waters.length} · ${note}</text>`;

    container.innerHTML = `
      <svg class="spectrum-svg" viewBox="0 0 ${W} ${H}" role="group" aria-label="Hydrological mineral spectrum plot">
        ${bandsHtml}
        ${xGridHtml}
        ${yGridHtml}
        ${refLineHtml}
        <!-- Axes frame -->
        <line x1="${pad.left}" y1="${pad.top + plotH}" x2="${pad.left + plotW}" y2="${pad.top + plotH}" stroke="rgba(11,31,42,0.22)" stroke-width="1.1"/>
        <line x1="${pad.left}" y1="${pad.top}" x2="${pad.left}" y2="${pad.top + plotH}" stroke="rgba(11,31,42,0.22)" stroke-width="1.1"/>
        <!-- Axis titles -->
        <text x="${pad.left + plotW / 2}" y="${H - 30}" text-anchor="middle" class="chart-axis-title">${xTitle}</text>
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

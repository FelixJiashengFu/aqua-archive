/* ==========================================================================
   AQUA ARCHIVE · 水鉴 — Main Interactive Controller
   ========================================================================== */

(function (global) {
  'use strict';

  const {
    WATERS, formatPH,
    HERO_SPOTLIGHTS,
    PAIRING_SCENARIOS,
    MONOGRAPH_NOTES,
    TDS_TIERS,
    CARBONATION_LABELS,
    GEOLOGY_LABELS,
  } = global.AquaData;

  const PAGE_SIZE = 12;
  const state = {
    limit: PAGE_SIZE,
    lang: 'dual', // 'dual' | 'zh' | 'en'
    heroWaterId: HERO_SPOTLIGHTS[0],
    filters: {
      carbonation: 'all',
      tdsTier: 'all',
      region: 'all',
      geology: 'all',
      query: '',
      sort: 'curated',
    },
    spectrumMode: 'tds-ph',
    flightIds: ['berg', 'acqua-panna', 'chateldon'],
    pairingId: PAIRING_SCENARIOS[0].id,
    dossierId: null,
    lastFocusedEl: null,
  };

  function getWater(id) {
    return WATERS.find((w) => w.id === id) || WATERS[0];
  }

  // Bilingual text helper: renders structured spans so CSS handles instant lang switch
  // and dynamic parts stay cleanly formatted in all 3 modes
  function bi(zh, en, sep = '·') {
    return `<span class="bi-zh">${zh}</span><span class="bi-sep" aria-hidden="true">${sep}</span><span class="bi-en">${en}</span>`;
  }

  function pickText(zh, en) {
    if (state.lang === 'zh') return zh;
    if (state.lang === 'en') return en;
    return `${zh} / ${en}`;
  }

  function formatIon(val) {
    if (val === null || val === undefined) {
      return state.lang === 'en' ? 'N/R' : state.lang === 'zh' ? '未公开' : 'N/R';
    }
    return Number(val).toLocaleString();
  }

  function priceLabel(tier) {
    const marks = '¥'.repeat(tier);
    const desc = {
      2: pickText('精选佐餐', 'Fine Table'),
      3: pickText('星级珍藏', 'Sommelier Reserve'),
      4: pickText('殿堂限量', 'Ultra-Rare Luxury'),
    }[tier] || '';
    return `${marks} · ${desc}`;
  }

  /* ------------------------------------------------------------------------
     1. Language Mode & Acoustics
     ------------------------------------------------------------------------ */
  function setLang(lang) {
    state.lang = lang;
    document.body.setAttribute('data-lang', lang);
    document.documentElement.lang = lang === 'en' ? 'en' : 'zh-CN';

    document.querySelectorAll('.lang-btn').forEach((btn) => {
      const active = btn.dataset.lang === lang;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', String(active));
    });

    // Update search placeholder & sort select labels
    const searchInput = document.getElementById('water-search');
    if (searchInput) {
      searchInput.placeholder = lang === 'zh'
        ? '搜索品牌、产地或风味…'
        : lang === 'en'
          ? 'Search water or origin…'
          : '搜索 · Search…';
    }

    renderSortOptions();
    renderFilters();
    renderHeroSpotlight();
    renderCollection();
    renderSpectrum();
    renderFlight();
    renderPairingLab();
    renderMonograph();
    if (state.dossierId) renderDossierContent(getWater(state.dossierId));
  }

  function renderSortOptions() {
    const sel = document.getElementById('water-sort');
    if (!sel) return;
    const opts = [
      { v: 'curated',  zh: '精选', en: 'Curated' },
      { v: 'tds-asc',  zh: '矿化度 ↑', en: 'TDS ↑' },
      { v: 'tds-desc', zh: '矿化度 ↓', en: 'TDS ↓' },
      { v: 'ph-desc',  zh: 'pH ↓', en: 'pH ↓' },
      { v: 'heritage', zh: '创立年份 ↑', en: 'Oldest' },
    ];
    sel.innerHTML = opts
      .map((o) => `<option value="${o.v}" ${state.filters.sort === o.v ? 'selected' : ''}>${pickText(o.zh, o.en)}</option>`)
      .join('');
  }

  /* ------------------------------------------------------------------------
     2. Hero Featured Pour Spotlight (Coupled with Water Canvas Physics)
     ------------------------------------------------------------------------ */
  function renderHeroSpotlight() {
    const water = getWater(state.heroWaterId);
    const index = HERO_SPOTLIGHTS.indexOf(water.id);
    const number = i => String(i).padStart(2, '0');
    const region = water.regionEn.split(',').pop().trim();
    const label = state.lang === 'en' ? region + ', ' + water.countryEn : water.nameZh;
    const root = document.getElementById('featured-pour');
    root.innerHTML = `
      <button type="button" class="vessel" data-open-dossier="${water.id}" aria-label="${water.nameEn} · ${pickText('品鉴档案', 'Open profile')}">
        <img src="${global.AquaBottlePhotos[water.id]}" alt="" class="hero-bottle" draggable="false" fetchpriority="high"/>
      </button>
      <div class="pour-label">
        <div class="pour-kicker">${bi('精选名泉', 'Featured')}</div>
        <h2>${water.nameEn}</h2>
        <p>${label}</p>
        <div class="pour-ions"><span>TDS <b>${water.tds.toLocaleString()}</b> mg/L</span><span>pH <b>${formatPH(water)}</b></span></div>
        <button type="button" class="pour-link" data-open-dossier="${water.id}">
          ${bi('品鉴档案', 'Profile')}
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 19 14-14M6 5h13v13"/></svg>
        </button>
      </div>
    `;
    document.getElementById('spot-index').innerHTML = `
      <b>${number(index + 1)}</b>
      <div class="spot-steps">${HERO_SPOTLIGHTS.map((id, i) =>
        `<button type="button" data-spot-id="${id}" aria-label="${getWater(id).nameEn}" aria-pressed="${i === index}"></button>`
      ).join('')}</div>
      <span>${number(HERO_SPOTLIGHTS.length)}</span>`;
    global.AquaWaterEngine?.setWaterMood(water);
  }

  function initSpotlight() {
    document.getElementById('hero-spotlight').addEventListener('click', e => {
      const button = e.target.closest('button');
      if (!button) return;
      const { openDossier: id, step, spotId } = button.dataset;
      if (id) return openDossier(id, button);
      const i = HERO_SPOTLIGHTS.indexOf(state.heroWaterId);
      const n = HERO_SPOTLIGHTS.length;
      state.heroWaterId = spotId || HERO_SPOTLIGHTS[(i + Number(step) + n) % n];
      renderHeroSpotlight();
      if (spotId) document.querySelector('[data-spot-id][aria-pressed="true"]').focus({ preventScroll: true });
      global.AquaAudio?.playDroplet(0.65);
    });
  }

  const regions = {
    'north-america': ['北美洲', 'North America', ['Canada', 'USA', 'Mexico']],
    'south-america': ['南美洲', 'South America', ['Argentina', 'Chile', 'Peru']],
    europe: ['欧洲', 'Europe', ['Italy', 'Norway', 'France', 'Spain', 'Slovenia', 'Portugal', 'Germany', 'Greece', 'Romania', 'Switzerland', 'United Kingdom', 'Iceland']],
    asia: ['亚洲', 'Asia', ['China', 'Japan', 'India']],
    oceania: ['大洋洲', 'Oceania', ['Australia', 'Fiji', 'New Zealand']],
    africa: ['非洲', 'Africa', ['South Africa']],
  };

  function initTotals() {
    const data = WATERS.map(w => w.tds);
    const stats = {
      waters: WATERS.length,
      countries: new Set(WATERS.map(w => w.countryEn)).size,
      tds: Math.min(...data).toLocaleString() + '–' + Math.max(...data).toLocaleString(),
    };
    document.querySelectorAll('[data-total]').forEach(el => el.textContent = stats[el.dataset.total]);
  }

  function renderFilters() {
    const options = (pairs, key) => pairs.map(([value, label]) =>
      `<option value="${value}" ${state.filters[key] === value ? 'selected' : ''}>${label}</option>`).join('');
    const regionsList = Object.entries(regions);
    const countries = [...new Map(WATERS.map(w => [w.countryEn, w.countryZh]))].sort(([a], [b]) => a.localeCompare(b));
    const all = (zh, en) => ['all', pickText(zh, en)];
    document.querySelector('[data-facet="region"]').innerHTML = options([
      all('产区', 'Origin'),
      ...regionsList.map(([id, [zh, en]]) => [id, pickText(zh, en)]),
    ], 'region') + `<optgroup label="${pickText('国家', 'Countries')}">${options(
      countries.map(([en, zh]) => [en, pickText(zh, en)]), 'region'
    )}</optgroup>`;
    document.querySelector('[data-facet="geology"]').innerHTML = options([
      all('水源', 'Source'),
      ...Object.entries(GEOLOGY_LABELS).map(([id, v]) => [id, pickText(v.zh, v.en)]),
    ], 'geology');
    document.querySelector('[data-facet="tdsTier"]').innerHTML = options([
      all('矿化度', 'Minerality'),
      ...Object.entries(TDS_TIERS).map(([id, v]) => [id, pickText(v.labelZh, v.labelEn) + ' · ' + v.range]),
    ], 'tdsTier');

    const tabs = { all: { zh: '全部', en: 'All' }, ...CARBONATION_LABELS };
    document.getElementById('fizz-filter').innerHTML = Object.entries(tabs).map(([id, v]) => {
      const selected = state.filters.carbonation === id;
      return `<button type="button" class="pill-btn ${selected ? 'is-active' : ''}"
        data-carbonation="${id}" aria-pressed="${selected}">${bi(v.zh, id === 'natural-sparkling' ? 'Natural CO₂' : v.en)}</button>`;
    }).join('');
  }

  function normalizeQuery(text) {
    return text.normalize('NFD').replace(/\p{Mark}/gu, '').toLowerCase().replace(/[\s.'’·-]/g, '');
  }


  /* ------------------------------------------------------------------------
     3. Curated Collection Grid (Filters, Search, Sort)
     ------------------------------------------------------------------------ */
  function getFilteredWaters() {
    const { carbonation, tdsTier, region, geology, query, sort } = state.filters;
    const q = normalizeQuery(query);

    let list = WATERS.filter((w) => {
      if (carbonation !== 'all' && w.carbonationKey !== carbonation) return false;
      if (tdsTier !== 'all' && w.tdsTier !== tdsTier) return false;
      if (region !== 'all' && region !== w.countryEn && !regions[region]?.[2].includes(w.countryEn)) return false;
      if (geology !== 'all' && w.geologyKey !== geology) return false;
      if (q) {
        const hay = [
          w.nameEn, w.nameZh, w.countryEn, w.countryZh,
          w.regionEn, w.regionZh, w.geologyEn, w.geologyZh,
          GEOLOGY_LABELS[w.geologyKey].zh, GEOLOGY_LABELS[w.geologyKey].en,
          ...w.pairingsZh, ...w.pairingsEn,
          w.taglineZh, w.taglineEn, w.tastingNoteZh, w.tastingNoteEn,
        ].join(' ').toLowerCase();
        if (!normalizeQuery(hay).includes(q)) return false;
      }
      return true;
    });

    list = list.slice();
    if (sort === 'tds-asc') list.sort((a, b) => a.tds - b.tds);
    else if (sort === 'tds-desc') list.sort((a, b) => b.tds - a.tds);
    else if (sort === 'ph-desc') list.sort((a, b) => (b.ph ?? -1) - (a.ph ?? -1));
    else if (sort === 'heritage') list.sort((a, b) => a.heritageYear - b.heritageYear);
    else list.sort((a, b) => a.rank - b.rank);

    return list;
  }

  function renderCollection(resetPage = false) {
    if (resetPage) state.limit = PAGE_SIZE;
    const grid = document.getElementById('water-grid');
    const countEl = document.getElementById('result-count');
    if (!grid) return;

    const list = getFilteredWaters();
    if (countEl) {
      countEl.innerHTML = state.lang === 'zh'
        ? `匹配 ${list.length} / ${WATERS.length} 款名泉`
        : state.lang === 'en'
          ? `Matched ${list.length} of ${WATERS.length} waters`
          : `${list.length} / ${WATERS.length} 款名泉 · Terroirs`;
    }

    const showMore = document.getElementById('show-more');
    const remaining = list.length - state.limit;
    showMore.hidden = remaining <= 0;
    showMore.innerHTML = bi('查看更多', 'Show more') + ` (${Math.min(state.limit, list.length)} / ${list.length}) ↓`;

    if (list.length === 0) {
      grid.innerHTML = `
        <div class="empty-state" role="status">
          <p style="font-size:1.05rem;font-weight:600;margin:0 0 0.4rem;">
            ${bi('当前筛选条件下未找到匹配名泉', 'No matching waters for the current filter')}
          </p>
          <p style="font-size:0.86rem;color:var(--ink-muted);margin:0 0 1.2rem;">
            ${bi('请尝试其他关键词，或清空筛选条件。', 'Try another search or clear the filters.')}
          </p>
          <button type="button" class="btn btn-primary" id="reset-filters-btn">
            ${bi('重置全部筛选', 'Reset All Filters')}
          </button>
        </div>
      `;
      const resetBtn = document.getElementById('reset-filters-btn');
      if (resetBtn) {
        resetBtn.addEventListener('click', resetFilters);
      }
      return;
    }

    grid.innerHTML = list.slice(0, state.limit).map((w) => {
      const tier = TDS_TIERS[w.tdsTier];
      const carb = CARBONATION_LABELS[w.carbonationKey];
      const inFlight = state.flightIds.includes(w.id);
      const isSpark = w.carbonationKey !== 'still';
      const numStr = String(w.rank).padStart(2, '0');

      const taglineHtml = state.lang === 'zh'
        ? w.taglineZh
        : state.lang === 'en'
          ? w.taglineEn
          : `${w.taglineZh}<span style="display:block;margin-top:0.25rem;font-size:0.78rem;color:var(--ink-muted);">${w.taglineEn}</span>`;

      return `
        <article class="water-card" data-id="${w.id}" style="--card-aura: rgba(${w.tintRGB.join(',')}, 0.17)">
          <div class="card-atelier" data-open-dossier="${w.id}" role="button" tabindex="0" aria-label="Inspect ${w.nameEn}">
            <div class="card-stamp-top">
              <span class="card-index">NO. ${numStr} · ${state.lang === 'zh' ? w.countryZh : w.countryEn.toUpperCase()}</span>
              <span class="card-heritage">EST. ${w.heritageYear}</span>
            </div>
            ${global.AquaBottles.renderBottleSVG(w, { height: 176, context: 'card' })}
          </div>
          <div class="card-body">
            <div class="card-badges">
              <span class="badge">
                <span class="badge-dot" style="background:${tier.color}"></span>
                TDS ${w.tds.toLocaleString()} mg/L
              </span>
              <span class="badge">pH ${formatPH(w)}</span>
              <span class="badge ${isSpark ? 'badge-spark' : ''}">
                ${isSpark ? '◌ ' : ''}${state.lang === 'en' ? (carb.en === 'Naturally Sparkling' ? 'Natural CO₂' : carb.en) : carb.zh}
              </span>
            </div>
            <div class="card-title-row">
              ${state.lang === 'zh'
                ? `<h3 class="card-name-zh">${w.nameZh}</h3><div class="card-name-en" style="font-size:0.95rem;color:var(--ink-muted);font-style:italic;font-weight:400;">${w.nameEn}</div>`
                : state.lang === 'en'
                  ? `<h3 class="card-name-en">${w.nameEn}</h3>`
                  : `<h3 class="card-name-en">${w.nameEn}</h3><div class="card-name-zh">${w.nameZh}</div>`}
            </div>
            <div class="card-origin">
              ${bi(`${w.countryZh} · ${w.regionZh}`, `${w.regionEn}, ${w.countryEn}`)}
            </div>
            <p class="card-tagline">${taglineHtml}</p>
            <div class="card-ions" aria-label="Key mineral ions in mg/L">
              <div class="ion-cell">
                <span class="ion-sym">Ca²⁺</span>
                <span class="ion-num">${formatIon(w.minerals.ca)}</span>
              </div>
              <div class="ion-cell">
                <span class="ion-sym">Mg²⁺</span>
                <span class="ion-num">${formatIon(w.minerals.mg)}</span>
              </div>
              <div class="ion-cell">
                <span class="ion-sym">Na⁺</span>
                <span class="ion-num">${formatIon(w.minerals.na)}</span>
              </div>
              <div class="ion-cell">
                <span class="ion-sym">SiO₂</span>
                <span class="ion-num">${formatIon(w.minerals.sio2)}</span>
              </div>
            </div>
            <div class="card-footer">
              <button type="button" class="card-btn card-btn-inspect" data-open-dossier="${w.id}">
                ${bi('档案', 'Profile')}
              </button>
              <button type="button" class="card-btn card-btn-compare ${inFlight ? 'is-added' : ''}" data-toggle-flight="${w.id}" aria-pressed="${inFlight}">
                ${inFlight ? `✓ ${bi('已选', 'Added')}` : `+ ${bi('对比', 'Compare')}`}
              </button>
            </div>
          </div>
        </article>
      `;
    }).join('');

    // Bind card events
    grid.querySelectorAll('[data-open-dossier]').forEach((el) => {
      el.addEventListener('click', () => openDossier(el.dataset.openDossier, el));
      el.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          openDossier(el.dataset.openDossier, el);
        }
      });
    });

    grid.querySelectorAll('[data-toggle-flight]').forEach((btn) => {
      btn.addEventListener('click', () => toggleFlightWater(btn.dataset.toggleFlight));
    });
  }

  function resetFilters() {
    state.filters = { carbonation: 'all', tdsTier: 'all', region: 'all', geology: 'all', query: '', sort: 'curated' };
    const searchInput = document.getElementById('water-search');
    if (searchInput) searchInput.value = '';
    const sortSel = document.getElementById('water-sort');
    if (sortSel) sortSel.value = 'curated';
    renderFilters();
    renderCollection(true);
    searchInput?.focus({ preventScroll: true });
  }

  /* ------------------------------------------------------------------------
     4. Hydrological Mineral Spectrum Chart
     ------------------------------------------------------------------------ */
  function renderSpectrum() {
    const chartBox = document.getElementById('spectrum-chart');
    const tooltip = document.getElementById('spectrum-tooltip');
    if (!chartBox) return;

    global.AquaCharts.renderSpectrumChart(chartBox, WATERS, {
      mode: state.spectrumMode,
      lang: state.lang,
    });

    chartBox.querySelectorAll('.spectrum-node').forEach((node) => {
      const id = node.dataset.waterId;
      const w = getWater(id);

      const showTip = (evt) => {
        if (!tooltip) return;
        const rect = chartBox.parentElement.getBoundingClientRect();
        const carb = CARBONATION_LABELS[w.carbonationKey];
        tooltip.innerHTML = `
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:4px;">
            <strong style="font-family:var(--font-display-en);font-size:1.05rem;">${w.nameEn}</strong>
            <span style="font-family:var(--font-mono);font-size:0.68rem;color:${w.accentHex};">TDS ${w.tds.toLocaleString()}</span>
          </div>
          <div style="font-size:0.75rem;color:var(--ink-muted);margin-bottom:6px;">
            ${state.lang === 'en' ? `${w.regionEn}, ${w.countryEn}` : `${w.nameZh} · ${w.countryZh}`}
          </div>
          <div style="display:flex;gap:8px;font-family:var(--font-mono);font-size:0.72rem;color:var(--ink-primary);margin-bottom:4px;">
            <span>${node.dataset.xval}</span> · <span>${node.dataset.yval}</span>
          </div>
          <div style="font-size:0.72rem;color:var(--accent-fjord);">
            ${pickText(carb.zh, carb.en)} · ${pickText('点击查看完整品鉴档案', 'Click to open dossier')}
          </div>
        `;
        let left = 24, top = 24;
        if (evt && evt.clientX) {
          left = Math.max(6, Math.min(rect.width - tooltip.offsetWidth - 8, evt.clientX - rect.left + 16));
          top = Math.min(rect.height - 120, Math.max(12, evt.clientY - rect.top - 16));
        }
        tooltip.style.left = `${left + chartBox.parentElement.scrollLeft}px`;
        tooltip.style.top = `${top}px`;
        tooltip.classList.add('is-visible');
      };

      const hideTip = () => {
        if (tooltip) tooltip.classList.remove('is-visible');
      };

      node.addEventListener('pointerenter', showTip);
      node.addEventListener('pointermove', showTip);
      node.addEventListener('pointerleave', hideTip);
      node.addEventListener('focus', () => showTip(null));
      node.addEventListener('blur', hideTip);
      node.addEventListener('click', () => openDossier(id, node));
      node.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          openDossier(id, node);
        }
      });
    });
  }

  /* ------------------------------------------------------------------------
     5. Side-by-Side Tasting Flight Comparator (Up to 3 Waters)
     ------------------------------------------------------------------------ */
  function toggleFlightWater(id) {
    const idx = state.flightIds.indexOf(id);
    if (idx !== -1) {
      if (state.flightIds.length > 2) {
        state.flightIds.splice(idx, 1);
      } else {
        // A flight needs at least two selections.
        return;
      }
    } else {
      if (state.flightIds.length >= 3) {
        state.flightIds.shift();
      }
      state.flightIds.push(id);
    }
    const trigger = state.lastFocusedEl;
    const wasCard = trigger?.closest('.water-card');
    renderCollection();
    if (wasCard) state.lastFocusedEl = document.querySelector(`.water-card [data-open-dossier="${id}"]`);
    if (!state.dossierId) document.querySelector(`[data-toggle-flight="${id}"]`)?.focus({ preventScroll: true });
    renderFlight();
    updateFlightDock(!state.dossierId);
    if (global.AquaAudio && global.AquaAudio.enabled) {
      global.AquaAudio.playDroplet(0.45);
    }
  }

  function updateFlightDock(pulse = false) {
    const dock = document.getElementById('flight-dock');
    const chipsEl = document.getElementById('dock-chips');
    if (!dock || !chipsEl) return;
    chipsEl.innerHTML = state.flightIds.map((id) => {
      const w = getWater(id);
      return `<span class="dock-chip">${w.nameEn}</span>`;
    }).join('');
    if (pulse) {
      dock.classList.add('is-visible');
      clearTimeout(updateFlightDock._timer);
      updateFlightDock._timer = setTimeout(() => {
        dock.classList.remove('is-visible');
      }, 6500);
    }
  }

  function renderFlight() {
    const selectorsEl = document.getElementById('flight-selectors');
    const radarEl = document.getElementById('flight-radar');
    const orderEl = document.getElementById('flight-order');
    const tableEl = document.getElementById('flight-table');
    if (!selectorsEl || !radarEl || !tableEl) return;

    const slotColors = ['#0c6984', '#9c7e4c', '#238564'];
    const selectedWaters = state.flightIds.map(getWater);

    selectorsEl.innerHTML = [0, 1, 2].map((slotIdx) => {
      const w = selectedWaters[slotIdx];
      const optionsHtml = WATERS.map((item) => {
        const label = state.lang === 'zh'
          ? `${item.nameZh} (${item.tds} mg/L)`
          : state.lang === 'en'
            ? `${item.nameEn} (${item.tds} mg/L)`
            : `${item.nameEn} · ${item.nameZh.split(' ')[0]}`;
        const disabled = w?.id !== item.id && state.flightIds.includes(item.id);
        return `<option value="${item.id}" ${disabled ? 'disabled' : ''} ${w && w.id === item.id ? 'selected' : ''}>${label}</option>`;
      }).join('');

      return `
        <div class="flight-slot">
          <div class="flight-slot-head">
            <span class="slot-dot" style="background:${slotColors[slotIdx]}"></span>
            <select data-flight-slot="${slotIdx}" aria-label="Tasting flight slot ${slotIdx + 1}">
              ${w ? '' : `<option disabled selected value="">${pickText('选择一款水', 'Choose a water')}</option>`}
              ${optionsHtml}
            </select>
          </div>
          ${w ? `
            <div class="flight-slot-preview">
              <div style="flex-shrink:0;">${global.AquaBottles.renderBottleSVG(w, { height: 74, context: 'slot' })}</div>
              <div style="min-width:0;">
                <div style="font-size:0.78rem;color:var(--ink-muted);">${bi(w.countryZh, w.countryEn)} · EST. ${w.heritageYear}</div>
                <div style="font-family:var(--font-mono);font-size:0.76rem;color:var(--ink-primary);margin-top:2px;">TDS ${w.tds.toLocaleString()} · pH ${formatPH(w)}</div>
                <div style="font-size:0.72rem;color:var(--accent-fjord);margin-top:2px;">${pickText(CARBONATION_LABELS[w.carbonationKey].zh, CARBONATION_LABELS[w.carbonationKey].en)}</div>
              </div>
            </div>
          ` : ''}
        </div>
      `;
    }).join('');

    selectorsEl.querySelectorAll('[data-flight-slot]').forEach((sel) => {
      sel.addEventListener('change', () => {
        const idx = Number(sel.dataset.flightSlot);
        state.flightIds[idx] = sel.value;
        renderCollection();
        renderFlight();
      });
    });

    // Overlaid multi-water sensory radar
    radarEl.innerHTML = global.AquaCharts.renderRadarSVG(selectedWaters, {
      lang: state.lang,
      size: 312,
    });

    // Recommended Sommelier Tasting Order (Still softest → Sparkling richest)
    const ordered = selectedWaters.slice().sort((a, b) => {
      const ca = a.carbonationKey === 'still' ? 0 : 1;
      const cb = b.carbonationKey === 'still' ? 0 : 1;
      if (ca !== cb) return ca - cb;
      return a.tds - b.tds;
    });
    const orderChain = ordered.map((w, i) => `<strong>${i + 1}. ${w.nameEn}</strong>`).join(' → ');
    if (orderEl) {
      const seqDesc = state.lang === 'zh'
        ? '遵循「先静止后含气、先低矿后高矿」原则，避免高矿与气泡遮蔽前序细微风味。'
        : state.lang === 'en'
          ? 'Always progress from still softest to sparkling richest so high minerality and CO₂ never mask delicate notes.'
          : '遵循「先静止后含气、先低矿后高矿」原则，避免高矿与气泡遮蔽前序细微风味。<span style="display:block;margin-top:4px;opacity:0.85;">Progress from still softest to sparkling richest to avoid palate fatigue.</span>';
      orderEl.innerHTML = `
        <div style="font-family:var(--font-mono);font-size:0.68rem;letter-spacing:0.08em;color:var(--accent-fjord);margin-bottom:4px;">
          ${bi('侍水师建议品饮顺序', 'SOMMELIER TASTING SEQUENCE')}
        </div>
        <div style="margin-bottom:5px;">${orderChain}</div>
        <div style="font-size:0.76rem;line-height:1.55;color:var(--ink-muted);">
          ${seqDesc}
        </div>
      `;
    }

    // Comparison Chemistry Table (consistent max-value analytical peak highlight)
    const rows = [
      { label: `${bi('矿化度', 'TDS')} <span style="font-family:var(--font-mono);font-size:0.72rem;color:var(--ink-muted);">(mg/L)</span>`, get: (w) => w.tds, fmt: (w) => w.tds.toLocaleString(), peak: 'max' },
      { label: bi('酸碱度', 'pH Level'), get: (w) => w.ph, fmt: (w) => formatPH(w), peak: 'max' },
      { label: `${bi('钙', 'Calcium')} <span style="font-family:var(--font-mono);font-size:0.72rem;color:var(--ink-muted);">(Ca²⁺)</span>`, get: (w) => w.minerals.ca, fmt: (w) => formatIon(w.minerals.ca), peak: 'max' },
      { label: `${bi('镁', 'Magnesium')} <span style="font-family:var(--font-mono);font-size:0.72rem;color:var(--ink-muted);">(Mg²⁺)</span>`, get: (w) => w.minerals.mg, fmt: (w) => formatIon(w.minerals.mg), peak: 'max' },
      { label: `${bi('钠', 'Sodium')} <span style="font-family:var(--font-mono);font-size:0.72rem;color:var(--ink-muted);">(Na⁺)</span>`, get: (w) => w.minerals.na, fmt: (w) => formatIon(w.minerals.na), peak: 'max' },
      { label: `${bi('碳酸氢盐', 'Bicarbonate')} <span style="font-family:var(--font-mono);font-size:0.72rem;color:var(--ink-muted);">(HCO₃⁻)</span>`, get: (w) => w.minerals.hco3, fmt: (w) => formatIon(w.minerals.hco3), peak: 'max' },
      { label: `${bi('二氧化硅', 'Silica')} <span style="font-family:var(--font-mono);font-size:0.72rem;color:var(--ink-muted);">(SiO₂)</span>`, get: (w) => w.minerals.sio2, fmt: (w) => formatIon(w.minerals.sio2), peak: 'max' },
      { label: bi('气泡形态', 'Carbonation'), get: () => null, fmt: (w) => pickText(CARBONATION_LABELS[w.carbonationKey].zh, CARBONATION_LABELS[w.carbonationKey].en) },
      { label: bi('推荐侍水温度', 'Serving Temp'), get: () => null, fmt: (w) => w.servingTemp },
      { label: bi('水源地质', 'Aquifer'), get: () => null, fmt: (w) => pickText(GEOLOGY_LABELS[w.geologyKey].zh, GEOLOGY_LABELS[w.geologyKey].en) },
    ];

    tableEl.innerHTML = `
      <thead>
        <tr>
          <th>${bi('指标', 'Parameter')}</th>
          ${selectedWaters.map((w, i) => `
            <th>
              <span class="slot-dot" style="display:inline-block;vertical-align:middle;margin-right:6px;background:${slotColors[i]}"></span>
              ${w.nameEn}
            </th>
          `).join('')}
        </tr>
      </thead>
      <tbody>
        ${rows.map((r) => {
          const vals = selectedWaters.map(r.get).filter((v) => typeof v === 'number');
          const targetVal = vals.length >= 2
            ? (r.peak === 'min' ? Math.min(...vals) : Math.max(...vals))
            : null;
          return `
            <tr>
              <th>${r.label}</th>
              ${selectedWaters.map((w) => {
                const raw = r.get(w);
                const isPeak = targetVal !== null && raw === targetVal;
                return `<td class="${isPeak ? 'is-peak' : ''}">${r.fmt(w)}</td>`;
              }).join('')}
            </tr>
          `;
        }).join('')}
      </tbody>
    `;
  }

  /* ------------------------------------------------------------------------
     6. Gastronomy Pairing Lab
     ------------------------------------------------------------------------ */
  function renderPairingLab() {
    const tabsEl = document.getElementById('pairing-tabs');
    const stageEl = document.getElementById('pairing-stage');
    if (!tabsEl || !stageEl) return;

    tabsEl.innerHTML = PAIRING_SCENARIOS.map((sc) => {
      const active = sc.id === state.pairingId;
      return `
        <button type="button" class="pairing-tab ${active ? 'is-active' : ''}" data-pairing-id="${sc.id}" aria-pressed="${active}">
          <div class="pairing-tab-title bi-zh">${sc.titleZh}</div>
          <div class="pairing-tab-en bi-en">${sc.titleEn}</div>
          <div class="pairing-tab-sub">${state.lang === 'en' ? sc.subtitleEn : sc.subtitleZh}</div>
        </button>
      `;
    }).join('');

    tabsEl.querySelectorAll('[data-pairing-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.pairingId = btn.dataset.pairingId;
        renderPairingLab();
        if (global.AquaAudio && global.AquaAudio.enabled) {
          global.AquaAudio.playDroplet(0.35);
        }
      });
    });

    const current = PAIRING_SCENARIOS.find((s) => s.id === state.pairingId) || PAIRING_SCENARIOS[0];
    const picks = current.recommended.map(getWater);

    const rationaleHtml = state.lang === 'zh'
      ? `<p class="pairing-rationale">${current.scienceZh}</p>`
      : state.lang === 'en'
        ? `<p class="pairing-rationale">${current.scienceEn}</p>`
        : `<p class="pairing-rationale">${current.scienceZh}</p><p class="pairing-rationale" style="margin-top:0.65rem;color:var(--ink-muted);font-size:0.84rem;">${current.scienceEn}</p>`;

    stageEl.innerHTML = `
      <div>
        <div class="dossier-section-label">${bi('水化学配餐原理解析', 'GASTRONOMIC CHEMISTRY RATIONALE')}</div>
        <h3 class="pairing-science-title">${state.lang === 'en' ? current.titleEn : current.titleZh}</h3>
        ${state.lang === 'dual' ? `<div class="pairing-science-en">${current.titleEn}</div>` : '<div style="height:0.6rem;"></div>'}
        ${rationaleHtml}
      </div>
      <div class="pairing-picks">
        ${picks.map((w, idx) => `
          <div class="pairing-pick-card" data-open-dossier="${w.id}" role="button" tabindex="0">
            <div class="pairing-rank">${idx === 0 ? bi('首选推荐', 'PRIMARY POUR') : bi(`备选 ${idx + 1}`, `ALT ${idx + 1}`)}</div>
            <div style="display:flex;justify-content:center;margin:0.25rem 0;">
              ${global.AquaBottles.renderBottleSVG(w, { height: 126, context: 'pair' })}
            </div>
            <div style="font-family:var(--font-display-en);font-size:1.15rem;font-weight:600;margin-top:0.35rem;">${w.nameEn}</div>
            <div style="font-size:0.78rem;color:var(--ink-secondary);margin-bottom:0.35rem;">${state.lang === 'en' ? w.countryEn : w.nameZh.split(' ')[0]}</div>
            <div style="font-family:var(--font-mono);font-size:0.7rem;color:var(--accent-fjord);">
              TDS ${w.tds.toLocaleString()} · pH ${formatPH(w)}
            </div>
          </div>
        `).join('')}
      </div>
    `;

    stageEl.querySelectorAll('[data-open-dossier]').forEach((card) => {
      card.addEventListener('click', () => openDossier(card.dataset.openDossier, card));
      card.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          openDossier(card.dataset.openDossier, card);
        }
      });
    });
  }

  /* ------------------------------------------------------------------------
     7. Sommelier Editorial Monograph
     ------------------------------------------------------------------------ */
  function renderMonograph() {
    const grid = document.getElementById('monograph-grid');
    if (!grid) return;

    grid.innerHTML = MONOGRAPH_NOTES.map((n) => {
      const bodyHtml = state.lang === 'zh'
        ? `<p class="monograph-body">${n.bodyZh}</p>`
        : state.lang === 'en'
          ? `<p class="monograph-body">${n.bodyEn}</p>`
          : `<p class="monograph-body">${n.bodyZh}</p><p class="monograph-body" style="margin-top:0.55rem;color:var(--ink-muted);font-size:0.83rem;">${n.bodyEn}</p>`;
      return `
        <article class="monograph-card">
          <div class="monograph-num">${n.num}</div>
          <h3 class="monograph-title">
            <span class="bi-zh" style="font-family:var(--font-display-zh);font-weight:600;">${n.titleZh}</span>
            <span class="bi-sep" aria-hidden="true">/</span>
            <span class="bi-en" style="font-family:var(--font-display-en);font-style:italic;font-size:1.18rem;color:var(--accent-fjord-deep);">${n.titleEn}</span>
          </h3>
          ${bodyHtml}
        </article>
      `;
    }).join('');
  }

  /* ------------------------------------------------------------------------
     8. Sommelier Dossier Modal (Full Accessible Lab Sheet)
     ------------------------------------------------------------------------ */
  function isolateDossier(open) {
    for (const el of document.querySelectorAll('body > :is(main, header, footer, .flight-dock, .skip-link)')) {
      el.inert = open;
    }
  }

  function openDossier(id, triggerEl) {
    const backdrop = document.getElementById('dossier-backdrop');
    if (!backdrop) return;
    const w = getWater(id);
    state.dossierId = id;
    state.lastFocusedEl = triggerEl || document.activeElement;

    renderDossierContent(w);
    document.getElementById('dossier-body').scrollTop = 0;
    document.getElementById('flight-dock').classList.remove('is-visible');
    isolateDossier(true);
    backdrop.classList.add('is-open');
    backdrop.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';

    if (global.AquaAudio && global.AquaAudio.enabled) {
      global.AquaAudio.playGlassChime(w.carbonationKey !== 'still');
    }

    const closeBtn = document.getElementById('dossier-close-btn');
    if (closeBtn) closeBtn.focus();
  }

  function closeDossier() {
    const backdrop = document.getElementById('dossier-backdrop');
    if (!backdrop) return;
    isolateDossier(false);
    backdrop.classList.remove('is-open');
    backdrop.setAttribute('aria-hidden', 'true');
    document.body.style.overflow = '';
    state.dossierId = null;
    state.lastFocusedEl?.focus({ preventScroll: true });
    state.lastFocusedEl = null;
  }

  function renderDossierContent(w) {
    const still = w.carbonationKey === 'still';
    const glasswareEn = w.glasswareEn || (still ? 'Stemmed tasting glass' : 'Narrow tulip glass');
    const glasswareZh = w.glasswareZh || (still ? '高脚品鉴杯' : '收口郁金香杯');
    const titleEl = document.getElementById('dossier-title');
    const bodyEl = document.getElementById('dossier-body');
    if (!titleEl || !bodyEl) return;

    const tier = TDS_TIERS[w.tdsTier];
    const inFlight = state.flightIds.includes(w.id);

    titleEl.innerHTML = `
      <span style="font-family:var(--font-display-en);font-size:1.35rem;font-weight:600;">${w.nameEn}</span>
      <span style="margin-left:0.5rem;font-family:var(--font-display-zh);font-size:0.95rem;color:var(--ink-muted);">${state.lang === 'en' ? `— ${w.countryEn}` : w.nameZh}</span>
    `;

    // Logarithmic normalized bar width for wide-range mineral chemistry (0.1 → 7700 mg/L)
    const ions = [
      { sym: 'Ca²⁺', nameZh: '钙离子', nameEn: 'Calcium', val: w.minerals.ca, max: 650 },
      { sym: 'Mg²⁺', nameZh: '镁离子', nameEn: 'Magnesium', val: w.minerals.mg, max: 1350 },
      { sym: 'Na⁺', nameZh: '钠离子', nameEn: 'Sodium', val: w.minerals.na, max: 1650 },
      { sym: 'HCO₃⁻', nameZh: '碳酸氢盐', nameEn: 'Bicarbonate', val: w.minerals.hco3, max: 7800 },
      { sym: 'SiO₂', nameZh: '二氧化硅', nameEn: 'Silica', val: w.minerals.sio2, max: 100 },
    ];

    const chemBarsHtml = ions.map((ion) => {
      const pct = ion.val == null
        ? 0
        : Math.max(4, Math.min(100, (Math.log10(ion.val + 1) / Math.log10(ion.max + 1)) * 100));
      return `
        <div class="chem-row">
          <span style="color:var(--ink-secondary);font-weight:500;">
            <strong style="font-family:var(--font-mono);color:var(--ink-primary);">${ion.sym}</strong>
            <span style="font-size:0.74rem;color:var(--ink-muted);margin-left:4px;">${state.lang === 'en' ? ion.nameEn : ion.nameZh}</span>
          </span>
          <div class="chem-bar-track">
            <div class="chem-bar-fill" style="width:${pct.toFixed(1)}%;background:${ion.val == null ? 'transparent' : `linear-gradient(90deg, rgba(${w.tintRGB.join(',')},0.75), ${w.accentHex})`}"></div>
          </div>
          <span class="chem-val">${ion.val == null ? formatIon(null) : `${Number(ion.val).toLocaleString()} mg/L`}</span>
        </div>
      `;
    }).join('');

    const pairings = state.lang === 'en' ? w.pairingsEn : state.lang === 'zh' ? w.pairingsZh : w.pairingsZh.map((p, i) => `${p} · <span style="color:var(--ink-muted);">${w.pairingsEn[i]}</span>`);

    bodyEl.innerHTML = `
      <div class="dossier-portrait" style="--modal-aura: rgba(${w.tintRGB.join(',')}, 0.22)">
        <div style="font-family:var(--font-mono);font-size:0.68rem;letter-spacing:0.1em;color:var(--ink-muted);margin-bottom:0.4rem;">
          ${w.coords || pickText(w.countryZh, w.countryEn)} · EST. ${w.heritageYear}
        </div>
        ${global.AquaBottles.renderBottleSVG(w, { height: 224, context: 'modal' })}
        <div style="margin-top:0.85rem;font-size:0.78rem;color:var(--ink-secondary);line-height:1.55;">
          ${w.sourceUrl
            ? `<a class="source-link" target="_blank" rel="noopener noreferrer" href="${w.sourceUrl}">${pickText('水质与瓶图', 'Profile & photo')} · Fine Waters ↗</a>`
            : bi(w.bottleCreditZh, w.bottleCreditEn)}
          ${w.reference ? `<br><a class="source-link" target="_blank" rel="noopener noreferrer" href="${w.reference.url}">${w.reference.label} ↗</a>` : ''}
        </div>
        <div class="dossier-serve-grid">
          <div class="spec-chip">
            <div class="spec-chip-label">${state.lang === 'en' ? 'TDS' : '矿化度 · TDS'}</div>
            <div class="spec-chip-val">${w.tdsRange} <span style="font-size:0.65rem;font-weight:400;">mg/L</span></div>
          </div>
          <div class="spec-chip">
            <div class="spec-chip-label">${state.lang === 'en' ? 'pH' : '酸碱度 · pH'}</div>
            <div class="spec-chip-val">${formatPH(w)}</div>
          </div>
          <div class="spec-chip">
            <div class="spec-chip-label">${state.lang === 'en' ? 'Serve Temp' : state.lang === 'zh' ? '侍水温度' : '侍水 · Temp'}</div>
            <div class="spec-chip-val">${w.servingTemp}</div>
          </div>
          <div class="spec-chip">
            <div class="spec-chip-label">${state.lang === 'en' ? 'Minerality' : state.lang === 'zh' ? '矿级分类' : '矿级 · Tier'}</div>
            <div class="spec-chip-val" style="font-size:0.76rem;color:${tier.color}">${state.lang === 'en' ? tier.labelEn : tier.labelZh}</div>
          </div>
        </div>
        <div style="width:100%;margin-top:0.85rem;font-size:0.76rem;line-height:1.55;color:var(--ink-muted);text-align:left;">
          <div><strong style="color:var(--ink-secondary);">${state.lang === 'en' ? 'Stemware:' : '杯具：'}</strong> ${state.lang === 'en' ? glasswareEn : glasswareZh}</div>
          ${state.lang === 'dual' ? `<div style="font-size:0.71rem;color:var(--ink-whisper);margin-left:2.4rem;">${glasswareEn}</div>` : ''}
          <div style="margin-top:5px;">${w.priceTier ? priceLabel(w.priceTier) : bi(CARBONATION_LABELS[w.carbonationKey].zh, CARBONATION_LABELS[w.carbonationKey].en)}</div>
        </div>
        <button type="button" class="card-btn card-btn-compare ${inFlight ? 'is-added' : ''}" id="dossier-flight-btn" style="width:100%;margin-top:1rem;white-space:nowrap;">
          ${inFlight ? `✓ ${bi('已在对比台', 'In Flight')}` : `+ ${bi('加入对比台', 'Add to Flight')}`}
        </button>
      </div>

      <div>
        <div class="dossier-section-label">${bi('风土与地质溯源', 'TERROIR & HYDROLOGICAL PROVENANCE')}</div>
        <div style="font-size:0.82rem;color:var(--accent-fjord-deep);font-weight:600;margin-bottom:0.45rem;">
          ${bi(`${w.countryZh} · ${w.regionZh} · ${w.aquiferAgeZh || GEOLOGY_LABELS[w.geologyKey].zh}`, `${w.regionEn}, ${w.countryEn} · ${w.aquiferAgeEn || GEOLOGY_LABELS[w.geologyKey].en}`)}
        </div>
        <p style="margin:0 0 0.55rem;font-size:0.9rem;line-height:1.8;color:var(--ink-primary);">
          ${state.lang === 'en' ? w.storyEn : w.storyZh}
        </p>
        ${state.lang === 'dual' ? `<p style="margin:0 0 0.8rem;font-size:0.83rem;line-height:1.7;color:var(--ink-muted);">${w.storyEn}</p>` : ''}

        <div class="dossier-section-label">${bi('侍水师风味品评', 'SOMMELIER TASTING NOTE')}</div>
        <blockquote style="margin:0;padding:0.75rem 1rem;border-left:2px solid ${w.accentHex};background:rgba(12,105,132,0.04);border-radius:0 var(--radius-sm) var(--radius-sm) 0;">
          <p style="margin:0;font-size:0.88rem;line-height:1.75;color:var(--ink-primary);">${state.lang === 'en' ? w.tastingNoteEn : w.tastingNoteZh}</p>
          ${state.lang === 'dual' ? `<p style="margin:0.4rem 0 0;font-size:0.8rem;line-height:1.65;color:var(--ink-muted);font-style:italic;">${w.tastingNoteEn}</p>` : ''}
        </blockquote>

        <div class="dossier-section-label">${bi('实验室矿物质图谱 (mg/L · 对数比例尺)', 'MINERAL CHEMISTRY (mg/L · LOG SCALE)')}</div>
        <div class="chem-bars">${chemBarsHtml}</div>

        <div class="dossier-bottom-split">
          <div style="display:flex;justify-content:center;width:100%;">
            ${global.AquaCharts.renderRadarSVG([w], { lang: state.lang, size: 248 })}
          </div>
          <div>
            <div class="dossier-section-label" style="margin-top:0;">${bi('推荐餐酒搭配', 'CULINARY PAIRINGS')}</div>
            <ul class="pairing-list">
              ${pairings.map((p) => `<li>${p}</li>`).join('')}
            </ul>
            <p style="margin:0.85rem 0 0;font-size:0.72rem;line-height:1.6;color:var(--ink-whisper);">
              ${w.sourceNoteEn ? bi(w.sourceNoteZh, w.sourceNoteEn) : bi('不同产品版本的数值可能有差异。', 'Values can vary by edition.')}
            </p>
          </div>
        </div>
      </div>
    `;

    const flightBtn = document.getElementById('dossier-flight-btn');
    if (flightBtn) {
      flightBtn.addEventListener('click', () => {
        toggleFlightWater(w.id);
        renderDossierContent(w);
        document.getElementById('dossier-flight-btn').focus({ preventScroll: true });
      });
    }
  }

  /* ------------------------------------------------------------------------
     9. Scroll Depth Gauge & Navigation State
     ------------------------------------------------------------------------ */
  function initScrollEffects() {
    const header = document.getElementById('site-header');
    const fill = document.getElementById('depth-fill');
    const readout = document.getElementById('depth-readout');

    const nav = [...document.querySelectorAll('.nav-links a')];
    const dock = document.getElementById('flight-dock');
    const collection = document.getElementById('collection');
    const update = () => {
      const scrollY = window.scrollY || window.pageYOffset;
      if (header) header.classList.toggle('is-scrolled', scrollY > 36);

      const active = nav.filter(a => document.querySelector(a.hash).getBoundingClientRect().top <= 145).pop();
      for (const item of nav) item.classList.toggle('is-active', item === active);
      if (dock.classList.contains('is-visible')) {
        const bounds = collection.getBoundingClientRect();
        if (bounds.top > 150 || bounds.bottom < 140) dock.classList.remove('is-visible');
      }
      const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      const pct = Math.max(0, Math.min(1, scrollY / maxScroll));
      if (fill) fill.style.height = `${(8 + pct * 92).toFixed(1)}%`;
      if (readout) {
        // Maps scroll depth from 0m surface down to -1800m deep thermal aquifer
        const depthM = Math.round(pct * 1800);
        readout.textContent = depthM === 0 ? '0m SURFACE' : `−${depthM}m AQUIFER`;
      }
    };

    window.addEventListener('scroll', update, { passive: true });
    update();
  }

  /* ------------------------------------------------------------------------
     10. Bootstrap & Event Wiring
     ------------------------------------------------------------------------ */
  function init() {
    const glacier = document.querySelector('.glacier');
    document.getElementById('water-grid').style.setProperty('--pool-image', 'url(' + glacier.src + ')');
    initTotals();
    initSpotlight();
    global.AquaWaterEngine?.init('water-canvas');

    // Language switchers
    document.querySelectorAll('.lang-btn').forEach((btn) => {
      btn.addEventListener('click', () => setLang(btn.dataset.lang));
    });

    // Sound toggle
    const soundBtn = document.getElementById('sound-toggle');
    if (soundBtn && global.AquaAudio) {
      soundBtn.addEventListener('click', () => {
        const on = global.AquaAudio.toggle();
        soundBtn.classList.toggle('is-on', on);
        soundBtn.setAttribute('aria-pressed', String(on));
        soundBtn.title = on ? 'Mute water acoustics / 关闭水声' : 'Enable subtle water acoustics / 开启微水声';
      });
    }

    const menu = document.getElementById('menu-toggle');
    const links = document.getElementById('nav-links');
    const setOpen = open => {
      menu.setAttribute('aria-expanded', String(open));
      links.classList.toggle('is-open', open);
    };
    menu.addEventListener('click', () => setOpen(menu.getAttribute('aria-expanded') !== 'true'));
    document.addEventListener('click', e => {
      if (!menu.contains(e.target)) setOpen(false);
    });
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && menu.getAttribute('aria-expanded') === 'true') {
        setOpen(false);
        menu.focus();
      }
    });

    document.getElementById('fizz-filter').addEventListener('click', e => {
      const button = e.target.closest('[data-carbonation]');
      if (!button) return;
      state.filters.carbonation = button.dataset.carbonation;
      document.querySelectorAll('[data-carbonation]').forEach(b => {
        b.classList.toggle('is-active', b === button);
        b.setAttribute('aria-pressed', String(b === button));
      });
      renderCollection(true);
    });
    document.querySelectorAll('[data-facet]').forEach(el => {
      el.addEventListener('change', () => {
        state.filters[el.dataset.facet] = el.value;
        renderCollection(true);
      });
    });
    document.getElementById('clear-filters').addEventListener('click', resetFilters);
    document.getElementById('show-more').addEventListener('click', () => {
      const previousCount = state.limit;
      state.limit += PAGE_SIZE;
      renderCollection();
      document.querySelectorAll('#water-grid .card-atelier')[previousCount]?.focus({ preventScroll: true });
    });


    // Search input
    const searchInput = document.getElementById('water-search');
    if (searchInput) {
      searchInput.addEventListener('input', (e) => {
        state.filters.query = e.target.value;
        renderCollection(true);
      });
    }

    // Sort select
    const sortSel = document.getElementById('water-sort');
    if (sortSel) {
      sortSel.addEventListener('change', (e) => {
        state.filters.sort = e.target.value;
        renderCollection(true);
      });
    }

    // Spectrum axis tabs
    document.querySelectorAll('[data-spectrum-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.spectrumMode = btn.dataset.spectrumMode;
        document.querySelectorAll('[data-spectrum-mode]').forEach((b) => {
          b.classList.toggle('is-active', b === btn);
          b.setAttribute('aria-pressed', String(b === btn));
        });
        renderSpectrum();
      });
    });

    // Modal close events
    const backdrop = document.getElementById('dossier-backdrop');
    const closeBtn = document.getElementById('dossier-close-btn');
    if (closeBtn) closeBtn.addEventListener('click', closeDossier);
    if (backdrop) {
      backdrop.addEventListener('click', (e) => {
        if (e.target === backdrop) closeDossier();
      });
    }
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && state.dossierId) {
        closeDossier();
      }
    });

    // Floating dock jump
    const dockJump = document.getElementById('dock-jump-btn');
    if (dockJump) {
      dockJump.addEventListener('click', () => {
        const el = document.getElementById('flight');
        if (el) el.scrollIntoView({ behavior: 'smooth' });
        const dock = document.getElementById('flight-dock');
        if (dock) dock.classList.remove('is-visible');
      });
    }

    initScrollEffects();
    setLang('dual');
    updateFlightDock(false);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})(window);

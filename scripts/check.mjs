// Run against the shipped single HTML file, including the embedded photo map.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const html = fs.readFileSync(new URL('../dist/index.html', import.meta.url), 'utf8');
assert.doesNotMatch(html, /@asset\(|<!-- INLINE_|<script[^>]*\bsrc=|<link[^>]*\bstylesheet/i);
const code = html.match(/<script>([\s\S]+)<\/script>/)[1];
const context = { window: {}, document: { readyState: 'loading', addEventListener() {} } };
vm.runInNewContext(code, context, { timeout: 3000 });
const { AquaData, AquaBottlePhotos, AquaCharts } = context.window;
const { WATERS, HERO_SPOTLIGHTS, PAIRING_SCENARIOS, TDS_TIERS, CARBONATION_LABELS, GEOLOGY_LABELS } = AquaData;
const ids = new Set(WATERS.map(w => w.id));
assert.equal(ids.size, WATERS.length);
assert.deepEqual([...ids].sort(), Object.keys(AquaBottlePhotos).sort());

for (const w of WATERS) {
  const image = Buffer.from(AquaBottlePhotos[w.id].split(',')[1], 'base64');
  assert.equal(image.toString('ascii', 8, 12), 'WEBP', w.id);
  assert.ok(TDS_TIERS[w.tdsTier] && CARBONATION_LABELS[w.carbonationKey] && GEOLOGY_LABELS[w.geologyKey], w.id);
  assert.ok(w.tintRGB.every(Number.isFinite), w.id);
  assert.ok(Number.isFinite(w.tds) && w.tds > 0, w.id);
  assert.ok(Number.isFinite(w.ph) || (w.phRange?.length === 2 && w.phRange[0] < w.phRange[1]), w.id);
  for (const name of ['ca', 'mg', 'na', 'hco3', 'sio2']) {
    const value = w.minerals[name];
    assert.ok(value === null || (Number.isFinite(value) && value >= 0), w.id + ' ' + name);
  }
  for (const key of ['country', 'region', 'name', 'tagline', 'story', 'tastingNote']) {
    assert.ok(w[key + 'Zh'] && w[key + 'En'], w.id + ' ' + key);
  }
  assert.equal(w.pairingsEn.length, w.pairingsZh.length, w.id);
  assert.doesNotMatch(AquaCharts.renderRadarSVG([w]), /NaN|undefined/);
}
for (const id of [...HERO_SPOTLIGHTS, ...PAIRING_SCENARIOS.flatMap(s => s.recommended)]) assert.ok(ids.has(id), id);

// A fixed text width is sufficient here to check point selection and SVG coordinates.
context.document.createElement = () => ({
  getContext: () => ({ measureText: text => ({ width: text.length * 7 }) }),
});
for (const mode of ['tds-ph', 'ca-mg', 'sio2-na']) {
  const plot = {};
  AquaCharts.renderSpectrumChart(plot, WATERS, { mode });
  assert.doesNotMatch(plot.innerHTML, /NaN|undefined|null/);
  const expected = WATERS.filter(w => {
    if (mode === 'sio2-na') return w.minerals.sio2 != null && w.minerals.na > 0;
    if (mode === 'ca-mg') return w.minerals.ca != null && w.minerals.mg != null;
    return true;
  });
  assert.equal((plot.innerHTML.match(/data-water-id=/g) || []).length, expected.length);
  if (mode === 'tds-ph') {
    assert.equal((plot.innerHTML.match(/class="node-range"/g) || []).length, WATERS.filter(w => w.phRange).length);
  }
}
console.log(`Checked ${ids.size} waters, photos, 3 spectra and ${PAIRING_SCENARIOS.length} pairing scenarios.`);

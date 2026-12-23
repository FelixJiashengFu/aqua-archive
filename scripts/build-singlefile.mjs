#!/usr/bin/env node
/**
 * Bundles modular AQUA ARCHIVE source files AND verified transparent real bottle
 * studio photographs (.webp) into a single self-contained HTML file that works
 * seamlessly offline via file:// and over http://localhost.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const srcDir = path.join(rootDir, 'src');
const bottlesDir = path.join(srcDir, 'assets', 'bottles');
const distDir = path.join(rootDir, 'dist');
const distHtml = path.join(distDir, 'index.html');

const userHtmlDir = '/Volumes/大盘盘是我哒/大四上要学的/生产的HTML';
const userHtmlFile = path.join(userHtmlDir, '水鉴_世界高级矿泉水风土图鉴_双语版.html');

const cssFiles = [
  'styles/tokens.css',
  'styles/main.css',
];

const jsFiles = [
  'data/waters.js',
  'canvas/waterAudio.js',
  'canvas/waterSurface.js',
  'components/bottles.js',
  'components/charts.js',
  'app.js',
];

// Pack verified transparent WebP studio cutouts into window.AquaBottlePhotos
const photoMap = {};
const bottleFiles = fs.readdirSync(bottlesDir).filter((f) => f.endsWith('.webp')).sort();
for (const f of bottleFiles) {
  const id = path.basename(f, '.webp');
  const b64 = fs.readFileSync(path.join(bottlesDir, f)).toString('base64');
  photoMap[id] = `data:image/webp;base64,${b64}`;
}
const photoScript = `/* --- embedded real studio bottle photography (${bottleFiles.length} bottles) --- */\nwindow.AquaBottlePhotos = ${JSON.stringify(photoMap)};`;

const template = fs.readFileSync(path.join(srcDir, 'template.html'), 'utf8');
const combinedCss = cssFiles
  .map((f) => `/* --- ${f} --- */\n${fs.readFileSync(path.join(srcDir, f), 'utf8')}`)
  .join('\n\n');

const combinedJs = [
  photoScript,
  ...jsFiles.map((f) => `/* --- ${f} --- */\n${fs.readFileSync(path.join(srcDir, f), 'utf8')}`),
].join('\n\n');

const output = template
  .replace('<!-- INLINE_STYLES -->', `<style>\n${combinedCss}\n  </style>`)
  .replace('<!-- INLINE_SCRIPTS -->', `<script>\n${combinedJs}\n  </script>`);

fs.mkdirSync(distDir, { recursive: true });
fs.writeFileSync(distHtml, output, 'utf8');
console.log(`Built ${distHtml} with ${bottleFiles.length} embedded real photos (${(Buffer.byteLength(output, 'utf8') / 1024).toFixed(1)} KB)`);

if (fs.existsSync(userHtmlDir)) {
  fs.writeFileSync(userHtmlFile, output, 'utf8');
  console.log(`Copied standalone HTML to ${userHtmlFile}`);
} else {
  console.warn(`Warning: User HTML output directory not mounted: ${userHtmlDir}`);
}

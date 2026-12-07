// Renders the CodeMole PNG exports and the preview sheet from the SVG sources in this folder.
//
//   npm install --no-save @resvg/resvg-js
//   node assets/brand/render.mjs
//
// 16px and 32px exports are rendered from favicon.svg (the small-size optical variant);
// 128px and up are rendered from codemole-mark.svg.
import { Resvg } from '@resvg/resvg-js';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const pngDir = path.join(here, 'png');
fs.mkdirSync(pngDir, { recursive: true });

const read = (name) => fs.readFileSync(path.join(here, name), 'utf8');
const sources = {
  mark: read('codemole-mark.svg'),
  favicon: read('favicon.svg'),
  logo: read('codemole-logo.svg'),
  logoLight: read('codemole-logo-light.svg'),
};

function render(svg, width) {
  return new Resvg(svg, { fitTo: { mode: 'width', value: width } }).render().asPng();
}

const exports = {};
for (const size of [16, 32, 128, 256, 512]) {
  const png = render(size <= 32 ? sources.favicon : sources.mark, size);
  exports[size] = png;
  fs.writeFileSync(path.join(pngDir, `codemole-mark-${size}.png`), png);
}
const logoPng = render(sources.logo, 960);
const logoLightPng = render(sources.logoLight, 960);
fs.writeFileSync(path.join(pngDir, 'codemole-logo.png'), logoPng);
fs.writeFileSync(path.join(pngDir, 'codemole-logo-light.png'), logoLightPng);

// Preview sheet: every export at its true pixel size, on dark and on light.
const uri = (png) => `data:image/png;base64,${png.toString('base64')}`;
const logoHeight = (png, width) => {
  const h = png.readUInt32BE(20), w = png.readUInt32BE(16);
  return (h / w) * width;
};

const W = 1440;
const BAND = 700;
const font = `font-family="Segoe UI, Helvetica, Arial, sans-serif"`;

function band(y, theme) {
  const dark = theme === 'dark';
  const bg = dark ? '#0B0E17' : '#F5F6FA';
  const fg = dark ? '#94A3B8' : '#475569';
  const tabBg = dark ? '#1A1F2E' : '#FFFFFF';
  const tabFg = dark ? '#E2E8F0' : '#0F172A';
  const stroke = dark ? '#262C3D' : '#DDE1EA';
  const logo = dark ? logoPng : logoLightPng;
  const label = (x, ly, text) => `<text x="${x}" y="${ly}" ${font} font-size="13" fill="${fg}">${text}</text>`;

  let s = `<rect x="0" y="${y}" width="${W}" height="${BAND}" fill="${bg}"/>`;
  s += `<text x="48" y="${y + 52}" ${font} font-size="15" font-weight="600" fill="${fg}" letter-spacing="1.5">${dark ? 'ON DARK' : 'ON LIGHT'}</text>`;

  const top = y + 84;
  s += `<image x="48" y="${top}" width="512" height="512" href="${uri(exports[512])}"/>` + label(48, top + 540, '512');
  let x = 600;
  const baseline = top + 256;
  for (const size of [256, 128, 32, 16]) {
    s += `<image x="${x}" y="${baseline - size}" width="${size}" height="${size}" href="${uri(exports[size])}"/>`;
    s += label(x, baseline + 28, String(size));
    x += size + 48;
  }
  s += `<image x="${x}" y="${baseline - 128}" width="128" height="128" image-rendering="optimizeSpeed" href="${uri(exports[16])}"/>`;
  s += label(x, baseline + 28, '16 (zoomed 8x)');

  const logoWidth = 480;
  const logoY = top + 320;
  s += `<image x="600" y="${logoY}" width="${logoWidth}" height="${logoHeight(logo, logoWidth)}" href="${uri(logo)}"/>`;
  s += label(600, logoY + logoHeight(logo, logoWidth) + 28, dark ? 'codemole-logo.svg' : 'codemole-logo-light.svg');

  const tabY = top + 452;
  s += `<rect x="600" y="${tabY}" width="240" height="36" rx="10" fill="${tabBg}" stroke="${stroke}"/>`;
  s += `<image x="614" y="${tabY + 10}" width="16" height="16" href="${uri(exports[16])}"/>`;
  s += `<text x="640" y="${tabY + 23}" ${font} font-size="13" fill="${tabFg}">CodeMole: System map</text>`;
  s += label(600, tabY + 64, 'favicon in a browser tab (16px)');
  return s;
}

const sheet = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${BAND * 2}">${band(0, 'dark')}${band(BAND, 'light')}</svg>`;
fs.writeFileSync(path.join(here, 'preview.png'), new Resvg(sheet, { font: { loadSystemFonts: true } }).render().asPng());
console.log('Rendered PNG exports and preview.png');

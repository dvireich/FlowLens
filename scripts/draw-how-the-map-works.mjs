// Draws the README's "How the map works" illustration: the base map, the glass layers floating over it,
// and the glass stairs down into a layer, its flows and its code. One isometric scene, in a dark and a light variant.
//
//   node scripts/draw-how-the-map-works.mjs
//
// Writes docs/media/how-the-map-works{,-light}.svg and a 2x PNG fallback of the dark one (rendered by Playwright's Chromium).
import { chromium } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const mediaDir = path.join(root, 'docs', 'media');

const WIDTH = 1200;
const HEIGHT = 756;
const README_WIDTH = 880;
const FONT = `Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif`;

const THEMES = {
  dark: {
    file: 'how-the-map-works',
    // The dark card reads on any page, so it is also the PNG fallback for renderers without <picture>.
    png: true,
    background: ['#141A2B', '#0A0D16'],
    backgroundGlow: '#3B4C8A',
    frame: ['#FFFFFF', 0.08],
    shadow: ['#000000', 0.55],
    text: '#E8EDF5',
    muted: '#8B97AD',
    floor: { top: ['#1A2134', '#141A2A'], left: '#0F1422', right: '#0C101B', rim: ['#FFFFFF', 0.14], edge: ['#FFFFFF', 0.05], dot: ['#FFFFFF', 0.07] },
    tile: { top: ['#2A3550', '#222C44'], left: '#1A2236', right: '#151C2D', rim: ['#FFFFFF', 0.28], edge: ['#8FA3C7', 0.22], label: '#E8EDF5', halo: ['#0B0F1A', 0.55] },
    call: '#7D8BA6',
    glass: { sheen: 0.05, topOpacity: [0.11, 0.025], sideOpacity: [0.42, 0.26], backRim: ['#FFFFFF', 0.5], frontRim: 0.85, ghost: 0.12 },
    stratum: { top: ['#B9C8FF', 0.13, 0.04], side: ['#B9C8FF', 0.14, 0.05], rim: ['#FFFFFF', 0.55], edge: ['#B9C8FF', 0.3] },
    chip: { fill: ['#0B0F1A', 0.88], what: '#F1F5F9', why: '#94A3B8' },
    tints: { changes: '#22D3EE', planned: '#FBBF24', improvements: '#A78BFA', dead: '#FB7185' },
    dig: '#93C5FD',
    code: ['#5B6A86', '#7DD3FC', '#C4B5FD', '#5B6A86'],
  },
  light: {
    file: 'how-the-map-works-light',
    background: ['#FBFCFE', '#EEF1F7'],
    backgroundGlow: '#C7D2FE',
    frame: ['#0F172A', 0.08],
    shadow: ['#1E293B', 0.13],
    text: '#0F172A',
    muted: '#5B6478',
    floor: { top: ['#FFFFFF', '#F3F5FA'], left: '#E3E8F1', right: '#D6DDE9', rim: ['#FFFFFF', 1], edge: ['#0F172A', 0.08], dot: ['#0F172A', 0.08] },
    tile: { top: ['#FFFFFF', '#F6F8FC'], left: '#E2E8F2', right: '#D3DBE8', rim: ['#FFFFFF', 1], edge: ['#64748B', 0.3], label: '#0F172A', halo: ['#FFFFFF', 0.85] },
    call: '#8A96AB',
    glass: { sheen: 0.35, topOpacity: [0.16, 0.05], sideOpacity: [0.5, 0.34], backRim: ['#FFFFFF', 0.95], frontRim: 0.9, ghost: 0.22 },
    stratum: { top: ['#FFFFFF', 0.75, 0.45], side: ['#C9D3E3', 0.7, 0.55], rim: ['#FFFFFF', 1], edge: ['#64748B', 0.25] },
    chip: { fill: ['#FFFFFF', 0.94], what: '#0F172A', why: '#5B6478' },
    tints: { changes: '#0891B2', planned: '#D97706', improvements: '#7C3AED', dead: '#E11D48' },
    dig: '#2563EB',
    code: ['#A3AEC2', '#0EA5E9', '#8B5CF6', '#A3AEC2'],
  },
};

// Isometric projection: world x runs to the lower right, y to the lower left, z up.
const COS = Math.cos(Math.PI / 6);
const SIN = 0.5;
const ORIGIN = { x: 455, y: 330 };
const project = (x, y, z = 0) => [ORIGIN.x + (x - y) * COS, ORIGIN.y + (x + y) * SIN - z];
const fmt = (n) => Number(n.toFixed(1));
const pts = (points) => points.map(([x, y]) => `${fmt(x)},${fmt(y)}`).join(' ');

// The scene, in world units.
const FLOOR = { w: 270, d: 190, thickness: 16 };
const FLOOR_BOX = { x: 0, y: 0, w: FLOOR.w, d: FLOOR.d };
const TILE = { size: 56, height: 8, step: 84, marginX: 23, marginY: 25 };
const TILES = {
  web: { name: 'Web', col: 0, row: 0 },
  api: { name: 'API', col: 1, row: 0 },
  legacy: { name: 'Legacy', col: 2, row: 0 },
  auth: { name: 'Auth', col: 0, row: 1 },
  domain: { name: 'Domain', col: 1, row: 1 },
  billing: { name: 'Billing', col: 2, row: 1 },
};
const OPENED_TILE = 'billing';
const CALLS = [['web', 'api'], ['web', 'auth'], ['api', 'domain'], ['auth', 'domain'], ['domain', 'billing']];
// Bottom to top.
const GLASS = [
  { id: 'dead', name: 'Dead code', hint: 'what nothing calls', z: 72, tile: 'legacy', what: 'Legacy export', why: 'never called', dashed: true },
  { id: 'improvements', name: 'Improvements', hint: 'design worth improving', z: 144, tile: 'api', what: 'Split API', why: 'two jobs in one' },
  { id: 'planned', name: 'Draft', hint: 'a change before it is built', z: 216, tile: 'auth', what: 'Add sign-in codes', why: 'you asked' },
  { id: 'changes', name: 'Changes', hint: 'what a branch changed', z: 288, tile: 'domain', what: 'Cache reads', why: 'this PR' },
];
const CHIP_COLUMN = 24;
// The glass stairs down from the floor, placed by the screen point their top face is centred on.
const STRATA = [
  { id: 'layer', name: 'Dive into a layer', hint: 'its sub-layers open in place', z: -70, size: 150, center: [770, 566] },
  { id: 'flows', name: 'Flows', hint: 'the journeys through it', z: -140, size: 122, center: [916, 630] },
  { id: 'code', name: 'Code', hint: 'down to the lines', z: -210, size: 100, center: [1040, 686] },
].map((stratum) => {
  const [cx, cy] = stratum.center;
  const xMinusY = (cx - ORIGIN.x) / COS;
  const xPlusY = (cy - ORIGIN.y + stratum.z) / SIN - stratum.size;
  return { ...stratum, x: (xPlusY + xMinusY) / 2, y: (xPlusY - xMinusY) / 2 };
});
const STRATUM_THICKNESS = 10;

function tileBox(id) {
  const { col, row } = TILES[id];
  const x = TILE.marginX + col * TILE.step;
  const y = TILE.marginY + row * TILE.step;
  return { x, y, w: TILE.size, d: TILE.size };
}

// The three visible faces of a box whose top is at z and whose sides run down `height`.
function boxFaces({ x, y, w, d }, z, height) {
  const top = [project(x, y, z), project(x + w, y, z), project(x + w, y + d, z), project(x, y + d, z)];
  const left = [project(x, y + d, z), project(x + w, y + d, z), project(x + w, y + d, z - height), project(x, y + d, z - height)];
  const right = [project(x + w, y, z), project(x + w, y + d, z), project(x + w, y + d, z - height), project(x + w, y, z - height)];
  return { top, left, right };
}

const backRim = ({ x, y, w, d }, z) => [project(x, y + d, z), project(x, y, z), project(x + w, y, z)];
const frontRim = ({ x, y, w, d }, z) => [project(x, y + d, z), project(x + w, y + d, z), project(x + w, y, z)];

class Svg {
  constructor(theme) {
    this.theme = theme;
    this.defs = [];
    this.body = [];
    this.ids = 0;
  }
  id(prefix) {
    return `hm-${prefix}-${++this.ids}`;
  }
  def(markup) {
    this.defs.push(markup);
  }
  add(markup) {
    this.body.push(markup);
  }
  // A gradient running between two screen points (userSpaceOnUse), so faces of any shape shade the same way.
  gradient(from, to, stops) {
    const id = this.id('g');
    const stopMarkup = stops.map(([offset, color, opacity = 1]) => `<stop offset="${offset}" stop-color="${color}" stop-opacity="${opacity}"/>`).join('');
    this.def(`<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${fmt(from[0])}" y1="${fmt(from[1])}" x2="${fmt(to[0])}" y2="${fmt(to[1])}">${stopMarkup}</linearGradient>`);
    return `url(#${id})`;
  }
  text(x, y, content, { size = 15, weight = 400, fill, anchor = 'start', spacing } = {}) {
    const letterSpacing = spacing ? ` letter-spacing="${spacing}"` : '';
    this.add(`<text x="${fmt(x)}" y="${fmt(y)}" font-family="${FONT}" font-size="${size}" font-weight="${weight}" fill="${fill ?? this.theme.text}" text-anchor="${anchor}"${letterSpacing}>${content}</text>`);
  }
  toString() {
    return [
      `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 ${WIDTH} ${HEIGHT}" role="img" aria-labelledby="hm-title hm-desc">`,
      `<title id="hm-title">How the map works</title>`,
      `<desc id="hm-desc">The base map is a floor of architecture layers with arrows for the calls between them. Four glass layers float above it: Changes, Draft, Improvements and Dead code, each marking the layer it is about with what and why. Below the floor, one layer opens into its sub-layers, then into the flows through it, then into the code, like glass stairs a mole digs down.</desc>`,
      `<defs>${this.defs.join('')}<clipPath id="hm-card"><rect width="${WIDTH}" height="${HEIGHT}" rx="24"/></clipPath></defs>`,
      `<g clip-path="url(#hm-card)">`,
      ...this.body,
      `</g>`,
      `</svg>`,
    ].join('\n');
  }
}

function drawBackground(svg) {
  const { theme } = svg;
  const fill = svg.gradient([0, 0], [0, HEIGHT], [[0, theme.background[0]], [1, theme.background[1]]]);
  const glow = svg.id('glow');
  svg.def(`<radialGradient id="${glow}" cx="0.48" cy="0.42" r="0.55"><stop offset="0" stop-color="${theme.backgroundGlow}" stop-opacity="0.22"/><stop offset="1" stop-color="${theme.backgroundGlow}" stop-opacity="0"/></radialGradient>`);
  svg.add(`<rect width="${WIDTH}" height="${HEIGHT}" rx="24" fill="${fill}"/>`);
  svg.add(`<rect width="${WIDTH}" height="${HEIGHT}" rx="24" fill="url(#${glow})"/>`);
  svg.add(`<rect x=".5" y=".5" width="${WIDTH - 1}" height="${HEIGHT - 1}" rx="23.5" fill="none" stroke="${theme.frame[0]}" stroke-opacity="${theme.frame[1]}"/>`);
}

function softShadow(svg, box, z, { blur, opacity, drop }) {
  const filter = svg.id('blur');
  svg.def(`<filter id="${filter}" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="${blur}"/></filter>`);
  const { x, y, w, d } = box;
  const corners = [project(x, y, z), project(x + w, y, z), project(x + w, y + d, z), project(x, y + d, z)].map(([sx, sy]) => [sx, sy + drop]);
  svg.add(`<polygon points="${pts(corners)}" fill="${svg.theme.shadow[0]}" fill-opacity="${fmt(svg.theme.shadow[1] * opacity)}" filter="url(#${filter})"/>`);
}

function drawFloor(svg) {
  const { theme } = svg;
  const box = FLOOR_BOX;
  softShadow(svg, box, -FLOOR.thickness, { blur: 30, opacity: 1, drop: 30 });
  const faces = boxFaces(box, 0, FLOOR.thickness);
  const top = svg.gradient(project(0, 0), project(FLOOR.w, FLOOR.d), [[0, theme.floor.top[0]], [1, theme.floor.top[1]]]);
  svg.add(`<polygon points="${pts(faces.left)}" fill="${theme.floor.left}"/>`);
  svg.add(`<polygon points="${pts(faces.right)}" fill="${theme.floor.right}"/>`);
  svg.add(`<polygon points="${pts(faces.top)}" fill="${top}"/>`);
  const dots = [];
  for (let i = 1; i < FLOOR.w / 20; i++) {
    for (let j = 1; j < FLOOR.d / 20; j++) {
      const [sx, sy] = project(i * 20, j * 20);
      dots.push(`<circle cx="${fmt(sx)}" cy="${fmt(sy)}" r="1"/>`);
    }
  }
  svg.add(`<g fill="${theme.floor.dot[0]}" fill-opacity="${theme.floor.dot[1]}">${dots.join('')}</g>`);
  svg.add(`<polyline points="${pts(frontRim(box, 0))}" fill="none" stroke="${theme.floor.edge[0]}" stroke-opacity="${theme.floor.edge[1]}"/>`);
  svg.add(`<polyline points="${pts(backRim(box, 0))}" fill="none" stroke="${theme.floor.rim[0]}" stroke-opacity="${theme.floor.rim[1]}"/>`);
}

function drawTile(svg, id, { glow } = {}) {
  const { theme } = svg;
  const box = tileBox(id);
  const faces = boxFaces(box, TILE.height, TILE.height);
  const top = svg.gradient(project(box.x, box.y, TILE.height), project(box.x + box.w, box.y + box.d, TILE.height), [[0, theme.tile.top[0]], [1, theme.tile.top[1]]]);
  svg.add(`<polygon points="${pts(faces.left)}" fill="${theme.tile.left}"/>`);
  svg.add(`<polygon points="${pts(faces.right)}" fill="${theme.tile.right}"/>`);
  svg.add(`<polygon points="${pts(faces.top)}" fill="${top}" stroke="${glow ?? theme.tile.edge[0]}" stroke-opacity="${glow ? 0.9 : theme.tile.edge[1]}" stroke-width="${glow ? 1.4 : 1}" stroke-linejoin="round"/>`);
  svg.add(`<polyline points="${pts(backRim(box, TILE.height))}" fill="none" stroke="${theme.tile.rim[0]}" stroke-opacity="${theme.tile.rim[1]}" stroke-linejoin="round"/>`);
}

// Tile names are drawn after the glass, with a soft halo, so they stay crisp under every sheet.
function drawTileLabel(svg, id) {
  const { theme } = svg;
  const box = tileBox(id);
  const [cx, cy] = project(box.x + box.w / 2, box.y + box.d / 2, TILE.height);
  svg.add(`<text x="${fmt(cx)}" y="${fmt(cy + 5)}" font-family="${FONT}" font-size="16" font-weight="600" fill="${theme.tile.label}" text-anchor="middle" stroke="${theme.tile.halo[0]}" stroke-opacity="${theme.tile.halo[1]}" stroke-width="3" stroke-linejoin="round" paint-order="stroke">${TILES[id].name}</text>`);
}

function drawCall(svg, fromId, toId, marker) {
  const a = tileBox(fromId);
  const b = tileBox(toId);
  const alongX = b.x > a.x;
  const gap = 5;
  const from = alongX ? [a.x + a.w + gap, a.y + a.d / 2] : [a.x + a.w / 2, a.y + a.d + gap];
  const to = alongX ? [b.x - gap, b.y + b.d / 2] : [b.x + b.w / 2, b.y - gap];
  const [x1, y1] = project(from[0], from[1], 2);
  const [x2, y2] = project(to[0], to[1], 2);
  svg.add(`<line x1="${fmt(x1)}" y1="${fmt(y1)}" x2="${fmt(x2)}" y2="${fmt(y2)}" stroke="${svg.theme.call}" stroke-width="1.6" stroke-linecap="round" marker-end="url(#${marker})"/>`);
}

function arrowMarker(svg, color) {
  const id = svg.id('arrow');
  svg.def(`<marker id="${id}" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M1 1.2L9 5L1 8.8Z" fill="${color}"/></marker>`);
  return id;
}

function drawGlassSheet(svg, layer) {
  const { theme } = svg;
  const tint = theme.tints[layer.id];
  const box = FLOOR_BOX;
  const thickness = 3;
  const faces = boxFaces(box, layer.z, thickness);
  const back = project(0, 0, layer.z);
  const front = project(FLOOR.w, FLOOR.d, layer.z);
  const topFill = svg.gradient(back, front, [[0, tint, theme.glass.topOpacity[0]], [1, tint, theme.glass.topOpacity[1]]]);
  const sheen = svg.gradient(project(0, FLOOR.d, layer.z), project(FLOOR.w, 0, layer.z), [[0, '#FFFFFF', 0], [0.45, '#FFFFFF', theme.glass.sheen], [0.6, '#FFFFFF', 0], [1, '#FFFFFF', theme.glass.sheen * 0.4]]);
  svg.add(`<polygon points="${pts(faces.left)}" fill="${tint}" fill-opacity="${theme.glass.sideOpacity[0]}"/>`);
  svg.add(`<polygon points="${pts(faces.right)}" fill="${tint}" fill-opacity="${theme.glass.sideOpacity[1]}"/>`);
  svg.add(`<polygon points="${pts(faces.top)}" fill="${topFill}"/>`);
  svg.add(`<polygon points="${pts(faces.top)}" fill="${sheen}"/>`);

  // Every sheet carries the map's footprint, etched faintly, so its mark sits in an unmistakable slot.
  const ghosts = Object.keys(TILES)
    .filter((id) => id !== layer.tile)
    .map((id) => `<polygon points="${pts(boxFaces(tileBox(id), layer.z, 0).top)}"/>`);
  svg.add(`<g fill="none" stroke="${tint}" stroke-opacity="${theme.glass.ghost}" stroke-linejoin="round">${ghosts.join('')}</g>`);

  const markTop = boxFaces(tileBox(layer.tile), layer.z, 0).top;
  const dash = layer.dashed ? ' stroke-dasharray="5 4"' : '';
  svg.add(`<polygon points="${pts(markTop)}" fill="${tint}" fill-opacity="${layer.dashed ? 0.16 : 0.34}" stroke="${tint}" stroke-width="1.5" stroke-linejoin="round"${dash}/>`);

  svg.add(`<polyline points="${pts(frontRim(box, layer.z))}" fill="none" stroke="${tint}" stroke-opacity="${theme.glass.frontRim}" stroke-linejoin="round"/>`);
  svg.add(`<polyline points="${pts(backRim(box, layer.z))}" fill="none" stroke="${theme.glass.backRim[0]}" stroke-opacity="${theme.glass.backRim[1]}" stroke-linejoin="round"/>`);
}

function measure(text, size, weight) {
  // Between Segoe UI (~0.45em) and SF / Helvetica (~0.5em) per character; chips only need a snug, not exact, fit.
  return text.length * size * (weight >= 600 ? 0.5 : 0.47);
}

// Each sheet's what/why chip hangs off its right corner, mirroring the name on its left corner.
function layoutChips() {
  return GLASS.map((layer) => {
    const corner = project(FLOOR.w, 0, layer.z);
    return { layer, corner, x: corner[0] + CHIP_COLUMN, y: corner[1] };
  });
}

function drawChip(svg, { layer, corner, x, y: centerY }) {
  const { theme } = svg;
  const tint = theme.tints[layer.id];
  const pad = 12;
  const dotSpace = 14;
  const gap = 8;
  const width = pad + dotSpace + measure(layer.what, 15, 600) + gap + measure(layer.why, 14, 400) + pad;
  const height = 28;
  const y = centerY - height / 2;
  svg.add(`<line x1="${fmt(corner[0] + 8)}" y1="${fmt(centerY)}" x2="${fmt(x)}" y2="${fmt(centerY)}" stroke="${tint}" stroke-opacity="0.55"/>`);
  svg.add(`<rect x="${fmt(x)}" y="${fmt(y)}" width="${fmt(width)}" height="${height}" rx="${height / 2}" fill="${theme.chip.fill[0]}" fill-opacity="${theme.chip.fill[1]}" stroke="${tint}" stroke-opacity="0.55"/>`);
  svg.add(`<circle cx="${fmt(x + pad + 3.5)}" cy="${fmt(centerY)}" r="3.5" fill="${tint}"/>`);
  svg.add(`<text x="${fmt(x + pad + dotSpace)}" y="${fmt(centerY + 5)}" font-family="${FONT}" font-size="15"><tspan font-weight="600" fill="${theme.chip.what}">${layer.what}</tspan><tspan dx="${gap}" font-size="14" fill="${theme.chip.why}">${layer.why}</tspan></text>`);
}

function drawSideLabel(svg, { anchor, name, hint, color }) {
  const [ax, ay] = anchor;
  const x = ax - 44;
  svg.add(`<line x1="${fmt(ax - 8)}" y1="${fmt(ay)}" x2="${fmt(x + 8)}" y2="${fmt(ay)}" stroke="${color}" stroke-opacity="0.55"/>`);
  svg.text(x, ay - 4, name, { size: 20, weight: 600, fill: color, anchor: 'end' });
  svg.text(x, ay + 17, hint, { size: 15, fill: svg.theme.muted, anchor: 'end' });
}

function stratumBox(stratum) {
  return { x: stratum.x, y: stratum.y, w: stratum.size, d: stratum.size };
}

function drawStratum(svg, stratum) {
  const { theme } = svg;
  const box = stratumBox(stratum);
  softShadow(svg, box, stratum.z - STRATUM_THICKNESS, { blur: 16, opacity: 0.7, drop: 22 });
  const faces = boxFaces(box, stratum.z, STRATUM_THICKNESS);
  const back = project(box.x, box.y, stratum.z);
  const front = project(box.x + box.w, box.y + box.d, stratum.z);
  const top = svg.gradient(back, front, [[0, theme.stratum.top[0], theme.stratum.top[1]], [1, theme.stratum.top[0], theme.stratum.top[2]]]);
  const side = svg.gradient(faces.left[0], faces.left[3], [[0, theme.stratum.side[0], theme.stratum.side[1]], [1, theme.stratum.side[0], theme.stratum.side[2]]]);
  svg.add(`<polygon points="${pts(faces.left)}" fill="${side}"/>`);
  svg.add(`<polygon points="${pts(faces.right)}" fill="${side}" fill-opacity="0.7"/>`);
  svg.add(`<polygon points="${pts(faces.top)}" fill="${top}"/>`);
  svg.add(`<polyline points="${pts(frontRim(box, stratum.z))}" fill="none" stroke="${theme.stratum.edge[0]}" stroke-opacity="${theme.stratum.edge[1]}" stroke-linejoin="round"/>`);
  svg.add(`<polyline points="${pts(backRim(box, stratum.z))}" fill="none" stroke="${theme.stratum.rim[0]}" stroke-opacity="${theme.stratum.rim[1]}" stroke-linejoin="round"/>`);
}

// A cone of light from an opened area down to the stratum it opens into, so parent and child read as one.
function drawOpening(svg, fromBox, fromZ, toBox, toZ) {
  const color = svg.theme.dig;
  const corner = (box, z, cx, cy) => project(box.x + cx * box.w, box.y + cy * box.d, z);
  const pairs = [[0, 1], [1, 1], [1, 0]].map(([cx, cy]) => [corner(fromBox, fromZ, cx, cy), corner(toBox, toZ, cx, cy)]);
  const hull = [pairs[0][0], pairs[2][0], pairs[2][1], pairs[1][1], pairs[0][1]];
  const fill = svg.gradient(pairs[1][0], pairs[1][1], [[0, color, 0.16], [1, color, 0.02]]);
  svg.add(`<polygon points="${pts(hull)}" fill="${fill}"/>`);
  const lines = pairs.map(([[x1, y1], [x2, y2]]) => `<line x1="${fmt(x1)}" y1="${fmt(y1)}" x2="${fmt(x2)}" y2="${fmt(y2)}"/>`);
  svg.add(`<g stroke="${color}" stroke-opacity="0.32" stroke-width="1" stroke-dasharray="2 4">${lines.join('')}</g>`);
}

function subTiles(stratum) {
  const inner = stratum.size;
  const size = 40;
  const gap = 22;
  const margin = (inner - 2 * size - gap) / 2;
  const at = (col, row) => ({ x: stratum.x + margin + col * (size + gap), y: stratum.y + margin + row * (size + gap), w: size, d: size });
  return { orders: at(0, 0), pricing: at(1, 0), refunds: at(1, 1), ledger: at(0, 1) };
}

function drawSubLayers(svg, stratum, marker) {
  const { theme } = svg;
  const tiles = subTiles(stratum);
  const height = 5;
  for (const [name, box] of Object.entries(tiles)) {
    const faces = boxFaces(box, stratum.z + height, height);
    const opened = name === 'pricing';
    svg.add(`<polygon points="${pts(faces.left)}" fill="${theme.tile.left}"/>`);
    svg.add(`<polygon points="${pts(faces.right)}" fill="${theme.tile.right}"/>`);
    const top = svg.gradient(faces.top[0], faces.top[2], [[0, theme.tile.top[0]], [1, theme.tile.top[1]]]);
    svg.add(`<polygon points="${pts(faces.top)}" fill="${top}" stroke="${opened ? theme.dig : theme.tile.edge[0]}" stroke-opacity="${opened ? 0.9 : theme.tile.edge[1]}" stroke-width="${opened ? 1.3 : 1}" stroke-linejoin="round"/>`);
    svg.add(`<polyline points="${pts(backRim(box, stratum.z + height))}" fill="none" stroke="${theme.tile.rim[0]}" stroke-opacity="${theme.tile.rim[1]}" stroke-linejoin="round"/>`);
  }
  const link = (a, b) => {
    const alongX = b.x > a.x;
    const from = alongX ? [a.x + a.w + 4, a.y + a.d / 2] : [a.x + a.w / 2, a.y + a.d + 4];
    const to = alongX ? [b.x - 4, b.y + b.d / 2] : [b.x + b.w / 2, b.y - 4];
    const [x1, y1] = project(from[0], from[1], stratum.z + 1);
    const [x2, y2] = project(to[0], to[1], stratum.z + 1);
    svg.add(`<line x1="${fmt(x1)}" y1="${fmt(y1)}" x2="${fmt(x2)}" y2="${fmt(y2)}" stroke="${theme.call}" stroke-width="1.4" stroke-linecap="round" marker-end="url(#${marker})"/>`);
  };
  link(tiles.orders, tiles.pricing);
  link(tiles.pricing, tiles.refunds);
  link(tiles.ledger, tiles.refunds);
  link(tiles.orders, tiles.ledger);
}

function flowPoints(stratum) {
  const s = stratum.size;
  return [[0.2, 0.22], [0.5, 0.3], [0.62, 0.62], [0.82, 0.8]].map(([u, v]) => [stratum.x + u * s, stratum.y + v * s]);
}

function drawFlows(svg, stratum) {
  const { theme } = svg;
  const z = stratum.z + 1;
  const faint = [[[0.18, 0.7], [0.4, 0.78], [0.58, 0.9]], [[0.72, 0.16], [0.86, 0.42]]];
  for (const line of faint) {
    const points = line.map(([u, v]) => project(stratum.x + u * stratum.size, stratum.y + v * stratum.size, z));
    svg.add(`<polyline points="${pts(points)}" fill="none" stroke="${theme.call}" stroke-opacity="0.45" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/>`);
    for (const [x, y] of points) svg.add(`<circle cx="${fmt(x)}" cy="${fmt(y)}" r="3" fill="${theme.call}" fill-opacity="0.6"/>`);
  }
  const points = flowPoints(stratum).map(([x, y]) => project(x, y, z));
  svg.add(`<polyline points="${pts(points)}" fill="none" stroke="${theme.dig}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`);
  points.forEach(([x, y], i) => {
    const last = i === points.length - 1;
    svg.add(`<circle cx="${fmt(x)}" cy="${fmt(y)}" r="${last ? 5.5 : 4.5}" fill="${last ? theme.dig : theme.background[1]}" stroke="${theme.dig}" stroke-width="1.6"/>`);
  });
}

function drawCode(svg, stratum) {
  const { theme } = svg;
  const z = stratum.z + 0.5;
  const lines = [[0, 0.56, 0], [1, 0.4, 1], [1, 0.5, 2], [2, 0.28, 0], [1, 0.34, 3], [0, 0.18, 0], [0, 0.3, 1]];
  const s = stratum.size;
  const strokes = lines.map(([indent, length, color], i) => {
    const y = stratum.y + 0.16 * s + i * 0.095 * s;
    const x1 = stratum.x + 0.14 * s + indent * 0.08 * s;
    const x2 = x1 + length * s;
    const [ax, ay] = project(x1, y, z);
    const [bx, by] = project(x2, y, z);
    return `<line x1="${fmt(ax)}" y1="${fmt(ay)}" x2="${fmt(bx)}" y2="${fmt(by)}" stroke="${theme.code[color]}" stroke-opacity="${color === 0 || color === 3 ? 0.75 : 0.9}"/>`;
  });
  svg.add(`<g stroke-width="3" stroke-linecap="round">${strokes.join('')}</g>`);
}

// The brand mole from assets/brand/molecode-mark.svg, diving head-first into a burrow.
function drawMole(svg, [cx, cy], scale) {
  const clip = svg.id('burrow');
  const hole = svg.gradient([0, -4.25], [0, 4.25], [[0, '#0C4656'], [0.55, '#05070C']]);
  const fur = svg.id('fur');
  svg.def(`<linearGradient id="${fur}" x1="0" y1="0" x2=".4" y2="1"><stop offset="0" stop-color="#A3ABD6"/><stop offset="1" stop-color="#5D6692"/></linearGradient>`);
  svg.def(`<clipPath id="${clip}"><rect x="-40" y="-40" width="80" height="40"/><ellipse cx="0" cy="0" rx="8.5" ry="4.25"/></clipPath>`);
  svg.add(`<g transform="translate(${fmt(cx)} ${fmt(cy)}) scale(${scale})">`);
  svg.add(`<ellipse cx="0" cy="0" rx="8.5" ry="4.25" fill="${hole}"/>`);
  svg.add(`<g clip-path="url(#${clip})"><g transform="translate(-9.83 -13.38) rotate(50)">`);
  svg.add(`<path d="M-16.5 .5C-16.5-7.5-9.5-10.5-1-10.5 6-10.5 10.5-7.5 13.2-3.8L18.6-.6C19.6 0 19.6 1.4 18.6 1.8L13 3.8C10 8 5 10-2 10-10.5 10-16.5 7.5-16.5.5Z" fill="url(#${fur})"/>`);
  svg.add(`<path d="M-14.6-3.2C-12.6-8-7.5-9.4-1-9.4 4.5-9.4 8.6-7.4 11.4-4.6" fill="none" stroke="#C3CAEB" stroke-opacity=".9" stroke-width="1.1" stroke-linecap="round"/>`);
  svg.add(`<path d="M16.2-1.8L18.6-.6C19.6 0 19.6 1.4 18.6 1.8L16.2 2.6C15.6 1.4 15.6-.6 16.2-1.8Z" fill="#F0ABFC"/>`);
  svg.add(`<circle cx="9.4" cy="-4.6" r=".95" fill="#0A0D16"/>`);
  svg.add(`</g></g></g>`);
}

function drawStratumLabel(svg, stratum) {
  const box = stratumBox(stratum);
  const [x, y] = project(box.x, box.y, stratum.z);
  svg.text(x + 14, y - 28, stratum.name, { size: 20, weight: 600 });
  svg.text(x + 14, y - 8, stratum.hint, { size: 15, fill: svg.theme.muted });
}

function draw(theme) {
  const svg = new Svg(theme);
  const callMarker = arrowMarker(svg, theme.call);
  drawBackground(svg);

  // Depth first: the stairs sit below and in front of the floor.
  const [layer, flows, code] = STRATA;
  const opened = tileBox(OPENED_TILE);
  drawStratum(svg, code);
  drawCode(svg, code);
  drawOpening(svg, { x: flows.x + flows.size * 0.62 - 6, y: flows.y + flows.size * 0.62 - 6, w: 12, d: 12 }, flows.z, stratumBox(code), code.z);
  drawStratum(svg, flows);
  drawFlows(svg, flows);
  drawOpening(svg, subTiles(layer).pricing, layer.z + 5, stratumBox(flows), flows.z);
  drawStratum(svg, layer);
  drawSubLayers(svg, layer, callMarker);

  drawFloor(svg);
  drawOpening(svg, opened, TILE.height, stratumBox(layer), layer.z);
  for (const [from, to] of CALLS) drawCall(svg, from, to, callMarker);
  for (const id of Object.keys(TILES)) drawTile(svg, id, { glow: id === OPENED_TILE ? theme.dig : undefined });

  for (const layer of GLASS) drawGlassSheet(svg, layer);
  for (const id of Object.keys(TILES)) drawTileLabel(svg, id);
  for (const chip of layoutChips()) drawChip(svg, chip);

  const codeBox = stratumBox(code);
  drawMole(svg, project(codeBox.x + codeBox.w * 0.8, codeBox.y + codeBox.d * 0.84, code.z), 1.2);

  drawSideLabel(svg, { anchor: project(0, FLOOR.d, 0), name: 'Big picture', hint: 'your layers and their calls', color: theme.text });
  for (const layer of GLASS) drawSideLabel(svg, { anchor: project(0, FLOOR.d, layer.z), name: layer.name, hint: layer.hint, color: theme.tints[layer.id] });
  const [gx, gy] = project(0, FLOOR.d, GLASS.at(-1).z);
  svg.text(gx - 44, gy - 52, 'GLASS LAYERS', { size: 13, weight: 600, fill: theme.muted, anchor: 'end', spacing: 1.6 });
  for (const stratum of STRATA) drawStratumLabel(svg, stratum);
  return svg.toString();
}

async function renderPng(browser, svgMarkup, file) {
  const page = await browser.newPage({ viewport: { width: README_WIDTH, height: Math.ceil((README_WIDTH * HEIGHT) / WIDTH) }, deviceScaleFactor: 2 });
  const src = `data:image/svg+xml;base64,${Buffer.from(svgMarkup).toString('base64')}`;
  await page.setContent(`<html><body style="margin:0;background:transparent"><img id="art" src="${src}" width="${README_WIDTH}"></body></html>`);
  await page.locator('#art').evaluate((img) => img.decode());
  await page.locator('#art').screenshot({ path: file, omitBackground: true });
  await page.close();
}

fs.mkdirSync(mediaDir, { recursive: true });
const browser = await chromium.launch();
for (const theme of Object.values(THEMES)) {
  const markup = draw(theme);
  fs.writeFileSync(path.join(mediaDir, `${theme.file}.svg`), `${markup}\n`);
  if (theme.png) await renderPng(browser, markup, path.join(mediaDir, `${theme.file}.png`));
}
await browser.close();
console.log('Drew docs/media/how-the-map-works{,-light}.svg and how-the-map-works.png');

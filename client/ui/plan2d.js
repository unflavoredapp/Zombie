// A match's map as a plan: flat, from straight above, drawn from the world itself - its floors in their own colours, its walls and houses standing
// out of them with a hard shadow, what one can crouch behind, the cars, the air ducts - so that it is never out of step with what is out there.
// The deploy screen, the map in the corner and the whole map ([M]) all show it (deploy.js, matchmap.js). Made once a world.
import { COL } from '../../shared/collision.js';
import { WATER_LEVEL } from '../../shared/constants.js';

const EDGE = 14; // m drawn past the walls
const N = 1792; // px a side
// what a floor is painted in
const FLOOR = {
  town_earth: '#6e604a', town_road: '#8d8069', town_track: '#84775f', planks: '#7c6040', concrete: '#6d7276', step: '#99907f',
  snow: '#c9d3da', snow_track: '#9fadb8', ice: '#8fc3d6',
  hall_tile: '#b5a988', hall_grey: '#80878d', hall_lino: '#747c80', hall_green: '#5d8549', hall_lawn: '#5d8549', hall_parquet: '#94663a', hall_block: '#8f969b', hall_teal: '#3f8f8c', hall_white: '#c0c2be', hall_dark: '#3a4046',
};
const OUT = ['#5b5444', '#46515a', '#8c9aa6'], SHADOW = 'rgba(0, 0, 0, 0.42)';
const WALL = '#eef2f4', HOUSE = '#2a3138', HOUSE_TOP = '#343d46', RIM = '#cfd8dd';
const COVER = { wood: '#c49a5c', metal: '#93a3ae', stone: '#c3bfb2', soft: '#b7a987', green: '#6f9d55' };
const CAR = { white: '#e6e3da', sand: '#c8ab74', blue: '#4f7fb0', red: '#cc4b3c', green: '#6a9166', grey: '#8d9396', black: '#33383c' };
const kindOf = (c) => {
  const t = typeof c.tag === 'string' ? c.tag : c.tag?.type || '';
  if (/crate|pallet|table|desk|shelf|cart|wood|plank|bench|hay|cabinet|panel|brown/.test(t)) return 'wood';
  if (/sofa|chair|sandbag|bed/.test(t)) return 'soft';
  if (/metal|barrel|locker|container|machine|dumpster|generator|transformer|tin|steel|bin/.test(t)) return 'metal';
  return 'stone';
};

// -> { cv: with names, bare: without, x, z, span, n }
export function planOf(world) {
  if (world.plan2d) return world.plan2d;
  const A = world.arena, span = Math.max(A.hx, A.hz) * 2 + EDGE * 2, k = N / span, L = A.level;
  const cv = document.createElement('canvas');
  cv.width = cv.height = N;
  const g = cv.getContext('2d');
  const X = (x) => (x + span / 2) * k, Z = (z) => (z + span / 2) * k;
  // a box from above: its corners, moved by (o, o) px
  const quad = (x, z, hx, hz, c, s, o = 0) => {
    const P = (i, j) => [X(x + i * hx * c + j * hz * s) + o, Z(z - i * hx * s + j * hz * c) + o];
    g.beginPath(), g.moveTo(...P(-1, -1)), g.lineTo(...P(1, -1)), g.lineTo(...P(1, 1)), g.lineTo(...P(-1, 1)), g.closePath();
  };
  const shape = (c, o = 0, grow = 0) => {
    if (c.type === 1) g.beginPath(), g.arc(X(c.x) + o, Z(c.z) + o, Math.max(2, (c.r + grow) * k), 0, 7);
    else quad(c.x, c.z, Math.max(0.1, c.hx + grow), Math.max(0.1, c.hz + grow), c.c, c.s, o);
  };
  const out = OUT[A.snow ? 2 : A.indoors ? 1 : 0]; // (what lies round it: the same colour on to wherever the map is looked at from)
  g.fillStyle = out;
  g.fillRect(0, 0, N, N);
  g.save();
  const inIt = () => A.outline ? (g.beginPath(), A.outline.forEach(([x, z], i) => (i ? g.lineTo(X(x), Z(z)) : g.moveTo(X(x), Z(z)))), g.closePath(), g.clip()) : (g.beginPath(), g.rect(X(-A.hx - 0.4), Z(-A.hz - 0.4), (A.hx + 0.4) * 2 * k, (A.hz + 0.4) * 2 * k), g.clip());
  g.save();
  inIt();
  // ---- the floors, from the lowest up
  const floors = world.parts.filter((p) => FLOOR[p.mat] && !p.rx && !p.rz && (p.shape === 'box' || p.shape === 'cyl') && p.sx * p.sz > 1.6 && p.y + p.sy / 2 > L - 0.06 && p.y + p.sy / 2 < L + 0.45);
  floors.sort((a, b) => a.y + a.sy / 2 - (b.y + b.sy / 2));
  for (const p of floors) {
    g.fillStyle = FLOOR[p.mat];
    if (p.shape === 'cyl') g.beginPath(), g.arc(X(p.x), Z(p.z), (p.sx / 2) * k, 0, 7);
    else quad(p.x, p.z, p.sx / 2, p.sz / 2, Math.cos(p.ry || 0), Math.sin(p.ry || 0));
    g.fill();
    if (p.sy > 0.15 && p.y + p.sy / 2 > L + 0.12) (g.strokeStyle = 'rgba(255, 255, 255, 0.5)'), (g.lineWidth = 2), g.stroke(); // (a stage)
  }
  g.restore();
  // ---- what stands on them
  const walls = [], houses = [], cover = [], seen = new Set();
  const ofCar = (c) => c.tag === 'metal' && (world.cars || []).some((q) => Math.hypot(q.x - c.x, q.z - c.z) < 2.6 && Math.abs(Math.sin(q.ry - c.yaw)) < 0.01);
  for (const cell of world.staticGrid.cells) for (const c of cell) {
    if (seen.has(c) || Math.abs(c.x) - c.hx > A.hx + 10 || Math.abs(c.z) - c.hz > A.hz + 10 || c.flags & (COL.NOBLOCK | COL.TREE) || c.tag === 'duct' || ofCar(c)) continue;
    seen.add(c);
    const y0 = c.y0 - L, y1 = c.y1 - L;
    if (y0 < 1.2 && y1 > 1.6) (c.type !== 1 && Math.min(c.hx, c.hz) > 0.95 ? houses : walls).push(c);
    else if (y0 < 0.7 && y1 > 0.55) cover.push(c);
  }
  // the ducts, under everything: the way through behind the walls
  const ducts = (A.ducts || []).map(([a, b, c, d]) => [X(a), Z(b), (c - a) * k, (d - b) * k]);
  if (A.ducts) {
    g.fillStyle = '#20272d';
    for (const [x, z, w, h] of A.blind || []) g.fillRect(X(x), Z(z), (w - x) * k, (h - z) * k);
    g.strokeStyle = '#59d4e8', g.lineWidth = 5, g.setLineDash([10, 7]);
    for (const r of ducts) g.strokeRect(...r);
    g.setLineDash([]);
    g.fillStyle = '#1c4a55';
    for (const r of ducts) g.fillRect(...r);
  }
  g.fillStyle = SHADOW;
  for (const c of cover) shape(c, 4), g.fill();
  for (const c of walls) shape(c, 6), g.fill();
  for (const c of houses) shape(c, 9), g.fill();
  for (const c of cover) {
    g.fillStyle = COVER[kindOf(c)];
    shape(c), g.fill();
    g.strokeStyle = 'rgba(20, 22, 24, 0.75)', g.lineWidth = 2, g.stroke();
  }
  // the cars: body, glass, bonnet to the front
  for (const q of world.cars || []) {
    g.save();
    g.translate(X(q.x), Z(q.z)), g.rotate(-q.ry), g.scale(k, k);
    g.fillStyle = SHADOW, g.beginPath(), g.roundRect(-0.8, -2.3, 2, 5, 0.5), g.fill();
    g.fillStyle = CAR[q.paint] || '#ccc', g.strokeStyle = '#15181a', g.lineWidth = 0.12;
    g.beginPath(), g.roundRect(-0.95, -2.5, 1.9, 5, 0.5), g.fill(), g.stroke();
    g.fillStyle = '#1d2830';
    g.beginPath(), g.roundRect(-0.75, -1, 1.5, 0.7, 0.15), g.fill();
    g.beginPath(), g.roundRect(-0.7, 1.2, 1.4, 0.45, 0.12), g.fill();
    g.restore();
  }
  // walls and houses: one body where they touch - the rims first, the tops over them
  g.fillStyle = RIM;
  for (const c of houses) shape(c, 0, 0.16), g.fill();
  for (const c of houses) (g.fillStyle = HOUSE), shape(c), g.fill();
  g.save();
  g.beginPath();
  for (const c of houses) {
    const P = (i, j) => [X(c.x + i * c.hx * c.c + j * c.hz * c.s), Z(c.z - i * c.hx * c.s + j * c.hz * c.c)];
    g.moveTo(...P(-1, -1)), g.lineTo(...P(1, -1)), g.lineTo(...P(1, 1)), g.lineTo(...P(-1, 1)), g.closePath();
  }
  g.clip();
  g.strokeStyle = HOUSE_TOP, g.lineWidth = 5;
  g.beginPath();
  for (let a = -N; a < N; a += 18) g.moveTo(a, 0), g.lineTo(a + N, N);
  g.stroke();
  g.restore();
  g.fillStyle = WALL;
  for (const c of walls) shape(c), g.fill();
  // the bomb's sites
  for (const s of A.bomb?.sites || []) {
    const x = X(s.x), z = Z(s.z), h = 2.7 * k;
    g.save();
    g.beginPath(), g.rect(x - h, z - h, h * 2, h * 2), g.clip();
    g.strokeStyle = 'rgba(255, 200, 40, 0.34)', g.lineWidth = 7;
    g.beginPath();
    for (let a = -h * 2; a < h * 2; a += 22) g.moveTo(x + a, z + h), g.lineTo(x + a + h * 2, z - h);
    g.stroke();
    g.restore();
    g.strokeStyle = '#ffc828', g.lineWidth = 5, g.strokeRect(x - h, z - h, h * 2, h * 2);
  }
  g.restore();
  // ---- and with its names
  const bare = document.createElement('canvas');
  bare.width = bare.height = N;
  bare.getContext('2d').drawImage(cv, 0, 0);
  g.textAlign = 'center', g.textBaseline = 'middle', g.lineJoin = 'round';
  for (const [x, z, text, turn] of A.labels || []) {
    g.save();
    g.translate(X(x), Z(z)), turn && g.rotate(-Math.PI / 2);
    g.font = "600 25px Oswald, 'Arial Narrow', Arial, sans-serif";
    g.letterSpacing = '2px';
    g.strokeStyle = 'rgba(8, 11, 14, 0.85)', g.lineWidth = 7;
    g.strokeText(text.toUpperCase(), 0, 0);
    g.fillStyle = text === 'Vent' ? '#7fe6f7' : '#ffffff';
    g.fillText(text.toUpperCase(), 0, 0);
    g.restore();
  }
  return (world.plan2d = { cv, bare, x: 0, z: 0, span, n: N, out });
}

// The whole of Pelican Rock from above (shared/pelican.js), for [M]: the sea, the land with its light and its roads, the houses, and what each place
// is called. Drawn once
export function islePlan(world) {
  if (world.isle2d) return world.isle2d;
  const span = 1060, n = 1590, k = n / span, cx = -16, cz = -20, half = span / 2;
  const small = document.createElement('canvas'), s = 795;
  small.width = small.height = s;
  const h = small.getContext('2d'), img = h.createImageData(s, s), d = img.data, at = world.heightAt, step = span / s;
  for (let j = 0, q = 0; j < s; j++) for (let i = 0; i < s; i++, q += 4) {
    const x = cx - half + (i + 0.5) * step, z = cz - half + (j + 0.5) * step;
    let c = [58, 98, 122];
    if (Math.abs(x) < 520 && Math.abs(z) < 270) {
      const a = at(x, z);
      if (a >= WATER_LEVEL) {
        const lit = Math.max(-1, Math.min(1, (a - at(x - 3, z - 3)) / 3)), up = Math.max(0, Math.min(1, a / 38));
        c = [104 + up * 42 + lit * 34, 116 + up * 30 + lit * 34, 78 + up * 34 + lit * 28];
        const r = world.roadDistAt(x, z);
        if (r < 2.6) c = world.roadKindAt(x, z) !== 2 ? [176, 158, 122] : [206, 200, 186];
        else if (a < WATER_LEVEL + 5) c = [142 + lit * 30, 132 + lit * 30, 112 + lit * 26];
      } else if (a > WATER_LEVEL - 5) c = [84, 132, 150];
    }
    d[q] = c[0], d[q + 1] = c[1], d[q + 2] = c[2], d[q + 3] = 255;
  }
  h.putImageData(img, 0, 0);
  const cv = document.createElement('canvas');
  cv.width = cv.height = n;
  const g = cv.getContext('2d'), X = (x) => (x - cx + half) * k, Z = (z) => (z - cz + half) * k;
  g.imageSmoothingEnabled = true;
  g.drawImage(small, 0, 0, n, n);
  const quad = (T, o, grow = 0) => {
    const P = (i, j) => [X(T.x + i * (T.hx + grow) * T.c + j * (T.hz + grow) * T.s) + o, Z(T.z - i * (T.hx + grow) * T.s + j * (T.hz + grow) * T.c) + o];
    g.beginPath(), g.moveTo(...P(-1, -1)), g.lineTo(...P(1, -1)), g.lineTo(...P(1, 1)), g.lineTo(...P(-1, 1)), g.closePath(), g.fill();
  };
  const roofs = world.roofs.map((r) => ({ ...r }));
  g.fillStyle = 'rgba(0, 0, 0, 0.35)';
  for (const r of roofs) quad(r, 3);
  g.fillStyle = '#f3efe4';
  for (const r of roofs) quad(r, 0, 0.6);
  g.fillStyle = '#4b5660';
  for (const r of roofs) quad(r, 0);
  // the tunnels under it all, dashed
  g.strokeStyle = 'rgba(20, 30, 38, 0.7)', g.lineWidth = 2.6, g.setLineDash([7, 5]);
  for (const w of [world.mine.main, ...world.mine.galleries]) g.beginPath(), w.x.forEach((x, i) => (i ? g.lineTo(X(x), Z(w.z[i])) : g.moveTo(X(x), Z(w.z[i])))), g.stroke();
  g.setLineDash([]);
  g.font = '600 21px Oswald, "Arial Narrow", Arial, sans-serif', g.textAlign = 'center', g.textBaseline = 'middle', g.lineJoin = 'round';
  for (const z of world.zones) {
    const up = { 'The Dock': 60, 'Recreation Yard': 40, Lighthouse: 34, "Warden's House": -24, 'Cell House': -36 }[z.name] ?? 28, y = Z(z.z) + up;
    g.lineWidth = 5, g.strokeStyle = 'rgba(8, 12, 16, 0.85)', g.fillStyle = '#ffffff';
    g.strokeText(z.name, X(z.x), y), g.fillText(z.name, X(z.x), y);
  }
  return (world.isle2d = { cv, bare: cv, x: cx, z: cz, span, n, out: 'rgb(58, 98, 122)' });
}

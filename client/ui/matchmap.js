// The minimap of a match (the yard, the airport, Conquest's front): not the paper field map but a plan of the floor you are on - its walls, its
// cover and its doors, drawn from the colliders themselves, so a tunnel shows as a tunnel and the hall over it does not show
// through. Turned with you, facing up. On it: the flags as diamonds in the colour of who has them, your side as white dots, the wounded, the cars and helicopters; what is out of range and matters waits on the edge.
// Minimap (minimap.js) hands its canvases over to this in a match and draws nothing else on them.
import { planOf, islePlan } from './plan2d.js';
import { COL } from '../../shared/collision.js';
import { WATER_LEVEL } from '../../shared/constants.js';
import { HOT } from '../../shared/hotzone.js';
import { TEAMS } from '../../shared/deathmatch.js';

const SPAN = 260; // m: a side of the plan baked round you
const PPM = 4; // its px a metre
const KEEP = 0.24; // of the span: go further than this from its middle, or to another floor, and it is drawn again
const FLOOR = 2.4; // m up or down that is another floor
const WALK = 58, YARD = 34, RIDE = 125; // m from you to the edge: on foot, in the small yard, in something with an engine
const _near = [];

// how near the map in the corner looks ([+] and [-]): x what is shown of the ground
let near = 1;
export const zoomMap = (closer) => (near = Math.max(0.5, Math.min(1.6, near * (closer ? 0.8 : 1.25))));

export class MatchMap {
  // span: m, a side of the plan; ppm: its px a metre
  constructor(span = SPAN, ppm = PPM) {
    this.span = span;
    this.ppm = ppm;
    this.cv = document.createElement('canvas');
    this.cv.width = this.cv.height = this.span * this.ppm;
    this.g = this.cv.getContext('2d');
    this.at = null; // { world, x, z, y } the plan was drawn round
    this.range = 0;
  }

  // out on the hills of the big valley (shared/valley.js), not in its tunnels nor up in a tower?
  hilly(world, x, z, y) {
    return !!world.turbines && (Math.abs(y - world.heightAt(x, z)) < 2.6 || (world.ocean && !world.mine.under(x, y + 0.3, z) && (y > world.heightAt(x, z) + 14 || !(world.towers || []).some((T) => Math.hypot(T.x - x, T.z - z) < Math.hypot(T.hw, T.hd)))));
  }
  // the lie of the land under the plan: hills shaded from the north-west, the river, the roads
  land(world, x, z) {
    const n = Math.min(360, this.cv.width), h = this.span / 2, step = this.span / n;
    const cv = (this.landCv ||= document.createElement('canvas'));
    cv.width = cv.height = n;
    const g = cv.getContext('2d'), img = g.createImageData(n, n), d = img.data;
    for (let j = 0, k = 0; j < n; j++) for (let i = 0; i < n; i++, k += 4) {
      const wx = x - h + (i + 0.5) * step, wz = z - h + (j + 0.5) * step, a = world.heightAt(wx, wz);
      const lit = Math.max(-1, Math.min(1, (a - world.heightAt(wx - 5, wz - 5)) / 4)), up = Math.min(1, Math.max(0, (a - world.arena.level) / 60));
      let c = [30 + up * 34 + lit * 16, 40 + up * 26 + lit * 17, 36 + up * 24 + lit * 14];
      if (a < WATER_LEVEL) c = [24, 62, 88];
      else if (world.roadDistAt(wx, wz) < 2.4) c = world.roadKindAt(wx, wz) !== 2 ? [92, 82, 62] : [98, 104, 108];
      d[k] = c[0], d[k + 1] = c[1], d[k + 2] = c[2], d[k + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    this.g.drawImage(cv, 0, 0, this.cv.width, this.cv.width);
  }

  // the plan of the floor at height y, round (x, z)
  bake(world, x, z, y) {
    const g = this.g, n = this.cv.width, h = this.span / 2;
    this.at = { world, x, z, y };
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = '#10161b';
    g.fillRect(0, 0, n, n);
    // a faint survey grid, ten metres a square
    g.strokeStyle = 'rgba(160, 190, 210, 0.07)';
    g.lineWidth = 1;
    g.beginPath();
    for (let m = Math.ceil((x - h) / 10) * 10; m < x + h; m += 10) {
      const p = Math.round((m - x + h) * this.ppm) + 0.5;
      g.moveTo(p, 0);
      g.lineTo(p, n);
    }
    for (let m = Math.ceil((z - h) / 10) * 10; m < z + h; m += 10) {
      const p = Math.round((m - z + h) * this.ppm) + 0.5;
      g.moveTo(0, p);
      g.lineTo(n, p);
    }
    g.stroke();
    const hills = this.hilly(world, x, z, y);
    this.at.hills = hills;
    if (hills) this.land(world, x, z);
    const walls = [], cover = [], floors = [];
    const seen = new Set();
    for (const grid of world.colliderGrids) {
      for (const c of grid.query(x, z, h * 1.42, _near)) {
        if (seen.has(c) || c.flags & (COL.NOBLOCK | COL.TREE)) continue;
        seen.add(c);
        if (hills) y = world.heightAt(c.x, c.z) + 0.15; // (over open country a wall is measured from its own foot)
        if (c.y1 > y - 0.9 && c.y1 < y + 0.35 && c.hx * c.hz > 6) floors.push(c); // what is stood on
        else if (c.y0 < y + 1.5 && c.y1 > y + 1.55) walls.push(c);
        else if (c.y0 < y + 0.8 && c.y1 > y + 0.5) cover.push(c);
      }
    }
    const draw = (list, fill, line, least) => {
      g.fillStyle = fill;
      g.strokeStyle = line;
      g.lineWidth = 1.4;
      for (const c of list) {
        const px = (c.x - x + h) * this.ppm, pz = (c.z - z + h) * this.ppm;
        g.beginPath();
        if (c.hx === undefined) g.arc(px, pz, Math.max(least, c.r * this.ppm), 0, Math.PI * 2);
        else {
          const a = Math.max(least, c.hx * this.ppm), b = Math.max(least, c.hz * this.ppm);
          // (the collider's own axes: x along (c, -s), z along (s, c))
          const P = (i, k) => [px + i * a * c.c + k * b * c.s, pz - i * a * c.s + k * b * c.c];
          g.moveTo(...P(-1, -1));
          g.lineTo(...P(1, -1));
          g.lineTo(...P(1, 1));
          g.lineTo(...P(-1, 1));
          g.closePath();
        }
        g.fill();
        if (line) g.stroke();
      }
    };
    draw(floors, '#1d272e', null, 0);
    draw(cover, '#3d4a52', 'rgba(150, 172, 186, 0.35)', 1.2);
    draw(walls, '#a9bac4', '#d3dee5', 1.3);
  }

  // Lockdown (game/lockdown.js map): the gas and where it will stop, the squad, the contract, the stations and the crates
  isle(g, s, on, ppm, u, half, clampEdge, whole) {
    const c = on(s.ring.x, s.ring.z), R = s.ring.r * ppm, n = half * 2;
    g.fillStyle = 'rgba(168, 182, 32, 0.34)';
    g.beginPath(), g.rect(0, 0, n, n), g.arc(c[0], c[1], Math.max(0, R), 0, Math.PI * 2, true), g.fill('evenodd');
    g.strokeStyle = '#dbe858', g.lineWidth = 2 * u;
    g.beginPath(), g.arc(c[0], c[1], Math.max(0, R), 0, 7), g.stroke();
    const t = on(s.to.x, s.to.z);
    g.strokeStyle = '#ffffff', g.lineWidth = 1.8 * u;
    g.beginPath(), g.arc(t[0], t[1], Math.max(1, s.to.r * ppm), 0, 7), g.stroke();
    const dot = (o, color, r = 3.4, edge = false) => {
      const p = on(o.x, o.z);
      if (edge) clampEdge(p);
      else if (Math.max(Math.abs(p[0] - half), Math.abs(p[1] - half)) > half - 4 * u) return;
      g.fillStyle = color, g.strokeStyle = 'rgba(0, 0, 0, 0.85)', g.lineWidth = 1.5 * u;
      g.beginPath(), g.arc(p[0], p[1], r * u, 0, 7), g.stroke(), g.fill();
    };
    const box = (o, color, letter, edge = false) => {
      const p = on(o.x, o.z), h = (whole ? 7.5 : 6.5) * u;
      if (edge) clampEdge(p);
      else if (Math.max(Math.abs(p[0] - half), Math.abs(p[1] - half)) > half - h) return;
      g.fillStyle = 'rgba(10, 13, 16, 0.86)', g.strokeStyle = color, g.lineWidth = 1.5 * u;
      g.beginPath(), g.rect(p[0] - h, p[1] - h, h * 2, h * 2), g.fill(), g.stroke();
      g.fillStyle = color, g.font = `700 ${11 * u}px Arial, sans-serif`, g.textAlign = 'center', g.textBaseline = 'middle';
      g.fillText(letter, p[0], p[1] + 0.5 * u);
    };
    for (const o of s.stations) if (o.y > 2) box(o, '#7fe07a', '$');
    for (const o of s.cards) dot(o, o.kind === 2 ? '#5cb4ff' : '#ff6a48', 2.6);
    for (const o of s.drops) box(o, '#5cb4ff', 'L');
    if (s.job) box(s.job, '#ff6a48', '!', true);
    for (const o of s.seen) dot(o, '#ff3b2a', 3);
    for (const o of s.mates) dot(o, o.color, 4, true);
  }

  /** g: the disc's canvas, eg: the one over it, n: their side in px, size: in css px. d: Game.mapData() */
  draw(world, g, eg, n, size, d, dt) {
    // (a match's own map: the plan of plan2d.js; [M]: all of it, north up and with its names)
    const air = world.arena && !world.front ? planOf(world) : world.ocean && document.body.classList.contains('big-map') ? islePlan(world) : null, whole = air && document.body.classList.contains('big-map');
    const me = d.self, y = me.y ?? 0, A = world.arena;
    // (near an edge the map stops and it is we who move on it: it is never looked at past its end)
    const stay = (v, h) => (h > this.range * 0.92 ? Math.max(-h + this.range * 0.92, Math.min(h - this.range * 0.92, v)) : 0);
    const [x, z, yaw] = whole ? [air.x, air.z, 0] : air ? [stay(me.x, A.hx), stay(me.z, A.hz), me.yaw] : [me.x, me.z, me.yaw];
    const w = this.at;
    if (air) this.at = { world, x: air.x, z: air.z, y, air: true };
    else if (!w || w.air || w.world !== world || (w.hills ? !this.hilly(world, x, z, y) : Math.abs(w.y - y) > FLOOR) || Math.hypot(w.x - x, w.z - z) > this.span * KEEP) this.bake(world, x, z, y);
    const want = (d.self.riding ? RIDE : world.front ? WALK : YARD) * (document.body.classList.contains('big-map') ? 1.9 : near); // ([M]: more of it, and large)
    if (whole) this.range = air.span / 2;
    else this.range = this.range ? this.range + (want - this.range) * Math.min(1, dt * 4) : want;
    const range = whole ? air.span / 2 : Math.min(this.range, this.span * 0.7), a = this.at, src = air ? (whole ? air.cv : air.bare) : this.cv, span = air ? air.span : this.span, spm = air ? air.n / air.span : this.ppm;
    const c = Math.cos(yaw), s = Math.sin(yaw), half = n / 2;
    const k = n / (2 * range) / spm;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = air ? air.out : '#04070a';
    g.fillRect(0, 0, n, n);
    g.setTransform(k * c, k * s, -k * s, k * c, half, half);
    g.drawImage(src, -(x - a.x + span / 2) * spm, -(z - a.z + span / 2) * spm);
    g.setTransform(1, 0, 0, 1, 0, 0);

    const u = n / size; // px a css px
    const ppm = n / (2 * range);
    const on = (wx, wz) => {
      const dx = wx - x, dz = wz - z;
      return [half + (dx * c - dz * s) * ppm, half + (dx * s + dz * c) * ppm];
    };
    eg.setTransform(1, 0, 0, 1, 0, 0);
    eg.clearRect(0, 0, n, n);
    const inset = 11 * u;
    // onto the edge, in its direction, when it is past it
    const clampEdge = (p) => {
      const dx = p[0] - half, dy = p[1] - half, m = Math.max(Math.abs(dx), Math.abs(dy)), lim = half - inset;
      if (m <= lim) return false;
      p[0] = half + (dx / m) * lim;
      p[1] = half + (dy / m) * lim;
      return true;
    };
    if (d.isle) this.isle(eg, d.isle, on, ppm, u, half, clampEdge, whole);
    // cars and helicopters
    for (const v of d.vehicles || []) {
      if (v.mine) continue;
      const p = on(v.x, v.z);
      if (Math.max(Math.abs(p[0] - half), Math.abs(p[1] - half)) > half - inset) continue;
      eg.fillStyle = '#e9e4d2';
      eg.strokeStyle = 'rgba(0, 0, 0, 0.8)';
      eg.lineWidth = 1.5 * u;
      eg.beginPath();
      if (v.kind === 4) {
        // a rotor
        eg.lineWidth = 2.4 * u;
        eg.strokeStyle = '#e9e4d2';
        for (const q of [0.785, 2.356]) {
          eg.moveTo(p[0] - Math.cos(q) * 6 * u, p[1] - Math.sin(q) * 6 * u);
          eg.lineTo(p[0] + Math.cos(q) * 6 * u, p[1] + Math.sin(q) * 6 * u);
        }
        eg.stroke();
      } else {
        eg.roundRect(p[0] - 3 * u, p[1] - 4.5 * u, 6 * u, 9 * u, 2 * u);
        eg.stroke();
        eg.fill();
      }
    }
    // the ways in from below
    for (const m of d.backways || []) {
      const p = on(m.x, m.z);
      if (Math.max(Math.abs(p[0] - half), Math.abs(p[1] - half)) > half - inset) continue;
      eg.strokeStyle = '#ffcb2e';
      eg.fillStyle = '#0b0d0f';
      eg.lineWidth = 2 * u;
      eg.beginPath();
      eg.arc(p[0], p[1] + 2 * u, 5 * u, Math.PI, 0);
      eg.lineTo(p[0] + 5 * u, p[1] + 5 * u), eg.lineTo(p[0] - 5 * u, p[1] + 5 * u);
      eg.closePath();
      eg.fill();
      eg.stroke();
    }
    // the hot zone
    if (d.hot) {
      const p = on(d.hot.x, d.hot.z), R = HOT.R * ppm;
      eg.fillStyle = 'rgba(255, 106, 20, 0.3)';
      eg.strokeStyle = '#ff8a2a';
      eg.lineWidth = 2 * u;
      eg.beginPath(), eg.arc(p[0], p[1], R, 0, 7), eg.fill(), eg.stroke();
      clampEdge(p);
      eg.font = `700 ${11 * u}px Oswald, "Arial Narrow", Arial, sans-serif`;
      eg.textAlign = 'center', eg.textBaseline = 'middle';
      eg.lineWidth = 3 * u, eg.strokeStyle = 'rgba(6, 8, 10, 0.9)', eg.fillStyle = '#ffd2a0';
      if (!whole) eg.strokeText('x2', ...p), eg.fillText('x2', ...p);
    }
    // the two sites, and the bomb where it is known
    for (const s of [...(d.sites || []), ...(d.bomb ? [{ ...d.bomb, name: '' }] : [])]) {
      const p = on(s.x, s.z);
      clampEdge(p);
      eg.fillStyle = s.name ? 'rgba(9, 11, 14, 0.85)' : '#ff4a2c';
      eg.strokeStyle = s.name ? '#e8c25a' : '#fff';
      eg.lineWidth = 1.5 * u;
      const h = (s.name ? 8 : 5) * u;
      eg.beginPath();
      eg.rect(p[0] - h, p[1] - h, h * 2, h * 2);
      eg.fill();
      eg.stroke();
      if (!s.name) continue;
      eg.fillStyle = '#fff';
      eg.font = `700 ${12 * u}px Arial Narrow, Arial, sans-serif`;
      eg.textAlign = 'center';
      eg.textBaseline = 'middle';
      eg.fillText(s.name, p[0], p[1] + 0.5 * u);
    }
    // whom one of us has marked through the glasses
    for (const m of d.marked || []) {
      const p = on(m.x, m.z);
      clampEdge(p);
      eg.fillStyle = '#ff5b3d';
      eg.strokeStyle = 'rgba(0, 0, 0, 0.8)';
      eg.lineWidth = 1.5 * u;
      eg.beginPath();
      eg.moveTo(p[0], p[1] - 5 * u), eg.lineTo(p[0] + 5 * u, p[1]), eg.lineTo(p[0], p[1] + 5 * u), eg.lineTo(p[0] - 5 * u, p[1]);
      eg.closePath();
      eg.stroke();
      eg.fill();
    }
    // dog tags lying about: gold to take, blue to keep (game/dogtags.js)
    for (const m of d.dogtags || []) {
      const p = on(m.x, m.z);
      if (Math.max(Math.abs(p[0] - half), Math.abs(p[1] - half)) > half - 6 * u) continue;
      eg.fillStyle = m.ours ? '#5cb4ff' : '#ffc542';
      eg.strokeStyle = 'rgba(0, 0, 0, 0.85)';
      eg.lineWidth = 1.5 * u;
      eg.beginPath(), eg.roundRect(p[0] - 3 * u, p[1] - 4.5 * u, 6 * u, 9 * u, 2 * u), eg.fill(), eg.stroke();
    }
    // whoever wears an ankle monitor: a red dot with a ring going out from it, held at the edge when they are past it
    for (const m of d.tagged || []) {
      const p = on(m.x, m.z), t = (performance.now() % 1200) / 1200;
      clampEdge(p);
      eg.strokeStyle = `rgba(255, 59, 42, ${(1 - t).toFixed(2)})`;
      eg.lineWidth = 2 * u;
      eg.beginPath(), eg.arc(p[0], p[1], (4 + t * 9) * u, 0, 7), eg.stroke();
      eg.fillStyle = '#ff3b2a';
      eg.strokeStyle = '#fff';
      eg.lineWidth = 1.5 * u;
      eg.beginPath(), eg.arc(p[0], p[1], 4 * u, 0, 7), eg.fill(), eg.stroke();
    }
    // your side
    for (const m of d.mates) {
      const p = on(m.x, m.z);
      const out = Math.max(Math.abs(p[0] - half), Math.abs(p[1] - half)) > half - 5 * u;
      if (out) continue;
      const off = m.y !== undefined && Math.abs(m.y - y) > FLOOR; // on another floor: hollow
      eg.save();
      eg.translate(p[0], p[1]);
      eg.lineWidth = 1.6 * u;
      if (m.status === 'downed') {
        eg.strokeStyle = '#ff4d3d';
        eg.lineWidth = 2.6 * u;
        eg.beginPath();
        eg.moveTo(-4 * u, 0);
        eg.lineTo(4 * u, 0);
        eg.moveTo(0, -4 * u);
        eg.lineTo(0, 4 * u);
        eg.stroke();
      } else {
        // a white dot; on another floor, a faint one
        eg.beginPath();
        eg.arc(0, 0, 3.4 * u, 0, 7);
        eg.globalAlpha = off ? 0.45 : 1;
        eg.strokeStyle = 'rgba(0, 0, 0, 0.8)';
        eg.stroke();
        eg.fillStyle = '#ffffff';
        eg.fill();
      }
      eg.restore();
    }
    // the flags: the nearest that is not yours says how far it is
    let next = null, best = Infinity;
    for (const f of d.flags || []) {
      const m = Math.hypot(f.x - x, f.z - z);
      if (f.owner !== d.side && m < best) [best, next] = [m, f];
    }
    eg.textAlign = 'center';
    eg.textBaseline = 'middle';
    for (const f of d.flags || []) {
      const p = on(f.x, f.z);
      const edge = clampEdge(p);
      const R = (edge ? 7.5 : 9) * u;
      eg.beginPath();
      eg.moveTo(p[0], p[1] - R);
      eg.lineTo(p[0] + R, p[1]);
      eg.lineTo(p[0], p[1] + R);
      eg.lineTo(p[0] - R, p[1]);
      eg.closePath();
      eg.fillStyle = TEAMS[f.owner]?.color || '#c9ced2';
      eg.strokeStyle = 'rgba(6, 8, 10, 0.95)';
      eg.lineWidth = 3 * u;
      eg.stroke();
      eg.fill();
      eg.fillStyle = '#0b0f13';
      eg.font = `700 ${(edge ? 9 : 10.5) * u}px Oswald, "Arial Narrow", Arial, sans-serif`;
      eg.fillText(f.letter, p[0], p[1] + 0.6 * u);
      if (f === next && best > 14) {
        const t = `${Math.round(best)} m`;
        const left = p[0] < half, below = p[1] < half;
        eg.font = `600 ${10 * u}px Oswald, "Arial Narrow", Arial, sans-serif`;
        const tx = edge && Math.abs(p[0] - half) > Math.abs(p[1] - half) ? p[0] + (left ? 1 : -1) * 21 * u : p[0], ty = tx === p[0] ? p[1] + (below ? 1 : -1) * 14.5 * u : p[1];
        eg.lineWidth = 3 * u;
        eg.strokeStyle = 'rgba(6, 8, 10, 0.9)';
        eg.strokeText(t, tx, ty);
        eg.fillStyle = '#ffffff';
        eg.fillText(t, tx, ty);
      }
    }
    // you
    eg.save();
    if (air) eg.translate(...on(me.x, me.z)), whole && eg.rotate(-me.yaw), eg.translate(-half, -half);
    eg.beginPath();
    eg.moveTo(half, half - 7.5 * u);
    eg.lineTo(half + 5.4 * u, half + 5.6 * u);
    eg.lineTo(half, half + 2.8 * u);
    eg.lineTo(half - 5.4 * u, half + 5.6 * u);
    eg.closePath();
    eg.strokeStyle = 'rgba(0, 0, 0, 0.9)';
    eg.lineWidth = 2.4 * u;
    eg.stroke();
    eg.fillStyle = '#39ff3c';
    eg.fill();
    eg.restore();
  }
}

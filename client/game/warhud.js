// What the big valley puts on the screen (shared/valley.js), and what goes with it: the flight display of a helicopter or a jet - heading,
// speed and height on tapes, the ladder, the boxes round what flies against us -, the keys of whatever we have just got into, a lift's
// buttons, the wind for a long shot, and the field glasses, held up with [N] and marking whoever is in them with the trigger.
import { BTN } from '../../shared/constants.js';
import { ACT, ENT, PFLAG } from '../../shared/protocol.js';
import { VEHICLES, VSTATE, HORN } from '../../shared/vehicles.js';
import { WEAPONS } from '../../shared/defs.js';
import { currentWeapon } from '../../shared/playersim.js';
import { bindLabel } from './binds.js';

const LIME = '#7dffa0', RED = '#ff5b3d';
const _p = { x: 0, y: 0 };
const KEYS = {
  jet: () => [[bindLabel('forward'), 'Throttle'], [bindLabel('back'), 'Air brake'], ['Mouse', 'The nose follows'], [bindLabel('sprint'), 'Afterburner'], [bindLabel('fire'), 'Cannon'], [bindLabel('aim'), 'Rockets'], ['T', 'Cockpit / outside'], [bindLabel('interact'), 'Bail out']],
  heli: () => [[`${bindLabel('forward')} ${bindLabel('back')}`, 'Ahead / back'], [`${bindLabel('left')} ${bindLabel('right')}`, 'Turn'], [bindLabel('jump'), 'Up'], [bindLabel('crouch'), 'Down'], [bindLabel('fire'), 'Rockets'], ['T', 'Cockpit / outside'], [bindLabel('interact'), 'Get out']],
  gunship: () => [[`${bindLabel('forward')} ${bindLabel('back')}`, 'Ahead / back'], [`${bindLabel('left')} ${bindLabel('right')}`, 'Turn'], [`${bindLabel('jump')} ${bindLabel('crouch')}`, 'Up / down'], [bindLabel('fire'), 'Rockets'], [bindLabel('aim'), 'Chain gun (no gunner)'], ['T', 'Cockpit / outside'], [bindLabel('interact'), 'Get out']],
  gunner: () => [['Mouse', 'Turn the gun'], [bindLabel('fire'), 'Chain gun'], ['T', 'Cockpit / outside'], [bindLabel('interact'), 'Get out']],
  wheels: () => [[bindLabel('forward'), 'Throttle'], [bindLabel('back'), 'Brake'], [`${bindLabel('left')} ${bindLabel('right')}`, 'Steer'], [bindLabel('jump'), 'Handbrake'], ['T', 'Outside view'], [bindLabel('interact'), 'Get off']],
};
const el = (tag, cls, to, text) => {
  const o = document.createElement(tag);
  o.className = cls;
  if (text !== undefined) o.textContent = text;
  to?.appendChild(o);
  return o;
};

export class WarHud {
  constructor(game) {
    this.g = game;
    this.glass = false;
    try {
      game.gunLight = localStorage.getItem('stn.gunlight') === '1';
    } catch {}
    const root = (this.root = el('div', 'war', game.ui.root || document.body));
    this.cv = el('canvas', 'war-cv', root);
    this.c = this.cv.getContext('2d');
    this.keys = el('div', 'war-keys', root);
    this.lift = el('div', 'war-lift', root);
    this.lift.hidden = this.keys.hidden = true;
    this.shot = false;
    this.key0 = '';
    this.liftKey = '';
    const css = el('style', '');
    css.textContent = `.war,.war-cv{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}.war{z-index:2}
.war-keys{position:absolute;left:2.2vh;top:44%;display:grid;grid-template-columns:auto auto;gap:.5vh 1.2vh;padding:1.2vh 1.4vh;background:rgba(9,12,14,.62);border-left:3px solid #ffcb2e;color:#dfe5e8;font:600 1.55vh/1.3 var(--f-mono,monospace);transition:opacity .5s}
.war-keys b{justify-self:end;padding:0 .7vh;color:#0c0e11;background:#ffcb2e;white-space:nowrap}
.war-lift{position:absolute;left:50%;bottom:24%;transform:translateX(-50%);display:flex;gap:.7vh;padding:1.1vh 1.3vh;background:rgba(9,12,14,.72);color:#dfe5e8;font:700 1.7vh/1.2 var(--f-mono,monospace)}
.war-lift span{display:grid;justify-items:center;min-width:4.4vh;padding:.5vh .6vh;border:1px solid rgba(255,255,255,.22)}.war-lift span.on{color:#0c0e11;background:#ffcb2e}.war-lift small{font-size:1.15vh;opacity:.75}
.war [hidden],.war-keys[hidden],.war-lift[hidden]{display:none}`;
    document.head.appendChild(css);
  }
  // ---------------------------------------------------------------- keys. True: it was ours
  key(code) {
    const g = this.g, self = g.self;
    if (!self.alive || !g.world?.towers) {
      if (code !== 'KeyT' && code !== 'KeyJ') return false;
    }
    if (code === 'KeyJ' && self.alive) {
      // the torch, from the vest to the gun and back
      g.gunLight = !g.gunLight;
      try {
        localStorage.setItem('stn.gunlight', g.gunLight ? '1' : '');
      } catch {}
      g.conn.action(ACT.FLASHLIGHT, g.gunLight ? (g.localFlash ? 2 : 3) : g.localFlash ? 1 : 0);
      g.audio.playLocal('flashlight');
      return true;
    }
    if (code === 'KeyT') return g.vehicles.turnView();
    if (code === 'KeyN') {
      const s = g.prediction.state;
      this.glass = !this.glass && !s.drive && !s.rope;
      return true;
    }
    const at = this.stopsHere();
    if (at && /^Digit[0-9]$/.test(code)) {
      const n = +code[5], k = n ? at.shown[n - 1] : at.l.stops.length - 1;
      if (k !== undefined) g.conn.action(ACT.LIFT, k);
      return true;
    }
    return false;
  }
  // the buttons as they go to the simulation: with the glasses up the trigger marks and nothing is fired
  shape(b) {
    const g = this.g;
    if (!this.glass) return b;
    if (!g.self.alive || b & (BTN.SPRINT | BTN.RELOAD | HORN) || g.prediction.state.drive) {
      this.glass = false;
      return b;
    }
    const down = !!(b & BTN.ATTACK);
    if (down && !this.shot && this.aim) g.conn.action(ACT.SPOT, this.aim);
    this.shot = down;
    return b & ~(BTN.ATTACK | BTN.ALT);
  }
  stopsHere() {
    const g = this.g, r = g.renderPos;
    for (const l of g.world?.front?.lifts || []) {
      if (!l.stops) break;
      const x = r.x - l.x, z = r.z - l.z;
      if (Math.abs(x * l.d[1] - z * l.d[0]) > l.r || Math.abs(x * l.d[0] + z * l.d[1]) > l.r) continue;
      const k = l.stops.findIndex((y) => Math.abs(r.y - y) < 1.6);
      if (k < 0) continue;
      // (nine keys: every floor of a low one; of a tall one the first and the top ones)
      const n = l.stops.length - 1, shown = Array.from({ length: n }, (_, i) => i).filter((i) => n <= 9 || i === 0 || i >= n - 8);
      return { l, k, shown };
    }
    return null;
  }

  // ---------------------------------------------------------------- the frame
  update() {
    const g = this.g, { cv, c } = this;
    const w = innerWidth, h = innerHeight;
    if (cv.width !== w || cv.height !== h) [cv.width, cv.height] = [w, h];
    else if (this.drawn) c.clearRect(0, 0, w, h);
    this.drawn = false;
    if (!g.self.alive || g.debugCam || g.killcam?.on) {
      this.glass = false;
      this.keys.hidden = this.lift.hidden = true;
      return;
    }
    const V = g.vehicles, mine = V.mine, P = mine && VEHICLES[mine.vk], s = g.prediction.state;
    this.card(mine, P, s);
    this.panel();
    if (P?.fly && (s.drive || P.gunner === s.passN)) {
      this.drawn = true;
      this.flight(c, w, h, mine, P, !!s.drive);
    } else if (this.glass) {
      this.drawn = true;
      this.binoculars(c, w, h);
    } else if (g.world.wind && !mine && WEAPONS[currentWeapon(s)]?.range > 200) {
      this.drawn = true;
      this.wind(c, w / 2, h * 0.86, h);
    }
  }
  // the keys of what we are in, for a while after getting into it
  card(mine, P, s) {
    const g = this.g;
    const kind = !mine ? '' : P.jet ? 'jet' : P.gunner && s.pass && s.passN === P.gunner ? 'gunner' : !s.drive ? '' : P.gunner ? 'gunship' : P.fly ? 'heli' : 'wheels';
    if (kind !== this.key0) {
      this.key0 = kind;
      this.keyT = g.time;
      this.keys.hidden = !kind;
      this.keys.style.opacity = 1;
      if (kind) this.keys.replaceChildren(...KEYS[kind]().flatMap(([k, t]) => [el('b', '', null, k), el('span', '', null, t)]));
    }
    if (kind) this.keys.style.opacity = g.time - this.keyT < 14 ? 1 : 0;
  }
  panel() {
    const at = this.stopsHere();
    const key = at ? `${at.k}:${at.l.x}` : '';
    if (key === this.liftKey) return;
    this.liftKey = key;
    this.lift.hidden = !at;
    if (!at) return;
    const cell = (n, t, on) => {
      const o = el('span', on ? 'on' : '');
      o.append(n);
      el('small', '', o, t);
      return o;
    };
    const top = at.l.stops.length - 1;
    this.lift.replaceChildren(...at.shown.map((i, n) => cell(String(n + 1), i ? `Floor ${i + 1}` : 'Street', i === at.k)), cell('0', 'Roof', at.k === top));
  }

  // ---------------------------------------------------------------- the flight display
  flight(c, w, h, mine, P, pilot) {
    const g = this.g, v = mine.veh, u = h / 900, cx = w / 2, cy = h / 2;
    const line = (...a) => {
      c.beginPath();
      for (let k = 0; k < a.length; k += 2) c.lineTo(a[k], a[k + 1]);
      c.stroke();
    };
    c.save();
    c.strokeStyle = c.fillStyle = LIME;
    c.lineWidth = 1.6 * u;
    c.shadowColor = 'rgba(0, 20, 8, 0.9)';
    c.shadowBlur = 3 * u;
    c.font = `700 ${15 * u}px monospace`;
    c.textBaseline = 'middle';
    // heading along the top
    const deg = (((-v.yaw * 180) / Math.PI) % 360 + 360) % 360;
    c.textAlign = 'center';
    for (let a = Math.ceil((deg - 32) / 5) * 5; a <= deg + 32; a += 5) {
      const x = cx + (a - deg) * 8 * u, big = a % 10 === 0;
      line(x, 104 * u, x, (big ? 116 : 111) * u);
      if (big) {
        const q = ((a % 360) + 360) % 360;
        c.fillText({ 0: 'N', 90: 'E', 180: 'S', 270: 'W' }[q] ?? String(q / 10).padStart(2, '0'), x, 92 * u);
      }
    }
    line(cx - 6 * u, 126 * u, cx, 118 * u, cx + 6 * u, 126 * u);
    // the tapes: speed on the left, height over the ground on the right
    const kmh = (P.jet ? v.sp || 0 : Math.abs(v.vf)) * 3.6, up = Math.max(0, v.y - (g.world?.heightAt(v.x, v.z) ?? 0));
    const tape = (x, side, val, step, px, unit) => {
      const half = 150 * u;
      line(x, cy - half, x, cy + half);
      c.textAlign = side < 0 ? 'right' : 'left';
      for (let a = Math.ceil((val - half / px) / step) * step; a <= val + half / px; a += step) {
        if (a < 0) continue;
        const y = cy - (a - val) * px, big = Math.round(a / step) % 5 === 0;
        line(x, y, x + side * (big ? 13 : 7) * u, y);
        if (big && Math.abs(y - cy) > 17 * u) c.fillText(String(a), x + side * 19 * u, y);
      }
      c.save();
      c.shadowBlur = 0;
      c.fillStyle = 'rgba(4, 14, 8, 0.72)';
      c.fillRect(side < 0 ? x - 74 * u : x + 4 * u, cy - 14 * u, 70 * u, 28 * u);
      c.restore();
      c.strokeRect(side < 0 ? x - 74 * u : x + 4 * u, cy - 14 * u, 70 * u, 28 * u);
      c.font = `700 ${19 * u}px monospace`;
      c.fillText(String(Math.round(val)), x + side * 14 * u, cy);
      c.font = `700 ${15 * u}px monospace`;
      c.fillText(unit, x + side * 14 * u, cy + half + 14 * u);
    };
    tape(cx - 300 * u, -1, kmh, 10, 1.9 * u, 'KM/H');
    tape(cx + 300 * u, 1, up, 5, 3.4 * u, 'M');
    // the ladder, turned with its bank
    const pitch = P.jet ? v.pitch : -v.pitch, roll = v.lean || 0, per = (h / ((g.camera.fov * Math.PI) / 180)) * (Math.PI / 180);
    c.save();
    c.translate(cx, cy);
    c.rotate(roll);
    c.beginPath();
    c.rect(-230 * u, -170 * u, 460 * u, 340 * u);
    c.clip();
    const pd = (pitch * 180) / Math.PI;
    c.textAlign = 'left';
    for (let a = -80; a <= 80; a += 10) {
      const y = (pd - a) * Math.min(per, 9 * u) * 1;
      if (Math.abs(y) > 170 * u) continue;
      const q = a ? 92 * u : 200 * u, gap = 46 * u;
      c.setLineDash(a < 0 ? [8 * u, 6 * u] : []);
      line(-q, y, -gap, y), line(gap, y, q, y);
      c.setLineDash([]);
      if (a) c.fillText(String(a), q + 6 * u, y);
    }
    c.restore();
    // where the nose is going, and where we look
    const L = 700, cp = Math.cos(v.pitch);
    if (P.jet && g.project(v.x - Math.sin(v.yaw) * cp * L, v.y + 1.5 + Math.sin(v.pitch) * L, v.z - Math.cos(v.yaw) * cp * L, _p)) {
      c.beginPath();
      c.arc(_p.x, _p.y, 9 * u, 0, 7);
      c.stroke();
      line(_p.x - 22 * u, _p.y, _p.x - 9 * u, _p.y), line(_p.x + 9 * u, _p.y, _p.x + 22 * u, _p.y), line(_p.x, _p.y - 9 * u, _p.x, _p.y - 17 * u);
    }
    line(cx - 12 * u, cy, cx - 4 * u, cy), line(cx + 4 * u, cy, cx + 12 * u, cy), line(cx, cy - 12 * u, cx, cy - 4 * u), line(cx, cy + 4 * u, cx, cy + 12 * u);
    if (P.gunner) {
      c.beginPath();
      c.arc(cx, cy, 34 * u, 0, 7);
      c.stroke();
    }
    // what flies, or drives, against us
    for (const e of g.vehicles.list.values()) {
      if (e === mine || e.veh.state !== VSTATE.OK) continue;
      const who = e.veh.seats.find(Boolean);
      if (!who || !g.isEnemy(who)) continue;
      const Q = VEHICLES[e.vk], d = Math.hypot(e.veh.x - v.x, e.veh.y - v.y, e.veh.z - v.z);
      if (d > (Q.fly ? 1400 : 500) || !g.project(e.veh.x, e.veh.y + 1.2, e.veh.z, _p)) continue;
      const r = Math.max(11, Math.min(60, (Q.half * 900) / d)) * u;
      c.strokeStyle = c.fillStyle = Q.fly ? RED : '#ffc14a';
      c.strokeRect(_p.x - r, _p.y - r, r * 2, r * 2);
      c.textAlign = 'center';
      c.fillText(`${Math.round(d)} m`, _p.x, _p.y + r + 11 * u);
      c.strokeStyle = c.fillStyle = LIME;
    }
    // what is left on the rails, and of it
    c.textAlign = 'left';
    const y0 = cy + 205 * u, hp = Math.round(v.hp * 100);
    c.fillText(pilot ? `RKT ${String(Math.round(v.pod * 14)).padStart(2, '0')}` : 'GUN 30', cx - 300 * u, y0);
    if (P.jet) c.fillText(kmh > P.top * 3.6 + 8 ? 'A/B' : kmh < P.lift * 3.6 ? 'SLOW' : 'GUN', cx - 300 * u, y0 + 19 * u);
    c.textAlign = 'right';
    if (hp < 35) c.fillStyle = RED;
    c.fillText(`HULL ${hp}`, cx + 300 * u, y0);
    if (up < 25 && (v.climb || 0) < -8 && P.jet) {
      c.fillStyle = RED;
      c.textAlign = 'center';
      c.font = `800 ${30 * u}px monospace`;
      c.fillText('PULL UP', cx, cy + 110 * u);
    }
    c.restore();
  }

  // ---------------------------------------------------------------- on foot
  // which way the wind goes against the way we look, and how hard
  wind(c, x, y, h) {
    const g = this.g, W = g.world.wind, u = h / 900;
    const a = Math.atan2(W.x, -W.z) + g.input.yaw; // (0: away from us)
    c.save();
    c.translate(x, y);
    c.strokeStyle = c.fillStyle = '#e9eef0';
    c.shadowColor = 'rgba(0, 0, 0, 0.9)';
    c.shadowBlur = 4 * u;
    c.font = `700 ${14 * u}px monospace`;
    c.textAlign = 'center';
    c.fillText(`WIND ${Math.hypot(W.x, W.z).toFixed(0)} m/s`, 0, 34 * u);
    c.rotate(a);
    c.lineWidth = 2.4 * u;
    c.beginPath();
    c.moveTo(0, 15 * u), c.lineTo(0, -15 * u);
    c.moveTo(-6 * u, -7 * u), c.lineTo(0, -16 * u), c.lineTo(6 * u, -7 * u);
    c.stroke();
    c.restore();
  }
  // the glasses: two rounds of sight, a scale, how far, and who is in the middle of them
  binoculars(c, w, h) {
    const g = this.g, cx = w / 2, cy = h / 2, r = h * 0.43, u = h / 900;
    c.save();
    c.fillStyle = '#020303';
    c.beginPath();
    c.rect(0, 0, w, h);
    c.arc(cx - r * 0.52, cy, r, 0.95, 5.33, false);
    c.arc(cx + r * 0.52, cy, r, Math.PI + 0.95, Math.PI + 5.33, false);
    c.closePath();
    c.fill('evenodd');
    this.aim = 0;
    let bd = 46 * u;
    for (const e of g.entities.ents.values()) {
      const veh = e.kind === ENT.VEHICLE;
      if (veh) {
        const who = e.veh?.seats.find(Boolean);
        if (!who || !g.isEnemy(who)) continue;
      } else if (e.kind !== ENT.PLAYER || e.q[5] & PFLAG.DEAD || !g.isEnemy(e.id)) continue;
      if (!g.project(e.rx, e.ry + 1.2, e.rz, _p)) continue;
      const d = Math.hypot(_p.x - cx, _p.y - cy);
      if (d < bd && (veh || g.inSight(e))) [bd, this.aim, this.aimE] = [d, e.id, e];
    }
    const hot = this.aim ? RED : '#e9eef0';
    c.strokeStyle = c.fillStyle = hot;
    c.lineWidth = 1.6 * u;
    c.beginPath();
    c.moveTo(cx - 150 * u, cy), c.lineTo(cx - 16 * u, cy), c.moveTo(cx + 16 * u, cy), c.lineTo(cx + 150 * u, cy);
    for (let k = 1; k < 7; k++) for (const s of [-1, 1]) c.moveTo(cx + s * k * 24 * u, cy - (k % 2 ? 5 : 9) * u), c.lineTo(cx + s * k * 24 * u, cy + (k % 2 ? 5 : 9) * u);
    c.moveTo(cx, cy + 16 * u), c.lineTo(cx, cy + 90 * u);
    c.stroke();
    c.font = `700 ${17 * u}px monospace`;
    c.textAlign = 'center';
    if (this.aim) {
      const e = this.aimE, d = Math.hypot(e.rx - g.renderPos.x, e.ry - g.renderPos.y, e.rz - g.renderPos.z);
      const up = g.spots?.get(e.id) > g.time;
      c.fillText(`${Math.round(d)} m · ${up ? 'marked' : `${bindLabel('fire')} to mark`}`, cx, cy + 116 * u);
    }
    c.fillStyle = '#e9eef0';
    c.fillText('[N] glasses down', cx, h - 40 * u);
    c.restore();
  }
}

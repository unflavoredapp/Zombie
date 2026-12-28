// What a commander sees over the field (game/commander.js): the squads' men as marks in their squad's colour, the ways they are sent, the flags
// and whose they are, the battle map, and along the foot a card for each squad with what it is at, the orders, and the shells. Marks are painted on one
// canvas; the cards are buttons.
import { el, button } from './dom.js';
import { CMD, DO, DO_TEXT, HUES, NAMES, NOBODY } from '../../shared/command.js';
import { TEAMS } from '../../shared/deathmatch.js';
import { LETTERS, CQ } from '../../shared/conquest.js';
import { PFLAG } from '../../shared/protocol.js';
import { MatchMap } from './matchmap.js';
import './ux-command.css';

export class CommandHud {
  constructor(parent, cmd) {
    this.c = cmd;
    this.root = el('div', 'cmd', parent);
    this.cv = el('canvas', 'cmd-cv', this.root);
    this.g = this.cv.getContext('2d');
    this.tip = el('div', 'cmd-tip', this.root);
    const foot = el('div', 'cmd-foot', this.root);
    const cards = el('div', 'cmd-cards', foot);
    this.cards = NAMES.map((name, k) => {
      const b = button('cmd-card', cards);
      b.style.setProperty('--sq', HUES[k]);
      const top = el('span', 'cmd-card-t', b);
      el('i', 'kbd', top, String(k + 1));
      el('b', '', top, name);
      const pips = el('span', 'cmd-pips', b), say = el('span', 'cmd-say', b);
      b.addEventListener('click', (e) => (e.detail > 1 ? cmd.center(k) : cmd.pick(1 << k, e.shiftKey)));
      return { b, pips, say };
    });
    const acts = el('div', 'cmd-acts', foot);
    const act = (key, text, go) => {
      const b = button('cmd-act', acts);
      el('i', 'kbd', b, key);
      const t = el('span', '', b, text);
      b.addEventListener('click', go);
      return { b, t };
    };
    act('F', 'All', () => cmd.pick(15));
    act('H', 'Hold', () => cmd.send(DO.HOLD));
    act('B', 'Fall back', () => cmd.send(DO.BACK));
    act('G', 'Think for themselves', () => cmd.send(DO.AUTO));
    act('Space', "Soldier's eyes", () => cmd.next(1));
    this.shells = act('R', 'Shells', () => (cmd.aim = !cmd.aim && cmd.guns <= 0));
    this.help = el('div', 'cmd-help', this.root);
    this.help.innerHTML = '<b>Right click</b> send &nbsp; <b>twice</b> charge &nbsp; <b>Drag</b> select &nbsp; <b>Double click a soldier</b> see through their eyes &nbsp; <b>WASD</b> move &nbsp; <b>Wheel</b> zoom &nbsp; <b>Q E</b> turn &nbsp; <b>M</b> map';
    this.eyes = el('div', 'cmd-eyes', this.root);
    const back = button('cmd-back', this.eyes, 'Back to the map');
    el('i', 'kbd', back, 'Space');
    back.addEventListener('click', () => cmd.look(0));
    this.who = el('b', '', this.eyes);
    el('span', '', this.eyes, 'Right click sends their squad · H hold · B back · R shells · E next soldier');

    // the battle map: a click goes there, a right click sends the squads
    this.map = el('div', 'cmd-map', this.root);
    this.plan = el('canvas', 'cmd-plan', this.map);
    this.dots = el('canvas', 'cmd-dots', this.map);
    const spot = (e) => {
      const r = this.dots.getBoundingClientRect(), B = this.box;
      return { x: B.x + ((e.clientX - r.left) / r.width - 0.5) * B.span, z: B.z + ((e.clientY - r.top) / r.height - 0.5) * B.span };
    };
    this.dots.addEventListener('contextmenu', (e) => e.preventDefault());
    this.dots.addEventListener('pointerdown', (e) => {
      if (!this.box) return;
      const at = spot(e);
      if (e.button === 2) cmd.order(e.clientX, e.clientY, at);
      else if (cmd.aim) cmd.shell(at);
      else cmd.goTo(at.x, at.z), (cmd.big = false);
    });
    this.dots.addEventListener('pointermove', (e) => e.buttons === 1 && !cmd.big && this.box && (({ x, z }) => cmd.goTo(x, z))(spot(e)));

    // the pointer over the field
    const cv = this.cv;
    cv.addEventListener('contextmenu', (e) => e.preventDefault());
    cv.addEventListener('pointerdown', (e) => {
      if (e.button === 2) return void cmd.order(e.clientX, e.clientY);
      if (e.button) return;
      this.drag = { x: e.clientX, y: e.clientY, x1: e.clientX, y1: e.clientY };
      cv.setPointerCapture?.(e.pointerId);
    });
    cv.addEventListener('pointermove', (e) => {
      this.at = [e.clientX, e.clientY];
      if (this.drag) (this.drag.x1 = e.clientX), (this.drag.y1 = e.clientY);
      // (at the very edge of the screen: the camera goes that way)
      const m = 3;
      cmd.edge = document.fullscreenElement ? [e.clientX < m ? -1 : e.clientX > innerWidth - m ? 1 : 0, e.clientY < m ? 1 : e.clientY > innerHeight - m ? -1 : 0] : null;
    });
    cv.addEventListener('pointerup', (e) => {
      const d = this.drag;
      if (!d || e.button) return;
      this.drag = null;
      const [x0, x1] = [Math.min(d.x, d.x1), Math.max(d.x, d.x1)], [y0, y1] = [Math.min(d.y, d.y1), Math.max(d.y, d.y1)];
      if (x1 - x0 > 8 || y1 - y0 > 8) return void cmd.box(x0, y0, x1, y1, e.shiftKey);
      const t = performance.now(), twice = t - (this.clickT || 0) < 320;
      this.clickT = t;
      cmd.click(e.clientX, e.clientY, e.shiftKey, twice);
    });
    cv.addEventListener('wheel', (e) => (e.preventDefault(), cmd.wheel(e.deltaY)), { passive: false });
  }
  show(on) {
    this.root.hidden = !on;
    document.body.classList.toggle('commanding', on);
    if (!on) document.body.classList.remove('commanding-above');
  }

  draw(dt, { C, above, foes, down, foeColor }) {
    const cmd = this.c, g = this.g, dpr = Math.min(1.5, devicePixelRatio || 1), W = innerWidth, H = innerHeight;
    if (this.above !== above) {
      this.above = above;
      document.body.classList.toggle('commanding-above', above);
      this.eyes.hidden = above;
      this.map.hidden = !above;
    }
    this.foot(C);
    if (above) this.help.classList.toggle('gone', (this.helpT = (this.helpT || 0) + dt) > 60); // (they know it by then)
    if (!above) {
      const k = C.squads.findIndex((q) => q.men.includes(cmd.g.killcam.live)), who = `${cmd.g.name(cmd.g.killcam.live).replace(/ \[BOT\]$/, '')} · ${NAMES[k] || ''}`;
      if (this.who.textContent !== who) (this.who.textContent = who), (this.who.style.color = HUES[k] || '#fff');
    }
    if (this.cv.width !== Math.round(W * dpr) || this.cv.height !== Math.round(H * dpr)) (this.cv.width = Math.round(W * dpr)), (this.cv.height = Math.round(H * dpr));
    if (above) this.battle(C, foeColor);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, W, H);
    const u = Math.max(0.8, H / 1000), at = (x, z, up = 0.2) => cmd.put(x, cmd.g.world.heightAt(x, z) + up, z);
    if (above) this.field(C, g, u, at, foes, down, foeColor);
    this.over(g, u, at);
    this.cv.style.cursor = cmd.aim ? 'crosshair' : 'default';
  }
  // the field from above: the flags, the ways, the men
  field(C, g, u, at, foes, down, foeColor) {
    const cmd = this.c;
    g.lineJoin = g.lineCap = 'round';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    // ---- the places
    const front = cmd.g.conn.front || [];
    cmd.g.world.front.flags.forEach((p, i) => {
      const f = front[i];
      if (!f) return;
      const col = f.owner === NOBODY ? '#d9dee4' : TEAMS[f.owner].color, ring = [];
      for (let k = 0; k <= 40; k++) ring.push(at(p.x + Math.sin(k * 0.157) * CQ.RADIUS, p.z + Math.cos(k * 0.157) * CQ.RADIUS));
      const line = (from, to, c, w) => {
        g.beginPath();
        let on = false;
        for (let k = from; k <= to; k++) if (ring[k]) (on ? g.lineTo(...ring[k]) : g.moveTo(...ring[k])), (on = true);
        g.strokeStyle = c;
        g.lineWidth = w * u;
        g.stroke();
      };
      line(0, 40, 'rgba(8, 11, 15, 0.55)', 6);
      line(0, 40, col, 3);
      const n = Math.round(Math.abs(f.take) * 40);
      if (n > 0 && n < 40) line(0, n, TEAMS[f.take < 0 ? 0 : 1].color, 7);
      const m = cmd.put(p.x, Math.max(p.y, cmd.g.world.heightAt(p.x, p.z)) + 4.6, p.z);
      if (!m) return;
      const fight = f.held, s = 17 * u;
      g.fillStyle = 'rgba(8, 11, 15, 0.82)';
      g.beginPath();
      g.arc(m[0], m[1], s, 0, 7);
      g.fill();
      g.strokeStyle = fight && (cmd.g.time * 3) % 1 < 0.5 ? '#fff' : col;
      g.lineWidth = 3 * u;
      g.stroke();
      g.fillStyle = col;
      g.font = `700 ${18 * u}px Oswald, Arial Narrow, Arial, sans-serif`;
      g.fillText(LETTERS[i], m[0], m[1] + u);
      g.font = `500 ${14 * u}px Oswald, Arial Narrow, Arial, sans-serif`;
      this.word(p.name, m[0], m[1] + 29 * u, '#fff');
    });
    // ---- where each squad is bound
    C.squads.forEach((q, k) => {
      const mine = cmd.men.filter((m) => m.k === k);
      if (!mine.length) return;
      const picked = cmd.picked & (1 << k), sx = mine.reduce((n, m) => n + m.sx, 0) / mine.length, sy = mine.reduce((n, m) => n + m.sy, 0) / mine.length, to = at(q.x, q.z);
      if (to && q.what !== DO.HOLD && Math.hypot(to[0] - sx, to[1] - sy) > 26 * u) {
        g.globalAlpha = picked ? 0.95 : 0.4;
        g.setLineDash(q.what === DO.CHARGE ? [] : [9 * u, 7 * u]);
        g.lineDashOffset = -cmd.g.time * 26;
        g.beginPath();
        g.moveTo(sx, sy);
        g.lineTo(...to);
        g.strokeStyle = HUES[k];
        g.lineWidth = (picked ? 3.2 : 2) * u;
        g.stroke();
        g.setLineDash([]);
        const a = Math.atan2(to[1] - sy, to[0] - sx);
        g.beginPath();
        for (const d of [0, 2.5, -2.5]) g.lineTo(to[0] + Math.cos(a + d) * 12 * u, to[1] + Math.sin(a + d) * 12 * u);
        g.closePath();
        g.fillStyle = HUES[k];
        g.fill();
        g.globalAlpha = 1;
      }
    });
    // ---- the men: an arrow the way they look, a ring if they are picked, a bar if they are hurt
    for (const m of cmd.men) {
      const picked = cmd.picked & (1 << m.k), s = (picked ? 9.5 : 8) * u, a = -m.yaw + cmd.yaw - Math.PI / 2;
      if (picked) {
        g.beginPath();
        g.arc(m.sx, m.sy, 14 * u, 0, 7);
        g.strokeStyle = HUES[m.k];
        g.lineWidth = 2 * u;
        g.stroke();
      }
      g.beginPath();
      for (const [d, l] of [[0, 1.25], [2.4, 1], [Math.PI, 0.35], [-2.4, 1]]) g.lineTo(m.sx + Math.cos(a + d) * s * l, m.sy + Math.sin(a + d) * s * l);
      g.closePath();
      g.fillStyle = HUES[m.k];
      g.strokeStyle = '#0a0d11';
      g.lineWidth = 2.4 * u;
      g.stroke();
      g.fill();
      if (m.hp < 0.99) {
        g.fillStyle = '#0a0d11';
        g.fillRect(m.sx - 10 * u, m.sy + 15 * u, 20 * u, 4 * u);
        g.fillStyle = m.hp < 0.4 ? '#ff5a3c' : '#e8edf2';
        g.fillRect(m.sx - 9 * u, m.sy + 16 * u, 18 * u * m.hp, 2 * u);
      }
    }
    // (who has fallen, till a medic has them up or they are back)
    g.strokeStyle = 'rgba(255, 255, 255, 0.75)';
    g.lineWidth = 2 * u;
    for (const [x, y] of down) {
      g.beginPath();
      for (const k of [1, -1]) g.moveTo(x - 5 * u, y - 5 * u * k), g.lineTo(x + 5 * u, y + 5 * u * k);
      g.stroke();
    }
    for (const f of foes) {
      const s = 8 * u;
      g.beginPath();
      g.moveTo(f.sx, f.sy - s);
      g.lineTo(f.sx + s, f.sy);
      g.lineTo(f.sx, f.sy + s);
      g.lineTo(f.sx - s, f.sy);
      g.closePath();
      g.fillStyle = foeColor;
      g.strokeStyle = '#0a0d11';
      g.lineWidth = 2.4 * u;
      g.stroke();
      g.fill();
    }
  }
  // from above or out of somebody's eyes: an order given, the box being drawn, where the shells would fall
  over(g, u, at) {
    const cmd = this.c;
    const circle = (x, z, r, c, w) => {
      g.beginPath();
      let on = false;
      for (let k = 0; k <= 28; k++) {
        const q = at(x + Math.sin(k * 0.2244) * r, z + Math.cos(k * 0.2244) * r);
        if (q) (on ? g.lineTo(...q) : g.moveTo(...q)), (on = true);
      }
      g.strokeStyle = c;
      g.lineWidth = w * u;
      g.stroke();
    };
    for (const p of cmd.pings) {
      const k = (cmd.g.time - p.t) / 1.2;
      g.globalAlpha = 1 - k;
      circle(p.x, p.z, 0.6 + k * 3.4, p.hot ? '#ff6a3c' : '#fff', 3);
      g.globalAlpha = 1;
    }
    if (cmd.aim && this.at) {
      const q = cmd.under(...this.at, true);
      if (q) circle(q.x, q.z, CMD.SHELLS.spread + 2, '#ff6a3c', 3);
    }
    if (this.drag && Math.hypot(this.drag.x1 - this.drag.x, this.drag.y1 - this.drag.y) > 8) {
      const d = this.drag;
      g.fillStyle = 'rgba(255, 255, 255, 0.08)';
      g.strokeStyle = 'rgba(255, 255, 255, 0.85)';
      g.lineWidth = 1.5;
      g.fillRect(d.x, d.y, d.x1 - d.x, d.y1 - d.y);
      g.strokeRect(d.x, d.y, d.x1 - d.x, d.y1 - d.y);
    }
    this.cv.style.cursor = cmd.aim ? 'crosshair' : 'default';
  }
  // the battle map: the plan of it painted once, and over it who is where
  battle(C, foeColor) {
    const cmd = this.c, G = cmd.g, w = G.world;
    if (this.world !== w) {
      this.world = w;
      const [x0, z0, x1, z1] = w.front.area, span = Math.max(x1 - x0, z1 - z0) + 20;
      this.box = { x: (x0 + x1) / 2, z: (z0 + z1) / 2, span };
      const m = new MatchMap(span, 1100 / span);
      m.bake(w, this.box.x, this.box.z, w.arena.level + 0.12);
      this.plan.width = m.cv.width;
      this.plan.height = m.cv.height;
      this.plan.getContext('2d').drawImage(m.cv, 0, 0);
    }
    if (this.bigNow !== cmd.big) this.map.classList.toggle('big', (this.bigNow = cmd.big)), (this.dotT = 0);
    const now = performance.now();
    if (now < (this.dotT || 0)) return;
    this.dotT = now + 66;
    const n = Math.round(this.dots.clientWidth * Math.min(1.5, devicePixelRatio || 1)), g = this.dots.getContext('2d');
    if (!n) return;
    if (this.dots.width !== n) this.dots.width = this.dots.height = n;
    g.clearRect(0, 0, n, n);
    const B = this.box, X = (x) => ((x - B.x) / B.span + 0.5) * n, Z = (z) => ((z - B.z) / B.span + 0.5) * n, u = Math.max(1, n / 620) * (cmd.big ? 1.15 : 1.25);
    // (what the camera looks at)
    const f = [[0, 0], [innerWidth, 0], [innerWidth, innerHeight], [0, innerHeight]].map(([x, y]) => cmd.under(x, y));
    g.beginPath();
    for (const p of f) g.lineTo(X(p.x), Z(p.z));
    g.closePath();
    g.fillStyle = 'rgba(255, 255, 255, 0.07)';
    g.fill();
    g.strokeStyle = 'rgba(255, 255, 255, 0.75)';
    g.lineWidth = 1.4 * u;
    g.stroke();
    const dot = (x, z, r, c) => {
      g.beginPath();
      g.arc(X(x), Z(z), r * u, 0, 7);
      g.fillStyle = c;
      g.fill();
      g.strokeStyle = '#0a0d11';
      g.lineWidth = u;
      g.stroke();
    };
    const up = (id) => {
      const e = G.entities.ents.get(id);
      return e && !(e.q[5] & PFLAG.DEAD) ? e : null;
    };
    C.squads.forEach((q, k) => {
      const l = q.men.map(up).filter(Boolean), on = cmd.picked & (1 << k);
      if (on && l.length) {
        g.beginPath();
        g.moveTo(X(l.reduce((s, e) => s + e.rx, 0) / l.length), Z(l.reduce((s, e) => s + e.rz, 0) / l.length));
        g.lineTo(X(q.x), Z(q.z));
        g.setLineDash([5 * u, 4 * u]);
        g.strokeStyle = HUES[k];
        g.lineWidth = 1.6 * u;
        g.stroke();
        g.setLineDash([]);
      }
      for (const e of l) dot(e.rx, e.rz, on ? 4 : 3, HUES[k]);
    });
    for (const id of C.seen) {
      const e = up(id);
      if (e) dot(e.rx, e.rz, 3, foeColor);
    }
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    w.front.flags.forEach((p, i) => {
      const o = G.conn.front?.[i]?.owner ?? NOBODY, s = 9 * u;
      g.fillStyle = 'rgba(8, 11, 15, 0.85)';
      g.strokeStyle = g.shadowColor = o === NOBODY ? '#d9dee4' : TEAMS[o].color;
      g.lineWidth = 1.8 * u;
      g.beginPath();
      g.rect(X(p.x) - s, Z(p.z) - s, s * 2, s * 2);
      g.fill();
      g.stroke();
      g.fillStyle = g.strokeStyle;
      g.font = `700 ${12 * u}px Oswald, Arial Narrow, Arial, sans-serif`;
      g.fillText(LETTERS[i], X(p.x), Z(p.z) + u * 0.6);
    });
  }
  word(t, x, y, c) {
    const g = this.g;
    g.lineWidth = 4;
    g.strokeStyle = 'rgba(8, 11, 15, 0.85)';
    g.strokeText(t, x, y);
    g.fillStyle = c;
    g.fillText(t, x, y);
  }
  // the cards: only what has changed is written
  foot(C) {
    const cmd = this.c, P = cmd.g.world.front.flags;
    C.squads.forEach((q, k) => {
      const up = q.men.filter((id) => cmd.alive(id)).length, at = q.flag < P.length ? q.flag : -1;
      const say = !up ? 'Coming back' : `${q.fight ? 'In a fight' : q.auto ? 'On their own' : DO_TEXT[q.what]} · ${at >= 0 ? P[at].name : q.what === DO.BACK ? 'Base' : 'Open ground'}`;
      const key = `${up}|${q.men.length}|${say}|${cmd.picked & (1 << k)}|${q.fight}`, c = this.cards[k];
      if (c.key === key) return;
      c.key = key;
      c.b.classList.toggle('on', !!(cmd.picked & (1 << k)));
      c.b.classList.toggle('hot', q.fight);
      c.pips.innerHTML = q.men.map((_, i) => `<i${i < up ? ' class="on"' : ''}></i>`).join('');
      c.say.textContent = say;
    });
    const guns = cmd.guns, t = cmd.aim ? 'Click where' : guns ? `Shells ${guns}` : 'Shells ready';
    if (this.shells.t.textContent !== t) (this.shells.t.textContent = t), this.shells.b.classList.toggle('on', cmd.aim), (this.shells.b.disabled = guns > 0);
  }
}

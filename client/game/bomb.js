// Search and Destroy, this end of it (server/bombmatch.js, shared/bomb.js): the round and the bomb as the server tells them (S2C.BOMB), the bomb
// where it lies or stands, [E] held to arm or cut it with our own hands on it (render/models/bombhands.js), and the ground each site is marked on.
import * as THREE from 'three';
import { ACT, PFLAG } from '../../shared/protocol.js';
import { TEAMS } from '../../shared/deathmatch.js';
import { PSTATUS } from './game/players.js';
import { bindLabel } from './binds.js';
import { BTN } from '../../shared/constants.js';
import { SND, PH, BOMB, DOING, NONE } from '../../shared/bomb.js';
import { DEM, beside } from '../../shared/demolition.js';
import { createMissile } from '../render/models/missile.js';
import { BombKit } from '../render/models/bombkit.js';
import { BombHands } from '../render/models/bombhands.js';

const CASE_ICO = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5V3h8v2h5v15H3V5zm2 0h4V4.6h-4zM5.5 8v9.5h6V8zM14 8v3h5V8zm0 4.6v1.5h1.5v-1.5zm1.8 0v1.5h1.5v-1.5zm1.8 0v1.5H19v-1.5zM14 15.4v1.5h1.5v-1.5zm1.8 0v1.5h1.5v-1.5zm1.8 0v1.5H19v-1.5z"/></svg>';
const HELD = BTN.FWD | BTN.BACK | BTN.LEFT | BTN.RIGHT | BTN.JUMP | BTN.ATTACK | BTN.SPRINT; // (as the server has it: bombmatch.js)

export class BombGame {
  constructor(game) {
    this.g = game;
    this.on = null; // the last telling of it
    this.k = 0; // how far down over it our view is
    this.doing = 0;
    this.kit = null;
    this.hands = null;
    this.sites = null;
    this.beepT = 0;
  }
  get live() {
    return !!this.g.match?.bomb && !!this.on;
  }
  get side() {
    return this.g.match?.teams.get(this.g.myId)?.team;
  }
  get attacking() {
    return !!this.on && this.side === this.on.atk;
  }

  tell(b) {
    const g = this.g, was = this.on;
    this.on = b;
    b.at = g.time;
    if (b.seen.length && !was?.seen.length) this.seenT = g.time;
    if (b.looked && was && !was.looked) (this.lookT = g.time), b.behind !== NONE && g.audio.playLocal('notify', { volume: 0.8 });
    // the clock is the round's
    if (!was || was.phase !== b.phase || was.is !== b.is) g.global.timeLeft = b.left;
    if (was && b.phase === PH.PREP && was.phase !== PH.PREP) {
      g.faced = false;
      g.killcam.watch?.(0);
      g.killcam.last = null;
      this.stop(false);
      g.audio.playLocal('notify', { volume: 0.7 });
    }
    if (was && b.phase === PH.LIVE && was.phase === PH.PREP) g.audio.playLocal('round_go');
    if (was && b.is === BOMB.SET && was.is !== BOMB.SET) g.audio.playLocal('bomb_alarm');
    b.two.forEach((c, k) => {
      const w = was?.two[k];
      if (!w || w.is === c.is) return;
      if (c.is === BOMB.SET) g.audio.playLocal('bomb_alarm');
      else if (c.is === BOMB.BLOWN && b.phase !== PH.END) this.said = { t: g.time, text: `${g.world.arena.bomb.sites[k].name} is destroyed`, good: this.attacking };
      else if (w.is === BOMB.SET && c.is === BOMB.CARRIED && b.phase === PH.LIVE) this.said = { t: g.time, text: `The charge at ${g.world.arena.bomb.sites[k].name} is cut`, good: !this.attacking };
    });
    if (was && b.phase === PH.END && was.phase !== PH.END) g.audio.playLocal(b.won === this.side ? 'round_won' : 'round_lost');
    // our hands: as the server has them
    if (this.doing && b.hand !== g.myId && g.time - this.askT > 0.6) this.stop(false);
    if (this.doing && b.hand === g.myId && this.hands) {
      const t = b.done * (this.doing === DOING.ARM ? SND.ARM : SND.CUT);
      if (Math.abs(this.hands.t - t) > 0.5) this.hands.t = t;
    }
  }

  // ---------------------------------------------------------------- [E]
  // what we could begin here
  could() {
    const g = this.g, b = this.on;
    if (!this.live || !g.self.alive || b.phase !== PH.LIVE || g.match.over) return DOING.NONE;
    const p = g.renderPos;
    if (b.two.length) {
      // (Demolition: whoever attacks may arm either, whoever does not may cut either - and one pair of hands is enough)
      const k = b.two.findIndex((c, i) => (this.attacking ? c.is === BOMB.CARRIED && beside(g.world.arena.bomb.sites[i], p.x, p.z) : c.is === BOMB.SET && Math.hypot(c.x - p.x, c.z - p.z) < DEM.REACH - 0.1));
      if (k < 0 || Math.abs(p.y - g.world.arena.level) > 1.6) return DOING.NONE;
      this.at = k;
      return this.attacking ? DOING.ARM : DOING.CUT;
    }
    if (b.is === BOMB.CARRIED && b.by === g.myId) return g.world.arena.bomb.sites.some((s) => Math.hypot(s.x - p.x, s.z - p.z) < SND.SITE - 0.1) ? DOING.ARM : DOING.NONE;
    if (b.is === BOMB.SET && !this.attacking) return Math.hypot(b.x - p.x, b.z - p.z) < SND.REACH - 0.1 && (!b.hand || b.hand === g.myId) ? DOING.CUT : DOING.NONE;
    return DOING.NONE;
  }
  // True: the press was for this
  press() {
    const what = this.could();
    if (!what || this.doing) return !!this.doing;
    const g = this.g;
    this.doing = what;
    this.askT = g.time;
    this.held = true;
    this.handsOn().begin(what);
    g.conn.action(ACT.BOMB, 1);
    return true;
  }
  handsOn() {
    if (!this.hands) {
      this.hands = new BombHands((name) => this.g.audio.playLocal(name));
      this.g.renderer.vmScene.add(this.hands.group);
    }
    return this.hands;
  }
  // out of a teammate's eyes: theirs, as the server has them
  theirs() {
    const b = this.on, eyes = this.g.killcam.live || 0, what = eyes && b.hand === eyes && b.phase === PH.LIVE ? b.what : 0;
    if (!what) {
      if (this.watched) {
        this.hands.end();
        // (let go of, or somebody else's eyes now: then they are not in the picture at all)
        if (this.watched !== eyes) (this.hands.gone = 1), (this.hands.group.visible = false);
      }
      return void (this.watched = 0);
    }
    const h = this.handsOn(), t = b.done * (what === DOING.ARM ? SND.ARM : SND.CUT) + (this.g.time - b.at);
    if (this.watched !== eyes || h.what !== what || Math.abs(h.t - t) > 0.6) h.begin(what, t);
    this.watched = eyes;
  }
  release() {
    if (this.doing) this.stop(true);
  }
  stop(say) {
    if (!this.doing) return;
    this.doing = 0;
    this.hands?.end();
    if (say) this.g.conn.action(ACT.BOMB, 0);
  }
  // our buttons, as the server will take them
  shape(buttons) {
    if (!this.live || this.g.match.over || !this.g.self.alive) return buttons;
    if (this.on.phase === PH.PREP) return !this.attacking && this.g.global.timeLeft < SND.EARLY ? buttons & ~BTN.ATTACK : buttons & ~HELD;
    return this.doing ? (buttons & ~HELD) | BTN.CROUCH : buttons;
  }

  // ---------------------------------------------------------------- once a frame
  update(dt) {
    const g = this.g, b = this.on;
    if (!this.live) {
      if (this.kit) this.kit.root.visible = false;
      if (this.sites) this.sites.visible = false;
      if (this.hands) (this.hands.what = 0), this.hands.update(dt);
      this.doing = 0;
      this.k = 0;
      return;
    }
    this.mark();
    this.watch();
    if (this.doing && (!g.self.alive || b.phase !== PH.LIVE || g.ui.pauseOpen)) this.stop(g.self.alive);
    if (!g.self.alive) this.theirs();
    else if (this.watched) (this.watched = 0), this.hands.end();
    const left = b.two.length ? (b.two[this.at || 0].left -= dt, b.two[this.at || 0].left) : g.global.timeLeft;
    this.hands?.update(dt, left);
    this.k += ((this.doing ? 1 : 0) - this.k) * Math.min(1, dt * (this.doing ? 7 : 9));
    if (this.k < 0.002) this.k = 0;
    if (b.two.length) return this.targets(dt);
    for (const c of this.pair || []) c.kit.root.visible = false;
    // where it lies or stands
    const lies = b.is === BOMB.DOWN || b.is === BOMB.SET || (b.is === BOMB.SAFE && b.phase === PH.END);
    if (lies && !this.kit) {
      this.kit = new BombKit();
      g.scene.add(this.kit.root);
    }
    if (this.kit) {
      this.kit.root.visible = lies && !(this.hands?.what === DOING.CUT && this.hands.group.visible);
      if (lies) {
        this.kit.root.position.set(b.x, b.y + 0.01, b.z);
        this.kit.root.rotation.y = b.yaw;
        const set = b.is === BOMB.SET, safe = b.is === BOMB.SAFE, s = Math.max(0, Math.ceil(left));
        this.kit.set({ lid: set || safe ? 1 : 0, guard: 1, toggle: 1, cut: safe ? [1, 1, 1] : [0, 0, 0], text: set ? `00:${String(s).padStart(2, '0')}` : safe ? '--:--' : '----', color: set ? '#ff3b22' : '#3dff7a', lit: set && left % 1 > 0.5 });
      }
    }
    // it ticks, faster as it runs down
    if (b.is === BOMB.SET && b.phase === PH.LIVE) {
      this.beepT = this.tick(b, left, this.beepT, dt);
    }
  }
  tick(b, left, t, dt) {
    if ((t -= dt) > 0) return t;
    const g = this.g, d = Math.hypot(b.x - g.camera.position.x, b.z - g.camera.position.z);
    if (d < 45) g.audio.playLocal('bomb_beep', { volume: Math.max(0.05, (1 - d / 45) ** 2) * (this.doing === DOING.CUT ? 0.5 : 1) });
    return left > 20 ? 1 : left > 10 ? 0.5 : left > 4 ? 0.25 : 0.12;
  }
  // Demolition: the charge on each of the two, and what each is by now
  targets(dt) {
    const g = this.g, b = this.on;
    if (this.kit) this.kit.root.visible = false;
    this.pair ||= [0, 1].map(() => {
      const kit = new BombKit();
      g.scene.add(kit.root);
      return { kit, beep: 0 };
    });
    b.two.forEach((c, k) => {
      const P = this.pair[k], set = c.is === BOMB.SET, m = this.missiles?.[k];
      if (k !== (this.at || 0)) c.left -= dt;
      P.kit.root.visible = set && !(this.doing === DOING.CUT && this.at === k && this.hands?.group.visible);
      if (set) {
        const left = Math.max(0, c.left);
        P.kit.root.position.set(c.x, c.y + 0.01, c.z);
        P.kit.root.rotation.y = c.yaw;
        P.kit.set({ lid: 1, guard: 1, toggle: 1, cut: [0, 0, 0], text: `00:${String(Math.ceil(left)).padStart(2, '0')}`, color: '#ff3b22', lit: left % 1 > 0.5 });
        if (b.phase === PH.LIVE) P.beep = this.tick(c, left, P.beep, dt);
      }
      const gone = c.is === BOMB.BLOWN;
      if (!m || m.gone === gone) return;
      m.gone = gone;
      m.blow(gone);
      // (it burns on till the next round)
      const s = g.world.arena.bomb.sites[k], y = g.world.arena.level;
      for (const e of m.fire || []) g.effects.removeEmitter(e);
      m.fire = gone ? [[-2.6, 1.3, 0], [0.4, 1, 0.4], [2.8, 1.2, -0.3]].map(([x, h, z]) => g.effects.createEmitter('campfire', s.x + x, y + h, s.z + z, { intensity: 1.6 })).concat(g.effects.createEmitter('column', s.x, y + 1.6, s.z)) : null;
    });
  }
  // each site: its letter on the ground
  mark() {
    const w = this.g.world;
    if (this.sitesOf === w && this.sites) return void (this.sites.visible = true);
    if (this.sites) this.g.scene.remove(this.sites);
    for (const m of this.missiles || []) this.g.scene.remove(m.root), (m.fire || []).forEach((e) => this.g.effects.removeEmitter(e));
    this.missiles = null;
    if (w.arena.bomb.sites[0].missile) this.missiles = w.arena.bomb.sites.map((s) => {
      const m = createMissile(), q = s.missile;
      m.root.position.set(q.x, w.arena.level, q.z);
      m.root.rotation.y = q.ry;
      this.g.scene.add(m.root);
      return Object.assign(m, { gone: false });
    });
    this.sitesOf = w;
    this.sites = new THREE.Group();
    for (const s of w.arena.bomb.sites) {
      const cv = document.createElement('canvas');
      cv.width = cv.height = 256;
      const c = cv.getContext('2d');
      c.font = '700 230px Arial Narrow, Arial, sans-serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillStyle = '#e2b13a';
      c.fillText(s.name, 128, 138);
      // (worn: paint on a yard)
      c.globalCompositeOperation = 'destination-out';
      for (let i = 0; i < 900; i++) {
        const v = (i * 7919) % 65536;
        c.globalAlpha = 0.25 + ((v >> 3) % 7) / 10;
        c.fillRect(v % 256, (v >> 8) % 256, 1 + (v % 5), 1 + ((v >> 5) % 4));
      }
      const t = new THREE.CanvasTexture(cv);
      t.colorSpace = THREE.SRGBColorSpace;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.6), new THREE.MeshLambertMaterial({ map: t, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
      m.rotation.x = -Math.PI / 2;
      m.position.set(s.mark?.[0] ?? s.x, w.arena.level + 0.055, s.mark?.[1] ?? s.z);
      this.sites.add(m);
    }
    this.g.scene.add(this.sites);
  }
  // the view goes down over it, whichever way we look otherwise
  look(cam, floor) {
    if (this.k <= 0) return;
    const k = this.k * this.k * (3 - 2 * this.k);
    cam.position.y += (floor + 0.66 - cam.position.y) * k;
    cam.rotation.x += (-0.8 - cam.rotation.x) * k;
    cam.rotation.z *= 1 - k;
  }
  // what is shown over the world: the sites, and the bomb where our side knows it to be
  markers(push, rp) {
    const b = this.on, g = this.g;
    if (!this.live || b.phase === PH.END) return;
    const d = (x, z) => Math.hypot(x - rp.x, z - rp.z);
    g.world.arena.bomb.sites.forEach((s, k) => {
      const c = b.two[k];
      if (c?.is === BOMB.BLOWN) return;
      if (c?.is === BOMB.SET) return push(c.x, c.y + 1.5, c.z, CASE_ICO, `${s.name} ${Math.max(0, Math.ceil(c.left))}`, 'o2 busy bomb');
      if (b.is === BOMB.SET && b.site === k) return;
      const m = d(s.x, s.z);
      if (m > 3.5) push(s.x, g.world.arena.level + (c ? 3.2 : 2.6), s.z, s.name, `${Math.round(m)}m`, this.attacking ? 'o2' : 'o2 hold');
    });
    if (b.is === BOMB.SET) push(b.x, b.y + 1.5, b.z, CASE_ICO, `${Math.round(d(b.x, b.z))}m`, 'o2 busy bomb');
    else if (this.attacking && b.is === BOMB.DOWN) push(b.x, b.y + 1.1, b.z, CASE_ICO, `${Math.round(d(b.x, b.z))}m`, 'o2 bomb');
    else if (this.attacking && b.by && b.by !== g.myId) {
      const e = g.entities.ents.get(b.by);
      if (e && !e.dead) push(e.rx, e.ry + 2.5, e.rz, CASE_ICO, '', 'o2 bomb small');
    }
  }
  // our hands are on it, or on their way off it: the gun is out of the way
  get busy() {
    return !!this.hands?.group.visible;
  }

  // ---------------------------------------------------------------- out until the next round
  mates() {
    const g = this.g, out = [];
    for (const [id, t] of g.match.teams) {
      const e = id !== g.myId && t.team === this.side && g.entities.ents.get(id);
      if (e && !e.dead && !(e.q[5] & PFLAG.DEAD) && e.samples) out.push(id);
    }
    return out.sort((a, b) => a - b);
  }
  // the next pair of eyes (d: 1 or -1)
  nextEyes(d = 1) {
    const l = this.mates(), i = l.indexOf(this.eyes);
    if (l.length) this.eyes = l[(i + d + l.length) % l.length];
    return this.eyes;
  }
  watch() {
    const g = this.g, cam = g.killcam;
    if (!cam.watch || !g.match.lives) return; // (nobody is out in Demolition; the match is over: its last replay has the camera)
    if (g.self.alive || !this.live || g.match.over) {
      if (cam.live) cam.watch(0);
      return;
    }
    if (cam.wait || cam.replaying || (g.deadFor || 0) < 0.95) return;
    const l = this.mates();
    if (!l.includes(this.eyes)) this.eyes = l[0] || 0;
    cam.watch(this.eyes);
  }
  overlook(cam) {
    const b = this.on;
    if (!this.live || !this.g.match.lives || this.g.self.alive || (this.g.deadFor || 0) < 1.2 || !(b.is === BOMB.SET || b.is === BOMB.SAFE) || this.mates().length) return false;
    const a = this.g.time * 0.12;
    cam.position.set(b.x + Math.sin(a) * 2.1, b.y + 1.9, b.z + Math.cos(a) * 2.1);
    cam.lookAt(b.x, b.y + 0.3, b.z);
    return true;
  }
  // where the others stood as our side had its look, while it lasts (the maps: markers.js mapData)
  get shown() {
    const b = this.on;
    return this.live && b.phase === PH.LIVE && b.seen.length && this.g.time - this.seenT < SND.SEEN ? b.seen : [];
  }
  // what the display is told (ui/bombhud.js), or null
  hud() {
    const g = this.g, b = this.on;
    if (!this.live || g.match.over || g.state !== 'playing' || this.side === undefined) return null;
    const up = [[0, 0], [0, 0]];
    for (const [id, t] of g.match.teams) {
      const p = g.players.get(id);
      if (!p) continue;
      const k = t.team === this.side ? 0 : 1;
      up[k][1]++;
      if (p.status !== PSTATUS.DEAD) up[k][0]++;
    }
    const cam = g.killcam, eyes = cam.live ? { name: g.name(cam.live), color: TEAMS[this.side].color, hint: this.mates().length > 1 ? 'click: next' : '' } : null;
    const hand = b.hand && b.hand !== g.myId ? g.name(b.hand) : '';
    const look = b.looked && b.phase === PH.LIVE && g.time - (this.lookT ?? -9) < SND.SEEN ? (b.behind === this.side ? 1 : 2) : 0;
    const said = b.two.length && this.said && g.time - this.said.t < 4 ? this.said : null;
    return { said, look, b, side: this.side, up, could: this.doing ? 0 : this.could(), doing: this.doing || (this.watched ? this.hands.what : 0), done: this.hands ? this.hands.t / (this.hands.what === DOING.ARM ? SND.ARM : SND.CUT) : 0, me: g.myId, carrier: b.by && b.by !== g.myId ? g.name(b.by) : '', eyes, bind: bindLabel('interact'), score: g.match.score, left: g.global.timeLeft, other: hand && this.could() === 0 ? `${hand} is ${b.what === DOING.ARM ? (b.two ? 'arming the charge' : 'arming the bomb') : 'cutting the wires'}` : '' };
  }

  reset() {
    this.on = this.said = null;
    this.doing = 0;
  }
}

// The people of Patrol as they are seen (server/patrol): a body (folk.js), and how somebody holds themselves for whatever is going on - a hand on the belt at
// a car's window, a notepad, a pistol up over a boot, hands in the air, wrists behind the back. `settle` is all of that for one body and one moment.
import * as THREE from 'three';
import { POSE, WHO } from '../../shared/patrol/patrol.js';
import { Body, faceOf, speedOf, pistol, STEEL } from './folk.js';
import { thing } from './fleet.js';

const FAR = 150; // m past which nobody is drawn
const _v = new THREE.Vector3(), _w = new THREE.Vector3();
const ease = (a, b, k) => a + (b - a) * Math.min(1, k);
const TALK = { rude: 'gestic_talk_angry_01', nervous: 'gestic_talk_nervous_01', chatty: 'gestic_talk_excited_01', polite: 'gestic_talk_relaxed_01', quiet: 'gestic_talk_neutral_01' };

// p: { kind, f, pose, v, gun, talk 0..1, talking, car, seat, parked, asked, giving, window, tense, held, hurt, drunk, mood, aim: [yaw, pitch] off the way they face, id }
export function settle(b, p, dt, time, far = false, mine = false) {
  if (!b.ready) return;
  const g = p.f ? 'f_' : 'm_', id = p.id || 0, v = p.v || 0, P = p.pose, officer = p.kind === WHO.OFFICER, moving = v > 0.25 && !p.car && P !== POSE.DOWN, talk = p.talk || 0, low = P === POSE.COVER || P === POSE.KNEEL;
  // ---- the move under it all
  let m, rate = 1;
  if (p.car) m = p.asked && talk < 0.2 ? g + 'sit_chair_idle_neutral_01' : p.parked && !officer && ['nervous', 'rude'].includes(p.mood) ? g + 'sit_chair_idle_nervous_01' : p.parked && id % 3 === 0 ? g + 'sit_chair_idle_look_around' : g + 'sit_chair_breathe_01';
  else if (moving) {
    m = p.hurt ? (v > 1.8 ? 'm_run_injured' : 'm_walk_bruised') : p.drunk && v < 2 ? 'm_walk_drunk' : v > 4.4 ? 'm_run_fast_01' : v > 2.2 ? g + 'run_neutral' : v > 1.45 ? g + 'walk_fast_01' : g + 'walk_neutral_01';
    rate = Math.min(1.9, Math.max(0.55, v / speedOf(m)));
  } else if (P === POSE.DANCE) m = id % 2 ? 'm_dancing_cool' : 'm_dancing_neutral';
  else if (low) m = 'm_crouch_idle';
  else if (P === POSE.WRITE) m = 'm_documents_note';
  else if (P === POSE.DOWN || p.gun || P === POSE.HANDS || P === POSE.CUFFED) m = p.gun || P === POSE.DOWN ? g + 'idle_neutral_01' : g + 'idle_nervous_01';
  else if (p.phone) m = p.phone > 1 ? 'm_cell_phone_textmessage' : g + 'cell_phone_talk_01';
  else if (p.talking) m = p.drunk ? 'm_drunk_gestic_01' : officer ? g + (p.tense ? 'gestic_talk_angry_01' : id % 2 ? 'gestic_talk_neutral_01' : 'gestic_talk_relaxed_01') : g + (TALK[p.mood] || TALK.quiet);
  else if (p.drunk) m = 'm_idle_drunk_01';
  else m = officer && p.window ? g + 'gestic_listen_neutral_01' : !officer && p.mood === 'nervous' ? g + 'idle_nervous_01' : g + (['idle_neutral_01', 'idle_neutral_04', 'idle_breathe_01', 'idle_waiting_01'][id % 4]);
  b.play(m, moving ? 0.22 : 0.35, rate);
  if (!b.move) b.play('m_idle_neutral_01');
  b.sample(dt);
  b.chain();
  const k = dt * 8;
  // ---- the trunk
  const aim = p.gun && (P === POSE.AIM || (p.car && p.aimAt) || (P === POSE.STAND && p.aimAt)) ? 1 : 0, yaw = aim ? THREE.MathUtils.clamp(p.aim?.[0] || 0, -2.2, 2.2) : 0, pitch = aim ? p.aim?.[1] || 0 : 0;
  b.aimK = ease(b.aimK || 0, aim, dt * 7);
  b.aimY = ease(b.aimY || 0, yaw, dt * 9);
  b.lean = ease(b.lean || 0, p.window && !p.gun && !moving ? 1 : 0, dt * 3);
  if (b.aimK > 0.01) b.bend('Spine1', -0.06 * b.aimK + 0.4 * pitch * b.aimK, b.aimY * 0.5 * b.aimK);
  if (b.lean > 0.01) b.bend('Spine1', -0.2 * b.lean, 0);
  if (p.held && !moving && P !== POSE.DOWN && !p.car) b.bend('Spine1', -0.16, 0);
  // (a hit goes through them)
  b.kick = Math.max(0, b.kick - dt * 3.2);
  if (b.kick > 0) b.bend('Spine', 0.5 * b.kick * b.blow.y, 0.5 * b.kick * b.blow.x);
  // ---- where they look, off the way they face
  const to = p.car && p.asked ? [0.95, 0.12] : p.gaze || [0.18 * Math.sin(time * 0.35 + id), 0];
  b.look[0] = ease(b.look[0], THREE.MathUtils.clamp((aim ? yaw * 0.5 : to[0]), -1.15, 1.15), dt * 4);
  b.look[1] = ease(b.look[1], aim ? pitch * 0.6 : to[1] - (P === POSE.WRITE ? 0.1 : 0), dt * 4);
  if (p.car && b.look[0] > 0.3) b.bend('Spine1', 0, 0.25 * b.look[0]);
  if (Math.abs(b.look[0]) + Math.abs(b.look[1]) > 0.01) b.bend('Neck', b.look[1] * 0.4, b.look[0] * 0.35), b.bend('Head', b.look[1] * 0.6 + 0.035 * talk * Math.sin(time * 5.3 + id), b.look[0] * 0.5 + 0.06 * talk * Math.sin(time * 1.9 + id));
  // ---- the arms, where they are at something
  const S = b.at('Spine2', _v), H = b.at('Pelvis', _w).y, sy = S.y, sx = S.x, sz = S.z, A = [];
  // [side, x, y, z, how closed, fingers, palm]
  if (P === POSE.DOWN) A.push(null, null);
  else if (P === POSE.CUFFED || (p.held && p.car)) for (const s of [0, 1]) A[s] = [sx + (s ? 0.055 : -0.055), H + 0.05, b.at('Pelvis', _w).z + 0.16, 0.5, [s ? -0.5 : 0.5, -0.8, 0.1], [0, 0.1, 1]];
  else if (P === POSE.HANDS || (P === POSE.KNEEL && !officer && p.kind !== WHO.MEDIC && !p.gun)) for (const s of [0, 1]) A[s] = P === POSE.KNEEL ? [sx + (s ? 0.13 : -0.13), sy + 0.27, sz + 0.06, 0.2, [s ? -0.8 : 0.8, 0.5, 0], [0, -0.3, -1]] : [sx + (s ? 0.36 : -0.36), sy + 0.36 + 0.01 * Math.sin(time * 6 + s), sz - 0.16, 0, [s ? 0.12 : -0.12, 1, 0], [0, 0, -1]];
  else if (p.gun && b.aimK > 0.02 || (p.gun && (low || moving || P === POSE.STAND))) {
    // both hands on it: out in front to aim, close and low to move or wait
    const a = b.aimK, y = b.aimY, r = 0.24 + 0.27 * a, one = p.hurt === 2 || (p.car && Math.abs(y) > 0.7), fx = -Math.sin(y), fz = -Math.cos(y), up = p.car ? 0.13 : 0.2, py = Math.sin(pitch) * r;
    const gx = sx + fx * r, gz = sz + fz * r, gy = sy - 0.16 + (0.16 + up) * a + py + 0.03 * (b.recoil_ || 0), dir = [fx, a > 0.5 ? Math.tan(pitch) + 0.25 * (b.recoil_ || 0) : -0.75, fz];
    A[1] = [gx + fz * -0.015, gy, gz - fx * -0.015, 0.75, dir, [fz, 0, -fx]];
    if (!one) A[0] = [gx + fz * 0.035 + fx * 0.02, gy - 0.02, gz - fx * 0.035 + fz * 0.02, 0.8, [fx + fz * -0.35 * -1, dir[1] - 0.2, fz + fx * 0.35 * -1], [-fz, 0, fx]];
  } else if (p.kind === WHO.MEDIC && P === POSE.KNEEL) for (const s of [0, 1]) A[s] = [sx + (s ? 0.12 : -0.12), 0.3 + 0.04 * Math.sin(time * 7 + s), sz - 0.42, 0.3, [0, -0.6, -1], [0, -1, 0]];
  else if (p.car && P === POSE.DRIVE) {
    const w = p.parked ? 0.02 : 0.05 * Math.sin(time * 0.7 + id);
    if (p.giving) A[0] = [sx - 0.42, sy + 0.02, sz - 0.12, 0.45, [-1, 0.1, -0.2], [0, -1, 0]];
    else if (p.steady) A[0] = [sx - 0.17, sy - 0.03, sz - 0.43, 0.8, [0.2, 0.75, -0.6], [0.9, 0, -0.3]];
    else if (!(talk > 0.3)) A[0] = [sx - 0.17, sy - 0.05 + w, sz - 0.42, 0.8, [0.2, 0.75, -0.6], [0.9, 0, -0.3]];
    if (p.steady || !(p.parked && talk > 0.2)) A[1] = [sx + 0.17, sy - 0.05 - w, sz - 0.42, 0.8, [-0.2, 0.75, -0.6], [-0.9, 0, -0.3]];
  } else if (officer && P === POSE.STAND && !moving && !p.talking) {
    // (the off hand on the belt; the other by the holster, for whoever is on edge)
    A[0] = [sx - 0.21, H + 0.09, sz - 0.07, 0.4, [0.7, -0.6, -0.35], [0.4, 0, 1]];
    if (p.taking) A[1] = [sx + 0.05, sy - 0.02, sz - 0.5, 0.3, [0, 0.05, -1], [-0.5, 0.8, 0]];
    else if (p.tense || p.touch) A[1] = [sx + 0.23, H + 0.02, sz + 0.02, 0.35, [0.1, -1, -0.1], [-1, 0, 0]];
  }
  // (a punch: out, and back)
  if (b.punch > 0) {
    b.punch = Math.max(0, b.punch - dt * 2.6);
    const e = Math.sin(Math.min(1, (1 - b.punch) * 1.25) * Math.PI);
    A[1] = [sx + 0.12 - 0.1 * e, sy + 0.08 + 0.05 * e, sz - 0.2 - 0.42 * e, 1, [0, 0.1, -1], [0, -1, 0]];
    A[0] = [sx - 0.16, sy + 0.1, sz - 0.22, 1, [0.3, 0.8, -0.5], [1, 0, 0]];
  }
  for (const s of [0, 1]) {
    const a = A[s], was = b.want?.[s];
    b.reach[s] = ease(b.reach[s], a ? 1 : 0, dt * (b.punch > 0 ? 22 : P === POSE.HANDS || p.gun ? 9 : 5));
    if (a) {
      if (b.reach[s] < 0.05 || !was) b.goal[s].set(a[0], a[1], a[2]);
      else b.goal[s].lerp(_w.set(a[0], a[1], a[2]), Math.min(1, dt * (b.punch > 0 ? 34 : 16)));
      (b.want ||= [])[s] = a;
    }
    const w = b.reach[s], q = a || was;
    if (w < 0.02 || !q) continue;
    b.arm(s, b.goal[s].x, b.goal[s].y, b.goal[s].z, w, P === POSE.HANDS || (P === POSE.KNEEL && !p.gun) ? _w.set(s ? 1 : -1, -0.3, 0.1) : P === POSE.CUFFED || p.held ? _w.set(s ? 1 : -1, 0.1, 0.6) : p.gun ? _w.set(s ? 0.5 : -0.5, -1, 0) : null);
    b.wrist(s, ...q[4], ...q[5], w);
    if (!far && q[3]) b.fist(s, q[3] * w);
  }
  b.recoil_ = Math.max(0, (b.recoil_ || 0) - dt * 7);
  // ---- the jaw
  b.jaw = ease(b.jaw, p.talking ? 0.1 + 0.13 * Math.abs(Math.sin(time * 11 + id)) * (0.6 + 0.4 * Math.sin(time * 3.7)) : 0, dt * 18);
  if (!far && b.jaw > 0.005) b.bend('MJaw', b.jaw * -1, 0);
  // ---- over they go
  const down = P === POSE.DOWN ? 1 : 0;
  b.fell = down ? Math.min(1, p.fellT > 5 ? 1 : b.fell + dt * 1.5) : 0;
  if (b.fell > 0) {
    const e = b.fell * b.fell, back = id % 3 ? 1 : -1, y0 = b.at('Pelvis', _w).y;
    for (const s of [0, 1]) b.arm(s, sx + (s ? 1 : -1) * (0.2 + 0.32 * e), sy - 0.2 + 0.25 * e * (s ^ (id & 1) ? 1 : 0), sz - 0.1 * back, p.held ? 0 : e);
    if (p.held) for (const s of [0, 1]) b.arm(s, sx + (s ? 0.05 : -0.05), H + 0.05, sz + 0.17, e);
    b.turn(5, new THREE.Quaternion().setFromAxisAngle(_v.set(0, 1, 0), 0.6 * e * (id & 1 ? 1 : -1)));
    const Q = new THREE.Quaternion().setFromEuler(new THREE.Euler((p.held ? -1 : back) * 1.5 * e, 0.4 * e * ((id % 5) - 2) * 0.5, 0, 'YXZ'));
    b.turn(0, Q);
    const drop = (y0 - 0.13) * Math.sin((e * Math.PI) / 2);
    for (let i = 1; i < b.gp.length; i += 3) b.gp[i] -= drop;
  }
  b.hold(P === POSE.DOWN ? null : p.gun ? 'pistol' : P === POSE.WRITE ? 'pad' : p.giving || p.card ? 'card' : null);
  b.wear('mask', !!p.mask && !p.held);
  b.wear('cuffs', !!p.held);
  b.left = !!p.giving;
  b.put(far, mine);
}

export class People {
  constructor(scene, game) {
    this.scene = scene;
    this.g = game;
    this.list = new Map(); // id -> { kind, look, f, name, unit, body, ... }
  }
  add([id, kind, look, f, name, unit, mood, mask]) {
    if (!this.list.has(id)) this.list.set(id, { id, kind, look, f, name, unit, mask, mood: ['polite', 'nervous', 'chatty', 'rude', 'quiet'][mood] || '', body: null, v: 0, px: NaN, talk: 0, face: faceOf(kind, look, f) });
  }
  drop(id) {
    const p = this.list.get(id);
    if (!p) return;
    p.body?.dispose();
    this.list.delete(id);
  }
  // p has been hit, from over there
  struck(p, from) {
    if (!p?.body?.ready) return;
    const a = Math.atan2(-(from.x - p.x), -(from.z - p.z)) - p.yaw;
    p.body.kick = 1;
    p.body.blow.set(Math.sin(a) + 0.3 * (Math.random() - 0.5), Math.cos(a));
  }
  fire(p) {
    if (p?.body) p.body.recoil_ = 1;
  }
  muzzle(p, v) {
    return p?.body?.ready ? p.body.muzzle(v) : v.set(p.x, p.y + 1.4, p.z);
  }
  // p.x .. are where they are now. eye: seen from; own: whose body cam it is
  update(dt, eye, own, time) {
    for (const p of this.list.values()) {
      const d = p.on ? Math.hypot(p.x - eye.x, p.y - eye.y, p.z - eye.z) : 999, mine = p.id === own, see = mine || (d < FAR && !(p.car && !p.seen));
      if (!see) {
        if (p.body) p.body.object.visible = false;
        p.px = NaN;
        continue;
      }
      const b = (p.body ||= new Body(this.scene, p.face)), o = b.object;
      o.visible = true;
      const v = Number.isFinite(p.px) && dt > 0 ? Math.hypot(p.x - p.px, p.z - p.pz) / dt : 0;
      p.v = ease(p.v, Math.min(8, v), dt * 9);
      if (p.car || p.pose === POSE.DOWN) p.v = 0;
      (p.px = p.x), (p.pz = p.z);
      p.talk = ease(p.talk, p.talking ? 1 : 0, dt * 7);
      o.position.set(p.x, p.y, p.z);
      o.rotation.y = p.yaw;
      // (far off, not every frame)
      p.wait = (p.wait || 0) + dt;
      if (d > 45 && p.wait < 0.07) continue;
      settle(b, p, p.wait, time, d > 26, mine);
      p.wait = 0;
      if (p.car && b.ready) {
        // the hips on the seat
        b.at('Pelvis', _v).applyAxisAngle(_w.set(0, 1, 0), p.yaw);
        o.position.set(p.x - _v.x, p.y + p.seatY - _v.y, p.z - _v.z);
      }
    }
  }
  // what lies about (state.things)
  lie(list) {
    const now = new Set();
    this.lying ||= new Map();
    for (const [id, k, x, y, z, yaw] of list || []) {
      now.add(id);
      if (this.lying.has(id)) continue;
      const g = new THREE.Group();
      g.position.set(x, this.g.world.arena.level + y, z);
      g.rotation.y = yaw;
      this.scene.add(g);
      this.lying.set(id, g);
      if (k === 'gun') g.add(new THREE.Mesh(pistol(), STEEL).rotateX(Math.PI / 2));
      else thing(k).then((l) => l?.forEach((p) => g.add(k === 'bag' ? new THREE.Mesh(p.geometry, p.material).rotateX(-Math.PI / 2) : new THREE.Mesh(p.geometry, p.material))));
    }
    for (const [id, g] of this.lying) if (!now.has(id)) this.scene.remove(g), this.lying.delete(id);
  }
  dispose() {
    this.lie([]);
    for (const id of [...this.list.keys()]) this.drop(id);
  }
}

// The bomb of Search and Destroy, and the cutters it is undone with. The bomb is a hard case with its lid on a hinge: two wrapped charges side by
// side on the left, three wires over them from the terminals at the back to the caps in front, and on the right the timer - a display, a keypad and a
// switch under a red guard. All of it at real size, in metres: x to the right, y up out of the case, z toward whoever kneels at it.
//
// Used in the hands (bombhands.js: every part moves) and on the ground (client/game/bomb.js).
import * as THREE from 'three';
import { WR } from './charTextures.js';
import { MeshBuilder, getPropMaterial, getViewWeaponMaterial } from './skinning.js';

export const CASE = { W: 0.3, H: 0.078, D: 0.212, T: 0.006, FLOOR: 0.034 /* the plate inside */, LID: 0.026 };
export const KEYS = { x: 0.0515, z: -0.026, px: 0.0225, pz: 0.0205, w: 0.0175, d: 0.0155, y: 0.05 };
// where key k (0-11) is, its top
export const keyAt = (k) => [KEYS.x + (k % 3) * KEYS.px, KEYS.y, KEYS.z + Math.floor(k / 3) * KEYS.pz];
export const OPEN = 2.3; // rad: how far the lid goes back
export const GUARD = { x: 0.129, z: 0.052, y: 0.044 };
export const WIRES = [
  { x: -0.018, color: 0x2f62c8 },
  { x: -0.052, color: 0xd9b021 },
  { x: -0.086, color: 0xc42a1e },
];
const BACK = -0.074, FRONT = 0.066, LOW = 0.052, ARCH = 0.03;

const mat = {
  shell: { region: WR.POLYMER, color: [1.35, 1.45, 0.95], mottle: 0.06 },
  rib: { region: WR.POLYMER, color: [1.05, 1.12, 0.74], mottle: 0.05 },
  plate: { region: WR.GUNMETAL, color: [0.62, 0.62, 0.64], mottle: 0.04 },
  steel: { region: WR.STEEL, color: [0.9, 0.9, 0.93], mottle: 0.05 },
  wrap: { region: WR.TAPE, color: [0.92, 0.78, 0.5], mottle: 0.07 },
  tape: { region: WR.TAPE, color: [0.24, 0.24, 0.26], mottle: 0.05 },
  key: { region: WR.PLAIN, color: 0x9aa0a4, mottle: 0.03 },
  dark: { region: WR.PLAIN, color: 0x121416, mottle: 0.02 },
  foam: { region: WR.PLAIN, color: 0x3a3f42, mottle: 0.09 },
  red: { region: WR.PLAIN, color: 0xa81f16, mottle: 0.05 },
  grip: { region: WR.PLAIN, color: 0xb33a12, mottle: 0.04 },
  brass: { region: WR.STEEL, color: [1.05, 0.78, 0.35], mottle: 0.04 },
};
const build = (fn) => {
  const mb = new MeshBuilder({ skinned: false, atlas: 'weapon' });
  fn(mb);
  return mb.build().geometry;
};
const boxR = (mb, x0, x1, y0, y1, z0, z1, o) => mb.box(0, [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], [x1 - x0, y1 - y0, z1 - z0], o);

let G = null;
function shapes() {
  if (G) return G;
  const { W, H, D, T, FLOOR, LID } = CASE, X = W / 2, Z = D / 2;
  G = {};
  G.body = build((mb) => {
    boxR(mb, -X, X, 0, T, -Z, Z, { ...mat.shell, round: 0.004 });
    for (const s of [-1, 1]) {
      boxR(mb, s < 0 ? -X : X - T, s < 0 ? -X + T : X, 0, H, -Z, Z, { ...mat.shell, round: 0.003 });
      boxR(mb, -X, X, 0, H, s < 0 ? -Z : Z - T, s < 0 ? -Z + T : Z, { ...mat.shell, round: 0.003 });
      // ribs down its sides, and the corners' caps
      for (const z of [-0.06, 0, 0.06]) boxR(mb, s * (X + 0.0018) - 0.0022, s * (X + 0.0018) + 0.0022, 0.008, H - 0.012, z - 0.008, z + 0.008, { ...mat.rib, round: 0.002 });
      for (const e of [-1, 1]) boxR(mb, s * (X - 0.004) - 0.008, s * (X - 0.004) + 0.008, 0.001, 0.02, e * (Z - 0.004) - 0.008, e * (Z - 0.004) + 0.008, { ...mat.dark, round: 0.004 });
    }
    for (const x of [-0.1, 0.1]) boxR(mb, x - 0.017, x + 0.017, H - 0.03, H - 0.004, Z, Z + 0.004, { ...mat.steel, round: 0.002 }); // (the catches' plates)
    // the hinge
    mb.seg(0, [-0.12, H, -Z - 0.002], [0.12, H, -Z - 0.002], 0.0045, 0.0045, { ...mat.steel, rs: 10, caps: 1 });
    // the plate, the charges in their wrapping, what holds them down
    boxR(mb, -X + T, X - T, FLOOR - 0.004, FLOOR, -Z + T, Z - T, { ...mat.plate });
    for (const x of [-0.108, -0.045]) {
      boxR(mb, x - 0.0295, x + 0.0295, FLOOR, FLOOR + 0.0125, -0.058, 0.05, { ...mat.wrap, round: 0.005 });
      boxR(mb, x - 0.0302, x + 0.0302, FLOOR, FLOOR + 0.0133, -0.028, -0.014, mat.tape);
      boxR(mb, x - 0.0302, x + 0.0302, FLOOR, FLOOR + 0.0133, 0.016, 0.03, mat.tape);
    }
    // the wires' terminals behind, the caps before
    boxR(mb, -0.105, 0.002, FLOOR, FLOOR + 0.016, -0.089, -0.068, { ...mat.dark, round: 0.002 });
    for (const w of WIRES) {
      mb.seg(0, [w.x, FLOOR + 0.014, BACK - 0.005], [w.x, FLOOR + 0.02, BACK - 0.005], 0.0042, 0.0042, { ...mat.brass, rs: 8, caps: 1 });
      mb.seg(0, [w.x, FLOOR + 0.006, FRONT + 0.016], [w.x, FLOOR + 0.0155, FRONT - 0.003], 0.0048, 0.0042, { ...mat.steel, rs: 10, caps: 1 });
    }
    // the timer: its housing, the display's frame, the keypad's bed
    boxR(mb, 0.012, X - T - 0.002, FLOOR, FLOOR + 0.0095, -0.094, 0.092, { ...mat.dark, round: 0.003 });
    boxR(mb, 0.024, 0.133, FLOOR + 0.0095, FLOOR + 0.0135, -0.086, -0.0425, { ...mat.plate, round: 0.002 });
    boxR(mb, GUARD.x - 0.0115, GUARD.x + 0.0115, FLOOR + 0.0095, FLOOR + 0.0112, GUARD.z - 0.026, GUARD.z + 0.026, mat.steel);
    mb.seg(0, [GUARD.x, FLOOR + 0.0105, GUARD.z], [GUARD.x, FLOOR + 0.0135, GUARD.z], 0.0058, 0.0052, { ...mat.steel, rs: 12, caps: 1 });
  });
  // the lid: about its hinge
  G.lid = build((mb) => {
    boxR(mb, -X, X, LID - T, LID, 0, D, { ...mat.shell, round: 0.004 });
    for (const s of [-1, 1]) boxR(mb, s < 0 ? -X : X - T, s < 0 ? -X + T : X, 0, LID, 0, D, { ...mat.shell, round: 0.003 });
    boxR(mb, -X, X, 0, LID, 0, T, { ...mat.shell, round: 0.003 });
    boxR(mb, -X, X, 0, LID, D - T, D, { ...mat.shell, round: 0.003 });
    for (const x of [-0.09, -0.03, 0.03, 0.09]) boxR(mb, x - 0.011, x + 0.011, LID, LID + 0.0026, 0.018, D - 0.018, { ...mat.rib, round: 0.0012 });
    boxR(mb, -X + T + 0.002, X - T - 0.002, LID - T - 0.008, LID - T, 0.01, D - 0.01, { ...mat.foam, round: 0.002 });
    // (a pocket across it, and a strap)
    boxR(mb, -X + 0.02, -0.01, LID - T - 0.0125, LID - T - 0.0075, 0.118, D - 0.022, { ...mat.rib, round: 0.002 });
    for (const x of [-0.115, -0.04]) boxR(mb, x - 0.006, x + 0.006, LID - T - 0.0137, LID - T - 0.0075, 0.112, D - 0.05, { ...mat.dark, round: 0.001 });
    for (const x of [-0.1, 0.1]) boxR(mb, x - 0.012, x + 0.012, -0.016, 0.014, D, D + 0.0042, { ...mat.steel, round: 0.002 });
  });
  G.key = build((mb) => boxR(mb, -KEYS.w / 2, KEYS.w / 2, -0.0062, 0, -KEYS.d / 2, KEYS.d / 2, { ...mat.key, round: 0.0018 }));
  G.guard = build((mb) => {
    boxR(mb, -0.0105, 0.0105, 0.018, 0.0205, 0, 0.041, { ...mat.red, round: 0.0012 });
    for (const s of [-1, 1]) boxR(mb, s * 0.0092 - 0.0013, s * 0.0092 + 0.0013, 0, 0.0195, 0, 0.041, { ...mat.red, round: 0.0008 });
    boxR(mb, -0.0105, 0.0105, 0.0015, 0.0205, 0.0385, 0.041, { ...mat.red, round: 0.0008 });
  });
  G.toggle = build((mb) => mb.seg(0, [0, 0, 0], [0, 0.0135, 0], 0.0019, 0.0031, { ...mat.steel, rs: 10, caps: 2 }));
  // the cutters, a half each: pivot at the origin, jaws to -Z, handles to +Z, opening in the plane of X and Z
  const half = (s) =>
    build((mb) => {
      // the jaw: a wedge to a point, its edge on the middle line
      mb.box(0, [-s * 0.0042, 0, -0.0125], [0.0084, 0.0075, 0.025], {
        ...mat.steel,
        sgz: 5,
        shape: (p) => {
          const t = Math.max(0, Math.min(1, (0.0125 - p.z) / 0.025));
          const out = (s > 0 ? -p.x : p.x) + 0.0042; // from the edge (0) to the back of the jaw
          p.x = -s * (out * (1 - 0.62 * t) - 0.0042);
          p.y *= (0.25 + 0.75 * Math.min(1, out / 0.006)) * (1 - 0.35 * t);
        },
      });
      mb.seg(0, [0, s > 0 ? 0.0001 : -0.0042, 0], [0, s > 0 ? 0.0042 : -0.0001, 0], 0.0088, 0.0088, { ...mat.steel, rs: 16, caps: 1 });
      // the arm, and the grip dipped on it, bowed out a little
      const at = [[0.0012, 0.004], [0.0088, 0.022], [0.0112, 0.05], [0.0104, 0.082], [0.0078, 0.114]];
      for (let k = 0; k < at.length - 1; k++) mb.seg(0, [s * at[k][0], 0, at[k][1]], [s * at[k + 1][0], 0, at[k + 1][1]], k ? 0.0054 : 0.0042, k ? 0.0054 : 0.005, { ...(k ? mat.grip : mat.steel), rs: 12, caps: 2 });
      if (s > 0) mb.seg(0, [0, 0.004, 0], [0, 0.0058, 0], 0.0036, 0.003, { ...mat.brass, rs: 10, caps: 1 });
    });
  G.cutA = half(1);
  G.cutB = half(-1);
  return G;
}

// a wire, bent as it is asked: a tube through four points, whole or cut in the middle
const RINGS = 18, SIDES = 7, R = 0.0021;
const _c = new THREE.CatmullRomCurve3([0, 1, 2, 3, 4].map(() => new THREE.Vector3()));
const _p = new THREE.Vector3(), _t = new THREE.Vector3(), _n = new THREE.Vector3(), _b = new THREE.Vector3();
const X_AXIS = new THREE.Vector3(1, 0, 0);
class Half {
  constructor(mat) {
    const g = new THREE.BufferGeometry(), n = (RINGS + 1) * SIDES;
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage));
    const ix = [];
    for (let r = 0; r < RINGS; r++) for (let s = 0; s < SIDES; s++) {
      const a = r * SIDES + s, b = r * SIDES + ((s + 1) % SIDES);
      ix.push(a, a + SIDES, b, b, a + SIDES, b + SIDES);
    }
    g.setIndex(ix);
    this.mesh = new THREE.Mesh(g, mat);
    this.mesh.frustumCulled = false;
  }
  through(pts) {
    pts.forEach((p, k) => _c.points[k].set(...p));
    const P = this.mesh.geometry.attributes.position.array, N = this.mesh.geometry.attributes.normal.array;
    for (let r = 0; r <= RINGS; r++) {
      const u = r / RINGS;
      _c.getPoint(u, _p);
      _c.getTangent(u, _t);
      _b.crossVectors(_t, X_AXIS).normalize();
      _n.crossVectors(_b, _t).normalize();
      for (let s = 0; s < SIDES; s++) {
        const a = (s / SIDES) * Math.PI * 2, k = (r * SIDES + s) * 3, c = Math.cos(a), d = Math.sin(a);
        for (const [i, e] of [[0, 'x'], [1, 'y'], [2, 'z']]) {
          N[k + i] = _n[e] * c + _b[e] * d;
          P[k + i] = _p[e] + N[k + i] * R;
        }
      }
    }
    this.mesh.geometry.attributes.position.needsUpdate = this.mesh.geometry.attributes.normal.needsUpdate = true;
  }
}
export const wireTop = (k, lift = 0) => [WIRES[k].x, LOW + ARCH + lift * 0.03, 0];
class Wire {
  constructor(k, view) {
    this.k = k;
    const m = view ? new THREE.MeshLambertMaterial({ color: WIRES[k].color }) : new THREE.MeshLambertMaterial({ color: WIRES[k].color });
    this.a = new Half(m);
    this.b = new Half(m);
    this.set(0, 0);
  }
  // lift: pulled up out of the way (0-1); cut: 0 whole, up to 1 its ends sprung apart
  set(lift, cut) {
    const x = WIRES[this.k].x, top = LOW + ARCH + lift * 0.03;
    if (this.l === lift && this.c === cut) return;
    [this.l, this.c] = [lift, cut];
    const s = cut * (this.k % 2 ? 1 : -1) * 0.012, up = cut * 0.012, gap = cut * 0.018;
    this.a.through([[x, LOW, BACK - 0.004], [x, LOW + 0.012, BACK - 0.001], [x, top - 0.011 + up * 0.4, -0.045], [x + s * 0.4, top - 0.0025 + up, -0.018 - gap * 0.5], [x + s, top + up * 0.6, -0.0002 - gap]]);
    this.b.through([[x - s, top + up * 0.4, 0.0002 + gap], [x - s * 0.4, top - 0.0025 + up, 0.016 + gap * 0.5], [x, top - 0.011 + up * 0.3, 0.038], [x, LOW + 0.012, FRONT - 0.004], [x, LOW - 0.003, FRONT + 0.001]]);
  }
}

// the display: what it says, drawn in lit bars
const SEG = { 0: 'abcdef', 1: 'bc', 2: 'abged', 3: 'abgcd', 4: 'fgbc', 5: 'afgcd', 6: 'afgedc', 7: 'abc', 8: 'abcdefg', 9: 'abcdfg', '-': 'g', ' ': '' };
class Display {
  constructor() {
    this.cv = document.createElement('canvas');
    this.cv.width = 256;
    this.cv.height = 96;
    this.tex = new THREE.CanvasTexture(this.cv);
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(0.1, 0.0375), new THREE.MeshBasicMaterial({ map: this.tex, fog: false, toneMapped: false }));
    this.mesh.rotation.x = -Math.PI / 2;
    this.mesh.position.set(0.0785, CASE.FLOOR + 0.0139, -0.0642);
    this.say('----', '#3dff7a');
  }
  say(text, color) {
    const key = text + color;
    if (key === this.key) return;
    this.key = key;
    const g = this.cv.getContext('2d');
    g.fillStyle = '#070b09';
    g.fillRect(0, 0, 256, 96);
    let x = 22;
    for (const ch of text) {
      if (ch === ':') {
        g.fillStyle = color;
        g.fillRect(x - 5, 32, 8, 8), g.fillRect(x - 5, 58, 8, 8);
        x += 14;
        continue;
      }
      const w = 34, h = 32, t = 7, on = SEG[ch] ?? '';
      const bar = (id, bx, by, bw, bh) => {
        g.globalAlpha = on.includes(id) ? 1 : 0.07;
        g.fillStyle = color;
        g.fillRect(x + bx, 14 + by, bw, bh);
      };
      bar('a', t, 0, w - 2 * t, t), bar('g', t, h - t / 2, w - 2 * t, t), bar('d', t, 2 * h - t, w - 2 * t, t);
      bar('f', 0, t, t, h - t - 2), bar('b', w - t, t, t, h - t - 2), bar('e', 0, h + 3, t, h - t - 5), bar('c', w - t, h + 3, t, h - t - 5);
      g.globalAlpha = 1;
      x += 50;
    }
    this.tex.needsUpdate = true;
  }
}

// the card in the lid: how it is wired, and what not to do
let cardTex = null;
function card() {
  if (cardTex) return cardTex;
  const cv = document.createElement('canvas');
  cv.width = 512;
  cv.height = 384;
  const g = cv.getContext('2d');
  g.fillStyle = '#c9c4ae';
  g.fillRect(0, 0, 512, 384);
  g.fillStyle = '#b3271c';
  g.fillRect(0, 0, 512, 62);
  g.fillStyle = '#f2eee0';
  g.font = '700 34px Arial Narrow, Arial, sans-serif';
  g.fillText('DEMOLITION CHARGE  D-40', 20, 44, 470);
  g.strokeStyle = g.fillStyle = '#25262a';
  g.lineWidth = 5;
  g.strokeRect(26, 92, 130, 200);
  g.strokeRect(44, 112, 94, 66), g.strokeRect(44, 200, 94, 66);
  g.strokeRect(330, 92, 156, 200);
  g.strokeRect(350, 110, 116, 40);
  for (let i = 0; i < 9; i++) g.strokeRect(362 + (i % 3) * 34, 170 + Math.floor(i / 3) * 34, 22, 22);
  [['#2f62c8', 120], ['#caa11c', 180], ['#c42a1e', 240]].forEach(([c, y]) => {
    g.strokeStyle = c;
    g.beginPath();
    g.moveTo(156, y), g.bezierCurveTo(220, y - 34, 270, y + 34, 330, y);
    g.stroke();
  });
  g.fillStyle = '#25262a';
  g.font = '400 25px Arial Narrow, Arial, sans-serif';
  g.fillText('1  CODE    2  GUARD UP    3  SWITCH    TIMER 40 S', 26, 334, 460);
  g.fillText('CUT BLUE, YELLOW, RED. IN THAT ORDER.', 26, 366, 460);
  cardTex = new THREE.CanvasTexture(cv);
  cardTex.colorSpace = THREE.SRGBColorSpace;
  cardTex.anisotropy = 4;
  return cardTex;
}

/** The whole bomb. view: for the hands (their light), else for the world */
export class BombKit {
  constructor(view = false) {
    const g = shapes(), m = view ? getViewWeaponMaterial() : getPropMaterial();
    const add = (geo, parent) => {
      const o = new THREE.Mesh(geo, m);
      o.frustumCulled = false;
      parent.add(o);
      return o;
    };
    this.root = new THREE.Group();
    this.body = add(g.body, this.root);
    this.hinge = new THREE.Group();
    this.hinge.position.set(0, CASE.H, -CASE.D / 2);
    this.root.add(this.hinge);
    add(g.lid, this.hinge);
    const c = new THREE.Mesh(new THREE.PlaneGeometry(0.125, 0.094), new THREE.MeshLambertMaterial({ map: card() }));
    c.rotation.set(Math.PI / 2, 0, 0);
    c.scale.y = 1;
    c.position.set(0.066, CASE.LID - CASE.T - 0.0086, 0.106);
    c.frustumCulled = false;
    this.hinge.add(c);
    this.card = c;
    this.keys = Array.from({ length: 12 }, (_, k) => {
      const o = add(g.key, this.root);
      o.position.set(...keyAt(k));
      return o;
    });
    this.guard = add(g.guard, this.root);
    this.guard.position.set(GUARD.x, GUARD.y, GUARD.z - 0.024);
    this.toggle = add(g.toggle, this.root);
    this.toggle.position.set(GUARD.x, GUARD.y + 0.003, GUARD.z);
    this.wires = WIRES.map((_, k) => {
      const w = new Wire(k, view);
      this.root.add(w.a.mesh, w.b.mesh);
      return w;
    });
    this.display = new Display();
    this.root.add(this.display.mesh);
    this.led = new THREE.Mesh(new THREE.SphereGeometry(0.0034, 10, 6), new THREE.MeshBasicMaterial({ color: 0x330806, fog: false }));
    this.led.position.set(0.03, CASE.FLOOR + 0.0105, 0.075);
    this.root.add(this.led);
    this.set({});
  }
  /** lid: 0 shut, 1 open; guard, toggle: 0-1; pressed: a key's number and how far (0-1); lift, cut: a number for each wire */
  set({ lid = 0, guard = 0, toggle = 0, pressed = -1, press = 0, lift = [0, 0, 0], cut = [0, 0, 0], text = '----', color = '#3dff7a', lit = false }) {
    this.hinge.rotation.x = -lid * OPEN;
    this.guard.rotation.x = -guard * 1.75;
    this.toggle.rotation.x = 0.42 - toggle * 0.84;
    this.keys.forEach((k, i) => (k.position.y = KEYS.y - (i === pressed ? press * 0.0032 : 0)));
    this.wires.forEach((w, k) => w.set(lift[k], cut[k]));
    this.display.say(text, color);
    this.led.material.color.setHex(lit ? 0xff2a14 : 0x330806);
  }
  dispose() {
    for (const w of this.wires) w.a.mesh.geometry.dispose(), w.b.mesh.geometry.dispose(), w.a.mesh.material.dispose();
    this.card.geometry.dispose(), this.card.material.dispose();
    this.display.tex.dispose();
    this.display.mesh.material.dispose();
    this.led.material.dispose();
  }
}

/** The cutters: a group about their pivot. open: half the angle between the handles (rad), the handle in the palm staying where it is */
export const CUT_OPEN = 0.17, CUT_SHUT = 0.02;
export class Cutters {
  constructor() {
    const g = shapes(), m = getViewWeaponMaterial();
    this.root = new THREE.Group();
    this.a = new THREE.Mesh(g.cutA, m);
    this.b = new THREE.Mesh(g.cutB, m);
    for (const o of [this.a, this.b]) (o.frustumCulled = false), this.root.add(o);
    this.set(CUT_OPEN);
  }
  set(open) {
    this.a.rotation.y = CUT_OPEN;
    this.b.rotation.y = CUT_OPEN - 2 * open;
  }
}

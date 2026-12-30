// The bomb of Search and Destroy in the native game: three wrapped charges taped side by side, on them a small lit display, a board with its lamp,
// a keypad, ribbon cables round to it and wires from three plugs at the top. Real size, in metres, lying on the ground: x to the right, y up,
// z toward whoever kneels at it. (native/tools/arms.mjs writes it down; native/src/game/arms.cpp puts the hands on it)
import * as THREE from 'three';
import { WR } from './charTextures.js';
import { MeshBuilder } from './skinning.js';

export const PACK = { W: 0.24, D: 0.3, H: 0.056 };
const KEY = { x: 0.002, z: 0.0135, px: 0.0272, pz: 0.0238, w: 0.0185, d: 0.0165, y: 0.0735 };
// where key k (0-11: 1 2 3 4 5 6 7 8 9 * 0 #) is, its top
export const keyAt = (k) => [KEY.x + ((k % 3) - 1) * KEY.px, KEY.y, KEY.z + Math.floor(k / 3) * KEY.pz];
// the display: the right edge of its last letter, its height, the middle of the line, m from one letter to the next
export const LINE = { x: 0.0755, y: 0.0703, z: -0.0935, pitch: 0.0126 };
const LCD = { x0: -0.05, x1: 0.081, z0: -0.107, z1: -0.08 };

const mat = {
  charge: { region: WR.PLAIN, color: [0.285, 0.245, 0.18], mottle: 0.13, mf: 60 },
  fold: { region: WR.PLAIN, color: [0.215, 0.185, 0.135], mottle: 0.1, mf: 60 },
  label: { region: WR.PLAIN, color: [0.62, 0.6, 0.54], mottle: 0.08 },
  ink: { region: WR.PLAIN, color: [0.05, 0.05, 0.05], mottle: 0.02 },
  tape: { region: WR.TAPE, color: [0.62, 0.62, 0.64], mottle: 0.06 },
  board: { region: WR.PLAIN, color: [0.022, 0.115, 0.055], mottle: 0.1, mf: 200 },
  track: { region: WR.STEEL, color: [0.5, 0.62, 0.4], mottle: 0.05 },
  bezel: { region: WR.GUNMETAL, color: [0.42, 0.42, 0.44], mottle: 0.03 },
  black: { region: WR.POLYMER, color: [0.55, 0.55, 0.57], mottle: 0.03 },
  key: { region: WR.PLAIN, color: [0.60, 0.58, 0.52], mottle: 0.05 },
  steel: { region: WR.STEEL, color: [0.95, 0.95, 0.97], mottle: 0.05 },
  red: { region: WR.PLAIN, color: [0.5, 0.035, 0.022], mottle: 0.05 },
  wireBlack: { region: WR.PLAIN, color: [0.016, 0.016, 0.018], mottle: 0.03 },
  yellow: { region: WR.PLAIN, color: [0.62, 0.45, 0.02], mottle: 0.05 },
  blue: { region: WR.PLAIN, color: [0.02, 0.12, 0.36], mottle: 0.05 },
  ribbon: { region: WR.PLAIN, color: [0.46, 0.45, 0.42], mottle: 0.05 },
  off: { region: WR.PLAIN, color: [0.035, 0.045, 0.01], mottle: 0.02 },
  lit: { region: WR.PLAIN, color: [0.62, 0.78, 0.015], mottle: 0.0, glow: 0.95, ao: false },
  lamp: { region: WR.PLAIN, color: [1.0, 0.05, 0.02], mottle: 0.0, glow: 9, ao: false },
  dot: { region: WR.PLAIN, color: [0.012, 0.018, 0.002], mottle: 0.0, ao: false },
};
const build = (fn) => {
  const mb = new MeshBuilder({ skinned: false, atlas: 'weapon' });
  mb.aoStrength = 0.2;
  fn(mb);
  return mb.build().geometry;
};
const boxR = (mb, x0, x1, y0, y1, z0, z1, o) => mb.box(0, [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], [x1 - x0, y1 - y0, z1 - z0], o);

// the letters of the display and of the keys, five dots by seven
const FONT = {
  0: '01110 10001 10011 10101 11001 10001 01110', 1: '00100 01100 00100 00100 00100 00100 01110', 2: '01110 10001 00001 00010 00100 01000 11111', 3: '11111 00010 00100 00010 00001 10001 01110',
  4: '00010 00110 01010 10010 11111 00010 00010', 5: '11111 10000 11110 00001 00001 10001 01110', 6: '00110 01000 10000 11110 10001 10001 01110', 7: '11111 00001 00010 00100 01000 01000 01000',
  8: '01110 10001 10001 01110 10001 10001 01110', 9: '01110 10001 10001 01111 00001 00010 01100', '*': '00000 00100 10101 01110 10101 00100 00000', ':': '00000 01100 01100 00000 01100 01100 00000',
  '-': '00000 00000 00000 11111 00000 00000 00000', '#': '01010 01010 11111 01010 11111 01010 01010',
};
// ch laid flat with its middle at (x, z), w by h: what lies side by side in one piece
function letter(mb, ch, x, y, z, w, h, o, gap = 0.12, thick = 0.0004) {
  const rows = FONT[ch].split(' '), pw = w / 5, ph = h / 7;
  rows.forEach((r, j) => {
    for (let i = 0; i < 5; ) {
      if (r[i] !== '1') { i++; continue; }
      let e = i;
      while (!gap && r[e + 1] === '1') e++;
      const x0 = x - w / 2 + i * pw, x1 = x - w / 2 + (e + 1) * pw, z0 = z - h / 2 + j * ph;
      boxR(mb, x0 + (pw * gap) / 2, x1 - (pw * gap) / 2, y, y + thick, z0 + (ph * gap) / 2, z0 + ph - (ph * gap) / 2, o);
      i = e + 1;
    }
  });
}
const tube = (mb, pts, r, o) => mb.tube(0, pts, r, r, { rs: 7, ts: 26, ...o });

/** { body, lcd, lamp, keys[12], letters { '0': geometry, ... } } */
export function packShapes() {
  const { W, D, H } = PACK, X = W / 2, Z = D / 2;
  const body = build((mb) => {
    // three charges in their wrappers, folded in at both ends
    for (const i of [-1, 0, 1]) {
      const x = i * 0.0797, w = 0.0385;
      boxR(mb, x - w, x + w, 0.001, H, -Z, Z, { ...mat.charge, round: 0.16, sgx: 5, sgy: 4, sgz: 8, noise: 0.0011, nf: 34, nseed: i + 3 });
      for (const s of [-1, 1]) boxR(mb, x - w * 0.82, x + w * 0.82, 0.012, H - 0.012, s * Z - 0.0035, s * Z + 0.0035, { ...mat.fold, round: 0.3, sgx: 3, sgy: 3, sgz: 1 });
    }
    // what is printed on them
    for (const [x, z, w, d] of [[-0.094, 0.052, 0.021, 0.046], [0.098, -0.032, 0.018, 0.05], [0.099, 0.075, 0.018, 0.034]]) {
      boxR(mb, x - w / 2, x + w / 2, H - 0.0007, H + 0.0006, z - d / 2, z + d / 2, mat.label);
      for (let k = 0; k < Math.floor(d / 0.005); k++) boxR(mb, x - w * 0.38, x - w * 0.38 + w * (0.35 + 0.4 * ((k * 7) % 5) / 4), H + 0.0006, H + 0.0009, z - d / 2 + 0.003 + k * 0.005, z - d / 2 + 0.0045 + k * 0.005, mat.ink);
    }
    // two turns of tape round them
    for (const [z, d] of [[-0.0535, 0.036], [0.1235, 0.032]]) {
      boxR(mb, -X - 0.0012, X + 0.0012, H - 0.0006, H + 0.0011, z - d / 2, z + d / 2, { ...mat.tape, sgx: 6 });
      for (const s of [-1, 1]) boxR(mb, s < 0 ? -X - 0.0022 : X + 0.0004, s < 0 ? -X - 0.0004 : X + 0.0022, 0.0005, H + 0.0011, z - d / 2, z + d / 2, mat.tape);
    }
    boxR(mb, -0.052, -0.012, H + 0.0009, H + 0.0019, -0.0722, -0.0365, { ...mat.tape, rot: null }); // (its end, over itself)
    // ---- the display on its board
    boxR(mb, -0.0585, 0.0885, 0.0585, 0.0605, -0.1165, -0.0705, mat.board);
    boxR(mb, -0.0545, 0.0855, 0.0605, 0.0682, -0.1115, -0.0755, { ...mat.bezel, round: 0.06 });
    boxR(mb, LCD.x0 - 0.002, LCD.x1 + 0.002, 0.0676, 0.0692, LCD.z0 - 0.002, LCD.z1 + 0.002, mat.off);
    for (const x of [-0.0563, 0.0865]) for (const z of [-0.1143, -0.0727]) mb.seg(0, [x, 0.0604, z], [x, 0.0618, z], 0.0021, 0.0019, { ...mat.steel, rs: 8, hs: 1 });
    for (let k = 0; k < 16; k++) mb.seg(0, [-0.05 + k * 0.0052, 0.0603, -0.1138], [-0.05 + k * 0.0052, 0.0613, -0.1138], 0.0011, 0.0009, { ...mat.steel, rs: 6, hs: 1 });
    // ---- the other board: a lamp, two capacitors, a chip and what else belongs there
    boxR(mb, -0.0605, 0.0705, 0.0575, 0.0593, -0.0345, -0.0065, mat.board);
    boxR(mb, -0.0412, -0.0292, 0.0593, 0.0622, -0.0268, -0.0152, mat.black); // under the lamp
    mb.lathe(0, [-0.0352, 0.0622, -0.021], [[0, 0], [0.0031, 0], [0.0031, 0.0022], [0.0022, 0.0042], [0, 0.0049]], { region: WR.PLAIN, color: [0.16, 0.012, 0.01], rs: 12 });
    for (const x of [0.012, 0.0285]) {
      mb.lathe(0, [x, 0.0593, -0.02], [[0, 0], [0.0056, 0], [0.0056, 0.0098], [0.0051, 0.0104], [0, 0.0104]], { ...mat.wireBlack, rs: 18, sharp: true });
      mb.lathe(0, [x, 0.0697, -0.02], [[0, 0], [0.0048, 0], [0.0046, 0.0003], [0, 0.0003]], { ...mat.steel, rs: 18 });
      boxR(mb, x + 0.0035, x + 0.0056, 0.0612, 0.0692, -0.0225, -0.0175, mat.label);
    }
    boxR(mb, -0.021, 0.0005, 0.0593, 0.0625, -0.0245, -0.0165, mat.wireBlack);
    for (let k = 0; k < 6; k++) for (const s of [-1, 1]) boxR(mb, -0.0195 + k * 0.0034, -0.0183 + k * 0.0034, 0.0593, 0.0606, -0.0205 + s * 0.0052 - 0.0012, -0.0205 + s * 0.0052 + 0.0012, mat.steel);
    boxR(mb, 0.041, 0.0535, 0.0593, 0.0665, -0.0285, -0.0125, { ...mat.blue, round: 0.05 }); // the block the wires are screwed into
    for (const z of [-0.0245, -0.0165]) mb.seg(0, [0.0472, 0.0663, z], [0.0472, 0.0672, z], 0.0022, 0.002, { ...mat.steel, rs: 8, hs: 1 });
    for (const [x, z, w, d, m] of [[-0.05, -0.029, 0.006, 0.0022, mat.label], [-0.05, -0.0235, 0.006, 0.0022, mat.red], [0.0615, -0.0285, 0.005, 0.0022, mat.label], [0.0615, -0.0225, 0.005, 0.0022, mat.yellow], [-0.012, -0.0305, 0.007, 0.0018, mat.track], [0.008, -0.0305, 0.009, 0.0018, mat.track]]) boxR(mb, x - w / 2, x + w / 2, 0.0593, 0.0607, z - d / 2, z + d / 2, m);
    // ---- the keypad: a black plate, a rim, a well for each key
    const kx0 = KEY.x - KEY.px * 1.5 - 0.004, kx1 = KEY.x + KEY.px * 1.5 + 0.004, kz0 = KEY.z - KEY.pz * 0.5 - 0.0045, kz1 = KEY.z + KEY.pz * 3.5 + 0.0045;
    boxR(mb, kx0, kx1, 0.0565, 0.0665, kz0, kz1, { ...mat.black, round: 0.04 });
    boxR(mb, kx0 - 0.003, kx0 + 0.002, 0.0565, 0.0692, kz0 - 0.002, kz1 + 0.002, mat.black); boxR(mb, kx1 - 0.002, kx1 + 0.003, 0.0565, 0.0692, kz0 - 0.002, kz1 + 0.002, mat.black);
    boxR(mb, kx0 - 0.003, kx1 + 0.003, 0.0565, 0.0692, kz0 - 0.003, kz0 + 0.002, mat.black); boxR(mb, kx0 - 0.003, kx1 + 0.003, 0.0565, 0.0692, kz1 - 0.002, kz1 + 0.003, mat.black);
    for (const x of [kx0 - 0.0005, kx1 + 0.0005]) for (const z of [kz0 - 0.0005, kz1 + 0.0005]) mb.seg(0, [x, 0.069, z], [x, 0.0704, z], 0.0026, 0.0023, { ...mat.steel, rs: 8, hs: 1 });
    // ---- the ribbons, from under the board round to the foot of the keypad, one each side
    for (const s of [-1, 1]) for (let k = 0; k < 9; k++) {
      const e = s < 0 ? kx0 : kx1, o = k * 0.00135, far = 0.031 + (s > 0 ? 0.006 : 0) + o * 0.9;
      tube(mb, [[e - s * 0.004, 0.0605, kz0 - 0.012 - o * 0.5], [e + s * 0.012, 0.0635 + k * 0.0001, kz0 - 0.008 - o * 0.6], [e + s * far, 0.0655 + k * 0.0002, kz0 + 0.018], [e + s * (far + 0.002), 0.0652 + k * 0.0002, kz0 + 0.052], [e + s * 0.016, 0.063 + k * 0.0001, kz1 - 0.012 + o * 0.9], [e - s * 0.002, 0.0605, kz1 - 0.0125 + o]], 0.00068, { ...(k === 0 ? mat.red : mat.ribbon), rs: 5, ts: 22 });
    }
    // ---- three plugs at the far edge, and their wires in high arcs down to the block
    const plug = (x, m) => {
      mb.seg(0, [x, 0.03, -Z + 0.004], [x, 0.0395, -Z - 0.001], 0.0052, 0.0052, { ...mat.steel, rs: 12, hs: 1 });
      mb.seg(0, [x, 0.0385, -Z - 0.001], [x, 0.058, -Z - 0.0125], 0.0046, 0.0038, { ...m, rs: 12, hs: 1 });
    };
    plug(-0.074, mat.red); plug(0.012, mat.wireBlack); plug(0.05, mat.yellow);
    tube(mb, [[-0.074, 0.057, -Z - 0.012], [-0.066, 0.082, -Z - 0.031], [-0.02, 0.104, -Z - 0.036], [0.028, 0.1, -Z - 0.005], [0.075, 0.09, -0.112], [0.103, 0.0755, -0.06], [0.099, 0.068, -0.012], [0.078, 0.0655, 0.006], [0.0535, 0.0632, -0.0135]], 0.0017, mat.red);
    tube(mb, [[0.012, 0.057, -Z - 0.012], [0.017, 0.083, -Z - 0.028], [0.046, 0.097, -Z - 0.015], [0.087, 0.089, -0.106], [0.109, 0.074, -0.052], [0.098, 0.0668, -0.021], [0.076, 0.0645, -0.014], [0.0535, 0.0632, -0.0205]], 0.0017, mat.wireBlack);
    tube(mb, [[0.05, 0.057, -Z - 0.012], [0.062, 0.079, -Z - 0.027], [0.087, 0.086, -Z + 0.004], [0.1005, 0.079, -0.094], [0.0945, 0.0715, -0.048], [0.0755, 0.0665, -0.026], [0.0535, 0.0636, -0.0255]], 0.0015, mat.yellow);
    // ---- the switch at its left shoulder, two wires from it to the lamp's board
    boxR(mb, -X - 0.013, -X + 0.006, 0.02, 0.066, -0.108, -0.066, { ...mat.black, round: 0.08 });
    mb.seg(0, [-X - 0.003, 0.066, -0.098], [-X - 0.004, 0.079, -0.1035], 0.0042, 0.0036, { ...mat.red, rs: 10, hs: 1 });
    mb.seg(0, [-X - 0.003, 0.066, -0.08], [-X - 0.003, 0.072, -0.08], 0.005, 0.0045, { ...mat.steel, rs: 10, hs: 1 });
    tube(mb, [[-X - 0.004, 0.078, -0.103], [-X + 0.006, 0.087, -0.106], [-0.098, 0.08, -0.084], [-0.081, 0.0665, -0.05], [-0.06, 0.0635, -0.0315], [-0.031, 0.0635, -0.0325], [-0.0255, 0.0612, -0.0275]], 0.0014, mat.red);
    tube(mb, [[-X - 0.003, 0.0715, -0.08], [-X + 0.007, 0.0825, -0.083], [-0.092, 0.075, -0.066], [-0.068, 0.0655, -0.043], [-0.04, 0.0655, -0.0375], [-0.0255, 0.0645, -0.031], [-0.0235, 0.0612, -0.0255]], 0.0014, mat.wireBlack);
  });
  const lcd = build((mb) => boxR(mb, LCD.x0, LCD.x1, 0.069, 0.0698, LCD.z0, LCD.z1, mat.lit));
  const lamp = build((mb) => mb.lathe(0, [-0.0352, 0.0621, -0.021], [[0, 0], [0.0036, 0], [0.0036, 0.0025], [0.0026, 0.0047], [0, 0.0055]], { ...mat.lamp, rs: 12 }));
  const keys = Array.from('123456789*0#', (ch, k) => build((mb) => {
    const [x, y, z] = keyAt(k), w = KEY.w / 2, d = KEY.d / 2;
    boxR(mb, x - w, x + w, y - 0.0085, y, z - d, z + d, { ...mat.key, round: 0.14, sgx: 3, sgy: 3, sgz: 3 });
    letter(mb, ch, x, y - 0.0001, z, 0.0062, 0.0088, mat.ink, 0, 0.00035);
  }));
  const letters = {};
  for (const ch of '0123456789*:-') letters[ch] = build((mb) => letter(mb, ch, 0, 0, 0, 0.0092, 0.0166, mat.dot, 0.13, 0.0003));
  return { body, lcd, lamp, keys, letters };
}

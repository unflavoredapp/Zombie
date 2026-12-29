// The hand in first person: a modelled, rigged hand (client/assets/hands/hand.glb, the WebXR generic hand, MIT) bent to the same
// poses the game's own hand was built from (hands.js HAND_POSES). Each pose is worked out once, joint by joint: a digit's
// joints go exactly where the pose has them, so what was fitted to a gun's grip still closes on it. One right hand, mirrored
// for the left. Until the file is here (or if it never comes) the hand built in code stands in.
import * as THREE from 'three';

const URL_HAND = new URL('../../../assets/hands/hand.glb', import.meta.url);
// the file's joints: 0 the wrist, 1-4 the thumb, then five to a finger (metacarpal, three phalanges, tip)
const FINGER = [5, 10, 15, 20];
const WRIST = [0.0391, 0.0558, 0.0092];

let hand = null;
const waiting = [];
/** Calls back once the modelled hand can be used (at once if it can already) */
export function whenHand(fn) {
  if (hand) fn();
  else waiting.push(fn);
}
export const handReady = () => !!hand;

function parse(buf) {
  const dv = new DataView(buf);
  const jl = dv.getUint32(12, true);
  const j = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 20, jl)));
  const bin = 28 + jl;
  const read = (i) => {
    const a = j.accessors[i];
    const v = j.bufferViews[a.bufferView];
    const n = a.count * { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 }[a.type];
    const T = { 5121: Uint8Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }[a.componentType];
    const o = bin + (v.byteOffset || 0) + (a.byteOffset || 0);
    return new T(buf.slice(o, o + n * T.BYTES_PER_ELEMENT));
  };
  const at = j.meshes[0].primitives[0].attributes;
  // (weights are to the skin's joints; its nodes 0-24 are those, in the order above)
  const order = j.skins[0].joints;
  const ji = read(at.JOINTS_0);
  const joints = ji.map((k) => order[k]);
  const J = [];
  for (let k = 0; k < 25; k++) J.push(new THREE.Vector3(...j.nodes[k].translation).sub(new THREE.Vector3(...WRIST)));
  const P = read(at.POSITION);
  for (let k = 0; k < P.length; k += 3) for (let c = 0; c < 3; c++) P[k + c] -= WRIST[c];
  return { P, N: read(at.NORMAL), joints, W: read(at.WEIGHTS_0), index: read(j.meshes[0].primitives[0].indices), J };
}

/** The file's bytes, once they are here (the grip fitter, scripts/clip/fit-hand.js, reads them from disk itself) */
export function useHand(buf) {
  hand = parse(buf);
  for (const f of waiting.splice(0)) f();
  return hand;
}
if (typeof window !== 'undefined' && typeof fetch === 'function' && URL_HAND.protocol !== 'file:') {
  fetch(URL_HAND)
    .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
    .then(useHand)
    .catch((err) => console.warn(`the hand model did not load (${err.message}): the built one stays`));
}

const _x = new THREE.Vector3();
const _z = new THREE.Vector3();
const frame = (d, back) => {
  _x.copy(back).addScaledVector(d, -back.dot(d)).normalize();
  _z.crossVectors(_x, d);
  return new THREE.Matrix4().makeBasis(_x, d.clone(), _z);
};
// what takes a bone from where the file has it (from a, along d0, its back b0) to where the pose has it, `long` times as long
function carry(a, d0, b0, to, d1, b1, long, wide = 1) {
  const R0 = frame(d0, b0).transpose();
  const R1 = frame(d1, b1);
  return new THREE.Matrix4()
    .makeTranslation(to.x, to.y, to.z)
    .multiply(R1)
    .multiply(new THREE.Matrix4().makeScale(wide, long, wide))
    .multiply(R0)
    .multiply(new THREE.Matrix4().makeTranslation(-a.x, -a.y, -a.z));
}

/**
 * What takes each of the file's joints to where a pose has it, and each digit's bones in the file (backs). digits as poseHand's.
 */
export function handBones(digits) {
  const { J } = hand;
  const V = (a) => new THREE.Vector3(a[0], a[1], a[2]);
  const M = Array.from({ length: 25 }, () => new THREE.Matrix4());
  const backs = [];
  digits.forEach((D, f) => {
    const T = D.J.map(V);
    const first = f === 0 ? 1 : FINGER[f - 1] + 1;
    const rest = [0, 1, 2, 3].map((k) => J[first + k]);
    const b0 = f === 0 ? new THREE.Vector3(0.55, 0.1, -0.83) : new THREE.Vector3(1, 0, 0);
    for (let k = 0; k < 3; k++) {
      const d0 = rest[k + 1].clone().sub(rest[k]);
      const l0 = d0.length();
      d0.divideScalar(l0);
      const d1 = T[k + 1].clone().sub(T[k]);
      const l1 = d1.length();
      d1.divideScalar(l1);
      M[first + k] = carry(rest[k], d0, b0, T[k], d1, V(D.back[k]), k === 2 ? 1.12 : l1 / l0);
      backs[first + k] = { a: rest[k], d: d0, l: l0, k, b: b0.clone().addScaledVector(d0, -b0.dot(d0)).normalize() };
    }
    M[first + 3] = M[first + 2];
    if (f > 0) {
      // the bones of the palm: straight, put so that the knuckle is where the finger begins
      const move = T[0].clone().sub(rest[0]);
      M[FINGER[f - 1]].makeTranslation(move.x, move.y, move.z);
    }
  });
  return { M, backs };
}

// The file's hand is a slim one: a man's in a glove is thicker. m out along the normal, by how much of the back of it a spot is on (back -1..1): nothing on
// the palm side, where the grips it was fitted to are, all of it on the back, the heel and the edge of the hand
const FAT = { digit: 0.0026, thumb: 0.003, palm: 0.0046 };
const fatOf = (back, digit, thumb) => {
  const k = Math.min(1, Math.max(0, (back + 0.5) / 0.85));
  return k * k * (3 - 2 * k) * (thumb ? FAT.thumb : digit ? FAT.digit : FAT.palm);
};

/**
 * The hand's geometry in a pose. digits: [thumb, index, middle, ring, little], each { J: its joints from the knuckle (the
 * thumb: from the heel of the hand) to its end, back: the back of each segment }, in the hand's own frame (hands.js).
 */
export function poseHand(digits, side) {
  const { P, N, joints, W, index } = hand;
  const { M, backs } = handBones(digits);
  // along each digit: 0 at its knuckle, 1, 2 at the joints after, 3 at the end (the glove's edge and the nail are drawn by it)
  const along = new Float32Array(P.length / 3).fill(-1);
  const n = P.length / 3;
  const pos = new Float32Array(n * 3);
  const nor = new Float32Array(n * 3);
  const fat = new Float32Array(n);
  const info = new Float32Array(n * 3); // along the digit; how much it faces the digit's back; whether it is the thumb
  const p = new THREE.Vector3();
  const q = new THREE.Vector3();
  const nn = new THREE.Vector3();
  const N3 = M.map((m) => new THREE.Matrix3().getNormalMatrix(m));
  for (let i = 0; i < n; i++) {
    p.set(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]);
    nn.set(N[i * 3], N[i * 3 + 1], N[i * 3 + 2]);
    const o = new THREE.Vector3();
    const m = new THREE.Vector3();
    let best = -1;
    let bw = 0;
    for (let k = 0; k < 4; k++) {
      const w = W[i * 4 + k];
      if (!w) continue;
      const jn = joints[i * 4 + k];
      o.addScaledVector(q.copy(p).applyMatrix4(M[jn]), w);
      m.addScaledVector(q.copy(nn).applyMatrix3(N3[jn]).normalize(), w);
      if (w > bw) [bw, best] = [w, jn];
    }
    m.normalize();
    nor.set([m.x * side, m.y, m.z], i * 3);
    // (its place along its digit, by the file's own shape)
    const tip = best === 4 || (best >= 5 && (best - 5) % 5 === 4);
    const B = backs[tip ? best - 1 : best];
    if (B) {
      const t = q.copy(p).sub(B.a).dot(B.d) / B.l;
      along[i] = B.k + (B.k === 2 ? t * 0.5 : Math.min(1, t));
      info[i * 3 + 1] = nn.dot(B.b);
    } else info[i * 3 + 1] = nn.x;
    o.addScaledVector(m, (fat[i] = fatOf(info[i * 3 + 1], !!B, best > 0 && best < 5)));
    pos.set([o.x * side, o.y, o.z], i * 3);
    info[i * 3] = along[i];
    info[i * 3 + 2] = best > 0 && best < 5 ? 1 : 0;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('aRest', new THREE.BufferAttribute(new Float32Array(P), 3));
  g.setAttribute('aHand', new THREE.BufferAttribute(info, 3));
  const ix = Array.from(index);
  if (side < 0) for (let k = 0; k < ix.length; k += 3) [ix[k + 1], ix[k + 2]] = [ix[k + 2], ix[k + 1]];
  g.setIndex(ix);
  g.userData.fat = fat;
  return g;
}

/**
 * A hand whose digits move from one frame to the next (render/models/bombhands.js): the same mesh as poseHand's, its vertices put where the
 * digits have them now, in place. side: 1 right, -1 left.
 */
export class LiveHand {
  constructor(digits, side) {
    this.side = side;
    this.geometry = poseHand(digits, side);
    this.geometry.attributes.position.setUsage(THREE.DynamicDrawUsage);
    this.geometry.attributes.normal.setUsage(THREE.DynamicDrawUsage);
  }
  set(digits) {
    const { P, N, joints, W } = hand;
    const { M } = handBones(digits);
    const p = this.geometry.attributes.position.array, q = this.geometry.attributes.normal.array, s = this.side, fat = this.geometry.userData.fat;
    for (let i = 0, n = P.length / 3; i < n; i++) {
      const a = i * 3, x = P[a], y = P[a + 1], z = P[a + 2], nx = N[a], ny = N[a + 1], nz = N[a + 2];
      let ox = 0, oy = 0, oz = 0, mx = 0, my = 0, mz = 0;
      for (let k = 0; k < 4; k++) {
        const w = W[i * 4 + k];
        if (!w) continue;
        const e = M[joints[i * 4 + k]].elements;
        ox += w * (e[0] * x + e[4] * y + e[8] * z + e[12]);
        oy += w * (e[1] * x + e[5] * y + e[9] * z + e[13]);
        oz += w * (e[2] * x + e[6] * y + e[10] * z + e[14]);
        mx += w * (e[0] * nx + e[4] * ny + e[8] * nz);
        my += w * (e[1] * nx + e[5] * ny + e[9] * nz);
        mz += w * (e[2] * nx + e[6] * ny + e[10] * nz);
      }
      const l = Math.hypot(mx, my, mz) || 1, f = fat[i] / l;
      p[a] = (ox + mx * f) * s, p[a + 1] = oy + my * f, p[a + 2] = oz + mz * f;
      q[a] = (mx / l) * s, q[a + 1] = my / l, q[a + 2] = mz / l;
    }
    this.geometry.attributes.position.needsUpdate = this.geometry.attributes.normal.needsUpdate = true;
  }
}

let mat = null;
/** Skin and a fingerless tactical glove, both drawn in the hand's own space */
export function handMaterial() {
  if (mat) return mat;
  mat = new THREE.MeshPhongMaterial({ color: 0xffffff, specular: 0x2a241f, shininess: 22, fog: false });
  mat.customProgramCacheKey = () => 'stn-vm-hand-v1';
  mat.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 aRest;\nattribute vec3 aHand;\nvarying vec3 vRest;\nvarying vec3 vHand;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRest = aRest;\nvHand = aHand;');
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vRest;
        varying vec3 vHand;
        float hH( vec3 p ) { p = fract( p * vec3( 0.1031, 0.1130, 0.0973 ) ); p += dot( p, p.yzx + 33.33 ); return fract( ( p.x + p.y ) * p.z ); }
        float hN( vec3 p ) { vec3 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f );
          return mix( mix( mix( hH( i ), hH( i + vec3( 1, 0, 0 ) ), f.x ), mix( hH( i + vec3( 0, 1, 0 ) ), hH( i + vec3( 1, 1, 0 ) ), f.x ), f.y ),
            mix( mix( hH( i + vec3( 0, 0, 1 ) ), hH( i + vec3( 1, 0, 1 ) ), f.x ), mix( hH( i + vec3( 0, 1, 1 ) ), hH( i + vec3( 1, 1, 1 ) ), f.x ), f.y ), f.z ); }`
      )
      .replace(
        '#include <normal_fragment_begin>',
        `float hA = vHand.x; bool thumb = vHand.z > 0.5;
        float edge = thumb ? 1.45 : 0.86; // where the glove ends on a digit
        float cut = hA - edge;
        float back = vHand.y;
        // skin: warmer and darker in the creases of the joints and at the ends, a little grime
        vec3 skin = mix( vec3( 0.60, 0.32, 0.20 ), vec3( 0.72, 0.41, 0.26 ), hN( vRest * 160.0 ) );
        float crease = exp( -pow( ( hA - 2.0 ) * 14.0, 2.0 ) ) + 0.7 * exp( -pow( ( hA - 1.0 ) * 14.0, 2.0 ) );
        skin *= 1.0 - 0.22 * crease * ( 0.4 + 0.6 * step( 0.0, back ) ); skin.gb *= 1.0 - 0.10 * smoothstep( 2.2, 2.9, hA );
        skin *= 0.80 + 0.28 * hN( vRest * 60.0 + 9.0 );
        float nail = smoothstep( 2.42, 2.50, hA ) * smoothstep( 0.55, 0.72, back );
        skin = mix( skin, vec3( 0.78, 0.50, 0.40 ), nail * 0.8 );
        // the glove: dark woven cloth, a leather palm, a moulded guard over the knuckles, a stitched hem
        float weave = 0.86 + 0.14 * sin( vRest.y * 2600.0 ) * sin( vRest.z * 2600.0 );
        vec3 glove = vec3( 0.125, 0.135, 0.115 ) * weave * ( 0.8 + 0.4 * hN( vRest * 90.0 ) );
        glove = mix( glove, vec3( 0.115, 0.085, 0.06 ) * ( 0.75 + 0.5 * hN( vRest * 220.0 ) ), smoothstep( -0.05, -0.35, back ) );
        float guard = smoothstep( 0.35, 0.55, back ) * smoothstep( -0.0745, -0.0775, vRest.y ) * smoothstep( -0.108, -0.105, vRest.y ) * ( thumb ? 0.0 : 1.0 );
        glove = mix( glove, vec3( 0.045 ), guard );
        float hem = smoothstep( -0.16, -0.12, cut );
        glove = mix( glove, vec3( 0.07, 0.072, 0.065 ), hem );
        float bare = hA < 0.0 ? 0.0 : smoothstep( -0.012, 0.012, cut );
        diffuseColor.rgb = mix( glove, skin * ( 0.62 + 0.38 * smoothstep( 0.0, 0.14, cut ) ), bare );
        specularStrength = mix( 0.25 + guard * 1.3, 0.55 + nail * 1.2, bare );
        #include <normal_fragment_begin>`
      );
  };
  return mat;
}

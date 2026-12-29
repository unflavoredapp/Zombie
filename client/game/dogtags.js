// Kill Confirmed, this end of it (shared/dogtags.js; server/killconfirmed.js): the tags that lie about, turning in the air over where somebody fell - gold
// where they are the other side's, there to be taken, blue where they are one of ours, to be kept from them - their marks over the world and on the
// map, and what is said and heard as one is taken.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { TAGS } from '../../shared/dogtags.js';

const NEAR = 28, MOST = 6; // marks over the world: m, how many
export const TAG_GLYPH = '<svg viewBox="0 0 24 24"><path fill="none" stroke="currentColor" stroke-width="1.600" d="M8.500 9C4 5 9 1.500 12 1.500S20 5 15.500 9"/><path fill="currentColor" fill-rule="evenodd" d="M8 8h8q2 0 2 2v10q0 2.500-2.500 2.500h-7Q6 22.500 6 20V10q0-2 2-2Zm4 1.600a1.300 1.300 0 1 0 0 2.600 1.300 1.300 0 0 0 0-2.600ZM8.500 14.500v1.500h7v-1.500Zm0 3v1.500h5v-1.500Z"/></svg>';

// two stamped plates, one across the other, on a long loop of beads; larger than life
function model() {
  const w = 0.092, h = 0.165, s = new THREE.Shape(), parts = [];
  // (round at both ends, as they are)
  s.moveTo(-w, -h + w), s.absarc(0, -h + w, w, Math.PI, Math.PI * 2, false), s.lineTo(w, h - w), s.absarc(0, h - w, w, 0, Math.PI, false);
  const hole = new THREE.Path();
  hole.absarc(0, h - 0.034, 0.015, 0, Math.PI * 2, true);
  s.holes.push(hole);
  const put = (g, c) => {
    g = g.index ? g.toNonIndexed() : g;
    g.deleteAttribute('uv');
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(c), 3));
    parts.push(g);
    return g;
  };
  for (const [z, turn, x] of [[-0.012, 0.42, -0.055], [0.012, -0.3, 0.045]]) {
    const at = (g) => g.translate(0, -h + 0.034, 0).rotateZ(turn).translate(x * 0.2, 0.06, z);
    at(put(new THREE.ExtrudeGeometry(s, { depth: 0.008, bevelEnabled: true, bevelThickness: 0.005, bevelSize: 0.006, bevelSegments: 1, curveSegments: 8 }), 1));
    // (the rolled edge, and what is stamped in it, on either face)
    for (const f of [-0.0062, 0.0142]) for (const [y, l] of [[0.045, 0.11], [0.012, 0.125], [-0.021, 0.09], [-0.054, 0.12], [-0.087, 0.07]]) at(put(new THREE.BoxGeometry(l, 0.013, 0.003).translate((l - 0.13) / 2, y, f), 0.22));
  }
  for (let k = 0; k < 34; k++) {
    const u = k / 34, side = u < 0.5 ? -1 : 1, v = Math.abs(u - 0.5) * 2; // (1 at the hole, 0 at the top)
    put(new THREE.IcosahedronGeometry(0.0095, 0).translate(side * 0.1 * Math.sin(Math.PI * Math.min(1, v * 0.96)) ** 0.8, 0.07 + 0.27 * (1 - v * v), 0), 0.8);
  }
  return mergeGeometries(parts);
}

export class DogTags {
  constructor(game) {
    this.g = game;
    this.at = new Map(); // id -> { t, group, born }
    this.free = [];
  }
  get on() {
    return !!this.g.match?.tags;
  }
  ours(t) {
    return t.team === this.g.match?.teams.get(this.g.myId)?.team;
  }
  build() {
    this.geo = model();
    const mat = (color, emissive) => new THREE.MeshLambertMaterial({ color, emissive, vertexColors: true });
    this.mats = [mat(0xffc23a, 0x4a2c04), mat(0x58b0ff, 0x0c2c54)];
    const disc = new THREE.CanvasTexture(Object.assign(document.createElement('canvas'), { width: 64, height: 64 }));
    const c = disc.image.getContext('2d'), f = c.createRadialGradient(32, 32, 2, 32, 32, 31);
    f.addColorStop(0, 'rgba(255,255,255,0.75)'), f.addColorStop(0.55, 'rgba(255,255,255,0.28)'), f.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = f, c.fillRect(0, 0, 64, 64);
    this.disc = new THREE.PlaneGeometry(1.7, 1.7).rotateX(-Math.PI / 2);
    this.glow = [0xffb524, 0x3a9dff].map((color) => new THREE.MeshBasicMaterial({ map: disc, color, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 }));
  }
  make() {
    const root = new THREE.Group(), tag = new THREE.Mesh(this.geo, this.mats[0]), ring = new THREE.Mesh(this.disc, this.glow[0]);
    ring.position.y = 0.05;
    root.add(tag, ring);
    return { root, tag, ring };
  }
  update() {
    const { g } = this, list = this.on ? g.conn.dogtags || [] : [];
    const took = g.conn.dogTook;
    if (took?.length) {
      g.conn.dogTook = null;
      if (this.on) for (const q of took) if (q.by === g.myId) {
        g.audio.playLocal(q.good ? 'tag_take' : 'tag_deny');
        g.matchHud.took(q.good);
      }
    }
    if (!list.length && !this.at.size) return;
    if (!this.geo) this.build();
    const keep = new Set();
    for (const t of list) {
      keep.add(t.id);
      let e = this.at.get(t.id);
      if (e && (e.t.x !== t.x || e.t.z !== t.z)) this.drop(t.id), (e = null);
      if (!e) {
        e = { ...(this.free.pop() || this.make()), t, born: g.time };
        const k = this.ours(t) ? 1 : 0;
        e.tag.material = this.mats[k], e.ring.material = this.glow[k];
        e.root.position.set(t.x, t.y, t.z);
        this.at.set(t.id, e);
      }
      if (e.root.parent !== g.scene) g.scene.add(e.root);
      const a = Math.min(1, (g.time - e.born) * 2.6);
      e.tag.position.y = 0.72 * (1 - (1 - a) ** 2) + Math.sin(g.time * 2.2 + t.id) * 0.05;
      e.tag.rotation.y = g.time * 2.1 + t.id;
      e.tag.scale.setScalar(0.4 + 0.6 * a);
    }
    for (const id of [...this.at.keys()]) if (!keep.has(id)) this.drop(id);
  }
  drop(id) {
    const e = this.at.get(id);
    e.root.removeFromParent();
    this.at.delete(id);
    this.free.push(e);
  }
  // onto the maps
  dots() {
    return this.on ? [...this.at.values()].map(({ t }) => ({ x: t.x, z: t.z, ours: this.ours(t) })) : null;
  }
  // over the world: the nearest few. push(mark)
  marks(push, rp, sc) {
    const { g } = this;
    if (!this.on || g.match.over || !this.at.size || (g.aimT || 0) > 0.5) return;
    const near = [...this.at.values()].map(({ t }) => ({ t, d: Math.hypot(t.x - rp.x, t.z - rp.z) })).filter((q) => q.d < NEAR && q.d > TAGS.R + 1.2).sort((a, b) => a.d - b.d).slice(0, MOST);
    for (const { t } of near) if (g.project(t.x, t.y + 1.35, t.z, sc)) push({ kind: 'flag', x: sc.x, y: sc.y, icon: TAG_GLYPH, name: '', sub: '', cls: this.ours(t) ? 'dogtag ours' : 'dogtag', scale: 1 });
  }
}

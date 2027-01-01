import { Matrix4, Vector3 } from "./math.js";
import { DoubleSide } from "./core.js";

const FOG_FAR = 72;
const NEAR_W = 0.08;

function srgbEncode(c) {
  const x = Math.max(0, c);
  const y = x <= 0.0031308 ? x * 12.92 : 1.055 * Math.pow(x, 1 / 2.4) - 0.055;
  return Math.max(0, Math.min(255, (y * 255) | 0));
}

function tonemap(c, exposure) {
  const x = Math.max(0, c * exposure);
  return (x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14);
}

function srgbToLinear(c) {
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

export class Renderer {
  constructor({ canvas }) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d", { alpha: false });
    this.pixelRatio = 1;
    this.toneMappingExposure = 1.05;
    this.shadowMap = { enabled: false, type: 0 };
    this.outputColorSpace = "srgb";
    this.toneMapping = 4;
    this.width = 1;
    this.height = 1;
    this.pixels = new Uint8ClampedArray(4);
    this.depth = new Float32Array(1);
    this.image = this.ctx.createImageData(1, 1);
    this.loop = 0;
    this.textures = new WeakMap();
    this.view = new Matrix4();
    this.proj = new Matrix4();
    this.viewProj = new Matrix4();
    this.camPos = new Vector3();
    this.modelScratch = new Matrix4();
    this.localScratch = new Matrix4();
    this.cap = 0;
    this.ensureCapacity(256);
    this.clipBase = 0;
  }

  ensureCapacity(count) {
    if (count <= this.cap) return;
    const n = Math.max(count, this.cap * 2, 256);
    const grow = (prev) => {
      const next = new Float32Array(n);
      if (prev) next.set(prev);
      return next;
    };
    this.cx = grow(this.cx);
    this.cy = grow(this.cy);
    this.cz = grow(this.cz);
    this.cw = grow(this.cw);
    this.vz = grow(this.vz);
    this.vr = grow(this.vr);
    this.vg = grow(this.vg);
    this.vb = grow(this.vb);
    this.vu = grow(this.vu);
    this.vv = grow(this.vv);
    this.sx = grow(this.sx);
    this.sy = grow(this.sy);
    this.sz = grow(this.sz);
    this.siw = grow(this.siw);
    this.cap = n;
  }

  setPixelRatio(value) {
    this.pixelRatio = value || 1;
  }

  setSize(width, height) {
    const cssW = Math.max(1, width | 0);
    const cssH = Math.max(1, height | 0);
    const scale = Math.min(1, 720 / Math.max(cssW, cssH));
    const w = Math.max(2, Math.round(cssW * scale));
    const h = Math.max(2, Math.round(cssH * scale));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    if (w === this.width && h === this.height) return;
    this.width = w;
    this.height = h;
    this.pixels = new Uint8ClampedArray(w * h * 4);
    this.depth = new Float32Array(w * h);
    this.image = this.ctx.createImageData(w, h);
  }

  setAnimationLoop(fn) {
    if (this.loop) cancelAnimationFrame(this.loop);
    this.loop = 0;
    if (!fn) return;
    const tick = (now) => {
      this.loop = requestAnimationFrame(tick);
      fn(now);
    };
    this.loop = requestAnimationFrame(tick);
  }

  dispose() {
    this.setAnimationLoop(null);
  }

  textureOf(tex) {
    if (!tex || !tex.image) return null;
    const cached = this.textures.get(tex);
    if (cached && !tex.needsUpdate && cached.version === tex.version) return cached;
    const image = tex.image;
    const w = image.width || image.videoWidth || 0;
    const h = image.height || image.videoHeight || 0;
    if (!w || !h) return null;
    const scratch = document.createElement("canvas");
    scratch.width = w;
    scratch.height = h;
    const ctx = scratch.getContext("2d", { willReadFrequently: true });
    ctx.drawImage(image, 0, 0, w, h);
    const data = ctx.getImageData(0, 0, w, h).data;
    const linear = new Float32Array(w * h * 3);
    const alpha = new Uint8Array(w * h);
    for (let i = 0, p = 0; i < w * h; i++, p += 4) {
      linear[i * 3] = srgbToLinear(data[p] / 255);
      linear[i * 3 + 1] = srgbToLinear(data[p + 1] / 255);
      linear[i * 3 + 2] = srgbToLinear(data[p + 2] / 255);
      alpha[i] = data[p + 3];
    }
    const entry = {
      w,
      h,
      linear,
      alpha,
      flipY: tex.flipY !== false,
      repeatS: tex.wrapS === 1000,
      repeatT: tex.wrapT === 1000,
      repX: tex.repeat ? tex.repeat.x : 1,
      repY: tex.repeat ? tex.repeat.y : 1,
      version: tex.version || 0,
    };
    tex.needsUpdate = false;
    this.textures.set(tex, entry);
    return entry;
  }

  render(scene, camera) {
    const w = this.width;
    const h = this.height;
    const bg = scene.background;
    const exp = this.toneMappingExposure;
    const br = srgbEncode(tonemap(bg ? bg.r : 0, exp));
    const bgc = srgbEncode(tonemap(bg ? bg.g : 0, exp));
    const bb = srgbEncode(tonemap(bg ? bg.b : 0, exp));
    const pixels = this.pixels;
    const depth = this.depth;
    for (let i = 0, p = 0; i < w * h; i++, p += 4) {
      pixels[p] = br;
      pixels[p + 1] = bgc;
      pixels[p + 2] = bb;
      pixels[p + 3] = 255;
      depth[i] = 2;
    }

    scene.updateMatrixWorld(true);
    camera.updateMatrixWorld(true);
    this.view.copy(camera.matrixWorldInverse);
    this.proj.copy(camera.projectionMatrix);
    this.viewProj.multiplyMatrices(this.proj, this.view);
    this.camPos.setFromMatrixPosition(camera.matrixWorld);

    const lights = collectLights(scene);
    const fog = scene.fog;
    const planes = frustumPlanes(this.viewProj.elements);
    const draws = [];
    scene.traverse((node) => {
      if (!isShown(node) || !node.isMesh || !node.geometry) return;
      const bounds = ensureBounds(node.geometry);
      if (node.isInstancedMesh) {
        const packed = node.instanceMatrix;
        const nearCut = node.userData.nearOnly || 0;
        const farCut = node.userData.farOnly || 0;
        for (let i = 0; i < node.count; i++) {
          const x = packed[i * 16 + 12];
          const y = packed[i * 16 + 13];
          const z = packed[i * 16 + 14];
          const dx = x - this.camPos.x;
          const dz = z - this.camPos.z;
          const dist = Math.hypot(dx, dz);
          if (dist > FOG_FAR) continue;
          if (nearCut && dist > nearCut) continue;
          if (farCut && dist < farCut) continue;
          const scale = Math.hypot(packed[i * 16], packed[i * 16 + 1], packed[i * 16 + 2]) || 1;
          const radius = bounds.radius * scale + 1.5;
          if (!sphereInFrustum(planes, x + bounds.cx * scale, y + bounds.cy * scale, z + bounds.cz * scale, radius)) continue;
          draws.push({ mesh: node, instance: i, dist });
        }
      } else {
        const e = node.matrixWorld.elements;
        const scale = Math.hypot(e[0], e[1], e[2]) || 1;
        const wx = e[0] * bounds.cx + e[4] * bounds.cy + e[8] * bounds.cz + e[12];
        const wy = e[1] * bounds.cx + e[5] * bounds.cy + e[9] * bounds.cz + e[13];
        const wz = e[2] * bounds.cx + e[6] * bounds.cy + e[10] * bounds.cz + e[14];
        if (!sphereInFrustum(planes, wx, wy, wz, bounds.radius * scale + 0.4)) return;
        draws.push({ mesh: node, instance: -1, dist: 0 });
      }
    });

    draws.sort((a, b) => b.dist - a.dist);
    for (const draw of draws) {
      const model = draw.instance < 0 ? draw.mesh.matrixWorld : this.instanceModel(draw.mesh, draw.instance);
      this.drawMesh(draw.mesh, model, lights, fog);
    }

    this.image.data.set(pixels);
    this.ctx.putImageData(this.image, 0, 0);
  }

  instanceModel(mesh, index) {
    const packed = mesh.instanceMatrix;
    this.localScratch.elements.set(packed.subarray(index * 16, index * 16 + 16));
    this.modelScratch.multiplyMatrices(mesh.matrixWorld, this.localScratch);
    return this.modelScratch;
  }

  drawMesh(mesh, model, lights, fog) {
    const geo = mesh.geometry;
    const pos = geo.attributes.position;
    if (!pos) return;
    const nor = geo.attributes.normal;
    const uv = geo.attributes.uv;
    const index = geo.index;
    const mat = mesh.material || {};
    const tex = this.textureOf(mat.map);
    const color = mat.color || { r: 1, g: 1, b: 1 };
    const emissive = mat.emissive || { r: 0, g: 0, b: 0 };
    const emit = mat.emissiveIntensity ?? 1;
    const rough = mat.roughness ?? 1;
    const metal = mat.metalness ?? 0;
    const doubleSide = mat.side === DoubleSide;
    const alphaCut = (mat.alphaTest || 0) * 255;
    const vertCount = pos.count;
    this.ensureCapacity(vertCount + 8);
    this.clipBase = vertCount;
    const me = model.elements;
    const vp = this.viewProj.elements;
    const ve = this.view.elements;
    const cam = this.camPos;
    for (let v = 0; v < vertCount; v++) {
      const lx = pos.getX(v);
      const ly = pos.getY(v);
      const lz = pos.getZ(v);
      const wx = me[0] * lx + me[4] * ly + me[8] * lz + me[12];
      const wy = me[1] * lx + me[5] * ly + me[9] * lz + me[13];
      const wz = me[2] * lx + me[6] * ly + me[10] * lz + me[14];
      let nx = 0;
      let ny = 1;
      let nz = 0;
      if (nor) {
        const ax = nor.getX(v);
        const ay = nor.getY(v);
        const az = nor.getZ(v);
        nx = me[0] * ax + me[4] * ay + me[8] * az;
        ny = me[1] * ax + me[5] * ay + me[9] * az;
        nz = me[2] * ax + me[6] * ay + me[10] * az;
        const len = Math.hypot(nx, ny, nz) || 1;
        nx /= len;
        ny /= len;
        nz /= len;
      }
      const lit = lightPoint(wx, wy, wz, nx, ny, nz, lights, cam, rough, metal);
      this.cx[v] = vp[0] * wx + vp[4] * wy + vp[8] * wz + vp[12];
      this.cy[v] = vp[1] * wx + vp[5] * wy + vp[9] * wz + vp[13];
      this.cz[v] = vp[2] * wx + vp[6] * wy + vp[10] * wz + vp[14];
      this.cw[v] = vp[3] * wx + vp[7] * wy + vp[11] * wz + vp[15];
      this.vz[v] = ve[2] * wx + ve[6] * wy + ve[10] * wz + ve[14];
      this.vr[v] = color.r * lit.r + emissive.r * emit;
      this.vg[v] = color.g * lit.g + emissive.g * emit;
      this.vb[v] = color.b * lit.b + emissive.b * emit;
      this.vu[v] = uv ? uv.getX(v) : 0;
      this.vv[v] = uv ? uv.getY(v) : 0;
    }

    const count = index ? index.count : pos.count;
    for (let i = 0; i < count; i += 3) {
      const ia = index ? index.getX(i) : i;
      const ib = index ? index.getX(i + 1) : i + 1;
      const ic = index ? index.getX(i + 2) : i + 2;
      if (this.cw[ia] >= NEAR_W && this.cw[ib] >= NEAR_W && this.cw[ic] >= NEAR_W) {
        this.rasterIndex(ia, ib, ic, tex, doubleSide, alphaCut, fog);
      } else {
        this.rasterClipped(ia, ib, ic, tex, doubleSide, alphaCut, fog);
      }
    }
  }

  rasterIndex(ia, ib, ic, tex, doubleSide, alphaCut, fog) {
    if (!this.projectOne(ia) || !this.projectOne(ib) || !this.projectOne(ic)) return;
    this.rasterProjected(ia, ib, ic, tex, doubleSide, alphaCut, fog);
  }

  projectOne(i) {
    const cw = this.cw[i];
    if (cw <= 0.00001) return false;
    const iw = 1 / cw;
    this.sx[i] = (this.cx[i] * iw * 0.5 + 0.5) * this.width;
    this.sy[i] = (1 - (this.cy[i] * iw * 0.5 + 0.5)) * this.height;
    this.sz[i] = this.cz[i] * iw;
    this.siw[i] = iw;
    return true;
  }

  rasterClipped(ia, ib, ic, tex, doubleSide, alphaCut, fog) {
    const poly = clipNear([this.pack(ia), this.pack(ib), this.pack(ic)]);
    for (let t = 1; t < poly.length - 1; t++) {
      const a = poly[0];
      const b = poly[t];
      const c = poly[t + 1];
      const base = this.clipBase;
      this.unpack(base, a);
      this.unpack(base + 1, b);
      this.unpack(base + 2, c);
      if (!this.projectOne(base) || !this.projectOne(base + 1) || !this.projectOne(base + 2)) continue;
      this.rasterProjected(base, base + 1, base + 2, tex, doubleSide, alphaCut, fog);
    }
  }

  pack(i) {
    return {
      x: this.cx[i], y: this.cy[i], z: this.cz[i], w: this.cw[i],
      vz: this.vz[i], r: this.vr[i], g: this.vg[i], b: this.vb[i],
      u: this.vu[i], v: this.vv[i],
    };
  }

  unpack(i, v) {
    this.cx[i] = v.x;
    this.cy[i] = v.y;
    this.cz[i] = v.z;
    this.cw[i] = v.w;
    this.vz[i] = v.vz;
    this.vr[i] = v.r;
    this.vg[i] = v.g;
    this.vb[i] = v.b;
    this.vu[i] = v.u;
    this.vv[i] = v.v;
  }

  rasterProjected(ia, ib, ic, tex, doubleSide, alphaCut, fog) {
    const ax = this.sx[ia], ay = this.sy[ia];
    const bx = this.sx[ib], by = this.sy[ib];
    const cx = this.sx[ic], cy = this.sy[ic];
    const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
    if (area === 0) return;
    if (!doubleSide && area < 0) return;
    const w = this.width;
    const h = this.height;
    const minX = Math.max(0, Math.floor(Math.min(ax, bx, cx)));
    const maxX = Math.min(w - 1, Math.ceil(Math.max(ax, bx, cx)));
    const minY = Math.max(0, Math.floor(Math.min(ay, by, cy)));
    const maxY = Math.min(h - 1, Math.ceil(Math.max(ay, by, cy)));
    if (minX > maxX || minY > maxY) return;
    const invArea = 1 / area;
    const pixels = this.pixels;
    const depth = this.depth;
    const exp = this.toneMappingExposure;
    const az = this.sz[ia], bz = this.sz[ib], cz = this.sz[ic];
    const aiw = this.siw[ia], biw = this.siw[ib], ciw = this.siw[ic];
    const fogDensity = fog ? fog.density * fog.density : 0;
    const fr = fog ? fog.color.r : 0;
    const fg = fog ? fog.color.g : 0;
    const fb = fog ? fog.color.b : 0;
    for (let y = minY; y <= maxY; y++) {
      const py = y + 0.5;
      for (let x = minX; x <= maxX; x++) {
        const px = x + 0.5;
        const w0 = ((bx - px) * (cy - py) - (by - py) * (cx - px)) * invArea;
        const w1 = ((cx - px) * (ay - py) - (cy - py) * (ax - px)) * invArea;
        const w2 = 1 - w0 - w1;
        if (w0 < 0 || w1 < 0 || w2 < 0) continue;
        const z = az * w0 + bz * w1 + cz * w2;
        const di = y * w + x;
        if (z >= depth[di] || z < -1.05 || z > 1.05) continue;
        let r = this.vr[ia] * w0 + this.vr[ib] * w1 + this.vr[ic] * w2;
        let g = this.vg[ia] * w0 + this.vg[ib] * w1 + this.vg[ic] * w2;
        let bcol = this.vb[ia] * w0 + this.vb[ib] * w1 + this.vb[ic] * w2;
        if (tex) {
          const iw = aiw * w0 + biw * w1 + ciw * w2;
          const u = (this.vu[ia] * aiw * w0 + this.vu[ib] * biw * w1 + this.vu[ic] * ciw * w2) / iw;
          const v = (this.vv[ia] * aiw * w0 + this.vv[ib] * biw * w1 + this.vv[ic] * ciw * w2) / iw;
          if (!Number.isFinite(u) || !Number.isFinite(v)) continue;
          const sample = sampleTex(tex, u, v);
          if (sample.a < alphaCut) continue;
          r *= sample.r;
          g *= sample.g;
          bcol *= sample.b;
        }
        if (fog) {
          const dist = Math.max(0, -(this.vz[ia] * w0 + this.vz[ib] * w1 + this.vz[ic] * w2));
          const f = 1 - Math.exp(-fogDensity * dist * dist);
          r += (fr - r) * f;
          g += (fg - g) * f;
          bcol += (fb - bcol) * f;
        }
        depth[di] = z;
        const o = di * 4;
        pixels[o] = srgbEncode(tonemap(r, exp));
        pixels[o + 1] = srgbEncode(tonemap(g, exp));
        pixels[o + 2] = srgbEncode(tonemap(bcol, exp));
      }
    }
  }
}

function isShown(node) {
  let cur = node;
  while (cur) {
    if (!cur.visible) return false;
    cur = cur.parent;
  }
  return true;
}

function sampleTex(tex, u, v) {
  let uu = u * tex.repX;
  let vv = v * tex.repY;
  if (tex.repeatS) uu -= Math.floor(uu);
  else uu = Math.max(0, Math.min(1, uu));
  if (tex.repeatT) vv -= Math.floor(vv);
  else vv = Math.max(0, Math.min(1, vv));
  if (tex.flipY) vv = 1 - vv;
  const x = Math.min(tex.w - 1, Math.max(0, (uu * tex.w) | 0));
  const y = Math.min(tex.h - 1, Math.max(0, (vv * tex.h) | 0));
  const i = y * tex.w + x;
  const lin = tex.linear;
  return { r: lin[i * 3], g: lin[i * 3 + 1], b: lin[i * 3 + 2], a: tex.alpha[i] };
}

function clipNear(poly) {
  const out = [];
  for (let i = 0; i < poly.length; i++) {
    const cur = poly[i];
    const prev = poly[(i + poly.length - 1) % poly.length];
    const curIn = cur.w >= NEAR_W;
    const prevIn = prev.w >= NEAR_W;
    if (curIn !== prevIn) out.push(lerpVert(prev, cur, (NEAR_W - prev.w) / (cur.w - prev.w)));
    if (curIn) out.push(cur);
  }
  return out;
}

function lerpVert(a, b, t) {
  return {
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
    z: a.z + (b.z - a.z) * t,
    w: a.w + (b.w - a.w) * t,
    vz: a.vz + (b.vz - a.vz) * t,
    r: a.r + (b.r - a.r) * t,
    g: a.g + (b.g - a.g) * t,
    b: a.b + (b.b - a.b) * t,
    u: a.u + (b.u - a.u) * t,
    v: a.v + (b.v - a.v) * t,
  };
}

function ensureBounds(geo) {
  if (geo.bounds) return geo.bounds;
  const pos = geo.attributes.position;
  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (z < minZ) minZ = z;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
    if (z > maxZ) maxZ = z;
  }
  const cx = (minX + maxX) * 0.5;
  const cy = (minY + maxY) * 0.5;
  const cz = (minZ + maxZ) * 0.5;
  let radius = 0;
  for (let i = 0; i < pos.count; i++) {
    const dx = pos.getX(i) - cx;
    const dy = pos.getY(i) - cy;
    const dz = pos.getZ(i) - cz;
    const d = Math.hypot(dx, dy, dz);
    if (d > radius) radius = d;
  }
  geo.bounds = { cx, cy, cz, radius: radius || 0.5 };
  return geo.bounds;
}

function frustumPlanes(m) {
  const planes = [];
  const add = (a, b, c, d) => {
    const len = Math.hypot(a, b, c) || 1;
    planes.push({ x: a / len, y: b / len, z: c / len, w: d / len });
  };
  add(m[3] + m[0], m[7] + m[4], m[11] + m[8], m[15] + m[12]);
  add(m[3] - m[0], m[7] - m[4], m[11] - m[8], m[15] - m[12]);
  add(m[3] + m[1], m[7] + m[5], m[11] + m[9], m[15] + m[13]);
  add(m[3] - m[1], m[7] - m[5], m[11] - m[9], m[15] - m[13]);
  add(m[3] + m[2], m[7] + m[6], m[11] + m[10], m[15] + m[14]);
  add(m[3] - m[2], m[7] - m[6], m[11] - m[10], m[15] - m[14]);
  return planes;
}

function sphereInFrustum(planes, x, y, z, r) {
  for (let i = 0; i < planes.length; i++) {
    const p = planes[i];
    if (p.x * x + p.y * y + p.z * z + p.w < -r) return false;
  }
  return true;
}

function collectLights(scene) {
  const lights = { ambient: { r: 0, g: 0, b: 0 }, hemi: [], dirs: [], points: [], spots: [] };
  scene.traverse((node) => {
    if (!isShown(node) || !node.isLight) return;
    if (node.isAmbientLight) {
      lights.ambient.r += node.color.r * node.intensity;
      lights.ambient.g += node.color.g * node.intensity;
      lights.ambient.b += node.color.b * node.intensity;
    } else if (node.isHemisphereLight) {
      lights.hemi.push(node);
    } else if (node.isDirectionalLight) {
      const p = new Vector3().setFromMatrixPosition(node.matrixWorld);
      const t = new Vector3().setFromMatrixPosition(node.target.matrixWorld);
      const dir = new Vector3().subVectors(p, t).normalize();
      lights.dirs.push({ dir, color: node.color, intensity: node.intensity });
    } else if (node.isSpotLight) {
      const p = new Vector3().setFromMatrixPosition(node.matrixWorld);
      node.target.updateMatrixWorld(true);
      const t = new Vector3().setFromMatrixPosition(node.target.matrixWorld);
      const dir = new Vector3().subVectors(t, p).normalize();
      lights.spots.push({ p, dir, color: node.color, intensity: node.intensity, distance: node.distance, angle: node.angle, penumbra: node.penumbra, decay: node.decay });
    } else if (node.isPointLight) {
      lights.points.push({
        p: new Vector3().setFromMatrixPosition(node.matrixWorld),
        color: node.color,
        intensity: node.intensity,
        distance: node.distance,
        decay: node.decay,
      });
    }
  });
  return lights;
}

function lightPoint(x, y, z, nx, ny, nz, lights, cam, rough, metal) {
  let r = lights.ambient.r;
  let g = lights.ambient.g;
  let b = lights.ambient.b;
  for (const hemi of lights.hemi) {
    const k = ny * 0.5 + 0.5;
    r += (hemi.groundColor.r + (hemi.color.r - hemi.groundColor.r) * k) * hemi.intensity;
    g += (hemi.groundColor.g + (hemi.color.g - hemi.groundColor.g) * k) * hemi.intensity;
    b += (hemi.groundColor.b + (hemi.color.b - hemi.groundColor.b) * k) * hemi.intensity;
  }
  const vx = cam.x - x, vy = cam.y - y, vz = cam.z - z;
  const vlen = Math.hypot(vx, vy, vz) || 1;
  const ndv = Math.max(0, (nx * vx + ny * vy + nz * vz) / vlen);
  const shine = Math.pow(ndv, 10 + (1 - rough) * 48) * (0.03 + metal * 0.55);
  for (const dir of lights.dirs) {
    const ndl = Math.max(0, nx * dir.dir.x + ny * dir.dir.y + nz * dir.dir.z);
    const add = (ndl * 0.72 + 0.28 + shine * ndl) * dir.intensity;
    r += dir.color.r * add;
    g += dir.color.g * add;
    b += dir.color.b * add;
  }
  for (const point of lights.points) addPoint(point, x, y, z, nx, ny, nz, shine, (cr, cg, cb) => { r += cr; g += cg; b += cb; });
  for (const spot of lights.spots) {
    const lx = x - spot.p.x, ly = y - spot.p.y, lz = z - spot.p.z;
    const dist = Math.hypot(lx, ly, lz) || 1;
    const cos = (lx * spot.dir.x + ly * spot.dir.y + lz * spot.dir.z) / dist;
    const outer = Math.cos(spot.angle);
    const inner = Math.cos(spot.angle * (1 - spot.penumbra));
    if (cos < outer) continue;
    const cone = Math.max(0, Math.min(1, (cos - outer) / Math.max(0.0001, inner - outer)));
    addPoint(spot, x, y, z, nx, ny, nz, shine, (cr, cg, cb) => { r += cr * cone; g += cg * cone; b += cb * cone; });
  }
  return { r: Math.min(r, 1.8), g: Math.min(g, 1.8), b: Math.min(b, 1.8) };
}

function addPoint(light, x, y, z, nx, ny, nz, shine, add) {
  if (light.intensity <= 0) return;
  const lx = light.p.x - x, ly = light.p.y - y, lz = light.p.z - z;
  const dist = Math.hypot(lx, ly, lz) || 1;
  if (light.distance > 0 && dist > light.distance) return;
  const ndl = Math.max(0, (nx * lx + ny * ly + nz * lz) / dist);
  const safe = Math.max(dist, 0.85);
  let atten = 1 / Math.pow(safe, light.decay || 2);
  if (light.distance > 0) {
    const f = Math.max(0, 1 - dist / light.distance);
    atten *= f * f;
  }
  const addv = (ndl + shine * ndl) * light.intensity * atten;
  add(light.color.r * addv, light.color.g * addv, light.color.b * addv);
}

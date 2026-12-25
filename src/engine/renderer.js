import { Matrix4, Vector3 } from "./math.js";
import { DoubleSide } from "./core.js";

const FOG_FAR = 46;

function srgbEncode(c) {
  const x = Math.max(0, c);
  const y = x <= 0.0031308 ? x * 12.92 : 1.055 * Math.pow(x, 1 / 2.4) - 0.055;
  return Math.max(0, Math.min(255, (y * 255) | 0));
}

function tonemap(c, exposure) {
  const x = Math.max(0, c * exposure);
  return (x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14);
}

export class Renderer {
  constructor({ canvas }) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d", { alpha: false });
    this.pixelRatio = 1;
    this.toneMappingExposure = 1.2;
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
  }

  setPixelRatio(value) {
    this.pixelRatio = value || 1;
  }

  setSize(width, height) {
    const cssW = Math.max(1, width | 0);
    const cssH = Math.max(1, height | 0);
    const scale = Math.min(0.72, 560 / Math.max(cssW, cssH));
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
    const entry = {
      w,
      h,
      data,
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
    const br = srgbEncode(tonemap(bg ? bg.r : 0, this.toneMappingExposure));
    const bgc = srgbEncode(tonemap(bg ? bg.g : 0, this.toneMappingExposure));
    const bb = srgbEncode(tonemap(bg ? bg.b : 0, this.toneMappingExposure));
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
    const draws = [];
    scene.traverse((node) => {
      if (!node.visible || !node.isMesh || !node.geometry) return;
      if (node.isInstancedMesh) {
        for (let i = 0; i < node.count; i++) {
          const m = node.instanceMatrix;
          const x = m[i * 16 + 12];
          const z = m[i * 16 + 14];
          const dx = x - this.camPos.x;
          const dz = z - this.camPos.z;
          if (dx * dx + dz * dz > FOG_FAR * FOG_FAR) continue;
          draws.push({ mesh: node, model: instanceMatrix(node.matrixWorld, m, i) });
        }
      } else {
        draws.push({ mesh: node, model: node.matrixWorld });
      }
    });

    for (const draw of draws) this.drawMesh(draw.mesh, draw.model, lights, fog);

    this.image.data.set(pixels);
    this.ctx.putImageData(this.image, 0, 0);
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
    const alphaTest = mat.alphaTest || 0;
    const count = index ? index.count : pos.count;
    const me = model.elements;
    const vp = this.viewProj.elements;
    const ve = this.view.elements;
    const vertCount = pos.count;
    if (!this.scratch || this.scratch.length < vertCount) this.scratch = new Array(vertCount);
    const shaded = this.scratch;
    for (let v = 0; v < vertCount; v++) {
      shaded[v] = this.shadeVertex(pos, nor, uv, v, me, vp, ve, lights, color, emissive, emit, rough, metal);
    }

    for (let i = 0; i < count; i += 3) {
      const a = shaded[index ? index.getX(i) : i];
      const b = shaded[index ? index.getX(i + 1) : i + 1];
      const c = shaded[index ? index.getX(i + 2) : i + 2];
      if (a.w >= 0.08 && b.w >= 0.08 && c.w >= 0.08) {
        this.raster(a, b, c, tex, doubleSide, alphaTest, fog);
        continue;
      }
      const clipped = clipNear([a, b, c]);
      for (let t = 1; t < clipped.length - 1; t++) {
        this.raster(clipped[0], clipped[t], clipped[t + 1], tex, doubleSide, alphaTest, fog);
      }
    }
  }

  shadeVertex(pos, nor, uv, i, me, vp, ve, lights, color, emissive, emit, rough, metal) {
    const lx = pos.getX(i), ly = pos.getY(i), lz = pos.getZ(i);
    const wx = me[0] * lx + me[4] * ly + me[8] * lz + me[12];
    const wy = me[1] * lx + me[5] * ly + me[9] * lz + me[13];
    const wz = me[2] * lx + me[6] * ly + me[10] * lz + me[14];
    let nx = 0, ny = 1, nz = 0;
    if (nor) {
      const ax = nor.getX(i), ay = nor.getY(i), az = nor.getZ(i);
      nx = me[0] * ax + me[4] * ay + me[8] * az;
      ny = me[1] * ax + me[5] * ay + me[9] * az;
      nz = me[2] * ax + me[6] * ay + me[10] * az;
      const len = Math.hypot(nx, ny, nz) || 1;
      nx /= len; ny /= len; nz /= len;
    }
    const lit = lightPoint(wx, wy, wz, nx, ny, nz, lights, this.camPos, rough, metal);
    const vx = ve[0] * wx + ve[4] * wy + ve[8] * wz + ve[12];
    const vy = ve[1] * wx + ve[5] * wy + ve[9] * wz + ve[13];
    const vz = ve[2] * wx + ve[6] * wy + ve[10] * wz + ve[14];
    const cx = vp[0] * wx + vp[4] * wy + vp[8] * wz + vp[12];
    const cy = vp[1] * wx + vp[5] * wy + vp[9] * wz + vp[13];
    const cz = vp[2] * wx + vp[6] * wy + vp[10] * wz + vp[14];
    const cw = vp[3] * wx + vp[7] * wy + vp[11] * wz + vp[15];
    return {
      x: cx, y: cy, z: cz, w: cw,
      vz,
      dist: Math.max(0, -vz),
      r: color.r * lit.r + emissive.r * emit,
      g: color.g * lit.g + emissive.g * emit,
      b: color.b * lit.b + emissive.b * emit,
      u: uv ? uv.getX(i) : 0,
      v: uv ? uv.getY(i) : 0,
    };
  }

  raster(a, b, c, tex, doubleSide, alphaTest, fog) {
    const w = this.width;
    const h = this.height;
    const pa = project(a, w, h);
    const pb = project(b, w, h);
    const pc = project(c, w, h);
    if (!pa || !pb || !pc) return;
    const area = (pb.x - pa.x) * (pc.y - pa.y) - (pb.y - pa.y) * (pc.x - pa.x);
    if (area === 0) return;
    if (!doubleSide && area < 0) return;
    const minX = Math.max(0, Math.floor(Math.min(pa.x, pb.x, pc.x)));
    const maxX = Math.min(w - 1, Math.ceil(Math.max(pa.x, pb.x, pc.x)));
    const minY = Math.max(0, Math.floor(Math.min(pa.y, pb.y, pc.y)));
    const maxY = Math.min(h - 1, Math.ceil(Math.max(pa.y, pb.y, pc.y)));
    if (minX > maxX || minY > maxY) return;
    const pixels = this.pixels;
    const depth = this.depth;
    const invArea = 1 / area;
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const px = x + 0.5;
        const py = y + 0.5;
        const w0 = ((pb.x - px) * (pc.y - py) - (pb.y - py) * (pc.x - px)) * invArea;
        const w1 = ((pc.x - px) * (pa.y - py) - (pc.y - py) * (pa.x - px)) * invArea;
        const w2 = 1 - w0 - w1;
        if (w0 < 0 || w1 < 0 || w2 < 0) continue;
        const z = pa.z * w0 + pb.z * w1 + pc.z * w2;
        const di = y * w + x;
        if (z >= depth[di] || z < -1.05 || z > 1.05) continue;
        let r = pa.r * w0 + pb.r * w1 + pc.r * w2;
        let g = pa.g * w0 + pb.g * w1 + pc.g * w2;
        let bcol = pa.b * w0 + pb.b * w1 + pc.b * w2;
        if (tex) {
          const iw = pa.iw * w0 + pb.iw * w1 + pc.iw * w2;
          const u = (pa.u * pa.iw * w0 + pb.u * pb.iw * w1 + pc.u * pc.iw * w2) / iw;
          const v = (pa.v * pa.iw * w0 + pb.v * pb.iw * w1 + pc.v * pc.iw * w2) / iw;
          const sample = Number.isFinite(u) && Number.isFinite(v) ? sampleTex(tex, u, v) : { r: 1, g: 1, b: 1, a: 255 };
          if (sample.a < alphaTest * 255) continue;
          r *= sample.r;
          g *= sample.g;
          bcol *= sample.b;
        }
        if (fog) {
          const dist = Math.max(0, -(pa.vz * w0 + pb.vz * w1 + pc.vz * w2));
          const f = 1 - Math.exp(-fog.density * fog.density * dist * dist);
          r = r + (fog.color.r - r) * f;
          g = g + (fog.color.g - g) * f;
          bcol = bcol + (fog.color.b - bcol) * f;
        }
        depth[di] = z;
        const o = di * 4;
        const exp = this.toneMappingExposure;
        pixels[o] = srgbEncode(tonemap(r, exp));
        pixels[o + 1] = srgbEncode(tonemap(g, exp));
        pixels[o + 2] = srgbEncode(tonemap(bcol, exp));
      }
    }
  }
}

function project(v, w, h) {
  if (v.w <= 0.00001) return null;
  const iw = 1 / v.w;
  return {
    x: (v.x * iw * 0.5 + 0.5) * w,
    y: (1 - (v.y * iw * 0.5 + 0.5)) * h,
    z: v.z * iw,
    iw,
    r: v.r, g: v.g, b: v.b,
    u: v.u, v: v.v,
    dist: v.dist,
    vz: v.vz,
  };
}

function clipNear(poly) {
  const out = [];
  for (let i = 0; i < poly.length; i++) {
    const cur = poly[i];
    const prev = poly[(i + poly.length - 1) % poly.length];
    const curIn = cur.w >= 0.08;
    const prevIn = prev.w >= 0.08;
    if (curIn !== prevIn) out.push(lerpVert(prev, cur, (0.08 - prev.w) / (cur.w - prev.w)));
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
    dist: a.dist + (b.dist - a.dist) * t,
    r: a.r + (b.r - a.r) * t,
    g: a.g + (b.g - a.g) * t,
    b: a.b + (b.b - a.b) * t,
    u: a.u + (b.u - a.u) * t,
    v: a.v + (b.v - a.v) * t,
  };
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
  const i = (y * tex.w + x) * 4;
  const d = tex.data;
  return {
    r: srgbToLinear(d[i] / 255),
    g: srgbToLinear(d[i + 1] / 255),
    b: srgbToLinear(d[i + 2] / 255),
    a: d[i + 3],
  };
}

function srgbToLinear(c) {
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

function instanceMatrix(world, packed, index) {
  const local = new Matrix4();
  local.elements.set(packed.subarray(index * 16, index * 16 + 16));
  return new Matrix4().multiplyMatrices(world, local);
}

function collectLights(scene) {
  const lights = { ambient: { r: 0, g: 0, b: 0 }, hemi: [], dirs: [], points: [], spots: [] };
  scene.traverse((node) => {
    if (!node.visible || !node.isLight) return;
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
  const shine = Math.pow(ndv, 8 + (1 - rough) * 40) * (0.04 + metal * 0.6);
  for (const dir of lights.dirs) {
    const ndl = Math.max(0, nx * dir.dir.x + ny * dir.dir.y + nz * dir.dir.z);
    const add = (ndl + shine * ndl) * dir.intensity;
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
  return { r: Math.min(r, 1.6), g: Math.min(g, 1.6), b: Math.min(b, 1.6) };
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

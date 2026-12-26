import { Color, Euler, Matrix4, Quaternion, Vector2, Vector3 } from "./math.js";

export const SRGBColorSpace = "srgb";
export const RepeatWrapping = 1000;
export const ClampToEdgeWrapping = 1001;
export const DoubleSide = 2;
export const FrontSide = 0;
export const ACESFilmicToneMapping = 4;
export const PCFSoftShadowMap = 2;

let nextId = 1;

export class BufferAttribute {
  constructor(array, itemSize) {
    this.array = array;
    this.itemSize = itemSize;
    this.count = array.length / itemSize;
    this.needsUpdate = true;
  }
  getX(i) { return this.array[i * this.itemSize]; }
  getY(i) { return this.array[i * this.itemSize + 1]; }
  getZ(i) { return this.array[i * this.itemSize + 2]; }
}

export class Float32BufferAttribute extends BufferAttribute {
  constructor(array, itemSize) {
    super(array instanceof Float32Array ? array : new Float32Array(array), itemSize);
  }
}

export class BufferGeometry {
  constructor() {
    this.id = nextId++;
    this.attributes = {};
    this.index = null;
    this.bounds = null;
  }
  setAttribute(name, attr) {
    this.attributes[name] = attr;
    return this;
  }
  getAttribute(name) {
    return this.attributes[name];
  }
  setIndex(index) {
    this.index = index instanceof BufferAttribute ? index : new BufferAttribute(index, 1);
    return this;
  }
  getIndex() {
    return this.index;
  }
  translate(x, y, z) {
    const pos = this.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      pos.array[i * 3] += x;
      pos.array[i * 3 + 1] += y;
      pos.array[i * 3 + 2] += z;
    }
    pos.needsUpdate = true;
    return this;
  }
  rotateX(angle) { return this.rotateAxis("x", angle); }
  rotateY(angle) { return this.rotateAxis("y", angle); }
  rotateZ(angle) { return this.rotateAxis("z", angle); }
  rotateAxis(axis, angle) {
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    const turn = (attr) => {
      if (!attr) return;
      for (let i = 0; i < attr.count; i++) {
        const x = attr.array[i * 3];
        const y = attr.array[i * 3 + 1];
        const z = attr.array[i * 3 + 2];
        if (axis === "x") {
          attr.array[i * 3 + 1] = y * c - z * s;
          attr.array[i * 3 + 2] = y * s + z * c;
        } else if (axis === "y") {
          attr.array[i * 3] = x * c + z * s;
          attr.array[i * 3 + 2] = -x * s + z * c;
        } else {
          attr.array[i * 3] = x * c - y * s;
          attr.array[i * 3 + 1] = x * s + y * c;
        }
      }
      attr.needsUpdate = true;
    };
    turn(this.attributes.position);
    turn(this.attributes.normal);
    return this;
  }
  computeVertexNormals() {
    const pos = this.attributes.position;
    const normals = new Float32Array(pos.count * 3);
    const index = this.index;
    const triCount = index ? index.count / 3 : pos.count / 3;
    for (let t = 0; t < triCount; t++) {
      const ia = index ? index.getX(t * 3) : t * 3;
      const ib = index ? index.getX(t * 3 + 1) : t * 3 + 1;
      const ic = index ? index.getX(t * 3 + 2) : t * 3 + 2;
      const ax = pos.getX(ia), ay = pos.getY(ia), az = pos.getZ(ia);
      const bx = pos.getX(ib), by = pos.getY(ib), bz = pos.getZ(ib);
      const cx = pos.getX(ic), cy = pos.getY(ic), cz = pos.getZ(ic);
      const e1x = bx - ax, e1y = by - ay, e1z = bz - az;
      const e2x = cx - ax, e2y = cy - ay, e2z = cz - az;
      const nx = e1y * e2z - e1z * e2y;
      const ny = e1z * e2x - e1x * e2z;
      const nz = e1x * e2y - e1y * e2x;
      for (const i of [ia, ib, ic]) {
        normals[i * 3] += nx;
        normals[i * 3 + 1] += ny;
        normals[i * 3 + 2] += nz;
      }
    }
    for (let i = 0; i < pos.count; i++) {
      const nx = normals[i * 3], ny = normals[i * 3 + 1], nz = normals[i * 3 + 2];
      const len = Math.hypot(nx, ny, nz) || 1;
      normals[i * 3] = nx / len;
      normals[i * 3 + 1] = ny / len;
      normals[i * 3 + 2] = nz / len;
    }
    this.setAttribute("normal", new Float32BufferAttribute(normals, 3));
    return this;
  }
  dispose() {}
}

export class Texture {
  constructor(image = null) {
    this.image = image;
    this.wrapS = ClampToEdgeWrapping;
    this.wrapT = ClampToEdgeWrapping;
    this.repeat = new Vector2(1, 1);
    this.colorSpace = "";
    this.flipY = true;
    this.needsUpdate = true;
    this.version = 0;
    this.anisotropy = 1;
  }
}

export class CanvasTexture extends Texture {
  constructor(canvas) {
    super(canvas);
    this.needsUpdate = true;
  }
}

export class MeshStandardMaterial {
  constructor(options = {}) {
    this.name = options.name || "";
    this.color = new Color(options.color ?? 0xffffff);
    this.emissive = new Color(options.emissive ?? 0x000000);
    this.emissiveIntensity = options.emissiveIntensity ?? 1;
    this.roughness = options.roughness ?? 1;
    this.metalness = options.metalness ?? 0;
    this.map = options.map || null;
    this.side = options.side ?? FrontSide;
    this.alphaTest = options.alphaTest ?? 0;
    this.transparent = !!options.transparent;
    this.opacity = options.opacity ?? 1;
  }
}

export class Object3D {
  constructor() {
    this.id = nextId++;
    this.name = "";
    this.parent = null;
    this.children = [];
    this.position = new Vector3();
    this.scale = new Vector3(1, 1, 1);
    this.scale.setScalar = (s) => this.scale.set(s, s, s);
    this.quaternion = new Quaternion();
    this.rotation = new Euler();
    this.rotation.onChange = () => this.quaternion.setFromEuler(this.rotation);
    this.up = new Vector3(0, 1, 0);
    this.matrix = new Matrix4();
    this.matrixWorld = new Matrix4();
    this.visible = true;
    this.userData = {};
    this.castShadow = false;
    this.receiveShadow = false;
    this.isObject3D = true;
  }
  add(...objects) {
    for (const obj of objects) {
      if (!obj) continue;
      if (obj.parent) obj.parent.remove(obj);
      obj.parent = this;
      this.children.push(obj);
    }
    return this;
  }
  remove(obj) {
    const i = this.children.indexOf(obj);
    if (i >= 0) {
      this.children.splice(i, 1);
      obj.parent = null;
    }
    return this;
  }
  traverse(fn) {
    fn(this);
    for (const child of this.children) child.traverse(fn);
  }
  setVisible(on) {
    this.visible = !!on;
    for (const child of this.children) child.setVisible(on);
  }
  getObjectByName(name) {
    if (this.name === name) return this;
    for (const child of this.children) {
      const found = child.getObjectByName(name);
      if (found) return found;
    }
    return null;
  }
  updateMatrix() {
    this.matrix.compose(this.position, this.quaternion, this.scale);
  }
  updateMatrixWorld(force = false) {
    this.updateMatrix();
    if (this.parent) this.matrixWorld.multiplyMatrices(this.parent.matrixWorld, this.matrix);
    else this.matrixWorld.copy(this.matrix);
    for (const child of this.children) child.updateMatrixWorld(force);
  }
  rotateX(angle) { return this.rotateOnAxis(new Vector3(1, 0, 0), angle); }
  rotateY(angle) { return this.rotateOnAxis(new Vector3(0, 1, 0), angle); }
  rotateZ(angle) { return this.rotateOnAxis(new Vector3(0, 0, 1), angle); }
  rotateOnAxis(axis, angle) {
    const q = new Quaternion().setFromAxisAngle(axis, angle);
    this.quaternion.multiply(q);
    this.rotation.setFromQuaternion(this.quaternion);
    return this;
  }
  lookAt(x, y, z) {
    const target = x instanceof Vector3 ? x : new Vector3(x, y, z);
    this.updateMatrixWorld(true);
    const eye = new Vector3().setFromMatrixPosition(this.matrixWorld);
    const m = new Matrix4();
    if (this.isCamera || this.isLight) m.lookAt(eye, target, this.up);
    else m.lookAt(target, eye, this.up);
    this.quaternion.setFromRotationMatrix(m);
    if (this.parent) {
      const parentQ = new Quaternion().setFromRotationMatrix(this.parent.matrixWorld);
      parentQ.invert?.();
      const inv = new Matrix4().copy(this.parent.matrixWorld).invert();
      const px = inv.elements;
      const sx = Math.hypot(px[0], px[1], px[2]) || 1;
      const sy = Math.hypot(px[4], px[5], px[6]) || 1;
      const sz = Math.hypot(px[8], px[9], px[10]) || 1;
      const rot = new Matrix4();
      rot.elements[0] = px[0] / sx; rot.elements[1] = px[1] / sx; rot.elements[2] = px[2] / sx;
      rot.elements[4] = px[4] / sy; rot.elements[5] = px[5] / sy; rot.elements[6] = px[6] / sy;
      rot.elements[8] = px[8] / sz; rot.elements[9] = px[9] / sz; rot.elements[10] = px[10] / sz;
      const pq = new Quaternion().setFromRotationMatrix(rot);
      pq.x *= -1; pq.y *= -1; pq.z *= -1;
      this.quaternion.multiplyQuaternions(pq, this.quaternion);
    }
    this.rotation.setFromQuaternion(this.quaternion);
    return this;
  }
  clone(recursive = true) {
    const copy = new this.constructor();
    copy.name = this.name;
    copy.position.copy(this.position);
    copy.scale.copy(this.scale);
    copy.quaternion.copy(this.quaternion);
    copy.rotation.setFromQuaternion(this.quaternion);
    copy.visible = this.visible;
    copy.castShadow = this.castShadow;
    copy.receiveShadow = this.receiveShadow;
    copy.userData = { ...this.userData };
    if (this.isMesh) {
      copy.geometry = this.geometry;
      copy.material = this.material;
    }
    if (recursive) {
      for (const child of this.children) copy.add(child.clone(true));
    }
    return copy;
  }
}

export class Group extends Object3D {
  constructor() {
    super();
    this.isGroup = true;
  }
}

export class Mesh extends Object3D {
  constructor(geometry, material) {
    super();
    this.geometry = geometry;
    this.material = material;
    this.isMesh = true;
  }
}

export class InstancedMesh extends Mesh {
  constructor(geometry, material, count) {
    super(geometry, material);
    this.isInstancedMesh = true;
    this.count = count;
    this.instanceMatrix = new Float32Array(count * 16);
    for (let i = 0; i < count; i++) {
      this.instanceMatrix.set([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1], i * 16);
    }
    this.instanceDirty = true;
  }
  setMatrixAt(index, matrix) {
    this.instanceMatrix.set(matrix.elements, index * 16);
    this.instanceDirty = true;
  }
}

export class Scene extends Object3D {
  constructor() {
    super();
    this.isScene = true;
    this.background = new Color(0x000000);
    this.fog = null;
  }
}

export class FogExp2 {
  constructor(color, density = 0.00025) {
    this.color = new Color(color);
    this.density = density;
    this.isFogExp2 = true;
  }
}

class Light extends Object3D {
  constructor(color, intensity) {
    super();
    this.color = new Color(color ?? 0xffffff);
    this.intensity = intensity ?? 1;
    this.isLight = true;
  }
}

export class AmbientLight extends Light {
  constructor(color, intensity) {
    super(color, intensity);
    this.isAmbientLight = true;
  }
}

export class HemisphereLight extends Light {
  constructor(sky, ground, intensity) {
    super(sky, intensity);
    this.groundColor = new Color(ground ?? 0x000000);
    this.isHemisphereLight = true;
  }
}

export class DirectionalLight extends Light {
  constructor(color, intensity) {
    super(color, intensity);
    this.isDirectionalLight = true;
    this.target = new Object3D();
    this.shadow = {
      mapSize: new Vector2(1024, 1024),
      camera: { near: 0.5, far: 500, left: -5, right: 5, top: 5, bottom: -5 },
    };
  }
}

export class PointLight extends Light {
  constructor(color, intensity, distance = 0, decay = 2) {
    super(color, intensity);
    this.distance = distance;
    this.decay = decay;
    this.isPointLight = true;
  }
}

export class SpotLight extends PointLight {
  constructor(color, intensity, distance = 0, angle = Math.PI / 3, penumbra = 0, decay = 2) {
    super(color, intensity, distance, decay);
    this.angle = angle;
    this.penumbra = penumbra;
    this.target = new Object3D();
    this.isSpotLight = true;
    this.isPointLight = false;
  }
}

export class PerspectiveCamera extends Object3D {
  constructor(fov = 50, aspect = 1, near = 0.1, far = 2000) {
    super();
    this.isCamera = true;
    this.fov = fov;
    this.aspect = aspect;
    this.near = near;
    this.far = far;
    this.projectionMatrix = new Matrix4();
    this.matrixWorldInverse = new Matrix4();
    this.updateProjectionMatrix();
  }
  updateProjectionMatrix() {
    this.projectionMatrix.makePerspective(this.fov, this.aspect, this.near, this.far);
  }
  updateMatrixWorld(force) {
    super.updateMatrixWorld(force);
    this.matrixWorldInverse.copy(this.matrixWorld).invert();
  }
}

export class Raycaster {
  constructor() {
    this.ray = { origin: new Vector3(), direction: new Vector3(0, 0, -1) };
  }
  setFromCamera(coords, camera) {
    camera.updateMatrixWorld(true);
    this.ray.origin.setFromMatrixPosition(camera.matrixWorld);
    const dir = new Vector3(coords.x, coords.y, 0.5).applyMatrix4(camera.projectionMatrix.clone().invert());
    dir.applyMatrix4(camera.matrixWorld);
    this.ray.direction.copy(dir).sub(this.ray.origin).normalize();
  }
}

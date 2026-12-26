import * as THREE from "./engine/index.js";
import { barkTexture, bladeTexture, clothTexture, needleTexture } from "./textures.js";

const bark = () => new THREE.MeshStandardMaterial({ map: barkTexture(), roughness: 0.94 });
const needles = () =>
  new THREE.MeshStandardMaterial({
    map: needleTexture(),
    color: 0x3e4a38,
    alphaTest: 0.35,
    side: THREE.DoubleSide,
    roughness: 0.9,
  });

export function pineGeometries() {
  const trunk = new THREE.CylinderGeometry(0.11, 0.32, 8.4, 20);
  trunk.translate(0, 4.2, 0);
  const parts = [];
  for (let i = 0; i < 52; i++) {
    const card = new THREE.PlaneGeometry(3.05 - i * 0.042, 1.5);
    const z = 1.9 + i * 0.125;
    card.rotateX(Math.PI / 2 - 0.55);
    card.rotateZ(i * 0.73);
    card.translate(0, z, 0);
    card.computeVertexNormals();
    parts.push(card);
    const cardB = new THREE.PlaneGeometry(2.5 - i * 0.034, 1.2);
    cardB.rotateX(Math.PI / 2 - 0.72);
    cardB.rotateZ(i * 0.73 + 0.64);
    cardB.translate(0, z + 0.06, 0);
    cardB.computeVertexNormals();
    parts.push(cardB);
  }
  const needleGeo = mergePlanes(parts);
  return { trunk, needles: needleGeo, trunkMat: bark(), needleMat: needles() };
}

function mergePlanes(geometries) {
  const merged = new THREE.BufferGeometry();
  const positions = [];
  const normals = [];
  const uvs = [];
  for (const geo of geometries) {
    const pos = geo.getAttribute("position");
    const nor = geo.getAttribute("normal");
    const uv = geo.getAttribute("uv");
    const index = geo.getIndex();
    for (let i = 0; i < index.count; i++) {
      const v = index.getX(i);
      positions.push(pos.getX(v), pos.getY(v), pos.getZ(v));
      normals.push(nor.getX(v), nor.getY(v), nor.getZ(v));
      uvs.push(uv.getX(v), uv.getY(v));
    }
    geo.dispose();
  }
  merged.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  merged.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  merged.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  return merged;
}

function sleeve() {
  return new THREE.MeshStandardMaterial({ map: clothTexture(), color: 0x1c1e22, roughness: 0.9 });
}

function gloveMat() {
  return new THREE.MeshStandardMaterial({ color: 0x121212, roughness: 0.58, metalness: 0.04 });
}

function addForearm(group, x, y, z, length = 0.28) {
  const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.042, length, 4, 10), sleeve());
  arm.rotation.x = Math.PI / 2.04;
  arm.position.set(x, y, z);
  const cuff = new THREE.Mesh(
    new THREE.CylinderGeometry(0.046, 0.046, 0.028, 12),
    new THREE.MeshStandardMaterial({ color: 0x2a2c30, roughness: 0.72 })
  );
  cuff.rotation.x = Math.PI / 2;
  cuff.position.set(x * 0.35, y + 0.012, z - length * 0.42);
  const strap = new THREE.Mesh(
    new THREE.BoxGeometry(0.07, 0.012, 0.02),
    new THREE.MeshStandardMaterial({ color: 0x0c0c0c, roughness: 0.5 })
  );
  strap.position.set(x * 0.4, y - 0.01, z - length * 0.15);
  group.add(arm, cuff, strap);
}

function addGlove(group, x, y, z, curl = 0) {
  const palm = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.034, 0.09), gloveMat());
  palm.position.set(x, y, z);
  group.add(palm);
  for (let i = 0; i < 4; i++) {
    const finger = new THREE.Mesh(new THREE.CapsuleGeometry(0.009, 0.03, 3, 6), gloveMat());
    finger.rotation.x = Math.PI / 2 + curl;
    finger.position.set(x - 0.024 + i * 0.016, y + 0.01, z - 0.052);
    group.add(finger);
  }
  const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.011, 0.028, 3, 6), gloveMat());
  thumb.rotation.z = 1.15;
  thumb.rotation.x = 0.4;
  thumb.position.set(x + 0.04, y + 0.006, z - 0.008);
  group.add(thumb);
  const knuckle = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.012, 0.02), new THREE.MeshStandardMaterial({ color: 0x1c1c1c, roughness: 0.45 }));
  knuckle.position.set(x, y + 0.02, z - 0.02);
  group.add(knuckle);
}

export function createKnife() {
  const group = new THREE.Group();
  const steel = new THREE.MeshStandardMaterial({ map: bladeTexture(), metalness: 0.88, roughness: 0.2 });
  const bladeShape = new THREE.Shape();
  bladeShape.moveTo(-0.012, 0);
  bladeShape.lineTo(0.016, 0);
  bladeShape.lineTo(0.012, 0.2);
  bladeShape.lineTo(0, 0.32);
  bladeShape.lineTo(-0.008, 0.2);
  bladeShape.closePath();
  const blade = new THREE.Mesh(
    new THREE.ExtrudeGeometry(bladeShape, { depth: 0.0035, bevelEnabled: true, bevelThickness: 0.001, bevelSize: 0.001, bevelSegments: 2 }),
    steel
  );
  blade.rotation.set(-Math.PI / 2, 0, 0.35);
  blade.position.set(0.01, 0.02, -0.04);
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.014, 0.07, 16), steel);
  tip.rotation.x = -Math.PI / 2;
  tip.position.set(0.01, 0.022, -0.36);
  const spine = new THREE.Mesh(
    new THREE.BoxGeometry(0.006, 0.006, 0.24),
    new THREE.MeshStandardMaterial({ color: 0xf4f7f8, metalness: 0.9, roughness: 0.16 })
  );
  spine.position.set(0, 0.044, -0.15);
  const guard = new THREE.Mesh(
    new THREE.BoxGeometry(0.078, 0.012, 0.016),
    new THREE.MeshStandardMaterial({ color: 0x9aa3aa, metalness: 0.7, roughness: 0.28 })
  );
  guard.position.set(0, 0.016, -0.02);
  const handle = new THREE.Mesh(
    new THREE.BoxGeometry(0.024, 0.022, 0.12),
    new THREE.MeshStandardMaterial({ color: 0x3a2a1c, roughness: 0.62 })
  );
  handle.position.set(0, 0.008, 0.055);
  const pommel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.014, 0.014, 0.016, 8),
    new THREE.MeshStandardMaterial({ color: 0x8d949c, metalness: 0.65, roughness: 0.3 })
  );
  pommel.rotation.x = Math.PI / 2;
  pommel.position.set(0, 0.008, 0.12);
  group.add(blade, tip, spine, guard, handle, pommel);
  addGlove(group, 0.004, -0.012, 0.04, 0.15);
  addForearm(group, 0.03, -0.07, 0.24, 0.3);
  return group;
}

export function createPistol() {
  const group = new THREE.Group();
  const metal = new THREE.MeshStandardMaterial({ color: 0x9aa3ab, metalness: 0.78, roughness: 0.26 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x1c2024, metalness: 0.45, roughness: 0.38 });
  const slide = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.042, 0.2), metal);
  slide.position.set(0, 0.034, -0.03);
  const sight = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.012, 0.012), dark);
  sight.position.set(0, 0.06, -0.11);
  const rear = sight.clone();
  rear.position.z = 0.05;
  const frame = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.028, 0.14), dark);
  frame.position.set(0, 0.006, -0.01);
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.04, 18), metal);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 0.03, -0.14);
  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.1, 0.048), new THREE.MeshStandardMaterial({ color: 0x2a241c, roughness: 0.68 }));
  grip.position.set(0, -0.058, 0.035);
  grip.rotation.x = 0.22;
  const trigger = new THREE.Mesh(new THREE.TorusGeometry(0.014, 0.003, 6, 10, Math.PI), metal);
  trigger.position.set(0, -0.012, 0.01);
  trigger.rotation.y = Math.PI / 2;
  group.add(slide, sight, rear, frame, barrel, grip, trigger);
  addGlove(group, 0.002, -0.03, 0.03, 0.35);
  addForearm(group, 0.028, -0.08, 0.2, 0.24);
  return group;
}

export function createRifle() {
  const group = new THREE.Group();
  const dark = new THREE.MeshStandardMaterial({ color: 0x1a1d20, metalness: 0.62, roughness: 0.34 });
  const steel = new THREE.MeshStandardMaterial({ color: 0x3a4046, metalness: 0.78, roughness: 0.26 });
  const edge = new THREE.MeshStandardMaterial({ color: 0x2a2e32, metalness: 0.7, roughness: 0.3 });
  const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.05, 0.3), dark);
  receiver.position.set(0, 0.008, -0.02);
  const cover = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.018, 0.26), edge);
  cover.position.set(0, 0.038, -0.02);
  group.add(receiver, cover);
  for (let i = 0; i < 9; i++) {
    const rib = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.006, 0.01), steel);
    rib.position.set(0, 0.05, 0.08 - i * 0.024);
    group.add(rib);
  }
  const handguard = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.042, 0.2), dark);
  handguard.position.set(0, 0.006, -0.26);
  group.add(handguard);
  for (let i = 0; i < 6; i++) {
    const slot = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.008, 0.012), edge);
    slot.position.set(0, 0.02, -0.18 - i * 0.026);
    group.add(slot);
  }
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.01, 0.34, 20), steel);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 0.016, -0.52);
  const gas = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.2, 14), dark);
  gas.rotation.x = Math.PI / 2;
  gas.position.set(0, 0.038, -0.4);
  const front = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.034, 0.01), steel);
  front.position.set(0, 0.048, -0.66);
  const earL = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.028, 0.012), steel);
  earL.position.set(-0.012, 0.046, -0.66);
  const earR = earL.clone();
  earR.position.x = 0.012;
  const rear = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.016, 0.03), dark);
  rear.position.set(0, 0.046, -0.1);
  const rearNotch = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.012, 0.012), steel);
  rearNotch.position.set(0, 0.056, -0.1);
  const mag = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.14, 0.055), dark);
  mag.position.set(0, -0.078, -0.01);
  mag.rotation.x = 0.28;
  const wood = new THREE.MeshStandardMaterial({ color: 0x8a4e24, roughness: 0.62, metalness: 0.04 });
  const stock = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.062, 0.2), wood);
  stock.position.set(0, -0.006, 0.22);
  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.09, 0.038), wood);
  grip.position.set(0, -0.052, 0.08);
  grip.rotation.x = 0.32;
  const muzzle = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.03, 16), steel);
  muzzle.rotation.x = Math.PI / 2;
  muzzle.position.set(0, 0.016, -0.7);
  group.add(barrel, gas, front, earL, earR, rear, rearNotch, mag, stock, grip, muzzle);
  addGlove(group, 0.012, -0.03, 0.07, 0.45);
  addForearm(group, 0.03, -0.09, 0.24, 0.22);
  return group;
}

export function createWalker() {
  const group = new THREE.Group();
  const skin = new THREE.MeshStandardMaterial({ color: 0x6d7862, roughness: 0.86 });
  const shirt = new THREE.MeshStandardMaterial({ map: clothTexture(), color: 0x8a9094, roughness: 0.9 });
  const pants = new THREE.MeshStandardMaterial({ color: 0x1c2228, roughness: 0.92 });
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 0.46, 6, 16), shirt);
  torso.position.y = 1.14;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.15, 24, 16), skin);
  head.position.y = 1.6;
  const jaw = new THREE.Mesh(new THREE.SphereGeometry(0.08, 16, 10), skin);
  jaw.position.set(0, 1.5, 0.06);
  const legL = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.52, 4, 12), pants);
  legL.position.set(-0.1, 0.42, 0);
  const legR = legL.clone();
  legR.position.x = 0.1;
  const armL = new THREE.Mesh(new THREE.CapsuleGeometry(0.05, 0.48, 4, 12), skin);
  armL.position.set(-0.28, 1.14, 0.16);
  armL.rotation.x = -1.05;
  const armR = armL.clone();
  armR.position.x = 0.28;
  const handL = new THREE.Mesh(new THREE.SphereGeometry(0.055, 12, 8), skin);
  handL.position.set(-0.32, 0.92, 0.38);
  const handR = handL.clone();
  handR.position.x = 0.32;
  const shoeMat = new THREE.MeshStandardMaterial({ color: 0x1a1612, roughness: 0.8 });
  const shoeL = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.08, 0.24), shoeMat);
  shoeL.position.set(-0.1, 0.05, 0.04);
  const shoeR = shoeL.clone();
  shoeR.position.x = 0.1;
  const eyeMat = new THREE.MeshStandardMaterial({ color: 0x220000, emissive: 0xff2a1a, emissiveIntensity: 1.1 });
  const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.024, 10, 8), eyeMat);
  eyeL.position.set(-0.05, 1.62, 0.12);
  const eyeR = eyeL.clone();
  eyeR.position.x = 0.05;
  group.add(torso, head, jaw, legL, legR, armL, armR, handL, handR, shoeL, shoeR, eyeL, eyeR);
  group.userData.limbs = { legL, legR, armL, armR };
  return group;
}

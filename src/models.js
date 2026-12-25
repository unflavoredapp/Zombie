import * as THREE from "three";
import { barkTexture, bladeTexture, clothTexture, needleTexture } from "./textures.js";

const bark = () => new THREE.MeshStandardMaterial({ map: barkTexture(), roughness: 0.94 });
const needles = () =>
  new THREE.MeshStandardMaterial({
    map: needleTexture(),
    alphaTest: 0.35,
    side: THREE.DoubleSide,
    roughness: 0.86,
  });

export function pineGeometries() {
  const trunk = new THREE.CylinderGeometry(0.12, 0.28, 8.2, 8);
  trunk.translate(0, 4.1, 0);
  const parts = [];
  for (let i = 0; i < 28; i++) {
    const card = new THREE.PlaneGeometry(2.5 - i * 0.06, 1.25);
    const z = 2.0 + i * 0.24;
    card.rotateX(Math.PI / 2 - 0.55);
    card.rotateZ(i * 0.85);
    card.translate(0, z, 0);
    card.computeVertexNormals();
    parts.push(card);
    const cardB = new THREE.PlaneGeometry(2.1 - i * 0.05, 1.05);
    cardB.rotateX(Math.PI / 2 - 0.7);
    cardB.rotateZ(i * 0.85 + 0.7);
    cardB.translate(0, z + 0.08, 0);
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
  return new THREE.MeshStandardMaterial({ map: clothTexture(), roughness: 0.88 });
}

export function createKnife() {
  const group = new THREE.Group();
  const blade = new THREE.Mesh(
    new THREE.BoxGeometry(0.008, 0.03, 0.28),
    new THREE.MeshStandardMaterial({ map: bladeTexture(), metalness: 0.86, roughness: 0.22 })
  );
  blade.position.set(0, 0.02, -0.18);
  const tip = new THREE.Mesh(
    new THREE.ConeGeometry(0.016, 0.07, 4),
    new THREE.MeshStandardMaterial({ color: 0xe7eef3, metalness: 0.8, roughness: 0.2 })
  );
  tip.rotation.x = -Math.PI / 2;
  tip.position.set(0, 0.02, -0.34);
  const guard = new THREE.Mesh(
    new THREE.BoxGeometry(0.07, 0.012, 0.014),
    new THREE.MeshStandardMaterial({ color: 0x8d949c, metalness: 0.6, roughness: 0.32 })
  );
  guard.position.set(0, 0.012, -0.03);
  const handle = new THREE.Mesh(
    new THREE.BoxGeometry(0.026, 0.024, 0.12),
    new THREE.MeshStandardMaterial({ color: 0x3a2a1c, roughness: 0.7 })
  );
  handle.position.set(0, 0.006, 0.05);
  const glove = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.045, 0.1), new THREE.MeshStandardMaterial({ color: 0x121212, roughness: 0.72 }));
  glove.position.set(0.01, -0.02, 0.04);
  const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.036, 0.26, 3, 8), sleeve());
  arm.rotation.x = Math.PI / 2;
  arm.position.set(0.02, -0.05, 0.22);
  group.add(blade, tip, guard, handle, glove, arm);
  return group;
}

export function createPistol() {
  const group = new THREE.Group();
  const metal = new THREE.MeshStandardMaterial({ color: 0x9aa3ab, metalness: 0.74, roughness: 0.28 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x24282c, metalness: 0.5, roughness: 0.4 });
  const slide = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.045, 0.2), metal);
  slide.position.set(0, 0.03, -0.02);
  const frame = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.03, 0.15), dark);
  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.1, 0.05), new THREE.MeshStandardMaterial({ color: 0x2c241c, roughness: 0.7 }));
  grip.position.set(0, -0.06, 0.04);
  grip.rotation.x = 0.2;
  const glove = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.05, 0.08), new THREE.MeshStandardMaterial({ color: 0x121212, roughness: 0.72 }));
  glove.position.set(0, -0.04, 0.03);
  const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.034, 0.22, 3, 8), sleeve());
  arm.rotation.x = Math.PI / 2.2;
  arm.position.set(0.02, -0.07, 0.18);
  group.add(slide, frame, grip, glove, arm);
  return group;
}

export function createRifle() {
  const group = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.BoxGeometry(0.04, 0.06, 0.52),
    new THREE.MeshStandardMaterial({ color: 0x2c2824, metalness: 0.35, roughness: 0.46 })
  );
  const barrel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.01, 0.01, 0.26, 8),
    new THREE.MeshStandardMaterial({ color: 0x8d949c, metalness: 0.65, roughness: 0.28 })
  );
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 0.015, -0.36);
  const stock = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.08, 0.18), new THREE.MeshStandardMaterial({ color: 0x5a3a22, roughness: 0.7 }));
  stock.position.set(0, -0.02, 0.3);
  const glove = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.045, 0.08), new THREE.MeshStandardMaterial({ color: 0x121212 }));
  glove.position.set(0.01, -0.03, 0.02);
  const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.034, 0.22, 3, 8), sleeve());
  arm.rotation.x = Math.PI / 2.2;
  arm.position.set(0.02, -0.06, 0.18);
  group.add(body, barrel, stock, glove, arm);
  return group;
}

export function createWalker() {
  const group = new THREE.Group();
  const skin = new THREE.MeshStandardMaterial({ color: 0x6d7862, roughness: 0.86 });
  const shirt = new THREE.MeshStandardMaterial({ map: clothTexture(), color: 0x8a9094, roughness: 0.9 });
  const pants = new THREE.MeshStandardMaterial({ color: 0x1c2228, roughness: 0.92 });
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.18, 0.42, 3, 8), shirt);
  torso.position.y = 1.12;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 8), skin);
  head.position.y = 1.58;
  const legL = new THREE.Mesh(new THREE.CapsuleGeometry(0.07, 0.5, 2, 6), pants);
  legL.position.set(-0.1, 0.4, 0);
  const legR = legL.clone();
  legR.position.x = 0.1;
  const armL = new THREE.Mesh(new THREE.CapsuleGeometry(0.05, 0.46, 2, 6), skin);
  armL.position.set(-0.26, 1.12, 0.14);
  armL.rotation.x = -1.05;
  const armR = armL.clone();
  armR.position.x = 0.26;
  const eyeMat = new THREE.MeshStandardMaterial({ color: 0x220000, emissive: 0xff2a1a, emissiveIntensity: 1.1 });
  const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.025, 6, 4), eyeMat);
  eyeL.position.set(-0.05, 1.6, 0.12);
  const eyeR = eyeL.clone();
  eyeR.position.x = 0.05;
  group.add(torso, head, legL, legR, armL, armR, eyeL, eyeR);
  group.userData.limbs = { legL, legR, armL, armR };
  return group;
}

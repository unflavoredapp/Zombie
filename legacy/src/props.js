import * as THREE from "./engine/index.js";

const mats = {};

function mat(key, color, roughness = 0.72, metalness = 0.05) {
  if (!mats[key]) mats[key] = new THREE.MeshStandardMaterial({ color, roughness, metalness });
  return mats[key];
}

function mesh(geo, material, x, y, z, rx = 0, ry = 0, rz = 0) {
  const node = new THREE.Mesh(geo, material);
  node.position.set(x, y, z);
  node.rotation.set(rx, ry, rz);
  return node;
}

export function createLootMesh(kind) {
  const group = new THREE.Group();
  group.userData.lootKind = kind;
  if (kind === "wood") {
    const wood = mat("wood", 0x6a4528, 0.86);
    for (let i = 0; i < 3; i++) group.add(mesh(new THREE.BoxGeometry(0.62, 0.05, 0.12), wood, 0, 0.04 + i * 0.055, (i - 1) * 0.02, 0, i * 0.08, 0));
  } else if (kind === "scrap") {
    const steel = mat("steel", 0x8b939a, 0.38, 0.7);
    group.add(mesh(new THREE.BoxGeometry(0.28, 0.04, 0.1), steel, 0, 0.04, 0, 0.2, 0.4, 0.1));
    group.add(mesh(new THREE.BoxGeometry(0.18, 0.03, 0.08), steel, 0.06, 0.08, 0.02, -0.3, -0.5, 0.2));
    group.add(mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.22, 8), steel, -0.04, 0.05, -0.02, 1.2, 0.3, 0.2));
  } else if (kind === "fuel" || kind === "jerry") {
    const can = mat(kind, kind === "jerry" ? 0x8d3428 : 0x7a3030, 0.5, 0.2);
    const dark = mat("dark", 0x1a1c1e, 0.45, 0.3);
    const h = kind === "jerry" ? 0.42 : 0.28;
    group.add(mesh(new THREE.BoxGeometry(kind === "jerry" ? 0.22 : 0.16, h, kind === "jerry" ? 0.34 : 0.16), can, 0, h * 0.5, 0));
    group.add(mesh(new THREE.BoxGeometry(0.12, 0.04, 0.04), dark, 0, h + 0.02, 0));
  } else if (kind === "ammo") {
    group.add(mesh(new THREE.BoxGeometry(0.28, 0.14, 0.16), mat("olive", 0x3a4630, 0.7), 0, 0.08, 0));
    group.add(mesh(new THREE.BoxGeometry(0.3, 0.03, 0.17), mat("dark", 0x1a1c1e, 0.45, 0.3), 0, 0.16, 0));
  } else if (kind === "bandage") {
    group.add(mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.16, 12), mat("wrap", 0xd8d0c2, 0.86), 0, 0.08, 0, 0, 0, Math.PI / 2));
  } else if (kind === "cloth") {
    const cloth = mat("cloth", 0xb7aa94, 0.92);
    group.add(mesh(new THREE.BoxGeometry(0.26, 0.05, 0.18), cloth, 0, 0.04, 0, 0, 0.2, 0));
    group.add(mesh(new THREE.BoxGeometry(0.22, 0.04, 0.16), cloth, 0.02, 0.085, 0.01, 0.1, -0.15, 0));
  } else if (kind === "battery") {
    group.add(mesh(new THREE.BoxGeometry(0.28, 0.2, 0.18), mat("dark", 0x1c2220, 0.5, 0.25), 0, 0.11, 0));
    group.add(mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.04, 8), mat("steel", 0x8b939a, 0.38, 0.7), -0.07, 0.23, 0.03));
    group.add(mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.04, 8), mat("brass", 0xb08a3a, 0.35, 0.65), 0.07, 0.23, 0.03));
  } else if (kind === "tire") {
    group.add(mesh(new THREE.TorusGeometry(0.24, 0.08, 8, 16), mat("rubber", 0x141414, 0.92), 0, 0.24, 0, Math.PI / 2, 0, 0));
  } else if (kind === "toolbox") {
    group.add(mesh(new THREE.BoxGeometry(0.4, 0.18, 0.22), mat("tool", 0x8a3428, 0.48, 0.22), 0, 0.1, 0));
    group.add(mesh(new THREE.BoxGeometry(0.1, 0.04, 0.04), mat("dark", 0x1a1c1e, 0.45, 0.3), 0, 0.22, 0));
  } else if (kind === "tape") {
    group.add(mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.04, 14), mat("tape", 0xb8a56a, 0.55), 0, 0.04, 0));
  } else if (kind === "leather") {
    group.add(mesh(new THREE.BoxGeometry(0.24, 0.03, 0.16), mat("leather", 0x6a4630, 0.84), 0, 0.03, 0, 0.05, 0.3, 0));
  } else if (kind === "belt") {
    group.add(mesh(new THREE.TorusGeometry(0.1, 0.018, 6, 14), mat("rubber", 0x141414, 0.92), 0, 0.03, 0, Math.PI / 2, 0, 0));
  } else if (kind === "plugs") {
    const ceramic = mat("ceramic", 0xcfc6b4, 0.42);
    group.add(mesh(new THREE.CylinderGeometry(0.025, 0.018, 0.08, 8), ceramic, -0.04, 0.05, 0));
    group.add(mesh(new THREE.CylinderGeometry(0.025, 0.018, 0.08, 8), ceramic, 0.05, 0.05, 0.02));
  } else if (kind === "scrapkit") {
    group.add(mesh(new THREE.BoxGeometry(0.26, 0.12, 0.18), mat("steel", 0x8b939a, 0.38, 0.7), 0, 0.07, 0));
  } else if (kind === "rifle") {
    const dark = mat("dark", 0x1a1c1e, 0.45, 0.3);
    const wood = mat("wood", 0x6a4528, 0.86);
    group.add(mesh(new THREE.BoxGeometry(0.05, 0.05, 0.42), dark, 0, 0.06, 0));
    group.add(mesh(new THREE.BoxGeometry(0.04, 0.06, 0.16), wood, 0, 0.05, 0.24));
    group.add(mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.28, 8), dark, 0, 0.07, -0.32, Math.PI / 2, 0, 0));
  } else {
    group.add(mesh(new THREE.BoxGeometry(0.28, 0.16, 0.22), mat("crate", 0x6a5338, 0.82), 0, 0.09, 0));
  }
  return group;
}

export const LOOT_MODEL = {
  wood: "loot_wood",
  scrap: "loot_scrap",
  fuel: "loot_fuel",
  ammo: "loot_ammo",
  bandage: "loot_bandage",
  cloth: "loot_cloth",
  parts: "crate",
  battery: "loot_battery",
  tire: "loot_tire",
  plugs: "loot_plugs",
  belt: "loot_belt",
  jerry: "loot_jerry",
  scrapkit: "loot_scrapkit",
  toolbox: "loot_toolbox",
  tape: "loot_tape",
  leather: "loot_leather",
};

export const VALLEY_PROPS = [
  "rock_a", "rock_b", "rock_c", "log", "log_small", "stump", "barrel", "barrel_open",
  "crate", "crate_large", "campfire", "fence", "tent", "workbench", "bedroll",
  "planks", "woodpile", "bucket", "chest",
  "loot_wood", "loot_scrap", "loot_fuel", "loot_ammo", "loot_bandage", "loot_cloth",
  "loot_battery", "loot_tire", "loot_plugs", "loot_belt", "loot_jerry", "loot_scrapkit",
  "loot_toolbox", "loot_tape", "loot_leather",
];

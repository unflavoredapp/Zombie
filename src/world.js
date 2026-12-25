import * as THREE from "three";

function canvasTexture(draw, size = 256) {
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const ctx = c.getContext("2d");
  draw(ctx, size);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function groundTexture() {
  return canvasTexture((ctx, size) => {
    ctx.fillStyle = "#3a4630";
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 900; i++) {
      const shade = 40 + Math.random() * 36;
      ctx.fillStyle = `rgba(${shade + 10}, ${shade + 18}, ${shade}, 0.4)`;
      ctx.fillRect(Math.random() * size, Math.random() * size, 2, 2);
    }
  }, 512);
}

function woodTexture() {
  return canvasTexture((ctx, size) => {
    ctx.fillStyle = "#3a2a1c";
    ctx.fillRect(0, 0, size, size);
    for (let y = 0; y < size; y += 8) {
      ctx.fillStyle = y % 16 === 0 ? "#4a3422" : "#2e2116";
      ctx.fillRect(0, y, size, 7);
    }
  });
}

export function createWorld(scene, quality) {
  const solids = [];
  const loot = [];
  const windows = [];
  const group = new THREE.Group();
  scene.add(group);

  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(140, 140),
    new THREE.MeshStandardMaterial({ map: groundTexture(), roughness: 0.95, metalness: 0 })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = quality !== "low";
  group.add(ground);

  const road = new THREE.Mesh(
    new THREE.PlaneGeometry(8, 70),
    new THREE.MeshStandardMaterial({ color: 0x2c3034, roughness: 0.72 })
  );
  road.rotation.x = -Math.PI / 2;
  road.position.set(8, 0.02, 8);
  group.add(road);

  const wood = woodTexture();
  const cabinMat = new THREE.MeshStandardMaterial({ map: wood, color: 0xc4a078, roughness: 0.82 });
  const darkWood = new THREE.MeshStandardMaterial({ color: 0x2a1d14, roughness: 0.9 });

  function addBox(w, h, d, x, y, z, mat, solid = true) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = quality !== "low";
    mesh.receiveShadow = quality !== "low";
    group.add(mesh);
    if (solid) {
      solids.push({
        minx: x - w / 2,
        maxx: x + w / 2,
        minz: z - d / 2,
        maxz: z + d / 2,
      });
    }
    return mesh;
  }

  // Cabin shell with a south door gap.
  addBox(10.4, 0.2, 8.4, 0, 0.1, -10, darkWood, false);
  addBox(0.35, 2.8, 8.2, -5, 1.4, -10, cabinMat);
  addBox(0.35, 2.8, 8.2, 5, 1.4, -10, cabinMat);
  addBox(10.2, 2.8, 0.35, 0, 1.4, -14, cabinMat);
  addBox(4.1, 2.8, 0.35, -3.05, 1.4, -6, cabinMat);
  addBox(4.1, 2.8, 0.35, 3.05, 1.4, -6, cabinMat);
  addBox(10.6, 0.25, 8.6, 0, 2.9, -10, darkWood, false);

  const roof = new THREE.Mesh(
    new THREE.ConeGeometry(8.2, 2.2, 4),
    new THREE.MeshStandardMaterial({ color: 0x241810, roughness: 0.9 })
  );
  roof.position.set(0, 4.05, -10);
  roof.rotation.y = Math.PI / 4;
  group.add(roof);

  const windowDefs = [
    { id: "north", x: 0, z: -14.3, ix: 0, iz: -13.2 },
    { id: "east", x: 5.3, z: -10, ix: 4.2, iz: -10 },
    { id: "west", x: -5.3, z: -10, ix: -4.2, iz: -10 },
  ];
  for (const def of windowDefs) {
    const frame = new THREE.Mesh(
      new THREE.BoxGeometry(def.id === "north" ? 1.6 : 0.12, 1.1, def.id === "north" ? 0.12 : 1.6),
      new THREE.MeshStandardMaterial({ color: 0x0c0d10, emissive: 0x3a2a12, emissiveIntensity: 0.4 })
    );
    frame.position.set(def.x, 1.5, def.z);
    group.add(frame);
    const boards = new THREE.Group();
    boards.position.set(def.x, 1.5, def.z);
    group.add(boards);
    windows.push({ ...def, hp: 0, max: 3, boards, frame });
  }

  const cabinLight = new THREE.PointLight(0xffc27a, 0, 16, 2);
  cabinLight.position.set(0, 2.2, -10);
  group.add(cabinLight);

  // Broken sedan.
  const car = new THREE.Group();
  car.position.set(7.2, 0, 9.5);
  group.add(car);
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0x6a7380, roughness: 0.4, metalness: 0.35 });
  const body = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.7, 4.4), bodyMat);
  body.position.y = 0.7;
  car.add(body);
  const cabinCar = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.7, 2.1), new THREE.MeshStandardMaterial({ color: 0x1a222c, roughness: 0.3, metalness: 0.2 }));
  cabinCar.position.set(0, 1.3, -0.2);
  car.add(cabinCar);
  const hood = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.08, 1.5), bodyMat);
  hood.position.set(0, 1.35, 1.7);
  hood.rotation.x = -0.9;
  car.add(hood);
  const lamp = new THREE.PointLight(0xffe1b0, 1.4, 8, 2);
  lamp.position.set(0, 1.5, 1.6);
  car.add(lamp);
  for (const side of [-1, 1]) {
    const wheel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.38, 0.38, 0.28, 10),
      new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.8 })
    );
    wheel.rotation.z = Math.PI / 2;
    wheel.position.set(side * 1.05, 0.38, 1.3);
    car.add(wheel);
    const wheel2 = wheel.clone();
    wheel2.position.z = -1.3;
    car.add(wheel2);
  }
  solids.push({ minx: 6.0, maxx: 8.4, minz: 7.2, maxz: 11.8 });

  // Shacks and a watchtower over the road.
  addBox(5, 2.6, 4.2, -16, 1.3, 12, cabinMat);
  addBox(4.4, 2.4, 4, 18, 1.2, -16, new THREE.MeshStandardMaterial({ color: 0x4a4036, roughness: 0.9 }));
  const towerMat = new THREE.MeshStandardMaterial({ color: 0x3a2c20, roughness: 0.9 });
  addBox(0.28, 7.2, 0.28, -3.2, 3.6, 16.2, towerMat);
  addBox(0.28, 7.2, 0.28, -0.6, 3.6, 16.2, towerMat);
  addBox(0.28, 7.2, 0.28, -3.2, 3.6, 18.6, towerMat);
  addBox(0.28, 7.2, 0.28, -0.6, 3.6, 18.6, towerMat);
  addBox(3.4, 0.22, 3.2, -1.9, 7.2, 17.4, towerMat, false);
  addBox(3.6, 0.18, 3.4, -1.9, 8.3, 17.4, new THREE.MeshStandardMaterial({ color: 0x241910 }), false);

  const bench = addBox(1.6, 0.9, 0.7, 2.4, 0.45, -4.6, new THREE.MeshStandardMaterial({ color: 0x5a4330, roughness: 0.85 }));
  bench.userData.bench = true;

  const treeCount = quality === "low" ? 48 : quality === "ultra" ? 110 : 78;
  const trunkGeo = new THREE.CylinderGeometry(0.16, 0.28, 4.6, 5);
  const crownGeo = new THREE.ConeGeometry(1.55, 6.2, 7);
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x2c241c, roughness: 1 });
  const crownMat = new THREE.MeshStandardMaterial({ color: 0x1a2a1c, roughness: 0.92 });
  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);
  const crowns = new THREE.InstancedMesh(crownGeo, crownMat, treeCount);
  const dummy = new THREE.Object3D();
  let planted = 0;
  let guard = 0;
  while (planted < treeCount && guard < 400) {
    guard += 1;
    const x = (Math.random() - 0.5) * 90;
    const z = (Math.random() - 0.5) * 90;
    if (Math.hypot(x, z + 10) < 12) continue;
    if (Math.hypot(x - 7, z - 9) < 8) continue;
    if (Math.abs(x - 8) < 6 && z > -20 && z < 36) continue;
    dummy.position.set(x, 2.3, z);
    dummy.rotation.y = Math.random() * Math.PI;
    dummy.scale.setScalar(0.85 + Math.random() * 0.8);
    dummy.updateMatrix();
    trunks.setMatrixAt(planted, dummy.matrix);
    dummy.position.y = 6.4;
    dummy.updateMatrix();
    crowns.setMatrixAt(planted, dummy.matrix);
    solids.push({ minx: x - 0.35, maxx: x + 0.35, minz: z - 0.35, maxz: z + 0.35 });
    planted += 1;
  }
  group.add(trunks);
  group.add(crowns);

  const lootKinds = {
    wood: 0x8a6232,
    scrap: 0x8d949c,
    fuel: 0xb23a2a,
    ammo: 0xc2a15a,
    bandage: 0xd9d2c5,
    cloth: 0xcfc3ae,
    parts: 0x7f8b78,
    battery: 0x3d4a38,
    tire: 0x1a1a1a,
    plugs: 0xb9b2a4,
    belt: 0x4a4038,
    jerry: 0xa33b2b,
    scrapkit: 0x8d949c,
    toolbox: 0x6a4a32,
    tape: 0xc4b48a,
    leather: 0x6a4630,
    rifle: 0x3d3428,
  };

  function spawnLoot(kind, x, z) {
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(kind === "fuel" ? 0.35 : 0.55, kind === "fuel" ? 0.55 : 0.4, 0.4),
      new THREE.MeshStandardMaterial({
        color: lootKinds[kind],
        emissive: lootKinds[kind],
        emissiveIntensity: 0.15,
        roughness: 0.6,
      })
    );
    mesh.position.set(x, 0.28, z);
    group.add(mesh);
    loot.push({ kind, x, z, mesh, taken: false });
  }

  function scatterLoot(extraScrap) {
    for (const item of loot) {
      if (!item.taken) group.remove(item.mesh);
    }
    loot.length = 0;
    const spots = [
      [-12, 4],
      [-18, 8],
      [-14, 16],
      [16, 4],
      [20, -8],
      [14, -18],
      [-6, 16],
      [2, 18],
      [-22, -6],
      [22, 14],
      [-8, -20],
      [12, 20],
      [0, 6],
      [-20, 18],
    ];
    const kinds = ["wood", "scrap", "fuel", "ammo", "bandage", "cloth", "battery", "tire", "plugs", "belt", "jerry", "scrapkit", "toolbox", "tape", "leather", "rifle"];
    spots.forEach((spot, i) => {
      const kind = kinds[i % kinds.length];
      spawnLoot(kind, spot[0] + (Math.random() - 0.5), spot[1] + (Math.random() - 0.5));
    });
    spawnLoot("rifle", 4.2, -3.2);
    spawnLoot("tape", -3.4, -2.2);
    spawnLoot("leather", 5.5, 1.4);
    if (extraScrap) spawnLoot("scrap", -10, 2);
  }

  function refreshBoards(windowState) {
    while (windowState.boards.children.length) {
      windowState.boards.remove(windowState.boards.children[0]);
    }
    for (let i = 0; i < windowState.hp; i++) {
      const plank = new THREE.Mesh(
        new THREE.BoxGeometry(windowState.id === "north" ? 1.7 : 0.08, 0.16, windowState.id === "north" ? 0.08 : 1.7),
        new THREE.MeshStandardMaterial({ color: 0x6b4a2a, roughness: 0.85 })
      );
      plank.position.y = -0.35 + i * 0.32;
      plank.rotation.z = (i - 1) * 0.08;
      windowState.boards.add(plank);
    }
    windowState.frame.material.emissiveIntensity = windowState.hp > 0 ? 0.05 : 0.55;
  }

  function setCarRepaired(repaired) {
    hood.rotation.x = repaired ? 0 : -0.9;
    hood.position.y = repaired ? 1.08 : 1.35;
    lamp.intensity = repaired ? 2.2 : 1.2;
  }

  scatterLoot(false);

  return {
    group,
    solids,
    loot,
    windows,
    cabinLight,
    car,
    bench: { x: 2.4, z: -4.6 },
    scatterLoot,
    refreshBoards,
    setCarRepaired,
    insideCabin(x, z) {
      return x > -4.7 && x < 4.7 && z > -13.7 && z < -6.3;
    },
  };
}

export function resolveCollision(pos, radius, solids) {
  for (const s of solids) {
    const nearestX = Math.max(s.minx, Math.min(pos.x, s.maxx));
    const nearestZ = Math.max(s.minz, Math.min(pos.z, s.maxz));
    let dx = pos.x - nearestX;
    let dz = pos.z - nearestZ;
    const inside = pos.x > s.minx && pos.x < s.maxx && pos.z > s.minz && pos.z < s.maxz;
    if (inside) {
      const left = pos.x - s.minx;
      const right = s.maxx - pos.x;
      const near = pos.z - s.minz;
      const far = s.maxz - pos.z;
      const m = Math.min(left, right, near, far);
      if (m === left) pos.x = s.minx - radius;
      else if (m === right) pos.x = s.maxx + radius;
      else if (m === near) pos.z = s.minz - radius;
      else pos.z = s.maxz + radius;
      continue;
    }
    const d2 = dx * dx + dz * dz;
    if (d2 > 0 && d2 < radius * radius) {
      const d = Math.sqrt(d2);
      const push = (radius - d) / d;
      pos.x += dx * push;
      pos.z += dz * push;
    }
  }
  const limit = 46;
  pos.x = Math.max(-limit, Math.min(limit, pos.x));
  pos.z = Math.max(-limit, Math.min(limit, pos.z));
}

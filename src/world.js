import * as THREE from "./engine/index.js";
import { pineGeometries } from "./models.js";
import { asphaltTexture, groundTexture, needleTexture } from "./textures.js";

function mergeNeedleCards(geometries) {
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
  }
  merged.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  merged.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  merged.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  return merged;
}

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

  const groundMap = groundTexture();
  groundMap.repeat.set(22, 22);
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(160, 160, 28, 28),
    new THREE.MeshStandardMaterial({ map: groundMap, color: 0x8d9078, roughness: 0.96, metalness: 0, side: THREE.DoubleSide })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = quality !== "low";
  group.add(ground);

  const roadMap = asphaltTexture();
  roadMap.repeat.set(2, 14);
  const road = new THREE.Mesh(
    new THREE.PlaneGeometry(7.4, 78),
    new THREE.MeshStandardMaterial({ map: roadMap, roughness: 0.86, metalness: 0.04 })
  );
  road.rotation.x = -Math.PI / 2;
  road.position.set(8, 0.025, 6);
  road.receiveShadow = quality !== "low";
  group.add(road);

  const shoulder = new THREE.MeshStandardMaterial({ color: 0x4a4638, roughness: 0.95 });
  for (const side of [-1, 1]) {
    const edge = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 78), shoulder);
    edge.rotation.x = -Math.PI / 2;
    edge.position.set(8 + side * 4.2, 0.02, 6);
    group.add(edge);
  }

  const sign = new THREE.Group();
  sign.userData.placeholder = "sign";
  sign.position.set(12.2, 0, 2.4);
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 2.2, 6), new THREE.MeshStandardMaterial({ color: 0x3a342c }));
  post.position.y = 1.1;
  const diamond = new THREE.Mesh(
    new THREE.BoxGeometry(0.7, 0.7, 0.06),
    new THREE.MeshStandardMaterial({ color: 0xe0b43a, roughness: 0.55 })
  );
  diamond.position.y = 2.15;
  diamond.rotation.z = Math.PI / 4;
  sign.add(post, diamond);
  group.add(sign);

  const bill = document.createElement("canvas");
  bill.width = 512;
  bill.height = 256;
  const bctx = bill.getContext("2d");
  bctx.fillStyle = "#d8d0c2";
  bctx.fillRect(0, 0, 512, 256);
  bctx.fillStyle = "#2a2420";
  bctx.font = "bold 42px sans-serif";
  bctx.fillText("HARLAN VALLEY", 36, 90);
  bctx.font = "28px sans-serif";
  bctx.fillText("ROUTE 9  ·  NEXT SERVICES 42 MI", 36, 150);
  bctx.fillStyle = "#8a2a24";
  bctx.fillRect(36, 180, 180, 10);
  const billTex = new THREE.CanvasTexture(bill);
  billTex.colorSpace = THREE.SRGBColorSpace;
  const board = new THREE.Mesh(
    new THREE.PlaneGeometry(4.6, 2.3),
    new THREE.MeshStandardMaterial({ map: billTex, roughness: 0.8 })
  );
  board.position.set(13.6, 2.6, 16);
  board.rotation.y = -0.7;
  board.userData.placeholder = "billboard";
  group.add(board);
  const billPost = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.4, 0.16), new THREE.MeshStandardMaterial({ color: 0x3a3028 }));
  billPost.position.set(13.6, 1.2, 16);
  billPost.userData.placeholder = "billboard";
  group.add(billPost);

  const wood = woodTexture();
  const cabinMat = new THREE.MeshStandardMaterial({ map: wood, color: 0xc4a078, roughness: 0.82 });
  const darkWood = new THREE.MeshStandardMaterial({ color: 0x2a1d14, roughness: 0.9 });

  let taggingCabin = true;
  function addBox(w, h, d, x, y, z, mat, solid = true) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = quality !== "low";
    mesh.receiveShadow = quality !== "low";
    if (taggingCabin) mesh.userData.cabinPart = true;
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
  roof.userData.cabinPart = true;
  group.add(roof);
  taggingCabin = false;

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
  car.userData.placeholder = "sedan";
  group.add(car);
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0xb7b3a8, roughness: 0.48, metalness: 0.28 });
  const body = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.7, 4.4), bodyMat);
  body.position.y = 0.7;
  car.add(body);
  const cabinCar = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.62, 2.0), new THREE.MeshStandardMaterial({ color: 0x243038, roughness: 0.28, metalness: 0.25 }));
  cabinCar.position.set(0, 1.28, -0.35);
  car.add(cabinCar);
  const roofCar = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.08, 1.7), bodyMat);
  roofCar.position.set(0, 1.62, -0.35);
  car.add(roofCar);
  const bumper = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.18, 0.18), new THREE.MeshStandardMaterial({ color: 0x2a3036, metalness: 0.4, roughness: 0.45 }));
  bumper.position.set(0, 0.42, 2.2);
  car.add(bumper);
  const lightL = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.14, 0.06), new THREE.MeshStandardMaterial({ color: 0xffe1b0, emissive: 0xffc27a, emissiveIntensity: 0.8 }));
  lightL.position.set(-0.7, 0.72, 2.22);
  const lightR = lightL.clone();
  lightR.position.x = 0.7;
  car.add(lightL, lightR);
  const hood = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.08, 1.5), bodyMat);
  hood.position.set(0, 1.35, 1.7);
  hood.rotation.x = -0.9;
  car.add(hood);
  const lamp = new THREE.PointLight(0xffe1b0, 1.4, 8, 2);
  lamp.position.set(0, 1.5, 1.6);
  car.add(lamp);
  for (const side of [-1, 1]) {
    const wheel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.38, 0.38, 0.28, 24),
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

  // Roadside shelter and a stalled pickup, matching the Harlan Valley approach.
  const shelterWood = new THREE.MeshStandardMaterial({ map: wood, color: 0xb08962, roughness: 0.86 });
  const shelterRoof = new THREE.MeshStandardMaterial({ color: 0x3a2c22, roughness: 0.9 });
  for (const [px, pz] of [[-4.6, 3.2], [-1.4, 3.2], [-4.6, 7.4], [-1.4, 7.4]]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.5, 0.16), shelterWood);
    post.position.set(px, 1.25, pz);
    post.castShadow = quality !== "low";
    group.add(post);
    solids.push({ minx: px - 0.16, maxx: px + 0.16, minz: pz - 0.16, maxz: pz + 0.16 });
  }
  const shelterTop = new THREE.Mesh(new THREE.BoxGeometry(4.1, 0.12, 5.0), shelterRoof);
  shelterTop.position.set(-3.0, 2.58, 5.3);
  shelterTop.rotation.z = 0.04;
  group.add(shelterTop);
  const picnic = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.08, 0.7), shelterWood);
  picnic.position.set(-3.0, 0.78, 5.2);
  group.add(picnic);
  for (const side of [-0.55, 0.55]) {
    const benchSeat = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.06, 0.28), shelterWood);
    benchSeat.position.set(-3.0, 0.46, 5.2 + side);
    group.add(benchSeat);
  }

  const truck = new THREE.Group();
  truck.position.set(13.4, 0, -6.5);
  truck.rotation.y = 0.35;
  const truckPaint = new THREE.MeshStandardMaterial({ color: 0xd5d0c6, roughness: 0.5, metalness: 0.18 });
  const truckBed = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.7, 2.3), truckPaint);
  truckBed.position.set(0, 0.78, 0.85);
  const truckCab = new THREE.Mesh(new THREE.BoxGeometry(1.95, 0.85, 1.5), truckPaint);
  truckCab.position.set(0, 1.15, -0.85);
  const truckGlass = new THREE.Mesh(
    new THREE.BoxGeometry(1.7, 0.5, 0.08),
    new THREE.MeshStandardMaterial({ color: 0x1a242c, roughness: 0.2, metalness: 0.3 })
  );
  truckGlass.position.set(0, 1.28, -1.58);
  truck.add(truckBed, truckCab, truckGlass);
  for (const side of [-1, 1]) {
    for (const zOff of [-1.15, 1.25]) {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.28, 24), new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.85 }));
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(side * 1.02, 0.4, zOff);
      truck.add(wheel);
    }
  }
  group.add(truck);
  solids.push({ minx: 12.1, maxx: 14.7, minz: -8.2, maxz: -4.8 });

  const treeCount = quality === "low" ? 70 : quality === "ultra" ? 120 : 96;
  const pine = pineGeometries();
  const trunks = new THREE.InstancedMesh(pine.trunk, pine.trunkMat, treeCount);
  const crowns = new THREE.InstancedMesh(pine.needles, pine.needleMat, treeCount);
  const dummy = new THREE.Object3D();
  const treeSlots = [];
  let planted = 0;
  let guard = 0;
  while (planted < treeCount && guard < 800) {
    guard += 1;
    const x = (Math.random() - 0.5) * 90;
    const z = (Math.random() - 0.5) * 90;
    if (Math.hypot(x, z + 10) < 12) continue;
    if (Math.hypot(x - 7, z - 9) < 8) continue;
    if (Math.abs(x - 8) < 3.6 && z > -28 && z < 42) continue;
    const scale = 0.95 + Math.random() * 0.28;
    const yaw = Math.random() * Math.PI;
    dummy.rotation.set(0, yaw, 0);
    dummy.scale.setScalar(scale);
    dummy.position.set(x, 0, z);
    dummy.updateMatrix();
    trunks.setMatrixAt(planted, dummy.matrix);
    crowns.setMatrixAt(planted, dummy.matrix);
    treeSlots.push({ x, z, scale, yaw });
    solids.push({ minx: x - 0.35, maxx: x + 0.35, minz: z - 0.35, maxz: z + 0.35 });
    planted += 1;
  }
  trunks.userData.placeholder = "trees";
  crowns.userData.placeholder = "trees";
  group.add(trunks, crowns);

  const grassCount = quality === "low" ? 160 : 340;
  const grass = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(0.18, 0.62),
    new THREE.MeshStandardMaterial({ color: 0x3a4630, roughness: 1, side: THREE.DoubleSide }),
    grassCount
  );
  for (let i = 0; i < grassCount; i++) {
    dummy.position.set((Math.random() - 0.5) * 70, 0.28, (Math.random() - 0.5) * 70);
    dummy.rotation.set(0, Math.random() * Math.PI, 0);
    dummy.scale.set(0.45, 0.45 + Math.random() * 0.4, 1);
    dummy.updateMatrix();
    grass.setMatrixAt(i, dummy.matrix);
  }
  group.add(grass);

  const corpseSkin = new THREE.MeshStandardMaterial({ color: 0x6a6458, roughness: 0.9 });
  const corpseCloth = new THREE.MeshStandardMaterial({ color: 0x2a3034, roughness: 0.92 });
  const corpseSpots = [[11.4, 28.6, 1.35], [4.4, 22.8, -0.7], [-12.6, 13.4, 0.8]];
  for (const [cx, cz, yaw] of corpseSpots) {
    const body = new THREE.Group();
    body.userData.placeholder = "corpse";
    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 0.55, 4, 10), corpseCloth);
    torso.rotation.z = Math.PI / 2;
    torso.position.y = 0.22;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.14, 16, 12), corpseSkin);
    head.position.set(0.48, 0.16, 0.04);
    const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.07, 0.42, 3, 8), corpseCloth);
    leg.rotation.z = Math.PI / 2;
    leg.position.set(-0.42, 0.12, 0.08);
    body.add(torso, head, leg);
    body.position.set(cx, 0, cz);
    body.rotation.y = yaw;
    group.add(body);
  }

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

  let hoodMesh = hood;
  let hoodOpen = { x: -0.9, y: 1.35 };
  let hoodShut = { x: 0, y: 1.08 };

  function setCarRepaired(repaired) {
    if (hoodMesh) {
      hoodMesh.rotation.x = repaired ? hoodShut.x : hoodOpen.x;
      hoodMesh.position.y = repaired ? hoodShut.y : hoodOpen.y;
    }
    lamp.intensity = repaired ? 2.2 : 1.2;
  }

  function hidePlaceholder(kind) {
    group.traverse((node) => {
      if (node.userData && node.userData.placeholder === kind) node.visible = false;
    });
  }

  function applyAssets(assets) {
    if (!assets) return;
    if (assets.pine) {
      hidePlaceholder("trees");
      const variants = [assets.pine, assets.pine_b || assets.pine];
      const buckets = variants.map(() => []);
      treeSlots.forEach((slot, i) => buckets[i % variants.length].push(slot));
      variants.forEach((source, variant) => {
        source.updateMatrixWorld(true);
        const parts = [];
        source.traverse((node) => {
          if (node.isMesh) parts.push(node);
        });
        const planted = new THREE.Object3D();
        const local = new THREE.Matrix4();
        const slots = buckets[variant];
        for (const part of parts) {
          const material = part.material;
          if (material && material.map) {
            material.alphaTest = Math.max(material.alphaTest || 0, 0.4);
            material.side = THREE.DoubleSide;
            material.transparent = false;
          }
          if (material && material.name === "Bark") material.color.setHex(0x3a2c24);
          if (material && material.name === "Needles") material.color.setHex(0x6e7864);
          const batch = new THREE.InstancedMesh(part.geometry, material, slots.length);
          batch.userData.nearOnly = 30;
          slots.forEach((slot, i) => {
            planted.position.set(slot.x, 0, slot.z);
            planted.rotation.set(0, slot.yaw, 0);
            planted.scale.setScalar(slot.scale);
            planted.updateMatrix();
            local.multiplyMatrices(planted.matrix, part.matrixWorld);
            batch.setMatrixAt(i, local);
          });
          batch.castShadow = false;
          batch.receiveShadow = false;
          group.add(batch);
        }
      });
      const barkMat = new THREE.MeshStandardMaterial({ color: 0x2a211c, roughness: 0.95 });
      const needleMat = new THREE.MeshStandardMaterial({
        map: needleTexture(),
        color: 0x2a3828,
        alphaTest: 0.35,
        side: THREE.DoubleSide,
        roughness: 0.92,
      });
      const farTrunk = new THREE.CylinderGeometry(0.08, 0.2, 15.5, 8);
      farTrunk.translate(0, 7.75, 0);
      const farCards = [];
      for (let i = 0; i < 7; i++) {
        const card = new THREE.PlaneGeometry(2.4 - i * 0.18, 2.2);
        card.rotateX(Math.PI / 2 - 0.2);
        card.rotateY(i * 0.7);
        card.translate(0, 5.2 + i * 1.35, 0);
        farCards.push(card);
      }
      const plantedFar = new THREE.Object3D();
      const farTrunks = new THREE.InstancedMesh(farTrunk, barkMat, treeSlots.length);
      const farNeedles = new THREE.InstancedMesh(mergeNeedleCards(farCards), needleMat, treeSlots.length);
      treeSlots.forEach((slot, i) => {
        plantedFar.position.set(slot.x, 0, slot.z);
        plantedFar.rotation.set(0, slot.yaw, 0);
        plantedFar.scale.setScalar(slot.scale);
        plantedFar.updateMatrix();
        farTrunks.setMatrixAt(i, plantedFar.matrix);
        farNeedles.setMatrixAt(i, plantedFar.matrix);
      });
      farTrunks.userData.farOnly = 26;
      farNeedles.userData.farOnly = 26;
      group.add(farTrunks, farNeedles);
    }
    if (assets.corpse) {
      hidePlaceholder("corpse");
      for (const [cx, cz, yaw] of corpseSpots) {
        const body = assets.corpse.clone(true);
        body.position.set(cx, 0, cz);
        body.rotation.y = yaw;
        group.add(body);
      }
    }
    if (assets.sedan) {
      car.visible = false;
      const sedan = assets.sedan.clone(true);
      sedan.position.set(7.2, 0, 9.5);
      // Blender nose is -Y; glTF yup puts that on -Z. Road runs along Z.
      sedan.rotation.y = Math.PI;
      group.add(sedan);
      const nextHood = sedan.getObjectByName("Hood");
      if (nextHood) {
        hoodMesh = nextHood;
        hoodOpen = { x: nextHood.rotation.x, y: nextHood.position.y };
        hoodShut = { x: 0, y: nextHood.position.y - 0.18 };
      }
    }
    if (assets.cabin) {
      group.traverse((node) => {
        if (node.userData && node.userData.cabinPart) node.visible = false;
      });
      const cabin = assets.cabin.clone(true);
      cabin.position.set(0, 0, -10);
      group.add(cabin);
    }
    if (assets.billboard) {
      hidePlaceholder("billboard");
      const bill = assets.billboard.clone(true);
      bill.position.set(13.6, 0, 16);
      bill.rotation.y = -0.7;
      group.add(bill);
    }
    if (assets.sign) {
      hidePlaceholder("sign");
      const marker = assets.sign.clone(true);
      marker.position.set(12.2, 0, 2.4);
      group.add(marker);
    }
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
    applyAssets,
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

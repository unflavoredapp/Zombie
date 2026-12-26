import * as THREE from "./engine/index.js";
import { ACHIEVEMENTS, LIGHTS, PERKS, RECIPES, SUPPLIES, SURVIVORS } from "./data.js";
import { loadGameModels } from "./assets.js";
import { createKnife, createPistol, createRifle, createWalker } from "./models.js";
import { createWorld, resolveCollision } from "./world.js";
import { activeMap, assetInfo, loadMaps, newPlacement, saveMaps } from "./mapstore.js";

const DAY_LEN = 264;
const NIGHT_LEN = 55;

function perkMods(profile) {
  const mods = { health: 0, stamina: 0, heal: 0, xp: 0, speed: 0, quiet: 0, recoil: 0, reload: 0, search: 0, wood: 0 };
  for (const id of profile.perks) {
    const perk = PERKS.find((p) => p.id === id);
    if (!perk) continue;
    for (const [k, v] of Object.entries(perk.apply)) mods[k] += v;
  }
  return mods;
}

let walkerTemplate = null;
let modelAssets = null;

function makeZombieMesh() {
  if (walkerTemplate) {
    const clone = walkerTemplate.clone(true);
    const legL = clone.getObjectByName("LegL");
    const legR = clone.getObjectByName("LegR");
    clone.userData.limbs = legL && legR ? { legL, legR } : null;
    return clone;
  }
  return createWalker();
}

function addHand(group, side = 1) {
  const skin = new THREE.MeshStandardMaterial({ color: 0xc4a48a, roughness: 0.72 });
  const sleeve = new THREE.MeshStandardMaterial({ color: 0x1c1e20, roughness: 0.88 });
  const glove = new THREE.MeshStandardMaterial({ color: 0x141414, roughness: 0.78 });
  const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.038, 0.2, 3, 6), sleeve);
  arm.rotation.x = Math.PI / 2;
  arm.position.set(side * 0.02, -0.08, 0.16);
  const hand = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.038, 0.09), glove);
  hand.position.set(0, -0.03, 0.03);
  const wrist = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.032, 0.04), skin);
  wrist.position.set(0, -0.012, 0.08);
  group.add(arm, hand, wrist);
}

export function createGame({ canvas, profile, audio, input, onHud, onEnd, onBench, onSupplies, onAchieve, onInventory, onMap }) {
  const renderer = new THREE.Renderer({ canvas });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.92;
  renderer.shadowMap.enabled = !!profile.settings.shadows && profile.settings.quality !== "low";
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x8d969c);
  scene.fog = new THREE.FogExp2(0x8d969c, 0.034);

  const camera = new THREE.PerspectiveCamera(profile.settings.fov, 1, 0.08, 120);
  scene.add(camera);

  const hemi = new THREE.HemisphereLight(0xd5dee6, 0x3c4034, 0.72);
  scene.add(hemi);
  const ambient = new THREE.AmbientLight(0xc5ced4, 0.34);
  scene.add(ambient);
  const viewFill = new THREE.PointLight(0xffe6c8, 0.28, 3, 2);
  viewFill.position.set(0.2, 0.1, 0.2);
  camera.add(viewFill);
  const sun = new THREE.DirectionalLight(0xffe2c0, 0.8);
  sun.position.set(20, 30, 10);
  sun.castShadow = renderer.shadowMap.enabled;
  if (sun.castShadow) {
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.near = 1;
    sun.shadow.camera.far = 80;
    sun.shadow.camera.left = -30;
    sun.shadow.camera.right = 30;
    sun.shadow.camera.top = 30;
    sun.shadow.camera.bottom = -30;
  }
  scene.add(sun);

  const world = createWorld(scene, profile.settings.quality);
  for (const w of world.windows) world.refreshBoards(w);

  const flashlight = new THREE.SpotLight(0xffd7a1, 0, 28, 0.48, 0.4, 1.2);
  flashlight.position.set(0.1, -0.05, 0.1);
  const flashTarget = new THREE.Object3D();
  flashTarget.position.set(0, 0, -1);
  camera.add(flashlight);
  camera.add(flashTarget);
  flashlight.target = flashTarget;

  const gun = createPistol();
  gun.scale.setScalar(1.15);
  gun.position.set(0.28, -0.26, -0.46);
  gun.rotation.y = -0.08;
  camera.add(gun);

  const rifle = createRifle();
  rifle.scale.setScalar(2.15);
  rifle.position.set(0.05, -0.32, -0.42);
  camera.add(rifle);

  const knife = createKnife();
  knife.scale.setScalar(1.15);
  knife.position.set(0.3, -0.22, -0.4);
  knife.rotation.z = -0.55;
  knife.rotation.x = 0.35;
  knife.rotation.y = 0.15;
  camera.add(knife);

  loadGameModels()
    .then((assets) => {
      modelAssets = assets;
      world.applyAssets(assets);
      refreshMap();
      if (assets.walker) walkerTemplate = assets.walker;
      if (assets.rifle) {
        while (rifle.children.length) rifle.remove(rifle.children[0]);
        const model = assets.rifle.clone(true);
        model.traverse((node) => {
          if (node.isMesh && node.material) {
            node.material.side = THREE.DoubleSide;
            node.frustumCulled = false;
          }
        });
        rifle.add(model);
        rifle.userData.asset = true;
        rifle.scale.setScalar(1.02);
        rifle.position.set(0.11, -0.15, -0.4);
        rifle.rotation.set(0.03, Math.PI, 0);
      }
    })
    .catch((err) => {
      console.warn("Model load failed, using procedural meshes", err);
    });

  const muzzle = new THREE.PointLight(0xffd2a1, 0, 6, 2);
  muzzle.position.set(0.28, -0.2, -0.8);
  camera.add(muzzle);

  const survivor = SURVIVORS.find((s) => s.id === profile.survivor) || SURVIVORS[0];
  const mods = perkMods(profile);
  const lightDef = LIGHTS.find((l) => l.id === profile.light) || LIGHTS[0];
  flashlight.color.setHex(lightDef.color);

  const state = {
    mode: "attract",
    running: false,
    paused: false,
    phase: "day",
    dayIndex: 1,
    phaseTime: 0,
    nights: 0,
    yaw: 0.2,
    pitch: -0.05,
    pos: new THREE.Vector3(1.5, 0, 2),
    velY: 0,
    grounded: true,
    crouch: false,
    health: 100 + mods.health,
    maxHealth: 100 + mods.health,
    stamina: 100,
    mag: 8,
    reserve: 24,
    wood: survivor.bonus.wood || 0,
    scrap: 0,
    fuel: 0,
    bandages: 0,
    cloth: 0,
    parts: 0,
    rope: 0,
    powder: 0,
    shells: 0,
    nails: 0,
    tape: 0,
    leather: 0,
    armor: 0,
    armorMax: 0,
    pack: false,
    hasRifle: false,
    rifleMag: 0,
    rifleReserve: 0,
    weapon: "knife",
    downed: false,
    downLockReleased: false,
    bleed: 0,
    killSkull: 0,
    hitKind: "",
    toast: "",
    toastT: 0,
    headshots: 0,
    damageTaken: 0,
    waypoint: null,
    ping: null,
    tracked: "",
    nearBench: false,
    carParts: { battery: false, tire: false, plugs: false, belt: false, jerry: false, scrapkit: false, toolbox: false },
    traveled: 0,
    woodFound: 0,
    scrapFound: 0,
    kills: 0,
    carRepaired: false,
    escaped: false,
    dead: false,
    reloadT: 0,
    fireCd: 0,
    hurtFlash: 0,
    prompt: "",
    message: "",
    messageT: 0,
    bannerT: 0,
    stepT: 0,
    interactHold: 0,
    difficulty: "nightfall",
    startedAt: 0,
    godMode: false,
    noClip: false,
    oneHit: false,
    fogLock: null,
  };

  if (profile.loadout === "spareAmmo") state.reserve += 16;
  if (profile.loadout === "kit") state.bandages += 1;
  if (profile.loadout === "boards") state.wood += 2;

  const zombies = [];
  const raycaster = new THREE.Raycaster();
  let mapStore = loadMaps();
  let studioTool = "place";
  let studioAsset = "crate";
  let studioSelected = "";
  let studioQuery = "";
  const studioHold = { x: 0, z: 0, up: 0 };
  const studioLook = { x: 0, y: 0 };
  const selectMark = new THREE.Mesh(
    new THREE.TorusGeometry(1.05, 0.08, 8, 24),
    new THREE.MeshStandardMaterial({ color: 0xe0c48a, emissive: 0xe0c48a, emissiveIntensity: 0.8, roughness: 0.4 })
  );
  selectMark.rotation.x = -Math.PI / 2;
  selectMark.position.y = 0.06;
  selectMark.visible = false;
  scene.add(selectMark);

  function currentMap() {
    return activeMap(mapStore);
  }

  function persistMap() {
    saveMaps(mapStore);
    refreshMap();
  }

  function refreshMap() {
    const map = currentMap();
    const stamped = {
      ...map,
      placements: (map.placements || []).map((item) => ({
        ...item,
        solid: item.solid != null ? item.solid : assetInfo(item.asset).solid,
      })),
    };
    world.applyStudioMap(stamped, modelAssets);
    syncSelectMark();
  }

  function syncSelectMark() {
    const item = (currentMap().placements || []).find((entry) => entry.id === studioSelected);
    if (!item || state.mode !== "studio") {
      selectMark.visible = false;
      return;
    }
    selectMark.visible = true;
    selectMark.position.set(item.x, 0.05, item.z);
    selectMark.scale.setScalar(Math.max(1, assetInfo(item.asset).solid || 1));
  }

  function resize() {
    const w = canvas.clientWidth || window.innerWidth;
    const h = canvas.clientHeight || window.innerHeight;
    const scale = profile.settings.renderScale || 1;
    const cap = profile.settings.quality === "low" ? 1 : profile.settings.quality === "ultra" ? 2 : 1.5;
    const pr = Math.min(window.devicePixelRatio || 1, cap) * scale;
    renderer.setPixelRatio(pr);
    renderer.setSize(w, h, false);
    camera.aspect = w / Math.max(1, h);
    camera.fov = profile.settings.fov;
    camera.updateProjectionMatrix();
  }

  function say(text, seconds = 3) {
    state.message = text;
    state.messageT = seconds;
    state.bannerT = Math.max(state.bannerT, seconds);
  }

  function difficultyScale() {
    if (state.difficulty === "ember") return { hp: 0.8, count: 0.75, speed: 0.9 };
    if (state.difficulty === "blackout") return { hp: 1.25, count: 1.3, speed: 1.12 };
    return { hp: 1, count: 1, speed: 1 };
  }

  function spawnDay() {
    const scale = difficultyScale();
    for (let i = 0; i < 5; i++) {
      const ang = (i / 5) * Math.PI * 2 + 0.4;
      const dist = 26 + Math.random() * 8;
      const mesh = makeZombieMesh();
      mesh.position.set(Math.cos(ang) * dist, 0, Math.sin(ang) * dist);
      scene.add(mesh);
      zombies.push({
        mesh,
        hp: 28 * scale.hp,
        speed: 0.85 * scale.speed,
        attackCd: 0,
        boardCd: 0,
        dead: false,
        deadT: 0,
        bob: Math.random() * 10,
      });
    }
  }

  function spawnWave() {
    const scale = difficultyScale();
    const count = Math.round((6 + state.dayIndex * 3) * scale.count);
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2 + Math.random();
      const dist = 28 + Math.random() * 10;
      const mesh = makeZombieMesh();
      mesh.position.set(Math.cos(ang) * dist, 0, Math.sin(ang) * dist);
      scene.add(mesh);
      zombies.push({
        mesh,
        hp: (38 + state.dayIndex * 8) * scale.hp,
        speed: (1.45 + Math.random() * 0.4 + state.dayIndex * 0.08) * scale.speed,
        attackCd: 0,
        boardCd: 0,
        dead: false,
        deadT: 0,
        bob: Math.random() * 10,
      });
    }
    audio.groan();
  }

  function clearZombies() {
    for (const z of zombies) scene.remove(z.mesh);
    zombies.length = 0;
  }

  function startRun(options) {
    state.mode = "run";
    state.running = true;
    state.paused = false;
    state.phase = "day";
    state.dayIndex = 1;
    state.phaseTime = 0;
    state.nights = 0;
    state.yaw = 0;
    state.pitch = -0.02;
    state.pos.set(8.05, 0, 34.2);
    state.velY = 0;
    state.health = state.maxHealth;
    state.stamina = 100;
    state.mag = 8;
    state.reserve = 24 + (profile.loadout === "spareAmmo" ? 16 : 0);
    state.wood = (survivor.bonus.wood || 0) + (profile.loadout === "boards" ? 2 : 0);
    state.scrap = 0;
    state.fuel = 0;
    state.bandages = profile.loadout === "kit" ? 1 : 0;
    state.cloth = 0;
    state.parts = 0;
    state.rope = 0;
    state.powder = 0;
    state.shells = 0;
    state.nails = 0;
    state.tape = 0;
    state.leather = 0;
    state.armor = 0;
    state.armorMax = 0;
    state.pack = false;
    state.hasRifle = true;
    state.rifleMag = 10;
    state.rifleReserve = 0;
    state.weapon = "rifle";
    state.downed = false;
    state.downLockReleased = false;
    state.bleed = 0;
    state.killSkull = 0;
    state.hitMarker = 0;
    state.hitKind = "";
    state.bannerT = 0;
    state.toast = "";
    state.toastT = 0;
    state.headshots = 0;
    state.damageTaken = 0;
    state.waypoint = null;
    state.ping = null;
    state.tracked = "";
    state.nearBench = false;
    state.carParts = { battery: false, tire: false, plugs: false, belt: false, jerry: false, scrapkit: false, toolbox: false };
    state.traveled = 0;
    state.woodFound = 0;
    state.scrapFound = 0;
    state.kills = 0;
    state.carRepaired = false;
    state.escaped = false;
    state.dead = false;
    state.reloadT = 0;
    state.difficulty = options.difficulty || "nightfall";
    state.modeName = options.mode || "escape";
    state.startedAt = performance.now();
    world.setCarRepaired(false);
    for (const w of world.windows) {
      w.hp = 0;
      world.refreshBoards(w);
    }
    world.scatterLoot(!!survivor.bonus.scrapFind);
    refreshMap();
    state.noClip = false;
    clearZombies();
    spawnDay();
    flashlight.intensity = 0;
    if (state.modeName === "royale") {
      state.phase = "day";
      state.phaseTime = DAY_LEN;
      updateDayNight(0);
      say("Zombie Royale. Hold the valley as long as you can.", 4);
    } else {
      say("Your car died on Route 9. Find the supplies, fix it, drive out.", 5);
      state.bannerT = 0;
    }
    audio.setNight(false);
    input.setUiMode(false);
    if (!options.studio) input.requestLock();
    emitHud();
  }

  function enterAttract() {
    state.mode = "attract";
    state.running = false;
    state.paused = false;
    state.noClip = false;
    selectMark.visible = false;
    clearZombies();
    input.setUiMode(true);
    audio.setNight(true);
    refreshMap();
  }

  function enterStudio() {
    state.mode = "studio";
    state.running = true;
    state.paused = false;
    state.noClip = true;
    state.yaw = 0.15;
    state.pitch = -0.42;
    state.pos.set(10, 7.5, 32);
    clearZombies();
    flashlight.intensity = 0;
    input.setUiMode(true);
    audio.setNight(false);
    refreshMap();
  }

  function studioPick(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1,
      -((clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1
    );
    raycaster.setFromCamera(ndc, camera);
    const origin = raycaster.ray.origin;
    const dir = raycaster.ray.direction;
    if (Math.abs(dir.y) < 0.0001) return null;
    const t = -origin.y / dir.y;
    if (t < 0 || t > 90) return null;
    const x = Math.max(-72, Math.min(72, origin.x + dir.x * t));
    const z = Math.max(-72, Math.min(72, origin.z + dir.z * t));
    let best = null;
    let bestD = 1.35;
    for (const item of currentMap().placements || []) {
      const d = Math.hypot(item.x - x, item.z - z);
      if (d < bestD) {
        bestD = d;
        best = item;
      }
    }
    if (best && studioTool !== "place") return { kind: "placement", id: best.id, x, z };
    return { kind: "ground", x, z };
  }

  function studioClick(clientX, clientY) {
    if (state.mode !== "studio") return;
    const hit = studioPick(clientX, clientY);
    if (!hit) return;
    const map = currentMap();
    if (hit.kind === "placement") {
      studioSelected = hit.id;
      if (studioTool !== "move") studioTool = "select";
      syncSelectMark();
      return;
    }
    if (studioTool === "move" && studioSelected) {
      const item = map.placements.find((entry) => entry.id === studioSelected);
      if (item) {
        item.x = hit.x;
        item.z = hit.z;
        persistMap();
      }
      return;
    }
    if (studioTool === "select") {
      studioSelected = "";
      syncSelectMark();
      return;
    }
    if (!modelAssets || !modelAssets[studioAsset]) return;
    const placed = newPlacement(studioAsset, hit.x, hit.z);
    placed.solid = assetInfo(studioAsset).solid;
    map.placements.push(placed);
    studioSelected = placed.id;
    persistMap();
  }

  function updateStudio(dt) {
    const lookX = studioLook.x;
    const lookY = studioLook.y;
    studioLook.x = 0;
    studioLook.y = 0;
    const sens = profile.settings.sensitivity * 0.0022;
    state.yaw -= lookX * sens;
    state.pitch -= lookY * sens;
    state.pitch = Math.max(-1.35, Math.min(1.15, state.pitch));

    const move = input.moveVector();
    const x = move.x + studioHold.x;
    const z = move.z + studioHold.z;
    const sprinting = move.sprint;
    const speed = sprinting ? 16 : 9;
    const sin = Math.sin(state.yaw);
    const cos = Math.cos(state.yaw);
    state.pos.x += (x * cos + z * sin) * speed * dt;
    state.pos.z += (-x * sin + z * cos) * speed * dt;
    state.pos.x = Math.max(-74, Math.min(74, state.pos.x));
    state.pos.z = Math.max(-74, Math.min(74, state.pos.z));
    const rise = studioHold.up + (input.actionDown("jump") ? 1 : 0) - (input.actionDown("crouch") ? 1 : 0);
    state.pos.y = Math.max(0.4, Math.min(32, state.pos.y + rise * 10 * dt));

    camera.position.set(state.pos.x, state.pos.y + 1.5, state.pos.z);
    camera.rotation.set(0, 0, 0);
    camera.rotateY(state.yaw);
    camera.rotateX(state.pitch);
    camera.fov = profile.settings.fov;
    camera.updateProjectionMatrix();

    gun.setVisible(false);
    knife.setVisible(false);
    rifle.setVisible(false);
    viewFill.intensity = 0.2;
    hemi.intensity = 0.82;
    ambient.intensity = 0.38;
    sun.intensity = 0.7;
    sun.color.set(0xd5dde2);
    scene.fog.density = 0.018;
    scene.background.set(0x9aa3a8);
    scene.fog.color.copy(scene.background);
    world.cabinLight.intensity = currentMap().base === "blank" ? 0 : 0.35;
    syncSelectMark();
  }

  function eyeHeight() {
    return state.crouch ? 1.15 : 1.62;
  }

  function nearestLoot() {
    let best = null;
    let bestD = 2.1;
    if (world.lootOn === false) return null;
    for (const item of world.loot) {
      if (item.taken) continue;
      const d = Math.hypot(item.x - state.pos.x, item.z - state.pos.z);
      if (d < bestD) {
        bestD = d;
        best = item;
      }
    }
    return best;
  }

  function nearestWindow() {
    if (world.lootOn === false) return null;
    let best = null;
    let bestD = 2.2;
    for (const w of world.windows) {
      const d = Math.hypot(w.ix - state.pos.x, w.iz - state.pos.z);
      if (d < bestD) {
        bestD = d;
        best = w;
      }
    }
    return best;
  }

  function nearCar() {
    return Math.hypot(state.pos.x - 7.2, state.pos.z - 9.5) < 3.2;
  }

  function scrapCost() {
    return Math.max(3, 6 - (survivor.bonus.scrapSave || 0));
  }

  function carCount() {
    return Object.values(state.carParts).filter(Boolean).length;
  }

  function updatePrompt() {
    const loot = nearestLoot();
    const win = nearestWindow();
    if (loot) {
      state.prompt = `Take ${loot.kind}`;
      return;
    }
    if (win && world.insideCabin(state.pos.x, state.pos.z)) {
      state.prompt = win.hp >= win.max ? "Window boarded" : `Board window (${state.wood} wood)`;
      return;
    }
    if (Math.hypot(state.pos.x - world.bench.x, state.pos.z - world.bench.z) < 2.2) {
      state.prompt = "Workbench";
      return;
    }
    if (nearCar()) {
      if (state.modeName === "escape" && state.carRepaired && state.nights >= 3) state.prompt = "Drive out";
      else if (!state.carRepaired) state.prompt = `Repair car  ${carCount()}/7`;
      else state.prompt = state.modeName === "endless" ? "The road stays shut" : `Survive ${Math.max(0, 3 - state.nights)} more night(s)`;
      return;
    }
    if (state.bandages > 0 && state.health < state.maxHealth) {
      state.prompt = "Bandage ready";
      return;
    }
    state.prompt = "";
  }

  function tryInteract(dt, held) {
    if (!held) {
      state.interactHold = 0;
      return;
    }
    const loot = nearestLoot();
    if (loot) {
      state.interactHold += dt * (1 + mods.search);
      if (state.interactHold < 0.35) return;
      loot.taken = true;
      loot.mesh.visible = false;
      if (loot.kind === "wood") {
        const got = 1 + (mods.wood || 0);
        state.wood += got;
        state.woodFound += got;
      }
      if (loot.kind === "scrap") {
        const got = 1 + (survivor.bonus.scrapFind || 0);
        state.scrap += got;
        state.scrapFound += got;
      }
      if (loot.kind === "fuel") state.fuel += 1;
      if (loot.kind === "ammo") state.reserve += 8;
      if (loot.kind === "bandage") state.bandages += 1;
      if (loot.kind === "cloth") state.cloth += 1;
      if (loot.kind === "parts") state.parts += 1;
      if (loot.kind === "tape") state.tape += 1;
      if (loot.kind === "leather") state.leather += 1;
      if (loot.kind === "rifle") {
        state.hasRifle = true;
        state.rifleMag = 30;
        state.rifleReserve += 30;
        state.weapon = "rifle";
      }
      if (state.carParts && loot.kind in state.carParts) state.carParts[loot.kind] = true;
      audio.pickup();
      const names = { scrap: "Scrap Metal", wood: "Wood", fuel: "Fuel", ammo: "Pistol Ammo", bandage: "Bandage", cloth: "Cloth", tape: "Duct Tape", leather: "Leather", rifle: "Rifle", battery: "Car Battery", tire: "Spare Tire", plugs: "Spark Plugs", belt: "Fan Belt", jerry: "Jerry Can", scrapkit: "Scrap Kit", toolbox: "Toolbox", parts: "Parts" };
      state.toast = `${names[loot.kind] || loot.kind}  +1`;
      state.toastT = 2.2;
      say(`Picked up ${names[loot.kind] || loot.kind}.`);
      state.interactHold = 0;
      return;
    }
    const win = nearestWindow();
    if (win && world.insideCabin(state.pos.x, state.pos.z) && win.hp < win.max) {
      if (state.wood <= 0) {
        say("Need wood to board that window.");
        return;
      }
      state.interactHold += dt;
      if (state.interactHold < 0.45) return;
      state.wood -= 1;
      win.hp += 1;
      world.refreshBoards(win);
      audio.board();
      unlock("boarder");
      state.interactHold = 0;
      return;
    }
    if (Math.hypot(state.pos.x - world.bench.x, state.pos.z - world.bench.z) < 2.2) {
      state.interactHold += dt;
      if (state.interactHold < 0.35) return;
      state.interactHold = 0;
      state.paused = true;
      input.setUiMode(true);
      if (onBench) onBench();
      return;
    }
    if (nearCar() && !state.carRepaired) {
      const missing = Object.values(state.carParts).filter((v) => !v).length;
      if (missing > 0) {
        say(`The car still needs ${missing} part(s).`);
        return;
      }
      state.interactHold += dt;
      if (state.interactHold < 1.2) return;
      state.carRepaired = true;
      world.setCarRepaired(true);
      audio.pickup();
      say("The engine turns over. Survive until the road opens.");
      state.interactHold = 0;
      return;
    }
    if (nearCar() && state.carRepaired && state.modeName === "escape" && state.nights >= 3) {
      state.interactHold += dt;
      if (state.interactHold < 0.8) return;
      state.escaped = true;
      unlock("hitRoad");
      finish(true);
      return;
    }
    if (state.bandages > 0 && state.health < state.maxHealth && !loot && !nearCar()) {
      state.bandages -= 1;
      const heal = 35 + (survivor.bonus.heal || 0) + mods.heal;
      state.health = Math.min(state.maxHealth, Math.max(state.health, 0) + heal);
      if (state.downed) {
        state.downed = false;
        state.bleed = 0;
        state.health = Math.max(state.health, 30);
      }
      audio.pickup();
      say("Bandaged.");
      unlock("getUp");
    }
  }

  function finish(escaped) {
    if (state.mode !== "run") return;
    state.running = false;
    state.mode = "ended";
    input.setUiMode(true);
    const nights = state.nights;
    const xp = Math.round((nights * 40 + state.kills * 6 + (escaped ? 80 : 0)) * (1 + mods.xp));
    onEnd({
      escaped,
      nights,
      kills: state.kills,
      mode: state.modeName,
      xp,
      health: Math.max(0, Math.round(state.health)),
      scrapFound: state.scrapFound,
      woodFound: state.woodFound,
      killer: "Walker",
      skulls: Math.round((state.kills || 0) * 2) + (escaped ? 12 : 0),
      headshots: state.headshots,
      damage: Math.round(state.damageTaken),
      seconds: Math.max(1, Math.round((performance.now() - state.startedAt) / 1000)),
      day: state.dayIndex,
    });
  }

  function shoot() {
    if (state.reloadT > 0 || state.fireCd > 0) return;
    const rifleShot = state.weapon === "rifle";
    const mag = rifleShot ? state.rifleMag : state.mag;
    if (mag <= 0) {
      audio.empty();
      state.fireCd = 0.25;
      return;
    }
    if (!state.godMode) {
      if (rifleShot) state.rifleMag -= 1;
      else state.mag -= 1;
    }
    state.fireCd = rifleShot ? 0.12 : 0.28;
    const recoil = (rifleShot ? 0.012 : 0.018) * (1 - mods.recoil);
    state.pitch -= recoil;
    if (rifleShot) rifle.position.z = -0.44;
    else gun.position.z = -0.42;
    muzzle.intensity = 3;
    audio.shot();

    raycaster.setFromCamera(new THREE.Vector2(0, 0), camera);
    let hit = null;
    let hitDist = 42;
    let head = false;
    for (const z of zombies) {
      if (z.dead) continue;
      const center = z.mesh.position.clone().add(new THREE.Vector3(0, 1.15, 0));
      const to = center.clone().sub(raycaster.ray.origin);
      const proj = to.dot(raycaster.ray.direction);
      if (proj < 0 || proj > hitDist) continue;
      const closest = raycaster.ray.origin.clone().add(raycaster.ray.direction.clone().multiplyScalar(proj));
      const dist = closest.distanceTo(center);
      const headCenter = z.mesh.position.clone().add(new THREE.Vector3(0, 1.62, 0));
      const headDist = closest.distanceTo(headCenter);
      if (dist < 0.55 || headDist < 0.28) {
        hit = z;
        hitDist = proj;
        head = headDist < 0.3;
      }
    }
    if (hit) {
      let dmg = rifleShot ? (head ? 42 : 24) : head ? 34 : 18;
      if (head) dmg *= 1 + (survivor.bonus.headshot || 0);
      if (state.oneHit) dmg = hit.hp;
      hit.hp -= dmg;
      audio.hit();
      state.hitMarker = 0.32;
      state.hitKind = "hit";
      if (head) {
        state.headshots += 1;
        unlock("sharpshooter");
      }
      if (hit.hp <= 0) {
        hit.dead = true;
        hit.deadT = 0;
        state.kills += 1;
        state.killSkull = 1.15;
        state.hitMarker = 0.5;
        state.hitKind = "kill";
        unlock("firstBlood");
        if (state.weapon === "pistol") unlock("sidearm");
      }
    }
  }

  function unlock(id) {
    if (!profile.achievements) profile.achievements = [];
    if (profile.achievements.includes(id)) return;
    const def = ACHIEVEMENTS.find((a) => a.id === id);
    if (!def) return;
    profile.achievements.push(id);
    if (onAchieve) onAchieve(def);
  }

  function melee() {
    if (state.fireCd > 0) return;
    state.fireCd = 0.45;
    audio.hit();
    const forward = new THREE.Vector3(-Math.sin(state.yaw), 0, -Math.cos(state.yaw));
    for (const z of zombies) {
      if (z.dead) continue;
      const dx = z.mesh.position.x - state.pos.x;
      const dz = z.mesh.position.z - state.pos.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 2.1) continue;
      const dir = new THREE.Vector3(dx, 0, dz).normalize();
      if (dir.dot(forward) < 0.35) continue;
      z.hp -= state.oneHit ? z.hp : state.weapon === "knife" && profile.recipes.includes("knife") ? 30 : 22;
      state.hitMarker = 0.32;
      state.hitKind = "hit";
      if (z.hp <= 0) {
        z.dead = true;
        z.deadT = 0;
        state.kills += 1;
        state.killSkull = 1.15;
        state.hitMarker = 0.5;
        state.hitKind = "kill";
        unlock("firstBlood");
      }
    }
  }

  function reload() {
    const rifleReload = state.weapon === "rifle";
    const mag = rifleReload ? state.rifleMag : state.mag;
    const cap = rifleReload ? 30 : 8;
    const reserve = rifleReload ? state.rifleReserve : state.reserve;
    if (state.reloadT > 0 || mag >= cap || reserve <= 0) return;
    state.reloadT = (rifleReload ? 1.6 : 1.15) * (1 - mods.reload);
    audio.reload();
  }

  function hurt(amount) {
    if (state.godMode) return;
    let incoming = amount;
    if (state.armor > 0) {
      const soak = Math.min(state.armor, incoming * 0.3);
      state.armor = Math.max(0, state.armor - soak);
      incoming -= soak;
    }
    state.damageTaken += incoming;
    state.health -= incoming;
    state.hurtFlash = 0.35;
    state.killSkull = 0;
    state.hitMarker = 0;
    audio.hurt();
    if (state.health <= 0 && !state.downed) {
      state.health = 0;
      state.downed = true;
      state.bleed = 18;
      say("You're down. Crawl, or use a bandage.", 3);
    }
  }

  function updateZombies(dt) {
    const playerInside = world.insideCabin(state.pos.x, state.pos.z);
    const breached = world.windows.some((w) => w.hp <= 0);
    const aggro = 16 * (1 - mods.quiet);
    for (const z of zombies) {
      if (z.dead) {
        z.deadT += dt;
        z.mesh.rotation.x = Math.min(1.4, z.deadT * 2);
        z.mesh.position.y = Math.max(-0.2, -z.deadT * 0.15);
        if (z.deadT > 2.4) z.mesh.visible = false;
        continue;
      }
      z.attackCd -= dt;
      z.boardCd -= dt;
      z.bob += dt * 6;
      const limbs = z.mesh.userData.limbs;
      if (limbs) {
        limbs.legL.rotation.x = Math.sin(z.bob) * 0.45;
        limbs.legR.rotation.x = Math.sin(z.bob + Math.PI) * 0.45;
      }

      let tx = state.pos.x;
      let tz = state.pos.z;
      let boarding = null;
      if (playerInside && !breached) {
        let best = null;
        let bestD = Infinity;
        for (const w of world.windows) {
          const d = Math.hypot(w.x - z.mesh.position.x, w.z - z.mesh.position.z);
          if (d < bestD) {
            bestD = d;
            best = w;
          }
        }
        boarding = best;
        tx = best.x;
        tz = best.z;
      }

      const dx = tx - z.mesh.position.x;
      const dz = tz - z.mesh.position.z;
      const dist = Math.hypot(dx, dz) || 1;
      const playerDist = Math.hypot(state.pos.x - z.mesh.position.x, state.pos.z - z.mesh.position.z);
      if (playerDist < aggro || state.phase === "night") {
        z.mesh.position.x += (dx / dist) * z.speed * dt;
        z.mesh.position.z += (dz / dist) * z.speed * dt;
      }
      z.mesh.rotation.y = Math.atan2(dx, dz);

      const blockSolids = playerInside && !breached ? world.solids : world.solids.filter((s) => {
        // keep trees and shacks; cabin solids stay unless breached and player inside
        return true;
      });
      if (!(playerInside && breached)) {
        resolveCollision(z.mesh.position, 0.38, world.solids);
      } else {
        const outer = world.solids.filter((s) => !(s.minx >= -5.2 && s.maxx <= 5.2 && s.minz >= -14.3 && s.maxz <= -5.7));
        resolveCollision(z.mesh.position, 0.38, outer);
      }
      void blockSolids;

      if (boarding && Math.hypot(boarding.x - z.mesh.position.x, boarding.z - z.mesh.position.z) < 1.5) {
        if (z.boardCd <= 0) {
          z.boardCd = 1.15;
          if (boarding.hp > 0) {
            boarding.hp -= 1;
            world.refreshBoards(boarding);
            audio.board();
            if (boarding.hp <= 0) say("A window broke open.");
          }
        }
      } else if (playerDist < 1.35 && z.attackCd <= 0) {
        const zombieInside = world.insideCabin(z.mesh.position.x, z.mesh.position.z);
        const canHit = !playerInside || (breached && zombieInside);
        if (canHit) {
          z.attackCd = 1.05;
          hurt(state.difficulty === "blackout" ? 14 : 10);
        }
      }
    }
  }

  function updateDayNight(dt) {
    state.phaseTime += dt;
    const len = state.phase === "day" ? DAY_LEN : NIGHT_LEN;
    if (state.phaseTime < len) return;
    state.phaseTime = 0;
    if (state.phase === "day") {
      state.phase = "night";
      spawnWave();
      flashlight.intensity = 2.4;
      audio.setNight(true);
      say(`Night ${state.dayIndex}. Get inside and board the windows.`, 4);
    } else {
      unlock("morning");
      state.nights += 1;
      state.dayIndex += 1;
      state.phase = "day";
      clearZombies();
      spawnDay();
      world.scatterLoot(!!survivor.bonus.scrapFind);
      audio.setNight(false);
      if (state.modeName === "escape" && state.nights >= 3) {
        say(state.carRepaired ? "The road is open. Get to the car." : "Dawn. Finish the car, then leave.", 4);
      } else {
        say(`Dawn. Day ${state.dayIndex}. Scavenge while it is quiet.`, 4);
      }
    }
  }

  function updateAttract(time) {
    const t = time * 0.00008;
    camera.position.set(12.4 + Math.sin(t) * 1.1, 1.85, -2 + Math.cos(t) * 0.8);
    camera.lookAt(7.4, 1.05, 9.2);
    hemi.intensity = 0.85;
    ambient.intensity = 0.4;
    sun.intensity = 0.9;
    sun.color.set(0xc5d4ea);
    scene.fog.density = 0.024;
    scene.background.set(0x10161c);
    scene.fog.color.copy(scene.background);
    world.cabinLight.intensity = 1.4;
    flashlight.intensity = 0;
    gun.setVisible(false);
    knife.setVisible(false);
    rifle.setVisible(false);
    viewFill.intensity = 0;
  }

  let prevFire = false;
  let prevReload = false;
  let prevMelee = false;
  let prevLight = false;
  let prevPause = false;
  let prevInteract = false;

  function updateRun(dt) {
    if (state.paused || !state.running) return;
    const look = input.consumeLook();
    const aiming = input.actionDown("aim");
    const sens = (aiming ? profile.settings.aimSensitivity : profile.settings.sensitivity) * 0.0022;
    state.yaw -= look.x * sens;
    const invert = profile.settings.invertY ? -1 : 1;
    state.pitch -= look.y * sens * invert;
    state.pitch = Math.max(-1.2, Math.min(1.2, state.pitch));

    state.crouch = input.actionDown("crouch");
    const move = input.moveVector();
    const sprinting = move.sprint && move.moving && !state.crouch && state.stamina > 1;
    if (state.godMode) state.stamina = 100;
    else if (sprinting) state.stamina = Math.max(0, state.stamina - dt * 18 * (1 - mods.stamina));
    else state.stamina = Math.min(100, state.stamina + dt * 14);

    const speed = (state.downed ? 1.15 : state.crouch ? 2.1 : sprinting ? 6.3 : 4.1) * (1 + mods.speed + (sprinting ? survivor.bonus.sprint || 0 : 0));
    const sin = Math.sin(state.yaw);
    const cos = Math.cos(state.yaw);
    const beforeX = state.pos.x;
    const beforeZ = state.pos.z;
    const fly = state.noClip ? (sprinting ? 12 : 7) : speed;
    state.pos.x += (move.x * cos + move.z * sin) * fly * dt;
    state.pos.z += (-move.x * sin + move.z * cos) * fly * dt;
    if (!state.noClip) resolveCollision(state.pos, 0.38, world.solids);
    state.traveled += Math.hypot(state.pos.x - beforeX, state.pos.z - beforeZ);
    if (state.traveled > 40) unlock("legs");

    if (state.noClip) {
      const up = (input.actionDown("jump") ? 1 : 0) - (input.actionDown("crouch") ? 1 : 0);
      state.pos.y = Math.max(0, Math.min(28, state.pos.y + up * 8 * dt));
      state.velY = 0;
      state.grounded = state.pos.y <= 0.01;
    } else {
      if (input.consumeJump() && state.grounded && !state.crouch) {
        state.velY = 5.2;
        state.grounded = false;
      }
      state.velY -= 16 * dt;
      state.pos.y += state.velY * dt;
      if (state.pos.y <= 0) {
        state.pos.y = 0;
        state.velY = 0;
        state.grounded = true;
      }
    }

    if (move.moving && state.grounded) {
      state.stepT -= dt;
      if (state.stepT <= 0) {
        audio.step();
        state.stepT = sprinting ? 0.32 : 0.46;
      }
    }

    if (input.actionDown("knife")) state.weapon = "knife";
    if (input.actionDown("pistol")) state.weapon = "pistol";
    if (input.actionDown("rifle") && state.hasRifle) state.weapon = "rifle";
    if (input.consumePress("supplies")) {
      state.paused = true;
      input.setUiMode(true);
      if (onSupplies) onSupplies();
      return;
    }

    if (input.consumePress("inventory")) {
      state.paused = true;
      input.setUiMode(true);
      if (onInventory) onInventory();
      return;
    }
    if (input.consumePress("map")) {
      state.paused = true;
      input.setUiMode(true);
      if (onMap) onMap();
      return;
    }

    const fire = input.actionDown("fire") && !state.downed;
    if (fire && (state.weapon === "pistol" || state.weapon === "rifle")) shoot();
    if (fire && state.weapon === "knife" && !state.knifeLatch) {
      state.knifeLatch = true;
      melee();
    }
    if (!fire) state.knifeLatch = false;
    // Fire is held: cadence handled by fireCd. Touch and mouse both call shoot while held.
    const reloadDown = input.actionDown("reload");
    if (reloadDown && !prevReload) reload();
    prevReload = reloadDown;
    const meleeDown = input.actionDown("melee");
    if (meleeDown && !prevMelee) melee();
    prevMelee = meleeDown;
    const lightDown = input.actionDown("flashlight");
    if (lightDown && !prevLight) flashlight.intensity = flashlight.intensity > 0 ? 0 : 2.6;
    prevLight = lightDown;
    const pauseDown = input.consumePress("pause") || input.actionDown("pause");
    if (pauseDown && !prevPause) {
      state.paused = true;
      input.setUiMode(true);
      onHud({ pause: true });
    }
    prevPause = pauseDown;

    const interact = input.actionDown("interact");
    tryInteract(dt, interact);
    prevInteract = interact;
    void prevFire;
    void prevInteract;

    if (state.reloadT > 0) {
      state.reloadT -= dt;
      if (state.reloadT <= 0) {
        if (state.weapon === "rifle") {
          const need = 30 - state.rifleMag;
          const take = Math.min(need, state.rifleReserve);
          state.rifleMag += take;
          state.rifleReserve -= take;
        } else {
          const need = 8 - state.mag;
          const take = Math.min(need, state.reserve);
          state.mag += take;
          state.reserve -= take;
        }
      }
    }
    state.fireCd = Math.max(0, state.fireCd - dt);
    state.hurtFlash = Math.max(0, state.hurtFlash - dt);
    state.hitMarker = Math.max(0, (state.hitMarker || 0) - dt);
    state.killSkull = Math.max(0, (state.killSkull || 0) - dt);
    state.messageT = Math.max(0, state.messageT - dt);
    state.bannerT = Math.max(0, state.bannerT - dt);
    if (state.downed) {
      if (!state.downLockReleased) {
        state.downLockReleased = true;
        input.exitLock();
      }
      state.bleed -= dt;
      if (state.bleed <= 0) {
        state.dead = true;
        finish(false);
        return;
      }
    }
    muzzle.intensity = Math.max(0, muzzle.intensity - dt * 18);
    gun.position.z += (-0.5 - gun.position.z) * Math.min(1, dt * 12);
    gun.position.y = -0.26 + Math.sin(performance.now() * 0.008) * (move.moving ? 0.012 : 0.004);
    gun.setVisible(state.weapon === "pistol" && !state.downed);
    knife.setVisible(state.weapon === "knife" && !state.downed);
    rifle.setVisible(state.weapon === "rifle" && !state.downed);
    if (aiming && state.weapon === "pistol") gun.position.set(0.02, -0.14, -0.4);
    else gun.position.x = 0.26;
    if (aiming && state.weapon === "rifle") rifle.position.set(0.01, rifle.userData.asset ? -0.1 : -0.12, -0.4);
    else {
      rifle.position.x = rifle.userData.asset ? 0.12 : 0;
      rifle.position.y = rifle.userData.asset ? -0.16 : -0.28;
    }
    rifle.position.z += ((aiming && state.weapon === "rifle" ? -0.3 : -0.34) - rifle.position.z) * Math.min(1, dt * 12);
    knife.rotation.x = Math.sin(performance.now() * 0.006) * 0.04;

    camera.position.set(state.pos.x, state.pos.y + eyeHeight(), state.pos.z);
    camera.rotation.set(0, 0, 0);
    camera.rotateY(state.yaw);
    camera.rotateX(state.pitch);
    camera.fov = aiming ? profile.settings.fov - 12 : profile.settings.fov;
    camera.updateProjectionMatrix();

    updateZombies(dt);
    updateDayNight(dt);
    state.toastT = Math.max(0, state.toastT - dt);
    if (state.ping) {
      state.ping.t -= dt;
      if (state.ping.t <= 0) state.ping = null;
    }
    state.nearBench = Math.hypot(state.pos.x - world.bench.x, state.pos.z - world.bench.z) < 2.6;
    updatePrompt();

    const night = state.phase === "night";
    hemi.intensity = night ? 0.18 : 0.78;
    ambient.intensity = night ? 0.08 : 0.32;
    viewFill.intensity = night ? 0.22 : 0.55;
    sun.intensity = night ? 0.08 : 0.38;
    sun.color.set(night ? 0x9aafd0 : 0xd5dde2);
    scene.fog.density = state.fogLock == null ? (night ? 0.05 : 0.046) : state.fogLock;
    scene.background.set(night ? 0x0a1016 : 0x9aa3a8);
    scene.fog.color.copy(scene.background);
    world.cabinLight.intensity = night ? 1.6 : 0.2;

    emitHud();
  }

  function emitHud() {
    const aiming = input.actionDown("aim");
    const night = state.phase === "night";
    onHud({
      health: state.health,
      maxHealth: state.maxHealth,
      mag: state.mag,
      reserve: state.reserve,
      wood: state.wood,
      scrap: state.scrap,
      fuel: state.fuel,
      bandages: state.bandages,
      phase: state.phase,
      dayIndex: state.dayIndex,
      nights: state.nights,
      remain: Math.ceil((state.phase === "day" ? DAY_LEN : NIGHT_LEN) - state.phaseTime),
      prompt: state.prompt,
      message: state.messageT > 0 ? state.message : "",
      banner: state.bannerT > 0,
      hurt: state.hurtFlash,
      hit: state.hitMarker || 0,
      hitKind: state.hitKind || "",
      killSkull: state.killSkull || 0,
      downed: state.downed,
      bleed: state.bleed,
      toast: state.toastT > 0 ? state.toast : "",
      armor: state.armor,
      armorMax: state.armorMax,
      rifleMag: state.rifleMag,
      rifleReserve: state.rifleReserve,
      hasRifle: state.hasRifle,
      nearBench: state.nearBench,
      waypoint: state.waypoint,
      ping: state.ping,
      tracked: state.tracked,
      tape: state.tape,
      leather: state.leather,
      pack: state.pack,
      headshots: state.headshots,
      playerName: profile.name,
      carParts: { ...state.carParts },
      carCount: carCount(),
      ads: aiming,
      stamina: state.stamina,
      survived: Math.max(0, Math.round((performance.now() - state.startedAt) / 1000)),
      car: state.carRepaired,
      kills: state.kills,
      crosshair: profile.settings.crosshair,
      objective: objectiveText(),
      cloth: state.cloth,
      parts: state.parts,
      weapon: state.weapon,
      shells: state.shells,
      yaw: state.yaw,
      skulls: profile.skulls || 0,
      traveled: state.traveled,
      map: {
        x: state.pos.x,
        z: state.pos.z,
        yaw: state.yaw,
        loot: world.loot.filter((item) => !item.taken).map((item) => ({ x: item.x, z: item.z, kind: item.kind })),
        waypoint: state.waypoint,
        ping: state.ping,
        zombies: zombies.filter((z) => !z.dead).map((z) => ({ x: z.mesh.position.x, z: z.mesh.position.z })),
      },
    });
  }

  function objectiveText() {
    if (state.phase === "night") return "Board up. Survive until dawn.";
    if (state.modeName === "escape" && state.nights >= 3 && state.carRepaired) return "Drive the car out.";
    if (!state.carRepaired) return "Scavenge and find the car supplies before dark.";
    return "Scavenge, then hold the cabin at night.";
  }

  let last = performance.now();
  let acc = 0;
  function frame(now) {
    const cap = profile.settings.frameCap;
    const raw = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (cap) {
      acc += raw;
      if (acc < 1 / cap) {
        renderer.render(scene, camera);
        return;
      }
      acc = 0;
    }
    if (state.mode === "attract" || state.mode === "ended") updateAttract(now);
    else if (state.mode === "studio") updateStudio(raw);
    else updateRun(raw);
    renderer.render(scene, camera);
  }

  resize();
  window.addEventListener("resize", resize);
  renderer.setAnimationLoop(frame);

  return {
    startRun,
    enterAttract,
    enterStudio,
    resize,
    get mode() {
      return state.mode;
    },
    resume() {
      state.paused = false;
      input.setUiMode(false);
      input.requestLock();
    },
    get paused() {
      return state.paused;
    },
    get running() {
      return state.running;
    },
    debug() {
      return {
        mode: state.mode,
        phase: state.phase,
        x: state.pos.x,
        z: state.pos.z,
        yaw: state.yaw,
        health: state.health,
        wood: state.wood,
        zombies: zombies.filter((z) => !z.dead).length,
        kills: state.kills,
        hit: state.hitMarker || 0,
        skull: state.killSkull || 0,
        touch: input.touchEnabled(),
      };
    },
    craft(recipeId) {
      const recipe = RECIPES.find((r) => r.id === recipeId);
      const openCraft = recipeId === "padded" || recipeId === "pack";
      if (!recipe || (!openCraft && !profile.recipes.includes(recipeId))) return "Learn this recipe first.";
      if (recipe.bench && Math.hypot(state.pos.x - world.bench.x, state.pos.z - world.bench.z) >= 2.6) {
        return "Requires a nearby workbench.";
      }
      for (const [mat, need] of Object.entries(recipe.mats)) {
        if ((state[mat] || 0) < need) return `Need ${need} ${mat}.`;
      }
      for (const [mat, need] of Object.entries(recipe.mats)) state[mat] -= need;
      if (recipe.gives === "bandage") state.bandages += 1;
      else if (recipe.gives === "medkit") state.bandages += 2;
      else if (recipe.gives === "boards") state.wood += 2;
      else if (recipe.gives === "shells") state.shells += 4;
      else if (recipe.gives === "armor") {
        state.armorMax = 60;
        state.armor = 60;
      } else if (recipe.gives === "kevlar") {
        state.armorMax = 100;
        state.armor = 100;
      } else if (recipe.gives === "pack") state.pack = true;
      else state[recipe.gives] = (state[recipe.gives] || 0) + (recipe.amount || 1);
      unlock("tinkerer");
      audio.pickup();
      return `Crafted ${recipe.name}.`;
    },
    debugHurt(amount) {
      hurt(amount);
    },
    debugKillFx() {
      state.hitMarker = 0.8;
      state.hitKind = "kill";
      state.killSkull = 0.8;
    },
    debugMelee() {
      melee();
    },
    debugSpawnFront() {
      const mesh = makeZombieMesh();
      const x = state.pos.x - Math.sin(state.yaw) * 2.0;
      const z = state.pos.z - Math.cos(state.yaw) * 2.0;
      mesh.position.set(x, 0, z);
      scene.add(mesh);
      zombies.push({
        mesh,
        hp: 10,
        speed: 0,
        attackCd: 9,
        boardCd: 9,
        dead: false,
        deadT: 0,
        bob: 0,
      });
    },
    openOverlay() {
      state.paused = true;
      input.setUiMode(true);
    },
    giveUp() {
      if (!state.downed) return;
      state.dead = true;
      finish(false);
    },
    buy(supplyId) {
      const item = SUPPLIES.find((s) => s.id === supplyId);
      if (!item) return "Unknown supply.";
      if ((profile.skulls || 0) < item.cost) return "Not enough skulls.";
      profile.skulls -= item.cost;
      if (item.id === "ammo") state.reserve += 8;
      if (item.id === "shells") state.shells += 4;
      if (item.id === "bandage") state.bandages += 1;
      if (item.id === "wood") state.wood += 1;
      if (item.id === "scrap") state.scrap += 1;
      if (item.id === "fuel") state.fuel += 1;
      audio.pickup();
      return `Took ${item.name}.`;
    },
    inventory() {
      return {
        wood: state.wood,
        scrap: state.scrap,
        fuel: state.fuel,
        cloth: state.cloth,
        parts: state.parts,
        rope: state.rope,
        powder: state.powder,
        bandages: state.bandages,
        reserve: state.reserve,
        skulls: profile.skulls || 0,
        tape: state.tape,
        leather: state.leather,
        armor: state.armor,
        armorMax: state.armorMax,
        pack: state.pack,
        hasRifle: state.hasRifle,
        rifleMag: state.rifleMag,
        rifleReserve: state.rifleReserve,
        weapon: state.weapon,
        nearBench: state.nearBench,
        tracked: state.tracked,
        shells: state.shells,
        nails: state.nails,
        rope: state.rope,
        powder: state.powder,
      };
    },
    setWaypoint(point) {
      state.waypoint = point;
    },
    setTracked(id) {
      state.tracked = id || "";
    },
    equip(slot) {
      if (slot === "knife") state.weapon = "knife";
      if (slot === "pistol") state.weapon = "pistol";
      if (slot === "rifle" && state.hasRifle) state.weapon = "rifle";
    },
    ping() {
      state.ping = { x: state.pos.x, z: state.pos.z, t: 8 };
      say("Ping placed.", 2);
    },
    radio() {
      say("Radio: crawl if you can. A bandage gets you up.", 3);
    },
    forceNight() {
      if (state.mode !== "run") return;
      state.phase = "day";
      state.phaseTime = DAY_LEN;
      updateDayNight(0);
    },
    addStudioLook(dx, dy) {
      studioLook.x += dx;
      studioLook.y += dy;
    },
    studioClick,
    setStudioTool(tool) {
      if (tool === "place" || tool === "select" || tool === "move") studioTool = tool;
    },
    setStudioAsset(id) {
      if (!assetInfo(id)) return;
      studioAsset = id;
      studioTool = "place";
    },
    studioRotate() {
      const item = currentMap().placements.find((entry) => entry.id === studioSelected);
      if (!item) return;
      item.yaw = (item.yaw || 0) + Math.PI / 12;
      persistMap();
    },
    studioScale(delta) {
      const item = currentMap().placements.find((entry) => entry.id === studioSelected);
      if (!item) return;
      item.scale = Math.max(0.4, Math.min(3, (item.scale || 1) + delta));
      persistMap();
    },
    studioDelete() {
      const map = currentMap();
      map.placements = map.placements.filter((entry) => entry.id !== studioSelected);
      studioSelected = "";
      persistMap();
    },
    studioDuplicate() {
      const map = currentMap();
      const item = map.placements.find((entry) => entry.id === studioSelected);
      if (!item) return;
      const copy = newPlacement(item.asset, item.x + 1.2, item.z + 1.2);
      copy.yaw = item.yaw || 0;
      copy.scale = item.scale || 1;
      copy.solid = item.solid;
      map.placements.push(copy);
      studioSelected = copy.id;
      persistMap();
    },
    setStudioHold(axis, value) {
      if (axis === "x" || axis === "z" || axis === "up") studioHold[axis] = value;
    },
    selectMap(id) {
      if (!mapStore.maps.some((map) => map.id === id)) return;
      mapStore.active = id;
      studioSelected = "";
      persistMap();
    },
    createMap(base) {
      const id = `map${Date.now().toString(36)}`;
      mapStore.maps.push({
        id,
        name: base === "blank" ? "New Map" : "Valley Additions",
        base: base === "blank" ? "blank" : "valley",
        placements: [],
      });
      mapStore.active = id;
      studioSelected = "";
      persistMap();
    },
    renameMap(name) {
      currentMap().name = String(name || "Map").trim().slice(0, 28) || "Map";
      persistMap();
    },
    deleteMap() {
      if (currentMap().id === "harlan") {
        currentMap().placements = [];
        persistMap();
        return;
      }
      mapStore.maps = mapStore.maps.filter((map) => map.id !== mapStore.active);
      mapStore.active = "harlan";
      studioSelected = "";
      persistMap();
    },
    exportMap() {
      return JSON.stringify({ active: mapStore.active, maps: mapStore.maps }, null, 2);
    },
    importMap(text) {
      const raw = JSON.parse(text);
      if (!raw || !Array.isArray(raw.maps) || !raw.maps.length) throw new Error("Map file is empty.");
      mapStore = {
        active: raw.active || raw.maps[0].id,
        maps: raw.maps.map((map) => ({
          id: String(map.id || `map${Date.now().toString(36)}`),
          name: String(map.name || "Map").slice(0, 28),
          base: map.base === "blank" ? "blank" : "valley",
          placements: Array.isArray(map.placements) ? map.placements : [],
        })),
      };
      if (!mapStore.maps.some((map) => map.id === "harlan")) mapStore.maps.unshift({ id: "harlan", name: "Harlan Valley", base: "valley", placements: [] });
      if (!mapStore.maps.some((map) => map.id === mapStore.active)) mapStore.active = mapStore.maps[0].id;
      studioSelected = "";
      persistMap();
    },
    editorState() {
      const map = currentMap();
      const selected = (map.placements || []).find((item) => item.id === studioSelected) || null;
      return {
        maps: mapStore.maps.map((item) => ({ id: item.id, name: item.name, base: item.base, count: (item.placements || []).length })),
        active: map.id,
        name: map.name,
        base: map.base,
        tool: studioTool,
        asset: studioAsset,
        query: studioQuery,
        selected,
        count: (map.placements || []).length,
        ready: !!modelAssets,
        x: state.pos.x,
        z: state.pos.z,
      };
    },
    setStudioQuery(query) {
      studioQuery = String(query || "");
    },
    studioState() {
      return {
        godMode: state.godMode,
        noClip: state.noClip,
        oneHit: state.oneHit,
        health: state.health,
        phase: state.phase,
        dayIndex: state.dayIndex,
        fog: state.fogLock,
        difficulty: state.difficulty,
        running: state.running,
        x: state.pos.x,
        y: state.pos.y,
        z: state.pos.z,
      };
    },
    setGodMode(on) {
      state.godMode = !!on;
      if (state.godMode) {
        state.health = state.maxHealth;
        state.stamina = 100;
        state.downed = false;
        state.bleed = 0;
      }
      say(state.godMode ? "God mode on." : "God mode off.", 2);
    },
    setNoClip(on) {
      state.noClip = !!on;
      say(state.noClip ? "No clip on. Jump rises, crouch drops." : "No clip off.", 2);
    },
    setOneHit(on) {
      state.oneHit = !!on;
      say(state.oneHit ? "One-hit kills on." : "One-hit kills off.", 2);
    },
    setFog(density) {
      state.fogLock = density == null ? null : Math.max(0, Math.min(0.12, Number(density) || 0));
    },
    setDifficulty(id) {
      if (id === "ember" || id === "nightfall" || id === "blackout") state.difficulty = id;
    },
    setPhase(phase) {
      if (state.mode !== "run") return;
      if (phase === "night") {
        state.phase = "day";
        state.phaseTime = DAY_LEN;
        updateDayNight(0);
      } else {
        state.phase = "day";
        state.phaseTime = 0;
        state.bannerT = 4;
        say("Daylight.", 2);
      }
    },
    teleport(where) {
      if (where === "cabin") state.pos.set(0, 0, -8);
      else if (where === "car") state.pos.set(7.2, 0, 5.4);
      else if (where === "bench") state.pos.set(world.bench.x, 0, world.bench.z + 1.4);
      state.pos.y = 0;
    },
    spawnStudioZombie(kind, count) {
      const n = Math.max(1, Math.min(12, count || 1));
      for (let i = 0; i < n; i++) {
        const mesh = makeZombieMesh();
        const ang = state.yaw + (i - (n - 1) / 2) * 0.35;
        const dist = kind === "brute" ? 4.5 : 3.2 + i * 0.15;
        mesh.position.set(state.pos.x - Math.sin(ang) * dist, 0, state.pos.z - Math.cos(ang) * dist);
        if (kind === "brute") mesh.scale.setScalar(1.35);
        scene.add(mesh);
        zombies.push({
          mesh,
          hp: kind === "brute" ? 120 : 28,
          speed: kind === "brute" ? 0.7 : 1.1,
          attackCd: 0,
          boardCd: 0,
          dead: false,
          deadT: 0,
          bob: Math.random() * 10,
        });
      }
      say(kind === "brute" ? "Brute spawned." : "Walker spawned.", 2);
    },
    clearStudioZombies() {
      for (const z of zombies) {
        if (z.dead) continue;
        z.dead = true;
        z.deadT = 0;
        z.hp = 0;
      }
      say("Zombies cleared.", 2);
    },
    grant(id, amount) {
      const n = Math.max(1, amount || 1);
      const bump = (key, add) => {
        state[key] = (state[key] || 0) + add;
      };
      if (id === "knife") state.weapon = "knife";
      else if (id === "pistol") {
        state.weapon = "pistol";
        state.mag = Math.max(state.mag, 8);
        state.reserve = Math.max(state.reserve, 24);
      } else if (id === "rifle") {
        state.hasRifle = true;
        state.weapon = "rifle";
        state.rifleMag = 30;
        state.rifleReserve = Math.max(state.rifleReserve, 60);
      } else if (id === "ammo") bump("reserve", n);
      else if (id === "rifleammo") {
        state.hasRifle = true;
        bump("rifleReserve", n);
      } else if (id === "shells") bump("shells", n);
      else if (id === "powder") bump("powder", n);
      else if (id === "bandage") bump("bandages", n);
      else if (id === "medkit") {
        state.health = state.maxHealth;
        state.downed = false;
        state.bleed = 0;
        bump("bandages", 2);
      } else if (id === "food") state.stamina = 100;
      else if (id === "padded") {
        state.armorMax = Math.max(state.armorMax, 60);
        state.armor = state.armorMax;
      } else if (id === "kevlar") {
        state.armorMax = 100;
        state.armor = 100;
      } else if (id === "pack") state.pack = true;
      else if (id === "flashlight") flashlight.intensity = 2.6;
      else if (id === "wood") bump("wood", n);
      else if (id === "scrap") bump("scrap", n);
      else if (id === "cloth") bump("cloth", n);
      else if (id === "tape") bump("tape", n);
      else if (id === "leather") bump("leather", n);
      else if (id === "rope") bump("rope", n);
      else if (id === "fuel") bump("fuel", n);
      else if (id === "nails") bump("nails", n);
      else if (id === "battery" || id === "tire" || id === "plugs" || id === "belt" || id === "jerry" || id === "scrapkit" || id === "toolbox") {
        state.carParts[id] = true;
      } else if (id === "carall") {
        for (const key of Object.keys(state.carParts)) state.carParts[key] = true;
      } else if (id === "walker") this.spawnStudioZombie("walker", n);
      else if (id === "packwalk") this.spawnStudioZombie("walker", 6);
      else if (id === "clearz") this.clearStudioZombies();
      else if (id === "brute") this.spawnStudioZombie("brute", 1);
      else if (id === "repair") {
        for (const key of Object.keys(state.carParts)) state.carParts[key] = true;
        state.carRepaired = true;
        world.setCarRepaired(true);
      } else if (id === "cabin" || id === "tocar" || id === "bench") this.teleport(id === "tocar" ? "car" : id);
      else if (id === "recipes") {
        for (const recipe of RECIPES) {
          if (!profile.recipes.includes(recipe.id)) profile.recipes.push(recipe.id);
        }
      } else if (id === "day") this.setPhase("day");
      else if (id === "night") this.setPhase("night");
      else if (id === "healself") {
        state.health = state.maxHealth;
        state.stamina = 100;
        state.downed = false;
        state.bleed = 0;
      } else if (id === "giveall") {
        for (const item of ["rifle", "ammo", "rifleammo", "bandage", "kevlar", "pack", "wood", "scrap", "fuel", "carall", "recipes"]) {
          this.grant(item, item === "ammo" ? 40 : item === "wood" || item === "scrap" ? 20 : 1);
        }
      } else return `Unknown item ${id}.`;
      audio.pickup();
      state.toast = `${id} granted`;
      state.toastT = 1.6;
      return `Granted ${id}.`;
    },
    dispose() {
      renderer.setAnimationLoop(null);
      renderer.dispose();
    },
  };
}

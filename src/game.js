import * as THREE from "three";
import { ACHIEVEMENTS, LIGHTS, PERKS, RECIPES, SUPPLIES, SURVIVORS } from "./data.js";
import { createWorld, resolveCollision } from "./world.js";

const DAY_LEN = 70;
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

function makeZombieMesh() {
  const g = new THREE.Group();
  const skin = new THREE.MeshStandardMaterial({ color: 0x6d7a62, roughness: 0.85 });
  const cloth = new THREE.MeshStandardMaterial({ color: 0x2c3036, roughness: 0.9 });
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.75, 0.32), cloth);
  body.position.y = 1.05;
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.34, 0.32), skin);
  head.position.y = 1.62;
  const legL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.7, 0.2), cloth);
  legL.position.set(-0.14, 0.35, 0);
  const legR = legL.clone();
  legR.position.x = 0.14;
  const armL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.6, 0.14), skin);
  armL.position.set(-0.4, 1.05, 0.1);
  armL.rotation.x = -0.8;
  const armR = armL.clone();
  armR.position.x = 0.4;
  const eyeMat = new THREE.MeshStandardMaterial({ color: 0x220000, emissive: 0xff2a1a, emissiveIntensity: 1.4 });
  const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.04, 0.04), eyeMat);
  eyeL.position.set(-0.08, 1.66, 0.16);
  const eyeR = eyeL.clone();
  eyeR.position.x = 0.08;
  g.add(body, head, legL, legR, armL, armR, eyeL, eyeR);
  g.userData.limbs = { legL, legR, armL, armR };
  return g;
}

export function createGame({ canvas, profile, audio, input, onHud, onEnd, onBench, onSupplies, onAchieve, onInventory, onMap }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: profile.settings.quality !== "low", powerPreference: "high-performance" });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = !!profile.settings.shadows && profile.settings.quality !== "low";
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0b1016);
  scene.fog = new THREE.FogExp2(0x0b1016, 0.028);

  const camera = new THREE.PerspectiveCamera(profile.settings.fov, 1, 0.08, 120);
  scene.add(camera);

  const hemi = new THREE.HemisphereLight(0xc5d2e4, 0x3a3024, 0.9);
  scene.add(hemi);
  const ambient = new THREE.AmbientLight(0xb7c0cc, 0.28);
  scene.add(ambient);
  const viewFill = new THREE.PointLight(0xffe6c8, 0.55, 3, 2);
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

  const gun = new THREE.Group();
  const gunMat = new THREE.MeshStandardMaterial({ color: 0x8d949c, metalness: 0.55, roughness: 0.35 });
  const slide = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.09, 0.32), gunMat);
  const barrel = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.035, 0.16), gunMat);
  barrel.position.set(0, 0.01, -0.22);
  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.14, 0.09), new THREE.MeshStandardMaterial({ color: 0x3a2a1c }));
  grip.position.set(0, -0.1, 0.08);
  gun.add(slide, barrel, grip);
  gun.scale.setScalar(0.85);
  gun.position.set(0.26, -0.24, -0.48);
  camera.add(gun);

  const rifle = new THREE.Group();
  const rifleMat = new THREE.MeshStandardMaterial({ color: 0x3a332c, metalness: 0.35, roughness: 0.45 });
  const rifleBody = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.08, 0.62), rifleMat);
  const rifleBarrel = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.025, 0.28), new THREE.MeshStandardMaterial({ color: 0x8d949c, metalness: 0.6, roughness: 0.3 }));
  rifleBarrel.position.set(0, 0.02, -0.42);
  const rifleStock = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.1, 0.18), new THREE.MeshStandardMaterial({ color: 0x5a3a22 }));
  rifleStock.position.set(0, -0.04, 0.28);
  rifle.add(rifleBody, rifleBarrel, rifleStock);
  rifle.position.set(0.24, -0.22, -0.52);
  camera.add(rifle);

  const knife = new THREE.Group();
  const blade = new THREE.Mesh(
    new THREE.BoxGeometry(0.035, 0.012, 0.42),
    new THREE.MeshStandardMaterial({ color: 0xc5ced6, metalness: 0.7, roughness: 0.25 })
  );
  blade.position.set(0, 0.02, -0.18);
  const handle = new THREE.Mesh(
    new THREE.BoxGeometry(0.045, 0.03, 0.16),
    new THREE.MeshStandardMaterial({ color: 0x2a2118, roughness: 0.7 })
  );
  handle.position.set(0, 0, 0.1);
  knife.add(blade, handle);
  knife.position.set(0.28, -0.22, -0.42);
  knife.rotation.z = -0.35;
  camera.add(knife);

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
  };

  if (profile.loadout === "spareAmmo") state.reserve += 16;
  if (profile.loadout === "kit") state.bandages += 1;
  if (profile.loadout === "boards") state.wood += 2;

  const zombies = [];
  const raycaster = new THREE.Raycaster();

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
    state.yaw = 0.15;
    state.pitch = 0;
    state.pos.set(1.5, 0, 2.4);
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
    state.hasRifle = false;
    state.rifleMag = 0;
    state.rifleReserve = 0;
    state.weapon = "knife";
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
    clearZombies();
    spawnDay();
    flashlight.intensity = 0;
    if (state.modeName === "royale") {
      state.phase = "day";
      state.phaseTime = DAY_LEN;
      updateDayNight(0);
      say("Zombie Royale. Hold the valley as long as you can.", 4);
    } else {
      say("Day 1. Search the valley for wood, scrap, and fuel.", 4);
    }
    audio.setNight(false);
    input.setUiMode(false);
    input.requestLock();
  }

  function enterAttract() {
    state.mode = "attract";
    state.running = false;
    state.paused = false;
    clearZombies();
    input.setUiMode(true);
    audio.setNight(true);
  }

  function eyeHeight() {
    return state.crouch ? 1.15 : 1.62;
  }

  function nearestLoot() {
    let best = null;
    let bestD = 2.1;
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
    if (rifleShot) state.rifleMag -= 1;
    else state.mag -= 1;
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
      z.hp -= state.weapon === "knife" && profile.recipes.includes("knife") ? 30 : 22;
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
      limbs.legL.rotation.x = Math.sin(z.bob) * 0.45;
      limbs.legR.rotation.x = Math.sin(z.bob + Math.PI) * 0.45;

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
    camera.position.set(14 + Math.sin(t) * 3, 2.6, 18 + Math.cos(t) * 2);
    camera.lookAt(6.5, 1.1, 8.5);
    hemi.intensity = 0.55;
    ambient.intensity = 0.22;
    sun.intensity = 0.45;
    sun.color.set(0xffd2a8);
    scene.fog.density = 0.018;
    scene.background.set(0x121820);
    scene.fog.color.copy(scene.background);
    world.cabinLight.intensity = 1.4;
    flashlight.intensity = 0;
    gun.visible = false;
    knife.visible = false;
    rifle.visible = false;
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
    if (sprinting) state.stamina = Math.max(0, state.stamina - dt * 18 * (1 - mods.stamina));
    else state.stamina = Math.min(100, state.stamina + dt * 14);

    const speed = (state.downed ? 1.15 : state.crouch ? 2.1 : sprinting ? 6.3 : 4.1) * (1 + mods.speed + (sprinting ? survivor.bonus.sprint || 0 : 0));
    const sin = Math.sin(state.yaw);
    const cos = Math.cos(state.yaw);
    const beforeX = state.pos.x;
    const beforeZ = state.pos.z;
    state.pos.x += (move.x * cos + move.z * sin) * speed * dt;
    state.pos.z += (-move.x * sin + move.z * cos) * speed * dt;
    resolveCollision(state.pos, 0.38, world.solids);
    state.traveled += Math.hypot(state.pos.x - beforeX, state.pos.z - beforeZ);
    if (state.traveled > 40) unlock("legs");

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
    gun.visible = state.weapon === "pistol" && !state.downed;
    knife.visible = state.weapon === "knife" && !state.downed;
    rifle.visible = state.weapon === "rifle" && !state.downed;
    if (aiming && state.weapon === "pistol") gun.position.set(0.02, -0.14, -0.4);
    else gun.position.x = 0.26;
    if (aiming && state.weapon === "rifle") rifle.position.set(0.02, -0.12, -0.46);
    else rifle.position.x = 0.24;
    rifle.position.z += (-0.52 - rifle.position.z) * Math.min(1, dt * 12);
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
    hemi.intensity = night ? 0.28 : 1.05;
    ambient.intensity = night ? 0.12 : 0.34;
    viewFill.intensity = night ? 0.35 : 0.7;
    sun.intensity = night ? 0.16 : 1.35;
    sun.color.set(night ? 0x9aafd0 : 0xffe2bc);
    scene.fog.density = night ? 0.03 : 0.012;
    scene.background.set(night ? 0x070b12 : 0x6f8498);
    scene.fog.color.copy(scene.background);
    world.cabinLight.intensity = night ? 1.6 : 0.2;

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
    else updateRun(raw);
    renderer.render(scene, camera);
  }

  resize();
  window.addEventListener("resize", resize);
  renderer.setAnimationLoop(frame);

  return {
    startRun,
    enterAttract,
    resize,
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
      else state[recipe.gives] = (state[recipe.gives] || 0) + 1;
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
    dispose() {
      renderer.setAnimationLoop(null);
      renderer.dispose();
    },
  };
}

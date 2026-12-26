import { createRenderer, lookAt, multiply, perspective } from "./gl.js";
import { createChicago, moveWithCollision, raySolids } from "./map.js";

const CREW_NAMES = ["Lio", "Nia", "Reese", "Omar", "Pax"];
const OPP_NAMES = ["Voss", "Kade", "Rin", "Joss", "Bex", "Tarn"];
const DAY = 8 * 60;

export function freshKit() {
  return {
    cash: 10,
    gun: { name: "Hi-Point", clip: false, ammo: 0 },
    pockets: [
      { id: "mild", name: "Black & Mild" },
      { id: "bud", name: "Reggie dirt bud" },
      { id: "beer", name: "Half-drank beer" },
    ],
    day: 1,
    dayT: 0,
  };
}

function clamp(v, a, b) {
  return Math.max(a, Math.min(b, v));
}

export function createWorldGame(canvas, hooks) {
  const renderer = createRenderer(canvas);
  const city = createChicago();
  const keys = new Set();
  const state = {
    mode: "menu",
    name: "Rook",
    hp: 100,
    alive: true,
    x: city.spawns.player[0],
    z: city.spawns.player[2],
    yaw: 0,
    pitch: 0,
    fireHeld: false,
    fireCd: 0,
    people: [],
    songs: [],
    prompt: "",
    feed: [],
    cash: 10,
    gun: { name: "Hi-Point", clip: false, ammo: 0 },
    pockets: [],
    day: 1,
    dayT: 0,
    dryCd: 0,
  };

  function person(opts) {
    return {
      name: opts.name,
      role: opts.role,
      x: opts.x,
      z: opts.z,
      yaw: 0,
      hp: 80,
      alive: true,
      fireCd: 0,
    };
  }

  function start(name, saved) {
    const kit = saved && saved.gun ? saved : freshKit();
    state.mode = "play";
    state.name = name || "Rook";
    state.hp = saved && saved.hp ? saved.hp : 100;
    state.alive = true;
    state.x = city.spawns.player[0];
    state.z = city.spawns.player[2];
    state.yaw = Math.PI;
    state.pitch = 0;
    state.songs = Array.isArray(saved?.songs) ? saved.songs : [];
    state.cash = kit.cash ?? 10;
    state.gun = { name: kit.gun.name || "Hi-Point", clip: Boolean(kit.gun.clip), ammo: kit.gun.ammo || 0 };
    state.pockets = (kit.pockets || freshKit().pockets).map((item) => ({ id: item.id, name: item.name }));
    state.day = kit.day || 1;
    state.dayT = kit.dayT || 0;
    state.dryCd = 0;
    state.feed = [`${state.name} hits the block with $${state.cash}`];
    state.people = [
      ...city.spawns.crew.map((spot, i) => person({ name: CREW_NAMES[i], role: "crew", x: spot[0], z: spot[2] })),
      ...city.spawns.opps.map((spot, i) => person({ name: OPP_NAMES[i], role: "opp", x: spot[0], z: spot[2] })),
    ];
    canvas.requestPointerLock?.();
  }

  function useItem(id) {
    if (state.mode !== "play" || !state.alive) return false;
    const index = state.pockets.findIndex((item) => item.id === id);
    if (index < 0) return false;
    const [item] = state.pockets.splice(index, 1);
    state.feed.unshift(`Used ${item.name}`);
    state.feed = state.feed.slice(0, 4);
    return true;
  }

  function eye() {
    return { x: state.x, y: 1.62, z: state.z };
  }

  function dir() {
    const cp = Math.cos(state.pitch);
    return { x: -Math.sin(state.yaw) * cp, y: Math.sin(state.pitch), z: -Math.cos(state.yaw) * cp };
  }

  function nearest(role, range) {
    let best = null;
    let bestD = range;
    for (const who of state.people) {
      if (!who.alive || (role && who.role !== role)) continue;
      const d = Math.hypot(who.x - state.x, who.z - state.z);
      if (d < bestD) {
        best = who;
        bestD = d;
      }
    }
    return best;
  }

  function recruit() {
    const who = nearest("crew", 4.5);
    if (!who) return false;
    who.role = "joined";
    state.feed.unshift(`${who.name} joined the crew`);
    state.feed = state.feed.slice(0, 4);
    return true;
  }

  function nearStudio() {
    return Math.hypot(state.x - city.studio.x, state.z - city.studio.z) < 12;
  }

  function use() {
    if (state.mode !== "play" || !state.alive) return;
    if (recruit()) return;
    if (nearStudio()) {
      state.mode = "studio";
      document.exitPointerLock?.();
      hooks.onStudio();
    }
  }

  function saveSong(song) {
    state.songs.push({ ...song, kick: [...song.kick], snare: [...song.snare], hat: [...song.hat] });
    resume();
    state.feed.unshift(`Saved ${song.title}`);
  }

  function resume() {
    if (!state.alive) return;
    state.mode = "play";
    canvas.requestPointerLock?.();
  }

  function hurtPlayer(amount, from) {
    if (!state.alive) return;
    state.hp -= amount;
    if (state.hp > 0) return;
    state.hp = 0;
    state.alive = false;
    state.mode = "dead";
    state.feed.unshift(`${from} ended the run`);
    document.exitPointerLock?.();
    hooks.onDeath(summary());
  }

  function summary() {
    return {
      name: state.name,
      songs: state.songs.map((song) => song.title),
      crew: state.people.filter((who) => who.role === "joined").map((who) => who.name),
      cash: state.cash,
      day: state.day,
    };
  }

  function shoot() {
    if (!state.gun.clip) {
      if (state.dryCd <= 0) {
        state.feed.unshift("The Hi-Point has no clip");
        state.feed = state.feed.slice(0, 4);
        state.dryCd = 0.8;
      }
      return;
    }
    if (state.gun.ammo <= 0) {
      if (state.dryCd <= 0) {
        state.feed.unshift("The Hi-Point is empty");
        state.feed = state.feed.slice(0, 4);
        state.dryCd = 0.8;
      }
      return;
    }
    state.gun.ammo -= 1;
    const origin = eye();
    const aim = dir();
    const wall = raySolids(city.solids, origin, aim, 70);
    let best = null;
    let bestT = wall;
    for (const who of state.people) {
      if (!who.alive || who.role === "joined" || who.role === "crew") continue;
      const hit = raySphere(origin, aim, { x: who.x, y: 1.0, z: who.z }, 0.42);
      const head = raySphere(origin, aim, { x: who.x, y: 1.58, z: who.z }, 0.18);
      const t = head != null && head < (hit ?? 1e9) ? head : hit;
      if (t != null && t < bestT) {
        best = who;
        bestT = t;
      }
    }
    if (!best) return;
    best.hp -= headish(origin, aim, best) ? 55 : 28;
    if (best.hp <= 0) {
      best.alive = false;
      state.feed.unshift(`${best.name} is down`);
      state.feed = state.feed.slice(0, 4);
    }
  }

  function headish(origin, aim, who) {
    const head = raySphere(origin, aim, { x: who.x, y: 1.58, z: who.z }, 0.18);
    return head != null;
  }

  function raySphere(origin, aim, center, radius) {
    const ox = origin.x - center.x;
    const oy = origin.y - center.y;
    const oz = origin.z - center.z;
    const b = ox * aim.x + oy * aim.y + oz * aim.z;
    const c = ox * ox + oy * oy + oz * oz - radius * radius;
    const disc = b * b - c;
    if (disc < 0) return null;
    const t = -b - Math.sqrt(disc);
    return t > 0 ? t : null;
  }

  function updatePerson(who, dt) {
    if (!who.alive) return;
    let tx = who.x;
    let tz = who.z;
    if (who.role === "joined") {
      tx = state.x - 1.6;
      tz = state.z + 1.4;
    } else if (who.role === "opp" && state.alive) {
      const d = Math.hypot(state.x - who.x, state.z - who.z);
      if (d < 18) {
        tx = state.x;
        tz = state.z;
        who.yaw = Math.atan2(-(state.x - who.x), -(state.z - who.z));
        if (d < 14 && d > 5) {
          who.fireCd -= dt;
          if (who.fireCd <= 0) {
            who.fireCd = 1.15;
            hurtPlayer(7, who.name);
          }
        }
      }
    } else {
      tx = who.x + Math.sin(performance.now() * 0.0002 + who.x) * 0.2;
      tz = who.z + Math.cos(performance.now() * 0.0002 + who.z) * 0.2;
    }
    const dx = tx - who.x;
    const dz = tz - who.z;
    const dist = Math.hypot(dx, dz);
    if (dist > 1.5) moveWithCollision(city.solids, who, (dx / dist) * 3.1 * dt, (dz / dist) * 3.1 * dt, 0.38);
  }

  function update(dt) {
    if (state.mode !== "play" || !state.alive) return;
    const speed = keys.has("ShiftLeft") ? 6.6 : 4.4;
    let mx = 0;
    let mz = 0;
    if (keys.has("KeyW")) mz -= 1;
    if (keys.has("KeyS")) mz += 1;
    if (keys.has("KeyA")) mx -= 1;
    if (keys.has("KeyD")) mx += 1;
    if (hooks.touchMove) {
      mx += hooks.touchMove.x;
      mz += hooks.touchMove.z;
    }
    const len = Math.hypot(mx, mz);
    if (len > 0) {
      mx /= len;
      mz /= len;
      const sin = Math.sin(state.yaw);
      const cos = Math.cos(state.yaw);
      moveWithCollision(city.solids, state, (mx * cos + mz * sin) * speed * dt, (-mx * sin + mz * cos) * speed * dt, 0.4);
    }
    state.dayT += dt;
    if (state.dayT >= DAY) {
      state.dayT -= DAY;
      state.day += 1;
      state.feed.unshift(`Day ${state.day}`);
      state.feed = state.feed.slice(0, 4);
    }
    state.fireCd = Math.max(0, state.fireCd - dt);
    state.dryCd = Math.max(0, state.dryCd - dt);
    if ((state.fireHeld || keys.has("Mouse0")) && state.fireCd <= 0) {
      shoot();
      state.fireCd = 0.16;
    }
    for (const who of state.people) updatePerson(who, dt);
    if (nearStudio()) state.prompt = "E  open the song session";
    else if (nearest("crew", 4.5)) state.prompt = "E  join crew";
    else state.prompt = "";
  }

  function draw() {
    const aspect = renderer.resize();
    const origin = [state.x, 1.62, state.z];
    const aim = dir();
    const view = lookAt(origin, [origin[0] + aim.x, origin[1] + aim.y, origin[2] + aim.z]);
    const proj = perspective(1.15, aspect, 0.08, 180);
    renderer.begin(multiply(proj, view), origin);
    for (const box of city.boxes) renderer.box(box.x, box.y, box.z, box.sx, box.sy, box.sz, box.color);
    for (const who of state.people) {
      if (!who.alive) continue;
      const color = who.role === "opp" ? [0.62, 0.18, 0.16] : who.role === "joined" ? [0.2, 0.42, 0.7] : [0.45, 0.4, 0.32];
      renderer.box(who.x, 0.85, who.z, 0.55, 1.3, 0.38, color, who.yaw);
      renderer.box(who.x, 1.62, who.z, 0.32, 0.32, 0.32, [0.7, 0.56, 0.44], who.yaw);
    }
    if (state.alive) {
      renderer.box(state.x + aim.x * 0.45, 1.4 + aim.y * 0.4, state.z + aim.z * 0.45, 0.08, 0.1, 0.36, [0.15, 0.16, 0.18], state.yaw);
      if (state.gun.clip) {
        renderer.box(state.x + aim.x * 0.38, 1.32 + aim.y * 0.34, state.z + aim.z * 0.38, 0.05, 0.12, 0.05, [0.22, 0.22, 0.24], state.yaw);
      }
    }
  }

  function hud() {
    return {
      mode: state.mode,
      name: state.name,
      hp: state.hp,
      alive: state.alive,
      prompt: state.prompt,
      feed: state.feed,
      songs: state.songs.length,
      songList: state.songs,
      crew: state.people.filter((who) => who.role === "joined").map((who) => who.name),
      cash: state.cash,
      gun: { ...state.gun },
      pockets: state.pockets.map((item) => ({ ...item })),
      day: state.day,
      dayT: state.dayT,
      x: state.x,
      z: state.z,
      people: state.people.map((who) => ({ x: who.x, z: who.z, role: who.role, alive: who.alive })),
      studio: city.studio,
    };
  }

  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    update(dt);
    draw();
    if (state.mode === "play") hooks.onHud(hud());
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  window.addEventListener("keydown", (e) => {
    keys.add(e.code);
    if (e.code === "KeyE") use();
    if (e.code === "Digit1") useItem(state.pockets[0]?.id);
    if (e.code === "Digit2") useItem(state.pockets[1]?.id);
    if (e.code === "Digit3") useItem(state.pockets[2]?.id);
  });
  window.addEventListener("keyup", (e) => keys.delete(e.code));
  window.addEventListener("mousedown", (e) => {
    if (state.mode !== "play") return;
    if (e.button === 0) state.fireHeld = true;
    if (document.pointerLockElement !== canvas) canvas.requestPointerLock?.();
  });
  window.addEventListener("mouseup", (e) => {
    if (e.button === 0) state.fireHeld = false;
  });
  window.addEventListener("mousemove", (e) => {
    if (document.pointerLockElement !== canvas || state.mode !== "play") return;
    state.yaw -= e.movementX * 0.0022;
    state.pitch = clamp(state.pitch - e.movementY * 0.0022, -1.2, 1.2);
  });

  return {
    start,
    use,
    useItem,
    saveSong,
    resume,
    look(dx, dy) {
      state.yaw -= dx * 0.005;
      state.pitch = clamp(state.pitch - dy * 0.005, -1.2, 1.2);
    },
    setFire(on) {
      state.fireHeld = on;
    },
    hud,
    summary,
  };
}

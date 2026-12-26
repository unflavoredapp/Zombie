import { createRenderer, lookAt, multiply, perspective } from "./gl.js";
import { createMap, moveWithCollision, raySolids } from "./maps.js";

const BOT_NAMES = ["Mara", "Cole", "June"];

function clamp(v, a, b) {
  return Math.max(a, Math.min(b, v));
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

export function createOutbreak(canvas, hooks) {
  const renderer = createRenderer(canvas);
  const keys = new Set();
  let map = createMap("ward");
  const state = {
    mode: "menu",
    hp: 100,
    alive: true,
    x: 0,
    z: 0,
    yaw: 0,
    pitch: 0,
    mag: 30,
    reserve: 240,
    reload: 0,
    fireCd: 0,
    fireHeld: false,
    bots: [],
    zombies: [],
    step: 0,
    hold: 0,
    kills: 0,
    time: 0,
    prompt: "",
    feed: [],
    revive: 0,
  };

  function note(line) {
    state.feed.unshift(line);
    state.feed = state.feed.slice(0, 4);
  }

  function spawnZombie(x, z) {
    state.zombies.push({ x, z, hp: 70, alive: true, bite: 0, yaw: 0 });
  }

  function scatter(count, away) {
    let made = 0;
    let guard = 0;
    while (made < count && guard < 400) {
      guard += 1;
      const x = (Math.random() * 2 - 1) * 62;
      const z = (Math.random() * 2 - 1) * 62;
      if (Math.hypot(x - away[0], z - away[1]) < 16) continue;
      spawnZombie(x, z);
      made += 1;
    }
  }

  function start(mapId) {
    map = createMap(mapId || "ward");
    state.mode = "play";
    state.hp = 100;
    state.alive = true;
    state.x = map.spawn[0];
    state.z = map.spawn[1];
    state.yaw = Math.PI * 0.75;
    state.pitch = 0;
    state.mag = 30;
    state.reserve = 240;
    state.reload = 0;
    state.step = 0;
    state.hold = 0;
    state.kills = 0;
    state.time = 0;
    state.revive = 0;
    state.feed = [];
    state.bots = BOT_NAMES.map((name, i) => ({
      name,
      x: map.bots[i][0],
      z: map.bots[i][1],
      hp: 100,
      down: false,
      bleed: 0,
      fireCd: 0,
      yaw: 0,
    }));
    state.zombies = [];
    scatter(22, map.spawn);
    note(map.name + " started");
    canvas.requestPointerLock?.();
  }

  function objective() {
    return map.objectives[state.step] || null;
  }

  function eye() {
    return { x: state.x, y: 1.62, z: state.z };
  }

  function dir() {
    const cp = Math.cos(state.pitch);
    return { x: -Math.sin(state.yaw) * cp, y: Math.sin(state.pitch), z: -Math.cos(state.yaw) * cp };
  }

  function hurtPlayer(amount) {
    if (!state.alive || state.mode !== "play") return;
    state.hp -= amount;
    if (state.hp > 0) return;
    state.hp = 0;
    state.alive = false;
    state.mode = "dead";
    document.exitPointerLock?.();
    hooks.onEnd(summary(false));
  }

  function summary(won) {
    return { won, map: map.name, kills: state.kills, time: state.time, bots: state.bots.filter((b) => !b.down).map((b) => b.name) };
  }

  function shootFrom(origin, aim, spread, damage) {
    const jitter = {
      x: aim.x + (Math.random() - 0.5) * spread,
      y: aim.y + (Math.random() - 0.5) * spread,
      z: aim.z + (Math.random() - 0.5) * spread,
    };
    const len = Math.hypot(jitter.x, jitter.y, jitter.z) || 1;
    jitter.x /= len;
    jitter.y /= len;
    jitter.z /= len;
    const wall = raySolids(map.solids, origin, jitter, 48);
    let best = null;
    let bestT = wall;
    for (const zombie of state.zombies) {
      if (!zombie.alive) continue;
      const body = raySphere(origin, jitter, { x: zombie.x, y: 1.0, z: zombie.z }, 0.42);
      const head = raySphere(origin, jitter, { x: zombie.x, y: 1.55, z: zombie.z }, 0.2);
      const t = head != null && head < (body ?? 1e9) ? head : body;
      if (t != null && t < bestT) {
        best = zombie;
        bestT = t;
      }
    }
    if (!best) return;
    best.hp -= damage;
    if (best.hp <= 0) {
      best.alive = false;
      state.kills += 1;
    }
  }

  function playerShot() {
    if (state.reload > 0) return;
    if (state.mag <= 0) {
      beginReload();
      return;
    }
    state.mag -= 1;
    shootFrom(eye(), dir(), 0.02, 36);
  }

  function beginReload() {
    if (state.reload > 0 || state.mag >= 30 || state.reserve <= 0) return;
    state.reload = 1.35;
  }

  function nearestZombie(x, z, range) {
    let best = null;
    let bestD = range;
    for (const zombie of state.zombies) {
      if (!zombie.alive) continue;
      const d = Math.hypot(zombie.x - x, zombie.z - z);
      if (d < bestD) {
        best = zombie;
        bestD = d;
      }
    }
    return best;
  }

  function sees(x, z, tx, tz) {
    const dx = tx - x;
    const dz = tz - z;
    const dist = Math.hypot(dx, dz) || 1;
    const wall = raySolids(map.solids, { x, y: 1.5, z }, { x: dx / dist, y: 0, z: dz / dist }, dist);
    return wall >= dist - 0.4;
  }

  function updateBots(dt) {
    state.bots.forEach((bot, i) => {
      if (bot.down) {
        bot.bleed += dt;
        return;
      }
        const zombie = nearestZombie(bot.x, bot.z, 24);
      let tx = state.x + Math.sin(i * 2.1) * 2.2;
      let tz = state.z + Math.cos(i * 2.1) * 2.2;
      if (zombie && sees(bot.x, bot.z, zombie.x, zombie.z)) {
        bot.yaw = Math.atan2(-(zombie.x - bot.x), -(zombie.z - bot.z));
        bot.fireCd -= dt;
        const dist = Math.hypot(zombie.x - bot.x, zombie.z - bot.z);
        if (dist < 22 && bot.fireCd <= 0) {
          bot.fireCd = 0.2;
          const aim = { x: zombie.x - bot.x, y: 0.1, z: zombie.z - bot.z };
          const len = Math.hypot(aim.x, aim.y, aim.z) || 1;
          shootFrom({ x: bot.x, y: 1.5, z: bot.z }, { x: aim.x / len, y: aim.y / len, z: aim.z / len }, 0.04, 22);
        }
        if (dist < 7) {
          tx = bot.x - (zombie.x - bot.x);
          tz = bot.z - (zombie.z - bot.z);
        }
      }
      const dx = tx - bot.x;
      const dz = tz - bot.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 1.3) {
        bot.yaw = Math.atan2(-dx, -dz);
        moveWithCollision(map.solids, bot, (dx / dist) * 5.1 * dt, (dz / dist) * 5.1 * dt, 0.36);
      }
    });
  }

  function updateZombies(dt) {
    for (const zombie of state.zombies) {
      if (!zombie.alive) continue;
      let target = state.alive ? { x: state.x, z: state.z, kind: "player" } : null;
      let best = target ? Math.hypot(state.x - zombie.x, state.z - zombie.z) : 999;
      for (const bot of state.bots) {
        if (bot.down) continue;
        const d = Math.hypot(bot.x - zombie.x, bot.z - zombie.z);
        if (d < best) {
          best = d;
          target = { x: bot.x, z: bot.z, kind: "bot", bot };
        }
      }
      if (!target || best > 24) {
        zombie.x += Math.sin(state.time + zombie.z) * 0.4 * dt;
        zombie.z += Math.cos(state.time + zombie.x) * 0.4 * dt;
        continue;
      }
      const dx = target.x - zombie.x;
      const dz = target.z - zombie.z;
      const dist = Math.hypot(dx, dz) || 1;
      zombie.yaw = Math.atan2(-dx, -dz);
      if (dist > 1.15) moveWithCollision(map.solids, zombie, (dx / dist) * 2.55 * dt, (dz / dist) * 2.55 * dt, 0.34);
      else {
        zombie.bite -= dt;
        if (zombie.bite <= 0) {
          zombie.bite = 1.05;
          if (target.kind === "player") hurtPlayer(6);
          else {
            target.bot.hp -= 10;
            if (target.bot.hp <= 0) {
              target.bot.hp = 0;
              target.bot.down = true;
              target.bot.bleed = 0;
              note(target.bot.name + " is down");
            }
          }
        }
      }
    }
    for (const bot of state.bots) {
      if (bot.down && bot.bleed > 22) {
        bot.bleed = 22;
        bot.down = "dead";
        note(bot.name + " is gone");
      }
    }
  }

  function updateMission(dt) {
    const step = objective();
    if (!step) return;
    const dist = Math.hypot(state.x - step.x, state.z - step.z);
    if (step.kind === "hold") {
      if (dist < step.radius) {
        if (state.hold === 0) scatter(10, [state.x, state.z]);
        state.hold += dt;
        if (state.hold >= step.seconds) advance();
      }
    } else if (dist < step.radius) advance();
  }

  function advance() {
    const step = objective();
    if (step) note(step.label + " complete");
    state.step += 1;
    state.hold = 0;
    if (state.step >= map.objectives.length) {
      state.mode = "won";
      document.exitPointerLock?.();
      hooks.onEnd(summary(true));
    } else if (objective()?.kind === "hold") scatter(8, [state.x, state.z]);
  }

  function downedBot() {
    return state.bots.find((bot) => bot.down === true && Math.hypot(bot.x - state.x, bot.z - state.z) < 2.4);
  }

  function update(dt) {
    if (state.mode !== "play" || !state.alive) return;
    state.time += dt;
    const speed = keys.has("ShiftLeft") ? 6.6 : 4.5;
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
      moveWithCollision(map.solids, state, (mx * cos + mz * sin) * speed * dt, (-mx * sin + mz * cos) * speed * dt, 0.38);
    }
    if (state.reload > 0) {
      state.reload -= dt;
      if (state.reload <= 0) {
        const need = 30 - state.mag;
        const take = Math.min(need, state.reserve);
        state.mag += take;
        state.reserve -= take;
        state.reload = 0;
      }
    }
    state.fireCd = Math.max(0, state.fireCd - dt);
    if ((state.fireHeld || keys.has("Mouse0")) && state.fireCd <= 0) {
      playerShot();
      state.fireCd = 0.13;
    }
    updateBots(dt);
    updateZombies(dt);
    updateMission(dt);
    const down = downedBot();
    if (down && keys.has("KeyE")) {
      state.revive += dt;
      state.prompt = "Reviving " + down.name;
      if (state.revive >= 1.6) {
        down.down = false;
        down.hp = 45;
        down.bleed = 0;
        state.revive = 0;
        note(down.name + " is up");
      }
    } else {
      state.revive = 0;
      const step = objective();
      state.prompt = step ? step.label : "";
    }
  }

  function draw() {
    const aspect = renderer.resize();
    const origin = [state.x, 1.62, state.z];
    const aim = dir();
    const view = lookAt(origin, [origin[0] + aim.x, origin[1] + aim.y, origin[2] + aim.z]);
    const proj = perspective(1.15, aspect, 0.08, 180);
    renderer.begin(multiply(proj, view), origin, map.fog);
    for (const item of map.boxes) renderer.box(item.x, item.y, item.z, item.sx, item.sy, item.sz, item.color);
    for (const step of map.objectives) {
      renderer.box(step.x, 0.08, step.z, step.radius * 0.7, 0.08, step.radius * 0.7, step.kind === "hold" ? [0.75, 0.55, 0.15] : [0.2, 0.55, 0.35]);
    }
    for (const zombie of state.zombies) {
      if (!zombie.alive) continue;
      renderer.box(zombie.x, 0.85, zombie.z, 0.5, 1.5, 0.4, [0.28, 0.4, 0.26], zombie.yaw);
      renderer.box(zombie.x, 1.62, zombie.z, 0.32, 0.32, 0.32, [0.4, 0.48, 0.34], zombie.yaw);
    }
    for (const bot of state.bots) {
      if (bot.down === "dead") continue;
      const color = bot.down ? [0.45, 0.2, 0.18] : [0.2, 0.38, 0.72];
      renderer.box(bot.x, bot.down ? 0.35 : 0.9, bot.z, 0.5, bot.down ? 0.4 : 1.4, 0.36, color, bot.yaw);
    }
    if (state.alive && state.mode === "play") {
      renderer.box(state.x + aim.x * 0.4, 1.38 + aim.y * 0.35, state.z + aim.z * 0.4, 0.07, 0.08, 0.42, [0.12, 0.12, 0.13], state.yaw);
    }
  }

  function hud() {
    const step = objective();
    return {
      mode: state.mode,
      map: map.name,
      mapId: map.id,
      hp: state.hp,
      mag: state.mag,
      reserve: state.reserve,
      reload: state.reload > 0,
      kills: state.kills,
      prompt: state.prompt,
      feed: state.feed,
      step: state.step,
      steps: map.objectives.length,
      objective: step ? step.label : "Mission complete",
      hold: step && step.kind === "hold" ? Math.min(1, state.hold / step.seconds) : 0,
      x: state.x,
      z: state.z,
      yaw: state.yaw,
      bots: state.bots.map((bot) => ({ name: bot.name, hp: bot.hp, down: !!bot.down, x: bot.x, z: bot.z })),
      zombies: state.zombies.filter((z) => z.alive).map((z) => ({ x: z.x, z: z.z })),
      goal: step ? { x: step.x, z: step.z } : map.extract,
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
    if (e.code === "KeyR") beginReload();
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
    hud,
    look(dx, dy) {
      state.yaw -= dx * 0.005;
      state.pitch = clamp(state.pitch - dy * 0.005, -1.2, 1.2);
    },
    setFire(on) {
      state.fireHeld = on;
    },
    setUse(on) {
      if (on) keys.add("KeyE");
      else keys.delete("KeyE");
    },
    warp(x, z) {
      state.x = x;
      state.z = z;
    },
    face(yaw) {
      state.yaw = yaw;
    },
  };
}

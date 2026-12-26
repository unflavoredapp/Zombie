import { createRenderer, lookAt, multiply, perspective } from "./gl.js";
import { blocked, createYard, moveWithCollision, raySolids } from "./map.js";
import { WEAPONS, weaponById } from "./weapons.js";

const BOT_NAMES = ["Kite", "Moth", "Rook", "Silt", "Brant", "Nock", "Ash", "Holt", "Prow"];

function clamp(v, a, b) {
  return Math.max(a, Math.min(b, v));
}

export function createMatch(canvas, hooks) {
  const renderer = createRenderer(canvas);
  const yard = createYard();
  const keys = new Set();
  const state = {
    mode: "menu",
    match: "deathmatch",
    time: 480,
    scoreLimit: 30,
    domLimit: 200,
    player: null,
    actors: [],
    feed: [],
    weaponId: "vale",
    yaw: 0,
    pitch: 0,
    fireHeld: false,
    ads: false,
    reloadT: 0,
    fireCd: 0,
    recoil: 0,
    over: "",
  };

  function actor(opts) {
    const gun = weaponById(opts.weapon || state.weaponId);
    return {
      name: opts.name,
      team: opts.team,
      bot: !!opts.bot,
      x: opts.x,
      y: 0,
      z: opts.z,
      yaw: opts.yaw || 0,
      hp: 100,
      alive: true,
      respawn: 0,
      protect: 2,
      kills: 0,
      deaths: 0,
      mag: gun.mag,
      reserve: gun.mag * 3,
      gun,
      think: 0,
      target: null,
    };
  }

  function spawnPoint(team) {
    const list = state.match === "domination" ? (team === "ally" ? yard.spawns.ally : yard.spawns.rival) : yard.spawns.ffa;
    return list[Math.floor(Math.random() * list.length)];
  }

  function respawn(who) {
    const spot = spawnPoint(who.team);
    who.x = spot[0];
    who.z = spot[2];
    who.y = 0;
    who.hp = 100;
    who.alive = true;
    who.respawn = 0;
    who.protect = 2;
    who.mag = who.gun.mag;
  }

  function start(mode) {
    state.match = mode;
    state.mode = "play";
    state.time = 480;
    state.over = "";
    state.feed = [];
    const playerSpot = mode === "domination" ? yard.spawns.ally[0] : yard.spawns.ffa[0];
    state.yaw = Math.atan2(-(0 - playerSpot[0]), -(0 - playerSpot[2]));
    state.pitch = 0;
    state.reloadT = 0;
    state.player = actor({ name: "You", team: mode === "domination" ? "ally" : "ffa", x: playerSpot[0], z: playerSpot[2], weapon: state.weaponId });
    state.actors = [state.player];
    if (mode === "deathmatch") {
      for (let i = 0; i < 9; i++) {
        const spot = yard.spawns.ffa[(i + 1) % yard.spawns.ffa.length];
        state.actors.push(actor({ name: BOT_NAMES[i], team: "ffa", bot: true, x: spot[0], z: spot[2], yaw: Math.random() * 6 }));
      }
    } else {
      for (let i = 1; i < 5; i++) {
        const spot = yard.spawns.ally[i];
        state.actors.push(actor({ name: BOT_NAMES[i], team: "ally", bot: true, x: spot[0], z: spot[2] }));
      }
      for (let i = 0; i < 5; i++) {
        const spot = yard.spawns.rival[i];
        state.actors.push(actor({ name: BOT_NAMES[i + 4], team: "rival", bot: true, x: spot[0], z: spot[2], yaw: Math.PI }));
      }
      state.points = yard.points.map((point) => ({ ...point, owner: "", progress: 0 }));
      state.allyScore = 0;
      state.rivalScore = 0;
    }
    state.allyScore = state.allyScore || 0;
    state.rivalScore = state.rivalScore || 0;
    hooks.onHud(hud());
    canvas.requestPointerLock?.();
  }

  function eye(who) {
    return { x: who.x, y: who.y + 1.62, z: who.z };
  }

  function dirFrom(yaw, pitch) {
    const cp = Math.cos(pitch);
    return { x: -Math.sin(yaw) * cp, y: Math.sin(pitch), z: -Math.cos(yaw) * cp };
  }

  function hurt(target, amount, source, head) {
    if (!target.alive || target.protect > 0) return;
    target.hp -= amount;
    if (target.hp > 0) return;
    target.alive = false;
    target.deaths += 1;
    target.respawn = 3;
    source.kills += 1;
    state.feed.unshift(`${source.name}  ${head ? "headshot" : "kill"}  ${target.name}`);
    state.feed = state.feed.slice(0, 4);
    if (state.match === "deathmatch" && source.kills >= state.scoreLimit) end(`${source.name} wins`);
  }

  function end(text) {
    state.mode = "over";
    state.over = text;
    document.exitPointerLock?.();
  }

  function traceShot(shooter, yaw, pitch, gun) {
    const origin = eye(shooter);
    const dir = dirFrom(yaw, pitch);
    const wall = raySolids(yard.solids, origin, dir, gun.range);
    let best = null;
    let bestT = wall;
    let head = false;
    for (const other of state.actors) {
      if (other === shooter || !other.alive) continue;
      if (state.match === "domination" && other.team === shooter.team) continue;
      const body = raySphere(origin, dir, { x: other.x, y: other.y + 0.95, z: other.z }, 0.38);
      const skull = raySphere(origin, dir, { x: other.x, y: other.y + 1.58, z: other.z }, 0.18);
      const hit = skull != null && skull < bestT ? skull : body;
      if (hit != null && hit < bestT) {
        best = other;
        bestT = hit;
        head = skull != null && skull <= (body ?? 1e9);
      }
    }
    if (best) hurt(best, gun.damage * (head ? gun.head : 1), shooter, head);
  }

  function raySphere(origin, dir, center, radius) {
    const ox = origin.x - center.x;
    const oy = origin.y - center.y;
    const oz = origin.z - center.z;
    const b = ox * dir.x + oy * dir.y + oz * dir.z;
    const c = ox * ox + oy * oy + oz * oz - radius * radius;
    const disc = b * b - c;
    if (disc < 0) return null;
    const t = -b - Math.sqrt(disc);
    return t > 0 ? t : null;
  }

  function fire(shooter, yaw, pitch) {
    if (shooter.mag <= 0) return;
    shooter.mag -= 1;
    const gun = shooter.gun;
    for (let i = 0; i < gun.pellets; i++) {
      const spread = gun.spread * (shooter.bot ? 1.4 : state.ads ? 0.45 : 1);
      traceShot(shooter, yaw + (Math.random() - 0.5) * spread, pitch + (Math.random() - 0.5) * spread, gun);
    }
  }

  function visible(a, b) {
    const origin = eye(a);
    const dx = b.x - a.x;
    const dy = 1.2;
    const dz = b.z - a.z;
    const dist = Math.hypot(dx, dz) || 1;
    const dir = { x: dx / dist, y: (b.y + 1.2 - origin.y) / dist, z: dz / dist };
    const wall = raySolids(yard.solids, origin, dir, dist);
    return wall >= dist - 0.4;
  }

  function updateBot(bot, dt) {
    if (!bot.alive) return;
    bot.think -= dt;
    let target = null;
    let best = 1e9;
    for (const other of state.actors) {
      if (!other.alive || other === bot) continue;
      if (state.match === "domination" && other.team === bot.team) continue;
      if (state.match === "deathmatch" && other === bot) continue;
      const d = Math.hypot(other.x - bot.x, other.z - bot.z);
      if (d < best) {
        best = d;
        target = other;
      }
    }
    let goalX = bot.x;
    let goalZ = bot.z;
    if (state.match === "domination") {
      const point = state.points.find((entry) => entry.owner !== bot.team) || state.points[1];
      goalX = point.x;
      goalZ = point.z;
    }
    if (target && best < 28) {
      bot.yaw = Math.atan2(-(target.x - bot.x), -(target.z - bot.z));
      if (best > 8) {
        goalX = target.x;
        goalZ = target.z;
      }
      if (visible(bot, target) && best < bot.gun.range) {
        bot.fireCd = (bot.fireCd || 0) - dt;
        if (bot.fireCd <= 0) {
          fire(bot, bot.yaw, 0.02);
          bot.fireCd = 60 / bot.gun.rpm;
        }
      }
    }
    const dx = goalX - bot.x;
    const dz = goalZ - bot.z;
    const dist = Math.hypot(dx, dz);
    if (dist > 1.2) {
      const speed = 3.4;
      moveWithCollision(yard.solids, bot, (dx / dist) * speed * dt, (dz / dist) * speed * dt, 0.38);
    }
    if (bot.mag <= 0) bot.mag = bot.gun.mag;
  }

  function updatePlayer(dt) {
    const player = state.player;
    if (!player.alive) return;
    const speed = (keys.has("ShiftLeft") ? 6.4 : 4.3) * (state.ads ? 0.55 : 1);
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
      moveWithCollision(yard.solids, player, (mx * cos + mz * sin) * speed * dt, (-mx * sin + mz * cos) * speed * dt, 0.38);
    }
    state.fireCd = Math.max(0, state.fireCd - dt);
    state.recoil = Math.max(0, state.recoil - dt * 4);
    if (state.reloadT > 0) {
      state.reloadT -= dt;
      if (state.reloadT <= 0) {
        const need = player.gun.mag - player.mag;
        const take = Math.min(need, player.reserve);
        player.mag += take;
        player.reserve -= take;
      }
    } else if ((state.fireHeld || keys.has("Mouse0")) && state.fireCd <= 0 && player.mag > 0) {
      fire(player, state.yaw, state.pitch - state.recoil * 0.01);
      state.fireCd = 60 / player.gun.rpm;
      state.recoil = Math.min(8, state.recoil + player.gun.recoil);
      state.pitch = clamp(state.pitch + player.gun.recoil * 0.004, -1.2, 1.2);
    }
  }

  function updateDomination(dt) {
    for (const point of state.points) {
      let ally = 0;
      let rival = 0;
      for (const who of state.actors) {
        if (!who.alive) continue;
        if (Math.hypot(who.x - point.x, who.z - point.z) > 4.2) continue;
        if (who.team === "ally") ally += 1;
        else rival += 1;
      }
      if (ally > 0 && rival === 0) point.progress = Math.min(1, point.progress + dt * 0.35);
      else if (rival > 0 && ally === 0) point.progress = Math.max(-1, point.progress - dt * 0.35);
      if (point.progress >= 1) point.owner = "ally";
      if (point.progress <= -1) point.owner = "rival";
      if (point.owner === "ally" && point.progress < 1) point.owner = point.progress > 0 ? "ally" : point.owner;
    }
    const ownedAlly = state.points.filter((point) => point.owner === "ally").length;
    const ownedRival = state.points.filter((point) => point.owner === "rival").length;
    state.allyScore += ownedAlly * dt;
    state.rivalScore += ownedRival * dt;
    if (state.allyScore >= state.domLimit) end("Allies win");
    if (state.rivalScore >= state.domLimit) end("Rivals win");
  }

  function update(dt) {
    if (state.mode !== "play") return;
    state.time -= dt;
    if (state.time <= 0) {
      if (state.match === "deathmatch") {
        const best = [...state.actors].sort((a, b) => b.kills - a.kills)[0];
        end(`${best.name} wins`);
      } else end(state.allyScore >= state.rivalScore ? "Allies win" : "Rivals win");
      return;
    }
    updatePlayer(dt);
    for (const who of state.actors) {
      if (who.protect > 0) who.protect -= dt;
      if (!who.alive) {
        who.respawn -= dt;
        if (who.respawn <= 0) respawn(who);
      } else if (who.bot) updateBot(who, dt);
    }
    if (state.match === "domination") updateDomination(dt);
  }

  function drawActor(who) {
    if (!who.alive || who === state.player) return;
    const color = who.team === "rival" ? [0.62, 0.22, 0.18] : who.team === "ally" ? [0.2, 0.38, 0.62] : [0.55, 0.42, 0.28];
    renderer.box(who.x, 0.85, who.z, 0.55, 1.3, 0.38, color, who.yaw);
    renderer.box(who.x, 1.62, who.z, 0.32, 0.32, 0.32, [0.72, 0.58, 0.46], who.yaw);
  }

  function draw() {
    const aspect = renderer.resize();
    const player = state.player;
    const eyePos = player ? [player.x, player.y + 1.62, player.z] : [0, 8, 18];
    const yaw = state.yaw;
    const pitch = state.pitch;
    const dir = dirFrom(yaw, pitch);
    const target = player ? [eyePos[0] + dir.x, eyePos[1] + dir.y, eyePos[2] + dir.z] : [0, 2, 0];
    const view = lookAt(eyePos, target);
    const proj = perspective(state.ads ? 0.9 : 1.15, aspect, 0.08, 140);
    renderer.begin(multiply(proj, view), eyePos);
    for (const box of yard.boxes) renderer.box(box.x, box.y, box.z, box.sx, box.sy, box.sz, box.color);
    if (state.match === "domination" && state.points) {
      for (const point of state.points) {
        const color = point.owner === "ally" ? [0.2, 0.45, 0.85] : point.owner === "rival" ? [0.8, 0.25, 0.18] : [0.75, 0.7, 0.4];
        renderer.box(point.x, 0.05, point.z, 4.2, 0.08, 4.2, color);
      }
    }
    for (const who of state.actors) drawActor(who);
    if (player && player.alive) {
      const gun = player.gun;
      const right = state.ads ? 0.02 : 0.22;
      renderer.box(
        player.x + dir.x * 0.45 + Math.cos(yaw) * right,
        player.y + 1.42 + dir.y * 0.45,
        player.z + dir.z * 0.45 - Math.sin(yaw) * right,
        0.08,
        0.1,
        gun.kind === "Sniper" ? 0.7 : 0.42,
        [0.28, 0.3, 0.32],
        yaw
      );
    }
  }

  function hud() {
    const player = state.player;
    return {
      mode: state.mode,
      match: state.match,
      time: Math.max(0, state.time),
      health: player ? Math.max(0, player.hp) : 100,
      mag: player ? player.mag : 0,
      reserve: player ? player.reserve : 0,
      gun: player ? player.gun : weaponById(state.weaponId),
      kills: player ? player.kills : 0,
      feed: state.feed,
      over: state.over,
      actors: state.actors.map((who) => ({ name: who.name, team: who.team, kills: who.kills, x: who.x, z: who.z, alive: who.alive })),
      points: state.points || [],
      allyScore: state.allyScore || 0,
      rivalScore: state.rivalScore || 0,
      x: player ? player.x : 0,
      z: player ? player.z : 0,
      yaw: state.yaw,
      alive: player ? player.alive : true,
      weapons: WEAPONS,
      weaponId: state.weaponId,
    };
  }

  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    update(dt);
    draw();
    if (state.mode !== "menu") hooks.onHud(hud());
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  window.addEventListener("keydown", (e) => {
    keys.add(e.code);
    if (e.code === "KeyR" && state.player && state.reloadT <= 0) state.reloadT = state.player.gun.reload;
    if (e.code === "Digit1") equip(0);
    if (e.code === "Digit2") equip(1);
    if (e.code === "Digit3") equip(2);
  });
  window.addEventListener("keyup", (e) => keys.delete(e.code));
  window.addEventListener("mousedown", (e) => {
    if (state.mode !== "play") return;
    if (e.button === 0) state.fireHeld = true;
    if (e.button === 2) state.ads = true;
    if (document.pointerLockElement !== canvas) canvas.requestPointerLock?.();
  });
  window.addEventListener("mouseup", (e) => {
    if (e.button === 0) state.fireHeld = false;
    if (e.button === 2) state.ads = false;
  });
  window.addEventListener("mousemove", (e) => {
    if (document.pointerLockElement !== canvas || state.mode !== "play") return;
    state.yaw -= e.movementX * 0.0022;
    state.pitch = clamp(state.pitch - e.movementY * 0.0022, -1.25, 1.25);
  });
  canvas.addEventListener("contextmenu", (e) => e.preventDefault());

  function equip(slot) {
    if (!state.player) return;
    const gun = WEAPONS[slot] || WEAPONS[0];
    state.player.gun = gun;
    state.player.mag = gun.mag;
    state.weaponId = gun.id;
  }

  return {
    start,
    setWeapon(id) {
      state.weaponId = id;
    },
    look(dx, dy) {
      state.yaw -= dx * 0.005;
      state.pitch = clamp(state.pitch - dy * 0.005, -1.25, 1.25);
    },
    setFire(on) {
      state.fireHeld = on;
    },
    setAds(on) {
      state.ads = on;
    },
    reload() {
      if (state.player && state.reloadT <= 0) state.reloadT = state.player.gun.reload;
    },
    hud,
    get mode() {
      return state.mode;
    },
  };
}

export { blocked };

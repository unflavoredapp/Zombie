// Playthrough bots: node scripts/playbot.js [bots=4] [seconds=420] [url=ws://localhost:3067/ws]
// Unlike scripts/bot.js, these search containers, pick up drops, heal, fight what comes close,
// and, with TEAM=1, stay with the lowest-id teammate. SOLO is the default for one bot.
// Each bot prints a line every 15 s and a summary at the end.
import { C2S, S2C, SNAP, ACT, PROTOCOL_VERSION, ENT, Writer, Reader, qangle16, dqangle16, qpitch, dqpitch, writeInput, usePos, dqpos } from '../shared/protocol.js';
import { BTN, CMD_DT, CMDS_PER_PACKET, INVENTORY_MAX, PHASE } from '../shared/constants.js';
import { ITEM, ITEM_DEFS, WEAPONS, NOTIFY } from '../shared/defs.js';
import { worldFor } from '../shared/worlds.js';
import { createPlayerState, simulatePlayer, copyPlayerState, hashPlayerState } from '../shared/playersim.js';
import { readHeader, readGlobal, readSelf, readEntities, readEvents } from '../client/net/decode.js';
import { makeBox, COL } from '../shared/collision.js';
import { STRUCT_DEFS } from '../shared/defs.js';

const N = +(process.argv[2] || 4);
const SECONDS = +(process.argv[3] || 420);
const URL = process.argv[4] || 'ws://localhost:3067/ws';
const NAMES = (process.env.BOT_NAMES || '').split(',').filter(Boolean);
const TEAM = process.env.TEAM === '1' || N > 1;
const PHASE_NAME = { [PHASE.WAITING]: 'wait', [PHASE.DAY]: 'day', [PHASE.NIGHT]: 'night', [PHASE.GAMEOVER]: 'over', [PHASE.VICTORY]: 'won' };

function angDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

function runBot(idx) {
  return new Promise((resolve) => {
    const ws = new WebSocket(URL);
    ws.binaryType = 'arraybuffer';
    const name = NAMES[idx] || `Play${idx + 1}`;
    const st = {
      id: 0,
      world: null,
      net: { tick: 0, ack: 0 },
      ents: new Map(),
      global: null,
      self: { hp: 100, weapons: [0, 0, 0, 0, 0], mags: [0, 0], ammo: [] },
      inv: [],
      searched: 0,
      picked: 0,
      kills: 0,
      shots: 0,
      downs: 0,
      died: false,
      stuck: 0,
      lastX: 0,
      lastZ: 0,
      holdId: 0,
      holdUntil: 0,
      log: [],
    };
    const pred = createPlayerState();
    const pending = [];
    let seq = 0;
    let yaw = Math.random() * 6.28;
    let lastTick = 0;
    let synced = false;
    let interval;
    const store = {
      ents: st.ents,
      onCreate(e) {
        if (e.kind === ENT.STRUCTURE && st.world) {
          const def = STRUCT_DEFS[e.stype];
          const x = dqpos(e.q[0]);
          const y = dqpos(e.q[1]);
          const z = dqpos(e.q[2]);
          let flags = COL.STRUCT;
          if (!def.block) flags |= COL.NOBLOCK;
          if (def.humanPass) flags |= COL.HUMANPASS;
          e.col = makeBox(x, z, y - 0.3, y + def.sy, def.sx, def.sz, (e.rot8 / 256) * Math.PI * 2, flags, e.id);
          st.world.structGrid.add(e.col);
        }
      },
      onRemove(e) {
        if (e.col) st.world.structGrid.remove(e.col);
      },
      onUpdate() {},
    };
    const handler = {
      sound() {},
      shot() {},
      impact() {},
      hitmark(f) {
        if (f & 2) st.kills++;
      },
      damage() {},
      killfeed() {},
      notify(msg, arg) {
        st.log.push(`${msg}:${arg ?? 0}`);
        if (msg === NOTIFY.SHOT_HORDE) st.heardHorde = (st.heardHorde || 0) + 1;
        if (msg === NOTIFY.RUN_PLAN) st.sawPlan = true;
        if (msg === NOTIFY.DAY_SURPRISE) st.sawSurprise = (st.sawSurprise || 0) + 1;
      },
      explosion() {},
      pickup() {
        st.picked++;
      },
      zombieDie() {},
      structBreak() {},
    };

    const sendAct = (act, id) => {
      if (ws.readyState !== 1) return;
      const w = new Writer(8);
      w.u8(C2S.ACTION);
      w.u8(act);
      if (id != null) w.u16(id);
      ws.send(w.bytes());
    };
    const sendUse = (index) => {
      if (ws.readyState !== 1) return;
      const w = new Writer(8);
      w.u8(C2S.ACTION);
      w.u8(ACT.USE_ITEM);
      w.u8(index);
      ws.send(w.bytes());
    };

    ws.onopen = () => {
      const w = new Writer(64);
      w.u8(C2S.JOIN);
      w.u8(PROTOCOL_VERSION);
      w.str(name);
      ws.send(w.bytes());
    };
    ws.onmessage = (m) => {
      const r = new Reader(m.data);
      const type = r.u8();
      if (type === S2C.WELCOME) {
        st.id = r.u16();
        const seed = r.u32();
        r.u32();
        r.u8();
        r.u8();
        if (r.left) r.u8();
        st.world = worldFor(seed, r.left ? r.u8() : 1);
        usePos(st.world);
        interval = setInterval(tick, CMD_DT * 1000 * CMDS_PER_PACKET);
        console.log(`${name} joined id=${st.id}`);
      } else if (type === S2C.WORLD_RESET) {
        const seed = r.u32();
        st.world = worldFor(seed, r.left ? r.u8() : 1);
        usePos(st.world);
      } else if (type === S2C.INVENTORY) {
        st.inv = [];
        for (let i = 0, n = r.u16(); i < n; i++) {
          const item = r.u8();
          const count = r.u16();
          if (item) st.inv.push({ i, item, count, name: ITEM_DEFS[item]?.name || String(item) });
        }
      } else if (type === S2C.SNAPSHOT) {
        if (st.world) usePos(st.world);
        const flags = readHeader(r, st.net);
        lastTick = st.net.tick;
        const ack = st.net.ack;
        if (flags & SNAP.GLOBAL) st.global = readGlobal(r, st.global);
        const sync = readSelf(r, st.self, flags);
        try {
          readEntities(r, store, st.net.tick, flags);
        } catch (err) {
          console.log(`${name} entity decode error`, err.message);
          return;
        }
        try {
          readEvents(r, handler, flags, st.ents);
        } catch (err) {
          console.log(`${name} event decode error`, err.message);
        }
        while (pending.length && ((ack - pending[0].seq) & 0xffff) < 0x8000) pending.shift();
        if (sync) {
          synced = true;
          copyPlayerState(pred, st.self);
          for (const p of pending) simulatePlayer(pred, p.cmd, st.world, null);
        }
        if (st.self.downed) st.downs++;
        if (st.self.alive === 0) st.died = true;
      } else if (type === S2C.REJECT) {
        console.log(`${name} rejected`);
      }
    };

    function nearest(kind, predFn) {
      let best = null;
      let bd = 1e9;
      for (const e of st.ents.values()) {
        if (e.kind !== kind || (predFn && !predFn(e))) continue;
        const x = dqpos(e.q[0]);
        const z = dqpos(e.q[2]);
        const d = Math.hypot(x - pred.x, z - pred.z);
        if (d < bd) {
          bd = d;
          best = { e, x, y: dqpos(e.q[1]), z, d };
        }
      }
      return best;
    }

    function goal() {
      const zombie = nearest(ENT.ZOMBIE, (e) => e.q[4] !== 7);
      if (zombie && zombie.d < 16) return { kind: 'fight', ...zombie };
      const drop = nearest(ENT.ITEM, () => true);
      if (drop && drop.d < 18) return { kind: 'drop', ...drop };
      if (TEAM) {
        let mate = null;
        let bd = 1e9;
        for (const e of st.ents.values()) {
          if (e.kind !== ENT.PLAYER || e.id === st.id) continue;
          const x = dqpos(e.q[0]);
          const z = dqpos(e.q[2]);
          const d = Math.hypot(x - pred.x, z - pred.z);
          // follow the lowest id still in the snapshot, so the team bunches instead of splitting
          if (e.id < (mate?.e.id ?? 1e9) || (mate && e.id === mate.e.id)) {
            mate = { e, x, y: dqpos(e.q[1]), z, d };
          }
          if (d < bd) bd = d;
        }
        const cache = nearest(ENT.CACHE, (e) => e.q[3] === 0);
        if (cache && cache.d < 22) return { kind: 'cache', ...cache };
        if (mate && mate.d > 14) return { kind: 'mate', ...mate };
        if (cache) return { kind: 'cache', ...cache };
        if (mate) return { kind: 'mate', ...mate };
      } else {
        const cache = nearest(ENT.CACHE, (e) => e.q[3] === 0);
        if (cache) return { kind: 'cache', ...cache };
      }
      // nothing nearby: keep a heading and walk, so the search leaves the spawn clearing
      if (!st.roamUntil || Date.now() > st.roamUntil) {
        st.roamYaw = (st.roamYaw ?? yaw) + (Math.random() - 0.5) * 1.4;
        st.roamUntil = Date.now() + 8000;
      }
      return { kind: 'roam', x: pred.x - Math.sin(st.roamYaw) * 12, y: pred.y, z: pred.z - Math.cos(st.roamYaw) * 12, d: 12 };
    }

    function tick() {
      if (!st.world || ws.readyState !== 1 || !synced) return;
      const now = Date.now();
      const aim = goal();
      const moved = Math.hypot(pred.x - st.lastX, pred.z - st.lastZ);
      if (moved < 0.08) st.stuck++;
      else st.stuck = 0;
      if (st.stuck === 18) {
        st.roamUntil = 0;
        st.holdId = 0;
      }
      st.lastX = pred.x;
      st.lastZ = pred.z;

      if (aim?.kind === 'cache' && aim.d < 2.7 && st.holdId !== aim.e.id) {
        st.holdId = aim.e.id;
        st.holdUntil = now + 1600;
        sendAct(ACT.HOLD_BEGIN, aim.e.id);
      } else if (st.holdId && now > st.holdUntil) {
        sendAct(ACT.HOLD_END, st.holdId);
        st.searched++;
        st.holdId = 0;
      }
      if (aim?.kind === 'drop' && aim.d < 2.6) sendAct(ACT.INTERACT, aim.e.id);

      if ((st.self.hp ?? 100) < 45 && !st.self.downed) {
        const heal = st.inv.find((s) => s.item === ITEM.MEDKIT) || st.inv.find((s) => s.item === ITEM.BANDAGE);
        if (heal) sendUse(heal.i);
      }

      const reserveOf = (slot) => {
        const id = pred.weapons?.[slot];
        const ammo = id && WEAPONS[id] ? WEAPONS[id].ammo : -1;
        return ammo >= 0 ? (pred.ammo?.[ammo] ?? st.self.ammo?.[ammo] ?? 0) : 0;
      };
      const gunSlot = (pred.mags?.[1] ?? 0) > 0 || reserveOf(1) > 0 ? 1 : (pred.mags?.[0] ?? 0) > 0 || reserveOf(0) > 0 ? 0 : 2;
      const w = new Writer(64);
      w.u8(C2S.INPUT);
      w.u16(lastTick - 2);
      w.u8(128);
      const cmds = [];
      for (let k = 0; k < CMDS_PER_PACKET; k++) {
        let buttons = 0;
        let pitch = -0.04;
        let slot = 255;
        if (pred.slot !== gunSlot) slot = gunSlot;
        if (aim) {
          const want = Math.atan2(-(aim.x - pred.x), -(aim.z - pred.z));
          yaw += Math.max(-0.35, Math.min(0.35, angDiff(want, yaw)));
          const reach = aim.kind === 'fight' ? 14 : aim.kind === 'mate' ? 8 : 2.2;
          if (aim.d > reach && !st.holdId) buttons |= BTN.FWD | BTN.SPRINT;
          if (aim.kind === 'fight') {
            pitch = Math.atan2(aim.y + 1.1 - (pred.y + 1.62), Math.max(0.4, aim.d));
            if (aim.d < (gunSlot === 2 ? 2.4 : 22)) buttons |= BTN.ATTACK;
            if (gunSlot < 2 && (pred.mags?.[gunSlot] ?? 1) <= 0) buttons |= BTN.RELOAD;
          }
        } else {
          yaw += 0.04;
          buttons |= BTN.FWD;
        }
        if (st.stuck > 12) {
          buttons |= BTN.LEFT | BTN.FWD;
          if (st.stuck > 28) buttons |= BTN.JUMP;
          yaw += 0.35;
        }
        seq = (seq + 1) & 0xffff;
        const qy = qangle16(yaw);
        const qp = qpitch(pitch);
        const cmd = { seq, buttons, yaw: dqangle16(qy), pitch: dqpitch(qp), slot };
        simulatePlayer(pred, cmd, st.world, null);
        const snap = createPlayerState();
        copyPlayerState(snap, pred);
        pending.push({ seq, cmd, state: snap });
        if (pending.length > 120) pending.shift();
        cmds.push({ seq, buttons, qyaw: qy, qpitch: qp, slot });
      }
      if (gunSlot < 2) {
        const mag = pred.mags?.[gunSlot] ?? 0;
        if (st.lastMagSlot === gunSlot && st.lastMag != null && mag < st.lastMag) st.shots += st.lastMag - mag;
        st.lastMag = mag;
        st.lastMagSlot = gunSlot;
      }
      writeInput(w, cmds, hashPlayerState(pred), false, 0);
      ws.send(w.bytes());
    }

    const report = (final) => {
      const g = st.global || {};
      const bag = st.inv.map((s) => `${s.name}x${s.count}`).join(', ') || 'empty';
      const line = `${name}: ${PHASE_NAME[g.phase] || '?'} ${g.day || 0} t=${Math.round(g.timeLeft || 0)} hp=${st.self.hp ?? '?'} pos=${pred.x.toFixed(0)},${pred.z.toFixed(0)} searched=${st.searched} picked=${st.picked} kills=${st.kills} downed=${st.self.downed ? 1 : 0} dead=${st.died ? 1 : 0} supplies=${(g.supplies || []).join('')} bag=${bag}`;
      console.log(line);
      if (final) resolve({ name, ...st, bag, phase: g.phase, day: g.day, supplies: g.supplies });
    };
    const pulse = setInterval(() => report(false), 15000);
    setTimeout(() => {
      clearInterval(interval);
      clearInterval(pulse);
      report(true);
      ws.close();
    }, SECONDS * 1000);
  });
}

const results = await Promise.all(Array.from({ length: N }, (_, i) => runBot(i)));
const searched = results.reduce((a, r) => a + r.searched, 0);
const kills = results.reduce((a, r) => a + r.kills, 0);
const shots = results.reduce((a, r) => a + (r.shots || 0), 0);
const dead = results.filter((r) => r.died).length;
console.log(`summary ${TEAM ? 'team' : 'solo'}: bots=${results.length} searched=${searched} kills=${kills} shots=${shots} dead=${dead}`);
const notes = [];
const heardHorde = results.some((r) => r.heardHorde);
const sawPlan = results.some((r) => r.sawPlan);
const sawSurprise = results.some((r) => r.sawSurprise);
if (shots === 0) notes.push('Nobody fired. The bots never got a loaded gun onto a target, so the fight and the shot-horde cannot be judged from this run.');
else if (shots > Math.max(8, kills * 8)) notes.push('Shots ran ahead of kills. A clearer hit marker and a reload prompt would help, especially on a phone.');
if (searched < results.length * 4) notes.push('The crew searched little. The objective should point at the nearest unsearched container, not only the supplies.');
if (dead) notes.push('Someone died. Keep the horde warning and a revive marker on screen long enough for the team to answer.');
if (!dead && kills > 0) notes.push('The crew survived the opening. Keep the plan on the objective until the first supply is found.');
if (shots > 0 && !heardHorde) notes.push('Shots were fired, but no horde warning showed up in the bot log. The pull needs to be obvious when a gun goes off.');
if (!sawPlan) notes.push('The opening plan never showed up in the bot log. Put the plan on the objective, not only in a toast.');
if (SECONDS >= 150 && !sawSurprise) notes.push('The day went by without the unexpected pack. The surprise should still land if the first spawn finds nowhere to stand.');
const bags = results.map((r) => r.bag || '');
if (bags.some((b) => b && b !== 'empty' && b.split(',').length >= 6)) notes.push('A bag filled up. Show free slots on the phone HUD, and let a full bag drop the least useful stack with one tap.');
if (!notes.length) notes.push('This run did not turn up a HUD or inventory problem the bots could see.');
for (const n of notes) console.log('suggest: ' + n);
process.exit(0);

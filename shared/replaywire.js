// What a match's replays are on the wire (S2C.REPLAY): the kill that ended it and the MVP's best play, each a few seconds of where the
// people near it were, what they had in hand and what was fired. Written by server/replay.js, read by client/game/matchreplay.js.
import { Writer, qpos, dqpos, qangle16, dqangle16, qpitch, dqpitch } from './protocol.js';

export const CLIP = { FINAL: 0, MVP: 1 };
export const REV = { SHOT: 1, WOUND: 2, KILL: 3, BLAST: 4 };
export const HOW = { CROUCH: 1, PRONE: 2, DEAD: 4, RELOAD: 8, AIM: 16, GONE: 32, SLIDE: 64, AIR: 128 }; // (how somebody was)
export const STEP = 2; // ticks between two samples of anybody but the star, whose every tick is there
export const THINGS = 24; // the most that lay about or flew in one
export const CARD_S = 3.4; // s the MVP's card stands before the play

// clips: [{ kind, star, team, ticks, kills, heads, best: { pts, kills, deaths, revives, takes }, actors: [{ id, team, at: [[x, y, z, yaw, pitch, item, how], ...] }], evs }]
// (at of the star is by the tick, of the rest by STEP; ev: { k, t, ... })
export function writeReplay(op, clips) {
  let size = 8;
  for (const c of clips) size += 41 + c.things.reduce((n, q) => n + 9 + q.at.length * 6, 0) + c.evs.length * 24 + c.actors.reduce((n, a) => n + 8 + a.at.length * 12, 0);
  const w = new Writer(size);
  w.u8(op);
  w.u8(clips.length);
  for (const c of clips) {
    w.u8(c.kind);
    w.u16(c.star);
    w.u16(c.ticks);
    w.u8(c.kills);
    w.u8(c.heads);
    w.u16(Math.min(65535, c.best.pts));
    w.u8(Math.min(255, c.best.kills));
    w.u8(Math.min(255, c.best.deaths));
    w.u8(Math.min(255, c.best.revives));
    w.u8(Math.min(255, c.best.takes));
    w.u8(c.actors.length);
    for (const a of c.actors) {
      w.u16(a.id);
      w.u8(a.team);
      w.u16(a.at.length);
      for (const [x, y, z, yaw, pitch, item, how] of a.at) {
        w.i16(qpos(x));
        w.i16(qpos(y));
        w.i16(qpos(z));
        w.u16(qangle16(yaw));
        w.i16(qpitch(pitch));
        w.u8(item);
        w.u8(how);
      }
    }
    // things: { type, face, from, to (ticks), at: [[x, y, z], ...] by STEP, or one place for all of it }
    w.u8(c.things.length);
    for (const q of c.things) {
      w.u8(q.type);
      w.u16(qangle16(q.face));
      w.u16(q.from);
      w.u16(q.to);
      w.u16(q.at.length);
      for (const p of q.at) for (const v of p) w.i16(qpos(v));
    }
    w.u16(c.evs.length);
    for (const e of c.evs) {
      w.u8(e.k);
      w.u16(e.t);
      if (e.k === REV.KILL) {
        w.u16(e.by);
        w.u16(e.id);
        w.u8(e.weapon);
        w.u8(e.head ? 1 : 0);
        continue;
      }
      w.i16(qpos(e.x));
      w.i16(qpos(e.y));
      w.i16(qpos(e.z));
      if (e.k === REV.BLAST) {
        w.u8(Math.min(255, Math.round(e.r * 10)));
        w.u8(e.kind);
      } else if (e.k === REV.SHOT) {
        w.u16(e.by);
        w.u8(e.weapon);
        w.u16(qangle16(e.yaw));
        w.i16(qpitch(e.pitch));
        w.u16(e.seed);
        w.u8(Math.min(255, Math.round(e.spread * 500)));
        w.u8(Math.min(255, Math.round(e.recoilPitch * 500)));
      } else {
        w.u16(e.id);
        w.i8(Math.round(e.dx * 127));
        w.i8(Math.round(e.dy * 127));
        w.i8(Math.round(e.dz * 127));
        w.u8(e.weapon);
        w.u8(e.flags);
      }
    }
  }
  return w.bytes();
}

export function readReplay(r) {
  const clips = [];
  for (let n = r.u8(); n > 0; n--) {
    const c = { kind: r.u8(), star: r.u16(), ticks: r.u16(), kills: r.u8(), heads: r.u8(), best: { pts: r.u16(), kills: r.u8(), deaths: r.u8(), revives: r.u8(), takes: r.u8() }, actors: [], evs: [] };
    for (let k = r.u8(); k > 0; k--) {
      const a = { id: r.u16(), team: r.u8(), at: [] };
      for (let j = r.u16(); j > 0; j--) a.at.push([dqpos(r.i16()), dqpos(r.i16()), dqpos(r.i16()), dqangle16(r.u16()), dqpitch(r.i16()), r.u8(), r.u8()]);
      c.actors.push(a);
    }
    c.things = Array.from({ length: r.u8() }, () => {
      const q = { type: r.u8(), face: dqangle16(r.u16()), from: r.u16(), to: r.u16() };
      q.at = Array.from({ length: r.u16() }, () => [dqpos(r.i16()), dqpos(r.i16()), dqpos(r.i16())]);
      return q;
    });
    for (let k = r.u16(); k > 0; k--) {
      const e = { k: r.u8(), t: r.u16() };
      if (e.k === REV.KILL) Object.assign(e, { by: r.u16(), id: r.u16(), weapon: r.u8(), head: r.u8() === 1 });
      else {
        Object.assign(e, { x: dqpos(r.i16()), y: dqpos(r.i16()), z: dqpos(r.i16()) });
        if (e.k === REV.BLAST) Object.assign(e, { r: r.u8() / 10, kind: r.u8() });
        else if (e.k === REV.SHOT) Object.assign(e, { by: r.u16(), weapon: r.u8(), yaw: dqangle16(r.u16()), pitch: dqpitch(r.i16()), seed: r.u16(), spread: r.u8() / 500, recoilPitch: r.u8() / 500 });
        else Object.assign(e, { id: r.u16(), dx: r.i8() / 127, dy: r.i8() / 127, dz: r.i8() / 127, weapon: r.u8(), flags: r.u8() });
      }
      c.evs.push(e);
    }
    clips.push(c);
  }
  return clips;
}

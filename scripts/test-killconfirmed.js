// Kill Confirmed (server/killconfirmed.js, shared/dogtags.js) and the map it is on (shared/frostpeak.js): usage: node scripts/test-killconfirmed.js
import { Game } from '../server/game.js';
import { WORLD } from '../shared/acts.js';
import { MODE, MODES, mapOf } from '../shared/deathmatch.js';
import { TAGS } from '../shared/dogtags.js';
import { ITEM } from '../shared/defs.js';
import { C2S, S2C, PROTOCOL_VERSION, Writer } from '../shared/protocol.js';

let bad = 0;
const check = (what, ok, more = '') => {
  if (!ok) bad++;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${what}${more !== '' ? ` (${more})` : ''}`);
};
const make = (seed) => new Game({ seed, startAct: WORLD.TAGS, mode: MODE.TAGS, bots: 0, maxPlayers: 16, log: () => {} });
const join = (g, name, sent = null) => {
  const s = g.onOpen({ send(b) { sent?.push(b); }, close() {}, end() {} }), w = new Writer(96);
  w.u8(C2S.JOIN), w.u8(PROTOCOL_VERSION), w.str(name);
  g.onMessage(s, w.bytes().slice());
  return [...g.players.values()].find((p) => p.name === name);
};

{
  const g = make(77), sent = [], M = g.match, ann = join(g, 'Ann', sent), bea = join(g, 'Bea');
  M.want = () => [0, 0];
  g.update();
  for (const p of [...g.players.values()]) if (p.bot) g.bots.drop?.(p);
  const run = (s) => {
    for (let k = 0; k < s * 20; k++) {
      for (const p of g.players.values()) if (p.bot && p.alive) Object.assign(p.state, { x: -300 - p.id * 3, z: 300, y: g.world.heightAt(-300 - p.id * 3, 300) });
      g.update();
    }
  };
  check('it is on its map, and the mode is told', g.world.arena.name === 'Frostpeak Station' && M.mode === MODE.TAGS && MODES[M.mode].goal.includes(`${TAGS.GOAL}`));
  check('team deathmatch is on it by turns', mapOf(1, MODE.TDM) === 3 && mapOf(2, MODE.TDM) === 0);
  run(4);
  const put = (p, x, z) => (Object.assign(p.state, { x, z, y: g.world.arena.level, vx: 0, vz: 0 }), (p.selfSync = true));
  const drop = (q, by) => ((q.tdm.guard = 0), (by.tdm.guard = 0), (q.alive = false), M.died(q, by, false, ITEM.AK47));
  // fists: what one comes in with, and what they do to somebody in front of them
  check('one comes in with fists up', ann.state.weapons[ann.state.slot] === ITEM.FISTS);
  put(ann, 28, 0), put(bea, 28, -1.3);
  ann.state.yaw = 0, ann.tdm.guard = bea.tdm.guard = 0;
  const armor = bea.armor, hp = bea.hp;
  g.fillHistory(ann), g.fillHistory(bea);
  let blows = 0;
  while (bea.alive && blows < 20) blows++, g.combat.melee(ann, { type: 'melee', weapon: ITEM.FISTS, heavy: false }), (bea.lastDamageT = g.time);
  check('a few blows with them put somebody down', !bea.alive && blows >= 3 && blows <= 6, `${blows} blows, from ${hp} and ${armor}`);
  run(4);
  M.lie.length = 0;
  put(ann, 28, 0), put(bea, 20, 5);
  drop(bea, ann);
  check('a kill leaves tags, and no point', M.lie.length === 1 && M.score[ann.team] === 0 && M.lie[0].team === bea.team);
  put(ann, 20.4, 5.2);
  run(0.1);
  check('picked up by the side that shot them: a point', !M.lie.length && M.score[ann.team] === 1 && ann.tdm.takes === 1, M.score.join('-'));
  check('...and everybody is told', sent.some((b) => new Uint8Array(b)[0] === S2C.TAGS));
  run(4);
  put(ann, 28, 0), put(bea, 20, 5);
  drop(ann, bea);
  const cy = join(g, 'Cy');
  cy.team = ann.team;
  run(0.1);
  put(cy, 28, 0);
  run(0.1);
  check('picked up by their own side: denied, and nobody scores', !M.lie.length && M.score[bea.team] === 0 && cy.tdm.takes === 1);
  run(4);
  put(bea, 20, 5);
  drop(bea, ann);
  put(ann, 40, 24), put(cy, 40, 20);
  run(TAGS.STAY + 1);
  check('left lying they are gone in a while', !M.lie.length);
  put(bea, 20, 5);
  drop(bea, ann);
  M.score[ann.team] = TAGS.GOAL - 1;
  put(ann, 20, 5);
  run(0.1);
  check('the last one wins the match', M.over > 0 && M.won === ann.team && !M.lie.length);
}

// ---- played by bots alone
const T = { got: 0, no: 0, kills: 0, ms: 0, ends: [], seen: new Map(), stuck: 0 };
for (const seed of [5, 9, 21]) {
  const g = make(seed), M = g.match, was = M.take.bind(M);
  join(g, 'Bob');
  M.take = (p, t) => (t.team !== p.team ? T.got++ : T.no++, was(p, t));
  const t0 = performance.now();
  let n = 0;
  for (; n < 20 * 500 && !M.over; n++) {
    g.update();
    if (n % 40 === 0) for (const p of g.players.values()) if (p.bot && p.alive) {
      const k = `${Math.round(p.state.x / 4)},${Math.round(p.state.z / 4)}`;
      T.seen.set(k, (T.seen.get(k) || 0) + 1);
    }
  }
  T.kills += [...g.players.values()].reduce((k, p) => k + p.kills, 0);
  T.ms += (performance.now() - t0) / n;
  T.ends.push(`${M.score.join('-')} in ${Math.round(n / 20)} s`);
}
console.log(T.ends.join(', '), `· ${T.kills} kills, ${T.got} confirmed, ${T.no} denied, ${(T.ms / 3).toFixed(2)} ms a tick`);
check('bots pick up most of what falls', (T.got + T.no) / T.kills > 0.6, ((T.got + T.no) / T.kills).toFixed(2));
check('...the others\' and their own', T.got > T.no * 0.7 && T.no > 5);
check('a match is over in its time, one way or the other', T.ends.length === 3);
const at = (x0, z0, x1, z1) => [...T.seen].reduce((k, [q, n]) => { const [x, z] = q.split(',').map((v) => v * 4); return k + (x >= x0 && x <= x1 && z >= z0 && z <= z1 ? n : 0); }, 0);
const all = at(-99, -99, 99, 99), where = { terrace: at(-28, -34, 28, -10), hangar: at(-16, -9, 16, 9), glacier: at(-24, 14, 24, 34) };
console.log(Object.entries(where).map(([k, n]) => `${k} ${Math.round((n / all) * 100)}%`).join(', '));
check('they fight over all three ways across', Object.values(where).every((n) => n / all > 0.06));
if (process.argv.includes('--map')) for (let z = -8; z <= 8; z++) console.log(Array.from({ length: 25 }, (_, i) => String(Math.min(999, T.seen.get(`${i - 12},${z}`) || 0)).padStart(4)).join(''));
console.log(bad ? `\n${bad} FAILED` : '\nall passed');
process.exit(bad ? 1 : 0);

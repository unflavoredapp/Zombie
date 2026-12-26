// A gunshot calls a horde, a silencer does not, and day 1 states the plan and then sends two packs nobody asked for.
import { Game } from '../server/game.js';
import { PHASE } from '../shared/constants.js';
import { NOTIFY } from '../shared/defs.js';
import { C2S, S2C, PROTOCOL_VERSION, Writer, Reader } from '../shared/protocol.js';

let failed = 0;
const check = (name, ok, detail = '') => {
  if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok || !detail ? '' : '  ' + detail}`);
};

function join(game, name) {
  const c = { id: 0, notes: [] };
  c.conn = {
    send(bytes) {
      const buf = bytes.slice ? bytes.slice() : bytes;
      const r = new Reader(buf.buffer ? buf.buffer : buf);
      const t = r.u8();
      if (t === S2C.WELCOME) c.id = r.u16();
      c.notes.push(t);
    },
  };
  c.session = game.onOpen(c.conn);
  const w = new Writer(64);
  w.u8(C2S.JOIN);
  w.u8(PROTOCOL_VERSION);
  w.str(name);
  w.str('');
  game.onMessage(c.session, w.bytes());
  c.p = game.players.get(c.id);
  return c;
}

const g = new Game({ seed: 7, log: () => {} });
const { p } = join(g, 'Ann');
check('day 1 is under way', g.phase === PHASE.DAY && g.day === 1, `${g.phase} ${g.day}`);
g.updatePhase(0.05);
check('the run opens with the plan', g.runPlan === true);

g.timeLeft = g.dayLen - 45;
const before = g.zombies.length;
const called = g.zm.answerShot(p, p.state.x, p.state.z, false, 45);
check('an unsilenced shot calls a pack', called >= 3, String(called));
const hunting = g.zombies.filter((z) => !z.dead && z.target === p.id && z.horde).length;
check('the called dead are hunting the shooter', hunting >= called, `${hunting} hunting, ${called} called, ${before} -> ${g.zombies.length}`);
const again = g.zm.answerShot(p, p.state.x, p.state.z, false, 45);
check('a second shot straight after does not call another pack', again === 0, String(again));
g.zm.shotPackT = 0;
const quietBefore = g.zombies.length;
const quiet = g.zm.answerShot(p, p.state.x, p.state.z, true, 14);
check('a silenced shot calls nobody new', quiet === 0 && g.zombies.length === quietBefore, `${quiet} ${g.zombies.length}`);

const told = [];
const tell = g.notify.bind(g);
g.notify = (msg, arg, to) => {
  told.push([msg, to || 0]);
  return tell(msg, arg, to);
};
const late = join(g, 'Bea');
check('a late joiner is told the plan', told.some(([msg, to]) => msg === NOTIFY.RUN_PLAN && to === late.id), JSON.stringify(told));

g.timeLeft = g.dayLen - 70;
g.updatePhase(0.05);
check('the first surprise pack comes', g.daySurprise === 1, String(g.daySurprise));
g.timeLeft = g.dayLen - 150;
g.updatePhase(0.05);
check('the second surprise pack comes', g.daySurprise === 2, String(g.daySurprise));
check('the notices are the new ones', NOTIFY.RUN_PLAN === 79 && NOTIFY.SHOT_HORDE === 80 && NOTIFY.DAY_SURPRISE === 81);

if (failed) {
  console.log(`${failed} failed`);
  process.exit(1);
}
console.log('ok');

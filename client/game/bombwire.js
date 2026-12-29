// What the server says of the bombs (S2C.BOMB: server/bombmatch.js shout), read
import { dqpos } from '../../shared/protocol.js';
import { NONE } from '../../shared/bomb.js';

const turn = (v) => (v / 255) * Math.PI * 2;
export const readBomb = (r) => {
  const b = { phase: r.u8(), round: r.u8(), atk: r.u8(), is: r.u8(), site: r.u8(), by: r.u16(), x: dqpos(r.i16()), y: dqpos(r.i16()), z: dqpos(r.i16()), yaw: turn(r.u8()), left: r.u16() / 20, hand: r.u16(), what: r.u8(), done: r.u8() / 255, won: r.u8(), how: r.u8(), behind: r.u8() };
  b.seen = Array.from({ length: r.u8() }, () => ({ x: dqpos(r.i16()), z: dqpos(r.i16()) })); // (the one look a side two rounds behind gets at the others)
  b.looked = !!r.u8();
  // Demolition's two targets, each with the charge on it (none: it is Search and Destroy)
  b.two = Array.from({ length: r.u8() }, (_, site) => ({ site, is: r.u8(), x: dqpos(r.i16()), y: dqpos(r.i16()), z: dqpos(r.i16()), yaw: turn(r.u8()), left: r.u16() / 20 }));
  if (b.won === NONE) b.won = -1;
  return b;
};

// What an admin's wallhack and aimbot do on their own screen, once the server has said they are on (self.wallhack, self.aimbot: only an
// account of its admins is ever told that, server/game/commands.js POWERS). Nobody else's game does anything with either.
import { ENT, PFLAG } from '../../shared/protocol.js';
import { WEAPONS, isFirearm } from '../../shared/defs.js';
import { BTN } from '../../shared/constants.js';
import { eyeHeight, currentWeapon, shotClimb, shotSide } from '../../shared/playersim.js';
import { playerHitbox } from '../../shared/hitbox.js';
import { PSTAT } from '../../shared/protocol.js';
import { el } from '../ui/dom.js';

const CONE = 0.42; // rad off the sights within which it finds somebody
const PULL = 26; // how fast it brings the sights over (1/s)
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export class AdminPowers {
  constructor(game) {
    this.g = game;
    this.on = null; // who the aim is on
    this.boxes = [];
    this.layer = null;
  }

  * foes() {
    const g = this.g;
    if (!g.match) return;
    for (const e of g.entities.ents.values()) if (e.kind === ENT.PLAYER && e.id !== g.myId && g.isEnemy(e.id) && !(e.q[5] & PFLAG.DEAD)) yield e;
  }

  // before the frame's commands are made: aimed or firing, the sights go to the head nearest to them that can be seen
  aim(dt, buttons) {
    const g = this.g, s = g.prediction?.state, inp = g.input;
    const w = s && currentWeapon(s);
    if (!g.self.aimbot || !g.self.alive || !isFirearm(w) || !(buttons & (BTN.ALT | BTN.ATTACK))) return void (this.on = null);
    const ex = s.x, ey = s.y + eyeHeight(s), ez = s.z;
    const climb = shotClimb ? shotClimb(s, WEAPONS[w], !!(buttons & BTN.ALT)) || 0 : 0;
    const side = shotSide(s, WEAPONS[w], !!(buttons & BTN.ALT)) || 0;
    let best = null, bd = CONE;
    for (const e of this.foes()) {
      const lying = e.q[9] & PSTAT.PRONE ? 2 : e.q[5] & PFLAG.CROUCH ? 1 : 0;
      const b = playerHitbox(false, lying, e.ryaw ?? 0);
      const dx = e.rx + b.hx - ex, dy = e.ry + b.headY - ey, dz = e.rz + b.hz - ez;
      const yaw = Math.atan2(-dx, -dz) - side, pitch = Math.atan2(dy, Math.hypot(dx, dz)) - climb;
      const off = Math.hypot(wrap(yaw - inp.yaw), pitch - inp.pitch) - (e.id === this.on ? 0.08 : 0); // (it stays with who it has)
      if (off < bd && g.inSight(e)) [bd, best] = [off, { id: e.id, yaw, pitch }];
    }
    this.on = best?.id ?? null;
    if (!best) return;
    const k = 1 - Math.exp(-dt * PULL);
    inp.yaw += wrap(best.yaw - inp.yaw) * k;
    inp.pitch += (best.pitch - inp.pitch) * k;
  }

  // a frame round everybody on the other side, walls or no walls: solid when they are in sight, broken when they are not
  draw() {
    const g = this.g;
    const on = !!g.self.wallhack && !!g.self.alive && !g.killcam.on && !!g.match && !g.match.over;
    if (!on && !this.layer) return;
    this.layer ||= el('div', 'esp', g.ui.hud.root);
    this.layer.hidden = !on;
    let n = 0;
    const a = { x: 0, y: 0 }, b = { x: 0, y: 0 };
    const now = performance.now();
    if (on) for (const e of this.foes()) {
      if (!g.project(e.rx, e.ry - 0.05, e.rz, a) || !g.project(e.rx, e.ry + 1.85, e.rz, b)) continue;
      const h = Math.max(7, a.y - b.y), w = h * 0.44;
      const box = (this.boxes[n] ||= el('i', '', this.layer));
      n++;
      box.hidden = false;
      // (a look through the world for each is dear: asked of each a few times a second, not all of them every frame)
      if (!(e.espT > now)) {
        e.espT = now + 220 + (e.id % 8) * 20;
        e.espSeen = g.inSight(e);
      }
      box.className = e.espSeen ? 'seen' : '';
      box.style.cssText = `transform:translate(${((a.x + b.x) / 2 - w / 2).toFixed(1)}px,${b.y.toFixed(1)}px);width:${w.toFixed(1)}px;height:${h.toFixed(1)}px;--hp:${Math.round((e.q[7] / 255) * 100)}%`;
      box.dataset.d = `${Math.round(Math.hypot(e.rx - g.renderPos.x, e.ry - g.renderPos.y, e.rz - g.renderPos.z))}m`;
    }
    for (; n < this.boxes.length; n++) this.boxes[n].hidden = true;
  }
}

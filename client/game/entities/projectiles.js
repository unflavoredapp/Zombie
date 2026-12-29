// What is thrown, shot or spat, on the client (entities.js, ENT.PROJECTILE): a molotov, a flare, a frag, the
// noisemaker, an RPG grenade, acid, a roper's rope. Drawn at its samples, tumbling while it flies, lying as it lies
// once it stops. Laid onto Entities as methods (addMethods), so they are called on it as this.name(...).
import * as THREE from 'three';
import { PROJ, IMPACT, ITEM, THROWABLES } from '../../../shared/defs.js';
import { BEAM, BEAM_A } from '../../../shared/defs/itemdefs.js';
import { raycastWorld } from '../../../shared/collision.js';
import { EYE } from '../../render/models/weapons/claymore.js';
import { createProjectile } from '../../render/models/misc.js';

const EYE_Y = 0.154; // (weapons/claymore.js: the middle of an eye)
const _hit = { t: -1, col: null, terrain: false };
let beamMat = null;

export const methods = {
  // Entities.onCreate
  createProjectileView(e) {
    const g = this.g;
    if (e.ptype === PROJ.SKYFLARE) {
      g.skyflares.addEntity(e); // (a flare gun's flare: drawn, lit and heard by game/skyflares.js)
      return;
    }
    // (a roper's rope is drawn from its mouth: ropes.js; an RPG grenade of our own is flown and drawn by
    // game/rockets.js from the moment it was fired)
    if (e.ptype === PROJ.ROPE || (e.ptype === PROJ.ROCKET && e.owner === g.myId)) return;
    const v = createProjectile(e.ptype);
    v.position.set(e.rx, e.ry, e.rz);
    this.scene.add(v);
    e.obj = v;
    if (e.ptype === PROJ.MOLOTOV) e.emitter = g.effects.createEmitter('torch', e.rx, e.ry, e.rz);
    if (e.ptype === PROJ.FLARE) {
      e.emitter = g.effects.createEmitter('flare', e.rx, e.ry, e.rz);
      e.fire = { x: e.rx, y: e.ry, z: e.rz, intensity: 1.25, color: 0xff3d22 };
      e.loop = g.audio.createLoop?.('torch', e.rx, e.ry, e.rz);
    }
    if (e.ptype === PROJ.ROCKET) {
      e.loop = g.audio.createLoop?.('rocket', e.rx, e.ry, e.rz);
      e.tx = e.rx; // where its trail was drawn up to
      e.ty = e.ry;
      e.tz = e.rz;
      // where it was fired from, as near as we know: the shooter, or where it was first seen
      const by = this.ents.get(e.owner);
      e.lx = by ? by.rx : e.rx;
      e.ly = by ? by.ry + 1.5 : e.ry;
      e.lz = by ? by.rz : e.rz;
    }
  },

  // The frag grenade and the noisemaker (models/misc.js heldProjectile): tumbling while they fly or roll, then settling
  // into how each lies still (userData.rest) - and the noisemaker, once down, rings: it rattles on its feet, and its
  // bells are heard (the 'alarm' loop) until the server takes it away.
  // a claymore's two beams, once it is live: a red line out of either eye as far as it is looked along (charges.js BEAM), or to the first thing in the way
  beams(e) {
    e.beams = true;
    beamMat ||= new THREE.MeshBasicMaterial({ color: 0xff2414, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false });
    const y0 = e.ry + e.obj.userData.rest.y + EYE_Y, yaw = e.face || 0;
    for (const k of [-1, 1]) {
      const a = yaw - k * BEAM_A, x = e.rx + Math.cos(yaw) * k * EYE[0], z = e.rz - Math.sin(yaw) * k * EYE[0];
      raycastWorld(this.g.world, x, y0, z, -Math.sin(a), 0, -Math.cos(a), BEAM, _hit);
      const l = _hit.t < 0 ? BEAM : Math.min(BEAM, _hit.t);
      const m = new THREE.Mesh(new THREE.CylinderGeometry(0.0035, 0.0035, l, 5, 1, true).rotateX(Math.PI / 2).translate(0, 0, -l / 2), beamMat);
      m.position.set(k * EYE[0], EYE_Y, -0.01);
      m.rotation.y = -k * BEAM_A;
      m.renderOrder = 3;
      e.obj.add(m);
    }
  },
  // A claymore or a betty (server/charges.js): where it was set and as it was turned, there once the hands have put it down; a betty that has been
  // trodden on comes up out of the ground, turning
  updateCharge(e, dt) {
    const o = e.obj, g = this.g;
    e.setT = (e.setT ?? 0) + dt;
    e.foot ??= e.ry;
    o.visible = e.setT > (e.owner === g.myId ? 0.62 : 0.4);
    if (e.ptype === PROJ.CLAYMORE) o.rotation.y = e.face || 0;
    if (e.ptype === PROJ.CLAYMORE && e.setT > THROWABLES[ITEM.CLAYMORE].arm && !e.beams) this.beams(e);
    const up = e.ry - e.foot;
    if (up > 0.03) {
      if (!e.popped) {
        e.popped = true;
        for (const a of [-0.1, 0, 0.1]) g.effects.impact(IMPACT.DIRT, e.rx + a, e.foot + 0.04, e.rz + a, 0, 1, 0);
      }
      o.rotation.y += dt * 22;
    }
    o.position.set(e.rx, e.ry + o.userData.rest.y, e.rz);
  },
  updateThrowable(e, moved, dt, time) {
    const o = e.obj;
    const r = o.userData.rest;
    if (moved) {
      e.stillT = 0;
      o.rotation.x += dt * 9;
      o.rotation.z += dt * 5;
      o.position.set(e.rx, e.ry, e.rz);
      return;
    }
    e.stillT = (e.stillT || 0) + dt;
    if (e.stillT < 0.1) return o.position.set(e.rx, e.ry, e.rz); // (between two snapshots of a moving one)
    if (!e.restQ) {
      // where it settles: its rest tilt, turned to a yaw of its own
      e.restQ = new THREE.Quaternion().setFromEuler(new THREE.Euler(r.rot[0], ((e.id * 2.39996) % (Math.PI * 2)) + r.rot[1], r.rot[2], 'YXZ'));
      e.settle = 0;
    }
    e.settle = Math.min(1, e.settle + dt / 0.18);
    o.quaternion.slerp(e.restQ, e.settle);
    let y = e.ry - 0.08 + r.y;
    if (e.ptype === PROJ.DECOY) {
      if (!e.loop) e.loop = this.g.audio.createLoop?.('alarm', e.rx, e.ry, e.rz);
      // the hammer drumming on the bells shakes the whole clock on its feet
      const k = 0.5 + 0.5 * Math.sin(time * 3.1 + e.id);
      o.rotateZ(Math.sin(time * 118) * 0.05 * (0.6 + 0.4 * k));
      o.rotateX(Math.sin(time * 93 + 1.3) * 0.025);
      y += Math.abs(Math.sin(time * 59)) * 0.0035;
    }
    o.position.set(e.rx, y, e.rz);
  },

  // Entities.update, once a frame
  updateProjectile(e, dt, renderTick, time) {
    const g = this.g;
    const tmp = this.tmp;
    e.samples.sample(renderTick, tmp);
    const moved = Math.hypot(tmp.x - e.rx, tmp.y - e.ry, tmp.z - e.rz) > 1e-3;
    e.rx = tmp.x;
    e.ry = tmp.y;
    e.rz = tmp.z;
    if (e.obj && e.ptype === PROJ.ROCKET) {
      // nose along its flight, smoke and flame behind it
      if (moved) {
        e.obj.lookAt(e.rx * 2 - e.obj.position.x, e.ry * 2 - e.obj.position.y, e.rz * 2 - e.obj.position.z);
        g.effects.rocketTrail(e.tx, e.ty, e.tz, e.rx, e.ry, e.rz, e.lx, e.ly, e.lz);
        e.tx = e.rx;
        e.ty = e.ry;
        e.tz = e.rz;
      }
      e.obj.position.set(e.rx, e.ry, e.rz);
    } else if (e.obj?.userData.rest?.set) this.updateCharge(e, dt);
    else if (e.obj?.userData.rest) this.updateThrowable(e, moved, dt, time);
    else if (e.obj) {
      e.obj.position.set(e.rx, e.ry, e.rz);
      if (moved) {
        e.obj.rotation.x += dt * 9;
        e.obj.rotation.z += dt * 5;
      } else if (e.ptype === PROJ.FLARE) {
        e.obj.rotation.set(0, e.obj.rotation.y, 0);
      }
    }
    if (e.emitter) {
      e.emitter.x = e.rx;
      e.emitter.y = e.ry + (e.ptype === PROJ.FLARE ? 0.02 : 0.15);
      e.emitter.z = e.rz;
    }
    if (e.fire) {
      e.fire.x = e.rx;
      e.fire.y = e.ry - 0.6;
      e.fire.z = e.rz;
      this.fireSources.push(e.fire);
    }
    if (e.loop) e.loop.setPosition(e.rx, e.ry, e.rz);
    if (e.ptype === PROJ.ROPE) {
      const owner = this.ents.get(e.owner);
      if (owner && owner.view) this.drawRopeTo(owner, e.rx, e.ry, e.rz);
    }
  },
};

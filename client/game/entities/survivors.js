// The survivors on the client: what Entities (entities.js) does for an ENT.PLAYER record - the body they chose, what
// it holds and how it moves, where they sit or ride, their flashlight cone, their fire and their footsteps.
// Laid onto Entities as methods (addMethods), so they are called on it as this.name(...) like any of its own.
import { soldierEvery } from '../../render/rates.js';
import * as THREE from 'three';
import { PFLAG, PSTAT, playerRide } from '../../../shared/protocol.js';
import { WEAPONS, ITEM, FIT, LENSES } from '../../../shared/defs.js';
import { WATER_LEVEL } from '../../../shared/constants.js';
import { onRopeAt } from '../../../shared/ropes.js';
import { afloatAt } from '../../../shared/swim.js';
import { defaultCharacter } from '../../../shared/characters.js';
import { createSurvivor } from '../../render/models/characters.js';
import { TEAMS } from '../../../shared/deathmatch.js';
import { tinted, CAN, TORCH } from '../../render/models/fittings.js';
import { soon } from '../../render/models/camo.js';
import { nkSounds } from '../nunchaku.js';

const _vq = new THREE.Quaternion();
const _vUp = new THREE.Vector3(0, 1, 0);
const _v = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _nkAt = new THREE.Vector3();
const _catPose = { cradle: false, pet: false };
const _car = { x: 0, y: 0, z: 0 }; // where a player riding a handcar stands

let _glareMat = null, _glareTex = null;
// a hot middle, a wide glow and four thin rays
function glareTex() {
  if (_glareTex) return _glareTex;
  const cv = document.createElement('canvas'), n = 128;
  cv.width = cv.height = n;
  const g = cv.getContext('2d'), G = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (const [t, a] of [[0, 1], [0.08, 0.95], [0.16, 0.42], [0.4, 0.12], [1, 0]]) G.addColorStop(t, `rgba(255, 255, 255, ${a})`);
  g.fillStyle = G;
  g.fillRect(0, 0, n, n);
  g.globalCompositeOperation = 'lighter';
  for (const [w, h] of [[128, 3], [3, 128]]) {
    const L = w > h ? g.createLinearGradient(0, 0, n, 0) : g.createLinearGradient(0, 0, 0, n);
    L.addColorStop(0, 'rgba(255,255,255,0)'), L.addColorStop(0.5, 'rgba(255,255,255,0.7)'), L.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = L;
    g.fillRect(64 - w / 2, 64 - h / 2, w, h);
  }
  return (_glareTex = new THREE.CanvasTexture(cv));
}
export const methods = {
  // Entities.onCreate
  createSurvivorView(e) {
    this.survivorView(e);
    e.fireCount = e.q[8];
    const cone = new THREE.Mesh(this.coneGeo, this.coneMat);
    cone.visible = false;
    cone.renderOrder = 6;
    this.scene.add(cone);
    e.cone = cone;
    e.stepT = 0;
  },

  // A player's body: the survivor they chose to be (the player list's character: Game.onPlayers), or, until the list
  // has said, the one their id picks. A new one if the list says another (the list can come after the entity's create).
  // What it held, whether it had turned and its backpack are put on it again by the next update.
  survivorView(e) {
    const ch = this.g.lookOf(e.id) ?? defaultCharacter(e.id); // (a custom survivor: their own model once it is built)
    if (e.view && e.char === ch) return;
    if (e.view) e.view.dispose();
    const v = createSurvivor(e.id * 31 + 7, ch);
    e.view = v;
    e.char = ch;
    this.addToScene(v.object, this.charShadows, false);
    e.weapon = -1;
    e.zombieForm = null;
    e.packOn = false;
  },

  // Entities.onUpdate, when PF.FIRE (fireCount) changed: the third-person swing, throw or shot
  survivorFired(e) {
    if (e.q[8] === e.fireCount) return;
    e.fireCount = e.q[8];
    if (this.g.killcam?.replaying) return; // (what is drawn is of the past: game/killcam.js others)
    const w = e.q[6];
    const def = WEAPONS[w];
    if (e.q[5] & PFLAG.ZOMBIE || def?.melee) e.view?.melee();
    else if (w === ITEM.MOLOTOV || w === ITEM.PIPEBOMB || w === ITEM.GRENADE || w === ITEM.DECOY) e.view?.throwAnim();
    else if (w === ITEM.CLAYMORE || w === ITEM.BETTY) e.view?.setDown();
    else e.view?.fire();
  },

  // Entities.update, once a frame. flashCands: the lit flashlights, for the two nearest to light the world
  survivorUpdate(e, dt, renderTick, time, camPos, flashCands) {
    // (the kill cam: as they were at the moment it shows)
    const past = this.g.killcam?.pastOf(e);
    if (!past) return this.survivorDraw(e, dt, renderTick, time, camPos, flashCands);
    const q = e.q;
    e.q = past;
    this.survivorDraw(e, dt, renderTick, time, camPos, flashCands);
    e.q = q;
  },
  survivorDraw(e, dt, renderTick, time, camPos, flashCands) {
    const g = this.g;
    const tmp = this.tmp;
    e.samples.sample(renderTick, tmp);
    // on a ride at the fair they are drawn in their seat, where the ride is drawn this frame (game/fair.js),
    // and slide into it and out of it over a moment instead of popping
    const ride = playerRide(e.q[5]);
    if (ride) e.seat = ride;
    e.seatK = Math.max(0, Math.min(1, (e.seatK || 0) + (ride ? dt : -dt) * 5));
    if (e.seatK > 0) g.fair.seatBlend(e.seat - 1, tmp, e.seatK);
    // on a handcar they stand on its deck where the car is drawn (game/handcar.js), stepping onto it over a moment
    const seat = g.vehicles.seatOf(e.id); // in a vehicle: drawn in their seat of it, as it is drawn (game/vehicles.js)
    const carted = g.handcar.riderAt(e.id, _car);
    e.cartK = carted ? Math.min(1, (e.cartK || 0) + dt * 5) : 0;
    if (carted) {
      const u = e.cartK * e.cartK * (3 - 2 * e.cartK);
      tmp.x += (_car.x - tmp.x) * u;
      tmp.y += (_car.y - tmp.y) * u;
      tmp.z += (_car.z - tmp.z) * u;
    }
    const dx = tmp.x - e.rx;
    const dy = tmp.y - e.ry;
    const dz = tmp.z - e.rz;
    const sp = Math.hypot(dx, dz) / Math.max(dt, 1e-3);
    e.speed += (Math.min(sp, 14) - e.speed) * Math.min(1, dt * 10);
    if (e.seatK > 0 || carted || seat) e.speed = 0; // (carried, not walking)
    const fallVy = e.vy || 0; // (how fast they came down before this frame: a jump into the water splashes)
    e.vy = e.seatK > 0 || carted ? 0 : dy / Math.max(dt, 1e-3);
    e.rx = tmp.x;
    e.ry = tmp.y;
    e.rz = tmp.z;
    e.ryaw = tmp.yaw;
    e.rpitch = tmp.pitch;
    if (e.view && e.char !== (g.lookOf(e.id) ?? e.char)) this.survivorView(e);
    const v = e.view;
    if (!v) return;
    const flags = e.q[5];
    const zombie = !!(flags & PFLAG.ZOMBIE);
    const dead = !!(flags & PFLAG.DEAD);
    if (zombie !== e.zombieForm) {
      e.zombieForm = zombie;
      v.setZombie(zombie);
      e.weapon = -1;
    }
    const pack = !!(flags & PFLAG.BACKPACK); // wearing a backpack: it shows on their back
    if (pack !== !!e.packOn) {
      e.packOn = pack;
      v.setBackpack?.(pack);
    }
    // the deathmatch: everyone in their team's color, so that nobody is mistaken for the other side
    const tint = TEAMS[g.sideOf(e.id)]?.tint || 0;
    const foe = !!g.match && e.id !== g.myId && g.isEnemy(e.id);
    if (tint !== (e.teamTint || 0) || foe !== !!e.foe || (tint && e.tinted !== v)) {
      e.foe = foe;
      e.teamTint = tint;
      e.tinted = v;
      v.setTeam?.(tint, foe);
    }
    v.setRank?.(g.match?.teams.get(e.id)?.level || 0); // (on their sleeves)
    v.setMonitor?.(!!g.match?.teams.get(e.id)?.tag);
    const grips = g.gun.gunner === e.id; // at the mounted gun: both hands on it, their own weapon put away
    // afloat in the lake or a pond (shared/swim.js): swimming, the weapon put away; in with a splash from a jump
    const afloat = !dead && !zombie && !carted && e.seatK === 0 && afloatAt(g.world, e.rx, e.ry, e.rz);
    if (afloat && !e.afloat && fallVy < -3) {
      g.effects.splash(e.rx, WATER_LEVEL, e.rz, Math.min(1, 0.3 - fallVy / 15));
      g.audio.footstep('water', e.rx, WATER_LEVEL, e.rz, 1);
    }
    e.afloat = afloat;
    const carry = !grips && g.gun.carrier === e.id; // ...or carrying it off in both arms (mountedgun.js draws it there)
    const cat = g.cat.poseOf(e.id, _catPose); // ...or the stray cat (catcarry.js draws it there)
    const ears = !zombie && !dead && !!(e.q[9] & PSTAT.EARS); // (both hands over the ears: a screecher's scream)
    const roped = !dead && !zombie && !!onRopeAt(g.world, e.rx, e.ry, e.rz); // (down one of the cave's shafts: hand under hand)
    const weapon = zombie || grips || afloat || roped || carry || cat.cradle || ears || (seat && seat.k === 0) ? 0 : e.q[6]; // (the cat in their arms; at the wheel: both hands on it)
    if (weapon !== e.weapon) {
      e.weapon = weapon;
      v.setWeapon(weapon);
    }
    // the paint and fittings on that gun, the pack's tier and dye, the flashlight's lens (S2C.STYLE)
    const st = g.conn.styles.get(e.id);
    const gslot = weapon ? WEAPONS[weapon]?.slot : -1;
    const fit = st && (gslot === 0 || gslot === 1) ? ((st.fit >> (gslot * 2)) & 3) | ((st.fit >> (4 + gslot)) & 1 ? CAN : 0) | (e.q[9] & PSTAT.GUNLIGHT ? TORCH : 0) | ((st.parts?.[gslot] | 0) << 8) : e.q[9] & PSTAT.GUNLIGHT ? TORCH : 0;
    const look = st || fit || e.styleKey ? `${weapon}|${fit}|${st?.paint[gslot] | 0}|${st?.pack}|${st?.dye}|${st?.lens}|${st?.lamp}` : '';
    soon.on = true;
    if (look && look !== e.styleKey) v.setStyle?.(fit, st?.paint[gslot] | 0, st?.pack, st?.dye, st && { lens: st.lens, paint: st.lamp });
    soon.on = false;
    e.styleKey = look;
    // (for whoever looks out of their eyes: killcam.js)
    e.handFit = fit;
    e.handSkin = st?.paint[gslot] | 0;
    e.handLamp = st ? { lens: st.lens, paint: st.lamp } : null;
    if (fit & FIT.LASER && !dead && v.getMuzzleWorld && e.id !== g.myId) {
      const cp = Math.cos(e.rpitch);
      v.getMuzzleWorld(_v);
      g.lasers.add(g.world, _v, _v, _v2.set(-Math.sin(e.ryaw) * cp, Math.sin(e.rpitch), -Math.cos(e.ryaw) * cp));
    }
    const downed = !!(flags & PFLAG.DOWNED) && !dead;
    e.downed = downed;
    e.beingRevived = !!(flags & PFLAG.REVIVING);
    e.downK = (e.downK || 0) + ((downed ? 1 : 0) - (e.downK || 0)) * Math.min(1, dt * 6);
    v.object.position.set(e.rx, e.ry + e.downK * 0.18, e.rz);
    v.object.rotation.order = 'YXZ';
    // (dead: the body comes round to fall the way the round pushed it)
    e.fallK = dead ? Math.min(1, (e.fallK || 0) + dt * 3.2) : 0;
    v.object.rotation.y = e.ryaw + (dead ? (v.turnDead || 0) * (1 - (1 - e.fallK) ** 2) : 0);
    v.object.rotation.x = -1.3 * e.downK;
    // a vehicle's seat: the body goes over from where it stood beside it, folding as it goes (and back out)
    const vride = seat ? g.vehicles.place(seat, v) : null;
    e.vK = seat && !e.vFoot ? 1 : Math.max(0, Math.min(1, (e.vK || 0) + (seat ? dt : -dt) / 0.3)); // (first seen in a seat: in it)
    if (seat) {
      (e.vSeat ||= new THREE.Vector3()).copy(v.object.position);
      (e.vQuat ||= new THREE.Quaternion()).copy(v.object.quaternion);
    } else if (e.vK <= 0 || !e.vFoot) {
      (e.vFoot ||= new THREE.Vector3()).set(e.rx, e.ry, e.rz);
      e.vYaw = e.ryaw;
    }
    const vU = e.vK * e.vK * (3 - 2 * e.vK);
    if (e.vK > 0 && e.vK < 1 && e.vSeat && e.vFoot) {
      if (seat) {
        _vq.setFromAxisAngle(_vUp, e.vYaw || 0);
        v.object.position.lerpVectors(e.vFoot, e.vSeat, vU);
      } else {
        _vq.setFromAxisAngle(_vUp, e.ryaw);
        v.object.position.set(e.rx, e.ry, e.rz).lerp(e.vSeat, vU);
      }
      v.object.quaternion.copy(_vq).slerp(e.vQuat, vU);
    }
    const far = Math.hypot(e.rx - camPos.x, e.rz - camPos.z) * (g.camera.fov / 75);
    v.update(dt, { every: soldierEvery(far), rope: roped ? e.ry : null, speed: roped ? 0 : downed ? e.speed * 0.4 : e.speed, sprint: !!(flags & PFLAG.SPRINT), crouch: !!(flags & PFLAG.CROUCH) || downed, prone: !!(e.q[9] & PSTAT.PRONE) && !downed && !dead, pitch: downed ? 0.9 : e.rpitch, onGround: Math.abs(e.vy) < 1.5, reloading: !!(flags & PFLAG.RELOADING), dead, time, grips, carry, cradle: cat.cradle, pet: cat.pet, sit: e.seatK > 0.5 || !!seat || e.vK > 0, reach: vride?.reach, sitT: vride?.sitT, sitK: vride?.sitK, sitSplay: vride?.sitSplay, sitLean: vride?.sitLean, sitTwist: vride?.sitTwist, feet: vride?.feet, sitNow: seat || e.vK > 0 ? vU : undefined, swim: afloat && !downed, ears, talk: !!g.players.get(e.id)?.onAir, voice: g.voice?.mouthLevel(e.id) || 0 }); // (talk: on the walkie-talkie; voice: how loud they are talking, for the mouth)
    v.object.visible = !(dead && zombie) && !(flags & PFLAG.SPECTATE);
    this.updateFireOn(e, !dead && !zombie && !!(e.q[9] & PSTAT.BURNING) && e.id !== g.myId, dt, camPos, 1.7, 0.3); // (set alight by a flammer: ours is the HUD's)
    // nunchucks: what their chain is doing is heard from where they stand (nothing of it is on the wire)
    if (weapon === ITEM.NUNCHAKU) {
      const nk = v.nk?.();
      if (nk) nkSounds(g.audio, nk.core, _nkAt.set(e.rx, e.ry + 1.3, e.rz), e.nkSt || (e.nkSt = {}), time);
    }
    // flashlight
    const flashOn = !!(flags & PFLAG.FLASHLIGHT) && !dead;
    e.cone.visible = flashOn;
    if (flashOn) {
      const a = v.flashlightAnchor, gun = !!(e.q[9] & PSTAT.GUNLIGHT);
      if (gun && v.getMuzzleWorld) v.getMuzzleWorld(_v);
      else if (a) a.getWorldPosition(_v);
      else _v.set(e.rx, e.ry + 1.4, e.rz);
      const cp = Math.cos(e.rpitch);
      _v2.set(-Math.sin(e.ryaw) * cp, Math.sin(e.rpitch), -Math.cos(e.ryaw) * cp);
      e.cone.position.copy(_v);
      const beam = LENSES[st?.lens] || 0;
      if (beam !== (e.coneTint || 0)) {
        e.coneTint = beam;
        e.conePlain ||= e.cone.material;
        e.cone.material = beam ? tinted(e.conePlain, beam) : e.conePlain;
      }
      e.cone.lookAt(_v.x + _v2.x, _v.y + _v2.y, _v.z + _v2.z);
      flashCands.push({ pos: _v.clone(), dir: _v2.clone(), color: beam, gun, d: (e.rx - camPos.x) ** 2 + (e.rz - camPos.z) ** 2 });
    }
    // ...and the glare of it in the eyes of whoever it is pointed at, seen from a long way off: a light gives away who carries it
    if (flashOn || e.glare) {
      if (!e.glare) {
        _glareMat ||= new THREE.SpriteMaterial({ map: glareTex(), color: 0xfff2d6, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
        e.glare = new THREE.Sprite(_glareMat.clone());
        e.cone.parent.add(e.glare);
      }
      const dx = camPos.x - _v.x, dy = camPos.y - _v.y, dz = camPos.z - _v.z, l = Math.hypot(dx, dy, dz) || 1;
      const into = flashOn ? Math.max(0, (_v2.x * dx + _v2.y * dy + _v2.z * dz) / l) : 0;
      e.glare.visible = flashOn && into > 0.05;
      if (e.glare.visible) {
        const k = into ** 3;
        e.glare.position.set(_v.x + (dx / l) * 0.14, _v.y + (dy / l) * 0.14, _v.z + (dz / l) * 0.14);
        e.glare.scale.setScalar((0.25 + 1.5 * k) * (1 + l * 0.022));
        e.glare.material.opacity = Math.min(1, 0.14 + 0.95 * k);
      }
    }
    // footsteps
    if (!dead && e.speed > 1 && Math.abs(e.vy) < 1.5) {
      e.stepT -= dt * (e.speed * 0.55);
      if (e.stepT <= 0) {
        e.stepT = 1;
        g.audio.footstep(afloat ? 'water' : g.surfaceAt(e.rx, e.ry, e.rz), e.rx, e.ry, e.rz, flags & PFLAG.CROUCH ? 0.3 : flags & PFLAG.SPRINT ? 1 : 0.65);
        if (afloat) g.effects.splash(e.rx - Math.sin(e.ryaw) * 0.6, WATER_LEVEL, e.rz - Math.cos(e.ryaw) * 0.6, 0.12); // a stroke
      }
    }
    g.voice?.setPeerPosition(e.id, e.rx, e.ry + 1.6, e.rz, zombie);
  },
};

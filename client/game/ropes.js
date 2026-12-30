// The ropes down the cave's shafts in the client (the rules: shared/ropes.js, the server: server/ropes.js; which are
// rigged: Game.global.ropes). Here: the bolt at each ledge and the rope from it once it is rigged; the prompts; our own
// hands on it, hand under hand as we go, the boots against the rock, the sway; and the way off at either end.
import * as THREE from 'three';
import { ITEM, SOUND } from '../../shared/defs.js';
import { ACT } from '../../shared/protocol.js';
import { BTN } from '../../shared/constants.js';
import { ROPE, ropeEnd, dropsOf } from '../../shared/ropes.js';
import { createRopeView, createAnchor, createRopeLine } from '../render/models/rope.js';
import { bindTag } from './binds.js';

export class RopesClient {
  constructor(game) {
    this.g = game;
    this.world = null;
    this.group = new THREE.Group();
    this.group.name = 'ropes';
    this.items = [];
    this.view = createRopeView();
    this.view.visible = false;
    game.renderer.vmScene.add(this.view);
    this.hands = 0; // 0..1: our hands are on it
    this.roll = 0; // what it does to the view: a lean, a nod, a jolt as the boots meet the wall
    this.bob = 0;
    this.trav = 0; // how far along it we have gone (m): the hands and the boots go by it
    this.v = 0;
    this.kick = 0;
    this.boardT = -1e9;
    this.was = 0;
    this.target = { rope: 0 };
  }

  get handsOn() {
    return this.hands > 0.5;
  }

  setWorld(world) {
    this.world = world;
    for (const it of this.items) it.line?.geometry.dispose();
    this.group.clear();
    this.items = [];
    this.g.scene.remove(this.group);
    const drops = world ? dropsOf(world) : [];
    if (!drops.length) return;
    this.g.scene.add(this.group);
    for (const d of drops) {
      if (d.ladder) {
        this.items.push({ d }); // (it stands there: shared/valley.js)
        continue;
      }
      const anchor = createAnchor();
      // (the bolt stands on the ledge, between where it is got on to and the edge)
      const ax = d.stand.x + (d.hang.x - d.stand.x) * 0.28;
      const az = d.stand.z + (d.hang.z - d.stand.z) * 0.28;
      const ay = world.heightAt(ax, az);
      anchor.position.set(ax, ay, az);
      anchor.rotation.y = Math.atan2(d.hang.x - d.stand.x, d.hang.z - d.stand.z);
      this.group.add(anchor);
      const line = createRopeLine([ax, ay + 0.62, az], [d.hang.x, d.top + 0.35, d.hang.z], Math.max(d.bottom - 0.2, -4));
      line.visible = false;
      this.group.add(line);
      this.items.push({ d, anchor, line });
    }
  }

  update(dt) {
    const g = this.g;
    if (!this.items.length) {
      this.view.visible = false;
      return;
    }
    const eye = g.camera.position;
    for (let k = 0; k < this.items.length; k++) {
      const { d, anchor, line } = this.items[k];
      if (d.ladder) continue;
      const near = Math.hypot(d.hang.x - eye.x, d.hang.z - eye.z) < 80;
      const rigged = !!((g.global.ropes | 0) & (1 << k));
      anchor.visible = near;
      line.visible = near && rigged;
      if (line.visible) line.rotation.y = 0;
    }
    const pred = g.prediction;
    const s = pred.state;
    const on = g.self.alive ? s.rope : 0;
    if (on && on !== this.was) {
      this.boardT = g.time;
      this.kick = 1;
      g.audio.play(SOUND.PICKUP, { x: s.x, y: s.y + 1.5, z: s.z, rate: 0.7 });
    }
    this.was = on;
    this.walkOn(s, on);
    const v = on ? (s.y - pred.prev.y) * 60 : 0;
    this.v += (v - this.v) * Math.min(1, dt * 12);
    const step = Math.abs(this.v) * dt;
    const before = Math.floor(this.trav / 1.7);
    this.trav += step;
    // every stride down, the boots off the wall
    if (on && Math.floor(this.trav / 1.7) !== before) {
      this.kick = 1;
      g.audio.footstep('gravel', undefined, undefined, undefined, this.v < -6 ? 0.9 : 0.55);
    }
    this.kick = Math.max(0, this.kick - dt * 2.6);
    this.hands += ((on ? 1 : 0) - this.hands) * Math.min(1, dt * 10);
    if (this.hands < 0.01) this.hands = 0;
    const sway = this.hands * (g.settings.viewBob === false ? 0.3 : 1);
    this.roll = sway * (Math.sin(g.time * 1.3) * 0.022 + Math.sin(this.trav * 1.85) * 0.03);
    this.bob = sway * (-0.1 * Math.sin(this.kick * Math.PI) + 0.02 * Math.sin(g.time * 1.9));
    const V = this.view;
    V.visible = this.hands > 0 && !g.ui.inventoryOpen && !g.ui.mapOpen && !g.ui.boardOpen && !g.ui.bestiaryOpen && !g.debugCam;
    if (V.visible) {
      V.position.set(0.05 + Math.sin(g.time * 1.3) * 0.012, 0.01 - (1 - this.hands) * 0.6 + this.bob * 0.35, -0.2);
      V.rotation.set(0, 0, -this.roll * 1.6);
      V.userData.pose(this.v, this.trav, g.time, !!dropsOf(g.world)[on - 1]?.ladder);
    }
  }

  // A ladder is got on by walking at it from its foot, facing it: there is nothing to press (and by stepping back off its head, with [E])
  walkOn(s, on) {
    const g = this.g;
    if (on || !g.match || !g.self.alive || s.downed || s.drive || s.pass || !(g.input.buttons & BTN.FWD) || g.time < (this.walkT || 0)) return;
    for (let k = 0; k < this.items.length; k++) {
      const d = this.items[k].d;
      if (!d.ladder || Math.abs(s.x - d.hang.x) > 1 || Math.abs(s.z - d.hang.z) > 1 || s.y > d.top - 1 || s.y < ropeEnd(d, s) - 1.2) continue;
      const fx = d.hang.x - d.foot.x, fz = d.hang.z - d.foot.z, l = Math.hypot(fx, fz) || 1;
      if (Math.hypot(s.x - d.hang.x, s.z - d.hang.z) > 0.85 || (-Math.sin(g.input.yaw) * fx - Math.cos(g.input.yaw) * fz) / l < 0.55) continue;
      this.walkT = g.time + 0.5;
      return void g.conn.action(ACT.ROPE, k);
    }
  }
  // what we can do about a rope from where we stand: Game.lookTarget / prompt, true when there is one
  look(s) {
    const g = this.g;
    if (!this.items.length || s.rope) return false;
    for (let k = 0; k < this.items.length; k++) {
      const d = this.items[k].d;
      const top = Math.hypot(s.x - d.stand.x, s.z - d.stand.z) < ROPE.reach && Math.abs(s.y - d.top) < 1.5;
      const foot = !top && Math.hypot(s.x - d.hang.x, s.z - d.hang.z) < ROPE.reach && Math.abs(s.y - ropeEnd(d, s)) < 2;
      if (!top && !foot) continue;
      const rigged = !!d.ladder || !!((g.global.ropes | 0) & (1 << k));
      const m = Math.round(d.top - (d.ladder ? d.bottom : Math.max(d.bottom, -2)));
      if (!rigged && foot) return false;
      this.target.rope = k + 1;
      if (d.ladder) g.prompt = `${bindTag('interact')} Climb ${top ? 'down' : 'up'} · ${m} m`;
      else if (rigged) g.prompt = top ? `${bindTag('interact')} Rappel down · ${m} m` : `${bindTag('interact')} Climb the rope · ${m} m`;
      else if (g.invCounts()[ITEM.ROPE]) g.prompt = `${bindTag('interact')} Rig a rope here · ${m} m down`;
      else {
        g.prompt = `A ${m} m drop. You need Rope: search the caving crates, or craft it from cloth`;
        return true;
      }
      g.lookTarget = this.target;
      return true;
    }
    return false;
  }

  rideLook(s) {
    const g = this.g;
    const d = this.items[s.rope - 1]?.d;
    if (!d) return;
    const left = Math.max(0, s.y - ropeEnd(d, s));
    if (d.ladder) return void (g.prompt = `${bindTag('forward')} Up · ${bindTag('back')} Down · ${bindTag('sprint')} Faster · ${Math.round(left)} m up`);
    g.prompt = g.time - this.boardT < 6 ? `${bindTag('back')} Slide down · ${bindTag('sprint')} Faster · ${bindTag('forward')} Climb` : `${Math.round(left)} m to the bottom`;
  }

  interact(t) {
    this.g.conn.action(ACT.ROPE, t.rope - 1);
  }

  // off it (the simulation's 'rope_off'): the boots on the floor, harder from a fast drop
  off(v) {
    const g = this.g;
    g.audio.footstep(g.surfaceAt?.(g.prediction.state.x, g.prediction.state.y, g.prediction.state.z) || 'gravel', undefined, undefined, undefined, v === 2 ? 1 : 0.7);
    if (v === 2) g.camShake = Math.min(1, (g.camShake || 0) + 0.3);
  }
}

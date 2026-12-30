// Game: the shader warm-up behind the splash.
import { warmPics } from '../../ui/realpic.js';
import * as THREE from 'three';
import { ITEM, PROJ } from '../../../shared/defs.js';
import { GUNS, SIDEARMS, MELEES, EXTRAS } from '../../../shared/pvp.js';
import { CHARACTER_COUNT } from '../../../shared/characters.js';
import { createSurvivor, warmSurvivor } from '../../render/models/characters.js';
import { soldiersReady } from '../../render/models/soldiers.js';
import { createPickup } from '../../render/models/pickups.js';
import { createProjectile } from '../../render/models/misc.js';

const _v = new THREE.Vector3();
// what a match puts in anybody's hands, or on the ground
const HELD = [...GUNS, ...SIDEARMS, ...MELEES].map((o) => o.gun);
const THROWN = [ITEM.GRENADE, ...EXTRAS.map((o) => o.item)].filter((it, i, all) => [ITEM.GRENADE, ITEM.MOLOTOV, ITEM.PIPEBOMB, ITEM.CLAYMORE, ITEM.BETTY].includes(it) && all.indexOf(it) === i);
const FLYING = [PROJ.MOLOTOV, PROJ.PIPEBOMB, PROJ.GRENADE, PROJ.ROCKET, PROJ.CLAYMORE, PROJ.BETTY];

export const methods = {
  // three.js builds a material's shader program the first time it is drawn and waits for it on the main thread,
  // so the frame in which the first torch, gate, muzzle flash or spitter appeared used to stall. Instead every
  // program play can need at this quality is built behind the splash: started without waiting for it (the driver
  // compiles in the background), not used until it is built, and then one frame nobody sees draws one of
  // everything (warmFrame). Runs again for a new map (other props, other materials) and when the quality changes
  // (other lights and shadows: another program for every lit material).
  prewarm() {
    const key = `${this.renderer.quality}:${this.seed}:${this.act}`;
    if (!this.world || this.halfBuilt || key === this.warmKey) return; // (a world half built: its own build warms it when done)
    this.warmKey = key;
    this.warmTodo ||= this.warmViews();
    this.scene.add(this.warmSet);
    // hold: the frame loop draws nothing (the scene's own programs are still being built)
    const w = (this.warm = { hold: true, ready: false, sync: false, t0: performance.now() });
    w.steps = this.warmSteps(w);
    const tick = () => {
      if (this.warm !== w) return; // finished early (play began), or the quality changed again
      const step = w.steps.next();
      if (step.done) w.ready = true; // update() draws the warm frame
      else setTimeout(tick, step.value);
    };
    setTimeout(tick, 0);
  },

  // A warm-up's work in slices short enough to leave the splash responsive. Each yield is the wait before the
  // next slice (ms); with w.sync set it runs straight through.
  *warmSteps(w) {
    const R = this.renderer;
    const compile = () => {
      R.compilePrograms();
      const stage = this.warmStage();
      R.compileDepth(stage.casters);
      stage.undo();
    };
    // first what the scene holds already. The frame loop waits for these, then draws again: the splash gets its
    // backdrop while the views are still being built
    compile();
    while (!w.sync && !R.programsReady()) yield 16;
    w.hold = false;
    if (!this.warmTodo.length) return;
    if (!w.sync) yield 50; // (the backdrop's first frames go out before the views' build holds the thread again)
    while (this.warmTodo.length) {
      this.warmTodo.shift()();
      if (!w.sync) yield 0;
    }
    compile(); // the views' own
    while (!w.sync && !R.programsReady()) yield 16;
  },

  // One of every view that does not exist until the game needs it (the soldiers, what they throw and drop, the weapons in the
  // hands), as a list of small build steps. Building them also bakes what they
  // are made from - rigs, pickup and weapon meshes - which used to happen in the frame the first one
  // showed up. The views stay in this.warmSet (hidden: only the warm frame shows it) for the next warm-up.
  // Anything new that the game creates on demand with a material of its own belongs here, or its program is
  // built mid-game again.
  warmViews() {
    const set = (this.warmSet = new THREE.Group());
    set.visible = false;
    const chars = (set.userData.chars = []); // these cast shadows on the presets where characters do
    const steps = [() => this.ensureViewModel()];
    // every survivor's model, and each one turned, built now rather than when a player picks them or dies
    // (with the soldiers here nobody is one of these)
    if (!soldiersReady()) for (let v = 0; v < CHARACTER_COUNT; v++) steps.push(() => warmSurvivor(v));
    steps.push(() => {
      const sv = createSurvivor(1);
      sv.setWeapon(ITEM.PISTOL);
      chars.push(sv.object);
      // (Entities draws these three with its own geometry: a teammate's flashlight cone, a roper's rope, the loot glints)
      const e = this.entities;
      set.add(sv.object, new THREE.Mesh(e.coneGeo, e.coneMat), new THREE.Mesh(e.ropeGeo, e.ropeMat), new THREE.Points(e.glints.geometry, e.glints.material));
      set.add(...this.highlight.warm(sv.object.getObjectByProperty('isSkinnedMesh', true))); // the outline on what [E] would act on (a downed one too)
    });
    for (const p of FLYING) steps.push(() => set.add(createProjectile(p)));
    for (const it of [...HELD, ...THROWN]) steps.push(() => set.add(createPickup(it)));
    steps.push(() => { const v = this.foliage.falling.warmViews(); if (v.length) set.add(...v); }); // a felled tree coming down, in its fading twins
    // the viewmodel builds a weapon's mesh the first time it is held
    for (const it of [...HELD, ...THROWN]) steps.push(() => this.vm.setItem(+it));
    steps.push(() => (this.vm.holdShot(1), this.vm.holdShot(0))); // (the injector and its bottle)
    if (this.world?.ocean) steps.push(() => (this.vm.holdPlate(true), this.vm.holdPlate(false)));
    if (this.world?.arena) steps.push(warmPics);
    steps.push(() => {
      this.vm.setItem(0);
      this.vmItem = -1;
    });
    return steps;
  },

  // Sets the scenes up for the warm frame: one mesh of every static-world material, everything else that is
  // hidden or out of view shown, and every mesh that can cast a shadow at this quality casting one. Returns those
  // casters and the way back. The shadow passes draw the casters with depth materials three keeps to itself; it
  // only picks a program for one when the kind of mesh changes, by the sides and texture of the mesh that came by
  // just then, so here every caster makes it pick again (needsUpdate) and every combination play can meet exists.
  warmStage() {
    const set = this.warmSet;
    const undo = [];
    const casters = [];
    for (const o of set.userData.chars) o.traverse((m) => m.isSkinnedMesh && (m.castShadow = this.entities.charShadows));
    // vegetation that can cast at this quality (InstancedSet.update: within castDist, never the near tree LOD)
    const f = this.foliage;
    for (const s of [f.trees, f.bushes, f.rocks]) {
      if (!(s.castDist > 0)) continue;
      for (const lods of s.meshes) {
        lods.forEach((parts, l) => {
          if (lods.length > 1 && l === 0) return;
          for (const m of parts) {
            if (m.castShadow) continue;
            m.castShadow = true;
            undo.push(() => (m.castShadow = false));
          }
        });
      }
    }
    const show = (o) => {
      if (!o.visible) {
        o.visible = true;
        undo.push(() => (o.visible = false));
      }
      if (!(o.isMesh || o.isPoints || o.isLine || o.isSprite)) return;
      if (o.frustumCulled) {
        o.frustumCulled = false;
        undo.push(() => (o.frustumCulled = true));
      }
      if (o.castShadow) {
        casters.push(o);
        const own = Object.hasOwn(o, 'onBeforeShadow') && o.onBeforeShadow;
        o.onBeforeShadow = function (...a) {
          a[5].needsUpdate = true; // (the depth material this mesh is about to be drawn with)
          if (own) own.apply(this, a);
        };
        undo.push(() => (own ? (o.onBeforeShadow = own) : delete o.onBeforeShadow));
      }
    };
    // the static world: one mesh of each material will do (StaticWorld.update sets their visibility again), and
    // one of its shadow casters for each shadow side - they are what the shadow passes draw of it. Their group is
    // left as StaticWorld.setShadows has it: hidden when the quality has no shadows.
    const statics = this.staticWorld.group;
    const shade = this.staticWorld.casters;
    const mats = new Set();
    for (const m of [...statics.children, ...(shade.visible ? shade.children : [])]) {
      if (m === shade) continue;
      m.visible = !mats.has(m.material);
      mats.add(m.material);
      if (m.visible) show(m);
    }
    const showAll = (o) => {
      if (o === statics) return;
      show(o);
      for (const c of o.children) showAll(c);
    };
    showAll(this.scene);
    showAll(this.renderer.vmScene);
    return { casters, undo: () => undo.forEach((u) => u()) };
  },

  // One frame through the whole pipeline that is never seen (the frame loop draws the real one over it before the
  // browser presents), with one of everything in it and every post pass on: it uses each program once, so not
  // even a program's first use is left for play.
  warmFrame() {
    const R = this.renderer;
    this.camera.getWorldDirection(_v);
    this.warmSet.position.copy(this.camera.position).addScaledVector(_v, 6);
    const stage = this.warmStage();
    const fl = this.lights.flashlight;
    const flI = fl.intensity;
    fl.intensity = 1; // the beam pass only runs with the flashlight on, the sun shafts with the sun on screen
    R.render({ time: this.time, night: this.env.night, damage: 0, lowHealth: 0, infected: 0, dead: 0, exposure: this.env.exposure, rays: { ...this.env.rays, sunDir: _v, strength: 1 }, beam: { light: fl, density: 0.001 }, adaptRef: 0.1, dt: 0.016 }, true);
    R.adaptReset = true; // the eye adaptation does not start from this frame
    fl.intensity = flI;
    stage.undo();
  },

  // Ends a warm-up. If play has begun before it is done (a quick join, a new map or quality mid-game), the rest
  // happens here in one go, as it used to on the first frame.
  finishPrewarm() {
    const w = this.warm;
    const programs = this.renderer.renderer.info.programs;
    w.sync = true;
    while (!w.steps.next().done);
    const n = programs.length;
    const t = performance.now();
    this.warmFrame();
    this.scene.remove(this.warmSet);
    this.warm = null;
    console.log(`[client] shaders: ${programs.length} programs ${w.ready ? 'built' : 'built in one go (play had begun)'} ${(t - w.t0).toFixed(0)}ms after the world, warm frame ${(performance.now() - t).toFixed(0)}ms${programs.length > n ? `, which had to build ${programs.length - n} itself` : ''}`);
  },
};

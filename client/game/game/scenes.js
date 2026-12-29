// Game: what is behind the splash.
import { MenuTour } from '../menutour.js';

export const methods = {
  // (nothing takes the picture over in a match but the kill cam: game/killcam.js)
  updateCine() {
    return null;
  },
  endCine() {},

  // Behind the splash: a walk around the valley at eye level (menutour.js), or, in one with no road to walk, a slow
  // turn around the car
  updateMenu(dt) {
    if (!this.world) return;
    const cam = this.camera;
    if (this.tour?.world !== this.world) this.tour = new MenuTour(this.world, !this.tour);
    let cut = 0;
    const yard = this.world.front ? null : this.world.arena;
    if (yard) {
      // the yard: a slow way round it, from over its wall, looking down on the hull
      this.menuAngle += dt * 0.035;
      cam.position.set(Math.sin(this.menuAngle) * (yard.bomb ? 34 : 25), yard.level + (yard.bomb ? 19 : 7.5), Math.cos(this.menuAngle) * (yard.bomb ? 30 : 17)); // (the old town: from over its roofs)
      cam.lookAt(0, yard.level + 1.5, 0);
    } else if (this.tour.ready) cut = this.tour.update(dt, cam);
    else {
      this.menuAngle += dt * 0.04;
      const car = this.world.car;
      const gy = this.world.heightAt(car.x, car.z);
      cam.position.set(car.x + Math.sin(this.menuAngle) * 15, gy + 3.4, car.z + Math.cos(this.menuAngle) * 15);
      cam.lookAt(car.x, gy + 1.2, car.z);
    }
    this.ui.splash.setCut(cut);
    this.highlight.reset(); // (no outline left over from the game just left)
    const weather = this.weather.update(dt, null, this.time, cam.position);
    this.env.update(dt, yard ? 0.43 : 0.49, cam.position, this.time, weather);
    this.staticWorld.update(cam.position, this.env.fogVisibility + 40);
    this.parked?.update(cam, !!this.renderer.q.shadows);
    this.terrain?.userData.update?.(cam.position, this.env.fogVisibility + 40);
    this.bridge?.update(cam.position, this.env.fogVisibility + 40);
    this.foliage.update(cam.position, this.env.fogVisibility, this.time, weather, cam);
    this.lights.update(dt, this.time, cam.position, false, this.staticFires, [], this.env.night);
    this.power.update(dt, this.time, cam.position, this.env.night); // (no floodlight is left lit from the game before)
    this.entities.structs.update();
    this.effects.update(dt, cam, this.renderer.renderer.domElement.height);
    this.impacts.update(dt);
    this.atmosphere.update(dt, this.time, cam, this.env, false, this.world.heightAt, weather);
    this.weatherFx.update(dt, this.time, cam, weather, this.env, false, this.renderer.renderer.domElement.height);
    this.vm?.setVisible(false);
    // (the state is set before the engine is ready too, so it fetches intro.mp3 first and opens on the splash's mix)
    this.audio.setAmbience({ night: 0.6, horde: false, boss: false, danger: 0, lowHealth: 0, nearFire: 0, dead: false, menu: true });
    if (this.audio.ready) this.audio.setListener(cam.position.x, cam.position.y, cam.position.z, cam.rotation.y, 0);
    this.post = { time: this.time, night: this.env.night, damage: 0, lowHealth: 0, infected: 0, dead: 0, exposure: this.env.exposure, rays: this.env.rays };
  },
};

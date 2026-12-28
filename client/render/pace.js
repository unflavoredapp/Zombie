// Keeps the frame rate up: when it falls under what plays well, the scene is drawn at a lower resolution, a step at a time, and
// after that without its costliest effects (renderer.js setTrim); with room to spare for a while they come back. The HUD is not
// part of it and stays sharp. ("Keep it smooth" in the settings; the quality and the render scale chosen there are the most it draws)
//
// A step that does not help is taken back: then it is not the pixels that hold it up (the processor, a browser that is capped at 30),
// and a softer picture would be for nothing.
const WANT = 55, ROOM = 59; // frames a second: under the one it steps down, at the other it may step up
const STEPS = [1, 0.9, 0.8, 0.71, 0.63, 0.56];
const LOOK = 1; // s that are looked at at a time

export class Pace {
  constructor(renderer) {
    this.r = renderer;
    this.on = true;
    this.at = 0; // the step it is at: past the last of STEPS, setTrim(1), (2)
    this.rest();
    this.good = 0;
    this.shy = 4; // looks with room to spare before it tries a step up: longer each time that was too much
    this.hold = 0;
  }
  set(on) {
    this.on = on;
    if (!on) this.to(0);
    this.rest();
  }
  // nothing to measure (a menu, a map being built): the next look starts afresh
  rest() {
    this.t = this.n = 0;
    this.warm = 1.5;
    this.was = null;
  }
  to(k) {
    this.at = Math.max(0, Math.min(STEPS.length + 1, k));
    this.r.setTrim(Math.max(0, this.at - STEPS.length + 1));
    this.r.setAutoScale(STEPS[Math.min(this.at, STEPS.length - 1)]);
  }
  frame(dt) {
    if (!this.on || dt > 0.5) return;
    if (this.warm > 0) return void (this.warm -= dt);
    this.t += dt;
    this.n++;
    if (this.t < LOOK) return;
    const fps = this.n / this.t;
    this.t = this.n = 0;
    if (this.hold > 0) this.hold--;
    const was = this.was;
    this.was = null;
    if (was) {
      // did the last two steps down bring anything?
      if (fps < was.fps * 1.05 && was.n >= 2) {
        this.to(this.at - was.n);
        this.hold = 45;
        return;
      }
    }
    if (fps < WANT) {
      if (this.good < 0) this.shy = Math.min(120, this.shy * 2); // (it had only just stepped up)
      this.good = 0;
      if (this.hold || this.at > STEPS.length) return;
      const n = fps < 32 ? 2 : 1; // (far off: two at once)
      this.was = { fps: was && was.n < 2 ? was.fps : fps, n: (was && was.n < 2 ? was.n : 0) + n };
      this.to(this.at + n);
    } else if (fps >= ROOM && this.at > 0) {
      if (++this.good < this.shy) return;
      this.good = -3;
      this.to(this.at - 1);
    } else if (this.good < 0) this.good++;
    else this.good = 0;
  }
}

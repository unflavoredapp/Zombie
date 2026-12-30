// Escalators. A row of steps that comes out from under a comb, rises and goes in under another. It stands until somebody steps on, goes the way he means
// to go (up, if he comes from below), takes whoever is on it along, and stands again a while after the last of them is off. What it runs on can be broken:
// then it runs no more, and its steps come down where nothing holds them.
#pragma once
#include "../base/vec.h"
#include <vector>

struct BeltNow { float v = 0, gone = 0; i8 way = 0; bool dead = false; u32 lost = 0; };   // how it is at a moment: how fast it goes, how far it has gone, which stretches have nothing under them

struct Belt : BeltNow {
  // (a step from one to the next, how deep it is, the level stretch at either end, the bow after it, how steep, how fast, how long it goes on for nobody)
  static constexpr float STEP = 0.405f, DEEP = 0.40f, FLAT = 0.5f, BOW = 1.0f, TILT = PI / 6, PACE = 1.05f, WAITS = 7;
  static constexpr int PARTS = 12;    // stretches of it, each on a piece of its own
  vec3 foot;                          // where the steps come out: the middle of that comb, as high as the first of them
  float ry = 0, wide = 1.5f, rise = 3.9f;
  float len = 0, all = 0, run = 0;    // how far it goes over the ground; along the steps; the straight part of that
  float rest = 0;
  bool used = false;
  std::vector<u32> base;              // what each stretch stands on
  void lay() { run = (rise - 2 * BOW * (1 - std::cos(TILT))) / std::sin(TILT); all = 2 * FLAT + 2 * BOW * TILT + run; len = 2 * FLAT + 2 * BOW * std::sin(TILT) + run * std::cos(TILT); }
  // along the steps -> over the ground, up
  vec2 at(float u) const {
    const float a = BOW * TILT, s = std::sin(TILT), c = std::cos(TILT);
    if (u < FLAT) return {u, 0};
    u -= FLAT;
    if (u < a) return {FLAT + BOW * std::sin(u / BOW), BOW * (1 - std::cos(u / BOW))};
    u -= a;
    if (u < run) return {FLAT + BOW * s + u * c, BOW * (1 - c) + u * s};
    u -= run;
    if (u < a) { float q = TILT - u / BOW; return {len - FLAT - BOW * std::sin(q), rise - BOW * (1 - std::cos(q))}; }
    return {len - FLAT + (u - a), rise};
  }
  // how high its steps are there, taken all together
  float high(float x) const {
    const float s = std::sin(TILT), c = std::cos(TILT);
    if (x <= FLAT) return 0;
    if (x >= len - FLAT) return rise;
    if (x < FLAT + BOW * s) return BOW - std::sqrt(BOW * BOW - (x - FLAT) * (x - FLAT));
    float e = len - FLAT - x;
    if (e < BOW * s) return rise - BOW + std::sqrt(BOW * BOW - e * e);
    return BOW * (1 - c) + (x - FLAT - BOW * s) * s / c;
  }
  float steep(float x) const { return (high(x + 0.05f) - high(x - 0.05f)) * 10; }
  // (its own frame: across it, up from the foot, on the way up)
  vec3 dir() const { return {std::sin(ry), 0, std::cos(ry)}; }
  vec3 side() const { return {std::cos(ry), 0, -std::sin(ry)}; }
  vec3 in(vec3 p) const { vec3 d = p - foot; return {dot(d, side()), d.y, dot(d, dir())}; }
  vec3 out(vec3 l) const { return foot + side() * l.x + vec3(0, l.y, 0) + dir() * l.z; }
  int part(float x) const { return clampv((int)(x / len * PARTS), 0, PARTS - 1); }
  bool holds(float x) const { return !(lost >> part(x) & 1); }
  bool over(vec3 l, float r = 0) const { return std::fabs(l.x) < wide * 0.5f + r && l.z > -r && l.z < len + r; }
  // the k-th step from the foot: its front edge over the ground, how high it lies. False: it is under one of the combs
  int count() const { return (int)(all / STEP) + 2; }
  bool step(int k, float gone_, float& x, float& y) const {
    float u = (k - 1) * STEP + gone_;
    if (u > all) return false;
    x = u < 0 ? u : at(u).x;
    y = high(x + STEP * 0.5f * std::cos(TILT));
    return true;
  }
  void go(float dt, bool power = true);
};

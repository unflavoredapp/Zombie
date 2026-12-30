#include "phys.h"

void Belt::go(float dt, bool power) {
  if (dead || !power) way = dead ? way : 0, v = v > 0 ? std::max(0.0f, v - 4 * dt) : std::min(0.0f, v + 4 * dt);
  else {
    if (used) rest = WAITS; else if ((rest -= dt) <= 0) way = 0;
    float to = way * PACE;
    v = v < to ? std::min(to, v + 1.5f * dt) : std::max(to, v - 1.1f * dt);
  }
  used = false;
  gone += v * dt;
  while (gone >= STEP) gone -= STEP;
  while (gone < 0) gone += STEP;
}

// ---------------------------------------------------------------- those of a map
void PhysWorld::makeBelts() {
  belts.clear();
  for (auto& q : map->meta["arena"]["belts"].list()) {
    Belt b;
    b.foot = {q["x"].f(), q["y"].f(), q["z"].f()}; b.ry = q["ry"].f(0); b.wide = q["wide"].f(1.5f); b.rise = q["rise"].f(3.9f);
    b.lay();
    // what each stretch of it stands on: the highest thing under it
    std::vector<u32> list;
    for (int k = 0; k < Belt::PARTS; k++) {
      float x = (k + 0.5f) * b.len / Belt::PARTS;
      vec3 p = b.out({0, b.high(x), x});
      Box3 box;
      box.add(p); box.grow(0.05f); box.lo.y -= 0.9f;
      near(box, list);
      u32 best = NOBODY;
      float top = -1e9f;
      for (u32 i : list) { const Piece& e = pieces[i]; if (e.flags & (P_GHOST | P_PANE | P_PROP) || !(e.flags & P_SOLID) || e.box.hi.y > p.y + 0.02f || e.box.hi.y <= top) continue; vec3 c = e.mid - p; if (std::hypot(c.x, c.z) < 1.2f || e.flags & P_FIXED) top = e.box.hi.y, best = i; }
      b.base.push_back(best);
    }
    belts.push_back(std::move(b));
  }
}
// who is on it, and which way he means to go
void PhysWorld::rides(vec3 p) {
  for (auto& b : belts) {
    vec3 l = b.in(p);
    if (!b.over(l, 0.25f) || std::fabs(l.y - b.high(l.z)) > 0.7f) continue;
    if (!b.way) b.way = l.z < b.len * 0.5f ? 1 : -1;
    b.used = true;
  }
}
// how it takes along whoever stands there (nothing: he is on none)
vec3 PhysWorld::carried(vec3 p) const {
  for (auto& b : belts) {
    if (std::fabs(b.v) < 0.01f) continue;
    vec3 l = b.in(p);
    if (std::fabs(l.x) > b.wide * 0.5f || l.z < -0.35f || l.z > b.len + 0.35f || std::fabs(l.y - b.high(l.z)) > 0.35f || !b.holds(l.z)) continue;
    float s = b.steep(l.z);
    return b.dir() * (b.v / std::sqrt(1 + s * s));
  }
  return {0, 0, 0};
}
int PhysWorld::beltAt(vec3 p) const {
  for (int k = 0; k < (int)belts.size(); k++) { vec3 l = belts[k].in(p); if (belts[k].over(l) && std::fabs(l.y - belts[k].high(l.z)) < 0.3f) return k; }
  return -1;
}
float PhysWorld::beltGround(float x, float z, float lim, float h, u32* who) const {
  for (auto& b : belts) {
    vec3 l = b.in({x, 0, z});
    if (std::fabs(l.x) > b.wide * 0.5f + 0.12f || l.z < 0 || l.z > b.len || !b.holds(l.z)) continue;
    float t = b.foot.y + b.high(l.z);
    if (t > h && t <= lim) { h = t; if (who) *who = b.base[b.part(l.z)]; }
  }
  return h;
}
bool PhysWorld::beltRay(vec3 o, vec3 d, float far, float& t, vec3& n, u32& who) const {
  bool any = false;
  for (auto& b : belts) {
    vec3 a = b.in(o), q{dot(d, b.side()), d.y, dot(d, b.dir())};
    float t0 = 0, t1 = far;
    const float lo[3] = {-b.wide * 0.5f, -0.1f, 0}, hi[3] = {b.wide * 0.5f, b.rise + 0.05f, b.len}, A[3] = {a.x, a.y, a.z}, Q[3] = {q.x, q.y, q.z};
    for (int k = 0; k < 3; k++) {
      if (std::fabs(Q[k]) < 1e-7f) { if (A[k] < lo[k] || A[k] > hi[k]) t1 = -1; continue; }
      float u = (lo[k] - A[k]) / Q[k], v = (hi[k] - A[k]) / Q[k];
      t0 = std::max(t0, std::min(u, v)); t1 = std::min(t1, std::max(u, v));
    }
    if (t1 <= t0) continue;
    auto over = [&](float s) { return a.y + q.y * s - b.high(a.z + q.z * s); };
    float was = over(t0), wt = t0;
    if (was < 0) continue;
    for (int k = 1; k <= 14; k++) {
      float s = t0 + (t1 - t0) * k / 14, f = over(s);
      if (f < 0) {
        for (int j = 0; j < 12; j++) { float m = (wt + s) * 0.5f; if (over(m) < 0) s = m; else wt = m; }
        float x = a.z + q.z * s, c = b.steep(x), l = 1 / std::sqrt(1 + c * c);
        if (s < far && b.holds(x)) { far = t = s; n = vec3(0, l, 0) - b.dir() * (c * l); who = b.base[b.part(x)]; any = true; }
        break;
      }
      was = f; wt = s;
    }
  }
  return any;
}
// a moment of it: they go, and where what they run on has gone, so do they
void PhysWorld::beltsStep(float dt) {
  static const int step = matOf("belt_step");
  for (auto& b : belts) {
    for (int k = 0; k < Belt::PARTS; k++) {
      if (b.lost >> k & 1 || b.base[k] == NOBODY || pieces[b.base[k]].state == STANDS) continue;
      u32 by = pieces[b.base[k]].by;
      if (!b.dead) { b.dead = true; vec3 p = b.out({0, b.high(k * b.len / Belt::PARTS) + 0.2f, (k + 0.5f) * b.len / Belt::PARTS}); for (int i = 0; i < 3; i++) events.push_back({PhysEvent::SPARKS, Stuff::METAL, p + rng.inBall() * 0.5f, {0, 1, 0}, 1, 1}); }
      for (int i = 0; i < b.count(); i++) {
        float x, y;
        if (!b.step(i, b.gone, x, y) || x < 0 || b.part(x + 0.2f) != k) continue;
        Piece p;
        p.shape = prismOf(b.out({0, y - 0.1f, x + Belt::DEEP * 0.5f}), axisAngle({0, 1, 0}, b.ry), {b.wide * 0.49f, 0.09f, Belt::DEEP * 0.48f});
        p.flags = P_SOLID | P_SHARD; p.mat = (u16)step; p.stuff = Stuff::METAL; p.mass = 19; p.state = FALLS; p.by = by;
        std::vector<u32> one{add(std::move(p))};
        makeBody(one, vec3(rng.f(-0.6f, 0.6f), rng.f(-0.2f, 1.2f), rng.f(-0.6f, 0.6f)), rng.inBall() * 2.5f, by);
      }
      b.lost |= 1u << k;
      Box3 c;
      c.add(b.out({-b.wide * 0.5f, 0, k * b.len / Belt::PARTS})); c.add(b.out({b.wide * 0.5f, b.rise, (k + 1) * b.len / Belt::PARTS}));
      changed.push_back(c);
    }
    b.go(dt, power);
  }
}

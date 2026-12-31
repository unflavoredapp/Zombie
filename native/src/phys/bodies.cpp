// What falls: heavy bodies of one piece or a hundred, tumbling, striking the ground and each other, breaking up, and coming to rest.
#include "phys.h"
#include "../base/log.h"

#include <unordered_map>
static constexpr float FALL = 13.5f, SLOP = 0.008f;

struct Hold {
  int a, b;             // b -1: what stands
  vec3 n, t, u, ra, rb;
  float mn, mt, mu, pn = 0, pt = 0, pu = 0, gap, grip, bounce;
};
static mat3 boxInertia(float m, vec3 h) { mat3 i; i.c[0] = {m / 3 * (h.y * h.y + h.z * h.z), 0, 0}; i.c[1] = {0, m / 3 * (h.x * h.x + h.z * h.z), 0}; i.c[2] = {0, 0, m / 3 * (h.x * h.x + h.y * h.y)}; return i; }
static mat3 both(const mat3& a, const mat3& b) { mat3 r; for (int i = 0; i < 3; i++) r.c[i] = a.c[i] + b.c[i]; return r; }
static mat3 invert(const mat3& m) {
  vec3 a = m.c[0], b = m.c[1], c = m.c[2], r0 = cross(b, c), r1 = cross(c, a), r2 = cross(a, b);
  float d = dot(a, r0);
  if (std::fabs(d) < 1e-20f) return {};
  d = 1 / d;
  mat3 o;
  for (int i = 0; i < 3; i++) o.c[i] = {r0[i] * d, r1[i] * d, r2[i] * d};
  return o;
}

int PhysWorld::makeBody(const std::vector<u32>& list, vec3 v, vec3 w, u32 by) {
  Body B;
  for (u32 k : list) { Piece& p = pieces[k]; B.mass += p.mass; B.x += p.mid * p.mass; }
  B.mass = std::max(B.mass, 0.05f);
  B.x = B.x / B.mass;
  B.im = 1 / B.mass;
  mat3 I;
  I.c[0] = I.c[1] = I.c[2] = {0, 0, 0};
  u32 m = ++stamp;
  for (u32 k : list) pieces[k].mark = m;
  for (u32 k : list) {
    Piece& p = pieces[k];
    // cut loose from whatever does not come with it
    std::vector<u32> bs = p.bonds;
    for (u32 b : bs) { u32 o = bonds[b].a == k ? bonds[b].b : bonds[b].a; if (pieces[o].mark != m) { if (pieces[o].state == STANDS || pieces[o].state == LIES) { bare(o); shake(o); } cut(b); } }
    if (p.state == STANDS || p.state == LIES) { openUp(k); dirty(k); unplace(k); dropCols(k); if (p.state == LIES) lying--; }
    p.state = FALLS;
    if (p.flags & P_LAMP) dark(k);
    p.flags &= ~(P_GROUND | P_HUNG);
    p.by = by;
    p.shape.pos -= B.x;
    p.mid -= B.x;
    Obb o = obbOf(p.shape);
    B.obb.push_back(o);
    B.pieces.push_back(k);
    vec3 h = vmax(o.h, vec3(0.01f));
    mat3 L = o.m * boxInertia(p.mass, h) * transpose(o.m);
    vec3 r = p.mid;
    float rr = dot(r, r);
    mat3 P;
    for (int i = 0; i < 3; i++) for (int j = 0; j < 3; j++) P.c[i][j] = p.mass * ((i == j ? rr : 0) - r[i] * r[j]);
    I = both(I, both(L, P));
    for (int c = 0; c < 8; c++) B.radius = std::max(B.radius, length(o.c + o.m * vec3(c & 1 ? h.x : -h.x, c & 2 ? h.y : -h.y, c & 4 ? h.z : -h.z)));
  }
  B.iLocal = invert(I);
  B.v = v; B.w = w; B.last = B.x; B.by = by; B.id = ++bodyIds; B.alive = true;
  int at = -1;
  for (int i = 0; i < (int)bodies.size(); i++) if (!bodies[i].alive) { at = i; break; }
  if (at < 0) { at = (int)bodies.size(); bodies.push_back({}); }
  bodies[at] = std::move(B);
  for (u32 k : list) pieces[k].body = at;
  Body& b = bodies[at];
  b.box = Box3();
  for (auto& o : b.obb) { vec3 e = vabs(o.m.c[0]) * o.h.x + vabs(o.m.c[1]) * o.h.y + vabs(o.m.c[2]) * o.h.z; b.box.add(b.x + o.c - e); b.box.add(b.x + o.c + e); }
  freshBodies.push_back((u32)at);
  return at;
}
void PhysWorld::endBody(int k) { bodies[k].alive = false; endedBodies.push_back(bodies[k].id); }
static void toWorld(Piece& p, const Body& B, const mat3& R) {
  p.shape.pos = B.x + R * p.shape.pos;
  p.shape.m = R * p.shape.m;
  p.box = p.shape.bounds();
  p.mid = p.shape.middle();
}
// it lies still: part of the world again, for whoever stands on it or hides behind it
void PhysWorld::restBody(int k) {
  Body& B = bodies[k];
  mat3 R = toMat3(B.q);
  std::vector<u32> list = B.pieces;
  for (u32 i : list) {
    Piece& p = pieces[i];
    toWorld(p, B, R);
    p.state = LIES;
    p.turns++;
    p.body = -1;
    p.cell = cellAt(p.mid);
    p.flags |= P_BARE;
    vec3 h = obbOf(p.shape).h;
    float big = maxOf(h) * 2, vol = p.shape.volume();
    if (big > 0.55f && vol > 0.02f && !(p.flags & P_SKIN && p.part == NOBODY)) p.flags |= P_SOLID; else p.flags &= ~P_SOLID;
    if (p.box.lo.y < map->groundAt(p.mid.x, p.mid.z) + 0.09f) p.flags |= P_GROUND;
    place(i);
    if (p.flags & P_SOLID) addCols(i);
    dirty(i);
    lying++;
  }
  // what it has come to lie on holds it now
  std::vector<u32> by;
  for (u32 i : list) {
    Box3 b = pieces[i].box;
    b.grow(0.05f);
    near(b, by);
    Obb o = obbOf(pieces[i].shape);
    bool held = pieces[i].flags & P_GROUND;
    for (u32 j : by) {
      if (j == i || pieces[j].flags & (P_GHOST | P_PANE)) continue;
      bool has = false;
      for (u32 q : pieces[i].bonds) has |= bonds[q].a == j || bonds[q].b == j;
      if (has) { held = true; continue; }
      float area;
      vec3 at, n;
      if (sharedPatch(o, obbOf(pieces[j].shape), 0.045f, area, at, n)) { u32 q = bond(i, j, at, n, std::max(area, 0.004f)); bonds[q].strong = 4000; if (at.y < pieces[i].mid.y + 0.05f) held = true; }
    }
    if (!held && list.size() == 1) pieces[i].flags |= P_GROUND;  // (it hangs on some corner this does not see: let it)
  }
  laid.push_back({B.id, B.x, B.q, 0.24f});
  endBody(k);
  // (rubble does not pile up for ever: the oldest of the small stuff sinks away)
  if (lying > 700) {
    int n = 0;
    for (u32 i = 0; i < pieces.size() && n < 60; i++) if (pieces[i].state == LIES && !(pieces[i].flags & P_SOLID)) { take(i); n++; }
    for (u32 i = 0; i < pieces.size() && n < 30; i++) if (pieces[i].state == LIES && pieces[i].shape.volume() < 0.1f) { take(i); n++; }
  }
}
// it has struck something hard: what bonds are nearest the blow go, and it is several
void PhysWorld::splitBody(int k) {
  Body B = bodies[k];
  mat3 R = toMat3(B.q);
  std::vector<u32> list = B.pieces;
  int n = (int)list.size(), parts = clampv(n / 3 + 1, 2, 14);
  if (B.jolt > 9) parts = std::min(n, parts * 2);
  std::vector<int> of(n, -1);
  std::vector<int> seeds;
  std::vector<u32> back;
  // seeds: the first where the blow fell, the rest as far from one another as can be
  auto mid = [&](int i) { return pieces[list[i]].mid; };
  vec3 hit = mulT(R, B.joltAt - B.x);
  int s0 = 0;
  float best = 1e30f;
  for (int i = 0; i < n; i++) { float d = length2(mid(i) - hit); if (d < best) { best = d; s0 = i; } }
  seeds.push_back(s0);
  while ((int)seeds.size() < parts) {
    float far = -1;
    int pick = 0;
    for (int i = 0; i < n; i++) { float d = 1e30f; for (int s : seeds) d = std::min(d, length2(mid(i) - mid(s))); d *= rng.f(0.6f, 1); if (d > far) { far = d; pick = i; } }
    seeds.push_back(pick);
  }
  for (int i = 0; i < n; i++) { float b = 1e30f; for (int s = 0; s < (int)seeds.size(); s++) { float d = length2(mid(i) - mid(seeds[s])); if (d < b) { b = d; of[i] = s; } } }
  std::unordered_map<u32, int> where;
  for (int i = 0; i < n; i++) where[list[i]] = i;
  endBody(k);
  for (u32 i : list) toWorld(pieces[i], B, R);
  // (each lot only as far as its own bonds reach)
  std::vector<u8> done(n, 0);
  for (int i = 0; i < n; i++) for (u32 b : std::vector<u32>(pieces[list[i]].bonds)) { auto o = where.find(bonds[b].a == list[i] ? bonds[b].b : bonds[b].a); if (o == where.end() || of[o->second] != of[i]) cut(b); }
  for (int i = 0; i < n; i++) {
    if (done[i]) continue;
    std::vector<u32> lot{list[i]};
    done[i] = 1;
    for (size_t j = 0; j < lot.size(); j++) for (u32 b : pieces[lot[j]].bonds) { auto o = where.find(bonds[b].a == lot[j] ? bonds[b].b : bonds[b].a); if (o != where.end() && !done[o->second]) { done[o->second] = 1; lot.push_back(o->first); } }
    float m = 0;
    vec3 c;
    for (u32 q : lot) { m += pieces[q].mass; c += pieces[q].mid * pieces[q].mass; }
    c = c / std::max(m, 1e-6f);
    if (m < 0.8f) { events.push_back({PhysEvent::CHIPS, pieces[lot[0]].stuff, c, {0, 1, 0}, 0.1f, 2}); for (u32 q : lot) { pieces[q].state = FALLS; pieces[q].bonds.clear(); pieces[q].state = GONE; } continue; }
    vec3 r = c - B.x, v = B.v + cross(B.w, r);
    bodies[makeBody(lot, v + rng.inBall() * std::min(1.6f, B.jolt * 0.16f), B.w * 0.6f + rng.inBall() * std::min(2.0f, B.jolt * 0.2f), B.by)].kin = B.kin;
  }
  events.push_back({PhysEvent::DUST, pieces[list[0]].stuff, B.joltAt, {0, 1, 0}, clampv(std::cbrt(B.mass / 900), 0.4f, 3.2f), 1.4f});
  events.push_back({PhysEvent::CHIPS, pieces[list[0]].stuff, B.joltAt, {0, 1, 0}, clampv(std::cbrt(B.mass / 900), 0.3f, 2.0f), clampv(B.mass / 60, 4.0f, 40.0f)});
}

// how hard something comes down on whoever is there (v: how fast he goes himself): on his head and shoulders, out of the air, faster than he falls with it; or it
// is thrown at him and flies. What gives under his feet as he climbs over it, what slides, what he shoves aside: that is nothing
float PhysWorld::crushed(vec3 p, vec3 v_, float r, float h, u32& by, u32& what) const {
  float worst = 0;
  const float neck = p.y + h * 0.62f;
  for (auto& B : bodies) {
    if (!B.alive || B.asleep || B.mass < 6) continue;
    // (it has to be going itself: whoever runs into something that lies there or rolls has not been hit by it)
    const float down = v_.y - B.v.y, along = std::hypot(B.v.x - v_.x, B.v.z - v_.z);
    const bool falls = down > 3.4f && B.v.y < -3.4f, flies = along > 8.0f && std::hypot(B.v.x, B.v.z) > 7.5f;
    const float v = falls ? std::max(down, flies ? along : 0.0f) : along;
    if (!(falls || flies) || !(p.x > B.box.lo.x - r && p.x < B.box.hi.x + r && p.z > B.box.lo.z - r && p.z < B.box.hi.z + r && p.y < B.box.hi.y && p.y + h > B.box.lo.y)) continue;
    mat3 R = toMat3(B.q);
    vec3 m{p.x, p.y + h * 0.5f, p.z}, l = mulT(R, m - B.x);
    for (size_t i = 0; i < B.obb.size(); i++) {
      const Obb& o = B.obb[i];
      vec3 q = mulT(o.m, l - o.c), e{std::fabs(q.x) - o.h.x, std::fabs(q.y) - o.h.y, std::fabs(q.z) - o.h.z};
      if (e.x > r + 0.05f || e.z > r + 0.05f || e.y > h * 0.5f || maxOf(e) > h * 0.5f) continue;
      // (where it touches him: nothing that comes at him from below his neck has come down on him; and nothing flies at him that goes the other way)
      const vec3 top{p.x, p.y + h, p.z}, c = B.x + R * (o.c + o.m * [&] { vec3 k = mulT(o.m, mulT(R, top - B.x) - o.c); return vec3(clampv(k.x, -o.h.x, o.h.x), clampv(k.y, -o.h.y, o.h.y), clampv(k.z, -o.h.z, o.h.z)); }());
      const bool onHead = falls && c.y > neck && std::hypot(c.x - p.x, c.z - p.z) < r + 0.06f, atHim = flies && (m.x - B.x.x) * (B.v.x - v_.x) + (m.z - B.x.z) * (B.v.z - v_.z) > 0;
      if (!onHead && !atHim) continue;
      // (and only what of it is over him has its weight on him: of a long thin strip that is next to nothing)
      const float part = std::min(1.0f, 0.4f / std::max(0.01f, o.h.x)) * std::min(1.0f, 0.4f / std::max(0.01f, o.h.y)) * std::min(1.0f, 0.4f / std::max(0.01f, o.h.z)) / (float)std::max<size_t>(1, B.obb.size());
      float hard = std::min(B.mass * std::min(1.0f, part * 1.6f), 700.0f) * v / 80;
      if (hard > worst) { worst = hard; by = B.by; what = B.id; }
      break;
    }
  }
  return worst;
}

void PhysWorld::step(float dt) {
  now_ += dt;
  for (size_t c = 0; c < cars.size(); c++) { Car& q = cars[c]; if (q.gone) q.since += dt; else if (q.burns > 0 && (q.burns -= dt) <= 0) wreck((int)c, q.at + vec3(0, 0.2f, 0), 1.0f, q.by); }
  for (auto& f : felled) if (f.t < 6) {
    const float was = f.t;
    f.t += dt;
    // (it is down)
    if (was < 2.25f && f.t >= 2.25f) {
      const float size = map->trees[(size_t)f.tree * 6 + 3];
      vec3 q = f.at + f.way * (5 * size);
      q.y = map->groundAt(q.x, q.z) + 0.3f;
      events.push_back({PhysEvent::THUD, Stuff::WOOD, q, {0, 1, 0}, 2, 900 * size});
      events.push_back({PhysEvent::CHIPS, Stuff::LEAF, q + vec3(0, 0.5f, 0), {0, 1, 0}, 1.6f * size, 26});
      events.push_back({PhysEvent::DUST, Stuff::EARTH, q, {0, 1, 0}, 2.2f * size, 0.8f});
    }
  }
  settleWait -= dt;
  for (size_t i = 0; i < laid.size();) { if ((laid[i].t -= dt) <= 0) { laid[i] = laid.back(); laid.pop_back(); } else i++; }
  if (!shaken.empty() && settleWait <= 0) { support(false); settleWait = 0.07f; }
  if (!belts.empty()) beltsStep(dt);
  flood.step(*this, dt);
  bodiesStep(dt);
}

void PhysWorld::bodiesStep(float dt) {
  static thread_local std::vector<Hold> H;
  static thread_local std::vector<int> live;
  H.clear();
  live.clear();
  for (int i = 0; i < (int)bodies.size(); i++) if (bodies[i].alive) live.push_back(i);
  if (live.empty()) return;
  // ---- where they are, and what pulls at them
  for (int i : live) {
    Body& B = bodies[i];
    B.last = B.x; B.lastQ = B.q;
    B.age += dt;
    B.jolt = 0;
    if (B.asleep) continue;
    B.v.y -= FALL * dt;
    B.v *= 1 - 0.12f * dt; B.w *= 1 - 0.7f * dt;
    float wl = length(B.w);
    if (wl > 18) B.w *= 18 / wl;
    mat3 R = toMat3(B.q);
    B.iWorld = R * B.iLocal * transpose(R);
    B.box = Box3();
    for (auto& o : B.obb) { mat3 M = R * o.m; vec3 e = vabs(M.c[0]) * o.h.x + vabs(M.c[1]) * o.h.y + vabs(M.c[2]) * o.h.z, c = B.x + R * o.c; B.box.add(c - e); B.box.add(c + e); }
  }
  auto put = [&](int a, int b, vec3 at, vec3 n, float deep, float grip, float bounce) {
    // n: from a into b
    if (H.size() > 6000) return;
    Hold h;
    Body& A = bodies[a];
    h.a = a; h.b = b; h.n = n;
    basisOf(n, h.t, h.u);
    h.ra = at - A.x;
    h.rb = b >= 0 ? at - bodies[b].x : vec3();
    auto mass = [&](vec3 d) {
      float k = A.im + dot(cross(A.iWorld * cross(h.ra, d), h.ra), d);
      if (b >= 0) { Body& C = bodies[b]; k += C.im + dot(cross(C.iWorld * cross(h.rb, d), h.rb), d); }
      return 1 / std::max(k, 1e-9f);
    };
    h.mn = mass(h.n); h.mt = mass(h.t); h.mu = mass(h.u);
    h.gap = -deep; h.grip = grip;
    vec3 v = A.v + cross(A.w, h.ra);
    if (b >= 0) v -= bodies[b].v + cross(bodies[b].w, h.rb);
    float vn = dot(v, n);
    h.bounce = vn > 1.6f ? vn * bounce : 0;
    H.push_back(h);
  };
  static thread_local std::vector<u32> list;
  struct Smash { u32 k; vec3 dir, at; u32 by; };
  static thread_local std::vector<Smash> smash;
  smash.clear();
  for (int i : live) {
    Body& B = bodies[i];
    if (B.asleep) continue;
    mat3 R = toMat3(B.q);
    float reach = 0.03f + length(B.v) * dt;
    // (a great lump touches with its outermost pieces)
    size_t n = B.obb.size(), step = 1;
    static thread_local std::vector<std::pair<float, u32>> outer;
    outer.clear();
    for (size_t k = 0; k < n; k++) outer.push_back({-length2(B.obb[k].c) - (B.obb[k].c.y < 0 ? 0.0f : 0.0f), (u32)k});
    if (n > 40) std::partial_sort(outer.begin(), outer.begin() + 40, outer.end());
    size_t lim = std::min<size_t>(n, 40);
    size_t from = H.size();
    for (size_t kk = 0; kk < lim; kk += step) {
      const Obb& l = B.obb[outer[kk].second];
      Obb o{B.x + R * l.c, R * l.m, l.h};
      vec3 e = vabs(o.m.c[0]) * o.h.x + vabs(o.m.c[1]) * o.h.y + vabs(o.m.c[2]) * o.h.z;
      Box3 bx;
      bx.add(o.c - e); bx.add(o.c + e); bx.grow(reach);
      near(bx, list);
      for (u32 j : list) {
        const Piece& p = pieces[j];
        if (!(p.flags & P_SOLID) && !(p.state == LIES && p.mass > 15)) continue;
        Contact c;
        if (!touch(o, obbOf(p.shape), reach, c)) continue;
        // (glass does not hold what comes at it: it breaks, and that goes on)
        if (p.flags & P_PANE && !tankGlass(p.mat) && B.mass > 0.8f && length2(B.v) > 1.0f) { smash.push_back({j, normalize(B.v), c.count ? c.p[0].at : p.mid, B.by}); continue; }
        for (int q = 0; q < c.count; q++) put(i, -1, c.p[q].at, c.n, c.p[q].deep, 0.62f, 0.12f);
      }
      // the earth
      for (int c = 0; c < 8; c++) {
        vec3 w = o.c + o.m * vec3(c & 1 ? o.h.x : -o.h.x, c & 2 ? o.h.y : -o.h.y, c & 4 ? o.h.z : -o.h.z);
        float d = map->groundAt(w.x, w.z) - w.y;
        if (d > -reach) put(i, -1, w, -map->groundNormal(w.x, w.z), d, 0.7f, 0.1f);
      }
      if (H.size() - from > 160) break;
    }
  }
  for (auto& s : smash) if (pieces[s.k].state == STANDS) { pane(s.k, s.dir, s.by, &s.at); for (int i : live) if (bodies[i].by == s.by && bodies[i].box.holds(s.at)) bodies[i].v *= 0.94f; }
  // each other
  std::sort(live.begin(), live.end(), [&](int a, int b) { return bodies[a].box.lo.x < bodies[b].box.lo.x; });
  for (size_t p = 0; p < live.size(); p++) {
    Body& A = bodies[live[p]];
    for (size_t q = p + 1; q < live.size(); q++) {
      Body& C = bodies[live[q]];
      if (C.box.lo.x > A.box.hi.x + 0.04f) break;
      if ((A.asleep && C.asleep) || !A.box.meets(C.box)) continue;
      if (A.mass < 4 && C.mass < 4) continue;  // (small stuff takes no notice of small stuff)
      if (A.kin >= 0 && A.kin == C.kin && std::min(A.age, C.age) < 0.5f) continue;
      mat3 RA = toMat3(A.q), RC = toMat3(C.q);
      int got = 0;
      for (size_t i = 0; i < A.obb.size() && got < 24; i++) {
        Obb a{A.x + RA * A.obb[i].c, RA * A.obb[i].m, A.obb[i].h};
        vec3 ea = vabs(a.m.c[0]) * a.h.x + vabs(a.m.c[1]) * a.h.y + vabs(a.m.c[2]) * a.h.z;
        Box3 ba;
        ba.add(a.c - ea); ba.add(a.c + ea);
        if (!ba.meets(C.box)) continue;
        for (size_t j = 0; j < C.obb.size() && got < 24; j++) {
          Obb c{C.x + RC * C.obb[j].c, RC * C.obb[j].m, C.obb[j].h};
          if (length2(c.c - a.c) > sq(length(c.h) + length(a.h) + 0.05f)) continue;
          Contact k;
          if (!touch(a, c, 0.02f, k)) continue;
          if (A.asleep) { A.asleep = false; A.still = 0; }
          if (C.asleep && (length2(A.v) > 1 || A.mass > C.mass * 2)) { C.asleep = false; C.still = 0; }
          for (int s = 0; s < k.count; s++) { put(live[p], live[q], k.p[s].at, k.n, k.p[s].deep, 0.55f, 0.08f); got++; }
        }
      }
    }
  }
  // ---- until nothing runs into anything
  int turns = H.size() > 2500 ? 5 : 9;
  auto shove = [&](Hold& h, vec3 J) {
    Body& A = bodies[h.a];
    A.v -= J * A.im; A.w -= A.iWorld * cross(h.ra, J);
    if (h.b >= 0) { Body& C = bodies[h.b]; if (!C.asleep) { C.v += J * C.im; C.w += C.iWorld * cross(h.rb, J); } }
  };
  auto speed = [&](Hold& h) { Body& A = bodies[h.a]; vec3 v = A.v + cross(A.w, h.ra); if (h.b >= 0) { Body& C = bodies[h.b]; v -= C.v + cross(C.w, h.rb); } return v; };
  for (int it = 0; it < turns; it++) for (auto& h : H) {
    if (bodies[h.a].asleep) continue;
    vec3 v = speed(h);
    float lim = h.grip * h.pn, a = clampv(h.pt + dot(v, h.t) * h.mt, -lim, lim), b = clampv(h.pu + dot(v, h.u) * h.mu, -lim, lim);
    shove(h, h.t * (a - h.pt) + h.u * (b - h.pu));
    h.pt = a; h.pu = b;
    v = speed(h);
    float vn = dot(v, h.n), bias = h.gap > 0 ? -h.gap / dt : std::min(2.4f, 0.16f / dt * std::max(0.0f, -h.gap - SLOP));
    float p = std::max(0.0f, h.pn + (vn + std::max(bias, h.gap > 0 ? bias : h.bounce)) * h.mn);
    shove(h, h.n * (p - h.pn));
    h.pn = p;
  }
  for (auto& h : H) {
    Body& A = bodies[h.a];
    float j = h.pn * A.im;
    if (j > A.jolt) { A.jolt = j; A.joltAt = A.x + h.ra; }
    if (h.b >= 0) { Body& C = bodies[h.b]; float k = h.pn * C.im; if (k > C.jolt) { C.jolt = k; C.joltAt = C.x + h.rb; } }
  }
  std::vector<int> split, rest, crack;
  for (int i : live) {
    Body& B = bodies[i];
    if (B.asleep) continue;
    B.x += B.v * dt;
    quat w{B.w.x * 0.5f * dt, B.w.y * 0.5f * dt, B.w.z * 0.5f * dt, 0}, d = w * B.q;
    B.q = normalize(quat{B.q.x + d.x, B.q.y + d.y, B.q.z + d.z, B.q.w + d.w});
    if (B.jolt > 1.8f && B.mass > 3) events.push_back({PhysEvent::THUD, pieces[B.pieces[0]].stuff, B.joltAt, {0, 1, 0}, std::cbrt(B.mass / 1000), B.jolt});
    if (B.pieces.size() > 1 && B.jolt > (B.kin >= 0 ? 7.0f : 2.4f)) { split.push_back(i); continue; }
    if (B.pieces.size() == 1 && B.jolt > 2.8f && B.mass > 420) { const Piece& p = pieces[B.pieces[0]]; if (p.stuff != Stuff::METAL && p.stuff != Stuff::TIN && p.stuff != Stuff::ROCK && !(p.flags & P_PROP) && p.shape.area() > 1.2f) { crack.push_back(i); continue; } }
    float slow = length2(B.v) + length2(B.w) * std::min(1.0f, B.radius * B.radius);
    // (one that only trembles where it is wedged gets nowhere either: it lies as well)
    if ((B.refT += dt) > 0.8f) { if (length2(B.x - B.ref) < 0.014f && std::fabs(dot(B.q, B.refQ)) > 0.9985f) B.still += 0.5f; B.ref = B.x; B.refQ = B.q; B.refT = 0; }
    else B.still = slow < 0.05f ? B.still + dt : slow < 0.2f ? B.still + dt * 0.3f : B.refT > 0.1f ? 0 : B.still;
    if (B.still > 0.45f || (B.age > 14 && slow < 1) || B.age > 30) rest.push_back(i);
    if (B.x.y < -80) { for (u32 k : B.pieces) { pieces[k].state = GONE; for (u32 b : std::vector<u32>(pieces[k].bonds)) cut(b); } endBody(i); }
  }
  for (int i : split) splitBody(i);
  // (a slab in one piece does not stay in one where it strikes)
  for (int i : crack) {
    Body B = bodies[i];
    u32 k = B.pieces[0];
    endBody(i);
    toWorld(pieces[k], B, toMat3(B.q));
    pieces[k].state = LIES; pieces[k].body = -1;
    place(k);
    breakAt(k, B.joltAt, 1e3f, B.joltAt + vec3(0, -0.6f, 0), std::min(2.6f, B.jolt * 0.35f), B.by);
  }
  for (int i : rest) if (bodies[i].alive) restBody(i);
}

// Breaking things, and finding out what still stands afterwards.
#include "phys.h"
#include "../base/log.h"
#include <queue>

static constexpr float G = 9.81f, FAR = 1e9f;

static float sq2(float v) { return v * v; }
static float distTo(const Obb& b, vec3 p, vec3* at = nullptr) {
  vec3 l = mulT(b.m, p - b.c), q{clampv(l.x, -b.h.x, b.h.x), clampv(l.y, -b.h.y, b.h.y), clampv(l.z, -b.h.z, b.h.z)};
  if (at) *at = b.c + b.m * q;
  return length(l - q);
}

std::vector<CarKind> carKinds;

// ---------------------------------------------------------------- cars
void PhysWorld::wreck(int c, vec3 from, float power, u32 by) {
  Car& q = cars[c];
  if (q.gone || q.kind < 0 || carKinds[q.kind].parts.empty()) return;
  q.gone = true; q.by = by; q.burns = -1; q.since = 0;
  for (u32 k : q.solid) take(k);
  static const int iron = matOf("steel");
  const quat r = axisAngle({0, 1, 0}, q.ry);
  const vec3 mid = q.at + vec3(0, 0.6f, 0), side = rotate(r, {1, 0, 0}), ahead = rotate(r, {0, 0, -1});
  vec3 away = vec3(mid.x - from.x, 0, mid.z - from.z);
  away = length2(away) > 0.01f ? normalize(away) : side;
  const float k = clampv(power, 0.8f, 1.7f), along = dot(from - mid, ahead);
  std::vector<u32> hull;
  for (auto& a : carKinds[q.kind].parts) {
    Piece p;
    vec3 ce = a.box.mid();
    p.shape = prismOf(q.at + rotate(r, ce), r, vmax(a.box.half() * 0.92f, vec3(0.045f)));
    p.flags = P_PROP | P_CAR | P_SOLID; p.mat = (u16)iron; p.stuff = Stuff::METAL; p.mass = a.mass; p.state = FALLS; p.by = by;
    u32 id = add(std::move(p));
    q.bits.push_back(id);
    if (a.name == "front" || a.name == "cabin") { hull.push_back(id); continue; }
    // (each the way it is hung: the bonnet straight up, doors out to their side, wheels low and far)
    float s = ce.x > 0 ? 1.0f : -1.0f;
    vec3 d;
    float v = 6;
    if (a.name.compare(0, 5, "wheel") == 0) { d = side * s * 1.0f + ahead * (ce.z < 0 ? 0.5f : -0.5f) + vec3(0, 0.45f, 0); v = rng.f(5, 8.5f); }
    else if (a.name.compare(0, 4, "door") == 0) { d = side * s * 1.0f + vec3(0, rng.f(0.35f, 0.8f), 0) + rng.inBall() * 0.25f; v = rng.f(6, 9.5f); }
    else if (a.name == "hood") { d = vec3(0, 1, 0) + ahead * rng.f(-0.25f, 0.3f) + side * rng.f(-0.25f, 0.25f); v = rng.f(8.5f, 11); }
    else if (a.name == "boot") { d = vec3(0, 1, 0) - ahead * rng.f(0.2f, 0.5f) + side * rng.f(-0.2f, 0.2f); v = rng.f(7, 9.5f); }
    else if (a.name == "roof") { d = vec3(0, 1, 0) + rng.inBall() * 0.4f; v = rng.f(6, 8.5f); }
    else if (a.name == "nose") { d = ahead + vec3(0, 0.6f, 0) + rng.inBall() * 0.3f; v = rng.f(6, 9); }
    else { d = -ahead + vec3(0, 0.6f, 0) + rng.inBall() * 0.3f; v = rng.f(6, 9); }
    std::vector<u32> one{id};
    bodies[makeBody(one, normalize(normalize(d) + away * 0.3f) * (v * std::sqrt(k)), rng.onBall() * rng.f(4, 13), by)].kin = c;
  }
  // its body: in one, or torn in two where the engine meets the cabin
  if (hull.size() == 2) {
    bool torn = (along > -1.2f && along < 1.6f && k > 0.95f) || rng.chance(0.35f);
    if (!torn) { bond(hull[0], hull[1], (pieces[hull[0]].mid + pieces[hull[1]].mid) * 0.5f, ahead, 1.0f); bodies[makeBody(hull, vec3(0, 3.6f, 0) * k + away * (1.2f * k), cross(vec3(0, 1, 0), away) * rng.f(0.5f, 1.3f) + rng.inBall() * 0.4f, by)].kin = c; }
    else for (int i = 0; i < 2; i++) {
      std::vector<u32> one{hull[i]};
      float s = pieces[hull[i]].mass < 400 ? 1.0f : -1.0f;
      bodies[makeBody(one, vec3(0, (s > 0 ? 4.6f : 3.2f) * k, 0) + ahead * (s * (s > 0 ? 2.8f : 1.5f)) + away * (0.8f * k), side * (s * rng.f(0.7f, 1.8f)) + rng.inBall() * 0.7f, by)].kin = c;
    }
  } else for (u32 id : hull) { std::vector<u32> one{id}; bodies[makeBody(one, {0, 3.4f * k, 0}, rng.inBall() * 0.8f, by)].kin = c; }
  for (int i = 0; i < 4; i++) events.push_back({PhysEvent::PANE, Stuff::GLASS, mid + rotate(r, {i & 1 ? 0.7f : -0.7f, 0.5f, i & 2 ? 0.6f : -0.9f}), normalize(side * (i & 1 ? 1.0f : -1.0f) + vec3(0, 0.4f, 0)), 0.8f, 0.6f});
  for (int i = 0; i < 3; i++) events.push_back({PhysEvent::SPARKS, Stuff::METAL, mid + rng.inBall() * 0.8f, {0, 1, 0}, 1, 1});
  wrecks.push_back({c, mid, by});
}

// ---------------------------------------------------------------- breaking
void PhysWorld::blast(vec3 at, float radius, float power, u32 by) {
  Box3 b;
  b.add(at);
  b.grow(radius * 3);
  std::vector<u32> list;
  near(b, list);
  struct Near { float d; u32 k; };
  std::vector<Near> hit;
  for (u32 k : list) {
    const Piece& p = pieces[k];
    if (p.flags & (P_FIXED | P_GHOST)) continue;
    float d = distTo(obbOf(p.shape), at);
    if (p.flags & P_PANE) { if (d < radius * 2.8f) hit.push_back({d, k}); }
    else if (p.flags & P_LAMP && d < radius * 1.9f && d >= radius) { lampHit(k, p.mid, normalize(p.mid - at), 1e3f, by); continue; }
    else if (p.flags & P_PROP) { if (d < radius * 1.6f) hit.push_back({d, k}); }
    else if (d < radius * (shock > 2 ? 2.0f : 1.6f)) hit.push_back({d, k});
  }
  std::sort(hit.begin(), hit.end(), [](const Near& a, const Near& c) { return a.d < c.d; });
  for (size_t c = 0; c < cars.size(); c++) {
    Car& q = cars[c];
    if (q.gone) continue;
    float d = 1e9f;
    for (u32 k : q.solid) d = std::min(d, distTo(obbOf(pieces[k].shape), at));
    if (d < radius * 1.2f) wreck((int)c, at, power, by);
    else if (d < radius * 2.2f) { q.hp -= 90 * (1 - (d - radius * 1.2f) / radius) * power; q.by = by; if (q.hp <= 0 && q.burns < 0) q.burns = rng.f(1.2f, 2.6f); }
  }
  int walls = 0, cracked = 0;
  for (auto& h : hit) {
    Piece& p = pieces[h.k];
    if (p.state == GONE || p.state == FALLS) continue;
    if (p.flags & P_PANE) { pane(h.k, normalize(p.mid - at), by); continue; }
    if (p.flags & P_PROP) { propHit(h.k, at, power * sat(1.25f - h.d / (radius * 1.6f)), by); continue; }
    float reach = radius * clampv(0.85f / (0.3f + stuffDef(p.stuff).tough), 0.22f, 1.55f);
    if (h.d >= reach) {
      // (not broken yet, but cracked right through: the next one brings it down)
      if (shock > 2 && h.d < reach * 1.9f && cracked < 4 && !(p.flags & (P_SHARD | P_SKIN)) && p.shape.hi - p.shape.lo > 0.05f && p.shape.area() > 2 && p.shape.area() < 40 && (p.stuff == Stuff::PLASTER || p.stuff == Stuff::CONCRETE || p.stuff == Stuff::BRICK)) { cracked++; vec3 c; distTo(obbOf(p.shape), at, &c); breakAt(h.k, c, 1.1f, at, 0, by, true); }
      continue;
    }
    if (++walls > 60) break;
    breakAt(h.k, at, std::sqrt(reach * reach - h.d * h.d), at, 5 + 3 * power, by);
  }
  // (a tree right beside it goes over, away from it)
  if (power > 0.95f) for (u32 k : list) if (k < treeOf.size() && treeOf[k] >= 0 && pieces[k].state == STANDS) {
    const Piece& p = pieces[k];
    const float d = std::hypot(p.mid.x - at.x, p.mid.z - at.z), size = map->trees[(size_t)treeOf[k] * 6 + 3];
    if (d < radius * 0.85f * power / std::max(0.7f, size) && at.y < p.box.lo.y + 5) fell(k, p.mid - at, by);
  }
  // what still stands round about has had its joints shaken: the nearer, the less they bear from now on
  const float far = radius * shock;
  for (u32 k : list) {
    const Piece& p = pieces[k];
    if (p.state != STANDS || p.flags & (P_FIXED | P_GHOST) || distTo(obbOf(p.shape), at) > far) continue;
    bool any = false;
    for (u32 b : p.bonds) {
      Bond& q = bonds[b];
      if (q.a != k && pieces[q.a].state == STANDS && !(pieces[q.a].flags & P_FIXED) && distTo(obbOf(pieces[q.a].shape), at) <= far) continue;   // (its other end sees to it)
      float d = dist(q.at, at) / far;
      if (d < 1) q.strong *= mixf(left, 1, d * d), any = true;
    }
    if (any) shake(k);
  }
  for (auto& B : bodies) {
    if (!B.alive) continue;
    vec3 d = B.x - at;
    float l = length(d), r = radius * 2.6f + B.radius;
    if (l > r) continue;
    float k = sat(1 - l / r) * power * 260 * std::min(1.0f, 40 / (B.mass * 0.02f + 20)) * B.im;
    B.v += normalize(d + vec3(0, 0.4f, 0)) * std::min(k * 4, 12.0f);
    B.w += rng.inBall() * std::min(k * 5, 9.0f);
    B.asleep = false; B.still = 0; B.by = by;
  }
  events.push_back({PhysEvent::DUST, Stuff::BRICK, at, {0, 1, 0}, radius, 1});
}
// ---------------------------------------------------------------- driven into
void PhysWorld::fell(u32 k, vec3 way, u32 by) {
  if (k >= treeOf.size() || treeOf[k] < 0) return;
  way.y = 0;
  way = length2(way) > 1e-6f ? normalize(way) : vec3(1, 0, 0);
  const vec3 foot{pieces[k].mid.x, map->groundAt(pieces[k].mid.x, pieces[k].mid.z), pieces[k].mid.z};
  felled.push_back({(u32)treeOf[k], foot, way, 0, by});
  treeOf[k] = -1;
  take(k);
  events.push_back({PhysEvent::CHIPS, Stuff::WOOD, foot + vec3(0, 0.6f, 0), way, 0.35f, 22});
  events.push_back({PhysEvent::GIVES, Stuff::WOOD, foot + vec3(0, 1.5f, 0), way, 1, 1});
}
float PhysWorld::ram(u32 k, vec3 at, vec3 dir, float mass, float speed, float wide, float hard, u32 by) {
  if (k >= pieces.size()) return 1;
  Piece& p = pieces[k];
  const float has = 0.5f * mass * speed * speed;      // J
  auto costs = [&](float need) { return 1 - std::sqrt(std::max(0.0f, 1 - need / std::max(1.0f, has))); };
  if (p.state == GONE) return 0;
  if (p.flags & P_GHOST) {
    for (size_t c = 0; c < cars.size(); c++) if (!cars[c].gone) for (u32 i : cars[c].solid) if (i == k) {
      // (a car left in the street: what is heavy enough goes over it, the rest is stopped by it)
      if (has < 90e3f * hard) return 1;
      wreck((int)c, at - dir * 1.6f, 0.9f, by);
      return clampv(1500 / (mass + 1500), 0.02f, 0.5f);
    }
    if (k < treeOf.size() && treeOf[k] >= 0) {
      const float need = 26e3f * sq2(map->trees[(size_t)treeOf[k] * 6 + 3]) * hard;
      if (has < need * 1.5f) return 1;
      fell(k, dir, by);
      return costs(need);
    }
    return 1;
  }
  // (the wreck of a car stands there for good, but not for a tank)
  if (p.flags & P_FIXED && p.flags & P_PROP && hard <= 1 && p.mass <= 6000 && p.state == STANDS) p.flags &= ~P_FIXED;
  if (p.flags & P_FIXED) return 1;
  if (p.state == FALLS) {
    if (p.body < 0) return 0;
    Body& B = bodies[p.body];
    const float share = B.mass / (B.mass + mass);
    B.v += dir * std::max(0.0f, speed * 1.15f - dot(B.v, dir)) * (1 - share); B.w += cross(vec3(0, 1, 0), dir) * (speed * 0.25f * (1 - share));
    B.asleep = false; B.still = 0; B.by = by;
    return share * 0.4f;
  }
  if (p.flags & P_PANE) { if (tankGlass(p.mat)) { flood.shot(*this, k, at, dir, 400, by); return 0.1f; } pane(k, dir, by, &at); return 0.01f; }
  if (p.flags & P_PROP) {
    if (p.mass > mass * 0.5f) return 1;
    const float share = p.mass / (p.mass + mass) * 0.8f;
    if (speed < 0.8f + p.mass / mass * 6) return 1;
    propHit(k, at - dir * 0.6f, clampv(0.45f + speed * 0.17f + (p.mass > 250 ? 0.9f : 0.0f), 0.45f, 2.2f), by);
    return share;
  }
  const StuffDef& s = stuffDef(p.stuff);
  const Obb o = obbOf(p.shape);
  float thick = 1e9f, a = 0, b = 0;
  for (int i = 0; i < 3; i++) thick = std::min(thick, o.h[i] * 2);
  for (int i = 0; i < 3; i++) { const float l = o.h[i] * 2; if (l > a) b = a, a = l; else b = std::max(b, l); }
  const float r = wide + 0.15f, need = std::min(PI * r * r, a * b) * std::min(thick, 0.8f) * s.tough * 95e3f * hard;
  if (has < need * (hard > 1 ? 3.0f : 1.5f)) return 1;
  breakAt(k, at, r, at - dir, 2 + speed * 0.5f, by);
  events.push_back({PhysEvent::DUST, p.stuff, at, dir, r, 0.7f});
  return costs(need);
}
void PhysWorld::strike(u32 k, vec3 at, vec3 dir, float damage, u32 by) {
  if (k >= pieces.size()) return;
  Piece& p = pieces[k];
  // (into a car: it smokes, it burns, and in the end its tank goes)
  if (p.flags & P_GHOST) {
    for (auto& q : cars) if (!q.gone) for (u32 i : q.solid) if (i == k) { q.hp -= damage * 0.085f; q.by = by; if (q.hp <= 0 && q.burns < 0) q.burns = 4; return; }
    return;
  }
  if (p.state == GONE || p.flags & P_FIXED) return;
  if (p.state == FALLS) {
    if (p.body >= 0) { Body& B = bodies[p.body]; B.v += dir * std::min(2.0f, damage * 0.06f * B.im * 10); B.asleep = false; B.still = 0; }
    return;
  }
  if (p.flags & P_PANE) { if (tankGlass(p.mat)) flood.shot(*this, k, at, dir, damage, by); else pane(k, dir, by, &at); return; }
  if (p.flags & P_LAMP && !(p.flags & P_OUT)) { lampHit(k, at, dir, damage, by); return; }
  float tough = 0.35f + stuffDef(p.stuff).tough;
  Wear* w = nullptr;
  for (auto& q : wear) if (q.piece == k && (p.flags & P_PROP || dist(q.at, at) < 0.38f)) { w = &q; break; }
  if (!w) { if (wear.size() > 400) wear.erase(wear.begin(), wear.begin() + 100); wear.push_back({k, at, 0}); w = &wear.back(); }
  w->n += damage / tough;
  if (p.flags & P_PROP) {
    float hp = clampv(p.mass * 5, 60.0f, 900.0f);
    if (w->n < hp || p.mass > 500) return;
    w->n = -1e9f;
    propHit(k, at - dir * 0.4f, 0.75f, by);
    return;
  }
  if (w->n < 240) return;
  w->n = 0;
  breakAt(k, at, clampv(stuffDef(p.stuff).chunk * 0.6f, 0.14f, 0.32f), at - dir, 2.6f, by);
}
void PhysWorld::pane(u32 k, vec3 dir, u32 by, const vec3* hit) {
  Piece& p = pieces[k];
  if (p.state == GONE) return;
  (void)by;
  const Obb o = obbOf(p.shape);
  const int a = (p.shape.ax + 1) % 3, b = (p.shape.ax + 2) % 3;
  PhysEvent e{PhysEvent::PANE, Stuff::GLASS, p.mid, dir, std::sqrt(p.shape.area()), p.shape.area(), o.m.c[a] * o.h[a], o.m.c[b] * o.h[b], hit ? *hit : p.mid};
  e.floor = ground(p.mid.x + dir.x * 0.4f, p.mid.z + dir.z * 0.4f, p.mid.y - std::fabs(e.u.y + e.v.y) * 0.5f, 0.1f);
  const bool tank = tankGlass(p.mat);
  take(k);
  events.push_back(e);
  if (tank) flood.gone(*this, k, dir, by);
}
// a lamp is struck: one with a small glass is out at once, a panel or a screen takes more
void PhysWorld::lampHit(u32 k, vec3 at, vec3 dir, float damage, u32 by) {
  Piece& p = pieces[k];
  if (p.state == GONE || p.flags & P_OUT) return;
  const bool screen = matDefs()[p.mat].flags & MF_PRINT;
  float need = screen ? 90 : p.shape.area() > 0.5f ? 24 : 0;
  if (damage < need) {
    Wear* w = nullptr;
    for (auto& q : wear) if (q.piece == k) { w = &q; break; }
    if (!w) { if (wear.size() > 400) wear.erase(wear.begin(), wear.begin() + 100); wear.push_back({k, at, 0}); w = &wear.back(); }
    if ((w->n += damage) < need) { events.push_back({PhysEvent::LAMP, Stuff::GLASS, at, dir, 0.3f, 1}); return; }
  }
  p.by = by;
  dark(k);
  openUp(k); dirty(k);
  events.push_back({PhysEvent::LAMP, Stuff::GLASS, screen ? at : p.mid, dir, std::sqrt(p.shape.area()), 0});
}
void PhysWorld::propHit(u32 k, vec3 at, float power, u32 by) {
  Piece& p = pieces[k];
  if (p.state == GONE || p.state == FALLS || power <= 0.05f || p.flags & P_FIXED) return;
  vec3 dir = normalize(p.mid - at + vec3(0, 0.25f, 0));
  p.by = by;
  bool brittle = p.stuff == Stuff::WOOD || p.stuff == Stuff::PAPER || p.stuff == Stuff::GLASS || p.stuff == Stuff::LEAF || p.stuff == Stuff::TILE || p.stuff == Stuff::PLASTER || p.stuff == Stuff::BRICK || p.stuff == Stuff::STONE;
  float need = p.mass < 12 ? 0.15f : p.mass < 60 ? 0.4f : p.mass < 250 ? 0.8f : 1.4f;
  if (power < need) return;
  Obb o = obbOf(p.shape);
  if (!brittle || p.flags & P_SKIN) {  // it is thrown, whole
    if (p.flags & P_SKIN && p.mass < 3) { events.push_back({PhysEvent::CHIPS, p.stuff, p.mid, dir, 0.3f, 6}); take(k); return; }
    std::vector<u32> bs = p.bonds;
    for (u32 b : bs) { u32 q = bonds[b].a == k ? bonds[b].b : bonds[b].a; shake(q); cut(b); }
    std::vector<u32> one{k};
    float v = std::min(9.0f, power * 420 / (p.mass + 40) * 3);
    makeBody(one, dir * v, rng.inBall() * v * 1.2f, by);
    return;
  }
  // ...or it is matchwood
  vec3 mid = p.mid;
  Stuff st = p.stuff;
  u16 mat = p.mat;
  float vol = p.shape.volume();
  take(k);
  float sz = maxOf(o.h) * 2;
  events.push_back({PhysEvent::CHIPS, st, mid, dir, sz * 0.5f, clampv(vol * 60, 8.0f, 40.0f)});
  events.push_back({PhysEvent::DUST, st, mid, dir, sz * 0.5f, 0.6f});
  int n = clampv((int)(vol * 9) + 2, 2, 8);
  if (falling() > 180) n = 1;
  for (int i = 0; i < n; i++) {
    Piece q;
    vec3 h = st == Stuff::WOOD || st == Stuff::PAPER ? vec3(rng.f(0.12f, 0.42f) * std::min(1.0f, sz), 0.016f, rng.f(0.04f, 0.09f)) : vec3(rng.f(0.06f, 0.2f), rng.f(0.05f, 0.13f), rng.f(0.06f, 0.16f));
    vec3 l{rng.f(-0.7f, 0.7f) * o.h.x, rng.f(-0.7f, 0.8f) * o.h.y, rng.f(-0.7f, 0.7f) * o.h.z};
    q.shape = prismOf(o.c + o.m * l, normalize(quat(rng.f(-1, 1), rng.f(-1, 1), rng.f(-1, 1), rng.f(-1, 1))), h);
    q.mat = mat; q.stuff = st; q.flags = P_SHARD | P_SKIN; q.batch = ++batches;
    q.over.assign(4, NOBODY);
    q.mass = q.shape.volume() * stuffDef(st).density;
    q.state = FALLS;
    u32 id = add(std::move(q));
    std::vector<u32> one{id};
    vec3 d = normalize(pieces[id].mid - at + vec3(0, 0.5f, 0));
    makeBody(one, d * rng.f(2, 6) * std::min(1.4f, power + 0.4f), rng.inBall() * 12, by);
  }
}

void PhysWorld::breakUp(u32 k, vec3 at, float speed, u32 by) { breakAt(k, at, 1e3f, at, speed, by); }

void PhysWorld::breakAt(u32 k, vec3 at, float r, vec3 from, float speed, u32 by, bool crack) {
  if (pieces[k].state == GONE || pieces[k].state == FALLS || pieces[k].flags & (P_FIXED | P_GHOST)) return;
  if (pieces[k].flags & P_PROP) { propHit(k, from, 1, by); return; }
  if (pieces[k].flags & P_PANE) { pane(k, normalize(pieces[k].mid - from), by); return; }
  const Prism s = pieces[k].shape;
  const Stuff stuff = pieces[k].stuff;
  const StuffDef& sd = stuffDef(stuff);
  const float thick = s.hi - s.lo, whole = s.area();
  vec2 c = s.flat(at);
  if (!polyHolds(s.pts, c)) c = nearOnPoly(s.pts, c);
  float s0 = std::max(0.07f, sd.chunk * clampv(r, 0.42f, 1.15f)), size = std::sqrt(whole);
  // ---- which way its pieces run: bricks lie, boards stand
  vec2 up{s.m.c[(s.ax + 1) % 3].y, s.m.c[(s.ax + 2) % 3].y}, e{1, 0};
  float f = 1;
  if (stuff == Stuff::BRICK || stuff == Stuff::PLASTER || stuff == Stuff::STONE) { if (length(up) > 0.5f) { up = normalize(up); e = {-up.y, up.x}; f = 1.55f; } }
  else if (stuff == Stuff::WOOD) {
    vec2 a(1e9f), b(-1e9f);
    for (vec2 q : s.pts) { a = {std::min(a.x, q.x), std::min(a.y, q.y)}; b = {std::max(b.x, q.x), std::max(b.y, q.y)}; }
    vec2 d = b - a;
    bool thin = std::min(d.x, d.y) < 0.5f;
    if (thin) e = d.x > d.y ? vec2(1, 0) : vec2(0, 1); else e = length(up) > 0.5f ? normalize(up) : (d.x > d.y ? vec2(1, 0) : vec2(0, 1));
    f = 3.4f;
    s0 *= 0.55f;
  }
  vec2 g{-e.y, e.x};
  auto to = [&](vec2 p) { return vec2(dot(p, e) / f, dot(p, g)); };
  auto back = [&](vec2 p) { return e * (p.x * f) + g * p.y; };
  std::vector<Shard> sh;
  std::vector<u8> out;
  bool all = size < s0 * 1.25f || whole < 0.012f;
  // (rounds knock a hole: the wall round it stays as it was, in a few large pieces that hold each other as before. A blast cracks all of it)
  const bool gentle = speed < 3 && r < 0.6f;
  if (all && crack) return;
  if (all) { Shard q; q.pts = s.pts; q.beside.assign(s.pts.size(), -1); sh.push_back(q); out.push_back(1); }
  else {
    std::vector<vec2> po;
    vec2 lo(1e9f), hi(-1e9f);
    for (vec2 p : s.pts) { vec2 q = to(p); po.push_back(q); lo = {std::min(lo.x, q.x), std::min(lo.y, q.y)}; hi = {std::max(hi.x, q.x), std::max(hi.y, q.y)}; }
    std::vector<vec2> sites{to(c)};
    float big = stuff == Stuff::WOOD ? 1.3f : 2.2f;
    int most = r > 50 ? 26 : 58, tries = clampv((int)((hi.x - lo.x) * (hi.y - lo.y) / (s0 * s0) * 14), 60, 1500);
    if (r > 50) s0 = std::max(s0, std::sqrt(whole / f / 20));
    auto halton = [](int i, int b) { float q = 1, v = 0; while (i > 0) { q /= b; v += q * (i % b); i /= b; } return v; };
    int off = rng.i(1, 4000);
    for (int i = 0; i < tries && (int)sites.size() < most; i++) {
      vec2 q = i % 3 && r < 50 ? to(c) + vec2(rng.f(-1, 1), rng.f(-1, 1)) * (r * 1.7f + s0) : lo + (hi - lo) * vec2(halton(off + i, 2), halton(off + i, 3));
      if (!polyHolds(po, q)) continue;
      float d = length(back(q) - c), want = d < r * 1.15f + 0.05f ? s0 : std::min(gentle ? 14.0f : big + std::max(0.0f, d - r * 1.6f - 1.2f) * 0.9f, s0 + (d - r * 1.15f) * (gentle ? 1.5f : 0.6f));
      bool ok = true;
      for (vec2 o : sites) { vec2 w = o - q; if (dot(w, w) < want * want * 0.72f) { ok = false; break; } }
      if (ok) sites.push_back(q);
    }
    sh = shatter(po, sites);
    for (auto& q : sh) for (vec2& p : q.pts) p = back(p);
    // (turned about, it may run the other way round)
    if (cross(e, g) * f < 0) for (auto& q : sh) { std::reverse(q.pts.begin(), q.pts.end()); }
    for (auto& q : sh) {
      if (q.pts.empty()) { out.push_back(2); continue; }
      float d = length(polyMid(q.pts) - c), a = polyArea(q.pts);
      out.push_back(!crack && (d < r * rng.f(0.84f, 1.14f) || a < 0.0025f) ? 1 : 0);
    }
    if (r < 50 && !sh.empty() && !crack) out[0] = 1;
  }
  // ---- the ones that stay
  const u16 keep = pieces[k].flags & (P_SOLID | P_SKIN | P_GROUND | P_TRIM);
  const u32 part = pieces[k].part;
  const u16 mat = pieces[k].mat;
  const float density = sd.density;
  const int batch = ++batches;
  std::vector<u32> id(sh.size(), NOBODY);
  auto shard = [&](size_t i, PieceState st) {
    Piece p;
    p.shape = s;
    p.shape.pts = sh[i].pts;
    p.part = part; p.mat = mat; p.stuff = stuff; p.flags = keep | P_SHARD; p.state = st; p.batch = batch; p.by = by;
    p.mass = p.shape.volume() * density;
    p.over.assign(sh[i].pts.size(), NOBODY);
    return add(std::move(p));
  };
  for (size_t i = 0; i < sh.size(); i++) if (!out[i]) {
    id[i] = shard(i, STANDS);
    Piece& p = pieces[id[i]];
    if (p.flags & P_GROUND && p.box.lo.y > map->groundAt(p.mid.x, p.mid.z) + 0.08f) p.flags &= ~P_GROUND;
    if (thick < 0.004f) p.flags |= P_SKIN;
    place(id[i]);
    if (p.flags & P_SOLID) addCols(id[i]);
  }
  for (size_t i = 0; i < sh.size(); i++) {
    if (id[i] == NOBODY) continue;
    auto& q = sh[i];
    for (size_t j = 0; j < q.pts.size(); j++) {
      int o = q.beside[j];
      if (o < 0 || id[o] == NOBODY) continue;
      pieces[id[i]].over[j] = id[o];
      if (o < (int)i) continue;
      vec2 a = q.pts[j], b = q.pts[(j + 1) % q.pts.size()], n = normalize(vec2(b.y - a.y, a.x - b.x));
      u32 nb = bond(id[i], id[o], s.at((a + b) * 0.5f, (s.lo + s.hi) * 0.5f), s.m * s.local(n, 0), length(b - a) * thick);
      float far = length((a + b) * 0.5f - c);
      if (gentle ? far > r * 1.2f : far > r * 1.6f + 1.2f) bonds[nb].strong *= gentle ? 4.0f : 2.5f;
    }
  }
  // ---- what lay beside it in the same wall lies beside them now, or beside the hole
  const std::vector<u32> round_ = pieces[k].over;
  for (size_t e = 0; e < round_.size() && e < s.pts.size(); e++) {
    u32 nb = round_[e];
    if (nb == NOBODY || pieces[nb].state != STANDS || pieces[nb].part != part) continue;
    vec2 a = s.pts[e], d = s.pts[(e + 1) % s.pts.size()] - a;
    float L = length(d);
    if (L < 1e-3f) continue;
    d = d / L;
    vec2 o{d.y, -d.x};
    struct Bit { float t0, t1; u32 id; };
    std::vector<Bit> bits;
    for (size_t i = 0; i < sh.size(); i++) for (size_t j = 0; j < sh[i].pts.size(); j++) {
      vec2 p = sh[i].pts[j], q = sh[i].pts[(j + 1) % sh[i].pts.size()];
      if (std::fabs(dot(p - a, o)) > 2e-3f || std::fabs(dot(q - a, o)) > 2e-3f || length(q - p) < 1e-3f) continue;
      if (id[i] != NOBODY) pieces[id[i]].over[j] = nb;
      bits.push_back({dot(p - a, d), dot(q - a, d), id[i]});
    }
    Piece& z = pieces[nb];
    for (size_t j = 0; j < z.over.size() && j < z.pts().size(); j++) {
      if (z.over[j] != k) continue;
      vec2 A = z.pts()[j], B = z.pts()[(j + 1) % z.pts().size()];
      float ta = dot(A - a, d), tb = dot(B - a, d);
      // (it runs the other way)
      std::sort(bits.begin(), bits.end(), [&](const Bit& x, const Bit& y) { return (x.t0 + x.t1) * (tb - ta) < (y.t0 + y.t1) * (tb - ta); });
      std::vector<vec2> pts;
      std::vector<u32> over;
      for (auto& b : bits) {
        float lo = std::min(b.t0, b.t1), hi = std::max(b.t0, b.t1), f = ta < tb ? std::max(lo, ta) : std::min(hi, ta), g = ta < tb ? std::min(hi, tb) : std::max(lo, tb);
        if (ta < tb ? g - f < 2e-3f : f - g < 2e-3f) continue;
        if (!over.empty() && over.back() == b.id) continue;
        pts.push_back(pts.empty() ? A : a + d * f); over.push_back(b.id);
      }
      if (over.empty()) { z.over[j] = NOBODY; continue; }
      auto& P = z.pts();
      P.erase(P.begin() + j); z.over.erase(z.over.begin() + j);
      P.insert(P.begin() + j, pts.begin(), pts.end()); z.over.insert(z.over.begin() + j, over.begin(), over.end());
      j += over.size() - 1;
    }
    openUp(nb);
    dirty(nb);
  }
  // ---- what it was bonded to, now to whichever of them is there
  Obb was = obbOf(s);
  std::vector<u32> old = pieces[k].bonds;
  for (u32 bi : old) {
    u32 o = bonds[bi].a == k ? bonds[bi].b : bonds[bi].a;
    vec3 n = bonds[bi].a == k ? bonds[bi].n : -bonds[bi].n;
    float strong = bonds[bi].strong;
    std::vector<vec3> patch;
    float area;
    vec3 mid, nn;
    std::vector<vec3> spots;
    if (sharedPatch(was, obbOf(pieces[o].shape), 0.03f, area, mid, nn, &patch) && patch.size() > 2) {
      float tot = 0;
      std::vector<float> tri;
      for (size_t i = 1; i + 1 < patch.size(); i++) { float a = length(cross(patch[i] - patch[0], patch[i + 1] - patch[0])); tri.push_back(a); tot += a; }
      int want = clampv((int)(std::sqrt(area) * 14), 6, 60);
      for (size_t i = 0; i < tri.size(); i++) {
        int m = std::max(1, (int)std::lround(want * tri[i] / std::max(tot, 1e-9f)));
        for (int j = 0; j < m; j++) { float u = std::fmod(0.5f + j * 0.7548777f, 1.0f), v = std::fmod(0.5f + j * 0.5698403f, 1.0f); if (u + v > 1) { u = 1 - u; v = 1 - v; } spots.push_back(patch[0] + (patch[i + 1] - patch[0]) * u + (patch[i + 2] - patch[0]) * v); }
      }
    } else { area = bonds[bi].area; spots.push_back(bonds[bi].at); }
    std::vector<float> got(sh.size(), 0);
    std::vector<vec3> sum(sh.size());
    for (vec3 p : spots) {
      vec2 q = s.flat(p);
      int best = -1;
      for (size_t i = 0; i < sh.size() && best < 0; i++) if (!sh[i].pts.empty() && polyHolds(sh[i].pts, q, 0.004f)) best = (int)i;
      if (best < 0) { float bd = 1e9f; for (size_t i = 0; i < sh.size(); i++) if (!sh[i].pts.empty()) { float d = length(nearOnPoly(sh[i].pts, q) - q); if (d < bd) { bd = d; best = (int)i; } } }
      if (best >= 0 && id[best] != NOBODY) { got[best]++; sum[best] += p; }
    }
    for (size_t i = 0; i < sh.size(); i++) if (got[i] > 0) { u32 nb = bond(id[i], o, sum[i] / got[i], n, area * got[i] / (float)spots.size()); bonds[nb].strong = std::max(bonds[nb].strong, strong); }
  }
  // ---- it goes, and what comes out of the hole flies
  take(k);
  for (u32 i : id) if (i != NOBODY) { shake(i); dirty(i); }
  if (crack) { events.push_back({PhysEvent::DUST, stuff, s.at(c, (s.lo + s.hi) / 2), normalize(from - at + vec3(0, -0.2f, 0)), 0.8f, 0.8f}); return; }
  std::vector<std::pair<float, size_t>> bits;
  float lost = 0;
  int small = 0;
  for (size_t i = 0; i < sh.size(); i++) if (out[i] == 1) { float v = polyArea(sh[i].pts) * thick; lost += v; bits.push_back({-v, i}); }
  std::sort(bits.begin(), bits.end());
  int room = clampv(200 - falling(), 0, r > 50 ? 26 : 13);
  for (auto& [v, i] : bits) {
    if (-v < 0.0025f || room <= 0) { small++; continue; }
    room--;
    u32 q = shard(i, FALLS);
    pieces[q].flags &= ~P_GROUND;
    vec3 d = normalize(pieces[q].mid - from + rng.inBall() * 0.35f);
    float w = rng.f(0.35f, 1.0f) * speed;
    std::vector<u32> one{q};
    makeBody(one, d * w + vec3(0, 0.8f, 0), rng.inBall() * w * 1.4f, by);
  }
  vec3 dir = normalize(s.at(c, (s.lo + s.hi) / 2) - from + vec3(0, 1e-3f, 0));
  float rr = std::min(r, size);
  events.push_back({PhysEvent::CHIPS, stuff, s.at(c, dot(dir, s.m.c[s.ax]) > 0 ? s.hi : s.lo), dir, rr, clampv(lost * 90 + small * 2.0f, 4.0f, 60.0f)});
  if (rr > 0.3f) events.push_back({PhysEvent::DUST, stuff, s.at(c, (s.lo + s.hi) / 2), dir, rr, clampv(lost * 4, 0.3f, 2.5f)});
}

// ---------------------------------------------------------------- what still stands
//
// From whatever rests on the earth a way is found up through the bonds to every piece (straight up is short, sideways long, hanging longest: `high`).
// Then from the furthest down each hands its weight, and what it was handed, to those of its neighbours nearer the ground: shared out by how much each
// bears, and so that the load stays over them; what cannot be balanced bends them.
// A blow is not felt across the whole house: only what lies round about is looked at again (and whatever rests on that), the rest stands as it did.
void PhysWorld::support(bool first, bool all) {
  if (!first && !all && shaken.empty()) return;
  std::vector<u32> R;
  std::vector<float> was;             // how high each of them was before
  const u32 m = ++stamp;
  static thread_local std::vector<u32> memo;
  static thread_local u32 turn = 0;
  if (memo.size() < pieces.size()) memo.resize(pieces.size() + 1024, 0);
  auto can = [&](u32 k) { const Piece& p = pieces[k]; return p.state != GONE && p.state != FALLS && !(p.flags & (P_FIXED | P_GHOST)); };
  auto want = [&](u32 k) { if (pieces[k].mark != m && can(k)) { pieces[k].mark = m; R.push_back(k); was.push_back(pieces[k].high); } };
  if (first || all) for (u32 k = 0; k < pieces.size(); k++) want(k);
  else {
    // (those that lie close to one another looked at as one lot: what is within a few steps of it)
    static thread_local std::vector<u32> list;
    std::vector<Box3> lots;
    for (u32 k : shaken) {
      if (!can(k)) { if (pieces[k].state != GONE) continue; } else want(k);
      Box3 b = pieces[k].box;
      // (a long one, a duct, a beam: what hangs on it)
      if (maxOf(b.hi - b.lo) > 7) { for (u32 i : pieces[k].bonds) { want(bonds[i].a); want(bonds[i].b); } continue; }
      b.grow(3.2f);
      bool in = false;
      for (Box3& l : lots) {
        Box3 u = l;
        u.add(b.lo); u.add(b.hi);
        if ((u.hi.x - u.lo.x) * (u.hi.z - u.lo.z) < 1.15f * ((l.hi.x - l.lo.x) * (l.hi.z - l.lo.z) + (l.meets(b) ? 0.0f : (b.hi.x - b.lo.x) * (b.hi.z - b.lo.z)))) { l = u; in = true; break; }
      }
      if (!in) lots.push_back(b);
    }
    for (Box3& l : lots) { near(l, list); for (u32 i : list) want(i); }
  }
  shaken.clear();
  if (R.empty()) return;
  using Q = std::pair<float, u32>;
  auto cost = [&](const Piece& from, const Piece& to, const Bond& b) {
    float dh = std::sqrt(sq2(b.at.x - from.mid.x) + sq2(b.at.z - from.mid.z)) + std::sqrt(sq2(b.at.x - to.mid.x) + sq2(b.at.z - to.mid.z)), dv = to.mid.y - from.mid.y;
    float c = 0.05f + dh * 0.7f + (dv >= -0.05f ? dv * 0.8f + 0.04f : -dv * 2.6f + 1.2f);
    if (std::fabs(b.n.y) > 0.6f && b.at.y > to.mid.y + 0.02f && dv < 0) c += 1.5f;
    return c;
  };
  // does one of the rest stand without any of these: along the way it is held up by
  std::vector<u32> way;
  u32 t_ = 0;
  auto stands = [&](u32 k) {
    if (pieces[k].mark == m || !can(k) || pieces[k].flags & P_PANE) return false;
    way.clear();
    bool ok = true;
    for (u32 i = k; i != NOBODY; i = pieces[i].under) {
      if (memo[i] == t_ * 2 + 1) break;
      if (memo[i] == t_ * 2 || pieces[i].mark == m || pieces[i].high >= FAR || !can(i) || way.size() > 4000) { ok = false; break; }
      way.push_back(i);
    }
    for (u32 i : way) memo[i] = t_ * 2 + ok;
    return ok;
  };
  for (int round = 0; round < 40; round++) {
    t_ = ++turn;
    std::priority_queue<Q, std::vector<Q>, std::greater<Q>> q;
    for (u32 k : R) { Piece& p = pieces[k]; p.high = FAR; p.load = 0; p.strain = 0; p.under = NOBODY; }
    for (u32 k : R) {
      Piece& p = pieces[k];
      for (u32 b : p.bonds) {
        u32 o = bonds[b].a == k ? bonds[b].b : bonds[b].a;
        if (pieces[o].flags & P_FIXED && pieces[o].state != GONE) { float h = 0.02f + std::fabs(p.mid.y - bonds[b].at.y) * 0.5f + (bonds[b].at.y > p.mid.y ? 2.0f : 0.0f); if (h < p.high) p.high = h, p.under = NOBODY; }
        else if (stands(o)) { float h = pieces[o].high + cost(pieces[o], p, bonds[b]); if (h < p.high) p.high = h, p.under = o; }
      }
      if (p.flags & P_GROUND) p.high = 0, p.under = NOBODY;
      if (p.high < FAR) q.push({p.high, k});
    }
    while (!q.empty()) {
      auto [d, k] = q.top();
      q.pop();
      if (d > pieces[k].high || pieces[k].flags & P_PANE) continue;   // (glass holds nothing up)
      for (u32 b : pieces[k].bonds) {
        u32 o = bonds[b].a == k ? bonds[b].b : bonds[b].a;
        Piece& t = pieces[o];
        if (t.mark != m) continue;
        float n = d + cost(pieces[k], t, bonds[b]);
        if (n < t.high - 1e-4f) { t.high = n; t.under = k; q.push({n, o}); }
      }
    }
    if (first || all) break;
    // whoever of the rest was held up by one that is worse off now is looked at as well
    size_t had = R.size();
    for (size_t i = 0; i < had; i++) {
      const Piece& p = pieces[R[i]];
      if (p.high <= was[i] + 0.02f) continue;
      for (size_t j = 0; j < p.bonds.size(); j++) { const Bond& B = bonds[p.bonds[j]]; u32 o = B.a == R[i] ? B.b : B.a; if (pieces[o].mark != m && can(o) && pieces[o].under == R[i]) want(o); }
    }
    if (R.size() == had) break;
  }
  // (one of the rest beside them: it stands, as high as it did)
  auto rest = [&](u32 o) { return pieces[o].mark != m && can(o); };
  std::vector<u32> gone;
  std::vector<u32> order;
  for (u32 k : R) (pieces[k].high >= FAR ? gone : order).push_back(k);
  std::sort(order.begin(), order.end(), [&](u32 a, u32 b) { return pieces[a].high > pieces[b].high; });
  std::vector<vec3> centre(order.size());
  // (where each one's load bears down: kept in the order they are worked out)
  static thread_local std::vector<int> at;
  if (at.size() < pieces.size()) at.resize(pieces.size() + 1024);
  for (size_t i = 0; i < order.size(); i++) {
    u32 k = order[i];
    at[k] = (int)i;
    Piece& p = pieces[k];
    p.load = p.mass * G / 1000; centre[i] = p.mid * p.load;
    // (and what the rest hands it, as before)
    if (!first && !all) for (u32 b : p.bonds) { const Bond& B = bonds[b]; u32 o = B.a == k ? B.b : B.a; float f = B.a == k ? -B.force : B.force; if (f > 0 && rest(o)) { p.load += f; centre[i] += B.at * f; } }
  }
  std::vector<std::pair<float, u32>> weak;
  for (size_t i = 0; i < order.size(); i++) {
    u32 k = order[i];
    Piece& p = pieces[k];
    vec3 c = centre[i] / std::max(1e-9f, p.load);
    if (p.flags & P_GROUND) continue;
    struct Hold { u32 b; float cap, f; vec3 at; };
    Hold h[24];
    int n = 0;
    float sum = 0, low = FAR;
    for (u32 b : p.bonds) { u32 o = bonds[b].a == k ? bonds[b].b : bonds[b].a; if (pieces[o].flags & P_PANE) continue; float d = pieces[o].flags & P_FIXED ? 0 : pieces[o].mark == m || rest(o) ? pieces[o].high : FAR; if (d < p.high - 1e-4f) low = std::min(low, d); }
    for (u32 b : p.bonds) {
      if (n >= 24) break;
      Bond& B = bonds[b];
      u32 o = B.a == k ? B.b : B.a;
      bool fixed = pieces[o].flags & P_FIXED;
      if (pieces[o].flags & P_PANE) continue;
      float d = fixed ? 0 : pieces[o].mark == m || rest(o) ? pieces[o].high : FAR;
      if (d >= p.high - 1e-4f) continue;
      float flat = std::fabs(B.n.y), way = flat > 0.6f ? (B.at.y <= p.mid.y + 0.02f ? 1.0f : 0.22f) : 0.34f;
      float cap = B.area * B.strong * way;
      h[n] = {b, cap, 0, B.at};
      sum += h[n].f = cap * std::exp(-std::max(0.0f, d - low) * 0.3f);
      n++;
    }
    if (!n) { gone.push_back(k); continue; }
    // shared out by what each can take, then leaned so that it stays under the load
    vec3 c0;
    for (int j = 0; j < n; j++) { h[j].f /= sum; c0 += h[j].at * h[j].f; }
    float ex = c.x - c0.x, ez = c.z - c0.z, xx = 0, xz = 0, zz = 0;
    for (int j = 0; j < n; j++) { float x = h[j].at.x - c0.x, z = h[j].at.z - c0.z; xx += h[j].f * x * x; xz += h[j].f * x * z; zz += h[j].f * z * z; }
    float reg = 1e-3f + (xx + zz) * 0.002f, det = (xx + reg) * (zz + reg) - xz * xz, gx = (ex * (zz + reg) - ez * xz) / det, gz = (ez * (xx + reg) - ex * xz) / det, tot = 0;
    for (int j = 0; j < n; j++) { h[j].f = std::max(0.0f, h[j].f * (1 + gx * (h[j].at.x - c0.x) + gz * (h[j].at.z - c0.z))); tot += h[j].f; }
    if (tot < 1e-6f) { tot = 0; for (int j = 0; j < n; j++) { h[j].f = h[j].cap; tot += h[j].f; } }
    vec3 c1;
    float bend = 0;
    for (int j = 0; j < n; j++) { h[j].f = h[j].f / tot * p.load; c1 += h[j].at * (h[j].f / std::max(1e-9f, p.load)); bend += h[j].cap * (0.09f + 0.34f * std::sqrt(bonds[h[j].b].area)); }
    float off = std::sqrt(sq2(c.x - c1.x) + sq2(c.z - c1.z)), lean = p.load * std::max(0.0f, off - 0.05f) / std::max(1e-6f, bend);
    float worst = 0;
    for (int j = 0; j < n; j++) {
      Bond& B = bonds[h[j].b];
      float u = h[j].f / std::max(1e-6f, h[j].cap) + lean;
      B.load = u;
      worst = std::max(worst, u);
      if (first) { if (u > 0.30f) B.strong *= u / 0.30f; }
      else if (u > gives) weak.push_back({u, h[j].b});
      u32 o = B.a == k ? B.b : B.a;
      B.force = B.a == k ? h[j].f : -h[j].f;
      if (!(pieces[o].flags & P_FIXED) && pieces[o].mark == m) { centre[at[o]] += h[j].at * h[j].f; pieces[o].load += h[j].f; }
    }
    p.strain = worst;
  }
  if (first) return;
  // ---- the worst give way (the rest are looked at again without them)
  if (!weak.empty()) {
    std::sort(weak.begin(), weak.end(), [](auto& a, auto& b) { return a.first > b.first; });
    float top = weak[0].first;
    int n = 0;
    for (auto& [u, b] : weak) {
      if (n++ > 40 || (u < top * 0.6f && u < gives * 3)) break;
      if (bonds[b].gone) continue;
      u32 a = bonds[b].a, c = bonds[b].b;
      if (n < 6) events.push_back({PhysEvent::GIVES, pieces[a].stuff, bonds[b].at, {0, -1, 0}, std::sqrt(bonds[b].area), std::min(4.0f, u)});
      bare(a); bare(c);
      cut(b);
      shake(a); shake(c);
    }
  }
  if (!gone.empty()) {
    u32 by = NOBODY;
    for (u32 k : gone) if (pieces[k].by != NOBODY) by = pieces[k].by;
    letGo(gone, by);
  }
}

// these have nothing under them: each lot that still hangs together goes as one
void PhysWorld::letGo(std::vector<u32>& list, u32 by) {
  u32 m = ++stamp;
  for (u32 k : list) pieces[k].mark = m;
  std::vector<u32> lot;
  // (panes break where they are the moment their frame goes)
  for (u32 s : list) if (pieces[s].flags & P_PANE && pieces[s].state == STANDS) pane(s, {0, -1, 0}, by);
  for (u32 s : list) {
    if (pieces[s].mark != m || pieces[s].state == GONE || pieces[s].state == FALLS) continue;
    lot.assign(1, s);
    pieces[s].mark = m - 1;
    float mass = 0;
    for (size_t i = 0; i < lot.size(); i++) {
      mass += pieces[lot[i]].mass;
      for (u32 b : pieces[lot[i]].bonds) { u32 o = bonds[b].a == lot[i] ? bonds[b].b : bonds[b].a; if (pieces[o].mark == m && pieces[o].state != FALLS && pieces[o].state != GONE) { pieces[o].mark = m - 1; lot.push_back(o); } }
    }
    vec3 mid;
    for (u32 k : lot) mid += pieces[k].mid * (pieces[k].mass / std::max(1e-6f, mass));
    if (mass < 1.2f) { events.push_back({PhysEvent::CHIPS, pieces[s].stuff, mid, {0, -1, 0}, 0.12f, 3}); for (u32 k : lot) take(k); continue; }
    if (mass > 150) events.push_back({PhysEvent::GIVES, pieces[s].stuff, mid, {0, -1, 0}, std::cbrt(mass / 1500), 2});
    if (by == NOBODY) by = pieces[s].by;
    makeBody(lot, {0, 0, 0}, rng.inBall() * 0.06f, by);
  }
}

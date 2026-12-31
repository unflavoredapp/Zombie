// What somebody leaves lying about and still has a say in: a satchel of C4, thrown, that stays where it strikes until he squeezes his firing device; the flare
// he comes back at. Either can be taken up again.
#include "match.h"
#include "../base/log.h"
#include <algorithm>

static constexpr float C4_REACH = 7.4f, C4_MUCH = 210, C4_HOLE = 2.4f, C4_THICK = 0.0235f;   // how far it kills and how much, how wide a hole it makes; its middle from what it lies on
static constexpr int C4_OUT = 4;                    // so many of one man's at once
static constexpr float TAKE_R = 2.2f;

// a thing with its top along n and its front as near to `front` as that lets it
static quat lies(vec3 n, vec3 front) {
  vec3 z = front - n * dot(front, n);
  if (length2(z) < 1e-6f) { vec3 b; basisOf(n, z, b); }
  mat3 m;
  m.c[1] = n; m.c[2] = normalize(z); m.c[0] = cross(m.c[1], m.c[2]);
  return toQuat(m);
}

void Match::hurl(Player& p) {
  Carry& c = p.held();
  int n = 0;
  Thrown* old = nullptr;
  for (auto& t : thrown) if (t.live && t.item == guns.c4 && t.by == p.id) { n++; if (!old || t.id < old->id) old = &t; }
  if (n >= C4_OUT) old->live = false;
  c.spare--;
  Thrown t;
  t.item = guns.c4; t.by = p.id; t.live = true; t.id = ids++; t.fuse = 1e9f; t.yaw = p.yaw;
  const vec3 eye = p.eyeAt(), dir = lookDir(p.yaw, std::min(1.45f, p.pitch + 0.10f)), side = normalize(cross(dir, vec3(0, 1, 0)));
  // (out of his left hand; not through what is right before him)
  const vec3 from = eye - side * 0.17f + vec3(0, -0.09f, 0) + dir * 0.40f;
  RayHit h;
  const vec3 d = from - eye;
  const float l = length(d);
  t.p = world.ray(eye, d / l, l + 0.05f, h) ? eye + d / l * std::max(0.0f, h.t - 0.05f) : from;
  t.v = dir * 11.5f + vec3(p.v.x, std::max(0.0f, p.v.y) * 0.5f, p.v.z) * 0.6f;
  t.spin = side * -3.2f + vec3(0, 1.3f, 0);
  t.q = lies(normalize(vec3(0, 0.75f, 0) - dir), {0, -1, 0});
  thrown.push_back(t);
  emit({Ev::THROW, p.id, NOONE, c.item, 2, t.p, {}, dir});
  p.guardT = 0;
}
// it has struck something: there it stays. on: the vehicle it is on (-1: none)
void Match::stick(Thrown& t, vec3 at, vec3 n, int on) {
  const vec3 way = normalize(t.v + vec3(0, 1e-4f, 0));
  t.set = t.rest = true; t.n = n; t.p = at + n * C4_THICK; t.foot = t.p.y; t.v = t.spin = {}; t.on = -1;
  // (on a floor its front is to whoever threw it, on a wall down: its wires hang)
  t.q = axisAngle(n, rng.f(-0.28f, 0.28f)) * lies(n, std::fabs(n.y) > 0.72f ? vec3(-way.x, 0, -way.z) : vec3(0, -1, 0));
  if (on >= 0) { const quat back = conj(craft[(size_t)on].q); t.on = on; t.at = rotate(back, t.p - craft[(size_t)on].p); t.own = back * t.q; }
  emit({Ev::CHARGE, NOONE, t.by, t.item, 0, t.p, {}, n});
}
// C4 in the air: true, it has struck something this step
bool Match::flies(Thrown& t, vec3 dir, float far) {
  RayHit h;
  const bool wall = world.ray(t.p, dir, far + 0.03f, h);
  int on = -1;
  float ct = 0;
  vec3 n;
  if (craftShot(t.p, dir, wall ? h.t : far + 0.05f, ct, on, -1, &n)) { stick(t, t.p + dir * ct, n, on); return true; }
  if (!wall) return false;
  stick(t, t.p + dir * h.t, h.n);
  return true;
}
// ...and where it lies: it goes with a vehicle and with a belt, and comes down when what it is on is gone
void Match::sits(Thrown& t) {
  if (t.on >= 0) {
    if (t.on >= (int)craft.size() || !craft[(size_t)t.on].live()) { t.live = false; return; }
    const Craft& c = craft[(size_t)t.on];
    const quat q = c.q;
    t.p = c.p + rotate(q, t.at); t.q = normalize(q * t.own); t.n = rotate(t.q, {0, 1, 0});
    return;
  }
  if (!world.belts.empty() && t.n.y > 0.7f) { const vec3 c = world.carried(t.p); if (c.x || c.z) { t.p.x += c.x * TICK; t.p.z += c.z * TICK; t.p.y = std::max(t.p.y - 0.4f * TICK, world.ground(t.p.x, t.p.z, t.p.y, 0.05f) + C4_THICK); } }
  if (((u32)std::lround(t.t * 60) + t.id) % 6) return;
  RayHit h;
  if (world.ray(t.p + t.n * 0.03f, -t.n, 0.12f, h)) return;
  t.set = t.rest = false; t.v = t.n * 0.3f; t.spin = rng.onBall() * 2.5f;
}
void Match::burst(Thrown& t) {
  t.live = false;
  const vec3 p = t.p, n = t.set ? t.n : vec3(0, 1, 0);
  const int by = t.by, on = t.on;
  const bool ground = t.set && on < 0 && n.y > 0.6f;
  // (what it is fixed to gets the most of it)
  straight = on;
  blast(p + n * 0.20f, C4_REACH, C4_MUCH, by, guns.c4, C4_HOLE);
  straight = -1;
  if (ground) dig(p, 3.2f, 1.65f);
}
// the lever is in: all of his go, one right after the other
void Match::blowC4(Player& p) {
  int k = 0;
  for (auto& t : thrown) if (t.live && t.item == guns.c4 && t.by == p.id && t.goT <= 0 && (t.set || t.t > 0.30f)) t.goT = 0.004f + 0.085f * k++;
  if (k) p.guardT = 0;
}
bool Match::c4Out(const Player& p) const {
  for (auto& t : thrown) if (t.live && t.item == guns.c4 && t.by == p.id && t.goT <= 0) return true;
  return false;
}
// ---------------------------------------------------------------- taken up again
int Match::own(const Player& p) const {
  if (!p.alive || p.ride != 255 || phase == OVER) return -1;
  const vec3 o = p.eyeAt(), d = lookDir(p.yaw, p.pitch);
  int k = -1;
  float best = 0.80f;
  for (size_t i = 0; i < thrown.size(); i++) {
    const Thrown& t = thrown[i];
    if (!t.live || !t.set || t.by != p.id || t.goT > 0 || (t.item != guns.c4 && t.item != guns.insert)) continue;
    const vec3 q = t.p - o;
    const float l = length(q);
    if (l > TAKE_R || l < 1e-3f) continue;
    const float to = dot(q / l, d);
    if (to > best && world.clear(o, t.p + (t.item == guns.c4 ? t.n * 0.05f : vec3(0, 0.08f, 0)))) best = to, k = (int)i;
  }
  return k;
}
bool Match::takeUp(Player& p) {
  const int k = own(p);
  if (k < 0) return false;
  Thrown& t = thrown[(size_t)k];
  Carry* s = nullptr;
  for (auto& q : p.slot) if (q.item == t.item) s = &q;
  // (its place has been empty since the last of it was put down)
  if (!s) for (int i = 4; i < ZAP_SLOT && !s; i++) if (!p.slot[i].item) s = &p.slot[i], *s = {}, s->item = t.item, s->full = 1;
  if (!s || s->spare >= std::max(1, s->full)) return false;
  s->spare++;
  t.live = false;
  emit({Ev::CHARGE, p.id, NOONE, t.item, 3, t.p});
  return true;
}

// ---------------------------------------------------------------- a hole in the land itself, and the land as it was
void Match::dig(vec3 at, float r, float depth) {
  MapData* map = const_cast<MapData*>(def.map);
  if (!map || !map->country() || map->heights.empty()) return;
  const int n = (int)map->gridN;
  const float step = map->gridStep, half = map->gridHalf;
  int i0 = n, j0 = n, i1 = 0, j1 = 0;
  const int ci = (int)std::lround((at.x + half) / step), cj = (int)std::lround((at.z + half) / step), rad = (int)std::ceil(r / step) + 1;
  for (int j = std::max(0, cj - rad); j <= std::min(n - 1, cj + rad); j++) for (int i = std::max(0, ci - rad); i <= std::min(n - 1, ci + rad); i++) {
    const float x = -half + i * step, z = -half + j * step, d = std::hypot(x - at.x, z - at.z);
    if (d > r) continue;
    const float k = 1 - d / r, drop = depth * (k * k * (3 - 2 * k));
    map->heights[(size_t)j * n + i] -= drop;
    i0 = std::min(i0, i); j0 = std::min(j0, j); i1 = std::max(i1, i); j1 = std::max(j1, j);
  }
  if (i1 >= i0) dug.push_back({i0, j0, i1, j1});
  logf("c4: nest at %.0f %.0f, %.1f m across", at.x, at.z, r * 2);
}
void Match::heightsBack() {
  MapData* map = const_cast<MapData*>(def.map);
  if (map && !heightsWere.empty() && heightsWere.size() == map->heights.size()) map->heights = heightsWere;
  heightsWere.clear();
}
bool Match::insertion(const Player& p, vec3& at, float& yaw) const {
  for (auto& t : thrown) if (t.live && t.set && t.item == guns.insert && t.by == p.id) { at = t.p; yaw = t.yaw; return true; }
  return false;
}

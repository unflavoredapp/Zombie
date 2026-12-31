// The war's vehicles, the sniper's insertion and his C4, and the holes C4 opens in the land.
#include "match.h"
#include "bots.h"
#include "../base/log.h"
#include <algorithm>

static vec3 flat(float yaw) { return {-std::sin(yaw), 0, -std::cos(yaw)}; }
static float wrapA(float a) { return std::remainder(a, TAU); }

static bool hitCraft(const Craft& c, vec3 o, vec3 d, float far, float& t) {
  const vec3 h = craftHalf(c.kind), f = flat(c.yaw), r{f.z, 0, -f.x};
  const vec3 q = o - (c.p + vec3(0, h.y * 0.5f, 0));
  const float lo[3] = {dot(q, r), q.y, dot(q, f)}, ld[3] = {dot(d, r), d.y, dot(d, f)}, hh[3] = {h.z, h.y * 0.5f, h.x};
  float t0 = 0, t1 = far;
  for (int k = 0; k < 3; k++) {
    if (std::fabs(ld[k]) < 1e-6f) { if (std::fabs(lo[k]) > hh[k]) return false; continue; }
    float a = (-hh[k] - lo[k]) / ld[k], b = (hh[k] - lo[k]) / ld[k];
    if (a > b) std::swap(a, b);
    t0 = std::max(t0, a); t1 = std::min(t1, b);
    if (t0 > t1) return false;
  }
  t = t0;
  return true;
}
static float craftHp(CraftKind k) { return k == CK_BIKE ? 160 : k == CK_HUMMER ? 700 : k == CK_APACHE ? 900 : 650; }

void Match::craftBegin() {
  craft.clear(); dug.clear();
  heightsWere = def.map && def.map->country() ? def.map->heights : std::vector<float>();
  if (def.mode != M_WAR || !war.on()) return;
  auto put = [&](CraftKind k, int team, vec3 at, float yaw) {
    Craft c;
    c.kind = k; c.team = team; c.homeYaw = c.yaw = yaw;
    c.p = c.home = {at.x, world.ground(at.x, at.z, at.y + 4, 0.4f), at.z};
    c.hp = craftHp(k);
    c.mag = k == CK_BIKE ? 0 : 320;
    craft.push_back(c);
    logf("war: %s %d at %.0f %.0f", craftName(k), team, c.p.x, c.p.z);
  };
  for (int t = 0; t < 2; t++) {
    const vec3 b = war.base[t], f = flat(war.baseYaw[t]), r{f.z, 0, -f.x};
    const float y = war.baseYaw[t];
    put(CK_HUMMER, t, b + r * 16 + f * 12, y);
    put(CK_HUMMER, t, b - r * 16 + f * 12, y);
    put(CK_BIKE, t, b + r * 8 + f * 18, y);
    put(CK_BIKE, t, b - r * 8 + f * 18, y);
    put(CK_APACHE, t, b + r * 28 - f * 8, y);
    put(CK_JET, t, b - r * 32 - f * 8, y);
  }
  logf("war: %zu vehicles", craft.size());
}

int Match::craftNear(const Player& p, float reach) const {
  int best = -1;
  float bd = reach;
  for (size_t i = 0; i < craft.size(); i++) {
    const Craft& c = craft[i];
    if (!c.live) continue;
    const float d = std::hypot(c.p.x - p.p.x, c.p.z - p.p.z);
    if (d < bd && std::fabs(c.p.y - p.p.y) < 5) bd = d, best = (int)i;
  }
  return best;
}
bool Match::craftUse(Player& p) {
  if (p.ride != 255) {
    if (p.ride >= craft.size()) { p.ride = 255; return true; }
    Craft& c = craft[p.ride];
    const vec3 side{std::cos(c.yaw), 0, -std::sin(c.yaw)};
    vec3 q = c.p + side * (c.kind == CK_BIKE ? 1.2f : 2.4f) * (p.seat ? -1.0f : 1.0f);
    q.y = world.ground(q.x, q.z, c.p.y + 3, 0.3f) + 0.02f;
    if (!world.fits(q, 0.34f, 1.8f)) { q = c.p; q.y = world.ground(q.x, q.z, c.p.y + 4, 0.3f) + 0.02f; }
    if (p.seat < 2) c.seat[p.seat] = 255;
    p.ride = 255; p.seat = 0; p.p = q; p.v = {}; p.ground = true; p.st = STANDS_UP;
    return true;
  }
  const int i = craftNear(p, 5.5f);
  if (i < 0) return false;
  Craft& c = craft[(size_t)i];
  for (int s : c.seat) if (s != 255 && s < (int)pl.size() && foes(p, pl[s])) return false;
  int s = c.seat[0] == 255 ? 0 : craftSeats(c.kind) > 1 && c.seat[1] == 255 ? 1 : -1;
  if (s < 0) return false;
  c.seat[s] = p.id; c.team = p.team;
  p.ride = (u8)i; p.seat = (u8)s; p.v = {};
  logf("ride: %s takes %s seat %d yaw %.0f", p.name.c_str(), craftName(c.kind), s, c.yaw * 180 / PI);
  return true;
}
void Match::craftOut(Player& p) {
  if (p.ride == 255) return;
  if (p.ride < craft.size() && p.seat < 2 && craft[p.ride].seat[p.seat] == p.id) craft[p.ride].seat[p.seat] = 255;
  p.ride = 255; p.seat = 0;
}
bool Match::craftShot(vec3 from, vec3 dir, float far, float& t, int& which) const {
  which = -1; t = far;
  for (size_t i = 0; i < craft.size(); i++) {
    float hit = 0;
    if (craft[i].live && hitCraft(craft[i], from, dir, t, hit)) t = hit, which = (int)i;
  }
  return which >= 0;
}
void Match::craftRide(Player& p, const Cmd& c) {
  if (p.ride >= craft.size() || !craft[p.ride].live) { craftOut(p); return; }
  Craft& k = craft[p.ride];
  const u32 pressed = c.b & ~p.was;
  p.yaw = c.yaw; p.pitch = clampv(c.pitch, -1.5f, 1.5f);
  if (pressed & BT_USE) { craftUse(p); p.was = c.b; return; }
  const vec3 s = craftSeat(k.kind, p.seat), f = flat(k.yaw), r{f.z, 0, -f.x};
  p.p = k.p + r * s.x + vec3(0, s.y, 0) + f * -s.z;
  p.v = k.v; p.ground = false; p.st = STANDS_UP; p.aiming = (c.b & BT_AIM) != 0;
  const bool gunner = p.seat == 1 && k.kind == CK_HUMMER;
  const bool pilotGun = p.seat == 0 && (k.kind == CK_APACHE || k.kind == CK_JET);
  if (gunner || pilotGun) {
    if (k.cool > 0) k.cool -= TICK;
    if ((c.b & BT_FIRE) && k.cool <= 0 && k.mag > 0) {
      k.cool = k.kind == CK_JET ? 0.07f : 0.09f; k.mag--;
      GunDef d;
      d.damage = gunner ? 42 : k.kind == CK_JET ? 32 : 26; d.pvp = 1; d.head = 1.5f; d.power = 2.4f; d.range = gunner ? 620 : 500; d.pellets = 1; d.pierce = 2;
      fireCraft(p, d, gunner ? 0.006f : 0.012f);
    }
  } else if (p.seat == 1) hands(p, c.b, pressed);
  else hands(p, c.b & ~(BT_FIRE | BT_AIM), pressed);
  p.was = c.b;
}
void Match::fireCraft(Player& p, const GunDef& d, float spread) {
  p.fired++; p.shotT = 0; p.guardT = 0;
  Rng r((u64)p.fired * 7919 ^ (u64)p.id << 20 ^ (u64)(time * 60));
  const float a = r.f() * TAU, q = std::sqrt(r.f()) * spread;
  vec3 dir = lookDir(p.yaw + std::cos(a) * q, p.pitch + std::sin(a) * q);
  vec3 from = p.p + vec3(0, 0.35f, 0) + flat(p.yaw) * 1.4f;
  RayHit h;
  float wt = world.ray(from, dir, d.range, h) ? h.t : d.range;
  int ci = -1; float ct = wt;
  if (craftShot(from, dir, wt, ct, ci) && ci != p.ride) { craftHurt(ci, d.damage, p.id, from + dir * ct); wt = ct; }
  else ci = -1;
  Player* hit = nullptr; float ht = wt; bool head = false;
  for (auto& e : pl) {
    if (!e.used || !e.alive || !foes(p, e)) continue;
    float t; bool hd;
    if (!rayBody(e, from, dir, ht, t, hd)) continue;
    ht = t; hit = &e; head = hd;
  }
  vec3 end = from + dir * (hit ? ht : wt);
  if (hit) {
    float much = d.damage * (head ? d.head : 1);
    emit({Ev::FLESH, hit->id, p.id, p.held().item, head, end, {}, dir, d.power});
    hurt(*hit, much, p.id, p.held().item, head, dir, end);
  } else if (ci >= 0) emit({Ev::IMPACT, NOONE, p.id, p.held().item, 1, end, {}, dir, d.power, 1, Stuff::METAL});
  else if (h.t <= wt + 0.02f) emit({Ev::IMPACT, NOONE, p.id, p.held().item, 0, from + dir * h.t, {}, h.n, d.power, 1, h.stuff});
  emit({Ev::SHOT, p.id, NOONE, p.held().item, 0, from, {}, dir});
  emit({Ev::TRACE, p.id, NOONE, p.held().item, 0, from, end, dir});
}
void Match::craftHurt(int i, float much, int by, vec3 at) {
  if (i < 0 || i >= (int)craft.size()) return;
  Craft& c = craft[(size_t)i];
  if (!c.live || much <= 0) return;
  c.hp -= much;
  if (c.hp > 0) return;
  c.live = false; c.back = 40;
  emit({Ev::BLAST, NOONE, by, 0, 0, c.p + vec3(0, 1, 0), {}, {}, 8});
  for (int s : c.seat) if (s != 255 && s < (int)pl.size()) {
    Player& q = pl[s];
    q.ride = 255; q.seat = 0; q.guardT = 0;
    hurt(q, 220, by, guns.c4, false, {0, 1, 0}, at);
  }
  c.seat[0] = c.seat[1] = 255;
  blast(c.p + vec3(0, 0.6f, 0), 8, 140, by, guns.grenade, 1.5f);
}
void Match::craftStep() {
  if (craft.empty()) return;
  const float dt = TICK;
  for (size_t i = 0; i < craft.size(); i++) {
    Craft& c = craft[i];
    if (!c.live) {
      if ((c.back -= dt) <= 0) {
        c.live = true; c.p = c.home; c.v = {}; c.yaw = c.homeYaw; c.pitch = c.roll = 0;
        c.hp = craftHp(c.kind); c.mag = 320; c.seat[0] = c.seat[1] = 255;
        c.team = (int)i < 6 ? 0 : 1;
      }
      continue;
    }
    const bool air = c.kind == CK_APACHE || c.kind == CK_JET;
    Player* driver = c.seat[0] != 255 && c.seat[0] < (int)pl.size() && pl[c.seat[0]].alive && pl[c.seat[0]].ride == (u8)i ? &pl[c.seat[0]] : nullptr;
    const u32 b = driver ? driver->cmd.b : 0;
    const float go = (b & BT_FWD ? 1.0f : 0) - (b & BT_BACK ? 1.0f : 0);
    const float turn = (b & BT_RIGHT ? 1.0f : 0) - (b & BT_LEFT ? 1.0f : 0);
    if (!air) {
      const float most = c.kind == CK_BIKE ? ((b & BT_SPRINT) ? 27.0f : 21.0f) : ((b & BT_SPRINT) ? 23.0f : 17.0f);
      const float speed = std::hypot(c.v.x, c.v.z);
      if (driver) {
        c.yaw = wrapA(c.yaw + turn * (c.kind == CK_BIKE ? 2.0f : 1.45f) * dt * clampv(speed / 5.0f, 0.3f, 1.0f) * (go < 0 ? -1.0f : 1.0f));
        const vec3 f = flat(c.yaw);
        float now = c.v.x * f.x + c.v.z * f.z;
        now += (go * most - now) * std::min(1.0f, dt * (go == 0 ? 2.4f : 1.5f));
        c.v.x = f.x * now; c.v.z = f.z * now;
      } else { c.v.x *= 1 - dt * 1.8f; c.v.z *= 1 - dt * 1.8f; }
      vec3 q = c.p + c.v * dt;
      const float g = world.ground(q.x, q.z, c.p.y + 1.4f, 0.45f);
      if (g > c.p.y + 1.5f || (c.kind != CK_BIKE && !world.fits({q.x, g, q.z}, 1.15f, 1.5f))) { c.v = {}; q = c.p; }
      q.y = g;
      const float edge = def.map->gridHalf - 10;
      q.x = clampv(q.x, -edge, edge); q.z = clampv(q.z, -edge, edge);
      c.p = q; c.pitch = 0;
      c.roll += ((c.kind == CK_BIKE ? -turn * 0.4f : 0) - c.roll) * std::min(1.0f, dt * 6);
    } else {
      c.rotor += dt * (c.kind == CK_APACHE ? 26 : 36);
      if (driver) {
        c.yaw = driver->yaw;
        c.pitch += (clampv(driver->pitch, -0.65f, 0.5f) - c.pitch) * std::min(1.0f, dt * 2.4f);
        c.roll += (-turn * 0.4f - c.roll) * std::min(1.0f, dt * 3);
        const float most = c.kind == CK_JET ? 72.0f : 40.0f;
        const float lift = c.kind == CK_APACHE ? ((b & BT_JUMP ? 1.0f : 0) - (b & BT_CROUCH ? 1.0f : 0)) * 11 : 0;
        vec3 want = lookDir(c.yaw, c.kind == CK_JET ? c.pitch : c.pitch * 0.4f) * (c.kind == CK_JET ? (go > 0 ? most : most * 0.5f) : (go > 0 ? most : go < 0 ? most * 0.3f : 0)) + vec3(0, lift, 0);
        c.v += (want - c.v) * std::min(1.0f, dt * (c.kind == CK_JET ? 0.9f : 1.5f));
      } else if (c.kind == CK_APACHE) { c.v.x *= 1 - dt * 0.5f; c.v.z *= 1 - dt * 0.5f; c.v.y -= 6 * dt; }
      else { c.v = lookDir(c.yaw, -0.2f) * 36; }
      c.p += c.v * dt;
      const float g = world.ground(c.p.x, c.p.z, c.p.y + 3, 1.0f) + (c.kind == CK_APACHE ? 1.7f : 1.5f);
      if (c.p.y < g) {
        const bool hard = c.v.y < -16;
        c.p.y = g; c.v.y = std::max(0.0f, c.v.y);
        if (hard) craftHurt((int)i, 800, driver ? driver->id : NOONE, c.p);
      }
      const float edge = def.map->gridHalf - 8;
      c.p.x = clampv(c.p.x, -edge, edge); c.p.z = clampv(c.p.z, -edge, edge); c.p.y = std::min(c.p.y, 210.0f);
    }
    for (int s = 0; s < 2; s++) if (c.seat[s] != 255) {
      if (c.seat[s] >= (int)pl.size() || !pl[c.seat[s]].alive) c.seat[s] = 255;
    }
    if (!air && std::hypot(c.v.x, c.v.z) > 9) for (auto& q : pl) {
      if (!q.used || !q.alive || q.ride != 255) continue;
      if (std::hypot(q.p.x - c.p.x, q.p.z - c.p.z) < (c.kind == CK_BIKE ? 1.15f : 2.4f) && std::fabs(q.p.y - c.p.y) < 2.2f) {
        q.guardT = 0;
        hurt(q, 35 + std::hypot(c.v.x, c.v.z) * 3.5f, driver ? driver->id : NOONE, 0, false, normalize(c.v + vec3(0, 0.01f, 0)), q.p + vec3(0, 1, 0));
      }
    }
  }
}
void Match::craftBots() {
  if (craft.empty() || phase != PLAY) return;
  for (auto& m : minds) {
    Player& p = pl[m->who];
    if (!p.alive || !p.bot) continue;
    if (p.ride != 255 && p.ride < craft.size()) {
      Craft& c = craft[p.ride];
      Cmd& k = p.cmd;
      k.b = 0; k.free = false; k.slot = -1;
      if (p.seat == 0) {
        vec3 to = war.fronts.empty() ? c.p + flat(c.yaw) * 40 : war.fronts[(size_t)(p.squad + p.team) % war.fronts.size()].at;
        float bd = 1e9f;
        if (c.kind == CK_APACHE || c.kind == CK_JET) for (auto& o : craft) if (o.live && o.team != c.team && (o.kind == CK_APACHE || o.kind == CK_JET)) {
          const float d = dist(o.p, c.p);
          if (d < bd) bd = d, to = o.p + o.v * 0.5f;
        }
        const float want = std::atan2(-(to.x - c.p.x), -(to.z - c.p.z));
        k.yaw = want;
        k.pitch = (c.kind == CK_JET || c.kind == CK_APACHE) ? clampv(std::atan2(to.y + 8 - c.p.y, std::max(1.0f, std::hypot(to.x - c.p.x, to.z - c.p.z))), -0.45f, 0.35f) : 0;
        const float off = wrapA(want - c.yaw);
        k.b |= BT_FWD;
        if (off > 0.07f) k.b |= BT_RIGHT; else if (off < -0.07f) k.b |= BT_LEFT;
        if (c.kind == CK_APACHE && c.p.y < world.ground(c.p.x, c.p.z, c.p.y + 2, 1) + 32) k.b |= BT_JUMP;
        if ((c.kind == CK_JET || c.kind == CK_APACHE) && bd < 420) k.b |= BT_FIRE;
        if (c.kind <= CK_BIKE && war.fronts.size() && std::hypot(to.x - c.p.x, to.z - c.p.z) < 28 && m->rng.chance(0.008f)) k.b |= BT_USE;
      } else {
        int foe = NOONE; float bd = 240;
        for (auto& e : pl) if (e.used && e.alive && foes(p, e)) {
          const float d = dist(e.p, p.p);
          if (d < bd && world.clear(p.p + vec3(0, 1.1f, 0), e.p + vec3(0, 1.1f, 0))) bd = d, foe = e.id;
        }
        float wantYaw = c.yaw, wantPitch = 0;
        if (foe != NOONE) {
          vec3 d = pl[foe].p + vec3(0, 1.1f, 0) - (p.p + vec3(0, 1.1f, 0));
          wantYaw = std::atan2(-d.x, -d.z); wantPitch = std::atan2(d.y, std::hypot(d.x, d.z)); k.b |= BT_FIRE | BT_AIM;
        }
        k.yaw = wrapA(p.yaw + wrapA(wantYaw - p.yaw) * std::min(1.0f, TICK * 7));
        k.pitch = p.pitch + (wantPitch - p.pitch) * std::min(1.0f, TICK * 7);
      }
      p.yaw = k.yaw; p.pitch = k.pitch;
      continue;
    }
    if (p.kit.klass == 3) continue;
    const int i = craftNear(p, 5.2f);
    if (i < 0) continue;
    Craft& c = craft[(size_t)i];
    const bool air = c.kind == CK_APACHE || c.kind == CK_JET;
    const bool want = c.seat[0] == 255 || (craftSeats(c.kind) > 1 && c.seat[1] == 255 && c.seat[0] != 255);
    if (!want) continue;
    if (air && c.seat[0] != 255) continue;
    if (!m->rng.chance(c.seat[0] == 255 ? 0.02f : 0.03f)) continue;
    craftUse(p);
  }
}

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
bool Match::c4Out(const Player& p) const {
  for (auto& t : thrown) if (t.live && t.set && t.item == guns.c4 && t.by == p.id) return true;
  return false;
}
void Match::blowC4(Player& p) {
  bool any = false;
  for (auto& t : thrown) if (t.live && t.set && t.item == guns.c4 && t.by == p.id) {
    t.live = false; any = true;
    blast(t.p + vec3(0, 0.25f, 0), 7.2f, 55, p.id, guns.c4, 2.0f);
    dig(t.p, 3.2f, 1.65f);
  }
  if (!any) return;
  emit({Ev::CHARGE, p.id, p.id, guns.c4, 2, p.p});
  for (auto& s : p.slot) if (s.item == guns.c4) { s.spare = s.full > 0 ? s.full : 2; break; }
}

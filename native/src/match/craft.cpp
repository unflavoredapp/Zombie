// Vehicles: where they stand, who gets into which seat of them, what their guns do, how much they bear, and what becomes of them. How they go: drive.cpp. What those
// who are no players do in them: crews.cpp.
#include "match.h"
#include "../base/log.h"
#include <algorithm>

static constexpr float BACK_T = 38, WRECK_T = 24, SEAT_T = 0.35f;      // s until one that is gone is there again; how long its wreck lies about; until one may get out again
static vec3 flat(float yaw) { return {-std::sin(yaw), 0, -std::cos(yaw)}; }

// ---------------------------------------------------------------- where they stand
struct Wanted { CraftKind k; float ahead, beside; };
static const Wanted WANTED[] = {{CK_TANK, 12, -5}, {CK_TANK, 12, 5}, {CK_JEEP, 2, -6}, {CK_JEEP, 2, 6}, {CK_JEEP, 2, 0}, {CK_WASP, -2, -24}, {CK_JET, 6, 24}, {CK_BIKE, 8, -11.5f}, {CK_BIKE, 8, 11.5f}, {CK_BIKE, 8, 13.4f}};
// how much ground one takes up: half as wide, how far ahead and behind (what turns over it counted in)
static vec3 plot(CraftKind k) {
  const CraftDef& D = craftOf(k);
  return {std::max(D.wide, D.blade * 0.94f), std::max(-D.front, D.blade * 0.94f - D.hub.z), std::max(D.rear, D.blade * 0.94f + D.hub.z)};
}
bool Match::padAt(CraftKind k, int team, vec3& at, float& yaw) const {
  const CraftDef& D = craftOf(k);
  const vec3 base = war.base[team], P = plot(k), f = flat(war.baseYaw[team]), r{-f.z, 0, f.x}, want = at;
  yaw = war.baseYaw[team];
  float best = 1e9f;
  vec3 to;
  for (int i = -15; i <= 13; i++) for (int j = -17; j <= 17; j++) {
    const vec3 c = base + f * (i * 2.5f) + r * (j * 2.5f);
    const float off = std::hypot(c.x - want.x, c.z - want.z);
    if (off >= best) continue;
    // ---- clear of those that stand there already
    bool ok = true;
    for (auto& o : pads) if (o.team == team) {
      const vec3 Q = plot(o.kind), d = c - o.at;
      const float x = std::fabs(dot(d, r)), z = dot(d, f);
      if (x < P.x + Q.x + 0.8f && z < P.y + Q.z + 1.2f && -z < P.z + Q.y + 1.2f) { ok = false; break; }
    }
    if (!ok || (!D.air() && !roads.goes(c))) continue;
    // ---- level, dry, nothing on it or over it
    float lo = 1e9f, hi = -1e9f;
    const float w = std::max(0.3f, P.x - 0.5f);
    for (float z = -P.z + 0.3f; ok && z <= P.y; z += 1.5f) for (float x = -w; ok && x <= w + 0.01f; x += std::max(0.6f, w / 3)) {
      const vec3 q = c + r * x + f * z;
      const float g = def.map->groundAt(q.x, q.z);
      const bool under = std::fabs(x) < D.wide + 0.2f && z < -D.front + 0.2f && -z < D.rear + 0.2f;
      if (under) lo = std::min(lo, g), hi = std::max(hi, g);
      ok = hi - lo < (D.air() ? 0.5f : 0.9f) && def.map->waterTop(q.x, q.z) < g && world.fits({q.x, world.ground(q.x, q.z, g + 0.2f, 0.4f) - 0.2f, q.z}, 0.9f, std::max(D.high, D.hub.y) + 0.9f);
    }
    if (!ok) continue;
    best = off; to = c;
  }
  if (best > 60) return false;
  at = {to.x, world.ground(to.x, to.z, def.map->groundAt(to.x, to.z) + 0.3f, 0.4f), to.z};
  return true;
}
void Match::craftBegin() {
  craft.clear(); pads.clear(); dug.clear();
  heightsWere = def.map && def.map->country() ? def.map->heights : std::vector<float>();
  for (auto& p : pl) p.ride = 255, p.shut = false;
  if (def.mode != M_WAR || !war.on() || !def.map->country()) return;
  std::vector<vec3> ends;
  for (auto& f : war.fronts) ends.push_back(f.at);
  ends.push_back(war.base[0]); ends.push_back(war.base[1]);
  roads.build(world, *def.map, ends);
  for (int t = 0; t < 2; t++) {
    const vec3 f = flat(war.baseYaw[t]), r{-f.z, 0, f.x};
    for (auto& w : WANTED) {
      if (!craftMade[w.k]) continue;
      Pad P;
      P.kind = w.k; P.team = t; P.at = war.base[t] + f * w.ahead + r * w.beside;
      if (!padAt(w.k, t, P.at, P.yaw)) { logf("war: no room for a %s of side %d", craftName(w.k), t); continue; }
      P.craft = (int)craft.size();
      Craft c;
      c.id = P.craft; c.kind = P.kind; c.pad = (int)pads.size();
      pads.push_back(P);
      craft.push_back(c);
      bring(craft.back());
    }
    // (nobody comes in where one of them stands)
    auto& camp = war.camp[t];
    for (size_t i = 0; i < camp.size() && camp.size() > 6;) {
      bool in = false;
      for (auto& P : pads) if (P.team == t) { const vec3 d = camp[i] - P.at; const CraftDef& D = craftOf(P.kind); in |= std::fabs(dot(d, r)) < D.wide + 0.7f && dot(d, f) < -D.front + 0.7f && -dot(d, f) < D.rear + 0.7f; }
      if (in) camp.erase(camp.begin() + (long)i); else i++;
    }
  }
  logf("war: %zu vehicles", craft.size());
  for (auto& P : pads) logf("war: %s of side %d at %.1f %.1f %.1f", craftName(P.kind), P.team, P.at.x, P.at.y, P.at.z);
}
void Match::bring(Craft& c) {
  const Pad& P = pads[(size_t)c.pad];
  const int id = c.id, pad = c.pad;
  const CraftKind kind = c.kind;
  c = Craft();
  c.id = id; c.pad = pad; c.kind = kind; c.state = CS_LIVE; c.hpNow = c.d().hp; c.hp = 1; c.team = (i8)P.team; c.paint = (u8)std::max(0, P.team);
  c.q = axisAngle({0, 1, 0}, P.yaw);
  c.p = P.at + rotate(c.q, c.d().com) + vec3(0, 0.05f, 0);
  c.wantYaw = P.yaw;
  for (int m = 0; m < c.d().mounts; m++) { const MountDef& g = c.d().mount[m]; c.gun[m].left = g.clip; c.gun[m].left2 = g.clip2; c.aim[m].left = (u8)g.clip; c.aim[m].left2 = (u8)g.clip2; c.aim[m].load = c.aim[m].load2 = 1; }
  emit({Ev::CRAFT, NOONE, NOONE, id, 1, P.at});
}

// ---------------------------------------------------------------- in and out
int Match::seatFor(const Craft& c, const Player& p) const {
  const int n = c.d().seats;
  for (int s = 0; s < n; s++) if (c.who[s] != NOONE && foes(p, pl[c.who[s]])) return -1;      // (none of the other side in it)
  for (int s = 0; s < n; s++) if (c.who[s] == NOONE) return s;
  // (a player has the place of one who is none)
  if (!p.bot) for (int s = n - 1; s > 0; s--) if (pl[c.who[s]].bot) return s;
  return -1;
}
int Match::toBoard(const Player& p) const {
  if (p.ride != 255 || !p.alive || p.swim || p.sweptT > 0 || p.rideT > 0 || phase == OVER) return -1;
  int best = -1;
  float bd = 1.7f;
  const vec3 look = lookDir(p.yaw, 0);
  for (auto& c : craft) {
    if (!c.live() || length2(c.p - p.p) > 150 || length(c.v) > 6 || c.up().y < 0.3f) continue;
    const float d = nearCraft(c, p.p + vec3(0, 1.0f, 0));
    if (d > bd || seatFor(c, p) < 0) continue;
    const vec3 to = c.p - p.p;
    if (d > 0.6f && dot(normalize(vec3(to.x, 0, to.z)), look) < 0.05f) continue;                 // (he looks at it, more or less)
    bd = d; best = c.id;
  }
  return best;
}
bool Match::board(Player& p, int k, int seat) {
  if (k < 0 || k >= (int)craft.size() || !p.alive) return false;
  Craft& c = craft[(size_t)k];
  if (!c.live()) return false;
  if (seat < 0) seat = seatFor(c, p);
  if (seat < 0 || seat >= c.d().seats) return false;
  const int had = c.who[seat], from = p.ride == k ? p.seat : -1;
  if (had != NOONE) {
    if (had == p.id || p.bot || !pl[(size_t)had].bot || foes(p, pl[(size_t)had])) return false;
    // (he goes where the player comes from, or out of it)
    if (from >= 0) { c.who[seat] = c.who[from] = 255; Player& q = pl[(size_t)had]; q.ride = 255; c.who[from] = (u8)q.id; q.ride = (u8)k; q.seat = (u8)from; q.rideT = SEAT_T; carry(q); }
    else alight(pl[(size_t)had]);
  } else if (from >= 0) c.who[from] = 255;
  else if (p.ride != 255) craftOut(p);
  c.who[seat] = (u8)p.id; c.asleep = false; c.alone = 0; c.team = (i8)p.team;
  p.ride = (u8)k; p.seat = (u8)seat; p.rideT = SEAT_T; p.reloadT = p.useT = p.actT = p.helpT = 0; p.slideT = 0; p.throwT = p.meleeT = -1; p.aiming = p.sprinting = p.torch = false; p.guardT = std::min(p.guardT, 1.0f);
  if (c.d().seat[seat].job == SJ_DRIVES) { c.go = c.turn = c.rise = c.side = 0; c.wantYaw = c.yaw(); c.wantPitch = 0; }
  // (what one shoots with sitting down)
  if (c.d().seat[seat].mount < 0 && kindOf(p.held().item) != IK_GUN) for (int s = 0; s < 2; s++) if (kindOf(p.slot[s].item) == IK_GUN) { p.back = p.cur; p.cur = s; p.switchT = 0.42f; break; }
  carry(p);
  emit({Ev::BOARD, p.id, NOONE, k, 1 + seat, p.p});
  return true;
}
void Match::craftOut(Player& p) {
  if (p.ride == 255) return;
  if (p.ride < craft.size() && craft[p.ride].who[p.seat] == p.id) {
    Craft& c = craft[p.ride];
    c.who[p.seat] = 255;
    if (c.d().seat[p.seat].job == SJ_DRIVES) c.go = c.turn = c.rise = c.side = 0, c.brake = false;
  }
  p.ride = 255; p.seat = 0; p.shut = false;
}
void Match::alight(Player& p) {
  if (p.ride == 255 || p.ride >= craft.size()) { craftOut(p); return; }
  Craft& c = craft[p.ride];
  const CraftDef& D = c.d();
  const SeatDef& S = D.seat[p.seat];
  const int k = p.ride;
  const vec3 seat = c.seatAt(p.seat);
  craftOut(p);
  p.rideT = 0.6f;
  // (out on his own side of it, or on the other, behind it, before it; and if there is no room anywhere, on top)
  const float w = std::max(D.wide * (D.air() ? 0.8f : 1.0f), std::fabs(seat.x)) + 0.60f, s = seat.x > 0.05f || (S.pose == SP_INSIDE && p.id & 1) ? 1.0f : -1.0f, z = clampv(seat.z, D.front + 0.6f, std::min(D.rear, 2.2f));
  const vec3 spots[] = {{s * w, 0, z}, {-s * w, 0, z}, {s * w, 0, z + 1.2f}, {s * w, 0, z - 1.2f}, {-s * w, 0, z + 1.2f}, {-s * w, 0, z - 1.2f}, {0, 0, (D.air() ? 2.6f : D.rear) + 0.7f}, {0, 0, D.front - 0.8f}};
  bool put_ = false;
  const vec3 from = c.at({seat.x, std::max(1.0f, seat.y + 0.3f), z});
  for (vec3 q : spots) {
    vec3 to = c.at(q);
    const float g = world.ground(to.x, to.z, c.foot().y + 0.6f, 0.2f);
    to.y = std::max(g + 0.02f, c.foot().y);
    if (to.y - g > 0.9f) to.y = c.foot().y + 0.4f;          // (in the air)
    if (!world.fits(to, 0.34f, 1.75f) || !world.clear(from, to + vec3(0, 1.0f, 0))) continue;
    bool in = false;
    for (auto& o : craft) if (o.id != k && o.state != CS_AWAY && nearCraft(o, to + vec3(0, 0.9f, 0)) < 0.4f) in = true;
    if (in) continue;
    p.p = to; put_ = true;
    break;
  }
  if (!put_) p.p = c.at({0, D.high + 0.3f, 0});
  p.v = c.speedAt(p.p) * 0.9f; p.ground = false; p.st = STANDS_UP; p.switchT = 0.42f; p.was = p.cmd.b;
  emit({Ev::BOARD, p.id, NOONE, k, 0, p.p});
}
bool Match::craftUse(Player& p) {
  if (p.ride != 255) { alight(p); return true; }
  const int k = toBoard(p);
  return k >= 0 && board(p, k);
}
// where somebody in it is, then
void Match::carry(Player& p) {
  const Craft& c = craft[p.ride];
  const SeatDef& S = c.d().seat[p.seat];
  const vec3 at = c.at(c.seatAt(p.seat));
  p.shut = S.pose == SP_INSIDE;
  p.p = S.pose == SP_STANDS ? at : at - vec3(0, 0.50f, 0);
  p.v = c.speedAt(at); p.ground = true; p.swim = false; p.st = S.pose == SP_STANDS ? STANDS_UP : CROUCHES;
}
void Match::hold(const CraftNow& c, int seat, float& yaw) {
  const SeatDef& S = c.d().seat[seat];
  if (S.left >= PI || S.right >= PI) return;
  const vec3 f = rotate(c.q * c.seatTurn(seat), vec3(0, 0, -1));
  const float at = std::atan2(-f.x, -f.z);
  yaw = std::remainder(at + clampv(std::remainder(yaw - at, TAU), -S.right, S.left), TAU);
}

// ---------------------------------------------------------------- what whoever sits in it does
void Match::craftRide(Player& p, const Cmd& cmd) {
  if (p.ride >= craft.size() || !craft[p.ride].live()) { craftOut(p); return; }
  Craft& c = craft[p.ride];
  const CraftDef& D = c.d();
  const u32 b = cmd.b, pressed = b & ~p.was;
  p.yaw = cmd.yaw; p.pitch = clampv(cmd.pitch, -1.5f, 1.5f);
  if (p.rideT > 0) p.rideT -= TICK;
  if (pressed & BT_USE && p.rideT <= 0) { alight(p); p.was = b; return; }
  // ---- another seat
  if (cmd.seat >= 0 && cmd.seat < D.seats && cmd.seat != p.seat && p.rideT <= 0 && board(p, p.ride, cmd.seat)) { p.was = b; return; }
  const SeatDef& S = D.seat[p.seat];
  if (S.job == SJ_DRIVES) {
    auto two = [&](u32 a, u32 o) { return (b & a ? 1.0f : 0) - (b & o ? 1.0f : 0); };
    if (cmd.helm) c.go = cmd.go, c.turn = cmd.turn, c.rise = cmd.rise, c.side = cmd.side;
    else c.go = two(BT_FWD, BT_BACK), c.turn = two(BT_LEFT, BT_RIGHT), c.side = -c.turn, c.rise = two(BT_JUMP, BT_CROUCH);
    c.brake = !D.air() && b & BT_JUMP;
    c.wantYaw = cmd.yaw; c.wantPitch = p.pitch;
    if (c.go != 0 || c.turn != 0 || c.rise > 0) c.asleep = false;
  }
  if (S.mount >= 0) { p.aiming = b & BT_AIM; aim(c, S.mount, p, cmd); }
  else if (S.job == SJ_RIDES) {
    // (his own weapon in his hands: he has them free)
    hold(c, p.seat, p.yaw);
    p.aiming = (b & BT_AIM) && aimable(p);
    const GunDef* d = guns.of(p.held().item);
    if (cmd.slot >= 0 && cmd.slot < SLOTS && cmd.slot != p.cur && p.slot[cmd.slot].item && kindOf(p.slot[cmd.slot].item) == IK_GUN) { p.back = p.cur; p.cur = cmd.slot; p.switchT = 0.42f; p.reloadT = 0; p.heat = 0; emit({Ev::SWITCH, p.id, NOONE, p.held().item}); }
    else if (kindOf(p.held().item) == IK_GUN && d) hands(p, b & ~(u32)BT_MELEE, pressed & ~(u32)BT_MELEE);
    if (p.switchT > 0) p.switchT -= 0;
  }
  p.was = b;
}
// ---- one of its guns: round to where he looks, as fast as it can, and what it fires
void Match::aim(Craft& c, int k, Player& p, const Cmd& cmd) {
  const MountDef& g = c.d().mount[k];
  CraftNow::Aim& a = c.aim[k];
  Craft::Gun& u = c.gun[k];
  const vec3 pin = c.at(c.pin(k));
  const vec3 want = cmd.aims && length2(cmd.at - pin) > 9 ? normalize(cmd.at - pin) : lookDir(cmd.yaw, clampv(cmd.pitch, -1.5f, 1.5f));
  const vec3 l = rotate(conj(c.q * (g.on >= 0 ? c.turned(g.on) : quat()) * axisAngle({0, 1, 0}, g.yaw0)), want);
  float y = std::atan2(-l.x, -l.z), x = std::atan2(l.y, std::hypot(l.x, l.z));
  if (g.left < PI) y = clampv(y, -g.right, g.left);
  const float dy = g.left < PI ? y - a.yaw : std::remainder(y - a.yaw, TAU);
  a.yaw += clampv(dy, -g.rate * TICK, g.rate * TICK);
  if (g.left >= PI) a.yaw = std::remainder(a.yaw, TAU);
  a.pitch += clampv(clampv(x, -g.down, g.up) - a.pitch, -g.rise * TICK, g.rise * TICK);
  // ---- which of the two he has his hand on
  if (g.item2 && cmd.slot >= 0) { const bool to = cmd.slot == 1 ? true : cmd.slot == 0 ? false : a.other; if (to != a.other) a.other = to, emit({Ev::SWITCH, p.id, NOONE, a.other ? g.item2 : g.item}); }
  const GunDef* d = guns.of(a.other ? g.item2 : g.item);
  if (!d || phase != PLAY || p.rideT > 0 || !(cmd.b & BT_FIRE)) return;
  const bool other = a.other, clipped = (other ? g.clip2 : g.clip) > 0;
  float& cool = other ? u.cool2 : u.cool;
  int& left = other ? u.left2 : u.left;
  if (cool > 0 || (clipped ? left <= 0 : a.hot)) return;
  if (c.d().air() && c.d().seat[p.seat].job == SJ_DRIVES && c.on > 1) return;                      // (not while it stands on the ground)
  const vec3 from = c.muzzle(k, other, u.shots);
  // (it goes to what lies under his cross, as far as the gun can be brought to that)
  vec3 way = c.bore(k);
  const vec3 to = cmd.aims ? cmd.at - from : want * 400.0f;
  // (what falls on its way is aimed so much higher: its computer knows how far that is)
  if (const float t = length(to); t > 3) {
    const vec3 n = to / t;
    if (dot(n, way) > std::cos(g.loose > 0 ? g.loose : 0.03f)) way = n;
    if (d->rocketSpeed > 0 && d->drop > 0) way = normalize(way + vec3(0, 0.5f * d->drop * t / (d->rocketSpeed * d->rocketSpeed), 0));
  }
  p.shotT = 0; p.guardT = 0; p.fired++; c.asleep = false;
  emit({Ev::SHOT, p.id, NOONE, d->id, 0, from, {}, way, (float)c.id, (float)k});
  u.shots++;
  cool = std::max(cool, -TICK) + d->rate;
  if (clipped && !(p.gm & GMB_AMMO)) { if (--left <= 0) (other ? u.load2 : u.load) = other ? g.fill2 : g.fill; } else if (clipped) cool = std::max(cool, d->id == CI_CANNON ? 0.6f : 0.0f);
  if (d->rocketSpeed > 0) {
    Thrown t;
    t.item = d->id; t.by = p.id; t.p = from; t.fuse = 6; t.live = true; t.id = ids++; t.off = c.id;
    t.v = normalize(way + rng.inBall() * d->spread) * d->rocketSpeed + (d->id == CI_CANNON ? vec3(0) : c.v * 0.7f);
    t.q = lookQuat(std::atan2(-t.v.x, -t.v.z), std::asin(clampv(t.v.y / std::max(1.0f, length(t.v)), -1.0f, 1.0f)));
    thrown.push_back(t);
    if (d->id == CI_CANNON) c.kick = way;                 // (it is pushed back by it: drive.cpp)
    return;
  }
  if (!(p.gm & GMB_AMMO)) a.heat += d->id == CI_HEAVY ? 0.026f : 0.0125f;
  if (a.heat >= 1 && !a.hot) a.hot = true, emit({Ev::MOUNT, p.id, NOONE, c.id, k, from, {}, {}, 0, 1});
  Rng r((u64)p.fired * 7919 ^ (u64)(time * 60) * 131 ^ (u64)p.id << 20);
  const float w = r.f() * TAU, q = std::sqrt(r.f()) * d->spread * (1 + 1.3f * a.heat);
  vec3 s, t;
  basisOf(way, s, t);
  bullet(p, *d, d->id, from, normalize(way + s * (std::cos(w) * q) + t * (std::sin(w) * q)), 1, 0);
}

// ---------------------------------------------------------------- hit, burning, gone
bool Match::craftShot(vec3 from, vec3 dir, float far, float& t, int& which, int skip, vec3* n, int* box) const {
  which = -1; t = far;
  for (auto& c : craft) {
    if (c.state == CS_AWAY || c.id == skip) continue;
    float hit = 0;
    vec3 k; int b = 0;
    if (hitCraft(c, from, dir, t, hit, &k, &b) && hit < t) { t = hit; which = c.id; if (n) *n = k; if (box) *box = b; }
  }
  return which >= 0;
}
// how much it matters where it strikes a tank: its front is thickest, its back thin
static float facing(const Craft& c, vec3 dir, int box) {
  if (c.kind != CK_TANK) return 1;
  const auto& B = c.d().box[clampv(box, 0, CRAFT_BOXES - 1)];
  const vec3 l = rotate(conj(B.on >= 0 ? c.q * c.turned(B.on) : c.q), dir);
  const float a = std::atan2(std::fabs(l.x), l.z);                                                  // (0: from ahead of it)
  return l.y < -0.75f ? 1.6f : a < 0.9f ? 1.0f : a < 2.35f ? 1.35f : 1.9f;
}
float Match::dentOf(const Craft& c, const GunDef* d, int item, vec3 dir, int box) const {
  if (!d) return 0;
  //                                    jeep   bike   tank   wasp   jet
  static const float SMALL[CRAFT_KINDS] = {0.30f, 0.90f, 0.0f, 0.40f, 0.45f}, HEAVY[CRAFT_KINDS] = {0.62f, 1.30f, 0.035f, 0.32f, 0.42f};
  const float much = d->damage * d->pvp;
  if (item == CI_HEAVY || item == CI_CHAIN || item == CI_JETGUN) return much * HEAVY[c.kind] * (c.kind == CK_TANK && item != CI_HEAVY ? 3.0f * facing(c, dir, box) : 1);
  // (a rifle for large game does more, one for tanks what it is made for)
  if (d->key == "AT_RIFLE") return c.kind == CK_TANK ? 45 * facing(c, dir, box) : 110;
  return much * SMALL[c.kind] * (d->power > 3 ? 2.2f : 1.0f);
}
void Match::craftHurt(int i, float much, int by, int item, vec3 at) {
  if (i < 0 || i >= (int)craft.size()) return;
  Craft& c = craft[(size_t)i];
  if (!c.live() || much <= 0 || phase == OVER || phase == WARMUP) return;
  // (one's own standing about: nobody has anything of breaking it)
  if (by != NOONE && by < (int)pl.size() && c.team == pl[(size_t)by].team && c.crew() == 0) return;
  for (u8 w : c.who) if (w != 255 && pl[w].gm & GMB_GOD) return;
  c.hpNow -= much; c.asleep = false;
  if (much > 4) c.hurtT = 0;
  if (by != NOONE) { c.lastBy = by; c.lastItem = item; c.lastT = (float)time; if (much >= 1.5f) emit({Ev::MARK, by, NOONE, item, c.hpNow <= 0 ? 2 : 1, at, {}, {}, 0, much}); }
  c.hp = sat(c.hpNow / c.d().hp);
  if (c.hpNow <= 0) blowUp(c);
}
void Match::craftBlast(vec3 at, float reach, int by, int item, int on) {
  // what a burst of each does to one it goes off on, or right beside
  //                          jeep  bike tank  wasp  jet
  static const struct { int item; float much[CRAFT_KINDS]; } T[] = {
      {CI_CANNON, {900, 900, 340, 900, 900}}, {CI_ROCKETS, {190, 260, 66, 260, 260}}, {CI_GUIDED, {600, 600, 260, 700, 700}}, {-1 /* a rocket from the shoulder */, {600, 600, 330, 560, 560}},
      {-2 /* C4 */, {700, 700, 620, 800, 800}}, {-3 /* any other */, {150, 260, 26, 150, 160}}};
  const int row = item == CI_CANNON ? 0 : item == CI_ROCKETS ? 1 : item == CI_GUIDED ? 2 : item == guns.rpg ? 3 : item == guns.c4 ? 4 : 5;
  for (size_t i = 0; i < craft.size(); i++) {
    Craft& c = craft[i];
    if (!c.live() || length2(c.p - at) > sq(reach + 9)) continue;
    const float d = (int)i == on ? 0 : nearCraft(c, at), far = reach * 0.62f;
    if (d >= far) continue;
    const float k = (int)i == on || d < 0.35f ? 1 : 0.7f * sq(1 - d / far);
    vec3 way = c.p - at;
    way = length2(way) > 1e-4f ? normalize(way) : vec3(0, -1, 0);
    craftHurt((int)i, T[row].much[c.kind] * k * (row < 5 ? facing(c, way, 0) : 1), by, item, at);
    // (and a light one is thrown about by it)
    if (c.live() && c.kind != CK_TANK) { c.v += (way + vec3(0, 0.5f, 0)) * (std::min(6.0f, 9000 / c.d().mass) * k); c.w += rng.inBall() * (std::min(2.4f, 3500 / c.d().mass) * k); c.asleep = false; }
  }
}
void Match::blowUp(Craft& c) {
  const CraftDef& D = c.d();
  c.hpNow = c.hp = 0; c.state = CS_WRECK; c.gone = TICK; c.asleep = false; c.still = 0;
  const int by = time - c.lastT < (c.burn > 0 ? 40 : 12) ? c.lastBy : NOONE, item = by != NOONE ? c.lastItem : CI_WRECK;
  const vec3 at = c.at({0, 1.1f, 0});
  emit({Ev::CRAFT, by, c.who[0], c.id, 2, at, c.v});
  if (by != NOONE && by < (int)pl.size() && (c.team < 0 || pl[(size_t)by].team != c.team)) pay(pl[(size_t)by], PAY_CRAFT, c.kind == CK_TANK ? 1500 : c.kind == CK_BIKE ? 500 : 1000);
  for (int s = 0; s < D.seats; s++) if (const int w = c.who[s]; w != 255) {
    Player& p = pl[(size_t)w];
    craftOut(p);
    p.v = c.v * 0.5f + vec3(rng.f(-3, 3), rng.f(4, 7), rng.f(-3, 3)); p.ground = false; p.guardT = 0;
    ofThat = c.id;
    hurt(p, 1000, by != NOONE && foes(pl[(size_t)by], p) ? by : NOONE, item, false, vec3(0, 1, 0), p.p + vec3(0, 1, 0));
    ofThat = -1;
  }
  ofThat = c.id;
  blast(at, c.kind == CK_BIKE ? 4.5f : 7.0f, c.kind == CK_BIKE ? 90 : 140, by, CI_WRECK, c.kind == CK_BIKE ? 0.7f : 1.5f);
  ofThat = -1;
  c.v += vec3(rng.f(-0.6f, 0.6f), c.kind == CK_TANK ? 1.0f : 4.0f, rng.f(-0.6f, 0.6f)); c.w += rng.inBall() * (c.kind == CK_TANK ? 0.3f : 1.3f);
}
// a mechanic's torch, held to it: one of his own side's is mended, one of theirs burnt through
void Match::weld(Player& p) {
  if (!p.torch || craft.empty()) return;
  const vec3 o = p.eyeAt(), d = lookDir(p.yaw, p.pitch);
  float t = 0;
  int k = -1;
  if (!craftShot(o, d, WELD_FAR, t, k) || !world.clear(o, o + d * std::max(0.0f, t - 0.08f))) return;
  Craft& c = craft[(size_t)k];
  if (!c.live()) return;
  bool theirs = c.team >= 0 && c.team != p.team;
  for (u8 s : c.who) if (s != 255) theirs = foes(p, pl[s]);
  if (theirs) { p.guardT = 0; craftHurt(k, c.d().hp * 0.05f * TICK, p.id, guns.torch, o + d * t); return; }
  const float most = c.d().hp, add = std::min(most * 0.055f * TICK, most - c.hpNow);
  if (add <= 0) return;
  c.hpNow += add; c.hp = sat(c.hpNow / most); p.mended += add / most;
  if (p.mended >= 0.25f) { p.mended = 0; pay(p, PAY_MEND, 250); }
}

// ---------------------------------------------------------------- a sixtieth of a second of all of them
void Match::craftStep() {
  if (craft.empty()) return;
  for (auto& c : craft) {
    const CraftDef& D = c.d();
    Pad& P = pads[(size_t)c.pad];
    if (c.state == CS_WRECK) {
      // (it lies there for a while, and burns)
      c.gone += TICK;
      if (!c.asleep) { c.go = c.turn = c.rise = c.side = 0; floors(c); if (D.hub.y > 0) hovers(c); else if (D.air()) soars(c); else rolls(c); bumps(c); if (length(c.v) < 0.14f && length(c.w) < 0.14f) c.still += TICK; else c.still = 0; if (c.still > 1) c.asleep = true, c.v = c.w = {}; }
      if (c.gone < WRECK_T) continue;
      c.state = CS_AWAY; c.gone = 0; P.wait = BACK_T - WRECK_T;
      emit({Ev::CRAFT, NOONE, NOONE, c.id, 0, c.p});
      continue;
    }
    if (c.state == CS_AWAY) {
      if (P.wait > 0) P.wait -= TICK;
      if (P.wait > 0 || phase == OVER) continue;
      bool room = true;
      for (auto& o : craft) if (o.id != c.id && o.state != CS_AWAY && dist(o.p, P.at) < D.wide + o.d().wide + 2.5f) room = false;
      for (auto& p : pl) if (p.used && p.alive && p.ride == 255 && dist(p.p, P.at) < std::max(D.wide, 2.0f) + 1.2f) room = false;
      if (room) bring(c);
      continue;
    }
    c.age += TICK; c.hurtT += TICK;
    if (c.crushT > 0) c.crushT -= TICK;
    if (c.who[0] == 255) { c.go = c.turn = c.rise = c.side = 0; c.brake = true; }
    // ---- its guns cool, and are filled
    for (int k = 0; k < D.mounts; k++) {
      const MountDef& g = D.mount[k];
      auto& u = c.gun[k];
      auto& a = c.aim[k];
      if (u.cool > 0) u.cool -= TICK;
      if (u.cool2 > 0) u.cool2 -= TICK;
      a.heat = std::max(0.0f, a.heat - TICK * (a.hot ? 0.42f : 0.26f));
      if (a.hot && a.heat < 0.25f) a.hot = false, emit({Ev::MOUNT, c.who[0], NOONE, c.id, k, c.p});
      if (u.load > 0 && (u.load -= TICK) <= 0) { u.left = g.clip; for (int s = 0; s < D.seats; s++) if (D.seat[s].mount == k && c.who[s] != 255) emit({Ev::MOUNT, c.who[s], NOONE, c.id, k, c.p}); }
      if (u.load2 > 0 && (u.load2 -= TICK) <= 0) { u.left2 = g.clip2; for (int s = 0; s < D.seats; s++) if (D.seat[s].mount == k && c.who[s] != 255) emit({Ev::MOUNT, c.who[s], NOONE, c.id, k, c.p, {}, {}, 1}); }
      a.left = (u8)std::min(255, u.left); a.left2 = (u8)std::min(255, u.left2);
      a.load = g.clip ? 1 - std::max(0.0f, u.load) / std::max(0.01f, g.fill) : 1; a.load2 = g.clip2 ? 1 - std::max(0.0f, u.load2) / std::max(0.01f, g.fill2) : 1;
    }
    // ---- what it burns: so many minutes of all it can give, and where its side comes in it is filled again. (Those who are no players do not run dry)
    {
      //                                        jeep bike tank wasp jet
      static const float LASTS[CRAFT_KINDS] = {20, 18, 18, 15, 13};
      bool ours = false;
      for (u8 w : c.who) ours |= w != 255 && !pl[w].bot;
      if (P.team >= 0 && c.team == P.team && dist(c.p, war.base[P.team]) < 60 && length(c.v) < 4) c.fuel = std::min(1.0f, c.fuel + TICK / 8);
      else if (ours && c.who[0] != 255) c.fuel = std::max(0.0f, c.fuel - TICK / (60 * LASTS[c.kind]) * (D.air() ? 0.55f + 0.45f * sat(std::max(std::fabs(c.go), c.rise)) : 0.20f + 0.80f * std::fabs(c.gas)));
    }
    // ---- badly hit it burns, and does not burn for long; left alone it is seen to
    if (c.hpNow < D.hp * 0.20f) {
      c.burn += TICK;
      craftHurt(c.id, D.hp * 0.014f * TICK, time - c.lastT < 25 ? c.lastBy : NOONE, c.lastItem, c.p);
      // (hardly anything of it is left, and nobody in it: it goes all the same)
      if (c.live() && c.crew() == 0) { c.hpNow -= D.hp * 0.014f * TICK; c.hp = sat(c.hpNow / D.hp); if (c.hpNow <= 0) blowUp(c); }
      if (!c.live()) continue;
    } else {
      c.burn = 0;
      const bool home = P.team >= 0 && c.team == P.team && dist(c.p, war.base[P.team]) < 60;
      if (c.hurtT > (home ? 4 : 11) && c.hpNow < D.hp) c.hpNow = std::min(D.hp, c.hpNow + D.hp * (home ? 0.05f : 0.012f) * TICK), c.hp = c.hpNow / D.hp;
    }
    // ---- nobody wants it: back to where it came from, after a while
    if (c.crew()) c.alone = 0;
    else if (dist(c.p, P.at) > 14 && (c.alone += TICK) > 55) {
      bool near_ = false;
      for (auto& p : pl) near_ |= p.used && p.alive && dist(p.p, c.p) < 25;
      if (!near_ || c.alone > 120) { c.state = CS_AWAY; P.wait = 6; emit({Ev::CRAFT, NOONE, NOONE, c.id, 0, c.p}); continue; }
    }
    if (c.asleep) {
      // (what it stands on may have gone)
      if ((int)(c.age * 60) % 20 == c.id % 20) { float was[WHEELS]; std::copy(c.floor, c.floor + D.wheels, was); floors(c); for (int i = 0; i < D.wheels; i++) if (std::fabs(was[i] - c.floor[i]) > 0.06f) c.asleep = false, c.still = 0; }
      if (c.asleep) { c.rpm = std::max(0.0f, c.rpm - TICK * 0.5f); if (c.rotor > 0) c.rotor = std::max(0.0f, c.rotor - TICK / 6.5f), c.run[0] += c.rotor * 34 * TICK; continue; }
    }
    floors(c);
    if (D.hub.y > 0) hovers(c); else if (D.air()) soars(c); else rolls(c);
    if (!c.live()) continue;
    bumps(c);
    if (!c.live()) continue;
    // (off the end of the world)
    const float most = def.map->gridHalf - 14;
    if (std::fabs(c.p.x) > most) c.p.x = clampv(c.p.x, -most, most), c.v.x = 0;
    if (std::fabs(c.p.z) > most) c.p.z = clampv(c.p.z, -most, most), c.v.z = 0;
    if (c.p.y > 230) c.v.y = std::min(c.v.y, 0.0f);
    if (c.who[0] == 255 && c.rotor < 0.02f && length(c.v) < 0.12f && length(c.w) < 0.10f && c.on) { if ((c.still += TICK) > 0.8f) c.asleep = true, c.v = c.w = {}, c.spin[0] = c.spin[1] = 0; } else c.still = 0;
  }
  for (size_t a = 0; a < craft.size(); a++) for (size_t b = a + 1; b < craft.size(); b++) {
    Craft &A = craft[a], &B = craft[b];
    if (A.state != CS_AWAY && B.state != CS_AWAY && !(A.asleep && B.asleep)) meet(A, B);
  }
  for (auto& c : craft) if (c.state != CS_AWAY) treads(c);
  for (auto& p : pl) if (p.used && p.alive && p.ride != 255) carry(p); else if (p.rideT > 0 && p.ride == 255) p.rideT -= TICK;
}

// What a body does in a sixtieth of a second: legs, breath, a slide, a jump, over a sill, through the world, and whatever its hands hold.
#include "match.h"

static constexpr float R = 0.35f, STEP_UP = 0.45f, GRAVITY = 16, JUMP = 5.4f, WALK = 4.6f, SPRINT = 7.5f, LOW = 2.8f, PRONE = 1.5f;
static constexpr float DRAIN = 14, REGEN = 19, REGEN_WAIT = 0.9f, UNLOCK = 15, JUMP_COST = 9, SPRINT_OUT = 0.14f, DRAW = 0.42f;
static constexpr float SL_TIME = 0.75f, SL_SPEED = 9.4f, SL_SLOW = 6.4f, SL_TURN = 7, SL_COST = 9, SL_WAIT = 0.55f, SL_FROM = 5.6f;
static constexpr float V_LOW = 0.5f, V_HIGH = 1.4f, V_REACH = 0.4f, V_OVER = 0.14f, V_SPEED = 3.6f, V_COST = 5, SILL = 1.25f;
// over what lies about: how high one gets up it, and how fast
static constexpr float UP_MOST = 2.3f, UP_SPEED = 3.3f;
static constexpr float HEAT_MAX = 10, HEAT_COOL = 9, BLOOM = 2.5f, CLIMB = 0.3f, CLIMB_FULL = 8, AIM_SPREAD = 0.35f, AIM_CLIMB = 0.5f, LOW_SPREAD = 0.7f, PRONE_SPREAD = 0.5f, AIR_SPREAD = 0.05f, SIDE = 0.3f;

float Match::spreadOf(const Player& p, const GunDef& d, bool aim) {
  if (p.gm & GMB_STEADY) return 0;
  int parts = p.held().parts;
  PartsFx f = guns.fx(parts, p.st == LIES_DOWN);
  float sp = std::hypot(p.v.x, p.v.z), h = std::min(p.heat, HEAT_MAX) / HEAT_MAX;
  float s = d.spread * (1 + BLOOM * h * std::sqrt(h)) + d.moveSpread * std::min(1.6f, sp / WALK) * f.move;
  if (d.hipSpread > 0 && !aim) s += d.hipSpread;
  s *= aim ? f.aim : f.hip;
  if (!p.ground) s += AIR_SPREAD;
  if (p.st != STANDS_UP) s *= p.st == LIES_DOWN ? PRONE_SPREAD : LOW_SPREAD;
  if (aim) s *= AIM_SPREAD;
  return s;
}
float Match::climbOf(const Player& p, const GunDef& d, bool aim) {
  if (p.gm & GMB_STEADY) return 0;
  float r = std::min(p.heat, CLIMB_FULL);
  return d.recoil * CLIMB * r * std::sqrt(r / CLIMB_FULL) * (aim ? AIM_CLIMB : 1) * guns.fx(p.held().parts, p.st == LIES_DOWN).kick;
}
float Match::sideOf(const Player& p, const GunDef& d, bool aim) {
  if (p.gm & GMB_STEADY) return 0;
  if (p.heat <= 0) return 0;
  float n = (float)(d.mag - p.held().mag);
  return climbOf(p, d, aim) * SIDE * (std::sin(n * 0.52f + d.damage) + 0.45f * std::sin(n * 0.23f + d.damage * 2));
}
bool Match::aimable(const Player& p) {
  if (p.held().item && p.held().item == guns.spy) return p.switchT <= 0 && p.useT <= 0;
  const GunDef* d = guns.of(p.held().item);
  return d && !d->melee && !d->thrown && p.reloadT <= 0 && p.switchT <= 0 && p.useT <= 0;
}
ItemKind Match::kindOf(int item) const {
  if (!item) return IK_NONE;
  if (item == guns.hp || item == guns.sp) return IK_SHOT;
  if (item == guns.zap) return IK_ZAP;
  if (item == guns.torch) return IK_TORCH;
  if (item == guns.spy) return IK_SPY;
  if (guns.lays(item) || item == guns.c4 || item == guns.insert) return IK_THROW;
  const GunDef* d = guns.of(item);
  return !d ? IK_NONE : d->melee ? IK_MELEE : d->thrown ? IK_THROW : IK_GUN;
}

void Match::simulate(Player& p, const Cmd& c) {
  const float dt = TICK;
  u32 b = c.b, pressed = b & ~p.was;
  p.yaw = c.yaw; p.pitch = clampv(c.pitch, -1.5f, 1.5f); p.torch = false;
  if (p.ride != 255) { craftRide(p, c); return; }
  if ((pressed & BT_USE) && (takeUp(p) || craftUse(p))) { p.was = c.b; return; }
  if (p.blowT >= 0 && (p.blowT -= dt) < 0) blowC4(p);
  if (p.spotT > 0) p.spotT -= dt;
  if (p.gm & GMB_RUN) p.stamina = 100, p.tired = false;
  // (the water has him: he goes where it goes, and nothing he wants comes of it till it lets him)
  const bool swept = p.sweptT > 0;
  if (swept) p.sweptT -= dt, b = pressed = 0;
  if (p.dryT > 0) p.dryT -= dt;
  // ---- what is asked for in the hands
  if (c.slot >= 0 && c.slot < SLOTS && c.slot != p.cur && p.slot[c.slot].item && (p.slot[c.slot].item == guns.c4 || kindOf(p.slot[c.slot].item) != IK_THROW || p.slot[c.slot].spare > 0) && (kindOf(p.slot[c.slot].item) != IK_SHOT || p.slot[c.slot].spare > 0)) {
    p.back = p.cur; p.cur = c.slot;
    p.switchT = DRAW; p.reloadT = 0; p.heat = 0; p.useT = 0; p.throwT = -1; p.meleeT = -1;
    emit({Ev::SWITCH, p.id, NOONE, p.held().item});
  }
  bool busy = p.actT > 0 || p.helpT > 0;  // (at the bomb: both hands are on it)
  if (busy) b &= ~(BT_FIRE | BT_AIM | BT_RELOAD | BT_JUMP | BT_FWD | BT_BACK | BT_LEFT | BT_RIGHT | BT_SPRINT), pressed &= b, b |= BT_CROUCH;
  float f = (b & BT_FWD ? 1.0f : 0) - (b & BT_BACK ? 1.0f : 0), r = (b & BT_RIGHT ? 1.0f : 0) - (b & BT_LEFT ? 1.0f : 0), sy = std::sin(p.yaw), cy = std::cos(p.yaw);
  vec3 want{-sy * f + cy * r, 0, -cy * f - sy * r};
  float wl = length(want);
  if (wl > 0) want = want / wl;
  if (c.free && !busy && !swept) { want = {-std::sin(c.way), 0, -std::cos(c.way)}; wl = 1; f = std::cos(c.way - p.yaw) > 0.45f ? 1.0f : 0.0f; }
  // ---- how high they stand: not up where there is no room to
  Stance was = p.st;
  bool under = was != STANDS_UP && (!world.fits(p.p, R - 0.01f, 1.8f) || tucks(p));
  p.st = b & BT_CROUCH || under || p.duckT > 0 ? CROUCHES : STANDS_UP;
  if (under && was == LIES_DOWN && !world.fits(p.p, R - 0.01f, 1.2f)) p.st = LIES_DOWN;
  if (b & BT_PRONE && p.ground && p.slideT <= 0 && !busy) p.st = LIES_DOWN;
  if (swept) p.st = LIES_DOWN;
  if (p.held().item == guns.spy && b & BT_FIRE) b |= BT_AIM;   // (either button brings it to the eye)
  p.aiming = (b & BT_AIM) && aimable(p);
  const GunDef* d = guns.of(p.held().item);
  // ---- breath, pace
  bool moving = wl > 0, gun = d && !d->melee && !d->thrown;
  bool sprint = (b & BT_SPRINT) && f > 0 && !p.swim && p.st == STANDS_UP && !p.tired && p.stamina > 0 && !p.aiming && !(gun && b & BT_FIRE) && moving && p.useT <= 0;
  bool ran = p.sprinting;
  if (sprint && gun) p.coolT = std::max(p.coolT, SPRINT_OUT);
  auto spend = [&](float n) { p.stamina -= n; p.staminaWait = REGEN_WAIT; if (p.stamina <= 0) { p.stamina = 0; p.tired = true; } };
  if (sprint) spend(DRAIN * dt);
  else { if (p.staminaWait > 0) p.staminaWait -= dt; else p.stamina = std::min(100.0f, p.stamina + REGEN * dt); if (p.tired && p.stamina >= UNLOCK) p.tired = false; }
  p.sprinting = sprint;
  float speed = sprint ? SPRINT : p.st == LIES_DOWN ? PRONE : p.st == CROUCHES ? LOW : WALK;
  // (through water: the deeper, the slower)
  const float in_ = def.map->country() ? sat((def.map->waterTop(p.p.x, p.p.z) - p.p.y) / 1.25f) : 0;
  if (in_ > 0) speed = std::min(speed, SPRINT) * (1 - 0.62f * in_);
  if (p.aiming) speed *= 0.62f;
  speed *= p.gmSpeed;
  if (!moving) speed = 0;
  // ---- a slide
  if (p.slideT < 0) p.slideT = std::min(0.0f, p.slideT + dt);
  else if (p.slideT > 0) { p.slideT -= dt; if (p.slideT <= 0 || !(b & BT_CROUCH) || !p.ground) p.slideT = -SL_WAIT; }
  else if (pressed & BT_CROUCH && ran && p.ground && p.stamina >= SL_COST) {
    float v = std::hypot(p.v.x, p.v.z);
    if (v >= SL_FROM) { p.slideT = SL_TIME; float k = std::max(1.0f, SL_SPEED / v); p.v.x *= k; p.v.z *= k; spend(SL_COST); emit({Ev::SLIDE, p.id, NOONE, 0, 0, p.p}); }
  }
  if (p.slideT > 0 && p.ground) {
    float v = std::hypot(p.v.x, p.v.z);
    if (v > 0.1f) { float ns = std::max(2.0f, v - SL_SLOW * dt), x = p.v.x + want.x * SL_TURN * dt, z = p.v.z + want.z * SL_TURN * dt, l = std::max(1e-3f, std::hypot(x, z)); p.v.x = x / l * ns; p.v.z = z / l * ns; }
  } else if (p.ground || p.swim) {
    float sp = std::hypot(p.v.x, p.v.z);
    if (sp > 0) { float ns = std::max(0.0f, sp - std::max(sp, 1.6f) * 9 * dt); p.v.x *= ns / sp; p.v.z *= ns / sp; }
    float add = speed - (p.v.x * want.x + p.v.z * want.z);
    if (add > 0 && moving) { float a = std::min(15 * dt * speed, add); p.v.x += a * want.x; p.v.z += a * want.z; }
  } else if (moving) {
    float add = speed - (p.v.x * want.x + p.v.z * want.z);
    if (add > 0) { float a = std::min(3 * dt * speed, add); p.v.x += a * want.x; p.v.z += a * want.z; }
  }
  // ---- off the ground
  if (p.st != LIES_DOWN && !busy && !(p.gm & GMB_FLY)) {
    bool over = f > 0;
    if (over && sprint && p.ground && !(b & BT_JUMP)) vault(p, want, 1.05f);
    if (!(over && b & BT_JUMP && (pressed & BT_JUMP || !p.ground) && vault(p, want, V_HIGH)) && p.ground && pressed & BT_JUMP && p.stamina >= JUMP_COST) { p.v.y = JUMP * p.gmJump; spend(JUMP_COST); p.ground = false; emit({Ev::JUMP, p.id, NOONE, 0, 0, p.p}); }
  }
  if (p.gm & GMB_HELD) { p.v = {}; p.ground = false; p.slideT = 0; p.st = STANDS_UP; }   // (a game master has him by the collar)
  else if (p.gm & GMB_FLY) {   // (a game master: where he looks, through anything)
    vec3 go = lookDir(p.yaw, p.pitch) * f + vec3(cy, 0, -sy) * r + vec3(0, (b & BT_JUMP ? 1.0f : 0) - (b & BT_CROUCH ? 1.0f : 0), 0);
    const float l = length(go), most = def.map->gridHalf - 8;
    p.v = l > 0.01f ? go / l * ((b & BT_SPRINT ? 24.0f : 9.0f) * p.gmSpeed) : vec3();
    p.p = p.p + p.v * dt;
    p.p.x = clampv(p.p.x, -most, most); p.p.z = clampv(p.p.z, -most, most); p.p.y = clampv(p.p.y, -60.0f, 300.0f);
    p.st = STANDS_UP; p.ground = false; p.slideT = 0;
  } else moves(p, b, pressed, want, speed, f);
  hands(p, b, pressed);
  p.was = c.b;
}

bool Match::vault(Player& p, vec3 w, float high) {
  float at = R + V_REACH, x = p.p.x + w.x * at, z = p.p.z + w.z * at, top = world.ground(x, z, p.p.y + std::max(high, V_HIGH) - STEP_UP, 0.05f), up = top - p.p.y;
  if (up < V_LOW || up > high) return false;
  float vy = std::sqrt(2 * GRAVITY * (up + V_OVER));
  if (p.v.y >= vy - 0.4f) return false;
  vec3 q{x, top + 0.02f, z};
  world.push(q, R * 0.6f, 1.2f);
  if (std::hypot(q.x - x, q.z - z) > 0.12f || p.stamina < V_COST) return false;
  p.stamina -= V_COST; p.staminaWait = REGEN_WAIT;
  p.v.y = vy;
  float v = std::max(V_SPEED, std::min(SPRINT, std::hypot(p.v.x, p.v.z)));
  p.v.x = w.x * v; p.v.z = w.z * v;
  p.ground = false;
  p.slideT = std::min(p.slideT, 0.0f);
  emit({Ev::VAULT, p.id, NOONE, 0, 0, p.p});
  return true;
}
// in the air, on the way through an opening only a crouched body gets through: the knees come up by themselves
bool Match::tucks(const Player& p) const {
  if (p.ground) return false;
  for (float t : {0.017f, 0.07f, 0.14f}) {
    vec3 q = p.p + vec3(p.v.x * t, 0, p.v.z * t);
    if (!world.fits(q, R - 0.01f, 1.8f) && world.fits(q, R - 0.01f, 1.2f)) return true;
  }
  return false;
}
void Match::moves(Player& p, u32, u32, vec3 want, float speed, float) {
  const float dt = TICK;
  // ---- in water that has got loose: slow in it, pulled along with it, and off his feet where it is deep and in a hurry
  float wade = 0;
  if (world.flood.loose && (wade = world.flood.deep(p.p)) > 0.03f) {
    const vec3 w = world.flood.flow(p.p);
    const float s = std::hypot(w.x, w.z), k = sat(wade / 0.55f);
    if (p.sweptT > 0) { float e = ease(8, dt); p.v.x += (w.x - p.v.x) * e; p.v.z += (w.z - p.v.z) * e; }
    else {
      float e = k * sat(s * 0.6f) * ease(3.6f, dt), drag = 1 - 1.6f * k * dt;
      p.v.x += (w.x - p.v.x) * e; p.v.z += (w.z - p.v.z) * e;
      p.v.x *= drag; p.v.z *= drag;
      if (wade > 0.20f && s > 1.9f && wade * s > 0.55f && p.dryT <= 0) {
        p.sweptT = rng.f(1.0f, 1.6f); p.dryT = p.sweptT + 2.5f; p.slideT = 0; p.actT = 0; p.reloadT = 0; p.useT = 0;
        p.v.x = w.x * 0.8f; p.v.z = w.z * 0.8f; if (p.ground) p.v.y = 1.4f;
        emit({Ev::SWEPT, p.id, NOONE, 0, 0, p.p, {}, w / std::max(0.1f, s), wade, s});
      }
    }
  }
  p.v.y -= GRAVITY * pull * dt;
  // ---- a river, a lake: he wades, and where he can no longer stand in it he swims, his head and his hands above it
  vec3 drift;
  if (const float top = def.map->waterTop(p.p.x, p.p.z), in_ = top - p.p.y; def.map->country() && in_ > 0.04f) {
    const bool was = p.swim;
    p.swim = in_ > (was ? 1.22f : 1.36f);
    if (p.wetT <= 0 && std::hypot(p.v.x, p.v.z) + std::fabs(p.v.y) * 0.5f > 1.2f) { p.wetT = 0.42f; emit({Ev::SPLASH, p.id, NOONE, 0, p.swim, {p.p.x, top, p.p.z}, {}, p.v, sat(in_) * (0.35f + 0.1f * length(p.v)), 1}); }
    if (p.swim) {
      if (p.st == LIES_DOWN) p.st = STANDS_UP;
      const float to = clampv((top - 1.30f - p.p.y) * 5.0f, -2.5f, 2.6f);
      p.v.y += (to - p.v.y) * ease(in_ > 2.2f ? 3.0f : 9.0f, dt) + GRAVITY * dt * 0.9f;
      p.slideT = std::min(p.slideT, 0.0f);
    } else if (p.v.y < -4) p.v.y += (-4 - p.v.y) * ease(8, dt);
    wade = std::max(wade, p.swim ? 0.0f : in_);
    if (top == def.map->river) { const float s = (p.swim ? 0.75f : 0.35f * sat(in_)), w = 34 / 88.0f * std::cos((p.p.z - 20) / 88), l = std::sqrt(1 + w * w); drift = vec3(w / l, 0, 1 / l) * s; }
  } else p.swim = false;
  if (p.wetT > 0) p.wetT -= dt;
  if (p.st == STANDS_UP && tucks(p)) p.st = CROUCHES;
  float h = p.tall(), v0 = std::hypot(p.v.x, p.v.z);
  // (an escalator takes him along; whoever jumps off it goes on as it went)
  const vec3 belt = p.ground && !world.belts.empty() ? world.carried(p.p) : drift;
  vec3 q{p.p.x + (p.v.x + belt.x) * dt, p.p.y, p.p.z + (p.v.z + belt.z) * dt}, to = q;
  PhysWorld::Way way;
  way.from = &p.p; way.through = p.freeT > 0;
  bool hit = world.push(q, R, h, way);
  // (glass in his way: at a run, on a slide, off a jump he goes through it, and it costs him a little of his speed)
  for (int k = 0; k < 3 && way.pane != NOBODY; k++) {
    vec3 d{to.x - p.p.x, 0, to.z - p.p.z};
    float v = length(d) / dt, held = v > 0.1f ? dot(to - q, d / (v * dt)) / dt : 0;
    if (held < 2.2f || !(p.sprinting || p.slideT > 0 || !p.ground) || v < 4.0f) break;
    vec3 at = q + d * (R / std::max(1e-3f, length(d))) + vec3(0, h * 0.62f, 0), w_ = normalize(d);
    emit({Ev::PANE, NOONE, p.id, 0, 1, at, {}, w_});
    world.pane(way.pane, w_, p.id, &at);
    p.v.x *= 0.86f; p.v.z *= 0.86f;
    q = to; way.pane = NOBODY; way.loose = way.inside = false; way.top = -1e9f;
    hit = world.push(q, R, h, way);
  }
  if (p.duckT > 0) p.duckT -= dt;
  if (p.freeT > 0) p.freeT -= dt;
  if (p.climbT > 0) p.climbT -= dt;
  const bool goes = speed > 0 || p.slideT > 0;
  if (way.loose && goes && p.st == STANDS_UP) {
    // (something leans there he only gets under with his head down: he takes it down)
    vec3 q2 = to;
    PhysWorld::Way w2 = way;
    w2.loose = w2.inside = false; w2.top = -1e9f;
    if (!world.push(q2, R, 1.2f, w2) || !w2.loose) { if (std::hypot(q2.x - to.x, q2.z - to.z) < 0.01f) { p.st = CROUCHES; p.duckT = 0.25f; h = p.tall(); q = q2; hit = false; way = w2; } }
  }
  // up over what lies there, or up through what has come down on him, as long as there is room on top
  bool climbs = false;
  if ((way.inside || (way.loose && goes)) && way.top > p.p.y && way.top < p.p.y + UP_MOST) {
    float room = world.ceiling(to.x, to.z, way.top + 0.35f, R * 0.6f) - way.top;
    if (room > 1.25f) { climbs = true; p.climbT = 0.12f; if (room < 1.85f && p.st == STANDS_UP) p.st = CROUCHES, p.duckT = 0.4f; }
  }
  // (still held there: it gives way to him)
  if (way.loose && goes && !climbs && std::hypot(q.x - p.p.x, q.z - p.p.z) < speed * dt * 0.25f) { if ((p.jamT += dt) > 0.45f) p.freeT = 0.7f, p.jamT = 0; } else p.jamT = std::max(0.0f, p.jamT - dt);
  float hx = arena()["hx"].f(120), hz = arena()["hz"].f(120);
  if (def.map->country()) hx = hz = def.map->gridHalf - 8;   // (how far he may go the rules say: warRules)
  q.x = clampv(q.x, -hx + 0.5f, hx - 0.5f); q.z = clampv(q.z, -hz + 0.5f, hz - 0.5f);
  if (hit && p.ground) {
    p.v.x = (q.x - p.p.x) / dt - belt.x; p.v.z = (q.z - p.p.z) / dt - belt.z;
    float v1 = std::hypot(p.v.x, p.v.z);
    if (v1 > v0 && v1 > 0) { p.v.x *= v0 / v1; p.v.z *= v0 / v1; }
  }
  u32 under = NOBODY;
  float g = world.ground(q.x, q.z, p.p.y, R * 0.7f, &under), ny = p.p.y + p.v.y * dt;
  auto stuffUnder = [&] { return under < world.pieces.size() ? world.pieces[under].stuff : matDefs()[def.map->groundMatAt(q.x, q.z)].stuff; };
  bool on = p.ground;
  if (climbs) { p.v.y = std::max(p.v.y, UP_SPEED); ny = std::min(p.p.y + p.v.y * dt, std::max(way.top, p.p.y)); on = false; if (want.x || want.z) p.v.x = want.x * std::max(1.6f, std::hypot(p.v.x, p.v.z)), p.v.z = want.z * std::max(1.6f, std::hypot(p.v.x, p.v.z)); }
  if (p.v.y > 0) { float top = world.ceiling(q.x, q.z, p.p.y + h - 0.05f, R * 0.7f) - 0.02f; if (ny + h > top) { ny = std::max(p.p.y, top - h); p.v.y = 0; } }
  if (ny <= g) {
    if (!on && p.v.y < -3) emit({Ev::LAND, p.id, NOONE, 0, 0, q, {}, {}, -p.v.y, 0, stuffUnder()});
    // (down onto glass: through it)
    if (!on && p.v.y < -3.2f && under < world.pieces.size() && world.pieces[under].flags & P_PANE && !tankGlass(world.pieces[under].mat)) { vec3 at{q.x, g, q.z}; emit({Ev::PANE, NOONE, p.id, 0, 1, at, {}, {0, -1, 0}}); world.pane(under, {0, -1, 0}, p.id, &at); p.v.y *= 0.8f; p.p = {q.x, ny, q.z}; p.ground = false; return; }
    if (!on && p.v.y < -13.5f) hurt(p, (-p.v.y - 13.5f) * 9, NOONE, 0, false, {0, -1, 0}, q);
    ny = g; p.v.y = 0; p.ground = true;
  } else if (on && p.v.y <= 0 && ny - g < 0.4f) { ny = g; p.v.y = 0; p.ground = true; }
  else p.ground = p.climbT > 0;   // (hands and feet on it)
  if (!climbs && p.climbT > 0 && p.v.y > 0 && ny >= g) p.v.y = std::min(p.v.y, 1.2f);   // (up: he does not fly off the top of it)
  // footsteps
  if (p.ground && p.slideT <= 0) {
    float sp = std::hypot(q.x - p.p.x - belt.x * dt, q.z - p.p.z - belt.z * dt);
    p.stepT += sp;
    if (p.stepT > (p.sprinting ? 1.35f : p.st == STANDS_UP ? 0.95f : 1.2f)) { p.stepT = 0; if (sp / dt > 0.8f) emit({Ev::STEP, p.id, NOONE, 0, wade > 0.03f, q, {}, {}, p.sprinting ? 1.0f : p.st == STANDS_UP ? 0.55f : 0.16f, 0, stuffUnder()}); }
  }
  if (on && !p.ground) p.v.x += belt.x, p.v.z += belt.z;
  p.p = {q.x, ny, q.z};
}

// ---------------------------------------------------------------- the hands
void Match::hands(Player& p, u32 b, u32 pressed) {
  const float dt = TICK;
  if (p.switchT > 0) p.switchT -= dt;
  if (p.coolT > 0) p.coolT -= dt;
  bool fire_ = b & BT_FIRE, click = pressed & BT_FIRE;
  Carry& c = p.held();
  const GunDef* d = guns.of(c.item);
  ItemKind k = kindOf(c.item);
  // a blow that is on its way lands
  if (p.meleeT >= 0 && (p.meleeT -= dt) < 0) { const GunDef* m = d && d->melee ? d : guns.of(guns.fists); if (m) swing(p, *m, p.meleeHeavy); }
  if (p.throwT >= 0 && (p.throwT -= dt) < 0) toss(p);
  if (p.useT > 0) {
    if ((p.useT -= dt) <= 0) {
      // the shot has gone in
      if (c.item == guns.hp) p.hp = 100; else { p.stamina = 100; p.tired = false; }
      emit({Ev::HEAL, p.id, NOONE, c.item});
      if (--c.spare <= 0) { c.item = 0; int to = p.slot[p.back].item ? p.back : 0; p.cur = to; }
      p.switchT = DRAW;
      emit({Ev::SWITCH, p.id, NOONE, p.held().item});
    }
    return;
  }
  // the butt of it, or whatever is held to strike with
  if (pressed & BT_MELEE && p.coolT <= 0 && p.switchT <= 0 && k != IK_MELEE && k != IK_ZAP && k != IK_TORCH && k != IK_SPY && !guns.lays(c.item) && p.meleeT < 0) {
    p.reloadT = 0; p.coolT = 0.62f; p.meleeT = 0.16f; p.meleeHeavy = false;
    emit({Ev::SWING, p.id, NOONE, c.item, 0});
    return;
  }
  if (k == IK_SHOT) {
    if (click && p.switchT <= 0) { if ((c.item == guns.hp && p.hp < 100) || (c.item == guns.sp && p.stamina < 95)) { p.useT = p.useAll = 1.6f; emit({Ev::HEAL, p.id, NOONE, c.item, 1}); } }
  } else if (k == IK_TORCH) { p.torch = fire_ && p.switchT <= 0 && !p.sprinting && !p.swim; if (p.torch) weld(p); }
  else if (k == IK_SPY) { if (p.aiming) spy(p); else p.spyT = 0; }
  else if (c.item == guns.c4) {
    // (a pack is thrown with the one button; the firing device is squeezed with the other, or with either once the last pack is out)
    if (p.coolT <= 0 && p.switchT <= 0 && p.throwT < 0) {
      if (pressed & BT_AIM || (click && c.spare <= 0)) { p.coolT = 0.42f; p.blowT = 0.06f; emit({Ev::CHARGE, p.id, p.id, c.item, 4, p.eyeAt()}); }
      else if (click) { p.coolT = 0.78f; p.throwT = 0.30f; emit({Ev::THROW, p.id, NOONE, c.item, 1, p.eyeAt()}); }
    }
  }
  else if (k == IK_THROW) {
    if (click && p.coolT <= 0 && p.switchT <= 0 && c.spare > 0 && p.throwT < 0) {
      bool sets = guns.placed(c.item);
      if (sets && !put(p, true)) { p.coolT = 0.25f; emit({Ev::DRY, p.id, NOONE, c.item}); }   // (no room for it there)
      else { const bool lit = c.item == guns.insert; p.coolT = lit ? 1.7f : sets ? 1.3f : 1.1f; p.throwT = lit ? 1.15f : sets ? 0.62f : 0.46f * 1.17f; emit({Ev::THROW, p.id, NOONE, c.item, 1, p.eyeAt()}); }
    }
  } else if (k == IK_MELEE) {
    bool alt = b & BT_AIM;
    if ((fire_ || alt) && p.coolT <= 0 && p.switchT <= 0) {
      bool heavy = !fire_ && alt;
      p.coolT = heavy ? d->altRate : d->rate;
      p.meleeT = d->swing * (heavy ? 1.6f : 1); p.meleeHeavy = heavy;
      p.punch ^= 1;
      emit({Ev::SWING, p.id, NOONE, c.item, heavy ? 2 : 1});
    }
  } else if (k == IK_GUN) {
    PartsFx f = guns.fx(c.parts, false);
    int full = guns.magOf(*d, c.parts);
    if (p.reloadT > 0) {
      if (d->each && click && c.mag > 0) { p.reloadT = 0; emit({Ev::LOADED, p.id, NOONE, c.item, 1}); }
      else if ((p.reloadT -= dt) <= 0) {
        p.reloadT = 0;
        if (d->each) {
          if (c.spare > 0 && c.mag < full) { c.mag++; c.spare--; emit({Ev::SHELL, p.id, NOONE, c.item}); }
          if (c.mag < full && c.spare > 0) { p.reloadT = p.reloadAll = d->reload * f.reload * (p.gm & GMB_QUICK ? 0.2f : 1.0f); p.reloadFirst = false; emit({Ev::RELOAD, p.id, NOONE, c.item, 0, {}, {}, {}, p.reloadT, 1}); }
          else emit({Ev::LOADED, p.id, NOONE, c.item, 0});
        } else { int take = std::max(0, std::min(full - c.mag, c.spare)); c.mag += take; c.spare -= take; emit({Ev::LOADED, p.id, NOONE, c.item, 0}); }
      }
    }
    bool want = pressed & BT_RELOAD || (c.mag == 0 && (click || (d->autoReload && p.coolT <= 0)));
    if (want && p.reloadT <= 0 && p.switchT <= 0 && c.mag < full && c.spare > 0) {
      p.reloadT = p.reloadAll = d->reload * f.reload * (p.gm & GMB_QUICK ? 0.2f : 1.0f); p.heat = 0; p.reloadFirst = true;
      emit({Ev::RELOAD, p.id, NOONE, c.item, 1, {}, {}, {}, p.reloadT, d->each ? 1.0f : 0});
    } else if ((d->auto_ ? fire_ : click) && p.coolT <= 0 && p.switchT <= 0 && p.reloadT <= 0 && p.meleeT < 0) {
      if (c.mag > 0) fire(p, *d);
      else if (click) { p.coolT = 0.25f; emit({Ev::DRY, p.id, NOONE, c.item}); }
    }
    if (!fire_ && p.heat > 0) p.heat = std::max(0.0f, p.heat - dt * HEAT_COOL);
  }
}

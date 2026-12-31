// Rounds, blows, grenades and blasts: where they go, what they go through, whom they strike.
#include "match.h"

// a body: a head on a trunk (as it is drawn: standing, kneeling, lying with the head out in front)
bool Match::rayBody(const Player& q, vec3 o, vec3 d, float far, float& t, bool& head) const {
  float r = q.st == LIES_DOWN ? 0.5f : 0.36f, top = q.st == LIES_DOWN ? 0.36f : q.st == CROUCHES ? 1.12f : 1.42f, hy = q.st == LIES_DOWN ? 0.36f : q.st == CROUCHES ? 1.3f : 1.6f, hr = 0.19f;
  vec3 hc = q.p + vec3(0, hy, 0);
  if (q.st == LIES_DOWN) hc += vec3(-std::sin(q.yaw), 0, -std::cos(q.yaw)) * 0.34f;
  float ht = -1, bt = -1;
  { vec3 m = o - hc; float b = dot(m, d), c = dot(m, m) - hr * hr, k = b * b - c; if (k >= 0 && (c <= 0 || b <= 0)) { ht = std::max(0.0f, -b - std::sqrt(k)); if (ht > far) ht = -1; } }
  {
    float mx = o.x - q.p.x, mz = o.z - q.p.z, a = d.x * d.x + d.z * d.z, b = mx * d.x + mz * d.z, c = mx * mx + mz * mz - r * r;
    float t0 = 0, t1 = far;
    bool ok = true;
    if (a < 1e-9f) ok = c <= 0; else { float k = b * b - a * c; if (k < 0) ok = false; else { k = std::sqrt(k); t0 = std::max(t0, (-b - k) / a); t1 = std::min(t1, (-b + k) / a); } }
    if (ok) {
      float y0 = q.p.y, y1 = q.p.y + top;
      if (std::fabs(d.y) < 1e-9f) ok = o.y >= y0 && o.y <= y1; else { float a0 = (y0 - o.y) / d.y, a1 = (y1 - o.y) / d.y; if (a0 > a1) std::swap(a0, a1); t0 = std::max(t0, a0); t1 = std::min(t1, a1); }
      if (ok && t0 <= t1) bt = t0;
    }
  }
  head = ht >= 0 && (bt < 0 || ht <= bt + 0.05f);
  t = head ? ht : bt;
  return t >= 0;
}

void Match::fire(Player& p, const GunDef& d) {
  Carry& c = p.held();
  c.mag--;
  p.coolT = std::max(p.coolT, -TICK) + d.rate * (p.gm & GMB_RAPID ? 0.35f : 1.0f);
  float spread = spreadOf(p, d, p.aiming), climb = climbOf(p, d, p.aiming), side = sideOf(p, d, p.aiming);
  p.heat = std::min(10.0f, p.heat + 1);
  p.fired++;
  p.shotT = 0; p.guardT = 0;
  vec3 o = p.eyeAt();
  float yaw = p.yaw + side, pitch = p.pitch + climb;
  bool hush = ((c.parts >> 2) & 3) == 1 || d.quiet;
  emit({Ev::SHOT, p.id, NOONE, c.item, hush, o, {}, lookDir(yaw, pitch)});
  if (d.rocketSpeed > 0) { Thrown t; t.item = c.item; t.by = p.id; t.off = p.ride != 255 ? p.ride : -1; t.p = o + lookDir(yaw, pitch) * 0.6f; t.v = lookDir(yaw, pitch) * d.rocketSpeed; t.q = lookQuat(yaw, pitch); t.fuse = 6; t.live = true; t.id = ids++; thrown.push_back(t); return; }
  Rng r((u64)p.fired * 7919 ^ (u64)(time * 60) * 131 ^ (u64)p.id << 20);
  PartsFx fx = guns.fx(c.parts, p.st == LIES_DOWN);
  for (int i = 0; i < d.pellets; i++) {
    const float a = r.f() * TAU, q = std::sqrt(r.f()) * spread;
    bullet(p, d, c.item, o, lookDir(yaw + std::cos(a) * q, pitch + std::sin(a) * q), fx.dmg, i);
  }
}
// one round (one of several, if it is shot: which): what it goes through, whom it strikes, where it ends
void Match::bullet(Player& p, const GunDef& d, int item, vec3 o, vec3 dir, float much_, int i) {
  Rng r((u64)p.fired * 7919 ^ (u64)(time * 60) * 131 ^ (u64)p.id << 20 ^ (u64)(i + 1) * 2654435761u);
  const int off = p.ride != 255 ? p.ride : -1;
  {
    vec3 from = o;
    float gone = 0, keep = 1;
    int through = 0, bodies = 0;
    vec3 end = o + dir * d.range;
    for (int leg = 0; leg < 5; leg++) {
      RayHit h;
      float left = d.range - gone;
      bool wall = world.ray(from, dir, left, h);
      float wt = wall ? h.t : left;
      int ci = -1, box = 0; float ct = wt; vec3 cn;
      const bool craftHit = craftShot(from, dir, wt, ct, ci, off, &cn, &box);
      if (craftHit) wt = ct, wall = false, end = from + dir * wt;
      // (into the river: a splash, and a metre under it a round is spent)
      if (leg == 0 && dir.y < -0.004f && def.map->country()) for (float top : {def.map->river, def.map->lake}) {
        const float w = (from.y - top) / -dir.y;
        const vec3 q = from + dir * w;
        if (from.y <= top || w >= wt || def.map->waterTop(q.x, q.z) != top) continue;
        if (d.pellets == 1 || i % 2 == 0) emit({Ev::SPLASH, NOONE, p.id, item, 2, q, {}, dir, d.power, 1});
        if (w + 1.3f < wt) wt = w + 1.3f, wall = false, end = from + dir * wt, ci = -1;
        break;
      }
      // whoever stands in its way
      struct Hit_ { float t; Player* q; bool head; };
      Hit_ hits[4];
      int n = 0;
      for (auto& e : pl) {
        if (!e.used || !e.alive || e.shut || !foes(p, e)) continue;
        float t;
        bool head;
        // (into a vehicle, and whoever sits behind that door or that glass gets some of it)
        const float far_ = ci >= 0 && e.ride == ci ? wt + 3.2f : wt;
        if (length2(cross(e.p + vec3(0, 0.9f, 0) - from, dir)) > 2.5f || !rayBody(e, from, dir, far_, t, head)) continue;
        if (n < 4) hits[n++] = {t, &e, head};
      }
      for (int x = 1; x < n; x++) for (int y = x; y > 0 && hits[y].t < hits[y - 1].t; y--) std::swap(hits[y], hits[y - 1]);
      bool stopped = false, dented = false;
      auto dent = [&] {
        if (ci < 0 || dented) return;
        dented = true;
        const vec3 at = from + dir * wt;
        emit({Ev::IMPACT, NOONE, p.id, item, 1, at, {}, cn, d.power * keep, 0, Stuff::METAL});
        craftHurt(ci, dentOf(craft[(size_t)ci], &d, item, dir, box) * keep, p.id, item, at);
      };
      for (int k = 0; !stopped && k < n; k++) {
        if (hits[k].t > wt) dent();
        if (!hits[k].q->alive) continue;
        float much = d.damage * d.pvp * keep * much_ * (hits[k].t > wt ? 0.55f : 1.0f), t = gone + hits[k].t;
        if (d.pellets > 1) much *= clampv(1 - (t - 8) / 30, 0.25f, 1.0f);
        if (d.tires) much *= 1 - 0.3f * sat((t - 20) / 25);
        vec3 at = from + dir * hits[k].t;
        if (hits[k].head) much *= d.head;
        else if (hits[k].q->st == STANDS_UP && at.y - hits[k].q->p.y < 0.72f) much *= 0.8f;
        // (a bot's shot does a little less than a person's, and less again from far off)
        if (p.bot) much *= 0.9f * (!hits[k].q->bot && t > 40 ? 0.7f : 1);
        emit({Ev::FLESH, hits[k].q->id, p.id, item, hits[k].head, at, {}, dir, d.power});
        hurt(*hits[k].q, much, p.id, item, hits[k].head, dir, at);
        if (++bodies >= d.pierce) { stopped = true; if (hits[k].t <= wt) end = at; break; }
        keep *= 0.7f;
      }
      if (stopped) break;
      dent();
      std::vector<std::pair<float, u32>> gl;
      if (world.along(from, dir, wt + 0.02f, P_PANE | P_LAMP, gl)) for (auto& g : gl) {
        vec3 q = from + dir * g.first;
        if (world.pieces[g.second].flags & P_LAMP) world.lampHit(g.second, q, dir, d.damage * d.pvp * d.power * keep, p.id);
        else if (!tankGlass(world.pieces[g.second].mat)) { emit({Ev::PANE, NOONE, p.id, 0, 0, q, {}, dir}); world.pane(g.second, dir, p.id, &q); }
      }
      if (!wall) break;
      vec3 at = from + dir * h.t;
      end = at;
      emit({Ev::IMPACT, NOONE, p.id, item, h.body >= 0 ? 1 : 0, at, {}, h.n, d.power * keep, d.hole, h.stuff});
      if (h.piece != NOBODY) world.strike(h.piece, at, dir, d.damage * d.pvp * d.power * 0.5f * keep, p.id);
      // on through what is thin or soft, with what is left of it
      if (h.ground || h.out <= 0 || ++through > 3) break;
      float thick = h.out - h.t, loss = stuffDef(h.stuff).loss * thick * 1.6f / std::max(0.4f, d.power);
      if (thick > 0.7f || loss > 0.85f) break;
      keep *= 1 - loss;
      vec3 o2 = from + dir * (h.out + 0.01f);
      emit({Ev::IMPACT, NOONE, p.id, item, 2, from + dir * h.out, {}, dir, d.power * keep, d.hole * 1.45f, h.stuff});
      if (h.body < 0) emit({Ev::HOLE, NOONE, p.id, item, 0, at, from + dir * h.out, h.n, d.hole, 0, h.stuff});
      // (it does not come out quite the way it went in)
      dir = normalize(dir + r.inBall() * (0.05f * std::min(1.0f, loss)));
      gone += h.out + 0.01f;
      from = o2;
      end = from + dir * std::max(0.0f, d.range - gone);
      if (gone >= d.range) break;
    }
    // a charge in its way goes off
    for (auto& t : thrown) if (t.set && t.live && t.goT <= 0 && !guns.lays(t.item)) {
      vec3 q = t.p + vec3(0, t.item == guns.claymore ? 0.15f : t.item == guns.c4 ? 0.0f : 0.08f, 0) - o; float l = dot(q, dir);
      if (l > 0.3f && l < dist(o, end) + 0.2f && length2(q - dir * l) < (t.item == guns.insert ? 0.08f : 0.03f)) {
        if (t.item == guns.insert) t.live = false;
        // (whoever sets it off has it, if it was not his to be hurt by)
        else if (t.item == guns.c4) { if (t.by != NOONE && foes(p, pl[t.by])) t.by = p.id; t.goT = 0.004f; }
        else trip(t, 0.05f, p.id);
      }
    }
    if (d.pellets == 1 || i % 3 == 0) emit({Ev::TRACE, p.id, NOONE, item, 0, o, end, dir});
  }
}

void Match::swing(Player& p, const GunDef& d, bool heavy) {
  bool butt = !guns.of(p.held().item) || !guns.of(p.held().item)->melee;
  float reach = butt ? 1.9f : d.range, much = (butt ? 45 : (heavy ? d.altDamage : d.damage) * d.pvp);
  vec3 o = p.eyeAt(), dir = lookDir(p.yaw, p.pitch);
  Player* best = nullptr;
  float bd = 1e9f;
  for (auto& e : pl) {
    if (!e.used || !e.alive || !foes(p, e)) continue;
    vec3 c = e.p + vec3(0, std::min(e.tall() - 0.4f, 1.2f), 0), v = c - o;
    float l = length(v);
    if (l > reach + 0.45f || dot(v / std::max(l, 1e-3f), dir) < (l < 1 ? 0.35f : 0.72f)) continue;
    if (!world.clear(o, c)) continue;
    if (l < bd) bd = l, best = &e;
  }
  p.guardT = 0;
  if (best) {
    vec3 at = mix(o, best->p + vec3(0, 1.2f, 0), 0.75f), b2 = lookDir(best->yaw, 0);
    bool behind = dot(b2, normalize(vec3(best->p.x - p.p.x, 0, best->p.z - p.p.z))) > 0.5f;
    if (behind) much *= 1.5f;
    emit({Ev::SWINGHIT, p.id, best->id, p.held().item, heavy, at, {}, dir});
    hurt(*best, much, p.id, butt ? guns.fists : p.held().item, false, dir, at);
    best->v += vec3(dir.x, 0, dir.z) * (heavy ? 3.5f : 1.6f);
    return;
  }
  RayHit h;
  if (world.ray(o, dir, reach, h)) { vec3 at = o + dir * h.t; emit({Ev::IMPACT, NOONE, p.id, p.held().item, 3, at, {}, h.n, 0.6f, 0, h.stuff}); emit({Ev::SWINGHIT, p.id, NOONE, p.held().item, heavy, at, {}, h.n, 0, 0, h.stuff}); if (h.piece != NOBODY) world.strike(h.piece, at, dir, heavy ? 30 : 14, p.id); }
}
void Match::toss(Player& p) {
  Carry& c = p.held();
  if (kindOf(c.item) != IK_THROW || c.spare <= 0) return;
  if (c.item == guns.c4) { hurl(p); return; }
  if (guns.placed(c.item)) { if (!put(p, false)) return; }
  c.spare--;
  if (guns.placed(c.item)) { p.guardT = 0; if (c.spare <= 0) empty(p); return; }
  Thrown t;
  t.item = c.item; t.by = p.id;
  vec3 dir = lookDir(p.yaw, std::min(1.45f, p.pitch + 0.16f)), side = cross(dir, vec3(0, 1, 0));
  t.p = p.eyeAt() + dir * 0.35f + side * 0.12f;
  RayHit h;
  if (world.ray(p.eyeAt(), dir, 0.5f, h)) t.p = p.eyeAt() + dir * std::max(0.0f, h.t - 0.1f);
  t.v = dir * 15.5f + vec3(p.v.x, std::max(0.0f, p.v.y) * 0.5f, p.v.z) * 0.6f;
  t.spin = rng.onBall() * 9;
  t.fuse = c.item == guns.pipe ? 3.0f : 2.6f; t.live = true; t.id = ids++;
  thrown.push_back(t);
  emit({Ev::THROW, p.id, NOONE, c.item, 2, t.p, {}, dir});
  p.guardT = 0;
  if (c.spare <= 0) empty(p);
}
// the last of it is gone: what was in the hands before
void Match::empty(Player& p) {
  // (a box, plates: their place stays theirs, he makes another)
  const bool keeps = guns.lays(p.held().item);
  if (keeps) p.held().backT = 0; else p.held().item = 0;
  p.back = p.cur; p.cur = !keeps && p.slot[p.back].item ? p.back : p.slot[0].item ? 0 : p.slot[1].item ? 1 : 2; p.switchT = 0.42f + 0.3f;
  emit({Ev::SWITCH, p.id, NOONE, p.held().item});
}

// ---------------------------------------------------------------- what is put down and left for somebody
// A claymore stands on two legs with a beam out of either end of it and fires the way it looks when somebody of the other side walks through one. A
// betty lies in the ground, jumps when it is stepped on and bursts over it: whoever lies flat lives. Both are live a moment after they are put
// down, both go off when they are shot or a blast reaches them, and nobody has more than two of them out at once.
bool Match::put(Player& p, bool only) {
  if (!p.ground) return false;
  vec3 f = lookDir(p.yaw, 0);
  RayHit h;
  float far = world.ray(p.p + vec3(0, 0.5f, 0), f, 1.05f, h) ? h.t : 1.05f, d = std::min(0.85f, far - 0.16f);
  if (d < 0.3f) return false;
  vec3 at = p.p + f * d;
  at.y = world.ground(at.x, at.z, p.p.y + 0.5f, 0.06f);
  if (std::fabs(at.y - p.p.y) > 0.6f) return false;
  if (only) return true;
  Thrown *old = nullptr;
  int n = 0;
  const int what = p.held().item;
  const bool lays = guns.lays(what), one = what == guns.insert;
  for (auto& t : thrown) if (t.live && t.set && t.by == p.id && (lays || one ? t.item == what : guns.sets(t.item))) { n++; if (!old || t.id < old->id) old = &t; }
  if (n >= (lays || one ? 1 : 2)) old->live = false;   // (one box, one insertion, two charges)
  Thrown t;
  t.item = p.held().item; t.by = p.id; t.p = at; t.foot = at.y; t.yaw = p.yaw; t.q = axisAngle({0, 1, 0}, p.yaw); t.set = t.rest = t.live = true; t.id = ids++; t.left = what == guns.ammobox ? 10 : 6;
  // (a flare is let fall from the hand)
  if (one) { const float up = std::min(0.62f, p.tall() * 0.42f), T = std::sqrt(2 * up / 12.0f); t.p = mix(p.p, at, 0.45f); t.p.y = at.y + up; t.v = {(at.x - t.p.x) / T, 0, (at.z - t.p.z) / T}; }
  thrown.push_back(t);
  if (!one) emit({Ev::CHARGE, p.id, NOONE, t.item, 0, at});
  return true;
}
// is any of them in one of its beams? They stand out from it a hand over the ground: a jump clears them
static bool inBeam(const Thrown& t, const Player& q) {
  if (q.p.y > t.foot + 0.32f) return false;
  vec3 d = q.p - t.p;
  float f = -std::sin(t.yaw) * d.x - std::cos(t.yaw) * d.z, r = std::cos(t.yaw) * d.x - std::sin(t.yaw) * d.z;
  for (float k : {-1.0f, 1.0f}) {
    float x = r - k * BEAM_EYE.x, along = f * std::cos(BEAM_A) + k * x * std::sin(BEAM_A), off = std::fabs(x * std::cos(BEAM_A) - k * f * std::sin(BEAM_A));
    if (along > 0.1f && along < BEAM && off < BEAM_R) return true;
  }
  return false;
}
void Match::trip(Thrown& t, float fuse, int by) {
  if (t.goT > 0 || !t.live) return;
  t.goT = fuse;
  // (whoever sets it off with a round of theirs has it, if it was not theirs to be hurt by)
  if (by != NOONE && t.by != NOONE && foes(pl[by], pl[t.by])) t.by = by;
  emit({Ev::CHARGE, NOONE, t.by, t.item, 2, t.p});
}
void Match::charge(Thrown& t) {
  bool clay = t.item == guns.claymore;
  static constexpr float JUMP = 0.42f;
  if (t.goT > 0) {
    if (!clay) { t.p.y = t.foot + 1.25f * std::sin(std::min(1.0f, 1 - t.goT / JUMP) * PI / 2); t.q = axisAngle({0, 1, 0}, t.yaw + (JUMP - t.goT) * 22); }
    if ((t.goT -= TICK) > 0) return;
    t.live = false;
    vec3 f = lookDir(t.yaw, 0), at = clay ? vec3(t.p.x, t.foot + 0.35f, t.p.z) + f * 0.4f : t.p, from = t.p;
    int by = t.by, item = t.item;
    blast(at, clay ? 6.5f : 5.5f, 160, by, item, clay ? 1.5f : 0.9f, [=](const Player& q) {
      vec3 d{q.p.x - from.x, 0, q.p.z - from.z};
      float l = std::max(0.01f, length(d));
      if (clay) return dot(f, d) / l > 0.38f ? 1.0f : l < 1.2f ? 0.35f : 0.0f;
      return q.st == LIES_DOWN ? 0.0f : q.st == CROUCHES ? 0.55f : 1.0f;
    });
    return;
  }
  // (what it stood on is gone: down with it)
  float g = world.ground(t.p.x, t.p.z, t.foot + 0.05f, 0.06f);
  if (g < t.foot - 0.05f) { t.foot = std::max(g, t.foot - 5 * TICK); t.p.y = t.foot; }
  if (t.t < CHARGE_ARM) return;
  if (t.t - TICK < CHARGE_ARM) emit({Ev::CHARGE, NOONE, t.by, t.item, 1, t.p});
  if (phase != PLAY || t.by == NOONE) return;
  for (auto& q : pl) {
    if (!q.used || !q.alive || q.guardT > 0 || !foes(pl[t.by], q)) continue;
    float d = std::hypot(q.p.x - t.p.x, q.p.z - t.p.z);
    if (d > (clay ? 3.4f : 1.9f) || std::fabs(q.p.y - t.foot) > 1.5f || (clay && !inBeam(t, q))) continue;
    if (!world.clear(t.p + vec3(0, 0.3f, 0), q.p + vec3(0, std::min(0.6f, q.tall() * 0.6f), 0))) continue;
    trip(t, clay ? 0.18f : JUMP);
    break;
  }
}
void Match::things() {
  const float dt = TICK;
  for (size_t i = 0; i < thrown.size(); i++) {
    Thrown& t = thrown[i];
    if (!t.live) continue;
    const GunDef* d = guns.of(t.item);
    bool rocket = d && d->rocketSpeed > 0;
    t.t += dt;
    if (guns.lays(t.item)) { supply(t); continue; }
    if (t.item == guns.c4 && t.goT > 0 && (t.goT -= dt) <= 0) { burst(t); continue; }
    if (t.set && t.item == guns.c4) { sits(t); continue; }
    if (t.set && t.item == guns.insert) {
      if (t.p.y > t.foot + 1e-4f) {
        // (down, and up again a little)
        t.v.y -= 12 * dt; t.p += t.v * dt;
        if (t.p.y > t.foot) continue;
        t.p.y = t.foot; t.v = t.v.y < -2 ? vec3(0, -t.v.y * 0.24f, 0) : vec3();
        emit({Ev::CHARGE, t.by, NOONE, t.item, 0, t.p});
        if (t.v.y > 0) t.p.y += t.v.y * dt;
        continue;
      }
      float g = world.ground(t.p.x, t.p.z, t.foot + 0.2f, 0.06f);
      if (g < t.foot - 0.04f) { t.foot = std::max(g, t.foot - 5 * dt); t.p.y = t.foot; }
      continue;
    }
    if (t.set) { charge(t); continue; }
    if (!t.rest) {
      if (!rocket) t.v.y -= 13 * dt; else t.v.y -= d->drop * dt, t.q = lookQuat(std::atan2(-t.v.x, -t.v.z), std::atan2(t.v.y, std::hypot(t.v.x, t.v.z)));
      float l = length(t.v) * dt;
      vec3 dir = l > 1e-6f ? t.v * (dt / l) : vec3(0, -1, 0);
      RayHit h;
      bool body = false;
      // (through a pane, and slower)
      static thread_local std::vector<std::pair<float, u32>> gl;
      if (world.along(t.p, dir, l + 0.04f, P_PANE, gl)) for (auto& g : gl) if (!tankGlass(world.pieces[g.second].mat)) { vec3 q = t.p + dir * g.first; emit({Ev::PANE, NOONE, t.by, 0, 0, q, {}, dir}); world.pane(g.second, dir, t.by, &q); if (!rocket) t.v *= 0.72f; }
      if (rocket) for (auto& e : pl) { float q; bool hd; if (e.used && e.alive && e.id != t.by && !e.shut && (t.off < 0 || e.ride != t.off) && rayBody(e, t.p, dir, l + 0.1f, q, hd)) body = true; }
      int on = -1; float ct = 0;
      if (rocket && craftShot(t.p, dir, l + 0.1f, ct, on, t.off) && !(world.ray(t.p, dir, ct, h))) { t.p += dir * std::max(0.0f, ct - 0.03f); t.t = t.fuse; t.on = on; }
      else on = -1;
      if (t.item == guns.c4) {
        if (flies(t, dir, l)) continue;
        t.p += t.v * dt;
        if (const float g = world.map->groundAt(t.p.x, t.p.z); t.p.y < g) { stick(t, {t.p.x, g, t.p.z}, {0, 1, 0}); continue; }
        if (const float s = length(t.spin); s > 0.01f) t.q = normalize(axisAngle(t.spin / s, s * dt) * t.q);
        if (t.t > 30) t.live = false;
        continue;
      }
      if (body || on >= 0) { t.t = t.fuse; }
      else if (world.ray(t.p, dir, l + 0.06f, h)) {
        if (rocket) { t.p += dir * std::max(0.0f, h.t - 0.05f); t.t = t.fuse; }
        else {
          {
            // off it, or along it
            t.p += dir * h.t + h.n * 0.034f;
            float hard = -dot(t.v, h.n);
            vec3 along = t.v + h.n * hard;
            t.v = along * (hard > 1.1f ? 0.74f : 1.0f) + h.n * (hard > 1.1f ? hard * 0.36f : 0.0f);
            t.spin = mix(t.spin, cross(h.n, along) / 0.034f, 0.4f);
            if (hard > 1.1f) emit({Ev::BOUNCE, NOONE, t.by, t.item, 0, t.p, {}, h.n, hard, 0, h.stuff});
          }
        }
      } else t.p += t.v * dt;
      // (never under the ground, whatever it came through)
      if (float g = world.map->groundAt(t.p.x, t.p.z) + 0.03f; t.p.y < g) { t.p.y = g; if (rocket) t.t = t.fuse; }
      // with something under it, it rolls out
      if (!rocket && t.v.y < 0.4f && world.ray(t.p, {0, -1, 0}, 0.045f, h) && h.n.y > 0.5f) {
        t.p.y += std::max(0.0f, 0.034f - h.t);
        float in = dot(t.v, h.n);
        if (in < 0) t.v -= h.n * in;
        float q = length(t.v), left = std::max(0.0f, q - 6.5f * dt);
        t.v = q > 1e-4f ? t.v * (left / q) : vec3(0);
        t.spin = mix(t.spin, cross(h.n, t.v) / 0.034f, 0.5f);
        if (left < 0.1f && h.n.y > 0.7f) { t.rest = true; t.v = {}; }
      }
      float s = length(t.spin);
      if (s > 0.01f) t.q = normalize(axisAngle(t.spin / s, s * dt) * t.q);
    } else if (world.ground(t.p.x, t.p.z, t.p.y, 0.05f) < t.p.y - 0.25f) t.rest = false;  // (what it lay on is gone)
    else if (!world.belts.empty()) { vec3 c = world.carried(t.p); if (c.x || c.z) { t.p.x += c.x * dt; t.p.z += c.z * dt; t.p.y = std::max(t.p.y - 0.4f * dt, world.ground(t.p.x, t.p.z, t.p.y, 0.05f)); } }
    if (t.t >= t.fuse) {
      t.live = false;
      int by = t.by, item = t.item;
      vec3 at = t.p + vec3(0, 0.12f, 0);
      bool pipe = item == guns.pipe;
      straight = rocket ? t.on : -1;
      blast(at, rocket ? d->rocketRadius : pipe ? 8.0f : 6.6f, rocket ? d->boom : pipe ? 185 : 155, by, item, rocket ? d->crater : 0);
      straight = -1;
    }
  }
  thrown.erase(std::remove_if(thrown.begin(), thrown.end(), [](const Thrown& t) { return !t.live; }), thrown.end());
  // (what lies about goes with the water)
  auto float_ = [&](vec3& p) {
    float d = world.flood.deep(p);
    if (d < 0.07f) return;
    vec3 w = world.flood.flow(p) * (0.75f * std::min(1.0f, d * 4)), s{w.x * dt, 0, w.z * dt};
    float l = length(s);
    RayHit h;
    if (l > 1e-5f && !world.ray(p + vec3(0, 0.12f, 0), s / l, l + 0.15f, h)) p += s;
  };
  if (world.flood.loose) { for (auto& d : dropped) if (d.live) float_(d.p); for (auto& t : thrown) if (t.live && !t.set) float_(t.p); }
  for (auto& d : dropped) if (d.live) { d.t += dt; if (!world.belts.empty()) { vec3 c = world.carried(d.p); d.p.x += c.x * dt; d.p.z += c.z * dt; if (c.x || c.z) d.p.y = std::max(d.p.y, world.ground(d.p.x, d.p.z, d.p.y, 0.08f)); } float g = world.ground(d.p.x, d.p.z, d.p.y, 0.08f); if (d.p.y > g + 0.02f) d.p.y = std::max(g, d.p.y - 5 * dt); if (d.t > 25) d.live = false; }
  dropped.erase(std::remove_if(dropped.begin(), dropped.end(), [](const Dropped& t) { return !t.live; }), dropped.end());
}
void Match::blast(vec3 at, float reach, float much, int by, int item, float hole, const std::function<float(const Player&)>& share) {
  emit({Ev::BLAST, NOONE, by, item, 0, at, {}, {}, reach});
  wentOff = at;
  for (auto& t : thrown) if (t.set && t.live && dist(t.p, at) < reach * (guns.lays(t.item) ? 0.4f : 0.6f)) {
    if (guns.lays(t.item) || t.item == guns.insert) t.live = false;
    else if (t.item == guns.c4) { if (t.goT <= 0) t.goT = rng.f(0.07f, 0.16f); }
    else trip(t, 0.12f);
  }
  // (who it reaches is worked out before the walls that shelter them go)
  struct W { Player* p; float m; vec3 d, at; };
  std::vector<W> who;
  for (auto& e : pl) {
    if (!e.used || !e.alive || e.shut) continue;
    if (by != NOONE && e.id != by && !foes(pl[by], e)) continue;
    float best = 0;
    vec3 way, spot;
    for (float h : {0.25f, 0.6f, 0.95f}) {
      vec3 q = e.p + vec3(0, e.tall() * h, 0);
      float l = dist(q, at);
      if (l > reach || !world.clear(at, q)) continue;
      float k = 1 - l / reach, m = much * std::min(1.0f, k * k * 1.15f + k * 0.35f);
      if (m > best) best = m, way = l > 0.01f ? (q - at) / l : vec3(0, 1, 0), spot = q;
    }
    if (share) best *= share(e);
    if (e.ride != 255) best *= 0.6f;           // (there is something round him)
    if (best > 1) who.push_back({&e, best, way, spot});
  }
  if (hole > 0) world.blast(at, hole, 0.8f, (u32)by); else world.blast(at, reach > 6 ? 2.0f : 2.4f, much > 170 ? 1.5f : 1.0f, (u32)by);
  for (auto& w : who) {
    if (!w.p->alive) continue;
    if (w.p->ride != 255) { hurt(*w.p, w.p->id == by ? w.m * 0.6f : w.m, by, item, false, w.d, w.at); continue; }
    w.p->v += vec3(w.d.x, 0.5f + std::max(0.0f, w.d.y), w.d.z) * (w.m * 0.05f);
    if (w.m > 40) w.p->ground = false;
    hurt(*w.p, w.p->id == by ? w.m * 0.6f : w.m, by, item, false, w.d, w.at);
  }
  craftBlast(at, reach, by, item, straight);
}

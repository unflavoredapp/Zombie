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
  p.coolT = std::max(p.coolT, -TICK) + d.rate;
  float spread = spreadOf(p, d, p.aiming), climb = climbOf(p, d, p.aiming), side = sideOf(p, d, p.aiming);
  p.heat = std::min(10.0f, p.heat + 1);
  p.fired++;
  p.shotT = 0; p.guardT = 0;
  vec3 o = p.eyeAt();
  float yaw = p.yaw + side, pitch = p.pitch + climb;
  bool hush = ((c.parts >> 2) & 3) == 1 || d.quiet;
  emit({Ev::SHOT, p.id, NOONE, c.item, hush, o, {}, lookDir(yaw, pitch)});
  if (d.rocketSpeed > 0) { Thrown t; t.item = c.item; t.by = p.id; t.p = o + lookDir(yaw, pitch) * 0.6f; t.v = lookDir(yaw, pitch) * d.rocketSpeed; t.fuse = 6; t.live = true; t.id = ids++; thrown.push_back(t); return; }
  Rng r((u64)p.fired * 7919 ^ (u64)(time * 60) * 131 ^ (u64)p.id << 20);
  PartsFx fx = guns.fx(c.parts, p.st == LIES_DOWN);
  bool marked = false;
  for (int i = 0; i < d.pellets; i++) {
    float a = r.f() * TAU, q = std::sqrt(r.f()) * spread;
    vec3 dir = lookDir(yaw + std::cos(a) * q, pitch + std::sin(a) * q), from = o;
    float gone = 0, keep = 1;
    int through = 0, bodies = 0;
    vec3 end = o + dir * d.range;
    for (int leg = 0; leg < 4; leg++) {
      RayHit h;
      float left = d.range - gone;
      bool wall = world.ray(from, dir, left, h);
      float wt = wall ? h.t : left;
      // whoever stands in its way
      struct Hit_ { float t; Player* q; bool head; };
      Hit_ hits[4];
      int n = 0;
      for (auto& e : pl) {
        if (!e.used || !e.alive || !foes(p, e)) continue;
        float t;
        bool head;
        if (length2(cross(e.p + vec3(0, 0.9f, 0) - from, dir)) > 2.5f || !rayBody(e, from, dir, wt, t, head)) continue;
        if (n < 4) hits[n++] = {t, &e, head};
      }
      for (int x = 1; x < n; x++) for (int y = x; y > 0 && hits[y].t < hits[y - 1].t; y--) std::swap(hits[y], hits[y - 1]);
      bool stopped = false;
      for (int k = 0; k < n; k++) {
        float much = d.damage * d.pvp * keep * fx.dmg, t = gone + hits[k].t;
        if (d.pellets > 1) much *= clampv(1 - (t - 8) / 30, 0.25f, 1.0f);
        if (d.tires) much *= 1 - 0.3f * sat((t - 20) / 25);
        vec3 at = from + dir * hits[k].t;
        if (hits[k].head) much *= d.head;
        else if (hits[k].q->st == STANDS_UP && at.y - hits[k].q->p.y < 0.72f) much *= 0.8f;
        // (a bot's shot does a little less than a person's, and less again from far off)
        if (p.bot) much *= 0.9f * (!hits[k].q->bot && t > 40 ? 0.7f : 1);
        emit({Ev::FLESH, hits[k].q->id, p.id, c.item, hits[k].head, at, {}, dir, d.power});
        hurt(*hits[k].q, much, p.id, c.item, hits[k].head, dir, at);
        marked = true;
        if (++bodies >= d.pierce) { stopped = true; end = at; break; }
        keep *= 0.7f;
      }
      if (stopped) break;
      std::vector<std::pair<float, u32>> gl;
      if (world.panes(from, dir, wt, gl)) for (auto& g : gl) { emit({Ev::PANE, NOONE, p.id, 0, 0, from + dir * g.first, {}, dir}); world.pane(g.second, dir, p.id); }
      if (!wall) break;
      vec3 at = from + dir * h.t;
      end = at;
      emit({Ev::IMPACT, NOONE, p.id, c.item, h.body >= 0 ? 1 : 0, at, {}, h.n, d.power * keep, d.hole, h.stuff});
      if (h.piece != NOBODY) world.strike(h.piece, at, dir, d.damage * d.pvp * d.power * 0.5f * keep, p.id);
      // on through what is thin or soft, with what is left of it
      if (h.ground || h.out <= 0 || ++through > 2) break;
      float thick = h.out - h.t, loss = stuffDef(h.stuff).loss * thick * 1.6f / std::max(0.4f, d.power);
      if (thick > 0.7f || loss > 0.85f) break;
      keep *= 1 - loss;
      vec3 o2 = from + dir * (h.out + 0.01f);
      emit({Ev::IMPACT, NOONE, p.id, c.item, 2, from + dir * h.out, {}, dir, d.power * keep, d.hole, h.stuff});
      gone += h.out + 0.01f;
      from = o2;
      end = from + dir * std::max(0.0f, d.range - gone);
      if (gone >= d.range) break;
    }
    if (d.pellets == 1 || i % 3 == 0) emit({Ev::TRACE, p.id, NOONE, c.item, 0, o, end, dir});
  }
  (void)marked;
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
  c.spare--;
  Thrown t;
  t.item = c.item; t.by = p.id;
  vec3 dir = lookDir(p.yaw, std::min(1.45f, p.pitch + 0.16f)), side = cross(dir, vec3(0, 1, 0));
  t.p = p.eyeAt() + dir * 0.35f + side * 0.12f;
  RayHit h;
  if (world.ray(p.eyeAt(), dir, 0.5f, h)) t.p = p.eyeAt() + dir * std::max(0.0f, h.t - 0.1f);
  t.v = dir * 15.5f + vec3(p.v.x, std::max(0.0f, p.v.y) * 0.5f, p.v.z) * 0.6f;
  t.spin = rng.onBall() * 9;
  t.fuse = 2.6f; t.live = true; t.id = ids++;
  thrown.push_back(t);
  emit({Ev::THROW, p.id, NOONE, c.item, 2, t.p, {}, dir});
  p.guardT = 0;
  if (c.spare <= 0) { c.item = 0; p.back = p.cur; p.cur = p.slot[p.back].item ? p.back : p.slot[0].item ? 0 : p.slot[1].item ? 1 : 2; p.switchT = 0.42f + 0.3f; emit({Ev::SWITCH, p.id, NOONE, p.held().item}); }
}
void Match::things() {
  const float dt = TICK;
  for (size_t i = 0; i < thrown.size(); i++) {
    Thrown& t = thrown[i];
    if (!t.live) continue;
    const GunDef* d = guns.of(t.item);
    bool rocket = d && d->rocketSpeed > 0;
    t.t += dt;
    if (!t.rest) {
      if (!rocket) t.v.y -= 13 * dt; else t.v.y -= 3 * dt;
      float l = length(t.v) * dt;
      vec3 dir = l > 1e-6f ? t.v * (dt / l) : vec3(0, -1, 0);
      RayHit h;
      bool body = false;
      if (rocket) for (auto& e : pl) { float q; bool hd; if (e.used && e.alive && e.id != t.by && rayBody(e, t.p, dir, l + 0.1f, q, hd)) body = true; }
      if (body) { t.t = t.fuse; }
      else if (world.ray(t.p, dir, l + 0.06f, h)) {
        if (rocket) { t.p += dir * std::max(0.0f, h.t - 0.05f); t.t = t.fuse; }
        else {
          if (h.stuff == Stuff::GLASS && h.piece != NOBODY) { world.pane(h.piece, dir, t.by); emit({Ev::PANE, NOONE, t.by, 0, 0, t.p + dir * h.t, {}, dir}); t.v = t.v * 0.7f; }
          else {
            t.p += dir * std::max(0.0f, h.t - 0.06f);
            float vn = dot(t.v, h.n);
            float hard = -vn;
            t.v = (t.v - h.n * vn) * 0.68f - h.n * vn * 0.36f;
            t.spin = t.spin * 0.6f + cross(h.n, t.v) * 2.0f;
            if (hard > 1.2f) emit({Ev::BOUNCE, NOONE, t.by, t.item, 0, t.p, {}, h.n, hard, 0, h.stuff});
            if (length(t.v) < 0.7f && h.n.y > 0.6f) { t.rest = true; t.v = {}; }
          }
        }
      } else t.p += t.v * dt;
      float s = length(t.spin);
      if (s > 0.01f) t.q = normalize(axisAngle(t.spin / s, s * dt) * t.q);
    } else if (world.ground(t.p.x, t.p.z, t.p.y, 0.05f) < t.p.y - 0.25f) t.rest = false;  // (what it lay on is gone)
    if (t.t >= t.fuse) {
      t.live = false;
      int by = t.by, item = t.item;
      vec3 at = t.p + vec3(0, 0.12f, 0);
      blast(at, rocket ? d->rocketRadius : 6.6f, rocket ? 190 : 155, by, item);
    }
  }
  thrown.erase(std::remove_if(thrown.begin(), thrown.end(), [](const Thrown& t) { return !t.live; }), thrown.end());
  for (auto& d : dropped) if (d.live) { d.t += dt; float g = world.ground(d.p.x, d.p.z, d.p.y, 0.08f); if (d.p.y > g + 0.02f) d.p.y = std::max(g, d.p.y - 5 * dt); if (d.t > 25) d.live = false; }
  dropped.erase(std::remove_if(dropped.begin(), dropped.end(), [](const Dropped& t) { return !t.live; }), dropped.end());
}
void Match::blast(vec3 at, float reach, float much, int by, int item) {
  emit({Ev::BLAST, NOONE, by, item, 0, at, {}, {}, reach});
  // (who it reaches is worked out before the walls that shelter them go)
  struct W { Player* p; float m; vec3 d, at; };
  std::vector<W> who;
  for (auto& e : pl) {
    if (!e.used || !e.alive) continue;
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
    if (best > 1) who.push_back({&e, best, way, spot});
  }
  world.blast(at, reach > 6 ? 2.0f : 2.4f, much > 170 ? 1.5f : 1.0f, (u32)by);
  for (auto& w : who) {
    if (!w.p->alive) continue;
    w.p->v += vec3(w.d.x, 0.5f + std::max(0.0f, w.d.y), w.d.z) * (w.m * 0.05f);
    if (w.m > 40) w.p->ground = false;
    hurt(*w.p, w.p->id == by ? w.m * 0.6f : w.m, by, item, false, w.d, w.at);
  }
}

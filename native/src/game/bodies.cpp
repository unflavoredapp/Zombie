#include "bodies.h"
#include "../match/guns.h"
#include "../base/log.h"
#include "../base/rng.h"

Bodies bodies;
static u64 keyOf(int item, std::string_view n) { return hashStr(n) * 31 + (u64)(item + 7); }

bool Bodies::load(Blob b, MeshBank& bank) {
  Reader r = b.reader();
  const u8* h = r.take(4);
  if (!h || std::memcmp(h, "OGB2", 4)) { logf("bodies: no soldiers"); return false; }
  bank.load(r);
  u32 nb = r.get<u32>();
  if (nb != BONES) { logf("bodies: %u bones?", nb); return false; }
  for (u32 k = 0; k < nb; k++) { names[k] = r.str(); parent[k] = r.get<i32>(); local[k] = r.get<vec3>(); bind[k] = r.get<vec3>(); }
  u32 n = r.get<u32>();
  for (u32 k = 0; k < n; k++) { u32 nl = r.get<u32>(); for (u32 l = 0; l < nl; l++) { int m = r.get<i32>(); if (k < 3 && l < BODY_LESS) mesh[k][l] = m; } }
  n = r.get<u32>();
  std::vector<size_t> where;
  for (u32 k = 0; k < n; k++) {
    BodyClip c;
    c.item = r.get<i32>(); c.name = r.str(); c.secs = r.get<float>(); c.frames = (int)r.get<u32>();
    size_t w = (size_t)c.frames * (40 + BONES * 8);
    const u8* p = r.take(w);
    if (!p) return false;
    where.push_back(moves.size());
    moves.insert(moves.end(), p, p + w);
    find[keyOf(c.item, c.name)] = (int)clips.size();
    clips.push_back(c);
  }
  for (size_t k = 0; k < clips.size(); k++) clips[k].d = &moves[where[k]];
  logf("bodies: %zu moves, %.1f MB", clips.size(), moves.size() / 1e6);
  return !r.bad;
}
const BodyClip* Bodies::clip(int item, std::string_view name) const {
  auto it = find.find(keyOf(item, name));
  return it == find.end() ? nullptr : &clips[it->second];
}
void Bodies::frame(const BodyClip& c, int k, Pose& p) const {
  const u8* d = c.d + (size_t)clampv(k, 0, c.frames - 1) * (40 + BONES * 8);
  float f[10];
  std::memcpy(f, d, 40);
  p.root = {f[0], f[1], f[2]}; p.gunP = {f[3], f[4], f[5]}; p.gunQ = {f[6], f[7], f[8], f[9]};
  i16 q[BONES * 4];
  std::memcpy(q, d + 40, sizeof q);
  for (int b = 0; b < BONES; b++) p.q[b] = {q[b * 4] / 32767.0f, q[b * 4 + 1] / 32767.0f, q[b * 4 + 2] / 32767.0f, q[b * 4 + 3] / 32767.0f};
}
static void blend(Pose& a, const Pose& b, float t, u64 mask = ~0ull) {
  if (t <= 0) return;
  a.root = mix(a.root, b.root, t);
  for (int k = 0; k < BONES; k++) if (mask >> k & 1) a.q[k] = nlerp(a.q[k], b.q[k], t);
  a.gunP = mix(a.gunP, b.gunP, t); a.gunQ = nlerp(a.gunQ, b.gunQ, t);
}
void Bodies::at(const BodyClip& c, float u, bool round, Pose& p) const {
  if (c.frames < 2) { frame(c, 0, p); return; }
  float f = round ? (u - std::floor(u)) * c.frames : sat(u) * (c.frames - 1);
  int i = (int)f, j = round ? (i + 1) % c.frames : std::min(i + 1, c.frames - 1);
  i = round ? i % c.frames : i;
  frame(c, i, p);
  Pose q;
  frame(c, j, q);
  blend(p, q, f - std::floor(f));
}

// ---------------------------------------------------------------- one of them
void Man::struck(vec3 dir, float power, bool head) {
  float sy = std::sin(in.yaw), cy = std::cos(in.yaw), f = -dir.x * sy - dir.z * cy, r = dir.x * cy - dir.z * sy, k = std::min(3.0f, 0.8f + power * 0.72f), sd = (hashU32((u32)(time * 1000)) & 1) ? 1.0f : -1.0f;
  jerk.vf += f * k * 3.4f; jerk.vr += r * k * 3; jerk.vt += sd * k * 3.2f; jerk.vh += f * k * (head ? 9 : 2.4f); jerk.k = std::min(1.0f, jerk.k + 0.24f + 0.16f * power);
}
void Man::die(vec3 dir, float power, bool head) {
  float sy = std::sin(in.yaw), cy = std::cos(in.yaw), f = -dir.x * sy - dir.z * cy, r = dir.x * cy - dir.z * sy;
  // (the way the round went, told by which way they face)
  deadBy = power > 3 ? "dead_blown" : head ? "dead_head" : std::fabs(r) > std::fabs(f) * 1.4f ? (r > 0 ? "dead_left" : "dead_right") : f >= 0 ? "dead_back" : "dead_face";
  deadT = 0;
}
static const u64 LEGS = (1ull << B_ROOT) | (1ull << B_HIPS) | (63ull << B_THIGHL);
static u64 armsMask() { u64 m = (255ull << B_CLAVL); for (int k = 22; k < BONES; k++) m |= 1ull << k; return m; }

void Man::step(float dt, const BodyIn& s) {
  dt = std::min(dt, 0.1f);
  in = s;
  time += dt;
  fireT += dt;
  if (act && (actT += dt) >= actDur) act = 0;
  float sy = std::sin(s.yaw), cy = std::cos(s.yaw), f = -s.vel.x * sy - s.vel.z * cy, r = s.vel.x * cy - s.vel.z * sy, speed = std::hypot(f, r);
  auto go = [&](float& w, float to, float rate) { if (first) w = to; else w += (to - w) * ease(rate, dt); };
  go(crouchW, s.crouch && !s.prone && !s.slide, 10); go(proneW, s.prone, 7); go(airW, !s.ground && !s.swim, 12); go(runW, s.sprint && speed > 4 && f > 1, 10); go(slideW, s.slide, 13); go(workW, s.work, 9); go(eyesW, s.aim && s.item && s.item == guns.spy, 9); go(moveW, sat(speed / 0.9f), 12); go(swimW, s.swim, 5);
  for (auto [a, v] : {std::pair{&jerk.f, &jerk.vf}, std::pair{&jerk.r, &jerk.vr}, std::pair{&jerk.t, &jerk.vt}, std::pair{&jerk.h, &jerk.vh}}) { *v = (*v - *a * 120 * dt) * std::exp(-9 * dt); *a = clampv(*a + *v * dt, -0.5f, 0.5f); }
  jerk.k *= std::exp(-dt * 4);
  // ---- the feet stay where they are while he turns on the spot, until his hips have to follow: a step round
  float dyaw = std::remainder(s.yaw - yawWas, TAU);
  yawWas = s.yaw;
  if (s.seat.pose >= 0) {
    // (his hips are where the seat has them, whichever way he looks)
    const vec3 f_ = rotate(s.seat.q, vec3(0, 0, -1));
    hip = clampv(std::remainder(std::atan2(-f_.x, -f_.z) - s.yaw, TAU), -2.3f, 2.3f); turnT = 0;
  } else if (first || speed > 0.4f || s.prone || s.slide || s.dead || s.work || !s.ground) { hip -= hip * (first ? 1 : ease(9, dt)); turnT = 0; }
  else {
    hip = clampv(std::remainder(hip - dyaw, TAU), -1.15f, 1.15f);
    if (turnT <= 0 && std::fabs(hip) > 0.8f) turnT = 0.42f;
    if (turnT > 0) { hip -= hip * ease(8, dt); turnT -= dt; phase += dt / 0.84f; }
  }
  stepW += ((turnT > 0 ? 0.55f : 0) - stepW) * ease(14, dt);
  velS = first ? s.vel : mix(velS, s.vel, ease(5, dt));
  if (speed > 0.3f) { float want = std::atan2(r, f), d = std::remainder(want - dirNow, TAU); dirNow = std::remainder(dirNow + d * (first ? 1 : ease(12, dt)), TAU); }

  Pose L, U, q;
  auto get = [&](int item, const char* n) { return bodies.clip(item, n); };
  auto still = [&](const char* n, Pose& p, float u = 0) { if (auto* c = get(0, n)) bodies.at(*c, u, true, p); };
  if (s.dead) {
    if (!wasDead && deadBy.empty()) deadBy = "dead_back";
    wasDead = true;
    deadT += dt;
    if (auto* c = get(0, deadBy.c_str())) bodies.at(*c, deadT / std::max(0.1f, c->secs), false, L);
    hasGun = deadT < 0.25f;
  } else {
    if (wasDead) { wasDead = false; deadBy.clear(); hasGun = true; first = true; }
    // ---- the legs: still, walking any way, running, low, lying, in the air
    if (auto* c = get(0, "stand")) bodies.at(*c, time / std::max(1.0f, c->secs), true, L);
    float cyc = 0;
    if (moveW > 0.01f && swimW < 0.99f) {
      // the two ways either side of the one they go
      float d8 = dirNow / (PI / 4);
      int a = (int)std::floor(d8), b = a + 1;
      float t = d8 - a;
      a = ((a % 8) + 8) % 8; b = ((b % 8) + 8) % 8;
      auto legs = [&](const char* set, float at, Pose& o) {
        char na[16], nb[16];
        std::snprintf(na, sizeof na, "%s%d", set, a); std::snprintf(nb, sizeof nb, "%s%d", set, b);
        auto *ca = get(0, na), *cb = get(0, nb);
        if (!ca || !cb) return;
        // (going backwards is the same stride the other way round: a stride's own clock is what both go by)
        auto one = [&](const BodyClip& c, Pose& p) { bodies.at(c, c.secs >= 0 ? phase : 1 - phase, true, p); };
        one(*ca, o);
        Pose z;
        one(*cb, z);
        blend(o, z, t);
        const BodyClip& m = t < 0.5f ? *ca : *cb;
        cyc = speed / std::max(0.2f, at * std::fabs(m.secs)) * (m.secs >= 0 ? 1 : -1);
      };
      Pose w;
      if (crouchW < 0.99f) {
        legs("slow", 2.4f, w);
        float k = sat((speed - 2.2f) / 2.2f);
        if (k > 0) { Pose x; legs("walk", 4.6f, x); blend(w, x, k); }
        if (runW > 0.01f) {
          float side_ = clampv(dirNow, -0.6f, 0.6f);
          if (auto* c = get(0, "run0")) {
            Pose x, z;
            bodies.at(*c, phase, true, x);
            if (auto* e = get(0, side_ > 0 ? "run1" : "run7")) { bodies.at(*e, phase, true, z); blend(x, z, std::fabs(side_) / 0.6f); }
            blend(w, x, runW);
            cyc = mixf(cyc, speed / (7.5f * std::fabs(c->secs)), runW);
          }
        }
        blend(L, w, moveW * sat(speed / 1.6f));
      }
    }
    if (stepW > 0.01f && moveW < 0.5f) if (auto* c = get(0, hip > 0 ? "slow6" : "slow2")) { Pose w; bodies.at(*c, phase, true, w); blend(L, w, stepW * (1 - moveW)); }
    if (crouchW > 0.01f) {
      Pose k;
      still("kneel", k);
      if (moveW > 0.01f) {
        float keep = cyc;
        float d8 = dirNow / (PI / 4);
        int a = (((int)std::lround(d8) % 8) + 8) % 8;
        char n[16];
        std::snprintf(n, sizeof n, "sneak%d", a);
        if (auto* c = get(0, n)) { Pose w; bodies.at(*c, c->secs >= 0 ? phase : 1 - phase, true, w); blend(k, w, moveW); cyc = mixf(keep, speed / (2.8f * std::fabs(c->secs)) * (c->secs >= 0 ? 1 : -1), crouchW); }
      }
      blend(L, k, crouchW);
    }
    if (slideW > 0.01f) { still("slide", q); blend(L, q, slideW); }
    if (airW > 0.01f) { still("air", q); blend(L, q, airW * 0.9f); }
    if (proneW > 0.01f) {
      Pose k;
      still("lie", k);
      if (moveW > 0.01f) if (auto* c = get(0, f >= -0.2f ? "crawl0" : "crawl4")) { Pose w; bodies.at(*c, c->secs >= 0 ? phase : 1 - phase, true, w); blend(k, w, moveW); cyc = speed / (1.5f * std::fabs(c->secs)) * (c->secs >= 0 ? 1 : -1); }
      blend(L, k, proneW);
    }
    phase += cyc * dt;
    phase -= std::floor(phase);

    // ---- from the waist up: where they look, and what their hands do
    const bool shot = s.item == guns.hp || s.item == guns.sp || guns.made(s.item);   // (the injector is held as a pistol is)
    int it = shot ? armory.idOf("G34") : get(s.item, "aim") ? s.item : armory.idOf("AK47");
    auto aimed = [&](const char* n, float lo, float hi, Pose& p) {
      auto* c = get(it, n);
      if (!c) return false;
      static const float P9[9] = {-1.3f, -0.95f, -0.6f, -0.3f, 0, 0.3f, 0.6f, 0.95f, 1.3f}, P5[5] = {-0.4f, -0.2f, 0, 0.25f, 0.5f};
      const float* P = c->frames == 9 ? P9 : P5;
      float v = clampv(s.pitch, lo, hi);
      int k = 0;
      while (k < c->frames - 2 && v > P[k + 1]) k++;
      bodies.frame(*c, k, p);
      Pose z;
      bodies.frame(*c, k + 1, z);
      blend(p, z, sat((v - P[k]) / (P[k + 1] - P[k])));
      return true;
    };
    aimed("aim", -1.3f, 1.3f, U);
    if (crouchW > 0.01f && aimed("aimlow", -1.3f, 1.3f, q)) blend(U, q, crouchW);
    if (proneW > 0.01f && aimed("aimlie", -0.4f, 0.5f, q)) blend(U, q, proneW);
    if (runW > 0.01f && !act) if (auto* c = get(it, "run")) { bodies.at(*c, phase, true, q); blend(U, q, runW); }
    if (fireT < 0.2f) if (auto* c = get(it, "fire")) {
      Pose a, b;
      bodies.at(*c, fireT / 0.2f, false, a); bodies.frame(*c, c->frames - 1, b);
      for (int k = B_SPINE; k < B_THIGHL; k++) U.q[k] = normalize(U.q[k] * (conj(b.q[k]) * a.q[k]));
    }
    static const u64 ARMS = armsMask();
    if (act && act != 5) {
      const char* n = act == 1 ? "reload" : act == 2 ? (side ? "blow" : "blow2") : act == 3 ? "throw" : "set";
      if (auto* c = get(it, n)) {
        bodies.at(*c, actT / std::max(0.05f, actDur), false, q);
        float w = smooth(0, 0.12f, actT) * (1 - smooth(actDur - 0.12f, actDur, actT));
        blend(U, q, w, act == 4 ? ~0ull : ARMS | (1ull << B_NECK) | (1ull << B_HEAD));
        if (act == 4) blend(L, q, w, LEGS);
      }
    }
    // at the bomb: down over it as one puts a charge down, the hands busy
    if (workW > 0.01f) if (auto* c = get(armory.idOf("CLAYMORE"), "set")) {
      bodies.at(*c, 0.47f + 0.022f * std::sin(time * 9.3f) + 0.016f * std::sin(time * 5.1f + 1), false, q);
      // (bent right down to it, the arms hanging from the shoulders, a finger of the right one going)
      q.q[B_SPINE] = eulerXYZ(-0.42f, 0, 0) * q.q[B_SPINE]; q.q[B_CHEST] = eulerXYZ(-0.46f, 0, 0) * q.q[B_CHEST];
      q.q[B_CLAVL] = eulerXYZ(0.9f, 0, 0) * q.q[B_CLAVL]; q.q[B_CLAVR] = eulerXYZ(0.9f + 0.05f * std::sin(time * 7.7f), 0.12f, 0) * q.q[B_CLAVR];
      blend(U, q, workW); blend(L, q, workW, LEGS);
    }
    if (swimW > 0.01f) { still(speed > 0.5f ? "swim" : "tread", q, time / (speed > 0.5f ? 2.1f : 3.2f)); blend(L, q, swimW); blend(U, q, swimW); }
    // (his weight goes with him: into a start, back at a stop, into a turn; and the hips lag behind where he looks)
    {
      vec3 a = s.vel - velS;
      float af = clampv((-a.x * sy - a.z * cy) * 0.05f, -0.16f, 0.16f), ar = clampv((a.x * cy - a.z * sy) * 0.05f, -0.14f, 0.14f), on = s.ground ? 1 - proneW : 0;
      quat h = axisAngle({0, 1, 0}, hip) * eulerXYZ(-af * on, 0, -ar * on);
      L.root = rotate(h, L.root); L.q[B_ROOT] = h * L.q[B_ROOT];
    }
    // the chest faces where they aim whatever the hips do under it
    quat hipL = L.q[B_ROOT] * L.q[B_HIPS], chestU = U.q[B_ROOT] * U.q[B_HIPS] * U.q[B_SPINE] * U.q[B_CHEST];
    quat all = normalize(conj(hipL) * chestU), half = slerp(quat(), all, 0.5f);
    L.q[B_SPINE] = half; L.q[B_CHEST] = normalize(conj(half) * all);
    for (int k = B_NECK; k < BONES; k++) if (!(LEGS >> k & 1)) L.q[k] = U.q[k];
    L.gunP = U.gunP; L.gunQ = U.gunQ;
    // a round into them
    if (jerk.k > 0.004f || std::fabs(jerk.f) + std::fabs(jerk.r) + std::fabs(jerk.t) + std::fabs(jerk.h) > 0.004f) {
      auto turn = [&](int b, float x, float y, float z) { L.q[b] = normalize(L.q[b] * eulerXYZ(x, y, z)); };
      turn(B_HIPS, -jerk.f * 0.15f, jerk.t * 0.2f, -jerk.r * 0.2f); turn(B_SPINE, -jerk.f * 0.55f, jerk.t * 0.4f, -jerk.r * 0.45f); turn(B_CHEST, -jerk.f * 0.6f, jerk.t * 0.55f, -jerk.r * 0.4f); turn(B_NECK, -jerk.h * 0.5f, -jerk.t * 0.3f, -jerk.r * 0.3f); turn(B_HEAD, -jerk.h * 0.9f, -jerk.t * 0.5f, -jerk.r * 0.4f);
    }
  }
  first = false;
  // ---- where every bone is
  mat4 at = trs(s.pos, axisAngle({0, 1, 0}, s.yaw));
  for (int b = 0; b < BONES; b++) {
    vec3 p = b == B_ROOT ? L.root : bodies.local[b];
    mat4 m = trs(p, L.q[b]);
    bone[b] = bodies.parent[b] < 0 ? at * m : bone[bodies.parent[b]] * m;
  }
  gun = bone[B_HANDR] * trs(L.gunP, L.gunQ);
  if (s.seat.pose >= 0 && !s.dead) sit(L);
  // ---- the injector, into his own arm: the left one held across him, the right hand comes down on it
  if (act == 5 && !s.dead) {
    float u = actT / std::max(0.1f, actDur), w = smooth(0, 0.16f, u) * (1 - smooth(0.84f, 1, u)), in_ = smooth(0.2f, 0.32f, u) * (1 - smooth(0.7f, 0.8f, u));
    const mat4 c = bone[B_CHEST];
    vec3 arm = point(c, vec3(-0.03f, 0.0f, -0.33f)), hand = point(c, vec3(-0.13f + 0.05f, 0.02f, -0.36f));
    reach(B_UARML, B_FARML, B_HANDL, mix(bone[B_HANDL].pos(), hand, w), point(c, vec3(-0.5f, -0.6f, -0.1f)));
    vec3 to = point(c, vec3(0.13f, 0.15f, -0.34f) - vec3(0.035f, 0.045f, 0) * in_);
    reach(B_UARMR, B_FARMR, B_HANDR, mix(bone[B_HANDR].pos(), to, w), point(c, vec3(0.6f, -0.3f, 0.0f)));
    gun = bone[B_HANDR] * trs(L.gunP, L.gunQ);
    vec3 at_ = bone[B_HANDR].pos(), way = normalize(dirOf(gun, {0, 0, -1})), want = normalize(arm - at_);
    turn(B_HANDR, at_, slerp(quat(), fromTo(way, want), w));
    gun = bone[B_HANDR] * trs(L.gunP, L.gunQ);
    turn(B_HEAD, bone[B_HEAD].pos(), slerp(quat(), axisAngle(normalize(rotate(axisAngle({0, 1, 0}, s.yaw), {1, 0, 0})), -0.5f), w));
  }
  // ---- the defibrillator: a paddle in either hand, before him or down on that chest
  if (s.item && s.item == guns.zap && !s.dead && !s.swim) {
    const mat4 c = bone[B_CHEST];
    const quat Y = axisAngle({0, 1, 0}, s.yaw);
    for (int k = 0; k < 2; k++) {
      const float g = k ? -1.0f : 1.0f;
      const int up = k ? B_UARML : B_UARMR, lo = k ? B_FARML : B_FARMR, hand = k ? B_HANDL : B_HANDR;
      const mat4 own = k ? trs({-L.gunP.x, L.gunP.y, L.gunP.z}, {L.gunQ.x, -L.gunQ.y, -L.gunQ.z, L.gunQ.w}) : trs(L.gunP, L.gunQ);
      const vec3 rest = point(c, vec3(0.19f * g, -0.10f, -0.36f)), on = s.over + rotate(Y, vec3(0.11f * g, 0.17f, 0.03f));
      reach(up, lo, hand, mix(rest, on, workW), point(c, vec3(0.75f * g, -0.55f, 0.05f)));
      const vec3 at_ = bone[hand].pos(), way = normalize(dirOf(bone[hand] * own, {0, 0, -1})), want = normalize(mix(normalize(dirOf(c, vec3(-0.35f * g, -0.25f, -1))), vec3(0, -1, 0), workW));
      turn(hand, at_, fromTo(way, want));
      (k ? off : gun) = bone[hand] * own;
    }
  }
  // ---- binoculars: a hand round either barrel, before his chest or up at his eyes
  if (s.item && s.item == guns.spy && !s.dead && !s.swim && act != 4) {
    const mat4 c = bone[B_CHEST];
    const quat low = axisAngle({0, 1, 0}, s.yaw) * axisAngle({1, 0, 0}, -0.35f), high = axisAngle({0, 1, 0}, s.yaw) * axisAngle({1, 0, 0}, s.pitch), way = slerp(low, high, eyesW);
    const vec3 mid = mix(point(c, vec3(0, -0.06f, -0.34f)), bone[B_HEAD].pos() + rotate(high, vec3(0, 0.075f, -0.215f)), eyesW);
    for (int k = 0; k < 2; k++) {
      const float g = k ? -1.0f : 1.0f;
      const int up = k ? B_UARML : B_UARMR, lo = k ? B_FARML : B_FARMR, hand = k ? B_HANDL : B_HANDR;
      const mat4 own = k ? trs({-L.gunP.x, L.gunP.y, L.gunP.z}, {L.gunQ.x, -L.gunQ.y, -L.gunQ.z, L.gunQ.w}) : trs(L.gunP, L.gunQ);
      reach(up, lo, hand, mid + rotate(way, vec3(0.085f * g, -0.045f, 0.055f)), point(c, vec3(0.62f * g, -0.62f, -0.05f)));
      const vec3 at_ = bone[hand].pos();
      turn(hand, at_, fromTo(normalize(dirOf(bone[hand] * own, {0, 0, -1})), normalize(rotate(way, vec3(-0.45f * g, 0.35f, -1)))));
    }
    gun = trs(mid + rotate(way, vec3(0.034f, 0, 0)), way);
  }
  // ---- C4: the firing device in his right hand, a pack in the left while he has one
  if (s.item && s.item == guns.c4 && !s.dead && !s.swim && !act) {
    const mat4 c = bone[B_CHEST];
    const float low = 0.10f * runW;
    reach(B_UARMR, B_FARMR, B_HANDR, point(c, vec3(0.17f, -0.13f - low, -0.33f)), point(c, vec3(0.70f, -0.60f, 0.10f)));
    reach(B_UARML, B_FARML, B_HANDL, s.left > 0 ? point(c, vec3(-0.21f, -0.20f - low, -0.27f)) : point(c, vec3(-0.27f, -0.42f, -0.06f)), point(c, vec3(-0.72f, -0.55f, 0.15f)));
    gun = bone[B_HANDR] * trs(L.gunP, L.gunQ);
  }
  // ---- a blowtorch: before him in the right, held out while it burns
  if (s.item && s.item == guns.torch && !s.dead && !s.swim && !act) {
    const mat4 c = bone[B_CHEST];
    const float low = 0.10f * runW;
    reach(B_UARMR, B_FARMR, B_HANDR, point(c, s.torch ? vec3(0.11f, -0.06f, -0.47f) : vec3(0.18f, -0.16f - low, -0.36f)), point(c, vec3(0.72f, -0.55f, 0.10f)));
    reach(B_UARML, B_FARML, B_HANDL, point(c, vec3(-0.27f, -0.42f, -0.06f)), point(c, vec3(-0.72f, -0.55f, 0.15f)));
    gun = bone[B_HANDR] * trs(L.gunP, L.gunQ);
  }
  // ---- a flare: held out in the left, away from his face
  if (s.item && s.item == guns.insert && !s.dead && !s.swim && !act) {
    const mat4 c = bone[B_CHEST];
    const float low = 0.10f * runW;
    reach(B_UARML, B_FARML, B_HANDL, point(c, vec3(-0.27f, -0.10f - low, -0.38f)), point(c, vec3(-0.75f, -0.55f, 0.10f)));
    reach(B_UARMR, B_FARMR, B_HANDR, point(c, vec3(0.27f, -0.42f, -0.06f)), point(c, vec3(0.72f, -0.55f, 0.15f)));
    gun = bone[B_HANDR] * trs(L.gunP, L.gunQ);
  }
  off = bone[B_HANDL] * trs({-L.gunP.x, L.gunP.y, L.gunP.z}, {L.gunQ.x, -L.gunQ.y, -L.gunQ.z, L.gunQ.w});
  // ---- a box or plates: down at his side, by the handle
  if (guns.lays(s.item) && !s.dead && !s.swim && act != 4) {
    const mat4 c = bone[B_CHEST];
    reach(B_UARMR, B_FARMR, B_HANDR, point(c, vec3(0.30f, -0.44f, -0.10f)), point(c, vec3(0.70f, -0.35f, 0.40f)));
    reach(B_UARML, B_FARML, B_HANDL, point(c, vec3(-0.30f, -0.42f, -0.10f)), point(c, vec3(-0.70f, -0.35f, 0.40f)));
    gun = bone[B_HANDR] * trs(L.gunP, L.gunQ);
  }
}
vec3 Man::fist(int k) const { const int b = k ? 45 : 30; vec3 o; for (int i = 0; i < 6; i++) o += bone[b + i].pos(); return o / 6.0f; }
// in a seat: his hips in it, his thighs along it, his feet where they belong, his hands on what he steers or fires by
void Man::sit(const Pose& L) {
  const Sits& S = in.seat;
  const quat Y = axisAngle({0, 1, 0}, in.yaw + hip), lean = S.q * conj(Y);                 // (how the whole of it leans)
  const vec3 mid = bone[B_HIPS].pos();
  mat4 m;
  if (S.pose == 1 /* SP_STANDS */) m = translation(S.at) * trs({}, lean) * translation(-in.pos);
  else m = translation(S.at + rotate(S.q, vec3(0, 0.075f, 0))) * trs({}, lean) * translation(-mid);
  for (auto& b : bone) b = m * b;
  auto own = [&](vec3 v) { return rotate(S.q, v); };
  if (S.pose != 1) {
    const vec3 hips = bone[B_HIPS].pos();
    // (an unarmed one sits back a little)
    if (!S.armed) turn(B_HIPS, hips, axisAngle(normalize(own({1, 0, 0})), S.pose == 5 /* SP_STICK */ ? 0.27f : 0.12f));
    for (int k = 0; k < 2; k++) {
      const float g = k ? 1.0f : -1.0f;
      const int up = k ? B_THIGHR : B_THIGHL, lo = up + 1, ft = up + 2;
      const vec3 to = S.feet ? S.foot[k] : S.at + own({0.12f * g, -0.44f, -0.46f});
      reach(up, lo, ft, to, bone[up].pos() + own({0.16f * g, 0.55f, -0.75f}));
    }
  }
  for (int k = 0; k < 2; k++) {
    const auto& h = S.hand[k];
    const float g = k ? 1.0f : -1.0f;
    const int up = k ? B_UARMR : B_UARML, lo = up + 1, hand = up + 2;
    if (!h.on) {
      // (nothing for it to do: on his thigh)
      if (!S.armed) { const vec3 knee = bone[k ? B_SHINR : B_SHINL].pos(), th = bone[k ? B_THIGHR : B_THIGHL].pos(); reach(up, lo, hand, mix(th, knee, 0.62f) + own({0, 0.13f, 0.02f}), bone[up].pos() + own({0.55f * g, -0.5f, 0.25f})); }
      continue;
    }
    const mat4 grip = k ? trs(L.gunP, L.gunQ) : trs({-L.gunP.x, L.gunP.y, L.gunP.z}, {L.gunQ.x, -L.gunQ.y, -L.gunQ.z, L.gunQ.w});
    vec3 to = h.at;
    for (int turn_ = 0; turn_ < 3; turn_++) {
      reach(up, lo, hand, to, bone[up].pos() + own({0.62f * g, -0.62f, 0.18f}));
      // (his fist round it, as it would be round a pistol that looks that way)
      const mat4 now_ = bone[hand] * grip;
      const vec3 w0 = normalize(dirOf(now_, {0, 0, -1})), u0 = normalize(dirOf(now_, {0, 1, 0})), w1 = normalize(h.way), u1 = normalize(h.up - w1 * dot(h.up, w1));
      mat3 a, b;
      a.c[2] = -w0; a.c[1] = normalize(u0 - w0 * dot(u0, w0)); a.c[0] = cross(a.c[1], a.c[2]);
      b.c[2] = -w1; b.c[1] = u1; b.c[0] = cross(b.c[1], b.c[2]);
      turn(hand, bone[hand].pos(), normalize(toQuat(b) * conj(toQuat(a))));
      to += h.at - fist(k);
    }
    // (the sleeve goes round with the hand, half as far; the forefinger closes as the one beside it does; behind a gun the thumbs lie on what fires it, between the grips)
    auto lies = [&](int b) { mat3 r; for (int c = 0; c < 3; c++) r.c[c] = normalize(dirOf(bone[b], vec3(c == 0, c == 1, c == 2))); return toQuat(r); };
    const int F = k ? 39 : 24, twist = k ? 23 : 22;
    {
      const quat fore = lies(lo), q = conj(fore) * lies(hand);
      const float n = std::hypot(q.y, q.w);
      if (n > 1e-4f) { quat round{0, q.y / n, 0, q.w / n}; if (round.w < 0) round = {0, -round.y, 0, -round.w}; turn(twist, bone[twist].pos(), normalize(fore * slerp(quat(), round, 0.55f) * conj(lies(twist)))); }
    }
    for (int j = 0; j < 3; j++) { const int i = F + 3 + j, by = F + 6 + j; const quat want = lies(j ? i - 1 : hand) * (conj(lies(j ? by - 1 : hand)) * lies(by)); turn(i, bone[i].pos(), normalize(want * conj(lies(i)))); }
    if (S.pose == 1) {
      const vec3 base = bone[F].pos(), end = bone[F + 2].pos() + (bone[F + 2].pos() - bone[F + 1].pos()) * 0.8f, press = (S.hand[0].at + S.hand[1].at) * 0.5f + normalize(h.way) * 0.045f + normalize(h.up) * 0.032f;
      turn(F, base, fromTo(normalize(end - base), normalize(press - base)));
    }
  }
  if (!S.armed) turn(B_HEAD, bone[B_HEAD].pos(), axisAngle(normalize(own({0, 1, 0})), in.look * 0.85f) * axisAngle(normalize(own({1, 0, 0})), in.lift * 0.6f));
  gun = bone[B_HANDR] * trs(L.gunP, L.gunQ);
}
// everything from bone b on, about a place
void Man::turn(int b, vec3 at, quat q) {
  mat4 m = translation(at) * trs({}, q) * translation(-at);
  bool with[BONES] = {};
  with[b] = true;
  for (int k = b; k < BONES; k++) { if (k > b && bodies.parent[k] >= 0) with[k] = with[bodies.parent[k]]; if (with[k]) bone[k] = m * bone[k]; }
}
// an arm so that its hand comes to a place, the elbow out towards `pole`
void Man::reach(int up, int fore, int hand, vec3 to, vec3 pole) {
  vec3 S = bone[up].pos(), E = bone[fore].pos(), H = bone[hand].pos(), d = to - S;
  float a = dist(S, E), b = dist(E, H), l = clampv(length(d), 0.12f, (a + b) * 0.985f);
  d = normalize(d);
  float x = (a * a + l * l - b * b) / (2 * l), y = std::sqrt(std::max(0.0f, a * a - x * x));
  vec3 p = pole - S, side = normalize(p - d * dot(p, d)), e = S + d * x + side * y;
  turn(up, S, fromTo(normalize(E - S), normalize(e - S)));
  H = bone[hand].pos();
  turn(fore, bone[fore].pos(), fromTo(normalize(H - bone[fore].pos()), normalize(S + d * l - bone[fore].pos())));
}
mat4 Man::torch() const { return gun * trs({-0.018f, 0.062f, -0.022f}, quat()); }
mat4 Man::stick() const {
  // (through a fist that is closed as round a pistol: out of it by the thumb)
  static const mat4 HELD = [] { mat3 r; r.c[0] = {0, 1, 0}; r.c[1] = {0, 0, 1}; r.c[2] = {1, 0, 0}; return trs({0.004f, 0.012f, 0.004f}, toQuat(r)); }();
  return off * HELD;
}
vec3 Man::muzzleAt() const { const Held* h = armory.held(in.item); return h ? point(gun, h->muzzle) : bone[B_HANDR].pos(); }

void Man::shift(vec3 to) {
  const vec3 d = to - in.pos;
  in.pos = to;
  for (auto& m : bone) m.setPos(m.pos() + d);
  gun.setPos(gun.pos() + d); off.setPos(off.pos() + d);
}
void Man::arms() {
  // (all the rest of him is drawn together to a point behind his eyes; what is left at the shoulders closes there)
  bool arm[BONES] = {};
  std::vector<mat4> m(BONES + 1);
  const vec3 back = bone[B_CHEST].pos() - normalize(dirOf(bone[B_HEAD], vec3(0, 0, -1))) * 0.10f;
  for (int b = 0; b < BONES; b++) {
    arm[b] = b == B_UARML || b == B_UARMR || (bodies.parent[b] >= 0 && arm[bodies.parent[b]]);
    const vec3 to = b == B_CLAVL ? bone[B_UARML].pos() : b == B_CLAVR ? bone[B_UARMR].pos() : back;
    m[b] = arm[b] ? bone[b] * translation(-bodies.bind[b]) : trs(to, quat(), vec3(1e-3f)) * translation(-bodies.bind[b]);
  }
  m[BONES] = trs(back, quat(), vec3(1e-3f));
  Thing t;
  const u32 now = models.bone(m.data(), BONES + 1), was = lastArms.size() == m.size() ? models.bone(lastArms.data(), BONES + 1) : now;
  const LitAt l = models.litAt(bone[B_CHEST].pos());
  t.bank = 1; t.mesh = bodies.mesh[look % 3][0]; t.layer = look % 3; t.bones = now; t.was = was;
  t.light = l.light; t.way = l.way; t.sun = l.sun; t.open = l.open; t.at = bone[B_HANDR].pos(); t.radius = 1.3f; t.dist = 0; t.shadow = false;
  models.add(t);
  lastArms = m;
}
void Man::draw(vec3 eye, float zoom, float hurt, bool onlyShadow) {
  vec3 mid = bone[B_CHEST].pos();
  float d = dist(mid, eye) / std::max(0.2f, zoom);
  int lod = d < 11 ? 0 : d < 24 ? 1 : d < 46 ? 2 : d < 80 ? 3 : d < 170 ? 4 : 5;
  std::vector<mat4> m(BONES + 1);
  for (int b = 0; b < BONES; b++) m[b] = bone[b] * translation(-bodies.bind[b]);
  m[BONES] = gun;
  Thing t;
  u32 now = models.bone(m.data(), BONES + 1), was = last.size() == m.size() && d < 60 ? models.bone(last.data(), BONES + 1) : now;
  LitAt l = models.litAt(mid);
  t.bank = 1; t.mesh = bodies.mesh[look % 3][lod]; t.layer = look % 3; t.bones = now; t.was = was;
  t.light = l.light; t.way = l.way; t.sun = l.sun; t.open = l.open; t.at = mid; t.radius = 1.3f; t.dist = d; t.hurt = hurt; t.seen = !onlyShadow;
  models.add(t);
  const bool hasGun = this->hasGun && (in.seat.pose < 0 || in.seat.armed);   // (at a wheel, behind a gun: his own is on his back)
  // the injector: as our own hands have it, about the right wrist
  if (hasGun && !in.swim && d < 40 && (in.item == guns.hp || in.item == guns.sp)) {
    const Injector& j = armory.shots[in.item == guns.sp];
    if (j.hold.frames) {
      vec3 wrist = j.hold.hand(0, 0).p, here = point(rigidInverse(gun), bone[B_HANDR].pos());
      mat4 g = gun * translation(here - wrist);
      t.bank = 0; t.layer = 0; t.radius = 0.4f; t.hurt = 0; t.paint = 0;
      for (int k = 0; k < j.hold.parts && k < (int)j.meshes.size(); k++) {
        auto q = j.hold.part(0, k);
        if (!q.on) continue;
        mat4 at = g * trs(q.p, q.q, q.s);
        t.bones = t.was = models.bone(&at, 1); t.mesh = j.meshes[k].first; models.add(t);
      }
    }
  }
  if (hasGun && !in.swim && d < 90 && in.item && in.item == guns.zap) {
    const Paddles& z = armory.zap;
    t.bank = 0; t.layer = 0; t.radius = 0.4f; t.hurt = 0; t.paint = 0;
    for (int k = 0; k < 2; k++) {
      const mat4 at = (k ? off : gun) * z.inFist;
      t.bones = t.was = models.bone(&at, 1); t.mesh = z.body; models.add(t);
      if (d > 30) continue;
      const int lit = in.work ? std::min(4, 1 + (int)(in.full * 4)) : 1;
      t.tint = in.work && lit < 4 ? vec3(1.3f, 0.62f, 0.06f) : vec3(0.12f, 1.2f, 0.32f); t.shadow = false;
      for (int e = 0; e < lit; e++) { t.mesh = z.led[e]; models.add(t); }
      t.tint = vec3(1.0f); t.shadow = true;
    }
  }
  if (hasGun && !in.swim && d < 90 && in.item && in.item == guns.c4 && armory.gear) {
    // (how each lies in a fist that is closed as round a pistol)
    static const mat4 DEVICE = [] { mat3 r; r.c[0] = {0, 0, 1}; r.c[1] = {0, 1, 0}; r.c[2] = {-1, 0, 0}; return trs({-0.002f, -0.030f, 0.004f}, toQuat(r)); }();
    static const mat4 PACK = [] { mat3 r; r.c[0] = {0, 0, -1}; r.c[1] = {1, 0, 0}; r.c[2] = {0, -1, 0}; return trs({0.018f, -0.030f, -0.105f}, toQuat(r)); }();
    const Gear& k = armory.gear;
    auto one = [&](int mesh, const mat4& at) { if (mesh < 0) return; t.bones = t.was = models.bone(&at, 1); t.mesh = mesh; models.add(t); };
    t.bank = 3; t.layer = 0; t.radius = 0.4f; t.hurt = 0; t.paint = 0;
    const bool throws = act == 3;
    if (throws ? actT < 0.30f : in.left > 0) one(k.pack[d < 7 ? 0 : d < 20 ? 1 : 2], (throws ? gun : off) * PACK);
    if (d < 26 && !throws) { std::vector<Gear::Part> l; k.device(l, gun * DEVICE, 0, 0); for (auto& e : l) one(e.mesh, e.at); }
  }
  if (hasGun && !in.swim && d < 90 && in.item && in.item == guns.torch && armory.gear) {
    const mat4 at = torch();
    t.bank = 3; t.layer = 0; t.radius = 0.4f; t.hurt = 0; t.paint = 0;
    t.bones = t.was = models.bone(&at, 1);
    t.mesh = armory.gear.torch; models.add(t);
  }
  if (hasGun && !in.swim && d < 60 && in.item && in.item == guns.insert && armory.gear) {
    const mat4 at = stick();
    t.bank = 3; t.layer = 0; t.radius = 0.3f; t.hurt = 0; t.paint = 0;
    t.bones = t.was = models.bone(&at, 1);
    t.mesh = armory.gear.flarecap; models.add(t);
    t.mesh = armory.gear.flare; t.tint = FLARE_TUBE[foe]; models.add(t); t.tint = vec3(1.0f);
  }
  if (hasGun && !in.swim && d < 90 && guns.made(in.item) && in.item != guns.zap && in.item != guns.c4 && in.item != guns.insert && in.item != guns.torch) if (const Held* w = armory.held(in.item)) {
    const mat4 f = gun * armory.zap.inFist, at = in.item == guns.spy ? gun : trs(f.pos(), axisAngle({0, 1, 0}, in.yaw));
    t.bank = 0; t.layer = 0; t.radius = 0.5f; t.hurt = 0; t.paint = 0;
    t.bones = t.was = models.bone(&at, 1);
    for (int k : w->whole) { t.mesh = k; models.add(t); }
  }
  const Held* h = in.swim || !hasGun || guns.made(in.item) ? nullptr : armory.held(in.item);
  if (h && h->kind != HK_FISTS && d < 200) {
    t.bank = 0; t.layer = 0; t.bones = now + BONES; t.was = was + BONES; t.radius = 0.8f; t.hurt = 0; t.paint = in.paint;
    if (d > 13 && h->less[1] >= 0) { t.mesh = h->less[d > 42]; t.shadow = d < 60; models.add(t); t.shadow = true; }
    else for (int k : h->whole) { t.mesh = k; models.add(t); }
    // what is on it
    if (d < 26) for (auto& f : h->fits) {
      if (f.slot > 3 || ((in.parts >> (f.slot * 2)) & 3) != f.k) continue;
      mat4 g = f.part < 0 ? gun : gun * translation(h->parts[f.part].base);
      t.bones = t.was = models.bone(&g, 1);
      for (auto& q : f.pieces) if (q.kind == 0) { t.mesh = q.mesh; t.shadow = false; models.add(t); }
      t.shadow = true;
    }
  }
  last.swap(m);
}

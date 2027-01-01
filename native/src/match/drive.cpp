// How vehicles go: on wheels, on tracks, on two wheels, under a rotor, on a jet; what they run into, what they run over, and one another.
#include "match.h"
#include <algorithm>

static constexpr float G = 12;                    // (how things fall here)

static vec3 inertiaOf(const CraftDef& D) { const vec3 h = D.half; const float m = D.mass / 3; return {m * (h.y * h.y + h.z * h.z), m * (h.x * h.x + h.z * h.z), m * (h.x * h.x + h.y * h.y)}; }
// what a push at r (from the middle) does to how it turns
static vec3 turnedBy(const mat3& R, vec3 I, vec3 j) { const vec3 l = mulT(R, j); return R * vec3(l.x / I.x, l.y / I.y, l.z / I.z); }
static float heavyAt(const mat3& R, vec3 I, float im, vec3 r, vec3 n) { return 1 / (im + dot(cross(turnedBy(R, I, cross(r, n)), r), n)); }
static void goOn(Craft& c, float h) { c.p += c.v * h; const quat s{c.w.x * h * 0.5f, c.w.y * h * 0.5f, c.w.z * h * 0.5f, 0}, d = s * c.q; c.q = normalize(quat{c.q.x + d.x, c.q.y + d.y, c.q.z + d.z, c.q.w + d.w}); }
static bool flying(const Craft& c) { return c.d().air(); }

// ---------------------------------------------------------------- what is under it
void Match::floors(Craft& c) {
  const CraftDef& D = c.d();
  const vec3 up = c.up();
  for (int i = 0; i < D.wheels; i++) {
    const vec3 a = c.at(D.wheel[i]);
    u32 what = NOBODY;
    c.floor[i] = world.ground(a.x, a.z, a.y - up.y * D.r + D.climb - PhysWorld::STEP_UP, D.tracks ? 0.30f : 0.15f, &what);
    c.flat[i] = what == NOBODY ? def.map->groundNormal(a.x, a.z) : vec3(0, 1, 0);
  }
}

// ---------------------------------------------------------------- on wheels, on tracks
void Match::rolls(Craft& c) {
  const CraftDef& D = c.d();
  constexpr int SUB = 2;
  constexpr float h = TICK / SUB;
  const int n = D.wheels;
  const bool bike = n == 2;
  const float im = 1 / D.mass, share = D.mass / n, k = share * G / D.droop, damp = 2 * (D.tracks ? 0.55f : bike ? 0.62f : 0.42f) * std::sqrt(k * share);
  const vec3 I = inertiaOf(D), foot = c.foot();
  // ---- what it goes over: how well that holds, how hard it goes there
  static const u16 TAR = (u16)matOf("tarmac"), GRAVEL = (u16)matOf("gravel"), GRASS = (u16)matOf("grass_ground");
  const u16 mat = def.map->groundMatAt(c.p.x, c.p.z);
  const bool deck = c.floor[0] > def.map->groundAt(c.p.x, c.p.z) + 0.3f, hardFloor = deck || mat == TAR;
  const float hold_ = D.tracks ? 1.05f : hardFloor ? 1.0f : mat == GRAVEL ? 0.82f : 0.74f, soft = (hardFloor ? 0.02f : mat == GRAVEL ? 0.05f : mat == GRASS ? 0.10f : 0.08f) * (bike ? 0.45f : 1.0f);
  const float water = def.map->waterTop(c.p.x, c.p.z) - foot.y, in = clampv(water, 0.0f, 2.0f);
  const float top = D.top * (soft > 0.06f ? 0.76f : soft > 0.03f ? 0.90f : 1.0f) * (1 - 0.45f * sat(in));
  const float vF = dot(c.v, c.fwd());
  // (the pedal the other way first brakes)
  const bool driven = c.live() && c.who[0] != 255, runs = driven && c.fuel > 0, stops = c.brake || (c.go > 0.05f && vF < -0.8f) || (c.go < -0.05f && vF > 0.8f);
  c.gas += clampv((runs && !stops ? c.go : 0) - c.gas, -4.0f * TICK, 2.6f * TICK);
  // (the faster, the less its wheels turn)
  const float most = D.tracks ? 1 : D.steer / (1 + std::pow(std::fabs(vF) / (bike ? 8.0f : 9.5f), 1.35f)), quick = D.tracks ? 3.2f : bike ? 2.6f : 1.9f;
  c.steer += clampv((driven ? c.turn : 0) * most - c.steer, -quick * TICK, quick * TICK);
  float force = c.gas * std::min(D.force, D.power / std::max(2.5f, std::fabs(vF)));
  if ((c.gas > 0 && vF > top) || (c.gas < 0 && vF < -D.back)) force = 0;
  if (in > (D.tracks ? 1.9f : 1.25f)) force *= 0.25f;
  if (length2(c.kick) > 0) {                                    // its cannon: it is pushed back, and rocks
    const vec3 r = c.axis(0) + vec3(0, 1.9f, 0) - D.com;
    c.v -= c.kick * 0.50f; c.w -= turnedBy(toMat3(c.q), I, cross(rotate(c.q, r), c.kick * (D.mass * 0.34f)));
    c.kick = {};
  }
  int on = 0;
  for (int s = 0; s < SUB; s++) {
    const mat3 R = toMat3(c.q);
    const vec3 Y = R.c[1], F = -R.c[2];
    vec3 f{0, -G * D.mass, 0}, t, ground;
    on = 0;
    float bears = 0;
    for (int i = 0; i < n; i++) {
      const vec3 a = c.p + R * (D.wheel[i] - D.com), N = c.flat[i];
      const float lean = std::max(0.35f, dot(Y, N)), d = (a.y - c.floor[i]) * N.y / lean - D.r;
      float sag = D.droop - d;
      if (sag <= 0) { c.sag[i] += (0 - c.sag[i]) * 0.2f; continue; }
      on++;
      ground += N;
      const float over = std::max(0.0f, sag - D.droop - D.bump);
      sag = std::min(sag, D.droop + D.bump);
      c.sag[i] = sag;
      const vec3 r = a - Y * (D.r + clampv(d, -D.bump, D.droop)) - c.p, vc = c.v + cross(c.w, r);
      const float vn = dot(vc, N), push = clampv(k * sag + over * k * 7 - damp * vn * (over > 0 ? 2.2f : 1.0f), 0.0f, share * G * 8);
      f += N * push;
      // (on two wheels nothing of it tips it over sideways: whoever rides it sees to that)
      vec3 tip = cross(r, N * push);
      if (bike) tip -= F * dot(tip, F);
      t += tip;
      // ---- the way it rolls, and the way it does not
      vec3 fw = F;
      if (!D.tracks && D.wheel[i].z < 0) fw = rotate(axisAngle(Y, c.steer), F);
      fw = normalize(fw - N * dot(fw, N));
      const vec3 sd = cross(fw, N);
      const bool rear = D.wheel[i].z > 0, locked = c.brake && rear && !D.tracks;
      const float vf = dot(vc, fw), vs = D.tracks ? dot(c.v, sd) : dot(vc, sd), grip = hold_ * push * h * (locked ? 0.55f : 1.0f);
      float jf = (bike ? (rear ? force : 0.0f) : force / n) * h, js = -vs * share * (locked ? 0.20f : 0.42f);
      if (stops || !driven) jf = -clampv(vf * share * 0.7f, -share * G * 0.80f * h, share * G * 0.80f * h);
      else if (std::fabs(c.gas) < 0.05f) jf = -clampv(vf * share, -share * 1.3f * h, share * 1.3f * h);
      jf -= vf * share * soft * h * 1.2f;
      if (const float l = std::hypot(jf, js); l > grip) jf *= grip / l, js *= grip / l;
      const vec3 j = (fw * jf + sd * js) / h, high = r + Y * (dot(r, Y) * (bike ? -0.80f : -0.45f));      // (a little higher than it touches: it leans less)
      f += j;
      tip = cross(high, j);
      if (bike) tip -= F * dot(tip, F);
      t += tip;
      bears += push;
    }
    // on tracks: one goes faster than the other
    if (D.tracks && on) {
      const float want = driven ? c.steer * D.steer * (1 - 0.35f * sat(std::fabs(vF) / D.top)) * (c.gas < -0.2f && vF < -0.5f ? -1.0f : 1.0f) : 0, now_ = dot(c.w, Y), hard = std::min(1.0f, bears / (D.mass * G));
      t += Y * (clampv((want - now_) * 7, -5.0f, 5.0f) * I.y * hard);
    }
    if (bike) {
      // it leans into the bend as far as its speed asks for, stands up by itself, and stands on its prop once nobody is on it
      const vec3 side = cross(F, vec3(0, 1, 0));
      if (length2(side) > 0.05f) {
        const float rate = vF * std::tan(c.steer) / 1.48f, lean = driven ? clampv(std::atan(vF * rate / G), -0.80f, 0.80f) : c.live() ? 0.17f : 1.25f;
        const vec3 up = normalize(cross(normalize(side), F)), to = rotate(axisAngle(F, -lean), up);     // (to its left: less than nothing about the way it goes)
        const float off = dot(cross(Y, to), F);
        t += F * ((off * (c.live() ? 95 : 25) - dot(c.w, F) * 15) * I.z);
      }
      // (in the air: its nose down with the pedal, up with the brake)
      if (!on && driven) t -= R.c[0] * ((c.go * 1.5f + dot(c.w, R.c[0]) * 1.6f) * I.x);
    }
    f -= c.v * (D.mass * (0.0022f * length(c.v) + in * 0.55f));
    if (water > 0.9f) f += vec3(0, std::min(1.0f, water - 0.9f) * D.mass * G * (D.tracks ? 0.12f : 0.42f), 0);
    c.v += f * (im * h);
    c.w += turnedBy(R, I, t) * h;
    c.w = c.w * std::exp(-(on ? 1.1f : 0.35f) * h);
    if (const float l = length(c.w); l > 5) c.w = c.w * (5 / l);
    goOn(c, h);
  }
  c.on = on;
  const vec3 fwd = c.fwd();
  for (int q = 0; q < 2; q++) { const float to = dot(c.speedAt(c.at({(q ? 1 : -1) * std::fabs(D.wheel[n - 1].x), D.r, 0})), fwd); c.spin[q] += (to - c.spin[q]) * (on ? 0.6f : 0.02f); c.run[q] += c.spin[q] * TICK; }
  // ---- its gears: the engine runs up in each of them, and drops back with the next
  static const float TOPS[3][6] = {{7.5f, 13.5f, 20.5f, 29.0f}, {8.5f, 14.0f, 20.0f, 26.0f, 34.0f}, {4.6f, 8.4f, 12.6f, 17.5f}};
  static const int GEARS[3] = {4, 5, 4};
  const float* T = TOPS[c.kind < 3 ? c.kind : 0];
  const float pull = std::max(std::fabs(c.gas), D.tracks ? std::fabs(c.steer) : 0.0f);
  if (c.shiftT > 0) c.shiftT -= TICK;
  if (!runs) c.gear = 0;
  else if (vF < -0.6f || (c.gas < -0.05f && vF < 0.6f)) c.gear = -1;
  else if (c.gear <= 0) c.gear = std::fabs(vF) > 0.6f || c.gas > 0.05f ? 1 : 0;
  else if (c.shiftT <= 0) {
    if (vF > T[c.gear - 1] * 0.93f && c.gear < GEARS[c.kind < 3 ? c.kind : 0]) c.gear++, c.shiftT = 0.6f;
    else if (c.gear > 1 && vF < T[c.gear - 2] * 0.66f) c.gear--, c.shiftT = 0.35f;
    else if (c.gear == 1 && vF < 0.3f && c.gas <= 0.05f) c.gear = 0;
  }
  const float rev = !runs ? 0 : c.gear == 0 ? 0.16f + 0.30f * pull : std::max(0.16f + 0.36f * pull, 0.95f * sat(std::fabs(vF) / (c.gear < 0 ? D.back * 1.15f : T[c.gear - 1])));
  c.rpm += (rev - c.rpm) * ease(rev > c.rpm ? 4.5f : 6.0f, TICK);
  // ---- too deep: it drowns
  if (in > (D.tracks ? 1.75f : 1.10f)) { if ((c.wet += TICK) > 1.2f && c.live()) craftHurt(c.id, D.hp * 0.14f * TICK, NOONE, 0, c.p); } else c.wet = std::max(0.0f, c.wet - TICK);
  // ---- on its back: put on its feet again after a moment
  if (c.live() && c.up().y < 0.35f && length(c.v) < 1.5f) c.over += TICK; else c.over = std::max(0.0f, c.over - TICK * 2);
  if (c.over > 2.2f) { c.q = axisAngle({0, 1, 0}, c.yaw()); c.p.y = world.ground(c.p.x, c.p.z, c.p.y, 0.5f) + D.com.y + 0.6f; c.v = c.w = {}; c.over = 0; }
}

// ---------------------------------------------------------------- standing on skids or a landing gear: what holds it up
static int stands(Craft& c, const mat3& R, vec3& f, vec3& t, float drag) {
  const CraftDef& D = c.d();
  const float share = D.mass / D.wheels, k = share * G / D.droop, damp = 2 * 0.6f * std::sqrt(k * share);
  int on = 0;
  for (int i = 0; i < D.wheels; i++) {
    const vec3 a = c.p + R * (D.wheel[i] - D.com), N = c.flat[i];
    const float d = (a.y - c.floor[i]) * N.y / std::max(0.35f, dot(R.c[1], N)) - D.r, sag = D.droop - d;
    c.sag[i] = clampv(sag, 0.0f, D.droop + D.bump);
    if (sag <= 0) continue;
    on++;
    const vec3 r = a - c.p, vc = c.v + cross(c.w, r);
    const float push = clampv(k * std::min(sag, D.droop + D.bump) + std::max(0.0f, sag - D.droop - D.bump) * k * 6 - damp * dot(vc, N), 0.0f, share * G * 8);
    f += N * push; t += cross(r, N * push);
    const vec3 slip = vc - N * dot(vc, N);
    const float l = length(slip), hold_ = std::min(l * share * 0.5f / TICK, push * drag);
    if (l > 1e-4f) { const vec3 j = slip * (-hold_ / l); f += j; t += cross(r, j); }
  }
  return c.on = on;
}
// (off the field: it turns back by itself)
static float homeward(const Craft& c, float most, float yaw, bool& turns) {
  turns = std::max(std::fabs(c.p.x), std::fabs(c.p.z)) > most;
  return turns ? std::atan2(c.p.x, c.p.z) : yaw;
}

// ---------------------------------------------------------------- under a rotor
void Match::hovers(Craft& c) {
  const CraftDef& D = c.d();
  const float h = TICK, im = 1 / D.mass;
  const vec3 I = inertiaOf(D);
  const bool driven = c.live() && c.who[0] != 255;
  c.rotor = clampv(c.rotor + (driven && c.fuel > 0 ? h / 2.6f : -h / 6.5f), 0.0f, 1.0f);
  if (!c.live()) c.rotor = std::max(0.0f, c.rotor - h * 0.4f);
  c.rpm = c.rotor;
  c.run[0] += c.rotor * 34 * h;
  const mat3 R = toMat3(c.q);
  const vec3 X = R.c[0], Y = R.c[1], F = -R.c[2];
  const float yaw = std::atan2(-F.x, -F.z), lift = smooth(0.60f, 1, c.rotor), ill = c.live() && c.hp < 0.2f ? 1.0f : 0.0f;
  vec3 f{0, -G * D.mass, 0}, t;
  const int on = stands(c, R, f, t, 0.8f);
  bool turns = false;
  const float to_ = homeward(c, def.map->gridHalf - 34, c.wantYaw, turns);
  const float drag = 7.5f / (D.top * D.top);                 // (at its fastest it leans so far that its rotor just makes up for the wind)
  // ---- where whoever flies it wants to go: it leans that way, and its nose goes round to where he looks
  if (lift > 0) {
    const bool sits = on > 1 && c.rise <= 0.05f;
    const vec3 hF = normalize(vec3(F.x, 0, F.z)), hR{-hF.z, 0, hF.x};
    const float go = turns ? 1.0f : c.go;
    const vec3 to = driven && !sits ? hF * (go > 0 ? go * D.top : go * D.back) + hR * (c.side * D.top * 0.40f) : vec3(0), vh{c.v.x, 0, c.v.z};
    vec3 a = (to - vh) * 0.62f;
    if (const float l = length(a); l > 8.5f) a = a * (8.5f / l);
    a += vh * (drag * length(vh));
    if (sits) a = {};
    // (down: the nearer the ground, the gentler)
    float over = 1e9f;
    for (int i = 0; i < D.wheels; i++) over = std::min(over, c.at(D.wheel[i]).y - c.floor[i]);
    const float rise = driven ? (sits ? 0 : c.rise > 0 ? c.rise * 11 : c.rise * std::min(10.0f, 1.8f + 0.9f * std::max(0.0f, over))) : -7, ay = clampv((rise - c.v.y) * 1.9f, -9.0f, 8.0f);
    // (half of it by leaning, half of it just so: it would stand on its nose else)
    const vec3 up = normalize(a * 0.5f + vec3(0, G, 0));
    f += a * (0.5f * D.mass * lift);
    // (his eyes go up and down: its nose goes some of the way with them, and that alone moves it nowhere)
    const float leans = std::asin(clampv(-dot(up, hF), -1.0f, 1.0f)), nod = driven && !sits ? clampv(c.wantPitch - leans, -0.34f, 0.34f) * 0.85f : 0;
    c.nod += (nod - c.nod) * ease(4.0f, h);
    float turn = driven ? std::remainder(to_ - yaw, TAU) : 0;
    const quat want = fromTo(vec3(0, 1, 0), up) * axisAngle({0, 1, 0}, yaw + clampv(turn, -0.7f, 0.7f)) * axisAngle({1, 0, 0}, c.nod);
    quat e = want * conj(c.q);
    if (e.w < 0) e = {-e.x, -e.y, -e.z, -e.w};
    vec3 wd = vec3(e.x, e.y, e.z) * (2 * 3.4f);
    wd.y = clampv(wd.y, -2.0f, 2.0f);
    if (const float l = length(wd); l > 2.8f) wd = wd * (2.8f / l);
    // (it is never quite still; and once it is badly hit it wants to go round)
    wd += R * vec3(std::sin(c.age * 1.3f + c.id) * 0.018f, std::sin(c.age * 0.7f) * 0.012f + ill * 0.50f * std::sin(c.age * 1.9f), std::sin(c.age * 1.1f + 2) * 0.018f);
    if (sits) wd = vec3(0);
    c.w += (wd - c.w) * (ease(sits ? 2.0f : 5.2f, h) * lift);
    const vec3 thrust = rotate(axisAngle(X, -c.nod), Y);
    const float hold_ = sits ? 0.25f * lift : lift;
    f += thrust * (D.mass * std::max(0.0f, (G + (sits ? 0 : ay)) / std::max(0.55f, thrust.y)) * hold_);
  } else c.nod = 0;
  f -= c.v * (D.mass * (drag * length(c.v) + 0.012f));
  c.v += f * (im * h);
  c.w += turnedBy(R, I, t) * h;
  c.w = c.w * std::exp(-(on ? 2.5f : 0.7f) * h);
  goOn(c, h);
  // ---- in the water it is over
  if (def.map->waterTop(c.p.x, c.p.z) - c.foot().y > 1.3f && c.live()) craftHurt(c.id, D.hp * 0.6f * TICK, NOONE, 0, c.p);
  // ---- its blades
  if (c.rotor > 0.25f && c.live()) {
    const vec3 hub = c.at(D.hub), low = hub - vec3(0, PhysWorld::STEP_UP + 0.15f, 0);
    vec3 q = low;
    u32 what = NOBODY;
    bool hit = world.push(q, D.blade * 0.80f, PhysWorld::STEP_UP + 0.35f, &what);
    vec3 off = q - low;
    for (int i = 0; i < 6 && !hit; i++) { const float a = i * TAU / 6; const vec3 e = c.at(D.hub + vec3(std::cos(a), 0, std::sin(a)) * (D.blade * 0.80f)); if (def.map->groundAt(e.x, e.z) > e.y) hit = true, off = normalize(hub - e) * 0.3f + vec3(0, 0.2f, 0); }
    if (hit) {
      craftHurt(c.id, D.hp * 0.50f * TICK, NOONE, 0, hub);
      if (length2(off) > 1e-8f) { const vec3 n = normalize(off); const float vn = dot(c.v, n); if (vn < 2) c.v += n * std::min(2.0f, (2 - vn) * 0.25f); }
      if ((int)(c.age * 60) % 5 == 0) emit({Ev::GRIND, NOONE, NOONE, c.id, 0, hub - normalize(vec3(off.x, 0, off.z) + vec3(1e-3f, 0, 0)) * (D.blade * 0.76f), {}, {0, 1, 0}, 1, 0, what != NOBODY && what < world.pieces.size() ? world.pieces[what].stuff : Stuff::EARTH});
    }
  }
}

// ---------------------------------------------------------------- on a jet: it hangs on it while it is slow, and flies on its wings once it is fast
void Match::soars(Craft& c) {
  const CraftDef& D = c.d();
  const float h = TICK, im = 1 / D.mass;
  const bool driven = c.live() && c.who[0] != 255;
  c.rotor = clampv(c.rotor + (driven && c.fuel > 0 ? h / 1.8f : -h / 4.0f), 0.0f, 1.0f);
  const mat3 R = toMat3(c.q);
  const vec3 X = R.c[0], F = -R.c[2];
  const float vF = dot(c.v, F), lift = smooth(0.70f, 1, c.rotor), wings = smooth(26, 42, vF);
  float yaw = std::atan2(-F.x, -F.z), pitch = std::asin(clampv(F.y, -1.0f, 1.0f)), roll = std::atan2(X.y, std::max(1e-3f, R.c[1].y));   // (right side up: a roll to its left)
  vec3 f{0, -G * D.mass, 0}, t;
  const int on = stands(c, R, f, t, driven && c.go > 0 ? 0.04f : 0.5f);
  bool turns = false;
  const float to_ = homeward(c, def.map->gridHalf - 60 - 150 * wings, c.wantYaw, turns);
  c.gas += ((driven ? (turns ? 0.4f : c.go) : 0) - c.gas) * ease(1.8f, h);
  c.rpm = c.rotor * (0.55f + 0.45f * std::max(0.0f, c.gas));
  float wy = 0, wp = 0, wr = 0;
  const bool sits = on > 1 && c.rise <= 0.05f && vF < 26;
  if (lift > 0 && c.live()) {
    const float ey = std::remainder(to_ - yaw, TAU), ep = clampv(driven ? turns ? 0.15f : c.wantPitch : -0.2f, -1.25f, 1.25f) - pitch;
    // ---- it hangs: as one under a rotor does, only it leans less
    const vec3 hF{-std::sin(yaw), 0, -std::cos(yaw)}, hR{-hF.z, 0, hF.x}, vh{c.v.x, 0, c.v.z};
    const vec3 to = driven && !sits ? hF * (c.go > 0 ? c.go * D.top : c.go * D.back) + hR * (c.side * 12) : vec3(0);
    vec3 a = (to - vh) * 0.6f;
    const float most = c.go > 0 ? 15 : 8;
    if (const float l = length(a); l > most) a = a * (most / l);
    if (sits) a = {};
    float over = 1e9f;
    for (int i = 0; i < D.wheels; i++) over = std::min(over, c.at(D.wheel[i]).y - c.floor[i]);
    const float rise = driven ? sits ? 0 : c.rise > 0 ? c.rise * 11 : c.rise * std::min(11.0f, 1.8f + 0.9f * std::max(0.0f, over)) : -8, ay = clampv((rise - c.v.y) * 1.8f, -9.0f, 9.0f), hang = lift * (1 - wings);
    if (!sits) f += (a + vec3(0, G + ay, 0)) * (D.mass * hang); else f += vec3(0, G * D.mass * 0.3f * hang, 0);
    // ---- it flies: where its nose goes it goes; faster with the pedal, slower with the brake
    const float want = driven ? (turns ? 0.75f * D.top : c.go > 0 ? D.top : c.go < 0 ? 30.0f : D.top * 0.68f) : 40, ahead = clampv((want - vF) * 0.8f, -15.0f, 17.0f) - G * F.y * 0.35f;
    f += (F * (ahead + vF * 0.02f) + vec3(0, G, 0)) * (D.mass * wings);
    if (wings > 0) { const vec3 off = c.v - F * vF; c.v -= off * (ease(2.6f, h) * wings); }
    // (what it can turn without tearing its wings off)
    const float tight = mixf(1.5f, clampv(46 / std::max(20.0f, vF), 0.45f, 1.5f), wings);
    wy = sits ? 0 : clampv(ey * 2.6f, -tight, tight); wp = sits ? 0 : clampv((wings > 0.02f ? ep : clampv(c.wantPitch, -0.25f, 0.25f) - pitch) * 2.8f, -tight, tight);
    const float bank = sits ? 0 : mixf(clampv(-dot(a, hR) * 0.03f, -0.35f, 0.35f), clampv(wy * vF / 34, -1.25f, 1.25f), wings);
    wr = clampv((bank - roll) * 4.0f, -3.2f, 3.2f);
  }
  f -= c.v * (D.mass * 0.0006f * length(c.v));
  c.v += f * (im * h);
  if (on && (sits || !driven)) { const vec3 I = inertiaOf(D); c.w += turnedBy(R, I, t) * h; c.w = c.w * std::exp(-3.0f * h); goOn(c, h); }
  else if (c.live()) {
    // (how it lies is as he wants it: only what it runs into has a say in that)
    static constexpr float SOFT = 7;
    const vec3 to = vec3(0, 1, 0) * wy + normalize(cross(F, vec3(0, 1, 0)) + vec3(1e-6f, 0, 0)) * wp + F * -wr;
    c.w += (to - c.w) * ease(SOFT, h);
    goOn(c, h);
  } else { c.w = c.w * std::exp(-0.4f * h); goOn(c, h); }
  if (def.map->waterTop(c.p.x, c.p.z) - c.foot().y > 1.3f && c.live()) craftHurt(c.id, D.hp * 0.8f * TICK, NOONE, 0, c.p);
}

// ---------------------------------------------------------------- what they run into
void Match::bumps(Craft& c) {
  const CraftDef& D = c.d();
  const float im = 1 / D.mass;
  const vec3 I = inertiaOf(D);
  const int by = c.who[0] != 255 ? c.who[0] : c.lastBy;
  const bool air = flying(c);
  auto knock = [&](vec3 at, vec3 n, float much) {        // against something that does not give: how hard it was
    const mat3 R = toMat3(c.q);
    const vec3 r = at - c.p, vc = c.v + cross(c.w, r);
    const float vn = dot(vc, n);
    if (vn >= 0) return 0.0f;
    const float j = -vn * (1 + much) * heavyAt(R, I, im, r, n);
    vec3 J = n * j;
    // (along it: a little of it goes too)
    const vec3 s = vc - n * vn;
    if (const float l = length(s); l > 0.05f) J -= s / l * std::min(j * 0.30f, l * D.mass * 0.2f);
    c.v += J * im; c.w += turnedBy(R, I, cross(r, J));
    return -vn;
  };
  float hard = 0;
  vec3 where = c.p;
  Stuff of = Stuff::EARTH;
  // ---- the land itself
  for (int i = 0; i < 8; i++) {
    const vec3 e = c.at({i & 1 ? D.wide : -D.wide, i & 2 ? D.high : D.low, i & 4 ? D.rear : D.front});
    const float in = def.map->groundAt(e.x, e.z) - e.y;
    if (in <= 0) continue;
    const vec3 n = def.map->groundNormal(e.x, e.z);
    const float v = knock(e, n, 0.05f);
    if (v > hard && (n.y < 0.75f || air)) hard = v, where = e; else if (v > 7) hard = std::max(hard, v - 3), where = e;
    c.p += n * (std::min(in, 0.4f) * 0.35f);
  }
  // ---- walls, trees, whatever stands there. What is weak enough it goes through
  for (int i = 0; i < D.hull; i++) {
    const vec3 at = c.at({D.post[i].x, 0, D.post[i].y});
    const float r = D.post[i].z;
    vec3 q = at + vec3(0, D.climb - PhysWorld::STEP_UP, 0);
    const vec3 q0 = q;
    u32 what = NOBODY;
    if (!world.push(q, r, D.high - D.climb + PhysWorld::STEP_UP, &what)) continue;
    const vec3 out = q - q0;
    float l = std::hypot(out.x, out.z);
    if (l < 1e-5f) continue;
    const vec3 n{out.x / l, 0, out.z / l}, e = q0 + vec3(0, air ? D.com.y : 0.75f, 0) - n * r;
    const vec3 vc = c.speedAt(e);
    float into = -dot(vec3(vc.x, 0, vc.z), n);
    // (on tracks it does not have to run into it: it leans on it, and it goes)
    if (D.tracks && c.live() && std::fabs(c.gas) > 0.35f && dot(c.fwd() * (c.gas > 0 ? 1.0f : -1.0f), n) < -0.35f) into = std::max(into, 2.4f);
    const Stuff stuff = what < world.pieces.size() ? world.pieces[what].stuff : Stuff::BRICK;
    if (what != NOBODY && into > (D.tracks ? 0.5f : 2.5f) && !air && c.kind != CK_BIKE) {
      const float lost = world.ram(what, e, -n, D.mass, into, D.tracks ? 1.15f : 0.62f, D.tracks ? 1.0f : 3.0f, (u32)by);
      if (lost < 1) {
        c.v = c.v * (1 - lost); c.w = c.w * (1 - lost * 0.5f);
        if (c.crushT <= 0) { c.crushT = 0.12f; emit({Ev::GRIND, NOONE, c.who[0], c.id, 1, e, {}, -n, std::min(3.0f, into * 0.3f), 0, stuff}); }
        if (!D.tracks && lost > 0.12f) craftHurt(c.id, lost * into * 3.0f, NOONE, 0, e);
        continue;
      }
    }
    if (const float v = knock(e, n, 0.10f); v > hard) hard = v, where = e, of = stuff;
    l = std::min(l, 0.5f);
    c.p += n * (l * 0.55f);
  }
  // ---- hard into something: it takes it badly, and so do those in it
  const float bears = c.kind == CK_TANK ? 9.0f : c.kind == CK_JET ? 7.0f : air ? 4.2f : c.kind == CK_BIKE ? 6.5f : 7.5f;
  if (hard > bears) {
    const float k = c.kind == CK_TANK ? 1.6f : air ? 9.0f : c.kind == CK_BIKE ? 1.2f : 1.8f, much = sq(hard - bears) * k + (hard - bears) * 10;
    craftHurt(c.id, air ? much : c.kind == CK_BIKE ? std::min(std::min(much, D.hp * 0.30f), std::max(0.0f, c.hpNow - D.hp * 0.12f)) : std::min(much, D.hp * 0.62f), NOONE, 0, where);      // (on wheels no wall is the end of one that was whole; a motorbike is bent, no more)
    emit({Ev::GRIND, NOONE, NOONE, c.id, 0, where, {}, {0, 1, 0}, std::min(3.0f, hard * 0.3f), 0, of});
    // (whoever sits on it is shaken: he does not die of it)
    if (c.kind == CK_BIKE && hard > 9) for (u8 w : c.who) if (w != 255) if (Player& q = pl[w]; q.hp > 12) hurt(q, std::min((hard - 9) * 4, q.hp - 10), NOONE, CI_RAM, false, {0, -1, 0}, q.p + vec3(0, 1, 0));
  }
}
// two of them into each other
void Match::meet(Craft& A, Craft& B) {
  const CraftDef &a = A.d(), &b = B.d();
  if (length2(A.p - B.p) > sq(a.rear + b.rear + 2)) return;
  if (A.foot().y > B.at({0, b.high + 0.4f, 0}).y || B.foot().y > A.at({0, a.high + 0.4f, 0}).y) return;
  float deep = 0;
  vec3 n, at;
  for (int i = 0; i < a.hull; i++) for (int k = 0; k < b.hull; k++) {
    const vec3 p = A.at({a.post[i].x, 0.9f, a.post[i].y}), q = B.at({b.post[k].x, 0.9f, b.post[k].y});
    const float r = a.post[i].z + b.post[k].z, dx = p.x - q.x, dz = p.z - q.z, l = std::hypot(dx, dz);
    if (l < r && r - l > deep) { deep = r - l; n = l > 1e-3f ? vec3(dx / l, 0, dz / l) : vec3(1, 0, 0); at = mix(p, q, a.post[i].z / r); }
  }
  if (deep <= 0) return;
  const float ia = 1 / a.mass, ib = 1 / b.mass;
  const mat3 Ra = toMat3(A.q), Rb = toMat3(B.q);
  const vec3 Ia = inertiaOf(a), Ib = inertiaOf(b), ra = at - A.p, rb = at - B.p;
  A.p += n * (std::min(deep, 0.4f) * 0.6f * ia / (ia + ib)); B.p -= n * (std::min(deep, 0.4f) * 0.6f * ib / (ia + ib));
  A.asleep = B.asleep = false; A.still = B.still = 0;
  const float vn = dot(A.speedAt(at) - B.speedAt(at), n);
  if (vn >= 0) return;
  const float j = -vn * 1.15f / (1 / heavyAt(Ra, Ia, ia, ra, n) + 1 / heavyAt(Rb, Ib, ib, rb, n));
  A.v += n * (j * ia); A.w += turnedBy(Ra, Ia, cross(ra, n * j));
  B.v -= n * (j * ib); B.w -= turnedBy(Rb, Ib, cross(rb, n * j));
  if (const float hard = -vn; hard > 4) {
    const auto whose = [&](const Craft& by, const Craft& of) { return by.who[0] != 255 && by.team != of.team ? (int)by.who[0] : NOONE; };
    const float much = sq(hard - 3) * 3.4f;
    craftHurt(A.id, much * b.mass / (a.mass + b.mass) * (a.air() ? 5 : 1), whose(B, A), CI_RAM, at); craftHurt(B.id, much * a.mass / (a.mass + b.mass) * (b.air() ? 5 : 1), whose(A, B), CI_RAM, at);
    emit({Ev::GRIND, NOONE, NOONE, A.id, 0, at, {}, {0, 1, 0}, std::min(3.0f, hard * 0.3f), 0, Stuff::METAL});
  }
}
// whoever stands in its way
void Match::treads(Craft& c) {
  const CraftDef& D = c.d();
  const float r = 0.34f, len = D.rear - D.front;
  for (auto& p : pl) {
    if (!p.used || !p.alive || p.ride != 255 || length2(p.p - c.p) > sq(len)) continue;
    const vec3 l = c.own(p.p);
    // (one that flies: its body, not the boom over his head)
    const float rear = D.air() ? 2.4f : D.rear, wide = D.air() ? D.wide * 0.8f : D.wide;
    if (l.y > D.high - 0.15f || l.y + p.tall() < D.low || std::fabs(l.x) > wide + r || l.z < D.front - r || l.z > rear + r) continue;
    const float sx = wide + r - std::fabs(l.x), z0 = l.z - (D.front - r), z1 = rear + r - l.z, sz = std::min(z0, z1);
    const vec3 way = sx < sz ? vec3(l.x < 0 ? -1.0f : 1.0f, 0, 0) : vec3(0, 0, z0 < z1 ? -1.0f : 1.0f);
    vec3 n = rotate(c.q, way);
    n.y = 0; n = normalize(n);
    const vec3 v = c.speedAt(p.p);
    // (it is what comes at him that does it: somebody who runs into one that stands there only bumps into it)
    const float comes = dot(v, n), into = std::min(comes, comes - dot(p.v, n));
    if (into > 3.6f && c.live()) {
      const int by = c.who[0];
      if (by == NOONE || by == p.id || foes(pl[(size_t)by], p)) { p.v += n * (into * 0.8f) + vec3(0, 2.4f, 0); p.ground = false; ofThat = c.id; hurt(p, (into - 2.4f) * (c.kind == CK_TANK ? 60 : c.kind == CK_BIKE ? 11 : 24), by, CI_RAM, false, n, p.p + vec3(0, 0.9f, 0)); ofThat = -1; if (!p.alive) continue; }
    }
    vec3 q = p.p + n * std::min(sx < sz ? sx : sz, 0.35f);
    if (world.fits(q, 0.3f, 1.0f)) p.p.x = q.x, p.p.z = q.z;
    if (dot(p.v, n) < dot(v, n)) p.v += n * (dot(v, n) - dot(p.v, n));
  }
}

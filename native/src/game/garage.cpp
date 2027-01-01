#include "garage.h"
#include "liveries.h"
#include "../base/log.h"
#include "../match/guns.h"
#include "../world/materials.h"

Garage garage;

bool Garage::load(Blob b) {
  Reader r = b.reader();
  const u8* h = r.take(4);
  for (bool& m : craftMade) m = false;
  if (!h || std::memcmp(h, "OGCR", 4)) { logf("garage: no vehicles"); return false; }
  const u32 n = r.get<u32>();
  models.banks[4].load(r);
  for (u32 k = 0; k < n; k++) {
    const std::string id = r.str();
    std::vector<i32> l;
    r.list(l);
    for (int q = 0; q < CRAFT_KINDS; q++) if (id == CRAFTS[q].id && l.size() >= 6 && l[0] >= 0) {
      Mesh_& m = mesh[q];
      for (int i = 0; i < 4; i++) m.solid[i] = l[(size_t)i] >= 0 ? l[(size_t)i] : m.solid[std::max(0, i - 1)];
      for (int i = 0; i < 2; i++) m.glass[i] = l[4 + (size_t)i] >= 0 ? l[4 + (size_t)i] : i ? m.glass[0] : -1;
      m.box = models.banks[4].list[(size_t)m.solid[0]].box;
      craftMade[q] = true;
    }
  }
  models.livery.clear();
  for (int k = 0; k < CRAFT_KINDS; k++) for (int t = 0; t < 2; t++) { const Livery& l = liveryOf(k, t); for (vec3 c : {l.a, l.b, l.c}) models.livery.push_back(vec4(c, 1)); }
  for (int k = 0; k < CRAFT_KINDS; k++) if (CRAFTS[k].tracks) track[k] = std::make_unique<Loop>(CRAFTS[k]);
  return !r.bad;
}
void Garage::begin(const MapData* m, const PhysWorld* w) { end(); map = m; world = w; }
void Garage::end() {
  for (auto& s : seen) for (u32 id : s.loop) if (id) sound.stop(id, 0.1f);
  seen.clear(); now.clear(); map = nullptr; world = nullptr; cut();
}

// ---------------------------------------------------------------- where they are
void Garage::show(const std::vector<CraftNow>& a, const std::vector<CraftNow>& b, float k) {
  now = b;
  if (seen.size() != now.size()) { for (auto& s : seen) for (u32 id : s.loop) if (id) sound.stop(id, 0.1f); seen.assign(now.size(), Seen()); }
  for (size_t i = 0; i < std::min(a.size(), now.size()); i++) {
    const CraftNow& x = a[i];
    CraftNow& c = now[i];
    if (x.kind != c.kind || x.state == CS_AWAY || c.state == CS_AWAY || length2(x.p - c.p) > 100) continue;
    c.p = mix(x.p, c.p, k); c.v = mix(x.v, c.v, k); c.q = slerp(x.q, c.q, k);
    for (int m = 0; m < c.d().mounts; m++) { auto &u = c.aim[m]; const auto& w = x.aim[m]; u.yaw = w.yaw + std::remainder(u.yaw - w.yaw, TAU) * k; u.pitch = mixf(w.pitch, u.pitch, k); u.heat = mixf(w.heat, u.heat, k); }
    c.steer = mixf(x.steer, c.steer, k); c.rpm = mixf(x.rpm, c.rpm, k); c.rotor = mixf(x.rotor, c.rotor, k); c.gas = mixf(x.gas, c.gas, k);
    for (int s = 0; s < 2; s++) c.run[s] = mixf(x.run[s], c.run[s], k);
    for (int w = 0; w < c.d().wheels; w++) c.sag[w] = mixf(x.sag[w], c.sag[w], k);
  }
}
const CraftNow* Garage::of(int who, int* seat) const {
  if (who < 0 || who >= 255) return nullptr;
  for (auto& c : now) if (c.live()) if (const int s = c.seatOf(who); s >= 0) { if (seat) *seat = s; return &c; }
  return nullptr;
}
float Garage::trembles(const CraftNow& c) const { return c.kind == CK_TANK ? 0.55f + 0.45f * c.rpm : c.kind == CK_WASP ? 0.35f * c.rotor : c.kind == CK_JET ? 0.4f * c.rpm : 0.25f + 0.35f * c.rpm; }

// ---------------------------------------------------------------- its bones
int Garage::posed(const CraftNow& c, const Seen& s, int lod) {
  const CraftDef& D = c.d();
  const bool links = D.tracks && lod < 2 && track[c.kind];
  const int n = links ? CB_LINK + 2 * D.track.links : CB_LINK;
  const mat4 M = trs(c.p, c.q) * translation(-D.com);
  bones.assign((size_t)n, M);
  CraftNow rest;
  rest.kind = c.kind;
  auto about = [](vec3 at, quat q) { return translation(at) * trs({}, q) * translation(-at); };
  for (int m = 0; m < D.mounts; m++) {
    const quat t = c.turned(m), t0 = rest.turned(m);
    bones[CB_TURN0 + 2 * m] = M * (trs(c.axis(m), t) * rigidInverse(trs(rest.axis(m), t0)));
    bones[CB_GUN0 + 2 * m] = M * (trs(c.pin(m), t * axisAngle({1, 0, 0}, c.aim[m].pitch)) * rigidInverse(trs(rest.pin(m), t0)));
  }
  if (c.kind == CK_TANK) {
    bones[CB_SLIDE] = bones[CB_GUN0] * translation({0, 0, s.back[0]});
    // (blown up: its turret has been lifted out of its ring, and lies crooked on it)
    if (c.state == CS_WRECK) {
      const float u = sat(c.gone / 0.5f), up = std::sin(u * PI) * 1.4f, side = ((int)(c.p.x * 3) & 1 ? 1.0f : -1.0f) * smooth(0, 1, u);
      const mat4 off = M * translation(vec3(0.22f * side, up + 0.05f * u, 0.16f * u)) * about({0, 1.55f, 0}, eulerXYZ(0.05f * u, 0.5f * side * u, 0.10f * side)) * rigidInverse(M);
      for (int b : {CB_TURN0, CB_GUN0, CB_TURN1, CB_GUN1, CB_SLIDE}) bones[b] = off * bones[b];
    }
  }
  if (c.kind == CK_WASP) {
    const vec3 at = D.mount[0].pin + D.mount[0].muzzle;
    bones[CB_SPIN1] = M * about({-at.x, at.y, 0}, axisAngle({0, 0, 1}, s.turns[0])); bones[CB_SPIN2] = M * about({at.x, at.y, 0}, axisAngle({0, 0, 1}, -s.turns[1]));
    bones[CB_ROTOR] = M * about(D.hub, axisAngle({0, 1, 0}, c.run[0])); bones[CB_TAIL] = M * about(D.tail, axisAngle({1, 0, 0}, c.run[0] * 4.4f));
  }
  if (c.kind == CK_JET) {
    // (its legs swing forward and in, and are gone inside it: out only near the ground; the small wings behind go up and down as its nose does)
    const float in = 1 - s.gear, a = 1.62f * smooth(0, 0.86f, in), keep = in > 0.99f ? 0.0f : 1.0f - 0.45f * smooth(0.55f, 1.0f, in);
    auto leg = [&](vec3 at, quat q) { return M * translation(at) * trs({}, q) * scaling(vec3(std::max(keep, 1e-4f))) * translation(-at); };
    const vec3 A = D.wheel[0], B = D.wheel[2];
    bones[CB_GEAR] = bones[CB_WHEEL] = leg({0, 1.06f, A.z + 0.14f}, axisAngle({1, 0, 0}, -a));
    bones[CB_STEER] = bones[CB_WHEEL + 2] = leg({1.02f, 1.12f, B.z + 0.06f}, axisAngle({0, 0, 1}, -0.55f * a) * axisAngle({1, 0, 0}, -a));
    bones[CB_SLIDE] = bones[CB_WHEEL + 1] = leg({-1.02f, 1.12f, B.z + 0.06f}, axisAngle({0, 0, 1}, 0.55f * a) * axisAngle({1, 0, 0}, -a));
    bones[CB_TURN1] = M * about({1.235f, 1.575f, 5.62f}, axisAngle({1, 0, 0}, s.fin[1])); bones[CB_GUN1] = M * about({-1.235f, 1.575f, 5.62f}, axisAngle({1, 0, 0}, s.fin[0]));
  }
  if (c.kind == CK_JEEP && lod < 2) {
    // (the needles of its panel)
    const vec3 R{1, 0, 0}, N = normalize(cross(R, PANEL_UP));
    static const int B[DIALS] = {CB_TURN1, CB_GUN1, CB_TURN2, CB_GUN2, CB_ROTOR};
    for (int i = 0; i < DIALS; i++) { const DialAt& d = DIAL[i]; bones[B[i]] = M * about(PANEL_AT + R * d.x + PANEL_UP * d.y, axisAngle(N, (d.to - d.from) * needle(c, s.dial, i))); }
  }
  // ---- what it rolls on
  const mat4 bars = D.steerUp.y != 0 ? about(D.steerAt, axisAngle(normalize(D.steerUp), c.kind == CK_BIKE ? c.steer : c.steer * 7)) : mat4();
  if (D.steerUp.y != 0) bones[CB_STEER] = M * bars;
  if (c.kind == CK_BIKE) bones[CB_FLAP] = M * about(BIKE_PROP, axisAngle({1, 0, 0}, -1.42f * s.gear));
  if (!D.air()) for (int i = 0; i < D.wheels; i++) {
    const vec3 hub = D.wheel[i];
    const bool front = hub.z < 0 && !D.tracks;
    const float up = c.sag[i] - D.droop, roll = -c.run[hub.x > 0 || D.wheels == 2] / (D.tracks ? D.track.r : D.r);
    if (D.wheels == 2) {
      // (before: up and down along its fork, which goes round with the bars; behind: round where its swing arm is held)
      const vec3 along = normalize(D.steerUp);
      if (front) { const mat4 f = bars * translation(along * (up / along.y)); bones[CB_SLIDE] = M * f; bones[CB_WHEEL + i] = M * f * about(hub, axisAngle({1, 0, 0}, roll)); }
      else { const vec3 pivot = BIKE_PIN; const float a = -std::asin(clampv(up / (hub.z - pivot.z), -0.6f, 0.6f)); const mat4 f = about(pivot, axisAngle({1, 0, 0}, a)); bones[CB_GEAR] = M * f; bones[CB_WHEEL + i] = M * f * about(hub, axisAngle({1, 0, 0}, roll)); }
      continue;
    }
    bones[CB_WHEEL + i] = M * translation({0, up, 0}) * about(hub, (front ? axisAngle({0, 1, 0}, c.steer) : quat()) * axisAngle({1, 0, 0}, roll));
  }
  if (D.tracks) {
    const TrackDef& T = D.track;
    auto end = [&](vec2 at, float r, int side) { return M * about({0, at.y, at.x}, axisAngle({1, 0, 0}, -c.run[side] / (r + 0.036f))); };
    bones[CB_WHEEL + 14] = end(T.back, T.rBack, 1); bones[CB_WHEEL + 15] = end(T.front, T.rFront, 1); bones[CB_GEAR] = end(T.back, T.rBack, 0); bones[CB_FLAP] = end(T.front, T.rFront, 0);
    if (links) {
      const Loop& L = *track[c.kind];
      const float step = L.all / T.links;
      // (its links: each where it is on its way round, told from where it was built)
      static std::vector<mat4> home[CRAFT_KINDS];
      auto& H = home[c.kind];
      if (H.empty()) for (int g = 0; g < 2; g++) for (int i = 0; i < T.links; i++) H.push_back(rigidInverse(L.link(i * step, (g ? 1 : -1) * T.x)));
      for (int g = 0; g < 2; g++) {
        float sag[WHEELS / 2];
        for (int i = 0; i < D.wheels / 2; i++) sag[i] = c.sag[i * 2 + g] - D.droop;
        for (int i = 0; i < T.links; i++) bones[(size_t)(CB_LINK + g * T.links + i)] = M * (L.link(i * step + c.run[g], (g ? 1 : -1) * T.x, sag) * H[(size_t)(g * T.links + i)]);
      }
    }
  }
  return n;
}

// ---------------------------------------------------------------- drawn
void Garage::draw(vec3 eye, float zoom) {
  for (size_t i = 0; i < now.size(); i++) {
    const CraftNow& c = now[i];
    Seen& s = seen[i];
    const Mesh_& m = mesh[c.kind];
    if (c.state == CS_AWAY || m.solid[0] < 0) { s.last.clear(); continue; }
    const CraftDef& D = c.d();
    const vec3 mid = c.at((m.box.lo + m.box.hi) * 0.5f);
    const float r = length(m.box.half()), d = dist(mid, eye) / std::max(0.2f, zoom);
    if (d > 1500) { s.last.clear(); continue; }
    const float near_ = std::max(0.0f, d - r * 0.6f);
    int lod = near_ < 8 ? 0 : near_ < 34 ? 1 : near_ < 110 ? 2 : 3;
    // (not back and forth between two of them)
    if (s.lod >= 0 && lod != s.lod && std::abs(lod - s.lod) == 1) { static const float AT[] = {8, 34, 110}; const float e = AT[std::min(lod, s.lod)]; if (std::fabs(near_ - e) < e * 0.05f) lod = s.lod; }
    s.lod = lod;
    const int n = posed(c, s, lod);
    const u32 at = models.bone(bones.data(), n), was = (int)s.last.size() == n && !fresh && d < 300 ? models.bone(s.last.data(), n) : at;
    const LitAt l = models.litAt(mid + vec3(0, 0.3f, 0));
    Thing t;
    t.bank = 4; t.layer = c.kind; t.mesh = m.solid[lod]; t.shade = m.solid[std::min(3, lod + 1)]; t.bones = at; t.was = was;
    t.light = l.light; t.way = l.way; t.sun = l.sun; t.open = l.open; t.at = mid; t.radius = r; t.dist = d;
    t.hurt = c.state == CS_WRECK ? sat(c.gone / 0.35f) : c.hp < 0.35f ? 0.28f * (1 - c.hp / 0.35f) : 0; t.embers = c.state == CS_WRECK ? sat(1.2f - c.gone / 16) : 0;
    t.paintAt = {(float)(c.paint & 1), s.lampA, s.lampB}; t.shine = c.rotor;
    models.add(t);
    if (m.glass[0] >= 0 && c.state == CS_LIVE && d < 260) { t.kind = 1; t.shadow = false; t.mesh = m.glass[lod > 1]; t.shade = -1; models.add(t); }
    s.last = bones;
    (void)D;
  }
  fresh = false;
}

Box3 Garage::shown(CraftKind k, int paint) {
  const Mesh_& m = mesh[k < CRAFT_KINDS ? k : 0];
  if (k >= CRAFT_KINDS || m.solid[0] < 0) return {};
  CraftNow c;
  c.kind = k; c.state = CS_LIVE; c.p = c.d().com; c.run[0] = 0.62f;
  Seen s;
  if (k == CK_JET) s.gear = 0;
  Thing t;
  t.bank = 4; t.layer = k; t.mesh = m.solid[1]; t.bones = t.was = models.bone(bones.data(), posed(c, s, 1));
  t.light = vec3(0.36f, 0.38f, 0.41f); t.way = {0, 0.5f, 0}; t.sun = 1; t.open = 1; t.radius = 20; t.paintAt = {(float)(paint & 1), 0, 0};
  models.add(t);
  return m.box;
}

// ---------------------------------------------------------------- how somebody sits in it
float Garage::facing(const CraftNow& c, int s) const { const vec3 f = rotate(c.q * c.seatTurn(s), vec3(0, 0, -1)); return std::atan2(-f.x, -f.z); }
vec3 Garage::eyeAt(const CraftNow& c, int s) const {
  const CraftDef& D = c.d();
  const SeatDef& S = D.seat[s];
  const vec3 at = c.seatAt(s);
  const quat q = c.seatTurn(s);
  switch (S.pose) {
    case SP_STANDS: return c.at(at + rotate(q, vec3(0, S.on >= 0 ? D.mount[S.on].pin.y - S.at.y + 0.20f : 1.62f, 0.02f)));
    case SP_INSIDE: return c.at(c.pin(0) + rotate(c.turned(0), vec3(0.46f, 0.84f, -0.15f)));                        // (out of the sight on its roof: before the gun up there, or that would hang in it)
    case SP_STICK: return c.at(at + (c.kind == CK_WASP ? vec3(-0.02f, 0.75f, 0.10f) : vec3(0, 0.66f, -0.10f)));
    case SP_BARS: case SP_PILLION: return c.at(at + vec3(0, S.pose == SP_BARS ? 0.66f : 0.70f, S.pose == SP_BARS ? 0.05f : -0.02f));
    default: return c.at(at + rotate(q, vec3(0, 0.67f, -0.06f)));
  }
}
Sits Garage::seat(const CraftNow& c, int s) const {
  const CraftDef& D = c.d();
  const SeatDef& S = D.seat[s];
  Sits o;
  o.pose = S.pose; o.at = c.at(c.seatAt(s)); o.q = c.q * c.seatTurn(s); o.armed = S.mount < 0 && S.job == SJ_RIDES;
  auto world_ = [&](vec3 p) { return c.at(p); };
  auto way = [&](vec3 d) { return rotate(c.q, d); };
  auto grip = [&](int k, vec3 at, vec3 along, vec3 up) { auto& h = o.hand[k]; h.on = true; h.at = at; h.way = along; h.up = up; };
  auto feet = [&](vec3 l, vec3 r) { o.feet = true; o.foot[0] = world_(l); o.foot[1] = world_(r); };
  if (S.mount >= 0 && S.pose == SP_STANDS) {
    // (a hand on either grip behind the gun)
    const quat q = c.lie(S.mount);
    const vec3 pin = c.at(c.pin(S.mount));
    for (int k = 0; k < 2; k++) grip(k, pin + rotate(q, vec3(k ? 0.052f : -0.052f, 0.004f, 0.435f)), rotate(q, vec3(0, 0, -1)), rotate(q, vec3(0, 1, 0)));
  }
  if (S.pose == SP_WHEEL) {
    const vec3 a = normalize(D.steerUp), x{1, 0, 0}, y = cross(a, x);
    const float turned = clampv(c.steer * 7, -1.0f, 1.0f), R = 0.185f;
    for (int k = 0; k < 2; k++) {
      const float g = (k ? 0.18f : PI - 0.18f) + turned;
      const vec3 rim = x * std::cos(g) + y * std::sin(g), t = (y * std::cos(g) - x * std::sin(g)) * (k ? 1.0f : -1.0f);
      grip(k, world_(D.steerAt + rim * R), way(-a), way(t));
    }
    const vec3 h = S.at;
    feet({h.x - 0.13f, h.y - 0.44f, h.z - 0.66f}, {h.x + 0.13f, h.y - 0.42f, h.z - 0.68f});
  }
  if (S.pose == SP_BARS) {
    const quat t = axisAngle(normalize(D.steerUp), c.steer);
    for (int k = 0; k < 2; k++) { const float g = k ? 1.0f : -1.0f; const vec3 b{BIKE_GRIP.x * g, BIKE_GRIP.y, BIKE_GRIP.z}; grip(k, world_(D.steerAt + rotate(t, b - D.steerAt)), way(rotate(t, normalize(vec3(-0.10f * g, -0.42f, -1)))), way(rotate(t, vec3(-g, 0.08f, 0.10f)))); }
    feet({-BIKE_PEG.x, BIKE_PEG.y + 0.07f, BIKE_PEG.z}, {BIKE_PEG.x, BIKE_PEG.y + 0.07f, BIKE_PEG.z});
  }
  if (S.pose == SP_PILLION) feet({-BIKE_PEG2.x, BIKE_PEG2.y + 0.07f, BIKE_PEG2.z}, {BIKE_PEG2.x, BIKE_PEG2.y + 0.07f, BIKE_PEG2.z});
  if (S.pose == SP_STICK) {
    const vec3 h = S.at + vec3(0, c.kind == CK_WASP ? 0.07f : 0, 0);      // (he sits lower in the one than in the other)
    // (the stick between his knees; the lever by his left hand, that takes it up and down)
    grip(1, world_({h.x, h.y + 0.12f, h.z - 0.37f}), way(normalize(vec3(0, -0.45f, -1))), way(normalize(vec3(0, 1, -0.45f))));
    grip(0, world_({h.x - 0.255f, h.y - 0.075f + 0.03f * c.rotor, h.z - 0.10f}), way(normalize(vec3(-0.25f, -0.92f, -0.36f))), way(normalize(vec3(0, 0.42f, -0.90f))));
    feet({h.x - 0.10f, h.y - 0.20f, h.z - 0.70f}, {h.x + 0.10f, h.y - 0.20f, h.z - 0.70f});
  }
  if (S.pose == SP_EDGE) { const vec3 h = c.seatAt(s); const quat q = c.seatTurn(s); feet(h + rotate(q, vec3(-0.12f, -0.50f, -0.42f)), h + rotate(q, vec3(0.12f, -0.50f, -0.42f))); }
  return o;
}

// ---------------------------------------------------------------- the eye behind it
void Garage::behind(const CraftNow& c, float yaw, float pitch, float dt, Camera& cam) {
  //                                          jeep              bike              tank              wasp               jet
  static const struct { float up, back; } V[CRAFT_KINDS] = {{2.75f, 6.6f}, {1.95f, 4.1f}, {3.55f, 9.4f}, {3.70f, 9.6f}, {4.3f, 17.0f}};
  const auto& v = V[c.kind];
  const vec3 look = lookDir(yaw, pitch), foot = c.d().air() ? c.p - vec3(0, c.d().com.y, 0) : c.foot();
  // (its nose down, its tail comes up: over that as well)
  const float down = c.d().air() ? std::max(0.0f, std::sin(pitch - std::asin(clampv(c.fwd().y, -1.0f, 1.0f)))) : 0;
  const vec3 pivot = foot + vec3(0, v.up + down * (c.kind == CK_WASP ? 3.2f : 2.0f), 0);
  float back = v.back;
  RayHit h;
  if (world) {
    // (nothing stands between it and what it follows)
    if (world->ray(pivot, -look, back + 0.4f, h)) back = std::max(0.6f, h.t - 0.4f);
  }
  if (map) for (float t = 1; t < back; t += 0.5f) { const vec3 q = pivot - look * t; if (q.y < map->groundAt(q.x, q.z) + 0.35f) { back = std::max(0.6f, t - 0.5f); break; } }
  far_ = far_ < 0 || back < far_ ? back : far_ + (back - far_) * ease(3.0f, dt);
  cam.eye = pivot - look * far_;
  cam.rot = lookQuat(yaw, pitch);
}

// ---------------------------------------------------------------- what its instruments say
float Garage::needle(const CraftNow& c, const Dial& d, int which) {
  switch (which) {
    case DI_SPEED: return sat(std::fabs(dot(c.v, c.fwd())) * 2.23694f / 80);          // miles an hour, to 80
    case DI_OIL: return sat(d.oil / 80);                                              // psi, to 80
    case DI_FUEL: return sat(c.fuel);
    case DI_TEMP: return sat((d.temp * 1.8f + 32 - 100) / 160);                       // degrees F, 100 to 260
    default: return sat((d.volts - 18) / 14);                                         // V, 18 to 32
  }
}
static void reads(Garage::Dial& o, const CraftNow& c, float dt, bool runs, bool stands) {
  const CraftDef& D = c.d();
  if (!o.begun) { o = {}; o.begun = true; o.v = c.v; o.temp = runs ? 78 : 24; o.heat = runs ? 500 : 24; o.pull = {}; }
  // ---- how it is thrown about
  o.pull += ((c.v - o.v) / std::max(1e-3f, dt) - o.pull) * ease(7, dt);
  if (length2(o.pull) > 90 * 90) o.pull = normalize(o.pull) * 90;
  o.v = c.v;
  const vec3 felt = o.pull + vec3(0, 9.81f, 0);
  o.g += (dot(felt, c.up()) / 9.81f - o.g) * ease(9, dt);
  o.slip += (clampv(dot(felt, c.right()) / 9.81f, -1.0f, 1.0f) - o.slip) * ease(5, dt);
  const float v = length(c.v), ahead = dot(c.v, c.fwd());
  o.aoa += ((v > 14 && ahead > 4 ? std::atan2(-dot(c.v, c.up()), ahead) : 0) - o.aoa) * ease(8, dt);
  o.trip += v * dt;
  // ---- how hard its engine works, how warm that makes it
  const float ill = c.hp < 0.5f ? (0.5f - c.hp) * 2 : 0;
  float load = 0;
  if (c.kind == CK_WASP) load = c.rotor * (stands ? 0.24f : 0.20f + 0.42f * length(o.pull + vec3(0, 12, 0)) / 12 + 0.20f * sq(sat(v / D.top)));
  else if (c.kind == CK_JET) load = c.rotor * (0.58f + 0.42f * std::max(0.0f, c.gas));
  else load = runs ? std::max(0.10f, std::fabs(c.gas)) * (0.45f + 0.55f * c.rpm) : 0;
  o.torque += (load - o.torque) * ease(5, dt);
  o.on = runs ? o.on + dt : 0;
  const float to = runs ? 84 + 14 * o.torque + 38 * ill : 24;
  o.temp += (to - o.temp) * ease(runs ? 0.05f + 0.10f * ill : 0.006f, dt);
  o.heat += ((runs ? (c.kind == CK_JET ? 380 + 560 * o.torque : 420 + 340 * o.torque) + 160 * ill : 24) - o.heat) * ease(runs ? 1.6f : 0.15f, dt);
  // (oil: as fast as the engine turns; less of it once it has been shot through. The battery: 24 V by itself, 28 with the engine going, down while that is being started)
  o.oil += ((runs ? (16 + 46 * c.rpm) * (1 - 0.7f * ill) : 0) - o.oil) * ease(6, dt);
  o.volts += ((runs ? o.on < 0.8f ? 19.5f : 28.2f - 0.5f * o.torque - 3.5f * ill : 24.3f) - o.volts) * ease(5, dt);
}

// ---------------------------------------------------------------- what they throw up, what they leave behind them in the air
void Garage::step(float dt, vec3 eye, int own, bool mute) {
  time += dt;
  static const u16 TAR = (u16)matOf("tarmac"), GRAVEL = (u16)matOf("gravel"), GRASS = (u16)matOf("grass_ground");
  for (size_t i = 0; i < now.size(); i++) {
    const CraftNow& c = now[i];
    Seen& s = seen[i];
    const CraftDef& D = c.d();
    if (s.kind != c.kind || s.state != c.state) {
      const bool new_ = c.state == CS_LIVE;
      if (new_ || s.kind != c.kind) { auto loop = s.loop; u32 l[4]; std::copy(loop, loop + 4, l); s = Seen(); std::copy(l, l + 4, s.loop); }
      s.kind = c.kind; s.state = c.state;
    }
    if (c.state == CS_AWAY) continue;
    const float far = dist(c.p, eye), slow = far > 60 ? 0.45f : 1;
    const bool driven = c.live() && c.who[0] != 255, near_ = far < 190;
    // ---- its guns: a barrel that has gone back comes forward again, others spin down
    for (int m = 0; m < D.mounts; m++) { s.shot[m] += dt; if (s.back[m] > 0) s.back[m] = std::max(0.0f, s.back[m] - dt * (s.back[m] > 0.30f ? 0.9f : 0.42f)); }
    for (int k = 0; k < 2; k++) { s.spin[k] += ((s.shot[0] < 0.12f ? 52.0f : 0.0f) - s.spin[k]) * ease(s.shot[0] < 0.12f ? 14 : 2.2f, dt); s.turns[k] += s.spin[k] * dt; }
    if (c.kind == CK_BIKE) s.gear += ((driven || !c.live() ? 1.0f : 0.0f) - s.gear) * ease(7, dt);      // (its prop: up as soon as somebody is on it)
    if (const int who = c.who[0]; (who != 255 ? who : -1) != s.rider) s.rider = who != 255 ? who : -1, s.dial.trip = 0;
    if ((int)i == own || far < 40) reads(s.dial, c, dt, driven && c.fuel > 0 && (!D.air() || c.rotor > 0.3f), (int)i == own && high < 0.3f && length(c.v) < 1); else s.dial.begun = false;
    if (c.kind == CK_JET) {
      const float over = map ? c.foot().y - std::max(map->groundAt(c.p.x, c.p.z), map->waterTop(c.p.x, c.p.z)) : 0;
      s.gear = clampv(s.gear + ((over < 11 && length(c.v) < 34) || !driven ? 1.0f : -1.0f) * dt / 1.5f, 0.0f, 1.0f);
      quat turned = conj(s.lay) * c.q;
      if (turned.w < 0) turned = {-turned.x, -turned.y, -turned.z, -turned.w};
      const float up = clampv(2 * turned.x / std::max(1e-3f, dt), -2.0f, 2.0f), roll = clampv(2 * turned.z / std::max(1e-3f, dt), -3.0f, 3.0f);
      for (int k = 0; k < 2; k++) s.fin[k] += (clampv(up * 0.26f + roll * (k ? -0.10f : 0.10f), -0.38f, 0.38f) - s.fin[k]) * ease(7, dt);
    }
    s.lay = c.q;
    // ---- its lamps
    const float v = length(c.v), vF = dot(c.v, c.fwd());
    s.lampA += ((driven ? D.air() ? 0.9f : 1.6f : 0) - s.lampA) * ease(9, dt);
    s.lampB += ((driven ? c.brake || (c.gas < -0.05f && vF > 0.5f) ? 3.4f : 0.7f : 0) - s.lampB) * ease(14, dt);
    if (!near_) continue;
    const vec3 foot = c.foot(), F = c.fwd();
    const float ground = map ? map->groundAt(c.p.x, c.p.z) : 0, water = map ? map->waterTop(c.p.x, c.p.z) : -99;
    if ((int)i == own) { RayHit h; const float below = std::max(ground, water); high = foot.y - below; if (D.air() && world && world->ray(foot - vec3(0, 0.1f, 0), {0, -1, 0}, std::max(0.5f, high), h)) high = std::min(high, h.t + 0.1f); }
    const LitAt l = models.litAt(c.p + vec3(0, 0.6f, 0));
    // ---- what it rolls on flies up behind it, or the water it goes through
    if (!D.air() && c.live() && v > 1.5f) {
      const u16 mat = map ? map->groundMatAt(c.p.x, c.p.z) : 0;
      const bool wet = water > foot.y + 0.05f, deck = foot.y > ground + 0.4f;
      const float much = wet ? 1 : deck || mat == TAR ? 0.10f : mat == GRAVEL ? 0.75f : mat == GRASS ? 0.42f : 0.85f, size = c.kind == CK_TANK ? 1.35f : c.kind == CK_BIKE ? 0.45f : 0.9f;
      s.dust -= dt * v * (0.35f + 0.65f * much) * slow;
      if (s.dust <= 0) {
        s.dust = c.kind == CK_TANK ? 1.3f : 1.6f;
        for (int k = 0; k < (D.wheels == 2 ? 1 : 2); k++) {
          const vec3 at = c.at({D.wheels == 2 ? 0.0f : (k ? 1.0f : -1.0f) * std::fabs(D.wheel[D.wheels - 1].x), 0.10f, D.tracks ? D.rear - 0.4f : D.wheel[D.wheels - 1].z + 0.25f});
          if (wet) { fx.spray(vec3(at.x, water + 0.05f, at.z), c.v * 0.25f + vec3(0, 0.7f + 0.10f * v, 0), 0.6f + 0.05f * v * size, l); fx.spray(vec3(c.at({0, 0, D.front}).x, water + 0.05f, c.at({0, 0, D.front}).z), c.v * 0.6f + vec3(0, 0.5f + 0.08f * v, 0), 0.5f + 0.04f * v, l); continue; }
          if (much < 0.2f && v < 9) continue;
          const vec3 col = mat == GRASS ? vec3(0.36f, 0.31f, 0.21f) : mat == TAR || deck ? vec3(0.40f, 0.39f, 0.37f) : vec3(0.47f, 0.40f, 0.29f);
          fx.dust(at + rng.inBall() * 0.12f, c.v * 0.16f + vec3(rng.f(-0.3f, 0.3f), rng.f(0.25f, 0.7f), rng.f(-0.3f, 0.3f)), (0.34f + 0.012f * v) * size, std::min(0.34f, (0.05f + 0.012f * v) * much), col, rng.f(0.9f, 1.7f) * (0.6f + 0.4f * size));
        }
      }
    }
    // ---- the wind under a rotor, or under a jet that hangs: dust all round, or water
    if (D.air() && c.live() && c.rotor > 0.7f && v < 45) {
      const float over = foot.y - std::max(ground, water), reach = c.kind == CK_JET ? 13.0f : 10.0f;
      if (over < reach) {
        s.wash -= dt * slow * (1 - over / reach) * 34;
        for (int k = 0; k < 4 && s.wash <= 0; k++) {
          s.wash += 1;
          const float a = rng.f(0, TAU), r = rng.f(0.55f, 1.0f) * (c.kind == CK_JET ? 3.4f : D.blade);
          const vec3 out{std::cos(a), 0, std::sin(a)}, at = vec3(c.p.x, 0, c.p.z) + out * r;
          const float g = map ? std::max(map->groundAt(at.x, at.z), map->waterTop(at.x, at.z)) : ground;
          const LitAt q = models.litAt(vec3(at.x, g + 0.5f, at.z));
          if (water > ground && g <= water + 0.01f) fx.spray(vec3(at.x, g + 0.04f, at.z), out * rng.f(3.0f, 6.0f) + vec3(0, 0.6f, 0), 0.8f, q);
          else fx.dust(vec3(at.x, g + 0.15f, at.z), out * rng.f(4.5f, 9.0f) + vec3(0, rng.f(0.1f, 0.6f), 0), rng.f(0.35f, 0.6f), 0.17f * (1 - over / reach), vec3(0.45f, 0.39f, 0.29f), rng.f(0.9f, 1.6f));
        }
      }
    }
    // ---- what comes out of its pipes
    if (driven && far < 80) for (int k = 0; k < 2; k++) if (D.pipe[k].y > 0) {
      const vec3 at = c.at(D.pipe[k]);
      if (c.kind == CK_JET) {
        // (its burner: long and white hot when he asks for all of it)
        const float on = sat(c.gas) * sat(c.rotor * 2 - 1), q = rng.f(0.85f, 1.1f);
        if (on > 0.05f) { fx.beam(at, at - F * ((0.8f + 2.6f * on) * q), {1.0f, 0.42f, 0.16f}, 0.30f, 3.4f * on); fx.beam(at, at - F * ((0.4f + 1.4f * on) * q), {0.55f, 0.62f, 1.0f}, 0.22f, 5.5f * on); fx.glow(at - F * 0.2f, {1.0f, 0.55f, 0.24f}, 0.9f, 1.4f * on, 0.3f); fx.glimmer(at - F * 0.8f, vec3(1.0f, 0.5f, 0.2f) * (9 * on), 9); }
        continue;
      }
      if (c.kind == CK_WASP) continue;
      s.pipe -= dt * (c.kind == CK_TANK ? 5 + 15 * std::fabs(c.gas) : 2 + 6 * std::fabs(c.gas));
      if (s.pipe > 0) continue;
      s.pipe = 1;
      const float hard = std::fabs(c.gas);
      if (c.kind == CK_TANK) fx.dust(at, -F * rng.f(1.0f, 2.2f) + vec3(0, 0.6f, 0) + c.v * 0.7f, 0.16f, 0.05f + 0.10f * hard, vec3(0.10f), rng.f(0.5f, 1.1f));
      else if (far < 35) fx.dust(at, -F * 0.6f + vec3(0, 0.3f, 0) + c.v * 0.6f, 0.05f, 0.05f + 0.05f * hard, vec3(0.45f), rng.f(0.3f, 0.6f));
    }
    // ---- hit: it smokes, it burns, it is gone
    const vec3 engine = c.at(c.kind == CK_TANK ? vec3(0.3f, 1.55f, 2.6f) : c.kind == CK_JEEP ? vec3(0.1f, 1.25f, -1.6f) : c.kind == CK_BIKE ? vec3(0, 0.6f, 0) : c.kind == CK_WASP ? vec3(0, 2.0f, 0.9f) : vec3(0, 1.7f, 3.2f));
    if (c.live() && c.hp < 0.5f) {
      s.smoke -= dt * (0.5f + 2.2f * (0.5f - c.hp) * 2) * slow;
      if (s.smoke <= 0) { s.smoke = 0.11f; const float k = 1 - c.hp * 2; fx.dust(engine + rng.inBall() * 0.15f, c.v * 0.25f + vec3(rng.f(-0.2f, 0.2f), rng.f(0.9f, 1.7f), rng.f(-0.2f, 0.2f)), 0.30f + 0.25f * k, 0.12f + 0.30f * k, mix(vec3(0.42f), vec3(0.055f), k), rng.f(1.4f, 2.6f)); }
      if (c.hp < 0.2f) fx.fire(engine, 0.55f, 0.8f, dt * slow, s.flame);
    }
    if (c.state == CS_WRECK) {
      const float k = sat(1.25f - c.gone / 20);
      if (k > 0) { fx.fire(c.at(c.kind == CK_BIKE ? vec3(0, 0.4f, 0) : D.com + vec3(0, 0.5f, 0)), 1.25f * k * (c.kind == CK_BIKE ? 0.5f : 1.0f), k, dt * slow, s.flame); if (far < 90 && c.kind != CK_BIKE) fx.fire(engine, 0.9f * k, 0.7f * k, dt * slow, s.smoke); }
      else { s.smoke -= dt * slow; if (s.smoke <= 0) { s.smoke = 0.22f; fx.dust(c.at(D.com), vec3(rng.f(-0.2f, 0.2f), 0.9f, rng.f(-0.2f, 0.2f)), 0.4f, 0.22f, vec3(0.08f), 2.6f); } }
    }
  }
  noises(dt, eye, own, mute);
}

// ---------------------------------------------------------------- something has happened to one of them
void Garage::event(const Ev& e, vec3 eye, bool mute) {
  auto say = [&](const char* n, vec3 at, float near_, float far, float vol, float lo = 0.96f, float hi = 1.05f, float delay = 0) {
    if (mute) return;
    const float l = dist(at, eye);
    if (l > far) return;
    Say_ s;
    s.near = near_; s.far = far; s.vol = vol; s.rate = rng.f(lo, hi); s.delay = delay + (l > 25 ? std::min(1.2f, (l - 12) / 343) : 0);
    if (l > 1.5f && l < 90 && world && !world->clear(eye, at + vec3(0, 0.4f, 0))) s.dull = 0.5f;
    sound.at(n, at, s);
  };
  if (e.k == Ev::SHOT) {
    const int id = (int)e.a, m = (int)e.b;
    if (id < 0 || id >= (int)now.size() || m < 0 || m >= MOUNTS) return;
    const CraftNow& c = now[(size_t)id];
    Seen& s = seen[(size_t)id];
    // (from where that gun is shown now: a moment has gone by since)
    const vec3 way = e.dir, at = e.at + (c.p - e.at) * 0.0f;
    const float l = dist(at, eye);
    s.shot[m] = 0;
    if (e.item == CI_CANNON) {
      s.back[0] = 0.42f;
      fx.shot(at, way, 3, false, false, c.v); fx.shot(at + way * 0.4f, way, 3, false, false, c.v);
      fx.shines(at + way * 0.8f, vec3(1.0f, 0.66f, 0.34f) * 90, 26);
      for (int k = 0; k < 9; k++) { const vec3 d = normalize(way + rng.inBall() * 0.45f); fx.dust(at + way * rng.f(0.1f, 1.2f), d * rng.f(4, 15) + c.v * 0.5f, 0.35f, 0.34f, vec3(0.46f, 0.43f, 0.38f), rng.f(0.6f, 1.5f)); }
      // (out of its brake to either side; and what lies on the ground before it jumps)
      const vec3 side = normalize(cross(way, vec3(0, 1, 0)));
      for (float g : {-1.0f, 1.0f}) for (int k = 0; k < 3; k++) fx.dust(at - way * 0.2f, side * (g * rng.f(4, 9)) - way * 1.5f, 0.22f, 0.30f, vec3(0.5f), rng.f(0.3f, 0.7f));
      if (map) { const vec3 q = at + way * 2.0f; const float g = map->groundAt(q.x, q.z); if (at.y - g < 4 && l < 120) for (int k = 0; k < 12; k++) { const float a = rng.f(0, TAU); const vec3 o{std::cos(a), 0, std::sin(a)}; fx.dust(vec3(q.x, g + 0.1f, q.z) + o * rng.f(0.3f, 1.6f), o * rng.f(2, 6) + vec3(0, rng.f(0.3f, 1.2f), 0), 0.4f, 0.24f, vec3(0.46f, 0.39f, 0.29f), rng.f(0.8f, 1.8f)); } }
      if (l < 16) fx.shake = std::max(fx.shake, 0.55f * (1 - l / 16));
      say("cannon", at, 16, 420, 1.15f, 0.97f, 1.03f); if (l > 90) say("cannon_far", at, 60, 900, 0.9f);
    } else if (e.item == CI_ROCKETS || e.item == CI_GUIDED) {
      fx.shot(at, way, 2, false, false, c.v);
      for (int k = 0; k < 4; k++) fx.dust(at - way * rng.f(0.6f, 2.0f), -way * rng.f(3, 8) + c.v * 0.6f, 0.22f, 0.36f, vec3(0.7f), rng.f(0.5f, 1.1f));
      say("rocket_out", at, 9, 260, 0.95f, 0.95f, 1.06f);
    } else {
      fx.shot(at, way, e.item == CI_HEAVY || e.item == CI_JETGUN ? 2.4f : 1.5f, false, false, c.v);
      if (l < 30) { const quat q = c.lie(m); fx.casing(at - way * 1.05f, rotate(q, vec3(0.9f, 0.1f, 0.2f)), c.v, false); }
      if (e.item == CI_HEAVY) { say("gun_heavy", at, 9, 220, 0.95f, 0.97f, 1.03f); if (l > 60) say("gun_heavy_far", at, 40, 620, 0.8f); }
      else if (e.item == CI_COAX) say("gun_coax", at, 7, 170, 0.8f, 0.98f, 1.03f);
    }
    return;
  }
  if (e.k == Ev::GRIND) {
    const float k = std::min(3.0f, e.a), l = dist(e.at, eye);
    if (l > 140) return;
    const bool hard = e.stuff == Stuff::METAL || e.stuff == Stuff::TIN || e.stuff == Stuff::STONE || e.stuff == Stuff::CONCRETE || e.stuff == Stuff::BRICK;
    fx.impact(e.at, e.dir, -e.dir, e.stuff, 0.8f + k * 0.7f, 0, true);
    if (hard) for (int n = 0; n < (int)(4 + 6 * k); n++) fx.sparkle(e.at + rng.inBall() * 0.15f, e.dir * rng.f(0.5f, 2.5f) + rng.inBall() * (1.5f + k), rng.f(0.15f, 0.5f));
    say(e.stuff == Stuff::WOOD ? "imp_wood_break" : "crunch", e.at, 5, 80, clampv(0.25f + 0.28f * k, 0.2f, 1.1f), 0.85f, 1.12f);
    return;
  }
  if (e.k == Ev::BOARD && e.item >= 0 && e.item < (int)now.size()) {
    const CraftNow& c = now[(size_t)e.item];
    say(c.kind == CK_TANK ? "hatch" : c.kind == CK_BIKE ? "cloth" : "door", e.at + vec3(0, 0.8f, 0), 2.5f, 26, 0.7f, 0.94f, 1.05f);
    return;
  }
  if (e.k == Ev::CRAFT && e.n == 2) { for (int k = 0; k < 24; k++) fx.sparkle(e.at, normalize(rng.onBall() + vec3(0, 0.8f, 0)) * rng.f(4, 15), rng.f(0.5f, 1.6f)); say("crunch", e.at, 14, 240, 1.2f, 0.6f, 0.7f); return; }
  if (e.k == Ev::MOUNT && !e.b && e.item >= 0 && e.item < (int)now.size()) say(now[(size_t)e.item].kind == CK_TANK && e.n == 0 ? "breech" : "fol_click", e.at, 3, 24, 0.8f, 0.97f, 1.02f);
}

// ---------------------------------------------------------------- what goes on all the time: engines, tracks, blades, whatever turns
void Garage::noises(float dt, vec3 eye, int own, bool mute) {
  // (the loudest of them: more than that nobody can tell apart)
  struct L { float loud; int i; };
  std::vector<L> l;
  static const float HEARD[CRAFT_KINDS] = {110, 120, 190, 330, 520};
  for (size_t i = 0; i < now.size(); i++) { const CraftNow& c = now[i]; const float d = dist(c.p, eye), f = HEARD[c.kind]; if (!mute && c.live() && c.rpm > 0.02f && d < f) l.push_back({(int)i == own ? 9.0f : 1 - d / f, (int)i}); }
  std::sort(l.begin(), l.end(), [](const L& a, const L& b) { return a.loud > b.loud; });
  if (l.size() > 7) l.resize(7);
  for (size_t i = 0; i < now.size(); i++) {
    const CraftNow& c = now[i];
    Seen& s = seen[i];
    const bool on = std::any_of(l.begin(), l.end(), [&](const L& q) { return q.i == (int)i; });
    const float v = length(c.v), d = dist(c.p, eye);
    // (what comes towards one sounds higher than what goes away)
    const float to = d > 1 ? dot(c.v, (eye - c.p) / d) : 0, pitch = (int)i == own ? 1 : clampv(1 / (1 - clampv(to, -90.0f, 90.0f) / 343), 0.78f, 1.32f);
    float turning = 0;
    for (int m = 0; m < c.d().mounts; m++) { turning = std::max(turning, std::fabs(std::remainder(c.aim[m].yaw - s.yawWas[m], TAU)) / std::max(1e-3f, dt)); s.yawWas[m] = c.aim[m].yaw; }
    s.turn += (sat(turning * 1.6f) - s.turn) * ease(9, dt);
    struct { const char* n; float vol, rate, near_; } K[4] = {};
    switch (c.kind) {
      case CK_TANK: K[0] = {"eng_tank", 0.55f + 0.45f * c.rpm, 0.72f + 0.62f * c.rpm, 9}; K[1] = {"trk_tank", sat(v / 9) * 0.85f, 0.70f + v * 0.036f, 7}; K[2] = {"turret", s.turn * 0.5f, 0.95f, 4}; break;
      case CK_JEEP: K[0] = {"eng_jeep", 0.45f + 0.45f * c.rpm, 0.68f + 0.85f * c.rpm, 5}; K[1] = {"tyres", sat(v / 16) * 0.5f, 0.8f + v * 0.014f, 4}; break;
      case CK_BIKE: K[0] = {"eng_bike", 0.45f + 0.5f * c.rpm, 0.60f + 1.15f * c.rpm, 5}; break;
      case CK_WASP: K[0] = {"rotor", 0.35f + 0.75f * c.rotor, 0.55f + 0.45f * c.rotor + 0.05f * sat(v / 50), 16}; K[1] = {"turbine", 0.55f * c.rotor, 0.55f + 0.45f * c.rotor, 7}; K[2] = {"minigun", s.shot[0] < 0.10f && !c.aim[0].other ? 0.95f : 0, 1, 10}; break;
      case CK_JET: K[0] = {"eng_jet", 0.45f + 0.65f * c.rpm, 0.65f + 0.45f * c.rpm, 24}; K[1] = {"roar", sat(c.gas) * 0.9f * c.rotor, 0.9f + 0.2f * sat(v / 90), 30}; K[2] = {"minigun", s.shot[0] < 0.10f && !c.aim[0].other ? 0.9f : 0, 0.82f, 12}; break;
      default: break;
    }
    for (int k = 0; k < 4; k++) {
      const float want = on && K[k].n ? K[k].vol : 0;
      s.vol[k] += (want - s.vol[k]) * ease(k == 2 ? 22 : 6, dt);
      if (s.vol[k] < 0.012f && want <= 0) { if (s.loop[k]) sound.stop(s.loop[k], 0.08f), s.loop[k] = 0; continue; }
      if (!K[k].n) continue;
      if (!s.loop[k]) { Say_ q; q.loop = true; q.near = K[k].near_; q.far = HEARD[c.kind]; q.vol = s.vol[k]; q.rate = K[k].rate; q.echo = 0.35f; s.loop[k] = sound.at(K[k].n, c.p, q); if (!s.loop[k]) continue; }
      sound.move(s.loop[k], c.p);
      sound.level(s.loop[k], s.vol[k] * ((int)i == own ? 0.8f : 1.0f), K[k].rate * pitch);
    }
  }
}

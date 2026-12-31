#include "arms.h"
#include "../match/guns.h"

static const float VM_FOV = 68, ADS_DOWN = 0.14f, AWAY = 0.17f;
static const vec3 SHOULDER[2] = {{0.2f, -0.29f, 0.1f}, {-0.12f, -0.31f, -0.06f}}, SWAY_PIVOT{0.1f, -0.14f, -0.32f}, CHEST{0.02f, -0.28f, 0.14f};
static const float L1 = 0.34f, L2 = 0.3f;
static const float LIT_AT = 0.20f, DROP_AT = 1.15f;   // s from the click to a flare's burning, and to its leaving the hand (move.cpp)
static const float TOSS_AT = 0.30f;       // s from the beginning of a throw to the pack's leaving the hand (Match::toss)
static const float MUZZLE_LONG[4] = {0, 0.14f, 0.055f, 0.13f};
static const float TUCK[5][6] = {{-0.03f, -0.02f, 0.13f, 0.55f, 0.3f, 0.3f}, {-0.03f, -0.02f, 0.13f, 0.55f, 0.3f, 0.3f}, {-0.01f, -0.03f, 0.1f, 0.65f, 0.15f, 0.1f}, {0.02f, -0.04f, 0.1f, 0.35f, 0.15f, 0}, {0, -0.05f, 0.08f, 0.2f, 0, 0}};

static float softClamp(float x, float m) { return m * std::tanh(x / m); }
static float st(float a, float b, float x) { return smooth(a, b, x); }
static float win(float u, float a, float b, float c, float d) { return st(a, b, u) * (1 - st(c, d, u)); }
static float ez(float u, int e) { return e == 1 ? u : e == 2 ? 1 - (1 - u) * (1 - u) : e == 3 ? u * u : u * u * (3 - 2 * u); }
// turned about Y, then X, then Z (three.js' 'YXZ')

void Arms::set(int id, bool now) {
  if (now) { cur = armory.held(id); want = 0; itemNow = id; awayT = -1; drawT = 0; act.kind = 0; fireT = 9; lastBones.clear(); packW = 1; packT = 9; sqT = 9; return; }
  if (id == item()) return;
  want = id;
  act.kind = 0;
  if (cur) awayT = AWAY; else set(id, true);
}
void Arms::fire(bool hushed) {
  (void)hushed;
  if (want) set(want, true), drawT = 1;
  if (!cur) return;
  float a = 1 - ads * 0.84f;
  recZ.v += cur->kickZ * (38 - ads * 8);
  recX.v += cur->kickX * 34 * a;
  recU.v += cur->kickZ * 7 * ads;
  if (rng.chance(0.3f)) kickSide = -kickSide;
  float side = kickSide * (0.35f + rng.f() * 0.65f);
  recY.v += side * cur->kickY * 34 * a;
  recR.v -= side * (0.35f + cur->kickX * 9) * a;
  ride = std::min(1.0f, ride + 0.2f);
  fireT = 0;
  caseIn = !cur->casing.empty() && cur->hasEject ? (cur->kind == HK_SHOTGUN ? 0.2f : cur->bolt ? 0.5f : 0) : -1;
}
void Arms::reload(float secs, bool each, bool first, bool empty) {
  if (want) set(want, true);
  if (!cur) return;
  act = {};
  act.kind = 1; act.dur = std::max(0.2f, secs);
  if (each) act.clip = first ? "shell1" : "shell";
  else {
    bool dry = empty && cur->clip("reload0");
    act.clip = dry ? "reload0" : "reload";
    act.then = dry ? "after0" : "after";
    act.thenSecs = 0.35f;
  }
}
void Arms::stopReload() {
  if (act.kind != 1) return;
  if (act.clip[0] == 's' && cur->clip("shut")) { act = {}; act.kind = 5; act.dur = 0.5f; act.clip = "shut"; }
  else act.kind = 0;
}
void Arms::melee(bool heavy) {
  if (want) set(want, true);
  if (!cur) return;
  act = {};
  act.kind = 2; act.heavy = heavy;
  if (cur->kind == HK_FISTS) { act.clip = heavy ? "heavy" : punch ? "blow2" : "blow"; punch = !punch; }
  else if (cur->kind == HK_MELEE) act.clip = heavy ? "heavy" : "blow";
  else act.clip = "butt";
  const HeldClip* c = cur->clip(act.clip.c_str());
  act.dur = c ? c->secs : 0.5f;
}
void Arms::hit() { if (act.kind != 2 || hitStop > 0) return; hitStop = act.heavy ? 0.075f : 0.05f; recZ.v += 0.32f; recX.v += 1.1f; recR.v += 0.9f; }
void Arms::toss() {
  if (!cur) return;
  act = {};
  act.kind = 3; act.clip = "throw";
  const HeldClip* c = cur->clip("throw");
  act.dur = c ? c->secs : cur->id == guns.c4 ? 0.62f : cur->id == guns.insert ? 1.42f : 0.6f;
}
void Arms::jolt(float p) {
  float k = std::min(2.2f, 0.5f + p * 0.5f);
  recX.v -= 0.9f * k; recR.v += (rng.chance(0.5f) ? -1 : 1) * 1.5f * k; recY.v += (rng.f() - 0.5f) * 1.8f * k; land.v -= 0.25f * k;
}
void Arms::useShot(int which, float secs) { act = {}; act.kind = 4; act.which = which; act.dur = secs; shotNow = which; }

// ---------------------------------------------------------------- the bomb
int codeAt(u32 code, int k) { for (int i = CODE_LONG - 1; i > k; i--) code /= 10; return (int)(code % 10); }
float keyTime(int what, u32 code, int k) {
  // (nobody types like a clock: a little early here, a little late there, the same for everybody who sees it)
  float off = k < CODE_LONG && k > 0 ? ((hashU32(code * 31 + (u32)k) >> 8) / 16777216.0f - 0.5f) : 0;
  if (what == 1) return k >= CODE_LONG ? 3.48f : 1.0f + k * 0.335f + off * 0.10f;
  return k >= CODE_LONG ? 5.62f : 1.25f + k * 0.60f + off * 0.26f;
}
std::string bombLine(int what, float t, u32 code, float clock) {
  auto runs = [&] { if (clock < 0) return std::string(CODE_LONG, '*'); int s = (int)std::ceil(clock); char b[16]; std::snprintf(b, sizeof b, "%d:%02d", s / 60, s % 60); return std::string(b); };
  if (!what) return runs();
  int n = 0;
  while (n < CODE_LONG && t >= keyTime(what, code, n)) n++;
  if (t > keyTime(what, code, CODE_LONG)) return what == 1 ? runs() : std::string(CODE_LONG, '-');
  if (what == 2 && !n) return runs();
  std::string s(CODE_LONG - n, '*');
  for (int k = 0; k < n; k++) s += (char)('0' + codeAt(code, k));
  return s;
}
void bombParts(std::vector<BombPart>& out, const std::string& line, bool lit, bool lamp, int key, float down) {
  const Bombpack& b = armory.bomb;
  mat4 one;
  for (int m : b.body) out.push_back({m, one});
  if (lit) out.push_back({b.lcd, one});
  if (lamp) out.push_back({b.lamp, one});
  for (int k = 0; k < 12; k++) out.push_back({b.key[k], k == key ? translation({0, -0.0021f * down, 0}) : one});
  // (it is written from the right)
  if (lit) for (int i = 0, n = (int)line.size(); i < n; i++) if (int m = b.letter[line[i] & 127]; m >= 0) out.push_back({m, translation(b.line - vec3((n - i - 0.5f) * b.pitch, 0, 0))});
}

// a clip at u of it: the weapon where its own pose has it plus what the clip does to that, its parts and the hands with it
void Arms::place(const HeldClip& c, float u, const HeldClip* idle, bool rootToo) {
  vec3 cp, ip;
  quat cq, iq;
  c.root(u, cp, cq);
  if (idle) idle->root(0, ip, iq); else { ip = cp; iq = cq; }
  if (rootToo) { quat inv = conj(iq); rootP = rootP + rotate(rootQ, rotate(inv, cp - ip)); rootQ = normalize(rootQ * (inv * cq)); }
  quat ci = conj(cq);
  int n = std::min((int)cur->parts.size(), c.parts);
  for (int k = 0; k < n; k++) { auto p = c.part(u, k); partOn[k] = p.on; partAt[k] = trs(p.p, p.q); }
  for (int s = 0; s < 2; s++) {
    HandAt h = c.hand(u, s, &poseB[s], &poseMix[s]);
    if (h.pose >= 0) { h.p = rotate(ci, h.p - cp); h.q = ci * h.q; h.elbow = rotate(ci, h.elbow - cp); }
    hands[s] = h;
  }
}

void Arms::update(float dt, const ArmsIn& s) {
  dt = clampv(dt, 0.0f, 0.1f);
  in = s;
  time += dt;
  caseOut = false;
  if (awayT >= 0 && (awayT -= dt) <= 0) { set(want, true); }
  if (shotWant != shotNow && !act.kind) { shotNow = shotWant; shotT = 0; if (shotNow < 0) drawT = 0; }
  shotT = std::min(1.0f, shotT + dt / 0.32f);
  loaded = s.loaded;
  const Held* c = cur;
  bool gun = c && (c->kind == HK_RIFLE || c->kind == HK_SHOTGUN || c->kind == HK_PISTOL || c->id == guns.spy), using_ = act.kind == 1 || act.kind == 3 || act.kind == 4;
  wantAds = s.aim && gun && !using_ && !s.sprint && shotNow < 0 && awayT < 0;
  bool run = s.sprint && s.speed > 1 && !wantAds;
  float up = c && (c->bolt || c->scope) ? 0.25f : c && c->kind == HK_PISTOL ? 0.13f : c && c->kind == HK_SHOTGUN ? 0.19f : 0.17f;
  adsRaw = sat(adsRaw + (wantAds ? dt / up : -dt / ADS_DOWN));
  ads = wantAds ? 1 - (1 - adsRaw) * (1 - adsRaw) * (1 - adsRaw) : adsRaw * adsRaw * (3 - 2 * adsRaw);
  int optic = s.parts & 3;
  bool dot = c && optic && c->dot;
  float want_ = !gun ? VM_FOV : dot ? 50 : c->adsFov > 0 ? c->adsFov : c->kind == HK_RIFLE ? 47 : c->kind == HK_SHOTGUN ? 52 : 42;
  fov = (VM_FOV + (want_ - VM_FOV) * ads) * PI / 180;
  sprintT += ((run && !act.kind ? 1 : 0) - sprintT) * ease(9, dt);
  crouchT += ((s.crouch ? 1 : 0) - crouchT) * ease(12, dt);
  proneT += ((s.prone ? 1 : 0) - proneT) * ease(7, dt);
  crawlT += ((s.prone && s.speed > 0.35f && !wantAds && fireT > 0.35f && !act.kind && awayT < 0 ? 1 : 0) - crawlT) * ease(7, dt);
  crawlPh += dt * (3.1f + s.speed * 1.5f) * std::min(1.0f, crawlT * 3) * (s.moveF < -0.2f ? -1 : 1);
  viewDip = crawlT * (0.022f * std::sin(crawlPh * 2) - 0.012f); viewRoll = crawlT * 0.035f * std::sin(crawlPh);
  moveT += ((s.ground ? std::min(1.0f, s.speed / 4.3f) : 0) - moveT) * ease(12, dt);
  drawT = std::min(1.0f, drawT + dt / 0.35f);
  zapW += ((zapOn ? 1 : 0) - zapW) * ease(zapOn ? 8 : 6, dt); zapT += dt;
  weldW += ((s.burns ? 1 : 0) - weldW) * ease(s.burns ? 13 : 7, dt);
  if (cur && cur->id == guns.c4) {
    // (the next pack comes up once the last has left the hand)
    sqT += dt; packT += dt;
    const bool has = s.left > 0 && act.kind != 3;
    if (act.kind == 3) packT = act.t < TOSS_AT ? 9 : 0;
    packW = clampv(packW + (has && packT > 0.10f ? dt / 0.34f : act.kind == 3 && act.t < TOSS_AT ? 0 : -dt / 0.20f), 0.0f, 1.0f);
    bailW += ((s.out ? 1 : 0) - bailW) * ease(7, dt);
    loneW += ((s.left > 0 ? 0 : 1) - loneW) * ease(5, dt);
  }
  fireT += dt;
  if (s.ground && !wasGround) land.v -= 0.9f;
  wasGround = s.ground;
  for (Spring* q : {&land, &recZ, &recX, &recU, &recY, &recR}) q->step(dt);
  ride *= std::exp(-dt * (fireT < 0.16f ? 0.6f : 8));
  float gm = 1 - ads * 0.94f;
  dragF.v += clampv(s.moveF - mvF, -3.0f, 3.0f) * 0.055f * gm; dragR.v += clampv(s.moveR - mvR, -3.0f, 3.0f) * 0.075f * gm;
  mvF = s.moveF; mvR = s.moveR;
  dragF.step(dt); dragR.step(dt);
  strafe += (clampv(s.moveR / 5, -1.0f, 1.0f) * gm - strafe) * ease(7, dt);
  rise += (clampv((s.ground ? 0 : s.moveY) / 5, -1.0f, 1.0f) * gm - rise) * ease(9, dt);
  float gain = 1 - ads * 0.95f;
  swayX.v += clampv(s.lookX, -0.08f, 0.08f) * 4.5f * gain; swayY.v += clampv(s.lookY, -0.08f, 0.08f) * 4.5f * gain;
  swayX.step(dt); swayY.step(dt);
  if (act.kind) {
    if (hitStop > 0) hitStop -= dt; else act.t += dt;
    if (act.t >= act.dur) {
      int was = act.kind;
      if (was == 1 && !act.then.empty() && c && c->clip(act.then.c_str())) { std::string n = act.then; float d = act.thenSecs; act = {}; act.kind = 5; act.clip = n; act.dur = d; }
      else { act = {}; if (was == 4) { shotNow = shotWant; shotT = 0; drawT = 0; } }
    }
  }

  // ---- the arms as a whole: breath, a walk's slow figure of eight, a run's pump, a little behind the look
  float amp = moveT * (1 - ads * 0.95f) * (1 - crouchT * 0.35f) * (1 - proneT) * (1.7f + sprintT * 2.1f), rate = run ? 13.5f : (crouchT > 0.5f ? 7.2f : 9.0f) + s.speed * 0.4f;
  bob += dt * rate * (0.3f + moveT * 0.7f);
  float bx = std::sin(bob * 0.5f), by = (std::cos(bob) - 1) * 0.5f, idleW = (1 - ads * 0.95f) * (1 - moveT * 0.6f), bt = time * 1.35f, lx = softClamp(swayX.x, 0.035f), ly = softClamp(swayY.x, 0.03f);
  swayQ = eulerYXZ(ly * 0.9f + std::sin(bt + 0.6f) * 0.006f * idleW + std::sin(bob) * 0.0045f * amp + land.x * 0.2f + softClamp(dragF.x, 0.05f) * 0.6f - rise * 0.035f, lx * 0.9f + std::sin(bt * 0.5f + 0.4f) * 0.005f * idleW + bx * 0.0055f * amp,
                   lx * 0.35f + std::sin(bt * 0.5f + 1.3f) * 0.011f * idleW + bx * 0.008f * amp - strafe * 0.045f + softClamp(dragR.x, 0.06f) * 0.9f);
  vec3 pv = rotate(swayQ, SWAY_PIVOT);
  swayP = {SWAY_PIVOT.x - pv.x + std::sin(bt * 0.5f) * 0.0014f * idleW + bx * 0.0048f * amp - lx * 0.012f - softClamp(dragR.x, 0.05f) * 0.35f,
           SWAY_PIVOT.y - pv.y + std::sin(bt) * 0.0024f * idleW + by * 0.0062f * amp + ly * 0.01f + land.x * 0.06f - crouchT * 0.006f - rise * 0.012f, SWAY_PIVOT.z - pv.z + softClamp(dragF.x, 0.05f) * 0.3f};
  if (act.kind == 2) {
    float u = act.t / act.dur, w = win(u, 0, 0.26f, 0.3f, 0.5f), th = st(0.3f, 0.52f, u) * (1 - st(0.6f, 1, u)), hv = act.heavy ? 1.35f : 1;
    bool butt = act.clip == "butt", fist = c && c->kind == HK_FISTS;
    vec3 wind = fist ? vec3(0.01f, -0.06f, -0.02f) : butt ? vec3(0.02f, -0.08f, 0.02f) : vec3(0.03f, -0.15f, -0.05f), thru = fist ? vec3(-0.02f, 0.09f, 0.02f) : butt ? vec3(-0.05f, 0.1f, -0.02f) : vec3(-0.09f, 0.21f, 0.09f), t3 = (wind * w + thru * th) * hv;
    if (fist && act.clip == "blow2") t3.y = -t3.y, t3.z = -t3.z;
    quat q = eulerYXZ(t3.x, t3.y, t3.z);
    swayP = rotate(q, swayP - CHEST) + CHEST; swayP.z -= 0.03f * th * hv;
    swayQ = q * swayQ;
  }
  partAt.assign(c ? c->parts.size() : 0, mat4());
  partOn.assign(c ? c->parts.size() : 0, 0);
  hands[0] = hands[1] = {};
  scope = false;
  if (job) { ads = adsRaw = 0; act.kind = 0; drawT = 0; fov = VM_FOV * PI / 180; return; }   // (nothing else is in the hands meanwhile)
  if (shotNow >= 0 || !c) return;

  // ---- how the weapon is carried
  float P[6];
  for (int i = 0; i < 6; i++) P[i] = c->hip[i];
  if (gun && ads > 0.001f) {
    float pitch = dot ? 0 : c->adsPitch, cs = std::cos(pitch), sn = std::sin(pitch), a = ads;
    vec3 m = dot ? vec3(0, c->dotY, c->dotZ) : c->sight, q{m.x, m.y * cs - m.z * sn, m.y * sn + m.z * cs};
    P[0] += (-q.x - P[0]) * a; P[1] += (-q.y - P[1]) * a; P[2] += ((dot ? -c->dotView : c->adsZ) - q.z - P[2]) * a; P[3] += (pitch - P[3]) * a;
    P[4] *= 1 - a; P[5] *= 1 - a;
    float arc = std::sin(PI * std::min(1.0f, a)) * (wantAds ? 1 : 0.6f);
    P[1] -= arc * 0.014f; P[5] -= arc * 0.07f;
  }
  for (int i = 0; i < 6; i++) P[i] += c->sprint[i] * sprintT;
  if (moveT > 0.01f) {
    float lag = bob - 0.7f, m = moveT * (1 - ads * 0.9f) * (1 - proneT), r = sprintT, low = crouchT * (1 - proneT), step = std::cos(lag), side = std::sin(lag * 0.5f);
    P[0] += m * side * (0.0022f + 0.017f * r); P[1] += m * (step * (0.0014f + 0.011f * r) - std::fabs(side) * 0.006f * r); P[2] += m * r * 0.012f * std::sin(lag * 0.5f + 0.9f);
    P[3] += m * step * (0.007f + 0.03f * r + 0.004f * low); P[4] += m * side * (0.008f + 0.055f * r); P[5] += m * side * (0.016f + 0.07f * r + 0.012f * low);
  }
  { float w = crouchT * (1 - ads) * (1 - proneT) * (1 - sprintT); P[0] -= w * 0.012f; P[1] += w * 0.012f; P[2] += w * 0.018f; P[5] += w * 0.1f; }
  if (proneT > 0.01f) {
    float w = proneT * (1 - ads), k = ez(crawlT, 0) * w;
    P[0] -= w * 0.03f; P[1] += w * 0.018f; P[5] += w * 0.06f;
    if (k > 0.001f) {
      float a = crawlPh + PI, f = std::cos(a), u = std::max(0.0f, std::sin(a));
      bool sh = c->kind == HK_PISTOL || c->kind == HK_THROW;
      P[0] += k * (0.05f + 0.02f * u); P[1] += k * (-0.055f + 0.055f * u); P[2] += k * (-0.03f - 0.075f * f); P[3] += k * (0.1f + 0.14f * u); P[4] += k * (sh ? 0.35f : 0.5f + 0.06f * f); P[5] += k * (sh ? -0.35f : -0.85f - 0.1f * u);
    }
  }
  { float d = 1 - ez(drawT, 2); P[1] -= d * 0.28f; P[3] -= d * 0.9f; P[2] += d * 0.05f; P[5] += d * 0.55f; P[4] += d * 0.3f; }
  if (vaultT < 0.55f) { vaultT += dt; float v = win(vaultT / 0.55f, 0, 0.3f, 0.55f, 1); P[0] += v * 0.03f; P[1] -= v * 0.13f; P[3] += v * 0.42f; P[4] += v * 0.3f; P[5] += v * 0.5f; }
  if (awayT >= 0) { float a = st(0, 1, 1 - awayT / AWAY); P[1] -= a * 0.3f; P[0] += a * 0.05f; P[3] -= a * 0.75f; P[4] -= a * 0.35f; P[5] -= a * 0.6f; }
  {  // back off what is in front of it
    float to = sat((c->reach + 0.06f - s.wall) / 0.32f);
    tuckT += (to - tuckT) * ease(10, dt);
    if (c->kind < 5 && tuckT > 0.001f) { float w = ez(tuckT, 0) * (1 - 0.6f * ads) * (act.kind == 2 ? 0.35f : 1); for (int i = 0; i < 6; i++) P[i] += TUCK[c->kind][i] * w; }
  }
  scope = c->scope && ads > 0.92f && !using_;
  float shk = ride * ride * (1 - ads * 0.7f), t = time;
  rootP = {P[0] + std::sin(t * 71) * 0.0011f * shk, P[1] + recU.x * 0.12f + std::sin(t * 93 + 1) * 0.0011f * shk, P[2] + recZ.x + ride * 0.011f * (1 - ads * 0.6f)};
  rootQ = eulerYXZ(P[3] + recX.x + shk * 0.014f, P[4] + recY.x + std::sin(t * 59) * 0.004f * shk, P[5] + recR.x);

  // ---- and what it is doing
  const HeldClip *idle = c->clip("idle"), *dry = !loaded && c->slideLock ? c->clip("dry") : nullptr, *go = nullptr;
  float u = 0;
  if (act.kind && act.kind != 4) { go = c->clip(act.clip.c_str()); u = act.t / act.dur; }
  else if (const HeldClip* f = c->clip("fire"); f && fireT < f->secs) { go = f; u = fireT / f->secs; if (dry && fireT > 0.02f) go = dry, u = 0; }
  if (go && go->frames) place(*go, u, idle, true);
  else if (dry && dry->frames) place(*dry, 0, idle, true);
  else if (idle && idle->frames) place(*idle, 0, idle, false);
  if (c->kind == HK_FISTS && idle) { vec3 ip; quat iq; idle->root(0, ip, iq); rootP = rootP - vec3(c->hip[0], c->hip[1], c->hip[2]); }
  if (caseIn >= 0 && fireT >= caseIn) { caseIn = -1; caseOut = !scope; }
}

// two bones from s to t, bent toward pole: how the upper one lies and the elbow turns (its hinge along x)
static void ik(vec3 s, vec3 t, vec3 pole, quat& qu, quat& ql) {
  vec3 d = t - s;
  float dist = length(d);
  d = dist < 1e-5f ? vec3(0, -1, 0) : d / dist;
  dist = clampv(dist, std::fabs(L1 - L2) + 1e-3f, L1 + L2 - 1e-4f);
  vec3 p = pole - d * dot(pole, d);
  if (length2(p) < 1e-8f) p = vec3(0, 0, -1) + d * d.z;
  p = normalize(p);
  float a = std::acos(clampv((L1 * L1 + dist * dist - L2 * L2) / (2 * L1 * dist), -1.0f, 1.0f));
  vec3 u = normalize(d * std::cos(a) + p * std::sin(a)), e = s + u * L1, f = normalize(s + d * dist - e), w = f - u * dot(f, u);
  if (length2(w) < 1e-8f) w = -p;
  w = normalize(w);
  vec3 h = normalize(cross(u, w));
  mat3 m;
  m.c[0] = h; m.c[1] = -u; m.c[2] = -w;
  qu = toQuat(m);
  ql = axisAngle({1, 0, 0}, std::acos(clampv(dot(u, f), -1.0f, 1.0f)));
}

// C4: the firing device in the right hand, a pack of it in the left for as long as there is one
void Arms::charge(const std::function<void(int, const mat4&, vec3, float)>& put, const mat4& root, HandAt h[2]) {
  const Gear& k = armory.gear;
  const float still = 1 - 0.7f * sprintT, a = time * 1.35f;
  // ---- the right: squeezed quickly, let go slowly; nearer the middle once it is alone
  const float in = st(0, 0.055f, sqT) * (1 - st(0.17f, 0.42f, sqT)), push = st(0, 0.05f, sqT) * (1 - st(0.10f, 0.40f, sqT)), lone = ez(loneW, 0);
  {
    vec3 p = mix(vec3(0.112f, -0.101f, -0.264f), vec3(0.088f, -0.090f, -0.256f), lone) + vec3(std::sin(a * 0.7f + 0.4f) * 0.0008f, std::sin(a + 1.1f) * 0.0011f, 0) * still;
    p = p + vec3(-0.004f, 0.006f, -0.018f) * push;
    const quat q = eulerYXZ(0.21f + 0.06f * push, -0.35f + 0.06f * lone, -0.52f - 0.05f * push);
    std::vector<Gear::Part> l;
    k.device(l, root * trs(p, q), in, 1 - bailW);
    for (auto& e : l) put(e.mesh, e.at, vec3(1.0f), 1);
    h[0] = {k.squeeze.pose, p + rotate(q, mix(k.squeeze.p, k.squeeze.p2, in)), q * k.squeeze.q, vec3(0.46f, -0.36f, 0.10f)}; poseB[0] = k.squeeze.other; poseMix[0] = in;
  }
  // ---- the left: up from below with a pack; back, and thrown; empty, and down
  const bool tossed = act.kind == 3;
  const float t = tossed ? act.t : 0, up = ez(packW, 0);
  if (!tossed && up <= 0.001f) { h[1].pose = -1; return; }
  vec3 p{-0.160f, -0.150f, -0.395f};
  quat q = eulerYXZ(0.88f, 0.38f, 0.31f);
  p = p + vec3(std::sin(a * 0.6f + 2.1f) * 0.0010f, std::sin(a * 0.9f + 0.2f) * 0.0016f, 0) * still;
  float open = 0;
  bool has = true;
  if (tossed) {
    const float back = st(0, 0.17f, t) * (1 - st(0.17f, TOSS_AT, t)), go = st(0.15f, TOSS_AT + 0.04f, t), after = st(TOSS_AT + 0.02f, act.dur, t);
    p = p + vec3(-0.030f, -0.050f, 0.085f) * back + vec3(0.075f, 0.105f, -0.150f) * go + vec3(-0.14f, -0.42f, 0.12f) * after;
    q = eulerYXZ(-0.42f * back + 0.34f * go, 0.16f * back - 0.30f * go, -0.14f * go) * q;
    open = st(TOSS_AT - 0.04f, TOSS_AT + 0.05f, t);
    has = t < TOSS_AT;
  } else { p = p + vec3(-0.060f, -0.33f, 0.06f) * (1 - up); q = eulerYXZ(-0.70f * (1 - up), 0, 0.25f * (1 - up)) * q; }
  if (has) {
    const mat4 m = root * trs(p, q);
    put(k.pack[0], m, vec3(1.0f), 1);
    put(k.lamp, m, vec3(1.0f), std::fmod(time, 1.6f) < 0.10f ? 2.2f : 0.10f);
  }
  h[1] = {k.carry.pose, p + rotate(q, k.carry.p), q * k.carry.q, vec3(-0.44f, -0.40f, 0.02f)}; poseB[1] = k.carry.other; poseMix[1] = open;
}

// a flare in the left hand: struck, held out while it catches, laid down
void Arms::signal(const std::function<void(int, const mat4&, vec3, float)>& put, const mat4& root, HandAt h[2]) {
  const Gear& k = armory.gear;
  const float still = 1 - 0.7f * sprintT, a = time * 1.30f, t = act.kind == 3 ? act.t : -1;
  static const quat LIES = [] { mat3 r; r.c[0] = normalize(vec3(0.80f, 0.17f, -0.57f)); r.c[2] = normalize(cross(r.c[0], vec3(0.50f, -0.35f, 0.79f))); r.c[1] = cross(r.c[2], r.c[0]); return toQuat(r); }();
  vec3 p = vec3(-0.075f, -0.098f, -0.310f) + vec3(std::sin(a * 0.6f + 2.1f) * 0.0011f, std::sin(a * 0.9f + 0.2f) * 0.0017f, 0) * still;
  quat q = LIES;
  float open = 0;
  bool has = true;
  stickLit = 0;
  if (t >= 0) {
    // (back and across, quickly forward: that strikes it. It kicks as it catches. Then down before the feet, and let go)
    const float back = st(0, 0.11f, t) * (1 - st(0.12f, 0.19f, t)), kick = st(LIT_AT - 0.01f, LIT_AT + 0.03f, t) * std::exp(-std::max(0.0f, t - LIT_AT - 0.03f) * 7), down = st(DROP_AT - 0.24f, DROP_AT + 0.03f, t), off = st(DROP_AT + 0.02f, act.dur, t);
    const float shiver = (t > LIT_AT ? 1 - down : 0) * 0.0009f;
    p = p + vec3(-0.055f, -0.020f, 0.055f) * back + vec3(-0.018f, 0.020f, 0.020f) * kick + vec3(0.030f, -0.085f, -0.110f) * down + vec3(-0.10f, -0.36f, 0.16f) * off;
    p = p + vec3(std::sin(time * 71), std::sin(time * 83 + 1), std::sin(time * 97 + 2)) * shiver;
    q = eulerYXZ(0.38f * back + 0.10f * kick - 0.10f * down, 0.14f * kick - 0.62f * down, 0.10f * kick - 0.20f * down) * q;
    open = st(DROP_AT - 0.03f, DROP_AT + 0.07f, t);
    has = t < DROP_AT;
    if (has && t > LIT_AT) stickLit = st(LIT_AT, LIT_AT + 0.05f, t) * (1 + 0.9f * std::exp(-(t - LIT_AT) * 6));
  }
  const mat4 m = trs(p, q);
  if (has) {
    const vec3 tone = FLARE_TUBE[0];
    put(k.flare, root * m, tone, 1); put(k.flarecap, root * m, vec3(1.0f), 1);
    if (stickLit > 0) put(k.ember, root * m, mix(FLARE_LIGHT[0], vec3(1.0f), 0.35f), 6 * stickLit);
  }
  stick = root * m;
  h[1] = {k.stick.pose, p + rotate(q, k.stick.p), q * k.stick.q, vec3(-0.40f, -0.36f, 0.12f)}; poseB[1] = k.stick.other; poseMix[1] = open;
  h[0].pose = -1;
}
// a blowtorch in the right: before us, its nozzle to the side; lit, it is held out, the nozzle to where we look
void Arms::torch(const std::function<void(int, const mat4&, vec3, float)>& put, const mat4& root, HandAt h[2]) {
  const Gear& k = armory.gear;
  // (a turn that takes one pair of directions into another)
  auto turned = [](vec3 a0, vec3 b0, vec3 a1, vec3 b1) {
    auto of = [](vec3 a, vec3 b) { mat3 r; r.c[0] = normalize(a); r.c[2] = normalize(cross(r.c[0], b)); r.c[1] = cross(r.c[2], r.c[0]); return toQuat(r); };
    return normalize(of(a1, b1) * conj(of(a0, b0)));
  };
  static const quat REST = turned({0, 1, 0}, {1, 0, 0}, {-0.16f, 0.95f, -0.22f}, {0.60f, 0.16f, -0.78f});
  static const quat WORK = turned(k.flameWay, {0, 1, 0}, {-0.075f, 0.050f, -0.99f}, {-0.30f, 0.80f, -0.52f});
  const float still = 1 - 0.7f * sprintT, a = time * 1.30f, w = ez(weldW, 0), shiver = w * 0.0006f;
  vec3 p = mix(vec3(0.098f, -0.080f, -0.322f), vec3(0.070f, -0.118f, -0.365f), w) + vec3(std::sin(a * 0.6f + 0.6f) * 0.0010f, std::sin(a * 0.9f + 1.2f) * 0.0016f, 0) * still;
  p = p + vec3(std::sin(time * 61), std::sin(time * 77 + 1), std::sin(time * 89 + 2)) * shiver;
  const quat q = slerp(REST, WORK, w);
  stick = root * trs(p, q);
  put(k.torch, stick, vec3(1.0f), 1);
  h[0] = {k.bottle.pose, p + rotate(q, k.bottle.p), q * k.bottle.q, mix(vec3(0.50f, -0.26f, 0.06f), vec3(0.46f, -0.34f, 0.04f), w)}; poseB[0] = -1;
  h[1].pose = -1;
}
bool Arms::flameAt(vec3 eye, quat cam, float worldFov, vec3& at, vec3& way) const {
  if (!visible || !cur || cur->id != guns.torch || !armory.gear) return false;
  lensed(eye, cam, worldFov, point(stick, armory.gear.flame), point(stick, armory.gear.flame + armory.gear.flameWay * 0.1f), at, way);
  return true;
}
// (what draw() has, turned with the world but from the eye, through our own lens: to where the world's shows it)
void Arms::lensed(vec3 eye, quat cam, float worldFov, vec3 from, vec3 on, vec3& at, vec3& way) const {
  vec3 a = rotate(conj(cam), from), b = rotate(conj(cam), on);
  const float k = std::tan(worldFov / 2) / std::tan(fov / 2);
  a.x *= k; a.y *= k; b.x *= k; b.y *= k;
  at = eye + rotate(cam, a); way = normalize(rotate(cam, b - a));
}
float Arms::flareAt(vec3 eye, quat cam, float worldFov, vec3& at, vec3& way) const {
  if (!visible || !cur || cur->id != guns.insert || stickLit <= 0) return 0;
  lensed(eye, cam, worldFov, point(stick, armory.gear.mouth), point(stick, armory.gear.mouth + vec3(0.1f, 0, 0)), at, way);
  return stickLit;
}

void Arms::draw(vec3 eye, quat cam, const LitAt& light, float hurt, vec3 sleeve) {
  (void)eye;
  if (!visible || scope) { lastBones.clear(); return; }
  std::vector<mat4> bones;
  std::vector<Thing> out;
  int bank = 0;
  auto put = [&](int mesh, const mat4& m, vec3 paintAt, int paint, u8 kind = 0, vec3 tint = vec3(1.0f), float shine = 1) {
    if (mesh < 0) return;
    Thing t;
    t.bank = bank; t.mesh = mesh; t.kind = kind; t.bones = (u32)bones.size();
    t.light = light.light; t.way = light.way; t.sun = light.sun; t.open = light.open; t.paintAt = paintAt; t.paint = paint; t.tint = tint; t.shine = shine; t.hurt = hurt;
    bones.push_back(m);
    out.push_back(t);
  };
  mat4 base = trs({0, 0, 0}, cam) * trs(swayP, swayQ);
  HandAt h[2] = {hands[0], hands[1]};
  vec3 hp = rootP;
  quat hq = rootQ;
  if (job) {
    // the bomb before us on the ground, tipped up to the eye: one hand holds it, the other types
    const Bombpack& b = armory.bomb;
    float all = keyTime(job, jobCode, CODE_LONG), t = jobT, end = job == 1 ? 4.2f : 6.4f, up = st(0, job == 1 ? 0.45f : 0.3f, t), off_ = st(all + 0.25f, end, t);
    hp = vec3(-0.004f, -0.088f, -0.392f) + vec3(0, -(1 - up) * 0.40f, (1 - up) * 0.05f); hq = axisAngle({1, 0, 0}, 1.02f - (1 - up) * 0.5f);
    mat4 r = base * trs(hp, hq);
    // the forefinger: over the next key, down on it, up again
    auto keyOf = [&](int k) { static const int AT[10] = {10, 0, 1, 2, 3, 4, 5, 6, 7, 8}; return k >= CODE_LONG ? 11 : AT[codeAt(jobCode, k)]; };
    vec3 from{0.17f, 0.10f, 0.20f}, tip = from;
    float down = 0;
    int key = -1;
    for (int k = 0; k <= CODE_LONG; k++) {
      float T = keyTime(job, jobCode, k), t0 = k ? keyTime(job, jobCode, k - 1) + 0.11f : T - 0.5f;
      vec3 over = b.keyAt[keyOf(k)] + vec3(0, 0.015f, 0);
      if (t < t0) break;
      vec3 was = k ? b.keyAt[keyOf(k - 1)] + vec3(0, 0.015f, 0) : from;
      float go = st(t0, std::max(t0 + 0.05f, T - 0.075f), t), press = st(T - 0.075f, T, t) * (1 - st(T + 0.045f, T + 0.11f, t));
      tip = mix(was, over, go);
      tip.y += std::sin(PI * go) * (k ? 0.006f : 0.03f) - press * 0.0165f;
      if (press > 0.55f) key = keyOf(k), down = sat((press - 0.55f) / 0.45f);
      if (press > 0) poseMix[0] = press; else poseMix[0] = 0;
    }
    tip = mix(tip, from, off_);
    vec3 at0 = mix(b.point.tip, b.press.tip, poseMix[0]);
    h[0] = {b.point.pose, tip - at0, b.point.q, tip - at0 + vec3(0.24f, -0.05f, 0.24f)}; poseB[0] = b.press.pose;
    vec3 lp = b.left.p + mix(vec3(-0.10f, -0.05f, 0.20f), vec3(0.0f), st(job == 1 ? -0.4f : 0.05f, 0.42f, t)) + vec3(-0.12f, -0.06f, 0.22f) * off_;
    h[1] = {b.left.pose, lp, b.left.q, lp + vec3(-0.26f, -0.04f, 0.20f)}; poseB[1] = -1;
    std::vector<BombPart> l;
    bool live = job == 1 ? t > all : t < all;
    bombParts(l, bombLine(job, t, jobCode, jobClock), t > 0.25f, live && (job == 2 || t > all) && std::fmod(t, job == 1 ? 0.25f : 0.5f) < (job == 1 ? 0.13f : 0.12f), key, down);
    for (auto& p : l) put(p.mesh, r * p.at, {}, 0);
  } else if (shotNow >= 0) {
    // the injector, in both hands' own places
    const Injector& j = armory.shots[shotNow];
    bool use = act.kind == 4;
    const HeldClip& c = use ? j.use : j.hold;
    float u = use ? act.t / act.dur : 0, away = use ? 0 : 1 - ez(shotT, 2);
    hp = {0, -away * 0.3f - sprintT * 0.045f, 0}; hq = axisAngle({1, 0, 0}, -away * 0.5f - sprintT * 0.25f);
    mat4 r = base * trs(hp, hq);
    if (c.frames) {
      for (int k = 0; k < c.parts && k < (int)j.meshes.size(); k++) { auto p = c.part(u, k); if (p.on) put(j.meshes[k].first, r * trs(p.p, p.q, p.s), {}, 0, j.meshes[k].second ? 1 : 0); }
      for (int s = 0; s < 2; s++) h[s] = c.hand(u, s, &poseB[s], &poseMix[s]);
    }
  } else if (cur && cur->id == guns.zap) {
    // a paddle in either hand: before us, or down on whoever it is for
    const Paddles& z = armory.zap;
    const mat4 r = base * trs(rootP, rootQ);
    const float k = ez(zapW, 0), hit = std::exp(-zapT * 9), shiver = k * zapFull * zapFull * 0.0011f + hit * 0.004f;
    const int lit = zapT < 0.25f ? 4 : zapOn ? std::min(4, 1 + (int)(zapFull * 4)) : 1;
    const vec3 lamp = zapT < 0.25f ? vec3(0.75f, 0.9f, 1.3f) : zapOn && lit < 4 ? vec3(1.3f, 0.62f, 0.06f) : vec3(0.12f, 1.2f, 0.32f);
    for (int s = 0; s < 2; s++) {
      const float g = s ? -1.0f : 1.0f;
      vec3 p = mix(vec3(0.170f, 0.012f, 0.0f), vec3(0.108f, -0.030f, -0.085f - 0.02f * zapFull), k);
      quat q = slerp(eulerYXZ(1.02f, 0.42f, -0.16f), eulerYXZ(0.92f, 0.10f, -0.10f), k);
      p.z += hit * 0.05f; p.y += hit * 0.03f;
      p = p + vec3(std::sin(time * 87 + s * 2.1f), std::sin(time * 101 + s), std::sin(time * 73 + s * 1.3f)) * shiver;
      if (s) p.x = -p.x, q = {q.x, -q.y, -q.z, q.w};
      const mat4 m = r * trs(p, q);
      put(z.body, m, {}, 0); put(z.cable, m, {}, 0);
      for (int e = 0; e < lit; e++) put(z.led[e], m, {}, 0, 0, lamp);
      h[s] = {z.pose, p + rotate(q, {z.wrist.x * g, z.wrist.y, z.wrist.z}), q, vec3(0.40f * g, -0.26f, 0.28f)}; poseB[s] = -1;
    }
  } else if (cur && cur->id == guns.c4 && armory.gear) {
    bank = 3;
    charge([&](int mesh, const mat4& m, vec3 tint, float shine) { put(mesh, m, {}, 0, 0, tint, shine); }, base * trs(rootP, rootQ), h);
    bank = 0;
  } else if (cur && cur->id == guns.torch && armory.gear) {
    bank = 3;
    torch([&](int mesh, const mat4& m, vec3 tint, float shine) { put(mesh, m, {}, 0, 0, tint, shine); }, base * trs(rootP, rootQ), h);
    bank = 0;
  } else if (cur && cur->id == guns.insert && armory.gear) {
    bank = 3;
    signal([&](int mesh, const mat4& m, vec3 tint, float shine) { put(mesh, m, {}, 0, 0, tint, shine); }, base * trs(rootP, rootQ), h);
    bank = 0;
  } else if (cur && guns.made(cur->id)) {
    // a box, plates: in the right hand alone
    const bool looks = cur->id == guns.spy;
    const vec3 p = looks ? armory.spyP : armory.laysP;
    const quat q = looks ? armory.spyQ : armory.laysQ;
    const mat4 m = base * trs(rootP, rootQ) * trs(p, q);
    for (int k : cur->whole) put(k, m, {}, 0);
    h[0] = {armory.zap.pose, p + rotate(q, armory.zap.wrist), q, vec3(0.42f, -0.30f, 0.26f)}; poseB[0] = -1;
    h[1].pose = -1;
    if (looks) h[1] = {armory.zap.pose, p + rotate(q, vec3(-0.068f - armory.zap.wrist.x, armory.zap.wrist.y, armory.zap.wrist.z)), q, vec3(-0.42f, -0.30f, 0.26f)}, poseB[1] = -1;   // (both hands: one round either barrel)
  } else if (cur) {
    const Held& w = *cur;
    mat4 r = base * trs(rootP, rootQ);
    bool dot = (in.parts & 3) && w.dot;
    for (size_t k = 0; k < w.parts.size(); k++) {
      if (!partOn[k]) continue;
      const HeldPart& p = w.parts[k];
      bool plain = p.loose || p.name == "rounds" || p.name == "tips";
      put(dot && p.cut >= 0 ? p.cut : p.mesh, r * partAt[k], p.base, plain ? 0 : in.paint);
    }
    for (auto& f : w.fits) {
      int k = f.slot < 4 ? (in.parts >> (f.slot * 2)) & 3 : in.torch ? 1 : 0;
      if (k != f.k) continue;
      mat4 m = f.part < 0 ? r : r * partAt[f.part];
      if (f.part >= 0 && !partOn[f.part]) continue;
      for (auto& q : f.pieces) { if (q.kind == 2 && ads < 0.6f) continue; put(q.mesh, m, {0.013f, 0.017f, 0}, q.kind == 0 && f.slot != 0 ? in.paint : 0, q.kind); }
    }
  }
  // ---- both arms
  size_t handAt[2] = {0, 0};
  for (int s = 0; s < 2; s++) {
    if (h[s].pose < 0) continue;
    vec3 p = hp + rotate(hq, h[s].p), el = hp + rotate(hq, h[s].elbow), sh = SHOULDER[s];
    if (job || (cur && (cur->kind == HK_FISTS || cur->id == guns.c4 || cur->id == guns.insert) && shotNow < 0 && s == 1)) sh = {s ? -0.2f : 0.2f, -0.29f, 0.1f};
    quat q = hq * h[s].q, qu, ql;
    vec3 way = p - sh;
    float far = length(way), most = L1 + L2 - 0.004f;
    if (far > most) sh = p - way * (most / far);  // (the shoulder comes after it: a hand never lets go for want of reach)
    vec3 d = normalize(p - sh), pole = el - sh;
    pole = pole - d * ::dot(pole, d);
    if (length2(pole) < 1e-5f) pole = {s ? -0.75f : 0.75f, -0.65f, 0.15f};
    ik(sh, p, pole, qu, ql);
    quat rel = conj(qu * ql) * q;
    float l = std::hypot(rel.y, rel.w);
    quat tw = l > 1e-6f ? quat(0, rel.y / l, 0, rel.w / l) : quat();
    mat4 up = base * trs(sh, qu), fo = up * trs({0, -L1, 0}, ql * tw);
    put(armory.upper[s], up, {}, 30, 0, sleeve);
    put(armory.fore[s], fo, {}, 30, 0, sleeve);
    // the hand: twenty-five bones, bent as this pose and the next have them
    Thing t;
    t.bank = 0; t.mesh = armory.hand; t.flags = 1; t.bones = (u32)bones.size();
    t.light = light.light; t.way = light.way; t.sun = light.sun; t.open = light.open; t.hurt = hurt;
    mat4 hm = base * trs(p, q, {s ? -1.0f : 1.0f, 1, 1});
    const auto &A = armory.poses[h[s].pose], &B = armory.poses[poseB[s] >= 0 ? poseB[s] : h[s].pose];
    float m = poseB[s] >= 0 && poseB[s] != h[s].pose ? st(0, 1, poseMix[s]) : 0;
    handAt[s] = bones.size();
    for (int k = 0; k < 25; k++) { mat4 x = A[k]; if (m > 0) for (int e = 0; e < 16; e++) x.m[e] += (B[k].m[e] - x.m[e]) * m; bones.push_back(hm * x); }
    out.push_back(t);
  }
  if (bones.empty()) return;
  u32 now = models.bone(bones.data(), (int)bones.size()), was = now;
  if (lastBones.size() == bones.size()) was = models.bone(lastBones.data(), (int)lastBones.size());
  for (auto& t : out) { t.was = was + t.bones; t.bones += now; models.addOwn(t); }
  lastBones.swap(bones);
  models.ownFov = fov;
  models.ownMid = rotate(cam, {0.08f, -0.16f, -0.36f});
  models.ownReach = 0.62f;
  (void)handAt;
}
vec3 Arms::muzzle(vec3 eye, quat cam) const {
  vec3 m = cur ? cur->muzzle : vec3(0.12f, -0.12f, -0.5f);
  if (cur) { m.z -= MUZZLE_LONG[(in.parts >> 2) & 3]; m = rootP + rotate(rootQ, m); }
  m = swayP + rotate(swayQ, m);
  // (seen through its own lens: moved to where that shows it in the world's)
  float k = std::tan(fov / 2) / std::max(0.05f, std::tan(1.2f / 2));
  (void)k;
  return eye + rotate(cam, m);
}
vec3 Arms::ejectAt(vec3 eye, quat cam, vec3& way) const {
  vec3 e = cur ? rootP + rotate(rootQ, cur->eject) : vec3();
  way = rotate(cam, rotate(swayQ, rotate(rootQ, {1, 0.35f, 0.15f})));
  return eye + rotate(cam, swayP + rotate(swayQ, e));
}

#include "fx.h"
#include "models.h"
#include "../base/log.h"
#include <cstdlib>

Fx fx;
static const D3D11_INPUT_ELEMENT_DESC FX_IN[] = {{"AT", 0, DXGI_FORMAT_R32G32B32A32_FLOAT, 0, 0, D3D11_INPUT_PER_INSTANCE_DATA, 1}, {"WAY", 0, DXGI_FORMAT_R32G32B32A32_FLOAT, 0, 16, D3D11_INPUT_PER_INSTANCE_DATA, 1}, {"COL", 0, DXGI_FORMAT_R32G32B32A32_FLOAT, 0, 32, D3D11_INPUT_PER_INSTANCE_DATA, 1},
    {"LIT", 0, DXGI_FORMAT_R32G32B32A32_FLOAT, 0, 48, D3D11_INPUT_PER_INSTANCE_DATA, 1}, {"KIND", 0, DXGI_FORMAT_R32G32B32A32_FLOAT, 0, 64, D3D11_INPUT_PER_INSTANCE_DATA, 1}};
static float lin(u32 c, int s) { float v = ((c >> s) & 255) / 255.0f; return v * v; }
static constexpr float ROLL0 = 0.36f, ROLL1 = 0.74f;   // (how much of its picture a puff fills at first, and at last)
static vec3 hexLin(u32 c) { return {lin(c, 16), lin(c, 8), lin(c, 0)}; }

bool Fx::open(const Pack& assets) {
  Reader r = assets.get("fx.tex").reader();
  if (r.get<u32>() != 0x5846474f) { logf("fx: no pictures"); return false; }
  int w = (int)r.get<u32>(), h = (int)r.get<u32>(), mips = (int)r.get<u32>();
  std::vector<D3D11_SUBRESOURCE_DATA> d;
  for (int m = 0; m < mips; m++) { const u8* p = r.take((size_t)(w >> m) * (h >> m) * 4); d.push_back({p, (UINT)(w >> m) * 4, 0}); }
  if (r.bad) return false;
  sheet = gpu.texture(w, h, DXGI_FORMAT_R8G8B8A8_UNORM, TU_SHOW, 1, mips, d.data());
  // the sheets that move
  auto moving = [&](const char* name, Tex* to) {
    Reader m = assets.get(name).reader();
    if (m.get<u32>() != 0x4d53474f) { logf("fx: no %s", name); return false; }
    int one = (int)m.get<u32>(), across = (int)m.get<u32>(), down = (int)m.get<u32>(), n = (int)m.get<u32>();
    for (int s = 0; s < 2; s++) {
      std::vector<D3D11_SUBRESOURCE_DATA> q;
      for (int i = 0; i < n; i++) { int mw = one * across >> i, mh = one * down >> i; const u8* p = m.take((size_t)(mw / 4) * (mh / 4) * 16); q.push_back({p, (UINT)(mw / 4) * 16, 0}); }
      if (m.bad) return false;
      to[s] = gpu.texture(one * across, one * down, DXGI_FORMAT_BC7_UNORM, TU_SHOW, 1, n, q.data());
    }
    return true;
  };
  played = moving("burst.tex", burst) && moving("puff.tex", roll);
  in = gpu.layout("fx_vs", FX_IN, countOf(FX_IN));
  return in != nullptr;
}
void Fx::clear() { shatters.clear(); renderer.holes.clear(); renderer.holesOld = true; trails.clear(); puffs.clear(); sparks.clear(); marks.clear(); streaks.clear(); bits.clear(); lamps.clear(); shake = 0; }
Puff& Fx::puff(vec3 p, vec3 v, float size, float grow, float life, float a, vec3 col, int pic) {
  LitAt l = models.litAt(p);
  // (too many: the oldest that nobody will miss)
  if (puffs.size() > 900) { int n = 100; puffs.erase(std::remove_if(puffs.begin(), puffs.end(), [&](const Puff& q) { return n > 0 && !q.keep && n--; }), puffs.end()); if (n > 90) puffs.erase(puffs.begin(), puffs.begin() + 60); }
  puffs.push_back({p, v, size, grow, 0, life, rng.f() * TAU, rng.f(-0.5f, 0.5f), 2.2f, 0.15f, a, 0, size * 0.7f, col, l.light, l.sun, (u8)pic});
  Puff& q = puffs.back();
  if (pic < 8 && played) q.play = 3, q.spin *= 0.3f;
  return q;
}
void Fx::mark(vec3 p, vec3 n, float size, u8 pic, float a, vec3 col, float life) {
  LitAt l = models.litAt(p + n * 0.15f);
  if (marks.size() > 420) marks.erase(marks.begin(), marks.begin() + 40);
  vec3 light = l.light * std::max(0.2f, 1 + dot(l.way, n));
  marks.push_back({p, n, size, pic == 18 ? rng.f(-0.2f, 0.2f) : rng.f() * TAU, 0, life, a, light, col, l.sun, pic});
}
void Fx::dust(vec3 at, vec3 v, float size, float a, vec3 col, float life) { puff(at, v, size, size * 1.6f, life, a, col, rng.i(4, 7)); }

void Fx::fire(vec3 at, float flames, float smoke, float dt, float& wait) {
  wait -= dt;
  if (flames > 0) shines(at + vec3(rng.f(-0.1f, 0.1f), 0.7f, rng.f(-0.1f, 0.1f)), vec3(1.0f, 0.42f, 0.11f) * (3.0f * flames * rng.f(0.8f, 1.15f)), 9);
  if (wait > 0) return;
  bool rich = renderer.q.rich;
  wait = rich ? 0.036f : 0.06f;
  if (flames > 0) for (int i = 0; i < (rich ? 2 : 1); i++) {
    vec3 o = rng.inBall();
    float z = rng.f(0.22f, 0.46f) * (0.55f + 0.45f * flames);
    Puff& f = puff(at + vec3(o.x * 0.55f, o.y * 0.12f + 0.05f, o.z * 0.55f) * (0.6f + 0.4f * flames), vec3(o.x * 0.25f, rng.f(1.3f, 2.4f) * (0.6f + 0.4f * flames), o.z * 0.25f), z, -z * 1.1f, rng.f(0.32f, 0.62f), 0.85f, {0.32f, 0.11f, 0.02f}, rng.i(4, 7));
    f.play = 0; f.hot = 2.6f; f.soft = 0.25f; f.drag = 0.6f; f.rise = 1.2f;
    if (rng.chance(0.12f)) sparks.push_back({at + o * 0.3f, vec3(rng.f(-0.7f, 0.7f), rng.f(1.5f, 3.6f), rng.f(-0.7f, 0.7f)), 0, rng.f(0.5f, 1.4f), 0.006f, {1, 0.5f, 0.16f}, 5, false});
  }
  if (rng.chance(rich ? 0.34f : 0.26f)) {
    vec3 o = rng.inBall();
    Puff& p = puff(at + vec3(o.x * 0.35f, 0.55f + 0.5f * flames, o.z * 0.35f), vec3(o.x * 0.2f, rng.f(1.1f, 1.8f), o.z * 0.2f), 0.42f, 0.75f, rng.f(2.6f, 4.4f), 0.62f * (0.35f + 0.65f * smoke), flames > 0 ? vec3(0.018f) : vec3(0.11f), 0);
    p.drag = 0.5f; p.rise = 0.35f; p.soft = 0.6f;
  }
}

void Fx::shot(vec3 m, vec3 way, float power, bool hushed, bool own, vec3 vel) {
  float k = clampv(power, 0.7f, 3.0f);
  if (!hushed) {
    lamps.push_back({m + way * 0.25f, vec3(1.0f, 0.62f, 0.30f) * (14 * k), 7 + k * 1.5f, 0, 0.055f});
    if (!own) { Puff& p = puff(m + way * 0.12f, vel, 0.16f + 0.05f * k, 1.2f, 0.045f, 1, {0, 0, 0}, rng.i(10, 11)); p.hot = 9; p.soft = 0.02f; p.drag = 0; }
    else { Puff& p = puff(m + way * 0.03f, vel, 0.055f + 0.025f * k, 0.8f, 0.042f, 1, {0, 0, 0}, rng.i(10, 11)); p.hot = 8; p.soft = 0.01f; p.drag = 0; }
    for (int i = 0; i < (own ? 3 : 2); i++) { vec3 d = normalize(way + rng.inBall() * 0.35f); sparks.push_back({m, d * rng.f(6, 18) + vel, 0, rng.f(0.03f, 0.10f), 0.004f, {1, 0.65f, 0.28f}, 5, true}); }
  }
  Puff& s = puff(m + way * 0.1f, way * rng.f(1.2f, 2.6f) + vel * 0.6f + vec3(0, 0.3f, 0), 0.05f, 0.34f, rng.f(0.35f, 0.7f), hushed ? 0.10f : 0.16f, vec3(0.62f), rng.i(4, 7));
  s.drag = 4; s.rise = 0.35f; s.soft = 0.1f;
}
void Fx::tracer(vec3 a, vec3 b, float bright, bool heavy) {
  float l = dist(a, b);
  if (l < 4) return;
  if (heavy) { streaks.push_back({a, (b - a) / l, l, 0, 360, 0.030f, vec3(1.0f, 0.16f, 0.06f) * (2.6f * bright)}); return; }
  streaks.push_back({a, (b - a) / l, l, 0, 420, 0.012f, vec3(1.0f, 0.78f, 0.45f) * bright});
}
void Fx::burner(vec3 at, vec3 way, float l, bool own) {
  const float f = rng.f(0.90f, 1.08f), soft = own ? -1.0f : 0.05f;
  beam(at, at + way * (l * 1.15f * f), {0.05f, 0.20f, 1.0f}, 0.0130f, 6);
  beam(at, at + way * (l * 0.70f * f), {0.10f, 0.42f, 1.0f}, 0.0090f, 8);
  beam(at, at + way * (l * 0.32f), {0.80f, 0.93f, 1.0f}, 0.0046f, 10);
  glow(at + way * 0.012f, {0.22f, 0.55f, 1.0f}, 0.042f, 0.34f * f, soft); glow(at + way * (l * 0.30f), {0.16f, 0.42f, 1.0f}, 0.12f, 0.22f * f, soft);
  shines(at + way * 0.16f + vec3(0, 0.03f, 0), vec3(0.30f, 0.55f, 1.15f) * (0.35f * f), 2.4f);
}
void Fx::weld(vec3 at, vec3 n, vec3 way, bool hot, float dt) {
  // (it does not burn evenly: it jumps from one frame to the next, as an arc does)
  const float f = rng.f() < 0.12f ? 0.35f : rng.f(0.72f, 1.18f), far_ = dist(at, eye), near = far_ < 14 ? 1.0f : 0.4f;
  if (!hot) {
    glow(at + n * 0.02f, {1.0f, 0.50f, 0.16f}, 0.16f, 0.30f * f, 0.05f);
    shines(at + n * 0.10f, vec3(1.0f, 0.58f, 0.24f) * (0.55f * f), 2.4f);
  } else {
    glow(at + n * 0.03f, {0.62f, 0.95f, 1.0f}, 0.34f * std::sqrt(f), 2.6f * f, 0.06f); glow(at + n * 0.05f, {0.40f, 0.86f, 0.92f}, 0.95f * std::sqrt(f), 0.75f * f, 0.35f);
    shines(at + n * 0.22f, vec3(0.72f, 0.95f, 1.12f) * (4.2f * f), 8);
  }
  const float rate = (hot ? 270.0f : 14.0f) * near * dt;
  for (int i = (int)rate + (rng.f() < rate - std::floor(rate)); i--;) {
    vec3 d = normalize(n * 0.75f + reflectOff(way, n) * 0.45f + rng.inBall() * 1.05f);
    if (dot(d, n) < 0.05f) d = normalize(d + n * (0.1f - dot(d, n)));
    const bool long_ = rng.f() < 0.55f;
    sparks.push_back({at + n * 0.015f, d * (long_ ? rng.f(4.5f, 11.0f) : rng.f(0.8f, 3.0f)), 0, long_ ? rng.f(0.14f, 0.55f) : rng.f(0.30f, 0.90f), rng.f(0.0030f, 0.0056f), mix(vec3(1.0f, 0.36f, 0.09f), vec3(1.0f, 0.74f, 0.40f), rng.f()), 11, true});
  }
  if (rng.f() < dt * (hot ? 5 : 9)) { Puff& p = puff(at + n * 0.08f, n * 0.25f + vec3(0, 0.55f, 0), 0.07f, 0.40f, rng.f(0.9f, 1.6f), 0.16f, vec3(hot ? 0.55f : 0.30f), rng.i(4, 7)); p.rise = 0.6f; p.soft = 0.15f; }
}
void Fx::flare(vec3 at, vec3 way, vec3 col, float power, float dt, bool held, bool own, vec3 vel) {
  const float far_ = dist(at, eye), f = power * rng.f(0.84f, 1.10f), near = far_ < 14 ? 1.0f : far_ < 40 ? 0.45f : 0.12f;
  const vec3 pale = mix(col, vec3(1.0f), 0.55f);
  auto many = [&](float rate) { const float n = rate * dt * power * near; return (int)n + (rng.f() < n - std::floor(n) ? 1 : 0); };
  // (its light from a little before it, or it would only light the hand, or the ground right under it)
  shines(held ? at + way * 0.40f + vec3(0, 0.05f, 0) : at + way * 0.10f + vec3(0, 0.50f, 0), col * ((held ? 4.6f : 6.4f) * f), held ? 9.0f : 11.0f);
  if (held) {
    const float soft = own ? -1.0f : 0.06f;
    glow(at + way * 0.026f, col, 0.095f * std::sqrt(f), 0.8f * f, soft); glow(at + way * 0.055f, col, 0.115f * std::sqrt(f), 0.45f * f, soft); glow(at + way * 0.075f, col, 0.27f * f, 0.20f * f, soft);
    for (int i = many(520); i--;) {
      const vec3 d = normalize(way + rng.inBall() * (rng.f() < 0.22f ? 0.55f : 0.17f));
      sparks.push_back({at + way * 0.006f + rng.inBall() * 0.004f, d * rng.f(2.2f, 7.5f) + vel, 0, rng.f(0.04f, 0.20f), rng.f(0.0016f, 0.0034f), rng.f() < 0.45f ? pale : col, 9, true});
    }
    for (int i = many(own ? 5 : 9); i--;) { Puff& p = puff(at + way * 0.22f + vec3(0, 0.05f, 0), way * 0.9f + vec3(0, 0.55f, 0) + vel, 0.07f, 0.38f, rng.f(0.8f, 1.3f), 0.10f, mix(vec3(0.7f), col, 0.6f), rng.i(4, 7)); p.rise = 0.5f; p.soft = 0.3f; }
    return;
  }
  const vec3 mid = at + way * 0.015f + vec3(0, 0.012f, 0);
  glow(mid + vec3(0, 0.03f, 0), col, 0.40f * std::sqrt(f), 1.8f * f, 0.10f); glow(mid + vec3(0, 0.14f, 0), col, 1.15f * std::sqrt(f), 0.50f * f, 0.40f);
  for (int i = many(46); i--;) {
    vec3 d = normalize(way * 0.8f + vec3(0, 0.75f, 0) + rng.inBall() * 1.05f);
    d.y = std::fabs(d.y);
    sparks.push_back({mid, d * rng.f(0.5f, 3.4f), 0, rng.f(0.18f, 0.75f), 0.0032f, rng.f() < 0.6f ? pale : col, 8, true});
  }
  for (int i = many(150); i--;) { const vec3 d = normalize(way + vec3(0, 0.25f, 0) + rng.inBall() * 0.45f); sparks.push_back({at, d * rng.f(1.0f, 4.0f), 0, rng.f(0.03f, 0.10f), 0.0030f, pale, 9, false}); }
  if (far_ < 90) for (int i = many(far_ < 40 ? 11 : 26); i--;) {
    Puff& p = puff(mid + vec3(rng.f(-0.05f, 0.05f), 0.07f, rng.f(-0.05f, 0.05f)), vec3(rng.f(-0.12f, 0.12f), rng.f(0.35f, 0.75f), rng.f(-0.12f, 0.12f)), 0.10f, rng.f(0.38f, 0.62f), rng.f(1.7f, 3.0f), 0.30f, mix(vec3(0.72f), col, 0.55f), rng.i(4, 7));
    p.rise = 0.55f; p.drag = 1.6f; p.soft = 0.25f;
  }
}
void Fx::impact(vec3 at, vec3 n, vec3 way, Stuff s, float power, float hole, bool falling) {
  const StuffDef& d = stuffDef(s);
  vec3 dc = hexLin(d.dust);
  float far_ = dist(at, eye), k = clampv(power, 0.4f, 3.0f);
  bool metal = s == Stuff::METAL || s == Stuff::TIN, wood = s == Stuff::WOOD, soft = s == Stuff::EARTH || s == Stuff::SAND || s == Stuff::SNOW || s == Stuff::CLOTH || s == Stuff::LEAF, water = s == Stuff::ICE;
  if (!falling && hole > 0 && !soft) mark(at, n, (metal ? 0.027f : wood ? 0.036f : s == Stuff::GLASS ? 0.10f : 0.054f) * hole * rng.f(0.85f, 1.2f), metal ? 17 : wood ? 18 : s == Stuff::GLASS ? 19 : 16, 1, metal || s == Stuff::GLASS ? vec3(1.0f) : mix(vec3(1.0f), dc * 1.6f, 0.55f));
  if (far_ > 90) return;
  int many = far_ < 30 ? 3 : 1;
  if (metal) {
    for (int i = 0; i < 4 * many; i++) { vec3 r = normalize(reflectOff(way, n) + rng.inBall() * 0.9f); sparks.push_back({at + n * 0.01f, r * rng.f(2, 11) * std::sqrt(k), 0, rng.f(0.08f, 0.38f), 0.0035f, {1, 0.72f, 0.38f}, 7, true}); }
    lamps.push_back({at + n * 0.1f, {5, 3, 1.4f}, 2.2f, 0, 0.05f});
    puff(at + n * 0.03f, n * 0.8f, 0.05f, 0.3f, 0.4f, 0.12f, vec3(0.35f), rng.i(4, 7));
  } else {
    for (int i = 0; i < many; i++) { Puff& p = puff(at + n * 0.05f, n * rng.f(0.6f, 2.6f) * std::sqrt(k) + rng.inBall() * 0.5f, 0.06f * std::sqrt(k), 0.55f * std::sqrt(k), rng.f(0.5f, 1.3f), wood ? 0.22f : 0.42f, dc, rng.i(4, 7)); p.drag = 3.4f; p.rise = soft ? -0.2f : 0.1f; p.soft = 0.12f; }
    if (soft && !water) { Puff& p = puff(at + n * 0.1f, n * 2.4f * std::sqrt(k), 0.05f, 0.5f, 0.45f, 0.75f, dc * 0.8f, rng.i(4, 7)); p.rise = -2.5f; }
  }
  if (far_ < 26) for (int i = 0, m = soft ? 2 : 2 + (int)(2 * k); i < m && bits.size() < 260; i++) {
    float z = rng.f(0.004f, 0.012f) * (wood ? 1.4f : 1);
    bits.push_back({at + n * 0.02f, (normalize(reflectOff(way, n) * 0.5f + n + rng.inBall() * 0.8f)) * rng.f(1, 5), rng.onBall() * rng.f(4, 20), {}, wood ? vec3(z * 0.5f, z * 0.5f, z * 2.4f) : vec3(z, z * 0.7f, z * 1.2f), 0, rng.f(1.2f, 3.0f), (u16)brokenMat(s), vec3(1.0f), false, false});
  }
}
// a round has gone right through something: from now on one sees through there as well
void Fx::hole(vec3 a, vec3 b, vec3 n, float r, Stuff s) {
  if (dist(a, eye) > 70) return;
  for (auto& h : renderer.holes) if (length2(h.a - a) < 4e-5f) return;   // (seen once already)
  if (renderer.holes.size() >= 240) renderer.holes.erase(renderer.holes.begin(), renderer.holes.begin() + 40);
  const bool metal = s == Stuff::METAL || s == Stuff::TIN, wood = s == Stuff::WOOD;
  const float in = (metal ? 0.0105f : wood ? 0.0125f : 0.0175f) * clampv(r, 0.7f, 2.2f) * rng.f(0.9f, 1.15f), out = in * (metal ? 1.25f : wood ? 1.7f : 2.0f) * rng.f(0.9f, 1.2f);
  LitAt l = models.litAt(b);
  renderer.holes.push_back({a, in, b, out, n, rng.f(0, 9), hexLin(stuffDef(s).dust) * (metal ? 0.35f : 0.7f), l.sun, l.light, 0});
  renderer.holesOld = true;
}
void Fx::spray(vec3 p, vec3 v, float much, const LitAt& l) {
  // (white water whatever lights it: a cloud of the finest drops, and the larger ones seen each)
  const float w = luma(l.light);
  const vec3 lit = l.light * 0.30f + vec3(w * 0.70f);
  if (puffs.size() < 460) { Puff& q = puff(p, v * 0.5f, 0.04f + 0.07f * much, 0.25f + 0.34f * much, 0.22f + 0.24f * much, 0.07f + 0.08f * std::min(1.0f, much), vec3(0.62f, 0.66f, 0.68f), rng.i(4, 7)); q.light = lit; q.drag = 2.2f; q.rise = -4.4f; q.soft = 0.2f; }
  for (int i = 0, n = 2 + (int)(much * 7); i < n && sparks.size() < 760; i++) sparks.push_back({p + rng.inBall() * (0.05f + 0.12f * much), v * rng.f(0.5f, 1.6f) + rng.inBall() * (0.6f + much * 1.2f), 0, rng.f(0.22f, 0.6f), 0.0032f, lit * 0.62f, 1.25f, true});
}
void Fx::flesh(vec3 at, vec3 way, float power, bool head, const PhysWorld* w) {
  float k = clampv(power, 0.7f, 3.2f);
  vec3 red{0.16f, 0.008f, 0.006f};
  for (int i = 0; i < (head ? 5 : 3); i++) { Puff& p = puff(at + rng.inBall() * 0.04f, way * rng.f(0.6f, 3.4f) * std::sqrt(k) + rng.inBall() * 0.9f, 0.05f, 0.5f * std::sqrt(k), rng.f(0.25f, 0.55f), head ? 0.75f : 0.6f, red, 12); p.drag = 4; p.rise = -0.8f; p.soft = 0.05f; }
  { Puff& p = puff(at, -way * 0.8f, 0.03f, 0.35f, 0.22f, 0.55f, red, 12); p.soft = 0.03f; }
  for (int i = 0; i < 5; i++) sparks.push_back({at, normalize(way + rng.inBall() * 0.7f) * rng.f(2, 7), 0, rng.f(0.2f, 0.5f), 0.006f, red * 0.6f, -1, true});
  // on whatever is behind them
  RayHit h;
  if (w && w->ray(at, normalize(way + vec3(0, -0.12f, 0) + rng.inBall() * 0.15f), 3.2f, h) && h.body < 0) mark(at + way * h.t, h.n, rng.f(0.14f, 0.30f) * std::sqrt(k), 13, 0.95f, vec3(1.0f), 45);
  if (w && w->ray(at, {way.x * 0.35f, -1, way.z * 0.35f}, 2.4f, h) && h.body < 0) mark(at + normalize(vec3(way.x * 0.35f, -1, way.z * 0.35f)) * h.t, h.n, rng.f(0.12f, 0.24f), 13, 0.9f, vec3(1.0f), 45);
}
// a charge going off: the flash, the ball of fire that rolls up into black smoke (worked out beforehand: tools/smoke.cpp), the ground thrown out
// round it, what flies burning, what hangs in the air for a while after
void Fx::blast(vec3 at, float reach, const PhysWorld* w) {
  float k = clampv(reach / 6.5f, 0.6f, 2.0f);
  bool rich = renderer.q.rich;
  RayHit h;
  vec3 ground = at, dc{0.35f, 0.3f, 0.24f};
  Stuff under = Stuff::CONCRETE;
  bool low = w && w->ray(at, {0, -1, 0}, 2.8f, h);
  if (low) { ground = at - vec3(0, h.t, 0); under = h.stuff; dc = hexLin(stuffDef(h.stuff).dust); mark(ground, h.n, 1.25f * k * (h.t > 1 ? 0.8f : 1), 14, 0.95f, vec3(1.0f), 90); }
  lamps.push_back({at + vec3(0, 0.6f, 0), vec3(1.0f, 0.74f, 0.42f) * (420 * k), 24 * k, 0, 0.09f});
  lamps.push_back({at + vec3(0, 1.1f * k, 0), vec3(1.0f, 0.42f, 0.12f) * (110 * k), 15 * k, 0, 0.8f});
  auto body = [&](vec3 off, float size, float later) {
    Puff& p = puff(at + vec3(0, 0.5f, 0), {}, size, 0, 3.2f, 1, dc, 0);
    p.p = (low && h.t < 1.5f ? ground : at - vec3(0, 0.9f * k, 0)) + off + vec3(0, size * 0.93f, 0);
    p.play = 1; p.keep = true; p.t = -later; p.turn = rng.f(-0.12f, 0.12f); p.spin = 0; p.drag = 0; p.rise = 0; p.hot = 1; p.soft = 0.7f * k; p.grow = rng.chance(0.5f) ? -1.0f : 1.0f;  // (grow: which way round it is shown)
    p.v = {0.12f, 0.10f, 0.05f};
  };
  body({}, 4.1f * k, 0);
  vec3 side = normalize(vec3(rng.f(-1, 1), 0, rng.f(-1, 1)));
  body(side * (0.7f * k), 3.0f * k, 0.02f);
  if (rich) body(side * (-0.8f * k), 2.6f * k, 0.05f);
  // smoke that stays when the fire is out
  for (int i = 0, m = rich ? 7 : 4; i < m; i++) {
    vec3 d = rng.inBall();
    Puff& p = puff(at + vec3(d.x * 0.9f, 0.7f + (i + d.y) * 0.35f, d.z * 0.9f) * k, vec3(d.x * 0.5f, 0.55f, d.z * 0.5f), 0.8f * k, 1.0f * k, rng.f(4.5f, 8.0f), 0.66f, mix(vec3(0.05f), dc * 0.5f, rng.f(0.05f, 0.45f)), 0);
    p.t = -rng.f(0.30f, 0.7f); p.keep = true; p.drag = 0.5f; p.rise = 0.10f; p.soft = 1.1f * k;
  }
  // dust thrown out along the ground
  if (low) for (int i = 0, m = rich ? 13 : 8; i < m; i++) { float a = i * TAU / m + rng.f(-0.2f, 0.2f); vec3 d{std::cos(a), 0.10f, std::sin(a)}; Puff& p = puff(ground + d * (0.6f * k) + vec3(0, 0.25f, 0), d * rng.f(5, 9.5f) * k, 0.40f * k, 1.5f * k, rng.f(1.6f, 3.2f), 0.45f, dc, 4); p.keep = true; p.drag = 3.4f; p.rise = 0.22f; p.soft = 0.6f; }
  // what flies out of it, some of it burning
  for (int i = 0, m = rich ? 7 : 3; i < m; i++) { vec3 d = normalize(rng.onBall() + vec3(0, 1.0f, 0)); trails.push_back({at + d * 0.3f, d * rng.f(7, 15) * std::sqrt(k), 0, rng.f(0.5f, 1.15f), 0, rng.f(0.7f, 1.3f) * k, mix(vec3(0.06f), dc, rng.f(0, 0.7f))}); }
  for (int i = 0; i < (rich ? 60 : 34); i++) { vec3 d = normalize(rng.onBall() + vec3(0, 0.55f, 0)); sparks.push_back({at, d * rng.f(5, 26) * k, 0, rng.f(0.2f, 1.3f), rng.f(0.006f, 0.012f), {1, rng.f(0.45f, 0.65f), 0.22f}, 9, true}); }
  for (int i = 0; i < 30 && bits.size() < 280; i++) { float z = rng.f(0.012f, 0.05f); bits.push_back({ground + vec3(0, 0.1f, 0), normalize(rng.onBall() + vec3(0, 1.1f, 0)) * rng.f(3, 14) * std::sqrt(k), rng.onBall() * rng.f(4, 16), {}, {z, z * 0.7f, z * 1.2f}, 0, rng.f(2, 5), (u16)brokenMat(under), dc * 1.4f, false, false}); }
  shake = std::max(shake, sat(1.3f - dist(at, eye) / (24 * k)) * 1.15f);
}
void Fx::casing(vec3 at, vec3 way, vec3 vel, bool shell) {
  if (bits.size() > 260) return;
  vec3 h = shell ? vec3(0.0095f, 0.0095f, 0.031f) : vec3(0.0042f, 0.0042f, 0.0135f);
  bits.push_back({at, normalize(way + rng.inBall() * 0.18f) * rng.f(2.0f, 3.2f) + vel, rng.onBall() * rng.f(14, 34), quat(), h, 0, 6, 0, shell ? vec3(0.75f, 0.10f, 0.06f) : vec3(1.0f, 0.72f, 0.32f), true, false});
}
void Fx::pane(const PhysEvent& e) {
  float far_ = dist(e.at, eye);
  if (far_ > 75) return;
  LitAt l = models.litAt(e.at);
  float w = length(e.u) * 2, h = length(e.v) * 2;
  Shatter s{e.at, e.u, e.v, e.dir * rng.f(2.6f, 4.6f), e.hit, l.light, 0, e.floor, l.sun, rng.f(6.5f, 9.5f), rng.f(0, 90), clampv((int)(w * h * (far_ < 25 ? 72 : 34)) + 40, 30, 320)};
  if (shatters.size() >= 48) { size_t old = 0; for (size_t i = 1; i < shatters.size(); i++) if (shatters[i].t > shatters[old].t) old = i; shatters.erase(shatters.begin() + (long)old); }
  shatters.push_back(s);
  // (the dust of it)
  if (far_ < 40) for (int i = 0; i < 2 + (w * h > 3); i++) { Puff& p = puff(mix(e.hit, e.at, rng.f()) + e.u * rng.f(-0.6f, 0.6f) + e.v * rng.f(-0.6f, 0.6f), e.dir * rng.f(0.5f, 1.8f) + vec3(0, -0.4f, 0), 0.22f, 0.8f, rng.f(0.35f, 0.8f), 0.16f, vec3(0.8f, 0.86f, 0.86f), rng.i(4, 7)); p.drag = 2.4f; p.rise = -1.2f; p.soft = 0.3f; }
}
void Fx::lamp(vec3 at, vec3 way, float size, bool out) {
  float far_ = dist(at, eye);
  if (far_ > 80) return;
  for (int i = 0, m = out ? 16 : 5; i < m; i++) sparks.push_back({at, normalize(vec3(0, -0.35f, 0) - way * 0.5f + rng.inBall()) * rng.f(1.2f, 6.5f), 0, rng.f(0.15f, 0.75f), 0.0042f, {1, 0.80f, 0.50f}, 8, true});
  if (!out) return;
  lamps.push_back({at + vec3(0, -0.1f, 0), vec3(0.9f, 0.92f, 1.0f) * 26.0f, 8, 0, 0.10f});
  for (int i = 0, m = clampv((int)(size * 22) + 8, 8, 34); i < m && bits.size() < 280; i++) { float z = rng.f(0.004f, 0.016f); bits.push_back({at + rng.inBall() * (size * 0.4f), way * rng.f(0.1f, 1.2f) + rng.inBall() * 1.4f + vec3(0, -0.5f, 0), rng.onBall() * rng.f(4, 16), quat(), {z, z * rng.f(0.5f, 1.0f), 0.0014f}, 0, rng.f(1.8f, 4.0f), (u16)matOf("glass"), vec3(1.0f), false, false}); }
  Puff& p = puff(at, vec3(0, 0.3f, 0), 0.08f, 0.35f, rng.f(0.8f, 1.6f), 0.24f, vec3(0.42f), rng.i(4, 7)); p.drag = 2; p.rise = 0.3f; p.soft = 0.15f;
}
void Fx::phys(const PhysEvent& e) {
  vec3 dc = hexLin(stuffDef(e.stuff).dust);
  float far_ = dist(e.at, eye);
  if (e.kind == PhysEvent::BURST) {
    LitAt l = models.litAt(e.at + e.dir * 1.5f);
    shake = std::max(shake, sat(1.0f - far_ * 0.03f) * 0.9f);
    for (int i = 0; i < 26; i++) spray(e.at + vec3(rng.f(-1.9f, 1.9f), rng.f(-1.9f, 1.3f), e.dir.z * rng.f(0.1f, 0.9f)), e.dir * rng.f(2.5f, 6.5f) + vec3(rng.f(-1, 1), rng.f(-0.5f, 2.2f), 0), rng.f(0.8f, 1.8f), l);
  } else if (e.kind == PhysEvent::CHIPS) {
    int n = (int)std::min(e.n, far_ < 30 ? 26.0f : 8.0f);
    for (int i = 0; i < n && bits.size() < 300; i++) { float z = rng.f(0.012f, 0.05f) * (e.stuff == Stuff::WOOD ? 1.3f : 1); bits.push_back({e.at + rng.inBall() * (e.size * 0.6f), e.dir * rng.f(1, 5) + rng.inBall() * 2.6f + vec3(0, 1, 0), rng.onBall() * rng.f(3, 14), quat(), e.stuff == Stuff::WOOD ? vec3(z * 0.35f, z * 0.35f, z * 2) : vec3(z, z * 0.75f, z * 1.15f), 0, rng.f(1.5f, 4), (u16)brokenMat(e.stuff), vec3(1.0f), false, false}); }
  } else if (e.kind == PhysEvent::DUST || e.kind == PhysEvent::THUD) {
    // (a house on its way down would fill the sky with it: so much a frame and no more, and none of it in place of a blast)
    int n = std::min(far_ < 40 ? (int)clampv(e.size * 3, 1.0f, 7.0f) : 2, puffs.size() > 420 ? 0 : dustLeft);
    dustLeft -= n;
    for (int i = 0; i < n; i++) { Puff& p = puff(e.at + rng.inBall() * (e.size * 0.6f), rng.inBall() * (0.7f + e.size * 0.6f) + e.dir * 0.6f, 0.25f + e.size * 0.35f, 0.5f + e.size * 0.55f, rng.f(1.3f, 3.6f), e.kind == PhysEvent::THUD ? 0.36f : 0.45f, dc, rng.i(0, 7)); p.drag = 1.8f; p.rise = 0.12f; p.soft = 0.5f + e.size * 0.3f; }
    if (e.kind == PhysEvent::THUD) shake = std::max(shake, sat(0.02f * std::sqrt(e.n) - far_ * 0.012f) * 0.6f);
  } else if (e.kind == PhysEvent::GIVES) shake = std::max(shake, sat(0.5f - far_ * 0.012f) * 0.5f);
  else if (e.kind == PhysEvent::PANE) pane(e);
  else if (e.kind == PhysEvent::LAMP) lamp(e.at, e.dir, e.size, e.n < 0.5f);
  else if (e.kind == PhysEvent::SPARKS) for (int i = 0; i < 12; i++) sparks.push_back({e.at, normalize(e.dir + rng.inBall()) * rng.f(2, 9), 0, rng.f(0.1f, 0.5f), 0.004f, {1, 0.7f, 0.35f}, 7, true});
}
void Fx::step(vec3 at, Stuff s, float hard) {
  if (dist(at, eye) > 24 || !(s == Stuff::SAND || s == Stuff::EARTH || s == Stuff::SNOW)) return;
  Puff& p = puff(at + vec3(0, 0.05f, 0), vec3(rng.f(-0.3f, 0.3f), 0.3f, rng.f(-0.3f, 0.3f)), 0.08f, 0.3f, 0.7f, 0.13f * hard, hexLin(stuffDef(s).dust), rng.i(4, 7));
  p.soft = 0.15f;
}
void Fx::check(const PhysWorld& w, const Box3& b) {
  Box3 g = b;
  g.grow(0.1f);
  auto& H = renderer.holes;
  size_t had = H.size();
  H.erase(std::remove_if(H.begin(), H.end(), [&](const Renderer::Hole& h) {
    if (!g.holds(h.a)) return false;
    vec3 d = normalize(h.b - h.a);
    RayHit q;
    return !w.ray(h.a - d * 0.05f, d, 0.09f, q);
  }), H.end());
  if (H.size() != had) renderer.holesOld = true;
  for (auto& m : marks) if (m.life > 0.4f && g.holds(m.p)) { RayHit h; if (!w.ray(m.p + m.n * 0.05f, -m.n, 0.09f, h)) m.life = m.t + 0.01f; }
}

void Fx::step(float dt, const PhysWorld* w) {
  shake *= std::exp(-dt * 5.5f);
  dustLeft = 14;
  for (size_t i = 0; i < trails.size(); i++) {
    Trail& t = trails[i];
    t.t += dt; t.v.y -= 9.8f * dt; t.v = t.v * std::exp(-dt * 0.5f); t.p += t.v * dt;
    if ((t.next -= dt) > 0) continue;
    t.next = 0.032f;
    float u = 1 - t.t / t.life;
    vec3 at = t.p, c = t.col, v = t.v * 0.12f;
    float z = t.size;
    Puff& p = puff(at, v + rng.inBall() * 0.3f, 0.09f * z * (0.5f + u), 0.42f * z, rng.f(0.8f, 1.5f), 0.55f * (0.35f + 0.65f * u), c, 0);
    p.drag = 2.5f; p.rise = 0.3f; p.soft = 0.15f;
    if (u > 0.35f) { Puff& f = puff(at, v, 0.10f * z * u, 0, 0.07f, 0.8f * u, {0.3f, 0.12f, 0.03f}, 15); f.hot = 5 * u; f.soft = 0.05f; f.drag = 0; }
  }
  trails.erase(std::remove_if(trails.begin(), trails.end(), [&](const Trail& t) { return t.t >= t.life || (w && w->map && t.p.y < w->map->groundAt(t.p.x, t.p.z)); }), trails.end());
  for (auto& p : puffs) { p.t += dt; if (p.play == 1) { p.p += p.v * dt; continue; } if (p.t < 0) continue; float d = std::exp(-p.drag * dt); p.v = p.v * d; p.v.y += p.rise * dt; p.p += p.v * dt; p.size += p.grow * dt * std::exp(-p.t * 1.6f); p.turn += p.spin * dt; if (p.hot > 0) p.hot *= std::exp(-dt * (p.life < 0.1f ? 0 : 6.5f)); }
  puffs.erase(std::remove_if(puffs.begin(), puffs.end(), [](const Puff& p) { return p.t >= p.life; }), puffs.end());
  for (auto& s : sparks) { s.t += dt; if (s.falls) s.v.y -= 9.8f * dt; s.v = s.v * std::exp(-dt * 1.4f); s.p += s.v * dt; }
  sparks.erase(std::remove_if(sparks.begin(), sparks.end(), [](const Spark& p) { return p.t >= p.life; }), sparks.end());
  for (auto& s : streaks) s.at += s.speed * dt;
  streaks.erase(std::remove_if(streaks.begin(), streaks.end(), [](const Streak& s) { return s.at > s.len + 14; }), streaks.end());
  for (auto& m : marks) m.t += dt;
  marks.erase(std::remove_if(marks.begin(), marks.end(), [](const Mark& p) { return p.t >= p.life; }), marks.end());
  for (auto& l : lamps) l.t += dt;
  lamps.erase(std::remove_if(lamps.begin(), lamps.end(), [](const Light_& p) { return p.life > 0 && p.t >= p.life; }), lamps.end());
  for (auto& b : bits) {
    b.t += dt;
    if (b.rests) continue;
    b.v.y -= 11 * dt;
    vec3 n = b.p + b.v * dt;
    if (w) {
      float l = length(b.v) * dt;
      RayHit h;
      if (l > 1e-5f && dist(b.p, eye) < 30 && w->ray(b.p, b.v * (dt / l), l + 0.01f, h)) {
        n = b.p + b.v * (dt / l) * std::max(0.0f, h.t - 0.008f);
        float vn = dot(b.v, h.n);
        b.v = (b.v - h.n * vn) * 0.6f - h.n * vn * (b.brass ? 0.42f : 0.28f);
        b.spin = b.spin * 0.5f;
        if (length(b.v) < 0.5f && h.n.y > 0.5f) { b.rests = true; vec3 up = rotate(b.q, b.half.y <= b.half.x ? vec3(0, 1, 0) : vec3(1, 0, 0)); b.q = normalize(fromTo(up.y < 0 ? -up : up, h.n) * b.q); n = b.p + b.v * (dt / l) * std::max(0.0f, h.t) + h.n * std::min(b.half.x, b.half.y); }
      }
    } else if (n.y < 0) b.rests = true;
    b.p = n;
    float s = length(b.spin);
    if (s > 0.01f) b.q = normalize(axisAngle(b.spin / s, s * dt) * b.q);
  }
  bits.erase(std::remove_if(bits.begin(), bits.end(), [](const Bit& p) { return p.t >= p.life; }), bits.end());
  for (auto& q : shatters) q.t += dt;
  shatters.erase(std::remove_if(shatters.begin(), shatters.end(), [](const Shatter& q) { return q.t >= q.life; }), shatters.end());
}
void Fx::draw(View& v) {
  eye = v.cam.eye;
  // the eight brightest from here
  std::sort(lamps.begin(), lamps.end(), [&](const Light_& a, const Light_& b) { return a.reach / (1 + dist(a.p, eye)) > b.reach / (1 + dist(b.p, eye)); });
  for (auto& l : lamps) { if (v.lights.size() >= 8) break; float k = l.life > 0 ? 1 - l.t / l.life : 1; Flash f; f.at = l.p; f.reach = l.reach; f.color = l.col * (k * k); v.lights.push_back(f); }
  std::erase_if(lamps, [](const Light_& l) { return l.life < 0; });
  // bits: little boxes among what is loose
  static const u16 brassMat = (u16)matOf("brass");
  for (auto& b : bits) {
    if (dist(b.p, eye) > 32) continue;
    LitAt l = models.litAt(b.p);
    mat3 R = toMat3(b.q);
    float shrink = sat((b.life - b.t) * 3);
    u16 mat = b.brass ? brassMat : b.mat;
    int list = listOf(mat);
    if (list < 0) list = 0;
    MeshOut& o = renderer.loose[list];
    static const vec3 N[6] = {{1, 0, 0}, {-1, 0, 0}, {0, 1, 0}, {0, -1, 0}, {0, 0, 1}, {0, 0, -1}}, T[6] = {{0, 0, -1}, {0, 0, 1}, {1, 0, 0}, {1, 0, 0}, {1, 0, 0}, {-1, 0, 0}}, B[6] = {{0, 1, 0}, {0, 1, 0}, {0, 0, -1}, {0, 0, 1}, {0, 1, 0}, {0, 1, 0}};
    for (int f = 0; f < 6; f++) {
      vec3 n = R * N[f], li = l.light * std::max(0.1f, 1 + dot(l.way, n));
      u32 at = (u32)o.v.size();
      for (int c = 0; c < 4; c++) {
        WVert q{};
        setPlain(q, mat, (u8)((b.t == 0 ? 0 : 90)));
        vec3 e = N[f] + T[f] * (c == 1 || c == 2 ? 1.0f : -1.0f) + B[f] * (c >= 2 ? 1.0f : -1.0f);
        q.pos = b.p + R * (e * b.half * shrink);
        setNormal(q, n);
        q.u = (u16)((c == 1 || c == 2 ? 40 : 0) + 100); q.v = (u16)((c >= 2 ? 40 : 0) + 100);
        q.light = packLight(li); q.sun = (u8)(l.sun * 255); q.page = 255;
        for (int k = 0; k < 3; k++) q.col[k] = (u8)(std::sqrt(sat(b.tint[k])) * 255);
        q.col[3] = 255;
        o.v.push_back(q);
      }
      for (u32 k : {0u, 1u, 2u, 0u, 2u, 3u}) o.i.push_back(at + k);
    }
  }
}
void Fx::put(const std::vector<Inst>& l, const char* ps, Gpu::Blend b) {
  if (l.empty()) return;
  u32 n = (u32)l.size();
  if (n > room) { room = std::max(2048u, n * 2); buf.free(); buf = gpu.buffer(nullptr, room * (u32)sizeof(Inst), D3D11_BIND_VERTEX_BUFFER, 0, true); }
  gpu.fill(buf, l.data(), n * (u32)sizeof(Inst));
  gpu.state(b, Gpu::D_OFF, Gpu::R_BOTH);
  gpu.use(gpu.vs("fx_vs"), gpu.ps(ps), in);
  UINT st = sizeof(Inst), off = 0;
  gpu.ctx->IASetVertexBuffers(0, 1, &buf.b, &st, &off);
  gpu.ctx->DrawInstanced(4, n, 0, 0);
  renderer.draws++;
}
void Fx::paint() {
  struct Off { std::vector<Beam>& b; std::vector<Glow>& g; ~Off() { b.clear(); g.clear(); } } off{beams, glows};
#if defined(DEV)
  if (getenv("FXLOG") && !puffs.empty()) { float a = 0, z = 0; for (auto& p : puffs) a = std::max(a, p.a), z = std::max(z, p.size); logf("fx: %d puffs (up to %.2f thick, %.2f m), %d sparks, %d marks, first at %.1f %.1f %.1f light %.2f %.2f %.2f", (int)puffs.size(), a, z, (int)sparks.size(), (int)marks.size(), puffs[0].p.x, puffs[0].p.y, puffs[0].p.z, puffs[0].light.x, puffs[0].light.y, puffs[0].light.z); }
#endif
  if (puffs.empty() && sparks.empty() && marks.empty() && streaks.empty() && beams.empty() && shatters.empty() && glows.empty()) return;
  gpu.targets(renderer.color.rtv[0], nullptr, renderer.rw, renderer.rh);
  gpu.psTex(0, sheet.srv); gpu.psTex(1, renderer.depth.srv);
  for (int k = 0; k < 2; k++) gpu.psTex(2 + k, burst[k].srv), gpu.psTex(4 + k, roll[k].srv);
  gpu.ctx->IASetPrimitiveTopology(D3D11_PRIMITIVE_TOPOLOGY_TRIANGLESTRIP);
  std::vector<Inst> l;
  const Frustum& F = renderer.eyeSees;
  for (auto& m : marks) if (F.sees(m.p, m.size * 1.5f) && dist(m.p, eye) < 60) l.push_back({{m.p, m.size}, {m.n, m.turn}, {m.col, m.a * sat((m.life - m.t) * 0.5f)}, {m.light, m.sun}, {(float)m.pic, 0, 0, 2}});
  put(l, "mark_ps", Gpu::PREMUL);
  l.clear();
  if (!shatters.empty()) {
    if (!shards.b.b) shards.make();
    auto& q = shards.v;
    int n = 0;
    for (auto& s : shatters) if (n < 48) { q.mid[n] = {s.mid, s.t}; q.u[n] = {s.u, s.floor}; q.v[n] = {s.v, s.seed}; q.way[n] = {s.way, (float)s.n}; q.hit[n] = {s.hit, s.sun}; q.lit[n] = {s.light, s.life}; n++; }
    shards.put(1);
    gpu.targets(renderer.color.rtv[0], renderer.depth.dsv[0], renderer.rw, renderer.rh);
    gpu.ctx->IASetPrimitiveTopology(D3D11_PRIMITIVE_TOPOLOGY_TRIANGLELIST);
    gpu.state(Gpu::PREMUL, Gpu::D_TEST, Gpu::R_BOTH);
    bool anew = false;
    for (auto& s : shatters) anew |= s.t < 0.6f;
    if (anew) { gpu.use(gpu.vs("craze_vs"), gpu.ps("craze_ps"), nullptr); gpu.ctx->DrawInstanced(6, (UINT)n, 0, 0); renderer.draws++; }
    gpu.use(gpu.vs("shard_vs"), gpu.ps("shard_ps"), nullptr);
    gpu.ctx->DrawInstanced(3, 320u * (UINT)n, 0, 0);
    renderer.draws++;
    gpu.targets(renderer.color.rtv[0], nullptr, renderer.rw, renderer.rh);
    gpu.psTex(1, renderer.depth.srv);
    gpu.ctx->IASetPrimitiveTopology(D3D11_PRIMITIVE_TOPOLOGY_TRIANGLESTRIP);
  }
  std::vector<std::pair<float, const Puff*>> o;
  for (auto& p : puffs) if (p.t >= 0 && F.sees(p.p, p.size * (p.play ? 2.4f : 1.5f))) o.push_back({-dot(p.p - eye, renderer.frame.v.fwd), &p});
  std::sort(o.begin(), o.end(), [](auto& a, auto& b) { return a.first < b.first; });
  for (auto& [d, p] : o) {
    if (p->play) {
      // which picture of it: they lie closer together where it moves fastest
      float u = sat(p->t / p->life), f, size = p->size, a = p->a, turn = p->turn, pic = 192;
      if (p->play == 1) { f = clampv(64 * std::pow(p->t / 3.2f, 1 / 1.75f) - 0.6f, 0.0f, 63.0f); pic = 64; }
      else {
        f = clampv(32 * std::pow(u, 1 / 1.4f) - 0.3f, 0.0f, 31.0f) + (p->play == 3 ? 32 : 0);
        size /= mixf(ROLL0, ROLL1, 1 - (1 - u) * (1 - u)); a *= smooth(0, 0.05f, u) * (1 - smooth(0.45f, 1, u));
        if (p->play == 2) turn = std::atan2(-dot(p->up, renderer.frame.v.right), dot(p->up, renderer.frame.v.up));
      }
      l.push_back({{p->p, size}, {0, 0, 0, turn}, {p->col, a}, {p->light, p->sun}, {pic + f, p->hot, p->play == 1 ? p->soft * p->grow : p->soft, 0}});
      continue;
    }
    float u = p->t / p->life, a = p->a * (p->life < 0.1f ? 1 : smooth(0, 0.06f, u) * (1 - smooth(0.35f, 1, u))); l.push_back({{p->p, p->size}, {0, 0, 0, p->turn}, {p->col, a}, {p->light, p->sun}, {(float)p->pic, p->hot, p->soft, 0}}); }
  put(l, "fx_ps", Gpu::PREMUL);
  l.clear();
  std::vector<Inst> dark;
  for (auto& s : sparks) {
    if (!F.sees(s.p, 1)) continue;
    float k = 1 - s.t / s.life;
    vec3 d = s.v * 0.022f;
    float ll = length(d);
    if (ll < 0.02f) d = d * (0.02f / std::max(ll, 1e-5f));
    if (s.bright < 0) { LitAt q = models.litAt(s.p); dark.push_back({{s.p, s.width * 1.4f}, {0, 0, 0, 0}, {s.col, k}, {q.light, q.sun}, {15, 0, 0.02f, 0}}); }
    else l.push_back({{s.p, s.width * (1 + dist(s.p, eye) * 0.09f)}, {d, 0}, {s.col, k}, {}, {0, s.bright, 0, 1}});
  }
  put(dark, "fx_ps", Gpu::PREMUL);
  for (auto& s : streaks) {
    float a = std::max(0.0f, s.at - 9), b = std::min(s.len, s.at);
    if (b <= a) continue;
    vec3 m = s.a + s.d * ((a + b) / 2);
    l.push_back({{m, s.width * (1 + dist(m, eye) * 0.07f)}, {s.d * (b - a), 0}, {s.col, 1}, {}, {0, 2.4f, 0, 1}});
  }
  for (auto& b : beams) l.push_back({{(b.a + b.b) * 0.5f, b.width * (1 + dist((b.a + b.b) * 0.5f, eye) * 0.12f)}, {b.b - b.a, 0}, {b.col, 1}, {}, {0, b.bright, 0, 1}});
  put(l, "streak_ps", Gpu::ADD);
  l.clear();
  for (auto& g : glows) if (F.sees(g.p, g.size)) l.push_back({{g.p, g.size}, {0, 0, 0, 0}, {g.col, 1}, {}, {0, g.bright, g.soft, 0}});
  put(l, "glow_ps", Gpu::ADD);
  gpu.ctx->IASetPrimitiveTopology(D3D11_PRIMITIVE_TOPOLOGY_TRIANGLELIST);
  gpu.clearTex(0, 6);
}
void Fx::hook() { renderer.effects = [this] { paint(); }; }

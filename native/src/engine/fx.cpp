#include "fx.h"
#include "models.h"

Fx fx;
static const D3D11_INPUT_ELEMENT_DESC FX_IN[] = {{"AT", 0, DXGI_FORMAT_R32G32B32A32_FLOAT, 0, 0, D3D11_INPUT_PER_INSTANCE_DATA, 1}, {"WAY", 0, DXGI_FORMAT_R32G32B32A32_FLOAT, 0, 16, D3D11_INPUT_PER_INSTANCE_DATA, 1}, {"COL", 0, DXGI_FORMAT_R32G32B32A32_FLOAT, 0, 32, D3D11_INPUT_PER_INSTANCE_DATA, 1},
    {"LIT", 0, DXGI_FORMAT_R32G32B32A32_FLOAT, 0, 48, D3D11_INPUT_PER_INSTANCE_DATA, 1}, {"KIND", 0, DXGI_FORMAT_R32G32B32A32_FLOAT, 0, 64, D3D11_INPUT_PER_INSTANCE_DATA, 1}};
static float lin(u32 c, int s) { float v = ((c >> s) & 255) / 255.0f; return v * v; }
static vec3 hexLin(u32 c) { return {lin(c, 16), lin(c, 8), lin(c, 0)}; }

bool Fx::open(const Pack& assets) {
  Reader r = assets.get("fx.tex").reader();
  if (r.get<u32>() != 0x5846474f) { logf("fx: no pictures"); return false; }
  int w = (int)r.get<u32>(), h = (int)r.get<u32>(), mips = (int)r.get<u32>();
  std::vector<D3D11_SUBRESOURCE_DATA> d;
  for (int m = 0; m < mips; m++) { const u8* p = r.take((size_t)(w >> m) * (h >> m) * 4); d.push_back({p, (UINT)(w >> m) * 4, 0}); }
  if (r.bad) return false;
  sheet = gpu.texture(w, h, DXGI_FORMAT_R8G8B8A8_UNORM, TU_SHOW, 1, mips, d.data());
  in = gpu.layout("fx_vs", FX_IN, countOf(FX_IN));
  return in != nullptr;
}
void Fx::clear() { puffs.clear(); sparks.clear(); marks.clear(); streaks.clear(); bits.clear(); lamps.clear(); shake = 0; }
Puff& Fx::puff(vec3 p, vec3 v, float size, float grow, float life, float a, vec3 col, int pic) {
  LitAt l = models.litAt(p);
  if (puffs.size() > 900) puffs.erase(puffs.begin(), puffs.begin() + 100);
  puffs.push_back({p, v, size, grow, 0, life, rng.f() * TAU, rng.f(-0.5f, 0.5f), 2.2f, 0.15f, a, 0, size * 0.7f, col, l.light, l.sun, (u8)pic});
  return puffs.back();
}
void Fx::mark(vec3 p, vec3 n, float size, u8 pic, float a, vec3 col, float life) {
  LitAt l = models.litAt(p + n * 0.15f);
  if (marks.size() > 420) marks.erase(marks.begin(), marks.begin() + 40);
  vec3 light = l.light * std::max(0.2f, 1 + dot(l.way, n));
  marks.push_back({p, n, size, pic == 18 ? rng.f(-0.2f, 0.2f) : rng.f() * TAU, 0, life, a, light, col, l.sun, pic});
}
void Fx::dust(vec3 at, vec3 v, float size, float a, vec3 col, float life) { puff(at, v, size, size * 1.6f, life, a, col, rng.i(4, 7)); }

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
void Fx::tracer(vec3 a, vec3 b, float bright) {
  float l = dist(a, b);
  if (l < 4) return;
  streaks.push_back({a, (b - a) / l, l, 0, 420, 0.012f, vec3(1.0f, 0.78f, 0.45f) * bright});
}
void Fx::impact(vec3 at, vec3 n, vec3 way, Stuff s, float power, float hole, bool falling) {
  const StuffDef& d = stuffDef(s);
  vec3 dc = hexLin(d.dust);
  float far_ = dist(at, eye), k = clampv(power, 0.4f, 3.0f);
  bool metal = s == Stuff::METAL || s == Stuff::TIN, wood = s == Stuff::WOOD, soft = s == Stuff::EARTH || s == Stuff::SAND || s == Stuff::SNOW || s == Stuff::CLOTH || s == Stuff::LEAF, water = s == Stuff::ICE;
  if (!falling && hole > 0 && !soft) mark(at, n, (metal ? 0.022f : wood ? 0.030f : s == Stuff::GLASS ? 0.10f : 0.044f) * hole * rng.f(0.85f, 1.2f), metal ? 17 : wood ? 18 : s == Stuff::GLASS ? 19 : 16, 1, metal || s == Stuff::GLASS ? vec3(1.0f) : mix(vec3(1.0f), dc * 1.6f, 0.55f));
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
void Fx::blast(vec3 at, float reach, const PhysWorld* w) {
  float k = reach / 6.5f;
  lamps.push_back({at + vec3(0, 0.5f, 0), vec3(1.0f, 0.55f, 0.22f) * (240 * k), 16 * k, 0, 0.22f});
  for (int i = 0; i < 9; i++) { Puff& p = puff(at + rng.inBall() * (0.35f * k), rng.inBall() * (5.5f * k) + vec3(0, 1.8f, 0), 0.55f * k, 2.2f * k, rng.f(0.28f, 0.5f), 1, vec3(0.05f), rng.i(8, 9)); p.hot = rng.f(5, 11); p.drag = 5; p.rise = 2.5f; p.soft = 0.4f; }
  for (int i = 0; i < 12; i++) { vec3 d = rng.onBall(); d.y = std::fabs(d.y) * 0.8f; Puff& p = puff(at + d * (0.4f * k), d * rng.f(1.5f, 6.5f) * k, 0.7f * k, 2.0f * k, rng.f(1.8f, 4.2f), 0.62f, mix(vec3(0.05f), vec3(0.20f, 0.18f, 0.16f), rng.f()), rng.i(0, 3)); p.drag = 2.6f; p.rise = 0.7f; p.soft = 0.9f; p.hot = i < 5 ? 1.2f : 0; }
  // dust thrown out along the ground
  RayHit h;
  vec3 ground = at, n{0, 1, 0}, dc{0.35f, 0.3f, 0.24f};
  if (w && w->ray(at, {0, -1, 0}, 2.5f, h)) { ground = at - vec3(0, h.t, 0); n = h.n; dc = hexLin(stuffDef(h.stuff).dust); mark(ground, h.n, 1.15f * k, 14, 0.95f, vec3(1.0f), 90); }
  for (int i = 0; i < 14; i++) { float a = i * TAU / 14 + rng.f(-0.2f, 0.2f); vec3 d{std::cos(a), 0.12f, std::sin(a)}; Puff& p = puff(ground + d * (0.5f * k) + vec3(0, 0.2f, 0), d * rng.f(5, 9) * k, 0.45f * k, 1.9f * k, rng.f(1.2f, 2.6f), 0.42f, dc, rng.i(4, 7)); p.drag = 3.6f; p.rise = 0.25f; p.soft = 0.6f; }
  for (int i = 0; i < 6; i++) { Puff& p = puff(ground + vec3(0, 0.3f, 0), normalize(vec3(rng.f(-0.5f, 0.5f), 1, rng.f(-0.5f, 0.5f))) * rng.f(5, 11) * k, 0.3f, 1.1f * k, rng.f(0.7f, 1.3f), 0.8f, dc * 0.7f, rng.i(4, 7)); p.drag = 2.4f; p.rise = -4; }
  for (int i = 0; i < 34; i++) { vec3 d = normalize(rng.onBall() + vec3(0, 0.5f, 0)); sparks.push_back({at, d * rng.f(6, 24) * k, 0, rng.f(0.2f, 0.9f), 0.008f, {1, 0.6f, 0.25f}, 9, true}); }
  for (int i = 0; i < 26 && bits.size() < 260; i++) { float z = rng.f(0.012f, 0.045f); bits.push_back({ground + vec3(0, 0.1f, 0), normalize(rng.onBall() + vec3(0, 1.1f, 0)) * rng.f(3, 13) * k, rng.onBall() * rng.f(4, 16), {}, {z, z * 0.7f, z * 1.2f}, 0, rng.f(2, 5), (u16)brokenMat(Stuff::CONCRETE), dc * 1.4f, false, false}); }
  shake = std::max(shake, sat(1.25f - dist(at, eye) / (22 * k)) * 1.0f);
}
void Fx::casing(vec3 at, vec3 way, vec3 vel, bool shell) {
  if (bits.size() > 260) return;
  vec3 h = shell ? vec3(0.0095f, 0.0095f, 0.031f) : vec3(0.0042f, 0.0042f, 0.0135f);
  bits.push_back({at, normalize(way + rng.inBall() * 0.18f) * rng.f(2.0f, 3.2f) + vel, rng.onBall() * rng.f(14, 34), quat(), h, 0, 6, 0, shell ? vec3(0.75f, 0.10f, 0.06f) : vec3(1.0f, 0.72f, 0.32f), true, false});
}
void Fx::pane(vec3 at, vec3 way) {
  for (int i = 0; i < 16 && bits.size() < 260; i++) { float z = rng.f(0.01f, 0.05f); bits.push_back({at + rng.inBall() * 0.4f, way * rng.f(0.5f, 3) + rng.inBall() * 1.6f, rng.onBall() * rng.f(3, 14), quat(), {z, z * rng.f(0.4f, 1.0f), 0.002f}, 0, rng.f(1.5f, 3.5f), (u16)matOf("glass"), vec3(1.0f), false, false}); }
}
void Fx::phys(const PhysEvent& e) {
  vec3 dc = hexLin(stuffDef(e.stuff).dust);
  float far_ = dist(e.at, eye);
  if (e.kind == PhysEvent::CHIPS) {
    int n = (int)std::min(e.n, far_ < 30 ? 26.0f : 8.0f);
    for (int i = 0; i < n && bits.size() < 300; i++) { float z = rng.f(0.012f, 0.05f) * (e.stuff == Stuff::WOOD ? 1.3f : 1); bits.push_back({e.at + rng.inBall() * (e.size * 0.6f), e.dir * rng.f(1, 5) + rng.inBall() * 2.6f + vec3(0, 1, 0), rng.onBall() * rng.f(3, 14), quat(), e.stuff == Stuff::WOOD ? vec3(z * 0.35f, z * 0.35f, z * 2) : vec3(z, z * 0.75f, z * 1.15f), 0, rng.f(1.5f, 4), (u16)brokenMat(e.stuff), vec3(1.0f), false, false}); }
  } else if (e.kind == PhysEvent::DUST || e.kind == PhysEvent::THUD) {
    int n = far_ < 40 ? (int)clampv(e.size * 3, 1.0f, 7.0f) : 2;
    for (int i = 0; i < n; i++) { Puff& p = puff(e.at + rng.inBall() * (e.size * 0.6f), rng.inBall() * (0.7f + e.size * 0.6f) + e.dir * 0.6f, 0.25f + e.size * 0.35f, 0.5f + e.size * 0.55f, rng.f(1.3f, 3.6f), e.kind == PhysEvent::THUD ? 0.36f : 0.45f, dc, rng.i(0, 7)); p.drag = 1.8f; p.rise = 0.12f; p.soft = 0.5f + e.size * 0.3f; }
    if (e.kind == PhysEvent::THUD) shake = std::max(shake, sat(0.02f * std::sqrt(e.n) - far_ * 0.012f) * 0.6f);
  } else if (e.kind == PhysEvent::GIVES) shake = std::max(shake, sat(0.5f - far_ * 0.012f) * 0.5f);
  else if (e.kind == PhysEvent::PANE) pane(e.at, e.dir);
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
  for (auto& m : marks) if (m.life > 0.4f && g.holds(m.p)) { RayHit h; if (!w.ray(m.p + m.n * 0.05f, -m.n, 0.09f, h)) m.life = m.t + 0.01f; }
}

void Fx::step(float dt, const PhysWorld* w) {
  shake *= std::exp(-dt * 5.5f);
  for (auto& p : puffs) { p.t += dt; float d = std::exp(-p.drag * dt); p.v = p.v * d; p.v.y += p.rise * dt; p.p += p.v * dt; p.size += p.grow * dt * std::exp(-p.t * 1.6f); p.turn += p.spin * dt; if (p.hot > 0) p.hot *= std::exp(-dt * (p.life < 0.1f ? 0 : 6.5f)); }
  puffs.erase(std::remove_if(puffs.begin(), puffs.end(), [](const Puff& p) { return p.t >= p.life; }), puffs.end());
  for (auto& s : sparks) { s.t += dt; if (s.falls) s.v.y -= 9.8f * dt; s.v = s.v * std::exp(-dt * 1.4f); s.p += s.v * dt; }
  sparks.erase(std::remove_if(sparks.begin(), sparks.end(), [](const Spark& p) { return p.t >= p.life; }), sparks.end());
  for (auto& s : streaks) s.at += s.speed * dt;
  streaks.erase(std::remove_if(streaks.begin(), streaks.end(), [](const Streak& s) { return s.at > s.len + 14; }), streaks.end());
  for (auto& m : marks) m.t += dt;
  marks.erase(std::remove_if(marks.begin(), marks.end(), [](const Mark& p) { return p.t >= p.life; }), marks.end());
  for (auto& l : lamps) l.t += dt;
  lamps.erase(std::remove_if(lamps.begin(), lamps.end(), [](const Light_& p) { return p.t >= p.life; }), lamps.end());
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
}
void Fx::draw(View& v) {
  eye = v.cam.eye;
  // the eight brightest from here
  std::sort(lamps.begin(), lamps.end(), [&](const Light_& a, const Light_& b) { return a.reach / (1 + dist(a.p, eye)) > b.reach / (1 + dist(b.p, eye)); });
  for (auto& l : lamps) { if (v.lights.size() >= 8) break; float k = 1 - l.t / l.life; Flash f; f.at = l.p; f.reach = l.reach; f.color = l.col * (k * k); v.lights.push_back(f); }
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
  if (puffs.empty() && sparks.empty() && marks.empty() && streaks.empty()) return;
  gpu.targets(renderer.color.rtv[0], nullptr, renderer.rw, renderer.rh);
  gpu.psTex(0, sheet.srv); gpu.psTex(1, renderer.depth.srv);
  gpu.ctx->IASetPrimitiveTopology(D3D11_PRIMITIVE_TOPOLOGY_TRIANGLESTRIP);
  std::vector<Inst> l;
  const Frustum& F = renderer.eyeSees;
  for (auto& m : marks) if (F.sees(m.p, m.size * 1.5f) && dist(m.p, eye) < 60) l.push_back({{m.p, m.size}, {m.n, m.turn}, {m.col, m.a * sat((m.life - m.t) * 0.5f)}, {m.light, m.sun}, {(float)m.pic, 0, 0, 2}});
  put(l, "mark_ps", Gpu::PREMUL);
  l.clear();
  std::vector<std::pair<float, const Puff*>> o;
  for (auto& p : puffs) if (F.sees(p.p, p.size * 1.5f)) o.push_back({-dot(p.p - eye, renderer.frame.v.fwd), &p});
  std::sort(o.begin(), o.end(), [](auto& a, auto& b) { return a.first < b.first; });
  for (auto& [d, p] : o) { float u = p->t / p->life, a = p->a * (p->life < 0.1f ? 1 : smooth(0, 0.06f, u) * (1 - smooth(0.35f, 1, u))); l.push_back({{p->p, p->size}, {0, 0, 0, p->turn}, {p->col, a}, {p->light, p->sun}, {(float)p->pic, p->hot, p->soft, 0}}); }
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
  put(l, "streak_ps", Gpu::ADD);
  gpu.ctx->IASetPrimitiveTopology(D3D11_PRIMITIVE_TOPOLOGY_TRIANGLELIST);
  gpu.clearTex(0, 2);
}
void Fx::hook() { renderer.effects = [this] { paint(); }; }

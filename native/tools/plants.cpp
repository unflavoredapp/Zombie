// Paints what everything that grows is drawn with: twigs of spruce, twigs of leaves, grass, reeds, bark, all on one picture (src/world/plants.h says where).
//   plants <out file> [picture.ppm]
// out: 'OGPL' u32 w, h, mips; then each mip as BC7, colour and how much of it is there. Smaller ones keep as much leaf as the large one has
#include "../src/base/files.h"
#include "../src/base/jobs.h"
#include "../src/base/rng.h"
#include "../src/world/plants.h"
#include "bc.h"
#include <cstdio>
#include <functional>
using namespace plants;

static constexpr int S = 3, W = PIC_W * S, H = PIC_H * S;
struct Dot { u8 r, g, b, a; };
static std::vector<Dot> px((size_t)W * H);
static float hash(int x, int y, u32 s) { return (hashU32((u32)x * 374761393u + (u32)y * 668265263u + s * 2246822519u) >> 8) / 16777216.0f; }
static float noise(float x, float y, u32 s) {
  int i = (int)std::floor(x), j = (int)std::floor(y);
  float a = x - i, b = y - j;
  a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b);
  return mixf(mixf(hash(i, j, s), hash(i + 1, j, s), a), mixf(hash(i, j + 1, s), hash(i + 1, j + 1, s), a), b);
}
static float fbm(float x, float y, int o, u32 s) { float v = 0, a = 1, w = 0; for (int k = 0; k < o; k++) { v += noise(x, y, s + k * 17) * a; w += a; a *= 0.55f; x = x * 2.03f + 3.1f; y = y * 2.03f + 1.7f; } return v / w; }

// one twig's own field: x to the right, y up, both 0..1 over the patch
struct Field {
  Patch p;
  Rng r;
  Field(Pic k, u32 seed) : p(PATCH[k]), r(seed) {}
  vec2 at(vec2 q) const { return {(p.x + q.x * p.w) * S, (p.y + (1 - q.y) * p.h) * S}; }
  float aspect() const { return (float)p.w / p.h; }
  void tri(vec2 a, vec2 b, vec2 c, vec3 ca, vec3 cb, vec3 cc) {
    a = at(a); b = at(b); c = at(c);
    float ar = cross(b - a, c - a);
    if (std::fabs(ar) < 1e-4f) return;
    int x0 = std::max(p.x * S, (int)std::floor(std::min(a.x, std::min(b.x, c.x)))), x1 = std::min((p.x + p.w) * S - 1, (int)std::ceil(std::max(a.x, std::max(b.x, c.x))));
    int y0 = std::max(p.y * S, (int)std::floor(std::min(a.y, std::min(b.y, c.y)))), y1 = std::min((p.y + p.h) * S - 1, (int)std::ceil(std::max(a.y, std::max(b.y, c.y))));
    for (int y = y0; y <= y1; y++) for (int x = x0; x <= x1; x++) {
      vec2 q{x + 0.5f, y + 0.5f};
      float v = cross(q - a, c - a) / ar, w = cross(b - a, q - a) / ar, u = 1 - v - w;
      if (u < -1e-3f || v < -1e-3f || w < -1e-3f) continue;
      vec3 k = ca * u + cb * v + cc * w;
      px[(size_t)y * W + x] = {(u8)(sat(k.x) * 255), (u8)(sat(k.y) * 255), (u8)(sat(k.z) * 255), 255};
    }
  }
  // a stroke that narrows, along a bend; all in the patch's own measure across (y is put right for its shape)
  void stroke(vec2 a, vec2 b, vec2 c, float w0, float w1, vec3 from, vec3 to, int n = 8, float dark = 0.82f) {
    const float k = aspect();
    vec2 was = a;
    for (int i = 1; i <= n; i++) {
      float t0 = (float)(i - 1) / n, t = (float)i / n;
      vec2 q = a * ((1 - t) * (1 - t)) + b * (2 * t * (1 - t)) + c * (t * t), d = q - was;
      float l = std::sqrt(d.x * d.x + d.y * d.y / (k * k)) + 1e-6f;
      vec2 side{-d.y / k / l, d.x * k / l};
      float r0 = mixf(w0, w1, t0) * 0.5f, r1 = mixf(w0, w1, t) * 0.5f;
      vec3 c0 = mix(from, to, t0), c1 = mix(from, to, t);
      vec2 l0 = was + side * r0, l1 = q + side * r1, m0 = was - side * r0, m1 = q - side * r1;
      tri(l0, was, l1, c0, c0, c1); tri(was, q, l1, c0, c1, c1);
      tri(was, m0, q, c0 * dark, c0 * dark, c1 * dark); tri(m0, m1, q, c0 * dark, c1 * dark, c1 * dark);
      was = q;
    }
  }
  // a leaf: from its stalk at a, l long the way w (radians), broad half its length times fat
  void leaf(vec2 a, float w, float l, float fat, vec3 col, float curl) {
    const float k = aspect(), c = std::cos(w), s = std::sin(w);
    auto P = [&](float u, float v) { float bend = curl * u * u; return a + vec2((c * u - s * (v + bend)) * l, (s * u + c * (v + bend)) * l * k); };
    const int n = 7;
    static const float WIDE[n + 1] = {0.02f, 0.30f, 0.44f, 0.47f, 0.42f, 0.30f, 0.15f, 0.0f};
    vec3 up = col * 1.10f, dn = col * 0.80f, rib = col * 0.66f + vec3(0.04f, 0.05f, 0.0f);
    for (int i = 0; i < n; i++) {
      float u0 = (float)i / n, u1 = (float)(i + 1) / n, w0 = WIDE[i] * fat, w1 = WIDE[i + 1] * fat, e = 1 + 0.10f * std::sin(i * 2.4f + w * 5);
      tri(P(u0, 0.012f), P(u0, w0), P(u1, w1), up * 0.92f, up * e, up); tri(P(u0, 0.012f), P(u1, w1), P(u1, 0.012f), up * 0.92f, up, up * 0.92f);
      tri(P(u0, -0.012f), P(u0, -w0), P(u1, -w1), dn, dn * e, dn * 0.95f); tri(P(u0, -0.012f), P(u1, -w1), P(u1, -0.012f), dn, dn * 0.95f, dn);
      tri(P(u0, 0.012f), P(u0, -0.012f), P(u1, 0.010f), rib, rib, rib); tri(P(u0, -0.012f), P(u1, -0.010f), P(u1, 0.010f), rib, rib, rib);
    }
  }
};
static vec3 pickOf(Rng& r, std::initializer_list<vec3> l) { return l.begin()[(size_t)(r.f() * 0.9999f * l.size())]; }
static vec3 rgb(u32 h) { return {((h >> 16) & 255) / 255.0f, ((h >> 8) & 255) / 255.0f, (h & 255) / 255.0f}; }

// a branch of spruce seen from above: a rib, twigs off both sides of it, every one of them thick with needles
static void spruce(Pic where, u32 seed) {
  Field f(where, seed);
  Rng& r = f.r;
  const vec3 deep = rgb(0x1b2919), mid = rgb(0x38522b), tip = rgb(0x7f9a4e), wood = rgb(0x4a3a2a);
  auto needles = [&](vec2 a, vec2 b, vec2 c, float len, float light) {
    int n = std::max(6, (int)(length(c - a) * 210));
    for (int layer = 0; layer < 3; layer++) for (int i = 0; i < n; i++) {
      float t = (i + r.f()) / n;
      vec2 q = a * ((1 - t) * (1 - t)) + b * (2 * t * (1 - t)) + c * (t * t), d = normalize((b - a) * (1 - t) + (c - b) * t);
      float s = i & 1 ? 1.0f : -1.0f, w = s * r.f(0.35f, 1.05f), l = len * r.f(0.7f, 1.15f) * (1 - 0.35f * t);
      if (layer == 2) w *= 0.35f;
      vec2 e{d.x * std::cos(w) - d.y * std::sin(w), d.x * std::sin(w) + d.y * std::cos(w)};
      vec3 k = mix(mix(deep, mid, sat(light + layer * 0.24f + r.f(-0.2f, 0.2f))), tip, sat((t - 0.30f) * 1.2f) * (0.40f + 0.32f * layer) * light * light);
      f.stroke(q, q + e * l * 0.5f, q + e * l + vec2(0, -0.10f * l), 0.0052f, 0.0014f, k * 0.86f, k * 1.12f, 2, 0.84f);
    }
  };
  auto twig = [&](vec2 a, vec2 dir, float l, float light, auto&& self, int depth) -> void {
    vec2 side{-dir.y, dir.x};
    float bend = r.f(-0.10f, 0.10f);
    vec2 b = a + dir * l * 0.5f + side * l * bend, c = a + dir * l + vec2(0, -0.05f * l);
    f.stroke(a, b, c, 0.007f * (depth ? 0.7f : 1.2f), 0.002f, wood * 0.8f, wood, 5);
    if (depth < 2 && l > 0.09f) {
      int n = (int)(l / 0.034f);
      for (int i = 1; i < n; i++) {
        float t = (float)i / n, s = i & 1 ? 1.0f : -1.0f, ll = l * (depth ? 0.34f : 0.46f) * std::pow(1 - t, 0.75f) * r.f(0.75f, 1.15f) + 0.018f;
        vec2 q = a * ((1 - t) * (1 - t)) + b * (2 * t * (1 - t)) + c * (t * t);
        float w = s * r.f(0.75f, 0.98f);
        self(q, {dir.x * std::cos(w) - dir.y * std::sin(w), dir.x * std::sin(w) + dir.y * std::cos(w)}, ll, light * r.f(0.8f, 1.1f), self, depth + 1);
      }
    }
    needles(a, b, c, 0.034f, light);
  };
  // (its rib from the left edge to the right one)
  vec2 a{0.0f, 0.5f}, b{0.5f, 0.54f}, c{0.985f, 0.47f};
  for (int turn = 0; turn < 2; turn++) {
    int n = turn ? 12 : 9;
    for (int i = 0; i < n; i++) {
      float t = 0.03f + 0.93f * (i + r.f(0.2f, 0.8f)) / n;
      vec2 q = a * ((1 - t) * (1 - t)) + b * (2 * t * (1 - t)) + c * (t * t);
      for (float s : {-1.0f, 1.0f}) {
        float w = s * mixf(1.15f, 0.62f, t) * r.f(0.9f, 1.1f), l = 0.47f * std::pow(1 - t, 0.62f) * (0.62f + 0.38f * smooth(0, 0.2f, t)) * r.f(0.78f, 1.05f) + 0.03f;
        l = std::min(l, 0.47f / std::max(0.3f, std::fabs(std::sin(w))));
        twig(q, {std::cos(w), std::sin(w)}, l, turn ? r.f(0.65f, 1.05f) : r.f(0.0f, 0.3f), twig, 1);
      }
    }
    f.stroke(a, b, c, 0.020f, 0.004f, wood * 0.7f, wood, 12);
    needles(a, b, c, 0.036f, 0.9f);
  }
}
// a spray of leaves: twigs that come from the foot of it, leaves on all of them, those behind in the shade of those before
static void leaves(Pic where, u32 seed, std::vector<vec3> cols, float size, float fat, int many) {
  Field f(where, seed);
  Rng& r = f.r;
  const vec3 wood = rgb(0x4c4034);
  struct Spot { vec2 at; float way, l; int layer; };
  std::vector<Spot> spots;
  auto grow = [&](vec2 a, float w, float l, int layer, auto&& self, int depth) -> void {
    vec2 d{std::cos(w), std::sin(w)}, b = a + d * l * 0.5f + vec2(-d.y, d.x) * l * r.f(-0.14f, 0.14f), c = a + d * l;
    if (length((c - vec2(0.5f, 0.5f)) * 2.0f) < 0.95f) f.stroke(a, b, c, 0.010f / (1 + depth), 0.0025f, wood * (0.6f + 0.2f * layer), wood * (0.7f + 0.2f * layer), 6);
    int n = (int)(l / (size * 0.52f)) + 1;
    for (int i = 0; i <= n; i++) {
      float t = 0.25f + 0.75f * i / n;
      vec2 q = a * ((1 - t) * (1 - t)) + b * (2 * t * (1 - t)) + c * (t * t);
      spots.push_back({q, w + (i & 1 ? 1.0f : -1.0f) * r.f(0.5f, 1.25f), size * r.f(0.75f, 1.2f), layer});
      if (depth < 3 && i && r.f() < (depth ? 0.24f : 0.42f)) self(q, w + (r.f() < 0.5f ? 1.0f : -1.0f) * r.f(0.5f, 1.0f), l * r.f(0.38f, 0.6f), layer, self, depth + 1);
    }
  };
  for (int layer = 0; layer < 3; layer++) for (int k = 0; k < many; k++) {
    float w = PI / 2 + ((k + r.f(0.15f, 0.85f)) / many * 2 - 1) * 1.42f, l = r.f(0.34f, 0.60f) * (1 - 0.25f * std::fabs(w - PI / 2));
    grow({0.5f + r.f(-0.05f, 0.05f), 0.02f + 0.10f * r.f()}, w, l, layer, grow, 0);
  }
  std::stable_sort(spots.begin(), spots.end(), [](const Spot& a, const Spot& b) { return a.layer < b.layer; });
  for (auto& s : spots) {
    // (kept inside the patch, and thinner towards its rim, that it shows no edge)
    vec2 e = s.at + vec2(std::cos(s.way), std::sin(s.way)) * s.l;
    float a_ = std::atan2(s.at.y - 0.5f, s.at.x - 0.5f), rim = length((s.at - vec2(0.5f, 0.5f)) * 2.0f) * (1 + 0.16f * std::sin(a_ * 3 + seed) + 0.10f * std::sin(a_ * 7 + seed * 2.0f));
    if (e.x < 0.01f || e.x > 0.99f || e.y < 0.01f || e.y > 0.99f || r.f() < smooth(0.70f, 1.0f, rim)) continue;
    vec3 c = cols[(size_t)(r.f() * r.f(0.6f, 1.0f) * cols.size()) % cols.size()];
    float deep = s.layer == 0 ? 0.52f : s.layer == 1 ? 0.78f : 1.0f;
    f.leaf(s.at, s.way, s.l, fat, c * (deep * r.f(0.86f, 1.14f)), r.f(-0.35f, 0.35f));
  }
}
// what stands in a meadow: blades from the lower edge up
static void grass(Pic where, u32 seed, int many, float high, float lean, vec3 foot, vec3 top, vec3 dry, float dryness, int kind) {
  Field f(where, seed);
  Rng& r = f.r;
  for (int layer = 0; layer < 3; layer++) for (int i = 0; i < many; i++) {
    float x = clampv(0.5f + (r.f() + r.f() + r.f() - 1.5f) * 0.56f, 0.07f, 0.93f), h = high * r.f(0.45f, 1.0f) * (1 - 0.55f * std::fabs(x - 0.5f)) * (layer == 0 ? 1.0f : layer == 1 ? 0.92f : 0.74f), o = (x - 0.5f) * 0.55f + r.f(-lean, lean);
    vec2 a{x, 0}, c{clampv(x + o * h, 0.01f, 0.99f), h * (1 - 0.22f * std::fabs(o))}, b{x + o * h * 0.25f, h * 0.68f};
    float shade = layer == 0 ? 0.62f : layer == 1 ? 0.84f : 1.0f, d = r.f() < dryness ? r.f(0.5f, 1.0f) : r.f(0, 0.18f);
    vec3 t = mix(top, dry, d) * (shade * r.f(0.85f, 1.12f)), g = mix(foot, dry * 0.7f, d * 0.7f) * shade;
    f.stroke(a, b, c, (kind == 3 ? 0.012f : 0.0085f) * r.f(0.8f, 1.3f), 0.0012f, g, t, 9, 0.80f);
    if (kind == 1 && layer && r.f() < 0.34f) {
      // (an ear at its end)
      vec3 e = mix(dry, rgb(0xb9a06a), 0.5f) * shade;
      vec2 w = normalize(c - b);
      for (int k = 0; k < 16; k++) { float s = k & 1 ? 1.0f : -1.0f, q = k / 16.0f; vec2 p = c - w * (0.02f + 0.17f * q); f.stroke(p, p + vec2(w.y * s * 0.006f, 0.022f), p + vec2(w.y * s * 0.010f + w.x * 0.01f, 0.050f), 0.0055f, 0.001f, e * 0.8f, e * 1.12f, 2); }
    }
    if (kind == 2 && layer == 2 && r.f() < 0.16f) {
      // (a flower)
      const vec3 petal = pickOf(r, {rgb(0xf2efe2), rgb(0xf2efe2), rgb(0xe8c83c), rgb(0x9a7cc0)});
      const float R = r.f(0.013f, 0.019f), k = f.aspect();
      for (int q = 0; q < 9; q++) { float w = q * TAU / 9 + r.f(0, 0.3f); f.stroke(c, c + vec2(std::cos(w), std::sin(w) * k * 0.8f) * R * 0.6f, c + vec2(std::cos(w), std::sin(w) * k * 0.8f) * R, R * 0.55f, R * 0.35f, petal * 0.85f, petal, 2, 0.95f); }
      f.stroke(c - vec2(R * 0.3f, 0), c, c + vec2(R * 0.3f, 0), R * 0.6f, R * 0.6f, rgb(0xd9a51e), rgb(0xe9bd3a), 2);
    }
  }
}
static void reeds() {
  Field f(REED, 71);
  Rng& r = f.r;
  for (int i = 0; i < 34; i++) {
    float x = 0.5f + (r.f() + r.f() - 1) * 0.36f, h = r.f(0.5f, 0.95f), o = r.f(-0.35f, 0.35f), d = 0.6f + 0.4f * i / 34;
    vec3 a = rgb(0x4d5a2c) * d, b = mix(rgb(0x8b9850), rgb(0xb8a468), r.f()) * d;
    vec2 e{clampv(x + o * 0.6f, 0.02f, 0.98f), h};
    f.stroke({x, 0}, {x + o * 0.1f, h * 0.65f}, e, 0.045f * r.f(0.6f, 1.2f), 0.006f, a, b, 10);
    if (r.f() < 0.22f) f.stroke(e - vec2(0, 0.11f), e - vec2(0, 0.05f), e, 0.085f, 0.075f, rgb(0x4a2f1c) * d, rgb(0x6b4527) * d, 4), f.stroke(e, e + vec2(0, 0.01f), e + vec2(0, 0.02f), 0.02f, 0.008f, rgb(0x9a8a5a), rgb(0x9a8a5a), 2);
  }
}
static void fern() {
  Field f(FERN, 83);
  Rng& r = f.r;
  for (int i = 0; i < 9; i++) {
    float o = (i - 4) * 0.11f + r.f(-0.04f, 0.04f), h = r.f(0.62f, 0.95f) * (1 - 0.35f * std::fabs(o)), d = 0.6f + 0.4f * i / 9;
    vec2 a{0.5f + o * 0.15f, 0}, b{0.5f + o * 0.5f, h * 0.75f}, c{0.5f + o * 1.05f, h};
    vec3 g = mix(rgb(0x3d5a26), rgb(0x7d9340), r.f()) * d;
    f.stroke(a, b, c, 0.02f, 0.005f, g * 0.7f, g, 10);
    for (int k = 2; k < 26; k++) {
      float t = k / 26.0f, l = 0.24f * std::sin(PI * std::pow(t, 0.7f)) + 0.02f;
      vec2 q = a * ((1 - t) * (1 - t)) + b * (2 * t * (1 - t)) + c * (t * t);
      for (float s : {-1.0f, 1.0f}) { vec2 e = q + vec2(s * l, 0.02f + 0.04f * (1 - t)); if (e.x < 0.01f || e.x > 0.99f) e.x = clampv(e.x, 0.01f, 0.99f); f.stroke(q, q + (e - q) * 0.5f + vec2(0, 0.01f), e, 0.030f, 0.004f, g * 0.85f, g * 1.1f, 3); }
    }
  }
}
// bark, round and round, all of the patch
static void bark(Pic where, u32 s, bool beech) {
  const Patch p = PATCH[where];
  for (int y = 0; y < p.h * S; y++) for (int x = 0; x < p.w * S; x++) {
    float u = (x + 0.5f) / (p.w * S), v = (y + 0.5f) / (p.h * S), a = u * TAU, cx = std::cos(a) * 1.3f, cy = std::sin(a) * 1.3f;
    vec3 c;
    if (beech) {
      float n = fbm(cx * 1.7f + 4, cy * 1.7f + v * 5, 5, s), l = fbm(cx * 3 + 9, cy * 3 + v * 26, 4, s + 5), moss = smooth(0.52f, 0.72f, fbm(cx * 2 + 1, cy * 2 + v * 6, 4, s + 9));
      c = mix(rgb(0x6d6a60), rgb(0x8f8b7e), n) * (0.80f + 0.34f * l);
      c = mix(c, rgb(0x5a6136), moss * 0.6f);
    } else {
      // (plates, dark in the cracks between)
      float wx = cx * 3.2f + fbm(cx * 3, cy * 3 + v * 12, 3, s) * 1.3f, wy = cy * 3.2f + v * 17 + fbm(cx * 3 + 5, cy * 3 + v * 12, 3, s + 3) * 1.3f, best = 9, next = 9, id = 0;
      for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { int gx = (int)std::floor(wx) + i, gy = (int)std::floor(wy) + j; float d = std::hypot(gx + hash(gx, gy, s) - wx, (gy + hash(gx, gy, s + 1) - wy) * 0.7f); if (d < best) next = best, best = d, id = hash(gx, gy, s + 2); else next = std::min(next, d); }
      float crack = smooth(0.0f, 0.22f, next - best), n = fbm(cx * 9, cy * 9 + v * 40, 4, s + 7);
      c = mix(rgb(0x4c4038), rgb(0x86725f), id * 0.6f + n * 0.4f) * (0.30f + 0.70f * crack) * (0.8f + 0.4f * n);
    }
    px[(size_t)(p.y * S + y) * W + p.x * S + x] = {(u8)(sat(c.x) * 255), (u8)(sat(c.y) * 255), (u8)(sat(c.z) * 255), 255};
  }
}
static float toLin(float c) { return c <= 0.04045f ? c / 12.92f : std::pow((c + 0.055f) / 1.055f, 2.4f); }
static float toScr(float c) { return c <= 0.0031308f ? c * 12.92f : 1.055f * std::pow(c, 1 / 2.4f) - 0.055f; }

int main(int argc, char** argv) {
  if (argc < 2) return 1;
  std::vector<std::function<void()>> work = {
      [] { spruce(SPRUCE_A, 5); }, [] { spruce(SPRUCE_B, 17); },
      [] { leaves(LEAF_A, 23, {rgb(0x55702c), rgb(0x4a6628), rgb(0x64802f), rgb(0x3f5a26), rgb(0x768c38), rgb(0x8f9440)}, 0.048f, 0.68f, 8); },
      [] { leaves(LEAF_B, 31, {rgb(0xc08a2c), rgb(0xb0762a), rgb(0xd0a03a), rgb(0x9a8a34), rgb(0xa9582a), rgb(0x7f8a38)}, 0.050f, 0.68f, 8); },
      [] { leaves(BUSH, 47, {rgb(0x47602b), rgb(0x3c5428), rgb(0x587032), rgb(0x6c7c36), rgb(0x86733a)}, 0.036f, 0.62f, 9); },
      [] { grass(GRASS, 53, 46, 0.97f, 0.42f, rgb(0x34431c), rgb(0x7d9444), rgb(0xb3a35e), 0.16f, 0); },
      [] { grass(SEED, 59, 34, 0.98f, 0.34f, rgb(0x4a4c22), rgb(0x9a9a52), rgb(0xc4ae6e), 0.62f, 1); },
      [] { grass(FLOWER, 61, 40, 0.88f, 0.46f, rgb(0x33461d), rgb(0x7a9640), rgb(0xa89d58), 0.10f, 2); },
      [] { grass(CLOVER, 67, 54, 0.56f, 0.62f, rgb(0x2f421b), rgb(0x6d8a3a), rgb(0x9a955a), 0.10f, 3); },
      [] { reeds(); }, [] { fern(); }, [] { bark(BARK_SPRUCE, 91, false); }, [] { bark(BARK_BEECH, 97, true); }};
  jobs().each((int)work.size(), [&](int i) { work[i](); });
  // ---- smaller and smaller. Colour goes by how much leaf there is, so that nothing dark creeps in from between
  struct T { vec3 c; float a; };
  std::vector<T> t((size_t)PIC_W * PIC_H);
  float lut[256];
  for (int i = 0; i < 256; i++) lut[i] = toLin(i / 255.0f);
  jobs().each(PIC_H, [&](int y) {
    for (int x = 0; x < PIC_W; x++) {
      T q{};
      for (int j = 0; j < S; j++) for (int i = 0; i < S; i++) { const Dot& d = px[(size_t)(y * S + j) * W + x * S + i]; if (d.a) q.c += vec3(lut[d.r], lut[d.g], lut[d.b]), q.a += 1; }
      if (q.a > 0) q.c = q.c / q.a;
      q.a /= S * S;
      t[(size_t)y * PIC_W + x] = q;
    }
  });
  auto covered = [&](const std::vector<T>& m, int w, int down, const Patch& p, float k) {
    size_t in = 0, all = 0;
    for (int y = p.y >> down; y < (p.y + p.h) >> down; y++) for (int x = p.x >> down; x < (p.x + p.w) >> down; x++) in += m[(size_t)y * w + x].a * k > 0.5f, all++;
    return (float)in / std::max<size_t>(1, all);
  };
  float want[PIC_COUNT];
  for (int k = 0; k < PIC_COUNT; k++) want[k] = covered(t, PIC_W, 0, PATCH[k], 1);
  std::vector<std::vector<T>> lv{t};
  int mips = 1;
  for (int w = PIC_W, h = PIC_H; h > 8; mips++) {
    std::vector<T> d((size_t)(w / 2) * (h / 2));
    auto& f = lv.back();
    for (int y = 0; y < h / 2; y++) for (int x = 0; x < w / 2; x++) {
      T q{};
      float s = 0;
      for (int k = 0; k < 4; k++) { const T& r = f[(size_t)(y * 2 + k / 2) * w + x * 2 + k % 2]; q.c += r.c * (r.a + 1e-4f); s += r.a + 1e-4f; q.a += r.a * 0.25f; }
      q.c = q.c / s;
      d[(size_t)y * (w / 2) + x] = q;
    }
    lv.push_back(std::move(d));
    w /= 2; h /= 2;
  }
  // (where there is no leaf at all: the colour of what is about)
  for (int m = mips - 2; m >= 0; m--) { int w = PIC_W >> m, h = PIC_H >> m; for (int y = 0; y < h; y++) for (int x = 0; x < w; x++) { T& q = lv[m][(size_t)y * w + x]; if (q.a < 0.02f) q.c = lv[m + 1][(size_t)(y / 2) * (w / 2) + x / 2].c; } }
  Writer o;
  o.raw("OGPL", 4); o.put<u32>(PIC_W); o.put<u32>(PIC_H); o.put<u32>((u32)mips);
  std::vector<u8> shown((size_t)PIC_W * PIC_H * 3);
  for (int m = 0; m < mips; m++) {
    int w = PIC_W >> m, h = PIC_H >> m;
    std::vector<float> k(PIC_COUNT, 1.0f);
    if (m) for (int c = 0; c < PIC_COUNT; c++) {
      if (want[c] > 0.98f) continue;
      float lo = 0.6f, hi = 6;
      for (int i = 0; i < 18; i++) { float mid = (lo + hi) / 2; if (covered(lv[m], w, m, PATCH[c], mid) < want[c]) lo = mid; else hi = mid; }
      k[c] = (lo + hi) / 2;
    }
    std::vector<float> scale((size_t)w * h, 1.0f);
    for (int c = 0; c < PIC_COUNT; c++) { const Patch& p = PATCH[c]; for (int y = p.y >> m; y < (p.y + p.h) >> m; y++) for (int x = p.x >> m; x < (p.x + p.w) >> m; x++) scale[(size_t)y * w + x] = k[c]; }
    Bytes b((size_t)w * h);
    jobs().each(h / 4, [&](int by) {
      for (int bx = 0; bx < w / 4; bx++) {
        u8 q[16][4];
        for (int i = 0; i < 16; i++) {
          size_t at = (size_t)(by * 4 + i / 4) * w + bx * 4 + i % 4;
          const T& s = lv[m][at];
          for (int c = 0; c < 3; c++) q[i][c] = (u8)std::lround(sat(toScr(c == 0 ? s.c.x : c == 1 ? s.c.y : s.c.z)) * 255);
          q[i][3] = (u8)std::lround(sat(s.a * scale[at]) * 255);
          if (!m) for (int c = 0; c < 3; c++) shown[at * 3 + c] = (u8)(q[i][c] * (s.a) + 200 * (1 - s.a));
        }
        bc7(q, &b[((size_t)by * (w / 4) + bx) * 16]);
      }
    });
    o.raw(b.data(), b.size());
  }
  writeFile(argv[1], o.b.data(), o.b.size());
  if (argc > 2) { FILE* f = std::fopen(argv[2], "wb"); std::fprintf(f, "P6\n%d %d\n255\n", PIC_W, PIC_H); std::fwrite(shown.data(), 1, shown.size(), f); std::fclose(f); }
  std::printf("plants: %d mips, %.1f MB\n", mips, o.b.size() / 1e6);
}

#include "plants.h"
#include "../base/rng.h"

namespace plants {
struct Maker {
  Mesh m;
  Rng r;
  float H;
  Maker(u32 seed, float h) : r(seed), H(h) {}
  static vec2 on(Pic k, vec2 q) { const Patch& p = PATCH[k]; const float in = 0.004f; return {(p.x + (in + q.x * (1 - 2 * in)) * p.w) / PIC_W, (p.y + (1 - (in + q.y * (1 - 2 * in))) * p.h) / PIC_H}; }
  u16 put(vec3 p, vec3 n, vec2 uv, float shade, float sway, float thin) {
    n = normalize(n);
    Vert v{};
    v.pos = p;
    v.n[0] = (i8)std::lround(n.x * 127); v.n[1] = (i8)std::lround(n.y * 127); v.n[2] = (i8)std::lround(n.z * 127); v.n[3] = (i8)std::lround(sat(thin) * 127);
    v.u = (u16)std::lround(sat(uv.x) * 65535); v.v = (u16)std::lround(sat(uv.y) * 65535);
    v.shade = (u8)std::lround(sat(shade) * 255); v.sway = (u8)std::lround(sat(sway) * 255); v.phase = (u8)phase;
    m.v.push_back(v);
    return (u16)(m.v.size() - 1);
  }
  int phase = 0;
  void quad(u16 a, u16 b, u16 c, u16 d) { for (u16 k : {a, b, c, a, c, d}) m.i.push_back(k); }
  // wood: from a to b, so thick at either end; its bark goes up and down the patch, a stretch of it each
  void wood(vec3 a, vec3 b, float ra, float rb, int sides, Pic bark, bool flip, float shadeA, float shadeB) {
    vec3 d = normalize(b - a), t, s;
    basisOf(d, t, s);
    u16 first = (u16)m.v.size();
    for (int e = 0; e < 2; e++) for (int k = 0; k <= sides; k++) {
      float w = TAU * k / sides;
      vec3 n = t * std::cos(w) + s * std::sin(w), p = (e ? b : a) + n * (e ? rb : ra);
      put(p, n, on(bark, {(float)k / sides, (e != 0) != flip ? 1.0f : 0.0f}), e ? shadeB : shadeA, std::pow(sat(p.y / H), 1.6f) * 0.8f, 0);
    }
    for (int k = 0; k < sides; k++) quad((u16)(first + k), (u16)(first + k + 1), (u16)(first + sides + 2 + k), (u16)(first + sides + 1 + k));
  }
  float swayAt(vec3 p) const { return std::pow(sat(p.y / H), 1.4f); }

  void spruce(int far, int kind) {
    const float R = H * (kind == 1 ? 0.185f : kind == 2 ? 0.25f : 0.215f), low = H * (kind == 1 ? 0.17f : 0.115f) + 0.35f;
    const int cuts = far ? 1 : 3, sides = far ? 3 : 6;
    for (int k = 0; k < cuts; k++) { float a = (float)k / cuts, b = (float)(k + 1) / cuts; wood({0, H * a - (k ? 0 : 0.25f), 0}, {0, H * b, 0}, mixf(0.29f, 0.03f, std::pow(a, 0.8f)) * H / 15, mixf(0.29f, 0.03f, std::pow(b, 0.8f)) * H / 15, sides, BARK_SPRUCE, k & 1, 0.75f - 0.35f * a, 0.75f - 0.35f * b); }
    const int rings = far ? 11 : 15, per = 5;
    // (how far a branch reaches at y; the rings of them lie closer together the shorter they are, so that each hangs over the one below it)
    auto reach = [&](float y) { float t = sat((y - low) / (H * 0.985f - low)); return R * std::pow(1 - t, 0.80f) + 0.026f * H * (1 - 0.6f * t); };
    std::vector<float> at(rings);
    float lo = 0.02f, hi = 3;
    for (int i = 0; i < 24; i++) { float c = (lo + hi) / 2, y = low; for (float& q : at) q = y, y += c * reach(std::min(y, H)); if (at.back() > H * 0.955f) hi = c; else lo = c; }
    float turn = r.f() * TAU;
    for (int k = 0; k < rings; k++) {
      const float y = at[k], t = sat((y - low) / (H * 0.985f - low));
      const int n = t > 0.9f ? 3 : per;
      for (int j = 0; j < n; j++) {
        phase = r.i(0, 255);
        const float w = turn + TAU * (j + r.f(-0.16f, 0.16f)) / n, L = reach(y) * r.f(0.86f, 1.12f) * (far ? 1.05f : 1.0f), wide = L * (far ? 1.08f : 1.02f);
        // (they hang; only the topmost stand up)
        const float rise = mixf(far ? -1.08f : -0.86f, 0.1f, smooth(0.90f, 1.0f, t)) + r.f(-0.14f, 0.14f), y0 = y + (k ? r.f(-0.16f, 0.16f) * L : 0) + (far ? 0.48f : 0.34f) * L;
        vec3 o{std::cos(w), 0, std::sin(w)}, s{-o.z, 0, o.x};
        const Pic pic = (j + k) & 1 ? SPRUCE_B : SPRUCE_A;
        const float deep = 0.50f + 0.30f * t;
        // two stretches: down and out, and its end turned up a little
        const int parts = far ? 1 : 2;
        u16 a = 0, b = 0;
        float tilt = r.f(-0.16f, 0.16f);
        for (int q = 0; q <= parts; q++) {
          float e = (float)q / parts;
          vec3 mid = vec3(0, y0, 0) + o * (L * e * 0.94f) + vec3(0, L * (rise * e + (far ? 0.12f : 0.20f) * e * e), 0);
          vec3 n0 = o * 0.80f + vec3(0, 0.55f, 0);
          float sh = mixf(deep * 0.50f, sat(deep + 0.42f), e), sag = -0.10f * wide;
          vec3 l = mid - s * (wide * 0.5f) + vec3(0, -tilt * wide * 0.5f + sag, 0), rr = mid + s * (wide * 0.5f) + vec3(0, tilt * wide * 0.5f + sag, 0);
          u16 c = put(l, n0 - s * 0.5f, on(pic, {e, 0.0f}), sh, swayAt(l) * 0.55f + 0.30f * e, 0.55f), d = put(rr, n0 + s * 0.5f, on(pic, {e, 1.0f}), sh, swayAt(rr) * 0.55f + 0.30f * e, 0.55f);
          if (q) quad(a, c, d, b);
          a = c; b = d;
        }
        if (far) continue;
        // (and the twigs that hang from it: half a spray, its rib along the branch)
        vec3 in = vec3(0, y0 - 0.02f, 0) + o * (0.05f * L), end = vec3(0, y0, 0) + o * (L * 0.90f) + vec3(0, L * (rise * 0.94f + 0.18f), 0), hang = vec3(0, -0.58f * L, 0) + o * (0.10f * L);
        const float side = j & 1 ? 1.0f : -1.0f;
        const vec3 n1 = o * 0.55f + s * (0.75f * side) + vec3(0, 0.15f, 0);
        u16 e0 = put(in, n1, on(pic, {0.0f, 0.52f}), deep * 0.45f, swayAt(in) * 0.5f, 0.5f), e1 = put(end, n1, on(pic, {0.95f, 0.52f}), deep + 0.25f, swayAt(end) * 0.55f + 0.28f, 0.5f), e2 = put(end + hang, n1, on(pic, {0.95f, 0.02f}), deep + 0.05f, swayAt(end) * 0.55f + 0.34f, 0.5f), e3 = put(in + hang, n1, on(pic, {0.0f, 0.02f}), deep * 0.35f, swayAt(in) * 0.5f, 0.5f);
        quad(e0, e1, e2, e3);
      }
      turn += 2.4f;
    }
    // its tip
    { phase = 7; vec3 top{0, H * 1.02f, 0}; for (int k = 0; k < (far ? 1 : 2); k++) { float w = k * 1.57f + 0.4f, z = H * 0.045f; vec3 s{std::cos(w), 0, std::sin(w)}; vec3 foot{0, H * 0.90f, 0}; u16 a = put(foot - s * z, vec3(0, 0.6f, 0) - s, on(SPRUCE_A, {0.25f, 0.05f}), 0.8f, 0.9f, 0.5f), b = put(foot + s * z, vec3(0, 0.6f, 0) + s, on(SPRUCE_A, {0.25f, 0.95f}), 0.8f, 0.9f, 0.5f), c = put(top + s * z * 0.5f, vec3(0, 1, 0) + s, on(SPRUCE_A, {1, 0.8f}), 1, 1, 0.5f), d = put(top - s * z * 0.5f, vec3(0, 1, 0) - s, on(SPRUCE_A, {1, 0.2f}), 1, 1, 0.5f); quad(a, b, c, d); } }
  }

  // one spray of leaves: at p, looking the way n; its foot towards the inside of the crown
  void spray(vec3 p, vec3 n, float size, Pic pic, vec3 mid, float shade, bool crossed) {
    phase = r.i(0, 255);
    n = normalize(n);
    vec3 up = normalize(vec3(0, 1, 0) + r.onBall() * 0.5f), x = normalize(cross(up, n)), y = normalize(cross(n, x));
    for (int k = 0; k < (crossed ? 2 : 1); k++) {
      vec3 X = k ? n : x, face = k ? x : n;
      u16 q[4];
      for (int c = 0; c < 4; c++) {
        float a = c == 1 || c == 2 ? 1.0f : 0.0f, b = c > 1 ? 1.0f : 0.0f;
        vec3 v = p + X * ((a - 0.5f) * size) + y * ((b - 0.42f) * size);
        // (lit as part of a round crown, not as the flat thing it is)
        q[c] = put(v, (v - mid) * (1 / std::max(0.4f, length(v - mid))) + face * 0.18f, on(pic, {k ? 1 - a : a, b}), shade * mixf(0.72f, 1.0f, b), swayAt(v) * 0.6f + 0.22f * b, 0.8f);
      }
      quad(q[0], q[1], q[2], q[3]);
    }
  }
  void broad(int far, int kind) {
    const float R = H * (kind == 4 ? 0.29f : kind == 5 ? 0.33f : 0.35f), fork = H * r.f(0.22f, 0.27f), rad = 0.30f * H / 12;
    const Pic pic = kind == 5 ? LEAF_B : LEAF_A;
    const vec3 mid{0, H * 0.62f, 0};
    const float up = H * 0.375f;
    wood({0, -0.25f, 0}, {r.f(-0.15f, 0.15f), fork, r.f(-0.15f, 0.15f)}, rad * 1.18f, rad * 0.86f, far ? 4 : 7, BARK_BEECH, false, 0.8f, 0.62f);
    const int limbs = far ? 2 : 5;
    float turn = r.f() * TAU;
    for (int k = 0; k < limbs; k++) {
      float w = turn + TAU * (k + r.f(-0.15f, 0.15f)) / limbs, out = R * r.f(0.45f, 0.62f);
      vec3 a{0, fork - 0.12f, 0}, b = vec3(std::cos(w) * out * 0.45f, mixf(fork, H * 0.62f, 0.5f), std::sin(w) * out * 0.45f), c = vec3(std::cos(w) * out, H * r.f(0.62f, 0.76f), std::sin(w) * out);
      if (far) wood(a, c, rad * 0.5f, rad * 0.14f, 3, BARK_BEECH, true, 0.55f, 0.4f);
      else wood(a, b, rad * 0.58f, rad * 0.36f, 4, BARK_BEECH, true, 0.60f, 0.45f), wood(b, c, rad * 0.36f, rad * 0.10f, 4, BARK_BEECH, false, 0.45f, 0.35f);
    }
    const int n = far ? 17 : 44;
    const float size = R * (far ? 1.28f : 0.84f);
    for (int k = 0; k < n; k++) {
      // (evenly over a ball that is flat underneath, the uneven edge of it by chance)
      float y = 1 - 1.72f * (k + 0.5f) / n, w = k * 2.399963f + turn, q = std::sqrt(std::max(0.0f, 1 - y * y));
      vec3 d{std::cos(w) * q, y, std::sin(w) * q};
      float o = r.f(0.62f, 0.98f) * (1 - 0.10f * size / R) * (0.86f + 0.14f * std::sin(w * 3 + kind));
      vec3 p = mid + vec3(d.x * R * o, d.y * up * o, d.z * R * o);
      float shade = sat(0.40f + 0.30f * (d.y + 0.6f) + 0.34f * o);
      spray(p, d + vec3(0, 0.15f, 0) + r.onBall() * 0.45f, size * r.f(0.85f, 1.15f), pic, mid, shade, !far && k % 2 == 0);
    }
    // (what fills the middle of it)
    for (int k = 0; k < (far ? 3 : 7); k++) { float w = turn + k * 2.4f; vec3 d{std::cos(w), r.f(-0.3f, 0.5f), std::sin(w)}; spray(mid + d * (R * 0.36f), d, size * 1.15f, pic, mid, 0.34f, !far); }
  }
  void bush(int far, int kind) {
    const float R = H * (kind == 7 ? 0.62f : 0.78f);
    const vec3 mid{0, H * 0.30f, 0};
    const int n = far ? 3 : 8;
    float turn = r.f() * TAU;
    for (int k = 0; k < n; k++) {
      phase = r.i(0, 255);
      const bool in = far || k < 3;
      const float w = turn + (in ? PI * k / 3 : TAU * k / 5), tall = H * (in ? 1.05f : r.f(0.62f, 0.85f)), wide = (in ? R * 2.05f : R * 1.25f);
      vec3 o{std::cos(w), 0, std::sin(w)}, s{-o.z, 0, o.x}, foot = in ? vec3(0, -0.12f, 0) : o * (R * 0.42f) + vec3(0, -0.12f, 0), lean = in ? vec3(0, tall, 0) : normalize(o * 0.55f + vec3(0, 1, 0)) * tall;
      const Pic pic = kind == 8 && k % 2 ? LEAF_A : BUSH;
      u16 q[4];
      for (int c = 0; c < 4; c++) {
        float a = c == 1 || c == 2 ? 1.0f : 0.0f, b = c > 1 ? 1.0f : 0.0f;
        vec3 v = foot + s * ((a - 0.5f) * wide) + lean * b;
        q[c] = put(v, (v - mid) * vec3(1, 0.8f, 1) + o * (in ? 0.0f : 0.5f) + vec3(0, 0.35f, 0), on(pic, {a, b}), mixf(0.42f, 1.0f, b), 0.15f + 0.45f * b, 0.7f);
      }
      quad(q[0], q[1], q[2], q[3]);
    }
  }
};
static const float HIGH[KINDS] = {15.0f, 18.5f, 11.0f, 12.0f, 14.5f, 11.0f, 1.55f, 2.10f, 1.25f};
Mesh make(int kind, int far) {
  Maker k(kind * 131 + 77, HIGH[kind]);
  if (kind < 3) k.spruce(far, kind); else if (kind < TREES) k.broad(far, kind); else k.bush(far, kind);
  return std::move(k.m);
}
vec2 sizeOf(int kind) {
  const float h = HIGH[kind];
  return {h, kind < 3 ? h * (kind == 1 ? 0.215f : kind == 2 ? 0.285f : 0.245f) : kind < TREES ? h * (kind == 4 ? 0.40f : kind == 5 ? 0.45f : 0.47f) : h * 0.82f};
}
}  // namespace plants

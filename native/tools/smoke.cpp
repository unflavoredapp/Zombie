// Fire and smoke worked out as air really moves, once, here: what a blast does and what a puff of dust does, as sheets of small pictures that
// the game plays back (src/engine/fx.cpp). Every dot holds how the thing takes light from each side, not a colour, so it sits in any light.
//   smoke <out> <burst|puff> [preview.ppm]
// out: 'OGSM' u32 dots across one picture, how many across, how many down, mips; then two sheets, each with its mips, BC7:
//   1 lit from the right, from the left, from above | how much of it there is      2 from below, from the front | how much of it is earth | how hot
#include "../src/base/files.h"
#include "../src/base/rng.h"
#include "bc.h"
#include <chrono>
#include <cstdio>
#include <omp.h>
static int X = 128, Y = 128, Z = 96;
static float H = 0.055f;  // m a cell
static constexpr int P = 192, ACROSS = 8, DOWN = 8;
using Vol = std::vector<float>;
static inline size_t at(int x, int y, int z) { return ((size_t)z * Y + y) * X + x; }
static inline float lerp(float a, float b, float t) { return a + (b - a) * t; }
// between the cells' middles
static inline float look(const Vol& v, float x, float y, float z) {
  x = clampv(x, 0.0f, X - 1.001f); y = clampv(y, 0.0f, Y - 1.001f); z = clampv(z, 0.0f, Z - 1.001f);
  int i = (int)x, j = (int)y, k = (int)z;
  float a = x - i, b = y - j, c = z - k;
  const float* p = &v[at(i, j, k)];
  size_t dy = X, dz = (size_t)X * Y;
  return lerp(lerp(lerp(p[0], p[1], a), lerp(p[dy], p[dy + 1], a), b), lerp(lerp(p[dz], p[dz + 1], a), lerp(p[dz + dy], p[dz + dy + 1], a), b), c);
}
static float hash3(int x, int y, int z, u32 s) { return (hashU32((u32)x * 374761393u + (u32)y * 668265263u + (u32)z * 1274126177u + s * 2246822519u) >> 8) / 16777216.0f; }
static float noise3(float x, float y, float z, u32 s) {
  int i = (int)std::floor(x), j = (int)std::floor(y), k = (int)std::floor(z);
  float a = x - i, b = y - j, c = z - k;
  auto f = [](float t) { return t * t * t * (t * (t * 6 - 15) + 10); };
  a = f(a); b = f(b); c = f(c);
  auto h = [&](int p, int q, int r) { return hash3(i + p, j + q, k + r, s); };
  return lerp(lerp(lerp(h(0, 0, 0), h(1, 0, 0), a), lerp(h(0, 1, 0), h(1, 1, 0), a), b), lerp(lerp(h(0, 0, 1), h(1, 0, 1), a), lerp(h(0, 1, 1), h(1, 1, 1), a), b), c);
}
static float fbm3(float x, float y, float z, int o, u32 s) { float v = 0, a = 1, w = 0; for (int k = 0; k < o; k++) { v += (noise3(x, y, z, s + k * 31) * 2 - 1) * a; w += a; a *= 0.5f; x *= 2.03f; y *= 2.03f; z *= 2.03f; } return v / w; }

struct Air {
  // u v w on the faces before each cell; heat, soot, earth in the middle; push: what swells there
  Vol u, v, w, heat, soot, earth, push, p, a, b;
  bool floor = true, burns = true;
  float lift = 9, weigh = 1.2f, curl = 0.35f, cool = 1.5f, thin = 0.10f, settle = 0;
  Air() { for (Vol* q : {&u, &v, &w, &heat, &soot, &earth, &push, &p, &a, &b}) q->assign((size_t)X * Y * Z, 0); }
  // the wind at a place (cells)
  vec3 wind(float x, float y, float z) const { return {look(u, x + 0.5f, y, z), look(v, x, y + 0.5f, z), look(w, x, y, z + 0.5f)}; }
  template <class F> static void each(F f) {
#pragma omp parallel for schedule(dynamic, 4)
    for (int z = 0; z < Z; z++) for (int y = 0; y < Y; y++) for (int x = 0; x < X; x++) f(x, y, z);
  }
  // carried along: there and back, so that little is blurred (MacCormack), never more than what was round it
  void carry(Vol& q, float dt, vec3 off, bool sharp) {
    float k = dt / H;
    Vol &f = a, &g = b;
    each([&](int x, int y, int z) { vec3 c{x + off.x, y + off.y, z + off.z}, m = c - wind(c.x, c.y, c.z) * (0.5f * k), s = c - wind(m.x, m.y, m.z) * k; f[at(x, y, z)] = look(q, s.x - off.x, s.y - off.y, s.z - off.z); });
    if (!sharp) { q.swap(f); return; }
    each([&](int x, int y, int z) {
      vec3 c{x + off.x, y + off.y, z + off.z}, m = c + wind(c.x, c.y, c.z) * (0.5f * k), s = c + wind(m.x, m.y, m.z) * k;
      float back = look(f, s.x - off.x, s.y - off.y, s.z - off.z);
      size_t i = at(x, y, z);
      g[i] = f[i] + 0.5f * (q[i] - back);
    });
    each([&](int x, int y, int z) {
      vec3 c{x + off.x, y + off.y, z + off.z}, m = c - wind(c.x, c.y, c.z) * (0.5f * k), s = c - wind(m.x, m.y, m.z) * k;
      int i = clampv((int)(s.x - off.x), 0, X - 2), j = clampv((int)(s.y - off.y), 0, Y - 2), l = clampv((int)(s.z - off.z), 0, Z - 2);
      float lo = 1e9f, hi = -1e9f;
      for (int n = 0; n < 8; n++) { float e = q[at(i + (n & 1), j + (n >> 1 & 1), l + (n >> 2))]; lo = std::min(lo, e); hi = std::max(hi, e); }
      size_t o = at(x, y, z);
      if (g[o] < lo || g[o] > hi) g[o] = f[o];
    });
    q.swap(g);
  }
  void walls() {
#pragma omp parallel for
    for (int z = 0; z < Z; z++) for (int x = 0; x < X; x++) if (floor) v[at(x, 0, z)] = 0;
  }
  // nothing piles up anywhere: the pressure that undoes it (over and under relaxation, in two colours)
  void even(float dt, int turns) {
    float k = H / dt;
    Vol& d = a;
    each([&](int x, int y, int z) {
      float r = x + 1 < X ? u[at(x + 1, y, z)] : u[at(x, y, z)], t = y + 1 < Y ? v[at(x, y + 1, z)] : v[at(x, y, z)], f = z + 1 < Z ? w[at(x, y, z + 1)] : w[at(x, y, z)];
      d[at(x, y, z)] = (r - u[at(x, y, z)] + t - v[at(x, y, z)] + f - w[at(x, y, z)]) * k - push[at(x, y, z)] * H * k;
    });
    const size_t dy = X, dz = (size_t)X * Y;
    for (int n = 0; n < turns; n++) for (int c = 0; c < 2; c++) {
#pragma omp parallel for schedule(static)
      for (int z = 0; z < Z; z++) for (int y = 0; y < Y; y++) for (int x = (y + z + c) & 1; x < X; x += 2) {
        size_t i = at(x, y, z);
        float s = (x ? p[i - 1] : 0) + (x + 1 < X ? p[i + 1] : 0) + (y + 1 < Y ? p[i + dy] : 0) + (z ? p[i - dz] : 0) + (z + 1 < Z ? p[i + dz] : 0);
        float m = 6;
        if (y) s += p[i - dy]; else if (floor) m = 5;
        p[i] += 1.72f * ((s - d[i]) / m - p[i]);
      }
    }
    float g = dt / H;
    each([&](int x, int y, int z) {
      size_t i = at(x, y, z);
      u[i] -= g * (p[i] - (x ? p[i - 1] : 0)); w[i] -= g * (p[i] - (z ? p[i - dz] : 0));
      if (y) v[i] -= g * (p[i] - p[i - dy]); else if (!floor) v[i] -= g * p[i];
    });
    walls();
  }
  // the small rolls the cells are too coarse to keep
  void rolls(float dt) {
    static Vol cx, cy, cz, cm;
    for (Vol* q : {&cx, &cy, &cz, &cm}) q->resize(u.size());
    auto mid = [&](int x, int y, int z) { return vec3(u[at(x, y, z)] + (x + 1 < X ? u[at(x + 1, y, z)] : u[at(x, y, z)]), v[at(x, y, z)] + (y + 1 < Y ? v[at(x, y + 1, z)] : v[at(x, y, z)]), w[at(x, y, z)] + (z + 1 < Z ? w[at(x, y, z + 1)] : w[at(x, y, z)])) * 0.5f; };
    each([&](int x, int y, int z) {
      int x0 = std::max(0, x - 1), x1 = std::min(X - 1, x + 1), y0 = std::max(0, y - 1), y1 = std::min(Y - 1, y + 1), z0 = std::max(0, z - 1), z1 = std::min(Z - 1, z + 1);
      vec3 dx = (mid(x1, y, z) - mid(x0, y, z)) * (0.5f / H), dy = (mid(x, y1, z) - mid(x, y0, z)) * (0.5f / H), dz = (mid(x, y, z1) - mid(x, y, z0)) * (0.5f / H);
      vec3 c{dy.z - dz.y, dz.x - dx.z, dx.y - dy.x};
      size_t i = at(x, y, z);
      cx[i] = c.x; cy[i] = c.y; cz[i] = c.z; cm[i] = length(c);
    });
#pragma omp parallel for schedule(dynamic, 4)
    for (int z = 1; z < Z - 1; z++) for (int y = 1; y < Y - 1; y++) for (int x = 1; x < X - 1; x++) {
      size_t i = at(x, y, z), dy = X, dz = (size_t)X * Y;
      float thick = soot[i] + earth[i] + heat[i];
      if (thick < 0.01f) continue;
      vec3 g{cm[i + 1] - cm[i - 1], cm[i + dy] - cm[i - dy], cm[i + dz] - cm[i - dz]};
      float l = length(g);
      if (l < 1e-5f) continue;
      vec3 f = cross(g / l, vec3(cx[i], cy[i], cz[i])) * (curl * H * dt * std::min(1.0f, thick * 4) * 7.2f);
      if (float q = length(f), most = 14 * dt * 7; q > most) f = f * (most / q);
      u[i] += f.x; v[i] += f.y; w[i] += f.z;
    }
  }
  void step(float dt, float drag) {
    // what drives it: heat up, weight down
    each([&](int x, int y, int z) {
      if (!y) return;
      size_t i = at(x, y, z), j = i - X;
      v[i] += dt * ((heat[i] + heat[j]) * 0.5f * lift - (soot[i] + soot[j]) * 0.5f * weigh - (earth[i] + earth[j]) * 0.5f * settle);
    });
    rolls(dt);
    even(dt, 40);
    Vol nu = u, nv = v, nw = w;
    carry(nu, dt, {-0.5f, 0, 0}, true); carry(nv, dt, {0, -0.5f, 0}, true); carry(nw, dt, {0, 0, -0.5f}, true);
    if (burns) carry(heat, dt, {}, true), carry(soot, dt, {}, true);
    carry(earth, dt, {}, true);
    u.swap(nu); v.swap(nv); w.swap(nw);
    float d = std::exp(-drag * dt);
    each([&](int x, int y, int z) {
      size_t i = at(x, y, z);
      // (still air round it all)
      float rim = std::min({x, X - 1 - x, Y - 1 - y, z, Z - 1 - z}) / (0.08f * X), k = d * (rim < 1 ? lerp(0.90f, 1, rim) : 1);
      u[i] = clampv(u[i] * k, -45.0f, 45.0f); v[i] = clampv(v[i] * k, -45.0f, 45.0f); w[i] = clampv(w[i] * k, -45.0f, 45.0f);
      float h = std::max(0.0f, heat[i]);
      // (it cools the faster the hotter it is; what has burnt is soot)
      float c = std::min(h, dt * cool * (0.35f + h * h * 2.2f));
      heat[i] = h - c;
      soot[i] = std::max(0.0f, soot[i] * std::exp(-thin * dt)) + c * 0.55f;
      earth[i] = std::max(0.0f, earth[i] * std::exp(-thin * dt));
      // (out by the sides)
      float e = std::min({x, X - 1 - x, Y - 1 - y, z, Z - 1 - z}) / 5.0f;
      if (e < 1) soot[i] *= lerp(0.8f, 1, e), earth[i] *= lerp(0.8f, 1, e), heat[i] *= lerp(0.8f, 1, e);
    });
    walls();
  }
};

static std::vector<float> A((size_t)P * ACROSS * P * DOWN * 4), B(A.size());
// one picture of it, seen from in front (z towards the eye)
static void shoot(const Air& m, int frame, float dense, float room) {
  static Vol R, L, U, D, F, K;
  for (Vol* q : {&R, &L, &U, &D, &F, &K}) q->resize(m.soot.size());
  float k = dense * H;
#pragma omp parallel for
  for (size_t i = 0; i < K.size(); i++) K[i] = (m.soot[i] + m.earth[i] * 0.8f + m.heat[i] * 0.35f) * k;
  auto thru = [](float s) { return 0.62f * std::exp(-s) + 0.26f * std::exp(-s * 0.35f) + 0.12f * std::exp(-s * 0.1f); };
#pragma omp parallel for
  for (int z = 0; z < Z; z++) {
    for (int y = 0; y < Y; y++) {
      float s = 0;
      for (int x = X - 1; x >= 0; x--) { size_t i = at(x, y, z); R[i] = thru(s + K[i] * 0.5f); s += K[i]; }
      s = 0;
      for (int x = 0; x < X; x++) { size_t i = at(x, y, z); L[i] = thru(s + K[i] * 0.5f); s += K[i]; }
    }
    for (int x = 0; x < X; x++) {
      float s = 0;
      for (int y = Y - 1; y >= 0; y--) { size_t i = at(x, y, z); U[i] = thru(s + K[i] * 0.5f); s += K[i]; }
      s = 0;
      for (int y = 0; y < Y; y++) { size_t i = at(x, y, z); D[i] = thru(s + K[i] * 0.5f); s += K[i]; }
    }
  }
#pragma omp parallel for
  for (int y = 0; y < Y; y++) for (int x = 0; x < X; x++) { float s = 0; for (int z = Z - 1; z >= 0; z--) { size_t i = at(x, y, z); F[i] = thru(s + K[i] * 0.5f); s += K[i]; } }
  int ox = frame % ACROSS * P, oy = frame / ACROSS * P;
#pragma omp parallel for schedule(dynamic, 4)
  for (int py = 0; py < P; py++) for (int px = 0; px < P; px++) {
    float x = (px + 0.5f) / P * X - 0.5f, y = (1 - (py + 0.5f) / P) * Y - 0.5f;
    float t = 1, r[8] = {}, all = 0;
    for (int z = Z - 1; z >= 0 && t > 0.004f; z--) {
      float c = look(K, x, y, z);
      float h = look(m.heat, x, y, z);
      if (h > 0.02f) r[7] += t * std::pow(h, 1.5f) * H * 9;
      if (c < 1e-5f) continue;
      float e = 1 - std::exp(-c), q = t * e;
      const Vol* V[5] = {&R, &L, &U, &D, &F};
      for (int n = 0; n < 5; n++) r[n] += q * look(*V[n], x, y, z);
      float so = look(m.soot, x, y, z), ea = look(m.earth, x, y, z);
      r[5] += q * ea / std::max(1e-5f, so + ea);
      all += q; t *= 1 - e;
    }
    float a = 1 - t;
    // (a rim with nothing in it, so that no picture runs into the next)
    float rim = std::min({px, P - 1 - px, P - 1 - py, py}) / 6.0f;
    a *= sat(rim) * room; r[7] *= sat(rim) * room;
    float n = all > 1e-5f ? 1 / all : 0;
    float *o = &A[((size_t)(oy + py) * P * ACROSS + ox + px) * 4], *g = &B[((size_t)(oy + py) * P * ACROSS + ox + px) * 4];
    o[0] = r[0] * n; o[1] = r[1] * n; o[2] = r[2] * n; o[3] = a;
    g[0] = r[3] * n; g[1] = r[4] * n; g[2] = r[5] * n; g[3] = std::sqrt(std::min(1.0f, r[7] / 4));
  }
}
// where nothing is, the numbers of what is next to it: they are blended, and packed four by four
static void spread(std::vector<float>& a, const std::vector<float>& thick, int w, int h, int chans) {
  std::vector<float> d((size_t)w * h), t = d;
  for (size_t i = 0; i < d.size(); i++) d[i] = thick[i * 4 + 3] > 0.004f;
  for (int n = 0; n < 12; n++) {
    t = d;
    auto s = a;
    for (int y = 0; y < h; y++) for (int x = 0; x < w; x++) {
      size_t i = (size_t)y * w + x;
      if (d[i] > 0) continue;
      float c[3] = {}, m = 0;
      for (auto [p, q] : {std::pair{-1, 0}, {1, 0}, {0, -1}, {0, 1}}) { int X_ = x + p, Y_ = y + q; if (X_ < 0 || Y_ < 0 || X_ >= w || Y_ >= h) continue; size_t j = (size_t)Y_ * w + X_; if (d[j] <= 0) continue; for (int k = 0; k < chans; k++) c[k] += s[j * 4 + k]; m++; }
      if (m > 0) { for (int k = 0; k < chans; k++) a[i * 4 + k] = c[k] / m; t[i] = 1; }
    }
    d = t;
  }
}
int main(int argc, char** argv) {
  if (argc < 3) return 1;
  bool burst = std::string(argv[2]) == "burst";
  auto t0 = std::chrono::steady_clock::now();
  auto secs = [&] { return std::chrono::duration<float>(std::chrono::steady_clock::now() - t0).count(); };
  constexpr int FRAMES = ACROSS * DOWN;
  if (burst) {
    // a charge on the ground: a ball of fire that swells, spikes of earth thrown out of it, the heat rolling up into black smoke
    float fine = argc > 4 ? (float)atof(argv[4]) : 1;
    X = (int)(128 * fine) & ~1; Y = X; Z = (int)(112 * fine) & ~1; H = 7.168f / X;
    Air m;
    m.lift = 21; m.weigh = 0.35f; m.curl = 0.34f; m.cool = 0.85f; m.thin = 0.20f; m.settle = 2.4f;
    Rng r(19);
    struct Jet { vec3 d; float n, len; } jets[22];
    for (auto& j : jets) { float a = r.f() * TAU, e = std::pow(r.f(), 0.7f) * 1.35f + 0.14f; j = {{std::cos(a) * std::cos(e), std::sin(e), std::sin(a) * std::cos(e)}, r.f(0.962f, 0.988f), r.f(0.45f, 1.0f)}; }
    vec3 c{X / 2.0f, 0.22f / H, Z / 2.0f};
    float T = 3.2f, t = 0;
    auto when = [&](int f) { return T * std::pow((f + 0.6f) / FRAMES, 1.75f); };
    for (int f = 0; f < FRAMES; f++) {
      float to = when(f);
      while (t < to - 1e-5f) {
        float dt = std::min(to - t, t < 0.1f ? 1 / 360.0f : t < 0.45f ? 1 / 200.0f : t < 1.2f ? 1 / 100.0f : 1 / 60.0f);
        std::fill(m.push.begin(), m.push.end(), 0.0f);
        if (t < 0.09f) {
          float now = 1 - t / 0.09f;
          Air::each([&](int x, int y, int z) {
            vec3 q{(float)x * H, (float)y * H, (float)z * H}, d = q - c * H;
            float l = length(d);
            if (l > 1.5f) return;
            float n = fbm3(q.x * 2.1f, q.y * 2.1f, q.z * 2.1f, 4, 5);
            size_t i = at(x, y, z);
            float ball = sat((0.72f + n * 0.50f - l) * 6);
            if (ball > 0) { m.push[i] = 52 * now * ball; m.heat[i] = std::max(m.heat[i], ball * (1.15f + n * 0.6f) * (0.55f + 0.45f * now)); }
            // the earth it stands on, thrown out in spikes
            if (l > 0.34f && l < 1.2f) {
              vec3 w = d / l;
              float s = 0;
              for (auto& j : jets) { float e = dot(w, j.d); if (e > j.n) s = std::max(s, sat((e - j.n) / (1 - j.n) * 2.2f) * j.len); }
              if (s > 0) { float k = s * now * 0.8f; m.u[i] = lerp(m.u[i], w.x * 24 * s, k); m.v[i] = lerp(m.v[i], w.y * 24 * s, k); m.w[i] = lerp(m.w[i], w.z * 24 * s, k); if (l > 0.75f) m.earth[i] = std::max(m.earth[i], s * 0.55f); else m.heat[i] = std::max(m.heat[i], s * 0.9f * now); }
            }
            if (q.y < 0.22f && l > 0.7f) m.earth[i] = std::max(m.earth[i], sat((1.3f - l) * 3) * (0.40f + n * 0.8f));
          });
          m.walls();
        }
        m.step(dt, 1.1f);
        t += dt;
      }
      shoot(m, f, 6.5f, 1 - smooth(0.70f, 1.0f, (f + 1.0f) / FRAMES));
      if (f % 8 == 7) std::printf("  %d pictures, %.2f s of it, %.0f s\n", f + 1, t, secs()), std::fflush(stdout);
    }
  } else {
    // two puffs of dust, half the sheet each: one that is thrown up from what was struck, one that only hangs there, swells and rolls
    X = 96; Y = 96; Z = 80; H = 0.02f;
    for (int part = 0; part < 2; part++) {
      Air m;
      m.floor = false; m.burns = false; m.lift = 0; m.weigh = 0; m.curl = part ? 2.4f : 1.8f; m.cool = 0; m.thin = part ? 1.25f : 1.5f; m.settle = part ? -0.15f : 0.35f;
      vec3 c{X / 2.0f, part ? Y / 2.0f : Y * 0.07f, Z / 2.0f};
      auto n = [&](float x, float y, float z, float f, u32 k) { return fbm3(x * f, y * f, z * f, 4, k + part * 9); };
      if (part) Air::each([&](int x, int y, int z) {
        vec3 d = (vec3((float)x, (float)y, (float)z) - c) * H;
        float l = length(d), a = n((float)x, (float)y, (float)z, 0.10f, 60), b_ = n((float)x, (float)y, (float)z, 0.045f, 80);
        size_t i = at(x, y, z);
        m.earth[i] = std::min(1.4f, std::max(0.0f, sat(0.27f + a * 0.17f + b_ * 0.16f - l) * 9) * (0.7f + 0.9f * std::max(0.0f, a + 0.35f)));
        float k = std::exp(-l * l * 7) * 3.4f;
        m.u[i] = n((float)x, (float)y, (float)z, 0.055f, 97) * k; m.v[i] = n((float)x, (float)y, (float)z, 0.055f, 131) * k; m.w[i] = n((float)x, (float)y, (float)z, 0.055f, 163) * k;
      });
      float T = 1.5f, t = 0;
      for (int f = 0; f < FRAMES / 2; f++) {
        float to = T * std::pow((f + 0.3f) / (FRAMES / 2), 1.4f);
        while (t < to - 1e-5f) {
          float dt = std::min(to - t, 1 / 90.0f);
          std::fill(m.push.begin(), m.push.end(), 0.0f);
          if (part) {
            float now = 3.2f * std::exp(-t * 2.2f);
#pragma omp parallel for
            for (size_t i = 0; i < m.push.size(); i++) m.push[i] = now * std::min(1.0f, m.earth[i] * 1.5f);
          } else if (t < 0.34f) {
            // a jet of it, wide and uneven
            float now = 1 - t / 0.34f;
            Air::each([&](int x, int y, int z) {
              vec3 d = (vec3((float)x, (float)y, (float)z) - c) * H;
              if (std::fabs(d.y) > 0.07f) return;
              float l = std::hypot(d.x, d.z), a = n((float)x, (float)y + t * 160, (float)z, 0.16f, 60), q = sat((0.13f + a * 0.07f - l) * 14);
              if (q <= 0) return;
              size_t i = at(x, y, z);
              m.earth[i] = std::max(m.earth[i], q * (0.8f + 0.7f * a) * (0.35f + 0.65f * now));
              m.v[i] = lerp(m.v[i], 6.5f * now * (0.75f + a), q); m.u[i] = lerp(m.u[i], (d.x * 16 + a * 2.4f) * now, q); m.w[i] = lerp(m.w[i], (d.z * 16 - a * 2.0f) * now, q);
            });
          }
          m.step(dt, part ? 0.5f : 0.9f);
          t += dt;
        }
        shoot(m, part * FRAMES / 2 + f, part ? 24 : 30, 1);
      }
      std::printf("  puff %d, %.0f s\n", part + 1, secs());
      std::fflush(stdout);
    }
  }
  int W = P * ACROSS, HH = P * DOWN;
  spread(A, A, W, HH, 3); spread(B, A, W, HH, 3);
  if (argc > 3) {
    // to look at: under a lamp up on the right, by day
    std::vector<u8> o((size_t)W * HH * 3);
    for (size_t i = 0; i < (size_t)W * HH; i++) {
      float *q = &A[i * 4], *g = &B[i * 4], h = g[3] * g[3] * 4;
      vec3 al = mix(vec3(0.05f, 0.048f, 0.045f), vec3(0.42f, 0.33f, 0.24f), burst ? g[2] : 1.0f), li = vec3(1.0f, 0.95f, 0.85f) * (q[0] * 1.2f + q[2] * 1.5f + g[1] * 0.6f) + vec3(0.35f, 0.45f, 0.6f) * ((q[0] + q[1] + q[2] * 2 + g[0] + g[1]) * 0.2f);
      vec3 c = al * li * q[3] + vec3(1.0f, 0.38f, 0.08f) * h * 1.6f + vec3(0.5f, 0.5f, 0.3f) * h * h * 0.6f + vec3(0.30f, 0.42f, 0.55f) * (1 - q[3]);
      for (int k = 0; k < 3; k++) o[i * 3 + k] = (u8)(std::pow(sat(c[k] / (1 + c[k] * 0.25f)), 1 / 2.2f) * 255);
    }
    FILE* f = std::fopen(argv[3], "wb"); std::fprintf(f, "P6\n%d %d\n255\n", W, HH); std::fwrite(o.data(), 1, o.size(), f); std::fclose(f);
  }
  // ---- packed
  Bytes out;
  auto word = [&](u32 v) { out.insert(out.end(), (u8*)&v, (u8*)&v + 4); };
  int mips = 5;
  out.insert(out.end(), {'O', 'G', 'S', 'M'}); word(P); word(ACROSS); word(DOWN); word((u32)mips);
  for (auto* s : {&A, &B}) {
    std::vector<float> cur = *s;
    int w = W, h = HH;
    for (int m = 0; m < mips; m++) {
      std::vector<u8> bc((size_t)(w / 4) * (h / 4) * 16);
#pragma omp parallel for schedule(dynamic, 8)
      for (int y = 0; y < h / 4; y++) for (int x = 0; x < w / 4; x++) {
        u8 px[16][4];
        for (int j = 0; j < 16; j++) for (int k = 0; k < 4; k++) px[j][k] = (u8)std::lround(sat(cur[((size_t)(y * 4 + j / 4) * w + x * 4 + j % 4) * 4 + k]) * 255);
        bc7(px, &bc[((size_t)y * (w / 4) + x) * 16]);
      }
      out.insert(out.end(), bc.begin(), bc.end());
      std::vector<float> n((size_t)(w / 2) * (h / 2) * 4);
      for (int y = 0; y < h / 2; y++) for (int x = 0; x < w / 2; x++) for (int k = 0; k < 4; k++) n[((size_t)y * (w / 2) + x) * 4 + k] = (cur[((size_t)(y * 2) * w + x * 2) * 4 + k] + cur[((size_t)(y * 2) * w + x * 2 + 1) * 4 + k] + cur[((size_t)(y * 2 + 1) * w + x * 2) * 4 + k] + cur[((size_t)(y * 2 + 1) * w + x * 2 + 1) * 4 + k]) / 4;
      cur.swap(n); w /= 2; h /= 2;
    }
  }
  writeFile(argv[1], out.data(), out.size());
  std::printf("%s: %.1f MB, %.0f s\n", argv[1], out.size() / 1e6, secs());
}

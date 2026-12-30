// What the surfaces are painted with (tools/surfaces.cpp): pictures of numbers that wrap round, noise that tiles, and the filters between.
#pragma once
#include "../src/base/vec.h"
#include "../src/base/rng.h"
#include "../src/base/jobs.h"

constexpr int N = 1024;

inline u32 mix32(int x, int y, u32 s) {
  u32 h = (u32)x * 374761393u + (u32)y * 668265263u + s * 2246822519u;
  h = (h ^ (h >> 13)) * 1274126177u;
  h ^= h >> 16;
  h *= 2654435761u;
  return h ^ (h >> 15);
}
inline float hash01(int x, int y, u32 s) { return (mix32(x, y, s) >> 8) * (1.0f / 16777216.0f); }
inline int wrap(int a, int p) { a %= p; return a < 0 ? a + p : a; }

// gradient noise, -1..1 or so, that comes round again every px by py cells of the unit square
inline float grad2(float u, float v, int px, int py, u32 seed) {
  float x = u * px, y = v * py;
  int ix = (int)std::floor(x), iy = (int)std::floor(y);
  float fx = x - ix, fy = y - iy;
  auto g = [&](int i, int j) {
    float a = hash01(wrap(ix + i, px), wrap(iy + j, py), seed) * TAU;
    return std::cos(a) * (fx - i) + std::sin(a) * (fy - j);
  };
  auto f = [](float t) { return t * t * t * (t * (t * 6 - 15) + 10); };
  float a = f(fx), b = f(fy);
  return mixf(mixf(g(0, 0), g(1, 0), a), mixf(g(0, 1), g(1, 1), a), b) * 1.5f;
}
inline float fbm(float u, float v, int px, int py, int oct, float gain, u32 seed) {
  float s = 0, a = 1, w = 0;
  for (int o = 0; o < oct; o++) {
    s += grad2(u, v, px << o, py << o, seed + o * 101) * a;
    w += a;
    a *= gain;
  }
  return s / w;
}
inline float fbm(float u, float v, int p, int oct = 5, float gain = 0.5f, u32 seed = 0) { return fbm(u, v, p, p, oct, gain, seed); }
inline float ridged(float u, float v, int p, int oct, float gain, u32 seed) {
  float s = 0, a = 1, w = 0;
  for (int o = 0; o < oct; o++) {
    float q = 1 - std::fabs(grad2(u, v, p << o, p << o, seed + o * 71)) * 1.6f;
    s += q * q * a; w += a; a *= gain;
  }
  return s / w;
}
// cells round scattered points: how far the nearest point is, how far the border of its cell is, and which it is (in cell units)
struct Cell { float d, edge; u32 id; float x, y; };
inline Cell cells(float u, float v, int px, int py, u32 seed, float jitter = 0.9f) {
  float x = u * px, y = v * py;
  int ix = (int)std::floor(x), iy = (int)std::floor(y);
  Cell c{1e9f, 1e9f, 0, 0, 0};
  int bi = 0, bj = 0;
  vec2 br;
  auto at = [&](int i, int j) {
    int a = wrap(ix + i, px), b = wrap(iy + j, py);
    return vec2(ix + i + 0.5f + (hash01(a, b, seed) - 0.5f) * jitter - x, iy + j + 0.5f + (hash01(a, b, seed + 17) - 0.5f) * jitter - y);
  };
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 r = at(i, j);
    float d = dot(r, r);
    if (d < c.d) { c.d = d; br = r; bi = i; bj = j; }
  }
  c.id = mix32(wrap(ix + bi, px), wrap(iy + bj, py), seed + 31);
  c.x = br.x; c.y = br.y;
  c.d = std::sqrt(c.d);
  for (int j = -2; j <= 2; j++) for (int i = -2; i <= 2; i++) {
    if (i == bi && j == bj) continue;
    vec2 r = at(i, j), q = r - br;
    float l = length(q);
    if (l > 1e-4f) c.edge = std::min(c.edge, dot((r + br) * 0.5f, q / l));
  }
  return c;
}
inline float idf(u32 id, u32 k = 0) { return (mix32((int)id, (int)k, 991) >> 8) * (1.0f / 16777216.0f); }

struct Img {
  std::vector<float> v;
  Img(float f = 0) : v((size_t)N * N, f) {}
  float& at(int x, int y) { return v[(size_t)wrap(y, N) * N + wrap(x, N)]; }
  float at(int x, int y) const { return v[(size_t)wrap(y, N) * N + wrap(x, N)]; }
  float* row(int y) { return &v[(size_t)y * N]; }
  const float* row(int y) const { return &v[(size_t)y * N]; }
};
template <class F> void paint(F f) {
  jobs().each(N, [&](int y) { for (int x = 0; x < N; x++) f(x, y, (x + 0.5f) / N, (y + 0.5f) / N); }, 16);
}
template <class F> Img make(F f) {
  Img o;
  paint([&](int x, int y, float u, float v) { o.row(y)[x] = f(u, v); });
  return o;
}
// blurred over r pixels (three boxes: near enough a bell), round the edges
inline Img blur(const Img& a, float r) {
  int w = std::max(1, (int)std::lround(r));
  Img b = a, c;
  for (int pass = 0; pass < 3; pass++) {
    jobs().each(N, [&](int y) {
      const float* s = b.row(y);
      float* d = c.row(y);
      double t = 0;
      for (int k = -w; k <= w; k++) t += s[wrap(k, N)];
      for (int x = 0; x < N; x++) { d[x] = (float)(t / (2 * w + 1)); t += s[wrap(x + w + 1, N)] - s[wrap(x - w, N)]; }
    }, 16);
    jobs().each(N, [&](int x) {
      double t = 0;
      for (int k = -w; k <= w; k++) t += c.at(x, k);
      for (int y = 0; y < N; y++) { b.row(y)[x] = (float)(t / (2 * w + 1)); t += c.at(x, y + w + 1) - c.at(x, y - w); }
    }, 16);
  }
  return b;
}
// thin marks drawn across it: n of them, l long (of the whole), w pixels wide, each at its own angle about `dir` (more or less by `spread`)
inline Img scratches(int n, float lmin, float lmax, float w, float dir, float spread, u32 seed, float bend = 0.15f) {
  Img o;
  Rng r(seed);
  for (int k = 0; k < n; k++) {
    float x = r.f() * N, y = r.f() * N, a = dir + r.f(-spread, spread), l = r.f(lmin, lmax) * N, s = r.f(0.35f, 1), b = r.f(-bend, bend) / l;
    int steps = (int)(l * 1.5f);
    for (int i = 0; i < steps; i++) {
      float t = (float)i / steps, fade = std::min(1.0f, std::min(t, 1 - t) * 6) * s;
      a += b * 0.66f;
      x += std::cos(a) * 0.66f; y += std::sin(a) * 0.66f;
      int R = (int)std::ceil(w);
      for (int j = -R; j <= R; j++) for (int q = -R; q <= R; q++) {
        float dx = std::floor(x) + q + 0.5f - x, dy = std::floor(y) + j + 0.5f - y, d = std::sqrt(dx * dx + dy * dy), g = sat(1 - d / w) * fade;
        float& p = o.at((int)std::floor(x) + q, (int)std::floor(y) + j);
        p = std::max(p, g);
      }
    }
  }
  return o;
}

// a surface as it is painted: its height in millimetres, its colour (as a screen shows it, 0..1), how rough it is, how much of it is bare metal
struct Surface {
  std::string name;
  float size = 2;  // metres the picture is across
  Img h, r{0.5f}, g{0.5f}, b{0.5f}, rough{0.8f}, metal{0.0f}, alpha{1.0f};
  bool cut = false;  // (alpha: what is not there)
  void set(int x, int y, vec3 c) { r.row(y)[x] = c.x; g.row(y)[x] = c.y; b.row(y)[x] = c.z; }
  vec3 get(int x, int y) const { return {r.row(y)[x], g.row(y)[x], b.row(y)[x]}; }
};
// how far below what is round it (r pixels) each place lies, in millimetres
inline Img hollows(const Img& h, float r) {
  Img b = blur(h, r);
  paint([&](int x, int y, float, float) { b.row(y)[x] -= h.row(y)[x]; });
  return b;
}
inline vec3 rgb(u32 hex) { return {((hex >> 16) & 255) / 255.0f, ((hex >> 8) & 255) / 255.0f, (hex & 255) / 255.0f}; }
inline vec3 lift(vec3 c, float k) { return {sat(c.x * k), sat(c.y * k), sat(c.z * k)}; }

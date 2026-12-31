// Triangles one can look along rays at: for how much light the hollows of a thing get (tools/kit.cpp), and for looking at it without the game (tools/kitview.cpp).
#pragma once
#include "../src/base/vec.h"
#include "../src/base/rng.h"
#include "../src/base/jobs.h"
#include <algorithm>

struct Tri { vec3 a, b, c; u32 id = 0; };
struct Hit { float t = 1e9f, u = 0, v = 0; int tri = -1; };
class Bvh {
 public:
  std::vector<Tri> t;
  void build() {
    order.resize(t.size());
    for (u32 k = 0; k < t.size(); k++) order[k] = k;
    nodes.clear(); nodes.reserve(t.size() * 2 + 2);
    if (!t.empty()) split(0, (u32)t.size());
  }
  // the nearest along o + d * t, nearer than far_ (any: the first that is found will do)
  bool ray(vec3 o, vec3 d, float far_, Hit& h, bool any = false) const {
    if (nodes.empty()) return false;
    h.t = far_; h.tri = -1;
    const vec3 inv{1 / (std::fabs(d.x) < 1e-12f ? 1e-12f : d.x), 1 / (std::fabs(d.y) < 1e-12f ? 1e-12f : d.y), 1 / (std::fabs(d.z) < 1e-12f ? 1e-12f : d.z)};
    u32 st[64];
    int n = 0;
    st[n++] = 0;
    while (n) {
      const Node& q = nodes[st[--n]];
      const vec3 a = (q.lo - o) * inv, b = (q.hi - o) * inv, lo = vmin(a, b), hi = vmax(a, b);
      const float t0 = std::max(maxOf(lo), 0.0f), t1 = std::min(minOf(hi), h.t);
      if (t0 > t1) continue;
      if (q.n) {
        for (u32 k = q.at; k < q.at + q.n; k++) {
          const Tri& r = t[order[k]];
          const vec3 e1 = r.b - r.a, e2 = r.c - r.a, p = cross(d, e2);
          const float det = dot(e1, p);
          if (std::fabs(det) < 1e-18f) continue;
          const float iv = 1 / det;
          const vec3 s = o - r.a;
          const float u = dot(s, p) * iv;
          if (u < 0 || u > 1) continue;
          const vec3 w = cross(s, e1);
          const float v = dot(d, w) * iv;
          if (v < 0 || u + v > 1) continue;
          const float tt = dot(e2, w) * iv;
          if (tt > 1e-7f && tt < h.t) { h.t = tt; h.u = u; h.v = v; h.tri = (int)order[k]; if (any) return true; }
        }
      } else { st[n++] = q.at; st[n++] = q.at2; }
    }
    return h.tri >= 0;
  }

 private:
  struct Node { vec3 lo, hi; u32 at = 0, at2 = 0, n = 0; };
  std::vector<Node> nodes;
  std::vector<u32> order;
  u32 split(u32 a, u32 b) {
    const u32 me = (u32)nodes.size();
    nodes.push_back({});
    vec3 lo(1e9f), hi(-1e9f), cl(1e9f), ch(-1e9f);
    for (u32 k = a; k < b; k++) { const Tri& q = t[order[k]]; for (vec3 p : {q.a, q.b, q.c}) lo = vmin(lo, p), hi = vmax(hi, p); const vec3 m = (q.a + q.b + q.c) / 3; cl = vmin(cl, m); ch = vmax(ch, m); }
    nodes[me].lo = lo - vec3(1e-6f); nodes[me].hi = hi + vec3(1e-6f);
    if (b - a <= 4) { nodes[me].at = a; nodes[me].n = b - a; return me; }
    const vec3 e = ch - cl;
    const int ax = e.x > e.y && e.x > e.z ? 0 : e.y > e.z ? 1 : 2;
    const u32 m = (a + b) / 2;
    std::nth_element(order.begin() + a, order.begin() + m, order.begin() + b, [&](u32 p, u32 q) { const Tri &x = t[p], &y = t[q]; return x.a[ax] + x.b[ax] + x.c[ax] < y.a[ax] + y.b[ax] + y.c[ax]; });
    const u32 l = split(a, m), r = split(m, b);
    nodes[me].at = l; nodes[me].at2 = r; nodes[me].n = 0;
    return me;
  }
};
// noise in space, about -1..1
inline float hash3(int x, int y, int z, u32 s) {
  u32 h = (u32)x * 374761393u + (u32)y * 668265263u + (u32)z * 2147483647u + s * 2246822519u;
  h = (h ^ (h >> 13)) * 1274126177u; h ^= h >> 16; h *= 2654435761u; h ^= h >> 15;
  return (h >> 8) * (1.0f / 16777216.0f);
}
inline float noise3(vec3 p, u32 s = 0) {
  const int x = (int)std::floor(p.x), y = (int)std::floor(p.y), z = (int)std::floor(p.z);
  const vec3 f = p - vec3((float)x, (float)y, (float)z);
  auto fade = [](float t) { return t * t * t * (t * (t * 6 - 15) + 10); };
  auto g = [&](int i, int j, int k) {
    const float a = hash3(x + i, y + j, z + k, s) * TAU, c = hash3(x + i, y + j, z + k, s + 77) * 2 - 1, r = std::sqrt(std::max(0.0f, 1 - c * c));
    return r * std::cos(a) * (f.x - i) + r * std::sin(a) * (f.y - j) + c * (f.z - k);
  };
  const float a = fade(f.x), b = fade(f.y), c = fade(f.z);
  return 1.55f * mixf(mixf(mixf(g(0, 0, 0), g(1, 0, 0), a), mixf(g(0, 1, 0), g(1, 1, 0), a), b), mixf(mixf(g(0, 0, 1), g(1, 0, 1), a), mixf(g(0, 1, 1), g(1, 1, 1), a), b), c);
}
inline float fbm3(vec3 p, u32 s = 0, int oct = 4, float gain = 0.5f) {
  float o = 0, a = 1, w = 0;
  for (int k = 0; k < oct; k++) { o += noise3(p, s + k * 31) * a; w += a; a *= gain; p = p * 2.03f + vec3(3.1f, 1.7f, 5.3f); }
  return o / w;
}
inline float ridge3(vec3 p, u32 s = 0, int oct = 3) {
  float o = 0, a = 1, w = 0;
  for (int k = 0; k < oct; k++) { const float r = 1 - std::fabs(noise3(p, s + k * 31)) * 1.7f; o += sat(r) * sat(r) * a; w += a; a *= 0.5f; p = p * 2.03f + vec3(3.1f, 1.7f, 5.3f); }
  return o / w;
}

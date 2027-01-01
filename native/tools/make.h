// How large things are made here from nothing (tools/craft.cpp): shapes in metres, each painted dot by dot, its place on a sheet painted for the whole of it, how much
// light its hollows get, and the same again with less to it for further off.
//   A thing is put together by a function that is run once for each fineness: whatever it makes comes in the same order every time, so what is made coarser finds its
//   place on the sheet by its number.
#pragma once
#include "bc.h"
#include "see.h"
#include "../src/base/files.h"
#include "../src/engine/meshes.h"
#include "../src/world/surfaces.h"
#include <array>
#include <cstdio>
#include <functional>
#include <map>
#include <memory>
#include <string>

inline float toLin(float c) { return c <= 0.04045f ? c / 12.92f : std::pow((c + 0.055f) / 1.055f, 2.4f); }
inline float toScr(float c) { return c <= 0.0031308f ? c * 12.92f : 1.055f * std::pow(c, 1 / 2.4f) - 0.055f; }
inline vec3 hex(u32 h) { return {toLin(((h >> 16) & 255) / 255.0f), toLin(((h >> 8) & 255) / 255.0f), toLin((h & 255) / 255.0f)}; }

// ---------------------------------------------------------------- the print (tools/craft.mjs draws it)
struct Print { float w = 0, h = 0; int nx = 0, ny = 0; std::vector<u8> px; };
inline std::map<std::string, Print> prints;
// at x, y metres from its upper left (nothing outside it): its colour, and how much of it is there. fine: how large a dot of the sheet is there (m)
inline vec4 printAt(const Print& p, float x, float y, float fine) {
  if (p.px.empty() || x < -fine || y < -fine || x >= p.w + fine || y >= p.h + fine) return {};
  const float dot_ = std::max(1.0f, fine * p.nx / p.w), fx = x / p.w * p.nx - 0.5f, fy = y / p.h * p.ny - 0.5f;
  const int r = (int)std::ceil(dot_);
  vec4 o;
  float a = 0;
  for (int j = -r; j <= r + 1; j++) for (int i = -r; i <= r + 1; i++) {
    const int ix = (int)std::floor(fx) + i, iy = (int)std::floor(fy) + j;
    const float k = std::max(0.0f, dot_ - std::fabs(ix - fx)) * std::max(0.0f, dot_ - std::fabs(iy - fy));
    if (k <= 0) continue;
    a += k;
    if (ix < 0 || iy < 0 || ix >= p.nx || iy >= p.ny) continue;
    const u8* q = &p.px[((size_t)iy * p.nx + ix) * 4];
    const float al = q[3] / 255.0f;
    o = o + vec4(toLin(q[0] / 255.0f) * al, toLin(q[1] / 255.0f) * al, toLin(q[2] / 255.0f) * al, al) * k;
  }
  if (a <= 0) return {};
  o = o * (1 / a);
  return o.w > 1e-4f ? vec4(o.xyz() / o.w, o.w) : vec4();
}

// ---------------------------------------------------------------- what is made
struct Dot { vec3 p, n; vec2 at; float e = 0, ao = 1, fine = 0.004f; };                 // where, which way, where on its own sheet (m), how much of an edge it is, how open; how large a dot is
struct Look { vec3 c{0.5f, 0.5f, 0.5f}; float rough = 0.6f, metal = 0, h = 0, coat = 0, pat = 0; };   // (h: how far it stands out, mm; coat: how much of it is the paint of whoever's it is, pat: which of its three)
using Paint = std::function<Look(const Dot&)>;
struct KV { vec3 p, n; vec2 at; float e = 0; };
enum PartKind : u8 { PK_SOLID, PK_GLASS };
struct Part {
  std::vector<KV> v;
  std::vector<u32> i;
  float w = 0, h = 0, fine = 1;
  Paint paint;
  std::vector<std::array<u8, 4>> joint, weight;   // (none: all of it goes with `bone`)
  u8 stuff = 0;                                   // what it is to the light: 0 hard, 1 cloth, 2 skin
  int bone = 0, as = -1, group = 0;        // as: painted as that other one is; group: light and shade among those of the same one only (0: all that stands together)
  u8 kind = PK_SOLID, glow = 0, lods = 255;
  bool keep = false, turned = false;       // keep: never left out for being small; turned: it lies on its side on the sheet
  int x = 0, y = 0, pw = 0, ph = 0;
  float dens = 0;
  vec2 dot(vec2 a) const { return turned ? vec2(a.y, a.x) * dens : a * dens; }
};
inline float seedOf(int k) { return hash3(k, 17, 5, 91); }

// a line through all of them, with no more corners than it takes to stay that near to it. Which of them are left
inline std::vector<int> fewer(const std::vector<vec3>& l, float near_, bool round_ = false) {
  std::vector<char> on(l.size(), 0);
  const int n = (int)l.size();
  if (n <= (round_ ? 3 : 2) || near_ <= 0) { std::vector<int> o(n); for (int k = 0; k < n; k++) o[k] = k; return o; }
  std::function<void(int, int)> go = [&](int a, int b) {
    if (b - a < 2) return;
    const vec3 A = l[a % n], B = l[b % n], d = B - A;
    const float dd = length2(d);
    float worst = near_;
    int at = -1;
    for (int k = a + 1; k < b; k++) { const vec3 q = l[k % n] - A; const float t = dd > 1e-12f ? clampv(dot(q, d) / dd, 0.0f, 1.0f) : 0, e = length(q - d * t); if (e > worst) worst = e, at = k; }
    if (at < 0) return;
    on[at % n] = 1; go(a, at); go(at, b);
  };
  if (round_) {
    int far_ = 0; float best = -1;
    for (int k = 1; k < n; k++) if (dist(l[k], l[0]) > best) best = dist(l[k], l[0]), far_ = k;
    on[0] = on[far_] = 1; go(0, far_); go(far_, n);
  } else { on[0] = on[n - 1] = 1; go(0, n - 1); }
  std::vector<int> o;
  for (int k = 0; k < n; k++) if (on[k]) o.push_back(k);
  if (round_ && o.size() < 3) { o.clear(); for (int k = 0; k < n; k++) o.push_back(k); }
  return o;
}

struct Make {
  std::vector<Part> parts;
  mat4 at;                                 // whatever is made is put there
  int bone = 0, lod = 0;
  u8 kind = PK_SOLID, glow = 0, lods = 255;
  float fine = 1;
  bool keep = false, hard = false;         // hard: its edges stay sharp (there are a great many of it)
  float unit = 1;                          // how long one of what the next shapes are told in is, of what the whole is told in (with `at` scaled alike)
  float tight = 0;                         // how far from a corner it still counts as one (0: as far as it is to the next)
  int group = 0;
  std::vector<int> hidden, poor;           // of the next body with flat sides: those that nobody ever sees (they are left out), and those hardly anybody does

  int seg(int n, int least = 5) const { return lod == 0 ? n : std::max(std::min(n, least), lod == 1 ? (n + 1) / 2 : lod == 2 ? (n + 2) / 3 : (n + 4) / 6); }
  float slack() const { return lod == 0 ? 0 : lod == 1 ? 0.006f : lod == 2 ? 0.020f : 0.060f; }
  int mark() const { return (int)parts.size(); }
  Part& part(float w, float h, Paint p, float f = 1) {
    parts.push_back({});
    Part& q = parts.back();
    q.w = w * unit; q.h = h * unit; q.paint = std::move(p); q.fine = f * fine; q.bone = bone; q.kind = kind; q.glow = glow; q.lods = lods; q.keep = keep; q.group = group;
    return q;
  }
  u32 put(Part& q, vec3 p, vec3 n, vec2 a, float e = 0) { q.v.push_back({point(at, p), normalize(dirOf(at, n)), a * unit, e}); return (u32)q.v.size() - 1; }
  // (which way round it goes: by which way its corners look)
  static void tri(Part& q, u32 a, u32 b, u32 c) {
    const vec3 n = cross(q.v[b].p - q.v[a].p, q.v[c].p - q.v[a].p);
    if (length2(n) < 1e-16f) return;
    if (dot(n, q.v[a].n + q.v[b].n + q.v[c].n) < 0) std::swap(b, c);
    q.i.push_back(a); q.i.push_back(b); q.i.push_back(c);
  }
  static void quad(Part& q, u32 a, u32 b, u32 c, u32 d) {
    // (cut the shorter way across)
    if (dist(q.v[a].p, q.v[c].p) <= dist(q.v[b].p, q.v[d].p)) { tri(q, a, b, c); tri(q, a, c, d); } else { tri(q, a, b, d); tri(q, b, c, d); }
  }
  // all that was made from a to b once more, somewhere else (m: in the space of the whole thing), on another bone; painted alike
  void again(int a, int b, const mat4& m, int bone_ = -1) {
    for (int k = a; k < b; k++) {
      Part q = parts[k];
      q.as = parts[k].as >= 0 ? parts[k].as : k;
      q.paint = {};
      if (bone_ >= 0) q.bone = bone_;
      for (auto& v : q.v) v.p = point(m, v.p), v.n = normalize(dirOf(m, v.n));
      if (dot(cross(m.col(0), m.col(1)), m.col(2)) < 0) for (size_t t = 0; t + 2 < q.i.size(); t += 3) std::swap(q.i[t + 1], q.i[t + 2]);
      parts.push_back(std::move(q));
    }
  }
  void mirror(int a, int b, int bone_ = -1) { again(a, b, scaling({-1, 1, 1}), bone_); }
  void mirror(int a) { mirror(a, mark()); }

  // ---- turned about an axis from o along d: how far along, how wide there
  void lathe(vec3 o, vec3 d, const std::vector<vec2>& l0, int n, Paint paint, float f = 1, float from = 0, float round_ = TAU) {
    d = normalize(d);
    const vec3 s = normalize(cross(d, std::fabs(d.y) < 0.8f ? vec3(0, 1, 0) : vec3(1, 0, 0))), u = cross(d, s);
    float R = 0, L = 0;
    std::vector<float> run(l0.size());
    for (auto& q : l0) R = std::max(R, q.y);
    for (size_t k = 1; k < l0.size(); k++) run[k] = L += length(l0[k] - l0[k - 1]);
    std::vector<vec3> flat;
    for (auto& q : l0) flat.push_back({q.x, q.y, 0});
    std::vector<vec2> l; std::vector<float> along;
    for (int k : fewer(flat, slack())) l.push_back(l0[k]), along.push_back(run[k]);
    n = seg(n, 6);
    Part& q = part(round_ * R, L, std::move(paint), f);
    for (size_t k = 0; k + 1 < l.size(); k++) {
      if (length(l[k + 1] - l[k]) < 1e-7f) continue;
      auto way = [&](size_t i) { const vec2 g = normalize(l[i + 1] - l[i]); return vec2(-g.y, g.x); };   // (along, outward)
      const vec2 own = way(k), a = k ? way(k - 1) : own, b = k + 2 < l.size() ? way(k + 1) : own;
      const vec2 na = dot(a, own) > 0.72f ? normalize(a + own) : own, nb = dot(b, own) > 0.72f ? normalize(b + own) : own;
      const float ea = dot(a, own) > 0.98f ? 0.0f : dot(a, own) > 0.72f ? 0.6f : 0.9f, eb = dot(b, own) > 0.98f ? 0.0f : dot(b, own) > 0.72f ? 0.6f : 0.9f;
      // (from one corner to the next; if that is far, only what is near either counts as an edge)
      struct At { float t, e; vec2 n; };
      std::vector<At> at_{{0, ea, na}};
      const float long_ = length(l[k + 1] - l[k]);
      if (tight > 0 && !lod && long_ > tight * 2.5f) { const float t = tight / long_; if (ea > 0) at_.push_back({t, 0, normalize(mix(na, nb, t))}); if (eb > 0) at_.push_back({1 - t, 0, normalize(mix(na, nb, 1 - t))}); }
      at_.push_back({1, eb, nb});
      const u32 base = (u32)q.v.size();
      const int m = (int)at_.size();
      for (int i = 0; i <= n; i++) {
        const float w = from + round_ * i / n;
        const vec3 r = s * std::cos(w) + u * std::sin(w);
        for (auto& a_ : at_) { const vec2 p = mix(l[k], l[k + 1], a_.t); put(q, o + d * p.x + r * p.y, r * a_.n.y + d * a_.n.x, {round_ * R * i / n, mixf(along[k], along[k + 1], a_.t)}, a_.e); }
      }
      for (int i = 0; i < n; i++) for (int j = 0; j + 1 < m; j++) { const u32 c = base + i * m + j; quad(q, c, c + 1, c + m + 1, c + m); }
    }
  }
  // ---- round a line: r says how thick it is along it (0..1)
  void tube(const std::vector<vec3>& l0, const std::function<float(float)>& r, int n, Paint paint, float f = 1, bool capped = true, float squash = 1) {
    float L = 0, R = 0;
    std::vector<float> run(l0.size());
    for (size_t k = 1; k < l0.size(); k++) run[k] = L += dist(l0[k], l0[k - 1]);
    for (size_t k = 0; k < l0.size(); k++) R = std::max(R, r(run[k] / L));
    std::vector<vec3> l; std::vector<float> along;
    for (int k : fewer(l0, slack())) l.push_back(l0[k]), along.push_back(run[k]);
    n = seg(n, R < 0.02f ? 3 : 4);
    Part& q = part(TAU * R, L, std::move(paint), f);
    vec3 side = normalize(cross(l[1] - l[0], std::fabs(normalize(l[1] - l[0]).y) < 0.8f ? vec3(0, 1, 0) : vec3(1, 0, 0)));
    for (size_t k = 0; k < l.size(); k++) {
      const vec3 d = normalize(l[std::min(k + 1, l.size() - 1)] - l[k ? k - 1 : 0]);
      side = normalize(side - d * dot(side, d));
      const vec3 up = cross(d, side);
      const float rr = r(along[k] / L);
      for (int i = 0; i <= n; i++) { const float w = TAU * i / n; const vec3 o = side * std::cos(w) + up * (std::sin(w) * squash); put(q, l[k] + o * rr, normalize(side * std::cos(w) + up * (std::sin(w) / squash)), {TAU * R * i / n, along[k]}, 0.25f); }
    }
    for (u32 k = 0; k + 1 < l.size(); k++) for (int i = 0; i < n; i++) { const u32 a = k * (n + 1) + i; quad(q, a, a + n + 1, a + n + 2, a + 1); }
    if (capped) for (int e = 0; e < 2; e++) {
      const size_t k = e ? l.size() - 1 : 0;
      const vec3 d = normalize(e ? l[k] - l[k - 1] : l[0] - l[1]);
      const u32 c = put(q, l[k], d, {0, along[k]}, 0.5f);
      const u32 ring = (u32)q.v.size();
      for (int i = 0; i <= n; i++) { const vec3 p = q.v[k * (n + 1) + i].p; q.v.push_back({p, normalize(dirOf(at, d)), vec2(TAU * R * i / n, along[k]) * unit, 0.8f}); }
      for (int i = 0; i < n; i++) tri(q, c, ring + i, ring + i + 1);
    }
  }
  void tube(const std::vector<vec3>& l, float r, int n, Paint paint, float f = 1, bool capped = true) { tube(l, [r](float) { return r; }, n, std::move(paint), f, capped); }
  void rod(vec3 a, vec3 b, float r, int n, Paint paint, float f = 1) { tube({a, b}, r, n, std::move(paint), f); }

  // ---- a flat outline (seen from +z, counter-clockwise) between z0 and z1, its edges taken off. What each side is painted with (none: that side is not there)
  void plate(std::vector<vec2> l, float z0, float z1, float off, Paint face, Paint wall, Paint back, float f = 1, float rim = 0) {
    { float area = 0; for (size_t k = 0; k < l.size(); k++) area += cross(l[k], l[(k + 1) % l.size()]); if (area < 0) std::reverse(l.begin(), l.end()); }
    vec2 lo(1e9f), hi(-1e9f);
    for (auto& q : l) { lo = {std::min(lo.x, q.x), std::min(lo.y, q.y)}; hi = {std::max(hi.x, q.x), std::max(hi.y, q.y)}; }
    std::vector<float> run0(l.size() + 1);
    for (size_t k = 0; k < l.size(); k++) run0[k + 1] = run0[k] + length(l[(k + 1) % l.size()] - l[k]);
    const float all = run0[l.size()];
    std::vector<float> run;
    if (hard) off = 0, rim = 0;
    if (lod) {
      std::vector<vec3> c; for (auto& q : l) c.push_back({q.x, q.y, 0});
      std::vector<vec2> o;
      for (int k : fewer(c, slack(), true)) o.push_back(l[k]), run.push_back(run0[k]);
      run.push_back(all);
      l.swap(o); off = 0; rim = 0;
    } else run = run0;
    const int n = (int)l.size();
    std::vector<vec2> out(n);     // which way each corner looks
    for (int k = 0; k < n; k++) {
      const vec2 a = normalize(l[k] - l[(k + n - 1) % n]), b = normalize(l[(k + 1) % n] - l[k]), na{a.y, -a.x}, nb{b.y, -b.x};
      const vec2 s = normalize(na + nb);
      out[k] = s / std::max(0.35f, dot(s, na));
    }
    auto in = [&](float d) { std::vector<vec2> o(n); for (int k = 0; k < n; k++) o[k] = l[k] - out[k] * d; return o; };
    for (int s = 0; s < 2; s++) {
      Paint& paint = s ? back : face;
      if (!paint) continue;
      const float g = s ? -1.0f : 1.0f, z = s ? z0 : z1;
      Part& q = part(hi.x - lo.x, hi.y - lo.y, paint, f);
      auto on = [&](vec2 p) { return vec2(s ? hi.x - p.x : p.x - lo.x, hi.y - p.y); };
      const std::vector<vec2> r0 = in(off), r1 = in(off + rim);
      const std::vector<u32> t = triangulate(rim > 0 ? r1 : r0);
      for (auto& p : rim > 0 ? r1 : r0) put(q, {p.x, p.y, z}, {0, 0, g}, on(p), 0);
      for (size_t k = 0; k + 2 < t.size(); k += 3) tri(q, t[k], t[k + 1], t[k + 2]);
      if (off <= 0) continue;
      u32 was = (u32)q.v.size();
      for (int k = 0; k <= n; k++) { const vec2 p = r0[k % n]; put(q, {p.x, p.y, z}, {0, 0, g}, on(p), rim > 0 ? 0.55f : 0.25f); }
      if (rim > 0) for (int k = 0; k < n; k++) quad(q, k, (k + 1) % n, was + k + 1, was + k);
      for (int step = 1; step <= 2; step++) {
        const float a = PI / 4 * step, d = off * (1 - std::sin(a)), h = off * (1 - std::cos(a));
        const std::vector<vec2> r = in(d);
        const u32 now = (u32)q.v.size();
        for (int k = 0; k <= n; k++) { const vec2 p = r[k % n], o = normalize(out[k % n]); put(q, {p.x, p.y, z - g * h}, vec3(o.x * std::sin(a), o.y * std::sin(a), g * std::cos(a)), on(p), step == 1 ? 1.0f : 0.45f); }
        for (int k = 0; k < n; k++) quad(q, was + k, was + k + 1, now + k + 1, now + k);
        was = now;
      }
    }
    if (!wall) return;
    Part& q = part(all, z1 - z0, wall, f);
    const float a = z1 - (face ? off : 0), b = z0 + (back ? off : 0);
    for (int k = 0; k < n; k++) {
      const int k1 = (k + 1) % n;
      const vec2 e = normalize(l[k1] - l[k]), own{e.y, -e.x}, na = normalize(out[k]), nb = normalize(out[k1]);
      const vec2 u = dot(na, own) > 0.90f ? na : own, w = dot(nb, own) > 0.90f ? nb : own;
      const float ea = dot(na, own) > 0.90f ? 0.0f : 0.9f, eb = dot(nb, own) > 0.90f ? 0.0f : 0.9f;
      wallOf(q, l[k], l[k1], u, w, run[k], run[k + 1], ea, eb, a, b, z1);
    }
  }
  // a piece of the wall round an outline: from corner A to corner B, between the heights a and b
  void wallOf(Part& q, vec2 A, vec2 B, vec2 na, vec2 nb, float ra, float rb, float ea, float eb, float a, float b, float z1) {
    struct At { float t, e; };
    std::vector<At> l{{0, ea}};
    const float long_ = length(B - A);
    if (tight > 0 && !lod && long_ > tight * 2.5f) { if (ea > 0) l.push_back({tight / long_, 0}); if (eb > 0) l.push_back({1 - tight / long_, 0}); }
    l.push_back({1, eb});
    u32 was = 0;
    for (size_t i = 0; i < l.size(); i++) {
      const float t = l[i].t;
      const vec2 p = mix(A, B, t), n = normalize(mix(na, nb, t));
      const u32 c = put(q, {p.x, p.y, a}, {n.x, n.y, 0}, {mixf(ra, rb, t), z1 - a}, l[i].e);
      put(q, {p.x, p.y, b}, {n.x, n.y, 0}, {mixf(ra, rb, t), z1 - b}, l[i].e);
      if (i) quad(q, was, was + 1, c + 1, c);
      was = c;
    }
  }
  // ...the same lying in another plane: x along a, y along b, z the way that looks
  void sheet(vec3 o, vec3 a, vec3 b, const std::vector<vec2>& l, float z0, float z1, float off, Paint face, Paint wall, Paint back, float f = 1, float rim = 0) {
    const mat4 was = at;
    mat3 r; r.c[0] = normalize(a); r.c[2] = normalize(cross(r.c[0], b)); r.c[1] = cross(r.c[2], r.c[0]);
    at = was * trs(o, toQuat(r));
    plate(l, z0, z1, off, std::move(face), std::move(wall), std::move(back), f, rim);
    at = was;
  }

  // ---- a body with flat sides, its edges taken off by `off`. Corners of its right half (x >= 0) and its middle; sides by the numbers of their corners, ~k: the one across from k.
  // A side with none of those is made again on the left. Which way round a side is written does not matter
  void solid(const std::vector<vec3>& half, const std::vector<std::vector<int>>& sides, float off, const std::function<Paint(int)>& paint, float f = 1, float rim = 0.028f, bool two = true) {
    std::vector<vec3> V = half;
    const int H = (int)half.size();
    std::vector<int> across(H);
    for (int k = 0; k < H; k++) { across[k] = k; if (two && half[k].x > 1e-5f) across[k] = (int)V.size(), V.push_back({-half[k].x, half[k].y, half[k].z}); }
    struct Side { std::vector<int> v; vec3 n; int of; bool left; std::vector<vec3> in, in1; vec3 u, w, o; vec2 lo, hi; int part = -1; };
    std::vector<Side> S;
    for (int k = 0; k < (int)sides.size(); k++) {
      Side s; s.of = k; s.left = false;
      bool both = !two;
      for (int q : sides[k]) { if (q < 0) both = true; s.v.push_back(q < 0 ? across[~q] : q); }
      S.push_back(s);
      if (both) continue;
      Side m = s; m.left = true;
      for (int& q : m.v) q = across[q];
      std::reverse(m.v.begin(), m.v.end());
      S.push_back(m);
    }
    auto newell = [&](const std::vector<int>& v) { vec3 n; for (size_t k = 0; k < v.size(); k++) n += cross(V[v[k]] - V[v[0]], V[v[(k + 1) % v.size()]] - V[v[0]]); return normalize(n); };
    for (auto& s : S) s.n = newell(s.v);
    // (out of it: a line from there goes through an even number of its sides)
    auto hits = [&](vec3 o, vec3 d) {
      int c = 0;
      for (auto& s : S) for (size_t k = 1; k + 1 < s.v.size(); k++) {
        const vec3 a = V[s.v[0]], e1 = V[s.v[k]] - a, e2 = V[s.v[k + 1]] - a, p = cross(d, e2);
        const float det = dot(e1, p);
        if (std::fabs(det) < 1e-12f) continue;
        const vec3 q = o - a; const float u = dot(q, p) / det; if (u < 0 || u > 1) continue;
        const vec3 w = cross(q, e1); const float v = dot(d, w) / det; if (v < 0 || u + v > 1) continue;
        if (dot(e2, w) / det > 1e-5f) c++;
      }
      return c;
    };
    for (auto& s : S) {
      vec3 mid; for (int q : s.v) mid += V[q]; mid = mid / (float)s.v.size();
      // (its own middle may lie outside it, if it is hollow: the middle of one of its triangles does not)
      const vec3 a = V[s.v[0]], b = V[s.v[1]], c = V[s.v[s.v.size() - 1]], m2 = s.v.size() > 4 ? mix((a + b + c) / 3, a, 0.4f) : s.v.size() == 4 ? (a + b + V[s.v[2]]) / 3 : mid;   // (four corners need not lie in one plane: on the first of its two triangles)
      int votes = 0;
      for (int t = 0; t < 7; t++) { const vec3 d = normalize(s.n + vec3(0.31f * std::sin(t * 2.1f + 0.3f), 0.29f * std::cos(t * 1.7f), 0.33f * std::sin(t * 1.3f + 1.1f)) * (t ? 0.8f : 0.2f)); votes += hits(m2 + s.n * 2e-4f, d) % 2 ? -1 : 1; }
      if (votes < 0) { std::reverse(s.v.begin(), s.v.end()); s.n = -s.n; }
    }
    if (lod || hard) off = 0, rim = 0;
    std::map<std::pair<int, int>, std::vector<int>> edge;
    std::vector<std::vector<int>> atCorner(V.size());
    for (int k = 0; k < (int)S.size(); k++) {
      auto& s = S[k];
      const int n = (int)s.v.size();
      s.u = std::fabs(s.n.y) < 0.96f ? normalize(cross(vec3(0, 1, 0), s.n)) : vec3(1, 0, 0);
      if (std::fabs(s.n.y) >= 0.96f) s.u = normalize(s.u - s.n * dot(s.u, s.n));
      s.w = std::fabs(s.n.y) < 0.96f ? -normalize(cross(s.n, s.u)) : normalize(cross(s.u, vec3(0, s.n.y > 0 ? 1.0f : -1.0f, 0))) * (s.n.y > 0 ? 1.0f : -1.0f);
      if (std::fabs(s.n.y) < 0.96f && s.w.y > 0) s.w = -s.w;
      s.o = V[s.v[0]];
      s.lo = vec2(1e9f); s.hi = vec2(-1e9f);
      std::vector<vec2> l;
      for (int q : s.v) { const vec3 r = V[q] - s.o; const vec2 p{dot(r, s.u), dot(r, s.w)}; l.push_back(p); s.lo = {std::min(s.lo.x, p.x), std::min(s.lo.y, p.y)}; s.hi = {std::max(s.hi.x, p.x), std::max(s.hi.y, p.y)}; }
      float area = 0;
      for (int q = 0; q < n; q++) area += cross(l[q], l[(q + 1) % n]);
      const float g = area < 0 ? -1.0f : 1.0f;
      s.in.resize(n); s.in1.resize(n);
      for (int q = 0; q < n; q++) {
        const vec2 a = normalize(l[q] - l[(q + n - 1) % n]), b = normalize(l[(q + 1) % n] - l[q]), na = vec2(a.y, -a.x) * g, nb = vec2(b.y, -b.x) * g, m = normalize(na + nb), o = m / std::max(0.35f, dot(m, na));
        const float r0 = off, r1 = off + rim;
        s.in[q] = V[s.v[q]] - (s.u * o.x + s.w * o.y) * r0; s.in1[q] = V[s.v[q]] - (s.u * o.x + s.w * o.y) * r1;
        edge[{std::min(s.v[q], s.v[(q + 1) % n]), std::max(s.v[q], s.v[(q + 1) % n])}].push_back(k);
        atCorner[s.v[q]].push_back(k);
      }
    }
    const std::vector<int> none_ = std::move(hidden), little = std::move(poor);
    hidden.clear(); poor.clear();
    auto has = [](const std::vector<int>& l, int k) { return std::find(l.begin(), l.end(), k) != l.end(); };
    auto inAt = [&](int s, int corner) { for (size_t q = 0; q < S[s].v.size(); q++) if (S[s].v[q] == corner) return S[s].in[q]; return V[corner]; };
    std::vector<int> first(sides.size(), -1);
    for (int k = 0; k < (int)S.size(); k++) {
      auto& s = S[k];
      const int n = (int)s.v.size();
      Part& q = part(s.hi.x - s.lo.x, s.hi.y - s.lo.y, s.left ? Paint() : paint(s.of), has(little, s.of) ? f * 0.15f : f);
      if (s.left) q.as = first[s.of]; else first[s.of] = (int)parts.size() - 1;
      if (has(none_, s.of)) continue;
      // (the left one is told as the right one is, or it would be painted the wrong way round)
      auto on = [&](vec3 p) {
        if (s.left) { p.x = -p.x; const Side& r = S[k - 1]; const vec3 d = p - r.o; return vec2(dot(d, r.u) - r.lo.x, dot(d, r.w) - r.lo.y); }
        const vec3 d = p - s.o; return vec2(dot(d, s.u) - s.lo.x, dot(d, s.w) - s.lo.y);
      };
      std::vector<vec2> flat;
      for (int c = 0; c < n; c++) { const vec3 d = (rim > 0 ? s.in1[c] : s.in[c]) - s.o; flat.push_back({dot(d, s.u), dot(d, s.w)}); }
      float area = 0;
      for (int c = 0; c < n; c++) area += cross(flat[c], flat[(c + 1) % n]);
      if (area < 0) for (auto& p : flat) p.x = -p.x;
      const std::vector<u32> t = triangulate(flat);
      for (int c = 0; c < n; c++) { const vec3 p = rim > 0 ? s.in1[c] : s.in[c]; put(q, p, s.n, on(p), 0); }
      for (size_t c = 0; c + 2 < t.size(); c += 3) tri(q, t[c], t[c + 1], t[c + 2]);
      if (off <= 0) continue;
      const u32 r0 = (u32)q.v.size();
      for (int c = 0; c < n; c++) put(q, s.in[c], s.n, on(s.in[c]), 0.55f);
      if (rim > 0) for (int c = 0; c < n; c++) quad(q, c, (c + 1) % n, r0 + (c + 1) % n, r0 + c);
      // ---- the edges: half of each is of this side
      std::vector<u32> ma(n), mb(n), cn(n);
      for (int c = 0; c < n; c++) {
        const int a = s.v[c], b = s.v[(c + 1) % n];
        const auto& of = edge[{std::min(a, b), std::max(a, b)}];
        int o = -1;
        for (int x : of) if (x != k) o = x;
        auto mid = [&](int corner, vec3 own) {
          if (o < 0) return put(q, V[corner], s.n, on(V[corner]), 0.9f);
          const vec3 th = inAt(o, corner), nn = normalize(s.n + S[o].n), m = (own + th) * 0.5f;
          const float bulge = dist(own, th) * 0.2f * (dot(s.n, th - own) < 0 ? 1.0f : -1.0f);
          const vec3 p = m + nn * bulge;
          return put(q, p, nn, on(p), dot(s.n, th - own) < 0 ? 1.0f : 0.2f);
        };
        ma[c] = mid(a, s.in[c]); mb[c] = mid(b, s.in[(c + 1) % n]);
        quad(q, r0 + c, r0 + (c + 1) % n, mb[c], ma[c]);
      }
      for (int c = 0; c < n; c++) {
        const int a = s.v[c];
        vec3 p, nn;
        for (int x : atCorner[a]) p += inAt(x, a), nn += S[x].n;
        p = p / (float)atCorner[a].size(); nn = normalize(nn);
        cn[c] = put(q, p + nn * (off * 0.12f), nn, on(p), 1.0f);
        tri(q, r0 + c, ma[c], cn[c]); tri(q, r0 + c, cn[c], mb[(c + n - 1) % n]);
      }
    }
  }
  void solid(const std::vector<vec3>& half, const std::vector<std::vector<int>>& sides, float off, Paint paint, float f = 1, float rim = 0.028f, bool two = true) { solid(half, sides, off, [&](int) { return paint; }, f, rim, two); }
  // a box: its middle, half its size, how it is turned
  void box(vec3 c, vec3 h, float off, Paint paint, quat q = quat(), float f = 1) {
    const mat4 was = at;
    at = was * trs(c, q);
    std::vector<vec3> v;
    for (int k = 0; k < 8; k++) v.push_back({k & 1 ? h.x : -h.x, k & 2 ? h.y : -h.y, k & 4 ? h.z : -h.z});
    const float least = std::min(h.x, std::min(h.y, h.z));
    solid(v, {{0, 1, 3, 2}, {4, 5, 7, 6}, {0, 1, 5, 4}, {2, 3, 7, 6}, {0, 2, 6, 4}, {1, 3, 7, 5}}, std::min(off, least * 0.45f), paint, f, std::min(0.02f, least * 0.35f), false);
    at = was;
  }
  void boxOf(vec3 lo, vec3 hi, float off, Paint paint, float f = 1) { box((lo + hi) * 0.5f, (hi - lo) * 0.5f, off, std::move(paint), quat(), f); }

  // ---- a skin through whatever f says: u, v 0..1. out: which way it looks (1: cross(du, dv))
  void skin(int nu, int nv, const std::function<vec3(float, float)>& fn, Paint paint, float f = 1, float out = 1, int leastU = 4, int leastV = 3, const std::function<float(float, float)>& edge = {}) {
    nu = lod ? std::max(leastU, seg(nu, leastU)) : nu; nv = lod ? std::max(leastV, seg(nv, leastV)) : nv;
    // (how long it is each way: by a net that is the same for every fineness)
    constexpr int M = 24;
    std::vector<float> U(M + 1), W(M + 1);
    float girth = 0, len = 0;
    std::vector<vec3> net((M + 1) * (M + 1));
    for (int j = 0; j <= M; j++) for (int i = 0; i <= M; i++) net[j * (M + 1) + i] = fn((float)i / M, (float)j / M);
    for (int j = 0; j <= M; j++) { float g = 0; for (int i = 1; i <= M; i++) g += dist(net[j * (M + 1) + i], net[j * (M + 1) + i - 1]); girth = std::max(girth, g); }
    for (int i = 0; i <= M; i++) { float g = 0; for (int j = 1; j <= M; j++) g += dist(net[j * (M + 1) + i], net[(j - 1) * (M + 1) + i]); len = std::max(len, g); }
    // (evenly: how much of it each step takes, on the whole)
    for (int i = 1; i <= M; i++) { float g = 0; for (int j = 0; j <= M; j++) g += dist(net[j * (M + 1) + i], net[j * (M + 1) + i - 1]); U[i] = U[i - 1] + g; }
    for (int j = 1; j <= M; j++) { float g = 0; for (int i = 0; i <= M; i++) g += dist(net[j * (M + 1) + i], net[(j - 1) * (M + 1) + i]); W[j] = W[j - 1] + g; }
    auto look = [&](const std::vector<float>& t, float u) { const float x = u * M; const int k = std::min((int)x, M - 1); return mixf(t[k], t[k + 1], x - k) / std::max(1e-9f, t[M]); };
    Part& q = part(girth, len, std::move(paint), f);
    const float h = 0.0015f;
    for (int j = 0; j <= nv; j++) for (int i = 0; i <= nu; i++) {
      const float u = (float)i / nu, v = (float)j / nv;
      const vec3 p = fn(u, v);
      vec3 du = fn(std::min(1.0f, u + h), v) - fn(std::max(0.0f, u - h), v), dv = fn(u, std::min(1.0f, v + h)) - fn(u, std::max(0.0f, v - h));
      if (length2(du) < 1e-14f) du = fn(std::min(1.0f, u + h), clampv(v + (v < 0.5f ? 0.02f : -0.02f), 0.0f, 1.0f)) - fn(std::max(0.0f, u - h), clampv(v + (v < 0.5f ? 0.02f : -0.02f), 0.0f, 1.0f));
      vec3 n = normalize(cross(du, dv)) * out;
      if (std::fabs(p.x) < 1e-5f && at.m[12] == 0) n = normalize(vec3(0, n.y, n.z));
      put(q, p, n, {look(U, u) * girth, look(W, v) * len}, edge ? edge(u, v) : 0);
    }
    for (int j = 0; j < nv; j++) for (int i = 0; i < nu; i++) { const u32 a = (u32)(j * (nu + 1) + i); quad(q, a, a + 1, a + nu + 2, a + nu + 1); }
  }
  // ...with its lines where one says (us, vs: 0..1; `must`: those that stay however coarse it is), and only the squares `on` says yes to
  void net(const std::vector<float>& us, const std::vector<float>& vs, const std::vector<float>& mustU, const std::vector<float>& mustV, const std::function<vec3(float, float)>& fn, const std::function<bool(float, float)>& on, Paint paint, float f = 1, float out = 1) {
    auto less = [&](const std::vector<float>& l, const std::vector<float>& must) {
      if (!lod) return l;
      std::vector<float> o;
      const size_t every = lod == 1 ? 2 : lod == 2 ? 4 : 8;
      for (size_t k = 0; k < l.size(); k++) { bool m = k == 0 || k + 1 == l.size() || k % every == 0; for (float q : must) m |= std::fabs(q - l[k]) < 1e-5f; if (m) o.push_back(l[k]); }
      return o;
    };
    const std::vector<float> U = less(us, mustU), V = less(vs, mustV);
    // (where on the sheet: by the finest of them, so that all are alike)
    auto lengths = [&](bool u) {
      const auto& l = u ? us : vs; const auto& c = u ? vs : us;
      std::vector<float> o(l.size(), 0.0f);
      for (size_t k = 1; k < l.size(); k++) { float most = 0; for (float q : c) most = std::max(most, dist(u ? fn(l[k], q) : fn(q, l[k]), u ? fn(l[k - 1], q) : fn(q, l[k - 1]))); o[k] = o[k - 1] + most; }
      return o;
    };
    const std::vector<float> LU = lengths(true), LV = lengths(false);
    auto look = [](const std::vector<float>& at, const std::vector<float>& to, float x) { for (size_t k = 1; k < at.size(); k++) if (x <= at[k] + 1e-6f) return mixf(to[k - 1], to[k], (x - at[k - 1]) / std::max(1e-9f, at[k] - at[k - 1])); return to.back(); };
    // (only as much of the sheet as is used)
    float a0 = 1e9f, a1 = -1e9f, b0 = 1e9f, b1 = -1e9f;
    for (size_t j = 0; j + 1 < vs.size(); j++) for (size_t i = 0; i + 1 < us.size(); i++) if (!on || on((us[i] + us[i + 1]) / 2, (vs[j] + vs[j + 1]) / 2)) a0 = std::min(a0, LU[i]), a1 = std::max(a1, LU[i + 1]), b0 = std::min(b0, LV[j]), b1 = std::max(b1, LV[j + 1]);
    if (a1 <= a0) a0 = b0 = 0, a1 = b1 = 0.01f;
    Part& q = part(a1 - a0, b1 - b0, std::move(paint), f);
    std::vector<int> id(U.size() * V.size(), -1);
    const float h = 0.0012f;
    auto corner = [&](size_t i, size_t j) {
      int& k = id[j * U.size() + i];
      if (k >= 0) return (u32)k;
      const float u = U[i], v = V[j];
      const vec3 p = fn(u, v);
      auto du_ = [&](float w) { return fn(std::min(us.back(), u + h), w) - fn(std::max(us.front(), u - h), w); };
      vec3 du = du_(v);
      const vec3 dv = fn(u, std::min(vs.back(), v + h)) - fn(u, std::max(vs.front(), v - h));
      if (length2(du) < 1e-14f) du = du_(v < (vs.front() + vs.back()) / 2 ? v + 0.02f : v - 0.02f);
      vec3 n = normalize(cross(du, dv)) * out;
      if (std::fabs(p.x) < 1e-5f && at.m[12] == 0) n = normalize(vec3(0, n.y, n.z));
      k = (int)put(q, p, n, {look(us, LU, u) - a0, look(vs, LV, v) - b0}, 0);
      return (u32)k;
    };
    for (size_t j = 0; j + 1 < V.size(); j++) for (size_t i = 0; i + 1 < U.size(); i++) if (!on || on((U[i] + U[i + 1]) / 2, (V[j] + V[j + 1]) / 2)) quad(q, corner(i, j), corner(i + 1, j), corner(i + 1, j + 1), corner(i, j + 1));
  }
  // ---- bolts, rivets, whatever there are many of: the first is made by f about the origin (z the way it looks), the others are it again
  void many(const std::vector<std::pair<vec3, vec3>>& l, const std::function<void()>& f) {
    if (l.empty()) return;
    auto on = [](const std::pair<vec3, vec3>& q) { return trs(q.first, fromTo({0, 0, 1}, normalize(q.second))); };
    const mat4 was = at;
    const int a = mark();
    at = was * on(l[0]);
    f();
    at = was;
    const int b = mark();
    const mat4 back = inverse(was * on(l[0]));
    for (size_t k = 1; k < l.size(); k++) again(a, b, was * on(l[k]) * back);
  }
  void bolts(const std::vector<std::pair<vec3, vec3>>& l, float r, Paint paint, int n = 6) {
    many(l, [&] { lathe({0, 0, -r * 0.2f}, {0, 0, 1}, {{0, r}, {r * 0.75f, r}, {r * 0.92f, r * 0.82f}, {r * 0.92f, 0}}, n, paint, 1.5f); });
  }
};
// an outline with its corners rounded: x, y, how round
inline std::vector<vec2> rounded(const std::vector<vec3>& c, int steps = 4) {
  std::vector<vec2> o;
  const int n = (int)c.size();
  for (int k = 0; k < n; k++) {
    const vec2 p{c[k].x, c[k].y}, a{c[(k + n - 1) % n].x, c[(k + n - 1) % n].y}, b{c[(k + 1) % n].x, c[(k + 1) % n].y};
    if (c[k].z <= 0) { o.push_back(p); continue; }
    const vec2 u = normalize(a - p), v = normalize(b - p);
    const float half = std::acos(clampv(dot(u, v), -1.0f, 1.0f)) / 2;
    if (half > PI / 2 - 0.02f) { o.push_back(p); continue; }
    const float d = std::min(c[k].z / std::tan(half), std::min(length(a - p), length(b - p)) * 0.49f), r = d * std::tan(half);
    const vec2 s = p + u * d, e = p + v * d, m = p + normalize(u + v) * (r / std::sin(half));
    const float a0 = std::atan2(s.y - m.y, s.x - m.x), da = std::remainder(std::atan2(e.y - m.y, e.x - m.x) - a0, TAU);
    for (int i = 0; i <= steps; i++) o.push_back(m + vec2(std::cos(a0 + da * i / steps), std::sin(a0 + da * i / steps)) * r);
  }
  return o;
}
inline std::vector<vec2> rect(float x0, float y0, float x1, float y1, float r = 0, int steps = 3) { return r > 0 ? rounded({{x0, y0, r}, {x1, y0, r}, {x1, y1, r}, {x0, y1, r}}, steps) : std::vector<vec2>{{x0, y0}, {x1, y0}, {x1, y1}, {x0, y1}}; }
inline std::vector<vec3> curve(const std::vector<vec3>& c, float step) {   // smoothly through all of them
  std::vector<vec3> o;
  for (size_t k = 0; k + 1 < c.size(); k++) {
    const vec3 a = c[k ? k - 1 : 0], b = c[k], d = c[k + 1], e = c[std::min(k + 2, c.size() - 1)];
    const int n = std::max(1, (int)std::ceil(dist(b, d) / step));
    for (int i = 0; i < n; i++) {
      const float t = (float)i / n, t2 = t * t, t3 = t2 * t;
      o.push_back((b * 2 + (d - a) * t + (a * 2 - b * 5 + d * 4 - e) * t2 + (b * 3 - a - d * 3 + e) * t3) * 0.5f);
    }
  }
  o.push_back(c.back());
  return o;
}
// a value that runs smoothly through what a table says, without going past any of it (x rising)
struct Run {
  std::vector<vec2> k;
  float operator()(float x) const {
    const int n = (int)k.size();
    if (x <= k[0].x) return k[0].y;
    if (x >= k[n - 1].x) return k[n - 1].y;
    int i = 0;
    while (i < n - 2 && x > k[i + 1].x) i++;
    auto sl = [&](int a) { return (k[a + 1].y - k[a].y) / (k[a + 1].x - k[a].x); };
    auto tan_ = [&](int a) {
      if (a == 0) return sl(0);
      if (a == n - 1) return sl(n - 2);
      const float p = sl(a - 1), q = sl(a);
      if (p * q <= 0) return 0.0f;
      const float h0 = k[a].x - k[a - 1].x, h1 = k[a + 1].x - k[a].x, w1 = 2 * h1 + h0, w2 = h1 + 2 * h0;
      return (w1 + w2) / (w1 / p + w2 / q);
    };
    const float h = k[i + 1].x - k[i].x, t = (x - k[i].x) / h, t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * k[i].y + (t3 - 2 * t2 + t) * h * tan_(i) + (-2 * t3 + 3 * t2) * k[i + 1].y + (t3 - t2) * h * tan_(i + 1);
  }
};

// ---------------------------------------------------------------- the sheet: where each part lies on it, what is painted there, how it is written down
struct Texel { vec3 c; float rough = 0.6f, metal = 0, ao = 1; vec3 n{0, 0, 1}; bool on = false; float h = 0, coat = 0, pat = 0; };
constexpr int CB_LINK_ = 32;
struct SheetOf {
  int N = 2048, G = 4;
  std::vector<Texel> px;

  void layOut(std::vector<Part>& parts, const char* name) {
    std::vector<Part*> all;
    for (auto& p : parts) if (p.as < 0 && p.kind == PK_SOLID && !p.i.empty()) { p.turned = p.h * 1.0f > p.w; all.push_back(&p); }
    auto wide = [](const Part* p) { return p->turned ? p->h : p->w; };
    auto high = [](const Part* p) { return p->turned ? p->w : p->h; };
    std::sort(all.begin(), all.end(), [&](const Part* a, const Part* b) { return high(a) * a->fine > high(b) * b->fine; });
    float lo = 1, hi = 40000;
    auto fits = [&](float d, bool keep) {
      struct Shelf { int y, h, x, end; };
      std::vector<Shelf> s;
      int y = G;
      for (Part* p : all) {
        const int w = std::max(4, (int)std::ceil(wide(p) * d * p->fine)) + 1, h = std::max(4, (int)std::ceil(high(p) * d * p->fine)) + 1;
        int on = -1;
        for (int k = 0; k < (int)s.size(); k++) if (s[k].x + w + G <= s[k].end && h <= s[k].h && (on < 0 || s[k].h < s[on].h)) on = k;
        if (on < 0) { if (w + G * 2 > N || y + h + G > N) return false; s.push_back({y, h, G, N}); y += h + G; on = (int)s.size() - 1; }
        const Shelf got = s[on];
        if (keep) p->x = got.x, p->y = got.y, p->pw = w, p->ph = h, p->dens = d * p->fine;
        s[on].x += w + G;
        // (what is left under a low one is a place for others that are lower still)
        if (got.h - h - G > 6) s.push_back({got.y + h + G, got.h - h - G, got.x, got.x + w + G});
      }
      return true;
    };
    for (int k = 0; k < 44; k++) { const float m = (lo + hi) / 2; (fits(m, false) ? lo : hi) = m; }
    fits(lo, true);
    double used = 0;
    for (Part* p : all) used += (double)p->pw * p->ph;
    std::printf("%s: %zu parts painted, %.0f dots a metre, %.0f%% of the sheet\n", name, all.size(), lo, used * 100 / ((double)N * N));
    if (getenv("AREAS")) {
      std::sort(all.begin(), all.end(), [](const Part* a, const Part* b) { return a->w * a->h * sq(a->fine) > b->w * b->h * sq(b->fine); });
      for (size_t k = 0; k < std::min<size_t>(all.size(), 45); k++) { const Part& p = *all[k]; Box3 b; for (auto& v : p.v) b.add(v.p); const vec3 m = b.mid(); std::printf("  %5.2f m2 (%.2f x %.2f, x%.2f) at %.2f %.2f %.2f bone %d, %zu triangles\n", p.w * p.h * sq(p.fine), p.w, p.h, p.fine, m.x, m.y, m.z, p.bone, p.i.size() / 3); }
      std::map<int, size_t> n; for (auto& p : parts) if (p.lods & 1) n[p.bone >= CB_LINK_ ? CB_LINK_ : p.bone] += p.i.size() / 3;
      for (auto& [b, t] : n) std::printf("  bone %d: %zu triangles\n", b, t);
    }
  }

  // what each dot of every part is, how much light gets there. below: there is ground at y 0
  void paint(std::vector<Part>& parts, int rays, bool ground, float FAR_ = 0.60f) {
    px.assign((size_t)N * N, {});
    std::map<int, Bvh> groups;
    for (auto& p : parts) if (p.kind == PK_SOLID && p.lods & 1) for (size_t i = 0; i + 2 < p.i.size(); i += 3) groups[p.group].t.push_back({p.v[p.i[i]].p, p.v[p.i[i + 1]].p, p.v[p.i[i + 2]].p, 0});
    for (auto& [n, b] : groups) b.build();
    for (auto& p : parts) {
      if (p.as >= 0 || p.kind != PK_SOLID || p.i.empty()) continue;
      const Bvh& all = groups[p.group];
      const bool stands = ground && !p.group;
      struct Cover { Dot d; float best = -1e9f; };
      std::vector<Cover> cov((size_t)p.pw * p.ph);
      for (size_t i = 0; i + 2 < p.i.size(); i += 3) {
        const KV *a = &p.v[p.i[i]], *b = &p.v[p.i[i + 1]], *c = &p.v[p.i[i + 2]];
        const vec2 A = p.dot(a->at) + vec2(0.5f), B = p.dot(b->at) + vec2(0.5f), C = p.dot(c->at) + vec2(0.5f);
        const float area = cross(B - A, C - A);
        if (std::fabs(area) < 1e-9f) continue;
        const int x0 = clampv((int)std::floor(std::min(A.x, std::min(B.x, C.x)) - 1.5f), 0, p.pw - 1), x1 = clampv((int)std::ceil(std::max(A.x, std::max(B.x, C.x)) + 1.5f), 0, p.pw - 1);
        const int y0 = clampv((int)std::floor(std::min(A.y, std::min(B.y, C.y)) - 1.5f), 0, p.ph - 1), y1 = clampv((int)std::ceil(std::max(A.y, std::max(B.y, C.y)) + 1.5f), 0, p.ph - 1);
        const float la = 1 / std::max(0.5f, length(C - B)), lb = 1 / std::max(0.5f, length(A - C)), lc = 1 / std::max(0.5f, length(B - A));
        for (int y = y0; y <= y1; y++) for (int x = x0; x <= x1; x++) {
          const vec2 q{x + 0.5f, y + 0.5f};
          float u = cross(B - q, C - q) / area, v = cross(C - q, A - q) / area, w = 1 - u - v;
          const float ar = std::fabs(area), in = std::min(u * ar * la, std::min(v * ar * lb, w * ar * lc));   // (how far outside it is, in dots)
          Cover& t = cov[(size_t)y * p.pw + x];
          if (in < -1.6f || in <= t.best) continue;
          t.best = in < 0 ? std::min(in, -1e-3f) : in;
          u = std::max(u, 0.0f); v = std::max(v, 0.0f); w = std::max(w, 0.0f);
          const float k = 1 / (u + v + w);
          u *= k; v *= k; w *= k;
          t.d.p = a->p * u + b->p * v + c->p * w; t.d.n = normalize(a->n * u + b->n * v + c->n * w); t.d.at = a->at * u + b->at * v + c->at * w; t.d.e = a->e * u + b->e * v + c->e * w;
          if (in < 0) { const vec2 r{(q.x - 0.5f) / p.dens, (q.y - 0.5f) / p.dens}; t.d.at = p.turned ? vec2(r.y, r.x) : r; }
          t.d.fine = 1 / p.dens;
        }
      }
      jobs().each(p.ph, [&](int y) {
        Rng r((u64)y * 7919 + p.x * 131 + p.y);
        for (int x = 0; x < p.pw; x++) {
          Cover& t = cov[(size_t)y * p.pw + x];
          if (t.best <= -1e8f) continue;
          vec3 T, B;
          basisOf(t.d.n, T, B);
          float open = 0;
          for (int k = 0; k < rays; k++) {
            const float a = TAU * (k * 0.61803f + r.f()), z = std::sqrt((k + r.f()) / rays), q = std::sqrt(1 - z * z);
            Hit h;
            const vec3 d = T * (std::cos(a) * q) + B * (std::sin(a) * q) + t.d.n * z, o = t.d.p + t.d.n * 0.0015f;
            if (all.ray(o, d, FAR_, h)) open += sq(h.t / FAR_) * 0.7f;
            else if (stands && d.y < -1e-3f && o.y > 0) { const float g = -o.y / d.y; open += g > 2.5f ? 0.85f : 0.40f + 0.18f * g; }
            else open += 1;
          }
          t.d.ao = std::min(1.0f, open / rays * 1.03f);
          const Look l = p.paint ? p.paint(t.d) : Look();
          Texel& o = px[(size_t)(p.y + y) * N + p.x + x];
          o.c = {sat(l.c.x), sat(l.c.y), sat(l.c.z)}; o.rough = clampv(l.rough, 0.06f, 1.0f); o.metal = sat(l.metal); o.ao = t.d.ao; o.h = l.h; o.coat = sat(l.coat); o.pat = sat(l.pat); o.on = true;
        }
      });
      // its slope, and what lies deeper than what is round it: a little darker
      const float mm = 1000 / p.dens;
      auto H = [&](int x, int y, float own) { x = clampv(x, 0, p.pw - 1); y = clampv(y, 0, p.ph - 1); const Texel& q = px[(size_t)(p.y + y) * N + p.x + x]; return q.on ? q.h : own; };
      const int wide = std::max(1, (int)std::lround(7.0f / mm));
      jobs().each(p.ph, [&](int y) {
        for (int x = 0; x < p.pw; x++) {
          Texel& o = px[(size_t)(p.y + y) * N + p.x + x];
          if (!o.on) continue;
          const float dx = (H(x + 1, y, o.h) - H(x - 1, y, o.h)) / (2 * mm), dy = (H(x, y + 1, o.h) - H(x, y - 1, o.h)) / (2 * mm);
          o.n = normalize(vec3(-clampv(dx, -1.6f, 1.6f), -clampv(dy, -1.6f, 1.6f), 1));
          float sum = 0;
          for (int k = 0; k < 8; k++) sum += H(x + (int)std::lround(std::cos(k * TAU / 8) * wide), y + (int)std::lround(std::sin(k * TAU / 8) * wide), o.h);
          o.ao = sat(o.ao * (1 - clampv((sum / 8 - o.h) * 0.075f, -0.10f, 0.50f)));
        }
      });
    }
    // (past its own edges it goes on a little, or its neighbours come in from afar)
    for (int step = 0; step < 6; step++) {
      std::vector<std::vector<std::pair<size_t, Texel>>> add(N);
      jobs().each(N, [&](int y) {
        for (int x = 0; x < N; x++) {
          const size_t i = (size_t)y * N + x;
          if (px[i].on) continue;
          Texel sum;
          sum.c = {}; sum.rough = sum.metal = sum.ao = 0; sum.n = {};
          int n = 0;
          for (int j = -1; j <= 1; j++) for (int k = -1; k <= 1; k++) if (y + j >= 0 && y + j < N && x + k >= 0 && x + k < N) { const Texel& q = px[(size_t)(y + j) * N + x + k]; if (q.on) sum.c += q.c, sum.rough += q.rough, sum.metal += q.metal, sum.ao += q.ao, sum.n += q.n, sum.coat += q.coat, sum.pat += q.pat, n++; }
          if (!n) continue;
          sum.c = sum.c / (float)n; sum.rough /= n; sum.metal /= n; sum.ao /= n; sum.coat /= n; sum.pat /= n; sum.n = normalize(sum.n); sum.on = true;
          add[y].push_back({i, sum});
        }
      });
      for (auto& l : add) for (auto& [i, t] : l) px[i] = t;
    }
  }
  // colour and how rough (BC7), slope (BC5), and (BC7) how much of it is bare metal, how much light its hollows get, how much is paint, which of its three
  void write(Writer& w, int mips) const {
    std::vector<Texel> t = px;
    for (int n = N, m = 0; m < mips; m++, n /= 2) {
      Bytes a((size_t)n * n), g((size_t)n * n), x((size_t)n * n);
      jobs().each(n / 4, [&](int by) {
        for (int bx = 0; bx < n / 4; bx++) {
          u8 col[16][4], mx[16][4], q[2][16];
          for (int i = 0; i < 16; i++) {
            const Texel& e = t[(size_t)(by * 4 + i / 4) * n + bx * 4 + i % 4];
            const float l = std::max(length(e.n), 1e-3f), var = l < 0.9999f ? (1 - l) / l : 0;
            const vec3 nn = e.n / l;
            for (int k = 0; k < 3; k++) col[i][k] = (u8)std::lround(sat(toScr(e.c[k])) * 255);
            // (what the eye can no longer make out of the relief is roughness)
            col[i][3] = (u8)std::lround(std::sqrt(std::sqrt(sat(sq(sq(e.rough)) + std::min(var, 0.18f) * 1.2f))) * 255);
            q[0][i] = (u8)std::lround(sat(nn.x * 0.5f + 0.5f) * 255); q[1][i] = (u8)std::lround(sat(nn.y * 0.5f + 0.5f) * 255);
            mx[i][0] = (u8)std::lround(sat(e.metal) * 255); mx[i][1] = (u8)std::lround(sat(e.ao) * 255); mx[i][2] = (u8)std::lround(sat(e.coat) * 255); mx[i][3] = (u8)std::lround(sat(e.pat) * 255);
          }
          const size_t k = ((size_t)by * (n / 4) + bx) * 16;
          bc7(col, &a[k]); bc4(q[0], &g[k]); bc4(q[1], &g[k + 8]); bc7(mx, &x[k]);
        }
      });
      w.raw(a.data(), a.size()); w.raw(g.data(), g.size()); w.raw(x.data(), x.size());
      std::vector<Texel> d((size_t)(n / 2) * (n / 2));
      jobs().each(n / 2, [&](int y) {
        for (int k = 0; k < n / 2; k++) {
          Texel e;
          e.c = {}; e.rough = e.metal = e.ao = 0; e.n = {};
          for (int j = 0; j < 4; j++) { const Texel& r = t[(size_t)(y * 2 + j / 2) * n + k * 2 + j % 2]; e.c += r.c * 0.25f; e.rough += r.rough * 0.25f; e.metal += r.metal * 0.25f; e.ao += r.ao * 0.25f; e.n += r.n * 0.25f; e.coat += r.coat * 0.25f; e.pat += r.pat * 0.25f; }
          d[(size_t)y * (n / 2) + k] = e;
        }
      });
      t.swap(d);
    }
  }
};

// ---------------------------------------------------------------- the lists of corners. Of the coarser ones what is too small to be seen is left out
// (unit: how many metres one of what it is told in is)
inline void meshOf(const std::vector<Part>& parts, const std::vector<Part>& sheet, int N, int layer, int lod, u8 kind, std::vector<SVert>& v, std::vector<u32>& ix, float unit = 1) {
  static const float LEAST[4][2] = {{0, 0}, {0.046f, 0.15f}, {0.120f, 0.36f}, {0.34f, 0.90f}};   // (the middle one of its three sizes, the largest)
  for (size_t k = 0; k < parts.size(); k++) {
    const Part& p = parts[k];
    if (p.kind != kind || p.i.empty() || !(p.lods >> lod & 1)) continue;
    if (lod && !p.keep) {
      Box3 b;
      for (auto& q : p.v) b.add(q.p);
      float d[3] = {b.hi.x - b.lo.x, b.hi.y - b.lo.y, b.hi.z - b.lo.z};
      std::sort(d, d + 3);
      if (d[1] < LEAST[lod][0] * unit || d[2] < LEAST[lod][1] * unit) continue;
    }
    const Part& on = sheet[p.as >= 0 ? (size_t)p.as : k];
    const u32 base = (u32)v.size();
    for (size_t c = 0; c < p.v.size(); c++) {
      const KV& q = p.v[c];
      SVert s{};
      s.pos = q.p;
      s.n[0] = (i8)std::lround(clampv(q.n.x, -1.0f, 1.0f) * 127); s.n[1] = (i8)std::lround(clampv(q.n.y, -1.0f, 1.0f) * 127); s.n[2] = (i8)std::lround(clampv(q.n.z, -1.0f, 1.0f) * 127);
      const vec2 a = on.dot(q.at);
      s.u = (u16)std::lround(clampv((on.x + a.x + 0.5f) / N, 0.0f, 1.0f) * 65535); s.v = (u16)std::lround(clampv((on.y + a.y + 0.5f) / N, 0.0f, 1.0f) * 65535);
      s.bone[0] = (u8)p.bone; s.weight[0] = 255; s.a = p.stuff;
      if (!p.joint.empty()) for (int e = 0; e < 4; e++) s.bone[e] = p.joint[c][e], s.weight[e] = p.weight[c][e];
      s.col[0] = s.col[1] = s.col[2] = 128; s.col[3] = 255; s.mat = (u8)layer; s.glow = p.glow;
      v.push_back(s);
    }
    for (u32 q : p.i) ix.push_back(base + q);
  }
}

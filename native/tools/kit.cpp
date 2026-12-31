// What is held and has pictures of its own, made here from nothing: its shape, and a sheet painted for it dot by dot: what it is made of, what is printed on it,
// where hands have worn it, how much light its hollows get. A satchel of C4 (four blocks in canvas, cloth tape round them, two caps and their wires) and the
// firing device that goes with it.
//   kit <raw dir> <kit.bin> <kit.tex> [--fast]        (print and hands: tools/kit.mjs; the sheets as they are, for tools/kitview.cpp: <raw dir>/kit.sheets)
// kit.bin: 'OGKB', the meshes, their names, places on them, how hands are bent round them. kit.tex: 'OGKT' u32 size, mips, sheets; of each, of each mip: BC7
// colour with roughness, BC5 slope, BC5 how much of it is metal and how much light gets there
#include "see.h"
#include "bc.h"
#include "../src/base/files.h"
#include "../src/engine/meshes.h"
#include "../src/world/surfaces.h"
#include <cstdio>
#include <functional>
#include <map>

constexpr int N = 1024;
static bool fast = false;
static float toLin(float c) { return c <= 0.04045f ? c / 12.92f : std::pow((c + 0.055f) / 1.055f, 2.4f); }
static float toScr(float c) { return c <= 0.0031308f ? c * 12.92f : 1.055f * std::pow(c, 1 / 2.4f) - 0.055f; }
static vec3 hex(u32 h) { return {toLin(((h >> 16) & 255) / 255.0f), toLin(((h >> 8) & 255) / 255.0f), toLin((h & 255) / 255.0f)}; }

// ---------------------------------------------------------------- the print
struct Print { float w = 0, h = 0; int nx = 0, ny = 0; std::vector<u8> px; };
static std::map<std::string, Print> prints;
// at x, y metres from its upper left (nothing outside it): its colour, and how much of it is there
static vec4 printAt(const char* name, float x, float y) {
  const Print& p = prints[name];
  if (p.px.empty() || x < 0 || y < 0 || x >= p.w || y >= p.h) return {};
  const float fx = x / p.w * p.nx - 0.5f, fy = y / p.h * p.ny - 0.5f;
  const int ix = (int)std::floor(fx), iy = (int)std::floor(fy);
  vec4 o;
  float a = 0;
  // (a few of them taken together: it is drawn finer than it is painted)
  for (int j = -1; j <= 2; j++) for (int i = -1; i <= 2; i++) {
    const float k = std::max(0.0f, 2.0f - std::fabs(ix + i - fx)) * std::max(0.0f, 2.0f - std::fabs(iy + j - fy));
    const u8* q = &p.px[((size_t)clampv(iy + j, 0, p.ny - 1) * p.nx + clampv(ix + i, 0, p.nx - 1)) * 4];
    const float al = q[3] / 255.0f;
    o = o + vec4(toLin(q[0] / 255.0f) * al, toLin(q[1] / 255.0f) * al, toLin(q[2] / 255.0f) * al, al) * k; a += k;
  }
  o = o * (1 / a);
  return o.w > 1e-4f ? vec4(o.xyz() / o.w, o.w) : vec4();
}

// ---------------------------------------------------------------- shapes, and the sheets they are painted on
struct Dot { vec3 p, n; vec2 at; float e = 0, ao = 1; };              // where, which way, where on its own sheet (m), how much of an edge it is, how open
struct Look { vec3 c{0.5f, 0.5f, 0.5f}; float rough = 0.6f, metal = 0, h = 0; };   // (h: how far it stands out, mm)
using Paint = std::function<Look(const Dot&)>;
struct KV { vec3 p, n; vec2 at; float e = 0; };
struct Part { std::vector<KV> v; std::vector<u32> i; float w = 0, h = 0, fine = 1; Paint paint; int sheet = 0, x = 0, y = 0, pw = 0, ph = 0; float dens = 0; int gx = 0, gy = 0; };   // gx, gy: its first corners are a net of so many squares
struct Mesh { std::string name; int sheet; std::vector<Part> parts; u8 glow = 0; };
static std::vector<Mesh> meshes;

struct Maker {
  Mesh& m;
  mat4 at;                                         // whatever is made is put there
  Part& part(float w, float h, Paint p, float fine = 1) { m.parts.push_back({}); Part& q = m.parts.back(); q.w = w; q.h = h; q.paint = std::move(p); q.fine = fine; q.sheet = m.sheet; return q; }
  u32 put(Part& q, vec3 p, vec3 n, vec2 a, float e = 0) { q.v.push_back({point(at, p), normalize(dirOf(at, n)), a, e}); return (u32)q.v.size() - 1; }
  // (which way round it goes: by which way its corners look)
  static void tri(Part& q, u32 a, u32 b, u32 c) {
    const vec3 n = cross(q.v[b].p - q.v[a].p, q.v[c].p - q.v[a].p);
    if (length2(n) < 1e-22f) return;
    if (dot(n, q.v[a].n + q.v[b].n + q.v[c].n) < 0) std::swap(b, c);
    q.i.push_back(a); q.i.push_back(b); q.i.push_back(c);
  }
  static void quad(Part& q, u32 a, u32 b, u32 c, u32 d) { tri(q, a, b, c); tri(q, a, c, d); }

  // turned about an axis from o along d: how far along, how wide there. e: the profile's own edges are handled ones
  void lathe(vec3 o, vec3 d, const std::vector<vec2>& l, int n, Paint paint, float fine = 1, float from = 0) {
    d = normalize(d);
    const vec3 s = normalize(cross(d, std::fabs(d.y) < 0.8f ? vec3(0, 1, 0) : vec3(1, 0, 0))), u = cross(d, s);
    float R = 0, L = 0;
    for (auto& q : l) R = std::max(R, q.y);
    for (size_t k = 1; k < l.size(); k++) L += length(l[k] - l[k - 1]);
    Part& q = part(TAU * R, L, std::move(paint), fine);
    // (a corner of it that turns sharply has two ways to look)
    float along = 0;
    for (size_t k = 0; k + 1 < l.size(); k++) {
      const vec2 e = l[k + 1] - l[k];
      const float len = length(e);
      if (len < 1e-7f) continue;
      auto way = [&](size_t i) { const vec2 g = normalize(l[i + 1] - l[i]); return vec2(-g.y, g.x); };   // (along, outward)
      const vec2 own = way(k), a = k ? way(k - 1) : own, b = k + 2 < l.size() ? way(k + 1) : own;
      const vec2 na = dot(a, own) > 0.72f ? normalize(a + own) : own, nb = dot(b, own) > 0.72f ? normalize(b + own) : own;
      const float ea = dot(a, own) > 0.98f ? 0.0f : dot(a, own) > 0.72f ? 0.6f : 0.9f, eb = dot(b, own) > 0.98f ? 0.0f : dot(b, own) > 0.72f ? 0.6f : 0.9f;
      const u32 base = (u32)q.v.size();
      for (int i = 0; i <= n; i++) {
        const float w = from + TAU * i / n;
        const vec3 r = s * std::cos(w) + u * std::sin(w);
        put(q, o + d * l[k].x + r * l[k].y, r * na.y + d * na.x, {TAU * R * i / n, along}, ea);
        put(q, o + d * l[k + 1].x + r * l[k + 1].y, r * nb.y + d * nb.x, {TAU * R * i / n, along + len}, eb);
      }
      for (int i = 0; i < n; i++) { const u32 c = base + i * 2; quad(q, c, c + 1, c + 3, c + 2); }
      along += len;
    }
  }
  // round a line: r says how thick it is along it (0..1), swell pushes a corner out (m) by where it is (round, along in metres)
  void tube(const std::vector<vec3>& l, const std::function<float(float)>& r, int n, Paint paint, float fine = 1, const std::function<float(float, float)>& swell = {}, bool capped = true) {
    float L = 0, R = 0;
    std::vector<float> along(l.size());
    for (size_t k = 1; k < l.size(); k++) along[k] = L += dist(l[k], l[k - 1]);
    for (size_t k = 0; k < l.size(); k++) R = std::max(R, r(along[k] / L));
    Part& q = part(TAU * R, L, std::move(paint), fine);
    vec3 side = normalize(cross(l[1] - l[0], std::fabs(normalize(l[1] - l[0]).y) < 0.8f ? vec3(0, 1, 0) : vec3(1, 0, 0)));
    for (size_t k = 0; k < l.size(); k++) {
      const vec3 d = normalize(l[std::min(k + 1, l.size() - 1)] - l[k ? k - 1 : 0]);
      side = normalize(side - d * dot(side, d));
      const vec3 up = cross(d, side);
      const float rr = r(along[k] / L);
      for (int i = 0; i <= n; i++) { const float w = TAU * i / n; const vec3 o = side * std::cos(w) + up * std::sin(w); put(q, l[k] + o * (rr + (swell ? swell((float)i / n, along[k]) : 0)), o, {TAU * R * i / n, along[k]}, 0); }
    }
    q.gx = n; q.gy = (int)l.size() - 1;
    for (u32 k = 0; k + 1 < l.size(); k++) for (int i = 0; i < n; i++) { const u32 a = k * (n + 1) + i; quad(q, a, a + n + 1, a + n + 2, a + 1); }
    if (capped) for (int e = 0; e < 2; e++) {
      const size_t k = e ? l.size() - 1 : 0;
      const vec3 d = normalize(e ? l[k] - l[k - 1] : l[0] - l[1]);
      const u32 c = put(q, l[k], d, {0, along[k]});
      const u32 ring = (u32)q.v.size();
      for (int i = 0; i <= n; i++) { const vec3 p = q.v[k * (n + 1) + i].p; q.v.push_back({p, normalize(dirOf(at, d)), {TAU * R * i / n, along[k]}, 0}); }
      for (int i = 0; i < n; i++) tri(q, c, ring + i, ring + i + 1);
    }
  }
  // a flat outline (seen from +z, counter-clockwise) between z0 and z1, its edges taken off. face, wall, back: what each is painted with (none: that side is not there)
  void plate(const std::vector<vec2>& l, float z0, float z1, float off, Paint face, Paint wall, Paint back, float fine = 1, int cap = 1, float rim = 0) {
    const int n = (int)l.size();
    vec2 lo(1e9f), hi(-1e9f);
    for (auto& q : l) { lo = {std::min(lo.x, q.x), std::min(lo.y, q.y)}; hi = {std::max(hi.x, q.x), std::max(hi.y, q.y)}; }
    std::vector<vec2> out(n);     // which way each corner looks
    std::vector<float> run(n + 1);
    for (int k = 0; k < n; k++) {
      const vec2 a = normalize(l[k] - l[(k + n - 1) % n]), b = normalize(l[(k + 1) % n] - l[k]), na{a.y, -a.x}, nb{b.y, -b.x};
      const vec2 s = normalize(na + nb);
      out[k] = s / std::max(0.35f, dot(s, na));
      run[k + 1] = run[k] + length(l[(k + 1) % n] - l[k]);
    }
    auto in = [&](float d) { std::vector<vec2> o(n); for (int k = 0; k < n; k++) o[k] = l[k] - out[k] * d; return o; };
    for (int s = 0; s < 2; s++) {
      Paint& paint = s ? back : face;
      if (!paint) continue;
      const float g = s ? -1.0f : 1.0f, z = s ? z0 : z1;
      Part& q = part(hi.x - lo.x, hi.y - lo.y, paint, fine);
      auto on = [&](vec2 p) { return vec2(s ? hi.x - p.x : p.x - lo.x, hi.y - p.y); };
      // (hands get at a border of it more than at its middle)
      const std::vector<vec2> r0 = in(off), r1 = in(off + rim);
      const std::vector<u32> t = triangulate(rim > 0 ? r1 : r0);
      for (auto& p : rim > 0 ? r1 : r0) put(q, {p.x, p.y, z}, {0, 0, g}, on(p), 0);
      for (size_t k = 0; k + 2 < t.size(); k += 3) tri(q, t[k], t[k + 1], t[k + 2]);
      if (off <= 0) continue;
      // (over the edge: three steps of it)
      u32 was = (u32)q.v.size();
      for (int k = 0; k <= n; k++) { const vec2 p = r0[k % n]; put(q, {p.x, p.y, z}, {0, 0, g}, on(p), rim > 0 ? 0.55f : 0.25f); }
      if (rim > 0) for (int k = 0; k < n; k++) quad(q, k, (k + 1) % n, was + k + 1, was + k);
      for (int step = 1; step <= cap + 1; step++) {
        const float a = PI / 2 * step / (cap + 1), d = off * (1 - std::sin(a)), h = off * (1 - std::cos(a));
        const std::vector<vec2> r = in(d);
        const u32 now = (u32)q.v.size();
        for (int k = 0; k <= n; k++) { const vec2 p = r[k % n], o = normalize(out[k % n]); put(q, {p.x, p.y, z - g * h}, vec3(o.x * std::sin(a), o.y * std::sin(a), g * std::cos(a)), on(p), step <= cap ? 1.0f : 0.45f); }
        for (int k = 0; k < n; k++) quad(q, was + k, was + k + 1, now + k + 1, now + k);
        was = now;
      }
    }
    if (!wall) return;
    Part& q = part(run[n], z1 - z0, wall, fine);
    const float a = z1 - (face ? off : 0), b = z0 + (back ? off : 0);
    for (int k = 0; k < n; k++) {
      const int k1 = (k + 1) % n;
      const vec2 e = normalize(l[k1] - l[k]), own{e.y, -e.x}, na = normalize(out[k]), nb = normalize(out[k1]);
      const vec2 u = dot(na, own) > 0.90f ? na : own, w = dot(nb, own) > 0.90f ? nb : own;
      const float ea = dot(na, own) > 0.90f ? 0.0f : 0.9f, eb = dot(nb, own) > 0.90f ? 0.0f : 0.9f;
      const u32 c = put(q, {l[k].x, l[k].y, a}, {u.x, u.y, 0}, {run[k], z1 - a}, ea);
      put(q, {l[k].x, l[k].y, b}, {u.x, u.y, 0}, {run[k], z1 - b}, ea); put(q, {l[k1].x, l[k1].y, b}, {w.x, w.y, 0}, {run[k + 1], z1 - b}, eb); put(q, {l[k1].x, l[k1].y, a}, {w.x, w.y, 0}, {run[k + 1], z1 - a}, eb);
      quad(q, c, c + 1, c + 2, c + 3);
    }
  }
};
// an outline with its corners rounded: x, y, how round
static std::vector<vec2> rounded(const std::vector<vec3>& c, int steps = 4) {
  std::vector<vec2> o;
  const int n = (int)c.size();
  for (int k = 0; k < n; k++) {
    const vec2 p{c[k].x, c[k].y}, a{c[(k + n - 1) % n].x, c[(k + n - 1) % n].y}, b{c[(k + 1) % n].x, c[(k + 1) % n].y};
    if (c[k].z <= 0) { o.push_back(p); continue; }
    const vec2 u = normalize(a - p), v = normalize(b - p);
    const float half = std::acos(clampv(dot(u, v), -1.0f, 1.0f)) / 2, d = c[k].z / std::tan(half);
    const vec2 s = p + u * d, e = p + v * d, m = p + normalize(u + v) * (c[k].z / std::sin(half));
    const float a0 = std::atan2(s.y - m.y, s.x - m.x), da = std::remainder(std::atan2(e.y - m.y, e.x - m.x) - a0, TAU);
    for (int i = 0; i <= steps; i++) o.push_back(m + vec2(std::cos(a0 + da * i / steps), std::sin(a0 + da * i / steps)) * c[k].z);
  }
  return o;
}
static std::vector<vec3> curve(const std::vector<vec3>& c, float step) {   // smoothly through all of them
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

// ---------------------------------------------------------------- what things are painted with
static float n2(float x, float y, u32 s) { return noise3({x, y, 0.37f}, s); }
// thin marks: so many of them over a place w by h, each its own way about `dir`; gives how deep one is there (0..1)
struct Marks {
  struct M { vec2 a, d; float l, w, k; };
  std::vector<M> l;
  Marks(int n, float w, float h, float lmin, float lmax, float wide, float dir, float spread, u32 seed) {
    Rng r(seed);
    for (int k = 0; k < n; k++) { const float a = dir + r.f(-spread, spread) + (r.chance(0.5f) ? PI : 0); l.push_back({{r.f(0, w), r.f(0, h)}, {std::cos(a), std::sin(a)}, r.f(lmin, lmax), wide * r.f(0.5f, 1.3f), r.f(0.3f, 1)}); }
  }
  float at(vec2 p) const {
    float o = 0;
    for (auto& m : l) {
      const vec2 q = p - m.a;
      const float t = dot(q, m.d);
      if (t < 0 || t > m.l) continue;
      const float off = std::fabs(cross(m.d, q)) / m.w;
      if (off < 1) o = std::max(o, (1 - off * off) * m.k * std::min(1.0f, std::min(t, m.l - t) / (m.l * 0.3f)));
    }
    return o;
  }
};
// metal painted green: grit in the paint, gone at the edges down to primer and steel, scratched, dirt in its hollows
static Paint painted(vec3 base, u32 seed, float w, float h, float worn = 1) {
  auto marks = std::make_shared<Marks>((int)(26 * worn), w, h, 0.004f, 0.022f, 0.00022f, 0.6f, 1.4f, seed + 40);
  return [=](const Dot& d) {
    Look l;
    const float big = fbm3(d.p * 42, seed), mid = fbm3(d.p * 170, seed + 2), fine = fbm3(d.p * 620, seed + 3, 3), grit = noise3(d.p * 1250, seed + 9);
    l.c = base * (1 + 0.20f * big + 0.10f * mid + 0.07f * fine);
    l.rough = 0.52f + 0.07f * mid + 0.08f * fine;
    l.h = 0.026f * grit + 0.018f * fine;
    // (where hands and pockets have rubbed it: a shine first, then what is under the paint)
    const float rub = (d.e + 0.42f * mid + 0.30f * fine + 0.20f * big) * (0.84f + 0.16f * worn), bare = smooth(0.80f, 0.90f, rub), under = smooth(0.68f, 0.79f, rub);
    l.c = mix(l.c, l.c * 1.22f + vec3(0.006f), sat(d.e * 0.7f) * 0.6f); l.rough -= 0.10f * sat(d.e);
    const float cut = marks->at(d.at), scr = sat(cut * 1.5f - 0.35f + 0.3f * fine);
    l.c = mix(l.c, vec3(0.050f, 0.028f, 0.018f), std::max(under, scr * 0.8f) * 0.85f);
    const float m = std::max(bare, sat(scr * 1.6f - 0.75f));
    l.c = mix(l.c, vec3(0.44f, 0.42f, 0.39f) * (0.85f + 0.2f * fine), m); l.metal = m; l.rough = mixf(l.rough, 0.36f + 0.10f * mid, m);
    l.h -= 0.055f * std::max(under, scr);
    const float dirt = sat((0.80f - d.ao) * 1.7f) * (0.65f + 0.45f * big) + 0.10f * sat(mid);
    l.c = mix(l.c, vec3(0.026f, 0.022f, 0.016f), sat(dirt) * 0.72f); l.rough = mixf(l.rough, 0.86f, sat(dirt) * 0.7f); l.metal *= 1 - 0.8f * sat(dirt);
    return l;
  };
}
static Paint rubber(vec3 c, u32 seed, float rough = 0.62f) {
  return [=](const Dot& d) {
    Look l;
    const float mid = fbm3(d.p * 130, seed), fine = fbm3(d.p * 700, seed + 3, 3);
    l.c = c * (1 + 0.25f * mid + 0.12f * fine) + vec3(0.018f, 0.017f, 0.015f) * sat(d.e * 0.8f + 0.4f * mid - 0.25f);
    l.rough = rough + 0.07f * mid + 0.06f * fine - 0.08f * d.e; l.h = 0.014f * fine;
    const float dust = sat((0.72f - d.ao) * 1.4f) * 0.6f;
    l.c = mix(l.c, vec3(0.060f, 0.052f, 0.038f), dust); l.rough = mixf(l.rough, 0.88f, dust);
    return l;
  };
}
static Paint steel(u32 seed, vec3 c = {0.46f, 0.45f, 0.42f}, float rough = 0.34f) {
  return [=](const Dot& d) {
    Look l;
    const float mid = fbm3(d.p * 190, seed), fine = fbm3(d.p * 800, seed + 3, 3);
    l.c = c * (1 + 0.12f * mid + 0.08f * fine); l.metal = 1; l.rough = rough + 0.10f * mid + 0.06f * fine; l.h = 0.010f * fine;
    const float dirt = sat((0.70f - d.ao) * 1.8f + 0.25f * mid);
    l.c = mix(l.c, vec3(0.030f, 0.024f, 0.018f), dirt * 0.8f); l.metal = 1 - dirt * 0.8f; l.rough = mixf(l.rough, 0.8f, dirt * 0.8f);
    return l;
  };
}
// cloth tape, black gone green: threads across it, drawn into folds along it (along, across in metres), dust on what stands out
static Look tapeLook(float along, float across, float h, u32 seed, float ao) {
  Look l;
  const float big = n2(along * 28, across * 28, seed + 1), fine = fbm3({along * 700, across * 700, 0}, seed + 2, 2);
  const float weave = 0.5f + 0.5f * std::sin(across * 5200) * std::sin(along * 5200);
  l.c = vec3(0.023f, 0.025f, 0.0195f) * (0.92f + 0.35f * big + 0.18f * fine + 0.16f * weave);
  l.c = mix(l.c, vec3(0.074f, 0.072f, 0.057f), sq(sat(h)) * 0.55f);
  l.rough = 0.70f - 0.12f * sat(h) + 0.06f * fine;
  l.c = mix(l.c, vec3(0.012f, 0.012f, 0.011f), sat((0.75f - ao) * 1.6f) * 0.7f);
  return l;
}

// ---------------------------------------------------------------- the satchel
constexpr float PA = 0.130f, PB = 0.104f, PC = 0.0228f, PSX = PA - PC + PC * PI / 2, PSZ = PB - PC + PC * PI / 2;
// a cushion: s is how far one goes over it from its middle, over the flat of it and down round its edge
static vec3 cushion(vec2 s, float up, vec3& n) {
  const vec2 d{std::max(0.0f, std::fabs(s.x) - (PA - PC)) / PC, std::max(0.0f, std::fabs(s.y) - (PB - PC)) / PC};
  const float r = length(d), a = std::min(r, PI / 2), sx = s.x < 0 ? -1.0f : 1.0f, sz = s.y < 0 ? -1.0f : 1.0f;
  const vec2 w = r > 1e-6f ? d / r : vec2(0, 0);
  n = {sx * w.x * std::sin(a), up * std::cos(a), sz * w.y * std::sin(a)};
  return vec3(sx * std::min(std::fabs(s.x), PA - PC), 0, sz * std::min(std::fabs(s.y), PB - PC)) + n * PC;
}
struct Band { vec2 o; float a, half; u32 seed; };
static const Band BANDS[] = {
    {{-0.060f, 0}, PI / 2 + 0.17f, 0.0215f, 11}, {{-0.044f, 0}, PI / 2 + 0.05f, 0.0205f, 12}, {{0.036f, 0}, PI / 2 - 0.06f, 0.0220f, 13}, {{0.052f, 0}, PI / 2 - 0.19f, 0.0200f, 14},
    {{0, -0.028f}, 0.055f, 0.0215f, 15}, {{0, -0.004f}, -0.075f, 0.0225f, 16}};
static float ridgeAlong(float along, float across, u32 seed) { return 0.6f * (1 - std::fabs(n2(along * 16, across * 330, seed)) * 1.7f) + 0.4f * n2(along * 34, across * 760, seed + 5); }
constexpr float LUMP_X = 0.006f, LUMP_Z = -0.0150f;
constexpr vec2 S0a{-0.011f, 0.004f}, S0b{-0.002f, 0.058f}, S1a{0.027f, 0.002f}, S1b{0.043f, 0.055f};   // (the two caps: from, to)
struct Spot { float h = 0; int band = -1; float along = 0, across = 0, fold = 0, edge = 1; };   // (edge: m from the nearest edge of tape, on the canvas)
static Spot packAt(vec2 s, bool top) {
  Spot o;
  const u32 S = top ? 0 : 500;
  // ---- the canvas: four blocks side by side, a seam between each two, creased, stretched where the tape draws it in
  const float wx = s.x + 0.0012f * n2(s.x * 40, s.y * 40, 3), wz = s.y;
  float ds = 1, cx = 0, cd = 1;
  for (float k : {-0.0655f, 0.0f, 0.0655f}) ds = std::min(ds, std::fabs(wx - k));
  for (float k : {-0.098f, -0.0327f, 0.0327f, 0.098f}) if (std::fabs(s.x - k) < cd) cd = std::fabs(s.x - k), cx = k;
  float h = 2.7f * (1 - std::exp(-sq(ds / 0.0125f))) - 3.4f * std::exp(-ds / 0.0021f);
  h += 0.8f * fbm3({s.x * 26, s.y * 26, 0}, 21 + S);
  const float cr = ridge3({s.x * 15 + 3, s.y * 44, 0}, 23 + S, 2), cr2 = ridge3({s.x * 60, s.y * 17 + 9, 0}, 27 + S, 2);
  h -= 0.95f * smooth(0.80f, 0.985f, cr) + 0.7f * smooth(0.84f, 0.99f, cr2);
  // (folded in at the ends of each block, as a parcel is)
  const float end = std::fabs(wz) - 0.066f, fold = std::fabs(std::fabs(s.x - cx) - std::max(0.0f, end) * 0.62f);
  h -= 1.15f * std::exp(-fold / 0.0011f) * smooth(0.0f, 0.006f, end) * smooth(0.0315f, 0.028f, cd);
  float near_ = 1;
  for (auto& b : BANDS) { const vec2 d{std::cos(b.a), std::sin(b.a)}, q = s - b.o; near_ = std::min(near_, std::max(0.0f, std::fabs(cross(d, q)) - b.half)); }
  h -= 2.7f * std::exp(-near_ / 0.0085f);
  o.edge = near_;
  // ---- the tape: each turn over those before it
  const float taut = -1.35f + 0.35f * n2(s.x * 18, s.y * 18, 31);
  float lies = taut;
  int turns = 0;
  for (auto& b : BANDS) {
    const vec2 d{std::cos(b.a), std::sin(b.a)}, q = s - b.o;
    const float l = dot(q, d), w = cross(d, q), e = b.half + 0.0007f * n2(l * 55, 0, b.seed) + 0.0003f * n2(l * 300, 0, b.seed + 1), m = smooth(e + 0.0006f, e - 0.0006f, std::fabs(w));
    // (a turn lies over a hollow, not in it)
    if (m <= 0) continue;
    const float f = ridgeAlong(l, w, b.seed), t = std::max(lies, taut + 0.55f * turns) + 0.70f + 0.42f * f + 0.25f * smooth(0.6f, 1.0f, std::fabs(w) / b.half);
    h = mixf(h, t, m);
    if (m > 0.5f) o.band = (int)b.seed, o.along = l, o.across = w, o.fold = f, lies = t - 0.35f * f, turns++;
  }
  // ---- and under the last turns the two caps: drawn tight over them, gathered into folds where they come out
  if (top && o.band >= 15) {
    const float x = s.x - LUMP_X, z = s.y - LUMP_Z, r = std::sqrt(sq(x / 0.060f) * std::fabs(x / 0.060f) + sq(z / 0.031f));
    const float up = smooth(1.0f, 0.12f, r) * (1.0f + 0.12f * n2(s.x * 60, s.y * 60, 47));
    float ride = 0;
    for (float c : {0, 1}) { const vec2 a = c ? S1a : S0a, b = c ? S1b : S0b, d = normalize(b - a), q = s - a; const float t = dot(q, d), w = cross(d, q); ride = std::max(ride, std::exp(-sq(w / (0.0100f + 0.14f * std::max(0.0f, 0.010f - t)))) * smooth(-0.024f, 0.012f, t)); }
    const float w = sat(up * 1.6f + ride), f = 1 - std::fabs(n2(x * 19, z * 250 + 1.2f * n2(x * 30, 0, 44), 41)) * 1.8f, f2 = n2(x * 44, z * 640, 43);
    // (its folds run along it, and turn down where the caps go)
    const float down = 1 - std::fabs(n2(x * 300 + 0.4f * n2(s.y * 90, 0, 48), s.y * 22, 49)) * 1.8f;
    h += 8.0f * up + 9.6f * ride * (1 - 0.55f * up) + (0.85f * mixf(f, down, ride * 0.8f) + 0.35f * f2) * w;
    o.fold = mixf(o.fold, 0.75f * mixf(f, down, ride * 0.8f) + 0.35f * f2, w);
  }
  o.h = h;
  return o;
}
constexpr int PX = 78, PZ = 64;
static std::vector<float> packRough[2];     // (its height at each corner of the net it is made of)
static float netAt(const std::vector<float>& g, vec2 s) {
  const float x = clampv((s.x / PSX * 0.5f + 0.5f) * PX, 0.0f, PX - 0.001f), y = clampv((s.y / PSZ * 0.5f + 0.5f) * PZ, 0.0f, PZ - 0.001f);
  const int i = (int)x, j = (int)y;
  const float a = x - i, b = y - j;
  auto at = [&](int p, int q) { return g[(size_t)q * (PX + 1) + p]; };
  return mixf(mixf(at(i, j), at(i + 1, j), a), mixf(at(i, j + 1), at(i + 1, j + 1), a), b);
}
static vec3 onPack(vec2 s, float lift, bool top = true) { vec3 n; const vec3 p = cushion(s, top ? 1.0f : -1.0f, n); return p + n * (netAt(packRough[top ? 0 : 1], s) / 1000 + lift); }

static void satchel() {
  meshes.push_back({"pack", 0, {}});
  Maker k{meshes.back(), {}};
  for (int side = 0; side < 2; side++) {
    const bool top = side == 0;
    auto& g = packRough[side];
    g.resize((size_t)(PX + 1) * (PZ + 1));
    for (int j = 0; j <= PZ; j++) for (int i = 0; i <= PX; i++) {
      const vec2 s{(i * 2.0f / PX - 1) * PSX, (j * 2.0f / PZ - 1) * PSZ};
      float sum = 0;
      for (int b = -1; b <= 1; b++) for (int a = -1; a <= 1; a++) sum += packAt({s.x + a * PSX / PX * 0.55f, s.y + b * PSZ / PZ * 0.55f}, top).h;
      g[(size_t)j * (PX + 1) + i] = sum / 9;
    }
  }
  // (both halves end alike at the edge they share)
  for (int j = 0; j <= PZ; j++) for (int i = 0; i <= PX; i++) {
    const vec2 s{(i * 2.0f / PX - 1) * PSX, (j * 2.0f / PZ - 1) * PSZ}, d{std::max(0.0f, std::fabs(s.x) - (PA - PC)) / PC, std::max(0.0f, std::fabs(s.y) - (PB - PC)) / PC};
    const float w = smooth(PI / 2 * 0.62f, PI / 2 * 0.98f, length(d));
    float &a = packRough[0][(size_t)j * (PX + 1) + i], &b = packRough[1][(size_t)j * (PX + 1) + i];
    const float m = (a + b) / 2;
    a = mixf(a, m, w); b = mixf(b, m, w);
  }
  for (int side = 0; side < 2; side++) {
    const bool top = side == 0;
    const float up = top ? 1.0f : -1.0f;
    Part& q = k.part(PSX * 2, PSZ * 2, [top](const Dot& d) {
      const vec2 s{d.at.x - PSX, d.at.y - PSZ};
      const Spot o = packAt(s, top);
      Look l;
      if (o.band >= 0) {
        l = tapeLook(o.along, o.across, 0.5f + 0.5f * o.fold, (u32)o.band * 7, d.ao);
        l.h = o.h - netAt(packRough[top ? 0 : 1], s);
        return l;
      }
      // the canvas: sand, stained, darker where the glue of the tape and dirty hands have been; threads one way and the other
      const float big = fbm3({s.x * 20, s.y * 20, 0}, 61), mid = fbm3({s.x * 90, s.y * 90, 0}, 63), fine = fbm3({s.x * 520, s.y * 520, 0}, 65, 2);
      const float th = std::sin(s.x * 3300 + 2 * n2(s.y * 160, s.x * 40, 5)) * std::sin(s.y * 3300 + 2 * n2(s.x * 160, s.y * 40, 6));
      l.c = vec3(0.385f, 0.315f, 0.210f) * (1 + 0.24f * big + 0.16f * mid + 0.10f * fine + 0.07f * th);
      l.c = mix(l.c, vec3(0.205f, 0.150f, 0.085f), sat(0.22f + 1.1f * smooth(-0.02f, 0.50f, mid * 0.5f + big * 0.75f)) * 0.62f);
      l.c = mix(l.c, vec3(0.135f, 0.105f, 0.066f), sat(std::exp(-o.edge / 0.0042f) * 0.75f + 0.1f * mid));
      l.rough = 0.86f + 0.05f * fine; l.h = o.h - netAt(packRough[top ? 0 : 1], s) + 0.050f * th + 0.05f * fine;
      // (sewn along its ends: two rows)
      for (float row : {0.0855f, 0.0890f}) {
        const float off = std::fabs(std::fabs(s.y) - row - 0.0004f * n2(s.x * 90, row * 1000, 9)), run = std::fmod(s.x * 1000 / 4.1f + 100 + row * 777, 1.0f);
        if (off < 0.0007f && run < 0.74f) { const float t = (1 - sq(off / 0.0007f)) * smooth(0, 0.12f, run) * smooth(0.74f, 0.62f, run); l.c = mix(l.c, vec3(0.17f, 0.13f, 0.075f), 0.8f * t); l.h += 0.30f * t; }
        else if (off < 0.0011f) l.c = l.c * 0.80f;
      }
      // stencilled along two of the blocks, and over the far end of a third; the ink has not taken everywhere
      float ink = 0;
      if (top) {
        ink = std::max(ink, printAt("charge", s.y + 0.098f, 0.112f - s.x).w);                  // (read from the right)
        ink = std::max(ink, printAt("lot", s.y + 0.100f, 0.0f - 0.076f - s.x + 0.002f).w);
        ink = std::max(ink, printAt("lot", 0.024f - s.x, s.y + 0.106f).w * 0.0f);
      } else ink = printAt("care", s.x + 0.075f, s.y + 0.010f).w;
      ink *= smooth(-0.52f, 0.02f, fine * 0.55f + mid * 0.5f + 0.18f);
      l.c = mix(l.c, vec3(0.046f, 0.041f, 0.034f), ink * 0.80f);
      l.c = l.c * (0.42f + 0.58f * smooth(0.20f, 0.85f, d.ao));
      return l;
    }, top ? 1.0f : 0.5f);
    q.gx = PX; q.gy = PZ;
    for (int j = 0; j <= PZ; j++) for (int i = 0; i <= PX; i++) {
      const vec2 s{(i * 2.0f / PX - 1) * PSX, (j * 2.0f / PZ - 1) * PSZ};
      vec3 n;
      cushion(s, up, n);
      k.put(q, onPack(s, 0, top), n, {s.x + PSX, s.y + PSZ});
    }
    for (int j = 0; j < PZ; j++) for (int i = 0; i < PX; i++) {
      const u32 a = (u32)(j * (PX + 1) + i);
      // (cut the shorter way across)
      if (dist(q.v[a].p, q.v[a + PX + 2].p) < dist(q.v[a + 1].p, q.v[a + PX + 1].p)) { Maker::tri(q, a, a + 1, a + PX + 2); Maker::tri(q, a, a + PX + 2, a + PX + 1); }
      else { Maker::tri(q, a, a + 1, a + PX + 1); Maker::tri(q, a + 1, a + PX + 2, a + PX + 1); }
    }
    // (which way it looks: by its triangles, but not the seam's, where the other half goes on)
    std::vector<vec3> sum(q.v.size());
    for (size_t t = 0; t + 2 < q.i.size(); t += 3) { const vec3 c = cross(q.v[q.i[t + 1]].p - q.v[q.i[t]].p, q.v[q.i[t + 2]].p - q.v[q.i[t]].p); for (int e = 0; e < 3; e++) sum[q.i[t + e]] += c; }
    for (size_t v = 0; v < q.v.size(); v++) if (length2(sum[v]) > 1e-18f) {
      const vec3 b = q.v[v].n, n = normalize(sum[v]);
      const float w = smooth(0.0f, 0.30f, std::fabs(b.y));
      q.v[v].n = normalize(mix(b, n, 0.25f + 0.75f * w));
    }
  }
  // ---- the two caps, bound in, and what comes out of them
  auto stub = [&](vec2 a, vec2 b, u32 seed) {
    std::vector<vec3> l;
    const int n = 14;
    for (int i = 0; i <= n; i++) { const float t = (float)i / n; const vec2 s = mix(a, b, t) + vec2(0.0016f * std::sin(t * 3), 0); l.push_back(onPack(s, 0.0028f)); }
    // (from under the last turn of tape: it lies as deep there as the canvas does)
    const float low = onPack(b, 0.0030f).y;
    const float under = low - 0.0036f;
    for (int i = 0; i <= n; i++) { const float t = (float)i / n; l[i].y = t < 0.45f ? mixf(under, low + 0.0026f, smooth(0.0f, 0.45f, t)) : mixf(low + 0.0026f, low, smooth(0.45f, 1.0f, t)); }
    k.tube(l, [](float t) { return mixf(0.0078f, 0.0040f, smooth(0.1f, 0.94f, t)) * (t > 0.985f ? 0.8f : 1); }, 14, [seed](const Dot& d) {
      const float turn = d.at.y * 118 + d.at.x * 20, f = std::fabs(std::fmod(turn + 50, 1.0f) - 0.5f) * 2;
      Look l = tapeLook(d.at.y * 0.4f + d.at.x, d.at.y, 0.35f + 0.5f * n2(d.at.x * 180, d.at.y * 260, seed) + 0.25f * f, seed, d.ao);
      l.h = 0.55f * smooth(0.0f, 0.22f, std::fmod(turn + 50, 1.0f)) - 0.35f * std::fmod(turn + 50, 1.0f) + 0.25f * n2(d.at.x * 200, d.at.y * 320, seed + 3);
      return l;
    }, 1, [seed](float u, float v) { return 0.0007f * n2(std::cos(u * TAU) * 1.4f + v * 90, std::sin(u * TAU) * 1.4f, seed + 8); });
  };
  stub(S0a, S0b, 71); stub(S1a, S1b, 72);
  auto lay = [&](const std::vector<vec3>& c, float step) {   // x, z on it, how far over it
    std::vector<vec3> f = curve(c, step), o;
    for (auto& q : f) o.push_back(onPack({q.x, q.y}, q.z));
    return o;
  };
  auto wire = [](vec3 c, float rough, float metal, u32 seed) -> Paint {
    return [=](const Dot& d) { Look l; const float m = fbm3(d.p * 220, seed); l.c = c * (0.86f + 0.22f * m) * (0.45f + 0.55f * smooth(0.2f, 0.8f, d.ao)); l.rough = rough + 0.1f * m; l.metal = metal; return l; };
  };
  // one of bare copper, lacquered
  k.tube(lay({{-0.0022f, 0.0560f, 0.0032f}, {0.002f, 0.070f, 0.0050f}, {0.017f, 0.089f, 0.0030f}, {0.024f, 0.099f, 0.0024f}, {0.018f, 0.1055f, 0.0024f}, {-0.003f, 0.099f, 0.0030f}, {-0.026f, 0.075f, 0.0050f}, {-0.036f, 0.048f, 0.0058f}, {-0.0405f, 0.029f, 0.0030f}, {-0.0415f, 0.0185f, 0.0006f}, {-0.0410f, 0.009f, -0.0035f}}, 0.0028f),
         [](float) { return 0.00095f; }, 7, wire({0.62f, 0.27f, 0.13f}, 0.36f, 0.55f, 81), 1.0f);
  // ...and two in their coats, one round the other: out of its cap, away under the tape, out behind it and into its plug
  auto pair_ = [&](const std::vector<vec3>& l) {
    std::vector<vec3> a, b;
    vec3 side = normalize(cross(l[1] - l[0], {0, 1, 0}));
    float run = 0;
    for (size_t i = 0; i < l.size(); i++) {
      const vec3 d = normalize(l[std::min(i + 1, l.size() - 1)] - l[i ? i - 1 : 0]);
      side = normalize(side - d * dot(side, d));
      if (i) run += dist(l[i], l[i - 1]);
      const vec3 up = cross(d, side), o = side * std::cos(run * TAU / 0.0125f) + up * std::sin(run * TAU / 0.0125f);
      a.push_back(l[i] + o * 0.00098f); b.push_back(l[i] - o * 0.00098f);
    }
    k.tube(a, [](float) { return 0.00100f; }, 6, wire({0.62f, 0.035f, 0.020f}, 0.42f, 0, 83)); k.tube(b, [](float) { return 0.00100f; }, 6, wire({0.86f, 0.52f, 0.035f}, 0.42f, 0, 85));
  };
  pair_(lay({{0.0428f, 0.0530f, 0.0034f}, {0.048f, 0.068f, 0.0054f}, {0.057f, 0.085f, 0.0034f}, {0.070f, 0.0935f, 0.0030f}, {0.084f, 0.090f, 0.0032f}, {0.093f, 0.074f, 0.0040f}, {0.097f, 0.052f, 0.0052f}, {0.102f, 0.032f, 0.0040f}, {0.103f, 0.018f, 0.0026f}, {0.1015f, 0.006f, -0.0010f}, {0.100f, -0.004f, -0.0040f}}, 0.0021f));
  pair_(lay({{0.0965f, -0.040f, -0.0040f}, {0.096f, -0.049f, -0.0004f}, {0.097f, -0.062f, 0.0050f}, {0.0955f, -0.078f, 0.0085f}, {0.087f, -0.0895f, 0.0072f}, {0.078f, -0.0900f, 0.0046f}, {0.0715f, -0.086f, 0.0044f}}, 0.0021f));
  {
    const vec3 a = onPack({0.0735f, -0.0872f}, 0.0044f), b = onPack({0.0540f, -0.0760f}, 0.0042f);
    const float L = dist(a, b);
    k.lathe(a, b - a, {{0, 0.0f}, {0.0002f, 0.0022f}, {0.0010f, 0.0030f}, {0.0050f, 0.0034f}, {0.0054f, 0.0041f}, {0.0078f, 0.0041f}, {0.0082f, 0.0036f}, {L - 0.003f, 0.0036f}, {L - 0.0006f, 0.0030f}, {L, 0.0f}}, 14, rubber({0.020f, 0.020f, 0.021f}, 91, 0.5f));
    // its lamp: small, red
    vec3 n;
    cushion({0.063f, -0.0812f}, 1, n);
    const vec3 at = mix(a, b, 0.52f) + n * 0.0030f;
    meshes.push_back({"lamp", 0, {}, 60});
    Maker q{meshes.back(), {}};
    q.lathe(at, n, {{0, 0.0017f}, {0.0006f, 0.0016f}, {0.0011f, 0.0011f}, {0.0014f, 0.0f}}, 10, [](const Dot&) { Look l; l.c = {0.30f, 0.012f, 0.010f}; l.rough = 0.2f; return l; }, 0.5f);
  }
}

// ---------------------------------------------------------------- the firing device: x to its lever, y to its plug, z to whoever reads its label
constexpr float PIVOT_X = 0.0250f, PIVOT_Y = 0.0312f, SMALL = 0.84f;   // (drawn larger than it is: SMALL times that)
static void clacker() {
  const vec3 OLIVE = hex(0x50543f), DARK{0.016f, 0.016f, 0.017f};
  meshes.push_back({"clacker", 1, {}});
  Maker k{meshes.back(), {}};
  const std::vector<vec2> plate = rounded({{-0.0250f, -0.0395f, 0.0022f}, {-0.0180f, -0.0440f, 0.0020f}, {0.0135f, -0.0385f, 0.0016f}, {0.0135f, 0.0125f, 0.0045f}, {0.0185f, 0.0214f, 0.0020f}, {0.0263f, 0.0205f, 0.0085f}, {0.0348f, 0.0330f, 0.0085f}, {0.0240f, 0.0430f, 0.0070f}, {0.0160f, 0.0455f, 0.0015f}, {-0.0115f, 0.0455f, 0.0016f}, {-0.0250f, 0.0320f, 0.0016f}}, 5);
  const std::vector<vec2> core = rounded({{-0.0246f, -0.0393f, 0.0022f}, {-0.0178f, -0.0436f, 0.0020f}, {0.0113f, -0.0384f, 0.0016f}, {0.0113f, 0.0410f, 0.0010f}, {0.0190f, 0.0410f, 0.0010f}, {0.0158f, 0.0451f, 0.0015f}, {-0.0113f, 0.0451f, 0.0016f}, {-0.0246f, 0.0318f, 0.0016f}}, 4);
  // (its face: a label, what somebody wrote beside it)
  const Paint green = painted(OLIVE, 101, 0.066f, 0.090f);
  auto face = [=](const Dot& d) {
    Look l = green(d);
    const vec4 s = printAt("scrawl", d.p.y + 0.030f, d.p.x + 0.0246f);
    l.c = mix(l.c, vec3(0.020f, 0.020f, 0.022f), s.w * (1 - l.metal) * smooth(-0.8f, -0.1f, fbm3(d.p * 500, 7)) * 0.9f);
    return l;
  };
  k.plate(plate, 0.0098f, 0.0120f, 0.0008f, face, painted(OLIVE, 103, 0.3f, 0.004f), painted(OLIVE * 0.8f, 104, 0.066f, 0.09f), 1, 2, 0.0016f);
  k.plate(plate, -0.0120f, -0.0098f, 0.0008f, painted(OLIVE * 0.8f, 105, 0.066f, 0.09f), painted(OLIVE, 106, 0.3f, 0.004f), painted(OLIVE, 107, 0.066f, 0.09f), 0.7f, 2, 0.0016f);
  k.plate(core, -0.0099f, 0.0099f, 0, {}, painted(OLIVE * 0.92f, 108, 0.3f, 0.02f), {}, 0.9f);
  // the lid over its works, a line round it, held by six screws
  k.plate(rounded({{-0.0220f, -0.0365f, 0.0024f}, {-0.0171f, -0.0400f, 0.0016f}, {0.0107f, -0.0352f, 0.0016f}, {0.0107f, 0.0180f, 0.0030f}, {0.0150f, 0.0268f, 0.0030f}, {0.0150f, 0.0420f, 0.0020f}, {-0.0104f, 0.0420f, 0.0016f}, {-0.0220f, 0.0304f, 0.0016f}}, 4), 0.0118f, 0.0127f, 0.0005f, face, painted(OLIVE, 109, 0.3f, 0.002f), {}, 1, 1, 0.0010f);
  for (vec2 s : {vec2(-0.0186f, -0.0335f), vec2(0.0074f, -0.0310f), vec2(-0.0187f, 0.0287f), vec2(-0.0086f, 0.0385f), vec2(0.0112f, 0.0385f), vec2(0.0112f, 0.0290f)}) {
    const float turn = s.x * 700;
    const Paint st = steel(111, {0.20f, 0.20f, 0.19f}, 0.40f);
    k.lathe({s.x, s.y, 0.0126f}, {0, 0, 1}, {{0, 0.0024f}, {0.0007f, 0.0024f}, {0.0010f, 0.0021f}, {0.0010f, 0.0f}}, 18, [=](const Dot& d) {
      Look l = st(d);
      // (a hole with six sides in its head)
      const vec2 q{d.p.x - s.x, d.p.y - s.y};
      float in = 0;
      for (int a = 0; a < 3; a++) in = std::max(in, std::fabs(q.x * std::cos(turn + a * PI / 3) + q.y * std::sin(turn + a * PI / 3)));
      if (d.n.z > 0.8f) { const float hole = smooth(0.00118f, 0.00104f, in); l.c = mix(l.c, vec3(0.010f, 0.010f, 0.010f), hole); l.metal *= 1 - hole; l.rough = mixf(l.rough, 0.8f, hole); l.h -= 0.5f * hole; }
      return l;
    }, 1.6f);
  }
  // the label
  {
    const float w = 0.022f, h = 0.037f, cx = -0.0036f, cy = -0.0072f;
    auto marks = std::make_shared<Marks>(16, w, h, 0.003f, 0.016f, 0.00016f, 0.9f, 1.4f, 77);
    k.at = translation({cx, cy, 0});
    k.plate(rounded({{-w / 2, -h / 2, 0.0011f}, {w / 2, -h / 2, 0.0011f}, {w / 2, h / 2, 0.0011f}, {-w / 2, h / 2, 0.0011f}}, 3), 0.0126f, 0.01305f, 0.00015f, [=](const Dot& d) {
      const vec4 q = printAt("label", d.p.y - cy + h / 2, d.p.x - cx + w / 2);
      const float mid = fbm3(d.p * 160, 121), fine = fbm3(d.p * 900, 123, 3);
      Look l;
      l.c = q.w > 0 ? q.xyz() * (1 + 0.12f * mid) : vec3(0.010f); l.rough = 0.40f + 0.08f * mid + 0.05f * fine; l.h = 0.02f * luma(q.xyz());
      const float gone = std::max(sat(marks->at(d.at) * 1.5f - 0.4f), smooth(0.62f, 0.72f, d.e * 0.35f + 0.55f * mid + 0.45f * fine));
      l.c = mix(l.c, vec3(0.50f, 0.49f, 0.47f), gone * 0.85f); l.metal = gone * 0.85f; l.rough = mixf(l.rough, 0.34f, gone);
      l.c = mix(l.c, l.c * 0.72f + vec3(0.012f, 0.010f, 0.007f), sat(0.4f + mid));
      return l;
    }, painted(OLIVE, 125, 0.12f, 0.001f), {}, 2.1f, 1);
    k.at = {};
  }
  // where the plug goes in: a square shoulder, and the plug itself, its number on it
  k.at = trs({0.0030f, 0.0440f, 0}, axisAngle({1, 0, 0}, -PI / 2));
  k.plate(rounded({{-0.0105f, -0.0092f, 0.0014f}, {0.0105f, -0.0092f, 0.0014f}, {0.0105f, 0.0092f, 0.0014f}, {-0.0105f, 0.0092f, 0.0014f}}, 3), 0, 0.0052f, 0.0007f, painted(OLIVE, 131, 0.022f, 0.02f), painted(OLIVE, 132, 0.08f, 0.006f), {}, 1, 1);
  k.at = {};
  const Paint black = rubber({0.022f, 0.022f, 0.023f}, 141, 0.56f);
  const float R = 0.0088f;
  k.lathe({0.0030f, 0.0490f, 0}, {0, 1, 0}, {{0, 0.0090f}, {0.0042f, 0.0090f}, {0.0047f, 0.0081f}, {0.0058f, 0.0081f}, {0.0063f, 0.0088f}, {0.0086f, 0.0088f}, {0.0091f, 0.0079f}, {0.0480f, 0.0075f}, {0.0484f, 0.0069f}, {0.0494f, 0.0069f}, {0.0498f, 0.0077f}, {0.0522f, 0.0077f}, {0.0526f, 0.0070f}, {0.0536f, 0.0070f}, {0.0540f, 0.0076f}, {0.0575f, 0.0073f}, {0.0602f, 0.0060f}, {0.0616f, 0.0038f}, {0.0620f, 0.0f}}, 30, [=](const Dot& d) {
    Look l = black(d);
    // (its number runs up the side that is seen)
    const float a = std::atan2(d.p.x - 0.0030f, d.p.z), round_ = a * 0.0078f;
    const vec4 q = printAt("plug", d.p.y - 0.0610f, 0.0030f + round_);
    const float take = q.w * smooth(-0.6f, 0.05f, fbm3(d.p * 420, 143)) * (std::fabs(a) < 1.2f ? 1 : 0);
    l.c = mix(l.c, vec3(0.62f, 0.60f, 0.54f), take * 0.88f); l.rough = mixf(l.rough, 0.6f, take);
    return l;
  }, 1.15f);
  (void)R;
  // the cap that goes over it when it is not in use, on its strap
  k.tube(curve({{-0.0055f, 0.0535f, 0.0030f}, {-0.0100f, 0.0545f, 0.0046f}, {-0.0157f, 0.0580f, 0.0054f}, {-0.0191f, 0.0645f, 0.0052f}, {-0.0181f, 0.0712f, 0.0044f}, {-0.0151f, 0.0745f, 0.0040f}}, 0.0016f), [](float) { return 0.00155f; }, 9, black, 0.9f);
  k.at = trs({-0.0127f, 0.0740f, 0.0040f}, axisAngle({0, 0, 1}, 0.30f) * axisAngle({1, 0, 0}, -PI / 2));
  {
    std::vector<vec2> l;
    // (ribbed, for cold fingers)
    for (vec2 q : rounded({{-0.0076f, -0.0076f, 0.0022f}, {0.0076f, -0.0076f, 0.0022f}, {0.0076f, 0.0076f, 0.0022f}, {-0.0076f, 0.0076f, 0.0022f}}, 3)) l.push_back(q);
    std::vector<vec2> rib;
    for (size_t i = 0; i < l.size(); i++) {
      const vec2 a = l[i], b = l[(i + 1) % l.size()], d = normalize(b - a), o{d.y, -d.x};
      rib.push_back(a);
      const float n = length(b - a);
      if (n > 0.006f) for (int r = 0; r < 5; r++) { const float t = 0.0012f + (n - 0.0024f) * (r + 0.18f) / 5, w = (n - 0.0024f) / 5 * 0.62f; rib.push_back(a + d * t); rib.push_back(a + d * (t + w * 0.18f) + o * 0.0008f); rib.push_back(a + d * (t + w * 0.82f) + o * 0.0008f); rib.push_back(a + d * (t + w)); }
    }
    k.plate(rib, 0, 0.0150f, 0.0011f, black, black, black, 0.85f, 1);
  }
  k.at = {};
  // what the lever works on: a block, a boot of rubber in folds round its rod
  k.plate(rounded({{0.0110f, -0.0300f, 0.0010f}, {0.0172f, -0.0270f, 0.0020f}, {0.0180f, 0.0110f, 0.0030f}, {0.0135f, 0.0170f, 0.0010f}, {0.0110f, 0.0170f, 0.0010f}}, 3), -0.0078f, 0.0078f, 0.0008f, rubber(DARK, 151, 0.55f), rubber(DARK, 152, 0.55f), rubber(DARK, 153, 0.55f), 0.7f, 1);
  {
    std::vector<vec2> l{{0, 0.0062f}};
    for (int r = 0; r < 4; r++) { const float y = 0.0010f + r * 0.0024f; l.push_back({y, 0.0050f - r * 0.0002f}); l.push_back({y + 0.0009f, 0.0067f - r * 0.0003f}); l.push_back({y + 0.0015f, 0.0067f - r * 0.0003f}); }
    l.push_back({0.0104f, 0.0044f}); l.push_back({0.0108f, 0.0f});
    k.lathe({0.0160f, -0.0075f, 0}, {1, -0.05f, 0}, l, 18, rubber({0.018f, 0.018f, 0.019f}, 155, 0.6f), 0.8f);
  }
  // the pin the lever turns on
  k.lathe({PIVOT_X, PIVOT_Y, -0.0130f}, {0, 0, 1}, {{0, 0}, {0, 0.0026f}, {0.0006f, 0.0032f}, {0.0012f, 0.0032f}, {0.0012f, 0.0022f}, {0.0248f, 0.0022f}, {0.0248f, 0.0032f}, {0.0254f, 0.0032f}, {0.0260f, 0.0026f}, {0.0260f, 0}}, 16, steel(161, {0.24f, 0.235f, 0.22f}, 0.38f), 0.9f);

  // ---- the lever, about its pin: two cheeks and the back the palm lies on
  meshes.push_back({"lever", 1, {}});
  Maker v{meshes.back(), {}};
  const std::vector<vec2> cheek = rounded({{0.0066f, -0.0808f, 0.0024f}, {0.0112f, -0.0800f, 0.0010f}, {0.0094f, -0.0100f, 0.0100f}, {0.0086f, 0.0084f, 0.0080f}, {-0.0082f, 0.0084f, 0.0080f}, {-0.0082f, -0.0090f, 0.0050f}, {-0.0010f, -0.0220f, 0.0100f}, {0.0040f, -0.0790f, 0.0014f}}, 5);
  for (float s : {-1.0f, 1.0f}) {
    const float a = s > 0 ? 0.0076f : -0.0094f;
    v.plate(cheek, a, a + 0.0018f, 0.0004f, painted(OLIVE * (s > 0 ? 1.0f : 0.8f), s > 0 ? 171 : 172, 0.022f, 0.092f, 1.4f), painted(OLIVE * 0.8f, 173, 0.2f, 0.002f, 1.2f), painted(OLIVE * 0.8f, 174, 0.022f, 0.092f), s > 0 ? 1 : 0.6f, 1, 0.0010f);
  }
  {
    // its back: a strip from one cheek over to the other, its long edges taken off, turned out a little at the end
    std::vector<vec2> in, l;
    for (int i = 0; i <= 22; i++) {
      const float t = i / 22.0f, y = mixf(0.0062f, -0.0850f, t), x = mixf(0.0092f, 0.0120f, t) - 0.0030f * sq(smooth(0.10f, 0.0f, t)) + 0.0034f * sq(smooth(0.88f, 1.0f, t));
      l.push_back({x + 0.0010f, y}); in.push_back({x - 0.0010f, y - 0.0004f * t});
    }
    // (counter-clockwise: up its outside, down its inside)
    std::vector<vec2> o;
    for (size_t i = l.size(); i--;) o.push_back(l[i]);
    for (auto& q : in) o.push_back(q);
    const Paint out = painted(OLIVE, 181, 0.19f, 0.020f, 1.8f), inner = painted(OLIVE * 0.6f, 182, 0.19f, 0.020f, 0.3f);
    const float up = 0.0914f;
    v.plate(o, -0.0100f, 0.0100f, 0.0009f, painted(OLIVE, 183, 0.02f, 0.092f, 1.6f), [=](const Dot& d) {
      Dot q = d;
      // (the palm is on its back: rubbed all over it, most of all along its edges and at its end)
      if (d.at.x < up) { q.e = std::max(d.e, 0.10f + 0.55f * smooth(0.0072f, 0.0092f, std::fabs(d.p.z)) + 0.40f * smooth(-0.074f, -0.084f, d.p.y)); return out(q); }
      return inner(q);
    }, painted(OLIVE, 184, 0.02f, 0.092f), 1.05f, 2);
  }
  // ---- the bail: a loop of wire that is swung in under the lever to make it safe. About where it is held
  meshes.push_back({"bail", 1, {}});
  Maker b{meshes.back(), {}};
  std::vector<vec3> loop;
  for (vec2 q : rounded({{-0.0062f, 0.0040f, 0}, {-0.0062f, -0.0215f, 0.0028f}, {0.0062f, -0.0215f, 0.0028f}, {0.0062f, 0.0040f, 0}}, 5)) loop.push_back({q.x, q.y, 0});
  std::vector<vec3> fine_;
  for (size_t i = 0; i + 1 < loop.size(); i++) { const int n = std::max(1, (int)(dist(loop[i], loop[i + 1]) / 0.004f)); for (int s = 0; s < n; s++) fine_.push_back(mix(loop[i], loop[i + 1], (float)s / n)); }
  fine_.push_back(loop.back());
  b.tube(fine_, [](float) { return 0.00105f; }, 8, steel(191), 0.9f);
}

// ---------------------------------------------------------------- a flare: x to the end that burns. Its tube is pale: the game says which colour it is
static void flare() {
  meshes.push_back({"flare", 1, {}});
  Maker k{meshes.back(), {}};
  const float A = -0.0780f, B = 0.0700f, R = 0.0118f;
  std::vector<vec3> l;
  for (int i = 0; i <= 30; i++) l.push_back({mixf(A, B, i / 30.0f), 0, 0});
  constexpr int RIBS = 20;
  // (its ribs: from its cap to where its print begins)
  auto ribs = [](float along) { return smooth(0.006f, 0.010f, along) * smooth(0.071f, 0.067f, along); };
  k.tube(l, [=](float) { return R; }, RIBS * 4, [=](const Dot& d) {
    Look o;
    const float mid = fbm3(d.p * 120, 201), fine = fbm3(d.p * 640, 203, 3), rib = ribs(d.at.y), wave = std::cos(d.at.x / (TAU * R) * TAU * RIBS);
    o.c = vec3(0.60f) * (1 + 0.10f * mid + 0.05f * fine) * (1 - 0.35f * rib * smooth(0.1f, -0.7f, wave)); o.rough = 0.44f + 0.08f * mid + 0.05f * fine; o.h = 0.012f * fine;
    // (rubbed pale where the ribs stand out)
    o.c = mix(o.c, vec3(0.78f), rib * smooth(0.75f, 1.0f, wave) * sat(0.35f + 0.6f * mid) * 0.5f);
    // its print, twice round it, between the ribs and the end that burns
    for (float turn : {0.004f, 0.041f}) { const vec4 w = printAt("flare", d.at.y - 0.0745f, d.at.x - turn); const float take = w.w * smooth(-0.7f, 0.0f, fine + 0.3f * mid); o.c = mix(o.c, vec3(0.012f), take * 0.9f); }
    const float dirt = sat((0.75f - d.ao) * 1.5f + 0.22f * mid);
    o.c = mix(o.c, vec3(0.05f, 0.045f, 0.035f), dirt * 0.55f);
    // (scorched where it meets its mouth)
    o.c = mix(o.c, vec3(0.018f, 0.016f, 0.014f), smooth(B - 0.014f, B - 0.001f, d.p.x + 0.004f * mid) * 0.85f);
    return o;
  }, 1.0f, [=](float u, float along) { return -0.00095f * ribs(along) * smooth(0.25f, -0.35f, std::cos(u * TAU * RIBS)); }, false);
  // its cap and its mouth: whatever colour it burns in
  meshes.push_back({"flarecap", 1, {}});
  Maker c{meshes.back(), {}};
  c.lathe({A - 0.0165f, 0, 0}, {1, 0, 0}, {{0, 0}, {0, 0.0096f}, {0.0012f, 0.0116f}, {0.0026f, 0.0127f}, {0.0046f, 0.0127f}, {0.0052f, 0.0119f}, {0.0066f, 0.0119f}, {0.0072f, 0.0127f}, {0.0155f, 0.0127f}, {0.0168f, 0.0116f}}, 30, rubber({0.020f, 0.020f, 0.021f}, 211, 0.55f), 0.7f);
  c.lathe({B - 0.0004f, 0, 0}, {1, 0, 0}, {{0, 0.0116f}, {0.0008f, 0.0133f}, {0.0184f, 0.0133f}, {0.0205f, 0.0124f}, {0.0205f, 0.0104f}, {0.0110f, 0.0097f}, {0.0108f, 0.0f}}, 32, [=](const Dot& d) {
    Look o = steel(213, {0.16f, 0.155f, 0.15f}, 0.45f)(d);
    const float in = length(vec2(d.p.y, d.p.z)) < 0.0108f ? 1.0f : 0.0f, ash = fbm3(d.p * 420, 215);
    o.c = mix(o.c, vec3(0.30f, 0.28f, 0.26f) * (0.7f + 0.6f * ash), in * 0.8f); o.metal *= 1 - in; o.rough = mixf(o.rough, 0.95f, in);
    o.c = mix(o.c, vec3(0.010f), smooth(B + 0.008f, B + 0.019f, d.p.x) * (1 - in) * 0.8f);
    return o;
  }, 0.7f);
  // what burns in its mouth: white, the game says how brightly and in which colour
  meshes.push_back({"ember", 1, {}, 60});
  Maker e{meshes.back(), {}};
  e.lathe({B + 0.0106f, 0, 0}, {1, 0, 0}, {{0, 0.0098f}, {0.0030f, 0.0088f}, {0.0052f, 0.0060f}, {0.0062f, 0.0030f}, {0.0064f, 0}}, 18, [](const Dot& d) { Look o; o.c = vec3(0.80f) * (0.75f + 0.35f * fbm3(d.p * 500, 217)); o.rough = 0.9f; return o; }, 0.25f);
}

// ---------------------------------------------------------------- the blowtorch: a bottle of gas, y up its middle, 0 where it is screwed into its valve
constexpr float TR = 0.0365f;                      // how wide the bottle is
static const vec3 BEND = normalize(vec3(0.25f, 0, -0.97f)), KNOB = normalize(vec3(0.62f, 0, 0.78f));   // the way its pipe leans, the way its knob looks
static vec3 mouthOf(vec3& way) { way = normalize(vec3(0, std::cos(0.62f), 0) + BEND * std::sin(0.62f)); return vec3(0, 0.0660f, 0) + BEND * 0.0095f + vec3(0, 0.0170f, 0) + way * 0.0830f; }
static void torch() {
  meshes.push_back({"torch", 2, {}});
  Maker k{meshes.back(), {}};
  // ---- the bottle: blue enamel, its label round the front of it
  {
    std::vector<vec2> l{{0, 0}, {0.0010f, 0.0290f}, {0.0060f, 0.0345f}, {0.0110f, TR}, {0.0114f, TR + 0.0012f}, {0.0140f, TR + 0.0012f}, {0.0144f, TR}, {0.1450f, TR}, {0.1454f, TR + 0.0010f}, {0.1478f, TR + 0.0010f}, {0.1482f, TR}};
    // (its shoulder: round, in to the neck)
    for (int i = 1; i <= 9; i++) { const float a = PI / 2 * i / 9; l.push_back({0.1482f + 0.0270f * std::sin(a), 0.0135f + (TR - 0.0135f) * std::cos(a)}); }
    l.push_back({0.1840f, 0.0132f});
    // (where on it one is: how far round from the middle of its label, how high)
    const float mid = std::atan2(1.0f, -0.45f);
    k.lathe({0, -0.1840f, 0}, {0, 1, 0}, l, 64, [=](const Dot& d) {
      Look o;
      const float big = fbm3(d.p * 30, 301), fine = fbm3(d.p * 420, 303), grit = noise3(d.p * 1100, 305), y = d.p.y + 0.1840f, r = length(vec2(d.p.x, d.p.z));
      o.c = vec3(0.016f, 0.050f, 0.150f) * (1 + 0.12f * big); o.rough = 0.26f + 0.06f * big + 0.03f * fine; o.h = 0.008f * grit;
      const float turn = std::remainder(std::atan2(d.p.z, d.p.x) - mid, TAU), x = -turn * TR;
      const vec4 q = r > TR - 0.003f ? printAt("gas", x + 0.075f, 0.1430f - y) : vec4();
      if (q.w > 0) { const float worn = smooth(0.80f, 0.90f, fbm3(d.p * 95, 307, 5) * 0.62f + 0.5f + 0.10f * fine); o.c = mix(o.c, q.xyz() * (0.90f + 0.06f * big), q.w * (1 - worn * 0.85f)); o.rough = mixf(o.rough, 0.40f, q.w); o.h += 0.05f * q.w * (1 - worn); }
      // (chipped along its two beads and where it has been knocked about; the dirt of a workshop low down on it)
      const float bead = std::exp(-std::min(std::fabs(y - 0.0125f), std::fabs(y - 0.1466f)) / 0.0011f), chip = smooth(0.66f, 0.75f, bead * 0.62f + 0.42f * fbm3(d.p * 160, 309) + 0.22f * fine);
      o.c = mix(o.c, vec3(0.36f, 0.35f, 0.33f), chip); o.metal = chip; o.rough = mixf(o.rough, 0.42f, chip); o.h -= 0.04f * chip;
      const float dirt = sat((0.72f - d.ao) * 1.4f) * 0.8f + 0.22f * sat(0.5f + big) * smooth(0.09f, 0.0f, y);
      o.c = mix(o.c, vec3(0.030f, 0.026f, 0.020f), sat(dirt)); o.rough = mixf(o.rough, 0.8f, sat(dirt)); o.metal *= 1 - sat(dirt);
      return o;
    }, 1.0f);
  }
  // ---- its valve: turned out of steel, a collar that is gripped to screw it on
  const Paint bare = steel(321, {0.40f, 0.385f, 0.355f}, 0.36f), dark = steel(323, {0.20f, 0.19f, 0.18f}, 0.44f);
  k.lathe({0, -0.0060f, 0}, {0, 1, 0}, {{0, 0.0120f}, {0, 0.0136f}, {0.0010f, 0.0146f}, {0.0170f, 0.0146f}, {0.0176f, 0.0140f}, {0.0180f, 0.0140f}, {0.0184f, 0.0170f}, {0.0196f, 0.0182f}, {0.0300f, 0.0182f}, {0.0314f, 0.0170f}, {0.0332f, 0.0118f}, {0.0350f, 0.0110f}, {0.0450f, 0.0110f}, {0.0460f, 0.0100f}, {0.0464f, 0.0078f}, {0.0560f, 0.0076f}, {0.0568f, 0.0068f}, {0.0568f, 0.0050f}}, 40, [=](const Dot& d) {
    const float y = d.p.y + 0.0060f, w = std::atan2(d.p.z, d.p.x), r = length(vec2(d.p.x, d.p.z));
    Look o = bare(d);
    // (milled where it is gripped)
    if (y > 0.0200f && y < 0.0296f && r > 0.0178f) { const float g = std::cos(w * 46); o.h += 0.16f * g; o.c = o.c * (0.80f + 0.20f * g); }
    if (y > 0.002f && y < 0.016f) o.c = o.c * 0.86f;
    return o;
  }, 1.15f);
  // ---- the pipe: up, over to the side, on
  vec3 way;
  const vec3 end = mouthOf(way), into = end - way * 0.0700f;
  k.tube(curve({{0, 0.0480f, 0}, {0, 0.0600f, 0}, vec3(0, 0.0690f, 0) + BEND * 0.0012f, vec3(0, 0.0785f, 0) + BEND * 0.0072f, into, into + way * 0.0100f}, 0.0024f), [](float) { return 0.0050f; }, 18, [=](const Dot& d) {
    // (the heat has run back into it: straw, brown, blue)
    Look o = bare(d);
    const float h = sat(1 - dist(d.p, into) / 0.030f);
    o.c = mix(o.c, mix(vec3(0.42f, 0.27f, 0.12f), vec3(0.13f, 0.11f, 0.24f), smooth(0.35f, 0.85f, h)), smooth(0.05f, 0.4f, h) * 0.75f);
    return o;
  }, 1.0f, {}, false);
  // ---- its nozzle: black, ribbed under the thumb of whoever screws it on, burnt grey at its mouth
  k.lathe(into - way * 0.0012f, way, {{0, 0.0052f}, {0, 0.0074f}, {0.0012f, 0.0086f}, {0.0075f, 0.0086f}, {0.0090f, 0.0108f}, {0.0104f, 0.0113f}, {0.0690f, 0.0113f}, {0.0704f, 0.0106f}, {0.0704f, 0.0093f}, {0.0420f, 0.0088f}, {0.0420f, 0}}, 34, [=](const Dot& d) {
    const float along = dot(d.p - into, way), out = length(d.p - into - way * along);
    Look o = rubber({0.017f, 0.017f, 0.018f}, 331, 0.50f)(d);
    if (out > 0.0100f && along > 0.010f) { const float g = std::cos(along * TAU / 0.0022f); if (along < 0.050f) o.h += 0.09f * g; o.metal = 0.35f; o.rough = 0.40f; }
    if (along > 0.058f || out < 0.0098f) {
      const float h = smooth(0.054f, 0.069f, along), ash = fbm3(d.p * 520, 333);
      Look b = dark(d);
      b.c = mix(b.c, mix(vec3(0.16f, 0.12f, 0.20f), vec3(0.33f, 0.31f, 0.29f) * (0.8f + 0.4f * ash), smooth(0.4f, 1.0f, h)), 0.8f); b.rough = 0.55f;
      o.c = mix(o.c, b.c, h); o.metal = mixf(o.metal, 0.6f, h); o.rough = mixf(o.rough, b.rough, h);
    }
    return o;
  }, 1.05f);
  // ---- its knob: a black star on a stem
  {
    const float y = 0.0182f;
    k.lathe(vec3(0, y, 0) + KNOB * 0.0165f, KNOB, {{0, 0.0058f}, {0.0022f, 0.0058f}, {0.0026f, 0.0040f}, {0.0100f, 0.0040f}}, 16, bare, 0.9f);
    const vec3 up{0, 1, 0}, side = normalize(cross(up, KNOB));
    mat3 r; r.c[0] = side; r.c[1] = up; r.c[2] = KNOB;
    k.at = trs(vec3(0, y, 0) + KNOB * 0.0255f, toQuat(r) * axisAngle({0, 0, 1}, 0.35f));
    std::vector<vec2> star;
    for (int i = 0; i < 72; i++) { const float a = TAU * i / 72, l = 0.0128f + 0.0027f * std::cos(a * 6) - 0.0008f * std::cos(a * 12); star.push_back({std::cos(a) * l, std::sin(a) * l}); }
    const Paint black = rubber({0.016f, 0.016f, 0.017f}, 341, 0.46f);
    k.plate(star, 0, 0.0135f, 0.0018f, [=](const Dot& d) { Look o = black(d); const vec2 q{d.at.x - 0.0155f, d.at.y - 0.0155f}; const float l = length(q); if (l < 0.0040f) { o.c = vec3(0.30f, 0.29f, 0.27f); o.metal = 1; o.rough = 0.4f; o.h -= 0.25f * smooth(0.0040f, 0.0034f, l); } return o; }, black, black, 0.95f, 2);
    k.at = {};
  }
}

// ---------------------------------------------------------------- each part's place on its sheet
static void layOut(int sheet) {
  std::vector<Part*> all;
  for (auto& m : meshes) if (m.sheet == sheet) for (auto& p : m.parts) all.push_back(&p);
  std::sort(all.begin(), all.end(), [](const Part* a, const Part* b) { return a->h * a->fine > b->h * b->fine; });
  float lo = 200, hi = 40000;
  // (as fine as will go on it: rows, the tallest first; whatever is longer one way than the sheet is laid across it already)
  auto fits = [&](float d, bool keep) {
    constexpr int G = 5;
    struct Shelf { int y, h, x; };
    std::vector<Shelf> s;
    int y = G;
    for (Part* p : all) {
      const int w = std::max(4, (int)std::ceil(p->w * d * p->fine)) + 1, h = std::max(4, (int)std::ceil(p->h * d * p->fine)) + 1;
      Shelf* at = nullptr;
      for (auto& q : s) if (q.x + w + G <= N && h <= q.h && (!at || q.h < at->h)) at = &q;
      if (!at) { if (w + G * 2 > N || y + h + G > N) return false; s.push_back({y, h, G}); y += h + G; at = &s.back(); }
      if (keep) p->x = at->x, p->y = at->y, p->pw = w, p->ph = h, p->dens = d * p->fine;
      at->x += w + G;
      // (what is left under a low one, for others as low)
      if (at->h - h > 14) { const Shelf under{at->y + h + G, at->h - h - G, at->x - w - G}; const int from = under.x; (void)from; }
    }
    return true;
  };
  for (int k = 0; k < 40; k++) { const float m = (lo + hi) / 2; (fits(m, false) ? lo : hi) = m; }
  fits(lo, true);
  std::printf("sheet %d: %zu parts, %.2f dots a mm\n", sheet, all.size(), lo / 1000);
}
struct Texel { vec3 c; float rough = 0.6f, metal = 0, ao = 1; vec3 n{0, 0, 1}; bool on = false; float h = 0; };

int main(int argc, char** argv) {
  if (argc < 4) { std::printf("kit <raw dir> <kit.bin> <kit.tex> [--fast]\n"); return 1; }
  for (int i = 4; i < argc; i++) fast |= std::string(argv[i]) == "--fast";
  const std::string raw = argv[1];
  {
    Bytes f;
    if (!readFile((raw + "/kit-print.raw").c_str(), f)) { std::printf("no kit-print.raw: tools/kit.mjs first\n"); return 1; }
    Reader r(f.data(), f.size());
    r.get<u32>();
    const u32 n = r.get<u32>();
    for (u32 k = 0; k < n; k++) { const std::string name = r.str(); Print& p = prints[name]; p.w = r.get<float>(); p.h = r.get<float>(); p.nx = (int)r.get<u32>(); p.ny = (int)r.get<u32>(); r.list(p.px, (size_t)p.nx * p.ny * 4); }
  }
  satchel();
  clacker();
  flare();
  torch();
  constexpr int SHEETS = 3;
  for (int s = 0; s < SHEETS; s++) layOut(s);
  // ---- where each stands while its light is worked out (the lever and the bail are on the clacker)
  std::map<std::string, mat4> stands;
  const float REST = 0.125f;
  stands["lever"] = trs({PIVOT_X, PIVOT_Y, 0}, axisAngle({0, 0, 1}, REST));
  // (and the flare by itself, far from both)
  stands["flare"] = stands["flarecap"] = stands["ember"] = trs({0.5f, 0, 0}, quat());
  stands["bail"] = trs({-0.0010f, -0.0410f, 0.0f}, axisAngle({0, 1, 0}, 0.45f));
  std::vector<Texel> px((size_t)N * N * SHEETS);
  size_t tris = 0;
  for (int s = 0; s < SHEETS; s++) {
    Bvh all;
    for (auto& m : meshes) if (m.sheet == s) { const mat4 at = stands.count(m.name) ? stands[m.name] : mat4(); for (auto& p : m.parts) { for (size_t i = 0; i + 2 < p.i.size(); i += 3) all.t.push_back({point(at, p.v[p.i[i]].p), point(at, p.v[p.i[i + 1]].p), point(at, p.v[p.i[i + 2]].p), 0}); tris += p.i.size() / 3; } }
    all.build();
    for (auto& m : meshes) if (m.sheet == s) for (auto& p : m.parts) {
      const mat4 at = stands.count(m.name) ? stands[m.name] : mat4();
      struct Cover { Dot d; float best = -1e9f; };
      std::vector<Cover> cov((size_t)p.pw * p.ph);
      for (size_t i = 0; i + 2 < p.i.size(); i += 3) {
        const KV *a = &p.v[p.i[i]], *b = &p.v[p.i[i + 1]], *c = &p.v[p.i[i + 2]];
        const vec2 A = a->at * p.dens + vec2(0.5f), B = b->at * p.dens + vec2(0.5f), C = c->at * p.dens + vec2(0.5f);
        const float area = cross(B - A, C - A);
        if (std::fabs(area) < 1e-9f) continue;
        const int x0 = clampv((int)std::floor(std::min(A.x, std::min(B.x, C.x)) - 1.5f), 0, p.pw - 1), x1 = clampv((int)std::ceil(std::max(A.x, std::max(B.x, C.x)) + 1.5f), 0, p.pw - 1), y0 = clampv((int)std::floor(std::min(A.y, std::min(B.y, C.y)) - 1.5f), 0, p.ph - 1), y1 = clampv((int)std::ceil(std::max(A.y, std::max(B.y, C.y)) + 1.5f), 0, p.ph - 1);
        const float la = 1 / std::max(0.5f, length(C - B)), lb = 1 / std::max(0.5f, length(A - C)), lc = 1 / std::max(0.5f, length(B - A));
        for (int y = y0; y <= y1; y++) for (int x = x0; x <= x1; x++) {
          const vec2 q{x + 0.5f, y + 0.5f};
          float u = cross(B - q, C - q) / area, v = cross(C - q, A - q) / area, w = 1 - u - v;
          // (how far outside it is, in dots)
          const float ar = std::fabs(area), in = std::min(u * ar * la, std::min(v * ar * lb, w * ar * lc));
          Cover& t = cov[(size_t)y * p.pw + x];
          if (in < -1.6f || in <= t.best) continue;
          t.best = in;
          u = std::max(u, 0.0f); v = std::max(v, 0.0f); w = std::max(w, 0.0f);
          const float k = 1 / (u + v + w);
          u *= k; v *= k; w *= k;
          t.d.p = a->p * u + b->p * v + c->p * w; t.d.n = normalize(a->n * u + b->n * v + c->n * w); t.d.at = {(q.x - 0.5f) / p.dens, (q.y - 0.5f) / p.dens}; t.d.e = a->e * u + b->e * v + c->e * w;
          if (in < 0.0f) t.best = std::min(t.best, -1e-3f);
        }
      }
      const int rays = fast ? 12 : 72;
      jobs().each(p.ph, [&](int y) {
        Rng r((u64)y * 7919 + p.x * 131 + p.y);
        for (int x = 0; x < p.pw; x++) {
          Cover& t = cov[(size_t)y * p.pw + x];
          if (t.best <= -1e8f) continue;
          const vec3 P = point(at, t.d.p), Nn = normalize(dirOf(at, t.d.n));
          vec3 T, B;
          basisOf(Nn, T, B);
          float open = 0;
          constexpr float FAR_ = 0.042f;
          for (int k = 0; k < rays; k++) {
            const float a = TAU * (k * 0.61803f + r.f()), z = std::sqrt((k + r.f()) / rays), q = std::sqrt(1 - z * z);
            Hit h;
            const vec3 d = T * (std::cos(a) * q) + B * (std::sin(a) * q) + Nn * z;
            if (all.ray(P + Nn * 0.0006f, d, FAR_, h)) open += sq(h.t / FAR_) * 0.8f; else open += 1;
          }
          t.d.ao = std::min(1.0f, open / rays * 1.03f);
          const Look l = p.paint(t.d);
          Texel& o = px[((size_t)s * N + p.y + y) * N + p.x + x];
          o.c = {sat(l.c.x), sat(l.c.y), sat(l.c.z)}; o.rough = clampv(l.rough, 0.06f, 1.0f); o.metal = sat(l.metal); o.ao = t.d.ao; o.h = l.h; o.on = true;
        }
      });
      // its slope, and what lies deeper than what is round it: a little darker
      const float mm = 1000 / p.dens;
      auto H = [&](int x, int y, float own) { x = clampv(x, 0, p.pw - 1); y = clampv(y, 0, p.ph - 1); const Texel& q = px[((size_t)s * N + p.y + y) * N + p.x + x]; return q.on ? q.h : own; };
      const int wide = std::max(1, (int)std::lround(2.2f / mm));
      jobs().each(p.ph, [&](int y) {
        for (int x = 0; x < p.pw; x++) {
          Texel& o = px[((size_t)s * N + p.y + y) * N + p.x + x];
          if (!o.on) continue;
          const float dx = (H(x + 1, y, o.h) - H(x - 1, y, o.h)) / (2 * mm), dy = (H(x, y + 1, o.h) - H(x, y - 1, o.h)) / (2 * mm);
          o.n = normalize(vec3(-clampv(dx, -2.2f, 2.2f), -clampv(dy, -2.2f, 2.2f), 1));
          float sum = 0;
          for (int k = 0; k < 8; k++) sum += H(x + (int)std::lround(std::cos(k * TAU / 8) * wide), y + (int)std::lround(std::sin(k * TAU / 8) * wide), o.h);
          o.ao *= 1 - clampv((sum / 8 - o.h) * 0.45f, -0.10f, 0.45f);
          o.ao = sat(o.ao);
        }
      });
    }
    // (past its own edges it goes on a little, or its neighbours come in from afar)
    for (int step = 0; step < 6; step++) {
      std::vector<std::pair<size_t, Texel>> add;
      for (int y = 0; y < N; y++) for (int x = 0; x < N; x++) {
        const size_t i = ((size_t)s * N + y) * N + x;
        if (px[i].on) continue;
        Texel sum;
        sum.c = {}; sum.rough = sum.metal = sum.ao = 0; sum.n = {};
        int n = 0;
        for (int j = -1; j <= 1; j++) for (int k = -1; k <= 1; k++) if (y + j >= 0 && y + j < N && x + k >= 0 && x + k < N) { const Texel& q = px[((size_t)s * N + y + j) * N + x + k]; if (q.on) sum.c += q.c, sum.rough += q.rough, sum.metal += q.metal, sum.ao += q.ao, sum.n += q.n, n++; }
        if (!n) continue;
        sum.c = sum.c / (float)n; sum.rough /= n; sum.metal /= n; sum.ao /= n; sum.n = normalize(sum.n); sum.on = true;
        add.push_back({i, sum});
      }
      for (auto& [i, t] : add) px[i] = t;
    }
  }
  // ---------------------------------------------------------------- written down
  {
    Writer w;
    w.raw("OGKS", 4); w.put<u32>(N); w.put<u32>(SHEETS);
    for (auto& t : px) { w.put(t.c); w.put(t.rough); w.put(t.n); w.put(t.metal); w.put(t.ao); }
    writeFile((raw + "/kit.sheets").c_str(), w.b.data(), w.b.size());
  }
  MeshBank bank;
  std::vector<std::pair<std::string, int>> names;
  for (auto& m : meshes) {
    std::vector<SVert> v;
    std::vector<u32> i;
    for (auto& p : m.parts) {
      const u32 base = (u32)v.size();
      for (auto& q : p.v) {
        SVert s{};
        s.pos = q.p * (m.sheet == 1 && m.name.compare(0, 5, "flare") && m.name != "ember" ? SMALL : 1.0f);
        s.n[0] = (i8)std::lround(clampv(q.n.x, -1.0f, 1.0f) * 127); s.n[1] = (i8)std::lround(clampv(q.n.y, -1.0f, 1.0f) * 127); s.n[2] = (i8)std::lround(clampv(q.n.z, -1.0f, 1.0f) * 127);
        s.u = (u16)std::lround(clampv((p.x + q.at.x * p.dens + 0.5f) / N, 0.0f, 1.0f) * 65535); s.v = (u16)std::lround(clampv((p.y + q.at.y * p.dens + 0.5f) / N, 0.0f, 1.0f) * 65535);
        s.weight[0] = 255; s.col[0] = s.col[1] = s.col[2] = 128; s.col[3] = 255; s.mat = (u8)p.sheet; s.glow = m.glow;
        v.push_back(s);
      }
      for (u32 k : p.i) i.push_back(base + k);
    }
    const int whole = bank.add(v, i);
    names.push_back({m.name, whole});
    // (for further off: over the same corners, fewer of them)
    if (m.name == "pack") for (int less = 1; less <= 2; less++) {
      SMesh o = bank.list[whole];
      o.index = (u32)bank.i.size();
      u32 base = 0;
      for (auto& p : m.parts) {
        const int sx = p.gy == PZ ? 1 << less : less == 1 ? 2 : 3, sy = p.gy == PZ ? 1 << less : less == 1 ? 3 : 9;
        auto at = [&](int x, int y) { return base + (u32)(std::min(y, p.gy) * (p.gx + 1) + std::min(x, p.gx)); };
        auto tri = [&](u32 a, u32 b, u32 c) {
          const KV &A = p.v[a - base], &B = p.v[b - base], &C = p.v[c - base];
          const vec3 n = cross(B.p - A.p, C.p - A.p);
          if (length2(n) < 1e-20f) return;
          if (dot(n, A.n + B.n + C.n) < 0) std::swap(b, c);
          bank.i.push_back(a); bank.i.push_back(b); bank.i.push_back(c);
        };
        if (p.gx) for (int y = 0; y < p.gy; y += sy) for (int x = 0; x < p.gx; x += sx) { tri(at(x, y), at(x + sx, y), at(x + sx, y + sy)); tri(at(x, y), at(x + sx, y + sy), at(x, y + sy)); }
        base += (u32)p.v.size();
      }
      o.indices = (u32)bank.i.size() - o.index;
      bank.list.push_back(o);
      names.push_back({m.name + std::to_string(less), (int)bank.list.size() - 1});
      std::printf("%s, %d: %u triangles\n", m.name.c_str(), less, o.indices / 3);
    }
    std::printf("%s: %zu corners, %zu triangles\n", m.name.c_str(), v.size(), i.size() / 3);
  }
  {
    Bytes hands;
    readFile((raw + "/kit-hands.raw").c_str(), hands);
    Writer w;
    w.raw("OGKB", 4);
    bank.save(w);
    w.put<u32>((u32)names.size());
    for (auto& [n, k] : names) { w.str(n); w.put<i32>(k); }
    vec3 flameWay; const vec3 flame = mouthOf(flameWay);
    const std::vector<std::pair<const char*, vec3>> places = {{"pivot", vec3(PIVOT_X, PIVOT_Y, 0) * SMALL}, {"lever", {REST, 0.015f, 0}}, {"bail", vec3(-0.0010f, -0.0410f, 0.0f) * SMALL}, {"pack", {PA, PC, PB}}, {"mouth", {0.0895f, 0, 0}}, {"flame", flame}, {"flameWay", flameWay}};
    w.put<u32>((u32)places.size());
    for (auto& [n, p] : places) { w.str(n); w.put(p); }
    if (hands.size() > 4) w.raw(hands.data() + 4, hands.size() - 4); else w.put<u32>(0);
    writeFile(argv[2], w.b.data(), w.b.size());
    std::printf("%s: %.1f MB, %zu triangles\n", argv[2], w.b.size() / 1e6, tris);
  }
  int mips = 0;
  for (int n = N; n >= 4; n /= 2) mips++;
  Writer w;
  w.raw("OGKT", 4); w.put<u32>(N); w.put<u32>(mips); w.put<u32>(SHEETS);
  for (int s = 0; s < SHEETS; s++) {
    std::vector<Texel> t(px.begin() + (size_t)s * N * N, px.begin() + (size_t)(s + 1) * N * N);
    for (int n = N, m = 0; m < mips; m++, n /= 2) {
      Bytes a((size_t)n * n), g((size_t)n * n), x((size_t)n * n);
      jobs().each(n / 4, [&](int by) {
        for (int bx = 0; bx < n / 4; bx++) {
          u8 col[16][4], q[4][16];
          for (int i = 0; i < 16; i++) {
            const Texel& e = t[(size_t)(by * 4 + i / 4) * n + bx * 4 + i % 4];
            const float l = std::max(length(e.n), 1e-3f), var = l < 0.9999f ? (1 - l) / l : 0;
            const vec3 nn = e.n / l;
            for (int k = 0; k < 3; k++) col[i][k] = (u8)std::lround(sat(toScr(e.c[k])) * 255);
            // (what the eye can no longer make out of the relief is roughness)
            col[i][3] = (u8)std::lround(std::sqrt(std::sqrt(sat(sq(sq(e.rough)) + std::min(var, 0.18f) * 1.2f))) * 255);
            q[0][i] = (u8)std::lround(sat(nn.x * 0.5f + 0.5f) * 255); q[1][i] = (u8)std::lround(sat(nn.y * 0.5f + 0.5f) * 255); q[2][i] = (u8)std::lround(sat(e.metal) * 255); q[3][i] = (u8)std::lround(sat(e.ao) * 255);
          }
          const size_t k = ((size_t)by * (n / 4) + bx) * 16;
          bc7(col, &a[k]); bc4(q[0], &g[k]); bc4(q[1], &g[k + 8]); bc4(q[2], &x[k]); bc4(q[3], &x[k + 8]);
        }
      });
      w.raw(a.data(), a.size()); w.raw(g.data(), g.size()); w.raw(x.data(), x.size());
      std::vector<Texel> d((size_t)(n / 2) * (n / 2));
      for (int y = 0; y < n / 2; y++) for (int k = 0; k < n / 2; k++) {
        Texel e;
        e.c = {}; e.rough = e.metal = e.ao = 0; e.n = {};
        for (int j = 0; j < 4; j++) { const Texel& r = t[(size_t)(y * 2 + j / 2) * n + k * 2 + j % 2]; e.c += r.c * 0.25f; e.rough += r.rough * 0.25f; e.metal += r.metal * 0.25f; e.ao += r.ao * 0.25f; e.n += r.n * 0.25f; }
        d[(size_t)y * (n / 2) + k] = e;
      }
      t.swap(d);
    }
  }
  writeFile(argv[3], w.b.data(), w.b.size());
  std::printf("%s: %d sheets of %d, %.1f MB\n", argv[3], SHEETS, N, w.b.size() / 1e6);
  return 0;
}

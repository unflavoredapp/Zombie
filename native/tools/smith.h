// What the guns are made with (tools/smith.cpp): what they are made of, what is cut, stamped and painted on them, and the shapes that more than one of them has. Everything here
// is told in tenths of a metre: a rifle is as long to what makes it (tools/make.h) as a vehicle is in metres. z runs along the barrel, its mouth at -z, the line its rounds take
// at x 0, y 0; x to the right, y up.
#pragma once
#include "make.h"
#include "hand.h"

// what moves of a gun, by itself: a bone each. 0 is the gun
enum GunBone : int { GB_GUN, GB_BOLT, GB_MAG, GB_TRIGGER, GB_CHARGE, GB_SELECT, GB_HAMMER, GB_COVER, GB_ROUNDS, GB_FRONT, GB_REAR, GB_PUMP, GB_WHEEL, GB_TIP, GB_CATCH, GB_MORE, GB_COUNT };

// ---------------------------------------------------------------- what is cut into it, what is written on it
struct Cut { vec3 a, b; float w, deep; };                                                        // a groove from a to b: how wide, how deep (tenths of a mm)
struct Mark { std::string print; vec3 o, r, d; float k; vec3 c; float deep, worn; };             // its upper left, to its right, down; how large (1: as drawn, mm); its ink (below 0: its own colours; -2: none, it is only stamped)
struct Etched {
  std::vector<Cut> cuts;
  std::vector<Mark> marks;
  void cut(vec3 a, vec3 b, float w = 0.006f, float deep = 3) { cuts.push_back({a, b, w, deep}); }
  void loop(const std::vector<vec3>& l, float w = 0.006f, float deep = 3) { for (size_t k = 0; k < l.size(); k++) cut(l[k], l[(k + 1) % l.size()], w, deep); }
  void mark(const char* p, vec3 o, vec3 r, vec3 d, float k = 1, vec3 c = vec3(0.55f), float deep = 0.6f, float worn = 0.35f) { marks.push_back({p, o, normalize(r), normalize(d), k * 0.01f, c, deep, worn}); }
  // on its right side (read from there: to the right is to the muzzle... -z), and on its left
  void right(const char* p, float x, float y, float z, float k = 1, vec3 c = vec3(0.55f), float deep = 0.6f, float worn = 0.35f) { mark(p, {x, y, z}, {0, 0, -1}, {0, -1, 0}, k, c, deep, worn); }
  void left(const char* p, float x, float y, float z, float k = 1, vec3 c = vec3(0.55f), float deep = 0.6f, float worn = 0.35f) { mark(p, {-x, y, z}, {0, 0, 1}, {0, -1, 0}, k, c, deep, worn); }
};
extern Etched etched;

// ---------------------------------------------------------------- what it is made of
struct Finish {
  vec3 c{0.020f, 0.021f, 0.023f};
  float rough = 0.46f, metal = 0;
  vec3 under{0.52f, 0.53f, 0.54f};         // what comes out where it is worn through
  float underRough = 0.34f, underMetal = 1;
  float worn = 1, dirt = 1, grain = 1;     // grain: how rough to the touch
  float coat = 1;                          // how much of it takes a camouflage
  u32 seed = 1;
  int skin = 0;                            // 1 stippled (grips), 2 chequered, 3 fine ribs across, 4 brushed along z, 5 cast
  vec3 tone{1, 1, 1};                      // its colour where it lies open to hands: a shade other
};
inline float stipple(vec3 p, float per, u32 s) { const vec3 q = p * per, i{std::floor(q.x), std::floor(q.y), std::floor(q.z)}; float best = 9; for (int k = 0; k < 27; k++) { const vec3 g = i + vec3((float)(k % 3 - 1), (float)(k / 3 % 3 - 1), (float)(k / 9 - 1)); const int a = (int)g.x, b = (int)g.y, c = (int)g.z; best = std::min(best, length2(g + vec3(hash3(a, b, c, s), hash3(a, b, c, s + 1), hash3(a, b, c, s + 2)) * 0.8f + vec3(0.1f) - q)); } return std::sqrt(best); }
inline Paint finish(Finish f) {
  return [f](const Dot& d) {
    Look l;
    const u32 s = f.seed;
    const float big = fbm3(d.p * 1.9f, s, 3), mid = fbm3(d.p * 8.0f, s + 2, 4), small = fbm3(d.p * 44, s + 4, 3), grain = noise3(d.p * 210, s + 6), dust = noise3(d.p * 95, s + 7);
    l.c = f.c * (1 + 0.10f * big + 0.10f * mid + 0.06f * small + 0.05f * grain);
    l.rough = f.rough + 0.07f * mid + 0.05f * small + 0.03f * big;
    l.metal = f.metal;
    l.h = f.grain * (0.16f * grain + 0.14f * dust);
    l.coat = f.coat;
    if (f.skin == 1) { const float q = stipple(d.p, 11.0f, s + 20); l.h += 2.6f * sat(1 - q * 1.7f); l.c = l.c * (0.82f + 0.30f * sat(1 - q * 1.5f)); l.rough += 0.10f; }
    else if (f.skin == 2) {
      // (two sets of lines across each other, over whatever they lie on)
      const vec3 n = d.n; vec3 u = std::fabs(n.x) > 0.5f ? vec3(0, 0, 1) : vec3(1, 0, 0); u = normalize(u - n * dot(u, n)); const vec3 v = cross(n, u);
      const float a = dot(d.p, u) * 0.86f + dot(d.p, v) * 0.5f, b = dot(d.p, u) * 0.86f - dot(d.p, v) * 0.5f, per = 9.0f;
      const float ga = std::fabs(std::fmod(a * per + 400, 1.0f) - 0.5f) * 2, gb = std::fabs(std::fmod(b * per + 400, 1.0f) - 0.5f) * 2, k = std::min(ga, gb);
      l.h += 4.5f * k; l.c = l.c * (0.62f + 0.5f * k); l.rough += 0.12f;
    } else if (f.skin == 3) { const float k = std::fabs(std::fmod(d.p.z * 11 + 400, 1.0f) - 0.5f) * 2; l.h += 4.0f * smooth(0.25f, 0.6f, k); l.c = l.c * (0.70f + 0.35f * k); }
    else if (f.skin == 4) { const float k = noise3({d.p.x * 160, d.p.y * 160, d.p.z * 4}, s + 9), q = noise3({d.p.x * 420, d.p.y * 420, d.p.z * 9}, s + 10); l.h += 0.35f * k + 0.2f * q; l.rough += 0.06f * k; l.c = l.c * (1 + 0.06f * k); }
    else if (f.skin == 5) { l.h += 1.2f * fbm3(d.p * 26, s + 12, 3) + 0.5f * small; }
    // ---- what is cut into it
    float groove = 0;
    for (auto& q : etched.cuts) {
      const vec3 e = q.b - q.a, r = d.p - q.a;
      if (std::fabs(dot(r, d.n)) > 0.03f) continue;
      const float ll = length2(e); if (ll < 1e-9f) continue;
      const float t = clampv(dot(r, e) / ll, 0.0f, 1.0f), far_ = length(r - e * t);
      if (far_ > q.w * 2 + d.fine * 2) continue;
      const float w = std::max(q.w, d.fine * 0.7f), g = (1 - smooth(w * 0.35f, w * 0.95f, far_)) * std::min(1.0f, q.w / (d.fine * 0.6f));
      groove = std::max(groove, g);
      l.h -= q.deep * g;
    }
    // ---- where hands, slings and cases have rubbed it: first bright, then what is under it
    const float rub = d.e * 0.98f + 0.46f * mid + 0.36f * small + 0.10f * grain, chip = smooth(0.90f, 1.02f, rub * (0.78f + 0.22f * f.worn) + (f.worn - 1) * 0.14f) * sat(f.worn * 2);
    const float polish = sat(d.e * 0.8f + 0.35f * mid - 0.05f) * std::min(1.0f, f.worn);
    l.rough -= 0.10f * polish; l.c = mix(l.c, l.c * 1.5f + vec3(0.006f), sat(d.e) * 0.6f * std::min(1.0f, f.worn));
    // (and scratches, this way and that)
    float scr = 0;
    if (f.worn > 0.3f) for (int k = 0; k < 2; k++) { const vec3 w = k ? normalize(vec3(0.2f, 0.9f, 0.45f)) : normalize(vec3(0.1f, 0.25f, 0.95f)); const vec3 u = normalize(cross(d.n, w)); const float line = noise3({dot(d.p, u) * 150, dot(d.p, w) * 3.2f, 0.5f + k * 7}, s + 30 + (u32)k), where = noise3(d.p * 3.4f, s + 33 + (u32)k); scr = std::max(scr, smooth(0.62f, 0.80f, line) * smooth(0.15f, 0.5f, where)); }
    const float bare = sat(std::max(chip, scr * 0.35f * std::min(1.0f, f.worn)));
    l.c = mix(l.c, f.under * (0.85f + 0.25f * small), bare); l.metal = mixf(l.metal, f.underMetal, bare); l.rough = mixf(l.rough, f.underRough + 0.08f * small, bare); l.h -= 0.5f * bare; l.coat *= 1 - bare;
    // ---- what is written on it
    for (auto& m : etched.marks) {
      const vec3 q = d.p - m.o, n = cross(m.r, m.d);
      if (std::fabs(dot(q, n)) > 0.05f || dot(d.n, n) > -0.4f) continue;
      const vec4 c = printAt(prints[m.print], dot(q, m.r) / m.k, dot(q, m.d) / m.k, d.fine / m.k);
      if (c.w <= 0.003f) continue;
      const float a = c.w * (1 - m.worn * smooth(0.05f, 0.40f, small * 0.7f + mid * 0.6f));
      l.h -= m.deep * 3 * c.w;
      if (m.c.x > -1.5f) { l.c = mix(l.c, m.c.x < 0 ? c.xyz() : m.c, a); l.metal *= 1 - a; l.rough = mixf(l.rough, 0.62f, a); l.coat *= 1 - a; } else l.c = l.c * (1 - 0.45f * a);
    }
    // ---- what has gathered in its hollows
    const float hollow = sat((0.66f - d.ao) * 1.7f) * (0.6f + 0.6f * sat(mid + 0.5f)), dirt = sat(std::max(hollow * 0.9f, groove * 0.85f)) * f.dirt;
    l.c = mix(l.c, vec3(0.016f, 0.0145f, 0.013f), dirt * 0.8f); l.rough = mixf(l.rough, 0.86f, dirt * 0.8f); l.metal *= 1 - dirt * 0.8f;
    const float lies = sat(0.20f + 0.9f * mid + 0.5f * small) * sat((0.9f - d.ao) * 1.4f) * 0.22f * f.dirt;
    l.c = mix(l.c, vec3(0.105f, 0.090f, 0.070f), lies); l.rough = mixf(l.rough, 0.9f, lies * 2);
    l.pat = sat(0.5f * (1 + 0.5f * mid + 0.3f * small) * (1 - 0.75f * dirt));      // (how light a camouflage on it is there)
    return l;
  };
}
inline Finish with(Finish f, const std::function<void(Finish&)>& o) { o(f); return f; }
// aluminium, anodised black; steel, phosphated; steel, blued; polymer
inline Finish anodised(u32 s = 1, vec3 c = {0.0165f, 0.0170f, 0.0185f}) { Finish f; f.c = c; f.rough = 0.47f; f.metal = 0.10f; f.seed = s; return f; }
inline Finish parked(u32 s = 2) { Finish f; f.c = {0.030f, 0.030f, 0.029f}; f.rough = 0.56f; f.metal = 0.45f; f.under = {0.36f, 0.35f, 0.335f}; f.seed = s; f.grain = 1.4f; return f; }
inline Finish blued(u32 s = 3) { Finish f; f.c = {0.030f, 0.033f, 0.042f}; f.rough = 0.27f; f.metal = 0.85f; f.under = {0.40f, 0.39f, 0.375f}; f.underRough = 0.28f; f.seed = s; f.grain = 0.35f; f.skin = 4; return f; }
inline Finish stainless(u32 s = 4) { Finish f; f.c = {0.46f, 0.455f, 0.44f}; f.rough = 0.30f; f.metal = 1; f.under = {0.56f, 0.55f, 0.53f}; f.seed = s; f.grain = 0.3f; f.skin = 4; return f; }
inline Finish polymer(u32 s = 5, vec3 c = {0.0155f, 0.0158f, 0.0165f}) { Finish f; f.c = c; f.rough = 0.60f; f.metal = 0; f.under = c * 2.2f + vec3(0.010f); f.underRough = 0.42f; f.underMetal = 0; f.worn = 0.7f; f.seed = s; f.grain = 2.2f; return f; }
inline Finish bareSteelOf(u32 s = 6, vec3 c = {0.40f, 0.39f, 0.37f}) { Finish f; f.c = c; f.rough = 0.30f; f.metal = 1; f.under = {0.55f, 0.54f, 0.52f}; f.seed = s; f.coat = 0; f.grain = 0.3f; f.skin = 4; f.dirt = 1.3f; return f; }
inline Finish brassOf(u32 s = 7) { Finish f = bareSteelOf(s, {0.62f, 0.40f, 0.145f}); f.rough = 0.26f; f.under = {0.75f, 0.52f, 0.22f}; f.dirt = 0.6f; return f; }
inline Finish copperOf(u32 s = 8) { Finish f = brassOf(s); f.c = {0.52f, 0.235f, 0.115f}; f.under = {0.65f, 0.32f, 0.17f}; return f; }
inline Finish rubberOf(u32 s = 9) { Finish f = polymer(s, {0.0125f, 0.0125f, 0.013f}); f.rough = 0.80f; f.worn = 0.3f; f.coat = 0; return f; }
inline Finish desert(u32 s = 10) { Finish f = anodised(s, {0.190f, 0.138f, 0.082f}); f.rough = 0.52f; f.metal = 0.05f; return f; }
// wood, its grain along z (along: which way it runs)
struct Wood { vec3 light{0.30f, 0.125f, 0.045f}, dark{0.085f, 0.030f, 0.011f}; float rough = 0.34f, rings = 7, worn = 1; u32 seed = 11; vec3 along{0, 0, 1}; int skin = 0; };
inline Paint wood(Wood w) {
  return [w](const Dot& d) {
    Look l;
    const u32 s = w.seed;
    vec3 a = normalize(w.along), u, v;
    basisOf(a, u, v);
    const float z = dot(d.p, a), x = dot(d.p, u), y = dot(d.p, v);
    const float bend = fbm3({x * 0.7f, y * 0.7f, z * 0.30f}, s, 3), r = std::hypot(x + 0.55f + bend * 0.55f, y * 0.8f + 0.9f + 0.35f * noise3({x, y, z * 0.35f}, s + 1)) * w.rings;
    const float ring = std::fmod(r + 50, 1.0f), late = smooth(0.35f, 0.92f, ring) * (1 - smooth(0.94f, 1.0f, ring));
    const float fibre = noise3({x * 62, y * 62, z * 2.4f}, s + 2), pore = smooth(0.50f, 0.72f, noise3({x * 120, y * 120, z * 6.5f}, s + 3)), big = fbm3(d.p * 1.6f, s + 4, 3), small = fbm3(d.p * 40, s + 5, 3), mid = fbm3(d.p * 8, s + 6, 3);
    l.c = mix(w.light, w.dark, sat(0.55f * late + 0.22f * fibre + 0.20f * big + 0.12f));
    l.c = l.c * (1 - 0.45f * pore);
    l.rough = w.rough + 0.10f * pore + 0.06f * mid; l.h = -0.7f * pore + 0.25f * fibre; l.coat = 1;
    if (w.skin == 2) {
      const vec3 n = d.n; vec3 uu = std::fabs(n.x) > 0.5f ? vec3(0, 0, 1) : vec3(1, 0, 0); uu = normalize(uu - n * dot(uu, n)); const vec3 vv = cross(n, uu);
      const float p = dot(d.p, uu) * 0.86f + dot(d.p, vv) * 0.5f, q = dot(d.p, uu) * 0.86f - dot(d.p, vv) * 0.5f, ga = std::fabs(std::fmod(p * 7 + 400, 1.0f) - 0.5f) * 2, gb = std::fabs(std::fmod(q * 7 + 400, 1.0f) - 0.5f) * 2, k = std::min(ga, gb);
      l.h += 4.5f * k; l.c = l.c * (0.55f + 0.5f * k); l.rough += 0.18f;
    }
    for (auto& q : etched.cuts) { const vec3 e = q.b - q.a, rr = d.p - q.a; if (std::fabs(dot(rr, d.n)) > 0.03f) continue; const float ll = length2(e); if (ll < 1e-9f) continue; const float t = clampv(dot(rr, e) / ll, 0.0f, 1.0f), far_ = length(rr - e * t); const float g = 1 - smooth(q.w * 0.35f, q.w * 0.95f, far_); l.h -= q.deep * g; l.c = l.c * (1 - 0.7f * g); }
    // (its varnish goes first at the edges; dents; hands have darkened it)
    const float rub = sat(d.e * 0.9f + 0.5f * mid + 0.35f * small - 0.45f) * w.worn;
    l.c = mix(l.c, w.light * 1.25f + vec3(0.02f, 0.015f, 0.008f), rub * 0.55f); l.rough += 0.28f * rub; l.coat *= 1 - 0.7f * rub;
    const float dent = smooth(0.60f, 0.75f, noise3(d.p * 9.5f, s + 8)) * w.worn; l.h -= 2.0f * dent; l.c = l.c * (1 - 0.25f * dent);
    const float dirt = sat((0.70f - d.ao) * 1.7f) * (0.7f + 0.5f * mid);
    l.c = mix(l.c, vec3(0.014f, 0.010f, 0.007f), dirt * 0.8f); l.rough = mixf(l.rough, 0.85f, dirt * 0.8f);
    l.pat = sat(0.5f * (1 + 0.4f * mid - 0.35f * pore) * (1 - 0.7f * dirt));
    return l;
  };
}
inline Paint hole(float rough = 0.95f) { return [=](const Dot&) { Look l; l.c = vec3(0.0035f); l.rough = rough; return l; }; }
inline Paint lens(vec3 c = {0.010f, 0.016f, 0.030f}) { return [=](const Dot& d) { Look l; const float r = fbm3(d.p * 14, 15); l.c = c * (1 + 0.5f * r); l.rough = 0.065f; l.metal = 0.0f; return l; }; }

// ---------------------------------------------------------------- shapes
// an outline told by z and y (and how round each corner is): looked at from the right, as Make::plate wants it
inline std::vector<vec2> zyOf(const std::vector<vec3>& l, int steps = 3) { std::vector<vec3> o; for (auto& q : l) o.push_back({-q.x, q.y, q.z}); return rounded(o, steps); }
// one outline with openings in it: each opening is joined to the rest by a cut of no width
inline std::vector<int> joined(const std::vector<std::vector<vec2>>& loops, std::vector<vec2>& p) {
  std::vector<int> of;                      // (which corner of which loop each of them is: loop * 4096 + corner)
  p = loops[0];
  for (size_t k = 0; k < p.size(); k++) of.push_back((int)k);
  std::vector<size_t> order;
  for (size_t h = 1; h < loops.size(); h++) if (!loops[h].empty()) order.push_back(h);
  auto far_ = [&](size_t h) { float m = -1e9f; for (auto& q : loops[h]) m = std::max(m, q.x); return m; };
  std::sort(order.begin(), order.end(), [&](size_t a, size_t b) { return far_(a) > far_(b); });
  auto crosses = [](vec2 a, vec2 b, vec2 c, vec2 d) { const float u = cross(b - a, c - a), v = cross(b - a, d - a), w = cross(d - c, a - c), x = cross(d - c, b - c); return u * v < -1e-14f && w * x < -1e-14f; };
  for (size_t h : order) {
    const auto& H = loops[h];
    int bi = -1, bj = -1; float best = 1e9f;
    for (size_t j = 0; j < H.size(); j++) for (size_t i = 0; i < p.size(); i++) {
      const float d = length(p[i] - H[j]);
      if (d >= best) continue;
      bool bad = false;
      for (size_t e = 0; e < p.size() && !bad; e++) bad = crosses(p[i], H[j], p[e], p[(e + 1) % p.size()]);
      for (size_t g = 1; g < loops.size() && !bad; g++) for (size_t e = 0; e < loops[g].size() && !bad; e++) bad = crosses(p[i], H[j], loops[g][e], loops[g][(e + 1) % loops[g].size()]);
      if (!bad) best = d, bi = (int)i, bj = (int)j;
    }
    if (bi < 0) continue;
    std::vector<vec2> np; std::vector<int> no;
    for (int i = 0; i <= bi; i++) np.push_back(p[i]), no.push_back(of[i]);
    for (size_t j = 0; j <= H.size(); j++) { const size_t q = (bj + j) % H.size(); np.push_back(H[q]); no.push_back((int)(h * 4096 + q)); }
    for (size_t i = bi; i < p.size(); i++) np.push_back(p[i]), no.push_back(of[i]);
    p.swap(np); of.swap(no);
  }
  return of;
}
// Make::plate with openings in it. Seen from +z
inline void pierced(Make& k, std::vector<vec2> l, std::vector<std::vector<vec2>> holes, float z0, float z1, float off, const Paint& face, const Paint& wall, const Paint& back, float f = 1, float rim = 0, const Paint& inner = {}) {
  auto areaOf = [](const std::vector<vec2>& q) { float a = 0; for (size_t i = 0; i < q.size(); i++) a += cross(q[i], q[(i + 1) % q.size()]); return a; };
  if (areaOf(l) < 0) std::reverse(l.begin(), l.end());
  for (auto& h : holes) if (areaOf(h) > 0) std::reverse(h.begin(), h.end());
  vec2 lo(1e9f), hi(-1e9f);
  for (auto& q : l) { lo = {std::min(lo.x, q.x), std::min(lo.y, q.y)}; hi = {std::max(hi.x, q.x), std::max(hi.y, q.y)}; }
  std::vector<std::vector<vec2>> L{l};
  for (auto& h : holes) L.push_back(h);
  const size_t many = L.size();
  std::vector<std::vector<float>> run(many);
  std::vector<float> all(many);
  for (size_t m = 0; m < many; m++) { run[m].push_back(0); for (size_t i = 0; i < L[m].size(); i++) run[m].push_back(run[m].back() + length(L[m][(i + 1) % L[m].size()] - L[m][i])); all[m] = run[m].back(); }
  if (k.lod) {
    off = rim = 0;
    for (size_t m = 0; m < many; m++) {
      vec2 a(1e9f), b(-1e9f); for (auto& q : L[m]) { a = {std::min(a.x, q.x), std::min(a.y, q.y)}; b = {std::max(b.x, q.x), std::max(b.y, q.y)}; }
      if (m && std::min(b.x - a.x, b.y - a.y) < (k.lod == 1 ? 0.14f : k.lod == 2 ? 0.34f : 9)) { L[m].clear(); continue; }
      std::vector<vec3> c; for (auto& q : L[m]) c.push_back({q.x, q.y, 0});
      std::vector<vec2> o; std::vector<float> r;
      for (int i : fewer(c, k.slack(), true)) o.push_back(L[m][i]), r.push_back(run[m][i]);
      r.push_back(all[m]); L[m].swap(o); run[m].swap(r);
    }
  }
  std::vector<std::vector<vec2>> out(many);
  for (size_t m = 0; m < many; m++) { const int n = (int)L[m].size(); out[m].resize(n); for (int i = 0; i < n; i++) { const vec2 a = normalize(L[m][i] - L[m][(i + n - 1) % n]), b = normalize(L[m][(i + 1) % n] - L[m][i]), na{a.y, -a.x}, nb{b.y, -b.x}, s = normalize(na + nb); out[m][i] = s / std::max(0.35f, dot(s, na)); } }
  auto in = [&](size_t m, float d) { std::vector<vec2> o(L[m].size()); for (size_t i = 0; i < o.size(); i++) o[i] = L[m][i] - out[m][i] * d; return o; };
  for (int s = 0; s < 2; s++) {
    const Paint& paint = s ? back : face;
    if (!paint) continue;
    const float g = s ? -1.0f : 1.0f, z = s ? z0 : z1;
    Part& q = k.part(hi.x - lo.x, hi.y - lo.y, paint, f);
    auto on = [&](vec2 p) { return vec2(s ? hi.x - p.x : p.x - lo.x, hi.y - p.y); };
    std::vector<std::vector<vec2>> R; for (size_t m = 0; m < many; m++) R.push_back(in(m, off + rim));
    std::vector<vec2> p;
    joined(R, p);
    for (auto& c : p) k.put(q, {c.x, c.y, z}, {0, 0, g}, on(c), 0);
    const std::vector<u32> t = triangulate(p);
    for (size_t i = 0; i + 2 < t.size(); i += 3) Make::tri(q, t[i], t[i + 1], t[i + 2]);
    if (off <= 0) continue;
    for (size_t m = 0; m < many; m++) {
      const int n = (int)L[m].size(); if (!n) continue;
      const std::vector<vec2> r0 = in(m, off), r1 = in(m, off + rim);
      u32 was = (u32)q.v.size();
      for (int i = 0; i <= n; i++) k.put(q, {r1[i % n].x, r1[i % n].y, z}, {0, 0, g}, on(r1[i % n]), 0);
      if (rim > 0) { const u32 now = (u32)q.v.size(); for (int i = 0; i <= n; i++) k.put(q, {r0[i % n].x, r0[i % n].y, z}, {0, 0, g}, on(r0[i % n]), 0.55f); for (int i = 0; i < n; i++) Make::quad(q, was + i, was + i + 1, now + i + 1, now + i); was = now; }
      for (int step = 1; step <= 2; step++) {
        const float a = PI / 4 * step, d = off * (1 - std::sin(a)), h = off * (1 - std::cos(a));
        const std::vector<vec2> r = in(m, d);
        const u32 now = (u32)q.v.size();
        for (int i = 0; i <= n; i++) { const vec2 c = r[i % n], o = normalize(out[m][i % n]); k.put(q, {c.x, c.y, z - g * h}, vec3(o.x * std::sin(a), o.y * std::sin(a), g * std::cos(a)), on(c), step == 1 ? 1.0f : 0.45f); }
        for (int i = 0; i < n; i++) Make::quad(q, was + i, was + i + 1, now + i + 1, now + i);
        was = now;
      }
    }
  }
  for (size_t m = 0; m < many; m++) {
    const Paint& w = m && inner ? inner : wall;
    if (!w) continue;
    Part& q = k.part(all[m], z1 - z0, w, f);
    const int n = (int)L[m].size();
    const float a = z1 - (face ? off : 0), b = z0 + (back ? off : 0);
    for (int i = 0; i < n; i++) {
      const int i1 = (i + 1) % n;
      const vec2 e = normalize(L[m][i1] - L[m][i]), own{e.y, -e.x}, na = normalize(out[m][i]), nb = normalize(out[m][i1]);
      const vec2 u = dot(na, own) > 0.90f ? na : own, v = dot(nb, own) > 0.90f ? nb : own;
      const float ea = dot(na, own) > 0.90f ? 0.0f : 0.9f, eb = dot(nb, own) > 0.90f ? 0.0f : 0.9f;
      const vec2 A = L[m][i], B = L[m][i1];
      k.wallOf(q, A, B, u, v, run[m][i], run[m][i + 1], ea, eb, a, b, z1);
    }
  }
}
// a side of it: an outline by z and y (and how round each corner is), from x0 to x1, its face to the right; openings in it the same way
struct SideOf { Paint face, wall, back; float f = 1, rim = 0.02f; };
inline void slab(Make& k, const std::vector<vec3>& l, float x0, float x1, float off, const SideOf& p, const std::vector<std::vector<vec3>>& holes = {}, int steps = 3) {
  const mat4 was = k.at;
  mat3 r; r.c[0] = {0, 0, -1}; r.c[1] = {0, 1, 0}; r.c[2] = {1, 0, 0};
  k.at = was * trs({0, 0, 0}, toQuat(r));
  std::vector<std::vector<vec2>> h; for (auto& q : holes) h.push_back(zyOf(q, steps));
  pierced(k, zyOf(l, steps), h, x0, x1, off, p.face, p.wall, p.back, p.f, p.rim);
  k.at = was;
}
// the same on both sides, x0 to either: one of them painted, the other the same in a mirror
inline void both(Make& k, const std::vector<vec3>& l, float x0, float x1, float off, const Paint& p, float f = 1, const std::vector<std::vector<vec3>>& holes = {}, bool in = false, int steps = 3) { const int a = k.mark(); slab(k, l, x0, x1, off, {p, p, in ? p : Paint(), f, 0.02f}, holes, steps); k.mirror(a); }
// what has the same cut all along z: an outline by x and y
inline void along(Make& k, const std::vector<vec2>& l, float z0, float z1, float off, const Paint& p, float f = 1, bool front = true, bool rear = true, float rim = 0.01f) { k.plate(l, z0, z1, off, rear ? p : Paint(), p, front ? p : Paint(), f, rim); }
inline std::vector<vec2> mirrored(std::vector<vec3> half, int steps = 3) { const size_t n = half.size(); for (size_t i = n; i--;) if (half[i].x > 1e-5f) half.push_back({-half[i].x, half[i].y, half[i].z}); return rounded(half, steps); }   // (its right half, from the top down)

// a body that is told by cuts through it: the middle of each, half as wide as it is, how far it reaches before (towards where the cut looks) and behind, how square it is, how it is turned
struct Ring { vec3 c; float w, a, b, n = 2.2f, tilt = 0; };
struct Loft {
  Run x, y, z, w, a, b, n, t;
  Loft(const std::vector<Ring>& r) {
    float s = 0;
    for (size_t i = 0; i < r.size(); i++) {
      if (i) s += std::max(0.004f, dist(r[i].c, r[i - 1].c));
      x.k.push_back({s, r[i].c.x}); y.k.push_back({s, r[i].c.y}); z.k.push_back({s, r[i].c.z}); w.k.push_back({s, r[i].w}); a.k.push_back({s, r[i].a}); b.k.push_back({s, r[i].b}); n.k.push_back({s, r[i].n}); t.k.push_back({s, r[i].tilt});
    }
  }
  float all() const { return x.k.back().x; }
  // u round it from its right side by its front; v along it
  vec3 at(float u, float v) const {
    const float s = v * all(), th = u * TAU, cs = std::cos(th), sn = std::sin(th), e = 2 / n(s), T = t(s);
    auto pw = [](float q, float k) { return (q < 0 ? -1.0f : 1.0f) * std::pow(std::fabs(q), k); };
    const float X = w(s) * pw(cs, e), F = (sn > 0 ? a(s) : b(s)) * pw(sn, e);
    return vec3(x(s) + X, y(s) + F * std::sin(T), z(s) - F * std::cos(T));
  }
};
inline void loft(Make& k, const std::vector<Ring>& r, int nu, int nv, const Paint& p, float f = 1, bool capA = true, bool capB = true, const std::function<float(float, float)>& edge = {}) {
  const Loft L(r);
  auto fn = [L](float u, float v) { return L.at(u, v); };
  // (which way is out)
  const vec3 m = L.at(0.02f, 0.5f), du = L.at(0.03f, 0.5f) - L.at(0.01f, 0.5f), dv = L.at(0.02f, 0.51f) - L.at(0.02f, 0.49f), c{L.x(0.5f * L.all()), L.y(0.5f * L.all()), L.z(0.5f * L.all())};
  k.skin(nu, nv, fn, p, f, dot(cross(du, dv), m - c) > 0 ? 1.0f : -1.0f, 8, 2, edge);
  for (int e = 0; e < 2; e++) if (e ? capB : capA) {
    const float v = e ? 1.0f : 0.0f, s = v * L.all();
    const vec3 o{L.x(s), L.y(s), L.z(s)}, q{L.x(s + (e ? -0.01f : 0.01f)), L.y(s + (e ? -0.01f : 0.01f)), L.z(s + (e ? -0.01f : 0.01f))}, T{0, std::sin(L.t(s)), -std::cos(L.t(s))};
    vec3 n = normalize(cross(vec3(1, 0, 0), T)); if (dot(n, o - q) < 0) n = -n;
    const float W = L.w(s), A = std::max(L.a(s), L.b(s));
    Part& g = k.part(2 * W, 2 * A, p, f);
    const int N = k.seg(nu, 8);
    const u32 mid = k.put(g, o, n, {W, A}, 0);
    for (int i = 0; i <= N; i++) { const vec3 x = L.at((float)i / N, v); k.put(g, x, n, {x.x - o.x + W, dot(x - o, T) + A}, 0.9f); }
    for (int i = 0; i < N; i++) Make::tri(g, mid, mid + 1 + i, mid + 2 + i);
  }
}
// a strip bent along a line of z and y, so thick, x half as wide
inline void strap(Make& k, const std::vector<vec3>& line, float half, float thick, float off, const Paint& p, float f = 1, int steps = 4) {
  const std::vector<vec2> c = [&] { std::vector<vec3> o; for (auto& q : line) o.push_back({-q.x, q.y, q.z}); std::vector<vec2> r; const int n = (int)o.size();
    for (int i = 0; i < n; i++) { if (i == 0 || i == n - 1 || o[i].z <= 0) { r.push_back({o[i].x, o[i].y}); continue; } const vec2 a{o[i - 1].x, o[i - 1].y}, b{o[i].x, o[i].y}, d{o[i + 1].x, o[i + 1].y}; const float s = std::min(o[i].z, 0.48f * std::min(length(a - b), length(d - b))); const vec2 u = b + normalize(a - b) * s, v = b + normalize(d - b) * s; for (int j = 0; j <= steps; j++) { const float t = (float)j / steps; r.push_back(u * sq(1 - t) + b * (2 * t * (1 - t)) + v * sq(t)); } }
    return r; }();
  std::vector<vec2> L, R;
  for (size_t i = 0; i < c.size(); i++) { const vec2 d = normalize(c[std::min(i + 1, c.size() - 1)] - c[i ? i - 1 : 0]), n{-d.y, d.x}; L.push_back(c[i] + n * (thick / 2)); R.push_back(c[i] - n * (thick / 2)); }
  std::vector<vec2> l = L; for (size_t i = R.size(); i--;) l.push_back(R[i]);
  const mat4 was = k.at;
  mat3 r; r.c[0] = {0, 0, -1}; r.c[1] = {0, 1, 0}; r.c[2] = {1, 0, 0};
  k.at = was * trs({0, 0, 0}, toQuat(r));
  pierced(k, l, {}, -half, half, off, p, p, p, f, 0);
  k.at = was;
}
// a pin or the head of a screw: where, which way it looks, how large; 0 plain, 1 a slot, 2 six-sided, 3 a hollow
inline void pin(Make& k, vec3 p, vec3 way, float r, int kind, const Finish& fin, float out = 0.012f, float turn = 0.4f) {
  way = normalize(way);
  vec3 u, v;
  basisOf(way, u, v);
  const float cs = std::cos(turn), sn = std::sin(turn);
  const vec3 a = u * cs + v * sn, b = v * cs - u * sn, c = point(k.at, p), wa = normalize(dirOf(k.at, a)), wb = normalize(dirOf(k.at, b)), wn = normalize(dirOf(k.at, way));
  const Paint base = finish(fin);
  k.lathe(p - way * 0.01f, way, {{0, r}, {0.01f + out * 0.55f, r}, {0.01f + out, r - out * 0.55f}, {0.01f + out, 0}}, 14, [=](const Dot& d) {
    Look l = base(d);
    const vec3 q = d.p - c; const float x = dot(q, wa), y = dot(q, wb), rr = std::hypot(x, y);
    if (dot(d.n, wn) > 0.5f) {
      float in = 0;
      if (kind == 1) in = 1 - smooth(r * 0.13f, r * 0.20f, std::fabs(x)); else if (kind == 2) { const float th = std::atan2(y, x), q6 = std::fabs(std::remainder(th, PI / 3)); in = 1 - smooth(r * 0.48f, r * 0.55f, rr * std::cos(q6)); } else if (kind == 3) in = 1 - smooth(r * 0.42f, r * 0.50f, rr);
      l.h -= 7 * in; l.c = l.c * (1 - 0.85f * in); l.metal *= 1 - in; l.coat *= 1 - in;
    }
    return l;
  }, 1.4f);
}
// a rail things are fixed to, its top at y, from z0 back to z1 (Picatinny: a groove every centimetre). At: turned about the barrel by `roll`
inline void rail(Make& k, float y, float z0, float z1, const Paint& p, float roll = 0, float half = 0.106f, float f = 1, float deep = 0.0f) {
  const mat4 was = k.at;
  k.at = was * trs({0, 0, 0}, axisAngle({0, 0, 1}, roll));
  const float foot = y - 0.095f - deep;
  const std::vector<vec2> base{{-0.078f, foot}, {0.078f, foot}, {0.078f, y - 0.066f}, {half, y - 0.038f}, {half, y - 0.030f}, {-half, y - 0.030f}, {-half, y - 0.038f}, {-0.078f, y - 0.066f}};
  const std::vector<vec2> tooth{{-half, y - 0.0305f}, {half, y - 0.0305f}, {half, y - 0.022f}, {half - 0.020f, y}, {-half + 0.020f, y}, {-half, y - 0.022f}};
  k.plate(base, z0, z1, 0.004f, p, p, p, f, 0);
  const int n = std::max(1, (int)std::floor((z1 - z0) / 0.1001f));
  const float step = 0.1001f, first = (z0 + z1) / 2 - step * (n - 1) / 2;
  const u8 lods = k.lods;
  k.lods = 1;
  const int a = k.mark();
  k.plate(tooth, first - 0.0239f, first + 0.0239f, 0.0045f, p, p, p, f * 1.1f, 0);
  const int b = k.mark();
  for (int i = 1; i < n; i++) k.again(a, b, k.at * translation({0, 0, step * i}) * inverse(k.at));
  k.lods = (u8)(lods & 0xFE);
  // (further off: one piece)
  k.plate(tooth, z0 + 0.01f, z1 - 0.01f, 0.004f, p, p, p, f * 0.25f, 0);
  k.lods = lods;
  k.at = was;
}
// a round: its middle line along d from its foot; how long all of it, the case's width, the bullet's
inline void round_(Make& k, vec3 foot, vec3 d, float len, float r, float neck, float bullet, float f = 1) {
  const float caseL = len * 0.78f, sh = len * 0.62f;
  k.lathe(foot, d, {{0, 0}, {0, r * 0.94f}, {0.004f, r}, {0.011f, r}, {0.013f, r * 0.88f}, {0.019f, r * 0.88f}, {0.023f, r}, {sh, r * 0.96f}, {caseL - (caseL - sh) * 0.55f, neck}, {caseL, neck}}, 12, finish(brassOf(61)), f);
  k.lathe(foot, d, {{caseL - 0.002f, neck * 0.98f}, {caseL + (len - caseL) * 0.45f, bullet * 0.92f}, {caseL + (len - caseL) * 0.82f, bullet * 0.50f}, {len, bullet * 0.12f}, {len, 0}}, 12, finish(copperOf(62)), f);
}

// ---------------------------------------------------------------- what the game has to know of a gun: places on it (tenths of a metre, as it is made)
struct GunPlaces {
  vec3 grip;                               // where the right hand closes: the middle of its fist (the gun is told from there)
  vec3 muzzle, eject, magwell;
  vec3 rear, front;                        // its own sights: the line through them is what one looks along
  float top = 0, railA = 0, railB = 0;     // where a sight stands: how high, from where to where
  float under = 0, underA = 0, underB = 0; // ...a grip or two legs under it (0: nothing goes there)
  vec3 lamp{0, 0, 0}; bool hasLamp = false;// ...a lamp or a laser on its side
  float mouth = 0.08f;                     // how thick its barrel is at its mouth
  vec3 pivot[GB_COUNT];                    // what each of its parts turns about
  // ---- how it is carried (metres, degrees: from the eye to the middle of the right fist), what a run adds to that, how far off it is when one looks along it, how it kicks
  vec3 carry{0.078f, -0.118f, -0.235f}, carryTurn{0, 0, 0}, runs{-0.030f, -0.030f, 0.030f}, runsTurn{-16, 34, 14};
  float aimZ = -0.16f, aimView = 47, kickZ = 0.020f, kickX = 0.016f, kickY = 0.008f, reach = 0.55f;
};
// ...and how a hand lies on it: told by where its palm is, which way that looks and the knuckles point (they are closed on it by tools/hand.h); of which part of it (when that moves, it goes along)
struct HoldDef {
  std::string name;
  int side = 1, bone = GB_GUN;
  vec3 palm, looks, knuckles;
  HandPose pose;
  Wish wish;
  vec3 elbow;                              // which way its elbow is out, from the shoulder (about the eye)
  std::vector<int> only;                   // only these parts of it are in its way (none: all)
  std::string like;                        // it begins as that one has come out
  bool free_ = false;                      // it holds nothing: it is as it is told
};
extern std::vector<HoldDef> holds;
struct GunMaker { const char* key; void (*make)(Make& k, GunPlaces& g); int sheet; };

// What all the vehicles are painted with, and what more than one of them has on it: lamps, hatches, machine guns, boxes, bags (tools/craft.cpp).
#pragma once
#include "make.h"
#include "../src/match/craft.h"
#include <unordered_map>

// ---------------------------------------------------------------- what is drawn on it wherever it runs over: gaps between panels, welds, rivets; what is stencilled there
enum SeamKind : u8 { S_GAP, S_WELD, S_RIVETS, S_SCREWS };
struct Seam { vec3 a, b; float w; u8 kind; };
struct Stencil { std::string print; vec3 o, r, d; float k; vec3 c; float worn; };          // its upper left, to its right, down; how many times as large as drawn; its ink (none: its own colours)
struct Drawn {
  std::vector<Seam> seams;
  std::vector<Stencil> marks;
  std::unordered_map<u64, std::vector<int>> near_;
  static constexpr float CELL = 0.25f;
  static u64 key(int x, int y, int z) { return (u64)(x + 4096) << 40 | (u64)(y + 4096) << 20 | (u64)(z + 4096); }
  void line(vec3 a, vec3 b, float w, u8 kind, bool both) { seams.push_back({a, b, w, kind}); if (both) seams.push_back({{-a.x, a.y, a.z}, {-b.x, b.y, b.z}, w, kind}); }
  void gap(vec3 a, vec3 b, bool both = true, float w = 0.005f) { line(a, b, w, S_GAP, both); }
  void weld(vec3 a, vec3 b, bool both = true, float w = 0.010f) { line(a, b, w, S_WELD, both); }
  void rivets(vec3 a, vec3 b, bool both = true, float w = 0.005f) { line(a, b, w, S_RIVETS, both); }
  void screws(vec3 a, vec3 b, bool both = true, float w = 0.008f) { line(a, b, w, S_SCREWS, both); }
  void loop(const std::vector<vec3>& l, bool both = true, float w = 0.005f, u8 kind = S_GAP) { for (size_t k = 0; k < l.size(); k++) line(l[k], l[(k + 1) % l.size()], w, kind, both); }
  void mark(const char* print, vec3 o, vec3 r, vec3 d, float k, vec3 c = vec3(-1.0f), float worn = 0.5f) { marks.push_back({print, o, normalize(r), normalize(d), k, c, worn}); }
  void sort() {
    near_.clear();
    for (size_t k = 0; k < seams.size(); k++) {
      const vec3 lo = vmin(seams[k].a, seams[k].b) - vec3(0.06f), hi = vmax(seams[k].a, seams[k].b) + vec3(0.06f);
      for (int x = (int)std::floor(lo.x / CELL); x <= (int)std::floor(hi.x / CELL); x++) for (int y = (int)std::floor(lo.y / CELL); y <= (int)std::floor(hi.y / CELL); y++) for (int z = (int)std::floor(lo.z / CELL); z <= (int)std::floor(hi.z / CELL); z++) near_[key(x, y, z)].push_back((int)k);
    }
  }
  const std::vector<int>* at(vec3 p) const { auto it = near_.find(key((int)std::floor(p.x / CELL), (int)std::floor(p.y / CELL), (int)std::floor(p.z / CELL))); return it == near_.end() ? nullptr : &it->second; }
};
extern Drawn drawn;

// ---------------------------------------------------------------- paint
const vec3 GRIME{0.026f, 0.022f, 0.018f}, DUST{0.250f, 0.200f, 0.135f}, MUD{0.105f, 0.076f, 0.050f}, PRIMER{0.095f, 0.050f, 0.034f}, STEEL{0.20f, 0.185f, 0.165f};
struct Coat {
  u32 seed = 1;
  float worn = 1, dirt = 1, dust = 1, mud = 0.85f, rough = 0.66f, shade = 1, grit = 0;    // mud: up to how high it has been thrown; grit: sand in the paint, so that one does not slip
  bool livery = true;                                                                     // it is the paint of whoever's it is (else its own colour)
  vec3 c{0.5f, 0.5f, 0.5f};
  bool inside = false;                                                                    // (no rain, no mud, no sun)
  bool dark = false;                                                                      // it is painted dark: dirt on it is only darker still
};
// which of the three colours is there: large blots of it, over everything alike
inline float blotAt(vec3 p) {
  const vec3 q = p + vec3(fbm3(p * 1.1f + vec3(3.1f), 501, 3), fbm3(p * 1.1f, 502, 3), fbm3(p * 1.1f + vec3(7.7f), 503, 3)) * 0.55f;
  const float a = noise3(q * vec3(0.62f, 0.80f, 0.50f), 511) + 0.35f * noise3(q * 1.9f, 512), b = noise3(q * vec3(0.62f, 0.80f, 0.50f) + vec3(31.7f, 4.4f, 9.1f), 513) + 0.35f * noise3(q * 1.9f, 514);
  const float A = smooth(0.13f, 0.16f, a), B = smooth(0.26f, 0.29f, b);
  return mixf(0.5f * A, 1.0f, B);
}
inline Paint coat(Coat o = {}) {
  return [o](const Dot& d) {
    Look l;
    const float big = fbm3(d.p * 1.7f, o.seed, 3), mid = fbm3(d.p * 8.5f, o.seed + 2, 4), small = fbm3(d.p * 46, o.seed + 4, 3), grain = noise3(d.p * 420, o.seed + 6);
    const float up = d.n.y, side = sat(1.25f - std::fabs(up) * 1.5f);
    // ---- the paint: sun on what lies flat, rain down what stands
    float v = 1 + 0.10f * big + 0.07f * mid + 0.05f * small + 0.03f * grain;
    if (!o.inside) {
      v *= 1 + 0.05f * up;
      if (side > 0) { const vec3 t = normalize(cross(vec3(0, 1, 0), d.n)); const float u = dot(d.p, t); v *= 1 - 0.16f * side * sat(noise3({u * 21, d.p.y * 1.3f, 0.5f}, o.seed + 8) + 0.35f * noise3({u * 63, d.p.y * 2.9f, 1.5f}, o.seed + 9)); }
    }
    l.c = o.c * (v * o.shade);
    l.rough = o.rough + 0.06f * mid + 0.05f * small;
    l.h = 0.035f * grain + 0.10f * small + (o.grit > 0 ? o.grit * 0.45f * sat(up * 2 - 0.6f) * noise3(d.p * 150, o.seed + 12) : 0);
    // ---- what is drawn there
    float gap = 0, by = 1;
    if (const auto* k = drawn.at(d.p)) for (int i : *k) {
      const Seam& s = drawn.seams[i];
      vec3 q = d.p - s.a, e = s.b - s.a;
      const float off = dot(q, d.n);
      if (std::fabs(off) > 0.045f) continue;
      q -= d.n * off; e -= d.n * dot(e, d.n);
      const float ll = length2(e);
      if (ll < 1e-8f) continue;
      const float t = clampv(dot(q, e) / ll, 0.0f, 1.0f), r = length(q - e * t);
      if (s.kind == S_GAP) {
        const float w = std::max(s.w, d.fine * 0.7f), g = 1 - smooth(w * 0.35f, w * 0.9f, r);
        gap = std::max(gap, g * std::min(1.0f, s.w / (d.fine * 0.6f))); l.h -= 3.2f * g; by = std::min(by, r / 0.022f);
      } else if (s.kind == S_WELD) {
        const float along = t * std::sqrt(ll), g = sat(1 - sq(r / (s.w * (1 + 0.25f * noise3(d.p * 60, 71)))));
        l.h += (2.8f + 0.7f * std::sin(along * 520 + 2 * noise3(d.p * 30, 72))) * std::sqrt(g); by = std::min(by, r / 0.030f);
      } else {
        const float L = std::sqrt(ll), step = s.kind == S_RIVETS ? 0.050f : 0.11f, n = std::max(1.0f, std::round(L / step)), at = std::round(t * n) / n, m = length(q - e * at);
        const float g = sat(1 - sq(m / s.w));
        if (s.kind == S_RIVETS) l.h += 0.9f * std::sqrt(g); else { l.h += m < s.w ? 1.1f : 0; if (m < s.w * 0.45f) l.h -= 1.4f; }
        by = std::min(by, m / 0.018f);
      }
    }
    // ---- where it is worn: a shine at first, then what is under it
    const float rub = d.e * 0.95f + 0.50f * mid + 0.32f * small, chip = smooth(0.86f, 0.94f, rub * (0.80f + 0.20f * o.worn) + (o.worn - 1) * 0.12f), scuff = smooth(0.62f, 0.80f, small * 0.8f + mid * 0.55f + 0.10f * grain) * 0.6f * o.worn;
    l.c = mix(l.c, l.c * 1.22f + vec3(0.012f), sat(d.e) * 0.55f);
    const float bare = sat(std::max(chip, scuff * (0.35f + 0.65f * sat(d.e * 2))));
    float coat_ = o.livery ? 1.0f : 0.0f;
    const float deep = smooth(0.55f, 0.95f, bare + 0.25f * grain);
    l.c = mix(l.c, mix(PRIMER, STEEL * (0.55f + 0.25f * small), deep), bare); coat_ *= 1 - bare; l.metal = bare * deep * 0.6f; l.rough = mixf(l.rough, 0.50f, bare * deep); l.h -= 0.12f * bare;
    // ---- stencils
    for (auto& m : drawn.marks) {
      const vec3 q = d.p - m.o, n = cross(m.r, m.d);
      if (std::fabs(dot(q, n)) > 0.10f || dot(d.n, n) > -0.35f) continue;
      const vec4 c = printAt(prints[m.print], dot(q, m.r) / m.k, dot(q, m.d) / m.k, d.fine / m.k);
      if (c.w <= 0.003f) continue;
      const float a = c.w * (1 - m.worn * smooth(0.10f, 0.45f, small * 0.7f + mid * 0.6f)) * (1 - bare);
      l.c = mix(l.c, m.c.x < 0 ? c.xyz() : m.c, a); coat_ *= 1 - a; l.rough = mixf(l.rough, 0.6f, a);
    }
    // ---- dirt: in what lies deep, along what is drawn, what has run down from it; dust on what lies flat; mud from below
    const float hollow = sat((0.80f - d.ao) * 1.55f) * (0.75f + 0.5f * mid), round_ = sat(1 - by) * (0.45f + 0.5f * sat(mid + 0.5f));
    float dirt = sat(std::max(hollow, round_ * 0.75f)) * o.dirt;
    if (o.dark) l.c = l.c * (1 - 0.72f * dirt); else l.c = mix(l.c, GRIME, dirt * 0.86f), coat_ *= 1 - dirt * 0.86f;
    l.c = l.c * (1 - 0.90f * gap); l.rough = mixf(l.rough, 0.88f, std::max(dirt * 0.8f, gap)); l.metal *= 1 - std::max(dirt, gap);
    if (!o.inside) {
      const float lies = sat(up * 1.7f - 0.55f) * sat(0.30f + 0.75f * mid + 0.55f * big + 0.6f * sat((0.92f - d.ao) * 4)) * 0.62f * o.dust * (1 - 0.6f * d.e);
      l.c = mix(l.c, DUST * (1 + 0.2f * small), lies); coat_ *= 1 - lies; l.rough = mixf(l.rough, 0.95f, lies); l.metal *= 1 - lies;
      if (o.mud > 0) {
        // (thick at the foot of it; above that only where a splash of it has got to)
        const float n1 = fbm3(d.p * vec3(2.3f, 2.9f, 2.3f), 81, 4), n2_ = fbm3(d.p * 13, 82, 3), high = (o.mud - d.p.y) / 0.55f;
        const float thick = smooth(0.35f, 0.95f, high + 0.65f * n1 + 0.22f * n2_), film = sat(high * 0.55f + 0.55f + 0.5f * n1) * sat((o.mud + 0.45f - d.p.y) * 2.2f), thrown = sat(std::max(thick * (0.80f + 0.2f * n2_), film * 0.38f));
        l.c = mix(l.c, mix(DUST * 0.62f, MUD, thick) * (1 + 0.22f * n2_ + 0.10f * small), thrown); coat_ *= 1 - thrown; l.rough = mixf(l.rough, 0.96f, thrown); l.metal *= 1 - thrown; l.h += 0.9f * thick * (0.6f + 0.4f * n2_);
      }
    }
    l.coat = coat_;
    l.pat = o.livery ? blotAt(d.p) : 0;
    return l;
  };
}
inline Paint plain(vec3 c, float rough = 0.7f, u32 seed = 3, float worn = 0.6f, float dirt = 1, bool inside = false) { Coat o; o.livery = false; o.c = c; o.rough = rough; o.seed = seed; o.worn = worn; o.dirt = dirt; o.inside = inside; return coat(o); }
// steel that was blackened once
inline Paint gunSteel(u32 seed = 5, float dust = 0.5f) {
  return [=](const Dot& d) {
    Look l;
    const float mid = fbm3(d.p * 22, seed), fine = fbm3(d.p * 180, seed + 3, 3);
    const float rub = sat(d.e * 0.9f + 0.45f * mid + 0.3f * fine - 0.35f);
    l.c = mix(vec3(0.030f, 0.031f, 0.033f) * (1 + 0.25f * mid + 0.15f * fine), vec3(0.26f, 0.255f, 0.245f), rub * 0.75f); l.metal = 0.35f + 0.55f * rub; l.rough = 0.46f - 0.08f * rub + 0.08f * fine; l.h = 0.03f * fine;
    const float dirt = sat((0.75f - d.ao) * 1.5f), lies = sat(d.n.y * 1.5f - 0.5f) * sat(0.35f + mid) * 0.35f * dust;
    l.c = mix(l.c, GRIME, dirt * 0.7f); l.c = mix(l.c, DUST, lies); l.metal *= 1 - std::max(dirt * 0.8f, lies); l.rough = mixf(l.rough, 0.9f, std::max(dirt * 0.7f, lies));
    return l;
  };
}
inline Paint bareSteel(u32 seed = 7, vec3 c = {0.42f, 0.41f, 0.39f}, float rough = 0.34f) {
  return [=](const Dot& d) {
    Look l;
    const float mid = fbm3(d.p * 26, seed), fine = fbm3(d.p * 210, seed + 3, 3);
    l.c = c * (1 + 0.16f * mid + 0.08f * fine); l.metal = 1; l.rough = rough + 0.10f * mid + 0.06f * fine; l.h = 0.03f * fine;
    const float dirt = sat((0.80f - d.ao) * 1.5f + 0.35f * mid);
    l.c = mix(l.c, vec3(0.040f, 0.030f, 0.022f), dirt * 0.85f); l.metal = 1 - dirt * 0.85f; l.rough = mixf(l.rough, 0.85f, dirt * 0.85f);
    return l;
  };
}
// a track: rust and earth, bright where it runs on the wheels and on the road
inline Paint trackSteel(u32 seed = 9) {
  return [=](const Dot& d) {
    Look l;
    const float mid = fbm3(d.p * 40, seed), fine = fbm3(d.p * 230, seed + 3, 3), rub = sat(d.e * 1.2f + 0.5f * mid + 0.3f * fine - 0.45f);
    l.c = mix(vec3(0.075f, 0.052f, 0.036f) * (1 + 0.35f * mid + 0.2f * fine), vec3(0.34f, 0.32f, 0.29f), rub); l.metal = 0.2f + 0.75f * rub; l.rough = 0.80f - 0.42f * rub; l.h = 0.12f * fine;
    const float mud = sat(0.45f * mid + 0.35f + (0.70f - d.ao) * 1.2f) * (1 - rub * 0.8f) * 0.7f;
    l.c = mix(l.c, MUD, mud); l.metal *= 1 - mud; l.rough = mixf(l.rough, 0.95f, mud);
    return l;
  };
}
inline Paint rubber(u32 seed = 11, float dust = 0.8f, vec3 c = {0.022f, 0.022f, 0.022f}) {
  return [=](const Dot& d) {
    Look l;
    const float mid = fbm3(d.p * 18, seed), fine = fbm3(d.p * 170, seed + 3, 3);
    l.c = c * (1 + 0.3f * mid + 0.15f * fine) + vec3(0.016f) * sat(d.e); l.rough = 0.80f + 0.08f * mid; l.h = 0.05f * fine;
    const float k = sat(0.30f + 0.75f * mid + 0.25f * fine + (0.80f - d.ao) * 1.0f) * dust * 0.75f;
    l.c = mix(l.c, mix(MUD, DUST, 0.45f), k * 0.72f); l.rough = mixf(l.rough, 0.96f, k);
    return l;
  };
}
inline Paint cloth(vec3 c, u32 seed = 13, float fold = 1) {
  return [=](const Dot& d) {
    Look l;
    const float big = fbm3(d.p * 6, seed, 3), mid = fbm3(d.p * 28, seed + 2), fine = fbm3(d.p * 240, seed + 4, 2), cr = ridge3(d.p * vec3(9, 16, 9), seed + 6, 2);
    const float th = std::sin(d.at.x * 2600) * std::sin(d.at.y * 2600);
    l.c = c * (1 + 0.22f * big + 0.14f * mid + 0.08f * fine + 0.06f * th); l.rough = 0.92f; l.h = fold * (2.0f * big + 1.2f * mid - 1.2f * smooth(0.7f, 0.97f, cr)) + 0.08f * th;
    l.c = l.c * (0.55f + 0.45f * smooth(0.25f, 0.95f, d.ao));
    const float lies = sat(d.n.y * 1.4f - 0.3f) * sat(0.3f + mid) * 0.35f;
    l.c = mix(l.c, DUST, lies);
    return l;
  };
}
inline Paint darkGlass(vec3 c = {0.010f, 0.015f, 0.014f}) { return [=](const Dot& d) { Look l; const float s = fbm3(d.p * 30, 15); l.c = c + vec3(0.02f, 0.017f, 0.012f) * sat(0.2f + s + (0.8f - d.ao)); l.rough = 0.07f + 0.10f * sat(s + 0.3f); return l; }; }
inline Paint lampGlass(vec3 c = {0.75f, 0.75f, 0.72f}) { return [=](const Dot& d) { Look l; const float r = std::sin(d.at.x * 700) * 0.5f + 0.5f; l.c = c * (0.7f + 0.3f * r); l.rough = 0.16f; l.h = 0.3f * r; return l; }; }
inline Paint black(float rough = 0.95f) { return [=](const Dot&) { Look l; l.c = vec3(0.006f); l.rough = rough; return l; }; }

// ---------------------------------------------------------------- what more than one of them has
struct Look0;
inline std::vector<vec3> arc(vec3 c, vec3 a, vec3 b, float r, float from, float to, int n) { std::vector<vec3> o; for (int k = 0; k <= n; k++) { const float t = from + (to - from) * k / n; o.push_back(c + (a * std::cos(t) + b * std::sin(t)) * r); } return o; }
// a bent rod, its corners rounded: through all of them
inline std::vector<vec3> bent(const std::vector<vec3>& l, float r, int n = 4) {
  std::vector<vec3> o{l[0]};
  for (size_t k = 1; k + 1 < l.size(); k++) {
    const vec3 a = normalize(l[k - 1] - l[k]), b = normalize(l[k + 1] - l[k]);
    const float d = std::min(r, 0.45f * std::min(dist(l[k], l[k - 1]), dist(l[k], l[k + 1])));
    for (int i = 0; i <= n; i++) { const float t = (float)i / n; o.push_back((l[k] + a * d) * sq(1 - t) + l[k] * (2 * t * (1 - t)) + (l[k] + b * d) * sq(t)); }
  }
  o.push_back(l.back());
  return o;
}
// an outline told by z and y (and how round each corner is), between two x (its face looks to +x)
inline std::vector<vec2> zy(const std::vector<vec3>& l, int steps = 3) { std::vector<vec3> o; for (auto& q : l) o.push_back({-q.x, q.y, q.z}); return rounded(o, steps); }
inline void side(Make& k, const std::vector<vec3>& l, float x0, float x1, float off, const Paint& face, const Paint& wall, const Paint& back, float f = 1, float rim = 0.02f) { k.sheet({0, 0, 0}, {0, 0, -1}, {0, 1, 0}, zy(l), x0, x1, off, face, wall, back, f, rim); }
// a pane of glass: its corners one after another, looking to where `out` is
inline void pane(Make& k, const std::vector<vec3>& c, vec3 out) {
  const u8 was = k.kind;
  k.kind = PK_GLASS;
  Part& q = k.part(1, 1, {}, 1);
  vec3 n = normalize(cross(c[1] - c[0], c[2] - c[0]));
  if (dot(n, out) < 0) n = -n;
  for (auto& p : c) k.put(q, p, n, {0, 0});
  for (u32 i = 1; i + 1 < c.size(); i++) Make::tri(q, 0, i, i + 1);
  k.kind = was;
}
// a handle to take hold of: from a to b, standing out along n
inline void handle(Make& k, vec3 a, vec3 b, vec3 n, float out, float r, const Paint& p) { k.tube(bent({a, a + n * out, b + n * out, b}, out * 0.6f, 3), r, 6, p); }
// a lamp: its middle, which way it looks, how large; the group it belongs to (what of it is lit is up to the game: 1 before, 2 behind)
inline void lamp(Make& k, vec3 p, vec3 way, float r, int group, const Paint& body, const Paint& lens, float deep = 1) {
  way = normalize(way);
  k.lathe(p - way * (r * 0.9f * deep), way, {{0, 0}, {0, r * 0.75f}, {r * 0.35f * deep, r * 1.02f}, {r * 0.95f * deep, r * 1.08f}, {r * 1.02f * deep, r * 1.02f}, {r * 0.96f * deep, r * 0.90f}, {r * 0.80f * deep, r * 0.88f}}, 14, body, 1.2f);
  const u8 was = k.glow;
  k.glow = (u8)group;
  k.lathe(p - way * (r * 0.9f * deep), way, {{r * 0.80f * deep, r * 0.89f}, {r * 0.92f * deep, r * 0.60f}, {r * 0.96f * deep, 0}}, 14, lens, 1.3f);
  k.glow = was;
}
// a heavy machine gun about its pin, its mouth at -z (1.36 m from there): for whoever stands behind it
inline void heavyGun(Make& k, int bone, vec3 pin, bool box, float flip = 1) {
  const int was = k.bone;
  const mat4 at = k.at;
  k.bone = bone;
  k.at = at * translation(pin);
  const Paint g = gunSteel(21), g2 = gunSteel(22, 0.8f), ammo = plain({0.075f, 0.085f, 0.045f}, 0.72f, 23, 1.2f);
  // the receiver
  k.boxOf({-0.045f, -0.050f, -0.26f}, {0.045f, 0.062f, 0.36f}, 0.006f, g, 1.4f);
  k.boxOf({-0.050f, 0.060f, -0.20f}, {0.050f, 0.078f, 0.20f}, 0.006f, g2, 1.3f);           // its lid
  k.boxOf({-0.052f, -0.030f, 0.335f}, {0.052f, 0.050f, 0.375f}, 0.006f, g2, 1.3f);
  k.rod({0.050f, 0.026f, 0.13f}, {0.105f, 0.026f, 0.13f}, 0.0095f, 8, g2, 1.4f);            // what it is cocked with
  k.boxOf({0.045f, 0.012f, -0.02f}, {0.053f, 0.040f, 0.20f}, 0.002f, g, 1.2f);
  k.bolts({{{0.046f, -0.028f, -0.18f}, {1, 0, 0}}, {{0.046f, -0.028f, 0.28f}, {1, 0, 0}}, {{0.046f, 0.048f, 0.30f}, {1, 0, 0}}, {{-0.046f, -0.028f, -0.18f}, {-1, 0, 0}}, {{-0.046f, -0.028f, 0.28f}, {-1, 0, 0}}, {{-0.046f, 0.048f, 0.30f}, {-1, 0, 0}}}, 0.009f, g2);
  // the barrel in its jacket, and its mouth
  k.lathe({0, 0.02f, -0.26f}, {0, 0, -1}, {{0, 0.034f}, {0.03f, 0.040f}, {0.10f, 0.040f}, {0.105f, 0.034f}, {0.30f, 0.034f}, {0.31f, 0.024f}, {0.98f, 0.0185f}, {0.98f, 0.028f}, {1.09f, 0.031f}, {1.10f, 0.024f}, {1.10f, 0.0075f}, {1.02f, 0.0065f}}, 14, [](const Dot& d) {
    Look l = gunSteel(24)(d);
    // (holes in the jacket: four rows of them)
    const float a = d.at.y, u = std::fmod(d.at.x / 0.0628f + 0.5f * std::floor((a - 0.16f) / 0.036f) + 8, 1.0f) - 0.5f, v = std::fmod((a - 0.16f) / 0.036f + 8, 1.0f) - 0.5f;
    if (a > 0.17f && a < 0.36f && std::hypot(u * 0.0628f, v * 0.036f) < 0.0105f) { l.c = vec3(0.004f); l.metal = 0; l.rough = 1; l.h = -6; }
    return l;
  }, 1.5f);
  k.boxOf({-0.006f, 0.05f, -1.30f}, {0.006f, 0.092f, -1.27f}, 0.001f, g2, 1.3f);
  k.boxOf({-0.022f, 0.076f, 0.12f}, {0.022f, 0.088f, 0.17f}, 0.002f, g2, 1.3f); k.boxOf({-0.018f, 0.088f, 0.155f}, {0.018f, 0.128f, 0.160f}, 0.001f, g2, 1.3f);
  k.tube(bent({{0, 0.052f, -0.36f}, {0, 0.115f, -0.36f}, {0, 0.115f, -0.48f}}, 0.03f), 0.010f, 7, g, 1.2f);
  // two grips to hold it by, the trigger between them
  for (float s : {-1.0f, 1.0f}) {
    k.lathe({s * 0.052f, -0.055f, 0.435f}, {0, 1, 0}, {{0, 0}, {0, 0.013f}, {0.02f, 0.0165f}, {0.055f, 0.0175f}, {0.09f, 0.0165f}, {0.115f, 0.013f}, {0.115f, 0}}, 10, plain({0.055f, 0.032f, 0.018f}, 0.55f, 26, 0.8f), 1.4f);
    k.boxOf({s * 0.052f - 0.008f, 0.052f, 0.365f}, {s * 0.052f + 0.008f, 0.062f, 0.445f}, 0.002f, g); k.boxOf({s * 0.052f - 0.008f, -0.064f, 0.365f}, {s * 0.052f + 0.008f, -0.054f, 0.445f}, 0.002f, g);
  }
  k.boxOf({-0.018f, 0.004f, 0.372f}, {0.018f, 0.014f, 0.420f}, 0.002f, g2, 1.2f);
  // its cradle, the box its rounds are in and the belt of them
  k.boxOf({-0.062f, -0.085f, -0.20f}, {0.062f, -0.055f, 0.14f}, 0.006f, g2); k.boxOf({-0.064f, -0.085f, -0.07f}, {-0.050f, 0.02f, 0.05f}, 0.004f, g2); k.boxOf({0.050f, -0.085f, -0.07f}, {0.064f, 0.02f, 0.05f}, 0.004f, g2);
  if (box) {
    const float s = -flip;
    k.boxOf({s > 0 ? 0.085f : -0.245f, -0.215f, -0.17f}, {s > 0 ? 0.245f : -0.085f, -0.005f, 0.13f}, 0.008f, ammo, 1.1f);
    k.boxOf({s > 0 ? 0.080f : -0.250f, -0.012f, -0.175f}, {s > 0 ? 0.250f : -0.080f, 0.006f, 0.135f}, 0.005f, ammo, 1.1f);
    const std::vector<vec3> b = curve({{s * 0.165f, 0.0f, -0.02f}, {s * 0.150f, 0.050f, -0.02f}, {s * 0.105f, 0.066f, -0.02f}, {s * 0.045f, 0.045f, -0.02f}}, 0.012f);
    const mat4 here = k.at;
    int first = -1, end = -1;
    mat4 at0;
    for (size_t i = 0; i + 1 < b.size(); i += 1) {
      const vec3 d = normalize(b[i + 1] - b[i]);
      const mat4 m = here * trs(b[i], fromTo({1, 0, 0}, d));
      if (first < 0) { first = k.mark(); at0 = m; k.at = m; k.lathe({0, 0, 0.060f}, {0, 0, -1}, {{0, 0}, {0, 0.0068f}, {0.075f, 0.0068f}, {0.085f, 0.0048f}, {0.098f, 0.0046f}, {0.118f, 0.0008f}}, 7, bareSteel(27, {0.55f, 0.36f, 0.14f}, 0.30f), 1.3f); end = k.mark(); k.at = here; }
      else k.again(first, end, m * inverse(at0));
    }
  }
  k.at = at; k.bone = was;
}
// a can of petrol; standing, its broad side to z
inline void can(Make& k, vec3 foot, float yaw, const Paint& p) {
  const mat4 at = k.at;
  k.at = at * trs(foot, axisAngle({0, 1, 0}, yaw));
  const std::vector<vec2> l = rounded({{-0.17f, 0, 0.03f}, {0.17f, 0, 0.03f}, {0.17f, 0.40f, 0.05f}, {0.10f, 0.45f, 0.02f}, {-0.14f, 0.45f, 0.03f}, {-0.17f, 0.42f, 0.02f}}, 2);
  auto pressed = [p](const Dot& d) { Look o = p(d); const float x = std::fabs(d.at.x - 0.17f), y = d.at.y - 0.05f; const float u = std::fabs(x - y * 0.36f), w = std::fabs(x - (0.38f - y) * 0.36f); if (y > 0.02f && y < 0.36f) o.h -= 3.0f * (std::exp(-sq(u / 0.010f)) + std::exp(-sq(w / 0.010f))); return o; };
  k.plate(l, -0.080f, 0.080f, 0.012f, pressed, p, pressed);
  for (float z : {-0.045f, 0.0f, 0.045f}) k.tube(bent({{-0.10f, 0.445f, z}, {-0.09f, 0.485f, z}, {0.04f, 0.485f, z}, {0.05f, 0.445f, z}}, 0.02f, 2), 0.009f, 6, p);
  k.lathe({0.115f, 0.44f, 0}, {0.35f, 1, 0}, {{0, 0.028f}, {0.03f, 0.028f}, {0.03f, 0.033f}, {0.05f, 0.033f}, {0.05f, 0}}, 10, gunSteel(29));
  k.at = at;
}
// a box of rounds
inline void ammoBox(Make& k, vec3 foot, float yaw, const Paint& p) {
  const mat4 at = k.at;
  k.at = at * trs(foot, axisAngle({0, 1, 0}, yaw));
  k.boxOf({-0.078f, 0, -0.150f}, {0.078f, 0.170f, 0.150f}, 0.008f, p); k.boxOf({-0.083f, 0.160f, -0.155f}, {0.083f, 0.186f, 0.155f}, 0.006f, p);
  handle(k, {0, 0.184f, -0.06f}, {0, 0.184f, 0.06f}, {0, 1, 0}, 0.024f, 0.005f, gunSteel(31)); k.boxOf({-0.020f, 0.095f, 0.150f}, {0.020f, 0.176f, 0.160f}, 0.003f, gunSteel(32));
  k.at = at;
}
// something rolled up and tied: from a to b
inline void roll(Make& k, vec3 a, vec3 b, float r, const Paint& p, u32 seed) {
  const float L = dist(a, b);
  std::vector<vec3> l;
  for (int i = 0; i <= 14; i++) { const float t = i / 14.0f; l.push_back(mix(a, b, t) - vec3(0, 0.012f * std::sin(t * PI), 0)); }
  const std::vector<float> ties = {0.2f, 0.5f, 0.8f};
  k.tube(l, [=](float t) { float w = 1 + 0.05f * noise3({t * 9, (float)seed, 0}, 41); for (float q : ties) w -= 0.13f * std::exp(-sq((t - q) * L / 0.05f)); return r * w; }, 14, p);
  for (float q : ties) k.lathe(mix(a, b, q) - normalize(b - a) * 0.014f - vec3(0, 0.012f * std::sin(q * PI), 0), b - a, {{0, r * 0.90f}, {0, r * 0.915f}, {0.028f, r * 0.915f}, {0.028f, r * 0.90f}}, 14, cloth({0.045f, 0.045f, 0.032f}, 43, 0.2f));
}
// a bag that has been packed full
inline void bag(Make& k, vec3 mid, vec3 h, float yaw, const Paint& p, u32 seed) {
  const mat4 at = k.at;
  k.at = at * trs(mid, axisAngle({0, 1, 0}, yaw));
  auto f = [=](float u, float v) {
    const float a = u * TAU, b = (v - 0.5f) * PI;
    auto pw = [](float x, float e) { return (x < 0 ? -1.0f : 1.0f) * std::pow(std::fabs(x), e); };
    vec3 q{pw(std::cos(b), 0.55f) * pw(std::cos(a), 0.55f), pw(std::sin(b), 0.60f), pw(std::cos(b), 0.55f) * pw(std::sin(a), 0.55f)};
    const float n = 1 + 0.09f * noise3(q * 1.7f + vec3((float)seed), 51) + 0.04f * noise3(q * 4 + vec3((float)seed), 52);
    return q * h * n;
  };
  k.skin(20, 12, f, p, 0.9f, -1, 8, 6);
  k.at = at;
}
// what one sees out by from inside: a block of glass in a hood
inline void sightBlock(Make& k, vec3 p, float yaw, const Paint& body, float s = 1) {
  const mat4 at = k.at;
  k.at = at * trs(p, axisAngle({0, 1, 0}, yaw));
  k.solid({{0.075f * s, 0, -0.045f * s}, {0.075f * s, 0.055f * s, -0.035f * s}, {0.075f * s, 0.075f * s, 0.0f}, {0.075f * s, 0.070f * s, 0.060f * s}, {0.075f * s, 0, 0.075f * s}}, {{0, 1, ~1, ~0}, {1, 2, ~2, ~1}, {2, 3, ~3, ~2}, {3, 4, ~4, ~3}, {0, 1, 2, 3, 4}}, 0.006f, body, 1, 0.008f);
  k.sheet({0, 0.029f * s, -0.0425f * s}, {-1, 0, 0}, {0, 0.98f, 0.18f}, rect(-0.060f * s, -0.020f * s, 0.060f * s, 0.020f * s, 0.006f, 2), 0, 0.004f, 0.001f, darkGlass({0.012f, 0.022f, 0.020f}), gunSteel(33), {}, 1.3f);
  k.at = at;
}
// a whip of an aerial, on its foot
inline void aerial(Make& k, vec3 foot, float high, vec3 lean, const Paint& body) {
  k.lathe(foot, {0, 1, 0}, {{0, 0.055f}, {0.02f, 0.055f}, {0.03f, 0.038f}, {0.10f, 0.036f}, {0.11f, 0.024f}, {0.24f, 0.020f}, {0.25f, 0.011f}, {0.25f, 0}}, 12, body);
  std::vector<vec3> l;
  for (int i = 0; i <= 8; i++) { const float t = i / 8.0f; l.push_back(foot + vec3(0, 0.24f + (high - 0.24f) * t, 0) + lean * (t * t)); }
  const bool was = k.keep;
  k.tube(l, [](float t) { return 0.0075f - 0.0045f * t; }, 5, gunSteel(35, 0));
  k.keep = was;
}
// six barrels in a ring that spin: about its pin, its mouths at -z. grips: for whoever stands behind it (else it is bolted on and fired from afar)
inline void miniGun(Make& k, int bone, int spins, vec3 pin, float reach, bool grips) {
  const int was = k.bone;
  const mat4 at = k.at;
  const Paint g = gunSteel(91), g2 = gunSteel(92, 0.8f);
  k.at = at * translation(pin);
  k.bone = spins;
  const float R = 0.041f, z0 = -0.10f, L = reach + z0;
  const int a = k.mark();
  k.lathe({0, R, z0}, {0, 0, -1}, {{0, 0.0125f}, {0.10f, 0.0125f}, {0.11f, 0.0105f}, {L, 0.0100f}, {L, 0.0045f}, {L - 0.06f, 0.0040f}, {L - 0.06f, 0}}, 8, g, 1.2f);
  const int b = k.mark();
  const mat4 here = k.at;
  for (int i = 1; i < 6; i++) k.again(a, b, here * trs({0, 0, 0}, axisAngle({0, 0, 1}, TAU * i / 6)) * inverse(here));
  for (float z : {z0 - 0.02f, z0 - L * 0.52f, z0 - L + 0.07f}) k.lathe({0, 0, z}, {0, 0, -1}, {{0, 0}, {0, 0.056f}, {0.004f, 0.060f}, {0.018f, 0.060f}, {0.022f, 0.056f}, {0.022f, 0}}, 18, g2, 1.1f);
  k.lathe({0, 0, z0}, {0, 0, -1}, {{0, 0.014f}, {L - 0.08f, 0.013f}, {L - 0.08f, 0}}, 8, g);
  k.bone = bone;
  k.lathe({0, 0, 0.22f}, {0, 0, -1}, {{0, 0}, {0, 0.058f}, {0.03f, 0.074f}, {0.12f, 0.078f}, {0.24f, 0.078f}, {0.27f, 0.066f}, {0.34f, 0.066f}, {0.34f, 0}}, 18, g2, 1.1f);
  k.lathe({0.052f, -0.075f, 0.30f}, {0, 0, -1}, {{0, 0}, {0, 0.036f}, {0.01f, 0.040f}, {0.19f, 0.040f}, {0.20f, 0.034f}, {0.24f, 0.030f}, {0.24f, 0}}, 14, g);
  k.boxOf({-0.050f, -0.055f, -0.06f}, {0.050f, 0.055f, 0.10f}, 0.008f, g2); k.boxOf({-0.120f, -0.035f, -0.02f}, {-0.04f, 0.050f, 0.10f}, 0.010f, g2);
  k.bolts({{{0, 0.070f, 0.18f}, {0, 0.6f, 1}}, {{0.05f, 0.050f, 0.18f}, {0.5f, 0.4f, 1}}, {{-0.05f, 0.050f, 0.18f}, {-0.5f, 0.4f, 1}}}, 0.008f, g);
  if (grips) {
    for (float s : {-1.0f, 1.0f}) {
      k.lathe({s * 0.070f, -0.050f, 0.400f}, {0, 1, 0}, {{0, 0}, {0, 0.013f}, {0.02f, 0.0165f}, {0.06f, 0.0175f}, {0.10f, 0.0160f}, {0.12f, 0.012f}, {0.12f, 0}}, 10, plain({0.018f, 0.018f, 0.019f}, 0.7f, 93, 0.8f), 1.3f);
      k.boxOf({s * 0.070f - 0.009f, 0.066f, 0.20f}, {s * 0.070f + 0.009f, 0.080f, 0.412f}, 0.003f, g); k.boxOf({s * 0.070f - 0.009f, -0.064f, 0.20f}, {s * 0.070f + 0.009f, -0.050f, 0.412f}, 0.003f, g);
    }
    k.boxOf({-0.075f, -0.060f, 0.205f}, {0.075f, 0.078f, 0.235f}, 0.006f, g2);
  }
  k.at = at; k.bone = was;
}
// a pod of rockets: about its middle, its mouths at -z; n round one in the middle
inline void rocketPod(Make& k, vec3 mid, float r, float half, int n, const Paint& body) {
  const mat4 at = k.at;
  k.at = at * translation(mid);
  const Paint in = black(), tip = plain({0.045f, 0.046f, 0.040f}, 0.5f, 95, 0.6f, 0.8f);
  k.lathe({0, 0, half}, {0, 0, -1}, {{0, r * 0.86f}, {0.02f, r * 0.94f}, {0.05f, r}, {half * 2 - 0.06f, r}, {half * 2 - 0.01f, r * 0.97f}, {half * 2, r * 0.93f}, {half * 2 - 0.004f, r * 0.90f}}, 24, body, 1.1f);
  for (float z : {-half + 0.004f, half - 0.004f}) k.lathe({0, 0, z}, {0, 0, z < 0 ? -1.0f : 1.0f}, {{0, r * 0.93f}, {0, 0}}, 24, gunSteel(96), 1.0f);
  std::vector<std::pair<vec3, vec3>> l{{{0, 0, -half}, {0, 0, -1}}};
  const float d = r * 0.61f, t = r * 0.245f;
  for (int i = 0; i < n; i++) { const float a = TAU * (i + 0.5f) / n; l.push_back({{std::cos(a) * d, std::sin(a) * d, -half}, {0, 0, -1}}); }
  k.many(l, [&] { k.lathe({0, 0, 0.0f}, {0, 0, 1}, {{-0.03f, t}, {0.012f, t}, {0.012f, t * 0.86f}, {-0.02f, t * 0.84f}}, 12, gunSteel(97), 1.2f); k.lathe({0, 0, -0.012f}, {0, 0, 1}, {{0, t * 0.86f}, {0, 0}}, 12, in, 0.8f); k.lathe({0, 0, -0.05f}, {0, 0, 1}, {{0, t * 0.60f}, {0.04f, t * 0.58f}, {0.075f, t * 0.40f}, {0.095f, t * 0.12f}, {0.095f, 0}}, 10, tip, 1.2f); });
  std::vector<std::pair<vec3, vec3>> b;
  for (auto& q : l) b.push_back({{q.first.x, q.first.y, half}, {0, 0, 1}});
  k.many(b, [&] { k.lathe({0, 0, 0.0f}, {0, 0, 1}, {{-0.02f, t}, {0.010f, t}, {0.010f, t * 0.84f}, {-0.004f, t * 0.82f}}, 12, gunSteel(98), 1.1f); k.lathe({0, 0, 0.001f}, {0, 0, 1}, {{0, t * 0.84f}, {0, 0}}, 12, in, 0.7f); });
  k.at = at;
}

// ---------------------------------------------------------------- a body built on frames, as aircraft are: along z how wide it is, how high its back and its belly, where it is widest, how square
struct Frames {
  Run w, top, bot, mid, nt, nb;                    // (nt, nb: 2 round, more: squarer, above and below)
  vec3 at(float z, float a) const {               // a: 0 its back .. 1 its belly
    const float th = PI / 2 - clampv(a, 0.0f, 1.0f) * PI, c = std::max(0.0f, std::cos(th)), s = std::sin(th), M = mid(z);
    return s >= 0 ? vec3(w(z) * std::pow(c, 2 / nt(z)), M + (top(z) - M) * std::pow(s, 2 / nt(z)), z) : vec3(w(z) * std::pow(c, 2 / nb(z)), M - (M - bot(z)) * std::pow(-s, 2 / nb(z)), z);
  }
  float where(float z, float y) const { float lo = 0, hi = 1; for (int k = 0; k < 24; k++) { const float m = (lo + hi) / 2; (at(z, m).y > y ? lo : hi) = m; } return (lo + hi) / 2; }   // at which a it is that high
  float wideAt(float z, float y) const { return at(z, where(z, y)).x; }
};
// ...and the net over its right half: lines along it at the heights one says (each a run along z), so that windows and doors end at them. u: 0 its back, 1, 2, ..: those lines, the last its belly
struct Shell {
  Frames f;
  std::vector<Run> line;
  float z0, z1;
  int n() const { return (int)line.size() + 1; }
  vec3 on(float u, float z) const {
    const int k = std::min((int)u, n() - 1);
    const float t = u - k, a = k == 0 ? 0 : f.where(z, line[k - 1](z)), b = k == n() - 1 ? 1 : f.where(z, line[k](z));
    return f.at(z, mixf(a, std::max(a, b), t));
  }
  // us between two of its lines, `each` of them; zs: where it is cut across
  std::vector<float> us(const std::vector<int>& each) const { std::vector<float> o{0}; for (int k = 0; k < n(); k++) for (int i = 1; i <= each[k]; i++) o.push_back(k + (float)i / each[k]); return o; }
};

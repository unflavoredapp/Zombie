// The arms one sees of oneself: a glove on either hand, the wrist, the sleeves, and a watch that goes. Told as a right arm, flat (src/game/arsenal.h), in tenths of a metre as the guns
// are; a left one is that in a mirror, and the watch, which only a left one has, is made the wrong way round for it.
// The hand under the glove is client/assets/hands/hand.glb (MIT): made finer here, thicker, and with all that a glove has on it.
#include "arm.h"

static HandModel H;
static float S01(float a, float b, float x) { return smooth(a, b, x); }
static float bump(float x, float w) { x /= w; return x * x < 1 ? sq(1 - x * x) : 0.0f; }
static float line(float d, float w) { return std::exp(-sq(d / w)); }

// ---------------------------------------------------------------- the hand, finer
struct Net { std::vector<vec3> p; std::vector<std::array<float, 25>> w; std::vector<std::array<int, 3>> t; std::vector<std::array<vec2, 3>> uv; };
static Net welded() {
  Net o;
  std::map<std::array<int, 3>, int> at;
  std::vector<int> id(H.P.size());
  for (size_t i = 0; i < H.P.size(); i++) {
    const std::array<int, 3> k{(int)std::lround(H.P[i].x * 2e5f), (int)std::lround(H.P[i].y * 2e5f), (int)std::lround(H.P[i].z * 2e5f)};
    auto [it, now] = at.try_emplace(k, (int)o.p.size());
    id[i] = it->second;
    if (!now) continue;
    o.p.push_back(H.P[i]);
    std::array<float, 25> w{}; float sum = 0;
    for (int e = 0; e < 4; e++) w[H.joint[i][e]] += H.w[i][e], sum += H.w[i][e];
    for (auto& x : w) x /= std::max(1e-6f, sum);
    o.w.push_back(w);
  }
  for (size_t t = 0; t + 2 < H.index.size(); t += 3) {
    const u32 a = H.index[t], b = H.index[t + 1], c = H.index[t + 2];
    const vec3 n = normalize(cross(H.P[b] - H.P[a], H.P[c] - H.P[a]));
    if (std::fabs(n.y) > 0.95f && H.P[a].y > 0.021f && H.P[b].y > 0.021f && H.P[c].y > 0.021f) continue;   // (what shuts it at the wrist)
    if (id[a] == id[b] || id[b] == id[c] || id[a] == id[c]) continue;
    o.t.push_back({id[a], id[b], id[c]});
    o.uv.push_back({H.uv[a], H.uv[b], H.uv[c]});
  }
  return o;
}
// every triangle in four, and smoother (Loop)
static Net finer(const Net& m) {
  Net o;
  struct Edge { int to[2] = {-1, -1}, n = 0, id = -1; };
  std::map<std::pair<int, int>, Edge> edge;
  auto key = [](int a, int b) { return std::pair{std::min(a, b), std::max(a, b)}; };
  for (auto& t : m.t) for (int e = 0; e < 3; e++) { Edge& q = edge[key(t[e], t[(e + 1) % 3])]; if (q.n < 2) q.to[q.n] = t[(e + 2) % 3]; q.n++; }
  const size_t n = m.p.size();
  std::vector<std::vector<int>> round_(n), rim(n);
  for (auto& [k, q] : edge) { round_[k.first].push_back(k.second); round_[k.second].push_back(k.first); if (q.n == 1) rim[k.first].push_back(k.second), rim[k.second].push_back(k.first); }
  auto mixOf = [&](std::initializer_list<std::pair<int, float>> l) { vec3 p; std::array<float, 25> w{}; for (auto& [i, k] : l) { p += m.p[i] * k; for (int e = 0; e < 25; e++) w[e] += m.w[i][e] * k; } o.p.push_back(p); o.w.push_back(w); return (int)o.p.size() - 1; };
  for (size_t i = 0; i < n; i++) {
    if (rim[i].size() == 2) { mixOf({{(int)i, 0.75f}, {rim[i][0], 0.125f}, {rim[i][1], 0.125f}}); continue; }
    const float c = (float)round_[i].size(), b = c == 3 ? 3 / 16.0f : 3 / (8 * c);
    vec3 p = m.p[i] * (1 - c * b); std::array<float, 25> w; for (int e = 0; e < 25; e++) w[e] = m.w[i][e] * (1 - c * b);
    for (int k : round_[i]) { p += m.p[k] * b; for (int e = 0; e < 25; e++) w[e] += m.w[k][e] * b; }
    o.p.push_back(p); o.w.push_back(w);
  }
  for (auto& [k, q] : edge) q.id = q.n == 2 ? mixOf({{k.first, 0.375f}, {k.second, 0.375f}, {q.to[0], 0.125f}, {q.to[1], 0.125f}}) : mixOf({{k.first, 0.5f}, {k.second, 0.5f}});
  for (size_t t = 0; t < m.t.size(); t++) {
    const auto& a = m.t[t]; const auto& u = m.uv[t];
    int mid[3]; vec2 um[3];
    for (int e = 0; e < 3; e++) mid[e] = edge[key(a[e], a[(e + 1) % 3])].id, um[e] = (u[e] + u[(e + 1) % 3]) * 0.5f;
    for (int e = 0; e < 3; e++) { o.t.push_back({a[e], mid[e], mid[(e + 2) % 3]}); o.uv.push_back({u[e], um[e], um[(e + 2) % 3]}); }
    o.t.push_back({mid[0], mid[1], mid[2]}); o.uv.push_back({um[0], um[1], um[2]});
  }
  return o;
}
static std::vector<vec3> normalsOf(const Net& m) {
  std::vector<vec3> n(m.p.size());
  for (auto& t : m.t) { const vec3 c = cross(m.p[t[1]] - m.p[t[0]], m.p[t[2]] - m.p[t[0]]); for (int e : t) n[e] += c; }
  for (auto& q : n) q = normalize(q);
  return n;
}

// ---------------------------------------------------------------- the glove: what is where on it. Lengths in mm
static const Run KNUCKLES{{{-0.046f, -0.0790f}, {-0.0236f, -0.0886f}, {-0.0018f, -0.0917f}, {0.0174f, -0.0847f}, {0.035f, -0.0739f}, {0.047f, -0.0660f}}};
static const vec2 KNUCKLE[4] = {{-0.0236f, -0.0886f}, {-0.0018f, -0.0917f}, {0.0174f, -0.0847f}, {0.035f, -0.0739f}};
static float boxed(float x, float y, float hx, float hy, float r) { const float a = std::fabs(x) - (hx - r), b = std::fabs(y) - (hy - r); return r - std::hypot(std::max(a, 0.0f), std::max(b, 0.0f)) - std::min(std::max(a, b), 0.0f); }   // (how far inside)
struct Glove {
  Spot s;
  float leather, side, hard;               // how far inside each of them it is (below 0: how far off)
  int piece = 0;                           // of what is hard: 1 over the knuckles, 2 on a finger, 3 the tab at the wrist
  float seam;                              // how far along its seam
  float rise;                              // how far that stands out
};
static Glove gloveAt(vec3 p, vec3 n) {
  Glove g;
  const Spot s = g.s = H.spot(p);
  const float a = std::fabs(s.phi), r = s.r * 1000, L = s.long_ * 1000;
  // ---- the palm's side is leather, and so are the tips
  const float palm = (-0.0105f - p.x) * 1000;
  float dig = -99, tip = -99;
  if (s.near_) { tip = (s.along - 2.46f) * L; dig = std::max((a - 1.72f) * r, tip); } else { tip = (s.along - 2.30f) * L; dig = std::max((a - 1.50f) * r, tip); }
  const float on = s.near_ ? S01(-0.30f, 0.30f, s.along) : 0;
  g.leather = mixf(palm, dig, on);
  {
    // (the thumb: its own seams fade into the palm's, wherever it is nearer to another)
    const vec3 A = H.J[1], D = H.J[2] - A; const float l = length(D), t = s.near_ ? dot(p - A, D) / (l * l) : s.along; const vec3 u = D / l, b = normalize(vec3(0.55f, 0.1f, -0.83f) - u * dot(vec3(0.55f, 0.1f, -0.83f), u)), q = p - (A + D * t);
    const float phi = s.near_ ? std::fabs(std::atan2(dot(q, cross(u, b)), dot(q, b))) : a, rr = s.near_ ? length(q) * 1000 : r;
    const float mine = S01(0.15f, 0.95f, t) * (s.near_ ? 1 - S01(13.0f, 24.0f, rr) : 1) * (1 - on);
    if (mine > 0) g.leather = mixf(g.leather, std::max((phi - 1.50f) * rr, s.near_ ? -99.0f : tip), mine);
  }
  g.side = s.near_ && s.f > 0 ? std::min(std::min((a - 0.98f) * r, (1.72f - a) * r), std::min((s.along - 0.10f) * L, -tip)) : -99;
  g.seam = tip > (a - 1.72f) * r && on > 0.5f ? s.phi * r : p.y * 1000;
  // ---- what is hard on it
  g.hard = -99; g.rise = 0;
  if (n.x > 0.05f && p.y < -0.05f) {
    const float v = p.y - KNUCKLES(p.z), d = boxed((p.z - 0.0050f) * 1000, (v - 0.0020f) * 1000, 39.0f, 12.5f, 7.0f) - 30 * (1 - S01(0.05f, 0.32f, n.x));
    if (d > g.hard) {
      g.hard = d; g.piece = 1;
      float h = 2.2f * S01(0, 2.0f, d);
      for (auto& k : KNUCKLE) h += 1.9f * bump(std::hypot(p.z - k.x, (p.y - k.y - 0.0015f) * 0.9f), 0.0098f) * S01(0.5f, 3.0f, d);
      for (float z : {-0.0127f, 0.0078f, 0.0262f}) h -= 1.5f * line((p.z - z) * 1000, 0.95f) * S01(1.0f, 3.5f, d);
      if (v > 0.0062f) h += 0.45f * S01(-0.3f, 0.3f, std::sin(v * 1000 / 2.6f * TAU)) * S01(2.0f, 3.2f, d) * S01(6.2f, 7.0f, v * 1000);
      g.rise = h;
    }
  }
  auto plate = [&](float a0, float a1, float half, float high) {
    const float x = s.phi * r, y = (s.along - (a0 + a1) / 2) * L, d = boxed(x, y, half, (a1 - a0) / 2 * L, 2.4f);
    if (d <= g.hard) return;
    g.hard = d; g.piece = 2;
    float h = high * S01(0, 1.3f, d);
    const float len = (a1 - a0) * L;
    for (float t : {-0.17f, 0.17f}) h -= 0.9f * line(y - t * len, 0.55f) * S01(0.6f, 2.0f, d);
    g.rise = h;
  };
  if (s.f > 0) { const float little = s.f == 4 ? 0.82f : 1.0f; plate(0.33f, 0.80f, 6.4f * little, 1.5f); plate(1.24f, 1.76f, 5.5f * little, 1.2f); }
  else if (s.f == 0) plate(1.22f, 1.82f, 6.2f, 1.3f);
  if (p.y > -0.03f && n.x > 0.15f) { const float d = boxed((p.z - 0.002f) * 1000, (p.y - 0.0072f) * 1000, 19.0f, 11.0f, 2.5f); if (d > g.hard) g.hard = d, g.piece = 3, g.rise = 1.2f * S01(0, 0.9f, d); }
  return g;
}
// how far it all stands out from the hand (m)
static float reliefOf(vec3 p, vec3 n) { const Glove g = gloveAt(p, n); return H.thick(p, n) + (std::max(0.0f, g.rise) + 0.35f * S01(-0.4f, 0.4f, g.leather) * (g.hard < 0)) * 0.001f; }

static Look gloveLook(const Dot& d) {
  const vec3 p = d.p * 0.1f;
  const Glove g = gloveAt(p, d.n);
  const Spot& s = g.s;
  const float L = s.long_ * 1000, under = s.f >= 0 ? sat(-std::cos(s.phi) * 1.6f + 0.1f) : sat(-d.n.x * 1.8f);
  const float big = fbm3(d.p * 2.1f, 401, 3), mid = fbm3(d.p * 9, 402, 4), small = fbm3(d.p * 48, 403, 3), grain = noise3(d.p * 190, 404);
  Look l;
  l.metal = 0;
  auto dash = [](float x, float per) { const float f = std::fabs(std::fmod(x / per + 1000, 1.0f) - 0.5f) * 2; return 1 - S01(0.62f, 0.80f, f); };
  // ---- cloth: knitted, a little heathered
  const float kx = d.p.y / 0.0125f, kz = (d.p.z + 0.3f * d.p.x) / 0.0105f, knit = std::sin(kx * TAU) * 0.5f + std::sin(kz * TAU + 0.9f * std::sin(kx * TAU)) * 0.5f;
  const vec3 cloth = vec3(0.066f, 0.069f, 0.060f) * (1 + 0.16f * big + 0.14f * mid + 0.10f * small + 0.12f * knit);
  l.c = cloth; l.rough = 0.90f; l.h = 0.9f * knit + 1.6f * mid;
  // (ribs where a finger bends, so that it can)
  if (s.f > 0) for (int k = 1; k <= 2; k++) { const float y = (s.along - k) * L, w = 1 - S01(3.2f, 5.0f, std::fabs(y)), rib = std::cos(y / 1.75f * TAU); l.h += 3.4f * w * rib; l.c = l.c * (1 + 0.28f * w * rib); }
  // ---- between the fingers: a finer, darker one
  { const float k = S01(-0.25f, 0.25f, g.side); const float rib = std::sin(d.p.y / 0.014f * TAU); l.c = mix(l.c, vec3(0.036f, 0.037f, 0.036f) * (1 + 0.20f * rib + 0.2f * mid), k); l.h = mixf(l.h, 1.0f * rib + 0.8f * mid, k); l.h -= 3.0f * line(g.side, 0.45f); l.c = l.c * (1 - 0.5f * line(g.side, 0.5f)); }
  // ---- leather
  {
    const float k = S01(-0.22f, 0.22f, g.leather);
    float crease = 0;
    for (int q = 1; q <= 2; q++) { const float y = (s.along - q) * L + 0.9f * noise3({s.phi * 1.7f, (float)q, s.near_ * 3.1f}, 411); if (s.f > 0) crease += under * (1.0f * line(y, 0.50f) + 0.55f * line(y - 2.5f, 0.45f) + 0.5f * line(y + 2.3f, 0.45f)); }
    if (s.f == 0) { const float y = (s.along - 2) * L; crease += under * (line(y, 0.5f) + 0.5f * line(y - 2.4f, 0.45f)); }
    if (s.f < 0 && d.n.x < 0) {
      const float q = std::hypot((p.y + 0.043f) / 0.034f, (p.z + 0.032f) / 0.030f) + 0.05f * mid;
      crease += sat(-d.n.x * 1.5f) * (line((q - 1) * 31, 0.75f) * S01(-0.034f, -0.022f, p.z) + 0.8f * line((p.y + 0.0585f + (p.z) * -0.34f + 0.0016f * mid) * 1000, 0.60f) * S01(-0.034f, -0.020f, p.z) * (1 - S01(0.026f, 0.036f, p.z)) + 0.8f * line((p.y + 0.0715f - (p.z) * 0.34f + 0.0016f * mid) * 1000, 0.60f) * S01(-0.016f, -0.004f, p.z));
    }
    const float wr = 1 - std::fabs(fbm3({d.p.x * 13, d.p.y * 22, d.p.z * 13}, 412, 3)) * 2.6f, wrinkle = S01(0.72f, 1.0f, wr), pore = noise3(d.p * 120, 413);
    const float grime = sat(0.30f + 0.9f * mid + 0.5f * big), rub = sat(0.35f + 0.8f * big - 0.5f * crease) * under;
    vec3 c = mix(vec3(0.190f, 0.128f, 0.074f), vec3(0.112f, 0.073f, 0.042f), grime * 0.75f) * (1 + 0.10f * small + 0.06f * pore);
    c = c * (1 - 0.52f * sat(crease)) * (1 - 0.20f * wrinkle); c = mix(c, c * 1.18f, rub * 0.5f);
    // (the tips and the saddle of the thumb: another, darker, for what has to be felt through it)
    const float tip = s.f > 0 ? S01(-0.25f, 0.25f, (s.along - 2.46f) * L) : s.f == 0 ? S01(-0.25f, 0.25f, (s.along - 2.30f) * L) : 0;
    c = mix(c, vec3(0.088f, 0.060f, 0.038f) * (1 + 0.15f * mid + 0.1f * small), tip);
    l.c = mix(l.c, c, k); l.rough = mixf(l.rough, 0.66f - 0.12f * rub + 0.06f * mid, k); l.h = mixf(l.h, 3.5f - 7.5f * crease - 1.5f * wrinkle + 0.5f * pore + 1.2f * mid, k);
    // (where it is sewn on)
    l.h -= 3.0f * line(g.leather + 0.1f, 0.38f); l.c = l.c * (1 - 0.55f * line(g.leather + 0.1f, 0.42f));
    const float th = line(g.leather - 1.6f, 0.30f) * dash(g.seam, 2.5f);
    if (g.hard < 0) { l.h += 1.8f * th - 1.4f * line(g.leather - 1.6f, 0.42f) * (1 - th); l.c = mix(l.c, vec3(0.040f, 0.030f, 0.022f), th * 0.85f); }
    if (tip > 0 || s.f >= 0) { const float y = s.f > 0 ? (s.along - 2.46f) * L : s.f == 0 ? (s.along - 2.30f) * L : -99; if (under > 0.1f) { l.h -= 2.5f * line(y, 0.4f) * k; l.c = l.c * (1 - 0.5f * line(y, 0.45f) * k); } }
  }
  // ---- the cuff: elastic
  {
    const float k = S01(-0.0062f, -0.0055f, p.y + 0.0004f * mid), rib = std::sin(std::atan2(d.p.z, d.p.x + 0.02f) * 46);
    l.c = mix(l.c, vec3(0.030f, 0.031f, 0.031f) * (1 + 0.25f * rib + 0.15f * mid), k); l.rough = mixf(l.rough, 0.92f, k); l.h = mixf(l.h, 1.5f * rib, k);
    const float y = (p.y + 0.0058f) * 1000;
    l.h -= 3.0f * line(y, 0.45f); l.c = l.c * (1 - 0.5f * line(y, 0.5f));
    const float hem = (p.y - 0.0185f) * 1000, hm = S01(-0.2f, 0.2f, hem);
    l.h += 3.0f * hm - 2.0f * line(hem, 0.4f); l.c = mix(l.c, vec3(0.026f, 0.027f, 0.027f), hm);
  }
  // ---- what is hard: moulded
  {
    const float k = S01(-0.12f, 0.12f, g.hard);
    vec3 c = vec3(0.0195f, 0.0200f, 0.0215f) * (1 + 0.14f * big + 0.12f * mid);
    float h = 0.5f * grain + 0.25f * small, rough = 0.52f + 0.08f * mid;
    const float rub = sat(0.9f * sat(g.rise - 2.6f) + 0.5f * mid - 0.15f) * (g.piece == 1);
    c = mix(c, vec3(0.052f, 0.052f, 0.053f), rub * 0.7f); rough -= 0.10f * rub;
    if (g.piece == 3) {
      // (the tab: its edge sewn, a name on it)
      const float th = line(g.hard - 1.7f, 0.26f) * dash(d.p.y * 100 + d.p.z * 100, 2.3f);
      h += 1.6f * th; c = mix(c, vec3(0.085f, 0.088f, 0.078f), th * 0.8f);
      for (int f = 0; f < 1; f++) { const Print& q = prints["glove"]; const vec4 m = printAt(q, (0.0155f - (p.z - 0.002f) - 0.0005f) * 1000, (0.0042f + p.y - 0.0072f) * 1000, d.fine * 100); if (m.w > 0) { c = mix(c, vec3(0.30f, 0.31f, 0.29f), m.w * (1 - 0.35f * sat(mid * 2))); h += 2.0f * m.w; } }
    }
    l.c = mix(l.c, c, k); l.rough = mixf(l.rough, rough, k); l.h = mixf(l.h, h, k);
    l.c = l.c * (1 - 0.6f * line(g.hard + 0.35f, 0.45f)); l.h -= 2.5f * line(g.hard + 0.3f, 0.35f);
    // (sewn on round its edge)
    if (g.piece == 1) { const float th = line(g.hard + 1.7f, 0.28f) * dash(d.p.z * 100 + d.p.y * 60, 2.4f); l.h += 1.5f * th; l.c = mix(l.c, vec3(0.13f, 0.13f, 0.115f), th * 0.6f); }
  }
  // ---- what it has been through
  const float hollow = sat((0.62f - d.ao) * 1.5f);
  l.c = l.c * (1 - 0.45f * hollow); const float dust = sat(0.15f + 0.8f * big + 0.6f * mid) * 0.10f;
  l.c = mix(l.c, vec3(0.120f, 0.100f, 0.075f), dust);
  return l;
}

// ---------------------------------------------------------------- the forearm: how thick it is under everything, half of it the thin way and the wide (m)
static const Run THIN{{{0, 0.0192f}, {0.030f, 0.0196f}, {0.060f, 0.0206f}, {0.100f, 0.0262f}, {0.150f, 0.0340f}, {0.200f, 0.0395f}, {0.260f, 0.0420f}, {0.300f, 0.0415f}}};
static const Run WIDE{{{0, 0.0280f}, {0.030f, 0.0284f}, {0.060f, 0.0292f}, {0.100f, 0.0330f}, {0.150f, 0.0385f}, {0.200f, 0.0425f}, {0.260f, 0.0440f}, {0.300f, 0.0430f}}};
static vec3 middle(float y) { const float k = 1 - S01(0.02f, 0.12f, y); return {-0.0018f * k, y, 0.0010f * k}; }
static vec3 round_about(float y, float phi, float grow) {
  const float e = 2 / 2.25f, cs = std::cos(phi), sn = std::sin(phi);
  auto pw = [](float q, float k) { return (q < 0 ? -1.0f : 1.0f) * std::pow(std::fabs(q), k); };
  return middle(y) + vec3((THIN(y) + grow) * pw(cs, e), 0, (WIDE(y) + grow) * pw(sn, e));
}
static vec3 skinAt(float phi, float y) {
  vec3 p = round_about(y, phi, 0);
  const vec3 o = normalize(vec3(p.x - middle(y).x, 0, (p.z - middle(y).z) * 0.6f));
  // (the sinews on the inside, the end of the bone on the outside of the wrist)
  const float in = S01(0.55f, 0.95f, -std::cos(phi));
  p += o * (in * 0.0012f * (bump(p.z + 0.0035f, 0.0032f) + 0.8f * bump(p.z - 0.0040f, 0.0030f)) * (1 - S01(0.07f, 0.12f, y)));
  p += o * (0.0034f * bump(dist(p, {0.0120f, 0.0200f, 0.0235f}), 0.0135f));
  return p;
}
static Look skinLook(const Dot& d) {
  const vec3 p = d.p * 0.1f;
  const float phi = std::atan2(p.z - middle(p.y).z, p.x - middle(p.y).x), in = S01(0.1f, 0.8f, -std::cos(phi));
  const float big = fbm3(d.p * 2.6f, 421, 3), mid = fbm3(d.p * 11, 422, 4), small = fbm3(d.p * 60, 423, 3), pore = noise3(d.p * 210, 424);
  Look l;
  vec3 c = mix(vec3(0.395f, 0.212f, 0.135f), vec3(0.470f, 0.272f, 0.185f), in);
  c = c * (1 + 0.09f * big + 0.08f * mid + 0.05f * small); c.y *= 1 - 0.05f * mid; c.z *= 1 - 0.07f * big;
  l.h = 0.35f * pore + 0.35f * small;
  // (fine lines across it, where it folds)
  const float fold = std::fabs(noise3({d.p.x * 9, d.p.y * 46, d.p.z * 9}, 425)); l.h -= 0.9f * (1 - S01(0.0f, 0.10f, fold)) * (1 - S01(0.4f, 0.9f, d.p.y));
  // (veins: bluish, standing out a little)
  for (int k = 0; k < 4; k++) {
    const float z0 = (k == 0 ? -0.011f : k == 1 ? 0.0095f : k == 2 ? 0.0010f : -0.018f), w = z0 + 0.0045f * std::sin(p.y * (38 + 9 * k) + k * 2.1f) + 0.0018f * mid, e = (p.z - w) * 1000;
    const float on = (k < 3 ? in : 1 - in) * S01(0.006f, 0.02f, p.y), v = line(e, 1.35f) * on * 0.8f;
    c = mix(c, c * vec3(0.72f, 0.84f, 0.98f), v * 0.55f); l.h += 2.0f * line(e, 1.7f) * on;
  }
  // (hair, on the outside)
  const float hair = S01(0.60f, 0.74f, noise3({(d.p.z * 0.9f + d.p.y * 0.35f) * 95, (d.p.y - d.p.z * 0.35f) * 9, d.p.x * 30}, 426)) * (1 - in) * S01(0.25f, 0.5f, d.p.y);
  c = mix(c, vec3(0.075f, 0.044f, 0.028f), hair * 0.42f);
  c = c * (1 - 0.30f * sat((0.6f - d.ao) * 1.6f));
  l.c = c; l.rough = 0.50f + 0.06f * mid - 0.03f * small; l.metal = 0;
  return l;
}

// ---------------------------------------------------------------- the sleeve, pushed up a little: how it folds (m), phi round it, y up it
constexpr float CUFF = 0.0860f, ELBOW = FOREARM, TOP = 0.62f;
static const Run SLEEVE{{{CUFF, 0.0072f}, {0.100f, 0.0096f}, {0.120f, 0.0100f}, {0.180f, 0.0082f}, {0.240f, 0.0085f}, {0.300f, 0.0110f}, {0.360f, 0.0160f}, {TOP, 0.0200f}}};
static float folds(float phi, float y) {
  const vec3 o{std::cos(phi), std::sin(phi), 0};
  auto wob = [&](float k, float s, u32 seed) { return noise3({o.x * k, o.y * k, s}, seed); };
  auto soft = [](float x) { x = std::fabs(x); return x < 1 ? sq(1 - x * x) * (1 + 0.5f * x) : 0.0f; };
  float h = 0;
  // (rolled together behind the cuff)
  static const float AT[6] = {0.1010f, 0.1165f, 0.1330f, 0.1520f, 0.1730f, 0.1960f}, HIGH[6] = {5.4f, 5.8f, 4.8f, 4.0f, 3.2f, 2.6f}, WIDE_[6] = {7.0f, 7.6f, 8.6f, 9.8f, 11.0f, 12.5f};
  for (int k = 0; k < 6; k++) { const float c = AT[k] + 0.0060f * wob(1.3f, k * 3.7f, 431) + 0.0030f * wob(3.1f, k * 5.1f, 432), a = HIGH[k] * sat(0.55f + 1.15f * wob(1.1f, k * 2.3f + 9, 433)); h += a * soft((y - c) * 1000 / WIDE_[k]); }
  // (drawn aslant up the arm)
  for (int k = 0; k < 4; k++) { const float t = std::remainder(phi - (k * 1.67f + 0.4f) - (y - 0.20f) * (k & 1 ? 9.0f : -7.5f) - 0.5f * noise3({y * 22, (float)k, 0}, 434), TAU), on = S01(0.13f, 0.19f, y) * (1 - S01(0.27f, 0.33f, y)); h += on * 3.0f * soft(t / 0.34f) * sat(0.6f + wob(0.8f, y * 14 + k, 435)); }
  // (bunched at the elbow, on the inside of it)
  for (int k = 0; k < 4; k++) { const float c = ELBOW - 0.030f + 0.0185f * k + 0.006f * wob(1.4f, k * 4.0f, 436); h += 4.6f * soft((y - c) * 1000 / 9.5f) * sat(0.35f - 0.75f * std::cos(phi) + 0.4f * wob(1.2f, (float)k, 437)); }
  h += 2.2f * fbm3({o.x * 1.6f, o.y * 1.6f, y * 17}, 438, 3) + 0.9f * fbm3({o.x * 4.2f, o.y * 4.2f, y * 46}, 439, 2);
  // (none of it at the hem)
  return (h * S01(CUFF + 0.002f, CUFF + 0.014f, y) + 0.8f * wob(1.9f, 1, 440)) * 0.001f;
}
static vec3 sleeveAt(float phi, float y) { const float yy = std::min(y, 0.30f); vec3 p = round_about(yy, phi, SLEEVE(y) + folds(phi, y)); p.y = y; return p; }
static Look sleeveLook(const Dot& d) {
  const vec3 p = d.p * 0.1f;
  const vec3 m = middle(p.y);
  const float phi = std::atan2(p.z - m.z, p.x - m.x), y = p.y, turn = phi * 0.040f;             // (how far round it, m)
  const vec3 q{turn, y, 0};
  const float big = fbm3(d.p * 2.2f, 451, 3), mid = fbm3(d.p * 9, 452, 4), small = fbm3(d.p * 50, 453, 3);
  Look l;
  // ---- what it is printed with (everybody's uniform)
  auto blot = [&](float k, u32 s) { return fbm3(vec3{p.x * k, p.y * k * 0.62f, p.z * k} + vec3(0.35f * noise3(d.p * 7, s + 1)), s, 4); };
  const float a = blot(34, 454), b = blot(40, 455), c = blot(58, 456), e = fbm3({p.x * 150, p.y * 70, p.z * 150}, 457, 3);
  vec3 col(0.205f, 0.205f, 0.165f);
  auto over = [&](vec3 to, float k) { col = mix(col, to, S01(-0.012f, 0.012f, k)); };
  over({0.116f, 0.128f, 0.098f}, a - 0.03f + 0.10f * e); over({0.290f, 0.265f, 0.205f}, b - 0.16f + 0.10f * e); over({0.052f, 0.056f, 0.045f}, c - 0.235f + 0.08f * e); over({0.145f, 0.110f, 0.074f}, 0.5f * a + 0.6f * e - 0.235f);
  // ---- woven: a fine twill, a stronger thread every seven millimetres
  const float tw = std::sin((turn + y) * 1000 / 1.05f * TAU), rs = std::max(line(std::remainder(turn * 1000, 7.0f), 0.33f), line(std::remainder(y * 1000, 7.0f), 0.33f));
  l.h = 0.55f * tw + 0.9f * rs + 1.0f * small + 1.5f * mid;
  col = col * (1 + 0.08f * tw + 0.05f * small + 0.08f * mid + 0.06f * rs);
  // ---- small creases, sharper than the folds
  const float cr = 1 - std::fabs(fbm3({d.p.x * 6.5f, d.p.y * 10.5f, d.p.z * 6.5f}, 458, 3)) * 2.4f, sharp = S01(0.78f, 1.0f, cr);
  l.h += 2.4f * sharp; col = col * (1 + 0.09f * sharp);
  // ---- its seams: round the cuff twice, and all the way up
  auto sewn = [&](float off, float along, float per) { const float f = std::fabs(std::fmod(along / per + 1000, 1.0f) - 0.5f) * 2, dash = 1 - S01(0.60f, 0.80f, f), t = line(off, 0.32f); l.h += 1.4f * t * dash - 2.2f * line(off, 0.7f); col = mix(col, vec3(0.115f, 0.115f, 0.090f), t * dash * 0.8f); col = col * (1 - 0.22f * line(off, 0.9f) * (1 - dash)); };
  const float hem = (y - CUFF) * 1000;
  sewn(hem - 3.0f, turn * 1000, 2.4f); sewn(hem - 16.0f - 0.5f * mid, turn * 1000, 2.4f);
  { const float s = std::remainder(phi - 2.15f, TAU) * 40; l.h -= 4.5f * line(s, 0.5f); col = col * (1 - 0.35f * line(s, 0.6f)); sewn(s - 2.4f, y * 1000, 2.6f); sewn(s - 7.5f, y * 1000, 2.6f); l.h += 2.5f * S01(-0.2f, 0.4f, s) * (1 - S01(8.6f, 9.4f, s)); }
  // ---- worn: paler on the folds, darker in them
  col = col * (0.84f + 0.30f * sat(d.ao)) * (1 - 0.35f * sat((0.60f - d.ao) * 1.7f));
  const float dirt = sat(0.25f + 0.9f * big + 0.5f * mid) * 0.22f; col = mix(col, vec3(0.105f, 0.085f, 0.060f), dirt);
  l.c = col; l.rough = 0.92f; l.metal = 0;
  return l;
}

// ---------------------------------------------------------------- put together
// which bones somewhere up the arm goes with (y in m)
static void boneAt(float y, std::array<u8, 4>& j, std::array<u8, 4>& w) {
  static const std::pair<float, int> AT[] = {{-0.012f, AB_HAND}, {0.018f, AB_WRIST}, {0.072f, AB_WRIST}, {0.165f, AB_MID}, {0.258f, AB_ELBOW}, {0.270f, AB_ELBOW}, {0.334f, AB_UPPER}};
  constexpr int N = 7;
  j = {0, 0, 0, 0}; w = {255, 0, 0, 0};
  if (y <= AT[0].first) { j[0] = (u8)AT[0].second; return; }
  if (y >= AT[N - 1].first) { j[0] = (u8)AT[N - 1].second; return; }
  int k = 0;
  while (k < N - 2 && y > AT[k + 1].first) k++;
  const float t = S01(AT[k].first, AT[k + 1].first, y);
  const u8 b = (u8)std::lround(t * 255);
  j = {(u8)AT[k].second, (u8)AT[k + 1].second, 0, 0}; w = {(u8)(255 - b), b, 0, 0};
}
static void onBones(Make& k, int from) { for (int q = from; q < k.mark(); q++) { Part& p = k.parts[q]; p.joint.resize(p.v.size()); p.weight.resize(p.v.size()); for (size_t i = 0; i < p.v.size(); i++) boneAt(p.v[i].p.y * 0.1f, p.joint[i], p.weight[i]); } }

static void makeHand(Make& k) {
  Net m = finer(finer(welded()));
  std::vector<vec3> n = normalsOf(m);
  // (its skin drawn in a little by being smoothed: given back)
  for (size_t i = 0; i < m.p.size(); i++) m.p[i] += n[i] * 0.0004f;
  std::vector<vec3> q(m.p.size());
  jobs().each((int)m.p.size(), [&](int i) { q[i] = m.p[i] + n[i] * reliefOf(m.p[i], n[i]); });
  m.p = q;
  n = normalsOf(m);
  // ---- its two halves, as they lie on the sheet
  std::vector<int> of(m.t.size(), -1);
  std::map<std::array<int, 3>, std::vector<int>> at;
  auto key = [&](int t, int e) { return std::array<int, 3>{m.t[t][e], (int)std::lround(m.uv[t][e].x * 1e5f), (int)std::lround(m.uv[t][e].y * 1e5f)}; };
  for (int t = 0; t < (int)m.t.size(); t++) for (int e = 0; e < 3; e++) at[key(t, e)].push_back(t);
  int many = 0;
  for (int t = 0; t < (int)m.t.size(); t++) if (of[t] < 0) {
    std::vector<int> st{t};
    of[t] = many;
    while (!st.empty()) { const int c = st.back(); st.pop_back(); for (int e = 0; e < 3; e++) for (int o : at[key(c, e)]) if (of[o] < 0) of[o] = many, st.push_back(o); }
    many++;
  }
  const float SIZE = 3.39f;
  for (int h = 0; h < many; h++) {
    vec2 lo(1e9f), hi(-1e9f);
    for (size_t t = 0; t < m.t.size(); t++) if (of[t] == h) for (auto& u : m.uv[t]) lo = {std::min(lo.x, u.x), std::min(lo.y, u.y)}, hi = {std::max(hi.x, u.x), std::max(hi.y, u.y)};
    Part& p = k.part((hi.x - lo.x) * SIZE, (hi.y - lo.y) * SIZE, gloveLook, 1.0f);
    p.stuff = 1;
    std::map<std::array<int, 3>, u32> id;
    for (size_t t = 0; t < m.t.size(); t++) if (of[t] == h) {
      u32 c[3];
      for (int e = 0; e < 3; e++) {
        auto [it, now] = id.try_emplace(key((int)t, e), (u32)p.v.size());
        c[e] = it->second;
        if (!now) continue;
        const int v = m.t[t][e];
        p.v.push_back({m.p[v] * 10.0f, n[v], (m.uv[t][e] - lo) * SIZE, 0});
        // (the four it goes with most; near the wrist the forearm has a say)
        std::array<float, AB_COUNT> w{};
        const float y = S01(-0.012f, 0.018f, m.p[v].y);
        for (int b = 0; b < 25; b++) w[b] = m.w[v][b] * (1 - y);
        w[AB_WRIST] = y;
        std::array<u8, 4> j{}, g{};
        float sum = 0, most[4];
        for (int b = 0; b < 4; b++) { int best = 0; for (int x = 1; x < AB_COUNT; x++) if (w[x] > w[best]) best = x; j[b] = (u8)best; most[b] = w[best]; sum += w[best]; w[best] = 0; }
        int left = 255;
        for (int b = 3; b > 0; b--) g[b] = (u8)std::lround(most[b] / sum * 255), left -= g[b];
        g[0] = (u8)left;
        p.joint.push_back(j); p.weight.push_back(g);
      }
      Make::tri(p, c[0], c[1], c[2]);
    }
  }
  // ---- where it ends: its edge turned in
  {
    std::map<std::pair<int, int>, int> edge;
    for (auto& t : m.t) for (int e = 0; e < 3; e++) edge[{std::min(t[e], t[(e + 1) % 3]), std::max(t[e], t[(e + 1) % 3])}]++;
    std::map<int, std::vector<int>> next;
    for (auto& [e, c] : edge) if (c == 1) next[e.first].push_back(e.second), next[e.second].push_back(e.first);
    if (next.empty()) return;
    std::vector<int> ring{next.begin()->first};
    for (int was = -1;;) { const int c = ring.back(); int to = -1; for (int o : next[c]) if (o != was) { to = o; break; } if (to < 0 || to == ring[0]) break; was = c; ring.push_back(to); }
    const int a = k.mark(), N = (int)ring.size();
    float round_ = 0; std::vector<float> run{0};
    for (int i = 0; i < N; i++) round_ += dist(m.p[ring[i]], m.p[ring[(i + 1) % N]]) * 10, run.push_back(round_);
    Part& p = k.part(round_, 0.17f, [](const Dot& d) { Look l; const float rib = std::sin(std::atan2(d.p.z, d.p.x + 0.02f) * 46); l.c = vec3(0.020f) * (1 + 0.3f * rib) * (0.4f + 0.6f * d.ao); l.rough = 0.94f; l.h = rib; return l; }, 0.6f);
    p.stuff = 1;
    static const float IN[4] = {0, 0.0009f, 0.0026f, 0.0034f}, BACK[4] = {0, -0.0012f, -0.0004f, 0.0120f}, AT[4] = {0, 0.015f, 0.035f, 0.165f};
    for (int i = 0; i <= N; i++) for (int s = 0; s < 4; s++) { const int v = ring[i % N]; vec3 o = n[v]; o.y = 0; o = normalize(o); const vec3 c = m.p[v] - o * IN[s] - vec3(0, BACK[s], 0); p.v.push_back({c * 10.0f, normalize(s == 0 ? o + vec3(0, 0.6f, 0) : s == 1 ? o * 0.5f + vec3(0, 1, 0) : s == 2 ? vec3(0, 1, 0) - o * 0.6f : -o), {run[i], AT[s]}, 0}); }
    for (int i = 0; i < N; i++) for (int s = 0; s < 3; s++) { const u32 c = (u32)(i * 4 + s); Make::quad(p, c, c + 1, c + 5, c + 4); }
    onBones(k, a);
  }
}

static void makeForearm(Make& k) {
  const int a = k.mark();
  auto at = [](vec3 p) { return p * 10.0f; };
  k.skin(40, 22, [&](float u, float v) { return at(skinAt(u * TAU, mixf(0.004f, 0.118f, v))); }, skinLook, 1.15f, -1);
  k.parts.back().stuff = 2;
  const int b = k.mark();
  k.skin(60, 92, [&](float u, float v) { return at(sleeveAt(u * TAU, CUFF + 0.250f * std::pow(v, 1.25f))); }, sleeveLook, 0.92f, -1);
  k.skin(30, 16, [&](float u, float v) { return at(sleeveAt(u * TAU, mixf(CUFF + 0.250f, TOP, v))); }, sleeveLook, 0.35f, -1);
  // (the hem, turned in)
  static const float IN[6] = {0, 0.0007f, 0.0018f, 0.0029f, 0.0034f, 0.0040f}, BACK[6] = {0, -0.0011f, -0.0015f, -0.0010f, 0.003f, 0.020f};
  k.skin(60, 5, [&](float u, float v) { const float s = v * 5; const int i = std::min(4, (int)s); const float t = s - i, in = mixf(IN[i], IN[i + 1], t), up = mixf(BACK[i], BACK[i + 1], t), phi = u * TAU; vec3 p = sleeveAt(phi, CUFF); const vec3 m = middle(CUFF); vec3 o = p - m; o.y = 0; o = normalize(o); p -= o * in; p.y = CUFF + up; return at(p); }, sleeveLook, 0.6f, 1);
  for (int q = b; q < k.mark(); q++) k.parts[q].stuff = 1;
  onBones(k, a);
}

// ---------------------------------------------------------------- the watch. In a space of its own: x to three, y to twelve, z to whoever looks at it; mm
static void makeWatch(Make& k, ArmPlaces& place, bool inside) {
  const mat4 was = k.at;
  const float Y = 0.0475f, side = inside ? -1.0f : 1.0f;
  const vec3 mid = middle(Y), out(side, 0, 0);
  // (made for a left arm, which is this in a mirror: what is right there is wrong here)
  const vec3 three = inside ? vec3(0, 0, 1) : vec3(0, 0, -1), twelve{0, -1, 0};
  const vec3 foot = mid + out * (THIN(Y) + 0.0022f);
  mat4 m;
  auto set = [&](int c, vec3 v, float w) { m.m[c * 4] = v.x; m.m[c * 4 + 1] = v.y; m.m[c * 4 + 2] = v.z; m.m[c * 4 + 3] = w; };
  set(0, three * 0.01f, 0); set(1, twelve * 0.01f, 0); set(2, out * 0.01f, 0); set(3, foot * 10.0f, 1);
  k.at = was * m; k.unit = 0.01f;
  const float tight = k.tight; k.tight = 3;
  k.bone = AB_WRIST;
  k.group = 5;                             // (light and shade by itself: the right arm, which has none, is painted with the same sheet)
  const mat4 back = inverse(k.at);
  place.dial = foot; place.out = out; place.twelve = twelve;
  Finish steel = bareSteelOf(301, {0.235f, 0.238f, 0.245f}); steel.rough = 0.36f; steel.skin = 0; steel.worn = 0.8f; steel.under = {0.50f, 0.50f, 0.50f};
  Finish dark = anodised(302, {0.013f, 0.0135f, 0.0145f}); dark.rough = 0.40f; dark.worn = 0.7f;
  const Paint st = finish(steel), bk = finish(dark);
  auto flat = [back](const Dot& d) { return point(back, d.p); };
  // ---- its case, the crown, what the strap is held by (that goes from nine to three: twelve is where the fingers are, so that it is upright for whoever holds a rifle)
  k.lathe({0, 0, 0}, {0, 0, 1}, {{0, 0}, {0, 16.5f}, {0.7f, 17.9f}, {2.2f, 19.4f}, {6.6f, 20.0f}, {7.4f, 19.6f}, {7.6f, 18.6f}}, 44, st, 0.9f);
  for (float sx : {-1.0f, 1.0f}) for (float sy : {-1.0f, 1.0f}) {
    const int a = k.mark();
    k.solid({{9.6f, 14.5f, 1.2f}, {9.6f, 14.5f, 6.4f}, {9.6f, 20.6f, 5.0f}, {9.6f, 24.4f, 1.6f}, {9.6f, 24.0f, -0.6f}, {9.6f, 21.4f, -0.4f}, {14.2f, 11.5f, 1.2f}, {14.2f, 11.5f, 6.4f}, {13.6f, 20.2f, 5.0f}, {13.0f, 24.0f, 1.6f}, {13.0f, 23.6f, -0.6f}, {13.4f, 21.0f, -0.4f}},
            {{0, 1, 2, 3, 4, 5}, {6, 7, 8, 9, 10, 11}, {0, 1, 7, 6}, {1, 2, 8, 7}, {2, 3, 9, 8}, {3, 4, 10, 9}, {4, 5, 11, 10}, {5, 0, 6, 11}}, 0.5f, st, 0.8f, 0.3f, false);
    mat4 over; over.m[0] = 0; over.m[1] = sx; over.m[4] = sy; over.m[5] = 0;        // (x and y changed about, and to its own corner)
    const mat4 f = k.at * over * inverse(k.at);
    for (int q = a; q < k.mark(); q++) { Part& p = k.parts[q]; for (auto& v : p.v) v.p = point(f, v.p), v.n = normalize(dirOf(f, v.n)); if (sx * sy > 0) for (size_t t = 0; t + 2 < p.i.size(); t += 3) std::swap(p.i[t + 1], p.i[t + 2]); }
  }
  for (float s : {-1.0f, 1.0f}) k.rod({s * 22.2f, -10.2f, 1.1f}, {s * 22.2f, 10.2f, 1.1f}, 0.8f, 8, st, 0.5f);
  k.lathe({0, -19.4f, 3.9f}, {0, -1, 0}, {{0, 2.2f}, {1.0f, 2.2f}, {1.1f, 3.2f}, {4.2f, 3.2f}, {4.7f, 2.6f}, {4.7f, 0}}, 20, [=](const Dot& d) { Look l = st(d); const vec3 q = flat(d); const float a = std::atan2(q.x, q.z - 3.9f) / TAU * 22; if (q.y < -20.6f && q.y > -23.7f) { const float g = std::fabs(std::fmod(a + 40, 1.0f) - 0.5f) * 2; l.h -= 4 * S01(0.5f, 0.9f, g); l.c = l.c * (1 - 0.6f * S01(0.5f, 0.9f, g)); } return l; }, 1.1f);
  for (float s : {-1.0f, 1.0f}) k.solid({{s * 3.9f, -18.6f, 1.8f}, {s * 3.9f, -18.6f, 6.0f}, {s * 4.3f, -21.6f, 5.4f}, {s * 4.3f, -21.6f, 2.4f}, {s * 8.4f, -17.6f, 1.8f}, {s * 8.4f, -17.6f, 6.0f}}, {{0, 1, 2, 3}, {1, 5, 2}, {0, 4, 3}, {2, 5, 4, 3}, {0, 1, 5, 4}}, 0.35f, st, 0.8f, 0.25f, false);
  // ---- the ring that turns: sixty teeth, its scale
  k.lathe({0, 0, 7.5f}, {0, 0, 1}, {{0, 18.8f}, {0.2f, 20.3f}, {0.8f, 20.9f}, {2.2f, 20.9f}, {2.9f, 20.2f}, {3.1f, 19.3f}}, 60, [=](const Dot& d) { Look l = st(d); const vec3 q = flat(d); const float a = std::atan2(q.y, q.x) / TAU * 60, g = std::fabs(std::fmod(a + 120, 1.0f) - 0.5f) * 2; if (std::hypot(q.x, q.y) > 20.0f) { l.h -= 5 * S01(0.45f, 0.85f, g); l.c = l.c * (1 - 0.55f * S01(0.45f, 0.85f, g)); } return l; }, 1.0f);
  k.lathe({0, 0, 7.5f}, {0, 0, 1}, {{3.1f, 19.3f}, {3.0f, 19.2f}, {3.9f, 15.4f}, {3.3f, 15.2f}}, 48, [=](const Dot& d) {
    Look l = bk(d); const vec3 q = flat(d); const Print& p = prints["bezel"]; const vec4 c = printAt(p, q.x + p.w / 2, p.h / 2 - q.y, d.fine * 100); l.rough = 0.24f; l.c = vec3(0.010f, 0.0105f, 0.0115f); l.coat = 0;
    if (c.w > 0) { l.c = mix(l.c, c.xyz(), c.w); l.rough = mixf(l.rough, 0.5f, c.w); l.h += 0.4f * c.w; } return l; }, 2.4f);
  // ---- its face
  k.lathe({0, 0, 7.5f}, {0, 0, 1}, {{3.3f, 15.2f}, {1.2f, 14.6f}}, 40, [=](const Dot& d) { Look l = bk(d); const vec3 q = flat(d); const float a = std::atan2(q.y, q.x) / TAU * 60, g = std::fabs(std::fmod(a + 120.5f, 1.0f) - 0.5f) * 2; l.c = mix(vec3(0.012f), vec3(0.5f), (1 - S01(0.06f, 0.14f, g)) * (q.z < 9.9f)); l.rough = 0.45f; return l; }, 1.6f);
  k.lathe({0, 0, 8.7f}, {0, 0, 1}, {{0, 14.7f}, {0, 0}}, 40, [=](const Dot& d) { Look l; const vec3 q = flat(d); const Print& p = prints["dial"]; const vec4 c = printAt(p, q.x + p.w / 2, p.h / 2 - q.y, d.fine * 100); l.c = vec3(0.0105f, 0.0110f, 0.0120f) * (1 + 0.15f * noise3(d.p * 300, 310)); l.rough = 0.62f; l.metal = 0; if (c.w > 0) { l.c = mix(l.c, c.xyz(), c.w); l.h = 0.8f * c.w; } return l; }, 3.0f);
  // ---- its hands
  const vec3 lume(0.66f, 0.78f, 0.56f);
  auto needle = [&](int bone, const std::vector<vec2>& o, const std::vector<vec2>& in, float z, vec3 edge, vec3 fill) {
    k.bone = bone;
    const Paint e = [=](const Dot&) { Look l; l.c = edge; l.rough = 0.32f; l.metal = edge.x < 0.5f ? 0.0f : 0.8f; return l; }, f = [=](const Dot&) { Look l; l.c = fill; l.rough = 0.55f; return l; };
    k.plate(o, z, z + 0.22f, 0, e, e, {}, 2.0f);
    if (!in.empty()) { k.plate(in, z + 0.221f, z + 0.25f, 0, f, {}, {}, 2.0f); }
    k.bone = AB_WRIST;
  };
  needle(AB_HOUR, {{-0.55f, -2.6f}, {0.55f, -2.6f}, {0.60f, 2.4f}, {1.45f, 3.6f}, {1.45f, 7.6f}, {0, 9.8f}, {-1.45f, 7.6f}, {-1.45f, 3.6f}, {-0.60f, 2.4f}}, {{-1.0f, 3.9f}, {1.0f, 3.9f}, {1.0f, 7.4f}, {0, 8.9f}, {-1.0f, 7.4f}}, 9.15f, vec3(0.62f), lume);
  needle(AB_MINUTE, {{-0.50f, -3.0f}, {0.50f, -3.0f}, {0.55f, 3.0f}, {1.05f, 4.2f}, {1.05f, 11.8f}, {0, 13.8f}, {-1.05f, 11.8f}, {-1.05f, 4.2f}, {-0.55f, 3.0f}}, {{-0.66f, 4.5f}, {0.66f, 4.5f}, {0.66f, 11.6f}, {0, 12.9f}, {-0.66f, 11.6f}}, 9.55f, vec3(0.62f), lume);
  needle(AB_SECOND, {{-0.62f, -4.6f}, {0.62f, -4.6f}, {0.26f, -1.0f}, {0.16f, 13.6f}, {-0.16f, 13.6f}, {-0.26f, -1.0f}}, {}, 9.95f, vec3(0.72f, 0.105f, 0.020f), lume);
  k.lathe({0, 0, 9.1f}, {0, 0, 1}, {{0, 0.95f}, {1.25f, 0.95f}, {1.35f, 0.7f}, {1.35f, 0}}, 14, st, 1.2f);
  // ---- the glass over it
  k.kind = PK_GLASS;
  k.lathe({0, 0, 11.35f}, {0, 0, 1}, {{0, 15.5f}, {0.25f, 14.5f}, {0.50f, 10.0f}, {0.62f, 5.0f}, {0.66f, 0}}, 32, {}, 1);
  k.kind = PK_SOLID;
  k.at = was; k.unit = 1; k.tight = tight;
  // ---- the strap: nylon, under the case and round the wrist
  {
    const float half = 0.0100f, thick = 0.0013f;
    auto ring = [&](float phi) { vec3 p = round_about(Y, phi, 0.0006f); const float f = S01(0.55f, 0.90f, side * std::cos(phi)); p.x = mixf(p.x, mid.x + side * (THIN(Y) + 0.0006f), f * 0.8f); return p; };
    auto fn = [&](float u, float v) {
      const float phi = u * TAU;
      const vec3 p = ring(phi); vec3 o = p - mid; o.y = 0; o.z *= 0.55f; o = normalize(o);
      // (round its own edge: out over it, back under it)
      const float s = v * (4 * half + 2 * thick), a = 2 * half, b = a + thick, c = b + a;
      float y, h;
      if (s <= a) y = -half + s, h = thick; else if (s <= b) y = half, h = thick - (s - a); else if (s <= c) y = half - (s - b), h = 0; else y = -half, h = s - c;
      const float r = 0.0005f; if (h > thick - 1e-6f) h -= r * sq(sq(y / half));
      return (p + o * h + vec3(0, y, 0)) * 10.0f;
    };
    const float a = 2 * half / (4 * half + 2 * thick), b = (2 * half + thick) / (4 * half + 2 * thick), c = (4 * half + thick) / (4 * half + 2 * thick);
    std::vector<float> us, vs{0, a * 0.04f, a * 0.5f, a * 0.96f, a, b, (b + c) / 2, c, 1};
    for (int i = 0; i <= 64; i++) us.push_back(i / 64.0f);
    k.net(us, vs, {}, {}, fn, {}, [=](const Dot& d) {
      const vec3 p = d.p * 0.1f; const float phi = std::atan2(p.z - mid.z, p.x - mid.x), t = phi * 25, y = (p.y - Y) * 1000, big = fbm3(d.p * 3, 320, 3), mid_ = fbm3(d.p * 14, 321, 3);
      const float rib = std::sin(t / 1.15f * TAU), cross_ = std::sin(y / 0.9f * TAU + (std::fmod(std::floor(t / 1.15f * 2) + 1000, 2.0f)) * PI);
      Look l; l.c = vec3(0.052f, 0.056f, 0.043f) * (1 + 0.22f * rib + 0.12f * cross_ + 0.15f * big + 0.15f * mid_); l.h = 1.6f * rib + 0.8f * cross_; l.rough = 0.88f;
      const float e = 10 - std::fabs(y); l.c = l.c * (0.75f + 0.25f * S01(0.2f, 1.0f, e)); l.h += 1.5f * line(e - 0.9f, 0.5f);
      // (the holes, on its far side)
      if (side * std::cos(phi) < 0) { const float u = std::remainder(t - 2, 7.0f); const float q = std::hypot(u / 1.3f, y / 0.9f); if (std::fabs(std::remainder(phi - (side > 0 ? PI : 0.0f) - 0.55f, TAU)) < 0.55f) { l.c = mix(l.c, vec3(0.006f), 1 - S01(0.75f, 1.0f, q)); l.h += 2 * line(q - 1.35f, 0.25f); } }
      return l; }, 1.0f, 1);
    k.parts.back().stuff = 1;
    for (auto& v : k.parts.back().v) { const vec3 o = v.p * 0.1f - mid; vec3 r{o.x, 0, o.z * 0.55f}; if (std::fabs(v.n.y) < 0.7f && dot(v.n, normalize(r)) < 0 && length(r) > 0 && v.at.y < 2 * half * 10) v.n = -v.n; }
    // (a buckle across from the watch, two loops for the end of the strap)
    auto across = [&](float phi, float wide, float high, float off, bool tongue) {
      const vec3 p = ring(phi), q = ring(phi + 0.02f); const vec3 t = normalize(q - p); vec3 o = normalize(cross(t, vec3(0, 1, 0))); if (dot(o, p - mid) < 0) o = -o;
      const vec3 c = (p + o * (thick + off)) * 10.0f;
      const float hy = (half + 0.0011f) * 10, w = wide * 5;
      const Paint s = finish(steel);
      for (float e : {-1.0f, 1.0f}) { k.rod(c + t * (w * e) - vec3(0, hy, 0), c + t * (w * e) + vec3(0, hy, 0), high * 5, 8, s, 0.8f); k.rod(c - t * w + vec3(0, hy * e, 0), c + t * w + vec3(0, hy * e, 0), high * 5, 8, s, 0.8f); }
      if (tongue) k.rod(c - t * w + o * 0.004f, c + t * (w * 1.15f) + o * 0.006f, high * 4, 6, s, 0.8f);
    };
    const float far_ = side > 0 ? PI : 0.0f;
    across(far_ - 0.25f, 0.0115f, 0.0018f, 0.0006f, true); across(far_ + 0.62f, 0.0042f, 0.0015f, 0.0005f, false); across(far_ - 0.95f, 0.0042f, 0.0015f, 0.0005f, false);
  }
  k.bone = 0; k.group = 0;
}

void makeArm(Make& k, ArmPlaces& at, int& watch, const HandModel& h, bool inside) {
  H = h;
  makeHand(k);
  makeForearm(k);
  watch = k.mark();
  makeWatch(k, at, inside);
}

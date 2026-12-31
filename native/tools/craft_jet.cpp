// A fighter: a long nose, one pilot under a high canopy, an intake like a box at either side, broad wings, two engines, two tails; tanks, rockets and missiles under it.
#include "craftkit.h"

// a wing, a fin: from one section to another. Its foremost point there, how long it is there, half as thick as it is at the first; up: which way its upper side looks
static void wing(Make& k, vec3 a, float ca, vec3 b, float cb, float ta, vec3 up, const Paint& p, float f = 1, bool ends = true) {
  const float tb = ta * cb / ca;          // (as thick for its length all along: so its sides are flat)
  std::vector<vec3> v;
  for (int s = 0; s < 2; s++) {
    const vec3 o = s ? b : a;
    const float c = s ? cb : ca, t = s ? tb : ta;
    for (vec2 q : {vec2(0, 0), vec2(0.10f, 0.62f), vec2(0.38f, 1.0f), vec2(0.72f, 0.62f), vec2(1, 0.04f), vec2(1, -0.04f), vec2(0.72f, -0.62f), vec2(0.38f, -1.0f), vec2(0.10f, -0.62f)}) v.push_back(o + vec3(0, 0, q.x * c) + up * (q.y * t));
  }
  std::vector<std::vector<int>> l;
  for (int i = 0; i < 9; i++) { const int j = (i + 1) % 9; l.push_back({i, j, 9 + j, 9 + i}); }
  l.push_back({0, 1, 2, 3, 4, 5, 6, 7, 8}); l.push_back({9, 10, 11, 12, 13, 14, 15, 16, 17});
  if (!ends) k.hidden = {9};
  k.solid(v, l, 0.003f, p, f, 0.010f, false);
}
// something that flies by itself: a tube with a point and two crosses of fins
static void missile(Make& k, vec3 at, float l, float r, const Paint& body, const Paint& tip, const Paint& fins) {
  k.lathe(at, {0, 0, 1}, {{0, 0}, {r * 0.4f, r * 0.42f}, {r * 1.4f, r * 0.80f}, {r * 2.6f, r}}, 12, tip); k.lathe(at, {0, 0, 1}, {{r * 2.6f, r}, {l - 0.02f, r}, {l, r * 0.9f}, {l, r * 0.6f}, {l - 0.05f, 0}}, 12, body);
  for (int i = 0; i < 4; i++) {
    const quat q = axisAngle({0, 0, 1}, PI / 4 + i * PI / 2);
    for (auto [z, s, c] : {std::tuple{l * 0.26f, r * 2.4f, l * 0.05f}, {l * 0.90f, r * 3.0f, l * 0.09f}}) { const mat4 was = k.at; k.at = was * trs(at + vec3(0, 0, z), q); k.solid({{r * 0.9f, 0.004f, -c}, {r * 0.9f, 0.004f, c}, {s, 0.003f, c}, {s, 0.003f, -c * 0.1f}, {r * 0.9f, -0.004f, -c}, {r * 0.9f, -0.004f, c}, {s, -0.003f, c}, {s, -0.003f, -c * 0.1f}}, {{0, 1, 2, 3}, {4, 5, 6, 7}, {0, 1, 5, 4}, {1, 2, 6, 5}, {2, 3, 7, 6}, {3, 0, 4, 7}}, 0, fins, 0.8f, 0, false); k.at = was; }
  }
}

void makeJet(Make& k) {
  const CraftDef& D = CRAFTS[CK_JET];
  const Paint skin = coat({.seed = 401, .worn = 0.45f, .dirt = 0.75f, .dust = 0.25f, .mud = 0, .rough = 0.52f, .dark = true}), part = coat({.seed = 402, .worn = 0.75f, .dirt = 0.8f, .dust = 0.3f, .mud = 0, .rough = 0.55f, .dark = true}), radome = plain({0.062f, 0.066f, 0.070f}, 0.48f, 403, 0.4f, 0.7f);
  const Paint inside = plain({0.055f, 0.060f, 0.062f}, 0.8f, 404, 0.8f, 0.7f, true), gun = gunSteel(405), steel = bareSteel(406, {0.42f, 0.42f, 0.41f}), dark = black(), seat = cloth({0.050f, 0.055f, 0.042f}, 407, 0.6f), white = plain({0.52f, 0.52f, 0.50f}, 0.5f, 408, 0.6f, 0.9f), strip = plain({0.46f, 0.50f, 0.26f}, 0.45f, 409, 0.3f, 0.6f);
  // (bare metal that has been hot again and again: straw, brown, blue)
  const Paint burnt = [](const Dot& d) { Look l = bareSteel(410, {0.23f, 0.21f, 0.19f}, 0.42f)(d); const float t = std::fmod(d.at.x / 0.158f + 40, 1.0f), z = d.p.z; const vec3 c = mix(vec3(0.75f, 0.68f, 0.62f), vec3(0.55f, 0.60f, 0.80f), smooth(5.45f, 5.85f, z)); l.c = l.c * c * 1.3f; if (t < 0.05f || t > 0.95f) l.h = -2.0f, l.c = l.c * 0.3f; return l; };
  k.bone = CB_HULL;
  // ---------------------------------------------------------------- the nose and the pilot's place
  Shell s;
  s.f.w = {{{-6.90f, 0.012f}, {-6.84f, 0.060f}, {-6.60f, 0.150f}, {-6.10f, 0.280f}, {-5.50f, 0.390f}, {-4.80f, 0.470f}, {-4.20f, 0.505f}, {-3.00f, 0.525f}, {-2.00f, 0.525f}, {-0.90f, 0.500f}}};
  s.f.top = {{{-6.90f, 1.346f}, {-6.84f, 1.400f}, {-6.60f, 1.490f}, {-6.10f, 1.605f}, {-5.50f, 1.705f}, {-4.80f, 1.790f}, {-4.40f, 1.838f}, {-3.40f, 1.890f}, {-2.30f, 1.930f}, {-1.70f, 2.060f}, {-0.90f, 2.070f}}};
  s.f.bot = {{{-6.90f, 1.334f}, {-6.84f, 1.285f}, {-6.60f, 1.200f}, {-6.10f, 1.092f}, {-5.50f, 1.000f}, {-4.80f, 0.935f}, {-4.20f, 0.905f}, {-3.00f, 0.890f}, {-0.90f, 0.890f}}};
  s.f.mid = {{{-6.90f, 1.340f}, {-4.80f, 1.360f}, {-0.90f, 1.420f}}};
  s.f.nt = {{{-6.90f, 2.0f}, {-5.0f, 2.1f}, {-3.5f, 2.5f}, {-0.9f, 2.5f}}};
  s.f.nb = {{{-6.90f, 2.0f}, {-5.0f, 2.2f}, {-3.5f, 2.8f}, {-0.9f, 3.0f}}};
  s.z0 = -6.90f; s.z1 = -0.90f;
  const Run sill{{{-4.46f, 1.822f}, {-4.20f, 1.770f}, {-3.30f, 1.745f}, {-2.30f, 1.800f}, {-1.90f, 1.930f}, {-1.70f, 2.040f}}};
  s.line = {{{{-6.90f, 1.343f}, {-4.80f, 1.700f}, {-4.46f, 1.822f}, {-4.20f, 1.770f}, {-3.30f, 1.745f}, {-2.30f, 1.800f}, {-1.90f, 1.930f}, {-1.70f, 2.040f}, {-0.90f, 2.040f}}}, {{{-6.90f, 1.340f}, {-4.80f, 1.360f}, {-0.90f, 1.420f}}}};
  const std::vector<float> Z = {-6.90f, -6.87f, -6.84f, -6.74f, -6.60f, -6.36f, -6.10f, -5.80f, -5.50f, -5.42f, -5.10f, -4.80f, -4.62f, -4.46f, -4.32f, -4.16f, -3.90f, -3.60f, -3.30f, -2.95f, -2.60f, -2.30f, -2.08f, -1.90f, -1.78f, -1.70f, -1.40f, -0.90f}, must = {-5.42f, -4.46f, -4.16f, -2.30f, -1.70f}, U = s.us({6, 6, 8});
  auto fn = [&](float u, float z) { return s.on(u, z); };
  auto open = [](float u, float z) { return u < 1 && z > -4.46f && z < -1.70f; };
  const int a0 = k.mark();
  k.net(U, Z, {1, 2}, must, fn, [&](float, float z) { return z < -5.42f; }, radome, 1.0f, -1); k.net(U, Z, {1, 2}, must, fn, [&](float u, float z) { return z > -5.42f && !open(u, z); }, skin, 1.0f, -1);
  // ---- the canopy: it stands on that rim
  const Run high{{{-4.46f, 1.824f}, {-4.16f, 2.020f}, {-3.75f, 2.215f}, {-3.30f, 2.330f}, {-2.80f, 2.330f}, {-2.30f, 2.230f}, {-1.95f, 2.120f}, {-1.70f, 2.045f}}};
  auto dome = [&](float a, float z) { const float t = PI / 2 * (1 - a), w = s.f.wideAt(z, sill(z)), e = 2 / 2.25f; return vec3(w * std::pow(std::max(0.0f, std::cos(t)), e), sill(z) + (high(z) - sill(z)) * std::pow(std::max(0.0f, std::sin(t)), e), z); };
  std::vector<float> A; for (int i = 0; i <= 9; i++) A.push_back(i / 9.0f);
  std::vector<float> Zc; for (float z : Z) if (z >= -4.461f && z <= -1.699f) Zc.push_back(z);
  k.kind = PK_GLASS; k.net(A, Zc, {}, must, dome, {}, {}, 1, -1); k.kind = PK_SOLID;
  auto bow = [&](float z, float r) { std::vector<vec3> l; for (int i = 0; i <= 12; i++) l.push_back(dome(i / 12.0f, z)); k.tube(l, r, 7, part); };
  bow(-4.10f, 0.024f); bow(-2.26f, 0.026f);
  { std::vector<vec3> l; for (int i = 0; i <= 26; i++) { const float z = mixf(-4.45f, -1.71f, i / 26.0f); l.push_back(dome(1, z) + vec3(0.004f, 0, 0)); } k.tube(l, 0.021f, 7, part); }
  // ---- lines between its plates, rivets along them
  auto drawnOn = [&](const std::vector<vec3>& l, int kind) { for (size_t i = 0; i + 1 < l.size(); i++) drawn.line(l[i], l[i + 1], kind == S_RIVETS ? 0.0038f : 0.0040f, (u8)kind, true); };
  auto along = [&](float u, float z0, float z1, int n) { std::vector<vec3> l; for (int i = 0; i <= n; i++) l.push_back(s.on(u, mixf(z0, z1, (float)i / n))); return l; };
  auto across = [&](float z, float u0, float u1, int n) { std::vector<vec3> l; for (int i = 0; i <= n; i++) l.push_back(s.on(mixf(u0, u1, (float)i / n), z)); return l; };
  for (float z : {-5.40f, -4.86f, -2.64f, -1.60f}) { drawnOn(across(z, 1, 3, 16), S_GAP); drawnOn(across(z + 0.028f, 1, 3, 16), S_RIVETS); }
  drawnOn(across(-4.86f, 0, 1, 8), S_GAP); drawnOn(along(1.55f, -5.38f, -1.62f, 20), S_GAP); drawnOn(along(2.35f, -5.38f, -1.62f, 20), S_GAP);
  { std::vector<vec3> l; for (auto [z, u] : {std::pair{-5.30f, 1.10f}, {-4.94f, 1.10f}, {-4.94f, 1.50f}, {-5.30f, 1.50f}}) l.push_back(s.on(u, z)); drawn.loop(l); drawn.screws(l[0] + vec3(0, -0.02f, 0.03f), l[1] + vec3(0, -0.02f, -0.03f)); }
  { std::vector<vec3> l; for (auto [z, u] : {std::pair{-4.60f, 1.62f}, {-4.05f, 1.62f}, {-4.05f, 2.25f}, {-4.60f, 2.25f}}) l.push_back(s.on(u, z)); drawn.loop(l); }
  k.mirror(a0);
  k.tube({{0, 1.340f, -6.86f}, {0, 1.340f, -7.02f}, {0, 1.340f, -7.30f}}, [](float t) { return 0.016f - 0.010f * t; }, 8, steel);
  for (float g : {-1.0f, 1.0f}) { const vec3 p = s.on(1.85f, -5.05f); k.tube(bent({{g * p.x, p.y, p.z}, {g * (p.x + 0.055f), p.y, p.z - 0.01f}, {g * (p.x + 0.060f), p.y, p.z - 0.13f}}, 0.03f), 0.009f, 6, steel); }
  // ---------------------------------------------------------------- where he sits
  k.sheet({0, 1.015f, 0}, {1, 0, 0}, {0, 0, -1}, rect(-0.40f, 2.05f, 0.40f, 4.30f), -0.004f, 0, 0, inside, inside, inside, 0.6f);
  const int c0 = k.mark();
  k.sheet({0.415f, 0, 0}, {0, 0, 1}, {0, 1, 0}, {{-4.32f, 1.015f}, {-2.05f, 1.015f}, {-2.05f, 1.80f}, {-3.30f, 1.735f}, {-4.32f, 1.76f}}, 0, 0.004f, 0, inside, inside, inside, 0.7f);
  k.boxOf({0.250f, 1.015f, -3.86f}, {0.413f, 1.420f, -2.70f}, 0.012f, [inside](const Dot& d) { Look l = inside(d); if (d.n.y > 0.5f) { const float x = std::fmod(d.p.z * 11 + 50, 1.0f) - 0.5f, y = std::fmod(d.p.x * 14, 1.0f) - 0.5f; const float r = std::hypot(x, y); l.c = vec3(0.020f); if (r < 0.24f) l.c = vec3(r < 0.13f ? 0.34f : 0.05f), l.h = 2.0f * (0.24f - r) * 8; } return l; }, 1.2f);
  k.mirror(c0);
  k.sheet({0, 0, -4.05f}, {1, 0, 0}, {0, 1, 0}, rounded({{-0.36f, 1.34f, 0.05f}, {0.36f, 1.34f, 0.05f}, {0.38f, 1.74f, 0.06f}, {0.20f, 1.86f, 0.06f}, {-0.20f, 1.86f, 0.06f}, {-0.38f, 1.74f, 0.06f}}, 3), -0.03f, 0.004f, 0.003f, [inside](const Dot& d) {
    Look l = inside(d); l.c = vec3(0.014f); l.rough = 0.55f;
    // (three screens with keys round them, a row of dials)
    for (float cx : {-0.205f, 0.0f, 0.205f}) { const float x = d.p.x - cx, y = d.p.y - 1.62f, w = cx == 0 ? 0.075f : 0.082f; if (std::fabs(x) < w && std::fabs(y) < w) { l.c = vec3(0.004f, 0.020f, 0.009f); l.rough = 0.1f; const float r = std::hypot(x, y + 0.02f); if (std::fabs(r - 0.048f) < 0.0014f || std::fabs(r - 0.024f) < 0.0012f || std::fabs(x) < 0.0010f || (std::fmod((y + 1) * 60, 1.0f) < 0.14f && std::fabs(x) > 0.055f)) l.c = vec3(0.05f, 0.62f, 0.17f); } else if (std::fabs(x) < w + 0.018f && std::fabs(y) < w + 0.018f) { l.h = std::fmod((std::fabs(x) > std::fabs(y) ? y : x) * 38 + 9, 1.0f) < 0.6f ? 1.6f : 0; l.c = vec3(0.030f); } }
    for (int i = 0; i < 6; i++) { const float r = std::hypot(d.p.x - (-0.27f + 0.108f * i), d.p.y - 1.430f); if (r < 0.036f) { l.c = vec3(0.006f); l.rough = 0.15f; if (r > 0.027f && std::fmod((std::atan2(d.p.y - 1.430f, d.p.x + 0.27f - 0.108f * i) + PI) * 3.5f, 1.0f) < 0.3f) l.c = vec3(0.6f); } }
    return l;
  }, inside, inside, 1.7f);
  k.solid({{0.36f, 1.735f, -4.06f}, {0.20f, 1.875f, -4.06f}, {0.30f, 1.770f, -4.34f}, {0.12f, 1.835f, -4.40f}, {0.20f, 1.850f, -3.96f}, {0.36f, 1.715f, -3.98f}}, {{1, 4, ~4, ~1}, {0, 1, 4, 5}, {1, 3, ~3, ~1}, {0, 2, 3, 1}, {2, 3, ~3, ~2}, {0, 5, ~5, ~0}, {0, 2, ~2, ~0}, {4, 5, ~5, ~4}}, 0.004f, plain({0.012f, 0.012f, 0.012f}, 0.9f, 411, 0.3f, 0.5f, true), 0.8f);
  pane(k, {{-0.085f, 1.875f, -4.18f}, {0.085f, 1.875f, -4.18f}, {0.075f, 2.010f, -4.09f}, {-0.075f, 2.010f, -4.09f}}, {0, 0.4f, 1}); for (float g : {-1.0f, 1.0f}) k.rod({g * 0.087f, 1.865f, -4.187f}, {g * 0.077f, 2.012f, -4.088f}, 0.005f, 5, gun);
  // (what throws him out if need be)
  k.boxOf({-0.215f, 1.150f, -3.56f}, {0.215f, 1.262f, -3.02f}, 0.025f, seat); k.box({0, 1.560f, -2.935f}, {0.205f, 0.330f, 0.045f}, 0.028f, seat, axisAngle({1, 0, 0}, 0.20f)); k.box({0, 2.030f, -2.850f}, {0.130f, 0.120f, 0.050f}, 0.025f, plain({0.060f, 0.062f, 0.048f}, 0.8f, 412, 0.7f, 0.6f, true), axisAngle({1, 0, 0}, 0.14f));
  for (float g : {-1.0f, 1.0f}) k.box({g * 0.215f, 1.600f, -2.830f}, {0.020f, 0.520f, 0.050f}, 0.008f, gun, axisAngle({1, 0, 0}, 0.20f)); k.boxOf({-0.20f, 1.02f, -2.96f}, {0.20f, 1.20f, -2.60f}, 0.02f, inside, 0.6f); k.sheet({0, 0, -2.40f}, {1, 0, 0}, {0, 1, 0}, {{-0.40f, 1.015f}, {0.40f, 1.015f}, {0.40f, 1.80f}, {0.22f, 2.16f}, {-0.22f, 2.16f}, {-0.40f, 1.80f}}, 0, 0.004f, 0, inside, inside, inside, 0.6f);
  k.tube({{0.04f, 1.262f, -3.52f}, {0.04f, 1.330f, -3.545f}, {-0.04f, 1.330f, -3.545f}, {-0.04f, 1.262f, -3.52f}}, 0.009f, 6, [](const Dot& d) { Look l; l.c = std::fmod((d.p.x + d.p.y) * 55 + 90, 1.0f) < 0.5f ? vec3(0.50f, 0.38f, 0.02f) : vec3(0.012f); l.rough = 0.6f; return l; }, 1.6f);
  { const vec3 h = D.seat[0].at; k.tube(bent({{h.x, 1.02f, h.z - 0.43f}, {h.x, 1.30f, h.z - 0.42f}, {h.x, h.y + 0.08f, h.z - 0.375f}}, 0.08f), 0.014f, 7, gun); k.lathe({h.x, h.y + 0.060f, h.z - 0.385f}, {0, 1, 0.35f}, {{0, 0.018f}, {0.05f, 0.022f}, {0.11f, 0.019f}, {0.125f, 0.010f}, {0.125f, 0}}, 9, plain({0.014f, 0.014f, 0.014f}, 0.6f), 1.2f); k.tube(bent({{h.x - 0.285f, 1.40f, h.z + 0.02f}, {h.x - 0.27f, h.y - 0.075f + 0.15f, h.z - 0.02f}, {h.x - 0.255f, h.y - 0.050f + 0.15f, h.z - 0.14f}}, 0.05f), 0.016f, 7, gun); }
  // ---------------------------------------------------------------- the intakes: four walls each, leaning back from top to bottom, dark behind
  const int i0 = k.mark();
  auto slab = [&](vec3 a, vec3 b, vec3 c, vec3 d, vec3 in, const Paint& p) { k.solid({a, b, c, d, a + in, b + in, c + in, d + in}, {{0, 1, 2, 3}, {4, 5, 6, 7}, {0, 1, 5, 4}, {1, 2, 6, 5}, {2, 3, 7, 6}, {3, 0, 4, 7}}, 0.007f, p, 1.0f, 0.018f, false); };
  const vec3 T0{0.590f, 1.905f, -2.74f}, T1{1.165f, 1.870f, -2.66f}, B1{1.200f, 1.010f, -2.06f}, B0{0.590f, 0.985f, -2.10f}, T0r{0.560f, 1.990f, 0.30f}, T1r{1.200f, 1.925f, 0.30f}, B1r{1.215f, 0.945f, 0.30f}, B0r{0.560f, 0.900f, 0.30f};
  slab(T1, T1r, B1r, B1, {-0.038f, 0, 0}, skin); slab(T0, T0r, T1r, T1, {0, -0.036f, 0}, skin); slab(B1, B1r, B0r, B0, {0, 0.036f, 0}, skin); slab(B0, B0r, T0r, T0, {0.030f, 0, 0}, skin);
  k.sheet({0, 0, -1.55f}, {-1, 0, 0}, {0, 1, 0}, {{-1.17f, 0.99f}, {-0.60f, 0.99f}, {-0.60f, 1.95f}, {-1.17f, 1.90f}}, 0, 0.004f, 0, [dark](const Dot& d) { Look l = dark(d); const float r = std::hypot(d.p.x - 0.885f, d.p.y - 1.45f), t = std::atan2(d.p.y - 1.45f, d.p.x - 0.885f); l.c = vec3(0.004f); if (r < 0.30f) { const float u = std::fmod(t / TAU * 22 + 22 + r * 1.2f, 1.0f); l.c = vec3(u < 0.5f ? 0.040f : 0.012f); if (r < 0.085f) l.c = vec3(0.05f); } return l; }, {}, {}, 0.7f);
  k.boxOf({0.470f, 1.12f, -2.42f}, {0.592f, 1.80f, -0.80f}, 0.01f, plain({0.020f, 0.021f, 0.022f}, 0.8f, 413), 0.6f);
  drawn.gap(mix(T1, T1r, 0.42f) + vec3(0.002f, 0, 0), mix(B1, B1r, 0.42f) + vec3(0.002f, 0, 0)); drawn.rivets(mix(T1, T1r, 0.45f), mix(B1, B1r, 0.45f)); drawn.gap(mix(T1, B1, 0.5f), mix(T1r, B1r, 0.5f)); drawn.gap(mix(T0, T0r, 0.42f), mix(T1, T1r, 0.42f));
  drawn.loop({{1.19f, 1.62f, -1.28f}, {1.20f, 1.62f, -0.82f}, {1.205f, 1.30f, -0.82f}, {1.195f, 1.30f, -1.28f}});
  k.mirror(i0);
  // (the mouth of its gun, on the shoulder of the right one)
  { const vec3 M = D.mount[0].pin + D.mount[0].muzzle; k.solid({{M.x - 0.10f, M.y - 0.10f, M.z + 0.02f}, {M.x + 0.10f, M.y - 0.10f, M.z + 0.02f}, {M.x + 0.07f, M.y + 0.055f, M.z + 0.02f}, {M.x - 0.07f, M.y + 0.055f, M.z + 0.02f}, {M.x - 0.12f, M.y - 0.06f, M.z + 1.30f}, {M.x + 0.12f, M.y - 0.08f, M.z + 1.30f}, {M.x + 0.08f, M.y - 0.02f, M.z + 1.30f}, {M.x - 0.08f, M.y - 0.02f, M.z + 1.30f}}, {{0, 1, 2, 3}, {0, 1, 5, 4}, {1, 2, 6, 5}, {2, 3, 7, 6}, {3, 0, 4, 7}, {4, 5, 6, 7}}, 0.010f, part, 1, 0.012f, false);
    k.lathe({M.x, M.y - 0.020f, M.z + 0.030f}, {0, 0, -1}, {{0, 0.060f}, {0.024f, 0.058f}, {0.024f, 0.046f}, {-0.02f, 0.044f}}, 16, gun); k.lathe({M.x, M.y - 0.020f, M.z + 0.005f}, {0, 0, -1}, {{0, 0.046f}, {0, 0}}, 14, dark);
    for (int i = 0; i < 6; i++) { const float t = TAU * i / 6; k.lathe({M.x + std::cos(t) * 0.026f, M.y - 0.020f + std::sin(t) * 0.026f, M.z + 0.02f}, {0, 0, -1}, {{0, 0.009f}, {0.026f, 0.009f}, {0.026f, 0.006f}, {0.01f, 0}}, 6, gun); } }
  // ---------------------------------------------------------------- the body behind them, wide and flat
  Shell b;
  b.f.w = {{{-1.25f, 0.540f}, {-0.80f, 0.800f}, {-0.30f, 1.120f}, {0.20f, 1.205f}, {1.50f, 1.225f}, {3.20f, 1.180f}, {4.40f, 1.060f}, {5.00f, 0.985f}, {5.36f, 0.930f}}};
  b.f.top = {{{-1.25f, 2.068f}, {0.0f, 2.050f}, {2.0f, 1.990f}, {4.0f, 1.905f}, {5.36f, 1.850f}}};
  b.f.bot = {{{-1.25f, 0.900f}, {0.0f, 0.885f}, {3.0f, 0.945f}, {4.6f, 1.035f}, {5.36f, 1.090f}}};
  b.f.mid = {{{-1.25f, 1.480f}, {5.36f, 1.480f}}};
  b.f.nt = {{{-1.25f, 2.6f}, {1.0f, 3.2f}, {5.36f, 2.9f}}}; b.f.nb = {{{-1.25f, 3.0f}, {1.0f, 4.2f}, {5.36f, 2.9f}}};
  b.z0 = -1.25f; b.z1 = 5.36f;
  b.line = {{{{-1.25f, 1.480f}, {5.36f, 1.480f}}}};
  const std::vector<float> Zb = {-1.25f, -1.02f, -0.80f, -0.55f, -0.30f, -0.05f, 0.20f, 0.70f, 1.20f, 1.80f, 2.40f, 3.00f, 3.60f, 4.10f, 4.60f, 5.00f, 5.36f};
  const int b0 = k.mark();
  k.net(b.us({12, 11}), Zb, {1}, {0.20f, 3.00f}, [&](float u, float z) { return b.on(u, z); }, {}, skin, 1.0f, -1);
  auto on = [&](float u, float z) { return b.on(u, z); };
  auto belt = [&](float z, int kind) { std::vector<vec3> l; for (int i = 0; i <= 26; i++) l.push_back(on(2 * i / 26.0f, z)); drawnOn(l, kind); };
  for (float z : {0.44f, 1.62f, 2.86f, 4.02f, 4.94f}) belt(z, S_GAP), belt(z + 0.03f, S_RIVETS);
  { std::vector<vec3> l; for (int i = 0; i <= 14; i++) l.push_back(on(0.42f, mixf(-0.4f, 5.30f, i / 14.0f))); drawnOn(l, S_GAP); l.clear(); for (int i = 0; i <= 14; i++) l.push_back(on(1.55f, mixf(0.3f, 5.30f, i / 14.0f))); drawnOn(l, S_GAP); }
  // (what slows it down, flat on its back while it is not asked to)
  drawn.loop({on(0, -0.10f), on(0.30f, -0.05f), on(0.30f, 1.36f), on(0, 1.42f)});
  k.mirror(b0);
  k.sheet({0, 0, 5.355f}, {1, 0, 0}, {0, 1, 0}, rounded({{-0.90f, 1.12f, 0.25f}, {0.90f, 1.12f, 0.25f}, {0.90f, 1.82f, 0.25f}, {-0.90f, 1.82f, 0.25f}}, 5), -0.01f, 0, 0, plain({0.030f, 0.029f, 0.028f}, 0.8f, 414), {}, {}, 0.7f);
  k.solid({{0.085f, 1.36f, 5.30f}, {0.085f, 1.60f, 5.30f}, {0.050f, 1.44f, 6.02f}, {0.050f, 1.53f, 6.02f}}, {{0, 1, 3, 2}, {1, 3, ~3, ~1}, {0, 2, ~2, ~0}, {2, 3, ~3, ~2}, {0, 1, ~1, ~0}}, 0.012f, part);
  // ---- its engines
  const int e0 = k.mark();
  const vec3 E{0.470f, 1.470f, 5.300f};
  k.lathe(E, {0, 0, 1}, {{0, 0.408f}, {0.14f, 0.408f}, {0.15f, 0.398f}, {0.36f, 0.392f}, {0.58f, 0.352f}, {0.80f, 0.300f}, {0.805f, 0.284f}, {0.58f, 0.300f}, {0.34f, 0.286f}, {0.10f, 0.262f}}, 32, burnt, 1.1f);
  k.lathe(E + vec3(0, 0, 0.12f), {0, 0, 1}, {{0, 0.268f}, {0, 0}}, 26, [](const Dot& d) { Look l; const float r = std::hypot(d.p.x - 0.470f, d.p.y - 1.470f), t = std::atan2(d.p.y - 1.470f, d.p.x - 0.470f); l.c = vec3(0.012f, 0.011f, 0.010f); l.rough = 0.9f; if (std::fabs(std::fmod(r / 0.075f, 1.0f) - 0.5f) < 0.10f || (r > 0.05f && std::fmod(t / TAU * 12 + 12, 1.0f) < 0.10f)) l.c = vec3(0.075f, 0.055f, 0.045f), l.h = 2; return l; }, 0.9f);
  { std::vector<std::pair<vec3, vec3>> l; for (int i = 0; i < 16; i++) { const float t = TAU * (i + 0.5f) / 16; l.push_back({E + vec3(std::cos(t) * 0.391f, std::sin(t) * 0.391f, 0.25f), {std::cos(t), std::sin(t), 0}}); } k.many(l, [&] { k.boxOf({-0.030f, -0.12f, -0.004f}, {0.030f, 0.10f, 0.012f}, 0.004f, burnt, 0.7f); }); }
  k.mirror(e0);
  // ---------------------------------------------------------------- what its tails stand on, the tails
  const int t0 = k.mark();
  k.solid({{0.900f, 1.330f, 3.10f}, {1.170f, 1.400f, 3.10f}, {1.180f, 1.700f, 3.10f}, {0.900f, 1.880f, 3.10f}, {0.960f, 1.440f, 5.20f}, {1.255f, 1.460f, 5.20f}, {1.255f, 1.690f, 5.20f}, {0.960f, 1.780f, 5.20f}, {1.100f, 1.520f, 6.22f}, {1.215f, 1.520f, 6.22f}, {1.215f, 1.630f, 6.22f}, {1.100f, 1.630f, 6.22f}},
          {{0, 1, 5, 4}, {1, 2, 6, 5}, {2, 3, 7, 6}, {3, 0, 4, 7}, {4, 5, 9, 8}, {5, 6, 10, 9}, {6, 7, 11, 10}, {7, 4, 8, 11}, {8, 9, 10, 11}, {0, 1, 2, 3}}, 0.010f, skin, 1.0f, 0.018f, false);
  const vec3 lean = normalize(vec3(1, -0.045f, 0));
  wing(k, {1.140f, 1.640f, 3.900f}, 1.980f, {1.222f, 3.480f, 5.330f}, 0.660f, 0.058f, lean, skin, 1.0f, false);
  k.tube({{1.224f, 3.490f, 5.20f}, {1.224f, 3.490f, 5.32f}, {1.224f, 3.490f, 6.00f}, {1.224f, 3.490f, 6.14f}}, [](float t) { return t < 0.10f || t > 0.95f ? 0.014f : 0.036f; }, 9, part);
  k.boxOf({1.176f, 1.800f, 3.62f}, {1.186f, 1.86f, 3.95f}, 0, dark, 0.3f);
  for (float g : {0.0f, 1.0f}) { const float x = g ? 1.0f : -1.0f; auto q = [&](float y, float z) { const float u = (y - 1.640f) / 1.840f; return vec3(1.140f + 0.082f * u + x * mixf(0.036f, 0.013f, u), y, z); }; drawn.line(q(1.80f, 5.36f), q(3.05f, 5.74f), 0.006f, S_GAP, false); drawn.line(q(3.05f, 5.74f), q(3.05f, 5.98f), 0.006f, S_GAP, false); drawn.line(q(1.80f, 5.36f), q(1.80f, 5.86f), 0.006f, S_GAP, false); drawn.line(q(2.55f, 4.62f), q(2.55f, 5.95f), 0.004f, S_RIVETS, false); drawn.line(q(1.76f, 4.18f), q(3.35f, 5.38f), 0.004f, S_RIVETS, false); }
  k.box({1.250f, 2.25f, 4.98f}, {0.003f, 0.034f, 0.26f}, 0.001f, strip, axisAngle({1, 0, 0}, -0.42f));
  // ---------------------------------------------------------------- the wings
  wing(k, {1.140f, 1.790f, -0.42f}, 3.78f, {4.180f, 1.735f, 1.98f}, 1.30f, 0.092f, {0, 1, 0}, skin, 1.0f, false); wing(k, {4.180f, 1.735f, 1.98f}, 1.30f, {4.560f, 1.728f, 2.62f}, 0.52f, 0.0316f, {0, 1, 0}, skin, 1.0f, false);
  for (float g : {0.0f, 1.0f}) {
    auto q = [&](float x, float c) { const float u = (x - 1.14f) / 3.04f, z0 = mixf(-0.42f, 1.98f, u), l = mixf(3.78f, 1.30f, u), t = mixf(0.092f, 0.032f, u); return vec3(x, mixf(1.790f, 1.735f, u) + (g ? 1 : -1) * t * (c < 0.38f ? 0.62f + (c - 0.10f) / 0.28f * 0.38f : c < 0.72f ? 1 - (c - 0.38f) / 0.34f * 0.38f : 0.62f - (c - 0.72f) / 0.28f * 0.58f), z0 + l * c); };
    drawn.line(q(1.36f, 0.76f), q(2.70f, 0.74f), 0.006f, S_GAP, false); drawn.line(q(2.78f, 0.74f), q(3.95f, 0.71f), 0.006f, S_GAP, false); for (float x : {1.36f, 2.70f, 2.78f, 3.95f}) drawn.line(q(x, x < 2.75f ? 0.75f : 0.72f), q(x, 0.995f), 0.006f, S_GAP, false);
    drawn.line(q(1.30f, 0.11f), q(4.05f, 0.11f), 0.004f, S_RIVETS, false); drawn.line(q(1.30f, 0.40f), q(4.05f, 0.40f), 0.004f, S_GAP, false); drawn.line(q(1.95f, 0.12f), q(1.95f, 0.72f), 0.004f, S_GAP, false); drawn.line(q(3.10f, 0.12f), q(3.10f, 0.72f), 0.004f, S_GAP, false); drawn.line(q(2.02f, 0.14f), q(2.02f, 0.72f), 0.004f, S_RIVETS, false); drawn.line(q(3.17f, 0.14f), q(3.17f, 0.72f), 0.004f, S_RIVETS, false);
  }
  k.boxOf({4.20f, 1.728f, 2.10f}, {4.215f, 1.750f, 2.40f}, 0.002f, strip);
  // ---- what hangs under them: a tank, a pod of rockets, two missiles; two more along its flank
  auto pylon = [&](float x, float z0_, float z1_, float y0, float y1) {
    // (seen from above a slim leaf; at its foot the same, only smaller)
    std::vector<vec3> v;
    const float l = z1_ - z0_, small_ = (l - 0.42f) / l;
    for (int e = 0; e < 2; e++) for (vec2 q : {vec2(-0.012f, 0), vec2(0.012f, 0), vec2(0.038f, 0.35f), vec2(0.014f, 1), vec2(-0.014f, 1), vec2(-0.038f, 0.35f)}) v.push_back({x + q.x * (e ? small_ : 1), e ? y0 : y1, z0_ + (e ? 0.32f : 0.0f) + q.y * l * (e ? small_ : 1)});
    k.solid(v, {{0, 1, 2, 3, 4, 5}, {6, 7, 8, 9, 10, 11}, {0, 1, 7, 6}, {1, 2, 8, 7}, {2, 3, 9, 8}, {3, 4, 10, 9}, {4, 5, 11, 10}, {5, 0, 6, 11}}, 0.004f, part, 0.9f, 0.010f, false);
  };
  pylon(2.05f, 0.42f, 2.55f, 1.185f, 1.765f);
  k.lathe({2.05f, 0.975f, -1.02f}, {0, 0, 1}, {{0, 0}, {0.03f, 0.022f}, {0.22f, 0.088f}, {0.52f, 0.158f}, {0.95f, 0.212f}, {1.30f, 0.226f}, {2.20f, 0.226f}, {2.75f, 0.196f}, {3.30f, 0.122f}, {3.66f, 0.040f}, {3.70f, 0}}, 22, skin); for (float z : {0.22f, 1.26f}) drawn.gap({2.276f, 0.975f, z}, {2.05f, 1.201f, z}, true);
  for (float t : {0.0f, PI / 2, PI}) { const mat4 was = k.at; k.at = was * trs({2.05f, 0.975f, 2.30f}, axisAngle({0, 0, 1}, -t)); wing(k, {0.090f, 0, -0.02f}, 0.40f, {0.300f, 0, 0.22f}, 0.17f, 0.008f, {0, 1, 0}, part, 0.8f, false); k.at = was; }
  const vec3 R = D.mount[0].pin + D.mount[0].muzzle2;
  pylon(R.x, R.z + 0.35f, R.z + 1.85f, R.y + 0.165f, 1.750f); rocketPod(k, {R.x, R.y, R.z + 0.80f}, 0.172f, 0.80f, 8, part);
  for (float g : {-1.0f, 1.0f}) { missile(k, {2.05f + g * 0.205f, 1.455f, 0.36f}, 1.75f, 0.052f, white, plain({0.10f, 0.10f, 0.10f}, 0.4f, 415), part); k.box({2.05f + g * 0.090f, 1.475f, 1.25f}, {0.060f, 0.018f, 0.42f}, 0.004f, part); }
  missile(k, {1.292f, 1.030f, -0.75f}, 2.25f, 0.072f, white, plain({0.16f, 0.16f, 0.15f}, 0.5f, 416), part); missile(k, {1.270f, 1.030f, 1.72f}, 2.25f, 0.072f, white, plain({0.16f, 0.16f, 0.15f}, 0.5f, 416), part); k.boxOf({1.185f, 1.055f, -0.10f}, {1.250f, 1.095f, 0.90f}, 0.004f, part); k.boxOf({1.165f, 1.055f, 2.36f}, {1.225f, 1.095f, 3.36f}, 0.004f, part);
  k.mirror(t0);
  // (a lamp at either tip: green to its right, red to its left)
  for (float g : {-1.0f, 1.0f}) k.boxOf({g * 4.545f - 0.022f, 1.712f, 2.66f}, {g * 4.545f + 0.022f, 1.744f, 2.80f}, 0.006f, g > 0 ? lampGlass({0.03f, 0.50f, 0.10f}) : lampGlass({0.62f, 0.02f, 0.012f}));
  // ---- the small wings behind: all of each turns
  k.bone = CB_TURN1;
  const int h0 = k.mark();
  wing(k, {1.235f, 1.575f, 4.68f}, 1.62f, {2.780f, 1.560f, 5.74f}, 0.74f, 0.040f, {0, 1, 0}, skin, 1.0f, false);
  for (float g : {-1.0f, 1.0f}) { drawn.line({1.32f, 1.570f + g * 0.036f, 5.30f}, {2.70f, 1.562f + g * 0.013f, 6.02f}, 0.004f, S_RIVETS, false); drawn.line({1.70f, 1.570f + g * 0.030f, 5.05f}, {1.70f, 1.570f + g * 0.006f, 6.22f}, 0.004f, S_GAP, false); }
  k.again(h0, k.mark(), scaling({-1, 1, 1}), CB_GUN1);
  // ---------------------------------------------------------------- what it stands on: a leg under its nose, one at either side
  const Paint tyre = rubber(417, 0.4f);
  auto wheel = [&](vec3 c, float w) { k.lathe(c - vec3(w / 2, 0, 0), {1, 0, 0}, {{0.012f, 0.13f}, {0, 0.17f}, {0.004f, 0.23f}, {0.022f, 0.262f}, {w / 2, 0.270f}, {w - 0.022f, 0.262f}, {w - 0.004f, 0.23f}, {w, 0.17f}, {w - 0.012f, 0.13f}}, 24, [tyre, c](const Dot& d) { Look l = tyre(d); const float x = std::fabs(d.p.x - c.x); if (std::fabs(x - 0.022f) < 0.004f) l.h = -2; return l; }); k.lathe(c - vec3(w / 2, 0, 0), {1, 0, 0}, {{0.030f, 0}, {0.030f, 0.06f}, {0.018f, 0.135f}, {w - 0.018f, 0.135f}, {w - 0.030f, 0.06f}, {w - 0.030f, 0}}, 18, white); };
  k.bone = CB_WHEEL + 0; wheel(D.wheel[0], 0.150f);
  k.bone = CB_GEAR;
  {
    const vec3 c = D.wheel[0];
    k.tube({{0, 1.12f, c.z + 0.16f}, {0, 0.60f, c.z + 0.05f}}, 0.050f, 11, white); k.tube({{0, 0.62f, c.z + 0.055f}, {0, 0.36f, c.z}}, 0.034f, 10, steel);
    k.tube(bent({{-0.105f, c.y, c.z}, {-0.105f, 0.48f, c.z + 0.01f}, {0.105f, 0.48f, c.z + 0.01f}, {0.105f, c.y, c.z}}, 0.05f), 0.022f, 8, white); k.rod({-0.12f, c.y, c.z}, {0.12f, c.y, c.z}, 0.020f, 8, steel);
    k.tube({{0, 0.86f, c.z + 0.10f}, {0, 1.04f, c.z + 0.72f}}, 0.024f, 8, white); lamp(k, {0, 0.76f, c.z + 0.010f}, {0, -0.10f, -1}, 0.062f, 1, white, lampGlass(), 0.6f);
    for (float g : {-1.0f, 1.0f}) k.box({g * 0.20f, 0.830f, c.z + 0.36f}, {0.010f, 0.115f, 0.42f}, 0.004f, skin, axisAngle({0, 0, 1}, g * 0.10f));
    k.sheet({0, 0.898f, c.z + 0.36f}, {1, 0, 0}, {0, 0, 1}, rect(-0.19f, -0.42f, 0.19f, 0.42f), 0, 0.006f, 0, dark, {}, {}, 0.4f);
  }
  k.bone = CB_WHEEL + 2; wheel(D.wheel[2], 0.185f);
  k.bone = CB_STEER;
  const int g0 = k.mark();
  {
    const vec3 c = D.wheel[2];
    k.tube({{1.02f, 1.12f, c.z + 0.06f}, {1.30f, 0.66f, c.z + 0.02f}, {c.x - 0.13f, 0.44f, c.z}}, 0.056f, 11, white); k.tube(bent({{c.x - 0.13f, 0.46f, c.z}, {c.x - 0.13f, c.y, c.z}, {c.x + 0.03f, c.y, c.z}}, 0.04f), 0.036f, 9, steel);
    k.tube({{1.26f, 0.72f, c.z + 0.03f}, {1.06f, 1.00f, c.z + 0.62f}}, 0.022f, 8, white); k.tube({{1.24f, 0.74f, c.z}, {0.70f, 0.94f, c.z - 0.10f}}, 0.022f, 8, white);
    k.box({1.20f, 0.700f, c.z + 0.10f}, {0.010f, 0.245f, 0.40f}, 0.004f, skin, axisAngle({0, 0, 1}, 0.52f)); k.sheet({0.96f, 0.900f, c.z + 0.08f}, {1, 0, 0}, {0, 0, 1}, rect(-0.22f, -0.42f, 0.18f, 0.42f), 0, 0.006f, 0, dark, {}, {}, 0.4f);
  }
  k.again(g0, k.mark(), scaling({-1, 1, 1}), CB_SLIDE);
  k.bone = CB_WHEEL + 1; wheel(D.wheel[1], 0.185f);
  k.bone = CB_HULL;
}

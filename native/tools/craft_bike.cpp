// A dirt bike as an army has it: tall wheels with wires, a fork in rubber boots, a tank and flanks of sheet metal in the paint of whoever's it is, a long seat for two.
#include "craftkit.h"

// a wheel: its tyre with knobs, a rim, wires, a hub
static void wheel(Make& k, vec3 c, float R, float wide, float hub) {
  const Paint tyre = rubber(311, 0.9f), rim = plain({0.075f, 0.082f, 0.095f}, 0.42f, 312, 1.1f, 1.0f), wire = bareSteel(313, {0.42f, 0.42f, 0.41f}, 0.30f), hubP = bareSteel(314, {0.30f, 0.30f, 0.30f}, 0.45f);
  const vec3 x{1, 0, 0};
  const float r = wide / 2;
  k.lathe(c - x * r, x, {{r * 0.42f, R * 0.800f}, {r * 0.16f, R * 0.835f}, {0.0f, R * 0.885f}, {r * 0.10f, R * 0.940f}, {r * 0.42f, R - 0.012f}, {r, R - 0.008f}, {r * 1.58f, R - 0.012f}, {r * 1.90f, R * 0.940f}, {r * 2, R * 0.885f}, {r * 1.84f, R * 0.835f}, {r * 1.58f, R * 0.800f}}, 34, tyre);
  // (its knobs: three rows, the middle one in pairs between the others)
  k.lods = 1; k.hard = true;
  constexpr int N = 30;
  for (int row = 0; row < 3; row++) {
    const int a = k.mark();
    const float w = TAU * R / N, X = (row - 1) * r * 0.70f, tilt = (row - 1) * -0.62f, h = row == 1 ? 0.0f : -0.0075f;
    k.hidden = {2};
    k.box(c + vec3(X, R - 0.006f + h, 0), {row == 1 ? r * 0.34f : r * 0.24f, 0.0085f, w * 0.27f}, 0, tyre, axisAngle({0, 0, 1}, tilt), 1.1f);
    const int b = k.mark();
    const mat4 first = row == 1 ? mat4() : translation(c) * trs({}, axisAngle(x, PI / N)) * translation(-c);
    if (row != 1) for (int q = a; q < b; q++) for (auto& v : k.parts[(size_t)q].v) v.p = point(first, v.p), v.n = normalize(dirOf(first, v.n));
    for (int i = 1; i < N; i++) k.again(a, b, translation(c) * trs({}, axisAngle(x, TAU * i / N)) * translation(-c));
  }
  k.lods = 255; k.hard = false;
  k.lathe(c - x * (r * 0.62f), x, {{0, R * 0.800f}, {0, R * 0.822f}, {r * 0.10f, R * 0.826f}, {r * 0.22f, R * 0.790f}, {r * 0.62f, R * 0.772f}, {r * 1.02f, R * 0.790f}, {r * 1.14f, R * 0.826f}, {r * 1.24f, R * 0.822f}, {r * 1.24f, R * 0.800f}, {r * 1.04f, R * 0.775f}, {r * 0.62f, R * 0.758f}, {r * 0.20f, R * 0.775f}, {0, R * 0.800f}}, 34, rim);
  k.lathe(c - x * (hub / 2), x, {{0, 0}, {0, 0.040f}, {0.010f, 0.042f}, {0.014f, 0.026f}, {hub / 2, 0.022f}, {hub - 0.014f, 0.026f}, {hub - 0.010f, 0.042f}, {hub, 0.040f}, {hub, 0}}, 16, hubP);
  // (its wires: from either side of the hub, each to one side and the other)
  k.lods = 1 | 2; k.hard = true;
  for (int s = 0; s < 2; s++) for (int d = 0; d < 2; d++) {
    const float a0 = d ? 0.42f : -0.42f, t = TAU * (s * 0.5f + d * 0.25f) / 8;
    const int a = k.mark();
    k.rod(c + vec3((s ? 1 : -1) * (hub / 2 - 0.008f), std::cos(t + a0) * 0.038f, std::sin(t + a0) * 0.038f), c + vec3((s ? 1 : -1) * 0.004f, std::cos(t) * R * 0.775f, std::sin(t) * R * 0.775f), 0.0021f, 3, wire, 0.6f);
    const int b = k.mark();
    for (int i = 1; i < 8; i++) k.again(a, b, translation(c) * trs({}, axisAngle(x, TAU * i / 8)) * translation(-c));
  }
  k.lods = 255; k.hard = false;
}
// a disc one brakes on: thin, full of holes
static void disc(Make& k, vec3 c, float r, float side_) {
  k.sheet(c, {0, 0, -side_}, {0, 1, 0}, [&] { std::vector<vec2> l; for (int i = 0; i < 40; i++) { const float t = TAU * i / 40, q = r * (1 + 0.035f * std::sin(t * 10)); l.push_back({std::cos(t) * q, std::sin(t) * q}); } return l; }(), -0.0018f, 0.0018f, 0, [r](const Dot& d) {
    Look l = bareSteel(321, {0.50f, 0.49f, 0.47f}, 0.28f)(d);
    const float x = d.at.x - r * 1.035f, y = d.at.y - r * 1.035f, q = std::hypot(x, y), t = std::atan2(y, x);
    const float a = std::fmod(t / TAU * 20 + (q > r * 0.78f ? 0.5f : 0.0f) + 40, 1.0f) - 0.5f, m = std::hypot(a * TAU / 20 * q, std::min(std::fabs(q - r * 0.90f), std::fabs(q - r * 0.72f)));
    if (m < 0.0050f || (q < r * 0.60f && q > r * 0.36f && std::fmod(t / TAU * 5 + 5, 1.0f) < 0.62f)) { l.c = vec3(0.008f); l.metal = 0; l.rough = 1; l.h = -3; }
    return l;
  }, bareSteel(322), bareSteel(323), 1.8f);
}

void makeBike(Make& k) {
  const CraftDef& D = CRAFTS[CK_BIKE];
  const Paint body = coat({.seed = 301, .worn = 0.9f, .dirt = 1.0f, .mud = 0.62f}), frame = coat({.seed = 302, .worn = 1.3f, .dirt = 1.1f, .mud = 0.70f}), gun = gunSteel(303), cast = plain({0.055f, 0.056f, 0.058f}, 0.55f, 304, 1.3f, 1.2f), alu = bareSteel(305, {0.34f, 0.34f, 0.34f}, 0.42f), boot = rubber(306, 0.7f), seat = cloth({0.030f, 0.030f, 0.030f}, 307, 0.35f), pipe = plain({0.105f, 0.085f, 0.068f}, 0.45f, 308, 1.4f, 0.9f), steel = bareSteel(309);
  const vec3 A = normalize(D.steerUp), F = D.wheel[0], B = D.wheel[1];
  const quat lean = axisAngle({1, 0, 0}, std::atan2(A.z, A.y));
  auto fork = [&](float x, float l, float ahead = 0) { return vec3(x, F.y, F.z) + A * l + rotate(lean, vec3(0, 0, -ahead)); };     // (l along it from the hub)
  // ---------------------------------------------------------------- its wheels
  k.bone = CB_WHEEL + 0; wheel(k, F, D.r, 0.082f, 0.120f); disc(k, F + vec3(0.056f, 0, 0), 0.128f, 1);
  k.bone = CB_WHEEL + 1; wheel(k, B, D.r, 0.108f, 0.130f); disc(k, B + vec3(0.066f, 0, 0), 0.108f, 1);
  k.sheet(B + vec3(-0.072f, 0, 0), {0, 0, 1}, {0, 1, 0}, [&] { std::vector<vec2> l; for (int i = 0; i < 44; i++) for (float u : {-0.3f, 0.3f}) { const float t = TAU * (i + u * 0.55f) / 44, q = u < 0 || i % 1 ? 0.098f : 0.107f; l.push_back({std::cos(t) * q, std::sin(t) * q}); } return l; }(), -0.0025f, 0.0025f, 0, steel, steel, steel, 1.3f);
  // ---------------------------------------------------------------- what its front wheel hangs in: it goes up and down with it
  k.bone = CB_SLIDE;
  for (float s : {-1.0f, 1.0f}) {
    k.tube({fork(s * 0.092f, -0.045f), fork(s * 0.092f, 0.06f), fork(s * 0.092f, 0.40f)}, [](float t) { return t < 0.2f ? 0.027f : 0.0255f; }, 12, alu);
    k.box(fork(s * 0.092f, 0.0f, 0.012f), {0.022f, 0.040f, 0.026f}, 0.006f, alu, lean);
  }
  k.rod(F - vec3(0.120f, 0, 0), F + vec3(0.120f, 0, 0), 0.0105f, 9, steel);
  k.box(fork(0.092f, 0.095f, -0.052f), {0.022f, 0.045f, 0.022f}, 0.006f, gun, lean); k.tube(curve({fork(0.105f, 0.14f, -0.045f), fork(0.118f, 0.34f, -0.02f), fork(0.110f, 0.62f, 0.01f)}, 0.04f), 0.0038f, 5, boot);
  // ---------------------------------------------------------------- what goes round with the bars
  k.bone = CB_STEER;
  for (float s : {-1.0f, 1.0f}) {
    // (the rubber boots: ring on ring)
    std::vector<vec2> l;
    for (int i = 0; i <= 11; i++) { l.push_back({0.285f + i * 0.0225f, 0.0345f}); if (i < 11) l.push_back({0.285f + (i + 0.5f) * 0.0225f, 0.0415f}); }
    k.lathe(vec3(s * 0.092f, F.y, F.z), A, l, 14, boot, 0.9f);
    k.rod(fork(s * 0.092f, 0.52f), fork(s * 0.092f, 0.795f), 0.0215f, 12, bareSteel(310, {0.45f, 0.44f, 0.42f}, 0.22f));
  }
  for (float l : {0.590f, 0.765f}) { k.box(fork(0, l, -0.012f), {0.122f, 0.014f, 0.036f}, 0.010f, alu, lean); for (float s : {-1.0f, 1.0f}) k.lathe(fork(s * 0.092f, l - 0.017f), A, {{0, 0.030f}, {0, 0.034f}, {0.034f, 0.034f}, {0.034f, 0.030f}}, 14, alu); }
  k.lathe(fork(0, 0.780f, -0.026f), A, {{0, 0.017f}, {0.010f, 0.017f}, {0.013f, 0.012f}, {0.013f, 0}}, 6, steel);
  // the bars, a bar across them in a pad, what one holds on to and what one pulls
  const vec3 g = BIKE_GRIP;
  k.tube(bent({{-g.x - 0.045f, g.y - 0.006f, g.z + 0.010f}, {-0.215f, g.y + 0.020f, g.z - 0.050f}, {-0.090f, 1.095f, -0.490f}, {0.090f, 1.095f, -0.490f}, {0.215f, g.y + 0.020f, g.z - 0.050f}, {g.x + 0.045f, g.y - 0.006f, g.z + 0.010f}}, 0.07f, 6), 0.0112f, 9, gun);
  k.rod({-0.150f, 1.124f, -0.420f}, {0.150f, 1.124f, -0.420f}, 0.0062f, 7, gun); k.rod({-0.085f, 1.124f, -0.420f}, {0.085f, 1.124f, -0.420f}, 0.021f, 10, cloth({0.040f, 0.040f, 0.038f}, 315, 0.3f));
  // (its computer: speed, revs, which gear, how warm)
  {
    const vec3 R{1, 0, 0}, U = BIKE_LCD_UP, N = normalize(cross(R, U));
    mat3 m; m.c[0] = R; m.c[1] = U; m.c[2] = N;
    const quat q = toQuat(m);
    const Paint shell = plain({0.016f, 0.016f, 0.017f}, 0.45f, 316, 0.6f, 0.5f, true);
    k.box(BIKE_LCD - N * 0.0125f, {0.066f, 0.040f, 0.0120f}, 0.008f, shell, q);
    k.sheet(BIKE_LCD, R, U, rect(-0.055f, -0.022f, 0.055f, 0.030f, 0.004f, 2), -0.002f, 0.0006f, 0.0004f, [](const Dot&) { Look l; l.c = vec3(0.245f, 0.285f, 0.200f); l.rough = 0.12f; return l; }, shell, {}, 2.0f);
    for (float x : {-0.036f, 0.0f, 0.036f}) k.box(BIKE_LCD + R * x - U * 0.031f, {0.009f, 0.0035f, 0.0012f}, 0.001f, boot, q);
    k.rod({0, 1.135f, -0.420f}, BIKE_LCD - N * 0.022f, 0.012f, 8, gun);
  }
  for (float s : {-1.0f, 1.0f}) {
    const vec3 d = normalize(vec3(s * (g.x + 0.045f - 0.215f), -0.026f, 0.060f)), m{s * g.x, g.y, g.z};
    k.lathe(m - d * 0.062f, d, {{0, 0.012f}, {0, 0.0215f}, {0.006f, 0.0225f}, {0.010f, 0.0165f}, {0.112f, 0.0165f}, {0.118f, 0.0190f}, {0.122f, 0.0165f}, {0.122f, 0}}, 12, [boot](const Dot& q) { Look l = boot(q); l.h += std::fmod(q.at.y / 0.0058f, 1.0f) < 0.45f ? 0.9f : 0; return l; }, 1.4f);
    k.box(m - d * 0.082f + vec3(0, 0, -0.004f), {0.012f, 0.014f, 0.016f}, 0.004f, gun);
    k.tube(bent({m - d * 0.080f + vec3(0, -0.002f, -0.022f), m - d * 0.040f + vec3(0, -0.010f, -0.050f), m + d * 0.085f + vec3(0, -0.014f, -0.046f)}, 0.03f), 0.0052f, 6, alu);
    k.tube(curve({m - d * 0.095f + vec3(0, 0, -0.018f), {s * 0.20f, 1.12f, -0.47f}, {s * 0.09f, 1.03f, -0.60f}, {s * 0.05f, 0.90f, -0.52f}}, 0.05f), 0.0042f, 5, boot);
  }
  k.box({0.262f, g.y + 0.016f, g.z - 0.052f}, {0.020f, 0.016f, 0.018f}, 0.005f, gun);
  // a plate with a lamp in it before the fork
  { const vec3 n = normalize(rotate(lean, vec3(0, 0.05f, -1))), up = normalize(cross(cross(n, vec3(0, 1, 0)), n));
    k.sheet(fork(0, 0.630f, 0.070f), normalize(cross(up, n)), up, rounded({{-0.088f, -0.125f, 0.04f}, {0.088f, -0.125f, 0.04f}, {0.112f, 0.085f, 0.04f}, {0.070f, 0.125f, 0.03f}, {-0.070f, 0.125f, 0.03f}, {-0.112f, 0.085f, 0.04f}}, 3), -0.012f, 0.002f, 0.004f, body, body, frame, 1.2f, 0.01f);
    lamp(k, fork(0, 0.640f, 0.092f), n, 0.062f, 1, gun, lampGlass(), 0.45f);
    k.box(fork(0, 0.63f, 0.045f), {0.060f, 0.060f, 0.028f}, 0.012f, gun, lean); }
  // the guard over the front wheel: high up, out to a point
  auto guard = [&](const std::vector<vec3>& line, const std::vector<float>& half, float arch, const Paint& p) {        // (along it: its middle; how wide)
    const std::vector<vec3> l = curve(line, 0.03f);
    Run w; for (size_t i = 0; i < half.size(); i++) w.k.push_back({(float)i / (half.size() - 1), half[i]});
    for (float side_ : {1.0f, -1.0f}) k.skin(8, 14, [&, side_](float u, float v) {
      const float q = v * (l.size() - 1); const size_t i = std::min((size_t)q, l.size() - 2);
      const vec3 c = mix(l[i], l[i + 1], q - i), t = normalize(l[i + 1] - l[i]), up = normalize(cross(vec3(1, 0, 0), t)) * (cross(vec3(1, 0, 0), t).y < 0 ? -1.0f : 1.0f);
      const float x = (u * 2 - 1) * w(v), e = u * 2 - 1;
      return c + vec3(x, 0, 0) - up * (arch * e * e * w(v)) + up * (side_ > 0 ? 0.0022f : -0.0022f);
    }, p, 1, side_ * -1.0f, 4, 5);
  };
  guard({{0, 0.880f, -0.470f}, {0, 0.892f, -0.640f}, {0, 0.880f, -0.860f}, {0, 0.835f, -1.080f}, {0, 0.785f, -1.220f}}, {0.058f, 0.074f, 0.078f, 0.066f, 0.034f}, 0.42f, body);
  // ---------------------------------------------------------------- the frame
  k.bone = CB_HULL;
  k.lathe(vec3(0, 1.030f, -0.487f) - A * 0.085f, A, {{0, 0.022f}, {0, 0.031f}, {0.020f, 0.031f}, {0.024f, 0.027f}, {0.126f, 0.027f}, {0.130f, 0.031f}, {0.150f, 0.031f}, {0.150f, 0.022f}}, 14, frame);
  k.tube(curve({{0, 0.985f, -0.495f}, {0, 0.965f, -0.30f}, {0, 0.875f, 0.02f}, {0, 0.835f, 0.14f}}, 0.06f), 0.021f, 10, frame);
  for (float s : {-1.0f, 1.0f}) {
    k.tube(bent({{s * 0.012f, 0.930f, -0.520f}, {s * 0.085f, 0.420f, -0.335f}, {s * 0.105f, 0.285f, -0.230f}, {s * 0.110f, 0.285f, 0.080f}, {s * 0.105f, 0.400f, 0.165f}, {s * 0.080f, 0.840f, 0.130f}}, 0.09f, 5), 0.0150f, 9, frame);
    k.tube(bent({{s * 0.080f, 0.830f, 0.120f}, {s * 0.095f, 0.865f, 0.420f}, {s * 0.085f, 0.885f, 0.760f}}, 0.08f), 0.0115f, 8, frame); k.tube(bent({{s * 0.105f, 0.520f, 0.150f}, {s * 0.110f, 0.720f, 0.420f}, {s * 0.090f, 0.870f, 0.660f}}, 0.08f), 0.0105f, 8, frame);
    // what one stands on; and whoever sits behind
    k.rod({s * 0.105f, BIKE_PEG.y, BIKE_PEG.z + 0.02f}, {s * (BIKE_PEG.x + 0.045f), BIKE_PEG.y, BIKE_PEG.z}, 0.0125f, 8, gun); k.box({s * (BIKE_PEG.x + 0.002f), BIKE_PEG.y + 0.010f, BIKE_PEG.z}, {0.044f, 0.006f, 0.021f}, 0.003f, steel);
    k.tube(bent({{s * 0.106f, 0.60f, 0.255f}, {s * 0.150f, BIKE_PEG2.y + 0.005f, BIKE_PEG2.z - 0.02f}, {s * (BIKE_PEG2.x + 0.035f), BIKE_PEG2.y, BIKE_PEG2.z}}, 0.05f), 0.0095f, 8, gun); k.rod({s * 0.155f, BIKE_PEG2.y + 0.002f, BIKE_PEG2.z - 0.008f}, {s * (BIKE_PEG2.x + 0.040f), BIKE_PEG2.y, BIKE_PEG2.z}, 0.0150f, 9, boot);
  }
  k.sheet({0, 0.262f, -0.09f}, {1, 0, 0}, {0, 0, -1}, rect(-0.095f, -0.18f, 0.095f, 0.16f, 0.03f, 3), -0.003f, 0.003f, 0.001f, alu, alu, alu);
  // ---------------------------------------------------------------- the engine: its case, a cylinder in cooling fins, covers at either side
  k.solid({{0.095f, 0.300f, -0.265f}, {0.105f, 0.300f, 0.105f}, {0.105f, 0.440f, 0.130f}, {0.100f, 0.520f, 0.060f}, {0.095f, 0.520f, -0.200f}, {0.090f, 0.420f, -0.290f}}, {{0, 1, 2, 3, 4, 5}, {0, 1, ~1, ~0}, {1, 2, ~2, ~1}, {2, 3, ~3, ~2}, {3, 4, ~4, ~3}, {4, 5, ~5, ~4}, {5, 0, ~0, ~5}}, 0.014f, cast, 1, 0.012f);
  k.lathe({0.100f, 0.400f, -0.120f}, {1, 0, 0}, {{0, 0.108f}, {0.016f, 0.106f}, {0.030f, 0.092f}, {0.036f, 0.060f}, {0.036f, 0}}, 22, cast); k.lathe({-0.100f, 0.392f, -0.150f}, {-1, 0, 0}, {{0, 0.094f}, {0.020f, 0.092f}, {0.032f, 0.080f}, {0.036f, 0}}, 22, cast);
  k.lathe({0.100f, 0.380f, 0.030f}, {1, 0, 0}, {{0, 0.070f}, {0.018f, 0.068f}, {0.026f, 0.055f}, {0.026f, 0}}, 18, cast); k.lathe({-0.100f, 0.400f, 0.050f}, {-1, 0, 0}, {{0, 0.060f}, {0.014f, 0.056f}, {0.014f, 0}}, 18, alu);
  { std::vector<std::pair<vec3, vec3>> l; for (int i = 0; i < 7; i++) { const float t = TAU * i / 7; l.push_back({{0.122f, 0.400f + std::sin(t) * 0.094f, -0.120f + std::cos(t) * 0.094f}, {1, 0, 0}}); l.push_back({{-0.126f, 0.392f + std::sin(t) * 0.080f, -0.150f + std::cos(t) * 0.080f}, {-1, 0, 0}}); } k.bolts(l, 0.0055f, steel); }
  {
    const quat q = axisAngle({1, 0, 0}, -0.17f);
    const vec3 o{0, 0.515f, -0.105f};
    k.box(o + rotate(q, vec3(0, 0.095f, 0)), {0.058f, 0.100f, 0.060f}, 0.008f, cast, q);
    const int a = k.mark();
    k.box(o + rotate(q, vec3(0, 0.018f, 0)), {0.092f, 0.0032f, 0.092f}, 0.002f, cast, q);
    const int b = k.mark();
    for (int i = 1; i < 10; i++) k.again(a, b, translation(rotate(q, vec3(0, i * 0.0172f, 0))));
    k.box(o + rotate(q, vec3(0, 0.205f, 0)), {0.066f, 0.018f, 0.070f}, 0.010f, cast, q); k.lathe(o + rotate(q, vec3(0.0f, 0.215f, -0.03f)), rotate(q, vec3(0, 1, -0.3f)), {{0, 0.013f}, {0.012f, 0.013f}, {0.014f, 0.008f}, {0.050f, 0.007f}, {0.050f, 0}}, 8, gun);
    // (what it breathes through)
    k.lathe({0, 0.640f, -0.060f}, {0, 0.05f, 1}, {{0, 0.022f}, {0.03f, 0.022f}, {0.032f, 0.032f}, {0.085f, 0.032f}, {0.087f, 0.024f}, {0.13f, 0.028f}, {0.13f, 0}}, 12, alu); k.boxOf({-0.075f, 0.560f, 0.080f}, {0.075f, 0.760f, 0.235f}, 0.020f, plain({0.020f, 0.020f, 0.020f}, 0.7f, 316));
  }
  k.tube(bent({{0.118f, 0.410f, 0.035f}, {0.165f, 0.415f, 0.045f}, {0.178f, 0.560f, 0.110f}, {0.215f, 0.580f, 0.110f}}, 0.03f), 0.0085f, 7, steel); k.tube(bent({{-0.112f, 0.330f, 0.02f}, {-0.150f, 0.330f, 0.0f}, {-0.155f, 0.340f, -0.13f}, {-0.205f, 0.342f, -0.135f}}, 0.03f), 0.0070f, 7, steel); k.tube(bent({{0.112f, 0.330f, 0.05f}, {0.160f, 0.325f, 0.03f}, {0.165f, 0.320f, -0.13f}, {0.205f, 0.322f, -0.135f}}, 0.03f), 0.0070f, 7, steel);
  // ---- where its smoke goes: down before it, back along its flank, into a pot under the seat
  k.tube(curve({{0.020f, 0.650f, -0.170f}, {0.060f, 0.640f, -0.275f}, {0.120f, 0.540f, -0.300f}, {0.150f, 0.470f, -0.180f}, {0.158f, 0.500f, 0.020f}, {0.160f, 0.610f, 0.220f}, {0.158f, 0.690f, 0.360f}}, 0.035f), 0.0190f, 11, pipe);
  { const vec3 a{0.158f, 0.685f, 0.350f}, b{0.168f, 0.835f, 0.800f}, d = normalize(b - a); const float l = dist(a, b); k.lathe(a, d, {{0, 0.019f}, {0.03f, 0.042f}, {0.05f, 0.046f}, {l - 0.05f, 0.046f}, {l - 0.02f, 0.040f}, {l - 0.02f, 0.018f}, {l, 0.018f}, {l, 0.014f}, {l - 0.04f, 0.013f}}, 16, plain({0.045f, 0.044f, 0.043f}, 0.5f, 317, 1.1f)); for (float u : {0.24f, 0.62f}) k.lathe(a + d * (l * u), d, {{0, 0.046f}, {0, 0.049f}, {0.016f, 0.049f}, {0.016f, 0.046f}}, 16, steel); }
  k.sheet({0.206f, 0.640f, 0.215f}, {0, 0.34f, -1}, {0, 1, 0.34f}, rect(-0.13f, -0.030f, 0.13f, 0.030f, 0.02f, 3), -0.002f, 0.002f, 0.001f, [gun](const Dot& d) { Look l = gun(d); if (std::fmod(d.at.x, 0.045f) < 0.030f && d.at.y > 0.018f && d.at.y < 0.042f) { l.c = vec3(0.004f); l.h = -2; } return l; }, gun, gun);
  // ---------------------------------------------------------------- the tank, and the sheets at its sides
  auto pw = [](float x, float e) { return (x < 0 ? -1.0f : 1.0f) * std::pow(std::fabs(x), e); };
  auto lump = [&](const Run& w, const Run& top, const Run& bot, float z0, float z1, float sq_, const Paint& p, int nu, int nv, float f = 1) {
    k.skin(nu, nv, [=](float u, float v) {
      const float a = u * TAU, z = mixf(z0, z1, v), e = std::pow(clampv(std::min(v, 1 - v) / 0.075f, 0.0f, 1.0f), 0.5f), W = w(z) * e, m = (top(z) + bot(z)) / 2, h = (top(z) - bot(z)) / 2 * (0.25f + 0.75f * e);
      return vec3(W * pw(std::cos(a), sq_), m + h * pw(std::sin(a), sq_), z);
    }, p, f, 1, 8, 5);
  };
  lump({{{-0.43f, 0.075f}, {-0.30f, 0.118f}, {-0.14f, 0.128f}, {0.02f, 0.090f}, {0.10f, 0.075f}}}, {{{-0.43f, 1.010f}, {-0.30f, 1.045f}, {-0.14f, 1.030f}, {0.02f, 0.968f}, {0.10f, 0.945f}}}, {{{-0.43f, 0.910f}, {-0.30f, 0.850f}, {-0.14f, 0.835f}, {0.10f, 0.850f}}}, -0.43f, 0.10f, 0.62f, body, 26, 16);
  k.lathe({0, 1.040f, -0.250f}, {0, 1, 0.03f}, {{0, 0.034f}, {0.012f, 0.034f}, {0.018f, 0.030f}, {0.022f, 0.020f}, {0.022f, 0}}, 16, gun); k.tube(curve({{0.0f, 1.060f, -0.250f}, {0.02f, 1.095f, -0.32f}, {0.03f, 1.070f, -0.42f}}, 0.03f), 0.0036f, 5, boot);
  // (before: folded sheet, that leads the wind past his knees)
  const int p0 = k.mark();
  k.hidden = {8};
  k.solid({{0.118f, 0.990f, -0.462f}, {0.136f, 0.992f, -0.205f}, {0.112f, 0.930f, 0.025f}, {0.130f, 0.795f, -0.055f}, {0.138f, 0.618f, -0.262f}, {0.134f, 0.705f, -0.405f}, {0.176f, 0.892f, -0.340f}, {0.170f, 0.835f, -0.170f}},
          {{0, 1, 6}, {1, 7, 6}, {1, 2, 7}, {2, 3, 7}, {3, 6, 7}, {3, 4, 6}, {4, 5, 6}, {5, 0, 6}, {0, 1, 2, 3, 4, 5}}, 0.004f, body, 1.1f, 0.010f, false);
  k.mirror(p0);
  // (behind: a plate at either side with its number)
  for (float s : {1.0f, -1.0f}) {
    std::vector<vec3> l;
    for (vec3 q : {vec3(-0.110f, 0.875f, 0.03f), vec3(-0.170f, 0.610f, 0.05f), vec3(-0.340f, 0.660f, 0.06f), vec3(-0.560f, 0.875f, 0.03f)}) l.push_back({q.x * s, q.y, q.z});
    k.sheet({s * 0.128f, 0, 0}, normalize(vec3(0.03f, 0, -s)), normalize(vec3(-0.06f * s, 1, 0)), rounded(l, 4), -0.004f, 0.003f, 0.003f, body, body, frame, 1.1f, 0.012f);
  }
  drawn.mark("n14", {0.1335f, 0.825f, 0.395f}, {0, 0, -1}, {0, -1, 0}, 0.46f, vec3(0.018f), 0.5f); drawn.mark("n14", {-0.1335f, 0.825f, 0.215f}, {0, 0, 1}, {0, -1, 0}, 0.46f, vec3(0.018f), 0.5f);
  // ---- a long seat, the guard behind it with a lamp, a rack
  lump({{{-0.13f, 0.055f}, {0.02f, 0.088f}, {0.24f, 0.118f}, {0.50f, 0.128f}, {0.76f, 0.105f}}}, {{{-0.13f, 0.985f}, {0.02f, 0.965f}, {0.22f, 0.935f}, {0.38f, 0.940f}, {0.46f, 0.975f}, {0.76f, 0.985f}}}, {{{-0.13f, 0.930f}, {0.02f, 0.875f}, {0.30f, 0.865f}, {0.76f, 0.890f}}}, -0.13f, 0.76f, 0.56f, seat, 20, 22);
  guard({{0, 0.862f, 0.440f}, {0, 0.880f, 0.660f}, {0, 0.915f, 0.860f}, {0, 0.930f, 1.000f}}, {0.095f, 0.100f, 0.088f, 0.052f}, 0.40f, body);
  k.boxOf({-0.034f, 0.862f, 0.905f}, {0.034f, 0.915f, 0.960f}, 0.008f, gun); lamp(k, {0, 0.888f, 0.968f}, {0, -0.05f, 1}, 0.024f, 2, gun, lampGlass({0.62f, 0.02f, 0.012f}), 0.5f);
  k.tube(bent({{-0.095f, 0.900f, 0.700f}, {-0.095f, 0.992f, 0.760f}, {-0.095f, 1.000f, 0.955f}, {0.095f, 1.000f, 0.955f}, {0.095f, 0.992f, 0.760f}, {0.095f, 0.900f, 0.700f}}, 0.04f), 0.0075f, 7, gun); for (float z : {0.82f, 0.89f}) k.rod({-0.095f, 0.998f, z}, {0.095f, 0.998f, z}, 0.0055f, 6, gun);
  roll(k, {-0.17f, 1.052f, 0.865f}, {0.17f, 1.052f, 0.865f}, 0.052f, cloth({0.110f, 0.100f, 0.062f}, 318), 7);
  // ---------------------------------------------------------------- the arm its rear wheel is held by: it swings about its pin
  k.bone = CB_GEAR;
  const vec3 pin = BIKE_PIN;
  k.rod(pin - vec3(0.105f, 0, 0), pin + vec3(0.105f, 0, 0), 0.020f, 10, alu);
  for (float s : {-1.0f, 1.0f}) {
    const vec3 a = pin + vec3(s * 0.092f, 0, 0.0f), b = B + vec3(s * 0.092f, 0, 0.045f), m = (a + b) * 0.5f;
    k.box(m, {0.0125f, 0.024f, dist(a, b) / 2}, 0.006f, alu, axisAngle({1, 0, 0}, std::atan2(a.y - b.y, b.z - a.z))); k.lathe(B + vec3(s * 0.104f, 0, 0), {s, 0, 0}, {{0, 0.017f}, {0.010f, 0.017f}, {0.013f, 0.012f}, {0.013f, 0}}, 6, steel);
  }
  k.rod({-0.09f, 0.385f, 0.265f}, {0.09f, 0.385f, 0.265f}, 0.017f, 9, alu); k.rod(B - vec3(0.105f, 0, 0), B + vec3(0.105f, 0, 0), 0.0105f, 9, steel); k.box(B + vec3(0.070f, -0.005f, -0.112f), {0.020f, 0.022f, 0.036f}, 0.006f, gun);
  // (the chain: over and under)
  const Paint chain = [](const Dot& d) { Look l = plain({0.070f, 0.062f, 0.050f}, 0.5f, 319, 1.2f, 1.2f)(d); const float q = std::fmod(d.p.z / 0.0159f + 40, 1.0f) - 0.5f; l.h = 1.8f * std::sqrt(std::max(0.0f, 0.2f - q * q)); if (std::fabs(q) > 0.42f) l.c = l.c * 0.25f; return l; };
  for (float e : {-1.0f, 1.0f}) { const vec3 a{-0.072f, 0.400f + e * 0.032f, 0.050f}, b{-0.072f, B.y + e * 0.101f, B.z}, m = (a + b) * 0.5f; k.box(m, {0.0060f, 0.0072f, dist(a, b) / 2}, 0.001f, chain, axisAngle({1, 0, 0}, std::atan2(a.y - b.y, b.z - a.z)), 1.4f); }
  // ---- what holds it up: a spring round a damper
  k.bone = CB_HULL;
  {
    const vec3 a{0, 0.440f, 0.290f}, b{0, 0.800f, 0.165f}, d = normalize(b - a), x{1, 0, 0}, y = cross(d, x);
    k.rod(a, b, 0.0125f, 9, steel); k.lathe(mix(a, b, 0.62f), d, {{0, 0.012f}, {0, 0.026f}, {0.13f, 0.026f}, {0.13f, 0.012f}}, 12, gun);
    std::vector<vec3> l;
    for (int i = 0; i <= 78; i++) { const float t = i / 78.0f, w = t * TAU * 6.5f; l.push_back(mix(a, b, 0.10f + 0.68f * t) + (x * std::cos(w) + y * std::sin(w)) * 0.034f); }
    k.tube(l, 0.0062f, 5, plain({0.30f, 0.045f, 0.030f}, 0.45f, 320, 1.0f, 1.1f));
  }
  // ---- the prop it stands on, while nobody rides it: down here
  k.bone = CB_FLAP;
  k.tube(bent({BIKE_PROP, {-0.215f, 0.060f, 0.120f}, {-0.232f, 0.026f, 0.122f}}, 0.02f), 0.0095f, 7, frame); k.box({-0.238f, 0.022f, 0.122f}, {0.024f, 0.004f, 0.030f}, 0.002f, frame, axisAngle({0, 0, 1}, 0.17f));
  k.bone = CB_HULL;
}

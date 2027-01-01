// The army's wide car: a flat sloping bonnet, two panes before the driver, four doors with ribs across them, a back that falls away; on its roof a ring with a heavy gun in plates.
#include "craftkit.h"

static void wheelsOf(Make& k, const CraftDef& D) {
  const Paint tyre = rubber(221, 1.0f), hub = coat({.seed = 222, .worn = 1.0f, .dirt = 1.2f, .mud = 1.4f}), steel = gunSteel(223);
  const vec3 c = D.wheel[1];
  const float R = D.r;
  k.bone = CB_WHEEL + 1;
  const int a = k.mark();
  const vec3 o = c - vec3(0.150f, 0, 0), x{1, 0, 0};
  // ---- the tyre: its flanks with ribs and what is moulded on them, between the lugs a groove that runs to and fro
  k.lathe(o, x, {{0.022f, R * 0.585f}, {0.004f, R * 0.64f}, {0, R * 0.74f}, {0.004f, R * 0.86f}, {0.018f, R * 0.925f}, {0.040f, R - 0.024f}, {0.260f, R - 0.024f}, {0.282f, R * 0.925f}, {0.296f, R * 0.86f}, {0.300f, R * 0.74f}, {0.296f, R * 0.64f}, {0.278f, R * 0.585f}}, 36,
          [tyre, c, R](const Dot& d) {
            Look l = tyre(d);
            const float r = std::hypot(d.p.y - c.y, d.p.z - c.z), t = std::atan2(d.p.y - c.y, d.p.z - c.z);
            if (r < R * 0.84f && std::fabs(d.p.x - c.x) > 0.13f) { const float q = std::fmod((r - R * 0.6f) / 0.013f + 40, 1.0f); l.h += q < 0.35f && (r < R * 0.68f || r > R * 0.80f) ? 1.0f : 0; const float w = std::fmod(t / TAU * 9 + 9, 1.0f); if (r > R * 0.70f && r < R * 0.775f && w < 0.5f && std::fmod(w * 26, 1.0f) < 0.62f) l.h += 1.3f; }
            return l;
          }, 1.0f);
  // (its lugs: two rows, one set off against the other, each reaching a little down its flank)
  k.lods = 1; k.hard = true;
  const int b = k.mark();
  constexpr int N = 23;
  const float w = TAU * R / N;
  k.hidden = {5, 6};
  k.solid({{0.010f, -0.026f, -w * 0.36f}, {0.120f, -0.026f, -w * 0.42f}, {0.151f, -0.060f, -w * 0.34f}, {0.010f, -0.026f, w * 0.30f}, {0.120f, -0.026f, w * 0.42f}, {0.151f, -0.060f, w * 0.34f}, {0.016f, 0.002f, -w * 0.31f}, {0.118f, 0.002f, -w * 0.37f}, {0.016f, 0.002f, w * 0.25f}, {0.118f, 0.002f, w * 0.37f}},
          {{6, 7, 9, 8}, {0, 3, 8, 6}, {0, 1, 2, 7, 6}, {3, 4, 5, 9, 8}, {2, 5, 9, 7}, {0, 1, 4, 3}, {1, 2, 5, 4}}, 0, tyre, 1.2f, 0, false);
  k.hard = false;
  const int b1 = k.mark();
  // (made about the origin with its top up: put round the tyre, once for either row)
  const std::vector<Part> one(k.parts.begin() + b, k.parts.begin() + b1);
  for (int row = 0; row < 2; row++) for (int i = 0; i < N; i++) {
    const float t = TAU * (i + (row ? 0.5f : 0.0f)) / N;
    const mat4 m = translation(c) * trs({}, axisAngle({1, 0, 0}, t)) * translation({0, R, 0}) * (row ? scaling({-1, 1, 1}) : mat4()) * mat4();
    if (!row && !i) { for (int q = b; q < b1; q++) for (auto& v : k.parts[(size_t)q].v) v.p = point(m, v.p), v.n = normalize(dirOf(m, v.n)); continue; }
    for (int q = b; q < b1; q++) {
      Part p = one[(size_t)(q - b)];
      p.as = q; p.paint = {};
      for (auto& v : p.v) v.p = point(m, v.p), v.n = normalize(dirOf(m, v.n));
      if (row) for (size_t e = 0; e + 2 < p.i.size(); e += 3) std::swap(p.i[e + 1], p.i[e + 2]);
      k.parts.push_back(std::move(p));
    }
  }
  k.lods = 255;
  // ---- the rim: deep, its two halves bolted together, what lets air in and out in its middle
  k.lathe(o, x, {{0.02f, 0}, {0.02f, R * 0.56f}, {0.045f, R * 0.59f}, {0.262f, R * 0.59f}, {0.278f, R * 0.575f}, {0.280f, R * 0.535f}, {0.246f, R * 0.52f}, {0.206f, R * 0.49f}, {0.186f, R * 0.40f}, {0.196f, R * 0.33f}, {0.232f, R * 0.275f}, {0.240f, R * 0.18f}, {0.262f, R * 0.165f}, {0.270f, R * 0.13f}, {0.270f, 0}}, 30, hub, 1.0f);
  { std::vector<std::pair<vec3, vec3>> l; for (int i = 0; i < 8; i++) { const float t = TAU * i / 8 + 0.2f; l.push_back({o + vec3(0.190f, std::sin(t) * R * 0.365f, std::cos(t) * R * 0.365f), {1, 0, 0}}); } k.bolts(l, 0.0125f, steel); }
  { std::vector<std::pair<vec3, vec3>> l; for (int i = 0; i < 12; i++) { const float t = TAU * i / 12; l.push_back({o + vec3(0.262f, std::sin(t) * R * 0.545f, std::cos(t) * R * 0.545f), {1, 0, 0}}); } k.bolts(l, 0.0085f, steel); }
  k.tube(bent({o + vec3(0.268f, 0.01f, 0), o + vec3(0.268f, R * 0.30f, 0.02f), o + vec3(0.205f, R * 0.42f, 0.03f)}, 0.03f), 0.006f, 5, steel);
  const int e = k.mark();
  k.again(a, e, translation(D.wheel[3] - c), CB_WHEEL + 3);
  k.again(a, e, translation(D.wheel[0] + vec3(c.x, 0, 0) * 0 - vec3(-c.x, c.y, c.z)) * scaling({-1, 1, 1}), CB_WHEEL + 0);
  k.again(a, e, translation(D.wheel[2] - vec3(-c.x, c.y, c.z)) * scaling({-1, 1, 1}), CB_WHEEL + 2);
  k.bone = CB_HULL;
}

void makeJeep(Make& k) {
  const CraftDef& D = CRAFTS[CK_JEEP];
  const Paint body = coat({.seed = 201, .worn = 0.85f, .dirt = 1.05f, .mud = 1.0f}), small = coat({.seed = 202, .worn = 1.15f, .dirt = 1.0f, .mud = 0.9f}), rough = coat({.seed = 203, .worn = 0.9f, .dirt = 1.1f, .mud = 0.8f, .grit = 0.8f});
  const Paint in = plain({0.105f, 0.104f, 0.078f}, 0.82f, 204, 0.8f, 0.9f, true), under = plain({0.030f, 0.029f, 0.026f}, 0.92f, 205, 0.4f, 1.6f), gun = gunSteel(206), dark = black(), seat = cloth({0.060f, 0.063f, 0.044f}, 207, 0.8f), pipe = plain({0.050f, 0.048f, 0.045f}, 0.75f, 208, 1.0f, 1.3f);
  k.bone = CB_HULL;
  // ---------------------------------------------------------------- the bonnet: flat in the middle, falling away to either side and to the front
  k.solid({{0.54f, 1.100f, -2.262f}, {0.62f, 1.335f, -0.905f}, {1.070f, 1.000f, -2.235f}, {1.070f, 1.232f, -0.905f}, {0.54f, 1.050f, -2.235f}, {0.62f, 1.285f, -0.905f}, {1.040f, 0.958f, -2.215f}, {1.040f, 1.190f, -0.905f}},
          {{0, 1, ~1, ~0}, {0, 1, 3, 2}, {2, 3, 7, 6}, {0, 2, 6, 4}, {0, ~0, ~4, 4}, {1, 3, 7, 5}, {1, ~1, ~5, 5}, {4, 5, ~5, ~4}, {4, 5, 7, 6}}, 0.012f, [&](int f) { return f >= 7 ? under : rough; }, 1.0f, 0.03f);
  auto top = [](float z, float x = 0) { const float t = (z + 2.262f) / 1.357f, y = mixf(1.100f, 1.335f, t), e = mixf(0.54f, 0.62f, t); return x <= e ? y : y - (x - e) * mixf(0.100f / 0.53f, 0.103f / 0.45f, t); };
  auto on = [&](float x, float z) { return vec3(x, top(z, std::fabs(x)), z); };
  drawn.gap(on(0.54f, -2.20f), on(-0.54f, -2.20f), false); drawn.gap(on(0.54f, -2.20f), on(1.0f, -2.19f)); drawn.gap(on(1.0f, -2.19f), on(1.0f, -0.93f)); drawn.screws(on(0.10f, -0.95f), on(0.96f, -0.95f));
  // (the grille on top: what is hot goes out there. Slats in a frame, all of them leaning)
  {
    const float z0 = -1.72f, z1 = -1.24f, w = 0.36f;
    const quat q = axisAngle({1, 0, 0}, -std::atan2(0.235f, 1.357f));
    const vec3 m = on(0, (z0 + z1) / 2);
    k.box(m + rotate(q, vec3(0, 0.002f, 0)), {w, 0.006f, (z1 - z0) / 2}, 0.002f, dark, q);
    for (float s : {-1.0f, 1.0f}) { k.box(m + rotate(q, vec3(s * w, 0.013f, 0)), {0.018f, 0.016f, (z1 - z0) / 2 + 0.018f}, 0.004f, small, q); k.box(m + rotate(q, vec3(0, 0.013f, s * (z1 - z0) / 2)), {w, 0.016f, 0.018f}, 0.004f, small, q); }
    k.box(m + rotate(q, vec3(0, 0.013f, 0)), {0.012f, 0.014f, (z1 - z0) / 2}, 0.003f, small, q);
    const int a = k.mark();
    k.box(m + rotate(q, vec3(0, 0.014f, -(z1 - z0) / 2 + 0.035f)), {w - 0.016f, 0.0035f, 0.021f}, 0.001f, small, q * axisAngle({1, 0, 0}, 0.62f));
    const int b = k.mark();
    for (int i = 1; i < 10; i++) k.again(a, b, translation(rotate(q, vec3(0, 0, i * 0.0455f))));
  }
  // (two eyes to lift it by, straps that hold it down, a hinge at the front)
  for (float x : {-0.46f, 0.46f}) k.tube(bent({on(x, -1.02f) + vec3(0, -0.01f, 0), on(x, -1.02f) + vec3(0, 0.075f, 0.01f), on(x, -0.93f) + vec3(0, 0.075f, 0.01f), on(x, -0.93f) + vec3(0, -0.01f, 0)}, 0.035f), 0.012f, 7, small);
  for (float x : {-0.42f, 0.42f}) k.tube(bent({on(x, -2.10f) + vec3(0, -0.01f, 0), on(x, -2.10f) + vec3(0, 0.060f, 0.01f), on(x, -2.01f) + vec3(0, 0.060f, 0.01f), on(x, -2.01f) + vec3(0, -0.01f, 0)}, 0.030f), 0.011f, 7, small);
  const int st = k.mark();
  k.box({1.074f, 1.135f, -1.10f}, {0.010f, 0.060f, 0.018f}, 0.004f, rubber(209, 0.5f)); k.box({1.078f, 1.085f, -1.10f}, {0.012f, 0.014f, 0.024f}, 0.004f, gun); k.box({1.045f, 1.205f, -1.10f}, {0.028f, 0.010f, 0.020f}, 0.004f, gun, axisAngle({0, 0, 1}, -0.22f));
  k.mirror(st);
  // ---------------------------------------------------------------- the sides before the doors, with room for the wheel
  const int s0 = k.mark();
  side(k, {{-2.225f, 0.69f, 0.03f}, {-2.225f, 0.985f, 0}, {-0.905f, 1.215f, 0}, {-0.735f, 1.245f, 0}, {-0.735f, 0.62f, 0}, {-1.06f, 0.62f, 0.02f}, {-1.17f, 0.86f, 0.10f}, {-1.38f, 1.010f, 0.12f}, {-1.99f, 0.945f, 0.12f}, {-2.155f, 0.69f, 0.03f}}, 1.036f, 1.070f, 0.005f, body, body, under, 1.0f, 0.02f);
  // (its edge round the wheel is turned over)
  { std::vector<vec3> l; for (auto& q : rounded({{-1.06f, 0.625f, 0}, {-1.17f, 0.86f, 0.10f}, {-1.38f, 1.010f, 0.12f}, {-1.99f, 0.945f, 0.12f}, {-2.155f, 0.695f, 0}}, 4)) l.push_back({1.068f, q.y, q.x}); if (l.size() > 2) k.tube(l, 0.011f, 6, body); }
  drawn.gap({1.07f, 1.10f, -0.86f}, {1.07f, 0.66f, -0.86f}); drawn.screws({1.07f, 0.70f, -0.80f}, {1.07f, 1.20f, -0.80f});
  // (what one breathes out: slots in the side behind the wheel)
  for (int i = 0; i < 5; i++) k.box({1.073f, 0.84f + 0.045f * i, -0.955f - 0.010f * i}, {0.007f, 0.012f, 0.060f}, 0.003f, small, axisAngle({0, 0, 1}, 0.5f));
  // the wall behind the wheel
  k.boxOf({0.655f, 0.60f, -2.20f}, {0.675f, 1.02f, -0.90f}, 0, under, 0.5f); k.boxOf({0.665f, 0.60f, -1.00f}, {1.036f, 1.18f, -0.975f}, 0, under, 0.5f); k.boxOf({0.665f, 0.62f, -2.215f}, {1.036f, 0.95f, -2.195f}, 0, under, 0.5f);
  k.mirror(s0);
  // ---------------------------------------------------------------- its face
  const vec3 X{-1, 0, 0}, Y{0, 1, 0};
  auto front = [&](std::vector<vec2> l, float z0, float z1, float off, const Paint& p, float f = 1, float rim = 0.0f) { for (auto& q : l) q.x = -q.x; k.sheet({0, 0, 0}, X, Y, l, z0, z1, off, p, p, under, f, rim); };    // (x as it is; z: how far it stands out to the front)
  const int f0 = k.mark();
  front({{0.365f, 0.72f}, {1.070f, 0.72f}, {1.070f, 0.985f}, {0.54f, 1.088f}, {0.365f, 1.088f}}, 2.225f, 2.262f, 0.006f, body, 1, 0.02f);
  k.mirror(f0);
  front({{-0.366f, 1.040f}, {0.366f, 1.040f}, {0.366f, 1.088f}, {-0.366f, 1.088f}}, 2.225f, 2.262f, 0.005f, body); front({{-0.366f, 0.72f}, {0.366f, 0.72f}, {0.366f, 0.765f}, {-0.366f, 0.765f}}, 2.225f, 2.262f, 0.005f, body);
  {
    const int a = k.mark();
    front({{-0.360f, 0.76f}, {-0.324f, 0.76f}, {-0.324f, 1.045f}, {-0.360f, 1.045f}}, 2.215f, 2.270f, 0.007f, small);
    const int b = k.mark();
    for (int i = 1; i < 9; i++) k.again(a, b, translation({0.0855f * i, 0, 0}));
    k.sheet({0, 0, -2.150f}, X, Y, rect(-0.37f, 0.74f, 0.37f, 1.06f), -0.01f, 0, 0, [dark](const Dot& d) { Look l = dark(d); const float q = std::fmod(d.at.y / 0.009f, 1.0f); l.c = vec3(q < 0.4f ? 0.022f : 0.005f); l.h = q < 0.4f ? 1.0f : 0; return l; }, dark, {}, 0.8f);
  }
  const int l0 = k.mark();
  // (a lamp in a frame, the one that blinks further out, a small one under it)
  for (float g : {-1.0f, 1.0f}) { k.boxOf({0.60f + g * 0.120f - 0.012f, 0.775f, -2.292f}, {0.60f + g * 0.120f + 0.012f, 1.022f, -2.255f}, 0.005f, small); k.boxOf({0.482f, 0.899f + g * 0.120f - 0.012f, -2.292f}, {0.718f, 0.899f + g * 0.120f + 0.012f, -2.255f}, 0.005f, small); }
  k.sheet({0, 0, -2.262f}, X, Y, rect(-0.71f, 0.785f, -0.49f, 1.015f), 0, 0.002f, 0, plain({0.020f, 0.020f, 0.019f}, 0.6f, 210), {}, {}, 1.0f);
  lamp(k, {0.60f, 0.899f, -2.288f}, {0, 0, -1}, 0.090f, 1, bareSteel(211, {0.40f, 0.40f, 0.40f}, 0.25f), lampGlass({0.80f, 0.80f, 0.76f}), 0.5f);
  lamp(k, {0.870f, 0.928f, -2.285f}, {0, 0, -1}, 0.044f, 0, small, lampGlass({0.78f, 0.28f, 0.02f}), 0.7f); lamp(k, {0.870f, 0.812f, -2.278f}, {0, 0, -1}, 0.030f, 0, small, lampGlass({0.50f, 0.50f, 0.46f}), 0.7f);
  k.mirror(l0);
  // ---- its bumper: a channel with three holes through it, two shackles to pull it out by
  k.solid({{0.66f, 0.545f, -2.370f}, {0.82f, 0.545f, -2.325f}, {0.82f, 0.700f, -2.325f}, {0.66f, 0.700f, -2.370f}, {0.82f, 0.545f, -2.262f}, {0.82f, 0.700f, -2.262f}}, {{0, 3, ~3, ~0}, {0, 1, 2, 3}, {1, 4, 5, 2}, {4, 5, ~5, ~4}, {3, 2, 5, ~5, ~2, ~3}, {0, 1, 4, ~4, ~1, ~0}}, 0.010f, small, 1, 0.016f);
  for (float x : {-0.115f, 0.0f, 0.115f}) { k.lathe({x, 0.622f, -2.3705f}, {0, 0, -1}, {{0, 0.047f}, {0.004f, 0.045f}, {0.004f, 0.037f}, {-0.004f, 0.035f}}, 16, small, 1.1f); k.lathe({x, 0.622f, -2.3702f}, {0, 0, -1}, {{0, 0.036f}, {0, 0}}, 14, dark); }
  for (float x : {-0.52f, 0.52f}) { k.box({x, 0.622f, -2.385f}, {0.018f, 0.040f, 0.030f}, 0.005f, gun); k.tube(bent({{x - 0.045f, 0.622f, -2.395f}, {x - 0.045f, 0.560f, -2.420f}, {x + 0.045f, 0.560f, -2.420f}, {x + 0.045f, 0.622f, -2.395f}}, 0.045f), 0.013f, 7, gun); k.rod({x - 0.060f, 0.622f, -2.395f}, {x + 0.060f, 0.622f, -2.395f}, 0.013f, 7, gun); }
  // (bars before the lamps)
  for (float y : {0.80f, 1.075f}) k.tube(bent({{-0.80f, y, -2.300f}, {-0.76f, y, -2.395f}, {0.76f, y, -2.395f}, {0.80f, y, -2.300f}}, 0.05f), 0.0165f, 8, gun);
  for (float x : {-0.745f, -0.415f, 0.415f, 0.745f}) k.tube(bent({{x, 0.69f, -2.335f}, {x, 0.76f, -2.395f}, {x, 1.10f, -2.395f}, {x, 1.135f, -2.36f}}, 0.04f), 0.0165f, 8, gun);
  // ---------------------------------------------------------------- the wall before the driver, and the two panes over it
  k.solid({{1.070f, 0.62f, -0.905f}, {1.070f, 1.232f, -0.905f}, {0.985f, 1.340f, -0.905f}, {1.070f, 0.62f, -0.735f}, {1.070f, 1.260f, -0.735f}, {0.985f, 1.350f, -0.800f}}, {{0, 1, 2, ~2, ~1, ~0}, {3, 4, 5, ~5, ~4, ~3}, {2, 5, ~5, ~2}, {1, 2, 5, 4}, {0, 1, 4, 3}, {0, 3, ~3, ~0}}, 0.010f, body, 0.8f, 0.02f);
  const vec3 W0{0, 1.335f, -0.885f}, W1{0, 1.808f, -0.650f}, V = normalize(W1 - W0), N = normalize(cross(X, V));
  const float H = length(W1 - W0);
  auto shield = [&](std::vector<vec2> l, float z0, float z1, float off, const Paint& p) { for (auto& q : l) q.x = -q.x; k.sheet(W0, X, V, l, z0, z1, off, p, p, in, 1); };
  shield({{-0.990f, -0.02f}, {0.990f, -0.02f}, {0.983f, 0.045f}, {-0.983f, 0.045f}}, -0.040f, 0, 0.006f, small); shield({{-0.915f, H - 0.062f}, {0.915f, H - 0.062f}, {0.905f, H}, {-0.905f, H}}, -0.040f, 0, 0.006f, small);
  shield({{-0.024f, 0.045f}, {0.024f, 0.045f}, {0.024f, H - 0.062f}, {-0.024f, H - 0.062f}}, -0.040f, 0.004f, 0.006f, small);
  const int p0 = k.mark();
  shield({{0.925f, 0.045f}, {0.983f, 0.045f}, {0.915f, H - 0.062f}, {0.857f, H - 0.062f}}, -0.040f, 0, 0.006f, small);
  auto wp = [&](float x, float v, float out) { return W0 + vec3(x, 0, 0) + V * v + N * out; };
  pane(k, {wp(0.024f, 0.045f, -0.018f), wp(0.925f, 0.045f, -0.018f), wp(0.857f, H - 0.062f, -0.018f), wp(0.024f, H - 0.062f, -0.018f)}, N);
  k.mirror(p0);
  for (float g : {-1.0f, 1.0f}) { k.lathe(wp(g * 0.36f - 0.10f, H - 0.030f, 0), N, {{0, 0.022f}, {0.028f, 0.020f}, {0.030f, 0}}, 10, gun); k.rod(wp(g * 0.36f - 0.10f, H - 0.030f, 0.022f), wp(g * 0.36f + 0.09f, 0.20f, 0.012f), 0.0065f, 5, gun); k.rod(wp(g * 0.36f + 0.03f, 0.31f, 0.006f), wp(g * 0.36f + 0.15f, 0.08f, 0.006f), 0.0060f, 5, rubber(212, 0.2f)); }
  // ---------------------------------------------------------------- the doors: ribs across them, what one opens them by
  const int d0 = k.mark();
  side(k, {{-0.735f, 0.62f, 0}, {-0.735f, 1.362f, 0}, {1.020f, 1.362f, 0}, {1.020f, 0.62f, 0}}, 1.036f, 1.070f, 0.005f, body, body, in, 1.0f, 0.02f);
  drawn.loop({{1.07f, 0.675f, -0.675f}, {1.07f, 1.345f, -0.675f}, {1.07f, 1.345f, 0.155f}, {1.07f, 0.675f, 0.155f}}); drawn.loop({{1.07f, 0.675f, 0.205f}, {1.07f, 1.345f, 0.205f}, {1.07f, 1.345f, 0.985f}, {1.07f, 0.900f, 0.985f}, {1.07f, 0.675f, 0.890f}});
  for (auto [z0, z1] : {std::pair{-0.590f, 0.070f}, {0.285f, 0.905f}}) {
    const float y0 = 0.755f, y1 = 1.225f, zm = (z0 + z1) / 2, ym = (y0 + y1) / 2, l = std::hypot(z1 - z0, y1 - y0) / 2, a = std::atan2(y1 - y0, z1 - z0);
    for (float g : {-1.0f, 1.0f}) k.box({1.074f, ym, zm}, {0.0085f, 0.021f, l}, 0.007f, body, axisAngle({1, 0, 0}, a * g));
    k.box({1.073f, 1.290f, zm}, {0.0075f, 0.014f, (z1 - z0) / 2 + 0.03f}, 0.006f, body);
    k.box({1.076f, 1.155f, z1 + 0.032f}, {0.014f, 0.030f, 0.040f}, 0.006f, gun); k.box({1.090f, 1.155f, z1 + 0.020f}, {0.007f, 0.011f, 0.044f}, 0.004f, gun);
    for (float y : {0.80f, 1.24f}) { k.rod({1.079f, y - 0.050f, z0 - 0.080f}, {1.079f, y + 0.050f, z0 - 0.080f}, 0.0125f, 7, small); k.box({1.073f, y, z0 - 0.045f}, {0.006f, 0.034f, 0.035f}, 0.003f, small); }
  }
  // (whose side it is on: a chevron. Nothing that is to be read: both flanks are painted with the same sheet)
  drawn.mark("chevron", {1.07f, 1.170f, 0.800f}, {0, 0, -1}, {0, -1, 0}, 1.0f, vec3(0.016f), 0.45f);
  drawn.mark("chevron", {-1.07f, 1.170f, 0.390f}, {0, 0, 1}, {0, -1, 0}, 1.0f, vec3(0.016f), 0.45f);
  // ---- their windows: they lean in to the roof
  const vec3 E{1.066f, 1.360f, 0}, U = normalize(vec3(-0.142f, 0.450f, 0)), A{0, 0, -1};
  const float h = 0.472f;
  auto upper = [&](std::vector<vec2> l, float z0, float z1, float off) { for (auto& q : l) q.x = -q.x; k.sheet(E, A, U, l, z0, z1, off, body, body, in, 1); };       // (z and how far up)
  const vec3 out = normalize(cross(A, U));
  auto up = [&](float z, float v) { return E + U * v + vec3(0, 0, z) + out * -0.020f; };
  upper({{-0.865f, 0}, {1.020f, 0}, {1.020f, 0.046f}, {-0.842f, 0.046f}}, -0.036f, 0, 0.005f); upper({{-0.655f, h - 0.056f}, {1.020f, h - 0.056f}, {1.020f, h}, {-0.627f, h}}, -0.036f, 0, 0.005f);
  upper({{-0.842f, 0.046f}, {-0.745f, 0.046f}, {-0.560f, h - 0.056f}, {-0.655f, h - 0.056f}}, -0.036f, 0, 0.005f); upper({{0.120f, 0.046f}, {0.240f, 0.046f}, {0.240f, h - 0.056f}, {0.120f, h - 0.056f}}, -0.036f, 0, 0.005f); upper({{0.930f, 0.046f}, {1.020f, 0.046f}, {1.020f, h - 0.056f}, {0.930f, h - 0.056f}}, -0.036f, 0, 0.005f);
  pane(k, {up(-0.745f, 0.046f), up(0.120f, 0.046f), up(0.120f, h - 0.056f), up(-0.560f, h - 0.056f)}, out); pane(k, {up(0.240f, 0.046f), up(0.930f, 0.046f), up(0.930f, h - 0.056f), up(0.240f, h - 0.056f)}, out);
  { const vec3 a = E + vec3(0, 0, 0.180f), b = a + U * (h - 0.02f); drawn.gap(a, b); }
  // (a frame round each)
  for (auto l : {std::vector<vec2>{{-0.735f, 0.055f}, {0.110f, 0.055f}, {0.110f, h - 0.066f}, {-0.553f, h - 0.066f}}, std::vector<vec2>{{0.250f, 0.055f}, {0.920f, 0.055f}, {0.920f, h - 0.066f}, {0.250f, h - 0.066f}}}) { std::vector<vec3> q; for (int i = 0; i <= 4; i++) q.push_back(E + U * l[(size_t)i % 4].y + vec3(0, 0, l[(size_t)i % 4].x) + out * -0.008f); for (int i = 0; i < 4; i++) k.rod(q[(size_t)i], q[(size_t)i + 1], 0.009f, 5, rubber(213, 0.3f)); }
  // ---- a mirror on two arms
  k.tube(bent({{1.05f, 1.42f, -0.72f}, {1.21f, 1.45f, -0.76f}, {1.24f, 1.48f, -0.76f}}, 0.03f), 0.010f, 6, gun); k.tube(bent({{1.00f, 1.66f, -0.66f}, {1.20f, 1.68f, -0.75f}, {1.24f, 1.65f, -0.76f}}, 0.03f), 0.010f, 6, gun);
  k.box({1.25f, 1.565f, -0.765f}, {0.095f, 0.135f, 0.018f}, 0.012f, small, axisAngle({0, 1, 0}, 0.22f)); k.box({1.253f, 1.565f, -0.7455f}, {0.082f, 0.120f, 0.003f}, 0.002f, darkGlass({0.16f, 0.17f, 0.18f}), axisAngle({0, 1, 0}, 0.22f));
  k.mirror(d0);
  // ---------------------------------------------------------------- the roof
  k.solid({{0.855f, 1.858f, -0.600f}, {0.855f, 1.858f, 1.000f}, {0.932f, 1.800f, -0.645f}, {0.932f, 1.800f, 1.015f}, {0.900f, 1.778f, -0.630f}, {0.900f, 1.778f, 1.000f}}, {{0, 1, ~1, ~0}, {0, 1, 3, 2}, {2, 3, 5, 4}, {0, 2, 4, ~4, ~2, ~0}, {1, 3, 5, ~5, ~3, ~1}, {4, 5, ~5, ~4}}, 0.010f, [&](int f) { return f == 5 ? in : rough; }, 1.0f, 0.03f);
  for (float x : {0.62f, 0.76f}) for (float g : {-1.0f, 1.0f}) k.boxOf({g * x - 0.016f, 1.852f, -0.52f}, {g * x + 0.016f, 1.868f, 0.93f}, 0.007f, rough);
  drawn.rivets({0.83f, 1.858f, -0.55f}, {0.83f, 1.858f, 0.95f}); drawn.screws({0.05f, 1.858f, -0.57f}, {0.82f, 1.858f, -0.57f});
  // ---------------------------------------------------------------- its back: it falls away from the roof to the tail
  k.solid({{0.880f, 1.848f, 0.995f}, {1.070f, 1.362f, 1.005f}, {0.955f, 1.500f, 2.210f}, {1.070f, 1.362f, 2.300f}, {0.955f, 1.400f, 2.310f}}, {{0, 2, ~2, ~0}, {0, 1, 3, 4, 2}, {2, 4, ~4, ~2}, {4, 3, ~3, ~4}, {1, 3, ~3, ~1}, {0, 1, ~1, ~0}}, 0.014f, [&](int f) { return f == 0 ? rough : f >= 4 ? in : body; }, 1.0f, 0.03f);
  auto back = [](float x, float t) { return vec3(x, mixf(1.848f, 1.500f, t), mixf(0.995f, 2.210f, t)); };
  drawn.gap(back(-0.78f, 0.08f), back(0.78f, 0.08f), false); drawn.gap(back(0.78f, 0.08f), back(0.84f, 0.96f)); drawn.gap(back(-0.84f, 0.96f), back(0.84f, 0.96f), false); drawn.rivets(back(0.83f, 0.06f), back(0.90f, 0.97f));
  for (float x : {-0.36f, 0.0f, 0.36f}) { const vec3 a = back(x, 0.14f), b = back(x, 0.90f), m = (a + b) * 0.5f; k.box(m + vec3(0, 0.004f, 0.001f), {0.020f, 0.007f, length(b - a) / 2}, 0.006f, rough, axisAngle({1, 0, 0}, std::atan2(1.848f - 1.500f, 2.210f - 0.995f))); }
  for (float x : {-0.62f, 0.62f}) { k.box(back(x, 0.10f) + vec3(0, 0.012f, 0), {0.050f, 0.012f, 0.035f}, 0.005f, small, axisAngle({1, 0, 0}, 0.28f)); handle(k, back(x - 0.06f, 0.84f), back(x + 0.06f, 0.84f), normalize(vec3(0, 1, 0.29f)), 0.035f, 0.008f, gun); }
  const int r0 = k.mark();
  side(k, {{1.020f, 1.362f, 0}, {2.300f, 1.362f, 0}, {2.300f, 0.735f, 0.03f}, {2.150f, 0.735f, 0.03f}, {2.010f, 0.900f, 0.10f}, {1.800f, 1.040f, 0.12f}, {1.290f, 1.040f, 0.12f}, {1.105f, 0.840f, 0.10f}, {1.020f, 0.62f, 0}}, 1.036f, 1.070f, 0.005f, body, body, under, 1.0f, 0.02f);
  { std::vector<vec3> l; for (auto& q : rounded({{2.150f, 0.740f, 0}, {2.010f, 0.900f, 0.10f}, {1.800f, 1.040f, 0.12f}, {1.290f, 1.040f, 0.12f}, {1.105f, 0.840f, 0.10f}, {1.020f, 0.625f, 0}}, 4)) l.push_back({1.068f, q.y, q.x}); if (l.size() > 2) k.tube(l, 0.011f, 6, body); }
  drawn.gap({1.07f, 1.300f, 1.10f}, {1.07f, 1.300f, 2.27f}); drawn.rivets({1.07f, 1.275f, 1.10f}, {1.07f, 1.275f, 2.27f});
 
  k.lathe({1.066f, 1.160f, 2.140f}, {1, 0, 0}, {{0, 0.066f}, {0.010f, 0.064f}, {0.012f, 0.046f}, {0.026f, 0.044f}, {0.028f, 0}}, 18, small, 1.1f);
  k.boxOf({0.655f, 0.60f, 1.04f}, {0.675f, 1.10f, 2.22f}, 0, under, 0.5f); k.boxOf({0.665f, 0.62f, 1.022f}, {1.036f, 1.12f, 1.042f}, 0, under, 0.5f); k.boxOf({0.665f, 0.72f, 2.200f}, {1.036f, 1.05f, 2.220f}, 0, under, 0.5f); k.boxOf({0.665f, 1.085f, 1.03f}, {1.036f, 1.10f, 2.21f}, 0, under, 0.5f);
  k.mirror(r0);
  // ---- the tail: a flap, lamps, two horns to push by, a hook
  k.sheet({0, 0, 2.300f}, {1, 0, 0}, Y, rect(-1.070f, 0.735f, 1.070f, 1.390f, 0.02f, 2), -0.030f, 0.012f, 0.006f, body, body, under, 1.0f, 0.02f);
  drawn.loop({{-0.72f, 0.80f, 2.312f}, {0.72f, 0.80f, 2.312f}, {0.72f, 1.33f, 2.312f}, {-0.72f, 1.33f, 2.312f}}, false);
  for (float g : {-1.0f, 1.0f}) k.box({0, 1.065f, 2.314f}, {0.69f, 0.018f, 0.010f}, 0.007f, body, axisAngle({0, 0, 1}, g * 0.315f)); // (its ribs)
  for (float x : {-0.50f, 0.50f}) { k.rod({x - 0.06f, 0.790f, 2.322f}, {x + 0.06f, 0.790f, 2.322f}, 0.014f, 7, small); k.box({x, 1.335f, 2.318f}, {0.030f, 0.040f, 0.012f}, 0.005f, gun); }
  drawn.mark("n27", {-0.62f, 1.30f, 2.312f}, {1, 0, 0}, {0, -1, 0}, 0.30f, vec3(0.020f), 0.5f);
  const int t0 = k.mark();
  k.boxOf({0.815f, 1.045f, 2.300f}, {0.985f, 1.275f, 2.335f}, 0.010f, small); lamp(k, {0.900f, 1.215f, 2.342f}, {0, 0, 1}, 0.040f, 2, small, lampGlass({0.62f, 0.02f, 0.012f}), 0.5f); lamp(k, {0.900f, 1.105f, 2.342f}, {0, 0, 1}, 0.040f, 2, small, lampGlass({0.62f, 0.02f, 0.012f}), 0.5f);
  k.boxOf({0.60f, 0.555f, 2.270f}, {0.84f, 0.700f, 2.372f}, 0.012f, small); k.boxOf({0.985f, 0.80f, 2.308f}, {1.035f, 0.90f, 2.318f}, 0.004f, lampGlass({0.55f, 0.02f, 0.012f}));
  k.tube(bent({{0.95f, 0.66f, 2.28f}, {0.95f, 0.60f, 2.35f}, {0.86f, 0.60f, 2.35f}}, 0.03f), 0.012f, 6, gun);
  k.mirror(t0);
  k.box({0, 0.600f, 2.300f}, {0.085f, 0.060f, 0.045f}, 0.008f, gun); k.tube(bent({{0, 0.640f, 2.340f}, {0, 0.645f, 2.430f}, {0, 0.560f, 2.440f}, {0, 0.550f, 2.375f}}, 0.04f), 0.019f, 8, gun);
  // (what it drinks with it: a can on the tail)
  can(k, {0.30f, 0.790f, 2.420f}, 0, small); k.boxOf({0.10f, 0.768f, 2.325f}, {0.50f, 0.784f, 2.515f}, 0.004f, gun); for (float y : {0.93f, 1.10f}) k.tube(bent({{0.115f, y, 2.318f}, {0.115f, y, 2.512f}, {0.485f, y, 2.512f}, {0.485f, y, 2.318f}}, 0.02f, 2), 0.007f, 5, gun);
  aerial(k, {-0.98f, 1.375f, 2.06f}, 1.75f, {-0.05f, 0, 0.30f}, small);
  // ---- what it breathes through: a pipe up beside the pane, with a cap
  k.tube({{0.985f, 1.24f, -0.955f}, {0.985f, 1.50f, -0.955f}, {0.985f, 1.905f, -0.955f}}, 0.057f, 16, small); k.lathe({0.985f, 1.890f, -0.955f}, {0, 1, 0}, {{0, 0.060f}, {0.012f, 0.098f}, {0.030f, 0.106f}, {0.055f, 0.092f}, {0.070f, 0.050f}, {0.074f, 0}}, 20, small); k.lathe({0.985f, 1.225f, -0.955f}, {0, 1, 0}, {{0, 0.085f}, {0.030f, 0.080f}, {0.040f, 0.058f}}, 18, small);
  for (float y : {1.42f, 1.70f}) k.lathe({0.985f, y, -0.955f}, {0, 1, 0}, {{0, 0.058f}, {0, 0.062f}, {0.022f, 0.062f}, {0.022f, 0.058f}}, 16, gun);
  // ---------------------------------------------------------------- under it: two rails, what it is driven by, the arms its wheels hang on
  for (float x : {-0.40f, 0.40f}) k.boxOf({x - 0.05f, 0.475f, -2.26f}, {x + 0.05f, 0.60f, 2.27f}, 0, under, 0.5f);
  k.boxOf({-1.036f, 0.600f, -0.98f}, {1.036f, 0.650f, 1.03f}, 0, [in, under](const Dot& d) { return d.n.y > 0.5f ? in(d) : under(d); }, 0.6f); k.boxOf({-0.66f, 0.600f, 1.02f}, {0.66f, 0.640f, 2.27f}, 0, under, 0.4f); k.boxOf({-0.65f, 0.600f, -2.22f}, {0.65f, 0.625f, -0.98f}, 0, under, 0.4f);
  k.boxOf({-0.20f, 0.440f, -1.98f}, {0.20f, 0.60f, -1.12f}, 0.03f, under, 0.6f);
  for (float z : {-1.74f, 1.54f}) {
    k.lathe({-0.17f, 0.52f, z}, {1, 0, 0}, {{0, 0.06f}, {0.03f, 0.12f}, {0.31f, 0.12f}, {0.34f, 0.06f}}, 12, under, 0.6f);
    for (float g : {-1.0f, 1.0f}) { k.rod({g * 0.16f, 0.52f, z}, {g * 0.76f, 0.47f, z}, 0.028f, 8, under, 0.5f); for (float e : {-0.20f, 0.20f}) { k.rod({g * 0.42f, 0.49f, z + e}, {g * 0.76f, 0.40f, z}, 0.022f, 6, under, 0.5f); k.rod({g * 0.45f, 0.60f, z + e * 0.8f}, {g * 0.76f, 0.56f, z}, 0.018f, 6, under, 0.5f); } k.rod({g * 0.52f, 0.76f, z + 0.10f}, {g * 0.66f, 0.42f, z + 0.10f}, 0.040f, 8, under, 0.5f); }
  }
  k.rod({0, 0.52f, -1.15f}, {0, 0.53f, 1.44f}, 0.040f, 8, under, 0.4f);
  k.tube(bent({{0.30f, 0.50f, -1.10f}, {0.56f, 0.50f, -0.40f}, {0.56f, 0.50f, 1.90f}, {0.80f, 0.50f, 2.16f}, {0.80f, 0.50f, 2.33f}}, 0.15f), 0.036f, 9, pipe, 0.6f);
  // ---------------------------------------------------------------- inside: a hump between the seats as wide as they are, the seats, what the driver has before him
  k.solid({{0.255f, 0.650f, -0.735f}, {0.235f, 1.010f, -0.735f}, {0.255f, 0.650f, 0.150f}, {0.235f, 0.990f, 0.120f}}, {{1, 3, ~3, ~1}, {0, 1, 3, 2}, {2, 3, ~3, ~2}, {0, 1, ~1, ~0}, {0, 2, ~2, ~0}}, 0.020f, in, 0.8f, 0.02f);
  k.boxOf({-0.27f, 0.650f, 0.150f}, {0.27f, 0.752f, 1.02f}, 0.012f, [in](const Dot& d) { Look l = in(d); if (d.n.y > 0.5f) l.h += std::fmod(std::fabs(d.p.x + d.p.z) * 32, 1.0f) < 0.3f || std::fmod(std::fabs(d.p.x - d.p.z + 9) * 32, 1.0f) < 0.3f ? 1.6f : 0; return l; }, 0.8f);
  k.boxOf({-0.150f, 1.000f, -0.50f}, {0.150f, 1.120f, -0.16f}, 0.012f, plain({0.030f, 0.032f, 0.026f}, 0.6f, 214, 1.0f, 0.6f, true), 1.0f);
  const int c0 = k.mark();
  for (float z : {-0.08f, 0.82f}) {
    const float x = z < 0 ? 0.50f : 0.54f;
    k.boxOf({x - 0.225f, 0.795f, z - 0.32f}, {x + 0.225f, 0.880f, z + 0.12f}, 0.028f, seat); k.box({x, 1.170f, z + 0.165f}, {0.220f, 0.310f, 0.045f}, 0.030f, seat, axisAngle({1, 0, 0}, 0.13f));
    k.boxOf({x - 0.200f, 0.650f, z - 0.27f}, {x + 0.200f, 0.798f, z + 0.10f}, 0.010f, in, 0.7f);
    for (float g : {-0.13f, 0.13f}) k.tube({{x + g, 1.46f, z + 0.150f}, {x + g * 0.95f, 1.20f, z + 0.105f}, {x + g * 0.9f, 0.90f, z + 0.080f}}, 0.012f, 4, cloth({0.050f, 0.050f, 0.036f}, 215, 0.2f));
  }
  k.boxOf({0.665f, 0.650f, 0.985f}, {1.036f, 1.36f, 1.020f}, 0, in, 0.5f);
  k.mirror(c0);
  k.sheet({0, 0, 1.010f}, {-1, 0, 0}, Y, rect(-0.90f, 0.650f, 0.90f, 1.800f), -0.02f, 0, 0, in, in, in, 0.6f);
  k.solid({{1.030f, 1.090f, -0.735f}, {1.030f, 1.330f, -0.800f}, {1.030f, 1.300f, -0.610f}, {1.030f, 1.130f, -0.590f}}, {{0, 1, ~1, ~0}, {1, 2, ~2, ~1}, {2, 3, ~3, ~2}, {3, 0, ~0, ~3}, {0, 1, 2, 3}}, 0.014f, in, 0.9f);
  // ---- what it says: the panel beside the wheel, as it is in a real one; each of its needles a bone of its own. The key, the lamps and the light switch to the left of the wheel
  {
    const vec3 R{1, 0, 0}, U = PANEL_UP, N = normalize(cross(R, U));
    const Paint board = plain({0.032f, 0.034f, 0.026f}, 0.62f, 219, 0.7f, 0.5f, true);
    k.boxOf({PANEL_AT.x - PANEL_W - 0.012f, PANEL_AT.y - PANEL_H - 0.006f, -0.735f}, {PANEL_AT.x + PANEL_W + 0.012f, PANEL_AT.y + PANEL_H + 0.004f, PANEL_AT.z - 0.020f}, 0.010f, in, 0.9f);
    k.glow = 3;
    k.sheet(PANEL_AT, R, U, rect(-PANEL_W, -PANEL_H, PANEL_W, PANEL_H, 0.016f, 4), -0.022f, 0.0f, 0.002f, [](const Dot& d) {
      Look l; l.c = vec3(0.020f, 0.021f, 0.017f); l.rough = 0.55f;
      const vec2 q{d.at.x - PANEL_W, PANEL_H - d.at.y};                                                      // (told from its left top corner)
      for (const DialAt& D_ : DIAL) { const float r = std::hypot(q.x - D_.x, q.y - D_.y); if (r < D_.r) l.c = vec3(0.004f), l.rough = 0.16f, l.h = -1.5f; else if (r < D_.r + 0.0045f) l.c = vec3(0.012f), l.h = 1.5f; }
      // (what is written on it)
      const vec4 c = printAt(prints["cluster"], d.at.x, d.at.y, d.fine);
      if (c.w > 0.003f) l.c = mix(l.c, c.xyz(), c.w), l.rough = 0.5f;
      return l;
    }, board, {}, 7.0f);
    static const int B[DIALS] = {CB_TURN1, CB_GUN1, CB_TURN2, CB_GUN2, CB_ROTOR};
    const Paint white = [](const Dot&) { Look l; l.c = vec3(0.78f, 0.76f, 0.68f); l.rough = 0.5f; return l; };
    k.keep = true;
    for (int n = 0; n < DIALS; n++) {
      // (at rest it points to the least of it)
      const DialAt& D_ = DIAL[n];
      const vec3 c = PANEL_AT + R * D_.x + U * D_.y + N * 0.0030f, a = R * std::cos(D_.from) + U * std::sin(D_.from), b = cross(N, a);
      const float l = D_.r * 0.84f, w = n == DI_SPEED ? 0.0022f : 0.0015f, back = D_.r * 0.20f;
      k.bone = B[n];
      k.glow = 3;
      k.sheet(c, a, b, {{-back, -w}, {l * 0.72f, -w}, {l, -0.0003f}, {l, 0.0003f}, {l * 0.72f, w}, {-back, w}}, 0, 0.0012f, 0, white, white, {}, 1.0f);
      k.glow = 0;
      k.lathe(c + N * 0.0010f, N, {{0, D_.r * 0.13f}, {0.0020f, D_.r * 0.12f}, {0.0026f, 0}}, 10, gun);
    }
    k.keep = false; k.glow = 0; k.bone = CB_HULL;
    k.sheet({-0.735f, 1.205f, -0.598f}, R, {0, 0.985f, -0.17f}, rect(-0.060f, -0.070f, 0.060f, 0.070f, 0.010f, 3), -0.006f, 0.003f, 0.002f, [](const Dot& d) {
      Look l; l.c = vec3(0.026f, 0.027f, 0.022f); l.rough = 0.6f;
      const float x = d.at.x - 0.060f, y = 0.070f - d.at.y;
      if (std::hypot(x + 0.030f, y - 0.042f) < 0.008f) l.c = vec3(0.60f, 0.34f, 0.03f), l.rough = 0.15f;
      if (std::hypot(x - 0.030f, y - 0.042f) < 0.008f) l.c = vec3(0.55f, 0.03f, 0.02f), l.rough = 0.15f;
      if (std::fabs(y - 0.022f) < 0.004f && std::fmod(std::fabs(x) * 90, 1.0f) < 0.6f && std::fabs(x) < 0.045f) l.c = vec3(0.45f);
      return l;
    }, in, {}, 2.0f);
    for (float y : {1.195f, 1.160f}) { k.lathe({-0.735f, y, -0.592f}, {0, 0, 1}, {{0, 0.016f}, {0.006f, 0.015f}, {0.007f, 0}}, 12, gun); k.box({-0.735f, y + 0.004f, -0.578f}, {0.0035f, 0.014f, 0.007f}, 0.002f, gun, axisAngle({0, 0, 1}, y > 1.18f ? 0.6f : -0.4f)); }
  }
  k.boxOf({0.34f, 1.150f, -0.600f}, {0.78f, 1.270f, -0.592f}, 0.003f, plain({0.05f, 0.05f, 0.04f}, 0.7f, 216, 1, 0.6f, true));
  // (its wheel: a bone of its own)
  k.bone = CB_STEER;
  {
    const vec3 a = normalize(D.steerUp), x{1, 0, 0}, y = cross(a, x), c = D.steerAt;
    const Paint grip = plain({0.018f, 0.018f, 0.017f}, 0.5f, 217, 0.8f, 0.5f, true);
    k.tube(arc(c, x, y, 0.185f, 0, TAU, 28), 0.0135f, 8, grip, 1.1f, false);
    for (float t : {0.0f, PI, -PI / 2}) k.tube({c + (x * std::cos(t) + y * std::sin(t)) * 0.182f, c + (x * std::cos(t) + y * std::sin(t)) * 0.08f - a * 0.022f, c - a * 0.034f}, 0.0095f, 6, grip);
    k.lathe(c - a * 0.050f, a, {{0, 0}, {0, 0.040f}, {0.024f, 0.038f}, {0.034f, 0.024f}, {0.034f, 0}}, 14, grip);
    k.bone = CB_HULL;
    k.rod(c - a * 0.045f, c - a * 0.30f, 0.026f, 9, in);
  }
  for (float x : {-0.60f, -0.49f, -0.40f}) { k.box({x, 0.780f, -0.700f}, {0.028f, 0.040f, 0.006f}, 0.003f, rubber(218, 0.4f), axisAngle({1, 0, 0}, -0.45f)); k.rod({x, 0.80f, -0.705f}, {x, 0.95f, -0.735f}, 0.007f, 5, gun); }
  k.tube(bent({{-0.13f, 1.00f, -0.22f}, {-0.13f, 1.20f, -0.20f}, {-0.13f, 1.24f, -0.18f}}, 0.04f), 0.010f, 6, gun); k.lathe({-0.13f, 1.225f, -0.188f}, {0, 1, 0.3f}, {{0, 0.012f}, {0.012f, 0.026f}, {0.034f, 0.026f}, {0.044f, 0.010f}, {0.046f, 0}}, 10, dark);
  // ---------------------------------------------------------------- the ring on its roof, and what turns on it
  const vec3 ax = D.mount[0].axis, P = D.mount[0].pin;
  k.lathe({ax.x, 1.850f, ax.z}, {0, 1, 0}, {{0, 0.565f}, {0.024f, 0.560f}, {0.030f, 0.535f}, {0.034f, 0.500f}}, 40, small);
  { std::vector<std::pair<vec3, vec3>> l; for (int i = 0; i < 18; i++) { const float t = TAU * i / 18; l.push_back({{ax.x + std::cos(t) * 0.548f, 1.875f, ax.z + std::sin(t) * 0.548f}, {0, 1, 0}}); } k.bolts(l, 0.0105f, gun); }
  k.lathe({ax.x, 1.866f, ax.z}, {0, 1, 0}, {{0, 0.505f}, {0, 0}}, 34, dark, 0.4f);
  const mat4 was = k.at;
  k.at = translation(ax);
  k.bone = CB_TURN0;
  k.lathe({0, 1.876f, 0}, {0, 1, 0}, {{0, 0.440f}, {0, 0.530f}, {0.012f, 0.535f}, {0.040f, 0.535f}, {0.050f, 0.525f}, {0.050f, 0.445f}, {0.040f, 0.438f}, {0, 0.440f}}, 40, small, 1.0f);
  // (an arm out to the front, with the gun on it)
  k.solid({{0.085f, 1.900f, -0.45f}, {0.085f, 1.960f, -0.45f}, {0.055f, 1.985f, P.z + 0.02f}, {0.055f, 1.925f, P.z - 0.05f}, {0.055f, 1.985f, P.z - 0.05f}}, {{0, 1, ~1, ~0}, {1, 2, ~2, ~1}, {2, 4, ~4, ~2}, {4, 3, ~3, ~4}, {3, 0, ~0, ~3}, {0, 1, 2, 4, 3}}, 0.008f, small);
  k.lathe({0, 1.975f, P.z}, {0, 1, 0}, {{0, 0.040f}, {0.06f, 0.038f}, {0.07f, 0.026f}, {P.y - 2.075f, 0.024f}, {P.y - 2.07f, 0.044f}, {P.y - 2.055f, 0.044f}, {P.y - 2.055f, 0}}, 14, small);
  for (float s : {-1.0f, 1.0f}) k.boxOf({s * 0.073f - 0.007f, P.y - 0.085f, P.z - 0.035f}, {s * 0.073f + 0.007f, P.y + 0.020f, P.z + 0.035f}, 0.004f, small);
  k.boxOf({-0.080f, P.y - 0.098f, P.z - 0.035f}, {0.080f, P.y - 0.080f, P.z + 0.035f}, 0.004f, small);
  // ---- plates round whoever stands in it: two before him with a gap for the gun, one at either side, a low one at his back
  const Paint plateP = coat({.seed = 219, .worn = 1.2f, .dirt = 0.9f, .mud = 0});
  const int q0 = k.mark();
  k.sheet({0, 1.930f, -0.655f}, X, normalize(vec3(0, 1, 0.10f)), {{-0.105f, 0}, {-0.105f, 0.500f}, {-0.340f, 0.500f}, {-0.540f, 0.420f}, {-0.540f, 0}}, -0.012f, 0.004f, 0.004f, plateP, plateP, plateP, 1.0f, 0.012f);
  k.sheet({0.540f, 1.930f, 0}, {0, 0, -1}, Y, {{-0.215f, 0}, {0.652f, 0}, {0.652f, 0.415f}, {0.10f, 0.415f}, {-0.215f, 0.290f}}, -0.006f, 0.010f, 0.004f, plateP, plateP, plateP, 1.0f, 0.012f);
  k.sheet({0, 1.930f, 0.520f}, {1, 0, 0}, normalize(vec3(0, 1, 0.12f)), {{0.02f, 0}, {0.370f, 0}, {0.340f, 0.240f}, {0.02f, 0.240f}}, -0.006f, 0.010f, 0.004f, plateP, plateP, plateP, 1.0f, 0.012f);
  k.sheet({0.375f, 1.930f, 0.520f}, normalize(vec3(0.165f, 0, -0.305f)), Y, {{0, 0}, {0.346f, 0}, {0.346f, 0.290f}, {0, 0.240f}}, -0.006f, 0.010f, 0.004f, plateP, plateP, plateP, 1.0f, 0.012f);
  // (what holds them, a window in each side one)
  for (float z : {-0.50f, 0.02f}) k.boxOf({0.505f, 1.905f, z - 0.020f}, {0.552f, 1.985f, z + 0.020f}, 0.004f, small);
  k.boxOf({0.20f, 1.905f, -0.652f}, {0.26f, 1.985f, -0.500f}, 0.004f, small); k.boxOf({0.18f, 1.905f, 0.440f}, {0.24f, 1.985f, 0.524f}, 0.004f, small);
  { std::vector<std::pair<vec3, vec3>> l; for (float z : {-0.60f, -0.36f, -0.12f, 0.14f}) l.push_back({{0.5505f, 1.965f, z}, {1, 0, 0}}); for (float z : {-0.60f, -0.36f, -0.14f}) l.push_back({{0.5505f, 2.310f, z}, {1, 0, 0}}); for (float x : {0.16f, 0.32f, 0.48f}) l.push_back({{x, 1.965f, -0.6555f}, {0, 0.1f, -1}}); k.bolts(l, 0.010f, gun); }
  k.boxOf({0.551f, 2.125f, -0.470f}, {0.563f, 2.265f, -0.180f}, 0.005f, small); k.sheet({0.5635f, 2.195f, -0.325f}, {0, 0, -1}, Y, rect(-0.115f, -0.048f, 0.115f, 0.048f, 0.01f, 2), -0.002f, 0.001f, 0, darkGlass({0.020f, 0.034f, 0.030f}), {}, {}, 1.2f);
  k.mirror(q0);
  heavyGun(k, CB_GUN0, P, true);
  k.at = was;
  k.bone = CB_HULL;
  // ---------------------------------------------------------------- what they have tied on: a roll on its roof behind the ring, a net on its back
  roll(k, {-0.52f, 1.945f, 1.090f}, {0.40f, 1.945f, 1.090f}, 0.085f, cloth({0.115f, 0.105f, 0.066f}, 220), 5);
  wheelsOf(k, D);
}

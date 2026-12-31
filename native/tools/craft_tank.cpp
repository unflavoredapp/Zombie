// A main battle tank: a flat angular turret with two hatches, boxes down its sides, a rack of rails at its back; a hull behind skirts, grilles and two lamps at the rear.
#include "craftkit.h"
#include "../src/game/tracks.h"

static void running(Make& k, const CraftDef& D) {
  const TrackDef& T = D.track;
  const Paint body = coat({.seed = 41, .worn = 1.1f, .dirt = 1.1f, .mud = 1.6f}), tyre = rubber(43, 1.0f), hub = coat({.seed = 44, .worn = 1.3f, .mud = 1.6f}), steel = trackSteel(45);
  // ---- the road wheels: two discs side by side, a gap between for the horns of the track
  const int w0 = k.mark();
  k.bone = CB_WHEEL + 1;
  const vec3 c = D.wheel[1];
  const float r = T.r, t = 0.026f;
  const Paint face = [hub, r](const Dot& d) {
    Look l = hub(d);
    // (ten bolts in a ring, on whichever disc looks outwards)
    const float a = std::atan2(d.p.y - 0.41f, d.p.z + 2.30f), q = std::hypot(d.p.y - 0.41f, d.p.z + 2.30f), u = (a / TAU * 10 - std::floor(a / TAU * 10) - 0.5f) * TAU / 10 * q, m = std::hypot(u, q - 0.170f);
    if (std::fabs(d.n.x) > 0.6f && q < r) { if (m < 0.0135f) l.h += 5.0f, l.c = l.c * 1.12f; else if (m < 0.021f) l.c = l.c * 0.45f; }
    return l;
  };
  const float in = 0.045f, out = 0.185f;
  k.lathe(c + vec3(in, 0, 0), {1, 0, 0}, {{0, 0.10f}, {0, r - t}, {out - in - 0.002f, r - t}, {out - in - 0.002f, r - t - 0.022f}, {out - in - 0.055f, r - t - 0.050f}, {out - in - 0.075f, 0.13f}, {out - in - 0.030f, 0.115f}, {out - in - 0.030f, 0}}, 22, face, 1);
  k.lathe(c - vec3(in, 0, 0), {-1, 0, 0}, {{0, 0}, {0, r - t}, {out - in - 0.002f, r - t}, {out - in - 0.050f, r - t - 0.04f}, {out - in - 0.05f, 0}}, 16, hub, 0.7f);
  for (float s : {1.0f, -1.0f}) k.lathe(c + vec3(s * (in + 0.010f), 0, 0), {s, 0, 0}, {{0, r - t - 0.004f}, {0, r - 0.006f}, {0.006f, r}, {out - in - 0.026f, r}, {out - in - 0.020f, r - 0.006f}, {out - in - 0.020f, r - t - 0.004f}}, s > 0 ? 24 : 18, tyre, s > 0 ? 1.0f : 0.6f);
  k.lathe(c + vec3(0.150f, 0, 0), {1, 0, 0}, {{0, 0.112f}, {0.040f, 0.105f}, {0.048f, 0.092f}, {0.052f, 0.060f}, {0.066f, 0.052f}, {0.068f, 0}}, 14, hub, 1.2f);
  const int w1 = k.mark();
  for (int i = 3; i < D.wheels; i += 2) k.again(w0, w1, translation(D.wheel[i] - c), CB_WHEEL + i);
  for (int i = 0; i < D.wheels; i += 2) k.again(w0, w1, translation(D.wheel[i + 1] - c) * scaling({-1, 1, 1}) * translation({0, 0, 0}), CB_WHEEL + i);
  // ---- the arms they hang on
  k.bone = CB_HULL;
  const int a0 = k.mark();
  k.tube({c + vec3(-0.115f, 0, 0), c + vec3(-0.115f, 0.14f, 0.34f)}, [](float u) { return 0.075f - 0.020f * u; }, 8, body, 0.8f, true, 0.8f);
  const int a1 = k.mark();
  for (int i = 3; i < D.wheels; i += 2) k.again(a0, a1, translation(D.wheel[i] - c));
  k.mirror(a0);
  // ---- before: a wheel that only turns; behind: the one that drives, with its teeth
  for (int e = 0; e < 2; e++) {
    const int m = k.mark();
    const vec2 q = e ? T.back : T.front;
    const float R = e ? T.rBack : T.rFront;
    const vec3 at{T.x, q.y, q.x};
    k.bone = CB_WHEEL + 14 + (e ? 0 : 1);
    if (!e) for (float s : {1.0f, -1.0f}) k.lathe(at + vec3(s * 0.045f, 0, 0), {s, 0, 0}, {{0, 0}, {0, R - 0.03f}, {0.02f, R}, {0.13f, R}, {0.13f, R - 0.03f}, {0.07f, R - 0.05f}, {0.05f, 0.10f}, {0.10f, 0.09f}, {0.10f, 0}}, 24, hub);
    else {
      k.lathe(at - vec3(0.24f, 0, 0), {1, 0, 0}, {{0, 0}, {0, R * 0.60f}, {0.48f, R * 0.60f}, {0.50f, R * 0.50f}, {0.53f, 0.11f}, {0.56f, 0.10f}, {0.56f, 0}}, 24, hub);
      for (float s : {0.225f, -0.225f}) {
        std::vector<vec2> l;
        for (int i = 0; i < 11; i++) for (auto [u, w] : {std::pair{-0.40f, 0.80f}, {-0.16f, 1.05f}, {0.16f, 1.05f}, {0.40f, 0.80f}}) { const float a = TAU * (i + u) / 11; l.push_back(vec2(std::cos(a), std::sin(a)) * (R * w)); }
        k.sheet(at + vec3(s, 0, 0), {0, 0, -1}, {0, 1, 0}, l, -0.020f, 0.020f, 0.004f, steel, steel, steel);
      }
    }
    // (the left one goes by a bone of its own)
    const int n = k.mark();
    k.again(m, n, scaling({-1, 1, 1}), CB_GEAR + (e ? 0 : 1));
  }
  // ---- the track, link by link: two shoes of rubber on a body of steel, a horn on its inside, an end on either side
  const Loop L(D);
  const float step = L.all / T.links, wide = T.wide;
  k.bone = CB_LINK; k.group = 1; k.hard = true;
  k.lods = 1 | 2;
  const int l0 = k.mark();
  k.boxOf({-wide / 2 + 0.02f, -0.018f, -step * 0.46f}, {wide / 2 - 0.02f, 0.022f, step * 0.46f}, 0, steel, 1.5f);
  k.lods = 1;
  for (float s : {-1.0f, 1.0f}) k.boxOf({s * wide * 0.25f - wide * 0.21f, -0.044f, -step * 0.37f}, {s * wide * 0.25f + wide * 0.21f, -0.016f, step * 0.37f}, 0, rubber(47, 0.9f), 1.6f);
  k.solid({{-0.040f, 0.018f, -0.050f}, {0.040f, 0.018f, -0.050f}, {0.040f, 0.018f, 0.050f}, {-0.040f, 0.018f, 0.050f}, {-0.018f, 0.100f, -0.020f}, {0.018f, 0.100f, -0.020f}, {0.018f, 0.100f, 0.020f}, {-0.018f, 0.100f, 0.020f}}, {{0, 1, 5, 4}, {1, 2, 6, 5}, {2, 3, 7, 6}, {3, 0, 4, 7}, {4, 5, 6, 7}}, 0, steel, 1.5f, 0, false);
  for (float s : {-1.0f, 1.0f}) k.boxOf({s * (wide / 2 - 0.004f) - 0.022f, -0.030f, -step * 0.30f + step * 0.5f}, {s * (wide / 2 - 0.004f) + 0.022f, 0.030f, step * 0.30f + step * 0.5f}, 0, steel, 1.5f);
  k.lods = 255;
  const int l1 = k.mark();
  k.hard = false;
  // (each stands where it is; the first of them too)
  const std::vector<Part> one(k.parts.begin() + l0, k.parts.begin() + l1);
  for (int g = 0; g < 2; g++) for (int i = 0; i < T.links; i++) {
    const mat4 m = L.link(i * step, (g ? 1 : -1) * T.x);
    const int b = CB_LINK + g * T.links + i;
    if (!g && !i) { for (int q = l0; q < l1; q++) { k.parts[q].bone = b; for (auto& v : k.parts[q].v) v.p = point(m, v.p), v.n = normalize(dirOf(m, v.n)); } continue; }
    for (int q = l0; q < l1; q++) { Part p = one[q - l0]; p.as = q; p.paint = {}; p.bone = b; for (auto& v : p.v) v.p = point(m, v.p), v.n = normalize(dirOf(m, v.n)); k.parts.push_back(std::move(p)); }
  }
  // ---- further off: a band
  k.lods = 4 | 8 | 16; k.keep = true; k.group = 2;
  for (int g = 0; g < 2; g++) {
    k.bone = CB_HULL;
    Part& q = k.part(L.all, wide, g ? Paint() : [steel](const Dot& d) { Look l = steel(d); const float u = std::fmod(d.at.x / 0.19f, 1.0f); if (u < 0.16f) l.c = l.c * 0.25f; else l.c = mix(l.c, vec3(0.03f), 0.5f); return l; }, 0.35f);
    if (g) q.as = k.mark() - 2;
    // (it goes with the first fineness as well, or there would be nothing painted for it: far inside, where nobody sees it)
    const int n = (int)L.p.size();
    for (int i = 0; i <= n; i++) {
      const vec2 a = L.p[i % n], b0 = L.p[(i + n - 1) % n], b1 = L.p[(i + 1) % n], d = normalize(b1 - b0), o{d.y, -d.x};
      const float x = (g ? 1 : -1) * T.x;
      for (int e = 0; e < 2; e++) k.put(q, {x + (e ? wide / 2 : -wide / 2), a.y + o.y * 0.036f, a.x + o.x * 0.036f}, {0, o.y, o.x}, {L.at[i], e ? wide : 0.0f});
    }
    for (int i = 0; i < n; i++) { const u32 a = i * 2; Make::quad(q, a, a + 1, a + 3, a + 2); }
  }
  k.lods = 255; k.keep = false; k.group = 0; k.bone = CB_HULL;
}

static void hull(Make& k) {
  const Paint top = coat({.seed = 51, .worn = 1, .dust = 1.15f, .grit = 1}), wall = coat({.seed = 52, .worn = 1.0f, .dust = 0.8f, .mud = 0.80f}), low = coat({.seed = 53, .worn = 0.8f, .dirt = 1.2f, .mud = 1.5f}), small = coat({.seed = 54, .worn = 1.35f});
  const Paint flap = rubber(55, 1), dark = black(), gun = gunSteel(56);
  k.bone = CB_HULL;
  // ---- between the tracks
  const float X = 1.09f;
  k.poor = {5, 6, 9};
  k.solid({{X, 0.99f, -3.92f}, {X, 1.36f, -2.10f}, {X, 1.36f, 1.02f}, {X, 1.46f, 1.16f}, {X, 1.46f, 3.78f}, {X, 0.62f, 3.78f}, {X, 0.48f, 3.44f}, {X, 0.48f, -3.22f}, {X, 0.62f, -3.62f}},
          {{0, 1, ~1, ~0}, {1, 2, ~2, ~1}, {2, 3, ~3, ~2}, {3, 4, ~4, ~3}, {4, 5, ~5, ~4}, {5, 6, ~6, ~5}, {6, 7, ~7, ~6}, {7, 8, ~8, ~7}, {8, 0, ~0, ~8}, {0, 1, 2, 3, 4, 5, 6, 7, 8}},
          0.014f, [&](int s) { return s < 4 ? top : s == 4 || s == 8 ? wall : low; });
  // ---- over them
  const float O = 1.74f;
  k.hidden = {8}; k.poor = {7};
  k.solid({{X, 1.04f, -3.55f}, {O, 1.04f, -3.55f}, {X, 1.14f, -3.52f}, {O, 1.14f, -3.52f}, {X, 1.352f, -2.10f}, {O, 1.352f, -2.10f}, {X, 1.352f, 1.02f}, {O, 1.352f, 1.02f}, {X, 1.452f, 1.16f}, {O, 1.452f, 1.16f}, {X, 1.452f, 3.76f}, {O, 1.452f, 3.76f}, {X, 1.30f, 3.90f}, {O, 1.30f, 3.90f}, {X, 1.04f, 3.90f}, {O, 1.04f, 3.90f}},
          {{0, 1, 3, 2}, {2, 3, 5, 4}, {4, 5, 7, 6}, {6, 7, 9, 8}, {8, 9, 11, 10}, {10, 11, 13, 12}, {12, 13, 15, 14}, {14, 15, 1, 0}, {1, 3, 5, 7, 9, 11, 13, 15}, {0, 2, 4, 6, 8, 10, 12, 14}},
          0.012f, [&](int s) { return s >= 1 && s <= 4 ? top : wall; });
  drawn.weld({X, 1.37f, -2.1f}, {X, 0.99f, -3.55f}); drawn.gap({X, 1.36f, -2.05f}, {X, 1.36f, 1.0f}); drawn.gap({X, 1.46f, 1.2f}, {X, 1.46f, 3.74f});
  // ---- mudguards before and behind
  const int f0 = k.mark();
  k.solid({{1.12f, 1.13f, -3.50f}, {1.80f, 1.13f, -3.50f}, {1.80f, 1.10f, -3.68f}, {1.12f, 1.10f, -3.68f}, {1.12f, 0.94f, -3.80f}, {1.80f, 0.94f, -3.80f}, {1.12f, 1.05f, -3.50f}, {1.80f, 1.05f, -3.50f}, {1.12f, 0.93f, -3.74f}, {1.80f, 0.93f, -3.74f}},
          {{0, 1, 2, 3}, {3, 2, 5, 4}, {4, 5, 9, 8}, {8, 9, 7, 6}, {1, 2, 5, 9, 7}, {0, 3, 4, 8, 6}, {0, 1, 7, 6}}, 0.008f, small, 1, 0.02f, false);
  k.solid({{1.14f, 0.95f, -3.775f}, {1.78f, 0.95f, -3.775f}, {1.76f, 0.66f, -3.83f}, {1.16f, 0.66f, -3.83f}, {1.14f, 0.95f, -3.750f}, {1.78f, 0.95f, -3.750f}, {1.76f, 0.66f, -3.805f}, {1.16f, 0.66f, -3.805f}}, {{0, 1, 2, 3}, {4, 5, 6, 7}, {0, 1, 5, 4}, {2, 3, 7, 6}, {0, 3, 7, 4}, {1, 2, 6, 5}}, 0.005f, flap, 1, 0.01f, false);
  // ---- the skirts: seven plates, the ones before heavier; the last cut away over the wheel that drives
  static const float Z[] = {-3.52f, -2.62f, -1.72f, -0.72f, 0.28f, 1.28f, 2.28f, 3.02f};
  for (int i = 0; i < 7; i++) {
    const float a = Z[i] + 0.012f, b = Z[i + 1] - 0.012f, x1 = i < 3 ? 1.835f : 1.805f, x0 = 1.755f, y0 = i ? 0.60f : 0.66f;
    if (i < 6) side(k, i ? std::vector<vec3>{{a, y0, 0.03f}, {b, y0, 0.03f}, {b, 1.32f, 0}, {a, 1.32f, 0}} : std::vector<vec3>{{a, 0.84f, 0.04f}, {a + 0.26f, y0, 0.05f}, {b, y0, 0.03f}, {b, 1.32f, 0}, {a, 1.20f, 0.02f}}, x0, x1, 0.007f, wall, wall, low);
    else side(k, {{a, y0, 0.03f}, {a + 0.18f, y0, 0.04f}, {b, 1.02f, 0.05f}, {b, 1.32f, 0}, {a, 1.32f, 0}}, x0, x1, 0.007f, wall, wall, low);
    const float m = (a + b) / 2;
    std::vector<std::pair<vec3, vec3>> l;
    for (float z : {a + 0.09f, m, b - 0.09f}) l.push_back({{x1, 1.25f, z}, {1, 0, 0}});
    if (i && i < 6) { l.push_back({{x1, 0.70f, a + 0.08f}, {1, 0, 0}}); l.push_back({{x1, 0.70f, b - 0.08f}, {1, 0, 0}}); }
    k.bolts(l, 0.018f, small);
    if (i < 6) { handle(k, {x1 - 0.004f, 0.86f, m - 0.09f}, {x1 - 0.004f, 0.86f, m + 0.09f}, {1, 0, 0}, 0.035f, 0.008f, small); }
    if (i < 3) { drawn.gap({x1, y0 + 0.36f, a + 0.03f}, {x1, y0 + 0.36f, b - 0.03f}, true, 0.004f); }
  }
  // ---- what is on its nose: the hooks to tow it by, a lamp on either side behind bars
  for (float x : {0.60f}) {
    k.boxOf({x - 0.085f, 0.70f, -3.86f}, {x + 0.085f, 0.92f, -3.74f}, 0.012f, small);
    k.tube(arc({x, 0.76f, -3.86f}, {0, 0, -1}, {0, 1, 0}, 0.075f, -1.5f, 1.5f, 10), 0.024f, 8, gun);
  }
  drawn.weld({0.0f, 0.99f, -3.92f}, {X, 0.99f, -3.92f});
  k.boxOf({1.17f, 1.17f, -3.44f}, {1.60f, 1.215f, -3.16f}, 0.010f, small);
  for (float x : {1.27f, 1.47f}) lamp(k, {x, 1.30f, -3.38f}, {0, 0, -1}, 0.075f, 1, small, lampGlass(), 1.5f);
  k.tube(bent({{1.14f, 1.17f, -3.24f}, {1.14f, 1.43f, -3.42f}, {1.60f, 1.43f, -3.42f}, {1.60f, 1.17f, -3.24f}}, 0.06f), 0.014f, 7, small); k.rod({1.37f, 1.18f, -3.45f}, {1.37f, 1.43f, -3.42f}, 0.012f, 6, small);
  // ---- a rope of wire down the left side of the deck comes with both sides: one is as good as the other
  {
    const std::vector<vec3> l = curve({{1.60f, 1.385f, -2.0f}, {1.62f, 1.385f, -1.2f}, {1.60f, 1.385f, -0.3f}, {1.62f, 1.385f, 0.6f}, {1.60f, 1.40f, 0.98f}, {1.60f, 1.485f, 1.25f}, {1.62f, 1.485f, 2.1f}, {1.60f, 1.485f, 2.75f}}, 0.09f);
    k.tube(l, 0.019f, 7, [](const Dot& d) { Look o = bareSteel(61, {0.20f, 0.18f, 0.16f}, 0.55f)(d); const float s = std::sin(d.at.y * 230 + d.at.x * 52); o.h = 1.6f * s; o.c = o.c * (0.75f + 0.25f * s); return o; }, 0.9f);
    for (vec3 e : {vec3(1.60f, 1.385f, -2.0f), vec3(1.60f, 1.485f, 2.75f)}) { const float g = e.z < 0 ? -1.0f : 1.0f; k.tube(arc(e + vec3(0, 0, g * 0.075f), {0, 0, 1}, {1, 0, 0}, 0.052f, 0, TAU, 14), 0.017f, 7, gun); }
    for (float z : {-1.2f, 0.4f, 1.7f}) k.boxOf({1.565f, z < 1 ? 1.35f : 1.45f, z - 0.03f}, {1.665f, z < 1 ? 1.41f : 1.51f, z + 0.03f}, 0.006f, small);
  }
  // ---- the deck over the engine: hatches with handles, grilles, the caps of the tanks
  drawn.loop({{0.10f, 1.46f, 1.45f}, {0.98f, 1.46f, 1.45f}, {0.98f, 1.46f, 2.35f}, {0.10f, 1.46f, 2.35f}}); drawn.loop({{1.20f, 1.452f, 1.40f}, {1.66f, 1.452f, 1.40f}, {1.66f, 1.452f, 3.05f}, {1.20f, 1.452f, 3.05f}});
  drawn.screws({0.14f, 1.46f, 1.49f}, {0.94f, 1.46f, 1.49f}); drawn.screws({0.14f, 1.46f, 2.31f}, {0.94f, 1.46f, 2.31f}); drawn.screws({1.24f, 1.452f, 1.45f}, {1.24f, 1.452f, 3.0f});
  k.boxOf({0.42f, 1.455f, 2.72f}, {0.92f, 1.482f, 3.08f}, 0.008f, top);
  handle(k, {0.60f, 1.480f, 2.80f}, {0.74f, 1.480f, 2.80f}, {0, 1, 0}, 0.035f, 0.009f, small); for (float x : {0.50f, 0.84f}) { k.rod({x - 0.05f, 1.485f, 3.085f}, {x + 0.05f, 1.485f, 3.085f}, 0.014f, 8, small); }
  drawn.gap({1.02f, 1.46f, 2.45f}, {1.02f, 1.46f, 3.74f});
  k.lathe({1.40f, 1.445f, 3.38f}, {0, 1, 0}, {{0, 0.150f}, {0.018f, 0.148f}, {0.022f, 0.120f}, {0.030f, 0.118f}, {0.058f, 0.110f}, {0.066f, 0.095f}, {0.066f, 0.050f}, {0.085f, 0.044f}, {0.090f, 0.030f}, {0.090f, 0}}, 22, small, 1.2f);
  k.tube(arc({1.40f, 1.500f, 3.38f}, {1, 0, 0}, {0, 0, 1}, 0.128f, 0, TAU, 22), 0.009f, 6, small);
  k.lathe({1.42f, 1.445f, -1.72f}, {0, 1, 0}, {{0, 0.125f}, {0.016f, 0.122f}, {0.020f, 0.096f}, {0.044f, 0.090f}, {0.050f, 0.070f}, {0.050f, 0}}, 20, small, 1.1f);
  // ---- its back: louvres between two posts, a rail over them, a lamp in a tube at either corner
  const float R = 3.785f;
  k.boxOf({-0.0001f + 0.03f, 0.70f, R - 0.02f}, {0.97f, 1.30f, R + 0.004f}, 0.002f, dark);
  for (int i = 0; i < 9; i++) k.box({0.50f, 0.745f + i * 0.064f, R + 0.028f}, {0.445f, 0.0055f, 0.036f}, 0.002f, wall, axisAngle({1, 0, 0}, 0.62f));
  k.boxOf({0.005f, 0.66f, R - 0.01f}, {0.055f, 1.33f, R + 0.075f}, 0.008f, wall); k.boxOf({0.945f, 0.66f, R - 0.01f}, {1.000f, 1.33f, R + 0.075f}, 0.008f, wall);
  k.boxOf({0.03f, 1.30f, R - 0.01f}, {0.98f, 1.365f, R + 0.085f}, 0.010f, wall); k.boxOf({0.03f, 0.635f, R - 0.01f}, {0.98f, 0.690f, R + 0.075f}, 0.008f, wall);
  k.boxOf({0.485f, 0.68f, R + 0.02f}, {0.515f, 1.31f, R + 0.078f}, 0.005f, wall);
  k.boxOf({1.10f, 1.02f, R + 0.09f}, {1.42f, 1.27f, R + 0.20f}, 0.012f, small); k.bolts({{{1.15f, 1.07f, R + 0.20f}, {0, 0, 1}}, {{1.37f, 1.07f, R + 0.20f}, {0, 0, 1}}, {{1.15f, 1.22f, R + 0.20f}, {0, 0, 1}}, {{1.37f, 1.22f, R + 0.20f}, {0, 0, 1}}}, 0.013f, small);
  lamp(k, {1.60f, 1.20f, R + 0.24f}, {0, 0, 1}, 0.085f, 2, small, lampGlass({0.80f, 0.74f, 0.66f}), 2.2f);
  k.boxOf({1.50f, 1.06f, R + 0.06f}, {1.70f, 1.12f, R + 0.17f}, 0.008f, small);
  for (float x : {0.72f}) { k.boxOf({x - 0.08f, 0.47f, 3.70f}, {x + 0.08f, 0.62f, 3.84f}, 0.012f, small); k.tube(arc({x, 0.53f, 3.85f}, {0, 0, 1}, {0, 1, 0}, 0.070f, -1.5f, 1.5f, 10), 0.022f, 8, gun); }
  k.solid({{1.14f, 0.98f, 3.93f}, {1.76f, 0.98f, 3.93f}, {1.74f, 0.70f, 3.97f}, {1.16f, 0.70f, 3.97f}, {1.14f, 0.98f, 3.905f}, {1.76f, 0.98f, 3.905f}, {1.74f, 0.70f, 3.945f}, {1.16f, 0.70f, 3.945f}}, {{0, 1, 2, 3}, {4, 5, 6, 7}, {0, 1, 5, 4}, {2, 3, 7, 6}, {0, 3, 7, 4}, {1, 2, 6, 5}}, 0.005f, flap, 1, 0.01f, false);
  k.mirror(f0);
  // ---- the driver's own hatch, in the middle of what slopes
  k.hidden = {6};
  k.solid({{0.36f, 1.30f, -2.92f}, {0.40f, 1.40f, -2.72f}, {0.40f, 1.43f, -2.18f}, {0.34f, 1.36f, -2.02f}, {0.36f, 1.16f, -2.98f}, {0.40f, 1.20f, -2.00f}}, {{0, 1, ~1, ~0}, {1, 2, ~2, ~1}, {2, 3, ~3, ~2}, {4, 0, ~0, ~4}, {4, 0, 1, 2, 3, 5}, {5, 3, ~3, ~5}, {4, 5, ~5, ~4}}, 0.014f, small);
  for (float a : {-0.42f, 0.0f, 0.42f}) sightBlock(k, vec3(-std::sin(a) * 0.40f, 1.345f, -2.60f - std::cos(a) * 0.24f), a, small, 1.35f);
  drawn.loop({{0.30f, 1.42f, -2.62f}, {0.30f, 1.42f, -2.16f}, {-0.30f, 1.42f, -2.16f}, {-0.30f, 1.42f, -2.62f}}, false);
  handle(k, {-0.07f, 1.415f, -2.28f}, {0.07f, 1.415f, -2.28f}, {0, 1, 0}, 0.030f, 0.008f, small);
  // ---- its number
  drawn.mark("nostep", {1.30f, 1.452f, 2.95f}, {0, 0, -1}, {1, 0, 0}, 1.0f, vec3(0.05f), 0.5f);
  drawn.mark("fuel", {1.22f, 1.452f, 3.62f}, {1, 0, 0}, {0, 0, 1}, 1.0f, vec3(0.05f), 0.4f);
}

static void turret(Make& k, const CraftDef& D) {
  const Paint top = coat({.seed = 71, .worn = 1, .dust = 1.1f, .mud = 0, .grit = 1}), wall = coat({.seed = 72, .worn = 1.05f, .dust = 0.8f, .mud = 0}), small = coat({.seed = 73, .worn = 1.35f, .mud = 0}), box = coat({.seed = 74, .worn = 1.5f, .mud = 0});
  const Paint gun = gunSteel(75), dark = black(), canvas = cloth({0.115f, 0.100f, 0.062f}, 76), canvas2 = cloth({0.060f, 0.064f, 0.040f}, 77), net = cloth({0.085f, 0.078f, 0.052f}, 78, 1.6f);
  k.at = translation(D.mount[0].axis);
  const vec3 ax = D.mount[0].axis;
  k.bone = CB_TURN0;
  // (what is drawn is told in the hull's space)
  auto S = [&](vec3 q) { return q + ax; };
  // ---- the ring it stands on
  k.lathe({0, 1.34f, 0}, {0, 1, 0}, {{0, 1.16f}, {0.16f, 1.16f}}, 40, small, 0.6f);
  // ---- its armour
  k.hidden = {5}; k.poor = {6, 7, 8};
  k.solid({{0.42f, 1.49f, -2.10f}, {1.50f, 1.49f, -1.34f}, {1.63f, 1.49f, 0.20f}, {1.58f, 1.49f, 1.10f}, {1.50f, 1.66f, 1.62f}, {1.50f, 1.66f, 2.10f},
           {0.42f, 2.10f, -1.80f}, {1.35f, 2.13f, -1.14f}, {1.47f, 2.36f, -0.36f}, {1.40f, 2.36f, 2.10f}},
          {{0, 1, 7, 6}, {1, 2, 3, 4, 5, 9, 8, 7}, {5, 9, ~9, ~5}, {8, 9, ~9, ~8}, {6, 7, 8, ~8, ~7, ~6}, {0, 6, ~6, ~0}, {0, 1, 2, 3, ~3, ~2, ~1, ~0}, {3, 4, ~4, ~3}, {4, 5, ~5, ~4}},
          0.016f, [&](int s) { return s == 3 || s == 4 ? top : wall; }, 1.1f);
  drawn.weld(S({0.42f, 1.49f, -2.10f}), S({0.42f, 2.10f, -1.80f})); drawn.weld(S({1.50f, 1.49f, -1.34f}), S({1.35f, 2.13f, -1.14f})); drawn.gap(S({1.47f, 2.36f, -0.36f}), S({-1.47f, 2.36f, -0.36f}), false);
  drawn.gap(S({0.95f, 1.5f, -1.74f}), S({0.86f, 2.13f, -1.50f}));
  drawn.weld(S({1.35f, 2.13f, -1.14f}), S({0.42f, 2.10f, -1.80f}));
  // ---- three plates at the back of its roof that blow off, and the bolts that hold them
  for (float s : {-1.0f, 1.0f}) {
    const float x0 = s < 0 ? -1.26f : 0.02f, x1 = s < 0 ? -0.02f : 1.26f;
    k.hidden = {2};
    k.boxOf({x0, 2.352f, 0.98f}, {x1, 2.384f, 2.02f}, 0.007f, top, 1.1f);
    std::vector<std::pair<vec3, vec3>> l;
    for (int i = 0; i < 5; i++) for (float z : {1.03f, 1.97f}) l.push_back({{mixf(x0 + 0.05f, x1 - 0.05f, i / 4.0f), 2.384f, z}, {0, 1, 0}});
    for (float x : {x0 + 0.05f, x1 - 0.05f}) for (float z : {1.27f, 1.5f, 1.73f}) l.push_back({{x, 2.384f, z}, {0, 1, 0}});
    k.bolts(l, 0.0165f, small);
  }
  for (float x : {-0.95f, -0.40f, 0.32f, 0.86f}) handle(k, {x - 0.05f, 2.382f, 1.18f}, {x + 0.05f, 2.382f, 1.18f}, {0, 1, 0}, 0.030f, 0.008f, small);
  // ---- the box of the gunner's sight, its doors open; the drum of the commander's
  k.hidden = {5};
  k.solid({{0.44f, 2.10f, -1.42f}, {0.96f, 2.12f, -1.38f}, {0.96f, 2.36f, -0.36f}, {0.44f, 2.36f, -0.36f}, {0.46f, 2.50f, -1.20f}, {0.94f, 2.50f, -1.16f}, {0.94f, 2.54f, -0.52f}, {0.46f, 2.54f, -0.52f}}, {{0, 1, 5, 4}, {1, 2, 6, 5}, {2, 3, 7, 6}, {3, 0, 4, 7}, {4, 5, 6, 7}, {0, 1, 2, 3}}, 0.014f, small, 1.1f, 0.02f, false);
  k.sheet({0.70f, 2.325f, -1.322f}, {-1, 0, 0}, {0, 0.88f, 0.47f}, rect(-0.19f, -0.10f, 0.19f, 0.10f, 0.02f), -0.02f, 0.004f, 0.002f, darkGlass({0.020f, 0.012f, 0.020f}), gun, {}, 1.2f);
  for (float s : {-1.0f, 1.0f}) k.box({0.70f + s * 0.275f, 2.32f, -1.42f}, {0.010f, 0.115f, 0.115f}, 0.004f, small, axisAngle({0, 1, 0}, s * 0.5f));
  k.lathe({-0.80f, 2.34f, -0.62f}, {0, 1, 0}, {{0, 0.235f}, {0.045f, 0.230f}, {0.050f, 0.205f}, {0.235f, 0.200f}, {0.255f, 0.185f}, {0.262f, 0.150f}, {0.262f, 0}}, 26, small, 1.1f);
  k.sheet({-0.80f, 2.485f, -0.8205f}, {-1, 0, 0}, {0, 1, 0}, rect(-0.085f, -0.060f, 0.085f, 0.060f, 0.015f), -0.01f, 0.006f, 0.002f, darkGlass({0.022f, 0.012f, 0.018f}), gun, {}, 1.2f);
  { std::vector<std::pair<vec3, vec3>> l; for (int i = 0; i < 8; i++) { const float a = TAU * i / 8 + 0.2f; l.push_back({{-0.80f + std::cos(a) * 0.218f, 2.385f, -0.62f + std::sin(a) * 0.218f}, {0, 1, 0}}); } k.bolts(l, 0.011f, small); }
  // ---- the commander's hatch, blocks of glass all round its front, its lid thrown back
  const vec3 cm{D.mount[1].axis.x, 2.36f, D.mount[1].axis.z}, ld{-0.56f, 2.36f, 0.32f};
  k.lathe(cm - vec3(0, 0.03f, 0), {0, 1, 0}, {{0, 0.52f}, {0.10f, 0.50f}, {0.145f, 0.455f}, {0.150f, 0.385f}, {0.135f, 0.355f}, {0.0f, 0.350f}}, 34, small, 1.1f);
  k.lathe(cm + vec3(0, 0.012f, 0), {0, 1, 0}, {{0.0f, 0.352f}, {0.0f, 0}}, 24, dark, 0.3f);
  for (int i = 0; i < 6; i++) { const float a = (i - 2.5f) * 0.62f; sightBlock(k, cm + vec3(-std::sin(a) * 0.425f, 0.095f, -std::cos(a) * 0.425f), a, small, 1.15f); }
  // (the ring that goes round, and the arm that has the gun: with the gun's own mount)
  // ---- the loader's: lower, its lid up behind it, a lighter gun before it
  k.lathe(ld - vec3(0, 0.03f, 0), {0, 1, 0}, {{0, 0.47f}, {0.055f, 0.465f}, {0.075f, 0.44f}, {0.078f, 0.365f}, {0.062f, 0.345f}, {0.0f, 0.340f}}, 34, small, 1.1f);
  k.lathe(ld + vec3(0, 0.008f, 0), {0, 1, 0}, {{0.0f, 0.342f}, {0.0f, 0}}, 24, dark, 0.3f);
  for (const vec3 h : {ld, cm}) {
    const vec3 o = h + vec3(0, h.x > 0 ? 0.135f : 0.105f, 0.84f), n = normalize(vec3(0, 1, -0.10f));
    k.lathe(o, n, {{0, 0}, {0, 0.36f}, {0.012f, 0.385f}, {0.036f, 0.385f}, {0.050f, 0.36f}, {0.060f, 0.24f}, {0.064f, 0}}, 26, small, 0.9f);
    for (float x : {-0.10f, 0.10f}) k.tube({h + vec3(x, 0.03f, 0.40f), h + vec3(x, 0.10f, 0.45f), o + vec3(x, 0.03f, -0.30f)}, 0.020f, 7, small);
    handle(k, o + vec3(-0.06f, 0.066f, -0.06f), o + vec3(0.06f, 0.066f, -0.06f), n, 0.032f, 0.009f, small);
  }
  k.tube(arc(ld + vec3(0, 0.055f, 0), {1, 0, 0}, {0, 0, -1}, 0.50f, 0.2f, PI - 0.2f, 18), 0.014f, 6, small);
  {
    // (that lighter gun: it looks ahead)
    const vec3 g = ld + vec3(0, 0.36f, -0.50f);
    k.tube({ld + vec3(0, 0.05f, -0.50f), g - vec3(0, 0.05f, 0)}, [](float t) { return 0.030f - 0.010f * t; }, 8, small);
    k.boxOf(g + vec3(-0.032f, -0.045f, -0.12f), g + vec3(0.032f, 0.045f, 0.24f), 0.006f, gun); k.boxOf(g + vec3(-0.036f, 0.040f, -0.08f), g + vec3(0.036f, 0.060f, 0.12f), 0.005f, gun);
    k.lathe(g + vec3(0, 0.012f, -0.12f), {0, 0, -1}, {{0, 0.022f}, {0.06f, 0.024f}, {0.30f, 0.018f}, {0.31f, 0.012f}, {0.52f, 0.011f}, {0.52f, 0.017f}, {0.58f, 0.017f}, {0.58f, 0.005f}}, 10, gun);
    k.tube(bent({g + vec3(0, -0.02f, -0.12f), g + vec3(0, -0.02f, -0.42f)}, 0.01f), 0.010f, 6, gun);
    k.boxOf(g + vec3(-0.016f, -0.135f, 0.17f), g + vec3(0.016f, -0.04f, 0.215f), 0.005f, plain({0.03f, 0.03f, 0.03f}, 0.6f));
    { const mat4 was = k.at; k.at = was * translation(g); k.solid({{0.018f, 0.030f, 0.24f}, {0.018f, -0.04f, 0.24f}, {0.018f, -0.085f, 0.46f}, {0.018f, 0.02f, 0.46f}}, {{0, 1, 2, 3}, {0, 1, ~1, ~0}, {1, 2, ~2, ~1}, {2, 3, ~3, ~2}, {3, 0, ~0, ~3}}, 0.005f, plain({0.03f, 0.03f, 0.03f}, 0.6f)); k.at = was; }
    ammoBox(k, g + vec3(-0.14f, -0.20f, -0.02f), 0, box);
  }
  // ---- boxes down either side: what the crew lives out of
  const int m0 = k.mark();
  auto chest = [&](float z0, float z1, float x0, float x1, float y0, float y1) {
    k.solid({{x0, y0, z0}, {x1, y0 + 0.10f, z0}, {x1, y1 - 0.06f, z0}, {x1 - 0.10f, y1, z0}, {x0, y1, z0}, {x0, y0, z1}, {x1, y0 + 0.10f, z1}, {x1, y1 - 0.06f, z1}, {x1 - 0.10f, y1, z1}, {x0, y1, z1}}, {{0, 1, 2, 3, 4}, {5, 6, 7, 8, 9}, {0, 1, 6, 5}, {1, 2, 7, 6}, {2, 3, 8, 7}, {3, 4, 9, 8}, {4, 0, 5, 9}}, 0.010f, box, 1.1f, 0.018f, false);
    drawn.gap(S({x1, y1 - 0.12f, z0}), S({x1, y1 - 0.12f, z1}));
    for (float u : {0.22f, 0.78f}) { const float z = mixf(z0, z1, u); k.boxOf({x1 - 0.004f, y1 - 0.185f, z - 0.022f}, {x1 + 0.016f, y1 - 0.075f, z + 0.022f}, 0.004f, gun); }
    handle(k, {x1 - 0.004f, (y0 + y1) / 2, (z0 + z1) / 2 - 0.07f}, {x1 - 0.004f, (y0 + y1) / 2, (z0 + z1) / 2 + 0.07f}, {1, 0, 0}, 0.030f, 0.007f, gun);
  };
  chest(-0.20f, 0.52f, 1.44f, 1.80f, 1.72f, 2.33f); chest(0.56f, 1.30f, 1.42f, 1.78f, 1.72f, 2.33f); chest(1.34f, 2.02f, 1.40f, 1.74f, 1.74f, 2.33f);
  // ---- what throws smoke: six tubes in a block, aslant
  {
    const mat4 was = k.at;
    k.at = was * trs({1.62f, 1.98f, -0.68f}, axisAngle({0, 1, 0}, -0.55f) * axisAngle({1, 0, 0}, 0.42f));
    k.boxOf({-0.13f, -0.15f, -0.02f}, {0.13f, 0.15f, 0.16f}, 0.010f, small);
    std::vector<std::pair<vec3, vec3>> l;
    for (int i = 0; i < 6; i++) l.push_back({{(i % 2 ? 0.062f : -0.062f), -0.098f + 0.098f * (i / 2), -0.02f}, normalize(vec3((i % 2 ? 0.20f : -0.10f), 0.05f, -1))});
    k.many(l, [&] { k.lathe({0, 0, -0.02f}, {0, 0, 1}, {{0, 0.043f}, {0.17f, 0.043f}, {0.17f, 0.036f}, {0.06f, 0.034f}, {0.06f, 0}}, 12, gun, 1.1f); });
    k.at = was;
    k.boxOf({1.44f, 1.86f, -0.72f}, {1.62f, 2.02f, -0.52f}, 0.010f, small);
  }
  // ---- eyes to lift it by
  for (vec3 q : {vec3(1.18f, 2.17f, -0.98f), vec3(1.30f, 2.36f, 1.90f)}) k.tube(arc(q, {0, 0, 1}, {0, 1, 0}, 0.055f, 0, PI, 8), 0.018f, 7, small);
  // ---- the aerials' feet
  aerial(k, {1.24f, 2.36f, 2.04f}, 2.35f, {0.05f, 0, 0.30f}, small);
  k.mirror(m0);
  // ---- behind: a box on either side of a mast; the rack
  k.boxOf({0.13f, 1.98f, 2.09f}, {0.98f, 2.35f, 2.44f}, 0.012f, box, 1.1f); k.boxOf({-0.98f, 1.98f, 2.09f}, {-0.13f, 2.35f, 2.44f}, 0.012f, box, 1.1f);
  for (float s : {-1.0f, 1.0f}) { drawn.gap(S({s * 0.13f, 2.26f, 2.44f}), S({s * 0.98f, 2.26f, 2.44f}), false); for (float x : {0.33f, 0.78f}) k.boxOf({s * x - 0.022f, 2.20f, 2.436f}, {s * x + 0.022f, 2.31f, 2.456f}, 0.004f, gun); }
  k.lathe({0, 2.10f, 2.20f}, {0, 1, 0}, {{0, 0.075f}, {0.26f, 0.075f}, {0.28f, 0.050f}, {0.60f, 0.046f}, {0.62f, 0.060f}, {0.76f, 0.060f}, {0.77f, 0.046f}, {0.77f, 0}}, 16, gun, 1.0f);
  {
    const Paint rail = small;
    const float x = 1.40f, z0 = 2.10f, z1 = 2.86f;
    for (float y : {1.72f, 1.86f, 2.00f, 2.14f}) k.tube(bent({{-x, y, z0}, {-x, y, z1}, {x, y, z1}, {x, y, z0}}, 0.08f, 3), y > 2.1f || y < 1.75f ? 0.019f : 0.0125f, 7, rail, 0.8f);
    for (float q : {-1.40f, -0.70f, 0.0f, 0.70f, 1.40f}) k.rod({q, 1.70f, z1}, {q, 2.15f, z1}, 0.015f, 6, rail);
    for (float s : {-x, x}) k.rod({s, 1.71f, (z0 + z1) / 2}, {s, 2.15f, (z0 + z1) / 2}, 0.014f, 6, rail);
    for (float q : {-1.05f, -0.70f, -0.35f, 0.0f, 0.35f, 0.70f, 1.05f}) k.rod({q, 1.715f, z0}, {q, 1.715f, z1}, 0.011f, 5, rail);
    // what lies in it
    roll(k, {-1.28f, 1.86f, 2.62f}, {-0.30f, 1.86f, 2.64f}, 0.125f, canvas, 5); roll(k, {-1.22f, 2.05f, 2.56f}, {-0.42f, 2.06f, 2.58f}, 0.105f, net, 9);
    bag(k, {0.22f, 1.89f, 2.64f}, {0.27f, 0.155f, 0.165f}, 0.10f, canvas2, 3); bag(k, {0.80f, 1.87f, 2.64f}, {0.24f, 0.140f, 0.155f}, -0.12f, canvas, 7);
    can(k, {1.20f, 1.73f, 2.66f}, PI / 2, plain({0.075f, 0.080f, 0.042f}, 0.68f, 79, 1.2f));
    ammoBox(k, {-0.02f, 2.04f, 2.68f}, 1.4f, plain({0.070f, 0.080f, 0.040f}, 0.7f, 80, 1.2f)); ammoBox(k, {0.52f, 2.02f, 2.66f}, 1.65f, plain({0.070f, 0.080f, 0.040f}, 0.7f, 81, 1.2f));
  }
  for (float s : {1.0f, -1.0f}) {
    const float x = s * 1.8015f, z = -0.04f + (s > 0 ? 0.20f : -0.20f);
    k.sheet({x, 1.955f, z}, {0, 0, -s}, {0, 1, 0}, rect(0, 0, 0.40f, 0.25f), -0.003f, 0.0015f, 0, box, {}, {}, 1.1f);
    drawn.mark("n27", S({x, 2.190f, z - s * 0.045f}), {0, 0, -s}, {0, -1, 0}, 0.80f, vec3(0.030f), 0.35f);
  }
  k.sheet({0.36f, 2.06f, 2.4415f}, {1, 0, 0}, {0, 1, 0}, rect(0, 0, 0.36f, 0.15f), -0.003f, 0.0015f, 0, box, {}, {}, 1.1f);
  drawn.mark("n27", S({0.42f, 2.20f, 2.44f}), {1, 0, 0}, {0, -1, 0}, 0.50f, vec3(0.030f), 0.35f);
  // ---------------------------------------------------------------- the gun: a block of armour round it, its barrel in sleeves, the drum that draws the smoke out
  k.bone = CB_GUN0;
  const vec3 P = D.mount[0].pin;
  k.solid({{0.395f, 1.58f, -1.72f}, {0.395f, 1.56f, -2.16f}, {0.330f, 1.72f, -2.42f}, {0.330f, 2.02f, -2.36f}, {0.395f, 2.13f, -2.06f}, {0.395f, 2.13f, -1.72f}}, {{0, 1, 2, 3, 4, 5}, {0, 1, ~1, ~0}, {1, 2, ~2, ~1}, {2, 3, ~3, ~2}, {3, 4, ~4, ~3}, {4, 5, ~5, ~4}, {5, 0, ~0, ~5}}, 0.018f, wall, 1.1f);
  k.lathe({0, P.y, -2.34f}, {0, 0, -1}, {{0, 0.205f}, {0.10f, 0.200f}, {0.13f, 0.175f}, {0.30f, 0.165f}, {0.32f, 0.140f}, {0.32f, 0}}, 24, small);
  { std::vector<std::pair<vec3, vec3>> l; for (int i = 0; i < 8; i++) { const float a = TAU * i / 8 + 0.4f; l.push_back({{std::cos(a) * 0.188f, P.y + std::sin(a) * 0.188f, -2.445f}, {0, 0, -1}}); } k.bolts(l, 0.013f, small); }
  k.lathe({0.30f, P.y + 0.04f, -2.36f}, {0, 0, -1}, {{0, 0.030f}, {0.10f, 0.026f}, {0.10f, 0.012f}, {0.04f, 0.010f}, {0.04f, 0}}, 12, gun, 1.2f);
  k.bone = CB_SLIDE;
  const float z = -2.44f, L = -(P.z + D.mount[0].muzzle.z) + z;     // (as long as from there to its mouth)
  k.lathe({0, P.y, z}, {0, 0, -1}, {{0, 0.128f}, {0.16f, 0.126f}, {0.17f, 0.112f}, {1.02f, 0.108f}, {1.03f, 0.114f}, {1.07f, 0.114f}, {1.08f, 0.108f}, {1.36f, 0.106f}, {1.40f, 0.136f}, {1.45f, 0.142f}, {2.02f, 0.142f}, {2.07f, 0.136f}, {2.11f, 0.104f}, {2.42f, 0.101f}, {2.43f, 0.107f}, {2.47f, 0.107f}, {2.48f, 0.100f}, {3.30f, 0.096f}, {3.31f, 0.102f}, {3.35f, 0.102f}, {3.36f, 0.088f}, {L - 0.10f, 0.084f}, {L - 0.09f, 0.094f}, {L - 0.005f, 0.094f}, {L, 0.088f}, {L, 0.062f}, {L - 0.45f, 0.060f}, {L - 0.45f, 0}}, 26, coat({.seed = 90, .worn = 0.75f, .dust = 0.7f, .mud = 0}), 1.1f);
  k.boxOf({-0.030f, P.y + 0.080f, z - L + 0.03f}, {0.030f, P.y + 0.132f, z - L + 0.10f}, 0.006f, small);
  k.at = mat4();
  // ---------------------------------------------------------------- the commander's own: a ring round his hatch, an arm, the gun
  const vec3 A = ax + D.mount[1].axis;
  k.at = translation(A);
  k.bone = CB_TURN1;
  k.lathe({0, 2.485f, 0}, {0, 1, 0}, {{0, 0.475f}, {0, 0.505f}, {0.035f, 0.505f}, {0.035f, 0.475f}, {0, 0.475f}}, 34, small, 1.0f);
  const vec3 Q = D.mount[1].pin;
  for (float s : {-1.0f, 1.0f}) k.tube(bent({{s * 0.17f, 2.51f, -0.46f}, {s * 0.11f, 2.60f, -0.56f}, {s * 0.080f, Q.y - 0.05f, Q.z}}, 0.05f), 0.020f, 8, small);
  k.boxOf({-0.10f, Q.y - 0.075f, Q.z - 0.035f}, {0.10f, Q.y - 0.045f, Q.z + 0.035f}, 0.006f, small);
  heavyGun(k, CB_GUN1, Q, true);
  k.at = mat4();
}

void makeTank(Make& k) {
  const CraftDef& D = CRAFTS[CK_TANK];
  hull(k);
  running(k, D);
  turret(k, D);
}

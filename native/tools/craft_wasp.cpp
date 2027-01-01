// A small helicopter that hunts: a body like an egg, a slim boom with a T of a tail, two stubs of wings with a pod of rockets and a minigun each, skids.
#include "craftkit.h"

void makeWasp(Make& k) {
  const CraftDef& D = CRAFTS[CK_WASP];
  const Paint skin = coat({.seed = 101, .worn = 0.55f, .dirt = 0.8f, .dust = 0.35f, .mud = 0.50f, .rough = 0.44f, .dark = true}), part = coat({.seed = 102, .worn = 0.95f, .dirt = 0.9f, .dust = 0.4f, .mud = 0.10f, .rough = 0.50f, .dark = true}), wing = coat({.seed = 103, .worn = 0.8f, .dirt = 0.8f, .dust = 0.5f, .mud = 0, .rough = 0.50f, .dark = true});
  const Paint inside = plain({0.040f, 0.041f, 0.043f}, 0.8f, 104, 0.8f, 0.9f, true), gun = gunSteel(105), steel = bareSteel(106, {0.36f, 0.35f, 0.34f}), dark = black(), seat = cloth({0.040f, 0.043f, 0.036f}, 107, 0.6f), blade = [](const Dot& d) {
    Look l = plain({0.020f, 0.020f, 0.021f}, 0.55f, 108, 0.7f, 0.6f)(d);
    return l;
  };
  k.bone = CB_HULL;
  // ---------------------------------------------------------------- the body
  Shell s;
  s.f.w = {{{-2.36f, 0.02f}, {-2.31f, 0.15f}, {-2.17f, 0.31f}, {-1.92f, 0.49f}, {-1.52f, 0.635f}, {-1.0f, 0.70f}, {-0.4f, 0.70f}, {0.1f, 0.665f}, {0.6f, 0.555f}, {1.0f, 0.42f}, {1.35f, 0.28f}, {1.62f, 0.19f}}};
  s.f.top = {{{-2.36f, 1.17f}, {-2.31f, 1.27f}, {-2.17f, 1.41f}, {-1.92f, 1.60f}, {-1.52f, 1.83f}, {-1.0f, 1.99f}, {-0.4f, 2.07f}, {0.1f, 2.08f}, {0.6f, 2.06f}, {1.0f, 2.035f}, {1.35f, 2.005f}, {1.62f, 1.985f}}};
  s.f.bot = {{{-2.36f, 1.09f}, {-2.31f, 0.98f}, {-2.17f, 0.86f}, {-1.92f, 0.73f}, {-1.52f, 0.61f}, {-1.0f, 0.55f}, {-0.4f, 0.545f}, {0.1f, 0.58f}, {0.6f, 0.73f}, {1.0f, 0.99f}, {1.35f, 1.34f}, {1.62f, 1.605f}}};
  s.f.mid = {{{-2.36f, 1.13f}, {-1.92f, 1.13f}, {-1.0f, 1.18f}, {0.0f, 1.26f}, {0.6f, 1.40f}, {1.0f, 1.56f}, {1.62f, 1.795f}}};
  s.f.nt = {{{-2.36f, 2.0f}, {-1.5f, 2.25f}, {-0.6f, 2.5f}, {0.4f, 2.4f}, {1.62f, 2.0f}}};
  s.f.nb = {{{-2.36f, 2.0f}, {-1.5f, 2.3f}, {-0.6f, 2.6f}, {0.4f, 2.3f}, {1.62f, 2.0f}}};
  s.z0 = -2.36f; s.z1 = 1.62f;
  // (its lines: over the doors, along the sills, along the floor)
  s.line = {{{{-2.36f, 2.4f}, {-1.44f, 2.3f}, {-1.42f, 1.865f}, {-0.52f, 1.885f}, {-0.38f, 1.86f}, {0.42f, 1.83f}, {0.6f, 1.86f}, {1.62f, 1.93f}}}, {{{-2.36f, 1.13f}, {-1.42f, 1.075f}, {0.42f, 1.10f}, {1.0f, 1.50f}, {1.62f, 1.80f}}}, {{{-2.36f, 1.10f}, {-2.17f, 0.95f}, {-1.92f, 0.86f}, {-1.42f, 0.755f}, {0.42f, 0.80f}, {1.0f, 1.18f}, {1.62f, 1.68f}}}};
  const std::vector<float> Z = {-2.36f, -2.335f, -2.29f, -2.24f, -2.16f, -2.05f, -1.92f, -1.76f, -1.60f, -1.42f, -1.34f, -1.18f, -1.00f, -0.80f, -0.64f, -0.52f, -0.38f, -0.20f, 0.0f, 0.20f, 0.42f, 0.58f, 0.76f, 0.95f, 1.14f, 1.32f, 1.48f, 1.62f}, must = {-2.24f, -1.60f, -1.42f, -1.34f, -0.52f, -0.38f, 0.42f}, U = s.us({5, 9, 3, 6});
  auto fn = [&](float u, float z) { return s.on(u, z); };
  auto open = [](float u, float z) { return u > 1 && u < 3 && ((z > -1.34f && z < -0.52f) || (z > -0.38f && z < 0.42f)); };                  // its doors are off
  auto pane = [](float u, float z) { return (z > -2.24f && z < -1.42f && u < 2) || (z > -2.05f && z < -1.60f && u > 2 && u < 3.0f); };       // before the pilots, and what they see the ground through
  const int a0 = k.mark();
  k.net(U, Z, {1, 2, 3}, must, fn, [&](float u, float z) { return !open(u, z) && !pane(u, z); }, skin, 1.15f, -1);
  k.kind = PK_GLASS;
  k.net(U, Z, {1, 2, 3}, must, fn, [&](float u, float z) { return pane(u, z); }, {}, 1, -1);
  k.kind = PK_SOLID;
  // ---- what frames the glass and the doors
  auto along = [&](float u, float z0, float z1, int n) { std::vector<vec3> l; for (int i = 0; i <= n; i++) l.push_back(s.on(u, mixf(z0, z1, (float)i / n))); return l; };
  auto across = [&](float z, float u0, float u1, int n) { std::vector<vec3> l; for (int i = 0; i <= n; i++) l.push_back(s.on(mixf(u0, u1, (float)i / n), z)); return l; };
  k.tube(along(2, -2.24f, -1.42f, 10), 0.015f, 6, part); k.tube(across(-1.42f, 0.02f, 3, 14), 0.019f, 6, part); k.tube(across(-1.34f, 1, 3, 10), 0.014f, 6, part);
  k.tube(across(-0.52f, 1, 3, 10), 0.014f, 6, part); k.tube(across(-0.38f, 1, 3, 10), 0.014f, 6, part); k.tube(across(0.42f, 1, 3, 10), 0.014f, 6, part);
  k.tube(along(1, -1.34f, -0.52f, 5), 0.014f, 6, part); k.tube(along(3, -1.34f, -0.52f, 5), 0.016f, 6, part); k.tube(along(1, -0.38f, 0.42f, 5), 0.014f, 6, part); k.tube(along(3, -0.38f, 0.42f, 5), 0.016f, 6, part);
  k.tube(along(3, -2.05f, -1.60f, 5), 0.012f, 6, part);
  // ---- lines between its plates, and rivets along them
  auto drawnOn = [&](const std::vector<vec3>& l, int kind) { for (size_t i = 0; i + 1 < l.size(); i++) drawn.line(l[i], l[i + 1], kind == S_RIVETS ? 0.0042f : 0.0040f, (u8)kind, true); };
  for (float z : {0.58f, 1.05f, 1.48f}) { drawnOn(across(z, 0, 4, 18), S_GAP); drawnOn(across(z - 0.022f, 0, 4, 18), S_RIVETS); }
  drawnOn(along(1, 0.44f, 1.6f, 10), S_GAP); drawnOn(along(3, 0.44f, 1.6f, 10), S_GAP); drawnOn(along(3.35f, -1.9f, 0.42f, 12), S_GAP); drawnOn(across(-0.45f, 3, 4, 8), S_RIVETS); drawnOn(across(-0.45f, 0, 1, 6), S_RIVETS);
  { std::vector<vec3> l; for (auto [z, u] : {std::pair{0.64f, 1.35f}, {0.98f, 1.35f}, {0.98f, 2.4f}, {0.64f, 2.4f}}) l.push_back(s.on(u, z)); drawn.loop(l); drawn.screws(l[0] + vec3(0, -0.02f, 0.02f), l[1] + vec3(0, -0.02f, -0.02f)); drawn.screws(l[3] + vec3(0, 0.02f, 0.02f), l[2] + vec3(0, 0.02f, -0.02f)); }
  // ---------------------------------------------------------------- the skids
  k.tube(bent({{1.02f, 0.17f, -1.84f}, {1.02f, 0.040f, -1.58f}, {1.02f, 0.040f, 1.06f}, {1.02f, 0.055f, 1.14f}}, 0.12f, 4), 0.033f, 9, part);
  for (float z : {-0.98f, 0.38f}) {
    const float z1 = z < 0 ? z - 0.10f : z + 0.12f;
    k.tube(curve({{0.36f, 0.605f, z}, {0.62f, 0.50f, z}, {0.86f, 0.30f, mixf(z, z1, 0.5f)}, {1.015f, 0.055f, z1}}, 0.06f), [](float t) { return 0.052f - 0.018f * t; }, 9, part, 1, true, 0.52f);
    k.lathe({1.02f, 0.040f, z1 - 0.06f}, {0, 0, 1}, {{0, 0.036f}, {0, 0.045f}, {0.12f, 0.045f}, {0.12f, 0.036f}}, 10, part);
  }
  k.rod({0.98f, 0.13f, -0.72f}, {0.70f, 0.46f, -0.86f}, 0.013f, 6, part); k.boxOf({0.80f, 0.300f, -0.92f}, {1.02f, 0.318f, -0.70f}, 0.004f, part);
  // ---------------------------------------------------------------- the stubs, and what hangs from them
  k.solid({{0.50f, 1.075f, -0.40f}, {0.50f, 1.105f, -0.26f}, {0.50f, 1.085f, 0.13f}, {0.50f, 1.030f, 0.15f}, {0.50f, 1.020f, -0.30f}, {1.88f, 1.075f, -0.36f}, {1.88f, 1.100f, -0.24f}, {1.88f, 1.082f, 0.08f}, {1.88f, 1.035f, 0.10f}, {1.88f, 1.025f, -0.28f}},
          {{0, 1, 6, 5}, {1, 2, 7, 6}, {2, 3, 8, 7}, {3, 4, 9, 8}, {4, 0, 5, 9}, {5, 6, 7, 8, 9}, {0, 1, 2, 3, 4}}, 0.008f, wing, 1.1f, 0.016f, false);
  drawn.gap({1.02f, 1.10f, -0.4f}, {1.02f, 1.10f, 0.2f}); drawn.screws({0.76f, 1.10f, -0.22f}, {1.84f, 1.095f, -0.22f}); drawn.screws({0.76f, 1.09f, 0.06f}, {1.84f, 1.086f, 0.04f});
  const vec3 M = D.mount[0].muzzle + D.mount[0].pin, R = D.mount[0].muzzle2 + D.mount[0].pin;
  rocketPod(k, {R.x, R.y, R.z + 0.74f}, 0.150f, 0.74f, 6, wing);
  k.boxOf({R.x - 0.045f, R.y + 0.12f, -0.30f}, {R.x + 0.045f, 1.06f, 0.05f}, 0.010f, wing);
  for (float z : {-0.52f, 0.05f}) k.lathe({R.x, R.y, z}, {0, 0, -1}, {{0, 0.1505f}, {0, 0.156f}, {0.030f, 0.156f}, {0.030f, 0.1505f}}, 24, gun);
  // (the gun: a bone of its own for what spins)
  k.solid({{M.x - 0.055f, 0.97f, -0.34f}, {M.x + 0.055f, 0.97f, -0.34f}, {M.x + 0.055f, 0.97f, 0.06f}, {M.x - 0.055f, 0.97f, 0.06f}, {M.x - 0.055f, 1.05f, -0.34f}, {M.x + 0.055f, 1.05f, -0.34f}, {M.x + 0.055f, 1.05f, 0.06f}, {M.x - 0.055f, 1.05f, 0.06f}}, {{0, 1, 2, 3}, {4, 5, 6, 7}, {0, 1, 5, 4}, {1, 2, 6, 5}, {2, 3, 7, 6}, {3, 0, 4, 7}}, 0.008f, gun, 1, 0.012f, false);
  k.tube(curve({{M.x - 0.12f, M.y + 0.01f, -0.26f}, {0.92f, 0.90f, -0.22f}, {0.70f, 0.98f, -0.18f}, {0.52f, 1.00f, -0.16f}}, 0.04f), [](float) { return 0.040f; }, 8, [](const Dot& d) { Look l = gunSteel(111)(d); const float r = std::fmod(d.at.y / 0.022f + 90, 1.0f); l.h = 2.4f * std::sin(r * PI); l.c = l.c * (0.5f + 0.5f * std::sin(r * PI)); return l; }, 1.0f, true, 0.6f);
  const int half0 = k.mark();
  miniGun(k, CB_HULL, CB_SPIN2, {M.x, M.y, M.z + 1.10f}, 1.10f, false);
  const int half1 = k.mark();
  // ---- small things down its side
  k.tube(bent({s.on(1.25f, 0.50f) + vec3(0.0f, 0, 0), s.on(1.25f, 0.50f) + vec3(0.05f, 0, 0), s.on(1.25f, 0.62f) + vec3(0.05f, 0, 0), s.on(1.25f, 0.62f)}, 0.02f), 0.008f, 6, part);
  k.lathe(s.on(2.0f, 0.52f), {1, 0.1f, 0.1f}, {{0, 0.040f}, {0.012f, 0.040f}, {0.018f, 0.030f}, {0.018f, 0}}, 12, part);
  k.lathe(s.on(1.15f, -1.38f) + vec3(0.01f, 0, 0), {0.6f, 0.2f, -1}, {{0, 0.022f}, {0.05f, 0.020f}, {0.05f, 0}}, 10, part);
  k.rod({0.20f, 0.84f, -2.12f}, {0.20f, 0.84f, -2.52f}, 0.010f, 6, steel);
  // ---- the engine breathes in at both sides of the hump, behind a grille
  const int a1 = k.mark();
  // ---- and all of that on the left as well (its gun spins by itself)
  k.mirror(a0, half0);
  k.again(half0, half1, scaling({-1, 1, 1}));
  for (int q = k.mark() - (half1 - half0); q < k.mark(); q++) if (k.parts[q].bone == CB_SPIN2) k.parts[q].bone = CB_SPIN1;
  k.mirror(half1, a1);

  // ---------------------------------------------------------------- what is only once
  // ---- the post between the panes, the blades that cut wires
  { std::vector<vec3> l; for (int i = 0; i <= 12; i++) { const float z = mixf(-2.24f, -1.42f, i / 12.0f); l.push_back({0, s.f.top(z) + 0.002f, z}); } k.tube(l, 0.017f, 6, part); }
  k.sheet({0, 1.90f, -1.40f}, {0, 0, -1}, {0, 1, 0}, {{-0.16f, 0.0f}, {0.05f, -0.09f}, {0.16f, 0.20f}, {0.12f, 0.21f}, {-0.02f, 0.05f}}, -0.007f, 0.007f, 0.003f, part, part, part);
  k.sheet({0, 0.62f, -1.62f}, {0, 0, -1}, {0, 1, 0}, {{-0.12f, 0.04f}, {0.08f, 0.09f}, {0.20f, -0.20f}, {0.16f, -0.21f}, {0.02f, -0.02f}}, -0.007f, 0.007f, 0.003f, part, part, part);
  // (its very tip, where the skin does not quite close)
  k.skin(10, 6, [](float u, float v) { const float a = u * TAU, b = (v - 0.5f) * PI; return vec3(std::cos(b) * std::cos(a) * 0.034f, std::sin(b) * 0.060f, std::cos(b) * std::sin(a) * 0.022f) + vec3(0, 1.13f, -2.350f); }, part, 1.0f, -1, 5, 3);
  // ---- an eye under its nose
  k.lathe({0, 0.80f, -2.02f}, {0, -1, 0}, {{0, 0.085f}, {0.05f, 0.085f}, {0.05f, 0.06f}}, 14, part);
  k.skin(18, 10, [](float u, float v) { const float a = u * TAU, b = (v - 0.5f) * PI; return vec3(std::cos(b) * std::cos(a), std::sin(b), std::cos(b) * std::sin(a)) * 0.125f + vec3(0, 0.665f, -2.02f); }, part, 1.1f, -1, 8, 6);
  for (auto [x, y, r] : {std::tuple{-0.040f, 0.030f, 0.042f}, {0.045f, 0.010f, 0.030f}, {0.0f, -0.050f, 0.026f}}) k.lathe({x, 0.665f + y, -2.115f}, {0, 0, -1}, {{0, r * 1.15f}, {0.030f, r * 1.12f}, {0.032f, r * 0.9f}, {0.022f, r * 0.88f}, {0.022f, 0}}, 14, darkGlass({0.020f, 0.010f, 0.016f}), 1.4f);
  lamp(k, {0, 0.665f, -1.70f}, {0, -0.45f, -1}, 0.062f, 1, part, lampGlass(), 1);
  // ---- the hump over the engine, open to the front; the mast out of it
  const int h0 = k.mark();
  k.solid({{0.20f, 2.02f, -0.66f}, {0.27f, 2.00f, -0.40f}, {0.27f, 2.00f, 0.85f}, {0.13f, 1.98f, 1.42f}, {0.16f, 2.28f, -0.56f}, {0.21f, 2.36f, -0.30f}, {0.21f, 2.36f, 0.42f}, {0.17f, 2.24f, 0.92f}, {0.07f, 2.05f, 1.42f}},
          {{0, 4, ~4, ~0}, {0, 1, 5, 4}, {1, 2, 7, 6, 5}, {2, 3, 8, 7}, {4, 5, ~5, ~4}, {5, 6, ~6, ~5}, {6, 7, ~7, ~6}, {7, 8, ~8, ~7}, {3, 8, ~8, ~3}, {0, 1, 2, 3, ~3, ~2, ~1, ~0}}, 0.020f, skin, 1.1f, 0.03f);
  (void)h0;
  k.sheet({0, 2.155f, -0.632f}, {-1, 0, 0}, {0, 0.93f, 0.36f}, rect(-0.155f, -0.095f, 0.155f, 0.095f, 0.03f), -0.01f, 0.012f, 0.004f, [](const Dot& d) { Look l = gunSteel(112)(d); const float x = std::fmod(d.at.x / 0.014f, 1.0f), y = std::fmod(d.at.y / 0.014f, 1.0f); if (x > 0.28f && y > 0.28f) { l.c = vec3(0.003f); l.metal = 0; l.rough = 1; l.h = -5; } return l; }, part, {}, 1.4f);
  drawn.loop({{0.215f, 2.20f, 0.0f}, {0.215f, 2.20f, 0.38f}, {0.255f, 2.06f, 0.38f}, {0.255f, 2.06f, 0.0f}}); drawn.gap({0.21f, 2.36f, 0.42f}, {-0.21f, 2.36f, 0.42f}, false); drawn.screws({0.17f, 2.36f, -0.26f}, {0.17f, 2.36f, 0.38f});
  for (float x : {-0.09f, 0.09f}) k.boxOf({x - 0.035f, 2.352f, 0.05f}, {x + 0.035f, 2.372f, 0.13f}, 0.004f, dark);
  // ---- the pipe it blows out of, under the boom
  k.tube(curve({{0, 1.36f, 1.05f}, {0, 1.24f, 1.36f}, {0, 1.16f, 1.60f}}, 0.06f), [](float t) { return 0.150f - 0.022f * t; }, 16, bareSteel(113, {0.16f, 0.12f, 0.09f}, 0.55f), 1, false, 0.82f);
  k.lathe({0, 1.170f, 1.575f}, normalize(vec3(0, -0.33f, 1)), {{0, 0.118f}, {0, 0}}, 16, dark, 0.5f);
  // ---- the boom, the fins, the T
  k.tube({{0, 1.795f, 1.50f}, {0, 1.82f, 2.2f}, {0, 1.86f, 3.2f}, {0, 1.905f, 4.2f}, {0, 1.925f, 4.72f}}, [](float t) { return 0.190f - 0.108f * t; }, 18, skin, 1.1f);
  for (float z : {2.05f, 2.9f, 3.75f}) { const float r = 0.190f - 0.108f * (z - 1.5f) / 3.24f; for (int i = 0; i < 12; i++) { const float a = TAU * i / 12, b = TAU * (i + 1) / 12, y = 1.795f + (z - 1.5f) * 0.0404f; drawn.gap({std::cos(a) * r, y + std::sin(a) * r, z}, {std::cos(b) * r, y + std::sin(b) * r, z}, false, 0.004f); drawn.rivets({std::cos(a) * r, y + std::sin(a) * r, z + 0.02f}, {std::cos(b) * r, y + std::sin(b) * r, z + 0.02f}, false, 0.004f); } }
  k.lathe({0, 1.93f, 4.66f}, {0, 0, 1}, {{0, 0.085f}, {0.05f, 0.105f}, {0.18f, 0.112f}, {0.28f, 0.085f}, {0.33f, 0.04f}, {0.34f, 0}}, 16, part);
  auto fin = [&](vec3 a, float ca, vec3 b, float cb, float thick, const Paint& p) {   // (a thin wing from a to b; ca, cb: how deep it is there, back from its front edge)
    const vec3 l = normalize(b - a), n = normalize(cross(l, vec3(0, 0, 1)));
    std::vector<vec3> v;
    for (int e = 0; e < 2; e++) { const vec3 o = e ? b : a; const float c = e ? cb : ca, t = thick * (e ? 0.75f : 1); v.push_back(o); v.push_back(o + vec3(0, 0, c * 0.28f) + n * t); v.push_back(o + vec3(0, 0, c)); v.push_back(o + vec3(0, 0, c * 0.28f) - n * t); }
    k.solid(v, {{0, 1, 5, 4}, {1, 2, 6, 5}, {2, 3, 7, 6}, {3, 0, 4, 7}, {0, 1, 2, 3}, {4, 5, 6, 7}}, 0.005f, p, 1.1f, 0.012f, false);
  };
  fin({0, 1.95f, 4.18f}, 0.62f, {0, 2.74f, 4.52f}, 0.40f, 0.030f, skin); fin({0, 1.90f, 4.22f}, 0.55f, {0, 1.42f, 4.62f}, 0.30f, 0.026f, skin);
  fin({-0.90f, 2.755f, 4.52f}, 0.36f, {0.90f, 2.755f, 4.52f}, 0.36f, 0.024f, skin);
  for (float x : {-0.91f, 0.91f}) { fin({x, 2.755f, 4.52f}, 0.34f, {x, 3.00f, 4.62f}, 0.21f, 0.013f, skin); fin({x, 2.755f, 4.52f}, 0.34f, {x, 2.49f, 4.63f}, 0.20f, 0.013f, skin); }
  k.tube(bent({{0, 1.44f, 4.66f}, {0, 1.33f, 4.74f}, {0, 1.33f, 4.98f}}, 0.06f), 0.012f, 6, part);
  k.lathe({0, 2.79f, 4.70f}, {0, 1, 0}, {{0, 0.028f}, {0.03f, 0.026f}, {0.045f, 0.016f}, {0.045f, 0}}, 10, plain({0.40f, 0.03f, 0.02f}, 0.3f, 114, 0.2f), 1.2f);
  drawn.mark("danger", {0.13f, 1.985f, 4.28f}, {0, 0, -1}, {0, -1, 0}, 0.75f, vec3(-1.0f), 0.3f); drawn.mark("danger", {-0.13f, 1.985f, 3.82f}, {0, 0, 1}, {0, -1, 0}, 0.75f, vec3(-1.0f), 0.3f);
  // ---- inside: a floor, two seats and a wall behind them, what they read, what they steer by
  k.solid({{0.56f, 0.72f, -1.96f}, {0.62f, 0.72f, -1.30f}, {0.62f, 0.745f, 0.50f}, {0.56f, 0.70f, -1.96f}, {0.62f, 0.70f, -1.30f}, {0.62f, 0.70f, 0.50f}}, {{0, 1, 2, ~2, ~1, ~0}, {3, 4, 5, ~5, ~4, ~3}, {0, 1, 4, 3}, {1, 2, 5, 4}, {0, 3, ~3, ~0}, {2, 5, ~5, ~2}}, 0, inside, 0.6f, 0);
  k.solid({{0.60f, 0.74f, -0.47f}, {0.62f, 1.10f, -0.47f}, {0.56f, 1.86f, -0.45f}, {0.60f, 0.74f, -0.42f}, {0.62f, 1.10f, -0.42f}, {0.56f, 1.86f, -0.40f}}, {{0, 1, 2, ~2, ~1, ~0}, {3, 4, 5, ~5, ~4, ~3}, {0, 1, 4, 3}, {1, 2, 5, 4}, {2, 5, ~5, ~2}, {0, 3, ~3, ~0}}, 0, inside, 0.6f, 0);
  const int c0 = k.mark();
  k.boxOf({0.12f, 0.80f, -1.24f}, {0.56f, 0.89f, -0.82f}, 0.030f, seat); k.box({0.34f, 1.20f, -0.70f}, {0.215f, 0.36f, 0.045f}, 0.030f, seat, axisAngle({1, 0, 0}, 0.13f)); k.boxOf({0.15f, 0.74f, -1.18f}, {0.53f, 0.81f, -0.78f}, 0.010f, inside);
  k.tube(bent({{0.34f, 0.74f, -1.46f}, {0.34f, 0.98f, -1.44f}, {0.34f, 1.08f, -1.38f}}, 0.08f), 0.013f, 6, gun); k.lathe({0.34f, 1.05f, -1.395f}, {0, 1, 0.45f}, {{0, 0.018f}, {0.05f, 0.022f}, {0.10f, 0.018f}, {0.10f, 0}}, 8, plain({0.015f, 0.015f, 0.015f}, 0.6f), 1.2f);
  k.tube({{0.085f, 0.76f, -0.80f}, {0.085f, 0.92f, -1.14f}}, 0.014f, 6, gun);
  k.boxOf({0.40f, 0.76f, -1.82f}, {0.50f, 0.86f, -1.78f}, 0.008f, gun); k.boxOf({0.20f, 0.76f, -1.82f}, {0.30f, 0.86f, -1.78f}, 0.008f, gun);
  k.boxOf({0.06f, 0.76f, 0.02f}, {0.58f, 0.90f, 0.44f}, 0.02f, inside);
  k.mirror(c0);
  k.solid({{0.16f, 0.74f, -1.92f}, {0.20f, 1.16f, -1.86f}, {0.20f, 1.22f, -1.80f}, {0.16f, 0.74f, -1.66f}, {0.20f, 1.18f, -1.68f}}, {{0, 1, ~1, ~0}, {1, 2, ~2, ~1}, {2, 4, ~4, ~2}, {4, 3, ~3, ~4}, {0, 1, 2, 4, 3}, {0, 3, ~3, ~0}}, 0.012f, inside);
  k.sheet({0, 1.00f, -1.664f}, {1, 0, 0}, {0, 1, -0.05f}, rect(-0.185f, -0.13f, 0.185f, 0.16f, 0.02f), -0.004f, 0.006f, 0.002f, [inside](const Dot& d) {
    Look l = inside(d); l.c = vec3(0.012f); l.rough = 0.5f;
    // (two screens, six dials)
    const float x = d.at.x - 0.185f, y = d.at.y;
    for (float q : {-0.093f, 0.093f}) if (std::fabs(x - q) < 0.076f && std::fabs(y - 0.085f) < 0.062f) { l.c = vec3(0.006f, 0.030f, 0.012f); l.rough = 0.12f; const float g = std::fabs(y - 0.085f - 0.25f * (x - q)); if (g < 0.0020f || std::fabs(std::hypot(x - q, y - 0.085f) - 0.036f) < 0.0016f) l.c = vec3(0.05f, 0.55f, 0.14f); if (std::fmod(y * 90, 1.0f) < 0.16f && std::fabs(std::fabs(x - q) - 0.060f) < 0.009f) l.c = vec3(0.04f, 0.40f, 0.11f); }
    for (int i = 0; i < 6; i++) { const vec2 c{-0.15f + 0.06f * i, 0.215f}; const float r = std::hypot(x - c.x, y - c.y); if (r < 0.0245f) { l.c = vec3(0.006f); l.rough = 0.15f; l.h = -1.5f; if (r > 0.0185f && std::fmod((std::atan2(y - c.y, x - c.x) + PI) * 3.8f, 1.0f) < 0.3f) l.c = vec3(0.55f); const float a = i * 1.1f + 0.6f, u = (x - c.x) * std::cos(a) + (y - c.y) * std::sin(a), w = std::fabs((x - c.x) * -std::sin(a) + (y - c.y) * std::cos(a)); if (u > -0.003f && u < 0.016f && w < 0.0013f) l.c = vec3(0.75f, 0.74f, 0.66f); } else if (r < 0.0275f) l.c = vec3(0.05f), l.h = 1; }
    return l;
  }, inside, {}, 1.6f);
  // ---------------------------------------------------------------- what turns over it
  k.bone = CB_ROTOR;
  const vec3 H = D.hub;
  k.lathe({H.x, 2.30f, H.z}, {0, 1, 0}, {{0, 0.110f}, {0.06f, 0.100f}, {0.10f, 0.055f}, {0.30f, 0.050f}, {0.31f, 0.085f}, {0.34f, 0.090f}, {0.36f, 0.055f}, {0.43f, 0.055f}, {0.44f, 0.130f}, {0.48f, 0.140f}, {0.53f, 0.130f}, {0.55f, 0.075f}, {0.58f, 0.050f}, {0.58f, 0}}, 20, part);
  const int r0 = k.mark();
  {
    const mat4 was = k.at;
    k.at = translation(H);
    k.boxOf({-0.032f, -0.028f, 0.10f}, {0.032f, 0.028f, 0.40f}, 0.010f, gun); k.boxOf({-0.050f, -0.012f, 0.34f}, {0.050f, 0.016f, 0.58f}, 0.006f, gun);
    k.rod({0.055f, -0.26f, 0.045f}, {0.075f, -0.020f, 0.16f}, 0.008f, 5, steel); k.bolts({{{-0.02f, 0.016f, 0.44f}, {0, 1, 0}}, {{0.02f, 0.016f, 0.52f}, {0, 1, 0}}}, 0.011f, steel);
    // (the blade: it hangs a little)
    const int N = 7;
    std::vector<vec3> v; std::vector<std::vector<int>> f;
    for (int i = 0; i <= N; i++) {
      const float t = (float)i / N, z = mixf(0.50f, D.blade, t), y = -0.012f - 0.17f * t * t, tw = 0.10f * (1 - t), c = i ? 0.092f : 0.055f;
      auto q = [&](float x, float h) { return vec3(x * std::cos(tw) - h * std::sin(tw), y + x * std::sin(tw) + h * std::cos(tw), z); };
      for (vec3 p : {q(-c, 0), q(-c * 0.35f, 0.0105f), q(c, 0.001f), q(-c * 0.35f, -0.0075f)}) v.push_back(p);
      if (i) for (int e = 0; e < 4; e++) f.push_back({(i - 1) * 4 + e, (i - 1) * 4 + (e + 1) % 4, i * 4 + (e + 1) % 4, i * 4 + e});
    }
    f.push_back({0, 1, 2, 3}); f.push_back({N * 4, N * 4 + 1, N * 4 + 2, N * 4 + 3});
    k.hard = true; k.keep = true;
    k.solid(v, f, 0, blade, 0.8f, 0, false);
    k.hard = false; k.keep = false;
    k.at = was;
  }
  const int r1 = k.mark();
  for (int i = 1; i < 5; i++) k.again(r0, r1, trs(H, axisAngle({0, 1, 0}, TAU * i / 5)) * translation(-H));
  k.bone = CB_TAIL;
  const vec3 T = D.tail;
  k.lathe({-0.06f, T.y, T.z}, {-1, 0, 0}, {{0, 0.040f}, {0.10f, 0.036f}, {0.11f, 0.062f}, {0.19f, 0.060f}, {0.21f, 0.035f}, {0.21f, 0}}, 14, part);
  const int t0 = k.mark();
  k.keep = true;
  k.solid({{T.x - 0.008f, T.y + 0.05f, T.z - 0.028f}, {T.x + 0.008f, T.y + 0.05f, T.z - 0.016f}, {T.x, T.y + 0.05f, T.z + 0.030f}, {T.x - 0.006f, T.y + D.blade2, T.z - 0.052f}, {T.x + 0.006f, T.y + D.blade2, T.z - 0.030f}, {T.x, T.y + D.blade2, T.z + 0.045f}}, {{0, 1, 4, 3}, {1, 2, 5, 4}, {2, 0, 3, 5}, {0, 1, 2}, {3, 4, 5}}, 0, blade, 1, 0, false);
  k.keep = false;
  const int t1 = k.mark();
  for (int i = 1; i < 4; i++) k.again(t0, t1, trs(T, axisAngle({1, 0, 0}, TAU * i / 4 + (i & 1 ? 0.25f : 0))) * translation(-T));
  k.bone = CB_HULL;
}

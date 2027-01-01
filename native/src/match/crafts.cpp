// What each of them is like, in numbers (craft.h), and what a line meets of one.
#include "craft.h"

// (a tank's road wheels: one side and the other)
#define PAIR(x, y, z) {-(x), y, z}, {x, y, z}

const CraftDef CRAFTS[CRAFT_KINDS] = {
    // ---------------------------------------------------------------- four wheels, a gun on its roof
    {"jeep", "Humvee", 3300, 520, {0, 0.84f, 0.0f}, {1.05f, 0.62f, 2.15f},
     4, {PAIR(0.91f, 0.47f, -1.74f), PAIR(0.91f, 0.47f, 1.54f)}, 0.47f, 0.17f, 0.13f, false,
     27000, 210000, 27, 8, 0.60f, 0.46f,
     6, {{-0.60f, -1.86f, 0.50f}, {0.60f, -1.86f, 0.50f}, {-0.60f, 0, 0.50f}, {0.60f, 0, 0.50f}, {-0.60f, 1.82f, 0.50f}, {0.60f, 1.82f, 0.50f}},
     0.48f, 1.90f, 1.10f, -2.44f, 2.36f,
     7, {{{0, 0.88f, -1.64f}, {1.06f, 0.36f, 0.78f}, -1}, {{0, 1.18f, 0.06f}, {1.06f, 0.70f, 0.92f}, -1}, {{0, 1.13f, 1.36f}, {1.04f, 0.60f, 0.38f}, -1}, {{0, 1.05f, 2.02f}, {1.04f, 0.50f, 0.30f}, -1},
         {{0, 2.17f, -0.66f}, {0.52f, 0.25f, 0.04f}, 0}, {{-0.54f, 2.13f, -0.20f}, {0.03f, 0.21f, 0.42f}, 0}, {{0.54f, 2.13f, -0.20f}, {0.03f, 0.21f, 0.42f}, 0}},
     1, {{-1, {0, 0, 0.44f}, {0, 2.26f, -0.62f}, {0, 0.02f, -1.36f}, 0, 4, 4, 0.24f, 0.75f, 3.4f, 2.6f, CI_HEAVY, 0, {}, false, false, 0, 0, 0, 0}},
     5, {{"Driver", SJ_DRIVES, SP_WHEEL, -1, {-0.50f, 0.95f, -0.08f}, 0, -1, 1.9f, 1.9f}, {"Gunner", SJ_GUNS, SP_STANDS, 0, {0, 0.76f, 0.18f}, 0, 0, 4, 4}, {"Passenger", SJ_RIDES, SP_SITS, -1, {0.50f, 0.95f, -0.08f}, 0, -1, 0.5f, 2.2f},
         {"Rear left", SJ_RIDES, SP_SITS, -1, {-0.54f, 0.95f, 0.82f}, 0, -1, 2.4f, 0.4f}, {"Rear right", SJ_RIDES, SP_SITS, -1, {0.54f, 0.95f, 0.82f}, 0, -1, 0.4f, 2.4f}},
     {}, {}, 0, 0, {-0.50f, 1.17f, -0.50f}, {0, 0.52f, 0.854f}, {{0.80f, 0.50f, 2.30f}, {}}, {{-0.60f, 0.90f, -2.30f}, {0.60f, 0.90f, -2.30f}}, {{-0.90f, 1.16f, 2.33f}, {0.90f, 1.16f, 2.33f}}, {}},
    // ---------------------------------------------------------------- two wheels
    {"bike", "Dirt bike", 260, 150, {0, 0.60f, 0.02f}, {0.30f, 0.50f, 0.85f},
     2, {{0, 0.34f, -0.84f}, {0, 0.34f, 0.66f}}, 0.34f, 0.15f, 0.13f, false,
     2600, 42000, 31, 4, 0.62f, 0.42f,
     3, {{0, -0.70f, 0.24f}, {0, -0.05f, 0.24f}, {0, 0.58f, 0.24f}},
     0.30f, 1.05f, 0.40f, -1.22f, 1.02f,
     1, {{{0, 0.60f, -0.10f}, {0.20f, 0.42f, 1.06f}, -1}},
     0, {},
     2, {{"Rider", SJ_DRIVES, SP_BARS, -1, {0, 1.00f, 0.20f}, 0, -1, 1.6f, 1.6f}, {"Passenger", SJ_RIDES, SP_PILLION, -1, {0, 1.03f, 0.56f}, 0, -1, 2.3f, 2.3f}},
     {}, {}, 0, 0, {0, 1.10f, -0.46f}, {0, 0.906f, 0.423f}, {{0.17f, 0.84f, 0.82f}, {}}, {{0, 0.92f, -0.66f}, {0, 0.92f, -0.66f}}, {{0, 0.89f, 0.98f}, {0, 0.89f, 0.98f}}, {}},
    // ---------------------------------------------------------------- on tracks
    {"tank", "Tank", 56000, 1300, {0, 1.05f, 0.05f}, {1.70f, 0.85f, 3.5f},
     14, {PAIR(1.43f, 0.41f, -2.30f), PAIR(1.43f, 0.41f, -1.525f), PAIR(1.43f, 0.41f, -0.75f), PAIR(1.43f, 0.41f, 0.025f), PAIR(1.43f, 0.41f, 0.80f), PAIR(1.43f, 0.41f, 1.575f), PAIR(1.43f, 0.41f, 2.35f)}, 0.41f, 0.17f, 0.15f, true,
     520000, 1250000, 15.5f, 7, 0.78f, 0.92f,
     8, {{-0.98f, -2.98f, 0.86f}, {0.98f, -2.98f, 0.86f}, {-0.98f, -1.0f, 0.86f}, {0.98f, -1.0f, 0.86f}, {-0.98f, 1.0f, 0.86f}, {0.98f, 1.0f, 0.86f}, {-0.98f, 3.02f, 0.86f}, {0.98f, 3.02f, 0.86f}},
     0.47f, 1.46f, 1.85f, -3.95f, 3.92f,
     5, {{{0, 0.90f, -0.05f}, {1.83f, 0.40f, 3.75f}, -1}, {{0, 1.38f, 1.20f}, {1.72f, 0.10f, 2.65f}, -1}, {{0, 1.90f, -0.95f}, {1.42f, 0.40f, 1.30f}, 0}, {{0, 1.95f, 1.35f}, {1.62f, 0.46f, 1.30f}, 0}, {{0, 1.92f, -3.10f}, {0.16f, 0.16f, 1.10f}, 0}},
     2, {{-1, {0, 0, -0.10f}, {0, 1.92f, -1.70f}, {0, 0, -4.95f}, 0, 4, 4, 0.16f, 0.34f, 0.85f, 0.45f, CI_CANNON, CI_COAX, {0.34f, 0.04f, -0.72f}, false, false, 1, 0, 3.6f, 0},
         {0, {0.56f, 0, 0.36f}, {0, 2.86f, -0.62f}, {0, 0.02f, -1.36f}, 0, 4, 4, 0.20f, 0.95f, 3.6f, 3.0f, CI_HEAVY, 0, {}, false, false, 0, 0, 0, 0}},
     4, {{"Driver", SJ_DRIVES, SP_INSIDE, -1, {0, 1.10f, 0}, 0, 0, 4, 4}, {"Gunner", SJ_GUNS, SP_STANDS, 1, {0, 1.36f, 0.16f}, 0, 1, 4, 4}, {"Rider", SJ_RIDES, SP_EDGE, -1, {-1.50f, 1.60f, 3.30f}, PI / 2, -1, 1.6f, 1.6f}, {"Rider", SJ_RIDES, SP_EDGE, -1, {1.50f, 1.60f, 3.30f}, -PI / 2, -1, 1.6f, 1.6f}},
     {}, {}, 0, 0, {}, {}, {{-0.45f, 1.20f, 3.95f}, {0.45f, 1.20f, 3.95f}}, {{-1.35f, 1.30f, -3.55f}, {1.35f, 1.30f, -3.55f}}, {{-1.62f, 1.22f, 3.98f}, {1.62f, 1.22f, 3.98f}},
     {1.43f, 0.62f, {-3.18f, 0.80f}, {3.24f, 0.84f}, 0.31f, 0.33f, 0.33f, 1.10f, 80}},
    // ---------------------------------------------------------------- in the air: a small one that hunts, miniguns and rockets on two stubs of wings, both of whoever flies it
    {"wasp", "Helicopter", 2200, 560, {0, 1.30f, -0.05f}, {0.95f, 0.85f, 1.7f},
     4, {PAIR(1.02f, 0.04f, -1.35f), PAIR(1.02f, 0.04f, 0.95f)}, 0.04f, 0.09f, 0.10f, false,
     0, 0, 60, 20, 0, 0.35f,
     5, {{0, -1.6f, 0.70f}, {0, -0.3f, 1.50f}, {0, 0.9f, 0.62f}, {0, 2.6f, 0.32f}, {0, 4.5f, 0.40f}},
     0.45f, 2.30f, 0.98f, -2.40f, 5.05f,
     5, {{{0, 1.30f, -0.75f}, {0.70f, 0.76f, 1.55f}, -1}, {{0, 1.62f, 1.10f}, {0.42f, 0.52f, 0.50f}, -1}, {{0, 1.05f, -0.15f}, {1.92f, 0.20f, 0.62f}, -1}, {{0, 1.88f, 3.10f}, {0.16f, 0.18f, 1.75f}, -1}, {{0, 2.20f, 4.60f}, {0.16f, 0.72f, 0.42f}, -1}},
     1, {{-1, {0, 0, 0}, {0, 1.02f, 0}, {1.20f, -0.14f, -1.28f}, 0, 0.09f, 0.09f, 0.20f, 0.10f, 3, 3, CI_DOOR, CI_ROCKETS, {1.68f, -0.06f, -1.05f}, true, true, 0, 14, 0, 9, 0.42f}},
     4, {{"Pilot", SJ_DRIVES, SP_STICK, -1, {0.34f, 0.91f, -1.02f}, 0, 0, 2, 2}, {"Copilot", SJ_RIDES, SP_SITS, -1, {-0.34f, 0.91f, -1.02f}, 0, -1, 1.9f, 0.5f}, {"Left door", SJ_RIDES, SP_EDGE, -1, {-0.50f, 1.02f, 0.10f}, PI / 2, -1, 1.2f, 1.2f}, {"Right door", SJ_RIDES, SP_EDGE, -1, {0.50f, 1.02f, 0.10f}, -PI / 2, -1, 1.2f, 1.2f}},
     {0, 2.78f, -0.10f}, {-0.24f, 2.02f, 4.80f}, 4.25f, 0.68f, {}, {}, {{0, 1.18f, 1.62f}, {}}, {{0, 0.70f, -2.05f}, {0, 0.70f, -2.05f}}, {{-0.70f, 1.2f, 0.3f}, {0.70f, 1.2f, 0.3f}}, {}},
    // ---------------------------------------------------------------- ...and one that is fast: it goes straight up, and flies on its wings from there
    {"jet", "Jet", 9000, 560, {0, 1.45f, 0.55f}, {1.9f, 0.7f, 3.4f},
     3, {{0, 0.27f, -3.60f}, PAIR(1.55f, 0.27f, 1.30f)}, 0.27f, 0.16f, 0.12f, false,
     0, 0, 92, 10, 0, 0.35f,
     6, {{0, -4.6f, 0.60f}, {0, -2.4f, 0.90f}, {0, 0.2f, 1.60f}, {0, 2.4f, 1.90f}, {-2.6f, 2.0f, 0.90f}, {2.6f, 2.0f, 0.90f}},
     0.75f, 2.30f, 1.60f, -6.90f, 6.40f,
     7, {{{0, 1.38f, -4.00f}, {0.50f, 0.48f, 2.85f}, -1}, {{0, 1.95f, -3.10f}, {0.40f, 0.34f, 1.30f}, -1}, {{0, 1.45f, 1.55f}, {1.24f, 0.56f, 4.40f}, -1}, {{0, 1.76f, 1.55f}, {4.50f, 0.09f, 1.55f}, -1}, {{0, 1.57f, 5.55f}, {2.75f, 0.07f, 0.85f}, -1},
         {{-1.18f, 2.55f, 5.10f}, {0.08f, 0.90f, 0.85f}, -1}, {{1.18f, 2.55f, 5.10f}, {0.08f, 0.90f, 0.85f}, -1}},
     1, {{-1, {0, 0, 0}, {0, 1.35f, 0}, {1.02f, 0.58f, -1.40f}, 0, 0.05f, 0.05f, 0.05f, 0.05f, 3, 3, CI_JETGUN, CI_ROCKETS, {3.10f, -0.32f, 0.35f}, false, true, 0, 16, 0, 10, 0.16f}},
     1, {{"Pilot", SJ_DRIVES, SP_STICK, -1, {0, 1.34f, -3.30f}, 0, 0, 2, 2}},
     {}, {}, 0, 0, {}, {}, {{-0.47f, 1.47f, 6.10f}, {0.47f, 1.47f, 6.10f}}, {{0, 0.76f, -3.60f}, {0, 0.76f, -3.60f}}, {{-4.55f, 1.73f, 2.75f}, {4.55f, 1.73f, 2.75f}}, {}},
};

bool craftMade[CRAFT_KINDS] = {true, true, true, true, true};
static bool meets(vec3 o, vec3 d, vec3 h, float far, float& t, vec3& n) {
  float t0 = 0, t1 = far;
  int by = -1;
  for (int k = 0; k < 3; k++) {
    if (std::fabs(d[k]) < 1e-7f) { if (std::fabs(o[k]) > h[k]) return false; continue; }
    float a = (-h[k] - o[k]) / d[k], b = (h[k] - o[k]) / d[k];
    if (a > b) std::swap(a, b);
    if (a > t0) t0 = a, by = k;
    t1 = std::min(t1, b);
    if (t0 > t1) return false;
  }
  t = t0; n = {};
  if (by >= 0) n[by] = d[by] > 0 ? -1.0f : 1.0f; else n = -d;
  return true;
}
bool hitCraft(const CraftNow& c, vec3 o, vec3 d, float far, float& t, vec3* n, int* box) {
  const CraftDef& D = c.d();
  // (quickly: does it come anywhere near)
  const float reach = std::max(D.rear, -D.front) + 1.5f, b = clampv(dot(c.p - o, d), 0.0f, far);
  if (length2(c.p - (o + d * b)) > reach * reach) return false;
  bool hit = false;
  t = far;
  for (int k = 0; k < D.boxes; k++) {
    const auto& B = D.box[k];
    const quat q = B.on >= 0 ? c.q * c.turned(B.on) : c.q;
    const vec3 at = c.at(B.on >= 0 ? c.axis(B.on) + rotate(c.turned(B.on), B.c) : B.c);
    float u;
    vec3 k_;
    if (!meets(rotate(conj(q), o - at), rotate(conj(q), d), B.h, t, u, k_) || u >= t) continue;
    t = u; hit = true;
    if (n) *n = rotate(q, k_);
    if (box) *box = k;
  }
  return hit;
}
float nearCraft(const CraftNow& c, vec3 p) {
  const CraftDef& D = c.d();
  float best = 1e9f;
  for (int k = 0; k < D.boxes; k++) {
    const auto& B = D.box[k];
    const quat q = B.on >= 0 ? c.q * c.turned(B.on) : c.q;
    const vec3 at = c.at(B.on >= 0 ? c.axis(B.on) + rotate(c.turned(B.on), B.c) : B.c), l = vabs(rotate(conj(q), p - at)) - B.h;
    best = std::min(best, length(vmax(l, vec3(0.0f))));
  }
  return best;
}

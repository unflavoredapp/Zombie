// The guns with an AR-15 under them: an M4A1 as issued lately (long four-sided rail, folding sights), and what of it others have as well.
#include "moves.h"

struct ArLook { Finish rec, steel, poly; };
// the upper half: z 0 its front face, 1.98 its back; open on its right where cases come out
static void arUpper(Make& k, const ArLook& o) {
  const Paint p = finish(o.rec), st = finish(o.steel), dark = hole();
  // (cut across: flat underneath, round about the barrel's line, a neck up to the rail)
  auto section = [](float grow) { return mirrored({{0.000f, 0.212f, 0}, {0.082f, 0.212f, 0.010f}, {0.100f + grow, 0.150f, 0.02f}, {0.146f + grow, 0.070f, 0.05f}, {0.150f + grow, -0.020f, 0.03f}, {0.134f + grow, -0.080f, 0.02f}, {0.122f + grow, -0.126f, 0.004f}, {0.000f, -0.126f, 0}}, 3); };
  along(k, section(0), 0.0f, 0.440f, 0.006f, p, 1.1f, true, false);
  along(k, section(0), 1.180f, 1.980f, 0.006f, p, 1.1f, false, true);
  // between them its right side is open from 0.058 down to -0.078: what is left of it, as thick as it is there
  {
    std::vector<vec2> l = section(0), c;
    // (from the lower lip of the opening, round by the foot and the left, over the top, to its upper lip; and back inside)
    std::vector<vec2> ring;
    const int n = (int)l.size();
    auto cutAt = [&](float y, bool up) { for (int i = 0; i < n; i++) { const vec2 a = l[i], b = l[(i + 1) % n]; if (a.x > 0.05f && b.x > 0.05f && ((a.y - y) * (b.y - y) <= 0) && std::fabs(a.y - b.y) > 1e-6f) { const float t = (y - a.y) / (b.y - a.y); return std::pair{i, vec2(mixf(a.x, b.x, t), y)}; } } (void)up; return std::pair{0, l[0]}; };
    float area = 0; for (int i = 0; i < n; i++) area += cross(l[i], l[(i + 1) % n]);
    if (area > 0) std::reverse(l.begin(), l.end());      // (now with the clock: down its right side first)
    const auto hi = cutAt(0.062f, true), lo = cutAt(-0.078f, false);
    ring.push_back(lo.second);
    for (int i = lo.first + 1; i < lo.first + 1 + n; i++) { if (i % n == (hi.first + 1) % n) break; ring.push_back(l[i % n]); }
    ring.push_back(hi.second);
    std::vector<vec2> in;
    for (auto& q : ring) { const float r = std::max(0.02f, length(q)); in.push_back(q * std::max(0.0f, 1 - 0.022f / r)); }
    in.front() = {lo.second.x - 0.022f, lo.second.y}; in.back() = {hi.second.x - 0.022f, hi.second.y};
    std::vector<vec2> all = ring;
    for (size_t i = in.size(); i--;) all.push_back(in[i]);
    k.plate(all, 0.440f, 1.180f, 0, {}, p, {}, 1.1f);
    k.boxOf({-0.118f, -0.120f, 0.440f}, {-0.1f, 0.10f, 1.180f}, 0, dark, 0.3f);
  }
  // what throws the cases forward, and the lip its cover hangs by
  k.solid({{0.140f, 0.070f, 1.170f}, {0.214f, 0.040f, 1.235f}, {0.214f, -0.030f, 1.235f}, {0.140f, -0.078f, 1.170f}, {0.140f, 0.075f, 1.400f}, {0.140f, -0.080f, 1.400f}, {0.196f, 0.030f, 1.290f}, {0.196f, -0.028f, 1.290f}}, {{0, 1, 2, 3}, {1, 6, 7, 2}, {6, 4, 5, 7}, {0, 4, 6, 1}, {3, 2, 7, 5}, {0, 3, 5, 4}}, 0.008f, p, 1.2f, 0.008f, false);
  k.boxOf({0.128f, -0.108f, 0.420f}, {0.162f, -0.084f, 1.200f}, 0.004f, p, 1);
  // the cover, hanging open
  const int was = k.bone;
  k.bone = GB_COVER;
  k.box({0.171f, -0.168f, 0.810f}, {0.0045f, 0.072f, 0.362f}, 0.003f, [=](const Dot& d) { Look l = st(d); const float y = d.p.y + 0.168f, z = d.p.z - 0.81f; if (std::fabs(z) < 0.28f && std::fabs(y) < 0.040f) l.h -= 2.2f * smooth(0.28f, 0.265f, std::fabs(z)) * smooth(0.040f, 0.030f, std::fabs(y)); return l; }, axisAngle({0, 0, 1}, 0.10f), 1);
  k.rod({0.158f, -0.096f, 0.400f}, {0.158f, -0.096f, 1.220f}, 0.010f, 8, st, 0.8f);
  k.boxOf({0.155f, -0.215f, 0.780f}, {0.172f, -0.185f, 0.840f}, 0.003f, st);
  k.bone = was;
  // the plunger that pushes its bolt home, and the swelling it is in
  k.lathe({0.118f, 0.010f, 1.500f}, {0.36f, 0, 0.93f}, {{0, 0}, {0.0f, 0.052f}, {0.03f, 0.062f}, {0.285f, 0.062f}, {0.300f, 0.055f}, {0.300f, 0}}, 18, p, 1.2f);
  k.lathe({0.118f + 0.300f * 0.36f, 0.010f, 1.500f + 0.300f * 0.93f}, {0.36f, 0, 0.93f}, {{0, 0.034f}, {0.045f, 0.034f}, {0.050f, 0.046f}, {0.092f, 0.046f}, {0.100f, 0.038f}, {0.100f, 0}}, 16, st, 1.3f);
  k.solid({{0.120f, 0.064f, 1.560f}, {0.212f, 0.058f, 1.760f}, {0.212f, -0.040f, 1.760f}, {0.120f, -0.046f, 1.560f}, {0.120f, 0.064f, 1.860f}, {0.120f, -0.046f, 1.860f}}, {{0, 1, 2, 3}, {1, 4, 5, 2}, {0, 4, 1}, {3, 2, 5}, {0, 3, 5, 4}}, 0.010f, p, 1, 0.006f, false);
  rail(k, 0.302f, 0.020f, 1.850f, p, 0, 0.106f, 1.1f);
}
// what runs in it: the bolt in its carrier
static void arBolt(Make& k, const Finish& f) {
  const int was = k.bone, g = k.group;
  k.bone = GB_BOLT; k.group = 2;
  const Paint p = finish(f);
  k.lathe({0, 0, 0.300f}, {0, 0, 1}, {{0, 0}, {0, 0.060f}, {0.055f, 0.066f}, {0.060f, 0.088f}, {0.130f, 0.090f}, {0.135f, 0.120f}, {0.58f, 0.124f}, {0.60f, 0.112f}, {0.74f, 0.112f}, {0.75f, 0.124f}, {1.60f, 0.124f}, {1.61f, 0}}, 20, [=](const Dot& d) { Look l = p(d); const float a = std::atan2(d.p.y, d.p.x), z = d.p.z; if (std::fabs(a + 0.15f) < 0.35f && z > 0.96f && z < 1.14f && std::fmod(z * 30 + 99, 1.0f) < 0.45f) l.h -= 4; if (std::fabs(std::hypot(z - 0.62f, a * 0.124f) - 0.045f) < 0.006f) l.h -= 3, l.c = l.c * 0.5f; return l; }, 1.0f);
  k.boxOf({-0.028f, 0.095f, 0.450f}, {0.028f, 0.168f, 1.050f}, 0.008f, p, 0.7f);
  k.bone = was; k.group = g;
}
static void arCharge(Make& k, const Finish& f) {
  const int was = k.bone;
  k.bone = GB_CHARGE;
  const Paint p = finish(f), r = finish(with(f, [](Finish& q) { q.skin = 3; }));
  k.boxOf({-0.045f, 0.138f, 1.20f}, {0.045f, 0.190f, 1.995f}, 0.008f, p, 0.7f);
  k.solid({{0.060f, 0.190f, 1.955f}, {0.185f, 0.176f, 1.985f}, {0.300f, 0.170f, 2.035f}, {0.300f, 0.170f, 2.085f}, {0.170f, 0.176f, 2.070f}, {0.060f, 0.190f, 2.070f}, {0.060f, 0.128f, 1.955f}, {0.185f, 0.130f, 1.985f}, {0.300f, 0.132f, 2.035f}, {0.300f, 0.132f, 2.085f}, {0.170f, 0.130f, 2.070f}, {0.060f, 0.128f, 2.070f}},
          {{0, 1, 2, 3, 4, 5, ~5, ~4, ~3, ~2, ~1, ~0}, {6, 7, 8, 9, 10, 11, ~11, ~10, ~9, ~8, ~7, ~6}, {0, 1, 7, 6}, {1, 2, 8, 7}, {2, 3, 9, 8}, {3, 4, 10, 9}, {4, 5, 11, 10}, {5, ~5, ~11, 11}, {0, ~0, ~6, 6}}, 0.007f, r, 1.2f, 0.006f);
  k.boxOf({-0.318f, 0.126f, 1.975f}, {-0.238f, 0.182f, 2.040f}, 0.008f, r, 1.2f);
  k.bone = was;
}
// the lower half: what the magazine goes into, the trigger in its guard, the ring for the tube behind
static void arLower(Make& k, GunPlaces& g, const ArLook& o, const char* textL, const char* textR) {
  const Paint p = finish(o.rec), st = finish(o.steel), dark = hole();
  // ---- the back of it: thinner than the well before it
  both(k, {{0.960f, -0.128f, 0}, {1.930f, -0.128f, 0}, {2.000f, -0.128f, 0.01f}, {2.020f, -0.170f, 0.03f}, {1.985f, -0.330f, 0.08f}, {1.900f, -0.365f, 0.05f}, {1.020f, -0.365f, 0}, {0.960f, -0.365f, 0}}, 0.0f, 0.114f, 0.010f, p, 1.1f);
  // ---- the well: four walls, its lip flared
  const std::vector<vec3> well{{0.030f, -0.128f, 0}, {1.000f, -0.128f, 0}, {1.000f, -0.400f, 0.02f}, {0.985f, -0.735f, 0.01f}, {1.000f, -0.790f, 0.015f}, {0.985f, -0.810f, 0.010f}, {0.262f, -0.842f, 0.010f}, {0.238f, -0.822f, 0.015f}, {0.262f, -0.760f, 0.01f}, {0.248f, -0.300f, 0.05f}, {0.190f, -0.252f, 0.05f}, {0.030f, -0.246f, 0.05f}};
  slab(k, well, 0.118f, 0.150f, 0.010f, {p, p, {}, 1.15f, 0.02f}); slab(k, well, -0.150f, -0.118f, 0.010f, {{}, p, p, 1.15f, 0.02f});
  k.boxOf({-0.120f, -0.825f, 0.262f}, {0.120f, -0.128f, 0.305f}, 0.004f, p, 0.9f); k.boxOf({-0.120f, -0.795f, 0.945f}, {0.120f, -0.128f, 0.985f}, 0.004f, p, 0.9f);
  k.boxOf({-0.120f, -0.240f, 0.045f}, {0.120f, -0.128f, 0.270f}, 0.01f, p, 0.7f);
  k.boxOf({-0.116f, -0.300f, 0.300f}, {0.116f, -0.270f, 0.950f}, 0, dark, 0.25f);
  // ---- the ring the tube is screwed into, its plate and its nut
  k.lathe({0, 0, 1.905f}, {0, 0, 1}, {{0, 0}, {0, 0.162f}, {0.008f, 0.170f}, {0.115f, 0.170f}, {0.122f, 0.162f}, {0.122f, 0}}, 30, p, 1.1f);
  k.solid({{0.114f, -0.128f, 1.905f}, {0.150f, -0.070f, 1.905f}, {0.114f, -0.250f, 1.905f}, {0.114f, -0.128f, 2.020f}, {0.150f, -0.070f, 2.020f}, {0.114f, -0.250f, 2.010f}}, {{0, 1, ~1, ~0}, {3, 4, ~4, ~3}, {1, 4, ~4, ~1}, {0, 1, 4, 3}, {0, 2, ~2, ~0}, {3, 5, ~5, ~3}, {0, 2, 5, 3}, {2, ~2, ~5, 5}}, 0.008f, p, 0.9f, 0.004f);
  slab(k, {{2.022f, 0.160f, 0.02f}, {2.055f, 0.160f, 0.0f}, {2.055f, -0.300f, 0.0f}, {2.022f, -0.300f, 0.02f}}, -0.145f, 0.145f, 0.006f, {st, st, st, 0.9f, 0});
  for (float s : {-1.0f, 1.0f}) k.lathe({s * 0.140f, -0.120f, 2.040f}, {s, 0, 0}, {{0, 0}, {0, 0.062f}, {0.035f, 0.062f}, {0.042f, 0.055f}, {0.042f, 0.036f}, {0.018f, 0.034f}, {0.018f, 0}}, 16, st, 1);
  k.lathe({0, 0, 2.058f}, {0, 0, 1}, {{0, 0.150f}, {0, 0.178f}, {0.060f, 0.178f}, {0.068f, 0.168f}, {0.068f, 0.150f}}, 24, [=](const Dot& d) { Look l = st(d); const float a = std::atan2(d.p.y, d.p.x) / TAU * 12; if (std::fabs(std::remainder(a, 1.0f)) < 0.17f && d.p.z < 2.10f) { l.h -= 9; l.c = l.c * 0.4f; } return l; }, 1.2f);
  // ---- the guard round its trigger, and the swell behind it
  strap(k, {{1.000f, -0.395f, 0}, {1.030f, -0.640f, 0.10f}, {1.320f, -0.705f, 0.12f}, {1.560f, -0.640f, 0.06f}, {1.650f, -0.520f, 0}}, 0.062f, 0.030f, 0.007f, p, 1);
  // ---- pins, the catch for the magazine, the one that holds the bolt back
  pin(k, {0.150f, -0.188f, 0.105f}, {1, 0, 0}, 0.042f, 3, o.steel, 0.014f); pin(k, {-0.150f, -0.188f, 0.105f}, {-1, 0, 0}, 0.042f, 0, o.steel, 0.008f);
  pin(k, {0.114f, -0.190f, 1.800f}, {1, 0, 0}, 0.042f, 3, o.steel, 0.014f); pin(k, {-0.114f, -0.190f, 1.800f}, {-1, 0, 0}, 0.042f, 0, o.steel, 0.008f);
  for (float s : {-1.0f, 1.0f}) { pin(k, {s * 0.114f, -0.268f, 1.390f}, {s, 0, 0}, 0.021f, 0, o.steel, 0.006f); pin(k, {s * 0.114f, -0.215f, 1.225f}, {s, 0, 0}, 0.021f, 0, o.steel, 0.006f); }
  k.solid({{0.114f, -0.160f, 0.990f}, {0.150f, -0.160f, 1.010f}, {0.150f, -0.310f, 1.010f}, {0.114f, -0.325f, 0.990f}, {0.114f, -0.160f, 1.150f}, {0.140f, -0.160f, 1.120f}, {0.140f, -0.300f, 1.120f}, {0.114f, -0.320f, 1.160f}}, {{0, 1, 2, 3}, {1, 5, 6, 2}, {5, 4, 7, 6}, {0, 4, 5, 1}, {3, 2, 6, 7}, {0, 3, 7, 4}}, 0.006f, p, 1, 0.004f, false);
  const int was = k.bone;
  k.bone = GB_CATCH;
  k.boxOf({0.128f, -0.285f, 1.020f}, {0.166f, -0.190f, 1.110f}, 0.010f, finish(with(o.steel, [](Finish& f) { f.skin = 3; })), 1.3f);
  k.bone = was;
  k.solid({{-0.150f, -0.175f, 0.975f}, {-0.178f, -0.180f, 0.985f}, {-0.186f, -0.255f, 0.985f}, {-0.170f, -0.335f, 0.985f}, {-0.114f, -0.335f, 0.975f}, {-0.114f, -0.170f, 1.105f}, {-0.172f, -0.178f, 1.098f}, {-0.180f, -0.255f, 1.100f}, {-0.165f, -0.330f, 1.092f}, {-0.114f, -0.335f, 1.092f}}, {{0, 1, 2, 3, 4}, {5, 6, 7, 8, 9}, {0, 1, 6, 5}, {1, 2, 7, 6}, {2, 3, 8, 7}, {3, 4, 9, 8}, {0, 4, 9, 5}}, 0.007f, finish(with(o.steel, [](Finish& f) { f.skin = 3; })), 1.3f, 0.004f, false);
  // ---- safe, semi, auto
  k.bone = GB_SELECT; g.pivot[GB_SELECT] = {0, -0.205f, 1.545f};
  for (float s : {-1.0f, 1.0f}) {
    k.lathe({s * 0.110f, -0.205f, 1.545f}, {s, 0, 0}, {{0, 0}, {0, 0.050f}, {0.030f, 0.050f}, {0.036f, 0.044f}, {0.036f, 0}}, 16, st, 1.2f);
    k.solid({{s * 0.140f, -0.172f, 1.560f}, {s * 0.172f, -0.180f, 1.560f}, {s * 0.172f, -0.228f, 1.560f}, {s * 0.140f, -0.238f, 1.560f}, {s * 0.140f, -0.184f, 1.395f}, {s * 0.168f, -0.190f, 1.400f}, {s * 0.168f, -0.216f, 1.400f}, {s * 0.140f, -0.222f, 1.395f}}, {{0, 1, 2, 3}, {4, 5, 6, 7}, {0, 1, 5, 4}, {1, 2, 6, 5}, {2, 3, 7, 6}, {3, 0, 4, 7}}, 0.007f, st, 1.3f, 0.004f, false);
  }
  // ---- the trigger
  k.bone = GB_TRIGGER; g.pivot[GB_TRIGGER] = {0, -0.268f, 1.390f};
  strap(k, {{1.395f, -0.300f, 0}, {1.385f, -0.420f, 0.08f}, {1.345f, -0.500f, 0.08f}, {1.315f, -0.620f, 0}}, 0.038f, 0.040f, 0.010f, st, 1.3f);
  k.bone = was;
  if (textL) etched.left(textL, 0.150f, -0.330f, 0.330f, 1.0f, vec3(0.34f), 0.5f);
  if (textR) etched.right(textR, 0.150f, -0.345f, 0.900f, 1.0f, vec3(0.34f), 0.5f);
  etched.left("selector", 0.1145f, -0.135f, 1.420f, 1.0f, vec3(0.60f), 0.4f, 0.2f); etched.right("selector", 0.1145f, -0.135f, 1.680f, 1.0f, vec3(0.60f), 0.4f, 0.2f);
}
// a grip to hold it by: a swell for the palm, grooves for the fingers left out (they never fit)
static void arGrip(Make& k, GunPlaces& g, const Finish& f) {
  const Paint p = finish(with(f, [](Finish& q) { q.skin = 1; })), q = finish(f);
  const float T = 0.33f;
  auto at = [&](float s, float fwd) { return vec3(0, -0.345f - s * std::cos(T) + fwd * std::sin(T), 1.720f + s * std::sin(T) * 1.05f - fwd * std::cos(T)); };
  // (how it leans back, and its foot level with the ground)
  const float F = T * 0.35f;
  loft(k, {{at(-0.04f, 0), 0.108f, 0.215f, 0.300f, 3.4f, T}, {at(0.08f, 0), 0.118f, 0.222f, 0.275f, 3.0f, T}, {at(0.22f, 0), 0.132f, 0.228f, 0.245f, 2.6f, T}, {at(0.40f, 0), 0.144f, 0.226f, 0.248f, 2.45f, T}, {at(0.58f, 0), 0.148f, 0.216f, 0.262f, 2.45f, T}, {at(0.74f, 0), 0.145f, 0.218f, 0.268f, 2.6f, T * 0.8f}, {at(0.88f, 0), 0.146f, 0.238f, 0.266f, 2.8f, T * 0.6f}, {at(0.960f, 0), 0.144f, 0.248f, 0.262f, 3.0f, F}, {at(0.990f, 0), 0.134f, 0.238f, 0.250f, 3.0f, F}, {at(1.000f, 0), 0.118f, 0.220f, 0.232f, 3.0f, F}}, 36, 28, p, 1.25f, false, true);
  // (its tang up behind the receiver)
  k.solid({{0.060f, -0.335f, 1.900f}, {0.060f, -0.190f, 2.060f}, {0.048f, -0.200f, 2.105f}, {0.085f, -0.400f, 2.085f}, {0.100f, -0.470f, 2.030f}, {0.105f, -0.470f, 1.880f}}, {{0, 1, 2, 3, 4, 5}, {0, 1, ~1, ~0}, {1, 2, ~2, ~1}, {2, 3, ~3, ~2}, {3, 4, ~4, ~3}, {4, 5, ~5, ~4}, {5, 0, ~0, ~5}}, 0.012f, q, 0.9f, 0.006f);
  g.grip = at(0.40f, 0.0f);
}
// a magazine of thirty: bent, ribbed, its top round to be seen. At: its mouth in the well
static void arMag(Make& k, GunPlaces& g, const Finish& f, bool steel) {
  const int was = k.bone, gr = k.group;
  k.bone = GB_MAG; k.group = 3;
  g.magwell = {0, -0.300f, 0.625f}; g.pivot[GB_MAG] = g.magwell;
  const Paint p = finish(f), dark = hole();
  // (its line: straight in the well, then bent forward)
  auto mid = [](float s) { const float b = std::max(0.0f, s - 0.55f); return vec2(0.625f - 0.105f * b * b * 0.95f - 0.040f * b, -0.160f - s + 0.030f * b * b); };   // z, y
  auto lean = [&](float s) { const vec2 a = mid(s - 0.01f), b = mid(s + 0.01f); return std::atan2(-(b.x - a.x), -(b.y - a.y)); };
  auto line = [&](float half0, float half1, float s0, float s1, int n) { std::vector<vec3> l; for (int i = 0; i <= n; i++) { const float s = mixf(s0, s1, (float)i / n), t = lean(s); const vec2 m = mid(s); l.push_back({m.x - half0 * std::cos(t), m.y + half0 * std::sin(t), 0}); } for (int i = n; i >= 0; i--) { const float s = mixf(s0, s1, (float)i / n), t = lean(s); const vec2 m = mid(s); l.push_back({m.x + half1 * std::cos(t), m.y - half1 * std::sin(t), 0}); } return l; };
  both(k, line(0.300f, 0.300f, 0.02f, 1.66f, 14), 0.0f, 0.108f, 0.014f, p, 1.15f);
  if (!steel) {
    // (ribs round its lower half)
    for (int i = 0; i < 5; i++) { const float s = 0.86f + 0.155f * i; const int a = k.mark(); slab(k, line(0.3120f, 0.3120f, s, s + 0.085f, 2), 0.0f, 0.1165f, 0.012f, {p, p, {}, 0.9f, 0.01f}); k.mirror(a); }
    both(k, line(0.325f, 0.325f, 1.62f, 1.755f, 2), 0.0f, 0.128f, 0.018f, p, 1);
  } else {
    both(k, line(0.318f, 0.318f, 1.63f, 1.69f, 1), 0.0f, 0.122f, 0.010f, p, 1);
    for (float u : {-0.13f, 0.13f}) { const int a = k.mark(); slab(k, line(0.030f - u, 0.030f + u, 0.62f, 1.60f, 8), 0.0f, 0.1145f, 0.005f, {p, p, {}, 0.8f, 0}); k.mirror(a); }
  }
  // its lips, the two rounds on top
  k.boxOf({-0.100f, -0.190f, 0.335f}, {-0.070f, -0.125f, 0.900f}, 0.004f, p, 0.8f); k.boxOf({0.070f, -0.190f, 0.335f}, {0.100f, -0.125f, 0.900f}, 0.004f, p, 0.8f);
  k.bone = GB_ROUNDS;
  round_(k, {0.030f, -0.118f, 0.905f}, {0, 0.02f, -1}, 0.572f, 0.048f, 0.032f, 0.0285f, 0.9f);
  round_(k, {-0.032f, -0.192f, 0.905f}, {0, 0.02f, -1}, 0.572f, 0.048f, 0.032f, 0.0285f, 0.6f);
  k.bone = was; k.group = gr;
}
// folding sights on a rail: behind, an eye to look through; before, a post between two ears
static void foldingSights(Make& k, GunPlaces& g, float top, float zr, float zf, const Finish& f) {
  const Paint p = finish(f);
  const int was = k.bone;
  const float h = 0.372f;                                // (the line of sight over the rail)
  auto foot = [&](float z) { along(k, mirrored({{0, top + 0.072f, 0}, {0.095f, top + 0.072f, 0.02f}, {0.124f, top + 0.015f, 0.01f}, {0.124f, top - 0.045f, 0.006f}, {0.090f, top - 0.066f, 0}, {0.090f, top - 0.022f, 0}, {0, top - 0.022f, 0}}, 2), z - 0.160f, z + 0.160f, 0.008f, p, 1); pin(k, {0.124f, top - 0.010f, z + 0.07f}, {1, 0, 0}, 0.030f, 1, f, 0.016f); };
  foot(zr); foot(zf);
  k.bone = GB_REAR; g.pivot[GB_REAR] = {0, top + 0.055f, zr + 0.09f};
  k.boxOf({-0.072f, top + 0.050f, zr - 0.010f}, {0.072f, top + 0.290f, zr + 0.050f}, 0.010f, p, 1.1f);
  k.lathe({0, top + h, zr - 0.012f}, {0, 0, 1}, {{0, 0.026f}, {0, 0.082f}, {0.008f, 0.090f}, {0.058f, 0.090f}, {0.066f, 0.082f}, {0.066f, 0.026f}, {0, 0.026f}}, 22, p, 1.5f);
  k.lathe({0.070f, top + 0.190f, zr + 0.020f}, {1, 0, 0}, {{0, 0.040f}, {0.050f, 0.040f}, {0.056f, 0.034f}, {0.056f, 0}}, 16, finish(with(f, [](Finish& q) { q.skin = 3; })), 1.2f);
  k.bone = GB_FRONT; g.pivot[GB_FRONT] = {0, top + 0.055f, zf + 0.09f};
  k.boxOf({-0.070f, top + 0.050f, zf - 0.010f}, {0.070f, top + 0.235f, zf + 0.050f}, 0.010f, p, 1);
  for (float s : {-1.0f, 1.0f}) k.solid({{s * 0.052f, top + 0.215f, zf - 0.015f}, {s * 0.078f, top + 0.215f, zf - 0.015f}, {s * 0.100f, top + h - 0.005f, zf - 0.010f}, {s * 0.072f, top + h + 0.085f, zf - 0.005f}, {s * 0.056f, top + h + 0.075f, zf - 0.005f}, {s * 0.078f, top + h - 0.005f, zf - 0.010f}, {s * 0.052f, top + 0.215f, zf + 0.055f}, {s * 0.078f, top + 0.215f, zf + 0.055f}, {s * 0.100f, top + h - 0.005f, zf + 0.050f}, {s * 0.072f, top + h + 0.085f, zf + 0.045f}, {s * 0.056f, top + h + 0.075f, zf + 0.045f}, {s * 0.078f, top + h - 0.005f, zf + 0.050f}},
      {{0, 1, 2, 3, 4, 5}, {6, 7, 8, 9, 10, 11}, {0, 1, 7, 6}, {1, 2, 8, 7}, {2, 3, 9, 8}, {3, 4, 10, 9}, {4, 5, 11, 10}, {5, 0, 6, 11}}, 0.006f, p, 1.2f, 0.003f, false);
  k.lathe({0, top + 0.220f, zf + 0.020f}, {0, 1, 0}, {{0, 0.022f}, {0.030f, 0.022f}, {0.034f, 0.0105f}, {h - 0.220f, 0.0095f}, {h - 0.220f, 0}}, 10, finish(with(f, [](Finish& q) { q.coat = 0; q.c = vec3(0.008f); })), 1.4f);
  k.bone = was;
  g.rear = {0, top + h, zr + 0.02f}; g.front = {0, top + h, zf + 0.02f};
}
static void birdcage(Make& k, float z, const Finish& f) {   // (its back at z)
  const Paint p = finish(f);
  k.lathe({0, 0, z + 0.030f}, {0, 0, -1}, {{0, 0.078f}, {0.002f, 0.100f}, {0.026f, 0.100f}, {0.030f, 0.092f}}, 18, p, 1);
  k.lathe({0, 0, z}, {0, 0, -1}, {{0, 0.088f}, {0.006f, 0.104f}, {0.060f, 0.108f}, {0.072f, 0.102f}, {0.090f, 0.110f}, {0.385f, 0.110f}, {0.420f, 0.098f}, {0.428f, 0.080f}, {0.424f, 0.045f}, {0.10f, 0.040f}}, 26, [=](const Dot& d) {
    Look l = p(d);
    // (slots: none underneath)
    const float a = std::atan2(d.p.x, d.p.y), s = std::remainder(a, 1.05f) * 0.110f, u = z - d.p.z;
    if (std::fabs(a) < 2.3f && dot(d.n, vec3(d.p.x, d.p.y, 0)) > 0) { const float in = smooth(0.0215f, 0.0165f, std::hypot(s, std::max(0.0f, std::fabs(u - 0.245f) - 0.098f))); l.h -= 12 * in; l.c = l.c * (1 - 0.92f * in); l.metal *= 1 - in; l.rough = mixf(l.rough, 0.95f, in); l.coat *= 1 - in; }
    return l;
  }, 1.1f);
  k.lathe({0, 0, z - 0.11f}, {0, 0, -1}, {{0, 0.040f}, {0, 0}}, 14, hole(), 0.6f);
}
static void tubeStock(Make& k, const Finish& tube, const Finish& poly) {
  const Paint t = finish(tube), p = finish(poly), r = finish(rubberOf(71));
  // the tube the stock slides on: a flat under it with holes for where it stops
  k.lathe({0, 0, 2.020f}, {0, 0, 1}, {{0, 0}, {0, 0.146f}, {1.790f, 0.146f}, {1.815f, 0.130f}, {1.815f, 0}}, 26, t, 0.8f);
  along(k, {{-0.062f, -0.215f}, {0.062f, -0.215f}, {0.062f, -0.10f}, {-0.062f, -0.10f}}, 2.140f, 3.800f, 0.008f, t, 0.7f);
  // ---- the stock: round the tube, wide where the cheek lies, a web down to its toe, the plate for the shoulder
  const float z0 = 2.720f, z1 = 4.290f;
  const std::vector<vec3> web{{z0 + 0.02f, -0.100f, 0}, {z1 - 0.06f, -0.100f, 0}, {z1 - 0.02f, -1.120f, 0.05f}, {z1 - 0.23f, -1.135f, 0.10f}, {z1 - 0.62f, -0.610f, 0.16f}, {z0 + 0.16f, -0.345f, 0.06f}, {z0 + 0.02f, -0.290f, 0.05f}};
  both(k, web, 0.0f, 0.128f, 0.016f, p, 1, {{{z1 - 0.165f, -0.475f, 0.03f}, {z1 - 0.150f, -0.930f, 0.03f}, {z1 - 0.255f, -0.930f, 0.05f}, {z1 - 0.440f, -0.600f, 0.05f}, {z1 - 0.440f, -0.475f, 0.03f}}});
  along(k, mirrored({{0, 0.196f, 0}, {0.090f, 0.196f, 0.05f}, {0.170f, 0.140f, 0.06f}, {0.238f, 0.010f, 0.06f}, {0.236f, -0.120f, 0.07f}, {0.170f, -0.205f, 0.04f}, {0.120f, -0.255f, 0.03f}, {0, -0.255f, 0}}, 4), z0 + 0.10f, z1 - 0.05f, 0.024f, p, 1.05f);
  along(k, mirrored({{0, 0.186f, 0}, {0.080f, 0.186f, 0.05f}, {0.158f, 0.110f, 0.06f}, {0.184f, 0.0f, 0.06f}, {0.160f, -0.130f, 0.06f}, {0.124f, -0.255f, 0.03f}, {0, -0.255f, 0}}, 4), z0, z0 + 0.13f, 0.016f, p, 0.9f);
  // (the lever that lets it slide)
  k.solid({{0.060f, -0.290f, z0 + 0.10f}, {0.060f, -0.330f, z0 + 0.16f}, {0.060f, -0.455f, z0 + 0.52f}, {0.060f, -0.415f, z0 + 0.55f}, {0.060f, -0.320f, z0 + 0.50f}}, {{0, 1, 2, 3, 4}, {0, 1, ~1, ~0}, {1, 2, ~2, ~1}, {2, 3, ~3, ~2}, {3, 4, ~4, ~3}, {4, 0, ~0, ~4}}, 0.010f, p, 0.9f, 0.006f);
  // the plate: rubber, a little hollow, ribbed
  loft(k, {{{0, 0.175f, z1 + 0.005f}, 0.105f, 0.055f, 0.070f, 3.0f, 0}, {{0, 0.100f, z1 + 0.000f}, 0.190f, 0.070f, 0.080f, 3.4f, 0}, {{0, -0.250f, z1 - 0.022f}, 0.172f, 0.070f, 0.080f, 3.4f, 0}, {{0, -0.700f, z1 - 0.030f}, 0.150f, 0.070f, 0.080f, 3.4f, 0}, {{0, -1.050f, z1 - 0.015f}, 0.140f, 0.070f, 0.080f, 3.4f, 0}, {{0, -1.150f, z1 - 0.010f}, 0.118f, 0.060f, 0.074f, 3.0f, 0}, {{0, -1.175f, z1 - 0.008f}, 0.080f, 0.045f, 0.050f, 2.6f, 0}}, 28, 26, [=](const Dot& d) { Look l = r(d); if (d.n.z > 0.4f) { const float y = std::fabs(std::fmod(d.p.y * 13 + 200, 1.0f) - 0.5f) * 2; l.h += 5 * smooth(0.3f, 0.7f, y); l.c = l.c * (0.7f + 0.4f * y); } return l; }, 0.9f);
  k.lathe({0.236f, -0.065f, z1 - 0.300f}, {1, 0, 0}, {{-0.02f, 0}, {-0.02f, 0.062f}, {0.006f, 0.062f}, {0.012f, 0.055f}, {0.012f, 0.036f}, {-0.012f, 0.034f}, {-0.012f, 0}}, 16, finish(parked(72)), 1);
}

void makeM4(Make& k, GunPlaces& g) {
  ArLook o{anodised(1), parked(2), polymer(5)};
  const Finish tan_ = desert(10), black_ = anodised(12, {0.0150f, 0.0155f, 0.0165f});
  arUpper(k, o);
  arBolt(k, with(parked(21), [](Finish& f) { f.c = {0.060f, 0.060f, 0.058f}; f.rough = 0.38f; f.metal = 0.75f; f.coat = 0; }));
  arCharge(k, o.rec);
  arLower(k, g, o, "m4left", "m4right");
  arGrip(k, g, o.poly);
  arMag(k, g, with(polymer(31, {0.0150f, 0.0152f, 0.0158f}), [](Finish& f) { f.rough = 0.55f; }), false);
  tubeStock(k, black_, o.poly);
  // ---- the barrel; over it a rail with four sides, open between them
  const Paint st = finish(o.steel), ra = finish(tan_);
  k.lathe({0, 0, 0.02f}, {0, 0, -1}, {{0, 0.120f}, {0.30f, 0.120f}, {0.32f, 0.094f}, {1.90f, 0.094f}, {1.91f, 0.118f}, {2.10f, 0.118f}, {2.11f, 0.092f}, {3.52f, 0.092f}, {3.53f, 0.070f}, {3.66f, 0.070f}}, 22, st, 0.7f);
  k.lathe({0, 0.160f, -1.90f}, {0, 0, 1}, {{0, 0.024f}, {1.9f, 0.024f}}, 8, st, 0.3f);
  {
    const float z0 = -3.100f, z1 = -0.030f;
    // (a tube with eight sides: between the rails it is pierced, a long hole after the other)
    const float in = 0.205f, c = 0.118f;
    const mat4 was = k.at;
    for (int s = 0; s < 4; s++) {
      k.at = was * trs({0, 0, 0}, axisAngle({0, 0, 1}, PI / 2 * s + PI / 4));
      // the slanting side: seen from outside
      std::vector<std::vector<vec2>> h;
      if (k.lod == 0 || k.lod == 1) for (int i = 0; i < 8; i++) { const float m = z1 - 0.36f - 0.345f * i; h.push_back(rounded({{m - 0.105f, -0.036f, 0.035f}, {m + 0.105f, -0.036f, 0.035f}, {m + 0.105f, 0.036f, 0.035f}, {m - 0.105f, 0.036f, 0.035f}}, 3)); }
      else for (int i = 0; i < 8; i++) { const float m = z1 - 0.36f - 0.345f * i; h.push_back({{m - 0.1f, -0.03f}, {m + 0.1f, -0.03f}, {m + 0.1f, 0.03f}, {m - 0.1f, 0.03f}}); }
      const mat4 here = k.at;
      mat3 r; r.c[0] = {0, 0, 1}; r.c[1] = {1, 0, 0}; r.c[2] = {0, 1, 0};
      const float off = (in + c) * 0.70711f, half = (in - c) * 0.70711f;
      k.at = here * trs({0, off, 0}, toQuat(r));
      pierced(k, rect(z0, -half - 0.002f, z1, half + 0.002f), h, -0.026f, 0.0f, 0, ra, {}, {}, 1, 0, ra);
      k.at = here;
    }
    for (int s = 0; s < 4; s++) {
      k.at = was * trs({0, 0, 0}, axisAngle({0, 0, 1}, PI / 2 * s));
      k.plate({{-c, in - 0.030f}, {c, in - 0.030f}, {c, in}, {-c, in}}, z0, z1, 0, ra, ra, ra, 0.8f);
      k.at = was;
      rail(k, 0.302f, z0 + 0.02f, z1 - 0.02f, ra, PI / 2 * s, 0.106f, s == 2 ? 0.8f : 1.0f, 0.02f);
    }
    // its end, where it is thicker; what clamps it
    for (float z : {z0 - 0.004f, z1 + 0.004f}) k.plate({{-c, -in}, {c, -in}, {in, -c}, {in, c}, {c, in}, {-c, in}, {-in, c}, {-in, -c}}, z - 0.022f, z + 0.022f, 0.005f, ra, ra, ra, 0.7f);
    k.lathe({0, 0, z0 - 0.028f}, {0, 0, 1}, {{0, 0.20f}, {0, 0.12f}}, 20, hole(), 0.5f);
    for (float s : {-1.0f, 1.0f}) for (float z : {-0.22f, -0.42f}) pin(k, {s * 0.172f, -0.172f, z}, {s, -1, 0}, 0.034f, 2, o.steel, 0.02f);
    // ladders of rubber over its lower sides: what the hand is on
    const Finish cov = with(rubberOf(41), [](Finish& f) { f.coat = 1; });
    for (float s : {-1.0f, 1.0f}) { k.at = was * trs({0, 0, 0}, axisAngle({0, 0, 1}, PI / 2 * s)); k.plate(rounded({{-0.118f, 0.285f, 0.01f}, {0.118f, 0.285f, 0.01f}, {0.118f, 0.318f, 0.014f}, {-0.118f, 0.318f, 0.014f}}, 2), -2.350f, -0.85f, 0.008f, finish(cov), [=](const Dot& d) { Look l = finish(cov)(d); const float u = std::fabs(std::fmod(-d.p.z * 10 + 100, 1.0f) - 0.5f) * 2; l.h -= 8 * smooth(0.42f, 0.30f, u); l.c = l.c * (0.6f + 0.45f * smooth(0.28f, 0.5f, u)); return l; }, finish(cov), 1.0f); k.at = was; }
  }
  foldingSights(k, g, 0.302f, 1.620f, -2.880f, black_);
  birdcage(k, -3.640f, o.steel);
  // ---- how it is held
  const float T = 0.36f, W = -0.12f;
  auto round = [&](vec3 v) { return vec3(v.x * std::cos(W) + v.z * std::sin(W), v.y, -v.x * std::sin(W) + v.z * std::cos(W)); };   // (the hand comes from behind: the web of its thumb on the back of the grip)
  HoldDef r; r.name = "right"; r.side = 1; r.palm = g.grip + vec3(0.075f, 0.06f, 0.00f); r.looks = round({-1, 0, 0}); r.knuckles = round({0, -std::sin(T), -std::cos(T)}); r.elbow = {0.35f, -0.9f, 0.25f};
  r.wish.want[1] = W_REACH; r.wish.to[1] = {0.0f, -0.500f, 1.318f}; r.wish.move = 0.020f; r.wish.turn = 0.20f;
  r.wish.want[0] = W_REACH; r.wish.to[0] = {-0.140f, -0.420f, 1.560f};
  r.pose.mcp = {-0.016f, -0.032f, -0.032f}; r.pose.thumb[0] = {-0.86f, -0.46f, -0.16f}; r.pose.thumb[1] = {-0.28f, -0.94f, 0.05f}; r.pose.back = {0.30f, 0.55f, -0.78f};
  for (int f = 0; f < 4; f++) r.pose.curl[f][0] = 0.9f, r.pose.curl[f][1] = 1.2f, r.pose.curl[f][2] = 0.7f;
  holds.push_back(r);
  { HoldDef q = r; q.name = "pull"; q.like = "right"; q.wish.palm = false; q.wish.move = 0; for (auto& w_ : q.wish.want) w_ = W_STAY; q.wish.want[1] = W_REACH; q.wish.to[1] = {0.0f, -0.500f, 1.375f}; holds.push_back(q); }
  HoldDef l; l.name = "left"; l.side = -1; l.palm = {-0.180f, -0.290f, -1.55f}; l.looks = {0.57f, 0.82f, 0.0f}; l.knuckles = {0.66f, -0.46f, -0.55f}; l.elbow = {-0.5f, -0.8f, 0.3f};
  l.wish.want[0] = W_REACH; l.wish.to[0] = {-0.330f, 0.060f, -2.15f}; l.wish.move = 0.020f; l.wish.turn = 0.25f;
  l.pose.mcp = {-0.014f, -0.034f, -0.034f}; l.pose.thumb[0] = {-0.35f, -0.70f, -0.62f}; l.pose.thumb[1] = {-0.25f, -0.85f, -0.45f}; l.pose.back = {0.20f, 0.45f, -0.85f};
  for (int f = 0; f < 4; f++) l.pose.curl[f][0] = 0.5f, l.pose.curl[f][1] = 0.9f, l.pose.curl[f][2] = 0.5f;
  holds.push_back(l);
  HoldDef m; m.name = "mag"; m.side = -1; m.bone = GB_MAG; m.only = {GB_MAG}; m.palm = {-0.150f, -1.35f, 0.56f}; m.looks = {0.86f, 0.0f, -0.50f}; m.knuckles = {-0.48f, 0.12f, -0.86f}; m.elbow = {-0.5f, -0.9f, 0.2f};
  m.wish.move = 0.020f; m.wish.turn = 0.25f; m.pose = l.pose; m.pose.thumb[0] = {-0.45f, -0.55f, -0.70f};
  for (int f = 0; f < 4; f++) m.pose.curl[f][0] = 0.8f, m.pose.curl[f][1] = 0.9f, m.pose.curl[f][2] = 0.5f;
  holds.push_back(m);
  // (the thumb on what holds its bolt back; two fingers hooked over its handle)
  HoldDef c; c.name = "catch"; c.side = -1; c.palm = {-0.62f, -0.34f, 1.20f}; c.looks = {0.90f, 0.10f, -0.42f}; c.knuckles = {0.12f, 0.35f, -0.93f}; c.elbow = {-0.5f, -0.9f, 0.2f};
  c.wish.want[0] = W_REACH; c.wish.to[0] = {-0.200f, -0.245f, 1.040f}; for (int f = 1; f < 5; f++) c.wish.want[f] = W_STAY; c.wish.palm = false; c.pose = l.pose; c.pose.thumb[0] = {-0.70f, -0.45f, -0.55f}; c.pose.thumb[1] = {-0.80f, -0.45f, -0.40f};
  for (int f = 0; f < 4; f++) c.pose.curl[f][0] = 0.75f + 0.08f * f, c.pose.curl[f][1] = 1.0f, c.pose.curl[f][2] = 0.6f;
  holds.push_back(c);
  HoldDef h; h.name = "charge"; h.side = -1; h.bone = GB_CHARGE; h.palm = {-0.62f, 0.30f, 2.05f}; h.looks = {0.35f, -0.30f, -0.88f}; h.knuckles = {0.80f, 0.42f, 0.18f}; h.elbow = {-0.6f, -0.7f, 0.3f};
  h.wish.want[1] = W_REACH; h.wish.to[1] = {-0.185f, 0.150f, 1.945f}; h.wish.want[2] = W_REACH; h.wish.to[2] = {-0.250f, 0.110f, 1.965f}; h.wish.want[0] = W_REACH; h.wish.to[0] = {-0.290f, 0.140f, 2.110f}; h.wish.want[3] = h.wish.want[4] = W_STAY; h.wish.palm = false; h.pose = l.pose;
  for (int f = 0; f < 4; f++) h.pose.curl[f][0] = 0.9f, h.pose.curl[f][1] = 1.1f, h.pose.curl[f][2] = 0.5f;
  holds.push_back(h);
  freeHolds();
  carbineMoves(g, {});
  g.muzzle = {0, 0, -4.075f}; g.eject = {0.18f, 0.0f, 0.80f}; g.mouth = 0.092f;
  g.top = 0.302f; g.railA = -3.0f; g.railB = 1.85f; g.under = -0.302f; g.underA = -3.0f; g.underB = -0.15f; g.lamp = {0.302f, 0, -2.65f}; g.hasLamp = true;
}

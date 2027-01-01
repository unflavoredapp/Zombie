#include "moves.h"

static Key K(float t, vec3 p = {}, vec3 r = {}) { return {t, p, r}; }
void freeHolds() {
  auto open = [](float c) { HandPose p; for (int f = 0; f < 4; f++) p.curl[f][0] = 0.25f + c * 0.3f + f * 0.03f, p.curl[f][1] = 0.38f + c * 0.5f + f * 0.03f, p.curl[f][2] = 0.24f + c * 0.3f; p.mcp = {-0.014f, -0.033f, -0.033f}; p.thumb[0] = {-0.50f, -0.52f, -0.69f}; p.thumb[1] = {-0.42f, -0.72f, -0.55f}; p.back = {0.25f, 0.5f, -0.83f}; return p; };
  HoldDef h; h.free_ = true; h.bone = -2;
  h.name = "pouch"; h.side = -1; h.palm = {-0.20f, -0.52f, -0.10f}; h.looks = {0.75f, 0.35f, -0.55f}; h.knuckles = {0.30f, -0.60f, -0.74f}; h.pose = open(0.9f); h.elbow = {-0.55f, -0.85f, 0.25f};
  holds.push_back(h);
}

void carbineMoves(const GunPlaces& g, const Carbine& c) {
  (void)g;
  auto add = [&](const char* name, float secs) -> Move& { moves.push_back({}); moves.back().name = name; moves.back().secs = secs; return moves.back(); };
  const vec3 back{0, 0, c.bolt};
  add("idle", 0);
  { Move& m = add("dry", 0); if (c.stays) m.part[GB_BOLT] = {K(0, back), K(1, back)}; }
  // ---- a shot: what moves of it is back and forward again before the next. Three of them, none quite like the other
  for (int v = 0; v < 3; v++) {
    Move& m = add(v == 0 ? "fire" : v == 1 ? "fire2" : "fire3", 0.34f);
    const float a = c.cycle;
    m.part[GB_BOLT] = {K(0), K(a * 0.10f, back * 0.15f), K(a * 0.42f, back), K(a * 0.52f, back), K(a * 0.95f), K(0.34f)};
    if (c.withHandle) m.part[GB_CHARGE] = m.part[GB_BOLT];
    m.part[GB_TRIGGER] = {K(0, {}, {-13, 0, 0}), K(0.07f, {}, {-13, 0, 0}), K(0.15f), K(0.34f)};
    // (the magazine shakes in its well, the rear half of the gun works against the grip)
    m.knock.push_back({0, v == 0 ? vec3(0.0004f, 0.0009f, 0.0016f) : v == 1 ? vec3(-0.0007f, 0.0006f, 0.0018f) : vec3(0.0006f, -0.0004f, 0.0014f), v == 0 ? vec3(0.35f, 0.16f, -0.85f) : v == 1 ? vec3(0.22f, -0.26f, 1.05f) : vec3(0.45f, 0.10f, 0.35f), 11, 15});
    m.part[GB_MAG] = {K(0), K(0.020f, {0, -0.0006f, 0.0010f}, {v == 1 ? 0.5f : -0.4f, 0, v == 2 ? 0.4f : -0.3f}), K(0.060f, {0, 0.0003f, -0.0004f}), K(0.12f), K(0.34f)};
    m.hand[0] = {{0, 0.05f, "pull", {}, {}, {}}, {0.13f, 0.34f, "right", {}, {}, {}}};
    // (the other hand gives a little as the gun comes back through it)
    m.hand[1] = {{0, 0.0f, "left", {}, {}, {}}, {0.030f, 0.032f, "left", {0, 0.0004f, 0.0022f - 0.0006f * v}, {}, {}}, {0.13f, 0.34f, "left", {}, {}, {}}};
    m.cue = {{0, "bolt"}};
  }
  // ---- loaded while there are rounds left in it, and once it is empty. Each in two ways
  for (int v = 0; v < 4; v++) {
    const bool dry = v >= 2; const int way = v & 1;
    const float T = dry ? c.dry : c.tac, k = T / (dry ? 2.60f : 2.10f);
    Move& m = add(v == 0 ? "reload" : v == 1 ? "reloadb" : v == 2 ? "reload0" : "reload0b", T);
    auto at = [&](float t) { return t * k; };
    const vec3 out = c.magOut * c.magLong, far_{-0.17f, -0.50f, 0.17f};
    const float in = way ? 1.34f : 1.38f;          // when it is home
    // the gun: turned so that its well looks to the hand that fills it
    if (way == 0) {
      m.gun = {K(0), K(at(0.14f), {0.003f, 0.004f, 0.008f}, {1.5f, -1, -3}), K(at(0.38f), {-0.018f, 0.022f, 0.020f}, {9, -5, -21}), K(at(0.58f), {-0.024f, 0.030f, 0.024f}, {11, -6, -25}), K(at(0.95f), {-0.026f, 0.026f, 0.022f}, {9.5f, -5, -26}), K(at(1.22f), {-0.022f, 0.030f, 0.020f}, {11, -6, -23}), K(at(in), {-0.020f, 0.032f, 0.018f}, {11, -5, -21})};
      if (!dry) { m.gun.push_back(K(at(1.58f), {-0.012f, 0.022f, 0.012f}, {7, -3, -13})); m.gun.push_back(K(at(1.84f), {-0.002f, -0.002f, 0.002f}, {-1, 0.5f, 1.5f})); }
      else { m.gun.push_back(K(at(1.64f), {-0.020f, 0.024f, 0.016f}, {8, -7, -20})); m.gun.push_back(K(at(1.92f), {-0.018f, 0.022f, 0.016f}, {7, -7, -17})); m.gun.push_back(K(at(2.30f), {-0.002f, -0.003f, 0.002f}, {-1, 0.5f, 1.5f})); }
    } else {
      // (drawn in to the chest, its mouth up)
      m.gun = {K(0), K(at(0.16f), {0.002f, -0.004f, 0.012f}, {3, 2, 2}), K(at(0.40f), {-0.030f, 0.012f, 0.046f}, {19, 6, -12}), K(at(0.62f), {-0.036f, 0.016f, 0.052f}, {23, 7, -16}), K(at(0.95f), {-0.034f, 0.010f, 0.050f}, {21, 6, -18}), K(at(1.18f), {-0.032f, 0.016f, 0.046f}, {23, 6, -14}), K(at(in), {-0.030f, 0.020f, 0.044f}, {23, 6, -12})};
      if (!dry) { m.gun.push_back(K(at(1.60f), {-0.016f, 0.012f, 0.022f}, {12, 3, -7})); m.gun.push_back(K(at(1.86f), {0, -0.003f, 0.000f}, {-1.2f, -0.5f, 1})); }
      else { m.gun.push_back(K(at(1.66f), {-0.026f, 0.020f, 0.036f}, {17, -2, -18})); m.gun.push_back(K(at(1.94f), {-0.022f, 0.018f, 0.032f}, {14, -2, -16})); m.gun.push_back(K(at(2.30f), {0, -0.003f, 0.000f}, {-1.2f, -0.5f, 1})); }
    }
    m.gun.push_back(K(T));
    // the magazine: out with the hand, away; another one up, in
    const float off = way ? 0.42f : 0.40f;
    m.part[GB_MAG] = {K(0), K(at(off)), K(at(off + 0.10f), out * 0.75f, {c.rock * 0.7f, 0, 0}), K(at(off + 0.19f), out * 1.35f + vec3(-0.020f, -0.030f, 0.012f), {c.rock + 4, 6, 10}), K(at(off + 0.42f), far_, {-20, 20, 34}), K(at(0.92f), far_ + vec3(0.02f, 0, -0.02f), {-16, 10, 26}), K(at(in - 0.26f), out * 1.45f + vec3(-0.016f, -0.030f, 0.010f), {c.rock + 5, -3, 8}), K(at(in - 0.13f), out * 1.02f, {c.rock + 1.5f, 0, 1}), K(at(in - 0.065f), out * 0.55f, {c.rock * 0.5f, 0, 0}), K(at(in)), K(T)};
    m.hand[1] = {{0, at(0.03f), "left", {}, {}, {}}, {at(0.33f), at(in + 0.08f), "mag", {}, {}, {-0.030f, -0.055f, 0.020f}}};
    m.knock = {{at(off), {0, -0.0012f, 0}, {-0.5f, 0, 0.6f}, 9, 14}, {at(in - 0.06f), {0.0005f, 0.0030f, 0.0005f}, {1.4f, 0.3f, 1.2f}, 7.5f, 11}, {at(in), {0, 0.0045f, 0}, {1.0f, 0, 0.8f}, 8, 12}};
    m.cue = {{at(off - 0.02f), "mag_out"}, {at(in - 0.05f), "mag_in"}};
    if (way && !dry) {   // (and a slap under it)
      m.hand[1].push_back({at(in + 0.19f), at(in + 0.20f), "mag", {-0.004f, -0.030f, 0.0f}, {0, 0, -6}, {}}); m.hand[1].push_back({at(in + 0.25f), at(in + 0.27f), "mag", {0, -0.006f, 0}, {}, {}});
      m.knock.push_back({at(in + 0.25f), {0, 0.0040f, 0}, {1.2f, 0, 0.6f}, 9, 13}); m.cue.push_back({at(in + 0.24f), "mag_tap"});
    }
    if (dry) {
      if (c.stays) m.part[GB_BOLT] = {K(0, back), K(at(1.80f), back), K(at(1.80f) + 0.045f), K(T)};
      if (c.shuts == "catch") {
        m.hand[1].push_back({at(1.70f), at(1.76f), "catch", {-0.004f, 0, 0}, {}, {-0.035f, 0.010f, 0.0f}}); m.hand[1].push_back({at(1.80f), at(1.86f), "catch", {0.0015f, 0, 0}, {}, {}});
        m.part[GB_CATCH] = {K(0), K(at(1.77f)), K(at(1.80f), {0.0015f, 0, 0}), K(at(1.90f)), K(T)};
        m.knock.push_back({at(1.80f) + 0.03f, {0.0004f, 0.0008f, -0.0040f}, {-1.3f, 0.3f, 1.0f}, 9, 12});
        m.cue.push_back({at(1.79f), "bolt_shut"});
      } else {
        m.hand[1].push_back({at(1.68f), at(1.90f), "charge", {}, {}, {-0.045f, 0.020f, 0.0f}});
        m.part[GB_CHARGE] = {K(0), K(at(1.72f)), K(at(1.88f), c.pull), K(at(1.91f), c.pull), K(at(1.91f) + 0.05f), K(T)};
        m.part[GB_BOLT] = {K(0, c.stays ? back : vec3()), K(at(1.72f), c.stays ? back : vec3()), K(at(1.88f), back), K(at(1.91f), back), K(at(1.91f) + 0.05f), K(T)};
        m.knock.push_back({at(1.86f), {0, 0, 0.0040f}, {0.8f, -0.4f, 0}, 7, 12}); m.knock.push_back({at(1.91f) + 0.04f, {0, 0.0008f, -0.0045f}, {-1.5f, 0.3f, 1.0f}, 9, 12});
        m.cue.push_back({at(1.74f), "bolt_back"}); m.cue.push_back({at(1.92f), "bolt_shut"});
      }
      m.hand[1].push_back({at(2.24f), T, "left", {}, {}, {-0.020f, -0.030f, 0.0f}});
    } else m.hand[1].push_back({at(way ? 1.90f : 1.80f), T, "left", {}, {}, {-0.020f, -0.035f, 0.0f}});
  }
  // ---- what it comes up with, the first time: its handle pulled
  {
    Move& m = add("draw", 1.05f);
    m.gun = {K(0, {0.02f, -0.20f, 0.06f}, {-38, 20, 24}), K(0.24f, {-0.004f, -0.006f, 0.028f}, {12, -9, -14}), K(0.44f, {-0.006f, 0.004f, 0.030f}, {13, -10, -16}), K(0.62f, {-0.004f, 0.004f, 0.032f}, {11, -9, -13}), K(0.88f, {0, -0.002f, 0.002f}, {-1, 0.4f, 1}), K(1.05f)};
    const std::string by = c.shuts == "charge" ? "charge" : "charge";
    m.hand[1] = {{0, 0.02f, "pouch", {}, {}, {}}, {0.30f, 0.50f, by, {}, {}, {-0.03f, 0.03f, 0}}, {0.90f, 1.05f, "left", {}, {}, {-0.03f, -0.02f, 0}}};
    m.part[GB_CHARGE] = {K(0), K(0.34f), K(0.47f, c.pull), K(0.50f, c.pull), K(0.55f), K(1.05f)};
    m.part[GB_BOLT] = {K(0), K(0.34f), K(0.47f, back), K(0.50f, back), K(0.55f), K(1.05f)};
    m.knock = {{0.46f, {0, 0, 0.0035f}, {0.9f, -0.3f, 0}, 7, 12}, {0.54f, {0, 0.0006f, -0.0045f}, {-1.4f, 0.3f, 0.9f}, 9, 12}};
    m.cue = {{0.36f, "bolt_back"}, {0.51f, "bolt_shut"}};
  }
  // ---- looked over: its left side, its right side, back
  {
    Move& m = add("inspect", 3.6f);
    m.gun = {K(0), K(0.45f, {-0.050f, 0.030f, 0.030f}, {12, -38, -22}), K(1.15f, {-0.060f, 0.036f, 0.034f}, {15, -46, -30}), K(1.55f, {-0.056f, 0.034f, 0.034f}, {14, -43, -28}), K(2.10f, {-0.020f, 0.028f, 0.060f}, {20, 30, 24}), K(2.75f, {-0.014f, 0.030f, 0.064f}, {22, 36, 30}), K(3.35f, {0, -0.003f, 0.002f}, {-1, 0.5f, 1}), K(3.6f)};
    m.hand[1] = {{0, 0.10f, "left", {}, {}, {}}, {0.55f, 1.55f, "mag", {}, {}, {-0.03f, -0.05f, 0}}, {2.05f, 3.6f, "left", {}, {}, {-0.03f, -0.04f, 0}}};
  }
  // ---- a blow with its stock
  {
    Move& m = add("butt", 0.62f);
    m.gun = {K(0), K(0.13f, {0.030f, -0.020f, 0.060f}, {18, 26, 12}), K(0.24f, {-0.060f, 0.040f, -0.090f}, {24, 72, 34}), K(0.34f, {-0.050f, 0.034f, -0.070f}, {20, 62, 28}), K(0.54f, {0.002f, -0.002f, 0.004f}, {-1, -1, 0}), K(0.62f)};
    m.knock = {{0.24f, {0, 0, 0.008f}, {1, -2, 1}, 9, 12}};
  }
}

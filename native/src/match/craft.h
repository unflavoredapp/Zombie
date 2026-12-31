// What the war is ridden and flown in, and what a sniper puts down: his tactical insertion, and the C4 he opens a nest in a mountain with.
#pragma once
#include "../base/vec.h"

enum CraftKind : u8 { CK_HUMMER, CK_BIKE, CK_APACHE, CK_JET };
struct Craft {
  CraftKind kind = CK_HUMMER;
  int team = 0;
  vec3 p, v, home;
  float yaw = 0, pitch = 0, roll = 0, homeYaw = 0;
  float hp = 400, rotor = 0, cool = 0, back = 0;   // back: until it is there again, once it is gone
  int seat[2] = {255, 255};
  int mag = 200;
  bool live = true;
};
// how large one is, for a round or a blast: half its length, its height, half its width
inline vec3 craftHalf(CraftKind k) { return k == CK_BIKE ? vec3(1.05f, 1.15f, 0.42f) : k == CK_HUMMER ? vec3(2.45f, 1.85f, 1.15f) : k == CK_APACHE ? vec3(7.6f, 3.4f, 2.6f) : vec3(7.2f, 2.3f, 5.4f); }
constexpr float WELD_FAR = 1.9f;                   // how far from a man's eyes his torch still reaches one
// a line from o along d (one long): where it comes into it, and which way what it meets there looks
inline bool hitCraft(const Craft& c, vec3 o, vec3 d, float far, float& t, vec3* n = nullptr) {
  const vec3 h = craftHalf(c.kind), f{-std::sin(c.yaw), 0, -std::cos(c.yaw)}, r{f.z, 0, -f.x};
  const vec3 q = o - (c.p + vec3(0, h.y * 0.5f, 0));
  const float lo[3] = {dot(q, r), q.y, dot(q, f)}, ld[3] = {dot(d, r), d.y, dot(d, f)}, hh[3] = {h.z, h.y * 0.5f, h.x};
  float t0 = 0, t1 = far;
  int by = 1;
  for (int k = 0; k < 3; k++) {
    if (std::fabs(ld[k]) < 1e-6f) { if (std::fabs(lo[k]) > hh[k]) return false; continue; }
    float a = (-hh[k] - lo[k]) / ld[k], b = (hh[k] - lo[k]) / ld[k];
    if (a > b) std::swap(a, b);
    if (a > t0) t0 = a, by = k;
    t1 = std::min(t1, b);
    if (t0 > t1) return false;
  }
  t = t0;
  if (n) *n = (by == 0 ? r : by == 1 ? vec3(0, 1, 0) : f) * (ld[by] > 0 ? -1.0f : 1.0f);
  return true;
}
inline int craftSeats(CraftKind k) { return k == CK_JET ? 1 : 2; }
inline const char* craftName(CraftKind k) { return k == CK_HUMMER ? "Humvee" : k == CK_BIKE ? "Dirt bike" : k == CK_APACHE ? "Apache" : "Jet"; }
// where a seat is, from its middle, its front to -z
inline vec3 craftSeat(CraftKind k, int s) {
  if (k == CK_BIKE) return s ? vec3(0, 0.95f, 0.42f) : vec3(0, 0.95f, -0.12f);
  if (k == CK_HUMMER) return s ? vec3(0, 1.55f, 0.15f) : vec3(-0.42f, 0.85f, -0.35f);
  if (k == CK_APACHE) return s ? vec3(0, 1.15f, -1.55f) : vec3(0, 1.55f, -0.15f);
  return vec3(0, 1.15f, -0.4f);
}

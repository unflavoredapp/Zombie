// What each side paints its vehicles with: three colours a kind (light it throws back), told apart by the pattern on their sheets (tools/craftkit.h blotAt). The game and
// tools/craftview.cpp both go by these.
#pragma once
#include "../match/craft.h"

struct Livery { vec3 a, b, c; };
inline const Livery& liveryOf(int kind, int team) {
  static const Livery L[CRAFT_KINDS][2] = {
      /* jeep  */ {{{0.330f, 0.250f, 0.155f}, {0.300f, 0.225f, 0.138f}, {0.315f, 0.240f, 0.150f}}, {{0.068f, 0.088f, 0.044f}, {0.150f, 0.128f, 0.078f}, {0.020f, 0.021f, 0.018f}}},
      /* bike  */ {{{0.300f, 0.228f, 0.140f}, {0.280f, 0.210f, 0.130f}, {0.290f, 0.220f, 0.135f}}, {{0.062f, 0.080f, 0.040f}, {0.062f, 0.080f, 0.040f}, {0.050f, 0.066f, 0.034f}}},
      /* tank  */ {{{0.400f, 0.310f, 0.200f}, {0.372f, 0.286f, 0.182f}, {0.386f, 0.298f, 0.190f}}, {{0.066f, 0.086f, 0.042f}, {0.160f, 0.136f, 0.082f}, {0.019f, 0.020f, 0.017f}}},
      /* wasp  */ {{{0.021f, 0.022f, 0.024f}, {0.020f, 0.021f, 0.023f}, {0.022f, 0.023f, 0.025f}}, {{0.044f, 0.056f, 0.036f}, {0.100f, 0.094f, 0.066f}, {0.022f, 0.026f, 0.020f}}},
      /* jet   */ {{{0.200f, 0.212f, 0.225f}, {0.130f, 0.142f, 0.156f}, {0.200f, 0.212f, 0.225f}}, {{0.165f, 0.205f, 0.240f}, {0.075f, 0.100f, 0.128f}, {0.225f, 0.250f, 0.265f}}},
  };
  return L[kind < CRAFT_KINDS ? kind : 0][team & 1];
}
inline vec3 livery(int kind, int team, float pat) { const Livery& l = liveryOf(kind, team); return pat < 0.5f ? mix(l.a, l.b, pat * 2) : mix(l.b, l.c, pat * 2 - 1); }

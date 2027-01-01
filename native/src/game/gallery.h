// Pictures of what one has, taken as it is: every weapon in its paint with what is on it, and the soldier who carries it.
#pragma once
#include "../match/craft.h"
#include "bodies.h"

class Gallery {
 public:
  struct Shot { Tex tex; float used = 0; };
  // a weapon from its side, its muzzle to the left; made the first time it is asked for (a few a frame at the most: null until then)
  const Tex* weapon(int item, int parts, int paint);
  const Tex* part(int slot, int k);
  const Tex* craft(CraftKind k, int paint);   // a vehicle, its front to the left
  // the soldier as he stands now, with that in his hands
  struct Figure { Man man; Tex tex; float turn = 0; bool begun = false; };
  void figure(Figure& f, int w, int h, float dt, int look, int item, int parts, int paint, float zoom = 1, float lift = 0);
  void frame() { made = 0; time += 1; }
  static constexpr int GW = 384, GH = 176;

 private:
  std::unordered_map<u64, Shot> shots;
  int made = 0;
  float time = 0;
  void put(const Held& h, int parts, int paint);
};
extern Gallery gallery;

// Water that has got loose. A tank stands full; its glass takes a few rounds, each of them a hole it squirts from, and then goes all at once - or at once if a
// charge goes off beside it. What stood in there runs out over the floor, as shallow water does: from square to square, faster where it is deep, round what is in
// its way and through whatever door is open, knocks over whoever stands in the worst of it, and is gone down the drains a while later.
#pragma once
#include "../base/json.h"
#include "../base/vec.h"
#include <vector>

class PhysWorld;
class Flood {
 public:
  static constexpr float CELL = 0.4f, SAND = 0.2f, TOP = 0.32f;   // TOP: how far under the tank's lid the water stands
  bool any = false, loose = false;
  int nx = 0, nz = 0;
  float x0 = 0, z0 = 0, floor = 0;         // the corner of the first square; the height all of it is told over
  Box3 tank;                               // what the water stood in
  float full = 0;                          // how deep it was in there
  float since = -1;                        // s since the first pane went (less than nothing: none has)
  int side = 1;                            // ...and which way it fell: 1 to the greater z, -1 to the lesser
  std::vector<float> h, u, v, foam;        // how deep; how fast over the edge towards x + 1, z + 1; how white
  struct Leak { vec3 at, dir; float t = 0; u32 pane = ~0u; };
  std::vector<Leak> leaks;
  void begin(PhysWorld& w, const Json& tank);
  void step(PhysWorld& w, float dt);
  void shot(PhysWorld& w, u32 pane, vec3 at, vec3 dir, float damage, u32 by);   // a round against its glass
  void gone(PhysWorld& w, u32 pane, vec3 dir, u32 by);                          // that pane has gone
  void stale(const Box3& b) { if (any) old.push_back(b); }                      // what stood there is another way now
  float deep(vec3 p) const;                // over p's feet
  vec3 flow(vec3 p) const;                 // which way it goes there, m/s
  bool in(int i, int k) const { return i >= 0 && k >= 0 && i < nx && k < nz; }
  float left() const { return since < 0 ? 1 : level; }   // how much of it is still in there (0..1)

 private:
  struct Pane { u32 piece; float hp, due; u32 by; int row, a, b, s; bool up; };   // row: the edge it stands on; from a to b; which side of the tank
  std::vector<Pane> panes;
  std::vector<u8> shut;                    // 1: nothing gets by towards x + 1, 2: towards z + 1, 4: solid
  std::vector<float> bed;                  // how high the floor lies there
  std::vector<Box3> old;
  float level = 1, still = 0;
  bool tankAt(int i, int k) const;
  void look(const PhysWorld& w, int i, int k);
};

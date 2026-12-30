// Where one can walk: every floor of the map in half-metre squares, floors over floors, and the way from one place to another over them -
// steps up, over sills, down off ledges. It is worked out from what is solid, and again wherever that changes.
#pragma once
#include "../base/vec.h"
#include "../base/rng.h"
#include <vector>

class PhysWorld;
struct WayPoint { vec3 p; u8 how = 0; };  // 1: jump to it, 2: crouch on the way, 4: drop down to it

class Nav {
 public:
  static constexpr float CELL = 0.5f;
  void build(const PhysWorld& w, vec3 lo, vec3 hi);
  void stale(const Box3& b);                          // something there is gone, or lies there now
  int mend(const PhysWorld& w, int most);             // ...so these squares are looked at again, no more than that many at a time: how many are left
  bool path(vec3 from, vec3 to, std::vector<WayPoint>& out, int most = 60000, Rng* wander = nullptr) const;
  int nodeAt(vec3 p, float up = 1.2f) const;          // the floor under p, or near it (-1: none)
  vec3 place(int node) const;
  bool line(vec3 a, vec3 b) const;                    // can one walk straight from a to b
  size_t size() const { return nodes.size(); }
  bool random(Rng& r, vec3 near, float reach, vec3& out) const;
  void markDanger(vec3 p, float much);                // somebody died here: ways round it are better
  void shun(vec3 p);                                  // it does not go through there, as it turns out
  void calm(float k);
  float wet = -99;                                    // what lies lower than this is under water: nobody goes there gladly
  int reachable(int node) const { return node < 0 ? 0 : nodes[node].part; }

 private:
  struct Node { float y; u16 cx, cz; u8 low, wall; u16 danger; i32 next; i32 part; float over; i8 ox, oz; };  // low: only crouched; wall: how near a wall; part: which piece of the map hangs together; over: the next floor above it, whether one can be there or not; ox, oz: how far off the middle of its square one stands (cm: in a narrow doorway)
  std::vector<i32> col, spare;                        // (spare: places in `nodes` that stand for nothing now)
  std::vector<Node> nodes;
  std::vector<i32> hot;                               // those with danger on them
  std::vector<u8> old;                                // squares to be looked at again...
  std::vector<i32> queue;                             // ...in the order they came up
  size_t next_ = 0;
  int nx = 0, nz = 0;
  float x0 = 0, z0 = 0, top = 0, bottom = 0;
  void column(const PhysWorld& w, int cx, int cz, std::vector<Node>& out) const;
  template <class F> void each(int n, F f) const;     // f(node, cost, how)
  void walls(int cx0, int cz0, int cx1, int cz1);
  void parts();
  mutable std::vector<float> g;
  mutable std::vector<i32> came;
  mutable std::vector<u32> seen;
  mutable u32 stamp = 0;
};

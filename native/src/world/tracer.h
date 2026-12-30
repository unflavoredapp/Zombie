// Rays against a map that stands still: a tree of boxes (as they are turned) and triangles. What the light is worked out with, here and in the game.
#pragma once
#include "../base/vec.h"
#include "../base/rng.h"

struct Hit { float t = 1e30f; u32 prim = ~0u; i32 face = -1; float s = 0, r = 0; vec3 n; bool back = false; };

class Tracer {
 public:
  struct Prim {
    vec3 a, b, c;      // a box: its middle, its half size, nothing; a triangle: a corner and its two sides
    mat3 m;            // a box: its three axes
    u32 ref;           // whose it is
    u8 kind;           // 0 a box, 1 a triangle
    u8 cover;          // of 255: how many rays it stops (a leaf's card, bars)
  };
  void box(vec3 at, quat rot, vec3 half, u32 ref, float cover = 1);
  void tri(vec3 a, vec3 b, vec3 c, u32 ref, float cover = 1);
  void build();
  // the first thing a ray strikes within far
  bool hit(vec3 o, vec3 d, float far, Hit& h, Rng* r = nullptr) const;
  bool blocked(vec3 o, vec3 d, float far, Rng* r = nullptr) const;
  // is p inside a box (that stops everything), `in` or deeper, one not `not_`
  bool inside(vec3 p, float in, u32 not_ = ~0u, u32* who = nullptr) const;
  const Prim& prim(u32 i) const { return prims[i]; }
  size_t size() const { return prims.size(); }

 private:
  struct Node { vec3 lo; u32 at; vec3 hi; u32 n; };  // n 0: its two halves are at at, at + 1
  std::vector<Prim> prims;
  std::vector<Node> nodes;
  u32 split(u32 node, u32 a, u32 b, std::vector<Box3>& bx, std::vector<u32>& order, int depth);
};

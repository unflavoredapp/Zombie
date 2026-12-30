// The pieces everything solid is made of: convex outlines drawn out along one of their own axes (a wall, a slab, a shard of either, a post).
#pragma once
#include "../base/vec.h"
#include "../base/rng.h"

struct Prism {
  vec3 pos;                 // its frame in the world
  mat3 m;
  u8 ax = 1;                // the axis it is drawn out along,
  float lo = -0.5f, hi = 0.5f;  // from here to here
  std::vector<vec2> pts;    // its outline in the other two (ax + 1, ax + 2), left round

  vec3 local(vec2 p, float h) const { vec3 l; l[ax] = h; l[(ax + 1) % 3] = p.x; l[(ax + 2) % 3] = p.y; return l; }
  vec3 at(vec2 p, float h) const { return pos + m * local(p, h); }
  vec2 flat(vec3 world) const { vec3 l = mulT(m, world - pos); return {l[(ax + 1) % 3], l[(ax + 2) % 3]}; }
  float along(vec3 world) const { return dot(m.c[ax], world - pos); }
  float area() const;
  vec2 mid() const;         // of its outline
  vec3 middle() const { return at(mid(), (lo + hi) * 0.5f); }
  float volume() const { return area() * (hi - lo); }
  Box3 bounds() const;
  bool holds(vec3 p, float slack = 0) const;
};
struct Obb { vec3 c; mat3 m; vec3 h; };
Obb obbOf(const Prism& p);
Prism prismOf(vec3 pos, quat rot, vec3 half);  // a box, drawn out along its thinnest axis
bool rayPrism(const Prism& p, vec3 o, vec3 d, float far, float& t, vec3& n, float* out = nullptr);
bool rayObb(const Obb& b, vec3 o, vec3 d, float far, float& t, vec3& n);

// cutting outlines
float polyArea(const std::vector<vec2>& p);
vec2 polyMid(const std::vector<vec2>& p);
bool polyHolds(const std::vector<vec2>& p, vec2 q, float slack = 0);
void cutPoly(std::vector<vec2>& p, vec2 n, float d);  // keeps where dot(n, p) <= d
vec2 nearOnPoly(const std::vector<vec2>& p, vec2 q, vec2* n = nullptr);  // the nearest point of its edge, and the way out there

// where two boxes touch or run into each other: up to eight points, the normal from a to b. How deep: positive when they are into each other
struct Touch { vec3 at; float deep; u32 id; };
struct Contact { vec3 n; Touch p[8]; int count = 0; };
bool touch(const Obb& a, const Obb& b, float margin, Contact& c);
// ...and the size of the patch they share, its middle (for what stands on or hangs from what)
bool sharedPatch(const Obb& a, const Obb& b, float margin, float& area, vec3& mid, vec3& n, std::vector<vec3>* outline = nullptr);

// an outline broken into cells round scattered points
struct Shard { std::vector<vec2> pts; std::vector<int> beside; };  // beside[i]: the shard over its i-th side, -1: the edge of the whole
std::vector<Shard> shatter(const std::vector<vec2>& outline, const std::vector<vec2>& sites);

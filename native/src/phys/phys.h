// What is solid, what holds it up, and what happens when it no longer does.
//
// Everything a map is built of is a piece: a part as it was put there, a prop, or a shard of either. Pieces that touch are bonded, each bond as strong
// as the patch they share. Whatever is broken, the weight of all that is above finds its way down through the bonds that are left: a bond with more on it
// than it bears gives way, and a piece with no way down to the ground falls, together with whatever still hangs on it, as one heavy body. It breaks up
// where it strikes, comes to rest, and is something to stand on and hide behind again.
#pragma once
#include "../world/map.h"
#include "../world/materials.h"
#include "belts.h"
#include "flood.h"
#include "shape.h"
#include <deque>

// (shared/collision.js COL)
enum SolidFlag : u32 { COL_STATIC = 1, COL_STRUCT = 2, COL_HUMANPASS = 4, COL_NOBLOCK = 8, COL_TREE = 16, COL_NOBULLET = 32 };

enum PieceState : u8 { STANDS, FALLS, LIES, GONE };
enum PieceFlag : u16 {
  P_SOLID = 1, P_FIXED = 2 /* never breaks, never moves */, P_PANE = 4, P_TRIM = 8, P_GHOST = 16 /* solid, and drawn as something else */, P_PROP = 32, P_SHARD = 64, P_BARE = 128 /* what covered its hidden faces is gone */,
  P_GROUND = 256 /* it stands on the earth itself */, P_LAMP = 512, P_HUNG = 1024 /* bonded to what was nearest: nothing of it touches */, P_SKIN = 2048,
  P_PANEL = 4096 /* one of the panels a large wall, floor or roof is made of */, P_CAR = 8192 /* what is left of a car: drawn with its own picture */,
  P_OUT = 16384 /* a lamp that shines no more */
};
constexpr u32 NOBODY = ~0u;
bool tankGlass(u16 mat);           // (thick: it holds a body and a round, up to a point - flood.cpp)

struct Piece {
  Prism shape;                // (of one that falls: in its body's own frame)
  u32 part = NOBODY;
  i32 prop = -1;
  u16 mat = 0, flags = 0;
  Stuff stuff = Stuff::BRICK;
  PieceState state = STANDS;
  float mass = 0;
  vec3 mid;
  Box3 box;
  std::vector<u32> bonds, cols;
  std::vector<vec2>& pts() { return shape.pts; }
  std::vector<u32> over;      // of a shard: what is over each side of its outline (NOBODY: the edge it had as a whole, or nothing any more)
  int body = -1, cell = 0;
  float high = 0;             // how far it is from the ground by way of what holds it (1e9: nothing does)
  u32 under = NOBODY;         // ...and which of its neighbours that way goes by (NOBODY: the ground itself)
  float load = 0, strain = 0; // what rests on it; the worst of its bonds, of what they bear
  u32 by = NOBODY;            // whose doing it is
  u32 mark = 0;
  int batch = 0;              // the breaking it came out of
  u16 turns = 0;              // how often it has come to rest
};
struct Bond { u32 a, b; vec3 at, n; float area, strong, load; bool gone; float force = 0; /* how much a hands to b, in kN (less than nothing: b to a) */ };

enum ColKind : u8 { C_BOX, C_CYL, C_WALL, C_SLAB, C_TILT };
struct Col { ColKind kind; bool gone; u32 piece, flags; float x, z, y0, y1, hx, hz, c, s, r; };

struct Body {
  vec3 x, v, w, last, ref{1e9f, 0, 0};
  quat q, lastQ, refQ;
  float refT = 0;             // (where it was a moment ago)
  float mass = 0, im = 0, radius = 0, still = 0, age = 0, jolt = 0;
  mat3 iLocal, iWorld;        // (upside down: 1 / inertia)
  std::vector<u32> pieces;
  std::vector<Obb> obb;       // its pieces' boxes, in its own frame
  Box3 box;
  vec3 joltAt;
  u32 by = NOBODY, id = 0;
  int kin = -1;               // which car it is off: its pieces go through one another until they are clear of each other
  bool alive = false, asleep = false;
};

// what a car comes apart into (rides.bin, cut by tools/models.cpp): told from its own middle on the ground, its front to -z
struct CarPart { std::string name; Box3 box; float mass = 1; int mesh = -1; };
struct CarKind { std::string name; std::vector<CarPart> parts; };
extern std::vector<CarKind> carKinds;
struct Car {
  int kind = -1;
  vec3 at;
  float ry = 0;
  std::vector<u32> solid, bits;   // what one walks into while it is whole; and once it is not, a piece for each of its parts
  bool gone = false;
  float hp = 100, burns = -1, since = 0;   // burns: how long until its tank goes; since: how long ago that was
  u32 by = NOBODY;
};
struct Wreck { int car; vec3 at; u32 by; };

struct PhysEvent {
  enum Kind : u8 { CHIPS /* small bits thrown out: size how far round, n how many */, DUST, THUD, GIVES /* something heavy begins to go */, PANE /* all of one, in splinters */, SPARKS, LAMP /* one goes out: n 1 it is only cracked */, CRACK /* in the tank's glass: size how far, n how much of it still holds */, BURST /* a pane of the tank has gone, and out comes what was behind it: n how full it was */ } kind;
  Stuff stuff;
  vec3 at, dir;
  float size, n;
  vec3 u, v, hit;              // (a pane: its two half sides, where it was struck; under it: v's end)
  float floor = 0;             // ...and the height its splinters fall to
};
struct RayHit { float t = 0; vec3 n; u32 piece = NOBODY; int body = -1; bool ground = false; Stuff stuff = Stuff::EARTH; u16 mat = 0; float out = 0; };

class PhysWorld {
 public:
  std::deque<Piece> pieces;
  std::deque<Bond> bonds;
  std::deque<Col> cols;
  std::deque<Body> bodies;
  std::vector<PhysEvent> events;   // since they were last looked at
  std::vector<u32> freshBodies;    // bodies there have been since
  std::vector<u32> endedBodies;
  struct Laid { u32 id; vec3 x; quat q; float t; };
  std::vector<Laid> laid;          // those that have just come to rest: drawn as they fell for a moment longer, until the square they lie in is
  std::vector<u8> cellDirty;       // squares of the map that look different now
  std::vector<Car> cars;           // that stand about
  std::vector<Wreck> wrecks;       // those that have blown up since they were last looked at
  std::vector<Box3> changed;       // where something solid went, or came to lie, since it was last asked (the ways bots know)
  Flood flood;                     // what stands in a tank, and runs where it will once that is broken
  // ---- escalators
  std::vector<Belt> belts;
  bool power = true;                  // (without it no escalator runs)
  void rides(vec3 p);              // somebody is there: the one he steps onto begins to go
  vec3 carried(vec3 p) const;      // how fast what he stands on takes him along
  int beltAt(vec3 p) const;
  const MapData* map = nullptr;
  const std::vector<Model>* models = nullptr;
  int cellsX = 0;
  float cellSize = 16, cellFrom = 0;

  void build(const MapData& m, const std::vector<Model>& mods);
  void reset();                    // as it was in the beginning

  // ---- standing on it, walking into it
  float ground(float x, float z, float y, float r, u32* who = nullptr) const;      // the highest thing no more than a step over y
  bool push(vec3& p, float r, float h, u32* who = nullptr) const;                  // out of whatever a body of radius r, h tall at p stands in
  // ...the same for somebody on his feet. What has fallen, and what is left of what was broken, is something else to him than a wall: he climbs it (top:
  // how high it is where he means to go), and it never holds him: what came to lie on top of him, or he got into, does not stop him getting out
  struct Way { const vec3* from = nullptr; bool through = false; /* out: */ bool loose = false, inside = false; float top = -1e9f; u32 pane = NOBODY; };   // pane: glass that stops him
  bool push(vec3& p, float r, float h, Way& way) const;
  float ceiling(float x, float z, float from, float r) const;
  // is there nothing but the ground itself about there (as far as anybody can tell quickly)
  bool open(float x, float z, float r) const {
    int x0 = clampv((int)((x - r - gfrom) / GRID), 0, gn - 1), x1 = clampv((int)((x + r - gfrom) / GRID), 0, gn - 1), z0 = clampv((int)((z - r - gfrom) / GRID), 0, gn - 1), z1 = clampv((int)((z + r - gfrom) / GRID), 0, gn - 1);
    for (int j = z0; j <= z1; j++) for (int i = x0; i <= x1; i++) if (!grid[(size_t)j * gn + i].cols.empty()) return false;
    return true;
  }
  bool fits(vec3 p, float r, float h) const { vec3 q = p; push(q, r, h); return std::fabs(q.x - p.x) + std::fabs(q.z - p.z) < 1e-5f; }
  // ---- shooting at it, seeing through it
  bool ray(vec3 o, vec3 d, float far, RayHit& h, u32 skip = COL_NOBULLET | COL_NOBLOCK) const;
  bool clear(vec3 a, vec3 b) const;
  bool along(vec3 o, vec3 d, float far, u16 what, std::vector<std::pair<float, u32>>& out) const;  // the pieces of a kind (P_PANE, P_LAMP) a line goes through on its way, solid or not

  // ---- breaking it
  void blast(vec3 at, float radius, float power, u32 by);
  void strike(u32 piece, vec3 at, vec3 dir, float damage, u32 by);
  void pane(u32 piece, vec3 dir, u32 by, const vec3* hit = nullptr);
  // ---- lamps: each part that shines is of one of the map's lamps (MapData::lampParts). Shot, or gone, or fallen, it shines no more
  void lampHit(u32 piece, vec3 at, vec3 dir, float damage, u32 by);
  std::vector<float> lampOn;       // how much of each still shines (1: as it was built)
  std::vector<u16> lampsNew;       // those that have changed since they were last looked at
  void wreck(int car, vec3 from, float power, u32 by);   // it comes apart, and its parts fly
  // something heavy (kg, m/s) is driven into one of them, along dir: does it go through? What that costs it, as a share of its speed (1: it is stopped). hard: how
  // much worse it is at it than what goes on tracks
  float ram(u32 piece, vec3 at, vec3 dir, float mass, float speed, float wide, float hard, u32 by);
  // ---- trees: one that is run down or blown over goes that way, and lies there (engine/land.h draws it)
  struct Felled { u32 tree; vec3 at, way; float t; u32 by; };
  std::vector<Felled> felled;      // all that have gone so far
  void fell(u32 piece, vec3 way, u32 by);
  void step(float dt);
  // the hardest thing falling on somebody at p (r wide, h tall): how hard (kg m/s over his own weight), whose doing
  float crushed(vec3 p, vec3 v, float r, float h, u32& by, u32& what) const;
  int falling() const { int n = 0; for (auto& b : bodies) n += b.alive && !b.asleep; return n; }
  float now_ = 0;
  u32 era = 0;                     // how often it has been built (a piece's number means another one each time)
  Rng rng{77};
  // how a map is built: a blast's shock goes this much further than its hole and leaves this much of a joint right beside it; a joint gives once it has
  // this much more on it than it bears
  float shock = 1.2f, left = 0.5f, gives = 3;

  static constexpr float STEP_UP = 0.45f;

 private:
  static constexpr float GRID = 4;
  int gn = 0;
  float gfrom = 0;
  struct Square { std::vector<u32> cols, pieces; };
  std::vector<Square> grid;
  u32 stamp = 1;                   // (pieces' marks. What a question has looked at already each thread keeps for itself: phys.cpp, Seen)
  std::vector<u32> shaken;         // pieces something near was taken from: what they rest on is worked out anew
  std::vector<std::vector<u32>> ghosts;  // ghosts[k]: the pieces a ghost goes with
  std::vector<u32> ghostOf;
  std::vector<std::pair<u32, float>> spots;  // where bullets have worn it
  struct Wear { u32 piece; vec3 at; float n; };
  std::vector<Wear> wear;
  std::vector<i32> treeOf;         // of each piece: which of the map's trees its post stands for (-1: none)
  std::vector<i32> lampOf;         // of each part: which of the map's lampParts it is (-1: it does not shine)
  void dark(u32 k);                // it gives no light from now on
  int batches = 0;
  u32 bodyIds = 0;
  float settleWait = 0;
  int lying = 0;
  float levelY = 0, hx = 0, hz = 0;

  friend class PieceMesher;
  friend class Flood;
  u32 add(Piece&& p);
  void addCols(u32 k, const std::vector<Col>* own = nullptr);
  void dropCols(u32 k);
  void place(u32 k);               // into the grid of all pieces
  void unplace(u32 k);
  template <class F> void squares(const Box3& b, F f) const;
  void near(const Box3& b, std::vector<u32>& out) const;  // pieces whose boxes meet b
  u32 bond(u32 a, u32 b, vec3 at, vec3 n, float area);
  void bondWith(u32 k, float margin);
  void cut(u32 bond);
  void take(u32 k);                // out of the world
  void shake(u32 k) { shaken.push_back(k); }
  void bare(u32 k);                // what lay against it is gone
  void openUp(u32 k);              // a panel that is no longer to be drawn as part of the whole it is of
  void panels();                   // ...and how the large ones come to be made of them
  std::vector<u8> opened;          // of each part of the map: is it drawn panel by panel
  std::vector<std::vector<u32>> panelsOf;   // its panels (none: it is in one piece); the first of them has the part's own number
  void dirty(u32 k);
  int cellAt(vec3 p) const;
  float bearing(const Bond& b) const;
  bool pushCol(const Col& c, vec3& p, float r, float lo, float hi) const;
  float topOf(const Col& c, float x, float z, float r) const;
  void breakAt(u32 k, vec3 at, float r, vec3 from, float speed, u32 by, bool crack = false);   // crack: nothing comes out of it yet
  void breakUp(u32 k, vec3 at, float speed, u32 by);   // all of it
  void propHit(u32 k, vec3 at, float power, u32 by);
  void support(bool first, bool all = false);
  void letGo(std::vector<u32>& list, u32 by);
  int makeBody(const std::vector<u32>& list, vec3 v, vec3 w, u32 by);
  void endBody(int k);
  void restBody(int k);
  void splitBody(int k);
  void bodiesStep(float dt);
  void hang();
  void makeBelts();
  void beltsStep(float dt);
  float beltGround(float x, float z, float lim, float h, u32* who) const;
  bool beltRay(vec3 o, vec3 d, float far, float& t, vec3& n, u32& who) const;
  std::vector<u32> firstPieces;
};

template <class F> void PhysWorld::squares(const Box3& b, F f) const {
  int x0 = clampv((int)((b.lo.x - gfrom) / GRID), 0, gn - 1), x1 = clampv((int)((b.hi.x - gfrom) / GRID), 0, gn - 1), z0 = clampv((int)((b.lo.z - gfrom) / GRID), 0, gn - 1), z1 = clampv((int)((b.hi.z - gfrom) / GRID), 0, gn - 1);
  for (int z = z0; z <= z1; z++) for (int x = x0; x <= x1; x++) f((size_t)z * gn + x);
}

// a square of the map as it stands now, and a falling body in its own frame, as triangles
// (a square, and which stretch of it is of which piece: when it is made anew only what looks different since is worked out)
struct CellMesh {
  MeshOut list[3];
  struct Of { u32 k; u64 sig; u32 v[3], i[3]; };   // where its corners and its numbers begin in each list
  std::vector<Of> of;
};
class PieceMesher {
 public:
  static void cell(const PhysWorld& w, int cell, MeshOut lists[3]);
  static void cell(const PhysWorld& w, int cell, CellMesh& now, const CellMesh* was);
  static void body(const PhysWorld& w, const Body& b, MeshOut lists[3]);
  static void piece(const PhysWorld& w, u32 k, MeshOut lists[3]);

 private:
  static void sorted(const PhysWorld& w, u32 k, MeshOut lists[3]);
  static u64 sigOf(const PhysWorld& w, u32 k);
};

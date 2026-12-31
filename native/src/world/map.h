// A finished map (tools/cook.cpp makes it, maps.dll carries it): its parts, what is solid, its props, the ground, its lamps, and how the light
// falls on all of it. Everything here is plain data laid out as it is used: loading one is copying it.
#pragma once
#include "../base/files.h"
#include "../base/json.h"
#include "../base/vec.h"

enum Shape : u8 { BOX, CYL, PRISM, CONE, SLICE };
enum PartFlag : u8 { PF_SOLID = 1, PF_SLANT = 2, PF_GLASS = 4, PF_TRIM = 8, PF_BARE = 16, PF_FIXED = 32 /* never breaks: the ground slab, the fence */, PF_LAMP = 64 };

struct Part {
  vec3 pos;
  quat rot;
  vec3 half;      // a cylinder's or a cone's: radius, half its height, radius
  u16 mat;
  u8 shape, flags;
  i32 owner;      // a pane's joinery: the pane; else -1
  u32 face;       // the first of its faces (MapData::faces)
  u16 faces, sides;
  u32 line, points;  // a slice's outline: where it begins in MapData::lines, how many points (the foot's, then as many of the top's)
};
// where the light on a face is kept: a rectangle of the map's light pictures
struct Face {
  u16 x, y, w, h;
  u8 page;
  u8 bits;  // 1 2 4 8: this edge (left right foot top) is a corner that shows; 16: nothing of it can be seen while what covers it stands
  u16 zero;
};
enum FaceBit : u8 { FB_L = 1, FB_R = 2, FB_B = 4, FB_T = 8, FB_HID = 16 };

struct Solid {
  float x, z, y0, y1, hx, hz, yaw;
  u32 flags;     // shared/collision.js COL
  i32 part, prop;
  u16 mat;
  u8 type;       // 0 a box turned about Y, 1 a cylinder
  u8 slant;      // (its part lies at a slant: the part itself is what is solid)
};
struct Prop {
  u32 model, seed;
  vec3 pos;
  float ry;
  u32 light;     // the first of its vertices' light (MapData::propLight)
};
struct Lamp { vec3 pos; float reach; vec3 color; u32 part; };

struct Sub { u16 mat; u16 zero; u32 vert, verts, index, indices; };
struct ModelBox { float x, y, z, sx, sy, sz; u32 flags; };
struct ModelCyl { float x, z, r, h, base; u32 flags; };
struct Model {
  std::string name;
  std::vector<Sub> subs;
  std::vector<vec3> pos, nrm, col;
  std::vector<vec2> uv;
  std::vector<u32> index;
  std::vector<ModelBox> boxes;
  std::vector<ModelCyl> cyls;
  Box3 bounds;
  // ...and with less to it, for far off and for further off still (tools/less.h): each sub's triangles over the same corners, one after the other
  struct Less { std::vector<u32> index, count; } less[2];
};
constexpr float LESS_AT[2] = {0.035f, 0.14f};     // how far those are from the truth, at most
constexpr float LESS_FROM[2] = {48, 170};         // ...so from how far off they are drawn

struct Env {
  vec3 sunDir{0.4f, 0.7f, 0.3f};  // towards it
  vec3 sun{0, 0, 0};              // what falls on a face square to it
  vec3 skyUp{0, 0, 0};            // what the open sky lays on level ground
  vec3 fog{0, 0, 0};
  float fogFar = 900;             // m: where a third is left
  float exposure = 1;
  float sunSize = 0.02f;
  float glow = 0.05f;
};

// light over the open space: for whatever moves. Each point: r g b light from all round, and how much stronger along x y z (one weight for all three colours)
struct ProbeGrid {
  vec3 from;
  float step = 2, stepY = 2;
  u32 nx = 0, ny = 0, nz = 0;
  std::vector<float> v;  // 7 a point: r g b, dx dy dz, sun
  // (out in the country they go with the land: how high it lies at each of their columns, and how far over that each of the ny of them is)
  std::vector<float> base, up;
};

// Which lamps the light at a place is from: the four that give most of it, and how much of it each gives (of 255). The rest is everything else. So a lamp can
// be shot out, or fall with its ceiling, and its light is gone from wherever it fell, straight or by way of a wall
struct Share { u16 id[4]; u8 k[4]; };
struct LampPart { u32 part; u16 lamp; u16 zero; float much; };   // a part that shines: of which lamp, how much of that lamp's light

struct MapData {
  std::string id, metaText;
  Json meta;
  u32 gridN = 0;
  float gridStep = 2, gridHalf = 0;
  std::vector<float> heights;
  u16 groundMat = 0;
  std::vector<Part> parts;
  std::vector<vec2> lines;
  std::vector<Face> faces;
  std::vector<Solid> solids;
  std::vector<Prop> props;
  std::vector<u32> propLight, propSun;
  std::vector<Lamp> lamps;
  std::vector<float> trees, rocks, crags, bushes;
  Env env;
  u32 lightSize = 0, lightPages = 0;
  std::vector<u32> light, lightDir;  // R11G11B10 floats; r g b the way it comes from (0..255), a how much of the sun
  Face ground{};                     // (the terrain's own)
  ProbeGrid probes;
  u32 lampCount = 0;                 // (their numbers go from 1; 0: this map's light is one and the same whatever happens)
  std::vector<LampPart> lampParts;
  std::vector<Share> lightShare, probeShare;   // of each dot of the light pictures; of each point of the open
  // ---- open country (engine/land.h draws it): what its ground is of, a dot a corner of the grid. First: earth, rock, gravel, what lies under trees. Second: how
  // far inside a road it is (128 at its edge, 16 a metre), which kind of road (100 a kind: tarmac, gravel, earth), mud, a field after the harvest
  std::vector<u32> cover[2];
  std::vector<vec3> beyond;                    // the hills past its edge: rings of points round it (native/maps/valley.mjs)
  std::vector<u32> growSun[3];                 // of each tree, rock and bush: how much of the sun gets to its foot, its middle and its top; how open the sky is there
  std::vector<u8> hillSun;                     // how much of the sun the hills let through, 257 x 257 over all of it
  bool country() const { return !cover[0].empty(); }
  u32 lightRows() const { return lightPages && lightSize ? (u32)(light.size() / ((size_t)lightSize * lightPages)) : lightSize; }

  bool load(Reader r);
  void save(Writer& w) const;
  // the light in the open at p, on something that faces n (as light / PI); sun: how much of the sun reaches there
  vec3 openLight(vec3 p, vec3 n, float* sun = nullptr) const;
  void openAt(vec3 p, float out[7]) const;
  float groundAt(float x, float z) const;
  void floored();                             // nothing grows up through a floor: the ground under one, and a step round it, is bare earth
  float river = -99, lake = -99, dam = 0;     // how high the water stands below the dam and behind it, and where that is (z)
  float arch[2] = {0, 0};                     // ...it bends back into the lake: half as wide as it is, how far in its middle
  float damAt(float x) const { return arch[0] > 0 && x > -arch[0] && x < arch[0] ? dam - arch[1] * (1 - x * x / (arch[0] * arch[0])) : dam; }
  float waterTop(float x, float z) const { return river < -50 ? -99.0f : z < damAt(x) ? lake : z > dam + 80 ? river : -99.0f; }
  vec3 groundNormal(float x, float z) const;
  u16 groundMatAt(float x, float z) const;    // what the ground is of there
};
bool loadModels(Reader r, std::vector<Model>& out);
void saveModels(Writer& w, const std::vector<Model>& models);

// ---------------------------------------------------------------- what is drawn
// One corner of anything that stands still.
struct WVert {
  vec3 pos;
  i8 n[4];
  u16 u, v;      // 1/1024 of a tile, 64 tiles at most
  u32 light;     // where in the light picture (two u16), or with page 255 the light itself (R11G11B10)
  u8 mat, page, sun, vary;
  u8 col[4];
  u16 edge[4];   // half floats: how far to the left, right, foot and top edge that is a corner
};
static_assert(sizeof(WVert) == 40);

struct Tri3 { vec3 a, b, c; };
// (of a triangle's first number the three topmost bits say where it is not drawn: near by, far off, further off still)
constexpr u32 NOT_NEAR = 1u << 29, NOT_FAR = 1u << 30, NOT_FURTHER = 1u << 31, NUMBER = NOT_NEAR - 1;
struct MeshOut { std::vector<WVert> v; std::vector<u32> i; };
void leaveOut(MeshOut& o, size_t from, vec3 size, bool round = false);   // the triangles since `from` of something so large: which of them are not worth drawing from afar
void nearOnly(MeshOut& o, size_t from = 0);       // only what is drawn near by, plain numbers again

u32 packLight(vec3 c);           // to R11G11B10 floats and back
vec3 unpackLight(u32 v);
u16 toHalf(float f);
float fromHalf(u16 h);

// how a face lies: its corner (left foot), across and up it (whole length), its normal. False: it is not a flat one with four corners
struct FaceFrame { vec3 o, u, v, n; };
FaceFrame boxFace(const Part& p, int f);
int faceCount(const Part& p);
// one part as triangles, into the list its material belongs to (opaque, with holes, glass)
void partMesh(const MapData& m, u32 part, MeshOut& out, bool withHidden = false);
// ...one that has been moved from where it was built: all its faces, lit as the open is there (lit false: its light is given it as it is drawn)
void partMesh(const MapData& m, const Part& p, const Face* faces, MeshOut& out, bool withHidden, bool lit = true);
void setPlain(WVert& w, u16 mat, u8 vary);
void setNormal(WVert& w, vec3 n);
void modelMesh(const Model& m, const Prop& p, const u32* light, const u32* sun, MeshOut lists[3]);
int listOf(int mat);  // 0 opaque, 1 with holes, 2 glass, -1 not drawn
// where a point of a face lies on its surface's picture
struct Lay { vec3 au, av; float ou, ov; };
Lay layOf(const Part& p, const FaceFrame& f, bool upright);
void groundMesh(const MapData& m, int cx, int cz, int cells, MeshOut& out);

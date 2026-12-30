// Open country: the land itself, finer the nearer it is; what grows on it, as meshes near by and as pictures far off; grass round whoever looks; the river and
// the lake; the hills beyond. For maps a kilometre wide (MapData::country). The renderer calls it where the walls are drawn.
#pragma once
#include "../world/plants.h"
#include "render.h"

class Land {
 public:
  bool open(const Pack& assets);
  void set(const MapData* m);                 // nullptr: this map has none
  bool on() const { return map != nullptr; }
  void frame(const View& v);                  // what of it is seen from here: once a frame, after the eye's own numbers are set
  void shadows(int c, const Frustum& f);      // into the shadow picture that is bound, seen by the sun
  void depth();                               // where it is, before anything is coloured
  void solid(bool again);                     // ...and what it looks like (again: it has been measured already)
  void water();
  void dug(int i0, int j0, int i1, int j1);   // the ground's corners between these have been moved (MapData::heights)
  void fell(int tree, vec3 way, float t);     // a tree on its way down: which way, how long it has been falling; it stays where it comes to lie. Less than 0: it stands
  void shake(vec3 at, float reach, float much);   // a blast goes through what grows
  ID3D11ShaderResourceView* hills() const { return hillTex.srv; }
  struct { int chunks = 0, near_ = 0, mid = 0, far_ = 0, bushes = 0, tufts = 0; } seen;
  float wind = 0.35f;                         // how hard it blows
  vec2 windWay{0.83f, 0.55f};

 private:
  struct Data {
    vec4 size;         // half of it, corners along a side, 1 / that, how far grass goes
    vec4 light;        // where its light is kept: from, how far; the page
    vec4 page;         // page, how high the river stands, the lake, where the dam is
    vec4 tint[8];      // each kind of ground: its colour (what its picture is multiplied by), how rough
    vec4 look[8];      // which picture, 1 / how wide that is, how deep its relief, how far off it is taken larger
    vec4 blow;         // the wind: which way, how hard, how long it has been blowing
    vec4 blast[4];     // blasts going through what grows: where, how far they have got; blastMore: how hard
    vec4 blastMore;
    vec4 face;         // of pictures of trees: which way they are to face (0: towards the eye)
  };
  struct Chunk { u16 x, z; u8 level; float lo, hi, off; };          // off: how far from the true land a mesh that coarse lies, at most
  struct Inst { vec3 at; float size; float c, s; u32 light, more; };  // more: kind | lying (which way, how far) << 8
  struct Range { u32 index, count, vert; };
  struct Grown { u32 first, count; Box3 box; };
  const MapData* map = nullptr;
  CBuf<Data> data;
  Tex height, slope, cover[2], hillTex, plantTex, farPic, farWay;
  Buf patch, patchIndex, chunkInst, meshV, meshI, plantInst, plantInst2, tiles, beyondV, beyondI, waterV;
  u32 patchFrom[3] = {}, patchCount[3] = {};  // a patch with all its corners, with every other one, every fourth
  u32 beyondCount = 0, waterCount = 0, instRoom = 0;
  ID3D11InputLayout *inPatch = nullptr, *inPlant = nullptr, *inFar = nullptr, *inTile = nullptr, *inBeyond = nullptr, *inWater = nullptr;
  Range range[plants::KINDS][2];
  std::vector<Chunk> chunks[6];               // all of them, level by level
  int side[6] = {};
  std::vector<vec4> chosen[3];
  std::vector<Inst> all;                      // every tree, then every bush, square by square
  std::vector<Grown> squares, scrub;
  std::vector<u32> placeOf;                   // where the trees went, by the map's own numbers
  struct Lot { u32 first, count; };
  Lot lots[plants::KINDS][3], lotsShade[plants::KINDS][3];
  std::vector<Inst> pick[plants::KINDS][3];
  std::vector<vec4> tufts;
  bool rich = true, pictured = false;
  struct Blast { vec3 at; float t, reach, much; };
  std::vector<Blast> blasts;
  float blown = 0;

  void levelOf(int l, int x, int z);
  void choose(int l, int x, int z, vec3 eye, float k, const Frustum& f);
  void gather(const std::vector<Grown>& from, const Frustum& f, vec3 eye, float a, float b, float end, bool shade);
  Lot send(Buf& b, Lot to[plants::KINDS][3]);
  void drawLand(bool depthOnly, bool again);
  void drawPlants(Buf& b, Lot lot[plants::KINDS][3], int pass, bool again);
  void bindPictures(int stage);
  void picture();
  std::vector<u8> slopeAt(int i0, int j0, int i1, int j1) const;
};
extern Land land;

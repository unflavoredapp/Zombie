// What grows: spruces, broad trees, bushes, as meshes near and further off; and where on their one picture (tools/plants.cpp paints it) each kind of twig is.
// The game draws them (engine/land.cpp), and tools/cook.cpp lets them throw their shade.
#pragma once
#include "../base/vec.h"

namespace plants {
static constexpr int PIC_W = 2048, PIC_H = 1024;
enum Pic { SPRUCE_A, SPRUCE_B, LEAF_A, LEAF_B, BUSH, GRASS, SEED, FLOWER, CLOVER, REED, FERN, BARK_SPRUCE, BARK_BEECH, PIC_COUNT };
struct Patch { int x, y, w, h; };
static constexpr Patch PATCH[PIC_COUNT] = {
    {0, 0, 512, 512},      {512, 0, 512, 512},    {1024, 0, 512, 512},   {1536, 0, 512, 512},   // twigs: of spruce, of leaves green and gold
    {0, 512, 512, 512},    {512, 512, 512, 256},  {512, 768, 512, 256},  {1024, 512, 512, 256}, {1024, 768, 512, 256},
    {1536, 512, 128, 512}, {1664, 512, 128, 512}, {1792, 512, 128, 512}, {1920, 512, 128, 512}};

struct Vert {
  vec3 pos;
  i8 n[4];       // which way it faces; the last: how much of the sun gets through it (127: a leaf)
  u16 u, v;      // on the picture, of 65535
  u8 shade;      // how deep in its crown it is (255: outermost)
  u8 sway, phase, zero;   // how far the wind takes it
};
static_assert(sizeof(Vert) == 24);
struct Mesh { std::vector<Vert> v; std::vector<u16> i; };

// 0..2 spruces, 3..5 broad trees (the last of them golden), 6..8 bushes. far 0: as one stands beside it, 1: from forty metres on. All at their own size, foot at 0
static constexpr int KINDS = 9, TREES = 6;
Mesh make(int kind, int far);
// how high a kind is and how wide its crown
vec2 sizeOf(int kind);
}  // namespace plants

// What everything is made of: how each material is drawn (a painted surface, a tint, how it takes the light) and what it is like to a bullet,
// a blast, a boot and its own weight. The names are the ones the maps and models were built with.
#pragma once
#include "../base/vec.h"

enum class Stuff : u8 { BRICK, PLASTER, CONCRETE, STONE, TILE, WOOD, METAL, TIN, GLASS, EARTH, SAND, SNOW, ICE, ROCK, CLOTH, RUBBER, LEAF, PAPER, FLESH, COUNT };

// how it stands up to things
struct StuffDef {
  const char* name;
  float density;   // kg a cubic metre, as a wall or a slab of it weighs
  float strength;  // how much stress its joints bear, in kPa
  float tough;     // how much of a blast it takes to break it (a grenade's middle is 1)
  float loss;      // share of a rifle round lost to each metre of it
  float chunk;     // how large a piece it breaks into, in metres
  u32 dust;        // the colour of its dust
};
const StuffDef& stuffDef(Stuff s);

enum MatFlag : u16 { MF_CUT = 1, MF_GLASS = 2, MF_GLOW = 4, MF_GRAIN = 8, MF_SKIP = 16, MF_TINTED = 32 /* its colour is the vertices' */, MF_THIN = 64 /* both its sides are seen */, MF_NOWEAR = 128, MF_PRINT = 256 /* a picture off a sheet (prints.inc): which, stands in the part's `sides` */ };

struct MatDef {
  const char* name;
  const char* surface;
  u32 color;     // what it looks like on the whole, as a screen shows it (0: as its surface is painted)
  float rough;   // its surface's roughness times this
  float metal;   // how much of it is bare metal (where the surface is smooth)
  float bump;    // its surface's relief times this
  float glow;    // how brightly it shines
  float scale;   // its surface this much larger than life
  Stuff stuff;
  u16 flags;
};
const MatDef* matDefs();
int matCount();
int brokenMat(Stuff s);            // what it is inside
vec3 brokenTint(int mat);          // ...and the colour of that, in one made of this
int matOf(std::string_view name);  // (what is not known is drawn plain)

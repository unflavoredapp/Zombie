// The great aquarium as one sees and hears it: what swims in it, the cracks in its glass and the water that squirts from them, and once it has burst the flood
// (src/phys/flood.h moves it, shaders/reef.hlsl draws it).
#pragma once
#include "../engine/render.h"
#include "../engine/sound.h"
#include "../phys/flood.h"

struct FloodNow {       // how it stands, as the match last told us
  bool any = false, loose = false;
  int nx = 0, nz = 0, side = 1;
  float x0 = 0, z0 = 0, floor = 0, since = -1, left = 1, sand = 0, top = 0;
  Box3 tank;
  std::vector<float> h, u, v, foam;
  std::vector<Flood::Leak> leaks;
  void take(const Flood& f);
  float deep(vec3 p) const;
  vec3 flow(vec3 p) const;
};
class Reef {
 public:
  void begin(const MapData* m);
  void end();
  void show(FloodNow&& f);              // a newer one
  void crack(vec3 at, float size, float side);
  void frame(float dt);                 // before the picture is made
  void sounds(vec3 ear, bool mute);
  FloodNow now;

 private:
  struct Data { vec4 grid, crackAt[24], crackMore[24]; };
  CBuf<Data> data;
  Tex light;                            // how light it is over each four squares of the floor
  struct Crack { vec3 at; float size, side, seed; };
  std::vector<Crack> cracks;
  const MapData* map = nullptr;
  bool fresh = false;
  float ago = -1;                       // since it burst, as we count it between two of them
  u32 hums[4] = {};                     // the bubbles, what squirts, what rushes, what runs away
  void solid();
  void water();
  void glass();
};
extern Reef reef;

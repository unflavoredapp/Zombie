// What is to be heard out in the open: wind, the river, birds while nobody shoots.
#pragma once
#include "../engine/sound.h"
#include "../world/map.h"

class Wild {
 public:
  void begin(const MapData* m);
  void end();
  void shot() { quiet = 0; }                       // somebody has fired near by: the birds are off
  void sounds(vec3 ear, float dt, float indoors, bool mute);

 private:
  const MapData* map = nullptr;
  std::vector<vec3> river;                         // its middle, every few metres down it
  u32 loops[3] = {0, 0, 0};                        // the wind, the river, the water that comes out from under the dam
  float quiet = 0, next = 4;
  Rng rng{77};
};

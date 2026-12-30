// Escalators as one sees and hears them: their steps as they come and go, the marks on their rails, the lamp at either end, the hum of them.
#pragma once
#include "../engine/render.h"
#include "../engine/sound.h"
#include "../phys/belts.h"

class Flights {
 public:
  void begin(const MapData* m);
  void end();
  void show(const std::vector<BeltNow>& a, const std::vector<BeltNow>& b, float k);   // between two moments
  void draw(const Camera& cam, float zoom);
  void sounds(vec3 ear, bool mute);
  float under(vec3 p) const;          // whoever stands there: how much his step lies over or under where all of them are on the whole
  std::vector<Belt> belts;

 private:
  const MapData* map = nullptr;
  MeshOut step, fine;                 // one of them, near by with its yellow edges and further off
  std::vector<u32> hum;
  std::vector<int> went;
};

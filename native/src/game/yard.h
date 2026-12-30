// What goes on by itself about a place: its fountains, the searchlights on its roof, and every beam of light that is seen in the air (shaders/yard.hlsl).
#pragma once
#include "../engine/render.h"
#include "../engine/sound.h"

class PhysWorld;
struct Shaft { vec3 at, way; float far, opens, wide; vec3 col; };   // from where, which way, how far one sees it; how much wider for each metre, how wide it begins
class Yard {
 public:
  void begin(const MapData* m);
  void end();
  void look(const PhysWorld& w, float dt);      // whether they still stand (this may ask the world, frame() may not)
  void frame(float time, vec3 eye);             // after whoever has a beam of his own to add this frame
  void sounds(vec3 ear, bool mute);
  std::vector<Shaft> shafts;                    // this frame's

 private:
  static constexpr int JETS = 32, BEAMS = 16;
  struct Data { vec4 from[JETS], fast[JETS], beamAt[BEAMS], beamWay[BEAMS], beamCol[BEAMS]; };
  CBuf<Data> data;
  struct Jet { vec3 p, v; bool dry = false; };
  std::vector<Jet> jets;
  std::vector<vec3> lights;                     // the searchlights: where their forks stand
  std::vector<u8> lost;                         // ...those that do not any more
  MeshOut foot, fork, head;
  const MapData* map = nullptr;
  float wait = 0;
  int shown = 0;
  u32 hum = 0;
  void water();
  void beams();
};

// The show in the hall, and the house without its power. Every few minutes the hall goes dark for 24 seconds: lamps swing in their forks, music, sparks round
// the stage (when: ShowTime in match/match.h). And when somebody cuts the power, all of the house goes dark but for the red of its emergency light.
#pragma once
#include "../engine/render.h"
#include "../engine/sound.h"
#include "yard.h"

class Show {
 public:
  void begin(const MapData* m);
  void end();
  // clock: the match's, of what is shown; off: s the power stays away yet (0: it is there); since: ...it went or came; adds its beams to the yard's
  void frame(double clock, float off, float since, vec3 eye, float dt, Yard& yard);
  void light(View& v);                          // what its beams fall on: after everybody else has added the light they have
  void sounds(vec3 ear, bool mute);

 private:
  struct Head { vec3 at; vec3 way{0, -1, 0}; float on = 0; vec3 col; bool stands = true; };
  std::vector<Head> heads;
  std::vector<vec3> speakers, pots;
  MeshOut fork, head;
  const MapData* map = nullptr;
  Box3 hall, house;
  vec3 mid;                                     // what stands on the stage
  float u = -1, off_ = 0, spark = 0;
  u32 music = 0;
  double musicAt = -999;
  bool was = false;
};

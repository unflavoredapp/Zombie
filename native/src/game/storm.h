// The storm over a map that has one: when lightning strikes and where, what it lights, when its thunder gets here, how hard it rains. All of it is told by the
// match's own clock alone: a few seconds seen again are lit as they were.
#pragma once
#include "../engine/render.h"
#include "../engine/sound.h"

class Storm {
 public:
  bool on = false;
  void begin(const MapData* m, u32 seed);
  void end();
  StormNow at(double t) const;
  void draw(double t);                                        // a bolt that stands in the sky now
  void sounds(double t, vec3 ear, float open, float under, bool mute);   // open: how much of the sky there is over the ear; under: how much roof the rain drums on
  void strikeAt(double t, float far, float way);              // (DEV)

 private:
  struct Strike { double t = 0; float way = 0, far = 1000, much = 1; u32 seed = 0; int strokes = 1; };
  float much(double t) const;          // how much of a storm it is by then (0..1)
  Strike strike(int n) const;                                 // the n-th there will be
  static float glow(const Strike& s, double t);               // how bright it is then
  u32 seed = 1;
  vec2 wind{0, 0};
  double last = -1;
  u32 loops[3] = {};
  std::vector<Strike> own;
  template <class F> void each(double t, double back, F f) const;   // those that have struck no longer than that ago
};

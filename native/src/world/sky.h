// The sky over a map: the light of the air in the sun, and clouds in it.
#pragma once
#include "../base/vec.h"
#include "../base/rng.h"

struct SkyDef {
  vec3 sun{0.4f, 0.7f, 0.3f};  // towards it
  float haze = 1;              // how much dust and damp there is in the air (1: a clear day)
  float clouds = 0.35f;        // how much of the sky they cover
  float cloudDark = 0;         // 0 fair weather's, 1 a heavy grey lid
  float power = 1;             // the sun's strength (0 at night)
  vec3 night{0, 0, 0};         // what the sky gives off itself
  u32 seed = 1;
  bool storm = false;          // no sun at all: low clouds over a town by night, and its houses all along the rim of it
};
class Sky {
 public:
  explicit Sky(const SkyDef& d);
  vec3 air(vec3 dir) const;            // the clear sky that way
  vec3 look(vec3 dir) const;           // ...with its clouds
  vec3 sunLight() const { return sun_; }  // what reaches the ground of the sun, on a face square to it
  SkyDef def;

 private:
  vec3 sun_;
  float cloudAt(vec3 p, bool fine) const;
  vec3 stormy(vec3 d) const;
  vec3 through(vec3 p, vec3 d) const;
};

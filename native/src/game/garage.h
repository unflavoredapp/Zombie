// The vehicles as one sees and hears them (craft.bin, craft.tex: tools/craft.cpp): every wheel, link, blade and gun where it is at the moment, what they throw up,
// their noise; how whoever is in one of them sits there; and the eye that follows one from behind.
#pragma once
#include "../engine/fx.h"
#include "../engine/sound.h"
#include "../match/match.h"
#include "bodies.h"
#include "tracks.h"
#include <memory>

class Garage {
 public:
  bool load(Blob b);
  void begin(const MapData* m, const PhysWorld* w);
  void end();
  void show(const std::vector<CraftNow>& a, const std::vector<CraftNow>& b, float k);   // where they are, between two moments
  void step(float dt, vec3 eye, int own, bool mute);                                    // own: the one we are in (-1: none)
  void event(const Ev& e, vec3 eye, bool mute);                                         // whatever has to do with one of them
  void draw(vec3 eye, float zoom);
  Box3 shown(CraftKind k, int paint);                                                   // one of them by itself at the origin, for a picture: how large it is (nothing: there is none)
  void cut() { fresh = true; far_ = -1; }                                               // nothing goes on from before
  Sits seat(const CraftNow& c, int s) const;                                            // how somebody sits there
  float facing(const CraftNow& c, int s) const;                                         // ...which way that is
  vec3 eyeAt(const CraftNow& c, int s) const;                                           // ...and where his eyes are
  void behind(const CraftNow& c, float yaw, float pitch, float dt, Camera& cam);        // the eye that follows it
  const CraftNow* of(int who, int* seat = nullptr) const;                               // the one he is in
  // what its instruments have to say, all of it told from how it really goes
  struct Dial {
    float temp = 24, oil = 0, volts = 24.3f, torque = 0, heat = 24;                    // degrees C; psi; V; how hard its engine works (1: all it has); what comes out of it, degrees C
    float g = 1, aoa = 0, slip = 0, trip = 0;                                          // what weighs on whoever sits in it; its nose over the way it goes (rad); it slides off to a side; m since he got in
    vec3 v, pull; bool begun = false; float on = 0;
  };
  const Dial& dialOf(const CraftNow& c) const { const size_t i = (size_t)(&c - now.data()); static const Dial none; return i < seen.size() ? seen[i].dial : none; }
  static float needle(const CraftNow& c, const Dial& d, int which);                     // where a needle of the Humvee's panel is: 0 the least of it, 1 the most
  float trembles(const CraftNow& c) const;                                              // how much its engine shakes whoever is in it
  std::vector<CraftNow> now;
  float high = 0;                                                                       // how high the one we are in is over what lies below it

 private:
  struct Mesh_ { int solid[4] = {-1, -1, -1, -1}, glass[2] = {-1, -1}; Box3 box; } mesh[CRAFT_KINDS];
  // what only shows: how far a barrel has gone back, how fast another turns, how long until the next puff of this or that
  struct Seen {
    std::vector<mat4> last;                   // its bones a frame ago
    int lod = -1;
    float back[MOUNTS] = {}, spin[2] = {}, turns[2] = {}, shot[MOUNTS] = {}, gear = 1, lampA = 0, lampB = 0, fin[2] = {};
    float dust = 0, wash = 0, pipe = 0, smoke = 0, flame = 0, wade = 0, grind = 0, squeak = 0;
    float yawWas[MOUNTS] = {}, turn = 0;
    quat lay;
    Dial dial;
    int rider = -1;
    u32 loop[4] = {}; float vol[4] = {};
    u8 kind = 255, state = 0;
  };
  std::vector<Seen> seen;
  std::unique_ptr<Loop> track[CRAFT_KINDS];
  const MapData* map = nullptr;
  const PhysWorld* world = nullptr;
  std::vector<mat4> bones;
  std::vector<std::pair<vec3, vec3>> steps;   // (where one of them has been, for its tracks in the grass)
  float far_ = -1, time = 0;
  bool fresh = true;
  Rng rng{77};
  int posed(const CraftNow& c, const Seen& s, int lod);     // its bones, into `bones`: how many
  void noises(float dt, vec3 eye, int own, bool mute);
};
extern Garage garage;

// The world as it is shown: everybody in it, the hands in front of us, what flies, falls and lies about - seen out of somebody's eyes.
// What it is told is the same whether it happens now or was recorded a moment ago (play.cpp): where all of them are (Moment), and what happened (Ev).
#pragma once
#include "../engine/fx.h"
#include "../engine/sound.h"
#include "../match/match.h"
#include "arms.h"
#include "bodies.h"
#include "garage.h"
#include "flights.h"
#include "show.h"
#include "storm.h"
#include "wild.h"
#include "yard.h"

enum OneFlag : u32 { O_USED = 1, O_ALIVE = 2, O_GROUND = 4, O_SPRINT = 8, O_AIM = 16, O_SLIDE = 32, O_BOMB = 64, O_LOADS = 128, O_BUSY = 256, O_SWIM = 512, O_TORCH = 1024 };
// one of them, as he is at a moment
struct One {
  vec3 p, v;
  float yaw = 0, pitch = 0, hp = 0, heat = 0;
  u32 f = 0;
  int item = 0, parts = 0, paint = 0;
  i16 mag = 0;
  u8 st = 0, team = 0, look = 0, cur = 0, ride = 255, seat = 0;      // (ride: which vehicle he is in, 255 none)
  u8 what = 0; float work = 0; u32 code = 0;     // at the bomb: 1 arming, 2 undoing it (3: over somebody who is down); how long already; the number they type
};
struct Thing1 { vec3 p; quat q; float yaw = 0; int item = 0, parts = 0, paint = 0; u32 id = 0; u8 how = 0, by = 255; float beam[2] = {0, 0}; };  // how: 0 it flies, 1 put down, 2 ...and live, 3 set off; beam: how far its two reach
struct Lump { u32 id = 0; vec3 x; quat q; };       // of the world, on its way down
struct Scrap { u8 car = 0, part = 0; vec3 p; quat q; };        // a part of a car that has come apart
struct CarNow { u8 how = 0; float since = 0; };   // 0 whole, 1 it smokes, 2 it burns, 3 blown up (how long ago)
struct Moment {
  double t = -1;
  std::vector<Lump> lumps;
  std::vector<Scrap> scraps;
  std::vector<CarNow> cars;
  std::vector<One> all;
  std::vector<Thing1> thrown, lying;
  std::vector<BeltNow> belts;
  float powerT = 0, powerS = 99;                 // Match's: the house without its power, and since when
  int bomb = 0; vec3 bombAt; float bombT = 0, bombYaw = 0;    // Match::Bomb::S
  std::vector<CraftNow> craft;
};
using LumpMesh = std::shared_ptr<std::array<MeshOut, 3>>;

struct Eyes {
  int who = NOONE;              // whose (NOONE: a place of its own: cam)
  bool live = false;            // they turn as the mouse does, this frame (yaw, pitch)
  float yaw = 0, pitch = 0;
  Camera cam;
};

struct Ride { std::string name; vec3 lo, hi; int mesh[2] = {-1, -1}; std::vector<CarPart> parts; };
class Stage {
 public:
  std::vector<Ride> rides;                 // the cars there are (rides.bin): what is drawn of each, near by and further off
  bool open(const Pack& assets);
  void begin(const MapData* m, const PhysWorld* w, u32 seed);        // another match
  void show(const Moment& a, const Moment& b, float k, float dt, const Eyes& e);  // between two moments, k of the way
  void event(const Ev& e, const PhysWorld* w);
  void sounds(const Ev& e, const PhysWorld* w);
  void draw(View& v);
  void leave();                  // the match is over with: nothing of its place goes on
  void cut();                    // somewhere else, or some other time: nothing goes on from before
  Match* match = nullptr;        // (its rules of spread and climb)
  Arms arms;
  std::vector<Man> men;
  struct Body_ { Man m; float t; };
  std::vector<Body_> dead;
  std::unordered_map<u32, LumpMesh> rubble;  // what each lump looks like
  std::vector<Lump> lumps;
  std::vector<Scrap> scraps;
  std::vector<CarNow> cars;
  // ---- what the eye makes of it
  Camera cam;
  float fovBase = 75, ads = 0, spread = 0.02f, hurt = 0, flashOut = 0;
  bool scoped = false;
  float scope = 1;               // (the wheel, while a scope is up: less than 1 is closer)
  Eyes eyes;
  bool within = false;           // whoever drives sees out of his seat, not from behind it
  bool outside = false;          // (and so we do now: from behind)
  bool tenfold = false;          // a tank's sight: ten times as large, not three
  One me;                        // whoever's eyes these are, now
  float time = 0;
  double clock = 0;              // ...and by the match's own clock, of what is shown
  Storm storm;
  Flights flights;
  Yard yard;
  Wild wild;
  Show hall;
  float powerT = 0, powerS = 99;
  std::vector<float> lifts;      // how much higher each of them is shown than he is: on a step of an escalator
  float indoors = 0;
  float gasRed = 0;
  std::vector<One> now;          // all of them, as shown
  std::vector<Thing1> thrown, lying;
  int bomb = 0; vec3 bombAt; float bombT = 0, bombYaw = 0;
  // (who is shut inside one of them: over that)
  vec3 headOf(int who) const { if (who < 0 || who >= (int)men.size()) return vec3(); if (men[who].in.seat.pose == SP_INSIDE) if (const CraftNow* c = garage.of(who)) return c->at({0, c->d().high + 0.8f, 0}); return men[who].headAt(); }
  bool mute = false;
  bool lastCut = true;           // the picture has nothing to do with the one before
  int teamOf = 0;                // our side (whose steps are softer)
  bool sides = true;             // there are any: not everyone for himself
  bool friendly(int by) const;   // whoever that is: of the side of whom we look through

 private:
  bool shown = false;            // (its cars are there to be looked at: washed and polished)
  struct Parked { int ride, car; mat4 at; vec3 tint, mid; LitAt light; float fire = 0; };
  std::vector<Parked> parked;
  const PhysWorld* world = nullptr;
  const MapData* map = nullptr;
  float eyeH = 1.62f, stepOff = 0, lastY = 0, climb = 0, side = 0, punchT = 9, punchLen = 0.1f, punchUp = 0, dip = 0, dipV = 0, tilt = 0, fov = 75, aimT = 0, deaf = 0, fallV = 0, bobT = 0, hurtKick = 0, hurtRoll = 0, dead_ = 0;
  bool was = false, onGround = true;
  std::vector<float> workWas;
  // a defibrillator: what is heard of each while it charges; where one has just gone off
  std::vector<u32> whine;
  struct Burn { u32 id = 0; float t = 0, seen = 0; };
  std::vector<Burn> burn;                        // ...of each blowtorch while it burns
  void torches(float dt);
  std::unordered_map<u32, Burn> hiss;            // ...and of each flare that lies somewhere
  float struck[128];                             // since each last struck one
  bool welds[128] = {};                          // whose blowtorch is on metal
  std::vector<Burn> crack;                       // ...and what is heard of that
  mat4 flareIn(const Thing1& t) const;
  void flares(float dt);
  struct Shock { vec3 at; float yaw, t; };
  std::vector<Shock> shocks;
  vec3 chestBy(const One& o) const;              // of whoever lies before him
  void arcs(float dt);
  float bombWas = 0, kneel = 0;
  int lastWho = -2;
  float lastYaw = 0, lastPitch = 0, lit = 0;
  u32 turn_ = 0;                 // (frames gone by: those far off take turns)
  struct Hand { int item = 0; } hand;
  std::vector<double> lastShot;
  float farShotT = 0;            // (when a shot far off was last heard: not every one of a hundred guns)
  Rng rng{31};
  void weapon(const Held& h, const mat4& m, int parts, int paint, const LitAt& l, float radius);
  void eye(float dt);
  void workAt(size_t n);
  Say_ from(vec3 at, float near, float far, float vol = 1) const;
};
extern Stage stage;
// how a scope's own picture lies on the screen: a circle this much of its height
constexpr float SCOPE_R = 0.44f;

// The soldiers: three men in one uniform, how they stand, walk, aim, load and fall (bodies.bin), and one of them at work (Man).
#pragma once
#include "../base/pack.h"
#include "../engine/models.h"
#include "armory.h"

constexpr int BONES = 54;
enum BoneId { B_ROOT = 1, B_HIPS, B_SPINE, B_CHEST, B_NECK, B_HEAD, B_JAW, B_CLAVL, B_UARML, B_FARML, B_HANDL, B_CLAVR, B_UARMR, B_FARMR, B_HANDR, B_THIGHL, B_SHINL, B_FOOTL, B_THIGHR, B_SHINR, B_FOOTR };
struct Pose { vec3 root; quat q[BONES]; vec3 gunP; quat gunQ; };
struct BodyClip { int item = 0; std::string name; float secs = 0; int frames = 0; const u8* d = nullptr; };

class Bodies {
 public:
  bool load(Blob b, MeshBank& bank);
  const BodyClip* clip(int item, std::string_view name) const;
  void frame(const BodyClip& c, int k, Pose& p) const;
  void at(const BodyClip& c, float u, bool round, Pose& p) const;  // u: 0..1 of it
  int mesh[3][BODY_LESS];
  int parent[BONES];
  vec3 local[BONES], bind[BONES];
  std::string names[BONES];

 private:
  std::vector<BodyClip> clips;
  std::unordered_map<u64, int> find;
  Bytes moves;
};
extern Bodies bodies;

// in a vehicle: where his hips are (standing: his feet) and how the seat lies (its front to -z), where his feet go, what his hands hold: a grip each, the way a pistol in
// that fist would look, and which way its top would be
struct Sits {
  int pose = -1;                     // (SeatPose; -1: he is on his feet)
  vec3 at; quat q;
  struct { bool on = false; vec3 at, way, up; } hand[2];
  bool feet = false;
  vec3 foot[2];
  bool armed = false;                // he has his own weapon up
};
struct BodyIn {
  vec3 pos;
  float yaw = 0, pitch = 0;
  vec3 vel;
  bool ground = true, crouch = false, prone = false, sprint = false, slide = false, swim = false, dead = false, down = false, work = false, aim = false;   // (work: both hands on something on the ground before them)
  int left = 0;                      // (C4: how many packs he has)
  bool torch = false;                // (his blowtorch burns)
  vec3 over; float full = 0;         // (with a defibrillator: the chest it is put on, how far it is charged)
  int item = 0, parts = 0, paint = 0;
  Sits seat;
  float look = 0, lift = 0;          // (...and at the wheel: how far to his left, how far up his head is turned)
};
class Man {
 public:
  int look = 0;                     // which of the three
  void step(float dt, const BodyIn& in);
  void fire() { fireT = 0; }
  void reload(float secs) { act = 1; actT = 0; actDur = secs; }
  void stop() { if (act == 1) act = 0; }
  void blow() { act = 2; actT = 0; actDur = 0.66f; side ^= 1; }
  void toss() { act = 3; actT = 0; actDur = 0.66f; }
  void put() { act = 4; actT = 0; actDur = 1.2f; }
  void patch(float secs) { act = 5; actT = 0; actDur = secs; }   // the injector, into his own arm
  void struck(vec3 dir, float power, bool head);
  void die(vec3 dir, float power, bool head);
  // lod: how fine (0 the finest); onlyShadow: our own
  void draw(vec3 eye, float zoom, float hurt = 0, bool onlyShadow = false);
  void arms();                      // only his arms, as he sees them himself (at a wheel, behind a gun)
  void shift(vec3 to);              // (far off: only carried on to there, as he is)
  float late = 0;                   // how long he has only been carried on
  vec3 headAt() const { return bone[B_HEAD].pos(); }
  vec3 muzzleAt() const;
  mat4 stick() const;                // a flare in his left hand
  mat4 torch() const;                // a blowtorch in his right
  bool foe = false;                  // (of the other side: what is coloured by sides)
  mat4 bone[BONES], gun, off;   // off: what the left hand has, when each has one
  bool hasGun = true;
  BodyIn in;
  void reset() { *this = Man(); }

 private:
  float hip = 0, turnT = 0, yawWas = 0, stepW = 0;   // his feet stay where they are while he looks about: how far off his hips are, and the step that brings them round
  vec3 velS;                        // (how he went a moment ago: he leans into a start and a stop)
  float phase = 0, moveW = 0, crouchW = 0, proneW = 0, airW = 0, runW = 0, slideW = 0, swimW = 0, workW = 0, eyesW = 0, dirNow = 0, fireT = 9, actT = 0, actDur = 1, deadT = 0, time = 0, turnDead = 0;
  int act = 0, side = 0;
  std::string deadBy;
  bool wasDead = false, first = true;
  struct Shake { float f = 0, vf = 0, r = 0, vr = 0, t = 0, vt = 0, h = 0, vh = 0, k = 0; } jerk;
  std::vector<mat4> last, lastArms;
  void turn(int b, vec3 at, quat q);
  void reach(int up, int fore, int hand, vec3 to, vec3 pole);
  void sit(const Pose& L);
  vec3 fist(int k) const;           // the middle of what a hand is closed round (0 the left)
};

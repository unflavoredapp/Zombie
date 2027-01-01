// What the war is driven, ridden and flown in: what each of them is like (CraftDef), and one of them as it stands about or goes (Craft). Told in its own space: its
// middle on the ground, its front to -z, x to its right. (tools/craft.cpp builds what is seen of them by the same numbers.)
#pragma once
#include "../base/rng.h"
#include "../base/vec.h"

enum CraftKind : u8 { CK_JEEP, CK_BIKE, CK_TANK, CK_WASP, CK_JET, CRAFT_KINDS };
enum SeatJob : u8 { SJ_DRIVES, SJ_GUNS, SJ_RIDES };
// how somebody is to be seen in it: at a wheel; on his feet behind a gun; on a seat with his own weapon; on a motorbike, and behind whoever rides it; at a stick; on an
// edge of it, his legs over it; not at all
enum SeatPose : u8 { SP_WHEEL, SP_STANDS, SP_SITS, SP_BARS, SP_PILLION, SP_STICK, SP_EDGE, SP_INSIDE };
constexpr int SEATS = 6, WHEELS = 14, MOUNTS = 3, CRAFT_BOXES = 8;
// what it is armed with: weapons nobody carries (Guns has them under these numbers)
enum CraftItem { CI_HEAVY = 9101, CI_DOOR, CI_COAX, CI_CANNON, CI_ROCKETS, CI_CHAIN, CI_GUIDED, CI_JETGUN, CI_RAM, CI_WRECK };
inline bool ofCraft(int item) { return item >= CI_HEAVY && item <= CI_WRECK; }
// what of it moves by itself: the bones its mesh hangs on (each stands where it is at rest)
enum CraftBone : u8 { CB_HULL, CB_TURN0, CB_GUN0, CB_TURN1, CB_GUN1, CB_TURN2, CB_GUN2, CB_ROTOR, CB_TAIL, CB_STEER, CB_SLIDE, CB_SPIN1, CB_SPIN2, CB_GEAR, CB_FLAP, CB_WHEEL = 16, CB_LINK = 32 };
constexpr int CRAFT_BONES = 256;

struct SeatDef {
  const char* name;
  SeatJob job;
  SeatPose pose;
  int on;                                // it goes round with that mount (-1: with the hull)
  vec3 at;                               // where his hips are (SP_STANDS: his feet): from the mount's axis, or in the craft's space
  float yaw;                             // which way he faces there
  int mount;                             // the gun he has (-1: none, or his own)
  float left, right;                     // how far he can turn there with his own weapon (rad)
};
// a gun of it: the line it goes round about, the pin it goes up and down on, how far and how fast; what it fires
struct MountDef {
  int on;                                // -1: on the hull, else on that mount and round with it
  vec3 axis;                             // the line it goes round about: a place on it (told from the axis of what it is on)
  vec3 pin, muzzle;                      // from there to the pin, when it is turned; from the pin to its mouth, when it is raised
  float yaw0;                            // which way it looks at rest
  float left, right;                     // how far to either side of that (rad; more than PI: all round)
  float down, up;
  float rate, rise;                      // rad/s
  int item, item2;                       // what it fires, and what else (0: nothing)
  vec3 muzzle2;
  bool pair, pair2;                      // it fires from one side of the craft and the other in turn
  int clip, clip2;                       // so many of them, then it is filled again (0: it only has to cool)
  float fill, fill2;                     // ...how long that takes
  float loose = 0;                       // its rounds still go where he looks if that is so far off the way it points (rad): what flies cannot be laid that finely
};
struct TrackDef { float x, wide; vec2 front, back; float rFront, rBack, r, top; int links; };   // its middle; where its two end wheels are (z, y), how large; a road wheel's own r; how high it runs back
struct CraftDef {
  const char *id, *name;
  float mass, hp;
  vec3 com, half;                        // the middle of its weight; how far it reaches from there, for how hard it is to turn
  int wheels;
  vec3 wheel[WHEELS];                    // their hubs, standing on level ground
  float r, droop, bump;                  // a wheel's; how far it goes down from there, and up
  bool tracks;
  float force, power, top, back;         // N, W, m/s forward and backward
  float steer;                           // how far its wheels turn (rad); of one on tracks how fast it turns round (rad/s)
  float climb;                           // how high a step it takes
  int hull;                              // the round posts it runs into things with: x, z, how wide
  vec3 post[8];
  float low, high;                       // how high its belly is, and its back
  float wide, front, rear;               // half as wide as it is; where it ends
  int boxes;                             // what a round strikes: middle, half, and on which mount it turns (-1 the hull; told from the mount's axis)
  struct { vec3 c, h; int on; } box[CRAFT_BOXES];
  int mounts;
  MountDef mount[MOUNTS];
  int seats;
  SeatDef seat[SEATS];
  vec3 hub, tail; float blade, blade2;   // rotors: where, how long
  vec3 steerAt, steerUp;                 // its steering wheel (handlebar): where, and what it turns about
  vec3 pipe[2], lamp[2], lampBack[2];    // where it smokes; where it shines
  TrackDef track;
  bool air() const { return hub.y > 0 || top > 60; }
};
extern const CraftDef CRAFTS[CRAFT_KINDS];
extern bool craftMade[CRAFT_KINDS];      // is there anything to be seen of it (else none is put anywhere)
inline const CraftDef& craftOf(CraftKind k) { return CRAFTS[k < CRAFT_KINDS ? k : 0]; }
inline const char* craftName(CraftKind k) { return craftOf(k).name; }

enum CraftState : u8 { CS_AWAY, CS_LIVE, CS_WRECK };
// all that is to be seen of one
struct CraftNow {
  CraftKind kind = CK_JEEP;
  CraftState state = CS_AWAY;
  i8 team = -1;                          // whose it is (-1: whoever takes it)
  u8 paint = 0;                          // ...and whose it was built for: it keeps that paint whoever drives it
  u8 who[SEATS] = {255, 255, 255, 255, 255, 255};
  vec3 p, v;                             // the middle of its weight
  quat q;
  float hp = 1;                          // 1: all of it
  struct Aim { float yaw = 0, pitch = 0, heat = 0, load = 0, load2 = 0; u8 left = 0, left2 = 0; bool hot = false, other = false; } aim[MOUNTS];   // left, left2: rounds in it, in its second; load: how full it is again (1: it is not being filled); hot: it has to cool first; other: his hand is on the second
  float steer = 0, rpm = 0, rotor = 0, gas = 0, run[2] = {0, 0}, burn = 0, gone = 0;   // run: how far its left and right wheels have gone; burn: how long it has been burning; gone: since it blew up
  float sag[WHEELS] = {};
  float fuel = 1;                        // what is left in its tank
  i8 gear = 0;                           // of one on wheels or tracks: -1 backward, 0 none, 1.. forward
  bool brake = false;

  bool live() const { return state == CS_LIVE; }
  const CraftDef& d() const { return CRAFTS[kind]; }
  vec3 at(vec3 own) const { return p + rotate(q, own - d().com); }
  vec3 own(vec3 world) const { return rotate(conj(q), world - p) + d().com; }
  vec3 up() const { return rotate(q, vec3(0, 1, 0)); }
  vec3 fwd() const { return rotate(q, vec3(0, 0, -1)); }
  vec3 right() const { return rotate(q, vec3(1, 0, 0)); }
  vec3 foot() const { return at(vec3(0)); }
  float yaw() const { const vec3 f = fwd(); return std::atan2(-f.x, -f.z); }
  // how a gun of it lies now: what goes round with it, told in the craft's space
  quat turned(int m) const { const MountDef& g = d().mount[m]; const quat own_ = axisAngle({0, 1, 0}, g.yaw0 + aim[m].yaw); return g.on >= 0 ? turned(g.on) * own_ : own_; }
  vec3 axis(int m) const { const MountDef& g = d().mount[m]; return g.on >= 0 ? axis(g.on) + rotate(turned(g.on), g.axis) : g.axis; }
  vec3 pin(int m) const { return axis(m) + rotate(turned(m), d().mount[m].pin); }
  quat lie(int m) const { return q * turned(m) * axisAngle({1, 0, 0}, aim[m].pitch); }          // ...in the world
  vec3 muzzle(int m, bool other = false, int shot = 0) const {
    const MountDef& g = d().mount[m];
    vec3 o = other ? g.muzzle2 : g.muzzle;
    if ((other ? g.pair2 : g.pair) && shot & 1) o.x = -o.x;
    return at(pin(m)) + rotate(lie(m), o);
  }
  vec3 bore(int m) const { return rotate(lie(m), vec3(0, 0, -1)); }
  // where somebody in it sits or stands, in its own space, and which way that faces
  vec3 seatAt(int s) const { const SeatDef& k = d().seat[s]; return k.on >= 0 ? axis(k.on) + rotate(turned(k.on), k.at) : k.at; }
  quat seatTurn(int s) const { const SeatDef& k = d().seat[s]; const quat y = axisAngle({0, 1, 0}, k.yaw); return k.on >= 0 ? turned(k.on) * y : y; }
  int seatOf(int id) const { for (int s = 0; s < d().seats; s++) if (who[s] == id) return s; return -1; }
  int crew() const { int n = 0; for (int s = 0; s < d().seats; s++) n += who[s] != 255; return n; }
};
struct Craft : CraftNow {
  int id = 0, pad = -1;                  // pad: where it comes in (Match::pads)
  float hpNow = 0, hurtT = 99, alone = 0, age = 0;   // since it was hit; how long nobody has been in it
  vec3 w;
  int lastBy = 255, lastItem = 0; float lastT = -99; // who hurt it last, and with what
  // ---- what whoever drives asks for
  float go = 0, turn = 0, rise = 0, side = 0;
  float wantYaw = 0, wantPitch = 0;      // (in the air: the way its nose is to go)
  struct Gun { float cool = 0, cool2 = 0, load = 0, load2 = 0; int left = 0, left2 = 0, shots = 0; } gun[MOUNTS];
  // ---- how it goes
  float floor[WHEELS] = {};
  vec3 flat[WHEELS];
  float shiftT = 0;                      // it has just changed gear
  float spin[2] = {0, 0}, still = 0, wet = 0, over = 0, crushT = 0, stall = 0;
  bool asleep = false;
  int on = 0;                            // wheels on the ground
  vec3 kick;                             // its cannon has just gone off: which way
  float jam = 0;                         // those who are no players could not get it on from where it stands: they leave it alone for so long
  float nod = 0;                         // how far its nose is down or up only because he looks there
  // ---- whoever drives it, if he is no player: the way he goes (crews.cpp)
  struct Way { float t = 0, stuck = 0, back = 0, side = 1; int goal = -1; vec3 to; bool run = false; } way;
  vec3 speedAt(vec3 where) const { return v + cross(w, where - p); }
};
// where one of them stands ready
struct Pad { vec3 at; float yaw = 0; CraftKind kind = CK_JEEP; int team = -1, front = -1; float wait = 0; int craft = -1; };   // front: it is whoever's who holds that place

// where the hands of whoever rides a motorbike are, his right one (the bars straight); where his feet are, and those of whoever sits behind him; what its rear wheel swings about
constexpr vec3 BIKE_GRIP{0.365f, 1.115f, -0.300f}, BIKE_PEG{0.20f, 0.36f, 0.06f}, BIKE_PEG2{0.22f, 0.44f, 0.46f}, BIKE_PIN{0, 0.40f, 0.14f}, BIKE_PROP{-0.112f, 0.318f, 0.075f};
// the Humvee's instrument panel, beside the wheel as it is in a real one: its middle, which way up it is, its five dials (speed in the middle; oil and fuel to the left, coolant and
// battery to the right): where on it, how large, which way the needle points at the least of it and at the most (rad, from its right, against the clock)
struct DialAt { float x, y, r, from, to; };
constexpr vec3 PANEL_AT{-0.180f, 1.212f, -0.590f}, PANEL_UP{0, 0.9848f, -0.1736f};
constexpr float PANEL_W = 0.170f, PANEL_H = 0.093f;                                                 // (half of it)
enum { DI_SPEED, DI_OIL, DI_FUEL, DI_TEMP, DI_VOLTS, DIALS };
constexpr DialAt DIAL[DIALS] = {{0, -0.018f, 0.058f, 3.927f, -0.785f}, {-0.117f, 0.045f, 0.032f, 2.705f, 0.436f}, {-0.117f, -0.045f, 0.032f, 2.705f, 0.436f}, {0.117f, 0.045f, 0.032f, 2.705f, 0.436f}, {0.117f, -0.045f, 0.032f, 2.705f, 0.436f}};
constexpr vec3 BIKE_LCD{0, 1.174f, -0.418f}, BIKE_LCD_UP{0, 0.60f, -0.80f};                           // the middle of the motorbike's little computer, on its bars; which way up that is
constexpr float WELD_FAR = 2.2f;         // how far from a man's eyes his torch still reaches one
// a line from o along d (one long): where it comes into it, which way what it meets there looks, and which of its boxes that is
bool hitCraft(const CraftNow& c, vec3 o, vec3 d, float far, float& t, vec3* n = nullptr, int* box = nullptr);
// how near p comes to it (0: it is in it)
float nearCraft(const CraftNow& c, vec3 p);

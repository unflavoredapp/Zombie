// Every weapon there is: its meshes and how it moves in the hands (arms.bin), and what it does (its numbers, from the same file).
#pragma once
#include "../base/json.h"
#include "../base/pack.h"
#include "../engine/meshes.h"
#include <map>
#include <unordered_map>

struct HeldPart { std::string name; vec3 base; int mesh = -1, cut = -1; bool loose = false; };  // cut: the same without its own sights
struct FitPiece { u8 kind; int mesh; };
struct Fitting { u8 slot = 0, k = 0; int part = -1; std::vector<FitPiece> pieces; };  // part: the one it is fixed to (-1: the whole)
struct HandAt { int pose = -1; vec3 p; quat q; vec3 elbow; };
// one move, frame by frame: where the weapon is, its parts, both hands
struct HeldClip {
  float secs = 0;
  int frames = 0, parts = 0;
  bool sized = false;
  const float* d = nullptr;
  int per() const { return 7 + parts * (sized ? 11 : 8) + 22; }
  struct Part { bool on; vec3 p; quat q; vec3 s; };
  // at u (0..1) of it
  void root(float u, vec3& p, quat& q) const;
  Part part(float u, int k) const;
  HandAt hand(float u, int side, int* poseB = nullptr, float* mix = nullptr) const;

 private:
  void at(float u, const float*& a, const float*& b, float& t) const;
};
enum HoldKind : u8 { HK_RIFLE, HK_SHOTGUN, HK_PISTOL, HK_MELEE, HK_THROW, HK_FISTS, HK_OTHER };
struct Held {
  int id = 0, bank = 0;               // (which of Models::banks it is in)
  std::string key, name;
  HoldKind kind = HK_OTHER;
  std::vector<HeldPart> parts;
  std::vector<int> whole;            // as others see it
  int less[2] = {-1, -1};            // ...from further off, and from far off
  std::unordered_map<std::string, HeldClip> clips;
  std::vector<Fitting> fits;
  bool dot = false; float dotY = 0, dotZ = 0, dotView = 0.15f;
  // how it is held
  float hip[6] = {}, sprint[6] = {}, adsZ = -0.2f, adsPitch = 0, adsFov = 0;
  float kickZ = 0, kickX = 0, kickY = 0;
  vec3 muzzle, sight, eject, leftHand, magAt;
  bool hasEject = false, bolt = false, scope = false, single = false, crossbow = false, rpg = false, slideLock = false, chargeFire = true, set = false, reloadEach = false;
  std::string flash, casing;
  float reach = 0.6f;
  int partOf(std::string_view n) const { for (size_t i = 0; i < parts.size(); i++) if (parts[i].name == n) return (int)i; return -1; }
  const HeldClip* clip(const char* n) const { auto it = clips.find(n); return it == clips.end() ? nullptr : &it->second; }
  Box3 box;                          // of all of it, about its grip
};
struct Injector { std::vector<std::pair<int, bool>> meshes; HeldClip hold, use; };
struct Shown { u8 slot, k; std::vector<FitPiece> pieces; };
// the bomb of Search and Destroy: its parts, where its keys and its display are, and the hands on it (client/render/models/c4pack.js)
struct Bombpack {
  std::vector<int> body;
  int lcd = -1, lamp = -1, key[12], letter[128];
  vec3 keyAt[12], line;              // each key's top; the display: the right edge of its last letter
  float pitch = 0.0126f;
  struct Hand { int pose = -1; quat q; vec3 tip, p; } point, press, left;  // tip: the forefinger's end from the wrist; p: the wrist
  int flat = -1;
};

// a medic's defibrillator: two paddles, each about its own grip (that along z, the thumb at -z; the plate below it, at -y)
struct Paddles {
  int body = -1, cable = -1, led[4] = {-1, -1, -1, -1};
  int pose = -1;                     // a fist round a grip like that
  vec3 wrist{0.032f, 0.083f, 0};     // ...and where its wrist is then (the right one's)
  mat4 inFist;                       // where a paddle is in a hand that holds a pistol
};

// What tools/kit.cpp has made (kit.bin, bank 3): a satchel of C4, the firing device that goes with it, and the hands round them
struct Gear {
  // a hand round a thing: how it is bent (one way and the other), its wrist from the thing's middle (each way), how it lies, which hand it is (-1: the left)
  struct Hold { int pose = -1, other = -1; vec3 p, p2; quat q; float side = 1; };
  struct Part { int mesh; mat4 at; };
  int flare = -1, flarecap = -1, ember = -1;                                    // a signal flare: its tube (pale, to be coloured), its ends, what burns in it. Along x, to the end that burns
  vec3 mouth;
  Hold stick;
  int torch = -1;                     // a blowtorch: y up its bottle, 0 where its valve begins. Where its flame comes out, and which way
  vec3 flame, flameWay;
  Hold bottle;
  int pack[3] = {-1, -1, -1}, lamp = -1, clacker = -1, lever = -1, bail = -1;   // (the pack: near, further off, far off)
  vec3 pivot, bailAt, half;
  float rest = 0, shut = 0;           // its lever: let go, squeezed (radians)
  Hold squeeze, carry;
  explicit operator bool() const { return clacker >= 0; }
  // the firing device: in 0..1 how far it is squeezed, safe 0..1 its bail swung in under the lever
  void device(std::vector<Part>& out, const mat4& at, float in, float safe) const;
};

// a flare, one's own side's (and one's own) and the other's: the colour it burns in, that of its tube
constexpr vec3 FLARE_LIGHT[2] = {{0.22f, 1.0f, 0.16f}, {1.0f, 0.10f, 0.04f}}, FLARE_TUBE[2] = {{0.10f, 0.46f, 0.10f}, {0.72f, 0.05f, 0.035f}};

class Armory {
 public:
  bool load(Blob b, MeshBank& bank);
  bool loadKit(Blob b, MeshBank& bank);
  Gear gear;
  const Held* held(int id) const { auto it = at.find(id); return it == at.end() ? nullptr : &list[it->second]; }
  int idOf(std::string_view key) const { for (auto& h : list) if (h.key == key) return h.id; return 0; }
  std::vector<Held> list;
  Injector shots[2];                 // health, wind
  int upper[2], fore[2], hand = -1;  // right, left
  std::vector<std::array<mat4, 25>> poses;
  std::vector<Shown> shown;          // what goes on a weapon, by itself
  std::vector<int> stood;            // a claymore on its two legs
  Bombpack bomb;
  Paddles zap;
  // the box, the plates, the binoculars: each about its grip as a paddle is. Where they are before us
  vec3 laysP{0.165f, 0.070f, -0.030f}, spyP{0.066f, 0.022f, -0.110f};
  quat laysQ, spyQ;
  Json info;                         // everything else it says of them

 private:
  void paddles(MeshBank& bank);
  void tools(MeshBank& bank);
  std::unordered_map<int, int> at;
  std::vector<float> moves;
};
extern Armory armory;
int slotNamed(std::string_view s);   // optic muzzle grip mag light

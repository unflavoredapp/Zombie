// Draws what moves: soldiers, weapons, hands, whatever is thrown. Each is a mesh of a bank with the bones that bend it, now and a frame ago.
#pragma once
#include "meshes.h"
#include "render.h"

struct Thing {
  int bank = 0, mesh = -1;      // of: 0 weapons and hands, 1 soldiers, 2 cars and what else has pictures of its own, 3 what is held and has sheets painted for it (tools/kit.cpp), 4 vehicles (tools/craft.cpp)
  int shade = -1;               // what throws its shadow (-1: the same)
  u32 bones = 0, was = 0;       // where its bones begin (Models::bone gives them out)
  u8 kind = 0;                  // 0 solid, 1 clear glass, 2 what shines in a sight
  u8 flags = 0;                 // 1 a hand, 2 our own weapon
  bool shadow = true, seen = true;
  int layer = 0;                // which picture (soldiers, cars)
  vec3 light; float sun = 1;
  vec3 way; float open = 1;     // how much of the sky it sees
  vec3 tint{1, 1, 1}; float shine = 1;
  vec3 paintAt; int paint = 0;  // (a vehicle: whose it is, how bright its lamps are before and behind; embers: how much of it still glows)
  float embers = 0;
  float hurt = 0, dist = 0;
  vec3 at; float radius = 1;    // for what sees it
};
// light on whatever is at p
struct LitAt { vec3 light, way; float sun, open; };

class Models {
 public:
  bool open(const Pack& assets);
  void begin();                                    // a new frame
  u32 bone(const mat4* m, int n);                  // bones into the frame's list: gives where they begin
  void add(const Thing& t) { things.push_back(t); }
  void addOwn(const Thing& t) { own.push_back(t); }  // of our own hands
  std::vector<Thing>& added() { return things; }
  size_t howMany() const { return things.size(); }
  float ownFov = 1.187f;                           // those are seen through a lens of their own; where they are is told from the eye on
  vec3 ownMid; float ownReach = 0.6f;              // the ball the weapon in our hands lies in
  void put();                                      // the frame's bones to the card
  LitAt litAt(vec3 p) const;
  void hook();                                     // into the renderer's passes
  static constexpr int BANKS = 5;
  MeshBank banks[BANKS];
  std::vector<vec4> livery;                        // of each kind of vehicle, of either side: three colours
  float time = 0;
  // what has been added since begin(), by itself, for the screens: onto a picture of its own (made w x h if it is not), clear where there is nothing
  void portrait(Tex& to, int w, int h, const mat4& viewProj, vec3 eye, vec3 sunDir, vec3 sun);

 private:
  struct PassData { mat4 vp, steady, last; };
  struct ThingData { u32 now, was, layer, flags; vec4 light, way, tint, paintAt, more; };
  struct LookData { vec4 a[16], b[16], livery[36]; };
  CBuf<PassData> pass;
  CBuf<mat4> cast;
  CBuf<ThingData> data;
  CBuf<LookData> looks;
  Buf vb[BANKS], ib[BANKS], bones;
  Tex gunCol, gunWay, bodyCol, bodyWay, rideCol, rideWay, kitCol, kitWay, kitMix, craftCol, craftWay, craftMix;
  ID3D11InputLayout* in = nullptr;
  struct Row { vec4 r[3]; };
  std::vector<Row> list;
  std::vector<Thing> things, own;
  bool loadSet(Blob b, Tex& col, Tex& way, std::vector<vec3>* means);
  bool loadKit(Blob b);
  bool loadCraft(Blob b);
  void bindKit();
  void draw(const Thing& t, bool full);
  void bind(int bank);
  void ownPass();
  mat4 ownNow, ownLast;
  bool ownOnce = false;
  Tex shotCol, shotDepth, studio, white, shotSoft;
  int bound = -1;
  bool ownIn = false;
};
extern Models models;

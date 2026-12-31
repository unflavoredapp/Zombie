// Our own hands and what is in them: how it is carried, raised to the eye, kicks, is loaded, swung and thrown.
#pragma once
#include "armory.h"
#include "../engine/models.h"
#include "../base/rng.h"
#include <functional>

// (stepped as if sixty times a second whatever the frame, or a slow one would throw it about)
struct Spring {
  float x = 0, v = 0, k, c;
  Spring(float k_, float c_) : k(k_), c(c_) {}
  void step(float dt) {
    float n = dt * 240, h = 1 / 240.0f;
    for (int i = 0; i < 40 && n > 0; i++, n -= 1) { float t = h * std::min(1.0f, n); v += (-k * x - c * v) * t; x += v * t; }
  }
};
struct ArmsIn {
  float speed = 0, moveF = 0, moveR = 0, moveY = 0;  // the body's own speed: ahead, to the right, up
  float lookX = 0, lookY = 0;                        // how far the look turned this frame (rad; right, down)
  bool ground = true, aim = false, sprint = false, crouch = false, prone = false, loaded = true;
  float wall = 99;                                   // how near what is ahead is
  int parts = 0;                                     // what is on it: two bits a slot (optic, muzzle, grip, magazine)
  int paint = 0;
  bool torch = false;
  int left = 0;                                      // C4: how many packs of it he still has
  bool out = false;                                  // ...and whether one of his lies somewhere
  bool burns = false;                                // his blowtorch
};
enum ArmsCue : u8 { CUE_NONE, CUE_CASE, CUE_VIAL, CUE_THROW };

class Arms {
 public:
  void set(int item, bool atOnce = false);
  int item() const { return want ? want : cur ? cur->id : 0; }
  void fire(bool hushed);
  void reload(float secs, bool each, bool first, bool empty);
  void stopReload();
  void melee(bool heavy);
  void hit();                      // the blow landed
  void toss();
  void squeeze() { sqT = 0; recZ.v += 0.10f; }       // the firing device
  void jolt(float power);
  void vault() { vaultT = 0; }
  void useShot(int which, float secs);   // the injector: 0 health, 1 wind
  void holdShot(int which) { shotWant = which; }  // -1: put away
  // at the bomb: what (0 nothing, 1 arming, 2 undoing it), how long already, the number that is typed, what its clock says (s; below 0: it does not run)
  void work(int what, float t, u32 code, float clock) { job = what; jobT = t; jobCode = code; jobClock = clock; }
  void zap(bool on, float full) { zapOn = on; zapFull = full; }   // the defibrillator: down on somebody, how far it is charged (0..1)
  void shock() { zapT = 0; recZ.v += 0.9f; recX.v += 0.8f; land.v -= 0.5f; }
  void update(float dt, const ArmsIn& in);
  void draw(vec3 eye, quat cam, const LitAt& light, float hurt, vec3 sleeve);
  float fov = 1.187f;              // the lens it is seen through
  float ads = 0;                   // how far up to the eye it is
  bool scoped() const { return scope; }
  bool busy() const { return act.kind != 0; }
  vec3 muzzle(vec3 eye, quat cam) const;       // where shots leave it, in the world (seen through its own lens: for the flash)
  // our own flare while it burns in the hand: the end of it and its way, in the world, moved to where our own lens shows it in the world's
  float flareAt(vec3 eye, quat cam, float worldFov, vec3& at, vec3& way) const;
  bool flameAt(vec3 eye, quat cam, float worldFov, vec3& at, vec3& way) const;   // ...of the blowtorch
  vec3 ejectAt(vec3 eye, quat cam, vec3& way) const;
  bool caseOut = false;            // a case is thrown out this frame
  bool visible = true;
  float viewDip = 0, viewRoll = 0;

 private:
  const Held* cur = nullptr;
  int want = 0, itemNow = 0;
  float awayT = -1, drawT = 1, adsRaw = 0, sprintT = 0, crouchT = 0, proneT = 0, crawlT = 0, crawlPh = 0, moveT = 0, bob = 0, fireT = 9, caseIn = -1, ride = 0, strafe = 0, rise = 0, mvF = 0, mvR = 0, tuckT = 0, vaultT = 9, time = 0, kickSide = 1, hitStop = 0;
  bool wasGround = true, scope = false, loaded = true, punch = false, wantAds = false;
  Spring land{120, 22}, recZ{260, 22}, recU{300, 24}, recX{210, 15}, recY{150, 13}, recR{170, 12}, dragF{90, 13}, dragR{90, 13}, swayX{160, 25}, swayY{160, 25};
  struct Act { int kind = 0; float t = 0, dur = 1; std::string clip, then; float thenSecs = 0; bool heavy = false; int which = 0; } act;  // 1 reload, 2 blow, 3 throw, 4 use
  int shotNow = -1, shotWant = -1;
  int job = 0; float jobT = 0, jobClock = -1; u32 jobCode = 0;
  float shotT = 0;
  bool zapOn = false; float zapFull = 0, zapW = 0, zapT = 9;
  // C4: since the lever was squeezed, since the pack in the left hand began to come up, how far that is up; how far the bail is out of the way
  float sqT = 9, packT = 9, packW = 0, bailW = 0, loneW = 0;
  void charge(const std::function<void(int, const mat4&, vec3, float)>& put, const mat4& root, HandAt h[2]);
  void signal(const std::function<void(int, const mat4&, vec3, float)>& put, const mat4& root, HandAt h[2]);
  void torch(const std::function<void(int, const mat4&, vec3, float)>& put, const mat4& root, HandAt h[2]);
  float weldW = 0;                                   // how far the blowtorch is held out
  void lensed(vec3 eye, quat cam, float worldFov, vec3 from, vec3 on, vec3& at, vec3& way) const;
  mat4 stick; float stickLit = 0;                    // the flare in the left hand, about the eye; how brightly it burns (0: not lit)
  Rng rng{99};
  ArmsIn in;
  // where everything is, about the eye
  vec3 swayP, rootP;
  quat swayQ, rootQ;
  std::vector<mat4> partAt;
  std::vector<u8> partOn;
  HandAt hands[2];
  int poseB[2] = {-1, -1};
  float poseMix[2] = {0, 0};
  std::vector<mat4> lastBones;
  void place(const HeldClip& c, float u, const HeldClip* idle, bool rootToo);
};
extern const float SHOULDERS[2][3];
// ---------------------------------------------------------------- the bomb
constexpr int CODE_LONG = 7;                      // so many figures
int codeAt(u32 code, int k);                      // the k-th of them
float keyTime(int what, u32 code, int k);         // when it is typed (s after it was begun); k = CODE_LONG: what ends it
std::string bombLine(int what, float t, u32 code, float clock);   // what its display says
// its parts as they are at that moment: each of them (mesh, where from the pack's own place)
struct BombPart { int mesh; mat4 at; };
void bombParts(std::vector<BombPart>& out, const std::string& line, bool lit, bool lamp, int key = -1, float down = 0);

// What is heard: recordings (sounds.bin) mixed by us - from where they are, through what is between, with the echo of the place - on a thread of its own.
#pragma once
#include "../base/pack.h"
#include "../base/rng.h"
#include "../base/vec.h"
#include <atomic>
#include <mutex>
#include <thread>
#include <unordered_map>

enum Bus : u8 { BUS_FX, BUS_VOICE, BUS_MUSIC, BUS_SCREEN, BUS_COUNT };
struct Say_ {
  float vol = 1, rate = 1;
  float near = 3, far = 90;   // as loud as it gets within near; not to be heard past far
  float delay = 0;            // s before it begins
  float dull = 0;             // 0..1: behind something
  float echo = 1;             // how much of it comes back off the walls
  float pan = 0;
  Bus bus = BUS_FX;
  int take = -1;              // which of its takes (-1: any but the last one)
  bool loop = false;
};
class Sound {
 public:
  bool open(const Pack& assets);
  void close();
  void ear(vec3 at, vec3 right, vec3 fwd);
  void place(float indoors, float size) { room = indoors; roomSize = size; }  // what the walls round the ear do
  u32 at(std::string_view name, vec3 p, const Say_& s = {});    // there, in the world
  u32 here(std::string_view name, const Say_& s = {});          // in the ear itself
  void move(u32 id, vec3 p);
  void level(u32 id, float vol, float rate);                    // of one that goes on
  void stop(u32 id, float fade = 0.06f);
  void quiet(float fade = 0.2f);                                // all but music
  bool has(std::string_view name) const { return find.count(std::string(name)) > 0; }
  float seconds(std::string_view name, int take = 0) const;
  float vol[BUS_COUNT] = {1, 1, 1, 1};
  float all = 1, duck = 0;                                      // duck: how deaf a blast near by has left the ear
  bool front = true;                                            // (silent while another window has the keyboard)
  void mix(float* out, int frames);                             // (48000 a second, two ears; the thread calls it)

 private:
  struct Take { u32 from, n; };
  struct Clip { float rate; float gain; std::vector<i16> d; std::vector<Take> takes; int last = -1; };
  struct Voice { u32 id = 0; const Clip* c = nullptr; double pos = 0, end = 0, from = 0; Say_ s; vec3 p; bool world = false, ending = false; float wait = 0, gl = 0, gr = 0, lp = 0, z1 = 0, z2 = 0, fade = 1, fadeBy = 0, wet = 0; bool begun = false; u64 order = 0; float itd = 0; float line[64] = {}; int lat = 0; };
  std::vector<Clip> clips;
  std::unordered_map<std::string, int> find;
  Voice voices[72];
  std::mutex m;
  std::thread crew;
  std::atomic<bool> on{false};
  vec3 earAt, earRight{1, 0, 0}, earFwd{0, 0, -1};
  float room = 0, roomNow = 0, roomSize = 12;
  u32 ids = 1;
  u64 order = 1;
  Rng rng{12};
  u32 start(std::string_view name, const Say_& s, vec3 p, bool world);
  void aim(Voice& v, float& l, float& r, float& lp, float& wet, float& itd) const;
  // the echo: eight lines that feed each other, a few straight returns before them
  struct Line { std::vector<float> b; int at = 0; float lp = 0; } lines[8];
  std::vector<float> early;
  int earlyAt = 0;
  float limit = 1, deafL = 0, deafR = 0;
  std::vector<float> bufW;
  void run();
};
extern Sound sound;

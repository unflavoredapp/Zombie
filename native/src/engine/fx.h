// What a fight throws about: smoke, dust, sparks, flashes, streaks, cases, chips, and the marks it leaves on what it struck.
#pragma once
#include "../phys/phys.h"
#include "render.h"

struct LitAt;
struct Puff {
  vec3 p, v; float size, grow, t, life, turn, spin, drag, rise, a, hot, soft; vec3 col, light; float sun; u8 pic;
  u8 play = 0;                     // of the sheets that move (tools/smoke.cpp): 1 a blast, 2 dust that is thrown up along `up`, 3 a puff that hangs and rolls
  bool keep = false;               // (not the first to go when there are too many)
  vec3 up{0, 1, 0};
};
struct Trail { vec3 p, v; float t, life, next, size; vec3 col; };   // something that flies burning, smoke behind it
struct Spark { vec3 p, v; float t, life, width; vec3 col; float bright; bool falls; };
struct Mark { vec3 p, n; float size, turn, t, life, a; vec3 light, col; float sun; u8 pic; };
struct Streak { vec3 a, d; float len, at, speed, width; vec3 col; };
struct Bit { vec3 p, v, spin; quat q; vec3 half; float t, life; u16 mat; vec3 tint; bool brass, rests; };
struct Light_ { vec3 p, col; float reach, t, life; };    // (life below 0: only until it has been drawn)
struct Beam { vec3 a, b, col; float width, bright; };
struct Glow { vec3 p, col; float size, bright, soft; };   // (soft below 0: it shines over what is before it)
struct Shatter { vec3 mid, u, v, way, hit, light; float t, floor, sun, life, seed; int n; };

class Fx {
 public:
  bool open(const Pack& assets);
  void step(float dt, const PhysWorld* w);
  void draw(View& v);              // lights into the view, bits among what is loose; the rest is drawn when the renderer asks for it
  void hook();
  void clear();
  Rng rng{5};

  void shot(vec3 muzzle, vec3 way, float power, bool hushed, bool own, vec3 vel);
  void tracer(vec3 from, vec3 to, float bright, bool heavy = false);   // heavy: of a vehicle's gun, red and thick
  void impact(vec3 at, vec3 n, vec3 way, Stuff s, float power, float hole, bool falling);
  void hole(vec3 a, vec3 b, vec3 n, float r, Stuff s);   // in at a (whose face looks along n), out at b
  void flesh(vec3 at, vec3 way, float power, bool head, const PhysWorld* w);
  void blast(vec3 at, float reach, const PhysWorld* w);
  void casing(vec3 at, vec3 way, vec3 vel, bool shell);
  void phys(const PhysEvent& e);
  void pane(const PhysEvent& e);             // all of a pane, in splinters
  void lamp(vec3 at, vec3 way, float size, bool out);   // one that is struck
  void step(vec3 at, Stuff s, float hard);   // a boot
  void dust(vec3 at, vec3 v, float size, float a, vec3 col, float life);
  void fire(vec3 at, float flames, float smoke, float dt, float& wait);   // something that burns there, for this frame (flames 0: it only smokes)
  float rand() { return rng.f(); }
  void sparkle(vec3 at, vec3 v, float life) { if (sparks.size() < 2600) sparks.push_back({at, v, 0, life, 0.0055f, {1.0f, 0.74f, 0.42f}, 8.5f, true}); }   // out of a pot on a stage: bright, and it falls
  void glimmer(vec3 at, vec3 col, float reach) { shines(at, col * 0.26f, reach); }                                                                       // light, for this frame
  void shines(vec3 at, vec3 col, float reach) { lamps.push_back({at, col, reach, 0, -1}); }                                                                // ...as strong as it says
  void spray(vec3 p, vec3 v, float much, const LitAt& l);        // water thrown up: a breath of mist and what drops out of it
  void beam(vec3 a, vec3 b, vec3 col, float width, float bright) { beams.push_back({a, b, col, width, bright}); }   // a line of light, for this frame
  void glow(vec3 at, vec3 col, float size, float bright, float soft) { glows.push_back({at, col, size, bright, soft}); }                        // what one cannot look into, for this frame
  // a signal flare burns at the end of it, for this frame: its light, what it throws, its smoke. held: a jet out of a hand, no smoke before one's face
  void flare(vec3 at, vec3 way, vec3 col, float power, float dt, bool held, bool own, vec3 vel = {});
  // a blowtorch's flame, for this frame, and what it does to what it is held to (hot: metal, that throws sparks)
  void burner(vec3 at, vec3 way, float l, bool own);
  void weld(vec3 at, vec3 n, vec3 way, bool hot, float dt);
  void check(const PhysWorld& w, const Box3& b);  // marks there whose wall has gone
  float shake = 0;                 // how much the ground shakes under whoever looks (m near by)
  vec3 eye;

 private:
  struct Inst { vec4 at, way, col, light, kind; };
  std::vector<Puff> puffs;
  std::vector<Trail> trails;
  int dustLeft = 0;
  std::vector<Spark> sparks;
  std::vector<Mark> marks;
  std::vector<Streak> streaks;
  std::vector<Bit> bits;
  std::vector<Light_> lamps;
  std::vector<Beam> beams;
  std::vector<Glow> glows;
  std::vector<Shatter> shatters;
  struct ShardData { vec4 mid[48], u[48], v[48], way[48], hit[48], lit[48]; };
  CBuf<ShardData> shards;
  Tex sheet, burst[2], roll[2];
  bool played = false;
  Buf buf;
  u32 room = 0;
  ID3D11InputLayout* in = nullptr;
  void paint();
  void put(const std::vector<Inst>& l, const char* ps, Gpu::Blend b);
  Puff& puff(vec3 p, vec3 v, float size, float grow, float life, float a, vec3 col, int pic);
  void mark(vec3 p, vec3 n, float size, u8 pic, float a, vec3 col = vec3(1.0f), float life = 60);
};
extern Fx fx;

// What a fight throws about: smoke, dust, sparks, flashes, streaks, cases, chips, and the marks it leaves on what it struck.
#pragma once
#include "../phys/phys.h"
#include "render.h"

struct Puff { vec3 p, v; float size, grow, t, life, turn, spin, drag, rise, a, hot, soft; vec3 col, light; float sun; u8 pic; };
struct Spark { vec3 p, v; float t, life, width; vec3 col; float bright; bool falls; };
struct Mark { vec3 p, n; float size, turn, t, life, a; vec3 light, col; float sun; u8 pic; };
struct Streak { vec3 a, d; float len, at, speed, width; vec3 col; };
struct Bit { vec3 p, v, spin; quat q; vec3 half; float t, life; u16 mat; vec3 tint; bool brass, rests; };
struct Light_ { vec3 p, col; float reach, t, life; };

class Fx {
 public:
  bool open(const Pack& assets);
  void step(float dt, const PhysWorld* w);
  void draw(View& v);              // lights into the view, bits among what is loose; the rest is drawn when the renderer asks for it
  void hook();
  void clear();
  Rng rng{5};

  void shot(vec3 muzzle, vec3 way, float power, bool hushed, bool own, vec3 vel);
  void tracer(vec3 from, vec3 to, float bright);
  void impact(vec3 at, vec3 n, vec3 way, Stuff s, float power, float hole, bool falling);
  void flesh(vec3 at, vec3 way, float power, bool head, const PhysWorld* w);
  void blast(vec3 at, float reach, const PhysWorld* w);
  void casing(vec3 at, vec3 way, vec3 vel, bool shell);
  void phys(const PhysEvent& e);
  void pane(vec3 at, vec3 way);
  void step(vec3 at, Stuff s, float hard);   // a boot
  void dust(vec3 at, vec3 v, float size, float a, vec3 col, float life);
  void check(const PhysWorld& w, const Box3& b);  // marks there whose wall has gone
  float shake = 0;                 // how much the ground shakes under whoever looks (m near by)
  vec3 eye;

 private:
  struct Inst { vec4 at, way, col, light, kind; };
  std::vector<Puff> puffs;
  std::vector<Spark> sparks;
  std::vector<Mark> marks;
  std::vector<Streak> streaks;
  std::vector<Bit> bits;
  std::vector<Light_> lamps;
  Tex sheet;
  Buf buf;
  u32 room = 0;
  ID3D11InputLayout* in = nullptr;
  void paint();
  void put(const std::vector<Inst>& l, const char* ps, Gpu::Blend b);
  Puff& puff(vec3 p, vec3 v, float size, float grow, float life, float a, vec3 col, int pic);
  void mark(vec3 p, vec3 n, float size, u8 pic, float a, vec3 col = vec3(1.0f), float life = 60);
};
extern Fx fx;

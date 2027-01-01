// What the instruments of the vehicles are drawn with: letters made of dots, and a slate that lies flat on the screen or on the glass of a real one before us.
#pragma once
#include "hud.h"

extern const Ink LIT;                                          // what glows on them
// letters made of dots, five by seven. y: where they stand; h: how tall. '*' a degree, '@' an alpha
float dots(float x, float y, const std::string& s, float h, Ink c, Align a = LEFT_, bool shade = true);
std::string digits(int n, int many);                           // with noughts before it
bool faraway(vec3 way, float& x, float& y);                    // where on the screen that way leads

struct Slate {
  vec2 o, ex{1, 0}, ey{0, 1};                                  // its left top corner; one unit to its right; one down
  float k = 1, a = 1;                                          // how large a unit is on the screen; how much of it is seen
  bool flat = true;
  static Slate at(float x, float y, float k = 1, float a = 1) { Slate s; s.o = {x, y}; s.ex = {k, 0}; s.ey = {0, k}; s.k = k; s.a = a; return s; }
  // on a pane w by h units large that stands in the world: its middle, a unit to its right, one up (no: it is not to be seen)
  static bool onto(vec3 mid, vec3 right, vec3 up, float w, float h, Slate& s);
  Slate part(float x, float y, float scale = 1) const { Slate s = *this; s.o = P(x, y); s.ex = ex * scale; s.ey = ey * scale; s.k = k * scale; return s; }
  vec2 P(float x, float y) const { return {o.x + ex.x * x + ey.x * y, o.y + ex.y * x + ey.y * y}; }
  void line(float x0, float y0, float x1, float y1, float w, Ink c) const { const vec2 p = P(x0, y0), q = P(x1, y1); ui.line(p.x, p.y, q.x, q.y, std::max(0.7f, w * k), c.fade(a)); }
  void fill(float x, float y, float w, float h, Ink c) const;
  void box(float x, float y, float w, float h, float t, Ink c) const { line(x, y, x + w, y, t, c); line(x, y + h, x + w, y + h, t, c); line(x, y, x, y + h, t, c); line(x + w, y, x + w, y + h, t, c); }
  void ring(float x, float y, float r, float w, Ink c, float from = 0, float to = TAU) const;
  void dot(float x, float y, float r, Ink c) const { const vec2 p = P(x, y); ui.ring(p.x, p.y, r * k, r * k, c.fade(a)); }
  void text(float x, float y, const std::string& s, float h, Ink c, Align l = LEFT_) const;        // h: how tall its capitals are
  void seven(float x, float y, const std::string& s, float h, Ink c, Align l = LEFT_, Ink ghost = Ink(0, 0, 0, 0)) const;   // digits of seven bars each, as on glass with a fluid in it
};

// ---- hud_dials.cpp
struct Pages {                                                  // what a page of them may need to know
  const CraftNow& c;
  const Garage::Dial& d;
  Play& p;
  float high = 0;
};
void humveePanel(const Slate& s, const Pages& q);               // 340 by 186: as the real one (mm)
void bikeComputer(const Slate& s, const Pages& q);              // 110 by 52
// pages of glowing lines, 100 by 100 each
void pageEngine(const Slate& s, const Pages& q);
void pageStores(const Slate& s, const Pages& q);
void pageAttitude(const Slate& s, const Pages& q);
void pageMap(const Slate& s, const Pages& q);
void pageTurret(const Slate& s, const Pages& q);
void pageDrive(const Slate& s, const Pages& q);
void cockpit(const Pages& q);                                   // on the screens before whoever drives it, if he sees them

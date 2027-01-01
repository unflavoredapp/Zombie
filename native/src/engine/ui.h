// The game's own screens: panels, letters, pictures, all drawn by us, sharp at any size. Everything is told in units of a screen 720 high.
#pragma once
#include "gpu.h"
#include <map>

struct Ink {
  float r = 1, g = 1, b = 1, a = 1;
  Ink() = default;
  constexpr Ink(float R, float G, float B, float A = 1) : r(R), g(G), b(B), a(A) {}
  constexpr Ink(u32 hex, float A = 1) : r(((hex >> 16) & 255) / 255.0f), g(((hex >> 8) & 255) / 255.0f), b((hex & 255) / 255.0f), a(A) {}
  Ink fade(float k) const { return {r, g, b, a * k}; }
  Ink mixed(Ink o, float t) const { return {r + (o.r - r) * t, g + (o.g - g) * t, b + (o.b - b) * t, a + (o.a - a) * t}; }
};
enum Fnt : u8 { F_OSWALD, F_OSWALD_LIGHT, F_MICHROMA, F_SAIRA, F_SAIRA_BOLD, F_COUNT };
enum Align : u8 { LEFT_, MID_, RIGHT_ };
struct Box { float x = 0, y = 0, w = 0, h = 0; bool has(float px, float py) const { return px >= x && py >= y && px < x + w && py < y + h; } Box in(float m) const { return {x + m, y + m, w - 2 * m, h - 2 * m}; } };
struct Pic { Tex tex; int w = 0, h = 0; };
struct PanelLook { Ink top, foot; float round = 0, edge = 0; Ink edgeInk; float soft = 0; float turn = 0, slant = 0; };

class Ui {
 public:
  bool open(const Pack& assets);
  void begin(float dt);              // over the finished picture
  void end();
  float W = 1280, H = 720, U = 1;    // the screen in units, and how many dots one is
  float time = 0, dt = 0;
  bool dry = false;                  // nothing is drawn (it is only being tried out)
  float veil = 1;                    // how much of what is drawn from now on is seen

  void rect(Box b, Ink c) { panel(b, {c, c}); }
  void panel(Box b, const PanelLook& l);
  void shade(Box b, Ink left, Ink right);           // from side to side
  void glass(Box b, Ink tint, float round = 0, float alpha = 1);  // what is behind, blurred
  void pane(Box b, Ink left, Ink right, vec4 fades, float alpha = 1);   // the same, but fading out: over how much of its left, its top, its right, its foot
  void band(Box b, Ink left, Ink right, vec4 fades);                       // a plain colour, or two, fading out the same way
  void glow(Box b, Ink c, float soft, float round = 0) { panel(b, {c, c, round, 0, {}, soft}); }
  void ring(float x, float y, float r, float w, Ink c, float from = 0, float to = 6.2832f);
  void line(float x0, float y0, float x1, float y1, float w, Ink c);
  void pic(Box b, const std::string& name, Ink c = {}, float round = 0, float grey = 0, Box part = {0, 0, 1, 1});
  void tex(Box b, ID3D11ShaderResourceView* s, Ink c = {}, float round = 0, float grey = 0, Box part = {0, 0, 1, 1});
  void badge(Box b, int field, int cut, int sign, Ink one, Ink two, Ink mark, int metal, float alpha = 1);   // an emblem, as large as goes in (field 8: its sign alone; sign -1: without one)
  int signs = 0;                                                                                  // how many signs there are for them
  void strip(Box b, const std::string& name, float slant, Ink c = {}, Box part = {0, 0, 1, 1});   // a picture in a frame that leans
  const Pic* picture(const std::string& name) const { auto it = pics.find(name); return it == pics.end() ? nullptr : &it->second; }

  float text(float x, float y, std::string_view s, Fnt f, float size, Ink c, Align a = LEFT_, float spread = 0, float shadow = 0);  // y: where the letters stand; gives how wide
  float width(std::string_view s, Fnt f, float size, float spread = 0);
  float cap(Fnt f, float size) const;              // how tall its capitals are
  float textIn(Box b, std::string_view s, Fnt f, float size, Ink c, Align a = MID_, float spread = 0, float shadow = 0);  // in the middle of its height
  std::string cut(std::string_view s, Fnt f, float size, float most);
  // somebody's name, and at its upper corner, small, the tag of his clan ("-TAG"; none: the name alone). most: no wider than that (0: as wide as it is). Gives how wide
  float named(float x, float y, std::string_view name, std::string_view tag, Fnt f, float size, Ink c, Ink t, Align a = LEFT_, float most = 0, float spread = 0, float shadow = 0);
  float namedWidth(std::string_view name, std::string_view tag, Fnt f, float size, float spread = 0);
  std::vector<std::string> wrap(std::string_view s, Fnt f, float size, float most);

  void clip(Box b);
  void unclip();
  void over() { flush(); }
  // what is drawn from now on lies on something in the world: one part in how far that is = x across + y down + z (in dots); whatever stands more than w before it hides it. Nothing: as ever
  void lies(vec4 on) { if (std::fabs(on.x - num.v.on.x) + std::fabs(on.y - num.v.on.y) < 1e-7f && std::fabs(on.z - num.v.on.z) < 1e-4f && on.w == num.v.on.w) return; flush(); num.v.on = on; }

  // ---- the mouse on it
  float mx = 0, my = 0, wheel = 0;
  bool down = false, pressed = false, released = false, cursor = true;
  std::string typed;                 // letters since the last frame
  std::vector<int> keys;             // keys pressed since then
  bool hot(Box b) const { return cursor && b.has(mx, my) && (clips.empty() || clips.back().has(mx, my)) && !blocked; }
  bool blocked = false;              // something lies over this
  std::vector<std::string> gold;     // names that stand in gold wherever they are written (VIPs)
  void vip(const std::string& name) { const size_t i = name.find("[GM]"); std::string n = i == std::string::npos ? name : name.substr(i + 4); n.erase(0, n.find_first_not_of(' ')); gold.clear(); if (!n.empty()) gold.push_back(n); }
  std::string sound;                 // what the last thing touched says: hover, click

 private:
  struct Quad { vec4 rect, uv, c0, c1, edge, shape, turn, clip; };
  struct Glyph { float adv = 0; std::vector<float> curves; };
  struct Font { float upem = 1000, asc = 0, desc = 0, cap = 0; std::unordered_map<u32, Glyph> g; std::unordered_map<u64, float> kern; } fonts[F_COUNT];
  struct Placed { float u0, v0, u1, v1; int x, y, w, h; };
  std::unordered_map<u64, Placed> placed;
  std::unordered_map<std::string, Pic> pics;
  std::vector<Quad> quads;
  std::vector<Box> clips;
  Tex letters, badges;
  int shelfX = 1, shelfY = 1, shelfH = 0;
  ID3D11ShaderResourceView* bound = nullptr;
  Buf inst;
  u32 room = 0, instAt = 0;
  struct Num { vec2 toClip, part; vec4 on; };                 // part: how large the depth is against the screen
  CBuf<Num> num;
  ID3D11InputLayout* in = nullptr;
  void put(Quad q, ID3D11ShaderResourceView* s = nullptr);
  void flush();
  const Placed* glyph(Fnt f, u32 c, int px, int sub);
  const Glyph* outline(Fnt f, u32 c) const;
};
extern Ui ui;
u32 nextLetter(std::string_view s, size_t& i);
std::string thousands(long long v);

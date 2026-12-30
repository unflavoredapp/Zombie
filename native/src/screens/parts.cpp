#include "parts.h"
#include "../base/version.h"
#include "../engine/window.h"
using namespace look;

std::string upper(std::string_view s) { std::string o(s); for (auto& c : o) if ((u8)c < 128) c = (char)toupper((u8)c); return o; }
static u64 lastHot = 0, wasHot = 0;
static void sayHover(Box b) { u64 k = (u64)(int)(b.x * 8) << 40 ^ (u64)(int)(b.y * 8) << 20 ^ (u64)(int)(b.w * 8); if (k != lastHot) { if (wasHot != k) ui.sound = "ui_hover"; lastHot = k; } wasHot = k; }
bool clicked(Box b) { if (!ui.pressed || !ui.hot(b)) return false; ui.pressed = false; ui.sound = "ui_click"; return true; }
bool doubled(Box b) {
  static float t = -9, x = 0, y = 0;
  if (!ui.pressed || !ui.hot(b)) return false;
  bool d = ui.time - t < 0.42f && std::hypot(ui.mx - x, ui.my - y) < 6;
  t = d ? -9 : ui.time; x = ui.mx; y = ui.my;
  return d;
}
void plate(Box b, float a, float round) { ui.panel(b, {Ink(0x0e1c28, a), Ink(PLATE, a), round, 1, Ink(LINE, 0.8f * a)}); }
float logo(Box b, Align al, float a) {
  const Pic* p = ui.picture("logo");
  if (!p) return ui.text(b.x, b.y + b.h, GAME_NAME, F_OSWALD, b.h, Ink(0xffffff, a), LEFT_, 0, 1);
  float k = std::min(b.w / p->w, b.h / p->h), w = p->w * k, h = p->h * k;
  ui.pic({al == RIGHT_ ? b.x + b.w - w : al == MID_ ? b.x + (b.w - w) / 2 : b.x, b.y + (b.h - h) / 2, w, h}, "logo", Ink(1, 1, 1, a));
  return w;
}
void header(Box b, std::string_view t, float size) {
  ui.panel(b, {Ink(0x1d3d54, 0.96f), Ink(0x10202d, 0.96f)});
  ui.rect({b.x, b.y, b.w, 1.4f}, Ink(0x7cc4e8, 0.8f));
  ui.textIn({b.x + 16, b.y, b.w - 32, b.h}, t, F_OSWALD, size, Ink(0xffffff), LEFT_, 0.01f);
}
bool button(Box b, std::string_view t, Style s, float size, bool on, const char* ico) {
  bool hot = on && ui.hot(b), down = hot && ui.down;
  if (hot) sayHover(b);
  float k = hot ? (down ? 0.85f : 1.18f) : 1;
  auto lit = [&](u32 c, float a) { Ink q(c, a); q.r = std::min(1.0f, q.r * k); q.g = std::min(1.0f, q.g * k); q.b = std::min(1.0f, q.b * k); return q; };
  Ink ink{TEXT};
  float a = on ? 1 : 0.45f;
  switch (s) {
    case S_MAIN: ui.panel(b, {lit(0x2f9fd8, a), lit(0x155d8c, a), 0, 1.4f, lit(0x7fd6ff, a)}); ink = Ink(0xffffff, a); break;
    case S_GOLD: ui.panel(b, {lit(0xb8831f, a), lit(0x6e480a, a), 0, 1.4f, lit(0xf1c04e, a)}); ink = Ink(0xffffff, a); break;
    case S_RED: ui.panel(b, {lit(0x4a1a16, a), lit(0x26100e, a), 0, 1, lit(0x8f3a30, a)}); ink = Ink(0xff9d8c, a); break;
    case S_TAB: ui.panel(b, {lit(0x16293a, 0.94f * a), lit(0x0c1822, 0.94f * a), 0, 1, lit(0x33536a, 0.8f * a)}); ink = Ink(hot ? 0xcfe3ee : 0x8fa8b6, a); break;
    case S_TABON: ui.panel(b, {lit(0x2c5f85, 0.98f), lit(0x142c3f, 0.98f), 0, 1, lit(0x4f8db4, 0.9f)}); ui.rect({b.x, b.y, b.w, 1.8f}, Ink(0x9fdcff)); ink = Ink(0xffffff); break;
    case S_FLAT: if (hot) ui.rect(b, Ink(0x2f6f97, 0.35f)); ink = Ink(hot ? 0xffffff : 0xc4d5de, a); break;
    default: ui.panel(b, {lit(0x2a4257, 0.95f * a), lit(0x162636, 0.95f * a), 0, 1, lit(0x4b6d85, 0.85f * a)}); ink = Ink(TEXT, a);
  }
  if (s != S_FLAT) ui.rect({b.x + 1, b.y + 1, b.w - 2, 0.8f}, Ink(0xffffff, 0.10f * a));
  Fnt f = size >= 15 ? F_OSWALD : F_SAIRA_BOLD;
  if (ico) {
    float w = ui.width(t, f, size), i = size * 1.15f, x = b.x + (b.w - w - i - 7) / 2;
    ui.pic({x, b.y + (b.h - i) / 2, i, i}, ico, ink);
    ui.textIn({x + i + 7, b.y, w + 4, b.h}, t, f, size, ink, LEFT_, 0.01f, 0.8f);
  } else ui.textIn(b, t, f, size, ink, MID_, 0.01f, 0.8f);
  return on && clicked(b);
}
bool iconButton(Box b, const char* ico, bool lit, float in) {
  bool hot = ui.hot(b);
  if (hot) sayHover(b);
  ui.panel(b, {Ink(lit || hot ? 0x2c5f85 : 0x1a2f40, 0.95f), Ink(lit || hot ? 0x163a54 : 0x0e1b26, 0.95f), 0, 1.2f, Ink(lit || hot ? 0x8fd4ff : 0x5b7d93, 0.9f)});
  ui.pic(b.in(in), ico, Ink(lit || hot ? 0xffffff : 0xb9cbd6));
  return clicked(b);
}
bool tick(float x, float y, std::string_view t, bool& v, float size) {
  float s = size * 1.35f;
  Box b{x, y - s / 2, s, s}, all{x, y - s / 2, s + 8 + ui.width(t, F_SAIRA_BOLD, size), s};
  bool hot = ui.hot(all);
  if (hot) sayHover(all);
  ui.panel(b, {Ink(0x08121a, 0.95f), Ink(0x08121a, 0.95f), 1, 1.2f, Ink(hot || v ? CYAN : 0x55758a)});
  if (v) { ui.line(b.x + s * 0.22f, b.y + s * 0.52f, b.x + s * 0.43f, b.y + s * 0.73f, 2.2f, Ink(BRIGHT)); ui.line(b.x + s * 0.41f, b.y + s * 0.74f, b.x + s * 0.79f, b.y + s * 0.27f, 2.2f, Ink(BRIGHT)); }
  ui.textIn({x + s + 8, y - s / 2, 400, s}, t, F_SAIRA_BOLD, size, Ink(hot ? 0xffffff : TEXT), LEFT_);
  if (!clicked(all)) return false;
  v = !v;
  return true;
}
bool slider(Box b, float& v, float lo, float hi) {
  static u64 held = 0;
  u64 me = (u64)(size_t)&v;
  Box grab{b.x - 6, b.y - 4, b.w + 12, b.h + 8};
  if (ui.pressed && ui.hot(grab)) { held = me; ui.pressed = false; }
  if (!ui.down && held == me) { held = 0; ui.sound = "ui_click"; }
  if (held == me) v = lo + (hi - lo) * sat((ui.mx - b.x) / b.w);
  float k = sat((v - lo) / (hi - lo)), y = b.y + b.h / 2;
  ui.rect({b.x, y - 1.5f, b.w, 3}, Ink(0x2c4352)); ui.rect({b.x, y - 1.5f, b.w * k, 3}, Ink(CYAN));
  ui.panel({b.x + b.w * k - 4.5f, y - 7, 9, 14}, {Ink(0xffffff), Ink(0xc8d6de), 2});
  return held == me;
}
bool choice(Box b, const std::vector<std::string>& l, int& at) {
  bool ch = false;
  float w = b.w / l.size();
  ui.rect(b, Ink(0x0a141d, 0.9f));
  for (int i = 0; i < (int)l.size(); i++) {
    Box q{b.x + i * w, b.y, w, b.h};
    bool on = i == at, hot = ui.hot(q);
    if (on) ui.panel(q, {Ink(0x37aee8), Ink(0x1f7fb4)}); else if (hot) ui.rect(q, Ink(0x2f6f97, 0.4f));
    ui.textIn(q, l[i], F_SAIRA_BOLD, 11.5f, Ink(on ? 0x04121c : hot ? 0xffffff : 0xa9c0cd));
    if (i) ui.rect({q.x, q.y + 3, 0.8f, q.h - 6}, Ink(LINE, 0.6f));
    if (!on && clicked(q)) at = i, ch = true;
  }
  ui.panel(b, {Ink(0, 0, 0, 0), Ink(0, 0, 0, 0), 0, 1, Ink(LINE)});
  return ch;
}
bool typed(Box b, std::string& s, bool& focus, size_t most, std::string_view hint, bool secret) {
  bool hot = ui.hot(b);
  if (ui.pressed) focus = hot;
  ui.panel(b, {Ink(0x060d13, 0.96f), Ink(0x060d13, 0.96f), 0, 1.2f, Ink(focus ? CYAN : hot ? 0x6f95ac : LINE)});
  bool enter = false;
  if (focus) {
    for (int k : ui.keys) { if (k == VK_BACK && !s.empty()) { size_t n = s.size() - 1; while (n > 0 && ((u8)s[n] & 0xC0) == 0x80) n--; s.resize(n); } if (k == VK_RETURN) enter = true; }
    for (size_t i = 0; i < ui.typed.size();) { size_t j = i; nextLetter(ui.typed, i); if (s.size() + (i - j) <= most) s.append(ui.typed, j, i - j); }
  }
  std::string t = secret ? std::string(s.size(), '*') : s;
  ui.clip(b.in(2));
  if (t.empty() && !focus) ui.textIn({b.x + 10, b.y, b.w - 20, b.h}, hint, F_SAIRA, 13, Ink(0x5f7a8a), LEFT_);
  float w = ui.textIn({b.x + 10, b.y, b.w - 20, b.h}, t, F_SAIRA, 14, Ink(TEXT), LEFT_);
  if (focus && std::fmod(ui.time, 1.0f) < 0.55f) ui.rect({b.x + 11 + (t.empty() ? 0 : w), b.y + b.h * 0.24f, 1.4f, b.h * 0.52f}, Ink(BRIGHT));
  ui.unclip();
  return enter;
}
void scrolled(Box b, Scroll& s, float all) {
  float most = std::max(0.0f, all - b.h);
  if (ui.hot(b) && ui.wheel != 0) s.to -= ui.wheel * 62;
  s.to = clampv(s.to, 0.0f, most);
  s.at += (s.to - s.at) * ease(18, ui.dt);
  if (std::fabs(s.to - s.at) < 0.2f) s.at = s.to;
  ui.clip(b);
}
void scrollBar(Box b, const Scroll& s, float all) {
  if (all <= b.h + 1) return;
  float h = std::max(24.0f, b.h * b.h / all), y = b.y + (b.h - h) * s.at / (all - b.h);
  ui.rect({b.x + b.w - 3, b.y, 3, b.h}, Ink(0x0a141d, 0.7f)); ui.panel({b.x + b.w - 3, y, 3, h}, {Ink(0x5d8aa3), Ink(0x5d8aa3), 1.5f});
}

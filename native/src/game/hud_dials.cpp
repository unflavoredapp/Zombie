// The instruments of the vehicles, each after its real one and every needle of them told by how the vehicle really goes: the Humvee's five dials, the little computer on a
// motorbike's bars, a tank's two screens, the pages a helicopter and a jet have before their pilots.
#include "dials.h"
#include "settings.h"
#include <ctime>

const Ink LIT{0x35ef92};
static const Ink AMBER{0xffc24d}, RED{0xff5a40}, PALE{0xd8ffe9};

// ---------------------------------------------------------------- letters made of dots
static const u8* dotsOf(char c) {
  static const u8 D[][7] = {
      {14, 17, 19, 21, 25, 17, 14}, {4, 12, 4, 4, 4, 4, 14}, {14, 17, 1, 6, 8, 16, 31}, {14, 17, 1, 6, 1, 17, 14}, {2, 6, 10, 18, 31, 2, 2}, {31, 16, 30, 1, 1, 17, 14}, {6, 8, 16, 30, 17, 17, 14}, {31, 1, 2, 4, 8, 8, 8}, {14, 17, 17, 14, 17, 17, 14}, {14, 17, 17, 15, 1, 2, 12},
      /* A */ {14, 17, 17, 31, 17, 17, 17}, {30, 17, 17, 30, 17, 17, 30}, {14, 17, 16, 16, 16, 17, 14}, {30, 17, 17, 17, 17, 17, 30}, {31, 16, 16, 30, 16, 16, 31}, {31, 16, 16, 30, 16, 16, 16}, {14, 17, 16, 23, 17, 17, 14}, {17, 17, 17, 31, 17, 17, 17}, {14, 4, 4, 4, 4, 4, 14},
      /* J */ {7, 2, 2, 2, 2, 18, 12}, {17, 18, 20, 24, 20, 18, 17}, {16, 16, 16, 16, 16, 16, 31}, {17, 27, 21, 21, 17, 17, 17}, {17, 25, 21, 19, 17, 17, 17}, {14, 17, 17, 17, 17, 17, 14}, {30, 17, 17, 30, 16, 16, 16}, {14, 17, 17, 17, 21, 18, 13}, {30, 17, 17, 30, 20, 18, 17},
      /* S */ {14, 17, 16, 14, 1, 17, 14}, {31, 4, 4, 4, 4, 4, 4}, {17, 17, 17, 17, 17, 17, 14}, {17, 17, 17, 17, 17, 10, 4}, {17, 17, 17, 21, 21, 27, 17}, {17, 17, 10, 4, 10, 17, 17}, {17, 17, 10, 4, 4, 4, 4}, {31, 1, 2, 4, 8, 16, 31},
      /* - */ {0, 0, 0, 14, 0, 0, 0}, /* degrees */ {12, 18, 18, 12, 0, 0, 0}, /* m */ {0, 0, 26, 21, 21, 21, 21}, /* . */ {0, 0, 0, 0, 0, 12, 12}, /* / */ {1, 1, 2, 4, 8, 16, 16}, /* alpha */ {0, 0, 13, 18, 18, 18, 13}, /* % */ {24, 25, 2, 4, 8, 19, 3}, /* : */ {0, 12, 12, 0, 12, 12, 0}};
  if (c >= '0' && c <= '9') return D[c - '0'];
  if (c >= 'A' && c <= 'Z') return D[10 + c - 'A'];
  switch (c) { case '-': return D[36]; case '*': return D[37]; case 'm': return D[38]; case '.': return D[39]; case '/': return D[40]; case '@': return D[41]; case '%': return D[42]; case ':': return D[43]; default: return nullptr; }
}
// each run of dots: from where to where, in dots from the left top corner of all of it
template <class F> static void runs(const std::string& s, F f) {
  float X = 0;
  for (char q : s) {
    if (const u8* r = dotsOf(q)) for (int j = 0; j < 7; j++) for (int i = 0; i < 5;) {
      if (!(r[j] >> (4 - i) & 1)) { i++; continue; }
      int e = i;
      while (e < 5 && r[j] >> (4 - e) & 1) e++;
      f(X + i, (float)j, (float)(e - i));
      i = e;
    }
    X += 6;
  }
}
float dots(float x, float y, const std::string& s, float h, Ink c, Align a, bool shade) {
  const float d = h / 7, all = (s.size() * 6 - 1) * d;
  if (a == MID_) x -= all / 2; else if (a == RIGHT_) x -= all;
  for (int k = shade ? 1 : 0; k >= 0; k--) {
    const Ink ink = k ? Ink(0, 0, 0, 0.38f * c.a) : c;
    const float o = k * 0.9f;
    runs(s, [&](float X, float j, float n) { ui.rect({x + X * d + o, y - h + j * d + o, n * d + 0.12f, d + 0.12f}, ink); });
  }
  return all;
}
std::string digits(int n, int many) { char b[16]; std::snprintf(b, sizeof b, "%0*d", many, std::max(0, n)); return b; }
bool faraway(vec3 d, float& x, float& y) {
  const Camera& c = stage.cam;
  const float z = dot(d, rotate(c.rot, {0, 0, -1}));
  if (z < 0.05f) return false;
  const float ty = std::tan(c.fov / 2), tx = ty * ui.W / ui.H;
  x = ui.W * (0.5f + 0.5f * dot(d, rotate(c.rot, {1, 0, 0})) / (z * tx)); y = ui.H * (0.5f - 0.5f * dot(d, rotate(c.rot, {0, 1, 0})) / (z * ty));
  return true;
}

// ---------------------------------------------------------------- the slate
bool Slate::onto(vec3 mid, vec3 right, vec3 up, float w, float h, Slate& s) {
  const Camera& c = stage.cam;
  // (from behind, or much too far to the side: no)
  if (::dot(c.eye - mid, cross(right, up)) <= 0) return false;
  vec2 q[4];
  const vec3 e[4] = {right * (w / 2), right * (-w / 2), up * (h / 2), up * (-h / 2)};
  for (int i = 0; i < 4; i++) if (!faraway(mid + e[i] - c.eye, q[i].x, q[i].y)) return false;
  s.flat = false;
  s.ex = (q[0] - q[1]) * (1 / w); s.ey = (q[3] - q[2]) * (1 / h);
  s.o = (q[0] + q[1] + q[2] + q[3]) * 0.25f - s.ex * (w / 2) - s.ey * (h / 2);
  s.k = std::hypot(s.ex.x, s.ex.y);
  // (how far off that pane is, all over the screen: his own arms hide it)
  const float ty = std::tan(c.fov / 2), tx = ty * ui.W / ui.H;
  const vec3 n = normalize(cross(right, up)), F = rotate(c.rot, {0, 0, -1}), X = rotate(c.rot, {1, 0, 0}) * tx, Y = rotate(c.rot, {0, 1, 0}) * ty;
  const float D = 1 / ::dot(n, mid - c.eye);
  ui.lies({::dot(n, X) * 2 / (ui.W * ui.U) * D, ::dot(n, Y) * -2 / (ui.H * ui.U) * D, ::dot(n, F - X + Y) * D, 0.020f});
  return s.k > 0.05f && s.o.x < ui.W + 400 && s.o.y < ui.H + 200 && s.o.x > -900 && s.o.y > -700;
}
void Slate::fill(float x, float y, float w, float h, Ink c) const {
  if (w <= 0 || h <= 0) return;
  if (flat) { const vec2 p = P(x, y); ui.rect({p.x, p.y, w * k, h * k}, c.fade(a)); return; }
  const vec2 p = P(x, y + h / 2), q = P(x + w, y + h / 2);
  ui.line(p.x, p.y, q.x, q.y, h * std::hypot(ey.x, ey.y), c.fade(a));
}
void Slate::ring(float x, float y, float r, float w, Ink c, float from, float to) const {
  if (flat) {
    // (told from the right round by the foot; the screen's own begin at the top)
    const vec2 p = P(x, y);
    ui.ring(p.x, p.y, r * k, std::max(0.8f, w * k), c.fade(a), std::min(from, to) + PI / 2, std::max(from, to) + PI / 2);
    return;
  }
  const int n = std::max(6, (int)(std::fabs(to - from) / TAU * 26));
  for (int i = 0; i < n; i++) { const float t0 = from + (to - from) * i / n, t1 = from + (to - from) * (i + 1) / n; line(x + std::cos(t0) * r, y + std::sin(t0) * r, x + std::cos(t1) * r, y + std::sin(t1) * r, w, c); }
}
void Slate::text(float x, float y, const std::string& s, float h, Ink c, Align l) const {
  if (flat) { const vec2 p = P(x, y); ui.text(p.x, p.y, s, F_SAIRA_BOLD, h * k * 1.42f, c.fade(a), l, 0.01f); return; }
  const float d = h / 7, all = (s.size() * 6 - 1) * d;
  if (l == MID_) x -= all / 2; else if (l == RIGHT_) x -= all;
  const float w = d * std::hypot(ey.x, ey.y) + 0.15f;
  runs(s, [&](float X, float j, float n) { const vec2 p = P(x + X * d, y - h + (j + 0.5f) * d), q = P(x + (X + n) * d, y - h + (j + 0.5f) * d); ui.line(p.x, p.y, q.x, q.y, w, c.fade(a)); });
}
void Slate::seven(float x, float y, const std::string& s, float h, Ink c, Align l, Ink ghost) const {
  //                            a  b  c  d  e  f  g
  static const u8 S[10] = {0x3f, 0x06, 0x5b, 0x4f, 0x66, 0x6d, 0x7d, 0x07, 0x7f, 0x6f};
  const float w = h * 0.52f, t = h * 0.125f, step = w + h * 0.20f, g = t * 0.55f;
  float all = 0;
  for (char q : s) all += q == '.' || q == ':' ? h * 0.22f : step;
  all -= h * 0.20f;
  if (l == MID_) x -= all / 2; else if (l == RIGHT_) x -= all;
  for (char q : s) {
    if (q == '.') { fill(x - h * 0.10f, y - t, t, t, c); x += h * 0.22f; continue; }
    if (q == ':') { fill(x - h * 0.07f, y - h * 0.34f, t, t, c); fill(x - h * 0.07f, y - h * 0.72f, t, t, c); x += h * 0.22f; continue; }
    const u8 on = q >= '0' && q <= '9' ? S[q - '0'] : q == '-' ? 0x40 : 0;
    for (int i = 0; i < 7; i++) {
      const bool lit = on >> i & 1;
      const Ink k_ = lit ? c : ghost;
      if (k_.a <= 0) continue;
      const float m = y - h / 2;
      switch (i) {
        case 0: fill(x + g, y - h, w - 2 * g, t, k_); break;
        case 1: fill(x + w - t, y - h + g, t, h / 2 - 1.5f * g, k_); break;
        case 2: fill(x + w - t, m + g * 0.5f, t, h / 2 - 1.5f * g, k_); break;
        case 3: fill(x + g, y - t, w - 2 * g, t, k_); break;
        case 4: fill(x, m + g * 0.5f, t, h / 2 - 1.5f * g, k_); break;
        case 5: fill(x, y - h + g, t, h / 2 - 1.5f * g, k_); break;
        default: fill(x + g, m - t / 2, w - 2 * g, t, k_); break;
      }
    }
    x += step;
  }
}

// ---------------------------------------------------------------- what they have in common
static std::string num(float v) { return std::to_string((int)std::lround(v)); }
static float turned(const CraftNow& c) { float h = -c.yaw() * 180 / PI; h = std::fmod(h + 720, 360.0f); return h; }            // (north is where -z goes)
static Ink warns(float v, float amber, float red) { return v >= red ? RED : v >= amber ? AMBER : LIT; }
static const char* gearName(const CraftNow& c) { static const char* const N[] = {"R", "N", "1", "2", "3", "4", "5", "6"}; return N[clampv((int)c.gear + 1, 0, 7)]; }
// a strip that fills from below: its scale beside it, what is too much in red
static void strip(const Slate& s, float x, float y, float w, float h, float v, float amber, float red, const char* name, const std::string& says) {
  const Ink c = warns(v, amber, red);
  s.box(x, y, w, h, 0.7f, LIT.fade(0.55f));
  s.fill(x + 1.4f, y + h - 1.4f - (h - 2.8f) * sat(v), w - 2.8f, (h - 2.8f) * sat(v), c.fade(0.85f));
  for (int i = 1; i < 5; i++) s.line(x - 2.2f, y + h * i / 5, x, y + h * i / 5, 0.6f, LIT.fade(0.55f));
  if (red <= 1) s.line(x - 1.5f, y + h * (1 - red), x + w + 1.5f, y + h * (1 - red), 1.1f, RED);
  s.text(x + w / 2, y - 3, name, 5, PALE, MID_); s.text(x + w / 2, y + h + 8.6f, says, 5.4f, c, MID_);
}
static void page(const Slate& s, const char* name) {
  s.fill(0, 0, 100, 100, Ink(0x04100a, s.flat ? 0.90f : 1.0f));
  if (!s.flat) s.box(0.6f, 0.6f, 98.8f, 98.8f, 0.6f, LIT.fade(0.18f));
  s.text(50, 8.6f, name, 5, PALE.fade(0.85f), MID_);
}

// ---------------------------------------------------------------- the Humvee: speed in the middle, oil and fuel to the left of it, coolant and battery to the right, as in TM 9-2320-280-10
void humveePanel(const Slate& s, const Pages& q) {
  const float K = 1000, X = 170, Y = 93;
  const Ink white(0xe9e6d8), gold(0xb9a35a), red(0xc0281e);
  const vec2 p = s.P(0, 0);
  ui.panel({p.x, p.y, 340 * s.k, 186 * s.k}, {Ink(0x3b3d30, 0.96f * s.a), Ink(0x23241b, 0.96f * s.a), 15 * s.k, 1, Ink(0x6b6c55, s.a)});
  for (float x : {10.0f, 330.0f}) for (float y : {10.0f, 176.0f}) { s.dot(x, y, 3.2f, Ink(0x55554a)); s.line(x - 2.2f, y, x + 2.2f, y, 0.9f, Ink(0x141412)); }
  auto way = [&](const DialAt& d, float u) { const float t = d.from + (d.to - d.from) * u; return vec2(std::cos(t), -std::sin(t)); };
  for (int i = 0; i < DIALS; i++) {
    const DialAt& d = DIAL[i];
    const float cx = X + d.x * K, cy = Y - d.y * K, r = d.r * K;
    s.dot(cx, cy, r + 4.5f, Ink(0x6a6b58)); s.dot(cx, cy, r + 3.2f, Ink(0x20211a)); s.dot(cx, cy, r, Ink(0x090a08));
    auto tick = [&](float u, float r0, float r1, float w, Ink c) { const vec2 v = way(d, u); s.line(cx + v.x * r0, cy + v.y * r0, cx + v.x * r1, cy + v.y * r1, w, c); };
    auto zone = [&](float u0, float u1, Ink c) { s.ring(cx, cy, r - 1.8f, 2.8f, c, -(d.from + (d.to - d.from) * u0), -(d.from + (d.to - d.from) * u1)); };
    if (i == DI_SPEED) {
      for (int v = 0; v <= 32; v++) tick(v / 32.0f, r - (v % 4 == 0 ? 9 : v % 2 == 0 ? 6 : 3.6f), r - 1.5f, v % 4 == 0 ? 1.7f : 0.9f, white);
      for (int v = 0; v <= 80; v += 10) { const vec2 w = way(d, v / 80.0f); s.text(cx + w.x * (r - 16), cy + w.y * (r - 16) + 3.6f, std::to_string(v), 7.2f, white, MID_); }
      for (int v = 0; v <= 120; v += 20) { const float u = v / 1.609344f / 80; tick(u, r - 27, r - 23.5f, 0.9f, gold); }
      s.text(cx, cy - 12, "MPH", 5.0f, white, MID_);
      // (how far it has gone with us in it)
      s.fill(cx - 17, cy + 19, 34, 10, Ink(0x1d1d19)); s.text(cx, cy + 26.8f, digits((int)(q.d.trip / 160.9344f), 4).insert(3, "."), 5.6f, white, MID_); s.text(cx, cy + 38, "MILES", 3.8f, gold, MID_);
    } else {
      if (i == DI_OIL) zone(0, 0.125f, red);
      if (i == DI_FUEL) zone(0, 0.12f, red);
      if (i == DI_TEMP) zone(0.8f, 1, red);
      if (i == DI_VOLTS) zone(0, 0.25f, red), zone(0.25f, 0.5f, Ink(0xc79a1c)), zone(0.5f, 0.82f, Ink(0x3f8f3a)), zone(0.82f, 1, red);
      for (int v = 0; v <= 8; v++) tick(v / 8.0f, r - (v & 1 ? 6 : 8.6f), r - 1.6f, v & 1 ? 0.9f : 1.4f, white);
      static const char* const N[DIALS][3] = {{}, {"0", "40", "80"}, {"E", "1/2", "F"}, {"100", "180", "260"}, {"18", "25", "32"}};
      for (int v = 0; v < 3; v++) { const vec2 w = way(d, v / 2.0f); s.text(cx + w.x * (r - 14.5f), cy + w.y * (r - 14.5f) + 2.8f, N[i][v], 5.0f, white, MID_); }
      static const char* const T[DIALS] = {"", "OIL", "FUEL", "TEMP", "VOLTS"};
      s.text(cx, cy + 17, T[i], 4.8f, white, MID_);
    }
    // the needle
    const float u = Garage::needle(q.c, q.d, i);
    const vec2 w = way(d, u);
    const bool bad = i == DI_OIL ? u < 0.125f : i == DI_FUEL ? u < 0.12f : i == DI_TEMP ? u > 0.8f : false;
    s.line(cx - w.x * r * 0.18f + 0.8f, cy - w.y * r * 0.18f + 1.2f, cx + w.x * r * 0.82f + 0.8f, cy + w.y * r * 0.82f + 1.2f, 2.0f, Ink(0, 0, 0, 0.5f));
    s.line(cx - w.x * r * 0.18f, cy - w.y * r * 0.18f, cx + w.x * r * 0.82f, cy + w.y * r * 0.82f, i == DI_SPEED ? 2.3f : 1.8f, bad ? Ink(0xff6a4a) : Ink(0xfff3d8));
    s.dot(cx, cy, r * 0.13f, Ink(0x3a3b30)); s.dot(cx, cy, r * 0.06f, Ink(0x8a8b78));
  }
  // its lamps: the brake, and blue for the lights
  const float on = q.c.brake ? 1 : 0;
  s.dot(X - 24, 20, 5.2f, Ink(0x1a1a16)); s.dot(X - 24, 20, 3.9f, Ink(0x5a0f0a).mixed(Ink(0xff3b24), on)); if (on > 0) { const vec2 g = s.P(X - 24, 20); ui.glow({g.x - 6 * s.k, g.y - 6 * s.k, 12 * s.k, 12 * s.k}, Ink(0xff3b24, 0.5f * s.a), 8 * s.k, 6 * s.k); }
  s.dot(X + 24, 20, 5.2f, Ink(0x1a1a16)); s.dot(X + 24, 20, 3.9f, Ink(0x2d7dff)); s.text(X - 24, 32, "BRAKE", 3.4f, white, MID_); s.text(X + 24, 32, "LIGHTS", 3.4f, white, MID_);
}

// ---------------------------------------------------------------- a motorbike's: revs in a row of bars, speed in large digits, the gear, how warm its engine is, how far one has gone, what time it is
void bikeComputer(const Slate& s, const Pages& q) {
  const Ink ink(0x11160e), ghost(0x11160e, 0.07f);
  s.fill(0, 0, 110, 52, Ink(0xaebb97)); s.fill(0, 0, 110, 12, Ink(0xb9c6a2, 0.6f));
  // ---- revs: to 12 thousand
  const float rev = q.c.rpm * 12.0f;
  for (int i = 0; i < 24; i++) {
    const float u = (i + 0.5f) / 24, h = 4.5f + 7.5f * u * u;
    const bool on = rev > i * 0.5f + 0.1f;
    s.fill(4 + i * 4.28f, 13.5f - h, 3.1f, h, on ? ink : ghost);
  }
  for (int i = 0; i <= 12; i += 2) s.text(4 + i * 2 * 4.28f + (i == 12 ? -1.0f : 0.6f), 19.2f, std::to_string(i), 3.6f, ink, i == 12 ? RIGHT_ : LEFT_);
  // ---- speed, the gear
  const float mph = std::fabs(dot(q.c.v, q.c.fwd())) * 2.23694f;
  s.seven(64, 42.5f, num(mph), 20, ink, RIGHT_);
  s.text(67, 42.5f, "MPH", 4.4f, ink);
  s.box(85, 22.5f, 20, 20.5f, 0.9f, ink);
  if (q.c.gear > 0) s.seven(95, 40, std::to_string((int)q.c.gear), 15, ink, MID_); else s.text(95, 38.5f, gearName(q.c), 12, ink, MID_);
  s.text(67, 27, "GEAR", 3.8f, ink);
  // ---- the line below
  const std::time_t t = std::time(nullptr);
  std::tm* l = std::localtime(&t);
  const int hour = l ? (l->tm_hour + 11) % 12 + 1 : 12, min = l ? l->tm_min : 0;
  const float f = q.d.temp * 1.8f + 32;
  if (f < 236 || std::fmod(ui.time, 0.5f) < 0.3f) s.text(4, 49.6f, num(f) + "*F", 4.6f, ink);
  char b[24]; std::snprintf(b, sizeof b, "%.1f MI", q.d.trip / 1609.344f);
  s.text(55, 49.6f, b, 4.6f, ink, MID_);
  std::snprintf(b, sizeof b, "%d:%02d", hour, min);
  s.text(106, 49.6f, b, 4.6f, ink, RIGHT_);
}

// ---------------------------------------------------------------- pages
void pageEngine(const Slate& s, const Pages& q) {
  page(s, "ENG");
  const CraftNow& c = q.c;
  const Garage::Dial& d = q.d;
  if (c.kind == CK_JET) {
    // two of them, side by side: revs as an arc, then how hot, how much they drink, how far their nozzles are open, oil
    const float rpm = c.rotor * (66 + 37 * std::max(0.0f, c.gas) * (c.gas > 0 ? 1 : 0)), ab = sat((c.gas - 0.75f) * 4);
    for (int e = 0; e < 2; e++) {
      const float x = e ? 75.0f : 25.0f, r = rpm + (e ? -0.6f : 0.4f) * c.rotor, u = sat(r / 110), from = PI * 0.75f, to = from + PI * 1.25f * u;
      s.ring(x, 31, 15, 0.8f, LIT.fade(0.4f), from, from + PI * 1.25f); s.ring(x, 31, 15, 2.6f, warns(r, 105, 108), from, to);
      s.line(x, 31, x + std::cos(to) * 13, 31 + std::sin(to) * 13, 1.1f, PALE);
      s.text(x + 7, 46, num(r), 6.4f, warns(r, 105, 108), MID_);
    }
    s.text(50, 32, "RPM", 4.6f, PALE, MID_); s.text(50, 39, "%", 4.6f, PALE, MID_);
    struct { const char* n; float v; float red; } R[4] = {{"TEMP", d.heat, 1040}, {"FF", c.rotor * (1400 + 7800 * std::max(0.0f, c.gas) + 21000 * ab), 1e9f}, {"NOZ", c.rotor > 0.3f ? 12 + 10 * (1 - std::max(0.0f, c.gas)) + 66 * ab : 90, 1e9f}, {"OIL", d.oil * 0.9f, 1e9f}};
    for (int i = 0; i < 4; i++) {
      const float y = 59 + i * 9.4f;
      s.text(50, y, R[i].n, 4.6f, PALE, MID_);
      const float v = R[i].v;
      const Ink k = i == 0 ? warns(v, 980, R[i].red) : i == 3 && v < 12 ? RED : LIT;
      s.text(36, y, i == 1 ? num(std::round(v / 100) * 100) : num(v), 5.6f, k, RIGHT_); s.text(64, y, i == 1 ? num(std::round(v * 1.01f / 100) * 100) : num(v * (i == 0 ? 1.004f : 1)), 5.6f, k);
    }
    return;
  }
  // a helicopter's: how hard its blades pull, how fast they go round, what comes out of the turbine, oil, fuel
  strip(s, 8, 23, 11, 57, d.torque / 1.2f, 0.834f, 0.92f, "TRQ", num(d.torque * 100));
  strip(s, 27, 23, 11, 57, c.rotor / 1.1f, 0.95f, 0.99f, "NR", num(c.rotor * 100));
  strip(s, 46, 23, 11, 57, d.heat / 1000, 0.80f, 0.88f, "TOT", num(d.heat));
  strip(s, 65, 23, 11, 57, d.oil / 80, 1.1f, 1.2f, "OIL", num(d.oil));
  { const float v = c.fuel; s.box(84, 23, 11, 57, 0.7f, LIT.fade(0.55f)); s.fill(85.4f, 23 + 1.4f + 54.2f * (1 - v), 8.2f, 54.2f * v, (v < 0.15f ? RED : v < 0.3f ? AMBER : LIT).fade(0.85f)); s.text(89.5f, 20, "FUEL", 5, PALE, MID_); s.text(89.5f, 88.6f, num(v * 403), 5.4f, v < 0.15f ? RED : LIT, MID_); }
  s.text(4, 97.5f, c.rotor < 0.92f && c.rotor > 0.05f ? "ROTOR" : "", 5, AMBER); s.text(96, 97.5f, "LB", 4.4f, PALE, RIGHT_);
}
// what hangs under it, where it hangs
void pageStores(const Slate& s, const Pages& q) {
  const CraftNow& c = q.c;
  const auto& m = c.aim[0];
  const MountDef& g = c.d().mount[0];
  page(s, c.kind == CK_JET ? "PACS" : "WPN");
  const Ink dim = LIT.fade(0.5f);
  auto outline = [&](const std::vector<vec2>& l) { for (float side : {-1.0f, 1.0f}) for (size_t i = 0; i + 1 < l.size(); i++) s.line(50 + side * l[i].x, l[i].y, 50 + side * l[i + 1].x, l[i + 1].y, 0.9f, dim); };
  float gx, gy, rx, ry;
  if (c.kind == CK_JET) { outline({{0, 14}, {3, 24}, {5, 40}, {30, 58}, {30, 63}, {7, 62}, {7, 70}, {17, 78}, {17, 82}, {3, 80}, {0, 80}}); gx = 56; gy = 40; rx = 22; ry = 56; }
  else { outline({{0, 20}, {6, 25}, {8, 36}, {7, 48}, {2.5f, 56}, {2, 80}, {9, 80}, {9, 83}, {0, 83}}); s.line(28, 41, 72, 41, 1.6f, dim); s.ring(50, 41, 31, 0.6f, LIT.fade(0.22f)); gx = 31; gy = 41; rx = 25; ry = 41; }
  // ---- the gun: how hot
  const bool gun = !m.other, blink = std::fmod(ui.time, 0.4f) < 0.25f;
  const Ink gk = m.hot ? (blink ? RED : RED.fade(0.4f)) : gun ? LIT : dim;
  if (c.kind == CK_JET) { s.line(gx, gy - 8, gx, gy + 2, 2.2f, gk); } else for (float side : {-1.0f, 1.0f}) s.line(50 + side * 14, gy - 8, 50 + side * 14, gy + 2, 2.2f, gk);
  // ---- the rockets: each that is still there
  const int left = m.left2, half = g.clip2 / 2;
  for (int side = 0; side < 2; side++) {
    const int n = side ? left / 2 : (left + 1) / 2;
    const float x = 50 + (side ? 1 : -1) * rx;
    for (int i = 0; i < half; i++) { const float u = x + (i % 4 - 1.5f) * 4.2f, v = ry + (i / 4) * 4.4f - 5; if (i < n) s.fill(u - 1.5f, v - 1.5f, 3, 3, m.other ? LIT : dim); else s.box(u - 1.4f, v - 1.4f, 2.8f, 2.8f, 0.5f, LIT.fade(0.3f)); }
  }
  // ---- what his hand is on
  auto mark = [&](float x, bool on, const std::string& t, float fill, Ink k) { if (on) s.box(x, 86, 44, 11, 0.9f, k); s.text(x + 22, 94.2f, t, 5.6f, k, MID_); if (fill >= 0) s.fill(x + 2, 98.2f, 40 * sat(fill), 1.2f, k); };
  mark(4, gun, m.hot ? "GUN HOT" : "GUN", m.heat, m.hot ? RED : m.heat > 0.7f ? AMBER : gun ? LIT : dim);
  mark(52, m.other, left > 0 ? "RKT " + std::to_string(left) : "LOADING", left > 0 ? -1 : m.load2, left > 0 ? m.other ? LIT : dim : AMBER);
}
// which way is up
void pageAttitude(const Slate& s, const Pages& q) {
  const CraftNow& c = q.c;
  s.fill(0, 0, 100, 100, Ink(0x04100a, s.flat ? 0.90f : 1.0f));
  const float pitch = std::asin(clampv(c.fwd().y, -1.0f, 1.0f)) * 180 / PI, roll = std::asin(clampv(c.right().y, -1.0f, 1.0f)) * (c.up().y < 0 ? -1.0f : 1.0f), cr = std::cos(roll), sr = std::sin(roll), K = 1.15f;
  auto at = [&](float x, float y) { return vec2(50 + x * cr + y * sr, 52 - x * sr + y * cr); };
  auto line = [&](float x0, float y0, float x1, float y1, float w, Ink k) { const vec2 a_ = at(x0, y0), b = at(x1, y1); if (std::hypot(a_.x - 50, a_.y - 52) < 40 && std::hypot(b.x - 50, b.y - 52) < 40) s.line(a_.x, a_.y, b.x, b.y, w, k); };
  for (int n = -60; n <= 60; n += 10) { const float y = (pitch - n) * K, w = n == 0 ? 34.0f : n % 20 == 0 ? 13.0f : 7.0f; line(-w, y, w, y, n == 0 ? 1.4f : 0.9f, n == 0 ? PALE : LIT.fade(0.8f)); if (n && n % 20 == 0) { const vec2 e = at(w + 7, y); if (std::hypot(e.x - 50, e.y - 52) < 37) s.text(e.x, e.y + 2.2f, std::to_string(std::abs(n)), 4.4f, LIT.fade(0.8f), MID_); } }
  // (below it: the ground, in fine lines)
  for (int i = 1; i < 7; i++) line(-30 + i * 3.0f, pitch * K + i * 5.0f, 30 - i * 3.0f, pitch * K + i * 5.0f, 0.5f, AMBER.fade(0.35f));
  s.ring(50, 52, 41, 0.9f, LIT.fade(0.5f));
  for (int t : {-60, -45, -30, -20, -10, 0, 10, 20, 30, 45, 60}) { const float a_ = (t - 90) * PI / 180; s.line(50 + std::cos(a_) * 41, 52 + std::sin(a_) * 41, 50 + std::cos(a_) * (t % 30 ? 44 : 47), 52 + std::sin(a_) * (t % 30 ? 44 : 47), 0.9f, LIT.fade(0.7f)); }
  { const float a_ = -PI / 2 - roll; const vec2 o{std::cos(a_), std::sin(a_)}, t{-o.y, o.x}; s.line(50 + o.x * 40, 52 + o.y * 40, 50 + o.x * 34 + t.x * 3, 52 + o.y * 34 + t.y * 3, 1.1f, PALE); s.line(50 + o.x * 40, 52 + o.y * 40, 50 + o.x * 34 - t.x * 3, 52 + o.y * 34 - t.y * 3, 1.1f, PALE); }
  s.line(28, 52, 42, 52, 1.9f, AMBER); s.line(58, 52, 72, 52, 1.9f, AMBER); s.line(42, 52, 42, 55, 1.5f, AMBER); s.line(58, 52, 58, 55, 1.5f, AMBER); s.dot(50, 52, 1.3f, AMBER);
  s.text(3, 8, num(length(c.v) * 1.94384f), 5.6f, LIT); s.text(97, 8, num(std::max(0.0f, q.high) * 3.28084f), 5.6f, LIT, RIGHT_); s.text(50, 99, digits((int)std::lround(turned(c)) % 360, 3), 5.6f, LIT, MID_);
}
// the land round it, ahead is up: the places that are fought for, whoever of ours is about in a vehicle
void pageMap(const Slate& s, const Pages& q) {
  page(s, "TSD");
  const CraftNow& c = q.c;
  const float a = c.yaw(), cs = std::cos(a), sn = std::sin(a), reach = 420;                            // m to its edge
  auto on = [&](vec3 w, float& x, float& y) { const float dx = w.x - c.p.x, dz = w.z - c.p.z; x = 50 + (dx * cs - dz * sn) / reach * 42; y = 62 + (dx * sn + dz * cs) / reach * 42; return x > 5 && x < 95 && y > 12 && y < 95; };
  s.ring(50, 62, 21, 0.6f, LIT.fade(0.35f)); s.ring(50, 62, 42, 0.6f, LIT.fade(0.35f), PI * 1.06f, PI * 1.94f);
  const float h = turned(c);
  for (int i = 0; i < 12; i++) { const float t = (i * 30 - h) * PI / 180 - PI / 2, r = i % 3 ? 39.5f : 37; if (std::sin(t) > 0.45f) continue; s.line(50 + std::cos(t) * r, 62 + std::sin(t) * r, 50 + std::cos(t) * 42, 62 + std::sin(t) * 42, 0.9f, LIT.fade(0.7f)); if (i % 3 == 0) s.text(50 + std::cos(t) * 32, 62 + std::sin(t) * 32 + 2.2f, std::string(1, "NESW"[i / 3]), 4.8f, PALE, MID_); }
  for (size_t i = 0; i < q.p.fronts.size(); i++) {
    const FrontNow& f = q.p.fronts[i];
    float x, y;
    if (!on(f.at, x, y)) continue;
    const Ink k = f.owner < 0 ? PALE : f.owner == q.p.mine.team ? Ink(0x58b4ff) : RED;
    s.box(x - 4, y - 4, 8, 8, 0.9f, k); s.text(x, y + 2.3f, f.letter, 4.6f, k, MID_);
    if ((int)i == q.p.order) s.line(50, 62, x, y, 0.5f, LIT.fade(0.45f));
  }
  for (auto& o : garage.now) if (&o != &c && o.live() && o.team == c.team && o.crew()) { float x, y; if (on(o.p, x, y)) s.dot(x, y, 1.5f, Ink(0x58b4ff)); }
  s.line(50, 56, 50, 68, 1.3f, PALE); s.line(44, 62, 56, 62, 1.3f, PALE); s.line(47, 67.5f, 53, 67.5f, 1.1f, PALE);
  s.text(96, 97, digits((int)std::lround(h) % 360, 3), 5.4f, LIT, RIGHT_); s.text(4, 97, "0.4 KM", 4.6f, LIT.fade(0.7f));
}
// a tank's gunner: which way its turret lies over the hull, what is in the gun
void pageTurret(const Slate& s, const Pages& q) {
  page(s, "GUN");
  const CraftNow& c = q.c;
  const auto& m = c.aim[0];
  const float X = 50, Y = 45, look = stage.me.yaw, hull = look - c.yaw(), gun = look - (c.yaw() + c.aim[0].yaw);                            // (up: where he looks)
  s.ring(X, Y, 31, 0.7f, LIT.fade(0.45f));
  for (int i = 0; i < 24; i++) { const float t = i * TAU / 24 + hull - PI / 2, r = i % 6 ? 33.0f : 35.5f; s.line(X + std::cos(t) * 31, Y + std::sin(t) * 31, X + std::cos(t) * r, Y + std::sin(t) * r, 0.8f, LIT.fade(i % 6 ? 0.45f : 0.8f)); }
  auto body = [&](float t, std::initializer_list<vec2> l, float w, Ink k) { const float cs = std::cos(t), sn = std::sin(t); const vec2* was = nullptr; static vec2 o[2]; int n = 0; for (auto& v : l) { const vec2 e{X + v.x * cs - v.y * sn, Y + v.x * sn + v.y * cs}; if (was) s.line(was->x, was->y, e.x, e.y, w, k); o[n & 1] = e; was = &o[n & 1]; n++; } };
  body(hull, {{-9, -17}, {9, -17}, {9, 17}, {-9, 17}, {-9, -17}}, 1.0f, LIT.fade(0.55f)); body(hull, {{-5.6f, -17}, {-5.6f, 17}}, 0.6f, LIT.fade(0.35f)); body(hull, {{5.6f, -17}, {5.6f, 17}}, 0.6f, LIT.fade(0.35f)); body(hull, {{-4, -13}, {0, -16}, {4, -13}}, 0.8f, LIT.fade(0.55f));
  body(gun, {{-6.5f, -4}, {-4, -8}, {4, -8}, {6.5f, -4}, {6.5f, 9}, {-6.5f, 9}, {-6.5f, -4}}, 1.2f, PALE); body(gun, {{0, -8}, {0, -29}}, 1.8f, PALE);
  const float rel = std::remainder(-c.aim[0].yaw, TAU) * 180 / PI;
  s.text(4, 16, num(std::fabs(rel)) + "*" + (std::fabs(rel) < 1 ? "" : rel > 0 ? " R" : " L"), 5, LIT); s.text(96, 16, "HDG " + digits((int)std::lround(turned(c)) % 360, 3), 4.6f, LIT, RIGHT_);
  const bool ready = m.left > 0, blink = std::fmod(ui.time, 0.5f) < 0.3f;
  const Ink k = ready ? LIT : AMBER;
  s.box(4, 84, 44, 12.5f, m.other ? 0.5f : 1.1f, m.other ? LIT.fade(0.4f) : k); s.text(26, 92.8f, ready ? "HEAT" : "LOADING", 5.6f, m.other ? k.fade(0.6f) : k, MID_); if (!ready) s.fill(5, 94.4f, 42 * sat(m.load), 1.6f, AMBER);
  s.box(52, 84, 44, 12.5f, m.other ? 1.1f : 0.5f, m.other ? (m.hot ? RED : LIT) : LIT.fade(0.4f)); s.text(74, 92.8f, m.hot ? "COAX HOT" : "COAX", 5.4f, m.hot ? (blink ? RED : RED.fade(0.4f)) : m.other ? LIT : LIT.fade(0.6f), MID_); if (m.heat > 0.02f) s.fill(53, 94.4f, 42 * sat(m.heat), 1.6f, m.heat > 0.7f ? AMBER : LIT);
}
// ...and its driver: how fast, which gear, how its turbine does
void pageDrive(const Slate& s, const Pages& q) {
  page(s, "DRIVER");
  const CraftNow& c = q.c;
  const Garage::Dial& d = q.d;
  const float mph = std::fabs(dot(c.v, c.fwd())) * 2.23694f, rpm = c.rpm * 3000;
  s.ring(36, 41, 26, 0.8f, LIT.fade(0.4f), PI * 0.75f, PI * 2.25f); s.ring(36, 41, 26, 3, LIT, PI * 0.75f, PI * (0.75f + 1.5f * sat(mph / 45)));
  for (int v = 0; v <= 40; v += 10) { const float t = PI * (0.75f + 1.5f * v / 45); s.line(36 + std::cos(t) * 23, 41 + std::sin(t) * 23, 36 + std::cos(t) * 20, 41 + std::sin(t) * 20, 0.9f, PALE); s.text(36 + std::cos(t) * 15.5f, 41 + std::sin(t) * 15.5f + 1.8f, std::to_string(v), 3.8f, PALE.fade(0.8f), MID_); }
  s.seven(36, 47.5f, num(mph), 11, PALE, MID_); s.text(36, 57, "MPH", 4.6f, LIT, MID_);
  s.box(71, 18, 24, 24, 0.9f, LIT); s.text(83, 36.5f, gearName(c), 13, PALE, MID_); s.text(83, 50, "GEAR", 4.6f, LIT, MID_);
  if (c.brake) s.text(83, 59, "BRAKE", 5, AMBER, MID_);
  auto row = [&](float y, const char* n, float v, const std::string& t, Ink k) { s.text(4, y + 4.4f, n, 4.6f, PALE); s.box(23, y, 50, 5, 0.6f, LIT.fade(0.5f)); s.fill(23.8f, y + 0.9f, 48.4f * sat(v), 3.2f, k); s.text(96, y + 4.6f, t, 4.8f, k, RIGHT_); };
  row(68, "RPM", rpm / 3200, num(std::round(rpm / 10) * 10), LIT); const float f = d.temp * 1.8f + 32; row(78, "TEMP", (f - 60) / 220, num(f) + "*", warns(f, 228, 245)); row(88, "FUEL", c.fuel, num(c.fuel * 505) + " G", c.fuel < 0.12f ? RED : c.fuel < 0.25f ? AMBER : LIT);
}

// ---------------------------------------------------------------- on the glass before whoever sits at the stick, at the bars
void cockpit(const Pages& q) {
  const CraftNow& c = q.c;
  Slate s;
  auto pane = [&](vec3 mid, vec3 right, vec3 up, float w, float h, float units) { const float u = w / units; return Slate::onto(c.at(mid), rotate(c.q, right) * u, rotate(c.q, up) * u, units, units * h / w, s); };
  const vec3 X{1, 0, 0};
  if (c.kind == CK_BIKE) {
    // (it goes round with the bars)
    const quat t = axisAngle(normalize(c.d().steerUp), c.steer);
    const vec3 at = c.d().steerAt + rotate(t, BIKE_LCD + BIKE_LCD_UP * 0.004f - c.d().steerAt);
    if (pane(at, rotate(t, X), rotate(t, BIKE_LCD_UP), 0.110f, 0.052f, 110)) bikeComputer(s, q);
    ui.lies({});
    return;
  }
  // round dials: a needle each, from seven o'clock round to five
  auto needle = [&](vec3 mid, vec3 up, float r, float v) { if (!pane(mid, X, up, 2 * r, 2 * r, 100)) return; const float t = PI * (0.75f + 1.5f * sat(v)); s.line(50 - std::cos(t) * 9, 50 - std::sin(t) * 9, 50 + std::cos(t) * 38, 50 + std::sin(t) * 38, 5, Ink(0xf2ead2)); s.dot(50, 50, 8, Ink(0x55554c)); };
  const float kt = length(c.v) * 1.94384f, ft = c.p.y * 3.28084f;
  if (c.kind == CK_JET) {
    const vec3 Y{0, 1, 0};
    const float z = -4.05f + 0.007f;
    if (pane({-0.205f, 1.62f, z}, X, Y, 0.160f, 0.160f, 100)) pageEngine(s, q);
    if (pane({0, 1.62f, z}, X, Y, 0.146f, 0.146f, 100)) pageAttitude(s, q);
    if (pane({0.205f, 1.62f, z}, X, Y, 0.160f, 0.160f, 100)) pageMap(s, q);
    const float V[6] = {kt / 400, length(c.v) / 340, 0.5f + 0.5f * clampv(c.v.y * 196.85f / 12000, -1.0f, 1.0f), std::fmod(std::max(0.0f, ft), 1000.0f) / 1000, clampv((q.d.g + 2) / 12, 0.0f, 1.0f), c.fuel};
    for (int i = 0; i < 6; i++) needle({-0.27f + 0.108f * i, 1.430f, z}, Y, 0.027f, V[i]);
  } else if (c.kind == CK_WASP) {
    const vec3 U = normalize(vec3(0, 1, -0.05f)), N = normalize(cross(X, U)), O = vec3(0, 1.00f, -1.664f) + N * 0.008f;
    for (int i = 0; i < 2; i++) {
      // (the glass is a little wider than the page on it)
      const vec3 at = O + X * (i ? 0.093f : -0.093f) + U * 0.075f;
      if (!pane(at, X, U, 0.153f, 0.125f, 153)) continue;
      s.fill(0, 0, 153, 125, Ink(0x020806));
      for (int k = 0; k < 10; k++) s.fill(k % 2 ? 143 : 4, 16 + 22.0f * (k / 2), 6, 2.2f, LIT.fade(0.55f));
      if (pane(at, X, U, 0.122f, 0.122f, 100)) { if (i) pageEngine(s, q); else pageMap(s, q); }
    }
    const float V[6] = {kt / 160, 0.5f + 0.5f * clampv(c.v.y * 196.85f / 3000, -1.0f, 1.0f), std::fmod(std::max(0.0f, ft), 1000.0f) / 1000, q.d.torque / 1.2f, c.rotor / 1.15f, c.fuel};
    for (int i = 0; i < 6; i++) needle(O + X * (-0.15f + 0.06f * i) - U * 0.055f, U, 0.0185f, V[i]);
  }
  ui.lies({});
}

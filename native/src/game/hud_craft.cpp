// What whoever drives, flies or fires out of a vehicle has before him, each after its real one: a jet's head-up display, what an attack helicopter's pilot has before his
// eye, the sight of a tank's gunner; in the corner its instruments (hud_dials.cpp), how whole it is, who sits where; and what says that one could get in.
#include "dials.h"
#include "settings.h"

static const Ink WHITE{1, 1, 1, 1};
static void stroke(float x0, float y0, float x1, float y1, float w, Ink c) { ui.line(x0 + 0.7f, y0 + 0.7f, x1 + 0.7f, y1 + 0.7f, w, Ink(0, 0, 0, 0.32f * c.a)); ui.line(x0, y0, x1, y1, w, c); }
static void hoop(float x, float y, float r, float w, Ink c, float from = 0, float to = TAU) { ui.ring(x + 0.7f, y + 0.7f, r, w, Ink(0, 0, 0, 0.32f * c.a), from, to); ui.ring(x, y, r, w, c, from, to); }
static void frame(Box b, float w, Ink c) { ui.panel({b.x + 0.7f, b.y + 0.7f, b.w, b.h}, {Ink(0, 0, 0, 0.26f * c.a), Ink(0, 0, 0, 0.26f * c.a), 0, w, Ink(0, 0, 0, 0.32f * c.a)}); ui.panel(b, {Ink(0, 0, 0, 0), Ink(0, 0, 0, 0), 0, w, c}); }
static float turned(const CraftNow& c) { return std::fmod(-c.yaw() * 180 / PI + 720, 360.0f); }
static bool winks(float every = 0.6f) { return std::fmod(ui.time, every) < every * 0.62f; }
// a scale that runs past a mark at the top: where it points to, a tick every five degrees, a number every ten (so many dots a degree, half as wide as that); where our squad is to go
static void compass(Play& p, const CraftNow& c, float X, float y, float K, float half, Ink g, bool letters) {
  const float h = turned(c);
  for (int n = (int)std::ceil((h - half / K) / 5) * 5; n <= h + half / K; n += 5) {
    const float x = X + (n - h) * K, k = smooth(half, half * 0.82f, std::fabs(x - X));
    if (k < 0.02f) continue;
    const int q = ((n % 360) + 360) % 360;
    stroke(x, y, x, y - (n % 10 == 0 ? 9.0f : 5.0f), 1.5f, g.fade(k));
    if (letters && q % 90 == 0) dots(x, y - 13, std::string(1, "NESW"[q / 90]), 10, Ink(0xf2fff8, g.a * k), MID_);
    else if (q % (letters ? 30 : 10) == 0) dots(x, y - 13, letters ? std::to_string(q / 10) : digits(q / 10, 2), 9, g.fade(k), MID_);
  }
  stroke(X - 5, y + 9, X, y + 3, 1.6f, g); stroke(X, y + 3, X + 5, y + 9, 1.6f, g);
  if (p.order >= 0 && p.order < (int)p.fronts.size()) {
    const vec3 d = p.fronts[(size_t)p.order].at - c.p;
    const float to = std::atan2(d.x, -d.z) * 180 / PI, off = std::remainder(to - h, 360.0f), x = X + clampv(off * K, -half, half);
    for (int i = 0; i < 4; i++) { const float a = i * PI / 2, b = a + PI / 2; stroke(x + std::cos(a) * 4, y + 6 + std::sin(a) * 4, x + std::cos(b) * 4, y + 6 + std::sin(b) * 4, 1.4f, Ink(0xffc24d, g.a)); }
  }
}
// what ails it, what he had better do now
static void alarms(Play& p, const CraftNow& c, const Garage::Dial& d, float high, float y) {
  const float X = ui.W / 2;
  const bool falls = c.v.y < -8 && high < -c.v.y * 2.4f;
  const char* t = nullptr;
  Ink k(0xff4a34);
  if (falls) t = "PULL UP"; else if (c.hp < 0.2f) t = "ENGINE FIRE"; else if (c.fuel <= 0) t = "FUEL OUT"; else if (c.hp < 0.3f) t = "DAMAGE"; else if (c.kind == CK_WASP && c.rotor > 0.4f && c.rotor < 0.9f && high > 3) t = "LOW ROTOR"; else if (c.fuel < 0.15f) t = c.kind == CK_JET ? "BINGO FUEL" : "FUEL LOW", k = Ink(0xffc24d);
  if (t && winks()) dots(X, y, t, 15, k, MID_);
  (void)p; (void)d;
}

// ---------------------------------------------------------------- a jet's head-up display, as in an F-15E: knots to the left, feet to the right, the way it points over them, a ladder that lies on the real horizon, the mark of where it goes
static void eagle(Play& p, const CraftNow& c, const Garage::Dial& d, float high) {
  const float X = ui.W / 2, Y = ui.H / 2, a = 0.95f;
  const Ink G = LIT.fade(a);
  const vec3 f = c.fwd();
  const float v = length(c.v), roll = std::asin(clampv(c.right().y, -1.0f, 1.0f)) * (c.up().y < 0 ? -1.0f : 1.0f);
  // (from his seat it is seen through the glass: not on what is round him)
  if (!stage.outside) ui.lies({0, 0, 1 / 2.6f, 0.02f});
  compass(p, c, X, Y - 232, 6.0f, 104, G, false);
  // ---- where it goes, where its nose points
  const vec3 goes = v > 9 ? c.v / v : f;
  float gx = X, gy = Y, nx = X, ny = Y;
  const bool seesGo = faraway(goes, gx, gy), seesNose = faraway(f, nx, ny);
  { const float l = std::hypot(gx - X, gy - Y); if (l > 230) gx = X + (gx - X) * 230 / l, gy = Y + (gy - Y) * 230 / l; }
  if (seesGo && v > 9) { hoop(gx, gy, 6, 1.6f, G); stroke(gx - 17, gy, gx - 6, gy, 1.6f, G); stroke(gx + 6, gy, gx + 17, gy, 1.6f, G); stroke(gx, gy - 13, gx, gy - 6, 1.6f, G); }
  if (seesNose && std::hypot(nx - X, ny - Y) < 250) { const float l[7][2] = {{-15, 0}, {-7, 0}, {-3.5f, 6}, {0, 0}, {3.5f, 6}, {7, 0}, {15, 0}}; for (int i = 0; i < 6; i++) stroke(nx + l[i][0], ny + l[i][1], nx + l[i + 1][0], ny + l[i + 1][1], 1.6f, G); }
  // ---- the ladder: what stands on a line is just so far over or under us
  const vec3 cf = rotate(stage.cam.rot, {0, 0, -1});
  const float az = std::atan2(-goes.x, -goes.z), el = std::asin(clampv(cf.y, -1.0f, 1.0f)) * 180 / PI;
  for (int n = (int)std::ceil((el - 16) / 5) * 5; n <= el + 16; n += 5) {
    if (n < -85 || n > 85) continue;
    const float e = n * PI / 180, wide = 1 / std::max(0.25f, std::cos(e)), in = (n ? 2.3f : 1.7f) * wide * PI / 180, out = (n ? 5.4f : 10.5f) * wide * PI / 180;
    for (float s : {-1.0f, 1.0f}) {
      float x0, y0, x1, y1;
      if (!faraway(lookDir(az - s * in, e), x0, y0) || !faraway(lookDir(az - s * out, e), x1, y1)) continue;
      const float l = std::hypot((x0 + x1) / 2 - X, (y0 + y1) / 2 - Y), k = smooth(215, 175, l);
      if (k < 0.02f) continue;
      const Ink q = LIT.fade(a * k);
      if (n >= 0) stroke(x0, y0, x1, y1, n ? 1.6f : 1.8f, q); else for (int i = 0; i < 3; i++) { const float u = i / 3.0f, w = u + 0.20f; stroke(mixf(x0, x1, u), mixf(y0, y1, u), mixf(x0, x1, w), mixf(y0, y1, w), 1.6f, q); }
      if (!n) continue;
      const float tl = std::max(1e-3f, std::hypot(x1 - x0, y1 - y0)), tx = (x1 - x0) / tl * s, ty = (y1 - y0) / tl * s, up = n > 0 ? 7.0f : -7.0f;
      stroke(x1, y1, x1 - ty * up, y1 + tx * up, 1.6f, q);
      dots(x1 + s * 5, y1 + 4.5f, std::to_string(std::abs(n)), 9, q, s < 0 ? RIGHT_ : LEFT_);
    }
  }
  // ---- how it banks
  const float R = 212, cy = Y + 22;
  for (int t : {-45, -30, -20, -10, 0, 10, 20, 30, 45}) { const float q = t * PI / 180, l = t % 30 == 0 || t == 45 || t == -45 ? 10.0f : 6.0f; stroke(X + std::sin(q) * R, cy + std::cos(q) * R, X + std::sin(q) * (R + l), cy + std::cos(q) * (R + l), 1.5f, LIT.fade(a * 0.85f)); }
  { const float q = clampv(-roll, -0.87f, 0.87f), x = X + std::sin(q) * (R - 2), y = cy + std::cos(q) * (R - 2); const vec2 o{std::sin(q), std::cos(q)}, t{o.y, -o.x}; for (float s : {-1.0f, 1.0f}) stroke(x, y, x - o.x * 8 + t.x * 5 * s, y - o.y * 8 + t.y * 5 * s, 1.6f, G); stroke(x - o.x * 8 + t.x * 5, y - o.y * 8 + t.y * 5, x - o.x * 8 - t.x * 5, y - o.y * 8 - t.y * 5, 1.6f, G); }
  ui.lies({});
  // ---- knots, feet; what weighs on him, how high over the ground
  const float lx = X - 318, rx = X + 318;
  auto num = [](float q) { return std::to_string((int)std::lround(q)); };
  auto one = [](const char* n, float q, int k) { char b[32]; std::snprintf(b, sizeof b, "%s %.*f", n, k, q); return std::string(b); };
  { const Box b{lx - 6, Y - 14, 68, 27}; frame(b, 1.5f, G); dots(b.x + 60, b.y + 19.5f, num(v * 1.94384f), 12, G, RIGHT_); }
  { const Box b{rx - 76, Y - 14, 82, 27}; frame(b, 1.5f, G); dots(b.x + 74, b.y + 19.5f, num(std::max(0.0f, c.p.y) * 3.28084f), 12, G, RIGHT_); }
  dots(rx, Y + 32, "R " + digits((int)std::lround(std::max(0.0f, high) * 3.28084f), 4), 10.5f, G, RIGHT_);
  dots(lx, Y + 58, one("@", d.aoa * 180 / PI, 1), 10.5f, G); dots(lx, Y + 76, one("M", v / 340.3f, 2), 10.5f, G); dots(lx, Y + 94, one("G", d.g, 1), 10.5f, std::fabs(d.g) > 7.5f ? Ink(0xffc24d, a) : G);
  const float thr = c.rotor * (66 + 37 * std::max(0.0f, c.gas));
  dots(rx, Y + 58, c.gas > 0.96f ? "AB" : "THR " + num(thr) + "%", 10.5f, G, RIGHT_); dots(rx, Y + 76, one("FUEL", c.fuel * 13.5f, 1), 10.5f, c.fuel < 0.15f ? Ink(0xffc24d, a) : G, RIGHT_);
  if (v < 34 && high < 11) dots(rx, Y + 94, "GEAR DN", 10.5f, G, RIGHT_); else if (v < 30) dots(rx, Y + 94, "HOVER", 10.5f, G, RIGHT_);
  // ---- what his hand is on
  const auto& m = c.aim[0];
  { const std::string t = m.other ? m.left2 > 0 ? "RKT " + std::to_string((int)m.left2) : "LOADING" : m.hot ? "GUN HOT" : "GUN"; const Ink k = m.other ? m.left2 > 0 ? G : Ink(0xffc24d, a) : m.hot ? Ink(0xff5a40, winks(0.4f) ? a : 0.4f) : G; const Box b{lx - 6, Y + 108, 100, 24}; frame(b, 1.4f, k); dots(b.x + 50, b.y + 16.8f, t, 10.5f, k, MID_); const float u = m.other ? m.left2 > 0 ? 0 : m.load2 : m.heat; if (u > 0.01f) ui.rect({b.x, b.y + 27, b.w * sat(u), 2.6f}, m.other || u > 0.7f ? Ink(0xffc24d, a) : G); }
  // ---- the sight: a ring of fifty thousandths with a dot, round it how far off that is; it stands where its rounds go. Out of reach of its nose: crossed out
  const vec3 look = lookDir(stage.me.yaw, stage.me.pitch);
  const bool reach = dot(look, f) > std::cos(0.155f);
  const Ink w(0xf2fff8, 0.96f);
  if (!m.other) {
    hoop(X, Y, 25, 1.5f, reach ? w : w.fade(0.35f));
    for (int i = 0; i < 4; i++) { const float t = i * PI / 2; stroke(X + std::cos(t) * 25, Y + std::sin(t) * 25, X + std::cos(t) * 31, Y + std::sin(t) * 31, 1.5f, reach ? w : w.fade(0.35f)); }
    const float u = sat(p.aimFar / 1000);
    if (reach && u < 0.999f) { hoop(X, Y, 22, 2.6f, G, 0, TAU * u); const float t = -PI / 2 + TAU * u; stroke(X + std::cos(t) * 22, Y + std::sin(t) * 22, X + std::cos(t) * 15, Y + std::sin(t) * 15, 1.8f, G); }
  } else {
    // (rockets: a line from where it goes down to where they strike)
    hoop(X, Y, 9, 1.5f, reach ? w : w.fade(0.35f));
    if (seesGo && v > 30) { const float l = std::hypot(gx - X, gy - Y); if (l > 22) stroke(gx + (X - gx) * 7 / l, gy + (Y - gy) * 7 / l, X + (gx - X) * 11 / l, Y + (gy - Y) * 11 / l, 1.4f, G); }
    for (float s : {-1.0f, 1.0f}) stroke(X + s * 9, Y, X + s * 16, Y, 1.5f, w);
  }
  ui.ring(X + 0.7f, Y + 0.7f, 2, 2, Ink(0, 0, 0, 0.4f)); ui.ring(X, Y, 2, 2, w);
  if (!reach) { stroke(X - 9, Y - 9, X + 9, Y + 9, 1.6f, Ink(0xffc24d, a)); stroke(X - 9, Y + 9, X + 9, Y - 9, 1.6f, Ink(0xffc24d, a)); }
  if (p.aimFar < 1150) dots(X, Y + 47, num(p.aimFar) + " m", 9, reach ? G : G.fade(0.5f), MID_);
  // ---- what its radar holds: a box round it, how far off that is, how fast they come together; not in sight: a line that way
  if (p.radar >= 0 && p.radar < (int)garage.now.size()) {
    const CraftNow& o = garage.now[(size_t)p.radar];
    const vec3 to = o.p - stage.cam.eye, way = normalize(to);
    float x, y;
    const bool on = faraway(way, x, y) && x > X - 420 && x < X + 420 && y > 90 && y < ui.H - 110;
    const Ink k(0xffc24d, a);
    if (on) { frame({x - 15, y - 15, 30, 30}, 1.6f, k); dots(x + 20, y - 4, num(dist(o.p, c.p)) + " m", 9, k); const float vc = -dot(o.v - c.v, normalize(o.p - c.p)) * 1.94384f; dots(x + 20, y + 9, "VC " + num(vc), 9, k); }
    else { const vec3 l = rotate(conj(stage.cam.rot), way); const float n = std::max(1e-3f, std::hypot(l.x, l.y)); stroke(X + l.x / n * 42, Y - l.y / n * 42, X + l.x / n * 74, Y - l.y / n * 74, 1.8f, k); dots(X + l.x / n * 92, Y - l.y / n * 92 + 4, num(std::acos(clampv(-l.z, -1.0f, 1.0f)) * 180 / PI), 9, k, MID_); }
  }
  if (c.v.y < -8 && high < -c.v.y * 2.4f && winks()) for (float s : {-1.0f, 1.0f}) stroke(X - 120, Y + s * 90, X + 120, Y - s * 90, 3.4f, Ink(0xff4a34, 0.9f));
  alarms(p, c, d, high, Y + 170);
}

// ---------------------------------------------------------------- what a helicopter's pilot has before his eye: the ladder on the real horizon, how far it leans, speed, tilt, height with the rate it climbs at; to the left how hard its blades pull
static void hunter(Play& p, const CraftNow& c, const Garage::Dial& d, float high) {
  const float X = ui.W / 2, Y = ui.H / 2, a = 0.93f;
  const Ink G = LIT.fade(a);
  const vec3 f = c.fwd(), r = c.right();
  const float pitch = std::asin(clampv(f.y, -1.0f, 1.0f)) * 180 / PI, roll = std::asin(clampv(r.y, -1.0f, 1.0f)) * (c.up().y < 0 ? -1.0f : 1.0f);
  // ---- how high what one sees lies: a line every five degrees at either side
  const vec3 cf = rotate(stage.cam.rot, {0, 0, -1});
  const float az = std::atan2(-cf.x, -cf.z), el = std::asin(clampv(cf.y, -1.0f, 1.0f)) * 180 / PI;
  for (int n = (int)std::ceil((el - 16) / 5) * 5; n <= el + 16; n += 5) {
    if (n < -85 || n > 85) continue;
    const float e = n * PI / 180;
    float mx, my, tx, ty;
    if (!faraway(lookDir(az, e), mx, my) || !faraway(lookDir(az - 0.02f, e), tx, ty)) continue;
    const float l = std::max(1e-3f, std::hypot(tx - mx, ty - my)), cx = (tx - mx) / l, sx = (ty - my) / l, k = a * (my < Y ? smooth(208, 150, Y - my) : smooth(104, 84, my - Y));
    if (k < 0.02f) continue;
    const Ink ink = LIT.fade(k);
    const float tick = n > 0 ? -12.0f : 12.0f;
    for (float s : {-1.0f, 1.0f}) {
      const vec2 A{mx + cx * s * 152, my + sx * s * 152}, B{mx + cx * s * 232, my + sx * s * 232};
      if (n) stroke(A.x, A.y, B.x, B.y, 1.7f, ink); else stroke(mx + cx * s * 118, my + sx * s * 118, B.x, B.y, 1.9f, Ink(0xd8ffe9, k));
      stroke(B.x, B.y, B.x - sx * tick, B.y + cx * tick, 1.7f, ink);
      dots(B.x + cx * s * 7, B.y + sx * s * 7 + 5, std::to_string(n), 9.8f, ink, s < 0 ? RIGHT_ : LEFT_);
    }
  }
  for (float s : {-1.0f, 1.0f}) { stroke(X + s * 96, Y, X + s * 169, Y, 1.7f, G); stroke(X + s * 185, Y - 5, X + s * 178, Y, 1.7f, G); stroke(X + s * 178, Y, X + s * 185, Y + 5, 1.7f, G); }
  // ---- how far it leans: an arc of ticks over it all; under it, where it points
  const float ay = Y - 200;
  for (int i = 0; i <= 20; i++) { const float t = (25 + i * 6.5f) * PI / 180, in = i % 5 ? 79.0f : 72.0f; stroke(X + std::cos(t) * in, ay - std::sin(t) * in, X + std::cos(t) * 90, ay - std::sin(t) * 90, 1.5f, Ink(0xd8ffe9, a * 0.9f)); }
  { const float t = PI / 2 + clampv(roll, -1.12f, 1.12f), cx = X + std::cos(t) * 66, cy = ay - std::sin(t) * 66; const vec2 o{std::cos(t), -std::sin(t)}, s{-o.y, o.x}; for (float g : {-1.0f, 1.0f}) stroke(cx, cy, cx - o.x * 6 + s.x * 5 * g, cy - o.y * 6 + s.y * 5 * g, 1.7f, G); }
  compass(p, c, X, ay + 6, 1.55f, 84, G, true);
  // ---- how fast (knots), how far its nose is down
  auto box = [&](float x, const char* t, const std::string& v) { dots(X + x, Y + 111, t, 11, G, MID_); const Box b{X + x - 33, Y + 117, 66, 27}; frame(b, 1.5f, G); dots(X + x, b.y + 18.5f, v, 11, G, MID_); };
  box(-273, "SPD", digits((int)std::lround(length(c.v) * 1.94384f), 3)); box(273, "TILT", std::to_string((int)std::lround(pitch)) + "*");
  // ---- how high: a tape that runs past the arrow; beside it how fast it goes up or down (a mark at 500 and at 1000 feet a minute)
  const float tx = X + 352;
  for (int n = (int)std::floor((high - 72) / 10) * 10; n <= high + 74; n += 10) {
    const float y = (high - n) * 2.5f, k = a * smooth(184, 150, std::fabs(y));
    if (k < 0.02f) continue;
    ui.rect({tx + 0.7f, Y + y - 0.4f, 13, 2.2f}, Ink(0, 0, 0, 0.32f * k)); ui.rect({tx, Y + y - 1.1f, 13, 2.2f}, Ink(0xf2fff8, k));
    if (std::fabs(y) > 15) dots(tx + 19, Y + y + 4.4f, std::to_string(n), 8.8f, LIT.fade(k));
  }
  for (int i = 0; i < 5; i++) { const float u = (i + 0.5f) / 5; ui.rect({tx + 19 + 8 * u, Y - 6.5f * u, 1.75f, 13 * u}, G); }
  const Box hb{tx + 35, Y - 13.5f, 66, 27};
  frame(hb, 1.5f, G); dots(hb.x + 33, hb.y + 18.5f, digits((int)std::lround(std::max(0.0f, high)), 3), 11, G, MID_); dots(hb.x + 72, hb.y + 18.5f, "m", 11, G);
  for (int i = -2; i <= 2; i++) stroke(tx - 15, Y - i * 32.0f, tx - (i % 2 ? 11.0f : 8.0f), Y - i * 32.0f, 1.5f, LIT.fade(a * 0.8f));
  { const float y = Y - clampv(c.v.y / 5.08f, -1.25f, 1.25f) * 64; for (float s : {-1.0f, 1.0f}) stroke(tx - 18, y, tx - 27, y + s * 5, 1.7f, G); stroke(tx - 27, y - 5, tx - 27, y + 5, 1.7f, G); }
  // ---- how hard its blades pull
  const float qx = X - 352, q0 = Y + 62, q1 = Y - 118, tq = d.torque;
  for (int i = 0; i <= 12; i++) { const float y = mixf(q0, q1, i / 12.0f); const Ink k = i == 10 ? Ink(0xff5a40, a) : Ink(0xf2fff8, a * 0.9f); stroke(qx, y, qx - (i % 2 ? 6.0f : i == 10 ? 16.0f : 11.0f), y, 1.5f, k); if (i % 4 == 0) dots(qx - 17, y + 4.4f, std::to_string(i * 10), 8.8f, LIT.fade(a), RIGHT_); }
  { const float y = mixf(q0, q1, sat(tq / 1.2f)); const Ink k = tq > 1 ? Ink(0xff5a40, winks(0.4f) ? a : 0.4f) : G; for (float s : {-1.0f, 1.0f}) stroke(qx + 4, y, qx + 13, y + s * 5, 1.7f, k); stroke(qx + 13, y - 5, qx + 13, y + 5, 1.7f, k); dots(qx - 5, q1 - 14, "TRQ", 9.8f, G, MID_); dots(qx - 5, q0 + 22, std::to_string((int)std::lround(tq * 100)) + "%", 10.5f, k, MID_); }
  // ---- slow: which way it drifts, from above, to sixty knots
  const float v = std::hypot(c.v.x, c.v.z), k = smooth(33, 27, v) * smooth(0.4f, 1.2f, v) * smooth(0.5f, 1.5f, high);
  if (k > 0.02f) {
    const vec3 hF = normalize(vec3(f.x, 0, f.z)), hR{-hF.z, 0, hF.x};
    const float s = 78 / 30.9f, x = X + dot(c.v, hR) * s, y = Y - dot(c.v, hF) * s, ax = x + clampv(dot(d.pull, hR) * 5, -40.0f, 40.0f), ay_ = y - clampv(dot(d.pull, hF) * 5, -40.0f, 40.0f), l = std::hypot(x - X, y - Y);
    if (l > 15) stroke(X + (x - X) * 14 / l, Y + (y - Y) * 14 / l, x, y, 1.6f, LIT.fade(a * k));
    hoop(ax, ay_, 4, 1.4f, LIT.fade(a * k));
  }
  // ---- does it slide: the ball between its two lines
  const float by = Y + 186;
  stroke(X - 46, by, X + 46, by, 1.3f, LIT.fade(a * 0.5f)); for (float s : {-1.0f, 1.0f}) stroke(X + s * 9, by - 8, X + s * 9, by + 8, 1.6f, G);
  hoop(X - clampv(d.slip * 130, -44.0f, 44.0f), by, 6, 2.2f, Ink(0xf2fff8, a));
  // ---- its two weapons: the one his hand is on in a frame
  const auto& m = c.aim[0];
  const float wy = Y + 152;
  auto arm = [&](float x, bool on, const std::string& t) { const Box b{X + x - 40, wy, 80, 24}; if (on) frame(b, 1.5f, G); dots(b.x + 40, b.y + 16.5f, t, 9.8f, LIT.fade(on ? a : a * 0.55f), MID_); return b; };
  { const Box b = arm(-273, !m.other, "GUN"); const float h = sat(m.heat); ui.rect({b.x, b.y + 28, 80, 3}, LIT.fade(0.22f)); ui.rect({b.x, b.y + 28, 80 * h, 3}, m.hot ? Ink(0xff5a40, 0.6f + 0.4f * std::sin(ui.time * 14)) : h > 0.7f ? Ink(0xffc24d) : G); }
  { const Box b = arm(273, m.other, "RKT " + std::to_string((int)m.left2)); if (m.left2 <= 0) { ui.rect({b.x, b.y + 28, 80, 3}, LIT.fade(0.22f)); ui.rect({b.x, b.y + 28, 80 * sat(m.load2), 3}, Ink(0xffc24d)); } }
  // ---- what else flies there
  if (p.radar >= 0 && p.radar < (int)garage.now.size()) { const CraftNow& o = garage.now[(size_t)p.radar]; float x, y; if (faraway(normalize(o.p - stage.cam.eye), x, y) && x > 60 && x < ui.W - 60 && y > 90 && y < ui.H - 120) { frame({x - 14, y - 14, 28, 28}, 1.5f, Ink(0xffc24d, a)); dots(x + 19, y + 4, std::to_string((int)std::lround(dist(o.p, c.p))) + " m", 9, Ink(0xffc24d, a)); } }
  alarms(p, c, d, high, Y + 226);
}
// (the cross: white, a ring with a dot in it, and what leads the eye there)
static void cross(float X, float Y, Ink c) {
  for (int k = 1; k >= 0; k--) {
    const Ink q = k ? Ink(0, 0, 0, 0.4f * c.a) : c;
    const float o = k * 0.8f;
    ui.ring(X + o, Y + o, 12.5f, 1.6f, q); ui.ring(X + o, Y + o, 2.0f, 2.0f, q);
    for (float s : {-1.0f, 1.0f}) { ui.rect({X + o + (s < 0 ? -34 : 21), Y + o - 0.8f, 13, 1.6f}, q); ui.rect({X + o + (s < 0 ? -97 : 78), Y + o - 0.8f, 19, 1.6f}, q); ui.rect({X + o - 0.8f, Y + o + (s < 0 ? -31 : 20), 1.6f, 11}, q); }
  }
}

// ---------------------------------------------------------------- a tank gunner's primary sight, as in an M1: a round field, a ring with a dot in it, a cross; at the foot how far off that is (the laser says so), ready to fire to its upper left, several
// things in its way: a bar over it, something wrong with it: an F to its upper right
static void gunnersSight(Play& p, const CraftNow& c, float bx, float by, bool seen, float R) {
  const float X = ui.W / 2, Y = ui.H / 2;
  const auto& m = c.aim[0];
  const Ink lit(0xff7a3c), dim(0xff7a3c, 0.35f);
  // ---- the eyepiece
  ui.ring(X, Y, 980, 980 - R, Ink(0x050505));
  for (int i = 0; i < 10; i++) ui.ring(X, Y, R + 1, 4.5f + i * 5.5f, Ink(0, 0, 0, 0.085f));
  ui.ring(X, Y, R + 3, 3.4f, Ink(0x1c1e1a)); ui.ring(X, Y, R + 12, 1.2f, Ink(0x2a2c26, 0.7f));
  // ---- what one lays on him
  hoop(X, Y, 15, 1.7f, lit); ui.ring(X + 0.7f, Y + 0.7f, 2.2f, 2.2f, Ink(0, 0, 0, 0.4f)); ui.ring(X, Y, 2.2f, 2.2f, lit);
  for (float s : {-1.0f, 1.0f}) {
    stroke(X + s * 24, Y, X + s * 128, Y, 1.7f, lit); stroke(X, Y + s * 24, X, Y + s * (s > 0 ? 96 : 60), 1.7f, lit);
    for (int i = 1; i <= 5; i++) stroke(X + s * (24 + i * 20.8f), Y - (i % 5 ? 3.5f : 7.0f), X + s * (24 + i * 20.8f), Y + (i % 5 ? 3.5f : 7.0f), 1.5f, lit);
  }
  // (the gun itself is not there yet)
  if (seen && std::hypot(bx - X, by - Y) > 5) { hoop(bx, by, 9, 1.6f, Ink(0xffd08a, 0.9f)); }
  // ---- so far; ready; several in its way; a fault
  const float y = Y + R * 0.80f;
  static float shown = 0, next = 0;
  if (ui.time > next || ui.time < next - 1) shown = p.aimFar, next = ui.time + 0.16f;
  const Slate s = Slate::at(0, 0);
  s.seven(X, y, shown < 1150 ? digits((int)std::lround(shown / 5) * 5, 4) : "----", 21, lit, MID_, Ink(0xff7a3c, 0.07f));
  const bool ready = m.other ? !m.hot : m.left > 0;
  ui.panel({X - 58, y - 30, 11, 11}, {ready ? lit : Ink(0, 0, 0, 0), ready ? lit : Ink(0, 0, 0, 0), 0, 1.3f, ready ? lit : dim});
  if (p.sightMany) ui.rect({X - 26, y - 30, 52, 2.6f}, lit);
  if (c.hp < 0.35f) ui.text(X + 52, y - 20, "F", F_SAIRA_BOLD, 17, lit, MID_);
  // ---- which round is in it, how much larger it shows things; where its hull lies under it
  auto word = [&](float x, float yy, const std::string& t, bool on, Align a) { const float w = ui.width(t, F_SAIRA_BOLD, 13) + 14, x0 = a == RIGHT_ ? x - w : x; if (on) ui.panel({x0, yy - 14, w, 19}, {Ink(0xff7a3c, 0.14f), Ink(0xff7a3c, 0.14f), 0, 1.2f, lit}); ui.text(x0 + w / 2, yy, t, F_SAIRA_BOLD, 13, on ? lit : lit.fade(0.45f), MID_, 0.02f); return w; };
  const float wx = X - R * 0.60f, wy = Y + R * 0.52f;
  word(wx, wy, m.left > 0 ? "HEAT" : "LOADING", !m.other, LEFT_); if (m.left <= 0) ui.rect({wx, wy + 8, 64 * sat(m.load), 2.2f}, lit);
  word(wx, wy + 25, m.hot ? "COAX HOT" : "COAX", m.other, LEFT_); if (m.heat > 0.02f) ui.rect({wx, wy + 33, 64 * sat(m.heat), 2.2f}, m.heat > 0.7f ? Ink(0xff4a34) : lit);
  word(X + R * 0.60f, wy, stage.tenfold ? "10X" : "3X", true, RIGHT_);
  {
    const float cx = X + R * 0.52f, cy = wy + 34, t = stage.me.yaw - c.yaw(), cs = std::cos(t), sn = std::sin(t);
    auto at = [&](float u, float v) { return vec2(cx + u * cs - v * sn, cy + u * sn + v * cs); };
    const vec2 l[5] = {at(-6, -11), at(6, -11), at(6, 11), at(-6, 11), at(-6, -11)};
    for (int i = 0; i < 4; i++) ui.line(l[i].x, l[i].y, l[i + 1].x, l[i + 1].y, 1.4f, lit.fade(0.7f));
    ui.line(cx, cy + 3, cx, cy - 19, 2.2f, lit); ui.ring(cx, cy, 4.5f, 4.5f, lit);
  }
  if (c.hp < 0.3f && winks()) ui.text(X, Y - R * 0.62f, c.hp < 0.2f ? "ENGINE FIRE" : "DAMAGE", F_SAIRA_BOLD, 17, Ink(0xff4a34), MID_, 0.06f, 1);
}

// ---------------------------------------------------------------- the middle of it: what one aims by
bool Hud::sights(Play& p) {
  int seat = 0;
  eyepiece = 0;
  const CraftNow* c = garage.of(stage.eyes.who, &seat);
  if (!c) return false;
  const SeatDef& S = c->d().seat[seat];
  const Garage::Dial& d = garage.dialOf(*c);
  if (S.job == SJ_DRIVES && !stage.outside) cockpit({*c, d, p, garage.high});
  if (S.mount < 0 && S.job == SJ_RIDES) return false;                       // (he has his own weapon up)
  const float X = ui.W / 2, Y = ui.H / 2;
  if (c->kind == CK_JET) { eagle(p, *c, d, garage.high); return true; }
  if (c->kind == CK_WASP) { hunter(p, *c, d, garage.high); cross(X, Y, Ink(0xffffff, 0.95f)); return true; }
  if (S.mount < 0) { if (c->fuel < 0.12f && S.job == SJ_DRIVES && winks(1.0f)) ui.text(X, Y + 150, c->fuel <= 0 ? "OUT OF FUEL" : "FUEL LOW", F_SAIRA_BOLD, 15, Ink(0xffc24d), MID_, 0.05f, 1); return true; }   // (at the wheel: nothing else)
  const auto& m = c->aim[S.mount];
  const MountDef& g = c->d().mount[S.mount];
  const Ink ink(0xeafff4, 0.95f);
  // where the gun itself points by now: it follows as fast as it can
  float bx = X, by = Y, away = 0;
  const bool seen = spot(p, c->muzzle(S.mount, m.other) + c->bore(S.mount) * std::max(12.0f, p.aimFar), bx, by, &away);
  if (stage.me.f & O_AIM && S.pose == SP_INSIDE) { eyepiece = ui.H * 0.468f; gunnersSight(p, *c, bx, by, seen, eyepiece); return true; }
  const float r = 11, load = m.other || !g.clip ? 1 : m.left > 0 ? 1 : m.load;
  if (seen) {
    const bool near_ = std::hypot(bx - X, by - Y) < 4;
    const Ink q = near_ ? Ink(0x66ffa4, 0.95f) : ink.fade(0.8f);
    hoop(bx, by, r, 1.7f, load < 1 ? q.fade(0.35f) : q);
    if (load < 1) ui.ring(bx, by, r, 2.2f, Ink(0xffc24d), 0, TAU * load);
  }
  for (int k = 1; k >= 0; k--) {
    const Ink q = k ? Ink(0, 0, 0, 0.42f) : ink;
    const float o = k * 0.8f;
    for (float s : {-1.0f, 1.0f}) { ui.rect({X + o + (s < 0 ? -13 : 6), Y + o - 0.8f, 7, 1.6f}, q); ui.rect({X + o - 0.8f, Y + o + (s < 0 ? -13 : 6), 1.6f, 7}, q); }
    ui.rect({X + o - 1.1f, Y + o - 1.1f, 2.2f, 2.2f}, q);
  }
  // how far that is
  if (c->kind == CK_TANK && S.job == SJ_DRIVES && p.aimFar < 1150) ui.text(X + 24, Y + 26, std::to_string((int)std::lround(p.aimFar)) + " m", F_SAIRA_BOLD, 12, ink, LEFT_, 0.02f, 1);
  if ((!g.clip || m.other) && m.heat > 0.02f) ui.ring(X, Y, 24, 2.4f, m.hot ? Ink(0xff5a40, 0.6f + 0.4f * std::sin(ui.time * 14)) : m.heat > 0.7f ? Ink(0xffc24d) : ink.fade(0.7f), PI * 0.75f - PI * 0.5f * sat(m.heat), PI * 0.75f);
  return true;
}

// ---------------------------------------------------------------- its instruments in the corner, how whole it is, who sits where: where else one's own weapon and health stand
bool Hud::rides(Play& p) {
  int seat = 0;
  const CraftNow* c = p.mine.ride != 255 ? garage.of(p.me, &seat) : nullptr;
  if (!c) { rideT = 0; rideWas = -1; return false; }
  const CraftDef& D = c->d();
  const SeatDef& S = D.seat[seat];
  const int id = (int)(c - garage.now.data()) * 16 + seat;
  if (id != rideWas) rideWas = id, rideT = 0;
  rideT += ui.dt;
  const bool inside = S.job == SJ_DRIVES && !stage.outside, dials = S.job == SJ_DRIVES && !inside;      // (inside he has the real ones before him)
  const float w = dials ? 346.0f : 245.0f, h = dials ? 160.0f : 69.0f, x = ui.W - 16 - w, y = ui.H - 16 - h, R = x + w - 12;
  // ---- who sits where: a cell each, with the key that takes one there
  const float cy = y - (S.mount < 0 && S.job == SJ_RIDES && p.mine.armor > 0 ? 44.0f : 27.0f), cs = 19;
  for (int i = 0; i < D.seats; i++) {
    const Box b{x + w - (D.seats - i) * (cs + 3) + 3, cy, cs, cs};
    const int who = c->who[i];
    const bool own = who == p.me, taken = who != 255;
    ui.panel(b, {own ? Ink(0xf2fbff, 0.96f) : taken ? Ink(0x2f8fe0, 0.92f) : Ink(0x0a1a20, 0.55f), own ? Ink(0xf2fbff, 0.96f) : taken ? Ink(0x1d6ab4, 0.92f) : Ink(0x0a1a20, 0.55f), 2, 1, Ink(0xbfe6f2, taken || own ? 0.0f : 0.5f)});
    ui.textIn(b, std::to_string(i + 1), F_SAIRA_BOLD, 12, own ? Ink(0x0b1c25) : Ink(0xffffff, taken ? 1 : 0.7f));
  }
  // (for a while: whose those are, and by which keys one gets there)
  const float na = sat((7.5f - rideT) * 1.5f);
  if (na > 0.01f && D.seats > 1) {
    float ny = cy - 8;
    for (int i = D.seats - 1; i >= 0; i--) {
      const int who = c->who[i];
      const std::string t = who == p.me ? "You" : who != 255 && who < (int)p.pl.size() ? p.pl[(size_t)who].name : "Free";
      const float kw = keyCap(x + w - 24, ny - 4, "F" + std::to_string(i + 1), 10, na);
      ui.text(x + w - 24 - 8, ny, t, F_SAIRA_BOLD, 12, (who == p.me ? WHITE : who != 255 ? Ink(0x9fd2ff) : Ink(0xcfdade, 0.75f)).fade(na), RIGHT_, 0, 1);
      ui.text(x + w - 24 - 8 - ui.width(t, F_SAIRA_BOLD, 12) - 8, ny, D.seat[i].name, F_SAIRA, 11.5f, Ink(0xb9ccd8, na), RIGHT_, 0, 1);
      ny -= 17; (void)kw;
    }
  }
  // ---- how to steer it: said for a while, whenever one has just got in
  const float ha = sat((9 - rideT) * 1.2f) * sat(rideT * 3);
  if (ha > 0.01f) {
    struct K { std::string k; const char* t; };
    std::vector<K> l;
    const std::string wasd = settings.label(A_FWD) + settings.label(A_LEFT) + settings.label(A_BACK) + settings.label(A_RIGHT);
    if (S.job == SJ_DRIVES) {
      l.push_back({wasd, D.air() ? "Fly" : "Drive"});
      if (D.air()) l.push_back({settings.label(A_JUMP), "Up"}), l.push_back({settings.label(A_CROUCH), "Down"}); else if (!D.tracks) l.push_back({settings.label(A_JUMP), "Handbrake"});
      l.push_back({settings.label(A_VIEW), "View"});
    }
    if (S.mount >= 0 && D.mount[S.mount].item2) l.push_back({settings.label(A_SLOT1) + " " + settings.label(A_SLOT2), "Weapon"});
    if (S.pose == SP_INSIDE) l.push_back({settings.label(A_AIM), "Sight"});
    l.push_back({settings.label(A_USE), "Get out"});
    float all = 0;
    for (auto& k : l) all += ui.width(k.k, F_SAIRA_BOLD, 11) + 14 + ui.width(k.t, F_SAIRA_BOLD, 12) + 18;
    float hx = ui.W / 2 - all / 2;
    const float hy = ui.H - 34;
    ui.band({hx - 60, hy - 18, all + 120, 28}, Ink(0x04080b, 0.42f * ha), Ink(0x04080b, 0.42f * ha), {60, 0, 60, 0});
    for (auto& k : l) { hx += keyCap(hx, hy - 4, k.k, 11, ha) + 5; hx += ui.text(hx, hy, k.t, F_SAIRA_BOLD, 12, Ink(0xf2f8fa, ha), LEFT_, 0, 1) + 18; }
  }
  if (S.mount < 0 && S.job == SJ_RIDES) {
    // (his own weapon in his hands: that stands there as ever, and over it how the vehicle is)
    hullShown += (c->hp * 100 - hullShown) * ease(18, ui.dt);
    return false;
  }
  hullShown += (c->hp * 100 - hullShown) * ease(18, ui.dt); hpShown += (p.mine.hp - hpShown) * ease(18, ui.dt);
  const float pulse = c->hp < 0.3f ? 0.7f + 0.3f * std::sin(ui.time * 9) : 1;
  auto bar = [&](float bx, float by, float bw, const char* t, float v, Ink a, Ink b) {
    const float g = 1.6f, one = (bw - g * 9) / 10;
    ui.text(bx - 5, by + 6.6f, t, F_MICHROMA, 7.6f, WHITE, RIGHT_, 0, 1);
    for (int i = 0; i < 10; i++) { const float q = bx + i * (one + g), f = sat(v / 10 - i); ui.rect({q, by, one, 6.4f}, Ink(0x061014, 0.72f)); if (f > 0) ui.panel({q, by, one * f, 6.4f}, {a, b}); }
  };
  const Ink hull0 = c->hp < 0.3f ? Ink(0xff9a3c, pulse) : Ink(0xf2f7fa), hull1 = c->hp < 0.3f ? Ink(0xc65a10, pulse) : Ink(0x8fa3af);
  auto sheet = [&] {
    ui.pane({x - 26, y, w + 26, h}, Ink(0x17505f, 0.55f), Ink(0x1a5a6a, 0.74f), {70, 0, 0, 0}, 0.94f);
    ui.rect({x + w - 1.6f, y, 1.6f, h}, Ink(0x9af0fb, 0.9f)); ui.shade({x - 26, y, w + 26, 1.1f}, Ink(0x9af0fb, 0), Ink(0x9af0fb, 0.75f)); ui.shade({x - 26, y + h - 1.1f, w + 26, 1.1f}, Ink(0x9af0fb, 0), Ink(0x9af0fb, 0.75f));
  };
  // (from above, up is where we look: so one sees which way it lies under us, and where its turret points)
  auto lies = [&](float mx, float my, float s) { CraftNow q = *c; q.q = axisAngle({0, 1, 0}, std::remainder(c->yaw() - stage.me.yaw, TAU)); ui.glow({mx - 18, my - 18, 36, 36}, Ink(0x4fd2ff, 0.12f), 12, 18); craftMark(mx, my, s, q, Ink(0xe9f8ff), Ink(0x0b3340, 0.95f)); };
  std::string cap = D.name;
  for (auto& q : cap) q = (char)toupper(q);
  if (dials) {
    sheet();
    const Garage::Dial& d = garage.dialOf(*c);
    const Pages q{*c, d, p, garage.high};
    lies(x + 38, y + 40, c->kind == CK_TANK || c->kind == CK_JEEP ? 18.0f : 16.0f);
    ui.text(x + 38, y + 84, cap, F_MICHROMA, cap.size() > 7 ? 7.4f : 8.6f, WHITE, MID_, 0, 1);
    const float px = x + 84, py = y + 6;
    if (c->kind == CK_JEEP) {
      humveePanel(Slate::at(px, py, 250.0f / 340), q);
      static const char* const N[] = {"R", "N", "1", "2", "3", "4"};
      for (int i = 0; i < 3; i++) { const bool on = i == 0 ? c->gear < 0 : i == 1 ? c->gear == 0 : c->gear > 0; const Box b{x + 11 + i * 19.0f, y + 98, 16, 18}; ui.panel(b, {on ? Ink(0xf2f7fa, 0.95f) : Ink(0x0a1a20, 0.5f), on ? Ink(0xcdd8de, 0.95f) : Ink(0x0a1a20, 0.5f), 2}); ui.textIn(b, i == 0 ? "R" : i == 1 ? "N" : "D", F_SAIRA_BOLD, 12, on ? Ink(0x0b1c25) : Ink(0xffffff, 0.5f)); }
      if (c->gear > 0) ui.text(x + 68, y + 112, N[clampv((int)c->gear + 1, 0, 5)], F_SAIRA_BOLD, 11, WHITE, LEFT_, 0, 1);
    } else if (c->kind == CK_BIKE) {
      // (its little computer in its case, three lamps over it: none engaged; time for the next gear; too hot)
      const float k = 1.94f, cw = 110 * k, ch = 52 * k, cx = px + (250 - cw) / 2, cy = py + 18;
      ui.panel({cx - 14, cy - 18, cw + 28, ch + 34}, {Ink(0x2b2d2f, 0.97f), Ink(0x141516, 0.97f), 9, 1, Ink(0x5b6063)});
      bikeComputer(Slate::at(cx, cy, k), q);
      const bool lamp[3] = {c->gear == 0, c->rpm > 0.86f && winks(0.16f), d.temp > 108 && winks(0.5f)};
      const Ink on[3] = {Ink(0x3cff7a), Ink(0xffb02e), Ink(0xff4030)};
      for (int i = 0; i < 3; i++) { const float lx = cx + cw / 2 + (i - 1) * 34.0f; ui.ring(lx, cy - 9, 4.8f, 4.8f, Ink(0x08090a)); ui.ring(lx, cy - 9, 3.6f, 3.6f, lamp[i] ? on[i] : on[i].mixed(Ink(0x0c0d0e), 0.82f)); if (lamp[i]) ui.glow({lx - 5, cy - 14, 10, 10}, on[i].fade(0.45f), 9, 5); }
      for (int i = 0; i < 3; i++) ui.panel({cx + cw / 2 + (i - 1) * 56.0f - 14, cy + ch + 5, 28, 6}, {Ink(0x3c4043), Ink(0x26292b), 2.5f});
    } else {
      // (two screens beside each other, keys round them)
      for (int i = 0; i < 2; i++) {
        const float sx = px + 1 + i * 126.0f, k = 1.20f;
        ui.panel({sx - 2, py - 1, 124, 134}, {Ink(0x25282a, 0.97f), Ink(0x121415, 0.97f), 4, 1, Ink(0x555b5f)});
        const Slate s = Slate::at(sx, py + 6, k);
        if (c->kind == CK_TANK) { if (i) pageDrive(s, q); else pageTurret(s, q); } else if (i) pageEngine(s, q); else pageStores(s, q);
      }
      if (c->kind == CK_TANK) { ui.text(x + 38, y + 106, "GEAR", F_MICHROMA, 7, Ink(0xbfe6f2), MID_, 0, 1); ui.text(x + 38, y + 121, c->gear < 0 ? "R" : c->gear == 0 ? "N" : "D" + std::to_string((int)c->gear), F_MICHROMA, 12, WHITE, MID_, 0, 1); }
      else { ui.text(x + 38, y + 106, "HEIGHT", F_MICHROMA, 7, Ink(0xbfe6f2), MID_, 0, 1); ui.text(x + 38, y + 121, std::to_string((int)std::lround(std::max(0.0f, garage.high))) + " m", F_MICHROMA, 11, WHITE, MID_, 0, 1); }
    }
    bar(x + 46, y + h - 13, 122, "HULL", hullShown, hull0, hull1); bar(x + 200, y + h - 13, R - x - 200, "HP", hpShown, Ink(0xff5b4a), Ink(0xb3150d));
    return true;
  }
  // ---- whoever sees the real ones: only how fast, and how it is
  if (inside) {
    sheet();
    lies(x + 36, y + 27, c->kind == CK_TANK || c->kind == CK_JEEP ? 13.0f : 11.5f);
    ui.text(x + 36, y + h - 7, cap, F_MICHROMA, cap.size() > 7 ? 7.4f : 8.6f, WHITE, MID_, 0, 1);
    const char* unit = D.air() ? "KNOTS" : "MPH";
    ui.text(x + 84, y + 13, D.air() ? "Speed" : c->gear < 0 ? "Reverse" : c->gear == 0 ? "Neutral" : "Gear " + std::to_string((int)c->gear), F_MICHROMA, 10, WHITE, LEFT_, -0.01f, 1);
    ui.text(R, y + 37, unit, F_MICHROMA, 9.5f, Ink(0xeaf6fa), RIGHT_, 0, 1); ui.text(R - ui.width(unit, F_MICHROMA, 9.5f) - 5, y + 37, std::to_string((int)std::lround(length(c->v) * (D.air() ? 1.94384f : 2.23694f))), F_MICHROMA, 24, WHITE, RIGHT_, -0.03f, 1);
    bar(x + 105, y + 45.5f, R - x - 105, "HULL", hullShown, hull0, hull1); bar(x + 105, y + 55.5f, R - x - 105, "HP", hpShown, Ink(0xff5b4a), Ink(0xb3150d));
    return true;
  }
  // ---- whoever only has a gun there: that one, how hot it is
  sheet();
  lies(x + 36, y + 27, 13);
  ui.text(x + 36, y + h - 7, cap, F_MICHROMA, cap.size() > 7 ? 7.4f : 8.6f, WHITE, MID_, 0, 1);
  const auto& m = c->aim[S.mount];
  const GunDef* d = guns.of(D.mount[S.mount].item);
  const Ink ni = m.hot ? Ink(0xff5a48) : m.heat > 0.7f ? Ink(0xffc44d) : Ink(0x4fe89a);
  ui.rect({R - 118, y + 40.0f, 118, 2.2f}, Ink(0x061014, 0.6f)); ui.rect({R - 118, y + 40.0f, 118 * sat(m.heat), 2.2f}, ni);
  ui.text(x + 84, y + 13, d ? d->name : "", F_MICHROMA, 10, WHITE, LEFT_, -0.01f, 1); ui.text(R, y + 36, m.hot ? "TOO HOT" : "READY", F_MICHROMA, m.hot ? 14.0f : 17.0f, ni, RIGHT_, -0.02f, 1);
  bar(x + 105, y + 45.5f, R - x - 105, "HULL", hullShown, hull0, hull1); bar(x + 105, y + 55.5f, R - x - 105, "HP", hpShown, Ink(0xff5b4a), Ink(0xb3150d));
  return true;
}

// ---------------------------------------------------------------- one could get in there
void Hud::getIn(Play& p) {
  if (p.board.craft < 0 || p.board.craft >= (int)garage.now.size() || p.mine.ride != 255) return;
  const CraftNow& c = garage.now[(size_t)p.board.craft];
  const SeatDef& S = c.d().seat[clampv(p.board.seat, 0, c.d().seats - 1)];
  std::string n = c.d().name, w = S.job == SJ_DRIVES ? c.d().air() ? "Fly the " : c.kind == CK_BIKE ? "Ride the " : "Drive the " : S.job == SJ_GUNS ? "Man the gun of the " : "Ride along in the ";
  if (c.kind != CK_BIKE || S.job == SJ_DRIVES) {} else w = "Ride along on the ";
  for (auto& q : n) q = (char)tolower(q);
  const std::string k = settings.label(A_USE), t = w + n;
  const float a = ui.width(k, F_SAIRA_BOLD, 14) + 14, all = a + 9 + ui.width(t, F_SAIRA_BOLD, 14), x = ui.W / 2 - all / 2, y = ui.H * 0.62f;
  ui.panel({x, y, a, 22}, {Ink(0xf2f6f8, 0.95f), Ink(0xf2f6f8, 0.95f), 3}); ui.textIn({x, y, a, 22}, k, F_SAIRA_BOLD, 14, Ink(0x101a20));
  ui.text(x + a + 9, y + 16, t, F_SAIRA_BOLD, 14, WHITE, LEFT_, 0, 1.5f);
  if (c.hp < 0.98f) { ui.rect({ui.W / 2 - 60, y + 29, 120, 3.4f}, Ink(0x061014, 0.6f)); ui.rect({ui.W / 2 - 60, y + 29, 120 * c.hp, 3.4f}, c.hp < 0.35f ? Ink(0xff9a3c) : WHITE); }
}

// ---------------------------------------------------------------- one of them on a chart, seen from above, the way it lies
void Hud::craftMark(float x, float y, float s, const CraftNow& c, Ink ink, Ink edge) {
  const float t = -c.yaw(), cs = std::cos(t), sn = std::sin(t);
  auto P = [&](float u, float v) { return vec2(x + (u * cs - v * sn) * s, y + (u * sn + v * cs) * s); };        // (u to its right, v to its back)
  for (int k = 0; k < 2; k++) {
    const Ink q = k ? ink : edge;
    const float o = k ? 0.0f : 1.5f;
    auto line = [&](float a, float b, float c_, float d, float w) { const vec2 p = P(a, b), r = P(c_, d); ui.line(p.x, p.y, r.x, r.y, w * s + 2 * o, q); };
    switch (c.kind) {
      case CK_TANK: line(0, -0.95f, 0, 1.0f, 1.15f); line(-0.62f, -1.0f, -0.62f, 1.05f, 0.34f); line(0.62f, -1.0f, 0.62f, 1.05f, 0.34f); if (k) { const float a = -c.aim[0].yaw; ui.line(P(0, 0).x, P(0, 0).y, P(std::sin(a) * 1.7f, -std::cos(a) * 1.7f).x, P(std::sin(a) * 1.7f, -std::cos(a) * 1.7f).y, 0.36f * s, edge); const vec2 m = P(0, 0); ui.ring(m.x, m.y, 0.42f * s, 0.42f * s, edge); } break;
      case CK_JEEP: line(0, -0.95f, 0, 0.95f, 1.0f); for (float a : {-0.62f, 0.62f}) for (float b : {-0.62f, 0.62f}) line(a, b - 0.24f, a, b + 0.24f, 0.30f); if (k) { const vec2 m = P(0, 0.15f); ui.ring(m.x, m.y, 0.26f * s, 0.26f * s, edge); } break;
      case CK_BIKE: line(0, -0.95f, 0, 0.95f, 0.36f); line(-0.45f, -0.5f, 0.45f, -0.5f, 0.24f); break;
      case CK_WASP: line(0, -0.85f, 0, 0.35f, 0.66f); line(0, 0.3f, 0, 1.45f, 0.24f); line(-0.34f, 1.4f, 0.34f, 1.4f, 0.22f); { const float a = k || true ? c.run[0] : 0; for (int i = 0; i < 2; i++) { const float b = a + i * PI / 2; line(-std::cos(b) * 1.25f, -0.2f - std::sin(b) * 1.25f, std::cos(b) * 1.25f, -0.2f + std::sin(b) * 1.25f, 0.13f); } } break;
      default: line(0, -1.5f, 0, 1.2f, 0.44f); line(0, -0.1f, -1.15f, 0.65f, 0.36f); line(0, -0.1f, 1.15f, 0.65f, 0.36f); line(0, 0.85f, -0.6f, 1.25f, 0.26f); line(0, 0.85f, 0.6f, 1.25f, 0.26f); break;
    }
  }
}

// What whoever drives, flies or fires out of a vehicle has before him: the green display of what flies, the sight of a gun, how the vehicle is, who sits where;
// and what says that one could get in.
#include "hud.h"
#include "settings.h"

static const Ink WHITE{1, 1, 1, 1}, LIT{0x35ef92};

// ---------------------------------------------------------------- letters made of dots, five by seven, as such a display has them
static const u8* dotsOf(char c) {
  static const u8 D[][7] = {
      {14, 17, 19, 21, 25, 17, 14}, {4, 12, 4, 4, 4, 4, 14}, {14, 17, 1, 6, 8, 16, 31}, {14, 17, 1, 6, 1, 17, 14}, {2, 6, 10, 18, 31, 2, 2}, {31, 16, 30, 1, 1, 17, 14}, {6, 8, 16, 30, 17, 17, 14}, {31, 1, 2, 4, 8, 8, 8}, {14, 17, 17, 14, 17, 17, 14}, {14, 17, 17, 15, 1, 2, 12},
      /* A */ {14, 17, 17, 31, 17, 17, 17}, {30, 17, 17, 30, 17, 17, 30}, {14, 17, 16, 16, 16, 17, 14}, {30, 17, 17, 17, 17, 17, 30}, {31, 16, 16, 30, 16, 16, 31}, {31, 16, 16, 30, 16, 16, 16}, {14, 17, 16, 23, 17, 17, 14}, {17, 17, 17, 31, 17, 17, 17}, {14, 4, 4, 4, 4, 4, 14},
      /* J */ {7, 2, 2, 2, 2, 18, 12}, {17, 18, 20, 24, 20, 18, 17}, {16, 16, 16, 16, 16, 16, 31}, {17, 27, 21, 21, 17, 17, 17}, {17, 25, 21, 19, 17, 17, 17}, {14, 17, 17, 17, 17, 17, 14}, {30, 17, 17, 30, 16, 16, 16}, {14, 17, 17, 17, 21, 18, 13}, {30, 17, 17, 30, 20, 18, 17},
      /* S */ {14, 17, 16, 14, 1, 17, 14}, {31, 4, 4, 4, 4, 4, 4}, {17, 17, 17, 17, 17, 17, 14}, {17, 17, 17, 17, 17, 10, 4}, {17, 17, 17, 21, 21, 27, 17}, {17, 17, 10, 4, 10, 17, 17}, {17, 17, 10, 4, 4, 4, 4}, {31, 1, 2, 4, 8, 16, 31},
      /* - */ {0, 0, 0, 14, 0, 0, 0}, /* degrees */ {12, 18, 18, 12, 0, 0, 0}, /* m */ {0, 0, 26, 21, 21, 21, 21}, /* . */ {0, 0, 0, 0, 0, 12, 12}, /* / */ {1, 1, 2, 4, 8, 16, 16}};
  if (c >= '0' && c <= '9') return D[c - '0'];
  if (c >= 'A' && c <= 'Z') return D[10 + c - 'A'];
  switch (c) { case '-': return D[36]; case '*': return D[37]; case 'm': return D[38]; case '.': return D[39]; case '/': return D[40]; default: return nullptr; }
}
// (y: where they stand; h: how tall)
static float dots(float x, float y, const std::string& s, float h, Ink c, Align a = LEFT_) {
  const float d = h / 7, step = 6 * d, all = s.size() * step - d;
  if (a == MID_) x -= all / 2; else if (a == RIGHT_) x -= all;
  for (int shadow = 1; shadow >= 0; shadow--) {
    float X = x + shadow * 0.9f;
    const Ink ink = shadow ? Ink(0, 0, 0, 0.38f * c.a) : c;
    for (char q : s) {
      if (const u8* r = dotsOf(q)) for (int j = 0; j < 7; j++) for (int i = 0; i < 5;) {
        if (!(r[j] >> (4 - i) & 1)) { i++; continue; }
        int e = i;
        while (e < 5 && r[j] >> (4 - e) & 1) e++;
        ui.rect({X + i * d, y - h + j * d + shadow * 0.9f, (e - i) * d + 0.12f, d + 0.12f}, ink);
        i = e;
      }
      X += step;
    }
  }
  return all;
}
static std::string three(int n) { char b[16]; std::snprintf(b, sizeof b, "%03d", std::clamp(n, 0, 999)); return b; }
static void stroke(float x0, float y0, float x1, float y1, float w, Ink c) { ui.line(x0 + 0.7f, y0 + 0.7f, x1 + 0.7f, y1 + 0.7f, w, Ink(0, 0, 0, 0.32f * c.a)); ui.line(x0, y0, x1, y1, w, c); }
static void frame(Box b, float w, Ink c) { ui.panel({b.x + 0.7f, b.y + 0.7f, b.w, b.h}, {Ink(0, 0, 0, 0.10f * c.a), Ink(0, 0, 0, 0.10f * c.a), 0, w, Ink(0, 0, 0, 0.32f * c.a)}); ui.panel(b, {Ink(0, 0, 0, 0), Ink(0, 0, 0, 0), 0, w, c}); }

// ---------------------------------------------------------------- of what flies
static void flight(const CraftNow& c, float high) {
  const float X = ui.W / 2, Y = ui.H / 2, a = 0.93f;
  const vec3 f = c.fwd(), r = c.right();
  const float pitch = std::asin(clampv(f.y, -1.0f, 1.0f)) * 180 / PI, roll = std::asin(clampv(r.y, -1.0f, 1.0f)) * (c.up().y < 0 ? -1.0f : 1.0f);
  const float cr = std::cos(roll), sr = std::sin(roll);
  // (all that lies with the horizon goes round with it)
  auto P = [&](float x, float y) { return vec2(X + x * cr + y * sr, Y - x * sr + y * cr); };
  auto line = [&](float x0, float y0, float x1, float y1, float w, Ink k) { const vec2 p = P(x0, y0), q = P(x1, y1); stroke(p.x, p.y, q.x, q.y, w, k); };
  // ---- how far its nose is down or up: a line every five degrees at either side
  constexpr float K = 15.4f;
  for (int n = (int)std::ceil((pitch - 14) / 5) * 5; n <= pitch + 14; n += 5) {
    if (n < -90 || n > 90) continue;
    const float y = (pitch - n) * K, k = a * (y < 0 ? smooth(208, 150, -y) : smooth(122, 100, y));
    if (k < 0.02f) continue;
    const Ink ink = LIT.fade(k);
    const float tick = n > 0 ? -12.0f : 12.0f;
    for (float s : {-1.0f, 1.0f}) {
      line(s * 152, y, s * 232, y, 1.7f, ink);
      line(s * 232, y, s * 232, y + tick, 1.7f, ink);
      const vec2 q = P(s * 239, y);
      dots(q.x, q.y + 5, std::to_string(n), 9.8f, ink, s < 0 ? RIGHT_ : LEFT_);
    }
  }
  // ---- where its own nose is among them
  for (float s : {-1.0f, 1.0f}) { stroke(X + s * 96, Y, X + s * 169, Y, 1.7f, LIT.fade(a)); stroke(X + s * 185, Y - 5, X + s * 178, Y, 1.7f, LIT.fade(a)); stroke(X + s * 178, Y, X + s * 185, Y + 5, 1.7f, LIT.fade(a)); }
  // ---- how far it leans: an arc of ticks over it all
  const float ay = Y - 200;
  for (int i = 0; i <= 20; i++) { const float t = (25 + i * 6.5f) * PI / 180, in = i % 5 ? 79.0f : 72.0f; stroke(X + std::cos(t) * in, ay - std::sin(t) * in, X + std::cos(t) * 90, ay - std::sin(t) * 90, 1.5f, Ink(0xd8ffe9, a * 0.9f)); }
  { const float t = PI / 2 + clampv(roll, -1.12f, 1.12f), cx = X + std::cos(t) * 66, cy = ay - std::sin(t) * 66; const vec2 o{std::cos(t), -std::sin(t)}, s{-o.y, o.x}; for (float g : {-1.0f, 1.0f}) stroke(cx, cy, cx - o.x * 6 + s.x * 5 * g, cy - o.y * 6 + s.y * 5 * g, 1.7f, LIT.fade(a)); }
  // ---- how fast, how far down
  auto box = [&](float x, const char* t, const std::string& v) { dots(X + x, Y + 125, t, 11, LIT.fade(a), MID_); const Box b{X + x - 33, Y + 132, 66, 27}; frame(b, 1.5f, LIT.fade(a)); dots(X + x, b.y + 18.5f, v, 11, LIT.fade(a), MID_); };
  box(-273, "SPD", three((int)std::lround(length(c.v) * 3.6f))); box(273, "TILT", std::to_string((int)std::lround(pitch)) + "*");
  // ---- how high: a tape that runs past the arrow
  const float tx = X + 352;
  for (int n = (int)std::floor((high - 72) / 10) * 10; n <= high + 74; n += 10) {
    const float y = (high - n) * 2.5f, k = a * smooth(184, 150, std::fabs(y));
    if (k < 0.02f) continue;
    ui.rect({tx + 0.7f, Y + y - 0.4f, 13, 2.2f}, Ink(0, 0, 0, 0.32f * k)); ui.rect({tx, Y + y - 1.1f, 13, 2.2f}, Ink(0xf2fff8, k));
    if (std::fabs(y) > 15) dots(tx + 19, Y + y + 4.4f, std::to_string(n), 8.8f, LIT.fade(k));
  }
  for (int i = 0; i < 5; i++) { const float u = (i + 0.5f) / 5; ui.rect({tx + 19 + 8 * u, Y - 6.5f * u, 1.75f, 13 * u}, LIT.fade(a)); }
  const Box hb{tx + 35, Y - 13.5f, 66, 27};
  frame(hb, 1.5f, LIT.fade(a)); dots(hb.x + 33, hb.y + 18.5f, three((int)std::lround(std::max(0.0f, high))), 11, LIT.fade(a), MID_); dots(hb.x + 72, hb.y + 18.5f, "m", 11, LIT.fade(a));
  // ---- its two weapons: the one his hand is on in a frame
  const MountDef& g = c.d().mount[0];
  const auto& m = c.aim[0];
  const float wy = Y + 184;
  auto arm = [&](float x, bool on, const std::string& t) { const Box b{X + x - 40, wy, 80, 24}; if (on) frame(b, 1.5f, LIT.fade(a)); dots(b.x + 40, b.y + 16.5f, t, 9.8f, LIT.fade(on ? a : a * 0.55f), MID_); return b; };
  { const Box b = arm(-273, !m.other, "GUN"); const float h = sat(m.heat); ui.rect({b.x, b.y + 28, 80, 3}, LIT.fade(0.22f)); ui.rect({b.x, b.y + 28, 80 * h, 3}, m.hot ? Ink(0xff5a40, 0.6f + 0.4f * std::sin(ui.time * 14)) : h > 0.7f ? Ink(0xffc24d) : LIT.fade(a)); }
  { const Box b = arm(273, m.other, "RKT " + std::to_string((int)m.left2)); if (m.left2 <= 0) { ui.rect({b.x, b.y + 28, 80, 3}, LIT.fade(0.22f)); ui.rect({b.x, b.y + 28, 80 * sat(m.load2), 3}, Ink(0xffc24d)); } }
  (void)g;
  // ---- what he had better do now
  const bool blink = std::fmod(ui.time, 0.6f) < 0.38f;
  if (c.hp < 0.3f && blink) dots(X, Y + 250, "DAMAGE", 15, Ink(0xff4a34), MID_);
  else if (c.v.y < -9 && high < -c.v.y * 2.6f && blink) dots(X, Y + 250, "PULL UP", 15, Ink(0xff4a34), MID_);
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

// ---------------------------------------------------------------- the middle of it: what one aims by
bool Hud::sights(Play& p) {
  int seat = 0;
  const CraftNow* c = garage.of(stage.eyes.who, &seat);
  if (!c) return false;
  const SeatDef& S = c->d().seat[seat];
  if (S.mount < 0 && S.job == SJ_RIDES) return false;                       // (he has his own weapon up)
  const float X = ui.W / 2, Y = ui.H / 2;
  if (c->d().air()) { flight(*c, garage.high); cross(X, Y, Ink(0xffffff, 0.95f)); return true; }
  if (S.mount < 0) return true;                                             // (at the wheel: nothing)
  const auto& m = c->aim[S.mount];
  const MountDef& g = c->d().mount[S.mount];
  const Ink ink(0xeafff4, 0.95f);
  const bool sight = stage.me.f & O_AIM && S.pose == SP_INSIDE;
  // where the gun itself points by now: it follows as fast as it can
  float bx = X, by = Y, away = 0;
  const bool seen = spot(p, c->muzzle(S.mount, m.other) + c->bore(S.mount) * std::max(12.0f, p.aimFar), bx, by, &away);
  const float r = sight ? 16 : 11, load = m.other || !g.clip ? 1 : m.left > 0 ? 1 : m.load;
  if (seen) {
    const bool near_ = std::hypot(bx - X, by - Y) < 4;
    const Ink q = near_ ? Ink(0x66ffa4, 0.95f) : ink.fade(0.8f);
    ui.ring(bx + 0.7f, by + 0.7f, r, 1.7f, Ink(0, 0, 0, 0.4f)); ui.ring(bx, by, r, 1.7f, load < 1 ? q.fade(0.35f) : q);
    if (load < 1) ui.ring(bx, by, r, 2.2f, Ink(0xffc24d), -PI / 2, -PI / 2 + TAU * load);
  }
  for (int k = 1; k >= 0; k--) {
    const Ink q = k ? Ink(0, 0, 0, 0.42f) : ink;
    const float o = k * 0.8f, in = sight ? 22.0f : 6.0f, out = sight ? 60.0f : 13.0f;
    for (float s : {-1.0f, 1.0f}) { ui.rect({X + o + (s < 0 ? -out : in), Y + o - 0.8f, out - in, 1.6f}, q); if (s > 0 || !sight) ui.rect({X + o - 0.8f, Y + o + (s < 0 ? -out : in), 1.6f, out - in}, q); }
    ui.rect({X + o - 1.1f, Y + o - 1.1f, 2.2f, 2.2f}, q);
    if (sight) {
      // (marks for what drops on its way, marks for what goes across)
      for (int i = 1; i < 5; i++) { const float w = i & 1 ? 9.0f : 15.0f; ui.rect({X + o - w / 2, Y + o + 22 + i * 15.0f, w, 1.5f}, q); }
      for (int i = 1; i < 6; i++) for (float s : {-1.0f, 1.0f}) ui.rect({X + o + s * (60 + i * 26.0f), Y + o - (i & 1 ? 3.0f : 5.5f), 1.5f, i & 1 ? 6.0f : 11.0f}, q);
    }
  }
  if (c->kind == CK_TANK && S.job == SJ_DRIVES) {
    // how far that is
    if (p.aimFar < 1100) ui.text(X + (sight ? 32 : 24), Y + 26, std::to_string((int)std::lround(p.aimFar)) + " m", F_SAIRA_BOLD, sight ? 14.0f : 12.0f, ink, LEFT_, 0.02f, 1);
  }
  if (!g.clip || m.other) if (m.heat > 0.02f) ui.ring(X, Y, 24, 2.4f, m.hot ? Ink(0xff5a40, 0.6f + 0.4f * std::sin(ui.time * 14)) : m.heat > 0.7f ? Ink(0xffc24d) : ink.fade(0.7f), PI * 0.75f, PI * 0.75f + PI * 0.5f * -sat(m.heat) + PI * 0.5f * 0);
  return true;
}

// ---------------------------------------------------------------- how the vehicle is: where else one's own weapon and health stand
bool Hud::rides(Play& p) {
  int seat = 0;
  const CraftNow* c = p.mine.ride != 255 ? garage.of(p.me, &seat) : nullptr;
  if (!c) { rideT = 0; rideWas = -1; return false; }
  const CraftDef& D = c->d();
  const SeatDef& S = D.seat[seat];
  const int id = (int)(c - garage.now.data()) * 16 + seat;
  if (id != rideWas) rideWas = id, rideT = 0;
  rideT += ui.dt;
  const float w = 245, h = 69, x = ui.W - 16 - w, y = ui.H - 16 - h, R = x + w - 12;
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
    if (S.pose == SP_INSIDE) l.push_back({settings.label(A_AIM), "Zoom"});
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
  // ---- the plate in the corner: the vehicle, what it fires with, how whole it is, how we are
  ui.pane({x - 26, y, w + 26, h}, Ink(0x17505f, 0.55f), Ink(0x1a5a6a, 0.74f), {70, 0, 0, 0}, 0.94f);
  ui.rect({x + w - 1.6f, y, 1.6f, h}, Ink(0x9af0fb, 0.9f)); ui.shade({x - 26, y, w + 26, 1.1f}, Ink(0x9af0fb, 0), Ink(0x9af0fb, 0.75f)); ui.shade({x - 26, y + h - 1.1f, w + 26, 1.1f}, Ink(0x9af0fb, 0), Ink(0x9af0fb, 0.75f));
  // (from above, up is where we look: so one sees which way it lies under us, and where its turret points)
  { CraftNow q = *c; q.q = axisAngle({0, 1, 0}, std::remainder(c->yaw() - stage.me.yaw, TAU)); const float s = c->kind == CK_BIKE ? 11.0f : c->kind == CK_JET || c->kind == CK_WASP ? 11.5f : 13.0f; ui.glow({x + 18, y + 8, 36, 36}, Ink(0x4fd2ff, 0.12f), 12, 18); craftMark(x + 36, y + 27, s, q, Ink(0xe9f8ff), Ink(0x0b3340, 0.95f)); }
  std::string cap = D.name;
  for (auto& q : cap) q = (char)toupper(q);
  ui.text(x + 36, y + h - 7, cap, F_MICHROMA, cap.size() > 7 ? 7.4f : 8.6f, WHITE, MID_, 0, 1);
  std::string name, num;
  Ink ni = WHITE;
  float size = 24;
  if (S.mount >= 0) {
    const MountDef& g = D.mount[S.mount];
    const auto& m = c->aim[S.mount];
    const GunDef* d = guns.of(m.other ? g.item2 : g.item);
    name = d ? d->name : "";
    const int clip = m.other ? g.clip2 : g.clip, left = m.other ? m.left2 : m.left;
    const float load = m.other ? m.load2 : m.load;
    if (clip == 1) { num = left > 0 ? "READY" : "LOADING"; size = left > 0 ? 17.0f : 13.0f; ni = left > 0 ? Ink(0x4fe89a) : Ink(0xffc44d); if (left <= 0) ui.rect({R - 118, y + 40.5f, 118 * sat(load), 1.8f}, Ink(0xffc44d)); }
    else if (clip > 1) { num = three(left); ni = left <= 0 ? Ink(0xff5a48) : left * 4 <= clip ? Ink(0xffc44d) : WHITE; if (left <= 0) ui.rect({R - 118, y + 40.5f, 118 * sat(load), 1.8f}, Ink(0xffc44d)); }
    else {
      // (it only has to stay cool)
      num = m.hot ? "TOO HOT" : "READY"; size = m.hot ? 14.0f : 17.0f; ni = m.hot ? Ink(0xff5a48) : m.heat > 0.7f ? Ink(0xffc44d) : Ink(0x4fe89a);
      ui.rect({R - 118, y + 40.0f, 118, 2.2f}, Ink(0x061014, 0.6f)); ui.rect({R - 118, y + 40.0f, 118 * sat(m.heat), 2.2f}, ni);
    }
  } else { name = "Speed"; num = std::to_string((int)std::lround(length(c->v) * 3.6f)); }
  ui.text(x + 84, y + 13, name, F_MICHROMA, 10, WHITE, LEFT_, -0.01f, 1);
  if (S.mount < 0) { ui.text(R, y + 37, "km/h", F_MICHROMA, 9.5f, Ink(0xeaf6fa), RIGHT_, 0, 1); ui.text(R - ui.width(" km/h", F_MICHROMA, 9.5f), y + 37, num, F_MICHROMA, 24, ni, RIGHT_, -0.03f, 1); }
  else ui.text(R, y + 36, num, F_MICHROMA, size, ni, RIGHT_, -0.02f, 1);
  hullShown += (c->hp * 100 - hullShown) * ease(18, ui.dt); hpShown += (p.mine.hp - hpShown) * ease(18, ui.dt);
  auto bar = [&](float by, const char* t, float v, Ink a, Ink b) {
    const float bx = x + 105, bw = R - bx, g = 1.6f, one = (bw - g * 9) / 10;
    ui.text(bx - 5, by + 6.6f, t, F_MICHROMA, 7.6f, WHITE, RIGHT_, 0, 1);
    for (int i = 0; i < 10; i++) { const float q = bx + i * (one + g), f = sat(v / 10 - i); ui.rect({q, by, one, 6.4f}, Ink(0x061014, 0.72f)); if (f > 0) ui.panel({q, by, one * f, 6.4f}, {a, b}); }
  };
  const float pulse = c->hp < 0.3f ? 0.7f + 0.3f * std::sin(ui.time * 9) : 1;
  bar(y + 45.5f, "HULL", hullShown, c->hp < 0.3f ? Ink(0xff9a3c, pulse) : Ink(0xf2f7fa), c->hp < 0.3f ? Ink(0xc65a10, pulse) : Ink(0x8fa3af)); bar(y + 55.5f, "HP", hpShown, Ink(0xff5b4a), Ink(0xb3150d));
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

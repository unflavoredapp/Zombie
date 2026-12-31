#include "hud.h"
#include "social.h"
#include "crowd.h"
#include "settings.h"
#include "gallery.h"

Hud hud;
const u32 TEAL = 0x43dcef;
static const Ink WHITE{1, 1, 1, 1}, GLASS{0x0e3440, 0.72f}, GLASS2{0x1a5866, 0.42f}, EDGE{0x7fe3f2, 0.55f}, DARK{0x060d12, 0.8f};
Ink teamInk(int t) { return Ink(TEAMS[t & 1].color); }

static std::string two(int n) { char b[8]; std::snprintf(b, sizeof b, "%02d", n); return b; }
static std::string three(int n) { char b[8]; std::snprintf(b, sizeof b, "%03d", clampv(n, 0, 999)); return b; }
static std::string clockText(float s) { int n = std::max(0, (int)std::ceil(s)); return two(n / 60) + ":" + two(n % 60); }

static std::string upper_(std::string s) { for (auto& c : s) if ((u8)c < 128) c = (char)toupper((u8)c); return s; }
float keyCap(float x, float y, const std::string& k, float size, float a) {
  float w = std::max(size * 1.45f, ui.width(k, F_SAIRA_BOLD, size) + size * 0.7f), h = size * 1.45f;
  PanelLook l{Ink(0xf4f7f8, 0.95f * a), Ink(0xccd6da, 0.95f * a), 2.5f};
  ui.panel({x, y - h * 0.5f, w, h}, l);
  ui.textIn({x, y - h * 0.5f, w, h}, k, F_SAIRA_BOLD, size, Ink(0x0d1418, a));
  return w;
}
bool Hud::gunPic(Box b, int item, Ink c, float grey) {
  // (nobody has painted one of this: it is looked at as it is)
  if (guns.made(item)) {
    const Tex* t = gallery.weapon(item, 0, 0);
    if (!t) return false;
    const float k = std::min(b.w / Gallery::GW, b.h / Gallery::GH), w = Gallery::GW * k, h = Gallery::GH * k;
    ui.tex({b.x + (b.w - w) / 2, b.y + (b.h - h) / 2, w, h}, t->srv, c, 0, grey);
    return true;
  }
  std::string n = "guns/" + std::to_string(item == guns.hp ? 151 : item == guns.sp ? 152 : item);
  const Pic* p = ui.picture(n);
  if (!p) return false;
  float k = std::min(b.w / p->w, b.h / p->h), w = p->w * k, h = p->h * k;
  ui.pic({b.x + (b.w - w) / 2, b.y + (b.h - h) / 2, w, h}, n, c, 0, grey);
  return true;
}
void Hud::rank(float x, float y, float s, int level, float a, int dashes) {
  ui.pic({x, y, s, s}, "rank-" + std::to_string(clampv(level, 1, 119)), Ink(1, 1, 1, a));
  if (dashes < 0) return;
  // (a sixth of the way to the next level each)
  float k = s / 64, h = std::max(4.6f * k, 1.5f / ui.U * 1.0f);
  for (int i = 0; i < 6; i++) { Box b{x + (0.5f + i * 10.8f) * k, y + 69 * k, 9 * k, h}; ui.rect({b.x - 0.5f, b.y - 0.5f, b.w + 1, b.h + 1}, Ink(0x0b0d10, a)); ui.rect(b, i < dashes ? Ink(0xffcb2e, a) : Ink(0x565b63, a)); }
}

bool Hud::spot(const Play&, vec3 w, float& x, float& y, float* away) const {
  const Camera& c = stage.cam;
  vec3 d = w - c.eye;
  float z = dot(d, rotate(c.rot, {0, 0, -1}));
  if (away) *away = length(d);
  if (z < 0.2f) return false;
  float ty = std::tan(c.fov / 2), tx = ty * ui.W / ui.H;
  x = ui.W * (0.5f + 0.5f * dot(d, rotate(c.rot, {1, 0, 0})) / (z * tx)); y = ui.H * (0.5f - 0.5f * dot(d, rotate(c.rot, {0, 1, 0})) / (z * ty));
  return x > -60 && x < ui.W + 60 && y > -60 && y < ui.H + 60;
}

// ---------------------------------------------------------------- the score, in the middle of the top
// (the wide figures are drawn a little fatter than the letters are cut)
static float fat(float x, float y, const std::string& t, float size, Ink c, Align al, float gap, float shade = 1) {
  float o = size * 0.0125f;
  float w = ui.text(x - o, y - o, t, F_MICHROMA, size, c, al, gap, shade);
  ui.text(x + o, y - o, t, F_MICHROMA, size, c, al, gap); ui.text(x - o, y + o, t, F_MICHROMA, size, c, al, gap); ui.text(x + o, y + o, t, F_MICHROMA, size, c, al, gap);
  return w;
}
void Hud::top(Play& p) {
  const float X = ui.W / 2, Y = 19;
  bool ffa = p.mode == M_FFA;
  int a = p.board.score[0], b = p.board.score[1];
  const Player* rival = nullptr;
  const Player* seen = ffa && p.spect && p.watching != NOONE && p.watching < (int)p.pl.size() ? &p.pl[p.watching] : nullptr;   // (who only watches: the one he looks at)
  if (ffa) { a = seen ? seen->kills : p.mine.kills; for (auto& q : p.pl) if (q.used && q.id != p.me && &q != seen && (!rival || q.kills > rival->kills)) rival = &q; b = rival ? rival->kills : 0; }
  ui.shade({X - 194, Y, 110, 40}, Ink(0x104a56, 0), Ink(0x104a56, 0.62f)); ui.rect({X - 84, Y, 168, 40}, Ink(0x104a56, 0.62f)); ui.shade({X + 84, Y, 110, 40}, Ink(0x104a56, 0.62f), Ink(0x104a56, 0));
  // each side's number, and its sign beside it: ours lit. Everyone for themselves: ourselves, and the best of the others by name
  for (int s = 0; s < 2; s++) {
    float dir = s ? 1.0f : -1.0f;
    bool ours = ffa ? s == 0 : p.mine.team == s;
    std::string n = three(s ? b : a);
    if (ffa) {
      std::string who = s ? rival ? rival->name : "" : seen ? seen->name : p.spect ? "" : "You";
      float w = ui.width(who, F_SAIRA_BOLD, 11.2f);
      if (w > 64) { while (who.size() > 1 && ui.width(who + "...", F_SAIRA_BOLD, 11.2f) > 64) who.pop_back(); who += "..."; w = ui.width(who, F_SAIRA_BOLD, 11.2f); }
      ui.text(X + dir * 56, Y + 22.5f, who, F_SAIRA_BOLD, 11.2f, Ink(s ? 0xffc42e : 0x3fd49a), s ? LEFT_ : RIGHT_, 0, 1);
      fat(X + dir * (61 + w), Y + 32, n, 26, WHITE, s ? LEFT_ : RIGHT_, -0.05f);
      continue;
    }
    fat(X + dir * 96, Y + 32, n, 26, WHITE, s ? LEFT_ : RIGHT_, -0.05f);
    Box e{X + dir * 73 - 17, Y + 3, 34, 34};
    if (ours) { Ink t = teamInk(s); ui.glow({e.x + 4, e.y + 4, 26, 26}, t.fade(0.34f), 12, 13); ui.pic(e, "sign-" + std::to_string(s), t.mixed(WHITE, 0.35f)); ui.pic(e.in(1.2f), "sign-" + std::to_string(s), WHITE); }
    else ui.pic(e, "sign-" + std::to_string(s), Ink(0x8fa2a8, 0.5f));
  }
  // what is played, to how many, how long is left: two plates with a corner off, the upper one's below, the lower one's above
  auto plate = [&](float y, float h, Ink t, Ink f, bool below) {
    const float n = 8;
    ui.panel({X - 51, below ? y : y + n, 102, h - n}, {below ? t : t.mixed(f, n / h), below ? t.mixed(f, 1 - n / h) : f});
    for (int i = 0; i < 16; i++) { float u = (i + 0.5f) / 16, k = 8 * (below ? u : 1 - u), at = (below ? h - n : 0) + n * u; ui.rect({X - 51 + k, y + at - n / 32, 102 - 2 * k, n / 16 + 0.05f}, t.mixed(f, at / h)); }
  };
  plate(Y, 16, Ink(0x08121a, 0.92f), Ink(0x08121a, 0.92f), true);
  plate(Y + 34.5f, 16, Ink(0x061a22, 0.95f), Ink(0x0e3e4c, 0.95f), false);
  float ts = 11;
  std::string name = MODES[p.mode].name;
  while (ts > 8 && ui.width(name, F_SAIRA_BOLD, ts) > 92) ts -= 0.5f;
  ui.textIn({X - 51, Y, 102, 15}, name, F_SAIRA_BOLD, ts, Ink(TEAL));
  std::string goal = std::to_string(p.board.goal) + (p.mode == M_BOMB ? " wins" : p.mode == M_WAR ? " tickets" : " kills");
  fat(X, Y + 28.6f, goal, 10.4f, WHITE, MID_, -0.02f);
  float left = p.board.phase == Match::WARMUP ? p.board.phaseT : p.mode == M_BOMB && p.board.bomb.s == Match::Bomb::ARMED ? p.board.bomb.t : p.board.clock;
  Ink ci = p.mode == M_BOMB && p.board.bomb.s == Match::Bomb::ARMED ? Ink(0xff6a4a) : left < 30 && p.board.phase == Match::PLAY ? Ink(0xffc44d) : WHITE;
  fat(X, Y + 47.6f, clockText(left), 15.6f, ci, MID_, -0.02f, 0);
  // how long everybody still has to stand where they are
  if (p.board.phase == Match::WARMUP && !p.board.waits && p.show == Play::LIVE) {
    float n = std::ceil(p.board.phaseT), u = n - p.board.phaseT, in = 1 - smooth(0, 0.22f, u), a = sat(u * 9) * (1 - 0.45f * smooth(0.6f, 1, u)), y = ui.H * 0.36f;
    ui.text(X, y - 62, "GET READY", F_OSWALD_LIGHT, 19, Ink(0xe6f3f8, 0.92f), MID_, 0.12f, 1.2f);
    ui.text(X, y + 8 * in, std::to_string((int)std::max(1.0f, n)), F_OSWALD, 66 * (1 + 0.35f * in), WHITE.fade(a), MID_, 0, 1.6f);
  }
}
void Hud::bombs(Play& p) {
  if (p.mode != M_BOMB) return;
  const float X = ui.W / 2, Y = 19;
  ui.text(X, Y - 5, "ROUND " + two(p.board.round), F_MICHROMA, 9, WHITE, MID_, 0, 1);
  // who is still up
  for (int s = 0; s < 2; s++) {
    int n = 0, up = 0;
    for (auto& q : p.pl) if (q.used && q.team == s) n++, up += q.alive;
    for (int i = 0; i < n; i++) {
      float x = X + (s ? 1 : -1) * (62 + i * 15.0f);
      bool on = i < up;
      ui.panel({x - 6, Y + 44, 12, 12}, {on ? Ink(0x8fe4ff) : Ink(0x2a0d0d, 0.9f), on ? Ink(0x1c6d86) : Ink(0x591717, 0.9f), 6, 1.4f, on ? Ink(0x124c60) : Ink(0xa51f1f, 0.8f)});
    }
  }
  std::string say;
  Ink bg{0x0e3440, 0.86f}, ink = WHITE;
  bool attack = p.mine.team == p.board.attackers;
  auto& B = p.board.bomb;
  if (p.show == Play::LIVE) {
    const Json& sites = p.map()->meta["arena"]["bomb"]["sites"];
    bool at = false;
    for (auto& s : sites.list()) if (std::hypot(s["x"].f() - p.mine.p.x, s["z"].f() - p.mine.p.z) < 3.3f) at = true;
    if (p.mine.bomb) { say = at ? (p.mine.actT > 0 ? "Arming" : "Hold " + settings.label(A_USE) + " to arm the bomb") : "You have the bomb"; bg = Ink(0xffb02e, 0.95f); ink = Ink(0x17130a); }
    else if (B.s == Match::Bomb::ARMED && !attack && dist(p.mine.p, B.p) < 1.9f) { say = p.mine.actT > 0 ? "Defusing" : "Hold " + settings.label(A_USE) + " to defuse"; bg = Ink(0x2fa8ff, 0.95f); ink = Ink(0x06121c); }
    else if (B.s == Match::Bomb::ARMED) { say = attack ? "The bomb is armed: hold it" : "The bomb is armed: defuse it"; bg = Ink(0x8f1f17, 0.9f); }
    else if (B.s == Match::Bomb::LIES && attack && p.board.phase == Match::PLAY && dist(p.mine.p, B.p) < 1.9f) { say = settings.label(A_USE) + "  Pick up the bomb"; bg = Ink(0xffb02e, 0.95f); ink = Ink(0x17130a); }
    else if (B.s == Match::Bomb::LIES && attack) say = B.fresh ? "The bomb lies in front of you" : "The bomb has been dropped";
  }
  if (!say.empty()) {
    float w = ui.width(say, F_SAIRA_BOLD, 13) + 24;
    ui.panel({X - w / 2, Y + 63, w, 21}, {bg, bg});
    ui.textIn({X - w / 2, Y + 63, w, 21}, say, F_SAIRA_BOLD, 13, ink);
  }
  if (p.mine.actT > 0 && p.show == Play::LIVE) {
    float k = sat(p.mine.actT / (p.mine.bomb ? 4.2f : 6.4f));
    // (right under what it says: the middle of the screen is the bomb's, its display has to be read)
    ui.rect({X - 110, Y + 88, 220, 7}, DARK);
    ui.rect({X - 109, Y + 89, 218 * k, 5}, p.mine.bomb ? Ink(0xffb02e) : Ink(0x3fb6ff));
  }
  // the two places, wherever they are
  const Json& sites = p.map()->meta["arena"]["bomb"]["sites"];
  for (int k = 0; k < (int)sites.size(); k++) {
    float x, y, l;
    if (!spot(p, {sites[k]["x"].f(), p.map()->meta["arena"]["level"].f(3) + 1.8f, sites[k]["z"].f()}, x, y, &l)) continue;
    bool lit = B.s == Match::Bomb::ARMED && B.site == k;
    ui.panel({x - 9, y - 9, 18, 18}, {lit ? Ink(0xc0291c, 0.95f) : Ink(0x101a20, 0.8f), lit ? Ink(0x7a140c, 0.95f) : Ink(0x101a20, 0.8f), 2, 1.3f, Ink(0xffffff, 0.85f)});
    ui.textIn({x - 9, y - 9, 18, 18}, k ? "B" : "A", F_SAIRA_BOLD, 13, WHITE);
    ui.text(x, y + 20, std::to_string((int)l) + "m", F_SAIRA, 10, Ink(0xdfe8ec), MID_, 0, 1);
  }
  if (B.s == Match::Bomb::LIES && attack) { float x, y, l; if (spot(p, B.p + vec3(0, 0.6f, 0), x, y, &l)) { ui.panel({x - 5, y - 5, 10, 10}, {Ink(0xffb02e), Ink(0xffb02e), 0, 0, {}, 0, PI / 4}); ui.text(x, y + 18, std::to_string((int)l) + "m", F_SAIRA, 10, WHITE, MID_, 0, 1); } }
}
// ---------------------------------------------------------------- the big war: whose each of the places is, the one we stand in, where they are
static const Ink OURS{0x2f8dff}, THEIRS{0xf0382a}, NOBODYS{0x9aa6ad};
void Hud::frontMark(float x, float y, float r, const FrontNow& f, int us, float a, bool picked) {
  const Ink c = f.owner < 0 ? NOBODYS : f.owner == us ? OURS : THEIRS;
  const float lit = f.fought ? 0.62f + 0.38f * std::sin(ui.time * 9) : 1;
  if (picked) { ui.glow({x - r - 5, y - r - 5, 2 * r + 10, 2 * r + 10}, Ink(0xffffff, 0.55f * a), 9, r + 5); ui.ring(x, y, r + 5.2f, 1.8f, Ink(0xffffff, a)); }
  ui.ring(x, y, r + 1.6f, r + 1.6f, Ink(0x050a0e, 0.80f * a));
  ui.ring(x, y, r - 2.2f, r - 2.2f, c.mixed(Ink(0x0a141b), f.owner < 0 ? 0.55f : 0.30f).fade(a * (0.55f + 0.45f * lit)));
  // (how far it is whose it is; and what the others have of it already)
  const float h = std::fabs(f.hold);
  if (h > 0.004f) ui.ring(x, y, r, 2.3f, (f.hold > 0) == (us == 1) ? OURS.mixed(WHITE, 0.25f).fade(a * lit) : THEIRS.mixed(WHITE, 0.20f).fade(a * lit), -PI / 2, -PI / 2 + TAU * std::min(1.0f, h));
  ui.textIn({x - r, y - r, 2 * r, 2 * r}, f.letter, F_SAIRA_BOLD, r * 1.28f, Ink(0xffffff, a));
}
void Hud::war(Play& p) {
  if (p.fronts.empty()) return;
  const float X = ui.W / 2, Y = 19;
  const int us = p.mine.team;
  // ---- all of them, in a row under the score
  const float r = 10.5f, step = 28, x0 = X - step * (p.fronts.size() - 1) / 2, y0 = Y + 66;
  for (size_t k = 0; k < p.fronts.size(); k++) frontMark(x0 + k * step, y0, r * ((int)k == p.mine.front ? 1.18f : 1.0f), p.fronts[k], us);
  float y = y0 + 20;
  const bool in = p.show == Play::LIVE && p.mine.front >= 0 && p.mine.front < (int)p.fronts.size();
  if (in) {
    // ---- the one we stand in: whose it gets to be, and how far that is
    const FrontNow& f = p.fronts[p.mine.front];
    const float hold = (us ? 1 : -1) * f.hold, w = 176;
    const bool full = f.owner == us && hold > 0.995f;
    const std::string say = f.fought && f.in[0] == f.in[1] ? "Fight for " + f.name : f.gains == us && !full ? "Taking " + f.name : f.gains >= 0 && f.gains != us ? "Losing " + f.name : f.owner == us ? f.name + " is ours" : f.name;
    ui.text(X, y + 9, say, F_SAIRA_BOLD, 13.5f, WHITE, MID_, 0, 1.2f);
    y += 14;
    if (!full) {
      ui.rect({X - w / 2 - 1, y - 1, w + 2, 6}, Ink(0x050a0e, 0.78f));
      const float k = std::fabs(hold);
      ui.rect({X - w / 2, y, w * k, 4}, hold > 0 ? OURS.mixed(WHITE, 0.15f) : THEIRS.mixed(WHITE, 0.10f));
      y += 10;
    } else y += 3;
  }
  // ---- one of them has changed hands
  if (p.frontT < 3.4f && !p.frontSay.empty()) {
    const float a = sat(p.frontT * 7) * sat((3.4f - p.frontT) * 2.4f), tw = ui.width(p.frontSay, F_SAIRA_BOLD, 14.5f) + 54;
    const Ink c = p.frontTeam == us ? OURS.mixed(WHITE, 0.42f) : THEIRS.mixed(WHITE, 0.38f);
    ui.shade({X - tw / 2, y + 1, tw / 2, 21}, Ink(0x06141a, 0), Ink(0x06141a, 0.66f * a)); ui.shade({X, y + 1, tw / 2, 21}, Ink(0x06141a, 0.66f * a), Ink(0x06141a, 0));
    ui.text(X, y + 16.5f, p.frontSay, F_SAIRA_BOLD, 14.5f, c.fade(a), MID_, 0, 1.2f);
  }
  if (p.show != Play::LIVE) return;
  // ---- where they are, over the land: the letter, how far it is
  const float aim = 1 - 0.78f * sat(stage.ads * 1.4f);
  for (size_t k = 0; k < p.fronts.size(); k++) {
    const FrontNow& f = p.fronts[k];
    if ((int)k == p.mine.front) continue;
    float x, y_, l;
    if (!spot(p, f.at + vec3(0, 9 + 0.035f * std::min(400.0f, dist(f.at, stage.cam.eye)), 0), x, y_, &l)) continue;
    // (not over what is in the middle of the screen, nor over the bar at its top)
    const float off = std::hypot(x - X, y_ - ui.H / 2), a = aim * (0.30f + 0.62f * smooth(50, 150, off)) * smooth(Y + 74, Y + 104, y_ + std::max(0.0f, std::fabs(x - X) - 130)), rr = clampv(11.0f - l * 0.006f, 7.6f, 10.5f);
    if (a < 0.03f) continue;
    frontMark(x, y_, rr, f, us, a);
    ui.text(x, y_ + rr + 12, std::to_string((int)l) + "m", F_SAIRA_BOLD, 10, Ink(0xeaf2f6, a), MID_, 0, 1);
  }
  // ---- off the field: back, or else
  if (p.mine.strayT > 0.15f) {
    const int n = std::max(0, (int)std::ceil(10 - p.mine.strayT));
    const float b = 0.75f + 0.25f * std::sin(ui.time * 8), yy = ui.H * 0.33f;
    ui.rect({0, 0, ui.W, ui.H}, Ink(0.25f, 0.02f, 0.0f, 0.10f + 0.022f * p.mine.strayT));
    ui.panel({X - 210, yy - 34, 420, 78}, {Ink(0x14090a, 0.80f), Ink(0x14090a, 0.80f), 0, 1.2f, Ink(0xff5a48, 0.7f * b)});
    ui.text(X, yy - 6, "BACK TO THE BATTLE", F_OSWALD, 27, Ink(0xff7a66, b), MID_, 0.04f, 1.5f);
    ui.text(X, yy + 29, "You have left the field: " + std::to_string(n), F_SAIRA_BOLD, 17, WHITE, MID_, 0, 1.2f);
  }
}
void Hud::info(Play& p, float fps) {
  int n = 0;
  for (auto& q : p.pl) n += q.used;
  float x = 12, y = 20;
  auto one = [&](const char* ico, const std::string& t, Ink c) { ui.pic({x, y - 9.5f, 11, 11}, ico, c); x += 14; x += ui.text(x, y, t, F_SAIRA, 11, c, LEFT_, 0, 1) + 13; };
  one("ico-people", std::to_string(n) + "/" + std::to_string(n), WHITE);
  one("ico-signal", std::to_string(std::max(1, p.mine.ping)) + " ms", Ink(0xc8ffd6));
  if (settings.showFps) one("ico-ecg", std::to_string((int)std::lround(fps)) + " fps", fps < 45 ? Ink(0xffc06a) : Ink(0xc8ffd6));
}

// ---------------------------------------------------------------- the map
void Hud::minimap(Play& p, Box b, float metres, bool all, bool blue) {
  const Json& A = p.map()->meta["arena"];
  float half = std::max(A["hx"].f(60), A["hz"].f(60)) + 6, W = 2 * half;
  std::string pic = "plan-" + p.mapId;
  One me = stage.eyes.who != NOONE && stage.eyes.who < (int)stage.now.size() ? stage.now[stage.eyes.who] : One();
  if (!(me.f & O_USED)) { me.p = p.mine.p; me.yaw = p.mine.yaw; }
  if (stage.eyes.live) me.yaw = stage.eyes.yaw;
  float cx = 0, cz = 0, mx = metres, mz = metres * b.h / b.w;
  const bool wide = p.map()->country();
  if (all && wide) { mx = std::max(2 * A["hx"].f(60) + (b.w < 1.3f * b.h ? -56 : 8), (2 * A["hz"].f(60) + 30) * b.w / b.h); mz = mx * b.h / b.w; cx = 0; cz = -8; }
  else if (all) { mx = mz = W; cx = cz = 0; }
  else { cx = clampv(me.p.x, -A["hx"].f(60) - 5 + mx / 2, A["hx"].f(60) + 5 - mx / 2); cz = clampv(me.p.z, -A["hz"].f(60) - 5 + mz / 2, A["hz"].f(60) + 5 - mz / 2); if (mx > 2 * A["hx"].f(60) + 10) cx = 0; if (mz > 2 * A["hz"].f(60) + 10) cz = 0; }
  auto at = [&](vec3 q, float& x, float& y) { x = b.x + ((q.x - cx) / mx + 0.5f) * b.w; y = b.y + ((q.z - cz) / mz + 0.5f) * b.h; return x > b.x + 2 && y > b.y + 2 && x < b.x + b.w - 2 && y < b.y + b.h - 2; };
  ui.rect(b, Ink(0x0a1116, 0.95f));
  float u0 = (cx - mx / 2 + half) / W, v0 = (cz - mz / 2 + half) / W;
  lastMap = {b, cx, cz, mx, mz};
  ui.clip(b);
  if (wide) ui.pic(b, pic, Ink(blue ? 0.86f : 0.94f, blue ? 0.93f : 0.96f, 1.0f, 0.97f), 0, blue ? 0.35f : 0.1f, {u0, v0, mx / W, mz / W});
  else ui.pic(b, pic, blue ? Ink(0.52f, 0.68f, 0.80f, 0.96f) : Ink(0.92f, 0.94f, 0.96f), 0, blue ? 0.92f : 0.35f, {u0, v0, mx / W, mz / W});
  float x, y;
  if (p.mode == M_BOMB) {
    const Json& sites = A["bomb"]["sites"];
    for (int k = 0; k < (int)sites.size(); k++) { at({sites[k]["x"].f(), 0, sites[k]["z"].f()}, x, y); x = clampv(x, b.x + 9, b.x + b.w - 9); y = clampv(y, b.y + 9, b.y + b.h - 9); ui.panel({x - 7, y - 7, 14, 14}, {Ink(0x101a20, 0.92f), Ink(0x101a20, 0.92f), 1, 1.2f, Ink(0xffb02e)}); ui.textIn({x - 7, y - 7, 14, 14}, k ? "B" : "A", F_SAIRA_BOLD, 11, WHITE); }
    auto& B = p.board.bomb;
    vec3 q = B.p;
    bool know = p.mine.team == p.board.attackers || B.s == Match::Bomb::ARMED;
    if (B.s == Match::Bomb::CARRIED && B.by < (int)stage.now.size()) q = stage.now[B.by].p;
    if (know && B.s <= Match::Bomb::ARMED && at(q, x, y)) ui.panel({x - 3.6f, y - 3.6f, 7.2f, 7.2f}, {Ink(0xff5a3a), Ink(0xff5a3a), 0, 0, {}, 0, PI / 4});
  }
  auto marks = [&] {
    // (how far each of them reaches, and its letter: at the edge, for those that lie further off)
    for (auto& f : p.fronts) {
      const bool in = at(f.at, x, y);
      const Ink c = f.owner < 0 ? NOBODYS : f.owner == p.mine.team ? OURS : THEIRS;
      const float R = f.r / mx * b.w;
      if (R > 4) { ui.ring(x, y, R, R, c.fade(0.13f)); ui.ring(x, y, R, 1.1f, c.mixed(WHITE, 0.2f).fade(0.75f)); }
      const float rr = all ? 11.0f : in ? 8.5f : 7.2f;
      frontMark(clampv(x, b.x + rr + 3, b.x + b.w - rr - 3), clampv(y, b.y + rr + 3, b.y + b.h - rr - 3), rr, f, p.mine.team, in ? 1 : 0.8f);
    }
  };
  // an arrow the way one looks
  auto arrow = [&](float yaw, float s, Ink edge, Ink ink) {
    float c = std::cos(-yaw), sn = std::sin(-yaw);
    for (int t = 0; t < 2; t++) { float k = t ? 1.0f : 1.35f; for (int i = 0; i < 9; i++) { float u = i / 8.0f, yy = mixf(-1.15f, 0.85f, u) * s * k, ww = 0.72f * s * k * u; float ax = x - ww * c - yy * sn, ay = y - ww * sn + yy * c, bx = x + ww * c - yy * sn, by = y + ww * sn + yy * c; ui.line(ax, ay, bx, by, 2.0f * s * k / 8 + 0.3f, t ? ink : edge); } }
  };
  // one's own side only: blue, and friends among them green; the three who go with us in white-edged ones
  const float small = wide ? 0.80f : 1;
  for (size_t i = 0; i < stage.now.size() && i < p.pl.size(); i++) {
    const One& o = stage.now[i];
    if (!(o.f & O_ALIVE) || (int)i == stage.eyes.who || p.mode == M_FFA || o.team != p.mine.team) continue;
    if (!at(o.p, x, y)) continue;
    bool shot = i < p.shotAt.size() && p.shotAt[i] < 0.25f;
    bool pal = p.pl[i].pal;
    const bool four = p.mode == M_WAR && p.pl[i].squad == p.mine.squad;
    arrow(o.yaw, (all ? 6.2f : 5.4f) * (four ? 1 : small), shot ? Ink(0xffd34d) : four ? Ink(0xffffff, 0.95f) : pal ? Ink(0x04240f, 0.95f) : Ink(0x06182c, 0.95f), pal ? Ink(0x35f07c) : Ink(0x4aa6ff));
  }
  // those of the other side somebody of ours has marked
  if (p.show == Play::LIVE) for (size_t i = 0; i < stage.now.size() && i < p.pl.size(); i++) {
    const One& o = stage.now[i];
    if (!(o.f & O_ALIVE) || (int)i == p.me || !(p.mode == M_FFA || o.team != p.mine.team) || !Match::knownTo(p.pl, p.mode == M_FFA, p.pl[i], p.me) || !at(o.p, x, y)) continue;
    arrow(o.yaw, all ? 6.6f : 5.8f, Ink(0x2a0402, 0.95f), Ink(0xff3226));
  }
  if (p.mode == M_WAR) marks();
  if (p.show == Play::LIVE || (me.f & O_ALIVE && stage.eyes.who != NOONE && (p.mode != M_FFA && me.team == p.mine.team))) {
    at(me.p, x, y);
    arrow(me.yaw, all ? 8.0f : 7.0f, Ink(0x101a20, 0.95f), WHITE);
  }
  ui.unclip();
}

bool Hud::onMap(vec3 q, float& x, float& y) const {
  const auto& l = lastMap;
  x = l.b.x + ((q.x - l.cx) / l.mx + 0.5f) * l.b.w; y = l.b.y + ((q.z - l.cz) / l.mz + 0.5f) * l.b.h;
  return l.b.has(x, y);
}

// ---------------------------------------------------------------- who got whom
void Hud::feed(Play& p) {
  float y = 128;
  for (auto& f : p.feed) {
    float a = sat((6 - f.t) * 2.5f) * sat(f.t * 8 + 0.2f), x = 16;
    if (f.mine) ui.shade({x - 8, y - 12, 300, 17}, Ink(0x0c2a34, 0.62f * a), Ink(0x0c2a34, 0));
    auto ink = [&](int t, const std::string& n) { return p.mode == M_FFA ? (n == p.mine.name ? Ink(0x6ff0d0, a) : Ink(0xf0c050, a)) : Ink(teamInk(t)).fade(a); };
    if (!f.by.empty()) x += ui.text(x, y, f.by, F_SAIRA_BOLD, 13, ink(f.byTeam, f.by), LEFT_, 0.01f, 1) + 12;
    if (gunPic({x, y - 13, 40, 17}, f.item ? f.item : guns.fists, Ink(1, 1, 1, a))) x += 40; else x += ui.text(x, y, f.by.empty() ? "fell" : "got", F_SAIRA, 12, Ink(0xc8d4d8, a), LEFT_, 0, 1);
    if (f.head) { x += 7; ui.pic({x, y - 11, 12, 12}, "ico-headshot", Ink(0xffc44d, a)); x += 12; }
    x += 12;
    ui.text(x, y, f.who, F_SAIRA_BOLD, 13, ink(f.whoTeam, f.who), LEFT_, 0.01f, 1);
    y += 19;
  }
}
void Hud::chat(Play& p) {
  float x = 17, y = ui.H - 100 - 7 * sat(apShown / 4);
  if (typing) {
    std::string who = typingTeam ? "Team" : "All";
    ui.panel({x, y - 15, 330, 20}, {Ink(0x081016, 0.86f), Ink(0x081016, 0.86f), 0, 1, Ink(TEAL, 0.7f)});
    float q = x + 6;
    q += ui.text(q, y - 1, who + ":", F_SAIRA_BOLD, 12, Ink(TEAL)) + 6;
    std::string t = line;
    while (ui.width(t, F_SAIRA, 12) > 270 && t.size() > 1) t.erase(0, 1);
    q += ui.text(q, y - 1, t, F_SAIRA, 12, WHITE);
    if (std::fmod(ui.time, 1.0f) < 0.55f) ui.rect({q + 1, y - 12, 1.4f, 13}, WHITE);
    y -= 24;
  }
  int shown = 0;
  for (auto it = p.chat.rbegin(); it != p.chat.rend() && shown < 6; ++it, shown++) {
    float a = typing ? 1 : sat((9 - it->t) * 1.5f);
    if (a <= 0) break;
    std::string say = (it->side ? "[Team] " : "") + it->text;
    auto rows = ui.wrap(say, F_SAIRA, 11.5f, 300);
    const bool badge = it->level > 0 && !it->system;
    const float in = badge ? 17 : 0, tag = it->watcher ? ui.width("WATCHING", F_SAIRA_BOLD, 8.5f) + 11 : 0;
    float h = 16.0f * rows.size() + 3, nw = ui.width(it->name, F_SAIRA_BOLD, 11.5f) + in + tag, w = nw + 14;
    for (auto& r : rows) w = std::max(w, nw + 18 + ui.width(r, F_SAIRA, 11.5f));
    y -= h + 2;
    ui.shade({x, y, w + 24, h}, Ink(0x0a0f12, 0.62f * a), Ink(0x0a0f12, 0.05f * a));
    Ink ni = it->system ? Ink(0xe2d94a, a) : it->watcher ? Ink(0xb9a6ff, a) : p.mode == M_FFA ? Ink(0xf0dca0, a) : teamInk(it->team).mixed(WHITE, 0.35f).fade(a);
    if (badge) rank(x + 5, y + 1.6f, 13, it->level, a, dashesOf(it->xp));
    if (tag > 0) { ui.panel({x + 5 + in, y + 3.5f, tag - 4, 11}, {Ink(0x4b3a8f, 0.9f * a), Ink(0x4b3a8f, 0.9f * a), 2}); ui.textIn({x + 5 + in, y + 3.5f, tag - 4, 11}, "WATCHING", F_SAIRA_BOLD, 8.5f, Ink(0xe6defF, a)); }
    ui.text(x + 6 + in + tag, y + 13, it->name + ":", F_SAIRA_BOLD, 11.5f, ni, LEFT_, 0, 1);
    for (size_t i = 0; i < rows.size(); i++) ui.text(x + 12 + nw, y + 13 + 16 * i, rows[i], F_SAIRA, 11.5f, Ink(0xf2f5f6, a), LEFT_, 0, 1);
  }
}

// ---------------------------------------------------------------- oneself
void Hud::panel(Play& p) {
  const Player& m = p.mine;
  const float x = 21, w = 245, h = 69, y = ui.H - 14 - h;
  ui.glass({x, y, w, h}, Ink(0x0d2e38, 0.35f), 0, 0.55f);
  ui.shade({x, y, w * 0.5f, h}, Ink(0x1d6172, 0.72f), Ink(0x17505f, 0.6f)); ui.shade({x + w * 0.5f, y, w * 0.5f, h}, Ink(0x17505f, 0.6f), Ink(0x17505f, 0.12f));
  ui.rect({x, y, 1.6f, h}, Ink(0x9af0fb, 0.9f)); ui.shade({x, y, w, 1.1f}, Ink(0x9af0fb, 0.75f), Ink(0x9af0fb, 0)); ui.shade({x, y + h - 1.1f, w, 1.1f}, Ink(0x9af0fb, 0.75f), Ink(0x9af0fb, 0));
  const char* man = m.st == LIES_DOWN ? "man-prone" : m.st == CROUCHES ? "man-crouch" : "man-stand";
  if (const Pic* q = ui.picture(man)) { float k = std::min(56.0f / q->w, 45.0f / q->h), pw = q->w * k, ph = q->h * k; Box b{x + 40 - pw / 2, y + 4 + (45 - ph) / 2, pw, ph}; ui.glow({b.x + pw * 0.2f, b.y + 6, pw * 0.6f, ph - 10}, Ink(0x4fd2ff, 0.18f), 12, 8); ui.pic(b, man, Ink(1, 1, 1, 0.98f)); }
  ui.text(x + 40, y + h - 7, [&] { std::string s = CLASSES_[clampv(m.klass, 0, 4)].name; for (auto& c : s) c = (char)toupper(c); return s; }(), F_MICHROMA, 8.6f, WHITE, MID_, 0, 1);
  // what is held, and what is in it
  const Carry& c = m.held();
  const GunDef* d = guns.of(c.item);
  ItemKind k = p.pl.empty() ? IK_NONE : !c.item ? IK_NONE : c.item == guns.hp || c.item == guns.sp ? IK_SHOT : c.item == guns.zap ? IK_ZAP : c.item == guns.torch ? IK_TORCH : c.item == guns.spy ? IK_SPY : guns.placed(c.item) || c.item == guns.c4 ? IK_THROW : d && d->melee ? IK_MELEE : d && d->thrown ? IK_THROW : IK_GUN;
  std::string name = c.item == guns.hp ? "HP shot" : c.item == guns.sp ? "SP shot" : guns.made(c.item) ? guns.made(c.item) : c.item == guns.grenade ? "Frag grenade" : d ? d->name : "";
  float ns = 10;
  while (ns > 7 && ui.width(name, F_MICHROMA, ns) > 140) ns -= 0.5f;
  ui.text(x + 84, y + 13, name, F_MICHROMA, ns, WHITE, LEFT_, -0.01f, 1);
  float R = x + w - 12;
  if (k == IK_GUN) {
    std::string sp = " / " + std::to_string(c.spare);
    float sw = ui.width(sp, F_MICHROMA, 12.5f, -0.02f);
    int full = guns.magOf(*d, c.parts);
    Ink a = c.mag == 0 ? Ink(0xff5a48) : c.mag < full && c.mag <= std::max(1, full / 4) ? Ink(0xffc44d) : WHITE;
    if (m.reloadT > 0) a = a.fade(0.55f);
    ui.text(R, y + 37, sp, F_MICHROMA, 12.5f, Ink(0xeaf6fa), RIGHT_, -0.02f, 1);
    ui.text(R - sw, y + 37, three(c.mag), F_MICHROMA, 24, a, RIGHT_, -0.03f, 1);
    if (m.reloadT > 0 && m.reloadAll > 0) ui.rect({R - 118, y + 40.5f, 118 * sat(1 - m.reloadT / m.reloadAll), 1.8f}, Ink(TEAL));
  } else if (k == IK_THROW || k == IK_SHOT) ui.text(R, y + 37, three(c.spare), F_MICHROMA, 24, WHITE, RIGHT_, -0.03f, 1);
  else if (k == IK_ZAP) ui.text(R, y + 36, m.helpT > 0 ? std::to_string((int)(100 * sat(m.helpT / HELP_T))) + "%" : "READY", F_MICHROMA, m.helpT > 0 ? 20 : 15, m.helpT > 0 ? Ink(0xffc44d) : Ink(0x35d07c), RIGHT_, -0.03f, 1);
  else if (k == IK_SPY) { int n = 0; for (auto& q : p.pl) n += q.used && q.spotT > 0 && q.spotBy == p.me; ui.text(R, y + 36, n ? std::to_string(n) + " MARKED" : "READY", F_MICHROMA, n ? 12 : 15, n ? Ink(0xffa03c) : Ink(0x35d07c), RIGHT_, -0.03f, 1); }
  else if (k == IK_TORCH) ui.text(R, y + 36, m.torch ? "LIT" : "READY", F_MICHROMA, 15, m.torch ? Ink(0x6fc2ff) : Ink(0x35d07c), RIGHT_, -0.03f, 1);
  else ui.text(R, y + 37, "---", F_MICHROMA, 20, Ink(0xeaf6fa, 0.5f), RIGHT_, -0.03f, 1);
  // health and breath, ten blocks each
  hpShown += (m.hp - hpShown) * ease(18, ui.dt); spShown += (m.stamina - spShown) * ease(20, ui.dt);
  hpLost = m.hp >= hpLost ? m.hp : hpLost + (m.hp - hpLost) * ease(3, ui.dt);
  auto bar = [&](float by, const char* t, float v, float lost, Ink a, Ink b) {
    const float bx = x + 105, bw = R - bx, g = 1.6f, one = (bw - g * 9) / 10;
    ui.text(bx - 5, by + 6.6f, t, F_MICHROMA, 8.4f, WHITE, RIGHT_, 0, 1);
    for (int i = 0; i < 10; i++) {
      float q = bx + i * (one + g), f = sat(v / 10 - i), l = sat(lost / 10 - i);
      ui.rect({q, by, one, 6.4f}, Ink(0x061014, 0.72f));
      if (l > f) ui.rect({q, by, one * l, 6.4f}, Ink(0xffe6d8, 0.85f));
      if (f > 0) { ui.panel({q, by, one * f, 6.4f}, {a, b}); }
    }
  };
  bool low = m.hp < 35;
  float pulse = low ? 0.75f + 0.25f * std::sin(ui.time * 9) : 1;
  bar(y + 45.5f, "HP", hpShown, hpLost, Ink(0xff5b4a, pulse), Ink(0xb3150d, pulse));
  bar(y + 55.5f, "SP", spShown, spShown, m.tired ? Ink(0x7f8c99) : Ink(0x6fb6ff), m.tired ? Ink(0x4c5762) : Ink(0x1f6fe0));
  // what his plates still take: over it all, only while he has any
  apShown += (m.armor - apShown) * ease(18, ui.dt);
  if (apShown > 0.5f) {
    const float by = y - 15, bx = x + 105, bw = R - bx, g = 1.6f, one = (bw - g * 9) / 10, a = sat(apShown / 4);
    ui.shade({x, by - 3, w, 13}, Ink(0x17505f, 0.72f * a), Ink(0x17505f, 0.2f * a)); ui.rect({x, by - 3, 1.6f, 13}, Ink(0xdfe9ee, a));
    ui.text(bx - 5, by + 6.6f, "ARMOR", F_MICHROMA, 8.4f, Ink(0xffffff, a), RIGHT_, 0, 1);
    for (int i = 0; i < 10; i++) { const float q = bx + i * (one + g), f = sat(apShown / ARMOR * 10 - i); ui.rect({q, by, one, 6.4f}, Ink(0x061014, 0.72f * a)); if (f > 0) ui.panel({q, by, one * f, 6.4f}, {Ink(0xf2f7fa, a), Ink(0x8fa3af, a)}); }
  }
  // the two badges
  float tx = x + w + 6, th = 30, ty = ui.H - 14 - th;
  ui.panel({tx, ty, 58, th}, {Ink(0x114a56, 0.92f), Ink(0x072028, 0.92f), 0, 1, Ink(0x2fa3b4)});
  ui.textIn({tx, ty + 3, 58, 11}, "CLOSED", F_MICHROMA, 7, Ink(0x7fe3ff)); ui.textIn({tx, ty + 13, 58, 14}, "BETA", F_MICHROMA, 11, WHITE);
  tx += 63;
  if (!profile.isVip()) tx -= 43; else {
  ui.panel({tx, ty, 38, th}, {Ink(0x705012, 0.94f), Ink(0x2c1e08, 0.94f), 0, 1, Ink(0xc79a35)});
  ui.pic({tx + 11, ty + 4, 16, 9.3f}, "vipcrown", Ink(0xffd34d)); ui.textIn({tx, ty + 13, 38, 14}, "VIP", F_MICHROMA, 10, Ink(0xffe9a8));
  }
  // friends are in it: everything counts twice
  if (m.gain > 1) {
    tx += 43;
    ui.panel({tx, ty, 58, th}, {Ink(0x0f5a35, 0.94f), Ink(0x062a18, 0.94f), 0, 1, Ink(0x35d07c)});
    ui.textIn({tx, ty + 3, 58, 11}, "FRIENDS", F_MICHROMA, 7, Ink(0x9dffc9)); ui.textIn({tx, ty + 13, 58, 14}, "2X XP", F_MICHROMA, 10, WHITE);
  }
}
void Hud::carried(Play& p) {
  bool up = p.listT < 2.2f && p.show == Play::LIVE;
  listA += ((up ? 1 : 0) - listA) * ease(up ? 26 : 9, ui.dt);
  if (listA < 0.01f) return;
  const Player& m = p.mine;
  float y = ui.H * 0.5f - 112, w = 181, x0 = ui.W - 11 - w + (1 - listA) * 34;
  for (int i = 0; i < SLOTS; i++) {
    const Carry& c = m.slot[i];
    bool on = i == m.cur, none = !c.item;
    float h = i < 2 ? 50 : 36, x = on ? x0 - 42 : x0;
    if (none && i > 4) continue;
    if (on) {
      ui.panel({x, y, w, h}, {Ink(0x145467, 0.92f * listA), Ink(0x0c3a49, 0.9f * listA), 3, 1.3f, Ink(0x8cf0f8, 0.85f * listA)});
      ui.glow({x, y, w, h}, Ink(0x3fd8f0, 0.10f * listA), 10, 3);
      ui.rect({x, y + 3, 2.4f, h - 6}, Ink(0xc8fffb, listA)); ui.rect({x + w - 2.4f, y + 3, 2.4f, h - 6}, Ink(0xc8fffb, listA));
    } else ui.shade({x, y, w, h}, Ink(0x0e3a46, 0), Ink(0x0e3a46, 0.72f * listA));
    ui.text(x + 9, y + 13, two(i + 1), F_MICHROMA, 9.4f, Ink(on ? 0xffffff : 0xcfe3e8, listA), LEFT_, 0, 1);
    if (!none) {
      gunPic({x + 34, y + 3, w - 46, h - 6}, c.item, Ink(1, 1, 1, listA * (on ? 1 : 0.86f)));
      if (i > 2 && c.spare > 0 && c.item != 0 && !c.mag) { std::string n = "+" + std::to_string(c.spare); ui.panel({x + 9, y + h - 15, ui.width(n, F_MICHROMA, 7.4f) + 6, 11}, {Ink(0x1f9fb6, listA), Ink(0x15788b, listA)}); ui.text(x + 12, y + h - 6.6f, n, F_MICHROMA, 7.4f, Ink(0xffffff, listA)); }
      // (put down: until he has another)
      if (guns.lays(c.item) && c.spare <= 0) ui.text(x + 9, y + h - 6.6f, std::to_string((int)std::ceil(std::max(0.0f, LAY_BACK - c.backT))) + "s", F_MICHROMA, 7.4f, Ink(0xffc44d, listA), LEFT_, 0, 1);
    }
    y += h + 5.6f;
  }
}

// ---------------------------------------------------------------- the middle of it
void Hud::aim(Play& p) {
  const float X = ui.W / 2, Y = ui.H / 2;
  if (stage.scoped && stage.me.item == guns.spy) {
    // (binoculars: two rounds of the world side by side, one into the other, and nothing in the middle of them)
    const float r = ui.H * 0.47f, off = ui.H * 0.31f;
    for (int s = -1; s <= 1; s += 2) {
      ui.clip({s < 0 ? 0 : X, 0, X, ui.H});
      ui.ring(X + s * off, Y, r + ui.W, ui.W, Ink(0, 0, 0, 1));
      for (int k = 0; k < 6; k++) ui.ring(X + s * off, Y, r + 1, 3.0f + k * 3.0f, Ink(0, 0, 0, 0.16f));
      ui.unclip();
    }
  } else if (stage.scoped) {
    // the scope's own picture: a disc of the world, black round it, its hair lines
    float r = ui.H * SCOPE_R;
    ui.ring(X, Y, r + ui.W, ui.W, Ink(0, 0, 0, 1));
    ui.ring(X, Y, r + 1.5f, 5, Ink(0x05070a)); ui.ring(X, Y, r - 3, 1, Ink(0x6d7a80, 0.25f));
    for (int s = -1; s <= 1; s += 2) { ui.line(X + s * r, Y, X + s * r * 0.36f, Y, 3, Ink(0x0a0d10)); ui.line(X, Y + s * r, X, Y + s * r * 0.36f, 3, Ink(0x0a0d10)); }
    ui.line(X - r * 0.36f, Y, X + r * 0.36f, Y, 1, Ink(0x0a0d10)); ui.line(X, Y - r * 0.36f, X, Y + r * 0.36f, 1, Ink(0x0a0d10));
    for (int i = 1; i < 5; i++) ui.line(X - 4, Y + i * r * 0.07f, X + 4, Y + i * r * 0.07f, 1, Ink(0x0a0d10));
    ui.ring(X, Y, 1.8f, 1.8f, Ink(0xff3a24));
  } else if (p.show == Play::LIVE && stage.ads < 0.6f && stage.me.item != guns.spy && !(stage.me.f & O_SPRINT) && !p.mine.actT && p.mine.helpT <= 0) {
    const GunDef* d = guns.of(stage.me.item);
    bool gun = d && !d->melee && !d->thrown;
    float a = 1 - sat(stage.ads * 2.5f), g = gun ? clampv(std::tan(stage.spread) / std::tan(stage.cam.fov / 2) * ui.H / 2, 3.0f, 170.0f) : 4;
    Ink c{0x3cf05a, a}, o{0, 0, 0, 0.75f * a};
    if (d && d->pellets > 1) ui.ring(X, Y, g + 2, 1.6f, c.fade(0.85f));
    float l = 8.5f, w = 2.3f;
    for (int s = -1; s <= 1; s += 2) {
      float x = s < 0 ? X - g - l : X + g, y = s < 0 ? Y - g - l : Y + g;
      ui.rect({x - 1, Y - w / 2 - 1, l + 2, w + 2}, o); ui.rect({x, Y - w / 2, l, w}, c);
      ui.rect({X - w / 2 - 1, y - 1, w + 2, l + 2}, o); ui.rect({X - w / 2, y, w, l}, c);
    }
    ui.rect({X - 1.4f, Y - 1.4f, 2.8f, 2.8f}, c.fade(0.8f));
  }
  // what a round of ours did
  if (p.markT < 0.42f && p.show == Play::LIVE) {
    bool dead = p.markKind == 2;
    float u = p.markT / (dead ? 0.42f : 0.26f);
    if (u < 1) {
      float a = 1 - u * u, in = 7 + 5 * smooth(0, 0.25f, u), out = in + (dead ? 11 : 8);
      Ink c = dead ? Ink(0xff3b28, a) : p.markHead ? Ink(0xffd23e, a) : Ink(0xffffff, a);
      for (int k = 0; k < 4; k++) { float t = PI / 4 + k * PI / 2, cx = std::cos(t), cy = std::sin(t); ui.line(X + cx * (in - 0.7f), Y + cy * (in - 0.7f), X + cx * (out + 0.7f), Y + cy * (out + 0.7f), dead ? 4.4f : 3.6f, Ink(0, 0, 0, 0.7f * a)); ui.line(X + cx * in, Y + cy * in, X + cx * out, Y + cy * out, dead ? 2.8f : 2, c); }
    }
  }
  if (p.dropHold > 0.05f && p.dropHold <= 1) { ui.ring(X, Y + 46, 13, 3, Ink(0, 0, 0, 0.5f)); ui.ring(X, Y + 46, 13, 3, WHITE, -PI / 2, -PI / 2 + TAU * p.dropHold); ui.text(X, Y + 72, "Drop", F_SAIRA_BOLD, 11, WHITE, MID_, 0, 1); }
  if (p.show == Play::LIVE) {
    const Carry& c = p.mine.held();
    const GunDef* d = guns.of(c.item);
    if (d && !d->melee && !d->thrown && p.mine.reloadT <= 0) {
      if (c.mag == 0 && c.spare == 0) ui.text(X, Y + 58, "NO AMMO", F_SAIRA_BOLD, 13, Ink(0xff6a55), MID_, 0.04f, 1);
      else if (c.spare > 0 && c.mag < guns.magOf(*d, c.parts) && c.mag <= std::max(1, guns.magOf(*d, c.parts) / 5)) { float a = 0.65f + 0.35f * std::sin(ui.time * 7); std::string t = "Reload"; float w = ui.width(t, F_SAIRA_BOLD, 13); keyCap(X - w / 2 - 20, Y + 54, settings.label(A_RELOAD), 10, a); ui.text(X - w / 2 + 2, Y + 58.5f, t, F_SAIRA_BOLD, 13, Ink(0xffe2b0, a), LEFT_, 0.02f, 1); }
    }
    if (p.mine.spotT > 0 && p.mine.guardT <= 0) { const std::string t = "They have marked you"; ui.text(X, ui.H * 0.76f, t, F_SAIRA_BOLD, 13, Ink(0xffa03c, sat(p.mine.spotT * 1.5f) * (0.7f + 0.3f * std::sin(ui.time * 6))), MID_, 0.02f, 1); }
    if (p.mine.guardT > 0 && !p.devSafe && p.mine.actT <= 0 && p.board.phase != Match::WARMUP) ui.text(X, ui.H * 0.76f, "Protected " + std::to_string((int)std::ceil(p.mine.guardT)), F_SAIRA_BOLD, 13, Ink(0x9fe8ff), MID_, 0.02f, 1);
  }
}
// green over one's own, red over whoever is in sight; a name and a badge over the one looked at
void Hud::heads(Play& p) {
  int eyes = stage.eyes.who;
  int ours = eyes != NOONE && eyes < (int)stage.now.size() ? stage.now[eyes].team : p.mine.team;
  auto tri = [&](float x, float y, float s, Ink c) {
    for (int i = 0; i < 6; i++) { float u = i / 5.0f; ui.rect({x - s * (1 - u) - 1.2f, y + s * 1.25f * u - 1.2f, 2 * s * (1 - u) + 2.4f, s * 0.25f + 2.2f}, Ink(0, 0, 0, 0.5f * c.a)); }
    for (int i = 0; i < 6; i++) { float u = i / 5.0f; ui.rect({x - s * (1 - u), y + s * 1.25f * u, 2 * s * (1 - u) + 0.5f, s * 0.25f + 0.4f}, c); }
  };
  for (size_t i = 0; i < stage.now.size() && i < p.pl.size(); i++) {
    const One& o = stage.now[i];
    if (!(o.f & O_USED) || !(o.f & O_ALIVE) || (int)i == eyes) continue;
    bool foe = p.mode == M_FFA || o.team != ours;
    // (marked: seen through anything, by all of the side that knows of him)
    const bool boxed = (p.show == Play::LIVE || p.show == Play::WATCH) && (foe ? p.gm.esp > 0 || (int)i == p.gmHeld || (int)i == p.gmOver : p.gm.esp > 1 || (int)i == p.gmHeld || (int)i == p.gmOver);   // (a game master sees everybody)
    const bool marked = boxed || (foe && p.show == Play::LIVE && Match::knownTo(p.pl, p.mode == M_FFA, p.pl[i], p.me));
    const bool inSight = p.show == Play::LIVE && i < p.seenT.size() && p.seenT[i] < 0.28f;
    if (marked) {
      const float a = boxed ? 1 : sat(p.pl[i].spotT * 1.5f);
      const u32 tone = foe ? 0xff2a1e : 0x3f9dff;
      const vec3 head = stage.headOf((int)i);
      float x, y, l;
      if (boxed || (stage.scoped && stage.me.item == guns.spy)) {
        // (all of him, through whatever he is behind)
        const bool flat = o.st == LIES_DOWN;
        const float half = flat ? 0.80f : 0.43f, top = std::max(0.45f, head.y - o.p.y + 0.31f);
        float x0 = 1e9f, y0 = 1e9f, x1 = -1e9f, y1 = -1e9f;
        int n = 0;
        for (int k = 0; k < 8; k++) if (spot(p, o.p + vec3(k & 1 ? half : -half, k & 2 ? top : -0.04f, k & 4 ? half : -half), x, y, &l)) x0 = std::min(x0, x), x1 = std::max(x1, x), y0 = std::min(y0, y), y1 = std::max(y1, y), n++;
        if (n > 3) {
          const Box b{x0, y0, std::max(6.0f, x1 - x0), std::max(9.0f, y1 - y0)};
          ui.panel({b.x - 1.2f, b.y - 1.2f, b.w + 2.4f, b.h + 2.4f}, {Ink(0, 0, 0, 0), Ink(0, 0, 0, 0), 0, 3.6f, Ink(0, 0, 0, 0.55f * a)});
          ui.panel(b, {Ink(tone, 0.09f * a), Ink(tone, 0.09f * a), 0, boxed ? 1.4f : 2.0f, Ink(tone, a)});
          if (boxed) { const float hp = sat(p.pl[i].hp / 100); ui.rect({b.x - 6, b.y, 3, b.h}, Ink(0, 0, 0, 0.7f)); ui.rect({b.x - 6, b.y + b.h * (1 - hp), 3, b.h * hp}, Ink(0xff3b28).mixed(Ink(0x45e06a), hp)); }
          ui.text(b.x + b.w / 2, b.y - 6, p.pl[i].name, F_SAIRA_BOLD, 12, Ink(0xffd0c8, a), MID_, 0, 1.2f);
          ui.text(b.x + b.w / 2, b.y + b.h + 14, std::to_string((int)l) + "m", F_SAIRA_BOLD, 11, foe ? Ink(0xff8a7c, a) : Ink(0xa9d2ff, a), MID_, 0, 1.2f);
        }
      } else if (spot(p, head + vec3(0, 0.34f, 0), x, y, &l)) {
        const float s = clampv(9.0f - l * 0.025f, 6.0f, 9.0f);
        tri(x, y - s * 1.5f, s, Ink(0xff2f22, a));
        if (l > 12) ui.text(x, y - s * 1.5f - 5, std::to_string((int)l) + "m", F_SAIRA_BOLD, 10.5f, Ink(0xffd0c8, a), MID_, 0, 1);
      }
      continue;
    }
    if (foe && !inSight) continue;
    float x, y, l;
    if (!spot(p, stage.headOf((int)i) + vec3(0, 0.34f, 0), x, y, &l)) continue;
    const bool four = p.mode == M_WAR && !foe && i < p.pl.size() && p.pl[i].squad == p.mine.squad;
    if (p.mode == M_WAR && !foe && l > (four ? 400.0f : 95.0f)) continue;
    float a = foe ? 1 - sat((p.seenT[i] - 0.12f) * 6) : p.mode == M_WAR && !four ? 0.85f * sat((95 - l) / 40) : l > 60 ? 0.65f : 0.95f, s = clampv(7.5f - l * 0.045f, 4.2f, 7.0f);
    const bool pal = !foe && p.pl[i].pal;
    Ink c = foe ? Ink(0xff2f22, a) : pal ? Ink(0x35f07c, a) : Ink(0x3f9dff, a);   // (enemies red, our own blue, friends green)
    tri(x, y - s * 1.5f, s, c);
    float off = std::hypot(x - ui.W / 2, y + 18 - ui.H / 2);
    bool near = off < (foe ? 46 : 95) || (!foe && l < 7);
    if (!near) continue;
    const Player& q = p.pl[i];
    float na = a * (1 - sat((off - (foe ? 30 : 70)) / 25) * (l < 7 && !foe ? 0 : 1));
    if (na < 0.03f) continue;
    std::string lv = std::to_string(q.level);
    float nw = ui.width(q.name, F_SAIRA_BOLD, 12), lw = ui.width(lv, F_SAIRA_BOLD, 10), all = nw + 5 + 12 + 3 + lw, tx = x - all / 2, ty = y - s * 1.5f - 6;
    ui.text(tx, ty, q.name, F_SAIRA_BOLD, 12, foe ? Ink(0xffd0c8, na) : pal ? Ink(0xd8ffe6, na) : Ink(0xe0efff, na), LEFT_, 0, 1);
    rank(tx + nw + 5, ty - 10.5f, 12, q.level, na);
    ui.text(tx + nw + 20, ty - 0.5f, lv, F_SAIRA_BOLD, 10, Ink(0xe8eef0, na), LEFT_, 0, 1);
  }
  // for a medic: whom he can still bring back, how far off they lie and how much time there is
  if (p.show == Play::LIVE && p.mine.kit.medic && p.mode != M_FFA) for (auto& q : p.pl) {
    if (!q.used || q.alive || q.id == p.me || q.team != p.mine.team || q.downT < 0.7f || (q.downT > DOWN_T && q.helpedBy == NOONE)) continue;
    float x, y, l;
    if (!spot(p, q.fell + vec3(0, 0.75f, 0), x, y, &l) || l > 45) continue;
    const float left = sat(1 - q.downT / DOWN_T), a = q.helpedBy != NOONE && q.helpedBy != p.me ? 0.4f : l > 25 ? 0.7f : 0.95f, r = 10;
    const Ink c = left < 0.35f ? Ink(0xff5a3c, a) : Ink(0x35d07c, a);
    ui.panel({x - r, y - r, 2 * r, 2 * r}, {Ink(0x07161a, 0.85f * a), Ink(0x07161a, 0.85f * a), 4, 1.4f, c});
    ui.rect({x - 2, y - 6, 4, 12}, c); ui.rect({x - 6, y - 2, 12, 4}, c);
    ui.rect({x - r, y + r + 3, 2 * r, 3}, Ink(0, 0, 0, 0.6f * a)); ui.rect({x - r, y + r + 3, 2 * r * left, 3}, c);
    ui.text(x, y + r + 17, std::to_string((int)l) + "m", F_SAIRA, 10, Ink(0xe6f3ee, a), MID_, 0, 1);
    if (l < 12) ui.text(x, y - r - 5, q.name, F_SAIRA_BOLD, 11.5f, Ink(0xd8ffe6, a), MID_, 0, 1);
  }
  // the charges of one's own side, so that nobody walks into them
  for (auto& t : stage.thrown) {
    if (!t.how || t.how > 2 || t.by >= p.pl.size() || (t.by != eyes && (p.mode == M_FFA || p.pl[t.by].team != ours))) continue;
    float x, y, l;
    // (over a flare, their own sign: whoever put it there comes back there)
    if (t.item == guns.insert) {
      if (!spot(p, t.p + vec3(0, 0.74f, 0), x, y, &l) || l > 120) continue;
      const int side = p.pl[t.by].team & 1;
      const float s = clampv(175.0f / std::max(l, 0.8f), 14.0f, 78.0f), a = 0.92f * (0.94f + 0.06f * std::sin(ui.time * 9));
      const Box e{x - s / 2, y - s / 2, s, s};
      if (p.mode == M_FFA) { ui.pic(e, "sign-0", Ink(0.86f, 0.92f, 0.88f, a)); continue; }
      ui.glow(e.in(s * 0.24f), Ink(0.01f, 0.05f, 0.02f, 0.42f * a), s * 0.34f, s * 0.24f); ui.pic({e.x + s * 0.02f, e.y + s * 0.03f, s, s}, "sign-" + std::to_string(side), Ink(0.01f, 0.05f, 0.02f, 0.75f * a)); ui.pic(e, "sign-" + std::to_string(side), Ink(0.88f, 0.94f, 0.90f, a));
      if (t.by == eyes && l > 6) ui.text(x, y + s / 2 + 11, std::to_string((int)l) + "m", F_SAIRA_BOLD, 10.5f, Ink(0xd8ffe0, a), MID_, 0, 1);
      continue;
    }
    if (!spot(p, t.p + vec3(0, t.item == guns.claymore ? 0.44f : 0.30f, 0), x, y, &l) || l > 25) continue;
    float s = clampv(1.1f - l / 45, 0.62f, 1.1f);
    gunPic({x - 15 * s, y - 17 * s, 30 * s, 17 * s}, t.item, t.item == guns.c4 ? Ink(1, 1, 1, 0.92f * sat((25 - l) / 4)) : Ink(0x9dffc9, 0.92f * sat((25 - l) / 4)), t.item == guns.c4 ? 0.0f : 0.6f);
  }
}

// ---------------------------------------------------------------- what a kill was worth
void Hud::gains(Play& p) {
  if (p.gainT > 4.6f) return;
  const float X = ui.W / 2, R = X + 38;
  float all = p.gainT > 4.2f ? sat(1 - (p.gainT - 4.2f) / 0.35f) : 1, y = ui.H * 0.61f;
  float top = y;
  for (size_t i = 0; i < p.gains.size(); i++) {
    const ScoreLine& g = p.gains[i];
    float h = g.big ? 24 : 18.4f, s = g.big ? 20.8f : 14.4f, in = sat(g.t / 0.12f), a = all * in * (g.t > 3.9f ? sat((4.2f - g.t) / 0.3f) : 1), pop = 1 + 0.16f * (1 - sat(g.t / 0.16f));
    std::string t = g.text + " " + thousands(g.n);
    for (auto& c : t) c = (char)toupper((u8)c);
    ui.text(R + (1 - in) * 14, y + h * 0.5f + s * 0.35f, t, F_SAIRA_BOLD, s * pop, g.big ? Ink(0xf6d24a, a) : Ink(0xffffff, a), RIGHT_, 0.005f, 1.2f);
    y += h;
  }
  // the sum of them, a skull, a stroke for each kill
  float sx = R + 14, sy = top + 15;
  ui.pic({sx, sy - 11, 14, 14}, "ico-skull", Ink(1, 1, 1, all));
  float w = ui.text(sx + 19, sy + 2, thousands(p.gainShown), F_SAIRA_BOLD, 19, Ink(1, 1, 1, all), LEFT_, 0, 1.2f);
  for (int i = 0; i < std::min(8, p.gainKills); i++) ui.rect({sx + 24 + w + i * 5.0f, sy - 10, 1.9f, 12}, Ink(1, 1, 1, all));
  if (p.mine.gain > 1) ui.text(sx + 30 + w + std::min(8, p.gainKills) * 5.0f, sy + 2, "2x", F_SAIRA_BOLD, 15, Ink(0x35f07c, all), LEFT_, 0, 1.2f);
  // and the level it goes to
  LevelAt was = levelAt(p.xpWas), now = levelAt(p.xpNow);
  if (now.level != was.level) was = {now.level, 0, now.need};
  float f0 = was.frac(), f1 = now.frac(), go = f0 + (f1 - f0) * smooth(0.25f, 0.95f, p.gainT);
  if (p.gainT < 0.02f && barShown > f0) f0 = std::min(f1, barShown);
  barShown = go;
  std::string from = "Level " + std::to_string(now.level), to = std::to_string(std::min(LEVELS, now.level + 1));
  const float bw = 240, fw = ui.width(from, F_SAIRA_BOLD, 13.6f), tw = ui.width(to, F_SAIRA_BOLD, 13.6f), full = 30.4f + 8 + fw + 8 + bw + 8 + tw, by = y + 9.6f + 17;
  float lx = X - full / 2;
  rank(lx, by - 17, 28.5f, now.level, all, dashesOf(p.xpNow));
  lx += 38.4f;
  ui.text(lx, by + 5, from, F_SAIRA_BOLD, 13.6f, Ink(1, 1, 1, all), LEFT_, 0, 1.2f);
  lx += fw + 8;
  ui.rect({lx - 0.8f, by - 4, bw + 1.6f, 8}, Ink(0xffffff, 0.24f * all)); ui.rect({lx, by - 3.2f, bw, 6.4f}, Ink(0x080a0d, 0.82f * all));
  ui.rect({lx, by - 3.2f, bw * go, 6.4f}, Ink(0xfff3c4, all)); ui.rect({lx, by - 3.2f, bw * std::min(go, was.frac()), 6.4f}, Ink(0xd99a24, all));
  ui.text(lx + bw + 8, by + 5, to, F_SAIRA_BOLD, 13.6f, Ink(1, 1, 1, all), LEFT_, 0, 1.2f);
  ui.text(X, by + 27, thousands(now.into) + " / " + thousands(now.need), F_SAIRA_BOLD, 11.2f, Ink(0xdfe4e9, all), MID_, 0, 1.2f);
}
void Hud::banner(Play& p) {
  auto& b = p.banner;
  if (b.place && b.t < b.dur) {
    // where we are: its name in wide letters over a stroke of the brush
    float a = sat(b.t / 0.35f) * sat((b.dur - b.t) / 0.6f), X = ui.W / 2, Y = ui.H * 0.335f, open = smooth(0, 0.5f, b.t);
    std::string t = upper_(b.title);
    float w = ui.width(t, F_OSWALD_LIGHT, 54, 0.24f), sw = ui.width(b.sub, F_OSWALD_LIGHT, 16, 0.08f);
    auto brush = [&](float y, float h, float half, float dark, u32 seed) {
      int n = std::max(4, (int)(h / 2.6f));
      for (int i = 0; i < n; i++) {
        float u = (i + 0.5f) / n, l = half * open * (1 + 0.075f * ((hashU32(seed + i * 7) & 255) / 255.0f - 0.35f)) - std::fabs(u - 0.5f) * 26, r = half * open * (1 + 0.075f * ((hashU32(seed + i * 13 + 5) & 255) / 255.0f - 0.35f)) - std::fabs(u - 0.5f) * 26;
        if (l + r > 0) ui.rect({X - l, y + i * h / n, l + r, h / n + 0.4f}, Ink(0x0c0e11, dark * a));
      }
    };
    brush(Y - 43, 56, w / 2 + 52, 0.74f, 11); brush(Y + 19, 22, sw / 2 + 26, 0.74f, 77);
    ui.text(X, Y, t, F_OSWALD_LIGHT, 54, Ink(0xf3ece0, a), MID_, 0.24f, 1);
    ui.text(X, Y + 36, b.sub, F_OSWALD_LIGHT, 16, Ink(0xd9d2c4, a), MID_, 0.08f, 1);
    return;
  }
  if (b.t > b.dur || b.title.empty()) return;
  float in = sat(b.t / 0.18f), a = in * sat((b.dur - b.t) / 0.4f), y = ui.H * 0.205f, X = ui.W / 2;
  Ink c = b.team >= 0 && p.mode != M_FFA ? teamInk(b.team).mixed(WHITE, 0.25f) : WHITE;
  float w = std::max(ui.width(b.title, F_OSWALD, 30, 0.02f), ui.width(b.sub, F_SAIRA, 14)) + 150;
  ui.shade({X - w / 2, y - 31, w / 2, 58}, Ink(0x06141a, 0), Ink(0x06141a, 0.62f * a)); ui.shade({X, y - 31, w / 2, 58}, Ink(0x06141a, 0.62f * a), Ink(0x06141a, 0));
  std::string t = b.title;
  for (auto& q : t) q = (char)toupper((u8)q);
  ui.text(X, y, t, F_OSWALD, 30 + 6 * (1 - in), c.fade(a), MID_, 0.02f, 1.5f);
  ui.text(X, y + 19, b.sub, F_SAIRA, 14, Ink(0xdce8ec, a), MID_, 0.01f, 1);
}
void Hud::hurt(Play& p) {
  const float X = ui.W / 2, Y = ui.H / 2;
  for (auto& h : p.hurts) {
    vec3 d = h.at - stage.cam.eye, f = rotate(stage.cam.rot, {0, 0, -1}), r = rotate(stage.cam.rot, {1, 0, 0});
    float an = std::atan2(d.x * r.x + d.z * r.z, d.x * f.x + d.z * f.z), a = sat(1 - h.t / 1.6f) * std::min(1.0f, 0.45f + h.much * 0.02f), m = an - PI / 2;
    ui.ring(X, Y, 118, 9, Ink(0xe8240f, a), m - 0.30f, m + 0.30f); ui.ring(X, Y, 121, 3, Ink(0xffb0a0, a), m - 0.22f, m + 0.22f);
  }
}
static void skip(float x, float y) { x -= 34; x += keyCap(x, y - 15, "Space", 10.5f) + 7; ui.text(x, y - 11, "Skip", F_OSWALD_LIGHT, 14.4f, WHITE, LEFT_, 0, 1); }
// Somebody's own card: their name, their picture in its border, the strip they picked beside it, and at its right the badge of their rank with its dashes over their
// level. x: its middle, bottom: its lower edge, s: how large
void Hud::card(Play& p, const Player& q, float x, float bottom, float s, float a) {
  const float pw = 73.6f * s, aw = 320 * s, rw = 62.4f * s, gap = 6.4f * s, all = pw + gap + aw + gap + rw, cx = x - all / 2, cy = bottom - pw;
  Ink w = WHITE.fade(a);
  ui.text(cx, cy - 9 * s, q.name, F_OSWALD, 17.6f * s, w, LEFT_, 0, 1.2f);
  ui.pic({cx, cy, pw, pw}, "pic-" + std::to_string(clampv(q.pic, 0, 11)), w); ui.pic({cx, cy, pw, pw}, "border-" + std::to_string(clampv(q.border, 0, 9)), w);
  Box art{cx + pw + gap, cy, aw, pw};
  std::string strip = "strip-" + std::to_string(clampv(q.card, 0, 9));
  if (const Pic* c = ui.picture(strip)) { float k = std::max(art.w / c->w, art.h / c->h), u = art.w / (c->w * k), v = art.h / (c->h * k); ui.pic(art, strip, w, 0, 0, {(1 - u) / 2, (1 - v) / 2, u, v}); }
  // (a light that goes across it now and then)
  float g = std::fmod(ui.time, 5.5f) / 5.5f;
  if (g > 0.55f && g < 0.85f) { float sx = art.x - 60 + (art.w + 60) * smooth(0.55f, 0.85f, g); ui.clip(art); ui.shade({sx, art.y, 26, art.h}, Ink(1, 1, 1, 0), Ink(1, 1, 1, 0.30f * a)); ui.shade({sx + 26, art.y, 26, art.h}, Ink(1, 1, 1, 0.30f * a), Ink(1, 1, 1, 0)); ui.unclip(); }
  float rx = art.x + aw + gap + rw / 2;
  rank(rx - 17 * s, cy + 3 * s, 34 * s, q.level, a, dashesOf(q.xpAll));
  ui.text(rx, cy + 63 * s, std::to_string(q.level), F_OSWALD, 20 * s, (p.mode == M_FFA ? Ink(0xffc542) : teamInk(q.team)).fade(a), MID_, 0, 1.2f);
}
// How many look on: ourselves, and those of the lobby who have picked the same one. Each of them looks for a minute or two and then at somebody else, and whoever plays
// well has more of them.
static int viewers(const Player& q) {
  const int odds = clampv(5 + q.kills * 2 - q.deaths / 2, 3, 38);
  int n = 1;
  for (auto& who : social.here) {
    const u32 h = hashU32((u32)hashStr(who));
    const float every = 70 + (float)(h % 60);
    n += who != q.name && (int)(hashU32(h ^ (u32)hashStr(q.name) ^ ((u32)((ui.time + (float)(h % 997)) / every) * 2654435761u)) % 100) < odds;
  }
  return n;
}
void Hud::down(Play& p, float y) {
  if (p.spect || p.mine.alive || p.mode == M_FFA || p.board.phase != Match::PLAY || (p.mine.downT > DOWN_T && p.mine.helpedBy == NOONE)) return;
  std::string t;
  if (p.mine.helpedBy != NOONE) t = p.pl[p.mine.helpedBy].name + " is reviving you";
  else {
    float best = 30;
    for (auto& q : p.pl) if (q.used && q.alive && q.kit.medic && q.team == p.mine.team && dist(q.p, p.mine.fell) < best) best = dist(q.p, p.mine.fell), t = "Medic " + q.name + " is " + std::to_string((int)best) + " m away";
  }
  if (t.empty()) return;
  const float w = ui.width(t, F_SAIRA_BOLD, 14) + 46, x = ui.W / 2 - w / 2, left = p.mine.helpedBy != NOONE ? sat(p.pl[p.mine.helpedBy].helpT / HELP_T) : sat(1 - p.mine.downT / DOWN_T);
  const Ink c(0x35d07c);
  ui.panel({x, y, w, 27}, {Ink(0x07161a, 0.92f), Ink(0x07161a, 0.92f), 3, 1.2f, c});
  ui.rect({x + 16, y + 6, 4, 12}, c); ui.rect({x + 12, y + 10, 12, 4}, c);
  ui.text(x + 33, y + 17, t, F_SAIRA_BOLD, 14, WHITE, LEFT_, 0, 1);
  ui.rect({x + 2, y + 23, (w - 4) * left, 2.5f}, c);
}
void Hud::recorder(Play& p) {
  float W = ui.W, H = ui.H, k = sat(p.replayAt);
  if (p.show != Play::REPLAY) {
    // the end of a match, shown to everybody alike: whose it was at the top, and at the foot their card, so that all of them see who that is
    ui.panel({0, 0, W, 116}, {Ink(0, 0, 0, 0.58f), Ink(0, 0, 0, 0)}); ui.panel({0, H - 170, W, 170}, {Ink(0, 0, 0, 0), Ink(0, 0, 0, 0.72f)});
    ui.text(W / 2, 49, p.show == Play::MVP ? "MVP" : "FINAL KILL", F_OSWALD, 32, WHITE, MID_, 0.06f, 1.4f);
    if (p.watching != NOONE && p.watching < (int)p.pl.size()) {
      const Player& q = p.pl[p.watching];
      ui.text(W / 2, 77, q.name, F_OSWALD_LIGHT, 18.4f, p.mode == M_FFA ? Ink(0xffc542) : teamInk(q.team), MID_, 0, 1.2f);
      float in = smooth(0, 0.35f, p.showT);
      card(p, q, W / 2, H - 22 + 40 * (1 - in), 1.25f, in);
    }
    skip(W / 2, H * 0.66f);
    return;
  }
  // dark at its edges, fine lines over it all
  ui.shade({0, 0, W * 0.16f, H}, Ink(0, 0, 0, 0.62f), Ink(0, 0, 0, 0)); ui.shade({W * 0.84f, 0, W * 0.16f, H}, Ink(0, 0, 0, 0), Ink(0, 0, 0, 0.62f));
  ui.panel({0, 0, W, 96}, {Ink(0, 0, 0, 0.66f), Ink(0, 0, 0, 0)}); ui.panel({0, H - 150, W, 150}, {Ink(0, 0, 0, 0), Ink(0, 0, 0, 0.78f)});
  for (float y = 0; y < H; y += 3) ui.rect({0, y, W, 0.8f}, Ink(0, 0, 0, 0.10f));
  ui.text(51, 60, "KILL CAM", F_OSWALD_LIGHT, 43, WHITE, LEFT_, 0.02f, 1);
  float bx = 51, bw = W - 102;
  ui.rect({bx, 75, bw, 6}, Ink(0xeef1f2, 0.22f)); ui.rect({bx, 75, bw * k, 6}, Ink(0xeef1f2));
  for (float c : {0.015f, 0.045f, 0.10f}) ui.rect({bx + bw * c, 75, 2.4f, 6}, Ink(0x10161a));
  // a frame, how long is left of it
  float x0 = 78, x1 = W - 78, y0 = 104, y1 = H - 148, cw = (x1 - x0) * 0.17f, ch = (y1 - y0) * 0.30f;
  Ink e{0xeef1f2, 0.85f};
  for (int i = 0; i < 4; i++) { float x = i & 1 ? x1 : x0, y = i & 2 ? y1 : y0; ui.rect({i & 1 ? x - cw : x, y - 0.8f, cw, 1.6f}, e); ui.rect({x - 0.8f, i & 2 ? y - ch : y, 1.6f, ch}, e); }
  if (std::fmod(ui.time, 1.0f) < 0.5f) ui.panel({x0 + 16, y0 + 18, 9, 9}, {Ink(0xff4a3a), Ink(0xff4a3a), 4.5f});
  ui.text(x0 + 32, y0 + 28, "REPLAY", F_SAIRA_BOLD, 17, Ink(0xff4a3a), LEFT_, 0, 1);
  float left = p.replayLen * (1 - k);
  char t[24];
  std::snprintf(t, sizeof t, "0:%02d.%d", (int)left, (int)(left * 10) % 10);
  ui.text(W / 2, y0 + 28, t, F_SAIRA_BOLD, 17, WHITE, MID_, 0, 1);
  int who = p.killer;
  if (who == NOONE || who >= (int)p.pl.size()) return;
  const Player& q = p.pl[who];
  {
    ui.text(x1 - 16, y0 + 28, "Victim: " + p.mine.name, F_SAIRA, 15, WHITE, RIGHT_, 0, 1);
    // us, in the picture
    float x, y;
    if (p.me < (int)stage.now.size() && spot(p, stage.headOf(p.me) + vec3(0, 0.4f, 0), x, y)) {
      bool down = !(stage.now[p.me].f & O_ALIVE);
      ui.panel({x - 24, y - 22, 48, 17}, {down ? Ink(0xe0341f) : Ink(0xffcb2e), down ? Ink(0xe0341f) : Ink(0xffcb2e), 8});
      ui.textIn({x - 24, y - 22, 48, 17}, "You", F_SAIRA_BOLD, 12.5f, down ? WHITE : Ink(0x14171b));
      ui.rect({x - 26, y - 1, 52, 4}, Ink(0x080a0d, 0.8f)); ui.rect({x - 26, y - 1, 52 * sat(stage.now[p.me].hp / 100), 4}, Ink(0xffcb2e));
    }
    const GunDef* d = guns.of(p.killedBy);
    ui.text(x0 + 132, H - 114, "Killed with: " + (p.killedBy == guns.grenade ? std::string("Frag grenade") : d ? d->name : "?"), F_OSWALD_LIGHT, 15, WHITE, MID_, 0, 1);
    if (const Tex* g = gallery.weapon(p.killedBy, p.killedParts, p.killedPaint)) ui.tex({x0 + 20, H - 100, 224, 224.0f * Gallery::GH / Gallery::GW}, g->srv); else gunPic({x0 + 20, H - 92, 224, 74}, p.killedBy);
    struct Tile { std::string n, what; bool head; };
    std::vector<Tile> how;
    if (p.killedFar > 1) how.push_back({std::to_string((int)std::lround(p.killedFar)) + " m", "Distance", false});
    if (p.killedHits > 0) how.push_back({std::to_string(p.killedHits), p.killedHits == 1 ? "Hit" : "Hits", false});
    if (p.killedHead) how.push_back({"", "Headshot", true});
    float hx = x1 - how.size() * 86.4f + 9.6f;
    for (auto& t : how) {
      Box q{hx, H - 95, 76.8f, 71};
      ui.panel(q, {t.head ? Ink(0xd99a24) : Ink(0x59616b), t.head ? Ink(0x7d5410) : Ink(0x353a41)});
      if (t.head) ui.pic({q.x + 18, q.y + 6, 41, 41}, "mark-head"); else ui.textIn({q.x, q.y, q.w, 53}, t.n, F_OSWALD, 24, WHITE);
      ui.rect({q.x, q.y + 53, q.w, 18}, Ink(0x080a0c, 0.72f)); ui.textIn({q.x, q.y + 53, q.w, 18}, t.what, F_OSWALD_LIGHT, 11.2f, WHITE);
      hx += 86.4f;
    }
    card(p, q, W / 2, H - 17.6f, 1);
    skip(W / 2, H * 0.66f);
  }
}

// ---------------------------------------------------------------- everybody, side by side
void Hud::scoreboard(Play& p, float a) {
  if (a < 0.01f) return;
  bool ffa = p.mode == M_FFA;
  std::vector<const Player*> l[2];
  int first = ffa ? 0 : p.mine.team;                       // (our own side is the left one)
  for (auto& q : p.pl) if (q.used) l[ffa ? 0 : q.team == first ? 0 : 1].push_back(&q);
  for (auto& v : l) std::sort(v.begin(), v.end(), [](const Player* m, const Player* n) { return m->kills != n->kills ? m->kills > n->kills : m->deaths != n->deaths ? m->deaths < n->deaths : m->id < n->id; });
  size_t rows = std::max(l[0].size(), l[1].size());
  bool end = p.show == Play::ENDED;
  // (sixty a side: two columns for each, and at the end the best of them, ourselves always among those)
  const bool many = !ffa && rows > 20;
  if (many && end) for (auto& v : l) if (v.size() > 40) { const Player* us = nullptr; for (size_t k = 40; k < v.size(); k++) if (v[k]->id == p.me) us = v[k]; v.resize(40); if (us) v[39] = us; }
  if (many) rows = (std::max(l[0].size(), l[1].size()) + 1) / 2;
  const float W = std::min(ui.W - 40, ffa ? 620.0f : 1110.0f), x = (ui.W - W) / 2;
  float rh = std::min(ffa ? 36.0f : 39.0f, (ui.H - (end ? 330 : 190)) / std::max<size_t>(1, rows)), all = 42 + 8 + 3 + 48 + rows * rh + 8;
  float y = std::max(end ? 92.0f : 74.0f, ui.H * (end ? 0.45f : 0.43f) - all / 2);
  ui.panel({x, y, W, 42}, {Ink(0x20384b, 0.98f * a), Ink(0x101d29, 0.98f * a), 0, 1, Ink(0x446a86, a)});
  ui.text(x + 18, y + 27, std::string(MODES[p.mode].name) + " \xC2\xB7 " + p.mapName, F_OSWALD_LIGHT, 17, Ink(1, 1, 1, a));
  ui.text(x + W - 18, y + 26.5f, MODES[p.mode].goal, F_OSWALD_LIGHT, 14.5f, Ink(0x8fb0c6, a), RIGHT_);
  y += 50;
  const float cw = ffa ? W : (W - 10) / 2;
  for (int s = 0; s < (ffa ? 1 : 2); s++) {
    float cx = x + s * (cw + 10), cy = y;
    int team = ffa ? 0 : s ? 1 - first : first;
    Ink t = ffa ? Ink(0x4fc3f2) : teamInk(team);
    ui.panel({cx, cy, cw, 3 + 48 + rows * rh + 8}, {Ink(0x080e15, 0.93f * a), Ink(0x080e15, 0.93f * a), 0, 1, Ink(0x2c4458, a)});
    ui.rect({cx, cy, cw, 3}, t.fade(a));
    cy += 3;
    if (!ffa) { ui.glow({cx + 20, cy + 10, 30, 28}, t.fade(0.5f * a), 14, 8); ui.pic({cx + 14, cy + 3, 42, 42}, "sign-" + std::to_string(team), Ink(0xffffff, a)); }
    ui.text(cx + (ffa ? 16 : 85), cy + 32, ffa ? std::string("Free-for-all") : std::string(TEAMS[team].name) + " \xC2\xB7 " + std::to_string(p.board.score[team]), F_OSWALD, 20, t.fade(a));
    if (many) {
      const float half_ = cw / 2;
      ui.rect({cx + 1, cy + 47, cw - 2, 1}, Ink(0x2c4458, a));
      static const char* H3[3] = {"K", "A", "D"};
      for (int c = 0; c < 2; c++) for (int i = 0; i < 3; i++) ui.text(cx + (c + 1) * half_ - 14 - (2 - i) * 31.0f, cy + 41, H3[i], F_OSWALD_LIGHT, 12, Ink(0x8fb0c6, a), RIGHT_);
      const float fs = clampv(rh * 0.74f, 9.5f, 13.0f);
      for (size_t k = 0; k < l[s].size(); k++) {
        const Player* q = l[s][k];
        const int c = (int)(k / rows);
        const float bx = cx + c * half_, by = cy + 48 + (k % rows) * rh, na = q->alive || end ? a : a * 0.5f, ty = by + rh / 2 + fs * 0.36f, is = rh * 0.72f;
        const bool me = q->id == p.me, four = p.mode == M_WAR && s == 0 && q->squad == p.mine.squad;
        if (me) { ui.shade({bx + 1, by, half_ - 2, rh}, Ink(0x1b4663, a), Ink(0x173a53, a)); ui.rect({bx + 1, by, 3, rh}, Ink(0x4fc3f2, a)); }
        else if (four) ui.rect({bx + 1, by, half_ - 2, rh}, Ink(0x1d5a3a, 0.55f * a));
        else if (!(k % rows & 1)) ui.rect({bx + 1, by, half_ - 2, rh}, Ink(0x203446, 0.4f * a));
        rank(bx + 9, by + rh / 2 - is * 0.60f, is, q->level, na, dashesOf(q->xpAll));
        ui.text(bx + 15 + is, ty, ui.cut(q->name, F_OSWALD_LIGHT, fs, half_ - 125 - is), F_OSWALD_LIGHT, fs, Ink(1, 1, 1, na));
        const int V[3] = {q->kills, q->assists, q->deaths};
        for (int i = 0; i < 3; i++) ui.text(bx + half_ - 14 - (2 - i) * 31.0f, ty, std::to_string(V[i]), F_OSWALD_LIGHT, fs, Ink(1, 1, 1, na), RIGHT_);
      }
      continue;
    }
    static const char* H[4] = {"Ping", "Kills", "Assists", "Deaths"};
    auto col = [&](int i) { return cx + cw - 16 - (3 - i) * 54.0f; };
    for (int i = 0; i < 4; i++) ui.text(col(i), cy + 30, H[i], F_OSWALD_LIGHT, 13, Ink(0x8fb0c6, a), RIGHT_);
    ui.rect({cx + 1, cy + 47, cw - 2, 1}, Ink(0x2c4458, a));
    cy += 48;
    int n = 0;
    for (auto* q : l[s]) {
      bool me = q->id == p.me;
      if (me) { ui.shade({cx + 1, cy, cw - 2, rh}, Ink(0x1b4663, a), Ink(0x173a53, a)); ui.rect({cx + 1, cy, 3, rh}, Ink(0x4fc3f2, a)); }
      else if (!(n & 1)) ui.rect({cx + 1, cy, cw - 2, rh}, Ink(0x203446, 0.4f * a));
      n++;
      float ty = cy + rh / 2 + 5.8f, na = q->alive || end ? a : a * 0.5f, is = std::min(24.0f, rh * 0.64f);
      rank(cx + 12, cy + rh / 2 - is * 0.60f, is, q->level, na, dashesOf(q->xpAll));
      ui.text(cx + 50, ty, ui.cut(q->name, F_OSWALD_LIGHT, 16.5f, cw - 300), F_OSWALD_LIGHT, 16.5f, Ink(1, 1, 1, na));
      const int V[4] = {q->ping, q->kills, q->assists, q->deaths};
      for (int i = 0; i < 4; i++) ui.text(col(i), ty, std::to_string(V[i]), F_OSWALD_LIGHT, 16.5f, Ink(1, 1, 1, na), RIGHT_);
      cy += rh;
    }
  }
}

void Hud::draw(Play& p, float fps) {
  if (p.show == Play::NONE || p.show == Play::LOADING || !p.map()) return;
  if (p.then()) { recorder(p); return; }
  if (p.show == Play::ENDED || p.gm.clean) return;
  if (p.show != Play::FALLING && p.show != Play::JOIN) heads(p);
  if (p.show == Play::LIVE) { aim(p); hurt(p); }
  if (!p.classScreen) { top(p); bombs(p); if (p.mode == M_WAR) war(p); info(p, fps); }
  // (one of ours at our feet)
  if (p.show == Play::LIVE && !p.classScreen && p.mine.kit.medic && (p.mine.helpT > 0 || p.board.help != NOONE)) {
    const int k_ = p.mine.helpT > 0 ? p.mine.helps : p.board.help;
    const std::string who = k_ != NOONE && k_ < (int)p.pl.size() ? p.pl[k_].name : "";
    const float X = ui.W / 2, y = ui.H * 0.62f;
    if (p.mine.helpT > 0) {
      ui.text(X, y + 4, "Reviving " + who, F_SAIRA_BOLD, 14, WHITE, MID_, 0, 1.5f);
      ui.rect({X - 100, y + 12, 200, 8}, DARK); ui.rect({X - 99, y + 13, 198 * sat(p.mine.helpT / HELP_T), 6}, Ink(0x35d07c));
    } else {
      const bool out = p.mine.held().item == guns.zap;
      const std::string k = settings.label(out ? A_USE : A_SLOT9), t = out ? "Hold to revive " + who : "Take out the defibrillator to revive " + who;
      const float a = ui.width(k, F_SAIRA_BOLD, 14) + 14, w = a + 9 + ui.width(t, F_SAIRA_BOLD, 14), x = X - w / 2;
      ui.panel({x, y, a, 22}, {Ink(0x35d07c, 0.95f), Ink(0x35d07c, 0.95f), 3}); ui.textIn({x, y, a, 22}, k, F_SAIRA_BOLD, 14, Ink(0x06180f));
      ui.text(x + a + 9, y + 16, t, F_SAIRA_BOLD, 14, WHITE, LEFT_, 0, 1.5f);
    }
  }
  if (p.show == Play::LIVE && !p.classScreen && p.tookT < 2.4f) ui.text(ui.W / 2, ui.H * 0.845f, p.tookText, F_SAIRA_BOLD, 14, Ink(0xbdf3d2, sat((2.4f - p.tookT) * 2)), MID_, 0, 1.5f);
  if (p.show == Play::WATCH && !p.classScreen) down(p, ui.H * 0.7f);
  // (what is there to be used, where one stands and looks)
  const bool blows = p.board.charged && p.mine.held().item == guns.c4 && p.mine.switchT <= 0;
  if (p.show == Play::LIVE && !p.classScreen && (p.board.panel || p.board.take || blows)) {
    const std::string k = settings.label(p.board.panel || p.board.take ? A_USE : p.mine.held().spare > 0 ? A_AIM : A_FIRE), t = p.board.panel ? "Cut the power" : p.board.take == guns.c4 ? "Pick up C4" : p.board.take ? "Pick up the flare" : "Detonate";
    const float a = ui.width(k, F_SAIRA_BOLD, 14) + 14, w = a + 9 + ui.width(t, F_SAIRA_BOLD, 14), x = ui.W / 2 - w / 2, y = ui.H * (p.board.take == guns.insert ? 0.70f : 0.62f);
    ui.panel({x, y, a, 22}, {Ink(0xf2f6f8, 0.95f), Ink(0xf2f6f8, 0.95f), 3}); ui.textIn({x, y, a, 22}, k, F_SAIRA_BOLD, 14, Ink(0x101a20));
    ui.text(x + a + 9, y + 16, t, F_SAIRA_BOLD, 14, WHITE, LEFT_, 0, 1.5f);
  }
  if (!p.classScreen) {
    // the map round the top right corner
    const float s = 162;
    Box m{ui.W - 14 - s, 14, s, s};
    ui.panel({m.x - 2.4f, m.y - 2.4f, s + 4.8f, s + 4.8f}, {Ink(0x060c10, 0.92f), Ink(0x060c10, 0.92f), 0, 0.9f, Ink(0x4e8c9e, 0.75f)});
    minimap(p, m, (p.map()->country() ? 170 : 46) / p.mapZoom, false, true);
    float y = m.y + s + 2.4f;
    ui.rect({m.x - 2.4f, y, s + 4.8f, 17}, Ink(0x1e2c32, 0.92f));
    float x = m.x + 3;
    auto cap = [&](const std::string& k) { float w = std::max(11.0f, ui.width(k, F_SAIRA_BOLD, 9.5f) + 5); ui.rect({x, y + 3, w, 11}, Ink(0x2bb8cc)); ui.textIn({x, y + 3, w, 11}, k, F_SAIRA_BOLD, 9.5f, WHITE); x += w + 3; };
    x += ui.text(x, y + 12, "Zoom in/out:", F_SAIRA, 9.6f, Ink(0xdfe8ec)) + 4;
    cap(settings.label(A_ZOOMIN)); cap(settings.label(A_ZOOMOUT));
    std::string em = "Entire map:";
    float w = ui.width(em, F_SAIRA, 9.6f), kw = std::max(11.0f, ui.width(settings.label(A_MAP), F_SAIRA_BOLD, 9.5f) + 5);
    x = m.x + s - 1 - kw - 4 - w;
    ui.text(x, y + 12, em, F_SAIRA, 9.6f, Ink(0xdfe8ec)); x += w + 4;
    cap(settings.label(A_MAP));
    // who looks on while we play: how many, and for a while after one of them has come or gone, who
    if (!crowd.here.empty()) {
      float cy = y + 25;
      const std::string n = std::to_string(crowd.here.size()) + " watching you";
      const float cw = ui.width(n, F_SAIRA_BOLD, 11.5f) + 28, a = std::max(p.boardUp ? 1.0f : 0.0f, sat((7 - crowd.since) * 2)), r = m.x + s + 2.4f;
      ui.panel({r - cw, cy, cw, 18}, {Ink(0x4b3a8f, 0.88f), Ink(0x33276a, 0.88f), 2});
      ui.pic({r - cw + 7, cy + 3.5f, 11, 11}, "ico-eye", WHITE); ui.textIn({r - cw + 22, cy, cw - 26, 18}, n, F_SAIRA_BOLD, 11.5f, WHITE, LEFT_);
      cy += 22;
      if (a > 0.01f) for (auto it = crowd.here.rbegin(); it != crowd.here.rend(); ++it) {
        const float nw = ui.width(it->name, F_SAIRA_BOLD, 11.5f);
        ui.shade({r - nw - 46, cy, nw + 46, 18}, Ink(0x0a0f12, 0), Ink(0x0a0f12, 0.7f * a));
        rank(r - nw - 26, cy + 1.6f, 13, people.level(it->name), a, dashesOf(people.xpOf(it->name)));
        ui.text(r - 6, cy + 13, it->name, F_SAIRA_BOLD, 11.5f, Ink(0xd9cfff, a), RIGHT_, 0, 1);
        cy += 19;
      }
    }
    feed(p); chat(p);
    if (p.show == Play::LIVE) { panel(p); carried(p); }
    gains(p); banner(p);
  }
  if (p.spect && p.show == Play::WATCH && p.watching != NOONE && p.watching < (int)p.pl.size()) {
    // whom we have come to see
    const Player& q = p.pl[p.watching];
    const float X = ui.W / 2, H = ui.H, s = 0.86f, w = 468.8f * s, l = X - w / 2, wide = w / 2 + 70;
    ui.shade({X - wide, H - 170, wide, 138}, Ink(0x06141a, 0), Ink(0x06141a, 0.74f)); ui.shade({X, H - 170, wide, 138}, Ink(0x06141a, 0.74f), Ink(0x06141a, 0));
    card(p, q, X, H - 76, s);
    // (over it at the right: what he holds, or that he is down)
    const GunDef* d = guns.of(q.held().item);
    ui.text(l + w, H - 147, q.alive ? d ? d->name : "" : p.mode == M_BOMB ? "Down for this round" : "Down. Back in a moment", F_SAIRA_BOLD, 13, Ink(q.alive ? 0xcfdade : 0xff9d84), RIGHT_, 0, 1);
    // under it: how he does, and how many look on
    const struct { const char* what; int n; Ink c; } CELLS[3] = {{"KILLS", q.kills, Ink(0x7fe8ff)}, {"DEATHS", q.deaths, Ink(0xff9d84)}, {"VIEWERS", viewers(q), Ink(0xffd97a)}};
    const float cw = (w - 12) / 3;
    for (int i = 0; i < 3; i++) {
      Box b{l + i * (cw + 6), H - 70, cw, 32};
      ui.panel(b, {Ink(0x0b1c25, 0.92f), Ink(0x0b1c25, 0.92f), 2, 1, Ink(0x3a6170, 0.8f)});
      ui.rect({b.x, b.y, 2.5f, b.h}, CELLS[i].c);
      if (i == 2) ui.pic({b.x + 11, b.y + 10, 12, 12}, "ico-eye", Ink(0xb9ccd8));
      ui.textIn({b.x + (i == 2 ? 28.0f : 11.0f), b.y, b.w - 40, b.h}, CELLS[i].what, F_SAIRA_BOLD, 11.5f, Ink(0xb9ccd8), LEFT_, 0.04f);
      ui.textIn({b.x, b.y, b.w - 11, b.h}, std::to_string(CELLS[i].n), F_OSWALD, 20, CELLS[i].c, RIGHT_);
    }
    const std::string t = "Left click: next player   Right click: the one before   " + settings.label(A_CHAT) + ": chat   Esc: leave";
    const float tw = ui.width(t, F_SAIRA, 12) / 2 + 40;
    ui.shade({X - tw, H - 30, tw, 21}, Ink(0x06141a, 0), Ink(0x06141a, 0.72f)); ui.shade({X, H - 30, tw, 21}, Ink(0x06141a, 0.72f), Ink(0x06141a, 0));
    ui.text(X, H - 15.5f, t, F_SAIRA, 12, Ink(0xd3e0e6), MID_, 0, 1);
  } else if (p.show == Play::WATCH && !p.classScreen && p.watching != NOONE && p.watching < (int)p.pl.size()) {
    const Player& q = p.pl[p.watching];
    float X = ui.W / 2, y = ui.H - 74;
    ui.shade({X - 170, y, 170, 44}, Ink(0x06141a, 0), Ink(0x06141a, 0.7f)); ui.shade({X, y, 170, 44}, Ink(0x06141a, 0.7f), Ink(0x06141a, 0));
    ui.text(X, y + 15, "Watching", F_SAIRA, 11, Ink(0x9fc8d4), MID_, 0.02f, 1);
    ui.text(X, y + 34, q.name, F_SAIRA_BOLD, 18, p.mode == M_FFA ? WHITE : teamInk(q.team).mixed(WHITE, 0.2f), MID_, 0, 1);
    if (p.mode == M_BOMB) ui.text(X, y + 56, "Click for the next one. You are back next round", F_SAIRA, 11, Ink(0xcfdade), MID_, 0, 1);
  }
  if (p.bigMap && !p.classScreen) {
    float s = std::min(ui.H - 120, ui.W - 120), sw = p.map()->country() ? std::min(ui.W - 80, (s - 30) * 1.322f) : s;
    Box b{ui.W / 2 - sw / 2, p.map()->country() ? 100.0f : 70.0f, sw, p.map()->country() ? s - 30 : s};
    ui.panel({b.x - 3, b.y - 3, b.w + 6, b.h + 6}, {Ink(0x060c10, 0.95f), Ink(0x060c10, 0.95f), 0, 1, Ink(0x4e8c9e, 0.8f)});
    minimap(p, b, 0, true, true);
    ui.text(b.x + 10, b.y + 22, p.mapName, F_SAIRA_BOLD, 15, WHITE, LEFT_, 0, 1);
  }
  boardA += ((p.boardUp ? 1 : 0) - boardA) * ease(24, ui.dt);
  scoreboard(p, boardA);
}

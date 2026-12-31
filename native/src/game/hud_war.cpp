// The big war, over the picture of it: both sides' flags and tickets, the points in a row, the one we stand in, our squad, and the land on a chart.
#include "hud.h"
#include "settings.h"

static const Ink WHITE{1, 1, 1, 1}, BLUE{0x62b6ff}, RED{0xff6250}, GREEN{0x6df27e}, INK{0x0a1016};
static const char* const ICONS[5] = {"cls-assault", "cls-scout", "cls-medic", "cls-sniper", "cls-heavy"};

const char* Hud::squadName(int k) {
  static const char* const N[] = {"ALPHA", "BRAVO", "CHARLIE", "DELTA", "ECHO", "FOXTROT", "GOLF", "HOTEL", "INDIA", "JULIET", "KILO", "LIMA", "MIKE", "NOVEMBER", "OSCAR", "PAPA", "QUEBEC", "ROMEO", "SIERRA", "TANGO", "UNIFORM", "VICTOR", "WHISKEY", "XRAY", "YANKEE", "ZULU"};
  return N[(size_t)std::max(0, k) % std::size(N)];
}
// the United States, Russia: it stirs a little, as in a wind
void Hud::flag(Box b, int team, float a) {
  constexpr int N = 13;
  const float w = b.w / N;
  for (int i = 0; i < N; i++) {
    const float u = (i + 0.5f) / N, way = u * 5.4f - ui.time * 2.2f, y = b.y + std::sin(way) * b.h * 0.07f * (0.3f + 0.7f * u), dark = 0.16f - 0.16f * std::cos(way);
    auto part = [&](float v0, float v1, u32 c) { ui.rect({b.x + i * w, y + b.h * v0, w + 0.12f, b.h * (v1 - v0) + 0.06f}, Ink(c).mixed(Ink(0, 0, 0), dark).fade(a)); };
    if (team) { part(0, 1 / 3.0f, 0xf4f4f2); part(1 / 3.0f, 2 / 3.0f, 0x1f4fa8); part(2 / 3.0f, 1, 0xd3261c); continue; }
    part(0, 1, 0xf2f0ec);
    for (int s = 0; s < 7; s++) part(s * 2 / 13.0f, (s * 2 + 1) / 13.0f, 0xc4233a);
    if (u < 0.41f) {
      part(0, 7 / 13.0f, 0x2c3c7c);
      for (int s = 0; s < 3; s++) { const float d = b.h * 0.055f; ui.rect({b.x + (i + 0.5f) * w - d / 2, y + b.h * (0.09f + 0.155f * s + (i & 1 ? 0.07f : 0)) - d / 2, d, d}, Ink(1, 1, 1, 0.92f * a)); }
    }
  }
}
// a small triangle that points left (-1) or right (1)
static void wedge(float x, float y, float s, float dir, Ink c) {
  constexpr int N = 7;
  for (int i = 0; i < N; i++) { const float u = (i + 0.5f) / N, h = s * (1 - u); ui.rect({x + dir * s * 1.5f * i / N - (dir < 0 ? s * 1.5f / N : 0), y - h, s * 1.5f / N + 0.1f, h * 2}, c); }
}
void Hud::orders(float x, float y, float r, float a) {
  const float s = r * 0.40f;
  wedge(x - r - s * 2.3f, y, s, 1, GREEN.fade(a)); wedge(x + r + s * 2.3f, y, s, -1, GREEN.fade(a));
}
// one of the points with its letter: a blue square is ours, a red diamond theirs, a disc nobody's, or fought over
void Hud::frontMark(float x, float y, float r, const FrontNow& f, int us, float a, bool picked) {
  const bool open = f.owner < 0 || f.fought, ours = f.owner == us;
  const float beat = f.fought ? 0.60f + 0.40f * std::sin(ui.time * 8) : 1;
  if (open) {
    const Ink e = f.owner < 0 ? Ink(0xe4ebef) : ours ? BLUE : RED;
    ui.ring(x, y, r + 1.4f, r + 1.4f, Ink(0x04080c, 0.55f * a));
    ui.ring(x, y, r, r, Ink(0x0d141a, 0.94f * a)); ui.ring(x, y, r, r * 0.17f, Ink(0xffffff, a).mixed(e.fade(a), f.fought ? 0 : 0.6f).fade(0.55f + 0.45f * beat));
    // (how far whoever is getting it has got)
    const float h = std::fabs(f.hold);
    if (h > 0.004f) ui.ring(x, y, r + r * 0.24f, r * 0.17f, ((f.hold > 0) == (us == 1) ? BLUE : RED).fade(a), -PI / 2, -PI / 2 + TAU * std::min(1.0f, h));
  } else {
    const Ink c = ours ? Ink(0x0f3d70) : Ink(0x7c1b12), e = ours ? BLUE : RED;
    const float s = ours ? r * 0.94f : r * 0.86f;
    PanelLook under{Ink(0x04080c, 0.55f * a), Ink(0x04080c, 0.55f * a), 1.5f}, l{c.mixed(e, 0.10f).fade(0.95f * a), c.fade(0.95f * a), 1.2f, std::max(1.0f, r * 0.13f), e.fade(a)};
    under.turn = l.turn = ours ? 0 : PI / 4;
    ui.panel({x - s - 1.3f, y - s - 1.3f, 2 * s + 2.6f, 2 * s + 2.6f}, under); ui.panel({x - s, y - s, 2 * s, 2 * s}, l);
  }
  ui.textIn({x - r, y - r, 2 * r, 2 * r}, f.letter, F_SAIRA_BOLD, r * 1.36f, Ink(1, 1, 1, a));
  if (picked) corners(x, y, r * 1.55f, a);
}
// four corners round something: that is the one that is picked
void Hud::corners(float x, float y, float r, float a) {
  const float l = r * 0.52f, t = 2.2f;
  for (float sx : {-1.0f, 1.0f}) for (float sy : {-1.0f, 1.0f}) {
    ui.rect({sx < 0 ? x - r : x + r - l, sy < 0 ? y - r : y + r - t, l, t}, Ink(1, 1, 1, a));
    ui.rect({sx < 0 ? x - r : x + r - t, sy < 0 ? y - r : y + r - l, t, l}, Ink(1, 1, 1, a));
  }
}
static std::string clock_(float s) { char b[12]; const int n = std::max(0, (int)std::ceil(s)); std::snprintf(b, sizeof b, "%02d:%02d", n / 60, n % 60); return b; }
// ---------------------------------------------------------------- the top: our tickets at the left, whatever our flag is, theirs at the right
void Hud::warTop(Play& p) {
  const float X = ui.W / 2, Y = 14, w = 104, gap = 33, h = 25;
  const int us = p.mine.team & 1;
  for (int s = 0; s < 2; s++) {
    const int t = s ? us ^ 1 : us;
    const float g = s ? 1.0f : -1.0f, x = s ? X + gap : X - gap - w;
    const Ink c = s ? Ink(0x8a1d16) : Ink(0x17508f), e = s ? RED : BLUE;
    if (s) ui.shade({x, Y, w, h}, c.fade(0.62f), c.fade(0.28f)); else ui.shade({x, Y, w, h}, c.fade(0.28f), c.fade(0.62f));
    ui.rect({s ? x + w - 2.4f : x, Y - 1, 2.4f, h + 2}, e);
    flag({s ? x + w - 38 : x + 9, Y + 4.4f, 29, 16.4f}, t);
    ui.text(s ? x + w - 45 : x + 45, Y + 20.4f, std::to_string(p.board.score[t]), F_SAIRA_BOLD, 21.5f, WHITE, s ? RIGHT_ : LEFT_, 0.01f, 1);
    (void)g;
  }
  const float left = p.board.phase == Match::WARMUP ? p.board.phaseT : p.board.clock;
  ui.text(X, Y + 18.6f, clock_(left), F_SAIRA_BOLD, 16.5f, left < 30 && p.board.phase == Match::PLAY ? Ink(0xffc44d) : Ink(0xeef4f7), MID_, 0.01f, 1.2f);
}
void Hud::war(Play& p) {
  if (p.fronts.empty()) return;
  const float X = ui.W / 2;
  const int us = p.mine.team & 1;
  const bool live = p.show == Play::LIVE;
  auto share = [&](const FrontNow& f) { return sat(0.5f + 0.5f * (us ? f.hold : -f.hold)); };   // (how much of it is ours)
  auto bar = [&](float x, float y, float w, float h, const FrontNow& f, float a = 1) {
    const float k = share(f);
    ui.rect({x - w / 2 - 0.8f, y - 0.8f, w + 1.6f, h + 1.6f}, Ink(0x04080c, 0.55f * a));
    ui.rect({x - w / 2, y, w * k, h}, BLUE.fade(a)); ui.rect({x - w / 2 + w * k, y, w * (1 - k), h}, (f.owner == (us ^ 1) || (f.owner < 0 && k < 0.5f) ? RED.mixed(Ink(0x3a4046), 0.35f) : Ink(0x5c666d)).fade(0.92f * a));
    if (k > 0.01f && k < 0.99f) ui.rect({x - w / 2 + w * k - 0.8f, y - 0.4f, 1.6f, h + 0.8f}, Ink(1, 1, 1, a));
  };
  // ---- all of them, in a row
  const float r = 10.5f, step = 35, x0 = X - step * (p.fronts.size() - 1) / 2, y0 = 57;
  for (size_t k = 0; k < p.fronts.size(); k++) {
    const FrontNow& f = p.fronts[k];
    const float x = x0 + k * step;
    FrontNow g = f;
    if (f.fought || f.owner < 0) g.hold = 0;   // (its bar is under it)
    frontMark(x, y0, r, g, us);
    if (live && (int)k == p.order) orders(x, y0, r + 1);
    if (f.fought || std::fabs(f.hold) < 0.995f) if (std::fabs(f.hold) > 0.004f || f.fought) bar(x, y0 + r + 5.5f, 21, 2.4f, f);
  }
  ui.veil = 1 - boardA;
  float y = 88;
  // ---- the one we stand in: how many of each are there, how far it is ours
  if (live && p.mine.front >= 0 && p.mine.front < (int)p.fronts.size()) {
    const FrontNow& f = p.fronts[p.mine.front];
    const bool full = f.owner == us && share(f) > 0.995f, clear = !f.in[us ^ 1];
    if (!full || !clear || f.since < 3) {
      const float cy = y + 17;
      ui.text(X - 47, cy + 8, std::to_string(f.in[us]), F_SAIRA_BOLD, 24, Ink(0x86c8ff), MID_, 0, 1.6f);
      ui.text(X + 47, cy + 8, std::to_string(f.in[us ^ 1]), F_SAIRA_BOLD, 24, Ink(0xff8f80), MID_, 0, 1.6f);
      FrontNow g = f;
      g.hold = 0;
      frontMark(X, cy, 15, g, us);
      bar(X, cy + 24, 112, 3.6f, f);
      const char* say = f.fought && f.in[0] == f.in[1] ? "CONTESTED" : full ? clear ? "SECURED" : "DEFEND" : f.gains == us ? f.owner == us ? "SECURING" : "CAPTURING" : f.gains >= 0 ? "LOSING" : f.owner == us ? "OURS" : "CAPTURING";
      ui.text(X, cy + 46, say, F_SAIRA_BOLD, 16.5f, f.gains >= 0 && f.gains != us && !full ? Ink(0xffc0b6) : WHITE, MID_, 0.045f, 1.6f);
      y = cy + 58;
    }
  }
  // ---- one of them has changed hands
  if (p.frontT < 3.4f && !p.frontSay.empty()) {
    const float a = sat(p.frontT * 7) * sat((3.4f - p.frontT) * 2.4f), tw = ui.width(p.frontSay, F_SAIRA_BOLD, 14.5f) + 60;
    const Ink c = p.frontTeam == us ? BLUE.mixed(WHITE, 0.45f) : RED.mixed(WHITE, 0.42f);
    ui.shade({X - tw / 2, y + 1, tw / 2, 21}, Ink(0x060d13, 0), Ink(0x060d13, 0.66f * a)); ui.shade({X, y + 1, tw / 2, 21}, Ink(0x060d13, 0.66f * a), Ink(0x060d13, 0));
    ui.text(X, y + 16.5f, p.frontSay, F_SAIRA_BOLD, 14.5f, c.fade(a), MID_, 0, 1.2f);
  }
  if (!live) return;
  // ---- where they are, over the land: the mark, how far it is
  const float aim = 1 - 0.78f * sat(stage.ads * 1.4f);
  for (size_t k = 0; k < p.fronts.size(); k++) {
    const FrontNow& f = p.fronts[k];
    if ((int)k == p.mine.front) continue;
    float x, y_, l;
    if (!spot(p, f.at + vec3(0, 9 + 0.035f * std::min(400.0f, dist(f.at, stage.cam.eye)), 0), x, y_, &l)) continue;
    // (not over what is in the middle of the screen, nor over the bar at its top)
    const bool goal = (int)k == p.order;
    const float off = std::hypot(x - X, y_ - ui.H / 2), a = aim * (0.30f + (goal ? 0.70f : 0.58f) * smooth(50, 150, off)) * smooth(74, 104, y_ + std::max(0.0f, std::fabs(x - X) - 150)), rr = clampv(11.5f - l * 0.006f, 8.2f, 11.0f) * (goal ? 1.12f : 1);
    if (a < 0.03f) continue;
    frontMark(x, y_, rr, f, us, a);
    if (goal) orders(x, y_, rr + 1, a);
    ui.text(x, y_ + rr + 13, std::to_string((int)l) + "m", F_SAIRA_BOLD, 10.5f, Ink(0xeaf2f6, a), MID_, 0, 1);
  }
  squad(p);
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
// ---------------------------------------------------------------- our four: what they are, how they are, who is where we are all to go
void Hud::squad(Play& p) {
  const float x = 16, y0 = 33, w = 214;
  std::vector<const Player*> l;
  for (auto& q : p.pl) if (q.used && q.team == p.mine.team && q.squad == p.mine.squad) l.push_back(&q);
  if (l.empty()) return;
  std::stable_sort(l.begin(), l.end(), [&](const Player* a, const Player* b) { return (a->id == p.me) < (b->id == p.me) ? false : (a->id == p.me) != (b->id == p.me); });
  const float h = 22 + l.size() * 20.5f;
  ui.shade({x - 6, y0, w * 0.55f, h}, Ink(0x060b10, 0.60f), Ink(0x060b10, 0.46f)); ui.shade({x - 6 + w * 0.55f, y0, w * 0.55f, h}, Ink(0x060b10, 0.46f), Ink(0x060b10, 0));
  const bool to = p.order >= 0 && p.order < (int)p.fronts.size();
  int there = 0;
  for (auto* q : l) there += q->alive && to && q->front == p.order;
  ui.text(x, y0 + 15.5f, squadName(p.mine.squad), F_SAIRA_BOLD, 13.5f, GREEN, LEFT_, 0.02f, 1);
  if (to) {
    float q = x + w - 20;
    q -= ui.text(q, y0 + 15.5f, std::to_string(there) + "/" + std::to_string(l.size()), F_SAIRA_BOLD, 13, GREEN, RIGHT_, 0, 1) + 7;
    ui.text(q, y0 + 15.5f, std::string(p.fronts[p.order].owner == p.mine.team ? "DEFEND " : "ATTACK ") + p.fronts[p.order].letter, F_SAIRA_BOLD, 13, Ink(0xe6edf1), RIGHT_, 0, 1);
  }
  float y = y0 + 22;
  for (auto* q : l) {
    const bool me = q->id == p.me, low = q->alive && q->hp < 35;
    const Ink c = !q->alive ? Ink(0x7d878d) : me ? WHITE : GREEN;
    ui.pic({x + 0.5f, y + 1.8f, 13, 13}, ICONS[clampv(q->klass, 0, 4)], c);
    ui.text(x + 20, y + 12.4f, ui.cut(q->name, F_SAIRA_BOLD, 13, 118), F_SAIRA_BOLD, 13, c, LEFT_, 0, 1);
    ui.rect({x + 20, y + 16.2f, 122, 1.8f}, Ink(me ? 0xffffff : 0x6df27e, 0.22f));
    if (q->alive) ui.rect({x + 20, y + 16.2f, 122 * sat(q->hp / 100), 1.8f}, low ? Ink(0xff7a5c) : c);
    const float mx = x + w - 29;
    if (!q->alive) ui.text(mx + 9, y + 12.2f, std::to_string((int)std::ceil(std::max(0.0f, q->respawnT))), F_SAIRA_BOLD, 12, Ink(0x9aa4aa), RIGHT_, 0, 1);
    else if (to && q->front == p.order) { PanelLook d{GREEN, GREEN}; d.turn = PI / 4; ui.panel({mx - 3.4f, y + 4.6f, 6.8f, 6.8f}, d); }                                          // (he is there)
    else if (to && !me) { ui.line(mx - 4.2f, y + 8.4f, mx - 1.2f, y + 11.4f, 1.8f, GREEN); ui.line(mx - 1.2f, y + 11.4f, mx + 4.6f, y + 4.8f, 1.8f, GREEN); }                    // (he is on his way)
    y += 20.5f;
  }
}
// ---------------------------------------------------------------- the land on a chart
static void arrow(float x, float y, float yaw, float s, Ink edge, Ink ink) {
  const float c = std::cos(-yaw), sn = std::sin(-yaw);
  for (int t = 0; t < 2; t++) {
    const float k = t ? 1.0f : 1.38f;
    for (int i = 0; i < 9; i++) { const float u = i / 8.0f, yy = mixf(-1.15f, 0.85f, u) * s * k, ww = 0.72f * s * k * u; ui.line(x - ww * c - yy * sn, y - ww * sn + yy * c, x + ww * c - yy * sn, y + ww * sn + yy * c, 2.0f * s * k / 8 + 0.7f, t ? ink : edge); }
  }
}
void Hud::field(Play& p, Box M, const MapView& v, float a) {
  const Json& A = p.map()->meta["arena"];
  const float hx = A["hx"].f(60), hz = A["hz"].f(60), half = std::max(hx, hz) + 6, mx = v.across, mz = mx * M.h / M.w, U = M.w / mx;
  const int us = p.mine.team & 1;
  lastMap = {M, v.x, v.z, mx, mz};
  auto X = [&](float wx) { return M.x + ((wx - v.x) / mx + 0.5f) * M.w; };
  auto Z = [&](float wz) { return M.y + ((wz - v.z) / mz + 0.5f) * M.h; };
  ui.clip(M);
  const Box land{X(-hx), Z(-hz), 2 * hx * U, 2 * hz * U};
  ui.panel({land.x - 5, land.y - 5, land.w + 10, land.h + 10}, {Ink(0x05090d, 0.6f * a), Ink(0x05090d, 0.6f * a), 0, 0, {}, 12});
  ui.pic(land, "plan-" + p.mapId, Ink(0.60f, 0.76f, 0.92f, a), 0, 0.86f, {(half - hx) / (2 * half), (half - hz) / (2 * half), hx / half, hz / half});
  for (int k = 0; k < 4; k++) ui.line(k == 1 ? land.x + land.w : land.x, k == 2 ? land.y + land.h : land.y, k == 3 ? land.x : land.x + land.w, k == 0 ? land.y : land.y + land.h, 1.4f, Ink(0xc4d3dd, 0.75f * a));
  float x, y;
  // ---- how far each point reaches; the ones that are fought over in red
  for (auto& f : p.fronts) {
    x = X(f.at.x); y = Z(f.at.z);
    const float R = std::max(18.0f, f.r * U);
    if (f.fought) { ui.ring(x, y, R, R, Ink(0xff4432, (0.10f + 0.06f * std::sin(ui.time * 6)) * a)); ui.ring(x, y, R, 1.5f, Ink(0xff5a48, (0.65f + 0.35f * std::sin(ui.time * 6)) * a)); }
    else { const Ink c = f.owner < 0 ? Ink(0xc6d1d8) : f.owner == us ? BLUE : RED; ui.ring(x, y, R, R, c.fade(0.10f * a)); ui.ring(x, y, R, 1.0f, c.fade(0.5f * a)); }
  }
  // ---- our side; those of theirs somebody of ours has seen; our four
  const float s = clampv(3.6f + 0.6f * std::sqrt(U), 3.6f, 6.0f);
  for (size_t i = 0; i < stage.now.size() && i < p.pl.size(); i++) {
    const One& o = stage.now[i];
    if (!(o.f & O_ALIVE) || (int)i == p.me) continue;
    x = X(o.p.x); y = Z(o.p.z);
    if (o.team == us) { if (p.pl[i].squad != p.mine.squad) arrow(x, y, o.yaw, s, Ink(0x07182c, 0.9f * a), Ink(0x3f97ff, a)); }
    else if (Match::knownTo(p.pl, false, p.pl[i], p.me)) { ui.ring(x, y, s * 0.95f, s * 0.95f, Ink(0x2a0402, 0.9f * a)); ui.ring(x, y, s * 0.72f, s * 0.72f, Ink(0xff3a2c, a)); }
  }
  for (size_t i = 0; i < stage.now.size() && i < p.pl.size(); i++) {
    const One& o = stage.now[i];
    if (!(o.f & O_ALIVE) || (int)i == p.me || o.team != us || p.pl[i].squad != p.mine.squad) continue;
    x = X(o.p.x); y = Z(o.p.z);
    ui.ring(x, y, s * 1.9f, 1.4f, GREEN.fade(a)); arrow(x, y, o.yaw, s * 1.05f, Ink(0x04240f, 0.9f * a), GREEN.fade(a));
    ui.text(x, y + s * 1.9f + 11, p.pl[i].name, F_SAIRA_BOLD, 10.5f, GREEN.fade(a), MID_, 0, 1.4f);
  }
  if (p.show == Play::LIVE && p.me < (int)stage.now.size() && stage.now[p.me].f & O_ALIVE) { const One& o = stage.now[p.me]; arrow(X(o.p.x), Z(o.p.z), stage.eyes.live ? stage.eyes.yaw : o.yaw, s * 1.5f, Ink(0x1d62b8, a), Ink(1, 1, 1, a)); }
  ui.unclip();
}

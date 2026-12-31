// Before one comes into the big war: the land on a chart with whoever holds what of it, where one may come in, our squad, what one carries, how long it takes.
#include "screens.h"
#include "../game/gallery.h"
using namespace look;

static const Ink BG{0x0a1119}, EDGE_{0x2b3b48}, SKY{0x7cc6ff}, FOE{0xff7b69}, OURS_{0x6df27e}, CARD{0x141e28}, CARD_HOT{0x20303f}, WHITE{1, 1, 1, 1};

static std::string clock_(float s) { char b[12]; const int n = std::max(0, (int)std::ceil(s)); std::snprintf(b, sizeof b, "%02d:%02d", n / 60, n % 60); return b; }
// how long he is still in a fight: nobody can come in beside him before
static float busy(const Player& q) { return std::max(0.0f, std::max(3 - q.hurtT, 1.5f - q.shotT)); }

void Screens::battle(float dt) {
  const float W = ui.W, H = ui.H, a = deployA, foot = H - 98, side = std::min(64.0f, W * 0.05f);
  const bool live = play.show == Play::LIVE;
  const int us = play.mine.team & 1;
  int& k = play.klass;
  const bool under = ui.blocked;
  if (chart.kit) ui.blocked = true;      // (what one carries lies over it)
  ui.rect({0, 0, W, H}, BG.fade(0.985f * a));
  for (float x = std::fmod(W / 2, 160.0f); x < W; x += 160) ui.rect({x, 0, 1, foot}, Ink(0x1e2c39, 0.42f * a));
  for (float y = 34; y < foot; y += 160) ui.rect({0, y, W, 1}, Ink(0x1e2c39, 0.42f * a));

  // ---------------------------------------------------------------- the chart: as much of it as goes in, closer with the wheel, moved about with the mouse
  const Json& A = play.map()->meta["arena"];
  const float hx = A["hx"].f(60), hz = A["hz"].f(60);
  const Box M{0, 74, W, foot - 82};
  Hud::MapView v;
  const float whole = std::max(2 * hx + 60, (2 * hz + 26) * M.w / M.h);
  const Box right{W - side - 50, 84, 50, 46};
  const bool over = ui.hot(M) && !Box{right.x - 6, right.y - 6, 70, 170}.has(ui.mx, ui.my);
  auto hold = [&] { const float across = whole / chart.zoom, down_ = across * M.h / M.w, mx = std::max(0.0f, hx + 30 - across / 2), mz = std::max(0.0f, hz + 13 - down_ / 2); chart.x = clampv(chart.x, -mx, mx); chart.z = clampv(chart.z, -mz, mz); };
  auto zoom = [&](float by, float px, float py) {
    const float u = (px - M.x) / M.w - 0.5f, w = (py - M.y) / M.h - 0.5f, was = whole / chart.zoom;
    chart.zoom = clampv(chart.zoom * by, 1.0f, 6.0f);
    const float now = whole / chart.zoom;
    chart.x += u * (was - now); chart.z += w * (was - now) * M.h / M.w;
  };
  if (over && ui.wheel != 0) zoom(std::pow(1.22f, clampv(ui.wheel, -3.0f, 3.0f)), ui.mx, ui.my);
  if (over && ui.pressed) chart.held = true, chart.moved = false, chart.mx = ui.mx, chart.my = ui.my, chart.fromX = chart.x, chart.fromZ = chart.z;
  if (!ui.down) chart.held = false;
  if (chart.held) {
    if (std::hypot(ui.mx - chart.mx, ui.my - chart.my) > 5) chart.moved = true;
    if (chart.moved) { const float m = whole / chart.zoom / M.w; chart.x = chart.fromX - (ui.mx - chart.mx) * m; chart.z = chart.fromZ - (ui.my - chart.my) * m; }
  }
  hold();
  v.x = chart.x; v.z = chart.z; v.across = whole / chart.zoom;
  hud.field(play, M, v, a);
  ui.clip(M);
  auto pick = [&](int where, float px, float py, float r) {
    const Box b{px - r - 4, py - r - 4, 2 * r + 8, 2 * r + 8};
    if (!play.canIn(where)) return false;
    const bool h = ui.hot(b);
    if (h && play.deployAt != where) Hud::corners(px, py, r * 1.55f, 0.45f * a);
    if (clicked(b)) { play.deployAt = where; ui.sound = "ui_click"; }
    return h;
  };
  float x, y;
  // ---- both camps
  const Json& B = A["war"]["bases"];
  for (int t = 0; t < 2; t++) {
    if (!hud.onMap({B[t]["x"].f(), 0, B[t]["z"].f()}, x, y)) continue;
    const bool mine = t == us;
    const Ink c = mine ? Ink(0x0f3d70) : Ink(0x7c1b12), e = mine ? Ink(0x62b6ff) : Ink(0xff6250);
    ui.panel({x - 14.5f, y - 13.5f, 29, 27}, {Ink(0x04080c, 0.55f * a), Ink(0x04080c, 0.55f * a), 2});
    ui.panel({x - 13, y - 12, 26, 24}, {c.fade(0.95f * a), c.fade(0.95f * a), 1.5f, 1.5f, e.fade(a)});
    ui.textIn({x - 13, y - 12, 26, 24}, "HQ", F_SAIRA_BOLD, 14, WHITE.fade(a));
    if (!mine) continue;
    if (play.deployAt == AT_BASE) Hud::corners(x, y, 20, a);
    pick(AT_BASE, x, y, 13);
  }
  // ---- the points. A click on one of ours: there we come in. The other button on any of them: that is where our squad goes
  for (size_t f = 0; f < play.fronts.size(); f++) {
    const FrontNow& F = play.fronts[f];
    if (!hud.onMap(F.at, x, y)) continue;
    Hud::frontMark(x, y, 13, F, us, a, play.deployAt == (int)f);
    if ((int)f == play.order) Hud::orders(x, y, play.deployAt == (int)f ? 21.0f : 14.0f, a);
    pick((int)f, x, y, 13);
    const Box b{x - 17, y - 17, 34, 34};
    if (ui.hot(b)) {
      const std::string n = F.name;
      const float w = ui.width(n, F_SAIRA_BOLD, 13) + 18;
      ui.panel({x - w / 2, y + 22, w, 20}, {Ink(0x05090d, 0.90f * a), Ink(0x05090d, 0.90f * a), 1, 1, EDGE_.fade(a)}); ui.textIn({x - w / 2, y + 22, w, 20}, n, F_SAIRA_BOLD, 13, WHITE.fade(a));
      for (int q : ui.keys) if (q == K_MOUSE2) { play.asked = (int)f; play.order = (int)f; ui.sound = "ui_click"; }
    }
  }
  // ---- our squad: beside each of them, unless they are being shot at
  for (auto& q : play.pl) if (q.used && q.alive && q.id != play.me && q.team == us && q.squad == play.mine.squad && hud.onMap(q.p, x, y)) {
    if (play.deployAt == AT_MATE + q.id) Hud::corners(x, y, 17, a);
    pick(AT_MATE + q.id, x, y, 9);
  }
  ui.unclip();
  // ---- closer, further, all of it; where north is
  {
    const char* const CAP[3] = {"+", "-", "FIT"};
    for (int i = 0; i < 3; i++) {
      const Box b{right.x, right.y + i * 50.0f, right.w, right.h};
      const bool h = ui.hot(b);
      ui.panel(b, {(h ? CARD_HOT : CARD).fade(0.96f * a), (h ? CARD_HOT : CARD).fade(0.96f * a), 0, 1, EDGE_.fade(0.6f * a)});
      ui.textIn(b, CAP[i], F_SAIRA_BOLD, i < 2 ? 21.0f : 16.0f, WHITE.fade(a));
      if (clicked(b)) { if (i == 2) chart.zoom = 1, chart.x = chart.z = 0; else zoom(i ? 1 / 1.5f : 1.5f, M.x + M.w / 2, M.y + M.h / 2); hold(); ui.sound = "ui_click"; }
    }
    const float nx = right.x + right.w / 2, ny = right.y + 176;
    for (int i = 0; i < 8; i++) { const float u = (i + 0.5f) / 8; ui.rect({nx - 5.5f * u, ny - 9 + i * 2.1f, 11 * u, 2.2f}, SKY.fade(a)); }
    ui.text(nx, ny + 23, "N", F_SAIRA_BOLD, 14, Ink(0xdfe8ee, a), MID_);
  }

  // ---------------------------------------------------------------- what is played and where, how it stands, how long is left
  ui.text(side, 32, "CONQUEST", F_SAIRA_BOLD, 15.5f, SKY.fade(a), LEFT_, 0.02f);
  ui.text(side, 61, upper(play.mapName), F_SAIRA_BOLD, 28, WHITE.fade(a), LEFT_, 0.01f);
  for (int s = 0; s < 2; s++) {
    const int t = s ? us ^ 1 : us;
    const Ink c = s ? FOE : SKY;
    const float w = 118, bx = s ? W / 2 + 46 : W / 2 - 46 - w;
    Hud::flag({s ? bx + w - 41 : bx + 9, 22.5f, 32, 18}, t, a);
    ui.text(s ? bx + w - 50 : bx + 50, 41, std::to_string(play.board.score[t]), F_SAIRA_BOLD, 26, c.fade(a), s ? RIGHT_ : LEFT_, 0.01f);
    ui.rect({bx, 51, w, 2.2f}, c.fade(a));
  }
  ui.text(W / 2, 39, clock_(play.board.phase == Match::WARMUP ? play.board.phaseT : play.board.clock), F_SAIRA_BOLD, 20, WHITE.fade(a), MID_, 0.01f);
  {
    const Box b{W - side - 92, 20, 92, 42};
    const bool h = ui.hot(b);
    ui.panel(b, {(h ? CARD_HOT : CARD).fade(0.96f * a), (h ? CARD_HOT : CARD).fade(0.96f * a), 0, 1, EDGE_.fade(a)});
    ui.textIn(b, "MENU", F_SAIRA_BOLD, 16, WHITE.fade(a), MID_, 0.02f);
    if (clicked(b)) { menu = true; ui.sound = "ui_click"; }
  }

  // ---------------------------------------------------------------- the list over the foot: where one may come in, our squad, what is said
  std::vector<const Player*> four;
  for (auto& q : play.pl) if (q.used && q.team == us && q.squad == play.mine.squad && q.id != play.me) four.push_back(&q);
  const float lw = 236;
  auto list = [&](float h, const std::string& title, const std::string& note) {
    const Box b{side, foot - 12 - h, lw, h};
    ui.panel(b, {Ink(0x0c151d, 0.90f * a), Ink(0x0c151d, 0.90f * a), 0, 1, EDGE_.fade(0.55f * a)});
    ui.text(b.x + 12, b.y + 21, title, F_SAIRA_BOLD, 15.5f, OURS_.fade(a), LEFT_, 0.02f);
    if (!note.empty()) ui.text(b.x + b.w - 12, b.y + 21, note, F_SAIRA_BOLD, 13, Ink(0xd6e2ea, a), RIGHT_);
    return b;
  };
  auto row = [&](const Box& b, int where, bool can) {
    const bool on = play.deployAt == where, h = can && ui.hot(b);
    ui.panel({b.x, b.y, b.w, b.h - 3}, {Ink(on ? 0x24435c : h ? 0x20303f : 0x16212b, 0.94f * a), Ink(on ? 0x1b3347 : h ? 0x1a2835 : 0x121b24, 0.94f * a)});
    if (on) ui.rect({b.x, b.y, 2.6f, b.h - 3}, WHITE.fade(a));
    if (can && clicked(b)) { play.deployAt = where; ui.sound = "ui_click"; }
  };
  const bool to = play.order >= 0 && play.order < (int)play.fronts.size();
  if (chart.tab == 1) {
    const Box b = list(34 + four.size() * 41.0f + 22, std::string(Hud::squadName(play.mine.squad)) + " SQUAD", to ? std::string(play.fronts[play.order].owner == us ? "DEFEND " : "ATTACK ") + play.fronts[play.order].letter : "");
    float yy = b.y + 32;
    for (auto* q : four) {
      const float fight = busy(*q);
      const bool can = play.canIn(AT_MATE + q->id);
      const Box r{b.x + 8, yy, b.w - 16, 41};
      row(r, AT_MATE + q->id, can);
      const Ink c = !q->alive ? Ink(0x7f8b93) : can ? OURS_ : Ink(0xff9a5c);
      for (int i = 0; i < 6; i++) { const float u = (i + 0.5f) / 6; ui.rect({r.x + 16 - 5.2f * u, r.y + 12 + i * 2.0f, 10.4f * u, 2.1f}, c.fade(a)); }
      const std::string say = !q->alive ? "DOWN, BACK IN " + std::to_string((int)std::ceil(std::max(0.0f, q->respawnT))) : q->swim ? "IN THE WATER" : fight > 0 ? "IN COMBAT  " + std::to_string((int)std::ceil(fight)) : "";
      ui.text(r.x + 32, r.y + (say.empty() ? 24 : 17), ui.cut(q->name, F_SAIRA_BOLD, 15.5f, r.w - 44), F_SAIRA_BOLD, 15.5f, c.fade(a));
      if (!say.empty()) ui.text(r.x + 32, r.y + 31, say, F_SAIRA_BOLD, 10.5f, Ink(0xc6d2da, 0.9f * a), LEFT_, 0.02f);
      yy += 41;
    }
    ui.text(b.x + 12, b.y + b.h - 9, "Right-click a point: your squad goes there", F_SAIRA, 11, Ink(0x93a6b3, a));
  } else if (chart.tab == 0) {
    std::vector<int> l{AT_BASE};
    for (size_t f = 0; f < play.fronts.size(); f++) if (play.fronts[f].owner == us) l.push_back((int)f);
    for (auto* q : four) if (q->alive) l.push_back(AT_MATE + q->id);
    const Box b = list(36 + l.size() * 30.0f + 6, "SPAWN POINTS", "");
    float yy = b.y + 32;
    for (int w : l) {
      const Box r{b.x + 8, yy, b.w - 16, 30};
      const bool can = play.canIn(w);
      row(r, w, can);
      const float cx = r.x + 19, cy = r.y + 13.5f;
      std::string name, note;
      if (w == AT_BASE) { ui.panel({cx - 10, cy - 9, 20, 18}, {Ink(0x0f3d70, a), Ink(0x0f3d70, a), 1, 1.2f, Ink(0x62b6ff, a)}); ui.textIn({cx - 10, cy - 9, 20, 18}, "HQ", F_SAIRA_BOLD, 11, WHITE.fade(a)); name = "Headquarters"; }
      else if (w < AT_MATE) { const FrontNow& F = play.fronts[w]; Hud::frontMark(cx, cy, 9.2f, F, us, a); name = F.name; if (F.fought) note = std::to_string(F.in[us]) + " v " + std::to_string(F.in[us ^ 1]); }
      else { const Player& q = play.pl[w - AT_MATE]; for (int i = 0; i < 6; i++) { const float u = (i + 0.5f) / 6; ui.rect({cx - 5.2f * u, cy - 6 + i * 2.0f, 10.4f * u, 2.1f}, (can ? OURS_ : Ink(0xff9a5c)).fade(a)); } name = q.name; if (!can) note = "IN COMBAT"; }
      ui.text(r.x + 37, r.y + 18.6f, ui.cut(name, F_SAIRA_BOLD, 14, r.w - 48 - (note.empty() ? 0 : 62)), F_SAIRA_BOLD, 14, Ink(can ? 0xf2f7fa : 0x93a1aa, a));
      if (!note.empty()) ui.text(r.x + r.w - 8, r.y + 18, note, F_SAIRA_BOLD, 11, Ink(0xff9a8c, a), RIGHT_);
      yy += 30;
    }
  } else {
    const Box b = list(212, hud.typing && !hud.typingTeam ? "ALL CHAT" : "TEAM CHAT", "");
    const Box line{b.x + 8, b.y + b.h - 32, b.w - 16, 24};
    ui.panel(line, {Ink(0x060b10, 0.95f * a), Ink(0x060b10, 0.95f * a), 0, 1, hud.typing ? SKY.fade(0.8f * a) : EDGE_.fade(a)});
    if (clicked(line) && !hud.typing) { hud.typing = hud.typingTeam = true; hud.line.clear(); ui.typed.clear(); }
    if (hud.typing) {
      std::string t = hud.line;
      while (ui.width(t, F_SAIRA, 13) > line.w - 20 && t.size() > 1) t.erase(0, 1);
      const float w = ui.text(line.x + 8, line.y + 16.5f, t, F_SAIRA, 13, WHITE.fade(a));
      if (std::fmod(ui.time, 1.0f) < 0.55f) ui.rect({line.x + 9 + w, line.y + 5, 1.4f, 14}, WHITE.fade(a));
    } else ui.text(line.x + 8, line.y + 16.5f, "Click to write", F_SAIRA, 13, Ink(0x7c8d99, a));
    const Box in{b.x + 10, b.y + 30, b.w - 20, b.h - 66};
    ui.clip(in);
    float yy = in.y + in.h;
    for (auto it = play.chat.rbegin(); it != play.chat.rend() && yy > in.y; ++it) {
      const float nw = ui.width(it->name + ":", F_SAIRA_BOLD, 12);
      const auto rows = ui.wrap(it->text, F_SAIRA, 12, in.w - 6);
      // (his name on a line of its own when what he says does not fit beside it)
      const bool beside = rows.size() == 1 && nw + 6 + ui.width(rows[0], F_SAIRA, 12) < in.w;
      yy -= (beside ? 16.0f : 16.0f * (rows.size() + 1)) + 2;
      ui.text(in.x, yy + 12, it->name + ":", F_SAIRA_BOLD, 12, (it->system ? Ink(0xe2d94a) : it->team == us ? SKY : FOE).fade(a));
      if (beside) ui.text(in.x + nw + 6, yy + 12, rows[0], F_SAIRA, 12, Ink(0xeaf1f5, a));
      else for (size_t i = 0; i < rows.size(); i++) ui.text(in.x + 6, yy + 28 + 16 * i, rows[i], F_SAIRA, 12, Ink(0xeaf1f5, a));
    }
    ui.unclip();
  }

  // ---------------------------------------------------------------- the foot
  ui.rect({0, foot, W, H - foot}, Ink(0x0b131b, a)); ui.rect({0, foot, W, 1}, EDGE_.fade(a));
  const float by = foot + 17, bh = 62;
  float bx = side;
  const char* const TAB[3] = {"SPAWNS", "SQUAD", "CHAT"};
  for (int i = 0; i < 3; i++) {
    const Box b{bx, by, 108, bh};
    const bool on = chart.tab == i, h = ui.hot(b);
    ui.panel(b, {(on ? Ink(0x24374a) : h ? CARD_HOT : CARD).fade(a), (on ? Ink(0x1c2c3c) : h ? CARD_HOT : CARD).fade(a)});
    if (on) ui.rect({b.x, b.y + b.h - 2.4f, b.w, 2.4f}, SKY.fade(a));
    ui.textIn(b, TAB[i], F_SAIRA_BOLD, 16.5f, WHITE.fade(a), MID_, 0.01f);
    if (clicked(b)) { chart.tab = i; ui.sound = "ui_click"; hud.typing = false; if (i == 2) hud.typing = hud.typingTeam = true, hud.line.clear(), ui.typed.clear(); }
    bx += 112;
  }
  const Kit kit = profile.kitOf(k);
  const Box go{W - side - 212, by, 212, bh}, spawn{go.x - 196, by, 180, bh}, load_{bx, by, spawn.x - 18 - bx, bh};
  {
    const bool h = ui.hot(load_);
    ui.panel(load_, {(chart.kit ? Ink(0x24374a) : h ? CARD_HOT : CARD).fade(a), (chart.kit ? Ink(0x1c2c3c) : h ? CARD_HOT : CARD).fade(a)});
    ui.text(load_.x + 14, load_.y + 24, "LOADOUT", F_SAIRA_BOLD, 14.5f, SKY.fade(a), LEFT_, 0.02f);
    ui.text(load_.x + 14, load_.y + 48, CLASSES_[k].name, F_SAIRA_BOLD, 19, WHITE.fade(a));
    if (const Tex* t = gallery.weapon(kit.gun, kit.parts, kit.paint)) { const float gh = bh - 6, gw = gh * Gallery::GW / Gallery::GH; ui.tex({load_.x + load_.w - gw - 12, load_.y + 3, gw, gh}, t->srv, Ink(1, 1, 1, a)); }
    if (clicked(load_)) { chart.kit = true; deployKind = -1; ui.sound = "ui_click"; }
  }
  {
    const int w = play.deployAt;
    const float cx = spawn.x + 14, cy = spawn.y + bh / 2;
    std::string name = "HQ";
    if (w == AT_BASE) { ui.panel({cx - 14, cy - 13, 28, 26}, {Ink(0x0f3d70, a), Ink(0x0f3d70, a), 1.5f, 1.5f, Ink(0x62b6ff, a)}); ui.textIn({cx - 14, cy - 13, 28, 26}, "HQ", F_SAIRA_BOLD, 14, WHITE.fade(a)); }
    else if (w < AT_MATE) { if (w < (int)play.fronts.size()) Hud::frontMark(cx, cy, 13.5f, play.fronts[w], us, a), name = play.fronts[w].name; }
    else if (w - AT_MATE < (int)play.pl.size()) { for (int i = 0; i < 9; i++) { const float u = (i + 0.5f) / 9; ui.rect({cx - 9 * u, cy - 10 + i * 2.2f, 18 * u, 2.3f}, OURS_.fade(a)); } name = play.pl[w - AT_MATE].name; }
    ui.text(cx + 26, spawn.y + 24, "SPAWN POINT", F_SAIRA_BOLD, 14.5f, SKY.fade(a), LEFT_, 0.02f);
    ui.text(cx + 26, spawn.y + 48, ui.cut(name, F_SAIRA_BOLD, 18, spawn.w - 42), F_SAIRA_BOLD, 18, WHITE.fade(a));
  }
  // ---- in: a click, Enter or the space bar; what is still to wait runs under it
  bool now = false;
  {
    const float left = play.respawnIn();
    const bool h = ui.hot(go), ready = !live && left <= 0.05f && !play.wantIn;
    if (left > chart.seen) chart.seen = left;
    if (left <= 0) chart.seen = 0;
    const std::string say = live ? "OK, NEXT LIFE" : left > 0.05f ? (play.wantIn ? "DEPLOYING IN " : "DEPLOY IN ") + std::to_string((int)std::ceil(left)) : play.wantIn ? "DEPLOYING" : "DEPLOY";
    const Ink t = play.wantIn ? Ink(0x1f6a3c) : ready ? Ink(h ? 0xf6fbff : 0xdce8f0) : h ? CARD_HOT : Ink(0x182430), f = play.wantIn ? Ink(0x174f2d) : ready ? Ink(h ? 0xdfeaf2 : 0xbfd0dc) : h ? CARD_HOT : Ink(0x131d27);
    ui.panel(go, {t.fade(a), f.fade(a), 0, 1, play.wantIn ? Ink(0x4fcf7e, a) : EDGE_.mixed(WHITE, 0.2f).fade(a)});
    ui.textIn({go.x, go.y, go.w, go.h - 5}, say, F_SAIRA_BOLD, 22, ready ? Ink(0x0a141c, a) : WHITE.fade(a), MID_, 0.02f);
    if (left > 0.05f) { const float u = sat(1 - left / std::max(0.1f, chart.seen)); ui.rect({go.x + 8, go.y + go.h - 9, go.w - 16, 3}, Ink(0x2c3b48, a)); ui.rect({go.x + 8, go.y + go.h - 9, (go.w - 16) * u, 3}, WHITE.fade(a)); }
    now = clicked(go);
  }
  ui.blocked = under;
  if (!hud.typing && !chart.kit) for (int q : ui.keys) if (!ui.blocked && (q == VK_RETURN || (q == VK_SPACE && !live))) now = true;
  if (now && !chart.kit) {
    if (play.wantIn && !live) play.wantIn = false, play.classScreen = true;
    else { deployKind = -1; hud.typing = false; play.deploy(k); profile.save(); }
  }
  if (!live && (play.board.waits || play.board.phase == Match::WARMUP)) ui.text(go.x + go.w, foot - 14, play.board.waits ? std::string("The match begins once you are in") : "The match starts in " + std::to_string((int)std::ceil(play.board.phaseT)), F_SAIRA_BOLD, 14, Ink(0xd6e2ea, a), RIGHT_, 0, 1.2f);
  if (!live) hud.down(play, 92);

  // ---------------------------------------------------------------- what one carries: over the chart, until it is closed again
  if (chart.kit) {
    ui.rect({0, 0, W, foot}, Ink(0x04080b, 0.62f * a));
    const float h = std::min(622.0f, foot - 24), w = 538;
    const Box L{W / 2 - w / 2 - (deployKind >= 0 ? 88 : 0), (foot - h) / 2, w, h};
    kitPlate(L, dt);
    kitFly(L);
    const Box ok{L.x + L.w - 118, L.y + 13, 100, 28};
    if (button(ok, "Done", S_MAIN, 14)) { chart.kit = false; deployKind = -1; }
    else if (ui.pressed && !ui.blocked && !Box{L.x - 4, L.y - 4, L.w + 190, L.h + 8}.has(ui.mx, ui.my)) { chart.kit = false; deployKind = -1; }
  }
}

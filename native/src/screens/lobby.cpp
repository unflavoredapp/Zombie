#include "lobby.h"
#include "../game/app.h"
#include "../game/gallery.h"
#include "../game/social.h"
#include "../base/log.h"
#include <ctime>
#include <cctype>
using namespace look;

Lobby lobby;
const std::vector<MapOf> MAPS = {{"valley", {M_WAR}}, {"harrow", {M_TDM, M_FFA, M_BOMB}}, {"meridian", {M_BOMB, M_TDM, M_FFA}}};
// what there is to play, the largest first
static const int PLAYED[4] = {M_WAR, M_BOMB, M_TDM, M_FFA};
static bool hasMap(const std::string& id) { return app.maps && app.maps->get(id + ".map"); }
static std::vector<const MapOf*> mapsNow() { std::vector<const MapOf*> l; for (auto& m : MAPS) if (hasMap(m.id)) l.push_back(&m); return l; }
static Rng RNG((u64)std::time(nullptr));
static std::vector<vec4> EMBERS;

// ---------------------------------------------------------------- the rooms: matches that are always on
void Lobby::fresh() {
  rooms.clear();
  static const char* TITLES[] = {"%s, 60 against 60", "Conquest all day", "%s nonstop", "%s TDM", "No rules FFA", "Bomb squad", "Lunch break TDM", "Everyone welcome", "Rifles only pls", "24/7 %s", "Late night FFA", "One more round"};
  auto l = mapsNow();
  if (l.empty()) return;
  static const int MODE_OF[] = {M_WAR, M_WAR, M_BOMB, M_TDM, M_FFA, M_BOMB, M_TDM, M_TDM, M_TDM, M_BOMB, M_FFA, M_TDM};
  for (int i = 0; i < 12; i++) {
    RoomOf r;
    r.mode = MODE_OF[i];
    if (r.mode == M_WAR) r.most = 120;
    std::vector<const MapOf*> can;
    for (auto* m : l) if (std::find(m->modes.begin(), m->modes.end(), r.mode) != m->modes.end()) can.push_back(m);
    if (can.empty()) continue;
    r.map = can[(size_t)i % can.size()]->id;
    char b[80];
    std::snprintf(b, sizeof b, TITLES[i], mapTitle(r.map).c_str());
    r.name = b;
    r.skill = RNG.f(0.35f, 0.7f);
    r.fill(RNG, RNG.i(r.most - 3, r.most - (i ? 0 : 1)));     // (the first of them always has a place for us)
    r.begin(RNG);
    float on = RNG.f(20, 260);
    for (float t = 0; t < on; t += 0.5f) r.step(0.5f, RNG);
    r.no = (int)rooms.size();
    rooms.push_back(r);
  }
  people.heard.clear();                  // (that was before we came)
}
void Lobby::open() {
  rng = Rng((u64)std::time(nullptr) * 7 + 3);
  people.taken = [this](const std::string& n) { for (auto& r : rooms) for (auto& s : r.who) if (s.name == n) return true; return false; };
  fresh();
  social.kick = [this](const std::string& n) { for (auto& r : rooms) std::erase_if(r.who, [&](const Seat& s) { return s.name == n; }); };
  maps.assign(MAPS.size(), true);
  if (profile.fresh) page = NAME;
  newName = profile.name.empty() ? "My room" : profile.name + "'s room";
  for (int i = 0; i < 44; i++) EMBERS.push_back({RNG.f(), RNG.f(), RNG.f(0.4f, 1.4f), RNG.f() * TAU});
}
void Lobby::back() { if (in >= 0 && in < (int)rooms.size()) play.tell(rooms[in]); page = ROOMS; tab = 0; in = look_ = -1; t = 0; }
void Lobby::dev(const std::string& c, const std::string& a, const std::string& b) {
  if (c == "page") page = (Page)atoi(a.c_str());
  if (c == "meet") { meet(a == "0" && in >= 0 ? rooms[(size_t)in].who[0].name : a); if (b == "talk") whoTalks = true; }
  if (c == "foot") up[atoi(a.c_str())] = atoi(b.c_str());
  if (c == "write") social.write(who.empty() ? a : who, b.empty() ? "hey" : b);
  if (c == "ask") social.ask(who.empty() ? a : who);
  if (c == "asked") social.played({a}, {}, true);
  if (c == "tab") tab = atoi(a.c_str());
  if (c == "self") page = SELF, selfTab = atoi(a.c_str()), selfAt = b == "open" && !career.matches.empty() ? career.matches[0].id : "";
  if (c == "look") look_ = atoi(a.c_str());
  if (c == "watch" && atoi(a.c_str()) < (int)rooms.size()) { RoomOf& r = rooms[(size_t)atoi(a.c_str())]; if (b == "full") r.fill(rng, r.most); logf("dev: watch %s, %d of %d in it", r.name.c_str(), r.players(), r.most); watch(r); }
  if (c == "say") { std::string s = a; for (auto& q : s) if (q == '_') q = ' '; if (play.show == Play::NONE) social.say(s); else play.send(s, false); }
  if (c == "hear") for (auto& s : social.channel) logf("channel: %s (%d): %s", s.name.c_str(), people.level(s.name), s.text.c_str());
  if (c == "heard") for (auto& s : play.chat) logf("match chat: %s (%d)%s%s: %s", s.name.c_str(), s.level, s.watcher ? " [watching]" : "", s.side ? " [team]" : "", s.text.c_str());
  if (c == "room") in = atoi(a.c_str()), page = ROOM;
  if (c == "shop") shopTab = atoi(a.c_str()), shopPick = -1, page = b == "own" ? STORE : SHOP;
  if (c == "dinar") profile.extraDinar = atoi(a.c_str());
  if (c == "name") profile.name = a, profile.fresh = false, page = ROOMS;
  if (c == "level") profile.xp = xpFor(atoi(a.c_str())) + 1000;
  if (c == "clan") { profile.clan = a; profile.clanTag = b; if (profile.clanTag.size() != 4) profile.clanTag.clear(); profile.save(); page = CLAN; }
  if (c == "ranked") findRanked();
}
void Lobby::go(const RoomOf& r) {
  in = -1;
  for (int i = 0; i < (int)rooms.size(); i++) if (&rooms[i] == &r) in = i;
  play.start((Mode)r.mode, r.map, r.mine ? r.most : r.players() + 1, r.skill, r.mine || r.over > 0 ? nullptr : &r);
}
void Lobby::watch(const RoomOf& r, std::string whom) {
  if (r.who.empty()) return;
  in = -1;
  for (int i = 0; i < (int)rooms.size(); i++) if (&rooms[i] == &r) in = i;
  RoomOf q = r;
  if (q.over > 0) q.begin(rng);             // (that one is just over: the next)
  if (whom.empty()) { const Seat* b = &q.who[0]; for (auto& s : q.who) if (s.kills > b->kills) b = &s; whom = b->name; }
  who.clear(); up[0] = up[1] = -1; look_ = -1;
  play.start((Mode)q.mode, q.map, q.players(), q.skill, &q, true, whom);
}
void Lobby::quick() {
  std::vector<int> l;
  for (int i = 0; i < (int)rooms.size(); i++) if (rooms[i].players() < rooms[i].most && !rooms[i].over && (rooms[i].mode == M_WAR ? std::min(rooms[i].score[0], rooms[i].score[1]) > rooms[i].goal() * 0.4f : std::max(rooms[i].score[0], rooms[i].score[1]) < rooms[i].goal() * 0.6f)) l.push_back(i);
  if (l.empty()) for (int i = 0; i < (int)rooms.size(); i++) if (rooms[i].players() < rooms[i].most) l.push_back(i);
  if (!l.empty()) go(rooms[l[(size_t)RNG.i(0, (int)l.size() - 1)]]);
}

// ---------------------------------------------------------------- all of it
void Lobby::sweep(Box b, const char* pic, float grey, Ink c, float zoom) {  // a picture that fills its box
  const Pic* p = ui.picture(pic);
  if (!p) { ui.rect(b, Ink(0x0b141c)); return; }
  float k = std::max(b.w / p->w, b.h / p->h) * zoom, w = b.w / (p->w * k), h = b.h / (p->h * k);
  ui.pic(b, pic, c, 0, grey, {(1 - w) / 2, (1 - h) / 2, w, h});
}
void Lobby::draw(float dt, bool& sets) {
  t += dt; noteT += dt;
  if ((saveT += dt) > 60) saveT = 0, people.save();
  bool popup = page == SHOP || page == STORE;
  const float fw = std::min(1180.0f, ui.W - 56), fx = (ui.W - fw) / 2;
  bool footed = page != NAME && !popup && footTakes(fx, fw);
  ui.blocked = sets || page == NAME || popup || footed || !who.empty();
  sweep({0, 0, ui.W, ui.H}, "front-back");
  // embers going up
  for (auto& e : EMBERS) {
    e.y -= dt * 0.035f * e.z; e.x += dt * 0.012f * std::sin(t * 0.7f + e.w);
    if (e.y < -0.03f) e = {RNG.f(), 1.03f, RNG.f(0.4f, 1.4f), RNG.f() * TAU};
    float x = e.x * ui.W, y = e.y * ui.H, l = 3 + 3 * e.z, a = 0.25f + 0.45f * std::fabs(std::sin(t * 1.6f + e.w));
    ui.line(x, y, x + l, y - l * 0.7f, 1.1f + e.z * 0.7f, Ink(0xffa24a, a));
  }
  if (page != NAME) {
    top(sets);
    float w = std::min(1180.0f, ui.W - 56), x = (ui.W - w) / 2;
    if (page == ROOM && in >= 0 && in < (int)rooms.size()) room({x, 84, w, ui.H - 140});
    else if (page == SELF) self({x, 84, w, ui.H - 140});
    else if (page == RANKS) ranks({x, 84, w, ui.H - 140});
    else if (page == CLAN) clan({x, 84, w, ui.H - 140});
    else {
      left();
      Box b{x + 324, 84, w - 324, ui.H - 140};
      static const char* T[3] = {"ROOM LIST", "CHOOSE MAP", "CREATE ROOM"};
      for (int i = 0; i < 3; i++) { bool on = tab == i; Box q{b.x + i * 202.0f, on ? b.y : b.y + 7, 200, on ? 41.0f : 34.0f}; if (button(q, T[i], on ? S_TABON : S_TAB, 17) && !on) tab = i, look_ = -1; }
      logo({b.x + 622, b.y + 4, b.w - 624, 27}, RIGHT_);
      Box in_{b.x, b.y + 41, b.w, b.h - 41};
      plate(in_, 0.93f);
      if (tab == 0) list(in_); else if (tab == 1) choose(in_); else create(in_);
    }
    ui.blocked = sets || popup || !who.empty();
    foot(x, w, dt);
    ui.blocked = sets;
    if (!popup) person(dt);
  }
  ui.blocked = false;
  if (popup) { ui.blocked = sets; shop({}, page == STORE, dt); }
  if (page == NAME) naming();
  if (noteT < 3 && !note.empty()) { float a = sat((3 - noteT) * 3), w = ui.width(note, F_SAIRA_BOLD, 14) + 40; ui.panel({ui.W / 2 - w / 2, ui.H - 92, w, 32}, {Ink(0x15384e, 0.97f * a), Ink(0x0d2230, 0.97f * a), 0, 1, Ink(CYAN, a)}); ui.textIn({ui.W / 2 - w / 2, ui.H - 92, w, 32}, note, F_SAIRA_BOLD, 14, Ink(0xffffff, a)); }
}
void Lobby::top(bool& sets) {
  float w = std::min(1180.0f, ui.W - 56), x = (ui.W - w) / 2, W = ui.W;
  ui.panel({0, 0, W, 47}, {Ink(0x2a3f52, 0.97f), Ink(0x0c161f, 0.97f)}); ui.rect({0, 46.4f, W, 1.2f}, Ink(0x5f8aa5, 0.85f));
  LevelAt l = levelAt(profile.xp);
  // the badge on its ribbon
  ui.panel({x, 0, 47, 58}, {Ink(0x1b2733), Ink(0x0b1118)});
  for (int i = 0; i < 6; i++) ui.rect({x + i * 3.9f, 58 + i * 1.3f, 47 - i * 7.8f, 1.5f}, Ink(0x0b1118));
  hud.rank(x + 7, 9, 33, l.level, 1, dashesOf(profile.xp));
  {
    float nx = x + 262;
    if (profile.inClan()) {
      const std::string tag = "[" + profile.clanTag + "]";
      ui.text(nx, 18, tag, F_SAIRA_BOLD, 13, Ink(GOLD), RIGHT_, 0, 1);
      nx -= ui.width(tag, F_SAIRA_BOLD, 13) + 6;
    }
    ui.text(nx, 18, ui.cut(profile.name, F_SAIRA_BOLD, 15, std::max(40.0f, nx - (x + 58))), F_SAIRA_BOLD, 15, Ink(0xffffff), RIGHT_, 0, 1);
  }
  char b[16];
  std::snprintf(b, sizeof b, "Lv.%02d", l.level);
  ui.text(x + 55, 33, b, F_SAIRA, 12, Ink(BRIGHT));
  ui.text(x + 262, 33, thousands(l.into) + " / " + thousands(l.need) + " XP", F_SAIRA, 12, Ink(0xd4e2ea), RIGHT_);
  ui.rect({x + 55, 39, 207, 3}, Ink(0x22313c)); ui.rect({x + 55, 39, 207 * l.frac(), 3}, Ink(CYAN));
  Box pic{x + 272, 1.5f, 44, 44};
  bool hot = ui.hot(pic);
  ui.pic(pic, "pic-" + std::to_string(clampv(profile.pic, 0, 11)), Ink(hot ? 1.0f : 0.92f, hot ? 1.0f : 0.92f, hot ? 1.0f : 0.92f)); ui.pic(pic, "border-" + std::to_string(clampv(profile.border, 0, 9)));
  if (clicked(pic)) page = SELF;
  ui.text(W / 2 + 10, 19, rankName(l.level), F_SAIRA, 13, Ink(0xc7d8e2), MID_, 0, 1);
  ui.text(W / 2 + 10, 36, thousands(profile.dinar()) + " Dinar", F_SAIRA_BOLD, 14, Ink(GOLD), MID_, 0, 1);
  float r = x + w;
  if (iconButton({r - 40, 4, 40, 38}, "ico-exit", false, 10)) app.quit();
  if (iconButton({r - 86, 4, 40, 38}, "ico-gear", sets, 10)) sets = true;
  if (button({r - 326, 4, 90, 38}, "CLAN", page == CLAN ? S_TABON : S_PLAIN, 17)) page = CLAN, look_ = -1;
  if (button({r - 230, 4, 136, 38}, "LOBBY", page == ROOMS ? S_TABON : S_PLAIN, 17)) page = ROOMS, look_ = -1;
}
void Lobby::left() {
  // five ways to go, each with a picture of its own: taken in the game, of what is behind it
  struct Way { const char *pic, *name, *under; u32 ink; float h; };
  static const Way W[5] = {{"tile-quick", "QUICK PLAY", "Any mode, the first free place", 0xff8a2c, 0}, {"tile-shop", "SHOP", "", 0xffb84a, 1}, {"tile-inventory", "INVENTORY", "", 0x8fd06a, 1}, {"tile-profile", "PROFILE", "", 0x4fc0ff, 1}, {"tile-ranking", "RANKING", "", 0xffa24a, 1}};
  static float A[5] = {};
  const float w = std::min(1180.0f, ui.W - 56), x = (ui.W - w) / 2, tw = 316, g = 7, h = ui.H - 140, big = std::floor(h * 0.34f), small = (h - big - 4 * g) / 4;
  float y = 84;
  for (int i = 0; i < 5; i++) {
    Box b{x, y, tw, W[i].h ? small : big};
    y += b.h + g;
    bool on = (i == 3 && page == SELF) || (i == 4 && page == RANKS), hot = ui.hot(b), first = i == 0;
    A[i] += ((hot ? 1 : 0) - A[i]) * ease(13, ui.dt);
    float k = A[i], lit = 0.90f + 0.22f * k;
    Ink c(W[i].ink);
    ui.clip(b);
    sweep(b, W[i].pic, 0, Ink(lit, lit, lit), 1.015f + 0.055f * k);
    // (dark where its name stands)
    ui.shade({b.x, b.y, b.w * (first ? 0.9f : 0.74f), b.h}, Ink(0x04080d, first ? 0.72f : 0.93f), Ink(0x04080d, 0));
    ui.panel({b.x, b.y + b.h * 0.42f, b.w, b.h * 0.58f}, {Ink(0x04080d, 0), Ink(0x04080d, first ? 0.82f : 0.45f)});
    ui.shade({b.x, b.y, 96 * k, b.h}, c.fade(0.34f * k), c.fade(0));
    float tx = b.x + 20 + 7 * k, ty = first ? b.y + b.h - 37 : b.y + b.h / 2 + 9;
    ui.text(tx, ty, W[i].name, F_OSWALD, first ? 35 : 24, Ink(0xffffff), LEFT_, 0.025f, 1.6f);
    if (first) ui.text(tx + 1, ty + 21, W[i].under, F_SAIRA, 13.5f, Ink(0xdbe6ec), LEFT_, 0, 1.2f);
    // the way in
    float ax = b.x + b.w - 24 + 5 * k, ay = first ? ty - 11 : b.y + b.h / 2;
    ui.line(ax - 5, ay - 9, ax + 4, ay, 2.6f, Ink(0xffffff).fade(0.35f + 0.65f * k)); ui.line(ax + 4, ay, ax - 5, ay + 9, 2.6f, Ink(0xffffff).fade(0.35f + 0.65f * k));
    ui.unclip();
    ui.rect({b.x, b.y, 3 + 2.5f * k, b.h}, c);
    ui.panel(b, {Ink(0, 0, 0, 0), Ink(0, 0, 0, 0), 0, 1 + 0.6f * k, Ink(0x3b5c72).mixed(c, on ? 1 : k)});
    if (hot) { static int last = -1; if (last != i || k < 0.02f) { if (last != i) ui.sound = "ui_hover"; last = i; } }
    if (!clicked(b)) continue;
    if (i == 0) { quick(); return; }
    if (i == 1) page = SHOP, shopPick = -1;
    if (i == 2) page = STORE, shopPick = -1;
    if (i == 3) page = SELF;
    if (i == 4) page = RANKS, rankScroll = {};
  }
}
static std::string scoreOf(const RoomOf& o) { return o.mode == M_FFA ? std::to_string(o.score[0]) : std::to_string(o.score[0]) + " : " + std::to_string(o.score[1]); }
static int levelOf(const RoomOf& o) { int n = 0; for (auto& s : o.who) n += people.level(s.name); return (int)std::lround(n / std::max(1.0f, (float)o.who.size())); }
void Lobby::list(Box b) {
  static bool openOnly = false;
  tick(b.x + 9, b.y + 20, "Places free", openOnly, 13);
  ui.text(b.x + b.w - 12, b.y + 25, "Click a room to look inside, twice to join", F_SAIRA, 12, Ink(DIM), RIGHT_);
  const float C[9] = {0, 44, 92, 232, 384, 502, 592, 664, 734};
  static const char* H[9] = {"", "No.", "State", "Room", "Mode", "Map", "Players", "Score", "Level"};
  float y = b.y + 38, k = b.w / 810;
  ui.rect({b.x + 1, y, b.w - 2, 22}, Ink(0x04080c, 0.9f));
  for (int i = 1; i < 9; i++) ui.text(b.x + (C[i] + (i == 1 ? 6 : i == 2 ? 20 : 0)) * k + (i > 2 ? 40 * k : 0), y + 15.5f, H[i], F_SAIRA, 12.5f, Ink(BRIGHT), i > 2 ? MID_ : LEFT_);
  y += 22;
  float rh = 31, ly = 0;
  int n = 0, at = 0;
  Box in_{};
  // (the card lies over some of the rows: it is told first where it is, so that a press on it is not one on them)
  bool card = look_ >= 0 && look_ < (int)rooms.size();
  float cw = 392, chh = 330;
  if (card) { ly = b.y + 60 + (look_ + 1) * rh + 6; in_ = {b.x + b.w - cw - 10, std::min(ly, b.y + b.h - chh - 8), cw, chh}; }
  bool over = card && in_.has(ui.mx, ui.my);
  while (y + rh < b.y + b.h - 2) {
    Box r{b.x + 1, y, b.w - 2, rh};
    ui.rect(r, Ink(n & 1 ? 0x0c1822 : 0x122230, 0.75f));
    while (openOnly && at < (int)rooms.size() && rooms[at].players() >= rooms[at].most) at++;
    int i = at++;
    y += rh; n++;
    if (i >= (int)rooms.size()) continue;
    const RoomOf& o = rooms[i];
    bool full = o.players() >= o.most, hot = !over && ui.hot(r), on = look_ == i;
    if (hot || on) ui.shade(r, Ink(0x1f5a80, on ? 0.85f : 0.55f), Ink(0x1f5a80, 0.12f));
    float ty = r.y + rh / 2 + 4.7f;
    char no[8];
    std::snprintf(no, sizeof no, "%03d", i);
    ui.panel({r.x + 8, r.y + 7, 25, 17}, {Ink(0x3a2f12), Ink(0x1d1708), 0, 1, Ink(0xb8923a)}); ui.textIn({r.x + 8, r.y + 7, 25, 17}, "24H", F_SAIRA_BOLD, 9, Ink(0xffdf8a));
    ui.text(b.x + 50 * k, ty, no, F_SAIRA, 13.5f, Ink(TEXT));
    Ink st(full ? 0xe08a3c : 0x35d84a);
    for (int j = 0; j < 8; j++) ui.rect({b.x + 96 * k + j, r.y + rh / 2 - 4 + j * 0.5f, 1.2f, 8.0f - j}, st);
    ui.text(b.x + 112 * k, ty, full ? "Full" : o.over > 0 ? "Next map" : "Playing", F_SAIRA, 13.5f, st);
    ui.text(b.x + (C[3] + 40) * k, ty, ui.cut(o.name, F_SAIRA_BOLD, 13.5f, 180), F_SAIRA_BOLD, 13.5f, Ink(0xffffff), MID_);
    // (a friend is in it: what one earns there counts twice)
    { bool pal = false; for (auto& s : o.who) pal |= social.bond(s.name) == FRIENDS; if (pal) { float nw = std::min(180.0f, ui.width(o.name, F_SAIRA_BOLD, 13.5f)) / 2, px = b.x + (C[3] + 40) * k + nw + 8; ui.panel({px, ty - 12, 32, 16}, {Ink(0x0f5a35), Ink(0x0a3d24), 0, 1, Ink(0x35d07c)}); ui.textIn({px, ty - 12, 32, 16}, "2x", F_SAIRA_BOLD, 12, Ink(0xc6ffdd)); } }
    ui.text(b.x + (C[4] + 40) * k, ty, MODES[o.mode].name, F_SAIRA, 13, Ink(0xd6e3ea), MID_);
    ui.text(b.x + (C[5] + 40) * k, ty, mapTitle(o.map), F_SAIRA, 13, Ink(0xd6e3ea), MID_);
    ui.text(b.x + (C[6] + 40) * k, ty, std::to_string(o.players()) + "/" + std::to_string(o.most), F_SAIRA, 13.5f, Ink(TEXT), MID_);
    ui.text(b.x + (C[7] + 40) * k, ty, scoreOf(o), F_SAIRA_BOLD, 14, Ink(0xff9a3c), MID_);
    int lv = levelOf(o);
    hud.rank(b.x + (C[8] + 24) * k, r.y + rh / 2 - 7, 14, lv); ui.text(b.x + (C[8] + 24) * k + 20, ty, std::to_string(lv), F_SAIRA, 13.5f, Ink(TEXT));
    if (over) continue;
    if (doubled(r)) { in = i; page = ROOM; look_ = -1; return; }
    if (clicked(r)) look_ = on ? -1 : i;
  }
  if (!card || look_ < 0) return;            // (a second click on its row has just shut it)
  // ---- a look inside
  const RoomOf& o = rooms[look_];
  Box p = in_;
  float x = p.x, py = p.y, w = p.w, h = p.h;
  ui.glow(p, Ink(0, 0, 0, 0.7f), 20);
  plate(p, 0.99f);
  ui.rect({x, py, w, 2.4f}, Ink(0x5fb8e8));
  ui.text(x + 14, py + 24, o.name, F_SAIRA_BOLD, 14.5f, Ink(0xffffff)); ui.text(x + w - 14, py + 24, "Playing", F_SAIRA, 13, Ink(0x35d84a), RIGHT_);
  sweep({x + 10, py + 36, 172, 108}, ("map-" + o.map).c_str());
  float tx = x + 194, ty = py + 48;
  for (auto& s : {mapTitle(o.map), "Players: " + std::to_string(o.players()) + " / " + std::to_string(o.most), "Mode: " + std::string(MODES[o.mode].name)}) { ui.text(tx, ty, ui.cut(s, F_SAIRA, 12.5f, w - 206), F_SAIRA, 12.5f, Ink(0xc2d4de)); ty += 17; }
  for (auto& s : ui.wrap(MODES[o.mode].goal, F_SAIRA, 12.5f, w - 206)) { if (ty > py + 116) break; ui.text(tx, ty, s, F_SAIRA, 12.5f, Ink(0xc2d4de)); ty += 16; }
  if (o.mode != M_FFA) ui.text(tx, py + 141, std::string(sideName(0, o.mode)) + "  " + std::to_string(o.score[0]) + " : " + std::to_string(o.score[1]) + "  " + sideName(1, o.mode), F_SAIRA_BOLD, 13, Ink(0xff9a3c));
  int c[2] = {0, 0};
  for (int s = 0; s < 2; s++) ui.rect({x + 10 + s * 189, py + 152, 184, 1.8f}, o.mode == M_FFA ? Ink(CYAN) : o.mode == M_WAR ? Ink(s ? 0xff6250 : 0x62b6ff) : teamInk(s));
  for (auto& s : o.who) {
    int q = s.team & 1;
    if (c[q] >= 8) q ^= 1;
    if (c[q] >= 8) continue;
    float cx = x + 10 + q * 189, cy = py + 167 + c[q]++ * 15.2f;
    Box nb{cx, cy - 12, 184, 15};
    bool hn = ui.hot(nb);
    if (hn) ui.rect(nb, Ink(0x1f5a80, 0.6f));
    ui.text(cx + 14, cy, std::to_string(people.level(s.name)), F_SAIRA, 12, Ink(BRIGHT), RIGHT_); ui.text(cx + 21, cy, ui.cut(s.name, F_SAIRA, 12.5f, 116), F_SAIRA, 12.5f, Ink(hn ? 0xffffff : 0xdde8ee));
    if (clicked(nb)) meet(s.name);
    ui.text(cx + 181, cy, std::to_string(s.kills) + "/" + std::to_string(s.deaths), F_SAIRA, 12, Ink(0xa9c0cd), RIGHT_);
  }
  bool full = o.players() >= o.most;
  const float half = (w - 26) / 2;
  if (button({x + 10, py + h - 40, half, 31}, full ? "Full" : "Join", S_MAIN, 15, !full)) { in = look_; page = ROOM; look_ = -1; }
  else if (button({x + 16 + half, py + h - 40, half, 31}, "Watch", full ? S_MAIN : S_PLAIN, 15, true, "ico-eye")) { watch(o); return; }
  else if (ui.pressed && over) ui.pressed = false;
}
void Lobby::room(Box b) {
  const RoomOf& o = rooms[in];
  plate(b, 0.95f);
  float mid = 250, side = (b.w - mid - 24) / 2;
  bool ffa = o.mode == M_FFA, full = o.players() >= o.most;
  std::vector<const Seat*> row[2];
  for (auto& s : o.who) row[ffa ? (row[0].size() <= row[1].size() ? 0 : 1) : s.team & 1].push_back(&s);
  if (ffa) for (auto& r : row) std::stable_sort(r.begin(), r.end(), [](const Seat* p, const Seat* q) { return p->kills > q->kills; });
  int mine = row[0].size() <= row[1].size() ? 0 : 1;
  for (int s = 0; s < 2; s++) {
    Box q{s ? b.x + b.w - 6 - side : b.x + 6, b.y + 6, side, b.h - 12};
    ui.panel(q, {Ink(0x070d13, 0.92f), Ink(0x070d13, 0.92f), 0, 1, Ink(LINE, 0.7f)});
    const bool war = o.mode == M_WAR;
    Ink c = ffa ? Ink(0x1f5a80) : war ? s ? Ink(0x7c1b12) : Ink(0x0f3d70) : s ? Ink(0x7a5608) : Ink(0x0f6b48);
    if (s) ui.shade({q.x + 1, q.y + 1, q.w - 2, 46}, c.fade(0.25f), c); else ui.shade({q.x + 1, q.y + 1, q.w - 2, 46}, c, c.fade(0.25f));
    std::string title = ffa ? "PLAYERS" : upper(sideName(s, o.mode));
    float sx = s ? q.x + q.w - 48 : q.x + 12;
    if (war) Hud::flag({sx - 3, q.y + 13, 40, 22.5f}, s);
    else if (!ffa) ui.pic({sx, q.y + 7, 34, 34}, "sign-" + std::to_string(s), teamInk(s).mixed(Ink(0xffffff), 0.35f));
    ui.text(ffa ? q.x + 14 : s ? sx - 10 : sx + 44, q.y + 32, title, F_OSWALD, 20, Ink(0xffffff), s && !ffa ? RIGHT_ : LEFT_, 0.02f, 1);
    if (!ffa) ui.text(s ? q.x + 14 : q.x + q.w - 14, q.y + 34, std::to_string(o.score[s]), F_OSWALD, 26, Ink(0xffffff), s ? LEFT_ : RIGHT_, 0, 1);
    const bool many = o.most > 40;                 // (sixty a side: a list to be scrolled)
    float y = q.y + 48, rh = many ? 27 : 34;
    ui.rect({q.x + 1, y, q.w - 2, 20}, Ink(0x04080c, 0.9f));
    ui.text(q.x + 12, y + 14, "Level", F_SAIRA, 12, Ink(BRIGHT)); ui.text(q.x + 90, y + 14, "Player", F_SAIRA, 12, Ink(BRIGHT)); ui.text(q.x + q.w - 62, y + 14, "K", F_SAIRA, 12, Ink(BRIGHT), RIGHT_); ui.text(q.x + q.w - 18, y + 14, "D", F_SAIRA, 12, Ink(BRIGHT), RIGHT_);
    y += 20;
    const Box V{q.x + 1, y, q.w - 2, q.y + q.h - y - 2};
    if (many) { scrolled(V, roomScroll[s], o.most / 2 * rh); y -= roomScroll[s].at; }
    for (int i = 0; i < o.most / 2; i++) {
      Box r{q.x + 1, y, q.w - (many ? 10 : 2), rh};
      if (many && (r.y + r.h < V.y || r.y > V.y + V.h)) { y += rh; continue; }
      const float c_ = many ? -4 : 0;               // (the letters, up with the narrower rows)
      ui.rect(r, Ink(i & 1 ? 0x0a141c : 0x101d28, 0.9f));
      if (i < (int)row[s].size()) {
        const Seat& p = *row[s][i];
        int lv = people.level(p.name);
        if (ui.hot(r)) { ui.shade(r, Ink(0x2a6f9c, 0.75f), Ink(0x1f5a80, 0.45f)); ui.rect({r.x, r.y, 2.4f, r.h}, Ink(BRIGHT)); }
        if (social.bond(p.name) == FRIENDS) ui.pic({q.x + q.w - 112, y + 11 + c_, 13, 13}, "ico-star", Ink(GOLD));
        if (clicked(r)) meet(p.name);
        hud.rank(r.x + 12, y + 6 + c_, 18, lv, 1, dashesOf(people.xpOf(p.name)));
        ui.text(r.x + 40, y + 22 + c_, "Lv." + std::string(lv < 10 ? "0" : "") + std::to_string(lv), F_SAIRA, 12.5f, Ink(BRIGHT)); ui.text(r.x + 90, y + 22 + c_, ui.cut(p.name, F_SAIRA_BOLD, 14, q.w - 200), F_SAIRA_BOLD, 14, Ink(0xffffff));
        ui.text(q.x + q.w - 62, y + 22 + c_, std::to_string(p.kills), F_SAIRA_BOLD, 14, Ink(0xffffff), RIGHT_); ui.text(q.x + q.w - 18, y + 22 + c_, std::to_string(p.deaths), F_SAIRA, 14, Ink(0xa9c0cd), RIGHT_);
      } else if (s == mine && i == (int)row[s].size()) { ui.panel(r, {Ink(0x12384c, 0.6f), Ink(0x12384c, 0.6f), 0, 1, Ink(CYAN)}); ui.textIn(r, "Your place", F_SAIRA_BOLD, 14, Ink(BRIGHT)); }
      y += rh;
    }
    if (many) { ui.unclip(); scrollBar(V, roomScroll[s], o.most / 2 * rh); }
  }
  Box m{b.x + 12 + side, b.y + 6, mid, b.h - 12};
  ui.panel(m, {Ink(0x070d13, 0.92f), Ink(0x070d13, 0.92f), 0, 1, Ink(LINE, 0.7f)});
  // (there is always room for one more who only looks on)
  const float ww = full ? m.w - 88 : 88;
  if (button({m.x, m.y, m.w - ww - 3, 62}, full ? "FULL" : "JOIN", S_MAIN, full ? 17 : 25, !full)) { go(o); return; }
  if (button({m.x + m.w - ww, m.y, ww, 62}, "WATCH", full ? S_MAIN : S_PLAIN, full ? 25 : 17)) { watch(o); return; }
  { std::string pal; int many_ = 0; for (auto& s : o.who) if (social.bond(s.name) == FRIENDS) { if (!many_++) pal = s.name; }
    if (many_) { ui.rect({m.x + 1, m.y + 62, m.w - 2, 34}, Ink(0x0c4428)); ui.text(m.x + m.w / 2, m.y + 76, many_ > 1 ? std::to_string(many_) + " friends are in it" : ui.cut(pal, F_SAIRA_BOLD, 12.5f, 150) + " is in it", F_SAIRA_BOLD, 12.5f, Ink(0xc6ffdd), MID_); ui.text(m.x + m.w / 2, m.y + 91, "Double XP and Dinar", F_SAIRA_BOLD, 13.5f, Ink(0x5dff9f), MID_); }
    else ui.text(m.x + m.w / 2, m.y + 84, MODES[o.mode].name, F_SAIRA_BOLD, 16, Ink(BRIGHT), MID_); }
  ui.rect({m.x + 1, m.y + 96, m.w - 2, 24}, Ink(0x14222e)); ui.text(m.x + 11, m.y + 113, mapTitle(o.map), F_SAIRA_BOLD, 14, Ink(0xffffff));
  sweep({m.x + 4, m.y + 124, m.w - 8, 132}, ("map-" + o.map).c_str());
  if (button({m.x + 4, m.y + 262, m.w / 2 - 6, 30}, "Room list", S_PLAIN, 13)) { page = ROOMS; return; }
  if (button({m.x + m.w / 2 + 2, m.y + 262, m.w / 2 - 6, 30}, "Inventory", S_PLAIN, 13)) { page = STORE; shopPick = -1; return; }
  float y = m.y + 306;
  int left = std::max(0, (int)o.clock);
  char time[16];
  std::snprintf(time, sizeof time, "%d:%02d", left / 60, left % 60);
  for (auto& [k, v] : std::initializer_list<std::pair<const char*, std::string>>{{"Room", o.name}, {"Goal", MODES[o.mode].goal}, {"Players", std::to_string(o.players()) + " / " + std::to_string(o.most)}, {o.mode == M_BOMB ? "Round" : "Time left", o.mode == M_BOMB ? std::to_string(1 + o.score[0] + o.score[1]) : time}}) {
    ui.rect({m.x + 4, y, m.w - 8, 0.8f}, Ink(LINE, 0.5f));
    ui.text(m.x + 11, y + 17, k, F_SAIRA, 12, Ink(DIM));
    auto l = ui.wrap(v, F_SAIRA, 13.5f, m.w - 22);
    float yy = y + 34;
    for (auto& s : l) { ui.text(m.x + 11, yy, s, F_SAIRA, 13.5f, Ink(0xffffff)); yy += 16; }
    y = yy - 6;
  }
}
void Lobby::choose(Box b) {
  ui.text(b.x + 12, b.y + 27, "Choose what to play", F_OSWALD_LIGHT, 20, Ink(0xffffff)); ui.text(b.x + 12, b.y + 45, "You go into a match with a place in it, or a new one", F_SAIRA, 13, Ink(0x8fc8ea));
  float y = b.y + 60, mw = 176;
  static const int* const M = PLAYED;
  for (int i = 0; i < 4; i++) {
    Box r{b.x + 8, y + i * 38.0f, mw, 33};
    bool on = modes[i];
    ui.panel(r, {Ink(on ? 0x173449 : 0x0d1820, 0.95f), Ink(on ? 0x0f2230 : 0x0a131a, 0.95f), 0, 1, Ink(on ? 0x3b7ea6 : LINE, 0.8f)});
    tick(r.x + 8, r.y + r.h / 2, MODES[M[i]].name, modes[i], 13);
  }
  auto l = mapsNow();
  float x = b.x + mw + 20, all = b.x + b.w - 10 - x, w = std::min(300.0f, (all - 6 * ((float)l.size() - 1)) / std::max<size_t>(1, l.size())), h = b.h - 122;
  std::vector<int> can;
  for (size_t i = 0; i < l.size(); i++) {
    size_t at = (size_t)(l[i] - &MAPS[0]);
    Box c{x + i * (w + 6), y, w, h};
    bool ok = false, on = maps[at];
    std::string tag;
    for (int k = 0; k < 4; k++) if (std::find(l[i]->modes.begin(), l[i]->modes.end(), M[k]) != l[i]->modes.end()) { ok |= modes[k]; static const char* S[4] = {"60 V 60", "S&D", "TDM", "FFA"}; tag += (tag.empty() ? "" : " \xC2\xB7 ") + std::string(S[k]); }
    bool hot = ui.hot(c);
    sweep(c, ("map-" + std::string(l[i]->id)).c_str(), on && ok ? 0 : 0.8f, on && ok ? Ink(hot ? 1.08f : 1, hot ? 1.08f : 1, hot ? 1.08f : 1) : Ink(0.5f, 0.5f, 0.5f));
    ui.panel({c.x, c.y + c.h - 60, c.w, 60}, {Ink(0, 0, 0, 0), Ink(0, 0, 0, 0.75f)});
    ui.panel(c, {Ink(0, 0, 0, 0), Ink(0, 0, 0, 0), 0, 1.6f, on && ok ? Ink(CYAN) : Ink(LINE)});
    ui.text(c.x + 10, c.y + 22, mapTitle(l[i]->id), F_OSWALD_LIGHT, 17, Ink(0xffffff), LEFT_, 0, 1.4f);
    ui.text(c.x + c.w - 9, c.y + c.h - 10, tag, F_SAIRA_BOLD, 11, Ink(0xffffff), RIGHT_, 0, 1);
    bool v = maps[at];
    if (tick(c.x + 9, c.y + c.h - 17, "", v, 13)) maps[at] = v; else if (clicked(c)) maps[at] = !maps[at];
    if (on && ok) can.push_back((int)at);
  }
  if (button({b.x + b.w - 224, b.y + b.h - 50, 212, 38}, "PLAY", S_GOLD, 20, !can.empty())) {
    // a room that is on and fits, or a new one
    std::vector<int> fit;
    for (int i = 0; i < (int)rooms.size(); i++) for (int m : can) if (rooms[i].map == MAPS[m].id && rooms[i].players() < rooms[i].most && !rooms[i].over) for (int k = 0; k < 4; k++) if (modes[k] && rooms[i].mode == M[k]) fit.push_back(i);
    if (!fit.empty()) go(rooms[fit[(size_t)RNG.i(0, (int)fit.size() - 1)]]);
    else { const MapOf& m = MAPS[can[(size_t)RNG.i(0, (int)can.size() - 1)]]; RoomOf r; r.map = m.id; r.mine = true; for (int k = 0; k < 4; k++) if (modes[k] && std::find(m.modes.begin(), m.modes.end(), M[k]) != m.modes.end()) r.mode = M[k]; if (r.mode == M_WAR) r.most = 120; go(r); }
  }
}
void Lobby::create(Box b) {
  auto l = mapsNow();
  if (l.empty()) return;
  newMap = clampv(newMap, 0, (int)l.size() - 1);
  const MapOf& m = *l[newMap];
  newMode = clampv(newMode, 0, (int)m.modes.size() - 1);
  float x = b.x + 24, y = b.y + 22, lw = 380;
  ui.text(x, y + 14, "Create a room", F_OSWALD_LIGHT, 20, Ink(0xffffff));
  y += 36;
  auto label = [&](const char* t) { ui.text(x, y, t, F_SAIRA_BOLD, 12.5f, Ink(DIM)); y += 9; };
  label("Name"); typed({x, y, lw, 34}, newName, newFocus, 28, "What it is called"); y += 58;
  label("Map"); { std::vector<std::string> n; for (auto* q : l) n.push_back(mapTitle(q->id)); choice({x, y, lw, 32}, n, newMap); } y += 56;
  label("Mode"); { std::vector<std::string> n; for (int q : l[newMap]->modes) n.push_back(MODES[q].name); newMode = clampv(newMode, 0, (int)n.size() - 1); choice({x, y, lw, 32}, n, newMode); } y += 56;
  const bool big = m.modes[newMode] == M_WAR;
  label("Players"); if (big) choice({x, y, lw, 32}, {"32", "64", "120"}, newMany); else choice({x, y, lw, 32}, {"8", "16", "24"}, newMost); y += 56;
  label("Bots"); choice({x, y, lw, 32}, {"Easy", "Normal", "Hard"}, newSkill); y += 56;
  sweep({x + lw + 30, b.y + 58, b.w - lw - 78, 220}, ("map-" + std::string(l[newMap]->id)).c_str());
  ui.text(x + lw + 42, b.y + 84, mapTitle(l[newMap]->id), F_OSWALD, 20, Ink(0xffffff), LEFT_, 0, 1.4f);
  int mode = l[newMap]->modes[newMode];
  float yy = b.y + 304;
  for (auto& s : ui.wrap(MODES[mode].goal, F_SAIRA, 14, b.w - lw - 78)) { ui.text(x + lw + 30, yy, s, F_SAIRA, 14, Ink(0xc2d4de)); yy += 18; }
  if (button({b.x + b.w - 236, b.y + b.h - 56, 212, 40}, "START", S_GOLD, 20)) { static const int N[3] = {8, 16, 24}; static const float S[3] = {0.25f, 0.5f, 0.8f}; RoomOf r; r.name = newName; r.map = l[newMap]->id; r.mode = mode; r.most = N[newMost]; if (mode == M_WAR) { static const int B[3] = {32, 64, 120}; r.most = B[newMany]; } r.skill = S[newSkill]; r.mine = true; go(r); }
}
void Lobby::findRanked() {
  if (!profile.inClan()) { note = "Create a clan before ranked matchmaking"; noteT = 0; return; }
  if (seekT >= 0) return;
  static const char* TAGS[] = {"RAVN", "IRON", "WOLF", "NOVA", "APEX", "DUST", "BOLT", "HAWK"};
  static const char* NAMES[] = {"Raven Guard", "Iron Line", "Wolf Pack", "Nova Six", "Apex Crew", "Dust Kings", "Bolt Squad", "Hawk Eye"};
  int i = RNG.i(0, 7);
  seekTag = TAGS[i];
  seekClan = NAMES[i];
  seekRank = clampv(profile.clanRank + RNG.i(-140, 140), 100, 3000);
  seekT = 0;
  page = CLAN;
  logf("clan: looking for a ranked match near %d", profile.clanRank);
}
void Lobby::seekRanked(float dt) {
  if (seekT < 0 || play.show != Play::NONE) return;
  seekT += dt;
  if (seekT <= 2.6f) return;
  seekT = -1;
  std::string map = hasMap("harrow") ? "harrow" : "";
  if (map.empty()) for (auto& m : MAPS) if (hasMap(m.id)) { map = m.id; break; }
  if (map.empty() || !profile.inClan()) return;
  const float skill = clampv(0.48f + (seekRank - profile.clanRank) / 700.0f, 0.28f, 0.88f);
  in = -1;
  play.start(M_TDM, map, 12, skill);
  play.ranked = true;
  play.foeRank = seekRank;
  play.foeTag = seekTag;
  play.foeClan = seekClan;
  logf("clan: ranked against %s [%s] at %d", seekClan.c_str(), seekTag.c_str(), seekRank);
}
void Lobby::clan(Box b) {
  plate(b, 0.95f);
  float x = b.x + 28, y = b.y + 28;
  ui.text(x, y + 16, "CLAN", F_OSWALD, 24, Ink(0xffffff));
  ui.text(x + 78, y + 15, "A tag of four letters or digits, shown beside your name", F_SAIRA, 13.5f, Ink(DIM));
  y += 48;
  if (!profile.inClan()) {
    ui.text(x, y, "Clan name", F_SAIRA_BOLD, 12.5f, Ink(DIM));
    typed({x, y + 10, 340, 36}, clanName, clanNameFocus, 18, "What the clan is called");
    ui.text(x + 360, y, "Tag", F_SAIRA_BOLD, 12.5f, Ink(DIM));
    typed({x + 360, y + 10, 120, 36}, clanTag, clanTagFocus, 4, "TAG");
    std::string tag;
    for (char c : clanTag) if (std::isalnum((u8)c) && tag.size() < 4) tag += (char)std::toupper((u8)c);
    if (tag != clanTag) clanTag = tag;
    std::string name = clanName;
    while (!name.empty() && name.front() == ' ') name.erase(name.begin());
    while (!name.empty() && name.back() == ' ') name.pop_back();
    const bool ok = name.size() >= 3 && clanTag.size() == 4;
    if (button({x, y + 64, 180, 40}, "CREATE CLAN", S_GOLD, 16, ok) && ok) {
      profile.clan = name; profile.clanTag = clanTag; profile.clanRank = 1000; profile.clanWins = profile.clanLosses = 0; profile.save();
      note = "Clan [" + profile.clanTag + "] is yours"; noteT = 0;
    }
    if (!ok) ui.text(x, y + 122, "Name at least 3 letters, tag exactly 4", F_SAIRA, 13, Ink(DIM));
    ui.text(x, y + 168, "Ranked matchmaking is for clans. Create one, then search.", F_SAIRA, 14, Ink(0xc2d4de));
    return;
  }
  ui.text(x, y + 8, profile.clan, F_OSWALD, 28, Ink(0xffffff));
  ui.text(x, y + 40, "[" + profile.clanTag + "]", F_SAIRA_BOLD, 18, Ink(GOLD));
  ui.text(x + 90, y + 40, "Rating " + std::to_string(profile.clanRank), F_SAIRA_BOLD, 16, Ink(BRIGHT));
  ui.text(x, y + 70, std::to_string(profile.clanWins) + " won    " + std::to_string(profile.clanLosses) + " lost", F_SAIRA, 14, Ink(0xc2d4de));
  if (seekT < 0) {
    if (button({x, y + 100, 220, 42}, "FIND RANKED MATCH", S_MAIN, 16)) findRanked();
    if (button({x + 236, y + 100, 140, 42}, "LEAVE CLAN", S_RED, 15)) {
      profile.clan.clear(); profile.clanTag.clear(); profile.save();
      clanName.clear(); clanTag.clear();
      note = "You left the clan"; noteT = 0;
    }
    ui.text(x, y + 162, "Ranked is team deathmatch against a clan near your rating.", F_SAIRA, 14, Ink(0xc2d4de));
    ui.text(x, y + 182, "Winning raises the rating. Losing, or leaving the match, lowers it.", F_SAIRA, 14, Ink(0xc2d4de));
  } else {
    ui.text(x, y + 108, "Searching for a clan near rating " + std::to_string(profile.clanRank), F_SAIRA_BOLD, 16, Ink(BRIGHT));
    const int dots = 1 + ((int)(seekT * 3) % 3);
    ui.text(x, y + 134, std::string(dots, '.'), F_SAIRA_BOLD, 18, Ink(GOLD));
    if (button({x, y + 168, 140, 40}, "CANCEL", S_PLAIN, 15)) seekT = -1;
  }
}
void Lobby::naming() {
  ui.rect({0, 0, ui.W, ui.H}, Ink(0x04080c, 0.55f));
  float w = 440, h = 230, x = ui.W / 2 - w / 2, y = ui.H / 2 - h / 2;
  ui.glow({x, y, w, h}, Ink(0, 0, 0, 0.7f), 26);
  plate({x, y, w, h}, 0.985f);
  header({x, y, w, 42}, "WELCOME");
  ui.text(x + 24, y + 76, "What do the others call you?", F_SAIRA, 15, Ink(0xd6e3ea));
  bool enter = typed({x + 24, y + 92, w - 48, 42}, name, nameFocus, 18, "Your name");
  std::string low;
  for (char c : name) if (c != ' ') low += (char)tolower((u8)c);
  const bool tag = low.find("[gm") != std::string::npos;
  if (tag) ui.text(x + 24, y + 152, "The GM tag cannot be used in a name", F_SAIRA, 13, Ink(0xff7a5c));
  bool ok = !name.empty() && !tag;
  if ((button({x + 24, y + h - 62, w - 48, 40}, "Go in", S_MAIN, 17, ok) || enter) && ok) { profile.name = name; profile.fresh = false; profile.save(); newName = name + "'s room"; page = ROOMS; }
}

void Lobby::ranks(Box b) {
  static const char* T[2] = {"TOP PLAYERS", "RANKS"};
  for (int i = 0; i < 2; i++) { bool on = rankTab == i; Box q{b.x + i * 202.0f, on ? b.y : b.y + 7, 200, on ? 41.0f : 34.0f}; if (button(q, T[i], on ? S_TABON : S_TAB, 17) && !on) rankTab = i, rankScroll = {}; }
  b = {b.x, b.y + 41, b.w, b.h - 41};
  if (rankTab == 0) { best(b); return; }
  plate(b, 0.95f);
  int me = levelAt(profile.xp).level;
  ui.text(b.x + 24, b.y + 36, "Ranks", F_OSWALD, 22, Ink(BRIGHT)); ui.text(b.x + 92, b.y + 35, "One for every level. Yours is lit", F_SAIRA, 13.5f, Ink(DIM));
  Box v{b.x + 20, b.y + 54, b.w - 36, b.h - 70};
  int per = 10;
  float cw = v.w / per, ch = 92, all = std::ceil(LEVELS / (float)per) * ch;
  static bool first = true;
  if (first) rankScroll.to = std::max(0.0f, (me / per - 2) * ch), first = false;
  scrolled(v, rankScroll, all);
  for (int k = 1; k <= LEVELS; k++) {
    float x = v.x + ((k - 1) % per) * cw, y = v.y + ((k - 1) / per) * ch - rankScroll.at;
    if (y > v.y + v.h || y + ch < v.y) continue;
    Box q{x + 3, y + 3, cw - 6, ch - 6};
    bool on = k == me, had = k <= me;
    ui.panel(q, {Ink(on ? 0x1f5a80 : 0x122230, 0.9f), Ink(on ? 0x123a55 : 0x0a141c, 0.9f), 0, on ? 1.6f : 0.8f, Ink(on ? BRIGHT : LINE, on ? 1 : 0.5f)});
    ui.pic({q.x + q.w / 2 - 22, q.y + 8, 44, 44}, "rank-" + std::to_string(k), Ink(1, 1, 1, had ? 1 : 0.35f), 0, had ? 0 : 0.7f);
    ui.text(q.x + q.w / 2, q.y + 66, "Level " + std::to_string(k), F_SAIRA_BOLD, 11.5f, Ink(had ? 0xffffff : 0x7f98a6), MID_);
    ui.text(q.x + q.w / 2, q.y + 79, ui.cut(rankName(k), F_SAIRA, 9.5f, q.w - 4), F_SAIRA, 9.5f, Ink(had ? 0xbfd2dd : 0x5f7785), MID_);
  }
  ui.unclip();
  scrollBar(v, rankScroll, all);
}
void Lobby::best(Box b) {
  plate(b, 0.95f);
  // (everybody there is, ourselves among them)
  static std::vector<std::pair<std::string, Soul>> l;
  static float asked = -9;
  if (ui.time - asked > 2 || ui.time < asked) {
    asked = ui.time;
    l = people.best(100);
    Soul me{profile.xp, profile.st.kills, profile.st.deaths, profile.st.wins, profile.st.heads, profile.st.matches};
    size_t at = 0;
    while (at < l.size() && l[at].second.xp >= me.xp) at++;
    l.insert(l.begin() + (long)at, {std::string(), me});
  }
  const float C[6] = {40, 110, 190, 0, 0, 0};
  float x = b.x + 1, w = b.w - 2, y = b.y + 1;
  ui.rect({x, y, w, 26}, Ink(0x04080c, 0.9f));
  auto col = [&](int k) { return x + w - 60 - (3 - k) * 130.0f; };
  ui.text(x + C[0], y + 18, "No.", F_SAIRA, 12.5f, Ink(BRIGHT), MID_); ui.text(x + C[1], y + 18, "Level", F_SAIRA, 12.5f, Ink(BRIGHT)); ui.text(x + C[2], y + 18, "Player", F_SAIRA, 12.5f, Ink(BRIGHT));
  static const char* H[4] = {"Kills", "K/D", "Won", "XP"};
  for (int k = 0; k < 4; k++) ui.text(col(k), y + 18, H[k], F_SAIRA, 12.5f, Ink(BRIGHT), MID_);
  Box v{x, y + 26, w, b.h - 28};
  float rh = 34, all = l.size() * rh;
  scrolled(v, rankScroll, all);
  for (size_t i = 0; i < l.size(); i++) {
    Box r{x, v.y + i * rh - rankScroll.at, w, rh};
    if (r.y > v.y + v.h || r.y + rh < v.y) continue;
    bool me = l[i].first.empty();
    const Soul& s = l[i].second;
    ui.rect(r, me ? Ink(0x1f5a80, 0.9f) : ui.hot(r) ? Ink(0x1b3f58, 0.9f) : Ink(i & 1 ? 0x0a141c : 0x101d28, 0.85f));
    if (!me && clicked(r)) meet(l[i].first);
    float ty = r.y + 22;
    int lv = levelAt(s.xp).level;
    char kd[16];
    std::snprintf(kd, sizeof kd, "%.2f", s.kills / (float)std::max(1, s.deaths));
    ui.text(x + C[0], ty, std::to_string(i + 1), F_SAIRA_BOLD, 14, Ink(i < 3 ? GOLD : 0xffffff), MID_);
    hud.rank(x + C[1], r.y + 6, 18, lv, 1, dashesOf(s.xp)); ui.text(x + C[1] + 26, ty, std::to_string(lv), F_SAIRA, 13.5f, Ink(BRIGHT));
    ui.text(x + C[2], ty, me ? profile.name : l[i].first, F_SAIRA_BOLD, 14, Ink(0xffffff));
    const std::string V[4] = {thousands(s.kills), kd, std::to_string(s.wins), thousands(s.xp)};
    for (int k = 0; k < 4; k++) ui.text(col(k), ty, V[k], F_SAIRA, 13.5f, Ink(k == 3 ? 0xffffff : 0xc7d6de), MID_);
  }
  ui.unclip();
  scrollBar(v, rankScroll, all);
}

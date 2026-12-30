#include "screens.h"
#include "lobby.h"
#include "../game/app.h"
#include "../game/gallery.h"
using namespace look;

Screens screens_;
static Gallery::Figure FIG;
static const float NAME_STAYS = 1.1f, NAME_GOES = 0.45f;

void Screens::open() { lobby.open(); }
bool Screens::wantsMouse() const { return menu || sets || play.classScreen || hud.typing || play.show == Play::JOIN || play.show == Play::ENDED || play.show == Play::NONE || play.show == Play::LOADING; }
void Screens::dev(const std::string& c, const std::string& a, const std::string& b) {
  if (c == "menu") menu = a == "on";
  else if (c == "sets") sets = a == "on", setTab = atoi(b.c_str());
  else if (c == "leave") leaveMatch();
  else if (c == "slot") deployKind = atoi(a.c_str());
  else lobby.dev(c, a, b);
}
void Screens::draw(float dt) {
  gallery.frame();
  lobby.live(dt);
  if (play.show == Play::NONE) {
    menu = false;
    // (the name still stands over it: a key or a click takes that away and does nothing else)
    if (nameT < NAME_STAYS) { if (ui.pressed || !ui.keys.empty()) nameT = NAME_STAYS; ui.pressed = false; ui.keys.clear(); ui.typed.clear(); }
    lobby.draw(dt, sets);
    if (sets) settings_();
    name(dt);
    return;
  }
  if (play.show == Play::LOADING) { loading(); return; }
  bool esc = false;
  for (int k : ui.keys) if (k == VK_ESCAPE) esc = true;
  if (listening >= 0) esc = false;
  if (hud.typing) { chatting(); esc = false; }
  else if (!menu && !sets && !play.classScreen && play.show != Play::ENDED) {
    for (int k : ui.keys) {
      bool all = k == settings.keys[A_CHAT][0] || k == settings.keys[A_CHAT][1], team = k == settings.keys[A_TEAMCHAT][0] || k == settings.keys[A_TEAMCHAT][1];
      if (k && (all || team)) { hud.typing = true; hud.typingTeam = team; hud.line.clear(); ui.typed.clear(); break; }
      if (k == settings.keys[A_CLASS][0] && play.show == Play::LIVE) { play.change(); break; }
      if (k == VK_SPACE && (play.then() || play.show == Play::FALLING)) { play.skip(); break; }
      if (k == 'R' && play.show == Play::WATCH && play.killer != NOONE) { play.again(); break; }
    }
  }
  if (esc) { if (sets) sets = false; else if (play.classScreen && play.show == Play::LIVE) play.classScreen = false; else menu = !menu; ui.sound = "ui_click"; }
  if (play.show == Play::ENDED) { ended(dt); if (!menu) { for (int k : ui.keys) if (k == 'R' && play.bestReel()) play.again(); return; } }
  deployA += ((play.classScreen ? 1 : 0) - deployA) * ease(20, dt);
  bool under = menu || sets;
  if (play.classScreen && play.show != Play::ENDED) { ui.blocked = under; deploy(dt); ui.blocked = false; }
  if (menu && !sets) pause();
  if (sets) settings_();
}

// ---------------------------------------------------------------- the game's name, for a moment, when it begins
void Screens::name(float dt) {
  if (nameT >= NAME_STAYS + NAME_GOES) return;
  nameT += std::min(dt, 0.05f);
  float in = smooth(0, 0.35f, nameT), a = 1 - sat((nameT - NAME_STAYS) / NAME_GOES), W = ui.W, H = ui.H, w = 470 * (0.97f + 0.03f * in + 0.012f * nameT);
  a *= a * (3 - 2 * a);
  ui.rect({0, 0, W, H}, Ink(0x060a0f, a));
  ui.glow({W / 2 - 230, H / 2 - 26, 230, 40}, Ink(0x2c6f9e, 0.20f * a * in), 90, 20); ui.glow({W / 2 + 40, H / 2 - 26, 210, 40}, Ink(0xff7a1a, 0.24f * a * in), 90, 20);
  float h = 0;
  if (const Pic* p = ui.picture("logo")) h = w * p->h / p->w;
  logo({W / 2 - w / 2, H / 2 - h / 2, w, h}, MID_, a * in);
}

// ---------------------------------------------------------------- while a map is read
void Screens::loading() {
  float W = ui.W, H = ui.H;
  const Pic* p = ui.picture("map-" + play.mapId);
  if (p) { float k = std::max(W / p->w, H / p->h) * 1.02f; ui.pic({(W - p->w * k) / 2, (H - p->h * k) / 2, p->w * k, p->h * k}, "map-" + play.mapId, Ink(0.62f, 0.66f, 0.70f)); }
  ui.panel({0, H - 230, W, 230}, {Ink(0x050a0e, 0), Ink(0x050a0e, 0.95f)}); ui.panel({0, 0, W, 120}, {Ink(0x050a0e, 0.7f), Ink(0x050a0e, 0)});
  float x = 64, y = H - 104;
  ui.text(x, y, play.mapName, F_OSWALD, 46, Ink(0xffffff), LEFT_, 0.01f, 1.5f);
  ui.text(x, y + 26, std::string(MODES[play.mode].name) + "   \xC2\xB7   " + MODES[play.mode].goal, F_SAIRA, 16, Ink(0xbfd4df), LEFT_, 0.01f, 1);
  logo({W - 64 - 230, 34, 230, 30}, RIGHT_);
  float k = play.loaded(), bw = W - 128;
  static float shown = 0;
  if (k < shown) shown = 0;
  shown += (k - shown) * ease(9, ui.dt);
  ui.rect({x, H - 48, bw, 5}, Ink(0xffffff, 0.14f)); ui.rect({x, H - 48, bw * shown, 5}, Ink(CYAN));
  ui.text(x + bw, H - 56, std::to_string((int)(shown * 100)) + "%", F_SAIRA_BOLD, 13, Ink(0xdfeaf0), RIGHT_, 0, 1);
}

// ---------------------------------------------------------------- who one goes in as, and where
static void bolts(Box b) { for (int i = 0; i < 4; i++) { float x = i & 1 ? b.x + b.w - 11 : b.x + 11, y = i & 2 ? b.y + b.h - 11 : b.y + 11; ui.panel({x - 5, y - 5, 10, 10}, {Ink(0xb6bcc2), Ink(0x4d545b), 5, 1, Ink(0x12161a, 0.9f)}); ui.line(x - 2.4f, y - 2.4f, x + 2.4f, y + 2.4f, 1.2f, Ink(0x23292e)); } }
struct Opt { std::string name, note; int item = 0, parts = 0, paint = 0; bool open = true, used = false; std::function<void()> take; int n = 0; };
static std::vector<Opt> optionsOf(int klass, int row) {
  std::vector<Opt> l;
  Profile::Pick& p = profile.pick[klass];
  auto arms = [&](const Json& list, int k, bool used, std::function<void()> f) {
    const Json& o = list[k];
    Opt q;
    q.name = o["name"].str(); q.item = o["gun"].i(); q.parts = profile.partsOf(q.item); q.paint = profile.paintOf(q.item); q.open = profile.open(o); q.used = used; q.take = f;
    q.note = !q.open ? (profile.level() < o["level"].i(1) ? "Level " + std::to_string(o["level"].i(1)) : thousands(o["price"].i()) + " dinar") : o.has("price") ? "Yours" : "Base item";
    l.push_back(q);
  };
  if (row == 0) for (int i = 0; i < CLASSES_[klass].count; i++) { int k = CLASSES_[klass].guns[i]; arms(Profile::shop("GUNS"), k, profile.kitOf(klass).gun == Profile::shop("GUNS")[k]["gun"].i(), [&p, k] { p.gun = k; }); }
  if (row == 1) for (int k = 0; k < (int)Profile::shop("SIDEARMS").size(); k++) arms(Profile::shop("SIDEARMS"), k, profile.kitOf(klass).side == Profile::shop("SIDEARMS")[k]["gun"].i(), [&p, k] { p.side = k; });
  if (row == 2) for (int k = 0; k < (int)Profile::shop("MELEES").size(); k++) arms(Profile::shop("MELEES"), k, profile.kitOf(klass).melee == Profile::shop("MELEES")[k]["gun"].i(), [&p, k] { p.melee = k; });
  if (row >= 5) {
    int s = row - 5;
    const Json& ex = Profile::shop("EXTRAS");
    for (int k = 0; k < (int)ex.size(); k++) {
      const Json& o = ex[k];
      std::string nm = o["name"].str();
      // (what the matches have by now)
      int item = Profile::extra(o);
      if (k && !item && !o.has("ammo")) continue;
      Opt q;
      q.name = nm; q.item = item; q.open = profile.open(o); q.used = p.extra[s] == k; q.n = o["n"].i(); q.take = [&p, s, k] { p.extra[s] = k; };
      q.note = !q.open ? (profile.level() < o["level"].i(1) ? "Level " + std::to_string(o["level"].i(1)) : thousands(o["price"].i()) + " dinar") : k ? o["blurb"].str() : "Nothing here";
      l.push_back(q);
    }
    for (int k = 0; k < (int)Profile::shop("GUNS").size(); k++) if (profile.open(Profile::shop("GUNS")[k])) arms(Profile::shop("GUNS"), k, p.extra[s] == 64 + k, [&p, s, k] { p.extra[s] = 64 + k; });
    for (int k = 0; k < (int)Profile::shop("SIDEARMS").size(); k++) if (profile.open(Profile::shop("SIDEARMS")[k])) arms(Profile::shop("SIDEARMS"), k, p.extra[s] == 128 + k, [&p, s, k] { p.extra[s] = 128 + k; });
  }
  return l;
}
// a weapon as it looks, or its picture until that is made
static void gunAt(Box b, int item, int parts, int paint, float a = 1) {
  if (const Tex* t = gallery.weapon(item, parts, paint)) { float k = std::min(b.w / Gallery::GW, b.h / Gallery::GH), w = Gallery::GW * k, h = Gallery::GH * k; ui.tex({b.x + (b.w - w) / 2, b.y + (b.h - h) / 2, w, h}, t->srv, Ink(1, 1, 1, a)); }
  else Hud::gunPic(b, item, Ink(1, 1, 1, a));
}
void Screens::deploy(float dt) {
  static const char* ICO[5] = {"cls-assault", "cls-scout", "cls-medic", "cls-sniper", "cls-heavy"};
  float W = 1150, H = 622, x0 = (ui.W - W) / 2, y0 = (ui.H - H) / 2 - 6, a = deployA;
  ui.rect({0, 0, ui.W, ui.H}, Ink(0x04080b, 0.55f * a));
  int& k = play.klass;
  auto metal = [&](Box b) { ui.glow({b.x, b.y + 4, b.w, b.h}, Ink(0, 0, 0, 0.55f), 22, 4); ui.panel(b, {Ink(0x3a3f45), Ink(0x16191c), 4, 1.4f, Ink(0x5c636a)}); ui.rect({b.x + 3, b.y + 1.5f, b.w - 6, 1}, Ink(0xffffff, 0.16f)); bolts(b); };
  // ---- who
  Box L{x0, y0, 538, H};
  metal(L);
  ui.text(L.x + 20, L.y + 31, "BRANCH", F_OSWALD, 20, Ink(0xf3f5f6), LEFT_, 0.02f, 1);
  float tw = 98, ty = L.y + 47;
  Box sheet{L.x + 17, L.y + 76, L.w - 34, L.h - 93};
  ui.panel(sheet, {Ink(0xc3c7cb), Ink(0xe2e4e6), 0});
  for (int i = 0; i < 5; i++) {
    Box t{sheet.x + i * (tw + 3.4f), i == k ? ty - 4 : ty, tw, i == k ? 34.0f : 30.0f};
    bool on = i == k, hot = ui.hot(t);
    ui.panel(t, {on ? Ink(0xe9ebec) : Ink(hot ? 0x8d949a : 0x757c83), on ? Ink(0xc7cbce) : Ink(hot ? 0x70777d : 0x565d63), 4});
    if (!on) ui.rect({t.x, t.y + t.h - 3, t.w, 3}, Ink(0x3b4046, 0.7f));
    ui.textIn({t.x, t.y, t.w, t.h - 2}, upper(CLASSES_[i].name), F_SAIRA_BOLD, 13, on ? Ink(0x1b2025) : Ink(0xeef1f3), MID_, 0.02f, on ? 0 : 0.8f);
    if (!on && clicked(t)) { k = i; deployKind = -1; profile.klass = i; }
  }
  Kit kit = profile.kitOf(k);
  // the soldier, as he will be
  {
    Box v{sheet.x + 4, sheet.y + 8, 240, sheet.h - 26};
    ui.panel({v.x + 44, v.y + v.h - 26, 150, 20}, {Ink(0, 0, 0, 0.30f), Ink(0, 0, 0, 0.30f), 10, 0, {}, 12});
    gallery.figure(FIG, 480, (int)(480 * v.h / v.w), dt, (int)(hashStr(profile.name) % 3), kit.gun, kit.parts, kit.paint, 1.0f, 0);
    if (FIG.tex.srv) ui.tex(v, FIG.tex.srv);
    if (ui.hot(v) && ui.down) { static float lx = 0; if (ui.pressed) lx = ui.mx; FIG.turn += (ui.mx - lx) * 0.012f; lx = ui.mx; }
    ui.text(v.x + 8, v.y + v.h + 11, "Drag to turn", F_SAIRA, 10, Ink(0x6d757b));
  }
  // what he carries, a row for each place
  float rx = sheet.x + 250, rw = sheet.w - 258, rh = 57, ry = sheet.y + 8;
  struct RowOf { int item = 0, parts = 0, paint = 0, n = 0; std::string name; bool can = true; std::string note; } rows[8];
  auto nameOf = [](int it) { const GunDef* d = guns.of(it); return it == guns.hp ? std::string("HP shot") : it == guns.sp ? std::string("SP shot") : it == guns.grenade ? std::string("Grenade") : d ? d->name : std::string(); };
  rows[0] = {kit.gun, kit.parts, kit.paint, 0, nameOf(kit.gun)}; rows[1] = {kit.side, kit.sideParts, kit.sidePaint, 0, nameOf(kit.side)}; rows[2] = {kit.melee, 0, 0, 0, nameOf(kit.melee)};
  rows[3] = {guns.grenade, 0, 0, 2, "Grenade", false};
  if (k == 2) rows[4] = {guns.hp, 0, 0, 2, "HP shot", false}; else rows[4] = {0, 0, 0, 0, "Medics only", false};
  for (int i = 0; i < 3; i++) {
    const Json& sl = Profile::shop("SLOTS")[i];
    RowOf& r = rows[5 + i];
    if (!profile.open(sl)) { r.can = false; r.name = "Locked"; r.note = "Level " + std::to_string(sl["level"].i()) + ", " + thousands(sl["price"].i()) + " dinar"; continue; }
    int e = profile.pick[k].extra[i];
    r.name = "Empty";
    if (k == 2 && i == 0 && !e) { r.item = guns.sp; r.n = 2; r.name = "SP shot"; }
    else if (e >= 128) { r.item = Profile::shop("SIDEARMS")[e - 128]["gun"].i(); r.parts = profile.partsOf(r.item); r.paint = profile.paintOf(r.item); r.name = nameOf(r.item); }
    else if (e >= 64) { r.item = Profile::shop("GUNS")[e - 64]["gun"].i(); r.parts = profile.partsOf(r.item); r.paint = profile.paintOf(r.item); r.name = nameOf(r.item); }
    else if (e) { const Json& o = Profile::shop("EXTRAS")[e]; r.name = o["name"].str(); r.n = o["n"].i(); r.item = Profile::extra(o); }
  }
  for (int i = 0; i < 8; i++) {
    Box b{rx, ry + i * (rh + 5), rw, rh};
    RowOf& r = rows[i];
    bool on = deployKind == i, hot = r.can && ui.hot(b), none = !r.item;
    Ink t = on ? Ink(0xffffff) : none ? Ink(0xb7bcc0) : Ink(hot ? 0xa9b0b6 : 0x979ea4), f = on ? Ink(0xe4e7e9) : none ? Ink(0xc6cacd) : Ink(hot ? 0x8d949a : 0x7c8389);
    ui.panel(b, {t, f, 4, 1, on ? Ink(0x3fa9dc) : Ink(0x5d646a, none ? 0.35f : 0.8f)});
    ui.rect({b.x + 3, b.y + 1.2f, b.w - 6, 0.9f}, Ink(0xffffff, 0.35f));
    ui.text(b.x + 9, b.y + 17, "0" + std::to_string(i + 1), F_SAIRA_BOLD, 13, on ? Ink(0x8a9299) : Ink(0xeef1f3, none ? 0.75f : 1));
    if (r.item) gunAt({b.x + 58, b.y + 3, b.w - 100, b.h - 17}, r.item, r.parts, r.paint);
    ui.text(b.x + 34, b.y + b.h - 8, upper(r.name), F_SAIRA_BOLD, 11.5f, none ? Ink(0x59616a) : on ? Ink(0x15191d) : Ink(0x1c2227), LEFT_, 0.01f);
    if (!r.note.empty()) ui.text(b.x + b.w - 26, b.y + b.h - 8, r.note, F_SAIRA, 10, Ink(0x59616a), RIGHT_);
    if (r.n) { ui.panel({b.x + b.w - 32, b.y + b.h - 19, 14, 14}, {Ink(0xffffff), Ink(0xffffff), 1, 1, Ink(0x5d646a)}); ui.textIn({b.x + b.w - 32, b.y + b.h - 19, 14, 14}, std::to_string(r.n), F_SAIRA_BOLD, 10.5f, Ink(0x15191d)); }
    if (r.can) for (int j = 0; j < 7; j++) { float u = j / 6.0f, hh = 5.5f * (1 - u); ui.rect({b.x + b.w - 13 + j * 0.85f, b.y + b.h / 2 - hh, 1.1f, hh * 2}, on ? Ink(0x2b3238) : Ink(0xf1f3f4)); }
    if (r.can && clicked(b)) { deployKind = on ? -1 : i; flyScroll = {}; }
  }
  for (float q = sheet.x; q < sheet.x + sheet.w; q += 7) ui.line(q, sheet.y + sheet.h, std::min(q + 7, sheet.x + sheet.w), sheet.y + sheet.h - 7, 1.6f, Ink(0x9aa0a5, 0.8f));

  // ---- where
  Box R{x0 + 551, y0, W - 551, H};
  metal(R);
  float left = play.respawnIn();
  char num[8];
  std::snprintf(num, sizeof num, "%02d", (int)std::ceil(left));
  ui.text(R.x + 22, R.y + 45, num, F_OSWALD, 34, Ink(left > 0.05f ? 0xffc44d : 0xf3f5f6), LEFT_, 0.02f, 1);
  int count[5] = {};
  for (auto& q : play.pl) if (q.used && (play.mode == M_FFA || q.team == play.mine.team)) count[clampv(q.klass, 0, 4)]++;
  float cx = R.x + R.w - 22;
  for (int i = 4; i >= 0; i--) { char c[8]; std::snprintf(c, sizeof c, "%02d", count[i]); cx -= ui.text(cx, R.y + 41, c, F_OSWALD, 20, Ink(0xf3f5f6), RIGHT_, 0, 1) + 6; ui.pic({cx - 17, R.y + 24, 18, 18}, ICO[i], Ink(0xf3f5f6)); cx -= 34; }
  Box M{R.x + 17, R.y + 60, R.w - 34, H - 124};
  ui.rect({M.x - 2, M.y - 2, M.w + 4, M.h + 4}, Ink(0xdfe3e6));
  // (as much of it as fits the window)
  hud.minimap(play, M, std::max(play.map()->meta["arena"]["hx"].f(50), play.map()->meta["arena"]["hz"].f(50) * M.w / M.h) * 2 + 8, false, false);
  ui.text(M.x + 12, M.y + 24, play.mapName, F_SAIRA_BOLD, 16, Ink(0xffffff), LEFT_, 0, 1.4f);
  static const char* POLE[4] = {"N", "E", "S", "W"};
  const vec2 at[4] = {{0.5f, 0.05f}, {0.97f, 0.5f}, {0.5f, 0.98f}, {0.03f, 0.5f}};
  for (int i = 0; i < 4; i++) ui.text(M.x + M.w * at[i].x, M.y + M.h * at[i].y + (i == 0 ? 8 : i == 2 ? -4 : 6), POLE[i], F_OSWALD, 17, Ink(0xffffff, 0.5f), MID_, 0, 1);
  bool live = play.show == Play::LIVE;
  Box ok{R.x + R.w - 17 - 150, R.y + H - 51, 150, 34};
  bool hot = ui.hot(ok);
  std::string say = play.wantIn ? "Going in" : live ? "OK, next life" : "OK";
  ui.panel(ok, {Ink(hot ? 0xb9c0c5 : 0x9ba2a8), Ink(hot ? 0x8b9298 : 0x6d747a), 2, 1.2f, Ink(0xd5dade)});
  ui.textIn(ok, say, F_SAIRA_BOLD, 15, Ink(0xffffff), MID_, 0.03f, 1);
  bool go = clicked(ok);
  for (int q : ui.keys) if (!ui.blocked && (q == VK_RETURN || (q == VK_SPACE && !live))) go = true;
  if (go && !play.wantIn) { deployKind = -1; play.deploy(k); profile.save(); }
  if (!live) { std::string hint = play.board.waits ? std::string("The match begins once you are in") : play.board.phase == Match::WARMUP ? "The match starts in " + std::to_string((int)std::ceil(play.board.phaseT)) : play.killer != NOONE && play.watching != NOONE && play.watching < (int)play.pl.size() ? "Watching " + play.pl[play.watching].name + ".  [R] shows the kill again" : "Space or Enter goes in"; ui.text(R.x + 20, R.y + H - 29, hint, F_SAIRA, 12.5f, Ink(0xb9c2c8), LEFT_, 0, 1); }

  // ---- what there is to pick from, out from under the left plate
  if (deployKind >= 0) {
    std::vector<Opt> l = optionsOf(k, deployKind);
    Box F{L.x + L.w - 2, L.y + 24, 178, H - 60};
    ui.glow({F.x, F.y + 3, F.w, F.h}, Ink(0, 0, 0, 0.5f), 18, 2);
    ui.panel(F, {Ink(0xaeb3b8), Ink(0xc9cdd0), 0, 1, Ink(0x5d646a)});
    ui.text(F.x + F.w / 2, F.y + 21, "INVENTORY", F_SAIRA_BOLD, 13, Ink(0xffffff), MID_, 0.02f, 1);
    Box V{F.x + 8, F.y + 31, F.w - 12, F.h - 39};
    float h = 78, all = l.size() * h;
    scrolled(V, flyScroll, all);
    for (size_t i = 0; i < l.size(); i++) {
      Opt& o = l[i];
      Box b{V.x, V.y + i * h - flyScroll.at, V.w - 6, h - 6};
      if (b.y > V.y + V.h || b.y + b.h < V.y) continue;
      bool hv = o.open && ui.hot(b);
      ui.panel(b, {Ink(o.open ? hv ? 0xffffff : 0xf0f2f3 : 0xa2a8ad), Ink(o.open ? hv ? 0xe6e9eb : 0xd6dadd : 0x959ba0), 3, o.used ? 2.0f : 1.0f, o.used ? Ink(0x1fbf3c) : Ink(0x868d93)});
      if (o.item) gunAt({b.x + 14, b.y + 6, b.w - 28, b.h - 36}, o.item, o.parts, o.paint, o.open ? 1 : 0.45f);
      ui.text(b.x + b.w / 2, b.y + b.h - 18, ui.cut(o.name, F_SAIRA_BOLD, 12, b.w - 10), F_SAIRA_BOLD, 12, Ink(0x14181c), MID_);
      ui.text(b.x + b.w / 2, b.y + b.h - 6, ui.cut(o.note, F_SAIRA, 9.5f, b.w - 8), F_SAIRA, 9.5f, o.open ? Ink(0x5b636a) : Ink(0x8c1f18), MID_);
      if (o.used) { ui.panel({b.x, b.y, 38, 13}, {Ink(0xe0148a), Ink(0xc20d74)}); ui.textIn({b.x, b.y, 38, 13}, "In use", F_SAIRA_BOLD, 9.5f, Ink(0xffffff)); }
      if (o.open && clicked(b)) { o.take(); deployKind = -1; }
    }
    ui.unclip();
    scrollBar(V, flyScroll, all);
  }
}

// ---------------------------------------------------------------- Esc
void Screens::pause() {
  ui.rect({0, 0, ui.W, ui.H}, Ink(0x03070a, 0.55f));
  float w = 300, x = ui.W / 2 - w / 2, h = 256, y = ui.H / 2 - h / 2 - 20;
  Box b{x, y, w, h};
  ui.glow(b, Ink(0, 0, 0, 0.6f), 24);
  plate(b, 0.97f);
  header({x, y, w, 38}, "MENU");
  ui.textIn({x, y, w - 14, 38}, std::string(MODES[play.mode].name) + " \xC2\xB7 " + play.mapName, F_SAIRA, 11.5f, Ink(DIM), RIGHT_);
  y += 52;
  auto one = [&](const char* t, const char* ico, Style s) { bool r = button({x + 14, y, w - 28, 36}, t, s, 14, true, ico); y += 42; return r; };
  if (one("Back to the match", "ico-arrowRight", S_MAIN)) menu = false;
  if (one("Change class", "ico-person", S_PLAIN)) { menu = false; play.change(); }
  if (one("Settings", "ico-gear", S_PLAIN)) sets = true;
  y += 6;
  if (one("Leave the match", "ico-exit", S_RED)) leaveMatch();
}
void Screens::leaveMatch() { menu = sets = false; hud.typing = false; play.leave(); lobby.back(); }

void Screens::chatting() {
  for (size_t i = 0; i < ui.typed.size();) { size_t j = i; nextLetter(ui.typed, i); if (hud.line.size() + (i - j) <= 120) hud.line.append(ui.typed, j, i - j); }
  for (int k : ui.keys) {
    if (k == VK_BACK && !hud.line.empty()) { size_t n = hud.line.size() - 1; while (n > 0 && ((u8)hud.line[n] & 0xC0) == 0x80) n--; hud.line.resize(n); }
    if (k == VK_ESCAPE) { hud.typing = false; return; }
    if (k == VK_RETURN) { play.send(hud.line, hud.typingTeam); hud.typing = false; return; }
  }
}

// ---------------------------------------------------------------- the end of it
void Screens::ended(float dt) {
  float W = ui.W, t = play.showT;
  bool ffa = play.mode == M_FFA, won = ffa ? play.board.winner == play.me : play.board.winner == play.mine.team;
  ui.rect({0, 0, W, ui.H}, Ink(0x04080c, 0.62f * sat(t * 3)));
  std::string title = play.board.winner < 0 ? "DRAW" : won ? "VICTORY" : "DEFEAT";
  Ink c = play.board.winner < 0 ? Ink(0xdfe7ea) : won ? Ink(0x7fe8ff) : Ink(0xff7a5c);
  float a = sat(t * 4);
  ui.text(W / 2, 62, title, F_OSWALD, 48, c.fade(a), MID_, 0.05f, 2);
  const Player* best = play.bestId >= 0 && play.bestId < (int)play.pl.size() ? &play.pl[play.bestId] : nullptr;
  if (best) ui.text(W / 2, 82, "Best of the match: " + best->name + "  \xC2\xB7  " + std::to_string(best->kills) + " kills", F_SAIRA, 13.5f, Ink(0xcfe0e8, a), MID_, 0, 1);
  hud.scoreboard(play, sat(t * 3 - 0.3f));
  // what it brought
  LevelAt l = levelAt(profile.xp);
  float w = 420, x = W / 2 - w / 2, y = ui.H - 118;
  plate({x, y, w, 56}, 0.94f * a);
  hud.rank(x + 12, y + 8, 34, l.level, 1, dashesOf(profile.xp));
  ui.text(x + 58, y + 22, rankName(l.level), F_SAIRA_BOLD, 14, Ink(0xffffff, a));
  ui.text(x + w - 14, y + 22, "+" + thousands(play.mine.xp) + " XP    +" + thousands(play.mine.xp / 10) + " dinar", F_SAIRA_BOLD, 13, Ink(GOLD, a), RIGHT_);
  ui.rect({x + 58, y + 34, w - 72, 5}, Ink(0x22313c)); ui.rect({x + 58, y + 34, (w - 72) * l.frac() * smooth(0.4f, 1.8f, t), 5}, Ink(CYAN));
  bool next = button({W / 2 - 214, ui.H - 52, 208, 36}, "Next match", S_MAIN, 14), out = button({W / 2 + 6, ui.H - 52, 208, 36}, "Back to the lobby", S_PLAIN, 14);
  float left = 25 - t;
  if (play.bestReel()) { float rx = W / 2 - 414; rx += keyCap(rx, ui.H - 42, "R", 10.5f) + 7; ui.text(rx, ui.H - 29, "Watch the best play", F_SAIRA, 13, Ink(0x9fb6c2), LEFT_, 0, 1); }
  if (left < 10 && left > 0) ui.text(W / 2 + 222, ui.H - 29, "Lobby in " + std::to_string((int)std::ceil(left)), F_SAIRA, 12, Ink(0x9fb6c2), LEFT_, 0, 1);
  if (next) { Mode m = play.mode; std::string id = play.mapId; int n = (int)play.pl.size(); play.start(m, id, n, 0.5f); return; }
  if (out || left <= 0) leaveMatch();
  (void)dt;
}

// ---------------------------------------------------------------- settings
void Screens::settings_() {
  ui.rect({0, 0, ui.W, ui.H}, Ink(0x03070a, 0.6f));
  float w = 800, h = 520, x = ui.W / 2 - w / 2, y = ui.H / 2 - h / 2;
  ui.glow({x, y, w, h}, Ink(0, 0, 0, 0.6f), 26);
  plate({x, y, w, h}, 0.985f);
  header({x, y, w, 40}, "SETTINGS");
  if (iconButton({x + w - 34, y + 7, 26, 26}, "ico-xmark", false, 7)) { sets = false; app.apply(); settings.save(); return; }
  static const char* TABS[4] = {"Picture", "Sound", "Mouse and aim", "Keys"};
  static const char* ICOS[4] = {"ico-eye", "ico-speaker", "ico-headshot", "ico-keyboard"};
  for (int i = 0; i < 4; i++) {
    Box b{x + 1, y + 52 + i * 40.0f, 176, 38};
    bool on = setTab == i;
    if (on) { ui.panel(b, {Ink(0x1d4766), Ink(0x15344b)}); ui.rect({b.x, b.y, 3, b.h}, Ink(BRIGHT)); } else if (ui.hot(b)) ui.rect(b, Ink(0x1d4766, 0.35f));
    ui.pic({b.x + 16, b.y + 12, 14, 14}, ICOS[i], Ink(on ? 0xffffff : 0x9fb8c6));
    ui.textIn({b.x + 40, b.y, 130, b.h}, TABS[i], F_SAIRA_BOLD, 14, Ink(on ? 0xffffff : 0xb9ccd7), LEFT_);
    if (clicked(b)) setTab = i, setScroll = {}, listening = -1;
  }
  ui.rect({x + 178, y + 41, 1, h - 42}, Ink(LINE, 0.6f));
  Box V{x + 200, y + 54, w - 220, h - 108};
  float ry = V.y;
  bool changed = false;
  auto row = [&](const char* t, const char* note, float hh = 44) { Box r{V.x, ry, V.w, hh}; ui.text(r.x, r.y + 17, t, F_SAIRA_BOLD, 14, Ink(TEXT)); ui.text(r.x, r.y + 32, note, F_SAIRA, 11, Ink(DIM)); ui.rect({r.x, r.y + hh - 1, r.w, 0.8f}, Ink(LINE, 0.35f)); ry += hh; return r; };
  auto slide = [&](const char* t, const char* note, float& v, float lo, float hi, const std::function<std::string(float)>& show) { Box r = row(t, note); bool m = slider({r.x + r.w - 260, r.y + 8, 190, 24}, v, lo, hi); ui.text(r.x + r.w, r.y + 25, show(v), F_SAIRA_BOLD, 13, Ink(0x8fd4ff), RIGHT_); if (m) changed = true; return m; };
  auto yes = [&](const char* t, const char* note, bool& v) { Box r = row(t, note); int k = v ? 1 : 0; if (choice({r.x + r.w - 130, r.y + 9, 130, 24}, {"Off", "On"}, k)) v = k, changed = true; };
  auto pct = [](float v) { return std::to_string((int)std::lround(v * 100)) + "%"; };
  if (setTab == 0) {
    { Box r = row("Quality", "Low: plain light, fast. High: the light of every corner"); int q = settings.quality; if (choice({r.x + r.w - 250, r.y + 9, 250, 24}, {"Low", "Medium", "High"}, q)) { settings.quality = q; settings.chosen = true; app.apply(); } }
    { Box r = row("Resolution", "Auto: as fine as it can be and stay smooth"); static const int C[5] = {0, 100, 85, 70, 60}; int q = 0; for (int i = 0; i < 5; i++) if (C[i] == settings.scale) q = i; if (choice({r.x + r.w - 300, r.y + 9, 300, 24}, {"Auto", "100%", "85%", "70%", "60%"}, q)) { settings.scale = C[q]; changed = true; app.apply(); } }
    { Box r = row("Window", "Over the whole screen, or in a window"); int q = settings.full; if (choice({r.x + r.w - 200, r.y + 9, 200, 24}, {"Window", "Full screen"}, q)) { settings.full = q; app.apply(); changed = true; } }
    slide("Field of view", "How much is seen at once", settings.fov, 60, 100, [](float v) { return std::to_string((int)std::lround(v)) + "\xC2\xB0"; });
    { Box r = row("Frames a second", "At the most"); static const int C[5] = {0, 60, 120, 144, 240}; int q = 0; for (int i = 0; i < 5; i++) if (C[i] == settings.cap) q = i; if (choice({r.x + r.w - 300, r.y + 9, 300, 24}, {"All", "60", "120", "144", "240"}, q)) settings.cap = C[q], changed = true; }
    yes("Wait for the screen", "No torn pictures, a little slower to the hand", settings.vsync);
    slide("Shaking", "Of the view, by blasts", settings.shake, 0, 1, pct);
    yes("Steps in the view", "It rises and falls as one walks", settings.bob);
    yes("Frames in the corner", "How many a second", settings.showFps);
  } else if (setTab == 1) {
    slide("All of it", "", settings.volume, 0, 1, pct); slide("The match", "Guns, steps, blasts", settings.effects, 0, 1, pct); slide("Voices", "Those who talk", settings.voices, 0, 1, pct); slide("Music", "", settings.music, 0, 1, pct);
    if (changed) app.apply();
  } else if (setTab == 2) {
    auto two = [](float v) { char b[16]; std::snprintf(b, sizeof b, "%.2f", v); return std::string(b); };
    slide("Mouse", "How far the view turns", settings.sens, 0.05f, 2, two); slide("Aiming", "Down the sights, beside that", settings.aimSens, 0.25f, 2, two);
    yes("Upside down", "Up is down", settings.invert); yes("Hold to aim", "Off: a click up, a click down", settings.holdAim); yes("Hold to crouch", "", settings.holdCrouch); yes("Hold to sprint", "", settings.holdSprint);
  } else {
    float all = 0;
    const char* g = "";
    for (int a = 0; a < A_COUNT; a++) { if (std::string(g) != ACTS[a].group) all += 30, g = ACTS[a].group; all += 30; }
    scrolled(V, setScroll, all);
    float ky = V.y - setScroll.at;
    g = "";
    if (listening >= 0) for (int k : ui.keys) { if (k == VK_ESCAPE) { listening = -1; break; } u16 v = (u16)(k == VK_BACK || k == VK_DELETE ? 0 : k); if (v) for (int a = 0; a < A_COUNT; a++) for (int s = 0; s < 2; s++) if (settings.keys[a][s] == v) settings.keys[a][s] = 0; settings.keys[listening][listenSlot] = v; listening = -1; ui.pressed = false; changed = true; break; }
    for (int a = 0; a < A_COUNT; a++) {
      if (std::string(g) != ACTS[a].group) { g = ACTS[a].group; ui.text(V.x, ky + 21, g, F_OSWALD, 15, Ink(BRIGHT)); ky += 30; }
      if (ky > V.y - 30 && ky < V.y + V.h) {
        ui.text(V.x, ky + 19, ACTS[a].label, F_SAIRA, 13.5f, Ink(TEXT));
        for (int s = 0; s < 2; s++) {
          Box b{V.x + V.w - 250 + s * 122.0f, ky + 3, 116, 24};
          bool wait = listening == a && listenSlot == s;
          ui.panel(b, {Ink(wait ? 0x1c6a96 : ui.hot(b) ? 0x24445a : 0x132532), Ink(wait ? 0x114a6c : 0x0d1a24), 0, 1, Ink(wait ? BRIGHT : LINE)});
          ui.textIn(b, wait ? "Press a key" : settings.keys[a][s] ? keyName(settings.keys[a][s]) : "-", F_SAIRA_BOLD, 12, Ink(wait ? 0xffffff : 0xcfe0e9));
          if (listening < 0 && clicked(b)) { listening = a; listenSlot = s; }
        }
        ui.rect({V.x, ky + 29.4f, V.w - 10, 0.6f}, Ink(LINE, 0.3f));
      }
      ky += 30;
    }
    ui.unclip();
    scrollBar(V, setScroll, all);
  }
  if (changed) settings.save();
  if (button({x + w - 130, y + h - 44, 114, 32}, "Done", S_MAIN, 14)) { sets = false; app.apply(); settings.save(); }
  if (setTab == 3 && button({x + 200, y + h - 44, 150, 32}, "Back to the first keys", S_PLAIN, 12)) { for (int a = 0; a < A_COUNT; a++) for (int s = 0; s < 2; s++) settings.keys[a][s] = ACTS[a].key[s]; settings.save(); }
}

#include "screens.h"
#include "lobby.h"
#include "gm.h"
#include "../game/people.h"
#include "../game/app.h"
#include "../game/gallery.h"
using namespace look;

Screens screens_;
static Gallery::Figure FIG;
static const float NAME_STAYS = 7.4f, NAME_GOES = 0.85f, LOAD_GOES = 0.72f;

void Screens::open(Json t) { tips = std::move(t); lobby.open(); }
bool Screens::wantsMouse() const { return menu || sets || play.classScreen || hud.typing || play.show == Play::JOIN || play.show == Play::ENDED || play.show == Play::NONE || play.show == Play::LOADING; }
void Screens::dev(const std::string& c, const std::string& a, const std::string& b) {
  if (c == "menu") menu = a == "on";
  else if (c == "sets") sets = a == "on", setTab = atoi(b.c_str());
  else if (c == "leave") leaveMatch();
  else if (c == "slot") deployKind = atoi(a.c_str());
  else lobby.dev(c, a, b);
}
void Screens::draw(float dt) {
  if (profile.isVip()) ui.vip(profile.name); else ui.gold.clear();
  ui.gold.insert(ui.gold.end(), people.gold.begin(), people.gold.end());
  gallery.frame();
  lobby.live(dt);
  if (play.show == Play::NONE) {
    menu = false;
    load.on = false;
    // (what the game is about still stands over it: a key or a click takes that away and does nothing else)
    if (nameT < NAME_STAYS + NAME_GOES) {
      bool skip = ui.pressed;
      for (int k : ui.keys) if (k != VK_F12) skip = true;
      if (nameT < NAME_STAYS && nameT > 0.35f && skip) nameT = NAME_STAYS;
      ui.pressed = false; ui.keys.clear(); ui.typed.clear();
    }
    if (!sets) gmPanel.keys(), gmPanel.mouse();
    lobby.draw(dt, sets);
    gmPanel.mouseBack();
    if (!sets) gmPanel.draw(dt);
    GmPanel::news(dt);
    if (sets) settings_();
    intro(dt);
    return;
  }
  if (play.show == Play::LOADING) { loading(); return; }
  const bool leaving = load.on;
  if (!hud.typing && !menu && !sets && listening < 0) gmPanel.keys();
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
  if (play.show == Play::ENDED) { ended(dt); if (!menu) { for (int k : ui.keys) if (k == 'R' && play.bestReel()) play.again(); if (leaving) leaveLoad(); return; } }
  deployA += ((play.classScreen ? 1 : 0) - deployA) * ease(20, dt);
  bool under = menu || sets;
  if (play.classScreen && play.show != Play::ENDED) { ui.blocked = under; deploy(dt); ui.blocked = false; }
  gmPanel.draw(dt);
  GmPanel::news(dt);
  if (menu && !sets) pause();
  if (sets) settings_();
  if (leaving) leaveLoad();
}

// ---------------------------------------------------------------- the intro, laid out like the launcher's news: the maps behind, the name in the corner, the disclaimer along the foot
void Screens::intro(float dt) {
  if (nameT >= NAME_STAYS + NAME_GOES) return;
  nameT += std::min(dt, 0.05f);
  const float W = ui.W, H = ui.H, edge = 36, foot = H - 92;
  const float out = smooth(0, 1, (nameT - NAME_STAYS) / NAME_GOES), a = 1 - out;
  if (a <= 0.002f) return;
  struct Item { std::string date, kind, title, text; };
  static std::vector<Item> news;
  if (news.empty() && app.assets) {
    static const Item FRESH[] = {
        {"30.12.2026", "Chat", "Game masters are watching", "A [GM] can ban, mute, reset a player to level 1 or give VIP for a day or longer. Everybody in the lobby sees it when it happens."},
        {"30.12.2026", "Chat", "World chat talks back", "Write something and they answer what you wrote, in the lobby and in a match. Some of them only want to get you going."},
        {"30.12.2026", "Class", "Snipers carry binoculars", "Press 9 and hold fire to look through them. Whoever you spot gets a red box in your binoculars and a red arrow for your whole team, for eight seconds. Slot 5 has two claymores."},
        {"30.12.2026", "Class", "Heavies carry a rocket launcher", "It is on 9, with three rockets. Slot 5 has two bouncing betties."}};
    for (auto& n : FRESH) news.push_back(n);
    Blob b = app.assets->get("news.json");
    if (b.p && b.n) {
      const Json all = Json::parse(std::string_view((const char*)b.p, b.n));
      for (auto& n : all.list()) news.push_back({n[0].str(), n[1].str(), n[2].str(), n[3].str()});
    }
  }
  static const char* SHOTS[] = {"load-valley-0", "load-harrow-1", "load-valley-1"};
  const int shots = 3, at = std::min(shots - 1, (int)(nameT / 3.2f));
  const float over = at + 1 < shots ? smooth(2.5f, 3.2f, nameT - at * 3.2f) : 0;
  auto show = [&](int k, float alpha) {
    const char* n = ui.picture(SHOTS[k]) ? SHOTS[k] : "load-valley-0";
    if (const Pic* p = ui.picture(n)) {
      const float s = std::max(W / p->w, H / p->h) * (1.02f + 0.012f * nameT);
      ui.pic({(W - p->w * s) / 2, (H - p->h * s) / 2, p->w * s, p->h * s}, n, Ink(1, 1, 1, alpha));
    }
  };
  ui.rect({0, 0, W, H}, Ink(0x060b11, a));
  show(at, a);
  if (over > 0) show(at + 1, over * a);
  ui.rect({0, 0, W, H}, Ink(0x05090e, 0.78f * a));
  ui.panel({0, 0, W, 120}, {Ink(0x05090e, 0.90f * a), Ink(0x05090e, 0)});
  logo({W - edge - 210, 18, 210, 27}, RIGHT_, a);
  static const char* P[4] = {"PLAY", "NEWS", "CONTROLS", "OPTIONS"};
  float x = edge;
  for (int i = 0; i < 4; i++) {
    const float tw = ui.width(P[i], F_OSWALD, 17, 0.04f) + 34;
    ui.textIn({x, 10, tw, 46}, P[i], F_OSWALD, 17, Ink(i == 1 ? 0xffffff : 0x93a9b7, a), MID_, 0.04f, 1);
    if (i == 1) ui.rect({x + 15, 53, tw - 30, 3}, Ink(0xffb02e, a));
    x += tw;
  }
  if (!news.empty()) {
    const int read = std::min((int)news.size() - 1, (int)(nameT / 2.4f));
    Box m{edge, 84, W - 2 * edge, foot - 22 - 84};
    ui.panel(m, {Ink(0x0d1b27, 0.90f * a), Ink(0x080f16, 0.90f * a), 0, 1, Ink(LINE, 0.7f * a)});
    Box l{m.x + 1, m.y + 1, 430, m.h - 2};
    const float rh = 52;
    const int most = std::min((int)news.size(), std::max(1, (int)(l.h / rh)));
    const int first = std::max(0, read - most + 1);
    ui.clip(l);
    for (int i = 0; i < most; i++) {
      const int k = first + i;
      if (k >= (int)news.size()) break;
      Box r{l.x, l.y + i * rh, l.w, rh};
      const bool on = k == read;
      if (on) { ui.rect(r, Ink(0x1f4a68, 0.75f * a)); ui.rect({r.x, r.y, 3, rh}, Ink(0xffb02e, a)); }
      ui.text(r.x + 18, r.y + 21, news[(size_t)k].kind, F_SAIRA_BOLD, 11.5f, Ink(0xffc542, a));
      ui.text(r.x + r.w - 20, r.y + 21, news[(size_t)k].date, F_SAIRA, 11.5f, Ink(DIM, a), RIGHT_);
      ui.text(r.x + 18, r.y + 40, ui.cut(news[(size_t)k].title, F_SAIRA_BOLD, 14.5f, r.w - 40), F_SAIRA_BOLD, 14.5f, Ink(on ? 0xffffff : 0xd3e0e8, a));
      ui.rect({r.x + 18, r.y + rh - 1, r.w - 38, 1}, Ink(LINE, 0.3f * a));
    }
    ui.unclip();
    ui.rect({l.x + l.w + 1, m.y + 1, 1, m.h - 2}, Ink(LINE, 0.6f * a));
    const Item& q = news[(size_t)read];
    const float tx = l.x + l.w + 34, tw = m.x + m.w - tx - 34;
    float y = m.y + 46;
    ui.text(tx + ui.text(tx, y, upper(q.kind), F_OSWALD, 15, Ink(0xffc542, a), LEFT_, 0.03f) + 14, y, q.date, F_SAIRA, 13.5f, Ink(DIM, a));
    y += 42;
    for (auto& s : ui.wrap(q.title, F_OSWALD, 32, tw)) { ui.text(tx, y, s, F_OSWALD, 32, Ink(0xffffff, a)); y += 40; }
    y += 4;
    for (auto& s : ui.wrap(q.text, F_SAIRA, 17, tw)) { ui.text(tx, y, s, F_SAIRA, 17, Ink(0xc6d5df, a)); y += 26; }
  }
  ui.rect({0, foot, W, H - foot}, Ink(0x070d13, 0.94f * a));
  ui.rect({0, foot, W, 1}, Ink(LINE, 0.7f * a));
  ui.text(edge, foot + 52, "ForceFire is a work of fiction. Names, characters, places, and events are used fictitiously.", F_SAIRA, 13, Ink(0x8d949a, a));
}

void Screens::leaveLoad() {
  if (!load.on) return;
  load.out += std::min(ui.dt, 0.05f);
  const float a = 1 - smooth(0, 1, load.out / LOAD_GOES);
  if (a > 0.01f) loading(a);
  else { load.on = false; load.out = 0; }
}

// ---------------------------------------------------------------- while a map is read: the place as one will find it, who is in it, what one carries, how far it is.
// When all of it is there it says so, and a key takes one in. veil falls as that picture fades into the match
void Screens::loading(float veil) {
  const float W = ui.W, H = ui.H, STAYS = 5.2f, x = 56, V = sat(veil);
  auto& L = load;
  if (!L.on) {
    L.on = true; L.t = L.shown = L.out = 0; L.seed = (u32)(now() * 1000);
    L.pics = 0;
    while (ui.picture("load-" + play.mapId + "-" + std::to_string(L.pics))) L.pics++;
    // (two about the map, one about what is played, and so on; never the same twice in a row from one match to the next)
    Rng r(L.seed);
    auto mixed = [&](const char* of) { std::vector<std::string> l; for (auto& q : tips[of].list()) l.push_back(q.str()); for (size_t i = l.size(); i > 1; i--) std::swap(l[i - 1], l[(size_t)(r.f() * i) % i]); return l; };
    auto a = mixed(play.mapId.c_str()), b = mixed(MODES[play.mode].id), c = mixed("all");
    b.insert(b.end(), c.begin(), c.end());
    const std::string last = L.say.empty() ? "" : L.say[0];
    L.say.clear();
    if (a.size() > 1 && a[0] == last) std::swap(a[0], a[1]);
    for (size_t i = 0, k = 0; i < a.size() || k < b.size();) { for (int n = 0; n < 2 && i < a.size(); n++) L.say.push_back(a[i++]); if (k < b.size()) L.say.push_back(b[k++]); }
  }
  if (V > 0.98f) L.t += std::min(ui.dt, 0.1f);
  const bool ready = play.ready() && V > 0.98f;
  if (ready) { if (ui.pressed) play.enter(); for (int k : ui.keys) if (k == VK_SPACE || k == VK_RETURN) play.enter(); }
  // ---- the place itself: one picture, then the next comes over it
  const int at = (int)(L.t / STAYS);
  const float over = smooth(STAYS - 1.1f, STAYS, L.t - at * STAYS);
  auto show = [&](int k, float a) {
    const std::string n = L.pics ? "load-" + play.mapId + "-" + std::to_string((L.seed + k) % L.pics) : "map-" + play.mapId;
    if (const Pic* p = ui.picture(n)) { const float s = std::max(W / p->w, H / p->h) * (1.02f + 0.012f * std::max(0.0f, L.t - k * STAYS)); ui.pic({(W - p->w * s) / 2, (H - p->h * s) / 2, p->w * s, p->h * s}, n, Ink(0.94f, 0.96f, 0.98f, a * V)); }
  };
  ui.rect({0, 0, W, H}, Ink(0x05090d, V));
  show(at, 1);
  if (over > 0) show(at + 1, over);
  ui.panel({0, H - 250, W, 250}, {Ink(0x04080c, 0), Ink(0x03070a, 0.94f * V)});
  ui.panel({0, 0, W, 96}, {Ink(0x03070a, 0.62f * V), Ink(0x03070a, 0)});
  // ---- along the top: what is played, and whose game it is
  { const std::string n = upper(MODES[play.mode].name); ui.rect({x, 28, 3, 26}, Ink(0xffb02e, V)); ui.text(x + 14, 47, n, F_OSWALD, 16, Ink(0xffc542, V), LEFT_, 0.06f); }
  logo({W - x - 200, 30, 200, 26}, RIGHT_, V);
  // ---- what it is called, and what it takes to win
  const float foot = H - 78, side = 168, top = foot - 22 - side;
  ui.text(x, foot - 52, upper(play.mapName), F_OSWALD, 58, Ink(0xffffff, V), LEFT_, 0.02f, 2.2f);
  ui.text(x + 2, foot - 22, play.ranked ? "Ranked  [" + profile.clanTag + "]  against  " + play.foeClan + "  [" + play.foeTag + "]" : MODES[play.mode].goal, F_SAIRA, 16, Ink(play.ranked ? GOLD : 0xd3e1e9, V), LEFT_, 0.01f, 1.1f);
  auto pane = [&](Box b, float a = 1) { ui.panel(b, {Ink(0x081018, 0.78f * a * V), Ink(0x050b10, 0.86f * a * V), 0, 1, Ink(LINE, 0.55f * a * V)}); };
  // ---- ...from above
  Box m{W - x - side, top, side, side};
  if (ui.picture("plan-" + play.mapId)) {
    pane(m);
    const bool open_ = play.mode == M_WAR;       // (a whole valley: in its own colours, and where what is fought for lies)
    ui.pic(m.in(4), "plan-" + play.mapId, open_ ? Ink(0.90f, 0.95f, 1.0f, 0.95f * V) : Ink(0.66f, 0.82f, 0.94f, 0.95f * V), 0, open_ ? 0.2f : 0.85f);
    if (open_ && play.map()) if (const MapData* map = play.map()) {
      const Json& A = map->meta["arena"];
      const float half = std::max(A["hx"].f(60), A["hz"].f(60)) + 6;
      for (auto& q : A["war"]["points"].list()) {
        const float px = m.x + 4 + (q["x"].f() / half * 0.5f + 0.5f) * (side - 8), py = m.y + 4 + (q["z"].f() / half * 0.5f + 0.5f) * (side - 8);
        ui.ring(px, py, 8.5f, 8.5f, Ink(0x0a1319, 0.92f * V)); ui.ring(px, py, 8.5f, 1.3f, Ink(0xffb02e, V)); ui.textIn({px - 8, py - 8, 16, 16}, q["n"].str(), F_SAIRA_BOLD, 10.5f, Ink(0xffffff, V));
      }
    }
    if (play.mode == M_BOMB && play.map()) if (const MapData* map = play.map()) {
      const Json &A = map->meta["arena"], &sites = A["bomb"]["sites"];
      const float half = std::max(A["hx"].f(60), A["hz"].f(60)) + 6;
      for (int k = 0; k < (int)sites.size(); k++) {
        const float px = m.x + 4 + (sites[k]["x"].f() / half * 0.5f + 0.5f) * (side - 8), py = m.y + 4 + (sites[k]["z"].f() / half * 0.5f + 0.5f) * (side - 8);
        ui.panel({px - 9, py - 9, 18, 18}, {Ink(0x101a20, 0.94f * V), Ink(0x101a20, 0.94f * V), 1, 1.4f, Ink(0xffb02e, V)}); ui.textIn({px - 9, py - 9, 18, 18}, k ? "B" : "A", F_SAIRA_BOLD, 13, Ink(0xffffff, V));
      }
    }
  }
  // ---- what one goes in with
  const Kit kit = profile.kitOf(profile.klass);
  Box c{m.x - 10 - 246, top, 246, side};
  if (play.spect) {
    pane(c);
    const int lv = people.level(play.follow);
    ui.text(c.x + 14, c.y + 24, "YOU WATCH", F_SAIRA_BOLD, 11.5f, Ink(DIM, V), LEFT_, 0.05f);
    ui.text(c.x + 14, c.y + 54, ui.cut(play.follow, F_OSWALD, 23, c.w - 28), F_OSWALD, 23, Ink(0xffffff, V), LEFT_, 0.01f);
    Hud::rank(c.x + 14, c.y + 74, 46, lv, V, dashesOf(people.xpOf(play.follow)));
    ui.text(c.x + 74, c.y + 94, rankName(lv), F_SAIRA_BOLD, 14, Ink(0xffffff, V)); ui.text(c.x + 74, c.y + 114, "Level " + std::to_string(lv), F_SAIRA, 13.5f, Ink(0xd3e1e9, V));
    ui.text(c.x + 14, c.y + c.h - 14, "Click through all the others too", F_SAIRA, 13, Ink(DIM, V));
  } else {
  pane(c);
  ui.text(c.x + 14, c.y + 24, "YOUR CLASS", F_SAIRA_BOLD, 11.5f, Ink(DIM, V), LEFT_, 0.05f);
  ui.text(c.x + 14, c.y + 50, upper(CLASSES_[clampv(profile.klass, 0, 4)].name), F_OSWALD, 23, Ink(0xffffff, V), LEFT_, 0.01f);
  { const float gw = 200, gh = gw * Gallery::GH / Gallery::GW; if (const Tex* t = gallery.weapon(kit.gun, kit.parts, kit.paint)) ui.tex({c.x + (c.w - gw) / 2, c.y + 55, gw, gh}, t->srv, Ink(1, 1, 1, V)); else Hud::gunPic({c.x + (c.w - gw) / 2, c.y + 55, gw, gh}, kit.gun); }
  auto named = [](int item) { const GunDef* d = guns.of(item); return d ? std::string(d->name) : std::string(); };
  ui.text(c.x + 14, c.y + c.h - 14, ui.cut(named(kit.gun) + (kit.side ? "  +  " + named(kit.side) : ""), F_SAIRA, 13.5f, c.w - 28), F_SAIRA, 13.5f, Ink(0xd3e1e9, V));
  }
  // ---- who is in it
  if (!play.line.empty()) {
    const bool ffa = play.mode == M_FFA;
    std::vector<const Play::Mate*> s[2];
    // (oneself first, then one's friends)
    for (int turn = 0; turn < 3; turn++) for (auto& q : play.line) if ((q.me ? 0 : q.pal ? 1 : 2) == turn) s[ffa ? (s[0].size() > (play.line.size() - 1) / 2) : !q.us].push_back(&q);
    const float cw = 216, rh = 25, y0 = 92, room = top - 12 - y0 - 34;
    const size_t most = (size_t)std::max(1.0f, room / rh);
    const float a = sat(play.showT * 2) * V;
    for (int k = 0; k < 2; k++) {
      if (s[k].empty()) continue;
      const bool more = s[k].size() > most;      // (sixty of them do not fit: the last row says how many more there are)
      const size_t n = std::min(most, s[k].size());
      const Ink tone(ffa ? 0xffc542 : k ? 0xff7a66 : BRIGHT);
      Box b{W - x - (2 - k) * cw - (1 - k) * 10, y0, cw, 34 + n * rh + 6};
      pane(b, a);
      ui.rect({b.x, b.y, b.w, 2.4f}, tone.fade(a));
      ui.text(b.x + 12, b.y + 23, ffa ? (k ? "" : "EVERYBODY FOR THEMSELVES") : play.spect ? upper(TEAMS[k].name) : std::string(k ? "ENEMY TEAM" : "YOUR TEAM"), F_SAIRA_BOLD, 12, tone.fade(a), LEFT_, 0.04f);
      if (!ffa) ui.text(b.x + b.w - 12, b.y + 23, std::to_string(s[k].size()), F_SAIRA_BOLD, 12, Ink(DIM, a), RIGHT_);
      for (size_t i = 0; i < n; i++) {
        const auto& q = *s[k][i];
        const float y = b.y + 34 + i * rh;
        if (more && i == n - 1) { ui.textIn({b.x + 12, y, b.w - 24, rh}, "and " + std::to_string(s[k].size() - n + 1) + " more", F_SAIRA, 13, Ink(DIM, a), LEFT_); break; }
        if (q.me) ui.rect({b.x + 1, y, b.w - 2, rh}, Ink(CYAN, 0.26f * a)); else if (i & 1) ui.rect({b.x + 1, y, b.w - 2, rh}, Ink(0xffffff, 0.03f * a));
        Hud::rank(b.x + 10, y + 3, 19, q.level, a);
        ui.textIn({b.x + 37, y, b.w - 80, rh}, ui.cut(q.name, q.me ? F_SAIRA_BOLD : F_SAIRA, 13.5f, b.w - 80), q.me ? F_SAIRA_BOLD : F_SAIRA, 13.5f, Ink(play.spect && q.name == play.follow ? 0xffd97a : q.pal ? 0x7fe3a8 : 0xeaf2f6, a), LEFT_);
        ui.textIn({b.x, y, b.w - 12, rh}, std::to_string(q.level), F_SAIRA, 12.5f, Ink(DIM, a), RIGHT_);
      }
    }
  }
  // ---- how far it is
  static const struct { const char* what; float till; } STEPS[4] = {{"Reading the map", 0.35f}, {"Putting it together", 0.70f}, {"Bringing everybody in", 0.85f}, {"Warming up the graphics", 1.0f}};
  const float k = play.loaded(), bw = W - 2 * x;
  if (k < L.shown) L.shown = k;
  L.shown += (k - L.shown) * ease(ready ? 16 : 9, ui.dt);
  int step = 0;
  for (int i = 0; i < 4; i++) if (k >= STEPS[i].till && i < 3) step = i + 1;
  const bool held = play.ready() || L.out > 0;
  const Ink fill(held ? 0xffb02e : CYAN, V);
  ui.rect({x, foot, bw, 3}, Ink(0xffffff, 0.14f * V));
  if (L.shown > 0.002f) { ui.glow({x, foot - 1, bw * sat(L.shown), 5}, fill.fade(0.35f), 10); ui.rect({x, foot, bw * sat(L.shown), 3}, fill); }
  // ---- under it: something worth knowing, and what goes on
  const float y = foot + 40;
  float sayW = 0;
  if (held) {
    const std::string s = L.out > 0 ? "" : "Starts by itself in " + std::to_string((int)std::ceil(std::max(0.0f, play.startsIn())));
    const float kw = 74, tw = ui.width(play.spect ? "TO WATCH" : "TO PLAY", F_OSWALD, 21, 0.02f), beat = 0.80f + 0.20f * std::sin(L.t * 6);
    const float left = x + bw - tw - 10 - kw;
    ui.panel({left, y - 21, kw, 27}, {Ink(0xffd98a, beat * V), Ink(0xe08f12, beat * V), 3}); ui.textIn({left, y - 21, kw, 27}, "SPACE", F_SAIRA_BOLD, 14, Ink(0x1c1203, V), MID_, 0.03f);
    ui.text(x + bw, y, play.spect ? "TO WATCH" : "TO PLAY", F_OSWALD, 21, Ink(0xffffff, V), RIGHT_, 0.02f, 1.2f);
    ui.text(x + bw, y + 24, s, F_SAIRA, 12.5f, Ink(DIM, V), RIGHT_);
    sayW = tw + kw + 40;
  } else {
    const std::string s = std::string(STEPS[step].what), n = std::to_string((int)(L.shown * 100)) + "%";
    const float nw = ui.text(x + bw, y, n, F_SAIRA_BOLD, 16, Ink(0xffffff, V), RIGHT_, 0, 1);
    sayW = 52 + ui.text(x + bw - std::max(46.0f, nw + 12), y, s, F_SAIRA, 15, Ink(0xb9ccd8, V), RIGHT_, 0, 1) + 30;
  }
  if (!L.say.empty()) {
    const float u = L.t - at * STAYS, a = std::min(sat(u * 3), 1 - over) * V;
    ui.panel({x, y - 16, 38, 21}, {Ink(CYAN, a), Ink(CYAN, a), 2}); ui.textIn({x, y - 16, 38, 21}, "TIP", F_SAIRA_BOLD, 13, Ink(0x04121b, a), MID_, 0.04f);
    const auto rows = ui.wrap(L.say[at % L.say.size()], F_SAIRA, 17, bw - 50 - sayW);
    for (size_t i = 0; i < rows.size() && i < 2; i++) ui.text(x + 50, y + i * 22, rows[i], F_SAIRA, 17, Ink(0xeef5f8, a), LEFT_, 0, 1);
  }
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
  // (a submachine gun: in the fifth or the sixth, not in both)
  auto subs = [&](int& into) { for (int k = 0; k < (int)Profile::shop("GUNS").size(); k++) if (Profile::sub(k) && Profile::shop("GUNS")[k]["gun"].i() != profile.kitOf(klass).gun) arms(Profile::shop("GUNS"), k, into == 64 + k, [&p, &into, k] { p.five = 0; if (p.extra[0] >= 64) p.extra[0] = 0; into = 64 + k; }); };
  if (row == 4 && klass) {
    Opt q;
    static const char* OWN[5] = {"", "Empty", "HP shot", "Claymores", "Bouncing betties"};
    q.item = klass == 2 ? guns.hp : klass == 3 ? guns.claymore : klass == 4 ? guns.betty : 0; q.name = OWN[klass]; q.n = q.item ? 2 : 0; q.used = !profile.kitOf(klass).five.item; q.take = [&p] { p.five = 0; };
    q.note = klass == 1 ? "Nothing here" : "What your class has";
    l.push_back(q);
  }
  if (row == 4 && klass == 0) for (int k = 0; k < 2; k++) {
    Opt q;
    q.item = k ? guns.plates : guns.ammobox; q.name = guns.made(q.item); q.used = p.lay == k && !profile.kitOf(0).five.item; q.n = 1; q.take = [&p, k] { p.lay = k; p.five = 0; };
    q.note = k ? "They stop hits to the body" : "Your side fills up on ammo from it";
    l.push_back(q);
  }
  if (row == 4) subs(p.five);
  if (row >= 5) {
    int s = row - 5;
    int worn[3];
    profile.wornExtra(klass, worn);
    const Json& ex = Profile::shop("EXTRAS");
    for (int k = 0; k < (int)ex.size(); k++) {
      const Json& o = ex[k];
      std::string nm = o["name"].str();
      // (what the matches have by now)
      int item = Profile::extra(o);
      if (k && !item && !o.has("ammo")) continue;
      Opt q;
      q.name = nm; q.item = item; q.open = profile.open(o); q.used = worn[s] == k; q.n = o["n"].i(); q.take = [&p, s, k] { p.extra[s] = k; };
      q.note = !q.open ? (profile.level() < o["level"].i(1) ? "Level " + std::to_string(o["level"].i(1)) : thousands(o["price"].i()) + " dinar") : k ? o["blurb"].str() : "Nothing here";
      l.push_back(q);
    }
    auto gear = [&](int k, bool open) {
      const Json& o = Profile::extraAt(k);
      Opt q;
      q.name = o["name"].str(); q.item = Profile::extra(o); q.open = open; q.used = worn[s] == k; q.n = o["n"].i(1); q.take = [&p, s, k] { p.extra[s] = k; };
      q.note = open ? o["blurb"].str() : "Level " + std::to_string(o["level"].i(1));
      l.push_back(q);
    };
    gear(Profile::EXTRA_C4, klass == 3 || profile.own.count("c4"));
    if (klass == 3) gear(Profile::EXTRA_INSERT, true);
    if (!s) subs(p.extra[0]);
  }
  std::erase_if(l, [](const Opt& q) { return !q.open; });   // (only what is theirs: the rest is in the shop)
  return l;
}
// a weapon as it looks, or its picture until that is made
static void gunAt(Box b, int item, int parts, int paint, float a = 1) {
  if (const Tex* t = gallery.weapon(item, parts, paint)) { float k = std::min(b.w / Gallery::GW, b.h / Gallery::GH), w = Gallery::GW * k, h = Gallery::GH * k; ui.tex({b.x + (b.w - w) / 2, b.y + (b.h - h) / 2, w, h}, t->srv, Ink(1, 1, 1, a)); }
  else Hud::gunPic(b, item, Ink(1, 1, 1, a));
}
// the big war: the whole field, and on it every place one may come in at: a click picks it
void Screens::front(Box M) {
  hud.minimap(play, M, 0, true, false);
  const Json& W = play.map()->meta["arena"]["war"];
  const int us = play.mine.team;
  float x, y;
  auto pick = [&](int where, float px, float py, float r) {
    const Box b{px - r - 5, py - r - 5, 2 * r + 10, 2 * r + 10};
    if (!play.canIn(where)) return false;
    const bool h = ui.hot(b);
    if (h && play.deployAt != where) ui.ring(px, py, r + 5, 1.6f, Ink(0xffffff, 0.8f));
    if (clicked(b)) { play.deployAt = where; ui.sound = "ui_click"; }
    return h;
  };
  ui.clip(M);
  // ---- both camps
  for (int t = 0; t < 2; t++) {
    const Json& q = W["bases"][t];
    if (!hud.onMap({q["x"].f(), 0, q["z"].f()}, x, y)) continue;
    x = clampv(x, M.x + 24, M.x + M.w - 24);
    const Ink c = t == us ? Ink(0x2f8dff) : Ink(0xf0382a);
    const bool on = t == us && play.deployAt == AT_BASE;
    if (on) ui.glow({x - 22, y - 16, 44, 32}, Ink(0xffffff, 0.5f), 10, 8);
    ui.panel({x - 17, y - 12, 34, 24}, {c.mixed(Ink(0x0a141b), 0.35f), c.mixed(Ink(0x0a141b), 0.55f), 3, on ? 2.0f : 1.2f, on ? Ink(0xffffff) : Ink(0x050a0e, 0.9f)});
    ui.pic({x - 9, y - 9, 18, 18}, "sign-" + std::to_string(t), Ink(1, 1, 1, 0.95f));
    if (t == us) { const Box b{x - 20, y - 15, 40, 30}; if (ui.hot(b) && !on) ui.panel({x - 19, y - 14, 38, 28}, {Ink(0, 0, 0, 0), Ink(0, 0, 0, 0), 4, 1.6f, Ink(0xffffff, 0.8f)}); if (clicked(b)) { play.deployAt = AT_BASE; ui.sound = "ui_click"; } }
  }
  // ---- the places: ours one may come in at
  for (size_t k = 0; k < play.fronts.size(); k++) {
    const FrontNow& f = play.fronts[k];
    if (!hud.onMap(f.at, x, y)) continue;
    const bool can = play.canIn((int)k);
    Hud::frontMark(x, y, can ? 13.0f : 11.0f, f, us, 1, play.deployAt == (int)k);
    ui.text(x, y + 27, f.name, F_SAIRA_BOLD, 11, Ink(0xffffff, can ? 1 : 0.72f), MID_, 0, 1.4f);
    pick((int)k, x, y, 13);
  }
  // ---- the three who go with us
  for (auto& q : play.pl) if (q.used && q.alive && q.id != play.me && q.team == us && q.squad == play.mine.squad && hud.onMap(q.p, x, y)) {
    const int w = AT_MATE + q.id;
    const bool can = play.canIn(w), on = play.deployAt == w;
    if (on) { ui.glow({x - 13, y - 13, 26, 26}, Ink(0xffffff, 0.55f), 9, 13); }
    ui.ring(x, y, 9.4f, 9.4f, Ink(0x050a0e, 0.85f)); ui.ring(x, y, 7.6f, 7.6f, can ? Ink(0x1fae5a) : Ink(0x4a5a52)); ui.ring(x, y, 9.4f, on ? 2.2f : 1.3f, Ink(0xffffff, can ? 1 : 0.5f));
    ui.pic({x - 5, y - 5.5f, 10, 10}, "ico-person", Ink(1, 1, 1, can ? 1 : 0.6f));
    const bool h = pick(w, x, y, 9);
    if (h || on) ui.text(x, y - 14, q.name, F_SAIRA_BOLD, 11.5f, Ink(0xffffff), MID_, 0, 1.4f);
  }
  ui.unclip();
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
  struct RowOf { int item = 0, parts = 0, paint = 0, n = 0; std::string name; bool can = true; std::string note; bool gone = false; } rows[8];
  auto nameOf = [](int it) { const GunDef* d = guns.of(it); return it == guns.hp ? std::string("HP shot") : it == guns.sp ? std::string("SP shot") : guns.made(it) ? std::string(guns.made(it)) : it == guns.grenade ? std::string("Grenade") : d ? d->name : std::string(); };
  rows[0] = {kit.gun, kit.parts, kit.paint, 0, nameOf(kit.gun)}; rows[1] = {kit.side, kit.sideParts, kit.sidePaint, 0, nameOf(kit.side)}; rows[2] = {kit.melee, 0, 0, 0, nameOf(kit.melee)};
  rows[3] = {guns.grenade, 0, 0, 2, "Grenade", false};
  static const char* TOOL[5] = {"Blowtorch", "", "Defibrillator", "Binoculars", "Rocket launcher"};
  if (kit.five.item) rows[4] = {kit.five.item, kit.five.parts, kit.five.paint, 0, nameOf(kit.five.item)};
  else if (k == 2) rows[4] = {guns.hp, 0, 0, 2, "HP shot"}; else if (k == 0) rows[4] = {kit.lay[0], 0, 0, 1, guns.made(kit.lay[0]), true}; else if (const int c = Match::charges(kit)) rows[4] = {c, 0, 0, 2, k == 3 ? "Claymores" : "Bouncing betties"}; else rows[4] = {0, 0, 0, 0, "Empty"};
  bool other = k == 0 && kit.lay[1];   // (into the first slot that is open and empty)
  for (int i = 0; i < 3; i++) {
    const Json& sl = Profile::shop("SLOTS")[i];
    RowOf& r = rows[5 + i];
    if (!profile.open(sl)) { r.gone = true; continue; }   // (five places; a VIP has eight)
    int worn[3];
    profile.wornExtra(k, worn);
    int e = worn[i];
    r.name = "Empty";
    if (k == 2 && i == 0 && !profile.pick[k].extra[i]) { r.item = guns.sp; r.n = 2; r.name = "SP shot"; }
    else if (!e && other) { r.item = kit.lay[1]; r.n = 1; r.name = guns.made(r.item); other = false; }
    else if (e >= 128) { r.item = Profile::shop("SIDEARMS")[e - 128]["gun"].i(); r.parts = profile.partsOf(r.item); r.paint = profile.paintOf(r.item); r.name = nameOf(r.item); }
    else if (e >= 64) { r.item = Profile::shop("GUNS")[e - 64]["gun"].i(); r.parts = profile.partsOf(r.item); r.paint = profile.paintOf(r.item); r.name = nameOf(r.item); }
    else if (e) { const Json& o = Profile::extraAt(e); r.name = o["name"].str(); r.n = o["n"].i(); r.item = Profile::extra(o); }
  }
  int seen = 0;
  for (auto& r : rows) seen += !r.gone;
  rh = std::min(66.0f, (sheet.h - 78) / seen - 5);
  // what the class always has with it, under its places
  if (k != 1) {
    const int it = k == 0 ? guns.torch : k == 2 ? guns.zap : k == 3 ? guns.spy : guns.rpg;
    Box b{rx, sheet.y + sheet.h - 61, rw, 48};
    ui.panel(b, {Ink(0x3d4750), Ink(0x2a3138), 4, 1, Ink(0x1c2227)});
    ui.text(b.x + 9, b.y + 16, "CLASS TOOL", F_SAIRA_BOLD, 10.5f, Ink(0xffc44d), LEFT_, 0.03f);
    ui.text(b.x + 9, b.y + b.h - 9, upper(TOOL[k]), F_SAIRA_BOLD, 11.5f, Ink(0xffffff), LEFT_, 0.01f);
    gunAt({b.x + 112, b.y + 4, b.w - 150, b.h - 8}, it, 0, 0);
    ui.panel({b.x + b.w - 28, b.y + b.h / 2 - 9, 18, 18}, {Ink(0xf4f7f8), Ink(0xccd6da), 2.5f}); ui.textIn({b.x + b.w - 28, b.y + b.h / 2 - 9, 18, 18}, "9", F_SAIRA_BOLD, 12, Ink(0x0d1418));
  }
  for (int i = 0, at_ = 0; i < 8; i++) {
    RowOf& r = rows[i];
    if (r.gone) continue;
    Box b{rx, ry + at_++ * (rh + 5), rw, rh};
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
  if (play.mode == M_WAR) front(M);
  else hud.minimap(play, M, std::max(play.map()->meta["arena"]["hx"].f(50), play.map()->meta["arena"]["hz"].f(50) * M.w / M.h) * 2 + 8, false, false);
  ui.text(M.x + 12, M.y + 24, play.mapName, F_SAIRA_BOLD, 16, Ink(0xffffff), LEFT_, 0, 1.4f);
  static const char* POLE[4] = {"N", "E", "S", "W"};
  const vec2 at[4] = {{0.5f, 0.05f}, {0.97f, 0.5f}, {0.5f, 0.98f}, {0.03f, 0.5f}};
  if (play.mode != M_WAR) for (int i = 0; i < 4; i++) ui.text(M.x + M.w * at[i].x, M.y + M.h * at[i].y + (i == 0 ? 8 : i == 2 ? -4 : 6), POLE[i], F_OSWALD, 17, Ink(0xffffff, 0.5f), MID_, 0, 1);
  bool live = play.show == Play::LIVE;
  if (play.mode == M_WAR) {
    // (where that is, in words, over the foot of the map)
    const int w_ = play.deployAt;
    const std::string at_ = w_ == AT_BASE ? "Your camp" : w_ < AT_MATE ? w_ < (int)play.fronts.size() ? play.fronts[w_].name : "" : w_ - AT_MATE < (int)play.pl.size() ? "Beside " + play.pl[w_ - AT_MATE].name : "";
    ui.shade({M.x, M.y + M.h - 34, M.w * 0.62f, 34}, Ink(0x04080c, 0.82f), Ink(0x04080c, 0));
    float q = M.x + 13;
    q += ui.text(q, M.y + M.h - 12, "You come in at", F_SAIRA, 13.5f, Ink(0xb9c9d2), LEFT_, 0, 1) + 8;
    ui.text(q, M.y + M.h - 12, at_, F_SAIRA_BOLD, 15.5f, Ink(0xffffff), LEFT_, 0, 1);
  }
  Box ok{R.x + R.w - 17 - 150, R.y + H - 51, 150, 34};
  bool hot = ui.hot(ok);
  std::string say = play.wantIn ? "Going in" : live ? "OK, next life" : "OK";
  ui.panel(ok, {Ink(hot ? 0xb9c0c5 : 0x9ba2a8), Ink(hot ? 0x8b9298 : 0x6d747a), 2, 1.2f, Ink(0xd5dade)});
  ui.textIn(ok, say, F_SAIRA_BOLD, 15, Ink(0xffffff), MID_, 0.03f, 1);
  bool go = clicked(ok);
  for (int q : ui.keys) if (!ui.blocked && (q == VK_RETURN || (q == VK_SPACE && !live))) go = true;
  if (go && !play.wantIn) { deployKind = -1; play.deploy(k); profile.save(); }
  if (!live) { std::string hint = play.board.waits ? std::string("The match begins once you are in") : play.board.phase == Match::WARMUP ? "The match starts in " + std::to_string((int)std::ceil(play.board.phaseT)) : play.killer != NOONE && play.watching != NOONE && play.watching < (int)play.pl.size() ? "Watching " + play.pl[play.watching].name + ".  [R] shows the kill again" : "Space or Enter goes in"; ui.text(R.x + 20, R.y + H - 29, hint, F_SAIRA, 12.5f, Ink(0xb9c2c8), LEFT_, 0, 1); }

  if (!live) hud.down(play, y0 - 34);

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
  float w = 300, x = ui.W / 2 - w / 2, h = play.spect ? 214 : 256, y = ui.H / 2 - h / 2 - 20;
  Box b{x, y, w, h};
  ui.glow(b, Ink(0, 0, 0, 0.6f), 24);
  plate(b, 0.97f);
  header({x, y, w, 38}, "MENU");
  ui.textIn({x, y, w - 14, 38}, std::string(MODES[play.mode].name) + " \xC2\xB7 " + play.mapName, F_SAIRA, 11.5f, Ink(DIM), RIGHT_);
  y += 52;
  auto one = [&](const char* t, const char* ico, Style s) { bool r = button({x + 14, y, w - 28, 36}, t, s, 14, true, ico); y += 42; return r; };
  if (one("Back to the match", "ico-arrowRight", S_MAIN)) menu = false;
  if (!play.spect && one("Change class", "ico-person", S_PLAIN)) { menu = false; play.change(); }
  if (one("Settings", "ico-gear", S_PLAIN)) sets = true;
  y += 6;
  if (one(play.spect ? "Stop watching" : "Leave the match", "ico-exit", S_RED)) leaveMatch();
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
  if (play.spect && play.board.winner >= 0) title = (ffa ? play.board.winner < (int)play.pl.size() ? upper(play.pl[play.board.winner].name) : std::string("SOMEBODY") : upper(TEAMS[play.board.winner & 1].name)) + (ffa ? " WINS" : " WIN");
  Ink c = play.spect ? Ink(0xffd97a) : play.board.winner < 0 ? Ink(0xdfe7ea) : won ? Ink(0x7fe8ff) : Ink(0xff7a5c);
  float a = sat(t * 4);
  ui.text(W / 2, 62, title, F_OSWALD, 48, c.fade(a), MID_, 0.05f, 2);
  const Player* best = play.bestId >= 0 && play.bestId < (int)play.pl.size() ? &play.pl[play.bestId] : nullptr;
  if (best) ui.text(W / 2, 82, "Best of the match: " + best->name + "  \xC2\xB7  " + std::to_string(best->kills) + " kills", F_SAIRA, 13.5f, Ink(0xcfe0e8, a), MID_, 0, 1);
  hud.scoreboard(play, sat(t * 3 - 0.3f));
  // what it brought
  if (!play.spect) {
  LevelAt l = levelAt(profile.xp);
  float w = 420, x = W / 2 - w / 2, y = ui.H - 118;
  plate({x, y, w, 56}, 0.94f * a);
  hud.rank(x + 12, y + 8, 34, l.level, 1, dashesOf(profile.xp));
  ui.text(x + 58, y + 22, rankName(l.level), F_SAIRA_BOLD, 14, Ink(0xffffff, a));
  ui.text(x + w - 14, y + 22, "+" + thousands(play.mine.xp) + " XP    +" + thousands(play.mine.xp / 10) + " dinar", F_SAIRA_BOLD, 13, Ink(GOLD, a), RIGHT_);
  ui.rect({x + 58, y + 34, w - 72, 5}, Ink(0x22313c)); ui.rect({x + 58, y + 34, (w - 72) * l.frac() * smooth(0.4f, 1.8f, t), 5}, Ink(CYAN));
  }
  bool next = button({W / 2 - 214, ui.H - 52, 208, 36}, play.spect ? "Watch the next one" : "Next match", S_MAIN, 14), out = button({W / 2 + 6, ui.H - 52, 208, 36}, "Back to the lobby", S_PLAIN, 14);
  float left = 25 - t;
  if (play.bestReel()) { float rx = W / 2 - 414; rx += keyCap(rx, ui.H - 42, "R", 10.5f) + 7; ui.text(rx, ui.H - 29, "Watch the best play", F_SAIRA, 13, Ink(0x9fb6c2), LEFT_, 0, 1); }
  if (left < 10 && left > 0) ui.text(W / 2 + 222, ui.H - 29, "Lobby in " + std::to_string((int)std::ceil(left)), F_SAIRA, 12, Ink(0x9fb6c2), LEFT_, 0, 1);
  if (next && play.spect) { play.again_(); return; }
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

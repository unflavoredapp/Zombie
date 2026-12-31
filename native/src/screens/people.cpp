// Who else there is: the two bars along the foot of the lobby and what opens out of them (the channel, who plays, friends, letters, who is about), and the
// window with somebody's profile, from which one writes to them or asks them to be a friend.
#include "lobby.h"
#include "gm.h"
#include "../game/app.h"
#include "../game/gallery.h"
#include "../game/social.h"
#include <ctime>
using namespace look;

static std::string hour(double at) { std::time_t t = (std::time_t)at; std::tm* l = std::localtime(&t); char b[24]; std::time_t n = std::time(nullptr); std::strftime(b, sizeof b, l && n - t > 60 * 60 * 20 ? "%d.%m. %H:%M" : "%H:%M", l); return b; }
const RoomOf* Lobby::roomOf(const std::string& n) const { int w = social.where(n); return w >= 0 && w < (int)rooms.size() ? &rooms[(size_t)w] : nullptr; }
std::string Lobby::whereIs(const std::string& n, Ink& c) const {
  if (const RoomOf* r = roomOf(n)) { c = Ink(0x35d84a); return "Playing in " + r->name; }
  bool in_ = social.where(n) == Social::IN_LOBBY;
  c = Ink(in_ ? BRIGHT : 0x6f8794);
  if (people.banned(n)) { c = Ink(0xe0392e); return "Banned" + (people.soul(n).ban > 8e9 ? std::string(" forever") : ", " + lasts(people.soul(n).ban - (double)std::time(nullptr)) + " left"); }
  return in_ ? "In the lobby" : "Not here right now";
}
void Lobby::meet(const std::string& n) { if (n.empty() || n == profile.name) return; who = n; sure = false; const Social::With* w = social.with(n); whoTalks = w && w->unread > 0; talkText.clear(); talkFocus = whoTalks; ui.sound = "ui_click"; }
void Lobby::join(const std::string& n) {
  for (int i = 0; i < (int)rooms.size(); i++) if (&rooms[(size_t)i] == roomOf(n)) { who.clear(); up[0] = up[1] = -1; in = i; page = ROOM; look_ = -1; }
}
// what goes on whether we look or not; what is new is said where we are: here, or in the match's own chat
void Lobby::live(float dt) {
  social.out = play.show != Play::NONE;
  seekRanked(dt);
  if (play.show == Play::NONE) for (auto& r : rooms) r.step(std::min(dt, 0.2f), rng);
  social.tick(dt, rooms);
  static size_t many = 0;
  clans.tick(dt);
  size_t n = (size_t)social.those(FRIENDS).size() * 1000 + (clans.mine() ? clans.mine()->men.size() : 0);
  if (n != many) { many = n; people.liked = social.those(FRIENDS); if (const Clan* c = clans.mine()) for (auto& m : c->men) if (!m.name.empty()) people.liked.push_back(m.name); }
  toastT += dt;
  if (social.news.empty() || (play.show == Play::NONE && toastT < 2.2f)) return;
  std::string s = social.news.front();
  social.news.pop_front();
  // (not what one is reading already)
  const std::string open = !who.empty() ? (whoTalks ? who : "") : up[1] == 1 ? with : "";
  if (play.show == Play::NONE && !open.empty() && s.rfind(open + ": ", 0) == 0) { sound.here("ui_buy", {.vol = 0.2f, .rate = 1.5f, .echo = 0, .bus = BUS_SCREEN}); return; }
  sound.here("ui_buy", {.vol = 0.35f, .rate = 1.28f, .echo = 0, .bus = BUS_SCREEN});
  if (play.show != Play::NONE) { ChatLine c; c.text = s; c.system = true; play.chat.push_back(c); return; }
  toast = s; toastT = 0;
}

// ---------------------------------------------------------------- the letters between us and somebody
void Lobby::thread(Box b, const std::string& n) {
  const Social::With* w = social.with(n);
  static const std::vector<Letter> NONE_;
  const std::vector<Letter>& l = w ? w->talk : NONE_;
  Box v{b.x, b.y, b.w, b.h - 44};
  float most = b.w * 0.74f, all = 6;
  struct Row { std::vector<std::string> t; float w, h; };
  std::vector<Row> rows;
  double was = 0;
  for (auto& q : l) { Row r; r.t = ui.wrap(q.text, F_SAIRA, 13.5f, most - 22); r.w = 0; for (auto& s : r.t) r.w = std::max(r.w, ui.width(s, F_SAIRA, 13.5f)); r.h = r.t.size() * 17 + 11 + (q.at - was > 600 ? 20 : 0); was = q.at; all += r.h + 5; rows.push_back(r); }
  if (threadN != l.size() || threadOf != n) { threadScroll.to = 1e9f; if (threadOf != n) threadScroll.at = std::max(0.0f, all - v.h); threadN = l.size(); threadOf = n; }
  scrolled(v, threadScroll, all);
  float y = v.y + 6 - threadScroll.at + std::max(0.0f, v.h - all);
  was = 0;
  for (size_t i = 0; i < rows.size(); i++) {
    const Row& r = rows[i];
    if (l[i].at - was > 600) { ui.text(v.x + v.w / 2, y + 13, hour(l[i].at), F_SAIRA, 11, Ink(0x6f8794), MID_); y += 20; }
    was = l[i].at;
    float h = r.t.size() * 17 + 11, bw = r.w + 22, bx = l[i].mine ? v.x + v.w - bw - 8 : v.x + 2;
    if (y + h > v.y - 4 && y < v.y + v.h + 4) {
      ui.panel({bx, y, bw, h}, {l[i].mine ? Ink(0x256d9b) : Ink(0x1b2e3d), l[i].mine ? Ink(0x1d5a82) : Ink(0x16242f), 5});
      for (size_t k = 0; k < r.t.size(); k++) ui.text(bx + 11, y + 18 + k * 17, r.t[k], F_SAIRA, 13.5f, Ink(0xffffff));
    }
    y += h + 5;
  }
  if (rows.empty()) ui.text(v.x + v.w / 2, v.y + v.h / 2, "Nothing written yet", F_SAIRA, 13, Ink(0x6f8794), MID_);
  ui.unclip();
  scrollBar({v.x, v.y, v.w + 2, v.h}, threadScroll, all);
  bool enter = typed({b.x, b.y + b.h - 34, b.w - 74, 34}, talkText, talkFocus, 160, "Write to " + n);
  if ((button({b.x + b.w - 68, b.y + b.h - 34, 68, 34}, "Send", S_MAIN, 13, !talkText.empty()) || enter) && !talkText.empty()) { social.write(n, talkText); talkText.clear(); talkFocus = true; }
  if (w && w->unread) social.read(n);
}

// ---------------------------------------------------------------- along the foot
static Box upBox(int g, float x, float w, float a) { float H = g ? 338 : 300, W = g ? 640 : 700; return {g ? x + w - W : x, ui.H - 34 - H * a, W, H}; }
bool Lobby::footTakes(float x, float w) {      // is the mouse on what stands open there? (a press anywhere else shuts it)
  bool on = false;
  for (int g = 0; g < 2; g++) if (up[g] >= 0) { if (upBox(g, x, w, 1).has(ui.mx, ui.my)) on = true; else if (ui.pressed && ui.my < ui.H - 34 && who.empty()) up[g] = -1; }
  return on;
}
void Lobby::foot(float x, float w, float dt) {
  const float y = ui.H - 34;
  int playing = 0;
  for (auto& r : rooms) playing += r.players();
  // ---- what stands open over them
  for (int g = 0; g < 2; g++) {
    upA[g] += ((up[g] >= 0 ? 1 : 0) - upA[g]) * ease(18, dt);
    if (up[g] >= 0) upWas[g] = up[g];
    if (upA[g] < 0.01f) continue;
    Box b = upBox(g, x, w, upA[g]);
    ui.clip({0, 0, ui.W, y});
    ui.glow({b.x, b.y, b.w, b.h}, Ink(0, 0, 0, 0.6f), 22);
    ui.panel(b, {Ink(0x0f1d29, 0.985f), Ink(0x0a131b, 0.985f), 0, 1, Ink(0x4f7f9d, 0.9f)}); ui.rect({b.x, b.y, b.w, 2}, Ink(CYAN));
    Box q = b.in(12);
    if (g == 0 && upWas[0] == 0) {          // what is said out loud
      Box v{q.x, q.y, q.w, q.h - 42};
      const float SZ = 13.5f, RH = 19, PAD = 5, NAME = 25;
      if (channelN != social.channel.size() || (!social.channel.empty() && channelLast != social.channel.back().text) || channelRows.size() != social.channel.size()) {
        channelRows.clear();
        for (auto& s : social.channel) { const std::string g = s.system ? "" : clans.tagOf(s.name); channelRows.push_back(ui.wrap(s.text, F_SAIRA, SZ, v.w - NAME - 24 - ui.width(s.name, F_SAIRA_BOLD, SZ) - (g.empty() ? 0 : ui.width(g, F_SAIRA_BOLD, SZ) + 5))); }
      }
      float all = 4;
      for (auto& r : channelRows) all += std::max<size_t>(1, r.size()) * RH + PAD;
      if (channelN != social.channel.size() || (!social.channel.empty() && channelLast != social.channel.back().text)) { if (channelScroll.to > all - v.h - 90 || channelN == 0) channelScroll.to = 1e9f; channelN = social.channel.size(); channelLast = social.channel.empty() ? "" : social.channel.back().text; }
      scrolled(v, channelScroll, all);
      float ly = v.y + 2 - channelScroll.at + std::max(0.0f, v.h - all);
      const std::string us = called(profile.name);
      for (size_t i = 0; i < social.channel.size(); i++) {
        auto& s = social.channel[i];
        const auto& rows = channelRows[i];
        const float h = std::max<size_t>(1, rows.size()) * RH + PAD;
        if (ly + h > v.y - 6 && ly < v.y + v.h + 6) {
          if (s.big) {   // (a game master has done something: nobody misses it)
            const Ink c(s.big == 1 ? 0xe0392e : s.big == 2 ? 0xffc21a : 0x3fa9e0);
            ui.rect({v.x - 4, ly - 1, v.w - 4, h - 1}, c.fade(0.20f)); ui.rect({v.x - 4, ly - 1, 3, h - 1}, c);
            for (size_t k = 0; k < rows.size(); k++) ui.text(v.x + 10, ly + 14.5f + k * RH, rows[k], F_SAIRA_BOLD, SZ, Ink(0xffffff));
            ly += h;
            continue;
          }
          const std::string g = s.system ? "" : clans.tagOf(s.name);
          const float gw = g.empty() ? 0 : ui.width(g, F_SAIRA_BOLD, SZ) + 5, nw = ui.width(s.name, F_SAIRA_BOLD, SZ) + gw;
          Box nb{v.x, ly, nw + NAME + 4, RH + 2};
          bool hot = !s.mine && ui.hot(nb);
          // (what is said to us stands out)
          if (s.mine) ui.rect({v.x - 4, ly - 1, v.w - 4, h}, Ink(0x2f7ba6, 0.22f));
          else if (us.size() > 2 && lowered(s.text).find(us) != std::string::npos) { ui.rect({v.x - 4, ly - 1, v.w - 4, h}, Ink(0xffb02e, 0.13f)); ui.rect({v.x - 4, ly - 1, 2, h}, Ink(GOLD)); }
          const u32 xp = s.mine ? profile.xp : people.xpOf(s.name);
          Hud::rank(v.x + 2, ly + 0.5f, 17, levelAt(xp).level, 1, dashesOf(xp));
          if (gw > 0) ui.text(v.x + NAME, ly + 14.5f, g, F_SAIRA_BOLD, SZ, Ink(GOLD));
          ui.text(v.x + NAME + gw, ly + 14.5f, s.name, F_SAIRA_BOLD, SZ, Ink(s.mine ? 0xffffff : hot ? 0xd9f1ff : BRIGHT)); if (hot) ui.rect({v.x + NAME, ly + 17, nw, 1}, Ink(BRIGHT));
          for (size_t k = 0; k < rows.size(); k++) ui.text(v.x + NAME + nw + 9, ly + 14.5f + k * RH, rows[k], F_SAIRA, SZ, Ink(0xdce8ee));
          if (!s.mine && clicked(nb)) meet(s.name);
          if (hot) { const std::string lv = "Level " + std::to_string(levelAt(xp).level); const float tw = ui.width(lv, F_SAIRA_BOLD, 11.5f) + 14; ui.panel({v.x + NAME + nw + 6, ly, tw, 18}, {Ink(0x1d4a66), Ink(0x12324a), 2, 1, Ink(CYAN)}); ui.textIn({v.x + NAME + nw + 6, ly, tw, 18}, lv, F_SAIRA_BOLD, 11.5f, Ink(0xffffff)); }
        }
        ly += h;
      }
      ui.unclip();
      scrollBar({v.x, v.y, v.w + 6, v.h}, channelScroll, all);
      bool enter = typed({q.x, q.y + q.h - 34, q.w - 80, 34}, sayText, sayFocus, 120, "Say something to everybody in the lobby");
      if ((button({q.x + q.w - 74, q.y + q.h - 34, 74, 34}, "Send", S_MAIN, 13, !sayText.empty()) || enter) && !sayText.empty()) { social.say(sayText); sayText.clear(); sayFocus = true; channelScroll.to = 1e9f; }
    } else if (g == 0 || upWas[1] == 2) {   // who plays, who is about
      std::vector<std::pair<std::string, const RoomOf*>> l;
      if (g == 0) for (auto& r : rooms) for (auto& s : r.who) l.push_back({s.name, &r}); else for (auto& n : social.here) l.push_back({n, nullptr});
      Scroll& sc = g == 0 ? playScroll : hereScroll;
      int per = 3;
      float cw = (q.w - 8) / per, rh = g == 0 ? 34 : 28, all = std::ceil(l.size() / (float)per) * rh;
      scrolled(q, sc, all);
      for (size_t i = 0; i < l.size(); i++) {
        Box r{q.x + (i % per) * cw, q.y + (i / per) * rh - sc.at, cw - 6, rh - 3};
        if (r.y > q.y + q.h || r.y + rh < q.y) continue;
        bool hot = ui.hot(r);
        if (hot) ui.rect(r, Ink(0x1f5a80, 0.6f)); else ui.rect(r, Ink(0x122230, 0.6f));
        int lv = people.level(l[i].first);
        Hud::rank(r.x + 7, r.y + (rh - 3) / 2 - 8, 14, lv, 1, dashesOf(people.xpOf(l[i].first)));
        { const std::string g = clans.tagOf(l[i].first); const float gy = r.y + (l[i].second ? 13.5f : 17), gw = g.empty() ? 0 : ui.text(r.x + 29, gy, g, F_SAIRA_BOLD, 13, Ink(GOLD)) + 4; ui.text(r.x + 29 + gw, gy, ui.cut(l[i].first, F_SAIRA_BOLD, 13, cw - 60 - gw), F_SAIRA_BOLD, 13, Ink(0xffffff)); }
        if (l[i].second) ui.text(r.x + 29, r.y + 26, ui.cut(l[i].second->name, F_SAIRA, 11, cw - 60), F_SAIRA, 11, Ink(DIM));
        if (social.bond(l[i].first) == FRIENDS) ui.pic({r.x + r.w - 19, r.y + (rh - 3) / 2 - 6, 12, 12}, "ico-star", Ink(GOLD));
        if (clicked(r)) meet(l[i].first);
      }
      ui.unclip();
      scrollBar({q.x, q.y, q.w + 6, q.h}, sc, all);
    } else if (upWas[1] == 0) {             // friends: who asks us, who they are, whom we asked
      auto a = social.those(ASKS), f = social.those(FRIENDS), o = social.those(ASKED);
      Box v{q.x, q.y, q.w, q.h - 42};
      float rh = 42, all = (a.size() + f.size() + o.size()) * rh;
      scrolled(v, friendScroll, all);
      size_t i = 0;
      auto row = [&](const std::string& n, int kind) {
        Box r{v.x, v.y + i++ * rh - friendScroll.at, v.w - 6, rh - 4};
        if (r.y > v.y + v.h || r.y + rh < v.y) return;
        ui.panel(r, {Ink(kind == 0 ? 0x33290f : 0x142534, 0.9f), Ink(kind == 0 ? 0x231c0a : 0x0f1c27, 0.9f), 0, kind == 0 ? 1.0f : 0, Ink(0x9a7a2a, 0.7f)});
        int lv = people.level(n);
        Hud::rank(r.x + 9, r.y + 7, 21, lv, 1, dashesOf(people.xpOf(n)));
        Ink c;
        std::string at = kind == 0 ? "wants to be your friend" : kind == 2 ? "Has not answered yet" : whereIs(n, c);
        if (kind != 1) c = Ink(kind == 0 ? 0xffd97a : DIM);
        Box nb{r.x + 34, r.y, 250, r.h};
        bool hot = ui.hot(nb);
        ui.text(r.x + 40, r.y + 16.5f, n, F_SAIRA_BOLD, 14, Ink(hot ? 0xbfe8ff : 0xffffff)); ui.text(r.x + 40, r.y + 31, ui.cut(at, F_SAIRA, 11.5f, 260), F_SAIRA, 11.5f, c);
        float bx = r.x + r.w - 6;
        auto b_ = [&](const char* t, Style s, float bw) { bx -= bw; bool p = button({bx, r.y + 6, bw - 5, 26}, t, s, 12); return p; };
        if (kind == 0) { if (b_("Decline", S_RED, 82)) social.drop(n); if (b_("Accept", S_GOLD, 82)) social.accept(n); }
        else if (kind == 2) { if (b_("Take back", S_PLAIN, 92)) social.drop(n); }
        else {
          const Social::With* w_ = social.with(n);
          if (b_(w_ && w_->unread ? "New message" : "Message", w_ && w_->unread ? S_GOLD : S_PLAIN, w_ && w_->unread ? 104 : 86)) { up[1] = 1; with = n; talkText.clear(); talkFocus = true; }
          const RoomOf* k = roomOf(n);
          if (k && k->players() < k->most && b_("Join", S_MAIN, 66)) { join(n); return; }
          if (k && b_("Watch", S_PLAIN, 66)) { watch(*k, n); return; }
        }
        if (clicked(nb)) meet(n);
      };
      for (auto& n : a) row(n, 0);
      for (auto& n : f) row(n, 1);
      for (auto& n : o) row(n, 2);
      if (!i) { ui.text(v.x + v.w / 2, v.y + v.h / 2 - 8, "No friends yet", F_SAIRA_BOLD, 15, Ink(0xd6e3ea), MID_); ui.text(v.x + v.w / 2, v.y + v.h / 2 + 12, "Click a name anywhere in the lobby, or type one below", F_SAIRA, 13, Ink(DIM), MID_); }
      ui.unclip();
      scrollBar({v.x, v.y, v.w + 6, v.h}, friendScroll, all);
      bool enter = typed({q.x, q.y + q.h - 34, q.w - 120, 34}, addText, addFocus, 18, "Add somebody by their name");
      if ((button({q.x + q.w - 114, q.y + q.h - 34, 114, 34}, "Add friend", S_MAIN, 13, !addText.empty()) || enter) && !addText.empty()) {
        std::string is;
        for (auto& n : people.names) if (upper(n) == upper(addText)) is = n;
        if (is.empty()) note = "Nobody here is called " + addText, noteT = 0; else { social.ask(is); addText.clear(); }
      }
    } else {                                // letters
      auto l = social.talks();
      if (with.empty() && !l.empty()) with = l[0];
      if (!with.empty() && std::find(l.begin(), l.end(), with) == l.end()) l.insert(l.begin(), with);
      Box v{q.x, q.y, 196, q.h};
      float rh = 44;
      scrolled(v, talkScroll, l.size() * rh);
      for (size_t i = 0; i < l.size(); i++) {
        Box r{v.x, v.y + i * rh - talkScroll.at, v.w - 4, rh - 4};
        if (r.y > v.y + v.h || r.y + rh < v.y) continue;
        bool on = l[i] == with, hot = ui.hot(r);
        const Social::With* w_ = social.with(l[i]);
        ui.panel(r, {Ink(on ? 0x24597b : hot ? 0x1b3547 : 0x122230, 0.95f), Ink(on ? 0x1a4560 : hot ? 0x162c3c : 0x0e1a25, 0.95f)});
        if (on) ui.rect({r.x, r.y, 2.4f, r.h}, Ink(CYAN));
        ui.text(r.x + 11, r.y + 17, ui.cut(l[i], F_SAIRA_BOLD, 13.5f, v.w - 50), F_SAIRA_BOLD, 13.5f, Ink(0xffffff));
        if (w_ && !w_->talk.empty()) ui.text(r.x + 11, r.y + 32, ui.cut((w_->talk.back().mine ? "You: " : "") + w_->talk.back().text, F_SAIRA, 11.5f, v.w - 48), F_SAIRA, 11.5f, Ink(w_->unread ? 0xffffff : DIM));
        if (w_ && w_->unread) { ui.panel({r.x + r.w - 25, r.y + 11, 18, 18}, {Ink(0xe0432f), Ink(0xe0432f), 9}); ui.textIn({r.x + r.w - 25, r.y + 11, 18, 18}, std::to_string(w_->unread), F_SAIRA_BOLD, 11.5f, Ink(0xffffff)); }
        if (clicked(r)) with = l[i], talkText.clear(), talkFocus = true;
      }
      ui.unclip();
      scrollBar(v, talkScroll, l.size() * rh);
      if (with.empty()) { ui.text(q.x + q.w / 2, q.y + q.h / 2 - 8, "No messages yet", F_SAIRA_BOLD, 15, Ink(0xd6e3ea), MID_); ui.text(q.x + q.w / 2, q.y + q.h / 2 + 12, "Click a name anywhere in the lobby to write to them", F_SAIRA, 13, Ink(DIM), MID_); }
      else {
        Box t{q.x + 210, q.y, q.w - 210, q.h};
        Ink c;
        std::string at = whereIs(with, c);
        Box nb{t.x, t.y, 200, 20};
        ui.text(t.x + 2, t.y + 14, with, F_SAIRA_BOLD, 15, Ink(ui.hot(nb) ? 0xbfe8ff : 0xffffff)); ui.text(t.x + t.w - 2, t.y + 14, ui.cut(at, F_SAIRA, 12, 210), F_SAIRA, 12, c, RIGHT_);
        ui.rect({t.x, t.y + 24, t.w, 1}, Ink(LINE, 0.6f));
        if (clicked(nb)) meet(with);
        thread({t.x, t.y + 28, t.w, t.h - 28}, with);
      }
    }
    ui.unclip();
  }
  // ---- the bars themselves
  ui.panel({0, y, ui.W, 34}, {Ink(0x24384a, 0.98f), Ink(0x0e1923, 0.98f)}); ui.rect({0, y, ui.W, 1}, Ink(0x5f8299, 0.8f));
  auto tab = [&](int g, int i, float tx, const char* name, int n, int badge, u32 ink) {
    const float tw = 126;
    Box b{tx, y + 4, tw, 27};
    bool on = up[g] == i, hot = ui.hot(b);
    ui.panel(b, {Ink(on ? 0x2f7ba6 : hot ? 0x2a4a61 : 0x1a2c3b, 0.98f), Ink(on ? 0x1d5475 : hot ? 0x1d3546 : 0x111e29, 0.98f), 0, 1, Ink(on ? BRIGHT : LINE, on ? 1 : 0.7f)});
    if (on) ui.rect({b.x, b.y, b.w, 2}, Ink(0xbfe8ff));
    std::string c = n > 0 ? std::to_string(n) : "";
    float nw = ui.width(name, F_SAIRA_BOLD, 13), cw = c.empty() ? 0 : ui.width(c, F_SAIRA_BOLD, 13) + 6, bx = b.x + (b.w - nw - cw) / 2;
    ui.text(bx, b.y + 18, name, F_SAIRA_BOLD, 13, Ink(on || hot ? 0xffffff : 0xc4d5de)); if (!c.empty()) ui.text(bx + nw + 6, b.y + 18, c, F_SAIRA_BOLD, 13, Ink(on ? 0xffffff : BRIGHT));
    if (badge > 0) { float k = 1 + 0.10f * std::sin(ui.time * 5); ui.panel({b.x + b.w - 13 - 9 * k, b.y + 13.5f - 9 * k, 18 * k, 18 * k}, {Ink(ink), Ink(ink), 9 * k}); ui.textIn({b.x + b.w - 22, b.y + 4.5f, 18, 18}, std::to_string(std::min(9, badge)), F_SAIRA_BOLD, 11.5f, Ink(ink == GOLD ? 0x14100a : 0xffffff)); }
    if (clicked(b)) { up[g] = on ? -1 : i; up[1 - g] = -1; sayFocus = g == 0 && i == 0 && !on; talkFocus = g == 1 && i == 1 && !on; if (g == 1 && i == 1 && !on) { with.clear(); for (auto& k : social.talks()) if (social.with(k)->unread) { with = k; break; } } }
  };
  tab(0, 0, x, "Channel", 0, 0, 0); tab(0, 1, x + 130, "Playing", playing, 0, 0);
  int about = 0;
  for (auto& n : social.those(FRIENDS)) about += social.where(n) != Social::AWAY;
  float rx = x + w - 126;
  tab(1, 0, rx - 260, "Friends", about, social.asking(), GOLD); tab(1, 1, rx - 130, "Messages", 0, social.unread(), 0xe0432f); tab(1, 2, rx, "In the lobby", (int)social.here.size(), 0, 0);
  // the last thing that was said
  if (!social.channel.empty() && social.channel.back().big) {
    auto& s = social.channel.back();
    Box b{x + 266, y + 4, rx - 260 - x - 266 - 12, 27};
    const Ink c(s.big == 1 ? 0xe0392e : s.big == 2 ? 0xffc21a : 0x3fa9e0);
    ui.rect(b, c.fade(0.22f)); ui.rect({b.x, b.y, 3, b.h}, c);
    ui.text(b.x + 12, b.y + 18, ui.cut(s.text, F_SAIRA_BOLD, 12.5f, b.w - 20), F_SAIRA_BOLD, 12.5f, Ink(0xffffff));
    if (clicked(b)) up[0] = 0, up[1] = -1, sayFocus = true;
  } else if (!social.channel.empty()) {
    auto& s = social.channel.back();
    Box b{x + 266, y + 4, rx - 260 - x - 266 - 12, 27};
    const u32 xp = s.mine ? profile.xp : people.xpOf(s.name);
    Hud::rank(b.x + 6, b.y + 4.5f, 16, levelAt(xp).level, 1, dashesOf(xp));
    b.x += 20; b.w -= 20;
    float nw = ui.width(s.name, F_SAIRA_BOLD, 12.5f);
    bool hot = ui.hot(b);
    ui.text(b.x + 8, b.y + 18, s.name, F_SAIRA_BOLD, 12.5f, Ink(hot ? 0xbfe8ff : BRIGHT)); ui.text(b.x + 16 + nw, b.y + 18, ui.cut(s.text, F_SAIRA, 12.5f, b.w - nw - 24), F_SAIRA, 12.5f, Ink(0xc4d5de));
    if (clicked(b)) up[0] = 0, up[1] = -1, sayFocus = true;
  }
  // somebody has written, or has answered
  if (toastT < 5 && !toast.empty() && up[1] < 0) {
    float a = sat(toastT * 6) * sat((5 - toastT) * 3), tw = std::min(420.0f, ui.width(toast, F_SAIRA_BOLD, 13.5f) + 54);
    Box b{x + w - tw, 49 - 8 * (1 - a), tw, 33};      // (in the gap under the bar at the top: there it covers nothing)
    ui.glow(b, Ink(0, 0, 0, 0.5f * a), 14);
    ui.panel(b, {Ink(0x1d4a66, 0.98f * a), Ink(0x12324a, 0.98f * a), 0, 1.2f, Ink(CYAN, a)});
    ui.pic({b.x + 12, b.y + 8.5f, 16, 16}, toast.find("clan") != std::string::npos ? "ico-shield" : "ico-chat", Ink(1, 1, 1, a));
    ui.textIn({b.x + 38, b.y, b.w - 46, b.h}, ui.cut(toast, F_SAIRA_BOLD, 13.5f, tw - 50), F_SAIRA_BOLD, 13.5f, Ink(1, 1, 1, a), LEFT_);
    if (clicked(b)) { if (toast.find("clan") != std::string::npos || toast.rfind("You are in ", 0) == 0) { page = CLAN; cl.see = -1; if (clans.ours >= 0 && toast.find("wants to join") != std::string::npos) cl.tab = 1; toastT = 9; return; } bool ask = toast.find("friend") != std::string::npos && !social.unread(); up[1] = ask ? 0 : 1; up[0] = -1; with.clear(); for (auto& k : social.talks()) if (social.with(k)->unread) { with = k; break; } toastT = 9; }
  }
}

// ---------------------------------------------------------------- somebody's profile
void Lobby::person(float dt) {
  whoA += ((who.empty() ? 0 : 1) - whoA) * ease(18, dt);
  talkA += ((whoTalks ? 1 : 0) - talkA) * ease(16, dt);
  if (who.empty()) { whoA = 0; talkA = 0; return; }
  for (int k : ui.keys) if (k == VK_ESCAPE) { who.clear(); return; }
  const std::string n = who;
  const Soul s = people.soul(n);
  const LevelAt l = levelAt(s.xp);
  const Looks f = looksOf(n);
  const Kit kit = Match::kitOf(n);
  const Tie bond = social.bond(n);
  const float pw = 600, H = 474, tw = 336 * talkA, W = pw + tw, x = (ui.W - W) / 2, y = (ui.H - H) / 2 - 8 + 14 * (1 - whoA);
  Box win{x, y, W, H};
  ui.rect({0, 0, ui.W, ui.H}, Ink(0x03070b, 0.60f * whoA));
  if (ui.pressed && !win.has(ui.mx, ui.my)) { ui.pressed = false; who.clear(); return; }
  ui.glow(win, Ink(0, 0, 0, 0.8f), 30);
  ui.panel(win, {Ink(0x0f1c28), Ink(0x0a131b), 0, 1.2f, Ink(0x4f8db4)});
  // ---- the card they made up, with their name on it
  Box top{x + 1, y + 1, pw - 2, 126};
  sweep(top, ("strip-" + std::to_string(f.card)).c_str());
  ui.shade({top.x, top.y, top.w * 0.86f, top.h}, Ink(0x050a10, 0.93f), Ink(0x050a10, 0.15f)); ui.panel({top.x, top.y + 62, top.w, 64}, {Ink(0x050a10, 0), Ink(0x050a10, 0.78f)});
  Box pic{x + 18, y + 18, 92, 92};
  ui.pic(pic, "pic-" + std::to_string(f.pic)); ui.pic(pic, "border-" + std::to_string(f.border));
  ui.text(x + 126, y + 52, n, F_SAIRA_BOLD, 26, Ink(0xffffff), LEFT_, 0, 1.4f);
  Ink c;
  std::string at = whereIs(n, c);
  ui.panel({x + 127, y + 66, 8, 8}, {c, c, 4}); ui.text(x + 141, y + 75, at, F_SAIRA, 13.5f, Ink(0xdfeaf0), LEFT_, 0, 1.2f);
  if (bond == FRIENDS) { ui.pic({x + 127, y + 86, 13, 13}, "ico-star", Ink(GOLD)); ui.text(x + 146, y + 97, "Your friend", F_SAIRA_BOLD, 13, Ink(GOLD), LEFT_, 0, 1.2f); }
  if (isGM(profile.name) && button({x + pw - 262, y + 80, 116, 28}, "GM options", S_RED, 13)) gmPanel.about(n);
  Hud::rank(x + pw - 126, y + 22, 52, l.level, 1, dashesOf(s.xp));
  ui.text(x + pw - 100, y + 103, "Level " + std::to_string(l.level), F_SAIRA_BOLD, 14, Ink(0xffffff), MID_, 0, 1.2f);
  // ---- how far they are
  ui.text(x + 20, y + 151, rankName(l.level), F_SAIRA_BOLD, 14, Ink(0xffffff)); ui.text(x + pw - 20, y + 151, thousands(l.into) + " / " + thousands(l.need) + " XP", F_SAIRA, 13, Ink(0xa9c0cd), RIGHT_);
  ui.rect({x + 20, y + 159, pw - 40, 4}, Ink(0x22313c)); ui.rect({x + 20, y + 159, (pw - 40) * l.frac(), 4}, Ink(CYAN));
  // ---- what they have done
  char kd[16], hs[16];
  std::snprintf(kd, sizeof kd, "%.2f", s.kills / (float)std::max(1, s.deaths)); std::snprintf(hs, sizeof hs, "%d%%", s.kills ? (int)std::lround(100.0f * s.heads / s.kills) : 0);
  const std::pair<const char*, std::string> S[6] = {{"Kills", thousands(s.kills)}, {"Deaths", thousands(s.deaths)}, {"K/D", kd}, {"Headshots", hs}, {"Matches", thousands(s.matches)}, {"Won", thousands(s.wins)}};
  {
    Box q{x + 20, y + 176, pw - 40, 50};
    const Clan* o = clans.clanOf(n);
    const bool may = clans.rank() >= OFFICER && clans.ours >= 0 && !clans.mate(n);
    ui.panel(q, {Ink(0x142534, 0.9f), Ink(0x0c1720, 0.9f), 0, 1, Ink(LINE, 0.5f)});
    if (o) {
      o->em.draw({q.x + 9, q.y + 4, 42, 42}, o->level());
      const float gw = ui.text(q.x + 62, q.y + 22, "[" + o->tag + "]", F_SAIRA_BOLD, 14, Ink(GOLD));
      ui.text(q.x + 68 + gw, q.y + 22, o->name, F_SAIRA_BOLD, 14, Ink(0xffffff));
      const ClanMan* m = o->man(n);
      ui.text(q.x + 62, q.y + 39, std::string(m ? CLAN_RANKS[m->rank] : "") + "  \xC2\xB7  clan level " + std::to_string(o->level()) + ", rating " + thousands(o->rating), F_SAIRA, 12.5f, Ink(DIM));
    } else ui.text(q.x + 14, q.y + 30, "In no clan", F_SAIRA, 13.5f, Ink(DIM));
    float qx = q.x + q.w - 8;
    if (o && (qx -= 104, button({qx, q.y + 10, 100, 30}, "See clan", S_PLAIN, 13))) { page = CLAN; cl.making = false; if (o->id == clans.ours) cl.see = -1, cl.tab = 0; else cl.see = o->id, cl.men = cl.wars = {}; who.clear(); return; }
    if (may) { const bool asked = clans.sent.count(n) > 0; qx -= 132; if (button({qx, q.y + 10, 128, 30}, asked ? "Invited" : "Invite to clan", S_MAIN, 13, !asked)) note = clans.invite(n), noteT = 0; }
  }
  const float sw = 134, sh = 62, gap = 8;
  for (int i = 0; i < 6; i++) {
    Box b{x + 20 + (i % 4) * (sw + gap), y + 236 + (i / 4) * (sh + gap), sw, sh};
    ui.panel(b, {Ink(0x142534, 0.9f), Ink(0x0c1720, 0.9f), 0, 1, Ink(LINE, 0.5f)});
    ui.text(b.x + 12, b.y + 20, S[i].first, F_SAIRA, 12, Ink(DIM)); ui.text(b.x + 12, b.y + 47, S[i].second, F_SAIRA_BOLD, 21, Ink(0xffffff));
  }
  Box g{x + 20 + 2 * (sw + gap), y + 236 + sh + gap, 2 * sw + gap, sh};
  ui.panel(g, {Ink(0x1f3f55, 0.9f), Ink(0x101f2b, 0.9f), 0, 1, Ink(LINE, 0.5f)});
  const GunDef* d = guns.of(kit.gun);
  ui.text(g.x + 12, g.y + 20, "Main weapon", F_SAIRA, 12, Ink(DIM)); ui.text(g.x + 12, g.y + 45, d ? d->name : "", F_SAIRA_BOLD, 15, Ink(0xffffff));
  if (const Tex* t2 = gallery.weapon(kit.gun, kit.parts, kit.paint)) ui.tex({g.x + g.w - 134, g.y + 1, 130, 130.0f * Gallery::GH / Gallery::GW}, t2->srv); else Hud::gunPic({g.x + g.w - 134, g.y + 6, 126, 50}, kit.gun);
  // ---- what one may do about it
  float bx = x + 20, by = y + H - 58, bw = 172, bh = 40;
  if (bond == NOTHING) { if (button({bx, by, bw, bh}, "Add friend", S_MAIN, 15, true, "ico-personPlus")) social.ask(n), sure = false; }
  else if (bond == ASKED) { bool hot = ui.hot({bx, by, bw, bh}); if (button({bx, by, bw, bh}, hot ? "Take it back" : "Request sent", S_PLAIN, 15)) social.drop(n); }
  else if (bond == ASKS) { if (button({bx, by, bw / 2 - 3, bh}, "Accept", S_GOLD, 15)) social.accept(n); if (button({bx + bw / 2 + 3, by, bw / 2 - 3, bh}, "Decline", S_RED, 15)) social.drop(n); }
  else if (button({bx, by, bw, bh}, sure ? "Really remove?" : ui.hot({bx, by, bw, bh}) ? "Remove friend" : "Friends", sure ? S_RED : S_PLAIN, 15)) { if (sure) social.drop(n), sure = false; else sure = true; }
  bx += bw + 10;
  if (button({bx, by, bw, bh}, "Message", whoTalks ? S_TABON : S_PLAIN, 15, true, "ico-chat")) whoTalks = !whoTalks, talkFocus = whoTalks;
  bx += bw + 10;
  const RoomOf* r = roomOf(n);
  bool same = page == ROOM && in >= 0 && in < (int)rooms.size() && r == &rooms[(size_t)in];
  if (r) {
    // (full or not, one may always look on)
    const float half = bw / 2 - 3;
    if (!same && button({bx, by, half, bh}, "Room", S_PLAIN, 15)) { join(n); return; }
    if (button({same ? bx : bx + half + 6, by, same ? bw : half, bh}, "Watch", S_MAIN, 15)) { watch(*r, n); return; }
  }
    // ---- and what has been written
  if (talkA > 0.02f) {
    ui.clip({x + pw, y + 1, tw, H - 2});
    Box t{x + pw + 1, y + 1, 334, H - 2};
    ui.rect(t, Ink(0x081019, 0.9f)); ui.rect({t.x, t.y, 1, t.h}, Ink(LINE, 0.8f));
    ui.text(t.x + 16, t.y + 28, "Messages", F_OSWALD_LIGHT, 18, Ink(0xffffff));
    thread({t.x + 14, t.y + 46, t.w - 28, t.h - 46 - 17}, n);
    ui.unclip();
  }
  if (iconButton({x + W - 40, y + 9, 30, 30}, "ico-xmark", false, 8)) who.clear();
}

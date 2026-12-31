// The clans' page: ours, with what it has to do this week, who is in it, its wars and what is said; all the others; and where one is founded and gets its emblem.
#include "lobby.h"
#include "../base/log.h"
#include "../game/app.h"
#include "../game/gallery.h"
#include "../game/social.h"
#include <cctype>
#include <ctime>
using namespace look;

static double clock_() { return (double)std::time(nullptr); }
static std::string ago(double at) {
  const double s = clock_() - at;
  auto n = [](int k, const char* w) { return std::to_string(k) + " " + w + (k == 1 ? "" : "s") + " ago"; };
  return s < 90 ? "Just now" : s < 5400 ? n((int)(s / 60 + 0.5), "minute") : s < 129600 ? n((int)(s / 3600 + 0.5), "hour") : n((int)(s / 86400 + 0.5), "day");
}
static std::string much(double v) { char b[24]; if (v >= 999500) std::snprintf(b, sizeof b, "%.1fM", v / 1e6); else if (v >= 10000) std::snprintf(b, sizeof b, "%.0fK", v / 1e3); else std::snprintf(b, sizeof b, "%s", thousands((long long)v).c_str()); return b; }
static const char* entryOf(const Clan& c) { return c.entry == 0 ? "Open to all" : c.entry == 1 ? "On request" : "By invitation"; }
static Ink rankInk(ClanRank r) { return Ink(r == MASTER ? GOLD : r == OFFICER ? BRIGHT : r == MEMBER ? 0xd6e3ea : 0x8ea6b4); }
static void caption(float x, float y, std::string_view t) { ui.text(x, y, t, F_OSWALD, 16, Ink(BRIGHT), LEFT_, 0.03f); }
static void cell(Box b, bool hot = false) { ui.panel(b, {Ink(hot ? 0x1c4460 : 0x142534, 0.9f), Ink(hot ? 0x15334a : 0x0c1720, 0.9f), 0, 1, Ink(LINE, hot ? 1 : 0.5f)}); }
static std::string trimmed(std::string s) { while (!s.empty() && s.front() == ' ') s.erase(s.begin()); while (!s.empty() && s.back() == ' ') s.pop_back(); return s; }

// one that has to be pressed twice
bool Lobby::twice(Box b, const char* t, int what, float size) {
  const bool on = cl.sure == what && ui.time - cl.sureT < 3.5f;
  if (!button(b, on ? "Really?" : t, S_RED, size)) return false;
  if (on) { cl.sure = 0; return true; }
  cl.sure = what; cl.sureT = ui.time;
  return false;
}

// ---------------------------------------------------------------- whose page it is, along the top
void Lobby::clanHead(Box h, const Clan& c) {
  const int lv = c.level();
  plate(h, 0.95f);
  ui.clip(h.in(1));
  const Ink a = Emblem::colour(c.em.ink[0]), b = Emblem::colour(c.em.ink[1]);
  ui.band({h.x, h.y, h.w * 0.66f, h.h}, a.mixed(Ink(0, 0, 0), 0.25f).fade(0.62f), a.fade(0.62f), {0, 0, h.w * 0.6f, 0});
  ui.band({h.x + h.w * 0.40f, h.y, h.w * 0.6f, h.h}, b.fade(0.20f), b.mixed(Ink(0, 0, 0), 0.25f).fade(0.34f), {h.w * 0.5f, 0, 0, 0});
  c.em.draw({h.x + h.w - 330, h.y - 82, 280, 280}, lv, 0.10f);
  ui.unclip();
  c.em.draw({h.x + 16, h.y + 9, 98, 98}, lv);
  const float x = h.x + 134;
  const float nw = ui.text(x, h.y + 44, c.name, F_OSWALD, 31, Ink(0xffffff), LEFT_, 0.01f, 1.4f);
  ui.text(x + nw + 13, h.y + 43, "[" + c.tag + "]", F_SAIRA_BOLD, 19, Ink(GOLD), LEFT_, 0.01f, 1.2f);
  ui.text(x, h.y + 66, ui.cut(c.motto.empty() ? "No motto yet" : c.motto, F_SAIRA, 14, 470), F_SAIRA, 14, Ink(0xdbe7ee, c.motto.empty() ? 0.5f : 1), LEFT_, 0, 1);
  const float w = ui.text(x, h.y + 93, "Level " + std::to_string(lv), F_SAIRA_BOLD, 14, Ink(0xffffff), LEFT_, 0, 1) + 12;
  ui.rect({x + w, h.y + 85, 220, 5}, Ink(0x0a1016, 0.75f)); ui.rect({x + w, h.y + 85, 220 * c.way(), 5}, Ink(CYAN));
  ui.text(x + w + 232, h.y + 93, lv >= Clan::LEVELS_ ? "Highest level" : much(c.xp - Clan::needs(lv)) + " / " + much(Clan::needs(lv + 1) - Clan::needs(lv)) + " XP", F_SAIRA, 12.5f, Ink(0xc4d5de), LEFT_, 0, 1);
  const std::pair<const char*, std::string> S[4] = {{"Rating", thousands(c.rating)}, {"Place", "#" + std::to_string(clans.place(c.id))}, {"Wars won", std::to_string(c.wins) + " of " + std::to_string(c.wins + c.losses)}, {"Players", std::to_string(c.men.size()) + " / " + std::to_string(c.most())}};
  for (int i = 0; i < 4; i++) {
    const float sx = h.x + h.w - 476 + i * 117.0f;
    if (i) ui.rect({sx - 14, h.y + 32, 1, 52}, Ink(0xffffff, 0.14f));
    ui.text(sx, h.y + 47, S[i].first, F_SAIRA, 12.5f, Ink(0xb4c8d3), LEFT_, 0, 1); ui.text(sx, h.y + 77, S[i].second, F_OSWALD, 24, Ink(i ? 0xffffff : 0xffd97a), LEFT_, 0, 1.2f);
  }
}
// who somebody is: his badge, his tag, his name; a press opens his profile. ("": ourselves)
float Lobby::manAt(float x, float y, const std::string& n, float size, float most, bool tag, Ink c) {
  const bool us = n.empty();
  const std::string name = us ? profile.name : n, g = tag ? clans.tagOf(name) : "";
  const u32 xp = us ? profile.xp : people.xpOf(n);
  Hud::rank(x, y - size * 0.92f, size * 1.2f, levelAt(xp).level, 1, dashesOf(xp));
  float tx = x + size * 1.2f + 8;
  if (!g.empty()) tx += ui.text(tx, y, g, F_SAIRA_BOLD, size, Ink(GOLD)) + 5;
  const std::string t = ui.cut(name, F_SAIRA_BOLD, size, most - (tx - x));
  const float w = ui.width(t, F_SAIRA_BOLD, size);
  Box b{x, y - size * 1.1f, tx - x + w, size * 1.6f};
  const bool hot = !us && ui.hot(b);
  ui.text(tx, y, t, F_SAIRA_BOLD, size, hot ? Ink(0xbfe8ff) : us ? Ink(0x9fe8ff) : c);
  if (!us && clicked(b)) meet(n);
  return tx + w - x;
}

// ---------------------------------------------------------------- all of it
void Lobby::clan(Box b) {
  if (cl.making) { clanMake(b); return; }
  if (cl.see >= 0) { if (clans.get(cl.see)) { clanOther(b); return; } cl.see = -1; }
  const Clan* c = clans.mine();
  if (!c) { clanNone(b); return; }
  if (cl.seekT >= 0) { clanWarOn(b); return; }
  clanHead({b.x, b.y, b.w, 116}, *c);
  static const char* const T[5] = {"HOME", "PLAYERS", "WARS", "ALL CLANS", "CHAT"};
  const float ty = b.y + 126;
  for (int i = 0; i < 5; i++) {
    const bool on = cl.tab == i;
    Box q{b.x + i * 172.0f, on ? ty : ty + 7, 170, on ? 41.0f : 34.0f};
    if (button(q, T[i], on ? S_TABON : S_TAB, 17) && !on) cl.tab = i, cl.sure = 0, cl.list = cl.men = {}, cl.find.clear(), cl.sayF = i == 4;
    const int n = i == 1 && clans.rank() >= OFFICER ? (int)clans.asks.size() : i == 4 && !on ? clans.unread : 0;
    const u32 tone = i == 1 ? GOLD : clans.calls ? 0xe0432f : 0x2f7ba6;      // (red: somebody means us)
    if (n) { ui.panel({q.x + q.w - 27, q.y + q.h / 2 - 9, 18, 18}, {Ink(tone), Ink(tone), 9}); ui.textIn({q.x + q.w - 30, q.y + q.h / 2 - 9, 24, 18}, n > 9 ? "9+" : std::to_string(n), F_SAIRA_BOLD, 11.5f, Ink(i == 1 ? 0x14100a : 0xffffff)); }
  }
  if (clans.rank() == MASTER) { if (button({b.x + b.w - 150, ty + 7, 150, 30}, "Settings", S_PLAIN, 13, true, "ico-gear")) { cl.making = true; cl.draft = c->em; cl.motto = c->motto; cl.entry = c->entry; cl.from = c->from; return; } }
  else if (twice({b.x + b.w - 150, ty + 7, 150, 30}, "Leave the clan", 1)) { clans.leave(); return; }
  Box in_{b.x, ty + 41, b.w, b.y + b.h - ty - 41};
  plate(in_, 0.95f);
  switch (cl.tab) { case 0: clanHome(in_, *c); break; case 1: clanMen(in_, *c); break; case 2: clanWars(in_, *c); break; case 3: clanList(in_, false); break; default: clanTalk(in_, *c); }
}

// ---------------------------------------------------------------- at home: what there is to do, what has happened, who is about
void Lobby::clanHome(Box b, const Clan& c) {
  const float gap = 26, cw = (b.w - 40 - 2 * gap) / 3, y0 = b.y + 32;
  // ---- this week
  float x = b.x + 20, y = y0;
  caption(x, y, "THIS WEEK");
  { const double left = clans.weekEnds() - clock_(); const int h = (int)(left / 3600); ui.text(x + cw, y, h >= 24 ? std::to_string(h / 24) + " d " + std::to_string(h % 24) + " h left" : std::to_string(std::max(0, h)) + " h left", F_SAIRA, 12.5f, Ink(DIM), RIGHT_); }
  y += 13;
  static const char* const ICO[Clans::GOALS] = {"ico-skull", "ico-headshot", "ico-trophy", "ico-flag", "ico-shield"};
  for (auto& g : clans.goals) {
    Box q{x, y, cw, 80};
    const bool full = g.have >= g.need;
    cell(q);
    if (full) ui.rect({q.x, q.y, 3, q.h}, Ink(GREEN));
    ui.pic({q.x + 15, q.y + 17, 22, 22}, full ? "ico-check" : ICO[clampv(g.kind, 0, 4)], Ink(full ? GREEN : BRIGHT));
    ui.text(q.x + 50, q.y + 25, Clans::goalText(g), F_SAIRA_BOLD, 14, Ink(0xffffff));
    ui.text(q.x + 50, q.y + 44, full ? "Done" : thousands(g.have) + " of " + thousands(g.need), F_SAIRA, 13, Ink(full ? GREEN : 0xc4d5de)); ui.text(q.x + q.w - 13, q.y + 44, "+" + thousands(g.pay) + " Dinar", F_SAIRA_BOLD, 13, Ink(GOLD), RIGHT_);
    ui.rect({q.x + 50, q.y + 58, q.w - 63, 5}, Ink(0x22313c)); ui.rect({q.x + 50, q.y + 58, (q.w - 63) * sat(g.have / (float)std::max(1, g.need)), 5}, Ink(full ? GREEN : CYAN));
    y += 88;
  }
  {
    Box q{x, y, cw, b.y + b.h - 18 - y};
    ui.panel(q, {Ink(0x1f3f55, 0.8f), Ink(0x101f2b, 0.8f), 0, 1, Ink(LINE, 0.5f)});
    ui.text(q.x + 14, q.y + 24, "Every match pays " + std::to_string(c.perk()) + "% more", F_SAIRA_BOLD, 14, Ink(0xffffff));
    float yy = q.y + 44;
    for (auto& s : ui.wrap("XP and Dinar on top at the end, by the clan's level. " + std::to_string(Clans::WITH) + "% more with a clan mate on your side.", F_SAIRA, 13, q.w - 28)) { if (yy > q.y + q.h - 6) break; ui.text(q.x + 14, yy, s, F_SAIRA, 13, Ink(0xc4d5de)); yy += 17; }
  }
  // ---- what has happened
  x += cw + gap; y = y0;
  caption(x, y, "NEWS");
  Box v{x, y + 13, cw, b.y + b.h - 18 - y - 13};
  float all = 0;
  std::vector<std::vector<std::string>> rows;
  for (auto& n : c.news) rows.push_back(ui.wrap(n.text, F_SAIRA, 13.5f, cw - 34)), all += rows.back().size() * 17 + 25;
  scrolled(v, cl.log, all);
  float yy = v.y - cl.log.at;
  for (size_t i = 0; i < rows.size(); i++) {
    const auto& n = c.news[i];
    const float h = rows[i].size() * 17 + 25;
    if (yy + h > v.y && yy < v.y + v.h) {
      ui.panel({v.x + 1, yy + 6, 7, 7}, {Ink(n.kind == 1 ? GREEN : n.kind == 2 ? 0xff7a5c : 0x5d8aa3), Ink(n.kind == 1 ? GREEN : n.kind == 2 ? 0xff7a5c : 0x5d8aa3), 3.5f});
      if (i + 1 < rows.size()) ui.rect({v.x + 4, yy + 17, 1, h - 14}, Ink(LINE, 0.5f));
      for (size_t k = 0; k < rows[i].size(); k++) ui.text(v.x + 20, yy + 14 + k * 17, rows[i][k], F_SAIRA, 13.5f, Ink(0xeaf2f6));
      ui.text(v.x + 20, yy + 13 + rows[i].size() * 17, ago(n.at), F_SAIRA, 11.5f, Ink(0x6f8794));
    }
    yy += h;
  }
  if (rows.empty()) ui.text(v.x, v.y + 18, "Nothing has happened yet", F_SAIRA, 13.5f, Ink(DIM));
  ui.unclip();
  scrollBar(v, cl.log, all);
  // ---- who is about
  x += cw + gap;
  const bool may = clans.rank() >= OFFICER;
  std::vector<const ClanMan*> l;
  for (auto& m : c.men) if (!m.name.empty() && social.where(m.name) != Social::AWAY) l.push_back(&m);
  caption(x, y, "ONLINE"); ui.text(x + 66, y, std::to_string(l.size() + 1), F_SAIRA_BOLD, 14, Ink(0xffffff));
  Box o{x, y + 13, cw, b.y + b.h - 18 - y - 13 - (may ? 46 : 0)};
  const float rh = 45;
  scrolled(o, cl.on, l.size() * rh);
  for (size_t i = 0; i < l.size(); i++) {
    Box r{o.x, o.y + i * rh - cl.on.at, o.w - 6, rh - 5};
    if (r.y > o.y + o.h || r.y + rh < o.y) continue;
    cell(r);
    const RoomOf* k = roomOf(l[i]->name);
    Ink ink;
    const std::string at = whereIs(l[i]->name, ink);
    const bool in_ = k && k->players() < k->most;
    const float bw = k ? 62 : 0;
    manAt(r.x + 9, r.y + 17, l[i]->name, 13.5f, r.w - 30 - bw); ui.text(r.x + 33, r.y + 32, ui.cut(at, F_SAIRA, 11.5f, r.w - 50 - bw), F_SAIRA, 11.5f, ink);
    if (k && button({r.x + r.w - bw - 6, r.y + 7, bw, 26}, in_ ? "Join" : "Watch", in_ ? S_MAIN : S_PLAIN, 12)) { if (in_) join(l[i]->name); else watch(*k, l[i]->name); ui.unclip(); return; }
  }
  if (l.empty()) { float ly = o.y + 18; for (auto& s : ui.wrap(c.men.size() < 2 ? "You are alone in here so far. Invite somebody below, or wait: players who are looking for a clan will ask to join." : "Nobody else is online right now.", F_SAIRA, 13.5f, o.w - 10)) { ui.text(o.x, ly, s, F_SAIRA, 13.5f, Ink(DIM)); ly += 18; } }
  ui.unclip();
  scrollBar(o, cl.on, l.size() * rh);
  if (!may) return;
  const float iy = b.y + b.h - 18 - 34;
  const bool enter = typed({x, iy, cw - 88, 34}, cl.guest, cl.guestF, 18, "Invite somebody by name");
  if ((button({x + cw - 82, iy, 82, 34}, "Invite", S_MAIN, 13, !cl.guest.empty()) || enter) && !cl.guest.empty()) {
    std::string is;
    for (auto& n : people.names) if (upper(n) == upper(cl.guest)) is = n;
    note = is.empty() ? "Nobody here is called " + cl.guest : clans.invite(is); noteT = 0;
    if (!is.empty()) cl.guest.clear();
  }
}

// ---------------------------------------------------------------- who is in it, and who would like to be
void Lobby::clanMen(Box b, const Clan& c) {
  const float lw = 780, x = b.x + 18, y = b.y + 16;
  const bool may = clans.rank() >= OFFICER;
  const float C[5] = {14, 262, 372, 486, 600};
  static const char* const H[5] = {"Player", "Rank", "This week", "In all", "Last seen"};
  ui.rect({x, y, lw, 24}, Ink(0x04080c, 0.9f));
  for (int i = 0; i < 5; i++) ui.text(x + C[i], y + 16.5f, H[i], F_SAIRA, 12.5f, Ink(BRIGHT));
  Box v{x, y + 24, lw, b.h - 56};
  const float rh = 38, ah = 44, all = (may ? clans.asks.size() * ah : 0) + c.men.size() * rh;
  scrolled(v, cl.men, all);
  float ry = v.y - cl.men.at;
  if (may) for (size_t i = 0; i < clans.asks.size(); i++) {
    const std::string n = clans.asks[i].name;
    Box r{v.x, ry, v.w - 6, ah - 3};
    ry += ah;
    ui.panel(r, {Ink(0x33290f, 0.95f), Ink(0x231c0a, 0.95f), 0, 1, Ink(0x9a7a2a, 0.7f)});
    const Soul s = people.soul(n);
    char kd[24];
    std::snprintf(kd, sizeof kd, "K/D %.2f", s.kills / (float)std::max(1, s.deaths));
    manAt(r.x + 12, r.y + 26, n, 14, 230);
    ui.text(r.x + 262, r.y + 26, "wants to join", F_SAIRA, 13, Ink(0xffd97a)); ui.text(r.x + 372, r.y + 26, "Level " + std::to_string(people.level(n)), F_SAIRA, 13, Ink(0xe9dfc4)); ui.text(r.x + 458, r.y + 26, kd, F_SAIRA, 13, Ink(0xe9dfc4));
    if (button({r.x + r.w - 184, r.y + 7, 86, 27}, "Accept", S_GOLD, 12.5f)) { clans.answer(n, true); break; }
    if (button({r.x + r.w - 92, r.y + 7, 86, 27}, "Decline", S_RED, 12.5f)) { clans.answer(n, false); break; }
  }
  if (cl.man != "" && !c.man(cl.man)) cl.man.clear();
  for (size_t i = 0; i < c.men.size(); i++) {
    const ClanMan& m = c.men[i];
    Box r{v.x, ry, v.w - 6, rh};
    ry += rh;
    if (r.y > v.y + v.h || r.y + rh < v.y) continue;
    const bool on = cl.man == m.name, hot = ui.hot(r);
    ui.rect(r, Ink(i & 1 ? 0x0c1822 : 0x122230, 0.8f));
    if (on || hot) ui.shade(r, Ink(0x1f5a80, on ? 0.9f : 0.5f), Ink(0x1f5a80, 0.10f));
    if (on) ui.rect({r.x, r.y, 3, r.h}, Ink(BRIGHT));
    const float ty = r.y + 24.5f;
    const std::string n = m.name.empty() ? profile.name : m.name;
    const u32 xp = m.name.empty() ? profile.xp : people.xpOf(m.name);
    Hud::rank(r.x + 14, r.y + 8, 18, levelAt(xp).level, 1, dashesOf(xp));
    ui.text(r.x + 41, ty, ui.cut(n, F_SAIRA_BOLD, 14, 205), F_SAIRA_BOLD, 14, m.name.empty() ? Ink(0x9fe8ff) : Ink(0xffffff));
    ui.text(r.x + C[1], ty, CLAN_RANKS[m.rank], F_SAIRA_BOLD, 13, rankInk(m.rank));
    ui.text(r.x + C[2], ty, much(m.week) + " XP", F_SAIRA, 13, Ink(0xd6e3ea)); ui.text(r.x + C[3], ty, much(m.gave) + " XP", F_SAIRA, 13, Ink(0xd6e3ea));
    Ink ink(0x35d84a);
    std::string at = "Online";
    if (!m.name.empty()) { const int w = social.where(m.name); if (w == Social::AWAY) at = ago(m.seen), ink = Ink(0x8ea6b4); else if (w == Social::IN_LOBBY) at = "In the lobby", ink = Ink(BRIGHT); else at = whereIs(m.name, ink); }
    ui.text(r.x + C[4], ty, ui.cut(at, F_SAIRA, 13, r.w - C[4] - 10), F_SAIRA, 13, ink);
    if (clicked(r)) cl.man = m.name, cl.sure = 0;
  }
  ui.unclip();
  scrollBar(v, cl.men, all);
  // ---- the one who is picked
  const ClanMan* m = c.man(cl.man);
  if (!m) m = c.man("");
  if (!m) return;
  const bool us = m->name.empty();
  Box p{x + lw + 18, y, b.x + b.w - 18 - (x + lw + 18), b.h - 32};
  cell(p);
  const Looks f = us ? Looks{profile.pic, profile.border, profile.card} : looksOf(m->name);
  const std::string n = us ? profile.name : m->name;
  const u32 xp = us ? profile.xp : people.xpOf(m->name);
  Box top{p.x + 1, p.y + 1, p.w - 2, 92};
  sweep(top, ("strip-" + std::to_string(clampv(f.card, 0, 9))).c_str()); ui.shade(top, Ink(0x050a10, 0.92f), Ink(0x050a10, 0.25f));
  Box pic{p.x + 14, p.y + 13, 68, 68};
  ui.pic(pic, "pic-" + std::to_string(clampv(f.pic, 0, 11))); ui.pic(pic, "border-" + std::to_string(clampv(f.border, 0, 9)));
  ui.text(p.x + 96, p.y + 40, ui.cut(n, F_SAIRA_BOLD, 18, p.w - 108), F_SAIRA_BOLD, 18, Ink(0xffffff), LEFT_, 0, 1.3f);
  ui.text(p.x + 96, p.y + 61, CLAN_RANKS[m->rank], F_SAIRA_BOLD, 14, rankInk(m->rank), LEFT_, 0, 1.2f); ui.text(p.x + 96, p.y + 79, "Level " + std::to_string(levelAt(xp).level), F_SAIRA, 13, Ink(0xdbe7ee), LEFT_, 0, 1.2f);
  char kd[16];
  const Soul s = us ? Soul{profile.xp, profile.st.kills, profile.st.deaths, profile.st.wins} : people.soul(m->name);
  std::snprintf(kd, sizeof kd, "%.2f", s.kills / (float)std::max(1, s.deaths));
  float py = p.y + 120;
  for (auto& [k, t_] : std::initializer_list<std::pair<const char*, std::string>>{{"In the clan since", dayOf(m->since, "%d %b %Y")}, {"Earned for the clan", much(m->gave) + " XP"}, {"This week", much(m->week) + " XP"}, {"K/D", kd}, {"Matches won", thousands(s.wins)}}) {
    ui.text(p.x + 16, py, k, F_SAIRA, 13, Ink(DIM)); ui.text(p.x + p.w - 16, py, t_, F_SAIRA_BOLD, 13.5f, Ink(0xffffff), RIGHT_);
    ui.rect({p.x + 16, py + 8, p.w - 32, 0.8f}, Ink(LINE, 0.4f));
    py += 27;
  }
  if (us) { if (clans.rank() == MASTER && twice({p.x + 16, p.y + p.h - 46, p.w - 32, 32}, "Leave the clan", 1)) clans.leave(); return; }
  const std::string who_ = m->name;
  const bool boss = clans.rank() == MASTER, over = boss || (may && m->rank < clans.rank());
  const float bw = (p.w - 40) / 2;
  float by = p.y + p.h - 46;
  if (over) { if (twice({p.x + 16, by, bw, 32}, "Remove", 2)) { clans.kick(who_); return; } if (boss && twice({p.x + 24 + bw, by, bw, 32}, "Make master", 3)) { clans.hand(who_); return; } by -= 38; }
  if (boss) { if (button({p.x + 16, by, bw, 32}, "Promote", S_PLAIN, 13, m->rank < OFFICER)) { clans.raise(who_, 1); return; } if (button({p.x + 24 + bw, by, bw, 32}, "Demote", S_PLAIN, 13, m->rank > ROOKIE)) { clans.raise(who_, -1); return; } by -= 38; }
  if (button({p.x + 16, by, bw, 32}, "Profile", S_MAIN, 13)) { meet(who_); return; }
  if (button({p.x + 24 + bw, by, bw, 32}, "Message", S_PLAIN, 13)) { up[1] = 1; up[0] = -1; with = who_; talkText.clear(); talkFocus = true; }
}

// ---------------------------------------------------------------- its wars
static void warRow(Box r, const ClanWar& w, bool odd) {
  const bool won = w.us > w.them;
  ui.rect(r, Ink(odd ? 0x0c1822 : 0x122230, 0.8f)); ui.rect({r.x, r.y, 3, r.h - 1}, Ink(won ? GREEN : 0xff7a5c));
  w.em.draw({r.x + 12, r.y + 5, r.h - 10, r.h - 10});
  const float x = r.x + 12 + r.h;
  ui.text(x, r.y + 18, ui.cut(w.name, F_SAIRA_BOLD, 13.5f, r.w - 236), F_SAIRA_BOLD, 13.5f, Ink(0xffffff));
  ui.text(x, r.y + 33, std::string(w.mode == M_BOMB ? "Search and Destroy" : "Team Deathmatch") + "  \xC2\xB7  " + ago(w.at), F_SAIRA, 11.5f, Ink(0x8ea6b4));
  ui.text(r.x + r.w - 74, r.y + 27, std::to_string(w.us) + " : " + std::to_string(w.them), F_SAIRA_BOLD, 15, Ink(won ? 0xbff5dc : 0xffc4b6), RIGHT_);
  ui.text(r.x + r.w - 14, r.y + 27, (w.delta > 0 ? "+" : "") + std::to_string(w.delta), F_SAIRA_BOLD, 14, Ink(w.delta >= 0 ? GREEN : 0xff7a5c), RIGHT_);
}
static void warList(Box v, Scroll& s, const std::deque<ClanWar>& l) {
  const float rh = 45;
  scrolled(v, s, l.size() * rh);
  for (size_t i = 0; i < l.size(); i++) { Box r{v.x, v.y + i * rh - s.at, v.w - 6, rh}; if (r.y < v.y + v.h && r.y + rh > v.y) warRow(r, l[i], i & 1); }
  if (l.empty()) ui.text(v.x, v.y + 18, "No wars yet", F_SAIRA, 13.5f, Ink(DIM));
  ui.unclip();
  scrollBar(v, s, l.size() * rh);
}
void Lobby::clanWars(Box b, const Clan& c) {
  const float lw = 640, x = b.x + 20, y = b.y + 32;
  caption(x, y, "NEXT WAR");
  Box q{x, y + 13, lw, b.h - 63};
  cell(q);
  sweep(q.in(1), mapPic(cl.mode ? "harrow" : "meridian").c_str(), 0.3f, Ink(0.42f, 0.44f, 0.47f)); ui.panel(q.in(1), {Ink(0x060c12, 0.30f), Ink(0x060c12, 0.88f)});
  c.em.draw({q.x + 66, q.y + 18, 118, 118}, c.level());
  ui.text(q.x + 125, q.y + 160, ui.cut(c.name, F_OSWALD, 19, 220), F_OSWALD, 19, Ink(0xffffff), MID_, 0.01f, 1.2f); ui.text(q.x + 125, q.y + 178, "Rating " + thousands(c.rating), F_SAIRA, 13, Ink(0xffd97a), MID_, 0, 1.2f);
  ui.text(q.x + q.w / 2, q.y + 94, "VS", F_OSWALD, 40, Ink(0xffffff, 0.9f), MID_, 0.04f, 1.6f);
  ui.panel({q.x + q.w - 184, q.y + 18, 118, 118}, {Ink(0x0a1119, 0.7f), Ink(0x0a1119, 0.7f), 59, 1.4f, Ink(0x5d8aa3, 0.7f)}); ui.text(q.x + q.w - 125, q.y + 96, "?", F_OSWALD, 54, Ink(0x9fc0d2), MID_, 0, 1);
  ui.text(q.x + q.w - 125, q.y + 160, "A clan near your rating", F_SAIRA_BOLD, 14, Ink(0xd6e3ea), MID_, 0, 1.2f);
  int about = 1;
  for (auto& m : c.men) about += !m.name.empty() && social.where(m.name) != Social::AWAY;
  ui.text(q.x + q.w / 2, q.y + 218, about >= 8 ? "8 against 8. The best eight of you who are online go in" : "8 against 8. " + std::to_string(about) + (about == 1 ? " of you is" : " of you are") + " online, hired players fill the rest", F_SAIRA, 14, Ink(0xe6eff4), MID_, 0, 1.2f);
  choice({q.x + q.w / 2 - 170, q.y + 232, 340, 34}, {"Search and Destroy", "Team Deathmatch"}, cl.mode);
  if (button({q.x + q.w / 2 - 130, q.y + q.h - 64, 260, 46}, "FIND A WAR", S_GOLD, 21)) seekWar(-1);
  // ---- those that were
  const float rx = x + lw + 26, rw = b.x + b.w - 20 - rx;
  caption(rx, y, "LAST WARS");
  if (c.row > 1 || c.row < -1) ui.text(rx + rw, y, std::to_string(std::abs(c.row)) + (c.row > 0 ? " won" : " lost") + " in a row", F_SAIRA_BOLD, 13, Ink(c.row > 0 ? GREEN : 0xff7a5c), RIGHT_);
  warList({rx, y + 13, rw, b.h - 63}, cl.wars, c.wars);
}
// on the way into one: who is found, who goes in
void Lobby::seekWar(int foe) {
  if (cl.seekT >= 0 || !clans.mine()) return;
  cl.seekT = 0; cl.foe = foe; cl.found = -1; cl.need = foe >= 0 ? rng.f(1.8f, 3.6f) : rng.f(2.4f, 5.0f); cl.us.clear(); cl.them.clear();
  page = CLAN; cl.see = -1; cl.making = false;
  logf("clan: looking for a war near %d", clans.mine()->rating);
}
void Lobby::seekRanked(float dt) {
  if (cl.seekT < 0 || play.show != Play::NONE) return;
  if (!clans.mine()) { cl.seekT = -1; return; }
  const float was = cl.seekT;
  cl.seekT += dt;
  if (cl.found < 0) {
    if (cl.seekT < cl.need) return;
    if (cl.foe >= 0 && !clans.takes(cl.foe, rng)) { const Clan* o = clans.get(cl.foe); note = (o ? o->name : std::string("They")) + " cannot fight right now"; noteT = 0; cl.seekT = -1; return; }
    const int f = cl.foe >= 0 ? cl.foe : clans.foe(rng);
    if (!clans.get(f)) { cl.seekT = -1; return; }
    cl.found = f; cl.seekT = 0;
    cl.us = clans.side(clans.ours, 7, rng); cl.them = clans.side(f, 8, rng);
    sound.here("go", {.vol = 0.5f, .echo = 0, .bus = BUS_SCREEN});
    return;
  }
  if ((int)was != (int)cl.seekT && cl.seekT > 1) sound.here("ui_hover", {.vol = 0.6f, .echo = 0, .bus = BUS_SCREEN});
  if (cl.seekT < 6) return;
  // ---- in
  RoomOf r;
  std::vector<std::string> can;
  for (auto& m : MAPS) if (app.maps && app.maps->get(std::string(m.id) + ".map")) for (int q : m.modes) if (q == (cl.mode ? M_TDM : M_BOMB)) can.push_back(m.id);
  if (can.empty()) { cl.seekT = -1; return; }
  r.map = can[(size_t)rng.i(0, (int)can.size() - 1)]; r.mode = cl.mode ? M_TDM : M_BOMB; r.most = 16; r.fresh = true; r.side = rng.i(0, 1);
  for (auto& n : cl.us) r.who.push_back({n, r.side}), social.kick(n);
  for (auto& n : cl.them) r.who.push_back({n, r.side ^ 1}), social.kick(n);
  const Clan &a = *clans.mine(), &o = *clans.get(cl.found);
  in = -1;
  play.start((Mode)r.mode, r.map, 16, clampv(0.52f + (o.rating - a.rating) / 900.0f, 0.34f, 0.86f), &r);
  play.ranked = true; play.foe = cl.found;
  cl.seekT = -1;
  logf("clan: war against %s [%s] on %s", o.name.c_str(), o.tag.c_str(), r.map.c_str());
}
void Lobby::clanWarOn(Box b) {
  const Clan* a = clans.mine();
  const Clan* o = clans.get(cl.found);
  if (!a) { cl.seekT = -1; return; }
  plate(b, 0.95f);
  sweep(b.in(1), mapPic(cl.mode ? "harrow" : "meridian").c_str(), 0.3f, Ink(0.36f, 0.38f, 0.41f)); ui.panel(b.in(1), {Ink(0x060c12, 0.55f), Ink(0x060c12, 0.86f)});
  const float X = b.x + b.w / 2;
  const std::string head = o ? "WAR AGAINST " + upper(o->name) : cl.foe >= 0 && clans.get(cl.foe) ? "ASKING " + upper(clans.get(cl.foe)->name) : "LOOKING FOR A CLAN";
  ui.text(X, b.y + 52, head, F_OSWALD, 30, Ink(0xffffff), MID_, 0.03f, 1.5f);
  ui.text(X, b.y + 78, std::string(cl.mode ? "Team Deathmatch" : "Search and Destroy") + ", 8 against 8", F_SAIRA, 15, Ink(0xc6d5df), MID_, 0, 1.2f);
  const float in_ = o ? smooth(0, 0.5f, cl.seekT) : 0;
  for (int s = 0; s < 2; s++) {
    const Clan* c = s ? o : a;
    const float cx = s ? b.x + b.w * 0.76f : b.x + b.w * 0.24f;
    if (c) {
      const float z = s ? 1 + 0.25f * (1 - in_) : 1, al = s ? in_ : 1;
      c->em.draw({cx - 75 * z, b.y + 108 + 75 - 75 * z, 150 * z, 150 * z}, c->level(), al);
      ui.text(cx, b.y + 290, c->name, F_OSWALD, 24, Ink(0xffffff, al), MID_, 0.01f, 1.4f);
      ui.text(cx, b.y + 312, "Rating " + thousands(c->rating) + "    Level " + std::to_string(c->level()), F_SAIRA, 13.5f, Ink(0xffd97a, al), MID_, 0, 1.2f);
    } else {
      // (one emblem after the other goes by)
      const int k = (int)(cl.seekT * 9);
      const auto& l = clans.ladder();
      if (!l.empty()) if (const Clan* q = clans.get(cl.foe >= 0 ? cl.foe : l[(size_t)(hashU32((u32)k) % l.size())])) q->em.draw({cx - 75, b.y + 108, 150, 150}, q->level(), 0.55f);
      ui.text(cx, b.y + 290, std::string("Searching").append((size_t)(1 + (int)(cl.seekT * 3) % 3), '.'), F_SAIRA_BOLD, 16, Ink(0xd6e3ea), MID_, 0, 1.2f);
    }
    if (!o) continue;
    // who goes in for them
    const auto& l = s ? cl.them : cl.us;
    const float w = 226, x0 = cx - w - 5;
    for (size_t i = 0; i < 8; i++) {
      const float a_ = sat((cl.seekT - 0.35f - i * 0.09f) * 5);
      if (a_ <= 0 || i >= l.size() + (s ? 0 : 1)) continue;
      const std::string n = s ? l[i] : i ? l[i - 1] : std::string();
      const std::string name = n.empty() ? profile.name : n;
      Box r{x0 + (i & 1) * (w + 10), b.y + 334 + (float)(i >> 1) * 36, w, 31};
      ui.panel(r, {Ink(0x142534, 0.88f * a_), Ink(0x0c1720, 0.88f * a_), 0, 1, Ink(n.empty() ? CYAN : LINE, (n.empty() ? 0.9f : 0.5f) * a_)});
      const u32 xp = n.empty() ? profile.xp : people.xpOf(n);
      Hud::rank(r.x + 9, r.y + 5, 17, levelAt(xp).level, a_, dashesOf(xp));
      ui.text(r.x + 34, r.y + 20.5f, ui.cut(name, F_SAIRA_BOLD, 13.5f, 128), F_SAIRA_BOLD, 13.5f, Ink(n.empty() ? 0x9fe8ff : 0xffffff, a_));
      if (!n.empty() && clans.of(n) != c->id) ui.text(r.x + r.w - 10, r.y + 20, "Hired", F_SAIRA, 11.5f, Ink(DIM, a_), RIGHT_);
    }
  }
  if (o) { ui.text(X, b.y + 200, std::to_string(std::max(1, (int)std::ceil(6 - cl.seekT))), F_OSWALD, 66, Ink(0xffc542), MID_, 0, 2); ui.text(X, b.y + 226, "Match starts", F_SAIRA_BOLD, 14, Ink(0xffffff), MID_, 0.02f, 1.2f); }
  else { ui.ring(X, b.y + 183, 30, 4, Ink(0xffffff, 0.16f)); ui.ring(X, b.y + 183, 30, 4, Ink(CYAN), std::fmod(cl.seekT * 4, TAU) - PI, std::fmod(cl.seekT * 4, TAU) - PI + 1.5f); }
  if (!o && button({X - 80, b.y + b.h - 62, 160, 40}, "Cancel", S_PLAIN, 16)) cl.seekT = -1;
}

// ---------------------------------------------------------------- all the clans there are, the best first. joins: with the way into each of them
void Lobby::clanList(Box b, bool joins) {
  const float x = b.x + 18, w = b.w - 36;
  float y = b.y + 14;
  ui.text(x, y + 22, joins ? "Clans, the best first" : "All clans, the best first", F_SAIRA_BOLD, 14, Ink(0xd6e3ea));
  typed({b.x + b.w - 18 - 280, y, 280, 32}, cl.find, cl.findF, 18, "Search by name or tag");
  y += 42;
  const float C[8] = {34, 74, 372, 462, 566, 676, 782, 908};
  static const char* const H[8] = {"No.", "Clan", "Level", "Players", "Won / lost", "Rating", "Joining", ""};
  ui.rect({x, y, w, 24}, Ink(0x04080c, 0.9f));
  for (int i = 0; i < 8; i++) ui.text(x + C[i], y + 16.5f, H[i], F_SAIRA, 12.5f, Ink(BRIGHT), i ? LEFT_ : MID_);
  std::vector<int> l;
  const std::string low = lowered(trimmed(cl.find));
  for (int id : clans.ladder()) if (const Clan* c = clans.get(id)) if (low.empty() || lowered(c->name).find(low) != std::string::npos || lowered(c->tag).find(low) != std::string::npos) l.push_back(id);
  Box v{x, y + 24, w, b.y + b.h - 14 - y - 24};
  const float rh = 46, all = l.size() * rh;
  scrolled(v, cl.list, all);
  for (size_t i = 0; i < l.size(); i++) {
    Box r{v.x, v.y + i * rh - cl.list.at, v.w - 6, rh};
    if (r.y > v.y + v.h || r.y + rh < v.y) continue;
    const Clan& c = *clans.get(l[i]);
    const bool us = c.id == clans.ours, hot = ui.hot(r);
    ui.rect(r, Ink(i & 1 ? 0x0c1822 : 0x122230, 0.8f));
    if (us || hot) ui.shade(r, Ink(0x1f5a80, us ? 0.95f : 0.5f), Ink(0x1f5a80, us ? 0.35f : 0.10f));
    const float ty = r.y + 28.5f;
    const int no = clans.place(c.id);
    ui.text(r.x + C[0], ty, std::to_string(no), F_OSWALD, 16, Ink(no == 1 ? 0xffd23a : no == 2 ? 0xd5dee4 : no == 3 ? 0xd98b4e : 0xb4c8d3), MID_);
    c.em.draw({r.x + C[1] - 4, r.y + 4, 38, 38}, c.level());
    const float gw = ui.text(r.x + C[1] + 45, ty, "[" + c.tag + "]", F_SAIRA_BOLD, 14, Ink(GOLD));
    ui.text(r.x + C[1] + 52 + gw, ty, ui.cut(c.name, F_SAIRA_BOLD, 14.5f, C[2] - C[1] - 66 - gw), F_SAIRA_BOLD, 14.5f, Ink(0xffffff));
    ui.text(r.x + C[2] + 4, ty, std::to_string(c.level()), F_SAIRA_BOLD, 14, Ink(0xe6eff4)); ui.text(r.x + C[3], ty, std::to_string(c.men.size()) + " / " + std::to_string(c.most()), F_SAIRA, 14, Ink(0xd6e3ea));
    ui.text(r.x + C[4], ty, std::to_string(c.wins) + " / " + std::to_string(c.losses), F_SAIRA, 14, Ink(0xd6e3ea)); ui.text(r.x + C[5], ty, thousands(c.rating), F_SAIRA_BOLD, 15, Ink(0xffd97a));
    ui.text(r.x + C[6], ty, entryOf(c), F_SAIRA, 13, Ink(c.entry == 0 ? 0x7fe3a8 : c.entry == 1 ? 0xd6e3ea : 0x8ea6b4)); if (c.entry < 2 && c.from > 1) ui.text(r.x + C[7], ty, "from level " + std::to_string(c.from), F_SAIRA, 12.5f, Ink(profile.level() < c.from ? 0xff9d8c : 0x8ea6b4));
    if (joins) {
      const bool full = (int)c.men.size() >= c.most(), can = c.entry < 2 && !full && profile.level() >= c.from, asked = clans.asked == c.id;
      if (c.entry < 2 && button({r.x + r.w - 116, r.y + 9, 106, 28}, asked ? "Asked" : full ? "Full" : c.entry ? "Ask to join" : "Join", asked ? S_PLAIN : S_MAIN, 12.5f, can)) { if (asked) clans.takeBack(); else clans.apply(c.id); break; }
    } else ui.text(r.x + r.w - 16, ty, "\xE2\x80\xBA", F_SAIRA_BOLD, 18, Ink(hot ? 0xffffff : 0x5d8aa3), RIGHT_);
    if (clicked(r)) { page = CLAN; cl.making = false; if (us) { cl.tab = 0; cl.see = -1; } else cl.see = c.id, cl.men = cl.wars = {}; }
  }
  if (l.empty()) ui.text(v.x + v.w / 2, v.y + 60, "No clan like that", F_SAIRA_BOLD, 15, Ink(DIM), MID_);
  ui.unclip();
  scrollBar(v, cl.list, all);
}
// in none: who would have us, one of our own, all there are
void Lobby::clanNone(Box b) {
  Box h{b.x, b.y, b.w, 92};
  plate(h, 0.95f);
  ui.clip(h.in(1));
  { const auto& l = clans.ladder(); for (size_t i = 0; i < 7 && i < l.size(); i++) if (const Clan* c = clans.get(l[i])) c->em.draw({h.x + h.w - 250 - (float)(i + 1) * 74, h.y + 13, 66, 66}, c->level(), 0.62f - 0.075f * i); }
  ui.unclip();
  ui.text(h.x + 24, h.y + 43, "CLANS", F_OSWALD, 30, Ink(0xffffff), LEFT_, 0.02f, 1.2f);
  ui.text(h.x + 24, h.y + 67, "Join one below, or start your own", F_SAIRA, 14.5f, Ink(0xc6d5df), LEFT_, 0, 1);
  const bool can = profile.level() >= Clans::FROM && profile.dinar() >= Clans::PRICE;
  if (button({h.x + h.w - 236, h.y + 16, 216, 40}, "START A CLAN", S_GOLD, 18, can)) { cl.making = true; cl.draft = Emblem::some(rng); cl.name.clear(); cl.tag.clear(); cl.motto.clear(); cl.nameF = true; return; }
  ui.text(h.x + h.w - 128, h.y + 75, thousands(Clans::PRICE) + " Dinar, from level " + std::to_string(Clans::FROM), F_SAIRA, 12.5f, Ink(can ? 0xc6d5df : 0xff9d8c), MID_, 0, 1);
  float y = h.y + h.h + 10;
  if (!clans.offers.empty()) {
    const size_t n = std::min<size_t>(3, clans.offers.size());
    const float w = (b.w - 20) / 3;
    for (size_t i = 0; i < n; i++) if (const Clan* c = clans.get(clans.offers[i].clan)) {
      Box q{b.x + i * (w + 10), y, w, 66};
      ui.panel(q, {Ink(0x33290f, 0.97f), Ink(0x1c160a, 0.97f), 0, 1.2f, Ink(0xb8923a, 0.9f)});
      c->em.draw({q.x + 9, q.y + 8, 50, 50}, c->level());
      ui.text(q.x + 70, q.y + 27, ui.cut("[" + c->tag + "] " + c->name, F_SAIRA_BOLD, 14, w - 230), F_SAIRA_BOLD, 14, Ink(0xffffff)); ui.text(q.x + 70, q.y + 46, ui.cut(clans.offers[i].by + " invites you", F_SAIRA, 12.5f, w - 230), F_SAIRA, 12.5f, Ink(0xffd97a));
      if (button({q.x + q.w - 156, q.y + 19, 72, 28}, "Join", S_GOLD, 13)) { clans.offer(i, true); return; }
      if (button({q.x + q.w - 80, q.y + 19, 70, 28}, "No", S_PLAIN, 13)) { clans.offer(i, false); return; }
    }
    y += 76;
  }
  Box t{b.x, y, b.w, b.y + b.h - y};
  plate(t, 0.95f);
  clanList(t, true);
}
// one of the others, looked at
void Lobby::clanOther(Box b) {
  const Clan& c = *clans.get(cl.see);
  bool back = button({b.x, b.y, 96, 32}, "Back", S_PLAIN, 13, true, "ico-arrowLeft");
  if (who.empty()) for (int k : ui.keys) back |= k == VK_ESCAPE;
  const bool full = (int)c.men.size() >= c.most(), asked = clans.asked == c.id;
  if (clans.ours < 0) { if (c.entry < 2 && button({b.x + b.w - 180, b.y, 180, 32}, asked ? "Asked. Take it back" : full ? "Full" : profile.level() < c.from ? "From level " + std::to_string(c.from) : c.entry ? "Ask to join" : "Join", asked ? S_PLAIN : S_MAIN, 14, asked || (!full && profile.level() >= c.from))) { if (asked) clans.takeBack(); else clans.apply(c.id); } }
  else if (button({b.x + b.w - 180, b.y, 180, 32}, "Challenge to a war", S_GOLD, 14)) { seekWar(c.id); return; }
  if (back) { cl.see = -1; return; }
  clanHead({b.x, b.y + 40, b.w, 116}, c);
  Box p{b.x, b.y + 166, b.w, b.h - 166};
  plate(p, 0.95f);
  const float gap = 26, cw = (p.w - 40 - 2 * gap) / 3, y = p.y + 32;
  float x = p.x + 20;
  caption(x, y, "PLAYERS");
  Box v{x, y + 13, cw * 1.18f, p.h - 63};
  const float rh = 34;
  scrolled(v, cl.men, c.men.size() * rh);
  for (size_t i = 0; i < c.men.size(); i++) {
    Box r{v.x, v.y + i * rh - cl.men.at, v.w - 6, rh};
    if (r.y > v.y + v.h || r.y + rh < v.y) continue;
    ui.rect(r, Ink(i & 1 ? 0x0c1822 : 0x122230, 0.8f));
    manAt(r.x + 10, r.y + 22, c.men[i].name, 13.5f, 200);
    ui.text(r.x + r.w - 118, r.y + 22, CLAN_RANKS[c.men[i].rank], F_SAIRA, 13, rankInk(c.men[i].rank));
    const int w = social.where(c.men[i].name);
    ui.text(r.x + r.w - 12, r.y + 22, w == Social::AWAY ? "Away" : "Online", F_SAIRA, 12.5f, Ink(w == Social::AWAY ? 0x6f8794 : 0x35d84a), RIGHT_);
  }
  ui.unclip();
  scrollBar(v, cl.men, c.men.size() * rh);
  x += v.w + gap;
  const float mw = cw * 0.72f;
  caption(x, y, "ABOUT");
  float yy = y + 40;
  double top = 0; std::string best = "Nobody yet";
  for (auto& m : c.men) if (m.week > top) top = m.week, best = m.name;
  for (auto& [k, t_] : std::initializer_list<std::pair<const char*, std::string>>{{"Founded", dayOf(c.born, "%d %b %Y")}, {"Master", c.master()}, {"Joining", entryOf(c)}, {"From level", std::to_string(c.from)}, {"Best this week", best}}) {
    ui.text(x, yy, k, F_SAIRA, 13, Ink(DIM)); ui.text(x + mw, yy, ui.cut(t_, F_SAIRA_BOLD, 13.5f, mw - 90), F_SAIRA_BOLD, 13.5f, Ink(0xffffff), RIGHT_); ui.rect({x, yy + 9, mw, 0.8f}, Ink(LINE, 0.4f));
    yy += 30;
  }
  x += mw + gap;
  caption(x, y, "LAST WARS");
  warList({x, y + 13, p.x + p.w - 20 - x, p.h - 63}, cl.wars, c.wars);
}

// ---------------------------------------------------------------- what is said among us
void Lobby::clanTalk(Box b, const Clan& c) {
  clans.read();
  const float lw = 800;
  Box v{b.x + 20, b.y + 16, lw, b.h - 32 - 44};
  const float SZ = 14, RH = 20;
  std::vector<std::vector<std::string>> rows;
  float all = 6;
  for (auto& s : clans.talk) { const std::string n = s.who.empty() ? profile.name : s.who; rows.push_back(ui.wrap(s.text, F_SAIRA, SZ, v.w - 150 - ui.width(n, F_SAIRA_BOLD, SZ))); all += std::max<size_t>(1, rows.back().size()) * RH + 7; }
  if (cl.talkN != clans.talk.size()) { if (cl.talkN == 0 || cl.said.to > all - v.h - 120) cl.said.to = 1e9f; cl.talkN = clans.talk.size(); }
  scrolled(v, cl.said, all);
  float y = v.y + 4 - cl.said.at + std::max(0.0f, v.h - all);
  for (size_t i = 0; i < rows.size(); i++) {
    const auto& s = clans.talk[i];
    const float h = std::max<size_t>(1, rows[i].size()) * RH + 7;
    if (y + h > v.y - 6 && y < v.y + v.h + 6) {
      const bool us = s.who.empty();
      if (us) ui.rect({v.x - 4, y - 1, v.w - 6, h - 1}, Ink(0x2f7ba6, 0.22f));
      const float nw = manAt(v.x + 4, y + 15.5f, s.who, SZ, 230);
      for (size_t k = 0; k < rows[i].size(); k++) ui.text(v.x + nw + 15, y + 15.5f + k * RH, rows[i][k], F_SAIRA, SZ, Ink(0xe6eff4));
      ui.text(v.x + v.w - 18, y + 15, dayOf(s.at, clock_() - s.at > 72000 ? "%d.%m. %H:%M" : "%H:%M"), F_SAIRA, 11.5f, Ink(0x6f8794), RIGHT_);
    }
    y += h;
  }
  if (rows.empty()) ui.text(v.x + v.w / 2, v.y + v.h / 2, c.men.size() < 2 ? "Nobody is here yet to talk to" : "Nothing has been said yet", F_SAIRA, 14, Ink(DIM), MID_);
  ui.unclip();
  scrollBar({v.x, v.y, v.w + 6, v.h}, cl.said, all);
  const bool enter = typed({v.x, b.y + b.h - 50, lw - 92, 36}, cl.say, cl.sayF, 120, "Write to your clan");
  if ((button({v.x + lw - 86, b.y + b.h - 50, 86, 36}, "Send", S_MAIN, 14, !cl.say.empty()) || enter) && !cl.say.empty()) { clans.speak(cl.say); cl.say.clear(); cl.sayF = true; cl.said.to = 1e9f; }
  // ---- who hears it
  const float x = v.x + lw + 28, w = b.x + b.w - 20 - x;
  ui.rect({x - 14, b.y + 16, 1, b.h - 32}, Ink(LINE, 0.5f));
  caption(x, b.y + 32, "ONLINE");
  Box o{x, b.y + 46, w, b.h - 62};
  std::vector<const ClanMan*> l;
  for (auto& m : c.men) if (m.name.empty() || social.where(m.name) != Social::AWAY) l.push_back(&m);
  scrolled(o, cl.on, l.size() * 32.0f);
  for (size_t i = 0; i < l.size(); i++) { const float ry = o.y + i * 32 - cl.on.at; if (ry > o.y + o.h || ry + 32 < o.y) continue; manAt(o.x + 2, ry + 20, l[i]->name, 13.5f, w - 90); ui.text(o.x + w - 10, ry + 20, CLAN_RANKS[l[i]->rank], F_SAIRA, 12, rankInk(l[i]->rank), RIGHT_); }
  ui.unclip();
  scrollBar(o, cl.on, l.size() * 32.0f);
}

// ---------------------------------------------------------------- one is founded, or gets another emblem and other rules
void Lobby::clanMake(Box b) {
  const Clan* c = clans.mine();
  const bool anew = !c;
  plate(b, 0.95f);
  ui.text(b.x + 24, b.y + 38, anew ? "START A CLAN" : "CLAN SETTINGS", F_OSWALD, 24, Ink(0xffffff), LEFT_, 0.02f);
  bool out = button({b.x + b.w - 116, b.y + 14, 96, 32}, "Back", S_PLAIN, 13, true, "ico-arrowLeft");
  if (who.empty()) for (int k : ui.keys) out |= k == VK_ESCAPE;
  if (out) { cl.making = false; return; }
  Emblem& e = cl.draft;
  // ---- what it looks like, large
  const float lx = b.x + 24, lw = 266, y0 = b.y + 58;
  Box p{lx, y0, lw, 204};
  ui.panel(p, {Ink(0x18303f, 0.9f), Ink(0x0a141c, 0.9f), 0, 1, Ink(LINE, 0.6f)});
  e.draw({p.x + 43, p.y + 11, 180, 180}, c ? c->level() : 1);
  if (iconButton({p.x + p.w - 38, p.y + 8, 30, 30}, "ico-dice", false, 7)) { const Emblem was = e; for (int i = 0; i < 5 && e == was; i++) e = Emblem::some(rng); }
  float y = p.y + p.h + 22;
  static const char* const INKS_[3] = {"Colour of the field", "Second colour", "Colour of the symbol"};
  for (int k = 0; k < 3; k++) {
    ui.text(lx, y, INKS_[k], F_SAIRA_BOLD, 12.5f, Ink(DIM));
    const float s = lw / 10;
    for (int i = 0; i < Emblem::INKS; i++) {
      Box q{lx + (i % 10) * s, y + 8 + (i / 10) * s, s - 3, s - 3};
      const bool on = e.ink[k] == i, hot = ui.hot(q);
      ui.panel(q, {Emblem::colour(i), Emblem::colour(i).mixed(Ink(0, 0, 0), 0.12f), 2, on ? 2.4f : 1, on ? Ink(0xffffff) : hot ? Ink(0xbfe8ff) : Ink(0x000000, 0.5f)});
      if (clicked(q)) e.ink[k] = (u8)i;
    }
    y += 84;
  }
  // ---- what it is called, or who may come in
  const float x = b.x + 24 + lw + 32, w = b.x + b.w - 24 - x;
  float ry = y0 + 8;
  auto label = [&](float lx_, const char* t) { ui.text(lx_, ry, t, F_SAIRA_BOLD, 12.5f, Ink(DIM)); };
  if (anew) {
    label(x, "Name"); label(x + 292, "Tag"); label(x + 402, "Motto");
    for (int k : ui.keys) if (k == VK_TAB) { const bool a = cl.nameF, g = cl.tagF; cl.nameF = !a && !g; cl.tagF = a; cl.mottoF = g; }      // (from one to the next)
    typed({x, ry + 9, 280, 36}, cl.name, cl.nameF, 18, "What it is called"); typed({x + 292, ry + 9, 98, 36}, cl.tag, cl.tagF, 4, "2 to 4"); typed({x + 402, ry + 9, w - 402, 36}, cl.motto, cl.mottoF, 48, "One line about you");
    std::string g;
    for (char q : cl.tag) if (std::isalnum((u8)q) && g.size() < 4) g += (char)std::toupper((u8)q);
    cl.tag = g;
  } else {
    label(x, "Who may join"); label(x + 372, "From level"); label(x + 560, "Motto");
    choice({x, ry + 9, 354, 36}, {"Everybody", "On request", "By invitation"}, cl.entry);
    ui.panel({x + 372, ry + 9, 170, 36}, {Ink(0x0a141d, 0.9f), Ink(0x0a141d, 0.9f), 0, 1, Ink(LINE)});
    if (button({x + 374, ry + 11, 34, 32}, "-", S_FLAT, 16, cl.from > 1)) cl.from = std::max(1, cl.from - (cl.from > 10 ? 5 : 1));
    if (button({x + 506, ry + 11, 34, 32}, "+", S_FLAT, 16, cl.from < 60)) cl.from = std::min(60, cl.from + (cl.from >= 10 ? 5 : 1));
    ui.textIn({x + 408, ry + 9, 98, 36}, std::to_string(cl.from), F_SAIRA_BOLD, 16, Ink(0xffffff));
    typed({x + 560, ry + 9, w - 560, 36}, cl.motto, cl.mottoF, 48, "One line about you");
  }
  ry += 74;
  auto one = [&](Box q, const Emblem& t, bool bare, bool on, auto&& take) {
    const bool hot = ui.hot(q);
    ui.panel(q, {Ink(on ? 0x24597b : hot ? 0x1b3547 : 0x101d28, 0.95f), Ink(on ? 0x1a4560 : hot ? 0x162c3c : 0x0b151e, 0.95f), 0, on ? 1.6f : 1, Ink(on ? BRIGHT : LINE, on ? 1 : 0.45f)});
    if (bare) ui.badge(q.in(5), 8, 0, t.sign, {}, {}, Ink(on ? 0xffffff : hot ? 0xe6f4ff : 0xc4d5de), 0); else ui.badge(q.in(4), t.field, t.cut, -1, Emblem::colour(t.ink[0]), Emblem::colour(t.ink[1]), {}, 0);
    if (clicked(q)) take();
  };
  const float s = 47;
  label(x, "Shape"); label(x + 4 * s + 26, "Pattern");
  for (int i = 0; i < Emblem::FIELDS; i++) { Emblem t = e; t.field = (u8)i; one({x + (i % 4) * s, ry + 9 + (float)(i / 4) * s, s - 4, s - 4}, t, false, e.field == i, [&] { e.field = (u8)i; }); }
  for (int i = 0; i < Emblem::CUTS; i++) { Emblem t = e; t.cut = (u8)i; one({x + 4 * s + 26 + (i % 8) * s, ry + 9 + (float)(i / 8) * s, s - 4, s - 4}, t, false, e.cut == i, [&] { e.cut = (u8)i; }); }
  // (as it will stand beside our name)
  {
    const float sx = x + 12 * s + 52, sw = x + w - sx;
    label(sx, "In a match");
    Box q{sx, ry + 9, sw, 2 * s - 4};
    ui.panel(q, {Ink(0x0a2c36, 0.95f), Ink(0x0a2c36, 0.95f), 0, 1, Ink(LINE, 0.45f)});
    e.draw({q.x + 14, q.y + 18, 54, 54}, c ? c->level() : 1);
    const std::string g = "[" + (anew ? cl.tag.empty() ? "TAG" : cl.tag : c->tag) + "]";
    Hud::rank(q.x + 82, q.y + 34, 19, profile.level(), 1, dashesOf(profile.xp));
    const float gw = ui.text(q.x + 109, q.y + 49, g, F_SAIRA_BOLD, 14, Ink(GOLD));
    ui.text(q.x + 114 + gw, q.y + 49, ui.cut(profile.name, F_SAIRA_BOLD, 14, sw - 126 - gw), F_SAIRA_BOLD, 14, Ink(0xffffff));
  }
  ry += 2 * s + 30;
  label(x, "Symbol"); ui.text(x + w, ry, "Symbols: game-icons.net by Lorc, Delapouite and others, CC BY 3.0", F_SAIRA, 10.5f, Ink(0x5f7a8a), RIGHT_);
  Box v{x, ry + 9, w, b.y + b.h - 64 - ry - 9};
  const int per = 17;
  const float cw = (w - 8) / per, all = std::ceil(ui.signs / (float)per) * cw;
  scrolled(v, cl.signs, all);
  for (int i = 0; i < ui.signs; i++) { Box q{v.x + (i % per) * cw, v.y + (float)(i / per) * cw - cl.signs.at, cw - 4, cw - 4}; if (q.y > v.y + v.h || q.y + cw < v.y) continue; Emblem t = e; t.sign = (u8)i; one(q, t, true, e.sign == i, [&] { e.sign = (u8)i; }); }
  ui.unclip();
  scrollBar(v, cl.signs, all);
  // ---- and that is it
  const float by = b.y + b.h - 52;
  if (anew) {
    const std::string name = trimmed(cl.name), bad = clans.why(name, cl.tag, true);
    if (!bad.empty() && (!name.empty() || !cl.tag.empty())) ui.text(b.x + b.w - 300, by + 24, bad, F_SAIRA, 14, Ink(0xff9d8c), RIGHT_);
    if (button({b.x + b.w - 284, by, 260, 38}, "START   " + thousands(Clans::PRICE) + " Dinar", S_GOLD, 18, bad.empty()) && clans.found(name, cl.tag, trimmed(cl.motto), e)) { cl.making = false; cl.tab = 0; note = "[" + cl.tag + "] " + name + " is yours"; noteT = 0; sound.here("ui_buy", {.vol = 0.6f, .echo = 0, .bus = BUS_SCREEN}); }
  } else {
    if (button({b.x + b.w - 224, by, 200, 38}, "SAVE", S_GOLD, 18)) { clans.change(trimmed(cl.motto), e, cl.entry, cl.from); cl.making = false; note = "Saved"; noteT = 0; }
    if (twice({x, by + 3, 170, 32}, "Disband the clan", 4)) { clans.disband(); cl.making = false; }
  }
}

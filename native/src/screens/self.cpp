// Oneself: who one is, along the top; under it what one has done in all, and every match there was.
#include "lobby.h"
#include "../game/app.h"
#include "../game/career.h"
#include "../game/gallery.h"
using namespace look;

static std::string two(double v) { char b[24]; std::snprintf(b, sizeof b, "%.2f", v); return b; }
static std::string one(double v) { char b[24]; std::snprintf(b, sizeof b, "%.1f", v); return b; }
static std::string share(double a, double of) { return of > 0 ? one(100 * a / of) + "%" : "-"; }
static std::string lasted(double s) { const int m = (int)(s / 60), h = m / 60; return h ? std::to_string(h) + " h " + std::to_string(m % 60) + " min" : m ? std::to_string(m) + " min" : std::to_string((int)s) + " s"; }
static std::string gunName(int item) { if (!item) return "Falling debris"; if (item == guns.grenade) return "Frag grenade"; const GunDef* d = guns.of(item); return d ? d->name : "Something else"; }
static const char* modeName(const std::string& id) { for (auto& m : MODES) if (id == m.id) return m.name; return id.c_str(); }
static const char* RESULT[4] = {"Lost", "Won", "Draw", "Left"};
static const char* LETTER[4] = {"L", "W", "D", "-"};
static Ink resultInk(int r) { return Ink(r == MatchRec::WON ? GREEN : r == MatchRec::LOST ? 0xff8a78 : r == MatchRec::DRAWN ? 0xd6e3ea : 0xd9b45a); }
static void figure(Box b, std::string_view k, std::string_view v, float size, Ink c = Ink(0xffffff)) {
  ui.panel(b, {Ink(0x142534, 0.9f), Ink(0x0c1720, 0.9f), 0, 1, Ink(LINE, 0.5f)});
  ui.text(b.x + 12, b.y + (b.h > 70 ? 24 : 19), ui.cut(k, F_SAIRA, 12, b.w - 20), F_SAIRA, 12, Ink(DIM));
  ui.text(b.x + 12, b.y + b.h - (b.h > 70 ? 17 : 12), ui.cut(v, F_SAIRA_BOLD, size, b.w - 20), F_SAIRA_BOLD, size, c);
}
static void weapon(Box b, int item) {
  if (!item) return;
  if (const Tex* t = gallery.weapon(item, profile.partsOf(item), profile.paintOf(item))) { const float k = std::min(b.w / Gallery::GW, b.h / Gallery::GH), w = Gallery::GW * k, h = Gallery::GH * k; ui.tex({b.x + (b.w - w) / 2, b.y + (b.h - h) / 2, w, h}, t->srv); }
  else Hud::gunPic(b, item);
}

void Lobby::self(Box b) {
  const LevelAt l = levelAt(profile.xp);
  // ---- the card others see
  Box c{b.x, b.y, b.w, 104};
  sweep(c, ("strip-" + std::to_string(clampv(profile.card, 0, 9))).c_str(), 0, Ink(0.8f, 0.8f, 0.8f)); ui.shade(c, Ink(0x05090d, 0.88f), Ink(0x05090d, 0.2f)); ui.panel(c, {Ink(0, 0, 0, 0), Ink(0, 0, 0, 0), 0, 1, Ink(LINE)});
  Box q{c.x + 10, c.y + 10, 84, 84};
  ui.pic(q, "pic-" + std::to_string(clampv(profile.pic, 0, 11))); ui.pic(q, "border-" + std::to_string(clampv(profile.border, 0, 9)));
  const float x = c.x + 112;
  { float nx = x; if (const Clan* o = clans.mine()) { nx += ui.text(x, c.y + 38, "[" + o->tag + "]", F_SAIRA_BOLD, 26, Ink(GOLD), LEFT_, 0, 1.4f) + 9; o->em.draw({c.x + c.w - 312, c.y + 9, 86, 86}, o->level()); } ui.text(nx, c.y + 38, profile.name, F_SAIRA_BOLD, 26, Ink(0xffffff), LEFT_, 0, 1.4f); }
  Hud::rank(x, c.y + 50, 34, l.level, 1, dashesOf(profile.xp));
  ui.text(x + 46, c.y + 64, rankName(l.level), F_SAIRA_BOLD, 15, Ink(0xffffff), LEFT_, 0, 1.2f);
  ui.text(x + 46, c.y + 81, "Level " + std::to_string(l.level) + "   " + thousands(l.into) + " / " + thousands(l.need) + " XP", F_SAIRA, 13, Ink(0xdbe7ee), LEFT_, 0, 1.2f);
  ui.rect({x + 46, c.y + 88, 300, 4}, Ink(0x22313c)); ui.rect({x + 46, c.y + 88, 300 * l.frac(), 4}, Ink(CYAN));
  if (button({c.x + c.w - 214, c.y + c.h - 44, 200, 32}, "Picture, border, card", S_PLAIN, 13)) { page = STORE; shopTab = 4; shopPick = -1; return; }
  // ---- what there is to see of oneself
  static const char* T[2] = {"OVERVIEW", "MATCHES"};
  const float ty = c.y + c.h + 8;
  for (int i = 0; i < 2; i++) { const bool on = selfTab == i; Box t_{b.x + i * 202.0f, on ? ty : ty + 7, 200, on ? 41.0f : 34.0f}; if (button(t_, T[i], on ? S_TABON : S_TAB, 17)) { if (!on) selfTab = i, selfList = {}; selfAt.clear(); } }
  Box in_{b.x, ty + 41, b.w, b.y + b.h - ty - 41};
  plate(in_, 0.95f);
  if (selfTab == 0) overview(in_); else matches(in_);
}

// ---------------------------------------------------------------- in all
void Lobby::overview(Box b) {
  const auto& s = profile.st;
  const float x = b.x + 20, y = b.y + 16, lw = std::floor((b.w - 64) * 0.57f), gap = 8, tw = (lw - 3 * gap) / 4;
  const std::pair<const char*, std::string> BIG[4] = {{"K/D", two(s.kills / (double)std::max(1, s.deaths))}, {"Win rate", share(s.wins, s.matches)}, {"Headshot kills", share(s.heads, s.kills)}, {"Kills a match", s.matches ? one(s.kills / (double)s.matches) : "-"}};
  for (int i = 0; i < 4; i++) figure({x + i * (tw + gap), y, tw, 80}, BIG[i].first, BIG[i].second, 30);
  const std::pair<const char*, std::string> S[12] = {{"Kills", thousands(s.kills)}, {"Deaths", thousands(s.deaths)}, {"Assists", thousands(s.assists)}, {"Headshots", thousands(s.heads)}, {"Matches", thousands(s.matches)}, {"Won", thousands(s.wins)}, {"Lost", thousands(s.losses)}, {"Best streak", std::to_string(s.best)},
      {"Bombs armed", thousands(s.plants)}, {"Bombs defused", thousands(s.cuts)}, {"Kills a minute", s.secs >= 60 ? two(s.kills / (s.secs / 60)) : "-"}, {"Time played", lasted(s.secs)}};
  for (int i = 0; i < 12; i++) figure({x + (i % 4) * (tw + gap), y + 88 + (i / 4) * 62.0f, tw, 54}, S[i].first, S[i].second, 18);
  // ---- how the last of them went: a press opens it
  const float fy = y + 88 + 3 * 62 + 12;
  ui.text(x, fy + 12, "Last matches", F_SAIRA_BOLD, 13, Ink(BRIGHT));
  if (career.matches.empty()) ui.text(x, fy + 38, "No matches recorded yet. Play one and it will show up here.", F_SAIRA, 13.5f, Ink(DIM));
  const int N = 12;
  const float w = (lw - (N - 1) * 6) / N;
  for (int i = 0; i < N && i < (int)career.matches.size(); i++) {
    const MatchRec& r = career.matches[(size_t)i];
    Box q{x + i * (w + 6), fy + 20, w, 48};
    const bool hot = ui.hot(q);
    const Ink c = resultInk(r.result);
    ui.panel(q, {Ink(hot ? 0x1f5a80 : 0x142534, 0.95f), Ink(hot ? 0x163a54 : 0x0c1720, 0.95f), 0, 1, Ink(LINE, hot ? 1 : 0.5f)}); ui.rect({q.x, q.y, q.w, 2}, c);
    ui.text(q.x + q.w / 2, q.y + 23, LETTER[r.result], F_SAIRA_BOLD, 17, c, MID_); ui.text(q.x + q.w / 2, q.y + 40, std::to_string(r.k) + "/" + std::to_string(r.d), F_SAIRA, 11.5f, Ink(0xc4d5de), MID_);
    if (clicked(q)) { selfTab = 1; selfAt = r.id; selfUse = {}; return; }
  }

  // ---- the weapons, by what was done with them: the one they like best, large, and all the others
  std::vector<std::pair<int, int>> g;
  for (auto& [k, n] : profile.gunKills) if (n > 0) g.push_back({n, k});
  std::sort(g.rbegin(), g.rend());
  const float rx = x + lw + 24, rw = b.x + b.w - 20 - rx;
  if (g.empty()) { ui.text(rx, y + 14, "Weapons", F_OSWALD, 19, Ink(BRIGHT)); ui.text(rx, y + 44, "Nothing yet. Play a match.", F_SAIRA, 14, Ink(DIM)); return; }
  size_t top = 0;
  while (top + 1 < g.size() && !guns.of(g[top].second)) top++;
  {
    const int id = g[top].second;
    Box f{rx, y, rw, 126};
    ui.panel(f, {Ink(0x1f3f55, 0.9f), Ink(0x101f2b, 0.9f), 0, 1, Ink(LINE, 0.6f)});
    weapon({f.x + f.w * 0.42f, f.y + 6, f.w * 0.57f, f.h - 12}, id);
    ui.text(f.x + 14, f.y + 24, "Most used weapon", F_SAIRA, 12, Ink(DIM)); ui.text(f.x + 14, f.y + 53, gunName(id), F_OSWALD, 23, Ink(0xffffff), LEFT_, 0, 1.2f);
    ui.text(f.x + 14, f.y + 77, thousands(g[top].first) + " kills", F_SAIRA_BOLD, 14, Ink(0xffffff), LEFT_, 0, 1); ui.text(f.x + 14, f.y + 95, share(g[top].first, s.kills) + " of all kills", F_SAIRA, 12.5f, Ink(0xc4d5de), LEFT_, 0, 1);
    auto it = career.guns.find(id);
    if (it != career.guns.end() && it->second.shots > 0) ui.text(f.x + 14, f.y + 112, share(it->second.hits, it->second.shots) + " accuracy", F_SAIRA, 12.5f, Ink(0xc4d5de), LEFT_, 0, 1);
  }
  const float ly = y + 136, rh = 42;
  Box v{rx, ly, rw, b.y + b.h - 14 - ly};
  const float all = g.size() * rh;
  scrolled(v, selfGuns, all);
  for (size_t i = 0; i < g.size(); i++) {
    Box r{v.x, v.y + i * rh - selfGuns.at, v.w - 8, rh - 4};
    if (r.y > v.y + v.h || r.y + rh < v.y) continue;
    ui.panel(r, {Ink(0x142534, 0.8f), Ink(0x0c1720, 0.8f)});
    weapon({r.x + 6, r.y + 1, 80, r.h - 2}, g[i].second);
    ui.text(r.x + 96, r.y + 24, ui.cut(gunName(g[i].second), F_SAIRA_BOLD, 13.5f, 116), F_SAIRA_BOLD, 13.5f, Ink(0xffffff));
    const float bx = r.x + 220, bw = std::max(20.0f, r.w - 220 - 92);
    ui.rect({bx, r.y + r.h / 2 - 2, bw, 4}, Ink(0x22313c)); ui.rect({bx, r.y + r.h / 2 - 2, bw * g[i].first / std::max(1, g[0].first), 4}, Ink(CYAN));
    ui.text(r.x + r.w - 12, r.y + 24, thousands(g[i].first) + " kills", F_SAIRA_BOLD, 13, Ink(0xd6e3ea), RIGHT_);
  }
  ui.unclip();
  scrollBar(v, selfGuns, all);
}

// ---------------------------------------------------------------- one after another
void Lobby::matches(Box b) {
  if (!selfAt.empty()) { if (const MatchRec* r = career.of(selfAt)) { oneMatch(b, *r); return; } selfAt.clear(); }
  const float x = b.x + 20, w = b.w - 40;
  float y = b.y + 14;
  if (career.matches.empty()) {
    ui.text(b.x + b.w / 2, b.y + b.h / 2 - 8, "No matches recorded yet", F_OSWALD, 21, Ink(0xffffff), MID_);
    ui.text(b.x + b.w / 2, b.y + b.h / 2 + 16, "Play one and it will show up here. Matches from before this version were not kept.", F_SAIRA, 13.5f, Ink(DIM), MID_);
    return;
  }
  static const char* IDS[5] = {"", "war", "tdm", "ffa", "snd"};
  if (choice({x, y, 470, 28}, {"All", "Conquest", "Team", "Free-for-all", "Search & Destroy"}, selfMode)) selfList = {};
  std::vector<const MatchRec*> l;
  int won = 0, lost = 0, k = 0, d = 0;
  for (auto& r : career.matches) if (!selfMode || r.mode == IDS[clampv(selfMode, 0, 4)]) { l.push_back(&r); won += r.result == MatchRec::WON; lost += r.result == MatchRec::LOST; k += r.k; d += r.d; }
  ui.text(x + w, y + 19, std::to_string(won) + " won   " + std::to_string(lost) + " lost   K/D " + two(k / (double)std::max(1, d)) + "   since " + dayOf(career.since, "%d %b %Y"), F_SAIRA_BOLD, 13, Ink(0xc4d5de), RIGHT_);
  y += 38;
  if (l.empty()) { ui.text(b.x + b.w / 2, b.y + b.h / 2, "None in this mode yet", F_SAIRA_BOLD, 15, Ink(DIM), MID_); return; }

  // ---- K/D over the last of them, the newest to the right
  Box g{x, y, w, 92};
  ui.panel(g, {Ink(0x0a141c, 0.9f), Ink(0x0a141c, 0.9f), 0, 1, Ink(LINE, 0.5f)});
  const int n = std::min(20, (int)l.size());
  float most = 2;
  for (int i = 0; i < n; i++) most = std::max(most, l[(size_t)i]->kd());
  Box p{g.x + 46, g.y + 26, g.w - 66, g.h - 38};
  auto at = [&](float v) { return p.y + p.h * (1 - v / most); };
  ui.text(g.x + 12, g.y + 17, n > 1 ? "K/D, last " + std::to_string(n) + " matches" : "K/D", F_SAIRA, 12, Ink(DIM));
  ui.text(p.x - 8, at(most) + 4, one(most), F_SAIRA, 11, Ink(0x7f98a6), RIGHT_); ui.text(p.x - 8, at(1) + 4, "1.0", F_SAIRA, 11, Ink(0x7f98a6), RIGHT_);
  ui.rect({p.x, at(most), p.w, 0.8f}, Ink(LINE, 0.3f)); ui.rect({p.x, at(1), p.w, 0.8f}, Ink(LINE, 0.7f)); ui.rect({p.x, at(0), p.w, 0.8f}, Ink(LINE, 0.3f));
  auto px = [&](int i) { return n > 1 ? p.x + p.w * (1 - i / (float)(n - 1)) : p.x + p.w / 2; };
  for (int i = 0; i + 1 < n; i++) ui.line(px(i + 1), at(l[(size_t)i + 1]->kd()), px(i), at(l[(size_t)i]->kd()), 1.8f, Ink(CYAN, 0.9f));
  for (int i = 0; i < n; i++) { const float cx = px(i), cy = at(l[(size_t)i]->kd()); ui.panel({cx - 3.5f, cy - 3.5f, 7, 7}, {resultInk(l[(size_t)i]->result), resultInk(l[(size_t)i]->result), 3.5f}); }
  y += 100;

  // ---- and all of them
  const float C[9] = {14, 92, 296, 500, 610, 740, 830, 920, 0}, f = w / 1140;
  static const char* H[9] = {"Result", "Mode", "Map", "Score", "K / D / A", "K/D", "Accuracy", "XP", "Played"};
  ui.rect({x, y, w, 22}, Ink(0x04080c, 0.9f));
  auto col = [&](int i) { return i == 8 ? x + w - 16 : x + C[i] * f; };
  auto side = [](int i) { return i == 8 ? RIGHT_ : i > 2 ? MID_ : LEFT_; };
  for (int i = 0; i < 9; i++) ui.text(col(i), y + 15.5f, H[i], F_SAIRA, 12.5f, Ink(BRIGHT), side(i));
  y += 22;
  Box v{x, y, w, b.y + b.h - 12 - y};
  const float rh = 32, all = l.size() * rh;
  scrolled(v, selfList, all);
  for (size_t i = 0; i < l.size(); i++) {
    Box r{v.x, v.y + i * rh - selfList.at, v.w, rh};
    if (r.y > v.y + v.h || r.y + rh < v.y) continue;
    const MatchRec& m = *l[i];
    const bool hot = ui.hot(r);
    ui.rect(r, hot ? Ink(0x1f5a80, 0.8f) : Ink(i & 1 ? 0x0c1822 : 0x122230, 0.8f)); ui.rect({r.x, r.y, 3, r.h - 1}, resultInk(m.result));
    int shots = 0, hits = 0;
    for (auto& [id, u] : m.guns) shots += u.shots, hits += u.hits;
    const std::string V[9] = {RESULT[m.result], modeName(m.mode), mapTitle(m.map), std::to_string(m.us) + " : " + std::to_string(m.them), std::to_string(m.k) + " / " + std::to_string(m.d) + " / " + std::to_string(m.a), two(m.kd()), share(hits, shots), "+" + thousands(m.xp), dayOf(m.at, "%d %b %H:%M")};
    for (int c = 0; c < 9; c++) ui.text(col(c), r.y + 21, V[c], c == 0 || c == 4 ? F_SAIRA_BOLD : F_SAIRA, 13.5f, c == 0 ? resultInk(m.result) : Ink(c == 4 ? 0xffffff : 0xd6e3ea), side(c));
    if (m.mvp) ui.pic({col(0) + 44, r.y + 9, 14, 14}, "ico-crown", Ink(GOLD));
    if (clicked(r)) selfAt = m.id, selfUse = {};
  }
  ui.unclip();
  scrollBar({v.x, v.y, v.w + 6, v.h}, selfList, all);
}

// ---------------------------------------------------------------- one of them, all there is to know about it
void Lobby::oneMatch(Box b, const MatchRec& m) {
  const float x = b.x + 20, w = b.w - 40;
  float y = b.y + 14;
  bool back = button({x, y, 92, 30}, "Back", S_PLAIN, 13);
  for (int k : ui.keys) back |= k == VK_ESCAPE;
  if (back) { selfAt.clear(); return; }
  float tx = x + 110;
  tx += ui.text(tx, y + 22, upper(RESULT[m.result]), F_OSWALD, 21, resultInk(m.result)) + 12;
  tx += ui.text(tx, y + 22, std::string(modeName(m.mode)) + " on " + mapTitle(m.map), F_OSWALD_LIGHT, 18, Ink(0xffffff)) + 12;
  if (m.mvp) { ui.pic({tx, y + 7, 16, 16}, "ico-crown", Ink(GOLD)); ui.text(tx + 21, y + 21, "MVP", F_SAIRA_BOLD, 14, Ink(GOLD)); }
  ui.text(x + w, y + 21, dayOf(m.at, "%d %b %Y, %H:%M"), F_SAIRA, 13, Ink(0xa9c0cd), RIGHT_);
  y += 42;
  int shots = 0, hits = 0;
  for (auto& [id, u] : m.guns) shots += u.shots, hits += u.hits;
  std::string many;
  static const char* MULTI[4] = {"double", "triple", "quad", "penta"};
  for (int i = 3; i >= 0; i--) if (m.multi[i]) many += (many.empty() ? "" : ", ") + std::to_string(m.multi[i]) + " " + MULTI[i];
  const float lw = std::floor(w * 0.55f), gap = 8, tw = (lw - 2 * gap) / 3;
  const std::pair<const char*, std::string> S[15] = {{"Score", std::to_string(m.us) + " : " + std::to_string(m.them)}, {"Place", m.place ? std::to_string(m.place) + " of " + std::to_string(m.of) : "-"}, {"Time", lasted(m.secs)},
      {"Kills", std::to_string(m.k)}, {"Deaths", std::to_string(m.d)}, {"K/D", two(m.kd())}, {"Assists", std::to_string(m.a)}, {"Headshot kills", std::to_string(m.heads)}, {"Best streak", std::to_string(m.streak)},
      {"Accuracy", share(hits, shots)}, {"Multi-kills", many.empty() ? "None" : many}, {"Bombs armed / defused", std::to_string(m.plants) + " / " + std::to_string(m.cuts)}, {"XP", "+" + thousands(m.xp)}, {"Dinar", "+" + thousands(m.dinar)}, {"Level", m.level0 == m.level1 ? std::to_string(m.level1) : "From " + std::to_string(m.level0) + " to " + std::to_string(m.level1)}};
  const float th = std::min(62.0f, (b.y + b.h - 14 - y - 4 * gap) / 5);
  for (int i = 0; i < 15; i++) figure({x + (i % 3) * (tw + gap), y + (i / 3) * (th + gap), tw, th}, S[i].first, S[i].second, i == 10 ? 14 : 18);
  // ---- with what
  const float rx = x + lw + 24, rw = x + w - rx, rh = 48;
  std::vector<std::pair<int, GunUse>> g(m.guns.begin(), m.guns.end());
  std::sort(g.begin(), g.end(), [](auto& p, auto& q) { return p.second.kills != q.second.kills ? p.second.kills > q.second.kills : p.second.shots > q.second.shots; });
  ui.text(rx, y + 14, "Weapons used", F_OSWALD, 17, Ink(BRIGHT));
  Box v{rx, y + 26, rw, b.y + b.h - 14 - y - 26};
  if (g.empty()) ui.text(rx, y + 46, "None", F_SAIRA, 13.5f, Ink(DIM));
  scrolled(v, selfUse, g.size() * rh);
  for (size_t i = 0; i < g.size(); i++) {
    Box r{v.x, v.y + i * rh - selfUse.at, v.w - 8, rh - 5};
    if (r.y > v.y + v.h || r.y + rh < v.y) continue;
    const GunUse& u = g[i].second;
    ui.panel(r, {Ink(0x142534, 0.8f), Ink(0x0c1720, 0.8f)});
    weapon({r.x + 6, r.y + 1, 90, r.h - 2}, g[i].first);
    ui.text(r.x + 108, r.y + 19, ui.cut(gunName(g[i].first), F_SAIRA_BOLD, 13.5f, r.w - 200), F_SAIRA_BOLD, 13.5f, Ink(0xffffff));
    std::string how = std::to_string(u.heads) + (u.heads == 1 ? " headshot" : " headshots");
    if (u.shots) how += "   " + share(u.hits, u.shots) + " accuracy, " + std::to_string(u.hits) + " of " + std::to_string(u.shots);
    ui.text(r.x + 108, r.y + 35, ui.cut(how, F_SAIRA, 12, r.w - 200), F_SAIRA, 12, Ink(0xa9c0cd));
    ui.text(r.x + r.w - 12, r.y + 27, std::to_string(u.kills) + (u.kills == 1 ? " kill" : " kills"), F_SAIRA_BOLD, 14, Ink(0xffffff), RIGHT_);
  }
  ui.unclip();
  scrollBar(v, selfUse, g.size() * rh);
}

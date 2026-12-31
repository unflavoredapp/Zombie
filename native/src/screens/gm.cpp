#include "gm.h"
#include "../engine/render.h"
#include "../engine/window.h"
#include "../game/armory.h"
#include "../game/profile.h"
#include "../game/people.h"
#include "../game/social.h"
#include "lobby.h"
#include "../match/chat.h"

GmPanel gmPanel;

bool GmPanel::may() { return isGM(profile.name) && !profile.fresh && play.show != Play::LOADING && play.show != Play::ENDED; }
const char* GmPanel::title() const {
  static const char* T[PAGES] = {"GM Menu", "Player", "Teleport", "Players", "", "Everybody", "Match", "Debug", "GM Menu", "Players", "", "World chat", "Banned", "VIPs", "Me"};
  if (page == L_ONE) return whom.c_str();
  if (page == ONE_ && who < (int)play.pl.size()) return play.pl[who].name.c_str();
  return T[page];
}
void GmPanel::act(const std::string& what, int w, float x) {
  const std::string s = play.gmDo(what, w, x);
  if (!s.empty()) said = s, saidT = 0;
}
void GmPanel::back() { if (page == ROOT) open = false; else if (page == HOME) open = false; else page = page == ONE_ ? WHO : page == L_ONE ? from_ : page > HOME ? HOME : ROOT; }

// ---------------------------------------------------------------- in the lobby
void GmPanel::order(int d, const std::string& n, double secs, const std::string& because) { const std::string s = social.deed((Social::Deed)d, n, secs, because); if (!s.empty()) said = s, saidT = 0; }
using Time_ = std::pair<const char*, double>;
static const std::vector<Time_> VIP_T = {{"1 DAY", 86400}, {"3 DAYS", 3 * 86400}, {"7 DAYS", 7 * 86400}, {"30 DAYS", 30 * 86400}, {"FOREVER", 9e9}};
static const std::vector<Time_> BAN_T = {{"1 HOUR", 3600}, {"1 DAY", 86400}, {"7 DAYS", 7 * 86400}, {"30 DAYS", 30 * 86400}, {"FOREVER", 9e9}};
static const std::vector<Time_> MUTE_T = {{"10 MIN", 600}, {"1 HOUR", 3600}, {"1 DAY", 86400}};
static const char* const WHY[] = {"NONE", "TOXIC", "CHEATING", "SPAM", "BEGGING", "CAMPING"};
static const char* const WHY_[] = {"", "being toxic", "cheating", "spam", "begging for VIP", "camping"};
void GmPanel::lobbyRows(std::vector<Row>& l) {
  auto into = [&](const std::string& n, const std::string& v, Page p) { l.push_back({n, v, [this, p](int d) { if (d >= 0) page = p; }}); };
  auto todo = [&](const std::string& n, std::function<void()> f) { l.push_back({n, "", [f](int d) { if (!d) f(); }}); };
  auto lasts_ = [&](const char* n, int& i, const std::vector<Time_>& of, std::function<void(double)> f) { const int k = (int)of.size(); i = clampv(i, 0, k - 1); l.push_back({n, of[(size_t)i].first, [&i, &of, k, f](int d) { if (d) i = (i + d + k) % k; else f(of[(size_t)i].second); }, false, true}); };
  auto one = [&](const std::string& n, const std::string& v, bool on, bool dim) { l.push_back({n, v, [this, n](int d) { if (d >= 0) from_ = page, whom = n, page = L_ONE, at[L_ONE] = 0; }, on, false, dim}); };
  const double now_ = (double)std::time(nullptr);
  switch (page) {
    case L_WHO: {
      std::vector<std::string> n; std::unordered_set<std::string> had{profile.name, ""};
      const std::string f = lowered(find);
      auto add = [&](const std::string& q) { if (n.size() < 300 && (f.empty() || lowered(q).find(f) != std::string::npos) && had.insert(q).second) n.push_back(q); };
      for (auto it = social.channel.rbegin(); it != social.channel.rend(); ++it) if (!it->mine) add(it->name);   // (who has written last stands first)
      for (auto& q : social.here) add(q);
      for (auto& q : social.playing()) add(q);
      if (f.size() > 1) for (auto& q : people.names) add(q);
      for (auto& q : n) { const int w = social.where(q); one(q, people.banned(q) ? "BANNED" : people.muted(q) ? "MUTED" : w >= 0 ? "playing" : w == Social::IN_LOBBY ? "lobby" : "offline", false, people.banned(q) || w == Social::AWAY); }
      break;
    }
    case L_ONE: {
      const Soul s = people.soul(whom);
      lasts_("Give VIP for", vipFor, VIP_T, [this](double t) { order(Social::VIP, whom, t); });
      if (s.vip) { l.push_back({"Take VIP", s.vipTill > 0 ? lasts(s.vipTill - now_) + " left" : "forever", [this](int d) { if (!d) order(Social::NOVIP, whom); }}); }
      if (people.banned(whom)) l.push_back({"Unban", s.ban > 8e9 ? "forever" : lasts(s.ban - now_) + " left", [this](int d) { if (!d) order(Social::UNBAN, whom); }});
      else lasts_("Ban for", banFor, BAN_T, [this](double t) { order(Social::BAN, whom, t, WHY_[why]); });
      if (people.muted(whom)) l.push_back({"Unmute", lasts(s.mute - now_) + " left", [this](int d) { if (!d) order(Social::UNMUTE, whom); }});
      else lasts_("Mute for", muteFor, MUTE_T, [this](double t) { order(Social::MUTE, whom, t, WHY_[why]); });
      l.push_back({"Reason", WHY[why], [this](int d) { const int k = (int)std::size(WHY); why = (why + (d < 0 ? k - 1 : 1)) % k; }, false, true});
      todo("Warn", [this] { order(Social::WARN, whom, 0, WHY_[why]); });
      const int now = people.level(whom);
      l.push_back({"Level", digits.empty() ? std::to_string(now) : digits + "_", [this, now](int d) { const int to = clampv(d ? now + d * (window.down[VK_LSHIFT] || window.down[VK_SHIFT] ? 10 : 1) : digits.empty() ? now : atoi(digits.c_str()), 1, LEVELS); digits.clear(); order(Social::LEVEL, whom, to); }, false, true, false, true});
      todo("Reset to level 1", [this] { order(Social::RESET, whom); });
      if (auto it = people.was.find(whom); it != people.was.end()) l.push_back({"Give everything back", "level " + std::to_string(levelAt(it->second.xp).level), [this](int d) { if (!d) order(Social::RESTORE, whom); }});
      todo("Show profile", [this] { lobby.show(whom); });
      break;
    }
    case L_CHAT:
      l.push_back({"Announce", words.empty() ? "type it" : words + "_", [this](int d) { if (!d) order(Social::SAY, words), words.clear(); }, false, false, false, false, true});
      lasts_("VIP to a random player", vipFor, VIP_T, [this](double t) { order(Social::GIFT, "", t); });
      lasts_("VIP to the whole lobby", vipFor, VIP_T, [this](double t) { order(Social::VIPALL, "", t); });
      l.push_back({"Lock the chat", social.hush ? "ON" : "OFF", [this](int) { order(Social::LOCK, ""); }, social.hush, true});
      todo("Clear the chat", [this] { order(Social::WIPE, ""); });
      break;
    case L_BANS: for (auto& n : people.out) { const double b = people.soul(n).ban; one(n, b > 8e9 ? "forever" : lasts(b - now_), false, false); } break;
    case L_VIPS: for (auto& n : people.gold) { const double b = people.soul(n).vipTill; one(n, b > 0 ? lasts(b - now_) : "forever", false, false); } break;
    case L_ME: {
      const int now = profile.level();
      auto set = [this](int to) { const u32 xp = xpFor(to); profile.extraDinar += (long long)(profile.xp / 10) - (long long)(xp / 10); profile.xp = xp; profile.save(); said = "You are level " + std::to_string(to); saidT = 0; };
      l.push_back({"My level", digits.empty() ? std::to_string(now) : digits + "_", [this, now, set](int d) { const int to = clampv(d ? now + d * (window.down[VK_LSHIFT] || window.down[VK_SHIFT] ? 10 : 1) : digits.empty() ? now : atoi(digits.c_str()), 1, LEVELS); digits.clear(); set(to); }, false, true, false, true});
      for (int k : {10000, 100000, 1000000}) todo("Add " + thousands(k) + " dinar", [this, k] { profile.extraDinar += k; profile.save(); said = "Dinar added"; saidT = 0; });
      break;
    }
    default: into("Players", ">", L_WHO); into("World chat", ">", L_CHAT); into("Banned", std::to_string(people.out.size()), L_BANS); into("VIPs", std::to_string(people.gold.size()), L_VIPS); into("Me", ">", L_ME);
  }
}
void GmPanel::mouse() {
  took = false;
  if (!open || !may()) { drag = false; return; }
  const bool over = box.has(ui.mx, ui.my);
  if (ui.pressed && over && ui.my < box.y + 30) drag = true, dx = ui.mx - px, dy = ui.my - py;
  if (!ui.down) drag = false;
  if (drag) px = clampv(ui.mx - dx, 0.0f, ui.W - box.w), py = clampv(ui.my - dy, 0.0f, ui.H - 60);
  if (!over && !drag) return;
  if (!drag) {
    const auto l = rows();
    const int n = (int)l.size(), k = first + (int)std::floor((ui.my - rowsAt) / 17.5f);
    if (ui.wheel) digits.clear(), at[page] = clampv(at[page] - (ui.wheel > 0 ? 1 : -1), 0, std::max(0, n - 1));
    if (ui.pressed && ui.my >= rowsAt && k >= 0 && k < n && k < first + 20) {
      if (at[page] != k) digits.clear();
      at[page] = k; ui.sound = "ui_click";
      // (on what stands at the right: one back, one on; on its name: do it)
      const float r = ui.mx - (box.x + box.w - 90);
      if (l[k].turns && r > 0) l[k].f(r < 45 ? -1 : 1); else if (!l[k].num && !l[k].text) l[k].f(0);
    }
  }
  took = true; mx_ = ui.mx; my_ = ui.my; down_ = ui.down;
  ui.mx = ui.my = -999; ui.pressed = false; ui.down = false; ui.wheel = 0;
}
void GmPanel::mouseBack() { if (took) ui.mx = mx_, ui.my = my_, ui.down = down_; took = false; }
void GmPanel::news(float dt) {
  if (social.bigT > 6.5f || !social.big.kind) return;
  if (social.bigT == 0) ui.sound = "level_up";
  social.bigT += std::min(dt, 0.05f);
  const float t = social.bigT, in = 1 - std::pow(1 - sat(t / 0.35f), 3.0f), a = in * sat((6.5f - t) * 2), w = play.show == Play::NONE ? 640 : 760, h = 104,   // (in the lobby the menu stands beside it)
    size = std::max(10.5f, 16 * std::min(1.0f, (w - 40) / std::max(1.0f, ui.width(social.big.text, F_SAIRA_BOLD, 16)))), x = ui.W / 2 - w / 2, y = (play.show == Play::NONE ? 150.0f : 176.0f) - 26 * (1 - in);
  const Ink c(social.big.kind == 1 ? 0xe0392e : social.big.kind == 2 ? 0xffc21a : 0x3fa9e0);
  ui.rect({0, y + 14, ui.W, h - 28}, Ink(0x000000, 0.45f * a));
  ui.glow({x, y, w, h}, c.fade(0.45f * a), 34);
  ui.panel({x, y, w, h}, {Ink(0x10151b, 0.97f * a), Ink(0x080b0f, 0.97f * a), 0, 1.4f, c.fade(a)});
  ui.rect({x, y, w * in, 4}, c.fade(a)); ui.rect({x + w - w * in, y + h - 4, w * in, 4}, c.fade(a));
  ui.text(ui.W / 2, y + 50, social.big.head, F_OSWALD, 36, c.fade(a), MID_, 0.08f, 1.6f);
  ui.text(ui.W / 2, y + 80, ui.cut(social.big.text, F_SAIRA_BOLD, size, w - 24), F_SAIRA_BOLD, size, Ink(1, 1, 1, a), MID_, 0, 1.4f);
}

std::vector<GmPanel::Row> GmPanel::rows() {
  std::vector<Row> l;
  if (page >= HOME) { lobbyRows(l); return l; }
  auto& G = play.gm;
  auto flip = [&](const char* n, bool& b) { l.push_back({n, b ? "ON" : "OFF", [&b](int) { b = !b; }, b, true}); };
  auto turn = [&](const char* n, float& v, std::vector<float> of) {
    char t[16]; std::snprintf(t, sizeof t, "%gx", v);
    l.push_back({n, t, [&v, of](int d) { size_t i = 0; while (i + 1 < of.size() && std::fabs(of[i] - v) > 0.01f) i++; const int k = (int)of.size(); v = of[((int)i + (d < 0 ? -1 : 1) + k) % k]; }, v != 1, true});
  };
  auto todo = [&](const std::string& n, const std::string& what, int w = 255, float x = 0) { l.push_back({n, "", [this, what, w, x](int d) { if (!d) act(what, w, x); }}); };
  auto into = [&](const char* n, Page p) { l.push_back({n, ">", [this, p](int d) { if (d >= 0) page = p; }}); };
  // (left and right: one up or down, with Shift ten; or the number typed, and Enter)
  auto level = [&](const char* n, int now, const std::string& what, int w) {
    l.push_back({n, digits.empty() ? std::to_string(now) : digits + "_", [this, now, what, w](int d) {
      const int step = window.down[VK_LSHIFT] || window.down[VK_SHIFT] ? 10 : 1, to = clampv(d ? now + d * step : digits.empty() ? now : atoi(digits.c_str()), 1, LEVELS);
      digits.clear();
      if (what == "a:level") every = to;
      if (what != "a:level" || !d) act(what, w, (float)to);
    }, false, true, false, true});
  };
  switch (page) {
    case SELF: {
      flip("God mode", G.god); flip("Endless ammo", G.ammo); flip("Endless stamina", G.run); flip("Fly through walls", G.fly); flip("Bots ignore me", G.ghost);
      flip("One-hit kills", G.one); flip("Rapid fire", G.rapid); flip("No recoil", G.steady); flip("Fast reload", G.quick);
      turn("Speed", G.speed, {0.5f, 1, 1.5f, 2, 3, 5}); turn("Jump", G.jump, {1, 1.5f, 2, 3});
      std::vector<const GunDef*> of;
      for (auto& g : guns.list) if (!g.melee && !g.thrown && g.mag > 0 && armory.held(g.id)) of.push_back(&g);
      if (!of.empty()) {
        const int n = (int)of.size();
        gun = clampv(gun, 0, n - 1);
        l.push_back({"Give weapon", of[gun]->name, [this, n, id = of[gun]->id](int d) { if (d) gun = (gun + d + n) % n; else act("gun", 255, (float)id); }, false, true});
      }
      if (klass < 0) klass = play.klass;
      l.push_back({"Class", CLASSES_[clampv(klass, 0, 4)].name, [this](int d) { if (d) klass = (klass + d + 5) % 5; else act("class", 255, (float)klass); }, false, true});
      level("My level", profile.level(), "mylevel", 255);
      todo("Add 100,000 dinar", "dinar", 255, 100000); todo("Switch team", "team");
      todo("Fill health and armor", "heal"); todo("Fill ammo", "fill"); todo("Respawn", "spawn");
      break;
    }
    case GO: {
      todo("Where I look", "aim"); todo("Nearest enemy", "foe"); todo("Nearest teammate", "mate");
      todo("Save this spot", "save"); todo("Back to saved spot", "back");
      const auto p = play.gmPlaces();
      for (size_t i = 0; i < p.size(); i++) todo(p[i].first, "place", 255, (float)i);
      break;
    }
    case WHO:
      for (int side = 0; side < 2; side++) for (auto& q : play.pl) if (q.used && q.id != play.me && ((play.mode == M_FFA || q.team != play.mine.team) == (side == 0)))
        l.push_back({q.name, q.alive ? std::to_string((int)std::ceil(q.hp)) + " hp" : "down", [this, id = q.id](int d) { if (d >= 0) who = id, page = ONE_, at[ONE_] = 0; }, side == 1, false, !q.alive});
      break;
    case ONE_: {
      if (who >= (int)play.pl.size() || !play.pl[who].used) { page = WHO; return rows(); }
      const bool vip = people.soul(play.pl[who].name).vip, safe = play.pl[who].gm & GMB_GOD;
      l.push_back({"Give VIP for", VIP_T[(size_t)vipFor].first, [this](int d) { const int k = (int)VIP_T.size(); if (d) vipFor = (vipFor + d + k) % k; else act("vip", who, (float)VIP_T[(size_t)vipFor].second); }, false, true});
      if (vip) todo("Take VIP", "vip", who, 0);
      level("Level", play.pl[who].level, "level", who);
      todo("Reset to level 1", "reset", who);
      if (people.was.count(play.pl[who].name)) todo("Give everything back", "restore", who);
      todo("Pick up and drop", "pick", who);
      todo("Go to them", "goto", who); todo("Bring them here", "bring", who); todo("Kill", "kill", who); todo("Fill health and armor", "heal1", who); todo("Respawn", "up", who);
      const bool still = play.pl[who].gm & GMB_STILL;
      l.push_back({"Frozen", still ? "ON" : "OFF", [this](int) { act("still", who); }, still, true});
      l.push_back({"God mode", safe ? "ON" : "OFF", [this](int) { act("god", who); }, safe, true});
      todo("Give them my gun", "hand", who); todo("Switch team", "team", who); todo("Launch into the air", "launch", who); todo("Blow up", "boom", who);
      break;
    }
    case ALL_:
      todo("Bring all enemies", "a:foes"); todo("Bring my team", "a:mates"); todo("Fill health and armor", "a:heal"); todo("Launch all enemies", "a:launch");
      todo("VIP for everybody, 1 day", "a:vip", 255, 86400); todo("Take VIP from everybody", "a:vip", 255, 0); level("Level for everybody", every, "a:level", 255);
      todo("Kill all enemies", "foes"); todo("Respawn everybody", "all");
      break;
    case GAME:
      flip("Freeze all bots", G.freeze); flip("Stop the clock", G.halt); turn("Game speed", G.time, {0.25f, 0.5f, 1, 1.5f, 2});
      turn("Gravity", G.pull, {0.25f, 0.5f, 1, 1.5f, 2});
      {
        static const char* K[5] = {"AS SET", "EASY", "NORMAL", "HARD", "EXTREME"}; static const float V[5] = {0.5f, 0.15f, 0.5f, 0.8f, 1};
        l.push_back({"Bot skill", K[clampv(G.skill, 0, 4)], [this, &G](int d) { G.skill = d < 0 ? (G.skill <= 1 ? 4 : G.skill - 1) : G.skill % 4 + 1; act("skill", 255, V[G.skill]); }, G.skill > 0, true});
      }
      todo("Power on / off", "dark"); todo("Start now", "begin"); todo("Add 5 minutes", "clock", 255, 300);
      if (play.mode == M_TDM) { todo("+5 points, my team", "score", 0, 5); todo("+5 points, enemy team", "score", 1, 5); }
      todo("End the match", "end");
      break;
    case TECH: {
      static const char* E[3] = {"OFF", "ENEMIES", "ALL"};
      l.push_back({"Player boxes", E[clampv(G.esp, 0, 2)], [&G](int d) { G.esp = (G.esp + (d < 0 ? 2 : 1)) % 3; }, G.esp > 0, true});
      flip("Live stats", G.stats); flip("Hide HUD", G.clean);
      break;
    }
    default: into("Player", SELF); into("Teleport", GO); into("Players", WHO); into("Everybody", ALL_); flip("Grab players", G.grab); into("Match", GAME); into("Debug", TECH);
  }
  return l;
}
void GmPanel::keys() {
  if (!may()) { open = false; return; }
  const bool lob = play.show == Play::NONE;
  if (lob != wasLobby) wasLobby = lob, open = false, page = lob ? HOME : ROOT, digits.clear();
  if (lob) {
    std::erase(ui.typed, '`');
    if (open) {
      const auto l = rows();
      const bool text = at[page] < (int)l.size() && l[(size_t)at[page]].text;
      for (char c : ui.typed) { if (text && words.size() < 110 && (u8)c >= 32) words += c; else if (page == L_WHO && find.size() < 18 && (isalnum((u8)c) || c == '_')) find += c, at[L_WHO] = 0; }
      ui.typed.clear();
      if (std::string* s = text ? &words : page == L_WHO ? &find : nullptr; s && !s->empty()) for (auto it = ui.keys.begin(); it != ui.keys.end() && !s->empty();) if (*it == VK_BACK) { s->pop_back(); it = ui.keys.erase(it); } else ++it;
    }
  }
  std::vector<int> rest;
  for (int k : ui.keys) {
    if (k == VK_OEM_3) { open = !open; ui.sound = "ui_click"; continue; }
    if (open && typing) {
      const int d = k >= '0' && k <= '9' ? k - '0' : k >= VK_NUMPAD0 && k <= VK_NUMPAD9 ? k - VK_NUMPAD0 : -1;
      if (d >= 0) { if (digits.size() < 3) digits += (char)('0' + d); continue; }
      if (k == VK_BACK && !digits.empty()) { digits.pop_back(); continue; }
      if (k == VK_UP || k == VK_DOWN || k == VK_ESCAPE || k == VK_BACK) digits.clear();
    }
    if (!open || (k != VK_UP && k != VK_DOWN && k != VK_LEFT && k != VK_RIGHT && k != VK_RETURN && k != VK_BACK && k != VK_ESCAPE)) { rest.push_back(k); continue; }
    if (k == VK_ESCAPE) { open = false; continue; }
    if (k == VK_BACK) { back(); continue; }
    auto l = rows();
    const int n = (int)l.size();
    if (!n) continue;
    int& i = at[page];
    i = clampv(i, 0, n - 1);
    if (k == VK_UP) i = (i + n - 1) % n;
    else if (k == VK_DOWN) i = (i + 1) % n;
    else if (k == VK_LEFT && !l[i].turns) { if (page != ROOT && page != HOME) back(); }
    else { ui.sound = "ui_click"; l[i].f(k == VK_LEFT ? -1 : k == VK_RIGHT ? 1 : 0); }
  }
  if (lob && open) rest.clear();   // (the lobby hears nothing of it)
  ui.keys.swap(rest);
}
void GmPanel::stats(float dt) {
  slow += (dt - slow) * 0.06f;
  if (!play.gm.stats) return;
  int up[2] = {}, all[2] = {};
  for (auto& q : play.pl) if (q.used) all[q.team & 1]++, up[q.team & 1] += q.alive;
  const Player& p = play.mine;
  char t[10][96];
  std::snprintf(t[0], 96, "%.0f fps, %.1f ms", 1 / std::max(1e-4f, slow), slow * 1000);
  std::snprintf(t[1], 96, "Graphics card %.1f ms", gpu.spentAll);
  std::snprintf(t[2], 96, "Match step %.2f ms", play.simMs);
  std::snprintf(t[3], 96, "%d draws, %dk triangles", renderer.draws, renderer.tris / 1000);
  std::snprintf(t[4], 96, "%d x %d at %d%%", window.w, window.h, renderer.q.scale);
  std::snprintf(t[5], 96, "Position %.1f, %.1f, %.1f", p.p.x, p.p.y, p.p.z);
  std::snprintf(t[6], 96, "Looking %.0f, %.0f", p.yaw * 180 / PI, p.pitch * 180 / PI);
  std::snprintf(t[7], 96, "Moving %.1f m/s", length(p.v));
  std::snprintf(t[8], 96, "Alive %d/%d and %d/%d", up[0], all[0], up[1], all[1]);
  std::snprintf(t[9], 96, "%s, %s", play.mapId.c_str(), MODES[play.mode].id);
  const Box b{12, 30, 330, 80};
  ui.panel(b, {Ink(0x050505, 0.80f), Ink(0x050505, 0.80f), 0});
  for (int i = 0; i < 10; i++) ui.text(b.x + 9 + (i / 5) * 162, b.y + 15 + (i % 5) * 14.5f, t[i], F_SAIRA, 11.5f, Ink(0xe8e8e8));
}
void GmPanel::draw(float dt) {
  if (!may()) { open = false; return; }
  if (play.show != Play::NONE) stats(dt);
  saidT += dt;
  typing = false;
  if (play.gm.grab && play.show == Play::LIVE) {
    const int q = play.gmHeld != NOONE ? play.gmHeld : play.gmOver;
    const std::string n = q < (int)play.pl.size() ? play.pl[q].name : "";
    ui.text(ui.W / 2, ui.H * 0.64f, n.empty() ? "Grab: aim at a player and hold fire" : play.gmHeld != NOONE ? n + "   scroll: nearer, farther" : "Hold fire to grab " + n, F_SAIRA_BOLD, 13, Ink(n.empty() ? 0xb8b8b8 : 0xffffff), MID_, 0, 1.2f);
  }
  if (!open) return;
  const auto l = rows();
  const int n = (int)l.size(), most = 20;
  int& i = at[page];
  i = clampv(i, 0, std::max(0, n - 1));
  typing = n && l[i].num;
  const int from = clampv(i - most / 2, 0, std::max(0, n - most)), shown = std::min(n, most);
  const float rh = 17.5f, w = play.show == Play::NONE ? 290 : 250, h = 34 + std::max(1, shown) * rh + 42;
  const bool lob = play.show == Play::NONE;
  const Box b{lob ? px : 12, lob ? py : 122, w, h};
  box = b; first = from; rowsAt = b.y + 30;
  ui.glow({b.x, b.y + 3, b.w, b.h}, Ink(0, 0, 0, 0.5f), 14);
  const float thick = lob ? 1 : 0.93f;   // (in the lobby there is writing behind it)
  ui.panel(b, {Ink(0x0a0a0a, thick), Ink(0x0a0a0a, thick), 0, 1, Ink(0x2a2a2a)});
  ui.text(b.x + 14, b.y + 21, title(), F_SAIRA_BOLD, 13.5f, Ink(0xc4261c));
  if (n > most) ui.text(b.x + w - 14, b.y + 21, std::to_string(i + 1) + " / " + std::to_string(n), F_SAIRA, 11, Ink(0x8a8a8a), RIGHT_);
  float y = b.y + 30;
  if (!n) ui.text(b.x + 20, y + 13, "Nobody here", F_SAIRA, 12.5f, Ink(0x8a8a8a));
  for (int k = from; k < from + shown; k++, y += rh) {
    const Row& r = l[k];
    const bool on = k == i;
    if (on) { ui.rect({b.x + 1, y, w - 2, rh}, Ink(0xc4261c, 0.34f)); ui.rect({b.x + 1, y, 3, rh}, Ink(0xe0392e)); }
    const Ink c = r.dim ? Ink(0x7a7a7a) : Ink(on ? 0xffffff : 0xe2e2e2);
    ui.text(b.x + 20, y + 13, ui.cut(r.name, F_SAIRA, 12.5f, r.value.empty() ? w - 34 : r.text ? 70 : w - 110), F_SAIRA, 12.5f, c);
    if (!r.value.empty()) ui.text(b.x + w - 14, y + 13, ui.cut(r.turns && on ? "< " + r.value + " >" : r.text && r.value.size() > 26 ? "..." + r.value.substr(r.value.size() - 26) : r.value, F_SAIRA, 12.5f, r.text ? 190 : 110), F_SAIRA, 12.5f, r.dim ? c : r.on ? Ink(page == WHO ? 0x6fb4ff : 0x5fe07a) : c, RIGHT_);
  }
  y += 8;
  ui.rect({b.x + 10, y, w - 20, 1}, Ink(0x2f2f2f));
  if (saidT < 3) ui.text(b.x + 14, y + 20, ui.cut(said, F_SAIRA, 12, w - 28), F_SAIRA, 12, Ink(0xffd24a));
  else if (typing) ui.text(b.x + 14, y + 20, "Type 1 to 119, then Enter", F_SAIRA, 11.5f, Ink(0x8a8a8a));
  else ui.text(b.x + 14, y + 20, page == L_WHO ? (find.empty() ? "Type a name to search" : "Search: " + find + "_") : lob ? "Mouse or arrows   drag the title   `: close" : page == ROOT ? "Arrows: move   Enter: open   `: close" : "Arrows   Enter: do   Backspace: back", F_SAIRA, 11.5f, Ink(0x8a8a8a));
}

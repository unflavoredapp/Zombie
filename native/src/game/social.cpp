#include "social.h"
#include "../base/files.h"
#include "../base/log.h"
#include <ctime>

Social social;
double Social::clock() { return (double)std::time(nullptr); }
static std::string small(std::string s) { for (auto& c : s) if ((u8)c < 128) c = (char)tolower((u8)c); return s; }
// (what a person is called when somebody writes to them: without what stands in front of it)
std::string lowered(std::string s) { return small(std::move(s)); }
std::string called(const std::string& n) { size_t i = n.rfind("[GM]", 0) == 0 ? 4 : 0; while (i < n.size() && n[i] == ' ') i++; return small(n.substr(i)); }
std::string spoken(const std::string& n) { return isGM(n) ? n : called(n); }
static bool says(const std::string& low, std::initializer_list<const char*> l) {
  for (const char* w : l) for (size_t n = std::strlen(w), i = low.find(w); i != std::string::npos; i = low.find(w, i + 1)) if ((i == 0 || !isalnum((u8)low[i - 1])) && (i + n >= low.size() || !isalnum((u8)low[i + n]))) return true;
  return false;
}
bool named(const std::string& low, const std::string& name) { const std::string q = called(name); return q.size() > 2 && says(low, {q.c_str()}); }
static const char* shortMode(int m) { return m == M_WAR ? "conquest" : m == M_BOMB ? "snd" : m == M_FFA ? "ffa" : "tdm"; }

Looks looksOf(const std::string& n) {
  u32 h = hashU32((u32)hashStr(n));
  Looks f{(int)(h % 12), 0, (int)((h >> 9) % 10)};
  const Json& l = Profile::shop("BORDERS");
  int lv = people.level(n), can = 0;
  for (size_t i = 0; i < l.size() && i < 10; i++) if (l[i]["level"].i(1) <= lv) can = (int)i + 1;
  f.border = can ? (int)((h >> 5) % (u32)can) : 0;
  return f;
}

// ---------------------------------------------------------------- kept
void Social::load(const std::string& path, const Json& words) {
  file = path;
  const Json& l = words["talk"];
  for (size_t i = 0; i < l.keys.size(); i++) for (auto& s : l.v[i].list()) lines[l.keys[i]].push_back(s.str());
  rng = Rng((u64)std::time(nullptr));
  Bytes b;
  if (readFile(path.c_str(), b) && !b.empty()) {
    Json j = Json::parse(std::string_view((const char*)b.data(), b.size()));
    for (auto& p : j["with"].list()) {
      const std::string was = p["n"].str();
      dirty |= people.now(was) != was;
      With& w = all[people.now(was)];
      w.bond = (Tie)clampv(p["b"].i(), 0, 3); w.since = p["s"].n; w.due = p["d"].n; w.unread = p["u"].i();
      for (auto& q : p["t"].list()) w.talk.push_back({q[0].i() != 0, q[1].n, q[2].str()});
    }
  }
  // (one of ours may be glad to see us)
  for (auto& [n, w] : all) if (w.bond == FRIENDS && rng.chance(0.16f)) { dues.push_back({clock() + rng.f(25, 100), 4, n, ""}); break; }
}
void Social::save() {
  if (file.empty() || !dirty) return;
  JsonOut o;
  o.open('{').key("with").open('[');
  for (auto& [n, w] : all) {
    if (w.bond == NOTHING && w.talk.empty()) continue;
    o.open('{').key("n").str(n).key("b").num(w.bond).key("s").num(w.since).key("d").num(w.due).key("u").num(w.unread).key("t").open('[');
    for (size_t i = w.talk.size() > 60 ? w.talk.size() - 60 : 0; i < w.talk.size(); i++) o.open('[').num(w.talk[i].mine).num(w.talk[i].at).str(w.talk[i].text).close(']');
    o.close(']').close('}');
  }
  o.close(']').close('}');
  if (writeFile((file + ".new").c_str(), o.s.data(), o.s.size())) moveFile((file + ".new").c_str(), file.c_str());
  dirty = false;
}

// ---------------------------------------------------------------- what they say
std::string Social::line(const char* kind, const std::string& who, const std::string& whom, const RoomOf* r, int k) {
  auto it = lines.find(kind);
  if (it == lines.end() || it->second.empty()) return "";
  std::string o;
  for (int t = 0; t < 6; t++) {
    const std::string& l = it->second[(size_t)rng.i(0, (int)it->second.size() - 1)];
    if (l == last && t < 5) continue;
    last = l;
    bool ok = true;
    o.clear();
    for (size_t i = 0; i < l.size(); i++) {
      if (l[i] != '{' || i + 2 >= l.size() || l[i + 2] != '}') { o += l[i]; continue; }
      char c = l[i + 1];
      i += 2;
      if (c == 'n') o += spoken(whom);
      else if (c == 'k') o += std::to_string(k);
      else if (c == 'g') { const GunDef* d = guns.of(Match::kitOf(who).gun); std::string n = d ? d->name : "ak"; bool keep = false; for (size_t q = 0; q < n.size(); q++) if (std::isdigit((u8)n[q])) keep = true; o += keep ? n : small(n); }
      else if (!r) { ok = false; break; }
      else if (c == 'r') o += r->name;
      else if (c == 'm') o += shortMode(r->mode);
      else if (c == 'p') o += std::to_string(r->players()) + "/" + std::to_string(r->most);
      else if (c == 'a') o += std::to_string(std::max(r->score[0], r->score[1]));
      else if (c == 'b') o += std::to_string(std::min(r->score[0], r->score[1]));
    }
    if (ok) return manner(who, o);
  }
  return "";
}
std::string Social::manner(const std::string& who, std::string s) const {
  if (s.empty()) return s;
  int k = (int)(hashStr(who) / 7 % 9);
  if (k == 0) { s[0] = (char)toupper((u8)s[0]); if (!std::strchr(".!?", s.back())) s += '.'; }
  else if (k == 1) s[0] = (char)toupper((u8)s[0]);
  else if (k == 2 && !std::strchr(".!?", s.back())) s += "!";
  else if (k == 3 && s.size() > 12 && s.size() < 60 && hashStr(s) % 3 == 0 && std::none_of(sores.begin(), sores.end(), [&](const Sore& q) { return q.who == who; })) s += " lol";   // (now and then; and not who is begging)
  return s;
}
std::string Social::answer(const std::string& who, const std::string& heard) {
  std::string l = small(heard);
  int w = where(who);
  const RoomOf* r = w >= 0 && rooms && w < (int)rooms->size() ? &(*rooms)[(size_t)w] : nullptr;
  bool full = r && r->players() >= r->most;
  if (says(l, {"bot", "ai", "human", "real person", "robot"})) return line("bot", who, profile.name);
  if (says(l, {"1v1", "duel", "fight me"})) return line("duel", who, profile.name);
  if (says(l, {"where", "which room", "what room"})) return line(r ? "where" : "whereFree", who, profile.name, r);
  if (says(l, {"play", "join", "match", "round", "game", "squad", "party", "team up", "queue", "one more", "snd", "tdm", "ffa"})) return line(!r ? "playFree" : full ? "playFull" : "play", who, profile.name, r);
  if (says(l, {"gun", "guns", "weapon", "weapons", "class", "loadout", "camo", "rifle", "using"})) return line("gun", who, profile.name);
  if (says(l, {"level", "lvl", "rank", "xp"})) return line("level_", who, profile.name, nullptr, people.level(who));
  if (says(l, {"thanks", "thank", "thx", "ty", "cheers"})) return line("thanks", who, profile.name);
  if (says(l, {"sorry", "sry", "my bad", "mb"})) return line("sorry", who, profile.name);
  if (says(l, {"add", "friend", "friends"})) return line("add", who, profile.name);
  if (says(l, {"gg", "nice", "good", "great", "wp", "well played", "insane", "cracked", "best", "love"})) return line("nice", who, profile.name);
  if (says(l, {"noob", "trash", "bad", "suck", "sucks", "hacker", "hacking", "cheater", "cheating", "camper", "loser", "stupid", "idiot", "garbage"})) return line("rude", who, profile.name, nullptr, people.level(who));
  if (says(l, {"bye", "cya", "later", "gtg", "gn", "night"})) return line("bye", who, profile.name);
  if (says(l, {"hi", "hey", "hello", "yo", "sup", "hola", "wsp", "wassup", "morning", "evening", "hows it going", "how are you", "whats up"})) return line("hello", who, profile.name);
  return line(l.find('?') != std::string::npos ? "ask" : r && rng.chance(0.25f) ? "mid" : "any", who, profile.name);
}

// ---------------------------------------------------------------- what one does
void Social::ask(const std::string& n) {
  With& w = all[n];
  if (w.bond == FRIENDS || w.bond == ASKED) return;
  if (w.bond == ASKS) { accept(n); return; }
  int at_ = where(n);
  w.bond = ASKED; w.since = clock(); w.due = std::floor(clock() + (at_ >= 0 ? rng.f(14, 60) : at_ == IN_LOBBY ? rng.f(5, 22) : rng.f(50, 160)));
  dirty = true; saveT = 58;
}
void Social::accept(const std::string& n) {
  With& w = all[n];
  if (w.bond == FRIENDS) return;
  w.bond = FRIENDS; w.since = clock(); w.due = 0;
  dirty = true; saveT = 58;
  if (rng.chance(0.55f)) letter(n, line("friend", n, profile.name), rng.f(4, 10));
}
void Social::drop(const std::string& n) {
  auto it = all.find(n);
  if (it == all.end()) return;
  it->second.bond = NOTHING; it->second.due = 0;
  dirty = true; saveT = 58;
}
void Social::letter(const std::string& who, const std::string& text, double in) { if (!text.empty()) dues.push_back({clock() + in, 0, who, text}); }
void Social::write(const std::string& n, const std::string& text) {
  if (text.empty()) return;
  With& w = all[n];
  w.talk.push_back({true, clock(), text});
  w.unread = 0;
  dirty = true; saveT = 58;
  // (one answer to several letters in a row; whoever is not there reads it when they are)
  std::erase_if(dues, [&](const Due& d) { return d.what == 0 && d.who == n; });
  int at_ = where(n);
  if (rng.chance(0.06f)) return;
  letter(n, answer(n, text), 2.2 + text.size() * 0.03 + rng.f(0, 5) + (at_ >= 0 ? rng.f(2, 12) : at_ == AWAY ? rng.f(40, 120) : 0));
}
void Social::say(const std::string& text) {
  if (text.empty() || order(text)) return;
  channel.push_back({profile.name, text, true, false});
  heardUs(text);
}
void Social::read(const std::string& n) { auto it = all.find(n); if (it != all.end() && it->second.unread) it->second.unread = 0, dirty = true; }
void Social::played(const std::vector<std::string>& ours, const std::vector<std::string>& theirs, bool won) {
  // (a friend who was in it says something, or somebody who was wants to be one)
  bool said = false;
  for (auto* l : {&ours, &theirs}) for (auto& n : *l) if (!said && bond(n) == FRIENDS && rng.chance(0.45f)) letter(n, line("after", n, profile.name), rng.f(6, 24)), said = true;
  if (ours.empty() || those(ASKS).size() >= 3 || !rng.chance(won ? 0.34f : 0.16f)) return;
  const std::string& n = ours[(size_t)rng.i(0, (int)ours.size() - 1)];
  if (bond(n) == NOTHING) dues.push_back({clock() + rng.f(8, 40), 3, n, ""});
}

// ---------------------------------------------------------------- what there is
int Social::where(const std::string& n) const {
  auto it = at.find(n);
  if (it != at.end()) return it->second;
  return std::find(here.begin(), here.end(), n) != here.end() ? IN_LOBBY : AWAY;
}
std::vector<std::string> Social::those(Tie b) const {
  std::vector<std::string> l;
  for (auto& [n, w] : all) if (w.bond == b) l.push_back(n);
  std::stable_sort(l.begin(), l.end(), [&](const std::string& p, const std::string& q) {
    if (b == FRIENDS) { int x = where(p), y = where(q), u = x >= 0 ? 0 : x == IN_LOBBY ? 1 : 2, v = y >= 0 ? 0 : y == IN_LOBBY ? 1 : 2; if (u != v) return u < v; }
    return all.at(p).since > all.at(q).since;
  });
  return l;
}
std::vector<std::string> Social::talks() const {
  std::vector<std::string> l;
  for (auto& [n, w] : all) if (!w.talk.empty()) l.push_back(n);
  std::stable_sort(l.begin(), l.end(), [&](const std::string& p, const std::string& q) { return all.at(p).talk.back().at > all.at(q).talk.back().at; });
  return l;
}
int Social::unread() const { int n = 0; for (auto& [k, w] : all) n += w.unread; return n; }

// ---------------------------------------------------------------- time goes by
void Social::tick(float dt, const std::vector<RoomOf>& r) {
  rooms = &r;
  t += dt;
  if ((saveT += dt) > 60) saveT = 0, save();
  static double look = -9;
  if (t - look > 0.4 || t < look) {
    look = t;
    at.clear();
    for (size_t i = 0; i < r.size(); i++) for (auto& s : r[i].who) at.emplace(s.name, (int)i);
    std::erase_if(here, [&](const std::string& n) { return at.count(n) > 0; });
  }
  // somebody comes, somebody goes
  auto comes = [&] {
    for (int i = 0; i < 30 && !people.names.empty(); i++) {
      auto f = i < 8 && rng.chance(0.5f) ? people.liked : std::vector<std::string>();     // (friends, and those of our clan)
      const std::string n = f.empty() ? people.names[(size_t)rng.i(0, (int)people.names.size() - 1)] : f[(size_t)rng.i(0, (int)f.size() - 1)];
      if (where(n) == AWAY && !people.banned(n)) { here.push_back(n); return; }
    }
  };
  bool begins = here.empty();
  while (here.size() < 17) comes();
  // (it was going on before we came)
  if (begins) { for (int i = 0; i < 3; i++) scene(true), single(); nextLine = t + rng.f(3, 7); }
  if (t > nextMove) { nextMove = t + rng.f(9, 26); if (here.size() > 26 || rng.chance(0.45f)) here.erase(here.begin() + rng.i(0, (int)here.size() - 1)); else comes(); }
  static double ranOut = 0;
  if (t - ranOut > 1 || t < ranOut) ranOut = t, expire();
  // whoever was asked answers
  double now_ = clock();
  for (auto& [n, w] : all) if (w.bond == ASKED && w.due > 0 && now_ >= w.due && !people.banned(n)) {
    w.bond = FRIENDS; w.since = now_; w.due = 0; dirty = true;
    if (where(n) == AWAY) here.push_back(n);
    news.push_back(n + " is your friend now");
    if (rng.chance(0.55f)) letter(n, line("friend", n, profile.name), rng.f(4, 9));
  }
  for (size_t i = 0; i < dues.size(); i++) {
    if (now_ < dues[i].at) continue;
    Due d = dues[i];
    dues.erase(dues.begin() + (long)i--);
    if (people.banned(d.who) || (d.what == 2 && !may(d.who))) continue;
    if (d.what == 4) { int w = where(d.who); d.text = line("online", d.who, profile.name, w >= 0 ? &r[(size_t)w] : nullptr); d.what = 0; if (d.text.empty()) continue; }
    if (d.what == 0) {
      With& w = all[d.who];
      if (where(d.who) == AWAY) here.push_back(d.who);
      w.talk.push_back({false, now_, d.text});
      w.unread++; dirty = true;
      news.push_back(d.who + ": " + d.text);
    } else if (d.what == 2) { if (!d.text.empty()) channel.push_back({d.who, d.text}); }
    else if (d.what == 3) { With& w = all[d.who]; if (w.bond == NOTHING) { w.bond = ASKS; w.since = now_; dirty = true; news.push_back(d.who + " wants to be your friend"); } }
  }
  think();
  while (channel.size() > 80) channel.pop_front();
  while (news.size() > 6) news.pop_front();
}
// out loud, in the lobby: about what has just been
void Social::think() {
  for (auto& e : people.heard) {
    const RoomOf* r = e.room >= 0 && rooms && e.room < (int)rooms->size() ? &(*rooms)[(size_t)e.room] : nullptr;
    if (e.kind == People::ROSE && rng.chance(0.5f)) dues.push_back({clock() + rng.f(2, 9), 2, e.who, line("level", e.who, "", nullptr, e.k)});
    if (e.kind == People::WON && rng.chance(0.4f)) dues.push_back({clock() + rng.f(3, 12), 2, e.who, line("win", e.who, "", r)});
    if (e.kind == People::LOST && rng.chance(0.3f)) dues.push_back({clock() + rng.f(3, 12), 2, e.who, line("loss", e.who, "", r)});
    if (e.kind == People::STREAK && !here.empty() && rng.chance(0.3f)) { const std::string& who = here[(size_t)rng.i(0, (int)here.size() - 1)]; dues.push_back({clock() + rng.f(2, 8), 2, who, line("streak", who, e.who, r)}); }
  }
  people.heard.clear();
  if (hush) return;
  if (here.empty() || !rooms) return;
  if (!out && !greeted && t > 7 && isGM(profile.name)) { greeted = true; greet(); return; }
  if (!out && t > nextPoke) { nextPoke = t + rng.f(110, 230); if (!isGM(profile.name) || t > 40) poke(); nextLine = std::max(nextLine, t + 6); return; }
  if (t < nextLine) return;
  // (one of them says something, or several of them have something going)
  if (rng.chance(0.62f)) if (double l = scene(); l > 0) { nextLine = t + l + rng.f(5, 13); return; }
  nextLine = t + rng.f(6, 17);
  single();
}
void Social::single() {
  if (here.empty() || !rooms) return;
  const std::string& who = here[(size_t)rng.i(0, (int)here.size() - 1)];
  if (!may(who)) return;
  std::vector<const RoomOf*> open;
  for (auto& q : *rooms) if (q.players() < q.most && !q.over) open.push_back(&q);
  const RoomOf* r = open.empty() || rng.chance(0.55f) ? nullptr : open[(size_t)rng.i(0, (int)open.size() - 1)];
  channel.push_back({who, r ? line("room", who, "", r, r->most - r->players()) : line("idle", who, "")});
}

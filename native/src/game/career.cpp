#include "career.h"
#include "../base/files.h"
#include "../base/log.h"
#include <ctime>

Career career;

std::string dayOf(double at, const char* how) {
  std::time_t t = (std::time_t)at;
  std::tm* l = std::localtime(&t);
  char b[48] = "";
  if (l) std::strftime(b, sizeof b, how, l);
  return b;
}

// ---------------------------------------------------------------- on the disk
// A file that was cut off is told by its end: "end" is the last thing written into each. What was there before lies beside it as .bak
static bool whole(const std::string& path, Json& j) {
  Bytes b;
  if (!readFile(path.c_str(), b) || b.empty()) return false;
  size_t n = b.size();
  while (n && b[n - 1] <= 32) n--;
  if (!n || b[n - 1] != '}') return false;
  j = Json::parse(std::string_view((const char*)b.data(), n));
  return j.kind == Json::MAP && j.has("v") && j.has("end");
}
static bool take(const std::string& path, Json& j) {
  if (whole(path, j)) return true;
  if (whole(path + ".bak", j)) { logf("career: %s is not whole, the one before it is taken", path.c_str()); return true; }
  Bytes b;
  if (readFile(path.c_str(), b)) { logf("career: %s cannot be read, it is put aside as .bad", path.c_str()); moveFile(path.c_str(), (path + ".bad").c_str()); }
  j = Json();
  return false;
}
static bool put(const std::string& path, const std::string& s) {
  const std::string t = path + ".new";
  if (!writeFile(t.c_str(), s.data(), s.size())) { logf("career: %s is not written", path.c_str()); return false; }
  // (only what is whole becomes the one before)
  Json was;
  if (whole(path, was)) moveFile(path.c_str(), (path + ".bak").c_str());
  moveFile(t.c_str(), path.c_str());
  return true;
}

static void write(JsonOut& o, const std::map<int, GunUse>& g) {
  o.open('[');
  for (auto& [id, u] : g) o.open('[').num(id).num(u.kills).num(u.heads).num(u.shots).num(u.hits).close(']');
  o.close(']');
}
static void read(const Json& j, std::map<int, GunUse>& g) { for (auto& q : j.list()) g[q[0].i()] = {q[1].i(), q[2].i(), q[3].i(), q[4].i()}; }
static void write(JsonOut& o, const std::map<std::string, Tally>& l) {
  o.open('{');
  for (auto& [k, t] : l) o.key(k).open('[').num(t.matches).num(t.wins).num(t.losses).num(t.kills).num(t.deaths).num(t.heads).num(t.xp).num(std::floor(t.secs)).close(']');
  o.close('}');
}
static void read(const Json& j, std::map<std::string, Tally>& l) { for (size_t i = 0; i < j.keys.size() && i < j.v.size(); i++) { const Json& q = j.v[i]; l[j.keys[i]] = {q[0].i(), q[1].i(), q[2].i(), q[3].i(), q[4].i(), q[5].i(), q[6].i(), q[7].n}; } }

void Career::load(const std::string& d) {
  dir = d;
  Json j;
  if (take(dir + "career.json", j)) {
    since = j["since"].n; last = j["last"].str();
    mvp = j["mvp"].i(); flawless = j["flawless"].i();
    for (int i = 0; i < 4; i++) multi[i] = j["multi"][i].i();
    read(j["guns"], guns); read(j["maps"], maps); read(j["modes"], modes); read(j["days"], days);
  }
  if (since <= 0) since = (double)std::time(nullptr);
  if (take(dir + "history.json", j)) for (auto& q : j["matches"].list()) {
    if (matches.size() >= KEPT) break;
    MatchRec r;
    r.id = q["id"].str(); r.map = q["map"].str(); r.mode = q["mode"].str(); r.at = q["at"].n; r.secs = q["secs"].n;
    if (r.id.empty()) continue;
    r.result = (MatchRec::Result)clampv(q["result"].i(MatchRec::LEFT), 0, 3);
    r.us = q["us"].i(); r.them = q["them"].i(); r.place = q["place"].i(); r.of = q["of"].i();
    r.k = q["k"].i(); r.d = q["d"].i(); r.a = q["a"].i(); r.heads = q["heads"].i(); r.streak = q["streak"].i();
    for (int i = 0; i < 4; i++) r.multi[i] = q["multi"][i].i();
    r.plants = q["plants"].i(); r.cuts = q["cuts"].i(); r.revives = q["revives"].i(); r.mvp = (bool)q["mvp"];
    r.xp = q["xp"].i(); r.dinar = q["dinar"].i(); r.level0 = q["level"][0].i(1); r.level1 = q["level"][1].i(1);
    read(q["guns"], r.guns);
    matches.push_back(std::move(r));
  }
  logf("career: %zu matches kept", matches.size());
}
bool Career::save() const {
  if (dir.empty()) return false;
  JsonOut h;
  h.open('{').key("v").num(1).key("matches").open('[');
  for (auto& r : matches) {
    h.open('{').key("id").str(r.id).key("at").num(std::floor(r.at)).key("secs").num(std::floor(r.secs)).key("map").str(r.map).key("mode").str(r.mode).key("result").num(r.result);
    h.key("us").num(r.us).key("them").num(r.them).key("place").num(r.place).key("of").num(r.of);
    h.key("k").num(r.k).key("d").num(r.d).key("a").num(r.a).key("heads").num(r.heads).key("streak").num(r.streak).key("multi").open('[');
    for (int n : r.multi) h.num(n);
    h.close(']').key("plants").num(r.plants).key("cuts").num(r.cuts).key("revives").num(r.revives).key("mvp").yes(r.mvp);
    h.key("xp").num(r.xp).key("dinar").num(r.dinar).key("level").open('[').num(r.level0).num(r.level1).close(']').key("guns");
    write(h, r.guns);
    h.close('}');
  }
  h.close(']').key("end").yes(true).close('}');
  JsonOut o;
  o.open('{').key("v").num(1).key("since").num(std::floor(since)).key("last").str(last).key("mvp").num(mvp).key("flawless").num(flawless).key("multi").open('[');
  for (int n : multi) o.num(n);
  o.close(']').key("guns"); write(o, guns);
  o.key("maps"); write(o, maps);
  o.key("modes"); write(o, modes);
  o.key("days"); write(o, days);
  o.key("end").yes(true).close('}');
  const bool a = put(dir + "career.json", o.s), b = put(dir + "history.json", h.s);
  return a && b;
}

// ---------------------------------------------------------------- one more
void Career::add(const MatchRec& r) {
  if (r.id.empty() || r.id == last || of(r.id)) return;
  last = r.id;
  const bool full = r.result != MatchRec::LEFT;
  for (Tally* t : {&maps[r.map], &modes[r.mode], &days[dayOf(r.at, "%Y-%m-%d")]}) {
    t->matches += full; t->wins += r.result == MatchRec::WON; t->losses += r.result == MatchRec::LOST;
    t->kills += r.k; t->deaths += r.d; t->heads += r.heads; t->xp += r.xp; t->secs += r.secs;
  }
  for (auto& [id, u] : r.guns) { GunUse& g = guns[id]; g.kills += u.kills; g.heads += u.heads; g.shots += u.shots; g.hits += u.hits; }
  for (int i = 0; i < 4; i++) multi[i] += r.multi[i];
  mvp += r.mvp;
  flawless += r.result == MatchRec::WON && r.d == 0 && r.k >= 10;
  matches.insert(matches.begin(), r);
  if (matches.size() > KEPT) matches.resize(KEPT);
  if (save()) logf("career: %s on %s kept, %d/%d/%d", r.mode.c_str(), r.map.c_str(), r.k, r.d, r.a);
}

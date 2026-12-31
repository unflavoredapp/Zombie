#include "profile.h"
#include "../base/files.h"
#include "armory.h"
#include "../match/chat.h"
#include "../base/log.h"

Profile profile;
const ClassDef CLASSES_[5] = {{"Mechanic", {0, 1, 8}, 3}, {"Scout", {2, 9, 0}, 2}, {"Medic", {2, 1, 9}, 3}, {"Sniper", {5, 10, 6}, 3}, {"Heavy", {3, 7, 4}, 3}};

std::string rankName(int level) {
  const Json& sets = armory.info["pvp"]["SETS"];
  int k = clampv(level, 1, LEVELS) - 1;
  size_t r = 0;
  while (r + 1 < sets.size() && k >= sets[r][1].i(1)) k -= sets[r++][1].i(1);
  static const char* ROMAN[] = {"I", "II", "III", "IV", "V", "VI", "VII", "VIII"};
  return sets[r][1].i(1) < 2 ? sets[r][0].str() : sets[r][0].str() + " " + ROMAN[clampv(k, 0, 7)];
}
const Json& Profile::shop(const char* l) { return armory.info["pvp"][l]; }
const Json& Profile::parts(int s) { static const char* N[4] = {"optic", "muzzle", "grip", "mag"}; return armory.info["parts"][N[s & 3]]; }
int Profile::extra(const Json& o) {
  const std::string& n = o["name"].str();
  if (n == "HP shot") return guns.hp;
  if (n == "SP shots") return guns.sp;
  if (n == "C4") return guns.c4;
  if (n == "Tactical insertion") return guns.insert;
  int i = o["item"].i();
  return guns.blasts(i) ? i : 0;
}
const Json& Profile::c4Gear() {
  static const Json j = Json::parse("{\"name\":\"C4\",\"key\":\"c4\",\"price\":8500,\"level\":10,\"n\":2,\"item\":9008,\"blurb\":\"Two packs. Throw one: it stays on whatever it hits, a wall, a floor, a jeep. Then squeeze the clacker. [E] takes it up again.\"}");
  return j;
}
const Json& Profile::insertGear() {
  static const Json j = Json::parse("{\"name\":\"Tactical insertion\",\"key\":\"insert\",\"n\":1,\"item\":9009,\"blurb\":\"Put it down. You come back where you left it.\"}");
  return j;
}
const Json& Profile::extraAt(int k) {
  if (k == EXTRA_C4) return c4Gear();
  if (k == EXTRA_INSERT) return insertGear();
  const Json& ex = shop("EXTRAS");
  return k >= 0 && k < (int)ex.size() ? ex[(size_t)k] : Json::none();
}
void Profile::wornExtra(int klass, int out[3]) const {
  klass = clampv(klass, 0, 4);
  const Json& sl = shop("SLOTS");
  for (int i = 0; i < 3; i++) out[i] = open(sl[i]) ? pick[klass].extra[i] : 0;
  if (klass != 3) return;
  bool c4 = false, ins = false;
  for (int i = 0; i < 3; i++) { c4 |= out[i] == EXTRA_C4; ins |= out[i] == EXTRA_INSERT; }
  for (int i = 0; i < 3; i++) if (open(sl[i]) && !pick[klass].extra[i]) {
    if (!c4) { out[i] = EXTRA_C4; c4 = true; }
    else if (!ins) { out[i] = EXTRA_INSERT; ins = true; }
  }
}
bool Profile::sub(int k) {
  if (k < 0 || k >= (int)shop("GUNS").size()) return false;
  const GunDef* d = guns.of(shop("GUNS")[k]["gun"].i());
  return d && (d->key == "MP5" || d->key == "HONEY_BADGER");
}
// (five places are everybody's, the three after them the VIPs': game masters always are)
bool Profile::isVip() const { return vip || isGM(name); }
bool Profile::open(const Json& o) const { const Json& sl = shop("SLOTS"); for (int i = 0; i < 3; i++) if (&o == &sl[i]) return isVip(); return !o.has("price") || own.count(o["key"].str()) > 0; }
std::string Profile::why(const Json& o) const {
  if (open(o)) return "Owned";
  if (level() < o["level"].i(1)) return "Level " + std::to_string(o["level"].i(1));
  if (dinar() < o["price"].i()) return "Not enough dinar";
  return "";
}
bool Profile::buy(const Json& o) {
  if (!why(o).empty()) return false;
  spent += o["price"].i();
  own.insert(o["key"].str());
  for (auto& k : o["items"].list()) own.insert(k.str());
  save();
  return true;
}
int Profile::partsOf(int gun) const {
  auto it = setup.find(gun);
  if (it != setup.end() && it->second.parts >= 0) return it->second.parts;
  for (const char* l : {"GUNS", "SIDEARMS"}) for (auto& o : shop(l).list()) if (o["gun"].i() == gun) return (o["fit"].i() & 1 ? 1 : 0) | (o["quiet"] ? 1 << 2 : 0);
  return 0;
}
Kit Profile::kitOf(int k) const {
  k = clampv(k, 0, 4);
  const Pick& p = pick[k];
  Kit o;
  o.klass = k;
  int g = 0;
  bool ok = false;
  for (int i = 0; i < CLASSES_[k].count; i++) if (CLASSES_[k].guns[i] == p.gun && open(shop("GUNS")[p.gun])) ok = true, g = p.gun;
  if (!ok) for (int i = 0; i < CLASSES_[k].count; i++) if (open(shop("GUNS")[CLASSES_[k].guns[i]])) { g = CLASSES_[k].guns[i]; break; }
  o.gun = shop("GUNS")[g]["gun"].i(); o.parts = partsOf(o.gun); o.paint = paintOf(o.gun);
  const Json &sd = shop("SIDEARMS"), &ml = shop("MELEES"), &ex = shop("EXTRAS"), &sl = shop("SLOTS");
  o.side = sd[open(sd[p.side]) ? p.side : 0]["gun"].i(); o.sideParts = partsOf(o.side); o.sidePaint = paintOf(o.side);
  o.melee = ml[open(ml[p.melee]) ? p.melee : 5]["gun"].i();
  o.medic = k == 2; o.sp = open(sl[0]);
  o.ammo = k == 0 ? 1.5f : 1;
  // (a mechanic: one of the two always, the other as well if a slot is open and empty)
  auto gunIn = [&](int x) { Kit::Extra e; if (x < 64 || x >= 128 || !sub(x - 64)) return e; const Json& s = shop("GUNS")[x - 64]; const int id = s["gun"].i(); if (open(s) && id != o.gun) e = {id, 1, partsOf(id), paintOf(id)}; return e; };
  o.five = gunIn(p.five);
  if (k == 0) {
    const int one = p.lay ? guns.plates : guns.ammobox, other = p.lay ? guns.ammobox : guns.plates;
    bool room = false;
    for (int i = 0; i < 3; i++) room |= open(sl[i]) && !p.extra[i];
    // (a gun in the fifth: what he puts down goes into the open slot)
    if (!o.five.item) o.lay[0] = one, o.lay[1] = room ? other : 0; else o.lay[1] = room ? one : 0;
  }
  int n = 0, worn[3];
  wornExtra(k, worn);
  for (int i = 0; i < 3; i++) {
    int x = worn[i];
    if (!x) continue;
    if (x == EXTRA_C4) { if (k == 3 || own.count("c4")) o.extra[n++] = {guns.c4, 2, 0, 0}; continue; }
    if (x == EXTRA_INSERT) { if (k == 3) o.extra[n++] = {guns.insert, 1, 0, 0}; continue; }
    if (x >= 64) { const Kit::Extra e = i ? Kit::Extra() : gunIn(x); if (e.item && e.item != o.five.item) o.extra[n++] = e; continue; }
    if (x < 0 || x >= (int)ex.size()) continue;
    const Json& e = ex[x];
    if (!open(e)) continue;
    if (e.has("ammo")) { o.ammo *= e["ammo"].f(1); continue; }
    if (e["vest"]) continue;
    if (int item = extra(e)) o.extra[n++] = {item, e["n"].i(1), 0, 0};
  }
  return o;
}
void Profile::load(const std::string& path) {
  file = path;
  for (int k = 0; k < 5; k++) pick[k].gun = CLASSES_[k].guns[k == 3 ? 1 : 0];
  Bytes b;
  if (!readFile(path.c_str(), b) || b.empty()) return;
  Json j = Json::parse(std::string_view((const char*)b.data(), b.size()));
  if (!j.has("name")) return;
  fresh = j["name"].str().empty();
  name = j["name"].str();
  xp = (u32)j["xp"].n; spent = (long long)j["spent"].n; extraDinar = (long long)j["extra"].n;
  for (auto& k : j["own"].list()) own.insert(k.str());
  vip = j["vip"].i() != 0;
  clan = j["clan"].str(); clanTag = j["tag"].str();
  clanRank = j["clanRank"].i(1000); clanWins = j["clanWins"].i(); clanLosses = j["clanLosses"].i();
  if (clanTag.size() != 4) clanTag.clear();
  pic = j["pic"].i(); border = j["border"].i(); card = j["card"].i(1); klass = clampv(j["class"].i(), 0, 4);
  for (auto& s : j["setup"].list()) setup[s[0].i()] = {s[1].i(-1), s[2].i()};
  for (size_t k = 0; k < j["pick"].size() && k < 5; k++) { const Json& p = j["pick"][k]; pick[k].gun = p[0].i(); pick[k].side = p[1].i(); pick[k].melee = p[2].i(5); for (int i = 0; i < 3; i++) pick[k].extra[i] = p[3 + i].i(); pick[k].lay = p[6].i() == 1; pick[k].five = p[7].i();
    // (guns that no longer go there: out)
    for (int i = 0; i < 3; i++) if (int& x = pick[k].extra[i]; x >= 64 && (i || x >= 128 || !sub(x - 64))) x = 0;
    if (int& x = pick[k].five; x < 64 || x >= 128 || !sub(x - 64)) x = 0; }
  const Json& t = j["stats"];
  st.kills = t["kills"].i(); st.deaths = t["deaths"].i(); st.assists = t["assists"].i(); st.heads = t["heads"].i(); st.wins = t["wins"].i(); st.losses = t["losses"].i(); st.matches = t["matches"].i(); st.plants = t["plants"].i(); st.cuts = t["cuts"].i(); st.revives = t["revives"].i(); st.best = t["best"].i(); st.secs = t["secs"].n;
  for (auto& g : j["guns"].list()) gunKills[g[0].i()] = g[1].i();
}
void Profile::save() const {
  if (file.empty()) return;
  JsonOut o;
  o.open('{').key("name").str(name).key("xp").num(xp).key("spent").num((double)spent).key("extra").num((double)extraDinar);
  o.key("own").open('['); for (auto& k : own) o.str(k); o.close(']');
  o.key("vip").num(vip);
  o.key("clan").str(clan).key("tag").str(clanTag).key("clanRank").num(clanRank).key("clanWins").num(clanWins).key("clanLosses").num(clanLosses);
  o.key("pic").num(pic).key("border").num(border).key("card").num(card).key("class").num(klass);
  o.key("setup").open('['); for (auto& [g, s] : setup) o.open('[').num(g).num(s.parts).num(s.paint).close(']'); o.close(']');
  o.key("pick").open('['); for (auto& p : pick) { o.open('[').num(p.gun).num(p.side).num(p.melee); for (int e : p.extra) o.num(e); o.num(p.lay); o.num(p.five); o.close(']'); } o.close(']');
  o.key("stats").open('{').key("kills").num(st.kills).key("deaths").num(st.deaths).key("assists").num(st.assists).key("heads").num(st.heads).key("wins").num(st.wins).key("losses").num(st.losses).key("matches").num(st.matches).key("plants").num(st.plants).key("cuts").num(st.cuts).key("revives").num(st.revives).key("best").num(st.best).key("secs").num(st.secs).close('}');
  o.key("guns").open('['); for (auto& [g, n] : gunKills) o.open('[').num(g).num(n).close(']'); o.close(']');
  o.close('}');
  // (never half of it on disk: beside it first, then in its place)
  std::string t = file + ".new";
  if (!writeFile(t.c_str(), o.s.data(), o.s.size())) { logf("profile: not written"); return; }
  moveFile(t.c_str(), file.c_str());
}

#include "profile.h"
#include "../base/files.h"
#include "armory.h"
#include "../base/log.h"

Profile profile;
const ClassDef CLASSES_[5] = {{"Assault", {0, 1, 8}, 3}, {"Scout", {2, 9, 0}, 2}, {"Medic", {2, 1, 9}, 3}, {"Sniper", {5, 10, 6}, 3}, {"Heavy", {3, 7, 4}, 3}};

static u32 needOf(int level) { u32 l = (u32)std::min(50, level); return 15000 + 9000 * l + 500 * l * l; }
LevelAt levelAt(u32 xp) {
  LevelAt o;
  o.into = xp;
  while (o.level < LEVELS && o.into >= needOf(o.level)) o.into -= needOf(o.level++);
  o.need = o.level < LEVELS ? needOf(o.level) : 0;
  return o;
}
u32 xpFor(int level) { u32 n = 0; for (int l = 1; l < level; l++) n += needOf(l); return n; }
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
bool Profile::open(const Json& o) const { return !o.has("price") || own.count(o["key"].str()) > 0; }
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
  o.medic = k == 2;
  o.ammo = k == 0 ? 1.5f : 1;
  int n = 0;
  for (int i = 0; i < 3; i++) {
    if (!open(sl[i]) || !p.extra[i]) continue;
    int x = p.extra[i];
    if (x >= 128) { const Json& s = sd[x - 128]; if (open(s) && s["gun"].i() != o.side) o.extra[n++] = {s["gun"].i(), 1, partsOf(s["gun"].i()), paintOf(s["gun"].i())}; continue; }
    if (x >= 64) { const Json& s = shop("GUNS")[x - 64]; if (open(s) && s["gun"].i() != o.gun) o.extra[n++] = {s["gun"].i(), 1, partsOf(s["gun"].i()), paintOf(s["gun"].i())}; continue; }
    const Json& e = ex[x];
    if (!open(e)) continue;
    if (e.has("ammo")) { o.ammo *= e["ammo"].f(1); continue; }
    if (e["vest"]) continue;
    int item = e["item"].i();
    if (e["name"].str() == "HP shot") item = guns.hp;
    if (e["name"].str() == "SP shots") item = guns.sp;
    if (item == guns.hp || item == guns.sp || item == guns.grenade) o.extra[n++] = {item, e["n"].i(1), 0, 0};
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
  pic = j["pic"].i(); border = j["border"].i(); card = j["card"].i(1); klass = clampv(j["class"].i(), 0, 4);
  for (auto& s : j["setup"].list()) setup[s[0].i()] = {s[1].i(-1), s[2].i()};
  for (size_t k = 0; k < j["pick"].size() && k < 5; k++) { const Json& p = j["pick"][k]; pick[k].gun = p[0].i(); pick[k].side = p[1].i(); pick[k].melee = p[2].i(5); for (int i = 0; i < 3; i++) pick[k].extra[i] = p[3 + i].i(); }
  const Json& t = j["stats"];
  st.kills = t["kills"].i(); st.deaths = t["deaths"].i(); st.assists = t["assists"].i(); st.heads = t["heads"].i(); st.wins = t["wins"].i(); st.losses = t["losses"].i(); st.matches = t["matches"].i(); st.plants = t["plants"].i(); st.cuts = t["cuts"].i(); st.revives = t["revives"].i(); st.best = t["best"].i(); st.secs = t["secs"].n;
  for (auto& g : j["guns"].list()) gunKills[g[0].i()] = g[1].i();
}
void Profile::save() const {
  if (file.empty()) return;
  JsonOut o;
  o.open('{').key("name").str(name).key("xp").num(xp).key("spent").num((double)spent).key("extra").num((double)extraDinar);
  o.key("own").open('['); for (auto& k : own) o.str(k); o.close(']');
  o.key("pic").num(pic).key("border").num(border).key("card").num(card).key("class").num(klass);
  o.key("setup").open('['); for (auto& [g, s] : setup) o.open('[').num(g).num(s.parts).num(s.paint).close(']'); o.close(']');
  o.key("pick").open('['); for (auto& p : pick) { o.open('[').num(p.gun).num(p.side).num(p.melee); for (int e : p.extra) o.num(e); o.close(']'); } o.close(']');
  o.key("stats").open('{').key("kills").num(st.kills).key("deaths").num(st.deaths).key("assists").num(st.assists).key("heads").num(st.heads).key("wins").num(st.wins).key("losses").num(st.losses).key("matches").num(st.matches).key("plants").num(st.plants).key("cuts").num(st.cuts).key("revives").num(st.revives).key("best").num(st.best).key("secs").num(st.secs).close('}');
  o.key("guns").open('['); for (auto& [g, n] : gunKills) o.open('[').num(g).num(n).close(']'); o.close(']');
  o.close('}');
  // (never half of it on disk: beside it first, then in its place)
  std::string t = file + ".new";
  if (!writeFile(t.c_str(), o.s.data(), o.s.size())) { logf("profile: not written"); return; }
  std::remove(file.c_str());
  std::rename(t.c_str(), file.c_str());
}

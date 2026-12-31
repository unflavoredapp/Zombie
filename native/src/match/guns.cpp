#include "guns.h"
#include "craft.h"

Guns guns;

void Guns::load(const Json& j) {
  info = j;
  list.clear(); at.clear();
  struct Extra { const char* key; float pvp, head, power, pen, speed; bool tires; };
  static const Extra X[] = {{"AK47", 0.63f, 1.08f, 2, 0.62f, 715, false}, {"M4A1", 0.72f, 1.08f, 1.6f, 0.7f, 880, false}, {"MP5", 0.8f, 1.08f, 1, 0.22f, 400, true}, {"SAK21", 0.65f, 1.08f, 2, 0.62f, 730, false}, {"HONEY_BADGER", 0.67f, 1.08f, 1.75f, 0.6f, 640, true},
      {"PISTOL", 0.72f, 1.08f, 1, 0.22f, 360, true}, {"G34", 0.76f, 1.08f, 1.05f, 0.32f, 375, true}, {"REVOLVER", 0.42f, 1.08f, 1.7f, 0.4f, 440, true}, {"DEAGLE", 0.32f, 1.08f, 2.3f, 0.5f, 470, true}, {"H6", 0.5f, 1.7f, 2.4f, 0.8f, 860, false},
      {"HUNTING_RIFLE", 0.42f, 2.6f, 3.2f, 0.92f, 820, false}, {"CROSSBOW", 0.42f, 2.2f, 1.3f, 0.6f, 110, false}, {"SHOTGUN", 0.28f, 1.08f, 0.9f, 0.1f, 400, false}, {"DB_SHOTGUN", 0.34f, 1.08f, 0.9f, 0.1f, 400, false}, {"AA12", 0.235f, 1.08f, 0.9f, 0.1f, 400, false}, {"AT_RIFLE", 0.5f, 2, 6, 1, 1000, false}};
  for (auto& w : j["weapons"].list()) {
    int id = w["id"].i();
    const Json& s = j["stats"][std::to_string(id)];
    GunDef d;
    d.id = id; d.key = w["key"].str();
    const Json& nm = j["names"][std::to_string(id)];
    d.name = nm.kind == Json::STR ? nm.str() : d.key;
    for (auto& [k, n] : {std::pair{"GRENADE", "Frag grenade"}, {"CLAYMORE", "Claymore"}, {"BETTY", "Bouncing betty"}, {"PIPEBOMB", "Pipe bomb"}, {"MOLOTOV", "Molotov"}}) if (d.key == k) d.name = n;
    if (s.kind == Json::MAP) {
      d.slot = s["slot"].i(); d.damage = s["damage"].f(); d.rate = s["rate"].f(0.1f); d.mag = s["mag"].i(); d.reload = s["reload"].f(2); d.each = (bool)s["reloadEach"]; d.autoReload = (bool)s["autoReload"]; d.pellets = std::max(1, s["pellets"].i(1)); d.spread = s["spread"].f(); d.hipSpread = s["hipSpread"].f();
      d.moveSpread = s["moveSpread"].f(); d.recoil = s["recoil"].f(); d.range = s["range"].f(100); d.auto_ = (bool)s["auto"]; d.melee = (bool)s["melee"]; d.altDamage = s["altDamage"].f(); d.altRate = s["altRate"].f(1); d.swing = s["swing"].f(0.12f); d.quiet = (bool)s["quiet"]; d.pierce = s["pierce"].i(1); d.sound = s["sound"].str();
      if (s["rocket"].kind == Json::MAP) { d.rocketSpeed = s["rocket"]["speed"].f(); d.rocketRadius = s["rocket"]["radius"].f(); if (d.rocketSpeed > 0) d.speed = d.rocketSpeed; }
    }
    d.thrown = w["kind"].str() == "throw";
    for (auto& e : X) if (d.key == e.key) { d.pvp = e.pvp; d.head = e.head; d.power = e.power; d.pen = e.pen; d.speed = e.speed; d.tires = e.tires; }
    at[id] = (int)list.size();
    list.push_back(d);
  }
  for (auto& w : j["list"].list()) { auto it = at.find(w["id"].i()); if (it != at.end()) list[it->second].hole = w["hole"].f(1); }
  for (auto& m : j["pvp"]["MELEES"].list()) { auto it = at.find(m["gun"].i()); if (it != at.end()) list[it->second].pvp = m["x"].f(1); }
  static const char* S[4] = {"optic", "muzzle", "grip", "mag"};
  for (int s = 0; s < 4; s++) for (int k = 0; k < 4; k++) {
    const Json& p = j["parts"][S[s]][k];
    auto rd = [](const Json& f) { PartsFx x; x.aim = f["aim"].f(1); x.hip = f["hip"].f(1); x.move = f["move"].f(1); x.kick = f["kick"].f(1); x.reload = f["reload"].f(1); x.mag = f["mag"].f(1); x.dmg = f["dmg"].f(1); return x; };
    part[s][k].fx = rd(p["fx"]); part[s][k].low = rd(p["prone"]);
  }
  // (a red dot's own effect)
  part[0][1].fx.aim = 0.6f;
  fists = id("FISTS"); knife = id("KNIFE"); grenade = id("GRENADE"); ak = id("AK47");
  claymore = id("CLAYMORE"); betty = id("BETTY"); pipe = id("PIPEBOMB"); rpg = id("RPG");
  hp = 9001; sp = 9002;
  // ---- what vehicles are armed with, and what else of theirs kills
  mounted.assign(CI_WRECK - CI_HEAVY + 1, {});
  auto mount = [&](int id_, const char* name, float damage, float rate, float spread, float range, float power, float hole) -> GunDef& {
    GunDef& g = mounted[(size_t)(id_ - CI_HEAVY)];
    g.id = id_; g.key = name; g.name = name; g.damage = damage; g.rate = rate; g.spread = g.hipSpread = spread; g.range = range; g.power = power; g.hole = hole; g.auto_ = true; g.pvp = 1; g.head = 1.5f; g.pierce = 2; g.speed = 860; g.pen = 0.8f;
    return g;
  };
  mount(CI_HEAVY, "Heavy machine gun", 34, 7 / 60.0f, 0.0036f, 800, 3.0f, 1.9f);
  mount(CI_DOOR, "Minigun", 15, 2 / 60.0f, 0.0100f, 650, 1.8f, 1.2f);
  mount(CI_COAX, "Coaxial gun", 22, 5 / 60.0f, 0.0030f, 700, 2.0f, 1.3f);
  { GunDef& g = mount(CI_CANNON, "Tank cannon", 0, 0.5f, 0.0012f, 900, 5, 3); g.rocketSpeed = g.speed = 230; g.rocketRadius = 7.2f; g.drop = 5; g.boom = 235; g.crater = 2.3f; g.auto_ = false; }
  { GunDef& g = mount(CI_ROCKETS, "Rockets", 0, 9 / 60.0f, 0.0075f, 800, 4, 2); g.rocketSpeed = g.speed = 135; g.rocketRadius = 4.8f; g.drop = 2; g.boom = 130; g.crater = 1.35f; }
  mount(CI_CHAIN, "Chain gun", 40, 6 / 60.0f, 0.0050f, 800, 3.4f, 2.2f);
  { GunDef& g = mount(CI_GUIDED, "Guided missile", 0, 1.0f, 0.001f, 900, 4, 2); g.rocketSpeed = g.speed = 110; g.rocketRadius = 5; g.boom = 160; g.crater = 1.6f; }
  mount(CI_JETGUN, "Autocannon", 27, 2 / 60.0f, 0.0060f, 900, 3.2f, 2.0f);
  mount(CI_RAM, "Run over", 0, 1, 0, 0, 3, 0); mount(CI_WRECK, "Explosion", 0, 1, 0, 0, 4, 0);
  // (a scoped rifle reaches across the valley)
  for (auto& g : list) if (g.key == "HUNTING_RIFLE" || g.key == "H6" || g.key == "AT_RIFLE") g.range = std::max(g.range, 420.0f);
}
PartsFx Guns::fx(int bits, bool low) const {
  PartsFx o;
  if (!bits) return o;
  auto by = [&](const PartsFx& f) { o.aim *= f.aim; o.hip *= f.hip; o.move *= f.move; o.kick *= f.kick; o.reload *= f.reload; o.mag *= f.mag; o.dmg *= f.dmg; };
  for (int s = 0; s < 4; s++) { int k = (bits >> (s * 2)) & 3; if (k) { by(part[s][k].fx); if (low) by(part[s][k].low); } }
  return o;
}
bool Guns::takes(int gun, int slot, int k) const {
  if (!k) return true;
  static const char* S[4] = {"optic", "muzzle", "grip", "mag"};
  for (auto& v : info["takes"][std::to_string(gun)][S[slot]].list()) if (v.i() == k) return true;
  return false;
}

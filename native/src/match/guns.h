// What every weapon does, and how those who hold them stand up to it (numbers out of the armory's own table).
#pragma once
#include "../base/json.h"
#include "../base/vec.h"
#include <unordered_map>

struct GunDef {
  int id = 0, slot = 0, mag = 0, pellets = 1, pierce = 1;
  std::string key, name, sound;
  float damage = 0, rate = 0.1f, reload = 2, spread = 0, hipSpread = 0, moveSpread = 0, recoil = 0, range = 100, altDamage = 0, altRate = 1, swing = 0.12f;
  bool each = false, autoReload = false, auto_ = false, melee = false, quiet = false, tires = false, thrown = false;
  float pvp = 1, head = 1.08f, power = 1, pen = 0.22f, speed = 700, hole = 1;
  float rocketSpeed = 0, rocketRadius = 0, drop = 3, boom = 190, crater = 0;   // (how fast it comes down; how much its burst does, how large a hole it makes: 0, as large as that is usual)
  float carryX = 1;  // (a light one is run with faster)
};
struct PartsFx { float aim = 1, hip = 1, move = 1, kick = 1, reload = 1, mag = 1, dmg = 1; };

class Guns {
 public:
  void load(const Json& info);
  const GunDef* of(int id) const { if (id >= 9101 && id < 9101 + (int)mounted.size()) return &mounted[(size_t)id - 9101]; auto it = at.find(id); return it == at.end() ? nullptr : &list[it->second]; }
  int id(std::string_view key) const { for (auto& g : list) if (g.key == key) return g.id; return 0; }
  PartsFx fx(int parts, bool low) const;
  int magOf(const GunDef& d, int parts) const { return d.mag > 2 ? (int)std::lround(d.mag * fx(parts, false).mag) : d.mag; }
  bool takes(int gun, int slot, int k) const;
  std::vector<GunDef> list, mounted;     // mounted: what vehicles are armed with (craft.h's CraftItem)
  Json info;
  // those the game itself asks for
  int fists = 0, knife = 0, grenade = 0, hp = 0, sp = 0, zap = 9003, torch = 9004, ammobox = 9005, plates = 9006, spy = 9007, c4 = 9008, insert = 9009, rpg = 0, ak = 0, claymore = 0, betty = 0, pipe = 0;
  bool sets(int item) const { return item && (item == claymore || item == betty); }                      // put down, not thrown
  bool lays(int item) const { return item && (item == ammobox || item == plates); }                      // a mechanic's: put down for his own side
  bool placed(int item) const { return sets(item) || lays(item) || item == insert; }
  // what the armory has no table for: made by the game itself (nullptr: nothing of that kind)
  const char* made(int item) const { return !item ? nullptr : item == zap ? "Defibrillator" : item == torch ? "Blowtorch" : item == ammobox ? "Ammo box" : item == plates ? "Armor plates" : item == spy ? "Binoculars" : item == c4 ? "C4" : item == insert ? "Tactical insertion" : nullptr; }
  bool blasts(int item) const { return item && (item == grenade || item == pipe || item == c4 || sets(item) || item == 9110 /* CI_WRECK */); }

 private:
  std::unordered_map<int, int> at;
  struct Part { PartsFx fx, low; } part[4][4];
};
extern Guns guns;

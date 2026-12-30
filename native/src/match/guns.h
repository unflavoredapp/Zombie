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
  float rocketSpeed = 0, rocketRadius = 0;
  float carryX = 1;  // (a light one is run with faster)
};
struct PartsFx { float aim = 1, hip = 1, move = 1, kick = 1, reload = 1, mag = 1, dmg = 1; };

class Guns {
 public:
  void load(const Json& info);
  const GunDef* of(int id) const { auto it = at.find(id); return it == at.end() ? nullptr : &list[it->second]; }
  int id(std::string_view key) const { for (auto& g : list) if (g.key == key) return g.id; return 0; }
  PartsFx fx(int parts, bool low) const;
  int magOf(const GunDef& d, int parts) const { return d.mag > 2 ? (int)std::lround(d.mag * fx(parts, false).mag) : d.mag; }
  bool takes(int gun, int slot, int k) const;
  std::vector<GunDef> list;
  Json info;
  // those the game itself asks for
  int fists = 0, knife = 0, grenade = 0, hp = 0, sp = 0, ak = 0, claymore = 0, betty = 0, pipe = 0;
  bool sets(int item) const { return item && (item == claymore || item == betty); }                      // put down, not thrown
  bool blasts(int item) const { return item && (item == grenade || item == pipe || sets(item)); }

 private:
  std::unordered_map<int, int> at;
  struct Part { PartsFx fx, low; } part[4][4];
};
extern Guns guns;

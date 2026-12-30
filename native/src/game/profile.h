// Who the player is: name, experience, dinar, what they own and how it is set up. Kept in data/profile.json beside the game.
#pragma once
#include "../base/json.h"
#include "../match/match.h"
#include <map>
#include <set>

struct LevelAt { int level = 1; u32 into = 0, need = 1; float frac() const { return need ? (float)into / need : 1; } };
LevelAt levelAt(u32 xp);
u32 xpFor(int level);                    // all of it, up to this level
std::string rankName(int level);
constexpr int LEVELS = 119;

struct ClassDef { const char* name; int guns[3]; int count; };  // (places in the shop's list of guns)
extern const ClassDef CLASSES_[5];

struct Profile {
  std::string name;
  u32 xp = 0;
  long long spent = 0, extraDinar = 0;
  std::set<std::string> own;
  int pic = 0, border = 0, card = 1, klass = 0;
  struct Setup { int parts = -1, paint = 0; };
  std::map<int, Setup> setup;            // by weapon
  struct Pick { int gun = 0, side = 0, melee = 5, extra[3] = {0, 0, 0}; } pick[5];
  struct { int kills = 0, deaths = 0, assists = 0, heads = 0, wins = 0, losses = 0, matches = 0, plants = 0, cuts = 0, revives = 0, best = 0; double secs = 0; } st;
  std::map<int, int> gunKills;
  bool fresh = true;                     // nothing on disk yet: they are asked for a name

  void load(const std::string& path);
  void save() const;
  long long dinar() const { return (long long)(xp / 10) + extraDinar - spent; }
  int level() const { return levelAt(xp).level; }
  // ---- the shop's lists (out of the weapons' own file)
  static const Json& shop(const char* list);        // GUNS, SIDEARMS, MELEES, EXTRAS, SLOTS, CAMOS, PICS, BORDERS, CARDS, PACKS
  static const Json& parts(int slot);               // optic muzzle grip mag
  bool open(const Json& o) const;                   // may it be used
  std::string why(const Json& o) const;             // why it may not be bought ("" - it may)
  bool buy(const Json& o);
  int partsOf(int gun) const;                       // as it is set up (what it comes with, when nobody has touched it)
  int paintOf(int gun) const { auto it = setup.find(gun); return it == setup.end() ? 0 : it->second.paint; }
  Kit kitOf(int klass) const;                       // what they go in with

 private:
  std::string file;
};
extern Profile profile;

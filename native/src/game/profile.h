// Who the player is: name, experience, dinar, what they own and how it is set up. Kept in data/profile.json beside the game.
#pragma once
#include "../base/json.h"
#include "../match/level.h"
#include "../match/match.h"
#include <map>
#include <set>

std::string rankName(int level);

struct ClassDef { const char* name; int guns[3]; int count; };  // (places in the shop's list of guns)
extern const ClassDef CLASSES_[5];

struct Profile {
  std::string name;
  std::string clan, clanTag;             // what our clan is called, its tag (clans.h has all the rest of it)
  int clanRank = 1000, clanWins = 0, clanLosses = 0;
  u32 xp = 0;
  long long spent = 0, extraDinar = 0;
  std::set<std::string> own;
  int pic = 0, border = 0, card = 1, klass = 0;
  struct Setup { int parts = -1, paint = 0; };
  std::map<int, Setup> setup;            // by weapon
  struct Pick { int gun = 0, side = 0, melee = 5, extra[3] = {0, 0, 0}, lay = 0, five = 0; } pick[5];   // five: 64 + a submachine gun in the fifth slot (0: what the class has there).   // lay: what a mechanic always has (0 the ammo box, 1 the plates)
  struct { int kills = 0, deaths = 0, assists = 0, heads = 0, wins = 0, losses = 0, matches = 0, plants = 0, cuts = 0, revives = 0, best = 0; double secs = 0; } st;
  std::map<int, int> gunKills;
  bool vip = false;                      // (as it is kept; whether they are one: isVip)
  bool isVip() const;
  bool fresh = true;                     // nothing on disk yet: they are asked for a name

  void load(const std::string& path);
  void save() const;
  long long dinar() const { return (long long)(xp / 10) + extraDinar - spent; }
  int level() const { return levelAt(xp).level; }
  bool inClan() const { return !clanTag.empty() && !clan.empty(); }
  std::string shown() const { return inClan() ? name + "  [" + clanTag + "]" : name; }
  // ---- the shop's lists (out of the weapons' own file)
  static const Json& shop(const char* list);        // GUNS, SIDEARMS, MELEES, EXTRAS, SLOTS, CAMOS, PICS, BORDERS, CARDS, PACKS
  static const Json& parts(int slot);               // optic muzzle grip mag
  static int extra(const Json& o); static bool sub(int k);   // is that one of GUNS a submachine gun: any class may carry one in slot 5 or 6
  //                  // what one of EXTRAS puts into a slot (0: nothing the matches have by now)
  static constexpr int EXTRA_C4 = 32, EXTRA_INSERT = 33;   // past the packed list: C4 is bought, the insertion is the sniper's
  static const Json& c4Gear();
  static const Json& insertGear();
  static const Json& extraAt(int k);               // one of EXTRAS, or C4, or the insertion
  void wornExtra(int klass, int out[3]) const;      // what sits in slots 6, 7 and 8, sniper defaults included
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

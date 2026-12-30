// The others, by name: what the bots have earned so far among themselves and with us (data/players.json). All of them began at level 1.
#pragma once
#include "profile.h"
#include <unordered_map>

struct Soul { u32 xp = 0; int kills = 0, deaths = 0, wins = 0; };
struct Seat { std::string name; int team = 0, kills = 0, deaths = 0; bool up = true; };   // a place in a room that is taken
class People {
 public:
  void load(const std::string& path);
  void save();
  Soul& of(const std::string& name) { dirty = true; return all[name]; }
  int level(const std::string& name) const { auto it = all.find(name); return it == all.end() ? 1 : levelAt(it->second.xp).level; }
  u32 xpOf(const std::string& name) const { auto it = all.find(name); return it == all.end() ? 0 : it->second.xp; }
  std::vector<std::pair<std::string, Soul>> best(size_t n) const;
  std::vector<std::string> names;                     // everybody there is
  std::string someone(Rng& r, const std::vector<Seat>& but) const;

 private:
  std::unordered_map<std::string, Soul> all;
  std::string file;
  bool dirty = false;
};
extern People people;

// a match in the list: it goes on whether we look or not (told in figures, not played out)
struct RoomOf {
  std::string name, map;
  int mode = 0, most = 16;
  float skill = 0.5f, clock = 480, next = 1, over = 0;
  int score[2] = {0, 0};
  std::vector<Seat> who;
  bool mine = false;
  int goal() const { return mode == M_FFA ? 25 : mode == M_BOMB ? 5 : 75; }
  int players() const { return (int)who.size(); }
  void fill(Rng& r, int n);
  void begin(Rng& r);
  void step(float dt, Rng& r);
};

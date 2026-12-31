// The others, by name: what the bots have earned so far among themselves and with us (data/players.json). All of them began at level 1.
#pragma once
#include "profile.h"
#include <algorithm>
#include <ctime>
#include <functional>
#include <map>
#include <unordered_map>

struct Soul { u32 xp = 0; int kills = 0, deaths = 0, wins = 0, heads = 0, matches = 0, vip = 0; double vipTill = 0, ban = 0, mute = 0; };   // (until when, 0: a VIP for good, not banned, not muted)
struct Seat { std::string name; int team = 0, kills = 0, deaths = 0; bool up = true; int row = 0; };   // a place in a room that is taken
class People {
 public:
  void load(const std::string& path);
  void save();
  Soul& of(const std::string& name) { dirty = true; return all[name]; }
  Soul soul(const std::string& name) const { auto it = all.find(name); return it == all.end() ? Soul{} : it->second; }
  int level(const std::string& name) const { auto it = all.find(name); return it == all.end() ? 1 : levelAt(it->second.xp).level; }
  u32 xpOf(const std::string& name) const { auto it = all.find(name); return it == all.end() ? 0 : it->second.xp; }
  std::vector<std::pair<std::string, Soul>> best(size_t n) const;
  std::vector<std::string> gold;                      // who of them is a VIP
  void vip(const std::string& name, bool is, double till = 0) { Soul& s = of(name); s.vip = is; s.vipTill = is ? till : 0; golden(); }
  std::map<std::string, Soul> was;                    // what those had who have been set back to nothing
  std::vector<std::string> out;                       // who of them is banned
  void outs() { out.clear(); for (auto& [n, s] : all) if (s.ban > 0) out.push_back(n); }
  bool banned(const std::string& n) const { return !out.empty() && std::find(out.begin(), out.end(), n) != out.end(); }
  bool muted(const std::string& n) const { auto it = all.find(n); return it != all.end() && it->second.mute > 0 && it->second.mute > (double)std::time(nullptr); }
  void golden() { gold.clear(); for (auto& [n, s] : all) if (s.vip) gold.push_back(n); }
  std::vector<std::string> names;                     // everybody there is
  void open(std::vector<std::string> old);            // (as words.json has them: most are called something else by now, and what they had earned goes with them)
  std::string now(const std::string& n) const { auto it = renamed.find(n); return it == renamed.end() ? n : it->second; }
  std::function<bool(const std::string&)> taken;      // is somebody in a room already
  std::vector<std::string> liked;                     // (our friends are about a little more than others)
  // what is worth a word: somebody has come up a level, won, lost, or cannot be stopped
  enum Kind { ROSE, WON, LOST, STREAK };
  struct Heard { Kind kind; std::string who; int k = 0, room = -1; };
  std::vector<Heard> heard;
  void give(const std::string& name, Soul& s, u32 xp) { int was = levelAt(s.xp).level; s.xp += xp; int is = levelAt(s.xp).level; if (is > was) heard.push_back({ROSE, name, is}); }
  std::string someone(Rng& r, const std::vector<Seat>& but) const;

 private:
  std::unordered_map<std::string, Soul> all;
  std::unordered_map<std::string, std::string> renamed;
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
  float ebb = 0, bled = 0;              // (the big war: which side holds more of it just now; the ticket that costs)
  std::vector<Seat> who;
  bool mine = false;
  int no = -1;                          // its place in the list
  bool fresh = false; int side = 0;     // (not a match that is on: who is to be in one that begins now, and which side is ours)
  int goal() const { return mode == M_FFA ? 25 : mode == M_BOMB ? 5 : mode == M_WAR ? most * 6 : 75; }
  int players() const { return (int)who.size(); }
  void fill(Rng& r, int n);
  void begin(Rng& r);
  void step(float dt, Rng& r);
};

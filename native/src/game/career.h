// What has been played, match by match, and what it adds up to. Kept beside the profile in data/career.json (the sums) and data/history.json (the last matches):
// data/profile.json stays as it always was, so a version that knows nothing of these two still reads it.
#pragma once
#include "../base/json.h"
#include <map>

struct GunUse { int kills = 0, heads = 0, shots = 0, hits = 0; };
struct MatchRec {
  enum Result : u8 { LOST, WON, DRAWN, LEFT } result = LEFT;
  std::string id, map, mode;
  double at = 0, secs = 0;                      // when it ended (seconds since 1970), how long we were in it
  int us = 0, them = 0, place = 0, of = 0;      // the score; which of how many we were
  int k = 0, d = 0, a = 0, heads = 0, streak = 0, multi[4] = {0, 0, 0, 0};   // multi: doubles, triples, quads, pentas - each kill in only the largest of them
  int plants = 0, cuts = 0, revives = 0, xp = 0, dinar = 0, level0 = 1, level1 = 1;
  bool mvp = false;
  std::map<int, GunUse> guns;                   // by weapon (0: something fell on them)
  float kd() const { return k / (float)std::max(1, d); }
};
struct Tally { int matches = 0, wins = 0, losses = 0, kills = 0, deaths = 0, heads = 0, xp = 0; double secs = 0; };

class Career {
 public:
  static constexpr size_t KEPT = 200;
  std::vector<MatchRec> matches;                // the newest in front
  std::map<std::string, Tally> maps, modes, days;
  std::map<int, GunUse> guns;
  int mvp = 0, multi[4] = {0, 0, 0, 0}, flawless = 0;
  double since = 0;                             // when this began to be kept
  void load(const std::string& dir);            // (with its last \)
  void add(const MatchRec& r);                  // ...and onto the disk with it. The same one twice counts once
  const MatchRec* of(const std::string& id) const { for (auto& r : matches) if (r.id == id) return &r; return nullptr; }

 private:
  std::string dir, last;
  bool save() const;
};
extern Career career;
std::string dayOf(double at, const char* how);  // a moment, written as strftime does

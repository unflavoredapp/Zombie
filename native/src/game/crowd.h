// Those who watch a game master play: they have no place in the match, they come and go, and they have something to say about what they see - some of them
// nothing but praise, the others nothing but faults.
#pragma once
#include "people.h"
#include "../match/match.h"
#include "../base/rng.h"
#include <deque>

struct ChatLine;
class Crowd {
 public:
  enum What { COMES, KILL, HEAD, ROW, DOWN, RELOAD, MISSES, QUIET, HEARS, LEAVES, WHATS };
  struct One { std::string name; bool fan = false; double till = 0, talkT = 0; };
  std::vector<One> here;                       // the newest last
  float since = 99;                            // since one of them came or went
  void begin(bool on);                         // on: there is a game master to look at
  void tick(float dt, const std::vector<Player>& in, std::deque<ChatLine>& chat);
  void sees(What w, int n = 0, const std::string& by = "");   // n: how many in a row, rounds left, percent
  void hears(const std::string& text);
  std::vector<std::string> were() const;       // whoever stayed long enough to have an opinion

 private:
  struct Due { double at; std::string who, text; };
  void say(One& o, What w, int n, const std::string& by, double in);
  std::vector<Due> dues;
  std::vector<std::string> seen;
  std::deque<const char*> lately;
  double t = 0, nextCome = 0, nextQuiet = 0, saidT = -9;
  bool on = false;
  int most = 5;
  Rng rng{3};
};
extern Crowd crowd;

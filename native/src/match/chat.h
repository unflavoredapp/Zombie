// What the bots write to each other: about what has just happened to them and nothing else. A line is thought of as it happens and sent as long after as it
// takes to type, or not at all if it is no longer so.
#pragma once
#include "../base/json.h"
#include "../base/rng.h"
#include <deque>
#include <functional>
#include <unordered_map>
#include <unordered_set>

class Match;
struct Player;
// what somebody is like when they write: always the same for their name
enum Nature : u8 { GLAZES, TRASHES, BAITS, CHALLENGES, PICKS, CHILLS, NATURES };
Nature natureOf(const std::string& name);
bool isGM(const std::string& name);                         // has the tag of a game master
class Chat {
 public:
  void load(const Json& words, const std::string& map);
  void begin(Match* m);
  void tick();                                              // a sixtieth of a second
  void fell(Player& p, Player* by, bool head, bool blast);  // p is down
  void helped(Player& p, Player& by);                       // a medic has brought p back
  void round(int won);
  void armed(Player* p, const std::string& where);
  void hands(Player& p, bool arming);
  void dropped(vec3 at);
  void alone(int team, int left);
  void over();
  void front(int team, const std::string& letter);          // one of the places is theirs now
  void hear(Player& from, const std::string& text);         // a person has written something
  void watched(int who);                                    // a game master who only looks on has turned to him
  std::string place(vec3 p) const;                          // what that is called here ("": nothing)
  bool on = true;
  struct Place { float x0, z0, x1, z1; std::string name; };
  const std::vector<Place>& named() const { return places; }

 private:
  struct Words { std::string n, p, g; int k = 0, h = 0; };
  bool say(Player* p, const char* what, const Words& w, float odds, std::function<bool()> still = nullptr);
  Player* one(int team, const std::function<bool(Player&)>& f = nullptr);
  static std::string shorter(const std::string& name);
  std::string gun(const Player& p) const;
  float sore(const Player& p) const;
  struct Line { int who; std::string text; bool team; double at; std::function<bool()> still; };
  std::deque<Line> queue;
  std::unordered_map<std::string, std::vector<std::string>> lines;
  std::unordered_set<std::string> team, hot;
  std::vector<Place> places;
  struct Of { double talkT = 0, stoodT = 0; vec3 stood; int runs = 0, calledFoe = 255; bool toldHurt = false; std::string last; };
  std::vector<Of> of;
  std::unordered_map<u32, int> nemesis;
  double said = 0, seenT[2] = {-9, -9};
  double calmT = -9, eyesT = -99;                           // until when nobody dares; when he was last remarked on
  bool met = false;                                         // they know that a game master plays
  std::string of_(const char* what, const Player& p) const; // (that list, as somebody of his nature has it)
  Match* m = nullptr;
  Rng rng{7};
  int ticks = 0;
};

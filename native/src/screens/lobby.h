// The lobby: the rooms there are, a room, the shop, the inventory, oneself.
#pragma once
#include "parts.h"
#include "../game/hud.h"
#include "../game/people.h"
#include "../game/clans.h"
#include "../game/career.h"
#include "../base/rng.h"

class Lobby {
 public:
  void open();
  void back();                       // out of a match
  void draw(float dt, bool& sets);
  void live(float dt);               // the others go on, whatever is shown
  void dev(const std::string& c, const std::string& a, const std::string& b);
  int where() const { return page; }
  void clanPage() { page = CLAN; cl.tab = 2; cl.see = -1; }              // (after a war)
  void show(const std::string& n) { if (page == SHOP || page == STORE) page = ROOMS; meet(n); }   // somebody's profile

 private:
  enum Page { ROOMS, ROOM, SHOP, STORE, SELF, RANKS, NAME, CLAN } page = ROOMS;
  int tab = 0;                       // of the rooms: list, map, own
  std::vector<RoomOf> rooms;
  int look_ = -1, in = -1, rankTab = 0;
  float saveT = 0;
  float t = 0;
  std::string name;
  bool nameFocus = true;
  bool modes[4] = {true, true, true, true};
  std::vector<bool> maps;
  int newMode = 0, newMap = 0, newMost = 1, newMany = 2, newSkill = 1;
  std::string newName;
  bool newFocus = false;
  void top(bool& sets);
  void left();
  void list(Box b);
  void choose(Box b);
  void create(Box b);
  void room(Box b);
  void naming();
  void self(Box b);                  // (self.cpp: the player's own profile)
  void overview(Box b);
  void matches(Box b);
  void oneMatch(Box b, const MatchRec& m);
  int selfTab = 0, selfMode = 0;
  std::string selfAt;                // which match is open ("": the list of them)
  Scroll selfGuns, selfList, selfUse;
  void ranks(Box b);
  // ---- the clans' page (clan.cpp)
  struct {
    int tab = 0, see = -1;                       // what of ours is open; which of the others is looked at
    bool making = false;                         // one is being founded, or ours gets another emblem
    Emblem draft;
    std::string name, tag, motto, find, guest, say, man;                       // man: who of it is picked
    bool nameF = false, tagF = false, mottoF = false, findF = false, guestF = false, sayF = false;
    int entry = 1, from = 1, sure = 0, mode = 0;                               // sure: what has been pressed once; mode: of the next war
    float sureT = 0;
    float seekT = -1, need = 0;                  // a war is being looked for
    int foe = -1, found = -1;
    std::vector<std::string> us, them;
    Scroll list, men, log, on, wars, said, signs;
    size_t talkN = 0;
  } cl;
  bool twice(Box b, const char* t, int what, float size = 13);
  float manAt(float x, float y, const std::string& n, float size, float most, bool tag = false, Ink c = {});
  void clan(Box b);
  void clanHead(Box h, const Clan& c);
  void clanHome(Box b, const Clan& c);
  void clanMen(Box b, const Clan& c);
  void clanWars(Box b, const Clan& c);
  void clanWarOn(Box b);
  void clanList(Box b, bool joins);
  void clanNone(Box b);
  void clanOther(Box b);
  void clanTalk(Box b, const Clan& c);
  void clanMake(Box b);
  void seekWar(int foe);
  void seekRanked(float dt);
  void best(Box b);
  void shop(Box b, bool own, float dt);
  void page_(int which) { page = which == 0 ? SHOP : which == 1 ? STORE : ROOMS; if (which < 2) shopPick = -1; }  // out of the window, or to its other half
  void go(const RoomOf& r);
  void watch(const RoomOf& r, std::string whom = "");   // only to look on: whom first (nobody: whoever does best)
  void quick();
  void fresh();
  int shopTab = 0, shopClass = 0, shopPick = -1, storeSlot = 0;
  Scroll roomScroll[2];
  Scroll shopScroll, rankScroll, partScroll;
  std::string note; float noteT = 9;
  // ---- the others (people.cpp)
  Rng rng{(u64)1};
  std::string who;                   // whose profile lies over it all ("": nobody's)
  float whoA = 0, talkA = 0;
  bool whoTalks = false, sure = false;
  int up[2] = {-1, -1}, upWas[2] = {0, 0};   // which tab of the two bars at the foot stands open
  float upA[2] = {0, 0};
  std::string with, threadOf;        // whose letters are open
  size_t threadN = 0, channelN = 0;
  std::vector<std::vector<std::string>> channelRows;   // what is said out loud, as wide as there is room for
  std::string channelLast, sayText, addText, talkText;
  bool sayFocus = false, addFocus = false, talkFocus = false;
  Scroll channelScroll, playScroll, hereScroll, friendScroll, talkScroll, threadScroll;
  std::string toast; float toastT = 9;
  void meet(const std::string& n);   // their profile, please
  void join(const std::string& n);
  const RoomOf* roomOf(const std::string& n) const;
  std::string whereIs(const std::string& n, Ink& c) const;
  void thread(Box b, const std::string& n);
  bool footTakes(float x, float w);
  void foot(float x, float w, float dt);
  void person(float dt);
  static std::string mapPic(const std::string& id);
  static void sweep(Box b, const char* pic, float grey = 0, Ink c = {}, float zoom = 1);
};
extern Lobby lobby;
struct MapOf { const char* id; std::vector<int> modes; };
extern const std::vector<MapOf> MAPS;   // those that are in this version

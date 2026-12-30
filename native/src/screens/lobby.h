// The lobby: the rooms there are, a room, the shop, the inventory, oneself.
#pragma once
#include "parts.h"

struct RoomOf { std::string name; int mode = 0; std::string map; int players = 0, most = 16; float along = 0; int score[2] = {0, 0}; std::vector<std::string> who[2]; float skill = 0.5f; bool mine = false; };
class Lobby {
 public:
  void open();
  void back();                       // out of a match
  void draw(float dt, bool& sets);
  void dev(const std::string& c, const std::string& a, const std::string& b);

 private:
  enum Page { ROOMS, ROOM, SHOP, STORE, SELF, RANKS, NAME } page = ROOMS;
  int tab = 0;                       // of the rooms: list, map, own
  std::vector<RoomOf> rooms;
  int look_ = -1, in = -1;
  float t = 0;
  std::string name;
  bool nameFocus = true;
  bool modes[3] = {true, true, true};
  std::vector<bool> maps;
  int newMode = 0, newMap = 0, newMost = 1, newSkill = 1;
  std::string newName;
  bool newFocus = false;
  void top(bool& sets);
  void left();
  void list(Box b);
  void choose(Box b);
  void create(Box b);
  void room(Box b);
  void naming();
  void self(Box b);
  void ranks(Box b);
  void shop(Box b, bool own, float dt);
  void go(const RoomOf& r);
  void quick();
  void fresh();
  int shopTab = 0, shopClass = 0, shopPick = -1, storeSlot = 0;
  Scroll shopScroll, rankScroll, partScroll;
  std::string note; float noteT = 9;
};
extern Lobby lobby;
struct MapOf { const char* id; std::vector<int> modes; };
extern const std::vector<MapOf> MAPS;   // those that are in this version

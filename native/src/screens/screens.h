// The screens: the lobby and its rooms, what is shown while a map is read, the deploy window, the menu in a match, the end of one, settings.
#pragma once
#include "parts.h"
#include "../game/hud.h"
#include "../game/settings.h"

class Screens {
 public:
  void open(Json tips);
  void draw(float dt);
  bool wantsMouse() const;
  float nameT = 0;                       // how long what the game is about has stood there when it began
  void dev(const std::string& c, const std::string& a, const std::string& b);

 private:
  // ---- in a match
  bool menu = false, sets = false;
  int setTab = 0;
  float deployA = 0;
  int deployKind = -1;
  Scroll flyScroll, setScroll;
  int listening = -1, listenSlot = 0;     // a key is being asked for
  Json tips;                              // (data/tips.json: by map, by mode, for all)
  struct { bool on = false; float t = 0, shown = 0, out = 0; u32 seed = 0; int pics = 0; std::vector<std::string> say; } load;
  void loading(float veil = 1);
  void leaveLoad();
  void intro(float dt);
  void deploy(float dt);
  void kitPlate(Box L, float dt);         // the soldier and what he carries
  void kitFly(Box L);                     // ...and what there is to pick from
  // the big war's: the land on a chart, where one may come in on it, our squad, what one carries (front.cpp)
  void battle(float dt);
  struct { float x = 0, z = 0, zoom = 1, fromX = 0, fromZ = 0, mx = 0, my = 0, seen = 0; bool held = false, moved = false; int tab = 1; bool kit = false; } chart;
  void pause();
  void settings_();
  void ended(float dt);
  void chatting();
  void leaveMatch();
  bool setsBefore = false;
  // ---- the lobby (lobby.cpp)
  friend class Lobby;
};
extern Screens screens_;

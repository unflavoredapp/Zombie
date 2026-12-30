// The screens: the lobby and its rooms, what is shown while a map is read, the deploy window, the menu in a match, the end of one, settings.
#pragma once
#include "parts.h"
#include "../game/hud.h"
#include "../game/settings.h"

class Screens {
 public:
  void open();
  void draw(float dt);
  bool wantsMouse() const;
  float nameT = 0;                       // how long the game's name has stood there when it began
  void dev(const std::string& c, const std::string& a, const std::string& b);

 private:
  // ---- in a match
  bool menu = false, sets = false;
  int setTab = 0;
  float deployA = 0;
  int deployKind = -1;
  Scroll flyScroll, setScroll;
  int listening = -1, listenSlot = 0;     // a key is being asked for
  void loading();
  void name(float dt);
  void deploy(float dt);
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

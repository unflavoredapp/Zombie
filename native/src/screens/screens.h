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
  void front(Box m);                      // (the big war: the map one picks a way in on)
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

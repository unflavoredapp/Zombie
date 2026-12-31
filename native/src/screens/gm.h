// The game master's own menu, over a match: himself, where he goes, who else is in it, the match, what the machine is doing. Nobody else gets to see it.
#pragma once
#include "parts.h"
#include "../game/hud.h"
#include <functional>

class GmPanel {
 public:
  bool open = false, typing = false;   // typing: a number may be typed into the row it is on
  static bool may();              // is this a game master, and in a match or in the lobby
  static void news(float dt);     // right across the screen: what he has done
  void mouse(); void mouseBack(); // in the lobby it can be used, and moved about, with the mouse: which the lobby does not get then
  void about(const std::string& n) { open = true; whom = n; page = L_ONE; from_ = HOME; at[L_ONE] = 0; }
  void keys();                    // takes what is meant for it out of ui.keys
  void draw(float dt);

 private:
  enum Page { ROOT, SELF, GO, WHO, ONE_, ALL_, GAME, TECH, HOME, L_WHO, L_ONE, L_CHAT, L_BANS, L_VIPS, L_ME, PAGES };
  struct Row { std::string name, value; std::function<void(int)> f; bool on = false, turns = false, dim = false, num = false, text = false; };   // num, text: what is typed goes into it   // f: -1 left, 0 enter, 1 right; turns: left and right do something
  Page page = ROOT;
  int at[PAGES] = {}, who = 255, gun = 0, every = 50, klass = -1;
  std::string digits;
  // ---- in the lobby
  bool wasLobby = false, drag = false, took = false;
  Page from_ = HOME;
  std::string whom, find, words;
  int vipFor = 0, banFor = 1, muteFor = 0, why = 0;
  float px = 12, py = 122, dx = 0, dy = 0, mx_ = 0, my_ = 0, rowsAt = 0; bool down_ = false; int first = 0;
  Box box;
  void lobbyRows(std::vector<Row>& l);
  void order(int deed, const std::string& n, double secs = 0, const std::string& because = "");
  std::string said; float saidT = 99;
  float slow = 1 / 60.0f;
  std::vector<Row> rows();
  const char* title() const;
  void act(const std::string& what, int who = 255, float x = 0);
  void back();
  void stats(float dt);
};
extern GmPanel gmPanel;

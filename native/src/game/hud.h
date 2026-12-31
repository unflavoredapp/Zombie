// What lies over the picture of a match: the score, the map, oneself, what one carries, who got whom, what a kill was worth.
#pragma once
#include "../engine/ui.h"
#include "play.h"

class Hud {
 public:
  void draw(Play& p, float fps);
  bool typing = false, typingTeam = false;  // a line is being written
  std::string line;
  // for the other screens too
  void minimap(Play& p, Box b, float metres, bool all, bool blue);     // metres: how much of it is seen across
  static bool gunPic(Box b, int item, Ink c = {}, float grey = 0);      // its picture, as large as fits
  static void rank(float x, float y, float s, int level, float a = 1, int dashes = -1);               // its badge, by its left top corner; under it six dashes, so many of them lit (-1: none)
  void scoreboard(Play& p, float a);
  void down(Play& p, float y);               // we are down, and one of our medics is near or at it already
  // one of the places the big war is for, as a disc with its letter: blue ours, red theirs, grey nobody's, a ring round it for how far it is taken
  static void frontMark(float x, float y, float r, const FrontNow& f, int us, float a = 1, bool picked = false);
  bool onMap(vec3 q, float& x, float& y) const;     // where that was on the last map drawn
  void card(Play& p, const Player& q, float x, float bottom, float s, float a = 1);   // who somebody is: name, picture, strip, rank and level

 private:
  void top(Play& p);
  void info(Play& p, float fps);
  void feed(Play& p);
  void chat(Play& p);
  void panel(Play& p);
  void carried(Play& p);
  void aim(Play& p);
  void heads(Play& p);
  void gains(Play& p);
  void banner(Play& p);
  void bombs(Play& p);
  void war(Play& p);
  void hurt(Play& p);
  void recorder(Play& p);
  bool spot(const Play& p, vec3 w, float& x, float& y, float* away = nullptr) const;  // where on the screen that is
  float hpShown = 100, spShown = 100, hpLost = 100, apShown = 0, barShown = 0, listA = 0, boardA = 0;
  int cur = 0;
  struct { Box b; float cx = 0, cz = 0, mx = 1, mz = 1; } lastMap;
};
extern Hud hud;
// a key, as a cap with its letter: gives how wide
float keyCap(float x, float y, const std::string& k, float size = 11, float alpha = 1);
extern const u32 TEAL;
Ink teamInk(int team);

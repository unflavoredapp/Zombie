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
  static bool craftPic(Box b, int kind, int paint, Ink c = {});         // a vehicle's
  static bool gunPic(Box b, int item, Ink c = {}, float grey = 0);      // its picture, as large as fits
  static void rank(float x, float y, float s, int level, float a = 1, int dashes = -1);               // its badge, by its left top corner; under it six dashes, so many of them lit (-1: none)
  void scoreboard(Play& p, float a);
  bool boardCovers(const Play& p) const;     // it needs the room of what stands in the corners
  void down(Play& p, float y);               // we are down, and one of our medics is near or at it already
  // ---- hud_war.cpp. One of the points with its letter: a blue square ours, a red diamond theirs, a disc nobody's or fought over
  static void frontMark(float x, float y, float r, const FrontNow& f, int us, float a = 1, bool picked = false);
  static void corners(float x, float y, float r, float a = 1);                       // round the one that is picked
  static void orders(float x, float y, float r, float a = 1);                        // two green arrows at its sides: where our squad is to go
  static void flag(Box b, int team, float a = 1);                                    // a side's
  static const char* squadName(int k);
  struct MapView { float x = 0, z = 0, across = 1000; };                             // what of the land is seen: its middle, m from side to side
  void field(Play& p, Box M, const MapView& v, float a = 1);                         // the land the big war is fought over, and whom we know of on it
  bool onMap(vec3 q, float& x, float& y) const;     // where that was on the last map drawn
  void card(Play& p, const Player& q, float x, float bottom, float s, float a = 1);   // who somebody is: name, picture, strip, rank and level

 private:
  void top(Play& p);
  void info(Play& p, float fps);
  // ---- hud_corners.cpp
  static Box mapBox();
  void corner(Play& p);
  void mates(Play& p);
  void feed(Play& p);
  void chat(Play& p);
  void watched(Play& p);
  void panel(Play& p);
  // ---- hud_craft.cpp
  bool sights(Play& p);                      // in a vehicle: what one aims by there (no: he aims with his own weapon)
  bool rides(Play& p);                       // ...and how it is, in the corner (no: his own weapon stands there)
  void getIn(Play& p);
  static void craftMark(float x, float y, float s, const CraftNow& c, Ink ink, Ink edge);
  float rideT = 0, hullShown = 100;
  float eyepiece = 0;                        // we look through a round one, so large (0: no)
  int rideWas = -1;
  void carried(Play& p);
  void aim(Play& p);
  void heads(Play& p);
  void gains(Play& p);
  void banner(Play& p);
  void bombs(Play& p);
  void war(Play& p);
  void warTop(Play& p);
  void ready(Play& p);
  void hurt(Play& p);
  void recorder(Play& p);
  bool spot(const Play& p, vec3 w, float& x, float& y, float* away = nullptr) const;  // where on the screen that is
  float seenT = 0;                                                                   // how long we have been in this match
  float hpShown = 100, spShown = 100, hpLost = 100, apShown = 0, barShown = 0, listA = 0, boardA = 0;
  int cur = 0;
  struct { Box b; float cx = 0, cz = 0, mx = 1, mz = 1; } lastMap;
};
extern Hud hud;
// a key, as a cap with its letter: gives how wide
float keyCap(float x, float y, const std::string& k, float size = 11, float alpha = 1);
extern const u32 TEAL;
Ink teamInk(int team);
Ink tieInk(int tie);        // FeedLine::byTie
const char* sideName(int team);

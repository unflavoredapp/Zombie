// The game as a whole: its window, its screens one over the other, a frame after a frame.
#pragma once
#include "hud.h"
#include "settings.h"

class App {
 public:
  bool open(const Pack* assets, const Pack* maps);
  bool frame();           // false: that was the last
  void close();
#if defined(DEV)
  void quit() { out = devT >= apeTill; }
#else
  void quit() { out = true; }
#endif
  float fps = 60;
  const Pack *assets = nullptr, *maps = nullptr;
  bool applied = false;   // (settings.cpp: something of the picture has been changed)
  void apply();

  bool shoot = false;                  // a picture is wanted
  // (what tryOut and keepLook go by)
  struct Trial { struct Seen { View v; Renderer::Tally t; }; std::string map; std::vector<Seen> seen; bool done = false; } trial;
  struct { std::string now, done; int n = 0; } kept;
  struct { std::string map; float wait = 3, was = 0; bool asked = false, trying = false, want = false; } watch;
  void tryOut();
  void lookOut(float dt);
  void keepLook();
 private:
  double last = 0;
  bool out = false;
  View view;
  float slow = 0, menuA = 0;
  bool typing = false;
  void screens(float dt);
  void pace(double t0);
  void tellPace(float dt);                // how it runs, every so often, into the log
  double spentOn[5] = {}; int spentN = 0;   // (this processor's time, by what it went on: the match's own part, who is where, telling the card, the screens over it, waiting)
  std::vector<float> took;
  float tookT = 0;
  void keepUp(float dt);                 // the size of the picture, so that it stays smooth (settings.scale 0)
  float slowCard = 0, slowFrame = 0, fits = 0; int since = 0;
#if defined(DEV)
  void script();
  struct Do { double at; std::string what; };
  std::vector<Do> todo;
  double devT = 0;
  bool devKeys = false, tapped = false; float devDt = 0;
  bool look = true;
  bool bare = false;
  std::string snap;
  int snapWait = 0;
  std::string strip; int stripLeft = 0, stripEvery = 3, stripAt = 0, stripN = 0;   // (DEV: a picture every so many frames)
  double apeTill = 0; Rng ape{1}; bool apeHome = false;
  // a picture put together by hand: who stands where, what goes off when, from where it is seen
  struct Scene { bool on = false; Moment at; Eyes eyes; Look look; double t0 = 0; std::vector<std::pair<float, Ev>> then; std::vector<Flash> lamps; float exposure = 0; } scene;
  void pose(const std::string& file);
#endif
};
extern App app;

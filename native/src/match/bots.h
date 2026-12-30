// Those the machine plays: what each of them sees and hears, what they want, and how their hands and feet go about it.
#pragma once
#include "match.h"

struct BotMind {
  int who = 0;
  float skill = 0.5f;                   // 0 slow and wild, 1 hard to beat
  int temper = 0;                       // 0 goes forward, 1 holds a place, 2 goes round, 3 keeps his distance
  Rng rng{1};
  // ---- what he knows
  struct Seen { float t = -99, since = -99; vec3 p, v; bool now = false; } foes[128];
  int target = NOONE;
  float reactT = 0, nextLook = 0, nextGoal = 0, nextNade = 0, dodgeT = 0, dodge = 0, burst = 0, rest = 0, heardT = -99, lostT = 0, stuckT = 0, holdT = 0, crouchT = 0, wantSlotT = 0, peekT = 0, nextMine = 0;
  vec3 heardAt, goal, watch, lastPos;
  bool hasGoal = false, hasWatch = false, holding = false, low = false, litWas = false;
  std::vector<WayPoint> way;
  size_t at = 0;
  // ---- his aim: where the gun points, and how it gets to where it should
  float yaw = 0, pitch = 0, vy = 0, vp = 0, offX = 0, offY = 0, offT = 0, wantYaw = 0, wantPitch = 0;
  int job = 0;                          // in a round: which site, which way
  void begin(Match& m, Player& p);
  void newRound(Match& m);
  void think(Match& m, Player& p);
  void heardShot(Match& m, const Player& p, vec3 at, float loud);
  void heardDeath(Match& m, const Player& dead, int by);

 private:
  void look(Match& m, Player& p);
  void choose(Match& m, Player& p);     // where to go
  void walk(Match& m, Player& p, Cmd& c, bool fight);
  void fightOn(Match& m, Player& p, Cmd& c, Player& foe);
  bool go(Match& m, Player& p, vec3 to);
};

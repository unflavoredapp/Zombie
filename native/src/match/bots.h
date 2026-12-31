// Those the machine plays: what each of them sees and hears, what they want, and how their hands and feet go about it.
#pragma once
#include "match.h"

struct BotMind {
  int who = 0;
  float skill = 0.5f;                   // 0 slow and wild, 1 hard to beat
  int temper = 0;                       // 0 goes forward, 1 camps, 2 goes round, 3 keeps his distance
  bool camps = false;                   // the only ones who sit and wait
  float nerve = 0.5f, grip = 0.5f;      // how long he keeps the trigger down; how much of the climb he holds
  Rng rng{1};
  // ---- what he knows
  struct Seen { float t = -99, since = -99; vec3 p, v; bool now = false; } foes[128];
  float goT = 0;                        // when this round's clock began to run
  std::vector<float> been;              // of the places worth a look (Match::places): when he, or one of his, last looked there
  int target = NOONE;
  float reactT = 0, nextLook = 0, nextGoal = 0, nextNade = 0, dodgeT = 0, dodge = 0, burst = 0, rest = 0, heardT = -99, lostT = 0, stuckT = 0, holdT = 0, crouchT = 0, wantSlotT = 0, peekT = 0, nextMine = 0;
  float quietT = 0, hunchT = 0, nextSweep = 0, glanceT = 0, glance = 0, glanceWant = 0, fleeT = 0, roundT = 0, againT = 0, offT = 0, nextOff = 0, offWay = 0, offY = 0;
  float adsHold = 0, slideUntil = 0, nextSlide = 0, peekUntil = 0, aimOffYaw = 0, aimOffPitch = 0;
  float lookYaw = 0, lookPitch = 0; bool lookReady = false;
  vec3 heardAt, goal, watch, lastPos, hideAt, peekAt, peekFoe;
  bool hasGoal = false, hasWatch = false, holding = false, low = false, litWas = false, marching = false;   // marching: on a stretch of a long way
  int peekStep = 0;                     // 1 to cover, 2 waiting there, 3 out to look, 4 back in
  std::vector<WayPoint> way;
  size_t at = 0;
  // ---- his aim: he sees where they were a moment ago, puts the sight about there, a little off, and again, and again
  vec3 trail[32];
  int trailAt = 0, aimAt = NOONE;
  float aimT = 0, baseYaw = 0, basePitch = 0, swingYaw = 0, swingPitch = 0, holdYaw = 0, holdPitch = 0, driftYaw = 0, driftPitch = 0;
  float yaw = 0, pitch = 0, vy = 0, vp = 0, wantYaw = 0, wantPitch = 0;   // where the gun points, and how it gets to where it should
  int mend = NOONE, mendBad = NOONE;    // a medic: whom he is on his way to; whom he could not get to
  float mendT = 0, mendGo = 0, mendBadT = 0;
  int tends(Match& m, Player& p);
  float nextLay = 0, lackT = 0; float toolT = 0, nextTool = 0;         // a mechanic: when he next thinks of putting something down; anybody: not before then to a box again
  // C4: what he wants with a pack (1 where somebody will come by, 2 onto a vehicle), where, until when; one of them is at one of his, and when he has seen it
  int c4Want = 0; vec3 c4At; float c4T = 0, c4GoT = 0, c4Till = 0, nextC4 = 0; bool c4Go = false;
  void satchels(Match& m, Player& p, Cmd& c, bool fight);
  const Thrown* boxFor(const Match& m, const Player& p) const;   // one of ours near by with what he lacks
  int job = 0;                          // in a round: which site, which way
  // ---- vehicles (crews.cpp): the one he is on his way to, and which seat of it; in one: what he is after there
  int boards = -1, boardSeat = -1; float boardT = 0;
  int prey = NOONE, preyCraft = -1; float preyT = 0, preySince = 0, offT_ = 0, offX = 0, offZ = 0, fireT = 0, restT = 0, sitT = 0; vec3 preyAt;
  struct { int goal = -1; float goalT = 0, stuckT = 0, backT = 0, side = 1, holdT = 0, runT = 0, thinkT = 0, slowT = 0, lastT = 0; vec3 to, last; bool away = false, turns = false; } drive;
  void crew(Match& m, Player& p, Cmd& c);
  void begin(Match& m, Player& p);
  void newRound(Match& m);
  void think(Match& m, Player& p);
  void heardShot(Match& m, const Player& p, vec3 at, float loud);
  void heardDeath(Match& m, const Player& dead, int by);
  int deploy(Match& m, const Player& p);   // (the big war: where he comes in next)

 private:
  void look(Match& m, Player& p);
  void sweep(Match& m, Player& p);      // which of the places he has looked at by now
  void choose(Match& m, Player& p);     // where to go
  bool hunt(Match& m, Player& p);       // ...after whoever is left
  void march(Match& m, Player& p);      // ...in the big war (war.cpp)
  void walk(Match& m, Player& p, Cmd& c, bool fight);
  void sight(Match& m, Player& p, vec3 at, vec3 v, float h, bool anew);
  void trigger(Match& m, Player& p, Cmd& c, vec3 at, float h, bool sees);
  void fightOn(Match& m, Player& p, Cmd& c, Player& foe);
  bool go(Match& m, Player& p, vec3 to);
  bool cover(Match& m, Player& p, vec3 from);
  bool corner(Match& m, Player& p, vec3 foe);   // a place out of his sight, and one beside it where he can look
  void peeking(Match& m, Player& p, Cmd& c);    // cover, wait, look out, back in
  bool toCraft(Match& m, Player& p, Cmd& c);    // on his way to a vehicle (false: that has come to nothing)
  void gunner(Match& m, Player& p, Cmd& c, Craft& k, int mount);
  void driver(Match& m, Player& p, Cmd& c, Craft& k);
  void pilot(Match& m, Player& p, Cmd& c, Craft& k);
  int frontFor(Match& m, const Player& p, vec3 at, bool roads);
  int kit(const Player& p) const;       // the slot with something to patch him up (-1: none)
};

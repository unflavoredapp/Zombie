// A match as it is played on this machine: what the keys ask for, the match itself (worked out on a thread of its own, a sixtieth of a second at a time),
// and what is shown of it - now, or a few seconds ago out of the eyes of whoever got us.
#pragma once
#include "../engine/window.h"
#include "reef.h"
#include "stage.h"
#include "people.h"
#include "career.h"
#include <condition_variable>
#include <deque>
#include <mutex>
#include <thread>

// one thing at a time, on a thread of its own
class Worker {
 public:
  Worker() : t([this] { run(); }) {}
  ~Worker() { { std::lock_guard<std::mutex> l(m); end = true; } cv.notify_all(); t.join(); }
  void go(std::function<void()> f) { wait(); { std::lock_guard<std::mutex> l(m); job = std::move(f); busy_ = true; } cv.notify_all(); }
  void wait() { std::unique_lock<std::mutex> l(m); done.wait(l, [this] { return !busy_; }); }
  bool busy() { std::lock_guard<std::mutex> l(m); return busy_; }

 private:
  void run() {
    for (;;) {
      std::unique_lock<std::mutex> l(m);
      cv.wait(l, [this] { return end || busy_; });
      if (end) return;
      auto f = std::move(job);
      l.unlock();
      f();
      l.lock();
      busy_ = false;
      done.notify_all();
    }
  }
  std::mutex m;
  std::condition_variable cv, done;
  std::function<void()> job;
  bool busy_ = false, end = false;
  std::thread t;
};

struct FeedLine { std::string by, who; int byTeam = 0, whoTeam = 0, byTie = 0, whoTie = 0 /* 0 theirs, 1 ours, 2 a friend or our squad, 3 ourselves */, item = 0, parts = 0, paint = 0, craft = -1 /* fired from one of those: paint is that one's */; bool head = false, mine = false; float t = 0; };
struct ScoreLine { std::string text; int n = 0; bool big = false; float t = 0; };
struct ChatLine { std::string name, text; int team = 0; bool side = false, system = false, admin = false; float t = 0; int level = 0; u32 xp = 0; bool watcher = false; int tie = 0; };   // watcher: has no place in the match
struct Banner { std::string title, sub; int team = -1; float t = 99, dur = 3; bool place = false; };
struct HurtFrom { vec3 at; float t = 0, much = 0; };

class Play {
 public:
  enum Show { NONE, LOADING, JOIN, LIVE, FALLING, REPLAY, WATCH, FINAL, MVP, ENDED } show = NONE;  // FINAL: the kill that ended it, MVP: the best few seconds of whoever did most
  // ---- in and out
  void open(const Pack* assets, const Pack* maps);
  void start(Mode mode, const std::string& map, int players, float skill, const RoomOf* into = nullptr, bool look = false, const std::string& whom = "");  // into: a match that is on already; look: only to watch it, whom first of all
  bool ranked = false;                     // a clan match: the rating moves when it ends
  int foe = -1;                            // against which clan
  int warDelta = 0;                        // what it did to our rating
  int bonus = 0, bonusPct = 0;             // what the clan has added to what we earned
  void rankedDone(bool won);
  bool spect = false;                      // we have no place in it: we watch
  std::string follow;                      // whom
  void again_();                           // ...and the next one with the same people
  bool frame(float dt, bool keys);         // keys: they are the game's now, not a screen's
  void draw(View& v);
  void leave();
  void tell(RoomOf& r) const;              // how it stood when we left: the room goes on from there
  float loaded() const { return loading.load(); }
  bool warming() const { return show == LOADING && warm > 0; }   // everything is drawn once behind the loading screen
  bool warmLeft() const;                                          // ...it is not through with that yet
  bool warmPlain() const { return warm > 1 && (warm <= 7 || warm > 28); }   // ...and just now it is the place alone that is looked at
  bool ready() const { return warming() && !warmLeft(); }         // all of it is there: in as soon as they want, or by itself after a while
  float startsIn() const;                                         // ...so long until then
  void enter() { goIn = true; }
  struct Mate { std::string name; int level = 1; bool us = false, me = false, pal = false; };
  std::vector<Mate> line;                                         // who is in it, for the loading screen (empty: not known yet)
  int lineTeam = 0;                                               // ...and which of the two sides is ours

  // ---- what the screens over it read
  void clearOut();
  void pals();                             // which of them are friends of ours: with one in it, everything counts twice
  float palsT = 0;
  u32 devPal = 0;
  // ---- a game master's own (screens/gm.cpp): all of it off again when the next match begins
  struct Gm { bool god = false, ammo = false, run = false, fly = false, ghost = false, freeze = false, halt = false, stats = false, clean = false, grab = false, one = false, rapid = false, steady = false, quick = false; int esp = 0, skill = 0; float speed = 1, jump = 1, time = 1, pull = 1; } gm;
  int gmHeld = NOONE, gmOver = NOONE;      // whom he has by the collar; whom he could take now
  std::string gmDo(const std::string& what, int who, float x);     // gives what is to be said of it
  std::vector<std::pair<std::string, vec3>> gmPlaces() const;      // what has a name here, and where that is
  bool devSafe = false;                    // (DEV: nothing happens to us)
  int me = 0;
  Mode mode = M_TDM;
  std::string mapId, mapName;
  const MapData* map() const { return data.get(); }
  std::vector<Player> pl;                  // as of the last step
  Player mine;
  struct { int score[2] = {0, 0}, goal = 75, round = 1, winner = -1, attackers = 0; float clock = 0, phaseT = 0; bool waits = false, panel = false; int help = NOONE, take = 0; bool charged = false; int craft = -1, seat = -1; Match::Phase phase = Match::WARMUP; Match::Bomb bomb; } board;
  // ---- the big war
  std::vector<FrontNow> fronts;            // the places it is for, as of the last step
  int tickets = 0;                         // each side's when it began
  int order = -1;                          // which of them our squad is to take or to hold
  int asked = -2;                          // ...what we have told it since the last step (-2: nothing)
  int deployAt = AT_BASE;                  // where we come in next: in our camp, at one of them, beside one of our four (AT_MATE + who)
  bool canIn(int where) const;             // ...may we there, now
  std::string frontSay; int frontTeam = -1; float frontT = 99;   // one of them has changed hands
  std::deque<FeedLine> feed;
  std::deque<ScoreLine> gains;             // the newest in front
  int gainSum = 0, gainShown = 0, gainKills = 0;
  float gainT = 99;                        // since the last of them
  u32 xpWas = 0, xpNow = 0;                // the level bar: from, to
  std::deque<ChatLine> chat;
  Banner banner;
  std::vector<HurtFrom> hurts;
  float aimFar = 400;                      // in a vehicle: how far off what lies under the cross is
  bool sightMany = false;                  // ...and there are several things in the way of that line
  int radar = -1; float radarT = 0;        // the vehicle in the air that ours holds on its radar (-1: none)
  void sweep(const CraftNow& own);
  float markT = 99; int markKind = 0; bool markHead = false;   // 1 struck, 2 down
  float tookT = 99; std::string tookText;  // what we have just helped ourselves to
  float listT = 99;                        // since the weapon list was last asked for
  float dropHold = 0;                      // how far the drop key has been held (0..1)
  bool bigMap = false, boardUp = false;
  float mapZoom = 1;
  int watching = NOONE;                    // whose eyes, when not our own
  int killer = NOONE; int killedBy = 0, killedParts = 0, killedPaint = 0, killedCraft = -1; bool killedHead = false; float killedFar = 0; int killedHits = 0;
  float showT = 0;                         // how long this has been shown
  float replayAt = 0, replayLen = 1;       // how far through it
  bool wantIn = false;                     // OK has been pressed: in as soon as one may
  void nearest();                          // (the big war: as near to where we fell as there is a way in)
  int klass = 0;
  float respawnIn() const { return std::max(0.0f, mine.respawnT); }
  void deploy(int klass);                  // OK
  void change();                           // the class screen again, for the next life
  bool classScreen = false;
  void send(const std::string& text, bool team);
  void skip();
  void again();
  std::vector<vec3> seen;                  // enemies in sight now: by their number (0: not)
  std::vector<float> seenT;
  std::vector<float> shotAt;               // when each fired last (for the map)
  int bestId = NOONE;                      // who was best, once it is over
  double matchTime = 0;
  float simMs = 0;
  std::vector<double> cellT;               // when each square was last made anew
  std::vector<std::shared_ptr<CellMesh>> cellWas;   // ...and what it was then
  bool over() const { return show == ENDED || show == FINAL || show == MVP; }
  bool bestReel() const { return bestId != NOONE && bestId < (int)bests.size() && bests[bestId].reel.at.size() > 10; }
  bool then() const { return show == REPLAY || show == FINAL || show == MVP; }
  bool leftEarly = false;
  void dev(const std::string& what, float x, float y, float z);
  int warm = 0;
  int tailOf = -1; float tailD = 3, tailA = 0;    // (DEV: somebody seen from outside, always from the same side)
  int devRound = -1; float devRA = 0, devRD = 9;
  Camera devCam = [] { Camera c; c.fov = 0; return c; }();                              // (DEV: a place of its own to look from; fov 0: none)

 private:
  struct Back { std::string who, text; double at; bool team; };
  std::vector<Back> backs;                 // what somebody is about to say to what we have written
  double cutT = 0;
  bool gmPull = false, gmPulled = false, gmStuck = false; float gmFar = 5;   // the button; how far off he holds him; until the next click
  void gmGrab();
  bool gmFlew = false, gmKept = false; vec3 gmSpot; float gmYaw = 0;
  bool gmPut(Player& q, vec3 at, int tries = 90);   // onto his feet, as near to there as there is room
  void gmHold();
  bool warmUp();
  const Pack *assets = nullptr, *maps = nullptr;
  std::unique_ptr<MapData> data;
  std::vector<Model> models_;
  Match m;
  std::unique_ptr<Worker> sim;
  std::atomic<float> loading{0};
  std::atomic<int> stageOfLoad{0};
  MatchDef def;
  RoomOf into_;
  // what a job gives back
  struct Done {
    std::vector<std::pair<double, Ev>> ev;
    std::vector<Moment> moments;
    std::vector<std::pair<int, Cell>> cells;    // squares that look different now, as the card has them
    std::vector<std::pair<Box3, int>> broken;
    std::vector<PhysEvent> phys;
    struct B { u32 id; vec3 x; quat q; float r; bool asleep; };
    std::vector<B> bodies;
    std::vector<std::pair<u32, std::shared_ptr<std::array<MeshOut, 3>>>> fresh;
    std::vector<std::pair<u16, float>> lamps;            // ...and how much those that have gone out still shine
    std::vector<u32> ended;
    std::unique_ptr<FloodNow> flood;                     // the great tank, when anything about it is another way
    float ms = 0;
  } out;
  float floodWas = -2; size_t leaksWere = 99;
  Moment a, b;
  float acc = 0, shownK = 0;
  std::deque<std::shared_ptr<const Moment>> tape;   // the last few seconds
  std::deque<std::pair<double, Ev>> said;
  struct Reel { std::vector<std::shared_ptr<const Moment>> at; std::vector<std::pair<double, Ev>> said; } reel;   // a piece of them: the one that is shown
  void cut(Reel& r, double t0, double t1) const;
  // everybody's best few seconds so far
  struct Did { double t; float worth; };
  struct Best { float worth = 0; double from = 0, to = 0; bool due = false; Reel reel; };
  std::vector<std::deque<Did>> runs;
  std::vector<Best> bests;
  void did(int who, float worth, double t);
  // ---- the keys
  float yaw = 0, pitch = 0;
  u32 stick = 0;                           // pressed since the last step was asked for
  int wantSlot = -1, wantSeat = -1;
  float rideYaw = 99, rested = 0;          // which way the vehicle we are in lay a frame ago (99: none); how long the mouse has not moved
  bool rides(float dt, bool moved);
  vec3 under(int but);
  int counted = 0;
  double cameT = 0;                        // when this life began
  bool prone = false, crouchOn = false, aimOn = false, sprintOn = false;
  void input(float dt, bool keys);
  void treesUp();                       // those that have come down stand again
  std::vector<u32> treesDown;
  void collect();
  void run(int n);
  void moment(Moment& o) const;
  void happened(double t, const Ev& e);    // for the screens
  void state(Show s);
  // a kill by something left on the ground is seen from over it, not out of the eyes of whoever left it there
  struct Left { int item = 0; vec3 of, at; float yaw = 0; } lastKill, myEnd, seenOver;
  bool toReplay(int who, const Left& by);
  Camera over(const Left& c) const;                  // what is on the reel, from its beginning
  void afterReplay();
  void replay(float dt);
  double rt = 0, rt0 = 0, rt1 = 0;
  int rwho = NOONE;
  double diedT = 0, lastKillT = 0;
  int lastKillBy = NOONE, lastKillItem = 0;
  Camera deadCam;
  vec3 deadAt;
  float deadYaw = 0;
  Camera overview() const;
  bool restart = false;
  bool goIn = false;                       // the loading screen has been told to go
  float readyT = 0;
  void award();
  bool awarded = false;
  // what we do in it, for the list of matches
  MatchRec rec;
  int recRow = 0, recLives = 0;
  double recHit = -1;                      // when a round of ours last struck: what one pull of the trigger does counts once
  void keep(MatchRec::Result r);
  Rng rng{17};
  float seeT = 0;
  int heldEye = NOONE; float heldT = 0;
  float lostT = 0, faultT = 0;             // how long he whom we watch has been down; until our aim is looked at again
};
extern Play play;
std::string mapTitle(const std::string& id);

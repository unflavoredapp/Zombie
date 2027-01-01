// A match: who is in it, what they do sixty times a second, what is shot, thrown and blown up, and who wins.
#pragma once
#include "../phys/phys.h"
#include "../base/rng.h"
#include "guns.h"
#include "nav.h"
#include "chat.h"
#include "war.h"
#include "craft.h"
#include "roads.h"
#include <functional>
#include <memory>
#include <vector>

constexpr float TICK = 1.0f / 60;
constexpr int NOONE = 255;
enum Buttons : u32 {
  BT_FWD = 1, BT_BACK = 2, BT_LEFT = 4, BT_RIGHT = 8, BT_JUMP = 16, BT_CROUCH = 32, BT_PRONE = 64, BT_SPRINT = 128, BT_FIRE = 256, BT_AIM = 512, BT_RELOAD = 1024, BT_USE = 2048, BT_MELEE = 4096, BT_DROP = 8192
};
struct Cmd {
  u32 b = 0; float yaw = 0, pitch = 0; int slot = -1;
  bool free = false; float way = 0;      // free: they go that way in the world, wherever they look
  // ---- in a vehicle
  int seat = -1;                         // into that seat
  bool aims = false; vec3 at;            // what lies under his cross: that is what its guns are to go for (he sees it from further back than they are)
  bool helm = false; float go = 0, turn = 0, rise = 0, side = 0;   // a hand on the wheel that is no key (bots)
};
enum Stance : u8 { STANDS_UP, CROUCHES, LIES_DOWN };
enum ItemKind : u8 { IK_NONE, IK_GUN, IK_MELEE, IK_THROW, IK_SHOT, IK_ZAP, IK_TORCH, IK_SPY };   // (the last two: a medic's defibrillator, a mechanic's blowtorch)
struct Carry { int item = 0, parts = 0, paint = 0, mag = 0, spare = 0, full = 0; float backT = 0; };   // full: the spare he came in with; backT: how long he has been making another (a box, plates)
constexpr int SLOTS = 9, ZAP_SLOT = 8;   // the last of them: the tool of his class (a medic's defibrillator, a mechanic's blowtorch)
// what somebody goes in with
struct Kit {
  int klass = 0;                        // mechanic, scout, medic, sniper, heavy
  int gun = 0, parts = 0, paint = 0, side = 0, sideParts = 0, sidePaint = 0, melee = 0;
  bool medic = false, sp = true;        // (sp: his SP shots, for which the sixth place has to be his)
  int lay[2] = {0, 0};                  // a mechanic: what he puts down for the others; the other of the two, with a slot open for it
  struct Extra { int item = 0, n = 0, parts = 0, paint = 0; } extra[3], five;   // five: a submachine gun in the fifth slot, instead of what his class has there
  float ammo = 1;
};

// (what a game master has switched on for somebody)
enum GmBits : u32 { GMB_GOD = 1, GMB_AMMO = 2, GMB_RUN = 4, GMB_FLY = 8, GMB_GHOST = 16, GMB_STILL = 32, GMB_HELD = 64, GMB_ONE = 128, GMB_RAPID = 256, GMB_STEADY = 512, GMB_QUICK = 1024 };
struct Player {
  u32 gm = 0; float gmSpeed = 1, gmJump = 1;
  int id = 0;
  bool used = false, bot = false, admin = false;
  std::string name;
  int team = 0, look = 0, level = 1, card = 0, pic = 0, border = 0, klass = 0;
  u32 xpAll = 0;
  // ---- the body
  vec3 p, v;
  float yaw = 0, pitch = 0;
  bool ground = true, tired = false, sprinting = false, swim = false;
  Stance st = STANDS_UP;
  float slideT = 0, stamina = 100, staminaWait = 0, stepT = 0;
  u32 struckOf = 0; float struckT = 0;  // what last came down on him: once for each, however long it takes to go past him
  float duckT = 0, jamT = 0, freeT = 0, climbT = 0;   // head down under something that leans there; held up by what lies about, how long; ...so it does not, for a moment; on the way up over it
  float sweptT = 0, dryT = 0;           // how long the water still has him; and how long he keeps his feet after that
  u32 was = 0;                          // the buttons of the last step
  // ---- the hands
  Kit kit;
  Carry slot[SLOTS];
  int cur = 0, back = 0;                // in the hands; what was before it
  float switchT = 0, coolT = 0, reloadT = 0, reloadAll = 1, heat = 0, useT = 0, useAll = 1, meleeT = -1, throwT = -1;
  bool meleeHeavy = false, aiming = false, reloadFirst = false;
  int fired = 0, punch = 0;
  // ---- the life
  float hp = 0, hurtT = 99, respawnT = 0, guardT = 0, aliveT = 0, shotT = 99;
  float armor = 0, ammoT = 0, plateT = 0;   // what his plates still take; until he may help himself again
  float spotT = 0, spyT = 0; int spotBy = NOONE; double spotPaid = -99;   // how long the other side still knows where he is, and who told them; how long he has been looking through his own scope
  float blowT = -1;                     // (his firing device: until the lever is in)
  bool torch = false;                   // his blowtorch burns
  float mended = 0;                     // (what he has put back into a vehicle with it since he was last paid for that)
  bool alive = false, ready = false;    // ready: has picked a class and wants in
  bool picked = false;                  // has picked one at all: a match does not begin before
  int killer = NOONE, killedBy = 0, lastFoe = NOONE;
  bool killedHead = false;
  // ---- down, and brought back: how long already, where he lies, who sees to him, what he let go of; and of a medic: how long he has been at it, and whom
  float downT = 99, helpT = 0; vec3 fell; int helpedBy = NOONE, helps = NOONE; u32 dropId = 0;
  vec3 diedAt, diedOf;                  // where he fell; where what felled him went off (a charge)
  struct Hurt { int by = NOONE; float much = 0, at = -99; } hurts[4];
  // ---- the count
  int kills = 0, deaths = 0, assists = 0, revives = 0, score = 0, xp = 0, heads = 0, plants = 0, cuts = 0, best = 0, row = 0, multi = 0, ping = 20;
  float multiT = -99;
  bool out = false;                     // (in a round: until the next one)
  bool pal = false; int gain = 1;       // a friend of ours; how many times over what they earn counts (2: friends in the same match)
  int side = 0;                         // of the two ends of the map, the one they come in at
  int squad = 0, front = -1, fronts = 0;   // (the big war: which four he goes with; which of the places he stands in; how many he has helped to take)
  int deployAt = AT_BASE;               // where he wants to come in next
  float strayT = 0;                     // how long he has been off the field
  float wetT = 0;                       // (how long ago he last splashed)
  u8 ride = 255, seat = 0;              // the vehicle he is in (255: on his feet), and which seat
  float rideT = 0;                      // until he may get in, out or over to another seat (again)
  bool shut = false;                    // (inside it: no round finds him)
  bool bomb = false;
  float actT = 0;                       // arming, cutting: how long already
  int doing = 0; u32 code = 0;          // ...which of the two (1, 2), and the number they type for it: another one every time
  Cmd cmd;

  float eye() const { return ride != 255 && st == CROUCHES ? 1.24f : st == LIES_DOWN ? 0.4f : st == CROUCHES ? 1.05f : 1.62f; }
  float tall() const { return st == LIES_DOWN ? 0.6f : st == CROUCHES ? 1.2f : 1.8f; }
  vec3 eyeAt() const { return p + vec3(0, eye(), 0); }
  const Carry& held() const { return slot[cur]; }
  Carry& held() { return slot[cur]; }
};

struct Ev {
  enum K : u8 { SHOT, TRACE, IMPACT, FLESH, PANE, HURT, DEAD, RELOAD, SHELL, LOADED, DRY, SWITCH, THROW, SWING, SWINGHIT, JUMP, LAND, VAULT, SLIDE, STEP, BOUNCE, BLAST, PAY, SPAWN, SAY, MARK, ROUND, ARMED, CUT, BLOWN, TAKEN, DROPPED, HEAL, OVER, GO, LEVEL, SPLASH, CHARGE /* n 0 put down, 1 live, 2 set off */, HOLE /* a round has gone through something: in at `at` (its face looks along dir), out at `to` */, SWEPT /* the water has knocked him over: dir, which way */, POWER /* n 0 somebody has cut it, 1 it is back */, REVIVE /* who, by whom: n 0 begun, 1 he is up again */, TOOK /* who has helped himself, to whose; item which */, SPOTTED /* who, by whom */, FRONT /* one of the places the war is for has changed hands: item which, n whose it is now (less than nothing: nobody's; it was -1 - n's) */,
    // vehicles (item: which of Match::craft). CRAFT: n 0 it is taken away, 1 it comes in, 2 it blows up. BOARD: who gets in (n: 1 + his seat) or out (0). GRIND: it runs into something
    // (n 0) or goes through it (1), a how hard. MOUNT: one of its guns is ready again (n: which, a: 1 its other weapon), or has got too hot (b 1)
    CRAFT, BOARD, GRIND, MOUNT } k;
  int who = NOONE, by = NOONE, item = 0, n = 0;
  vec3 at, to, dir;
  float a = 0, b = 0;
  Stuff stuff = Stuff::EARTH;
  std::string text;
};
enum PayWhy : u8 { PAY_KILL, PAY_HEAD, PAY_MULTI, PAY_REVIVE, PAY_TAKE, PAY_HELP, PAY_WIN, PAY_MATCH, PAY_MVP, PAY_CHALLENGE, PAY_ASSIST, PAY_SPOT, PAY_HELPED, PAY_PLAYED, PAY_ROUND, PAY_ARM, PAY_CUT, PAY_HOT, PAY_BLOWN, PAY_CONFIRM, PAY_DENY, PAY_KNOCK, PAY_FRONT, PAY_CLEAR, PAY_SUPPLY, PAY_PLATE, PAY_MEND, PAY_CRAFT };

struct Thrown {
  int item = 0, by = NOONE; vec3 p, v; quat q; vec3 spin; float t = 0, fuse = 3; bool live = false, rest = false; u32 id = 0;
  // put down, not thrown (a claymore, a betty): which way it looks, the ground under it, how long until it goes off once somebody has set it off
  bool set = false; float yaw = 0, foot = 0, goT = 0;
  int left = 0;                         // (a box, plates: for how many more)
  vec3 n{0, 1, 0};                      // C4: which way what it is on looks; the vehicle that is (-1: none), and where on it
  int on = -1; vec3 at; quat own;
  int off = -1;                         // a shell, a rocket: the vehicle it was fired from (it does not strike that)
};
// a claymore's two beams: how long, how far either side of straight ahead (radians), how near one's middle comes to it that is in it
constexpr float BEAM = 1.7f, BEAM_A = 0.5f, BEAM_R = 0.36f, CHARGE_ARM = 1.4f;
constexpr vec3 BEAM_EYE{0.078f, 0.199f, -0.004f};   // (where one of them starts, over the ground it stands on)
struct Dropped { int item = 0, parts = 0, paint = 0, mag = 0, spare = 0; vec3 p; float yaw = 0, t = 0; bool live = false; u32 id = 0; };

// the show in the hall of a place that has one: by the match's own clock, so it is the same moment for everybody, and again in a recording. s since it began (< 0: none now)
struct ShowTime { static constexpr float LONG = 24, FIRST = 80, EVERY = 165; static float at(double t) { if (t < FIRST) return -1; double u = std::fmod(t - FIRST, (double)EVERY); return u < LONG ? (float)u : -1; } };
constexpr float HELP_T = 3.0f, DOWN_T = 12, HELP_R = 1.9f;   // s his defibrillator takes to charge over one who is down; how long there is something to be done for him; from how near
constexpr float ARMOR = 50, LAY_R = 1.6f, LAY_T = 90, LAY_BACK = 25, TAKE_AGAIN = 20; constexpr float SPOT_T = 8, SPOT_FAR = 320;   // what a plate takes; from how near one helps oneself; how long it stands there; until he has another; until one may again
constexpr float DARK_T = 26;            // s the power stays away once somebody has cut it

enum Mode : u8 { M_TDM, M_FFA, M_BOMB, M_DEMO, M_TAGS, M_ISLE, M_WAR, MODE_COUNT };
struct ModeInfo { const char *id, *name, *size, *goal; };
extern const ModeInfo MODES[MODE_COUNT];
struct TeamInfo { const char* name; u32 color; };
extern const TeamInfo TEAMS[2];

struct BotMind;
struct MatchDef { Mode mode = M_TDM; const MapData* map = nullptr; const std::vector<Model>* models = nullptr; int players = 16; u32 seed = 1; float skill = 0.5f; int human = 0; };

class Match {
 public:
  Match();
  ~Match();
  MatchDef def;
  PhysWorld world;
  Nav nav;
  std::vector<Player> pl;
  std::vector<vec3> places;             // worth a look, all over the map: where bots look for whoever is left
  std::vector<Thrown> thrown;
  std::vector<Dropped> dropped;
  std::vector<Ev> ev;                   // since they were last taken
  void take(std::vector<Ev>& out) { out.clear(); out.swap(ev); heard = 0; }
  double time = 0;
  float clock = 0;                      // left of the match (or the round)
  int score[2] = {0, 0}, goal = 75, winner = -1, best = NOONE, round = 1, rounds[2] = {0, 0};
  enum Phase : u8 { WARMUP, PLAY, ROUND_OVER, OVER } phase = WARMUP;
  float phaseT = 0;
  bool waits = false; float heldT = 0;  // somebody is still choosing: the clock has not begun to run
  Chat chat;                            // what the bots write
  int foeOf(int id) const;              // whom a bot is after (NOONE: nobody he sees)
  // search and destroy
  struct Bomb { enum S : u8 { CARRIED, LIES, ARMED, CUT, BLOWN } s = CARRIED; vec3 p; float yaw = 0; int site = -1, by = NOONE; float t = 0; bool fresh = false; /* it lies where the round began: nobody has had it yet */ int taker = NOONE; float waits = 0; /* which bot sees to it if nobody else does, and how long he leaves it to the others */ } bomb;
  std::vector<std::pair<vec3, float>> ring;   // where those stand who begin round the bomb: each as far from it as any other
  int attackers = 0;
  // the house's own power, cut at its panel for a while; the hall its show is in
  Box3 house, hall;
  vec3 panelAt;
  bool panel = false, shows = false;
  float powerT = 0, powerS = 99;        // s until it is back (0: it is there); s since it went, or came
  bool atPanel(const Player& p) const;  // may he cut it from where he stands
  float light(vec3 p) const;            // how well one sees who is at p (1: as ever)
  Rng rng{1};

  void start(const MatchDef& d);
  bool frozen = false, halted = false;  // (a game master: the bots stand still; the clock does)
  void end();                           // ...it is over now, for whoever leads
  float pull = 1;                       // (how strongly things fall)
  void skill(float s);                  // all the bots, from now on
  bool dark(bool off);                  // the power, cut or back (false: there is none here)
  void boom(vec3 at) { blast(at, 6.4f, 190, NOONE, guns.grenade, 1.4f); }
  void step();                          // one sixtieth of a second
  Player* add(const std::string& name, int team, bool bot);
  void give(Player& p);                 // what their kit has
  static Kit kitFor(int klass, Rng& r);            // one a bot would pick
  static Kit kitOf(const std::string& name);       // what somebody goes in with as a rule: always the same for a name
  void spawn(Player& p, bool first = false);
  void hurt(Player& p, float much, int by, int item, bool head, vec3 dir, vec3 at);
  void heal(Player& p, float much);
  bool saves(const Player& p, const Player& q) const;  // p is a medic, and q one of his who can still be brought back
  bool zaps(const Player& p) const { return p.held().item && p.held().item == guns.zap && p.switchT <= 0; }   // he has it in his hands
  int toHelp(const Player& p) const;                   // ...whom, from where he stands (NOONE)
  bool lacks(const Player& p, int item) const;         // could he do with what is in that box
  void pay(Player& p, PayWhy why, int n);
  static int charges(const Kit& k) { return k.five.item ? 0 : k.klass == 3 ? guns.claymore : k.klass == 4 ? guns.betty : 0; }   // what a sniper, a heavy puts down for the other side
  bool known(const Player& q, int id) const { return knownTo(pl, def.mode == M_FFA, q, id); }                   // has somebody on his side marked q
  static bool knownTo(const std::vector<Player>& l, bool alone, const Player& q, int id) { return q.spotT > 0 && q.alive && q.spotBy < (int)l.size() && id < (int)l.size() && (q.spotBy == id || (!alone && l[q.spotBy].team == l[id].team)); }
  bool foes(const Player& a, const Player& b) const { return a.id != b.id && (def.mode == M_FFA || a.team != b.team); }
  bool sees(const Player& a, const Player& b) const;   // is any of b to be seen from a's eyes
  void say(Player& p, const std::string& t, bool team);
  static bool aimable(const Player& p);
  static float spreadOf(const Player& p, const GunDef& d, bool aim);
  static float climbOf(const Player& p, const GunDef& d, bool aim);
  static float sideOf(const Player& p, const GunDef& d, bool aim);
  ItemKind kindOf(int item) const;
  bool rounds_() const { return def.mode == M_BOMB; }
  const Json& arena() const { return def.map->meta["arena"]; }
  float level() const { return arena()["level"].f(3); }
  int placeOf(const Player& p) const;   // where they stand among all (0 the best)
  // the big war
  War war;
  bool canDeploy(const Player& p, int where) const;
  void midway();                        // it has been going on for a while: the places near each camp are taken, one or two in the middle fought for
  int own(const Player& p) const;       // which of `thrown` is his, before him, to be taken up again (-1)
  bool charged(const Player& p) const { return c4Out(p); }
  int troopOf(const Player& p) const;   // which of War::troops is his (-1: none)
  // ---- vehicles: craft.cpp (who is in them, their guns, what becomes of them), drive.cpp (how they go), crews.cpp (those who are no players in them)
  std::vector<Craft> craft;
  int ofThat = -1;                       // the vehicle that is about to be somebody's end (Ev::DEAD: b, one more than that)
  std::vector<Pad> pads;                // where they stand ready
  Roads roads;                          // the ways there are for them
  int toBoard(const Player& p) const;   // which of them he could get into from where he stands (-1: none)
  int seatFor(const Craft& c, const Player& p) const;   // ...which seat he would have there (-1: none is left)
  bool board(Player& p, int k, int seat = -1);
  static void hold(const CraftNow& c, int seat, float& yaw);   // he cannot turn further round than his seat lets him
  bool craftShot(vec3 from, vec3 dir, float far, float& t, int& which, int skip = -1, vec3* n = nullptr, int* box = nullptr) const;   // the first of them on that line
  void craftOut(Player& p);             // (out of it, wherever that is: he has fallen, or comes in anew)
  void craftHurt(int i, float much, int by, int item, vec3 at);
  bool inside(const Craft& c, vec3 at) const { return nearCraft(c, at) <= 0; }
  struct Dug { int i0 = 0, j0 = 0, i1 = 0, j1 = 0; };
  std::vector<Dug> dug;                 // corners of the land C4 has moved, until the picture has them
  void heightsBack();                   // the land as it was before this match

 private:
  friend struct BotMind;
  void simulate(Player& p, const Cmd& c);
  void moves(Player& p, u32 b, u32 pressed, vec3 want, float speed, float fwd);
  bool vault(Player& p, vec3 want, float high);
  bool tucks(const Player& p) const;
  void hands(Player& p, u32 b, u32 pressed);
  void fire(Player& p, const GunDef& d);
  void swing(Player& p, const GunDef& d, bool heavy);
  void toss(Player& p);
  void empty(Player& p);
  void blast(vec3 at, float reach, float much, int by, int item, float hole = 0, const std::function<float(const Player&)>& share = {});
  bool put(Player& p, bool look);       // a charge, at their feet (look: only whether there is room for it)
  void charge(Thrown& t);
  void supply(Thrown& t);
  void spy(Player& p);                  // through his scope: whom he has in the middle of it, his side knows of
  void trip(Thrown& t, float fuse, int by = NOONE);
  vec3 wentOff;                         // where the last blast was
  int straight = -1;                    // ...and the vehicle it went off on (-1: beside it, or nowhere near)
  struct Bang { float t; vec3 at; int by; };
  std::vector<Bang> bangs;              // tanks about to go up
  void things();
  void die(Player& p, int by, int item, bool head, vec3 dir);
  void rules();
  void bombRules();
  void layBomb();
  void nextRound();
  void warBegin();
  void warRules();
  void troops();
  vec3 warPlace(const Player& p, float& yaw);
  void finish(int team);
  vec3 spawnPlace(const Player& p, float& yaw);
  bool rayBody(const Player& q, vec3 o, vec3 d, float far, float& t, bool& head) const;
  void drop(Player& p, int slot);
  void help(Player& p, bool use);
  bool stays(const Player& p) const;    // he is down, and a medic is near: he waits a little
  void emit(Ev e) { ev.push_back(std::move(e)); }
  std::vector<std::unique_ptr<BotMind>> minds;
  u32 ids = 1;
  size_t heard = 0;
  bool begun = false;                   // (rounds: the first of them has)
  void bots();
  // ---- craft.cpp
  void craftBegin();
  void craftStep();
  void craftRide(Player& p, const Cmd& c);
  bool craftUse(Player& p);
  void alight(Player& p);               // ...and out beside it
  void carry(Player& p);
  float dentOf(const Craft& c, const GunDef* d, int item, vec3 dir, int box) const;   // what one round of that, straight into it, does to it
  void craftBlast(vec3 at, float reach, int by, int item, int straight = -1);         // straight: the one it went off on
  void blowUp(Craft& c);
  void bring(Craft& c);
  void aim(Craft& c, int k, Player& p, const Cmd& cmd);
  bool padAt(CraftKind k, int team, vec3& at, float& yaw) const;
  // ---- drive.cpp
  void floors(Craft& c);
  void rolls(Craft& c);
  void hovers(Craft& c);
  void soars(Craft& c);
  void bumps(Craft& c);
  void meet(Craft& a, Craft& b);
  void treads(Craft& c);
  // ---- crews.cpp
  void crews();                         // who goes for which of them
  int preyOf(const Craft& c, vec3 from, vec3 way, float half, const Player& p, float far, int& theirs) const;
  void bullet(Player& p, const GunDef& d, int item, vec3 o, vec3 dir, float much, int i);   // one round, on its way
  void dig(vec3 at, float r, float depth);
  bool insertion(const Player& p, vec3& at, float& yaw) const;
  // ---- charges.cpp
  bool c4Out(const Player& p) const;    // is any of his C4 out
  void weld(Player& p);                 // a blowtorch on a vehicle
  void blowC4(Player& p);
  void hurl(Player& p);                 // a pack of it
  void stick(Thrown& t, vec3 at, vec3 n, int on = -1);
  bool flies(Thrown& t, vec3 dir, float far);
  void sits(Thrown& t);
  void burst(Thrown& t);
  bool takeUp(Player& p);
  std::vector<float> heightsWere;
};

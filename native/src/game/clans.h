// The clans: who belongs together, under which sign, and how they stand among each other. Everybody else is in them too and lives on in them: they play for theirs, win
// wars and lose them, come and go. Kept in data/clans.json; ours in data/profile.json as well, by its name and its tag.
#pragma once
#include "people.h"
#include "../base/rng.h"
#include "../engine/ui.h"
#include <deque>

struct Emblem {
  u8 field = 0, cut = 0, sign = 0, ink[3] = {0, 3, 3};     // the inks: of the field, of what is cut out of it, of the sign
  bool operator==(const Emblem&) const = default;
  static constexpr int FIELDS = 8, CUTS = 16, INKS = 20;
  static Ink colour(int k);
  static Emblem some(Rng& r);                              // one that can be looked at
  void draw(Box b, int level = 1, float a = 1) const;      // (its rim says how far the clan is: iron, bronze, silver, gold)
};
enum ClanRank : u8 { ROOKIE, MEMBER, OFFICER, MASTER };
extern const char* const CLAN_RANKS[4];
struct ClanMan { std::string name; ClanRank rank = ROOKIE; u32 gave = 0, week = 0; double since = 0, seen = 0; };     // name: "" is ourselves; what he has earned for it, in all and this week
struct ClanWar { double at = 0; std::string tag, name; Emblem em; int us = 0, them = 0, delta = 0, mode = M_BOMB; bool with = false; };      // with: we were in it
struct ClanNews { double at = 0; int kind = 0; std::string text; };    // kind: 0 plain, 1 good, 2 bad
struct Clan {
  int id = -1;
  std::string name, tag, motto;                            // (no name: there is no such clan any more)
  Emblem em;
  u32 xp = 0;
  int rating = 1000, wins = 0, losses = 0, row = 0;        // row: won in a row, or lost (below nothing)
  int entry = 1, from = 1;                                 // 0 whoever likes comes in, 1 one asks, 2 one is asked; and which level it takes
  double born = 0;
  std::vector<ClanMan> men;
  std::deque<ClanWar> wars;                                // the latest first
  std::deque<ClanNews> news;
  static constexpr int LEVELS_ = 50;
  static double needs(int level);
  int level() const;
  float way() const;                                       // how far it is to the next one
  int most() const { return std::min(50, 18 + 2 * level()); }
  int perk() const { return std::min(15, (level() + 1) / 2); }       // what every match pays its men on top, in percent
  const ClanMan* man(const std::string& n) const { for (auto& m : men) if (m.name == n) return &m; return nullptr; }
  ClanMan* man(const std::string& n) { for (auto& m : men) if (m.name == n) return &m; return nullptr; }
  std::string master() const { for (auto& m : men) if (m.rank == MASTER) return m.name; return "?"; }
};

class Clans {
 public:
  static constexpr int PRICE = 5000, FROM = 5, WITH = 25;  // what it costs to found one, from which level on; what a clan mate on one's side is worth, in percent
  std::vector<Clan> all;                                   // (their ids are their places)
  int ours = -1;
  void load(const std::string& path);
  void save();
  void tick(float dt);
  // ---- who is where
  Clan* mine() { return ours >= 0 ? &all[(size_t)ours] : nullptr; }
  const Clan* mine() const { return ours >= 0 ? &all[(size_t)ours] : nullptr; }
  const Clan* get(int id) const { return id >= 0 && id < (int)all.size() && !all[(size_t)id].name.empty() ? &all[(size_t)id] : nullptr; }
  int of(const std::string& n) const;                      // whose clan (-1: nobody's)
  const Clan* clanOf(const std::string& n) const { return get(of(n)); }
  std::string tagOf(const std::string& n) const { const Clan* c = clanOf(n); return c ? "-" + c->tag : ""; }        // (as it stands at the corner of a name: ui.named)
  bool mate(const std::string& n) const { return ours >= 0 && of(n) == ours; }
  ClanRank rank() const { const Clan* c = mine(); const ClanMan* m = c ? c->man("") : nullptr; return m ? m->rank : ROOKIE; }
  const std::vector<int>& ladder() const;                  // all of them, the best first
  int place(int id) const;                                 // 1 is the best
  // ---- ours, and who would like to be in it
  struct Ask { std::string name; double at = 0; };
  std::vector<Ask> asks;
  struct Offer { int clan = -1; std::string by; double at = 0; };
  std::vector<Offer> offers;                               // clans that would like to have us
  std::map<std::string, double> sent;                      // whom we have invited, and when they answer
  int asked = -1; double askedT = 0;                       // whom we have asked to take us, and when they answer
  enum GoalKind { KILLS, HEADS, WINS, MATCHES, WARS, GOALS };
  struct Goal { int kind = 0, need = 0, have = 0, pay = 0; };
  std::vector<Goal> goals;                                 // of this week, done by all of us together
  static std::string goalText(const Goal& g);
  double weekEnds() const;
  struct Said { std::string who, text; double at = 0; bool system = false; };      // who: "" is us
  std::deque<Said> talk;
  int unread = 0, calls = 0;                               // calls: so many of them say our name
  // ---- what one does. (What comes back is what is to be said of it: "" is well done)
  std::string why(const std::string& name, const std::string& tag, bool founding) const;        // why it may not be called that
  bool found(const std::string& name, const std::string& tag, const std::string& motto, const Emblem& e);
  void change(const std::string& motto, const Emblem& e, int entry, int from);
  void apply(int id);                                      // into it at once, or they think about it
  void takeBack() { asked = -1; }
  void offer(size_t k, bool yes);
  void leave();                                            // (and if we were its master, the best of the others is it now; and if there is nobody else it is no more)
  void disband();
  std::string invite(const std::string& n);
  void answer(const std::string& n, bool yes);             // to one who has asked
  void kick(const std::string& n);
  void raise(const std::string& n, int by);                // a rank up or down
  void hand(const std::string& n);                         // he is its master now
  void speak(const std::string& text);
  void read() { unread = calls = 0; }
  // ---- wars
  int foe(Rng& r) const;                                   // one about as good as ours
  bool takes(int foe, Rng& r) const;                       // whether they would fight us
  std::vector<std::string> side(int id, int n, Rng& r) const;     // who goes: those who are about, the best first; whoever is hired to fill it up is in no clan of theirs
  int fought(int foe, bool won, int us, int them, int mode);      // gives what it did to our rating
  void played(const std::vector<std::string>& ours_, bool well);  // after a match with these on our side: somebody may like to have us, or to come to us

 private:
  std::string file;
  bool dirty = false;
  Rng rng{77};
  double t = 0, saveT = 0, pollT = 0, warT = 60, askT = 25, offerT = 160, talkT = 30, moveT = 90, soloT = 240;
  int week = 0;
  mutable std::vector<int> rows; mutable double rowsT = -9;
  std::unordered_map<std::string, int> in;                 // whose clan is whose
  struct Was { u32 xp = 0; int kills = 0, heads = 0, wins = 0, matches = 0; };
  std::unordered_map<std::string, Was> was;                // what everybody had when we last looked
  struct Due { double at; std::string who, text; };
  std::vector<Due> dues;
  std::deque<const char*> lately;
  static double clock();
  static int weekOf(double at);
  void begin();                                            // the clans there have always been
  void index();
  void poll();
  void tidy(Clan& c);
  void report(Clan& c, int kind, const std::string& text);
  void tell(const std::string& toast, bool always = false);   // (while we play, only what cannot wait)
  void leaveOut(const std::string& n);                     // out of whatever clan he is in
  void enter(Clan& c, const std::string& n, ClanRank r = ROOKIE);
  void simulate(Clan& a, Clan& b, double at, bool say);
  void goals_();
  void done(int kind, int n);
  void later(const std::string& who, const std::string& text, double in);
  void line(const std::vector<const char*>& bank, const std::string& who, double in, const std::string& about = "", int k = 0);
  void react(const std::vector<const char*>& bank, int many, double in, const std::string& about = "", int k = 0, const std::string& but = "");
  std::vector<std::string> about(const Clan& c) const;     // who of it is here
  void chatter();
};
extern Clans clans;

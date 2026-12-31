// Whom we know: friends, those we asked and those who ask us, what has been written to and fro, and what the lobby says out loud (its channel).
// Kept in data/friends.json. The others answer in their own time, and what they say of themselves is so: where they are, what they carry, how far they are.
#pragma once
#include "people.h"
#include "../base/rng.h"
#include "../match/chat.h"
#include <deque>
#include <map>

std::string lowered(std::string s);
std::string called(const std::string& name);               // what somebody is called when one writes to them: without the tag in front of it

bool named(const std::string& low, const std::string& name);   // is this one meant by it
std::string spoken(const std::string& name);               // ...and as they write it: a game master with his tag, which is red wherever it stands

struct Letter { bool mine = false; double at = 0; std::string text; };
enum Tie : u8 { NOTHING, ASKED, ASKS, FRIENDS };       // we asked them, they ask us
class Social {
 public:
  struct With { Tie bond = NOTHING; double since = 0, due = 0; std::vector<Letter> talk; int unread = 0; };
  struct Said { std::string name, text; bool mine = false, system = false; int big = 0; };   // big: something a game master has done: 1 red, 2 gold, 3 blue
  // ---- what a game master may do (deeds.cpp)
  enum Deed : u8 { BAN, UNBAN, MUTE, UNMUTE, WARN, VIP, NOVIP, LEVEL, SAY, VIPALL, GIFT, LOCK, WIPE, RESET, RESTORE };
  std::string deed(Deed d, const std::string& n, double secs = 0, const std::string& why = "");   // gives what is to be said of it to him
  struct Big { int kind = 0; std::string head, text; } big; float bigT = 99;   // right across the screen, and since when
  bool hush = false;                                       // only he may write
  std::function<void(const std::string&)> kick;            // out of whatever room they are in
  std::vector<std::string> playing() const;
  // ---- what they say to what somebody types (talk.cpp): in the lobby, and in a match
  struct Retort { std::string who, text; double in; };
  std::vector<Retort> retorts(const std::string& text, const std::vector<std::string>& crowd, bool gm);
  static bool means(const std::string& low, const std::string& name);
  void load(const std::string& path, const Json& words);
  void save();
  void tick(float dt, const std::vector<RoomOf>& rooms);   // the lobby lives on, whatever we do
  // ---- what one does
  void ask(const std::string& n);
  void accept(const std::string& n);
  void drop(const std::string& n);                         // takes a request back, turns one down, ends it
  void write(const std::string& n, const std::string& text);
  void say(const std::string& text);                       // out loud
  void saw(const std::vector<std::string>& who, int kills, int deaths);   // they have watched us play
  void read(const std::string& n);
  void played(const std::vector<std::string>& ours, const std::vector<std::string>& theirs, bool won);   // after a match with them
  // ---- what there is
  Tie bond(const std::string& n) const { auto it = all.find(n); return it == all.end() ? NOTHING : it->second.bond; }
  const With* with(const std::string& n) const { auto it = all.find(n); return it == all.end() ? nullptr : &it->second; }
  std::vector<std::string> those(Tie b) const;            // the one who came last first; friends: those who are about first
  std::vector<std::string> talks() const;                  // whom something has been written with, the latest first
  int unread() const;
  int asking() const { return (int)those(ASKS).size(); }
  // where somebody is: the place of their room in the list, IN_LOBBY, or AWAY
  enum { IN_LOBBY = -1, AWAY = -2 };
  int where(const std::string& n) const;
  std::vector<std::string> here;                           // in the lobby, in no room
  std::deque<Said> channel;
  std::deque<std::string> news;                            // what somebody ought to hear of at once, taken by whoever shows it
  bool dirty = false;
  bool out = false;                                        // we are in a match: nobody talks to us in the lobby

 private:
  struct Due { double at; int what; std::string who, text; };   // 0 a letter of theirs, 1 their answer to a request, 2 a line in the channel, 3 a request of theirs
  std::map<std::string, With> all;
  std::vector<Due> dues;
  std::unordered_map<std::string, std::vector<std::string>> lines;
  const std::vector<RoomOf>* rooms = nullptr;
  std::unordered_map<std::string, int> at;                 // room of each
  std::string file;
  double t = 0, saveT = 0, nextLine = 4, nextMove = 12;
  Rng rng{(u64)1};
  std::string last;
  static double clock();
  std::string line(const char* kind, const std::string& who, const std::string& whom, const RoomOf* r = nullptr, int k = 0);
  std::string answer(const std::string& who, const std::string& heard);
  std::string manner(const std::string& who, std::string s) const;
  void letter(const std::string& who, const std::string& text, double in);
  void think();
  void single();                                           // one of them says one thing
  // ---- (banter.cpp) several of them, with one another and with us
  struct Part { std::string who[4], won, lost; int points = 0, x = 0, y = 0; };
  static std::string words(const std::string& l, const Part& c);
  const char* fresh(const std::vector<const char*>& bank);
  void later(const std::string& who, const std::string& text, double in);
  std::string somebody(int nature, const std::vector<std::string>& but);
  double scene(bool past = false);
  void heardUs(const std::string& text);
  void greet();
  void poke();
  void shout(int kind, const std::string& head, const std::string& text, bool wide = true);
  void react(const std::vector<const char*>& bank, const std::string& whom, int many, double in);
  void reply(const std::vector<const char*>& bank, const std::string& who, double in);
  void beg();
  std::string partner, pleader; double partnerT = -99, pleaT = -99;   // whom we are talking with; who has just begged to have it all back
  struct Sore { std::string who; int kind, left; double next; int x, y; };   // 0 set back, and says so; 1 banned, and others do
  std::vector<Sore> sores;
  std::string setBack(const std::string& n, bool back);
  void missed(const std::string& n);
  void whine();
  bool pleaded(const std::string& low);
  void expire();
  bool order(const std::string& text);
  bool may(const std::string& n) const;                    // write something
  std::deque<int> lately;
  std::deque<const char*> heardLately;
  double calmT = -1, pokeT = -99, nextPoke = 70;           // until when nobody dares; when somebody last asked something of us
  std::string poker;                                       // ...and who
  bool greeted = false;
};
extern Social social;
std::string lasts(double secs);                         // "1 day", "20 minutes", "forever"
// what somebody looks like to the others: always the same for their name, out of what is open to them at their level
struct Looks { int pic = 0, border = 0, card = 0; };
Looks looksOf(const std::string& name);

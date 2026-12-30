// Whom we know: friends, those we asked and those who ask us, what has been written to and fro, and what the lobby says out loud (its channel).
// Kept in data/friends.json. The others answer in their own time, and what they say of themselves is so: where they are, what they carry, how far they are.
#pragma once
#include "people.h"
#include "../base/rng.h"
#include <deque>
#include <map>

struct Letter { bool mine = false; double at = 0; std::string text; };
enum Tie : u8 { NOTHING, ASKED, ASKS, FRIENDS };       // we asked them, they ask us
class Social {
 public:
  struct With { Tie bond = NOTHING; double since = 0, due = 0; std::vector<Letter> talk; int unread = 0; };
  struct Said { std::string name, text; bool mine = false, system = false; };
  void load(const std::string& path, const Json& words);
  void save();
  void tick(float dt, const std::vector<RoomOf>& rooms);   // the lobby lives on, whatever we do
  // ---- what one does
  void ask(const std::string& n);
  void accept(const std::string& n);
  void drop(const std::string& n);                         // takes a request back, turns one down, ends it
  void write(const std::string& n, const std::string& text);
  void say(const std::string& text);                       // out loud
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
};
extern Social social;
// what somebody looks like to the others: always the same for their name, out of what is open to them at their level
struct Looks { int pic = 0, border = 0, card = 0; };
Looks looksOf(const std::string& name);

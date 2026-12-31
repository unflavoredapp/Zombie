// The big war: the places it is fought for and who holds them, the ways over the land to each of them, and what each squad is out for.
#pragma once
#include "../base/rng.h"
#include "../world/map.h"
#include "nav.h"

constexpr int SQUAD = 4;                  // so many go together
constexpr int AT_BASE = -1, AT_MATE = 100;   // where somebody comes in: in his camp, at one of the places (its number), beside one of his squad (AT_MATE + who)

struct FrontNow {
  std::string letter, name;
  vec3 at;
  float r = 25;
  int owner = -1;                         // whose it is: 0, 1; -1: nobody's
  float hold = 0;                         // -1: all of it is the first side's, 1: all of it the other's
  int in[2] = {0, 0};                     // how many of each stand there
  int gains = -1;                         // which side is getting it now
  bool fought = false;                    // both are there
  float since = 99;                       // s since it last changed hands
};
struct Front : FrontNow { std::vector<vec3> ins; };   // ...and where one can come in round it
// What one squad is about
struct Troop {
  int team = 0, goal = -1, kind = 0;      // which place, by which of the ways there
  float next = 0, since = 0;              // when it is thought over again; when they set out for it
  vec3 mid;                               // where they are, on the whole
  int up = 0;                             // how many of them are alive
  int lead = -1;                          // somebody of ours who is no bot: they go with him
  int order = -1;                         // ...or where he has told them to go
};

// Ways over the land. From every three metres of it to every place fought for and to both camps, each in three versions: the shortest, and two that go
// round by where others do not
class Lanes {
 public:
  static constexpr float CELL = 3;
  static constexpr int KINDS = 3;
  void build(const Nav& nav, const MapData& m, const std::vector<vec3>& ends);
  bool ready() const { return !far_.empty(); }
  float far(int end, int kind, vec3 p) const;                 // m to go, about (1e9: there is no way)
  bool next(int end, int kind, vec3 p, float on, vec3& out) const;   // a place about that far along it
  int ends() const { return (int)(far_.size() / KINDS); }

 private:
  int nx = 0, nz = 0;
  float x0 = 0, z0 = 0;
  std::vector<vec3> spot;                 // where one stands in each square (y below -900: nowhere)
  std::vector<u8> open;                   // to which of its eight neighbours one can walk from it
  std::vector<std::vector<u16>> far_;     // half metres to go
  int cellAt(vec3 p) const;               // (the nearest there is one can stand in)
};

struct War {
  std::vector<Front> fronts;
  std::vector<Troop> troops;              // the first side's, then the other's
  Lanes lanes;
  vec3 base[2];
  float baseYaw[2] = {0, 0};
  std::vector<vec3> camp[2];              // where one can come in there
  float x0 = 0, z0 = 0, x1 = 0, z1 = 0;   // how far the field goes
  float bleed[2] = {0, 0};
  int push[2] = {-1, -1};                 // the one a side goes for with all it can spare
  float pushT[2] = {0, 0};                // ...and till when, unless they have it before
  int tickets = 0;                        // each side's at the beginning
  bool on() const { return !fronts.empty(); }
  int held(int team) const { int n = 0; for (auto& f : fronts) n += f.owner == team; return n; }
  bool inside(vec3 p) const { return p.x > x0 && p.x < x1 && p.z > z0 && p.z < z1; }
  // how much stands between two eyes that is only leaves: 0 nothing .. 1 and more: one does not see through
  float leaves(vec3 a, vec3 b) const;
  void grow(const MapData& m);

 private:
  int gn = 0;
  float gh = 0;
  std::vector<u8> thick, low;             // four metres a square: how thick it grows there, from the ground up; ...and only up to a man's waist
};

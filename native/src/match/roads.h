// The ways there are for what does not go on feet: every four metres of the land, is there room for something three and a half metres wide, and how far is it from there
// to each of the places (roads.cpp).
#pragma once
#include "../phys/phys.h"

class Roads {
 public:
  static constexpr float CELL = 4;
  void build(const PhysWorld& w, const MapData& m, const std::vector<vec3>& ends);
  bool ready() const { return !far_.empty(); }
  bool goes(vec3 p) const;                                    // is there room there, and a way from there to all the places
  float far(int end, vec3 p) const;                           // m to go, about (1e9: no way)
  bool next(int end, vec3 p, float on, vec3& out) const;      // a place about that far along it, straight ahead of him: nothing between
  bool straight(vec3 a, vec3 b) const;                        // ...is there room all the way
  int ends() const { return (int)far_.size(); }

 private:
  int nx = 0, nz = 0;
  float x0 = 0, z0 = 0;
  std::vector<float> high;                                    // how high it is there (below -900: no room)
  std::vector<u8> open;                                       // to which of its eight neighbours one can drive
  std::vector<std::vector<u16>> far_;
  int cellAt(vec3 p) const;
};

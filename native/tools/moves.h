// How each kind of gun is fired, loaded and looked at (tools/smith.cpp bakes it, tools/drill.h says how it is told).
#pragma once
#include "drill.h"

// what one carbine differs from another by: how far its bolt goes back, whether that stays there after the last round, the time of one round after the other
struct Carbine {
  float bolt = 0.072f, cycle = 0.066f;
  bool stays = true;                       // (the bolt stays back once it is empty)
  vec3 magOut{0, -1, 0};                   // which way its magazine comes out
  float magLong = 0.075f;                  // how far it must come down to be free
  float rock = 0;                          // the magazine is rocked out by its front (degrees)
  std::string shuts = "catch";             // the hold by which its bolt is let go: "catch", or "charge" (the handle is pulled)
  vec3 pull{0, 0, 0.078f};                 // how far that handle goes
  bool withHandle = false;                 // the handle goes with the bolt
  float tac = 2.1f, dry = 2.6f;
};
void carbineMoves(const GunPlaces& g, const Carbine& c);
// the holds every gun has: a hand away from it, at the pouches
void freeHolds();

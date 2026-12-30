// Experience and levels: how far from one to the next, for everybody alike.
#pragma once
#include "../base/types.h"

constexpr int LEVELS = 119;
struct LevelAt { int level = 1; u32 into = 0, need = 1; float frac() const { return need ? (float)into / need : 1; } };
inline u32 needOf(int level) { u32 l = (u32)std::min(50, level); return 15000 + 9000 * l + 500 * l * l; }
inline LevelAt levelAt(u32 xp) {
  LevelAt o;
  o.into = xp;
  while (o.level < LEVELS && o.into >= needOf(o.level)) o.into -= needOf(o.level++);
  o.need = o.level < LEVELS ? needOf(o.level) : 0;
  return o;
}
inline u32 xpFor(int level) { u32 n = 0; for (int l = 1; l < level; l++) n += needOf(l); return n; }   // all of it, up to this level
inline int dashesOf(u32 xp) { LevelAt l = levelAt(xp); return l.need ? (int)(l.frac() * 6) : 6; }     // of the six under a badge: how many are lit

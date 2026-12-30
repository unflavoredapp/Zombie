// Seeded draws, and noise that tiles.
#pragma once
#include "vec.h"

struct Rng {
  u64 s;
  explicit Rng(u64 seed = 1) : s(seed * 0x9E3779B97F4A7C15ull + 0x632BE59BD9B4E019ull) {}
  u32 next() {
    s += 0x9E3779B97F4A7C15ull;
    u64 z = s;
    z = (z ^ (z >> 30)) * 0xBF58476D1CE4E5B9ull;
    z = (z ^ (z >> 27)) * 0x94D049BB133111EBull;
    return (u32)((z ^ (z >> 31)) >> 32);
  }
  float f() { return (next() >> 8) * (1.0f / 16777216.0f); }
  float f(float a, float b) { return a + (b - a) * f(); }
  int i(int a, int b) { return a + (int)(next() % (u32)(b - a + 1)); }  // both ends in
  bool chance(float p) { return f() < p; }
  float gauss() {
    float u = std::max(1e-7f, f()), v = f();
    return std::sqrt(-2 * std::log(u)) * std::cos(TAU * v);
  }
  vec3 inBall() {
    for (;;) { vec3 v{f(-1, 1), f(-1, 1), f(-1, 1)}; if (dot(v, v) <= 1) return v; }
  }
  vec3 onBall() { return normalize(inBall() + vec3(1e-6f, 0, 0)); }
};

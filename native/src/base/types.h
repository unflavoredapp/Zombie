// The plain types every module shares.
#pragma once
#include <cstddef>
#include <cstdint>
#include <cstring>
#include <cmath>
#include <algorithm>
#include <atomic>
#include <functional>
#include <memory>
#include <string>
#include <string_view>
#include <vector>

using u8 = uint8_t;
using u16 = uint16_t;
using u32 = uint32_t;
using u64 = uint64_t;
using i8 = int8_t;
using i16 = int16_t;
using i32 = int32_t;
using i64 = int64_t;
using f32 = float;
using f64 = double;

#if defined(_WIN32)
#define DLL_OUT extern "C" __declspec(dllexport)
#else
#define DLL_OUT extern "C"
#endif

constexpr float PI = 3.14159265358979f;
constexpr float TAU = 6.28318530717959f;

template <class T> inline T clampv(T v, T lo, T hi) { return v < lo ? lo : v > hi ? hi : v; }
inline float sq(float v) { return v * v; }
inline float sat(float v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
inline float mixf(float a, float b, float t) { return a + (b - a) * t; }
inline float smooth(float a, float b, float x) {
  float t = sat((x - a) / (b - a));
  return t * t * (3 - 2 * t);
}
// how far a value goes towards its goal in dt, at a rate that does not hang on the frame rate
inline float ease(float rate, float dt) { return 1.0f - std::exp(-rate * dt); }

template <class T, size_t N> constexpr size_t countOf(const T (&)[N]) { return N; }

inline u64 hash64(const void* p, size_t n, u64 h = 14695981039346656037ull) {
  const u8* b = (const u8*)p;
  for (size_t i = 0; i < n; i++) h = (h ^ b[i]) * 1099511628211ull;
  return h;
}
inline u64 hashStr(std::string_view s) { return hash64(s.data(), s.size()); }
inline u32 hashU32(u32 x) {
  x ^= x >> 16; x *= 0x7feb352du;
  x ^= x >> 15; x *= 0x846ca68bu;
  return x ^ (x >> 16);
}

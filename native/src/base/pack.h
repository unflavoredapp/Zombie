// A pack: named blocks of bytes in one, each on a 64-byte line. tools/pack.py lays it out; the game finds it inside assets.dll and
// maps.dll (already in memory: nothing is read or copied), a tool in a file.
//   'OGPK' u32 count, then for each { u64 hash of its name, u64 offset, u64 size, u32 name's offset, u32 0 }, sorted by hash
#pragma once
#include "types.h"
#include "files.h"

struct Blob {
  const u8* p = nullptr;
  size_t n = 0;
  explicit operator bool() const { return p != nullptr; }
  Reader reader() const { return Reader(p, n); }
};

struct Pack {
  struct Entry { u64 hash, at, size; u32 name, zero; };
  const u8* base = nullptr;
  const Entry* list = nullptr;
  u32 count = 0;
  const Pack* next = nullptr;   // where to look when it is not in this one
  bool open(const void* data) {
    if (!data || std::memcmp(data, "OGPK", 4)) return false;
    base = (const u8*)data;
    std::memcpy(&count, base + 4, 4);
    list = (const Entry*)(base + 8);
    return true;
  }
  Blob get(std::string_view name) const {
    u64 h = hashStr(name);
    u32 a = 0, b = count;
    while (a < b) {
      u32 m = (a + b) / 2;
      if (list[m].hash < h) a = m + 1; else b = m;
    }
    if (a < count && list[a].hash == h) return {base + list[a].at, (size_t)list[a].size};
    return next ? next->get(name) : Blob{};
  }
  const char* nameAt(u32 i) const { return (const char*)base + list[i].name; }
};

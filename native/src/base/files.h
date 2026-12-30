// Files, the log, the clock.
#pragma once
#include "types.h"
#include <cstdio>

using Bytes = std::vector<u8>;
// (names are utf-8 everywhere; Windows wants them told in its own way: base.cpp)
FILE* openFile(const char* path, const char* how);
void eraseFile(const char* path);
void moveFile(const char* from, const char* to);   // in the place of what is there

inline bool readFile(const char* path, Bytes& out) {
  FILE* f = openFile(path, "rb");
  if (!f) return false;
  std::fseek(f, 0, SEEK_END);
  long n = std::ftell(f);
  std::fseek(f, 0, SEEK_SET);
  out.resize(n > 0 ? (size_t)n : 0);
  size_t got = n > 0 ? std::fread(out.data(), 1, (size_t)n, f) : 0;
  std::fclose(f);
  return got == out.size();
}
inline bool writeFile(const char* path, const void* p, size_t n) {
  FILE* f = openFile(path, "wb");
  if (!f) return false;
  size_t put = std::fwrite(p, 1, n, f);
  std::fclose(f);
  return put == n;
}

// reads values one after another out of a block of bytes; past its end it reads zeros and says so (bad)
struct Reader {
  const u8* p = nullptr;
  const u8* end = nullptr;
  bool bad = false;
  Reader() = default;
  Reader(const void* d, size_t n) : p((const u8*)d), end((const u8*)d + n) {}
  template <class T> T get() {
    T v{};
    if ((size_t)(end - p) < sizeof(T)) { bad = true; p = end; return v; }
    std::memcpy(&v, p, sizeof(T));
    p += sizeof(T);
    return v;
  }
  const u8* take(size_t n) {
    if ((size_t)(end - p) < n) { bad = true; p = end; return nullptr; }
    const u8* q = p;
    p += n;
    return q;
  }
  template <class T> void list(std::vector<T>& out, size_t n) {
    const u8* q = take(n * sizeof(T));
    out.resize(q ? n : 0);
    if (q && n) std::memcpy(out.data(), q, n * sizeof(T));
  }
  template <class T> void list(std::vector<T>& out) { list(out, get<u32>()); }
  std::string str() {
    u16 n = get<u16>();
    const u8* q = take(n);
    return q ? std::string((const char*)q, n) : std::string();
  }
  void align(size_t a, const void* from) { size_t o = (size_t)(p - (const u8*)from) % a; if (o) take(a - o); }
};
struct Writer {
  Bytes b;
  template <class T> void put(const T& v) { size_t n = b.size(); b.resize(n + sizeof(T)); std::memcpy(b.data() + n, &v, sizeof(T)); }
  void raw(const void* p, size_t n) { size_t o = b.size(); b.resize(o + n); if (n) std::memcpy(b.data() + o, p, n); }
  template <class T> void list(const std::vector<T>& v) { put<u32>((u32)v.size()); raw(v.data(), v.size() * sizeof(T)); }
  void str(std::string_view s) { put<u16>((u16)s.size()); raw(s.data(), s.size()); }
  void align(size_t a) { while (b.size() % a) b.push_back(0); }
};

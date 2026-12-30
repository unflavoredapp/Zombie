// A small reader of JSON text: what a map says of itself (spawns, sites, names), and the tables the tools write.
#pragma once
#include "types.h"
#include "vec.h"
#include <cstdlib>

struct Json {
  enum Kind : u8 { NUL, BOOL, NUM, STR, LIST, MAP } kind = NUL;
  double n = 0;
  std::string s;
  std::vector<Json> v;             // a list's items, a map's values
  std::vector<std::string> keys;   // ...and its keys, in the order they were written

  bool has(std::string_view k) const { for (auto& q : keys) if (q == k) return true; return false; }
  const Json& operator[](std::string_view k) const {
    for (size_t i = 0; i < keys.size(); i++) if (keys[i] == k) return v[i];
    return none();
  }
  const Json& operator[](size_t i) const { return kind == LIST && i < v.size() ? v[i] : none(); }
  const Json& operator[](int i) const { return (*this)[(size_t)i]; }
  size_t size() const { return v.size(); }
  explicit operator bool() const { return kind != NUL && !(kind == BOOL && n == 0); }
  float f(float d = 0) const { return kind == NUM || kind == BOOL ? (float)n : d; }
  int i(int d = 0) const { return kind == NUM || kind == BOOL ? (int)n : d; }
  const std::string& str() const { return s; }
  vec3 xyz() const { return {(*this)["x"].f(), (*this)["y"].f(), (*this)["z"].f()}; }
  const std::vector<Json>& list() const { return v; }
  static const Json& none() { static const Json j; return j; }

  static Json parse(std::string_view t) { const char* p = t.data(); Json j; read(p, t.data() + t.size(), j); return j; }

 private:
  static void skip(const char*& p, const char* e) { while (p < e && (*p == ' ' || *p == '\n' || *p == '\r' || *p == '\t')) p++; }
  static void text(const char*& p, const char* e, std::string& o) {
    p++;
    while (p < e && *p != '"') {
      if (*p != '\\') { o += *p++; continue; }
      if (++p >= e) break;
      char c = *p++;
      if (c == 'n') o += '\n'; else if (c == 't') o += '\t'; else if (c == 'r') o += '\r'; else if (c == 'b' || c == 'f') o += ' ';
      else if (c == 'u' && e - p >= 4) {
        u32 u = (u32)std::strtoul(std::string(p, 4).c_str(), nullptr, 16);
        p += 4;
        if (u >= 0xD800 && u < 0xDC00 && e - p >= 6 && p[0] == '\\' && p[1] == 'u') { u32 w = (u32)std::strtoul(std::string(p + 2, 4).c_str(), nullptr, 16); u = 0x10000 + ((u - 0xD800) << 10) + (w - 0xDC00); p += 6; }
        if (u < 0x80) o += (char)u;
        else if (u < 0x800) { o += (char)(0xC0 | u >> 6); o += (char)(0x80 | (u & 63)); }
        else if (u < 0x10000) { o += (char)(0xE0 | u >> 12); o += (char)(0x80 | ((u >> 6) & 63)); o += (char)(0x80 | (u & 63)); }
        else { o += (char)(0xF0 | u >> 18); o += (char)(0x80 | ((u >> 12) & 63)); o += (char)(0x80 | ((u >> 6) & 63)); o += (char)(0x80 | (u & 63)); }
      } else o += c;
    }
    p++;
  }
  static void read(const char*& p, const char* e, Json& j) {
    skip(p, e);
    if (p >= e) return;
    if (*p == '{' || *p == '[') {
      bool map = *p == '{';
      char close = map ? '}' : ']';
      j.kind = map ? MAP : LIST;
      p++;
      for (;;) {
        skip(p, e);
        if (p >= e) return;
        if (*p == close) { p++; return; }
        if (*p == ',') { p++; continue; }
        if (map) {
          if (*p != '"') { p++; continue; }
          std::string k;
          text(p, e, k);
          j.keys.push_back(std::move(k));
          skip(p, e);
          if (p < e && *p == ':') p++;
        }
        j.v.emplace_back();
        read(p, e, j.v.back());
      }
    }
    if (*p == '"') { j.kind = STR; text(p, e, j.s); return; }
    if (*p == 't') { j.kind = BOOL; j.n = 1; p += 4; return; }
    if (*p == 'f') { j.kind = BOOL; p += 5; return; }
    if (*p == 'n') { p += 4; return; }
    char* q = nullptr;
    char buf[40];
    size_t k = 0;
    while (p + k < e && k < 39 && std::strchr("+-0123456789.eE", p[k])) { buf[k] = p[k]; k++; }
    buf[k] = 0;
    j.n = std::strtod(buf, &q);
    j.kind = NUM;
    p += k ? k : 1;
  }
};

// ...and a small writer of it
struct JsonOut {
  std::string s;
  bool first = true;
  JsonOut& open(char c) { comma(); s += c; first = true; return *this; }
  JsonOut& close(char c) { s += c; first = false; return *this; }
  JsonOut& key(std::string_view k) { comma(); text(k); s += ':'; first = true; return *this; }
  JsonOut& num(double v) { comma(); char b[40]; if (v == (double)(long long)v && std::fabs(v) < 1e15) std::snprintf(b, sizeof b, "%lld", (long long)v); else std::snprintf(b, sizeof b, "%.6g", v); s += b; return *this; }
  JsonOut& str(std::string_view v) { comma(); text(v); return *this; }
  JsonOut& yes(bool v) { comma(); s += v ? "true" : "false"; return *this; }

 private:
  void comma() { if (!first) s += ','; first = false; }
  void text(std::string_view v) {
    s += '"';
    for (char c : v) { if (c == '"' || c == '\\') s += '\\', s += c; else if (c == '\n') s += "\\n"; else if ((u8)c < 32) s += ' '; else s += c; }
    s += '"';
  }
};

// Small things made on the spot out of flat pieces, each with a surface of the world's: a step, a lamp's fork, its drum. They go into the frame's loose
// things (Renderer::loose) with the light of where they are.
#pragma once
#include "../engine/render.h"

namespace bits {
inline void corner(MeshOut& o, vec3 p, vec3 n, float u, float v, int mat) {
  WVert w{};
  w.pos = p;
  setNormal(w, n);
  w.u = (u16)std::lround(clampv(u, 0.0f, 63.9f) * 1024); w.v = (u16)std::lround(clampv(v, 0.0f, 63.9f) * 1024);
  w.mat = (u8)mat; w.page = 255; w.sun = 255; w.vary = 128;
  w.col[0] = w.col[1] = w.col[2] = w.col[3] = 255;
  for (auto& e : w.edge) e = toHalf(0.5f);
  o.v.push_back(w);
}
// a flat piece: a corner of it, its two sides (left round, seen from outside), how large its surface's picture is
inline void sheet(MeshOut& o, vec3 at, vec3 a, vec3 b, int mat, float tile) {
  u32 k = (u32)o.v.size();
  vec3 n = normalize(cross(a, b));
  float la = length(a) / tile, lb = length(b) / tile;
  corner(o, at, n, 0, 0, mat); corner(o, at + a, n, la, 0, mat); corner(o, at + a + b, n, la, lb, mat); corner(o, at + b, n, 0, lb, mat);
  for (u32 i : {0u, 1u, 2u, 0u, 2u, 3u}) o.i.push_back(k + i);
}
// a block: from, to
inline void block(MeshOut& o, vec3 a, vec3 b, int mat, float tile = 0.5f) {
  vec3 d = b - a, x{d.x, 0, 0}, y{0, d.y, 0}, z{0, 0, d.z};
  sheet(o, {a.x, a.y, b.z}, x, y, mat, tile); sheet(o, {b.x, a.y, a.z}, -x, y, mat, tile);
  sheet(o, b - y, -z, y, mat, tile); sheet(o, a, z, y, mat, tile);
  sheet(o, {a.x, b.y, b.z}, x, -z, mat, tile); sheet(o, a, x, z, mat, tile);
}
// round, along z: how thick at either end, closed at z0 (dark) and z1 (its lens, when it has one)
inline void drum(MeshOut& o, vec3 c, float z0, float z1, float r0, float r1, int mat, int lens, int sides = 14) {
  for (int k = 0; k < sides; k++) {
    float a = k * TAU / sides, b = (k + 1) * TAU / sides;
    vec3 p{std::cos(a), std::sin(a), 0}, q{std::cos(b), std::sin(b), 0};
    u32 i = (u32)o.v.size();
    corner(o, c + p * r0 + vec3(0, 0, z0), p, 0, 0, mat); corner(o, c + q * r0 + vec3(0, 0, z0), q, 0.2f, 0, mat); corner(o, c + q * r1 + vec3(0, 0, z1), q, 0.2f, 0.6f, mat); corner(o, c + p * r1 + vec3(0, 0, z1), p, 0, 0.6f, mat);
    for (u32 e : {0u, 1u, 2u, 0u, 2u, 3u}) o.i.push_back(i + e);
    for (int e = 0; e < 2; e++) {
      const float r = e ? r1 : r0, z = e ? z1 : z0;
      const vec3 n{0, 0, e ? 1.0f : -1.0f};
      u32 j = (u32)o.v.size();
      const int m = e && lens >= 0 ? lens : mat;
      corner(o, c + vec3(0, 0, z), n, 0.5f, 0.5f, m); corner(o, c + p * r + vec3(0, 0, z), n, 0.5f + 0.5f * p.x, 0.5f + 0.5f * p.y, m); corner(o, c + q * r + vec3(0, 0, z), n, 0.5f + 0.5f * q.x, 0.5f + 0.5f * q.y, m);
      if (e) for (u32 i2 : {0u, 1u, 2u}) o.i.push_back(j + i2); else for (u32 i2 : {0u, 2u, 1u}) o.i.push_back(j + i2);
    }
  }
}
// one of them put into the frame at `at`, with its axes; o: the light there (MapData::openAt), `left` of it
inline void put(const MeshOut& m, vec3 at, vec3 X, vec3 Y, vec3 Z, const float* o, float left = 1) {
  MeshOut& to = renderer.loose[0];
  u32 base = (u32)to.v.size();
  for (auto& v : m.v) {
    WVert w = v;
    w.pos = at + X * v.pos.x + Y * v.pos.y + Z * v.pos.z;
    vec3 n = X * (v.n[0] / 127.0f) + Y * (v.n[1] / 127.0f) + Z * (v.n[2] / 127.0f);
    setNormal(w, n);
    w.light = packLight(vec3(o[0], o[1], o[2]) * (left * std::max(0.05f, 1 + o[3] * n.x + o[4] * n.y + o[5] * n.z))); w.sun = (u8)(sat(o[6]) * 255);
    to.v.push_back(w);
  }
  for (u32 i : m.i) to.i.push_back(base + i);
}
}

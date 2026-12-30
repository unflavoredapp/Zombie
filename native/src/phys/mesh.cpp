// The pieces as they are now, as triangles: whole ones as the map drew them, shards with their broken edges.
#include "phys.h"
#include "../world/surfaces.h"

static float hash3(vec3 p, u32 s) { return (hashU32((u32)(int)std::lround(p.x * 512) * 73856093u ^ (u32)(int)std::lround(p.y * 512) * 19349663u ^ (u32)(int)std::lround(p.z * 512) * 83492791u ^ s * 2654435761u) & 0xffff) / 65535.0f; }

// (a lamp or a screen that has come down shines no more: its glass, dark)
static u16 dead(u16 mat) {
  static const u16 tube = (u16)matOf("hall_white"), screen = (u16)matOf("hall_gloss");
  const MatDef& d = matDefs()[mat];
  return d.glow <= 0 ? mat : d.flags & MF_PRINT ? screen : tube;
}
void PieceMesher::piece(const PhysWorld& w, u32 k, MeshOut lists[3]) {
  const Piece& p = w.pieces[k];
  const MapData& m = *w.map;
  if (p.flags & (P_GHOST | P_CAR) || p.state == GONE) return;
  const bool falls = p.state == FALLS, moved = falls || p.state == LIES;
  auto light = [&](WVert& v) {
    v.page = 255;
    if (falls) { v.light = 0; return; }
    vec3 n{v.n[0] / 127.0f, v.n[1] / 127.0f, v.n[2] / 127.0f};
    float sun = 1;
    v.light = packLight(m.openLight(v.pos + n * 0.12f, n, &sun));
    v.sun = (u8)std::lround(sat(sun) * 255);
  };
  // ---- a prop, where it stands or wherever it has got to
  if (p.flags & P_PROP) {
    const Prop& q = m.props[p.prop];
    const Model& mo = (*w.models)[q.model];
    if (!moved) { modelMesh(mo, q, m.propLight.empty() ? nullptr : &m.propLight[q.light], m.propSun.empty() ? nullptr : &m.propSun[q.light / 4], lists); return; }
    size_t from[3] = {lists[0].v.size(), lists[1].v.size(), lists[2].v.size()};
    Prop z = q;
    z.pos = -mo.bounds.mid(); z.ry = 0;
    modelMesh(mo, z, nullptr, nullptr, lists);
    for (int l = 0; l < 3; l++) for (size_t i = from[l]; i < lists[l].v.size(); i++) {
      WVert& v = lists[l].v[i];
      v.pos = p.shape.pos + p.shape.m * v.pos;
      setNormal(v, p.shape.m * vec3(v.n[0] / 127.0f, v.n[1] / 127.0f, v.n[2] / 127.0f));
      light(v);
    }
    return;
  }
  const u16 mat = moved || p.flags & P_OUT ? dead(p.mat) : p.mat;
  int l = listOf(mat);
  if (l < 0) return;
  MeshOut& out = lists[l];
  // (a panel of what is still whole: that is drawn once, as the map has it)
  if (p.flags & P_PANEL && !w.opened[p.part]) { if (k == p.part) partMesh(m, p.part, out, false); return; }
  if (!(p.flags & (P_SHARD | P_PANEL))) {
    const Part& q = m.parts[p.part];
    if (!moved && !(p.flags & P_OUT)) { partMesh(m, p.part, out, p.flags & P_BARE); return; }
    Part z = q;
    if (!moved) { z.mat = mat; partMesh(m, z, m.faces.empty() ? nullptr : &m.faces[q.face], out, p.flags & P_BARE); return; }
    z.pos = p.shape.pos; z.rot = toQuat(p.shape.m); z.mat = mat;
    partMesh(m, z, nullptr, out, true, !falls);
    return;
  }
  // ---- a shard. Its picture and its light are those of the whole it was of, where that stood
  const Prism& s = p.shape;
  const bool own = p.part != NOBODY;
  const Part* q = own ? &m.parts[p.part] : nullptr;
  const bool box = own && q->shape == BOX;
  Prism was = s;
  if (own) { was.pos = q->pos; was.m = toMat3(q->rot); }
  const MatDef& d = matDefs()[mat];
  const int inside = brokenMat(p.stuff);
  const float isize = surfaceSize(matDefs()[inside].surface) * matDefs()[inside].scale, depth = s.hi - s.lo;
  const int n = (int)s.pts.size();
  const vec3 tone = brokenTint(p.mat);
  const bool upright = own && std::fabs(q->rot.x) < 1e-4f && std::fabs(q->rot.z) < 1e-4f;
  const u8 vary = own ? (u8)(hashU32((u32)(int)std::lround(dot(was.m.c[s.ax], was.pos) * 10) * 31u + p.mat) & 255) : (u8)(k * 37);
  vec2 half(1e9f);
  if (box) { vec3 h = q->half; half = {h[(s.ax + 1) % 3], h[(s.ax + 2) % 3]}; }
  // which sides show, and which of those are broken
  std::vector<u8> side(n);  // 0 covered, 1 as it was built, 2 broken
  for (int i = 0; i < n; i++) {
    u32 o = i < (int)p.over.size() ? p.over[i] : NOBODY;
    if (o != NOBODY) { const Piece& z = w.pieces[o]; side[i] = z.state == p.state && z.body == p.body && !(p.state == LIES) ? 0 : 2; continue; }
    vec2 a = s.pts[i], b = s.pts[(i + 1) % n];
    bool edge = box && ((std::fabs(std::fabs(a.x) - half.x) < 2e-3f && std::fabs(a.x - b.x) < 2e-3f) || (std::fabs(std::fabs(a.y) - half.y) < 2e-3f && std::fabs(a.y - b.y) < 2e-3f));
    side[i] = edge ? 1 : 2;
  }
  // its outline again, ragged where it is broken: on the near face, half way in, on the far one
  struct Pt { vec2 p[3]; int of; };
  std::vector<Pt> ring;
  const bool wood = p.stuff == Stuff::WOOD || p.stuff == Stuff::PAPER, metal = p.stuff == Stuff::METAL || p.stuff == Stuff::TIN;
  float rag = metal ? 0.012f : wood ? 0.03f : std::min(0.035f, depth * 0.3f + 0.008f);
  for (int i = 0; i < n; i++) {
    vec2 a = s.pts[i], b = s.pts[(i + 1) % n], e = b - a;
    float L = length(e);
    vec2 o = L > 1e-6f ? vec2(e.y, -e.x) / L : vec2(0, 0);
    int cuts = side[i] == 2 && L > 0.06f ? clampv((int)std::ceil(L / (wood ? 0.07f : 0.1f)), 1, 14) : 1;
    bool r0 = side[i] == 2 && side[(i + n - 1) % n] == 2;  // (a corner between two broken sides is ragged as well)
    for (int c = 0; c < cuts; c++) {
      Pt t;
      t.of = i;
      vec2 at = a + e * ((float)c / cuts);
      vec3 key = was.at(at, 0);
      for (int j = 0; j < 3; j++) {
        float k0 = (c || r0) && side[i] == 2 ? 1.0f : 0.0f, v = hash3(key, 7 + j) * 2 - 1, u = hash3(key, 17 + j) * 2 - 1;
        t.p[j] = at + (o * (v * rag * (j == 1 ? 1.5f : 1) - (j == 1 ? 0 : rag * 0.25f)) + (L > 1e-6f ? e / L : vec2(0, 0)) * (u * std::min(rag, L / cuts * 0.3f))) * k0 - (k0 > 0 && r0 && !c ? o * 0.0f : vec2(0, 0));
      }
      ring.push_back(t);
    }
  }
  int R = (int)ring.size();
  const bool thin = depth < 0.03f;
  float hs[3] = {s.lo, (s.lo + s.hi) * 0.5f, s.hi};
  // ---- its two faces
  for (int f = 0; f < 2; f++) {
    float h = f ? s.lo : s.hi;
    int lev = f ? 0 : 2;
    vec3 nn = s.m.c[s.ax] * (f ? -1.0f : 1.0f), nw = was.m.c[s.ax] * (f ? -1.0f : 1.0f);
    const Face* fc = nullptr;
    FaceFrame ff{};
    Lay lay{};
    if (own) {
      if (box) { ff = boxFace(*q, s.ax * 2 + f); fc = m.faces.empty() ? nullptr : &m.faces[q->face + s.ax * 2 + f]; if (fc && (!fc->w || fc->bits & FB_HID)) { if (p.flags & P_PANEL && !(p.flags & P_BARE) && !moved) continue; fc = nullptr; } }
      else { ff.o = was.pos; ff.u = was.m.c[(s.ax + 1) % 3] * 2; ff.v = was.m.c[(s.ax + 2) % 3] * 2; ff.n = nw; }
      lay = layOf(*q, ff, upright);
    } else { float z = 1 / (surfaceSize(d.surface) * d.scale); lay.au = was.m.c[(s.ax + 1) % 3] * z; lay.av = was.m.c[(s.ax + 2) % 3] * z; lay.ou = lay.ov = 0.37f; }
    std::vector<vec3> wp;
    for (auto& t : ring) wp.push_back(was.at(t.p[lev], h));
    wp.push_back(was.at(s.mid(), h));
    float u0 = 1e9f, v0 = 1e9f, u1 = -1e9f, v1 = -1e9f;
    for (vec3 v : wp) { float a = dot(v, lay.au) + lay.ou, b = dot(v, lay.av) + lay.ov; u0 = std::min(u0, a); v0 = std::min(v0, b); u1 = std::max(u1, a); v1 = std::max(v1, b); }
    u0 = std::floor(u0); v0 = std::floor(v0);
    u32 base = (u32)out.v.size();
    for (int i = 0; i <= R; i++) {
      WVert v;
      setPlain(v, mat, vary);
      vec2 at = i < R ? ring[i].p[lev] : s.mid();
      v.pos = s.at(at, h);
      setNormal(v, nn);
      v.u = (u16)clampv((int)std::lround((dot(wp[i], lay.au) + lay.ou - u0) * 1024), 0, 65535); v.v = (u16)clampv((int)std::lround((dot(wp[i], lay.av) + lay.ov - v0) * 1024), 0, 65535);
      if (fc && !moved) {
        float a = sat(dot(wp[i] - ff.o, ff.u) / dot(ff.u, ff.u)), b = sat(dot(wp[i] - ff.o, ff.v) / dot(ff.v, ff.v)), z = 65535.0f / m.lightSize;
        v.page = fc->page;
        v.light = (u32)std::lround((fc->x + 0.5f + a * (fc->w - 1)) * z) | (u32)std::lround((fc->y + 0.5f + b * (fc->h - 1)) * z) << 16;
      } else light(v);
      out.v.push_back(v);
    }
    for (int i = 0; i < R; i++) { u32 a = base + i, b = base + (i + 1) % R; out.i.push_back(base + R); out.i.push_back(f ? b : a); out.i.push_back(f ? a : b); }
  }
  // ---- its sides
  MeshOut& brk = lists[0];
  for (int i = 0; i < R; i++) {
    int of = ring[i].of;
    if (!side[of]) continue;
    const Pt &A = ring[i], &B = ring[(i + 1) % R];
    vec2 e = s.pts[(of + 1) % n] - s.pts[of], o = normalize(vec2(e.y, -e.x));
    if (side[of] == 1) {
      // as it was built: that face of the whole
      int ax = std::fabs(o.x) > std::fabs(o.y) ? (s.ax + 1) % 3 : (s.ax + 2) % 3;
      bool neg = (std::fabs(o.x) > std::fabs(o.y) ? o.x : o.y) < 0;
      FaceFrame ff = boxFace(*q, ax * 2 + neg);
      const Face* fc = m.faces.empty() ? nullptr : &m.faces[q->face + ax * 2 + neg];
      if (fc && (!fc->w || fc->bits & FB_HID)) { if (!(p.flags & P_BARE) && !moved) continue; fc = nullptr; }
      Lay lay = layOf(*q, ff, upright);
      vec2 pt[4] = {A.p[0], B.p[0], B.p[2], A.p[2]};
      float hh[4] = {s.lo, s.lo, s.hi, s.hi};
      float u0 = 1e9f, v0 = 1e9f;
      vec3 wp[4];
      for (int j = 0; j < 4; j++) { wp[j] = was.at(pt[j], hh[j]); u0 = std::min(u0, dot(wp[j], lay.au) + lay.ou); v0 = std::min(v0, dot(wp[j], lay.av) + lay.ov); }
      u0 = std::floor(u0); v0 = std::floor(v0);
      u32 base = (u32)out.v.size();
      for (int j = 0; j < 4; j++) {
        WVert v;
        setPlain(v, mat, vary);
        v.pos = s.at(pt[j], hh[j]);
        setNormal(v, s.m * s.local(o, 0));
        v.u = (u16)clampv((int)std::lround((dot(wp[j], lay.au) + lay.ou - u0) * 1024), 0, 65535); v.v = (u16)clampv((int)std::lround((dot(wp[j], lay.av) + lay.ov - v0) * 1024), 0, 65535);
        if (fc && !moved) {
          float a = sat(dot(wp[j] - ff.o, ff.u) / dot(ff.u, ff.u)), b = sat(dot(wp[j] - ff.o, ff.v) / dot(ff.v, ff.v)), z = 65535.0f / m.lightSize;
          v.page = fc->page;
          v.light = (u32)std::lround((fc->x + 0.5f + a * (fc->w - 1)) * z) | (u32)std::lround((fc->y + 0.5f + b * (fc->h - 1)) * z) << 16;
        } else light(v);
        out.v.push_back(v);
      }
      for (u32 j : {0u, 1u, 2u, 0u, 2u, 3u}) out.i.push_back(base + j);
      continue;
    }
    for (int j = thin ? 1 : 0; j < 2; j++) {
      vec3 c[4] = {s.at(A.p[thin ? 0 : j], thin ? s.lo : hs[j]), s.at(B.p[thin ? 0 : j], thin ? s.lo : hs[j]), s.at(B.p[j + 1], hs[j + 1]), s.at(A.p[j + 1], hs[j + 1])};
      vec3 nn = cross(c[1] - c[0], c[3] - c[0]);
      if (length2(nn) < 1e-14f) nn = s.m * s.local(o, 0);
      nn = normalize(nn);
      if (dot(nn, s.m * s.local(o, 0)) < 0) nn = -nn;
      float run = hash3(was.at(s.pts[of], 0), 3) * 8;
      u32 base = (u32)brk.v.size();
      static const int J[4] = {0, 0, 1, 1};
      for (int v = 0; v < 4; v++) {
        WVert x;
        setPlain(x, (u16)inside, (u8)(hash3(was.at(s.pts[of], 0), 5) * 255));
        x.pos = c[v];
        for (int z = 0; z < 3; z++) x.col[z] = (u8)std::lround(std::sqrt(tone[z]) * 255);
        setNormal(x, nn);
        vec2 at = v == 0 || v == 3 ? A.p[1] : B.p[1];
        float along = dot(at - s.pts[of], normalize(e)) / isize + run, up = (thin && J[v] == 0 ? 0 : hs[std::min(2, j + J[v])] - s.lo) / isize;
        x.u = (u16)clampv((int)std::lround((along + 1) * 1024), 0, 65535); x.v = (u16)clampv((int)std::lround((up + 1) * 1024), 0, 65535);
        light(x);
        brk.v.push_back(x);
      }
      // (seen from without)
      bool turn = dot(cross(c[1] - c[0], c[2] - c[0]), nn) < 0;
      if (turn) for (u32 v : {0u, 2u, 1u, 0u, 3u, 2u}) brk.i.push_back(base + v); else for (u32 v : {0u, 1u, 2u, 0u, 2u, 3u}) brk.i.push_back(base + v);
    }
    // iron stands out of broken concrete
    if (p.stuff == Stuff::CONCRETE && depth > 0.1f && !falls) {
      vec3 key = was.at(A.p[1], 0);
      if (hash3(key, 31) < 0.42f) {
        static const int iron = matOf("rebar");
        vec3 at = s.at(A.p[1], mixf(s.lo, s.hi, hash3(key, 32) < 0.5f ? 0.28f : 0.72f)), dir = normalize(s.m * s.local(o, (hash3(key, 33) - 0.5f) * 0.7f) + vec3(0, (hash3(key, 34) - 0.6f) * 0.7f, 0)), t, b2;
        basisOf(dir, t, b2);
        float len = 0.08f + 0.26f * hash3(key, 35), rr = 0.006f;
        vec3 end = at + dir * len + t * (len * 0.3f * (hash3(key, 36) - 0.5f));
        for (int z = 0; z < 4; z++) {
          float a0 = z * PI / 2, a1 = (z + 1) * PI / 2;
          vec3 r0 = t * std::cos(a0) + b2 * std::sin(a0), r1 = t * std::cos(a1) + b2 * std::sin(a1), c[4] = {at - dir * 0.03f + r0 * rr, at - dir * 0.03f + r1 * rr, end + r1 * rr, end + r0 * rr};
          u32 base = (u32)brk.v.size();
          for (int v = 0; v < 4; v++) { WVert x; setPlain(x, (u16)iron, 90); x.pos = c[v]; setNormal(x, v == 0 || v == 3 ? r0 : r1); x.u = (u16)((v == 1 || v == 2) * 200 + z * 200); x.v = (u16)((v > 1) * 900); light(x); brk.v.push_back(x); }
          for (u32 v : {0u, 1u, 2u, 0u, 2u, 3u}) brk.i.push_back(base + v);
        }
      }
    }
  }
  // ---- cracks run on from it into what still stands beside it
  if (p.state == STANDS && !wood && !metal) for (int i = 0; i < n; i++) {
    if (side[i] || p.over[i] < k) continue;
    const Piece& z = w.pieces[p.over[i]];
    if (std::max(s.area(), z.shape.area()) > 0.9f) continue;
    static const int dark = matOf("crack");
    vec2 a = s.pts[i], b = s.pts[(i + 1) % n], e = b - a;
    float L = length(e);
    if (L < 0.05f) continue;
    vec2 o = vec2(e.y, -e.x) / L;
    int cuts = clampv((int)std::ceil(L / 0.11f), 1, 8);
    for (int f = 0; f < 2; f++) {
      float h = f ? s.lo - 0.0015f : s.hi + 0.0015f;
      vec3 nn = s.m.c[s.ax] * (f ? -1.0f : 1.0f);
      u32 base = (u32)brk.v.size();
      for (int c = 0; c <= cuts; c++) {
        vec2 at = a + e * ((float)c / cuts);
        vec3 key = was.at(at, 0);
        float off = c && c < cuts ? (hash3(key, 51) - 0.5f) * 0.03f : 0, wd = 0.0012f + 0.0035f * hash3(key, 52);
        for (int v = 0; v < 2; v++) { WVert x; setPlain(x, (u16)dark, 128); x.pos = s.at(at + o * (off + (v ? wd : -wd)), h); setNormal(x, nn); x.u = 100; x.v = 100; light(x); brk.v.push_back(x); }
      }
      for (int c = 0; c < cuts; c++) {
        u32 v = base + c * 2;
        // (v outward side first)
        vec3 g = cross(brk.v[v + 1].pos - brk.v[v].pos, brk.v[v + 2].pos - brk.v[v].pos);
        if (dot(g, nn) > 0) for (u32 y : {v, v + 1, v + 2, v + 1, v + 3, v + 2}) brk.i.push_back(y); else for (u32 y : {v, v + 2, v + 1, v + 1, v + 2, v + 3}) brk.i.push_back(y);
      }
    }
  }
}
// one piece, and what of it is left out from afar
void PieceMesher::sorted(const PhysWorld& w, u32 k, MeshOut lists[3]) {
  const Piece& p = w.pieces[k];
  if (p.flags & P_PROP) { piece(w, k, lists); return; }        // (a model brings its own)
  const size_t from[3] = {lists[0].i.size(), lists[1].i.size(), lists[2].i.size()};
  piece(w, k, lists);
  vec3 size;
  bool round = false;
  if (p.part != NOBODY && !(p.flags & P_SHARD)) { const Part& q = w.map->parts[p.part]; size = q.half * 2.0f; round = q.shape == CYL || q.shape == CONE; }
  else {
    vec2 lo(1e9f), hi(-1e9f);
    for (vec2 q : p.shape.pts) lo = {std::min(lo.x, q.x), std::min(lo.y, q.y)}, hi = {std::max(hi.x, q.x), std::max(hi.y, q.y)};
    size = {hi.x - lo.x, hi.y - lo.y, p.shape.hi - p.shape.lo};
  }
  for (int l = 0; l < 3; l++) if (lists[l].i.size() > from[l]) leaveOut(lists[l], from[l], size, round);
}
void PieceMesher::cell(const PhysWorld& w, int cell, MeshOut lists[3]) {
  float x = w.cellFrom + (cell % w.cellsX) * w.cellSize, z = w.cellFrom + (cell / w.cellsX) * w.cellSize;
  Box3 b;
  b.lo = {x - 0.01f, -1e4f, z - 0.01f}; b.hi = {x + w.cellSize, 1e4f, z + w.cellSize};
  std::vector<u32> list;
  w.near(b, list);
  std::sort(list.begin(), list.end());
  for (u32 k : list) if (w.pieces[k].cell == cell) sorted(w, k, lists);
  int per = (int)std::lround(w.cellSize / w.map->gridStep);
  groundMesh(*w.map, (cell % w.cellsX) * per, (cell / w.cellsX) * per, per, lists[0]);
}
// all that decides what a piece looks like
u64 PieceMesher::sigOf(const PhysWorld& w, u32 k) {
  const Piece& p = w.pieces[k];
  u64 h = (u64)p.state | (u64)(p.flags & P_BARE ? 1 : 0) << 4 | (u64)(p.flags & P_OUT ? 1 : 0) << 7 | (u64)p.turns << 8 | (u64)p.shape.pts.size() << 24 | (u64)w.era << 40;
  if (p.flags & P_PANEL && p.part != NOBODY && !(p.flags & P_SHARD)) h |= (u64)(w.opened[p.part] ? 1 : 2) << 5;
  if (p.flags & (P_SHARD | P_PANEL)) for (u32 o : p.over) {
    u64 q = 3;
    if (o != NOBODY) { const Piece& z = w.pieces[o]; q = (u64)o << 1 | (z.state == p.state && z.body == p.body && p.state != LIES); }
    h = (h ^ q) * 0x9E3779B97F4A7C15ull;
    h ^= h >> 29;
  }
  return h;
}
void PieceMesher::cell(const PhysWorld& w, int cell, CellMesh& now, const CellMesh* was) {
  float x = w.cellFrom + (cell % w.cellsX) * w.cellSize, z = w.cellFrom + (cell / w.cellsX) * w.cellSize;
  Box3 b;
  b.lo = {x - 0.01f, -1e4f, z - 0.01f}; b.hi = {x + w.cellSize, 1e4f, z + w.cellSize};
  std::vector<u32> list;
  w.near(b, list);
  // (a prop is drawn where it was put, which may be a hand's breadth outside)
  list.erase(std::remove_if(list.begin(), list.end(), [&](u32 k) { return w.pieces[k].cell != cell; }), list.end());
  std::sort(list.begin(), list.end());
  list.push_back(NOBODY);   // (the ground)
  now.of.reserve(list.size());
  if (was) for (int l = 0; l < 3; l++) { now.list[l].v.reserve(was->list[l].v.size() + 2000); now.list[l].i.reserve(was->list[l].i.size() + 3000); }
  size_t j = 0;
  for (u32 k : list) {
    CellMesh::Of o;
    o.k = k; o.sig = k == NOBODY ? 1 : sigOf(w, k);
    for (int l = 0; l < 3; l++) o.v[l] = (u32)now.list[l].v.size(), o.i[l] = (u32)now.list[l].i.size();
    now.of.push_back(o);
    if (was) {
      while (j < was->of.size() && was->of[j].k < k) j++;
      if (j < was->of.size() && was->of[j].k == k && was->of[j].sig == o.sig) {
        const auto& a = was->of[j];
        bool last = j + 1 == was->of.size();
        for (int l = 0; l < 3; l++) {
          const MeshOut& s = was->list[l];
          u32 v1 = last ? (u32)s.v.size() : was->of[j + 1].v[l], i1 = last ? (u32)s.i.size() : was->of[j + 1].i[l], off = o.v[l] - a.v[l];
          now.list[l].v.insert(now.list[l].v.end(), s.v.begin() + a.v[l], s.v.begin() + v1);
          size_t from = now.list[l].i.size();
          now.list[l].i.resize(from + (i1 - a.i[l]));
          for (u32 q = a.i[l]; q < i1; q++) now.list[l].i[from + (q - a.i[l])] = s.i[q] + off;
        }
        continue;
      }
    }
    if (k == NOBODY) { int per = (int)std::lround(w.cellSize / w.map->gridStep); groundMesh(*w.map, (cell % w.cellsX) * per, (cell / w.cellsX) * per, per, now.list[0]); }
    else sorted(w, k, now.list);
  }
}
void PieceMesher::body(const PhysWorld& w, const Body& b, MeshOut lists[3]) { for (u32 k : b.pieces) piece(w, k, lists); for (int l = 0; l < 3; l++) nearOnly(lists[l]); }

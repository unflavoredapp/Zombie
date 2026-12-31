#include "map.h"
#include "materials.h"
#include "surfaces.h"

// ---------------------------------------------------------------- small floats
u16 toHalf(float f) {
  u32 b;
  std::memcpy(&b, &f, 4);
  u32 s = (b >> 16) & 0x8000, m = b & 0x7fffff;
  int e = (int)((b >> 23) & 255) - 112;
  if (e <= 0) return (u16)s;
  if (e >= 31) return (u16)(s | 0x7bff);
  return (u16)(s | ((u32)e << 10) | (m >> 13));
}
float fromHalf(u16 h) {
  u32 s = (h & 0x8000u) << 16, e = (h >> 10) & 31, m = h & 1023;
  if (!e) return 0;
  u32 b = s | ((e + 112) << 23) | (m << 13);
  float f;
  std::memcpy(&f, &b, 4);
  return f;
}
static u32 smallFloat(float f, int mbits) {
  if (!(f > 0)) return 0;
  u32 b;
  std::memcpy(&b, &f, 4);
  int e = (int)(b >> 23) - 112;
  if (e <= 0) return 0;
  if (e >= 31) return (30u << mbits) | ((1u << mbits) - 1);
  return ((u32)e << mbits) | ((b >> (23 - mbits)) & ((1u << mbits) - 1));
}
static float bigFloat(u32 v, int mbits) {
  u32 e = v >> mbits, m = v & ((1u << mbits) - 1);
  if (!e) return 0;
  u32 b = ((e + 112) << 23) | (m << (23 - mbits));
  float f;
  std::memcpy(&f, &b, 4);
  return f;
}
u32 packLight(vec3 c) { return smallFloat(c.x, 6) | (smallFloat(c.y, 6) << 11) | (smallFloat(c.z, 5) << 22); }
vec3 unpackLight(u32 v) { return {bigFloat(v & 2047, 6), bigFloat((v >> 11) & 2047, 6), bigFloat(v >> 22, 5)}; }

// ---------------------------------------------------------------- in and out
static constexpr u32 MAGIC = 0x3150414d;  // 'MAP1'
bool MapData::load(Reader r) {
  if (r.get<u32>() != MAGIC) return false;
  id = r.str();
  u32 n = r.get<u32>();
  const u8* t = r.take(n);
  if (!t) return false;
  metaText.assign((const char*)t, n);
  meta = Json::parse(metaText);
  gridN = r.get<u32>(); gridStep = r.get<float>(); gridHalf = r.get<float>(); groundMat = r.get<u16>();
  r.list(heights); r.list(parts); r.list(lines); r.list(faces); r.list(solids); r.list(props); r.list(propLight); r.list(propSun); r.list(lamps);
  r.list(trees); r.list(rocks); r.list(crags); r.list(bushes);
  env = r.get<Env>();
  lightSize = r.get<u32>(); lightPages = r.get<u32>();
  r.list(light); r.list(lightDir);
  ground = r.get<Face>();
  probes.from = r.get<vec3>(); probes.step = r.get<float>(); probes.stepY = r.get<float>(); probes.nx = r.get<u32>(); probes.ny = r.get<u32>(); probes.nz = r.get<u32>();
  r.list(probes.v);
  if (r.bad) return false;
  // (a place somebody sweeps: no weeds round the feet of what stands there. The top bit of a prop's number says so)
  const bool swept = meta["arena"]["storm"].size() > 0;
  for (auto& p : props) p.seed = (p.seed & 0x7fffffffu) | (swept ? 0x80000000u : 0u);
  lampCount = 0; lampParts.clear(); lightShare.clear(); probeShare.clear();
  for (auto& c : cover) c.clear();
  for (auto& g : growSun) g.clear();
  beyond.clear(); hillSun.clear(); probes.base.clear(); probes.up.clear();
  while (r.end - r.p > 8) {
    u32 tag = r.get<u32>();
    if (tag == 0x504d414c) { lampCount = r.get<u32>(); r.list(lampParts); r.list(lightShare); r.list(probeShare); }                                                   // 'LAMP'
    else if (tag == 0x444e414c) { r.list(cover[0]); r.list(cover[1]); r.list(beyond); for (auto& g : growSun) r.list(g); r.list(hillSun); r.list(probes.base); r.list(probes.up); }   // 'LAND'
    else break;
  }
  { const Json& w = meta["arena"]["water"]; river = w["y"].f(-99); lake = w["lake"].f(-99); dam = w["dam"].f(0); arch[0] = w["arch"][0].f(0); arch[1] = w["arch"][1].f(0); }
  if (country()) floored();
  return !r.bad;
}
void MapData::floored() {
  constexpr float ROUND = 0.9f;
  const int n = (int)gridN;
  for (auto& p : parts) {
    if (!(p.flags & PF_SOLID) || p.flags & PF_GLASS || p.shape != BOX) continue;
    // which of its sides is its height, and how far it goes along the other two: a wall is none
    const vec3 ax[3] = {rotate(p.rot, vec3(1, 0, 0)), rotate(p.rot, vec3(0, 1, 0)), rotate(p.rot, vec3(0, 0, 1))};
    const float e[3] = {p.half.x, p.half.y, p.half.z};
    int up = 0;
    for (int k = 1; k < 3; k++) if (std::fabs(ax[k].y) > std::fabs(ax[up].y)) up = k;
    const int u = (up + 1) % 3, v = (up + 2) % 3;
    if (std::fabs(ax[up].y) < 0.97f || e[u] < 0.6f || e[v] < 0.6f) continue;
    const float r = std::sqrt(sq(e[u]) + sq(e[v])) + ROUND;
    const int i0 = std::max(0, (int)std::ceil((p.pos.x - r + gridHalf) / gridStep)), i1 = std::min(n - 1, (int)std::floor((p.pos.x + r + gridHalf) / gridStep)), j0 = std::max(0, (int)std::ceil((p.pos.z - r + gridHalf) / gridStep)), j1 = std::min(n - 1, (int)std::floor((p.pos.z + r + gridHalf) / gridStep));
    for (int j = j0; j <= j1; j++) for (int i = i0; i <= i1; i++) {
      const size_t k = (size_t)j * n + i;
      if (p.pos.y - e[up] > heights[k] + 1 || p.pos.y + e[up] < heights[k] - 0.05f) continue;
      const vec3 d(i * gridStep - gridHalf - p.pos.x, 0, j * gridStep - gridHalf - p.pos.z);
      if (std::fabs(dot(d, ax[u])) < e[u] + ROUND && std::fabs(dot(d, ax[v])) < e[v] + ROUND) cover[0][k] |= 255;
    }
  }
}
void MapData::save(Writer& w) const {
  w.put(MAGIC); w.str(id);
  w.put<u32>((u32)metaText.size()); w.raw(metaText.data(), metaText.size());
  w.put(gridN); w.put(gridStep); w.put(gridHalf); w.put(groundMat);
  w.list(heights); w.list(parts); w.list(lines); w.list(faces); w.list(solids); w.list(props); w.list(propLight); w.list(propSun); w.list(lamps);
  w.list(trees); w.list(rocks); w.list(crags); w.list(bushes);
  w.put(env); w.put(lightSize); w.put(lightPages); w.list(light); w.list(lightDir); w.put(ground);
  w.put(probes.from); w.put(probes.step); w.put(probes.stepY); w.put(probes.nx); w.put(probes.ny); w.put(probes.nz); w.list(probes.v);
  if (lampCount) { w.put<u32>(0x504d414c); w.put(lampCount); w.list(lampParts); w.list(lightShare); w.list(probeShare); }  // 'LAMP'
  if (country()) { w.put<u32>(0x444e414c); w.list(cover[0]); w.list(cover[1]); w.list(beyond); for (auto& g : growSun) w.list(g); w.list(hillSun); w.list(probes.base); w.list(probes.up); }  // 'LAND'
}
bool loadModels(Reader r, std::vector<Model>& out) {
  u32 n = r.get<u32>();
  out.resize(n);
  for (auto& m : out) {
    m.name = r.str();
    r.list(m.subs); r.list(m.pos); r.list(m.nrm); r.list(m.col); r.list(m.uv); r.list(m.index); r.list(m.boxes); r.list(m.cyls);
    m.bounds = r.get<Box3>();
    for (auto& l : m.less) r.list(l.index), r.list(l.count);
  }
  return !r.bad;
}
void saveModels(Writer& w, const std::vector<Model>& models) {
  w.put<u32>((u32)models.size());
  for (auto& m : models) { w.str(m.name); w.list(m.subs); w.list(m.pos); w.list(m.nrm); w.list(m.col); w.list(m.uv); w.list(m.index); w.list(m.boxes); w.list(m.cyls); w.put(m.bounds); for (auto& l : m.less) w.list(l.index), w.list(l.count); }
}
float MapData::groundAt(float x, float z) const {
  if (!gridN) return 0;
  float fx = clampv((x + gridHalf) / gridStep, 0.0f, gridN - 1.001f), fz = clampv((z + gridHalf) / gridStep, 0.0f, gridN - 1.001f);
  int i = (int)fx, j = (int)fz;
  float a = fx - i, b = fz - j;
  const float* h = &heights[(size_t)j * gridN + i];
  // (two flat triangles a square, cut as the mesh below is)
  float h00 = h[0], h10 = h[1], h01 = h[gridN], h11 = h[gridN + 1];
  return a + b <= 1 ? h00 + (h10 - h00) * a + (h01 - h00) * b : h11 + (h01 - h11) * (1 - a) + (h10 - h11) * (1 - b);
}
void MapData::openAt(vec3 p, float out[7]) const {
  const ProbeGrid& g = probes;
  if (!g.nx) { for (int i = 0; i < 7; i++) out[i] = i < 3 ? 0.4f : i == 6 ? 1.0f : 0.0f; return; }
  float x = clampv((p.x - g.from.x) / g.step, 0.0f, g.nx - 1.001f), y = clampv((p.y - g.from.y) / g.stepY, 0.0f, g.ny - 1.001f), z = clampv((p.z - g.from.z) / g.step, 0.0f, g.nz - 1.001f);
  int i = (int)x, j = (int)y, k = (int)z;
  float a = x - i, b = y - j, c = z - k;
  for (int q = 0; q < 7; q++) out[q] = 0;
  if (!g.base.empty()) {
    for (int n = 0; n < 4; n++) {
      const int col = (k + (n >> 1)) * (int)g.nx + i + (n & 1);
      const float w = (n & 1 ? a : 1 - a) * (n & 2 ? c : 1 - c), h = p.y - g.base[col];
      if (w <= 0) continue;
      int l = 0;
      while (l + 2 < (int)g.ny && h > g.up[l + 1]) l++;
      const float f = sat((h - g.up[l]) / (g.up[l + 1] - g.up[l]));
      const float* v = &g.v[(((size_t)(k + (n >> 1)) * g.ny + l) * g.nx + i + (n & 1)) * 7];
      for (int q = 0; q < 7; q++) out[q] += (v[q] * (1 - f) + v[(size_t)g.nx * 7 + q] * f) * w;
    }
    return;
  }
  for (int n = 0; n < 8; n++) {
    float w = (n & 1 ? a : 1 - a) * (n & 2 ? b : 1 - b) * (n & 4 ? c : 1 - c);
    if (w <= 0) continue;
    const float* v = &g.v[(((size_t)(k + (n >> 2 & 1)) * g.ny + j + (n >> 1 & 1)) * g.nx + i + (n & 1)) * 7];
    for (int q = 0; q < 7; q++) out[q] += v[q] * w;
  }
}
vec3 MapData::openLight(vec3 p, vec3 n, float* sun) const {
  float v[7];
  openAt(p, v);
  if (sun) *sun = v[6];
  return vec3(v[0], v[1], v[2]) * std::max(0.05f, 1 + v[3] * n.x + v[4] * n.y + v[5] * n.z);
}
u16 MapData::groundMatAt(float x, float z) const {
  if (!country()) return groundMat;
  static const u16 GRASS = (u16)matOf("grass_ground"), EARTH = (u16)matOf("dirt"), ROCK = (u16)matOf("rock_ground"), GRAVEL = (u16)matOf("gravel"), TARMAC = (u16)matOf("tarmac");
  const int i = clampv((int)std::lround((x + gridHalf) / gridStep), 0, (int)gridN - 1), j = clampv((int)std::lround((z + gridHalf) / gridStep), 0, (int)gridN - 1);
  const u32 a = cover[0][(size_t)j * gridN + i], b = cover[1][(size_t)j * gridN + i];
  if ((b & 255) > 128) return (b >> 8 & 255) < 50 ? TARMAC : (b >> 8 & 255) < 150 ? GRAVEL : EARTH;      // (a road: the kinds are a hundred apart)
  if ((a >> 8 & 255) > 128) return ROCK;
  if ((a >> 16 & 255) > 128) return GRAVEL;
  return (a & 255) > 128 || (a >> 24) > 128 || (b >> 16 & 255) > 128 || (b >> 24) > 128 ? EARTH : GRASS;
}
vec3 MapData::groundNormal(float x, float z) const {
  float e = gridStep * 0.5f;
  return normalize(vec3(groundAt(x - e, z) - groundAt(x + e, z), 2 * e, groundAt(x, z - e) - groundAt(x, z + e)));
}

// ---------------------------------------------------------------- shapes
int listOf(int mat) {
  u16 f = matDefs()[mat].flags;
  return f & MF_SKIP ? -1 : f & MF_GLASS ? 2 : f & MF_CUT ? 1 : 0;
}
int faceCount(const Part& p) {
  switch (p.shape) {
    case BOX: return 6;
    case CYL: return 3;
    case CONE: return 2;
    case PRISM: return 5;
    default: return (int)p.points + 2;
  }
}
FaceFrame boxFace(const Part& p, int f) {
  static const vec3 N[6] = {{1, 0, 0}, {-1, 0, 0}, {0, 1, 0}, {0, -1, 0}, {0, 0, 1}, {0, 0, -1}};
  static const vec3 U[6] = {{0, 0, -1}, {0, 0, 1}, {1, 0, 0}, {1, 0, 0}, {1, 0, 0}, {-1, 0, 0}};
  static const vec3 V[6] = {{0, 1, 0}, {0, 1, 0}, {0, 0, -1}, {0, 0, 1}, {0, 1, 0}, {0, 1, 0}};
  mat3 R = toMat3(p.rot);
  vec3 n = N[f] * p.half, u = U[f] * p.half, v = V[f] * p.half;
  FaceFrame o;
  o.o = p.pos + R * (n - u - v);
  o.u = R * (u * 2);
  o.v = R * (v * 2);
  o.n = R * N[f];
  return o;
}
static float partHash(const Part& p) { return std::fabs(std::fmod(std::sin(p.pos.x * 12.9898f + p.pos.z * 78.233f + p.pos.y * 37.719f) * 43758.5453f, 1.0f)); }

static const struct { u16 sheet, x, y, w, h; } PRINTS[] = {
#include "prints.inc"
};
Lay layOf(const Part& p, const FaceFrame& f, bool upright) {
  const MatDef& m = matDefs()[p.mat];
  if (m.flags & MF_PRINT && p.shape == BOX && p.sides >= 1000 && p.sides < 1000 + countOf(PRINTS)) {
    // (its two broad sides have the picture, upright and the right way round; its edges what is at the picture's own edge)
    auto& q = PRINTS[p.sides - 1000];
    float a = length2(f.u), b = length2(f.v), thin = std::min(p.half.x, std::min(p.half.y, p.half.z)) * 2.2f;
    bool broad = a > thin * thin && b > thin * thin;
    Lay o;
    o.au = f.u * ((broad ? q.w : 0.5f) / 1024.0f / a); o.av = f.v * -((broad ? q.h : 0.5f) / 1024.0f / b);
    o.ou = q.x / 1024.0f - dot(f.o, o.au); o.ov = (q.y + (broad ? q.h : 0.5f)) / 1024.0f - dot(f.o, o.av);
    return o;
  }
  float size = surfaceSize(m.surface) * m.scale, lu = length(f.u), lv = length(f.v);
  vec3 au = f.u / std::max(lu, 1e-6f), av = f.v / std::max(lv, 1e-6f);
  bool flat = std::fabs(f.n.y) > 0.7f;
  bool turn = (m.flags & MF_GRAIN) && lu > lv && (flat || lv < 0.5f);
  if (turn) std::swap(au, av);
  Lay o;
  o.au = au / size; o.av = av / size;
  o.ou = o.ov = 0;
  if (!upright || std::max(lu, lv) < 0.7f || (m.flags & MF_GRAIN && std::min(lu, lv) < 0.5f)) {  // (what lies at a slant, and small things: each its own bit of the surface)
    float h = partHash(p);
    o.ou = -dot(p.pos, o.au) + std::floor(h * 97) * 0.131f;
    o.ov = -dot(p.pos, o.av) + std::floor(h * 61) * 0.217f;
  }
  return o;
}
struct Uv { u16 u, v; };
struct UvMap {
  Lay l;
  float bu, bv, k;
  // (whole tiles off, so that it fits its numbers)
  UvMap(const Lay& lay, const vec3* pts, int n) : l(lay), k(1) {
    float u0 = 1e9f, v0 = 1e9f, u1 = -1e9f, v1 = -1e9f;
    for (int i = 0; i < n; i++) { float u = dot(pts[i], l.au) + l.ou, v = dot(pts[i], l.av) + l.ov; u0 = std::min(u0, u); v0 = std::min(v0, v); u1 = std::max(u1, u); v1 = std::max(v1, v); }
    while ((u1 - u0) * k > 62 || (v1 - v0) * k > 62) k *= 0.5f;
    bu = std::floor(u0 * k); bv = std::floor(v0 * k);
  }
  Uv at(vec3 p) const {
    return {(u16)clampv((int)std::lround(((dot(p, l.au) + l.ou) * k - bu) * 1024), 0, 65535), (u16)clampv((int)std::lround(((dot(p, l.av) + l.ov) * k - bv) * 1024), 0, 65535)};
  }
};
void setNormal(WVert& w, vec3 n) { w.n[0] = (i8)std::lround(clampv(n.x, -1.0f, 1.0f) * 127); w.n[1] = (i8)std::lround(clampv(n.y, -1.0f, 1.0f) * 127); w.n[2] = (i8)std::lround(clampv(n.z, -1.0f, 1.0f) * 127); w.n[3] = 0; }
static const u16 FAR_EDGE = 0x7000;  // (8192)
void setPlain(WVert& w, u16 mat, u8 vary) {
  w.mat = (u8)mat; w.sun = 255; w.vary = vary;
  w.col[0] = w.col[1] = w.col[2] = w.col[3] = 255;
  for (auto& e : w.edge) e = FAR_EDGE;
}
// the light of a face's point s, t of the way across and up it
static u32 lightAt(const MapData& m, const Face& f, float s, float t) {
  float k = 65535.0f / std::max(1u, m.lightSize);
  float x = f.x + 0.5f + s * (f.w - 1), y = f.y + 0.5f + t * (f.h - 1);
  return (u32)std::lround(x * k) | ((u32)std::lround(y * k) << 16);
}

void partMesh(const MapData& m, u32 k, MeshOut& out, bool withHidden) {
  const Part& p = m.parts[k];
  partMesh(m, p, m.faces.empty() ? nullptr : &m.faces[p.face], out, withHidden);
}
void partMesh(const MapData& m, const Part& p, const Face* faces, MeshOut& out, bool withHidden, bool lit) {
  // (a face whose light was never kept: it was covered)
  auto open = [&](WVert& w) {
    w.page = 255;
    if (!lit) { w.light = 0; return; }
    vec3 n{w.n[0] / 127.0f, w.n[1] / 127.0f, w.n[2] / 127.0f};
    float sun = 1;
    w.light = packLight(m.openLight(w.pos + n * 0.12f, n, &sun));
    w.sun = (u8)std::lround(sat(sun) * 255);
  };
  const MatDef& d = matDefs()[p.mat];
  if (d.flags & MF_SKIP) return;
  mat3 R = toMat3(p.rot);
  bool upright = std::fabs(p.rot.x) < 1e-4f && std::fabs(p.rot.z) < 1e-4f;
  // (long walls are one shade all along: their pieces share it by the plane they are in)
  auto shade = [&](vec3 n, vec3 at, float big) -> u8 {
    if (big < 1.2f) return (u8)(partHash(p) * 255);
    return (u8)(hashU32((u32)(int)std::lround(dot(n, at) * 10) * 31u + (u32)(int)std::lround(n.x * 8 + n.z * 64 + n.y * 512) * 7919u + p.mat) & 255);
  };
  auto quad = [&](const vec3 c[4], const vec3 n[4], const Lay& l, const Face* f, u8 vary) {
    UvMap uv(l, c, 4);
    u32 b = (u32)out.v.size();
    float lu = length(c[1] - c[0]), lv = length(c[3] - c[0]);
    static const float S[4] = {0, 1, 1, 0}, T[4] = {0, 0, 1, 1};
    for (int i = 0; i < 4; i++) {
      WVert w;
      setPlain(w, p.mat, vary);
      w.pos = c[i];
      setNormal(w, n[i]);
      Uv q = uv.at(c[i]);
      w.u = q.u; w.v = q.v;
      if (f && f->w) {
        w.page = f->page; w.light = lightAt(m, *f, S[i], T[i]);
        if (f->bits & 15) {
          float e[4] = {S[i] * lu, (1 - S[i]) * lu, T[i] * lv, (1 - T[i]) * lv};
          for (int j = 0; j < 4; j++) w.edge[j] = f->bits & (1 << j) ? toHalf(e[j]) : FAR_EDGE;
        }
      } else {
        open(w);
        if (p.shape == BOX) { float e[4] = {S[i] * lu, (1 - S[i]) * lu, T[i] * lv, (1 - T[i]) * lv}; for (int j = 0; j < 4; j++) w.edge[j] = toHalf(e[j]); }
      }
      out.v.push_back(w);
    }
    for (u32 i : {0u, 1u, 2u, 0u, 2u, 3u}) out.i.push_back(b + i);
  };
  // a flat outline, its points in order (seen from its normal's side, left round)
  auto fan = [&](const std::vector<vec3>& c, vec3 n, const Lay& l, const Face* f, vec3 fo, vec3 fu, vec3 fv, u8 vary, const std::vector<u32>& tris) {
    UvMap uv(l, c.data(), (int)c.size());
    u32 b = (u32)out.v.size();
    for (vec3 q : c) {
      WVert w;
      setPlain(w, p.mat, vary);
      w.pos = q;
      setNormal(w, n);
      Uv t = uv.at(q);
      w.u = t.u; w.v = t.v;
      if (f && f->w) { w.page = f->page; w.light = lightAt(m, *f, sat(dot(q - fo, fu) / std::max(1e-9f, dot(fu, fu))), sat(dot(q - fo, fv) / std::max(1e-9f, dot(fv, fv)))); }
      else open(w);
      out.v.push_back(w);
    }
    for (u32 i : tris) out.i.push_back(b + i);
  };
  switch (p.shape) {
    case BOX:
      for (int f = 0; f < 6; f++) {
        const Face* q = faces ? faces + f : nullptr;
        if (q && (q->bits & FB_HID) && !withHidden) continue;
        FaceFrame r = boxFace(p, f);
        vec3 c[4] = {r.o, r.o + r.u, r.o + r.u + r.v, r.o + r.v}, n[4] = {r.n, r.n, r.n, r.n};
        quad(c, n, layOf(p, r, upright), q, shade(r.n, r.o, std::max(length(r.u), length(r.v))));
      }
      break;
    case CYL:
    case CONE: {
      int N = std::max(3, (int)p.sides);
      float r = p.half.x, h = p.half.y, size = surfaceSize(d.surface) * d.scale, slope = p.shape == CONE ? r / (2 * h) : 0;
      bool round = N >= 7;
      u8 vary = (u8)(partHash(p) * 255);
      const Face* q = faces;
      if (!(q && (q->bits & FB_HID)) || withHidden) for (int i = 0; i < N; i++) {
        float a0 = TAU * i / N, a1 = TAU * (i + 1) / N;
        vec3 e0{std::sin(a0), 0, std::cos(a0)}, e1{std::sin(a1), 0, std::cos(a1)};
        float rt = p.shape == CONE ? 0 : r;
        vec3 c[4] = {vec3(e0.x * r, -h, e0.z * r), vec3(e1.x * r, -h, e1.z * r), vec3(e1.x * rt, h, e1.z * rt), vec3(e0.x * rt, h, e0.z * rt)};
        vec3 nm = normalize(e0 + e1) + vec3(0, slope, 0), n[4] = {e0 + vec3(0, slope, 0), e1 + vec3(0, slope, 0), e1 + vec3(0, slope, 0), e0 + vec3(0, slope, 0)};
        u32 b = (u32)out.v.size();
        static const float S[4] = {0, 1, 1, 0}, T[4] = {0, 0, 1, 1};
        // (round and round it goes: a whole number of times, or its seam would show)
        float turns = std::max(1.0f, std::round(TAU * r / size)), tall = 2 * h / size;
        while (turns > 62 || tall > 62) { turns *= 0.5f; tall *= 0.5f; }
        for (int j = 0; j < 4; j++) {
          WVert w;
          setPlain(w, p.mat, vary);
          w.pos = p.pos + R * c[j];
          setNormal(w, R * normalize(round ? n[j] : nm));
          w.u = (u16)std::lround((i + S[j]) / N * turns * 1024); w.v = (u16)std::lround(T[j] * tall * 1024);
          if (q && q->w) { w.page = q->page; w.light = lightAt(m, *q, (i + S[j]) / N, T[j]); } else open(w);
          out.v.push_back(w);
        }
        for (u32 j : {0u, 1u, 2u, 0u, 2u, 3u}) if (p.shape == CYL || j != 3) out.i.push_back(b + j);
        if (p.shape == CONE) out.i.resize(out.i.size() - (out.i.size() % 3));
      }
      for (int cap = 0; cap < (p.shape == CYL ? 2 : 1); cap++) {
        bool top = p.shape == CYL && cap == 0;
        const Face* g = faces ? faces + 1 + cap : nullptr;
        if (g && (g->bits & FB_HID) && !withHidden) continue;
        std::vector<vec3> c;
        std::vector<u32> t;
        for (int i = 0; i < N; i++) {
          float a = TAU * (top ? i : N - i) / N;
          c.push_back(p.pos + R * vec3(std::sin(a) * r, top ? h : -h, std::cos(a) * r));
          if (i > 1) { t.push_back(0); t.push_back(i - 1); t.push_back(i); }
        }
        vec3 n = R * vec3(0, top ? 1 : -1, 0), fu = R * vec3(2 * r, 0, 0), fv = R * vec3(0, 0, top ? -2 * r : 2 * r);
        FaceFrame ff{p.pos + R * vec3(0, top ? h : -h, 0) - fu * 0.5f - fv * 0.5f, fu, fv, n};
        fan(c, n, layOf(p, ff, upright), g, ff.o, fu, fv, vary, t);
      }
      break;
    }
    case PRISM: {
      vec3 A = R * vec3(-p.half.x, -p.half.y, 0), B = R * vec3(p.half.x, -p.half.y, 0), C = R * vec3(0, p.half.y, 0), Z = R * vec3(0, 0, p.half.z);
      u8 vary = (u8)(partHash(p) * 255);
      vec3 fu = B - A, fv = R * vec3(0, 2 * p.half.y, 0);
      for (int s = 0; s < 2; s++) {
        const Face* g = faces ? faces + s : nullptr;
        if (g && (g->bits & FB_HID) && !withHidden) continue;
        vec3 z = s ? -Z : Z, n = normalize(z);
        std::vector<vec3> c = s ? std::vector<vec3>{p.pos + B + z, p.pos + A + z, p.pos + C + z} : std::vector<vec3>{p.pos + A + z, p.pos + B + z, p.pos + C + z};
        FaceFrame ff{p.pos + A + z, fu, fv, n};
        fan(c, n, layOf(p, ff, upright), g, ff.o, fu, fv, vary, {0, 1, 2});
      }
      vec3 P[3][2] = {{B, A}, {B, C}, {C, A}};
      for (int s = 0; s < 3; s++) {
        const Face* g = faces ? faces + 2 + s : nullptr;
        if (g && (g->bits & FB_HID) && !withHidden) continue;
        // (0 the foot, seen from below; 1 the right slope; 2 the left)
        vec3 a = P[s][0], b = P[s][1];
        vec3 c[4] = {p.pos + a + Z, p.pos + a - Z, p.pos + b - Z, p.pos + b + Z};
        vec3 n = normalize(cross(c[1] - c[0], c[3] - c[0])), nn[4] = {n, n, n, n};
        FaceFrame ff{c[0], c[1] - c[0], c[3] - c[0], n};
        quad(c, nn, layOf(p, ff, false), g, vary);
      }
      break;
    }
    case SLICE: {
      int n = (int)p.points;
      const vec2* foot = &m.lines[p.line];
      const vec2* top = foot + n;
      float area = 0;
      for (int i = 0; i < n; i++) area += cross(foot[i], foot[(i + 1) % n]);
      bool ccw = area > 0;  // (x to z: seen from above that is right round)
      auto F = [&](const vec2* L, int i, float y) { vec2 q = L[ccw ? wrapIndex(n - 1 - i, n) : i % n]; return p.pos + R * vec3(q.x, y, q.y); };
      u8 vary = (u8)(partHash(p) * 255);
      for (int i = 0; i < n; i++) {
        const Face* g = faces ? faces + i : nullptr;
        if (g && (g->bits & FB_HID) && !withHidden) continue;
        vec3 c[4] = {F(foot, i, -p.half.y), F(foot, i + 1, -p.half.y), F(top, i + 1, p.half.y), F(top, i, p.half.y)};
        vec3 q = normalize(cross(c[1] - c[0], c[2] - c[0])), nn[4] = {q, q, q, q};
        FaceFrame ff{c[0], c[1] - c[0], vec3(0, 2 * p.half.y, 0), q};
        quad(c, nn, layOf(p, ff, true), g, vary);
      }
      if (p.flags & PF_BARE) break;
      for (int s = 0; s < 2; s++) {
        const Face* g = faces ? faces + n + s : nullptr;
        if (g && (g->bits & FB_HID) && !withHidden) continue;
        const vec2* L = s ? foot : top;
        std::vector<vec2> pts;
        for (int i = 0; i < n; i++) pts.push_back(L[i]);
        std::vector<u32> t = triangulate(pts);
        std::vector<vec3> c;
        Box3 b;
        for (vec2 q : pts) { c.push_back(p.pos + R * vec3(q.x, s ? -p.half.y : p.half.y, q.y)); b.add(vec3(q.x, 0, q.y)); }
        for (size_t i = 0; i + 2 < t.size(); i += 3) {  // (each to face up, or down)
          vec3 nn = cross(c[t[i + 1]] - c[t[i]], c[t[i + 2]] - c[t[i]]);
          if ((dot(nn, R * vec3(0, 1, 0)) > 0) == (s == 1)) std::swap(t[i + 1], t[i + 2]);
        }
        vec3 fu = R * vec3(b.hi.x - b.lo.x, 0, 0), fv = R * vec3(0, 0, b.hi.z - b.lo.z);
        FaceFrame ff{p.pos + R * vec3(b.lo.x, s ? -p.half.y : p.half.y, b.lo.z), fu, fv, R * vec3(0, s ? -1 : 1, 0)};
        fan(c, ff.n, layOf(p, ff, true), g, ff.o, fu, fv, vary, t);
      }
      break;
    }
  }
}

void modelMesh(const Model& m, const Prop& p, const u32* light, const u32* sun, MeshOut lists[3]) {
  float c = std::cos(p.ry), s = std::sin(p.ry);
  u8 vary = (u8)(hashU32(p.seed * 7 + p.model) & 255);
  static const int weeds = matOf("weeds");
  const bool less = m.less[0].count.size() == m.subs.size() && m.less[1].count.size() == m.subs.size();
  size_t from[2] = {0, 0};
  for (size_t s_ = 0; s_ < m.subs.size(); s_++) {
    const Sub& sub = m.subs[s_];
    const size_t at_[2] = {from[0], from[1]};
    if (less) for (int k = 0; k < 2; k++) from[k] += m.less[k].count[s_];
    int l = listOf(sub.mat);
    if (l < 0 || (p.seed >> 31 && sub.mat == weeds)) continue;
    const MatDef& d = matDefs()[sub.mat];
    MeshOut& out = lists[l];
    u32 b = (u32)out.v.size();
    float k = 1.0f / (surfaceSize(d.surface) * d.scale), u0 = 1e9f, v0 = 1e9f, u1 = -1e9f, v1 = -1e9f;
    for (u32 i = 0; i < sub.verts; i++) { vec2 q = m.uv[sub.vert + i] * k; u0 = std::min(u0, q.x); v0 = std::min(v0, q.y); u1 = std::max(u1, q.x); v1 = std::max(v1, q.y); }
    float kk = 1;
    while ((u1 - u0) * kk > 62 || (v1 - v0) * kk > 62) kk *= 0.5f;
    float bu = std::floor(u0 * kk), bv = std::floor(v0 * kk);
    for (u32 i = 0; i < sub.verts; i++) {
      u32 q = sub.vert + i;
      WVert w;
      vec3 a = m.pos[q], n = m.nrm[q], col = m.col[q];
      w.pos = {p.pos.x + c * a.x + s * a.z, p.pos.y + a.y, p.pos.z - s * a.x + c * a.z};
      setNormal(w, {c * n.x + s * n.z, n.y, -s * n.x + c * n.z});
      w.u = (u16)clampv((int)std::lround((m.uv[q].x * k * kk - bu) * 1024), 0, 65535);
      w.v = (u16)clampv((int)std::lround((m.uv[q].y * k * kk - bv) * 1024), 0, 65535);
      w.light = light ? light[q] : 0;
      w.sun = sun ? (u8)((sun[q >> 2] >> ((q & 3) * 8)) & 255) : 255;
      w.mat = (u8)sub.mat; w.page = 255; w.vary = vary;
      for (int j = 0; j < 3; j++) w.col[j] = (u8)std::lround(std::sqrt(sat(col[j])) * 255);  // (squared again as it is read)
      w.col[3] = 255;
      for (auto& e : w.edge) e = FAR_EDGE;
      out.v.push_back(w);
    }
    const u32 only = less ? NOT_FAR | NOT_FURTHER : 0;
    for (u32 i = 0; i < sub.indices; i++) out.i.push_back((b + m.index[sub.index + i] - sub.vert) | (i % 3 ? 0 : only));
    if (less) for (int k = 0; k < 2; k++) for (u32 i = 0; i < m.less[k].count[s_]; i++) out.i.push_back((b + m.less[k].index[at_[k] + i] - sub.vert) | (i % 3 ? 0 : NOT_NEAR | (k ? NOT_FAR : NOT_FURTHER)));
  }
}

void leaveOut(MeshOut& o, size_t from, vec3 size, bool round) {
  float d[3] = {size.x, size.y, size.z};
  std::sort(d, d + 3);
  for (size_t i = from; i + 2 < o.i.size(); i += 3) {
    const vec3 a = o.v[o.i[i] & NUMBER].pos, b = o.v[o.i[i + 1]].pos, c = o.v[o.i[i + 2]].pos;
    const float long_ = std::sqrt(std::max(length2(b - a), std::max(length2(c - b), length2(a - c)))), h = length(cross(b - a, c - a)) / std::max(1e-6f, long_);
    // (a strip along an edge, or something small. What is thin itself, a pole, a wire, stays as long as it is long)
    const float wide = round ? d[1] * 0.9f : h;
    if (d[2] < 0.25f || (wide < LESS_AT[0] && d[1] > 0.10f) || (d[1] < 0.02f && d[2] < 1.5f)) o.i[i] |= NOT_FAR | NOT_FURTHER;
    else if (d[2] < 0.85f || (wide < LESS_AT[1] * 0.9f && d[1] > 0.30f) || (d[1] < 0.12f && d[2] < 3.2f)) o.i[i] |= NOT_FURTHER;
  }
}
void nearOnly(MeshOut& o, size_t from) {
  size_t to = from;
  for (size_t i = from; i + 2 < o.i.size(); i += 3) if (!(o.i[i] & NOT_NEAR)) { o.i[to] = o.i[i] & NUMBER; o.i[to + 1] = o.i[i + 1]; o.i[to + 2] = o.i[i + 2]; to += 3; }
  o.i.resize(to);
}
void groundMesh(const MapData& m, int cx, int cz, int cells, MeshOut& out) {
  if (m.country()) return;      // (engine/land.cpp draws that)
  const MatDef& d = matDefs()[m.groundMat];
  float size = surfaceSize(d.surface) * d.scale;
  int x1 = std::min((int)m.gridN - 1, cx + cells), z1 = std::min((int)m.gridN - 1, cz + cells);
  u32 b = (u32)out.v.size();
  int w = x1 - cx + 1;
  if (w < 2 || z1 <= cz) return;
  float ox = cx * m.gridStep - m.gridHalf, oz = cz * m.gridStep - m.gridHalf, bu = std::floor(ox / size), bv = std::floor(oz / size), all = (m.gridN - 1) * m.gridStep;
  for (int j = cz; j <= z1; j++) for (int i = cx; i <= x1; i++) {
    WVert v;
    std::memset((void*)&v, 0, sizeof v);
    v.pos = {i * m.gridStep - m.gridHalf, m.heights[(size_t)j * m.gridN + i], j * m.gridStep - m.gridHalf};
    int il = std::max(0, i - 1), ir = std::min((int)m.gridN - 1, i + 1), jl = std::max(0, j - 1), jr = std::min((int)m.gridN - 1, j + 1);
    setNormal(v, normalize(vec3((m.heights[(size_t)j * m.gridN + il] - m.heights[(size_t)j * m.gridN + ir]) / ((ir - il) * m.gridStep), 1, (m.heights[(size_t)jl * m.gridN + i] - m.heights[(size_t)jr * m.gridN + i]) / ((jr - jl) * m.gridStep))));
    v.u = (u16)std::lround((v.pos.x / size - bu) * 1024); v.v = (u16)std::lround((v.pos.z / size - bv) * 1024);
    v.mat = (u8)m.groundMat; v.sun = 255; v.vary = 128;
    v.col[0] = v.col[1] = v.col[2] = v.col[3] = 255;
    for (auto& e : v.edge) e = FAR_EDGE;
    v.page = m.ground.page;
    v.light = lightAt(m, m.ground, (v.pos.x + m.gridHalf) / all, (v.pos.z + m.gridHalf) / all);
    out.v.push_back(v);
  }
  for (int j = 0; j < z1 - cz; j++) for (int i = 0; i < x1 - cx; i++) {
    u32 a = b + j * w + i, c = a + 1, e = a + w, f = e + 1;
    for (u32 q : {a, e, c, c, e, f}) out.i.push_back(q);
  }
}

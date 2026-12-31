// Makes the finished maps of what tools/maps.mjs wrote down: finds which faces nobody can see and which edges are corners, lays the light
// pictures out, and works out how the light falls: the sun, the sky, the lamps, and what every wall and floor hands on to the next.
//   cook <raw dir> <sfc dir> <out dir> [--quick] [map...]       (props.raw first: models.bin)
#include "less.h"
#include "../src/base/files.h"
#include "../src/base/jobs.h"
#include "../src/base/log.h"
#include "../src/world/map.h"
#include "../src/world/materials.h"
#include "../src/world/plants.h"
#include "../src/world/sky.h"
#include "../src/world/surfaces.h"
#include "../src/world/tracer.h"
#include <cstdio>
#include <map>

static float toLin(float c) { return c <= 0.04045f ? c / 12.92f : std::pow((c + 0.055f) / 1.055f, 2.4f); }
static vec3 hexLin(u32 h) { return {toLin(((h >> 16) & 255) / 255.0f), toLin(((h >> 8) & 255) / 255.0f), toLin((h & 255) / 255.0f)}; }

// how each map stands in the light
struct Place { const char* id; SkyDef sky; float haze, fogFar, exposure, density; vec3 fogTint; float lampPower; const char* ground; };
static vec3 sunAt(float azimuth, float height) { float a = azimuth * PI / 180, h = height * PI / 180; return {std::sin(a) * std::cos(h), std::sin(h), -std::cos(a) * std::cos(h)}; }
static std::vector<Place> places() {
  std::vector<Place> P;
  auto sky = [](vec3 sun, float haze, float clouds, float dark, float power, vec3 night, u32 seed) { SkyDef d; d.sun = sun; d.haze = haze; d.clouds = clouds; d.cloudDark = dark; d.power = power; d.night = night; d.seed = seed; return d; };
  P.push_back({"harrow", sky(sunAt(132, 41), 1.5f, 0.34f, 0, 1, {0, 0, 0}, 11), 1, 520, 1, 5, {1, 0.96f, 0.88f}, 1, "sand_ground"});
  P.push_back({"meridian", sky(sunAt(200, 58), 1, 0, 0, 0, {0, 0, 0}, 23), 1, 420, 1, 5, {1, 1, 1}, 1, "grass_ground"});
  P.back().sky.storm = true;
  P.push_back({"kestrel", sky(sunAt(248, 17), 2.2f, 0.52f, 0.25f, 1, {0, 0, 0}, 37), 1, 380, 1, 5, {1, 0.93f, 0.84f}, 1.6f, "dirt"});
  P.push_back({"frostpeak", sky(sunAt(118, 23), 1.1f, 0.3f, 0, 1, {0, 0, 0}, 41), 1, 420, 1, 5, {0.94f, 0.98f, 1.04f}, 1, "snow"});
  P.push_back({"pelican", sky(sunAt(228, 34), 1.5f, 0.46f, 0.1f, 1, {0, 0, 0}, 53), 1, 1300, 1, 2, {1, 0.99f, 0.97f}, 1.2f, "grass_ground"});
  P.push_back({"valley", sky(sunAt(148, 27), 1.7f, 0.42f, 0.1f, 1, {0, 0, 0}, 67), 1, 900, 1, 2, {0.98f, 0.98f, 1}, 1.3f, "grass_ground"});
  return P;
}

static std::vector<vec3> surfaceAvg;  // linear
static std::vector<vec3> matAlbedo;
static void readSurfaces(const std::string& dir) {
  surfaceAvg.resize(SURFACE_COUNT);
  jobs().each(SURFACE_COUNT, [&](int i) {
    Bytes b;
    if (!readFile((dir + "/" + SURFACES[i].name + ".sfc").c_str(), b)) { surfaceAvg[i] = vec3(0.4f); std::printf("no surface %s\n", SURFACES[i].name); return; }
    float size;
    std::memcpy(&size, b.data() + 4, 4);
    if (std::fabs(size - SURFACES[i].size) > 1e-3f) std::printf("surface %s is %.2f m, not %.2f\n", SURFACES[i].name, size, SURFACES[i].size);
    float lut[256];
    for (int k = 0; k < 256; k++) lut[k] = toLin(k / 255.0f);
    double r = 0, g = 0, bl = 0, n = 0;
    const u8* p = b.data() + 12;
    for (size_t k = 0; k < 1024 * 1024; k += 3) { const u8* q = p + k * 6; if (q[5] < 128) continue; r += lut[q[0]]; g += lut[q[1]]; bl += lut[q[2]]; n++; }
    surfaceAvg[i] = vec3((float)(r / n), (float)(g / n), (float)(bl / n));
  });
  matAlbedo.resize(matCount());
  for (int i = 0; i < matCount(); i++) {
    const MatDef& m = matDefs()[i];
    vec3 a = m.color ? hexLin(m.color) : m.flags & MF_TINTED ? vec3(0.8f) : surfaceAvg[surfaceOf(m.surface)];
    matAlbedo[i] = vmin(a, vec3(0.9f)) * (m.metal > 0.6f ? 0.75f : 1.0f);
  }
}

// ---------------------------------------------------------------- the models
static std::vector<Model> models;
static bool readModels(const std::string& path) {
  Bytes b;
  if (!readFile(path.c_str(), b)) return false;
  Reader r(b.data(), b.size());
  if (r.get<u32>() != 0x5250474f) return false;
  u32 n = r.get<u32>();
  std::vector<int> mat(r.get<u32>());
  for (auto& m : mat) { std::string s = r.str(); m = matOf(s); if (s != matDefs()[m].name) std::printf("material %s is not known\n", s.c_str()); }
  models.resize(n);
  for (auto& m : models) {
    m.name = r.str();
    u32 subs = r.get<u32>();
    for (u32 k = 0; k < subs; k++) {
      Sub s{};
      s.mat = (u16)mat[r.get<u16>()];
      r.get<u16>();
      s.verts = r.get<u32>(); s.indices = r.get<u32>(); s.vert = (u32)m.pos.size(); s.index = (u32)m.index.size();
      std::vector<vec3> p, q, c;
      std::vector<vec2> t;
      std::vector<u32> x;
      r.list(p, s.verts); r.list(q, s.verts); r.list(t, s.verts); r.list(c, s.verts); r.list(x, s.indices);
      m.pos.insert(m.pos.end(), p.begin(), p.end()); m.nrm.insert(m.nrm.end(), q.begin(), q.end()); m.uv.insert(m.uv.end(), t.begin(), t.end()); m.col.insert(m.col.end(), c.begin(), c.end());
      for (u32 i : x) m.index.push_back(i + s.vert);
      for (vec3 v : p) m.bounds.add(v);
      m.subs.push_back(s);
    }
    u32 nb = r.get<u32>();
    r.list(m.boxes, nb);
    u32 nc = r.get<u32>();
    r.list(m.cyls, nc);
  }
  return !r.bad;
}

// ---------------------------------------------------------------- a map as it was written down
struct Beam { vec3 d; float full, ends; u32 fix; };
static std::vector<Beam> beams;  // (of each of a map's lamps; d nothing: all round; fix: which lamp it is the light of, as the map numbers them)
static std::vector<u32> partFix; // (...and which one each part is the lens of)
static bool readRaw(const std::string& path, MapData& m) {
  beams.clear(); partFix.clear();
  Bytes b;
  if (!readFile(path.c_str(), b)) return false;
  Reader r(b.data(), b.size());
  if (r.get<u32>() != 0x524d474f) return false;
  u32 n = r.get<u32>();
  m.metaText.assign((const char*)r.take(n), n);
  m.meta = Json::parse(m.metaText);
  m.id = m.meta["id"].str();
  m.gridN = r.get<u32>(); m.gridStep = r.get<float>(); m.gridHalf = r.get<float>();
  r.list(m.heights, (size_t)m.gridN * m.gridN);
  std::vector<int> mat(r.get<u32>());
  for (auto& q : mat) { std::string s = r.str(); q = matOf(s); if (s != matDefs()[q].name && s != "prop" && s != "none") std::printf("  material %s is not known\n", s.c_str()); }
  m.parts.resize(r.get<u32>());
  for (auto& p : m.parts) {
    p = {};
    p.shape = r.get<u8>(); p.flags = r.get<u8>(); p.mat = (u16)mat[r.get<u16>()]; p.owner = r.get<i32>(); partFix.push_back(r.get<u32>()); p.sides = (u16)r.get<u32>();
    p.pos = r.get<vec3>(); p.half = r.get<vec3>() * 0.5f; p.rot = r.get<quat>();
    if (p.shape == SLICE) {
      p.points = r.get<u32>(); p.line = (u32)m.lines.size();
      std::vector<vec2> l;
      r.list(l, (size_t)p.points * 2);
      m.lines.insert(m.lines.end(), l.begin(), l.end());
      p.half.x = p.half.z = 1;
    }
    if (matDefs()[p.mat].glow > 0) p.flags |= PF_LAMP;
  }
  m.solids.resize(r.get<u32>());
  for (auto& s : m.solids) {
    s = {};
    s.type = r.get<u8>(); s.slant = r.get<u8>(); s.mat = (u16)mat[r.get<u16>()]; s.flags = r.get<u32>(); s.part = r.get<i32>(); s.prop = r.get<i32>();
    s.x = r.get<float>(); s.z = r.get<float>(); s.y0 = r.get<float>(); s.y1 = r.get<float>(); s.hx = r.get<float>(); s.hz = r.get<float>(); s.yaw = r.get<float>();
  }
  m.props.resize(r.get<u32>());
  for (auto& p : m.props) { p.model = r.get<u32>(); p.seed = r.get<u32>(); p.pos = r.get<vec3>(); p.ry = r.get<float>(); p.light = 0; }
  m.lamps.resize(r.get<u32>());
  for (auto& l : m.lamps) {
    r.str(); l.pos = r.get<vec3>(); l.reach = 8; l.color = vec3(1, 0.86f, 0.66f) * 4.2f; l.part = ~0u;
    // (its own colour and strength, if it has them, and which way it throws its light: how far from there it is full, where it ends, as cosines)
    vec3 c = r.get<vec3>(), d = r.get<vec3>();
    float full = r.get<float>(), ends = r.get<float>();
    if (c.x + c.y + c.z > 0) l.color = c;
    beams.push_back({d, full, ends, r.get<u32>()});
  }
  r.list(m.trees); r.list(m.rocks); r.list(m.crags); r.list(m.bushes);
  if (r.end - r.p > 8) {
    for (auto& c : m.cover) { std::vector<u8> b2; r.list(b2); c.resize(b2.size() / 4); std::memcpy(c.data(), b2.data(), b2.size()); }
    std::vector<float> f;
    r.list(f);
    for (size_t k = 0; k + 2 < f.size(); k += 3) m.beyond.push_back({f[k], f[k + 1], f[k + 2]});
  }
  return !r.bad;
}

// ---------------------------------------------------------------- the light
struct Rect { int w, h; u32 face; };
static constexpr u32 MODEL = 0x80000000u, CURVE = 0x40000000u, GROUND = 0x20000000u, CAR = 0x10000000u, PLANT = 0x08000000u;
struct Curve { u32 face; vec2 st[3]; u16 mat; };        // a triangle of a part that is no box: where it is on its face's picture
struct ModelTri { u32 a, b, c; u16 mat; vec3 col; };    // ...of a prop: its corners' places in propLight

struct Area { vec3 o, u, v, n; vec3 L; float area; u32 part; u16 lamp; };
struct Bulb { vec3 at, I; Beam beam; u16 lamp; };
// whose light it is that is being gathered: how much of it from each lamp (0: from no lamp that can go out)
struct Tally {
  std::vector<float> v;
  std::vector<u16> on;
  void size(size_t n) { if (v.size() < n) v.assign(n, 0.0f), on.clear(); }
  void clear() { for (u16 k : on) v[k] = 0; on.clear(); }
  void add(u16 k, float l) { if (!(l > 0)) return; if (v[k] == 0) on.push_back(k); v[k] += l; }
  void add(const Share& s, float l) { int left = 255; for (int i = 0; i < 4; i++) if (s.k[i]) add(s.id[i], l * s.k[i] / 255), left -= s.k[i]; if (left > 0) add((u16)0, l * left / 255); }
  Share most() const {
    Share s{};
    float all = 0, got[4] = {};
    for (u16 k : on) {
      float q = v[k];
      all += q;
      if (!k) continue;
      for (int i = 0; i < 4; i++) if (q > got[i]) { for (int j = 3; j > i; j--) got[j] = got[j - 1], s.id[j] = s.id[j - 1]; got[i] = q; s.id[i] = k; break; }
    }
    int left = 255;
    if (all > 0) for (int i = 0; i < 4; i++) { s.k[i] = (u8)std::min(left, (int)std::lround(got[i] / all * 255)); left -= s.k[i]; if (!s.k[i]) s.id[i] = 0; }
    return s;
  }
};
static thread_local Tally TALLY;

struct Cook {
  MapData& m;
  const Place& place;
  bool quick;
  bool mid = false;      // (between quick and all of it)
  template <class T> T much(T a, T b, T c) const { return quick ? a : mid ? b : c; }
  Sky sky;
  Tracer T;
  std::vector<Curve> curves;
  std::vector<ModelTri> mtris;
  int size = 2048;
  std::vector<vec3> E, S, B, Dir;       // a texel: light from all but the sun, the sun's, what it hands on, where from
  std::vector<float> Vis;
  std::vector<u8> ok;                   // 0 none, 1 good, 2 inside something
  std::vector<vec3> pos, nrm, alb;      // the texels' places
  std::vector<vec3> vE, vS, vB, vD, vP, vN, vA;
  std::vector<float> vV;
  std::vector<Area> areas;
  std::vector<Bulb> bulbs;
  std::vector<u16> partLamp;            // which lamp each part is of
  std::vector<Share> Sh, vSh, lampSh, vLampSh;
  bool counted = false;                 // (is it worked out at all, whose light is whose)
  // (which of them reach a place at all, by squares four metres wide)
  struct { vec3 from; int nx = 0, ny = 0, nz = 0; std::vector<std::vector<u32>> areas, bulbs; } near_;
  int cellOf(vec3 p) const { return (clampv((int)((p.z - near_.from.z) / 4), 0, near_.nz - 1) * near_.ny + clampv((int)((p.y - near_.from.y) / 4), 0, near_.ny - 1)) * near_.nx + clampv((int)((p.x - near_.from.x) / 4), 0, near_.nx - 1); }
  std::vector<vec3> skyTab;             // the sky seen coarsely: 64 x 24, upper half
  vec3 ground;
  // under a storm the sun's place is the sky's: how much of a sky that shines all over (1 straight up) gets to each spot, for when lightning strikes.
  // Worked out like the rest, with every lamp off; what each spot hands on then
  bool flashing = false;
  std::vector<vec3> Bf, vBf;

  Cook(MapData& a, const Place& p, bool q) : m(a), place(p), quick(q), sky(p.sky) {}

  static constexpr int SW = 96, SH = 32;
  vec3 skyIn(vec3 d) const {
    if (flashing) return vec3(d.y <= 0 ? 0.14f : 0.55f + 0.45f * d.y);
    if (d.y <= 0) return ground * (0.5f + 0.5f * std::exp(d.y * 4));
    float u = (std::atan2(d.x, -d.z) / TAU + 0.5f) * SW, v = std::sqrt(d.y) * SH;
    int x = std::min(SW - 1, (int)u), y = std::min(SH - 1, (int)v);
    return skyTab[y * SW + x];
  }
  void skyTable() {
    skyTab.resize(SW * SH);
    jobs().each(SH, [&](int y) {
      for (int x = 0; x < SW; x++) {
        vec3 c;
        for (int k = 0; k < 6; k++) {
          float v = (y + (k + 0.5f) / 6) / SH, dy = v * v, a = ((x + std::fmod(k * 0.618f, 1.0f)) / SW - 0.5f) * TAU, r = std::sqrt(std::max(0.0f, 1 - dy * dy));
          vec3 d{std::sin(a) * r, dy, -std::cos(a) * r};
          vec3 l = sky.look(d);
          float near = dot(d, sky.def.sun);
          if (near > 0.985f) l = vmin(l, vec3(8.0f * sky.def.power));  // (the sun itself is counted by itself)
          c += l;
        }
        skyTab[y * SW + x] = c / 6;
      }
    });
    // what comes up from far ground: what falls on it, handed on
    vec3 up;
    for (int y = 0; y < SH; y++) for (int x = 0; x < SW; x++) { float v = (y + 0.5f) / SH; up += skyTab[y * SW + x] * (v * v) * (2 * v / SH) * (TAU / SW); }
    m.env.skyUp = up;
    ground = matAlbedo[m.groundMat] * (up + sky.sunLight() * std::max(0.0f, sky.def.sun.y)) / PI;
  }

  // ---- which faces show, which edges are corners, and where each face's light is kept
  void faces() {
    Tracer solid;
    for (u32 i = 0; i < m.parts.size(); i++) {
      const Part& p = m.parts[i];
      if (p.shape == BOX && listOf(p.mat) == 0 && !(p.flags & PF_GLASS)) solid.box(p.pos, p.rot, p.half, i);
    }
    solid.build();
    u32 n = 0;
    for (auto& p : m.parts) { p.face = n; p.faces = (u16)faceCount(p); n += p.faces; }
    m.faces.assign(n, Face{});
    std::vector<vec2> dims(n);
    std::atomic<int> hid{0};
    jobs().each((int)m.parts.size(), [&](int i) {
      const Part& p = m.parts[i];
      if (listOf(p.mat) == 2 || listOf(p.mat) < 0) return;
      for (int f = 0; f < p.faces; f++) {
        Face& q = m.faces[p.face + f];
        vec2& d = dims[p.face + f];
        if (p.shape == BOX) {
          FaceFrame r = boxFace(p, f);
          float lu = length(r.u), lv = length(r.v);
          d = {lu, lv};
          int a = clampv((int)std::ceil(lu / 0.35f), 2, 40), b = clampv((int)std::ceil(lv / 0.35f), 2, 40), seen = 0;
          for (int y = 0; y < b && !seen; y++) for (int x = 0; x < a && !seen; x++) {
            float s = mixf(std::min(0.02f / lu, 0.3f), 1 - std::min(0.02f / lu, 0.3f), (float)x / (a - 1)), t = mixf(std::min(0.02f / lv, 0.3f), 1 - std::min(0.02f / lv, 0.3f), (float)y / (b - 1));
            vec3 at = r.o + r.u * s + r.v * t + r.n * 0.006f;
            if (at.y < m.groundAt(at.x, at.z) - 0.02f) continue;
            if (!solid.inside(at, 0, i)) seen = 1;
          }
          if (!seen) { q.bits |= FB_HID; hid++; continue; }
          vec3 hu = r.u / lu, hv = r.v / lv;
          for (int e = 0; e < 4; e++) {
            vec3 a0 = e == 0 ? r.o : e == 1 ? r.o + r.u : e == 2 ? r.o : r.o + r.v, along = e < 2 ? r.v : r.u, away = e == 0 ? -hu : e == 1 ? hu : e == 2 ? -hv : hv;
            int open = 0;
            for (int k = 0; k < 7; k++) {
              vec3 at = a0 + along * ((k + 0.5f) / 7) + away * 0.012f;
              vec3 under = at - r.n * 0.012f, over = at + r.n * 0.012f;
              if (!solid.inside(under, 0, i) && !solid.inside(over, 0, i) && under.y > m.groundAt(under.x, under.z)) open++;
            }
            if (open >= 5) q.bits |= 1 << e;
          }
        } else if (p.shape == CYL || p.shape == CONE) d = f == 0 ? vec2(TAU * p.half.x, 2 * p.half.y) : vec2(2 * p.half.x);
        else if (p.shape == PRISM) d = f < 2 ? vec2(2 * p.half.x, 2 * p.half.y) : f == 2 ? vec2(2 * p.half.z, 2 * p.half.x) : vec2(2 * p.half.z, std::sqrt(p.half.x * p.half.x + 4 * p.half.y * p.half.y));
        else {
          int k = (int)p.points;
          if (f < k) { vec2 a = m.lines[p.line + f], b = m.lines[p.line + (f + 1) % k]; d = {length(b - a), 2 * p.half.y}; }
          else { Box3 b; for (int j = 0; j < k; j++) { vec2 q2 = m.lines[p.line + j]; b.add(vec3(q2.x, 0, q2.y)); } d = {b.hi.x - b.lo.x, b.hi.z - b.lo.z}; }
        }
      }
    });
    std::vector<Rect> rects;
    float all = place.density * much(0.5f, 0.75f, 1.0f);
    // (what lies past where anybody gets to is lit more coarsely, and so is what is out in the open, and what shines itself)
    std::vector<float> dense(n, all);
    const Json& ar = m.meta["arena"];
    if (ar["storm"].size()) for (auto& p : m.parts) {
      const float level = ar["level"].f(0), x = std::fabs(p.pos.x), z = std::fabs(p.pos.z), low = p.pos.y - level;
      bool far = x - (p.half.x < 20 ? 0 : p.half.x) > ar["hx"].f(1e9f) + 0.5f || z - (p.half.z < 20 ? 0 : p.half.z) > ar["hz"].f(1e9f) + 0.5f || std::max(p.half.x, p.half.z) > 60;
      float k = far ? 0.22f : matDefs()[p.mat].glow > 0 ? 0.25f : low > 7.45f ? 0.36f : x > 40.3f || z > 32.3f ? 0.52f : x > 20.2f || z > 32 || (p.pos.z < -19 && low < 7.4f) ? 0.80f : 0.92f;
      for (int f = 0; f < p.faces; f++) dense[p.face + f] = all * k;
    }
    for (u32 i = 0; i < n; i++) {
      if (dims[i].x <= 0 || (m.faces[i].bits & FB_HID)) continue;
      const float dens = dense[i];
      auto k = [&](float l) { return clampv((int)std::ceil(l * dens) + 1, 2, size - 2); };
      rects.push_back({k(dims[i].x), k(dims[i].y), i});
    }
    int gw = clampv((int)((m.gridN - 1) * m.gridStep * (m.id == "pelican" ? 0.5f : 1.0f)), 16, 1024);
    rects.push_back({gw, gw, ~0u});
    std::sort(rects.begin(), rects.end(), [](const Rect& a, const Rect& b) { return a.h != b.h ? a.h > b.h : a.w > b.w; });
    long long used = 0;
    // shelves: each as high as the first thing on it
    struct Shelf { int page, y, h, x; };
    std::vector<Shelf> shelves;
    std::vector<int> top;
    for (auto& r : rects) {
      Shelf* on = nullptr;
      for (auto& s : shelves) if (s.h >= r.h && s.h <= r.h * 1.3f + 1 && s.x + r.w <= size) { on = &s; break; }
      if (!on) {
        int pg = -1;
        for (size_t k = 0; k < top.size(); k++) if (top[k] + r.h <= size) { pg = (int)k; break; }
        if (pg < 0) { pg = (int)top.size(); top.push_back(0); }
        shelves.push_back({pg, top[pg], r.h, 0});
        top[pg] += r.h;
        on = &shelves.back();
      }
      Face& f = r.face == ~0u ? m.ground : m.faces[r.face];
      f.x = (u16)on->x; f.y = (u16)on->y; f.w = (u16)r.w; f.h = (u16)r.h; f.page = (u8)on->page;
      on->x += r.w;
      used += (long long)r.w * r.h;
    }
    m.lightSize = size; m.lightPages = (u32)top.size();
    std::printf("  faces %u, hidden %d, light %lldk texels on %u pages (last %d high)\n", n, (int)hid, used / 1000, m.lightPages, top.back());
  }

  size_t texel(const Face& f, int x, int y) const { return ((size_t)f.page * size + f.y + y) * size + f.x + x; }

  // every texel's place, out of the mesh itself: whatever shape a part has, its light is where it is drawn
  void spots() {
    size_t n = (size_t)size * size * m.lightPages;
    E.assign(n, {}); S.assign(n, {}); B.assign(n, {}); Dir.assign(n, {}); Vis.assign(n, 0); ok.assign(n, 0); pos.assign(n, {}); nrm.assign(n, {}); alb.assign(n, {});
    for (u32 i = 0; i < m.parts.size(); i++) {
      const Part& p = m.parts[i];
      if (listOf(p.mat) == 2 || listOf(p.mat) < 0) continue;
      vec3 a = matAlbedo[p.mat];
      if (p.shape == BOX) {
        for (int f = 0; f < 6; f++) {
          const Face& q = m.faces[p.face + f];
          if (q.bits & FB_HID) continue;
          FaceFrame r = boxFace(p, f);
          float eu = std::min(0.012f / length(r.u), 0.2f), ev = std::min(0.012f / length(r.v), 0.2f);
          for (int y = 0; y < q.h; y++) for (int x = 0; x < q.w; x++) {
            size_t k = texel(q, x, y);
            pos[k] = r.o + r.u * clampv((float)x / (q.w - 1), eu, 1 - eu) + r.v * clampv((float)y / (q.h - 1), ev, 1 - ev);
            nrm[k] = r.n; alb[k] = a; ok[k] = 1;
          }
        }
        continue;
      }
      MeshOut o;
      partMesh(m, i, o, false);
      // drawn over the picture, triangle by triangle
      for (size_t t = 0; t + 2 < o.i.size(); t += 3) {
        const WVert* w[3] = {&o.v[o.i[t]], &o.v[o.i[t + 1]], &o.v[o.i[t + 2]]};
        vec2 c[3];
        for (int j = 0; j < 3; j++) c[j] = vec2((w[j]->light & 65535) / 65535.0f * size - 0.5f, (w[j]->light >> 16) / 65535.0f * size - 0.5f);
        int x0 = (int)std::floor(std::min(c[0].x, std::min(c[1].x, c[2].x))), x1 = (int)std::ceil(std::max(c[0].x, std::max(c[1].x, c[2].x)));
        int y0 = (int)std::floor(std::min(c[0].y, std::min(c[1].y, c[2].y))), y1 = (int)std::ceil(std::max(c[0].y, std::max(c[1].y, c[2].y)));
        float ar = cross(c[1] - c[0], c[2] - c[0]);
        if (std::fabs(ar) < 1e-6f) continue;
        for (int y = std::max(0, y0); y <= std::min(size - 1, y1); y++) for (int x = std::max(0, x0); x <= std::min(size - 1, x1); x++) {
          vec2 q{(float)x, (float)y};
          float b1 = cross(q - c[0], c[2] - c[0]) / ar, b2 = cross(c[1] - c[0], q - c[0]) / ar, b0 = 1 - b1 - b2;
          float slack = 0.51f / std::max(1.0f, std::sqrt(std::fabs(ar)));
          if (b0 < -slack || b1 < -slack || b2 < -slack) continue;
          size_t k = ((size_t)w[0]->page * size + y) * size + x;
          bool in = b0 >= -1e-3f && b1 >= -1e-3f && b2 >= -1e-3f;
          if (ok[k] && !in) continue;
          b0 = sat(b0); b1 = sat(b1); b2 = sat(b2);
          float s = b0 + b1 + b2;
          auto nn = [&](int j) { return vec3(w[j]->n[0], w[j]->n[1], w[j]->n[2]); };
          pos[k] = (w[0]->pos * b0 + w[1]->pos * b1 + w[2]->pos * b2) / s;
          nrm[k] = normalize(nn(0) * b0 + nn(1) * b1 + nn(2) * b2);
          alb[k] = a; ok[k] = 1;
        }
      }
    }
    const Face& g = m.ground;
    float all = (m.gridN - 1) * m.gridStep;
    for (int y = 0; y < g.h; y++) for (int x = 0; x < g.w; x++) {
      size_t k = texel(g, x, y);
      float px = (float)x / (g.w - 1) * all - m.gridHalf, pz = (float)y / (g.h - 1) * all - m.gridHalf;
      // (open country: the rays meet a land that is a little coarser than the true one)
      pos[k] = {px, m.groundAt(px, pz) + (m.country() ? 0.075f : 0.0f), pz}; nrm[k] = m.groundNormal(px, pz); alb[k] = matAlbedo[m.groundMat]; ok[k] = 1;
    }
    // the props' corners
    u32 v = 0;
    for (auto& p : m.props) { p.light = v; v += (u32)models[p.model].pos.size(); v = (v + 3) & ~3u; }
    vE.assign(v, {}); vS.assign(v, {}); vB.assign(v, {}); vD.assign(v, {}); vP.assign(v, {}); vN.assign(v, {}); vA.assign(v, {}); vV.assign(v, 0);
    for (auto& p : m.props) {
      const Model& q = models[p.model];
      float c = std::cos(p.ry), s = std::sin(p.ry);
      for (auto& sub : q.subs) for (u32 i = sub.vert; i < sub.vert + sub.verts; i++) {
        vec3 a = q.pos[i], n = q.nrm[i];
        vP[p.light + i] = {p.pos.x + c * a.x + s * a.z, p.pos.y + a.y, p.pos.z - s * a.x + c * a.z};
        vN[p.light + i] = {c * n.x + s * n.z, n.y, -s * n.x + c * n.z};
        vA[p.light + i] = matAlbedo[sub.mat] * (matDefs()[sub.mat].flags & MF_TINTED ? vmin(q.col[i], vec3(1.1f)) : vec3(1.0f));
      }
    }
  }

  void tracer() {
    auto coverOf = [](int mat) { const std::string s = matDefs()[mat].surface; return s == "bars" ? 0.3f : s == "mesh" ? 0.18f : matDefs()[mat].flags & MF_CUT ? 0.55f : 1.0f; };
    for (u32 i = 0; i < m.parts.size(); i++) {
      const Part& p = m.parts[i];
      if (listOf(p.mat) == 2 || listOf(p.mat) < 0) continue;
      float cover = coverOf(p.mat);
      if (p.shape == BOX) { T.box(p.pos, p.rot, p.half, i, cover); continue; }
      MeshOut o;
      partMesh(m, i, o, true);
      for (size_t t = 0; t + 2 < o.i.size(); t += 3) {
        const WVert* w[3] = {&o.v[o.i[t]], &o.v[o.i[t + 1]], &o.v[o.i[t + 2]]};
        Curve c;
        c.face = w[0]->page; c.mat = p.mat;
        for (int j = 0; j < 3; j++) c.st[j] = vec2((w[j]->light & 65535) / 65535.0f * size - 0.5f, (w[j]->light >> 16) / 65535.0f * size - 0.5f);
        T.tri(w[0]->pos, w[1]->pos, w[2]->pos, CURVE | (u32)curves.size(), cover);
        curves.push_back(c);
      }
    }
    for (auto& p : m.props) {
      const Model& q = models[p.model];
      for (auto& sub : q.subs) {
        if (listOf(sub.mat) == 2 || listOf(sub.mat) < 0) continue;
        for (u32 i = sub.index; i + 2 < sub.index + sub.indices; i += 3) {
          ModelTri t{p.light + q.index[i], p.light + q.index[i + 1], p.light + q.index[i + 2], sub.mat, {}};
          T.tri(vP[t.a], vP[t.b], vP[t.c], MODEL | (u32)mtris.size(), coverOf(sub.mat));
          mtris.push_back(t);
        }
      }
    }
    // the cars left in the streets keep the light off what is under and beside them (they themselves are drawn by the game)
    for (auto& s : m.solids) if (s.part < 0 && s.prop < 0 && s.type == 0) for (auto& c : m.meta["cars"].list()) if (std::hypot(s.x - c["x"].f(), s.z - c["z"].f()) < 2.8f) {
      T.box({s.x, (s.y0 + s.y1) / 2, s.z}, axisAngle({0, 1, 0}, s.yaw), {s.hx * 0.97f, (s.y1 - s.y0) / 2, s.hz * 0.97f}, CAR);
      break;
    }
    int step = m.gridN > 400 ? 2 : 1;
    if (m.country()) land();
    else for (u32 j = 0; j + step < m.gridN; j += step) for (u32 i = 0; i + step < m.gridN; i += step) {
      auto P = [&](u32 a, u32 b) { return vec3(a * m.gridStep - m.gridHalf, m.heights[(size_t)b * m.gridN + a], b * m.gridStep - m.gridHalf); };
      vec3 a = P(i, j), b = P(i + step, j), c = P(i, j + step), d = P(i + step, j + step);
      T.tri(a, c, b, GROUND); T.tri(b, c, d, GROUND);
    }
    T.build();
  }
  // open country: the land in squares of eight metres, each as coarse as it may be; the hills beyond; every tree and bush, as something the light gets through a little
  void land() {
    auto P = [&](u32 a, u32 b) { return vec3(a * m.gridStep - m.gridHalf, m.heights[(size_t)b * m.gridN + a], b * m.gridStep - m.gridHalf); };
    auto H = [&](u32 a, u32 b) { return m.heights[(size_t)b * m.gridN + a]; };
    size_t put = 0;
    for (u32 y = 0; y + 8 < m.gridN; y += 8) for (u32 x = 0; x + 8 < m.gridN; x += 8) {
      u32 s = 8;
      for (; s > 1; s /= 2) {
        float off = 0;
        for (u32 j = 0; j <= 8; j++) for (u32 i = 0; i <= 8; i++) {
          u32 a = std::min(i / s * s, 8 - s), b = std::min(j / s * s, 8 - s);
          float u = (float)(i - a) / s, v = (float)(j - b) / s, h00 = H(x + a, y + b), h10 = H(x + a + s, y + b), h01 = H(x + a, y + b + s), h11 = H(x + a + s, y + b + s);
          float h = u + v <= 1 ? h00 + (h10 - h00) * u + (h01 - h00) * v : h11 + (h01 - h11) * (1 - u) + (h10 - h11) * (1 - v);
          off = std::max(off, std::fabs(h - H(x + i, y + j)));
        }
        if (off < 0.05f) break;
      }
      for (u32 j = 0; j < 8; j += s) for (u32 i = 0; i < 8; i += s) { vec3 a = P(x + i, y + j), b = P(x + i + s, y + j), c = P(x + i, y + j + s), d = P(x + i + s, y + j + s); T.tri(a, c, b, GROUND); T.tri(b, c, d, GROUND); put += 2; }
    }
    const int R = 256, rings = (int)m.beyond.size() / R;
    for (int r = 0; r + 1 < rings; r++) for (int k = 0; k < R; k++) { vec3 a = m.beyond[r * R + k], b = m.beyond[r * R + (k + 1) % R], c = m.beyond[(r + 1) * R + k], d = m.beyond[(r + 1) * R + (k + 1) % R]; T.tri(a, b, c, GROUND); T.tri(b, d, c, GROUND); }
    for (int bush = 0; bush < 2; bush++) {
      auto& l = bush ? m.bushes : m.trees;
      for (size_t k = 0; k + 5 < l.size(); k += 6) {
        vec3 at{l[k], l[k + 1], l[k + 2]};
        const float s = l[k + 3];
        const int kind = (bush ? 6 : 0) + (int)l[k + 5];
        const vec2 z = plants::sizeOf(kind) * s;
        auto ring = [&](float y0, float r0, float y1, float r1, int n, float cover) {
          for (int i = 0; i < n; i++) {
            float a = TAU * i / n + l[k + 4], b = TAU * (i + 1) / n + l[k + 4];
            vec3 p0 = at + vec3(std::cos(a) * r0, y0, std::sin(a) * r0), p1 = at + vec3(std::cos(b) * r0, y0, std::sin(b) * r0), q0 = at + vec3(std::cos(a) * r1, y1, std::sin(a) * r1), q1 = at + vec3(std::cos(b) * r1, y1, std::sin(b) * r1);
            if (r0 > 0) T.tri(p0, p1, q0, PLANT, cover);
            if (r1 > 0) T.tri(p1, q1, q0, PLANT, cover);
          }
        };
        if (bush) ring(0, z.y * 0.7f, z.x, z.y * 0.35f, 5, 0.6f);
        else if (kind < 3) { ring(-0.3f, 0.2f * s, z.x * 0.3f, 0.15f * s, 3, 1); ring(z.x * 0.10f, z.y * 0.95f, z.x * 0.45f, z.y * 0.50f, 6, 0.62f); ring(z.x * 0.45f, z.y * 0.62f, z.x, 0, 6, 0.62f); }
        else { ring(-0.3f, 0.3f * s, z.x * 0.4f, 0.2f * s, 3, 1); ring(z.x * 0.27f, z.y * 0.45f, z.x * 0.52f, z.y * 0.95f, 6, 0.6f); ring(z.x * 0.52f, z.y * 0.95f, z.x * 0.82f, z.y * 0.72f, 6, 0.6f); ring(z.x * 0.82f, z.y * 0.72f, z.x * 0.99f, 0, 6, 0.6f); }
      }
    }
    std::printf("  the land in %zu triangles\n", put);
  }
  // every lamp has a number: a fixture and the light it throws the same one, a strip of light one for each stretch of it, whatever else shines its own
  void number() {
    counted = m.meta["arena"]["storm"].size() > 0;
    partLamp.assign(m.parts.size(), 0);
    if (!counted) return;
    std::map<std::string, u16> at;
    std::vector<float> all(1, 0.0f);
    auto id = [&](const std::string& key) { auto f = at.find(key); if (f != at.end()) return f->second; u16 k = (u16)all.size(); all.push_back(0); at[key] = k; return k; };
    for (auto& b : beams) if (b.fix) id("f" + std::to_string(b.fix));
    std::vector<float> much(m.parts.size(), 0.0f);
    for (u32 i = 0; i < m.parts.size(); i++) {
      const Part& p = m.parts[i];
      const MatDef& d = matDefs()[p.mat];
      if (!(d.glow > 0)) continue;
      const std::string n = d.name;
      if (partFix[i]) partLamp[i] = id("f" + std::to_string(partFix[i]));
      else if (n == "hall_edge" || n == "hall_run" || n == "hall_ring" || n == "hall_glow" || n == "hall_violet") partLamp[i] = id(n + std::to_string((int)std::floor(p.pos.x / 5)) + "," + std::to_string((int)std::floor(p.pos.y / 3.3f)) + "," + std::to_string((int)std::floor(p.pos.z / 5)));
      else partLamp[i] = id("p" + std::to_string(i));
      vec3 h = p.half * 2;
      much[i] = std::max(1e-4f, std::max(h.x * h.y, std::max(h.y * h.z, h.x * h.z)) * d.glow);
      all[partLamp[i]] += much[i];
    }
    m.lampCount = (u32)all.size() - 1;
    for (u32 i = 0; i < m.parts.size(); i++) if (partLamp[i]) m.lampParts.push_back({i, partLamp[i], 0, much[i] / all[partLamp[i]]});
    for (auto& b : beams) b.fix = b.fix ? at["f" + std::to_string(b.fix)] : 0;
  }
  void lamps() {
    number();
    for (u32 i = 0; i < m.parts.size(); i++) {
      const Part& p = m.parts[i];
      const MatDef& d = matDefs()[p.mat];
      if (!(d.glow > 0) || p.shape != BOX) continue;
      for (int f = 0; f < 6; f++) {
        if (m.faces[p.face + f].bits & FB_HID) continue;
        FaceFrame r = boxFace(p, f);
        Area a{r.o, r.u, r.v, r.n, matAlbedo[p.mat] * d.glow * place.lampPower, length(r.u) * length(r.v), i, partLamp[i]};
        if (a.area > (d.flags & MF_PRINT ? 0.05f : 0.002f)) areas.push_back(a);
      }
    }
    std::vector<Lamp> keep;
    for (size_t k = 0; k < m.lamps.size(); k++) {
      Lamp& l = m.lamps[k];
      bool has = false, beam = length2(beams[k].d) > 0.1f;
      if (!beam) for (auto& a : areas) if (dist(a.o + a.u * 0.5f + a.v * 0.5f, l.pos) < 1.6f) { has = true; l.part = a.part; break; }
      l.color *= place.lampPower;
      if (beams[k].fix) has = false;
      if (!has) bulbs.push_back({l.pos, l.color, beams[k], (u16)(counted ? beams[k].fix : 0)});
      if (!beam) keep.push_back(l);
    }
    m.lamps = keep;
    // ---- which of them give anything at all where
    Box3 b;
    for (auto& p : m.parts) { float w = std::max(p.half.x, p.half.z); if (w < 45) b.add(p.pos - vec3(std::min(w, 8.0f))), b.add(p.pos + vec3(std::min(w, 8.0f))); }
    near_.from = b.lo;
    near_.nx = (int)((b.hi.x - b.lo.x) / 4) + 1; near_.ny = (int)((b.hi.y - b.lo.y) / 4) + 1; near_.nz = (int)((b.hi.z - b.lo.z) / 4) + 1;
    near_.areas.assign((size_t)near_.nx * near_.ny * near_.nz, {}); near_.bulbs = near_.areas;
    auto reach = [&](vec3 c, float R, const vec3* n, float slack, std::vector<std::vector<u32>>& to, u32 i) {
      int x0 = std::max(0, (int)((c.x - R - near_.from.x) / 4)), x1 = std::min(near_.nx - 1, (int)((c.x + R - near_.from.x) / 4)), y0 = std::max(0, (int)((c.y - R - near_.from.y) / 4)), y1 = std::min(near_.ny - 1, (int)((c.y + R - near_.from.y) / 4)), z0 = std::max(0, (int)((c.z - R - near_.from.z) / 4)), z1 = std::min(near_.nz - 1, (int)((c.z + R - near_.from.z) / 4));
      for (int z = z0; z <= z1; z++) for (int y = y0; y <= y1; y++) for (int x = x0; x <= x1; x++) {
        vec3 mid = near_.from + vec3(x + 0.5f, y + 0.5f, z + 0.5f) * 4.0f, d = mid - c;
        if (length(d) > R + 3.5f || (n && dot(*n, d) < -3.5f - slack)) continue;
        to[((size_t)z * near_.ny + y) * near_.nx + x].push_back(i);
      }
    };
    for (u32 i = 0; i < areas.size(); i++) { auto& a = areas[i]; float s = (length(a.u) + length(a.v)) * 0.5f; reach(a.o + (a.u + a.v) * 0.5f, std::sqrt(maxOf(a.L) * a.area / 0.006f) + s, &a.n, s, near_.areas, i); }
    for (u32 i = 0; i < bulbs.size(); i++) reach(bulbs[i].at, std::sqrt(maxOf(bulbs[i].I) / 0.006f), nullptr, 0, near_.bulbs, i);
    size_t put = 0;
    for (auto& c : near_.areas) put += c.size();
    std::printf("  lamps %zu, shining faces %zu (%.0f a square), %u numbers, solids traced %zu\n", bulbs.size(), areas.size(), (double)put / near_.areas.size(), m.lampCount, T.size());
  }

  // what whatever a ray has struck hands on
  vec3 handed(const Hit& h, const Share** whose = nullptr) const {
    u32 ref = T.prim(h.prim).ref;
    auto pick = [&](float x, float y, u32 page) {
      int a = clampv((int)(x + 0.5f), 0, size - 1), b = clampv((int)(y + 0.5f), 0, size - 1);
      size_t k = ((size_t)page * size + b) * size + a;
      if (whose && !Sh.empty()) *whose = &Sh[k];
      return (flashing ? Bf : B)[k];
    };
    if (ref & MODEL) { const ModelTri& t = mtris[ref & ~MODEL]; if (whose && !vSh.empty()) *whose = &vSh[t.a]; auto& v = flashing ? vBf : vB; return v[t.a] * (1 - h.s - h.r) + v[t.b] * h.s + v[t.c] * h.r; }
    if (ref & CURVE) { const Curve& c = curves[ref & ~CURVE]; vec2 q = c.st[0] * (1 - h.s - h.r) + c.st[1] * h.s + c.st[2] * h.r; return pick(q.x, q.y, c.face); }
    if (ref & GROUND) return {-1, 0, 0};
    if (ref & CAR) return vec3(0.05f, 0.048f, 0.045f) * (flashing ? 0.6f : 1.0f);
    const Part& p = m.parts[ref];
    const Face& f = m.faces[p.face + h.face];
    if (f.bits & FB_HID) return {0, 0, 0};
    return pick(f.x + h.s * (f.w - 1), f.y + h.r * (f.h - 1), f.page);
  }
  vec3 seen(vec3 o, vec3 d, Rng& r, float* far = nullptr, Tally* tally = nullptr) const {
    Hit h;
    const Share* whose = nullptr;
    if (!T.hit(o, d, 1500, h, &r)) { if (far) *far = 1500; vec3 s = skyIn(d); if (tally) tally->add((u16)0, luma(s)); return s; }
    if (far) *far = h.t;
    if (T.prim(h.prim).ref & PLANT) { vec3 c = vec3(0.050f, 0.062f, 0.022f) * (m.env.skyUp * 0.18f + m.env.sun * 0.10f) * (flashing ? 0.5f : 1.0f); if (tally) tally->add((u16)0, luma(c)); return c; }
    if (h.back) return {0, 0, 0};
    vec3 b = handed(h, tally ? &whose : nullptr);
    if (b.x < 0) {
      vec3 p = o + d * h.t;
      const Face& g = m.ground;
      float all = (m.gridN - 1) * m.gridStep;
      int x = clampv((int)((p.x + m.gridHalf) / all * (g.w - 1) + 0.5f), 0, g.w - 1), y = clampv((int)((p.z + m.gridHalf) / all * (g.h - 1) + 0.5f), 0, g.h - 1);
      b = (flashing ? Bf : B)[texel(g, x, y)];
      if (tally && !Sh.empty()) whose = &Sh[texel(g, x, y)];
    }
    if (tally) { if (whose) tally->add(*whose, luma(b)); else tally->add((u16)0, luma(b)); }
    return b;
  }
  // the lamps' light on a face at p: straight from them. Round: 1 for a face (their slant counts), 0 for a point in the open
  void lampsAt(vec3 p, vec3 n, bool open, int spp, Rng& r, vec3& sum, vec3& dir, Tally* tally = nullptr, float part = 1) const {
    const int cell = cellOf(p);
    for (u32 at : near_.areas[cell]) {
      const Area& a = areas[at];
      vec3 c = a.o + (a.u + a.v) * 0.5f, to = c - p;
      float d2 = length2(to), peak = maxOf(a.L) * a.area / std::max(0.05f, d2);
      if (peak < 0.006f || dot(a.n, to) >= std::sqrt(a.area)) continue;
      int k = peak > 0.3f ? spp * 2 : peak > 0.05f ? spp : std::max(1, spp / 2);
      vec3 got, gd;
      for (int i = 0; i < k; i++) {
        vec3 q = a.o + a.u * r.f() + a.v * r.f() - p;
        float l2 = std::max(1e-4f, length2(q)), l = std::sqrt(l2);
        vec3 d = q / l;
        float cl = -dot(a.n, d), cs = open ? 1.0f : dot(n, d);
        if (cl <= 0 || cs <= 0) continue;
        if (T.blocked(p, d, l - 0.02f, &r)) continue;
        float w = cl * a.area / std::max(0.02f, l2);
        vec3 e = a.L * (w * cs);
        got += e; gd += d * luma(e);
      }
      sum += got / (float)k; dir += gd / (float)k;
      if (tally) tally->add(a.lamp, luma(got) / k * part);
    }
    for (u32 at : near_.bulbs[cell]) {
      const Bulb& b = bulbs[at];
      vec3 to = b.at - p;
      float d2 = length2(to), peak = maxOf(b.I) / std::max(0.05f, d2);
      bool beam = length2(b.beam.d) > 0.1f;
      if (beam) peak *= smooth(b.beam.ends, b.beam.full, -dot(to, b.beam.d) / std::sqrt(d2));
      if (peak < 0.006f) continue;
      vec3 got, gd;
      int k = std::max(1, spp / 2);
      for (int i = 0; i < k; i++) {
        vec3 q = b.at + r.inBall() * (beam ? 0.07f : 0.12f) - p;
        float l = length(q);
        vec3 d = q / l;
        float cs = open ? 1.0f : dot(n, d);
        if (beam) cs *= smooth(b.beam.ends, b.beam.full, -dot(d, b.beam.d));
        if (cs <= 0 || T.blocked(p, d, l - 0.15f, &r)) continue;
        vec3 e = b.I * (cs / std::max(0.05f, l * l));
        got += e; gd += d * luma(e);
      }
      sum += got / (float)k; dir += gd / (float)k;
      if (tally) tally->add(b.lamp, luma(got) / k * part);
    }
  }
  float sunAtSpot(vec3 p, vec3 n, int rays, Rng& r) const {
    if (sky.def.power < 0.01f || dot(n, sky.def.sun) <= 0) return 0;
    vec3 t, b;
    basisOf(sky.def.sun, t, b);
    int open = 0;
    for (int i = 0; i < rays; i++) {
      float a = r.f() * TAU, q = std::sqrt(r.f()) * m.env.sunSize;
      if (!T.blocked(p, normalize(sky.def.sun + t * (std::cos(a) * q) + b * (std::sin(a) * q)), 1200, &r)) open++;
    }
    return (float)open / rays;
  }
  // everything but the sun itself on a face at p (as light / PI)
  void gather(vec3 p, vec3 n, int rays, Rng& r, vec3& e, vec3& dir, Tally* tally = nullptr) const {
    vec3 t, b, sum, ds;
    basisOf(n, t, b);
    float ox = r.f(), oy = r.f();
    for (int i = 0; i < rays; i++) {
      float x = std::fmod(ox + i * 0.7548776662f, 1.0f), y = std::fmod(oy + i * 0.5698402910f, 1.0f), a = TAU * x, q = std::sqrt(y);
      vec3 d = normalize(t * (std::cos(a) * q) + b * (std::sin(a) * q) + n * std::sqrt(std::max(0.0f, 1 - y)));
      vec3 l = seen(p, d, r, nullptr, tally);
      sum += l; ds += d * luma(l);
    }
    e = sum / (float)rays; dir = ds / (float)rays;
  }

  template <class F> void everyTexel(F f) {
    jobs().each((int)(size * m.lightPages), [&](int y) {
      Rng r(y * 7919 + 13);
      for (int x = 0; x < size; x++) { size_t k = (size_t)y * size + x; if (ok[k] == 1) f(k, r); }
    }, 4);
  }
  template <class F> void everyVert(F f) { jobs().each((int)vP.size(), [&](int k) { Rng r(k * 104729ull + 7); if (length2(vN[k]) > 0.1f) f((size_t)k, r); }, 64); }

  void bake() {
    double t0 = now();
    m.env.sunDir = sky.def.sun;
    m.env.sun = sky.sunLight();
    vec3 L = sky.def.sun;
    int sunRays = much(4, 8, 16), few = much(16, 24, 64), many = much(48, 96, 256), spp = much(1, 2, 4);
    // ---- what is inside something else is no place for light
    std::atomic<int> bad{0};
    everyTexel([&](size_t k, Rng&) {
      vec3 p = pos[k] + nrm[k] * 0.008f;
      if (T.inside(p, 0.001f) || p.y < m.groundAt(p.x, p.z) - 0.03f) { ok[k] = 2; bad++; }
    });
    // (the faces that touch another's: a hand's breadth off the wall it stands against it would see nothing; it is lit as what is round it)
    everyTexel([&](size_t k, Rng& r) {
      vec3 p = pos[k] + nrm[k] * 0.006f;
      Vis[k] = sunAtSpot(p, nrm[k], sunRays, r);
      S[k] = m.env.sun * (std::max(0.0f, dot(nrm[k], L)) * Vis[k] / PI);
    });
    everyVert([&](size_t k, Rng& r) {
      vec3 p = vP[k] + vN[k] * 0.012f;
      vV[k] = sunAtSpot(p, vN[k], std::max(2, sunRays / 2), r);
      vS[k] = m.env.sun * (std::max(0.0f, dot(vN[k], L)) * vV[k] / PI);
    });
    std::printf("  sun %.1f s, texels inside things %d\n", now() - t0, (int)bad);
    std::vector<vec3> lampE(E.size()), lampD(E.size()), vLamp(vE.size()), vLampD(vE.size());
    if (counted) { lampSh.assign(E.size(), Share{}); vLampSh.assign(vE.size(), Share{}); }
    auto mine = [&]() -> Tally* { if (!counted) return nullptr; TALLY.size(m.lampCount + 1); TALLY.clear(); return &TALLY; };
    everyTexel([&](size_t k, Rng& r) { vec3 e, d; Tally* t = mine(); lampsAt(pos[k] + nrm[k] * 0.008f, nrm[k], false, spp, r, e, d, t); lampE[k] = e / PI; lampD[k] = d / PI; if (t) lampSh[k] = t->most(); });
    everyVert([&](size_t k, Rng& r) { vec3 e, d; Tally* t = mine(); lampsAt(vP[k] + vN[k] * 0.012f, vN[k], false, std::max(1, spp / 2), r, e, d, t); vLamp[k] = e / PI; vLampD[k] = d / PI; if (t) vLampSh[k] = t->most(); });
    if (counted) { Sh = lampSh; vSh = vLampSh; fillShares(Sh); }
    std::printf("  lamps %.1f s\n", now() - t0);
    auto hand = [&] {
      jobs().each((int)B.size() / 4096 + 1, [&](int c) { for (size_t k = (size_t)c * 4096; k < std::min(B.size(), (size_t)(c + 1) * 4096); k++) B[k] = ok[k] == 1 ? alb[k] * (E[k] + S[k]) : vec3(); });
      for (size_t k = 0; k < vB.size(); k++) vB[k] = vA[k] * (vE[k] + vS[k]);
      fillHoles(B);
    };
    for (size_t k = 0; k < E.size(); k++) E[k] = lampE[k];
    for (size_t k = 0; k < vE.size(); k++) vE[k] = vLamp[k];
    hand();
    int passes = much(2, 3, 4);
    for (int pass = 0; pass < passes; pass++) {
      bool last = pass == passes - 1;
      int rays = last ? many : few;
      std::vector<Share> to = Sh, vTo = vSh;
      everyTexel([&](size_t k, Rng& r) { vec3 e, d; Tally* t = mine(); gather(pos[k] + nrm[k] * 0.008f, nrm[k], rays, r, e, d, t); E[k] = e + lampE[k]; Dir[k] = d + lampD[k]; if (t) { t->add(lampSh[k], luma(lampE[k]) * rays); to[k] = t->most(); } });
      everyVert([&](size_t k, Rng& r) { vec3 e, d; Tally* t = mine(); gather(vP[k] + vN[k] * 0.012f, vN[k], rays / 2, r, e, d, t); vE[k] = e + vLamp[k]; vD[k] = d; if (t) { t->add(vLampSh[k], luma(vLamp[k]) * (rays / 2)); vTo[k] = t->most(); } });
      if (counted) { Sh.swap(to); vSh.swap(vTo); fillShares(Sh); }
      hand();
      std::printf("  handed on %d: %.1f s\n", pass + 1, now() - t0);
    }
    if (counted) runShares(), runShares();
    soften();
    fillHoles(E); fillHoles(Dir);
    probes();
    if (sky.def.storm) flash(few, many / 2, t0);
    run(Vis, 0.25f); fillF(Vis);
    if (m.country()) growing();
    write();
    std::printf("  light done in %.1f s\n", now() - t0);
  }
  void growing() {
    const std::vector<float>* L[3] = {&m.trees, &m.rocks, &m.bushes};
    const vec3 S = sky.def.sun;
    for (int g = 0; g < 3; g++) {
      auto& l = *L[g];
      auto& out = m.growSun[g];
      out.assign(l.size() / 6, 0);
      jobs().each((int)out.size(), [&](int k) {
        const float* q = &l[(size_t)k * 6];
        Rng r(k * 977ull + g);
        const vec2 z = g == 1 ? vec2(q[3] * 0.9f, q[3]) : plants::sizeOf((g ? 6 : 0) + (int)q[5]) * q[3];
        // (the middle of what is lit: a little towards the sun, out of its own crown)
        auto sun = [&](float h) {
          float s = 0;
          const int n = much(6, 9, 16);
          for (int i = 0; i < n; i++) { float a = r.f() * TAU, o = std::sqrt(r.f()) * z.y * 0.8f; vec3 p{q[0] + std::cos(a) * o + S.x * z.y * 1.1f, q[1] + h + S.y * z.y * 0.7f, q[2] + std::sin(a) * o + S.z * z.y * 1.1f}; p.y = std::max(p.y, m.groundAt(p.x, p.z) + 0.3f); s += !T.blocked(p, S, 1500, &r); }
          return s / n;
        };
        float open = 0;
        const int n = much(12, 20, 32);
        for (int i = 0; i < n; i++) { vec3 d = r.onBall(); d.y = std::fabs(d.y); vec3 p = vec3(q[0], q[1] + z.x * 0.6f, q[2]) + d * vec3(z.y * 1.25f, z.x * 0.5f, z.y * 1.25f); open += !T.blocked(p, d, 200, &r); }
        const float v[4] = {sun(z.x * 0.12f), sun(z.x * 0.5f), sun(z.x * 0.92f), open / n};
        u32 o = 0;
        for (int i = 0; i < 4; i++) o |= (u32)std::lround(sat(v[i]) * 255) << (i * 8);
        out[k] = o;
      }, 16);
    }
    // ---- the hills alone: rays that only ask the land
    const int N = 257;
    m.hillSun.assign((size_t)N * N, 255);
    const float all = (m.gridN - 1) * m.gridStep;
    Tracer far_;
    const int R = 256, rings = (int)m.beyond.size() / R;
    for (int r = 0; r + 1 < rings; r++) for (int k = 0; k < R; k++) { vec3 a = m.beyond[r * R + k], b = m.beyond[r * R + (k + 1) % R], c = m.beyond[(r + 1) * R + k], d = m.beyond[(r + 1) * R + (k + 1) % R]; far_.tri(a, b, c, 0); far_.tri(b, d, c, 0); }
    if (rings) far_.build();
    jobs().each(N, [&](int y) {
      Rng r(y * 71 + 3);
      for (int x = 0; x < N; x++) {
        int open = 0;
        for (int i = 0; i < 16; i++) {
          float px = (x + r.f() - 0.5f) * all / (N - 1) - m.gridHalf, pz = (y + r.f() - 0.5f) * all / (N - 1) - m.gridHalf;
          vec3 p{px, m.groundAt(px, pz) + 1.6f, pz}, d = normalize(S + r.inBall() * 0.012f);
          bool hid = false;
          for (float t = 6; t < 900 && !hid; t += 4) { vec3 q = p + d * t; if (std::fabs(q.x) > m.gridHalf || std::fabs(q.z) > m.gridHalf || q.y > 260) break; hid = q.y < m.groundAt(q.x, q.z); }
          if (!hid && rings) hid = far_.blocked(p, d, 4000);
          open += !hid;
        }
        m.hillSun[(size_t)y * N + x] = (u8)(open * 255 / 16);
      }
    }, 2);
  }
  // each face's picture on its own: no light crosses from one to the next
  template <class F> void everyFace(F f) { jobs().each((int)m.faces.size() + 1, [&](int i) { const Face& q = i < (int)m.faces.size() ? m.faces[i] : m.ground; if (q.w && !(q.bits & FB_HID)) f(q); }, 16); }
  template <class T2> void fillT(std::vector<T2>& a) {
    everyFace([&](const Face& f) {
      std::vector<u8> good((size_t)f.w * f.h);
      int left = 0;
      for (int y = 0; y < f.h; y++) for (int x = 0; x < f.w; x++) { good[y * f.w + x] = ok[texel(f, x, y)] == 1; left += !good[y * f.w + x]; }
      if (!left || left == f.w * f.h) return;
      for (int turn = 0; turn < 512 && left; turn++) {
        std::vector<u8> next = good;
        for (int y = 0; y < f.h; y++) for (int x = 0; x < f.w; x++) {
          if (good[y * f.w + x]) continue;
          T2 s{};
          float w = 0;
          for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
            int a2 = x + i, b2 = y + j;
            if (a2 < 0 || b2 < 0 || a2 >= f.w || b2 >= f.h || !good[b2 * f.w + a2]) continue;
            s = s + a[texel(f, a2, b2)]; w++;
          }
          if (w > 0) { a[texel(f, x, y)] = s * (1 / w); next[y * f.w + x] = 1; left--; }
        }
        good.swap(next);
      }
    });
  }
  void fillHoles(std::vector<vec3>& a) { fillT(a); }
  // (whose light it is, where nothing was worked out: as beside it)
  void fillShares(std::vector<Share>& a) {
    everyFace([&](const Face& f) {
      std::vector<u8> good((size_t)f.w * f.h);
      int left = 0;
      for (int y = 0; y < f.h; y++) for (int x = 0; x < f.w; x++) { good[y * f.w + x] = ok[texel(f, x, y)] == 1; left += !good[y * f.w + x]; }
      if (!left || left == f.w * f.h) return;
      for (int turn = 0; turn < 512 && left; turn++) {
        std::vector<u8> next = good;
        for (int y = 0; y < f.h; y++) for (int x = 0; x < f.w; x++) {
          if (good[y * f.w + x]) continue;
          for (int k = 0; k < 4; k++) {
            int a2 = x + (k == 0) - (k == 1), b2 = y + (k == 2) - (k == 3);
            if (a2 < 0 || b2 < 0 || a2 >= f.w || b2 >= f.h || !good[b2 * f.w + a2]) continue;
            a[texel(f, x, y)] = a[texel(f, a2, b2)]; next[y * f.w + x] = 1; left--;
            break;
          }
        }
        good.swap(next);
      }
    });
  }
  // ...and evened out over what lies round it, as the light itself is
  void runShares() {
    std::vector<Share> to = Sh;
    everyFace([&](const Face& f) {
      TALLY.size(m.lampCount + 1);
      for (int y = 0; y < f.h; y++) for (int x = 0; x < f.w; x++) {
        size_t k = texel(f, x, y);
        if (ok[k] != 1) continue;
        TALLY.clear();
        for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
          int p = x + i, q = y + j;
          if (p < 0 || q < 0 || p >= f.w || q >= f.h) continue;
          size_t o = texel(f, p, q);
          if (ok[o] == 1) TALLY.add(Sh[o], (luma(E[o]) + 1e-6f) * (i || j ? 0.6f : 1.0f));
        }
        to[k] = TALLY.most();
      }
    });
    Sh.swap(to);
  }
  void fillF(std::vector<float>& a) { fillT(a); }
  // the storm's own layer: the same walls under a sky that shines as one, no lamp on
  void flash(int few, int many, double t0) {
    flashing = true;
    std::vector<vec3> e(E.size()), v(vE.size());
    Bf.assign(E.size(), {}); vBf.assign(vE.size(), {});
    for (int pass = 0; pass < much(2, 3, 4); pass++) {
      const int rays = pass == much(1, 2, 3) ? many : few;
      everyTexel([&](size_t k, Rng& r) { vec3 d; gather(pos[k] + nrm[k] * 0.008f, nrm[k], rays, r, e[k], d); });
      everyVert([&](size_t k, Rng& r) { vec3 d; gather(vP[k] + vN[k] * 0.012f, vN[k], rays / 2, r, v[k], d); });
      for (size_t k = 0; k < Bf.size(); k++) Bf[k] = ok[k] == 1 ? alb[k] * e[k] : vec3();
      for (size_t k = 0; k < vBf.size(); k++) vBf[k] = vA[k] * v[k];
      fillHoles(Bf);
      std::printf("  the sky alight %d: %.1f s\n", pass + 1, now() - t0);
    }
    // (kept as its root: what is dim is what one would see steps in)
    for (size_t k = 0; k < Vis.size(); k++) Vis[k] = std::sqrt(sat(luma(e[k])));
    for (size_t k = 0; k < vV.size(); k++) vV[k] = std::sqrt(sat(luma(v[k])));
    ProbeGrid& g = m.probes;
    jobs().each((int)(g.v.size() / 7), [&](int i) {
      Rng r(i * 37ull + 11);
      vec3 p = g.from + vec3((i % g.nx) * g.step, ((i / g.nx) % g.ny) * g.stepY, (i / (g.nx * g.ny)) * g.step);
      if (T.inside(p, -0.02f)) { g.v[(size_t)i * 7 + 6] = -1; return; }
      float sum = 0;
      const int n = much(32, 56, 96);
      for (int k = 0; k < n; k++) { float y = 1 - 2 * (k + r.f()) / n, a = k * 2.399963f, q = std::sqrt(std::max(0.0f, 1 - y * y)); sum += luma(seen(p, {std::cos(a) * q, y, std::sin(a) * q}, r)); }
      g.v[(size_t)i * 7 + 6] = std::sqrt(sat(sum / n * 1.4f));
    }, 32);
    for (int turn = 0; turn < 4; turn++) for (size_t i = 0; i < g.v.size() / 7; i++) if (g.v[i * 7 + 6] < 0) {
      int x = (int)(i % g.nx), y = (int)((i / g.nx) % g.ny), z = (int)(i / (g.nx * g.ny));
      float s = 0, w = 0;
      for (int k = 0; k < 6; k++) { int a = x + (k == 0) - (k == 1), b = y + (k == 2) - (k == 3), c = z + (k == 4) - (k == 5); if (a < 0 || b < 0 || c < 0 || a >= (int)g.nx || b >= (int)g.ny || c >= (int)g.nz) continue; float q = g.v[(((size_t)c * g.ny + b) * g.nx + a) * 7 + 6]; if (q >= 0) s += q, w++; }
      if (w > 0) g.v[i * 7 + 6] = s / w; else if (turn == 3) g.v[i * 7 + 6] = 0;
    }
    flashing = false;
  }
  template <class V> void run(V& a, float side) {
      auto b = a;
      everyFace([&](const Face& f) {
        for (int y = 0; y < f.h; y++) for (int x = 0; x < f.w; x++) {
          size_t k = texel(f, x, y);
          if (ok[k] != 1) continue;
          auto s = a[k] * 1.0f;
          float w = 1;
          for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
            int p = x + i, q = y + j;
            if ((!i && !j) || p < 0 || q < 0 || p >= f.w || q >= f.h) continue;
            size_t o = texel(f, p, q);
            if (ok[o] != 1) continue;
            float g = side * (i && j ? 0.7f : 1);
            s = s + a[o] * g; w += g;
          }
          b[k] = s * (1 / w);
        }
      });
      a.swap(b);
  }
  void soften() { run(E, 0.5f); run(E, 0.4f); run(Dir, 0.6f); }
  void probes() {
    ProbeGrid& g = m.probes;
    Box3 b;
    const Json& ar = m.meta["arena"];
    float hx = ar["hx"].f(m.gridHalf), hz = ar["hz"].f(m.gridHalf), level = ar["level"].f(0);
    b.add(vec3(-hx - 2, level - 0.6f, -hz - 2)); b.add(vec3(hx + 2, level + 11, hz + 2));
    g.step = m.id == "pelican" ? 4 : 2; g.stepY = m.id == "pelican" ? 3 : 1.75f;
    if (m.id == "pelican") { b.lo.y = -4; b.hi.y = 60; }
    g.from = b.lo;
    g.nx = (u32)std::ceil((b.hi.x - b.lo.x) / g.step) + 1; g.ny = (u32)std::ceil((b.hi.y - b.lo.y) / g.stepY) + 1; g.nz = (u32)std::ceil((b.hi.z - b.lo.z) / g.step) + 1;
    if (m.country()) {
      g.step = 4;
      g.up = {0.9f, 3.2f, 6, 9.5f, 14, 19.5f, 26, 34, 44, 58};
      g.nx = (u32)std::ceil((b.hi.x - b.lo.x) / g.step) + 1; g.nz = (u32)std::ceil((b.hi.z - b.lo.z) / g.step) + 1; g.ny = (u32)g.up.size();
      g.base.resize((size_t)g.nx * g.nz);
      for (u32 z = 0; z < g.nz; z++) for (u32 x = 0; x < g.nx; x++) g.base[(size_t)z * g.nx + x] = m.groundAt(g.from.x + x * g.step, g.from.z + z * g.step);
    }
    size_t n = (size_t)g.nx * g.ny * g.nz;
    g.v.assign(n * 7, 0);
    std::vector<u8> good(n);
    if (counted) m.probeShare.assign(n, Share{});
    int rays = much(32, 64, 128);
    jobs().each((int)n, [&](int i) {
      Rng r(i * 31ull + 5);
      vec3 p = g.from + vec3((i % g.nx) * g.step, ((i / g.nx) % g.ny) * g.stepY, (i / (g.nx * g.ny)) * g.step);
      if (!g.base.empty()) p.y = g.base[(size_t)(i / (g.nx * g.ny)) * g.nx + i % g.nx] + g.up[(i / g.nx) % g.ny];
      if (T.inside(p, -0.02f) || p.y < m.groundAt(p.x, p.z) + 0.05f) return;
      vec3 sum, ds;
      int far = 0;
      Tally* tally = nullptr;
      if (counted) { TALLY.size(m.lampCount + 1); TALLY.clear(); tally = &TALLY; }
      for (int k = 0; k < rays; k++) {
        float y = 1 - 2 * (k + r.f()) / rays, a = k * 2.399963f, q = std::sqrt(std::max(0.0f, 1 - y * y));
        vec3 d{std::cos(a) * q, y, std::sin(a) * q};
        float t;
        vec3 l = seen(p, d, r, &t, tally);
        sum += l; ds += d * luma(l);
        far += t > 0.3f;
      }
      vec3 le, ld;
      lampsAt(p, {}, true, 2, r, le, ld, tally, rays / (4 * PI));  // (mean radiance: light over the whole ball)
      if (tally) m.probeShare[i] = tally->most();
      vec3 mean = sum / (float)rays + le / (4 * PI), way = ds / (float)rays + ld / (4 * PI);
      float lum = std::max(1e-5f, luma(mean));
      vec3 d = way * (2 / lum);
      float dl = length(d);
      if (dl > 0.95f) d = d * (0.95f / dl);
      float* o = &g.v[(size_t)i * 7];
      o[0] = mean.x; o[1] = mean.y; o[2] = mean.z; o[3] = d.x; o[4] = d.y; o[5] = d.z;
      o[6] = sunAtSpot(p, sky.def.sun, much(4, 8, 12), r);
      good[i] = far > rays / 8;
    }, 32);
    // (inside a wall: as it is beside it)
    for (int turn = 0; turn < 4; turn++) {
      std::vector<u8> next = good;
      for (size_t i = 0; i < n; i++) {
        if (good[i]) continue;
        int x = (int)(i % g.nx), y = (int)((i / g.nx) % g.ny), z = (int)(i / (g.nx * g.ny));
        float s[7] = {}, w = 0;
        for (int k = 0; k < 6; k++) {
          int a = x + (k == 0) - (k == 1), b2 = y + (k == 2) - (k == 3), c = z + (k == 4) - (k == 5);
          if (a < 0 || b2 < 0 || c < 0 || a >= (int)g.nx || b2 >= (int)g.ny || c >= (int)g.nz) continue;
          size_t o = ((size_t)c * g.ny + b2) * g.nx + a;
          if (!good[o]) continue;
          float q = k == 2 || k == 3 ? 0.4f : 1;
          for (int j = 0; j < 7; j++) s[j] += g.v[o * 7 + j] * q;
          if (counted && w == 0) m.probeShare[i] = m.probeShare[o];
          w += q;
        }
        if (w > 0) { for (int j = 0; j < 7; j++) g.v[i * 7 + j] = s[j] / w; next[i] = 1; }
      }
      good.swap(next);
    }
    std::printf("  open points %u x %u x %u\n", g.nx, g.ny, g.nz);
  }
  void write() {
    // (as many rows of it as there is anything on)
    size_t n = E.size();
    if (m.lightPages == 1) { int rows = 0; for (auto& f : m.faces) if (f.w && !(f.bits & FB_HID)) rows = std::max(rows, f.y + f.h); rows = std::min(size, (std::max(rows, m.ground.y + m.ground.h) + 7) & ~3); n = (size_t)size * rows; }
    m.light.resize(n); m.lightDir.resize(n);
    if (counted) m.lightShare.assign(Sh.begin(), Sh.begin() + (long)n);
    for (size_t k = 0; k < n; k++) {
      m.light[k] = packLight(E[k]);
      float l = std::max(1e-5f, luma(E[k]));
      vec3 d = Dir[k] / l;
      auto q = [](float v) { return (u32)std::lround(sat(v * 0.5f + 0.5f) * 255); };
      m.lightDir[k] = q(d.x) | (q(d.y) << 8) | (q(d.z) << 16) | ((u32)std::lround(sat(Vis[k]) * 255) << 24);
    }
    m.propLight.resize(vE.size());
    m.propSun.assign((vE.size() + 3) / 4, 0);
    for (size_t k = 0; k < vE.size(); k++) { m.propLight[k] = packLight(vE[k]); m.propSun[k >> 2] |= (u32)std::lround(sat(vV[k]) * 255) << ((k & 3) * 8); }
  }
  // ---- the rooms of a place with a roof: each seen from its middle, all the way round, for what is polished in it to mirror
  std::vector<std::vector<u8>> sheets;   // (the prints themselves: a screen is seen in the floor before it)
  vec3 shines(const Hit& h) const {
    u32 ref = T.prim(h.prim).ref;
    if (ref & (MODEL | CURVE | GROUND | CAR | PLANT)) return {};
    const Part& p = m.parts[ref];
    const MatDef& d = matDefs()[p.mat];
    if (!(d.glow > 0)) return {};
    if (d.flags & MF_PRINT && p.shape == BOX) {
      FaceFrame f = boxFace(p, h.face);
      Lay l = layOf(p, f, true);
      vec3 at = f.o + f.u * h.s + f.v * h.r;
      int s = d.surface[5] - '0', x = clampv((int)((dot(at, l.au) + l.ou) * 1024), 0, 1023), y = clampv((int)((dot(at, l.av) + l.ov) * 1024), 0, 1023);
      if (s < (int)sheets.size() && !sheets[s].empty()) { const u8* q = &sheets[s][((size_t)y * 1024 + x) * 3]; return vec3(toLin(q[0] / 255.0f), toLin(q[1] / 255.0f), toLin(q[2] / 255.0f)) * d.glow * place.lampPower * 0.55f; }
    }
    return matAlbedo[p.mat] * d.glow * place.lampPower * 0.55f;   // (as the shader has it)
  }
  void rooms(const std::string& out, const std::string& sfc) {
    const Json& R = m.meta["arena"]["rooms"];
    std::string file = out + "/" + m.id + ".rooms";
    static const char* SHOWN[4] = {"print0", "print1", "print2", "print8"};
    if (!R.size()) { std::remove(file.c_str()); return; }
    sheets.resize(9);
    for (const char* name : SHOWN) {
      Bytes b;
      int k = name[5] - '0';
      if (!readFile((sfc + "/" + name + ".sfc").c_str(), b)) continue;
      sheets[k].resize(1024 * 1024 * 3);
      for (size_t i = 0; i < 1024 * 1024; i++) for (int c = 0; c < 3; c++) sheets[k][i * 3 + c] = b[12 + i * 6 + c];
    }
    double t0 = now();
    float level = m.meta["arena"]["level"].f(0);
    struct Room { vec3 lo, hi, eye; };
    std::vector<Room> L;
    for (auto& q : R.list()) {
      Room o{{q[0].f(), level + q[4].f(), q[1].f()}, {q[2].f(), level + q[5].f(), q[3].f()}, {}};
      // (from its middle, a little over a head; where something stands there, beside it)
      vec3 mid = (o.lo + o.hi) * 0.5f;
      mid.y = std::min(o.lo.y + 2.1f, o.hi.y - 0.6f);
      Rng r(77);
      o.eye = mid;
      for (int k = 0; k < 60; k++) {
        float near = 1e9f;
        for (int i = 0; i < 40; i++) { Hit h; vec3 d = r.onBall(); if (T.hit(o.eye, d, 20, h, &r)) near = h.back ? 0 : std::min(near, h.t); }
        if (near > 0.6f) break;
        float w = 0.03f * k;
        o.eye = mid + vec3((o.hi.x - o.lo.x) * r.f(-w, w), r.f(-0.4f, 0.4f), (o.hi.z - o.lo.z) * r.f(-w, w)) * 0.5f;
      }
      L.push_back(o);
    }
    Writer w;
    w.raw("OGRM", 4);
    const int N = 128, M = 6;
    w.put<u32>((u32)L.size()); w.put<u32>(N); w.put<u32>(M);
    // which is which: a grid over them, in each square the smallest that holds its middle
    Box3 b;
    for (auto& o : L) b.add(o.lo), b.add(o.hi);
    vec3 step{1, 0.65f, 1};
    u32 gx = (u32)std::ceil(b.hi.x - b.lo.x), gy = (u32)std::ceil((b.hi.y - b.lo.y) / step.y), gz = (u32)std::ceil(b.hi.z - b.lo.z);
    w.put(b.lo); w.put(step); w.put(gx); w.put(gy); w.put(gz);
    for (u32 y = 0; y < gy; y++) for (u32 z = 0; z < gz; z++) for (u32 x = 0; x < gx; x++) {
      vec3 p = b.lo + vec3(x + 0.5f, y + 0.5f, z + 0.5f) * step;
      int best = 0;
      float small = 1e9f;
      for (size_t k = 0; k < L.size(); k++) { vec3 s = L[k].hi - L[k].lo; float v = s.x * s.y * s.z; if (p.x > L[k].lo.x && p.x < L[k].hi.x && p.y > L[k].lo.y && p.y < L[k].hi.y && p.z > L[k].lo.z && p.z < L[k].hi.z && v < small) small = v, best = (int)k + 1; }
      w.put<u8>((u8)best);
    }
    while (w.b.size() & 3) w.put<u8>(0);
    for (auto& o : L) { w.put(o.lo); w.put(o.hi); w.put(o.eye); }
    // (the faces as Direct3D has them: which way each looks, what lies across and down it)
    static const vec3 F[6][3] = {{{0, 0, -1}, {0, -1, 0}, {1, 0, 0}}, {{0, 0, 1}, {0, -1, 0}, {-1, 0, 0}}, {{1, 0, 0}, {0, 0, 1}, {0, 1, 0}}, {{1, 0, 0}, {0, 0, -1}, {0, -1, 0}}, {{1, 0, 0}, {0, -1, 0}, {0, 0, 1}}, {{-1, 0, 0}, {0, -1, 0}, {0, 0, -1}}};
    auto dirOf = [&](int f, float u, float v) { return normalize(F[f][0] * (u * 2 - 1) + F[f][1] * (v * 2 - 1) + F[f][2]); };
    for (auto& o : L) {
      std::vector<std::vector<vec3>> lv(M);
      for (int k = 0; k < M; k++) lv[k].resize((size_t)(N >> k) * (N >> k) * 6);
      jobs().each(6 * N, [&](int row) {
        Rng r(row * 131 + 7);
        int f = row / N, y = row % N;
        for (int x = 0; x < N; x++) {
          vec3 c;
          int k = quick ? 2 : 6;
          for (int i = 0; i < k; i++) {
            vec3 d = dirOf(f, (x + r.f()) / N, (y + r.f()) / N);
            Hit h;
            if (!T.hit(o.eye, d, 400, h, &r)) { c += skyIn(d); continue; }
            if (h.back) continue;
            vec3 q = handed(h);
            c += vmin((q.x < 0 ? ground * 0.2f : q) + shines(h), vec3(14.0f));
          }
          lv[0][((size_t)f * N + y) * N + x] = c / (float)k;
        }
      }, 4);
      auto look = [&](int k, vec3 d) {
        int s = N >> k, f = 0;
        vec3 a{std::fabs(d.x), std::fabs(d.y), std::fabs(d.z)};
        f = a.x >= a.y && a.x >= a.z ? (d.x > 0 ? 0 : 1) : a.y >= a.z ? (d.y > 0 ? 2 : 3) : d.z > 0 ? 4 : 5;
        float m1 = dot(d, F[f][2]);
        int x = clampv((int)((dot(d, F[f][0]) / m1 * 0.5f + 0.5f) * s), 0, s - 1), y = clampv((int)((dot(d, F[f][1]) / m1 * 0.5f + 0.5f) * s), 0, s - 1);
        return lv[k][((size_t)f * s + y) * s + x];
      };
      for (int k = 1; k < M; k++) {
        int s = N >> k;
        jobs().each(6 * s, [&](int row) {
          Rng r(row * 17 + k);
          int f = row / s, y = row % s;
          for (int x = 0; x < s; x++) {
            vec3 d = dirOf(f, (x + 0.5f) / s, (y + 0.5f) / s), t1, t2, c;
            basisOf(d, t1, t2);
            float wide = 1.5f / s, sum = 0;
            for (int i = 0; i < 40; i++) {
              float a = i * 2.399963f, q = std::sqrt((i + 0.5f) / 40) * wide, g = 1 - 0.7f * (i + 0.5f) / 40;
              c += look(k - 1, normalize(d + t1 * (std::cos(a) * q) + t2 * (std::sin(a) * q))) * g; sum += g;
            }
            lv[k][((size_t)f * s + y) * s + x] = c / sum;
          }
        }, 4);
      }
      for (int f = 0; f < 6; f++) for (int k = 0; k < M; k++) { int s = N >> k; for (int i = 0; i < s * s; i++) w.put<u32>(packLight(lv[k][(size_t)f * s * s + i])); }
    }
    // ...and as each looks when the sky lights up: half as fine, one byte a dot (its root)
    if (sky.def.storm) {
      const int n = 64, mm = 5;
      flashing = true;
      w.raw("OGRF", 4); w.put<u32>(n); w.put<u32>(mm);
      for (auto& o : L) {
        std::vector<std::vector<float>> lv(mm);
        for (int k = 0; k < mm; k++) lv[k].resize((size_t)(n >> k) * (n >> k) * 6);
        jobs().each(6 * n, [&](int row) {
          Rng r(row * 191 + 3);
          for (int x = 0; x < n; x++) {
            float c = 0;
            const int k = quick ? 2 : 6;
            for (int i = 0; i < k; i++) { vec3 d = dirOf(row / n, (x + r.f()) / n, (row % n + r.f()) / n); Hit h; c += !T.hit(o.eye, d, 400, h, &r) ? skyIn(d).x : h.back ? 0 : std::max(0.0f, luma(handed(h))); }
            lv[0][(size_t)row * n + x] = c / k;
          }
        }, 4);
        for (int k = 1; k < mm; k++) for (int f = 0; f < 6; f++) { int s = n >> k; for (int y = 0; y < s; y++) for (int x = 0; x < s; x++) { auto g = [&](int a, int b) { return lv[k - 1][((size_t)f * s * 2 + clampv(y * 2 + b, 0, s * 2 - 1)) * s * 2 + clampv(x * 2 + a, 0, s * 2 - 1)]; }; lv[k][((size_t)f * s + y) * s + x] = ((g(0, 0) + g(1, 0) + g(0, 1) + g(1, 1)) * 2 + g(-1, 0) + g(2, 1) + g(0, 2) + g(1, -1)) / 12; } }
        for (int f = 0; f < 6; f++) for (int k = 0; k < mm; k++) { int s = n >> k; for (int i = 0; i < s * s; i++) w.put<u8>((u8)std::lround(std::sqrt(sat(lv[k][(size_t)f * s * s + i])) * 255)); }
      }
      flashing = false;
    }
    writeFile(file.c_str(), w.b.data(), w.b.size());
    std::printf("  %zu rooms, %.1f MB, %.1f s\n", L.size(), w.b.size() / 1e6, now() - t0);
  }
  // the sky as the game draws it: the upper half of it, all the way round
  void picture(const std::string& out) {
    const int W = quick ? 512 : 2048, H = W / 4;
    std::vector<u32> px((size_t)W * H);
    jobs().each(H, [&](int y) {
      for (int x = 0; x < W; x++) {
        float e = (y + 0.5f) / H, el = e * e * PI / 2, a = ((x + 0.5f) / W - 0.5f) * TAU;  // (finer towards the horizon)
        px[(size_t)y * W + x] = packLight(sky.look({std::sin(a) * std::cos(el), std::sin(el), -std::cos(a) * std::cos(el)}));
      }
    }, 2);
    Writer w;
    w.put<u32>(W); w.put<u32>(H); w.raw(px.data(), px.size() * 4);
    writeFile(out.c_str(), w.b.data(), w.b.size());
  }
};

int main(int argc, char** argv) {
  if (argc < 4) return 1;
  std::string raw = argv[1], sfc = argv[2], out = argv[3];
  bool quick = false, mid = false;
  std::vector<std::string> want;
  for (int i = 4; i < argc; i++) if (std::string(argv[i]) == "--quick") quick = true; else if (std::string(argv[i]) == "--mid") mid = true; else want.push_back(argv[i]);
  readSurfaces(sfc);
  if (!readModels(raw + "/props.raw")) { std::printf("no models\n"); return 1; }
  // (each of them with less to it as well, for far off)
  {
    const double t0 = now();
    size_t n[3] = {};
    jobs().each((int)models.size(), [&](int k) {
      Model& m = models[k];
      for (int l = 0; l < 2; l++) { Lesser L; std::vector<std::vector<u32>> o; L.make(m, LESS_AT[l], o); m.less[l] = {}; for (auto& s : o) { m.less[l].index.insert(m.less[l].index.end(), s.begin(), s.end()); m.less[l].count.push_back((u32)s.size()); } }
    }, 1);
    for (auto& m : models) n[0] += m.index.size() / 3, n[1] += m.less[0].index.size() / 3, n[2] += m.less[1].index.size() / 3;
    std::printf("models: %zu triangles, far off %zu, further off %zu, %.1f s\n", n[0], n[1], n[2], now() - t0);
    if (getenv("LESS")) for (auto& m : models) if (m.index.size() > 900) std::printf("  %s: %zu, %zu, %zu\n", m.name.c_str(), m.index.size() / 3, m.less[0].index.size() / 3, m.less[1].index.size() / 3);
  }
  { Writer w; saveModels(w, models); writeFile((out + "/models.bin").c_str(), w.b.data(), w.b.size()); }
  {
    // what each material's picture is to be multiplied by, to come out the colour it is meant to be
    Writer w, all;
    w.put<u32>((u32)matCount()); all.put<u32>((u32)matCount());
    for (int i = 0; i < matCount(); i++) {
      const MatDef& d = matDefs()[i];
      vec3 avg = surfaceAvg[surfaceOf(d.surface)], want_ = d.color ? hexLin(d.color) : d.flags & MF_TINTED ? vec3(1.0f) : avg;
      vec3 t = want_ / vmax(avg, vec3(0.01f));
      if (d.flags & MF_TINTED && d.color) t = want_ / vmax(avg, vec3(0.01f));
      w.put(t); all.put(want_);
    }
    writeFile((out + "/colours.bin").c_str(), all.b.data(), all.b.size());  // (what each is, all in all: tools/plan.cpp)
    writeFile((out + "/tints.bin").c_str(), w.b.data(), w.b.size());
  }
  for (auto& p : places()) {
    if (!want.empty() && std::find(want.begin(), want.end(), p.id) == want.end()) continue;
    MapData m;
    if (!readRaw(raw + "/" + p.id + ".raw", m)) { std::printf("cannot read %s\n", p.id); continue; }
    std::printf("%s: %zu parts\n", p.id, m.parts.size());
    m.groundMat = (u16)matOf(p.ground);
    Cook c(m, p, quick);
    c.mid = mid;
    c.skyTable();
    m.env.fogFar = p.fogFar; m.env.exposure = p.exposure;
    vec3 rim;
    for (int k = 0; k < 24; k++) { float a = k * TAU / 24; rim += c.sky.air({std::sin(a), 0.03f, -std::cos(a)}); }
    m.env.fog = rim / 24.0f * p.fogTint;
    c.faces();
    c.spots();
    c.tracer();
    c.lamps();
    c.bake();
    Writer w;
    m.save(w);
    writeFile((out + "/" + p.id + ".map").c_str(), w.b.data(), w.b.size());
    c.picture(out + "/" + p.id + ".sky");
    c.rooms(out, sfc);
    std::printf("  sun %.2f %.2f %.2f  sky %.2f %.2f %.2f  fog %.2f %.2f %.2f  %.1f MB\n", m.env.sun.x, m.env.sun.y, m.env.sun.z, m.env.skyUp.x, m.env.skyUp.y, m.env.skyUp.z, m.env.fog.x, m.env.fog.y, m.env.fog.z, w.b.size() / 1e6);
  }
}

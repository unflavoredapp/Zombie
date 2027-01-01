// A hand, bent as one says, and closed on whatever it is to hold: tools/smith.cpp finds with it how a gun lies in both hands, tools/smithview.cpp looks at that.
// The hand's own space (as client/render/models/weapons/hands.js has it): the wrist at 0, the fingers along -y, the palm to -x, the forefinger at -z, the little one at +z. A left
// hand is the right one in a mirror, x turned about. In metres.
#pragma once
#include "see.h"
#include "../src/base/files.h"
#include "../src/base/json.h"
#include <array>
#include <cstdio>
#include <functional>

struct FingerDef { float z, y, L[3], r; };
constexpr FingerDef FINGER[4] = {{-0.0285f, -0.0875f, {0.043f, 0.026f, 0.021f}, 0.0094f}, {-0.0095f, -0.089f, {0.047f, 0.029f, 0.022f}, 0.0097f}, {0.0095f, -0.0875f, {0.044f, 0.027f, 0.021f}, 0.0092f}, {0.0275f, -0.0845f, {0.035f, 0.021f, 0.018f}, 0.0081f}};
constexpr float PHALANX[3] = {1.0f, 0.9f, 0.82f};
struct HandPose {
  float curl[4][3] = {{0.3f, 0.4f, 0.3f}, {0.3f, 0.4f, 0.3f}, {0.3f, 0.4f, 0.3f}, {0.3f, 0.4f, 0.3f}};
  float spread[4] = {-0.04f, -0.01f, 0.02f, 0.05f};
  vec3 mcp{-0.012f, -0.030f, -0.034f}, thumb[2] = {{-0.5f, -0.6f, -0.6f}, {-0.3f, -0.8f, -0.5f}}, back{0.5f, 0, -0.85f};
};
struct Digit { vec3 J[4], back[3]; };
inline std::array<Digit, 5> digitsOf(const HandPose& p) {
  std::array<Digit, 5> o;
  { Digit& d = o[0]; static const float L[2] = {0.036f, 0.030f}; d.J[0] = {-0.004f, -0.004f, -0.019f}; d.J[1] = p.mcp; for (int j = 0; j < 2; j++) d.J[j + 2] = d.J[j + 1] + normalize(p.thumb[j]) * L[j]; for (auto& b : d.back) b = p.back; }
  for (int f = 0; f < 4; f++) {
    const FingerDef& F = FINGER[f];
    const float s = p.spread[f], dl = std::sqrt(1 + s * s);
    Digit& d = o[f + 1];
    d.J[0] = {0, F.y, F.z};
    float a = 0;
    for (int j = 0; j < 3; j++) { a += p.curl[f][j]; d.J[j + 1] = d.J[j] + vec3(-std::sin(a), -std::cos(a), s) * (F.L[j] / dl); d.back[j] = {std::cos(a), -std::sin(a), 0}; }
  }
  return o;
}
// where on a hand a spot is, as the file has it lying (flat, its fingers apart): which digit, how far along it, how far round it from its back, how far out
struct Spot { int f = -1, near_ = 1; float along = -1, phi = 0, r = 0, long_ = 0.03f; vec3 axis{0, -1, 0}, back{1, 0, 0}; };   // f: 0 the thumb, 1..4 the fingers, -1 the palm (then near_: whose line it lies in)
struct HandModel {
  std::vector<vec3> P, N; std::vector<vec2> uv; std::vector<std::array<u8, 4>> joint; std::vector<std::array<float, 4>> w; std::vector<u32> index;
  std::vector<float> fat;                 // how much thicker it is there than the file has it (m)
  std::vector<u8> digit;                  // 0 the palm, 1 the thumb, 2..5 the fingers
  std::vector<vec2> along;                // how far along its digit, how much it looks to the back of it (-1..1)
  vec3 J[25];
  Spot spot(vec3 p) const {
    Spot s;
    float best = 1e9f;
    for (int f = 0; f < 5; f++) {
      const int first = f ? 6 + (f - 1) * 5 : 1;
      for (int k = 0; k < 3; k++) {
        const vec3 a = J[first + k], d = J[first + k + 1] - a;
        const float l = length(d), t = dot(p - a, d) / (l * l), c = clampv(t, 0.0f, k == 2 ? 1.3f : 1.0f), q = dist(p, a + d * c);
        if (q >= best) continue;
        best = q; s.f = s.near_ = f; s.along = k + (t < 0 ? (k ? 0 : t) : k == 2 ? std::min(t, 1.9f) : std::min(t, 1.0f)); s.axis = d / l; s.long_ = l;
        const vec3 b0 = f ? vec3(1, 0, 0) : vec3(0.55f, 0.1f, -0.83f), r = p - (a + d * t);
        s.back = normalize(b0 - s.axis * dot(b0, s.axis)); s.r = length(r); s.phi = std::atan2(dot(r, cross(s.axis, s.back)), dot(r, s.back));
      }
    }
    if (s.f ? s.along <= 0 : s.along < 0.62f) s.f = -1;
    return s;
  }
  // how much thicker a man's hand in a glove is than the one in the file, there (m)
  float thick(vec3 p, vec3 n) const {
    const Spot s = spot(p);
    const float back = s.f >= 0 ? std::cos(s.phi) : n.x, side = s.f >= 0 ? std::fabs(std::sin(s.phi)) : std::fabs(n.z);
    auto bump = [](float x, float w) { x = x / w; return x * x < 1 ? sq(1 - x * x) : 0.0f; };
    const float b = sat(back), u = sat(-back);
    // (fingers: thicker over the joints, a pad under every bone)
    float g = 0.0021f * b + 0.0019f * side + 0.0015f * u;
    g += (bump(s.along - 1, 0.30f) * (0.0010f * b + 0.0006f * side) + bump(s.along - 2, 0.34f) * (0.0007f * b + 0.0004f * side));
    g += u * 0.0007f * (bump(s.along - 0.55f, 0.35f) + bump(s.along - 1.5f, 0.4f) + bump(s.along - 2.55f, 0.5f) - 0.7f * bump(s.along - 1, 0.13f) - 0.7f * bump(s.along - 2, 0.13f));
    g = mixf(g, 0.0021f, smooth(2.5f, 3.0f, s.along));
    // (the palm: the balls of the thumb and of the little finger)
    float q = 0.0036f * sat(n.x) + 0.0020f * std::fabs(n.z) + 0.0016f * sat(-n.x);
    q += 0.0018f * sat(-n.x) * bump(dist(p, {-0.018f, -0.042f, -0.026f}), 0.030f) + 0.0016f * sat(-n.x) * bump(dist(p, {-0.016f, -0.030f, 0.026f}), 0.030f);
    const float cuff = smooth(-0.022f, 0.008f, p.y);
    q = mixf(q, 0.0044f * std::fabs(n.x) + 0.0036f * std::fabs(n.z), cuff);
    const float on = s.near_ ? smooth(-0.35f, 0.25f, s.along) : smooth(0.35f, 1.05f, s.along);
    return mixf(q, g, on);
  }
  bool load(const std::string& glb) {
    Bytes b;
    if (!readFile(glb.c_str(), b)) return false;
    u32 n; std::memcpy(&n, &b[12], 4);
    const Json j = Json::parse(std::string_view((const char*)&b[20], n));
    const size_t bin = 28 + n;
    auto view = [&](int i, int& count) -> const u8* { const Json& a = j["accessors"][i]; const Json& v = j["bufferViews"][a["bufferView"].i()]; count = a["count"].i(); return &b[bin + (size_t)v["byteOffset"].i() + (size_t)a["byteOffset"].i()]; };
    const Json& at = j["meshes"][0]["primitives"][0]["attributes"];
    static const vec3 WRIST{0.0391f, 0.0558f, 0.0092f};
    for (int k = 0; k < 25; k++) { const Json& t = j["nodes"][k]["translation"]; J[k] = vec3(t[0].f(), t[1].f(), t[2].f()) - WRIST; }
    int c = 0;
    const float* p = (const float*)view(at["POSITION"].i(), c); P.resize(c); N.resize(c); uv.resize(c); joint.resize(c); w.resize(c);
    for (int k = 0; k < c; k++) P[k] = vec3(p[k * 3], p[k * 3 + 1], p[k * 3 + 2]) - WRIST;
    p = (const float*)view(at["NORMAL"].i(), c); for (int k = 0; k < c; k++) N[k] = {p[k * 3], p[k * 3 + 1], p[k * 3 + 2]};
    p = (const float*)view(at["TEXCOORD_0"].i(), c); for (int k = 0; k < c; k++) uv[k] = {p[k * 2], p[k * 2 + 1]};
    const u8* q = view(at["JOINTS_0"].i(), c); for (int k = 0; k < c; k++) for (int e = 0; e < 4; e++) joint[k][e] = (u8)j["skins"][0]["joints"][q[k * 4 + e]].i();
    p = (const float*)view(at["WEIGHTS_0"].i(), c); for (int k = 0; k < c; k++) for (int e = 0; e < 4; e++) w[k][e] = p[k * 4 + e];
    const u16* x = (const u16*)view(j["meshes"][0]["primitives"][0]["indices"].i(), c); index.assign(x, x + c);
    told();
    return true;
  }
  // (from native/, or from beside it)
  bool load() { for (const char* p : {"../client/assets/hands/hand.glb", "client/assets/hands/hand.glb", "../../client/assets/hands/hand.glb"}) if (load(std::string(p))) return true; std::printf("no hand.glb: to be run from native/\n"); return false; }
  // which digit each spot is of, how far along it, how much thicker a man's in a glove is there
  void told() {
    const size_t n = P.size();
    fat.assign(n, 0); digit.assign(n, 0); along.assign(n, {-1, 0});
    for (size_t i = 0; i < n; i++) {
      int best = 0; float bw = 0;
      for (int e = 0; e < 4; e++) if (w[i][e] > bw) bw = w[i][e], best = joint[i][e];
      const bool tip = best == 4 || (best >= 5 && (best - 5) % 5 == 4);
      const int b = tip ? best - 1 : best;
      const bool thumb = best > 0 && best < 5;
      int k = -1, first = 0;
      if (b >= 1 && b <= 3) k = b - 1, first = 1; else if (b >= 5 && (b - 5) % 5 >= 1 && (b - 5) % 5 <= 3) k = (b - 5) % 5 - 1, first = b - k;
      float back = N[i].x;
      if (k >= 0) {
        const vec3 a = J[first + k]; vec3 d = J[first + k + 1] - a; const float l = length(d); d = d / l;
        const float t = dot(P[i] - a, d) / l; along[i].x = k + (k == 2 ? t * 0.5f : std::min(1.0f, t));
        const vec3 b0 = thumb ? vec3(0.55f, 0.1f, -0.83f) : vec3(1, 0, 0);
        back = dot(N[i], normalize(b0 - d * dot(b0, d)));
        digit[i] = thumb ? 1 : (u8)(2 + (b - 5) / 5);
      }
      along[i].y = back;
      fat[i] = thick(P[i], N[i]);
    }
  }
};
// what takes each of its bones from where the file has it to where a pose has it
inline std::array<mat4, 25> bonesOf(const HandModel& h, const HandPose& pose) {
  auto frame = [](vec3 d, vec3 back) { mat3 m; m.c[0] = normalize(back - d * dot(back, d)); m.c[1] = d; m.c[2] = cross(m.c[0], d); return m; };
  auto carry = [&](vec3 a, vec3 d0, vec3 b0, vec3 to, vec3 d1, vec3 b1, float long_) {
    const mat3 R0 = frame(d0, b0), R1 = frame(d1, b1);
    mat4 m;
    for (int c = 0; c < 3; c++) { vec3 e(c == 0, c == 1, c == 2); vec3 l{dot(R0.c[0], e), dot(R0.c[1], e) * long_, dot(R0.c[2], e)}; const vec3 q = R1.c[0] * l.x + R1.c[1] * l.y + R1.c[2] * l.z; m.m[c * 4] = q.x; m.m[c * 4 + 1] = q.y; m.m[c * 4 + 2] = q.z; }
    const vec3 t = to - dirOf(m, a);
    m.m[12] = t.x; m.m[13] = t.y; m.m[14] = t.z;
    return m;
  };
  std::array<mat4, 25> M;
  const auto D = digitsOf(pose);
  for (int f = 0; f < 5; f++) {
    const int first = f ? 5 + (f - 1) * 5 + 1 : 1;
    const vec3 b0 = f ? vec3(1, 0, 0) : vec3(0.55f, 0.1f, -0.83f);
    for (int k = 0; k < 3; k++) {
      vec3 d0 = h.J[first + k + 1] - h.J[first + k], d1 = D[f].J[k + 1] - D[f].J[k];
      const float l0 = length(d0), l1 = length(d1);
      M[first + k] = carry(h.J[first + k], d0 / l0, b0, D[f].J[k], d1 / l1, D[f].back[k], k == 2 ? 1.12f : l1 / l0);
    }
    M[first + 3] = M[first + 2];
    if (f) M[first - 1] = translation(D[f].J[0] - h.J[first]);
  }
  return M;
}
inline void skinOf(const HandModel& h, const std::array<mat4, 25>& M, std::vector<vec3>& p, std::vector<vec3>* n = nullptr) {
  p.resize(h.P.size()); if (n) n->resize(h.P.size());
  for (size_t i = 0; i < h.P.size(); i++) {
    vec3 o, m;
    for (int e = 0; e < 4; e++) if (h.w[i][e] > 0) { const mat4& b = M[h.joint[i][e]]; o += point(b, h.P[i]) * h.w[i][e]; m += normalize(dirOf(b, h.N[i])) * h.w[i][e]; }
    m = normalize(m);
    p[i] = o + m * h.fat[i];
    if (n) (*n)[i] = m;
  }
}

// ---------------------------------------------------------------- how far every place is from a thing, below 0 inside it: a net of them
struct Field {
  vec3 lo; float cell = 0.0015f; int nx = 0, ny = 0, nz = 0;
  std::vector<float> d;
  size_t at(int x, int y, int z) const { return ((size_t)z * ny + y) * nx + x; }
  void build(const std::vector<Tri>& t, vec3 a, vec3 b, float c) {
    lo = a; cell = c; nx = (int)std::ceil((b.x - a.x) / c) + 1; ny = (int)std::ceil((b.y - a.y) / c) + 1; nz = (int)std::ceil((b.z - a.z) / c) + 1;
    const float FAR_ = 0.05f;
    d.assign((size_t)nx * ny * nz, FAR_);
    auto near_ = [](vec3 p, const Tri& q) {
      const vec3 ab = q.b - q.a, ac = q.c - q.a, ap = p - q.a; const float d1 = dot(ab, ap), d2 = dot(ac, ap); if (d1 <= 0 && d2 <= 0) return q.a;
      const vec3 bp = p - q.b; const float d3 = dot(ab, bp), d4 = dot(ac, bp); if (d3 >= 0 && d4 <= d3) return q.b;
      const float vc = d1 * d4 - d3 * d2; if (vc <= 0 && d1 >= 0 && d3 <= 0) return q.a + ab * (d1 / (d1 - d3));
      const vec3 cp = p - q.c; const float d5 = dot(ab, cp), d6 = dot(ac, cp); if (d6 >= 0 && d5 <= d6) return q.c;
      const float vb = d5 * d2 - d1 * d6; if (vb <= 0 && d2 >= 0 && d6 <= 0) return q.a + ac * (d2 / (d2 - d6));
      const float va = d3 * d6 - d5 * d4; if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) return q.b + (q.c - q.b) * ((d4 - d3) / (d4 - d3 + d5 - d6));
      const float k = 1 / (va + vb + vc); return q.a + ab * (vb * k) + ac * (vc * k);
    };
    // (near by: by the triangles themselves)
    const int R = 3;
    std::vector<char> wall(d.size(), 0);
    for (auto& q : t) {
      const vec3 l = vmin(q.a, vmin(q.b, q.c)), h = vmax(q.a, vmax(q.b, q.c));
      const int x0 = std::max(0, (int)std::floor((l.x - lo.x) / c) - R), x1 = std::min(nx - 1, (int)std::ceil((h.x - lo.x) / c) + R), y0 = std::max(0, (int)std::floor((l.y - lo.y) / c) - R), y1 = std::min(ny - 1, (int)std::ceil((h.y - lo.y) / c) + R), z0 = std::max(0, (int)std::floor((l.z - lo.z) / c) - R), z1 = std::min(nz - 1, (int)std::ceil((h.z - lo.z) / c) + R);
      for (int z = z0; z <= z1; z++) for (int y = y0; y <= y1; y++) for (int x = x0; x <= x1; x++) { const vec3 p = lo + vec3((float)x, (float)y, (float)z) * c; const float e = dist(p, near_(p, q)); float& g = d[at(x, y, z)]; if (e < g) g = e; if (e < c * 0.87f) wall[at(x, y, z)] = 1; }
    }
    // (what cannot be come to from outside is inside it)
    std::vector<char> out(d.size(), 0);
    std::vector<std::array<int, 3>> st;
    for (int z = 0; z < nz; z++) for (int y = 0; y < ny; y++) for (int x = 0; x < nx; x++) if ((x == 0 || y == 0 || z == 0 || x == nx - 1 || y == ny - 1 || z == nz - 1) && !wall[at(x, y, z)] && !out[at(x, y, z)]) { out[at(x, y, z)] = 1; st.push_back({x, y, z}); }
    static const int S[6][3] = {{1, 0, 0}, {-1, 0, 0}, {0, 1, 0}, {0, -1, 0}, {0, 0, 1}, {0, 0, -1}};
    while (!st.empty()) { const auto q = st.back(); st.pop_back(); for (auto& s : S) { const int x = q[0] + s[0], y = q[1] + s[1], z = q[2] + s[2]; if (x < 0 || y < 0 || z < 0 || x >= nx || y >= ny || z >= nz) continue; const size_t k = at(x, y, z); if (out[k] || wall[k]) continue; out[k] = 1; st.push_back({x, y, z}); } }
    // (a place in the wall itself: outside if one beside it is, and it is the further from it)
    for (int z = 0; z < nz; z++) for (int y = 0; y < ny; y++) for (int x = 0; x < nx; x++) {
      const size_t k = at(x, y, z);
      if (out[k]) continue;
      bool beside = false;
      if (wall[k]) for (auto& s : S) { const int X = x + s[0], Y = y + s[1], Z = z + s[2]; if (X < 0 || Y < 0 || Z < 0 || X >= nx || Y >= ny || Z >= nz) continue; if (out[at(X, Y, Z)]) { beside = true; break; } }
      // (half a dot of the wall is counted as outside)
      if (beside) d[k] = d[k] * 0.0f + 0.0f; else d[k] = -d[k];
    }
    // (further off: from one to the next)
    auto sweep = [&](bool in) {
      for (int pass = 0; pass < 2; pass++) for (int dir = 0; dir < 2; dir++) for (int zz = 0; zz < nz; zz++) for (int yy = 0; yy < ny; yy++) for (int xx = 0; xx < nx; xx++) {
        const int x = dir ? nx - 1 - xx : xx, y = dir ? ny - 1 - yy : yy, z = dir ? nz - 1 - zz : zz;
        float& g = d[at(x, y, z)];
        if ((g < 0) != in) continue;
        float m = std::fabs(g);
        auto look = [&](int X, int Y, int Z, float s) { if (X < 0 || Y < 0 || Z < 0 || X >= nx || Y >= ny || Z >= nz) return; const float o = d[at(X, Y, Z)]; if ((o < 0) == in) m = std::min(m, std::fabs(o) + s * c); };
        const int e = dir ? 1 : -1;
        look(x + e, y, z, 1); look(x, y + e, z, 1); look(x, y, z + e, 1); look(x + e, y + e, z, 1.41421f); look(x + e, y, z + e, 1.41421f); look(x, y + e, z + e, 1.41421f); look(x + e, y + e, z + e, 1.73205f); look(x - e, y + e, z, 1.41421f); look(x - e, y, z + e, 1.41421f); look(x, y - e, z + e, 1.41421f);
        g = in ? -m : m;
      }
    };
    sweep(true); sweep(false);
  }
  float operator()(vec3 p) const {
    const vec3 q = (p - lo) / cell;
    if (q.x < 0 || q.y < 0 || q.z < 0 || q.x >= nx - 1 || q.y >= ny - 1 || q.z >= nz - 1) return 0.05f;
    const int x = (int)q.x, y = (int)q.y, z = (int)q.z;
    const float a = q.x - x, b = q.y - y, c = q.z - z;
    const float* g = d.data();
    auto row = [&](int Y, int Z) { const size_t k = at(x, Y, Z); return g[k] + (g[k + 1] - g[k]) * a; };
    return mixf(mixf(row(y, z), row(y + 1, z), b), mixf(row(y, z + 1), row(y + 1, z + 1), b), c);
  }
};

// ---------------------------------------------------------------- a hand on something
struct Grasp {
  HandPose pose;
  vec3 p; quat q;                          // where its wrist is, how it lies (of a left hand: as a right one's in the mirror of x)
  int side = 1;                            // 1 right, -1 left
  mat4 at() const { return trs(p, q, {(float)side, 1, 1}); }
};
// what each digit is to do: lie on it, reach to a place with its pad, or stay as it is
enum Want : u8 { W_CLOSE, W_REACH, W_STAY };
struct Wish { Want want[5] = {W_CLOSE, W_CLOSE, W_CLOSE, W_CLOSE, W_CLOSE}; vec3 to[5]; float firm = 1; float move = 0.012f, turn = 0.16f, slide = 0.004f; float gap = 0; bool palm = true; };   // (to: in the gun's space; move, turn: how far the whole hand may give: towards the thing, along it, turning)
struct Fitted { float deep = 0, digit[6] = {}; };
inline float deepest(const HandModel& h, const Grasp& g, const Field& f, Fitted* o = nullptr) {
  std::vector<vec3> p; skinOf(h, bonesOf(h, g.pose), p);
  const mat4 m = g.at();
  float worst = 0;
  for (size_t i = 0; i < p.size(); i++) { const float d = f(point(m, p[i])); if (d < worst) worst = d; if (o) o->digit[h.digit[i]] = std::min(o->digit[h.digit[i]], d); }
  if (o) o->deep = worst;
  return worst;
}
inline Fitted closeOn(const HandModel& h, Grasp& g, const Field& f, const Wish& w, int rounds = 5) {
  // (the spots that matter: on the side that holds)
  std::vector<int> spot[6];
  for (size_t i = 0; i < h.P.size(); i++) if (h.along[i].y < 0.35f && (h.P[i].y < -0.012f || h.digit[i])) spot[h.digit[i]].push_back((int)i);
  auto skin = [&](const std::array<mat4, 25>& M, int i) { vec3 o, m; for (int e = 0; e < 4; e++) if (h.w[i][e] > 0) { const mat4& b = M[h.joint[i][e]]; o += point(b, h.P[i]) * h.w[i][e]; if (h.fat[i] > 0) m += normalize(dirOf(b, h.N[i])) * h.w[i][e]; } return h.fat[i] > 0 ? o + normalize(m) * h.fat[i] : o; };
  const HandPose first = g.pose;
  // (how badly a digit lies: what goes in counts a great deal, what stands off a little, more so its pads)
  auto digitCost = [&](const Grasp& q, int k) {
    const auto M = bonesOf(h, q.pose);
    const mat4 at = q.at();
    float e = 0; int n = 0;
    vec3 pad; float pw = 0;
    for (size_t s = 0; s < spot[k].size(); s += 1) {
      const int i = spot[k][s];
      const vec3 p = point(at, skin(M, i));
      const float d = f(p) + 0.0005f * w.firm, a = h.along[i].x, b = h.along[i].y;
      if (d < 0) e += d * d * 90;
      else if (k && w.want[k - 1] == W_CLOSE && b < -0.55f) { const float m = std::min(d, 0.030f); e += m * m * (a > 2 ? 1.0f : a > 1 ? 0.8f : 0.25f); }
      if (k && b < -0.6f && a > 2.0f && a < 2.45f) pad += p, pw += 1;
      n++;
    }
    e /= std::max(1, n);
    if (k && w.want[k - 1] == W_REACH && pw > 0) e += length2(pad / pw - w.to[k - 1]) * 3;
    return e;
  };
  auto fingerCost = [&](const Grasp& q, int k) {
    const float* c = q.pose.curl[k - 2];
    float e = digitCost(q, k);
    // (as joints go: the last half as much as the one before it)
    e += 4e-7f * (sq(c[2] - 0.62f * c[1]) * 6 + sq(c[0] - first.curl[k - 2][0]) * 0.5f) + 2e-6f * sq(q.pose.spread[k - 2] - first.spread[k - 2]);
    if (c[2] > 1.15f) e += sq(c[2] - 1.15f);
    if (c[0] < -0.35f) e += sq(c[0] + 0.35f);
    return e;
  };
  auto thumbCost = [&](const Grasp& q) { return digitCost(q, 1) + 6e-7f * (length2(normalize(q.pose.thumb[0]) - normalize(first.thumb[0])) + length2(normalize(q.pose.thumb[1]) - normalize(first.thumb[1])) * 0.6f) + 4e-6f * std::max(0.0f, 0.35f - dot(normalize(q.pose.thumb[0]), normalize(q.pose.thumb[1]))); };
  const vec3 p0 = g.p, pivot(-0.0210f * g.side, -0.0620f, 0.0f); const quat q0 = g.q;
  auto palmCost = [&](const Grasp& q) {
    const auto M = bonesOf(h, q.pose);
    const mat4 at = q.at();
    float e = 0; int n = 0;
    for (int i : spot[0]) { const float d = f(point(at, skin(M, i))) + 0.0005f * w.firm - w.gap; if (d < 0) e += d * d * 60; else if (h.along[i].y < -0.45f) { const float m = std::min(d, 0.016f); e += m * m * 0.6f; } n++; }
    const vec3 m = rotate(conj(q0), q.p + rotate(q.q, pivot) - p0 - rotate(q0, pivot));         // (how far the middle of the fist has gone)
    return e / std::max(1, n) + 1e-5f * sq(m.x / std::max(w.move, 1e-4f)) + 1e-5f * (sq(m.y) + sq(m.z)) / sq(std::max(w.slide, 1e-4f)) + 1e-6f * (1 - sq(dot(q.q, q0))) / sq(std::max(w.turn, 1e-3f));
  };
  for (int round = 0; round < rounds; round++) {
    // ---- the whole of it
    if (w.palm && w.move > 0) {
      float best = palmCost(g);
      for (float s = round ? 0.5f : 1.0f; s > 0.02f; s *= 0.6f) for (int it = 0; it < 6; it++) {
        bool on = false;
        for (int a = 0; a < 6; a++) for (float e : {-1.0f, 1.0f}) {
          Grasp t = g;
          if (a < 3) { vec3 d; d[a] = e * s * w.move * 0.6f; t.p = t.p + rotate(t.q, d); } else { vec3 d; d[a - 3] = 1; const vec3 at_ = t.p + rotate(t.q, pivot); t.q = normalize(t.q * axisAngle(d, e * s * w.turn * 0.6f)); t.p = at_ - rotate(t.q, pivot); }   // (about the middle of the fist)
          { const vec3 m = rotate(conj(q0), t.p + rotate(t.q, pivot) - p0 - rotate(q0, pivot)); if (std::fabs(m.x) > w.move * 1.7f || std::hypot(m.y, m.z) > w.slide * 1.8f) continue; }
          const float c = palmCost(t);
          if (c < best) best = c, g = t, on = true;
        }
        if (!on) break;
      }
    }
    // ---- each finger
    for (int k = 2; k < 6; k++) {
      if (w.want[k - 1] == W_STAY) continue;
      float* c = g.pose.curl[k - 2];
      float best = 1e9f, b0 = c[0], b1 = c[1], b2 = c[2];
      if (!round) {
        for (float a = -0.2f; a <= 1.6f; a += 0.12f) for (float b = 0.02f; b <= 1.8f; b += 0.12f) for (float d : {0.35f, 0.62f, 0.9f}) { c[0] = a; c[1] = b; c[2] = std::min(1.15f, 0.05f + b * d); const float e = fingerCost(g, k); if (e < best) best = e, b0 = c[0], b1 = c[1], b2 = c[2]; }
        c[0] = b0; c[1] = b1; c[2] = b2;
      }
      best = fingerCost(g, k);
      for (float s = 0.06f; s > 0.002f; s *= 0.6f) for (int it = 0; it < 10; it++) {
        bool on = false;
        for (int a = 0; a < 4; a++) for (float e : {-1.0f, 1.0f}) {
          HandPose was = g.pose;
          if (a < 3) c[a] = std::max(a ? 0.0f : -0.35f, c[a] + e * s); else g.pose.spread[k - 2] = clampv(g.pose.spread[k - 2] + e * s * 0.5f, -0.34f, 0.34f);
          const float q = fingerCost(g, k);
          if (q < best) best = q, on = true; else g.pose = was;
        }
        if (!on) break;
      }
    }
    // ---- the thumb: which way its two bones go
    if (w.want[0] != W_STAY) {
      float best = thumbCost(g);
      for (float s = round ? 0.2f : 0.6f; s > 0.01f; s *= 0.6f) for (int it = 0; it < 12; it++) {
        bool on = false;
        for (int a = 0; a < 6; a++) for (float e : {-1.0f, 1.0f}) { HandPose was = g.pose; vec3& t = g.pose.thumb[a / 3]; t = normalize(t); t[a % 3] += e * s; t = normalize(t); const float q = thumbCost(g); if (q < best) best = q, on = true; else g.pose = was; }
        if (!on) break;
      }
    }
  }
  Fitted o;
  deepest(h, g, f, &o);
  return o;
}

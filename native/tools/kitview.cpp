// Looks at what tools/kit.cpp has made, without the game: every line of a script puts something there or takes a picture.
//   kitview <raw dir> <kit.bin> <arms.bin> <script> <out dir>
//   mesh <name> x y z rx ry rz [s]    turned about y, then x, then z (degrees)         size w h        ground y     clear
//   hold <name> <mesh> x y z rx ry rz the thing there, and the hand that holds it (kit-hands.raw), at mix t of its other pose: hold2 .. t
//   fp <name> <mesh> x y z rx ry rz ex ey ez [t]    the same before our own eye (at 0, looking to -z), with the arm it is on: its elbow toward e
//   fpb <name> <mesh> x y z  ax ay az  bx by bz [t]  ...its own x axis along a, its y as near to b as that lets it; its elbow where the hand would have it
//   eye ex ey ez tx ty tz fov         shot <name>
#include "see.h"
#include "../src/base/files.h"
#include "../src/engine/meshes.h"
#include "../src/game/armory.h"
#include <cstdio>
#include <fstream>
#include <map>
#include <sstream>

struct Sheet { vec3 c; float rough; vec3 n; float metal, ao; };
static std::vector<Sheet> px;
static int N = 1024;
struct Corner { vec3 p, n; vec2 uv; vec3 col; };
struct Face { Corner c[3]; int kind = 0, sheet = 0; };   // 0 of the kit, 1 a hand, 2 the ground, 3 a sleeve
static std::vector<Face> faces;
static Sheet at(int s, vec2 uv) {
  const float x = uv.x * N - 0.5f, y = uv.y * N - 0.5f;
  const int ix = (int)std::floor(x), iy = (int)std::floor(y);
  const float a = x - ix, b = y - iy;
  Sheet o{};
  for (int j = 0; j < 2; j++) for (int i = 0; i < 2; i++) { const float k = (i ? a : 1 - a) * (j ? b : 1 - b); const Sheet& q = px[((size_t)s * N + clampv(iy + j, 0, N - 1)) * N + clampv(ix + i, 0, N - 1)]; o.c += q.c * k; o.rough += q.rough * k; o.n += q.n * k; o.metal += q.metal * k; o.ao += q.ao * k; }
  return o;
}
constexpr float L1 = 0.34f, L2 = 0.30f;       // (as src/game/arms.cpp has it)
static void ik(vec3 s, vec3 t, vec3 pole, quat& qu, quat& ql) {
  vec3 d = t - s;
  float dist = length(d);
  d = dist < 1e-5f ? vec3(0, -1, 0) : d / dist;
  dist = clampv(dist, std::fabs(L1 - L2) + 1e-3f, L1 + L2 - 1e-4f);
  vec3 p = normalize(pole - d * dot(pole, d));
  const float a = std::acos(clampv((L1 * L1 + dist * dist - L2 * L2) / (2 * L1 * dist), -1.0f, 1.0f));
  const vec3 u = normalize(d * std::cos(a) + p * std::sin(a)), e = s + u * L1, f = normalize(s + d * dist - e);
  vec3 w = f - u * dot(f, u);
  w = normalize(length2(w) < 1e-8f ? -p : w);
  mat3 m;
  m.c[0] = normalize(cross(u, w)); m.c[1] = -u; m.c[2] = -w;
  qu = toQuat(m); ql = axisAngle({1, 0, 0}, std::acos(clampv(dot(u, f), -1.0f, 1.0f)));
}
int main(int argc, char** argv) {
  if (argc < 6) return 1;
  const std::string raw = argv[1], out = argv[5];
  Bytes f, kb, ab;
  if (!readFile((raw + "/kit.sheets").c_str(), f) || !readFile(argv[2], kb) || !readFile(argv[3], ab)) { std::printf("something is not there\n"); return 1; }
  { Reader r(f.data() + 4, f.size() - 4); N = (int)r.get<u32>(); r.get<u32>(); r.list(px, (f.size() - 12) / sizeof(Sheet)); }
  MeshBank kit, arms;
  std::map<std::string, int> names;
  std::map<std::string, vec3> places;
  struct Hold { std::array<mat4, 25> pose, other; vec3 p, p2; quat q; float side; };
  std::map<std::string, Hold> holds;
  {
    Reader r(kb.data() + 4, kb.size() - 4);
    kit.load(r);
    for (u32 n = r.get<u32>(); n--;) { const std::string s = r.str(); names[s] = r.get<i32>(); }
    for (u32 n = r.get<u32>(); n--;) { const std::string s = r.str(); places[s] = r.get<vec3>(); }
    for (u32 n = r.get<u32>(); n--;) {
      const std::string s = r.str();
      Hold h;
      h.side = r.get<float>(); h.p = r.get<vec3>(); h.q = r.get<quat>(); h.p2 = r.get<vec3>();
      for (auto* p : {&h.pose, &h.other}) for (auto& m : *p) for (int c = 0; c < 4; c++) { const vec3 v = r.get<vec3>(); m.m[c * 4] = v.x; m.m[c * 4 + 1] = v.y; m.m[c * 4 + 2] = v.z; m.m[c * 4 + 3] = c == 3; }
      holds[s] = h;
    }
  }
  armory.load({ab.data(), ab.size()}, arms);
  std::ifstream in(argv[4]);
  std::string line;
  int W = 1600, H = 900;
  vec3 eye{0, 0, 0}, to{0, 0, -1};
  float fov = 68, ground = -1e9f;
  auto turned = [](float x, float y, float z) { return eulerYXZ(x * PI / 180, y * PI / 180, z * PI / 180); };
  auto put = [&](const std::string& n, const mat4& m) {
    if (!names.count(n)) { std::printf("no %s\n", n.c_str()); return; }
    const SMesh& s = kit.list[names[n]];
    for (u32 i = 0; i + 2 < s.indices; i += 3) {
      Face q;
      for (int c = 0; c < 3; c++) { const SVert& v = kit.v[s.vert + kit.i[s.index + i + c]]; q.c[c] = {point(m, v.pos), normalize(dirOf(m, {v.n[0] / 127.0f, v.n[1] / 127.0f, v.n[2] / 127.0f})), {v.u / 65535.0f, v.v / 65535.0f}, vec3(1.0f)}; q.sheet = v.mat; }
      faces.push_back(q);
    }
  };
  while (std::getline(in, line)) {
    std::istringstream l(line);
    std::string w;
    if (!(l >> w) || w[0] == '#') continue;
    if (w == "size") l >> W >> H;
    else if (w == "clear") { faces.clear(); ground = -1e9f; }
    else if (w == "ground") l >> ground;
    else if (w == "eye") l >> eye.x >> eye.y >> eye.z >> to.x >> to.y >> to.z >> fov;
    else if (w == "mesh" || w == "hold" || w == "hold2" || w == "fp" || w == "fpb") {
      std::string n, h;
      vec3 p, a;
      float s = 1, t = 0;
      if (w != "mesh") l >> h;
      l >> n >> p.x >> p.y >> p.z >> a.x >> a.y >> a.z;
      quat turn_ = turned(a.x, a.y, a.z);
      if (w == "fpb") { vec3 b; l >> b.x >> b.y >> b.z; mat3 r; r.c[0] = normalize(a); r.c[2] = normalize(cross(r.c[0], b)); r.c[1] = cross(r.c[2], r.c[0]); turn_ = toQuat(r); }
      vec3 el;
      if (w == "hold2") l >> t; else if (w == "fpb") l >> t; else if (w == "fp") l >> el.x >> el.y >> el.z >> t; else l >> s;
      if (s <= 0) s = 1;
      const mat4 m = trs(p, turn_, vec3(s));
      if (n == "clacker") {
        const float shut = t;
        put("clacker", m); put("lever", m * trs(places["pivot"], axisAngle({0, 0, 1}, mixf(places["lever"].x, places["lever"].y, shut)))); put("bail", m * trs(places["bail"], axisAngle({0, 1, 0}, 0.45f)));
      } else { put(n, m); if (n == "pack") put("lamp", m); }
      if (w == "mesh") continue;
      if (!holds.count(h)) { std::printf("no hold %s\n", h.c_str()); continue; }
      const Hold& q = holds[h];
      const mat4 hm = m * trs(mix(q.p, q.p2, t), q.q, {q.side, 1, 1});
      if (w == "fp" || w == "fpb") {
        if (el == vec3()) el = hm.pos() + normalize(dirOf(hm, {0, 1, 0})) * L2;
        const vec3 at_ = hm.pos(), sh0{q.side * 0.21f, -0.30f, 0.06f}, way = at_ - sh0;
        const float far_ = length(way);
        const vec3 sh = far_ > L1 + L2 - 0.004f ? at_ - way * ((L1 + L2 - 0.004f) / far_) : sh0;
        quat qu, ql;
        const vec3 pole = el - sh, dd = normalize(at_ - sh);
        ik(sh, at_, pole - dd * dot(pole, dd), qu, ql);
        const quat hq = turn_ * q.q, rel = conj(qu * ql) * hq;
        const float ll = std::hypot(rel.y, rel.w);
        const quat tw = ll > 1e-6f ? quat(0, rel.y / ll, 0, rel.w / ll) : quat();
        const mat4 up = trs(sh, qu), fo = up * trs({0, -L1, 0}, ql * tw);
        for (int part = 0; part < 2; part++) {
          const SMesh& g = arms.list[part ? armory.fore[q.side < 0] : armory.upper[q.side < 0]];
          const mat4& x = part ? fo : up;
          for (u32 i = 0; i + 2 < g.indices; i += 3) { Face c; c.kind = 3; for (int e = 0; e < 3; e++) { const SVert& v = arms.v[g.vert + arms.i[g.index + i + e]]; c.c[e] = {point(x, v.pos), normalize(dirOf(x, {v.n[0] / 127.0f, v.n[1] / 127.0f, v.n[2] / 127.0f})), {}, vec3(v.col[0], v.col[1], v.col[2]) / 128.0f}; } faces.push_back(c); }
        }
        std::printf("%s: wrist bent %.0f degrees\n", h.c_str(), std::acos(clampv(dot(rotate(qu * ql, {0, -1, 0}), rotate(hq, {0, -1, 0})), -1.0f, 1.0f)) * 180 / PI);
      }
      const SMesh& g = arms.list[armory.hand];
      std::array<mat4, 25> pose = q.pose;
      for (int b = 0; b < 25; b++) for (int e = 0; e < 16; e++) pose[b].m[e] += (q.other[b].m[e] - pose[b].m[e]) * t;
      for (u32 i = 0; i + 2 < g.indices; i += 3) {
        Face c;
        c.kind = 1;
        for (int e = 0; e < 3; e++) {
          const SVert& v = arms.v[g.vert + arms.i[g.index + i + e]];
          vec3 pp, nn;
          for (int b = 0; b < 4; b++) if (v.weight[b]) { const mat4 x = hm * pose[v.bone[b]]; const float k = v.weight[b] / 255.0f; pp += point(x, v.pos) * k; nn += dirOf(x, {v.n[0] / 127.0f, v.n[1] / 127.0f, v.n[2] / 127.0f}) * k; }
          nn = normalize(nn);
          pp += nn * (v.b / 255.0f * 0.005f);
          c.c[e] = {pp, nn, {v.u / 1024.0f, v.v / 1024.0f}, vec3(1.0f)};
        }
        faces.push_back(c);
      }
    } else if (w == "shot") {
      std::string n;
      l >> n;
      Bvh b;
      for (size_t k = 0; k < faces.size(); k++) b.t.push_back({faces[k].c[0].p, faces[k].c[1].p, faces[k].c[2].p, (u32)k});
      if (ground > -1e8f) { const float g = ground; Face a, c; a.kind = c.kind = 2; const vec3 q[4] = {{-9, g, -9}, {9, g, -9}, {9, g, 9}, {-9, g, 9}}; for (int k = 0; k < 3; k++) { a.c[k].p = q[k]; c.c[k].p = q[k ? k + 1 : 0]; a.c[k].n = c.c[k].n = {0, 1, 0}; } faces.push_back(a); faces.push_back(c); for (size_t k = faces.size() - 2; k < faces.size(); k++) b.t.push_back({faces[k].c[0].p, faces[k].c[1].p, faces[k].c[2].p, (u32)k}); }
      b.build();
      const vec3 fw = normalize(to - eye), rt = normalize(cross(fw, {0, 1, 0})), up = cross(rt, fw);
      const float hh = std::tan(fov * PI / 360);
      const vec3 sun = normalize(vec3(-0.45f, 0.80f, 0.42f)), sunC(3.1f, 2.85f, 2.5f);
      std::vector<u8> img((size_t)W * H * 3);
      jobs().each(H, [&](int y) {
        for (int x = 0; x < W; x++) {
          vec3 sum;
          for (int s = 0; s < 4; s++) {
            const float sx = (x + 0.25f + 0.5f * (s & 1)) / W * 2 - 1, sy = 1 - (y + 0.25f + 0.5f * (s >> 1)) / H * 2;
            const vec3 d = normalize(fw + rt * (sx * hh * W / H) + up * (sy * hh));
            auto sky = [](vec3 r, float rough) { const float u = r.y; const vec3 hi(0.42f, 0.52f, 0.68f), mid(0.62f, 0.60f, 0.56f), lo(0.20f, 0.17f, 0.14f); vec3 c = u > 0 ? mix(mid, hi, sat(u * 1.4f)) : mix(mid * 0.7f, lo, sat(-u * 2.5f)); return mix(c, vec3(0.42f, 0.42f, 0.42f), rough * 0.6f); };
            Hit h;
            if (!b.ray(eye, d, 50, h)) { sum += sky(d, 0) * 0.55f; continue; }
            const Face& q = faces[b.t[h.tri].id];
            const float u = h.u, v = h.v, ww = 1 - u - v;
            const vec3 p = eye + d * h.t, ng = normalize(q.c[0].n * ww + q.c[1].n * u + q.c[2].n * v), V = -d;
            vec3 nn = ng, alb(0.35f);
            float rough = 0.85f, metal = 0, ao = 1;
            if (q.kind == 0) {
              const vec2 uv = q.c[0].uv * ww + q.c[1].uv * u + q.c[2].uv * v;
              const Sheet t = at(q.sheet, uv);
              alb = t.c; rough = t.rough; metal = t.metal; ao = t.ao;
              const vec3 e1 = q.c[1].p - q.c[0].p, e2 = q.c[2].p - q.c[0].p;
              const vec2 a1 = q.c[1].uv - q.c[0].uv, a2 = q.c[2].uv - q.c[0].uv;
              const float det = cross(a1, a2);
              if (std::fabs(det) > 1e-14f) {
                vec3 T = (e1 * a2.y - e2 * a1.y) / det, B = (e2 * a1.x - e1 * a2.x) / det;
                T = normalize(T - ng * dot(T, ng)); B = normalize(B - ng * dot(B, ng));
                nn = normalize(ng * std::max(0.05f, t.n.z) + T * t.n.x + B * t.n.y);
              }
            } else if (q.kind == 1) { alb = vec3(0.16f, 0.13f, 0.09f); rough = 0.8f; } else if (q.kind == 3) { alb = vec3(0.10f, 0.105f, 0.07f); rough = 0.9f; } else alb = vec3(0.30f, 0.29f, 0.27f) * (1 + 0.15f * fbm3(p * 30));
            if (dot(nn, V) < 0) nn = normalize(nn - V * dot(nn, V) * 1.02f);
            const vec3 f0 = mix(vec3(0.04f), alb, metal), dif = alb * (1 - metal);
            Hit k;
            const float lit = b.ray(p + ng * 0.0004f, sun, 5, k, true) ? 0.0f : 1.0f, nl = sat(dot(nn, sun)), nv = std::max(0.02f, dot(nn, V));
            const vec3 hv = normalize(sun + V);
            const float a = std::max(0.02f, rough * rough), nh = sat(dot(nn, hv)), dd = nh * nh * (a * a - 1) + 1, D = a * a / (PI * dd * dd), G = 0.5f / (nl * std::sqrt(nv * nv * (1 - a * a) + a * a) + nv * std::sqrt(nl * nl * (1 - a * a) + a * a) + 1e-5f), F = std::pow(1 - sat(dot(hv, V)), 5.0f);
            vec3 c = dif * mix(vec3(0.20f, 0.18f, 0.16f), vec3(0.60f, 0.66f, 0.76f), nn.y * 0.5f + 0.5f) * (ao * 0.9f);
            c += (dif / PI + (f0 + (vec3(1.0f) - f0) * F) * (D * G)) * sunC * (nl * lit * PI * 0.42f);
            const vec3 fr = f0 + (vmax(vec3(1 - rough), f0) - f0) * std::pow(1 - nv, 5.0f);
            c += sky(reflectOff(-V, nn), rough) * fr * (ao * 0.9f);
            sum += c;
          }
          sum = sum * 0.25f;
          for (int k = 0; k < 3; k++) { const float z = sum[k] * 1.05f, g = z * (2.51f * z + 0.03f) / (z * (2.43f * z + 0.59f) + 0.14f); img[((size_t)y * W + x) * 3 + k] = (u8)std::lround(std::pow(sat(g), 1 / 2.2f) * 255); }
        }
      });
      std::ofstream o(out + "/" + n + ".ppm", std::ios::binary);
      o << "P6\n" << W << " " << H << "\n255\n";
      o.write((const char*)img.data(), (std::streamsize)img.size());
      std::printf("%s: %zu triangles\n", n.c_str(), b.t.size());
    }
  }
  return 0;
}

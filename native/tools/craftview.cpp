// Looks at a vehicle that tools/craft.cpp has made, without the game: every line of a script puts something there or takes a picture.
//   craftview <raw dir> <out dir> <script>
//   craft <id> [lod] [side]     size w h [samples]     ground 0|1     turn <mount> yaw pitch (degrees)    wheel z    rotor a    burnt k    lamps k
//   eye ex ey ez tx ty tz fov   shot <name>            man x y z yaw (somebody as tall as a man, to see how large it is)     plain 1 (no paint: the shape alone)
#include "see.h"
#include "../src/base/files.h"
#include "../src/engine/meshes.h"
#include "../src/match/craft.h"
#include <cstdio>
#include <cstring>
#include <fstream>
#include <map>
#include <sstream>

static Bytes px;
static int N = 0;
struct Sheet { vec3 c; float rough, metal, ao, coat, pat; vec3 n; };
static float lin(float c) { return c <= 0.04045f ? c / 12.92f : std::pow((c + 0.055f) / 1.055f, 2.4f); }
static Sheet at(vec2 uv) {
  const float x = uv.x * N - 0.5f, y = uv.y * N - 0.5f;
  const int ix = (int)std::floor(x), iy = (int)std::floor(y);
  const float a = x - ix, b = y - iy;
  static float LIN[256]; static bool made = false;
  if (!made) { for (int k = 0; k < 256; k++) LIN[k] = lin(k / 255.0f); made = true; }
  Sheet o{};
  for (int j = 0; j < 2; j++) for (int i = 0; i < 2; i++) {
    const float k = (i ? a : 1 - a) * (j ? b : 1 - b);
    const u8* q = px.data() + 4 + ((size_t)clampv(iy + j, 0, N - 1) * N + clampv(ix + i, 0, N - 1)) * 12;
    o.c += vec3(LIN[q[0]], LIN[q[1]], LIN[q[2]]) * k; o.rough += q[3] / 255.0f * k; o.metal += q[4] / 255.0f * k; o.ao += q[5] / 255.0f * k; o.coat += q[6] / 255.0f * k; o.pat += q[7] / 255.0f * k;
    o.n += vec3(q[8] / 127.5f - 1, q[9] / 127.5f - 1, q[10] / 255.0f) * k;
  }
  return o;
}
#include "../src/game/liveries.h"
struct Face { vec3 p[3], n[3]; vec2 uv[3]; int kind = 0, glow = 0; };
static std::vector<Face> faces;

int main(int argc, char** argv) {
  if (argc < 4) return 1;
  const std::string raw = argv[1], out = argv[2];
  std::ifstream in(argv[3]);
  std::string line, id;
  int W = 1280, H = 720, S = 4, lod = 0, team = 0;
  bool ground = true, bare = false;
  vec3 eye{5, 3, 5}, to{0, 1, 0};
  float fov = 45, burnt = 0, lamps = 0;
  CraftNow c;
  float rotor = 0, wheel = 0;
  std::vector<std::array<float, 4>> men;
  auto load = [&] {
    Bytes f;
    if (!readFile((raw + "/craft/" + id + ".mesh").c_str(), f) || !readFile((raw + "/craft/" + id + ".dots").c_str(), px)) { std::printf("no %s\n", id.c_str()); return; }
    std::memcpy(&N, px.data(), 4);
  };
  auto build = [&] {
    faces.clear();
    Bytes f;
    readFile((raw + "/craft/" + id + ".mesh").c_str(), f);
    Reader r(f.data(), f.size());
    MeshBank b; b.load(r); std::vector<i32> ids; r.list(ids);
    // where each of its bones is, told from where it stands at rest
    std::vector<mat4> bone(256);
    const CraftDef& D = c.d();
    auto about = [](vec3 p, quat q) { return trs(p, q) * translation(-p); };
    CraftNow rest; rest.kind = c.kind;
    for (int m = 0; m < D.mounts; m++) {
      static const int T[3] = {CB_TURN0, CB_TURN1, CB_TURN2}, G[3] = {CB_GUN0, CB_GUN1, CB_GUN2};
      const mat4 now_ = trs(c.axis(m), c.turned(m)), was = trs(rest.axis(m), rest.turned(m));
      bone[T[m]] = now_ * inverse(was);
      const mat4 g1 = trs(c.pin(m), c.turned(m) * axisAngle({1, 0, 0}, c.aim[m].pitch)), g0 = trs(rest.pin(m), rest.turned(m));
      bone[G[m]] = g1 * inverse(g0);
    }
    bone[CB_SLIDE] = bone[CB_GUN0];
    bone[CB_ROTOR] = about(D.hub, axisAngle({0, 1, 0}, rotor)); bone[CB_TAIL] = about(D.tail, axisAngle({1, 0, 0}, rotor * 2));
    for (int k = 0; k < D.wheels; k++) bone[CB_WHEEL + k] = about(D.wheel[k], axisAngle({1, 0, 0}, wheel));
    for (int g = 0; g < 2; g++) {
      const int m = g ? ids[4 + std::min(lod, 1)] : ids[lod];
      if (m < 0) continue;
      const SMesh& s = b.list[m];
      for (u32 i = 0; i + 2 < s.indices; i += 3) {
        Face q;
        for (int e = 0; e < 3; e++) {
          const SVert& v = b.v[s.vert + b.i[s.index + i + e]];
          const mat4& x = bone[v.bone[0]];
          q.p[e] = point(x, v.pos); q.n[e] = normalize(dirOf(x, {v.n[0] / 127.0f, v.n[1] / 127.0f, v.n[2] / 127.0f})); q.uv[e] = {v.u / 65535.0f, v.v / 65535.0f}; q.glow = v.glow;
        }
        q.kind = g ? 1 : 0;
        faces.push_back(q);
      }
    }
    if (ground) { const vec3 q[4] = {{-40, 0, -40}, {40, 0, -40}, {40, 0, 40}, {-40, 0, 40}}; for (int t = 0; t < 2; t++) { Face a; a.kind = 2; for (int k = 0; k < 3; k++) a.p[k] = q[k ? k + t : 0], a.n[k] = {0, 1, 0}; faces.push_back(a); } }
    for (auto& m : men) {
      // (a lump as tall and as wide as a man: head, trunk, legs)
      const mat4 M = trs({m[0], m[1], m[2]}, axisAngle({0, 1, 0}, m[3]));
      auto lump = [&](vec3 c_, vec3 h) { for (int i = 0; i < 12; i++) for (int j = 0; j < 8; j++) for (int t = 0; t < 2; t++) { Face a; a.kind = 3; auto on = [&](int u, int v) { const float x = TAU * u / 12, y = PI * v / 8 - PI / 2; return vec3(std::cos(y) * std::cos(x), std::sin(y), std::cos(y) * std::sin(x)); }; const vec3 n[3] = {on(i, j), on(i + 1, j + 1), t ? on(i, j + 1) : on(i + 1, j)}; for (int k = 0; k < 3; k++) a.p[k] = point(M, c_ + n[k] * h), a.n[k] = normalize(dirOf(M, n[k] / h)); faces.push_back(a); } };
      lump({0, 1.66f, 0}, {0.10f, 0.13f, 0.12f}); lump({0, 1.18f, 0}, {0.23f, 0.36f, 0.14f}); lump({-0.10f, 0.45f, 0}, {0.09f, 0.48f, 0.10f}); lump({0.10f, 0.45f, 0}, {0.09f, 0.48f, 0.10f}); lump({-0.27f, 1.10f, -0.06f}, {0.055f, 0.34f, 0.07f}); lump({0.27f, 1.10f, -0.06f}, {0.055f, 0.34f, 0.07f});
    }
  };
  while (std::getline(in, line)) {
    std::istringstream l(line);
    std::string w;
    if (!(l >> w) || w[0] == '#') continue;
    if (w == "size") { l >> W >> H; l >> S; }
    else if (w == "craft") { l >> id; lod = 0; team = 0; l >> lod >> team; c = CraftNow(); for (int k = 0; k < CRAFT_KINDS; k++) if (id == CRAFTS[k].id) c.kind = (CraftKind)k; load(); }
    else if (w == "ground") { int g; l >> g; ground = g; }
    else if (w == "plain") { int g; l >> g; bare = g; }
    else if (w == "turn") { int m; float y, p; l >> m >> y >> p; c.aim[m].yaw = y * PI / 180; c.aim[m].pitch = p * PI / 180; }
    else if (w == "wheel") l >> wheel; else if (w == "rotor") l >> rotor; else if (w == "burnt") l >> burnt; else if (w == "lamps") l >> lamps;
    else if (w == "man") { std::array<float, 4> m{}; l >> m[0] >> m[1] >> m[2] >> m[3]; men.push_back(m); } else if (w == "nomen") men.clear();
    else if (w == "eye") l >> eye.x >> eye.y >> eye.z >> to.x >> to.y >> to.z >> fov;
    else if (w == "shot") {
      std::string n;
      l >> n;
      build();
      Bvh b;
      for (size_t k = 0; k < faces.size(); k++) if (faces[k].kind != 1) b.t.push_back({faces[k].p[0], faces[k].p[1], faces[k].p[2], (u32)k});
      b.build();
      Bvh gl;
      for (size_t k = 0; k < faces.size(); k++) if (faces[k].kind == 1) gl.t.push_back({faces[k].p[0], faces[k].p[1], faces[k].p[2], (u32)k});
      gl.build();
      const vec3 fw = normalize(to - eye), rt = normalize(cross(fw, {0, 1, 0})), up = cross(rt, fw);
      const float hh = std::tan(fov * PI / 360);
      const vec3 sun = normalize(vec3(-0.55f, 0.72f, 0.46f)), sunC(3.3f, 3.0f, 2.6f);
      auto sky = [](vec3 r) { const float u = r.y; const vec3 hi(0.34f, 0.47f, 0.70f), mid(0.68f, 0.70f, 0.72f), lo(0.20f, 0.17f, 0.13f); return u > 0 ? mix(mid, hi, sat(u * 1.6f)) : mix(mid * 0.55f, lo, sat(-u * 6)); };
      auto dome = [](vec3 r) { const vec3 hi(0.42f, 0.53f, 0.72f), lo(0.24f, 0.21f, 0.17f); return mix(lo, hi, smooth(-1.0f, 1.0f, r.y)); };
      std::vector<u8> img((size_t)W * H * 3);
      const int R = S >= 4 ? 2 : 1;
      jobs().each(H, [&](int y) {
        for (int x = 0; x < W; x++) {
          vec3 sum;
          for (int s = 0; s < R * R; s++) {
            const float sx = (x + (0.5f + s % R) / R) / W * 2 - 1, sy = 1 - (y + (0.5f + s / R) / R) / H * 2;
            const vec3 d = normalize(fw + rt * (sx * hh * W / H) + up * (sy * hh));
            Hit h, g;
            const bool hit = b.ray(eye, d, 200, h);
            vec3 through(1.0f), add;
            if (gl.t.size() && gl.ray(eye, d, hit ? h.t : 200, g)) {
              const Face& q = faces[gl.t[g.tri].id]; vec3 n_ = normalize(q.n[0] * (1 - g.u - g.v) + q.n[1] * g.u + q.n[2] * g.v); if (dot(n_, d) > 0) n_ = -n_;
              const float f = 0.04f + 0.96f * std::pow(1 - sat(-dot(n_, d)), 5.0f); add = sky(reflectOff(d, n_)) * f * 0.8f; through = vec3(0.62f, 0.68f, 0.66f) * (1 - f);
            }
            if (!hit) { sum += add + sky(d) * through * 0.9f; continue; }
            const Face& q = faces[b.t[h.tri].id];
            const float u = h.u, v = h.v, ww = 1 - u - v;
            const vec3 p = eye + d * h.t, V = -d;
            vec3 ng = normalize(q.n[0] * ww + q.n[1] * u + q.n[2] * v);
            if (dot(ng, V) < -0.2f) ng = -ng;
            vec3 nn = ng, alb(0.35f), em;
            float rough = 0.85f, metal = 0, ao = 1;
            if (q.kind == 0) {
              const Sheet t = at(q.uv[0] * ww + q.uv[1] * u + q.uv[2] * v);
              alb = bare ? vec3(0.42f) : t.c * mix(vec3(1.0f), livery(c.kind, team, t.pat) * 2, t.coat); rough = bare ? 0.7f : t.rough; metal = bare ? 0 : t.metal; ao = t.ao;
              const vec3 e1 = q.p[1] - q.p[0], e2 = q.p[2] - q.p[0];
              const vec2 a1 = q.uv[1] - q.uv[0], a2 = q.uv[2] - q.uv[0];
              const float det = cross(a1, a2);
              if (std::fabs(det) > 1e-14f && !bare && !getenv("NOBUMP")) {
                vec3 T = (e1 * a2.y - e2 * a1.y) / det, B = (e2 * a1.x - e1 * a2.x) / det;
                T = normalize(T - ng * dot(T, ng)); B = normalize(B - ng * dot(B, ng));
                nn = normalize(ng * std::max(0.05f, t.n.z) + T * t.n.x + B * t.n.y);
              }
              if (q.glow && lamps > 0) em = vec3(1.0f, 0.92f, 0.75f) * lamps * 6;
            } else if (q.kind == 3) alb = vec3(0.12f, 0.12f, 0.09f); else { alb = vec3(0.24f, 0.225f, 0.195f) * (1 + 0.22f * fbm3(p * 0.9f, 4) + 0.18f * fbm3(p * 7, 5)); }
            if (dot(nn, V) < 0) nn = normalize(nn - V * dot(nn, V) * 1.02f);
            const vec3 f0 = mix(vec3(0.04f), alb, metal), dif = alb * (1 - metal);
            Hit k;
            const float lit = b.ray(p + ng * 0.002f, sun, 60, k, true) ? 0.0f : 1.0f, nl = sat(dot(nn, sun)), nv = std::max(0.02f, dot(nn, V));
            if (q.kind) { float open = 0; for (int e = 0; e < 6; e++) { vec3 T, B; basisOf(ng, T, B); const float an = e * 1.05f + (x * 7 + y * 13) * 0.6f, r_ = e % 2 ? 0.8f : 0.45f; Hit z; open += b.ray(p + ng * 0.003f, normalize(T * std::cos(an) * r_ + B * std::sin(an) * r_ + ng * std::sqrt(1 - r_ * r_)), 2.5f, z, true) ? 0.0f : 1.0f; } ao = 0.25f + 0.75f * open / 6; }
            vec3 col = dif * (dome(nn) * 0.95f * ao);
            // (the sun: what is thrown everywhere, and its shine)
            const vec3 hv = normalize(sun + V);
            const float al = std::max(0.02f, rough * rough), nh = sat(dot(nn, hv)), dn = nh * nh * (al * al - 1) + 1, D_ = al * al / (PI * dn * dn), kk = (rough + 1) * (rough + 1) / 8, G_ = 1 / ((nv * (1 - kk) + kk) * (nl * (1 - kk) + kk));
            const vec3 F = f0 + (vec3(1.0f) - f0) * std::pow(1 - sat(dot(hv, V)), 5.0f);
            col += (dif / PI + F * (D_ * G_ / 4)) * sunC * (nl * lit);
            const vec3 rf = reflectOff(d, nn);
            const float fr = std::pow(1 - nv, 5.0f) * (1 - rough);
            col += sky(normalize(mix(rf, nn, rough * rough))) * (f0 + (vec3(1.0f) - f0) * fr) * (ao * (1 - 0.45f * rough));
            sum += add + (col + em) * through;
          }
          sum = sum / (float)(R * R) * 0.92f;
          for (int e = 0; e < 3; e++) { const float c_ = sum[e], t = (c_ * (2.51f * c_ + 0.03f)) / (c_ * (2.43f * c_ + 0.59f) + 0.14f), o = t <= 0.0031308f ? t * 12.92f : 1.055f * std::pow(sat(t), 1 / 2.4f) - 0.055f; img[((size_t)y * W + x) * 3 + e] = (u8)std::lround(sat(o) * 255); }
        }
      });
      Writer o;
      const std::string head = "P6\n" + std::to_string(W) + " " + std::to_string(H) + "\n255\n";
      o.raw(head.data(), head.size()); o.raw(img.data(), img.size());
      writeFile((out + "/" + n + ".ppm").c_str(), o.b.data(), o.b.size());
      std::printf("%s: %zu triangles\n", n.c_str(), faces.size());
    }
  }
  return 0;
}

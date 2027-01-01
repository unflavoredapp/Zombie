// Looks at a gun that tools/smith.cpp has made, without the game: every line of a script puts something there or takes a picture.
//   g++ -std=c++20 -O2 -march=native -ffast-math -o smithview tools/smithview.cpp src/base/base.cpp src/world/surfaces.cpp -lpthread       (from native/, and run there)
//   smithview <raw dir> <out dir> <script>
//   gun <key> [lod]     size w h [samples]     bone <n> x y z rx ry rz (metres, degrees: about its pivot)     hide <n>     show
//   hands <hold> <hold> (those holds, with both arms)     move <name> <seconds> (that move of it, as it is then)     straight 0|1 (1: an arm goes on as its hand lies)     hours <h> (what the watch says)     old 1 (bare hands)
//   at x y z pitch yaw roll (where it is: from the eye, for how it looks in the hands; degrees)     plain 1 (no paint: the shape alone)     light <n>
//   eye ex ey ez tx ty tz fov     shot <name>
#include "see.h"
#include "smith.h"
#include "../src/base/files.h"
#include "../src/engine/meshes.h"
#include <cstdio>
#include <cstring>
#include <fstream>
#include <map>
#include <sstream>

Etched etched;
std::vector<HoldDef> holds;
static Bytes px, px2;
static int N = 0, N2 = 0;      // (the gun's sheet, the arms')
struct Sheet { vec3 c; float rough, metal, ao, coat, pat; vec3 n; };
static Sheet at(vec2 uv, bool arm = false) {
  const Bytes& px = arm ? px2 : ::px; const int N = arm ? N2 : ::N;
  const float x = uv.x * N - 0.5f, y = uv.y * N - 0.5f;
  const int ix = (int)std::floor(x), iy = (int)std::floor(y);
  const float a = x - ix, b = y - iy;
  static float LIN[256]; static bool made = false;
  if (!made) { for (int k = 0; k < 256; k++) LIN[k] = toLin(k / 255.0f); made = true; }
  Sheet o{};
  for (int j = 0; j < 2; j++) for (int i = 0; i < 2; i++) {
    const float k = (i ? a : 1 - a) * (j ? b : 1 - b);
    const u8* q = px.data() + 4 + ((size_t)clampv(iy + j, 0, N - 1) * N + clampv(ix + i, 0, N - 1)) * 12;
    o.c += vec3(LIN[q[0]], LIN[q[1]], LIN[q[2]]) * k; o.rough += q[3] / 255.0f * k; o.metal += q[4] / 255.0f * k; o.ao += q[5] / 255.0f * k; o.coat += q[6] / 255.0f * k; o.pat += q[7] / 255.0f * k;
    o.n += vec3(q[8] / 127.5f - 1, q[9] / 127.5f - 1, q[10] / 255.0f) * k;
  }
  return o;
}
struct Face { vec3 p[3], n[3]; vec2 uv[3]; int kind = 0; vec3 c; int stuff = 0; };   // kind: 0 the gun, 1 glass, 2 a hand as the file has it, 3 an arm
struct Clip_ { std::string name; float secs; std::vector<std::pair<float, std::string>> cues; u32 frames; std::vector<float> d; };
struct Held_ { std::string name; i32 side, bone; vec3 p; quat q; vec3 elbow; HandPose pose; mat4 M[25]; };
// what is round it: a pale sky, dark ground, a window to either side
static vec3 round_about(vec3 r, float rough) {
  const float s = 0.05f + rough * 0.9f, u = r.y;
  vec3 c = mix(vec3(0.115f, 0.105f, 0.095f), mix(vec3(0.62f, 0.66f, 0.70f), vec3(0.36f, 0.46f, 0.62f), sat(u)), smooth(-0.10f - s * 0.6f, 0.06f + s * 0.6f, u));
  const float w = smooth(0.55f - s * 0.4f, 0.70f + s * 0.3f, std::fabs(r.x)) * smooth(-0.05f - s * 0.3f, 0.10f + s * 0.2f, r.y) * (1 - smooth(0.55f, 0.75f + s * 0.3f, r.y));
  return c + vec3(1.15f, 1.08f, 0.98f) * (w * (1 - 0.55f * rough));
}
int main(int argc, char** argv) {
  if (argc < 4) return 1;
  const std::string raw = argv[1], out = argv[2];
  std::ifstream in(argv[3]);
  std::string line, key;
  int W = 1280, H = 720, S = 4, lod = 0;
  bool bare = false;
  vec3 eye{0.5f, 0.2f, 0.5f}, to{0, 0, 0};
  float fov = 45;
  mat4 place;
  std::vector<mat4> bone(GB_COUNT);
  std::vector<char> off(GB_COUNT, 0);
  GunPlaces P;
  MeshBank bank; std::vector<i32> ids;
  HandModel hand; hand.load();
  MeshBank armBank; std::vector<i32> armIds; ArmPlaces armAt;
  float hours = 10 + 9 / 60.0f + 36 / 3600.0f;
  vec3 shoulder[2] = {{0.2f, -0.29f, 0.1f}, {-0.12f, -0.31f, -0.06f}};
  { Bytes f, a; if (readFile((raw + "/guns/ARM.mesh").c_str(), f) && readFile((raw + "/guns/ARM.at").c_str(), a) && readFile((raw + "/guns/ARM.dots").c_str(), px2)) { Reader r(f.data(), f.size()); armBank.load(r); r.list(armIds); std::memcpy(&armAt, a.data(), sizeof armAt); std::memcpy(&N2, px2.data(), 4); } }
  bool old = armIds.empty(), straight = true;
  std::vector<Held_> held; std::vector<std::string> on; std::vector<Clip_> clips; std::vector<float> now_;
  while (std::getline(in, line)) {
    std::istringstream l(line);
    std::string w;
    if (!(l >> w) || w[0] == '#') continue;
    if (w == "size") { l >> W >> H; l >> S; }
    else if (w == "gun") {
      l >> key; lod = 0; l >> lod;
      Bytes f, a;
      if (!readFile((raw + "/guns/" + key + ".mesh").c_str(), f) || !readFile((raw + "/guns/" + key + ".dots").c_str(), px) || !readFile((raw + "/guns/" + key + ".at").c_str(), a)) { std::printf("no %s\n", key.c_str()); return 1; }
      std::memcpy(&N, px.data(), 4); std::memcpy(&P, a.data(), sizeof P);
      { Reader q(a.data() + sizeof P, a.size() - sizeof P); held.clear(); on.clear(); for (u32 k = q.get<u32>(); k--;) { Held_ h; h.name = q.str(); h.side = q.get<i32>(); h.bone = q.get<i32>(); h.p = q.get<vec3>(); h.q = q.get<quat>(); h.elbow = q.get<vec3>(); h.pose = q.get<HandPose>(); for (auto& m : h.M) m = q.get<mat4>(); held.push_back(h); }
        clips.clear();
        for (u32 k = q.get<u32>(); k--;) { Clip_ c; c.name = q.str(); c.secs = q.get<float>(); for (u32 e = q.get<u32>(); e--;) { const float t = q.get<float>(); c.cues.push_back({t, q.str()}); } c.frames = q.get<u32>(); q.list(c.d, q.get<u32>()); clips.push_back(c); } now_.clear(); }
      Reader r(f.data(), f.size()); bank = {}; bank.load(r); ids.clear(); r.list(ids);
      bone.assign(GB_COUNT, mat4()); off.assign(GB_COUNT, 0); place = mat4();
    } else if (w == "plain") { int g; l >> g; bare = g; }
    else if (w == "bone") { int b; vec3 p, r; l >> b >> p.x >> p.y >> p.z >> r.x >> r.y >> r.z; const vec3 c = (P.pivot[b] - P.grip) * 0.1f; r = r * (PI / 180); bone[b] = trs(c + p, eulerYXZ(r.x, r.y, r.z)) * translation(-c); }
    else if (w == "move") {
      std::string n; float t; l >> n >> t;
      now_.clear();
      for (auto& c : clips) if (c.name == n) { const size_t per = c.d.size() / c.frames, k = (size_t)clampv((int)std::lround(t * 60), 0, (int)c.frames - 1); now_.assign(c.d.begin() + k * per, c.d.begin() + (k + 1) * per); }
      if (now_.empty()) { std::printf("no move %s\n", n.c_str()); continue; }
      const float* d = now_.data();
      const quat cq = eulerYXZ(P.carryTurn.x * PI / 180, P.carryTurn.y * PI / 180, P.carryTurn.z * PI / 180);
      place = trs(P.carry, cq) * trs({d[0], d[1], d[2]}, {d[3], d[4], d[5], d[6]});
      for (int b = 0; b < GB_COUNT; b++) { const float* e = d + 7 + b * 8; off[b] = e[0] < 0.5f; bone[b] = trs({e[1], e[2], e[3]}, {e[4], e[5], e[6], e[7]}); }
    }
    else if (w == "old") l >> old;
    else if (w == "hours") l >> hours;
    else if (w == "straight") l >> straight;      // the arm goes on as the hand lies (not to where its shoulder is)
    else if (w == "hands") { on.clear(); std::string h; while (l >> h) on.push_back(h); }
    else if (w == "hide") { int b; l >> b; off[b] = 1; } else if (w == "show") off.assign(GB_COUNT, 0);
    else if (w == "at") { vec3 p, r; l >> p.x >> p.y >> p.z >> r.x >> r.y >> r.z; r = r * (PI / 180); place = trs(p, eulerYXZ(r.x, r.y, r.z)); }
    else if (w == "eye") l >> eye.x >> eye.y >> eye.z >> to.x >> to.y >> to.z >> fov;
    else if (w == "shot") {
      std::string n;
      l >> n;
      std::vector<Face> faces;
      for (int g = 0; g < 2; g++) {
        const int m = g ? ids[4 + std::min(lod, 1)] : ids[lod];
        if (m < 0) continue;
        const SMesh& s = bank.list[m];
        for (u32 i = 0; i + 2 < s.indices; i += 3) {
          Face q;
          bool hid = false;
          for (int e = 0; e < 3; e++) {
            const SVert& v = bank.v[s.vert + bank.i[s.index + i + e]];
            const mat4 x = place * bone[v.bone[0]];
            hid |= off[v.bone[0]];
            q.p[e] = point(x, v.pos); q.n[e] = normalize(dirOf(x, {v.n[0] / 127.0f, v.n[1] / 127.0f, v.n[2] / 127.0f})); q.uv[e] = {v.u / 65535.0f, v.v / 65535.0f};
          }
          if (hid) continue;
          q.kind = g;
          faces.push_back(q);
        }
      }
      struct Shown_ { mat4 at; std::array<mat4, 25> M; vec3 p; quat q; vec3 elbow; int side; };
      std::vector<Shown_> show_;
      for (auto& name : on) for (auto& h : held) if (h.name == name) { Shown_ s; for (int k = 0; k < 25; k++) s.M[k] = h.M[k]; const mat4 to = place * (h.bone >= 0 ? bone[h.bone] : mat4()); s.at = to * trs(h.p, h.q, {(float)h.side, 1, 1}); mat3 r3; for (int c = 0; c < 3; c++) r3.c[c] = to.col(c); s.p = point(to, h.p); s.q = toQuat(r3) * h.q; s.elbow = h.elbow; s.side = h.side; show_.push_back(s); }
      if (!now_.empty()) for (int s = 0; s < 2; s++) {
        const float* e = now_.data() + 7 + GB_COUNT * 8 + s * 13;
        Shown_ q; const Held_ &A = held[(size_t)e[0]], &B = held[e[1] < 0 ? (size_t)e[0] : (size_t)e[1]];
        for (int k = 0; k < 25; k++) for (int c = 0; c < 16; c++) q.M[k].m[c] = mixf(A.M[k].m[c], B.M[k].m[c], e[2]);
        q.at = place * trs({e[3], e[4], e[5]}, {e[6], e[7], e[8], e[9]}, {s ? -1.0f : 1.0f, 1, 1});
        { mat3 r3; for (int c = 0; c < 3; c++) r3.c[c] = place.col(c); q.p = point(place, {e[3], e[4], e[5]}); q.q = toQuat(r3) * quat(e[6], e[7], e[8], e[9]); q.elbow = {e[10], e[11], e[12]}; q.side = s ? -1 : 1; }
        show_.push_back(q);
      }
      for (auto& sh : show_) {
        const std::array<mat4, 25>& M = sh.M;
        if (!old) {
          mat4 B[AB_COUNT];
          const vec3 up = rotate(sh.q, {0, 1, 0});
          const vec3 s0 = straight ? sh.p + up * 0.62f + vec3(0, -0.05f, 0) : shoulder[sh.side < 0];
          armBones(s0, sh.p, sh.q, straight ? sh.p + up * 0.3f + vec3(0, -0.2f, 0) : sh.p + sh.elbow, sh.side, M.data(), armAt, hours, B);
          for (int g = 0; g < 4; g++) {
            if (armIds[g] < 0 || (g >= 2 && sh.side > 0)) continue;
            const SMesh& s = armBank.list[armIds[g]];
            std::vector<vec3> p(s.verts), nn(s.verts);
            for (u32 i = 0; i < s.verts; i++) { const SVert& v = armBank.v[s.vert + i]; vec3 o, m; for (int e = 0; e < 4; e++) if (v.weight[e]) { const float k = v.weight[e] / 255.0f; o += point(B[v.bone[e]], v.pos) * k; m += dirOf(B[v.bone[e]], {v.n[0] / 127.0f, v.n[1] / 127.0f, v.n[2] / 127.0f}) * k; } p[i] = o; nn[i] = normalize(m); }
            for (u32 i = 0; i + 2 < s.indices; i += 3) { Face q; q.kind = g & 1 ? 1 : 3; for (int e = 0; e < 3; e++) { const u32 c = armBank.i[s.index + i + e]; const SVert& v = armBank.v[s.vert + c]; q.p[e] = p[c]; q.n[e] = nn[c]; q.uv[e] = {v.u / 65535.0f, v.v / 65535.0f}; q.stuff = v.a; } faces.push_back(q); }
          }
          continue;
        }
        std::vector<vec3> p, nn; skinOf(hand, M, p, &nn);
        const mat4 at_ = sh.at;
        for (size_t i = 0; i + 2 < hand.index.size(); i += 3) {
          Face q; q.kind = 2;
          for (int e = 0; e < 3; e++) { const u32 v = hand.index[i + e]; q.p[e] = point(at_, p[v]); q.n[e] = normalize(dirOf(at_, nn[v])); }
          const u32 v = hand.index[i];
          q.c = hand.digit[v] && hand.along[v].x > 2.35f ? vec3(0.10f, 0.095f, 0.08f) : hand.along[v].y < -0.2f ? vec3(0.085f, 0.070f, 0.050f) : vec3(0.075f, 0.080f, 0.065f);
          faces.push_back(q);
        }
        // (and a sleeve behind it, so that one sees where the arm goes)
        const vec3 a0 = point(at_, {0.004f, 0.020f, 0.0f}), d = normalize(dirOf(at_, {0, 1, 0}));
        vec3 s, u; basisOf(d, s, u);
        for (int i = 0; i < 16; i++) for (int t = 0; t < 2; t++) { Face q; q.kind = 2; q.c = vec3(0.12f, 0.125f, 0.10f); auto P_ = [&](int k, int far_) { const float a = TAU * k / 16; return std::pair{a0 + d * (far_ * 0.20f) + (s * std::cos(a) + u * std::sin(a)) * (0.033f + 0.012f * far_), s * std::cos(a) + u * std::sin(a)}; }; const std::pair<int, int> c_[2][3] = {{{i, 0}, {i + 1, 0}, {i + 1, 1}}, {{i, 0}, {i + 1, 1}, {i, 1}}}; for (int e = 0; e < 3; e++) { auto r_ = P_(c_[t][e].first, c_[t][e].second); q.p[e] = r_.first; q.n[e] = r_.second; } faces.push_back(q); }
      }
      Bvh b, gl;
      for (size_t k = 0; k < faces.size(); k++) (faces[k].kind == 1 ? gl : b).t.push_back({faces[k].p[0], faces[k].p[1], faces[k].p[2], (u32)k});
      b.build(); gl.build();
      const vec3 fw = normalize(to - eye), rt = normalize(cross(fw, {0, 1, 0})), up = cross(rt, fw);
      const float hh = std::tan(fov * PI / 360);
      const vec3 sun = normalize(vec3(-0.42f, 0.80f, 0.42f)), sunC(3.0f, 2.8f, 2.5f);
      std::vector<u8> img((size_t)W * H * 3);
      const int R = S >= 9 ? 3 : S >= 4 ? 2 : 1;
      jobs().each(H, [&](int y) {
        for (int x = 0; x < W; x++) {
          vec3 sum;
          for (int s = 0; s < R * R; s++) {
            const float sx = (x + (0.5f + s % R) / R) / W * 2 - 1, sy = 1 - (y + (0.5f + s / R) / R) / H * 2;
            const vec3 d = normalize(fw + rt * (sx * hh * W / H) + up * (sy * hh));
            Hit h, g;
            const bool hit = b.ray(eye, d, 20, h);
            vec3 through(1.0f), add;
            if (gl.t.size() && gl.ray(eye, d, hit ? h.t : 20, g)) {
              const Face& q = faces[gl.t[g.tri].id]; vec3 n_ = normalize(q.n[0] * (1 - g.u - g.v) + q.n[1] * g.u + q.n[2] * g.v); if (dot(n_, d) > 0) n_ = -n_;
              const float f = 0.04f + 0.96f * std::pow(1 - sat(-dot(n_, d)), 5.0f); add = round_about(reflectOff(d, n_), 0.02f) * f; through = vec3(0.80f, 0.78f, 0.86f) * (1 - f);
            }
            if (!hit) { const float v = 0.5f - 0.5f * sy; sum += add + mix(vec3(0.40f, 0.42f, 0.44f), vec3(0.20f, 0.205f, 0.21f), v) * through; continue; }
            const Face& q = faces[b.t[h.tri].id];
            const float u = h.u, v = h.v, ww = 1 - u - v;
            const vec3 p = eye + d * h.t, V = -d;
            vec3 ng = normalize(q.n[0] * ww + q.n[1] * u + q.n[2] * v);
            if (dot(ng, V) < -0.2f) ng = -ng;
            vec3 nn = ng;
            Sheet t{}; if (q.kind == 2) t.c = q.c, t.rough = 0.82f, t.ao = 1, t.n = {0, 0, 1}; else t = at(q.uv[0] * ww + q.uv[1] * u + q.uv[2] * v, q.kind == 3);
            const vec3 alb = bare ? vec3(0.42f) : t.c;
            const float rough = bare ? 0.6f : t.rough, metal = bare ? 0 : t.metal, ao = t.ao;
            const vec3 e1 = q.p[1] - q.p[0], e2 = q.p[2] - q.p[0];
            const vec2 a1 = q.uv[1] - q.uv[0], a2 = q.uv[2] - q.uv[0];
            const float det = cross(a1, a2);
            if (std::fabs(det) > 1e-14f && !bare && q.kind != 2) {
              vec3 T = (e1 * a2.y - e2 * a1.y) / det, B = (e2 * a1.x - e1 * a2.x) / det;
              T = normalize(T - ng * dot(T, ng)); B = normalize(B - ng * dot(B, ng));
              nn = normalize(ng * std::max(0.05f, t.n.z) + T * t.n.x + B * t.n.y);
            }
            if (dot(nn, V) < 0) nn = normalize(nn - V * dot(nn, V) * 1.02f);
            const vec3 f0 = mix(vec3(0.04f), alb, metal), dif = alb * (1 - metal);
            Hit k;
            const float lit = b.ray(p + ng * 0.0003f, sun, 5, k, true) ? 0.0f : 1.0f, nl = sat(dot(nn, sun)), nv = std::max(0.02f, dot(nn, V));
            vec3 col = dif * (round_about(nn, 1.0f) * 1.05f * ao);
            const vec3 hv = normalize(sun + V);
            const float al = std::max(0.02f, rough * rough), nh = sat(dot(nn, hv)), dn = nh * nh * (al * al - 1) + 1, D_ = al * al / (PI * dn * dn), kk = (rough + 1) * (rough + 1) / 8, G_ = 1 / ((nv * (1 - kk) + kk) * (nl * (1 - kk) + kk));
            const vec3 F = f0 + (vec3(1.0f) - f0) * std::pow(1 - sat(dot(hv, V)), 5.0f);
            col += (dif / PI + F * (D_ * G_ / 4)) * sunC * (nl * lit);
            const float fr = std::pow(1 - nv, 5.0f) * (1 - rough);
            col += round_about(reflectOff(d, nn), rough) * (f0 + (vec3(1.0f) - f0) * fr) * (ao * (1 - 0.35f * rough));
            sum += add + col * through;
          }
          sum = sum / (float)(R * R) * 1.15f;
          for (int e = 0; e < 3; e++) { const float c_ = sum[e], t = (c_ * (2.51f * c_ + 0.03f)) / (c_ * (2.43f * c_ + 0.59f) + 0.14f); img[((size_t)y * W + x) * 3 + e] = (u8)std::lround(sat(toScr(sat(t))) * 255); }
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

#include "armory.h"
#include "../base/log.h"
#include "../match/guns.h"

Armory armory;

int slotNamed(std::string_view s) { return s == "optic" ? 0 : s == "muzzle" ? 1 : s == "grip" ? 2 : s == "mag" ? 3 : 4; }

void HeldClip::at(float u, const float*& a, const float*& b, float& t) const {
  float f = sat(u) * (frames - 1);
  int i = std::min((int)f, std::max(0, frames - 2));
  t = frames > 1 ? f - i : 0;
  a = d + (size_t)i * per();
  b = frames > 1 ? a + per() : a;
}
static vec3 v3(const float* p) { return {p[0], p[1], p[2]}; }
static quat q4(const float* p) { return {p[0], p[1], p[2], p[3]}; }
void HeldClip::root(float u, vec3& p, quat& q) const {
  const float *a, *b;
  float t;
  at(u, a, b, t);
  p = mix(v3(a), v3(b), t); q = nlerp(q4(a + 3), q4(b + 3), t);
}
HeldClip::Part HeldClip::part(float u, int k) const {
  const float *a, *b;
  float t;
  at(u, a, b, t);
  int w = sized ? 11 : 8;
  a += 7 + k * w; b += 7 + k * w;
  Part o;
  o.on = (t < 0.5f ? a[0] : b[0]) > 0.5f;
  if ((a[0] > 0.5f) != (b[0] > 0.5f)) { if (a[0] > 0.5f) b = a; else a = b; }  // (it comes or goes here: nothing in between)
  o.p = mix(v3(a + 1), v3(b + 1), t); o.q = nlerp(q4(a + 4), q4(b + 4), t);
  o.s = sized ? mix(v3(a + 8), v3(b + 8), t) : vec3(1.0f);
  return o;
}
HandAt HeldClip::hand(float u, int side, int* poseB, float* mixed) const {
  const float *a, *b;
  float t;
  at(u, a, b, t);
  int o = per() - 22 + side * 11;
  a += o; b += o;
  int pa, pb;
  std::memcpy(&pa, a, 4); std::memcpy(&pb, b, 4);
  if (pa < 0 && pb >= 0) { a = b; pa = pb; if (t < 0.5f) return {}; }
  if (pb < 0 && pa >= 0) { b = a; pb = pa; if (t >= 0.5f) return {}; }
  HandAt h;
  h.pose = pa;
  h.p = mix(v3(a + 1), v3(b + 1), t); h.q = nlerp(q4(a + 4), q4(b + 4), t); h.elbow = mix(v3(a + 8), v3(b + 8), t);
  if (poseB) *poseB = pb;
  if (mixed) *mixed = t;
  return h;
}

static vec3 vecOf(const Json& j) { return {j[0].f(), j[1].f(), j[2].f()}; }
static void six(const Json& j, float* o) { for (int k = 0; k < 6; k++) o[k] = j[k].f(); }

// ---------------------------------------------------------------- the defibrillator
struct Maker {
  std::vector<SVert> v;
  std::vector<u32> i;
  void corner(vec3 p, vec3 n, vec2 at, vec3 col, u8 mat, u8 glow) {
    SVert s{};
    const float size = GUN_SURFACES[GUN_LOOKS[mat].surface].size;
    s.pos = p;
    n = normalize(n);
    s.n[0] = (i8)std::lround(n.x * 127); s.n[1] = (i8)std::lround(n.y * 127); s.n[2] = (i8)std::lround(n.z * 127);
    s.u = (u16)clampv((at.x / size + 32) * 1024, 0.0f, 65535.0f); s.v = (u16)clampv((at.y / size + 32) * 1024, 0.0f, 65535.0f);
    s.weight[0] = 255;
    s.col[0] = (u8)clampv(col.x * 128, 0.0f, 255.0f); s.col[1] = (u8)clampv(col.y * 128, 0.0f, 255.0f); s.col[2] = (u8)clampv(col.z * 128, 0.0f, 255.0f); s.col[3] = 255;
    s.mat = mat; s.glow = glow;
    v.push_back(s);
  }
  void face(u32 a, u32 b, u32 c) {
    const vec3 n = cross(v[b].pos - v[a].pos, v[c].pos - v[a].pos), w((float)(v[a].n[0] + v[b].n[0] + v[c].n[0]), (float)(v[a].n[1] + v[b].n[1] + v[c].n[1]), (float)(v[a].n[2] + v[b].n[2] + v[c].n[2]));
    if (length2(n) < 1e-16f) return;
    if (dot(n, w) < 0) std::swap(b, c);
    i.push_back(a); i.push_back(b); i.push_back(c);
  }
  // a block with its edges rounded off
  void block(vec3 c, vec3 h, float r, vec3 col, u8 mat, u8 glow = 0) {
    constexpr int M = 3, N = 2 * (M + 1);
    r = std::min(r, minOf(h));
    const vec3 in = h - vec3(r);
    auto of = [](vec3& q, int k) -> float& { return k == 0 ? q.x : k == 1 ? q.y : q.z; };
    for (int ax = 0; ax < 3; ax++) for (int s = -1; s <= 1; s += 2) {
      const int U = (ax + 1) % 3, V = (ax + 2) % 3;
      const u32 at = (u32)v.size();
      for (int a = 0; a < N; a++) for (int b = 0; b < N; b++) {
        const float sa = a <= M ? -1.0f : 1.0f, sb = b <= M ? -1.0f : 1.0f, ta = a <= M ? (float)a / M - 1 : (float)(a - M - 1) / M, tb = b <= M ? (float)b / M - 1 : (float)(b - M - 1) / M;
        vec3 n, q = in;
        of(n, ax) = (float)s; of(n, U) = ta; of(n, V) = tb;
        n = normalize(n);
        of(q, ax) *= (float)s; of(q, U) *= sa; of(q, V) *= sb;
        vec3 p = c + q + n * r;
        corner(p, n, {of(p, U), of(p, V)}, col, mat, glow);
      }
      for (u32 a = 0; a + 1 < N; a++) for (u32 b = 0; b + 1 < N; b++) { const u32 k = at + a * N + b; face(k, k + N, k + N + 1); face(k, k + N + 1, k + 1); }
    }
  }
  void tube(const std::vector<vec3>& l, float r, int n, vec3 col, u8 mat) {
    const u32 at = (u32)v.size();
    vec3 side(1, 0, 0);
    float far = 0;
    for (size_t k = 0; k < l.size(); k++) {
      const vec3 d = normalize(l[std::min(k + 1, l.size() - 1)] - l[k ? k - 1 : 0]);
      side = normalize(side - d * dot(side, d));
      const vec3 up = cross(d, side);
      if (k) far += dist(l[k], l[k - 1]);
      for (int a = 0; a <= n; a++) { const float w = TAU * a / n; const vec3 o = side * std::cos(w) + up * std::sin(w); corner(l[k] + o * r, o, {w * r, far}, col, mat, 0); }
    }
    for (u32 k = 0; k + 1 < l.size(); k++) for (u32 a = 0; a < (u32)n; a++) { const u32 q = at + k * (n + 1) + a; face(q, q + n + 1, q + n + 2); face(q, q + n + 2, q + 1); }
  }
  // turned about an axis from o along d: how far along, how wide there
  void turned(vec3 o, vec3 d, const std::vector<vec2>& l, int n, vec3 col, u8 mat, u8 glow = 0) {
    d = normalize(d);
    const vec3 side = normalize(cross(d, std::fabs(d.x) < 0.8f ? vec3(1, 0, 0) : vec3(0, 1, 0))), up = cross(d, side);
    for (size_t k = 0; k + 1 < l.size(); k++) {
      const vec2 a = l[k], b = l[k + 1];
      const float dl = b.x - a.x, dr = b.y - a.y, s = std::max(1e-6f, std::hypot(dl, dr));
      const u32 at = (u32)v.size();
      for (int q = 0; q <= n; q++) {
        const float w = TAU * q / n;
        const vec3 r = side * std::cos(w) + up * std::sin(w), nn = r * (dl / s) - d * (dr / s);
        corner(o + d * a.x + r * a.y, nn, {w * 0.03f, a.x}, col, mat, glow); corner(o + d * b.x + r * b.y, nn, {w * 0.03f, b.x + a.y - b.y}, col, mat, glow);
      }
      for (u32 q = 0; q < (u32)n; q++) { const u32 e = at + q * 2; face(e, e + 1, e + 3); face(e, e + 3, e + 2); }
    }
  }
  // binoculars: the hand is round the right of the two barrels, the left one beside it, a bridge and its wheel between them
  void spy() {
    const vec3 olive(0.40f, 0.46f, 0.28f), dark(0.75f), glass(0.16f, 0.50f, 0.95f);
    for (int s = 0; s < 2; s++) {
      const float x = -0.068f * s;
      // (from the eye to the front: the cup, the thin part, the prism's housing, the wide end)
      turned({x, 0, 0.092f}, {0, 0, -1}, {{0, 0.0f}, {0, 0.0190f}, {0.016f, 0.0205f}, {0.018f, 0.0150f}, {0.034f, 0.0150f}, {0.040f, 0.0200f}}, 26, dark, GM_POLYMER);
      turned({x, 0, 0.052f}, {0, 0, -1}, {{0, 0.0200f}, {0.092f, 0.0205f}, {0.112f, 0.0290f}}, 26, olive, GM_POLYMER);
      turned({x, 0, -0.060f}, {0, 0, -1}, {{0, 0.0290f}, {0.034f, 0.0310f}, {0.036f, 0.0325f}, {0.050f, 0.0325f}, {0.050f, 0.0270f}, {0.040f, 0.0262f}}, 28, dark, GM_POLYMER);
      turned({x, 0, -0.098f}, {0, 0, -1}, {{0, 0.0265f}, {0.004f, 0.0180f}, {0.006f, 0.0f}}, 26, glass, GM_STEEL, 2);
    }
    block({-0.034f, 0.002f, 0.026f}, {0.020f, 0.0070f, 0.016f}, 0.004f, dark, GM_POLYMER);
    block({-0.034f, 0.002f, -0.044f}, {0.020f, 0.0065f, 0.012f}, 0.004f, dark, GM_POLYMER);
    turned({-0.034f, 0.004f, 0.020f}, {0, 0, -1}, {{0, 0.0f}, {0, 0.0110f}, {0.030f, 0.0110f}, {0.030f, 0.0050f}, {0.060f, 0.0050f}}, 20, dark, GM_POLYMER);
  }
  void grip(float half, float down) {
    turned({0, 0, -half}, {0, 0, 1}, {{0, 0}, {0, 0.0120f}, {half * 2, 0.0120f}, {half * 2, 0}}, 18, vec3(0.8f), GM_POLYMER);
    for (int s = -1; s <= 1; s += 2) block({0, -down / 2, half * s}, {0.007f, down / 2 + 0.008f, 0.006f}, 0.004f, vec3(0.9f), GM_METAL);
  }
  void ammo() {
    const vec3 olive(0.40f, 0.47f, 0.24f), lid(0.34f, 0.40f, 0.20f), yellow(1.45f, 1.05f, 0.12f);
    grip(0.060f, 0.052f);
    block({0, -0.142f, 0}, {0.074f, 0.080f, 0.138f}, 0.008f, olive, GM_PLAIN);
    block({0, -0.060f, 0}, {0.079f, 0.013f, 0.144f}, 0.006f, lid, GM_PLAIN);
    for (int s = -1; s <= 1; s += 2) {
      block({0.0745f * s, -0.140f, 0}, {0.0014f, 0.020f, 0.112f}, 0.001f, yellow, GM_PLAIN);
      for (int k = -1; k <= 1; k++) turned({0.0748f * s, -0.150f, 0.052f * k}, {0, 1, 0}, {{0, 0}, {0, 0.0055f}, {0.016f, 0.0055f}, {0.024f, 0.0018f}, {0.024f, 0}}, 12, vec3(0.25f, 0.22f, 0.10f), GM_PLAIN);
      block({0.050f * s, -0.142f, 0.1385f}, {0.006f, 0.070f, 0.003f}, 0.002f, lid, GM_PLAIN); block({0.050f * s, -0.142f, -0.1385f}, {0.006f, 0.070f, 0.003f}, 0.002f, lid, GM_PLAIN);
    }
    // (its clasp)
    block({0, -0.082f, 0.142f}, {0.016f, 0.030f, 0.005f}, 0.003f, vec3(1.0f), GM_STEEL);
  }
  void armor() {
    const vec3 steel(0.62f, 0.72f, 0.86f), tan(0.86f, 0.66f, 0.38f);
    grip(0.056f, 0.050f);
    for (int k = -1; k <= 1; k++) {
      const float x = 0.034f * k;
      block({x, -0.196f, 0}, {0.0125f, 0.122f, 0.108f}, 0.010f, steel, GM_PLAIN);
      block({x, -0.062f, 0}, {0.0120f, 0.022f, 0.074f}, 0.010f, steel, GM_PLAIN);
    }
    for (int s = -1; s <= 1; s += 2) block({0, -0.190f, 0.062f * s}, {0.0520f, 0.140f, 0.0130f}, 0.008f, tan, GM_PLAIN);
    block({0, -0.052f, 0}, {0.050f, 0.007f, 0.066f}, 0.005f, tan, GM_PLAIN);
    // (a shield on the outer two)
    for (int s = -1; s <= 1; s += 2) { block({0.0475f * s, -0.180f, 0}, {0.0014f, 0.030f, 0.026f}, 0.001f, vec3(1.7f), GM_PLAIN); block({0.0475f * s, -0.212f, 0}, {0.0014f, 0.014f, 0.015f}, 0.001f, vec3(1.7f), GM_PLAIN); }
  }
  void paddle() {
    const vec3 orange(1.28f, 0.52f, 0.05f), dark(1.0f);
    block({0, -0.066f, 0}, {0.050f, 0.014f, 0.068f}, 0.010f, orange, GM_PLAIN);
    block({0, -0.0795f, 0}, {0.047f, 0.004f, 0.065f}, 0.003f, dark, GM_POLYMER);
    block({0, -0.0855f, 0}, {0.041f, 0.0035f, 0.058f}, 0.0025f, vec3(1.6f), GM_STEEL);
    for (int s = -1; s <= 1; s += 2) {
      block({0, -0.028f, 0.057f * s}, {0.013f, 0.031f, 0.009f}, 0.007f, orange, GM_PLAIN);
      block({0, 0, 0.057f * s}, {0.0165f, 0.0145f, 0.0095f}, 0.007f, orange, GM_PLAIN);
      // (a dark strip along each side, its lamps on it)
      block({0.0425f * s, -0.0522f, -0.001f}, {0.0048f, 0.0012f, 0.049f}, 0.001f, vec3(0.6f), GM_POLYMER);
    }
    tube({{0, 0, -0.056f}, {0, 0, -0.02f}, {0, 0, 0.02f}, {0, 0, 0.056f}}, 0.015f, 20, dark, GM_POLYMER);
    block({0, 0.0145f, -0.057f}, {0.0072f, 0.0032f, 0.0062f}, 0.0025f, {1.5f, 0.12f, 0.08f}, GM_PLAIN, 5);
  }
};
void Armory::paddles(MeshBank& bank) {
  { Maker m; m.paddle(); zap.body = bank.add(m.v, m.i); }
  {
    Maker m;
    std::vector<vec3> l;
    // (out at the heel of it and away down his arm)
    const vec3 A(0, -0.062f, 0.060f), B(0, -0.066f, 0.150f), C(0, 0.02f, 0.21f), D(0, 0.16f, 0.27f);
    for (int k = 0; k <= 14; k++) { const float t = k / 14.0f, s = 1 - t; l.push_back(A * (s * s * s) + B * (3 * s * s * t) + C * (3 * s * t * t) + D * (t * t * t)); }
    m.tube(l, 0.0046f, 10, vec3(1.0f), GM_POLYMER);
    m.block(A + vec3(0, 0, 0.010f), {0.008f, 0.008f, 0.010f}, 0.004f, vec3(1.0f), GM_POLYMER);
    zap.cable = bank.add(m.v, m.i);
  }
  for (int k = 0; k < 4; k++) { Maker m; for (int s = -1; s <= 1; s += 2) m.block({0.0425f * s, -0.0506f, 0.036f - 0.025f * k}, {0.0032f, 0.0012f, 0.0085f}, 0.001f, vec3(1.0f), GM_PLAIN, 60); zap.led[k] = bank.add(m.v, m.i); }
  // both of them side by side, for its picture
  Maker one, both;
  one.paddle();
  for (int s = -1; s <= 1; s += 2) {
    const quat q = axisAngle({1, 0, 0}, 0.30f * s);
    const u32 at_ = (u32)both.v.size();
    for (SVert c : one.v) {
      const vec3 n = rotate(q, vec3(c.n[0], c.n[1], c.n[2]));
      c.pos = rotate(q, c.pos) + vec3(0, 0, 0.082f * s);
      c.n[0] = (i8)n.x; c.n[1] = (i8)n.y; c.n[2] = (i8)n.z;
      both.v.push_back(c);
    }
    for (u32 k : one.i) both.i.push_back(at_ + k);
  }
  Held h;
  h.id = guns.zap; h.key = "DEFIBRILLATOR"; h.name = "Defibrillator"; h.kind = HK_OTHER;
  h.whole.push_back(bank.add(both.v, both.i));
  h.box = bank.list[h.whole[0]].box;
  const float hip[6] = {0, -0.17f, -0.40f, 0, 0, 0}, run[6] = {0, -0.07f, 0.03f, -0.30f, 0, 0};
  for (int k = 0; k < 6; k++) h.hip[k] = hip[k], h.sprint[k] = run[k];
  h.reach = 0.55f;
  if (const Held* b = held(idOf("BAT"))) if (const HeldClip* c = b->clip("idle")) zap.pose = c->hand(0, 0).pose;
  zap.inFist = trs({0, -0.030f, 0.015f}, axisAngle({1, 0, 0}, 1.30f));
  at[h.id] = (int)list.size();
  list.push_back(h);
}

void Armory::tools(MeshBank& bank) {
  laysQ = eulerYXZ(0.34f, 0.30f, 0.05f); spyQ = eulerYXZ(0.16f, 0.0f, 0.0f);
  auto add = [&](int id, const char* key, void (Maker::*how)()) {
    Maker m;
    (m.*how)();
    Held h;
    h.id = id; h.key = key; h.name = guns.made(id); h.kind = HK_OTHER;
    h.whole.push_back(bank.add(m.v, m.i));
    h.box = bank.list[h.whole[0]].box;
    const float hip[6] = {0, -0.17f, -0.40f, 0, 0, 0}, run[6] = {0, -0.07f, 0.03f, -0.30f, 0, 0};
    for (int k = 0; k < 6; k++) h.hip[k] = hip[k], h.sprint[k] = run[k];
    h.reach = 0.55f;
    if (id == guns.spy) h.scope = true, h.adsZ = -0.16f, h.adsFov = 40, h.sight = spyP + vec3(-0.034f, 0, 0.09f);
    at[id] = (int)list.size();
    list.push_back(h);
  };
  add(guns.ammobox, "AMMOBOX", &Maker::ammo); add(guns.plates, "PLATES", &Maker::armor); add(guns.spy, "BINOCULARS", &Maker::spy);
}

void Gear::device(std::vector<Part>& out, const mat4& at, float in, float safe) const {
  out.push_back({clacker, at});
  out.push_back({lever, at * trs(pivot, axisAngle({0, 0, 1}, mixf(rest, shut, in)))});
  out.push_back({bail, at * trs(bailAt, axisAngle({0, 0, 1}, 1.95f * safe) * axisAngle({0, 1, 0}, mixf(0.45f, 1.25f, safe)))});
}
// 'OGKB', the meshes, their names, places on them, how hands are bent round them (tools/kit.cpp)
bool Armory::loadKit(Blob b, MeshBank& bank) {
  Reader r = b.reader();
  if (r.get<u32>() != 0x424b474f) { logf("armory: no kit"); return false; }
  bank.load(r);
  std::unordered_map<std::string, int> mesh;
  std::unordered_map<std::string, vec3> place;
  for (u32 n = r.get<u32>(); n-- && !r.bad;) { std::string s = r.str(); mesh[s] = r.get<i32>(); }
  for (u32 n = r.get<u32>(); n-- && !r.bad;) { std::string s = r.str(); place[s] = r.get<vec3>(); }
  for (u32 n = r.get<u32>(); n-- && !r.bad;) {
    const std::string s = r.str();
    Gear::Hold h;
    h.side = r.get<float>(); h.p = r.get<vec3>(); h.q = r.get<quat>(); h.p2 = r.get<vec3>();
    for (int* k : {&h.pose, &h.other}) {
      *k = (int)poses.size();
      poses.push_back({});
      for (auto& m : poses.back()) for (int c = 0; c < 4; c++) { const vec3 v = r.get<vec3>(); m.m[c * 4] = v.x; m.m[c * 4 + 1] = v.y; m.m[c * 4 + 2] = v.z; m.m[c * 4 + 3] = c == 3; }
    }
    if (s == "squeeze") gear.squeeze = h; else if (s == "carry") gear.carry = h; else if (s == "stick") gear.stick = h; else if (s == "bottle") gear.bottle = h;
  }
  if (r.bad) { logf("armory: the kit is cut short"); return false; }
  auto of = [&](const char* n) { auto it = mesh.find(n); return it == mesh.end() ? -1 : it->second; };
  gear.pack[0] = of("pack"); gear.pack[1] = of("pack1"); gear.pack[2] = of("pack2"); gear.lamp = of("lamp"); gear.clacker = of("clacker"); gear.lever = of("lever"); gear.bail = of("bail");
  gear.flare = of("flare"); gear.flarecap = of("flarecap"); gear.ember = of("ember"); gear.mouth = place["mouth"]; gear.torch = of("torch"); gear.flame = place["flame"]; gear.flameWay = place["flameWay"];
  gear.pivot = place["pivot"]; gear.bailAt = place["bail"]; gear.half = place["pack"]; gear.rest = place["lever"].x; gear.shut = place["lever"].y;
  Held h;
  h.id = guns.c4; h.bank = 3; h.key = "C4"; h.name = guns.made(h.id); h.kind = HK_OTHER; h.whole.push_back(gear.pack[0]);
  h.box = bank.list[gear.pack[0]].box;
  const float run[6] = {0, -0.055f, 0.03f, -0.22f, 0, 0};
  for (int k = 0; k < 6; k++) h.sprint[k] = run[k];
  h.reach = 0.55f;
  at[h.id] = (int)list.size();
  list.push_back(h);
  h.id = guns.insert; h.key = "INSERT"; h.name = guns.made(h.id); h.whole = {gear.flare, gear.flarecap};
  h.box = bank.list[gear.flarecap].box;
  at[h.id] = (int)list.size();
  list.push_back(h);
  h.id = guns.torch; h.key = "BLOWTORCH"; h.name = guns.made(h.id); h.whole = {gear.torch};
  h.box = bank.list[gear.torch].box;
  at[h.id] = (int)list.size();
  list.push_back(h);
  return true;
}

bool Armory::load(Blob b, MeshBank& bank) {
  Reader r = b.reader();
  const u8* head = r.take(4);
  if (!head || std::memcmp(head, "OGA2", 4)) { logf("armory: no weapons"); return false; }
  u32 nj = r.get<u32>();
  const u8* t = r.take(nj);
  if (!t) return false;
  info = Json::parse(std::string_view((const char*)t, nj));
  r.align(4, b.p);
  bank.load(r);
  u32 n = r.get<u32>();
  list.resize(n);
  for (u32 k = 0; k < n; k++) {
    Held& h = list[k];
    h.key = r.str(); h.id = (int)r.get<u32>();
    at[h.id] = (int)k;
    u32 np = r.get<u32>();
    for (u32 p = 0; p < np; p++) {
      HeldPart q;
      q.name = r.str(); q.base = r.get<vec3>(); q.mesh = r.get<i32>();
      q.loose = q.name == "shell" || q.name == "round" || q.name == "case" || q.name == "loader";
      if (!q.loose && q.name != "arrow") { Box3 x = bank.list[q.mesh].box; if (!x.empty()) { x.lo += q.base; x.hi += q.base; h.box.add(x); } }
      h.parts.push_back(q);
    }
    u32 nw = r.get<u32>();
    for (u32 p = 0; p < nw; p++) h.whole.push_back(r.get<i32>());
  }
  for (auto& h : list) if (h.whole.size() == 1) { h.less[0] = lessOf(bank, h.whole[0], 0.016f); h.less[1] = lessOf(bank, h.whole[0], 0.045f); }
  for (int& k : bomb.key) k = -1;
  for (int& k : bomb.letter) k = -1;
  n = r.get<u32>();
  for (u32 k = 0; k < n; k++) {
    std::string name = r.str();
    u32 m = r.get<u32>();
    for (u32 p = 0; p < m; p++) { bool clear = r.get<u8>(); int mesh = r.get<i32>(); if (k < 2) shots[k].meshes.push_back({mesh, clear}); else if (name == "CLAYMORE_SET") stood.push_back(mesh);
      else if (name == "C4_BODY") bomb.body.push_back(mesh);
      else if (name == "C4_LCD") bomb.lcd = mesh;
      else if (name == "C4_LAMP") bomb.lamp = mesh;
      else if (name.rfind("C4_K", 0) == 0) bomb.key[clampv(atoi(name.c_str() + 4), 0, 11)] = mesh;
      else if (name.rfind("C4_L", 0) == 0 && name.size() == 5) bomb.letter[name[4] & 127] = mesh; }
  }
  for (int k = 0; k < 2; k++) { upper[k] = r.get<i32>(); fore[k] = r.get<i32>(); }
  hand = r.get<i32>();
  n = r.get<u32>();
  poses.resize(n);
  for (auto& p : poses) for (auto& m : p) { for (int c = 0; c < 4; c++) { vec3 v = r.get<vec3>(); m.m[c * 4] = v.x; m.m[c * 4 + 1] = v.y; m.m[c * 4 + 2] = v.z; m.m[c * 4 + 3] = c == 3; } }
  // ---- how they move (first how much of it there is: their numbers are kept in one piece)
  n = r.get<u32>();
  struct Row { int item; std::string name; HeldClip c; size_t at; };
  std::vector<Row> rows(n);
  for (auto& q : rows) {
    q.item = r.get<i32>(); q.name = r.str(); q.c.secs = r.get<float>(); q.c.frames = (int)r.get<u32>(); q.c.parts = (int)r.get<u32>(); q.c.sized = r.get<u8>();
    r.get<u8>(); r.get<u16>();
    size_t w = (size_t)q.c.frames * q.c.per();
    q.at = moves.size();
    const u8* p = r.take(w * 4);
    if (!p) return false;
    moves.resize(q.at + w);
    std::memcpy(&moves[q.at], p, w * 4);
  }
  for (auto& q : rows) {
    q.c.d = &moves[q.at];
    if (q.item >= 0) { auto it = at.find(q.item); if (it != at.end()) list[it->second].clips[q.name] = q.c; }
    else { int k = q.name[0] == 'S'; (q.name.find("_use") != std::string::npos ? shots[k].use : shots[k].hold) = q.c; }
  }
  // ---- what goes on them
  n = r.get<u32>();
  for (u32 k = 0; k < n; k++) {
    int id = (int)r.get<u32>();
    Held& h = list[at[id]];
    h.dot = r.get<float>() > 0.5f; h.dotY = r.get<float>(); h.dotZ = r.get<float>(); h.dotView = r.get<float>();
    u32 nc = r.get<u32>();
    for (u32 c = 0; c < nc; c++) { int p = h.partOf(r.str()); int m = r.get<i32>(); if (p >= 0) h.parts[p].cut = m; }
    u32 no = r.get<u32>();
    for (u32 o = 0; o < no; o++) {
      Fitting f;
      f.slot = (u8)slotNamed(r.str()); f.k = (u8)r.get<u32>(); f.part = h.partOf(r.str());
      u32 nm = r.get<u32>();
      for (u32 m = 0; m < nm; m++) { FitPiece p; p.kind = r.get<u8>(); p.mesh = r.get<i32>(); f.pieces.push_back(p); }
      h.fits.push_back(f);
    }
  }
  n = r.get<u32>();
  for (u32 k = 0; k < n; k++) {
    Shown s;
    s.slot = (u8)slotNamed(r.str()); s.k = (u8)r.get<u32>();
    u32 nm = r.get<u32>();
    for (u32 m = 0; m < nm; m++) { FitPiece p; p.kind = r.get<u8>(); p.mesh = r.get<i32>(); s.pieces.push_back(p); }
    shown.push_back(s);
  }
  if (r.bad) { logf("armory: the weapons are cut short"); return false; }
  if (const Json& c = info["c4"]) {
    for (int k = 0; k < 12; k++) bomb.keyAt[k] = vecOf(c["keys"][k]);
    bomb.line = {c["line"]["x"].f(), c["line"]["y"].f(), c["line"]["z"].f()}; bomb.pitch = c["line"]["pitch"].f(0.0126f);
    auto hand_ = [&](const Json& j) { Bombpack::Hand h; h.pose = j["pose"].i(-1); const Json& q = j["q"]; h.q = quat(q[0].f(), q[1].f(), q[2].f(), q[3].f()); if (j["tip"]) h.tip = vecOf(j["tip"]); if (j["p"]) h.p = vecOf(j["p"]); return h; };
    bomb.point = hand_(c["point"]); bomb.press = hand_(c["press"]); bomb.left = hand_(c["left"]); bomb.flat = c["flat"]["pose"].i(-1);
  }
  for (auto& w : info["weapons"].list()) {
    auto it = at.find(w["id"].i());
    if (it == at.end()) continue;
    Held& h = list[it->second];
    const Json& c = w["cfg"];
    const std::string& kd = c["kind"].str();
    h.kind = c["fists"] ? HK_FISTS : kd == "rifle" ? HK_RIFLE : kd == "shotgun" ? HK_SHOTGUN : kd == "pistol" ? HK_PISTOL : kd == "melee" ? HK_MELEE : kd == "throw" ? HK_THROW : HK_OTHER;
    six(c["hip"], h.hip); six(c["sprint"], h.sprint);
    h.adsZ = c["adsZ"].f(-0.2f); h.adsPitch = c["adsPitch"].f(); h.adsFov = c["adsFov"].f();
    h.kickZ = c["recoil"]["z"].f(); h.kickX = c["recoil"]["rx"].f(); h.kickY = c["recoil"]["ry"].f();
    h.muzzle = vecOf(w["muzzle"]); h.sight = vecOf(w["sight"]); h.leftHand = vecOf(w["leftHand"]); h.magAt = vecOf(w["magAt"]);
    h.hasEject = w["eject"].kind == Json::LIST; h.eject = vecOf(w["eject"]);
    h.bolt = (bool)c["bolt"]; h.scope = (bool)c["scope"]; h.single = (bool)c["single"]; h.crossbow = (bool)c["crossbow"]; h.rpg = (bool)c["rpg"]; h.slideLock = (bool)c["slideLock"]; h.set = (bool)c["set"];
    h.chargeFire = !(c["chargeFire"].kind == Json::BOOL && c["chargeFire"].n == 0);
    h.flash = c["flash"].str(); h.casing = c["casing"].str();
    h.reloadEach = (bool)info["stats"][std::to_string(h.id)]["reloadEach"];
    const Json& nm = info["names"][std::to_string(h.id)];
    h.name = nm.kind == Json::STR ? nm.str() : h.key;
    h.reach = h.box.empty() ? 0.4f : -(h.box.lo.z + h.hip[2]);
  }
  paddles(bank); tools(bank);
  logf("armory: %zu things to hold, %zu meshes, %.1f MB of moves", list.size(), bank.list.size(), moves.size() * 4 / 1e6);
  return true;
}

// A map from straight above, as if its roofs were lifted off: what the corner of the screen, the big map and the deploy window show.
//   plan <cooked dir> <map> <out.rgba> <list.txt line out> [dots]
#include "../src/phys/phys.h"
#include "../src/base/log.h"
#include "../src/base/jobs.h"
#include "../src/world/plants.h"
#include <cstdio>
// ---- open country: the lie of the land in light and shade, woods, water, roads, and every house from above
static void country(const MapData& m, const PhysWorld& W, const std::vector<vec3>& tint, int N, float half, float hx, float hz, std::vector<u8>& px) {
  auto at = [&](int i) { return ((i + 0.5f) / N * 2 - 1) * half; };
  std::vector<vec3> col((size_t)N * N);
  std::vector<float> high((size_t)N * N, 0.0f), wood((size_t)N * N, 0.0f);
  const float dot_ = 2 * half / N;
  // (where trees stand, how thick: their crowns, soft)
  auto crown = [&](float x, float z, float r, float much) {
    int x0 = std::max(0, (int)((x - r + half) / dot_)), x1 = std::min(N - 1, (int)((x + r + half) / dot_)), y0 = std::max(0, (int)((z - r + half) / dot_)), y1 = std::min(N - 1, (int)((z + r + half) / dot_));
    for (int j = y0; j <= y1; j++) for (int i = x0; i <= x1; i++) { float d = std::hypot(at(i) - x, at(j) - z) / r; if (d < 1) { float& o = wood[(size_t)j * N + i]; o = std::max(o, much * (1 - d * d * 0.55f) * (at(i) + at(j) < x + z ? 1.0f : 0.72f)); } }
  };
  for (size_t k = 0; k + 5 < m.trees.size(); k += 6) if (m.trees[k + 5] < 3) crown(m.trees[k], m.trees[k + 2], std::max(1.7f, plants::sizeOf((int)m.trees[k + 5]).y * m.trees[k + 3] * 0.9f), 1);
  for (size_t k = 0; k + 5 < m.bushes.size(); k += 6) crown(m.bushes[k], m.bushes[k + 2], 1.1f, 0.55f);
  const vec3 sun = normalize(vec3(-0.55f, 0.72f, -0.5f));
  jobs().each(N, [&](int y) {
    for (int x = 0; x < N; x++) {
      const float wx = at(x), wz = at(y);
      const size_t k = (size_t)y * N + x;
      if (std::fabs(wx) > hx || std::fabs(wz) > hz) { col[k] = vec3(0.012f, 0.017f, 0.021f); continue; }
      const float g = m.groundAt(wx, wz);
      const vec3 n = normalize(vec3(m.groundAt(wx - 1.5f, wz) - m.groundAt(wx + 1.5f, wz), 3, m.groundAt(wx, wz - 1.5f) - m.groundAt(wx, wz + 1.5f)));
      const int i = clampv((int)std::lround((wx + m.gridHalf) / m.gridStep), 0, (int)m.gridN - 1), j = clampv((int)std::lround((wz + m.gridHalf) / m.gridStep), 0, (int)m.gridN - 1);
      const u32 a = m.cover[0][(size_t)j * m.gridN + i], b = m.cover[1][(size_t)j * m.gridN + i];
      auto C = [](u32 v, int s) { return (v >> s & 255) / 255.0f; };
      vec3 q{0.115f, 0.135f, 0.075f};
      q = mix(q, vec3(0.16f, 0.125f, 0.085f), C(a, 0)); q = mix(q, vec3(0.075f, 0.09f, 0.055f), C(a, 24)); q = mix(q, vec3(0.27f, 0.235f, 0.12f), C(b, 24)); q = mix(q, vec3(0.13f, 0.10f, 0.075f), C(b, 16)); q = mix(q, vec3(0.24f, 0.235f, 0.22f), C(a, 8)); q = mix(q, vec3(0.27f, 0.26f, 0.235f), C(a, 16));
      const float road = sat(((float)(b & 255) - 128) / 16 / dot_ + 0.5f);
      if (road > 0) q = mix(q, (b >> 8 & 255) < 50 ? vec3(0.40f, 0.41f, 0.42f) : (b >> 8 & 255) < 150 ? vec3(0.36f, 0.33f, 0.27f) : vec3(0.27f, 0.215f, 0.15f), road);
      const float lit = sat(dot(n, sun)) / sun.y;
      q = q * clampv(0.25f + 0.80f * lit, 0.2f, 1.5f) * (1 - 0.62f * wood[k]);
      if (wood[k] > 0) q = q + vec3(0.012f, 0.026f, 0.012f) * wood[k];
      const float top = m.waterTop(wx, wz);
      high[k] = g;
      if (top > g) { const float d = top - g; q = mix(vec3(0.13f, 0.20f, 0.23f), vec3(0.030f, 0.085f, 0.125f), sat(d / 2.4f)); high[k] = top; }
      // (what stands on it, from above)
      RayHit h;
      const vec3 o{wx, g + 95, wz};
      if (W.ray(o, {0, -1, 0}, 110, h, COL_NOBULLET) && !h.ground && 95 - h.t > 0.45f && o.y - h.t > top) {
        const float up = 95 - h.t;
        vec3 r = h.mat < (int)tint.size() ? tint[h.mat] : vec3(0.4f);
        r = mix(r, vec3(luma(r)), 0.35f) * clampv(0.45f + 0.75f * sat(dot(h.n, sun)) / sun.y, 0.3f, 1.4f);
        q = up > 1.7f ? mix(r * 1.5f, vec3(0.52f, 0.53f, 0.53f), 0.35f) : mix(q, r * 1.4f, 0.8f);
        high[k] = o.y - h.t;
      }
      col[k] = q;
    }
  }, 4);
  px.resize((size_t)N * N * 4);
  jobs().each(N, [&](int y) {
    for (int x = 0; x < N; x++) {
      const size_t k = (size_t)y * N + x;
      vec3 q = col[k];
      const bool out = std::fabs(at(x)) > hx || std::fabs(at(y)) > hz;
      if (!out) {
        // a dark line round whatever stands up; its shadow to the south-east; and every ten metres of height a thin one
        float step = 0;
        for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { const int X = clampv(x + i, 0, N - 1), Y = clampv(y + j, 0, N - 1); step = std::max(step, high[(size_t)Y * N + X] - high[k]); }
        if (step > 1.9f) q = q * 0.38f;
        for (int s = 1; s <= 5; s++) { const int X = x - s, Y = y - s; if (X >= 0 && Y >= 0 && high[(size_t)Y * N + X] - high[k] > s * dot_ * 1.3f + 1.4f) { q = q * 0.62f; break; } }
        const float g = m.groundAt(at(x), at(y)), g2 = m.groundAt(at(x) + dot_, at(y)), g3 = m.groundAt(at(x), at(y) + dot_);
        if (m.waterTop(at(x), at(y)) < g && (std::floor(g / 10) != std::floor(g2 / 10) || std::floor(g / 10) != std::floor(g3 / 10))) q = q * 1.32f + vec3(0.012f);
      }
      u8* o = &px[k * 4];
      for (int c = 0; c < 3; c++) o[c] = (u8)std::lround(std::pow(sat(mixf(luma(q), q[c], 0.85f) * (out ? 1.0f : 1.30f)), 1 / 2.2f) * 255);
      o[3] = 255;
    }
  }, 4);
}
int main(int argc, char** argv) {
  if (argc < 4) return 1;
  std::string dir = argv[1], id = argv[2];
  int N = argc > 4 ? atoi(argv[4]) : 1024;
  Bytes b, c, t;
  readFile((dir + "/models.bin").c_str(), b); readFile((dir + "/" + id + ".map").c_str(), c); readFile((dir + "/colours.bin").c_str(), t);
  std::vector<Model> models;
  loadModels(Reader(b.data(), b.size()), models);
  static MapData m;
  if (!m.load(Reader(c.data(), c.size()))) return 2;
  static PhysWorld W;
  W.build(m, models);
  std::vector<vec3> tint;
  Reader(t.data(), t.size()).list(tint);
  const Json& A = m.meta["arena"];
  float hx = A["hx"].f(60), hz = A["hz"].f(60), L = A["level"].f(3), half = std::max(hx, hz) + 6, cut = L + 2.35f;
  if (m.country()) {
    std::vector<u8> px;
    country(m, W, tint, N, half, hx, hz, px);
    writeFile(argv[3], px.data(), px.size());
    std::printf("%s %d dots, %.1f m across\n", id.c_str(), N, 2 * half);
    return 0;
  }
  std::vector<vec3> col((size_t)N * N);
  std::vector<float> high((size_t)N * N);
  auto at = [&](int i) { return ((i + 0.5f) / N * 2 - 1) * half; };
  auto matCol = [&](int k) { const MatDef& d = matDefs()[k]; vec3 q = k < (int)tint.size() ? tint[k] : vec3(0.3f); (void)d; return q; };
  // what lies flat on the floor and is only to be looked at: tiles, carpets, a lawn, lines
  std::vector<int> laid((size_t)N * N, -1);
  std::vector<float> laidY((size_t)N * N, -1e9f);
  for (auto& q : m.parts) {
    float up = rotate(q.rot, {0, 1, 0}).y, top = q.pos.y + q.half.y;
    if ((q.flags & (PF_SOLID | PF_GLASS)) || up < 0.99f || (q.shape != BOX && q.shape != CYL) || top < L - 0.1f || top > L + 0.12f || std::min(q.half.x, q.half.z) < 0.06f) continue;
    float r = std::sqrt(q.half.x * q.half.x + q.half.z * q.half.z);
    int x0 = clampv((int)((q.pos.x - r + half) / (2 * half) * N), 0, N - 1), x1 = clampv((int)((q.pos.x + r + half) / (2 * half) * N) + 1, 0, N - 1), y0 = clampv((int)((q.pos.z - r + half) / (2 * half) * N), 0, N - 1), y1 = clampv((int)((q.pos.z + r + half) / (2 * half) * N) + 1, 0, N - 1);
    quat back = conj(q.rot);
    for (int y = y0; y <= y1; y++) for (int x = x0; x <= x1; x++) {
      vec3 l = rotate(back, vec3(at(x), q.pos.y, at(y)) - q.pos);
      if (q.shape == CYL ? l.x * l.x + l.z * l.z > q.half.x * q.half.x : std::fabs(l.x) > q.half.x || std::fabs(l.z) > q.half.z) continue;
      size_t k = (size_t)y * N + x;
      if (top >= laidY[k]) laidY[k] = top, laid[k] = q.mat;
    }
  }
  // (one row after another: the world's rays keep their notes in one place)
  for (int y = 0; y < N; y++) {
    for (int x = 0; x < N; x++) {
      vec3 p{at(x), cut, at(y)};
      size_t k = (size_t)y * N + x;
      bool out = std::fabs(p.x) > hx || std::fabs(p.z) > hz;
      if (out) { col[k] = vec3(0.012f, 0.017f, 0.021f); high[k] = L; continue; }
      if (!W.fits(p - vec3(0, 0.12f, 0), 0.03f, 0.1f)) { col[k] = vec3(-1); high[k] = 9; continue; }
      RayHit h;
      bool hit = W.ray(p, {0, -1, 0}, 40, h, COL_NOBULLET);
      if (hit && h.t < 0.05f) { col[k] = vec3(-1); high[k] = 9; continue; }
      float y0 = hit ? cut - h.t : L - 6;
      vec3 q = hit ? matCol(h.mat) : vec3(0.05f, 0.07f, 0.08f);
      if (laid[k] >= 0 && y0 < L + 0.12f && laidY[k] > y0 - 0.002f) q = matCol(laid[k]);
      RayHit u;
      bool roof = W.ray(p, {0, 1, 0}, 30, u, COL_NOBULLET);
      float lit = 1;
      if (!roof) { RayHit s; if (W.ray({p.x, y0 + 0.06f, p.z}, normalize(vec3(-0.6f, 0.75f, -0.45f)), 5, s, COL_NOBULLET)) lit = 0.58f; }
      q = q * (lit * (roof ? 1.12f : 1.0f));
      if (y0 > L + 0.35f) q = q * 1.25f + vec3(0.03f);
      col[k] = q; high[k] = y0;
    }
  }
  // (a tank full of water is a tank full of water, not the sand at its bottom)
  if (A.has("tank")) {
    const Json& t = A["tank"]["box"];
    for (int y = 0; y < N; y++) for (int x = 0; x < N; x++) {
      size_t k = (size_t)y * N + x;
      if (high[k] < 8 && at(x) > t[0].f() && at(x) < t[2].f() && at(y) > t[1].f() && at(y) < t[3].f()) col[k] = vec3(0.045f, 0.30f, 0.40f), high[k] = L + 0.5f;
    }
  }
  // walls: light where they are thin, dark in the middle of a solid block; a thin dark line round everything that stands up
  std::vector<u8> px((size_t)N * N * 4);
  std::vector<int> deep((size_t)N * N);
  for (size_t i = 0; i < deep.size(); i++) deep[i] = high[i] > 8 ? 999 : 0;
  for (int pass = 0; pass < 2; pass++) for (int i = 0; i < N * N; i++) { int k = pass ? N * N - 1 - i : i, x = k % N, y = k / N; if (!deep[k]) continue; int d = deep[k]; if (pass ? x < N - 1 : x > 0) d = std::min(d, deep[pass ? k + 1 : k - 1] + 1); if (pass ? y < N - 1 : y > 0) d = std::min(d, deep[pass ? k + N : k - N] + 1); deep[k] = d; }
  float dot = 2 * half / N;
  for (int y = 0; y < N; y++) for (int x = 0; x < N; x++) {
    size_t k = (size_t)y * N + x;
    vec3 q = col[k];
    bool out = std::fabs(at(x)) > hx || std::fabs(at(y)) > hz;
    if (high[k] > 8) { float in = deep[k] * dot; q = in < 0.55f ? vec3(0.80f, 0.84f, 0.86f) : vec3(0.024f, 0.034f, 0.044f); }
    else if (!out) {
      float step = 0;
      for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { int X = clampv(x + i, 0, N - 1), Y = clampv(y + j, 0, N - 1); step = std::max(step, high[(size_t)Y * N + X] > 8 ? 0 : high[(size_t)Y * N + X] - high[k]); }
      if (step > 0.3f) q = q * 0.4f;
    }
    u8* o = &px[k * 4];
    for (int c2 = 0; c2 < 3; c2++) o[c2] = (u8)std::lround(std::pow(sat(mixf(luma(q), q[c2], 0.8f) * (out ? 1.0f : 1.15f)), 1 / 2.2f) * 255);
    o[3] = 255;
  }
  writeFile(argv[3], px.data(), px.size());
  std::printf("%s %d dots, %.1f m across, %.3f m each\n", id.c_str(), N, 2 * half, dot);
}

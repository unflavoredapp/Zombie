// A map from straight above, as if its roofs were lifted off: what the corner of the screen, the big map and the deploy window show.
//   plan <cooked dir> <map> <out.rgba> <list.txt line out> [dots]
#include "../src/phys/phys.h"
#include "../src/base/jobs.h"
#include "../src/base/log.h"
#include <cstdio>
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
  std::vector<vec3> col((size_t)N * N);
  std::vector<float> high((size_t)N * N);
  auto at = [&](int i) { return ((i + 0.5f) / N * 2 - 1) * half; };
  auto matCol = [&](int k) { const MatDef& d = matDefs()[k]; vec3 q = k < (int)tint.size() ? tint[k] : vec3(0.3f); (void)d; return q; };
  jobs().each(N, [&](int y) {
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
      RayHit u;
      bool roof = W.ray(p, {0, 1, 0}, 30, u, COL_NOBULLET);
      float lit = 1;
      if (!roof) { RayHit s; if (W.ray({p.x, y0 + 0.06f, p.z}, normalize(vec3(-0.6f, 0.75f, -0.45f)), 5, s, COL_NOBULLET)) lit = 0.58f; }
      q = q * (lit * (roof ? 1.12f : 1.0f));
      if (y0 > L + 0.35f) q = q * 1.25f + vec3(0.03f);
      col[k] = q; high[k] = y0;
    }
  }, 8);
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
  jobs().stop();
}

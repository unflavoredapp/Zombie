// Pictures somebody else made (decoded to plain dots by tools/pics.py), packed for the graphics card.
//   pics set <out> <size> <a.rgba> <b.rgba> ...        several of one size, down to a single dot, each with the lie of its cloth read off its light and dark: a soldier's skin
//   pics rides <out> <size> <a.rgba> ...              the same for what is made of metal: how rough it is stands in the fourth part, hardly any relief
//   pics ui <out> <dir with list.txt>                  each by itself, at its own size: what the screens show
// list.txt: name w h file, a line each
#include "bc.h"
#include "../src/base/files.h"
#include "../src/base/jobs.h"
#include <cstdio>
#include <sstream>
static float toLin(float c) { return c <= 0.04045f ? c / 12.92f : std::pow((c + 0.055f) / 1.055f, 2.4f); }
static float toScr(float c) { return c <= 0.0031308f ? c * 12.92f : 1.055f * std::pow(c, 1 / 2.4f) - 0.055f; }

static int set(int argc, char** argv, bool cloth) {
  float deep = cloth ? 2.2f : 0.5f;
  int N = atoi(argv[3]), layers = argc - 4, mips = 0;
  for (int s = N; s >= 4; s /= 2) mips++;
  Writer w;
  w.raw("OGTX", 4); w.put<u32>(N); w.put<u32>(mips); w.put<u32>(layers); w.put<u32>(0);
  std::vector<vec3> means(layers);
  for (int l = 0; l < layers; l++) {
    Bytes f;
    if (!readFile(argv[4 + l], f) || f.size() < (size_t)N * N * 4) { std::printf("%s?\n", argv[4 + l]); return 1; }
    struct T { vec3 c; float a; vec3 n; };
    std::vector<T> t((size_t)N * N);
    std::vector<float> h((size_t)N * N), b((size_t)N * N), c((size_t)N * N);
    for (size_t i = 0; i < t.size(); i++) h[i] = (f[i * 4] * 0.3f + f[i * 4 + 1] * 0.6f + f[i * 4 + 2] * 0.1f) / 255.0f;
    // (only what is fine of it is the cloth's own relief: the broad light and dark is its pattern)
    auto soft = [&](std::vector<float>& s, std::vector<float>& d, int r, bool across) {
      jobs().each(N, [&](int y) {
        float sum = 0;
        auto at = [&](int i) { i = clampv(i, 0, N - 1); return across ? s[(size_t)y * N + i] : s[(size_t)i * N + y]; };
        for (int k = -r; k <= r; k++) sum += at(k);
        for (int x = 0; x < N; x++) { (across ? d[(size_t)y * N + x] : d[(size_t)x * N + y]) = sum / (2 * r + 1); sum += at(x + r + 1) - at(x - r); }
      }, 32);
    };
    soft(h, c, 5, true); soft(c, b, 5, false);
    for (size_t i = 0; i < h.size(); i++) h[i] -= b[i];
    jobs().each(N, [&](int y) {
      for (int x = 0; x < N; x++) {
        size_t i = (size_t)y * N + x;
        auto H = [&](int X, int Y) { return h[(size_t)clampv(Y, 0, N - 1) * N + clampv(X, 0, N - 1)]; };
        float dx = (H(x + 1, y) - H(x - 1, y)) * deep, dy = (H(x, y + 1) - H(x, y - 1)) * deep;
        t[i] = {vec3(toLin(f[i * 4] / 255.0f), toLin(f[i * 4 + 1] / 255.0f), toLin(f[i * 4 + 2] / 255.0f)), cloth ? 0.82f : f[i * 4 + 3] / 255.0f, normalize(vec3(-dx, -dy, 1))};
      }
    }, 32);
    for (int n = N, m = 0; m < mips; m++, n /= 2) {
      Bytes a((size_t)n * n), g((size_t)n * n);
      jobs().each(n / 4, [&](int by) {
        for (int bx = 0; bx < n / 4; bx++) {
          u8 col[16][4], sx[16], sy[16];
          for (int i = 0; i < 16; i++) {
            const T& q = t[(size_t)(by * 4 + i / 4) * n + bx * 4 + i % 4];
            vec3 nn = normalize(q.n);
            for (int k = 0; k < 3; k++) col[i][k] = (u8)std::lround(sat(toScr(q.c[k])) * 255);
            col[i][3] = (u8)std::lround(sat(q.a) * 255);
            sx[i] = (u8)std::lround(sat(nn.x * 0.5f + 0.5f) * 255); sy[i] = (u8)std::lround(sat(nn.y * 0.5f + 0.5f) * 255);
          }
          size_t k = (size_t)by * (n / 4) + bx;
          bc7(col, &a[k * 16]); bc4(sx, &g[k * 16]); bc4(sy, &g[k * 16 + 8]);
        }
      });
      w.raw(a.data(), a.size()); w.raw(g.data(), g.size());
      if (n == 4) for (auto& e : t) means[l] += e.c / 16.0f;
      std::vector<T> d((size_t)(n / 2) * (n / 2));
      for (int y = 0; y < n / 2; y++) for (int x = 0; x < n / 2; x++) { T q{}; for (int j = 0; j < 4; j++) { const T& r = t[(size_t)(y * 2 + j / 2) * n + x * 2 + j % 2]; q.c += r.c * 0.25f; q.a += r.a * 0.25f; q.n += r.n * 0.25f; } d[(size_t)y * (n / 2) + x] = q; }
      t.swap(d);
    }
  }
  for (auto& m : means) w.put(m);
  writeFile(argv[2], w.b.data(), w.b.size());
  std::printf("%d pictures of %d, %.1f MB\n", layers, N, w.b.size() / 1e6);
  return 0;
}
// 'OGUI' u32 count, then { name, u16 w, h, bw, bh, u8 kind (0 BC7, 1 as it is), padding to 16, its dots }
static int ui(char** argv) {
  Bytes list;
  std::string dir = argv[3];
  if (!readFile((dir + "/list.txt").c_str(), list)) return 1;
  std::istringstream in(std::string(list.begin(), list.end()));
  struct Pic { std::string name, file; int w, h; Bytes out; int bw, bh, kind; };
  std::vector<Pic> all;
  for (Pic p; in >> p.name >> p.w >> p.h >> p.file;) all.push_back(p);
  jobs().each((int)all.size(), [&](int k) {
    Pic& p = all[k];
    Bytes f;
    if (!readFile((dir + "/" + p.file).c_str(), f) || f.size() < (size_t)p.w * p.h * 4) { std::printf("%s?\n", p.file.c_str()); return; }
    p.kind = p.w * p.h < 96 * 96;  // (small ones: every dot counts)
    if (p.kind) { p.bw = p.w; p.bh = p.h; p.out = f; return; }
    p.bw = (p.w + 3) / 4 * 4; p.bh = (p.h + 3) / 4 * 4;
    p.out.resize((size_t)p.bw * p.bh);
    for (int by = 0; by < p.bh / 4; by++) for (int bx = 0; bx < p.bw / 4; bx++) {
      u8 c[16][4];
      for (int i = 0; i < 16; i++) { int x = std::min(p.w - 1, bx * 4 + i % 4), y = std::min(p.h - 1, by * 4 + i / 4); std::memcpy(c[i], &f[((size_t)y * p.w + x) * 4], 4); }
      bc7(c, &p.out[((size_t)by * (p.bw / 4) + bx) * 16]);
    }
  });
  Writer w;
  w.raw("OGUI", 4); w.put<u32>((u32)all.size());
  for (auto& p : all) { w.str(p.name); w.put<u16>(p.w); w.put<u16>(p.h); w.put<u16>(p.bw); w.put<u16>(p.bh); w.put<u8>(p.kind); w.put<u32>((u32)p.out.size()); w.align(16); w.raw(p.out.data(), p.out.size()); }
  writeFile(argv[2], w.b.data(), w.b.size());
  std::printf("%zu pictures, %.1f MB\n", all.size(), w.b.size() / 1e6);
  return 0;
}
int main(int argc, char** argv) {
  if (argc < 4) return 1;
  std::string w = argv[1];
  return w == "set" || w == "rides" ? set(argc, argv, w == "set") : ui(argv);
}

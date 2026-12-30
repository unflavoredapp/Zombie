// The painted surfaces as the graphics card takes them: two pictures a surface, colour with roughness and the lie of it, down to a single dot.
//   textures <sfc dir> <out file> [--half name name ...]   (those named, half as large, instead of the world's)
// out: 'OGTX' u32 size, mips, layers, cut layers; then for each layer, for each mip: BC7 colour, BC5 slope; then for each cut layer u32 layer, mips of BC4
#include "bc.h"
#include "../src/base/files.h"
#include "../src/base/jobs.h"
#include "../src/world/surfaces.h"
#include <cstdio>

static float toLin(float c) { return c <= 0.04045f ? c / 12.92f : std::pow((c + 0.055f) / 1.055f, 2.4f); }
static float toScr(float c) { return c <= 0.0031308f ? c * 12.92f : 1.055f * std::pow(c, 1 / 2.4f) - 0.055f; }

int main(int argc, char** argv) {
  if (argc < 3) return 1;
  constexpr int N = 1024;
  int mips = 11 - 2, skip = 0;  // (down to 4 x 4)
  std::vector<std::string> names;
  for (int i = 3; i < argc; i++) { if (std::string(argv[i]) == "--half") skip = 1; else names.push_back(argv[i]); }
  if (names.empty()) for (int i = 0; i < SURFACE_COUNT; i++) names.push_back(SURFACES[i].name);
  const int COUNT = (int)names.size();
  Writer w;
  w.raw("OGTX", 4); w.put<u32>(N >> skip); w.put<u32>((u32)(mips - skip)); w.put<u32>((u32)COUNT);
  std::vector<Bytes> layer(COUNT), cuts(COUNT);
  std::vector<vec3> means(COUNT);
  jobs().each(COUNT, [&](int s) {
    Bytes f;
    if (!readFile((std::string(argv[1]) + "/" + names[s] + ".sfc").c_str(), f)) { std::printf("no %s\n", names[s].c_str()); return; }
    float size;
    u32 cut;
    std::memcpy(&size, &f[4], 4); std::memcpy(&cut, &f[8], 4);
    const u8* px = &f[12];
    const float* h = (const float*)(px + (size_t)N * N * 6);
    std::vector<float> hh((size_t)N * N);
    std::memcpy(hh.data(), h, hh.size() * 4);
    struct T { vec3 c; float rough, a; vec3 n; };
    std::vector<T> t((size_t)N * N);
    float mm = size * 1000 / N;
    for (int y = 0; y < N; y++) for (int x = 0; x < N; x++) {
      const u8* p = px + ((size_t)y * N + x) * 6;
      auto H = [&](int a, int b) { return hh[(size_t)((b + N) % N) * N + (a + N) % N]; };
      float dx = (H(x + 1, y) - H(x - 1, y)) * 0.5f / mm, dy = (H(x, y + 1) - H(x, y - 1)) * 0.5f / mm;
      t[(size_t)y * N + x] = {vec3(toLin(p[0] / 255.0f), toLin(p[1] / 255.0f), toLin(p[2] / 255.0f)), p[3] / 255.0f, p[5] / 255.0f, normalize(vec3(-dx, -dy, 1))};
    }
    Writer o, oc;
    int n = N;
    for (int m = 0; m < mips; m++) {
      Bytes a((size_t)n * n), b((size_t)n * n), c((size_t)n * n / 2);
      for (int by = 0; by < n / 4; by++) for (int bx = 0; bx < n / 4; bx++) {
        u8 col[16][4], sx[16], sy[16], al[16];
        for (int i = 0; i < 16; i++) {
          const T& q = t[(size_t)(by * 4 + i / 4) * n + bx * 4 + i % 4];
          float l = length(q.n);
          vec3 nn = q.n / std::max(l, 1e-4f);
          // (what the eye can no longer make out of the relief is roughness)
          float var = l < 0.9999f ? (1 - l) / std::max(l, 0.05f) : 0, r = std::sqrt(std::sqrt(sat(q.rough * q.rough * q.rough * q.rough + std::min(var, 0.18f) * 1.4f)));
          col[i][0] = (u8)std::lround(sat(toScr(q.c.x)) * 255); col[i][1] = (u8)std::lround(sat(toScr(q.c.y)) * 255); col[i][2] = (u8)std::lround(sat(toScr(q.c.z)) * 255); col[i][3] = (u8)std::lround(sat(r) * 255);
          sx[i] = (u8)std::lround(sat(nn.x * 0.5f + 0.5f) * 255); sy[i] = (u8)std::lround(sat(nn.y * 0.5f + 0.5f) * 255);
          al[i] = (u8)std::lround(sat((q.a - 0.5f) * (1 + m * 0.35f) + 0.5f + m * 0.012f) * 255);
        }
        size_t k = (size_t)by * (n / 4) + bx;
        bc7(col, &a[k * 16]);
        bc4(sx, &b[k * 16]); bc4(sy, &b[k * 16 + 8]);
        if (cut) bc4(al, &c[k * 8]);
      }
      if (m >= skip) { o.raw(a.data(), a.size()); o.raw(b.data(), b.size()); }
      if (cut && m >= skip) oc.raw(c.data(), c.size());
      if (n == 4) { vec3 q; for (auto& e : t) q += e.c / 16.0f; means[s] = q; }
      std::vector<T> d((size_t)(n / 2) * (n / 2));
      for (int y = 0; y < n / 2; y++) for (int x = 0; x < n / 2; x++) {
        T q{};
        float wa = 0;
        for (int j = 0; j < 2; j++) for (int i = 0; i < 2; i++) { const T& r = t[(size_t)(y * 2 + j) * n + x * 2 + i]; float g = cut ? r.a + 0.02f : 1; q.c += r.c * g; q.rough += r.rough * g; q.n += r.n * 0.25f; q.a += r.a * 0.25f; wa += g; }
        q.c = q.c / wa; q.rough /= wa;
        d[(size_t)y * (n / 2) + x] = q;
      }
      t.swap(d);
      n /= 2;
    }
    layer[s].swap(o.b); cuts[s].swap(oc.b);
  });
  u32 nc = 0;
  for (auto& c : cuts) nc += !c.empty();
  w.put(nc);
  for (auto& l : layer) w.raw(l.data(), l.size());
  for (int s = 0; s < COUNT; s++) if (!cuts[s].empty()) { w.put<u32>(s); w.raw(cuts[s].data(), cuts[s].size()); }
  if (skip) for (auto& m : means) w.put(m);  // (what each comes to on the whole: they are tints of what they are laid on)
  writeFile(argv[2], w.b.data(), w.b.size());
  std::printf("%d surfaces, %u with holes, %.1f MB\n", COUNT, nc, w.b.size() / 1e6);
}

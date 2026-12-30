// Smoke, dust, fire, blood, flashes and what bullets leave: the small pictures the effects are drawn with, four across and five down, 256 dots each.
//   sprites <out> [sheet.ppm]
// smoke and fire: which way each bit of it faces (r g), how thick (b), how much of it there is (a). The rest: colour and alpha.
#include "../src/base/files.h"
#include "../src/base/rng.h"
#include <cstdio>
static constexpr int C = 256, W = 1024, H = 1280;
static std::vector<float> px((size_t)W * H * 4);
static float hash(int x, int y, u32 s) { return (hashU32((u32)x * 374761393u + (u32)y * 668265263u + s * 2246822519u) >> 8) / 16777216.0f; }
static float noise(float x, float y, u32 s) {
  int i = (int)std::floor(x), j = (int)std::floor(y);
  float a = x - i, b = y - j;
  a = a * a * a * (a * (a * 6 - 15) + 10); b = b * b * b * (b * (b * 6 - 15) + 10);
  return mixf(mixf(hash(i, j, s), hash(i + 1, j, s), a), mixf(hash(i, j + 1, s), hash(i + 1, j + 1, s), a), b);
}
static float fbm(float x, float y, int o, u32 s, float g = 0.52f) { float v = 0, a = 1, w = 0; for (int k = 0; k < o; k++) { v += (noise(x, y, s + k * 17) * 2 - 1) * a; w += a; a *= g; x = x * 2.03f + 3.1f; y = y * 2.03f + 1.7f; } return v / w; }
static void put(int c, int x, int y, vec4 v) { float* p = &px[((size_t)(c / 4 * C + y) * W + c % 4 * C + x) * 4]; for (int k = 0; k < 4; k++) p[k] = v[k]; }
template <class F> static void cell(int c, F f) { for (int y = 0; y < C; y++) for (int x = 0; x < C; x++) put(c, x, y, f((x + 0.5f) / C * 2 - 1, (y + 0.5f) / C * 2 - 1)); }
// a puff: billows on billows, thick in the middle, torn at its edge
static void puff(int c, float rough, float torn, u32 s) {
  std::vector<float> h((size_t)C * C);
  auto at = [&](float u, float v) {
    float wx = u + 0.22f * fbm(u * 2, v * 2, 3, s), wy = v + 0.22f * fbm(u * 2 + 9, v * 2, 3, s + 3), r = std::sqrt(wx * wx + wy * wy);
    float bill = 0, a = 1, w = 0, f = 2.6f;
    for (int k = 0; k < 5; k++) { bill += (1 - std::fabs(noise(wx * f + 5, wy * f + k * 3.3f, s + 40 + k) * 2 - 1)) * a; w += a; a *= rough; f *= 2.1f; }
    bill /= w;
    return std::max(0.0f, (1.02f - r * 1.12f) + (bill - 0.62f) * torn);
  };
  for (int y = 0; y < C; y++) for (int x = 0; x < C; x++) h[(size_t)y * C + x] = at((x + 0.5f) / C * 2 - 1, (y + 0.5f) / C * 2 - 1);
  for (int y = 0; y < C; y++) for (int x = 0; x < C; x++) {
    auto g = [&](int i, int j) { return h[(size_t)clampv(j, 0, C - 1) * C + clampv(i, 0, C - 1)]; };
    float v = g(x, y), dx = (g(x + 2, y) - g(x - 2, y)) * 14, dy = (g(x, y + 2) - g(x, y - 2)) * 14, u = (x + 0.5f) / C * 2 - 1, w = (y + 0.5f) / C * 2 - 1, edge = 1 - smooth(0.86f, 1.0f, std::sqrt(u * u + w * w));
    vec3 n = normalize(vec3(-dx + u * 0.9f, dy - w * 0.9f, 1));
    put(c, x, y, {n.x * 0.5f + 0.5f, n.y * 0.5f + 0.5f, sat(v), smooth(0.02f, 0.55f, v) * edge});
  }
}
int main(int argc, char** argv) {
  if (argc < 2) return 1;
  puff(0, 0.55f, 0.75f, 11); puff(1, 0.55f, 0.75f, 23); puff(2, 0.6f, 0.9f, 37); puff(3, 0.6f, 0.9f, 51);
  puff(4, 0.7f, 1.5f, 61); puff(5, 0.7f, 1.6f, 73); puff(6, 0.72f, 1.7f, 87); puff(7, 0.72f, 1.8f, 95);
  puff(8, 0.62f, 1.1f, 101); puff(9, 0.62f, 1.2f, 113);
  // a flash seen from in front: a hot middle and uneven tongues of flame
  auto star = [](int c, u32 s, float n) { cell(c, [=](float u, float v) {
    float r = std::sqrt(u * u + v * v), a = std::atan2(v, u), t = 0.5f + 0.5f * std::cos(a * n + 2.0f * fbm(a * 1.3f + 7, 2, 2, s)), len = 0.30f + 0.62f * std::pow(t, 2.6f) * (0.6f + 0.6f * noise(std::cos(a) * 2 + 5, std::sin(a) * 2 + 5, s));
    float f = sat(1 - r / len), core = std::exp(-r * r * 26), k = sat(f * 1.3f + fbm(u * 6, v * 6, 4, s + 9) * 0.45f * f);
    return vec4(0.5f, 0.5f, sat(k + core), sat(std::pow(k, 1.2f) + core)); }); };
  star(10, 201, 5); star(11, 217, 4);
  cell(12, [](float u, float v) { float n = fbm(u * 3, v * 3, 5, 301), r = std::sqrt(u * u + v * v), a = sat((1 - r) * 1.5f + n * 1.3f - 0.35f) * sat((1 - r) * 4); return vec4(0.5f + n * 0.3f, 0.5f, sat(a), a * 0.85f); });
  // blood on a wall: a splash and its drops, running a little
  { Rng r(31); std::vector<vec4> drops; for (int k = 0; k < 70; k++) { float a = r.f() * TAU, d = std::pow(r.f(), 0.6f) * 0.85f; drops.push_back({std::cos(a) * d, std::sin(a) * d, r.f(0.012f, 0.06f) * (1.1f - d), a}); }
    cell(13, [&](float u, float v) { float n = fbm(u * 4, v * 4, 4, 331), rr = std::sqrt(u * u + v * v), a = sat((0.34f - rr + n * 0.26f) * 9); for (auto& d : drops) { float x = u - d.x, y = v - d.y, c = std::cos(d.w), s = std::sin(d.w), p = (x * c + y * s) * 0.45f, q = -x * s + y * c; a = std::max(a, sat((d.z - std::sqrt(p * p + q * q)) * 60)); } float t = 0.6f + 0.4f * n; return vec4(0.23f * t, 0.012f, 0.010f, a * 0.92f); }); }
  // where a blast has been: soot, thinner outwards, with streaks
  cell(14, [](float u, float v) { float r = std::sqrt(u * u + v * v), a = std::atan2(v, u), st = 0.5f + 0.5f * fbm(std::cos(a) * 5 + 9, std::sin(a) * 5 + 9, 4, 401), k = sat(1 - r / (0.55f + 0.42f * st)), n = fbm(u * 7, v * 7, 4, 411); return vec4(0.035f, 0.032f, 0.030f, sat(std::pow(k, 0.8f) * 1.15f + n * 0.2f * k) * 0.88f); });
  cell(15, [](float u, float v) { float r = std::sqrt(u * u + v * v), a = std::pow(sat(1 - r), 2.2f); return vec4(0.5f, 0.5f, 1, a); });
  // ---- what bullets leave. In masonry: a deep little hole in a pale, chipped crater
  cell(16, [](float u, float v) { float n = fbm(u * 3.2f + 2, v * 3.2f, 5, 501), r = std::sqrt(u * u + v * v) * (1 + n * 0.55f), hole = 1 - smooth(0.13f, 0.22f, r), crater = 1 - smooth(0.42f, 0.56f, r), rim = smooth(0.34f, 0.46f, r) * crater, li = 0.62f + 0.30f * n + 0.16f * (-u * 0.5f - v * 0.8f); vec3 c = vec3(li, li * 0.97f, li * 0.92f); c = mix(c, vec3(0.03f, 0.028f, 0.026f), hole); return vec4(c * (1 - rim * 0.22f), sat(crater * 0.94f + (1 - smooth(0.45f, 0.95f, r)) * 0.14f)); });
  // in metal: a clean dark hole, its lip bent and bright, the paint burnt off round it
  cell(17, [](float u, float v) { float n = fbm(u * 4, v * 4, 4, 521), r = std::sqrt(u * u + v * v) * (1 + n * 0.12f), hole = 1 - smooth(0.20f, 0.24f, r), lip = smooth(0.2f, 0.26f, r) * (1 - smooth(0.32f, 0.38f, r)), burnt = 1 - smooth(0.34f, 0.8f, r); float s = 0.5f + 0.5f * (-u * 0.6f - v * 0.8f) / std::max(r, 0.05f); vec3 c = mix(vec3(0.16f, 0.155f, 0.15f), vec3(0.72f, 0.71f, 0.70f) * (0.35f + 0.8f * s), lip); c = mix(c, vec3(0.012f), hole); return vec4(c, sat(std::max(std::max(hole, lip), burnt * 0.55f))); });
  // in wood: torn along the grain, pale inside
  cell(18, [](float u, float v) { float n = fbm(u * 7, v * 1.6f, 5, 541), x = std::fabs(u) * (1 + n * 0.5f), y = std::fabs(v) * 0.52f, r = std::sqrt(x * x + y * y), hole = 1 - smooth(0.10f, 0.17f, r), torn = 1 - smooth(0.24f, 0.36f, r + 0.10f * n); vec3 c = vec3(0.62f, 0.45f, 0.27f) * (0.8f + 0.45f * n); c = mix(c, vec3(0.05f, 0.032f, 0.02f), hole); return vec4(c, sat(torn * 0.95f)); });
  // in glass: a hole and the cracks that run from it
  cell(19, [](float u, float v) { float r = std::sqrt(u * u + v * v), a = std::atan2(v, u) + 0.12f * fbm(u * 6, v * 6, 3, 561), k = 0; for (int i = 0; i < 9; i++) { float w = i * TAU / 9 + hash(i, 3, 571) * 0.6f, d = std::fabs(std::remainder(a - w, TAU)) * r; k = std::max(k, sat(1 - d / (0.012f + 0.004f / std::max(r, 0.1f))) * sat((0.55f + 0.42f * hash(i, 9, 573) - r) * 8)); } for (float q : {0.28f, 0.5f}) k = std::max(k, sat(1 - std::fabs(r - q * (1 + 0.1f * fbm(u * 5, v * 5, 2, 577))) / 0.012f) * 0.7f); float hole = 1 - smooth(0.10f, 0.14f, r); return vec4(vec3(0.86f, 0.9f, 0.92f) * (1 - hole), sat(k * 0.75f + (1 - smooth(0.1f, 0.4f, r)) * 0.35f)); });
  // 'OGFX' u32 w, h, mips, then RGBA8
  Writer w;
  w.raw("OGFX", 4); w.put<u32>(W); w.put<u32>(H); w.put<u32>(6);
  int cw = W, ch = H;
  std::vector<float> p = px;
  for (int m = 0; m < 6; m++) {
    Bytes b((size_t)cw * ch * 4);
    for (size_t i = 0; i < b.size(); i++) b[i] = (u8)std::lround(sat(p[i]) * 255);
    w.raw(b.data(), b.size());
    std::vector<float> q((size_t)(cw / 2) * (ch / 2) * 4);
    for (int y = 0; y < ch / 2; y++) for (int x = 0; x < cw / 2; x++) { float a = 0, c[3] = {}; for (int j = 0; j < 4; j++) { const float* s = &p[((size_t)(y * 2 + j / 2) * cw + x * 2 + j % 2) * 4]; for (int k = 0; k < 3; k++) c[k] += s[k] * (s[3] + 1e-3f); a += s[3] + 1e-3f; } float* d = &q[((size_t)y * (cw / 2) + x) * 4]; for (int k = 0; k < 3; k++) d[k] = c[k] / a; d[3] = a / 4; }
    p.swap(q);
    cw /= 2; ch /= 2;
  }
  writeFile(argv[1], w.b.data(), w.b.size());
  if (argc > 2) {
    FILE* f = std::fopen(argv[2], "wb");
    std::fprintf(f, "P6\n%d %d\n255\n", W, H);
    for (int y = 0; y < H; y++) for (int x = 0; x < W; x++) { const float* s = &px[((size_t)y * W + x) * 4]; float bg = ((x / 16 + y / 16) & 1) ? 0.35f : 0.5f; for (int k = 0; k < 3; k++) std::fputc((int)(sat(mixf(bg, s[k], s[3])) * 255), f); }
    std::fclose(f);
  }
}

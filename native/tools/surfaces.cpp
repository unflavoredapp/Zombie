// Every surface of the game, painted by this: plaster, brick, stone, earth, timber, metal, snow, cloth... Each a square that repeats, with its
// height, colour, roughness and bare metal. Writes <out>/<name>.sfc (raw) for tools/cook.cpp, and with --look a sheet of them to look at.
//   surfaces <out dir> [--look sheet.ppm] [name...]
#include "texkit.h"
#include "../src/base/files.h"
#include <cstdio>
#include <map>

struct Brick { int col, row; float x, y, edge; u32 id; };  // x, y from its middle and the way to its edge, in millimetres
static Brick brickAt(float u, float v, float sizeMm, int cols, int rows, float joint, u32 seed) {
  float bw = sizeMm / cols, bh = sizeMm / rows, y = v * rows;
  int r = (int)std::floor(y);
  float x = u * cols + (r & 1 ? 0.5f : 0.0f);
  int c = (int)std::floor(x);
  Brick b;
  b.col = wrap(c, cols); b.row = wrap(r, rows);
  b.x = (x - c - 0.5f) * bw; b.y = (y - r - 0.5f) * bh;
  b.edge = std::min(bw / 2 - std::fabs(b.x), bh / 2 - std::fabs(b.y)) - joint / 2;
  b.id = mix32(b.col, b.row, seed);
  return b;
}
static vec3 pickMix(const std::vector<vec3>& c, float t) {
  t = sat(t) * (c.size() - 1.001f);
  int i = (int)t;
  return mix(c[i], c[i + 1], t - i);
}
// dirt in the hollows, wear on what stands proud
static void grime(Surface& s, float r, float mm, vec3 dirt, float much, float worn = 0) {
  Img d = hollows(s.h, r);
  paint([&](int x, int y, float, float) {
    float k = d.row(y)[x] / mm;
    vec3 c = s.get(x, y);
    if (k > 0) c = mix(c, c * dirt, sat(k) * much); else if (worn > 0) c = lift(c, 1 + sat(-k) * worn);
    s.set(x, y, c);
  });
}
// hairline cracks: 1 in one, 0 off it
static float crack(float u, float v, int p, float w, u32 seed, float warp = 0.035f) {
  float a = u + fbm(u, v, 6, 4, 0.55f, seed + 5) * warp, b = v + fbm(u, v, 6, 4, 0.55f, seed + 9) * warp;
  Cell c = cells(a, b, p, p, seed);
  float on = smooth(-0.05f, 0.25f, fbm(u, v, 3, 3, 0.5f, seed + 21));
  return sat(1 - c.edge / (w * p)) * on;
}

using Make = std::function<void(Surface&)>;
static std::vector<std::pair<std::string, Make>> all;
static void surface(const char* name, Make m) { all.push_back({name, m}); }

// ---------------------------------------------------------------- walls
static void plasterOn(Surface& s, float age) {
  s.size = 3;
  Img scr = scratches(60, 0.05f, 0.3f, 1.3f, 0.4f, 1.4f, 11);
  paint([&](int x, int y, float u, float v) {
    float wx = u + fbm(u, v, 5, 3, 0.5f, 3) * 0.02f, wy = v + fbm(u, v, 5, 3, 0.5f, 4) * 0.02f;
    float broad = fbm(u, v, 3, 3, 0.5f, 1), trowel = fbm(wx, wy, 9, 22, 4, 0.55f, 2), grain = fbm(u, v, 170, 170, 2, 0.6f, 5);
    float cr = crack(u, v, 4, 0.0014f, 40);
    Cell pit = cells(u, v, 85, 85, 7);
    float hole = idf(pit.id) < 0.13f ? sat(1 - pit.d / (0.1f + 0.16f * idf(pit.id, 1))) : 0;
    s.h.row(y)[x] = broad * 3.2f + trowel * 1.1f + grain * 0.35f - cr * 1.6f - hole * 1.4f - scr.row(y)[x] * 0.4f;
    float tone = 0.5f + 0.5f * fbm(u, v, 4, 5, 0.55f, 12), streak = 0.5f + 0.5f * fbm(wx, v, 46, 2, 3, 0.6f, 14), damp = smooth(0.1f, 0.55f, fbm(u, v, 2, 4, 0.55f, 16));
    vec3 c = mix(rgb(0xd9d2c3), rgb(0xe7e1d4), tone);
    c = c * mixf(1, 0.93f, streak * 0.6f * age) * mixf(1, 0.965f + 0.035f * grain, 1);
    c = mix(c, c * vec3(0.86f, 0.82f, 0.74f), damp * 0.55f * age);
    c = c * (1 - cr * 0.42f) * (1 - hole * 0.25f);
    s.set(x, y, c);
    s.rough.row(y)[x] = 0.86f + 0.06f * grain - damp * 0.06f;
  });
}
struct BrickFace { float h; vec3 c; float rough; };
static BrickFace brickFace(float u, float v, float mm, int cols, int rows, u32 seed, const std::vector<vec3>& pal, float mortar) {
  float wob = fbm(u, v, 60, 3, 0.5f, seed + 2) * 2.2f;
  Brick b = brickAt(u, v, mm, cols, rows, 10, seed);
  float grain = fbm(u, v, 200, 2, 0.6f, seed + 3), lump = fbm(u, v, 40, 3, 0.55f, seed + 4);
  float in = smooth(-1.2f, 3.0f, b.edge + wob - (idf(b.id, 5) < 0.16f ? sat(lump * 2) * 9 : 0));
  float tilt = (idf(b.id, 1) - 0.5f) * b.x / mm * cols * 1.2f + (idf(b.id, 2) - 0.5f) * b.y / mm * rows * 0.9f;
  BrickFace o;
  o.h = mixf(-5.0f - 1.2f * lump - 0.5f * grain, (idf(b.id, 3) - 0.5f) * 2.4f + tilt + lump * 0.9f + grain * 0.35f, in);
  float t = idf(b.id, 4);
  vec3 c = pickMix(pal, t) * (0.86f + 0.24f * idf(b.id, 6)) * (1 + 0.16f * lump + 0.07f * grain);
  if (idf(b.id, 7) < 0.06f) c = c * vec3(0.72f, 0.69f, 0.7f);
  vec3 m = rgb(0xb4aa98) * mortar * (1 + 0.12f * lump + 0.1f * grain);
  o.c = mix(m, c, in);
  o.rough = mixf(0.95f, 0.84f, in);
  return o;
}
static const std::vector<vec3> REDS = {rgb(0x7c3b2a), rgb(0x9b4a33), rgb(0xa9553a), rgb(0x8d4634), rgb(0xb36447), rgb(0x99503a)};
static const std::vector<vec3> SANDS = {rgb(0xa9835c), rgb(0xb9946b), rgb(0xc3a37b), rgb(0xa67c56), rgb(0xcbb08b)};

static void define() {
  surface("plaster", [](Surface& s) { plasterOn(s, 0.7f); grime(s, 5, 1.3f, {0.72f, 0.66f, 0.58f}, 0.45f, 0.05f); });
  // ...that has come away in places from the brick behind it
  surface("plaster_worn", [](Surface& s) {
    plasterOn(s, 1.3f);
    Img off = make([](float u, float v) {
      float a = u + fbm(u, v, 9, 4, 0.5f, 70) * 0.03f, b = v + fbm(u, v, 9, 4, 0.5f, 71) * 0.03f;
      return fbm(a, b, 2, 5, 0.52f, 73) - 0.27f + 0.05f * fbm(u, v, 30, 3, 0.5f, 74);
    });
    paint([&](int x, int y, float u, float v) {
      float o = off.row(y)[x], gone = smooth(0.0f, 0.012f, o), lip = smooth(-0.045f, 0.0f, o) * (1 - gone);
      BrickFace b = brickFace(u, v, 3000, 13, 40, 80, SANDS, 0.95f);
      float& h = s.h.row(y)[x];
      h = mixf(h - lip * 1.5f, b.h - 13, gone);
      vec3 c = mix(s.get(x, y), rgb(0xbfb29b), lip * 0.7f);
      s.set(x, y, mix(c, b.c, gone));
      s.rough.row(y)[x] = mixf(s.rough.row(y)[x], b.rough, gone);
    });
    grime(s, 6, 3, {0.6f, 0.54f, 0.46f}, 0.55f, 0.06f);
  });
  surface("brick", [](Surface& s) {
    s.size = 2.25f;
    paint([&](int x, int y, float u, float v) {
      BrickFace b = brickFace(u, v, 2250, 10, 30, 100, REDS, 1);
      float soot = smooth(0.05f, 0.5f, fbm(u, v, 2, 4, 0.55f, 104)), lime = smooth(0.25f, 0.5f, fbm(u, v, 5, 5, 0.55f, 105));
      vec3 c = mix(b.c, b.c * 0.7f, soot * 0.5f);
      c = mix(c, rgb(0xcfc6b8), lime * 0.22f);
      s.h.row(y)[x] = b.h; s.set(x, y, c); s.rough.row(y)[x] = b.rough;
    });
    grime(s, 4, 3, {0.55f, 0.5f, 0.46f}, 0.5f, 0.08f);
  });
  // the light brick of the town
  surface("brick_sand", [](Surface& s) {
    s.size = 2.25f;
    paint([&](int x, int y, float u, float v) {
      BrickFace b = brickFace(u, v, 2250, 9, 27, 130, SANDS, 1.08f);
      float dust = smooth(-0.1f, 0.5f, fbm(u, v, 3, 5, 0.55f, 134));
      s.h.row(y)[x] = b.h; s.set(x, y, mix(b.c, rgb(0xc9b596), dust * 0.3f)); s.rough.row(y)[x] = b.rough;
    });
    grime(s, 4, 3, {0.62f, 0.55f, 0.46f}, 0.5f, 0.08f);
  });
  surface("concrete", [](Surface& s) {
    s.size = 3;
    paint([&](int x, int y, float u, float v) {
      float broad = fbm(u, v, 2, 4, 0.55f, 200), mid = fbm(u, v, 14, 4, 0.55f, 201), grain = fbm(u, v, 220, 2, 0.6f, 202);
      Cell p = cells(u, v, 110, 110, 203);
      float hole = idf(p.id) < 0.2f ? sat(1 - p.d / (0.08f + 0.22f * idf(p.id, 1) * idf(p.id, 2))) : 0;
      float pu = std::fabs(u * 2 - std::floor(u * 2 + 0.5f)) * 1500, pv = std::fabs(v * 2 - std::floor(v * 2 + 0.5f)) * 1500;  // mm to a seam of the shuttering
      float seam = sat(1 - std::min(pu, pv) / 3.2f) * (0.7f + 0.3f * mid);
      float tu = std::fabs(u * 4 - std::floor(u * 4) - 0.5f) * 750, tv = std::fabs(v * 4 - std::floor(v * 4) - 0.5f) * 750, tie = std::sqrt(tu * tu + tv * tv);
      float th = (int)std::floor(u * 4) % 2 == (int)std::floor(v * 4) % 2 ? sat(1 - (tie - 9) / 2.5f) : 0;
      float cr = crack(u, v, 3, 0.0011f, 210);
      s.h.row(y)[x] = broad * 1.6f + mid * 0.5f + grain * 0.18f - hole * 1.8f - seam * 1.1f - th * 9 - cr * 1.3f;
      float tone = 0.5f + 0.5f * fbm(u, v, 3, 6, 0.6f, 205), run = 0.5f + 0.5f * fbm(u + 0.01f * mid, v, 60, 2, 3, 0.6f, 206), stain = smooth(0.12f, 0.6f, fbm(u, v, 3, 4, 0.55f, 207));
      vec3 c = mix(rgb(0x96938c), rgb(0xb3b0a7), tone) * (1 + 0.05f * grain + 0.05f * mid);
      c = c * mixf(1, 0.9f, run * 0.55f);
      c = mix(c, c * vec3(0.78f, 0.75f, 0.68f), stain * 0.6f);
      s.set(x, y, c * (1 - hole * 0.45f) * (1 - seam * 0.25f) * (1 - cr * 0.5f) * (1 - th * 0.6f));
      s.rough.row(y)[x] = 0.82f + 0.06f * mid - stain * 0.08f;
    });
    grime(s, 4, 1.4f, {0.66f, 0.62f, 0.56f}, 0.4f, 0.05f);
  });
  // cut stone, worn: steps, kerbs, sills
  surface("stone", [](Surface& s) {
    s.size = 1.6f;
    Img scr = scratches(130, 0.03f, 0.2f, 1.2f, 0, 3.1f, 220);
    paint([&](int x, int y, float u, float v) {
      float broad = fbm(u, v, 3, 4, 0.55f, 221), mid = fbm(u, v, 20, 4, 0.6f, 222), grain = fbm(u, v, 190, 2, 0.6f, 223);
      Cell p = cells(u + mid * 0.01f, v, 60, 60, 224);
      float hole = idf(p.id) < 0.24f ? sat(1 - p.d / (0.12f + 0.3f * idf(p.id, 1))) : 0;
      s.h.row(y)[x] = broad * 1.8f + mid * 0.9f + grain * 0.25f - hole * 1.5f - scr.row(y)[x] * 0.5f;
      float bed = 0.5f + 0.5f * fbm(u, v + broad * 0.05f, 2, 9, 4, 0.55f, 226);
      vec3 c = mix(rgb(0xb7ab96), rgb(0xd3c8b4), bed) * (1 + 0.07f * mid + 0.05f * grain);
      s.set(x, y, c * (1 - hole * 0.28f));
      s.rough.row(y)[x] = 0.8f + 0.08f * mid;
    });
    grime(s, 5, 1.4f, {0.62f, 0.56f, 0.47f}, 0.55f, 0.06f);
  });
  surface("cobble", [](Surface& s) {
    s.size = 2;
    paint([&](int x, int y, float u, float v) {
      float a = u + fbm(u, v, 24, 2, 0.5f, 240) * 0.006f, b = v + fbm(u, v, 24, 2, 0.5f, 241) * 0.006f;
      Cell c = cells(a, b, 13, 13, 242, 0.62f);
      float grain = fbm(u, v, 150, 3, 0.6f, 243), e = c.edge * 2000 / 13, in = smooth(3, 13, e + grain * 2);
      float dome = std::sqrt(sat(e / 60)) * 11 + (idf(c.id) - 0.5f) * 5;
      s.h.row(y)[x] = mixf(-9 + grain * 1.4f, dome - 6 + grain * 0.7f, in);
      vec3 st = pickMix({rgb(0x7f776b), rgb(0x9a9183), rgb(0xaa9f8d), rgb(0x867b6d), rgb(0xb3a893)}, idf(c.id, 1)) * (1 + 0.1f * grain);
      s.set(x, y, mix(rgb(0x7a6b55) * (1 + 0.2f * grain), st, in));
      s.rough.row(y)[x] = mixf(0.95f, 0.72f, in);
    });
    grime(s, 5, 5, {0.6f, 0.54f, 0.45f}, 0.5f, 0.1f);
  });
  // ---------------------------------------------------------------- ground
  auto pebbles = [](Surface& s, int p, float share, float mm, u32 seed, const std::vector<vec3>& pal, float bury) {
    paint([&](int x, int y, float u, float v) {
      Cell c = cells(u, v, p, p, seed, 0.95f);
      if (idf(c.id) > share) return;
      float a = idf(c.id, 1) * TAU, q = 0.6f + 0.5f * idf(c.id, 2), dx = c.x * std::cos(a) + c.y * std::sin(a), dy = (-c.x * std::sin(a) + c.y * std::cos(a)) / q;
      float R = (0.2f + 0.26f * idf(c.id, 3)), d = std::sqrt(dx * dx + dy * dy) / R + 0.12f * grad2(u, v, p * 5, p * 5, seed + 3);
      if (d >= 1) { float ao = sat(1.35f - d) * 0.5f; s.set(x, y, s.get(x, y) * (1 - ao * 0.45f)); return; }
      float up = std::sqrt(1 - d * d) * mm * (0.6f + 0.6f * idf(c.id, 4)) - mm * bury;
      float& h = s.h.row(y)[x];
      if (up < 0) return;
      h += up;
      s.set(x, y, pickMix(pal, idf(c.id, 5)) * (0.85f + 0.3f * idf(c.id, 6)) * (0.8f + 0.25f * std::sqrt(1 - d * d)));
      s.rough.row(y)[x] = 0.75f;
    });
  };
  const std::vector<vec3> STONES = {rgb(0x7d705e), rgb(0x9b8c75), rgb(0xb5a68c), rgb(0x8a7a66), rgb(0xa79780)};
  surface("dirt", [=](Surface& s) {
    s.size = 3;
    paint([&](int x, int y, float u, float v) {
      float a = fbm(u, v, 4, 6, 0.6f, 300), b = fbm(u, v, 30, 4, 0.6f, 301), g = fbm(u, v, 210, 2, 0.6f, 302);
      s.h.row(y)[x] = a * 14 + b * 4 + g * 0.9f;
      vec3 c = mix(rgb(0x8a6f4d), rgb(0xb0946a), 0.5f + 0.5f * a) * (1 + 0.14f * b + 0.1f * g);
      s.set(x, y, c);
      s.rough.row(y)[x] = 0.95f;
    });
    pebbles(s, 70, 0.3f, 4, 310, STONES, 0.25f);
    pebbles(s, 22, 0.16f, 12, 311, STONES, 0.35f);
    grime(s, 6, 5, {0.62f, 0.56f, 0.48f}, 0.5f, 0.1f);
  });
  surface("road", [=](Surface& s) {
    s.size = 4;
    paint([&](int x, int y, float u, float v) {
      float wob = fbm(u, v, 2, 3, 0.5f, 320) * 0.05f, a = fbm(u, v, 3, 5, 0.55f, 321), b = fbm(u, v, 40, 3, 0.6f, 322), g = fbm(u, v, 240, 2, 0.6f, 323);
      float q = u + wob, rut = 0;
      for (float c : {0.2f, 0.42f, 0.7f, 0.92f}) rut = std::max(rut, sat(1 - std::fabs(q - c) / 0.035f));
      float tread = rut * (0.5f + 0.5f * std::sin((v * 90 + 3 * std::fabs(q * 30 - std::floor(q * 30) - 0.5f)) * TAU)) * smooth(-0.1f, 0.3f, a);
      s.h.row(y)[x] = a * 9 + b * 2.2f + g * 0.8f - rut * 7 + tread * 1.8f;
      vec3 c = mix(rgb(0xab916c), rgb(0xc9b48f), 0.5f + 0.5f * a) * (1 + 0.1f * b + 0.08f * g);
      s.set(x, y, mix(c, c * 0.9f, rut * 0.6f));
      s.rough.row(y)[x] = 0.94f - rut * 0.05f;
    });
    pebbles(s, 90, 0.2f, 4, 330, STONES, 0.3f);
    pebbles(s, 26, 0.07f, 13, 331, STONES, 0.4f);
    grime(s, 6, 4, {0.66f, 0.6f, 0.52f}, 0.45f, 0.07f);
  });
  surface("asphalt", [](Surface& s) {
    s.size = 3;
    paint([&](int x, int y, float u, float v) {
      Cell c = cells(u, v, 230, 230, 340);
      float a = fbm(u, v, 3, 5, 0.55f, 341), st = sat(1 - c.d / 0.62f), cr = crack(u, v, 4, 0.002f, 345, 0.05f), patch = smooth(0.18f, 0.2f, fbm(u, v, 2, 3, 0.5f, 347));
      s.h.row(y)[x] = a * 4 + st * 2.2f * (0.4f + 0.6f * idf(c.id)) - cr * 6 + patch * 1.5f;
      float k = 0.24f + 0.12f * idf(c.id, 1) * st + 0.05f * a;
      vec3 q = vec3(k, k * 0.985f, k * 0.96f) * mixf(1, 0.75f, patch);
      s.set(x, y, q * (1 - cr * 0.6f));
      s.rough.row(y)[x] = 0.88f - patch * 0.12f;
    });
    grime(s, 5, 3, {0.7f, 0.68f, 0.64f}, 0.4f, 0.15f);
  });
  surface("gravel", [=](Surface& s) {
    s.size = 1.6f;
    paint([&](int x, int y, float u, float v) {
      float b = fbm(u, v, 20, 5, 0.6f, 350);
      s.h.row(y)[x] = b * 4; s.set(x, y, rgb(0x7b6d5a) * (1 + 0.2f * b)); s.rough.row(y)[x] = 0.95f;
    });
    const std::vector<vec3> G = {rgb(0x74706a), rgb(0x99938a), rgb(0xb8b2a6), rgb(0x85796a), rgb(0xa29c93)};
    pebbles(s, 64, 0.9f, 6, 351, G, 0.05f);
    pebbles(s, 38, 0.95f, 10, 352, G, 0.1f);
    pebbles(s, 24, 0.5f, 15, 353, G, 0.15f);
    grime(s, 6, 6, {0.5f, 0.46f, 0.4f}, 0.6f, 0.08f);
  });
  auto strokes = [](Surface& s, int n, float lmin, float lmax, float w, float dir, float spread, const std::vector<vec3>& pal, float mm, u32 seed) {
    Rng r(seed);
    for (int k = 0; k < n; k++) {
      float x = r.f() * N, y = r.f() * N, a = dir + r.f(-spread, spread), l = r.f(lmin, lmax) * N, b = r.f(-1.2f, 1.2f) / l, top = (float)k / n;
      vec3 c = pickMix(pal, r.f()) * (0.45f + 0.65f * top);
      int steps = (int)(l * 1.6f);
      float W = w * r.f(0.7f, 1.3f);
      for (int i = 0; i < steps; i++) {
        float t = (float)i / steps, ww = W * std::sqrt(1 - t * 0.85f);
        a += b * 0.62f;
        x += std::cos(a) * 0.62f; y += std::sin(a) * 0.62f;
        int R = (int)std::ceil(ww);
        for (int j = -R; j <= R; j++) for (int q = -R; q <= R; q++) {
          float dx = std::floor(x) + q + 0.5f - x, dy = std::floor(y) + j + 0.5f - y, g = sat(ww + 0.5f - std::sqrt(dx * dx + dy * dy));
          if (g <= 0) continue;
          int X = wrap((int)std::floor(x) + q, N), Y = wrap((int)std::floor(y) + j, N);
          s.set(X, Y, mix(s.get(X, Y), c * (0.72f + 0.45f * t), g));
          s.h.row(Y)[X] = mixf(s.h.row(Y)[X], top * mm + t * mm * 0.3f, g);
          s.alpha.row(Y)[X] = std::max(s.alpha.row(Y)[X], g);
        }
      }
    }
  };
  surface("grass", [=](Surface& s) {
    s.size = 1.8f;
    paint([&](int x, int y, float u, float v) { float a = fbm(u, v, 6, 5, 0.6f, 360); s.h.row(y)[x] = a * 3 - 8; s.set(x, y, rgb(0x3c3420) * (1 + 0.3f * a)); s.rough.row(y)[x] = 0.95f; });
    strokes(s, 26000, 0.012f, 0.04f, 1.35f, 0, 3.2f, {rgb(0x4c5a24), rgb(0x66742f), rgb(0x7d8640), rgb(0x59682b), rgb(0x9a9350)}, 14, 361);
    grime(s, 6, 6, {0.5f, 0.5f, 0.4f}, 0.45f);
  });
  surface("sand", [](Surface& s) {
    s.size = 3;
    paint([&](int x, int y, float u, float v) {
      float w = fbm(u, v, 3, 4, 0.5f, 370) * 0.09f, a = fbm(u, v, 4, 5, 0.55f, 371), g = fbm(u, v, 250, 1, 0.6f, 372), rip = std::sin((v * 26 + w * 26 + a * 0.6f) * TAU);
      s.h.row(y)[x] = a * 9 + rip * 2.6f + g * 0.6f;
      s.set(x, y, mix(rgb(0xb49a70), rgb(0xd3bd94), 0.5f + 0.4f * a + 0.08f * rip) * (1 + 0.09f * g));
      s.rough.row(y)[x] = 0.95f;
    });
    grime(s, 6, 3, {0.75f, 0.7f, 0.62f}, 0.4f, 0.05f);
  });
  // ---- the ground out in the valley: a meadow nobody mows, what lies under trees, a field after the harvest
  surface("meadow", [=](Surface& s) {
    s.size = 2.6f;
    paint([&](int x, int y, float u, float v) { float a = fbm(u, v, 5, 5, 0.6f, 960), m = fbm(u, v, 24, 3, 0.6f, 961); s.h.row(y)[x] = a * 5 - 10; s.set(x, y, mix(rgb(0x40351f), rgb(0x35401e), 0.5f + 0.5f * m) * (1 + 0.3f * a)); s.rough.row(y)[x] = 0.95f; });
    strokes(s, 9000, 0.010f, 0.030f, 1.1f, 0, 3.2f, {rgb(0x8a7f4a), rgb(0xa3945a), rgb(0x6f6a3a)}, 7, 962);
    strokes(s, 30000, 0.014f, 0.046f, 1.25f, 0, 3.2f, {rgb(0x47581f), rgb(0x5c6e2b), rgb(0x74843a), rgb(0x526327), rgb(0x8b8f4a), rgb(0xa59a5c)}, 16, 963);
    // (clover in it, here and there)
    Rng r(964);
    for (int k = 0; k < 520; k++) {
      float u = r.f(), v = r.f();
      if (fbm(u, v, 3, 3, 0.5f, 965) < 0.08f) continue;
      vec3 c = mix(rgb(0x4c6a2a), rgb(0x6d8a3c), r.f());
      float w = r.f() * TAU, R = r.f(4.5f, 7.5f);
      for (int l = 0; l < 3; l++) {
        float a = w + l * TAU / 3, cx = u * N + std::cos(a) * R * 0.95f, cy = v * N + std::sin(a) * R * 0.95f;
        for (int j = -9; j <= 9; j++) for (int i = -9; i <= 9; i++) { float d = std::sqrt((float)(i * i + j * j)) / R, g = sat((1 - d) * R * 0.8f); if (g <= 0) continue; int X = wrap((int)cx + i, N), Y = wrap((int)cy + j, N); s.set(X, Y, mix(s.get(X, Y), c * (0.78f + 0.30f * (1 - d) + 0.12f * (i * std::cos(a) + j * std::sin(a)) / R), g)); s.h.row(Y)[X] = mixf(s.h.row(Y)[X], 13, g); }
      }
    }
    grime(s, 7, 7, {0.5f, 0.5f, 0.4f}, 0.42f);
  });
  surface("woodfloor", [=](Surface& s) {
    s.size = 2.4f;
    paint([&](int x, int y, float u, float v) {
      float a = fbm(u, v, 4, 6, 0.6f, 970), g = fbm(u, v, 200, 2, 0.6f, 971), moss = smooth(0.16f, 0.36f, fbm(u, v, 3, 4, 0.55f, 972));
      s.h.row(y)[x] = a * 16 + g * 1.5f + moss * 6;
      s.set(x, y, mix(mix(rgb(0x33261a), rgb(0x4e3b28), 0.5f + 0.5f * a), rgb(0x47571f) * (0.8f + 0.5f * g), moss * 0.85f) * (1 + 0.16f * g));
      s.rough.row(y)[x] = 0.95f;
    });
    // needles, layer on layer; leaves the wind brought; twigs
    strokes(s, 30000, 0.006f, 0.014f, 0.62f, 0, 3.2f, {rgb(0x5a3c22), rgb(0x7a5530), rgb(0x8f6a3e), rgb(0x4a3220), rgb(0x6d5a34)}, 5, 973);
    Rng r(974);
    const std::vector<vec3> L = {rgb(0x7a4a22), rgb(0x9a6a2e), rgb(0xb08a3e), rgb(0x5f3a20), rgb(0x86602c)};
    for (int k = 0; k < 420; k++) {
      float cx = r.f() * N, cy = r.f() * N, a = r.f() * TAU, l = r.f(9, 17), w = l * 0.52f, tilt = r.f(-0.3f, 0.3f), top = r.f(4, 11);
      vec3 c = pickMix(L, r.f()) * r.f(0.75f, 1.1f);
      int R = (int)l + 1;
      for (int j = -R; j <= R; j++) for (int i = -R; i <= R; i++) {
        float p = (i * std::cos(a) + j * std::sin(a)) / l, q = (-i * std::sin(a) + j * std::cos(a)) / w, half = 1 - p * p, g = sat((half - std::fabs(q)) * w * 0.8f);
        if (g <= 0 || std::fabs(p) > 1) continue;
        int X = wrap((int)cx + i, N), Y = wrap((int)cy + j, N);
        float rib = 1 - 0.35f * sat(1 - std::fabs(q) * w * 0.7f);
        s.set(X, Y, mix(s.get(X, Y), c * ((q > 0 ? 1.06f : 0.9f) * rib), g)); s.h.row(Y)[X] = mixf(s.h.row(Y)[X], top + q * tilt * 8 + 2 * std::fabs(q), g);
      }
    }
    strokes(s, 90, 0.03f, 0.09f, 2.1f, 0, 3.2f, {rgb(0x4a3a2a), rgb(0x6b5842), rgb(0x3a2c20)}, 14, 975);
    grime(s, 6, 6, {0.5f, 0.45f, 0.38f}, 0.55f, 0.05f);
  });
  surface("stubble", [=](Surface& s) {
    s.size = 2.4f;
    const int ROWS = 14;
    paint([&](int x, int y, float u, float v) {
      float a = fbm(u, v, 5, 6, 0.6f, 980), g = fbm(u, v, 180, 2, 0.6f, 981), row = std::cos((v + 0.006f * fbm(u, v, 4, 2, 0.5f, 982)) * ROWS * TAU);
      s.h.row(y)[x] = a * 7 + g * 2 + row * 5;
      s.set(x, y, mix(rgb(0x5e4a32), rgb(0x86704c), 0.5f + 0.4f * a + 0.2f * row) * (1 + 0.16f * g));
      s.rough.row(y)[x] = 0.95f;
    });
    // (straw that lies between the rows, and the stubs that stand in them)
    strokes(s, 7000, 0.012f, 0.050f, 0.95f, 0, 0.9f, {rgb(0xa58d52), rgb(0xc2aa6a), rgb(0x8d7743), rgb(0xd2bc80)}, 7, 983);
    Rng r(984);
    for (int k = 0; k < 8200; k++) {
      float u = r.f(), v = ((int)(r.f() * ROWS) + r.f(-0.16f, 0.16f)) / ROWS, l = r.f(4, 11), w = r.f(-0.5f, 0.5f);
      vec3 c = pickMix({rgb(0xb39a5a), rgb(0xd6c184), rgb(0x9a8248), rgb(0xe2d096)}, r.f()) * r.f(0.8f, 1.1f);
      for (float t = 0; t < 1; t += 0.5f / l) { int X = wrap((int)(u * N + w * l * t), N), Y = wrap((int)(v * N - l * t), N); for (int q = 0; q < 2; q++) { int X2 = wrap(X + q, N); s.set(X2, Y, c * (0.62f + 0.5f * t) * (q ? 0.8f : 1.0f)); s.h.row(Y)[X2] = 9 + 16 * t; } }
    }
    grime(s, 6, 8, {0.5f, 0.45f, 0.36f}, 0.5f, 0.06f);
  });
  // ---------------------------------------------------------------- timber
  auto grainAt = [](float u, float v, int across, u32 id, u32 seed, float& ring) {
    float off = idf(id, 40) * 7, wob = grad2(u + off, v, 6, 2, seed + 1) * 0.02f + grad2(u, v, 24, 6, seed + 2) * 0.004f;
    float x = u + wob;
    ring = 0.5f + 0.5f * std::sin((x * across + off * 3 + 1.4f * grad2(x, v, 10, 2, seed + 3)) * TAU);
    return fbm(x, v, 256, 6, 3, 0.55f, seed + 4);
  };
  auto boards = [=](Surface& s, float size, int count, int perLen, const std::vector<vec3>& pal, float gap, float weather, bool nails, u32 seed) {
    s.size = size;
    float mm = size * 1000, bw = mm / count, bl = mm / perLen;
    paint([&](int x, int y, float u, float v) {
      int c = (int)std::floor(u * count);
      float sh = idf(mix32(c, 0, seed)), q = v * perLen + sh * 0.97f;
      int r = wrap((int)std::floor(q), perLen);
      u32 id = mix32(c, r, seed + 1);
      float dx = std::min(u * count - c, c + 1 - u * count) * bw, dy = std::min(q - std::floor(q), std::floor(q) + 1 - q) * bl;
      float ring, fib = grainAt(u, v, count * 9, id, seed + 5, ring), e = std::min(dx, dy) - gap / 2;
      float in = smooth(-0.6f, 2.4f, e + 0.8f * fib);
      Cell k = cells(u + 0.003f * fib, v, count, perLen * 5, seed + 9);
      float knot = idf(k.id) < 0.13f ? sat(1 - std::sqrt(k.x * k.x * bw * bw + k.y * k.y * 0.35f * (mm / (perLen * 5)) * (mm / (perLen * 5))) / (9 + 8 * idf(k.id, 1))) : 0;
      float check = weather * sat(1 - std::fabs(grad2(u, v, count * 5, 4, seed + 12)) * 16) * smooth(0.05f, 0.4f, grad2(u, v, count, 3, seed + 13));
      float warp = (idf(id, 2) - 0.5f) * 3 + (idf(id, 3) - 0.5f) * (u * count - c - 0.5f) * 3;
      s.h.row(y)[x] = mixf(-11, warp + fib * (0.35f + 0.5f * weather) + ring * 0.35f * weather - check * 2.4f - knot * 0.6f, in);
      vec3 w = pickMix(pal, idf(id, 4)) * (0.84f + 0.3f * idf(id, 5)) * (0.9f + 0.17f * ring) * (1 + 0.13f * fib);
      w = mix(w, w * vec3(0.5f, 0.42f, 0.36f), knot * 0.8f) * (1 - check * 0.5f);
      float nail = 0;
      if (nails) for (float nx : {0.22f, 0.78f}) { float ax = (u * count - c - nx) * bw, ay = dy - 22; nail = std::max(nail, sat(1.4f - std::sqrt(ax * ax + ay * ay) / 3.6f)); }
      w = mix(w, rgb(0x3a2e27), nail * 0.8f);
      s.set(x, y, mix(rgb(0x1a1512), w, in));
      s.rough.row(y)[x] = mixf(0.95f, 0.7f + 0.15f * weather, in);
      s.metal.row(y)[x] = 0;
    });
    grime(s, 5, 2.6f, {0.6f, 0.55f, 0.5f}, 0.45f, 0.06f);
  };
  surface("planks", [=](Surface& s) { boards(s, 2, 13, 2, {rgb(0x7d6a53), rgb(0x94806a), rgb(0x8a7762), rgb(0x9f8d78), rgb(0x6f5d49)}, 5, 1, true, 400); });
  surface("floorboards", [=](Surface& s) { boards(s, 2, 16, 2, {rgb(0x7a5535), rgb(0x8d6440), rgb(0x9a7049), rgb(0x84593a)}, 2.4f, 0.35f, false, 420); });
  // one plank wide as you like: what beams, crates and stocks are cut from. Pale, to be tinted
  surface("wood", [=](Surface& s) {
    s.size = 1;
    paint([&](int x, int y, float u, float v) {
      float ring, fib = grainAt(u, v, 26, 5, 440, ring), broad = fbm(u, v, 3, 2, 3, 0.5f, 445);
      Cell k = cells(u, v, 5, 3, 447);
      float kr = std::sqrt(k.x * k.x * 40000 + k.y * k.y * 28000), knot = idf(k.id) < 0.28f ? sat(1 - kr / (14 + 14 * idf(k.id, 1))) : 0;
      s.h.row(y)[x] = fib * 0.45f + ring * 0.35f - knot * 0.5f;
      vec3 c = mix(rgb(0xb08d63), rgb(0xcdaa7c), 0.5f + 0.35f * broad + 0.25f * (ring - 0.5f)) * (1 + 0.12f * fib);
      s.set(x, y, mix(c, rgb(0x6d4a2e), knot * 0.75f));
      s.rough.row(y)[x] = 0.72f + 0.08f * fib;
    });
    grime(s, 3, 0.6f, {0.68f, 0.6f, 0.52f}, 0.5f, 0.05f);
  });
  // painted boards, the paint gone thin along the grain and at the edges. White, to be tinted
  surface("woodpaint", [=](Surface& s) {
    s.size = 1.2f;
    paint([&](int x, int y, float u, float v) {
      float ring, fib = grainAt(u, v, 30, 9, 460, ring), a = fbm(u, v, 5, 5, 0.6f, 465), run = fbm(u, v, 80, 5, 3, 0.6f, 466);
      float bare = smooth(0.42f, 0.5f, a * 0.8f + run * 0.55f + 0.04f), edge = smooth(0.34f, 0.42f, a * 0.8f + run * 0.55f + 0.04f) * (1 - bare);
      s.h.row(y)[x] = fib * 0.3f + ring * 0.18f - bare * 0.7f + edge * 0.18f;
      vec3 p = rgb(0xd8d6d0) * (1 + 0.05f * fib + 0.05f * a), w = mix(rgb(0x7f6a55), rgb(0x9c866d), ring) * (1 + 0.15f * fib);
      s.set(x, y, mix(p, w, bare));
      s.rough.row(y)[x] = mixf(0.5f + 0.06f * fib, 0.85f, bare);
    });
    grime(s, 4, 0.6f, {0.7f, 0.66f, 0.6f}, 0.45f, 0.04f);
  });
  surface("clapboard", [=](Surface& s) {
    s.size = 2;
    paint([&](int x, int y, float u, float v) {
      float q = v * 14, f = q - std::floor(q);  // (v runs up a wall: each board stands proud at its foot)
      float ring, fib = grainAt(v, u, 40, mix32(0, (int)std::floor(q), 470), 471, ring), a = fbm(u, v, 5, 5, 0.6f, 475), bare = smooth(0.44f, 0.52f, a + 0.3f * fib);
      s.h.row(y)[x] = (1 - f) * 13 + (f < 0.05f ? -8 * (1 - f / 0.05f) : 0) + fib * 0.4f - bare * 0.6f;
      vec3 p = rgb(0xdad8d2) * (1 + 0.05f * fib) * (f > 0.93f ? 0.62f : 1);
      s.set(x, y, mix(p, rgb(0x8b7a67) * (1 + 0.15f * fib), bare));
      s.rough.row(y)[x] = mixf(0.55f, 0.85f, bare);
    });
    grime(s, 5, 3, {0.7f, 0.66f, 0.6f}, 0.4f);
  });
  surface("panel", [=](Surface& s) {
    s.size = 2.4f;
    paint([&](int x, int y, float u, float v) {
      float q = u * 4;
      int c = (int)std::floor(q);
      float ring, fib = grainAt(u, v, 60, mix32(c, 0, 480), 481 + c, ring), dx = std::min(q - c, c + 1 - q) * 600, dv = std::min(v, 1 - v) * 2400, e = std::min(dx, dv);
      float fig = fbm(u + 0.02f * fib, v, 8, 2, 4, 0.5f, 485 + c);
      s.h.row(y)[x] = fib * 0.05f - sat(1 - e / 4) * 7;
      vec3 w = mix(rgb(0x5d3823), rgb(0x87573a), 0.5f + 0.5f * fig + 0.2f * (ring - 0.5f)) * (0.93f + 0.14f * idf(mix32(c, 1, 480))) * (1 + 0.08f * fib);
      s.set(x, y, w * (1 - sat(1 - e / 5) * 0.65f));
      s.rough.row(y)[x] = 0.36f + 0.05f * fib;
    });
  });
  surface("parquet", [=](Surface& s) {
    s.size = 1.6f;
    paint([&](int x, int y, float u, float v) {
      // herringbone: blocks four times as long as they are wide
      const int K = 16;
      float X = u * K, Y = v * K;
      int ix = (int)std::floor(X), iy = (int)std::floor(Y), d = wrap(ix - iy, 8);
      bool flat = d < 4;
      float along, across;
      u32 id;
      if (flat) { along = X - ix + d; across = Y - iy; id = mix32(wrap(ix - d, K), wrap(iy, K), 500); }
      else { int e = wrap(iy - ix, 8) % 4; along = Y - iy + (3 - (d - 4)); across = X - ix; e = 3 - (d - 4); id = mix32(wrap(ix, K), wrap(iy - e, K) + 64, 500); }
      float mm = 100, e = std::min(std::min(along, 4 - along), std::min(across, 1 - across)) * mm;
      float ring, fib = flat ? grainAt(v, u, 60, id, 505, ring) : grainAt(u, v, 60, id, 505, ring);
      s.h.row(y)[x] = (idf(id, 1) - 0.5f) * 0.5f - sat(1 - e / 1.6f) * 1.2f + fib * 0.08f;
      vec3 w = pickMix({rgb(0x74502f), rgb(0x8f6840), rgb(0xa67c50), rgb(0x835b38)}, idf(id, 2)) * (0.88f + 0.22f * idf(id, 3)) * (0.93f + 0.12f * ring) * (1 + 0.1f * fib);
      s.set(x, y, w * (1 - sat(1 - e / 1.8f) * 0.55f));
      s.rough.row(y)[x] = 0.34f + 0.1f * smooth(-0.2f, 0.5f, fbm(u, v, 4, 4, 0.55f, 509));
    });
  });
  // ---------------------------------------------------------------- roofs, sheet, metal
  surface("rooftile", [](Surface& s) {
    s.size = 2;
    paint([&](int x, int y, float u, float v) {
      const int C = 10, R = 6;
      float q = u * C, w = v * R + 0.03f * std::sin(q * TAU);
      int c = (int)std::floor(q), r = (int)std::floor(w);
      float a = q - c, f = w - r;
      bool top = a < 0.62f;  // a cover tile over the trough between two
      float t = top ? a / 0.62f * 2 - 1 : (a - 0.62f) / 0.38f * 2 - 1;
      u32 id = mix32(wrap(c, C) * 2 + top, wrap(r, R), 520);
      float prof = top ? std::sqrt(sat(1 - t * t)) * 46 : -std::sqrt(sat(1 - t * t)) * 14, g = fbm(u, v, 120, 3, 0.6f, 521), m = fbm(u, v, 18, 4, 0.6f, 522);
      s.h.row(y)[x] = prof + (1 - f) * 16 + (idf(id) - 0.5f) * 5 + g * 0.8f - (f > 0.965f ? 6 : 0);
      vec3 k = pickMix({rgb(0x8c4a30), rgb(0xa65b3b), rgb(0xb87150), rgb(0x9a5238), rgb(0xc0835f)}, idf(id, 1)) * (0.85f + 0.3f * idf(id, 2)) * (1 + 0.1f * g + 0.12f * m);
      float lichen = smooth(0.3f, 0.5f, m + 0.25f * g);
      s.set(x, y, mix(k, rgb(0x8e8a6c), lichen * 0.5f) * (top ? 1.0f : 0.7f) * (f < 0.06f ? 0.75f : 1));
      s.rough.row(y)[x] = 0.88f;
    });
    grime(s, 7, 14, {0.5f, 0.45f, 0.4f}, 0.6f, 0.08f);
  });
  surface("shingles", [](Surface& s) {
    s.size = 2;
    paint([&](int x, int y, float u, float v) {
      Brick b = brickAt(u, v, 2000, 11, 14, 4, 530);
      float f = 0.5f + b.y / (2000.0f / 14), g = fbm(u, v, 200, 2, 0.6f, 531), m = fbm(u, v, 12, 5, 0.6f, 532);
      s.h.row(y)[x] = (1 - f) * 7 + (idf(b.id) - 0.5f) * 1.6f + g * 0.8f - (b.edge < 0 ? 4 : 0);
      vec3 k = pickMix({rgb(0x3c3a39), rgb(0x4c4845), rgb(0x57504a), rgb(0x45413e)}, idf(b.id, 1)) * (1 + 0.18f * g + 0.12f * m);
      s.set(x, y, k * (f > 0.93f ? 0.55f : 1));
      s.rough.row(y)[x] = 0.92f;
    });
    grime(s, 5, 4, {0.6f, 0.58f, 0.55f}, 0.45f, 0.1f);
  });
  auto rustAt = [](float u, float v, u32 seed) {
    float a = fbm(u, v, 7, 6, 0.62f, seed), b = fbm(u, v, 40, 4, 0.6f, seed + 7);
    vec3 c = pickMix({rgb(0x3b2119), rgb(0x5d3020), rgb(0x7c4325), rgb(0x9a5a2e), rgb(0xb0743f)}, 0.5f + 0.55f * a + 0.25f * b);
    return c;
  };
  surface("tin", [=](Surface& s) {
    s.size = 2;
    Img scr = scratches(90, 0.03f, 0.25f, 1.1f, PI / 2, 0.5f, 540);
    paint([&](int x, int y, float u, float v) {
      const int W = 24;
      float ph = u * W, wave = std::sin(ph * TAU), a = fbm(u, v, 4, 5, 0.55f, 541), g = fbm(u, v, 160, 2, 0.6f, 542), run = fbm(u, v, 60, 3, 4, 0.6f, 543);
      float seam = std::min(std::fabs(u - 0.02f), std::fabs(u - 0.52f)) * 2000;
      float sv = std::fabs(v * 4 - std::floor(v * 4) - 0.5f) * 500, su = std::fabs(ph * 0.25f - std::floor(ph * 0.25f) - 0.0625f) * 4 / W * 2000, bolt = sat(1.3f - std::sqrt(su * su + sv * sv) / 7);
      float rust = smooth(0.2f, 0.46f, a * 0.75f + run * 0.5f + bolt * 0.35f + (seam < 14 ? 0.12f : 0));
      s.h.row(y)[x] = wave * 8.5f + a * 1.2f + (seam < 6 ? 1.2f : 0) + bolt * 3 + rust * g * 0.6f;
      vec3 z = mix(rgb(0x8f979b), rgb(0xb3babd), 0.5f + 0.5f * fbm(u, v, 26, 3, 0.55f, 545)) * (1 + 0.04f * g + 0.15f * scr.row(y)[x]);
      s.set(x, y, mix(z, rustAt(u, v, 546), rust));
      s.rough.row(y)[x] = mixf(0.46f + 0.05f * g, 0.9f, rust);
      s.metal.row(y)[x] = mixf(0.75f, 0.05f, rust);
    });
    grime(s, 8, 9, {0.6f, 0.56f, 0.52f}, 0.45f, 0.05f);
  });
  // steel under paint. Pale, to be tinted
  surface("metal", [](Surface& s) {
    s.size = 1.5f;
    Img scr = scratches(170, 0.01f, 0.12f, 1.0f, 0.3f, 3.1f, 560), deep = scratches(24, 0.03f, 0.16f, 1.6f, 0.2f, 3.1f, 561);
    paint([&](int x, int y, float u, float v) {
      float a = fbm(u, v, 3, 5, 0.55f, 562), peel = fbm(u, v, 110, 2, 0.5f, 563), b = fbm(u, v, 16, 5, 0.62f, 564);
      float chip = smooth(0.47f, 0.5f, b + 0.12f * a) , sc = scr.row(y)[x], dp = smooth(0.3f, 0.7f, deep.row(y)[x]);
      float bare = std::max(chip, dp);
      s.h.row(y)[x] = a * 0.7f + peel * 0.06f - bare * 0.28f - sc * 0.06f;
      vec3 p = rgb(0xc4c6c6) * (1 + 0.05f * a + 0.03f * peel) * (1 + 0.07f * sc), m = mix(rgb(0x4d4541), rgb(0x73604f), 0.5f + 0.5f * peel);
      s.set(x, y, mix(p, m, bare * 0.85f));
      s.rough.row(y)[x] = mixf(0.42f + 0.08f * a + 0.1f * sc, 0.62f, bare);
      s.metal.row(y)[x] = bare * 0.6f;
    });
    grime(s, 5, 0.35f, {0.62f, 0.58f, 0.54f}, 0.4f);
  });
  surface("steel", [](Surface& s) {
    s.size = 0.8f;
    Img scr = scratches(260, 0.02f, 0.2f, 0.9f, 0, 0.35f, 580);
    paint([&](int x, int y, float u, float v) {
      float brush = fbm(u, v, 5, 260, 2, 0.6f, 581), a = fbm(u, v, 4, 5, 0.6f, 582), sm = smooth(0.1f, 0.5f, a);
      s.h.row(y)[x] = brush * 0.02f + a * 0.05f - scr.row(y)[x] * 0.03f;
      s.set(x, y, rgb(0xbcbab6) * (1 + 0.05f * brush + 0.06f * scr.row(y)[x]) * mixf(1, 0.86f, sm));
      s.rough.row(y)[x] = 0.33f + 0.05f * brush + 0.15f * sm;
      s.metal.row(y)[x] = 1;
    });
  });
  surface("rust", [=](Surface& s) {
    s.size = 1.5f;
    paint([&](int x, int y, float u, float v) {
      float a = fbm(u, v, 7, 6, 0.62f, 600), g = fbm(u, v, 150, 3, 0.65f, 601), flake = smooth(0.12f, 0.2f, a);
      s.h.row(y)[x] = a * 1.2f + g * 0.5f + flake * 0.8f;
      s.set(x, y, rustAt(u, v, 600) * (1 + 0.16f * g));
      s.rough.row(y)[x] = 0.9f + 0.05f * g;
      s.metal.row(y)[x] = 0.08f;
    });
    grime(s, 4, 0.8f, {0.55f, 0.5f, 0.48f}, 0.5f, 0.1f);
  });
  // ---------------------------------------------------------------- floors and ceilings indoors
  surface("tiles", [](Surface& s) {
    s.size = 2.4f;
    paint([&](int x, int y, float u, float v) {
      const int K = 4;
      float X = u * K, Y = v * K;
      int c = (int)std::floor(X), r = (int)std::floor(Y);
      u32 id = mix32(wrap(c, K), wrap(r, K), 620);
      float e = std::min(std::min(X - c, c + 1 - X), std::min(Y - r, r + 1 - Y)) * 600;
      float ox = idf(id, 1) * 0.7f, oy = idf(id, 2) * 0.7f, w = fbm(u + ox, v + oy, 3, 5, 0.55f, 621);
      float vein = std::pow(sat(1 - std::fabs(fbm(u + ox + 0.05f * w, v + oy, 4, 5, 0.55f, 622)) * 7), 3.0f), cloud = 0.5f + 0.5f * w, g = fbm(u, v, 200, 2, 0.6f, 623);
      bool dark = (c + r) & 1;
      vec3 k = dark ? mix(rgb(0x8d8375), rgb(0xa2978a), cloud) : mix(rgb(0xc9c0b1), rgb(0xe0d8ca), cloud);
      k = mix(k, k * vec3(0.78f, 0.73f, 0.68f), vein * 0.6f) * (0.97f + 0.05f * idf(id, 3)) * (1 + 0.015f * g);
      float grout = sat(1.4f - e / 1.8f);
      s.h.row(y)[x] = (idf(id, 4) - 0.5f) * 0.3f - grout * 1.4f;
      s.set(x, y, mix(k, rgb(0x6e675e), grout));
      s.rough.row(y)[x] = mixf(0.17f + 0.16f * smooth(-0.1f, 0.5f, fbm(u, v, 5, 5, 0.6f, 625)), 0.9f, grout);
    });
  });
  surface("terrazzo", [](Surface& s) {
    s.size = 2;
    paint([&](int x, int y, float u, float v) {
      float g = fbm(u, v, 180, 2, 0.6f, 640), a = fbm(u, v, 4, 5, 0.55f, 641);
      vec3 k = rgb(0xb9b6ac) * (1 + 0.04f * a + 0.03f * g);
      for (int L = 0; L < 2; L++) {
        Cell c = cells(u, v, L ? 60 : 110, L ? 60 : 110, 642 + L);
        float R = 0.18f + 0.22f * idf(c.id, 1), d = c.d + 0.1f * grad2(u, v, 300, 300, 645);
        if (idf(c.id) < 0.55f && d < R) k = mix(k, pickMix({rgb(0x6c675f), rgb(0xdedad0), rgb(0x9d8672), rgb(0x86837c), rgb(0xcfc5b2)}, idf(c.id, 2)), smooth(R, R - 0.06f, d) * 0.85f);
      }
      float e = std::min(std::min(u, 1 - u), std::min(v, 1 - v)) * 2000, strip = sat(1.6f - e / 2);
      s.h.row(y)[x] = a * 0.2f - strip * 0.4f;
      s.set(x, y, mix(k, rgb(0x8f8260), strip));
      s.rough.row(y)[x] = 0.24f + 0.16f * smooth(0, 0.5f, a);
    });
  });
  surface("ceiling", [](Surface& s) {
    s.size = 2.4f;
    paint([&](int x, int y, float u, float v) {
      const int K = 4;
      float X = u * K, Y = v * K;
      int c = (int)std::floor(X), r = (int)std::floor(Y);
      u32 id = mix32(wrap(c, K), wrap(r, K), 660);
      float e = std::min(std::min(X - c, c + 1 - X), std::min(Y - r, r + 1 - Y)) * 600;
      Cell p = cells(u, v, 210, 210, 661);
      float hole = idf(p.id) < 0.4f ? sat(1 - p.d / (0.2f + 0.3f * idf(p.id, 1))) : 0, g = fbm(u, v, 200, 2, 0.6f, 662), damp = idf(id) < 0.14f ? smooth(0.05f, 0.25f, fbm(u, v, 9, 4, 0.55f, 663)) : 0;
      bool bar = e < 12;
      s.h.row(y)[x] = bar ? 6 : e < 18 ? -2 : 0.4f * g - hole * 2.2f;
      vec3 k = rgb(0xd6d4cc) * (1 + 0.03f * g) * (1 - hole * 0.35f) * (0.97f + 0.05f * idf(id, 2));
      k = mix(k, rgb(0xb59a6b), damp * 0.55f);
      s.set(x, y, bar ? rgb(0xdcdcd8) : e < 16 ? k * 0.6f : k);
      s.rough.row(y)[x] = bar ? 0.45f : 0.95f;
    });
  });
  surface("carpet", [](Surface& s) {
    s.size = 1.2f;
    paint([&](int x, int y, float u, float v) {
      Cell c = cells(u, v, 200, 200, 680, 0.7f);
      float a = fbm(u, v, 4, 4, 0.55f, 681), l = sat(1 - c.d * 1.5f);
      s.h.row(y)[x] = l * 2 + a * 0.6f;
      s.set(x, y, rgb(0xb9b6b0) * (0.62f + 0.42f * l) * (0.86f + 0.28f * idf(c.id)) * (1 + 0.08f * a));
      s.rough.row(y)[x] = 0.98f;
    });
  });
  surface("marble", [](Surface& s) {
    s.size = 2.4f;
    paint([&](int x, int y, float u, float v) {
      float w = fbm(u, v, 3, 5, 0.55f, 700), v1 = std::pow(sat(1 - std::fabs(fbm(u + 0.08f * w, v + 0.05f * w, 3, 6, 0.55f, 701)) * 6), 4.0f), v2 = std::pow(sat(1 - std::fabs(fbm(u, v + 0.1f * w, 7, 5, 0.55f, 702)) * 8), 4.0f);
      vec3 k = mix(rgb(0xe6e2db), rgb(0xd6d1c9), 0.5f + 0.5f * w);
      s.set(x, y, mix(mix(k, rgb(0x8c8781), v1 * 0.6f), rgb(0xa89d8c), v2 * 0.35f));
      s.rough.row(y)[x] = 0.16f + 0.06f * w;
    });
  });
  // ---------------------------------------------------------------- snow, ice, rock
  surface("snow", [](Surface& s) {
    s.size = 4;
    paint([&](int x, int y, float u, float v) {
      float a = fbm(u, v, 3, 5, 0.5f, 720), w = fbm(u + 0.03f * a, v, 8, 26, 4, 0.5f, 721), g = fbm(u, v, 240, 2, 0.6f, 722);
      s.h.row(y)[x] = a * 26 + w * 5 + g * 0.8f;
      float k = 0.93f + 0.03f * a + 0.02f * g;
      s.set(x, y, vec3(k * 0.965f, k * 0.985f, k));
      s.rough.row(y)[x] = 0.72f + 0.1f * g;
    });
    grime(s, 9, 8, {0.86f, 0.9f, 0.97f}, 0.6f);
  });
  surface("snow_track", [](Surface& s) {
    s.size = 3;
    paint([&](int x, int y, float u, float v) {
      float a = fbm(u, v, 3, 5, 0.5f, 730), b = fbm(u, v, 34, 4, 0.6f, 731), g = fbm(u, v, 240, 2, 0.6f, 732), wob = fbm(u, v, 2, 3, 0.5f, 733) * 0.04f;
      float q = u + wob, rut = 0;
      for (float c : {0.18f, 0.38f, 0.63f, 0.86f}) rut = std::max(rut, sat(1.2f - std::fabs(q - c) / 0.05f));
      float tread = rut * (std::fabs(std::fmod(v * 40 + std::fabs(q * 22 - std::floor(q * 22) - 0.5f) * 2, 1.0f) - 0.5f) < 0.27f ? 1.0f : 0.0f);
      s.h.row(y)[x] = a * 12 + b * 5 - rut * 12 + tread * 7 + g;
      float k = 0.8f + 0.05f * a + 0.06f * b - rut * 0.07f + tread * 0.03f;
      s.set(x, y, vec3(k * 0.95f, k * 0.975f, k));
      s.rough.row(y)[x] = 0.62f - rut * 0.12f;
    });
    grime(s, 6, 6, {0.75f, 0.79f, 0.86f}, 0.6f);
  });
  surface("ice", [](Surface& s) {
    s.size = 4;
    paint([&](int x, int y, float u, float v) {
      float w = fbm(u, v, 5, 4, 0.55f, 740) * 0.03f, a = fbm(u, v, 3, 5, 0.55f, 741);
      Cell c = cells(u + w, v - w, 5, 5, 742), d = cells(u - w, v + w, 13, 13, 743);
      float cr = sat(1 - c.edge / 0.03f), cr2 = sat(1 - d.edge / 0.03f) * smooth(0, 0.3f, a), haze = smooth(-0.1f, 0.5f, fbm(u, v, 9, 5, 0.6f, 744));
      s.h.row(y)[x] = a * 1.5f - cr * 1.5f;
      vec3 k = mix(rgb(0x6f97ab), rgb(0xa9cad6), 0.5f + 0.5f * a);
      s.set(x, y, mix(k, rgb(0xe8f3f7), sat(cr * 0.8f + cr2 * 0.4f + haze * 0.35f)));
      s.rough.row(y)[x] = 0.08f + 0.35f * haze + 0.3f * cr;
    });
  });
  auto rock = [](Surface& s, vec3 lo, vec3 hi, float bands, u32 seed) {
    s.size = 4;
    paint([&](int x, int y, float u, float v) {
      float w = fbm(u, v, 3, 5, 0.55f, seed), st = fbm(u + 0.05f * w, v + 0.08f * w, 3, 14, 5, 0.58f, seed + 1), r = ridged(u + 0.04f * w, v, 5, 6, 0.55f, seed + 2), g = fbm(u, v, 160, 3, 0.62f, seed + 3);
      Cell c = cells(u + 0.05f * w, v + 0.05f * st, 7, 9, seed + 4);
      float cut = sat(1 - c.edge / 0.05f);
      float face = smooth(0.0f, 0.25f, fbm(u, v, 4, 3, 0.5f, seed + 6));
      cut *= 0.25f + 0.75f * face;
      s.h.row(y)[x] = w * 70 + st * 38 * bands + r * 46 + g * 3 - cut * 14 + (idf(c.id) - 0.5f) * 20;
      vec3 k = mix(lo, hi, sat(0.45f + 0.5f * st + 0.25f * w)) * (1 + 0.12f * g);
      s.set(x, y, k * (1 - cut * 0.28f) * (0.93f + 0.14f * idf(c.id, 1)));
      s.rough.row(y)[x] = 0.88f;
    });
    grime(s, 9, 16, {0.55f, 0.52f, 0.5f}, 0.65f, 0.14f);
  };
  surface("rock", [=](Surface& s) { rock(s, rgb(0x6d665d), rgb(0x9f968a), 1, 760); });
  surface("slate", [=](Surface& s) { rock(s, rgb(0x4d5359), rgb(0x7e868d), 1.3f, 780); });
  // ---------------------------------------------------------------- what is soft
  auto weave = [](Surface& s, float size, int threads, float mm, vec3 c, float vary, u32 seed) {
    s.size = size;
    paint([&](int x, int y, float u, float v) {
      float X = u * threads, Y = v * threads;
      int i = (int)std::floor(X), j = (int)std::floor(Y);
      float a = X - i - 0.5f, b = Y - j - 0.5f, wa = idf(mix32(i, 0, seed)), wb = idf(mix32(0, j, seed + 1));
      bool over = (i + j) & 1;
      float t = over ? std::sqrt(sat(1 - 3.4f * a * a)) * (0.75f + 0.25f * std::cos(b * PI)) : std::sqrt(sat(1 - 3.4f * b * b)) * (0.75f + 0.25f * std::cos(a * PI));
      float g = fbm(u, v, 200, 2, 0.6f, seed + 2), br = fbm(u, v, 4, 5, 0.55f, seed + 3);
      s.h.row(y)[x] = t * mm + br * mm * 1.2f;
      s.set(x, y, c * (0.5f + 0.52f * t) * (1 - vary / 2 + vary * (over ? wa : wb)) * (1 + 0.07f * g + 0.07f * br));
      s.rough.row(y)[x] = 0.94f;
    });
  };
  surface("cloth", [=](Surface& s) { weave(s, 0.35f, 170, 0.28f, rgb(0xcfccc4), 0.12f, 800); });
  surface("canvas", [=](Surface& s) { weave(s, 0.5f, 128, 0.7f, rgb(0xcbc4b4), 0.2f, 810); });
  surface("burlap", [=](Surface& s) { weave(s, 0.5f, 84, 1.4f, rgb(0xa98e66), 0.35f, 820); });
  // (a fine grain, for rubber, plastic and grips: grey, to be tinted)
  surface("rubber", [](Surface& s) {
    s.size = 0.5f;
    Img scr = scratches(60, 0.02f, 0.12f, 1.0f, 0, 3.1f, 840);
    paint([&](int x, int y, float u, float v) {
      Cell c = cells(u, v, 150, 150, 841);
      float a = fbm(u, v, 4, 5, 0.55f, 842), l = smooth(0.0f, 0.3f, c.edge);
      s.h.row(y)[x] = l * 0.07f + a * 0.1f - scr.row(y)[x] * 0.05f;
      s.set(x, y, rgb(0xc2c0bc) * (0.93f + 0.07f * l) * (1 + 0.05f * a + 0.06f * scr.row(y)[x]));
      s.rough.row(y)[x] = 0.6f + 0.08f * a;
    });
  });
  surface("cardboard", [](Surface& s) {
    s.size = 0.8f;
    paint([&](int x, int y, float u, float v) {
      float rib = std::sin(u * 130 * TAU), g = fbm(u, v, 150, 3, 0.6f, 860), a = fbm(u, v, 4, 5, 0.55f, 861), fib = fbm(u, v, 40, 160, 3, 0.6f, 862);
      s.h.row(y)[x] = rib * 0.05f + a * 0.7f + g * 0.05f;
      s.set(x, y, rgb(0xb08d62) * (1 + 0.025f * rib + 0.06f * g + 0.08f * a + 0.06f * fib));
      s.rough.row(y)[x] = 0.9f;
    });
  });
  surface("hay", [=](Surface& s) {
    s.size = 0.9f;
    paint([&](int x, int y, float, float) { s.set(x, y, rgb(0x4a3a1e)); s.h.row(y)[x] = -8; s.rough.row(y)[x] = 0.95f; });
    strokes(s, 9000, 0.05f, 0.2f, 1.9f, 0, 0.8f, {rgb(0x9c7f3f), rgb(0xb9994f), rgb(0xcdb06a), rgb(0x8a6d33)}, 16, 880);
  });
  surface("bark", [](Surface& s) {
    s.size = 1.2f;
    paint([&](int x, int y, float u, float v) {
      float w = fbm(u, v, 5, 4, 0.55f, 900) * 0.03f, r = 1 - std::fabs(fbm(u + w, v, 16, 4, 4, 0.55f, 901)) * 3.2f, g = fbm(u, v, 120, 3, 0.62f, 902);
      s.h.row(y)[x] = -std::pow(sat(r), 3.0f) * 16 + g * 2;
      s.set(x, y, mix(rgb(0x6f5b48), rgb(0x2c221a), std::pow(sat(r), 2.0f)) * (1 + 0.2f * g));
      s.rough.row(y)[x] = 0.95f;
    });
  });
  // painted on the ground, and half worn off again. Pale, to be tinted
  surface("roadpaint", [](Surface& s) {
    s.size = 2;
    paint([&](int x, int y, float u, float v) {
      Cell c = cells(u, v, 150, 150, 920);
      float a = fbm(u, v, 5, 6, 0.62f, 921), st = sat(1 - c.d / 0.62f), gone = smooth(0.2f, 0.36f, a + 0.16f * st);
      s.h.row(y)[x] = a * 2 + st * 1.6f - gone * 0.4f;
      s.set(x, y, mix(rgb(0xdedbd2) * (0.94f + 0.08f * st), rgb(0x6c665b) * (0.8f + 0.4f * idf(c.id)), gone));
      s.rough.row(y)[x] = mixf(0.6f, 0.92f, gone);
    });
    grime(s, 5, 2, {0.7f, 0.66f, 0.6f}, 0.4f);
  });
  surface("stripes", [](Surface& s) {
    s.size = 1;
    paint([&](int x, int y, float u, float v) {
      float a = fbm(u, v, 6, 6, 0.62f, 940), q = (u + v) * 4, f = std::fabs(q - std::floor(q) - 0.5f), wear = smooth(0.3f, 0.42f, a);
      vec3 k = mix(rgb(0x1b1a18), rgb(0xd9a51f), smooth(0.24f, 0.256f, f));
      s.h.row(y)[x] = -wear * 0.3f;
      s.set(x, y, mix(k * (1 + 0.08f * a), rgb(0x6b645c), wear * 0.85f));
      s.rough.row(y)[x] = mixf(0.5f, 0.75f, wear);
    });
  });
  auto camo = [](const char* name, std::vector<vec3> c, u32 seed) {
    surface(name, [=](Surface& s) {
      s.size = 3.2f;
      paint([&](int x, int y, float u, float v) {
        auto blot = [&](u32 k, int p) { float a = u + fbm(u, v, p * 2, 3, 0.5f, seed + k) * 0.05f; return fbm(a, v + fbm(u, v, p * 2, 3, 0.5f, seed + k + 1) * 0.05f, p, p, 3, 0.45f, seed + k + 2); };
        vec3 k = c[0];
        if (blot(0, 4) > 0.02f) k = c[1];
        if (blot(10, 5) > 0.16f) k = c[2];
        if (blot(20, 7) > 0.27f) k = c[3];
        float a = fbm(u, v, 5, 5, 0.6f, seed + 30), g = fbm(u, v, 200, 2, 0.6f, seed + 31), chip = smooth(0.47f, 0.5f, fbm(u, v, 22, 5, 0.62f, seed + 32));
        s.h.row(y)[x] = a * 0.4f + g * 0.05f - chip * 0.25f;
        s.set(x, y, mix(k * (1 + 0.06f * a + 0.05f * g), rgb(0x4a423b), chip * 0.8f));
        s.rough.row(y)[x] = 0.72f + 0.05f * g;
      });
    });
  };
  camo("camo_wood", {rgb(0x5a6040), rgb(0x3e4a2e), rgb(0x4d3c2b), rgb(0x1f2019)}, 1100);
  camo("camo_sand", {rgb(0xb59f78), rgb(0xa08a63), rgb(0x8b7553), rgb(0xc9b893)}, 1140);
  camo("camo_grey", {rgb(0x8d9194), rgb(0x6d7276), rgb(0x55595d), rgb(0xaab0b4)}, 1180);
  // what is inside a wall
  surface("broken", [](Surface& s) {
    s.size = 1.2f;
    paint([&](int x, int y, float u, float v) {
      float w = fbm(u, v, 6, 4, 0.55f, 1200) * 0.05f, a = fbm(u, v, 5, 6, 0.62f, 1201), g = fbm(u, v, 150, 3, 0.62f, 1202);
      Cell c = cells(u + w, v - w, 15, 15, 1203, 0.95f), d = cells(u - w, v + w, 46, 46, 1204, 0.95f);
      float t = (idf(c.id) - 0.5f) * (c.x * (idf(c.id, 1) - 0.5f) + c.y * (idf(c.id, 2) - 0.5f)) * 5, st = idf(d.id) < 0.4f ? sat(1 - d.d / 0.5f) : 0;
      s.h.row(y)[x] = a * 16 + (idf(c.id, 3) - 0.5f) * 16 + t * 10 + g * 2.4f + st * 3.5f - sat(1 - c.edge / 0.05f) * 3;
      s.set(x, y, mix(rgb(0xa59c90), rgb(0xc4bbad), 0.5f + 0.5f * a) * (0.82f + 0.3f * idf(c.id, 4)) * (1 + 0.14f * g) * (1 + st * (idf(d.id, 1) - 0.5f) * 0.6f));
      s.rough.row(y)[x] = 0.94f;
    });
    grime(s, 7, 6, {0.55f, 0.5f, 0.45f}, 0.6f, 0.12f);
  });
  surface("splinter", [](Surface& s) {
    s.size = 0.8f;
    paint([&](int x, int y, float u, float v) {
      float a = fbm(u, v, 70, 5, 4, 0.6f, 1220), b = fbm(u, v, 18, 2, 4, 0.6f, 1221), g = fbm(u, v, 200, 40, 2, 0.6f, 1222);
      s.h.row(y)[x] = a * 5 + b * 9 + g;
      s.set(x, y, mix(rgb(0xb98f5d), rgb(0xe0bb86), 0.5f + 0.5f * a) * (1 + 0.15f * b + 0.1f * g));
      s.rough.row(y)[x] = 0.88f;
    });
    grime(s, 5, 4, {0.5f, 0.4f, 0.3f}, 0.6f, 0.1f);
  });
  // one plain colour with the least of a grain in it (what is drawn as one plain colour now)
  surface("plain", [](Surface& s) {
    s.size = 1;
    paint([&](int x, int y, float u, float v) {
      float a = fbm(u, v, 4, 5, 0.55f, 960), g = fbm(u, v, 160, 2, 0.6f, 961);
      s.h.row(y)[x] = g * 0.05f + a * 0.2f;
      s.set(x, y, rgb(0xc8c8c8) * (1 + 0.04f * a + 0.025f * g));
      s.rough.row(y)[x] = 0.62f + 0.08f * a;
    });
  });
  // ---------------------------------------------------------------- what has holes in it
  surface("bars", [](Surface& s) {
    s.size = 0.9f; s.cut = true;
    paint([&](int x, int y, float u, float v) {
      const int K = 7;
      float q = u * K, d = std::fabs(q - std::floor(q) - 0.5f) * 900 / K, R = 11, up = d < R ? std::sqrt(1 - d * d / R / R) : 0, w = v * 1.0f, dv = std::fabs(w - std::floor(w) - 0.5f) * 900, rail = dv < 24 ? 1.0f : 0.0f;
      float a = fbm(u, v, 5, 5, 0.6f, 980), chip = smooth(0.35f, 0.42f, a);
      s.alpha.row(y)[x] = d < R + 0.6f || rail > 0 ? 1.0f : 0.0f;
      s.h.row(y)[x] = std::max(up * R, rail * 6);
      s.set(x, y, mix(rgb(0x8f948f), rgb(0x5c4030), chip) * (0.75f + 0.25f * std::max(up, rail)));
      s.rough.row(y)[x] = mixf(0.45f, 0.85f, chip); s.metal.row(y)[x] = 0.3f;
    });
  });
  surface("mesh", [](Surface& s) {
    s.size = 0.8f; s.cut = true;
    paint([&](int x, int y, float u, float v) {
      const int K = 12;
      float p = (u + v) * K, q = (u - v) * K, a = std::fabs(p - std::floor(p) - 0.5f), b = std::fabs(q - std::floor(q) - 0.5f), d = std::min(a, b) * 800 / K * 0.707f;
      s.alpha.row(y)[x] = d < 2.6f ? 1.0f : 0.0f;
      s.h.row(y)[x] = d < 2.6f ? std::sqrt(1 - d * d / 6.8f) * 2.6f : 0;
      s.set(x, y, rgb(0x9aa0a2) * (0.8f + 0.2f * sat(1 - d / 2.6f)));
      s.rough.row(y)[x] = 0.5f; s.metal.row(y)[x] = 0.7f;
    });
  });
  surface("leaves", [](Surface& s) {
    s.size = 1.2f; s.cut = true;
    paint([&](int x, int y, float, float) { s.alpha.row(y)[x] = 0; s.set(x, y, rgb(0x394a20)); s.rough.row(y)[x] = 0.6f; });
    Rng r(1000);
    for (int k = 0; k < 900; k++) {
      float cx = r.f() * N, cy = r.f() * N, a = r.f() * TAU, L = r.f(20, 42), W = L * r.f(0.32f, 0.5f), top = k / 900.0f;
      vec3 c = pickMix({rgb(0x33471d), rgb(0x4b6428), rgb(0x64803a), rgb(0x3f5522), rgb(0x7f9448)}, r.f()) * (0.5f + 0.6f * top);
      float ca = std::cos(a), sa = std::sin(a);
      int R = (int)L + 1;
      for (int j = -R; j <= R; j++) for (int i = -R; i <= R; i++) {
        float t = (i * ca + j * sa) / L, w = (-i * sa + j * ca) / W;
        if (t < -1 || t > 1) continue;
        float lim = std::sqrt(1 - t * t) * (1 - 0.35f * (t + 1) / 2);
        if (std::fabs(w) > lim) continue;
        int X = wrap((int)cx + i, N), Y = wrap((int)cy + j, N);
        float vein = std::fabs(w) < 0.05f ? 1.2f : 1.0f, shade = 0.85f + 0.3f * (w > 0 ? w : -w * 0.4f);
        s.set(X, Y, c * vein * shade);
        s.alpha.row(Y)[X] = 1;
        s.h.row(Y)[X] = top * 14 + std::fabs(w) * 3;
      }
    }
  });
  // ---------------------------------------------------------------- the motor show's: new, clean, looked after
  // a ceiling of white panels in a grid of thin rails
  surface("acoustic", [](Surface& s) {
    s.size = 2.4f;
    paint([&](int x, int y, float u, float v) {
      const int K = 4;
      float X = u * K, Y = v * K;
      int c = (int)std::floor(X), r = (int)std::floor(Y);
      u32 id = mix32(wrap(c, K), wrap(r, K), 1660);
      float e = std::min(std::min(X - c, c + 1 - X), std::min(Y - r, r + 1 - Y)) * 600, g = fbm(u, v, 220, 2, 0.6f, 1662);
      Cell q = cells(u, v, 240, 240, 1661);
      float hole = idf(q.id) < 0.55f ? sat(1 - q.d / (0.14f + 0.2f * idf(q.id, 1))) : 0;
      bool bar = e < 11;
      s.h.row(y)[x] = bar ? 3.5f : e < 17 ? -3 : 0.2f * g - hole * 1.2f;
      vec3 k = rgb(0xe6e5e0) * (1 + 0.015f * g) * (1 - hole * 0.2f) * (0.985f + 0.025f * idf(id, 2));
      s.set(x, y, bar ? rgb(0xeeeeec) : e < 15 ? k * 0.55f : k);
      s.rough.row(y)[x] = bar ? 0.4f : 0.93f;
    });
  });
  // concrete blocks under two coats of paint
  surface("blockwork", [](Surface& s) {
    s.size = 1.6f;
    paint([&](int x, int y, float u, float v) {
      Brick b = brickAt(u, v, 1600, 4, 8, 9, 1680);
      float pit = fbm(u, v, 120, 3, 0.6f, 1681), lump = fbm(u, v, 26, 3, 0.55f, 1682), in = smooth(-2.0f, 3.5f, b.edge + lump * 0.8f);
      Cell q = cells(u, v, 95, 95, 1683);
      float hole = idf(q.id) < 0.16f ? sat(1 - q.d / (0.1f + 0.2f * idf(q.id, 1))) * in : 0;
      s.h.row(y)[x] = mixf(-3.0f, (idf(b.id, 1) - 0.5f) * 0.5f + pit * 0.28f + lump * 0.2f, in) - hole * 1.1f;
      vec3 k = rgb(0xdcdcd6) * (0.975f + 0.045f * idf(b.id, 2)) * (1 + 0.012f * pit);
      s.set(x, y, k * mixf(0.86f, 1, in) * (1 - hole * 0.25f));
      s.rough.row(y)[x] = 0.52f + 0.05f * pit;
    });
  });
  // a smooth wall as the roller leaves it
  surface("wallpaint", [](Surface& s) {
    s.size = 2;
    paint([&](int x, int y, float u, float v) {
      float a = fbm(u, v, 3, 4, 0.55f, 1700), g = fbm(u, v, 170, 2, 0.6f, 1701), o = fbm(u, v, 70, 2, 0.5f, 1702);
      s.h.row(y)[x] = g * 0.07f + o * 0.07f + a * 0.25f;
      s.set(x, y, rgb(0xd8d8d8) * (1 + 0.014f * a + 0.008f * g));
      s.rough.row(y)[x] = 0.66f + 0.05f * a;
    });
  });
  // polished stoneware, a metre and a fifth a slab
  surface("porcelain", [](Surface& s) {
    s.size = 2.4f;
    paint([&](int x, int y, float u, float v) {
      const int K = 2;
      float X = u * K, Y = v * K;
      int c = (int)std::floor(X), r = (int)std::floor(Y);
      u32 id = mix32(wrap(c, K), wrap(r, K), 1720);
      float e = std::min(std::min(X - c, c + 1 - X), std::min(Y - r, r + 1 - Y)) * 1200;
      float ox = idf(id, 1), oy = idf(id, 2), w = fbm(u + ox, v + oy, 3, 5, 0.55f, 1721), g = fbm(u, v, 220, 2, 0.6f, 1723);
      float vein = std::pow(sat(1 - std::fabs(fbm(u + ox + 0.08f * w, v * 0.9f + oy, 3, 5, 0.52f, 1722)) * 9), 4.0f);
      vec3 k = mix(rgb(0xbcb8b0), rgb(0xd2cec6), 0.5f + 0.5f * w) * (0.985f + 0.03f * idf(id, 3)) * (1 + 0.012f * g);
      k = mix(k, rgb(0xa39c90), vein * 0.2f);
      float joint = sat(1.5f - e / 1.3f), smear = smooth(-0.15f, 0.5f, fbm(u, v, 5, 5, 0.6f, 1725));
      s.h.row(y)[x] = (idf(id, 4) - 0.5f) * 0.12f - joint * 0.9f;
      s.set(x, y, mix(k, rgb(0x7d776d), joint));
      s.rough.row(y)[x] = mixf(0.12f + 0.09f * smear, 0.8f, joint);
    });
  });
  // a floor of concrete, ground and sealed: where goods are moved
  surface("epoxy", [](Surface& s) {
    s.size = 3;
    Img tyres = scratches(9, 0.3f, 0.9f, 7, 0.2f, 0.7f, 1740, 1.2f), fine = scratches(90, 0.03f, 0.2f, 0.8f, 0.6f, 1.5f, 1741);
    paint([&](int x, int y, float u, float v) {
      float a = fbm(u, v, 3, 5, 0.55f, 1742), g = fbm(u, v, 200, 2, 0.6f, 1743), e = std::min(std::min(u, 1 - u), std::min(v, 1 - v)) * 3000, saw = sat(1.8f - e / 2.2f);
      Cell q = cells(u, v, 150, 150, 1744);
      float fleck = idf(q.id) < 0.35f ? sat(1 - q.d / (0.2f + 0.25f * idf(q.id, 1))) : 0, t = tyres.row(y)[x] * (0.6f + 0.4f * g);
      vec3 k = rgb(0x9ea19e) * (1 + 0.055f * a + 0.02f * g);
      k = mix(k, idf(q.id, 2) < 0.5f ? rgb(0x7b7e7d) : rgb(0xb9bab4), fleck * 0.45f);
      k = mix(k, rgb(0x4a4a49), t * 0.22f);
      s.h.row(y)[x] = a * 0.25f - saw * 1.6f - fine.row(y)[x] * 0.12f;
      s.set(x, y, mix(k, rgb(0x55585a), saw));
      s.rough.row(y)[x] = mixf(0.23f + 0.14f * smooth(-0.2f, 0.5f, fbm(u, v, 6, 5, 0.6f, 1745)) + t * 0.2f + fine.row(y)[x] * 0.15f, 0.85f, saw);
    });
  });
  // an escalator's step: ribs of cast metal, close by one another, worn bright on top, the grease of years between them
  surface("treads", [](Surface& s) {
    s.size = 0.4f;
    Img fine = scratches(60, 0.1f, 0.5f, 0.6f, 0.5f, 1.4f, 1791);
    paint([&](int x, int y, float u, float v) {
      const int K = 44;
      float q = u * K, d = std::fabs(q - std::floor(q) - 0.5f) * 2, top = smooth(0.62f, 0.46f, d), a = fbm(u, v, 5, 4, 0.6f, 1792), g = fbm(u, v, 90, 2, 0.6f, 1793);
      s.h.row(y)[x] = -(1 - top) * 3.6f + a * 0.05f - fine.row(y)[x] * 0.1f * top;
      vec3 k = mix(rgb(0x1b1c1d), rgb(0x9b9fa3) * (0.94f + 0.10f * a + 0.05f * g), top);
      s.set(x, y, k);
      s.rough.row(y)[x] = mixf(0.85f, 0.34f + 0.12f * a + fine.row(y)[x] * 0.2f, top);
    });
  });
  // battens of oak on black felt, upright
  surface("battens", [=](Surface& s) {
    s.size = 1.2f;
    paint([&](int x, int y, float u, float v) {
      const int K = 24;
      float q = u * K;
      int c = (int)std::floor(q);
      float dx = std::min(q - c, c + 1 - q) * 50, ring, fib = grainAt(u, v, 70, mix32(c, 0, 1760), 1761 + c, ring), in = smooth(6.6f, 8.0f, dx);
      float round = 1 - sat((11.5f - dx) / 4);
      s.h.row(y)[x] = mixf(-14, -sat(1 - round) * 0.9f + fib * 0.05f, in);
      vec3 w = mix(rgb(0x8a6844), rgb(0xb18a5e), 0.5f + 0.35f * fbm(u, v, 24, 2, 3, 0.5f, 1765) + 0.25f * (ring - 0.5f)) * (0.88f + 0.22f * idf(mix32(c, 1, 1760))) * (1 + 0.08f * fib);
      s.set(x, y, mix(rgb(0x100f0e), w, in));
      s.rough.row(y)[x] = mixf(0.97f, 0.42f + 0.05f * fib, in);
    });
  });
}

// ---------------------------------------------------------------- what weapons, gloves and sleeves are made of (src/engine/meshes.cpp): all of it pale, to be tinted
static void defineGuns() {
  // phosphated steel: a fine dull grain, faint lines from the mill, scratches gone bright, handled smooth in places
  surface("g_metal", [](Surface& s) {
    s.size = 0.14f;
    Img scr = scratches(90, 0.02f, 0.16f, 0.8f, 0.1f, 0.9f, 2010), deep = scratches(9, 0.05f, 0.2f, 1.3f, 0.2f, 1.2f, 2011);
    paint([&](int x, int y, float u, float v) {
      float g = fbm(u, v, 190, 2, 0.6f, 2012), mill = fbm(u, v, 6, 210, 2, 0.6f, 2013), a = fbm(u, v, 4, 5, 0.6f, 2014), hand = smooth(0.0f, 0.5f, fbm(u, v, 3, 4, 0.55f, 2015));
      float sc = scr.row(y)[x], dp = deep.row(y)[x];
      s.h.row(y)[x] = g * 0.010f + mill * 0.004f + a * 0.01f - sc * 0.006f - dp * 0.015f;
      s.set(x, y, rgb(0xa8a8a8) * (1 + 0.09f * g + 0.05f * mill + 0.08f * a) * (1 + 0.45f * sc + 0.9f * dp));
      s.rough.row(y)[x] = sat(0.62f + 0.10f * g + 0.07f * a - 0.16f * hand - 0.08f * sc);
    });
  });
  surface("g_steel", [](Surface& s) {
    s.size = 0.16f;
    Img scr = scratches(140, 0.03f, 0.3f, 0.8f, 0, 0.25f, 2020), cross_ = scratches(26, 0.02f, 0.1f, 0.9f, 1.2f, 0.7f, 2021);
    paint([&](int x, int y, float u, float v) {
      float b = fbm(u, v, 4, 300, 2, 0.7f, 2022), a = fbm(u, v, 4, 5, 0.6f, 2023), sm = smooth(0.05f, 0.5f, a), sc = std::max(scr.row(y)[x], cross_.row(y)[x]);
      s.h.row(y)[x] = b * 0.004f + a * 0.008f - sc * 0.006f;
      s.set(x, y, rgb(0xb4b4b4) * (1 + 0.06f * b - 0.10f * sm + 0.12f * sc));
      s.rough.row(y)[x] = sat(0.55f + 0.08f * b + 0.14f * sm + 0.06f * sc);
    });
  });
  // moulded polymer: a pebbled skin, rubbed flat and a little shiny where hands have been
  surface("g_polymer", [](Surface& s) {
    s.size = 0.07f;
    Img scr = scratches(26, 0.03f, 0.16f, 0.9f, 0.4f, 1.5f, 2030);
    paint([&](int x, int y, float u, float v) {
      Cell c = cells(u, v, 78, 78, 2031);
      float l = smooth(0.0f, 0.34f, c.edge), a = fbm(u, v, 4, 4, 0.55f, 2032), hand = smooth(0.12f, 0.5f, a);
      s.h.row(y)[x] = l * mixf(0.05f, 0.02f, hand) + a * 0.02f - scr.row(y)[x] * 0.012f;
      s.set(x, y, rgb(0xb0b0b0) * (0.90f + 0.10f * l) * (1 + 0.06f * a + 0.28f * scr.row(y)[x]));
      s.rough.row(y)[x] = sat(0.78f - 0.14f * l * hand + 0.05f * a);
    });
  });
  // oiled walnut: long grain, open pores, a figure in it, dents and a hand's dark
  surface("g_walnut", [](Surface& s) {
    s.size = 0.42f;
    Img scr = scratches(34, 0.01f, 0.08f, 1.1f, 0.2f, 1.4f, 2040);
    paint([&](int x, int y, float u, float v) {
      float w = fbm(u, v, 2, 5, 3, 0.55f, 2041), line = 0.5f + 0.5f * std::sin((v * 34 + w * 2.6f) * TAU), fib = fbm(u, v, 9, 230, 3, 0.65f, 2042), pore = smooth(0.34f, 0.62f, fbm(u, v, 26, 300, 2, 0.6f, 2043)), fig = fbm(u, v, 26, 3, 2, 0.5f, 2044), b = fbm(u, v, 3, 4, 0.55f, 2045), sc = scr.row(y)[x];
      s.h.row(y)[x] = -pore * 0.05f + fib * 0.012f - sc * 0.05f;
      vec3 c = mix(rgb(0x7a7068), rgb(0xc9b9a8), sat(0.55f + 0.32f * line * (0.6f + 0.4f * b) + 0.22f * fib + 0.10f * fig));
      s.set(x, y, c * (1 - 0.42f * pore) * (1 + 0.08f * b - 0.25f * sc));
      s.rough.row(y)[x] = sat(0.72f + 0.16f * pore + 0.08f * b + 0.12f * sc);
    });
  });
  surface("g_ash", [](Surface& s) {
    s.size = 0.4f;
    Img scr = scratches(60, 0.01f, 0.06f, 1.2f, 0.5f, 1.5f, 2050);
    paint([&](int x, int y, float u, float v) {
      float w = fbm(u, v, 2, 4, 3, 0.55f, 2051), line = std::pow(0.5f + 0.5f * std::sin((v * 16 + w * 1.9f) * TAU), 3.0f), fib = fbm(u, v, 8, 190, 3, 0.65f, 2052), pore = smooth(0.2f, 0.55f, fbm(u, v, 16, 240, 2, 0.6f, 2053)) * line, d = smooth(0.2f, 0.6f, fbm(u, v, 5, 5, 0.6f, 2054)), sc = scr.row(y)[x];
      s.h.row(y)[x] = -pore * 0.06f + fib * 0.015f - sc * 0.05f;
      s.set(x, y, mix(rgb(0xc4bcae), rgb(0x94887a), line * 0.55f) * (1 + 0.10f * fib) * (1 - 0.3f * pore) * (1 - 0.35f * d) * (1 - 0.3f * sc));
      s.rough.row(y)[x] = sat(0.74f + 0.1f * pore + 0.1f * d);
    });
  });
  // cloth tape wound round and round, its edges lifting
  surface("g_tape", [](Surface& s) {
    s.size = 0.09f;
    paint([&](int x, int y, float u, float v) {
      float turn = v * 4 + 0.08f * std::sin(u * TAU) + 0.02f * fbm(u, v, 8, 3, 0.5f, 2060), k = turn - std::floor(turn), lip = smooth(0.94f, 1.0f, k), under = 1 - smooth(0.0f, 0.05f, k);
      float th = std::sin(u * 170 * PI) * std::sin(v * 170 * PI), a = fbm(u, v, 5, 5, 0.6f, 2061), cr = ridged(u, v, 7, 3, 0.5f, 2062);
      s.h.row(y)[x] = k * 0.16f + th * 0.012f + lip * 0.04f + smooth(0.75f, 1.0f, cr) * 0.06f;
      s.set(x, y, rgb(0xb8b8b8) * (1 + 0.05f * th + 0.10f * a) * (1 - 0.45f * under) * (1 - 0.18f * smooth(0.0f, 0.5f, a)));
      s.rough.row(y)[x] = sat(0.82f + 0.08f * a);
    });
  });
  surface("g_rag", [](Surface& s) {
    s.size = 0.09f;
    paint([&](int x, int y, float u, float v) {
      float a = std::sin(u * 74 * PI), b = std::sin(v * 74 * PI), over = a * b > 0 ? std::fabs(a) : std::fabs(b), n = fbm(u, v, 5, 5, 0.6f, 2070), f = fbm(u, v, 120, 2, 0.6f, 2071);
      s.h.row(y)[x] = over * 0.16f + n * 0.25f + f * 0.03f;
      s.set(x, y, rgb(0xb4b0a8) * (0.72f + 0.28f * over) * (1 + 0.16f * n + 0.06f * f));
      s.rough.row(y)[x] = 0.95f;
    });
  });
  surface("g_leather", [](Surface& s) {
    s.size = 0.1f;
    paint([&](int x, int y, float u, float v) {
      float w1 = u + 0.02f * fbm(u, v, 6, 3, 0.5f, 2080), w2 = v + 0.02f * fbm(u, v, 6, 3, 0.5f, 2081);
      Cell c = cells(w1, w2, 46, 46, 2082), big = cells(w1, w2, 11, 13, 2083);
      float l = smooth(0.0f, 0.3f, c.edge), cr = 1 - smooth(0.0f, 0.05f, big.edge), a = fbm(u, v, 4, 4, 0.55f, 2084);
      s.h.row(y)[x] = l * 0.05f - cr * 0.07f + a * 0.05f;
      s.set(x, y, rgb(0xb0b0b0) * (0.80f + 0.20f * l) * (1 - 0.30f * cr) * (1 + 0.14f * a));
      s.rough.row(y)[x] = sat(0.80f - 0.16f * l + 0.1f * cr + 0.08f * a);
    });
  });
  // a ripstop sleeve: a tight twill with a square of thicker threads, and its creases
  surface("g_sleeve", [](Surface& s) {
    s.size = 0.16f;
    paint([&](int x, int y, float u, float v) {
      float t = std::sin((u * 210 + v * 210) * PI), gx = std::fabs(std::fmod(u * 26, 1.0f) - 0.5f), gy = std::fabs(std::fmod(v * 26, 1.0f) - 0.5f), rip = std::max(smooth(0.44f, 0.5f, gx), smooth(0.44f, 0.5f, gy));
      float a = fbm(u, v, 4, 5, 0.58f, 2090), fold = smooth(0.55f, 1.0f, ridged(u, v, 3, 3, 0.5f, 2091)), dirt = smooth(0.12f, 0.55f, fbm(u, v, 3, 5, 0.6f, 2092));
      s.h.row(y)[x] = t * 0.02f + rip * 0.05f + a * 0.5f + fold * 0.7f;
      s.set(x, y, rgb(0xb2b2b2) * (1 + 0.07f * t + 0.07f * rip + 0.12f * a + 0.08f * fold) * (1 - 0.2f * dirt));
      s.rough.row(y)[x] = 0.92f;
    });
  });
  surface("g_plain", [](Surface& s) {
    s.size = 0.12f;
    Img scr = scratches(16, 0.02f, 0.12f, 0.8f, 0.3f, 1.5f, 2100);
    paint([&](int x, int y, float u, float v) {
      float a = fbm(u, v, 5, 4, 0.55f, 2101), g = fbm(u, v, 150, 2, 0.6f, 2102);
      s.h.row(y)[x] = g * 0.004f + a * 0.006f - scr.row(y)[x] * 0.004f;
      s.set(x, y, rgb(0xb4b4b4) * (1 + 0.05f * a + 0.03f * g + 0.10f * scr.row(y)[x]));
      s.rough.row(y)[x] = sat(0.7f + 0.08f * a);
    });
  });
}

int main(int argc, char** argv) {
  if (argc < 2) return 1;
  std::string out = argv[1], sheet;
  std::vector<std::string> want;
  for (int i = 2; i < argc; i++) {
    if (std::string(argv[i]) == "--look") sheet = argv[++i]; else want.push_back(argv[i]);
  }
  define();
  defineGuns();
  std::vector<std::vector<u8>> thumbs;
  const int T = 256;
  for (auto& [name, m] : all) {
    if (!want.empty() && std::find(want.begin(), want.end(), name) == want.end()) continue;
    Surface s;
    s.name = name;
    m(s);
    // 'OGSF' f32 size, u32 cut, then N x N of { u8 colour[3] (as a screen shows it), u8 rough, u8 metal, u8 alpha, f32 height (mm) } plane by plane
    Writer w;
    w.raw("OGSF", 4); w.put(s.size); w.put<u32>(s.cut);
    Bytes px((size_t)N * N * 6);
    vec3 avg;
    double na = 0;
    for (int y = 0; y < N; y++) for (int x = 0; x < N; x++) {
      size_t i = (size_t)y * N + x;
      vec3 c = s.get(x, y);
      u8* p = &px[i * 6];
      for (int k = 0; k < 3; k++) p[k] = (u8)std::lround(sat(c[k]) * 255);
      p[3] = (u8)std::lround(sat(s.rough.row(y)[x]) * 255); p[4] = (u8)std::lround(sat(s.metal.row(y)[x]) * 255); p[5] = (u8)std::lround(sat(s.alpha.row(y)[x]) * 255);
      if (p[5] > 127) { avg += c; na++; }
    }
    w.raw(px.data(), px.size());
    w.raw(s.h.v.data(), s.h.v.size() * 4);
    writeFile((out + "/" + name + ".sfc").c_str(), w.b.data(), w.b.size());
    avg = avg / (float)std::max(1.0, na);
    std::printf("%-14s %.2f m  avg %.2f %.2f %.2f\n", name.c_str(), s.size, avg.x, avg.y, avg.z);
    if (!sheet.empty()) {  // lit from the top left, as it will look
      std::vector<u8> t(T * T * 3);
      float px_mm = s.size * 1000 / N;
      vec3 L = normalize(vec3(-0.5f, 0.6f, 0.62f));
      for (int y = 0; y < T; y++) for (int x = 0; x < T; x++) {
        vec3 sum;
        for (int j = 0; j < 2; j++) for (int i = 0; i < 2; i++) {
          int X = x * 2 + i, Y = y * 2 + j;  // (half of it, so that its detail shows)
          float hx = (s.h.at(X + 1, Y) - s.h.at(X - 1, Y)) / (2 * px_mm), hy = (s.h.at(X, Y + 1) - s.h.at(X, Y - 1)) / (2 * px_mm);
          vec3 n = normalize(vec3(-hx, hy, 1)), c = s.get(wrap(X, N), wrap(Y, N));
          c = {std::pow(c.x, 2.2f), std::pow(c.y, 2.2f), std::pow(c.z, 2.2f)};
          float d = sat(dot(n, L)) * 1.15f + 0.25f;
          vec3 h = normalize(L + vec3(0, 0, 1));
          float r = s.rough.at(X, Y), sp = std::pow(sat(dot(n, h)), 2 / (r * r * r * r + 0.002f)) * 0.05f / (r * r + 0.05f);
          if (s.alpha.at(X, Y) < 0.5f) { c = vec3(0.02f, 0.02f, 0.05f); sp = 0; d = 1; }
          sum += c * d + vec3(sp);
        }
        for (int k = 0; k < 3; k++) t[(y * T + x) * 3 + k] = (u8)(std::pow(sat(sum[k] / 4), 1 / 2.2f) * 255);
      }
      thumbs.push_back(t);
    }
  }
  if (!sheet.empty() && !thumbs.empty()) {
    int cols = 8, rows = ((int)thumbs.size() + cols - 1) / cols;
    std::vector<u8> im((size_t)cols * T * rows * T * 3);
    for (size_t k = 0; k < thumbs.size(); k++) for (int y = 0; y < T; y++) std::memcpy(&im[(((k / cols) * T + y) * cols * T + (k % cols) * T) * 3], &thumbs[k][(size_t)y * T * 3], T * 3);
    FILE* f = std::fopen(sheet.c_str(), "wb");
    std::fprintf(f, "P6\n%d %d\n255\n", cols * T, rows * T);
    std::fwrite(im.data(), 1, im.size(), f);
    std::fclose(f);
  }
}

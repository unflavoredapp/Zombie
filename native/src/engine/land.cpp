#include "land.h"
#include "../base/jobs.h"
#include "../world/surfaces.h"

Land land;
using plants::KINDS;
using plants::TREES;
static constexpr int Q = 32, LEVELS = 6;                  // squares along a patch; how many sizes of them there are
static constexpr float SQUARE_ = 32;                      // m: what grows is kept by squares that wide
static constexpr int PIC_W_ = 128, PIC_H_ = 192, SIDES = 4;

static const D3D11_INPUT_ELEMENT_DESC PATCH_IN[] = {{"GRID", 0, DXGI_FORMAT_R8G8B8A8_UINT, 0, 0, D3D11_INPUT_PER_VERTEX_DATA, 0}, {"AT", 0, DXGI_FORMAT_R32G32B32A32_FLOAT, 1, 0, D3D11_INPUT_PER_INSTANCE_DATA, 1}};
static const D3D11_INPUT_ELEMENT_DESC PLANT_IN[] = {
    {"POSITION", 0, DXGI_FORMAT_R32G32B32_FLOAT, 0, 0, D3D11_INPUT_PER_VERTEX_DATA, 0}, {"NORMAL", 0, DXGI_FORMAT_R8G8B8A8_SNORM, 0, 12, D3D11_INPUT_PER_VERTEX_DATA, 0},
    {"UV", 0, DXGI_FORMAT_R16G16_UNORM, 0, 16, D3D11_INPUT_PER_VERTEX_DATA, 0},         {"MORE", 0, DXGI_FORMAT_R8G8B8A8_UNORM, 0, 20, D3D11_INPUT_PER_VERTEX_DATA, 0},
    {"AT", 0, DXGI_FORMAT_R32G32B32A32_FLOAT, 1, 0, D3D11_INPUT_PER_INSTANCE_DATA, 1},  {"TURN", 0, DXGI_FORMAT_R32G32_FLOAT, 1, 16, D3D11_INPUT_PER_INSTANCE_DATA, 1},
    {"LIGHT", 0, DXGI_FORMAT_R8G8B8A8_UNORM, 1, 24, D3D11_INPUT_PER_INSTANCE_DATA, 1},  {"KIND", 0, DXGI_FORMAT_R32_UINT, 1, 28, D3D11_INPUT_PER_INSTANCE_DATA, 1}};
static const D3D11_INPUT_ELEMENT_DESC TILE_IN[] = {{"AT", 0, DXGI_FORMAT_R32G32B32A32_FLOAT, 1, 0, D3D11_INPUT_PER_INSTANCE_DATA, 1}};
static const D3D11_INPUT_ELEMENT_DESC BEYOND_IN[] = {{"POSITION", 0, DXGI_FORMAT_R32G32B32_FLOAT, 0, 0, D3D11_INPUT_PER_VERTEX_DATA, 0}, {"NORMAL", 0, DXGI_FORMAT_R32G32B32_FLOAT, 0, 12, D3D11_INPUT_PER_VERTEX_DATA, 0}};
static const D3D11_INPUT_ELEMENT_DESC WATER_IN[] = {{"POSITION", 0, DXGI_FORMAT_R32G32B32_FLOAT, 0, 0, D3D11_INPUT_PER_VERTEX_DATA, 0}, {"UV", 0, DXGI_FORMAT_R32G32_FLOAT, 0, 12, D3D11_INPUT_PER_VERTEX_DATA, 0}, {"KIND", 0, DXGI_FORMAT_R32_FLOAT, 0, 20, D3D11_INPUT_PER_VERTEX_DATA, 0}};

bool Land::open(const Pack& assets) {
  Reader r = assets.get("plants.tex").reader();
  if (r.get<u32>() != 0x4c50474f) { logf("land: no pictures of what grows"); return false; }
  const int w = (int)r.get<u32>(), h = (int)r.get<u32>(), mips = (int)r.get<u32>();
  std::vector<D3D11_SUBRESOURCE_DATA> d;
  for (int m = 0; m < mips; m++) d.push_back({r.take((size_t)(w >> m) * (h >> m)), (UINT)(w >> m) * 4, 0});
  if (r.bad) return false;
  plantTex = gpu.texture(w, h, DXGI_FORMAT_BC7_UNORM_SRGB, TU_SHOW, 1, mips, d.data());
  data.make();
  inPatch = gpu.layout("land_vs", PATCH_IN, countOf(PATCH_IN));
  inPlant = gpu.layout("plant_vs", PLANT_IN, countOf(PLANT_IN));
  inFar = gpu.layout("tree_vs", PLANT_IN + 4, 4);
  inTile = gpu.layout("tuft_vs", TILE_IN, countOf(TILE_IN));
  inBeyond = gpu.layout("beyond_vs", BEYOND_IN, countOf(BEYOND_IN));
  inWater = gpu.layout("water_vs", WATER_IN, countOf(WATER_IN));
  // ---- a patch of land: squares, and a hem that hangs down all round, so that nobody sees between two that are not equally fine
  std::vector<u32> v;
  std::vector<u16> ix;
  auto corner = [&](int x, int z, int down) { v.push_back((u32)x | (u32)z << 8 | (u32)down << 16); return (u16)(v.size() - 1); };
  for (int z = 0; z <= Q; z++) for (int x = 0; x <= Q; x++) corner(x, z, 0);
  // (with all its corners, with every other one of them, with every fourth: where it is flat that is as good)
  for (int f = 0; f < 3; f++) {
    const int S = 1 << f;
    patchFrom[f] = (u32)ix.size();
    for (int z = 0; z < Q; z += S) for (int x = 0; x < Q; x += S) { u16 a = (u16)(z * (Q + 1) + x), b = (u16)(a + S), c = (u16)(a + S * (Q + 1)), e = (u16)(c + S); for (u16 k : {a, c, b, b, c, e}) ix.push_back(k); }
    for (int s = 0; s < 4; s++) for (int k = 0; k < Q; k += S) {
      auto P = [&](int t, int down) { return s == 0 ? corner(t, 0, down) : s == 1 ? corner(t, Q, down) : s == 2 ? corner(0, t, down) : corner(Q, t, down); };
      u16 t0 = P(k, 0), t1 = P(k + S, 0), b0 = P(k, 1), b1 = P(k + S, 1);
      if (s == 0 || s == 3) for (u16 q : {t0, t1, b0, t1, b1, b0}) ix.push_back(q); else for (u16 q : {t0, b0, t1, t1, b0, b1}) ix.push_back(q);
    }
    patchCount[f] = (u32)ix.size() - patchFrom[f];
  }
  patch = gpu.buffer(v.data(), (u32)v.size() * 4, D3D11_BIND_VERTEX_BUFFER); patchIndex = gpu.buffer(ix.data(), (u32)ix.size() * 2, D3D11_BIND_INDEX_BUFFER);
  chunkInst = gpu.buffer(nullptr, 1024 * 16, D3D11_BIND_VERTEX_BUFFER, 0, true);
  tiles = gpu.buffer(nullptr, 512 * 16, D3D11_BIND_VERTEX_BUFFER, 0, true);
  // ---- what grows
  std::vector<plants::Vert> pv;
  std::vector<u16> pi;
  for (int k = 0; k < KINDS; k++) for (int f = 0; f < 2; f++) {
    plants::Mesh m = plants::make(k, f);
    range[k][f] = {(u32)pi.size(), (u32)m.i.size(), (u32)pv.size()};
    pv.insert(pv.end(), m.v.begin(), m.v.end()); pi.insert(pi.end(), m.i.begin(), m.i.end());
  }
  meshV = gpu.buffer(pv.data(), (u32)(pv.size() * sizeof(plants::Vert)), D3D11_BIND_VERTEX_BUFFER); meshI = gpu.buffer(pi.data(), (u32)pi.size() * 2, D3D11_BIND_INDEX_BUFFER);
  return true;
}
// each kind of tree from four sides, small: what stands for it a hundred metres off
void Land::picture() {
  pictured = true;
  const int w = PIC_W_ * SIDES, h = PIC_H_ * TREES, mips = 6;
  Tex rawA = gpu.texture(w, h, DXGI_FORMAT_R8G8B8A8_UNORM, TU_TARGET), rawB = gpu.texture(w, h, DXGI_FORMAT_R8G8B8A8_UNORM, TU_TARGET), deep = gpu.texture(w, h, DXGI_FORMAT_D32_FLOAT, TU_DEPTH);
  farPic = gpu.texture(w, h, DXGI_FORMAT_R8G8B8A8_UNORM, TU_TARGET, 1, mips); farWay = gpu.texture(w, h, DXGI_FORMAT_R8G8B8A8_UNORM, TU_TARGET, 1, mips);
  std::vector<Inst> one;
  for (int k = 0; k < TREES; k++) for (int s = 0; s < SIDES; s++) { float a = s * PI / 2; one.push_back({{(float)s / SIDES, (float)k / TREES, 1.0f / SIDES}, 1.0f / TREES, std::cos(a), std::sin(a), 0, (u32)k}); }
  Buf inst = gpu.buffer(one.data(), (u32)(one.size() * sizeof(Inst)), D3D11_BIND_VERTEX_BUFFER);
  float none[4] = {0, 0, 0, 0}, flat[4] = {0.5f, 0.5f, 1, 0};
  gpu.bindSamplers();
  gpu.ctx->ClearRenderTargetView(rawA.rtv[0], none); gpu.ctx->ClearRenderTargetView(rawB.rtv[0], flat);
  gpu.ctx->ClearDepthStencilView(deep.dsv[0], D3D11_CLEAR_DEPTH, 0, 0);
  gpu.targets(rawA.rtv[0], deep.dsv[0], w, h, rawB.rtv[0]);
  gpu.state(Gpu::SOLID, Gpu::D_WRITE, Gpu::R_BOTH);
  gpu.ctx->IASetPrimitiveTopology(D3D11_PRIMITIVE_TOPOLOGY_TRIANGLELIST);
  gpu.psTex(28, plantTex.srv);
  data.put(3);
  gpu.use(gpu.vs("pic_vs"), gpu.ps("pic_ps"), inPlant);
  ID3D11Buffer* b[2] = {meshV.b, inst.b};
  UINT st[2] = {sizeof(plants::Vert), sizeof(Inst)}, off[2] = {0, 0};
  gpu.ctx->IASetVertexBuffers(0, 2, b, st, off);
  gpu.ctx->IASetIndexBuffer(meshI.b, DXGI_FORMAT_R16_UINT, 0);
  for (int k = 0; k < TREES; k++) gpu.ctx->DrawIndexedInstanced(range[k][0].count, SIDES, range[k][0].index, (INT)range[k][0].vert, (UINT)(k * SIDES));
  gpu.targets(nullptr, nullptr, 1, 1);
  gpu.state(Gpu::SOLID, Gpu::D_OFF, Gpu::R_BOTH);
  gpu.use(gpu.vs("screen_vs"), gpu.ps("picdown_ps"), nullptr);
  for (int part = 0; part < 2; part++) for (int m = 0; m < mips; m++) {
    Tex& to = part ? farWay : farPic;
    data.v.face = {(float)(1 << m), (float)part, 0, 0};
    data.put(3);
    gpu.psTex(5, nullptr); gpu.psTex(29, nullptr);
    gpu.targets(to.rtv[m], nullptr, w >> m, h >> m);
    gpu.psTex(5, part ? rawB.srv : rawA.srv);
    if (part) gpu.psTex(29, rawA.srv);
    gpu.triangle();
  }
  gpu.psTex(5, nullptr); gpu.psTex(29, nullptr);
  gpu.targets(nullptr, nullptr, 1, 1);
  data.v.face = {0, 0, 0, 0};
  rawA.free(); rawB.free(); deep.free(); inst.free();
}

// ---------------------------------------------------------------- a map
std::vector<u8> Land::slopeAt(int i0, int j0, int i1, int j1) const {
  const int n = (int)map->gridN, w = i1 - i0 + 1, h = j1 - j0 + 1;
  std::vector<u8> o((size_t)w * h * 4);
  const float s = map->gridStep;
  jobs().each(h, [&](int y) {
    for (int x = 0; x < w; x++) {
      const int i = i0 + x, j = j0 + y;
      auto H = [&](int a, int b) { return map->heights[(size_t)clampv(b, 0, n - 1) * n + clampv(a, 0, n - 1)]; };
      vec3 q = normalize(vec3(H(i - 1, j) - H(i + 1, j), 2 * s, H(i, j - 1) - H(i, j + 1)));
      i16 v[2] = {(i16)std::lround(q.x * 32767), (i16)std::lround(q.z * 32767)};
      std::memcpy(&o[((size_t)y * w + x) * 4], v, 4);
    }
  }, 16);
  return o;
}
void Land::levelOf(int l, int x, int z) {
  Chunk& c = chunks[l][(size_t)z * side[l] + x];
  const int s = 1 << l, n = (int)map->gridN, i0 = x * Q * s, j0 = z * Q * s;
  c.x = (u16)x; c.z = (u16)z; c.level = (u8)l; c.lo = 1e9f; c.hi = -1e9f; c.off = 0;
  const float* H = map->heights.data();
  for (int j = 0; j <= Q * s; j++) for (int i = 0; i <= Q * s; i++) {
    const float h = H[(size_t)(j0 + j) * n + i0 + i];
    c.lo = std::min(c.lo, h); c.hi = std::max(c.hi, h);
    if (l == 0 || (i % s == 0 && j % s == 0)) continue;
    const int a = std::min(i / s, Q - 1) * s, b = std::min(j / s, Q - 1) * s;
    const float u = (float)(i - a) / s, v = (float)(j - b) / s;
    const float* q = &H[(size_t)(j0 + b) * n + i0 + a];
    const float h00 = q[0], h10 = q[s], h01 = q[(size_t)s * n], h11 = q[(size_t)s * n + s];
    c.off = std::max(c.off, std::fabs(h - (u + v <= 1 ? h00 + (h10 - h00) * u + (h01 - h00) * v : h11 + (h01 - h11) * (1 - u) + (h10 - h11) * (1 - v))));
  }
}
void Land::set(const MapData* m) {
  for (Tex* t : {&height, &slope, &cover[0], &cover[1], &hillTex}) t->free();
  for (Buf* b : {&beyondV, &beyondI, &waterV}) b->free();
  map = nullptr; all.clear(); squares.clear(); scrub.clear(); placeOf.clear(); blasts.clear();
  for (auto& c : chunks) c.clear();
  if (!m || !m->country() || !plantTex) return;
  map = m;
  const double t0 = now();
  const int n = (int)m->gridN;
  // ---- its shape, and what it is of
  D3D11_SUBRESOURCE_DATA d{m->heights.data(), (UINT)n * 4, 0};
  height = gpu.texture(n, n, DXGI_FORMAT_R32_FLOAT, TU_CHANGE, 1, 1, &d);
  auto lesser = [&](std::vector<std::vector<u8>>& lv, bool ways) {
    int w = n;
    while (w > 8) {
      const int h = w / 2;
      std::vector<u8> o((size_t)h * h * 4);
      const u8* f = lv.back().data();
      jobs().each(h, [&](int y) {
        for (int x = 0; x < h; x++) {
          const size_t at[4] = {((size_t)y * 2 * w + x * 2) * 4, ((size_t)y * 2 * w + x * 2 + 1) * 4, ((size_t)(y * 2 + 1) * w + x * 2) * 4, ((size_t)(y * 2 + 1) * w + x * 2 + 1) * 4};
          if (ways) { int s[2] = {}; for (size_t k : at) { i16 q[2]; std::memcpy(q, f + k, 4); s[0] += q[0]; s[1] += q[1]; } i16 q[2] = {(i16)(s[0] / 4), (i16)(s[1] / 4)}; std::memcpy(&o[((size_t)y * h + x) * 4], q, 4); }
          else for (int c = 0; c < 4; c++) { int s = 2; for (size_t k : at) s += f[k + c]; o[((size_t)y * h + x) * 4 + c] = (u8)(s / 4); }
        }
      }, 16);
      lv.push_back(std::move(o));
      w = h;
    }
  };
  auto show = [&](std::vector<u8> first, bool ways) {
    std::vector<std::vector<u8>> lv;
    lv.push_back(std::move(first));
    lesser(lv, ways);
    std::vector<D3D11_SUBRESOURCE_DATA> s;
    int w = n;
    for (auto& l : lv) { s.push_back({l.data(), (UINT)w * 4, 0}); w /= 2; }
    return gpu.texture(n, n, ways ? DXGI_FORMAT_R16G16_SNORM : DXGI_FORMAT_R8G8B8A8_UNORM, TU_CHANGE, 1, (int)lv.size(), s.data());
  };
  slope = show(slopeAt(0, 0, n - 1, n - 1), true);
  for (int k = 0; k < 2; k++) { std::vector<u8> b((size_t)n * n * 4); std::memcpy(b.data(), m->cover[k].data(), b.size()); cover[k] = show(std::move(b), false); }
  if (m->hillSun.size() == 257 * 257) { D3D11_SUBRESOURCE_DATA h{m->hillSun.data(), 257, 0}; hillTex = gpu.texture(257, 257, DXGI_FORMAT_R8_UNORM, TU_SHOW, 1, 1, &h); }
  for (int l = 0; l < LEVELS; l++) { side[l] = std::max(1, (n - 1) / (Q << l)); chunks[l].resize((size_t)side[l] * side[l]); jobs().each((int)chunks[l].size(), [&](int k) { levelOf(l, k % side[l], k / side[l]); }, 2); }
  // ---- what grows, square by square
  const int ns = (int)std::ceil(2 * m->gridHalf / SQUARE_);
  for (int bush = 0; bush < 2; bush++) {
    auto& from = bush ? m->bushes : m->trees;
    auto& light = m->growSun[bush ? 2 : 0];
    auto& to = bush ? scrub : squares;
    std::vector<std::vector<u32>> in((size_t)ns * ns);
    for (u32 k = 0; k * 6 + 5 < from.size(); k++) in[(size_t)clampv((int)((from[k * 6 + 2] + m->gridHalf) / SQUARE_), 0, ns - 1) * ns + clampv((int)((from[k * 6] + m->gridHalf) / SQUARE_), 0, ns - 1)].push_back(k);
    if (!bush) placeOf.resize(from.size() / 6);
    for (auto& l : in) if (!l.empty()) {
      Grown g{(u32)all.size(), (u32)l.size(), {}};
      for (u32 k : l) {
        const float* q = &from[(size_t)k * 6];
        const int kind = (bush ? TREES : 0) + clampv((int)q[5], 0, bush ? 2 : 5);
        const vec2 z = plants::sizeOf(kind) * q[3];
        if (!bush) placeOf[k] = (u32)all.size();
        all.push_back({{q[0], q[1], q[2]}, q[3], std::cos(q[4]), std::sin(q[4]), k < light.size() ? light[k] : 0xc0ffffffu, (u32)kind});
        g.box.add(vec3(q[0] - z.y, q[1] - 0.5f, q[2] - z.y)); g.box.add(vec3(q[0] + z.y, q[1] + z.x, q[2] + z.y));
      }
      to.push_back(g);
    }
  }
  // ---- the hills beyond
  const int R = 256, rings = (int)m->beyond.size() / R;
  beyondCount = 0;
  if (rings > 2) {
    struct V { vec3 p, n; };
    std::vector<V> v((size_t)R * (rings + 1));
    auto P = [&](int r, int k) { return m->beyond[(size_t)clampv(r, 0, rings - 1) * R + (k + R) % R]; };
    for (int r = 0; r < rings; r++) for (int k = 0; k < R; k++) { vec3 a = P(r, k + 1) - P(r, k - 1), b = P(r + 1, k) - P(r - 1, k), q = normalize(cross(a, b)); v[(size_t)(r + 1) * R + k] = {P(r, k), q.y < 0 ? -q : q}; }
    for (int k = 0; k < R; k++) { v[k] = v[(size_t)R + k]; v[k].p.y -= 25; }     // (a hem at its inner edge)
    std::vector<u16> ix;
    for (int r = 0; r < rings; r++) for (int k = 0; k < R; k++) { u16 a = (u16)(r * R + k), b = (u16)(r * R + (k + 1) % R), c = (u16)(a + R), e = (u16)(b + R); for (u16 q : {a, b, c, b, e, c}) ix.push_back(q); }
    beyondV = gpu.buffer(v.data(), (u32)(v.size() * sizeof(V)), D3D11_BIND_VERTEX_BUFFER); beyondI = gpu.buffer(ix.data(), (u32)ix.size() * 2, D3D11_BIND_INDEX_BUFFER); beyondCount = (u32)ix.size();
  }
  // ---- its water: a band all down the river, and the lake
  const Json& A = m->meta["arena"]["water"];
  const float wy = A["y"].f(-99), lake = A["lake"].f(-99), dam = A["dam"].f(0);
  waterCount = 0;
  if (wy > -50) {
    struct V { vec3 p; vec2 uv; float kind; };
    std::vector<V> v;
    auto mid = [](float z) { return z < -256 ? 0.0f : 34 * std::sin((z - 20) / 88); };
    auto four = [&](V a, V b, V c, V e) { for (auto& q : {a, b, c, c, b, e}) v.push_back(q); };
    for (float z = -249; z < 1500; z += z < 512 ? 6 : 30) {
      const float z1 = z + (z < 512 ? 6 : 30), x0 = mid(z), x1 = mid(z1), w = z < 512 ? 30 : 60;
      four({{x0 - w, wy, z}, {-w, z}, 0}, {{x0 + w, wy, z}, {w, z}, 0}, {{x1 - w, wy, z1}, {-w, z1}, 0}, {{x1 + w, wy, z1}, {w, z1}, 0});
    }
    // (the lake: from the back of the dam on, however that bends)
    if (lake > -50) {
      for (float x = -520; x < 520; x += 20) { const float x1 = x + 20, a = m->damAt(x) - 1, b = m->damAt(x1) - 1, z1 = dam - 120; four({{x, lake, a}, {x, a}, 1}, {{x1, lake, b}, {x1, b}, 1}, {{x, lake, z1}, {x, z1}, 1}, {{x1, lake, z1}, {x1, z1}, 1}); }
      for (float z = dam - 120; z > dam - 1600; z -= 200) four({{-520, lake, z}, {-520, z}, 1}, {{520, lake, z}, {520, z}, 1}, {{-520, lake, z - 200}, {-520, z - 200}, 1}, {{520, lake, z - 200}, {520, z - 200}, 1});
    }
    waterV = gpu.buffer(v.data(), (u32)(v.size() * sizeof(V)), D3D11_BIND_VERTEX_BUFFER); waterCount = (u32)v.size();
  }
  // ---- the numbers that stay
  auto& D = data.v;
  D = Data();
  D.size = {m->gridHalf, (float)n, 1.0f / n, 20};
  const float s = (float)std::max(1u, m->lightSize), rows = (float)std::max(1u, m->lightRows());
  D.light = {(m->ground.x + 0.5f) / s, (m->ground.y + 0.5f) / rows, (m->ground.w - 1.0f) / s, (m->ground.h - 1.0f) / rows};
  D.page = {(float)m->ground.page, wy, lake, dam};
  static const struct { const char* name; vec4 tint; float relief; } KIND[8] = {
      {"meadow", {1.0f, 1.0f, 1.0f, 1}, 1},          {"woodfloor", {1.0f, 0.98f, 0.95f, 1}, 1},     {"stubble", {1.05f, 1.0f, 0.92f, 1}, 1},  {"dirt", {0.50f, 0.47f, 0.44f, 1}, 1.2f},
      {"gravel", {0.86f, 0.84f, 0.80f, 1}, 1},       {"dirt", {0.27f, 0.25f, 0.23f, 0.7f}, 0.7f},   {"rock", {0.80f, 0.79f, 0.77f, 1}, 1.4f}, {"asphalt", {1.0f, 1.0f, 1.0f, 1}, 1}};
  for (int k = 0; k < 8; k++) { D.tint[k] = KIND[k].tint; D.look[k] = {(float)surfaceOf(KIND[k].name), 1 / surfaceSize(KIND[k].name), KIND[k].relief, 0}; }
  blown = 0;
  logf("land: %zu trees and bushes in %zu squares, %.2f s", all.size(), squares.size() + scrub.size(), now() - t0);
}
void Land::dug(int i0, int j0, int i1, int j1) {
  if (!map) return;
  const int n = (int)map->gridN;
  i0 = clampv(i0, 0, n - 1); i1 = clampv(i1, 0, n - 1); j0 = clampv(j0, 0, n - 1); j1 = clampv(j1, 0, n - 1);
  D3D11_BOX b{(UINT)i0, (UINT)j0, 0, (UINT)i1 + 1, (UINT)j1 + 1, 1};
  gpu.ctx->UpdateSubresource(height.res, 0, &b, &map->heights[(size_t)j0 * n + i0], (UINT)n * 4, 0);
  gpu.ctx->UpdateSubresource(cover[0].res, 0, &b, &map->cover[0][(size_t)j0 * n + i0], (UINT)n * 4, 0);
  const int a0 = std::max(0, i0 - 1), a1 = std::min(n - 1, i1 + 1), b0 = std::max(0, j0 - 1), b1 = std::min(n - 1, j1 + 1);
  std::vector<u8> s = slopeAt(a0, b0, a1, b1);
  D3D11_BOX c{(UINT)a0, (UINT)b0, 0, (UINT)a1 + 1, (UINT)b1 + 1, 1};
  gpu.ctx->UpdateSubresource(slope.res, 0, &c, s.data(), (UINT)(a1 - a0 + 1) * 4, 0);
  for (int l = 0; l < LEVELS; l++) { const int w = Q << l; for (int z = std::max(0, (j0 - 1) / w); z <= std::min(side[l] - 1, (j1 + 1) / w); z++) for (int x = std::max(0, (i0 - 1) / w); x <= std::min(side[l] - 1, (i1 + 1) / w); x++) if (l < 3) levelOf(l, x, z); else { Chunk& q = chunks[l][(size_t)z * side[l] + x]; q.off = std::max(q.off, 0.8f); q.lo -= 1; } }
}
void Land::fell(int tree, vec3 way, float t) {
  if (tree < 0 || tree >= (int)placeOf.size()) return;
  Inst& i = all[placeOf[tree]];
  i.more &= 255;
  if (t < 0) return;
  // (slowly at first, then all at once; it comes to lie a little short of level)
  const float a = std::atan2(way.z, way.x), k = std::min(1.0f, t / 2.3f), lies = 0.955f * k * k * k * (1 + (k < 1 ? 0 : 0.012f * std::sin((t - 2.3f) * 9) * std::exp(-(t - 2.3f) * 3)));
  i.more |= (u32)(((int)std::lround(a / TAU * 256) & 255) << 8) | (u32)std::max(1, (int)std::lround(lies * 256)) << 16;
}
void Land::shake(vec3 at, float reach, float much) {
  if (!map) return;
  if (blasts.size() >= 4) blasts.erase(blasts.begin());
  blasts.push_back({at, 0, reach, much});
}

// ---------------------------------------------------------------- a frame
void Land::choose(int l, int x, int z, vec3 eye, float k, const Frustum& f) {
  const Chunk& c = chunks[l][(size_t)z * side[l] + x];
  const float w = (float)(Q << l) * map->gridStep, x0 = x * w - map->gridHalf, z0 = z * w - map->gridHalf;
  Box3 b;
  b.lo = {x0, c.lo - 0.5f, z0}; b.hi = {x0 + w, c.hi + 0.1f, z0 + w};
  if (!f.sees(b)) return;
  const float d = length(vmax(vec3(0.0f), vmax(b.lo - eye, eye - b.hi)));
  const float allow = (rich ? 1.5f : 2.5f) * (d > 260 ? 1.8f : 1.0f);
  if (l == 0 || (d > w * 0.8f && c.off * k / std::max(1.0f, d) < allow)) {
    // (how far off it would be with every other corner, with every fourth: that of the larger square it is a quarter of)
    int f = 0;
    float off = c.off;
    for (int u = 1; u < 3 && l + u < LEVELS; u++) { const float o = chunks[l + u][(size_t)(z >> u) * side[l + u] + (x >> u)].off; if (o * k / std::max(1.0f, d) > allow * 0.9f) break; f = u; off = o; }
    if (chosen[0].size() + chosen[1].size() + chosen[2].size() < 1024) chosen[f].push_back({x0, z0, w / Q, off * 1.3f + 0.4f + 0.1f * (1 << (l + f))});
    return;
  }
  // (the nearest of the four first)
  const int hx = eye.x > x0 + w / 2, hz = eye.z > z0 + w / 2;
  for (int q : {0, 1, 2, 3}) choose(l - 1, x * 2 + (hx ^ (q & 1)), z * 2 + (hz ^ (q >> 1)), eye, k, f);
}
void Land::gather(const std::vector<Grown>& from, const Frustum& f, vec3 eye, float a, float b, float end, bool shade) {
  for (auto& g : from) {
    vec3 o = vmax(vec3(0.0f), vmax(g.box.lo - eye, eye - g.box.hi));
    if (o.x * o.x + o.z * o.z > end * end || !f.sees(g.box)) continue;
    for (u32 k = g.first; k < g.first + g.count; k++) {
      const Inst& i = all[k];
      const int kind = (int)(i.more & 255);
      const float dx = i.at.x - eye.x, dz = i.at.z - eye.z, d2 = dx * dx + dz * dz;
      if (d2 > end * end) continue;
      const vec2 z = plants::sizeOf(kind) * i.size;
      const bool lies = (i.more >> 16) != 0;
      if (!f.sees(i.at + vec3(0, z.x * 0.5f, 0), (lies ? z.x : z.x * 0.5f) + z.y * 0.6f)) continue;
      const int l = d2 < a * a ? 0 : d2 < b * b || kind >= TREES || lies ? 1 : 2;
      (void)shade;
      pick[kind][l].push_back(i);
    }
  }
}
Land::Lot Land::send(Buf& b, Lot to[KINDS][3]) {
  u32 n = 0;
  for (int k = 0; k < KINDS; k++) for (int l = 0; l < 3; l++) { to[k][l] = {n, (u32)pick[k][l].size()}; n += to[k][l].count; }
  if (n * sizeof(Inst) > b.bytes) { b.free(); b = gpu.buffer(nullptr, (u32)((n * 3 / 2 + 512) * sizeof(Inst)), D3D11_BIND_VERTEX_BUFFER, 0, true); }
  if (n) if (Inst* p = (Inst*)gpu.map(b)) { for (int k = 0; k < KINDS; k++) for (int l = 0; l < 3; l++) { std::memcpy(p, pick[k][l].data(), pick[k][l].size() * sizeof(Inst)); p += pick[k][l].size(); } gpu.unmap(b); }
  for (auto& k : pick) for (auto& l : k) l.clear();
  return {0, n};
}
void Land::frame(const View& v) {
  if (!map) return;
  if (!pictured) picture();
  rich = renderer.q.rich;
  const vec3 eye = v.cam.eye;
  const Frustum& f = renderer.eyeSees;
  const float k = renderer.rh / (2 * std::tan(v.cam.fov / 2));
  for (auto& c : chosen) c.clear();
  for (int z = 0; z < side[LEVELS - 1]; z++) for (int x = 0; x < side[LEVELS - 1]; x++) choose(LEVELS - 1, x, z, eye, k, f);
  { std::vector<vec4> l; for (auto& c : chosen) l.insert(l.end(), c.begin(), c.end()); gpu.fill(chunkInst, l.data(), (u32)(l.size() * 16)); }
  // (whoever looks through a scope sees that much further)
  const float zoom = clampv(1.1f / std::max(0.05f, v.cam.fov), 1.0f, 5.0f), a = (rich ? 38.0f : 24.0f) * zoom, b = (rich ? 150.0f : 92.0f) * zoom;
  gather(squares, f, eye, a, b, 2000, false);
  gather(scrub, f, eye, (rich ? 30.0f : 18.0f) * zoom, 1, (rich ? 260.0f : 150.0f) * zoom, false);
  send(plantInst, lots);
  seen = {(int)(chosen[0].size() + chosen[1].size() + chosen[2].size()), 0, 0, 0, 0, 0};
  for (int q = 0; q < KINDS; q++) if (q < TREES) seen.near_ += lots[q][0].count, seen.mid += lots[q][1].count, seen.far_ += lots[q][2].count; else seen.bushes += lots[q][0].count + lots[q][1].count;
  // ---- grass: squares of four metres round the eye
  const float reach = rich ? 34.0f : 19.0f;
  tufts.clear();
  const float gy = map->groundAt(eye.x, eye.z);
  if (eye.y - gy < reach) for (float z = std::floor((eye.z - reach) / 4) * 4; z < eye.z + reach; z += 4) for (float x = std::floor((eye.x - reach) / 4) * 4; x < eye.x + reach; x += 4) {
    if (std::fabs(x + 2) > map->gridHalf - 6 || std::fabs(z + 2) > map->gridHalf - 6) continue;
    const float dx = std::max(0.0f, std::fabs(x + 2 - eye.x) - 2), dz = std::max(0.0f, std::fabs(z + 2 - eye.z) - 2);
    if (dx * dx + dz * dz > reach * reach) continue;
    const float h = map->groundAt(x + 2, z + 2);
    Box3 q;
    q.lo = {x - 0.5f, h - 2.2f, z - 0.5f}; q.hi = {x + 4.5f, h + 2.8f, z + 4.5f};
    if (f.sees(q) && tufts.size() < 512) tufts.push_back({x, z, 4, 0});
  }
  std::sort(tufts.begin(), tufts.end(), [&](const vec4& p, const vec4& q) { return sq(p.x + 2 - eye.x) + sq(p.y + 2 - eye.z) < sq(q.x + 2 - eye.x) + sq(q.y + 2 - eye.z); });
  gpu.fill(tiles, tufts.data(), (u32)(tufts.size() * 16));
  seen.tufts = (int)tufts.size();
  // ---- the wind, and what blasts do to it all
  blown += v.dt;
  auto& D = data.v;
  D.size.w = reach;
  D.blow = {windWay.x, windWay.y, wind, blown};
  D.blastMore = {0, 0, 0, 0};
  for (size_t q = 0; q < blasts.size();) { Blast& o = blasts[q]; o.t += v.dt; const float far_ = o.t * 34; if (far_ > o.reach) { blasts.erase(blasts.begin() + (long)q); continue; } D.blast[q] = {o.at, far_}; D.blastMore[(int)q] = o.much * (1 - far_ / o.reach); q++; }
}
void Land::bindPictures(int stage) {
  data.put(3);
  if (stage != 1) { gpu.vsTex(24, height.srv); gpu.vsTex(11, renderer.noise.srv); }
  if (stage == 0) {
    gpu.vsTex(25, slope.srv); gpu.vsTex(26, cover[0].srv); gpu.vsTex(27, cover[1].srv); gpu.vsTex(3, renderer.lights.srv); gpu.vsTex(4, renderer.lightWays.srv);
    gpu.psTex(0, renderer.surfCol.srv); gpu.psTex(1, renderer.surfWay.srv); gpu.psTex(3, renderer.lights.srv); gpu.psTex(4, renderer.lightWays.srv);
    gpu.psTex(24, height.srv); gpu.psTex(25, slope.srv); gpu.psTex(26, cover[0].srv); gpu.psTex(27, cover[1].srv);
    gpu.psTex(12, hillTex.srv);
  }
  gpu.psTex(28, plantTex.srv); gpu.psTex(29, farPic.srv); gpu.psTex(30, farWay.srv);
}
void Land::drawLand(bool depthOnly, bool again) {
  if (chosen[0].empty() && chosen[1].empty() && chosen[2].empty()) return;
  if (depthOnly) { gpu.state(Gpu::NOCOLOR, Gpu::D_WRITE, Gpu::R_BACK); gpu.use(gpu.vs("landdepth_vs"), nullptr, inPatch); }
  else { gpu.state(Gpu::SOLID, again ? Gpu::D_TEST : Gpu::D_WRITE, again ? Gpu::R_AGAIN : Gpu::R_BACK); gpu.use(gpu.vs("land_vs"), gpu.ps(rich ? "land_ps" : "land_ps:LOW=1"), inPatch); }
  ID3D11Buffer* b[2] = {patch.b, chunkInst.b};
  UINT st[2] = {4, 16}, off[2] = {0, 0};
  gpu.ctx->IASetVertexBuffers(0, 2, b, st, off);
  gpu.ctx->IASetIndexBuffer(patchIndex.b, DXGI_FORMAT_R16_UINT, 0);
  UINT at = 0;
  for (int q = 0; q < 3; q++) if (const UINT n = (UINT)chosen[q].size()) {
    gpu.ctx->DrawIndexedInstanced(patchCount[q], n, patchFrom[q], 0, at);
    at += n;
    renderer.draws++; renderer.tris += (int)(patchCount[q] / 3 * n);
  }
}
// pass: 0 what it looks like, 1 where it is, 2 its shade
void Land::drawPlants(Buf& inst, Lot lot[KINDS][3], int pass, bool again) {
  if (!inst.b) return;
  ID3D11Buffer* b[2] = {meshV.b, inst.b};
  UINT st[2] = {sizeof(plants::Vert), sizeof(Inst)}, off[2] = {0, 0};
  gpu.ctx->IASetVertexBuffers(0, 2, b, st, off);
  gpu.ctx->IASetIndexBuffer(meshI.b, DXGI_FORMAT_R16_UINT, 0);
  if (pass == 2) gpu.state(Gpu::NOCOLOR, Gpu::D_SHADOW, Gpu::R_SHADOWBOTH);
  else if (pass == 1) gpu.state(Gpu::NOCOLOR, Gpu::D_WRITE, Gpu::R_BOTH);
  else gpu.state(Gpu::SOLID, again ? Gpu::D_TEST : Gpu::D_WRITE, again ? Gpu::R_AGAINBOTH : Gpu::R_BOTH);
  gpu.use(gpu.vs(pass == 2 ? "plantshadow_vs" : pass ? "plantdepth_vs" : "plant_vs"), gpu.ps(pass ? "plantdepth_ps" : rich ? "plant_ps" : "plant_ps:LOW=1"), inPlant);
  for (int l = 0; l < 2; l++) for (int k = 0; k < KINDS; k++) if (lot[k][l].count) {
    const Range& r = range[k][l];
    gpu.ctx->DrawIndexedInstanced(r.count, lot[k][l].count, r.index, (INT)r.vert, lot[k][l].first);
    renderer.draws++; renderer.tris += (int)(r.count / 3 * lot[k][l].count);
  }
}
static void drawFar(ID3D11InputLayout* in, const char* v, const char* p, u32 first, u32 n) {
  gpu.use(gpu.vs(v), gpu.ps(p), in);
  gpu.ctx->DrawInstanced(6, n, 0, first);
  renderer.draws++; renderer.tris += (int)n * 2;
}
void Land::shadows(int c, const Frustum& f) {
  if (!map) return;
  const vec3 eye = renderer.frame.v.eye;
  // (the last of the three reaches far: there the picture of a tree is enough to throw its shade)
  gather(squares, f, eye, 0, c == 2 ? 0 : 200, c == 0 ? 60.0f : c == 1 ? 110.0f : 190.0f, true);
  if (c < 2) gather(scrub, f, eye, 0, 1, c ? 48.0f : 16.0f, true);
  Lot n = send(plantInst2, lotsShade);
  if (!n.count) return;
  bindPictures(2);
  drawPlants(plantInst2, lotsShade, 2, false);
  for (int k = 0; k < TREES; k++) if (lotsShade[k][2].count) drawFar(inFar, "treeshadow_vs", "treedepth_ps", lotsShade[k][2].first, lotsShade[k][2].count);
}
void Land::depth() {
  if (!map) return;
  bindPictures(2);
  drawPlants(plantInst, lots, 1, false);
  drawLand(true, false);
}
void Land::solid(bool again) {
  if (!map) return;
  bindPictures(0);
  drawPlants(plantInst, lots, 0, again);
  renderer.mark("plants");
  // grass: over all of it, since what lies behind it need not be drawn then
  if (!tufts.empty()) {
    gpu.state(Gpu::SOLID, Gpu::D_WRITE, Gpu::R_BOTH);
    gpu.use(gpu.vs("tuft_vs"), gpu.ps("tuft_ps"), inTile);
    ID3D11Buffer* b[2] = {nullptr, tiles.b};
    UINT st[2] = {0, 16}, off[2] = {0, 0};
    gpu.ctx->IASetVertexBuffers(0, 2, b, st, off);
    const int many = rich ? 52 : 26;
    gpu.ctx->DrawInstanced((UINT)many * 12, (UINT)tufts.size(), 0, 0);
    renderer.draws++; renderer.tris += many * 4 * (int)tufts.size();
  }
  renderer.mark("grass");
  drawLand(false, again);
  renderer.mark("ground");
  gpu.state(Gpu::SOLID, Gpu::D_WRITE, Gpu::R_BOTH);
  ID3D11Buffer* b[2] = {nullptr, plantInst.b};
  UINT st[2] = {0, sizeof(Inst)}, off[2] = {0, 0};
  if (plantInst.b) { gpu.ctx->IASetVertexBuffers(0, 2, b, st, off); for (int k = 0; k < TREES; k++) if (lots[k][2].count) drawFar(inFar, "tree_vs", "tree_ps", lots[k][2].first, lots[k][2].count); }
  if (beyondCount) {
    gpu.state(Gpu::SOLID, Gpu::D_WRITE, Gpu::R_BOTH);
    gpu.use(gpu.vs("beyond_vs"), gpu.ps("beyond_ps"), inBeyond);
    UINT s = 24, o = 0;
    gpu.ctx->IASetVertexBuffers(0, 1, &beyondV.b, &s, &o);
    gpu.ctx->IASetIndexBuffer(beyondI.b, DXGI_FORMAT_R16_UINT, 0);
    gpu.ctx->DrawIndexed(beyondCount, 0, 0);
    renderer.draws++; renderer.tris += (int)beyondCount / 3;
  }
  gpu.vsTex(3, nullptr); gpu.vsTex(4, nullptr);
}
void Land::water() {
  if (!map || !waterCount) return;
  bindPictures(0);
  gpu.state(Gpu::PREMUL, Gpu::D_TEST, Gpu::R_BOTH);
  gpu.use(gpu.vs("water_vs"), gpu.ps(rich ? "water_ps" : "water_ps:LOW=1"), inWater);
  UINT s = 24, o = 0;
  gpu.ctx->IASetVertexBuffers(0, 1, &waterV.b, &s, &o);
  gpu.ctx->Draw(waterCount, 0);
  renderer.draws++; renderer.tris += (int)waterCount / 3;
  gpu.vsTex(3, nullptr); gpu.vsTex(4, nullptr);
}

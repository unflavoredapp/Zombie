#include "render.h"
#include "../base/jobs.h"
#include "../base/rng.h"
#include "../world/surfaces.h"

Renderer renderer;

static const D3D11_INPUT_ELEMENT_DESC WORLD_IN[] = {
    {"POSITION", 0, DXGI_FORMAT_R32G32B32_FLOAT, 0, 0, D3D11_INPUT_PER_VERTEX_DATA, 0},   {"NORMAL", 0, DXGI_FORMAT_R8G8B8A8_SNORM, 1, 0, D3D11_INPUT_PER_VERTEX_DATA, 0},
    {"UV", 0, DXGI_FORMAT_R16G16_UNORM, 1, 4, D3D11_INPUT_PER_VERTEX_DATA, 0},            {"LUV", 0, DXGI_FORMAT_R16G16_UNORM, 1, 8, D3D11_INPUT_PER_VERTEX_DATA, 0},
    {"LRGB", 0, DXGI_FORMAT_R11G11B10_FLOAT, 1, 8, D3D11_INPUT_PER_VERTEX_DATA, 0},       {"IDS", 0, DXGI_FORMAT_R8G8B8A8_UINT, 1, 12, D3D11_INPUT_PER_VERTEX_DATA, 0},
    {"COLOR", 0, DXGI_FORMAT_R8G8B8A8_UNORM, 1, 16, D3D11_INPUT_PER_VERTEX_DATA, 0},      {"EDGE", 0, DXGI_FORMAT_R16G16B16A16_FLOAT, 1, 20, D3D11_INPUT_PER_VERTEX_DATA, 0}};
static const D3D11_INPUT_ELEMENT_DESC CUT_IN[] = {WORLD_IN[0], WORLD_IN[2], WORLD_IN[5]};
static constexpr int REST = (int)sizeof(WVert) - 12;
static const float NEAR_Z = 0.05f;

bool Renderer::open(HWND wnd, int w, int h, const Pack& assets) {
  if (!gpu.open(wnd, w, h)) return false;
  if (!gpu.shaders(assets.get("shaders.bin"))) { logf("render: no shaders"); return false; }
  inWorld = gpu.layout("world_vs", WORLD_IN, countOf(WORLD_IN));
  inPos = gpu.layout("depth_vs", WORLD_IN, 1);
  inCut = gpu.layout("cutdepth_vs", CUT_IN, countOf(CUT_IN));
  frame.make(); mats.make(); cast.make(); post.make(); rooms.make();
  Reader t = assets.get("tints.bin").reader();
  tints.resize(t.get<u32>());
  for (auto& c : tints) c = t.get<vec3>();
  loadSurfaces(assets.get("surfaces.tex"), assets.get("more.tex"));
  makeNoise();
  u32 one = 0xffffffff, none = 0xff000000;
  D3D11_SUBRESOURCE_DATA d{&one, 4, 0}, e{&none, 4, 0};
  white = gpu.texture(1, 1, DXGI_FORMAT_R8G8B8A8_UNORM, TU_SHOW, 1, 1, &d);
  blackTex = gpu.texture(1, 1, DXGI_FORMAT_R8G8B8A8_UNORM, TU_SHOW, 1, 1, &e);
  tiny = gpu.texture(1, 1, DXGI_FORMAT_R32_FLOAT, TU_TARGET);
  for (auto& r : tinyRead) { D3D11_TEXTURE2D_DESC s{}; s.Width = s.Height = 1; s.MipLevels = s.ArraySize = 1; s.Format = DXGI_FORMAT_R32_FLOAT; s.SampleDesc.Count = 1; s.Usage = D3D11_USAGE_STAGING; s.CPUAccessFlags = D3D11_CPU_ACCESS_READ; gpu.dev->CreateTexture2D(&s, nullptr, &r); }
  makeTargets();
  for (int i = 0; i < matCount() && i < 256; i++) {
    const MatDef& m = matDefs()[i];
    auto lin = [](u32 h, int b) { float v = ((h >> b) & 255) / 255.0f; return v * v / 0.6f; };
    vec3 c = i < (int)tints.size() ? tints[i] : vec3(lin(m.color, 16), lin(m.color, 8), lin(m.color, 0));
    int s = surfaceOf(m.surface);
    float w = m.glow > 0 ? m.glow : m.flags & MF_CUT ? -(float)(cutLayer[s] + 1) : 0;
    mats.v.tint[i] = {c, m.rough};
    mats.v.look[i] = {(float)s, m.metal, m.bump, w};
    mats.v.more[i] = {std::string_view(m.surface) == "plaster_worn" ? (float)surfaceOf("plaster") : -1.0f, 0, 0, 0};
  }
  return true;
}
void Renderer::loadSurfaces(Blob b, Blob more) {
  Reader r = b.reader(), r2 = more.reader();
  cutLayer.assign(SURFACE_COUNT, 0);
  if (r.get<u32>() != 0x5854474f) { logf("render: no surfaces"); return; }
  int n = (int)r.get<u32>(), mips = (int)r.get<u32>(), layers = (int)r.get<u32>(), cuts = (int)r.get<u32>();
  int skip = q.sharpSurfaces ? 0 : 1;
  std::vector<D3D11_SUBRESOURCE_DATA> a, c, k;
  auto take = [&](Reader& f, int count) {
    for (int l = 0; l < count; l++) for (int m = 0; m < mips; m++) {
      int s = n >> m, rows = s / 4;
      const u8 *p = f.take((size_t)rows * rows * 16), *g = f.take((size_t)rows * rows * 16);
      if (m < skip) continue;
      a.push_back({p, (UINT)rows * 16, 0}); c.push_back({g, (UINT)rows * 16, 0});
    }
  };
  take(r, layers);
  // (what has come since lies in a file of its own, after the others: SURFACES goes on with it)
  if (more.n && r2.get<u32>() == 0x5854474f) {
    int n2 = (int)r2.get<u32>(), m2 = (int)r2.get<u32>(), l2 = (int)r2.get<u32>();
    r2.get<u32>();
    if (n2 == n && m2 == mips) take(r2, l2), layers += l2;
    if (r2.bad) { logf("render: more.tex is cut short"); return; }
  }
  if (layers < SURFACE_COUNT) logf("render: %d surfaces of %d", layers, SURFACE_COUNT);
  for (int l = 0; l < cuts; l++) {
    u32 which = r.get<u32>();
    cutLayer[which] = l;
    for (int m = 0; m < mips; m++) { int rows = (n >> m) / 4; const u8* p = r.take((size_t)rows * rows * 8); if (m >= skip) k.push_back({p, (UINT)rows * 8, 0}); }
  }
  if (r.bad) { logf("render: the surfaces are cut short"); return; }
  surfCol = gpu.texture(n >> skip, n >> skip, DXGI_FORMAT_BC7_UNORM_SRGB, TU_SHOW, layers, mips - skip, a.data());
  surfWay = gpu.texture(n >> skip, n >> skip, DXGI_FORMAT_BC5_UNORM, TU_SHOW, layers, mips - skip, c.data());
  surfCut = gpu.texture(n >> skip, n >> skip, DXGI_FORMAT_BC4_UNORM, TU_SHOW, std::max(2, cuts), mips - skip, k.data());
}
void Renderer::makeNoise() {
  constexpr int N = 256;
  std::vector<u8> p((size_t)N * N * 4);
  auto h = [](int x, int y, u32 s) { u32 q = (u32)x * 374761393u + (u32)y * 668265263u + s * 2246822519u; q = (q ^ (q >> 13)) * 1274126177u; return ((q ^ (q >> 16)) & 0xffffff) / 16777215.0f; };
  auto n = [&](float x, float y, int per, u32 s) {
    int i = (int)std::floor(x), j = (int)std::floor(y);
    float a = x - i, b = y - j;
    a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b);
    auto g = [&](int u, int v) { return h(((i + u) % per + per) % per, ((j + v) % per + per) % per, s); };
    return mixf(mixf(g(0, 0), g(1, 0), a), mixf(g(0, 1), g(1, 1), a), b);
  };
  for (int c = 0; c < 4; c++) {
    std::vector<float> v((size_t)N * N);
    float lo = 1e9f, hi = -1e9f;
    for (int y = 0; y < N; y++) for (int x = 0; x < N; x++) {
      float s = 0, a = 1;
      for (int o = 0, per = c == 0 ? 4 : c == 1 ? 8 : 16; o < 5; o++, per *= 2) { s += n((float)x / N * per, (float)y / N * per, per, c * 97 + o) * a; a *= 0.55f; }
      v[(size_t)y * N + x] = s; lo = std::min(lo, s); hi = std::max(hi, s);
    }
    for (size_t i = 0; i < v.size(); i++) p[i * 4 + c] = (u8)(sat((v[i] - lo) / (hi - lo)) * 255);
  }
  std::vector<std::vector<u8>> m{p};
  std::vector<D3D11_SUBRESOURCE_DATA> d;
  for (int s = N / 2; s >= 1; s /= 2) {
    std::vector<u8> q((size_t)s * s * 4);
    auto& f = m.back();
    for (int y = 0; y < s; y++) for (int x = 0; x < s; x++) for (int c = 0; c < 4; c++) q[((size_t)y * s + x) * 4 + c] = (u8)((f[((size_t)y * 2 * s * 2 + x * 2) * 4 + c] + f[((size_t)y * 2 * s * 2 + x * 2 + 1) * 4 + c] + f[((size_t)(y * 2 + 1) * s * 2 + x * 2) * 4 + c] + f[((size_t)(y * 2 + 1) * s * 2 + x * 2 + 1) * 4 + c]) / 4);
    m.push_back(std::move(q));
  }
  int s = N;
  for (auto& l : m) { d.push_back({l.data(), (UINT)s * 4, 0}); s /= 2; }
  noise = gpu.texture(N, N, DXGI_FORMAT_R8G8B8A8_UNORM, TU_SHOW, 1, (int)m.size(), d.data());
}
void Renderer::makeTargets() {
  makePictures();
  gpu.aniso(q.aniso);
  for (Tex* t : {&soft[0], &soft[1], &shadow}) t->free();
  for (auto& s : soft) s = gpu.texture(std::max(1, gpu.width / 8), std::max(1, gpu.height / 8), DXGI_FORMAT_R8G8B8A8_UNORM, TU_TARGET);
  int ss = q.shadows == 0 ? 0 : q.shadows == 1 ? 1024 : 1536;
  if (ss) shadow = gpu.texture(ss, ss, DXGI_FORMAT_D16_UNORM, TU_DEPTH, 4);  // (the fourth: the weapon in our own hands)
  shadowsOld = true;
}
void Renderer::rescale(int k) { if (k == q.scale) return; q.scale = k; makePictures(); }
// what the world is drawn into: its size is told by q.scale
void Renderer::makePictures() {
  for (Tex* t : {&color, &depth, &moved, &half, &ao, &aoSoft, &hist[0], &hist[1]}) t->free();
  for (auto& b : bloom) b.free();
  rw = std::max(64, gpu.width * clampv(q.scale, 40, 100) / 100); rh = std::max(36, gpu.height * clampv(q.scale, 40, 100) / 100);
  const DXGI_FORMAT F = DXGI_FORMAT_R11G11B10_FLOAT;
  color = gpu.texture(rw, rh, F, TU_TARGET);
  depth = gpu.texture(rw, rh, DXGI_FORMAT_D32_FLOAT, TU_DEPTH);
  moved = gpu.texture(rw, rh, DXGI_FORMAT_R16G16_FLOAT, TU_TARGET);
  int hw = (rw + 1) / 2, hh = (rh + 1) / 2;
  half = gpu.texture(hw, hh, DXGI_FORMAT_R32_FLOAT, TU_TARGET);
  ao = gpu.texture(hw, hh, DXGI_FORMAT_R8_UNORM, TU_TARGET);
  aoSoft = gpu.texture(hw, hh, DXGI_FORMAT_R8_UNORM, TU_TARGET);
  for (auto& t : hist) t = gpu.texture(rw, rh, F, TU_TARGET);
  int w = rw, h = rh;
  // (on low the glow begins at a quarter of the size)
  if (!q.rich) w /= 2, h /= 2;
  for (auto& b : bloom) { w = std::max(1, w / 2); h = std::max(1, h / 2); b = gpu.texture(w, h, F, TU_TARGET); }
  histOk = false;
}
void Renderer::resize(int w, int h) { gpu.resize(w, h); makeTargets(); }
void Renderer::close() { gpu.close(); }

// ---------------------------------------------------------------- the map
int Renderer::cellOf(vec3 p) const { return clampv((int)((p.z - cellFrom) / cellSize), 0, nz - 1) * nx + clampv((int)((p.x - cellFrom) / cellSize), 0, nx - 1); }
void Renderer::setMap(const MapData& m, const std::vector<Model>& models, Blob sky, Blob rooms_) {
  double t0 = now();
  for (auto& c : cells) for (auto& l : c.list) { l.pos.free(); l.rest.free(); l.index.free(); }
  map = &m;
  env = m.env;
  cellSize = m.gridHalf > 400 ? 48.0f : 16.0f;
  cellFrom = -m.gridHalf;
  nx = nz = (int)std::ceil(2 * m.gridHalf / cellSize);
  cells.assign((size_t)nx * nz, Cell{});
  std::vector<std::vector<u32>> parts(cells.size()), props(cells.size());
  for (u32 i = 0; i < m.parts.size(); i++) parts[cellOf(m.parts[i].pos)].push_back(i);
  for (u32 i = 0; i < m.props.size(); i++) props[cellOf(m.props[i].pos)].push_back(i);
  int per = (int)std::lround(cellSize / m.gridStep);
  std::vector<std::array<MeshOut, 3>> made(cells.size());
  jobs().each((int)cells.size(), [&](int k) {
    MeshOut* o = made[k].data();
    for (u32 i : parts[k]) { int l = listOf(m.parts[i].mat); if (l >= 0) partMesh(m, i, o[l]); }
    for (u32 i : props[k]) { const Prop& p = m.props[i]; modelMesh(models[p.model], p, m.propLight.empty() ? nullptr : &m.propLight[p.light], m.propSun.empty() ? nullptr : &m.propSun[p.light / 4], o); }
    groundMesh(m, (k % nx) * per, (k / nx) * per, per, o[0]);
  });
  size_t verts = 0, idx = 0;
  for (size_t k = 0; k < cells.size(); k++) { for (auto& l : made[k]) verts += l.v.size(), idx += l.i.size(); setCell((int)k, made[k].data()); }
  // the light it stands in
  lights.free(); lightWays.free();
  if (m.lightPages) {
    std::vector<D3D11_SUBRESOURCE_DATA> a, b;
    size_t n = (size_t)m.lightSize * m.lightSize;
    int layers = std::max(2u, m.lightPages);
    for (int i = 0; i < layers; i++) { size_t p = std::min((u32)i, m.lightPages - 1); a.push_back({&m.light[p * n], m.lightSize * 4, 0}); b.push_back({&m.lightDir[p * n], m.lightSize * 4, 0}); }
    lights = gpu.texture(m.lightSize, m.lightSize, DXGI_FORMAT_R11G11B10_FLOAT, TU_CHANGE, layers, 1, a.data());
    lightWays = gpu.texture(m.lightSize, m.lightSize, DXGI_FORMAT_R8G8B8A8_UNORM, TU_CHANGE, layers, 1, b.data());
  }
  makeSky(sky);
  makeRooms(rooms_);
  histOk = false; shadowsOld = true;
  logf("render: %s, %zu corners, %zu triangles, %d squares, %.2f s", m.id.c_str(), verts, idx / 3, nx * nz, now() - t0);
}
void Renderer::putCell(int k, Cell c) {
  for (auto& L : cells[k].list) { L.pos.free(); L.rest.free(); L.index.free(); }
  cells[k] = c;
}
Cell Renderer::makeCell(const MeshOut lists[3]) {
  Cell c;
  c.box = Box3();
  for (int l = 0; l < 3; l++) {
    auto& L = c.list[l];
    const MeshOut& o = lists[l];
    if (o.i.empty()) continue;
    std::vector<vec3> p(o.v.size());
    std::vector<u8> r(o.v.size() * REST);
    for (size_t i = 0; i < o.v.size(); i++) { p[i] = o.v[i].pos; c.box.add(p[i]); std::memcpy(&r[i * REST], (const u8*)&o.v[i] + 12, REST); }
    L.pos = gpu.buffer(p.data(), (u32)(p.size() * 12), D3D11_BIND_VERTEX_BUFFER);
    L.rest = gpu.buffer(r.data(), (u32)r.size(), D3D11_BIND_VERTEX_BUFFER);
    L.wide = o.v.size() > 65535;
    if (L.wide) L.index = gpu.buffer(o.i.data(), (u32)(o.i.size() * 4), D3D11_BIND_INDEX_BUFFER);
    else { std::vector<u16> s(o.i.begin(), o.i.end()); L.index = gpu.buffer(s.data(), (u32)(s.size() * 2), D3D11_BIND_INDEX_BUFFER); }
    L.count = (u32)o.i.size();
    c.on = true;
  }
  return c;
}
// each room as it looks from its middle (tools/cook.cpp): what is polished in it mirrors that
void Renderer::makeRooms(Blob b) {
  roomCube.free(); roomGrid.free();
  rooms.v = RoomData();
  Reader r = b.reader();
  if (!b.n || r.get<u32>() != 0x4d52474f || gpu.dev->GetFeatureLevel() < D3D_FEATURE_LEVEL_10_1) return;
  int n = (int)r.get<u32>(), s = (int)r.get<u32>(), mips = (int)r.get<u32>();
  vec3 from = r.get<vec3>(), step = r.get<vec3>();
  int gx = (int)r.get<u32>(), gy = (int)r.get<u32>(), gz = (int)r.get<u32>();
  if (n < 1 || n > ROOMS || gy < 2) return;
  size_t cells_ = (size_t)gx * gy * gz;
  const u8* g = r.take(cells_);
  size_t at = 4 + 12 + 24 + 12 + cells_;
  r.take((4 - at % 4) % 4);
  for (int k = 0; k < n; k++) { rooms.v.lo[k] = {r.get<vec3>(), 0}; rooms.v.hi[k] = {r.get<vec3>(), 0}; rooms.v.eye[k] = {r.get<vec3>(), 0}; }
  std::vector<D3D11_SUBRESOURCE_DATA> d;
  for (int i = 0; i < n * 6; i++) for (int m = 0; m < mips; m++) { int w = s >> m; d.push_back({r.take((size_t)w * w * 4), (UINT)w * 4, 0}); }
  if (r.bad) { logf("render: the rooms are cut short"); rooms.v = RoomData(); return; }
  // (one alone is given twice: an array it has to be)
  if (n == 1) { auto e = d; d.insert(d.end(), e.begin(), e.end()); }
  roomCube = gpu.texture(s, s, DXGI_FORMAT_R11G11B10_FLOAT, TU_CUBE, std::max(2, n) * 6, mips, d.data());
  std::vector<D3D11_SUBRESOURCE_DATA> q;
  for (int y = 0; y < gy; y++) q.push_back({g + (size_t)y * gx * gz, (UINT)gx, 0});
  roomGrid = gpu.texture(gx, gz, DXGI_FORMAT_R8_UINT, TU_SHOW, gy, 1, q.data());
  if (!roomCube.srv || !roomGrid.srv) return;
  rooms.v.from = {from, 1}; rooms.v.step = {vec3(1 / step.x, 1 / step.y, 1 / step.z), 0};
  logf("render: %d rooms that mirror", n);
}
void Renderer::makeSky(Blob b) {
  Reader r = b.reader();
  u32 w = r.get<u32>(), h = r.get<u32>();
  skyPic.free(); skyBox.free();
  const u8* p = r.take((size_t)w * h * 4);
  if (!p) { u32 grey = packLight(vec3(0.5f)); D3D11_SUBRESOURCE_DATA d{&grey, 4, 0}; skyPic = gpu.texture(1, 1, DXGI_FORMAT_R11G11B10_FLOAT, TU_SHOW, 1, 1, &d); }
  else { D3D11_SUBRESOURCE_DATA d{p, w * 4, 0}; skyPic = gpu.texture((int)w, (int)h, DXGI_FORMAT_R11G11B10_FLOAT, TU_SHOW, 1, 1, &d); }
  // the box that things mirror: sharp, then duller and duller
  constexpr int N = 128, M = 7;
  Tex raw = gpu.texture(N, N, DXGI_FORMAT_R11G11B10_FLOAT, TU_TARGET | TU_CUBE, 6, 1);
  skyBox = gpu.texture(N, N, DXGI_FORMAT_R11G11B10_FLOAT, TU_TARGET | TU_CUBE, 6, M);
  frame.v.sunDir = env.sunDir; frame.v.sunCol = env.sun; frame.v.skyUp = env.skyUp; frame.v.fogCol = env.fog; frame.v.expose = 1;
  frame.put(0);
  gpu.bindSamplers();
  gpu.state(Gpu::SOLID, Gpu::D_OFF, Gpu::R_BOTH);
  gpu.ctx->IASetPrimitiveTopology(D3D11_PRIMITIVE_TOPOLOGY_TRIANGLELIST);
  static const vec3 F[6][3] = {{{0, 0, -1}, {0, -1, 0}, {1, 0, 0}}, {{0, 0, 1}, {0, -1, 0}, {-1, 0, 0}}, {{1, 0, 0}, {0, 0, 1}, {0, 1, 0}}, {{1, 0, 0}, {0, 0, -1}, {0, -1, 0}}, {{1, 0, 0}, {0, -1, 0}, {0, 0, 1}}, {{-1, 0, 0}, {0, -1, 0}, {0, 0, -1}}};
  for (int m = -1; m < M; m++) for (int f = 0; f < 6; f++) {
    int s = m < 0 ? N : N >> m;
    gpu.clearTex(0, 2);
    gpu.targets(m < 0 ? raw.rtv[f] : skyBox.rtv[(size_t)m * 6 + f], nullptr, s, s);
    post.v.px = {F[f][0], 0}; post.v.a = {F[f][1], 0}; post.v.b = {F[f][2], 0};
    post.v.c = {std::max(0.03f, (float)m / (M - 1)), 0, 0, 0};
    post.put(1);
    if (m < 0) { gpu.use(gpu.vs("full_vs"), gpu.ps("skyface_ps"), nullptr); gpu.psTex(0, skyPic.srv); }
    else { gpu.use(gpu.vs("full_vs"), gpu.ps("skysoft_ps"), nullptr); gpu.psTex(1, raw.srv); }
    gpu.triangle();
  }
  gpu.clearTex(0, 2);
  gpu.targets(nullptr, nullptr, 1, 1);
  raw.free();
}

// ---------------------------------------------------------------- a frame
std::vector<int> Renderer::nearFirst(vec3 eye, const Frustum& f) {
  std::vector<std::pair<float, int>> o;
  for (int k = 0; k < (int)cells.size(); k++) if (cells[k].on && f.sees(cells[k].box)) { vec3 d = vmax(vec3(0.0f), vmax(cells[k].box.lo - eye, eye - cells[k].box.hi)); o.push_back({length2(d), k}); }
  std::sort(o.begin(), o.end());
  std::vector<int> r;
  for (auto& p : o) r.push_back(p.second);
  return r;
}
// pass: 0 where things are only, 1 all there is to know of them
void Renderer::drawCells(int list, const Frustum& f, int pass, const std::vector<int>& order) {
  (void)f;
  for (int k : order) {
    auto& L = cells[k].list[list];
    if (!L.count) continue;
    ID3D11Buffer* b[2] = {L.pos.b, L.rest.b};
    UINT st[2] = {12, (UINT)REST}, off[2] = {0, 0};
    gpu.ctx->IASetVertexBuffers(0, pass ? 2 : 1, b, st, off);
    gpu.ctx->IASetIndexBuffer(L.index.b, L.wide ? DXGI_FORMAT_R32_UINT : DXGI_FORMAT_R16_UINT, 0);
    gpu.ctx->DrawIndexed(L.count, 0, 0);
    draws++; tris += L.count / 3;
  }
}
void Renderer::putLoose() {
  for (int l = 0; l < 3; l++) {
    auto& b = looseBuf[l];
    MeshOut& o = loose[l];
    b.count = (u32)o.i.size();
    if (!b.count) continue;
    if (o.v.size() > b.room) { b.room = (u32)o.v.size() * 3 / 2 + 1024; b.pos.free(); b.rest.free(); b.pos = gpu.buffer(nullptr, b.room * 12, D3D11_BIND_VERTEX_BUFFER, 0, true); b.rest = gpu.buffer(nullptr, b.room * REST, D3D11_BIND_VERTEX_BUFFER, 0, true); }
    if (o.i.size() > b.roomI) { b.roomI = (u32)o.i.size() * 3 / 2 + 3072; b.index.free(); b.index = gpu.buffer(nullptr, b.roomI * 4, D3D11_BIND_INDEX_BUFFER, 0, true); }
    vec3* p = (vec3*)gpu.map(b.pos);
    if (p) { for (size_t i = 0; i < o.v.size(); i++) p[i] = o.v[i].pos; gpu.unmap(b.pos); }
    u8* r = (u8*)gpu.map(b.rest);
    if (r) { for (size_t i = 0; i < o.v.size(); i++) std::memcpy(r + i * REST, (const u8*)&o.v[i] + 12, REST); gpu.unmap(b.rest); }
    gpu.fill(b.index, o.i.data(), (u32)(o.i.size() * 4));
  }
}
void Renderer::drawLoose(int l, int pass) {
  auto& b = looseBuf[l];
  if (!b.count) return;
  ID3D11Buffer* v[2] = {b.pos.b, b.rest.b};
  UINT st[2] = {12, (UINT)REST}, off[2] = {0, 0};
  gpu.ctx->IASetVertexBuffers(0, pass ? 2 : 1, v, st, off);
  gpu.ctx->IASetIndexBuffer(b.index.b, DXGI_FORMAT_R32_UINT, 0);
  gpu.ctx->DrawIndexed(b.count, 0, 0);
  draws++; tris += b.count / 3;
}
void Renderer::shadows(const View& v) {
  auto& F = frame.v;
  F.sunSplit = {0, 0, 0, 0};
  if (!shadow || luma(env.sun) < 0.02f) return;
  float reach[3] = {10, 34, 110}, from = 0.05f;
  int size = shadow.w;
  bool all_ = shadowsOld || v.cut || q.rich;
  shadowsOld = false;
  F.sunSplit = {reach[0], reach[1], reach[2], 3};
  F.sunTexel.w = 1.0f / size;
  vec3 L = env.sunDir, up = std::fabs(L.y) > 0.95f ? vec3(1, 0, 0) : vec3(0, 1, 0);
  vec3 fwd = rotate(v.cam.rot, {0, 0, -1});
  float ty = std::tan(v.cam.fov / 2), tx = ty * gpu.width / std::max(1, gpu.height), k2 = tx * tx + ty * ty;
  for (int c = 0; c < 3; c++) {
    // (on low the two further ones take turns: a sixtieth of a second later there is not seen)
    if (!all_ && c && (c == 1) != (frameNo % 2 == 0)) { from = reach[c] * 0.92f; continue; }
    // the ball round what the eye sees between here and there
    float n = from, f = reach[c], r;
    vec3 mid;
    if (k2 >= (f - n) / (f + n)) { mid = v.cam.eye + fwd * f; r = f * std::sqrt(k2); }
    else { mid = v.cam.eye + fwd * (0.5f * (f + n) * (1 + k2)); r = 0.5f * std::sqrt((f - n) * (f - n) + 2 * (f * f + n * n) * k2 + (f + n) * (f + n) * k2 * k2); }
    if (!all_ && c) r *= 1.10f;   // (and holds a little more, for the turn of a head until its next)
    r = std::ceil(r * 8) / 8;
    float texel = 2 * r / size, depthR = 160;
    mat4 look = lookAt(mid + L * depthR, mid, up);
    // (kept to whole texels of the world, or every edge would crawl as one walks)
    vec4 o = look * vec4(0, 0, 0, 1);
    look.m[12] += std::round(o.x / texel) * texel - o.x;
    look.m[13] += std::round(o.y / texel) * texel - o.y;
    mat4 proj = orthographic(-r, r, -r, r, 0, depthR * 2), all = proj * look;
    mat4 toTex;
    toTex.m[0] = 0.5f; toTex.m[5] = -0.5f; toTex.m[12] = 0.5f; toTex.m[13] = 0.5f;
    F.sun[c] = toTex * all;
    (&F.sunTexel.x)[c] = texel;
    gpu.targets(nullptr, shadow.dsv[c], size, size);
    gpu.ctx->ClearDepthStencilView(shadow.dsv[c], D3D11_CLEAR_DEPTH, 1, 0);
    cast.v = all;
    cast.put(2);
    // (what the sun sees of it: everything between it and the ball)
    Frustum s;
    s.from(all);
    s.p[4] = {0, 0, 0, 1};
    std::vector<int> in;
    for (int k = 0; k < (int)cells.size(); k++) if (cells[k].on && s.sees(cells[k].box)) in.push_back(k);
    gpu.state(Gpu::NOCOLOR, Gpu::D_SHADOW, Gpu::R_SHADOW);
    gpu.use(gpu.vs("shadow_vs"), nullptr, inPos);
    drawCells(0, s, 0, in);
    drawLoose(0, 0);
    gpu.state(Gpu::NOCOLOR, Gpu::D_SHADOW, Gpu::R_SHADOWBOTH);
    gpu.use(gpu.vs("cutshadow_vs"), gpu.ps("cutdepth_ps"), inCut);
    gpu.psTex(2, surfCut.srv);
    drawCells(1, s, 1, in);
    drawLoose(1, 1);
    if (moreShadows) moreShadows(c, s, all);
    from = reach[c] * 0.92f;
  }
  if (ownShadow) ownShadow();
}
void Renderer::pass(const char* ps, Tex& to, int level, ID3D11ShaderResourceView* t0, int sw, int sh, ID3D11ShaderResourceView* t1) {
  gpu.clearTex(0, 4);
  gpu.targets(to.rtv[level], nullptr, to.w, to.h);
  post.v.px = {1.0f / sw, 1.0f / sh, (float)sw, (float)sh};
  post.put(1);
  gpu.psTex(0, t0);
  if (t1) gpu.psTex(1, t1);
  gpu.use(gpu.vs("screen_vs"), gpu.ps(ps), nullptr);
  gpu.triangle();
}
void Renderer::expose(const View& v) {
  if (v.fixedExposure > 0) { exposure = v.fixedExposure; return; }
  D3D11_MAPPED_SUBRESOURCE m{};
  int back = tinyAt;  // (the oldest: the card is done with it)
  if (frameNo > 3 && tinyRead[back] && SUCCEEDED(gpu.ctx->Map(tinyRead[back], 0, D3D11_MAP_READ, D3D11_MAP_FLAG_DO_NOT_WAIT, &m))) {
    float l;
    std::memcpy(&l, m.pData, 4);
    gpu.ctx->Unmap(tinyRead[back], 0);
    if (std::isfinite(l)) {
      // (what it saw was already multiplied by an exposure: the one of that frame)
      float avg = std::exp(l) / std::max(1e-4f, tinyExpose[back]), want = clampv(0.24f / std::pow(std::max(avg, 1e-3f), 0.72f), 0.14f, 2.6f) * env.exposure;
      // (what it goes by is a few frames old: after a cut it is taken at its word until it has seen the new place)
      if (v.cut) cutLeft = 6;
      exposure = cutLeft-- > 0 ? want : exposure * std::exp(std::log(want / exposure) * ease(want < exposure ? 3.2f : 1.6f, std::min(v.dt, 0.1f)));
    }
  }
}
void Renderer::world(const View& v) {
  auto& F = frame.v;
  draws = tris = 0;
  gpu.timeStart();
  putLoose();
  expose(v);
  float aspect = (float)gpu.width / std::max(1, gpu.height);
  mat4 view = viewOf(v.cam.eye, v.cam.rot), proj = perspective(v.cam.fov, aspect, NEAR_Z), steady = proj * view;
  bool smooth = q.smooth;
  vec2 nudge;
  if (smooth) {
    auto halton = [](int i, int b) { float f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i /= b; } return r; };
    int k = frameNo % 8 + 1;
    nudge = {halton(k, 2) - 0.5f, halton(k, 3) - 0.5f};
  }
  mat4 pj = proj;
  pj.m[8] -= 2 * nudge.x / rw; pj.m[9] += 2 * nudge.y / rh;  // (-z is what it is divided by)
  F.viewProj = pj * view; F.steady = steady; F.last = histOk && !v.cut ? lastSteady : steady; F.inv = inverse(F.viewProj); F.view = view;
  F.eye = v.cam.eye; F.time = v.time; F.dt = v.dt;
  F.sunDir = env.sunDir; F.sunCol = env.sun; F.expose = exposure;
  F.fogCol = env.fog; F.fogK = 1.1f / std::max(10.0f, env.fogFar); F.skyUp = env.skyUp; F.fogBase = map ? map->groundAt(0, 0) : 0;
  F.screen = {(float)rw, (float)rh}; F.invScreen = {1.0f / rw, 1.0f / rh}; F.nudge = nudge; F.nearZ = NEAR_Z; F.frameNo = (float)(smooth ? frameNo % 64 : 0);
  F.right = rotate(v.cam.rot, {1, 0, 0}); F.up = rotate(v.cam.rot, {0, 1, 0}); F.fwd = rotate(v.cam.rot, {0, 0, -1});
  F.tanY = std::tan(v.cam.fov / 2); F.tanX = F.tanY * aspect;
  F.lights = (u32)std::min<size_t>(8, v.lights.size());
  for (u32 i = 0; i < F.lights; i++) { auto& l = v.lights[i]; F.lightAt[i] = {l.at, l.reach}; F.lightCol[i] = {l.color, l.beam ? 1.0f : 0.0f}; F.lightWay[i] = {l.way, l.edge}; }
  eyeSees.from(steady);
  gpu.bindSamplers();
  gpu.ctx->IASetPrimitiveTopology(D3D11_PRIMITIVE_TOPOLOGY_TRIANGLELIST);
  frame.put(0); mats.put(1);
  gpu.clearTex(0, 12);
  shadows(v);
  gpu.timeMark("shadows");
  frame.put(0); mats.put(1);

  std::vector<int> order = nearFirst(v.cam.eye, eyeSees);
  // ---- where everything is
  gpu.targets(nullptr, depth.dsv[0], rw, rh);
  gpu.ctx->ClearDepthStencilView(depth.dsv[0], D3D11_CLEAR_DEPTH, 0, 0);
  gpu.state(Gpu::NOCOLOR, Gpu::D_WRITE, Gpu::R_BACK);
  gpu.use(gpu.vs("depth_vs"), nullptr, inPos);
  drawCells(0, eyeSees, 0, order);
  drawLoose(0, 0);
  gpu.state(Gpu::NOCOLOR, Gpu::D_WRITE, Gpu::R_BOTH);
  gpu.use(gpu.vs("cutdepth_vs"), gpu.ps("cutdepth_ps"), inCut);
  gpu.psTex(2, surfCut.srv);
  drawCells(1, eyeSees, 1, order);
  drawLoose(1, 1);
  if (moreDepth) moreDepth();
  gpu.timeMark("depth");
  bool dark = q.ao && q.rich;
  if (dark) {
    gpu.targets(nullptr, nullptr, 1, 1);
    gpu.state(Gpu::SOLID, Gpu::D_OFF, Gpu::R_BOTH);
    gpu.clearTex(0, 4);
    gpu.targets(half.rtv[0], nullptr, half.w, half.h);
    post.v.px = {1.0f / rw, 1.0f / rh, (float)rw, (float)rh};
    post.put(1);
    gpu.psTex(2, depth.srv);
    gpu.use(gpu.vs("screen_vs"), gpu.ps("half_ps"), nullptr);
    gpu.triangle();
    pass("ao_ps", ao, 0, half.srv, half.w, half.h);
    pass("aoblur_ps", aoSoft, 0, ao.srv, half.w, half.h, half.srv);
    gpu.clearTex(0, 4);
    gpu.timeMark("corners");
  }
  // ---- what it looks like
  mats.put(1);
  float zero[4] = {0, 0, 0, 1}, far_[4] = {100, 100, 0, 0};
  gpu.ctx->ClearRenderTargetView(moved.rtv[0], far_);
  gpu.ctx->ClearRenderTargetView(color.rtv[0], zero);
  gpu.targets(color.rtv[0], depth.dsv[0], rw, rh);
  gpu.psTex(0, surfCol.srv); gpu.psTex(1, surfWay.srv); gpu.psTex(2, surfCut.srv); gpu.psTex(3, lights.srv); gpu.psTex(4, lightWays.srv);
  gpu.psTex(6, roomCube.srv); gpu.psTex(7, roomGrid.srv); rooms.put(5);
  gpu.psTex(8, shadow.srv); gpu.psTex(9, skyBox.srv); gpu.psTex(10, dark ? aoSoft.srv : white.srv); gpu.psTex(11, noise.srv);
  bool low = !q.rich;
  gpu.state(Gpu::SOLID, Gpu::D_EQUAL, Gpu::R_BACK);
  gpu.use(gpu.vs("world_vs"), gpu.ps(low ? "world_ps:LOW=1" : "world_ps"), inWorld);
  drawCells(0, eyeSees, 1, order);
  drawLoose(0, 1);
  gpu.state(Gpu::SOLID, Gpu::D_EQUAL, Gpu::R_BOTH);
  gpu.use(gpu.vs("world_vs"), gpu.ps(low ? "world_ps:LOW=1,CUT=1" : "world_ps:CUT=1"), inWorld);
  drawCells(1, eyeSees, 1, order);
  drawLoose(1, 1);
  gpu.timeMark("world");
  if (moreSolid) { moreSolid(); gpu.timeMark("models"); }
  // ---- the sky behind it
  gpu.targets(color.rtv[0], depth.dsv[0], rw, rh);
  gpu.state(Gpu::SOLID, Gpu::D_TEST, Gpu::R_BOTH);
  gpu.psTex(0, skyPic.srv);
  gpu.use(gpu.vs("full_vs"), gpu.ps("sky_ps"), nullptr);
  gpu.triangle();
  // ---- what is seen through, the furthest first
  mats.put(1);
  gpu.psTex(0, surfCol.srv); gpu.psTex(1, surfWay.srv); gpu.psTex(2, surfCut.srv); gpu.psTex(3, lights.srv);
  gpu.state(Gpu::ALPHA, Gpu::D_TEST, Gpu::R_BOTH);
  gpu.use(gpu.vs("world_vs"), gpu.ps("glass_ps"), inWorld);
  std::reverse(order.begin(), order.end());
  drawCells(2, eyeSees, 1, order);
  drawLoose(2, 1);
  if (moreClear) moreClear();
  gpu.timeMark("sky, glass");
  lastSteady = steady;
}
void Renderer::finish(const View& v) {
  gpu.targets(nullptr, nullptr, 1, 1);
  gpu.state(Gpu::SOLID, Gpu::D_OFF, Gpu::R_BOTH);
  gpu.clearTex(0, 12);
  Tex* pic = &color;
  if (q.smooth) {
    Tex &now_ = hist[histAt], &was = hist[histAt ^ 1];
    gpu.targets(now_.rtv[0], nullptr, rw, rh);
    post.v.px = {1.0f / rw, 1.0f / rh, (float)rw, (float)rh};
    post.v.a = {histOk && !v.cut ? 0.0f : 1.0f, exposure / std::max(1e-4f, histExpose), 0, 0};
    {
      // (how much each of the five counts: the nearer to where the dot was this time)
      vec2 n = frame.v.nudge;
      auto k = [&](float x, float y) { float a = x - n.x, b = y - n.y; return std::exp(-2.2f * (a * a + b * b)); };
      float c = k(0, 0), u = k(0, -1), d = k(0, 1), l = k(-1, 0), r = k(1, 0), all = c + u + d + l + r;
      post.v.b = {c / all, u / all, d / all, l / all}; post.v.c = {r / all, 0, 0, 0};
    }
    post.put(1);
    gpu.psTex(0, color.srv); gpu.psTex(1, was.srv); gpu.psTex(2, depth.srv); gpu.psTex(3, moved.srv);
    gpu.use(gpu.vs("screen_vs"), gpu.ps(q.rich ? "smooth_ps" : "smooth_ps:LOW=1"), nullptr);
    gpu.triangle();
    gpu.clearTex(0, 4);
    pic = &now_;
    histAt ^= 1;
    histOk = true;
    gpu.timeMark("smoothing");
  }
  histExpose = exposure;
  int levels = q.rich ? 6 : 5;
  pass(q.rich ? "down_ps:FIRST=1" : "quarter_ps", bloom[0], 0, pic->srv, rw, rh);
  for (int i = 1; i < levels; i++) pass("down_ps", bloom[i], 0, bloom[i - 1].srv, bloom[i - 1].w, bloom[i - 1].h);
  { Tex& b = bloom[q.rich ? 3 : 2]; pass("bright_ps", tiny, 0, b.srv, b.w, b.h); }
  gpu.targets(nullptr, nullptr, 1, 1);
  if (tinyRead[tinyAt]) gpu.ctx->CopyResource(tinyRead[tinyAt], tiny.res);
  tinyExpose[tinyAt] = exposure;
  tinyAt = (tinyAt + 1) % 3;
  gpu.state(Gpu::ADD, Gpu::D_OFF, Gpu::R_BOTH);
  post.v.a = {0.85f, 0, 0, 0};
  for (int i = levels - 2; i >= 0; i--) pass("up_ps", bloom[i], 0, bloom[i + 1].srv, bloom[i + 1].w, bloom[i + 1].h);
  gpu.state(Gpu::SOLID, Gpu::D_OFF, Gpu::R_BOTH);
  const Look& k = v.look;
  post.v.a = {k.glow * 0.5f, k.vignette, k.sharp, k.grain}; post.v.b = {k.hurt, k.flash, k.color, k.black}; post.v.c = {k.tint, k.contrast};
  pass(rw < gpu.width ? "finish_ps:WIDER=1" : "finish_ps", gpu.back, 0, pic->srv, rw, rh, bloom[0].srv);
  gpu.timeMark("finish");
  gpu.clearTex(0, 4);
  frameNo++;
}
void Renderer::soften() {
  if (!gpu.back.srv) return;
  gpu.targets(nullptr, nullptr, 1, 1);
  gpu.state(Gpu::SOLID, Gpu::D_OFF, Gpu::R_BOTH);
  gpu.ctx->IASetPrimitiveTopology(D3D11_PRIMITIVE_TOPOLOGY_TRIANGLELIST);
  gpu.bindSamplers();
  pass("copy_ps", soft[0], 0, gpu.back.srv, gpu.width, gpu.height);
  for (int i = 0; i < 2; i++) {
    float k = 1.0f + i;
    post.v.a = {k / soft[0].w, 0, 0, 0}; pass("blur_ps", soft[1], 0, soft[0].srv, soft[0].w, soft[0].h);
    post.v.a = {0, k / soft[0].h, 0, 0}; pass("blur_ps", soft[0], 0, soft[1].srv, soft[0].w, soft[0].h);
  }
  gpu.clearTex(0, 2);
}
void Renderer::blank(vec3 c) {
  float f[4] = {c.x, c.y, c.z, 1};
  gpu.ctx->ClearRenderTargetView(gpu.back.rtv[0], f);
}
bool Renderer::snap(const char* path) {
  std::vector<u8> px;
  if (!gpu.grab(gpu.back, px)) return false;
  char head[64];
  int n = std::snprintf(head, sizeof head, "P6\n%d %d\n255\n", gpu.width, gpu.height);
  FILE* f = std::fopen(path, "wb");
  if (!f) return false;
  std::fwrite(head, 1, n, f);
  std::fwrite(px.data(), 1, px.size(), f);
  std::fclose(f);
  return true;
}

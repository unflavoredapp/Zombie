#include "models.h"
#include <algorithm>

Models models;

static const D3D11_INPUT_ELEMENT_DESC MODEL_IN[] = {
    {"POSITION", 0, DXGI_FORMAT_R32G32B32_FLOAT, 0, 0, D3D11_INPUT_PER_VERTEX_DATA, 0}, {"NORMAL", 0, DXGI_FORMAT_R8G8B8A8_SNORM, 0, 12, D3D11_INPUT_PER_VERTEX_DATA, 0},
    {"UV", 0, DXGI_FORMAT_R16G16_UNORM, 0, 16, D3D11_INPUT_PER_VERTEX_DATA, 0},         {"BONE", 0, DXGI_FORMAT_R8G8B8A8_UINT, 0, 20, D3D11_INPUT_PER_VERTEX_DATA, 0},
    {"WEIGHT", 0, DXGI_FORMAT_R8G8B8A8_UNORM, 0, 24, D3D11_INPUT_PER_VERTEX_DATA, 0},   {"COLOR", 0, DXGI_FORMAT_R8G8B8A8_UNORM, 0, 28, D3D11_INPUT_PER_VERTEX_DATA, 0},
    {"IDS", 0, DXGI_FORMAT_R8G8B8A8_UINT, 0, 32, D3D11_INPUT_PER_VERTEX_DATA, 0}};

bool Models::loadSet(Blob b, Tex& col, Tex& way, std::vector<vec3>* means) {
  Reader r = b.reader();
  if (r.get<u32>() != 0x5854474f) return false;
  int n = (int)r.get<u32>(), mips = (int)r.get<u32>(), layers = (int)r.get<u32>();
  r.get<u32>();  // (how many have holes: none of these)
  int skip = !renderer.q.sharpSurfaces && n > 1024 ? 1 : 0;
  std::vector<D3D11_SUBRESOURCE_DATA> a, c;
  for (int l = 0; l < layers; l++) for (int m = 0; m < mips; m++) {
    int rows = (n >> m) / 4;
    const u8 *p = r.take((size_t)rows * rows * 16), *g = r.take((size_t)rows * rows * 16);
    if (m < skip) continue;
    a.push_back({p, (UINT)rows * 16, 0}); c.push_back({g, (UINT)rows * 16, 0});
  }
  if (means) for (int l = 0; l < layers; l++) means->push_back(r.get<vec3>());
  if (r.bad) return false;
  col = gpu.texture(n >> skip, n >> skip, DXGI_FORMAT_BC7_UNORM_SRGB, TU_SHOW, layers, mips - skip, a.data());
  way = gpu.texture(n >> skip, n >> skip, DXGI_FORMAT_BC5_UNORM, TU_SHOW, layers, mips - skip, c.data());
  return true;
}
bool Models::loadKit(Blob b) {
  Reader r = b.reader();
  if (r.get<u32>() != 0x544b474f) return false;
  const int n = (int)r.get<u32>(), mips = (int)r.get<u32>(), sheets = (int)r.get<u32>();
  std::vector<D3D11_SUBRESOURCE_DATA> d[3];
  for (int s = 0; s < sheets; s++) for (int m = 0; m < mips; m++) {
    const int rows = (n >> m) / 4;
    for (auto& q : d) q.push_back({r.take((size_t)rows * rows * 16), (UINT)rows * 16, 0});
  }
  if (r.bad) return false;
  kitCol = gpu.texture(n, n, DXGI_FORMAT_BC7_UNORM_SRGB, TU_SHOW, sheets, mips, d[0].data());
  kitWay = gpu.texture(n, n, DXGI_FORMAT_BC5_UNORM, TU_SHOW, sheets, mips, d[1].data());
  kitMix = gpu.texture(n, n, DXGI_FORMAT_BC5_UNORM, TU_SHOW, sheets, mips, d[2].data());
  return true;
}
void Models::bindKit() { gpu.psTex(31, kitCol.srv); gpu.psTex(32, kitWay.srv); gpu.psTex(33, kitMix.srv); gpu.psTex(34, craftCol.srv); gpu.psTex(35, craftWay.srv); gpu.psTex(36, craftMix.srv); }
bool Models::loadCraft(Blob b) {
  Reader r = b.reader();
  if (r.get<u32>() != 0x5443474f) return false;
  const int n = (int)r.get<u32>(), mips = (int)r.get<u32>(), sheets = (int)r.get<u32>(), skip = renderer.q.sharpSurfaces ? 0 : 1;
  std::vector<D3D11_SUBRESOURCE_DATA> d[3];
  for (int s = 0; s < sheets; s++) for (int m = 0; m < mips; m++) {
    const int rows = (n >> m) / 4;
    for (auto& q : d) { const u8* p = r.take((size_t)rows * rows * 16); if (m >= skip) q.push_back({p, (UINT)rows * 16, 0}); }
  }
  if (r.bad) return false;
  craftCol = gpu.texture(n >> skip, n >> skip, DXGI_FORMAT_BC7_UNORM_SRGB, TU_SHOW, sheets, mips - skip, d[0].data());
  craftWay = gpu.texture(n >> skip, n >> skip, DXGI_FORMAT_BC5_UNORM, TU_SHOW, sheets, mips - skip, d[1].data());
  craftMix = gpu.texture(n >> skip, n >> skip, DXGI_FORMAT_BC7_UNORM, TU_SHOW, sheets, mips - skip, d[2].data());
  return true;
}
bool Models::open(const Pack& assets) {
  std::vector<vec3> means;
  if (!loadSet(assets.get("guns.tex"), gunCol, gunWay, &means)) { logf("models: no surfaces for the weapons"); return false; }
  if (!loadSet(assets.get("soldiers.tex"), bodyCol, bodyWay, nullptr)) { logf("models: no pictures of the soldiers"); return false; }
  if (!loadSet(assets.get("rides.tex"), rideCol, rideWay, nullptr)) logf("models: no pictures of the cars");
  if (!loadKit(assets.get("kit.tex"))) logf("models: no sheets for what is held");
  if (!loadCraft(assets.get("craft.tex"))) logf("models: no sheets for the vehicles");
  in = gpu.layout("model_vs", MODEL_IN, countOf(MODEL_IN));
  for (int k = 0; k < BANKS; k++) {
    if (banks[k].v.empty()) continue;
    vb[k] = gpu.buffer(banks[k].v.data(), (u32)(banks[k].v.size() * sizeof(SVert)), D3D11_BIND_VERTEX_BUFFER);
    ib[k] = gpu.buffer(banks[k].i.data(), (u32)(banks[k].i.size() * 4), D3D11_BIND_INDEX_BUFFER);
    banks[k].v = {}; banks[k].i = {};
  }
  pass.make(); cast.make(); data.make(); looks.make();
  for (int m = 0; m < GM_COUNT; m++) {
    const GunLook& l = GUN_LOOKS[m];
    vec3 q = means[l.surface];
    looks.v.a[m] = {l.r / q.x, l.g / q.y, l.b / q.z, (float)l.surface};
    looks.v.b[m] = {l.f0, l.rough, l.bump, 0};
  }
  for (size_t k = 0; k < livery.size() && k < 36; k++) looks.v.livery[k] = livery[k];
  return true;
}
void Models::begin() { list.clear(); things.clear(); own.clear(); }
u32 Models::bone(const mat4* m, int n) {
  u32 at = (u32)list.size();
  list.resize(at + n);
  for (int k = 0; k < n; k++) { const float* q = m[k].m; list[at + k] = {{{q[0], q[4], q[8], q[12]}, {q[1], q[5], q[9], q[13]}, {q[2], q[6], q[10], q[14]}}}; }
  return at;
}
void Models::put() {
  if (list.empty()) return;
  u32 need = (u32)(list.size() * sizeof(Row));
  if (need > bones.bytes) { bones.free(); bones = gpu.buffer(nullptr, std::max(need * 3 / 2, 4096u * (u32)sizeof(Row)) / sizeof(Row) * sizeof(Row), D3D11_BIND_SHADER_RESOURCE, sizeof(Row), true); }
  gpu.fill(bones, list.data(), need);
}
LitAt Models::litAt(vec3 p) const {
  LitAt l{vec3(1.0f), {}, 1, 1};
  if (!renderer.map || renderer.map->probes.v.empty()) return l;
  float o[7];
  renderer.map->openAt(p, o);
  l.light = vec3(o[0], o[1], o[2]) * renderer.lampLeft(p); l.way = {o[3], o[4], o[5]}; l.sun = sat(o[6]);
  float k = sat(luma(l.light) / std::max(1e-3f, luma(renderer.env.skyUp) * 0.318f) * 1.1f);
  l.open = k * k;
  return l;
}
void Models::bind(int k) {
  if (k == bound) return;
  bound = k;
  UINT st = sizeof(SVert), off = 0;
  gpu.ctx->IASetVertexBuffers(0, 1, &vb[k].b, &st, &off);
  gpu.ctx->IASetIndexBuffer(ib[k].b, DXGI_FORMAT_R32_UINT, 0);
}
void Models::draw(const Thing& t, bool full) {
  if (t.mesh < 0) return;
  bind(t.bank);
  auto& d = data.v;
  d.now = t.bones; d.was = t.was; d.flags = t.flags; d.layer = (u32)t.layer;
  if (full) {
    d.light = {t.light, t.sun}; d.way = {t.way, t.open}; d.tint = {t.tint, t.shine}; d.paintAt = {t.paintAt, t.bank == 4 ? t.embers : (float)t.paint};
    d.more = {t.bank || (t.flags & 1) ? 1.0f : 0.0f, 0, t.hurt, time};
  }
  data.put(3);
  const SMesh& m = banks[t.bank].list[t.mesh];
  gpu.ctx->DrawIndexed(m.indices, m.index, (INT)m.vert);
  renderer.draws++; renderer.tris += m.indices / 3;
}
// (told from the eye on, not from the middle of the map: a long way out its corners would shiver)
void Models::ownPass() {
  auto& F = renderer.frame.v;
  mat4 turn = F.view, proj = perspective(ownFov, (float)renderer.rw / renderer.rh, 0.012f), pj = proj;
  turn.setPos({0, 0, 0});
  pj.m[8] -= 2 * F.nudge.x / renderer.rw; pj.m[9] += 2 * F.nudge.y / renderer.rh;
  ownNow = proj * turn;
  pass.v.vp = pj * turn; pass.v.steady = ownNow; pass.v.last = ownOnce ? ownLast : ownNow;
  ownOnce = true;
  pass.put(1);
}
void Models::hook() {
  renderer.moreShadows = [this](int c, const Frustum& s, const mat4&) {
    if (things.empty()) return;
    bound = -1;
    gpu.state(Gpu::NOCOLOR, Gpu::D_SHADOW, Gpu::R_SHADOWBOTH);
    gpu.use(gpu.vs("modelshadow_vs"), nullptr, in);
    gpu.vsTex(12, bones.srv);
    for (auto& t : things) if (t.shadow && t.kind == 0 && s.sees(t.at, t.radius) && !(c == 2 && t.bank == 0)) {
      Thing q = t;
      if (t.shade >= 0) q.mesh = t.shade;
      // (its shadow does with less of it)
      if (t.bank == 1) { const int l = t.mesh % BODY_LESS, least = renderer.q.rich ? c + 1 : c + 2; q.mesh = t.mesh - l + std::max(l, std::min(least, BODY_LESS - 2)); }
      draw(q, false);
    }
  };
  renderer.ownShadow = [this] {
    ownIn = false;
    auto& F = renderer.frame.v;
    if (own.empty() || !renderer.shadowMap() || !renderer.q.rich) return;
    int size = renderer.shadowMap().w;
    vec3 L = renderer.sunWay, up = std::fabs(L.y) > 0.95f ? vec3(1, 0, 0) : vec3(0, 1, 0);
    mat4 look = lookAt(ownMid + L * 2.0f, ownMid, up), all = orthographic(-ownReach, ownReach, -ownReach, ownReach, 0, 4) * look, toTex;
    toTex.m[0] = 0.5f; toTex.m[5] = -0.5f; toTex.m[12] = 0.5f; toTex.m[13] = 0.5f;
    F.sun[3] = toTex * all;
    gpu.targets(nullptr, renderer.shadowMap().dsv[3], size, size);
    gpu.ctx->ClearDepthStencilView(renderer.shadowMap().dsv[3], D3D11_CLEAR_DEPTH, 1, 0);
    cast.v = all;
    cast.put(2);
    bound = -1;
    gpu.state(Gpu::NOCOLOR, Gpu::D_SHADOW, Gpu::R_SHADOWBOTH);
    gpu.use(gpu.vs("modelshadow_vs"), nullptr, in);
    gpu.vsTex(12, bones.srv);
    for (auto& t : own) if (t.kind == 0) draw(t, false);
    ownIn = true;
  };
  renderer.moreDepth = [this] {
    if (things.empty()) return;
    // (out in the country there is little to hide them, and every corner of them twice costs more than it saves)
    if (!renderer.q.rich && renderer.map && renderer.map->country()) return;
    bound = -1;
    pass.v.vp = renderer.frame.v.viewProj; pass.v.steady = renderer.frame.v.steady; pass.v.last = renderer.frame.v.last;
    pass.put(1);
    gpu.state(Gpu::NOCOLOR, Gpu::D_WRITE, Gpu::R_BOTH);
    gpu.use(gpu.vs("modeldepth_vs"), nullptr, in);
    gpu.vsTex(12, bones.srv);
    for (auto& t : things) if (t.kind == 0 && t.seen && renderer.eyeSees.sees(t.at, t.radius)) draw(t, false);
  };
  renderer.moreSolid = [this] {
    if (things.empty() && own.empty()) return;
    bool low = !renderer.q.rich;
    auto& F = renderer.frame.v;
    bound = -1;
    gpu.targets(renderer.color.rtv[0], renderer.depth.dsv[0], renderer.rw, renderer.rh, renderer.moved.rtv[0]);
    gpu.vsTex(12, bones.srv);
    gpu.psTex(0, gunCol.srv); gpu.psTex(1, gunWay.srv); gpu.psTex(2, bodyCol.srv); gpu.psTex(3, bodyWay.srv);
    looks.put(4);
    pass.v.vp = F.viewProj; pass.v.steady = F.steady; pass.v.last = F.last;
    pass.put(1);
    gpu.state(Gpu::SOLID, Gpu::D_WRITE, Gpu::R_AGAINBOTH);
    gpu.psTex(4, rideCol.srv); gpu.psTex(5, rideWay.srv); bindKit();
    static const char* const PS[BANKS][2] = {{"gun_ps", "gun_ps:LOW=1"}, {"body_ps", "body_ps:LOW=1"}, {"ride_ps", "ride_ps:LOW=1"}, {"kit_ps", "kit_ps:LOW=1"}, {"craft_ps", "craft_ps:LOW=1"}};
    for (int b = BANKS - 1; b >= 0; b--) {
      if (b >= 2 && std::none_of(things.begin(), things.end(), [b](const Thing& t) { return t.bank == b; })) continue;
      gpu.use(gpu.vs("model_vs"), gpu.ps(PS[b][low]), in);
      for (auto& t : things) if (t.bank == b && t.kind == 0 && t.seen && renderer.eyeSees.sees(t.at, t.radius)) draw(t, true);
    }
    if (own.empty()) return;
    // ---- our own hands, in front of everything
    ownPass();
    D3D11_VIEWPORT vp{0, 0, (float)renderer.rw, (float)renderer.rh, 0.75f, 1};
    gpu.ctx->RSSetViewports(1, &vp);
    for (int b : {3, 0}) {
      if (b && std::none_of(own.begin(), own.end(), [](const Thing& t) { return t.bank == 3; })) continue;
      gpu.use(gpu.vs("model_vs"), gpu.ps(PS[b][low]), in);
      for (auto& t : own) if (t.kind == 0 && t.bank == b) { Thing q = t; q.flags |= ownIn ? 6 : 4; draw(q, true); }
    }
    gpu.targets(renderer.color.rtv[0], renderer.depth.dsv[0], renderer.rw, renderer.rh);
  };
  renderer.moreClear = [this] {
    bool any = false, panes = false;
    for (auto& t : things) panes |= t.kind == 1;
    if (panes) {
      // (the glass of what stands or goes about: the furthest first)
      auto& F = renderer.frame.v;
      std::vector<const Thing*> l;
      for (auto& t : things) if (t.kind == 1 && t.seen && renderer.eyeSees.sees(t.at, t.radius)) l.push_back(&t);
      std::sort(l.begin(), l.end(), [](const Thing* a, const Thing* b) { return a->dist > b->dist; });
      bound = -1;
      pass.v.vp = F.viewProj; pass.v.steady = F.steady; pass.v.last = F.last;
      pass.put(1);
      gpu.vsTex(12, bones.srv);
      gpu.state(Gpu::PREMUL, Gpu::D_TEST, Gpu::R_BOTH);
      gpu.use(gpu.vs("model_vs"), gpu.ps("canopy_ps"), in);
      for (auto* t : l) draw(*t, true);
    }
    for (auto& t : own) any |= t.kind != 0;
    if (any) {
      bound = -1;
      ownPass();
      D3D11_VIEWPORT vp{0, 0, (float)renderer.rw, (float)renderer.rh, 0.75f, 1};
      gpu.ctx->RSSetViewports(1, &vp);
      gpu.vsTex(12, bones.srv);
      gpu.state(Gpu::PREMUL, Gpu::D_TEST, Gpu::R_BOTH);
      gpu.use(gpu.vs("model_vs"), gpu.ps("lens_ps"), in);
      for (auto& t : own) if (t.kind == 1) { Thing q = t; q.flags |= 4; draw(q, true); }
      gpu.use(gpu.vs("model_vs"), gpu.ps("lit_ps"), in);
      for (auto& t : own) if (t.kind == 2) { Thing q = t; q.flags |= 4; draw(q, true); }
      vp.MinDepth = 0;
      gpu.ctx->RSSetViewports(1, &vp);
    }
    if (renderer.effects) renderer.effects();
    ownLast = ownNow;
  };
}

// ---------------------------------------------------------------- by itself, for the screens
void Models::portrait(Tex& to, int w, int h, const mat4& vp, vec3 eye, vec3 sunDir, vec3 sun) {
  put();
  if (!studio) {
    // a room to be mirrored: dark, a long lamp over it, one each side
    std::vector<std::vector<u32>> px;
    std::vector<D3D11_SUBRESOURCE_DATA> d;
    static const vec3 F[6][3] = {{{0, 0, -1}, {0, -1, 0}, {1, 0, 0}}, {{0, 0, 1}, {0, -1, 0}, {-1, 0, 0}}, {{1, 0, 0}, {0, 0, 1}, {0, 1, 0}}, {{1, 0, 0}, {0, 0, -1}, {0, -1, 0}}, {{1, 0, 0}, {0, -1, 0}, {0, 0, 1}}, {{-1, 0, 0}, {0, -1, 0}, {0, 0, -1}}};
    px.reserve(42);
    for (int f = 0; f < 6; f++) for (int m = 0; m < 7; m++) {
      int n = 64 >> m;
      px.emplace_back((size_t)n * n);
      float soft = 0.05f + m * 0.16f;
      for (int y = 0; y < n; y++) for (int x = 0; x < n; x++) {
        vec3 v = normalize(F[f][0] * ((x + 0.5f) / n * 2 - 1) + F[f][1] * ((y + 0.5f) / n * 2 - 1) + F[f][2]);
        float up = 0.10f + 0.34f * sat(v.y * 0.5f + 0.5f), top = smooth(0.62f - soft, 0.80f + soft, v.y) * 2.6f / (1 + soft * 2), side = smooth(0.55f - soft, 0.75f + soft, std::fabs(v.x)) * smooth(-0.35f - soft, 0.1f + soft, v.y) * 1.1f / (1 + soft * 2);
        px.back()[(size_t)y * n + x] = packLight(vec3(0.95f, 0.98f, 1.05f) * (up + top + side));
      }
      d.push_back({px.back().data(), (UINT)n * 4, 0});
    }
    studio = gpu.texture(64, 64, DXGI_FORMAT_R11G11B10_FLOAT, TU_CUBE | TU_CHANGE, 6, 7, d.data());
    u32 one = ~0u;
    D3D11_SUBRESOURCE_DATA o{&one, 4, 0};
    white = gpu.texture(1, 1, DXGI_FORMAT_R8G8B8A8_UNORM, TU_SHOW, 1, 1, &o);
  }
  if (!to || to.w != w || to.h != h) { to.free(); to = gpu.texture(w, h, DXGI_FORMAT_R8G8B8A8_UNORM, TU_TARGET); }
  int W = w * 2, H = h * 2;
  if (!shotCol || shotCol.w < W || shotCol.h < H) { int a = std::max(W, shotCol.w), b = std::max(H, shotCol.h); shotCol.free(); shotDepth.free(); shotCol = gpu.texture(a, b, DXGI_FORMAT_R16G16B16A16_FLOAT, TU_TARGET); shotDepth = gpu.texture(a, b, DXGI_FORMAT_D32_FLOAT, TU_DEPTH); }
  auto& F = renderer.frame.v;
  auto keep = F;
  F.storm = 0; F.house = 1;
  F.viewProj = F.steady = F.last = vp; F.eye = eye; F.sunDir = sunDir; F.sunCol = sun; F.expose = 1; F.fogK = 0; F.lights = 0; F.sunSplit = {0, 0, 0, 0}; F.frameNo = 0; F.time = time;
  gpu.bindSamplers();
  gpu.ctx->IASetPrimitiveTopology(D3D11_PRIMITIVE_TOPOLOGY_TRIANGLELIST);
  renderer.frame.put(0);
  float none[4] = {0, 0, 0, 0};
  gpu.clearTex(0, 12);
  gpu.ctx->ClearRenderTargetView(shotCol.rtv[0], none);
  gpu.ctx->ClearDepthStencilView(shotDepth.dsv[0], D3D11_CLEAR_DEPTH, 0, 0);
  gpu.targets(shotCol.rtv[0], shotDepth.dsv[0], W, H);
  gpu.vsTex(12, bones.srv);
  gpu.psTex(0, gunCol.srv); gpu.psTex(1, gunWay.srv); gpu.psTex(2, bodyCol.srv); gpu.psTex(3, bodyWay.srv); bindKit(); gpu.psTex(9, studio.srv); gpu.psTex(10, white.srv); gpu.psTex(11, white.srv);
  looks.put(4);
  pass.v.vp = pass.v.steady = pass.v.last = vp;
  pass.put(1);
  bound = -1;
  gpu.state(Gpu::SOLID, Gpu::D_WRITE, Gpu::R_BOTH);
  for (int b : {4, 3, 1, 0}) { if (b == 4 && std::none_of(things.begin(), things.end(), [](const Thing& t) { return t.bank == 4; })) continue; gpu.use(gpu.vs("model_vs"), gpu.ps(b == 4 ? "craft_ps" : b == 3 ? "kit_ps" : b ? "body_ps" : "gun_ps"), in); for (auto& t : things) if (t.bank == b && t.kind == 0) draw(t, true); }
  gpu.targets(to.rtv[0], nullptr, w, h);
  gpu.clearTex(0, 12);
  gpu.psTex(0, shotCol.srv);
  gpu.state(Gpu::SOLID, Gpu::D_OFF, Gpu::R_BOTH);
  gpu.use(gpu.vs("screen_vs"), gpu.ps("portrait_ps"), nullptr);
  gpu.triangle();
  gpu.clearTex(0, 1);
  gpu.targets(gpu.back.rtv[0], nullptr, gpu.width, gpu.height);  // (on with the screen it is for)
  F = keep;
  things.clear(); list.clear();
}

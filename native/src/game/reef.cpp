#include "reef.h"
#include "../engine/fx.h"
#include "../engine/models.h"

Reef reef;
static constexpr int FISH = 67, WEED = 30, BUBBLES = 84;

void FloodNow::take(const Flood& f) {
  any = f.any; loose = f.loose; nx = f.nx; nz = f.nz; side = f.side; x0 = f.x0; z0 = f.z0; floor = f.floor; since = f.since; left = f.left(); tank = f.tank;
  sand = tank.lo.y + Flood::SAND; top = tank.hi.y - Flood::TOP;
  if (loose) h = f.h, u = f.u, v = f.v, foam = f.foam;
  leaks = f.leaks;
}
float FloodNow::deep(vec3 p) const {
  int i = (int)std::floor((p.x - x0) / Flood::CELL), k = (int)std::floor((p.z - z0) / Flood::CELL);
  return !loose || h.empty() || i < 0 || k < 0 || i >= nx || k >= nz || p.y > floor + 1.2f ? 0.0f : h[(size_t)k * nx + i];
}
vec3 FloodNow::flow(vec3 p) const {
  int i = (int)std::floor((p.x - x0) / Flood::CELL), k = (int)std::floor((p.z - z0) / Flood::CELL);
  if (!loose || h.empty() || i < 1 || k < 1 || i >= nx || k >= nz) return {0, 0, 0};
  size_t c = (size_t)k * nx + i;
  return {0.5f * (u[c] + u[c - 1]), 0, 0.5f * (v[c] + v[c - nx])};
}
void Reef::begin(const MapData* m) {
  end();
  map = m; now = {}; cracks.clear(); fresh = false; ago = -1;
  renderer.flood.free(); light.free();
}
void Reef::end() {
  for (u32& id : hums) { sound.stop(id, 0.3f); id = 0; }
  renderer.reefSolid = renderer.reefWater = renderer.reefGlass = nullptr;
  renderer.frame.v.tank = {0, 0, 0, 0}; renderer.frame.v.floodMore = {0, 0, 1, 1};
}
void Reef::show(FloodNow&& f) {
  // (it stands full again: another round)
  if (f.since < 0 && now.since >= 0) cracks.clear();
  if (f.leaks.empty() && f.since < 0) cracks.clear();
  if (!f.loose && f.since >= 0) f.h.clear();
  now = std::move(f);
  fresh = true;
}
void Reef::crack(vec3 at, float size, float side) {
  for (auto& c : cracks) if (dist(c.at, at) < 0.10f) { c.size = std::max(c.size, size); return; }
  if (cracks.size() >= 24) cracks.erase(cracks.begin());
  cracks.push_back({at, size, side, fx.rand() * 90});
}
void Reef::frame(float dt) {
  if (!now.any || !map) return;
  auto& F = renderer.frame.v;
  if (!renderer.reefSolid) {
    renderer.reefSolid = [this] { solid(); }; renderer.reefWater = [this] { water(); }; renderer.reefGlass = [this] { glass(); };
    renderer.flood = gpu.texture(now.nx, now.nz, DXGI_FORMAT_R16G16B16A16_FLOAT, TU_CHANGE);
    // the light over the floor, by the points in the open
    const int w = (now.nx + 3) / 4, d = (now.nz + 3) / 4;
    std::vector<u16> l((size_t)w * d * 4);
    for (int k = 0; k < d; k++) for (int i = 0; i < w; i++) {
      float o[7];
      map->openAt({now.x0 + (i * 4 + 2) * Flood::CELL, now.floor + 0.9f, now.z0 + (k * 4 + 2) * Flood::CELL}, o);
      for (int q = 0; q < 3; q++) l[((size_t)k * w + i) * 4 + q] = toHalf(o[q] * std::max(0.4f, 1 + o[4]));
      l[((size_t)k * w + i) * 4 + 3] = toHalf(1);
    }
    D3D11_SUBRESOURCE_DATA s{l.data(), (UINT)w * 8, 0};
    light = gpu.texture(w, d, DXGI_FORMAT_R16G16B16A16_FLOAT, TU_SHOW, 1, 1, &s);
  }
  // (between two of the match's steps it goes on by our own clock)
  ago = now.since < 0 ? -1 : fresh || ago < 0 ? now.since : ago + dt;
  const vec3 mid = now.tank.mid(), half = now.tank.half();
  F.tank = {mid.x, mid.z, half.x, half.z};
  F.tankMore = {now.sand, now.top + 0.012f * std::sin(renderer.frame.v.time * 1.1f), ago, renderer.lampLeft({mid.x, now.top - 0.2f, mid.z}) * F.house * (F.dimCol[1].w > 0 ? F.dimCol[1].y : 1.0f)};
  F.floodFrom = {now.x0, now.z0, 1 / (now.nx * Flood::CELL), 1 / (now.nz * Flood::CELL)};
  F.floodMore = {now.floor, now.loose && !now.h.empty() ? 1.0f : 0.0f, (float)now.side, now.left};
  if (fresh && now.loose && !now.h.empty()) {
    std::vector<u16> t((size_t)now.nx * now.nz * 4);
    for (size_t c = 0; c < now.h.size(); c++) {
      const float uw = c % now.nx ? now.u[c - 1] : 0, vw = c >= (size_t)now.nx ? now.v[c - now.nx] : 0;
      t[c * 4] = toHalf(now.h[c]); t[c * 4 + 1] = toHalf(0.5f * (now.u[c] + uw)); t[c * 4 + 2] = toHalf(0.5f * (now.v[c] + vw)); t[c * 4 + 3] = toHalf(now.foam[c]);
    }
    gpu.ctx->UpdateSubresource(renderer.flood.res, 0, nullptr, t.data(), now.nx * 8, 0);
  }
  fresh = false;
  // ---- what is thrown up where it runs fastest and where it strikes something
  if (now.loose && !now.h.empty() && ago < 14) {
    const vec3 eye = renderer.frame.v.eye;
    int n = ago < 2.5f ? 9 : ago < 6 ? 4 : 2;
    for (int i = 0; i < n * 5 && n > 0; i++) {
      int x = (int)(fx.rand() * (now.nx - 2)) + 1, z = (int)(fx.rand() * (now.nz - 2)) + 1;
      size_t c = (size_t)z * now.nx + x;
      float s = std::hypot(now.u[c], now.v[c]);
      if (now.h[c] < 0.06f || s < 1.7f) continue;
      const float pz = now.z0 + (z + fx.rand()) * Flood::CELL;
      vec3 p{now.x0 + (x + fx.rand()) * Flood::CELL, now.floor + now.h[c] + (pz > now.tank.lo.z && pz < now.tank.hi.z ? 0.7f : 0.05f), pz};
      if (dist(p, eye) > 45) continue;
      fx.spray(p, vec3(now.u[c], 0.8f + 0.45f * s * fx.rand(), now.v[c]) * 0.7f, std::min(1.4f, 0.25f + s * 0.16f), models.litAt(p + vec3(0, 0.3f, 0)));
      n--;
    }
  }
  // ---- what squirts from its holes: as far as the water over them drives it
  for (auto& l : now.leaks) {
    const float head = now.top - (now.top - now.sand) * (1 - now.left) - l.at.y;
    if (head < 0.05f || dist(l.at, renderer.frame.v.eye) > 40) continue;
    vec3 p = l.at + l.dir * 0.03f, w = l.dir * (std::sqrt(2 * 9.8f * head) * 0.62f);
    LitAt lit = models.litAt(l.at + l.dir * 0.5f);
    vec3 col = lit.light * 0.9f + vec3(0.10f, 0.22f, 0.26f) * renderer.frame.v.tankMore.w;
    const float step = 0.030f;
    for (int k = 0; k < 40; k++) {
      vec3 q = p + w * step;
      w.y -= 9.8f * step; w += vec3(std::sin(ago * 7 + k + l.at.x * 9), 0, std::cos(k * 1.7f + l.at.y * 8)) * 0.02f;
      if (q.y < now.floor + 0.02f) { if (fx.rand() < 0.35f) fx.spray({q.x, now.floor + 0.03f, q.z}, vec3(l.dir.x * 0.4f, 0.8f, l.dir.z * 0.4f), 0.16f, lit); break; }
      fx.beam(p, q, col, 0.0045f + 0.0011f * k, 0.55f / (1 + k * 0.05f));
      p = q;
    }
  }
}
void Reef::solid() {
  const float d = dist(renderer.frame.v.eye, now.tank.mid());
  auto& D = data.v;
  if (!data.b.b) data.make();
  D.grid = {(float)now.nx, (float)now.nz, Flood::CELL, renderer.q.rich ? 1.0f : 0.0f};
  for (size_t i = 0; i < cracks.size() && i < 24; i++) { D.crackAt[i] = {cracks[i].at, cracks[i].size}; D.crackMore[i] = {cracks[i].side, cracks[i].seed, 0, 0}; }
  Box3 b = now.tank;
  b.grow(now.since >= 0 ? 12.0f : 0.2f);
  if (d > 75 || !renderer.eyeSees.sees(b)) return;
  data.put(1);
  gpu.targets(renderer.color.rtv[0], renderer.depth.dsv[0], renderer.rw, renderer.rh);
  gpu.state(Gpu::SOLID, Gpu::D_WRITE, Gpu::R_BOTH);
  gpu.ctx->IASetPrimitiveTopology(D3D11_PRIMITIVE_TOPOLOGY_TRIANGLELIST);
  gpu.vsTex(23, renderer.flood.srv); gpu.psTex(23, renderer.flood.srv); gpu.vsTex(11, renderer.noisePic().srv);
  gpu.use(gpu.vs("fish_vs"), gpu.ps("fish_ps"), nullptr);
  gpu.ctx->DrawInstanced(12 * 8 * 6, FISH, 0, 0);
  if (d < 45) { gpu.use(gpu.vs("weed_vs"), gpu.ps("weed_ps"), nullptr); gpu.ctx->DrawInstanced(12 * 6, WEED, 0, 0); }
  renderer.draws += 2;
}
// (what is seen through: after all that is solid, before any glass)
void Reef::water() {
  if (!data.b.b) return;
  const float d = dist(renderer.frame.v.eye, now.tank.mid());
  data.put(1);
  gpu.psTex(0, light.srv);
  gpu.vsTex(23, renderer.flood.srv); gpu.psTex(23, renderer.flood.srv);
  gpu.ctx->IASetPrimitiveTopology(D3D11_PRIMITIVE_TOPOLOGY_TRIANGLESTRIP);
  gpu.state(Gpu::PREMUL, Gpu::D_TEST, Gpu::R_BOTH);
  if (d < 22 && now.left > 0.1f && renderer.q.rich) { gpu.use(gpu.vs("bubble_vs"), gpu.ps("bubble_ps"), nullptr); gpu.ctx->DrawInstanced(4, BUBBLES, 0, 0); renderer.draws++; }
  gpu.ctx->IASetPrimitiveTopology(D3D11_PRIMITIVE_TOPOLOGY_TRIANGLELIST);
  if (now.loose && !now.h.empty()) {
    gpu.use(gpu.vs("flood_vs"), gpu.ps(renderer.q.rich ? "flood_ps" : "flood_ps:LOW=1"), nullptr);
    gpu.ctx->Draw((UINT)(now.nx * now.nz * 6), 0);
    renderer.draws++;
  }
}
void Reef::glass() {
  if (cracks.empty() || now.since >= 0 || !data.b.b) return;
  data.put(1);
  gpu.targets(renderer.color.rtv[0], renderer.depth.dsv[0], renderer.rw, renderer.rh);
  gpu.state(Gpu::PREMUL, Gpu::D_TEST, Gpu::R_BOTH);
  gpu.ctx->IASetPrimitiveTopology(D3D11_PRIMITIVE_TOPOLOGY_TRIANGLESTRIP);
  gpu.use(gpu.vs("crack_vs"), gpu.ps("crack_ps"), nullptr);
  gpu.ctx->DrawInstanced(4, (UINT)std::min<size_t>(24, cracks.size()), 0, 0);
  gpu.ctx->IASetPrimitiveTopology(D3D11_PRIMITIVE_TOPOLOGY_TRIANGLELIST);
  renderer.draws++;
}
void Reef::sounds(vec3 ear, bool mute) {
  const vec3 mid = now.tank.mid();
  auto run = [&](int k, const char* name, bool on, vec3 at, float vol, float near_, float far_) {
    on &= !mute && now.any;
    if (on && !hums[k]) { Say_ s; s.vol = 0.01f; s.near = near_; s.far = far_; s.loop = true; s.echo = 0.4f; hums[k] = sound.at(name, at, s); }
    else if (!on && hums[k]) { sound.stop(hums[k], 0.4f); hums[k] = 0; }
    if (hums[k]) { sound.move(hums[k], at); sound.level(hums[k], vol, 1); }
  };
  vec3 by{clampv(ear.x, now.tank.lo.x, now.tank.hi.x), mid.y - 1, mid.z};
  run(0, "bubbles", now.since < 0, by, 0.30f, 1.6f, 13);
  run(1, "water_jet", now.since < 0 && !now.leaks.empty(), now.leaks.empty() ? mid : now.leaks[0].at, std::min(0.55f, 0.18f + 0.05f * now.leaks.size()), 1.8f, 18);
  // (loudest where it runs hardest near by)
  float best = 0;
  vec3 at = mid;
  if (now.loose && !now.h.empty()) for (int z = 0; z < now.nz; z += 3) for (int x = 0; x < now.nx; x += 3) {
    size_t c = (size_t)z * now.nx + x;
    float s = std::hypot(now.u[c], now.v[c]) * std::min(1.0f, now.h[c] * 5);
    if (s < 0.4f) continue;
    vec3 p{now.x0 + (x + 0.5f) * Flood::CELL, now.floor + 0.3f, now.z0 + (z + 0.5f) * Flood::CELL};
    float w = s / (1 + dist(p, ear) * 0.16f);
    if (w > best) best = w, at = p;
  }
  run(2, "water_rush", best > 0.12f, at, std::min(0.95f, best * 0.75f), 4, 48);
}

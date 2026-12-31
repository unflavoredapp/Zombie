#include "roads.h"
#include "../base/jobs.h"
#include "../base/log.h"
#include <queue>

static const int DX[8] = {1, 0, -1, 0, 1, -1, -1, 1}, DZ[8] = {0, 1, 0, -1, 1, 1, -1, -1};

void Roads::build(const PhysWorld& w, const MapData& m, const std::vector<vec3>& ends) {
  const double t0 = now();
  const Json& B = m.meta["arena"]["bounds"];
  x0 = B[0].f(); z0 = B[1].f();
  nx = (int)((B[2].f() - x0) / CELL); nz = (int)((B[3].f() - z0) / CELL);
  const size_t n = (size_t)nx * nz;
  high.assign(n, -999.0f); open.assign(n, 0); far_.clear();
  const Json& decks = m.meta["arena"]["war"]["decks"];
  std::vector<float> dear(n, 1.0f);
  // ---- is there room: level enough, not too deep in the water, nothing within its width
  jobs().each(nz, [&](int z) {
    for (int x = 0; x < nx; x++) {
      const size_t k = (size_t)z * nx + x;
      const float px = x0 + (x + 0.5f) * CELL, pz = z0 + (z + 0.5f) * CELL;
      float y = m.groundAt(px, pz);
      bool deck = false;
      for (auto& d : decks.list()) if (px > d[0].f() + 1.6f && px < d[2].f() - 1.6f && pz > d[1].f() + 1.6f && pz < d[3].f() - 1.6f) y = d[4].f(), deck = true;
      if (!deck) {
        float lo = y, hi = y;
        for (float u : {-1.8f, 1.8f}) for (float v : {-1.8f, 1.8f}) { const float h = m.groundAt(px + u, pz + v); lo = std::min(lo, h); hi = std::max(hi, h); }
        if (hi - lo > 1.9f || m.waterTop(px, pz) - y > 0.85f) continue;
        y = w.ground(px, pz, y + 0.2f, 0.8f);
      }
      if (!w.fits({px, y + 0.25f, pz}, 1.95f, 2.2f)) continue;
      high[k] = y;
      // (a road is what it likes best; what is close by it does not)
      const int i = clampv((int)std::lround((px + m.gridHalf) / m.gridStep), 0, (int)m.gridN - 1), j = clampv((int)std::lround((pz + m.gridHalf) / m.gridStep), 0, (int)m.gridN - 1);
      const float in = m.country() ? ((float)(m.cover[1][(size_t)j * m.gridN + i] & 255) - 128) / 16 : 0;      // m inside the edge of one
      float c = deck || in > 0.5f ? 1.0f : in > -2 ? 1.5f : 2.6f;
      if (!w.fits({px, y + 0.25f, pz}, 3.4f, 2.2f)) c += 1.3f;
      c += std::max(0.0f, m.waterTop(px, pz) - y) * 2;
      dear[k] = c;
    }
  }, 4);
  jobs().each(nz, [&](int z) {
    for (int x = 0; x < nx; x++) {
      const size_t k = (size_t)z * nx + x;
      if (high[k] < -900) continue;
      for (int d = 0; d < 8; d++) {
        const int u = x + DX[d], v = z + DZ[d];
        if (u < 0 || v < 0 || u >= nx || v >= nz) continue;
        const float h = high[(size_t)v * nx + u], l = d < 4 ? CELL : CELL * 1.4142f;
        if (h < -900 || std::fabs(h - high[k]) > l * 0.55f) continue;
        // (between the two there is room as well)
        const vec3 a{x0 + (x + 0.5f + DX[d] * 0.5f) * CELL, (h + high[k]) * 0.5f + 0.35f, z0 + (z + 0.5f + DZ[d] * 0.5f) * CELL};
        if (w.fits(a, 1.75f, 2.0f)) open[k] |= (u8)(1 << d);
      }
    }
  }, 4);
  // ---- what hangs together with most of the rest
  std::vector<u8> main_(n, 0), seen(n, 0);
  std::vector<i32> isle, best;
  for (size_t k = 0; k < n; k++) {
    if (seen[k] || high[k] < -900) continue;
    isle.assign(1, (i32)k); seen[k] = 1;
    for (size_t i = 0; i < isle.size(); i++) for (int q = 0; q < 8; q++) if (open[(size_t)isle[i]] >> q & 1) { const i32 o = isle[i] + DZ[q] * nx + DX[q]; if (!seen[(size_t)o]) seen[(size_t)o] = 1, isle.push_back(o); }
    if (isle.size() > best.size()) best.swap(isle);
  }
  for (i32 k : best) main_[(size_t)k] = 1;
  // ---- how far it is from everywhere to each of them
  far_.assign(ends.size(), {});
  jobs().each((int)ends.size(), [&](int job) {
    const vec3 e = ends[(size_t)job];
    std::vector<float> g(n, 1e9f);
    struct Q { float f; i32 k; bool operator<(const Q& o) const { return f > o.f; } };
    std::priority_queue<Q> todo;
    // (as near to it as there is a way, on every side of it: a bridge that is blocked has two)
    std::vector<std::pair<float, i32>> l;
    for (int z = 0; z < nz; z++) for (int x = 0; x < nx; x++) { const size_t k = (size_t)z * nx + x; if (!main_[k]) continue; const float d = std::hypot(x0 + (x + 0.5f) * CELL - e.x, z0 + (z + 0.5f) * CELL - e.z) + 15 * std::max(0.0f, std::fabs(high[k] - e.y) - 3.0f); if (d < 160) l.push_back({d, (i32)k}); }
    std::sort(l.begin(), l.end());
    if (!l.empty()) logf("roads: to %.0f %.0f %.0f they go as far as %.0f %.0f %.0f", e.x, e.y, e.z, x0 + (l[0].second % nx + 0.5f) * CELL, high[(size_t)l[0].second], z0 + (l[0].second / nx + 0.5f) * CELL);
    for (auto& [d, k] : l) if (d < l[0].first + (l[0].first > 20 ? 14.0f : 1.0f)) g[(size_t)k] = 0, todo.push({0, k});
    while (!todo.empty()) {
      const Q q = todo.top();
      todo.pop();
      if (q.f > g[(size_t)q.k] + 1e-3f) continue;
      for (int d = 0; d < 8; d++) {
        if (!(open[(size_t)q.k] >> d & 1)) continue;
        const i32 o = q.k + DZ[d] * nx + DX[d];
        const float f = q.f + (d < 4 ? CELL : CELL * 1.4142f) * 0.5f * (dear[(size_t)o] + dear[(size_t)q.k]);
        if (f < g[(size_t)o] - 1e-3f) g[(size_t)o] = f, todo.push({f, o});
      }
    }
    auto& out = far_[(size_t)job];
    out.resize(n);
    for (size_t k = 0; k < n; k++) out[k] = (u16)std::min(65535.0f, g[k] * 2);
  });
  size_t can = 0, on = 0;
  for (size_t k = 0; k < n; k++) { can += high[k] > -900; bool all = !far_.empty(); for (auto& f : far_) all &= f[k] != 65535; on += all; }
  logf("roads: %zu of %zu squares have room, %zu of them hang together, %zu ends, %.2f s", can, n, on, ends.size(), now() - t0);
}
int Roads::cellAt(vec3 p) const {
  const int cx = (int)std::floor((p.x - x0) / CELL), cz = (int)std::floor((p.z - z0) / CELL);
  int best = -1;
  float bd = 1e9f;
  for (int r = 0; r <= 5 && best < 0; r++) for (int z = cz - r; z <= cz + r; z++) for (int x = cx - r; x <= cx + r; x++) {
    if (x < 0 || z < 0 || x >= nx || z >= nz || (std::abs(x - cx) != r && std::abs(z - cz) != r)) continue;
    const size_t k = (size_t)z * nx + x;
    if (high[k] < -900 || !open[k] || far_.empty() || far_[0][k] == 65535) continue;
    const float d = std::hypot(x0 + (x + 0.5f) * CELL - p.x, z0 + (z + 0.5f) * CELL - p.z) + 2 * std::fabs(high[k] - p.y);
    if (d < bd) bd = d, best = (int)k;
  }
  return best;
}
bool Roads::goes(vec3 p) const {
  const int x = (int)std::floor((p.x - x0) / CELL), z = (int)std::floor((p.z - z0) / CELL);
  if (x < 0 || z < 0 || x >= nx || z >= nz || !ready()) return false;
  const size_t k = (size_t)z * nx + x;
  if (high[k] < -900) return false;
  for (auto& f : far_) if (f[k] == 65535) return false;
  return true;
}
float Roads::far(int end, vec3 p) const {
  const int k = ready() ? cellAt(p) : -1;
  if (k < 0 || end < 0 || end >= ends()) return 1e9f;
  const u16 f = far_[(size_t)end][(size_t)k];
  return f == 65535 ? 1e9f : f * 0.5f;
}
bool Roads::next(int end, vec3 p, float on, vec3& out) const {
  int k = ready() ? cellAt(p) : -1;
  if (k < 0 || end < 0 || end >= ends()) return false;
  const auto& F = far_[(size_t)end];
  if (F[(size_t)k] == 65535) return false;
  auto at = [&](int q) { return vec3(x0 + (q % nx + 0.5f) * CELL, high[(size_t)q], z0 + (q / nx + 0.5f) * CELL); };
  int by[40], n = 0;
  by[n++] = k;
  for (float gone = 0; gone < on && F[(size_t)k] > 0;) {
    int best = -1, d = 0;
    u32 bf = F[(size_t)k];
    for (int q = 0; q < 8; q++) if (open[(size_t)k] >> q & 1) { const int o = k + DZ[q] * nx + DX[q]; if (F[(size_t)o] < bf) bf = F[(size_t)o], best = o, d = q; }
    if (best < 0) break;
    k = best;
    if (n < 40) by[n++] = k;
    gone += d < 4 ? CELL : CELL * 1.4142f;
  }
  // (not across what lies in a bend: over the corner of a house, off the side of a bridge)
  int i = n - 1;
  while (i > 1 && !straight(p, at(by[i]))) i--;
  out = at(by[i]);
  return true;
}
bool Roads::straight(vec3 a, vec3 b) const {
  const float l = std::hypot(b.x - a.x, b.z - a.z);
  const int n = std::max(1, (int)std::ceil(l / 1.5f));
  for (int i = 1; i <= n; i++) {
    const vec3 q = mix(a, b, (float)i / n);
    const int x = (int)std::floor((q.x - x0) / CELL), z = (int)std::floor((q.z - z0) / CELL);
    if (x < 0 || z < 0 || x >= nx || z >= nz) return false;
    const float h = high[(size_t)z * nx + x];
    if (h < -900 || std::fabs(h - q.y) > 2.6f) { if (i * 1.5f < 3.5f) continue; return false; }      // (what he stands in just now does not count)
  }
  return true;
}

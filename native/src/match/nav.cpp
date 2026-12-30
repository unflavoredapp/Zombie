#include "nav.h"
#include "../base/jobs.h"
#include "../base/log.h"
#include "../phys/phys.h"
#include <queue>

static constexpr float UP = 0.5f, OVER = 1.3f, DOWN = 3.4f;

void Nav::column(const PhysWorld& w, int cx, int cz, std::vector<Node>& out) const {
  float x = x0 + (cx + 0.5f) * CELL, z = z0 + (cz + 0.5f) * CELL, y = top, last = 1e9f;
  for (int k = 0; k < 8; k++) {
    float g = w.ground(x, z, y, 0.16f);
    if (g < bottom || g > last - 0.3f) break;
    float over = last;
    last = g;
    // (is there room to be on it)
    // (asked with the body's own measure, a hair more: what it does not get through is no way. Not in the middle of the square: a little beside it, perhaps)
    static const float OX[9] = {0, 0.13f, -0.13f, 0, 0, 0.13f, 0.13f, -0.13f, -0.13f}, OZ[9] = {0, 0, 0, 0.13f, -0.13f, 0.13f, -0.13f, 0.13f, -0.13f};
    int ok = 0, at = 0;
    for (int tall = 1; tall >= 0 && !ok; tall--) {
      float h = tall ? 1.8f : 1.2f;
      if (w.ceiling(x, z, g + 0.3f, 0.2f) <= g + h) continue;
      for (int i = 0; i < 9 && !ok; i++) {
        float px = x + OX[i], pz = z + OZ[i], pg = i ? w.ground(px, pz, y, 0.16f) : g;
        if (std::fabs(pg - g) < 0.2f && w.fits({px, std::max(pg, g) + 0.02f, pz}, 0.355f, h - 0.01f)) ok = tall ? 1 : 2, at = i;
      }
    }
    if (ok) out.push_back({g, (u16)cx, (u16)cz, (u8)(ok - 1), 0, 0, -1, 0, over, (i8)std::lround(OX[at] * 100), (i8)std::lround(OZ[at] * 100)});
    float ny = g - 0.55f - 0.45f;
    if (ny < bottom) break;
    y = ny;
  }
}
void Nav::build(const PhysWorld& w, vec3 lo, vec3 hi) {
  double t0 = now();
  x0 = lo.x; z0 = lo.z; top = hi.y; bottom = lo.y;
  nx = (int)std::ceil((hi.x - lo.x) / CELL); nz = (int)std::ceil((hi.z - lo.z) / CELL);
  std::vector<std::vector<Node>> rows(nz);
  jobs().each(nz, [&](int z) { for (int x = 0; x < nx; x++) column(w, x, z, rows[z]); }, 4);
  nodes.clear();
  col.assign((size_t)nx * nz, -1);
  for (int z = 0; z < nz; z++) for (auto& n : rows[z]) {
    i32& c = col[(size_t)z * nx + n.cx];
    n.next = c;
    c = (i32)nodes.size();
    nodes.push_back(n);
  }
  walls(0, 0, nx - 1, nz - 1);
  parts();
  size_t all = 0;
  for (auto& n : nodes) all += n.part == 1;
  logf("nav: %zu places to stand on %d x %d, %zu of them hang together, %.2f s", nodes.size(), nx, nz, all, now() - t0);
}
template <class F> void Nav::each(int n, F f) const {
  const Node a = nodes[n];
  bool open[4] = {};
  static const int DX[8] = {1, 0, -1, 0, 1, -1, -1, 1}, DZ[8] = {0, 1, 0, -1, 1, 1, -1, -1};
  for (int k = 0; k < 8; k++) {
    int x = a.cx + DX[k], z = a.cz + DZ[k];
    if (x < 0 || z < 0 || x >= nx || z >= nz) continue;
    if (k >= 4) { int s = k - 4; if (!open[s] || !open[(s + 1) & 3]) continue; }
    for (i32 m = col[(size_t)z * nx + x]; m >= 0; m = nodes[m].next) {
      const Node& b = nodes[m];
      float d = b.y - a.y;
      if (d > OVER || d < -DOWN) continue;
      if (std::fabs(d) <= UP) { if (k < 4) open[k] = true; f(m, (k < 4 ? 1.0f : 1.414f) + (b.low ? 1.4f : 0) + b.wall * 0.35f + b.danger * 0.02f, (u8)(b.low ? 2 : 0)); }
      else if (k < 4 && d > 0) f(m, 5.0f + d * 2, (u8)(1 | (b.low ? 2 : 0)));
      else if (k < 4 && b.over > a.y + UP) f(m, 2.5f - d, (u8)4);   // (down: nothing between that would hold him)
    }
  }
}
void Nav::walls(int ax, int az, int bx, int bz) {
  for (int z = std::max(0, az); z <= std::min(nz - 1, bz); z++) for (int x = std::max(0, ax); x <= std::min(nx - 1, bx); x++) for (i32 n = col[(size_t)z * nx + x]; n >= 0; n = nodes[n].next) {
    int free = 0;
    static const int DX[8] = {1, 0, -1, 0, 1, -1, -1, 1}, DZ[8] = {0, 1, 0, -1, 1, 1, -1, -1};
    for (int k = 0; k < 8; k++) {
      int u = x + DX[k], v = z + DZ[k];
      if (u < 0 || v < 0 || u >= nx || v >= nz) continue;
      for (i32 m = col[(size_t)v * nx + u]; m >= 0; m = nodes[m].next) if (std::fabs(nodes[m].y - nodes[n].y) <= UP) { free++; break; }
    }
    nodes[n].wall = (u8)(free >= 8 ? 0 : free >= 6 ? 2 : 3);
  }
}
// which places hang together (what one can walk between, both ways)
void Nav::parts() {
  for (auto& n : nodes) n.part = 0;
  std::vector<i32> todo;
  int id = 0;
  std::vector<int> size{0};
  for (i32 s = 0; s < (i32)nodes.size(); s++) {
    if (nodes[s].part) continue;
    id++;
    int count = 0;
    nodes[s].part = id;
    todo.assign(1, s);
    while (!todo.empty()) {
      i32 n = todo.back();
      todo.pop_back();
      count++;
      each(n, [&](i32 m, float, u8 how) { if (!nodes[m].part && !(how & 4)) { nodes[m].part = id; todo.push_back(m); } });
    }
    size.push_back(count);
  }
  // (the largest is 1: that is where everybody is)
  int big = 1;
  for (int k = 1; k <= id; k++) if (size[k] > size[big]) big = k;
  for (auto& n : nodes) n.part = n.part == big ? 1 : n.part == 1 ? big : n.part;
}
void Nav::refresh(const PhysWorld& w, const Box3& b) {
  int ax = (int)std::floor((b.lo.x - x0) / CELL) - 1, bx = (int)std::floor((b.hi.x - x0) / CELL) + 1, az = (int)std::floor((b.lo.z - z0) / CELL) - 1, bz = (int)std::floor((b.hi.z - z0) / CELL) + 1;
  ax = std::max(0, ax); az = std::max(0, az); bx = std::min(nx - 1, bx); bz = std::min(nz - 1, bz);
  std::vector<Node> fresh;
  for (int z = az; z <= bz; z++) for (int x = ax; x <= bx; x++) {
    fresh.clear();
    column(w, x, z, fresh);
    i32& c = col[(size_t)z * nx + x];
    // (the old ones' own places are taken again as far as they go)
    std::vector<i32> had;
    for (i32 n = c; n >= 0; n = nodes[n].next) had.push_back(n);
    int part = had.empty() ? 1 : nodes[had[0]].part;
    c = -1;
    for (size_t k = 0; k < fresh.size(); k++) {
      Node n = fresh[k];
      n.part = part; n.next = c;
      if (k < had.size()) { nodes[had[k]] = n; c = had[k]; } else { c = (i32)nodes.size(); nodes.push_back(n); }
    }
    for (size_t k = fresh.size(); k < had.size(); k++) { nodes[had[k]].y = -1e9f; nodes[had[k]].next = -1; }
  }
  walls(ax - 1, az - 1, bx + 1, bz + 1);
}
vec3 Nav::place(int n) const { const Node& a = nodes[n]; return {x0 + (a.cx + 0.5f) * CELL + a.ox * 0.01f, a.y, z0 + (a.cz + 0.5f) * CELL + a.oz * 0.01f}; }
int Nav::nodeAt(vec3 p, float up) const {
  int cx = (int)std::floor((p.x - x0) / CELL), cz = (int)std::floor((p.z - z0) / CELL), best = -1;
  float bd = 1e9f;
  for (int r = 0; r <= 4; r++) {
    for (int z = cz - r; z <= cz + r; z++) for (int x = cx - r; x <= cx + r; x++) {
      if (x < 0 || z < 0 || x >= nx || z >= nz || (std::abs(x - cx) != r && std::abs(z - cz) != r)) continue;
      for (i32 n = col[(size_t)z * nx + x]; n >= 0; n = nodes[n].next) {
        float dy = nodes[n].y - p.y;
        if (dy > up || dy < -3) continue;
        vec3 q = place(n);
        float d = (q.x - p.x) * (q.x - p.x) + (q.z - p.z) * (q.z - p.z) + dy * dy * 2;
        if (d < bd) { bd = d; best = n; }
      }
    }
    if (best >= 0 && r >= 1) break;
  }
  return best;
}
bool Nav::line(vec3 a, vec3 b) const {
  float d = std::hypot(b.x - a.x, b.z - a.z);
  int n = std::max(1, (int)std::ceil(d / (CELL * 0.5f)));
  float y = a.y;
  vec3 side = d > 0.01f ? vec3(-(b.z - a.z) / d, 0, (b.x - a.x) / d) * 0.26f : vec3();
  for (int i = 0; i <= n; i++) {
    vec3 p = mix(a, b, (float)i / n);
    float ny = -1e9f;
    for (int s = -1; s <= 1; s++) {
      int x = (int)std::floor((p.x + side.x * s - x0) / CELL), z = (int)std::floor((p.z + side.z * s - z0) / CELL);
      if (x < 0 || z < 0 || x >= nx || z >= nz) return false;
      bool ok = false;
      for (i32 m = col[(size_t)z * nx + x]; m >= 0; m = nodes[m].next) if (!nodes[m].low && !nodes[m].ox && !nodes[m].oz && std::fabs(nodes[m].y - y) <= UP) { ok = true; if (s == 0) ny = nodes[m].y; break; }   // (a narrow place is gone through square by square)
      if (!ok) return false;
    }
    y = ny;
  }
  return std::fabs(y - b.y) < 0.8f;
}
bool Nav::path(vec3 from, vec3 to, std::vector<WayPoint>& out, int most, Rng* wander) const {
  out.clear();
  int s = nodeAt(from), e = nodeAt(to);
  if (s < 0 || e < 0) return false;
  if (g.size() < nodes.size()) { g.resize(nodes.size() + 4096); came.resize(nodes.size() + 4096); seen.resize(nodes.size() + 4096, 0); }
  stamp++;
  struct Q { float f; i32 n; bool operator<(const Q& o) const { return f > o.f; } };
  std::priority_queue<Q> open;
  int ex = nodes[e].cx, ez = nodes[e].cz;
  float ey = nodes[e].y;
  auto h = [&](i32 n) { float dx = (float)std::abs(nodes[n].cx - ex), dz = (float)std::abs(nodes[n].cz - ez); return std::max(dx, dz) + 0.414f * std::min(dx, dz) + std::fabs(nodes[n].y - ey) * 0.8f; };
  // (everybody has ways of their own: the map is a little dearer here and there for each)
  u32 whim = wander ? wander->next() : 0;
  auto dear = [&](i32 n) { return whim ? ((hashU32((u32)(nodes[n].cx / 10) * 73856093u ^ (u32)(nodes[n].cz / 10) * 19349663u ^ whim) & 255) / 255.0f) * 1.1f : 0; };
  g[s] = 0; came[s] = -1; seen[s] = stamp;
  open.push({h(s), s});
  int tries = 0;
  i32 best = s;
  float bh = h(s);
  bool found = false;
  while (!open.empty() && tries++ < most) {
    Q q = open.top();
    open.pop();
    if (q.n == e) { found = true; break; }
    float gn = g[q.n];
    if (q.f > gn + h(q.n) + 0.01f) continue;
    each(q.n, [&](i32 m, float c, u8) {
      float ng = gn + c + dear(m);
      if (seen[m] == stamp && g[m] <= ng) return;
      seen[m] = stamp; g[m] = ng; came[m] = q.n;
      float hm = h(m);
      if (hm < bh) { bh = hm; best = m; }
      open.push({ng + hm, m});
    });
  }
  i32 n = found ? e : best;
  if (n == s) return found;
  std::vector<i32> chain;
  for (; n >= 0; n = came[n]) chain.push_back(n);
  std::reverse(chain.begin(), chain.end());
  // the corners of it only: straight on for as long as one can walk straight
  size_t at = 0;
  while (at + 1 < chain.size()) {
    size_t to_ = at + 1;
    auto how = [&](size_t k) { float d = nodes[chain[k]].y - nodes[chain[k - 1]].y; return (u8)((d > UP ? 1 : d < -UP ? 4 : 0) | (nodes[chain[k]].low ? 2 : 0)); };
    if (!how(to_)) {
      vec3 a = place(chain[at]);
      size_t step = 1;
      while (to_ + step < chain.size() && to_ + step - at < 48) {
        bool plain = true;
        for (size_t k = to_ + 1; k <= to_ + step; k++) if (how(k)) { plain = false; break; }
        if (!plain || !line(a, place(chain[to_ + step]))) break;
        to_ += step;
      }
    }
    out.push_back({place(chain[to_]), how(to_)});
    at = to_;
  }
  return found;
}
bool Nav::random(Rng& r, vec3 near, float reach, vec3& out) const {
  for (int k = 0; k < 24; k++) {
    float a = r.f() * TAU, d = std::sqrt(r.f()) * reach;
    vec3 p = near + vec3(std::cos(a) * d, r.f(-1, 3), std::sin(a) * d);
    int cx = (int)std::floor((p.x - x0) / CELL), cz = (int)std::floor((p.z - z0) / CELL);
    if (cx < 0 || cz < 0 || cx >= nx || cz >= nz) continue;
    for (i32 n = col[(size_t)cz * nx + cx]; n >= 0; n = nodes[n].next) if (nodes[n].part == 1 && !nodes[n].low && nodes[n].wall < 3 && std::fabs(nodes[n].y - p.y) < 2.5f) { out = place(n); return true; }
  }
  return false;
}
void Nav::markDanger(vec3 p, float much) {
  int cx = (int)std::floor((p.x - x0) / CELL), cz = (int)std::floor((p.z - z0) / CELL), R = 8;
  for (int z = std::max(0, cz - R); z <= std::min(nz - 1, cz + R); z++) for (int x = std::max(0, cx - R); x <= std::min(nx - 1, cx + R); x++) {
    float d = std::hypot((float)(x - cx), (float)(z - cz));
    if (d > R) continue;
    for (i32 n = col[(size_t)z * nx + x]; n >= 0; n = nodes[n].next) if (std::fabs(nodes[n].y - p.y) < 2) nodes[n].danger = (u16)std::min(400.0f, nodes[n].danger + much * (1 - d / R));
  }
}
void Nav::calm(float k) { for (auto& n : nodes) if (n.danger) n.danger = (u16)(n.danger * k); }

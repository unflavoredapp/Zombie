#include "nav.h"
#include "../base/jobs.h"
#include "../base/log.h"
#include "../phys/phys.h"
#include <queue>

static constexpr float UP = 0.5f, OVER = 1.3f, DOWN = 3.4f;

void Nav::column(const PhysWorld& w, int cx, int cz, std::vector<Node>& out) const {
  float x = x0 + (cx + 0.5f) * CELL, z = z0 + (cz + 0.5f) * CELL, y = top, last = 1e9f;
  // (out in the open there is only the one floor, and nothing on it)
  if (w.map->country() && w.open(x, z, 0.5f)) { out.push_back({w.map->groundAt(x, z), (u16)cx, (u16)cz, 0, 0, 0, -1, 0, 1e9f, 0, 0}); return; }
  for (int k = 0; k < 8; k++) {
    float g = w.ground(x, z, y, 0.24f);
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
        float px = x + OX[i], pz = z + OZ[i], pg = i ? w.ground(px, pz, y, 0.24f) : g;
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
  nodes.clear(); spare.clear(); queue.clear(); hot.clear(); next_ = 0;
  col.assign((size_t)nx * nz, -1);
  old.assign(col.size(), 0);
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
      // (each stands as far from the other as he can: a pane, a sheet of something is between them, right on the line)
      if (k < 4 && (DX[k] * a.ox < 0 && DX[k] * b.ox > 0)) continue;
      if (k < 4 && (DZ[k] * a.oz < 0 && DZ[k] * b.oz > 0)) continue;
      if (std::fabs(d) <= UP) { if (k < 4) open[k] = true; f(m, (k < 4 ? 1.0f : 1.414f) + (b.low ? 1.4f : 0) + b.wall * 0.35f + b.danger * 0.02f + (b.y < wet ? 1.2f : 0.0f), (u8)(b.low ? 2 : 0)); }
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
void Nav::stale(const Box3& b) {
  if (old.size() != col.size()) old.assign(col.size(), 0);
  int ax = std::max(0, (int)std::floor((b.lo.x - x0) / CELL) - 1), bx = std::min(nx - 1, (int)std::floor((b.hi.x - x0) / CELL) + 1), az = std::max(0, (int)std::floor((b.lo.z - z0) / CELL) - 1), bz = std::min(nz - 1, (int)std::floor((b.hi.z - z0) / CELL) + 1);
  for (int z = az; z <= bz; z++) for (int x = ax; x <= bx; x++) { size_t k = (size_t)z * nx + x; if (!old[k]) { old[k] = 1; queue.push_back((i32)k); } }
}
int Nav::mend(const PhysWorld& w, int most) {
  static thread_local std::vector<Node> fresh;
  static thread_local std::vector<i32> had;
  size_t from = next_;
  for (; next_ < queue.size() && most > 0; next_++, most--) {
    size_t k = (size_t)queue[next_];
    old[k] = 0;
    int x = (int)(k % nx), z = (int)(k / nx);
    fresh.clear(); had.clear();
    column(w, x, z, fresh);
    // (the old ones' own places are taken again as far as they go, and what hung together before still does)
    for (i32 n = col[k]; n >= 0; n = nodes[n].next) had.push_back(n);
    i32 first = -1;
    std::vector<i32> parts;
    for (auto& n : fresh) {
      int part = 0;
      float bd = 0.6f;
      for (i32 h : had) if (std::fabs(nodes[h].y - n.y) < bd) bd = std::fabs(nodes[h].y - n.y), part = nodes[h].part;
      if (!part) {
        // (new there: it belongs to what lies beside it)
        static const int DX[4] = {1, 0, -1, 0}, DZ[4] = {0, 1, 0, -1};
        for (int d = 0; d < 4 && part != 1; d++) {
          int u = x + DX[d], v = z + DZ[d];
          if (u < 0 || v < 0 || u >= nx || v >= nz) continue;
          for (i32 m = col[(size_t)v * nx + u]; m >= 0; m = nodes[m].next) if (std::fabs(nodes[m].y - n.y) <= OVER && (!part || nodes[m].part == 1)) part = nodes[m].part;
        }
      }
      parts.push_back(part);
    }
    for (size_t i = 0; i < fresh.size(); i++) {
      Node n = fresh[i];
      n.part = parts[i]; n.next = first;
      if (i < had.size()) { nodes[had[i]] = n; first = had[i]; }
      else if (!spare.empty()) { first = spare.back(); spare.pop_back(); nodes[first] = n; }
      else { first = (i32)nodes.size(); nodes.push_back(n); }
    }
    for (size_t i = fresh.size(); i < had.size(); i++) { nodes[had[i]].y = -1e9f; nodes[had[i]].next = -1; nodes[had[i]].part = 0; spare.push_back(had[i]); }
    col[k] = first;
  }
  for (size_t i = from; i < next_; i++) { int x = queue[i] % nx, z = queue[i] / nx; walls(x, z, x, z); }
  if (next_ >= queue.size()) { queue.clear(); next_ = 0; }
  return (int)(queue.size() - next_);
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
    for (i32 n = col[(size_t)z * nx + x]; n >= 0; n = nodes[n].next) if (std::fabs(nodes[n].y - p.y) < 2) { if (!nodes[n].danger) hot.push_back(n); nodes[n].danger = (u16)std::min(400.0f, nodes[n].danger + much * (1 - d / R)); }
  }
}
void Nav::shun(vec3 p) {
  int n = nodeAt(p, 0.6f);
  if (n < 0 || std::fabs(nodes[n].y - p.y) > 1) return;
  if (!nodes[n].danger) hot.push_back(n);
  nodes[n].danger = (u16)std::min(20000, nodes[n].danger + 4000);
}
void Nav::calm(float k) {
  size_t left = 0;
  for (i32 n : hot) { nodes[n].danger = (u16)(nodes[n].danger * k); if (nodes[n].danger) hot[left++] = n; }
  hot.resize(left);
}

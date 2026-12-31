#include "bots.h"
#include "../base/jobs.h"
#include "../base/log.h"
#include "../world/plants.h"
#include <queue>

// ---------------------------------------------------------------- ways over the land
static const int DX[8] = {1, 0, -1, 0, 1, -1, -1, 1}, DZ[8] = {0, 1, 0, -1, 1, 1, -1, -1};
static float bumps(float x, float z, u32 seed) {
  int i = (int)std::floor(x), j = (int)std::floor(z);
  float a = x - i, b = z - j;
  a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b);
  auto h = [&](int u, int v) { return (hashU32((u32)u * 73856093u ^ (u32)v * 19349663u ^ seed) & 0xffff) / 65535.0f; };
  return mixf(mixf(h(i, j), h(i + 1, j), a), mixf(h(i, j + 1), h(i + 1, j + 1), a), b);
}
void Lanes::build(const Nav& nav, const MapData& m, const std::vector<vec3>& ends) {
  const double t0 = now();
  const Json& B = m.meta["arena"]["bounds"];
  x0 = B[0].f(); z0 = B[1].f();
  nx = (int)((B[2].f() - x0) / CELL); nz = (int)((B[3].f() - z0) / CELL);
  const size_t n = (size_t)nx * nz;
  spot.assign(n, vec3(0, -999, 0)); open.assign(n, 0);
  // ---- where one stands in each: on the ground, or on what bears a road over it (a bridge, the dam)
  const Json& decks = m.meta["arena"]["war"]["decks"];
  jobs().each(nz, [&](int z) {
    for (int x = 0; x < nx; x++) {
      const float px = x0 + (x + 0.5f) * CELL, pz = z0 + (z + 0.5f) * CELL;
      float y = m.groundAt(px, pz);
      bool up = false;
      for (auto& d : decks.list()) if (px > d[0].f() && px < d[2].f() && pz > d[1].f() && pz < d[3].f()) y = d[4].f(), up = true;
      const int k = nav.nodeAt({px, y + 0.3f, pz}, 1.6f);
      if (k < 0 || nav.reachable(k) != 1) continue;
      const vec3 q = nav.place(k);
      if (std::fabs(q.x - px) > CELL * 0.6f || std::fabs(q.z - pz) > CELL * 0.6f || std::fabs(q.y - y) > (up ? 1.5f : 2.6f)) continue;
      spot[(size_t)z * nx + x] = q;
    }
  }, 4);
  jobs().each(nz, [&](int z) {
    for (int x = 0; x < nx; x++) {
      const vec3 a = spot[(size_t)z * nx + x];
      if (a.y < -900) continue;
      for (int k = 0; k < 8; k++) {
        const int u = x + DX[k], v = z + DZ[k];
        if (u < 0 || v < 0 || u >= nx || v >= nz) continue;
        const vec3 b = spot[(size_t)v * nx + u];
        if (b.y > -900 && nav.line(a, b)) open[(size_t)z * nx + x] |= 1 << k;
      }
    }
  }, 4);
  // ---- how far it is from everywhere to each of them
  const float river = m.meta["arena"]["water"]["y"].f(-99);
  std::vector<float> dear[KINDS];
  for (int q = 0; q < KINDS; q++) {
    dear[q].resize(n);
    jobs().each(nz, [&](int z) {
      for (int x = 0; x < nx; x++) {
        const vec3 a = spot[(size_t)z * nx + x];
        const float wet = std::max(0.0f, river - a.y);
        float c = 1 + (wet > 1.1f ? 3.0f : wet * 1.1f);
        if (q) { float w = bumps(a.x / 58 + q * 31, a.z / 58, q * 977u); c += 2.3f * w * w; } else c += 0.25f * bumps(a.x / 40, a.z / 40, 5);
        dear[q][(size_t)z * nx + x] = c;
      }
    }, 8);
  }
  far_.assign(ends.size() * KINDS, {});
  jobs().each((int)far_.size(), [&](int job) {
    const vec3 e = ends[job / KINDS];
    const auto& D = dear[job % KINDS];
    std::vector<float> g(n, 1e9f);
    struct Q { float f; i32 k; bool operator<(const Q& o) const { return f > o.f; } };
    std::priority_queue<Q> todo;
    // (from all of the middle of it outwards)
    for (int z = 0; z < nz; z++) for (int x = 0; x < nx; x++) { const size_t k = (size_t)z * nx + x; if (spot[k].y > -900 && std::hypot(spot[k].x - e.x, spot[k].z - e.z) < 6 && std::fabs(spot[k].y - e.y) < 4) g[k] = 0, todo.push({0, (i32)k}); }
    if (todo.empty()) { float bd = 1e9f; i32 b = -1; for (size_t k = 0; k < n; k++) if (spot[k].y > -900) { float d = dist(spot[k], e); if (d < bd) bd = d, b = (i32)k; } if (b >= 0) g[b] = 0, todo.push({0, b}); }
    while (!todo.empty()) {
      const Q q = todo.top();
      todo.pop();
      if (q.f > g[q.k] + 1e-3f) continue;
      const int x = q.k % nx, z = q.k / nx;
      for (int k = 0; k < 8; k++) {
        // (the way back: from the neighbour to here)
        const int u = x + DX[k], v = z + DZ[k];
        if (u < 0 || v < 0 || u >= nx || v >= nz) continue;
        const i32 o = v * nx + u;
        static const int BACK[8] = {2, 3, 0, 1, 6, 7, 4, 5};
        if (!(open[o] >> BACK[k] & 1)) continue;
        const float l = k < 4 ? CELL : CELL * 1.4142f, s = (spot[q.k].y - spot[o].y) / l, f = q.f + l * (1 + (s > 0 ? 2.2f : 1.0f) * s * s) * 0.5f * (D[o] + D[q.k]);
        if (f < g[o] - 1e-3f) g[o] = f, todo.push({f, o});
      }
    }
    auto& out = far_[job];
    out.resize(n);
    for (size_t k = 0; k < n; k++) out[k] = (u16)std::min(65535.0f, g[k] * 2);
  });
  size_t can = 0;
  for (auto& s : spot) can += s.y > -900;
  logf("lanes: %zu of %zu squares, %zu ends, %.2f s", can, n, ends.size(), now() - t0);
}
int Lanes::cellAt(vec3 p) const {
  const int cx = (int)std::floor((p.x - x0) / CELL), cz = (int)std::floor((p.z - z0) / CELL);
  int best = -1;
  float bd = 1e9f;
  for (int r = 0; r <= 4 && best < 0; r++) for (int z = cz - r; z <= cz + r; z++) for (int x = cx - r; x <= cx + r; x++) {
    if (x < 0 || z < 0 || x >= nx || z >= nz || (std::abs(x - cx) != r && std::abs(z - cz) != r)) continue;
    const vec3 q = spot[(size_t)z * nx + x];
    if (q.y < -900 || !open[(size_t)z * nx + x]) continue;
    const float d = std::hypot(q.x - p.x, q.z - p.z) + std::fabs(q.y - p.y) * 1.5f;
    if (d < bd) bd = d, best = z * nx + x;
  }
  return best;
}
float Lanes::far(int end, int kind, vec3 p) const {
  const int k = cellAt(p);
  if (k < 0 || !ready()) return 1e9f;
  const u16 f = far_[(size_t)end * KINDS + kind][k];
  return f == 65535 ? 1e9f : f * 0.5f;
}
bool Lanes::next(int end, int kind, vec3 p, float on, vec3& out) const {
  int k = cellAt(p);
  if (k < 0 || !ready()) return false;
  const auto& F = far_[(size_t)end * KINDS + kind];
  if (F[k] == 65535) return false;
  for (float gone = 0; gone < on && F[k] > 0;) {
    int best = -1, d = 0;
    u32 bf = F[k];
    for (int q = 0; q < 8; q++) if (open[k] >> q & 1) { const int o = k + DZ[q] * nx + DX[q]; if (F[o] < bf) bf = F[o], best = o, d = q; }
    if (best < 0) break;
    k = best;
    gone += d < 4 ? CELL : CELL * 1.4142f;
  }
  out = spot[k];
  return true;
}

// ---------------------------------------------------------------- leaves
void War::grow(const MapData& m) {
  gn = (int)std::ceil(2 * m.gridHalf / 4); gh = m.gridHalf;
  std::vector<float> a((size_t)gn * gn, 0.0f), b((size_t)gn * gn, 0.0f);
  auto put = [&](std::vector<float>& to, float x, float z, float r, float much) {
    // (its shade over the squares it reaches into)
    const int i0 = (int)((x - r + gh) / 4), i1 = (int)((x + r + gh) / 4), j0 = (int)((z - r + gh) / 4), j1 = (int)((z + r + gh) / 4);
    for (int j = std::max(0, j0); j <= std::min(gn - 1, j1); j++) for (int i = std::max(0, i0); i <= std::min(gn - 1, i1); i++) { const float d = std::hypot(i * 4 + 2 - gh - x, j * 4 + 2 - gh - z); to[(size_t)j * gn + i] += much * sat(1.4f - d / (r + 1.5f)); }
  };
  for (size_t k = 0; k + 5 < m.trees.size(); k += 6) if (m.trees[k + 5] < 3) { const vec2 z = plants::sizeOf((int)m.trees[k + 5]) * m.trees[k + 3]; put(a, m.trees[k], m.trees[k + 2], z.y * 0.8f, 0.30f); } else put(a, m.trees[k], m.trees[k + 2], 0.6f, 0.05f);
  for (size_t k = 0; k + 5 < m.bushes.size(); k += 6) put(b, m.bushes[k], m.bushes[k + 2], 1.0f * m.bushes[k + 3], 0.30f);
  thick.resize(a.size()); low.resize(a.size());
  for (size_t k = 0; k < a.size(); k++) thick[k] = (u8)(sat(a[k]) * 255), low[k] = (u8)(sat(b[k]) * 255);
}
float War::leaves(vec3 a, vec3 b) const {
  if (!gn) return 0;
  const vec3 d = b - a;
  const float l = std::hypot(d.x, d.z);
  const int n = (int)(l / 3);
  if (n < 2) return 0;
  float s = 0;
  // (not where either of them stands himself: he parts them)
  for (int k = 1; k < n; k++) {
    const vec3 p = a + d * ((float)k / n);
    const int i = (int)((p.x + gh) / 4), j = (int)((p.z + gh) / 4);
    if (i < 0 || j < 0 || i >= gn || j >= gn) continue;
    const size_t q = (size_t)j * gn + i;
    if (!thick[q] && !low[q]) continue;
    s += thick[q] / 255.0f * 0.55f;
    if (k >= n - 2) s += low[q] / 255.0f * 0.5f;     // (a bush before him hides him, one further off only his feet)
    if (s > 1.2f) break;
  }
  return s;
}

// ---------------------------------------------------------------- the war
void Match::warBegin() {
  const Json& a = arena();
  war = {};
  const Json& B = a["bounds"];
  war.x0 = B[0].f(); war.z0 = B[1].f(); war.x1 = B[2].f(); war.z1 = B[3].f();
  std::vector<vec3> ends;
  for (auto& q : a["war"]["points"].list()) {
    Front f;
    f.letter = q["n"].str(); f.name = q["name"].str(); f.r = q["r"].f(25);
    f.at = {q["x"].f(), q["y"].f(), q["z"].f()};
    f.at.y = world.ground(f.at.x, f.at.z, f.at.y + 1.5f, 0.3f);
    war.fronts.push_back(f); ends.push_back(f.at);
  }
  for (int t = 0; t < 2; t++) { const Json& q = a["war"]["bases"][t]; war.base[t] = {q["x"].f(), q["y"].f(), q["z"].f()}; war.baseYaw[t] = q["yaw"].f(); ends.push_back(war.base[t]); }
  war.grow(*def.map);
  war.lanes.build(nav, *def.map, ends);
  // ---- where one comes in: round each of the places, never in the very middle of it, and only where one can get there from; and in the camps
  for (auto& f : war.fronts) for (int k = 0; k < 400 && f.ins.size() < 40; k++) {
    vec3 q;
    if (!nav.random(rng, f.at + vec3(0, 0.5f, 0), f.r + 16, q)) continue;
    const float d = std::hypot(q.x - f.at.x, q.z - f.at.z);
    if (d < f.r * 0.45f || std::fabs(q.y - f.at.y) > 7 || def.map->waterTop(q.x, q.z) > q.y - 0.1f) continue;
    bool near_ = false;
    for (vec3 o : f.ins) near_ |= dist(o, q) < 2.6f;
    if (!near_) f.ins.push_back(q);
  }
  for (int t = 0; t < 2; t++) for (int k = 0; k < 1600 && war.camp[t].size() < 90; k++) {
    vec3 q;
    const float fw = -std::sin(war.baseYaw[t]);      // (towards the field: x)
    if (!nav.random(rng, war.base[t] + vec3(fw * 6, 0.5f, 0), 40, q) || std::fabs(q.y - war.base[t].y) > 1.5f || (q.x - war.base[t].x) * fw < -22) continue;
    bool near_ = false;
    for (vec3 o : war.camp[t]) near_ |= dist(o, q) < 1.8f;
    if (!near_) war.camp[t].push_back(q);
  }
  war.tickets = goal;
  score[0] = score[1] = goal;
  for (auto& f : war.fronts) logf("war: %s %s, %zu ways in", f.letter.c_str(), f.name.c_str(), f.ins.size());
}
void Match::midway() {
  std::vector<std::pair<float, int>> l;
  for (size_t k = 0; k < war.fronts.size(); k++) l.push_back({dist(war.fronts[k].at, war.base[0]) - dist(war.fronts[k].at, war.base[1]) + rng.f(-60, 60), (int)k});
  std::sort(l.begin(), l.end());
  const int n = (int)l.size(), free_ = rng.i(1, 2), first = std::max(1, (n - free_) / 2 + (rng.chance(0.5f) ? (n - free_) % 2 : 0));
  for (int k = 0; k < n; k++) { Front& f = war.fronts[l[k].second]; f.owner = k < first ? 0 : k < first + free_ ? -1 : 1; f.hold = f.owner < 0 ? 0 : f.owner ? 1 : -1; f.since = 30; }
}
// where somebody comes in: where he wants to, as long as that is ours and nobody is fighting there
bool Match::canDeploy(const Player& p, int where) const {
  if (where == AT_BASE) return true;
  if (where >= 0 && where < (int)war.fronts.size()) { const Front& f = war.fronts[where]; return f.owner == p.team && !f.ins.empty(); }
  const int k = where - AT_MATE;
  if (k < 0 || k >= (int)pl.size() || k == p.id) return false;
  const Player& q = pl[k];
  return q.used && q.alive && q.team == p.team && q.squad == p.squad && q.hurtT > 3 && q.shotT > 1.5f && !q.swim;
}
vec3 Match::warPlace(const Player& p, float& yaw) {
  int where = canDeploy(p, p.deployAt) ? p.deployAt : AT_BASE;
  const vec3 far_ = war.base[p.team ^ 1];
  auto risk = [&](vec3 q) {
    float s = 0;
    for (auto& e : pl) if (e.used && e.alive) {
      const float d = dist(e.p, q);
      if (!foes(p, e)) { s += d < 1.4f ? 200 : 0; continue; }
      if (d < 70) s += (70 - d) * 1.5f + (d < 45 && world.clear(e.eyeAt(), q + vec3(0, 1.3f, 0)) ? 80 : 0);
    }
    return s;
  };
  if (where >= AT_MATE) {
    const Player& q = pl[where - AT_MATE];
    vec3 r;
    for (int k = 0; k < 14; k++) if (nav.random(rng, q.p, 5, r) && dist(r, q.p) > 1.2f && nav.line(q.p, r)) { yaw = q.yaw; return r; }
    where = AT_BASE;
  }
  const auto& in = where == AT_BASE ? war.camp[p.team] : war.fronts[where].ins;
  vec3 best = war.base[p.team];
  float bs = 1e9f;
  for (int k = 0; k < 9 && !in.empty(); k++) { const vec3 q = in[(size_t)rng.i(0, (int)in.size() - 1)]; const float s = risk(q) + rng.f() * 12; if (s < bs) bs = s, best = q; }
  if (where == AT_BASE) { yaw = war.baseYaw[p.team] + rng.f(-0.3f, 0.3f); return best; }
  // (his face to the middle of it)
  const vec3 d = war.fronts[where].at - best;
  yaw = std::atan2(-d.x, -d.z);
  (void)far_;
  return best;
}
void Match::warRules() {
  // ---- who stands where: ten times a second
  const int tick = (int)std::lround(time * 60);
  if (tick % 6 == 0) {
    const float dt = 0.1f;
    for (auto& f : war.fronts) f.in[0] = f.in[1] = 0;
    for (auto& p : pl) if (p.used && p.alive) {
      p.front = -1;
      for (size_t k = 0; k < war.fronts.size(); k++) { Front& f = war.fronts[k]; if (std::hypot(p.p.x - f.at.x, p.p.z - f.at.z) < f.r && p.p.y > f.at.y - 9 && p.p.y < f.at.y + 26) { f.in[p.team]++; p.front = (int)k; break; } }
    }
    for (size_t k = 0; k < war.fronts.size(); k++) {
      Front& f = war.fronts[k];
      f.since += dt;
      f.fought = f.in[0] && f.in[1];
      const int more = f.in[1] - f.in[0];
      f.gains = more == 0 ? -1 : more > 0 ? 1 : 0;
      const float was = f.hold;
      if (more) f.hold = clampv(f.hold + (more > 0 ? 1 : -1) * dt * (0.045f + 0.020f * std::min(6, std::abs(more))) * (f.fought ? 0.6f : 1.0f), -1.0f, 1.0f);
      // (nobody there: it goes back to whose it is)
      else if (!f.in[0] && !f.in[1] && f.owner >= 0) f.hold = clampv(f.hold + (f.owner ? 1 : -1) * dt * 0.05f, -1.0f, 1.0f);
      auto paid = [&](int team, PayWhy why, int n) { for (auto& p : pl) if (p.used && p.alive && p.team == team && p.front == (int)k) { pay(p, why, n); if (why == PAY_FRONT) p.fronts++; } };
      if (f.owner >= 0 && (f.owner ? f.hold <= 0 : f.hold >= 0)) {
        const int lost = f.owner;
        f.owner = -1; f.since = 0;
        paid(lost ^ 1, PAY_CLEAR, 500);
        emit({Ev::FRONT, NOONE, NOONE, (int)k, -1 - lost, f.at});
      }
      if (f.owner < 0 && std::fabs(f.hold) >= 1 && std::fabs(was) < 1) {
        f.owner = f.hold > 0 ? 1 : 0; f.since = 0;
        paid(f.owner, PAY_FRONT, 1000);
        emit({Ev::FRONT, NOONE, NOONE, (int)k, f.owner, f.at});
        chat.front(f.owner, f.letter);
      }
    }
    // ---- whoever holds fewer of them bleeds
    if (phase == PLAY) {
      const int a = war.held(0), b = war.held(1);
      for (int t = 0; t < 2; t++) {
        const int less = t ? a - b : b - a;
        if (less > 0) war.bleed[t] += dt * 0.16f * less;
        while (war.bleed[t] >= 1) war.bleed[t] -= 1, score[t] = std::max(0, score[t] - 1);
      }
      if (score[0] <= 0 || score[1] <= 0 || clock <= 0) finish(score[0] == score[1] ? -1 : score[0] > score[1] ? 0 : 1);
    }
  }
  // ---- whoever leaves the field has ten seconds to come back
  if (phase == PLAY) for (auto& p : pl) if (p.used && p.alive) { if (war.inside(p.p) || (p.ride < craft.size() && craft[p.ride].d().air())) p.strayT = 0; else if ((p.strayT += TICK) > 10) { p.guardT = 0; hurt(p, 1000, NOONE, 0, false, {0, -1, 0}, p.p); } }
  troops();
}
// ---- what each squad does: one of them is thought about each few steps
void Match::troops() {
  const float t = (float)time;
  if (war.troops.empty()) {
    int most = 0;
    for (auto& p : pl) most = std::max(most, p.squad + 1);
    war.pushT[0] = t + rng.f(55, 80); war.pushT[1] = t + rng.f(55, 80);      // (first everybody takes what lies nearest)
    war.troops.assign((size_t)most * 2, {});
    for (size_t k = 0; k < war.troops.size(); k++) { war.troops[k].team = k >= (size_t)most; war.troops[k].kind = (int)(k % 3); war.troops[k].next = t + 0.05f * k; }
  }
  // ---- every minute or so each side picks one that is not theirs and goes for it together: that is what takes a place from people who sit in it
  for (int s = 0; s < 2; s++) {
    const int was = war.push[s];
    if (was >= 0 && war.fronts[was].owner == s && war.fronts[was].since > 1) war.pushT[s] = std::min(war.pushT[s], t + 2);
    if (t < war.pushT[s]) continue;
    war.pushT[s] = t + rng.f(50, 85);
    war.push[s] = -1;
    float bs = -1e9f;
    for (size_t f = 0; f < war.fronts.size(); f++) {
      const Front& F = war.fronts[f];
      if (F.owner == s || (int)f == was) continue;
      // (from where they come in nearest to it)
      float d = war.lanes.far((int)f, 0, war.base[s]);
      for (auto& o : war.fronts) if (o.owner == s) d = std::min(d, war.lanes.far((int)f, 0, o.at));
      const float v = (F.owner < 0 ? 12.0f : 0.0f) - std::min(1500.0f, d) * 0.10f - F.in[s ^ 1] * 1.5f + F.in[s] * 3.0f + rng.f(0, 45);
      if (v > bs) bs = v, war.push[s] = (int)f;
    }
  }
  const int per = (int)war.troops.size() / 2;
  const int k = (int)std::lround(time * 60) % std::max(4, (int)war.troops.size());
  if (k >= (int)war.troops.size()) return;
  Troop& T = war.troops[k];
  vec3 mid;
  T.up = 0; T.lead = -1;
  for (auto& p : pl) if (p.used && p.team == T.team && p.squad == k % per) { if (!p.bot && p.alive) T.lead = p.id; if (p.alive) mid += p.p, T.up++; }
  T.mid = T.up ? mid / (float)T.up : war.base[T.team];
  // (with one of us in it they go where he goes)
  if (T.lead >= 0) {
    const vec3 q = pl[T.lead].p;
    float bd = 1e9f;
    int b = T.goal;
    // (an order stands until the point is ours and nobody is after it)
    if (T.order >= (int)war.fronts.size()) T.order = -1;
    if (T.order >= 0) {
      const Front& F = war.fronts[T.order];
      if (T.order != T.goal) T.goal = T.order, T.since = t;
      if (F.owner == T.team && !F.fought && F.hold * (T.team ? 1 : -1) > 0.99f && F.since > 10 && t > T.since + 25) T.order = -1;
      return;
    }
    for (size_t f = 0; f < war.fronts.size(); f++) { const Front& F = war.fronts[f]; const float d = dist(F.at, q) - (F.owner != T.team ? 30 : 0); if (d < bd) bd = d, b = (int)f; }
    if (b != T.goal) T.goal = b, T.since = t;
    return;
  }
  const bool done = T.goal >= 0 && war.fronts[T.goal].owner == T.team && !war.fronts[T.goal].fought && war.fronts[T.goal].hold * (T.team ? 1 : -1) > 0.99f;
  if (t < T.next && !(done && t > T.since + 6) ) return;
  T.next = t + rng.f(14, 26);
  float bs = -1e9f;
  int best = 0;
  for (size_t f = 0; f < war.fronts.size(); f++) {
    const Front& F = war.fronts[f];
    int also = 0;
    for (size_t o = 0; o < war.troops.size(); o++) also += (int)o != k && war.troops[o].team == T.team && war.troops[o].goal == (int)f && war.troops[o].up > 0;
    const bool ours = F.owner == T.team;
    const float d = std::min(1200.0f, war.lanes.far((int)f, T.kind, T.mid));
    const bool push = (int)f == war.push[T.team];
    float s = (ours ? F.in[T.team ^ 1] ? 88.0f : 18.0f : F.owner < 0 ? 104.0f : 98.0f) - d * (push ? 0.11f : 0.19f) - (push ? also < 6 ? also * 4.0f : 24 + (also - 6) * 26.0f : also * (ours ? 24.0f : 15.0f)) + (push ? 30 : 0) + rng.f(0, 26);
    if ((int)f == T.goal && !done) s += 22;
    if (s > bs) bs = s, best = (int)f;
  }
  if (best != T.goal) T.goal = best, T.since = t, T.kind = rng.i(0, Lanes::KINDS - 1);
}
int Match::troopOf(const Player& p) const { const int per = (int)war.troops.size() / 2; return per ? p.team * per + std::min(p.squad, per - 1) : -1; }

// ---------------------------------------------------------------- what one of them does in it
// where he comes in next: as near as he can to what his squad is out for
int BotMind::deploy(Match& m, const Player& p) {
  const int T = m.troopOf(p);
  if (T < 0) return AT_BASE;
  const Troop& q = m.war.troops[T];
  if (q.goal < 0) return AT_BASE;
  const int kind = q.kind;
  float bd = m.war.lanes.far(q.goal, kind, m.war.base[p.team]);
  int best = AT_BASE;
  for (size_t f = 0; f < m.war.fronts.size(); f++) if (m.canDeploy(p, (int)f) && !m.war.fronts[f].fought) { const float d = m.war.lanes.far(q.goal, kind, m.war.fronts[f].at) + 25; if (d < bd) bd = d, best = (int)f; }
  for (auto& e : m.pl) if (e.used && e.squad == p.squad && e.team == p.team && m.canDeploy(p, AT_MATE + e.id)) { const float d = m.war.lanes.far(q.goal, kind, e.p) + 12; if (d < bd && rng.chance(0.7f)) bd = d, best = AT_MATE + e.id; }
  return best;
}
void BotMind::march(Match& m, Player& p) {
  const float t = (float)m.time;
  const int T = m.troopOf(p);
  marching = false; hasWatch = false;
  // (a sniper goes up into the woods and the high ground, and stays there)
  if (p.kit.klass == 3) {
    if (holding && t < holdT) return;
    vec3 best = p.p; float bs = -1e9f; bool got = false;
    for (int k = 0; k < 16; k++) {
      vec3 r;
      if (!m.nav.random(rng, p.p, 90, r)) continue;
      const float leaves = m.war.leaves(r + vec3(0, 1.5f, 0), r + vec3(0, 1.5f, 0) + vec3(18, 0, 8));
      const float s = r.y * 0.45f + leaves * 14 + rng.f(0, 5);
      if (s > bs) bs = s, best = r, got = true;
    }
    if (got && std::hypot(best.x - p.p.x, best.z - p.p.z) > 7 && go(m, p, best)) return;
    holding = true; hasGoal = false; holdT = t + rng.f(16, 32);
    watch = p.p + vec3(-std::sin(p.yaw), 0, -std::cos(p.yaw)) * 40 + vec3(0, 1.2f, 0); hasWatch = true;
    return;
  }
  holdT = camps ? rng.f(3, 9) : rng.f(0, 1.2f);
  // somebody near by he knows of: after him, as long as that is not far
  int near_ = NOONE;
  float bd = 48;
  for (auto& e : m.pl) if (e.used && e.alive && e.id < 128 && m.foes(p, e)) { Seen& f = foes[e.id]; if (t - f.t < 6) { const float d = dist(p.p, f.p) + (t - f.t) * 4; if (d > 3 && d < bd) bd = d, near_ = e.id; } }
  if (near_ != NOONE && !camps && rng.chance(bd < 24 ? 0.8f : 0.45f)) {
    vec3 q = foes[near_].p, r;
    if (temper == 2 || rng.chance(0.35f)) { vec3 d = normalize(vec3(q.x - p.p.x, 0, q.z - p.p.z)), s = cross(d, vec3(0, 1, 0)) * (rng.chance(0.5f) ? 9.0f : -9.0f); if (m.nav.random(rng, q + s, 5, r)) q = r; }
    if (go(m, p, q)) { watch = foes[near_].p + vec3(0, 1.3f, 0); hasWatch = true; return; }
  }
  if (T < 0) return;
  const Troop& q = m.war.troops[T];
  if (q.goal < 0) return;
  const Front& F = m.war.fronts[q.goal];
  // (with one of us: never far from him)
  if (q.lead >= 0) {
    const Player& L = m.pl[q.lead];
    const float d = dist(L.p, p.p);
    vec3 r;
    if (d > 9 && d < 160) {
      if (d < 34) { if (m.nav.random(rng, L.p, 7, r) && go(m, p, r)) { holdT = rng.f(0.2f, 1); return; } }
      else { const vec3 to = p.p + (L.p - p.p) * (26 / d); if (m.nav.random(rng, vec3(to.x, m.def.map->groundAt(to.x, to.z), to.z), 5, r) && go(m, p, r)) { marching = true; holdT = 0; return; } }
    }
  }
  const float d = std::hypot(p.p.x - F.at.x, p.p.z - F.at.z);
  vec3 r;
  if (d < F.r * 0.85f) {
    // there: from one place to the next in it, a look out over what is round it from each
    for (int k = 0; k < 6; k++) if (m.nav.random(rng, F.at + vec3(0, 1, 0), F.r * 0.8f, r) && dist(r, p.p) > 4 && std::fabs(r.y - F.at.y) < 9 && go(m, p, r)) {
      const vec3 o = normalize(vec3(r.x - F.at.x, 0, r.z - F.at.z) + vec3(0.01f, 0, 0));
      holdT = camps || F.owner == p.team ? rng.f(3, 9) : rng.f(1, 4);
      watch = r + o * 20 + vec3(0, 1.2f, 0); hasWatch = true;
      return;
    }
    return;
  }
  // on the way: the next stretch of it, not all of them in one another's steps
  vec3 to;
  if (!m.war.lanes.next(q.goal, q.kind, p.p, 26 + rng.f(0, 10), to)) { if (m.nav.random(rng, p.p, 20, r)) go(m, p, r); return; }
  if (m.nav.random(rng, to, 6, r) && std::fabs(r.y - to.y) < 2.5f) to = r;
  if (!go(m, p, to) && way.size() < 2 && m.nav.random(rng, p.p, 14, r)) go(m, p, r);
  marching = hasGoal; holdT = 0;
}

#include "flood.h"
#include "phys.h"

static constexpr float HP = 520, G = 9.8f;

bool Flood::tankAt(int i, int k) const { float x = x0 + (i + 0.5f) * CELL, z = z0 + (k + 0.5f) * CELL; return x > tank.lo.x && x < tank.hi.x && z > tank.lo.z - 0.02f && z < tank.hi.z + 0.02f; }
// what is in the water's way at a square, and between it and the next
void Flood::look(const PhysWorld& w, int i, int k) {
  const size_t c = (size_t)k * nx + i;
  const float x = x0 + (i + 0.5f) * CELL, z = z0 + (k + 0.5f) * CELL;
  if (tankAt(i, k)) { bed[c] = tank.lo.y + SAND - floor; shut[c] = shut[c] & 3; return; }
  // (right beside the tank: over the edge of what it stands on)
  if (tankAt(i, k - 1) || tankAt(i, k + 1) || tankAt(i - 1, k) || tankAt(i + 1, k)) { bed[c] = std::min(0.5f, tank.lo.y - floor); shut[c] = (shut[c] & 3) | (w.fits({x, floor + 0.55f, z}, 0.1f, 0.7f) ? 0 : 4); return; }
  float g = w.ground(x, z, floor + 0.1f, 0.05f) - floor;
  u8 s = shut[c] & 0;
  if (!w.fits({x, floor + 0.02f, z}, 0.12f, 0.9f)) s |= 4;
  if (i + 1 < nx && !w.fits({x + CELL * 0.5f, floor + 0.02f, z}, 0.05f, 0.9f)) s |= 1;
  if (k + 1 < nz && !w.fits({x, floor + 0.02f, z + CELL * 0.5f}, 0.05f, 0.9f)) s |= 2;
  bed[c] = clampv(g, 0.0f, 0.5f);
  shut[c] = s;
}
void Flood::begin(PhysWorld& w, const Json& t) {
  any = loose = false; since = -1; level = 1; still = 0; leaks.clear(); panes.clear(); old.clear(); h.clear(); u.clear(); v.clear(); foam.clear();
  const Json& b = t["box"];
  if (!b.size()) return;
  floor = w.map->groundAt(0, 0);
  for (u32 i = 0; i < w.pieces.size(); i++) if (w.pieces[i].flags & P_PANE && tankGlass(w.pieces[i].mat)) panes.push_back({i, HP, 0, NOBODY, 0, 0, 0, 1, true});
  if (panes.empty()) return;
  tank.lo = {b[0].f(), floor + b[4].f(), b[1].f()}; tank.hi = {b[2].f(), floor + b[5].f(), b[3].f()};
  full = tank.hi.y - tank.lo.y - SAND - TOP;
  // (the squares lie so that the tank's own fill it from edge to edge)
  z0 = tank.lo.z - CELL * 32; x0 = tank.lo.x + (tank.hi.x - tank.lo.x) * 0.5f - CELL * 80;
  nx = 160; nz = 74;
  bed.assign((size_t)nx * nz, 0); shut.assign(bed.size(), 0);
  h.assign(bed.size(), 0); u = v = foam = h;
  for (int k = 0; k < nz; k++) for (int i = 0; i < nx; i++) look(w, i, k);
  for (int k = 0; k < nz; k++) for (int i = 0; i < nx; i++) {
    const size_t c = (size_t)k * nx + i;
    bool me = tankAt(i, k);
    if (me) h[c] = full;
    if (i + 1 < nx && me != tankAt(i + 1, k)) shut[c] |= 1;
    if (k + 1 < nz && me != tankAt(i, k + 1)) shut[c] |= 2;
  }
  for (auto& p : panes) {
    const Piece& q = w.pieces[p.piece];
    p.s = q.mid.z > (tank.lo.z + tank.hi.z) * 0.5f ? 1 : -1;
    p.row = (int)std::lround((q.mid.z - z0) / CELL) - 1;
    p.a = clampv((int)std::floor((q.box.lo.x - x0) / CELL + 0.5f), 0, nx - 1); p.b = clampv((int)std::floor((q.box.hi.x - x0) / CELL - 0.5f), 0, nx - 1);
  }
  any = true;
}
void Flood::shot(PhysWorld& w, u32 k, vec3 at, vec3 dir, float damage, u32 by) {
  for (auto& p : panes) if (p.piece == k && p.up) {
    p.hp -= damage; p.by = by;
    const float top = tank.lo.y + SAND + full * level;
    if (leaks.size() < 24 && at.y < top) leaks.push_back({at, normalize(vec3(0, 0.05f, p.s * 1.0f) + vec3(-dir.x, -dir.y * 0.3f, 0) * 0.25f), 0, k});
    w.events.push_back({PhysEvent::CRACK, Stuff::GLASS, at, {0, 0, (float)p.s}, 0.12f + 0.75f * (1 - std::max(0.0f, p.hp) / HP), std::max(0.0f, p.hp) / HP});
    if (p.hp <= 0) w.pane(k, dir, by, &at);
    return;
  }
}
void Flood::gone(PhysWorld& w, u32 k, vec3 dir, u32 by) {
  for (auto& p : panes) if (p.piece == k && p.up) {
    p.up = false;
    if (since < 0) { since = 0; side = p.s; }
    loose = true; still = 0;
    for (int i = p.a; i <= p.b; i++) shut[(size_t)p.row * nx + i] &= ~2;
    for (size_t i = 0; i < leaks.size();) if (leaks[i].pane == k) { leaks[i] = leaks.back(); leaks.pop_back(); } else i++;
    vec3 m = w.pieces[k].mid;
    w.events.push_back({PhysEvent::BURST, Stuff::GLASS, m, {0, 0, (float)p.s}, 1.6f, level});
    // (the shock of it goes through the glass beside it)
    for (auto& o : panes) if (o.up && o.due <= 0 && std::fabs(w.pieces[o.piece].mid.x - m.x) < 5 && (o.s == p.s || w.rng.chance(0.35f))) { o.due = w.rng.f(0.08f, 0.26f); o.by = by; }
    (void)dir;
    return;
  }
}
void Flood::step(PhysWorld& w, float dt) {
  if (!any) return;
  for (auto& p : panes) if (p.up && p.due > 0 && (p.due -= dt) <= 0) { vec3 q = w.pieces[p.piece].mid; w.pane(p.piece, {0, 0, (float)p.s}, p.by, &q); }
  for (auto& l : leaks) l.t += dt;
  if (since >= 0) since += dt;
  if (!loose) { old.clear(); return; }
  // (what has fallen into its way, what has been broken out of it)
  for (auto& b : old) {
    int a0 = clampv((int)((b.lo.x - x0) / CELL) - 1, 0, nx - 1), a1 = clampv((int)((b.hi.x - x0) / CELL) + 1, 0, nx - 1), c0 = clampv((int)((b.lo.z - z0) / CELL) - 1, 0, nz - 1), c1 = clampv((int)((b.hi.z - z0) / CELL) + 1, 0, nz - 1);
    if (b.hi.x < x0 || b.lo.x > x0 + nx * CELL || b.hi.z < z0 || b.lo.z > z0 + nz * CELL || b.lo.y > floor + 1.2f || (a1 - a0) * (c1 - c0) > 900) continue;
    for (int k = c0; k <= c1; k++) for (int i = a0; i <= a1; i++) look(w, i, k);
  }
  old.clear();
  const size_t n = h.size();
  // ---- what moves goes on moving: each edge takes over how fast it was where its water comes from
  static thread_local std::vector<float> U, V;
  U = u; V = v;
  const float back = dt / CELL;
  auto pick = [&](const std::vector<float>& f, float x, float z) {
    x = clampv(x, 0.0f, nx - 1.001f); z = clampv(z, 0.0f, nz - 1.001f);
    int i = (int)x, k = (int)z;
    float a = x - i, b = z - k;
    const size_t c = (size_t)k * nx + i;
    return (f[c] * (1 - a) + f[c + 1] * a) * (1 - b) + (f[c + nx] * (1 - a) + f[c + nx + 1] * a) * b;
  };
  for (int k = 1; k + 1 < nz; k++) for (int i = 1; i + 1 < nx; i++) {
    const size_t c = (size_t)k * nx + i;
    if (h[c] < 0.003f && h[c + 1] < 0.003f && h[c + nx] < 0.003f) continue;
    float vm = 0.25f * (V[c] + V[c + 1] + V[c - nx] + V[c - nx + 1]), um = 0.25f * (U[c] + U[c + nx] + U[c - 1] + U[c - 1 + nx]);
    u[c] = pick(U, i - U[c] * back, k - vm * back);
    v[c] = pick(V, i - um * back, k - V[c] * back);
    // (an edge that has only just got wet: as fast as what pushes on it)
    if (h[c + 1] < 0.01f && U[c - 1] > u[c]) u[c] = U[c - 1]; else if (h[c] < 0.01f && U[c + 1] < u[c]) u[c] = U[c + 1];
    if (h[c + nx] < 0.01f && V[c - nx] > v[c]) v[c] = V[c - nx]; else if (h[c] < 0.01f && V[c + nx] < v[c]) v[c] = V[c + nx];
  }
  // ---- each edge: pulled the way the water stands lower, held back by the floor, the more the thinner it is
  float in_ = 0, most = 0;
  for (int k = 0; k < nz; k++) for (int i = 0; i < nx; i++) {
    const size_t c = (size_t)k * nx + i;
    auto edge = [&](float& s, size_t o, int bit) {
      const float a = bed[c] + h[c], b = bed[o] + h[o], hi = std::max(bed[c], bed[o]);
      const float d = std::max(0.0f, std::max(a, b) - hi);          // (how deep it is over the higher of the two floors)
      if (shut[c] & (bit | 4) || shut[o] & 4 || d < 0.002f) { s = 0; return; }
      s += G * dt * (a - b) / CELL;
      s /= 1 + dt * (0.10f + 0.030f * std::fabs(s) / std::max(d, 0.02f));
      // (over an edge with a drop behind it it goes as fast as a wave would there and no faster)
      const float lim = std::fabs(bed[c] - bed[o]) > 0.15f ? std::sqrt(G * d * 0.667f) : std::min(8.5f, 2.2f * std::sqrt(G * d) + 0.2f);
      s = clampv(s, -lim, lim);
    };
    if (i + 1 < nx) edge(u[c], c + 1, 1); else u[c] = 0;
    if (k + 1 < nz) edge(v[c], c + nx, 2); else v[c] = 0;
  }
  // ---- and what goes over it. No square gives more than it has
  static thread_local std::vector<float> out, dh;
  out.assign(n, 0); dh.assign(n, 0);
  const float q = dt / CELL;
  auto flux = [&](size_t a, size_t b, float s) { return (std::fabs(bed[a] - bed[b]) > 0.15f ? 0.36f : 1.0f) * (s > 0 ? s * std::max(0.0f, bed[a] + h[a] - std::max(bed[a], bed[b])) : s * std::max(0.0f, bed[b] + h[b] - std::max(bed[a], bed[b]))); };
  for (int k = 0; k < nz; k++) for (int i = 0; i < nx; i++) {
    const size_t c = (size_t)k * nx + i;
    if (i + 1 < nx) { float f = flux(c, c + 1, u[c]) * q; if (f > 0) out[c] += f; else out[c + 1] -= f; }
    if (k + 1 < nz) { float f = flux(c, c + nx, v[c]) * q; if (f > 0) out[c] += f; else out[c + nx] -= f; }
  }
  auto share = [&](size_t a) { return out[a] > h[a] ? h[a] / std::max(1e-6f, out[a]) : 1.0f; };
  for (int k = 0; k < nz; k++) for (int i = 0; i < nx; i++) {
    const size_t c = (size_t)k * nx + i;
    if (i + 1 < nx) { float f = flux(c, c + 1, u[c]) * q; f *= share(f > 0 ? c : c + 1); dh[c] -= f; dh[c + 1] += f; }
    if (k + 1 < nz) { float f = flux(c, c + nx, v[c]) * q; f *= share(f > 0 ? c : c + nx); dh[c] -= f; dh[c + nx] += f; }
  }
  // (down the drains, under the doors, and over the edge of what is worked out here)
  const float sink = dt * (since < 5 ? 0.0010f : 0.0032f);
  float tankH = 0; int tankN = 0;
  for (int k = 0; k < nz; k++) for (int i = 0; i < nx; i++) {
    const size_t c = (size_t)k * nx + i;
    const bool t = tankAt(i, k);
    h[c] = std::max(0.0f, h[c] + dh[c] - (t ? 0 : sink));
    if (i < 2 || k < 2 || i > nx - 3 || k > nz - 3) h[c] *= 1 - std::min(1.0f, 2.5f * dt);
    float s = std::hypot(u[c], v[c]);
    float white = sat((s - 1.4f) * 0.35f) * sat(h[c] * 14) + sat(std::fabs(dh[c]) * 14);
    foam[c] = std::max(foam[c] * (1 - 0.45f * dt), std::min(1.0f, white));
    if (t) tankH += h[c], tankN++; else in_ += h[c];
    if (!t) most = std::max(most, h[c]);
  }
  level = tankN ? sat(tankH / tankN / full) : 0;
  if (most < 0.004f && level < 0.02f) { if ((still += dt) > 1) { loose = false; for (float& e : h) e = 0; } } else still = 0;
  (void)in_;
}
float Flood::deep(vec3 p) const {
  if (!loose) return 0;
  int i = (int)std::floor((p.x - x0) / CELL), k = (int)std::floor((p.z - z0) / CELL);
  if (!in(i, k)) return 0;
  const size_t c = (size_t)k * nx + i;
  return clampv(floor + bed[c] + h[c] - p.y, 0.0f, h[c]);
}
vec3 Flood::flow(vec3 p) const {
  if (!loose) return {0, 0, 0};
  float fx = (p.x - x0) / CELL - 0.5f, fz = (p.z - z0) / CELL - 0.5f;
  int i = (int)std::floor(fx), k = (int)std::floor(fz);
  if (i < 1 || k < 1 || i + 2 >= nx || k + 2 >= nz) return {0, 0, 0};
  vec3 o;
  float a = fx - i, b = fz - k;
  for (int j = 0; j < 4; j++) { int x = i + (j & 1), z = k + (j >> 1); size_t c = (size_t)z * nx + x; float w = (j & 1 ? a : 1 - a) * (j >> 1 ? b : 1 - b); o += vec3(0.5f * (u[c] + u[c - 1]), 0, 0.5f * (v[c] + v[c - nx])) * w; }
  return o;
}

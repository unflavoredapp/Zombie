#include "phys.h"
#include "../base/jobs.h"
#include "../base/log.h"
#include <array>
#include <queue>

static constexpr float G = 9.81f, FALL_G = 13.5f, FAR = 1e9f;

static Box3 colBox(const Col& c) {
  Box3 b;
  float ex = c.kind == C_CYL ? c.r : std::fabs(c.c) * c.hx + std::fabs(c.s) * c.hz, ez = c.kind == C_CYL ? c.r : std::fabs(c.s) * c.hx + std::fabs(c.c) * c.hz;
  b.lo = {c.x - ex, c.y0, c.z - ez}; b.hi = {c.x + ex, c.y1, c.z + ez};
  return b;
}

// ---------------------------------------------------------------- pieces in and out of the world
u32 PhysWorld::add(Piece&& p) {
  u32 k = (u32)pieces.size();
  p.box = p.shape.bounds();
  p.mid = p.shape.middle();
  p.cell = cellAt(p.mid);
  pieces.push_back(std::move(p));
  return k;
}
void PhysWorld::place(u32 k) { squares(pieces[k].box, [&](size_t s) { grid[s].pieces.push_back(k); }); }
void PhysWorld::unplace(u32 k) {
  squares(pieces[k].box, [&](size_t s) { auto& v = grid[s].pieces; for (size_t i = 0; i < v.size(); i++) if (v[i] == k) { v[i] = v.back(); v.pop_back(); break; } });
}
static bool upright(const mat3& m) { return m.c[1].y > 0.9999f; }
bool tankGlass(u16 mat) { static const int t = matOf("tank_glass"); return mat == t; }
void PhysWorld::addCols(u32 k, const std::vector<Col>* own) {
  Piece& p = pieces[k];
  changed.push_back(p.box); flood.stale(p.box);
  auto put = [&](Col c) {
    c.piece = k; c.gone = false;
    u32 i = (u32)cols.size();
    cols.push_back(c);
    p.cols.push_back(i);
    squares(c.kind == C_BOX || c.kind == C_CYL ? colBox(c) : p.box, [&](size_t s) { grid[s].cols.push_back(i); });
  };
  if (own) { for (auto& c : *own) put(c); return; }
  Col c{};
  c.flags = COL_STATIC | (matDefs()[p.mat].flags & MF_CUT || (p.flags & P_PANE && !tankGlass(p.mat)) ? (u32)COL_NOBULLET : 0u);   // (bars, mesh and panes let a round by)
  const Prism& q = p.shape;
  Obb o = obbOf(q);
  c.x = o.c.x; c.z = o.c.z; c.y0 = p.box.lo.y; c.y1 = p.box.hi.y;
  // (one that lies as it fell, but nearly flat, is a plain box as good as)
  int up = std::fabs(o.m.c[0].y) > 0.985f ? 0 : std::fabs(o.m.c[1].y) > 0.985f ? 1 : std::fabs(o.m.c[2].y) > 0.985f ? 2 : -1;
  if (up < 0) { c.kind = C_TILT; c.r = length(o.h); c.c = 1; c.hx = o.h.x; c.hz = o.h.z; put(c); return; }
  int a = up == 0 ? 2 : 0, b = up == 1 ? 2 : 1;
  if (up == 2) { a = 0; b = 1; }
  vec3 ax = o.m.c[a];
  float l = std::sqrt(ax.x * ax.x + ax.z * ax.z);
  c.c = ax.x / l; c.s = -ax.z / l; c.hx = o.h[a]; c.hz = o.h[b]; c.r = std::sqrt(c.hx * c.hx + c.hz * c.hz);
  if (q.pts.size() == 4 && std::fabs(q.area() - 4 * o.h[(q.ax + 1) % 3] * o.h[(q.ax + 2) % 3]) < 1e-3f) c.kind = C_BOX;
  else if (upright(q.m) && q.ax == 1) c.kind = C_SLAB;
  else if (upright(q.m)) { c.kind = C_WALL; int h = q.ax == 0 ? 2 : 0; ax = q.m.c[h]; c.c = ax.x; c.s = -ax.z; c.hx = o.h[h]; c.hz = o.h[q.ax]; }
  else c.kind = C_BOX;
  put(c);
}
void PhysWorld::dropCols(u32 k) {
  if (!pieces[k].cols.empty()) changed.push_back(pieces[k].box), flood.stale(pieces[k].box);
  for (u32 i : pieces[k].cols) {
    Col& c = cols[i];
    c.gone = true;
    squares(c.kind == C_BOX || c.kind == C_CYL ? colBox(c) : pieces[k].box, [&](size_t s) { auto& v = grid[s].cols; for (size_t j = 0; j < v.size(); j++) if (v[j] == i) { v[j] = v.back(); v.pop_back(); break; } });
  }
  pieces[k].cols.clear();
}
// (what one question has come across already: each thread has its own, several may ask at once)
struct Seen { u32 st = 0; std::vector<u32> cols, pieces; };
static thread_local Seen SEEN;
void PhysWorld::near(const Box3& b, std::vector<u32>& out) const {
  out.clear();
  Seen& seen = SEEN;
  u32 st = ++seen.st;
  auto& pieceSeen = seen.pieces;
  if (pieceSeen.size() < pieces.size()) pieceSeen.resize(pieces.size() + 256, 0);
  squares(b, [&](size_t s) { for (u32 k : grid[s].pieces) { if (pieceSeen[k] == st) continue; pieceSeen[k] = st; if (pieces[k].box.meets(b)) out.push_back(k); } });
}
int PhysWorld::cellAt(vec3 p) const { return cellsX ? clampv((int)((p.z - cellFrom) / cellSize), 0, cellsX - 1) * cellsX + clampv((int)((p.x - cellFrom) / cellSize), 0, cellsX - 1) : 0; }
// (the one square it is drawn in looks different now)
void PhysWorld::dirty(u32 k) { if (cellsX) cellDirty[pieces[k].cell] = 1; }
u32 PhysWorld::bond(u32 a, u32 b, vec3 at, vec3 n, float area) {
  const Piece &p = pieces[a], &q = pieces[b];
  float s = std::min(stuffDef(p.stuff).strength, stuffDef(q.stuff).strength);
  if ((p.flags | q.flags) & (P_TRIM | P_PANE | P_PROP)) s = std::max(s, 400.0f);
  u32 k = (u32)bonds.size();
  bonds.push_back({a, b, at, n, std::max(area, 1e-4f), s, 0, false});
  pieces[a].bonds.push_back(k); pieces[b].bonds.push_back(k);
  return k;
}
void PhysWorld::cut(u32 i) {
  Bond& b = bonds[i];
  if (b.gone) return;
  b.gone = true;
  for (u32 k : {b.a, b.b}) { auto& v = pieces[k].bonds; for (size_t j = 0; j < v.size(); j++) if (v[j] == i) { v[j] = v.back(); v.pop_back(); break; } }
}
void PhysWorld::take(u32 k) {
  Piece& p = pieces[k];
  if (p.state == GONE) return;
  if (p.state != FALLS) { dirty(k); unplace(k); dropCols(k); }
  if (p.state == LIES) lying--;
  if (p.flags & P_LAMP) dark(k);
  std::vector<u32> mine = p.bonds;
  openUp(k);
  for (u32 i : mine) { Bond& b = bonds[i]; u32 o = b.a == k ? b.b : b.a; bare(o); shake(o); cut(i); }
  p.state = GONE;
  p.body = -1;
  // (what is only solid goes with what it stands for)
  if (k < ghostOf.size() && ghostOf[k] != NOBODY) {
    auto& g = ghosts[ghostOf[k]];
    int left = 0, all = (int)g.size() - 1;
    for (size_t i = 1; i < g.size(); i++) left += pieces[g[i]].state == STANDS;
    if (left * 2 < all && pieces[g[0]].state != GONE) take(g[0]);
  }
}

void PhysWorld::dark(u32 k) {
  Piece& p = pieces[k];
  if (p.flags & P_OUT) return;
  p.flags |= P_OUT;
  // (one of many panels, or a shard: the lamp is out when the first of them goes)
  if (p.part == NOBODY || p.part >= lampOf.size() || lampOf[p.part] < 0) return;
  const LampPart& l = map->lampParts[lampOf[p.part]];
  lampOf[p.part] = -1;
  lampOn[l.lamp] = std::max(0.0f, lampOn[l.lamp] - l.much);
  if (lampOn[l.lamp] < 0.02f) lampOn[l.lamp] = 0;
  lampsNew.push_back(l.lamp);
}
void PhysWorld::bare(u32 k) {
  Piece& p = pieces[k];
  // (one in a piece shows all its sides already; a panel or a shard has another edge laid open)
  if (p.flags & P_BARE && !(p.flags & (P_SHARD | P_PANEL))) return;
  p.flags |= P_BARE;
  openUp(k);
  dirty(k);
}
void PhysWorld::openUp(u32 k) {
  const Piece& p = pieces[k];
  if (!(p.flags & P_PANEL) || p.part == NOBODY || opened[p.part]) return;
  opened[p.part] = 1;
  // (it was drawn as a whole in the square its middle is in)
  Piece& f = pieces[p.part];
  dirty(p.part);
  if (f.state != GONE && f.state != FALLS) f.cell = cellAt(f.mid);
  for (u32 i : panelsOf[p.part]) if (pieces[i].state != GONE && pieces[i].state != FALLS) dirty(i);
}
// Large walls, floors and roofs are made of panels, some four metres across, that hold on to each other: only as much of one comes down as has lost
// what held it. Until something happens to one of them the whole is drawn as the map has it
void PhysWorld::panels() {
  const MapData& m = *map;
  opened.assign(m.parts.size(), 0); panelsOf.assign(m.parts.size(), {});
  static const int lid = matOf("hall_night");
  const bool isle = m.gridHalf > 400;
  for (u32 i = 0; i < m.parts.size(); i++) {
    const Part& q = m.parts[i];
    if (q.shape != BOX || q.mat == lid || pieces[i].flags & (P_PANE | P_LAMP)) continue;
    const Piece whole = pieces[i];
    const Prism& s = whole.shape;
    float ground = m.groundAt(s.pos.x, s.pos.z);
    // (what lies on the earth itself stays as it is, and what fences the map in)
    if (whole.box.hi.y < ground + 0.12f || whole.stuff == Stuff::EARTH || whole.stuff == Stuff::SAND || whole.stuff == Stuff::ROCK || whole.stuff == Stuff::SNOW || whole.stuff == Stuff::ICE) continue;
    if (!isle && (std::fabs(s.pos.x) > hx - 0.9f || std::fabs(s.pos.z) > hz - 0.9f)) continue;
    if (isle && whole.flags & P_FIXED) continue;
    float ha = s.pts[2].x, hb = s.pts[2].y;
    int na = ha * 2 < 5.4f ? 1 : (int)std::lround(ha * 2 / 4.0f), nb = hb * 2 < 5.4f ? 1 : (int)std::lround(hb * 2 / 4.0f);
    if (na * nb < 2 || na * nb > 600) continue;
    auto cuts = [&](int n, float h, u32 seed) {
      std::vector<float> c{-h};
      for (int k = 1; k < n; k++) c.push_back(-h + h * 2 * (k + ((hashU32(i * 97 + k * 13 + seed) & 255) / 255.0f - 0.5f) * 0.34f) / n);
      c.push_back(h);
      return c;
    };
    std::vector<float> ca = cuts(na, ha, 1), cb = cuts(nb, hb, 2);
    int la = 0, lb = 0;
    while (la + 1 < na && ca[la + 1] <= 0) la++;
    while (lb + 1 < nb && cb[lb + 1] <= 0) lb++;
    std::vector<u32> id((size_t)na * nb);
    for (int y = 0; y < nb; y++) for (int x = 0; x < na; x++) {
      Piece p = whole;
      p.shape.pts = {{ca[x], cb[y]}, {ca[x + 1], cb[y]}, {ca[x + 1], cb[y + 1]}, {ca[x], cb[y + 1]}};
      p.flags = (whole.flags & ~(P_FIXED | P_GROUND)) | P_PANEL;
      p.mass = p.shape.volume() * stuffDef(p.stuff).density;
      Box3 b = p.shape.bounds();
      vec3 c = b.mid();
      if (b.hi.y < m.groundAt(c.x, c.z) + 0.12f) p.flags |= P_FIXED;
      if (!isle && (std::fabs(c.x) > hx - 0.9f || std::fabs(c.z) > hz - 0.9f)) p.flags |= P_FIXED;
      if (b.lo.y < m.groundAt(c.x, c.z) + 0.07f) p.flags |= P_GROUND;
      if (x == la && y == lb) { int home = pieces[i].cell; p.box = b; p.mid = p.shape.middle(); p.cell = home; pieces[i] = std::move(p); id[(size_t)y * na + x] = i; }
      else id[(size_t)y * na + x] = add(std::move(p));
    }
    for (int y = 0; y < nb; y++) for (int x = 0; x < na; x++) {
      auto at = [&](int u, int v) { return u < 0 || v < 0 || u >= na || v >= nb ? NOBODY : id[(size_t)v * na + u]; };
      pieces[at(x, y)].over = {at(x, y - 1), at(x + 1, y), at(x, y + 1), at(x - 1, y)};
    }
    auto& l = panelsOf[i];
    l.push_back(i);
    for (u32 k : id) if (k != i) l.push_back(k);
  }
}

// ---------------------------------------------------------------- the map
void PhysWorld::build(const MapData& m, const std::vector<Model>& mods) {
  double t0 = now();
  map = &m; models = &mods;
  gfrom = -m.gridHalf - 8; gn = (int)std::ceil((2 * m.gridHalf + 16) / GRID);
  cellSize = m.gridHalf > 400 ? 48.0f : 16.0f; cellFrom = -m.gridHalf; cellsX = (int)std::ceil(2 * m.gridHalf / cellSize);
  const Json& ar = m.meta["arena"];
  hx = ar["hx"].f(m.gridHalf); hz = ar["hz"].f(m.gridHalf); levelY = ar["level"].f(0);
  // (the motor show is light walls and slabs on posts: it comes down in lumps. Harrow's houses are brick, and stand up to more)
  if (m.id == "meridian") shock = 2.4f, left = 0.15f, gives = 1.3f; else shock = 1.2f, left = 0.5f, gives = 3;
  bool isle = m.gridHalf > 400;
  reset();
  era++;
  lampOn.assign(m.lampCount + 1, 1.0f); lampOf.assign(m.parts.size(), -1); lampsNew.clear();
  for (size_t k = 0; k < m.lampParts.size(); k++) lampOf[m.lampParts[k].part] = (i32)k;
  for (u32 k = 1; k <= m.lampCount; k++) lampsNew.push_back((u16)k);   // (all of them as they were built)
  grid.assign((size_t)gn * gn, Square{});
  cellDirty.assign((size_t)cellsX * cellsX, 0);

  std::vector<std::vector<Col>> own(m.parts.size() + m.props.size());
  std::vector<u32> loose;
  for (u32 i = 0; i < m.solids.size(); i++) {
    const Solid& s = m.solids[i];
    Col c{};
    c.kind = s.type ? C_CYL : C_BOX; c.flags = s.flags; c.x = s.x; c.z = s.z; c.y0 = s.y0; c.y1 = s.y1; c.hx = s.hx; c.hz = s.hz; c.c = std::cos(s.yaw); c.s = std::sin(s.yaw);
    c.r = s.type ? s.hx : std::sqrt(s.hx * s.hx + s.hz * s.hz);
    if (s.prop >= 0) own[m.parts.size() + s.prop].push_back(c);
    else if (s.part >= 0) { if (!s.slant) own[s.part].push_back(c); }
    else loose.push_back(i);
  }
  for (u32 i = 0; i < m.parts.size(); i++) {
    const Part& q = m.parts[i];
    Piece p;
    p.part = i; p.mat = q.mat;
    const MatDef& d = matDefs()[q.mat];
    p.stuff = d.stuff;
    if (q.shape == BOX) p.shape = prismOf(q.pos, q.rot, q.half);
    else {
      p.shape.pos = q.pos; p.shape.m = toMat3(q.rot);
      if (q.shape == PRISM) { p.shape.ax = 2; p.shape.lo = -q.half.z; p.shape.hi = q.half.z; p.shape.pts = {{-q.half.x, -q.half.y}, {q.half.x, -q.half.y}, {0, q.half.y}}; }
      else {
        p.shape.ax = 1; p.shape.lo = -q.half.y; p.shape.hi = q.half.y;
        if (q.shape == SLICE) { for (u32 k = 0; k < q.points; k++) { vec2 v = m.lines[q.line + k]; p.shape.pts.push_back({v.y, v.x}); } if (polyArea(p.shape.pts) < 0) std::reverse(p.shape.pts.begin(), p.shape.pts.end()); }
        else { int n = clampv((int)q.sides, 4, 10); float r = q.half.x * (q.shape == CONE ? 0.62f : 1.0f); for (int k = 0; k < n; k++) { float a = TAU * k / n; p.shape.pts.push_back({std::cos(a) * r, std::sin(a) * r}); } }
      }
    }
    if (q.flags & PF_SOLID) p.flags |= P_SOLID;
    if (q.flags & PF_GLASS) p.flags |= P_PANE;
    if (q.flags & PF_TRIM) p.flags |= P_TRIM;
    if (q.flags & PF_LAMP) p.flags |= P_LAMP;
    if (!(q.flags & PF_SOLID)) p.flags |= P_SKIN;
    p.mass = p.shape.volume() * stuffDef(p.stuff).density;
    Box3 b = p.shape.bounds();
    float top = b.hi.y, ground = m.groundAt(p.shape.pos.x, p.shape.pos.z), wide = std::max(b.hi.x - b.lo.x, b.hi.z - b.lo.z);
    bool soil = p.stuff == Stuff::EARTH || p.stuff == Stuff::SAND || (p.stuff == Stuff::ROCK && wide > 2.5f) || (p.stuff == Stuff::SNOW && wide > 4);
    if (soil || q.shape == SLICE || top < ground + 0.12f) p.flags |= P_FIXED;
    if (!isle && (std::fabs(p.shape.pos.x) > hx - 0.9f || std::fabs(p.shape.pos.z) > hz - 0.9f)) p.flags |= P_FIXED;  // (what fences the map in)
    if (b.lo.y < ground + 0.07f) p.flags |= P_GROUND;
    if (wide > 60) p.flags |= P_FIXED;
    add(std::move(p));
  }
  for (u32 i = 0; i < m.props.size(); i++) {
    const Prop& q = m.props[i];
    const Model& mo = mods[q.model];
    Piece p;
    p.prop = (i32)i; p.flags = P_PROP | (own[m.parts.size() + i].empty() ? P_SKIN : P_SOLID);
    vec3 c = mo.bounds.mid(), h = vmax(mo.bounds.half(), vec3(0.01f));
    quat r = axisAngle({0, 1, 0}, q.ry);
    p.shape = prismOf(q.pos + rotate(r, c), r, h);
    p.mat = mo.subs.empty() ? 0 : mo.subs[0].mat;
    u32 most = 0;
    for (auto& s : mo.subs) if (s.verts > most) { most = s.verts; p.mat = s.mat; }
    p.stuff = matDefs()[p.mat].stuff;
    p.mass = clampv(p.shape.volume() * stuffDef(p.stuff).density * 0.16f, 0.3f, 6000.0f);
    if (h.y < 0.05f) p.flags |= P_SKIN;
    if (q.pos.y < m.groundAt(q.pos.x, q.pos.z) + 0.07f) p.flags |= P_GROUND;
    if (!isle && (std::fabs(q.pos.x) > hx + 1 || std::fabs(q.pos.z) > hz + 1)) p.flags |= P_FIXED;
    if (p.mass > 3500) p.flags |= P_FIXED;
    pieces[add(std::move(p))].cell = cellAt(q.pos);   // (it is drawn where it was put)
  }
  for (u32 i : loose) {
    const Solid& s = m.solids[i];
    Piece p;
    p.flags = P_GHOST | P_SOLID | P_FIXED;
    p.mat = s.mat; p.stuff = matDefs()[s.mat].stuff;
    p.shape = prismOf({s.x, (s.y0 + s.y1) / 2, s.z}, axisAngle({0, 1, 0}, s.yaw), {s.hx, (s.y1 - s.y0) / 2, s.hz});
    p.mass = p.shape.volume() * 500;
    u32 k = add(std::move(p));
    Col c{};
    c.kind = s.type ? C_CYL : C_BOX; c.flags = s.flags; c.x = s.x; c.z = s.z; c.y0 = s.y0; c.y1 = s.y1; c.hx = s.hx; c.hz = s.hz; c.c = std::cos(s.yaw); c.s = std::sin(s.yaw); c.r = s.type ? s.hx : std::sqrt(s.hx * s.hx + s.hz * s.hz);
    std::vector<Col> one{c};
    ghosts.push_back({k});
    addCols(k, &one);
  }
  // ---- the cars: which of these boxes are whose
  for (auto& c : m.meta["cars"].list()) {
    Car q;
    q.at = {c["x"].f(), c["y"].f(), c["z"].f()}; q.ry = c["ry"].f();
    for (size_t k = 0; k < carKinds.size(); k++) if (carKinds[k].name == c["model"].str()) q.kind = (int)k;
    for (auto& g : ghosts) { vec3 d = rotate(axisAngle({0, 1, 0}, -q.ry), pieces[g[0]].mid - q.at); if (std::fabs(d.x) < 0.3f && std::fabs(d.z) < 2.6f && d.y > 0.1f && d.y < 2) q.solid.push_back(g[0]); }
    cars.push_back(std::move(q));
  }
  panels();
  for (u32 k = 0; k < pieces.size(); k++) {
    place(k);
    if (pieces[k].flags & P_GHOST) continue;
    if (pieces[k].flags & P_PANEL) {
      auto& c = own[pieces[k].part];
      if (pieces[k].flags & P_SOLID) { addCols(k); if (!c.empty()) for (u32 i : pieces[k].cols) cols[i].flags = c[0].flags; }
      continue;
    }
    if (k < own.size() && !own[k].empty()) addCols(k, &own[k]);
    else if (k < m.parts.size() && (pieces[k].flags & P_SOLID)) addCols(k);
  }
  // ---- what touches what
  std::vector<std::vector<Bond>> found(pieces.size());
  int chunks = std::max(1, (int)pieces.size() / 256);
  // (near() keeps marks of its own: here each hand has its own)
  jobs().each(chunks, [&](int c) {
    std::vector<u32> seen(pieces.size(), NOBODY);
    for (size_t k = (size_t)c * pieces.size() / chunks; k < (size_t)(c + 1) * pieces.size() / chunks; k++) {
      const Piece& p = pieces[k];
      if (p.flags & P_GHOST) continue;
      Box3 b = p.box;
      b.grow(0.03f);
      Obb o = obbOf(p.shape);
      squares(b, [&](size_t s) {
        for (u32 j : grid[s].pieces) {
          if (j <= k || seen[j] == k) continue;
          seen[j] = (u32)k;
          const Piece& q = pieces[j];
          if (q.flags & P_GHOST || !q.box.meets(b) || (p.flags & q.flags & P_FIXED)) continue;
          float area;
          vec3 at, n;
          if (sharedPatch(o, obbOf(q.shape), 0.025f, area, at, n) && area > 1.5e-4f) found[k].push_back({(u32)k, j, at, n, area, 0, 0, false});
        }
      });
    }
  });
  size_t nb = 0;
  for (auto& v : found) for (auto& b : v) { bond(b.a, b.b, b.at, b.n, b.area); nb++; }
  // what is only solid, and what is drawn there
  ghostOf.assign(pieces.size(), NOBODY);
  std::vector<u32> list;
  for (u32 g = 0; g < ghosts.size(); g++) {
    Box3 b = pieces[ghosts[g][0]].box;
    near(b, list);
    for (u32 k : list) if (!(pieces[k].flags & (P_GHOST | P_FIXED | P_PROP))) { ghosts[g].push_back(k); if (ghostOf[k] == NOBODY) ghostOf[k] = g; }
  }
  // which of these posts is which tree
  treeOf.assign(pieces.size(), -1); felled.clear();
  for (u32 t = 0; t * 6 + 5 < m.trees.size(); t++) {
    const float x = m.trees[t * 6], z = m.trees[t * 6 + 2];
    Box3 b;
    b.lo = {x - 0.25f, -1e3f, z - 0.25f}; b.hi = {x + 0.25f, 1e3f, z + 0.25f};
    near(b, list);
    for (u32 k : list) if (pieces[k].flags & P_GHOST && treeOf[k] < 0 && !pieces[k].cols.empty() && cols[pieces[k].cols[0]].kind == C_CYL && std::hypot(pieces[k].mid.x - x, pieces[k].mid.z - z) < 0.3f) { treeOf[k] = (i32)t; break; }
  }
  hang();
  support(true);
  makeBelts();
  flood.begin(*this, m.meta["arena"]["tank"]);
  shaken.clear();
  std::fill(cellDirty.begin(), cellDirty.end(), 0);
  changed.clear();
  int hung = 0, fixed = 0, solid = 0;
  int trees = 0;
  for (i32 t : treeOf) trees += t >= 0;
  if (trees) logf("phys: %d trees with a post", trees);
  for (auto& p : pieces) { hung += !!(p.flags & P_HUNG); fixed += !!(p.flags & P_FIXED); solid += !p.cols.empty(); }
  logf("phys: %zu pieces (%d fixed, %d solid, %d hung), %zu bonds, %zu ghosts, %.2f s", pieces.size(), fixed, solid, hung, nb, ghosts.size(), now() - t0);
}
void PhysWorld::reset() {
  pieces.clear(); bonds.clear(); cols.clear(); bodies.clear(); events.clear(); freshBodies.clear(); endedBodies.clear(); laid.clear(); shaken.clear(); ghosts.clear(); ghostOf.clear(); wear.clear(); cars.clear(); felled.clear(); treeOf.clear(); wrecks.clear();
  for (auto& g : grid) { g.cols.clear(); g.pieces.clear(); }
  lying = 0; settleWait = 0;
}
// whatever nothing holds as it was built (a lamp a hand's breadth off its ceiling, a sign) hangs on what is nearest it: it falls when that does
void PhysWorld::hang() {
  for (int round = 0; round < 12; round++) {
    // what has a way down to the ground
    std::vector<u8> held(pieces.size(), 0);
    std::vector<u32> q;
    for (u32 k = 0; k < pieces.size(); k++) if (pieces[k].flags & (P_FIXED | P_GROUND)) { held[k] = 1; q.push_back(k); }
    for (size_t i = 0; i < q.size(); i++) for (u32 b : pieces[q[i]].bonds) { u32 o = bonds[b].a == q[i] ? bonds[b].b : bonds[b].a; if (!held[o]) { held[o] = 1; q.push_back(o); } }
    // each island of the rest: by its nearest neighbour
    int tied = 0, left = 0;
    std::vector<u8> done(pieces.size(), 0);
    std::vector<u32> isle, list;
    for (u32 s = 0; s < pieces.size(); s++) {
      if (held[s] || done[s]) continue;
      left++;
      isle.assign(1, s);
      done[s] = 1;
      for (size_t i = 0; i < isle.size(); i++) for (u32 b : pieces[isle[i]].bonds) { u32 o = bonds[b].a == isle[i] ? bonds[b].b : bonds[b].a; if (!done[o]) { done[o] = 1; isle.push_back(o); } }
      float best = 1e9f;
      u32 a = NOBODY, c = NOBODY;
      vec3 at;
      float reach = round < 3 ? 0.35f : round < 7 ? 1.2f : 3.5f;
      for (u32 k : isle) {
        Box3 bx = pieces[k].box;
        bx.grow(reach);
        near(bx, list);
        Obb oa = obbOf(pieces[k].shape);
        for (u32 o : list) {
          if (!held[o] || pieces[o].flags & (P_GHOST | P_PANE)) continue;
          // (from the middle of the one to the nearest of the other, and back)
          Obb ob = obbOf(pieces[o].shape);
          vec3 p = oa.c;
          for (int it = 0; it < 6; it++) {
            vec3 l = mulT(ob.m, p - ob.c);
            vec3 r = ob.c + ob.m * vec3(clampv(l.x, -ob.h.x, ob.h.x), clampv(l.y, -ob.h.y, ob.h.y), clampv(l.z, -ob.h.z, ob.h.z));
            l = mulT(oa.m, r - oa.c);
            p = oa.c + oa.m * vec3(clampv(l.x, -oa.h.x, oa.h.x), clampv(l.y, -oa.h.y, oa.h.y), clampv(l.z, -oa.h.z, oa.h.z));
            if (it == 5) { float d = dist(p, r); if (d < best) { best = d; a = k; c = o; at = (p + r) * 0.5f; } }
          }
        }
      }
#ifndef _WIN32
      if (std::getenv("FLOATS") && best > 0.02f) {   // (tools: what floats, and how far from what)
        Box3 b;
        for (u32 k : isle) { b.add(pieces[k].box.lo); b.add(pieces[k].box.hi); }
        std::printf("floats %.2f m: %-12s x%-3zu at %6.1f %5.2f %6.1f, %.2f x %.2f x %.2f; nearest %s\n", best, matDefs()[pieces[a == NOBODY ? s : a].mat].name, isle.size(), b.mid().x, b.mid().y, b.mid().z, b.hi.x - b.lo.x, b.hi.y - b.lo.y, b.hi.z - b.lo.z, c == NOBODY ? "-" : matDefs()[pieces[c].mat].name);
      }
#endif
      if (a != NOBODY && best < reach) { bond(a, c, at, normalize(pieces[c].mid - pieces[a].mid), 0.01f); for (u32 k : isle) pieces[k].flags |= P_HUNG; tied++; }
      else if (round == 11) for (u32 k : isle) pieces[k].flags |= P_FIXED;  // (nothing near at all: it stays)
    }
    if (!left) break;
    (void)tied;
  }
}

// ---------------------------------------------------------------- standing on it, walking into it
static bool foot(const Col& c, float x, float z, float r) {
  float dx = x - c.x, dz = z - c.z;
  if (c.kind == C_CYL) return dx * dx + dz * dz <= (c.r + r) * (c.r + r);
  float lx = c.c * dx - c.s * dz, lz = c.s * dx + c.c * dz;
  return std::fabs(lx) <= c.hx + r && std::fabs(lz) <= c.hz + r;
}
// how high (top) or low (foot) a piece that is no plain box is over (x, z), as a body r wide would have it
static bool heightOf(const Prism& s, const Col& c, float x, float z, float r, float& y0, float& y1) {
  if (c.kind == C_SLAB) {
    vec2 q = s.flat({x, s.pos.y, z});
    if (!polyHolds(s.pts, q)) { vec2 n = nearOnPoly(s.pts, q); if (length(n - q) > r) return false; }
    y0 = s.pos.y + s.lo; y1 = s.pos.y + s.hi;
    return true;
  }
  if (c.kind == C_WALL) {
    vec3 p{x, s.pos.y, z};
    float w = s.along(p);
    if (w < s.lo - r || w > s.hi + r) return false;
    bool swap = (s.ax + 1) % 3 == 1;  // (which of its two numbers is up)
    vec2 q = s.flat(p);
    float u = swap ? q.y : q.x;
    std::vector<vec2> a = s.pts;
    vec2 e = swap ? vec2(0, 1) : vec2(1, 0);
    cutPoly(a, e, u + r);
    if (a.size() > 2) cutPoly(a, -e, -(u - r));
    if (a.size() < 3) return false;
    y0 = 1e9f; y1 = -1e9f;
    for (vec2 v : a) { float h = swap ? v.x : v.y; y0 = std::min(y0, s.pos.y + h); y1 = std::max(y1, s.pos.y + h); }
    return true;
  }
  // at a slant: straight down through it, here and a little way round
  y0 = 1e9f; y1 = -1e9f;
  bool any = false;
  for (int k = 0; k < 5; k++) {
    float ox = k == 1 ? r : k == 2 ? -r : 0, oz = k == 3 ? r : k == 4 ? -r : 0, t, out;
    vec3 n;
    if (!rayPrism(s, {x + ox, 500, z + oz}, {0, -1, 0}, 1200, t, n, &out)) continue;
    any = true;
    y1 = std::max(y1, 500 - t); y0 = std::min(y0, 500 - out);
  }
  return any;
}
float PhysWorld::ground(float x, float z, float y, float r, u32* who) const {
  float h = map->groundAt(x, z);
  if (who) *who = NOBODY;
  Box3 b;
  b.lo = {x - r, 0, z - r}; b.hi = {x + r, 0, z + r};
  float lim = y + STEP_UP + 0.02f;
  squares(b, [&](size_t s) {
    for (u32 i : grid[s].cols) {
      const Col& c = cols[i];
      if (c.flags & (COL_NOBLOCK | COL_TREE | COL_HUMANPASS) || c.y1 <= h) continue;
      if (c.kind == C_BOX || c.kind == C_CYL) { if (c.y1 <= lim && foot(c, x, z, r)) { h = c.y1; if (who) *who = c.piece; } continue; }
      if (c.y0 > lim) continue;
      float a, t;
      if (heightOf(pieces[c.piece].shape, c, x, z, r, a, t) && t > h && t <= lim) { h = t; if (who) *who = c.piece; }
    }
  });
  return belts.empty() ? h : beltGround(x, z, lim, h, who);
}
float PhysWorld::ceiling(float x, float z, float from, float r) const {
  float h = 1e9f;
  Box3 b;
  b.lo = {x - r, 0, z - r}; b.hi = {x + r, 0, z + r};
  squares(b, [&](size_t s) {
    for (u32 i : grid[s].cols) {
      const Col& c = cols[i];
      if (c.flags & (COL_NOBLOCK | COL_HUMANPASS)) continue;
      if (c.kind == C_BOX || c.kind == C_CYL) { if (c.y0 >= from && c.y0 < h && foot(c, x, z, r)) h = c.y0; continue; }
      if (c.y1 < from || c.y0 > h) continue;
      float a, t;
      if (heightOf(pieces[c.piece].shape, c, x, z, r * 0.6f, a, t) && a >= from && a < h) h = a;
    }
  });
  return h;
}
static bool pushBox(float cx, float cz, float hx, float hz, float c, float s, float r, float& x, float& z) {
  float dx = x - cx, dz = z - cz, lx = c * dx - s * dz, lz = s * dx + c * dz, px = clampv(lx, -hx, hx), pz = clampv(lz, -hz, hz), ox = lx - px, oz = lz - pz, d2 = ox * ox + oz * oz;
  float nx, nz;
  if (d2 > 1e-10f) {
    if (d2 >= r * r) return false;
    float d = std::sqrt(d2);
    nx = px + ox / d * r; nz = pz + oz / d * r;
  } else {
    float a = hx - std::fabs(lx), b = hz - std::fabs(lz);
    if (a < b) { nx = (lx >= 0 ? 1 : -1) * (hx + r); nz = lz; } else { nx = lx; nz = (lz >= 0 ? 1 : -1) * (hz + r); }
  }
  x = cx + c * nx + s * nz; z = cz - s * nx + c * nz;
  return true;
}
// out of this one: is he in its way, between his knees (lo) and his head (hi)
bool PhysWorld::pushCol(const Col& c, vec3& p, float r, float lo, float hi) const {
  if (c.kind == C_BOX) return pushBox(c.x, c.z, c.hx, c.hz, c.c, c.s, r, p.x, p.z);
  if (c.kind == C_CYL) {
    float dx = p.x - c.x, dz = p.z - c.z, d2 = dx * dx + dz * dz, rr = c.r + r;
    if (d2 >= rr * rr) return false;
    float d = std::sqrt(d2);
    if (d < 1e-5f) { dx = 1; dz = 0; d = 1; }
    p.x = c.x + dx / d * rr; p.z = c.z + dz / d * rr;
    return true;
  }
  const Prism& s = pieces[c.piece].shape;
  if (c.kind == C_SLAB) {
    vec2 q = s.flat(p), n, e = nearOnPoly(s.pts, q, &n);
    float d = length(q - e);
    bool in = polyHolds(s.pts, q);
    if (!in && d >= r) return false;
    vec2 way = in || d < 1e-5f ? n : (q - e) / d, to = e + way * r;
    vec3 w = s.at(to, 0);
    p.x = w.x; p.z = w.z;
    return true;
  }
  if (c.kind == C_WALL) {
    // as wide as it is between his knees and his head
    bool swap = (s.ax + 1) % 3 == 1;
    std::vector<vec2> a = s.pts;
    vec2 e = swap ? vec2(1, 0) : vec2(0, 1);
    cutPoly(a, e, hi - s.pos.y);
    if (a.size() > 2) cutPoly(a, -e, -(lo - s.pos.y));
    if (a.size() < 3) return false;
    float u0 = 1e9f, u1 = -1e9f;
    for (vec2 v : a) { float u = swap ? v.y : v.x; u0 = std::min(u0, u); u1 = std::max(u1, u); }
    int hor = s.ax == 0 ? 2 : 0;
    vec3 l;
    l[hor] = (u0 + u1) * 0.5f; l[s.ax] = (s.lo + s.hi) * 0.5f;
    vec3 m = s.pos + s.m * l;
    return pushBox(m.x, m.z, (u1 - u0) * 0.5f, (s.hi - s.lo) * 0.5f, s.m.c[hor].x, -s.m.c[hor].z, r, p.x, p.z);
  }
  // at a slant: the nearest of it to the line up the middle of him
  Obb o = obbOf(s);
  vec3 a{p.x, clampv(o.c.y, lo, hi), p.z}, q;
  for (int k = 0; k < 4; k++) {
    vec3 l = mulT(o.m, a - o.c);
    q = o.c + o.m * vec3(clampv(l.x, -o.h.x, o.h.x), clampv(l.y, -o.h.y, o.h.y), clampv(l.z, -o.h.z, o.h.z));
    a.y = clampv(q.y, lo, hi);
  }
  vec3 d = a - q;
  float l = length(d);
  if (l >= r) return false;
  vec3 n;
  if (l > 1e-4f) n = d / l; else { n = vec3(p.x - o.c.x, 0, p.z - o.c.z); n = length(n) > 1e-4f ? normalize(n) : vec3(1, 0, 0); }
  float hl = std::sqrt(n.x * n.x + n.z * n.z);
  if (hl <= 0.35f) return false;
  float out = (r - l) / hl;
  p.x += n.x / hl * out; p.z += n.z / hl * out;
  return true;
}
float PhysWorld::topOf(const Col& c, float x, float z, float r) const {
  if (c.kind == C_BOX || c.kind == C_CYL) return c.y1;
  float a, t;
  if (heightOf(pieces[c.piece].shape, c, x, z, r, a, t)) return t;
  // (only its edge: as high as that is there)
  Obb o = obbOf(pieces[c.piece].shape);
  vec3 l = mulT(o.m, vec3(x, o.c.y, z) - o.c), q = o.c + o.m * vec3(clampv(l.x, -o.h.x, o.h.x), clampv(l.y, -o.h.y, o.h.y), clampv(l.z, -o.h.z, o.h.z));
  return q.y + 0.1f;
}
bool PhysWorld::push(vec3& p, float r, float h, u32* who) const {
  bool hit = false;
  Seen& seen = SEEN;
  auto& colSeen = seen.cols;
  for (int turn = 0; turn < 3; turn++) {
    bool moved = false;
    Box3 b;
    b.lo = {p.x - r - 0.1f, 0, p.z - r - 0.1f}; b.hi = {p.x + r + 0.1f, 0, p.z + r + 0.1f};
    float lo = p.y + STEP_UP, hi = p.y + h;
    u32 st = ++seen.st;
    if (colSeen.size() < cols.size()) colSeen.resize(cols.size() + 256, 0);
    squares(b, [&](size_t sq) {
      for (u32 i : grid[sq].cols) {
        if (colSeen[i] == st) continue;
        colSeen[i] = st;
        const Col& c = cols[i];
        if (c.flags & (COL_NOBLOCK | COL_HUMANPASS) || c.y1 <= lo || c.y0 >= hi) continue;
        if (pushCol(c, p, r, lo, hi)) { moved = hit = true; if (who) *who = c.piece; }
      }
    });
    if (!moved) break;
  }
  return hit;
}
bool PhysWorld::push(vec3& p, float r, float h, Way& way) const {
  bool hit = false;
  Seen& seen = SEEN;
  auto& colSeen = seen.cols;
  const vec3 want = p;
  for (int turn = 0; turn < 3; turn++) {
    bool moved = false;
    Box3 b;
    b.lo = {p.x - r - 0.1f, 0, p.z - r - 0.1f}; b.hi = {p.x + r + 0.1f, 0, p.z + r + 0.1f};
    float lo = p.y + STEP_UP, hi = p.y + h;
    u32 st = ++seen.st;
    if (colSeen.size() < cols.size()) colSeen.resize(cols.size() + 256, 0);
    squares(b, [&](size_t sq) {
      for (u32 i : grid[sq].cols) {
        if (colSeen[i] == st) continue;
        colSeen[i] = st;
        const Col& c = cols[i];
        if (c.flags & (COL_NOBLOCK | COL_HUMANPASS) || c.y1 <= lo || c.y0 >= hi) continue;
        const Piece& q = pieces[c.piece];
        bool lies = q.state == LIES, loose = lies || q.flags & P_SHARD;
        if (loose && way.through) continue;
        vec3 was = p;
        if (!pushCol(c, p, r, lo, hi)) continue;
        if (q.flags & P_PANE && !tankGlass(q.mat)) way.pane = c.piece;
        if (loose) {
          // (in it already: it does not keep him)
          vec3 f = way.from ? *way.from : want;
          bool in = way.from && pushCol(c, f, r - 0.04f, lo, hi);
          float t = topOf(c, want.x, want.z, r * 0.8f);
          // (a wall that still stands is one to climb only as far as it is broken down)
          if (lies || t < p.y + 1.35f) way.top = std::max(way.top, t); else way.top = 1e9f;
          if (in) { way.inside = true; p = was; continue; }
          way.loose = true;
        }
        moved = hit = true;
      }
    });
    if (!moved) break;
  }
  return hit;
}

// ---------------------------------------------------------------- lines through it
static bool rayCol(const Col& c, vec3 o, vec3 d, float far, float& t, vec3& n, float& out) {
  float t0 = 0, t1 = far;
  n = {0, 0, 0};
  if (std::fabs(d.y) < 1e-9f) { if (o.y < c.y0 || o.y > c.y1) return false; }
  else {
    float a = (c.y0 - o.y) / d.y, b = (c.y1 - o.y) / d.y, s = -1;
    if (a > b) { std::swap(a, b); s = 1; }
    if (a > t0) { t0 = a; n = {0, s, 0}; }
    t1 = std::min(t1, b);
    if (t0 > t1) return false;
  }
  float rx = o.x - c.x, rz = o.z - c.z;
  if (c.kind == C_CYL) {
    float a = d.x * d.x + d.z * d.z, k = rx * rx + rz * rz - c.r * c.r;
    if (a < 1e-12f) { if (k > 0) return false; }
    else {
      float b = rx * d.x + rz * d.z, q = b * b - a * k;
      if (q < 0) return false;
      q = std::sqrt(q);
      float a0 = (-b - q) / a, a1 = (-b + q) / a;
      if (a0 > t0) { t0 = a0; n = {(rx + d.x * a0) / c.r, 0, (rz + d.z * a0) / c.r}; }
      t1 = std::min(t1, a1);
      if (t0 > t1) return false;
    }
  } else {
    float lo[2] = {c.c * rx - c.s * rz, c.s * rx + c.c * rz}, ld[2] = {c.c * d.x - c.s * d.z, c.s * d.x + c.c * d.z}, h[2] = {c.hx, c.hz};
    for (int k = 0; k < 2; k++) {
      if (std::fabs(ld[k]) < 1e-9f) { if (std::fabs(lo[k]) > h[k]) return false; continue; }
      float a = (-h[k] - lo[k]) / ld[k], b = (h[k] - lo[k]) / ld[k], s = -1;
      if (a > b) { std::swap(a, b); s = 1; }
      if (a > t0) { t0 = a; n = k ? vec3(c.s * s, 0, c.c * s) : vec3(c.c * s, 0, -c.s * s); }
      t1 = std::min(t1, b);
      if (t0 > t1) return false;
    }
  }
  t = t0; out = t1;
  return true;
}
static float rayGround(const MapData& m, vec3 o, vec3 d, float far) {
  if (o.y < m.groundAt(o.x, o.z)) return -1;
  float t = 0, last = 0;
  for (int i = 0; i < 400; i++) {
    vec3 p = o + d * t;
    float h = p.y - m.groundAt(p.x, p.z);
    if (h < 0) {
      float a = last, b = t;
      for (int k = 0; k < 12; k++) { float c = (a + b) / 2; vec3 q = o + d * c; if (q.y < m.groundAt(q.x, q.z)) b = c; else a = c; }
      return (a + b) / 2;
    }
    if (t >= far || (d.y >= 0 && h > 60)) break;
    last = t;
    t = std::min(far, t + clampv(h * 0.6f, 0.4f, 24.0f));  // (the end of it is looked at too: what flies a hand's breadth a step would never find the ground)
  }
  return -1;
}
bool PhysWorld::ray(vec3 o, vec3 d, float far, RayHit& h, u32 skip) const {
  float best = far;
  h = RayHit();
  bool any = false;
  Seen& seen = SEEN;
  auto& colSeen = seen.cols;
  u32 st = ++seen.st;
  if (colSeen.size() < cols.size()) colSeen.resize(cols.size() + 256, 0);
  // square by square along it
  float fx = (o.x - gfrom) / GRID, fz = (o.z - gfrom) / GRID;
  int i = (int)std::floor(fx), j = (int)std::floor(fz), sx = d.x > 0 ? 1 : d.x < 0 ? -1 : 0, sz = d.z > 0 ? 1 : d.z < 0 ? -1 : 0;
  float dx = sx ? GRID / std::fabs(d.x) : 1e30f, dz = sz ? GRID / std::fabs(d.z) : 1e30f, tx = sx > 0 ? (i + 1 - fx) * dx : sx < 0 ? (fx - i) * dx : 1e30f, tz = sz > 0 ? (j + 1 - fz) * dz : sz < 0 ? (fz - j) * dz : 1e30f;
  for (int guard = 0; guard < gn * 3; guard++) {
    if (i >= 0 && j >= 0 && i < gn && j < gn) for (u32 k : grid[(size_t)j * gn + i].cols) {
      if (colSeen[k] == st) continue;
      colSeen[k] = st;
      const Col& c = cols[k];
      if (c.flags & skip) continue;
      float t, out = 0;
      vec3 n;
      if (c.kind == C_BOX || c.kind == C_CYL ? !rayCol(c, o, d, best, t, n, out) : !rayPrism(pieces[c.piece].shape, o, d, best, t, n, &out)) continue;
      if (t < best) { best = t; h.piece = c.piece; h.n = n; h.out = out; any = true; }
    } else if ((sx > 0 && i >= gn) || (sx < 0 && i < 0) || (sz > 0 && j >= gn) || (sz < 0 && j < 0) || (!sx && !sz)) break;
    if (std::min(tx, tz) > best) break;
    if (tx < tz) { i += sx; tx += dx; } else { j += sz; tz += dz; }
  }
  for (int b = 0; b < (int)bodies.size(); b++) {
    const Body& B = bodies[b];
    if (!B.alive) continue;
    vec3 m = B.box.mid(), v = m - o;
    float r = length(B.box.half()), a = dot(v, d);
    if (a < -r || a > best + r || length2(v - d * a) > r * r) continue;
    mat3 R = toMat3(B.q);
    vec3 lo = mulT(R, o - B.x), ld = mulT(R, d);
    for (size_t q = 0; q < B.pieces.size(); q++) {
      if (pieces[B.pieces[q]].flags & P_SKIN) continue;
      float t;
      vec3 n;
      if (rayObb(B.obb[q], lo, ld, best, t, n) && t < best) { best = t; h.piece = B.pieces[q]; h.body = b; h.n = R * n; h.out = t + 0.2f; any = true; }
    }
  }
  bool belt = false;
  if (!belts.empty()) { float t; vec3 n; u32 who; if (beltRay(o, d, best, t, n, who)) { best = t; h.piece = who; h.body = -1; h.n = n; h.out = t + 0.3f; any = belt = true; } }
  float g = rayGround(*map, o, d, best);
  if (g >= 0 && g < best) { best = g; h.piece = NOBODY; h.body = -1; h.ground = true; vec3 p = o + d * g; h.mat = map->groundMatAt(p.x, p.z); h.stuff = matDefs()[h.mat].stuff; h.n = map->groundNormal(p.x, p.z); any = true; }
  if (!any) return false;
  h.t = best;
  if (h.ground) belt = false;
  if (h.piece != NOBODY) { h.stuff = pieces[h.piece].stuff; h.mat = pieces[h.piece].mat; }
  if (belt) h.stuff = Stuff::METAL;
  if (length2(h.n) < 0.5f) h.n = -d;
  return true;
}
bool PhysWorld::clear(vec3 a, vec3 b) const {
  vec3 d = b - a;
  const float l = length(d);
  if (l < 1e-4f) return true;
  d = d / l;
  // (whether, not where: the first thing in the way is enough; the land first, it is the quickest to ask)
  if (map->country() && rayGround(*map, a, d, l) >= 0) return false;
  Seen& seen = SEEN;
  auto& colSeen = seen.cols;
  const u32 st = ++seen.st, skip = COL_NOBULLET | COL_NOBLOCK;
  if (colSeen.size() < cols.size()) colSeen.resize(cols.size() + 256, 0);
  const float fx = (a.x - gfrom) / GRID, fz = (a.z - gfrom) / GRID;
  int i = (int)std::floor(fx), j = (int)std::floor(fz);
  const int sx = d.x > 0 ? 1 : d.x < 0 ? -1 : 0, sz = d.z > 0 ? 1 : d.z < 0 ? -1 : 0;
  const float dx = sx ? GRID / std::fabs(d.x) : 1e30f, dz = sz ? GRID / std::fabs(d.z) : 1e30f;
  float tx = sx > 0 ? (i + 1 - fx) * dx : sx < 0 ? (fx - i) * dx : 1e30f, tz = sz > 0 ? (j + 1 - fz) * dz : sz < 0 ? (fz - j) * dz : 1e30f;
  for (int guard = 0; guard < gn * 3; guard++) {
    if (i >= 0 && j >= 0 && i < gn && j < gn) for (u32 k : grid[(size_t)j * gn + i].cols) {
      if (colSeen[k] == st) continue;
      colSeen[k] = st;
      const Col& c = cols[k];
      if (c.flags & skip) continue;
      float t, out = 0;
      vec3 n;
      if (c.kind == C_BOX || c.kind == C_CYL ? rayCol(c, a, d, l, t, n, out) : rayPrism(pieces[c.piece].shape, a, d, l, t, n, &out)) return false;
    }
    if (std::min(tx, tz) > l) break;
    if (tx < tz) { i += sx; tx += dx; } else { j += sz; tz += dz; }
  }
  for (const Body& B : bodies) {
    if (!B.alive) continue;
    const vec3 m = B.box.mid(), v = m - a;
    const float r = length(B.box.half()), q = dot(v, d);
    if (q < -r || q > l + r || length2(v - d * q) > r * r) continue;
    const mat3 R = toMat3(B.q);
    const vec3 lo = mulT(R, a - B.x), ld = mulT(R, d);
    float t;
    vec3 n;
    for (size_t k = 0; k < B.pieces.size(); k++) if (!(pieces[B.pieces[k]].flags & P_SKIN) && rayObb(B.obb[k], lo, ld, l, t, n)) return false;
  }
  if (!belts.empty()) { float t; vec3 n; u32 who; if (beltRay(a, d, l, t, n, who)) return false; }
  return map->country() || rayGround(*map, a, d, l) < 0;
}
bool PhysWorld::along(vec3 o, vec3 d, float far, u16 what, std::vector<std::pair<float, u32>>& out) const {
  out.clear();
  Seen& seen = SEEN;
  auto& pieceSeen = seen.pieces;
  u32 st = ++seen.st;
  if (pieceSeen.size() < pieces.size()) pieceSeen.resize(pieces.size() + 256, 0);
  float fx = (o.x - gfrom) / GRID, fz = (o.z - gfrom) / GRID;
  int i = (int)std::floor(fx), j = (int)std::floor(fz), sx = d.x > 0 ? 1 : d.x < 0 ? -1 : 0, sz = d.z > 0 ? 1 : d.z < 0 ? -1 : 0;
  float dx = sx ? GRID / std::fabs(d.x) : 1e30f, dz = sz ? GRID / std::fabs(d.z) : 1e30f, tx = sx > 0 ? (i + 1 - fx) * dx : sx < 0 ? (fx - i) * dx : 1e30f, tz = sz > 0 ? (j + 1 - fz) * dz : sz < 0 ? (fz - j) * dz : 1e30f;
  for (int guard = 0; guard < gn * 3; guard++) {
    if (i < 0 || j < 0 || i >= gn || j >= gn) { if ((sx > 0 && i >= gn) || (sx < 0 && i < 0) || (sz > 0 && j >= gn) || (sz < 0 && j < 0) || (!sx && !sz)) break; }
    else for (u32 k : grid[(size_t)j * gn + i].pieces) {
      const Piece& p = pieces[k];
      if (!(p.flags & what) || pieceSeen[k] == st) continue;
      pieceSeen[k] = st;
      if (p.flags & P_OUT && !(p.flags & what & P_PANE)) continue;
      float t;
      vec3 n;
      if (rayPrism(p.shape, o, d, far, t, n)) { out.push_back({t, k}); continue; }
      // (a small lens is hit as well by what goes by it a hand's breadth off)
      if (!(p.flags & P_LAMP) || maxOf(p.box.hi - p.box.lo) > 0.45f) continue;
      vec3 m = p.mid - o;
      t = dot(m, d);
      if (t > 0 && t < far + 0.1f && length2(m - d * t) < 0.0225f) out.push_back({t, k});
    }
    if (std::min(tx, tz) > far) break;
    if (tx < tz) { i += sx; tx += dx; } else { j += sz; tz += dz; }
  }
  std::sort(out.begin(), out.end());
  return !out.empty();
}

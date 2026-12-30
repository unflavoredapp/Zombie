#include "tracer.h"

void Tracer::box(vec3 at, quat rot, vec3 half, u32 ref, float cover) {
  Prim p;
  p.a = at; p.b = half; p.m = toMat3(rot); p.ref = ref; p.kind = 0; p.cover = (u8)std::lround(sat(cover) * 255);
  prims.push_back(p);
}
void Tracer::tri(vec3 a, vec3 b, vec3 c, u32 ref, float cover) {
  Prim p;
  p.a = a; p.b = b - a; p.c = c - a; p.ref = ref; p.kind = 1; p.cover = (u8)std::lround(sat(cover) * 255);
  if (length2(cross(p.b, p.c)) < 1e-14f) return;
  prims.push_back(p);
}
static Box3 boundsOf(const Tracer::Prim& p) {
  Box3 b;
  if (p.kind) { b.add(p.a); b.add(p.a + p.b); b.add(p.a + p.c); b.grow(1e-4f); }
  else { vec3 h = vabs(p.m.c[0]) * p.b.x + vabs(p.m.c[1]) * p.b.y + vabs(p.m.c[2]) * p.b.z; b.lo = p.a - h; b.hi = p.a + h; }
  return b;
}
void Tracer::build() {
  nodes.clear();
  std::vector<Box3> bx(prims.size());
  std::vector<u32> order(prims.size());
  for (u32 i = 0; i < prims.size(); i++) { bx[i] = boundsOf(prims[i]); order[i] = i; }
  nodes.reserve(prims.size() + 2);
  nodes.push_back({});
  if (prims.empty()) { nodes[0] = {{0, 0, 0}, 0, {0, 0, 0}, 0}; return; }
  split(0, 0, (u32)prims.size(), bx, order, 0);
  std::vector<Prim> p(prims.size());
  for (u32 i = 0; i < prims.size(); i++) p[i] = prims[order[i]];
  prims.swap(p);
}
u32 Tracer::split(u32 node, u32 a, u32 b, std::vector<Box3>& bx, std::vector<u32>& order, int depth) {
  Box3 all, mids;
  for (u32 i = a; i < b; i++) { all.add(bx[order[i]]); mids.add(bx[order[i]].mid()); }
  nodes[node].lo = all.lo; nodes[node].hi = all.hi;
  u32 n = b - a;
  auto leaf = [&] { nodes[node].at = a; nodes[node].n = n; return node; };
  if (n <= 2 || depth > 60) return leaf();
  constexpr int B = 16;
  float best = 1e30f;
  int axis = -1, cut = 0;
  auto area = [](const Box3& q) { vec3 d = q.hi - q.lo; return d.x * d.y + d.y * d.z + d.z * d.x; };
  for (int k = 0; k < 3; k++) {
    float w = mids.hi[k] - mids.lo[k];
    if (w < 1e-6f) continue;
    Box3 bb[B];
    u32 cnt[B] = {};
    for (u32 i = a; i < b; i++) { int q = std::min(B - 1, (int)((bx[order[i]].mid()[k] - mids.lo[k]) / w * B)); bb[q].add(bx[order[i]]); cnt[q]++; }
    float right[B];
    Box3 r;
    u32 c = 0;
    for (int q = B - 1; q > 0; q--) { if (cnt[q]) r.add(bb[q]); c += cnt[q]; right[q] = c ? area(r) * c : 0; }
    Box3 l;
    c = 0;
    for (int q = 0; q < B - 1; q++) {
      if (cnt[q]) l.add(bb[q]);
      c += cnt[q];
      if (!c || c == n) continue;
      float cost = area(l) * c + right[q + 1];
      if (cost < best) { best = cost; axis = k; cut = q; }
    }
  }
  if (axis < 0 || (n <= 4 && best >= area(all) * n)) { if (n <= 8) return leaf(); axis = -1; }
  u32 m;
  if (axis >= 0) {
    float w = mids.hi[axis] - mids.lo[axis], lo = mids.lo[axis];
    m = (u32)(std::partition(order.begin() + a, order.begin() + b, [&](u32 i) { return std::min(B - 1, (int)((bx[i].mid()[axis] - lo) / w * B)) <= cut; }) - order.begin());
  } else m = (a + b) / 2;
  if (m == a || m == b) m = (a + b) / 2;
  u32 at = (u32)nodes.size();
  nodes.push_back({}); nodes.push_back({});
  nodes[node].at = at; nodes[node].n = 0;
  split(at, a, m, bx, order, depth + 1);
  split(at + 1, m, b, bx, order, depth + 1);
  return node;
}

static inline float enter(const vec3& lo, const vec3& hi, const vec3& o, const vec3& inv, float far) {
  float x0 = (lo.x - o.x) * inv.x, x1 = (hi.x - o.x) * inv.x, y0 = (lo.y - o.y) * inv.y, y1 = (hi.y - o.y) * inv.y, z0 = (lo.z - o.z) * inv.z, z1 = (hi.z - o.z) * inv.z;
  float a = std::max(std::max(std::min(x0, x1), std::min(y0, y1)), std::max(std::min(z0, z1), 0.0f)), b = std::min(std::min(std::max(x0, x1), std::max(y0, y1)), std::min(std::max(z0, z1), far));
  return a <= b ? a : 1e30f;
}
static inline vec3 invOf(vec3 d) {
  auto k = [](float v) { return 1.0f / (std::fabs(v) < 1e-9f ? (v < 0 ? -1e-9f : 1e-9f) : v); };
  return {k(d.x), k(d.y), k(d.z)};
}
// a ray against a box as it is turned: in and out, and through which face
static inline bool boxHit(const Tracer::Prim& p, vec3 o, vec3 d, float far, float& t, int& face, bool& back) {
  vec3 q = o - p.a, lo = mulT(p.m, q), ld = mulT(p.m, d);
  float t0 = -1e30f, t1 = 1e30f;
  int f0 = 0, f1 = 0;
  for (int k = 0; k < 3; k++) {
    float v = ld[k];
    if (std::fabs(v) < 1e-9f) { if (std::fabs(lo[k]) > p.b[k]) return false; continue; }
    float i = 1 / v, a = (-p.b[k] - lo[k]) * i, b = (p.b[k] - lo[k]) * i;
    int fa = k * 2 + 1, fb = k * 2;
    if (a > b) { std::swap(a, b); std::swap(fa, fb); }
    if (a > t0) { t0 = a; f0 = fa; }
    if (b < t1) { t1 = b; f1 = fb; }
    if (t0 > t1) return false;
  }
  if (t1 < 0) return false;
  if (t0 >= 0) { t = t0; face = f0; back = false; } else { t = t1; face = f1; back = true; }
  return t < far;
}
static inline bool triHit(const Tracer::Prim& p, vec3 o, vec3 d, float far, float& t, float& u, float& v, bool& back) {
  vec3 h = cross(d, p.c);
  float a = dot(p.b, h);
  if (std::fabs(a) < 1e-12f) return false;
  float f = 1 / a;
  vec3 s = o - p.a;
  u = f * dot(s, h);
  if (u < -1e-5f || u > 1.00001f) return false;
  vec3 q = cross(s, p.b);
  v = f * dot(d, q);
  if (v < -1e-5f || u + v > 1.00001f) return false;
  t = f * dot(p.c, q);
  back = a < 0;
  return t > 1e-5f && t < far;
}

bool Tracer::hit(vec3 o, vec3 d, float far, Hit& h, Rng* r) const {
  if (prims.empty()) return false;
  vec3 inv = invOf(d);
  u32 stack[96];
  float dist[96];
  int n = 0;
  h.t = far;
  h.prim = ~0u;
  float e = enter(nodes[0].lo, nodes[0].hi, o, inv, far);
  if (e > 1e29f) return false;
  stack[n] = 0; dist[n++] = e;
  while (n) {
    if (dist[--n] >= h.t) continue;
    u32 k = stack[n];
    while (!nodes[k].n) {
      u32 a = nodes[k].at, b = a + 1;
      float ea = enter(nodes[a].lo, nodes[a].hi, o, inv, h.t), eb = enter(nodes[b].lo, nodes[b].hi, o, inv, h.t);
      if (ea > eb) { std::swap(a, b); std::swap(ea, eb); }
      if (ea > 1e29f) goto next;
      if (eb < 1e29f && n < 95) { stack[n] = b; dist[n++] = eb; }
      k = a;
    }
    for (u32 i = nodes[k].at, z = i + nodes[k].n; i < z; i++) {
      const Prim& p = prims[i];
      float t, u = 0, v = 0;
      int face = -1;
      bool back;
      if (p.kind ? !triHit(p, o, d, h.t, t, u, v, back) : !boxHit(p, o, d, h.t, t, face, back)) continue;
      if (p.cover < 255 && r && (r->next() & 255) >= p.cover) continue;
      h.t = t; h.prim = i; h.face = face; h.back = back; h.s = u; h.r = v;
    }
  next:;
  }
  if (h.prim == ~0u) return false;
  const Prim& p = prims[h.prim];
  if (p.kind) h.n = normalize(cross(p.b, p.c)) * (h.back ? -1.0f : 1.0f);
  else {
    h.n = p.m.c[h.face >> 1] * (h.face & 1 ? -1.0f : 1.0f);
    vec3 l = mulT(p.m, o + d * h.t - p.a);
    static const int UA[6] = {2, 2, 0, 0, 0, 0}, VA[6] = {1, 1, 2, 2, 1, 1};
    static const float US[6] = {-1, 1, 1, 1, 1, -1}, VS[6] = {1, 1, -1, 1, 1, 1};
    h.s = sat(l[UA[h.face]] * US[h.face] / (2 * p.b[UA[h.face]]) + 0.5f);
    h.r = sat(l[VA[h.face]] * VS[h.face] / (2 * p.b[VA[h.face]]) + 0.5f);
  }
  return true;
}
bool Tracer::blocked(vec3 o, vec3 d, float far, Rng* r) const {
  if (prims.empty()) return false;
  vec3 inv = invOf(d);
  u32 stack[96];
  int n = 0;
  stack[n++] = 0;
  while (n) {
    const Node& q = nodes[stack[--n]];
    if (enter(q.lo, q.hi, o, inv, far) > 1e29f) continue;
    if (!q.n) { if (n < 94) { stack[n++] = q.at; stack[n++] = q.at + 1; } continue; }
    for (u32 i = q.at, z = i + q.n; i < z; i++) {
      const Prim& p = prims[i];
      float t, u, v;
      int face;
      bool back;
      if (p.kind ? !triHit(p, o, d, far, t, u, v, back) : !boxHit(p, o, d, far, t, face, back)) continue;
      if (p.cover < 255 && r && (r->next() & 255) >= p.cover) continue;
      return true;
    }
  }
  return false;
}
bool Tracer::inside(vec3 p, float in, u32 not_, u32* who) const {
  if (prims.empty()) return false;
  u32 stack[96];
  int n = 0;
  stack[n++] = 0;
  while (n) {
    const Node& q = nodes[stack[--n]];
    if (p.x < q.lo.x || p.x > q.hi.x || p.y < q.lo.y || p.y > q.hi.y || p.z < q.lo.z || p.z > q.hi.z) continue;
    if (!q.n) { if (n < 94) { stack[n++] = q.at; stack[n++] = q.at + 1; } continue; }
    for (u32 i = q.at, z = i + q.n; i < z; i++) {
      const Prim& b = prims[i];
      if (b.kind || b.cover < 255 || b.ref == not_) continue;
      vec3 l = vabs(mulT(b.m, p - b.a));
      if (l.x <= b.b.x - in && l.y <= b.b.y - in && l.z <= b.b.z - in) { if (who) *who = b.ref; return true; }
    }
  }
  return false;
}

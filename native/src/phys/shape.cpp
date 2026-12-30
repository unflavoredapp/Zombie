#include "shape.h"

float polyArea(const std::vector<vec2>& p) {
  float a = 0;
  for (size_t i = 0, n = p.size(); i < n; i++) a += cross(p[i], p[(i + 1) % n]);
  return a * 0.5f;
}
vec2 polyMid(const std::vector<vec2>& p) {
  float a = 0;
  vec2 c;
  if (p.empty()) return c;
  vec2 o = p[0];
  for (size_t i = 0, n = p.size(); i < n; i++) { vec2 u = p[i] - o, v = p[(i + 1) % n] - o; float k = cross(u, v); a += k; c += (u + v) * k; }
  return std::fabs(a) > 1e-9f ? o + c / (3 * a) : o;
}
bool polyHolds(const std::vector<vec2>& p, vec2 q, float slack) {
  for (size_t i = 0, n = p.size(); i < n; i++) {
    vec2 e = p[(i + 1) % n] - p[i];
    float l = length(e);
    if (l > 1e-7f && cross(e, q - p[i]) < -slack * l) return false;
  }
  return p.size() > 2;
}
void cutPoly(std::vector<vec2>& p, vec2 n, float d) {
  std::vector<vec2> o;
  size_t k = p.size();
  o.reserve(k + 2);
  for (size_t i = 0; i < k; i++) {
    vec2 a = p[i], b = p[(i + 1) % k];
    float da = dot(n, a) - d, db = dot(n, b) - d;
    if (da <= 0) o.push_back(a);
    if ((da < 0 && db > 0) || (da > 0 && db < 0)) o.push_back(a + (b - a) * (da / (da - db)));
  }
  p.swap(o);
}
vec2 nearOnPoly(const std::vector<vec2>& p, vec2 q, vec2* n) {
  float best = 1e30f;
  vec2 at;
  for (size_t i = 0, k = p.size(); i < k; i++) {
    vec2 a = p[i], e = p[(i + 1) % k] - a;
    float l = dot(e, e), t = l > 0 ? clampv(dot(q - a, e) / l, 0.0f, 1.0f) : 0;
    vec2 c = a + e * t;
    float d = dot(q - c, q - c);
    if (d < best) { best = d; at = c; if (n) *n = normalize(vec2(e.y, -e.x)); }
  }
  return at;
}

float Prism::area() const { return polyArea(pts); }
vec2 Prism::mid() const { return polyMid(pts); }
Box3 Prism::bounds() const { Box3 b; for (vec2 p : pts) { b.add(at(p, lo)); b.add(at(p, hi)); } return b; }
bool Prism::holds(vec3 w, float slack) const { float h = along(w); return h >= lo - slack && h <= hi + slack && polyHolds(pts, flat(w), slack); }
Obb obbOf(const Prism& p) {
  vec2 a(1e30f), b(-1e30f);
  for (vec2 q : p.pts) { a = {std::min(a.x, q.x), std::min(a.y, q.y)}; b = {std::max(b.x, q.x), std::max(b.y, q.y)}; }
  Obb o;
  o.m = p.m;
  o.c = p.at((a + b) * 0.5f, (p.lo + p.hi) * 0.5f);
  o.h[p.ax] = (p.hi - p.lo) * 0.5f; o.h[(p.ax + 1) % 3] = (b.x - a.x) * 0.5f; o.h[(p.ax + 2) % 3] = (b.y - a.y) * 0.5f;
  return o;
}
Prism prismOf(vec3 pos, quat rot, vec3 half) {
  Prism p;
  p.pos = pos; p.m = toMat3(rot);
  p.ax = half.x <= half.y && half.x <= half.z ? 0 : half.z <= half.y ? 2 : 1;
  float a = half[(p.ax + 1) % 3], b = half[(p.ax + 2) % 3];
  p.lo = -half[p.ax]; p.hi = half[p.ax];
  p.pts = {{-a, -b}, {a, -b}, {a, b}, {-a, b}};
  return p;
}
bool rayPrism(const Prism& p, vec3 o, vec3 d, float far, float& t, vec3& n, float* out) {
  vec3 lo = mulT(p.m, o - p.pos), ld = mulT(p.m, d);
  float t0 = 0, t1 = far;
  vec3 nn;
  float oh = lo[p.ax], dh = ld[p.ax];
  if (std::fabs(dh) < 1e-9f) { if (oh < p.lo || oh > p.hi) return false; }
  else {
    float a = (p.lo - oh) / dh, b = (p.hi - oh) / dh, s = -1;
    if (a > b) { std::swap(a, b); s = 1; }
    if (a > t0) { t0 = a; nn = {0, 0, 0}; nn[p.ax] = s; }
    t1 = std::min(t1, b);
    if (t0 > t1) return false;
  }
  vec2 q{lo[(p.ax + 1) % 3], lo[(p.ax + 2) % 3]}, e{ld[(p.ax + 1) % 3], ld[(p.ax + 2) % 3]};
  for (size_t i = 0, k = p.pts.size(); i < k; i++) {
    vec2 a = p.pts[i], b = p.pts[(i + 1) % k], w{b.y - a.y, a.x - b.x};
    float off = dot(q - a, w), v = dot(e, w);
    if (std::fabs(v) < 1e-9f) { if (off > 0) return false; continue; }
    float s = -off / v;
    if (v < 0) { if (s > t0) { t0 = s; vec2 u = normalize(w); nn = {0, 0, 0}; nn[(p.ax + 1) % 3] = u.x; nn[(p.ax + 2) % 3] = u.y; } }
    else t1 = std::min(t1, s);
    if (t0 > t1) return false;
  }
  t = t0;
  n = p.m * nn;
  if (out) *out = t1;
  return true;
}
bool rayObb(const Obb& b, vec3 o, vec3 d, float far, float& t, vec3& n) {
  vec3 lo = mulT(b.m, o - b.c), ld = mulT(b.m, d);
  float t0 = 0, t1 = far;
  vec3 nn;
  for (int k = 0; k < 3; k++) {
    if (std::fabs(ld[k]) < 1e-9f) { if (std::fabs(lo[k]) > b.h[k]) return false; continue; }
    float i = 1 / ld[k], a = (-b.h[k] - lo[k]) * i, c = (b.h[k] - lo[k]) * i, s = -1;
    if (a > c) { std::swap(a, c); s = 1; }
    if (a > t0) { t0 = a; nn = {0, 0, 0}; nn[k] = s; }
    t1 = std::min(t1, c);
    if (t0 > t1) return false;
  }
  t = t0;
  n = b.m * nn;
  return true;
}

// ---------------------------------------------------------------- two boxes
struct Side { vec3 c, u, v, n; float hu, hv; int face; };
static Side sideOf(const Obb& b, int k, float s) {
  int u = (k + 1) % 3, v = (k + 2) % 3;
  Side f;
  f.n = b.m.c[k] * s; f.c = b.c + f.n * b.h[k]; f.u = b.m.c[u]; f.v = b.m.c[v]; f.hu = b.h[u]; f.hv = b.h[v]; f.face = k * 2 + (s < 0);
  return f;
}
// which way apart, and how far (less than nothing: into each other)
static bool apart(const Obb& a, const Obb& b, float margin, vec3& axis, float& sep, int& which, bool edges) {
  vec3 d = b.c - a.c;
  float best = -1e30f;
  which = -1;
  float R[3][3], A[3][3];
  for (int i = 0; i < 3; i++) for (int j = 0; j < 3; j++) { R[i][j] = dot(a.m.c[i], b.m.c[j]); A[i][j] = std::fabs(R[i][j]); }
  for (int i = 0; i < 3; i++) {
    float t = dot(d, a.m.c[i]), s = std::fabs(t) - (a.h[i] + b.h.x * A[i][0] + b.h.y * A[i][1] + b.h.z * A[i][2]);
    if (s > margin) return false;
    if (s > best) { best = s; which = i; axis = a.m.c[i] * (t < 0 ? -1.0f : 1.0f); }
  }
  for (int j = 0; j < 3; j++) {
    float t = dot(d, b.m.c[j]), s = std::fabs(t) - (b.h[j] + a.h.x * A[0][j] + a.h.y * A[1][j] + a.h.z * A[2][j]);
    if (s > margin) return false;
    if (s > best + 1e-4f) { best = s; which = 3 + j; axis = b.m.c[j] * (t < 0 ? -1.0f : 1.0f); }
  }
  if (edges) for (int i = 0; i < 3; i++) for (int j = 0; j < 3; j++) {
    vec3 x = cross(a.m.c[i], b.m.c[j]);
    float l = length(x);
    if (l < 1e-3f) continue;
    x = x / l;
    float t = dot(d, x), ra = 0, rb = 0;
    for (int k = 0; k < 3; k++) { ra += a.h[k] * std::fabs(dot(a.m.c[k], x)); rb += b.h[k] * std::fabs(dot(b.m.c[k], x)); }
    float s = std::fabs(t) - ra - rb;
    if (s > margin) return false;
    if (s > best * (best < 0 ? 0.95f : 1.0f) + 0.01f) { best = s; which = 6 + i * 3 + j; axis = x * (t < 0 ? -1.0f : 1.0f); }
  }
  sep = best;
  return true;
}
// the face of `inc` that looks most against n, cut to the sides of `ref`
static int clipFaces(const Side& ref, const Obb& inc, vec3 out[16], u32 id[16]) {
  int k = 0;
  float worst = 0, s = 1;
  for (int i = 0; i < 3; i++) { float q = dot(inc.m.c[i], ref.n); if (std::fabs(q) > std::fabs(worst)) { worst = q; k = i; } }
  s = worst > 0 ? -1.0f : 1.0f;
  Side f = sideOf(inc, k, s);
  vec3 p[16] = {f.c - f.u * f.hu - f.v * f.hv, f.c + f.u * f.hu - f.v * f.hv, f.c + f.u * f.hu + f.v * f.hv, f.c - f.u * f.hu + f.v * f.hv}, q[16];
  u32 pi[16] = {0, 1, 2, 3}, qi[16];
  int n = 4;
  vec3 ax[4] = {ref.u, -ref.u, ref.v, -ref.v};
  float lim[4] = {ref.hu, ref.hu, ref.hv, ref.hv};
  for (int c = 0; c < 4 && n; c++) {
    int m = 0;
    for (int i = 0; i < n; i++) {
      vec3 a = p[i], b = p[(i + 1) % n];
      float da = dot(a - ref.c, ax[c]) - lim[c], db = dot(b - ref.c, ax[c]) - lim[c];
      if (da <= 0 && m < 15) { qi[m] = pi[i]; q[m++] = a; }
      if (((da < 0 && db > 0) || (da > 0 && db < 0)) && m < 15) { qi[m] = 16 + c * 8 + (da < 0 ? pi[i] & 7 : (pi[(i + 1) % n] & 7) + 4); q[m++] = a + (b - a) * (da / (da - db)); }
    }
    n = m;
    for (int i = 0; i < n; i++) { p[i] = q[i]; pi[i] = qi[i]; }
  }
  for (int i = 0; i < n; i++) { out[i] = p[i]; id[i] = pi[i] | (u32)f.face << 8 | (u32)ref.face << 12; }
  return n;
}
bool touch(const Obb& a, const Obb& b, float margin, Contact& c) {
  vec3 n;
  float sep;
  int w;
  c.count = 0;
  if (!apart(a, b, margin, n, sep, w, true)) return false;
  c.n = n;
  if (w >= 6) {  // two edges across each other
    int i = (w - 6) / 3, j = (w - 6) % 3;
    vec3 pa = a.c, pb = b.c;
    for (int k = 0; k < 3; k++) { if (k != i) pa += a.m.c[k] * (dot(a.m.c[k], n) > 0 ? a.h[k] : -a.h[k]); if (k != j) pb += b.m.c[k] * (dot(b.m.c[k], n) < 0 ? b.h[k] : -b.h[k]); }
    vec3 u = a.m.c[i], v = b.m.c[j], r = pa - pb;
    float e = dot(u, v), D = 1 - e * e, s = D > 1e-6f ? (e * dot(v, r) - dot(u, r)) / D : 0, t = D > 1e-6f ? (dot(v, r) - e * dot(u, r)) / D : 0;
    s = clampv(s, -a.h[i], a.h[i]); t = clampv(t, -b.h[j], b.h[j]);
    c.p[0] = {(pa + u * s + pb + v * t) * 0.5f, -sep, (u32)w << 16};
    c.count = 1;
    return true;
  }
  bool flip = w >= 3;
  const Obb &R = flip ? b : a, &I = flip ? a : b;
  vec3 rn = flip ? -n : n;
  int k = w % 3;
  Side ref = sideOf(R, k, dot(R.m.c[k], rn) > 0 ? 1.0f : -1.0f);
  vec3 pt[16];
  u32 id[16];
  int m = clipFaces(ref, I, pt, id);
  struct P { vec3 at; float deep; u32 id; } q[16];
  int cnt = 0;
  for (int i = 0; i < m; i++) { float d = dot(pt[i] - ref.c, ref.n); if (d <= margin) q[cnt++] = {pt[i] - ref.n * (d * 0.5f), -d, id[i] | (flip ? 1u << 20 : 0)}; }
  if (!cnt) return false;
  if (cnt > 4) {  // the four that hold it best: the deepest, the furthest from it, and one to either side
    int s[4];
    s[0] = 0;
    for (int i = 1; i < cnt; i++) if (q[i].deep > q[s[0]].deep) s[0] = i;
    float bd = -1;
    s[1] = s[0];
    for (int i = 0; i < cnt; i++) { float d = length2(q[i].at - q[s[0]].at); if (d > bd) { bd = d; s[1] = i; } }
    vec3 e = q[s[1]].at - q[s[0]].at;
    float hi = 0, lo = 0;
    s[2] = s[3] = -1;
    for (int i = 0; i < cnt; i++) { float x = dot(cross(e, q[i].at - q[s[0]].at), n); if (x > hi) { hi = x; s[2] = i; } if (x < lo) { lo = x; s[3] = i; } }
    int o = 0;
    for (int i : s) if (i >= 0) { bool had = false; for (int j = 0; j < o; j++) had |= c.p[j].id == q[i].id; if (!had) c.p[o++] = {q[i].at, q[i].deep, q[i].id}; }
    c.count = o;
  } else { for (int i = 0; i < cnt; i++) c.p[i] = {q[i].at, q[i].deep, q[i].id}; c.count = cnt; }
  return true;
}
bool sharedPatch(const Obb& a, const Obb& b, float margin, float& area, vec3& mid, vec3& n, std::vector<vec3>* outline) {
  float sep;
  int w;
  if (!apart(a, b, margin, n, sep, w, false)) return false;
  bool flip = w >= 3;
  const Obb &R = flip ? b : a, &I = flip ? a : b;
  vec3 rn = flip ? -n : n;
  int k = w % 3;
  Side ref = sideOf(R, k, dot(R.m.c[k], rn) > 0 ? 1.0f : -1.0f);
  vec3 pt[16];
  u32 id[16];
  int m = clipFaces(ref, I, pt, id);
  // (of one that stands into the other at a slant: only as far as it is in it)
  if (m < 3) { area = 1e-4f; mid = (a.c + b.c) * 0.5f; return m > 0; }
  vec3 o = pt[0], sum, x;
  float tot = 0;
  for (int i = 1; i + 1 < m; i++) { vec3 c = cross(pt[i] - o, pt[i + 1] - o); float g = dot(c, ref.n) * 0.5f; tot += g; sum += (o + pt[i] + pt[i + 1]) * (g / 3); }
  (void)x;
  area = std::fabs(tot);
  mid = area > 1e-7f ? sum / tot : o;
  mid -= ref.n * dot(mid - ref.c, ref.n) * 0.5f;
  if (outline) outline->assign(pt, pt + m);
  if (area < 1e-5f) area = 1e-5f;
  return true;
}

std::vector<Shard> shatter(const std::vector<vec2>& outline, const std::vector<vec2>& sites) {
  std::vector<Shard> out;
  int n = (int)sites.size();
  for (int i = 0; i < n; i++) {
    // (each side carries the number of whoever is over it)
    struct V { vec2 p; int over; };
    std::vector<V> c;
    for (vec2 p : outline) c.push_back({p, -1});
    for (int j = 0; j < n && c.size() > 2; j++) {
      if (j == i) continue;
      vec2 d = sites[j] - sites[i];
      float l = length(d);
      if (l < 1e-6f) { if (j < i) c.clear(); continue; }
      vec2 w = d / l;
      float k = dot(w, (sites[i] + sites[j]) * 0.5f);
      bool any = false;
      for (auto& v : c) any |= dot(w, v.p) > k;
      if (!any) continue;
      std::vector<V> o;
      for (size_t q = 0, m = c.size(); q < m; q++) {
        V a = c[q], b = c[(q + 1) % m];
        float da = dot(w, a.p) - k, db = dot(w, b.p) - k;
        if (da <= 0) o.push_back(a);
        if (da < 0 && db > 0) o.push_back({a.p + (b.p - a.p) * (da / (da - db)), j});   // (out here: from now on along the cut)
        if (da > 0 && db < 0) o.push_back({a.p + (b.p - a.p) * (da / (da - db)), a.over});
      }
      c.swap(o);
    }
    Shard s;
    for (size_t q = 0; q < c.size(); q++) {
      if (length(c[q].p - c[(q + 1) % c.size()].p) < 1e-4f) continue;
      s.pts.push_back(c[q].p); s.beside.push_back(c[q].over);
    }
    if (s.pts.size() < 3 || polyArea(s.pts) < 1e-4f) { s.pts.clear(); s.beside.clear(); }
    out.push_back(std::move(s));
  }
  return out;
}

// A model with less to it, for when it is seen from far off: a corner slides onto its neighbour, again and again, as long as what is seen of it stays within
// `most` metres of what it was. Only the list of triangles is a new one; the corners are the model's own.
#pragma once
#include "../src/world/map.h"
#include <map>
#include <queue>

struct Lesser {
  struct dvec { double x, y, z; };
  struct Quad {
    double a[10] = {}, w = 0;
    void plane(dvec q, double d, double k) { a[0] += k * q.x * q.x; a[1] += k * q.x * q.y; a[2] += k * q.x * q.z; a[3] += k * q.x * d; a[4] += k * q.y * q.y; a[5] += k * q.y * q.z; a[6] += k * q.y * d; a[7] += k * q.z * q.z; a[8] += k * q.z * d; a[9] += k * d * d; w += k; }
    void add(const Quad& o) { for (int i = 0; i < 10; i++) a[i] += o.a[i]; w += o.w; }
    double at(vec3 p) const { const double x = p.x, y = p.y, z = p.z; return std::max(0.0, a[0] * x * x + 2 * a[1] * x * y + 2 * a[2] * x * z + 2 * a[3] * x + a[4] * y * y + 2 * a[5] * y * z + 2 * a[6] * y + a[7] * z * z + 2 * a[8] * z + a[9]); }
  };
  struct T { u32 v[3]; int sub; bool on; };
  std::vector<T> tri;
  std::vector<int> cls;                    // of each corner: which place it is at
  std::vector<vec3> place;
  std::vector<Quad> quad;
  std::vector<std::vector<int>> of;        // the triangles at each place
  std::vector<u32> stamp;

  // out: per sub, its triangles
  void make(const Model& m, float most, std::vector<std::vector<u32>>& out) {
    out.assign(m.subs.size(), {});
    std::map<std::array<int, 3>, int> seen;
    cls.assign(m.pos.size(), -1); place.clear(); tri.clear();
    for (size_t i = 0; i < m.pos.size(); i++) {
      const std::array<int, 3> k = {(int)std::lround(m.pos[i].x * 5000), (int)std::lround(m.pos[i].y * 5000), (int)std::lround(m.pos[i].z * 5000)};
      auto [it, fresh] = seen.emplace(k, (int)place.size());
      if (fresh) place.push_back(m.pos[i]);
      cls[i] = it->second;
    }
    for (size_t s = 0; s < m.subs.size(); s++) for (u32 i = 0; i + 2 < m.subs[s].indices; i += 3) {
      T t{{m.index[m.subs[s].index + i], m.index[m.subs[s].index + i + 1], m.index[m.subs[s].index + i + 2]}, (int)s, true};
      const int a = cls[t.v[0]], b = cls[t.v[1]], c = cls[t.v[2]];
      if (a != b && b != c && a != c) tri.push_back(t);
    }
    // ---- what hangs together: a small thing by itself (a bolt, a handle) is left out altogether
    {
      std::vector<int> up(place.size());
      for (size_t i = 0; i < up.size(); i++) up[i] = (int)i;
      auto root = [&](int k) { while (up[k] != k) k = up[k] = up[up[k]]; return k; };
      for (auto& t : tri) { const int a = root(cls[t.v[0]]); up[root(cls[t.v[1]])] = a; up[root(cls[t.v[2]])] = a; }
      std::map<int, Box3> box;
      for (auto& t : tri) for (u32 v : t.v) box[root(cls[v])].add(place[cls[v]]);
      for (auto& t : tri) {
        const Box3& b = box[root(cls[t.v[0]])];
        float d[3] = {b.hi.x - b.lo.x, b.hi.y - b.lo.y, b.hi.z - b.lo.z};
        std::sort(d, d + 3);
        if (d[2] < 3 * most || (d[1] < 0.6f * most && d[2] < 26 * most)) t.on = false;
      }
    }
    quad.assign(place.size(), {}); of.assign(place.size(), {}); stamp.assign(place.size(), 0);
    std::map<std::pair<int, int>, std::vector<int>> edge;
    for (size_t k = 0; k < tri.size(); k++) if (tri[k].on) {
      const T& t = tri[k];
      const int c[3] = {cls[t.v[0]], cls[t.v[1]], cls[t.v[2]]};
      const vec3 n_ = cross(place[c[1]] - place[c[0]], place[c[2]] - place[c[0]]);
      const double A = length(n_) / 2;
      if (A < 1e-9) { tri[k].on = false; continue; }
      const vec3 n = normalize(n_);
      for (int q : c) quad[q].plane({n.x, n.y, n.z}, -dot(n, place[c[0]]), A), of[q].push_back((int)k);
      for (int i = 0; i < 3; i++) edge[{std::min(c[i], c[(i + 1) % 3]), std::max(c[i], c[(i + 1) % 3])}].push_back((int)k);
    }
    // ---- where it ends, and where it goes from one surface to another: that line is kept where it is
    for (auto& [e, l] : edge) {
      const bool ends = l.size() == 1, turns = l.size() > 1 && tri[l[0]].sub != tri[l[1]].sub;
      if (!ends && !turns) continue;
      const T& t = tri[l[0]];
      const vec3 a = place[e.first], b = place[e.second], n = normalize(cross(place[cls[t.v[1]]] - place[cls[t.v[0]]], place[cls[t.v[2]]] - place[cls[t.v[0]]])), s = normalize(cross(b - a, n));
      const double k = (double)length2(b - a) * (ends ? 1.5 : 0.5);
      for (int q : {e.first, e.second}) quad[q].plane({s.x, s.y, s.z}, -dot(s, a), k);
    }
    struct Go { double cost; int u, v; u32 su, sv; bool operator<(const Go& o) const { return cost > o.cost; } };
    std::priority_queue<Go> todo;
    const double limit = sq((double)most * 0.55);
    auto offer = [&](int u, int v) {
      Quad q = quad[u];
      q.add(quad[v]);
      const double c = q.at(place[v]) / std::max(1e-12, q.w);
      if (c < limit) todo.push({c + 1e-9 * length2(place[u] - place[v]), u, v, stamp[u], stamp[v]});
    };
    auto round = [&](int u) { std::vector<int> l; for (int k : of[u]) if (tri[k].on) for (u32 v : tri[k].v) if (cls[v] != u) l.push_back(cls[v]); std::sort(l.begin(), l.end()); l.erase(std::unique(l.begin(), l.end()), l.end()); return l; };
    for (size_t u = 0; u < place.size(); u++) for (int v : round((int)u)) offer((int)u, v);
    while (!todo.empty()) {
      const Go g = todo.top();
      todo.pop();
      if (stamp[g.u] != g.su || stamp[g.v] != g.sv) continue;
      // which corner there takes the place of each of ours
      std::map<u32, u32> to;
      bool ok = true;
      for (int k : of[g.u]) if (tri[k].on) { int a = -1, b = -1; for (int i = 0; i < 3; i++) { if (cls[tri[k].v[i]] == g.u) a = i; if (cls[tri[k].v[i]] == g.v) b = i; } if (a >= 0 && b >= 0) to[tri[k].v[a]] = tri[k].v[b]; }
      std::vector<std::pair<int, std::array<u32, 3>>> turned;
      for (int k : of[g.u]) {
        T& t = tri[k];
        if (!t.on) continue;
        bool both = false;
        for (u32 v : t.v) both |= cls[v] == g.v;
        if (both) continue;
        std::array<u32, 3> n = {t.v[0], t.v[1], t.v[2]};
        for (u32& v : n) if (cls[v] == g.u) {
          auto it = to.find(v);
          if (it == to.end()) {
            // (any corner there of the same surface that faces much the same way)
            float bs = -2;
            u32 b = ~0u;
            for (int q : of[g.v]) if (tri[q].on && tri[q].sub == t.sub) for (u32 w : tri[q].v) if (cls[w] == g.v) { const float s = dot(m.nrm[w], m.nrm[v]); if (s > bs) bs = s, b = w; }
            if (b == ~0u) { ok = false; break; }
            it = to.emplace(v, b).first;
          }
          v = it->second;
        }
        if (!ok) break;
        const vec3 a0 = place[cls[t.v[0]]], a1 = place[cls[t.v[1]]], a2 = place[cls[t.v[2]]], b0 = place[cls[n[0]]], b1 = place[cls[n[1]]], b2 = place[cls[n[2]]];
        const vec3 p = cross(a1 - a0, a2 - a0), q = cross(b1 - b0, b2 - b0);
        if (length(q) < 1e-7f || dot(normalize(p), normalize(q)) < 0.35f) { ok = false; break; }
        turned.push_back({k, n});
      }
      if (!ok) continue;
      for (int k : of[g.u]) if (tri[k].on) { bool both = false; for (u32 v : tri[k].v) both |= cls[v] == g.v; if (both) tri[k].on = false; }
      for (auto& [k, n] : turned) { for (int i = 0; i < 3; i++) tri[k].v[i] = n[i]; of[g.v].push_back(k); }
      of[g.u].clear();
      quad[g.v].add(quad[g.u]);
      stamp[g.u]++; stamp[g.v]++;
      of[g.v].erase(std::remove_if(of[g.v].begin(), of[g.v].end(), [&](int k) { return !tri[k].on; }), of[g.v].end());
      for (int w : round(g.v)) { stamp[w]++; }
      for (int w : round(g.v)) { offer(g.v, w); offer(w, g.v); for (int x : round(w)) if (x != g.v) offer(w, x), offer(x, w); }
    }
    for (auto& t : tri) if (t.on) for (u32 v : t.v) out[t.sub].push_back(v);
  }
};

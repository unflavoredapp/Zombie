// The weapons, the arms and the soldiers (tools/arms.mjs, bodies.mjs write them down) as the game takes them: corners welded, laid out for their
// painted surfaces, with the dark of their nooks worked out by rays.
//   models <raw dir> <out dir>  ->  arms.bin, bodies.bin, rides.bin        (a third word: only that one)
#include "../src/base/files.h"
#include "../src/base/jobs.h"
#include "../src/engine/meshes.h"
#include "../src/world/tracer.h"
#include <cstdio>
#include <map>
#include <unordered_map>

struct RawV { vec3 p, n, c; float glow; u32 mat; };
struct Raw { std::vector<RawV> v; std::vector<u32> i; };
static Raw readMesh(Reader& r) {
  Raw m;
  u32 nv = r.get<u32>(), ni = r.get<u32>();
  static_assert(sizeof(RawV) == 44);
  r.list(m.v, nv);
  r.list(m.i, ni);
  return m;
}
static float toScr(float c) { c = std::max(0.0f, c); return c <= 0.0031308f ? c * 12.92f : 1.055f * std::pow(c, 1 / 2.4f) - 0.055f; }
struct Dark { const Tracer* t; vec3 at; float reach; };
static u8 darkAt(const Dark& d, vec3 p, vec3 n) {
  if (!d.t) return 255;
  vec3 a, b, o = p + d.at + n * 0.0006f;
  basisOf(n, a, b);
  Rng r((u64)hash64(&p, 12) | 1);
  float open = 0, all = 0;
  const int K = 72;
  for (int k = 0; k < K; k++) {
    float u = (k + r.f()) / K, f = r.f() * TAU, s = std::sqrt(u), z = std::sqrt(1 - u);
    vec3 w = a * (std::cos(f) * s) + b * (std::sin(f) * s) + n * z;
    Hit h;
    float g = 1;
    if (d.t->hit(o, w, d.reach, h)) g = std::pow(h.t / d.reach, 0.8f) * 0.85f;
    open += g; all += 1;
  }
  return (u8)std::lround(sat(open / all) * 255);
}
static MeshBank bank;
static size_t corners = 0;
static int put(const Raw& m, Dark dark, u8 bone = 0) {
  std::vector<SVert> v;
  std::vector<u32> idx;
  std::unordered_map<u64, u32> seen;
  for (size_t t = 0; t + 2 < m.i.size(); t += 3) {
    const RawV* q[3] = {&m.v[m.i[t]], &m.v[m.i[t + 1]], &m.v[m.i[t + 2]]};
    vec3 fn = cross(q[1]->p - q[0]->p, q[2]->p - q[0]->p);
    if (length2(fn) < 1e-16f) continue;
    vec3 an = vabs(fn);
    int ax = an.x >= an.y && an.x >= an.z ? 0 : an.y >= an.z ? 1 : 2;
    for (int k = 0; k < 3; k++) {
      const RawV& r = *q[k];
      SVert s{};
      s.pos = r.p;
      vec3 n = length2(r.n) > 0.01f ? normalize(r.n) : normalize(fn);
      for (int j = 0; j < 3; j++) s.n[j] = (i8)std::lround(clampv(n[j], -1.0f, 1.0f) * 127);
      float size = GUN_SURFACES[GUN_LOOKS[r.mat].surface].size;
      // (the grain of what it is made of runs along the gun)
      vec2 uv = ax == 0 ? vec2(r.p.z, r.p.y) : ax == 1 ? vec2(r.p.z, r.p.x) : vec2(r.p.x, r.p.y);
      s.u = (u16)clampv((int)std::lround((uv.x / size + 32) * 1024), 0, 65535); s.v = (u16)clampv((int)std::lround((uv.y / size + 32) * 1024), 0, 65535);
      s.bone[0] = bone; s.weight[0] = 255;
      for (int j = 0; j < 3; j++) s.col[j] = (u8)std::lround(sat(toScr(r.c[j] * 0.25f)) * 255);  // (up to four times as bright)
      s.col[3] = 255;
      s.mat = (u8)r.mat; s.glow = (u8)std::lround(clampv(r.glow * 12.0f, 0.0f, 255.0f));
      u64 h = hash64(&s, sizeof s);
      auto it = seen.find(h);
      if (it != seen.end()) idx.push_back(it->second);
      else { seen[h] = (u32)v.size(); idx.push_back((u32)v.size()); v.push_back(s); }
    }
  }
  if (dark.t) jobs().each((int)v.size(), [&](int k) { SVert& s = v[k]; s.col[3] = darkAt(dark, s.pos, normalize(vec3(s.n[0], s.n[1], s.n[2]))); }, 64);
  corners += v.size();
  return bank.add(v, idx);
}
static void intoTracer(Tracer& t, const Raw& m, vec3 at) { for (size_t k = 0; k + 2 < m.i.size(); k += 3) { vec3 a = m.v[m.i[k]].p, b = m.v[m.i[k + 1]].p, c = m.v[m.i[k + 2]].p; t.tri(a + at, b - a, c - a, 0); } }

static void arms(const std::string& in, const std::string& out) {
  Bytes f;
  if (!readFile((in + "/arms.raw").c_str(), f)) { std::printf("no arms.raw\n"); return; }
  Reader r(f.data(), f.size());
  if (std::memcmp(r.take(4), "OGAR", 4)) return;
  u32 nj = r.get<u32>();
  std::string json((const char*)r.take(nj), nj);
  bank = {};
  Writer w;
  // ---- what is held
  u32 n = r.get<u32>();
  w.put(n);
  std::map<u32, std::pair<Tracer*, std::map<std::string, vec3>>> whole;
  for (u32 k = 0; k < n; k++) {
    std::string key = r.str();
    u32 id = r.get<u32>(), np = r.get<u32>();
    std::vector<std::string> names;
    std::vector<vec3> base;
    std::vector<Raw> parts;
    for (u32 p = 0; p < np; p++) { names.push_back(r.str()); base.push_back(r.get<vec3>()); parts.push_back(readMesh(r)); }
    auto* t = new Tracer;
    for (u32 p = 0; p < np; p++) if (names[p] != "shell" && names[p] != "round" && names[p] != "case" && names[p] != "loader") intoTracer(*t, parts[p], base[p]);
    t->build();
    w.str(key); w.put(id); w.put(np);
    auto& W = whole[id];
    W.first = t;
    for (u32 p = 0; p < np; p++) { W.second[names[p]] = base[p]; w.str(names[p]); w.put(base[p]); w.put<i32>(put(parts[p], {t, base[p], 0.05f})); }
    u32 nw = r.get<u32>();
    w.put(nw);
    std::vector<Raw> far;
    for (u32 p = 0; p < nw; p++) far.push_back(readMesh(r));
    Tracer t2;
    for (auto& m : far) intoTracer(t2, m, {});
    t2.build();
    for (auto& m : far) w.put<i32>(put(m, {&t2, {}, 0.05f}));
  }
  // ---- the injectors
  n = r.get<u32>();
  w.put(n);
  for (u32 k = 0; k < n; k++) {
    w.str(r.str());
    u32 m = r.get<u32>();
    w.put(m);
    for (u32 p = 0; p < m; p++) {
      vec3 c = r.get<vec3>();
      u8 own = r.get<u8>(), clear = r.get<u8>();
      r.get<u16>();
      Raw g = readMesh(r);
      if (!own) for (auto& v : g.v) { v.c = c; if (clear) v.mat = GM_GLASS; }
      w.put<u8>(clear);
      w.put<i32>(put(g, {}));
    }
  }
  // ---- the arms: upper and fore, right and left; the hand
  for (int k = 0; k < 4; k++) w.put<i32>(put(readMesh(r), {}));
  {
    u32 nv = r.get<u32>(), ni = r.get<u32>();
    std::vector<SVert> v(nv);
    std::vector<u32> i;
    for (auto& s : v) {
      s = {};
      s.pos = r.get<vec3>();
      vec3 q = normalize(r.get<vec3>());
      for (int j = 0; j < 3; j++) s.n[j] = (i8)std::lround(clampv(q[j], -1.0f, 1.0f) * 127);
      float fat = r.get<float>(), along = r.get<float>(), back = r.get<float>(), thumb = r.get<float>();
      for (auto& b : s.bone) b = r.get<u8>();
      float wt[4], sum = 0;
      for (auto& x : wt) sum += x = r.get<float>();
      int left = 255;
      for (int j = 3; j > 0; j--) { s.weight[j] = (u8)std::lround(wt[j] / sum * 255); left -= s.weight[j]; }
      s.weight[0] = (u8)std::max(0, left);
      s.u = (u16)std::lround(sat((along + 1) / 5) * 65535); s.v = (u16)std::lround(sat(back * 0.5f + 0.5f) * 65535);
      s.a = thumb > 0.5f; s.b = (u8)std::lround(sat(fat / 0.005f) * 255);
      s.col[0] = s.col[1] = s.col[2] = 128; s.col[3] = 255; s.mat = GM_SKIN;
    }
    r.list(i, ni);
    w.put<i32>(bank.add(v, i));
  }
  // ---- how it is bent
  n = r.get<u32>();
  w.put(n);
  w.raw(r.take((size_t)n * 25 * 48), (size_t)n * 25 * 48);
  // ---- its moves: kept as they are written but lighter (what does not change over a clip once)
  n = r.get<u32>();
  w.put(n);
  for (u32 k = 0; k < n; k++) {
    i32 item = r.get<i32>();
    std::string name = r.str();
    float secs = r.get<float>();
    u32 nf = r.get<u32>(), np = r.get<u32>();
    u8 sized = r.get<u8>();
    u32 per = 7 + np * (sized ? 11 : 8) + 2 * 11;
    std::vector<float> d;
    r.list(d, (size_t)nf * per);  // (the poses' numbers are whole ones in the same places)
    // every other frame is plenty
    u32 step = nf > 3 ? 2 : 1, keep = nf ? (nf - 1 + step - 1) / step + 1 : 0;
    w.put(item); w.str(name); w.put(secs); w.put(keep); w.put(np); w.put(sized); w.put<u8>(0); w.put<u16>(0);
    for (u32 q = 0; q < keep; q++) w.raw(&d[(size_t)std::min(nf - 1, q * step) * per], per * 4);
  }
  // ---- what goes on them
  n = r.get<u32>();
  w.put(n);
  for (u32 k = 0; k < n; k++) {
    u32 id = r.get<u32>();
    float at[4];
    for (auto& x : at) x = r.get<float>();
    w.put(id);
    for (auto& x : at) w.put(x);
    auto& W = whole[id];
    u32 nc = r.get<u32>();
    w.put(nc);
    for (u32 c = 0; c < nc; c++) { std::string part = r.str(); w.str(part); w.put<i32>(put(readMesh(r), {W.first, W.second[part], 0.05f})); }
    u32 no = r.get<u32>();
    w.put(no);
    for (u32 o = 0; o < no; o++) {
      w.str(r.str()); w.put(r.get<u32>());
      std::string part = r.str();
      w.str(part);
      u32 nm = r.get<u32>();
      w.put(nm);
      std::vector<std::pair<u8, Raw>> ms;
      for (u32 m = 0; m < nm; m++) { u8 kind = r.get<u8>(); ms.push_back({kind, readMesh(r)}); }
      Tracer t;
      for (auto& m : ms) if (m.first == 0) intoTracer(t, m.second, {});
      t.build();
      for (auto& m : ms) { w.put<u8>(m.first); w.put<i32>(put(m.second, m.first ? Dark{} : Dark{&t, {}, 0.02f})); }
    }
  }
  n = r.get<u32>();
  w.put(n);
  for (u32 k = 0; k < n; k++) {
    w.str(r.str()); w.put(r.get<u32>());
    u32 nm = r.get<u32>();
    w.put(nm);
    for (u32 m = 0; m < nm; m++) { u8 kind = r.get<u8>(); w.put(kind); w.put<i32>(put(readMesh(r), {})); }
  }
  if (r.bad || r.p != r.end) std::printf("arms.raw: %s, %zu bytes left\n", r.bad ? "cut short" : "more than expected", (size_t)(r.end - r.p));
  Writer o;
  o.raw("OGA2", 4);
  o.put<u32>((u32)json.size()); o.raw(json.data(), json.size()); o.align(4);
  bank.save(o);
  o.raw(w.b.data(), w.b.size());
  writeFile((out + "/arms.bin").c_str(), o.b.data(), o.b.size());
  std::printf("arms: %zu meshes, %zu corners, %zu triangles, %.1f MB\n", bank.list.size(), bank.v.size(), bank.i.size() / 3, o.b.size() / 1e6);
}
static void bodies(const std::string& in, const std::string& out) {
  Bytes f;
  if (!readFile((in + "/bodies.raw").c_str(), f)) { std::printf("no bodies.raw\n"); return; }
  Reader r(f.data(), f.size());
  if (std::memcmp(r.take(4), "OGBD", 4)) return;
  Writer w;
  u32 nb = r.get<u32>();
  w.put(nb);
  for (u32 k = 0; k < nb; k++) { w.str(r.str()); w.put(r.get<i32>()); w.put(r.get<vec3>()); w.put(r.get<vec3>()); }
  bank = {};
  u32 n = r.get<u32>();
  w.put(n);
  for (u32 k = 0; k < n; k++) {
    u32 nv = r.get<u32>();
    std::vector<SVert> v(nv);
    for (auto& s : v) {
      s = {};
      s.pos = r.get<vec3>();
      vec3 q = normalize(r.get<vec3>());
      for (int j = 0; j < 3; j++) s.n[j] = (i8)std::lround(clampv(q[j], -1.0f, 1.0f) * 127);
      vec2 uv = r.get<vec2>();
      s.u = (u16)std::lround(sat(uv.x) * 65535); s.v = (u16)std::lround(sat(uv.y) * 65535);
      for (auto& b : s.bone) b = r.get<u8>();
      float wt[4];
      int left = 255;
      for (auto& x : wt) x = r.get<float>();
      for (int j = 3; j > 0; j--) { s.weight[j] = (u8)std::lround(wt[j] * 255); left -= s.weight[j]; }
      s.weight[0] = (u8)std::max(0, left);
      s.col[0] = s.col[1] = s.col[2] = 128; s.col[3] = 255; s.mat = 0;
    }
    u32 nl = r.get<u32>();
    w.put(nl);
    for (u32 l = 0; l < nl; l++) {
      std::vector<u32> i;
      r.list(i);
      // (the corners once, each fineness its own list over them)
      if (l == 0) w.put<i32>(bank.add(v, i));
      else {
        SMesh m = bank.list[bank.list.size() - l];
        m.index = (u32)bank.i.size(); m.indices = (u32)i.size();
        bank.i.insert(bank.i.end(), i.begin(), i.end());
        bank.list.push_back(m);
        w.put<i32>((i32)bank.list.size() - 1);
      }
    }
  }
  u32 nc = r.get<u32>();
  w.put(nc);
  for (u32 k = 0; k < nc; k++) {
    w.put(r.get<i32>()); w.str(r.str()); w.put(r.get<float>());
    u32 nf = r.get<u32>();
    w.put(nf);
    size_t per = 40 + (size_t)nb * 8;
    w.raw(r.take(nf * per), nf * per);
  }
  if (r.bad || r.p != r.end) std::printf("bodies.raw: %s\n", r.bad ? "cut short" : "more than expected");
  Writer o;
  o.raw("OGB2", 4);
  bank.save(o);
  o.raw(w.b.data(), w.b.size());
  writeFile((out + "/bodies.bin").c_str(), o.b.data(), o.b.size());
  std::printf("soldiers: %zu corners, %zu triangles in all, %u clips, %.1f MB\n", bank.v.size(), bank.i.size() / 3, nc, o.b.size() / 1e6);
}
// cars and the like (tools/rides.py): each with its own sheet of pictures. In a corner's `mat`: 1 it is on the sheet, 2 painted, 4 glass
static void rides(const std::string& in, const std::string& out) {
  Bytes f;
  if (!readFile((in + "/rides.raw").c_str(), f)) { std::printf("no rides.raw\n"); return; }
  Reader r(f.data(), f.size());
  if (std::memcmp(r.take(4), "OGRD", 4)) return;
  bank = {};
  Writer w;
  u32 n = r.get<u32>();
  w.put(n);
  size_t tris = 0;
  for (u32 k = 0; k < n; k++) {
    w.str(r.str());
    vec3 lo = r.get<vec3>(), hi = r.get<vec3>();
    w.put(lo); w.put(hi);
    u32 lods = r.get<u32>();
    w.put(lods);
    for (u32 l = 0; l < lods; l++) {
      struct V { vec3 p, n; vec2 uv; vec3 c; float kind; };
      std::vector<V> q;
      r.list(q);
      Tracer t;
      for (size_t i = 0; i + 2 < q.size(); i += 3) if (!((int)q[i].kind & 4)) t.tri(q[i].p, q[i + 1].p - q[i].p, q[i + 2].p - q[i].p, 0);
      // (the ground it stands on takes light from it too)
      if (hi.y < 4) { t.tri({-9, 0, -9}, {0, 0, 18}, {18, 0, 0}, 0); t.tri({9, 0, 9}, {0, 0, -18}, {-18, 0, 0}, 0); }
      t.build();
      std::vector<SVert> v;
      std::vector<u32> idx;
      std::unordered_map<u64, u32> seen;
      for (size_t i = 0; i + 2 < q.size(); i += 3) {
        if (length2(cross(q[i + 1].p - q[i].p, q[i + 2].p - q[i].p)) < 1e-14f) continue;
        for (int c = 0; c < 3; c++) {
          const V& e = q[i + c];
          SVert s{};
          s.pos = e.p;
          for (int j = 0; j < 3; j++) { s.n[j] = (i8)std::lround(clampv(e.n[j], -1.0f, 1.0f) * 127); s.col[j] = (u8)std::lround(sat(std::sqrt(e.c[j] * 0.25f)) * 255); }
          s.u = (u16)std::lround(sat(e.uv.x) * 65535); s.v = (u16)std::lround(sat(e.uv.y) * 65535);
          s.weight[0] = 255; s.col[3] = 255; s.mat = (u8)e.kind;
          u64 h = hash64(&s, sizeof s);
          auto it = seen.find(h);
          if (it == seen.end()) { it = seen.emplace(h, (u32)v.size()).first; v.push_back(s); }
          idx.push_back(it->second);
        }
      }
      Dark d{&t, {}, 0.7f};
      jobs().each((int)v.size(), [&](int i) { SVert& s = v[i]; s.col[3] = darkAt(d, s.pos, normalize(vec3(s.n[0], s.n[1], s.n[2]))); }, 64);
      tris += idx.size() / 3;
      w.put<i32>(bank.add(v, idx));
    }
  }
  if (r.bad) std::printf("rides.raw: cut short\n");
  Writer o;
  o.raw("OGRI", 4);
  bank.save(o);
  o.raw(w.b.data(), w.b.size());
  writeFile((out + "/rides.bin").c_str(), o.b.data(), o.b.size());
  std::printf("rides: %u, %zu corners, %zu triangles, %.1f MB\n", n, bank.v.size(), tris, o.b.size() / 1e6);
}
int main(int argc, char** argv) {
  if (argc < 3) return 1;
  std::string only = argc > 3 ? argv[3] : "";
  if (only.empty() || only == "arms") arms(argv[1], argv[2]);
  if (only.empty() || only == "bodies") bodies(argv[1], argv[2]);
  if (only.empty() || only == "rides") rides(argv[1], argv[2]);
}

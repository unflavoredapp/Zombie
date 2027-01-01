// The guns, made here from nothing: their shapes out of code, each with a sheet painted for it dot by dot (tools/make.h, tools/smith.h).
//   g++ -std=c++20 -O2 -march=native -ffast-math -o smith tools/smith.cpp tools/moves.cpp tools/arm.cpp tools/gun_*.cpp src/base/base.cpp src/world/surfaces.cpp -lpthread       (from native/, and run there)
//   smith <raw dir> --make <key> [--fast]      <raw dir>/guns/<key>.mesh, .dots, .tex, .at (for tools/smithview.cpp, and for --pack)
//   smith <raw dir> --arms [--fast]            the same of the arms: ARM.mesh (the arm, its glass; the watch, its glass), .dots, .tex, .at
#include "drill.h"
#include "arm.h"
#include "../src/base/log.h"
#include <filesystem>

Etched etched;
std::vector<HoldDef> holds;
std::vector<Move> moves;
void makeM4(Make& k, GunPlaces& g);
static const GunMaker GUNS[] = {{"M4A1", makeM4, 1024}};

static void readPrints(const std::string& raw) {
  Bytes f;
  if (!readFile((raw + "/gun-print.raw").c_str(), f)) { std::printf("no gun-print.raw: nothing is written on it (tools/smith.mjs)\n"); return; }
  Reader r(f.data(), f.size());
  r.get<u32>();
  for (u32 n = r.get<u32>(); n--;) { const std::string name = r.str(); Print& p = prints[name]; p.w = r.get<float>(); p.h = r.get<float>(); p.nx = (int)r.get<u32>(); p.ny = (int)r.get<u32>(); r.list(p.px, (size_t)p.nx * p.ny * 4); }
}
static void writeSheet(const SheetOf& s, const std::string& to) {
  int mips = 0;
  for (int n = s.N; n >= 4; n /= 2) mips++;
  Writer t;
  t.put<u32>(s.N); t.put<u32>(mips); s.write(t, mips);
  writeFile((to + ".tex").c_str(), t.b.data(), t.b.size());
  Writer q;
  q.put<u32>(s.N);
  for (auto& e : s.px) { const u8 b[12] = {(u8)std::lround(toScr(e.c.x) * 255), (u8)std::lround(toScr(e.c.y) * 255), (u8)std::lround(toScr(e.c.z) * 255), (u8)std::lround(e.rough * 255), (u8)std::lround(sat(e.metal) * 255), (u8)std::lround(sat(e.ao) * 255), (u8)std::lround(sat(e.coat) * 255), (u8)std::lround(sat(e.pat) * 255), (u8)std::lround((e.n.x * 0.5f + 0.5f) * 255), (u8)std::lround((e.n.y * 0.5f + 0.5f) * 255), (u8)std::lround(sat(e.n.z) * 255), 0}; q.raw(b, 12); }
  writeFile((to + ".dots").c_str(), q.b.data(), q.b.size());
}
static int makeArms(const std::string& raw, bool fast) {
  readPrints(raw);
  HandModel hand;
  if (!hand.load()) return 1;
  Make k;
  k.tight = 0.030f;
  ArmPlaces at;
  int watch = 0;
  makeArm(k, at, watch, hand, true);
  SheetOf s;
  s.N = fast ? 1024 : 2048;
  s.layOut(k.parts, "arm");
  const double t0 = now();
  s.paint(k.parts, fast ? 12 : 64, false, 0.45f);
  std::printf("painted in %.0f s\n", now() - t0);
  // (from here on in metres)
  for (auto& p : k.parts) for (auto& v : p.v) v.p = v.p * 0.1f;
  MeshBank bank;
  std::vector<i32> ids;
  for (int g = 0; g < 4; g++) {
    std::vector<Part> some = k.parts;
    for (int q = 0; q < (int)some.size(); q++) if ((q >= watch) != (g >= 2)) some[q].i.clear();
    std::vector<SVert> v; std::vector<u32> i;
    meshOf(some, k.parts, s.N, 0, 0, g & 1 ? PK_GLASS : PK_SOLID, v, i, 0.1f);
    ids.push_back(i.empty() ? -1 : bank.add(v, i));
    std::printf("%s%s: %zu corners, %zu triangles\n", g < 2 ? "arm" : "watch", g & 1 ? " glass" : "", v.size(), i.size() / 3);
  }
  const std::string to = raw + "/guns/ARM";
  Writer w; bank.save(w); w.list(ids);
  writeFile((to + ".mesh").c_str(), w.b.data(), w.b.size());
  writeFile((to + ".at").c_str(), &at, sizeof at);
  writeSheet(s, to);
  return 0;
}

int main(int argc, char** argv) {
  if (argc >= 3 && std::string(argv[2]) == "--arms") { std::filesystem::create_directories(std::string(argv[1]) + "/guns"); return makeArms(argv[1], argc > 3 && std::string(argv[3]) == "--fast"); }
  if (argc < 4) { std::printf("smith <raw dir> --make <key> [--fast] | --arms [--fast]\n"); return 1; }
  const std::string raw = argv[1], dir = raw + "/guns", what = argv[2], key = argv[3];
  bool fast = false;
  for (int i = 4; i < argc; i++) fast |= std::string(argv[i]) == "--fast";
  std::filesystem::create_directories(dir);
  if (what == "--make") {
    const GunMaker* M = nullptr;
    for (auto& g : GUNS) if (key == g.key) M = &g;
    if (!M) { std::printf("no %s\n", key.c_str()); return 1; }
    readPrints(raw);
    Make lod[4];
    GunPlaces at;
    for (int l = 3; l >= 0; l--) { etched = {}; holds.clear(); moves.clear(); lod[l].lod = l; lod[l].tight = 0.030f; at = {}; M->make(lod[l], at); }
    for (int l = 1; l < 4; l++) if (lod[l].parts.size() != lod[0].parts.size()) { std::printf("fineness %d has %zu parts, not %zu\n", l, lod[l].parts.size(), lod[0].parts.size()); return 1; }
    SheetOf s;
    s.N = fast ? M->sheet / 2 : M->sheet;
    s.layOut(lod[0].parts, key.c_str());
    const double t0 = now();
    s.paint(lod[0].parts, fast ? 12 : 64, false, 0.60f);
    std::printf("painted in %.0f s\n", now() - t0);
    // (from here on in metres, told from where the right hand holds it)
    for (auto& m : lod) for (auto& p : m.parts) for (auto& v : p.v) v.p = (v.p - at.grip) * 0.1f;
    MeshBank bank;
    std::vector<i32> ids;
    for (int g = 0; g < 2; g++) for (int l = 0; l < (g ? 2 : 4); l++) {
      std::vector<SVert> v; std::vector<u32> i;
      meshOf(lod[l].parts, lod[0].parts, s.N, 0, l, g ? PK_GLASS : PK_SOLID, v, i, 0.1f);
      ids.push_back(i.empty() ? -1 : bank.add(v, i));
      std::printf("%s %d: %zu corners, %zu triangles\n", g ? "glass" : "solid", l, v.size(), i.size() / 3);
    }
    { const Box3 b = bank.list[ids[0]].box; std::printf("from %.3f %.3f %.3f to %.3f %.3f %.3f\n", b.lo.x, b.lo.y, b.lo.z, b.hi.x, b.hi.y, b.hi.z); }
    Writer w;
    bank.save(w); w.list(ids);
    writeFile((dir + "/" + key + ".mesh").c_str(), w.b.data(), w.b.size());
    // ---- the hands on it
    Writer a;
    a.raw(&at, sizeof at);
    HandModel hand;
    if (!hand.load()) return 1;
    a.put<u32>((u32)holds.size());
    std::map<std::string, Grasp> done;
    std::vector<HoldNow> has;
    for (auto& o : holds) {
      Grasp g;
      g.side = o.side; g.pose = o.pose;
      const vec3 Y = -normalize(o.knuckles); vec3 X = normalize(o.looks) * (float)-o.side; X = normalize(X - Y * dot(X, Y));
      mat3 r; r.c[0] = X; r.c[1] = Y; r.c[2] = cross(X, Y);
      g.q = toQuat(r);
      const vec3 mid = (o.palm - at.grip) * 0.1f;
      g.p = mid - rotate(g.q, vec3(-0.0210f * o.side, -0.0620f, 0.0f));
      if (o.bone == -2) g.p = o.palm;                       // (told from the eye, in metres)
      if (!o.like.empty()) { const HandPose own = o.pose; g = done[o.like]; g.side = o.side; for (int k = 0; k < 4; k++) if (o.wish.want[k + 1] != W_STAY) for (int e = 0; e < 3; e++) g.pose.curl[k][e] = own.curl[k][e] > 0 ? g.pose.curl[k][e] : 0; }
      for (auto& t : o.wish.to) t = (t - at.grip) * 0.1f;
      Fitted f;
      if (!o.free_) {
        std::vector<Tri> t;
        for (auto& p : lod[0].parts) if (p.kind == PK_SOLID && (o.only.empty() || std::find(o.only.begin(), o.only.end(), p.bone) != o.only.end())) for (size_t i = 0; i + 2 < p.i.size(); i += 3) t.push_back({p.v[p.i[i]].p, p.v[p.i[i + 1]].p, p.v[p.i[i + 2]].p, 0});
        Field field;
        const double t1 = now();
        const vec3 c = mid + rotate(g.q, vec3(-0.03f * o.side, -0.02f, 0));
        field.build(t, c - vec3(0.125f), c + vec3(0.125f), 0.0016f);
        const double t2 = now();
        f = closeOn(hand, g, field, o.wish);
        std::printf("%-8s in it: palm %.1f thumb %.1f fingers %.1f %.1f %.1f %.1f mm   (moved %.1f mm; %.1f + %.1f s)\n", o.name.c_str(), -f.digit[0] * 1000, -f.digit[1] * 1000, -f.digit[2] * 1000, -f.digit[3] * 1000, -f.digit[4] * 1000, -f.digit[5] * 1000, dist(g.p, mid - rotate(g.q, vec3(-0.0210f * o.side, -0.0620f, 0.0f))) * 1000, t2 - t1, now() - t2);
      }
      done[o.name] = g;
      has.push_back({o.name, o.side, o.bone, g.p, g.q, o.elbow, (int)has.size()});
      a.str(o.name); a.put<i32>(o.side); a.put<i32>(o.bone); a.put(g.p); a.put(g.q); a.put(o.elbow); a.put(g.pose);
      const auto M = bonesOf(hand, g.pose);
      a.raw(M.data(), sizeof(mat4) * 25);
    }
    // ---- and how it is handled, sixty times a second
    a.put<u32>((u32)moves.size());
    size_t all = 0;
    for (auto& m : moves) {
      const int n = (int)std::lround(m.secs * 60) + 1;
      a.str(m.name); a.put<float>(m.secs); a.put<u32>((u32)m.cue.size());
      for (auto& c : m.cue) { a.put<float>(c.t); a.str(c.what); }
      std::vector<float> d;
      for (int k = 0; k < n; k++) {
        const Frame q = frameOf(m, std::min(m.secs, k / 60.0f), has, at, at.carry, eulerYXZ(at.carryTurn.x * PI / 180, at.carryTurn.y * PI / 180, at.carryTurn.z * PI / 180));
        for (float v : {q.p.x, q.p.y, q.p.z, q.q.x, q.q.y, q.q.z, q.q.w}) d.push_back(v);
        for (int b = 0; b < GB_COUNT; b++) for (float v : {q.on[b] ? 1.0f : 0.0f, q.pp[b].x, q.pp[b].y, q.pp[b].z, q.pq[b].x, q.pq[b].y, q.pq[b].z, q.pq[b].w}) d.push_back(v);
        for (auto& h : q.hand) for (float v : {(float)h.a, (float)h.b, h.mix, h.p.x, h.p.y, h.p.z, h.q.x, h.q.y, h.q.z, h.q.w, h.elbow.x, h.elbow.y, h.elbow.z}) d.push_back(v);
      }
      a.put<u32>((u32)n); a.put<u32>((u32)d.size()); a.raw(d.data(), d.size() * 4);
      all += (size_t)n;
    }
    std::printf("%zu ways it is handled, %zu frames\n", moves.size(), all);
    writeFile((dir + "/" + key + ".at").c_str(), a.b.data(), a.b.size());
    writeSheet(s, dir + "/" + key);
    return 0;
  }
  return 1;
}

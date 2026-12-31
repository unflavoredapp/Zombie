// The vehicles, made here from nothing: their shapes out of code, each with a sheet painted for it dot by dot (tools/make.h), by the numbers the match goes by
// (src/match/crafts.cpp). Each is made by itself and kept; --pack puts them all together for the game.
//   craft <raw dir> --make <id> [--fast]       <raw dir>/craft/<id>.mesh, .tex, .dots (for tools/craftview.cpp)
//   craft <raw dir> --pack <craft.bin> <craft.tex>
// craft.bin: 'OGCR', how many, the meshes, and of each: its name, four finenesses of what is solid of it, two of its glass. craft.tex: 'OGCT' u32 size, mips, sheets; of
// each, of each mip: BC7 colour with roughness, BC5 slope, BC7 how much of it is bare metal, how much light gets there, how much is paint, which of its three
#include "craftkit.h"
#include "../src/base/log.h"
#include <filesystem>

Drawn drawn;
void makeTank(Make& k);
void makeWasp(Make& k);
void makeJeep(Make& k);
void makeBike(Make& k);
void makeJet(Make& k);
static void (*const MAKERS[CRAFT_KINDS])(Make&) = {makeJeep, makeBike, makeTank, makeWasp, makeJet};

int main(int argc, char** argv) {
  if (argc < 4) { std::printf("craft <raw dir> --make <id> [--fast] | --pack <craft.bin> <craft.tex>\n"); return 1; }
  const std::string raw = argv[1], dir = raw + "/craft", what = argv[2];
  bool fast = false;
  for (int i = 4; i < argc; i++) fast |= std::string(argv[i]) == "--fast";
  std::filesystem::create_directories(dir);
  if (what == "--make") {
    int kind = -1;
    for (int k = 0; k < CRAFT_KINDS; k++) if (std::string(CRAFTS[k].id) == argv[3]) kind = k;
    if (kind < 0) { std::printf("no %s\n", argv[3]); return 1; }
    Bytes f;
    if (readFile((raw + "/craft-print.raw").c_str(), f)) {
      Reader r(f.data(), f.size());
      r.get<u32>();
      for (u32 n = r.get<u32>(); n--;) { const std::string name = r.str(); Print& p = prints[name]; p.w = r.get<float>(); p.h = r.get<float>(); p.nx = (int)r.get<u32>(); p.ny = (int)r.get<u32>(); r.list(p.px, (size_t)p.nx * p.ny * 4); }
    } else std::printf("no craft-print.raw: nothing is written on it (tools/craft.mjs)\n");
    Make lod[4];
    for (int l = 0; l < 4; l++) { drawn = {}; lod[l].lod = l; MAKERS[kind](lod[l]); }
    drawn = {}; { Make again; again.lod = 0; MAKERS[kind](again); lod[0] = std::move(again); }
    drawn.sort();
    for (int l = 1; l < 4; l++) if (lod[l].parts.size() != lod[0].parts.size()) { std::printf("fineness %d has %zu parts, not %zu\n", l, lod[l].parts.size(), lod[0].parts.size()); return 1; }
    SheetOf s;
    s.N = fast ? 1024 : 2048;
    s.layOut(lod[0].parts, argv[3]);
    const double t0 = now();
    s.paint(lod[0].parts, fast ? 10 : 56, !CRAFTS[kind].air());
    std::printf("painted in %.0f s\n", now() - t0);
    MeshBank bank;
    std::vector<i32> ids;
    for (int g = 0; g < 2; g++) for (int l = 0; l < (g ? 2 : 4); l++) {
      std::vector<SVert> v; std::vector<u32> i;
      meshOf(lod[l].parts, lod[0].parts, s.N, kind, l, g ? PK_GLASS : PK_SOLID, v, i);
      ids.push_back(i.empty() ? -1 : bank.add(v, i));
      std::printf("%s %d: %zu corners, %zu triangles\n", g ? "glass" : "solid", l, v.size(), i.size() / 3);
    }
    { const Box3 b = bank.list[ids[0]].box; std::printf("from %.2f %.2f %.2f to %.2f %.2f %.2f\n", b.lo.x, b.lo.y, b.lo.z, b.hi.x, b.hi.y, b.hi.z); }
    Writer w;
    bank.save(w); w.list(ids);
    writeFile((dir + "/" + argv[3] + ".mesh").c_str(), w.b.data(), w.b.size());
    int mips = 0;
    for (int n = s.N; n >= 4; n /= 2) mips++;
    Writer t;
    t.put<u32>(s.N); t.put<u32>(mips); s.write(t, mips);
    writeFile((dir + "/" + argv[3] + ".tex").c_str(), t.b.data(), t.b.size());
    Writer q;
    q.put<u32>(s.N);
    for (auto& e : s.px) { const u8 b[12] = {(u8)std::lround(toScr(e.c.x) * 255), (u8)std::lround(toScr(e.c.y) * 255), (u8)std::lround(toScr(e.c.z) * 255), (u8)std::lround(e.rough * 255), (u8)std::lround(sat(e.metal) * 255), (u8)std::lround(sat(e.ao) * 255), (u8)std::lround(sat(e.coat) * 255), (u8)std::lround(sat(e.pat) * 255), (u8)std::lround((e.n.x * 0.5f + 0.5f) * 255), (u8)std::lround((e.n.y * 0.5f + 0.5f) * 255), (u8)std::lround(sat(e.n.z) * 255), 0}; q.raw(b, 12); }
    writeFile((dir + "/" + argv[3] + ".dots").c_str(), q.b.data(), q.b.size());
    return 0;
  }
  if (what == "--pack" && argc >= 5) {
    MeshBank all;
    struct One { std::string id; std::vector<i32> mesh; };
    std::vector<One> l;
    Writer t;
    u32 N = 0, mips = 0;
    std::vector<Bytes> sheets;
    for (int k = 0; k < CRAFT_KINDS; k++) {
      Bytes f, x;
      One o; o.id = CRAFTS[k].id;
      if (!readFile((dir + "/" + o.id + ".mesh").c_str(), f) || !readFile((dir + "/" + o.id + ".tex").c_str(), x)) { std::printf("%s has not been made\n", o.id.c_str()); o.mesh.assign(6, -1); l.push_back(o); sheets.push_back({}); continue; }
      Reader r(f.data(), f.size());
      MeshBank b; b.load(r); r.list(o.mesh);
      const u32 v0 = (u32)all.v.size(), i0 = (u32)all.i.size(), m0 = (u32)all.list.size();
      all.v.insert(all.v.end(), b.v.begin(), b.v.end()); all.i.insert(all.i.end(), b.i.begin(), b.i.end());
      for (auto m : b.list) { m.vert += v0; m.index += i0; all.list.push_back(m); }
      for (auto& m : o.mesh) if (m >= 0) m += (i32)m0;
      l.push_back(o);
      Reader q(x.data(), x.size());
      const u32 n = q.get<u32>(), m = q.get<u32>();
      if (!N) N = n, mips = m;
      if (n != N) { std::printf("%s has a sheet of %u, the others of %u\n", o.id.c_str(), n, N); return 1; }
      sheets.push_back(Bytes(x.begin() + 8, x.end()));
    }
    Writer w;
    w.raw("OGCR", 4); w.put<u32>(CRAFT_KINDS); all.save(w);
    for (auto& o : l) { w.str(o.id); w.list(o.mesh); }
    writeFile(argv[3], w.b.data(), w.b.size());
    size_t each = 0;
    for (u32 m = 0, n = N; m < mips; m++, n /= 2) each += (size_t)n * n * 3;
    t.raw("OGCT", 4); t.put<u32>(N); t.put<u32>(mips); t.put<u32>(CRAFT_KINDS);
    for (auto& s : sheets) { Bytes none; if (s.size() != each) { none.assign(each, 0); t.raw(none.data(), each); } else t.raw(s.data(), each); }
    writeFile(argv[4], t.b.data(), t.b.size());
    std::printf("%s: %.1f MB, %s: %.1f MB\n", argv[3], w.b.size() / 1e6, argv[4], t.b.size() / 1e6);
    return 0;
  }
  return 1;
}

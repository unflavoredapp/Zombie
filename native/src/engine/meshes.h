// Things that move, as they are drawn: every mesh of them in one long list of corners, each with up to four bones it goes with.
#pragma once
#include "../base/files.h"
#include "../base/vec.h"

struct SVert {
  vec3 pos;
  i8 n[4];
  u16 u, v;       // 1/1024 of a tile (a weapon's: from -32 on) or of the whole picture times 65535 (a soldier's)
  u8 bone[4], weight[4];
  u8 col[4];      // its colour (as a screen shows it, halved: up to twice as bright), and how much of the light round it reaches it
  u8 mat, glow, a, b;
};
static_assert(sizeof(SVert) == 36);
struct SMesh { u32 vert = 0, verts = 0, index = 0, indices = 0; Box3 box; };
struct MeshBank {
  std::vector<SVert> v;
  std::vector<u32> i;
  std::vector<SMesh> list;
  void save(Writer& w) const { w.list(v); w.list(i); w.list(list); }
  void load(Reader& r) { r.list(v); r.list(i); r.list(list); }
  int add(const std::vector<SVert>& a, const std::vector<u32>& b) {
    SMesh m;
    m.vert = (u32)v.size(); m.verts = (u32)a.size(); m.index = (u32)i.size(); m.indices = (u32)b.size();
    for (auto& q : a) m.box.add(q.pos);
    v.insert(v.end(), a.begin(), a.end());
    i.insert(i.end(), b.begin(), b.end());
    list.push_back(m);
    return (int)list.size() - 1;
  }
};
// the same with less to it, for far off: corners nearer to one another than that become one of them. Over the same corners: only the list of triangles is new
int lessOf(MeshBank& b, int mesh, float near_);
constexpr int BODY_LESS = 6;     // how many finenesses there are of a soldier, one after the other in their bank
// what a weapon is made of (SVert::mat): its painted surface, how it takes the light
enum GunMat : u8 { GM_WOOD, GM_WALNUT, GM_METAL, GM_STEEL, GM_POLYMER, GM_TAPE, GM_RUST, GM_GLASS, GM_RAG, GM_LEATHER, GM_ASH, GM_BLOOD, GM_SKIN, GM_SLEEVE, GM_GLOVE, GM_PLAIN, GM_COUNT };
struct GunSurface { const char* name; float size; };  // (the painted surface, and how many metres it is across)
extern const GunSurface GUN_SURFACES[];
extern const int GUN_SURFACE_COUNT;
struct GunLook { int surface; float r, g, b, f0, rough, bump; };  // its colour (light it throws back), its shine
extern const GunLook GUN_LOOKS[GM_COUNT];

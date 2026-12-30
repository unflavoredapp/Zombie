#include "meshes.h"
#include <algorithm>
#include <unordered_map>

const GunSurface GUN_SURFACES[] = {{"g_metal", 0.14f}, {"g_steel", 0.16f}, {"g_polymer", 0.07f}, {"g_walnut", 0.42f}, {"g_ash", 0.4f}, {"g_tape", 0.09f}, {"g_rag", 0.09f}, {"g_leather", 0.1f}, {"g_sleeve", 0.16f}, {"g_plain", 0.12f}};
const int GUN_SURFACE_COUNT = (int)(sizeof GUN_SURFACES / sizeof GUN_SURFACES[0]);
const GunLook GUN_LOOKS[GM_COUNT] = {
    /* wood */ {3, 0.27f, 0.112f, 0.045f, 0.040f, 0.54f, 1.0f},
    /* walnut */ {3, 0.155f, 0.066f, 0.031f, 0.040f, 0.50f, 1.0f},
    /* metal */ {0, 0.034f, 0.035f, 0.038f, 0.15f, 0.47f, 1.0f},
    /* steel */ {1, 0.13f, 0.133f, 0.14f, 0.38f, 0.34f, 1.0f},
    /* polymer */ {2, 0.034f, 0.034f, 0.036f, 0.045f, 0.56f, 1.0f},
    /* tape */ {5, 0.30f, 0.30f, 0.31f, 0.04f, 0.72f, 1.0f},
    /* rust */ {0, 0.16f, 0.065f, 0.030f, 0.06f, 0.85f, 1.6f},
    /* glass */ {9, 0.30f, 0.32f, 0.33f, 0.06f, 0.10f, 0.0f},
    /* rag */ {6, 0.48f, 0.42f, 0.32f, 0.03f, 0.92f, 1.2f},
    /* leather */ {7, 0.19f, 0.10f, 0.045f, 0.045f, 0.55f, 1.0f},
    /* ash */ {4, 0.66f, 0.44f, 0.24f, 0.045f, 0.48f, 1.0f},
    /* blood */ {9, 0.20f, 0.012f, 0.010f, 0.05f, 0.35f, 0.5f},
    /* skin */ {9, 0.60f, 0.34f, 0.22f, 0.035f, 0.52f, 0.6f},
    /* sleeve */ {8, 0.42f, 0.42f, 0.42f, 0.03f, 0.88f, 1.0f},
    /* glove */ {7, 0.19f, 0.185f, 0.175f, 0.04f, 0.72f, 0.8f},
    /* plain */ {9, 0.76f, 0.76f, 0.76f, 0.045f, 0.45f, 0.4f},
};

int lessOf(MeshBank& b, int mesh, float near_) {
  if (mesh < 0 || mesh >= (int)b.list.size()) return mesh;
  const SMesh m = b.list[mesh];
  std::unordered_map<u64, u32> of;            // which corner speaks for each little cube, and for each surface in it
  std::vector<u32> is(m.verts);
  for (u32 k = 0; k < m.verts; k++) {
    const SVert& v = b.v[m.vert + k];
    const u64 x = (u64)(i64)std::floor(v.pos.x / near_ + 1000.5f), y = (u64)(i64)std::floor(v.pos.y / near_ + 1000.5f), z = (u64)(i64)std::floor(v.pos.z / near_ + 1000.5f);
    is[k] = of.emplace(x | y << 16 | z << 32 | (u64)v.mat << 48, k).first->second;
  }
  SMesh o = m;
  o.index = (u32)b.i.size();
  std::unordered_map<u64, bool> had;
  for (u32 i = 0; i + 2 < m.indices; i += 3) {
    const u32 a[3] = {is[b.i[m.index + i]], is[b.i[m.index + i + 1]], is[b.i[m.index + i + 2]]};
    const vec3 p = b.v[m.vert + a[0]].pos, q = b.v[m.vert + a[1]].pos, r = b.v[m.vert + a[2]].pos;
    if (a[0] == a[1] || a[1] == a[2] || a[0] == a[2] || length2(cross(q - p, r - p)) < 1e-12f) continue;
    u32 s[3] = {a[0], a[1], a[2]};
    std::sort(s, s + 3);
    if (!had.emplace((u64)s[0] | (u64)s[1] << 21 | (u64)s[2] << 42, true).second) continue;
    for (u32 k : a) b.i.push_back(k);
  }
  o.indices = (u32)b.i.size() - o.index;
  if (!o.indices) return mesh;
  b.list.push_back(o);
  return (int)b.list.size() - 1;
}

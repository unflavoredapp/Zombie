#include "surfaces.h"
#include <unordered_map>

const SurfaceInfo SURFACES[] = {
    {"plaster", 3}, {"plaster_worn", 3}, {"brick", 2.25f}, {"brick_sand", 2.25f}, {"concrete", 3}, {"stone", 1.6f}, {"cobble", 2}, {"dirt", 3}, {"road", 4}, {"asphalt", 3}, {"gravel", 1.6f}, {"grass", 1.8f}, {"sand", 3},
    {"planks", 2}, {"floorboards", 2}, {"wood", 1}, {"woodpaint", 1.2f}, {"clapboard", 2}, {"panel", 2.4f}, {"parquet", 1.6f}, {"rooftile", 2}, {"shingles", 2}, {"tin", 2}, {"metal", 1.5f}, {"steel", 0.8f}, {"rust", 1.5f},
    {"tiles", 2.4f}, {"terrazzo", 2}, {"ceiling", 2.4f}, {"carpet", 1.2f}, {"marble", 2.4f}, {"snow", 4}, {"snow_track", 3}, {"ice", 4}, {"rock", 4}, {"slate", 4}, {"cloth", 0.35f}, {"canvas", 0.5f}, {"burlap", 0.5f}, {"rubber", 0.5f},
    {"cardboard", 0.8f}, {"hay", 0.9f}, {"bark", 1.2f}, {"roadpaint", 2}, {"stripes", 1}, {"camo_wood", 3.2f}, {"camo_sand", 3.2f}, {"camo_grey", 3.2f}, {"broken", 1.2f}, {"splinter", 0.8f}, {"plain", 1}, {"bars", 0.9f}, {"mesh", 0.8f}, {"leaves", 1.2f},
    // (from here on: more.tex)
    {"acoustic", 2.4f}, {"blockwork", 1.6f}, {"wallpaint", 2}, {"porcelain", 2.4f}, {"epoxy", 3}, {"battens", 1.2f}, {"print0", 1}, {"print1", 1}, {"print2", 1}, {"print3", 1}, {"print4", 1}, {"print5", 1}, {"print6", 1}, {"print7", 1}, {"print8", 1}, {"treads", 0.4f},
    {"meadow", 2.6f}, {"woodfloor", 2.4f}, {"stubble", 2.4f},
};
const int SURFACE_COUNT = (int)(sizeof SURFACES / sizeof SURFACES[0]);
int surfaceOf(std::string_view name) {
  static const auto* at = [] {
    auto* m = new std::unordered_map<std::string_view, int>;
    for (int i = 0; i < SURFACE_COUNT; i++) (*m)[SURFACES[i].name] = i;
    return m;
  }();
  auto it = at->find(name);
  return it == at->end() ? surfaceOf("plain") : it->second;
}
float surfaceSize(const char* name) { return SURFACES[surfaceOf(name)].size; }

std::vector<u32> triangulate(const std::vector<vec2>& p) {
  std::vector<u32> out, at;
  int n = (int)p.size();
  if (n < 3) return out;
  float area = 0;
  for (int i = 0; i < n; i++) area += cross(p[i], p[(i + 1) % n]);
  for (int i = 0; i < n; i++) at.push_back(area > 0 ? i : n - 1 - i);
  int guard = n * n + 8;
  while (at.size() > 3 && guard-- > 0) {
    bool cut = false;
    int k = (int)at.size();
    for (int i = 0; i < k; i++) {
      vec2 a = p[at[wrapIndex(i - 1, k)]], b = p[at[i]], c = p[at[(i + 1) % k]];
      if (cross(b - a, c - b) <= 1e-9f) continue;
      bool in = false;
      for (int j = 0; j < k && !in; j++) {
        if (j == i || j == wrapIndex(i - 1, k) || j == (i + 1) % k) continue;
        vec2 q = p[at[j]];
        in = cross(b - a, q - a) > 1e-9f && cross(c - b, q - b) > 1e-9f && cross(a - c, q - c) > 1e-9f;
      }
      if (in) continue;
      out.push_back(at[wrapIndex(i - 1, k)]); out.push_back(at[i]); out.push_back(at[(i + 1) % k]);
      at.erase(at.begin() + i);
      cut = true;
      break;
    }
    if (!cut) break;
  }
  if (at.size() >= 3) for (size_t i = 1; i + 1 < at.size(); i++) { out.push_back(at[0]); out.push_back(at[i]); out.push_back(at[i + 1]); }
  return out;
}

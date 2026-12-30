#include "wild.h"

void Wild::end() { for (u32& id : loops) if (id) sound.stop(id, 0.4f), id = 0; map = nullptr; }
void Wild::begin(const MapData* m) {
  end();
  if (!m || !m->country()) return;
  map = m; quiet = 0; next = 4;
  river.clear();
  // (where it runs: the middle of what is under water in each row of the land)
  for (float z = m->dam + 84; z < m->gridHalf; z += 14) {
    float s = 0, n = 0;
    for (float x = -80; x <= 80; x += 2) if (m->groundAt(x, z) < m->river - 0.4f) s += x, n++;
    if (n > 3) river.push_back({s / n, m->river, z});
  }
}
void Wild::sounds(vec3 ear, float dt, float indoors, bool mute) {
  if (!map) return;
  if (mute) { for (u32& id : loops) if (id) sound.stop(id, 0.3f), id = 0; return; }
  quiet += dt;
  const float out = 1 - 0.75f * indoors;
  // ---- the wind: stronger the higher one is
  const float high = sat((ear.y - 14) / 50);
  if (!loops[0]) { Say_ s; s.vol = 0.01f; s.loop = true; s.echo = 0; loops[0] = sound.here("leaves", s); }
  else sound.level(loops[0], (0.13f + 0.17f * high) * out, 0.94f + 0.08f * high);
  // ---- the river, from where it is nearest
  if (!river.empty()) {
    vec3 at = river[0];
    float bd = 1e9f;
    for (size_t k = 0; k + 1 < river.size(); k++) {
      const vec3 a = river[k], b = river[k + 1];
      const vec3 q = a + (b - a) * clampv(dot(ear - a, b - a) / std::max(1e-3f, length2(b - a)), 0.0f, 1.0f);
      const float d = length2(q - ear);
      if (d < bd) bd = d, at = q;
    }
    // (it is thirty metres wide: from its near side)
    vec3 to = ear - at; to.y = 0;
    const float l = length(to);
    at += l > 0.1f ? to * (std::min(l, 13.0f) / l) : vec3(0.0f);
    if (!loops[1]) { Say_ s; s.vol = 0.01f; s.near = 5; s.far = 75; s.loop = true; s.echo = 0; loops[1] = sound.at("river", at, s); }
    else sound.move(loops[1], at), sound.level(loops[1], 0.55f * (0.4f + 0.6f * out), 1);
    const vec3 foot{river[0].x, map->river + 1, river[0].z - 4};
    if (!loops[2]) { Say_ s; s.vol = 0.01f; s.near = 14; s.far = 190; s.loop = true; s.echo = 0.3f; loops[2] = sound.at("water_rush", foot, s); }
    else sound.level(loops[2], 0.75f * (0.4f + 0.6f * out), 0.8f);
  }
  // ---- birds: one here, one there, and none for a while after a shot
  if ((next -= dt) > 0) return;
  next = rng.f(1.6f, 6.5f);
  if (quiet < 7 || indoors > 0.7f || map->trees.size() < 6) return;
  for (int t = 0; t < 24; t++) {
    const size_t k = (size_t)rng.i(0, (int)(map->trees.size() / 6) - 1) * 6;
    const vec3 p{map->trees[k], map->trees[k + 1] + 6 * map->trees[k + 3], map->trees[k + 2]};
    const float d = dist(p, ear);
    if (d > 85 || d < 9) continue;
    Say_ s; s.vol = rng.f(0.35f, 0.7f); s.near = 7; s.far = 95; s.rate = rng.f(0.94f, 1.06f); s.echo = 0.35f;
    sound.at("bird", p, s);
    break;
  }
}

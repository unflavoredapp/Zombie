#include "storm.h"
#include "../engine/fx.h"

static constexpr double EVERY = 8.5;   // s: from one to the next, on the whole

void Storm::begin(const MapData* m, u32 s) {
  end();
  const Json& w = m->meta["arena"]["storm"];
  on = w.size() > 0;
  seed = s | 1; last = -1; own.clear();
  wind = {w["wind"][0].f(0.1f), w["wind"][1].f(0)};
}
void Storm::end() { for (u32& id : loops) { sound.stop(id, 0.4f); id = 0; } on = false; }
// how much of a storm it is by then: a drizzle and a glow far off when they come in, right overhead a few minutes later, and on its way out again
float Storm::much(double t) const {
  double u = std::fmod(std::max(0.0, t) + (seed % 40), 500.0) / 500.0;
  float up = smooth(0.02f, 0.36f, (float)u), down = smooth(0.64f, 0.97f, (float)u);
  return 0.22f + 0.78f * up * (1 - down);
}
Storm::Strike Storm::strike(int n) const {
  Rng r((u64)seed * 7919 + (u64)n * 104729 + 17);
  Strike s;
  s.t = (n + 0.15 + 0.7 * r.f()) * EVERY; s.way = r.f() * TAU; s.seed = r.next();
  // (the nearer the storm, the more of them right overhead: none at first, half of them when it is worst)
  float u = r.f(), w = much(s.t), over = 0.5f * smooth(0.45f, 1.0f, w), mid = over + 0.12f + 0.38f * w;
  s.far = u < over ? r.f(170, 480) : u < mid ? r.f(700, 1800) : r.f(2000, 5200);
  s.much = r.f(0.7f, 1.15f); s.strokes = r.i(2, 5);
  return s;
}
void Storm::strikeAt(double t, float far, float way) { Strike s; s.t = t; s.far = far; s.way = way; s.strokes = 3; s.seed = 77; own.push_back(s); }
template <class F> void Storm::each(double t, double back, F f) const {
  if (t < 0) return;
  for (int n = std::max(0, (int)((t - back) / EVERY) - 1); n <= (int)(t / EVERY) + 1; n++) { Strike s = strike(n); if (s.t <= t && t - s.t < back) f(s); }
  for (auto& s : own) if (s.t <= t && t - s.t < back) f(s);
}
// a flash is several: each there at once and gone in a twentieth of a second, and a glow in the clouds that takes longer to go
float Storm::glow(const Strike& s, double t) {
  Rng r(s.seed);
  float at = (float)(t - s.t), k = 0;
  for (int i = 0; i < s.strokes; i++) {
    float a = i ? r.f(0.35f, 1.0f) : 0.8f, d = at;
    if (d >= 0) k += a * (std::min(1.0f, d / 0.010f) * std::exp(-d / 0.055f) + 0.13f * std::exp(-d / 0.24f));
    at -= r.f(0.05f, 0.17f);
  }
  return k * s.much;
}
StormNow Storm::at(double t) const {
  StormNow o;
  if (!on) return o;
  o.on = true;
  const float w = much(t);
  o.wind = wind * ((0.55f + 0.85f * w) * (1 + 0.35f * (float)std::sin(t * 0.31) + 0.25f * (float)std::sin(t * 0.83 + 1.7)));
  o.rain = clampv(0.30f + 0.62f * w + 0.08f * (float)std::sin(t * 0.09 + seed % 7) + 0.06f * (float)std::sin(t * 0.37), 0.28f, 1.0f);
  o.sky = vec3(0.115f, 0.108f, 0.120f) * (1.12f - 0.22f * w);
  float most = 0;
  each(t, 1.6, [&](const Strike& s) {
    float g = glow(s, t), near = 1 / (1 + std::pow(s.far / 620, 1.5f));
    if (g < 0.002f) return;
    vec3 c = mix(vec3(0.62f, 0.72f, 1.0f), vec3(0.86f, 0.90f, 1.0f), near);
    o.sky += c * (g * mixf(0.55f, 3.4f, near)); o.flash += g * mixf(0.3f, 1.0f, near);
    if (g * near > most) {
      most = g * near;
      float up = mixf(0.62f, 1.02f, near);
      o.way = normalize(vec3(std::sin(s.way) * std::cos(up), std::sin(up), -std::cos(s.way) * std::cos(up)));
      o.bolt = c * (g * near * 24); o.near = near;
    }
    // (one close by, and the lamps go down for a moment)
    if (s.far < 520) { float d = (float)(t - s.t); if (d < 0.7f) o.house = std::min(o.house, 1 - 0.55f * smooth(0.0f, 0.06f, d) * (1 - smooth(0.10f, 0.7f, d)) * (std::fmod(d * 13 + s.much, 1.0f) < 0.6f ? 1.0f : 0.35f)); }
  });
  return o;
}
// from the clouds to the roofs, breaking off to this side and that
void Storm::draw(double t) {
  if (!on) return;
  each(t, 0.6, [&](const Strike& s) {
    float g = glow(s, t);
    if (g < 0.03f || s.far > 2600) return;
    Rng r(s.seed ^ 0x51f7);
    vec3 d{std::sin(s.way), 0, -std::cos(s.way)}, side = cross(d, vec3(0, 1, 0)), foot = d * s.far, top = foot + side * r.f(-0.35f, 0.35f) * 420.0f + vec3(0, 520, 0);
    std::vector<vec3> l{top, foot};
    float bend = 95;
    for (int k = 0; k < 6; k++) {
      std::vector<vec3> n;
      for (size_t i = 0; i + 1 < l.size(); i++) { n.push_back(l[i]); n.push_back((l[i] + l[i + 1]) * 0.5f + side * r.f(-1, 1) * bend + vec3(0, r.f(-0.3f, 0.3f) * bend, 0)); }
      n.push_back(l.back());
      l = std::move(n);
      bend *= 0.52f;
    }
    const vec3 c{0.78f, 0.86f, 1.0f};
    float w = 0.022f, b = 9 * std::min(1.4f, g);
    for (size_t i = 0; i + 1 < l.size(); i++) { fx.beam(l[i], l[i + 1], c, w * (0.8f + 0.5f * (1 - (float)i / l.size())), b); if (i % 2 == 0) fx.beam(l[i], l[std::min(l.size() - 1, i + 2)], c * 0.45f, w * 7, b * 0.05f); }
    for (int k = 0; k < 6; k++) {
      size_t i = (size_t)r.i(4, (int)l.size() * 3 / 4);
      vec3 p = l[i], v = normalize(side * (r.chance(0.5f) ? 1.0f : -1.0f) * r.f(0.5f, 1.2f) + vec3(0, -r.f(0.4f, 1.0f), 0));
      float len = r.f(9, 20), a = 0.6f;
      for (int j = 0, n = r.i(4, 9); j < n; j++) { vec3 q = p + v * len + side * r.f(-0.5f, 0.5f) * len; fx.beam(p, q, c, w * a, b * a * 0.8f); p = q; a *= 0.82f; }
    }
  });
}
void Storm::sounds(double t, vec3 ear, float open, float under, bool mute) {
  if (!on) return;
  if (mute) { for (u32& id : loops) { sound.stop(id, 0.3f); id = 0; } last = t; return; }
  static const char* const LOOPS[3] = {"rain_air", "rain_roof", "storm_wind"};
  float want[3] = {0.05f + 0.55f * open, 0.30f * under + 0.08f, 0.10f + 0.22f * open};
  StormNow n = at(t);
  for (int k = 0; k < 3; k++) {
    if (!loops[k]) { Say_ s; s.vol = 0.01f; s.loop = true; s.echo = 0; loops[k] = sound.here(LOOPS[k], s); }
    else sound.level(loops[k], want[k] * (k < 2 ? 0.55f + 0.5f * n.rain : 1.0f), 1);
  }
  // thunder: as long after the flash as it is far off, and the nearer the sharper
  if (last >= 0 && t > last && t - last < 0.6) each(t, 0.7, [&](const Strike& s) {
    if (s.t <= last) return;
    (void)ear;
    float late = s.far / 343, l = 1 / (1 + std::pow(s.far / 900, 1.1f));
    Say_ q;
    q.delay = late; q.dull = 0.25f * (1 - open); q.pan = 0.35f * std::sin(s.way); q.echo = 0.8f;
    q.vol = mixf(0.28f, 1.15f, l); q.rate = mixf(0.86f, 1.02f, l) * (0.97f + 0.06f * s.much);
    sound.here(s.far < 620 ? "thunder_near" : s.far < 2000 ? "thunder" : "thunder_far", q);
    if (s.far < 620) { q.vol = 0.8f; q.delay = late + 0.35f; q.rate = 0.9f; sound.here("thunder", q); }
  });
  last = t;
}

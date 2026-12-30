#include "sky.h"

// (kilometres, and light in the units of the game: the sun over the air gives 20)
static const float R0 = 6360, RT = 6460;
static const vec3 RAY{5.8e-3f, 13.5e-3f, 33.1e-3f};
static const vec3 OZONE{0.65e-3f, 1.88e-3f, 0.085e-3f};
static const float MIE = 3.4e-3f, SUN = 20;

static float reach(vec3 o, vec3 d, float r) {
  float b = dot(o, d), c = dot(o, o) - r * r, q = b * b - c;
  return q < 0 ? -1 : -b + std::sqrt(q);
}
static vec3 fade(vec3 od, float m, float oz, float haze) {
  vec3 t = RAY * od.x + vec3(MIE * 1.1f * haze) * m + OZONE * oz;
  return {std::exp(-t.x), std::exp(-t.y), std::exp(-t.z)};
}
// what is left of the sun's light at p, through the air towards it
vec3 Sky::through(vec3 p, vec3 d) const {
  float far = reach(p, d, RT), g = dot(p, d), q = dot(p, p) - g * g;
  if (g < 0 && q < R0 * R0) return {0, 0, 0};
  constexpr int N = 10;
  float ray = 0, mie = 0, oz = 0, at = 0;
  for (int i = 0; i < N; i++) {
    float e = (i + 1.0f) / N, t1 = far * e * e, dt = t1 - at, h = length(p + d * (at + dt * 0.5f)) - R0;
    ray += std::exp(-h / 8) * dt; mie += std::exp(-h / 1.2f) * dt; oz += std::max(0.0f, 1 - std::fabs(h - 25) / 15) * dt;
    at = t1;
  }
  return fade(vec3(ray), mie, oz, def.haze);
}
Sky::Sky(const SkyDef& d) : def(d) {
  def.sun = normalize(def.sun);
  sun_ = through({0, R0 + 0.05f, 0}, def.sun) * (SUN * def.power);
}
vec3 Sky::air(vec3 dir) const {
  vec3 o{0, R0 + 0.05f, 0}, d = normalize(vec3(dir.x, std::max(dir.y, 0.004f), dir.z));
  float far = reach(o, d, RT), mu = dot(d, def.sun), pr = 3 / (16 * PI) * (1 + mu * mu), g = 0.8f, gg = g * g;
  float pm = 3 / (8 * PI) * ((1 - gg) * (1 + mu * mu)) / ((2 + gg) * std::pow(1 + gg - 2 * g * mu, 1.5f));
  constexpr int N = 28;
  float ray = 0, mie = 0, oz = 0, at = 0;
  vec3 sum{0, 0, 0};
  for (int i = 0; i < N; i++) {
    float e = (i + 1.0f) / N, t1 = far * e * e, dt = t1 - at;
    vec3 p = o + d * (at + dt * 0.5f);
    float h = length(p) - R0, r = std::exp(-h / 8) * dt, m = std::exp(-h / 1.2f) * dt;
    ray += r * 0.5f; mie += m * 0.5f; oz += std::max(0.0f, 1 - std::fabs(h - 25) / 15) * dt;
    vec3 T = fade(vec3(ray), mie, oz, def.haze), S = through(p, def.sun);
    vec3 single = S * (RAY * r * pr + vec3(MIE * def.haze * m * pm));
    // (what has been turned about more than once comes from everywhere)
    vec3 multi = (S * 0.6f + vec3(0.03f, 0.03f, 0.04f) * std::max(0.0f, def.sun.y + 0.1f)) * (RAY * vec3(1, 0.9f, 0.86f) * r + vec3(MIE * def.haze * m)) * (0.42f / (4 * PI));
    sum += T * (single + multi);
    ray += r * 0.5f; mie += m * 0.5f;
    at = t1;
  }
  return sum * (SUN * 1.75f * def.power) + def.night * (0.6f + 0.4f * (1 - sat(d.y)));
}

// ---------------------------------------------------------------- clouds
static float h3(int x, int y, int z, u32 s) {
  u32 h = (u32)x * 374761393u + (u32)y * 668265263u + (u32)z * 2147483647u + s * 2246822519u;
  h = (h ^ (h >> 13)) * 1274126177u;
  h ^= h >> 16;
  return (h & 0xffffff) / 16777215.0f;
}
static float noise3(vec3 p, u32 s) {
  int x = (int)std::floor(p.x), y = (int)std::floor(p.y), z = (int)std::floor(p.z);
  float a = p.x - x, b = p.y - y, c = p.z - z;
  a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b); c = c * c * (3 - 2 * c);
  auto l = [&](int j, int k) { return mixf(h3(x, y + j, z + k, s), h3(x + 1, y + j, z + k, s), a); };
  return mixf(mixf(l(0, 0), l(1, 0), b), mixf(l(0, 1), l(1, 1), b), c);
}
static const float LOW = 1.5f, HIGH = 2.6f;  // km
float Sky::cloudAt(vec3 p, bool fine) const {
  float h = (p.y - LOW) / (HIGH - LOW);
  if (h < 0 || h > 1) return 0;
  float big = noise3(p * 0.22f, def.seed + 7), n = 0, a = 0.5f, w = 0;
  vec3 q = p * vec3(0.7f, 1.1f, 0.7f);
  for (int o = 0; o < (fine ? 5 : 3); o++) { n += noise3(q, def.seed + o) * a; w += a; a *= 0.52f; q = q * 2.13f + vec3(1.7f, 9.2f, 3.1f); }
  float shape = std::min(1.0f, h * 6) * smooth(1.0f, 0.35f + 0.4f * big, h);
  float edge = 1 - def.clouds * (0.72f + 0.56f * big);
  return sat((n / w * 0.92f + 0.04f - edge * 0.86f) * 5.5f) * shape;
}
vec3 Sky::look(vec3 dir) const {
  vec3 bg = air(dir);
  if (def.clouds <= 0.01f || dir.y < 0.012f) return bg;
  vec3 d = normalize(dir), o{0, R0, 0};
  float t0 = reach(o, d, R0 + LOW), t1 = reach(o, d, R0 + HIGH);
  if (t0 > 60) return bg;
  t1 = std::min(t1, t0 + 9);
  constexpr int N = 40;
  float dt = (t1 - t0) / N, T = 1, seen = 0, wsum = 0;
  vec3 sum{0, 0, 0};
  float mu = dot(d, def.sun), g = 0.55f, hg = (1 - g * g) / std::pow(1 + g * g - 2 * g * mu, 1.5f) * 0.5f + 0.42f;
  vec3 skyUp = air(normalize(vec3(def.sun.z, 1.2f, -def.sun.x))) * PI, S = sun_;
  auto at = [&](float t) { vec3 p = o + d * t; float h = length(p) - R0; return vec3(p.x, h, p.z); };
  for (int i = 0; i < N && T > 0.02f; i++) {
    float t = t0 + (i + 0.5f) * dt;
    vec3 p = at(t);
    float c = cloudAt(p, true);
    if (c <= 0) continue;
    float od = 0, st = 0.09f;
    vec3 q = p;
    for (int k = 0; k < 5; k++) { q += def.sun * st; od += cloudAt(q, false) * st; st *= 1.7f; }
    float ext = 9 * c, powder = 1 - std::exp(-od * 14 - 0.35f), beer = std::exp(-od * 9) * 0.85f + std::exp(-od * 2.2f) * 0.15f;
    float h = sat((p.y - LOW) / (HIGH - LOW));
    vec3 lit = S * (beer * powder * hg * 0.34f) + skyUp * (0.16f + 0.2f * h) * (1 - 0.55f * def.cloudDark);
    lit = lit * (1 - 0.62f * def.cloudDark * (1 - h));
    float a = 1 - std::exp(-ext * dt);
    sum += lit * (T * a);
    seen += t * T * a; wsum += T * a;
    T *= 1 - a;
  }
  if (wsum <= 0) return bg;
  // (far off they go into the haze)
  float f = std::exp(-(seen / wsum) * 0.045f * def.haze);
  vec3 cloud = sum / std::max(1e-4f, 1 - T);
  return bg * T + mix(bg, cloud, f) * (1 - T);
}

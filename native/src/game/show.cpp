#include "show.h"
#include "bits.h"
#include "../engine/fx.h"
#include "../match/match.h"

static constexpr float BEAT = 0.5f;             // s (tools/sounds.py: show_music)

void Show::begin(const MapData* m) {
  end();
  map = m;
  heads.clear(); speakers.clear(); pots.clear(); hall = house = {}; mid = {};
  const Json& A = m->meta["arena"];
  const float y = A["level"].f(0);
  for (auto& q : A["heads"].list()) { heads.push_back({{q[0].f(), y + q[1].f(), q[2].f()}}); mid += heads.back().at; }
  for (auto& q : A["speakers"].list()) speakers.push_back({q[0].f(), y + q[1].f(), q[2].f()});
  for (auto& q : A["pots"].list()) pots.push_back({q[0].f(), y + q[1].f(), q[2].f()});
  if (!heads.empty()) { mid = mid / (float)heads.size(); mid.y = y + 1.0f; }
  for (auto& r : A["rooms"].list()) {
    if (std::fabs(r[0].f()) > 45 || std::fabs(r[1].f()) > 45 || std::fabs(r[2].f()) > 45 || std::fabs(r[3].f()) > 45) continue;
    Box3 b;
    b.add({r[0].f(), y + r[4].f() - 0.5f, r[1].f()}); b.add({r[2].f(), y + r[5].f() + 1.4f, r[3].f()});
    house.add(b);
    if (!heads.empty() && hall.empty() && b.holds(heads[0].at)) hall = b;
  }
  if (heads.empty()) return;
  // a fork that turns under its foot, a head that tilts in that
  fork = head = {};
  const int dark = matOf("hall_dark"), steel = matOf("hall_steel"), lens = matOf("hall_edge");
  bits::block(fork, {-0.17f, -0.07f, -0.07f}, {0.17f, 0, 0.07f}, dark); for (float s : {-1.0f, 1.0f}) bits::block(fork, {s * 0.155f - 0.02f, -0.34f, -0.05f}, {s * 0.155f + 0.02f, -0.05f, 0.05f}, dark);
  bits::drum(head, {0, 0, 0}, -0.17f, 0.10f, 0.11f, 0.13f, dark, -1); bits::drum(head, {0, 0, 0}, 0.10f, 0.20f, 0.13f, 0.115f, dark, -1); bits::drum(head, {0, 0, 0}, 0.196f, 0.204f, 0.10f, 0.10f, lens, lens); bits::drum(head, {0, 0, 0}, 0.085f, 0.115f, 0.137f, 0.137f, steel, -1);
}
void Show::end() {
  sound.stop(music, 0.3f); music = 0;
  auto& F = renderer.frame.v;
  for (int k = 0; k < 2; k++) F.dimCol[k] = {1, 1, 1, 0};
  map = nullptr; u = -1; off_ = 0; was = false; musicAt = -999;
}
// where the head k points at u: six ways of swinging, one after another
static vec3 swing(int part, int k, int n, vec3 at, vec3 mid, float u) {
  const float a = k * TAU / n, s = at.x < mid.x ? -1.0f : 1.0f, q = at.z < mid.z ? -1.0f : 1.0f;
  vec3 to = mid;
  if (part == 0) to = mid + vec3(std::sin(u * 0.9f + a) * 7, -0.6f, std::cos(u * 0.7f + a * 2) * 7);                                    // slowly, each its own way over the floor
  else if (part == 1) to = {at.x + std::sin(u * 1.57f + (k % 4) * 0.8f) * 9, mid.y - 1, mid.z - q * (3 + 5 * std::sin(u * 0.785f))};       // fans that cross
  else if (part == 2) return normalize(vec3(std::sin(u * 3.14f + a) * 0.85f, -0.75f, std::cos(u * 3.14f + a) * 0.85f));                  // round and round
  else if (part == 3) return normalize(vec3(-s * (0.35f + 0.65f * std::fabs(std::sin(u * 1.57f + k * 0.3f))), -0.55f - 0.35f * std::sin(u * 3.14f + k), -q * 0.55f));  // through one another, high and low
  else if (part == 4) to = mid + vec3(0, 0.2f, 0);                                                                                       // all of them on what stands there
  else return normalize(vec3(s * 0.55f * std::sin(u * 6.28f + k), -0.6f, q * (0.4f + 0.5f * std::sin(u * 6.28f + k * 1.3f))));            // the last of it, fast
  return normalize(to - at);
}
void Show::frame(double clock, float off, float since, vec3 eye, float dt, Yard& yard) {
  if (!map) return;
  auto& F = renderer.frame.v;
  off_ = off;
  u = heads.empty() || off > 0 ? -1 : ShowTime::at(clock);
  // ---- the power: a last flicker as it goes, red light then; and it comes back by fits and starts
  F.dimCol[1] = {1, 1, 1, 0};
  F.dimLo[1] = {house.lo, 0}; F.dimHi[1] = {house.hi, 0};
  auto flicker = [](float t, float rate) { return std::fmod(t * rate + 0.4f * std::sin(t * 31), 1.0f) < 0.5f ? 1.0f : 0.25f; };
  if (off > 0) {
    float k = since < 0.45f ? flicker(since, 9) * (1 - since * 1.3f) : 0, red = smooth(0.6f, 1.6f, since) * (0.82f + 0.18f * std::sin((float)clock * 3.0f));
    F.dimCol[1] = {std::max(k, 0.012f + 0.135f * red), std::max(k, 0.010f + 0.012f * red), std::max(k, 0.013f + 0.008f * red), 1};
    F.dimLo[1].w = k;
  } else if (since < 1.5f) { float k = since < 1.1f ? 0.15f + 0.85f * flicker(since, 6) * smooth(0.0f, 1.0f, since + 0.2f) : 1; F.dimCol[1] = {k, k, k, 1}; F.dimLo[1].w = k; }
  // ---- the show
  F.dimCol[0] = {1, 1, 1, 0};
  F.dimLo[0] = {hall.lo, 1}; F.dimHi[0] = {hall.hi, 0};
  const float level = map->meta["arena"]["level"].f(0);
  if (u >= 0) {
    const float down = smooth(0.0f, 1.5f, u) * (1 - smooth(22.6f, 24.0f, u)), beat = std::fmod(u, BEAT) / BEAT, kick = u > 2 && !(u > 18 && u < 20) && u < 22.5f ? std::exp(-beat * 5) : 0;
    const vec3 dark = vec3(0.040f, 0.050f, 0.085f) + vec3(0.030f, 0.045f, 0.080f) * kick;
    const vec3 c = mix(vec3(1.0f), dark, down);
    F.dimCol[0] = {c, 1};
    F.dimLo[0].w = mixf(1.0f, u > 22 ? 1.2f : 0.55f + 0.85f * kick, down);        // (the screens, the rings and what runs along the walls go with the beat)
  }
  const bool sees = dist(eye, mid) < 60;
  static const vec3 INK[6] = {{0.16f, 0.45f, 1.0f}, {0.10f, 0.90f, 1.0f}, {1.0f, 0.12f, 0.62f}, {1.0f, 0.92f, 0.80f}, {1.0f, 0.52f, 0.10f}, {0.52f, 0.22f, 1.0f}};
  const int n = (int)heads.size();
  for (int k = 0; k < n; k++) {
    Head& h = heads[k];
    vec3 way{0, -1, 0.001f};
    float on = 0;
    if (u >= 1.8f && u < 23.6f && h.stands) {
      static const float FROM[7] = {1.8f, 6, 10, 14, 18, 20, 99};
      int part = 0;
      while (u >= FROM[part + 1]) part++;
      way = swing(part, k, n, h.at, mid, u);
      // (from one way of it into the next)
      if (part && u - FROM[part] < 0.4f) way = normalize(mix(swing(part - 1, k, n, h.at, mid, u), way, smooth(0, 0.4f, u - FROM[part])));
      const int b = (int)(u / BEAT);
      on = part == 0 ? (k % 2 ? 0.0f : 0.8f) : part == 1 ? 0.9f : part == 2 ? ((b + k) % 2 ? 1.0f : 0.18f) : part == 3 ? 0.55f + 0.45f * (1 - std::fmod(u, BEAT) / BEAT) : part == 4 ? 0.35f + 0.65f * smooth(18, 20, u) : u > 22 ? 1.25f * (1 - smooth(22.4f, 23.6f, u)) : (std::fmod(u * 8 + k * 0.37f, 1.0f) < 0.55f ? 1.0f : 0.1f);
      on *= smooth(1.8f, 2.2f, u);
      h.col = part == 0 ? INK[0] : part == 1 ? INK[k % 2 ? 2 : 1] : part == 2 ? INK[(k + b / 8) % 2 ? 1 : 3] : part == 3 ? INK[(k + b / 4) % 2 ? 2 : 4] : part == 4 ? INK[3] : u > 22 ? INK[3] : INK[(k + b) % 6];
    }
    h.way = normalize(mix(h.way, way, std::min(1.0f, dt * 14)));
    h.on = on;
    if (!sees || !h.stands) continue;
    vec3 X = normalize(cross(vec3(0, 1, 0), h.way) + vec3(1e-4f, 0, 0)), Y = cross(h.way, X), Z0 = normalize(cross(X, vec3(0, 1, 0))), at = h.at + vec3(0, -0.27f, 0);
    float o[7] = {1, 1, 1, 0, 0, 0, 1};
    map->openAt(h.at + vec3(0, -0.5f, 0), o);
    const float left = renderer.lampLeft(h.at + vec3(0, -0.5f, 0));
    bits::put(fork, h.at, X, {0, 1, 0}, Z0, o, left); bits::put(head, at, X, Y, h.way, o, left);
    if (on > 0.02f) yard.shafts.push_back({at + h.way * 0.21f, h.way, 17, 0.085f, 0.10f, h.col * (on * 1.9f)});
  }
  // ---- sparks from the pots round the stage: as the loudest of it begins, before its end, and with the last stroke
  if (u >= 0 && sees && ((u > 10 && u < 12.4f) || (u > 16 && u < 17.8f) || (u > 22 && u < 23.4f))) {
    spark += dt * 330;
    for (; spark > 1; spark -= 1) for (auto& p : pots) {
      const float a = fx.rand() * TAU, r = fx.rand() * 0.10f;
      fx.sparkle(p, vec3(std::cos(a) * r, 1, std::sin(a) * r) * (5.0f + 2.6f * fx.rand()), 0.55f + 0.5f * fx.rand());
    }
    for (auto& p : pots) fx.glimmer(p + vec3(0, 0.9f, 0), vec3(1.0f, 0.72f, 0.40f) * 3.0f, 5.5f);
  }
  (void)level;
}
void Show::light(View& v) {
  if (u < 0) return;
  // where each of them falls, nearest to the eye first; a few are enough
  struct Spot { float d; const Head* h; };
  std::vector<Spot> l;
  for (auto& h : heads) if (h.on > 0.05f && h.stands) { float t = (h.at.y - (mid.y - 1)) / std::max(0.25f, -h.way.y); l.push_back({dist(v.cam.eye, h.at + h.way * std::min(t, 14.0f)) / (0.4f + h.on), &h}); }
  std::sort(l.begin(), l.end(), [](const Spot& a, const Spot& b) { return a.d < b.d; });
  for (auto& s : l) {
    if (v.lights.size() >= 7) break;
    Flash f;
    f.at = s.h->at + vec3(0, -0.27f, 0) + s.h->way * 0.2f;
    // (as far as the hall goes: nothing of it in the rooms behind its walls)
    float far_ = 19;
    for (int a = 0; a < 3; a++) { float d = s.h->way[a]; if (std::fabs(d) > 0.05f) far_ = std::min(far_, ((d > 0 ? hall.hi[a] : hall.lo[a]) - f.at[a]) / d); }
    f.reach = std::max(4.0f, far_ * 1.12f + 0.4f); f.color = s.h->col * (s.h->on * 95); f.way = s.h->way; f.edge = 0.972f; f.beam = true;
    v.lights.push_back(f);
  }
}
void Show::sounds(vec3 ear, bool mute) {
  if (speakers.empty()) return;
  // (from between the loudspeakers, more from the near ones)
  vec3 at;
  float all = 0;
  for (auto& s : speakers) { float w = 1 / (6 + sq(dist(s, ear))); at += s * w; all += w; }
  at = at / all;
  const bool on = u >= 0;
  if (on && !was && u < 1.0f && now() - musicAt > 40) { Say_ s; s.vol = 0.01f; s.near = 13; s.far = 85; s.echo = 0.55f; music = sound.at("show_music", at, s); musicAt = now(); }
  if (off_ > 0 && music) { sound.stop(music, 0.05f); music = 0; }
  if (music && now() - musicAt > 25) music = 0;
  if (music) { sound.move(music, at); sound.level(music, mute ? 0.0f : 0.72f, 1); }
  was = on;
}

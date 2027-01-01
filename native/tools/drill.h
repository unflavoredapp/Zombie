// How a gun is handled, told by a few moments of it and worked out for every sixtieth of a second (tools/smith.cpp): where the gun is, its parts, both hands and how they are bent.
// Where things are is told in metres and degrees: the gun from how it is carried (+x right, +y up, +z to whoever holds it; turned about x: its mouth up; about y: to the left;
// about z: its top to the left), a part from where it rests, a hand by one of the gun's holds (tools/smith.h).
#pragma once
#include "smith.h"

struct Key { float t; vec3 p, r; };
struct Seen { float t; bool on; };
struct HandKey { float from, till; std::string hold; vec3 p, r; vec3 arc; float open = 0; };       // on that hold from .. till (moved by p, r there); on the way to it round by arc, the hand opened by so much
struct Knock { float t; vec3 p, r; float hz = 8, fade = 13; };                                   // something strikes it: it gives, and comes back
struct Cue { float t; std::string what; };
struct Move {
  std::string name;
  float secs = 1;
  std::vector<Key> gun;
  std::map<int, std::vector<Key>> part;
  std::map<int, std::vector<Seen>> seen;
  std::vector<HandKey> hand[2];            // right, left (none: as at rest)
  std::vector<Knock> knock;
  std::vector<Cue> cue;
  std::vector<std::string> wears;          // (for which grips it is: none, all)
};
extern std::vector<Move> moves;

// how a track goes: smoothly through its moments, never past any of them
struct Track {
  Run c[6];
  Track(const std::vector<Key>& k) { for (auto& q : k) for (int e = 0; e < 3; e++) { c[e].k.push_back({q.t, q.p[e]}); c[e + 3].k.push_back({q.t, q.r[e]}); } if (k.size() == 1) for (auto& r : c) r.k.push_back({r.k[0].x + 1, r.k[0].y}); }
  void at(float t, vec3& p, vec3& r) const { for (int e = 0; e < 3; e++) p[e] = c[e](t), r[e] = c[e + 3](t); }
};
struct HoldNow { std::string name; int side, bone; vec3 p; quat q; vec3 elbow; int pose; };
struct HandFrame { int a = -1, b = -1; float mix = 0; vec3 p; quat q; vec3 elbow; };
struct Frame { vec3 p; quat q; bool on[GB_COUNT]; vec3 pp[GB_COUNT]; quat pq[GB_COUNT]; HandFrame hand[2]; };
// what a move looks like at t. carried: where the gun is at rest, from the eye
inline Frame frameOf(const Move& m, float t, const std::vector<HoldNow>& holds, const GunPlaces& g, vec3 carriedP, quat carriedQ) {
  Frame f;
  vec3 p, r;
  if (!m.gun.empty()) Track(m.gun).at(t, p, r);
  for (auto& k : m.knock) if (t > k.t) { const float u = t - k.t, w = std::exp(-k.fade * u) * std::sin(TAU * k.hz * u); p += k.p * w; r += k.r * w; }
  f.p = p; f.q = eulerYXZ(r.x * PI / 180, r.y * PI / 180, r.z * PI / 180);
  const mat4 gun = trs(carriedP + rotate(carriedQ, f.p), carriedQ * f.q);
  mat4 part[GB_COUNT];
  for (int b = 0; b < GB_COUNT; b++) {
    f.on[b] = true;
    if (auto it = m.seen.find(b); it != m.seen.end()) for (auto& s : it->second) if (t >= s.t) f.on[b] = s.on;
    vec3 pp, pr;
    if (auto it = m.part.find(b); it != m.part.end()) Track(it->second).at(t, pp, pr);
    const vec3 c = (g.pivot[b] - g.grip) * 0.1f;
    part[b] = trs(c + pp, eulerYXZ(pr.x * PI / 180, pr.y * PI / 180, pr.z * PI / 180)) * translation(-c);
  }
  // (the rounds in a magazine go with it)
  if (m.part.count(GB_MAG) && !m.part.count(GB_ROUNDS)) part[GB_ROUNDS] = part[GB_MAG];
  if (m.seen.count(GB_MAG) && !f.on[GB_MAG]) f.on[GB_ROUNDS] = false;
  for (int b = 0; b < GB_COUNT; b++) { f.pp[b] = part[b].pos(); mat3 r3; for (int c = 0; c < 3; c++) r3.c[c] = part[b].col(c); f.pq[b] = toQuat(r3); }
  auto find = [&](const std::string& n) -> const HoldNow* { for (auto& h : holds) if (h.name == n) return &h; std::printf("no hold %s (%s)\n", n.c_str(), m.name.c_str()); return &holds[0]; };
  for (int s = 0; s < 2; s++) {
    std::vector<HandKey> k = m.hand[s];
    if (k.empty()) k.push_back({0, m.secs, s ? "left" : "right", {}, {}, {}, 0});
    // where a hold is now, in the gun's own space
    auto where = [&](const HandKey& q, vec3& hp, quat& hq, vec3& el) {
      const HoldNow& h = *find(q.hold);
      mat4 at = trs(h.p + q.p, h.q * eulerYXZ(q.r.x * PI / 180, q.r.y * PI / 180, q.r.z * PI / 180));
      if (h.bone >= 0) at = part[h.bone] * at; else at = rigidInverse(gun) * at;       // (told from the eye: wherever the gun is)
      hp = at.pos(); mat3 r3; for (int c = 0; c < 3; c++) r3.c[c] = at.col(c); hq = toQuat(r3); el = h.elbow;
    };
    size_t i = 0;
    while (i + 1 < k.size() && t >= k[i + 1].from) i++;
    HandFrame& o = f.hand[s];
    vec3 p0, e0; quat q0;
    where(k[i], p0, q0, e0);
    o.a = find(k[i].hold)->pose; o.p = p0; o.q = q0; o.elbow = e0;
    if (i + 1 < k.size() && t > k[i].till) {
      const HandKey& n = k[i + 1];
      const float u = clampv((t - k[i].till) / std::max(1e-3f, n.from - k[i].till), 0.0f, 1.0f), w = u * u * u * (u * (u * 6 - 15) + 10), v = mixf(u, w, 0.6f);
      vec3 p1, e1; quat q1;
      where(n, p1, q1, e1);
      o.p = mix(p0, p1, v) + n.arc * std::sin(PI * v); o.q = slerp(q0, q1, smooth(0.0f, 0.92f, u)); o.elbow = mix(e0, e1, v);
      o.b = find(n.hold)->pose; o.mix = smooth(0.10f, 0.96f, u);
    }
  }
  return f;
}

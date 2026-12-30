#include "flights.h"

static constexpr float RAIL = 0.92f, RAIL_UP = 0.954f;
static void corner(MeshOut& o, vec3 p, vec3 n, float u, float v, int mat) {
  WVert w{};
  w.pos = p;
  setNormal(w, n);
  w.u = (u16)std::lround(clampv(u, 0.0f, 63.9f) * 1024); w.v = (u16)std::lround(clampv(v, 0.0f, 63.9f) * 1024);
  w.mat = (u8)mat; w.page = 255; w.sun = 255; w.vary = 128;
  w.col[0] = w.col[1] = w.col[2] = w.col[3] = 255;
  for (auto& e : w.edge) e = toHalf(0.5f);
  o.v.push_back(w);
}
// a flat piece: a corner of it, its two sides (left round, seen from outside), how large its surface's picture is
static void sheet(MeshOut& o, vec3 at, vec3 a, vec3 b, int mat, float tile) {
  u32 k = (u32)o.v.size();
  vec3 n = normalize(cross(a, b));
  float la = length(a) / tile, lb = length(b) / tile;
  corner(o, at, n, 0, 0, mat); corner(o, at + a, n, la, 0, mat); corner(o, at + a + b, n, la, lb, mat); corner(o, at + b, n, 0, lb, mat);
  for (u32 i : {0u, 1u, 2u, 0u, 2u, 3u}) o.i.push_back(k + i);
}

void Flights::begin(const MapData* m) {
  end();
  map = m;
  belts.clear(); step = fine = {};
  for (auto& q : m->meta["arena"]["belts"].list()) {
    Belt b;
    b.foot = {q["x"].f(), q["y"].f(), q["z"].f()}; b.ry = q["ry"].f(0); b.wide = q["wide"].f(1.5f); b.rise = q["rise"].f(3.9f);
    b.lay();
    belts.push_back(b);
  }
  hum.assign(belts.size(), 0); went.assign(belts.size(), 0);
  if (belts.empty()) return;
  // a step: its front edge at the middle of the frame, the way up is z
  const int tread = matOf("belt_step"), yellow = matOf("belt_yellow");
  const float w = belts[0].wide * 0.5f - 0.01f, d = Belt::DEEP;
  sheet(step, {-w, 0, d}, {2 * w, 0, 0}, {0, 0, -d}, tread, 0.4f);
  sheet(step, {w, -0.26f, 0}, {-2 * w, 0, 0}, {0, 0.26f, 0}, tread, 0.4f);
  fine = step;
  for (float s : {-1.0f, 1.0f}) sheet(fine, {s > 0 ? w - 0.05f : -w, 0.0025f, d}, {0.05f, 0, 0}, {0, 0, -d}, yellow, 1);
  sheet(fine, {-w, 0.003f, 0.036f}, {2 * w, 0, 0}, {0, 0, -0.036f}, yellow, 1);
  sheet(fine, {w, -0.022f, -0.002f}, {-2 * w, 0, 0}, {0, 0.024f, 0}, yellow, 1);
}
void Flights::end() { for (u32& id : hum) { sound.stop(id, 0.3f); id = 0; } }
void Flights::show(const std::vector<BeltNow>& a, const std::vector<BeltNow>& b, float k) {
  for (size_t i = 0; i < belts.size() && i < b.size(); i++) {
    BeltNow& o = belts[i];
    o = b[i];
    if (i >= a.size()) continue;
    float d = b[i].gone - a[i].gone;
    if (d > Belt::STEP * 0.5f) d -= Belt::STEP; else if (d < -Belt::STEP * 0.5f) d += Belt::STEP;
    o.gone = a[i].gone + d * k;
    o.v = mixf(a[i].v, b[i].v, k);
  }
}
float Flights::under(vec3 p) const {
  for (auto& b : belts) {
    vec3 l = b.in(p);
    if (!b.over(l) || std::fabs(l.y - b.high(l.z)) > 0.25f) continue;
    for (int k = b.count(); k >= 0; k--) { float x, y; if (b.step(k, b.gone, x, y) && x <= l.z) return y - b.high(l.z); }
  }
  return 0;
}
void Flights::draw(const Camera& cam, float zoom) {
  if (!map) return;
  static const int mark = matOf("line_white"), green = matOf("sign_green"), red = matOf("sign_red");
  MeshOut& to = renderer.loose[0];
  for (auto& b : belts) {
    Box3 box;
    for (float x : {0.0f, b.len}) for (float s : {-1.0f, 1.0f}) box.add(b.out({s, x > 0 ? b.rise + 1.2f : -0.2f, x}));
    vec3 near_ = vmax(vec3(0.0f), vmax(box.lo - cam.eye, cam.eye - box.hi));
    float d = length(near_) / std::max(1.0f, zoom);
    if (d > 70 || !renderer.eyeSees.sees(box)) continue;
    const MeshOut& one = d < 14 ? fine : step;
    const vec3 X = b.side(), Z = b.dir();
    auto lit = [&](vec3 p, WVert& w, vec3 n, const float* o) { (void)p; setNormal(w, n); w.light = packLight(vec3(o[0], o[1], o[2]) * std::max(0.05f, 1 + o[3] * n.x + o[4] * n.y + o[5] * n.z)); w.sun = (u8)(sat(o[6]) * 255); };
    auto put = [&](const MeshOut& m, vec3 at, const float* o) {
      u32 base = (u32)to.v.size();
      for (auto& v : m.v) {
        WVert w = v;
        w.pos = at + X * v.pos.x + vec3(0, v.pos.y, 0) + Z * v.pos.z;
        vec3 n{v.n[0] / 127.0f, v.n[1] / 127.0f, v.n[2] / 127.0f};
        lit(w.pos, w, X * n.x + vec3(0, n.y, 0) + Z * n.z, o);
        to.v.push_back(w);
      }
      for (u32 i : m.i) to.i.push_back(base + i);
    };
    float o[7] = {1, 1, 1, 0, 0, 0, 1};
    for (int k = 0; k < b.count(); k++) {
      float x, y;
      if (!b.step(k, b.gone, x, y) || x < -Belt::DEEP || !b.holds(clampv(x + 0.2f, 0.0f, b.len))) continue;
      vec3 at = b.out({0, y, x});
      map->openAt(at + vec3(0, 0.35f, 0), o);
      put(one, at, o);
    }
    if (d > 20) continue;
    // ---- a pale mark on the rails here and there: by those one sees that they go as well. A lamp at either end: may one, or does it come towards us
    MeshOut m;
    for (float s : {-1.0f, 1.0f}) for (float u = std::fmod(b.gone + 0.3f, Belt::STEP) + 0.02f; u < b.all; u += Belt::STEP * 3) {
      vec2 p = b.at(u), q = b.at(std::min(b.all, u + 0.05f));
      sheet(m, {s * RAIL - 0.014f, q.y + RAIL_UP, q.x}, {0.028f, 0, 0}, {0, p.y - q.y, p.x - q.x}, mark, 1);
    }
    for (int e = 0; e < 2; e++) {
      const bool against = b.dead || (e ? b.way > 0 : b.way < 0);
      const float z = e ? b.len + 0.775f : -0.775f, y = e ? b.rise : 0;
      for (float s : {-1.0f, 1.0f}) { if (e) sheet(m, {s * RAIL - 0.03f, y + 0.07f, z}, {0.06f, 0, 0}, {0, 0.06f, 0}, against ? red : green, 1); else sheet(m, {s * RAIL + 0.03f, y + 0.07f, z}, {-0.06f, 0, 0}, {0, 0.06f, 0}, against ? red : green, 1); }
    }
    map->openAt(b.out({0, b.rise * 0.5f + 1, b.len * 0.5f}), o);
    put(m, b.foot, o);
  }
}
void Flights::sounds(vec3 ear, bool mute) {
  for (size_t i = 0; i < belts.size() && i < hum.size(); i++) {
    Belt& b = belts[i];
    vec3 l = b.in(ear), at = b.out({0, b.high(clampv(l.z, 0.0f, b.len)) + 0.3f, clampv(l.z, 0.0f, b.len)});
    const bool runs = std::fabs(b.v) > 0.04f && !mute;
    const int way = mute ? 0 : b.way;
    if (runs && !hum[i]) { Say_ s; s.vol = 0.01f; s.near = 2.2f; s.far = 26; s.loop = true; s.echo = 0.4f; hum[i] = sound.at("belt_run", at, s); }
    if (hum[i]) {
      if (!runs) { sound.stop(hum[i], 0.15f); hum[i] = 0; }
      else { sound.move(hum[i], at); float k = std::fabs(b.v) / Belt::PACE; sound.level(hum[i], 0.42f * k, 0.55f + 0.45f * k); }
    }
    if (way && !went[i] && !mute) { Say_ s; s.vol = 0.6f; s.near = 3; s.far = 34; s.echo = 0.6f; sound.at("belt_start", b.out({0, way > 0 ? 0 : b.rise, way > 0 ? 0 : b.len}), s); }
    if (!way && went[i] && !mute) { Say_ s; s.vol = 0.4f; s.near = 3; s.far = 26; s.echo = 0.6f; sound.at("belt_stop", at, s); }
    went[i] = way;
  }
}

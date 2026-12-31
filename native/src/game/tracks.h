// Where a tank's track runs: a closed line round its wheels. The tool that builds the tank lays its links along it (tools/craft_tank.cpp), and the game moves them on along it.
#pragma once
#include "../match/craft.h"
#include <algorithm>
#include <vector>

struct Loop {
  std::vector<vec2> p;      // (z, y)
  float all = 0;
  std::vector<float> at;
  std::vector<vec2> hub;    // its road wheels, from the front on
  float r = 0.4f;
  explicit Loop(const CraftDef& D) {
    const TrackDef& T = D.track;
    const float h = 0.036f;                     // (half as thick as it is: this is the line through its middle)
    std::vector<vec2> w;
    for (int k = 0; k < D.wheels; k += 2) w.push_back({D.wheel[k].z, D.wheel[k].y});
    auto around = [&](vec2 c, float r, float a0, float a1, int n) { for (int i = 0; i <= n; i++) { const float a = a0 + (a1 - a0) * i / n; p.push_back(c + vec2(std::cos(a), std::sin(a)) * r); } };
    const float y0 = D.wheel[0].y - T.r - h;
    hub = w; r = T.r;
    // under the wheels, up round the back one, back over the rollers, down round the front one
    p.push_back({w.front().x, y0}); p.push_back({w.back().x, y0});
    auto tangent = [&](vec2 a, float ra, vec2 b, float rb, vec2& u, vec2& v) {  // (the line that touches both from outside, to the right of the way from a to b)
      const vec2 d = b - a; const float l = length(d), s = std::asin(clampv((ra - rb) / l, -1.0f, 1.0f)), t = std::atan2(d.y, d.x) - PI / 2 + s;
      const vec2 n{std::cos(t), std::sin(t)};
      u = a + n * ra; v = b + n * rb;
    };
    vec2 a, b;
    const float rb = T.rBack + h, rf = T.rFront + h;
    tangent(w.back(), T.r + h, T.back, rb, a, b);
    p.push_back(a);
    around(T.back, rb, std::atan2(b.y - T.back.y, b.x - T.back.x), PI / 2 + 0.05f, 10);
    for (int i = 1; i < 12; i++) { const float t = i / 12.0f; p.push_back({mixf(T.back.x, T.front.x, t), mixf(T.back.y + rb, T.front.y + rf, t) + (T.top - (T.back.y + rb)) * std::sin(t * PI) * 0.8f - 0.018f * std::sin(t * PI * 6) * std::sin(t * PI * 6)}); }
    tangent(T.front, rf, w.front(), T.r + h, a, b);
    around(T.front, rf, PI / 2 + 0.05f, std::atan2(a.y - T.front.y, a.x - T.front.x) + TAU, 10);
    p.push_back(b);
    at.push_back(0);
    for (size_t i = 0; i < p.size(); i++) at.push_back(at.back() + length(p[(i + 1) % p.size()] - p[i]));
    all = at.back();
  }
  // the link s metres along it, that side's x. sag: how much higher each of the road wheels stands than on level ground (the track goes with them; none: level ground)
  mat4 link(float s, float x, const float* sag = nullptr) const {
    s = std::fmod(std::fmod(s, all) + all, all);
    size_t i = std::upper_bound(at.begin(), at.end(), s) - at.begin() - 1;
    i = std::min(i, p.size() - 1);
    const vec2 a = p[i], b = p[(i + 1) % p.size()], d = normalize(b - a), q = a + d * (s - at[i]);
    vec2 d_ = d, q_ = q;
    if (sag) {
      // (only what runs below the wheels; between two of them it is somewhere between)
      const float low = 1 - smooth(hub[0].y - r * 0.75f, hub[0].y + r * 0.55f, q.y);
      if (low > 0) {
        size_t k = 0;
        while (k + 2 < hub.size() && hub[k + 1].x < q.x) k++;
        const float u = clampv((q.x - hub[k].x) / (hub[k + 1].x - hub[k].x), 0.0f, 1.0f), v = u * u * (3 - 2 * u);
        q_.y += mixf(sag[k], sag[k + 1], v) * low;
        d_ = normalize(vec2(d.x, d.y + (sag[k + 1] - sag[k]) / (hub[k + 1].x - hub[k].x) * 6 * u * (1 - u) * low * d.x));
      }
    }
    // (its own x stays x; it runs along -z; its outside looks down when it lies on the ground)
    mat3 r; r.c[0] = {1, 0, 0}; r.c[2] = {0, d_.y, d_.x}; r.c[1] = cross(r.c[2], r.c[0]);
    return trs({x, q_.y, q_.x}, toQuat(r));
  }
};

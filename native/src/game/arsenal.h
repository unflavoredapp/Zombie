// What tools/smith.cpp makes and the game shows: the guns, and the arms that hold them. What both have to know of them.
#pragma once
#include "../base/vec.h"
#include <cmath>

// what moves of a gun, by itself: a bone each. 0 is the gun
enum GunBone : int { GB_GUN, GB_BOLT, GB_MAG, GB_TRIGGER, GB_CHARGE, GB_SELECT, GB_HAMMER, GB_COVER, GB_ROUNDS, GB_FRONT, GB_REAR, GB_PUMP, GB_WHEEL, GB_TIP, GB_CATCH, GB_MORE, GB_COUNT };
// an arm: twenty-five of its hand, three of the forearm from the wrist on, the upper arm, the three hands of a watch. Told as a right one lying flat: the wrist at 0, the fingers to -y,
// the back of it to +x, the forefinger at -z, the elbow at +y. A left one is that in a mirror (x turned about)
enum ArmBone : int { AB_HAND = 0, AB_WRIST = 25, AB_MID, AB_ELBOW, AB_UPPER, AB_HOUR, AB_MINUTE, AB_SECOND, AB_COUNT };
constexpr float UPPER_ARM = 0.34f, FOREARM = 0.30f;
struct ArmPlaces { vec3 dial, out, twelve; };     // the middle of the watch, which way its face looks, which way twelve is

// two bones from s to t, bent toward pole: how the upper one lies and the elbow turns (its hinge along x)
inline void armBend(vec3 s, vec3 t, vec3 pole, quat& qu, quat& ql) {
  vec3 d = t - s;
  float far_ = length(d);
  d = far_ < 1e-5f ? vec3(0, -1, 0) : d / far_;
  far_ = clampv(far_, std::fabs(UPPER_ARM - FOREARM) + 1e-3f, UPPER_ARM + FOREARM - 1e-4f);
  vec3 p = pole - d * dot(pole, d);
  if (length2(p) < 1e-8f) p = vec3(0, 0, -1) + d * d.z;
  p = normalize(p);
  const float a = std::acos(clampv((UPPER_ARM * UPPER_ARM + far_ * far_ - FOREARM * FOREARM) / (2 * UPPER_ARM * far_), -1.0f, 1.0f));
  const vec3 u = normalize(d * std::cos(a) + p * std::sin(a)), e = s + u * UPPER_ARM, f = normalize(s + d * far_ - e);
  vec3 w = f - u * dot(f, u);
  if (length2(w) < 1e-8f) w = -p;
  w = normalize(w);
  mat3 m;
  m.c[0] = normalize(cross(u, w)); m.c[1] = -u; m.c[2] = -w;
  qu = toQuat(m);
  ql = axisAngle({1, 0, 0}, std::acos(clampv(dot(u, f), -1.0f, 1.0f)));
}
// from a shoulder to a hand that lies at p, q, its elbow out towards `elbow`: where every bone of that arm is. fingers: its hand's own twenty-five; hours: what its watch says
inline void armBones(vec3 shoulder, vec3 p, quat q, vec3 elbow, int side, const mat4* fingers, const ArmPlaces& at, float hours, mat4* out) {
  const vec3 way = p - shoulder;
  const float far_ = length(way), most = UPPER_ARM + FOREARM - 0.004f;
  if (far_ > most) shoulder = p - way * (most / far_);          // (the shoulder comes after it: a hand never lets go for want of reach)
  const vec3 d = normalize(p - shoulder);
  vec3 pole = elbow - shoulder;
  pole = pole - d * dot(pole, d);
  if (length2(pole) < 1e-5f) pole = {side < 0 ? -0.75f : 0.75f, -0.65f, 0.15f};
  quat qu, ql;
  armBend(shoulder, p, pole, qu, ql);
  const quat rel = conj(qu * ql) * q;
  const float l = std::hypot(rel.y, rel.w), g = side < 0 ? -1.0f : 1.0f;
  quat tw = l > 1e-6f ? quat(0, rel.y / l, 0, rel.w / l) : quat();
  if (tw.w < 0) tw = {-tw.x, -tw.y, -tw.z, -tw.w};
  const mat4 hand = trs(p, q, {g, 1, 1}), up = trs(shoulder, qu), low = up * translation({0, -UPPER_ARM, 0});
  for (int k = 0; k < 25; k++) out[k] = hand * fingers[k];
  const mat4 back = trs({0, -FOREARM, 0}, quat(), {g, 1, 1});
  out[AB_WRIST] = low * trs({0, 0, 0}, ql * tw) * back;
  out[AB_MID] = low * trs({0, 0, 0}, ql * nlerp(quat(), tw, 0.5f)) * back;
  out[AB_ELBOW] = low * trs({0, 0, 0}, ql) * back;
  out[AB_UPPER] = up * trs({0, -UPPER_ARM - FOREARM, 0}, quat(), {g, 1, 1});
  const float h = std::fmod(hours, 12.0f) / 12, m = std::fmod(hours, 1.0f), s = std::fmod(hours * 60, 1.0f);
  const float turn[3] = {h, m, std::floor(s * 60) / 60};
  // (with the clock as one looks at its face: about the way that looks, backwards; told in a mirror, forwards)
  for (int k = 0; k < 3; k++) out[AB_HOUR + k] = out[AB_WRIST] * trs(at.dial, axisAngle(at.out, turn[k] * TAU)) * translation(-at.dial);
}

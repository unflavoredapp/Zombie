// Vectors, turns and matrices. The world is right-handed, Y up; looking with yaw 0 is looking down -Z.
// A mat4 is stored column after column, as HLSL reads it: mul(M, v).
#pragma once
#include "types.h"

struct vec2 {
  float x = 0, y = 0;
  vec2() = default;
  constexpr vec2(float a, float b) : x(a), y(b) {}
  explicit constexpr vec2(float a) : x(a), y(a) {}
};
inline vec2 operator+(vec2 a, vec2 b) { return {a.x + b.x, a.y + b.y}; }
inline vec2 operator-(vec2 a, vec2 b) { return {a.x - b.x, a.y - b.y}; }
inline vec2 operator*(vec2 a, vec2 b) { return {a.x * b.x, a.y * b.y}; }
inline vec2 operator/(vec2 a, vec2 b) { return {a.x / b.x, a.y / b.y}; }
inline vec2 operator*(vec2 a, float s) { return {a.x * s, a.y * s}; }
inline vec2 operator*(float s, vec2 a) { return {a.x * s, a.y * s}; }
inline vec2 operator/(vec2 a, float s) { return {a.x / s, a.y / s}; }
inline vec2 operator-(vec2 a) { return {-a.x, -a.y}; }
inline vec2& operator+=(vec2& a, vec2 b) { a.x += b.x; a.y += b.y; return a; }
inline vec2& operator-=(vec2& a, vec2 b) { a.x -= b.x; a.y -= b.y; return a; }
inline vec2& operator*=(vec2& a, float s) { a.x *= s; a.y *= s; return a; }
inline float dot(vec2 a, vec2 b) { return a.x * b.x + a.y * b.y; }
inline float cross(vec2 a, vec2 b) { return a.x * b.y - a.y * b.x; }
inline float length(vec2 a) { return std::sqrt(dot(a, a)); }
inline vec2 normalize(vec2 a) { float l = length(a); return l > 1e-12f ? a / l : vec2(0, 0); }
inline vec2 mix(vec2 a, vec2 b, float t) { return a + (b - a) * t; }

struct vec3 {
  float x = 0, y = 0, z = 0;
  vec3() = default;
  constexpr vec3(float a, float b, float c) : x(a), y(b), z(c) {}
  explicit constexpr vec3(float a) : x(a), y(a), z(a) {}
  float& operator[](int i) { return (&x)[i]; }
  float operator[](int i) const { return (&x)[i]; }
};
inline vec3 operator+(vec3 a, vec3 b) { return {a.x + b.x, a.y + b.y, a.z + b.z}; }
inline vec3 operator-(vec3 a, vec3 b) { return {a.x - b.x, a.y - b.y, a.z - b.z}; }
inline vec3 operator*(vec3 a, vec3 b) { return {a.x * b.x, a.y * b.y, a.z * b.z}; }
inline vec3 operator/(vec3 a, vec3 b) { return {a.x / b.x, a.y / b.y, a.z / b.z}; }
inline vec3 operator*(vec3 a, float s) { return {a.x * s, a.y * s, a.z * s}; }
inline vec3 operator*(float s, vec3 a) { return {a.x * s, a.y * s, a.z * s}; }
inline vec3 operator/(vec3 a, float s) { float k = 1 / s; return {a.x * k, a.y * k, a.z * k}; }
inline vec3 operator-(vec3 a) { return {-a.x, -a.y, -a.z}; }
inline vec3& operator+=(vec3& a, vec3 b) { a.x += b.x; a.y += b.y; a.z += b.z; return a; }
inline vec3& operator-=(vec3& a, vec3 b) { a.x -= b.x; a.y -= b.y; a.z -= b.z; return a; }
inline vec3& operator*=(vec3& a, float s) { a.x *= s; a.y *= s; a.z *= s; return a; }
inline vec3& operator*=(vec3& a, vec3 b) { a.x *= b.x; a.y *= b.y; a.z *= b.z; return a; }
inline bool operator==(vec3 a, vec3 b) { return a.x == b.x && a.y == b.y && a.z == b.z; }
inline float dot(vec3 a, vec3 b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
inline vec3 cross(vec3 a, vec3 b) { return {a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x}; }
inline float length2(vec3 a) { return dot(a, a); }
inline float length(vec3 a) { return std::sqrt(dot(a, a)); }
inline float dist(vec3 a, vec3 b) { return length(a - b); }
inline vec3 normalize(vec3 a) { float l = length(a); return l > 1e-12f ? a / l : vec3(0, 0, 0); }
inline vec3 mix(vec3 a, vec3 b, float t) { return a + (b - a) * t; }
inline vec3 vmin(vec3 a, vec3 b) { return {std::min(a.x, b.x), std::min(a.y, b.y), std::min(a.z, b.z)}; }
inline vec3 vmax(vec3 a, vec3 b) { return {std::max(a.x, b.x), std::max(a.y, b.y), std::max(a.z, b.z)}; }
inline vec3 vabs(vec3 a) { return {std::fabs(a.x), std::fabs(a.y), std::fabs(a.z)}; }
inline float maxOf(vec3 a) { return std::max(a.x, std::max(a.y, a.z)); }
inline float minOf(vec3 a) { return std::min(a.x, std::min(a.y, a.z)); }
inline float luma(vec3 c) { return c.x * 0.2126f + c.y * 0.7152f + c.z * 0.0722f; }
inline vec3 reflectOff(vec3 d, vec3 n) { return d - n * (2 * dot(d, n)); }
// two directions square to n (and to each other)
inline void basisOf(vec3 n, vec3& t, vec3& b) {
  float s = n.z >= 0 ? 1.0f : -1.0f, a = -1.0f / (s + n.z), c = n.x * n.y * a;
  t = {1.0f + s * n.x * n.x * a, s * c, -s * n.x};
  b = {c, s + n.y * n.y * a, -n.y};
}

struct vec4 {
  float x = 0, y = 0, z = 0, w = 0;
  vec4() = default;
  constexpr vec4(float a, float b, float c, float d) : x(a), y(b), z(c), w(d) {}
  constexpr vec4(vec3 v, float d) : x(v.x), y(v.y), z(v.z), w(d) {}
  vec3 xyz() const { return {x, y, z}; }
  float& operator[](int i) { return (&x)[i]; }
  float operator[](int i) const { return (&x)[i]; }
};
inline vec4 operator+(vec4 a, vec4 b) { return {a.x + b.x, a.y + b.y, a.z + b.z, a.w + b.w}; }
inline vec4 operator-(vec4 a, vec4 b) { return {a.x - b.x, a.y - b.y, a.z - b.z, a.w - b.w}; }
inline vec4 operator*(vec4 a, float s) { return {a.x * s, a.y * s, a.z * s, a.w * s}; }
inline float dot(vec4 a, vec4 b) { return a.x * b.x + a.y * b.y + a.z * b.z + a.w * b.w; }
inline vec4 mix(vec4 a, vec4 b, float t) { return a + (b - a) * t; }

struct quat {
  float x = 0, y = 0, z = 0, w = 1;
  quat() = default;
  constexpr quat(float a, float b, float c, float d) : x(a), y(b), z(c), w(d) {}
};
inline quat operator*(quat a, quat b) {
  return {a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y, a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x, a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w, a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z};
}
inline quat conj(quat q) { return {-q.x, -q.y, -q.z, q.w}; }
inline float dot(quat a, quat b) { return a.x * b.x + a.y * b.y + a.z * b.z + a.w * b.w; }
inline quat normalize(quat q) {
  float l = std::sqrt(dot(q, q));
  if (l < 1e-12f) return {};
  return {q.x / l, q.y / l, q.z / l, q.w / l};
}
inline vec3 rotate(quat q, vec3 v) {
  vec3 u{q.x, q.y, q.z}, t = cross(u, v) * 2.0f;
  return v + t * q.w + cross(u, t);
}
inline quat axisAngle(vec3 n, float a) { float s = std::sin(a / 2); return {n.x * s, n.y * s, n.z * s, std::cos(a / 2)}; }
inline quat nlerp(quat a, quat b, float t) {
  float s = dot(a, b) < 0 ? -1.0f : 1.0f;
  return normalize(quat{a.x + (b.x * s - a.x) * t, a.y + (b.y * s - a.y) * t, a.z + (b.z * s - a.z) * t, a.w + (b.w * s - a.w) * t});
}
inline quat slerp(quat a, quat b, float t) {
  float d = dot(a, b);
  if (d < 0) { b = {-b.x, -b.y, -b.z, -b.w}; d = -d; }
  if (d > 0.9995f) return nlerp(a, b, t);
  float th = std::acos(d), s = std::sin(th), p = std::sin((1 - t) * th) / s, q = std::sin(t * th) / s;
  return {a.x * p + b.x * q, a.y * p + b.y * q, a.z * p + b.z * q, a.w * p + b.w * q};
}
// turned about X, then Y, then Z, each in the frame the last left (three.js' 'XYZ')
inline quat eulerYXZ(float x, float y, float z) { return axisAngle({0, 1, 0}, y) * axisAngle({1, 0, 0}, x) * axisAngle({0, 0, 1}, z); }
inline quat eulerXYZ(float x, float y, float z) {
  float c1 = std::cos(x / 2), c2 = std::cos(y / 2), c3 = std::cos(z / 2), s1 = std::sin(x / 2), s2 = std::sin(y / 2), s3 = std::sin(z / 2);
  return {s1 * c2 * c3 + c1 * s2 * s3, c1 * s2 * c3 - s1 * c2 * s3, c1 * c2 * s3 + s1 * s2 * c3, c1 * c2 * c3 - s1 * s2 * s3};
}
inline quat fromTo(vec3 a, vec3 b) {
  float d = dot(a, b);
  if (d < -0.99999f) { vec3 t, s; basisOf(a, t, s); return axisAngle(t, PI); }
  vec3 c = cross(a, b);
  return normalize(quat{c.x, c.y, c.z, 1 + d});
}
// where somebody looks: yaw about Y (0: down -Z, more: to the left), pitch up
inline quat lookQuat(float yaw, float pitch) { return axisAngle({0, 1, 0}, yaw) * axisAngle({1, 0, 0}, pitch); }
inline vec3 lookDir(float yaw, float pitch) { float c = std::cos(pitch); return {-std::sin(yaw) * c, std::sin(pitch), -std::cos(yaw) * c}; }

struct mat3 {
  vec3 c[3] = {{1, 0, 0}, {0, 1, 0}, {0, 0, 1}};
};
inline mat3 toMat3(quat q) {
  float x2 = q.x + q.x, y2 = q.y + q.y, z2 = q.z + q.z, xx = q.x * x2, xy = q.x * y2, xz = q.x * z2, yy = q.y * y2, yz = q.y * z2, zz = q.z * z2, wx = q.w * x2, wy = q.w * y2, wz = q.w * z2;
  mat3 m;
  m.c[0] = {1 - (yy + zz), xy + wz, xz - wy};
  m.c[1] = {xy - wz, 1 - (xx + zz), yz + wx};
  m.c[2] = {xz + wy, yz - wx, 1 - (xx + yy)};
  return m;
}
inline vec3 operator*(const mat3& m, vec3 v) { return m.c[0] * v.x + m.c[1] * v.y + m.c[2] * v.z; }
inline vec3 mulT(const mat3& m, vec3 v) { return {dot(m.c[0], v), dot(m.c[1], v), dot(m.c[2], v)}; }
inline mat3 operator*(const mat3& a, const mat3& b) { mat3 r; for (int i = 0; i < 3; i++) r.c[i] = a * b.c[i]; return r; }
inline mat3 transpose(const mat3& m) { mat3 r; for (int i = 0; i < 3; i++) r.c[i] = {m.c[0][i], m.c[1][i], m.c[2][i]}; return r; }
inline quat toQuat(const mat3& m) {
  float t = m.c[0].x + m.c[1].y + m.c[2].z;
  quat q;
  if (t > 0) { float s = 0.5f / std::sqrt(t + 1); q = {(m.c[1].z - m.c[2].y) * s, (m.c[2].x - m.c[0].z) * s, (m.c[0].y - m.c[1].x) * s, 0.25f / s}; }
  else if (m.c[0].x > m.c[1].y && m.c[0].x > m.c[2].z) { float s = 2 * std::sqrt(1 + m.c[0].x - m.c[1].y - m.c[2].z); q = {0.25f * s, (m.c[1].x + m.c[0].y) / s, (m.c[2].x + m.c[0].z) / s, (m.c[1].z - m.c[2].y) / s}; }
  else if (m.c[1].y > m.c[2].z) { float s = 2 * std::sqrt(1 + m.c[1].y - m.c[0].x - m.c[2].z); q = {(m.c[1].x + m.c[0].y) / s, 0.25f * s, (m.c[2].y + m.c[1].z) / s, (m.c[2].x - m.c[0].z) / s}; }
  else { float s = 2 * std::sqrt(1 + m.c[2].z - m.c[0].x - m.c[1].y); q = {(m.c[2].x + m.c[0].z) / s, (m.c[2].y + m.c[1].z) / s, 0.25f * s, (m.c[0].y - m.c[1].x) / s}; }
  return normalize(q);
}

struct mat4 {
  float m[16] = {1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1};
  vec3 col(int i) const { return {m[i * 4], m[i * 4 + 1], m[i * 4 + 2]}; }
  vec3 pos() const { return {m[12], m[13], m[14]}; }
  void setPos(vec3 p) { m[12] = p.x; m[13] = p.y; m[14] = p.z; }
};
inline mat4 operator*(const mat4& a, const mat4& b) {
  mat4 r;
  for (int c = 0; c < 4; c++) for (int i = 0; i < 4; i++) r.m[c * 4 + i] = a.m[i] * b.m[c * 4] + a.m[4 + i] * b.m[c * 4 + 1] + a.m[8 + i] * b.m[c * 4 + 2] + a.m[12 + i] * b.m[c * 4 + 3];
  return r;
}
inline vec4 operator*(const mat4& a, vec4 v) {
  return {a.m[0] * v.x + a.m[4] * v.y + a.m[8] * v.z + a.m[12] * v.w, a.m[1] * v.x + a.m[5] * v.y + a.m[9] * v.z + a.m[13] * v.w, a.m[2] * v.x + a.m[6] * v.y + a.m[10] * v.z + a.m[14] * v.w, a.m[3] * v.x + a.m[7] * v.y + a.m[11] * v.z + a.m[15] * v.w};
}
inline vec3 point(const mat4& a, vec3 v) { return {a.m[0] * v.x + a.m[4] * v.y + a.m[8] * v.z + a.m[12], a.m[1] * v.x + a.m[5] * v.y + a.m[9] * v.z + a.m[13], a.m[2] * v.x + a.m[6] * v.y + a.m[10] * v.z + a.m[14]}; }
inline vec3 dirOf(const mat4& a, vec3 v) { return {a.m[0] * v.x + a.m[4] * v.y + a.m[8] * v.z, a.m[1] * v.x + a.m[5] * v.y + a.m[9] * v.z, a.m[2] * v.x + a.m[6] * v.y + a.m[10] * v.z}; }
inline mat4 trs(vec3 p, quat q, vec3 s = vec3(1.0f)) {
  mat3 r = toMat3(q);
  mat4 o;
  for (int c = 0; c < 3; c++) { vec3 v = r.c[c] * s[c]; o.m[c * 4] = v.x; o.m[c * 4 + 1] = v.y; o.m[c * 4 + 2] = v.z; o.m[c * 4 + 3] = 0; }
  o.m[12] = p.x; o.m[13] = p.y; o.m[14] = p.z;
  return o;
}
inline mat4 translation(vec3 p) { return trs(p, quat()); }
inline mat4 scaling(vec3 s) { return trs({0, 0, 0}, quat(), s); }
// the inverse of a turn, a move and one same scale
inline mat4 rigidInverse(const mat4& a) {
  float k = 1.0f / length2(a.col(0));
  vec3 x = a.col(0) * k, y = a.col(1) * k, z = a.col(2) * k, p = a.pos();
  mat4 o;
  o.m[0] = x.x; o.m[4] = x.y; o.m[8] = x.z; o.m[12] = -dot(x, p);
  o.m[1] = y.x; o.m[5] = y.y; o.m[9] = y.z; o.m[13] = -dot(y, p);
  o.m[2] = z.x; o.m[6] = z.y; o.m[10] = z.z; o.m[14] = -dot(z, p);
  o.m[3] = o.m[7] = o.m[11] = 0; o.m[15] = 1;
  return o;
}
inline mat4 inverse(const mat4& A) {
  const float* a = A.m;
  float b00 = a[0] * a[5] - a[1] * a[4], b01 = a[0] * a[6] - a[2] * a[4], b02 = a[0] * a[7] - a[3] * a[4], b03 = a[1] * a[6] - a[2] * a[5], b04 = a[1] * a[7] - a[3] * a[5], b05 = a[2] * a[7] - a[3] * a[6];
  float b06 = a[8] * a[13] - a[9] * a[12], b07 = a[8] * a[14] - a[10] * a[12], b08 = a[8] * a[15] - a[11] * a[12], b09 = a[9] * a[14] - a[10] * a[13], b10 = a[9] * a[15] - a[11] * a[13], b11 = a[10] * a[15] - a[11] * a[14];
  float det = b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06;
  if (det == 0) return {};
  det = 1 / det;
  mat4 r;
  float* o = r.m;
  o[0] = (a[5] * b11 - a[6] * b10 + a[7] * b09) * det; o[1] = (a[2] * b10 - a[1] * b11 - a[3] * b09) * det; o[2] = (a[13] * b05 - a[14] * b04 + a[15] * b03) * det; o[3] = (a[10] * b04 - a[9] * b05 - a[11] * b03) * det;
  o[4] = (a[6] * b08 - a[4] * b11 - a[7] * b07) * det; o[5] = (a[0] * b11 - a[2] * b08 + a[3] * b07) * det; o[6] = (a[14] * b02 - a[12] * b05 - a[15] * b01) * det; o[7] = (a[8] * b05 - a[10] * b02 + a[11] * b01) * det;
  o[8] = (a[4] * b10 - a[5] * b08 + a[7] * b06) * det; o[9] = (a[1] * b08 - a[0] * b10 - a[3] * b06) * det; o[10] = (a[12] * b04 - a[13] * b02 + a[15] * b00) * det; o[11] = (a[9] * b02 - a[8] * b04 - a[11] * b00) * det;
  o[12] = (a[5] * b07 - a[4] * b09 - a[6] * b06) * det; o[13] = (a[0] * b09 - a[1] * b07 + a[2] * b06) * det; o[14] = (a[13] * b01 - a[12] * b03 - a[14] * b00) * det; o[15] = (a[8] * b03 - a[9] * b01 + a[10] * b00) * det;
  return r;
}
// near is 1 and far away 0 (depth kept as a float loses nothing far off then); fovY in radians
inline mat4 perspective(float fovY, float aspect, float zn) {
  float f = 1.0f / std::tan(fovY / 2);
  mat4 o;
  std::memset(o.m, 0, sizeof o.m);
  o.m[0] = f / aspect; o.m[5] = f; o.m[11] = -1; o.m[14] = zn;
  return o;
}
// ...a sun's: x and y to -1..1, depth 0 (nearest the sun) to 1
inline mat4 orthographic(float l, float r, float b, float t, float zn, float zf) {
  mat4 o;
  std::memset(o.m, 0, sizeof o.m);
  o.m[0] = 2 / (r - l); o.m[5] = 2 / (t - b); o.m[10] = 1 / (zn - zf);
  o.m[12] = (l + r) / (l - r); o.m[13] = (t + b) / (b - t); o.m[14] = zn / (zn - zf); o.m[15] = 1;
  return o;
}
inline mat4 viewOf(vec3 eye, quat q) { return rigidInverse(trs(eye, q)); }
inline mat4 lookAt(vec3 eye, vec3 to, vec3 up) {
  vec3 z = normalize(eye - to), x = normalize(cross(up, z)), y = cross(z, x);
  mat4 o;
  o.m[0] = x.x; o.m[4] = x.y; o.m[8] = x.z; o.m[12] = -dot(x, eye);
  o.m[1] = y.x; o.m[5] = y.y; o.m[9] = y.z; o.m[13] = -dot(y, eye);
  o.m[2] = z.x; o.m[6] = z.y; o.m[10] = z.z; o.m[14] = -dot(z, eye);
  return o;
}

struct Box3 {
  vec3 lo{1e30f, 1e30f, 1e30f}, hi{-1e30f, -1e30f, -1e30f};
  void add(vec3 p) { lo = vmin(lo, p); hi = vmax(hi, p); }
  void add(const Box3& b) { lo = vmin(lo, b.lo); hi = vmax(hi, b.hi); }
  void grow(float r) { lo -= vec3(r); hi += vec3(r); }
  bool empty() const { return lo.x > hi.x; }
  vec3 mid() const { return (lo + hi) * 0.5f; }
  vec3 half() const { return (hi - lo) * 0.5f; }
  bool meets(const Box3& b) const { return lo.x <= b.hi.x && hi.x >= b.lo.x && lo.y <= b.hi.y && hi.y >= b.lo.y && lo.z <= b.hi.z && hi.z >= b.lo.z; }
  bool holds(vec3 p) const { return p.x >= lo.x && p.x <= hi.x && p.y >= lo.y && p.y <= hi.y && p.z >= lo.z && p.z <= hi.z; }
};

// what the eye takes in: five planes (there is no far one)
struct Frustum {
  vec4 p[5];
  void from(const mat4& vp) {
    auto row = [&](int i) { return vec4(vp.m[i], vp.m[4 + i], vp.m[8 + i], vp.m[12 + i]); };
    vec4 w = row(3);
    p[0] = w + row(0); p[1] = w - row(0); p[2] = w + row(1); p[3] = w - row(1); p[4] = w - row(2);
    for (auto& q : p) { float l = length(q.xyz()); q = q * (1 / (l > 0 ? l : 1)); }
  }
  bool sees(vec3 c, float r) const {
    for (auto& q : p) if (dot(q.xyz(), c) + q.w < -r) return false;
    return true;
  }
  bool sees(const Box3& b) const {
    vec3 c = b.mid(), h = b.half();
    for (auto& q : p) if (dot(q.xyz(), c) + q.w < -(std::fabs(q.x) * h.x + std::fabs(q.y) * h.y + std::fabs(q.z) * h.z)) return false;
    return true;
  }
};

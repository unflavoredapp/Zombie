// Pictures packed the way graphics cards read them: BC7 (colour and one more), BC5 (two numbers), BC4 (one).
#pragma once
#include "../src/base/vec.h"

struct Bits {
  u8 b[16] = {};
  int at = 0;
  void put(u32 v, int n) { for (int i = 0; i < n; i++, at++) if (v >> i & 1) b[at >> 3] |= 1 << (at & 7); }
};
// BC7's sixth mode: two ends of four channels (seven bits and one shared), sixteen steps between
inline void bc7(const u8 px[16][4], u8 out[16]) {
  static const int W[16] = {0, 4, 9, 13, 17, 21, 26, 30, 34, 38, 43, 47, 51, 55, 60, 64};
  float mean[4] = {}, cov[4][4] = {};
  for (int i = 0; i < 16; i++) for (int k = 0; k < 4; k++) mean[k] += px[i][k] / 16.0f;
  for (int i = 0; i < 16; i++) for (int a = 0; a < 4; a++) for (int b = 0; b < 4; b++) cov[a][b] += (px[i][a] - mean[a]) * (px[i][b] - mean[b]);
  float ax[4] = {1, 1, 1, 0.5f};
  for (int it = 0; it < 6; it++) {
    float n[4] = {}, l = 0;
    for (int a = 0; a < 4; a++) { for (int b = 0; b < 4; b++) n[a] += cov[a][b] * ax[b]; l = std::max(l, std::fabs(n[a])); }
    if (l < 1e-6f) break;
    for (int a = 0; a < 4; a++) ax[a] = n[a] / l;
  }
  float l2 = 0, lo = 1e9f, hi = -1e9f;
  for (float a : ax) l2 += a * a;
  for (int i = 0; i < 16; i++) { float d = 0; for (int k = 0; k < 4; k++) d += (px[i][k] - mean[k]) * ax[k]; d /= l2; lo = std::min(lo, d); hi = std::max(hi, d); }
  float e0[4], e1[4];
  for (int k = 0; k < 4; k++) { e0[k] = mean[k] + ax[k] * lo; e1[k] = mean[k] + ax[k] * hi; }
  float best = 1e30f;
  int q0[4] = {}, q1[4] = {}, bp0 = 0, bp1 = 0, bi[16] = {};
  for (int round = 0; round < 3; round++) {
    for (int p = 0; p < 4; p++) {
      int p0 = p & 1, p1 = p >> 1, a[4], b[4], idx[16];
      float A[4], D[4], err = 0;
      for (int k = 0; k < 4; k++) {
        a[k] = clampv((int)std::lround((e0[k] - p0) / 2), 0, 127); b[k] = clampv((int)std::lround((e1[k] - p1) / 2), 0, 127);
        A[k] = (float)(a[k] * 2 + p0); D[k] = (float)(b[k] * 2 + p1) - A[k];
      }
      float dd = 0;
      for (float d : D) dd += d * d;
      for (int i = 0; i < 16; i++) {
        float t = 0;
        if (dd > 0) { for (int k = 0; k < 4; k++) t += (px[i][k] - A[k]) * D[k]; t /= dd; }
        int j = clampv((int)std::lround(sat(t) * 15), 0, 15);
        float be = 1e30f;
        for (int c = std::max(0, j - 1); c <= std::min(15, j + 1); c++) {
          float e = 0;
          for (int k = 0; k < 4; k++) { float v = A[k] + D[k] * W[c] / 64 - px[i][k]; e += v * v; }
          if (e < be) { be = e; idx[i] = c; }
        }
        err += be;
      }
      if (err < best) { best = err; bp0 = p0; bp1 = p1; for (int k = 0; k < 4; k++) q0[k] = a[k], q1[k] = b[k]; std::memcpy(bi, idx, sizeof bi); }
    }
    if (best < 1) break;
    // the ends that suit these steps best
    float aa = 0, ab = 0, bb = 0, ra[4] = {}, rb[4] = {};
    for (int i = 0; i < 16; i++) {
      float t = W[bi[i]] / 64.0f, s = 1 - t;
      aa += s * s; ab += s * t; bb += t * t;
      for (int k = 0; k < 4; k++) { ra[k] += s * px[i][k]; rb[k] += t * px[i][k]; }
    }
    float det = aa * bb - ab * ab;
    if (std::fabs(det) < 1e-4f) break;
    for (int k = 0; k < 4; k++) { e0[k] = clampv((ra[k] * bb - rb[k] * ab) / det, 0.0f, 255.0f); e1[k] = clampv((rb[k] * aa - ra[k] * ab) / det, 0.0f, 255.0f); }
  }
  if (bi[0] > 7) { for (int k = 0; k < 4; k++) std::swap(q0[k], q1[k]); std::swap(bp0, bp1); for (int& i : bi) i = 15 - i; }
  Bits w;
  w.put(1u << 6, 7);
  for (int k = 0; k < 4; k++) { w.put(q0[k], 7); w.put(q1[k], 7); }
  w.put(bp0, 1); w.put(bp1, 1);
  for (int i = 0; i < 16; i++) w.put(bi[i], i ? 4 : 3);
  std::memcpy(out, w.b, 16);
}
inline void bc4(const u8 px[16], u8 out[8]) {
  int lo = 255, hi = 0;
  for (int i = 0; i < 16; i++) { lo = std::min(lo, (int)px[i]); hi = std::max(hi, (int)px[i]); }
  int bestE = 1 << 30, bh = hi, bl = lo, idx[16] = {};
  for (int in = 0; in < 3; in++) {
    int h = hi - in * (hi - lo) / 28, l = lo + in * (hi - lo) / 28, v[8];
    if (h <= l) { h = std::min(255, l + 1); if (h == l) l = h - 1; }
    v[0] = h; v[1] = l;
    for (int k = 1; k < 7; k++) v[k + 1] = ((7 - k) * h + k * l) / 7;
    int e = 0, id[16];
    for (int i = 0; i < 16; i++) { int be = 1 << 30; for (int k = 0; k < 8; k++) { int d = v[k] - px[i]; d *= d; if (d < be) { be = d; id[i] = k; } } e += be; }
    if (e < bestE) { bestE = e; bh = h; bl = l; std::memcpy(idx, id, sizeof idx); }
  }
  out[0] = (u8)bh; out[1] = (u8)bl;
  u64 b = 0;
  for (int i = 0; i < 16; i++) b |= (u64)idx[i] << (3 * i);
  for (int i = 0; i < 6; i++) out[2 + i] = (u8)(b >> (8 * i));
}

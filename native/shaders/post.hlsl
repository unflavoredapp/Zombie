// What is done to a finished picture: the dark of corners, smoothing over time, the glow of what is bright, and how it all goes onto a screen.
//! vs_5_0 screen_vs
//! ps_5_0 half_ps
//! ps_5_0 ao_ps
//! ps_5_0 aoblur_ps
//! ps_5_0 smooth_ps
//! ps_5_0 smooth_ps LOW=1
//! ps_5_0 down_ps
//! ps_5_0 down_ps FIRST=1
//! ps_5_0 quarter_ps
//! ps_5_0 up_ps
//! ps_5_0 bright_ps
//! ps_5_0 finish_ps
//! ps_5_0 finish_ps WIDER=1
//! ps_5_0 copy_ps
//! ps_5_0 blur_ps
//! ps_5_0 portrait_ps
//! ps_5_0 tally_ps
#include "common.hlsli"
Texture2D<float4> tex0 : register(t0);
Texture2D<float4> tex1 : register(t1);
Texture2D<float> depthTex : register(t2);
Texture2D<float2> moveTex : register(t3);
cbuffer Post : register(b1) {
  float4 px;        // the picture read from: a texel of it, its size
  float4 kA;        // (each pass its own)
  float4 kB;
  float4 kC;
  float4 kD;
};
struct Mid { float4 at : SV_Position; float2 uv : UV; };
Mid screen_vs(uint id : SV_VertexID) {
  Mid o;
  o.uv = float2((id << 1) & 2, id & 2);
  o.at = float4(o.uv * float2(2, -2) + float2(-1, 1), 0, 1);
  return o;
}
float4 copy_ps(Mid i) : SV_Target { return tex0.SampleLevel(smpLinear, i.uv, 0); }

// ---- how far off each half-size dot is
float half_ps(Mid i) : SV_Target {
  float4 d = float4(depthTex.SampleLevel(smpPoint, i.uv + px.xy * float2(-0.5, -0.5), 0), depthTex.SampleLevel(smpPoint, i.uv + px.xy * float2(0.5, -0.5), 0), depthTex.SampleLevel(smpPoint, i.uv + px.xy * float2(-0.5, 0.5), 0), depthTex.SampleLevel(smpPoint, i.uv + px.xy * float2(0.5, 0.5), 0));
  float m = max(max(d.x, d.y), max(d.z, d.w));
  return nearZ / max(m, 1e-6);
}
float3 spot(float2 uv, float z) { float2 q = uv * float2(2, -2) + float2(-1, 1); return float3(q.x * tanX * z, q.y * tanY * z, z); }
float ao_ps(Mid i) : SV_Target {
  float z = tex0.SampleLevel(smpPoint, i.uv, 0).r;
  if (z > 220) return 1;
  float3 p = spot(i.uv, z);
  float zl = tex0.SampleLevel(smpPoint, i.uv - float2(px.x, 0), 0).r, zr = tex0.SampleLevel(smpPoint, i.uv + float2(px.x, 0), 0).r, zt = tex0.SampleLevel(smpPoint, i.uv - float2(0, px.y), 0).r, zb = tex0.SampleLevel(smpPoint, i.uv + float2(0, px.y), 0).r;
  float3 dx = abs(zl - z) < abs(zr - z) ? p - spot(i.uv - float2(px.x, 0), zl) : spot(i.uv + float2(px.x, 0), zr) - p;
  float3 dy = abs(zt - z) < abs(zb - z) ? p - spot(i.uv - float2(0, px.y), zt) : spot(i.uv + float2(0, px.y), zb) - p;
  float3 n = normalize(cross(dy, dx));
  if (dot(n, p) > 0) n = -n;
  float R = 0.75, rad = min(R / (z * tanY * 2) * px.w, 90.0);  // in texels
  if (rad < 1.5) return 1;
  float rot = fine(i.at.xy) * PI, off = frac(rot * 7.13 + 0.31), sum = 0;
  float3 v = normalize(-p);
  [unroll] for (int s = 0; s < 2; s++) {
    float a = rot + s * PI * 0.5;
    float2 w;
    sincos(a, w.y, w.x);
    float3 sd = float3(w.x, -w.y, 0), side = sd - v * dot(sd, v), axis = normalize(cross(sd, v)), np = n - axis * dot(n, axis);
    float nl = length(np) + 1e-4, g = sign(dot(side, np)) * acos(clamp(dot(np, v) / nl, -1, 1));
    float2 hz = float2(cos(g - PI * 0.5), cos(g + PI * 0.5));
    [unroll] for (int k = 0; k < 4; k++) {
      float t = sq((k + off) / 4.0) * rad + 1.0;
      float2 o = w * t * px.xy;
      float3 a1 = spot(i.uv + o, tex0.SampleLevel(smpPoint, i.uv + o, 0).r) - p, a2 = spot(i.uv - o, tex0.SampleLevel(smpPoint, i.uv - o, 0).r) - p;
      float l1 = length(a1), l2 = length(a2);
      hz.y = max(hz.y, lerp(-1, dot(a1, v) / l1, saturate(2 - 2 * l1 / R)));
      hz.x = max(hz.x, lerp(-1, dot(a2, v) / l2, saturate(2 - 2 * l2 / R)));
    }
    float h0 = -acos(clamp(hz.x, -1, 1)), h1 = acos(clamp(hz.y, -1, 1));
    h0 = g + max(h0 - g, -PI * 0.5); h1 = g + min(h1 - g, PI * 0.5);
    float c = cos(g), q = sin(g);
    sum += nl * 0.25 * ((-cos(2 * h0 - g) + c + 2 * h0 * q) + (-cos(2 * h1 - g) + c + 2 * h1 * q));
  }
  float ao = saturate(sum * 0.5);
  return lerp(1, pow(ao, 1.25), saturate((rad - 1.5) / 3));
}
float aoblur_ps(Mid i) : SV_Target {
  float z = tex1.SampleLevel(smpPoint, i.uv, 0).r, sum = 0, w = 0;
  [unroll] for (int y = -1; y <= 2; y++) [unroll] for (int x = -1; x <= 2; x++) {
    float2 q = i.uv + (float2(x, y) - 0.5) * px.xy;
    float d = tex1.SampleLevel(smpPoint, q, 0).r, k = saturate(1 - abs(d - z) / (0.06 * z + 0.02)) + 1e-3;
    sum += tex0.SampleLevel(smpPoint, q, 0).r * k; w += k;
  }
  return sum / w;
}

// ---- smoothing over time: this frame laid over the ones before it, each where it was then
float3 toY(float3 c) { return float3(dot(c, float3(0.25, 0.5, 0.25)), dot(c, float3(0.5, 0, -0.5)), dot(c, float3(-0.25, 0.5, -0.25))); }
float3 fromY(float3 c) { return float3(c.x + c.y - c.z, c.x + c.z, c.x - c.y - c.z); }
float3 tame(float3 c) { return c / (1 + luma(c)); }
float3 wild(float3 c) { return c / max(1 - luma(c), 1e-3); }
float4 smooth_ps(Mid i) : SV_Target {
  float2 uv = i.uv;
#ifdef LOW
  // the same with a third of the reading: seven of the nine depths in two goes, five of the nine colours, the picture before read plainly
  float4 ga = depthTex.GatherRed(smpPoint, uv - px.xy * 0.5), gb = depthTex.GatherRed(smpPoint, uv + px.xy * 0.5);   // (each: left below, right below, right above, left above)
  float2 best_ = 0;
  float bd_ = ga.y;
  if (ga.x > bd_) { bd_ = ga.x; best_ = float2(-1, 0); }
  if (ga.z > bd_) { bd_ = ga.z; best_ = float2(0, -1); }
  if (ga.w > bd_) { bd_ = ga.w; best_ = float2(-1, -1); }
  if (gb.x > bd_) { bd_ = gb.x; best_ = float2(0, 1); }
  if (gb.y > bd_) { bd_ = gb.y; best_ = float2(1, 1); }
  if (gb.z > bd_) { bd_ = gb.z; best_ = float2(1, 0); }
  best_ *= px.xy;
  float2 go = moveTex.SampleLevel(smpPoint, uv + best_, 0);
  if (go.x > 5) {
    float4 w = mul(invViewProj, float4((uv + best_) * float2(2, -2) + float2(-1, 1), max(bd_, 1e-7), 1));
    float4 q = mul(lastViewProj, w / w.w), r = mul(viewProjSteady, w / w.w);
    go = (q.xy / q.w - r.xy / r.w) * float2(0.5, -0.5);
  }
  float3 s0 = toY(tame(max(tex0.SampleLevel(smpPoint, uv, 0).rgb, 0))), s1 = toY(tame(max(tex0.SampleLevel(smpPoint, uv + float2(0, -px.y), 0).rgb, 0))), s2 = toY(tame(max(tex0.SampleLevel(smpPoint, uv + float2(0, px.y), 0).rgb, 0))), s3 = toY(tame(max(tex0.SampleLevel(smpPoint, uv + float2(-px.x, 0), 0).rgb, 0))), s4 = toY(tame(max(tex0.SampleLevel(smpPoint, uv + float2(px.x, 0), 0).rgb, 0)));
  float3 cc = s0 * kB.x + s1 * kB.y + s2 * kB.z + s3 * kB.w + s4 * kC.x;    // (how much each counts, by this frame's nudge: they come to 1)
  float3 a1 = (s0 + s1 + s2 + s3 + s4) * 0.2, dv = sqrt(max((s0 * s0 + s1 * s1 + s2 * s2 + s3 * s3 + s4 * s4) * 0.2 - a1 * a1, 0)) * 1.35;
  float2 from = uv + go;
  if (any(from < 0) || any(from > 1) || kA.x > 0.5) return float4(wild(fromY(cc)), 1);
  float3 hh = toY(tame(max(tex1.SampleLevel(smpLinear, from, 0).rgb, 0) * kA.y)), oo = hh - a1, uu = abs(oo / (dv + 1e-5));
  float kk = max(uu.x, max(uu.y, uu.z));
  if (kk > 1) hh = a1 + oo / kk;
  return float4(wild(fromY(lerp(hh, cc, lerp(0.085, 0.24, saturate(length(go * px.zw) / 30))))), 1);
#else
  // (whatever is nearest round here decides how it moved: its edge goes with it)
  float2 best = 0;
  float bd = -1;
  [unroll] for (int y = -1; y <= 1; y++) [unroll] for (int x = -1; x <= 1; x++) { float2 o = float2(x, y) * px.xy; float d = depthTex.SampleLevel(smpPoint, uv + o, 0); if (d > bd) { bd = d; best = o; } }
  float2 mv = moveTex.SampleLevel(smpPoint, uv + best, 0);
  if (mv.x > 5) {
    float4 w = mul(invViewProj, float4((uv + best) * float2(2, -2) + float2(-1, 1), max(bd, 1e-7), 1));
    float4 q = mul(lastViewProj, w / w.w), r = mul(viewProjSteady, w / w.w);
    mv = (q.xy / q.w - r.xy / r.w) * float2(0.5, -0.5);
  }
  float3 c = 0, lo = 1e9, hi = -1e9, m1 = 0, m2 = 0;
  float ws = 0;
  [unroll] for (int y2 = -1; y2 <= 1; y2++) [unroll] for (int x2 = -1; x2 <= 1; x2++) {
    float3 s = toY(tame(max(tex0.SampleLevel(smpPoint, uv + float2(x2, y2) * px.xy, 0).rgb, 0)));
    float2 d = float2(x2, y2) - nudge;
    float w = exp(-2.2 * dot(d, d));
    c += s * w; ws += w; m1 += s; m2 += s * s;
  }
  c /= ws;
  m1 /= 9; m2 /= 9;
  float3 sd = sqrt(max(m2 - m1 * m1, 0)) * 1.2;
  lo = m1 - sd; hi = m1 + sd;
  float2 was = uv + mv;
  if (any(was < 0) || any(was > 1) || kA.x > 0.5) return float4(wild(fromY(c)), 1);
  // the picture before, read sharply (Catmull-Rom, five reads)
  float2 p = was * px.zw, t1 = floor(p - 0.5) + 0.5, f = p - t1;
  float2 w0 = f * (-0.5 + f * (1 - 0.5 * f)), w1 = 1 + f * f * (-2.5 + 1.5 * f), w2 = f * (0.5 + f * (2 - 1.5 * f)), w3 = f * f * (-0.5 + 0.5 * f), w12 = w1 + w2;
  float2 t0 = (t1 - 1) * px.xy, t3 = (t1 + 2) * px.xy, t12 = (t1 + w2 / w12) * px.xy;
  float3 h = tex1.SampleLevel(smpLinear, float2(t12.x, t0.y), 0).rgb * (w12.x * w0.y) + tex1.SampleLevel(smpLinear, float2(t0.x, t12.y), 0).rgb * (w0.x * w12.y) + tex1.SampleLevel(smpLinear, t12, 0).rgb * (w12.x * w12.y) + tex1.SampleLevel(smpLinear, float2(t3.x, t12.y), 0).rgb * (w3.x * w12.y) + tex1.SampleLevel(smpLinear, float2(t12.x, t3.y), 0).rgb * (w12.x * w3.y);
  float wh = w12.x * w0.y + w0.x * w12.y + w12.x * w12.y + w3.x * w12.y + w12.x * w3.y;
  h = toY(tame(max(h / wh, 0) * kA.y));  // (kA.y: how much brighter it is exposed now)
  float3 mid = (lo + hi) * 0.5, ext = (hi - lo) * 0.5 + 1e-5, o = h - mid, u = abs(o / ext);
  float k = max(u.x, max(u.y, u.z));
  if (k > 1) h = mid + o / k;
  float move = length(mv * px.zw), a = lerp(0.075, 0.2, saturate(move / 40));
  return float4(wild(fromY(lerp(h, c, a))), 1);
#endif
}

// ---- does this card draw what it should? A dot for each hundredth of the picture: does something stand there, has it no light at all, is its light no number
float4 tally_ps(Mid i) : SV_Target {
  int3 p = int3(i.uv * px.zw, 0);
  float d = depthTex.Load(p);
  float3 c = tex0.Load(p).rgb;
  bool odd = any((asuint(c) & 0x7f800000u) == 0x7f800000u);
  return float4(d > 0 ? 1 : 0, d > 0 && !odd && dot(c, 1) <= 0 ? 1 : 0, odd ? 1 : 0, 1);
}

// ---- the glow round what is bright
float4 down_ps(Mid i) : SV_Target {
  float2 p = px.xy;
#define S(x, y) tex0.SampleLevel(smpLinear, i.uv + float2(x, y) * p, 0).rgb
  float3 a = S(-2, -2), b = S(0, -2), c = S(2, -2), d = S(-2, 0), e = S(0, 0), f = S(2, 0), g = S(-2, 2), h = S(0, 2), j = S(2, 2), k = S(-1, -1), l = S(1, -1), m = S(-1, 1), n = S(1, 1);
#ifdef FIRST
  float3 q0 = (k + l + m + n) * 0.25, q1 = (a + b + d + e) * 0.25, q2 = (b + c + e + f) * 0.25, q3 = (d + e + g + h) * 0.25, q4 = (e + f + h + j) * 0.25;
  float w0 = 0.5 / (1 + luma(q0)), w1 = 0.125 / (1 + luma(q1)), w2 = 0.125 / (1 + luma(q2)), w3 = 0.125 / (1 + luma(q3)), w4 = 0.125 / (1 + luma(q4));
  float3 o = (q0 * w0 + q1 * w1 + q2 * w2 + q3 * w3 + q4 * w4) / (w0 + w1 + w2 + w3 + w4);
  return float4(min(o, 60), 1);
#else
  return float4((k + l + m + n) * 0.125 + (a + c + g + j) * 0.03125 + (b + d + f + h) * 0.0625 + e * 0.125, 1);
#endif
}
// (a quick one: straight to a quarter of the size, four looks at four dots each)
float4 quarter_ps(Mid i) : SV_Target {
  float2 p = px.xy;
  float3 a = S(-1, -1), b = S(1, -1), c = S(-1, 1), d = S(1, 1);
  float wa = 1 / (1 + luma(a)), wb = 1 / (1 + luma(b)), wc = 1 / (1 + luma(c)), wd = 1 / (1 + luma(d));
  return float4(min((a * wa + b * wb + c * wc + d * wd) / (wa + wb + wc + wd), 60), 1);
}
float4 up_ps(Mid i) : SV_Target {
  float2 p = px.xy;
  float3 s = S(-1, -1) + S(1, -1) + S(-1, 1) + S(1, 1) + (S(0, -1) + S(-1, 0) + S(1, 0) + S(0, 1)) * 2 + S(0, 0) * 4;
  return float4(s / 16 * kA.x, 1);
}
// how bright it is on the whole: what lies in the middle counts for most
float bright_ps(Mid i) : SV_Target {
  float sum = 0, w = 0;
  [unroll] for (int y = 0; y < 8; y++) [unroll] for (int x = 0; x < 8; x++) {
    float2 q = (float2(x, y) + 0.5) / 8;
    float k = exp(-dot((q - 0.5) * 2.2, (q - 0.5) * 2.2));
    sum += log(max(luma(tex0.SampleLevel(smpLinear, q, 0).rgb), 1e-4)) * k; w += k;
  }
  return sum / w;
}
float4 blur_ps(Mid i) : SV_Target {
  float3 s = tex0.SampleLevel(smpLinear, i.uv, 0).rgb * 0.227027;
  float2 d = kA.xy;
  s += (tex0.SampleLevel(smpLinear, i.uv + d * 1.3846, 0).rgb + tex0.SampleLevel(smpLinear, i.uv - d * 1.3846, 0).rgb) * 0.316216;
  s += (tex0.SampleLevel(smpLinear, i.uv + d * 3.2308, 0).rgb + tex0.SampleLevel(smpLinear, i.uv - d * 3.2308, 0).rgb) * 0.070270;
  return float4(s, 1);
}

// ---- onto the screen
// a straight middle, a soft foot, a long shoulder (after Uchimura); the brightest go towards white
float3 film(float3 x) {
  const float a = 1.05, m = 0.25, l = 0.38, c = 1.18;
  float l0 = (1 - m) * l / a, S0 = m + l0, S1 = m + a * l0, C2 = a / (1 - S1);
  float3 w0 = 1 - smoothstep(0, m, x), w2 = step(m + l0, x), w1 = 1 - w0 - w2;
  float3 T = m * pow(max(x, 0) / m, c), S = 1 - (1 - S1) * exp(-C2 * (x - S0)), L = m + a * (x - m);
  return saturate(T * w0 + L * w1 + S * w2);
}
float4 finish_ps(Mid i) : SV_Target {
  float2 uv = i.uv;
  // kA: glow, vignette, sharpness, grain | kB: hurt (red), flash (white), colour left, fade to black | kC: a tint, contrast
#ifdef WIDER
  // from a smaller picture to a larger: read through a curve that keeps its edges (Catmull-Rom, a little steeper)
  float3 c;
  {
    const float A = 0.72;
    float2 p = uv * px.zw, t1 = floor(p - 0.5) + 0.5, f = p - t1, f2 = f * f, f3 = f2 * f;
    float2 w0 = A * (-f + 2 * f2 - f3), w1 = 1 + (A - 3) * f2 + (2 - A) * f3, w2 = A * f + (3 - 2 * A) * f2 + (A - 2) * f3, w3 = A * (f3 - f2), w12 = w1 + w2;
    float2 t0 = (t1 - 1) * px.xy, t3 = (t1 + 2) * px.xy, t12 = (t1 + w2 / w12) * px.xy;
    float3 m = tex0.SampleLevel(smpLinear, t12, 0).rgb, u = tex0.SampleLevel(smpLinear, float2(t12.x, t0.y), 0).rgb, d = tex0.SampleLevel(smpLinear, float2(t12.x, t3.y), 0).rgb, l = tex0.SampleLevel(smpLinear, float2(t0.x, t12.y), 0).rgb, r = tex0.SampleLevel(smpLinear, float2(t3.x, t12.y), 0).rgb;
    float km = w12.x * w12.y, ku = w12.x * w0.y, kd = w12.x * w3.y, kl = w0.x * w12.y, kr = w3.x * w12.y;
    c = (m * km + u * ku + d * kd + l * kl + r * kr) / (km + ku + kd + kl + kr);
    // (never past what lies round it: no bright rims)
    c = clamp(c, min(m, min(min(u, d), min(l, r))) * 0.92, max(m, max(max(u, d), max(l, r))) * 1.08);
  }
#else
  float3 c = tex0.SampleLevel(smpLinear, uv, 0).rgb;
  if (kA.z > 0) {
    float3 n = tex0.SampleLevel(smpLinear, uv + float2(0, -px.y), 0).rgb, s = tex0.SampleLevel(smpLinear, uv + float2(0, px.y), 0).rgb, w = tex0.SampleLevel(smpLinear, uv + float2(-px.x, 0), 0).rgb, e = tex0.SampleLevel(smpLinear, uv + float2(px.x, 0), 0).rgb;
    float3 lo = min(c, min(min(n, s), min(w, e))), hi = max(c, max(max(n, s), max(w, e)));
    float amp = sqrt(saturate(min(luma(lo), 2 - min(luma(hi), 2)) / max(luma(hi), 1e-3)));
    float k = -amp * lerp(0.08, 0.2, kA.z);
    c = max((c + (n + s + w + e) * k) / (1 + 4 * k), 0);
  }
#endif
  c = lerp(c, tex1.SampleLevel(smpLinear, uv, 0).rgb, kA.x);
  float2 q = (uv - 0.5) * float2(1.05, 0.95);
  float vig = 1 - kA.y * smoothstep(0.12, 0.62, dot(q, q));
  c *= vig * kC.rgb;
  float top = max(c.r, max(c.g, c.b));
  c = lerp(c, top.xxx, saturate(1 - 1 / (1 + 0.10 * max(top - 0.7, 0))));
  c = film(c);
  float g = luma(c);
  c = lerp(g.xxx, c, 0.98 * kB.z);
  c = saturate((c - 0.2) * kC.w + 0.2);
  float edge = smoothstep(0.08, 0.5, dot(q, q));
  c = lerp(c, float3(0.42, 0.015, 0.01), saturate(kB.x * edge * 1.3));
  c = lerp(c, 1, kB.y);
  c *= 1 - kB.w;
  c = toScr(c);
  c += (fine(i.at.xy) - 0.5) * (kA.w + 1.0 / 255);
  return float4(c, 1);
}

// a thing by itself, drawn twice as fine as it is shown: brought down to size, as a screen shows it, its edges left clear
float4 portrait_ps(Mid i) : SV_Target {
  int2 p = int2(i.at.xy) * 2;
  float4 sum = 0;
  [unroll] for (int y = 0; y < 2; y++) [unroll] for (int x = 0; x < 2; x++) { float4 t = tex0.Load(int3(p + int2(x, y), 0)); sum += float4(toScr(film(t.rgb)) * t.a, t.a); }
  return float4(sum.rgb / max(sum.a, 1e-4), sum.a * 0.25);
}

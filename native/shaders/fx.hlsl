// Smoke, dust, sparks, flashes, streaks of light, and what is left on walls.
//! vs_5_0 fx_vs
//! ps_5_0 fx_ps
//! ps_5_0 streak_ps
//! ps_5_0 mark_ps
#include "common.hlsli"
Texture2D<float4> sheet : register(t0);
Texture2D<float> depthTex : register(t1);
// a blast and puffs of dust as they were worked out (tools/smoke.cpp): how each dot takes light from the right, the left, above | how much there is;
// from below, from the front | how much of it is earth | how hot
Texture2D<float4> burstA : register(t2);
Texture2D<float4> burstB : register(t3);
Texture2D<float4> puffA : register(t4);
Texture2D<float4> puffB : register(t5);
struct In {
  float4 at : AT;        // where, how large
  float4 way : WAY;      // along (a streak, a mark: which way it faces), how it is turned
  float4 col : COL;      // its colour; how much of it there is
  float4 light : LIT;    // the light on it; how much of the sun
  float4 kind : KIND;    // which picture (from 64: how far into the blast, from 192: into a puff), how much it shines, how soft against what is behind it, 0 a puff 1 a streak 2 a mark
  uint id : SV_VertexID;
};
struct Mid {
  float4 at : SV_Position;
  float3 wp : WP;
  float2 uv : UV;
  float2 c : C;
  nointerpolation float4 col : COL;
  nointerpolation float4 light : LIT;
  nointerpolation float4 kind : KIND;
  nointerpolation float2 turn : TURN;
};
Mid fx_vs(In i) {
  Mid o;
  float2 c = float2(i.id & 1, i.id >> 1) * 2 - 1;
  float3 wp;
  float s, k;
  sincos(i.way.w, s, k);
  if (i.kind.w > 1.5) {
    // laid on a wall: its own two sides
    float3 n = i.way.xyz, t = abs(n.y) > 0.9 ? float3(1, 0, 0) : normalize(cross(float3(0, 1, 0), n)), b = cross(n, t);
    float2 r = float2(c.x * k - c.y * s, c.x * s + c.y * k);
    wp = i.at.xyz + (t * r.x + b * r.y) * i.at.w + n * 0.003;
  } else if (i.kind.w > 0.5) {
    // drawn out along its way, turned to the eye
    float3 v = i.at.xyz - eye, l = i.way.xyz, side = normalize(cross(l, v) + 1e-6);
    wp = i.at.xyz + l * (c.y * 0.5) + side * c.x * i.at.w;
  } else {
    float2 r = float2(c.x * k - c.y * s, c.x * s + c.y * k);
    wp = i.at.xyz + (eyeRight * r.x + eyeUp * r.y) * i.at.w;
  }
  o.wp = wp;
  o.at = mul(viewProj, float4(wp, 1));
  if (i.kind.w > 1.5) o.at.z += 0.00004 * o.at.w + 0.0001 * nearZ;  // (just in front of what it lies on)
  float2 uv = c * float2(0.5, -0.5) + 0.5, cell = float2(fmod(i.kind.x, 4), floor(i.kind.x / 4));
  o.uv = (cell + clamp(uv, 0.012, 0.988)) * float2(0.25, 0.2);
  o.c = float2(i.kind.x > 60 && i.kind.z < 0 ? -c.x : c.x, c.y);  // (shown the other way round)
  o.col = i.col; o.light = i.light; o.kind = i.kind; o.turn = float2(s, k);
  return o;
}
float behind(Mid i, float soft) {
  float d = depthTex.Load(int3(i.at.xy, 0));
  float z = nearZ / max(d, 1e-7), me = dot(i.wp - eye, eyeFwd);
  return saturate((z - me) / max(soft, 0.01)) * saturate((me - 0.12) * 4);
}
// what was worked out, played back: two pictures of it mixed, lit from where the light comes now
float4 played(Mid i) {
  bool burst = i.kind.x < 160;
  float f = i.kind.x - (burst ? 64 : 192), f0 = floor(f), k = f - f0, last = burst ? 63 : f0 < 32 ? 31 : 63, f1 = min(f0 + 1, last);
  float2 c = i.c * float2(0.5, -0.5) + 0.5, u0 = (float2(fmod(f0, 8), floor(f0 / 8)) + c) / 8, u1 = (float2(fmod(f1, 8), floor(f1 / 8)) + c) / 8, gx = ddx(c) / 8, gy = ddy(c) / 8;
  float4 a, b;
  [branch] if (burst) {
    a = lerp(burstA.SampleGrad(smpLinear, u0, gx, gy), burstA.SampleGrad(smpLinear, u1, gx, gy), k);
    b = lerp(burstB.SampleGrad(smpLinear, u0, gx, gy), burstB.SampleGrad(smpLinear, u1, gx, gy), k);
  } else {
    a = lerp(puffA.SampleGrad(smpLinear, u0, gx, gy), puffA.SampleGrad(smpLinear, u1, gx, gy), k);
    b = lerp(puffB.SampleGrad(smpLinear, u0, gx, gy), puffB.SampleGrad(smpLinear, u1, gx, gy), k);
    b.a = 0;
  }
  float here = behind(i, abs(i.kind.z)), thick = a.a * i.col.a, hot = b.a * b.a * 4 * i.kind.y;
  clip((thick + hot) * here - 0.002);
  float back = lerp(0.8, 0.05, a.a);
  float3 al = burst ? lerp(float3(0.042, 0.040, 0.038), i.col.rgb, b.b) : i.col.rgb;
  float3 v = normalize(eye - i.wp);
  #define SIDE(l, out) { float3 q = float3(dot(eyeRight, l), dot(eyeUp, l), -dot(eyeFwd, l)); q.xy = float2(q.x * i.turn.y + q.y * i.turn.x, q.y * i.turn.y - q.x * i.turn.x); if (i.kind.z < 0) q.x = -q.x; float3 w = q * q; out = w.x * (q.x > 0 ? a.r : a.g) + w.y * (q.y > 0 ? a.b : b.r) + w.z * (q.z > 0 ? b.g : back); }
  float s;
  float3 light = i.light.rgb * (a.b * 0.42 + b.g * 0.24 + (a.r + a.g) * 0.14 + b.r * 0.10) * 1.15;
  if (i.light.w > 0.01 && dot(sunCol, 1) > 0) { SIDE(sunDir, s); float ahead = saturate(dot(-v, sunDir)); light += sunCol * sunAt(i.wp, v, i.at.xy, i.light.w) * s * (0.30 + 0.5 * ahead * ahead * ahead * ahead); }
  for (uint n = 0; n < lights; n++) { float3 l = lightAt[n].xyz - i.wp; float d2 = dot(l, l), r = lightAt[n].w; if (d2 < r * r) { l /= sqrt(max(d2, 1e-4)); SIDE(l, s); light += lightCol[n].rgb * sq(saturate(1 - sq(d2 / (r * r)))) / max(d2, 0.6) * s * 0.30; } }
  float3 col = fogged(al * light, i.wp) * expose * thick;
  // what burns in it: red where it dies, orange, white where it is hottest
  col += (float3(1.0, 0.28, 0.045) * hot * 1.8 + float3(0.9, 0.55, 0.20) * hot * hot * 0.42) * i.col.a;
  return float4(col, thick) * here;
}
float4 fx_ps(Mid i) : SV_Target {
  [branch] if (i.kind.x > 60) return played(i);
  float4 t = sheet.Sample(smpLinear, i.uv);
  float a = t.a * i.col.a * behind(i, i.kind.z);
  clip(a - 0.002);
  // (which way this bit of it faces, turned as the puff is)
  float2 q = (t.xy * 2 - 1) * 0.8;
  q = float2(q.x * i.turn.y - q.y * i.turn.x, q.x * i.turn.x + q.y * i.turn.y);
  float3 n = normalize(eyeRight * q.x + eyeUp * q.y - eyeFwd * 0.75);
  float3 v = normalize(eye - i.wp);
  float sun = i.light.w * (dot(sunCol, 1) > 0 ? sunAt(i.wp, v, i.at.xy, 1) : 0);
  float wrap_ = saturate(dot(n, sunDir) * 0.55 + 0.45), through = pow(saturate(dot(-v, sunDir)), 6) * (1 - t.b) * 1.2;
  float3 c = i.col.rgb * (i.light.rgb * (1.05 + 0.35 * n.y) + sunCol * sun * (wrap_ * 0.30 + through * 0.18)) * (0.62 + 0.45 * t.b);
  for (uint k = 0; k < lights; k++) { float3 l = lightAt[k].xyz - i.wp; float d2 = dot(l, l), r = lightAt[k].w; if (d2 < r * r) c += i.col.rgb * lightCol[k].rgb * sq(saturate(1 - sq(d2 / (r * r)))) / max(d2, 0.15) * 0.18; }
  c = fogged(c, i.wp) * expose;
  // what burns in it: white where it is thickest, then yellow, red, and out
  float hot = i.kind.y * saturate(t.b * 1.25 - 0.1);
  c += float3(1.0, 0.42, 0.10) * hot + float3(0.5, 0.5, 0.32) * hot * hot * 0.35;
  return float4(c * a, a * (1 - saturate(i.kind.y * 0.12)));
}
float4 streak_ps(Mid i) : SV_Target {
  float w = saturate(1 - abs(i.c.x)), e = saturate(1 - abs(i.c.y));
  float a = w * w * smoothstep(0, 0.35, e) * i.col.a * behind(i, 0.05);
  return float4(i.col.rgb * a * i.kind.y, 0);
}
float4 mark_ps(Mid i) : SV_Target {
  float4 t = sheet.Sample(smpAniso, i.uv);
  float d = depthTex.Load(int3(i.at.xy, 0)), z = nearZ / max(d, 1e-7), me = dot(i.wp - eye, eyeFwd);
  float a = t.a * i.col.a * step(abs(z - me), 0.05 + me * 0.004) ;
  clip(a - 0.004);
  float3 n = normalize(cross(ddy(i.wp), ddx(i.wp)));
  if (dot(n, eye - i.wp) < 0) n = -n;
  float3 al = t.rgb * t.rgb * i.col.rgb;
  float3 c = al * (i.light.rgb + sunCol * saturate(dot(n, sunDir)) / PI * sunAt(i.wp, n, i.at.xy, i.light.w));
  Skin s;
  s.albedo = al; s.rough = 0.8; s.n = n; s.metal = 0; s.f0 = 0.03; s.ao = 1;
  c += lampsOn(s, normalize(eye - i.wp), i.wp);
  return float4(fogged(c, i.wp) * expose * a, a);
}

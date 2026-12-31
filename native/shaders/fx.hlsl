// Smoke, dust, sparks, flashes, streaks of light, and what is left on walls.
//! vs_5_0 fx_vs
//! ps_5_0 fx_ps
//! ps_5_0 streak_ps
//! ps_5_0 glow_ps
//! ps_5_0 mark_ps
//! vs_5_0 shard_vs
//! ps_5_0 shard_ps
//! vs_5_0 craze_vs
//! ps_5_0 craze_ps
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
// the light it hangs in: the place's own, and what the sky gives now
float3 lightOn(Mid i) { return i.light.rgb * houseAt(i.wp) + (storm > 0.5 ? skyNow.rgb * sq(i.light.w) : 0); }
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
  float3 light = lightOn(i) * (a.b * 0.42 + b.g * 0.24 + (a.r + a.g) * 0.14 + b.r * 0.10) * 1.15;
  if (i.light.w > 0.01 && dot(sunCol, 1) > 0) { SIDE(sunDir, s); float ahead = saturate(dot(-v, sunDir)); light += sunCol * sunAt(i.wp, v, i.at.xy, i.light.w) * s * (0.30 + 0.5 * ahead * ahead * ahead * ahead); }
  for (uint n = 0; n < lights; n++) { float3 l = lightAt[n].xyz - i.wp; float d2 = dot(l, l), r = lightAt[n].w; if (d2 < r * r) { l /= sqrt(max(d2, 1e-4)); SIDE(l, s); light += lightCol[n].rgb * sq(saturate(1 - sq(d2 / (r * r)))) / max(d2, 0.6) * s * 0.30; } }
  float3 col = fogged(al * light, i.wp) * expose * thick;
  // what burns in it: red where it dies, orange, white where it is hottest
  col += (float3(1.0, 0.28, 0.045) * hot * 1.8 + float3(0.9, 0.55, 0.20) * hot * hot * 0.42) * i.col.a;
  return sane(float4(col, thick) * here);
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
  float3 c = i.col.rgb * (lightOn(i) * (1.05 + 0.35 * n.y) + sunCol * sun * (wrap_ * 0.30 + through * 0.18)) * (0.62 + 0.45 * t.b);
  for (uint k = 0; k < lights; k++) { float3 l = lightAt[k].xyz - i.wp; float d2 = dot(l, l), r = lightAt[k].w; if (d2 < r * r) c += i.col.rgb * lightCol[k].rgb * sq(saturate(1 - sq(d2 / (r * r)))) / max(d2, 0.15) * 0.18; }
  c = fogged(c, i.wp) * expose;
  // what burns in it: white where it is thickest, then yellow, red, and out
  float hot = i.kind.y * saturate(t.b * 1.25 - 0.1);
  c += float3(1.0, 0.42, 0.10) * hot + float3(0.5, 0.5, 0.32) * hot * hot * 0.35;
  return sane(float4(c * a, a * (1 - saturate(i.kind.y * 0.12))));
}
// what is too bright to look into, and the air round it: white in its middle, its own colour outside. (soft below 0: whatever is before it, it shines over)
float4 glow_ps(Mid i) : SV_Target {
  float r2 = dot(i.c, i.c);
  clip(1 - r2);
  float3 c = i.col.rgb * (sq(1 - r2) * 0.09 + exp(-r2 * 8) * 0.55 * (1 - r2)) + lerp(i.col.rgb, 1, 0.8) * exp(-r2 * 60) * 5;
  return sane(float4(c * (i.col.a * i.kind.y * (i.kind.z < 0 ? 1 : behind(i, i.kind.z))), 0));
}
float4 streak_ps(Mid i) : SV_Target {
  float w = saturate(1 - abs(i.c.x)), e = saturate(1 - abs(i.c.y));
  float a = w * w * smoothstep(0, 0.35, e) * i.col.a * behind(i, 0.05);
  return sane(float4(i.col.rgb * a * i.kind.y, 0));
}
float4 mark_ps(Mid i) : SV_Target {
  float4 t = sheet.Sample(smpAniso, i.uv);
  float d = depthTex.Load(int3(i.at.xy, 0)), z = nearZ / max(d, 1e-7), me = dot(i.wp - eye, eyeFwd);
  float a = t.a * i.col.a * step(abs(z - me), 0.05 + me * 0.004) ;
  clip(a - 0.004);
  float3 n = normalize(cross(ddy(i.wp), ddx(i.wp)));
  if (dot(n, eye - i.wp) < 0) n = -n;
  float3 al = t.rgb * t.rgb * i.col.rgb;
  float3 c = al * (lightOn(i) + sunCol * saturate(dot(n, sunDir)) / PI * sunAt(i.wp, n, i.at.xy, i.light.w));
  Skin s;
  s.albedo = al; s.rough = 0.8; s.n = n; s.metal = 0; s.f0 = 0.03; s.ao = 1;
  c += lampsOn(s, normalize(eye - i.wp), i.wp);
  return sane(float4(fogged(c, i.wp) * expose * a, a));
}

// ---------------------------------------------------------------- a pane that has gone: every splinter of it on its own way down. Nothing of that is worked out
// anywhere but here: from how long ago it broke
cbuffer Shards : register(b1) {
  float4 sMid[48];    // where its middle was; how long ago
  float4 sU[48];      // its one half side; the height they fall to
  float4 sV[48];      // the other; a number of its own
  float4 sWay[48];    // the way they were thrown, how fast; how many there are of them
  float4 sHit[48];    // where it was struck; how much of the sky is on it
  float4 sLit[48];    // the light there; how long they lie
};
#define EACH 320
float3 hash33(float3 p) { p = frac(p * float3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return frac((p.xxy + p.yxx) * p.zyx); }
struct ShardMid { float4 at : SV_Position; float3 wp : WP; float3 n : N; float2 e : E; nointerpolation float4 light : LIT; nointerpolation float2 h : H; };
float3 turned(float3 v, float3 axis, float a) { float s, c; sincos(a, s, c); return v * c + cross(axis, v) * s + axis * (dot(axis, v) * (1 - c)); }
ShardMid shard_vs(uint v : SV_VertexID, uint id : SV_InstanceID) {
  ShardMid o = (ShardMid)0;
  uint b = id / EACH, k = id % EACH;
  o.at = float4(0, 0, -1, 1);
  if (k >= (uint)sWay[b].w) return o;
  float seed = sV[b].w;
  float3 h = hash33(float3(k * 0.731 + 1, seed, 3.1)), g = hash33(float3(k * 1.173 + 7, seed + 11, 5.7)), f = hash33(float3(k * 0.377 + 13, seed + 23, 1.9));
  float2 q = h.xy * 2 - 1;
  float3 U = sU[b].xyz, V = sV[b].xyz, N = normalize(cross(U, V)), p0 = sMid[b].xyz + U * q.x + V * q.y;
  // (the crack runs from where it was struck: what is further off lets go later)
  float far = distance(p0, sHit[b].xyz), t = sMid[b].w - far / 15 - f.x * 0.05;
  float size = lerp(0.018, 0.10, h.z * h.z * h.z) * (f.y < 0.08 ? 1.8 : 1) * smoothstep(0, 0.02, t) * saturate((sLit[b].w - sMid[b].w) * 1.2);
  if (t <= 0 || size <= 0.0005) return o;
  float push = exp(-far * 0.75);
  float3 vel = sWay[b].xyz * (0.10 + (0.35 + 0.9 * g.x) * push) + (g - 0.5) * float3(1.0, 0.8, 1.0) * (0.5 + 1.6 * push) + N * ((f.z - 0.5) * 0.7);
  float C = max(0, p0.y - sU[b].w), T = (vel.y + sqrt(vel.y * vel.y + 4 * 5.4 * C)) / (2 * 5.4), t1 = min(t, T);
  float3 p = p0 + vel * t1;
  p.y -= 5.4 * t1 * t1;
  // it strikes the floor, hops once and lies
  float on = max(0, t - T), hop = 0.5 + 1.2 * g.z, tb = min(on, hop / 5.4);
  p += float3(vel.x, 0, vel.z) * 0.22 * (1 - exp(-on * 7));
  p.y = max(p.y, sU[b].w) + hop * tb - 5.4 * tb * tb + 0.004;
  float3 axis = normalize(g - 0.5 + 1e-3), n = N;
  float a = (3 + 13 * f.x) * (t1 + tb * 0.7) * (f.y < 0.5 ? 1 : -1);
  float3 s1 = normalize(U), s2 = normalize(V);
  s1 = turned(s1, axis, a); s2 = turned(s2, axis, a);
  float flat_ = smoothstep(0, 0.12, on - hop / 5.4 * 0.5);
  if (flat_ > 0) { float w = h.x * 6.28; s1 = normalize(lerp(s1, float3(cos(w), 0, sin(w)), flat_)); s2 = normalize(lerp(s2, float3(-sin(w), 0, cos(w)), flat_)); }
  // (three corners, no two of them alike)
  float2 c = v == 0 ? float2(-0.9, -0.55 - 0.4 * f.z) : v == 1 ? float2(0.95 * (0.4 + 0.6 * g.y), -0.35) : float2(-0.25 + 0.6 * f.x, 1.0);
  p += (s1 * c.x + s2 * c.y) * size;
  o.wp = p; o.n = normalize(cross(s1, s2)); o.at = mul(viewProj, float4(p, 1));
  o.e = float2(v == 1, v == 2); o.light = float4(sLit[b].rgb, sHit[b].w); o.h = float2(f.y, h.y);
  return o;
}
float4 shard_ps(ShardMid i) : SV_Target {
  float3 V = eye - i.wp, n = normalize(i.n);
  float dist = length(V);
  V /= dist;
  if (dot(n, V) < 0) n = -n;
  float nv = saturate(dot(n, V)), F = 0.06 + 0.94 * pow(1 - nv, 4);
  float3 r = reflect(-V, n), env;
  float3 light = i.light.rgb * houseAt(i.wp) + (storm > 0.5 ? skyNow.rgb * sq(i.light.w) : 0);
  if (!roomAt(i.wp + n * 0.05, n, r, 0.08, env)) env = skySeen(r, 1) + (storm > 0.5 ? skyNow.rgb * saturate(r.y) : 0);
  // (its edges catch the light, green as thick glass is)
  float3 b = float3(i.e, 1 - i.e.x - i.e.y);
  float edge = 1 - smoothstep(0.05, 0.24, min(b.x, min(b.y, b.z))), glint = pow(saturate(nv), 24);
  float3 c = env * (F * 1.3 + glint * 0.35) + light * (float3(0.13, 0.155, 0.15) + edge * float3(0.52, 0.66, 0.62));
  Skin s;
  s.albedo = 0.02; s.rough = 0.12; s.n = n; s.metal = 0; s.f0 = 0.05; s.ao = 1;
  c += lampsOn(s, V, i.wp);
  float a = saturate(F * 0.8 + 0.20 + edge * 0.45);
  return sane(float4(fogged(c, i.wp) * expose, a));
}
// ...and for the blink before they go: the whole of it white with cracks, that run out from where it was struck
struct CrazeMid { float4 at : SV_Position; float3 wp : WP; nointerpolation uint b : B; };
CrazeMid craze_vs(uint v : SV_VertexID, uint b : SV_InstanceID) {
  CrazeMid o;
  float2 q = float2(v == 1 || v == 2 || v == 4 ? 1 : -1, v == 2 || v == 4 || v == 5 ? 1 : -1);
  o.wp = sMid[b].xyz + sU[b].xyz * q.x + sV[b].xyz * q.y; o.b = b;
  o.at = sMid[b].w > 0.6 ? float4(0, 0, -1, 1) : mul(viewProj, float4(o.wp, 1));
  return o;
}
float4 craze_ps(CrazeMid i) : SV_Target {
  float3 u = normalize(sU[i.b].xyz), v = normalize(sV[i.b].xyz), d = i.wp - sHit[i.b].xyz;
  float2 p = float2(dot(d, u), dot(d, v));
  float far = length(p), T = sMid[i.b].w;
  clip(T - far / 70);
  // (cells of it, each let go by itself)
  float2 g = p / 0.034 + sV[i.b].w, c = floor(g), f = g - c;
  float d1 = 9, d2 = 9;
  float2 id = 0;
  [unroll] for (int y = -1; y <= 1; y++) [unroll] for (int x = -1; x <= 1; x++) { float2 o = float2(x, y), h = hash22(c + o); float e = length(o + h - f); if (e < d1) { d2 = d1; d1 = e; id = c + o; } else d2 = min(d2, e); }
  clip(far / 15 + 0.035 + 0.05 * hash21(id + 3.7) - T);
  float line_ = 1 - smoothstep(0.02, 0.13, d2 - d1), a = atan2(p.y, p.x) * 2.6 + sV[i.b].w, ray = (1 - smoothstep(0.0, 0.10, abs(frac(a) - 0.5) * far)) * step(hash21(float2(floor(a), 5)), 0.7);
  float3 light = sLit[i.b].rgb * houseAt(i.wp) + (storm > 0.5 ? skyNow.rgb * sq(sHit[i.b].w) : 0);
  float w = saturate(max(line_, ray) * 0.75 + 0.20 + 0.25 * hash21(id));
  return sane(float4(fogged(light * float3(0.62, 0.72, 0.70) * w, i.wp) * expose, w * 0.85));
}

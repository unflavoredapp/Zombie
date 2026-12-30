// What goes on by itself: the fountains before the glass, and every beam of light one can see in the air - the searchlights over the roof, the lamps of the show.
//! vs_5_0 jet_vs
//! ps_5_0 jet_ps
//! vs_5_0 foam_vs
//! ps_5_0 foam_ps
//! vs_5_0 shaft_vs
//! ps_5_0 shaft_ps
#include "common.hlsli"
cbuffer Yard : register(b1) {
  float4 from[32];      // a jet each: where it comes out; how much light there is on it
  float4 fast[32];      // ...how fast, each way (m/s); the height of the water it falls into
  float4 beamAt[16];    // a beam each: where from; how far one sees it
  float4 beamWay[16];   // which way it goes; how much wider it gets for each metre
  float4 beamCol[16];   // its colour; how wide it begins
};
Texture2D<float> depthTex : register(t2);
#define G 9.81
#define PARTS 18
// they go up and down one after another, all together, by turns: what comes out of the jet n at t (1: all it has)
float dance(float n, float t) {
  float u = t / 14, k = floor(u) , f = frac(u);
  float a = 0.62 + 0.38 * sin(t * 2.1 - n * 0.55), b = 0.55 + 0.45 * sign(sin(t * 2.6 + n * PI)) * saturate(abs(sin(t * 2.6 + n * PI)) * 5), c = 0.80 + 0.20 * sin(t * 0.9), d = lerp(0.35, 1, sq(sin(t * 1.3 + n * 0.12)));
  float w = fmod(k, 4), v = fmod(k + 1, 4), now_ = w < 1 ? a : w < 2 ? c : w < 3 ? b : d, next_ = v < 1 ? a : v < 2 ? c : v < 3 ? b : d;
  return lerp(now_, next_, smoothstep(0.88, 1, f));
}
float flight(float3 v, float drop) { return (v.y + sqrt(max(0, v.y * v.y + 2 * G * drop))) / G; }   // how long until it comes down `drop` metres under where it came out
float3 onWater(float3 p, float lamp) { return float3(0.62, 0.86, 1.0) * (lamp * 1.5 / (1 + 0.30 * sq(max(0, p.y - fogBase - 3.2)))) + skyNow.rgb * 0.75 + float3(0.05, 0.055, 0.065); }

struct JetMid { float4 at : SV_Position; float3 wp : WP; float4 u : U; nointerpolation float2 k : K; };   // u: across; when it came out; how long it has been in the air; how much of its flight that is
JetMid jet_vs(uint v : SV_VertexID, uint id : SV_InstanceID) {
  JetMid o;
  uint n = id >> 1, layer = id & 1, q = v / 6, c = v % 6;
  float2 e = float2(c == 1 || c == 2 || c == 4 ? 1 : -1, c == 2 || c == 4 || c == 5 ? 1 : 0);
  float s = (q + e.y) / PARTS;
  // (every bit of it goes on as it came out: so a lower jet runs up into the one before)
  float3 v0 = fast[n].xyz;
  float T = flight(v0, from[n].y - fast[n].w), tf = s * T, k = sqrt(max(0, dance(n, time - tf)));
  float3 w = v0 * k, p = from[n].xyz + w * tf - float3(0, 0.5 * G * tf * tf, 0), d = w - float3(0, G * tf, 0);
  p.xz += gale.xy * (gale.z * 0.42 * tf * tf);
  float wide = layer ? 0.045 + 0.20 * tf : 0.016 + 0.040 * tf;
  float3 side = normalize(cross(d + float3(1e-3, 0, 0), eye - p) + 1e-5);
  o.wp = p + side * (e.x * wide);
  o.u = float4(e.x, time - tf, tf, s); o.k = float2(n, layer);
  o.at = from[n].w < -0.5 || p.y < fast[n].w - 0.25 ? float4(0, 0, -1, 1) : mul(viewProj, float4(o.wp, 1));
  return o;
}
float4 jet_ps(JetMid i) : SV_Target {
  float n = i.k.x, across = 1 - i.u.x * i.u.x;
  clip(i.wp.y - fast[(uint)n].w);
  float a = noiseTex.SampleLevel(smpWrap, float2(i.u.x * 0.13 + n * 0.37, i.u.y * 1.7), 0).r, b = noiseTex.SampleLevel(smpWrap, float2(i.u.x * 0.31 + n * 0.71, i.u.y * 5.1 + i.u.z * 0.3), 0).g, g = a * 0.6 + b * 0.4;
  float torn = saturate(i.u.z * 1.5), alpha;
  if (i.k.y < 0.5) alpha = saturate(across * 1.7) * lerp(0.80, smoothstep(0.40, 0.62, g) * 0.85, torn);
  else alpha = across * across * (0.05 + 0.26 * smoothstep(0.35, 0.70, g)) * (0.25 + 0.75 * torn);
  float3 c = onWater(i.wp, from[(uint)n].w) * (0.55 + 0.75 * g);
  return sane(float4(fogged(c, i.wp) * expose, 1) * alpha);
}
// where it comes down: white water, and rings that go out from it
struct FoamMid { float4 at : SV_Position; float3 wp : WP; float2 u : U; nointerpolation float2 k : K; };
FoamMid foam_vs(uint v : SV_VertexID, uint id : SV_InstanceID) {
  FoamMid o;
  float3 v0 = fast[id].xyz;
  float T = flight(v0, from[id].y - fast[id].w), k = max(0, dance(id, time - T)), R = 0.62;
  T *= sqrt(k);
  float3 p = from[id].xyz + v0 * sqrt(k) * T;
  p.xz += gale.xy * (gale.z * 0.42 * T * T);
  float2 c = float2(v & 1, v >> 1) * 2 - 1;
  o.wp = float3(p.x + c.x * R, fast[id].w + 0.012, p.z + c.y * R); o.u = c; o.k = float2(k, id);
  o.at = from[id].w < -0.5 ? float4(0, 0, -1, 1) : mul(viewProj, float4(o.wp, 1));
  return o;
}
float4 foam_ps(FoamMid i) : SV_Target {
  float r = length(i.u);
  clip(1 - r);
  float a = noiseTex.SampleLevel(smpWrap, i.wp.xz * 0.9 + time * float2(0.13, -0.21) + i.k.y * 0.3, 0).r, b = noiseTex.SampleLevel(smpWrap, i.wp.xz * 2.3 - time * float2(0.4, 0.27), 0).g;
  float ring = pow(saturate(0.5 + 0.5 * sin(r * 26 - time * 13 + a * 5)), 4) * 0.22 * (1 - r), white = smoothstep(0.42, 0.75, a * 0.5 + b * 0.5 + 0.42 * (1 - r) - 0.10) * (1 - smoothstep(0.35, 0.95, r));
  float alpha = saturate(ring + white * 0.8) * (0.4 + 0.6 * i.k.x);
  return sane(float4(fogged(onWater(i.wp, from[(uint)i.k.y].w) * 0.9, i.wp) * expose, 1) * alpha);
}

// ---------------------------------------------------------------- a beam in the air
struct ShaftMid { float4 at : SV_Position; float3 wp : WP; nointerpolation uint id : ID; };
ShaftMid shaft_vs(uint v : SV_VertexID, uint id : SV_InstanceID) {
  ShaftMid o;
  float s = v >> 1, e = (v & 1) * 2.0 - 1;
  float3 d = beamWay[id].xyz, p = beamAt[id].xyz + d * (s * beamAt[id].w), side = normalize(cross(d, beamAt[id].xyz - eye) + 1e-5);
  o.wp = p + side * (e * 1.6 * (beamCol[id].w + s * beamAt[id].w * beamWay[id].w)); o.id = id;
  o.at = mul(viewProj, float4(o.wp, 1));
  return o;
}
float4 shaft_ps(ShaftMid i) : SV_Target {
  float4 at = beamAt[i.id], way = beamWay[i.id], col = beamCol[i.id];
  float me = dot(i.wp - eye, eyeFwd), z = nearZ / max(depthTex.Load(int3(i.at.xy, 0)), 1e-7);
  float3 q = i.wp - at.xyz;
  float t = dot(q, way.xyz), wide = col.w + max(0, t) * way.w, r = length(q - way.xyz * t) / wide;
  // (as much light goes through every cut of it: the wider, the thinner; and something of it is lost to the rain on the way)
  float k = exp(-r * r * 2.4) * (col.w * 2.2 / (col.w + wide)) * saturate(t * 6) * saturate((at.w - t) / (at.w * 0.45));
  float n = noiseTex.SampleLevel(smpWrap, float2(t * 0.045 - time * 0.05, r * 0.12 + i.id * 0.31) , 0).r * 0.65 + noiseTex.SampleLevel(smpWrap, i.wp.xy * 0.11 + float2(time * 0.03, time * 0.35), 0).g * 0.55;
  k *= 0.40 + 1.05 * n;
  // (it glares when it comes our way)
  k *= 0.80 + 0.9 * pow(saturate(dot(way.xyz, normalize(eye - i.wp))), 6);
  // (right before the eye there is little of it to look through: whoever stands in it is not blind)
  k *= saturate((z - me) / 0.9) * smoothstep(0.2, 5.5, me);
  k /= 1 + 0.7 * k;
  return sane(float4(col.rgb * k * expose, 0));
}

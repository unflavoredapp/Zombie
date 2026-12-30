// The rain: drops in the air wherever nothing is over them, where they strike, and how wet that makes a floor whose roof has gone.
//! vs_5_0 drop_vs
//! ps_5_0 drop_ps
//! vs_5_0 splash_vs
//! ps_5_0 splash_ps
//! ps_5_0 wet_ps
#include "common.hlsli"
cbuffer Rain : register(b1) {
  float4 box;           // drops: how wide the box round the eye is they are in, how high; how long one is drawn, how many there are
  float4 mapSize;       // the rain map's size in dots; how long since it was last worked out how wet it is; how deep under a roof counts as gone
  float4 lampAt[12];    // lamps outside: where, how strong
  float4 lampTint;      // their colour; how many
};
Texture2D<float> firstMap : register(t0);     // the rain map as the place was built
Texture2D<float4> wasWet : register(t1);
Texture2D<float> depthTex : register(t2);
float hash11(float p) { p = frac(p * 0.1031); p *= p + 33.33; p *= p + p; return frac(p); }
float3 hash31(float p) { float3 q = frac(p * float3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yzx + 33.33); return frac((q.xxy + q.yzz) * q.zyx); }
// how deep under the map's top the highest thing at p lies
float topAt(float2 p) {
  float2 u = (p - rainFrom.xy) * rainFrom.zw;
  if (any(u < 0) || any(u >= 1)) return (rainTop.x - fogBase) / rainTop.y;
  return rainMap.Load(int3(u * mapSize.xy, 0));
}
struct Mid { float4 at : SV_Position; float2 uv : UV; float3 wp : WP; nointerpolation float4 col : COL; };
float3 lampsNear(float3 p) {
  float3 c = 0;
  for (uint i = 0; i < (uint)lampTint.w; i++) { float3 d = lampAt[i].xyz - p; float under = saturate(d.y * 0.6 + 0.6); c += lampTint.rgb * (lampAt[i].w * under / (dot(d, d) + 1.5)); }
  return c;
}
Mid drop_vs(uint v : SV_VertexID, uint n : SV_InstanceID) {
  Mid o;
  float3 h = hash31(n + 1), h2 = hash31(n * 1.7 + 311);
  float W = box.x, H = box.y, speed = 8.2 + 2.6 * h2.x;
  float fall = time * speed;
  // (the box goes with whoever looks, the drops in it do not: they come round again)
  float y = eye.y + 0.18 * H + (frac(h.y - (fall + eye.y) / H) - 0.5) * H;
  float2 off = rainTop.zw * (rainTop.x - y), xz = h.xz * W + off;
  xz = eye.xz + (frac((xz - eye.xz) / W) - 0.5) * W;
  float3 p = float3(xz.x, y, xz.y), way = normalize(float3(rainTop.z, -1, rainTop.w));
  float d = distance(p, eye), deep = (rainTop.x - p.y) / rainTop.y;
  float len = box.z * (0.7 + 0.6 * h2.y), w = max(0.0011, d * 0.00062) * (0.7 + 0.6 * h2.z);
  float2 c = float2(v & 1, v >> 1) * 2 - 1;
  float3 side = normalize(cross(way, p - eye) + 1e-5), wp = p + way * (len * 0.5 * c.y) + side * (w * c.x);
  bool in_ = topAt(p.xz) < deep + (len * 0.4 - 0.02) / rainTop.y;   // (something is over it)
  o.wp = wp; o.uv = c;
  float fade = saturate((d - 0.5) * 1.2) * saturate((W * 0.5 - max(abs(p.x - eye.x), abs(p.z - eye.z))) * 0.35);
  // (each a lens that shows what light there is about it)
  float3 light = skyNow.rgb * 0.55 + fogCol * 0.8 + lampsNear(p) + 0.05 * house;
  o.col = float4(light * box.w, fade * min(1, 0.0016 / w * (0.6 + d * 0.10)));
  o.at = in_ || fade <= 0 || d < 0.5 ? float4(0, 0, -1, 1) : mul(viewProj, float4(wp, 1));
  return o;
}
float seenBy(Mid i, float soft) { float z = nearZ / max(depthTex.Load(int3(i.at.xy, 0)), 1e-7), me = dot(i.wp - eye, eyeFwd); return saturate((z - me) / soft); }
float4 drop_ps(Mid i) : SV_Target {
  float w = saturate(1 - abs(i.uv.x)), l = saturate(1 - abs(i.uv.y));
  float a = w * smoothstep(0, 0.6, l) * i.col.a * seenBy(i, 0.06);
  return sane(float4(i.col.rgb * a * expose, 0));
}
// a drop that strikes: a little crown of water, gone in a tenth of a second or two
Mid splash_vs(uint v : SV_VertexID, uint n : SV_InstanceID) {
  Mid o;
  float h0 = hash11(n + 3.1), t = time * (4.2 + 2.2 * h0) + h0 * 31, k = floor(t), f = t - k;
  float3 h = hash31(n * 1.31 + k * 7.77 + 3);
  float W = 17;
  float2 xz = h.xz * W;
  xz = eye.xz + (frac((xz - eye.xz) / W) - 0.5) * W;
  float deep = topAt(xz), y = rainTop.x - deep * rainTop.y;
  float3 p = float3(xz.x, y, xz.y);
  float d = distance(p, eye), r = max(0.020 + 0.034 * h.y, d * 0.0024);
  float2 c = float2(v & 1, v >> 1) * 2 - 1;
  float3 wp = p + eyeRight * (c.x * r) + float3(0, 1, 0) * ((c.y + 1) * r * 0.8);
  o.wp = wp; o.uv = float2(c.x, c.y * 0.5 + 0.5);
  float3 light = skyNow.rgb * 0.8 + fogCol * 0.9 + lampsNear(p + float3(0, 0.1, 0)) * 1.3 + 0.10 * house;
  o.col = float4(light * box.w * min(1, 0.05 / r), f + k * 8);
  o.at = d > W * 0.5 || y > eye.y + 0.4 || hash11(n * 3.7 + k) > raining ? float4(0, 0, -1, 1) : mul(viewProj, float4(wp, 1));
  return o;
}
float4 splash_ps(Mid i) : SV_Target {
  float f = frac(i.col.a / 8) * 8, n = floor(i.col.a / 8), x = i.uv.x, y = i.uv.y, a = 0;
  // (a breath of spray where it struck, and the beads thrown up out of that, each on its own way down again)
  a = exp(-(x * x * 5 + sq(y * (3.4 + 3 * f)))) * 0.5 * (1 - f);
  [unroll] for (int k = 0; k < 4; k++) {
    float2 h = hash22(float2(n * 1.37 + k * 5.1, k + 0.5));
    float2 b = float2((h.x - 0.5) * 1.7 * f, 4 * f * (1 - f) * (0.35 + 0.6 * h.y));
    a += saturate(1 - length((i.uv - b) * float2(7.5, 9.5))) * 0.9;
  }
  a *= (1 - f * f) * seenBy(i, 0.05);
  return sane(float4(i.col.rgb * a * expose * 1.6, 0));
}
// ---- seen from above, a dot for each hand's breadth of the place. r: how wet, g: how deep that floor lies, b: where water has run, a: how high it stood
struct Full { float4 at : SV_Position; float2 uv : UV; };
float4 wet_ps(Full i) : SV_Target {
  int3 p = int3(i.at.xy, 0);
  float now_ = rainMap.Load(p), was = firstMap.Load(p), ground = (rainTop.x - fogBase) / rainTop.y, dt = mapSize.z;
  float4 w = wasWet.Load(p);
  float roofed = was < ground - 2 / rainTop.y ? 1 : 0;
  float deep = floodAt(rainFrom.xy + (i.at.xy / mapSize.xy) / rainFrom.zw).r;
  float2 run = float2(deep > 0.012 ? 1 : max(0, w.b - dt * 0.012), max(saturate(deep), w.a - dt * 0.05));
  if (!roofed) return float4(1, was, run);
  if (now_ > was + mapSize.w) return float4(min(1, w.r + dt * 0.55), now_, run);
  // under a roof that holds: what creeps in from beside it
  float best = 0, from = w.g;
  static const int2 D[4] = {int2(1, 0), int2(-1, 0), int2(0, 1), int2(0, -1)};
  [unroll] for (int k = 0; k < 4; k++) {
    int3 q = int3(clamp(p.xy + D[k], 0, (int2)mapSize.xy - 1), 0);
    if (firstMap.Load(q) >= ground - 2 / rainTop.y) continue;
    float4 n = wasWet.Load(q);
    if (n.r > best) { best = n.r; from = n.g; }
  }
  float to = best - 0.045;
  return float4(max(w.r - dt * 0.02, min(w.r + dt * 0.30, to)), to > w.r ? from : w.g, run);
}

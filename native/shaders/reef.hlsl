// What stands in the great tank and what comes of it once its glass has gone: fish, weed, bubbles; the water on the floor; the cracks in the glass.
//! vs_5_0 fish_vs
//! ps_5_0 fish_ps
//! vs_5_0 weed_vs
//! ps_5_0 weed_ps
//! vs_5_0 bubble_vs
//! ps_5_0 bubble_ps
//! vs_5_0 flood_vs
//! ps_5_0 flood_ps
//! ps_5_0 flood_ps LOW=1
//! vs_5_0 crack_vs
//! ps_5_0 crack_ps
#include "common.hlsli"
Texture2D<float3> behindTex : register(t16);
Texture2D<float4> lightNear : register(t0);    // the light there is over the floor: one number for each four squares of the water
cbuffer Reef : register(b1) {
  float4 grid;            // how many squares each way; how wide one is; 1: somebody sees through it to what is behind
  float4 crackAt[24];     // where it was struck; how far the cracks go
  float4 crackMore[24];   // which side of the tank; a number of its own
};
float hash1(float n) { return frac(sin(n * 12.9898 + 4.1414) * 43758.5453); }
float3 hash3(float n) { return float3(hash1(n), hash1(n + 17.17), hash1(n + 41.7)); }
float3 lampLight(float3 p, float3 n) { float over = max(0, tankMore.y - p.y); return tankMore.w * float3(0.80, 0.98, 1.05) * (0.28 + 0.72 * saturate(n.y * 0.6 + 0.45)) * exp(-over * float3(0.34, 0.08, 0.06)) * (0.55 + 1.5 * caustic(p.xz * 1.6 + p.y * 0.3)); }
// so that the glass, which lays all the water behind it over what it shows, leaves this as it should look from here
float3 beforeGlass(float3 c, float3 p, float3 V) {
  if (tankMore.z >= 0 || max(abs(eye.x - tank.x) - tank.z, abs(eye.z - tank.y) - tank.w) < 0) return c;
  float t = tankWay(p, -V);
  float3 S = tankGlow(p);
  return max(0, (c - S) * exp(TANK_A * t) + S);
}

// ---------------------------------------------------------------- fish: a row of rings from mouth to tail each, on a way of its own, or lying on the floor
#define RINGS 12
#define ROUND 8
struct FishMid { float4 at : SV_Position; float3 wp : WP; float3 n : N; float3 s : S; nointerpolation float2 k : K; };
struct Kind { float len, high, wide, fin, speed; };
Kind kindOf(uint id) {
  Kind k;
  if (id < 28) { k.len = 0.12; k.high = 0.24; k.wide = 0.36; k.fin = 0.35; k.speed = 1.0; }          // yellow, a cloud of them
  else if (id < 46) { k.len = 0.17; k.high = 0.20; k.wide = 0.42; k.fin = 0.25; k.speed = 0.82; }    // blue
  else if (id < 58) { k.len = 0.13; k.high = 0.21; k.wide = 0.5; k.fin = 0.2; k.speed = 0.7; }       // orange and white, by the rocks
  else if (id < 64) { k.len = 0.27; k.high = 0.42; k.wide = 0.18; k.fin = 0.9; k.speed = 0.5; }      // tall and striped
  else if (id < 66) { k.len = 0.62; k.high = 0.17; k.wide = 0.62; k.fin = 0.3; k.speed = 0.42; }     // two groupers
  else { k.len = 1.45; k.high = 0.085; k.wide = 0.85; k.fin = 2.1; k.speed = 0.62; }                 // and what the rest of them keep an eye on
  return k;
}
float3 swims(uint id, float t, float speed, float3 h) {
  uint school = id < 28 ? id / 14 : id < 46 ? 2 : id < 58 ? 3 + (id - 46) / 4 : id < 64 ? 6 + (id - 58) / 2 : id + 10;
  float3 g = hash3(school * 7.7 + 3);
  float w = (0.10 + 0.05 * g.x) * speed;
  float3 c = float3(sin(t * w + g.y * 6.28), 0.55 * sin(t * w * 1.63 + g.z * 6.28), sin(t * w * 2.3 + g.x * 6.28));
  float3 mid = float3(tank.x, lerp(tankMore.x, tankMore.y, id >= 46 && id < 58 ? 0.30 : id >= 66 ? 0.62 : 0.34 + 0.34 * g.y), tank.y);
  float3 size = id >= 66 ? float3(tank.z - 0.95, 0.75, tank.w - 0.42) : float3((tank.z - 0.7) * (id >= 46 && id < 58 ? 0.35 : 0.86), 0.95, tank.w - 0.42);
  if (id >= 46 && id < 58) mid.x += (g.x * 2 - 1) * tank.z * 0.55;
  float3 off = id >= 58 ? 0 : (h - 0.5) * float3(1.7, 0.9, 0.55);
  off += 0.07 * sin(t * (0.9 + h) * speed + h.yzx * 40);
  float3 p = mid + c * size + off;
  p.x = clamp(p.x, tank.x - tank.z + 0.22, tank.x + tank.z - 0.22);
  p.y = clamp(p.y, tankMore.x + 0.18, tankMore.y - 0.16);
  p.z = clamp(p.z, tank.y - tank.w + 0.12, tank.y + tank.w - 0.12);
  return p;
}
FishMid fish_vs(uint v : SV_VertexID, uint id : SV_InstanceID) {
  FishMid o;
  uint q = v / 6, c = v % 6, i = q % RINGS, j = q / RINGS;
  float2 e = float2(c == 1 || c == 2 || c == 4 ? 1 : 0, c == 2 || c == 4 || c == 5 ? 1 : 0);
  Kind k = kindOf(id);
  float3 h = hash3(id * 1.7 + 5);
  float s = (i + e.x) / RINGS, a = (j + e.y) / ROUND * 6.2832, L = k.len * (0.85 + 0.3 * h.x);
  // how high and how wide it is there
  float body = pow(max(0, sin(PI * pow(saturate(s / 0.86), 0.60))), 0.85), tail = smoothstep(0.80, 1.0, s);
  float H = k.high * (max(body, 0.20 * step(s, 0.99)) * (1 - tail) + tail * (k.fin > 2 ? 1.7 : 0.85)), W = k.high * k.wide * body * (1 - tail) + 0.004;
  float up = sin(a), fin = smoothstep(0.28, 0.42, s) * (1 - smoothstep(0.44, k.fin > 2 ? 0.52 : 0.76, s));
  H *= 1 + (up > 0.6 ? k.fin * fin * smoothstep(0.6, 1.0, up) : 0) + (up < -0.6 ? k.fin * 0.4 * fin * smoothstep(0.6, 1.0, -up) : 0);
  float t = time + h.z * 3, since = tankMore.z, out_ = 0.25 + h.x * h.x * 1.9;
  bool lies = since > out_;
  float3 p = swims(id, t, k.speed, h), f = swims(id, t + 0.12, k.speed, h) - p + float3(1e-4, 0, 0), U = float3(0, 1, 0);
  f.y *= 0.55;
  f = normalize(f);
  float beat = (id >= 66 ? 3.6 : id >= 58 ? 4.5 : 9.0) * (0.8 + 0.5 * h.y), much = 0.10;
  [branch] if (since >= 0) {
    // (with the water: down with it as long as he is in there, then out with it, and there he lies)
    float top = waterOver(p.xz);
    p.y = min(p.y, max(tankMore.x + 0.10, top - 0.12));
    if (lies) {
      float g = 1 - exp(-(since - out_) * 1.5), side = floodMore.z * (h.y < 0.85 ? 1 : -1);
      float3 to = float3(p.x + (h.x - 0.5) * 9, floodMore.x, tank.y + side * (tank.w + 1.3 + 6.5 * h.z * h.z));
      float fall = saturate((since - out_) * 1.4);
      p = float3(lerp(p.x, to.x, g), lerp(p.y, to.y, fall * fall), lerp(p.z, to.z, g));
      float wet = max(0, floodAt(p.xz).r - 0.02), tired = saturate(1.25 - (since - out_) / (16 + 20 * h.y));
      float beats = saturate(sin(t * (2.1 + 1.7 * h.x) + h.y * 6) * 3 - 0.8) * tired;     // (in fits)
      float w_ = h.x * 6.28 + beats * 0.5 * sin(t * 9);
      float flat_ = saturate((since - out_) * 1.2 - 0.3) * saturate(1.4 - wet * 5);
      f = normalize(lerp(f, float3(cos(w_), beats * 0.35 * sin(t * 17), sin(w_)), flat_));
      U = normalize(lerp(U, normalize(cross(f, float3(0, 1, 0)) + float3(0, 0.12 * sin(t * 17) * beats, 0)), flat_));
      p.y = max(p.y, floodMore.x + min(wet, 0.5) * 0.85 + k.high * k.wide * L * 0.95 + beats * abs(sin(t * 8.5)) * 0.09 * saturate(1 - L));
      much = lerp(0.10, 0.02 + 0.30 * beats, flat_); beat = lerp(beat, 17, flat_);
    }
  }
  float3 S = normalize(cross(f, U));
  U = cross(S, f);
  float wave = sin(s * 5.6 - t * beat) * much * (0.12 + s * s) * L;
  o.wp = p + f * ((0.5 - s) * L) + U * (H * L * up) + S * (W * L * cos(a) + wave);
  o.n = normalize(U * (up / max(H, 0.02)) + S * (cos(a) / max(W, 0.02)));
  o.s = float3(s, up, cos(a)); o.k = float2(id, lies && tankMore.z >= 0 ? 1 : 0);
  o.at = mul(viewProj, float4(o.wp, 1));
  return o;
}
float4 fish_ps(FishMid i, bool front : SV_IsFrontFace) : SV_Target {
  float s = i.s.x, up = i.s.y;
  uint id = (uint)(i.k.x + 0.5);
  float3 V = normalize(eye - i.wp), n = normalize(i.n);
  if (dot(n, V) < 0) n = -n;
  float3 c;
  if (id < 28) c = lerp(float3(0.95, 0.66, 0.02), float3(1.0, 0.86, 0.20), saturate(-up)) * (s > 0.84 ? 1.1 : 1);
  else if (id < 46) c = lerp(float3(0.02, 0.10, 0.62), float3(0.05, 0.42, 0.95), saturate(0.5 - up)) + (s > 0.82 ? float3(0.9, 0.62, 0) : 0);
  else if (id < 58) { float w = min(abs(s - 0.26), min(abs(s - 0.52), abs(s - 0.78))); c = lerp(float3(0.92, 0.90, 0.86), float3(0.98, 0.24, 0.02), smoothstep(0.045, 0.06, w)); c *= 1 - 0.9 * (smoothstep(0.045, 0.055, w) - smoothstep(0.065, 0.075, w)); }
  else if (id < 64) { float w = frac(s * 4.5 + 0.2); c = lerp(float3(0.92, 0.88, 0.55), float3(0.03, 0.03, 0.05), smoothstep(0.42, 0.5, w) * (1 - smoothstep(0.88, 0.96, w))); }
  else if (id < 66) { float d = noiseTex.SampleLevel(smpWrap, float2(s * 1.3, up * 0.3) + id, 0).g; c = lerp(float3(0.30, 0.17, 0.10), float3(0.55, 0.40, 0.28), smoothstep(0.45, 0.6, d)) * (0.75 - 0.25 * up); }
  else { c = lerp(float3(0.60, 0.62, 0.62), float3(0.16, 0.18, 0.20), smoothstep(-0.25, 0.10, up)); if (up > 0.85 && s > 0.38 && s < 0.5) c *= 0.5; }
  // (an eye)
  float2 eye_ = float2((s - 0.11) * (id >= 66 ? 1.9 : 1), (up - 0.28) * 0.13);
  float r = length(eye_);
  if (abs(i.s.z) > 0.4 && r < 0.028) c = r < 0.017 ? float3(0.005, 0.005, 0.006) : id >= 66 ? c * 0.6 : float3(0.85, 0.80, 0.55);
  float3 L = i.k.y > 0.5 ? float3(0.34, 0.33, 0.31) * houseAt(i.wp) : lampLight(i.wp, n);
  float shine = pow(saturate(dot(reflect(-V, n), float3(0, 1, 0))), 10);
  c = c * L + L * shine * (i.k.y > 0.5 ? 0.35 : 0.16);
  return float4(sane(fogged(i.k.y > 0.5 ? c : beforeGlass(c, i.wp, V), i.wp)) * expose, 1);
}

// ---------------------------------------------------------------- weed: ribbons that lean with the water, and lie down once that has gone
struct WeedMid { float4 at : SV_Position; float3 wp : WP; float2 u : U; nointerpolation float k : K; };
WeedMid weed_vs(uint v : SV_VertexID, uint id : SV_InstanceID) {
  WeedMid o;
  uint q = v / 6, c = v % 6;
  float2 e = float2(c == 1 || c == 2 || c == 4 ? 1 : 0, c == 2 || c == 4 || c == 5 ? 1 : 0);
  float3 h = hash3(id * 2.3 + 9), g = hash3(floor(id / 5.0) * 3.1 + 2);
  float y = (q + e.y) / 12, tall = 0.9 + 2.3 * h.x * g.y;
  float3 foot = float3(tank.x + (g.x * 2 - 1) * (tank.z - 0.5) + (h.y - 0.5) * 0.35, tankMore.x - 0.03, tank.y + (g.z * 2 - 1) * (tank.w - 0.22) + (h.z - 0.5) * 0.12);
  float water = tankMore.z < 0 ? tall : clamp(waterOver(foot.xz) - tankMore.x, 0.10, tall);
  float bend = y * y * (0.16 + 0.10 * h.z);
  float3 p = foot + float3(sin(time * (0.55 + 0.2 * h.x) + y * 2.4 + g.x * 6) * bend, 0, cos(time * 0.43 + y * 1.9 + h.y * 6) * bend * 0.45);
  p.y += min(y * tall, water) ;
  p.x += max(0, y * tall - water) * (h.y > 0.5 ? 0.7 : -0.7);
  float a = h.x * 6.28 + y * 1.7 + time * 0.12, w = 0.055 * (0.5 + 0.8 * h.z) * sin(PI * lerp(0.10, 1, y)) * (1 + 0.25 * sin(y * 40 + h.x * 9));
  o.wp = p + float3(cos(a), 0, sin(a)) * ((e.x * 2 - 1) * w);
  o.wp.z = clamp(o.wp.z, tank.y - tank.w + 0.05, tank.y + tank.w - 0.05);
  o.u = float2(e.x * 2 - 1, y); o.k = h.z;
  o.at = mul(viewProj, float4(o.wp, 1));
  return o;
}
float4 weed_ps(WeedMid i) : SV_Target {
  float3 V = normalize(eye - i.wp), c = lerp(float3(0.05, 0.16, 0.03), float3(0.26, 0.30, 0.05), i.k) * (0.7 + 0.5 * i.u.y) * (1 - 0.35 * exp(-i.u.x * i.u.x * 60));
  float3 L = tankMore.z >= 0 && waterOver(i.wp.xz) < i.wp.y ? float3(0.3, 0.3, 0.3) * houseAt(i.wp) : lampLight(i.wp, float3(0, 0.6, 0));
  return float4(sane(fogged(beforeGlass(c * L * 1.5, i.wp, V), i.wp)) * expose, 1);
}

// ---------------------------------------------------------------- bubbles, from three places in the sand
struct BubbleMid { float4 at : SV_Position; float3 wp : WP; float2 u : U; };
BubbleMid bubble_vs(uint v : SV_VertexID, uint id : SV_InstanceID) {
  BubbleMid o;
  float3 h = hash3(id * 1.9 + 77);
  uint from = id % 3;
  float top = waterOver(float2(tank.x, tank.y)), high = max(0.01, top - tankMore.x), sp = (0.34 + 0.22 * h.x) / max(1, high * 0.25), y = frac(time * sp * 0.25 * 4 / 4 + h.y);
  float size = lerp(0.004, 0.016, h.z * h.z) * (0.7 + 0.7 * y);
  float3 p = float3(tank.x + (from == 0 ? -0.62 : from == 1 ? 0.14 : 0.71) * tank.z, tankMore.x + y * high, tank.y + (from == 1 ? 0.35 : -0.2) * tank.w);
  p.x += (h.z - 0.5) * 0.10 + sin(y * 19 + h.x * 9 + time * 2) * 0.035 * (0.3 + y); p.z += (h.x - 0.5) * 0.10 + cos(y * 16 + h.y * 9) * 0.03;
  float2 c = float2(v & 1, v >> 1) * 2 - 1;
  o.wp = p + (eyeRight * c.x + eyeUp * c.y) * size; o.u = c;
  o.at = high < 0.3 ? float4(0, 0, -1, 1) : mul(viewProj, float4(o.wp, 1));
  return o;
}
float4 bubble_ps(BubbleMid i) : SV_Target {
  float r = length(i.u);
  clip(1 - r);
  float ring = smoothstep(0.55, 0.95, r) * (1 - smoothstep(0.95, 1, r)), top = saturate(1 - length(i.u - float2(-0.3, 0.4)) * 3.4);
  float3 c = lampLight(i.wp, float3(0, 1, 0)) * (ring * 0.55 + top * 0.9 + 0.05);
  return sane(float4(c * expose, 0.10 + 0.25 * ring));
}

// ---------------------------------------------------------------- the water on the floor
struct FloodMid { float4 at : SV_Position; float3 wp : WP; float2 u : U; };
float surface(int2 q, out float deep) {   // the height of a corner between four squares
  float y = 0, n = 0; deep = 0;
  [unroll] for (int k = 0; k < 4; k++) {
    int2 p = q - int2(k & 1, k >> 1);
    if (any(p < 0) || any(p >= (int2)grid.xy)) continue;
    float h = floodTex.Load(int3(p, 0)).r;
    float2 at = floodFrom.xy + (p + 0.5) * grid.z;
    bool in_ = all(abs(at - tank.xy) < tank.zw + 0.02);
    float bed = in_ ? tankMore.x - floodMore.x : all(abs(at - tank.xy) < tank.zw + grid.z + 0.02) ? 0.5 : 0;
    if (h > 0.004) { y += (bed + h) * h; n += h; }
    deep += h * 0.25;
  }
  return n > 0 ? y / n : 0;
}
FloodMid flood_vs(uint v : SV_VertexID) {
  FloodMid o;
  uint q = v / 6, c = v % 6, W = (uint)grid.x;
  int2 at = int2(q % W, q / W);
  float here = floodTex.Load(int3(at, 0)).r;
  at += int2(c == 1 || c == 2 || c == 4 ? 1 : 0, c == 2 || c == 4 || c == 5 ? 1 : 0);
  float deep, y = surface(at, deep);
  o.u = at / grid.xy;
  float2 xz = floodFrom.xy + at * grid.z;
  o.wp = float3(xz.x, floodMore.x + 0.012 + y, xz.y);
  o.at = here < 0.004 ? float4(0, 0, -1, 1) : mul(viewProj, float4(o.wp, 1));
  return o;
}
float4 flood_ps(FloodMid i) : SV_Target {
  float4 f = floodTex.SampleLevel(smpLinear, i.u, 0);
  float2 st = 1 / grid.xy;
  float2 slope = float2(floodTex.SampleLevel(smpLinear, i.u + float2(st.x, 0), 0).r - floodTex.SampleLevel(smpLinear, i.u - float2(st.x, 0), 0).r, floodTex.SampleLevel(smpLinear, i.u + float2(0, st.y), 0).r - floodTex.SampleLevel(smpLinear, i.u - float2(0, st.y), 0).r) / (2 * grid.z);
  float3 V = eye - i.wp;
  float dist = length(V), speed = length(f.yz);
  V /= dist;
  // ripples that go with it: two rounds of them, one fading in as the other goes out
  float2 lap = 0;
  float white = 0;
  [unroll] for (int k = 0; k < 2; k++) {
    float t = frac(time * 0.9 + k * 0.5), w = 1 - abs(t * 2 - 1);
    float2 p = i.wp.xz - f.yz * (t - 0.5) * 1.1;
    float3 a = noiseTex.SampleLevel(smpWrap, p * 0.41 + k * 0.37, 0).rgb, b = noiseTex.SampleLevel(smpWrap, p * 1.13 + 0.21, 0).gbr;
    lap += ((a.rg - 0.5) * 0.7 + (b.rg - 0.5) * 0.5) * w;
    white += (a.b * 0.6 + b.b * 0.4) * w;
  }
  float3 n = normalize(float3(-slope.x + lap.x * (0.10 + 0.22 * saturate(speed)), 1, -slope.y + lap.y * (0.10 + 0.22 * saturate(speed))));
  float nv = saturate(dot(n, V)), F = 0.02 + 0.98 * pow(1 - nv, 5);
  float3 light = lightNear.SampleLevel(smpLinear, i.u, 0).rgb * houseAt(i.wp) * openLeft(i.wp) + (storm > 0.5 ? skyNow.rgb * 0.15 : 0);
  float edge = saturate(f.r * 45), foam = saturate((f.a * 1.5 + saturate(f.r * 3) * saturate(speed - 1.6) * 0.5) * smoothstep(0.34, 0.62, white) + saturate(f.a * 1.6 - 1.0));
  float3 deepC = light * float3(0.10, 0.22, 0.22), T = exp(-f.r * float3(2.6, 1.0, 0.85) / max(0.35, nv));
  float3 r = reflect(-V, n), env = light * 0.8;
  float3 room;
  if (roomAt(i.wp, float3(0, 1, 0), r, 0.16, room)) env = room;
#ifndef LOW
  [branch] if (echo.x > 0.5) { r.y = max(r.y, 0.01); float4 e = echoAt(i.wp + float3(0, 0.02, 0), normalize(r), i.at.xy); env = lerp(env, e.rgb, e.a); }
  float2 off = float2(dot(n.xz, eyeRight.xz), -dot(n.xz, eyeUp.xz)) * 0.05 * saturate(f.r * 6) / max(1, dist * 0.35);
  float3 through = behindTex.SampleLevel(smpLinear, saturate(i.at.xy * invScreen + off), 0) / max(expose, 1e-4);
  float3 c = through * T + deepC * (1 - T);
  c = lerp(c, env, F);
  c = lerp(c, light * 0.85, foam * 0.85);
  return sane(float4(fogged(c, i.wp) * expose * edge, edge));
#else
  float a = saturate(1 - T.g + F * 0.7 + foam * 0.8) * edge;
  float3 c = lerp(lerp(deepC, env, F), light * 0.85, foam * 0.85);
  return sane(float4(fogged(c, i.wp) * expose * a, a));
#endif
}

// ---------------------------------------------------------------- cracks in the tank's glass
struct CrackMid { float4 at : SV_Position; float3 wp : WP; float2 p : P; nointerpolation float2 k : K; };
CrackMid crack_vs(uint v : SV_VertexID, uint id : SV_InstanceID) {
  CrackMid o;
  float2 c = float2(v & 1, v >> 1) * 2 - 1;
  float r = crackAt[id].w;
  o.wp = crackAt[id].xyz + float3(c.x * r, c.y * r, crackMore[id].x * 0.006); o.p = c * r; o.k = float2(r, crackMore[id].y);
  o.wp.x = clamp(o.wp.x, tank.x - tank.z, tank.x + tank.z); o.wp.y = clamp(o.wp.y, tankMore.x - 0.2, tankMore.y + 0.32);
  o.p = o.wp.xy - crackAt[id].xy;
  o.at = mul(viewProj, float4(o.wp, 1));
  return o;
}
float4 crack_ps(CrackMid i) : SV_Target {
  float r = length(i.p), R = i.k.x, a = atan2(i.p.y, i.p.x), sum = 0, px = max(0.0011, length(eye - i.wp) * 0.0011);
  // rays, each as long as it likes, none quite straight; rings between them; the white of the hole itself
  [unroll] for (int k = 0; k < 13; k++) {
    float h = hash1(k * 3.3 + i.k.y), w = (k + 0.8 * h) / 13 * 6.2832 - PI, d = a - w - sin(r * 21 + h * 30) * 0.035 - sin(r * 7 + h * 11) * 0.06;
    d = abs(frac(d / 6.2832 + 0.5) - 0.5) * 6.2832 * r;
    float len = R * (0.35 + 0.62 * hash1(k * 7.1 + i.k.y));
    sum = max(sum, (1 - smoothstep(px * 0.5, px * 1.6, d)) * saturate((len - r) / (len * 0.25)));
  }
  [unroll] for (int j = 1; j < 4; j++) { float q = R * 0.13 * j * (1 + 0.12 * sin(a * 5 + j + i.k.y) + 0.08 * sin(a * 11 + j * 3)); sum = max(sum, (1 - smoothstep(px * 0.5, px * 1.5, abs(r - q))) * step(0.35, hash1(floor(a * 2.1) + j * 9.1 + i.k.y)) * 0.8); }
  sum = max(sum, (1 - smoothstep(0.010, 0.026, r)) * 0.95);
  sum = max(sum, (1 - smoothstep(0.02, 0.10, r)) * 0.35);
  float3 c = (tankMore.w * float3(0.55, 0.80, 0.85) + 0.15) * sum;
  return sane(float4(c * expose, sum * 0.75));
}

// All that stands still: walls, floors, roofs, props. One draw for each piece of the map, whatever it is made of.
//! vs_5_0 world_vs
//! ps_5_0 world_ps
//! ps_5_0 world_ps CUT=1
//! ps_5_0 world_ps LOW=1
//! ps_5_0 world_ps HOLES=1
//! ps_5_0 world_ps LOW=1 HOLES=1
//! ps_5_0 world_ps LOW=1 CUT=1
//! ps_5_0 glass_ps
//! ps_5_0 glass_ps LOW=1
//! vs_5_0 depth_vs
//! vs_5_0 cutdepth_vs
//! ps_5_0 cutdepth_ps
//! vs_5_0 shadow_vs
//! vs_5_0 holedepth_vs
//! ps_5_0 holedepth_ps
//! vs_5_0 tunnel_vs
//! ps_5_0 tunnel_ps
//! vs_5_0 cutshadow_vs
#include "common.hlsli"

cbuffer Mats : register(b1) { float4 matTint[256]; float4 matLook[256]; float4 matMore[256]; };  // tint, roughness | layer, bare metal, relief, glow (above 0) / flags (below) | what it is most of the way (a layer, or -1), what moves on it (Kind)
#define RUNS 1      // light that runs along a strip
#define PULSES 2    // ...round a ring
#define CITY 3      // a house across the street: its windows
#define SCREEN 4    // one of the large screens: it goes from one picture to the next
#define SHOWN 5     // anything else that shows a picture of its own light
#define RISES 6     // light that goes up the rings of the globe
#define POOL 7      // water that always stands there
#define TANK 8      // thick glass with water behind it
#define LASTS 9     // it has a light of its own: it stays on when the power is cut
#define SWAYS 10    // leaves
cbuffer Cascade : register(b2) { float4x4 castMat; };

Texture2DArray<float4> surfCol : register(t0);
Texture2DArray<float2> surfWay : register(t1);
Texture2DArray<float> surfCut : register(t2);
Texture2DArray<float3> lightTex : register(t3);
Texture2DArray<float4> lightDirTex : register(t4);
Texture2D<float3> behindTex : register(t16);   // the picture as it was before any glass

StructuredBuffer<float4> holeList : register(t19);   // five each: in (how wide), out (how wide), the face's way (a number), colour (sky), light
Texture2D<uint4> holeHash : register(t20);
float ragged(float3 q, float3 d, float z) {
  float3 t = normalize(abs(d.y) < 0.9 ? cross(d, float3(0, 1, 0)) : float3(1, 0, 0)), b = cross(d, t);
  float a = atan2(dot(q, b), dot(q, t));
  return 0.90 + 0.13 * sin(a * 3 + z) + 0.09 * sin(a * 7 + z * 3.1);
}
bool holedAt(float3 wp) {
  int3 c = floor(wp * 2);
  uint h = ((uint)c.x * 73856093u ^ (uint)c.y * 19349663u ^ (uint)c.z * 83492791u) & 4095u;
  uint4 l = holeHash.Load(int3(h & 63, h >> 6, 0));
  float in_ = 0;
  [branch] if (l.x) {
    [unroll] for (int k = 0; k < 4; k++) {
      uint n = (max(l[k], 1u) - 1) * 5;
      float4 a = holeList[n], b = holeList[n + 1];
      float3 d = b.xyz - a.xyz;
      float L = max(length(d), 1e-3);
      d /= L;
      float t = dot(wp - a.xyz, d);
      float3 q = wp - a.xyz - d * t;
      float r = lerp(a.w, b.w, saturate(t / L)) * ragged(q, d, holeList[n + 2].w);
      in_ = max(in_, l[k] && t > -0.05 && t < L + 0.05 && dot(q, q) < r * r ? 1 : 0);
    }
  }
  return in_ > 0.5;
}
struct In {
  float3 pos : POSITION;
  float3 n : NORMAL;
  float2 uv : UV;
  float2 luv : LUV;
  float3 lrgb : LRGB;
  uint4 ids : IDS;      // material, page (255: the light is the corner's own), sun, shade
  float4 col : COLOR;
  float4 edge : EDGE;
};
struct Mid {
  float4 at : SV_Position;
  float3 wp : WP;
  float3 n : N;
  float2 uv : UV;
  float4 light : LIGHT;   // xyz: where in the light picture, or the light itself; w: how much of the sun
  float4 edge : EDGE;
  float3 col : COL;
  nointerpolation uint2 id : ID;   // material | page, shade
};

// leaves go with the wind: further the higher they hang, a branch as one and each a little by itself; under a roof there is none
float3 blown(float3 p, uint mat) {
  [branch] if (matMore[mat].y == SWAYS && storm > 0.5) {
    float2 u = (p.xz - rainFrom.xy) * rainFrom.zw;
    float over = any(u < 0) || any(u > 1) ? 0 : rainMap.SampleLevel(smpPoint, u, 0);
    [flatten] if ((rainTop.x - p.y) / rainTop.y < over + 0.5 / rainTop.y) {
      float w = sin(time * 1.7 + p.x * 0.35 + p.z * 0.22) + 0.6 * sin(time * 2.9 + p.x * 0.8 - p.z * 0.5), f = sin(time * 10 + p.x * 9 + p.y * 7 + p.z * 8);
      float much = min(0.32, 0.02 + max(0, p.y - fogBase - 3.6) * 0.055) * gale.z;
      p.xz += gale.xy * (much * (0.75 + 0.42 * w)) + float2(f, -f) * (0.011 * gale.z);
      p.y -= much * much * 0.35;
    }
  }
  return p;
}
Mid world_vs(In i) {
  Mid o;
  i.pos = blown(i.pos, i.ids.x);
  o.wp = i.pos;
  o.at = placed(i.pos);
  o.n = i.n;
  o.uv = i.uv * 64.0;
  bool own = i.ids.y == 255;
  o.light = own ? float4(i.lrgb, i.ids.z / 255.0) : float4(i.luv.x, i.luv.y * fit.x, i.ids.y, 1);
  o.edge = i.edge;
  o.col = i.col.rgb * i.col.rgb;
  o.id = uint2(i.ids.x, i.ids.w | (own ? 256u : 0u));
  return o;
}

// the four pictures of the large screens lie by twos on two sheets, one over the other: which of them is on now, and the bright edge that wipes one away
float3 onScreen(float3 uvl, float first, float shade, out float edge) {
  float top = uvl.y > 0.5 ? 1 : 0, which = (uvl.z - first) * 2 + top, t = time / 9 + shade * 0.1, n = floor(t), f = (t - n) * 9;
  float2 p = float2(uvl.x, uvl.y - top * 0.5);
  float at = p.x + p.y * 0.35 - (f / 0.7) * 1.4;     // (less than nothing: the wipe has been here)
  edge = f < 0.7 ? exp(-sq(at * 14)) : 0;
  float show = fmod(which + n + (f < 0.7 && at > 0 ? 3 : 0), 4);
  return float3(p.x, p.y + (fmod(show, 2) > 0.5 ? 0.5 : 0), first + (show > 1.5 ? 1 : 0));
}
float4 world_ps(Mid i, bool front : SV_IsFrontFace) : SV_Target {
#ifdef HOLES
  if (holedAt(i.wp)) discard;
#endif
  float4 tint = matTint[i.id.x], look = matLook[i.id.x];
  float3 uvl = float3(i.uv, look.x);
  float kind = matMore[i.id.x].y, wipe = 0;
  float2 gx = ddx(i.uv), gy = ddy(i.uv);
  if (kind == SCREEN) uvl = onScreen(uvl, matMore[i.id.x].z, (i.id.y & 255) / 255.0, wipe);
#ifdef CUT
  float cut = surfCut.Sample(smpAniso, float3(i.uv, look.w < 0 ? -look.w - 1 : 0));
  clip(cut - 0.5);
#endif
  float3 wa = abs(i.n);
  float2 mp = wa.y > 0.6 ? i.wp.xz : wa.x > wa.z ? i.wp.zy : i.wp.xy;
  float4 big = noiseTex.Sample(smpWrap, mp * 0.043);
  // (what has come off it, has here and there: else the same patches would be seen again every three metres)
  float other = matMore[i.id.x].x;
#ifdef LOW
  if (other >= 0) { float gone = noiseTex.SampleLevel(smpWrap, mp * 0.029 + 0.13, 0).r * 0.75 + big.g * 0.25; if (smoothstep(0.48, 0.58, gone) <= fine(i.at.xy)) uvl.z = other; }
#endif
  float4 a = surfCol.SampleGrad(smpAniso, uvl, gx, gy);
  float3 V = eye - i.wp;
  float dist = length(V);
  V /= dist;
  float3 ng = normalize(i.n);
#ifdef CUT
  if (!front) ng = -ng;
#endif
  // the way the surface's picture lies, out of how it changes over the screen
  float3 dx = ddx(i.wp), dy = ddy(i.wp), px = cross(dy, ng), py = cross(ng, dx);
  float2 ux = gx, uy = gy;
  float3 T = px * ux.x + py * uy.x, B = px * ux.y + py * uy.y;
  float inv = rsqrt(max(max(dot(T, T), dot(B, B)), 1e-20)) * (dot(dx, px) < 0 ? -1 : 1);   // (as in model.hlsl: or every joint would stand out and every brick lie sunk)
  float2 w = (surfWay.SampleGrad(smpAniso, uvl, gx, gy) * 2 - 1) * look.z;
#ifndef LOW
  [branch] if (other >= 0) {
    float gone = noiseTex.SampleLevel(smpWrap, mp * 0.029 + 0.13, 0).r * 0.75 + noiseTex.SampleLevel(smpWrap, mp * 0.11 + 0.61, 0).g * 0.25;
    float k = smoothstep(0.50, 0.58, gone);
    float3 o = float3(i.uv * 0.83 + 0.29, other);
    a = lerp(surfCol.SampleGrad(smpAniso, o, ux * 0.83, uy * 0.83), a, k);
    w = lerp((surfWay.SampleGrad(smpAniso, o, ux * 0.83, uy * 0.83) * 2 - 1) * look.z, w, k);
  }
#endif
  float3 n = normalize(ng * sqrt(saturate(1 - dot(w, w))) + (T * w.x + B * w.y) * inv);
  if (!all(abs(n) < 2)) n = ng;

  // the lie of the land in it: no two walls quite one colour, none the same all over
  float shade = (i.id.y & 255) / 255.0;
#ifdef LOW
  float4 mid = big.gbar;
#else
  float4 mid = noiseTex.Sample(smpWrap, mp * 0.31 + 0.37);
#endif
  float3 albedo = a.rgb * tint.rgb * i.col * (0.93 + 0.14 * shade) * (0.84 + 0.32 * big.r) * (0.93 + 0.14 * mid.g);
  float rough = saturate(a.a * tint.a * (0.92 + 0.16 * mid.r));

#ifndef LOW
  // corners are never quite sharp: they turn over a finger's breadth, and are the first to wear
  float R = max(0.011, dist * 0.0011);
  float4 e = saturate(1 - i.edge / R);
  if (dot(e, 1) > 0.001) {
    float3 el = px * ddx(i.edge.x) + py * ddy(i.edge.x), er = px * ddx(i.edge.y) + py * ddy(i.edge.y), eb = px * ddx(i.edge.z) + py * ddy(i.edge.z), et = px * ddx(i.edge.w) + py * ddy(i.edge.w);
    float3 bend = -(el * rsqrt(dot(el, el) + 1e-20) * e.x * e.x + er * rsqrt(dot(er, er) + 1e-20) * e.y * e.y + eb * rsqrt(dot(eb, eb) + 1e-20) * e.z * e.z + et * rsqrt(dot(et, et) + 1e-20) * e.w * e.w);
    n = normalize(n + bend * 0.75);
  }
  float4 ew = saturate(1 - i.edge / 0.03);
  float worn = max(max(ew.x, ew.y), max(ew.z, ew.w));
  worn = saturate(worn * 1.5 - 0.35 - mid.b * 0.9);
  albedo = lerp(albedo, albedo * 1.35 + 0.03, worn * 0.5);
#endif

  // ---- the houses across the street: storey over storey of windows, here and there one lit
  float3 own = 0;
  if (kind == CITY && abs(ng.y) < 0.5) {
    float2 g = float2(abs(ng.x) > 0.5 ? i.wp.z : i.wp.x, i.wp.y - fogBase) / float2(2.6, 3.2), c = floor(g), f = frac(g);
    float far = saturate(fwidth(g.x) * 2.2), h = hash21(c + shade * 91), h2 = hash21(c * 1.7 + shade * 37 + 5);
    // (two casements to each, a sill under it, a line at every storey)
    float2 in_ = smoothstep(0.0, 0.03 + far * 0.3, float2(min(f.x - 0.24, 0.76 - f.x), min(f.y - 0.30, 0.80 - f.y)));
    float bars = lerp(smoothstep(0.012, 0.022, abs(f.x - 0.5)) * smoothstep(0.012, 0.022, abs(f.y - 0.66)), 0.92, saturate(far * 3)), pane_ = in_.x * in_.y * step(0.5, c.y);
    albedo *= 1 - 0.35 * smoothstep(0.03, 0.0, abs(f.y - 0.04)) * (1 - far) + 0.5 * step(abs(f.y - 0.285), 0.014) * step(abs(f.x - 0.5), 0.29) * (1 - far);
    albedo = lerp(albedo, 0.02 + 0.10 * (1 - bars), pane_); rough = lerp(rough, 0.12, pane_ * bars);
    float on = step(0.72, h) * (0.18 + 0.82 * h2 * h2) * (1 - 0.35 * step(0.9, h2) * step(0.5, frac(time * 0.07 + h * 5)));
    // (curtains drawn to, or half; somewhere a television)
    float drawn = lerp(0.35, 1, smoothstep(0.015, 0.03, abs(abs(f.x - 0.5) - 0.24 * hash21(c + 3.3)))) * (abs(f.x - 0.5) > 0.24 * hash21(c + 3.3) ? 0.55 : 1), tv = h2 > 0.92 ? 0.55 + 0.45 * hash21(float2(floor(time * 5 + h * 40), c.x)) : 1;
    own = pane_ * bars * on * lerp(drawn, 0.8, far) * tv * (h2 < 0.7 ? float3(1.0, 0.60, 0.28) : h2 < 0.92 ? float3(0.85, 0.80, 0.68) : float3(0.30, 0.50, 1.0)) * (0.55 + 0.45 * smoothstep(0.3, 0.85, f.y)) * 0.75;
  }

  // ---- what the rain does to it, and water that has run in
  float out_ = 0, soaked = 0, film = 0;
  [branch] if (kind == POOL && ng.y > 0.5) {
    // (dark, still but for the drops; what stands about is seen in it)
    film = 1; rough = 0.03; n = ng;
    float2 lap = noiseTex.SampleLevel(smpWrap, i.wp.xz * 0.21 + time * float2(0.021, 0.013), 0).rg + noiseTex.SampleLevel(smpWrap, i.wp.zx * 0.33 - time * float2(0.017, 0.024), 0).gb - 1;
    if (dist < 24) lap += rings(i.wp.xz) * saturate(1.6 - dist * 0.066) * (storm > 0.5 ? rainOn(i.wp + ng * 0.3) : 0) * 1.5;
    n = normalize(n + float3(lap.x, 0, lap.y) * 0.11);
  } else
  [branch] if (storm > 0.5) {
    out_ = rainOn(i.wp + ng * 0.22);
    float2 wu = (i.wp.xz - rainFrom.xy) * rainFrom.zw;
    float4 wm = any(wu < 0) || any(wu > 1) ? float4(1, (rainTop.x - fogBase) / rainTop.y, 0, 0) : float4(wetMap.SampleLevel(smpLinear, wu, 0).r, wetMap.SampleLevel(smpPoint, wu, 0).g, wetMap.SampleLevel(smpLinear, wu, 0).ba);
    float up = saturate(ng.y * 2.5 - 1.2), low = i.wp.y - fogBase;
    float pool = wm.r * saturate((0.6 - abs(rainTop.x - wm.g * rainTop.y - i.wp.y)) * 5);
    soaked = max(out_, max(pool, wm.b * saturate((0.35 + 0.5 * wm.a - low) * 4)) * (ng.y > -0.5 ? 1 : 0));
    [branch] if (soaked > 0.003) {
      // (it stands where the floor is lowest; its edge is as uneven as that is)
      float hollow = big.b * 0.55 + mid.g * 0.25;
      film = saturate(soaked * 2.6 - hollow * 1.7 * (1 - soaked)) * lerp(0.8, 1, up);
      float deep = up * saturate((film * 1.55 - hollow * 1.35) * 3.2);
      albedo *= 1 - film * 0.20 * saturate(rough * 1.5);
      rough = lerp(rough, 0.17, film * 0.9);
      rough = lerp(rough, 0.035, deep);
      n = normalize(lerp(n, ng, saturate(film * 0.4 + deep * 0.6)));
      float strikes = out_ * up;
      [branch] if (strikes > 0.05 && dist < 18) { float2 r2 = rings(i.wp.xz) * (0.35 + 0.65 * deep) * saturate(1.6 - dist * 0.09) * strikes; n = normalize(n + float3(r2.x, 0, r2.y) * 0.55); }
      // (out in the open the ground keeps its grain and its colour under the water: it is lit from all of the sky, and one has to see where one treads)
      albedo = lerp(albedo, albedo * 1.35 + 0.040, out_ * up);
      // (down a wall it runs in streaks)
      if (up < 0.1 && out_ > 0.05) { float2 q = float2(mp.x * 9, mp.y * 0.55 + time * 0.55); float st = noiseTex.SampleLevel(smpWrap, q * 0.11, 0).g; rough = lerp(rough, 0.10, smoothstep(0.45, 0.75, st) * out_ * 0.8); }
    }
  }

  if (!all(abs(n) < 2)) n = ng;
  Skin s;
  s.metal = look.y * saturate((0.82 - a.a) * 6);
  s.rough = clamp(rough, film > 0.01 ? 0.03 : 0.07, 1);
  s.f0 = lerp(0.04, albedo, s.metal);
  s.albedo = albedo * (1 - s.metal);
  s.n = n;
  s.ao = 1;

  // what the map knows of the light here
  float3 base;
  float4 way;
  if (i.id.y & 256u) { base = i.light.rgb * openLeft(i.wp + ng * 0.15); way = float4(ng * 0.4 + float3(0, 0.25, 0), i.light.w); }
  else {
    base = lightTex.SampleLevel(smpLinear, i.light.xyz, 0);
    if (fit.y > 0.5) base *= leftTex.SampleLevel(smpLinear, i.light.xyz, 0);
    float4 q = lightDirTex.SampleLevel(smpLinear, i.light.xyz, 0);
    way = float4(q.xyz * 2 - 1, q.w);
  }
  float slant = clamp((0.34 + dot(way.xyz, n)) / max(0.12, 0.34 + dot(way.xyz, ng)), 0.35, 1.9);
  // (under a storm the fourth of them is the sky's: how much of it gets here, by its root)
  float3 fromSky = storm > 0.5 ? skyNow.rgb * sq(way.w) : 0;
#ifndef LOW
  s.ao = aoTex.SampleLevel(smpLinear, i.at.xy * invScreen, 0);
#endif
  const float3 on = houseAt(i.wp);
  base *= on;
#ifndef LOW
  // the net of light the tank's water throws: on what stands in it, and out over the floor beside it
  [branch] if (tank.w > 0) {
    float2 away = max(0, abs(i.wp.xz - tank.xy) - tank.zw);
    float near_ = saturate(1 - max(away.x, away.y) / 4.5) * saturate(3 - (i.wp.y - fogBase - 3) * 0.7);
    [branch] if (near_ > 0) {
      bool under = away.x + away.y < 0.02 && i.wp.y > tankMore.x - 0.25 && i.wp.y < waterOver(i.wp.xz);
      float w = caustic(i.wp.xz * (under ? 1.6 : 0.8) + i.wp.y * 0.3);
      base *= under ? 0.65 + 2.3 * w : 1 + near_ * near_ * (w - 0.22) * 0.9 * (tankMore.z < 0 ? 1 : floodMore.w);
    }
  }
#endif
  base = sane(base); fromSky = sane(fromSky);
  float3 amb = (base * slant + fromSky) * s.ao;
  base += fromSky;
  float3 c = s.albedo * amb;
#ifndef LOW
  // down through the water of a pool to its tiles: bent by its surface, lamps under it, and the net of light they throw
  [branch] if (kind == POOL && ng.y > 0.5) {
    float3 d = refract(-V, n, 0.75);
    float down = max(0.25, -d.y), way_ = 0.55 / down;
    float2 b = i.wp.xz + d.xz / down * 0.55, g = abs(frac(b / 0.25) - 0.5);
    float line_ = smoothstep(0.44, 0.48, max(g.x, g.y)) * saturate(1.4 - dist * 0.05), tone = hash21(floor(b / 0.25));
    float3 tile = lerp(lerp(float3(0.06, 0.27, 0.34), float3(0.12, 0.42, 0.48), tone * tone), float3(0.02, 0.09, 0.11), line_ * 0.6);
    c += tile * (base * 0.8 + skyNow.rgb * 0.4 + float3(0.16, 0.34, 0.40) * on) * exp(-way_ * float3(1.2, 0.25, 0.18)) * (0.50 + 1.7 * caustic(b * 1.3));
  }
#else
  if (kind == POOL && ng.y > 0.5) c += (float3(0.020, 0.105, 0.125) + base * float3(0.05, 0.22, 0.26)) * on;
#endif
  [branch] if (dot(sunCol, 1) > 1e-4) c += sane(lit(s, V, sunDir, sunCol * sunAt(i.wp, ng, i.at.xy, way.w)));
  c = sane(c) + lampsOn(s, V, i.wp);
  // what is mirrored in it: the sky, as much of it as can be from here
  float nv = saturate(dot(n, V));
  float3 r = reflect(-V, n);
  float open = storm > 0.5 ? saturate(way.w * 1.1 - 0.05) : saturate(luma(base) / max(luma(skyUp) * 0.318, 1e-3) * 1.15);
#ifdef LOW
  float3 env = skyUp * 0.318 * (0.55 + 0.45 * saturate(r.y + 0.4));
  [branch] if (s.rough < 0.5) env = skySeen(r, s.rough * 6);
#else
  float3 env = skySeen(r, s.rough * 6);
#endif
  if (storm > 0.5) env = (env + skyNow.rgb * saturate(r.y * 2 + 0.4));
  env = lerp(base * (0.7 + 0.6 * saturate(dot(way.xyz, r) + 0.3)), env, open * open);
  float3 room;
#ifndef LOW
  // (a floor that is wet or polished shows what stands on it. What it shows of the whole place besides is only a haze of it)
  bool wetly = echo.x > 0.5 && ng.y > 0.7 && s.rough < 0.34 && dist < 70;
  [branch] if (s.rough < 0.62 && roomAt(i.wp, ng, r, wetly ? max(s.rough, 0.30) : s.rough, room)) env = lerp(room, env, smoothstep(0.5, 0.62, s.rough));
  [branch] if (wetly) {
    float u1 = fine(i.at.xy + 3.7), u2 = fine(i.at.yx + 29.1) * 6.2832;
    float2 lean = float2(cos(u2), sin(u2)) * (sq(s.rough) * 1.3 * sqrt(max(0, -log(max(1 - u1 * 0.96, 0.04)))));
    float3 r2 = reflect(-V, normalize(n + float3(lean.x, 0, lean.y)));
    r2.y = max(r2.y, 0.004);
    float4 ec = echoAt(i.wp + ng * 0.01, normalize(r2), i.at.xy);
    env = lerp(env, ec.rgb, ec.a * saturate((0.34 - s.rough) * 9) * saturate((70 - dist) * 0.1));
  }
#else
  [branch] if (s.rough < 0.62 && roomAt(i.wp, ng, r, max(s.rough, 0.14), room)) env = lerp(room, env, smoothstep(0.5, 0.62, s.rough));
#endif
  c += sane(env * mirrored(s.f0, s.rough, nv) * lerp(s.ao, 1, 0.3));
  if (look.w > 0) {
    float3 k = kind == LASTS ? house : on;
    if (kind == RUNS) { float t = (i.wp.x + i.wp.z + i.wp.y) * 0.9 - time * 3.4; k *= 0.42 + 1.75 * pow(saturate(0.5 + 0.5 * sin(t)), 7); }
    else if (kind == RISES) { float t = i.wp.y * 1.15 - time * 1.9; k *= 0.5 + 1.5 * pow(saturate(0.5 + 0.5 * sin(t)), 5); }
    else if (kind == PULSES) { float t = atan2(i.wp.x, i.wp.z + 3) * 3 + i.wp.y * 1.6 - time * 1.9; k *= 0.5 + 1.5 * pow(saturate(0.5 + 0.5 * sin(t)), 5); }
    else if (kind == SCREEN || kind == SHOWN) k *= (0.94 + 0.06 * sin(i.uv.y * 1024 * 1.6 + time * 9)) * (0.97 + 0.03 * sin(time * 47 + shade * 60));
    c += a.rgb * tint.rgb * look.w * 0.55 * k + wipe * float3(0.7, 1.1, 1.5) * on;
  }
  c += own;
  return float4(sane(fogged(c, i.wp)) * expose, 1);
}

// ---- glass. What is wet on its other side: drops that hang on it, and those that have grown too heavy and run down, each with its trail
// (p in metres, y up; out: how it leans there, and how much of it is drop)
// (dot: how much of the glass one dot of the screen covers, in metres: what is smaller than that is not drawn, or it would only be noise)
float3 dropsOn(float2 p, float wet_, float dot_) {
  float3 o = 0;
  float runs = saturate(2 - dot_ / 0.0055);
  // that run: a lane each, nine centimetres wide
  float lane = floor(p.x / 0.09), h = hash21(float2(lane, 3)), sp = 0.10 + 0.22 * h, len = 0.62;
  float y = p.y / len + time * sp / len + h * 17, n = floor(y), f = y - n;
  float2 q = hash22(float2(lane, n));
  float at = 0.22 + 0.5 * q.y, cx = (lane + 0.28 + 0.44 * q.x) * 0.09 + sin(p.y * 38 + h * 40) * 0.0035, r = 0.006 + 0.0045 * q.y;
  [branch] if (runs > 0 && hash21(float2(lane, n + 31)) < wet_ * 0.85) {
    float2 d = float2(p.x - cx, (f - at) * len) / r;
    d.y *= d.y > 0 ? 0.62 : 1;
    float l = dot(d, d);
    if (l < 1) o = float3(d, 1 - l * l) * runs;
    else if (d.y > 0 && f - at < 0.42) { float u = (p.x - cx) / (r * 0.55), k = saturate(1 - (f - at) / 0.42); if (abs(u) < 1) o = float3(u * 0.55 * k, 0, (1 - u * u) * 0.6 * k) * runs; }
  }
  // that hang
  [unroll] for (int k = 0; k < 2; k++) {
    float z = k ? 0.021 : 0.037, seen_ = saturate(2 - dot_ / (z * 0.10));
    if (seen_ <= 0) continue;
    float2 g = p / z + k * 5.3, c = floor(g), e = hash22(c + k * 11);
    float life = frac(time * 0.05 * (0.6 + e.x) + e.y), rr = (0.13 + 0.24 * hash21(c + 7.7)) * smoothstep(0, 0.15, life) * smoothstep(1, 0.8, life);
    float2 d = (frac(g) - 0.5 - (e - 0.5) * 0.5) / max(rr, 1e-3);
    float l = dot(d, d);
    if (l < 1 && hash21(c + 1.9) < wet_ * 0.7 && o.z < 0.2) o = float3(d, 1 - l * l) * seen_;
  }
  return o;
}
float4 glass_ps(Mid i) : SV_Target {
  float3 V = eye - i.wp, ng = normalize(i.n);
  float dist = length(V);
  V /= dist;
  if (dot(ng, V) < 0) ng = -ng;
  [branch] if (matMore[i.id.x].y == TANK && tank.w > 0) {
    // ---- into the great tank: what is in there as the water leaves it, bent a little, the light of its lamps in shafts; the room mirrored in front of that
    float3 D = -V, q = i.wp;
    bool in_ = (q.z > tank.y ? D.z < 0 : D.z > 0), dry = q.y > waterOver(float2(q.x, clamp(q.z, tank.y - tank.w + 0.05, tank.y + tank.w - 0.05)));
    float nv0 = saturate(dot(ng, V)), f0 = 0.05 + 0.95 * pow(1 - nv0, 5);
    float3 r0 = reflect(-V, ng), e0 = 0;
    if (!roomAt(q + ng * 0.12, ng, r0, 0.05, e0)) e0 = i.light.rgb * houseAt(q) * 0.5;
    if (!in_ || dry) return float4(fogged(e0 * f0, q) * expose, f0);
    float3 bent = normalize(refract(D, ng, 0.76) + float3(lerp(-0.5, 0.5, noiseTex.SampleLevel(smpWrap, q.xy * 0.21 + time * 0.03, 0).r), lerp(-0.5, 0.5, noiseTex.SampleLevel(smpWrap, q.xy * 0.19 - time * 0.02, 0).g), 0) * 0.02);
    float t = tankWay(q, bent);
    float3 S = tankGlow(q + bent * min(t, 1.0));
#ifndef LOW
    // (to whatever stands in it, or right through)
    float2 uv = 0;
    float to_ = t;
    [unroll] for (int k = 0; k < 2; k++) {
      float3 p = q + bent * to_ - eye;
      float z = dot(p, eyeFwd);
      uv = float2(dot(p, eyeRight) / (z * tanX), -dot(p, eyeUp) / (z * tanY)) * 0.5 + 0.5;
      float s = echo.x > 0.5 ? halfZ.SampleLevel(smpPoint, saturate(uv), 0) : 1e4;
      to_ = min(t, max(0.05, to_ + (s - z) / max(0.2, dot(bent, eyeFwd))));
    }
    float3 through = behindTex.SampleLevel(smpLinear, saturate(uv), 0) / max(expose, 1e-4), T = exp(-TANK_A * to_);
    // (light falls in from the lamps over it)
    float shaft = 0;
    [unroll] for (int j = 0; j < 4; j++) { float3 p = q + bent * (to_ * (j + 0.5) / 4); shaft += pow(noiseTex.SampleLevel(smpWrap, float2(p.x * 0.17 + p.y * 0.022 + time * 0.012, p.z * 0.11 + time * 0.009), 0).r, 3) * exp(-(tankMore.y - p.y) * 0.45); }
    float3 c = through * T + S * (1 - T) + tankMore.w * float3(0.05, 0.16, 0.19) * shaft * 0.25 * to_;
    // (its surface from below: a mirror)
    float top = waterOver(q.xz) - q.y;
    c += tankMore.w * float3(0.35, 0.6, 0.65) * exp(-top * 26) * (0.35 + 0.65 * noiseTex.SampleLevel(smpWrap, float2(q.x * 0.4 + time * 0.05, 0.3), 0).g);
    c = lerp(c, e0, f0);
    return float4(sane(fogged(c, q)) * expose, 1);
#else
    float a = 1 - exp(-0.35 * t);
    return float4(fogged(lerp(S * a * 1.6, e0, f0), q) * expose, saturate(a + f0));
#endif
  }
  float3 n = ng, light = i.light.rgb * houseAt(i.wp) * openLeft(i.wp) + (storm > 0.5 ? skyNow.rgb * sq(i.light.w) : 0);
  float2 mp = abs(ng.y) > 0.6 ? i.wp.xz : abs(ng.x) > abs(ng.z) ? i.wp.zy : i.wp.xy;
  float4 big = noiseTex.Sample(smpWrap, mp * 0.23), small = noiseTex.Sample(smpWrap, mp * 1.9);
  float outside = 0, inside = 0;
  float3 drop = 0;
  [branch] if (storm > 0.5) {
    inside = rainOn(i.wp + ng * 0.35);
    outside = max(inside, rainOn(i.wp - ng * 0.35));
#ifndef LOW
    [branch] if (outside > 0.02 && dist < 22) {
      if (abs(ng.y) > 0.6) { float2 r = rings(mp * 1.3); drop = float3(r * 1.3 + (noiseTex.SampleLevel(smpWrap, mp * 0.35 + time * 0.03, 0).rg - 0.5) * 0.4, saturate(length(r) * 1.4)) * saturate((15 - dist) * 0.2); }
      else drop = dropsOn(mp, saturate(0.35 + 0.8 * big.g) * raining, dist * tanY * 2 * invScreen.y / max(0.25, abs(dot(ng, V))));
    }
#endif
  }
  // (never quite flat: what is seen in it wavers from pane to pane)
  n = normalize(ng + (big.gba - 0.5) * 0.013);
  float nv = saturate(dot(n, V)), f = 0.04 + 0.96 * pow(1 - nv, 5);
  f = 2 * f / (1 + f);
  float3 r = reflect(-V, n), env;
  [branch] if (!roomAt(i.wp + ng * 0.12, ng, r, 0.03, env)) {
    float open = storm > 0.5 ? saturate(i.light.w + inside) : saturate(luma(light) / max(luma(skyUp) * 0.318, 1e-3) + 0.15);
    env = skySeen(r, 0.8) * lerp(0.25, 1, open);
  }
  float dirt = saturate(big.r * 1.3 - 0.45) * 0.05 + small.r * 0.012;
  float3 c = env * f + dirt * float3(0.95, 0.96, 0.92) * light;
  float a = saturate(f * 0.92 + dirt + 0.035);
  Skin s;
  s.albedo = 0; s.rough = 0.07; s.n = n; s.metal = 0; s.f0 = 0.04; s.ao = 1;
  [branch] if (dot(sunCol, 1) > 1e-4) c += sane(lit(s, V, sunDir, sunCol * sunAt(i.wp, n, i.at.xy, i.light.w))) * 0.5;
  s.rough = 0.12;
  c += lampsOn(s, V, i.wp);
#ifndef LOW
  // a drop turns what is behind it upside down
  [branch] if (drop.z > 0.01) {
    float3 side = abs(ng.y) > 0.6 ? float3(1, 0, 0) : normalize(cross(float3(0, 1, 0), ng)) * (abs(ng.x) > abs(ng.z) ? 1 : 1), upw = abs(ng.y) > 0.6 ? float3(0, 0, 1) : float3(0, 1, 0);
    float3 mx = abs(ng.y) > 0.6 ? side : abs(ng.x) > abs(ng.z) ? float3(0, 0, 1) : float3(1, 0, 0), lean = mx * drop.x + upw * drop.y;
    float2 off = float2(dot(lean, eyeRight), -dot(lean, eyeUp)) * (abs(ng.y) > 0.6 ? 0.03 : -0.045) / max(0.6, sqrt(dist));
    float3 through = behindTex.SampleLevel(smpLinear, saturate(i.at.xy * invScreen + off), 0) / max(expose, 1e-4);
    float k = saturate(drop.z * 1.4) * outside;
    float3 dn = normalize(ng + lean * 0.9), rr = reflect(-V, dn), glint = env * 0.22 + light * pow(saturate(dn.y * 0.6 + 0.4), 3) * 0.10;
    c = lerp(c, through * 0.94 + glint, k);
    a = lerp(a, 1, k);
  }
#endif
  return sane(float4(fogged(c, i.wp) * expose, a));
}

struct PosIn { float3 pos : POSITION; };
float4 depth_vs(PosIn i) : SV_Position { return placed(i.pos); }
float4 shadow_vs(PosIn i) : SV_Position { float4 p = mul(castMat, float4(i.pos, 1)); p.z = max(p.z, 0.0); return p; }
struct CutMid { float4 at : SV_Position; float3 uv : UV; };
struct CutIn { float3 pos : POSITION; float2 uv : UV; uint4 ids : IDS; };
CutMid cutdepth_vs(CutIn i) { CutMid o; o.at = placed(blown(i.pos, i.ids.x)); o.uv = float3(i.uv * 64.0, max(0, -matLook[i.ids.x].w - 1)); return o; }
CutMid cutshadow_vs(CutIn i) { CutMid o; o.at = mul(castMat, float4(i.pos, 1)); o.uv = float3(i.uv * 64.0, max(0, -matLook[i.ids.x].w - 1)); return o; }
void cutdepth_ps(CutMid i) { clip(surfCut.Sample(smpAniso, i.uv) - 0.5); }

// ---- where a round has gone right through: the faces it went by are left out there (where things are is all that has to know it: what lies behind is
// nearer then), and the way through the wall is drawn between them
struct HoleMid { float4 at : SV_Position; float3 wp : WP; };
HoleMid holedepth_vs(PosIn i) { HoleMid o; o.wp = i.pos; o.at = placed(i.pos); return o; }
void holedepth_ps(HoleMid i) { if (holedAt(i.wp)) discard; }
struct TunnelMid { float4 at : SV_Position; float3 wp : WP; float3 n : N; float2 u : U; nointerpolation uint id : ID; };
TunnelMid tunnel_vs(uint v : SV_VertexID, uint id : SV_InstanceID) {
  TunnelMid o;
  float4 a = holeList[id * 5], b = holeList[id * 5 + 1];
  float3 d = b.xyz - a.xyz;
  float L = max(length(d), 1e-3);
  d /= L;
  uint s = v / 6, c = v % 6;
  float e = c == 1 || c == 2 || c == 4 ? 1 : 0, w = (s + (c == 2 || c == 4 || c == 5 ? 1 : 0)) * (PI / 4), si, co;
  sincos(w, si, co);
  float3 t = normalize(abs(d.y) < 0.9 ? cross(d, float3(0, 1, 0)) : float3(1, 0, 0)), m = t * co + cross(d, t) * si;
  float along = lerp(-0.04, L + 0.04, e), r = lerp(a.w, b.w, e) * 1.12;
  o.wp = a.xyz + d * along + m * r;
  o.n = -m; o.u = float2(along / L, w); o.id = id;
  o.at = mul(viewProj, float4(o.wp, 1));
  return o;
}
float4 tunnel_ps(TunnelMid i) : SV_Target {
  float4 a = holeList[i.id * 5], b = holeList[i.id * 5 + 1], n = holeList[i.id * 5 + 2], col = holeList[i.id * 5 + 3], li = holeList[i.id * 5 + 4];
  // (no further than the two faces)
  clip(dot(a.xyz - i.wp, n.xyz));
  clip(dot(i.wp - b.xyz, n.xyz));
  float g = noiseTex.SampleLevel(smpWrap, float2(i.u.y * 0.31, i.u.x * 0.7) + n.w, 0).r, end = saturate(1 - 2.2 * min(abs(i.u.x), abs(1 - i.u.x)));
  float3 light = li.rgb * houseAt(i.wp) + (storm > 0.5 ? skyNow.rgb * sq(col.w) : 0);
  float3 c = col.rgb * (0.45 + 0.8 * g) * light * (0.10 + 0.55 * end * end);
  return float4(sane(fogged(c, i.wp)) * expose, 1);
}

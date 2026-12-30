// All that stands still: walls, floors, roofs, props. One draw for each piece of the map, whatever it is made of.
//! vs_5_0 world_vs
//! ps_5_0 world_ps
//! ps_5_0 world_ps CUT=1
//! ps_5_0 world_ps LOW=1
//! ps_5_0 world_ps LOW=1 CUT=1
//! ps_5_0 glass_ps
//! vs_5_0 depth_vs
//! vs_5_0 cutdepth_vs
//! ps_5_0 cutdepth_ps
//! vs_5_0 shadow_vs
//! vs_5_0 cutshadow_vs
#include "common.hlsli"

cbuffer Mats : register(b1) { float4 matTint[256]; float4 matLook[256]; float4 matMore[256]; };  // tint, roughness | layer, bare metal, relief, glow (above 0) / flags (below) | what it is most of the way (a layer, or -1)
cbuffer Cascade : register(b2) { float4x4 castMat; };

Texture2DArray<float4> surfCol : register(t0);
Texture2DArray<float2> surfWay : register(t1);
Texture2DArray<float> surfCut : register(t2);
Texture2DArray<float3> lightTex : register(t3);
Texture2DArray<float4> lightDirTex : register(t4);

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

Mid world_vs(In i) {
  Mid o;
  o.wp = i.pos;
  o.at = mul(viewProj, float4(i.pos, 1));
  o.n = i.n;
  o.uv = i.uv * 64.0;
  bool own = i.ids.y == 255;
  o.light = own ? float4(i.lrgb, i.ids.z / 255.0) : float4(i.luv, i.ids.y, 1);
  o.edge = i.edge;
  o.col = i.col.rgb * i.col.rgb;
  o.id = uint2(i.ids.x, i.ids.w | (own ? 256u : 0u));
  return o;
}

float4 world_ps(Mid i, bool front : SV_IsFrontFace) : SV_Target {
  float4 tint = matTint[i.id.x], look = matLook[i.id.x];
  float3 uvl = float3(i.uv, look.x);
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
  float4 a = surfCol.Sample(smpAniso, uvl);
  float3 V = eye - i.wp;
  float dist = length(V);
  V /= dist;
  float3 ng = normalize(i.n);
#ifdef CUT
  if (!front) ng = -ng;
#endif
  // the way the surface's picture lies, out of how it changes over the screen
  float3 dx = ddx(i.wp), dy = ddy(i.wp), px = cross(dy, ng), py = cross(ng, dx);
  float2 ux = ddx(i.uv), uy = ddy(i.uv);
  float3 T = px * ux.x + py * uy.x, B = px * ux.y + py * uy.y;
  float inv = rsqrt(max(max(dot(T, T), dot(B, B)), 1e-20));
  float2 w = (surfWay.Sample(smpAniso, uvl) * 2 - 1) * look.z;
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

  Skin s;
  s.metal = look.y * saturate((0.82 - a.a) * 6);
  s.rough = clamp(rough, 0.07, 1);
  s.f0 = lerp(0.04, albedo, s.metal);
  s.albedo = albedo * (1 - s.metal);
  s.n = n;
  s.ao = 1;

  // what the map knows of the light here
  float3 base;
  float4 way;
  if (i.id.y & 256u) { base = i.light.rgb; way = float4(ng * 0.4 + float3(0, 0.25, 0), i.light.w); }
  else {
    base = lightTex.SampleLevel(smpLinear, i.light.xyz, 0);
    float4 q = lightDirTex.SampleLevel(smpLinear, i.light.xyz, 0);
    way = float4(q.xyz * 2 - 1, q.w);
  }
  float slant = clamp((0.34 + dot(way.xyz, n)) / max(0.12, 0.34 + dot(way.xyz, ng)), 0.35, 1.9);
#ifndef LOW
  s.ao = aoTex.SampleLevel(smpLinear, i.at.xy * invScreen, 0);
#endif
  float3 amb = base * slant * s.ao;
  float sun = sunAt(i.wp, ng, i.at.xy, way.w);
  float3 c = s.albedo * amb;
  c += lit(s, V, sunDir, sunCol * sun);
  c += lampsOn(s, V, i.wp);
  // what is mirrored in it: the sky, as much of it as can be from here
  float nv = saturate(dot(n, V));
  float3 r = reflect(-V, n);
  float open = saturate(luma(base) / max(luma(skyUp) * 0.318, 1e-3) * 1.15);
#ifdef LOW
  float3 env = skyUp * 0.318 * (0.55 + 0.45 * saturate(r.y + 0.4));
  [branch] if (s.rough < 0.5) env = skyCube.SampleLevel(smpLinear, r, s.rough * 6).rgb;
#else
  float3 env = skyCube.SampleLevel(smpLinear, r, s.rough * 6).rgb;
#endif
  env = lerp(base * (0.7 + 0.6 * saturate(dot(way.xyz, r) + 0.3)), env, open * open);
  float3 room;
  [branch] if (s.rough < 0.62 && roomAt(i.wp, ng, r, s.rough, room)) env = lerp(room, env, smoothstep(0.5, 0.62, s.rough));
  c += env * mirrored(s.f0, s.rough, nv) * lerp(s.ao, 1, 0.3);
  if (look.w > 0) c += a.rgb * tint.rgb * look.w * 0.55;
  return float4(fogged(c, i.wp) * expose, 1);
}

float4 glass_ps(Mid i, bool front : SV_IsFrontFace) : SV_Target {
  float4 tint = matTint[i.id.x];
  float3 V = normalize(eye - i.wp), n = normalize(i.n);
  if (!front) n = -n;
  float4 big = noiseTex.Sample(smpWrap, i.uv * 0.7), fineN = noiseTex.Sample(smpWrap, i.uv * 3.1);
  n = normalize(n + (big.gba - 0.5) * 0.02);
  float nv = saturate(dot(n, V)), f = 0.04 + 0.96 * pow(1 - nv, 5);
  float3 r = reflect(-V, n);
  float open = saturate(luma(i.light.rgb) / max(luma(skyUp) * 0.318, 1e-3) + 0.15);
  float3 env = skyCube.SampleLevel(smpLinear, r, 0.8).rgb * lerp(0.25, 1, saturate(open));
  float dirt = saturate(big.r * 1.3 - 0.35) * 0.16 + fineN.r * 0.03;
  float sun = sunAt(i.wp, n, i.at.xy, i.light.w);
  Skin s;
  s.albedo = 0; s.rough = 0.09; s.n = n; s.metal = 0; s.f0 = 0.04; s.ao = 1;
  float3 c = env * f + lit(s, V, sunDir, sunCol * sun) + dirt * float3(0.9, 0.86, 0.78) * (skyUp * 0.2 * open + sunCol * sun * 0.12);
  float alpha = saturate(f + dirt + 0.07 + (1 - luma(tint.rgb)) * 0.1);
  return float4(fogged(c, i.wp) * expose, alpha);
}

struct PosIn { float3 pos : POSITION; };
float4 depth_vs(PosIn i) : SV_Position { return mul(viewProj, float4(i.pos, 1)); }
float4 shadow_vs(PosIn i) : SV_Position { float4 p = mul(castMat, float4(i.pos, 1)); p.z = max(p.z, 0.0); return p; }
struct CutMid { float4 at : SV_Position; float3 uv : UV; };
struct CutIn { float3 pos : POSITION; float2 uv : UV; uint4 ids : IDS; };
CutMid cutdepth_vs(CutIn i) { CutMid o; o.at = mul(viewProj, float4(i.pos, 1)); o.uv = float3(i.uv * 64.0, max(0, -matLook[i.ids.x].w - 1)); return o; }
CutMid cutshadow_vs(CutIn i) { CutMid o; o.at = mul(castMat, float4(i.pos, 1)); o.uv = float3(i.uv * 64.0, max(0, -matLook[i.ids.x].w - 1)); return o; }
void cutdepth_ps(CutMid i) { clip(surfCut.Sample(smpAniso, i.uv) - 0.5); }

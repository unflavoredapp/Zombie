// Open country: the land, what grows on it, its water, the hills beyond it.
//! vs_5_0 land_vs
//! vs_5_0 landdepth_vs
//! ps_5_0 land_ps
//! ps_5_0 land_ps LOW=1
//! vs_5_0 beyond_vs
//! ps_5_0 beyond_ps
//! vs_5_0 plant_vs
//! vs_5_0 plantdepth_vs
//! vs_5_0 plantshadow_vs
//! ps_5_0 plant_ps
//! ps_5_0 plant_ps LOW=1
//! ps_5_0 plantdepth_ps
//! vs_5_0 tree_vs
//! vs_5_0 treeshadow_vs
//! ps_5_0 tree_ps
//! ps_5_0 treedepth_ps
//! vs_5_0 pic_vs
//! ps_5_0 pic_ps
//! ps_5_0 picdown_ps
//! vs_5_0 tuft_vs
//! ps_5_0 tuft_ps
//! vs_5_0 water_vs
//! ps_5_0 water_ps
//! ps_5_0 water_ps LOW=1
#include "common.hlsli"

cbuffer Cascade : register(b2) { float4x4 castMat; };
cbuffer Land : register(b3) {
  float4 landSize;      // half of it, corners along a side, 1 / that, how far grass goes
  float4 landLight;     // where its light is kept: from (u, v), how far
  float4 landPage;      // which page; how high the river stands, the lake; where the dam is
  float4 kindTint[8];   // each kind of ground: what its picture is multiplied by, how rough
  float4 kindLook[8];   // which picture, 1 / how wide that is, how deep its relief
  float4 blow;          // the wind: which way, how hard, how long it has been blowing
  float4 blast[4];      // blasts going through what grows: where, how far they have got
  float4 blastMore;     // ...how hard
  float4 picFace;       // pictures of trees: the way they face instead of the eye's (w 1)
};
Texture2DArray<float4> surfCol : register(t0);
Texture2DArray<float2> surfWay : register(t1);
Texture2DArray<float3> lightTex : register(t3);
Texture2DArray<float4> lightDirTex : register(t4);
Texture2D<float> heightTex : register(t24);
Texture2D<float2> slopeTex : register(t25);
Texture2D<float4> coverA : register(t26);
Texture2D<float4> coverB : register(t27);
Texture2D<float4> plantTex : register(t28);
Texture2D<float4> farPic : register(t29);
Texture2D<float4> farWay : register(t30);

#define MEADOW 0
#define WOODS 1
#define STUBBLE 2
#define EARTH 3
#define GRAVEL 4
#define MUD 5
#define CRAG 6
#define TARMAC 7

float2 landUv(float2 xz) { return (xz + landSize.x + 0.5) * landSize.z; }
float groundAt(float2 xz) {
  float2 f = clamp(xz + landSize.x, 0, landSize.y - 1.001), i = floor(f);
  f -= i;
  int3 c = int3(i, 0);
  float h10 = heightTex.Load(c + int3(1, 0, 0)), h01 = heightTex.Load(c + int3(0, 1, 0)), h00 = heightTex.Load(c), h11 = heightTex.Load(c + int3(1, 1, 0));
  return f.x + f.y <= 1 ? h00 + (h10 - h00) * f.x + (h01 - h00) * f.y : h11 + (h01 - h11) * (1 - f.x) + (h10 - h11) * (1 - f.y);
}
float3 groundWay(float2 xz, float mip) { float2 q = slopeTex.SampleLevel(smpLinear, landUv(xz), mip); return float3(q.x, sqrt(saturate(1 - dot(q, q))), q.y); }
float3 landUvl(float2 xz) { float2 t = saturate((xz + landSize.x) / (2 * landSize.x)); return float3(landLight.xy + t * landLight.zw, landPage.x); }
// how the meadow's colour changes over the land: lush here, dry there
float3 meadowHue(float2 xz) {
  float4 a = noiseTex.SampleLevel(smpWrap, xz * 0.0061, 0), b = noiseTex.SampleLevel(smpWrap, xz * 0.031 + 0.4, 0);
  float dry = saturate((a.r * 0.65 + b.g * 0.35 - 0.36) * 2.6), k = 0.80 + 0.40 * b.r;
  return lerp(float3(0.80, 0.96, 0.72), float3(1.30, 1.12, 0.86), dry) * k;
}

// ---------------------------------------------------------------- the land
struct LandIn { uint4 g : GRID; float4 at : AT; };       // a corner of the patch, 1: it hangs down from the edge | from x, z, a square's width, how far down
struct LandMid { float4 at : SV_Position; float3 wp : WP; };
float3 landPos(LandIn i) {
  float2 xz = i.at.xy + i.g.xy * i.at.z;
  return float3(xz.x, heightTex.Load(int3(clamp(xz + landSize.x, 0, landSize.y - 1), 0)) - i.g.z * i.at.w, xz.y);
}
LandMid land_vs(LandIn i) { LandMid o; o.wp = landPos(i); o.at = placed(o.wp); return o; }
float4 landdepth_vs(LandIn i) : SV_Position { return placed(landPos(i)); }

struct Ground { float4 a; float2 way; };
Ground groundPic(int k, float3 wp, float3 ng, float3 dx, float3 dy, float far_, bool side) {
  float4 l = kindLook[k];
  float2 p = wp.xz, gx = dx.xz, gy = dy.xz;
  if (side) { bool z = abs(ng.z) > abs(ng.x); p = z ? wp.xy : wp.zy; gx = z ? dx.xy : dx.zy; gy = z ? dy.xy : dy.zy; }
  Ground g;
  // (the same picture every two metres would be seen from afar: there it is taken larger, and turned)
  float s = l.y;
  [branch] if (far_ < 0.99) { g.a = surfCol.SampleGrad(smpAniso, float3(p * s, l.x), gx * s, gy * s); g.way = (surfWay.SampleGrad(smpAniso, float3(p * s, l.x), gx * s, gy * s) * 2 - 1) * l.z; }
  else { g.a = 0; g.way = 0; }
  [branch] if (far_ > 0.01) {
    float2 q = float2(p.x * 0.819 - p.y * 0.574, p.x * 0.574 + p.y * 0.819), qx = float2(gx.x * 0.819 - gx.y * 0.574, gx.x * 0.574 + gx.y * 0.819), qy = float2(gy.x * 0.819 - gy.y * 0.574, gy.x * 0.574 + gy.y * 0.819);
    s *= 0.213;
    g.a = lerp(g.a, surfCol.SampleGrad(smpAniso, float3(q * s, l.x), qx * s, qy * s), far_);
    g.way *= 1 - far_;
  }
  g.a.rgb *= kindTint[k].rgb; g.a.a = saturate(g.a.a * kindTint[k].a);
  return g;
}
float4 land_ps(LandMid i) : SV_Target {
  float3 V = eye - i.wp;
  float dist = length(V);
  V /= dist;
  float3 dx = ddx(i.wp), dy = ddy(i.wp);
  float2 uv = landUv(i.wp.xz);
  float2 q = slopeTex.Sample(smpLinear, uv);
  float3 ng = float3(q.x, sqrt(saturate(1 - dot(q, q))), q.y);
  // ---- what it is of here: one kind laid over another, their edges uneven
  float4 a = coverA.Sample(smpLinear, uv), b = coverB.Sample(smpLinear, uv);
  float4 n1 = noiseTex.Sample(smpWrap, i.wp.xz * 0.043), n2 = noiseTex.Sample(smpWrap, i.wp.xz * 0.23);
  float rag = (n1.g - 0.5) * 0.55 + (n2.r - 0.5) * 0.5;
  #define EDGE(v) smoothstep(0.34, 0.66, (v) + rag * saturate((v) * 6) * saturate((1 - (v)) * 6))
  float4 w0 = float4(1, 0, 0, 0), w1 = 0;
  #define OVER(w, c, v) { float t_ = (v); w0 *= 1 - t_; w1 *= 1 - t_; w.c += t_; }
  OVER(w0, y, EDGE(a.a))
  OVER(w0, z, smoothstep(0.4, 0.6, b.a + rag * 0.15))
  OVER(w0, w, EDGE(a.r))
  OVER(w1, x, EDGE(a.b))
  OVER(w1, y, EDGE(b.b) * 0.85)
  OVER(w1, z, EDGE(a.g))
  float in_ = (b.r * 255 - 128) / 16 + (n2.g - 0.5) * 0.8 + (n1.b - 0.5) * 0.5;      // m inside the edge of a road
  [branch] if (in_ > -0.7) {
    float kind = coverB.Load(int3(uv * landSize.y, 0)).g * 2.55, on = smoothstep(-0.25, 0.25, in_);
    if (kind < 0.5) { OVER(w1, x, smoothstep(-0.7, 0.0, in_) * 0.8) OVER(w1, w, smoothstep(0.10, 0.28, in_ + (n2.b - 0.5) * 0.25)) }
    else if (kind < 1.5) OVER(w1, x, on)
    else OVER(w0, w, on * (0.55 + 0.45 * smoothstep(0.35, 0.6, n1.r)))
  }
  // the two there is most of (less what there is of the third, or it would jump where they change places)
  float m1 = 0, m2 = 0, m3 = 0;
  int k1 = 0, k2 = 0;
  const float all_[8] = {w0.x, w0.y, w0.z, w0.w, w1.x, w1.y, w1.z, w1.w};
  [unroll] for (int k = 0; k < 8; k++) {
    float w = all_[k];
    if (w > m1) { m3 = m2; m2 = m1; k2 = k1; m1 = w; k1 = k; } else if (w > m2) { m3 = m2; m2 = w; k2 = k; } else m3 = max(m3, w);
  }
  float t = saturate((m2 - m3) / max(1e-4, m1 + m2 - 2 * m3));
  float far_ = saturate((dist - 16) / 42);
  bool side = ng.y < 0.74;
  Ground g = groundPic(k1, i.wp, ng, dx, dy, far_, side && k1 == CRAG);
  if (k1 == MEADOW) g.a.rgb *= meadowHue(i.wp.xz);
  bool stood = side && k1 == CRAG;
  [branch] if (t > 0.03) {
    Ground h = groundPic(k2, i.wp, ng, dx, dy, far_, side && k2 == CRAG);
    if (k2 == MEADOW) h.a.rgb *= meadowHue(i.wp.xz);
    float up = saturate((t - 0.5) * 1.9 + 0.5 + (luma(sqrt(h.a.rgb)) - luma(sqrt(g.a.rgb))) * 1.5 * saturate(t * 6));
    up *= saturate(t * 5);
    g.a = lerp(g.a, h.a, up); g.way = lerp(g.way, h.way, up);
    if (up > 0.5) stood = side && k2 == CRAG;
  }
  float3 albedo = g.a.rgb * (0.86 + 0.28 * n1.a) * (0.92 + 0.16 * n2.a);
  float rough = g.a.a, wet = w1.y;
  float3 n = ng;
  if (stood) { bool z = abs(ng.z) > abs(ng.x); n += z ? float3(g.way.x, -g.way.y, 0) : float3(0, -g.way.y, g.way.x); } else n += float3(g.way.x, 0, g.way.y);
  // (far off, where the picture has gone flat, the lie of the land is still uneven)
  float2 lumps = (noiseTex.Sample(smpWrap, i.wp.xz * 0.083).rg - 0.5) * 0.22 * far_;
  n = normalize(n + float3(lumps.x, 0, lumps.y));
  // ---- the light: what the map knows of it, and the sun
  float3 L = landUvl(i.wp.xz), base = sane(lightTex.SampleLevel(smpLinear, L, 0));
  float4 way = lightDirTex.SampleLevel(smpLinear, L, 0);
  way.xyz = way.xyz * 2 - 1;
  float slant = clamp((0.34 + dot(way.xyz, n)) / max(0.12, 0.34 + dot(way.xyz, ng)), 0.45, 1.7);
  float sun = dot(sunCol, 1) > 1e-4 ? sunAt(i.wp, ng, i.at.xy, way.w) : 0;
  float nl = saturate(dot(n, sunDir));
#ifdef LOW
  // (blades stand up: they catch a low sun that hardly touches the ground they stand on)
  float soft = w0.x + w0.z * 0.6;
  nl = lerp(nl, nl * 0.55 + 0.45 * saturate(sunDir.y + 0.12) + 0.10, soft * 0.7);
  float3 c = albedo * (base * slant + sunCol * (nl * sun / PI));
  { Skin s; s.albedo = albedo; s.rough = 1; s.n = n; s.metal = 0; s.f0 = 0.02; s.ao = 1; [branch] if (lights) c += lampsOn(s, V, i.wp); }
#else
  Skin s;
  s.albedo = albedo; s.metal = 0; s.f0 = 0.04; s.n = n;
  s.rough = clamp(lerp(rough, 0.30, wet * 0.8), 0.12, 1);
  s.albedo *= 1 - 0.35 * wet;
  s.ao = aoTex.SampleLevel(smpLinear, i.at.xy * invScreen, 0);
  float soft = w0.x + w0.z * 0.6;
  float bent = lerp(nl, nl * 0.55 + 0.45 * saturate(sunDir.y + 0.12) + 0.10, soft * 0.7);
  float3 c = s.albedo * (base * slant * s.ao + sunCol * (bent * sun / PI));
  // (against the light a meadow shines)
  c += s.albedo * sunCol * (sun * soft * 0.10 * pow(saturate(dot(-V, sunDir)), 5));
  if (s.rough < 0.8) { float3 full = lit(s, V, sunDir, sunCol * sun); c += max(0, full - s.albedo * sunCol * (nl * sun / PI)) * (1 - soft); float3 r = reflect(-V, n); c += skySeen(r, s.rough * 6) * mirrored(s.f0, s.rough, saturate(dot(n, V))) * s.ao * saturate(luma(base) * 3.14 / max(luma(skyUp), 1e-3)) * (1 - soft); }
  c += lampsOn(s, V, i.wp);
#endif
  return float4(sane(fogged(c, i.wp)) * expose, 1);
}

// ---------------------------------------------------------------- the hills beyond
struct BeyondIn { float3 pos : POSITION; float3 n : NORMAL; };
struct BeyondMid { float4 at : SV_Position; float3 wp : WP; float3 n : N; };
BeyondMid beyond_vs(BeyondIn i) { BeyondMid o; o.wp = i.pos; o.n = i.n; o.at = placed(i.pos); return o; }
float4 beyond_ps(BeyondMid i) : SV_Target {
  float3 n = normalize(i.n);
  float4 a = noiseTex.Sample(smpWrap, i.wp.xz * 0.0037), b = noiseTex.Sample(smpWrap, i.wp.xz * 0.021), c4 = noiseTex.Sample(smpWrap, i.wp.xz * 0.09);
  float h = i.wp.y + (a.r - 0.5) * 90 + (b.g - 0.5) * 40, steep = 1 - n.y + (b.r - 0.5) * 0.22;
  float wood = smoothstep(0.42, 0.55, a.g * 0.55 + b.b * 0.45 + 0.10) * smoothstep(300, 220, h) * smoothstep(0.52, 0.36, steep), rock = smoothstep(0.26, 0.40, steep), snow = smoothstep(330, 390, h) * smoothstep(0.52, 0.30, steep);
  float3 al = lerp(float3(0.085, 0.105, 0.040) * (0.7 + 0.6 * b.r), float3(0.175, 0.165, 0.150) * (0.55 + 0.7 * b.a + 0.2 * c4.r), rock);
  al = lerp(al, float3(0.020, 0.034, 0.016) * (0.6 + 0.9 * c4.g), wood);
  al = lerp(al, 0.62, snow);
  n = normalize(n + float3(b.r - 0.5, 0, b.g - 0.5) * 0.7 + float3(c4.r - 0.5, 0, c4.g - 0.5) * (wood * 0.9 + 0.25));
  float3 c = al / PI * (skyUp * (0.55 + 0.45 * n.y) * (1 - 0.45 * wood) + sunCol * saturate(dot(n, sunDir)));
  return float4(sane(fogged(c, i.wp)) * expose, 1);
}

// ---------------------------------------------------------------- what grows
struct PlantIn {
  float3 pos : POSITION; float4 n : NORMAL; float2 uv : UV; float4 more : MORE;          // shade, how far the wind takes it, when
  float4 at : AT; float2 turn : TURN; float4 light : LIGHT; uint kind : KIND;             // of the one that stands here: where, how large | which way round | the sun at its foot, middle, top; the sky
};
struct TreeIn { float4 at : AT; float2 turn : TURN; float4 light : LIGHT; uint kind : KIND; uint v : SV_VertexID; };
struct PlantMid { float4 at : SV_Position; float3 wp : WP; float3 n : N; float2 uv : UV; float4 light : LIGHT; };   // light: the sun, the sky, how deep in it is, how much shines through
static const float2 SIZES[9] = {float2(15, 3.7), float2(18.5, 3.98), float2(11, 3.14), float2(12, 5.64), float2(14.5, 5.8), float2(11, 4.95), float2(1.55, 1.27), float2(2.1, 1.72), float2(1.25, 1.03)};
// the wind, and blasts: where a point ends up that hangs at p
float3 windy(float3 p, float3 foot, float sway, float phase, float high) {
  float g = noiseTex.SampleLevel(smpWrap, foot.xz * 0.0045 - blow.xy * blow.w * 0.011, 0).r, much = blow.z * (0.35 + 1.5 * g * g);
  float t = blow.w * 1.35 + dot(foot.xz, float2(0.07, 0.05));
  float2 lean = blow.xy * (0.45 + 0.35 * sin(t) + 0.20 * sin(t * 2.3 + 1.7)) * much * sway * sway * high * 0.055;
  float f = blow.w * (5.5 + 2 * phase) + phase * 25.1;
  p.xz += lean; p.y -= dot(lean, lean) * 0.4 / max(high, 0.5);
  p += float3(sin(f), 0.6 * sin(f * 1.31 + 1), cos(f * 0.87)) * (sway * much * 0.035 * min(high, 4) * 0.35);
  [unroll] for (int k = 0; k < 4; k++) [branch] if (blastMore[k] > 0.001) {
    float3 d = p - blast[k].xyz;
    float l = max(0.5, length(d)), w = exp(-sq((l - blast[k].w) / 2.6)) * blastMore[k] / (1 + l * 0.09);
    p.xz += d.xz / l * (w * sway * min(high, 6) * 0.24);
  }
  return p;
}
// one that has been felled: turned down about its foot
float3 lying(float3 p, uint kind) {
  uint far_ = kind >> 16;
  [branch] if (far_) {
    float a = (kind >> 8 & 255) * (2 * PI / 256), t = far_ * (PI / 512), s, c;
    sincos(t, s, c);
    float2 w = float2(cos(a), sin(a));
    float x = dot(p.xz, w);
    p.xz += w * (x * c + p.y * s - x);
    p.y = p.y * c - x * s;
  }
  return p;
}
float3 plantPos(PlantIn i, out float3 n) {
  float3 p = i.pos * i.at.w, m = i.n.xyz;
  p = float3(p.x * i.turn.x + p.z * i.turn.y, p.y, -p.x * i.turn.y + p.z * i.turn.x);
  n = float3(m.x * i.turn.x + m.z * i.turn.y, m.y, -m.x * i.turn.y + m.z * i.turn.x);
  p = lying(p, i.kind); n = lying(n, i.kind);
  p += i.at.xyz;
  return windy(p, i.at.xyz, i.more.y, i.more.z, SIZES[min(8, i.kind & 255)].x * i.at.w);
}
PlantMid plant_vs(PlantIn i) {
  PlantMid o;
  o.wp = plantPos(i, o.n);
  o.at = placed(o.wp);
  o.uv = i.uv;
  float h = saturate(i.pos.y / SIZES[min(8, i.kind & 255)].x);
  float sun = h < 0.5 ? lerp(i.light.x, i.light.y, h * 2) : lerp(i.light.y, i.light.z, h * 2 - 1);
  o.light = float4(sun, i.light.w * (0.55 + 0.45 * h), i.more.x, i.n.w);
  return o;
}
struct CutMid { float4 at : SV_Position; float2 uv : UV; };
CutMid plantdepth_vs(PlantIn i) { CutMid o; float3 n; o.at = placed(plantPos(i, n)); o.uv = i.uv; return o; }
CutMid plantshadow_vs(PlantIn i) { CutMid o; float3 n; o.at = mul(castMat, float4(plantPos(i, n), 1)); o.at.z = max(o.at.z, 0); o.uv = i.uv; return o; }
void plantdepth_ps(CutMid i) { clip(plantTex.Sample(smpAniso, i.uv).a - 0.45); }

// how a leaf takes the light: as part of a round crown, dark inside, and bright against the sun
float3 leafLit(float3 al, float3 wp, float3 n, float3 V, float4 k, float sun) {
  float nl = dot(n, sunDir), open = k.y;
  float3 below = skyUp * 0.05 + sunCol * (saturate(sunDir.y) * k.x * 0.07);
  float3 e = (skyUp * (open * (0.55 + 0.45 * n.y)) + below * float3(0.9, 1.0, 0.5) * (0.5 - 0.5 * n.y)) * (k.z * k.z * 0.85 + 0.15);
  float in_ = saturate(nl * 0.72 + 0.28), through = k.w * saturate(0.55 - nl * 0.5) * (0.30 + 0.90 * pow(saturate(dot(-V, sunDir)), 3));
  float3 s = sunCol * sun * (in_ * (0.25 + 0.75 * k.z) + through * k.z * float3(1.05, 1.15, 0.45));
  return al / PI * (e + s);
}
float4 plant_ps(PlantMid i) : SV_Target {
  float4 t = plantTex.Sample(smpAniso, i.uv);
  clip(t.a - 0.45);
  float3 V = eye - i.wp, n = normalize(i.n);
  float dist = length(V);
  V /= dist;
  // (each a little its own green)
  float3 al = t.rgb * (0.80 + 0.40 * noiseTex.SampleLevel(smpWrap, i.wp.xz * 0.037, 0).r);
#ifdef LOW
  float sun = i.light.x;
  [branch] if (dist < sunSplit.y) sun = min(sunAt(i.wp, n, i.at.xy, i.light.x), sqrt(i.light.x) + 0.25);
#else
  float sun = sunAt(i.wp, n, i.at.xy, i.light.x);
#endif
  float3 c = leafLit(al, i.wp, n, V, i.light, sun);
  [branch] if (lights) { Skin s; s.albedo = al; s.rough = 0.8; s.n = n; s.metal = 0; s.f0 = 0.03; s.ao = 1; c += lampsOn(s, V, i.wp); }
  return float4(sane(fogged(c, i.wp)) * expose, 1);
}

// ---- a tree far off: its picture, taken from four sides
struct TreeMid { float4 at : SV_Position; float3 wp : WP; float2 uv : UV; float4 light : LIGHT; nointerpolation float2 right : RIGHT; };
static const float2 SQUARE[6] = {float2(0, 0), float2(1, 0), float2(1, 1), float2(0, 0), float2(1, 1), float2(0, 1)};
float3 treePos(TreeIn i, float2 to, out float2 uv, out float2 right) {
  uint k = min(5, i.kind & 255);
  float2 z = float2(SIZES[k].x * 1.03, SIZES[k].y * 1.06) * i.at.w, s = SQUARE[i.v];
  right = float2(to.y, -to.x);     // (to: towards who looks, over the ground)
  // which of its sides that is
  float2 l = float2(to.x * i.turn.x - to.y * i.turn.y, to.x * i.turn.y + to.y * i.turn.x);
  float side = fmod(round(atan2(l.x, l.y) / (PI * 0.5)) + 4, 4);
  uv = float2((side + s.x) / 4, (k + 1 - s.y) / 6);
  float3 p = float3(right.x * (s.x - 0.5) * 2 * z.y, (s.y - 0.015) * z.x, right.y * (s.x - 0.5) * 2 * z.y);
  p = lying(p, i.kind);
  return i.at.xyz + p;
}
TreeMid tree_vs(TreeIn i) {
  TreeMid o;
  float2 to = normalize(eye.xz - i.at.xz + 1e-3);
  o.wp = treePos(i, to, o.uv, o.right);
  float h = SQUARE[i.v].y;
  o.wp.xz += blow.xy * (sin(blow.w * 1.35 + dot(i.at.xz, float2(0.07, 0.05))) * blow.z * h * h * 0.35);
  o.at = placed(o.wp);
  o.light = float4(lerp(i.light.x, i.light.z, h), i.light.w, i.light.y, 0);
  return o;
}
CutMid treeshadow_vs(TreeIn i) { CutMid o; float2 r; o.at = mul(castMat, float4(treePos(i, normalize(sunDir.xz + 1e-4), o.uv, r), 1)); o.at.z = max(o.at.z, 0); return o; }
void treedepth_ps(CutMid i) { clip(farPic.Sample(smpLinear, i.uv).a - 0.4); }
float4 tree_ps(TreeMid i) : SV_Target {
  float4 t = farPic.Sample(smpLinear, i.uv);
  clip(t.a - 0.4);
  float4 w = farWay.Sample(smpLinear, i.uv);
  float3 V = normalize(eye - i.wp), m = w.xyz * 2 - 1, to = float3(-i.right.y, 0, i.right.x);
  float3 n = normalize(float3(i.right.x, 0, i.right.y) * m.x + float3(0, 1, 0) * m.y + to * m.z);
  float3 al = t.rgb * t.rgb * (0.80 + 0.40 * noiseTex.SampleLevel(smpWrap, i.wp.xz * 0.037, 0).r);
  float3 c = leafLit(al, i.wp, n, V, float4(i.light.x, i.light.y * 0.8, w.a, 0.6), lerp(i.light.x, i.light.z, 0.4));
  return float4(sane(fogged(c, i.wp)) * expose, 1);
}
// ...and the taking of those pictures
struct PicMid { float4 at : SV_Position; float2 uv : UV; float3 n : N; float shade : SHADE; };
PicMid pic_vs(PlantIn i) {
  PicMid o;
  float3 p = float3(i.pos.x * i.turn.x - i.pos.z * i.turn.y, i.pos.y, i.pos.x * i.turn.y + i.pos.z * i.turn.x), n = float3(i.n.x * i.turn.x - i.n.z * i.turn.y, i.n.y, i.n.x * i.turn.y + i.n.z * i.turn.x);
  float2 z = float2(SIZES[i.kind].x * 1.03, SIZES[i.kind].y * 1.06);
  // (at: where on the sheet its place begins, how large that is)
  float2 q = float2(p.x / (2 * z.y) + 0.5, p.y / z.x + 0.015), u = i.at.xy + float2(q.x, 1 - q.y) * i.at.zw;
  o.at = float4(u * float2(2, -2) + float2(-1, 1), 0.5 + p.z / (z.y * 4), 1);
  o.uv = i.uv; o.n = n; o.shade = i.more.x;
  return o;
}
struct Two { float4 a : SV_Target0; float4 b : SV_Target1; };
Two pic_ps(PicMid i) {
  float4 t = plantTex.SampleBias(smpAniso, i.uv, 0.5);
  clip(t.a - 0.4);
  Two o;
  o.a = float4(sqrt(t.rgb), 1); o.b = float4(normalize(i.n) * 0.5 + 0.5, i.shade);
  return o;
}
// (smaller: what there is of it counts, not what is between)
Texture2D<float4> rawPic : register(t5);
Two picdown_ps(float4 at : SV_Position) {
  float k = picFace.x;
  int m = (int)min(8, k);
  float4 c = 0;
  Two o;
  o.b = 0;
  float all = 0, z = 0;
  [loop] for (int y = 0; y < m; y++) [loop] for (int x = 0; x < m; x++) { int3 p = int3((floor(at.xy) + (float2(x, y) + 0.5) / m) * k, 0); float4 q = rawPic.Load(p); if (picFace.y < 0.5) c += float4(q.rgb * q.a, q.a); else { float a = farPic.Load(p).a; c += float4(q.rgb, 0) * a; z += q.a * a; all += a; } }
  if (picFace.y < 0.5) o.a = float4(c.rgb / max(c.a, 1e-3), saturate(c.a / (m * m) * (1 + 0.16 * log2(k))));
  else o.a = float4(c.rgb, z) / max(all, 1e-3);
  return o;
}

// ---------------------------------------------------------------- grass about whoever looks
struct TuftIn { float4 at : AT; uint v : SV_VertexID; };       // a square of them: from x, z, how wide; how many to it
struct TuftMid { float4 at : SV_Position; float3 wp : WP; float2 uv : UV; float3 light : LIGHT; float3 hue : HUE; float3 sun : SUN; };
static const float4 PATCHES[5] = {float4(512, 512, 512, 256), float4(1024, 512, 512, 256), float4(1024, 768, 512, 256), float4(512, 768, 512, 256), float4(1664, 512, 128, 512)};
TuftMid tuft_vs(TuftIn i) {
  TuftMid o = (TuftMid)0;
  uint id = i.v / 12, c = i.v % 12;
  o.at = float4(0, 0, -1, 1);
  float2 r = hash22(i.at.xy * 0.37 + id * 7.13), r2 = hash22(i.at.yx * 0.71 + id * 3.77 + 5), xz = i.at.xy + r * i.at.z;
  float far_ = length(xz - eye.xz), near_ = saturate((landSize.w - far_) * 0.22);
  if (near_ <= 0) return o;
  float2 uv = landUv(xz);
  float4 a = coverA.SampleLevel(smpLinear, uv, 0), b = coverB.SampleLevel(smpLinear, uv, 0);
  float n = noiseTex.SampleLevel(smpWrap, xz * 0.017, 0).g, field = b.a, bare = max(max(a.r, a.g), max(a.b, saturate((b.r * 255 - 122) / 8)));
  if (bare > 0.30 + 0.4 * r2.x || a.a > 0.45 + 0.5 * r2.y) return o;
  // what stands here: long grass, seeding, in flower, low and thick; ferns under trees
  uint k = field > 0.5 ? 3 : a.a > 0.25 ? 4 : r2.x < 0.16 + 0.5 * saturate(n * 3 - 1.4) ? 3 : r2.x < 0.62 ? 0 : r2.x < 0.72 ? 1 : 2;
  float size = (0.75 + 0.6 * r2.y) * (field > 0.5 ? 0.55 : 1) * near_, wide = (k == 4 ? 0.42 : 0.95) * size, high = (k == 4 ? 0.85 : k == 2 ? 0.42 : 0.50) * size * (0.7 + 0.8 * n);
  float2 s = SQUARE[c % 6];
  float w = r.x * 6.283 + (c / 6) * 1.57, sn, cs;
  sincos(w, sn, cs);
  float3 foot = float3(xz.x, 0, xz.y);
  foot.x += (s.x - 0.5) * wide * cs; foot.z += (s.x - 0.5) * wide * sn;
  foot.y = groundAt(foot.xz) - 0.03;
  if (foot.y < landPage.y + 0.05 && xz.y > landPage.w + 60) return o;
  float3 p = foot + float3(0, high * s.y, 0);
  o.wp = windy(p, float3(xz.x, 0, xz.y), s.y, r.y, 2.2);
  o.at = placed(o.wp);
  float4 q = PATCHES[k];
  o.uv = (q.xy + float2(lerp(0.01, 0.99, r.y > 0.5 ? s.x : 1 - s.x), lerp(0.995, 0.01, s.y)) * q.zw) / float2(2048, 1024);
  float3 L = landUvl(xz);
  float4 way = lightDirTex.SampleLevel(smpLinear, L, 0);
  o.light = sane(lightTex.SampleLevel(smpLinear, L, 0)) * lerp(0.42, 1.12, s.y);
  o.sun = float3(way.w, lerp(0.30, 1.0, s.y), 0);
  o.hue = field > 0.5 || k == 4 ? 1 : meadowHue(xz);
  return o;
}
float4 tuft_ps(TuftMid i) : SV_Target {
  float4 t = plantTex.Sample(smpAniso, i.uv);
  clip(t.a - 0.38);
  float3 V = normalize(eye - i.wp);
  float sun = sunAt(i.wp, float3(0, 1, 0), i.at.xy, i.sun.x);
  float3 al = t.rgb * i.hue * 1.15;
  float3 c = al * (i.light + sunCol * (sun * i.sun.y / PI * (0.30 + 0.55 * saturate(sunDir.y) + 0.55 * pow(saturate(dot(-V, sunDir)), 4))));
  [branch] if (lights) { Skin s; s.albedo = al; s.rough = 0.9; s.n = float3(0, 1, 0); s.metal = 0; s.f0 = 0.03; s.ao = 1; c += lampsOn(s, V, i.wp); }
  return float4(sane(fogged(c, i.wp)) * expose, 1);
}

// ---------------------------------------------------------------- the river, and the lake
struct WaterIn { float3 pos : POSITION; float2 uv : UV; float kind : KIND; };       // uv: across it and along it, m; kind: 0 the river, 1 the lake
struct WaterMid { float4 at : SV_Position; float3 wp : WP; float2 uv : UV; float kind : KIND; };
WaterMid water_vs(WaterIn i) { WaterMid o; o.wp = i.pos; o.uv = i.uv; o.kind = i.kind; o.at = placed(i.pos); return o; }
float4 water_ps(WaterMid i) : SV_Target {
  float3 V = eye - i.wp;
  float dist_ = length(V);
  V /= dist_;
  bool in_ = all(abs(i.wp.xz) < landSize.x - 1);
  float deep = in_ ? i.wp.y - groundAt(i.wp.xz) : 3;
  clip(deep);
  float lake = saturate(i.kind);
  // it runs: faster in the middle, white where it is shallow and where it comes out from under the dam
  float fast = lake > 0.5 ? 0.12 : 0.55 + 0.75 * saturate(deep * 0.7), t = time;
  float2 p = i.uv;
  float2 a = noiseTex.Sample(smpWrap, float2(p.x * 0.11, p.y * 0.055 - t * fast * 0.055)).rg, b = noiseTex.Sample(smpWrap, float2(p.x * 0.29 + 0.4, p.y * 0.17 - t * fast * 0.21)).gb, c2 = noiseTex.Sample(smpWrap, float2(p.x * 0.83, p.y * 0.61 - t * fast * 0.80)).ar;
  float2 w = (a - 0.5) * 0.9 + (b - 0.5) * 0.8 + (c2 - 0.5) * 0.5 * saturate(30 / dist_);
  float shallows = saturate(1 - deep * 0.85), rough_ = lake > 0.5 ? 0.05 : 0.09 + 0.16 * shallows;
  rough_ *= saturate(90 / dist_) * 0.6 + 0.4;
  float3 n = normalize(float3(w.x * rough_, 1, w.y * rough_));
  float nv = saturate(dot(n, V)), f = 0.02 + 0.98 * pow(1 - nv, 5);
  float3 L = landUvl(i.wp.xz);
  float vis = in_ ? lightDirTex.SampleLevel(smpLinear, L, 0).w : 1;
#ifndef LOW
  vis = sunAt(i.wp, float3(0, 1, 0), i.at.xy, vis);
#endif
  float3 r = reflect(-V, n);
  r.y = abs(r.y) + 0.02;
  float3 sky_ = skySeen(normalize(r), 1.2);
  // (hills and woods stand round it: low down it mirrors those, not the sky)
  sky_ = lerp(sky_ * float3(0.30, 0.34, 0.26), sky_, smoothstep(0.06, 0.34, r.y));
  float3 day = skyUp + sunCol * (saturate(sunDir.y) * vis);
  float3 body = day * lerp(float3(0.010, 0.032, 0.026), float3(0.006, 0.022, 0.026), lake);
  float thick = 1 - exp(-deep / max(0.25, nv) * 0.85);
  float dam_ = saturate((landPage.w + 100 - i.wp.z) / 26) * (1 - lake);
  float foam = smoothstep(0.60, 0.86, b.x * 0.6 + c2.y * 0.55 + shallows * 0.20 + dam_ * 0.42 - 0.10) * (lake > 0.5 ? 0 : saturate(0.30 + shallows * 0.9 + dam_)) + smoothstep(0.10, 0.0, deep) * 0.35;
  foam = saturate(foam) * saturate(dist_ < 200 ? 1 : 200 / dist_);
  float3 glint = sunCol * vis * (pow(saturate(dot(normalize(r), sunDir)), 220) * 1.6 + pow(saturate(dot(normalize(r), sunDir)), 24) * 0.05);
  float al_ = 1 - (1 - thick) * (1 - f);
  float3 c = body * thick * (1 - f) + sky_ * f + glint;
  c = lerp(c, day * (0.62 / PI), foam); al_ = max(al_, foam);
  float edge = saturate(deep * 14);
  return float4(sane(fogged(c / max(al_, 1e-3), i.wp)) * expose * al_ * edge, al_ * edge);
}

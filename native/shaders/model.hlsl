// All that moves: weapons, hands, soldiers, whatever is carried or thrown.
//! vs_5_0 model_vs
//! vs_5_0 modeldepth_vs
//! vs_5_0 modelshadow_vs
//! ps_5_0 gun_ps
//! ps_5_0 gun_ps LOW=1
//! ps_5_0 body_ps
//! ps_5_0 body_ps LOW=1
//! ps_5_0 ride_ps
//! ps_5_0 ride_ps LOW=1
//! ps_5_0 kit_ps
//! ps_5_0 kit_ps LOW=1
//! ps_5_0 craft_ps
//! ps_5_0 craft_ps LOW=1
//! ps_5_0 canopy_ps
//! ps_5_0 lens_ps
//! ps_5_0 lit_ps
#include "common.hlsli"

cbuffer PassMats : register(b1) { float4x4 passVP; float4x4 passSteady; float4x4 passLast; };   // (the weapon in our own hands is seen through a lens of its own)
cbuffer Cascade : register(b2) { float4x4 castMat; };
cbuffer Thing : register(b3) {
  uint boneNow, boneWas, layer, flags;   // flags: 1 a hand, 2 it throws a shadow on itself, 4 told from the eye on (our own weapon)
  float4 thingLight;      // from all round (as light / PI); how much of the sun
  float4 thingWay;   // which way it is stronger; how much of the sky it sees
  float4 tint;       // times its colour; how bright what shines on it is
  float4 paintAt;    // where its origin is on the whole weapon; which paint
  float4 more;       // uv scale (1: a picture of its own), wet, hurt, time of the paint
};
struct Bone { float4 r0, r1, r2; };
StructuredBuffer<Bone> bones : register(t12);
Texture2DArray<float4> gunCol : register(t0);
Texture2DArray<float2> gunWay : register(t1);
Texture2DArray<float4> bodyCol : register(t2);
Texture2DArray<float2> bodyWay : register(t3);
Texture2DArray<float4> rideCol : register(t4);
Texture2DArray<float2> rideWay : register(t5);
Texture2DArray<float4> kitCol : register(t31);    // what is held and has sheets of its own: colour, how rough
Texture2DArray<float2> kitWay : register(t32);    // ...its slope
Texture2DArray<float2> kitMix : register(t33);    // ...how much of it is bare metal, how much light its hollows get
Texture2DArray<float4> craftCol : register(t34);  // vehicles: colour of what is not paint, how rough
Texture2DArray<float2> craftWay : register(t35);
Texture2DArray<float4> craftMix : register(t36);  // how much is bare metal, how much light gets there, how much is the paint of whoever's it is, which of his three
cbuffer Looks : register(b4) { float4 lookA[16]; float4 lookB[16]; float4 livery[36]; };  // its colour, its surface | f0, rough, relief, 0

struct In { float3 pos : POSITION; float3 n : NORMAL; float2 uv : UV; uint4 bone : BONE; float4 w : WEIGHT; float4 col : COLOR; uint4 id : IDS; };
struct Mid {
  float4 at : SV_Position;
  float3 rel : REL;      // from the eye
  float3 n : N;
  float2 uv : UV;
  float3 own : OWN;
  float4 col : COL;
  float4 now : NOW;
  float3 was : WAS;
  nointerpolation uint4 id : ID;
};
float3 bent(uint from, In i, float4 p) {
  float3 o = 0;
  [unroll] for (int k = 0; k < 4; k++) { Bone b = bones[from + i.bone[k]]; o += i.w[k] * float3(dot(b.r0, p), dot(b.r1, p), dot(b.r2, p)); }
  return o;
}
Mid model_vs(In i) {
  Mid o;
  float3 p = i.pos;
  o.own = p;
  float4 q = float4(p, 1);
  float3 n = bent(boneNow, i, float4(i.n, 0));
  float3 at = bent(boneNow, i, q), was = bent(boneWas, i, q);
  n = normalize(n);
  if (flags & 1) { float f = i.id.w / 255.0 * 0.005; at += n * f; was += n * f; }
  o.n = n;
  o.rel = flags & 4 ? at : at - eye;
  { precise float4 to = mul(passVP, float4(at, 1)); o.at = to; }     // (as world.hlsl's)
  float4 s = mul(passSteady, float4(at, 1)), l = mul(passLast, float4(was, 1));
  o.now = s;
  o.was = l.xyw;
  o.uv = more.x > 0.5 ? i.uv : i.uv * 64.0 - 32.0;
  o.col = float4(i.col.rgb * i.col.rgb * 4.0, i.col.a);   // (near enough what a screen's curve undoes)
  o.id = i.id;
  return o;
}
float4 modeldepth_vs(In i) : SV_Position { precise float4 to = mul(passVP, float4(bent(boneNow, i, float4(i.pos, 1)), 1)); return to; }
float4 modelshadow_vs(In i) : SV_Position { float4 p = mul(castMat, float4(bent(boneNow, i, float4(i.pos, 1)), 1)); p.z = max(p.z, 0.0); return p; }

struct Out { float4 c : SV_Target0; float2 mv : SV_Target1; };
float2 went(Mid i) { return (i.was.xy / i.was.z - i.now.xy / i.now.w) * float2(0.5, -0.5); }

// ---------------------------------------------------------------- the paints a weapon can wear (each worked out in the weapon's own space: it runs unbroken round every part)
float cHash(float3 p) { p = frac(p * float3(0.1031, 0.1130, 0.0973)); p += dot(p, p.yzx + 33.33); return frac((p.x + p.y) * p.z); }
float3 cHash3(float3 p) { return float3(cHash(p), cHash(p + 17.3), cHash(p + 41.7)); }
float cNoise(float3 p) {
  float3 i = floor(p), f = frac(p);
  f = f * f * (3 - 2 * f);
  return lerp(lerp(lerp(cHash(i), cHash(i + float3(1, 0, 0)), f.x), lerp(cHash(i + float3(0, 1, 0)), cHash(i + float3(1, 1, 0)), f.x), f.y),
              lerp(lerp(cHash(i + float3(0, 0, 1)), cHash(i + float3(1, 0, 1)), f.x), lerp(cHash(i + float3(0, 1, 1)), cHash(i + float3(1, 1, 1)), f.x), f.y), f.z);
}
#ifdef LOW
float cFbm(float3 p) { return 0.62 * cNoise(p) + 0.38 * cNoise(p * 2.3 + 7.0); }
#else
float cFbm(float3 p) { return 0.55 * cNoise(p) + 0.3 * cNoise(p * 2.1 + 7.0) + 0.15 * cNoise(p * 4.3 + 19.0); }
#endif
float2 cCell(float3 p) {
#ifdef LOW
  // (only the eight that are nearest: seldom is one of the others nearer still)
  float3 i0 = floor(p - 0.5);
  float a0 = 9, b0 = 9, id0 = 0;
  [unroll] for (int j = 0; j < 8; j++) {
    float3 g = i0 + float3(j & 1, (j >> 1) & 1, j >> 2), h = cHash3(g), r = g + h - p;
    float d = dot(r, r);
    if (d < a0) { b0 = a0; a0 = d; id0 = h.x; } else if (d < b0) b0 = d;
  }
  return float2(id0, sqrt(b0) - sqrt(a0));
#endif
  float3 i = floor(p), f = frac(p);
  float a = 9, b = 9, id = 0;
  [loop] for (int k = 0; k < 27; k++) {
    int x = k % 3 - 1, y = (k / 3) % 3 - 1, z = k / 9 - 1;
    float3 g = float3(x, y, z), h = cHash3(i + g), r = g + h - f;
    float d = dot(r, r);
    if (d < a) { b = a; a = d; id = h.x; } else if (d < b) b = d;
  }
  return float2(id, sqrt(b) - sqrt(a));
}
float gmod(float a, float b) { return a - b * floor(a / b); }
// c: its colour; metal: how much of a polished metal it is; glow: light of its own
void paint(uint kind, float3 p, float t, inout float3 c, inout float metal, inout float gloss, inout float3 glow) {
  [branch] switch (kind) {
    case 1: {  // woodland
      float n = cFbm(p * float3(34, 34, 20)), m = cFbm(p * float3(40, 40, 24) + 31);
      c = float3(0.30, 0.31, 0.15); if (n > 0.52) c = float3(0.12, 0.20, 0.08); if (m > 0.56) c = float3(0.29, 0.18, 0.09); if (abs(n - m) < 0.028) c = 0.035;
      break; }
    case 2: {  // arctic, in squares
      float3 q = floor(p * 210) / 210; float n = cFbm(q * float3(32, 32, 18)) + 0.12 * (cHash(q * 977) - 0.5);
      c = float3(0.80, 0.86, 0.90); if (n > 0.46) c = float3(0.52, 0.62, 0.70); if (n > 0.55) c = float3(0.24, 0.34, 0.44); if (n > 0.64) c = float3(0.07, 0.11, 0.16);
      break; }
    case 3: {  // blood tiger
      float w = cFbm(p * 22), k = sin(p.z * 150 + p.y * 70 + w * 13), e = 0.25 + 0.75 * cNoise(p * 38);
      c = lerp(float3(0.34, 0.02, 0.02), float3(0.72, 0.06, 0.04), cNoise(p * 30 + 5)); c = lerp(c, float3(0.025, 0.018, 0.02), smoothstep(e - 0.12, e + 0.06, k)); gloss = 0.3;
      break; }
    case 4: {  // toxic
      float3 q = p * float3(40, 40, 24); q.y += q.z * 0.6; float2 v = cCell(q); float h = v.x;
      c = h < 0.3 ? float3(0.045, 0.06, 0.04) : h < 0.55 ? float3(0.11, 0.17, 0.07) : h < 0.8 ? float3(0.30, 0.55, 0.08) : float3(0.60, 0.95, 0.14);
      c *= 0.75 + 0.25 * smoothstep(0.0, 0.09, v.y); if (h >= 0.8) glow = c * 0.22;
      break; }
    case 5: {  // damascus
      float n = cFbm(p * float3(30, 30, 14)), l = 0.5 + 0.5 * sin(n * 95 + p.z * 60);
      c = lerp(float3(0.10, 0.12, 0.15), float3(0.66, 0.72, 0.80), smoothstep(0.30, 0.72, l)); c = lerp(c, c * float3(0.75, 0.95, 1.35), cNoise(p * 16)); metal = 0.85; gloss = 0.35;
      break; }
    case 6: {  // gold
      float n = cFbm(p * 20), cut = smoothstep(0.05, 0.16, abs(sin(n * 22)));
      c = lerp(float3(0.36, 0.13, 0.0), lerp(float3(0.90, 0.48, 0.10), float3(1.0, 0.66, 0.20), cNoise(p * float3(12, 60, 12))), cut); metal = 1; gloss = 0.45;
      break; }
    case 7: {  // molten
      float3 q = p * float3(44, 44, 30) + cNoise(p * 60) * 0.5; float2 v = cCell(q); float flow = 0.55 + 0.45 * sin(t * 1.6 + cFbm(p * 18 + float3(0, 0, t * 0.25)) * 14);
      float crack = 1 - smoothstep(0.02, 0.17, v.y); c = float3(0.05, 0.04, 0.04) * (0.7 + v.x); glow = lerp(float3(0.9, 0.10, 0.01), float3(1.0, 0.62, 0.12), crack * flow) * crack * (0.35 + 0.75 * flow);
      break; }
    case 8: {  // abyss
      float3 q = p * 20; float n = cFbm(q + float3(0, t * 0.10, t * 0.16)), m = cFbm(q * 1.7 + n * 2.6 - float3(t * 0.08, 0, t * 0.12));
      float vein = 1 - smoothstep(0.0, 0.055, abs(m - 0.5)); c = lerp(float3(0.012, 0.008, 0.03), float3(0.10, 0.02, 0.22), n);
      glow = lerp(float3(0.32, 0.05, 0.85), float3(0.10, 0.55, 0.95), smoothstep(0.35, 0.65, n)) * vein * 0.85; float3 g = floor(p * 260); glow += float3(0.8, 0.85, 1.0) * step(0.992, cHash(g)) * (0.5 + 0.5 * sin(t * 3 + cHash(g + 3) * 6.28)); gloss = 0.3;
      break; }
    case 9: {  // headhunter
      float2 v = cCell(p * float3(46, 46, 26) + cNoise(p * 50) * 0.6); float n = cFbm(p * 26);
      c = lerp(float3(0.52, 0.44, 0.30), float3(0.86, 0.80, 0.66), smoothstep(0.3, 0.65, n)); c *= lerp(0.22, 1.0, smoothstep(0.0, 0.07, v.y));
      float b = cFbm(p * float3(24, 24, 12) + 11); c = lerp(c, float3(0.34, 0.015, 0.012), smoothstep(0.57, 0.60, b));
      break; }
    case 10: {  // carbon
      float3 q = p * 170; float a = step(0.5, frac((q.z + q.y + q.x) * 0.25)), b = 0.5 + 0.5 * sin((a > 0.5 ? q.z : q.y + q.x) * 6.283);
      c = lerp(float3(0.018, 0.019, 0.022), float3(0.13, 0.14, 0.155), b * (0.45 + 0.55 * a)); gloss = 0.5;
      break; }
    case 11: {  // medic
      float z = p.z * 13 + abs(p.y) * 11, k = frac(z), n = cFbm(p * 30);
      c = float3(0.80, 0.81, 0.80) * (0.86 + 0.2 * n); if (k > 0.62 && k < 0.86) c = float3(0.68, 0.03, 0.035); if (k > 0.92) c = float3(0.16, 0.17, 0.18); gloss = 0.25;
      break; }
    case 12: {  // hazard
      float k = frac((p.z + p.y) * 15), w = smoothstep(0.62, 0.66, cFbm(p * float3(60, 60, 36)));
      c = k < 0.5 ? float3(0.86, 0.50, 0.015) : float3(0.022, 0.022, 0.024); c = lerp(c, float3(0.24, 0.23, 0.21), w); metal = w * 0.6;
      break; }
    case 13: {  // circuit
      float3 q = p * 95, i = floor(q), f = frac(q); float h = cHash(i), u = h < 0.5 ? f.z : f.y, tr = 1 - smoothstep(0.06, 0.12, abs(u - 0.5));
      float pad = h > 0.86 ? 1 - smoothstep(0.24, 0.30, length(f.yz - 0.5)) : 0, run = 0.35 + 0.65 * smoothstep(0.6, 1.0, sin((p.z * 26 + h * 2) - t * 3));
      c = float3(0.010, 0.035, 0.038) + 0.02 * h; glow = float3(0.04, 0.82, 0.70) * (tr * step(0.3, h) * 0.55 + pad) * run * 0.9; gloss = 0.3;
      break; }
    case 14: {  // diamond
      float2 v = cCell(p * float3(58, 58, 40)); float tw = pow(saturate(0.5 + 0.5 * sin(v.x * 40 + t * 1.3 + p.z * 60)), 6.0);
      c = lerp(float3(0.34, 0.55, 0.72), float3(0.88, 0.97, 1.0), v.x); c = lerp(float3(0.95, 1.0, 1.0), c, smoothstep(0.0, 0.05, v.y)); glow = float3(0.55, 0.8, 1.0) * tw * 0.35; gloss = 0.8; metal = 0.5;
      break; }
    case 15: {  // contour
      float n = cFbm(p * float3(17, 17, 11)) * 15, k = abs(frac(n) - 0.5) * 2, major = step(0.5, frac(floor(n) * 0.25 + 0.3));
      c = lerp(float3(0.022, 0.075, 0.085), float3(0.07, 0.21, 0.21), clamp(n / 15 * 1.5 - 0.3, 0.0, 1.0)); c = lerp(c, lerp(float3(0.42, 0.68, 0.62), float3(0.95, 0.62, 0.20), major), smoothstep(0.78, 0.93, k)); gloss = 0.3;
      break; }
    case 16: {  // plasma
      float3 q = p * 26; float n = cFbm(q + float3(t * 0.35, 0, -t * 0.5)), m = cFbm(q * 1.6 + n * 3 + float3(0, t * 0.3, t * 0.2));
      float arc = 1 - smoothstep(0.0, 0.045, abs(m - 0.5)), haze = 1 - smoothstep(0.0, 0.17, abs(m - 0.5));
      c = float3(0.03, 0.008, 0.045); glow = lerp(float3(0.95, 0.06, 0.45), float3(0.35, 0.10, 0.95), smoothstep(0.35, 0.65, n)) * haze * 0.3 + float3(1.0, 0.62, 0.85) * arc * (0.6 + 0.4 * sin(t * 5 + p.z * 45)); gloss = 0.4;
      break; }
    case 17: {  // obsidian
      float3 q = p * float3(30, 30, 17) + cNoise(p * 42) * 0.7; float2 v = cCell(q); float vein = 1 - smoothstep(0.012, 0.065, v.y);
      float run = pow(saturate(0.5 + 0.5 * sin(p.z * 22 - t * 1.5 + v.x * 3)), 8.0); c = lerp(float3(0.012, 0.011, 0.017) + 0.018 * v.x, float3(0.86, 0.50, 0.08), vein); glow = float3(1.0, 0.68, 0.20) * vein * run * 0.75; metal = vein; gloss = 0.6;
      break; }
    case 30: {  // the uniform everybody wears, on our own sleeves
      float3 q = floor(p * 170) / 170; float n = cFbm(q * float3(20, 11, 20)) + 0.10 * (cHash(q * 977) - 0.5), m = cFbm(q * float3(26, 14, 26) + 13) + 0.10 * (cHash(q * 577) - 0.5);
      c = float3(0.30, 0.30, 0.25); if (n > 0.50) c = float3(0.19, 0.205, 0.17); if (m > 0.56) c = float3(0.40, 0.375, 0.30); if (n > 0.62) c = float3(0.105, 0.115, 0.10);
      break; }
  }
}

// ---------------------------------------------------------------- how it takes the light
float3 shaded(Skin s, float3 ng, float3 V, float3 rel, float2 px) {
  float3 wp = rel + eye;
  // (under a storm the fourth of its light is how much of the sky gets to it, by its root)
  float3 L0 = thingLight.rgb * houseAt(wp), above = storm > 0.5 ? skyNow.rgb * sq(thingLight.w) : 0;
  float3 amb = (L0 * max(0.18, 1 + dot(thingWay.xyz, s.n)) + above * (0.62 + 0.38 * s.n.y)) * s.ao;
  float sun = thingLight.w > 0.004 && dot(sunCol, 1) > 1e-4 ? sunAt(wp, ng, px, thingLight.w) : 0;
  L0 += above;
#ifndef LOW
  if (sun > 0.01 && (flags & 2)) {
    // (it throws a shadow on itself: a picture of its own, a hand's breadth across)
    float3 p = mul(sunMat[3], float4(rel + ng * 0.0022, 1)).xyz;
    float a = fine(px) * 6.2832, sn, cs, k = 0;
    sincos(a, sn, cs);
    [unroll] for (int i = 0; i < 8; i++) { float2 o = DISC[i] * 1.9 * sunTexel.w; k += shadowMap.SampleCmpLevelZero(smpShadow, float3(p.xy + float2(o.x * cs - o.y * sn, o.x * sn + o.y * cs), 3), p.z); }
    sun *= k * 0.125;
  }
#endif
  float3 c = s.albedo * amb;
  c += sane(lit(s, V, sunDir, sunCol * sun)) * lerp(1, s.ao, 0.4);
  c += lampsOn(s, V, wp) * lerp(1, s.ao, 0.4);
  float nv = saturate(dot(s.n, V));
  float3 r = reflect(-V, s.n);
  float open = storm > 0.5 ? saturate(thingLight.w * 1.1 - 0.05) : saturate(thingWay.w);
  float3 env = skySeen(r, s.rough * 6);
  if (storm > 0.5) env += skyNow.rgb * saturate(r.y * 2 + 0.4);
  // (under a roof there is no sky to mirror: the light of the room, more of it from above)
  env = lerp(L0 * (0.75 + 0.55 * saturate(r.y * 0.6 + 0.4)) * (0.6 + 0.8 * saturate(dot(thingWay.xyz, r) + 0.4)), env, open);
  float3 room;
  [branch] if (s.rough < 0.66 && roomAt(wp, 0, r, s.rough, room)) env = lerp(room, env, smoothstep(0.54, 0.66, s.rough));
  float occ = saturate(pow(nv + s.ao, exp2(-16 * s.rough - 1)) - 1 + s.ao);
  c = sane(c) + sane(env * mirrored(s.f0, s.rough, nv) * occ);
  // (a little of the light comes round the edge of cloth and skin)
  return c;
}
float3 bumped(float3 ng, float3 wp, float2 uv, float2 w) {
  float3 dx = ddx(wp), dy = ddy(wp), px = cross(dy, ng), py = cross(ng, dx);
  float2 ux = ddx(uv), uy = ddy(uv);
  float3 T = px * ux.x + py * uy.x, B = px * ux.y + py * uy.y;
  float inv = rsqrt(max(max(dot(T, T), dot(B, B)), 1e-24)) * (dot(dx, px) < 0 ? -1 : 1);   // (down the screen is how dy runs: both come out turned about for what faces us)
  float3 n = normalize(ng * sqrt(saturate(1 - dot(w, w))) + (T * w.x + B * w.y) * inv);
  return all(abs(n) < 2) ? n : ng;
}

Out gun_ps(Mid i) {
  Out o;
  o.mv = went(i);
  float3 V = -i.rel;
  float dist = length(V);
  V /= dist;
  float3 ng = normalize(i.n), n = ng;
  uint m = i.id.x & 15;
  float4 A = lookA[m], B = lookB[m];
  float3 vc = i.col.rgb * tint.rgb;
  Skin s;
  float ao = i.col.a;
  float3 glow = 0;
  float4 t = gunCol.Sample(smpAniso, float3(i.uv, A.w));
  float2 w = (gunWay.Sample(smpAniso, float3(i.uv, A.w)) * 2 - 1) * B.z;
  [branch] if (flags & 1) {
    // ---- a hand: skin, and a fingerless glove with a leather palm and a guard over the knuckles
    float hA = i.uv.x * 5 - 1, back = i.uv.y * 2 - 1;
    bool thumb = i.id.z > 0;
    float3 rest = i.own;
    float edge = thumb ? 1.45 : 0.86, cut = hA - edge;
    float3 skin = lerp(float3(0.555, 0.300, 0.192), float3(0.610, 0.338, 0.220), cNoise(rest * 160));
    float cr = exp(-sq((hA - 2.0) * 14)) + 0.7 * exp(-sq((hA - 1.0) * 14));
    skin *= 1 - 0.30 * cr * (0.4 + 0.6 * step(0.0, back));
    skin.gb *= 1 - 0.12 * smoothstep(2.2, 2.9, hA);
    skin *= 0.88 + 0.13 * cNoise(rest * 60 + 9);
    float nail = smoothstep(2.42, 2.50, hA) * smoothstep(0.55, 0.72, back);
    skin = lerp(skin, float3(0.70, 0.45, 0.36), nail * 0.8);
    float th = sin(rest.y * 2600) * sin(rest.z * 2600), leather = smoothstep(-0.05, -0.35, back);
    float3 glove = float3(0.080, 0.088, 0.072) * (0.86 + 0.14 * th) * (0.8 + 0.4 * cNoise(rest * 90));
    glove = lerp(glove, float3(0.085, 0.060, 0.042) * (0.75 + 0.5 * cNoise(rest * 220)), leather);
    float guard = smoothstep(0.35, 0.55, back) * smoothstep(-0.0745, -0.0775, rest.y) * smoothstep(-0.108, -0.105, rest.y) * (thumb ? 0 : 1);
    glove = lerp(glove, 0.030, guard);
    glove = lerp(glove, float3(0.042, 0.044, 0.038), smoothstep(-0.16, -0.12, cut));
    float bare = hA < 0 ? 0 : smoothstep(-0.012, 0.012, cut);
    s.albedo = lerp(glove, skin * (0.62 + 0.38 * smoothstep(0.0, 0.14, cut)), bare) * tint.rgb;
    s.rough = lerp(lerp(0.88, 0.42, guard), lerp(0.50, 0.28, nail), bare);
    s.f0 = lerp(0.04, 0.032, bare); s.metal = 0;
    // (what is fine on it: the folds over the joints, the thread, the pores)
#ifndef LOW
    float h0 = cNoise(rest * 420) * lerp(0.22, 0.12, bare) + cr * 0.4 * bare + smoothstep(-0.03, 0.03, cut) * -1.2;
    float3 dp = ddx(i.rel), dq = ddy(i.rel), rx = cross(dq, ng), ry = cross(ng, dp);
    // (down the screen is how the second way of it runs: what is turned to us has this below 0)
    const float area = dot(dp, rx);
    float3 gr = (ddx(h0) * rx + ddy(h0) * ry) * (area < 0 ? -1 : 1) / max(abs(area), 1e-12);
    n = normalize(ng - clamp(gr * 0.00022, -0.5, 0.5));
    if (!all(abs(n) < 2)) n = ng;
#endif
  } else {
    // ---- a weapon, or a sleeve
    n = bumped(ng, i.rel, i.uv, w);
    s.albedo = A.rgb * vc * t.rgb;
    s.metal = 0;
    float shine = saturate(luma(vc) * 1.4);
    s.f0 = B.x * lerp(1.0, saturate(vc) , step(0.1, B.x)) * lerp(0.6, 1.0, shine);
    s.rough = saturate(B.y * t.a * 1.55);
#ifndef LOW
    // edges of metal that are handled go bright: where the surface turns over quickly (it says so itself, from one dot to the next)
    if (m == 2 || m == 3 || m == 4) {
      float3 dn = ddx(ng), dm = ddy(ng), dp = ddx(i.rel), dq = ddy(i.rel);
      float bend = (dot(dn, dp) + dot(dm, dq)) / max(dot(dp, dp) + dot(dq, dq), 1e-14);
      float q = cNoise(i.own * 240) * 0.65 + cNoise(i.own * 70) * 0.55;
      float worn = saturate((bend - 160) * 0.0022) * smoothstep(0.42, 0.86, q);
      worn *= m == 4 ? 0.25 : 1;
      s.albedo = lerp(s.albedo, float3(0.16, 0.155, 0.15), worn * 0.8); s.f0 = lerp(s.f0, 0.42, worn * 0.85); s.rough = lerp(s.rough, 0.34, worn * 0.7);
    }
#endif
    uint pk = (uint)paintAt.w;
    [branch] if (pk > 0 && (pk == 30) == (m == 13)) {
      float3 c = 0.5, gl = 0;
      float metal = 0, gloss = 0;
      paint(pk, i.own + paintAt.xyz, more.w, c, metal, gloss, gl);
      // (what was darkest on it - its bores, slots and seams - stays dark: the shape is still there to see)
      float lum = luma(A.rgb * vc), keep = lerp(0.42, 1.0, smoothstep(0.002, 0.05, lum)), tex = t.a > 0 ? luma(t.rgb) : 1;
      c *= keep * lerp(1, tex, 0.7);
      if (pk == 30) { s.albedo = c * lerp(1, tex, 0.6); }
      else {
        s.albedo = c * (1 - metal);
        s.f0 = lerp(0.045, c, metal);
        s.rough = saturate(lerp(0.50, 0.20, gloss) * (0.75 + 0.5 * t.a));
        glow += gl * keep * 1.4;
      }
    }
  }
  glow += i.id.y / 12.0 * vc * tint.a * 0.7;
  s.rough = clamp(s.rough, 0.09, 1);
  s.n = dot(n, V) < 0 ? normalize(n - V * dot(n, V) * 1.02) : n;
  s.ao = ao;
  float3 c = shaded(s, ng, V, i.rel, i.at.xy);
  o.c = float4(sane(fogged(c, i.rel + eye) * expose + glow), 1);
  return o;
}

Out body_ps(Mid i) {
  Out o;
  o.mv = went(i);
  float3 V = -i.rel;
  float dist = length(V);
  V /= dist;
  float3 ng = normalize(i.n);
  float4 t = bodyCol.Sample(smpAniso, float3(i.uv, layer));
  float2 w = bodyWay.Sample(smpAniso, float3(i.uv, layer)) * 2 - 1;
  Skin s;
  s.albedo = t.rgb * tint.rgb;
  s.rough = t.a; s.f0 = 0.035; s.metal = 0;
#ifdef LOW
  s.n = ng;
#else
  s.n = bumped(ng, i.rel, i.uv, w);
#endif
  s.ao = 0.88 + 0.12 * saturate(ng.y * 0.5 + 0.5);
  float3 c = shaded(s, ng, V, i.rel, i.at.xy);
  c = lerp(c, float3(1.6, 0.12, 0.06) * (0.3 + luma(thingLight.rgb)), more.z * 0.45);
  o.c = float4(sane(fogged(c, i.rel + eye)) * expose, 1);
  return o;
}
// a car, and whatever else has a sheet of pictures of its own: paint, glass, the rest of it, and what the street has left on it
// a thing with a sheet painted for it (tools/kit.cpp)
Out kit_ps(Mid i) {
  Out o;
  o.mv = went(i);
  float3 V = -i.rel;
  V *= rsqrt(max(dot(V, V), 1e-12));
  float3 ng = normalize(i.n), at = float3(i.uv, i.id.x);
  float4 t = kitCol.Sample(smpAniso, at);
  float2 w = kitWay.Sample(smpAniso, at) * 2 - 1, m = kitMix.Sample(smpAniso, at);
  float3 c = t.rgb * tint.rgb;
  Skin s;
  s.albedo = c * (1 - m.x); s.f0 = lerp(0.04, c, m.x); s.metal = 0;
  s.rough = clamp(t.a, 0.09, 1);
  s.n = bumped(ng, i.rel, i.uv, w);
  if (dot(s.n, V) < 0) s.n = normalize(s.n - V * dot(s.n, V) * 1.02);
  s.ao = i.col.a * m.y;
  float3 l = shaded(s, ng, V, i.rel, i.at.xy);
  o.c = float4(sane(fogged(l, i.rel + eye) * expose + c * (i.id.y / 12.0 * tint.a)), 1);
  return o;
}

// a vehicle (tools/craft.cpp). layer: which; paintAt: whose, how bright its lamps are, before and behind; more.z: how badly it is burnt
Out craft_ps(Mid i) {
  Out o;
  o.mv = went(i);
  // (blades that fly round are laid over the picture as they are now: smoothed over time next to nothing would be left of them. tint.w: how fast they go)
  if (i.id.x == 3 && tint.w > 0.25 && (i.own.y > 2.66 && dot(i.own.xz, i.own.xz) > 0.09 || i.own.x < -0.20 && dot(i.own.yz - float2(2.02, 4.80), i.own.yz - float2(2.02, 4.80)) < 0.6)) o.mv = 2;
  float3 V = -i.rel;
  V *= rsqrt(max(dot(V, V), 1e-12));
  float3 ng = normalize(i.n), at = float3(i.uv, i.id.x);
  if (dot(ng, V) < -0.2) ng = -ng;
  float4 t = craftCol.Sample(smpAniso, at), m = craftMix.Sample(smpAniso, at);
  float2 w = craftWay.Sample(smpAniso, at) * 2 - 1;
  uint k = i.id.x * 6 + (uint)paintAt.x * 3;
  float3 paint = m.a < 0.5 ? lerp(livery[k].rgb, livery[k + 1].rgb, m.a * 2) : lerp(livery[k + 1].rgb, livery[k + 2].rgb, m.a * 2 - 1);
  float3 c = t.rgb * lerp(1, 2 * paint, m.b), embers = 0;
  Skin s;
  s.rough = clamp(t.a, 0.09, 1);
  float metal = m.r;
  // (gone: its paint soot and rust, what is hottest of it still aglow)
  [branch] if (more.z > 0.01) {
    float q = cNoise(i.own * 5.5 + 3.1) * 0.6 + cNoise(i.own * 17 + 8.0) * 0.4, left = smoothstep(0.30, 0.55, q + 0.6 - 0.75 * more.z), rust = smoothstep(0.35, 0.7, cNoise(i.own * 9 + 21));
    c = lerp(lerp(float3(0.012, 0.011, 0.010), float3(0.085, 0.036, 0.016), rust * 0.75), c * 0.6, left);
    s.rough = lerp(0.92, max(s.rough, 0.5), left); metal *= left * 0.6;
    embers = float3(1.0, 0.20, 0.025) * (pow(saturate(1 - abs(q - 0.36) * 16), 2) * paintAt.w * cNoise(i.own * 3 + more.w * 1.5) * 0.7);
  }
  s.albedo = c * (1 - metal); s.f0 = lerp(0.04, c, metal); s.metal = 0;
  s.n = bumped(ng, i.rel, i.uv, w);
  if (dot(s.n, V) < 0) s.n = normalize(s.n - V * dot(s.n, V) * 1.02);
  s.ao = i.col.a * m.g;
  float3 l = shaded(s, ng, V, i.rel, i.at.xy) + embers;
  // its lamps: white before, red behind
  float3 shines = i.id.y == 1 ? float3(1.0, 0.93, 0.78) * paintAt.y : i.id.y == 2 ? float3(1.0, 0.05, 0.03) * paintAt.z : i.id.y > 2 ? c : 0;
  o.c = float4(sane(fogged(l, i.rel + eye) * expose + shines), 1);
  return o;
}
// its glass: a little of the sky on it, a little darker behind it
float4 canopy_ps(Mid i) : SV_Target {
  float3 V = normalize(-i.rel), n = normalize(i.n);
  if (dot(n, V) < 0) n = -n;
  float nv = saturate(dot(n, V)), f = 0.04 + 0.96 * pow(1 - nv, 5);
  float open = storm > 0.5 ? saturate(thingLight.w) : saturate(thingWay.w), sun = thingLight.w > 0.004 && dot(sunCol, 1) > 1e-4 ? sunAt(i.rel + eye, n, i.at.xy, thingLight.w) : 0;
  float3 env = lerp(thingLight.rgb * houseAt(i.rel + eye), skySeen(reflect(-V, n), 0.5), open), h = normalize(V + sunDir);
  float3 c = env * f + sunCol * (sun * f * 6 * pow(saturate(dot(n, h)), 900));
  float a = saturate(0.16 + 0.55 * f + 0.7 * more.z);
  return float4(c * expose * (1 - more.z) + a * float3(0.004, 0.006, 0.006), a);
}

Out ride_ps(Mid i) {
  Out o;
  o.mv = went(i);
  float3 V = -i.rel;
  float dist = length(V);
  V /= dist;
  float3 ng = normalize(i.n);
  if (dot(ng, V) < -0.2) ng = -ng;
  uint kind = i.id.x;   // 1 on the sheet, 2 painted, 4 glass
  float4 t = kind & 1 ? rideCol.Sample(smpAniso, float3(i.uv, layer)) : float4(1, 1, 1, 0.55);
  Skin s;
  s.albedo = t.rgb * i.col.rgb; s.rough = t.a; s.f0 = 0.04; s.metal = 0; s.n = ng;
#ifndef LOW
  if (kind & 1) s.n = bumped(ng, i.rel, i.uv, rideWay.Sample(smpAniso, float3(i.uv, layer)) * 2 - 1);
#endif
  if (kind & 2) { s.albedo *= tint.rgb; s.rough = lerp(0.26, 0.10, paintAt.y); s.f0 = 0.05; }
  if (kind & 4) { s.albedo = 0.010; s.rough = 0.05; s.f0 = 0.06; }
  // dust: along its foot, and on all that lies flat
  float n = cNoise(i.own * float3(2.3, 5, 2.3)) * 0.6 + cNoise(i.own * float3(9, 14, 9)) * 0.4;
  // burnt out: its paint gone to soot and rust, what is hottest of it still aglow
  float3 embers = 0;
  if (kind & 8) {
    float m = cNoise(i.own * 6.5 + 3.1) * 0.6 + cNoise(i.own * 19 + 8.0) * 0.4, left = smoothstep(0.38, 0.60, m), rust = smoothstep(0.35, 0.7, cNoise(i.own * 11 + 21));
    s.albedo = lerp(lerp(float3(0.012, 0.011, 0.010), float3(0.085, 0.036, 0.016), rust * 0.75), s.albedo * 0.55, left);
    s.rough = lerp(0.92, max(s.rough, 0.5), left); s.f0 = 0.04; s.metal = 0;
    embers = float3(1.0, 0.20, 0.025) * (pow(saturate(1 - abs(m - 0.36) * 16), 2) * more.z * more.z * cNoise(i.own * 3 + more.z * 40) * 0.55);
  }
  float low = 1 - smoothstep(0.10, 0.80, i.own.y + (n - 0.5) * 0.35), up = saturate(ng.y * 1.3 - 0.3);
  float d = saturate(low * 0.85 + up * (0.25 + 0.55 * n) + 0.10 * n) * paintAt.x * (kind & 8 ? 0.3 : 1);
  if (kind & 4) d *= 0.55;
  s.albedo = lerp(s.albedo, float3(0.40, 0.31, 0.20), d * 0.72);
  s.rough = lerp(s.rough, 0.92, saturate(d * 1.15));
  s.ao = i.col.a;
  float3 c = shaded(s, ng, V, i.rel, i.at.xy) + embers;
  o.c = float4(sane(fogged(c, i.rel + eye)) * expose, 1);
  return o;
}
// the glass of a sight: next to nothing but what it mirrors
float4 lens_ps(Mid i) : SV_Target {
  float3 V = normalize(-i.rel), n = normalize(i.n);
  if (dot(n, V) < 0) n = -n;
  float nv = saturate(dot(n, V)), f = 0.03 + 0.5 * pow(1 - nv, 4);
  float3 env = lerp(thingLight.rgb * houseAt(i.rel + eye), skySeen(reflect(-V, n), 1), storm > 0.5 ? saturate(thingLight.w) : saturate(thingWay.w));
  return float4(env * f * float3(0.8, 0.9, 1.15) * expose + float3(0.004, 0.006, 0.010), saturate(f * 0.8 + 0.03));
}
// what shines in it: over whatever is behind, or it would be lost against a white wall
float4 lit_ps(Mid i) : SV_Target { float k = saturate(i.id.y / 150.0); return float4(i.col.rgb * tint.rgb * 0.95 * k, k); }

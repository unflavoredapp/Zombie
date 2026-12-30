// What every shader shares: the frame's numbers, the pictures bound for all of it, and how things take the light.
#ifndef COMMON
#define COMMON
#define PI 3.14159265

cbuffer Frame : register(b0) {
  float4x4 viewProj;       // (with this frame's nudge, for smoothing over time)
  float4x4 viewProjSteady;
  float4x4 lastViewProj;
  float4x4 invViewProj;
  float4x4 view;
  float4x4 sunMat[4];      // world -> each shadow picture (xy 0..1, z depth)
  float4 sunSplit;         // how far each reaches; w: how many there are
  float4 sunTexel;         // a texel of each, in metres; w: 1 / its size in texels
  float3 eye; float time;
  float3 sunDir; float expose;
  float3 sunCol; float dt;
  float3 fogCol; float fogK;       // 1 / metres
  float3 skyUp; float fogBase;     // the height the haze lies at
  float2 screen; float2 invScreen;
  float2 nudge; float nearZ; float frameNo;
  float3 eyeRight; float tanX;
  float3 eyeUp; float tanY;
  float3 eyeFwd; float viewSun;    // how much of the sun is on whoever looks
  float4 lightAt[8];       // lamps that come and go: where, how far they reach
  float4 lightCol[8];      // their colour; w: 1 for a beam
  float4 lightWay[8];      // a beam's way; w: its edge (cosine)
  uint lights; float wet; float snowy; float indoor;
};

SamplerState smpAniso : register(s0);     // round and round
SamplerState smpLinear : register(s1);    // to the edge
SamplerState smpPoint : register(s2);
SamplerComparisonState smpShadow : register(s3);
SamplerState smpWrap : register(s4);

Texture2DArray<float> shadowMap : register(t8);
TextureCube<float4> skyCube : register(t9);
Texture2D<float> aoTex : register(t10);
Texture2D<float4> noiseTex : register(t11);

// the rooms of a place with a roof, each as it looks from its middle: what is polished in one mirrors that. A grid says which room is where (0: none)
cbuffer Rooms : register(b5) { float4 roomFrom; float4 roomStep; float4 roomLo[40]; float4 roomHi[40]; float4 roomEye[40]; };  // roomFrom.w: 1 if there are any
TextureCubeArray<float4> roomCube : register(t6);
Texture2DArray<uint> roomGrid : register(t7);

float sq(float x) { return x * x; }
float luma(float3 c) { return dot(c, float3(0.2126, 0.7152, 0.0722)); }
float3 toLin(float3 c) { return c <= 0.04045 ? c / 12.92 : pow(abs((c + 0.055) / 1.055), 2.4); }
float3 toScr(float3 c) { return c <= 0.0031308 ? c * 12.92 : 1.055 * pow(abs(c), 1 / 2.4) - 0.055; }
// noise that goes round in time as the frames do (Jimenez)
float fine(float2 p) { p += 5.588238 * fmod(frameNo, 64); return frac(52.9829189 * frac(dot(p, float2(0.06711056, 0.00583715)))); }

float3 fogged(float3 c, float3 wp) {
  float3 v = wp - eye;
  float d = length(v), h = max(0.0, 1.0 - exp(-max(0.0, max(wp.y, eye.y) - fogBase) * 0.012));
  float f = 1.0 - exp(-d * fogK * (1.0 - 0.6 * h));
  float s = pow(saturate(dot(v / max(d, 1e-4), sunDir)), 8.0);
  return lerp(c, fogCol + sunCol * 0.035 * s, f * f * 0.5 + f * 0.5);
}

static const float2 DISC[8] = {float2(-0.326, -0.406), float2(-0.840, -0.074), float2(-0.696, 0.457), float2(-0.203, 0.621), float2(0.962, -0.195), float2(0.473, -0.480), float2(0.519, 0.767), float2(0.185, -0.893)};
// how much of the sun reaches wp, by the shadow pictures; far: what the map itself knows of it
float sunAt(float3 wp, float3 n, float2 px, float far) {
  if (sunSplit.w < 0.5) return far;
  float3 v = wp - eye;
  float d = max(dot(v, eyeFwd), length(v) * 0.7);
  int k = d < sunSplit.x ? 0 : d < sunSplit.y ? 1 : 2;
  if (d > sunSplit.z) return far;
  float texel = k == 0 ? sunTexel.x : k == 1 ? sunTexel.y : sunTexel.z;
  float slope = 1.0 - saturate(dot(n, sunDir));
  float3 p = mul(sunMat[k], float4(wp + n * texel * (0.6 + 2.2 * slope), 1)).xyz;
  float a = fine(px) * 6.2832, s, c;
  sincos(a, s, c);
  float r = (k == 0 ? 1.5 : k == 1 ? 1.25 : 1.0) * sunTexel.w, sum = 0;
#ifdef LOW
  sum = shadowMap.SampleCmpLevelZero(smpShadow, float3(p.xy, k), p.z);
#else
  [unroll] for (int i = 0; i < 8; i++) {
    float2 o = DISC[i] * r;
    sum += shadowMap.SampleCmpLevelZero(smpShadow, float3(p.xy + float2(o.x * c - o.y * s, o.x * s + o.y * c), k), p.z);
  }
  sum *= 0.125;
#endif
  return lerp(sum, far, saturate((d - sunSplit.z * 0.8) / (sunSplit.z * 0.2)));
}

// what is seen in it at wp, that faces n, looking the way r: put right for the room being a box and wp not its middle. Dull things see it blurred, more so the
// further off what they mirror is. False: it stands in no room
bool roomAt(float3 wp, float3 n, float3 r, float rough, out float3 c) {
  c = 0;
  if (roomFrom.w < 0.5) return false;
  float3 q = (wp + n * 0.22 - roomFrom.xyz) * roomStep.xyz;
  uint k = roomGrid.Load(int4(q.x, q.z, q.y, 0));
  if (!k || any(q < 0)) return false;
  k--;
  float3 w = 1 / (abs(r) < 1e-4 ? 1e-4 : r), a = (roomLo[k].xyz - wp) * w, b = (roomHi[k].xyz - wp) * w, m = max(a, b);
  float t = max(0.05, min(m.x, min(m.y, m.z)));
  float3 d = wp + r * t - roomEye[k].xyz;
  float wide = 2.6 * rough * rough * t / max(0.3, length(d));
  c = roomCube.SampleLevel(smpLinear, float4(d, k), log2(max(1, wide * 81.5))).rgb;
  return true;
}
struct Skin { float3 albedo; float rough; float3 n; float metal; float3 f0; float ao; };

float3 fresnel(float3 f0, float c) { return f0 + (1.0 - f0) * pow(1.0 - c, 5.0); }
// a light straight on it: what it throws back of it. l is where it comes from
float3 lit(Skin s, float3 v, float3 l, float3 col) {
  float nl = dot(s.n, l);
  if (nl <= 0) return 0;
  float3 h = normalize(v + l);
  float nh = saturate(dot(s.n, h)), nv = abs(dot(s.n, v)) + 1e-4, vh = saturate(dot(v, h));
  float a = max(s.rough * s.rough, 0.003), a2 = a * a, d = nh * nh * (a2 - 1) + 1;
  float D = a2 / (PI * d * d), k = a * 0.5, V = 0.25 / lerp(nl * nv + 1e-4, 1.0, 0.0) , G = (nl / (nl * (1 - k) + k)) * (nv / (nv * (1 - k) + k));
  float3 F = fresnel(s.f0, vh);
  return (s.albedo * (1 - F) / PI + F * min(D * G * V, 60.0)) * col * nl;
}
// how much of what is mirrored comes back (Karis)
float3 mirrored(float3 f0, float rough, float nv) {
  float4 r = rough * float4(-1, -0.0275, -0.572, 0.022) + float4(1, 0.0425, 1.04, -0.04);
  float a = min(r.x * r.x, exp2(-9.28 * nv)) * r.x + r.y;
  float2 ab = float2(-1.04, 1.04) * a + r.zw;
  return f0 * ab.x + ab.y;
}
float3 lampsOn(Skin s, float3 v, float3 wp) {
  float3 sum = 0;
  for (uint i = 0; i < lights; i++) {
    float3 l = lightAt[i].xyz - wp;
    float d2 = dot(l, l), r = lightAt[i].w;
    if (d2 > r * r) continue;
    float d = sqrt(d2);
    l /= max(d, 1e-3);
    float f = sq(saturate(1 - sq(d2 / (r * r)))) / max(d2, 0.02);
    if (lightCol[i].w > 0.5) { float c = dot(-l, lightWay[i].xyz); f *= smoothstep(lightWay[i].w, lerp(lightWay[i].w, 1.0, 0.6), c); }
    sum += lit(s, v, l, lightCol[i].rgb * f);
  }
  return sum;
}
#endif

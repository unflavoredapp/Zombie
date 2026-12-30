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
  uint lights; float house; float storm; float raining;   // how much of its own light the place has on; 1: a storm stands over it; how hard it rains
  float4 skyNow;           // what the whole sky gives this moment (the town's glow on its clouds, and lightning); w: how bright the lightning is
  float4 rainFrom;         // the map of what the rain falls on: from x, z; 1 / its size
  float4 rainTop;          // the height it is seen from, how deep it goes; how far the wind carries the rain for each metre it falls
  float4 bolt;             // which way the lightning is; how near
  float4 fit;              // the light pictures' width by their height; 1: lamps can go out here
  float4 openFrom;         // the grid of points in the open: where it begins; how many up
  float4 openStep;         // 1 / its size; how many along z
  float4 echo;             // 1: what is wet mirrors what is on the screen; what the last picture was multiplied by, undone
  float4 tank;             // the great tank: its middle, half of it each way (x, z)
  float4 tankMore;         // the height of its sand and of its water, how long ago it burst (less than nothing: it has not), how bright its lamps are
  float4 floodFrom;        // the water that has run out of it: the corner of its squares, 1 / how far they reach
  float4 floodMore;        // the height of the floor; 1: there is some; which way it fell; how much is still in the tank
  float4 dimLo[2];         // two stretches of the place whose own light is down for a while (the hall during the show, all of it when the power is cut): from...
  float4 dimHi[2];         // ...to
  float4 dimCol[2];        // ...and what is left of it, colour by colour; w: 1, there is one
  float4 gale;             // which way the wind goes (x, z), how hard it blows this moment
  float4 skySpot[4];       // where a searchlight meets the clouds: x, z, how wide it is there, how bright
  float4 country;          // open country (land.hlsl): half of it across, 1 / all of it; 1: this is some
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
Texture2D<float> hillTex : register(t12);          // open country: how much of the sun the hills let through (the shadow pictures know nothing of them)
Texture2D<float> rainMap : register(t13);          // the highest thing at each place, as deep as it lies under rainTop.x
Texture2D<float4> wetMap : register(t14);          // how wet the floor is where the roof has gone, how deep that floor lies; where water has run

// the rooms of a place with a roof, each as it looks from its middle: what is polished in one mirrors that. A grid says which room is where (0: none)
cbuffer Rooms : register(b5) { float4 roomFrom; float4 roomStep; float4 roomLo[40]; float4 roomHi[40]; float4 roomEye[40]; };  // roomFrom.w: 1 if there are any
TextureCubeArray<float4> roomCube : register(t6);
TextureCubeArray<float> roomFlash : register(t15);   // ...and as it looks when the sky lights up (the root of it)
Texture2DArray<uint> roomGrid : register(t7);

Texture2DArray<float> leftTex : register(t17);     // how much of its light each dot of the light pictures still has: lamps go out
Texture2D<float> leftOpen : register(t18);         // ...and each point in the open, one floor of them over the other

Texture2D<float4> floodTex : register(t23);        // for each square of it: how deep, how fast each way, how white

float sq(float x) { return x * x; }
// a light that is no number at all is none: else it would leave a black hole in whatever it is added to. (One card rounds what stands under a root to a hair
// below nothing where another does not)
float3 sane(float3 c) { return (asuint(c) & 0x7f800000u) == 0x7f800000u ? 0 : c; }
float4 sane(float4 c) { return (asuint(c) & 0x7f800000u) == 0x7f800000u ? 0 : c; }
float3 skySeen(float3 r, float dull) { return sane(skyCube.SampleLevel(smpLinear, r, dull).rgb); }
// ---- water
float4 floodAt(float2 xz) { float2 u = (xz - floodFrom.xy) * floodFrom.zw; return floodMore.y < 0.5 || any(u < 0) || any(u > 1) ? 0 : floodTex.SampleLevel(smpLinear, u, 0); }
float waterOver(float2 xz) { return tankMore.z < 0 ? tankMore.y : tankMore.x + (floodMore.y > 0.5 ? floodTex.SampleLevel(smpLinear, (xz - floodFrom.xy) * floodFrom.zw, 0).r : 0); }
// the net of light under a surface that moves
float caustic(float2 p) {
  float a = noiseTex.SampleLevel(smpWrap, p * 0.13 + time * float2(0.021, 0.013), 0).r, b = noiseTex.SampleLevel(smpWrap, p * 0.15 - time * float2(0.017, 0.019) + 0.43, 0).r;
  return pow(saturate(1 - abs(a - b) * 5.5), 5);
}
static const float3 TANK_A = float3(0.42, 0.085, 0.062);      // what a metre of it takes of the light
float3 tankGlow(float3 p) { return tankMore.w * float3(0.012, 0.115, 0.150) * exp(-max(0, tankMore.y - p.y) * float3(0.4, 0.16, 0.12)); }   // ...and what it has of its own
// how far it is from p on along d until one is out of the tank
float tankWay(float3 p, float3 d) {
  float3 lo = float3(tank.x - tank.z, tankMore.x - 0.2, tank.y - tank.w), hi = float3(tank.x + tank.z, waterOver(p.xz), tank.y + tank.w);
  float3 w = 1 / (abs(d) < 1e-4 ? 1e-4 : d), m = max((lo - p) * w, (hi - p) * w);
  return max(0, min(m.x, min(m.y, m.z)));
}
// where a corner of the world comes to lie on the screen: worked out to the last bit the same way by every shader that asks (a card may round it another way in
// each of them otherwise, and then what was measured first is not met again by what is drawn after)
float4 placed(float3 p) { precise float4 o = mul(viewProj, float4(p, 1)); return o; }
// how much of its own light the place has on at p
float3 houseAt(float3 p) {
  float3 h = house;
  [unroll] for (int k = 0; k < 2; k++) [flatten] if (dimCol[k].w > 0) h *= lerp(dimCol[k].rgb, 1, saturate(length(max(max(dimLo[k].xyz - p, p - dimHi[k].xyz), 0)) * 0.55));
  return h;
}
float openLeft(float3 p) {
  if (fit.y < 0.5) return 1;
  float3 q = saturate((p - openFrom.xyz) * openStep.xyz);
  float ny = openFrom.w, nz = openStep.w, y = clamp(q.y * ny - 0.5, 0, ny - 1), y0 = min(floor(y), ny - 2), v = clamp(q.z * nz, 0.5, nz - 0.5);
  return lerp(leftOpen.SampleLevel(smpLinear, float2(q.x, (y0 * nz + v) / (nz * ny)), 0), leftOpen.SampleLevel(smpLinear, float2(q.x, ((y0 + 1) * nz + v) / (nz * ny)), 0), saturate(y - y0));
}
float luma(float3 c) { return dot(c, float3(0.2126, 0.7152, 0.0722)); }
float3 toLin(float3 c) { return c <= 0.04045 ? c / 12.92 : pow(abs((c + 0.055) / 1.055), 2.4); }
float3 toScr(float3 c) { return c <= 0.0031308 ? c * 12.92 : 1.055 * pow(abs(c), 1 / 2.4) - 0.055; }
// noise that goes round in time as the frames do (Jimenez)
float fine(float2 p) { p += 5.588238 * fmod(frameNo, 64); return frac(52.9829189 * frac(dot(p, float2(0.06711056, 0.00583715)))); }
float hash21(float2 p) { float3 q = frac(p.xyx * float3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yzx + 33.33); return frac((q.x + q.y) * q.z); }
float2 hash22(float2 p) { float3 q = frac(p.xyx * float3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yzx + 33.33); return frac((q.xx + q.yz) * q.zy); }
// 1 under the open sky, 0 under a roof (there is a storm: see rainMap)
float rainOn(float3 wp) {
  float2 u = (wp.xz - rainFrom.xy) * rainFrom.zw;
  if (any(u < 0.002) || any(u > 0.998)) return 1;
  return rainMap.SampleCmpLevelZero(smpShadow, u, (rainTop.x - wp.y) / rainTop.y);
}
// how standing water leans at p (m) where drops have just struck it
float2 rings(float2 p) {
  float2 o = 0;
  [unroll] for (int k = 0; k < 2; k++) {
    float2 q = p * (k ? 4.7 : 3.1) + k * 7.31, c = floor(q);
    float h = hash21(c + k * 17), t = time * (1.0 + h * 0.6) + h * 9, n = floor(t);
    t -= n;
    float2 d = frac(q) - 0.5 - (hash22(c + n * 3.7) - 0.5) * 0.44;
    float l = length(d), w = (l - t * 0.40) / 0.05;
    o += d / max(l, 1e-3) * (exp(-w * w) * sq(1 - t) * sin(w * 2.6));
  }
  return o * raining;
}

float3 fogged(float3 c, float3 wp) {
  float3 v = wp - eye;
  float d = length(v), h = max(0.0, 1.0 - exp(-max(0.0, max(wp.y, eye.y) - fogBase) * 0.012));
  float f = 1.0 - exp(-d * fogK * (1.0 - 0.6 * h));
  float s = pow(saturate(dot(v / max(d, 1e-4), sunDir)), 8.0);
  return lerp(c, fogCol + sunCol * 0.035 * s, f * f * 0.5 + f * 0.5);
}

float hillsAt(float3 p) { return lerp(1, hillTex.SampleLevel(smpLinear, saturate((p.xz + country.x) * country.y) * 0.99610895 + 0.00194553, 0), country.z); }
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
  sum *= hillsAt(wp);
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
  c = roomCube.SampleLevel(smpLinear, float4(d, k), log2(max(1, wide * 81.5))).rgb * houseAt((roomLo[k].xyz + roomHi[k].xyz) * 0.5) * roomEye[k].w;
  [branch] if (storm > 0.5) c += skyNow.rgb * sq(roomFlash.SampleLevel(smpLinear, float4(d, k), log2(max(1, wide * 40.7))));
  c = sane(c);
  return true;
}
// ---- what is seen in a wet floor, looked for in the picture itself: how far off things are now, and how they looked a frame ago. Along r from wp, over the
// screen in steps; rgb: its light, a: how sure (nothing found, or it lies past the picture's edge: 0)
Texture2D<float> halfZ : register(t21);
Texture2D<float4> lastPic : register(t22);
float4 echoAt(float3 wp, float3 r, float2 at) {
  float3 o = wp - eye, P = float3(dot(o, eyeRight), dot(o, eyeUp), dot(o, eyeFwd)), D = float3(dot(r, eyeRight), dot(r, eyeUp), dot(r, eyeFwd));
  float len = D.z < -1e-4 ? min(90, (P.z - 0.2) / -D.z) : 90;
  float3 E = P + D * len;
  float2 k = 0.5 / float2(tanX, -tanY), a = P.xy / P.z * k + 0.5, d = E.xy / E.z * k + 0.5 - a;
  float ka = 1 / P.z, dk = 1 / E.z - ka;
  float2 lim = (d > 0 ? 1 - a : a) / max(abs(d), 1e-6);
  float part = min(1, min(lim.x, lim.y));
  d *= part; dk *= part;
  const int N = 26;
  float off = fine(at + 11.3), was = 0, zw = P.z, hit = -1, begin = saturate(1.6 / max(1, length(d * screen) * 0.5));
  [loop] for (int i = 0; i < N; i++) {
    float t = begin + (1 - begin) * (i + off) / N, z = 1 / (ka + dk * t), s = halfZ.SampleLevel(smpPoint, a + d * t, 0);
    if (max(z, zw) > s * 1.004 + 0.01 && min(z, zw) < s + 0.35 + s * 0.03) { hit = t; break; }
    was = t; zw = z;
  }
  float2 u;
  float z2, sure = 1;
  if (hit >= 0) {
    [unroll] for (int j = 0; j < 5; j++) { float m = (was + hit) * 0.5; if (1 / (ka + dk * m) > halfZ.SampleLevel(smpPoint, a + d * m, 0)) hit = m; else was = m; }
    u = a + d * hit; z2 = halfZ.SampleLevel(smpPoint, u, 0);
    sure = saturate(2 - abs(1 / (ka + dk * hit) - z2) / (0.12 + z2 * 0.015));
  } else {
    // (nothing in the way all along, and the open sky at the end of it)
    u = a + d * 0.998; z2 = halfZ.SampleLevel(smpPoint, u, 0);
    sure = z2 > 180 ? 1 : 0;
  }
  float2 e = min(u, 1 - u);
  sure *= saturate(e.x * 14) * saturate(e.y * 14);
  if (sure <= 0) return 0;
  // (where that was in the last picture)
  float2 q = u * float2(2, -2) + float2(-1, 1);
  float4 l = mul(lastViewProj, float4(eye + (eyeRight * (q.x * tanX) + eyeUp * (q.y * tanY) + eyeFwd) * min(z2, 400), 1));
  float2 v = l.xy / l.w * float2(0.5, -0.5) + 0.5;
  if (any(v < 0) || any(v > 1)) return 0;
  return sane(float4(min(lastPic.SampleLevel(smpLinear, v, 0).rgb, 24) * echo.y, sure));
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
  return sane(sum);
}
#endif

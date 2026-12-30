//! vs_5_0 full_vs
//! ps_5_0 sky_ps
//! ps_5_0 skyface_ps
//! ps_5_0 skysoft_ps
#include "common.hlsli"
Texture2D<float3> skyPic : register(t0);
TextureCube<float4> skyIn : register(t1);
cbuffer Face : register(b1) { float4 faceX, faceY, faceZ, faceK; };

struct Mid { float4 at : SV_Position; float2 uv : UV; };
Mid full_vs(uint id : SV_VertexID) {
  Mid o;
  o.uv = float2((id << 1) & 2, id & 2);
  o.at = float4(o.uv * float2(2, -2) + float2(-1, 1), 0, 1);  // (as far as anything can be)
  return o;
}
float3 skyLook(float3 d) {
  float el = asin(clamp(d.y, -1, 1)), v = sqrt(saturate(el / (PI * 0.5)));
  float2 uv = float2(atan2(d.x, -d.z) / (2 * PI) + 0.5, v);
  float3 c = skyPic.SampleLevel(smpWrap, float2(uv.x, clamp(uv.y, 0.004, 0.996)), 0);
  return lerp(c, fogCol, saturate(1 - d.y * 14) * (storm > 0.5 ? 0.22 : 0.85));
}
// a storm goes over: heaps of cloud that drift, and lightning in them
float3 stormy(float3 d) {
  float3 c = skyLook(d);
  float up = smoothstep(0.03, 0.20, d.y);
  float2 q = d.xz / (max(d.y, 0) + 0.24);
  float a = noiseTex.SampleLevel(smpWrap, q * 0.055 + time * float2(0.0042, 0.0021), 0).r, b = noiseTex.SampleLevel(smpWrap, q * 0.17 - time * float2(0.0031, -0.0052) + a * 0.06, 0).g, heap = saturate(a * 0.75 + b * 0.55 - 0.16);
  c *= lerp(1, 0.42 + 1.15 * heap, up);
  if (skyNow.w > 0.002) {
    // (brightest round where it strikes; the clouds' undersides stay dark against it)
    float2 h = normalize(d.xz + 1e-5), w = normalize(bolt.xz + 1e-5);
    float near = saturate(dot(h, w) * 0.5 + 0.5), k = pow(near, lerp(3, 14, bolt.w)) * (0.4 + 0.6 * exp(-d.y * 2.2)) + 0.16;
    float lit = lerp(0.25, 1.0, up) * (0.22 + 1.25 * heap * heap);
    c += skyNow.rgb * lit * k * 1.6;
  }
  // where the searchlights end: a soft patch each on the underside of it all, torn by its heaps
  [branch] if (d.y > 0.05) {
    float2 p = eye.xz + d.xz * ((fogBase + 130 - eye.y) / d.y);
    [unroll] for (int i = 0; i < 4; i++) { float2 e = (p - skySpot[i].xy) / skySpot[i].z; c += float3(0.74, 0.86, 1.0) * (skySpot[i].w * exp(-dot(e, e)) * (0.25 + 1.3 * heap)); }
  }
  return c;
}
float4 sky_ps(Mid i) : SV_Target {
  float2 q = i.uv * float2(2, -2) + float2(-1, 1);
  float3 d = normalize(eyeFwd + eyeRight * q.x * tanX + eyeUp * q.y * tanY);
  if (storm > 0.5) return float4(sane(min(stormy(d), 60)) * expose, 1);
  float3 c = skyLook(d);
  float m = dot(d, sunDir);
  // the sun: its disc, and the glare round it
  float up = saturate(d.y * 30 + 0.4);
  c += sunCol * (smoothstep(0.99990, 0.99996, m) * 90 + pow(saturate(m), 1800) * 1.6 + pow(saturate(m), 90) * 0.05) * up;
  return float4(sane(min(c, 400)) * expose, 1);
}
// the same sky as a box, for what mirrors it
float4 skyface_ps(Mid i) : SV_Target {
  float2 q = i.uv * 2 - 1;
  float3 d = normalize(faceZ.xyz + faceX.xyz * q.x + faceY.xyz * q.y);
  if (d.y >= 0) return float4(sane(min(skyLook(d), 30)), 1);
  // (what lies below: the ground, in the light there is)
  float3 g = float3(0.30, 0.27, 0.22) * (skyUp + sunCol * max(0, sunDir.y)) / PI;
  return float4(lerp(fogCol, g, saturate(-d.y * 5)), 1);
}
// ...and seen in something duller
float4 skysoft_ps(Mid i) : SV_Target {
  float2 q = i.uv * 2 - 1;
  float3 n = normalize(faceZ.xyz + faceX.xyz * q.x + faceY.xyz * q.y), t = normalize(cross(abs(n.y) < 0.9 ? float3(0, 1, 0) : float3(1, 0, 0), n)), b = cross(n, t), sum = 0;
  float a = faceK.x * faceK.x, wsum = 0;
  const int N = 48;
  for (int k = 0; k < N; k++) {
    float2 u = float2((k + 0.5) / N, frac(k * 0.6180339));
    // (never a hair over one: what is under the second root would be less than nothing then, and all of the picture black)
    float cc = saturate((1 - u.x) / (1 + (a * a - 1) * u.x)), c = sqrt(cc), s = sqrt(max(0, 1 - cc)), p = u.y * 2 * PI;
    float3 h = t * (s * cos(p)) + b * (s * sin(p)) + n * c, l = 2 * dot(n, h) * h - n;
    float w = dot(n, l);
    if (!(w > 0)) continue;
    sum += min(skyIn.SampleLevel(smpLinear, l, faceK.y).rgb, 24) * w;
    wsum += w;
  }
  return float4(sane(sum / max(wsum, 1e-4)), 1);
}

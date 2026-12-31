// The game's own screens: panels with round corners and edges, writing, pictures. Each thing drawn is one of these, stretched over its place.
//! vs_5_0 ui_vs
//! ps_5_0 ui_ps
cbuffer Ui : register(b0) { float2 toClip; float2 zero; };
Texture2D<float4> pic : register(t0);
Texture2D<float> glyphs : register(t1);
Texture2D<float4> behind : register(t2);
SamplerState smp : register(s1);
struct In {
  float4 rect : RECT;      // x y w h, in dots
  float4 uv : UVR;         // of the picture or the letter
  float4 c0 : CA;          // its colour at the top left, top right, foot
  float4 c1 : CB;
  float4 edge : CC;        // the colour of its edge (of a 6 or a 7: over how many dots it fades out to the left, the top, the right, the foot)
  float4 shape : SHAPE;    // how round its corners are, how wide its edge, how soft, what it is (0 a panel, 1 a letter, 2 a picture, 3 what lies behind, blurred, 4 a ring, 5 a line, 6 as 3 but fading out to its sides, 7 a colour that does so)
  float4 turn : TURN;      // turned by; slant; from, to (a ring's arc) or what of the picture is left of its colour
  float4 clip : CLIP;
  uint id : SV_VertexID;
};
struct Mid { float4 at : SV_Position; float2 p : P; float2 uv : UV; nointerpolation float2 half_ : H; float4 col : COL; nointerpolation float4 edge : EDGE; nointerpolation float4 shape : SHAPE; nointerpolation float4 turn : TURN; nointerpolation float4 clip : CLIP; };
Mid ui_vs(In i) {
  float2 c = float2(i.id & 1, i.id >> 1);
  float grow = i.shape.w == 1 || i.shape.w == 2 ? 0 : i.shape.z + 1;  // (room for a soft edge)
  float2 h = i.rect.zw * 0.5, p = (c * 2 - 1) * (h + grow), q = p;
  q.x -= p.y * i.turn.y;
  float s, k;
  sincos(i.turn.x, s, k);
  q = float2(q.x * k - q.y * s, q.x * s + q.y * k);
  float2 at = i.rect.xy + h + q;
  Mid o;
  o.at = float4(at * toClip + float2(-1, 1), 0, 1);
  o.p = p;
  o.uv = lerp(i.uv.xy, i.uv.zw, (p / max(h, 1e-3)) * 0.5 + 0.5);
  if (i.shape.w == 2) o.uv.x -= p.y * i.turn.y / max(i.rect.z, 1) * (i.uv.z - i.uv.x);     // (its frame leans, the picture in it stands straight)
  o.half_ = h;
  float2 t = saturate((p / max(h, 1e-3)) * 0.5 + 0.5);
  o.col = lerp(i.c0, i.c1, i.shape.w >= 6 ? t.x : t.y);
  o.edge = i.edge; o.shape = i.shape; o.turn = i.turn; o.clip = i.clip;
  return o;
}
float box(float2 p, float2 h, float r) { float2 q = abs(p) - h + r; return length(max(q, 0)) + min(max(q.x, q.y), 0) - r; }
float4 ui_ps(Mid i) : SV_Target {
  if (any(i.at.xy < i.clip.xy) || any(i.at.xy > i.clip.zw)) discard;
  float kind = i.shape.w;
  float4 c = i.col;
  if (kind == 1) { c.a *= glyphs.SampleLevel(smp, i.uv, 0); return float4(c.rgb * c.a, c.a); }
  if (kind == 4) {
    float r = length(i.p), w = i.shape.y, R = min(i.half_.x, i.half_.y) - w * 0.5, d = abs(r - R) - w * 0.5;
    float a = atan2(i.p.x, -i.p.y);
    if (a < 0) a += 6.2831853;
    float in_ = i.turn.w - i.turn.z >= 6.28 ? 1 : (a >= i.turn.z && a <= i.turn.w ? 1 : 0);
    c.a *= saturate(0.5 - d / max(i.shape.z, 1)) * in_;
    return float4(c.rgb * c.a, c.a);
  }
  float r = min(i.shape.x, min(i.half_.x, i.half_.y)), d = box(i.p, i.half_, r), soft = max(i.shape.z, 0.001);
  float a = i.shape.z > 0 ? 1 - smoothstep(-soft, soft, d) : saturate(0.5 - d);
  if (kind == 2) { float4 t = pic.Sample(smp, i.uv); c = float4(lerp(t.rgb, dot(t.rgb, float3(0.3, 0.6, 0.1)).xxx, i.turn.z) * c.rgb, t.a * c.a); }
  if (kind == 3 || kind == 6) { float3 b = behind.SampleLevel(smp, i.at.xy * abs(toClip) * 0.5, 0).rgb; c = float4(lerp(b, c.rgb, c.a), 1); c.a *= i.turn.w; }
  if (kind >= 6) { float4 f = saturate(float4(i.half_ + i.p, i.half_ - i.p) / max(i.edge, 1e-3)); f = f * f * (3 - 2 * f); c.a *= f.x * f.y * f.z * f.w; }
  if (i.shape.y > 0) c = lerp(c, i.edge, saturate(d + i.shape.y + 0.5) * (i.edge.a > 0 ? 1 : 0));
  c.a *= a;
  return float4(c.rgb * c.a, c.a);
}

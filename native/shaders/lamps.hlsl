// What is left of a place's light when some of its lamps have gone out: dot by dot of its light pictures.
//! vs_5_0 tile_vs
//! ps_5_0 left_ps
cbuffer Tile : register(b1) { float4 box; float4 page; };   // the stretch of the picture that is worked out; which of them
Texture2DArray<uint4> who : register(t0);      // the four lamps that give most of it
Texture2DArray<float4> much : register(t1);    // ...and how much each
Texture2D<float> levels : register(t2);        // how much of each still shines
float4 tile_vs(uint v : SV_VertexID) : SV_Position {
  float2 c = float2(v == 1 || v == 2 || v == 4, v == 2 || v == 4 || v == 5);
  return float4(lerp(box.x, box.z, c.x), lerp(box.y, box.w, c.y), 0, 1);
}
float4 left_ps(float4 at : SV_Position) : SV_Target {
  int4 p = int4(at.xy, page.x, 0);
  uint4 w = who.Load(p);
  float4 m = much.Load(p);
  float o = 1;
  [unroll] for (int k = 0; k < 4; k++) o -= m[k] * (1 - levels.Load(int3(w[k] & 255, w[k] >> 8, 0)));
  return max(0, o);
}

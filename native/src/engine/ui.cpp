#include <algorithm>
#include <cctype>
#include "ui.h"
#include "render.h"

Ui ui;

static const D3D11_INPUT_ELEMENT_DESC UI_IN[] = {
    {"RECT", 0, DXGI_FORMAT_R32G32B32A32_FLOAT, 0, 0, D3D11_INPUT_PER_INSTANCE_DATA, 1},   {"UVR", 0, DXGI_FORMAT_R32G32B32A32_FLOAT, 0, 16, D3D11_INPUT_PER_INSTANCE_DATA, 1},
    {"CA", 0, DXGI_FORMAT_R32G32B32A32_FLOAT, 0, 32, D3D11_INPUT_PER_INSTANCE_DATA, 1},    {"CB", 0, DXGI_FORMAT_R32G32B32A32_FLOAT, 0, 48, D3D11_INPUT_PER_INSTANCE_DATA, 1},
    {"CC", 0, DXGI_FORMAT_R32G32B32A32_FLOAT, 0, 64, D3D11_INPUT_PER_INSTANCE_DATA, 1},    {"SHAPE", 0, DXGI_FORMAT_R32G32B32A32_FLOAT, 0, 80, D3D11_INPUT_PER_INSTANCE_DATA, 1},
    {"TURN", 0, DXGI_FORMAT_R32G32B32A32_FLOAT, 0, 96, D3D11_INPUT_PER_INSTANCE_DATA, 1},  {"CLIP", 0, DXGI_FORMAT_R32G32B32A32_FLOAT, 0, 112, D3D11_INPUT_PER_INSTANCE_DATA, 1}};
static constexpr int SHEET = 2048;

u32 nextLetter(std::string_view s, size_t& i) {
  u8 c = (u8)s[i++];
  if (c < 0x80) return c;
  int n = c >= 0xF0 ? 3 : c >= 0xE0 ? 2 : 1;
  u32 v = c & (0x3F >> n);
  while (n-- > 0 && i < s.size()) v = v << 6 | ((u8)s[i++] & 0x3F);
  return v;
}
std::string thousands(long long v) {
  char b[32], o[48];
  int n = std::snprintf(b, sizeof b, "%lld", v < 0 ? -v : v), k = 0;
  if (v < 0) o[k++] = '-';
  for (int i = 0; i < n; i++) { if (i && (n - i) % 3 == 0) o[k++] = ','; o[k++] = b[i]; }
  return std::string(o, k);
}

bool Ui::open(const Pack& assets) {
  Reader r = assets.get("fonts.bin").reader();
  const u8* h = r.take(4);
  if (!h || std::memcmp(h, "OGFN", 4)) { logf("ui: no letters"); return false; }
  static const char* NAMES[F_COUNT] = {"oswald", "oswald-light", "michroma", "saira", "saira-bold"};
  u32 n = r.get<u32>();
  for (u32 k = 0; k < n; k++) {
    std::string name = r.str();
    int at = 0;
    for (int f = 0; f < F_COUNT; f++) if (name == NAMES[f]) at = f;
    Font& f = fonts[at];
    f.upem = r.get<float>(); f.asc = r.get<float>(); f.desc = r.get<float>(); f.cap = r.get<float>();
    u32 ng = r.get<u32>();
    for (u32 g = 0; g < ng; g++) { u32 c = r.get<u32>(); Glyph& q = f.g[c]; q.adv = r.get<float>(); r.list(q.curves, (size_t)r.get<u32>() * 6); }
    u32 nk = r.get<u32>();
    for (u32 g = 0; g < nk; g++) { u32 a = r.get<u32>(), b = r.get<u32>(); f.kern[(u64)a << 32 | b] = r.get<float>(); }
  }
  Reader p = assets.get("ui.pics").reader();
  h = p.take(4);
  if (h && !std::memcmp(h, "OGUI", 4)) {
    const u8* base = h;
    u32 np = p.get<u32>();
    for (u32 k = 0; k < np && !p.bad; k++) {
      std::string name = p.str();
      Pic q;
      q.w = p.get<u16>(); q.h = p.get<u16>();
      int bw = p.get<u16>(), bh = p.get<u16>(), kind = p.get<u8>();
      u32 bytes = p.get<u32>();
      p.align(16, base);
      const u8* d = p.take(bytes);
      if (!d) break;
      D3D11_SUBRESOURCE_DATA s{d, (UINT)(kind ? bw * 4 : bw * 4), 0};
      q.tex = gpu.texture(bw, bh, kind ? DXGI_FORMAT_R8G8B8A8_UNORM : DXGI_FORMAT_BC7_UNORM, TU_SHOW, 1, 1, &s);
      pics[name] = q;
    }
  }
  // what emblems are put together from
  Reader g = assets.get("badges.tex").reader();
  h = g.take(4);
  if (h && !std::memcmp(h, "OGSG", 4)) {
    const int s = g.get<u16>(), l = g.get<u16>(), m = g.get<u16>();
    signs = g.get<u16>();
    std::vector<D3D11_SUBRESOURCE_DATA> d;
    for (int k = 0; k < l; k++) for (int i = 0; i < m; i++) { const u32 w = (u32)(s >> i) / 4; const u8* q = g.take(w * w * 8); if (!q) break; d.push_back({q, w * 8, 0}); }
    if (d.size() == (size_t)(l * m)) badges = gpu.texture(s, s, DXGI_FORMAT_BC4_UNORM, TU_SHOW, l, m, d.data()); else signs = 0;
  }
  letters = gpu.texture(SHEET, SHEET, DXGI_FORMAT_R8_UNORM, TU_CHANGE);
  in = gpu.layout("ui_vs", UI_IN, countOf(UI_IN));
  num.make();
  logf("ui: %zu pictures", pics.size());
  return in != nullptr;
}
void Ui::begin(float d) {
  dt = d; time += d;
  U = std::max(0.5f, std::min(gpu.height / 720.0f, gpu.width / 1180.0f));
  W = gpu.width / U; H = gpu.height / U;
  quads.clear(); clips.clear(); veil = 1;
  bound = nullptr; blocked = false; sound.clear(); num.v.on = {};
  gpu.targets(gpu.back.rtv[0], nullptr, gpu.width, gpu.height);
  gpu.bindSamplers();
}
void Ui::end() { flush(); typed.clear(); keys.clear(); pressed = released = false; wheel = 0; }
void Ui::flush() {
  if (dry) quads.clear();
  if (quads.empty()) return;
  u32 n = (u32)quads.size();
  if (n > room) { room = std::max(4096u, n * 2); inst.free(); inst = gpu.buffer(nullptr, room * (u32)sizeof(Quad), D3D11_BIND_VERTEX_BUFFER, 0, true); }
  gpu.fill(inst, quads.data(), n * (u32)sizeof(Quad));
  num.v.toClip = {2.0f / gpu.width, -2.0f / gpu.height}; num.v.part = {(float)renderer.depth.w / gpu.width, (float)renderer.depth.h / gpu.height};
  num.put(0);
  gpu.state(Gpu::PREMUL, Gpu::D_OFF, Gpu::R_BOTH);
  gpu.use(gpu.vs("ui_vs"), gpu.ps("ui_ps"), in);
  gpu.psTex(0, bound); gpu.psTex(1, letters.srv); gpu.psTex(2, renderer.blurred().srv); gpu.psTex(3, badges.srv); gpu.psTex(4, num.v.on.w > 0 ? renderer.depth.srv : nullptr);
  UINT st = sizeof(Quad), off = 0;
  gpu.ctx->IASetVertexBuffers(0, 1, &inst.b, &st, &off);
  gpu.ctx->IASetPrimitiveTopology(D3D11_PRIMITIVE_TOPOLOGY_TRIANGLESTRIP);
  gpu.ctx->DrawInstanced(4, n, 0, 0);
  gpu.ctx->IASetPrimitiveTopology(D3D11_PRIMITIVE_TOPOLOGY_TRIANGLELIST);
  quads.clear();
}
void Ui::put(Quad q, ID3D11ShaderResourceView* s) {
  if (s && s != bound) { flush(); bound = s; }
  if (veil < 1) { if (veil < 0.004f) return; if (q.shape.w == 3 || q.shape.w == 6) q.turn.w *= veil; else { q.c0.w *= veil; q.c1.w *= veil; if (q.shape.w < 6) q.edge.w *= veil; } }
  Box c = clips.empty() ? Box{0, 0, W, H} : clips.back();
  q.clip = {c.x * U, c.y * U, (c.x + c.w) * U, (c.y + c.h) * U};
  quads.push_back(q);
}
static vec4 v4(Ink c) { return {c.r, c.g, c.b, c.a}; }
void Ui::panel(Box b, const PanelLook& l) {
  Quad q{};
  q.rect = {b.x * U, b.y * U, b.w * U, b.h * U};
  q.c0 = v4(l.top); q.c1 = v4(l.foot); q.edge = v4(l.edgeInk);
  q.shape = {l.round * U, l.edge > 0 ? std::max(1.0f, l.edge * U) : 0, l.soft * U, 0};
  q.turn = {l.turn, l.slant, 0, 1};
  put(q);
}
// (its colours run from its top to its foot: laid on its side)
void Ui::shade(Box b, Ink l, Ink r) {
  Quad q{};
  float cx = b.x + b.w / 2, cy = b.y + b.h / 2;
  q.rect = {(cx - b.h / 2) * U, (cy - b.w / 2) * U, b.h * U, b.w * U};
  q.c0 = v4(l); q.c1 = v4(r);
  q.turn = {-PI / 2, 0, 0, 1};
  put(q);
}
void Ui::glass(Box b, Ink t, float round, float alpha) {
  Quad q{};
  q.rect = {b.x * U, b.y * U, b.w * U, b.h * U};
  q.c0 = q.c1 = v4(t);
  q.shape = {round * U, 0, 0, 3};
  q.turn = {0, 0, 0, alpha};
  put(q);
}
void Ui::pane(Box b, Ink l, Ink r, vec4 fades, float alpha) {
  Quad q{};
  q.rect = {b.x * U, b.y * U, b.w * U, b.h * U};
  q.c0 = v4(l); q.c1 = v4(r);
  q.edge = {fades.x * U, fades.y * U, fades.z * U, fades.w * U};
  q.shape = {0, 0, 0, 6};
  q.turn = {0, 0, 0, alpha};
  put(q);
}
void Ui::band(Box b, Ink l, Ink r, vec4 fades) {
  Quad q{};
  q.rect = {b.x * U, b.y * U, b.w * U, b.h * U};
  q.c0 = v4(l); q.c1 = v4(r);
  q.edge = {fades.x * U, fades.y * U, fades.z * U, fades.w * U};
  q.shape = {0, 0, 0, 7};
  q.turn = {0, 0, 0, 1};
  put(q);
}
void Ui::ring(float x, float y, float r, float w, Ink c, float from, float to) {
  // (from the top on, with the clock; past the top again: in two pieces)
  const float all = to - from;
  if (all <= 0) return;
  if (all > TAU - 0.01f) from = 0, to = TAU;
  else {
    from = std::fmod(from + 4 * TAU, TAU); to = from + all;
    if (to > TAU) { ring(x, y, r, w, c, 0, to - TAU); to = TAU; }
  }
  Quad q{};
  q.rect = {(x - r) * U, (y - r) * U, 2 * r * U, 2 * r * U};
  q.c0 = q.c1 = v4(c);
  q.shape = {0, w * U, 1, 4};
  q.turn = {0, 0, from, to};
  put(q);
}
void Ui::line(float x0, float y0, float x1, float y1, float w, Ink c) {
  float l = std::hypot(x1 - x0, y1 - y0), a = std::atan2(y1 - y0, x1 - x0);
  Box b{(x0 + x1) / 2 - l / 2, (y0 + y1) / 2 - w / 2, l, w};
  PanelLook p{c, c};
  p.turn = a;
  panel(b, p);
}
void Ui::tex(Box b, ID3D11ShaderResourceView* s, Ink c, float round, float grey, Box part) {
  if (!s) return;
  Quad q{};
  q.rect = {b.x * U, b.y * U, b.w * U, b.h * U};
  q.uv = {part.x, part.y, part.x + part.w, part.y + part.h};
  q.c0 = q.c1 = v4(c);
  q.shape = {round * U, 0, 0, 2};
  q.turn = {0, 0, grey, 1};
  put(q, s);
}
void Ui::pic(Box b, const std::string& name, Ink c, float round, float grey, Box part) {
  const Pic* p = picture(name);
  if (!p) return;
  float kx = (float)p->w / p->tex.w, ky = (float)p->h / p->tex.h;
  tex(b, p->tex.srv, c, round, grey, {part.x * kx, part.y * ky, part.w * kx, part.h * ky});
}
void Ui::badge(Box b, int field, int cut, int sign, Ink one, Ink two, Ink mark, int metal, float alpha) {
  if (!signs) return;
  const float s = std::min(b.w, b.h);
  Quad q{};
  q.rect = {(b.x + (b.w - s) / 2) * U, (b.y + (b.h - s) / 2) * U, s * U, s * U};
  q.uv = {0, 0, 1, 1};
  q.c0 = v4(one); q.c1 = v4(two); q.edge = v4(mark);
  q.c0.w = alpha; q.c1.w = q.edge.w = 1;
  q.shape = {(float)std::clamp(field, 0, 8), (float)(std::clamp(cut, 0, 15) + 16 * std::clamp(metal, 0, 3)), 0, 8};
  q.turn = {0, 0, (float)std::clamp(sign, field > 7 ? 0 : -1, signs - 1), 1};
  put(q);
}
void Ui::strip(Box b, const std::string& name, float slant, Ink c, Box part) {
  const Pic* p = picture(name);
  if (!p || !p->tex.srv) return;
  float kx = (float)p->w / p->tex.w, ky = (float)p->h / p->tex.h;
  Quad q{};
  q.rect = {b.x * U, b.y * U, b.w * U, b.h * U};
  q.uv = {part.x * kx, part.y * ky, (part.x + part.w) * kx, (part.y + part.h) * ky};
  q.c0 = q.c1 = v4(c);
  q.shape = {0, 0, 0, 2};
  q.turn = {0, slant, 0, 1};
  put(q, p->tex.srv);
}
void Ui::clip(Box b) {
  if (!clips.empty()) { Box o = clips.back(); float x1 = std::min(b.x + b.w, o.x + o.w), y1 = std::min(b.y + b.h, o.y + o.h); b.x = std::max(b.x, o.x); b.y = std::max(b.y, o.y); b.w = std::max(0.0f, x1 - b.x); b.h = std::max(0.0f, y1 - b.y); }
  clips.push_back(b);
}
void Ui::unclip() { if (!clips.empty()) clips.pop_back(); }

// ---------------------------------------------------------------- letters
const Ui::Glyph* Ui::outline(Fnt f, u32 c) const {
  auto& g = fonts[f].g;
  auto it = g.find(c);
  if (it != g.end()) return &it->second;
  // (what the fonts of ours have not: capitals of other alphabets that look the same, else a small box)
  static const std::unordered_map<u32, u32> LIKE = {{0x1D0D, 'm'}, {0x01A6, 'R'}, {0x1D22, 'z'}, {0x1D07, 'e'}, {0xA730, 'f'}, {0x039B, 'V'}, {0x2212, '-'}, {0x2022, 0xB7}};
  auto l = LIKE.find(c);
  it = g.find(l != LIKE.end() ? l->second : '?');
  return it == g.end() ? nullptr : &it->second;
}
// what of each dot a letter covers: every edge of it adds what lies to its right, and the sum along a row is that
const Ui::Placed* Ui::glyph(Fnt f, u32 c, int px, int sub) {
  u64 key = (u64)f << 56 | (u64)px << 40 | (u64)sub << 36 | c;
  auto it = placed.find(key);
  if (it != placed.end()) return &it->second;
  const Glyph* g = outline(f, c);
  if (!g) return nullptr;
  Placed p{};
  float k = px / fonts[f].upem, x0 = 1e9f, y0 = 1e9f, x1 = -1e9f, y1 = -1e9f, sx = sub * 0.25f;
  for (size_t i = 0; i + 1 < g->curves.size(); i += 2) { float x = g->curves[i] * k + sx, y = -g->curves[i + 1] * k; x0 = std::min(x0, x); x1 = std::max(x1, x); y0 = std::min(y0, y); y1 = std::max(y1, y); }
  if (x1 > x0) {
    p.x = (int)std::floor(x0) - 1; p.y = (int)std::floor(y0) - 1; p.w = (int)std::ceil(x1) + 1 - p.x; p.h = (int)std::ceil(y1) + 1 - p.y;
    int w = p.w, h = p.h;
    std::vector<float> a((size_t)(w + 2) * h);
    auto edge = [&](float ax, float ay, float bx, float by) {
      if (ay == by) return;
      float dir = 1;
      if (ay > by) { std::swap(ax, bx); std::swap(ay, by); dir = -1; }
      float dx = (bx - ax) / (by - ay), x = ax;
      if (ay < 0) { x -= ay * dx; ay = 0; }
      for (int y = (int)ay; y < std::min(h, (int)std::ceil(by)); y++) {
        float* row = &a[(size_t)y * (w + 2)];
        float dy = std::min((float)y + 1, by) - std::max((float)y, ay), xn = x + dx * dy, d = dy * dir, xa = std::min(x, xn), xb = std::max(x, xn), xf = std::floor(xa);
        int xi = (int)xf, xe = (int)std::ceil(xb);
        if (xe <= xi + 1) { float m = 0.5f * (x + xn) - xf; row[xi] += d - d * m; row[xi + 1] += d * m; }
        else {
          float s = 1 / (xb - xa), f0 = xa - xf, a0 = 0.5f * s * (1 - f0) * (1 - f0), f1 = xb - xe + 1, am = 0.5f * s * f1 * f1;
          row[xi] += d * a0;
          if (xe == xi + 2) row[xi + 1] += d * (1 - a0 - am);
          else { float a1 = s * (1.5f - f0); row[xi + 1] += d * (a1 - a0); for (int q = xi + 2; q < xe - 1; q++) row[q] += d * s; float a2 = a1 + (xe - xi - 3) * s; row[xe - 1] += d * (1 - a2 - am); }
          row[xe] += d * am;
        }
        x = xn;
      }
    };
    for (size_t i = 0; i + 5 < g->curves.size(); i += 6) {
      const float* q = &g->curves[i];
      float P[6];
      for (int j = 0; j < 3; j++) { P[j * 2] = q[j * 2] * k + sx - p.x; P[j * 2 + 1] = -q[j * 2 + 1] * k - p.y; }
      float bend = std::hypot(P[0] - 2 * P[2] + P[4], P[1] - 2 * P[3] + P[5]);
      int n = clampv((int)std::ceil(std::sqrt(bend * 2.0f)), 1, 12);
      float lx = P[0], ly = P[1];
      for (int j = 1; j <= n; j++) { float t = (float)j / n, u = 1 - t, X = u * u * P[0] + 2 * u * t * P[2] + t * t * P[4], Y = u * u * P[1] + 2 * u * t * P[3] + t * t * P[5]; edge(lx, ly, X, Y); lx = X; ly = Y; }
    }
    if (shelfX + w + 1 > SHEET) { shelfX = 1; shelfY += shelfH + 1; shelfH = 0; }
    if (shelfY + h + 1 > SHEET) {
      // full: begun anew (what was laid out so far this frame is drawn first)
      flush();
      placed.clear();
      shelfX = shelfY = 1; shelfH = 0;
    }
    std::vector<u8> d((size_t)w * h);
    for (int y = 0; y < h; y++) { float s = 0; for (int x = 0; x < w; x++) { s += a[(size_t)y * (w + 2) + x]; d[(size_t)y * w + x] = (u8)std::lround(std::min(1.0f, std::fabs(s)) * 255); } }
    D3D11_BOX b{(UINT)shelfX, (UINT)shelfY, 0, (UINT)(shelfX + w), (UINT)(shelfY + h), 1};
    gpu.ctx->UpdateSubresource(letters.res, 0, &b, d.data(), w, 0);
    p.u0 = (float)shelfX / SHEET; p.v0 = (float)shelfY / SHEET; p.u1 = (float)(shelfX + w) / SHEET; p.v1 = (float)(shelfY + h) / SHEET;
    shelfX += w + 1;
    shelfH = std::max(shelfH, h);
  }
  return &(placed[key] = p);
}
float Ui::cap(Fnt f, float size) const { return fonts[f].cap / fonts[f].upem * size; }
float Ui::width(std::string_view s, Fnt f, float size, float spread) {
  const Font& F = fonts[f];
  float w = 0;
  u32 last = 0;
  for (size_t i = 0; i < s.size();) {
    u32 c = nextLetter(s, i);
    const Glyph* g = outline(f, c);
    if (!g) continue;
    if (last) { auto it = F.kern.find((u64)last << 32 | c); if (it != F.kern.end()) w += it->second; }
    w += g->adv;
    last = c;
  }
  size_t n = s.size();
  return w / F.upem * size + (n ? spread * size * (float)(n - 1) : 0);
}
float Ui::text(float x, float y, std::string_view s, Fnt f, float size, Ink c, Align a, float spread, float shadow) {
  if (s.empty() || c.a <= 0.003f) return a == LEFT_ || a == MID_ || a == RIGHT_ ? width(s, f, size, spread) : 0;
  float w = width(s, f, size, spread);
  if (a == MID_) x -= w / 2; else if (a == RIGHT_) x -= w;
  const Font& F = fonts[f];
  int px = std::max(5, (int)std::lround(size * U));
  float k = size * U / F.upem, X = x * U, Y = std::round(y * U);
  // (whoever runs the game: the tag before their name is red wherever it stands)
  const size_t gm = s.find("[GM]");
  const Ink red(1.0f, 0.165f, 0.165f, c.a), rich(1.0f, 0.86f, 0.12f, c.a);
  // (a VIP's name is gold, as a word of its own)
  std::vector<std::pair<size_t, size_t>> golds;
  auto part = [](char q) { return std::isalnum((unsigned char)q) || q == '_' || (unsigned char)q > 127; };
  auto same = [](char p, char q) { return std::tolower((unsigned char)p) == std::tolower((unsigned char)q); };
  auto next = [&](const std::string& n, size_t i) { return (size_t)(std::search(s.begin() + std::min(i, s.size()), s.end(), n.begin(), n.end(), same) - s.begin()); };
  for (auto& n : gold) for (size_t i = next(n, 0); i < s.size(); i = next(n, i + n.size())) if ((!i || !part(s[i - 1])) && (i + n.size() >= s.size() || !part(s[i + n.size()]))) golds.push_back({i, i + n.size()});
  for (int pass = shadow > 0 ? 0 : 1; pass < 2; pass++) {
    float at = X, off = pass ? 0 : std::max(1.0f, U * size * 0.05f);
    u32 last = 0;
    for (size_t i = 0; i < s.size();) {
      bool tag = gm != std::string_view::npos && i >= gm && i < gm + 4, his = false;
      for (auto& [from, to] : golds) his |= i >= from && i < to;
      u32 ch = nextLetter(s, i);
      const Glyph* g = outline(f, ch);
      if (!g) continue;
      if (last) { auto it = F.kern.find((u64)last << 32 | ch); if (it != F.kern.end()) at += it->second * k; }
      last = ch;
      float fx = std::floor(at);
      int sub = std::min(3, (int)((at - fx) * 4));
      const Placed* p = glyph(f, ch, px, sub);
      if (p && p->w) {
        Quad q{};
        q.rect = {fx + p->x + off * 0.3f, Y + p->y + off, (float)p->w, (float)p->h};
        q.uv = {p->u0, p->v0, p->u1, p->v1};
        Ink ink = !pass ? Ink(0, 0, 0, c.a * shadow) : tag ? red : his ? rich : c;
        q.c0 = q.c1 = v4(ink);
        q.shape = {0, 0, 0, 1};
        put(q);
      }
      at += g->adv * k + spread * size * U;
    }
  }
  return w;
}
float Ui::textIn(Box b, std::string_view s, Fnt f, float size, Ink c, Align a, float spread, float shadow) {
  float x = a == LEFT_ ? b.x : a == RIGHT_ ? b.x + b.w : b.x + b.w / 2;
  return text(x, b.y + (b.h + cap(f, size)) / 2, s, f, size, c, a, spread, shadow);
}
static float tagSize(float size) { return std::max(7.6f, size * 0.60f); }
float Ui::namedWidth(std::string_view name, std::string_view tag, Fnt f, float size, float spread) {
  return width(name, f, size, spread) + (tag.empty() ? 0 : size * 0.09f + width(tag, F_SAIRA_BOLD, tagSize(size)));
}
float Ui::named(float x, float y, std::string_view name, std::string_view tag, Fnt f, float size, Ink c, Ink t, Align a, float most, float spread, float shadow) {
  const float ts = tagSize(size), tw = tag.empty() ? 0 : size * 0.09f + width(tag, F_SAIRA_BOLD, ts);
  const std::string n = most > 0 ? cut(name, f, size, most - tw) : std::string(name);
  const float nw = width(n, f, size, spread), all = nw + tw;
  if (a == MID_) x -= all / 2; else if (a == RIGHT_) x -= all;
  text(x, y, n, f, size, c, LEFT_, spread, shadow);
  // (its head a little over the name's)
  if (!tag.empty()) text(x + all - tw + size * 0.09f, y - cap(f, size) * 1.14f + cap(F_SAIRA_BOLD, ts), tag, F_SAIRA_BOLD, ts, t, LEFT_, 0, shadow);
  return all;
}
std::string Ui::cut(std::string_view s, Fnt f, float size, float most) {
  if (width(s, f, size) <= most) return std::string(s);
  std::string o;
  for (size_t i = 0; i < s.size();) { size_t j = i; nextLetter(s, j); std::string t = o + std::string(s.substr(i, j - i)); if (width(t + "\xE2\x80\xA6", f, size) > most) break; o = t; i = j; }
  return o + "\xE2\x80\xA6";
}
std::vector<std::string> Ui::wrap(std::string_view s, Fnt f, float size, float most) {
  std::vector<std::string> o;
  std::string l;
  for (size_t i = 0; i <= s.size();) {
    size_t e = s.find(' ', i);
    if (e == std::string_view::npos) e = s.size();
    std::string w(s.substr(i, e - i)), t = l.empty() ? w : l + " " + w;
    if (!l.empty() && width(t, f, size) > most) { o.push_back(l); l = w; } else l = t;
    i = e + 1;
  }
  if (!l.empty()) o.push_back(l);
  return o;
}

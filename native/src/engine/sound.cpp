#include "sound.h"
#include "../base/files.h"
#include "../base/log.h"
#if defined(_WIN32)
#ifndef NOMINMAX
#define NOMINMAX
#endif
#include <windows.h>
#include <mmdeviceapi.h>
#include <audioclient.h>
#include <avrt.h>
#undef near
#undef far
#undef FAR
#undef NEAR
#define FAR
#define NEAR
#endif

Sound sound;
static constexpr float RATE = 48000;

// four bits a step (IMA): each block its first value and how large its steps are, then the steps
static void unpack(const u8* p, size_t n, u32 samples, std::vector<i16>& out) {
  static const int STEP[89] = {7, 8, 9, 10, 11, 12, 13, 14, 16, 17, 19, 21, 23, 25, 28, 31, 34, 37, 41, 45, 50, 55, 60, 66, 73, 80, 88, 97, 107, 118, 130, 143, 157, 173, 190, 209, 230, 253, 279, 307, 337, 371, 408, 449, 494, 544, 598, 658, 724, 796, 876, 963, 1060, 1166, 1282, 1411, 1552, 1707, 1878, 2066, 2272, 2499, 2749, 3024, 3327, 3660, 4026, 4428, 4871, 5358, 5894, 6484, 7132, 7845, 8630, 9493, 10442, 11487, 12635, 13899, 15289, 16818, 18500, 20350, 22385, 24623, 27086, 29794, 32767};
  static const int NEXT[8] = {-1, -1, -1, -1, 2, 4, 6, 8};
  out.resize(samples);
  constexpr int BLOCK = 512, BYTES = 4 + BLOCK / 2;
  for (u32 at = 0; at < samples; at += BLOCK) {
    if (n < 4) break;
    int v = (i16)(p[0] | p[1] << 8), k = std::min<int>(88, p[2]);
    out[at] = (i16)v;
    for (int i = 1; i < BLOCK && at + i < samples; i++) {
      size_t b = 4 + (size_t)(i - 1) / 2;
      if (b >= n) break;
      int q = (i - 1) & 1 ? p[b] >> 4 : p[b] & 15, s = STEP[k], d = s >> 3;
      if (q & 4) d += s;
      if (q & 2) d += s >> 1;
      if (q & 1) d += s >> 2;
      v = clampv(q & 8 ? v - d : v + d, -32768, 32767);
      k = clampv(k + NEXT[q & 7], 0, 88);
      out[at + i] = (i16)v;
    }
    size_t step = std::min<size_t>(n, BYTES);
    p += step; n -= step;
  }
}

// ---------------------------------------------------------------- made here, not recorded: a defibrillator that charges, and one that goes off
static std::vector<i16> charging(float rate, float secs) {
  std::vector<i16> d((size_t)(rate * secs));
  float a = 0, b = 0, hum = 0;
  for (size_t i = 0; i < d.size(); i++) {
    const float t = i / rate, u = std::min(1.0f, t / 3.0f), f = 420 + 2300 * std::pow(u, 1.35f);
    a = std::fmod(a + f / rate, 1.0f); b = std::fmod(b + f * 1.503f / rate, 1.0f); hum = std::fmod(hum + 100 / rate, 1.0f);
    float s = std::sin(TAU * a) * 0.55f + std::sin(TAU * a * 2) * 0.16f * (1 - u) + std::sin(TAU * b) * 0.18f * u;
    s *= (0.16f + 0.40f * u) * (0.86f + 0.14f * std::sin(TAU * hum));
    s += (hum < 0.5f ? 1 : -1) * 0.030f * (0.4f + u) + std::sin(TAU * hum * 1) * 0.05f;
    // (full: three short tones)
    const float r = t - 2.62f;
    if (r > 0 && r < 0.36f && std::fmod(r, 0.12f) < 0.07f) s += std::sin(TAU * 1760 * t) * 0.34f;
    s *= std::min(1.0f, t / 0.05f) * std::min(1.0f, (secs - t) / 0.06f);
    d[i] = (i16)(clampv(s, -1.0f, 1.0f) * 30000);
  }
  return d;
}
static std::vector<i16> shocking(float rate, float secs) {
  std::vector<i16> d((size_t)(rate * secs));
  Rng r{4242};
  float low = 0, gate = 0, th = 0;
  for (size_t i = 0; i < d.size(); i++) {
    const float t = i / rate, n = r.f() * 2 - 1;
    low += (n - low) * 0.35f;
    if (i % 90 == 0) gate = r.f() < 0.25f + 0.6f * std::exp(-t * 14) ? 1.0f : 0.0f;
    th += (42 + 70 * std::exp(-t * 22)) / rate;
    float s = n * 0.95f * std::exp(-t * 95);                                                      // the crack
    s += (n - low) * 0.60f * gate * std::exp(-t * 13);                                            // what sputters after it
    s += (std::fmod(t * 120, 1.0f) < 0.5f ? 1 : -1) * 0.22f * std::exp(-t * 17) * (0.5f + gate);   // the mains in it
    s += std::sin(TAU * th) * 0.95f * std::exp(-t * 10) * std::min(1.0f, t / 0.004f);              // and the man off the ground
    s = std::tanh(s * 1.5f) * std::min(1.0f, (secs - t) / 0.08f);
    d[i] = (i16)(clampv(s, -1.0f, 1.0f) * 31000);
  }
  return d;
}

static std::vector<i16> burning(float rate, float secs) {
  std::vector<i16> d((size_t)(rate * secs));
  Rng r{911};
  float low = 0, mid = 0, slow = 0, to = 0;
  for (size_t i = 0; i < d.size(); i++) {
    const float t = i / rate, n = r.f() * 2 - 1;
    if (i % 1600 == 0) to = r.f() * 2 - 1;
    slow += (to - slow) * 0.0004f;
    low += (n - low) * 0.05f; mid += (n - mid) * 0.38f;
    // (a roar under a hiss, neither of them quite even; the pop it is lit with)
    float s = low * 1.5f * (1 + 0.25f * slow) + (mid - low) * 0.34f * (1 - 0.2f * slow) + std::sin(TAU * 94 * t) * 0.03f;
    s += n * 0.5f * std::exp(-t * 60) + std::sin(TAU * 70 * t) * 0.6f * std::exp(-t * 26);
    s = std::tanh(s * 0.9f) * std::min(1.0f, t / 0.006f) * std::min(1.0f, (secs - t) / 0.3f);
    d[i] = (i16)(clampv(s, -1.0f, 1.0f) * 26000);
  }
  return d;
}

// a firing device: its lever comes in on its stop, what it works on strikes, and it springs back
static std::vector<i16> clacking(float rate, float secs) {
  std::vector<i16> d((size_t)(rate * secs));
  Rng r{77};
  float low = 0;
  for (size_t i = 0; i < d.size(); i++) {
    const float t = i / rate, n = r.f() * 2 - 1;
    low += (n - low) * 0.30f;
    float s = 0;
    // (when, how loud, how high its metal rings, how much body there is to it)
    static const float HIT[4][4] = {{0.004f, 0.55f, 1.12f, 0.25f}, {0.052f, 1.0f, 0.86f, 0.9f}, {0.066f, 0.35f, 1.3f, 0.1f}, {0.250f, 0.42f, 1.05f, 0.35f}};
    for (auto& h : HIT) {
      const float q = t - h[0];
      if (q < 0) continue;
      float m = 0;
      static const float RING[5][3] = {{1430, 0.34f, 85}, {2310, 0.42f, 120}, {3470, 0.36f, 150}, {5180, 0.26f, 210}, {7640, 0.16f, 280}};
      for (auto& k : RING) m += std::sin(TAU * k[0] * h[2] * q) * k[1] * std::exp(-q * k[2]);
      m += (n - low) * 0.75f * std::exp(-q * 700) + low * 0.9f * std::exp(-q * 190) + std::sin(TAU * 235 * q) * h[3] * std::exp(-q * 62);
      s += m * h[1];
    }
    s += (n - low) * 0.035f * (t > 0.10f && t < 0.25f ? std::sin(PI * (t - 0.10f) / 0.15f) : 0);   // (its spring)
    d[i] = (i16)(clampv(std::tanh(s * 1.15f), -1.0f, 1.0f) * 29000);
  }
  return d;
}
// a heavy thing in canvas comes down on something, and stays there
static std::vector<i16> patting(float rate, float secs) {
  std::vector<i16> d((size_t)(rate * secs));
  Rng r{41};
  float low = 0, mid = 0, gate = 0;
  for (size_t i = 0; i < d.size(); i++) {
    const float t = i / rate, n = r.f() * 2 - 1;
    low += (n - low) * 0.055f; mid += (n - mid) * 0.32f;
    if (i % 260 == 0) gate = 0.3f + 0.7f * r.f();
    float s = low * 5.0f * std::exp(-t * 34) + std::sin(TAU * (92 + 60 * std::exp(-t * 60)) * t) * 0.85f * std::exp(-t * 26);
    s += mid * 0.55f * std::exp(-t * 95) + (mid - low) * 0.20f * gate * std::exp(-t * 15) * std::min(1.0f, t / 0.02f);
    s = std::tanh(s * 1.1f) * std::min(1.0f, (secs - t) / 0.05f);
    d[i] = (i16)(clampv(s, -1.0f, 1.0f) * 28000);
  }
  return d;
}

// a flare: struck like a match (lit), then it hisses, spits and flutters, for as long as it is asked to
static std::vector<i16> flaring(float rate, float secs, bool lit) {
  std::vector<i16> d((size_t)(rate * secs));
  Rng r{lit ? 1931u : 1932u};
  float low = 0, mid = 0, high = 0, slow = 0, to = 0, spit = 0, fl = 0;
  for (size_t i = 0; i < d.size(); i++) {
    const float t = i / rate, n = r.f() * 2 - 1;
    if (i % 900 == 0) to = r.f() * 2 - 1;
    slow += (to - slow) * 0.0011f;
    if (r.f() < 11.0f / rate) spit = 0.5f + 0.7f * r.f();
    spit *= 1 - 260.0f / rate;
    low += (n - low) * 0.045f; mid += (n - mid) * 0.22f; high += (n - high) * 0.62f;
    fl += (31 + 9 * slow) / rate;
    const float flutter = 0.78f + 0.22f * std::sin(TAU * fl) * (0.6f + 0.4f * slow), on = lit ? smooth(0.045f, 0.12f, t) : 1.0f;
    float s = ((n - high) * 0.42f + (high - mid) * 0.30f * flutter + low * 1.7f * flutter * (1 + 0.4f * slow)) * on + (n - mid) * spit * 0.75f * on;
    if (lit) {
      // (drawn over what strikes it; then the first of it, loud)
      s += (high - mid) * 1.5f * smooth(0.0f, 0.01f, t) * smooth(0.062f, 0.045f, t) * (0.6f + 0.4f * std::sin(TAU * 210 * t));
      s += (n * 0.8f + low * 3.2f) * smooth(0.055f, 0.075f, t) * std::exp(-std::max(0.0f, t - 0.075f) * 7.5f);
    }
    s = std::tanh(s * 0.85f) * std::min(1.0f, t / 0.004f) * std::min(1.0f, (secs - t) / 0.3f);
    d[i] = (i16)(clampv(s, -1.0f, 1.0f) * 27000);
  }
  return d;
}

// what a torch does to metal: it spits and crackles
static std::vector<i16> welding(float rate, float secs) {
  std::vector<i16> d((size_t)(rate * secs));
  Rng r{5077};
  float low = 0, high = 0, spit = 0, buzz = 0, gate = 1, to = 1;
  for (size_t i = 0; i < d.size(); i++) {
    const float t = i / rate, n = r.f() * 2 - 1;
    if (i % 300 == 0) to = r.f() < 0.16f ? 0.15f : 0.6f + 0.6f * r.f();
    gate += (to - gate) * 0.012f;
    if (r.f() < 75.0f / rate) spit = 0.3f + 1.0f * r.f() * r.f();
    spit *= 1 - 900.0f / rate;
    low += (n - low) * 0.10f; high += (n - high) * 0.50f;
    buzz = std::fmod(t * 100, 1.0f) * 2 - 1;
    float s = ((n - high) * 0.30f + (high - low) * 0.42f) * gate + n * spit * 1.1f + buzz * 0.10f * gate + low * 0.5f;
    s = std::tanh(s * 1.05f) * std::min(1.0f, t / 0.02f) * std::min(1.0f, (secs - t) / 0.25f);
    d[i] = (i16)(clampv(s, -1.0f, 1.0f) * 26000);
  }
  return d;
}

bool Sound::open(const Pack& assets) {
  Reader r = assets.get("sounds.bin").reader();
  if (r.get<u32>() != 0x4e53474f) { logf("sound: none"); return false; }
  u32 n = r.get<u32>();
  clips.reserve(n + 12);
  for (u32 k = 0; k < n && !r.bad; k++) {
    std::string name = r.str();
    Clip c;
    c.rate = (float)r.get<u32>(); c.gain = r.get<float>();
    u32 samples = r.get<u32>();
    r.list(c.takes);
    u32 bytes = r.get<u32>();
    const u8* d = r.take(bytes);
    if (!d) break;
    unpack(d, bytes, samples, c.d);
    if (c.takes.empty()) c.takes.push_back({0, samples});
    find[name] = (int)clips.size();
    clips.push_back(std::move(c));
  }
  auto made = [&](const char* name, std::vector<i16> d) { Clip c; c.rate = 32000; c.gain = 1; c.takes.push_back({0, (u32)d.size()}); c.d = std::move(d); find[name] = (int)clips.size(); clips.push_back(std::move(c)); };
  made("zap_charge", charging(32000, 3.3f)); made("zap_shock", shocking(32000, 0.75f)); made("torch_burn", burning(32000, 4.0f));
  made("clacker", clacking(32000, 0.42f)); made("c4_set", patting(32000, 0.40f));
  made("flare_lit", flaring(32000, 1.45f, true)); made("flare_burn", flaring(32000, 4.0f, false)); made("weld_burn", welding(32000, 3.0f));
  static const int LONG[8] = {1423, 1777, 2137, 2531, 2963, 3407, 3907, 4481};
  for (int i = 0; i < 8; i++) lines[i].b.assign((size_t)LONG[i], 0.0f);
  early.assign(8192, 0.0f);
  on = true;
  crew = std::thread([this] { run(); });
  return true;
}
void Sound::close() { on = false; if (crew.joinable()) crew.join(); }
float Sound::seconds(std::string_view name, int take) const {
  auto it = find.find(std::string(name));
  if (it == find.end()) return 0;
  const Clip& c = clips[it->second];
  return c.takes[clampv(take, 0, (int)c.takes.size() - 1)].n / c.rate;
}
void Sound::ear(vec3 at, vec3 right, vec3 fwd) { std::lock_guard<std::mutex> l(m); earAt = at; earRight = right; earFwd = fwd; }
u32 Sound::start(std::string_view name, const Say_& s, vec3 p, bool world) {
  auto it = find.find(std::string(name));
  if (it == find.end() || s.vol <= 0.002f) return 0;
  std::lock_guard<std::mutex> l(m);
  Clip& c = clips[it->second];
  if (world && !s.loop && dist(p, earAt) > s.far) return 0;
  // (a free one; else the one that matters least)
  Voice* v = nullptr;
  float least = 1e9f;
  for (auto& q : voices) {
    if (!q.c) { v = &q; break; }
    float w = (q.s.loop ? 100 : 0) + (q.s.bus != BUS_FX ? 50 : 0) + std::max(q.gl, q.gr) * 10 - (float)(q.begun ? (q.pos - q.from) / std::max(1.0, q.end - q.from) : 0);
    if (w < least) least = w, v = &q;
  }
  if (!v) return 0;
  int t = s.take;
  if (t < 0) { int nt = (int)c.takes.size(); t = nt > 1 ? rng.i(0, nt - 1) : 0; if (nt > 2 && t == c.last) t = (t + 1) % nt; c.last = t; }
  t = clampv(t, 0, (int)c.takes.size() - 1);
  *v = Voice();
  v->id = ids++; if (!ids) ids = 1;
  v->c = &c; v->s = s; v->p = p; v->world = world; v->wait = s.delay; v->order = order++;
  v->from = v->pos = c.takes[t].from; v->end = v->from + c.takes[t].n;
  return v->id;
}
u32 Sound::at(std::string_view n, vec3 p, const Say_& s) { return start(n, s, p, true); }
u32 Sound::here(std::string_view n, const Say_& s) { return start(n, s, {}, false); }
void Sound::move(u32 id, vec3 p) { if (!id) return; std::lock_guard<std::mutex> l(m); for (auto& v : voices) if (v.c && v.id == id) v.p = p; }
void Sound::level(u32 id, float vol_, float rate) { if (!id) return; std::lock_guard<std::mutex> l(m); for (auto& v : voices) if (v.c && v.id == id) { v.s.vol = vol_; v.s.rate = rate; } }
void Sound::stop(u32 id, float f) { if (!id) return; std::lock_guard<std::mutex> l(m); for (auto& v : voices) if (v.c && v.id == id) { v.ending = true; v.fadeBy = 1 / std::max(0.005f, f); } }
void Sound::quiet(float f) { std::lock_guard<std::mutex> l(m); for (auto& v : voices) if (v.c && v.s.bus != BUS_MUSIC && v.s.bus != BUS_SCREEN) { v.ending = true; v.fadeBy = 1 / std::max(0.005f, f); } }

void Sound::aim(Voice& v, float& l, float& r, float& lp, float& wet, float& itd) const {
  float g = v.s.vol * v.c->gain * vol[v.s.bus];
  if (v.s.bus != BUS_SCREEN && v.s.bus != BUS_MUSIC) g *= 1 - 0.75f * duck;
  if (!v.world) { l = g * std::min(1.0f, 1 - v.s.pan); r = g * std::min(1.0f, 1 + v.s.pan); lp = 1 - v.s.dull * 0.9f; wet = v.s.echo * 0.25f; itd = 0; return; }
  vec3 d = v.p - earAt;
  float len = length(d), k = v.s.near / std::max(v.s.near, len);
  // (half as loud at twice as far, and nothing at all at the end of its reach)
  float out = 1 - smooth(v.s.far * 0.6f, v.s.far, len);
  g *= std::pow(k, 0.92f) * out * (1 - 0.45f * v.s.dull);
  float side = len > 0.05f ? dot(d, earRight) / len : 0, ahead = len > 0.05f ? dot(d, earFwd) / len : 1;
  side *= sat(len / 1.2f);
  float a = (side + 1) * PI / 4;
  l = g * std::cos(a) * 1.25f; r = g * std::sin(a) * 1.25f;
  // the far ear hears less of what is high; so does one with the sound behind it, or a wall between, or a long way of air
  lp = (1 - 0.86f * v.s.dull) * (1 - 0.72f * sat(len / 170)) * (ahead < 0 ? 1 + ahead * 0.28f : 1);
  lp = std::max(0.03f, lp);
  wet = v.s.echo * (0.16f + 0.55f * sat(len / 45));
  itd = side * 26;  // (samples between the ears)
}
void Sound::mix(float* out, int frames) {
  std::fill(out, out + frames * 2, 0.0f);
  if (bufW.size() < (size_t)frames) bufW.resize((size_t)frames);
  std::fill(bufW.begin(), bufW.begin() + frames, 0.0f);
  std::lock_guard<std::mutex> lk(m);
  const float dt = frames / RATE;
  for (auto& v : voices) {
    if (!v.c) continue;
    int i0 = 0;
    if (v.wait > 0) { int w = (int)(v.wait * RATE); if (w >= frames) { v.wait -= dt; continue; } i0 = w; v.wait = 0; }
    float l, r, lp, wet, itd;
    aim(v, l, r, lp, wet, itd);
    if (!v.begun) { v.begun = true; v.gl = l; v.gr = r; v.lp = lp; v.wet = wet; v.itd = itd; }
    float f0 = v.fade;
    if (v.ending) v.fade = std::max(0.0f, v.fade - dt * v.fadeBy);
    float n = (float)(frames - i0), dgl = (l - v.gl) / n, dgr = (r - v.gr) / n, dlp = (lp - v.lp) / n, dw = (wet - v.wet) / n, dfade = (v.fade - f0) / n, di = (itd - v.itd) / n;
    double step = v.c->rate / RATE * v.s.rate;
    const i16* d = v.c->d.data();
    size_t last = v.c->d.size() - 1;
    bool done = false;
    for (int i = i0; i < frames; i++) {
      if (v.pos >= v.end - 1) { if (v.s.loop) v.pos -= v.end - v.from - 1; else { done = true; break; } }
      size_t k = (size_t)v.pos;
      float t = (float)(v.pos - k), a = d[k > v.from ? k - 1 : k], b = d[k], c = d[std::min(last, k + 1)], e = d[std::min(last, k + 2)];
      // (through four points, not two: what is played slower or faster keeps its brightness)
      float c1 = 0.5f * (c - a), c2 = a - 2.5f * b + 2 * c - 0.5f * e, c3 = 0.5f * (e - a) + 1.5f * (b - c), s = (((c3 * t + c2) * t + c1) * t + b) * (1 / 32768.0f);
      v.gl += dgl; v.gr += dgr; v.lp += dlp; v.wet += dw; f0 += dfade; v.itd += di;
      float q = v.lp * v.lp;
      v.z1 += (s - v.z1) * (q < 0.98f ? q : 1); v.z2 += (v.z1 - v.z2) * (q < 0.98f ? q : 1);
      s = v.z2 * f0;
      v.line[v.lat & 63] = s;
      float dl = std::max(0.0f, v.itd), dr = std::max(0.0f, -v.itd);
      int il = (int)dl, ir = (int)dr;
      float sl = mixf(v.line[(v.lat - il) & 63], v.line[(v.lat - il - 1) & 63], dl - il), sr = mixf(v.line[(v.lat - ir) & 63], v.line[(v.lat - ir - 1) & 63], dr - ir);
      v.lat++;
      out[i * 2] += sl * v.gl; out[i * 2 + 1] += sr * v.gr;
      bufW[i] += s * (v.gl + v.gr) * 0.5f * v.wet;
      v.pos += step;
    }
    if (done || (v.ending && v.fade <= 0)) v = Voice();
  }
  // ---- the echo of the place: outside a few late slaps and a thin tail, inside a dense short one
  roomNow += (room - roomNow) * std::min(1.0f, dt * 3);
  float fb = mixf(0.80f, 0.66f, roomNow), damp = mixf(0.22f, 0.36f, roomNow), wetOut = mixf(0.20f, 0.42f, roomNow), e0 = mixf(0.34f, 0.5f, roomNow);
  static const int SLAP_IN[4] = {331, 617, 907, 1399}, SLAP_OUT[4] = {2371, 3853, 5309, 7411};
  for (int i = 0; i < frames; i++) {
    float x = bufW[i];
    early[earlyAt] = x;
    float el = 0, er = 0;
    for (int k = 0; k < 4; k++) { int dk = roomNow > 0.5f ? SLAP_IN[k] : SLAP_OUT[k]; float s = early[(earlyAt - dk) & 8191] * (0.62f - 0.11f * k); if (k & 1) er += s; else el += s; }
    earlyAt = (earlyAt + 1) & 8191;
    float o[8], sum = 0;
    for (int k = 0; k < 8; k++) { o[k] = lines[k].b[lines[k].at]; lines[k].lp += (o[k] - lines[k].lp) * (1 - damp); o[k] = lines[k].lp; sum += o[k]; }
    sum *= 0.25f;
    for (int k = 0; k < 8; k++) { lines[k].b[lines[k].at] = x * 0.42f + (o[k] - sum) * fb; if (++lines[k].at >= (int)lines[k].b.size()) lines[k].at = 0; }
    float tl = o[0] + o[2] - o[4] + o[6], tr = o[1] + o[3] - o[5] + o[7];
    float L = out[i * 2] + el * e0 + tl * wetOut, R = out[i * 2 + 1] + er * e0 + tr * wetOut;
    // (after a blast near by: as if through water, for a moment)
    if (duck > 0.01f) { float k = 1 - 0.93f * duck; deafL += (L - deafL) * k; deafR += (R - deafR) * k; L = deafL; R = deafR; } else deafL = L, deafR = R;
    float g = all * (front ? 1 : 0);
    L *= g; R *= g;
    // never past what a speaker can: turned down at once, up again slowly
    float pk = std::max(std::fabs(L), std::fabs(R)) * limit;
    if (pk > 0.95f) limit *= 0.95f / pk; else limit = std::min(1.0f, limit + 1.0f / (RATE * 0.35f));
    out[i * 2] = L * limit; out[i * 2 + 1] = R * limit;
  }
}

#if defined(_WIN32)
void Sound::run() {
  CoInitializeEx(nullptr, COINIT_MULTITHREADED);
  DWORD task = 0;
  HANDLE pro = AvSetMmThreadCharacteristicsW(L"Pro Audio", &task);
  const CLSID enumClass = {0xBCDE0395, 0xE52F, 0x467C, {0x8E, 0x3D, 0xC4, 0x57, 0x92, 0x91, 0x69, 0x2E}};
  const IID enumId = {0xA95664D2, 0x9614, 0x4F35, {0xA7, 0x46, 0xDE, 0x8D, 0xB6, 0x36, 0x17, 0xE6}};
  const IID clientId = {0x1CB9AD4C, 0xDBFA, 0x4C32, {0xB1, 0x78, 0xC2, 0xF5, 0x68, 0xA7, 0x03, 0xB2}};
  const IID renderId = {0xF294ACFC, 0x3146, 0x4483, {0xA7, 0xBF, 0xAD, 0xDC, 0xA7, 0xC2, 0x60, 0xE2}};
  bool told = false;
  while (on) {
    IMMDeviceEnumerator* all_ = nullptr;
    IMMDevice* dev = nullptr;
    IAudioClient* cl = nullptr;
    IAudioRenderClient* rc = nullptr;
    HANDLE ev = CreateEventW(nullptr, FALSE, FALSE, nullptr);
    HRESULT hr = CoCreateInstance(enumClass, nullptr, CLSCTX_ALL, enumId, (void**)&all_);
    if (SUCCEEDED(hr)) hr = all_->GetDefaultAudioEndpoint(eRender, eConsole, &dev);
    if (SUCCEEDED(hr)) hr = dev->Activate(clientId, CLSCTX_ALL, nullptr, (void**)&cl);
    WAVEFORMATEX f{};
    f.wFormatTag = 3 /* floats */; f.nChannels = 2; f.nSamplesPerSec = (DWORD)RATE; f.wBitsPerSample = 32; f.nBlockAlign = 8; f.nAvgBytesPerSec = (DWORD)RATE * 8;
    if (SUCCEEDED(hr)) hr = cl->Initialize(AUDCLNT_SHAREMODE_SHARED, AUDCLNT_STREAMFLAGS_EVENTCALLBACK | 0x80000000 /* let Windows turn it into what the device wants */ | 0x08000000, 200000, 0, &f, nullptr);
    if (SUCCEEDED(hr)) hr = cl->SetEventHandle(ev);
    if (SUCCEEDED(hr)) hr = cl->GetService(renderId, (void**)&rc);
    UINT32 room_ = 0;
    if (SUCCEEDED(hr)) hr = cl->GetBufferSize(&room_);
    if (SUCCEEDED(hr)) hr = cl->Start();
    if (FAILED(hr)) { if (!told) logf("sound: no device (%08lx)", (unsigned long)hr), told = true; }
    else if (!told) logf("sound: %u frames of buffer, %zu recordings", room_, clips.size()), told = true;
    while (on && SUCCEEDED(hr)) {
      if (WaitForSingleObject(ev, 1000) != WAIT_OBJECT_0) { UINT32 q; hr = cl->GetCurrentPadding(&q); continue; }
      UINT32 full = 0;
      hr = cl->GetCurrentPadding(&full);
      if (FAILED(hr)) break;
      UINT32 n = room_ - full;
      if (!n) continue;
      BYTE* p = nullptr;
      hr = rc->GetBuffer(n, &p);
      if (FAILED(hr)) break;
      mix((float*)p, (int)n);
      hr = rc->ReleaseBuffer(n, 0);
    }
    if (cl) cl->Stop();
    if (rc) rc->Release();
    if (cl) cl->Release();
    if (dev) dev->Release();
    if (all_) all_->Release();
    CloseHandle(ev);
    // (unplugged, another one chosen: tried again. Without any, what is played is let go by as time does)
    std::vector<float> none(48000 / 10 * 2);
    for (int i = 0; i < 10 && on; i++) { Sleep(100); mix(none.data(), 4800); }
  }
  if (pro) AvRevertMmThreadCharacteristics(pro);
  CoUninitialize();
}
#else
void Sound::run() {}
#endif

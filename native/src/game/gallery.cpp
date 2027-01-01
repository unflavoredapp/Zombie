#include "gallery.h"
#include "garage.h"
#include "stage.h"
#include "../engine/ui.h"

Gallery gallery;
static mat4 flipped(const mat4& proj) { mat4 f; f.m[10] = -1; f.m[14] = 1; return f * proj; }  // (near is one, far is nothing: as the world's own depth)

void Gallery::put(const Held& h, int parts, int paint) {
  Thing t;
  t.bank = h.bank; t.light = vec3(0.30f, 0.32f, 0.35f); t.way = {0, 0.5f, 0}; t.sun = 1; t.open = 1; t.paint = paint; t.radius = 9;
  mat4 one;
  t.bones = t.was = models.bone(&one, 1);
  for (int k : h.id == guns.claymore && !armory.stood.empty() ? armory.stood : h.whole) { t.mesh = k; models.add(t); }
  for (auto& f : h.fits) {
    if (f.slot > 3 || ((parts >> (f.slot * 2)) & 3) != f.k) continue;
    mat4 g = f.part < 0 ? one : translation(h.parts[f.part].base);
    t.bones = t.was = models.bone(&g, 1);
    for (auto& q : f.pieces) if (q.kind == 0) { t.mesh = q.mesh; models.add(t); }
  }
}
const Tex* Gallery::weapon(int item, int parts, int paint) {
  u64 key = (u64)item << 32 | (u64)(parts & 0xffff) << 8 | (u64)(paint & 255);
  auto it = shots.find(key);
  if (it != shots.end()) { it->second.used = time; return it->second.tex ? &it->second.tex : nullptr; }
  const Held* h = armory.held(item);
  if (!h || h->kind == HK_FISTS || made >= 2 || ui.dry) return nullptr;
  made++;
  Shot& s = shots[key];
  s.used = time;
  models.begin();
  // (C4: a pack, tipped up to be looked at, and before it the device that sets it off)
  if (item == guns.c4 && armory.gear) {
    Thing t;
    t.bank = 3; t.light = vec3(0.34f, 0.36f, 0.39f); t.way = {0, 0.5f, 0}; t.sun = 1; t.open = 1; t.radius = 9;
    const mat4 a = trs({-0.040f, 0.004f, 0}, eulerYXZ(0.86f, 0.20f, 0.10f)), b = trs({0.112f, -0.040f, 0.16f}, eulerYXZ(0.10f, -0.42f, -0.34f), vec3(1.35f));
    std::vector<Gear::Part> l{{armory.gear.pack[0], a}, {armory.gear.lamp, a}};
    armory.gear.device(l, b, 0, 0);
    for (auto& e : l) { t.bones = t.was = models.bone(&e.at, 1); t.mesh = e.mesh; models.add(t); }
    const float hh = 0.118f, hw = hh * GW / GH;
    const vec3 eye{0.012f, 0.0f, 3};
    models.portrait(s.tex, GW, GH, flipped(orthographic(-hw, hw, -hh, hh, 0.5f, 8)) * lookAt(eye, {0.012f, 0, 0}, {0, 1, 0}), eye, normalize(vec3(-0.55f, 0.85f, 0.65f)), vec3(2.5f, 2.4f, 2.25f));
    return &s.tex;
  }
  // (a blowtorch: leaning, as it is held, its label to us)
  if (item == guns.torch && armory.gear) {
    Thing t;
    t.bank = 3; t.light = vec3(0.34f, 0.36f, 0.39f); t.way = {0, 0.5f, 0}; t.sun = 1; t.open = 1; t.radius = 9;
    const mat4 a = trs({0, 0, 0}, axisAngle({0, 0, 1}, 1.22f) * axisAngle({0, 1, 0}, 0.75f)) * translation({0, 0.022f, 0});
    t.bones = t.was = models.bone(&a, 1);
    t.mesh = armory.gear.torch; models.add(t);
    const float hh = 0.078f, hw = hh * GW / GH;
    const vec3 eye{0, 0, 3};
    models.portrait(s.tex, GW, GH, flipped(orthographic(-hw, hw, -hh, hh, 0.5f, 8)) * lookAt(eye, {0, 0, 0}, {0, 1, 0}), eye, normalize(vec3(-0.55f, 0.85f, 0.65f)), vec3(2.5f, 2.4f, 2.25f));
    return &s.tex;
  }
  // (a flare: aslant, burning)
  if (item == guns.insert && armory.gear) {
    Thing t;
    t.bank = 3; t.light = vec3(0.34f, 0.36f, 0.39f); t.way = {0, 0.5f, 0}; t.sun = 1; t.open = 1; t.radius = 9;
    const mat4 a = trs({0, 0, 0}, eulerYXZ(0.0f, 0.30f, 0.42f));
    t.bones = t.was = models.bone(&a, 1);
    t.mesh = armory.gear.flarecap; models.add(t); t.mesh = armory.gear.flare; t.tint = FLARE_TUBE[0]; models.add(t);
    t.mesh = armory.gear.ember; t.tint = mix(FLARE_LIGHT[0], vec3(1.0f), 0.35f); t.shine = 5; models.add(t);
    const float hh = 0.056f, hw = hh * GW / GH;
    const vec3 eye{0.002f, 0.002f, 3};
    models.portrait(s.tex, GW, GH, flipped(orthographic(-hw, hw, -hh, hh, 0.5f, 8)) * lookAt(eye, {0.002f, 0.002f, 0}, {0, 1, 0}), eye, normalize(vec3(-0.55f, 0.85f, 0.65f)), vec3(2.5f, 2.4f, 2.25f));
    return &s.tex;
  }
  put(*h, parts, paint);
  Box3 b = h->box;
  if (b.lo.x > b.hi.x) b.lo = vec3(-0.2f), b.hi = vec3(0.2f);
  vec3 mid = (b.lo + b.hi) * 0.5f, ext = b.hi - b.lo;
  // (seen from its left, a little from over it and from ahead)
  // (what is put down: from in front of it)
  bool sets = guns.sets(item);
  if (sets) { for (int k : armory.stood) if (item == guns.claymore) b.add(models.banks[0].list[k].box); mid = (b.lo + b.hi) * 0.5f; ext = b.hi - b.lo; ext = {ext.z, ext.y * 1.12f, ext.x}; }
  quat q = sets ? eulerYXZ(-0.22f, PI + 0.55f, 0) : eulerYXZ(-0.10f, -PI / 2 - 0.22f, 0);
  if (item == guns.spy) q = eulerYXZ(-0.62f, -PI / 2 - 0.62f, 0);   // (from higher up: that it has two barrels)
  vec3 way = rotate(q, {0, 0, 1}), eye = mid + way * 4;
  float hw = std::max(0.08f, (ext.z * 0.98f + ext.x * 0.22f) * 0.54f), hh = std::max(ext.y * 0.56f + 0.02f, hw * GH / GW);
  if (item == guns.spy) hh = std::max(0.100f, 0.145f * GH / GW);
  hw = hh * GW / GH;
  mat4 view = lookAt(eye, mid, {0, 1, 0});
  models.portrait(s.tex, GW, GH, flipped(orthographic(-hw, hw, -hh, hh, 0.5f, 8)) * view, eye, normalize(vec3(-0.75f, 0.85f, -0.25f)), vec3(2.6f, 2.5f, 2.35f));
  if (shots.size() > 150) { auto old = shots.begin(); for (auto i = shots.begin(); i != shots.end(); ++i) if (i->second.used < old->second.used) old = i; old->second.tex.free(); shots.erase(old); }
  return &s.tex;
}
const Tex* Gallery::craft(CraftKind k, int paint) {
  const u64 key = 2ull << 60 | (u64)k << 8 | (u64)(paint & 1);
  auto it = shots.find(key);
  if (it != shots.end()) { it->second.used = time; return it->second.tex ? &it->second.tex : nullptr; }
  if (made >= 2 || ui.dry) return nullptr;
  made++;
  Shot& s = shots[key];
  s.used = time;
  models.begin();
  const Box3 b = garage.shown(k, paint);
  if (b.lo.x > b.hi.x) return nullptr;
  const vec3 mid = (b.lo + b.hi) * 0.5f, ext = b.hi - b.lo;
  const quat q = eulerYXZ(k == CK_JET ? -0.30f : -0.14f, -PI / 2 - (k == CK_JET ? 0.50f : 0.38f), 0);
  const float a = k == CK_JET ? 0.50f : 0.38f, w = ext.z * std::cos(a) + ext.x * std::sin(a), h = ext.y + (ext.z * std::sin(a) + ext.x * std::cos(a)) * 0.14f;
  const vec3 eye = mid + rotate(q, {0, 0, 1}) * 30;
  float hw = w * 0.50f, hh = std::max(h * 0.50f, hw * GH / GW);
  hw = hh * GW / GH;
  models.portrait(s.tex, GW, GH, flipped(orthographic(-hw, hw, -hh, hh, 5, 60)) * lookAt(eye, mid, {0, 1, 0}), eye, normalize(vec3(-0.75f, 0.85f, -0.25f)), vec3(3.2f, 3.05f, 2.8f));
  return &s.tex;
}
const Tex* Gallery::part(int slot, int k) {
  u64 key = 1ull << 60 | (u64)slot << 8 | (u64)k;
  auto it = shots.find(key);
  if (it != shots.end()) { it->second.used = time; return it->second.tex ? &it->second.tex : nullptr; }
  const Shown* w = nullptr;
  for (auto& s : armory.shown) if (s.slot == slot && s.k == k) w = &s;
  if (!w || made >= 2 || ui.dry) return nullptr;
  made++;
  Shot& s = shots[key];
  s.used = time;
  models.begin();
  Thing t;
  t.bank = 0; t.light = vec3(0.34f, 0.36f, 0.39f); t.way = {0, 0.5f, 0}; t.sun = 1; t.open = 1; t.radius = 9;
  mat4 one;
  t.bones = t.was = models.bone(&one, 1);
  Box3 b;
  for (auto& q : w->pieces) if (q.kind == 0) { t.mesh = q.mesh; models.add(t); b.add(models.banks[0].list[q.mesh].box); }
  if (b.lo.x > b.hi.x) b.lo = vec3(-0.05f), b.hi = vec3(0.05f);
  vec3 mid = (b.lo + b.hi) * 0.5f, ext = b.hi - b.lo;
  quat q = eulerYXZ(-0.28f, -PI / 2 - 0.62f, 0);
  vec3 eye = mid + rotate(q, {0, 0, 1}) * 2;
  float hw = std::max(0.02f, (ext.z * 0.82f + ext.x * 0.58f) * 0.60f), hh = std::max(ext.y * 0.62f + (ext.z + ext.x) * 0.12f, hw * GH / GW);
  hw = hh * GW / GH;
  models.portrait(s.tex, GW, GH, flipped(orthographic(-hw, hw, -hh, hh, 0.2f, 5)) * lookAt(eye, mid, {0, 1, 0}), eye, normalize(vec3(-0.75f, 0.85f, -0.25f)), vec3(2.8f, 2.7f, 2.5f));
  return &s.tex;
}
void Gallery::figure(Figure& f, int w, int h, float dt, int look, int item, int parts, int paint, float zoom, float lift) {
  BodyIn in = f.man.in;
  f.man.look = look;
  in.pos = {0, 0, 0}; in.yaw = PI + 0.32f + f.turn; in.pitch = -0.05f; in.vel = {}; in.ground = true; in.item = item; in.parts = parts; in.paint = paint;
  if (!f.begun) { f.begun = true; for (int i = 0; i < 40; i++) f.man.step(1 / 30.0f, in); }
  f.man.step(dt, in);
  if (ui.dry) return;
  models.begin();
  f.man.draw({0, 1.2f, 3}, 3);
  for (auto& t : models.added()) { t.light = vec3(0.34f, 0.37f, 0.42f); t.way = {0.1f, 0.45f, 0.25f}; t.sun = 1; t.open = 1; }
  float hh = 1.02f / zoom, hw = hh * w / h;
  vec3 at{0, 0.95f + lift, 0}, eye = at + vec3(0, 0.25f, 4);
  models.portrait(f.tex, w, h, flipped(orthographic(-hw, hw, -hh, hh, 0.5f, 8)) * lookAt(eye, at, {0, 1, 0}), eye, normalize(vec3(-0.6f, 0.75f, 0.65f)), vec3(2.9f, 2.75f, 2.55f));
}

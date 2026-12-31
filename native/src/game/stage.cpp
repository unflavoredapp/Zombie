#include "stage.h"
#include "reef.h"
#include "settings.h"
#include "bits.h"
#include "../world/materials.h"

Stage stage;
static constexpr float CLIMB_UP = 45, CLIMB_DOWN = 16;

bool Stage::open(const Pack& assets) {
  if (!armory.load(assets.get("arms.bin"), models.banks[0]) || !bodies.load(assets.get("bodies.bin"), models.banks[1])) { logf("stage: no weapons or no soldiers"); return false; }
  armory.loadKit(assets.get("kit.bin"), models.banks[3]);
  Reader r = assets.get("rides.bin").reader();
  if (const u8* h = r.take(4); h && !std::memcmp(h, "OGRI", 4)) {
    models.banks[2].load(r);
    rides.resize(r.get<u32>());
    for (auto& q : rides) { q.name = r.str(); q.lo = r.get<vec3>(); q.hi = r.get<vec3>(); u32 n = r.get<u32>(); for (u32 k = 0; k < n; k++) q.mesh[k & 1] = r.get<i32>(); if (n < 2) q.mesh[1] = q.mesh[0]; n = r.get<u32>(); for (u32 k = 0; k < n && !r.bad; k++) { CarPart p; p.name = r.str(); p.box.lo = r.get<vec3>(); p.box.hi = r.get<vec3>(); p.mass = r.get<float>(); p.mesh = r.get<i32>(); q.parts.push_back(p); } }
    carKinds.clear();
    for (auto& q : rides) carKinds.push_back({q.name, q.parts});
  }
  if (!models.open(assets) || !fx.open(assets)) return false;
  models.hook();
  fx.hook();
  return true;
}
void Stage::leave() { storm.end(); flights.end(); reef.end(); yard.end(); hall.end(); wild.end(); map = nullptr; world = nullptr; }
void Stage::begin(const MapData* m, const PhysWorld* w, u32 seed) {
  storm.begin(m, seed);
  flights.begin(m); reef.begin(m); yard.begin(m); hall.begin(m); wild.begin(m); lifts.assign(128, 0.0f); powerT = 0; powerS = 99;
  map = m; world = w;
  for (float& t : struck) t = 9;
  hiss.clear();
  shocks.clear(); men.assign(128, Man()); dead.clear(); rubble.clear(); now.clear(); lastShot.assign(128, -9);
  fx.clear();
  // the cars left in its streets
  static const struct { const char* name; vec3 c; } PAINTS[] = {{"white", {0.62f, 0.59f, 0.52f}}, {"sand", {0.52f, 0.43f, 0.28f}}, {"blue", {0.10f, 0.18f, 0.27f}}, {"red", {0.30f, 0.022f, 0.018f}}, {"green", {0.13f, 0.20f, 0.12f}}, {"grey", {0.20f, 0.20f, 0.19f}}, {"black", {0.05f, 0.05f, 0.05f}}};
  parked.clear();
  shown = m->meta["arena"]["storm"].size() > 0;
  int which = -1;
  for (auto& c : m->meta["cars"].list()) if (which++; true) for (size_t k = 0; k < rides.size(); k++) if (rides[k].name == c["model"].str()) {
    Parked p;
    p.ride = (int)k; p.car = which;
    p.at = trs({c["x"].f(), c["y"].f(), c["z"].f()}, axisAngle({0, 1, 0}, c["ry"].f()));
    p.mid = p.at.pos() + vec3(0, 0.9f, 0);
    p.tint = vec3(0.6f);
    for (auto& q : PAINTS) if (c["paint"].str() == q.name) p.tint = q.c * 1.1f;
    if (shown && c["paint"].str() == "white") p.tint = {0.74f, 0.76f, 0.78f};
    p.light = models.litAt(p.mid + vec3(0, 0.9f, 0));
    parked.push_back(p);
  }
  cut();
}
void Stage::cut() {
  lastCut = true;
  lastWho = -2; was = false; climb = side = 0; punchT = 9; dip = dipV = 0; stepOff = 0; fx.shake = 0; deaf = 0; hurt = 0; hurtKick = hurtRoll = 0;
}

// ---------------------------------------------------------------- what happened
void Stage::event(const Ev& e, const PhysWorld* w) {
  bool own = e.who != NOONE && e.who == eyes.who;
  Man* m = e.who != NOONE && e.who < (int)men.size() ? &men[e.who] : nullptr;
  const GunDef* d = guns.of(e.item);
  switch (e.k) {
    case Ev::SHOT: {
      vec3 vel = e.who < (int)now.size() ? now[e.who].v : vec3();
      if (own) {
        arms.fire(e.n);
        if (d) { bool aim = me.f & O_AIM; punchT = 0; punchLen = std::min(d->rate * 0.78f, 0.3f); punchUp = d->recoil * (d->auto_ ? 0.5f : 1.4f) * (aim ? 0.5f : 1); }
        if (!arms.scoped()) fx.shot(arms.muzzle(cam.eye, cam.rot), e.dir, d ? d->power : 1, e.n, true, vel);
      } else if (m) {
        m->fire();
        vec3 at = m->muzzleAt();
        if (length2(at - e.at) > 9) at = e.at + e.dir * 0.5f;
        fx.shot(at, e.dir, d ? d->power : 1, e.n, false, vel);
        if (d && d->auto_ && dist(e.at, cam.eye) < 24) fx.casing(at - e.dir * 0.35f, normalize(cross(e.dir, vec3(0, 1, 0)) + vec3(0, 0.7f, 0)), vel, d->pellets > 1);
      }
      break;
    }
    case Ev::TRACE: {
      if (!d || rng.chance(own ? 0.55f : 0.35f)) break;
      vec3 a = own ? arms.muzzle(cam.eye, cam.rot) : m ? m->muzzleAt() : e.at;
      if (length2(a - e.at) > 9) a = e.at;
      fx.tracer(a, e.to, own ? 0.5f : 1);
      break;
    }
    case Ev::IMPACT: {
      vec3 way = e.by != NOONE && e.by < (int)now.size() ? normalize(e.at - (now[e.by].p + vec3(0, 1.5f, 0))) : -e.dir;
      if (e.n == 3) fx.impact(e.at, e.dir, way, e.stuff, 0.5f, 0, true);
      else fx.impact(e.at, e.dir, e.n == 2 ? e.dir : way, e.stuff, e.a, e.b, e.n == 1);
      break;
    }
    case Ev::HOLE: fx.hole(e.at, e.to, e.dir, e.a, e.stuff); break;
    case Ev::FLESH:
      if (!own) { fx.flesh(e.at, e.dir, e.a, e.n, w); if (m) m->struck(e.dir, e.a, e.n); }
      break;
    case Ev::HURT:
      if (own) { hurt = std::min(1.0f, hurt + e.a * 0.02f); vec3 r = rotate(cam.rot, {1, 0, 0}), f = rotate(cam.rot, {0, 0, -1}); hurtKick += clampv(-dot(e.dir, f), -1.0f, 1.0f) * std::min(0.035f, e.a * 0.0012f); hurtRoll += clampv(dot(e.dir, r), -1.0f, 1.0f) * std::min(0.05f, e.a * 0.0016f); }
      break;
    case Ev::DEAD: if (m) m->die(e.dir, e.a, e.n); break;
    case Ev::SPAWN:
      if (m) { if (m->in.dead) { dead.push_back({*m, 0}); if (dead.size() > 14) dead.erase(dead.begin()); } int look = m->look; *m = Man(); m->look = look; }
      if (own) cut();
      break;
    case Ev::RELOAD:
      if (own) { bool empty = me.mag <= 0; arms.reload(e.a, e.b > 0, e.n, empty); }
      else if (m) m->reload(e.b > 0 ? e.a : e.a);
      break;
    case Ev::LOADED: if (own) { if (e.n) arms.stopReload(); } else if (m && e.n) m->stop(); break;
    case Ev::HEAL: if (own && e.n) arms.useShot(e.item == guns.sp ? 1 : 0, e.a > 0 ? e.a : 1.95f); else if (m && e.n) m->patch(e.a > 0 ? e.a : 1.6f); break;
    case Ev::REVIVE:
      if (!e.n) break;
      if (own) { cut(); fx.shake = std::max(fx.shake, 0.6f); hurtKick = 0.05f; }
      if (e.by != NOONE && e.by == eyes.who) { arms.shock(); fx.shake = std::max(fx.shake, 0.22f); }
      shocks.push_back({e.at + vec3(0, 0.32f, 0), e.by != NOONE && e.by < (int)now.size() ? now[e.by].yaw : e.a, 0});
      if (dist(e.at, cam.eye) < 60) for (int k = 0; k < 16; k++) fx.sparkle(e.at + vec3(0, 0.34f, 0), vec3(rng.f(-1.6f, 1.6f), rng.f(0.6f, 2.6f), rng.f(-1.6f, 1.6f)), rng.f(0.2f, 0.5f));
      break;
    case Ev::THROW: if (e.n == 1) { if (e.item == guns.insert && e.who < 128) struck[e.who] = 0; if (own) { if (!guns.lays(e.item)) arms.toss(); } else if (m) { if (e.item == guns.insert) {} else if (guns.placed(e.item)) m->put(); else m->toss(); } } break;
    case Ev::CHARGE: if (e.n == 4) { if (own) arms.squeeze(); break; } if (e.n == 2 && e.item == guns.betty) for (int k = 0; k < 3; k++) fx.impact(e.at + vec3((k - 1) * 0.1f, 0.04f, (k - 1) * 0.06f), {0, 1, 0}, {0, 1, 0}, Stuff::EARTH, 1.4f, 0, true); break;
    case Ev::SWING: if (own) arms.melee(e.n == 2); else if (m) m->blow(); break;
    case Ev::SWINGHIT: if (own) arms.hit(); if (e.by != NOONE && e.by < (int)men.size()) { men[e.by].struck(e.dir, e.n ? 2.4f : 1.4f, false); fx.flesh(e.at, e.dir, 0.7f, false, w); } break;
    case Ev::VAULT: if (own) arms.vault(); break;
    case Ev::LAND: if (own) { dipV -= clampv(e.a * 0.16f, 0.2f, 1.6f); } if (e.a > 6) fx.dust(e.at + vec3(0, 0.1f, 0), {0, 0.4f, 0}, 0.2f, 0.2f, {0.35f, 0.31f, 0.26f}, 0.8f); break;
    case Ev::STEP: if (e.n) fx.spray(e.at + vec3(0, 0.08f, 0), {0, 0.9f, 0}, 0.25f + 0.3f * e.a, models.litAt(e.at + vec3(0, 0.4f, 0))); else fx.step(e.at, e.stuff, e.a); break;
    case Ev::SWEPT:
      for (int k = 0; k < 7; k++) fx.spray(e.at + vec3(0, 0.3f + 0.12f * k, 0), e.dir * (1.5f + k * 0.4f) + vec3(0, 1.6f, 0), 0.9f, models.litAt(e.at + vec3(0, 0.6f, 0)));
      if (own) { hurtRoll += rng.chance(0.5f) ? 0.30f : -0.30f; dipV -= 1.6f; arms.jolt(2.4f); fx.shake = std::max(fx.shake, 0.5f); }
      else if (m) m->struck(e.dir, 2.2f, false);
      break;
    case Ev::BLAST: {
      fx.blast(e.at, e.n ? 11 : e.a, w);
      float l = dist(e.at, cam.eye);
      if (l < 18) arms.jolt(2.2f * (1 - l / 18));
      if (l < 9) deaf = std::max(deaf, 1.1f * (1 - l / 9));
      break;
    }
    case Ev::BOUNCE: fx.impact(e.at, e.dir, -e.dir, e.stuff, 0.2f, 0, true); break;
    case Ev::SPLASH: {
      if (dist(e.at, cam.eye) > (e.n == 2 ? 160 : 70)) break;
      const LitAt l = models.litAt(e.at + vec3(0, 0.5f, 0));
      // (a round: a thin column of it)
      if (e.n == 2) { for (int k = 0; k < 3; k++) fx.spray(e.at + vec3(0, 0.05f + 0.22f * k, 0), vec3(e.dir.x * 0.4f, 2.2f + 1.5f * k, e.dir.z * 0.4f), 0.32f + 0.14f * std::min(3.0f, e.a), l); break; }
      const int n = own ? 2 : 1 + (int)(e.a * 4);
      for (int k = 0; k < n; k++) fx.spray(e.at + vec3(rng.f(-0.25f, 0.25f), 0.06f, rng.f(-0.25f, 0.25f)), e.dir * 0.30f + vec3(0, 0.8f + e.a * 1.6f, 0), (own ? 0.35f : 0.45f) + 0.5f * e.a, l);
      break;
    }
    default: break;
  }
}

Say_ Stage::from(vec3 at, float near, float far, float vol) const {
  Say_ s;
  s.near = near; s.far = far; s.vol = vol;
  float l = dist(at, cam.eye);
  if (l > far) { s.vol = 0; return s; }
  // (a wall between: duller; and the further, the later)
  if (l > 1.5f && world && !world->clear(cam.eye, at + vec3(0, 0.05f, 0))) s.dull = 0.62f;
  s.delay = l > 25 ? std::min(0.45f, (l - 12) / 343) : 0;
  return s;
}
static const char* stepOn(Stuff s) {
  switch (s) {
    case Stuff::WOOD: return "fs_wood"; case Stuff::METAL: case Stuff::TIN: return "fs_metal"; case Stuff::SNOW: return "fs_snow"; case Stuff::SAND: return "fs_sand"; case Stuff::EARTH: return "fs_dirt"; case Stuff::LEAF: return "fs_grass"; case Stuff::TILE: case Stuff::GLASS: case Stuff::ICE: return "fs_tile"; case Stuff::ROCK: return "fs_gravel";
    default: return "fs_stone";
  }
}
void Stage::sounds(const Ev& e, const PhysWorld*) {
  if (mute) return;
  bool own = e.who != NOONE && e.who == eyes.who;
  const GunDef* d = guns.of(e.item);
  auto say = [&](const char* n, vec3 at, float near, float far, float vol, float lo = 0.96f, float hi = 1.05f, float delay = 0) {
    if (own) { Say_ s; s.vol = vol; s.rate = rng.f(lo, hi); s.delay = delay; s.echo = 1; sound.here(n, s); return; }
    Say_ s = from(at, near, far, vol);
    s.rate = rng.f(lo, hi); s.delay += delay;
    sound.at(n, at, s);
  };
  switch (e.k) {
    case Ev::POWER: { Say_ q; q.vol = 0.95f; q.near = 9; q.far = 120; q.echo = 0.8f; sound.at(e.n ? "power_on" : "power_off", e.at, q); break; }
    case Ev::SHOT: {
      if (!d) break;
      static const struct { const char *key, *rec; float lo, hi, vol; } SHOTS[] = {{"ak47", "gun_ak47", 0.97f, 1.03f, 1}, {"m4a1", "gun_m4a1", 0.98f, 1.04f, 1}, {"mp5", "gun_mp5", 0.98f, 1.05f, 0.9f}, {"pistol", "gun_pistol", 0.97f, 1.04f, 0.85f}, {"rifle", "gun_rifle", 0.97f, 1.02f, 1.1f}, {"shotgun", "gun_shotgun", 0.96f, 1.03f, 1.05f}, {"dbshotgun", "gun_dbshotgun", 0.90f, 0.96f, 1.1f}, {"deagle", "gun_pistol", 0.76f, 0.82f, 1.1f}, {"atrifle", "gun_rifle", 0.74f, 0.79f, 1.2f}, {"rpg", "gun_dbshotgun", 0.72f, 0.78f, 1.2f}, {"crossbow", "fol_xbow", 0.94f, 1.04f, 0.7f}};
      const char* rec = "gun_ak47";
      float lo = 0.97f, hi = 1.03f, vol = 1;
      for (auto& s : SHOTS) if (d->sound == s.key) { rec = s.rec; lo = s.lo; hi = s.hi; vol = s.vol; }
      if (e.n && d->sound != "crossbow") { say("gun_hush", e.at, 3, 48, own ? 0.62f : 0.75f, 0.94f, 1.06f); break; }
      const float l_ = own ? 0 : dist(e.at, cam.eye);
      if (l_ < 90) wild.shot();
      if (l_ < 125) say(rec, e.at, 7, 130, own ? 0.62f * vol : 0.9f * vol, lo, hi);
      if (!own) {
        float l = l_;
        if (l > 95 && time - farShotT < 0.055f && time >= farShotT) break;
        if (l > 95) farShotT = time;
        if (l > 28) { Say_ s = from(e.at, 26, 320, 0.85f * vol * smooth(22, 60, l)); s.rate = rng.f(0.92f, 1.04f); sound.at("gun_far", e.at, s); }
      }
      break;
    }
    case Ev::TRACE:
      // a round going by one's head
      if (!own && eyes.who != NOONE) {
        vec3 a = e.at, ab = e.to - a, p = cam.eye - a;
        float l = length(ab), t = l > 0.1f ? clampv(dot(p, ab) / (l * l), 0.0f, 1.0f) : 0;
        vec3 n = a + ab * t;
        float q = dist(n, cam.eye);
        if (t > 0.02f && t < 0.995f && q < 3.4f && l * t > 5) { Say_ s; s.near = 1.4f; s.far = 12; s.vol = 0.9f; s.rate = rng.f(0.9f, 1.1f); s.delay = l * t / 900; s.echo = 0.5f; sound.at(rng.chance(0.6f) ? "crack" : "whiz", n, s); }
      }
      break;
    case Ev::IMPACT: {
      if (e.n == 2) break;
      const char* n = "hit_stone";
      switch (e.stuff) { case Stuff::METAL: case Stuff::TIN: n = "hit_metal"; break; case Stuff::WOOD: n = "hit_wood"; break; case Stuff::EARTH: case Stuff::SAND: case Stuff::SNOW: case Stuff::CLOTH: case Stuff::LEAF: n = "hit_dirt"; break; default: break; }
      Say_ s = from(e.at, 2.2f, 42, e.n == 3 ? 0.55f : 0.5f);
      s.rate = rng.f(0.9f, 1.12f);
      sound.at(n, e.at, s);
      if (e.n == 0 && rng.chance(e.stuff == Stuff::METAL ? 0.3f : 0.1f)) { s.vol = 0.45f; sound.at("ricochet", e.at, s); }
      break;
    }
    case Ev::PANE: { Say_ s = from(e.at, 4, 60, 0.8f); s.rate = rng.f(0.95f, 1.08f); sound.at("imp_glass", e.at, s); break; }
    case Ev::FLESH: { Say_ s = from(e.at, 2.5f, 34, own ? 0.9f : 0.7f); sound.at("hit_flesh", e.at, s); break; }
    case Ev::HURT: if (own) { Say_ s; s.vol = 0.75f; sound.here("hit_bullet", s); if (rng.chance(0.5f)) { s.vol = 0.4f; s.rate = rng.f(0.95f, 1.03f); sound.here("pv_hurt", s); } } break;
    case Ev::DEAD: { Say_ s = from(e.at, 4, 46, 0.65f); s.rate = rng.f(0.92f, 1.05f); if (!e.n) sound.at("pv_death", e.at, s); s.vol = 0.8f; s.delay += 0.42f; s.rate = 1; sound.at("imp_body", e.at - vec3(0, 0.8f, 0), s); break; }
    case Ev::RELOAD: {
      if (e.b > 0) { if (e.n) say("fol_click", e.at, 1.5f, 16, 0.5f); break; }
      vec3 at = own ? cam.eye : e.who < (int)now.size() ? now[e.who].p + vec3(0, 1.3f, 0) : e.at;
      float v = own ? 0.6f : 0.55f;
      if (d && d->mag <= 2) { say("fol_shell", at, 1.8f, 20, v, 0.95f, 1.05f, e.a * 0.42f); say("fol_mag_in", at, 1.8f, 20, v, 0.95f, 1.05f, e.a * 0.8f); break; }
      say("fol_mag_out", at, 1.8f, 20, v, 0.95f, 1.05f, e.a * 0.16f);
      say("fol_mag_in", at, 1.8f, 20, v, 0.95f, 1.05f, e.a * 0.55f);
      if (d && (d->sound == "rifle" || (own && me.mag <= 0))) say("fol_bolt", at, 1.8f, 20, v * 0.8f, 0.98f, 1.1f, e.a * 0.78f);
      break;
    }
    case Ev::SHELL: say("fol_shell", own ? cam.eye : e.who < (int)now.size() ? now[e.who].p + vec3(0, 1.3f, 0) : e.at, 1.8f, 20, 0.6f); break;
    case Ev::LOADED: if (e.b > 0 && d && d->pellets > 1) say("fol_pump", own ? cam.eye : e.at, 2, 24, 0.6f); break;
    case Ev::DRY: if (own) say("fol_dry", e.at, 1, 8, 0.6f); break;
    case Ev::SWITCH: say("fol_draw", own ? cam.eye : e.who < (int)now.size() ? now[e.who].p + vec3(0, 1.2f, 0) : e.at, 1.5f, 13, own ? 0.42f : 0.3f); break;
    case Ev::TOOK: if (own) { Say_ s; s.vol = 0.6f; s.echo = 0.4f; sound.here(e.item == guns.plates ? "clink" : "fol_click", s); s.delay = 0.12f; s.vol = 0.5f; sound.here("cloth", s); } else say("fol_click", e.at, 1.5f, 14, 0.6f, 0.8f, 0.9f); break;
    case Ev::CHARGE:
      if (e.n == 4) { say("clacker", own ? cam.eye : e.at, 2, 26, own ? 0.75f : 0.8f, 0.97f, 1.03f); break; }
      if (e.n == 3) { say("cloth", own ? cam.eye : e.at, 1.8f, 14, 0.6f, 0.85f, 0.95f); say("fol_click", own ? cam.eye : e.at, 1.5f, 14, 0.45f, 0.9f, 1.0f, 0.1f); break; }
      if (e.item == guns.insert) { say("clink", e.at, 1.5f, 14, 0.4f, 0.55f, 0.65f); break; }
      if (e.item == guns.c4) { say("c4_set", e.at, 2.2f, 26, 0.9f, 0.94f, 1.06f); break; }
      if (e.n == 0 && guns.lays(e.item)) say("land", e.at, 2, 20, 0.6f, 0.95f, 1.05f); else if (e.n == 0) say("clink", e.at, 1.5f, 14, 0.5f, 0.6f, 0.7f); else if (e.n == 1) say("beep", e.at, 1.5f, 12, 0.3f, 1.2f, 1.25f); else { say("pin", e.at, 3, 34, 1.0f, 0.75f, 0.85f); if (e.item == guns.betty) say("land", e.at, 3, 34, 0.9f, 1.5f, 1.6f); } break;
    case Ev::THROW: if (e.n == 1) { if (e.item == guns.insert) say("flare_lit", own ? cam.eye : e.at, 2.2f, 34, own ? 0.62f : 0.8f, 0.97f, 1.04f, 0.16f); if (e.item == guns.grenade || e.item == guns.pipe) say("pin", own ? cam.eye : e.at, 1.5f, 18, 0.55f); } else say("swing", own ? cam.eye : e.at, 2, 18, 0.5f); break;
    case Ev::BOUNCE: { Say_ s = from(e.at, 2.5f, 36, clampv(e.a * 0.09f, 0.15f, 0.7f)); s.rate = rng.f(0.92f, 1.08f); sound.at("clink", e.at, s); break; }
    case Ev::SWING: say("swing", own ? cam.eye : e.who < (int)now.size() ? now[e.who].p + vec3(0, 1.3f, 0) : e.at, 2, 18, 0.6f, 0.9f, 1.1f); break;
    case Ev::SWINGHIT: say(e.by != NOONE ? "hit_flesh" : "hit_wood", e.at, 2, 22, 0.8f, 0.85f, 0.95f); break;
    case Ev::BLAST: {
      float l = dist(e.at, cam.eye);
      Say_ s = from(e.at, 13, 260, 1.2f);
      s.rate = rng.f(0.92f, 1.03f); s.dull *= 0.6f;
      if (l < 75) sound.at("exp_near", e.at, s);
      if (l > 40) { s.vol = 1; s.near = 40; sound.at("exp_far", e.at, s); }
      if (l < 45) { Say_ r = from(e.at, 7, 60, 0.7f); r.delay += 0.25f; sound.at("rubble", e.at, r); }
      break;
    }
    case Ev::STEP: {
      const char* n = e.n ? "wade" : stepOn(e.stuff);
      if (own) { Say_ s; s.vol = 0.13f + 0.16f * e.a; s.rate = rng.f(0.95f, 1.05f); s.echo = 0.5f; sound.here(n, s); }
      else { bool ours = e.who < (int)now.size() && eyes.who != NOONE && now[e.who].team == teamOf; Say_ s = from(e.at, 2.6f, 10 + 22 * e.a, (0.3f + 0.6f * e.a) * (ours ? 0.45f : 1)); s.rate = rng.f(0.94f, 1.06f); sound.at(n, e.at, s); }
      break;
    }
    case Ev::JUMP: say("cloth", e.at, 1.5f, 12, 0.4f, 1.0f, 1.2f); break;
    case Ev::LAND: say("land", e.at, 2.5f, 24, clampv(e.a * 0.09f, 0.2f, 0.9f)); break;
    case Ev::VAULT: say("cloth", e.at, 1.8f, 14, 0.55f, 0.85f, 1.0f); break;
    case Ev::SLIDE: say("slide", e.at, 2.2f, 22, 0.5f); break;
    case Ev::REVIVE: if (e.n) say("zap_shock", e.at + vec3(0, 0.4f, 0), 4, 55, 0.95f, 0.97f, 1.03f); else say("fol_click", e.at + vec3(0, 0.5f, 0), 1.5f, 16, 0.7f); break;
    case Ev::HEAL: if (e.n) { say("fol_click", e.at, 1.5f, 14, 0.6f); say("hiss", e.at, 2, 18, 0.5f, 0.96f, 1.04f, (e.a > 0 ? e.a : 1.95f) * 0.62f); } break;
    case Ev::ARMED: if (e.n == 0) say("land", e.at, 2.5f, 20, 0.45f, 1.2f, 1.3f); break;
    case Ev::SPLASH: if (e.n == 2) { Say_ q = from(e.at, 5, 70, 0.75f); q.rate = rng.f(0.85f, 1.15f); sound.at("plop", e.at, q); break; } say(e.n ? "wade" : "fs_water", e.at, 3, 34, own ? 0.35f + 0.4f * e.a : 0.8f, 0.85f, 1.1f); break;
    default: break;
  }
}

// ---------------------------------------------------------------- where everybody is now
static float turnTo(float a, float b, float k) { return a + std::remainder(b - a, TAU) * k; }
// where one of a claymore's two beams begins, and which way it goes
static void beamOf(const Thing1& t, int i, vec3& at, vec3& d) {
  float k = i ? 1.0f : -1.0f;
  at = t.p + rotate(axisAngle({0, 1, 0}, t.yaw), vec3(BEAM_EYE.x * k, BEAM_EYE.y, BEAM_EYE.z)); d = lookDir(t.yaw - k * BEAM_A, 0);
}
void Stage::show(const Moment& a, const Moment& b, float k, float dt, const Eyes& e) {
  eyes = e;
  time += dt;
  clock = a.t + (b.t - a.t) * k;
  size_t n = b.all.size();
  now.resize(n);
  if (men.size() < n) men.resize(n);
  for (size_t i = 0; i < n; i++) {
    const One &x = i < a.all.size() ? a.all[i] : b.all[i], &y = b.all[i];
    One& o = now[i];
    o = y;
    // (between where he was and where he is; not across the map when he comes in anew)
    if ((x.f & O_ALIVE) == (y.f & O_ALIVE) && length2(y.p - x.p) < 9) { o.p = mix(x.p, y.p, k); o.v = mix(x.v, y.v, k); o.yaw = turnTo(x.yaw, y.yaw, k); o.pitch = mixf(x.pitch, y.pitch, k); o.heat = mixf(x.heat, y.heat, k); if (x.what == y.what) o.work = mixf(x.work, y.work, k); }
  }
  thrown = b.thrown; lying = b.lying; craft = b.craft;
  for (size_t i = 0; i < std::min(craft.size(), a.craft.size()); i++) if (a.craft[i].kind == craft[i].kind) {
    Craft& c = craft[i];
    const Craft& was = a.craft[i];
    if (was.live == c.live && length2(c.p - was.p) < 400) { c.p = mix(was.p, c.p, k); c.yaw = was.yaw + std::remainder(c.yaw - was.yaw, TAU) * k; c.rotor = mixf(was.rotor, c.rotor, k); }
    break;
  }
  flights.show(a.belts, b.belts, k);
  powerT = b.powerT; powerS = b.powerS;
  if (world) yard.look(*world, dt);
  for (auto& t : thrown) for (auto& s : a.thrown) if (s.id == t.id) { t.p = mix(s.p, t.p, k); t.q = slerp(s.q, t.q, k); }
  // (asked here and not when it is drawn: by then the match is at its next step already, and the world may be changing)
  for (auto& t : thrown) if (t.how == 2 && t.item == guns.claymore && dist(t.p, cam.eye) < 45) for (int i = 0; i < 2; i++) {
    vec3 at, d;
    beamOf(t, i, at, d);
    RayHit h;
    t.beam[i] = world && world->ray(at + d * 0.02f, d, BEAM, h) ? h.t : BEAM;
  }
  bomb = b.bomb; bombAt = b.bombAt; bombT = b.bombT; bombYaw = b.bombYaw;
  workAt(n);
  lumps = b.lumps;
  for (size_t i = 0; i < lumps.size(); i++) {
    auto& l = lumps[i];
    // (mostly in the same place in the list as a moment ago)
    const Lump* o = i < a.lumps.size() && a.lumps[i].id == l.id ? &a.lumps[i] : nullptr;
    if (!o) for (auto& s : a.lumps) if (s.id == l.id) { o = &s; break; }
    if (o) l.x = mix(o->x, l.x, k), l.q = slerp(o->q, l.q, k);
  }
  scraps = b.scraps; cars = b.cars;
  if (a.scraps.size() == scraps.size()) for (size_t i = 0; i < scraps.size(); i++) if (a.scraps[i].car == scraps[i].car && a.scraps[i].part == scraps[i].part) scraps[i].p = mix(a.scraps[i].p, scraps[i].p, k), scraps[i].q = slerp(a.scraps[i].q, scraps[i].q, k);
  for (auto& p : parked) {
    if (p.car >= (int)cars.size() || !cars[p.car].how || dist(p.mid, cam.eye) > 70) continue;
    const CarNow& c = cars[p.car];
    // (far off a little of it will do)
    const float slow = dist(p.mid, cam.eye) > 32 ? 0.45f : 1;
    if (c.how < 3) { fx.fire(point(p.at, {0, 0.95f, rides[p.ride].lo.z * 0.62f}), c.how == 1 ? 0 : 0.8f, 1, dt * slow, p.fire); continue; }
    float k_ = sat(1.15f - c.since / 24);
    if (k_ > 0) for (auto& s : scraps) if (s.car == p.car) { const std::string& n_ = rides[p.ride].parts[s.part].name; if (n_ == "front" || n_ == "cabin") fx.fire(s.p + vec3(0, 0.25f, 0), k_ * (n_ == "front" ? 1.0f : 0.75f), k_, dt * 0.5f * slow, p.fire); }
  }
  fx.eye = cam.eye;
  arcs(dt); torches(dt); flares(dt);
  for (auto& t : thrown) if (t.item == guns.rpg && !t.how && dist(t.p, cam.eye) < 260) {
    const vec3 back = rotate(t.q, {0, 0, 1}), tail = t.p + back * 0.30f;
    fx.beam(tail, tail + back * rng.f(0.5f, 0.8f), {1.0f, 0.55f, 0.18f}, 0.055f, 9);
    fx.glimmer(tail, vec3(1.0f, 0.5f, 0.18f) * 8, 8);
    // (so close together that it is one line, however fast it goes)
    const float way = 48 * dt;
    const int n_ = clampv((int)(way / 0.5f), 1, 4);
    for (int k_ = 0; k_ < n_; k_++) {
      const vec3 at = tail + back * (0.4f + way * k_ / n_) + rng.onBall() * 0.05f;
      // (thin before one's own eyes)
      const float near = smooth(1.5f, 9, dist(at, cam.eye));
      if (near > 0.05f) fx.dust(at, back * 1.2f + rng.onBall() * 0.3f, 0.15f + 0.07f * near, 0.40f * near, vec3(0.80f, 0.80f, 0.82f), rng.f(0.7f, 1.3f) * (0.4f + 0.6f * near));
    }
  }
  for (size_t i = 0; i < n; i++) {
    One& o = now[i];
    if (!(o.f & O_USED)) continue;
    Man& m = men[i];
    m.look = o.look;
    BodyIn in = m.in;
    if (o.f & O_ALIVE) {
      if (!flights.belts.empty() && i < lifts.size()) { float up = o.f & O_GROUND ? flights.under(o.p) : 0; lifts[i] += (up - lifts[i]) * ease(14, dt); }
      in.pos = o.p + vec3(0, i < lifts.size() ? lifts[i] : 0.0f, 0); in.yaw = o.yaw; in.pitch = o.pitch; in.vel = o.v; in.ground = o.f & O_GROUND; in.crouch = o.st == CROUCHES; in.prone = o.st == LIES_DOWN; in.sprint = o.f & O_SPRINT; in.slide = o.f & O_SLIDE; in.swim = o.f & O_SWIM; in.dead = false; in.work = o.what != 0; in.aim = o.f & O_AIM; if (o.what == 3) in.over = chestBy(o), in.full = sat(o.work / HELP_T);
      in.item = o.item; in.parts = o.parts; in.paint = o.paint; in.left = o.item == guns.c4 ? o.mag & 15 : 0; in.torch = o.f & O_TORCH;
    } else {
      if (!in.dead) in.pos = o.p, in.yaw = o.yaw;   // (seen for the first time since a replay, say: where he lies)
      in.dead = true; in.vel = {};
      // (whoever has fallen goes on falling till something holds him)
      if (world) { float g = world->ground(in.pos.x, in.pos.z, in.pos.y, 0.2f); if (in.pos.y > g + 0.01f) in.pos.y = std::max(g, in.pos.y - 6 * dt); }
    }
    // (every joint of his anew each frame only near by. Further off every other one, every fourth; out of sight now and then)
    m.late += dt;
    const vec3 to_ = in.pos - cam.eye;
    const float away = length(to_) * (std::tan(cam.fov / 2) / 0.7f);
    int every = (int)i == e.who || away < 26 ? 1 : away < 60 ? 2 : away < 130 ? 3 : 5;
    if (every > 1 && dot(to_, rotate(cam.rot, {0, 0, -1})) < -6) every *= 3;
    if (every > 1 && !in.dead && !m.in.dead && (turn_ + i) % every && dist(m.in.pos, in.pos) < 1.5f) { m.shift(in.pos); continue; }
    m.step(m.late, in);
    m.late = 0;
  }
  turn_++;
  for (auto& d : dead) { d.t += dt; if (world) { float g = world->ground(d.m.in.pos.x, d.m.in.pos.z, d.m.in.pos.y, 0.2f); if (d.m.in.pos.y > g + 0.01f) d.m.in.pos.y = std::max(g, d.m.in.pos.y - 6 * dt); } d.m.step(dt, d.m.in); }
  dead.erase(std::remove_if(dead.begin(), dead.end(), [](const Body_& d) { return d.t > 26; }), dead.end());
  eye(dt);
  sound.duck = deaf = std::max(0.0f, deaf - dt * 0.45f);
  sound.ear(cam.eye, rotate(cam.rot, {1, 0, 0}), rotate(cam.rot, {0, 0, -1}));
  LitAt l = models.litAt(cam.eye);
  // (under a storm how much of the sky there is about is told by itself: bodies.cpp's LitAt has it in `sun`)
  if (storm.on) l.open = sq(l.sun) * 1.2f;
  indoors += ((1 - sat(l.open * 1.6f)) - indoors) * ease(2.5f, dt);
  sound.place(indoors, 12);
  flights.sounds(cam.eye, mute); reef.sounds(cam.eye, mute); yard.sounds(cam.eye, mute); hall.sounds(cam.eye, mute);
  wild.sounds(cam.eye, dt, indoors, mute);
  storm.sounds(clock, cam.eye, 1 - indoors, cam.eye.y - (map ? map->groundAt(0, 0) : 0) > 3.9f ? 1.0f : 0.45f, mute);
}

// what is heard of a bomb: each figure typed, its clock, the one that sets it off or stops it
static float beatOf(float left) { return left > 20 ? 1 : left > 10 ? 0.5f : left > 4 ? 0.25f : 0.125f; }
void Stage::workAt(size_t n) {
  if (workWas.size() != n) workWas.assign(n, 0);
  auto say = [&](const char* what, vec3 at, bool own, float near, float far, float vol, float rate) {
    if (mute) return;
    if (own) { Say_ s; s.vol = vol; s.rate = rate; s.echo = 0.5f; sound.here(what, s); return; }
    Say_ s = from(at, near, far, vol); s.rate = rate; sound.at(what, at, s);
  };
  for (size_t i = 0; i < n; i++) {
    const One& o = now[i];
    float t = o.what && o.what < 3 ? o.work : 0, was_ = workWas[i];
    if (t > was_) for (int k = 0; k <= CODE_LONG; k++) {
      float T = keyTime(o.what, o.code, k);
      if (was_ >= T || t < T) continue;
      bool own = (int)i == eyes.who;
      if (k < CODE_LONG) say("keys", o.p + vec3(0, 0.3f, 0), own, 2.5f, 26, own ? 0.42f : 0.6f, 0.9f + 0.035f * codeAt(o.code, k));
      else { say("beep", o.p + vec3(0, 0.3f, 0), own, 4, 45, 0.8f, o.what == 1 ? 1.0f : 0.72f); if (o.what == 1) say("beep", o.p + vec3(0, 0.3f, 0), own, 4, 45, 0.7f, 1.33f); }
    }
    workWas[i] = t;
  }
  // (a defibrillator: it whines, higher and higher, till it goes off or he lets go)
  if (whine.size() != n) whine.assign(n, 0);
  for (size_t i = 0; i < n; i++) {
    const One& o = now[i];
    const bool on = o.what == 3 && o.f & O_ALIVE && !mute;
    if (on && !whine[i]) {
      if ((int)i == eyes.who) { Say_ s; s.vol = 0.5f; s.echo = 0.4f; whine[i] = sound.here("zap_charge", s); }
      else { const vec3 at = o.p + vec3(0, 0.5f, 0); whine[i] = sound.at("zap_charge", at, from(at, 2.5f, 32, 0.75f)); }
      if (!whine[i]) whine[i] = ~0u;   // (too far off to be heard)
    } else if (!on && whine[i]) sound.stop(whine[i], 0.05f), whine[i] = 0;
  }
  // (a blowtorch: it roars as long as it burns)
  if (burn.size() != n) burn.assign(n, {});
  for (size_t i = 0; i < n; i++) {
    const One& o = now[i];
    Burn& b = burn[i];
    const bool on = o.f & O_TORCH && o.f & O_ALIVE && !mute;
    if (on && (!b.id || time - b.t > 3.7f)) {
      const vec3 at = o.p + vec3(0, 1.2f, 0);
      if ((int)i == eyes.who) { Say_ s; s.vol = 0.42f; s.echo = 0.3f; b.id = sound.here("torch_burn", s); } else b.id = sound.at("torch_burn", at, from(at, 2, 24, 0.6f));
      if (!b.id) b.id = ~0u;
      b.t = time;
    } else if (!on && b.id) sound.stop(b.id, 0.08f), b.id = 0;
  }
  // (...and crackles on metal)
  if (crack.size() != n) crack.assign(n, {});
  for (size_t i = 0; i < n && i < 128; i++) {
    Burn& b = crack[i];
    const bool on = welds[i] && now[i].f & O_TORCH && now[i].f & O_ALIVE && !mute;
    if (on && (!b.id || time - b.t > 2.75f)) {
      const vec3 at = now[i].p + vec3(0, 1.1f, 0) + lookDir(now[i].yaw, 0);
      if ((int)i == eyes.who) { Say_ s; s.vol = 0.60f; s.echo = 0.3f; b.id = sound.here("weld_burn", s); } else b.id = sound.at("weld_burn", at, from(at, 2.5f, 38, 0.8f));
      if (!b.id) b.id = ~0u;
      b.t = time;
    } else if (!on && b.id) sound.stop(b.id, 0.08f), b.id = 0;
  }
  // (a flare: it hisses where it lies)
  for (auto& t : thrown) if (t.item == guns.insert && t.how && !mute) {
    Burn& b = hiss[t.id];
    b.seen = time;
    if (b.id && time - b.t < 3.7f) continue;
    b.id = sound.at("flare_burn", t.p + vec3(0, 0.1f, 0), from(t.p, 1.6f, 22, 0.5f));
    if (!b.id) b.id = ~0u;
    b.t = time;
  }
  std::erase_if(hiss, [&](auto& q) { if (!mute && q.second.seen >= time - 1e-3f) return false; if (q.second.id) sound.stop(q.second.id, 0.12f); return true; });
  // (its clock, the quicker the less is left)
  if (bomb == Match::Bomb::ARMED) {
    float p = beatOf(bombT);
    if (bombWas > bombT && std::floor(bombWas / p) != std::floor(bombT / p)) say("beep", bombAt, false, 6, 55, bombT < 10 ? 0.95f : 0.7f, bombT < 10 ? 1.06f : 1.0f);
    bombWas = bombT;
  } else bombWas = 0;
}
vec3 Stage::chestBy(const One& o) const {
  float best = 2.4f;
  vec3 at = o.p + lookDir(o.yaw, 0) * 0.7f + vec3(0, 0.18f, 0);
  for (size_t j = 0; j < now.size() && j < men.size(); j++) {
    if (!(now[j].f & O_USED) || now[j].f & O_ALIVE || now[j].team != o.team || !men[j].in.dead) continue;
    const vec3 c = men[j].bone[B_CHEST].pos();
    if (dist(c, o.p) < best) best = dist(c, o.p), at = c;
  }
  // (no further off than he can lean)
  vec3 d = at - o.p; const float l = std::hypot(d.x, d.z);
  if (l > 0.85f) at.x = o.p.x + d.x * 0.85f / l, at.z = o.p.z + d.z * 0.85f / l;
  return at;
}
// what jumps between the two plates: a little while it charges, all of it at once when it goes off
void Stage::arcs(float dt) {
  const vec3 blue(0.45f, 0.70f, 1.0f);
  auto bolt = [&](vec3 a, vec3 b, float wild, float width, float bright) {
    vec3 was = a;
    for (int k = 1; k <= 6; k++) {
      vec3 q = mix(a, b, k / 6.0f);
      if (k < 6) q = q + vec3(rng.f(-1, 1), rng.f(-0.3f, 1.2f), rng.f(-1, 1)) * wild;
      fx.beam(was, q, blue, width, bright);
      was = q;
    }
  };
  auto ends = [&](vec3 mid, float yaw, vec3& a, vec3& b) { const vec3 r = rotate(axisAngle({0, 1, 0}, yaw), {0.13f, 0, 0}); a = mid - r; b = mid + r; };
  vec3 a, b;
  for (size_t i = 0; i < now.size(); i++) {
    const One& o = now[i];
    if (o.what != 3 || !(o.f & O_ALIVE) || dist(o.p, cam.eye) > 45) continue;
    const float u = sat(o.work / HELP_T);
    const vec3 mid = chestBy(o) + vec3(0, 0.14f, 0);
    fx.glimmer(mid + vec3(0, 0.1f, 0), blue * (1.6f * u * u), 2.2f);
    if (!rng.chance(0.55f * u * u)) continue;
    ends(mid, o.yaw, a, b);
    bolt(a, b, 0.025f, 0.0022f, 2 + 4 * u);
    fx.glimmer(mid, blue * (5 * u), 2.6f);
  }
  for (auto& s : shocks) {
    s.t += dt;
    const float k = sat(1 - s.t / 0.26f);
    ends(s.at, s.yaw, a, b);
    if (k > 0) { for (int n = 0; n < 4; n++) bolt(a, b, 0.05f + 0.07f * (1 - k), 0.0034f, 9 * k); fx.glimmer(s.at + vec3(0, 0.25f, 0), blue * (20 * k * k), 6); }
  }
  std::erase_if(shocks, [](const Shock& s) { return s.t > 0.3f; });
}
// a blowtorch: a short blue flame, and what it does to whatever it is held to
void Stage::torches(float dt) {
  for (size_t i = 0; i < now.size() && i < men.size() && i < 128; i++) {
    const One& o = now[i];
    welds[i] = false;
    if (!(o.f & O_TORCH) || !(o.f & O_ALIVE) || dist(o.p, cam.eye) > 90) continue;
    const bool own = (int)i == eyes.who;
    vec3 from_, way;
    if (own) { if (!arms.flameAt(cam.eye, cam.rot, cam.fov, from_, way)) continue; }
    else { const mat4 m = men[i].torch(); from_ = point(m, armory.gear.flame); way = normalize(dirOf(m, armory.gear.flameWay)); }
    float l = 0.20f;
    // (where he looks is what he holds it to: the match goes by that too)
    const vec3 o_ = own ? cam.eye : o.p + vec3(0, o.st == LIES_DOWN ? 0.3f : o.st == CROUCHES ? 1.1f : 1.55f, 0), w_ = lookDir(o.yaw, o.pitch);
    RayHit h;
    float far = WELD_FAR;
    vec3 n;
    bool on = false, hot = false;
    if (world && world->ray(o_, w_, far, h)) on = true, far = h.t, n = h.n, hot = h.stuff == Stuff::METAL || h.stuff == Stuff::TIN;
    for (auto& c : craft) { float t; vec3 q; if (c.live && hitCraft(c, o_, w_, far, t, &q)) on = hot = true, far = t, n = q; }
    if (on && far < (hot ? WELD_FAR : 1.35f)) {
      const vec3 at = o_ + w_ * far;
      fx.weld(at, n, w_, hot, dt);
      welds[i] = hot;
      l = std::max(l, std::min(0.75f, dist(from_, at)));
      way = normalize(at - from_);
    }
    fx.burner(from_, way, l, own);
  }
}
// ---- flares: the one in a hand while it burns there, those that lie somewhere
bool Stage::friendly(int by) const {
  if (by == eyes.who) return true;
  return by < (int)now.size() && eyes.who < (int)now.size() && sides && now[by].team == now[eyes.who].team;
}
mat4 Stage::flareIn(const Thing1& t) const {
  // (on its side, as it came down; the end that burns a little up, on the rim of its mouth)
  return trs(t.p + vec3(0, 0.0130f, 0), axisAngle({0, 1, 0}, t.yaw + 0.62f + (t.id % 7) * 0.13f) * axisAngle({1, 0, 0}, 2.2f));
}
void Stage::flares(float dt) {
  for (size_t i = 0; i < now.size() && i < 128; i++) {
    float& t = struck[i];
    if (t > 8) continue;
    const float was_ = t;
    t += dt;
    const One& o = now[i];
    if (was_ < 0.60f && t >= 0.60f && (int)i != eyes.who && i < men.size()) men[i].put();
    if (!(o.f & O_ALIVE) || o.item != guns.insert || t > 1.15f) { t = 9; continue; }
    if ((int)i == eyes.who || t < 0.20f || i >= men.size() || dist(o.p, cam.eye) > 110) continue;
    const mat4 m = men[i].stick();
    fx.flare(point(m, armory.gear.mouth), normalize(dirOf(m, {1, 0, 0})), FLARE_LIGHT[!friendly((int)i)], sat((t - 0.20f) * 12), dt, true, false, o.v);
  }
  vec3 at, way;
  if (eyes.who < (int)now.size()) if (const float k = arms.flareAt(cam.eye, cam.rot, cam.fov, at, way); k > 0) fx.flare(at, way, FLARE_LIGHT[0], k, dt, true, true, now[eyes.who].v);
  for (auto& t : thrown) if (t.item == guns.insert && t.how && dist(t.p, cam.eye) < 240) {
    const mat4 m = flareIn(t);
    fx.flare(point(m, armory.gear.mouth), normalize(dirOf(m, {1, 0, 0})), FLARE_LIGHT[!friendly(t.by)], 1, dt, false, false);
  }
}
void Stage::eye(float dt) {
  bool held = eyes.who != NOONE && eyes.who < (int)now.size() && (now[eyes.who].f & O_ALIVE);
  hurt *= std::exp(-dt * 1.4f);
  hurtKick *= std::exp(-dt * 9); hurtRoll *= std::exp(-dt * 7);
  float shake = settings.shake * fx.shake;
  auto trembling = [&] { return eulerYXZ(std::sin(time * 47) * 0.012f * shake, std::sin(time * 39 + 1.7f) * 0.012f * shake, std::sin(time * 53 + 0.6f) * 0.016f * shake); };
  if (!held) {
    cam = eyes.cam;
    if (cam.fov <= 0.01f) cam.fov = fovBase * PI / 180;
    cam.rot = cam.rot * trembling();
    arms.visible = false;
    scoped = false; ads = 0; lastWho = -2; was = false;
    return;
  }
  me = now[eyes.who];
  if (eyes.live) { me.yaw = eyes.yaw; me.pitch = eyes.pitch; }
  bool fresh = lastWho != eyes.who;
  lastWho = eyes.who;
  const Craft* car = nullptr;
  int seat = 0;
  for (auto& q : craft) if (q.live && (q.seat[0] == eyes.who || q.seat[1] == eyes.who)) { car = &q; seat = q.seat[0] == eyes.who ? 0 : 1; break; }
  const bool riding = car || me.ride != 255;
  const bool hands = riding && car && car->kind == CK_BIKE && seat == 1;
  // ---- the weapon in the hands
  int item = me.item;
  bool shot = item == guns.hp || item == guns.sp;
  if (fresh) { eyeH = me.st == LIES_DOWN ? 0.4f : me.st == CROUCHES ? 1.05f : 1.62f; lastY = me.p.y; stepOff = 0; onGround = true; lastYaw = me.yaw; lastPitch = me.pitch; fov = fovBase; aimT = 0; arms = Arms(); }
  arms.visible = !riding || hands;
  if (shot) arms.holdShot(item == guns.sp ? 1 : 0); else { arms.holdShot(-1); if (arms.item() != item) arms.set(item, fresh); }
  const GunDef* d = guns.of(item);
  // ---- how high it is: down on a knee, up a step, down with a landing
  float want = me.st == LIES_DOWN ? 0.4f : me.st == CROUCHES ? 1.05f : 1.62f;
  if (riding) want = hands ? 1.15f : 0.55f;
  if (me.f & O_SLIDE) want = 0.92f;
  // (at the bomb: down on both knees, the eye over it)
  if (me.what) want = 0.66f;
  kneel += ((me.what ? 1 : 0) - kneel) * ease(me.what ? 8 : 10, dt);
  arms.zap(me.what == 3, sat(me.work / HELP_T));
  arms.work(me.what < 3 ? me.what : 0, me.work, me.code, me.what == 1 ? 40.0f : bombT);
  eyeH += (want - eyeH) * ease(me.st == LIES_DOWN ? 9 : 13, dt);
  bool ground = me.f & O_GROUND;
  float dy = me.p.y - lastY;
  if (ground && onGround && std::fabs(dy) > 0.015f && std::fabs(dy) < 0.6f && std::fabs(dy) > std::fabs(me.v.y) * dt * 1.5f + 0.01f) stepOff -= dy;
  stepOff = clampv(stepOff * std::exp(-dt * 13), -0.5f, 0.5f);
  lastY = me.p.y; onGround = ground;
  dipV += (-256 * dip - 26 * dipV) * dt; dip += dipV * dt;
  dip = clampv(dip, -0.35f, 0.15f);
  // ---- the gun lifts the view with every round, and lets it down again
  float to = 0, toSide = 0;
  bool aim = me.f & O_AIM;
  if (d && match && !d->melee && !d->thrown) {
    Player q;
    q.v = me.v; q.heat = me.heat; q.st = (Stance)me.st; q.ground = ground; q.slot[0].item = item; q.slot[0].parts = me.parts; q.slot[0].mag = me.mag; q.cur = 0;
    to = match->climbOf(q, *d, aim); toSide = match->sideOf(q, *d, aim); spread = match->spreadOf(q, *d, aim);
  } else spread = 0.02f;
  climb += (to - climb) * ease(to > climb ? CLIMB_UP : CLIMB_DOWN, dt);
  side += (toSide - side) * ease(std::fabs(toSide) > std::fabs(side) ? CLIMB_UP : CLIMB_DOWN, dt);
  punchT += dt;
  float u = punchT / std::max(0.01f, punchLen), punch = u <= 0 || u >= 1 ? 0 : u < 0.15f ? u / 0.15f : sq((1 - u) / 0.85f);
  // ---- the lens
  if (!aim) scope = 1;
  float zoom = !aim ? 1 : item == guns.spy ? 0.26f : ((me.parts & 3) == 3 ? 0.42f : d && (d->key == "HUNTING_RIFLE" || d->key == "H6") ? 0.45f : d && d->key == "AT_RIFLE" ? 0.6f : 0.7f);
  if (aim) zoom *= scope;
  bool run = (me.f & O_SPRINT) != 0;
  float goal = fovBase * (aim ? zoom : me.f & O_SLIDE ? 1.1f : run ? 1.06f : 1);
  fov += (goal - fov) * ease(aim ? 19 : 14, dt);
  aimT += ((aim ? 1 : 0) - aimT) * ease(19, dt);
  // ---- a stride
  float sp = std::hypot(me.v.x, me.v.z), sy = std::sin(me.yaw), cy = std::cos(me.yaw), right = me.v.x * cy - me.v.z * sy;
  if (ground && !(me.f & O_SLIDE)) bobT += dt * (run ? 13.5f : 9.0f + sp * 0.4f) * std::min(1.0f, sp / 3);
  float bw = settings.bob ? std::min(1.0f, sp / 5) * (ground ? 1 : 0) * (1 - aimT * 0.85f) : 0;
  tilt += (clampv(right / 6, -1.0f, 1.0f) * -0.013f * (1 - aimT * 0.6f) - tilt) * std::min(1.0f, dt * 8);
  cam.eye = me.p + vec3(0, eyeH + stepOff + dip * 0.5f + arms.viewDip - std::fabs(std::sin(bobT * 0.5f)) * 0.028f * bw, 0);
  if (riding && car) {
    const vec3 f{-std::sin(car->yaw), 0, -std::cos(car->yaw)}, r{std::cos(car->yaw), 0, -std::sin(car->yaw)};
    auto at = [&](float lx, float ly, float lz) { return car->p + r * lx + vec3(0, ly, 0) + f * -lz; };
    if (car->kind == CK_HUMMER && seat == 0) cam.eye = at(-0.32f, 1.46f, -1.08f);
    else if (car->kind == CK_HUMMER) cam.eye = at(0.0f, 2.42f, 0.05f);
    else if (car->kind == CK_BIKE) cam.eye = at(0.0f, hands ? 1.48f : 1.42f, hands ? 0.28f : -0.42f);
    else if (car->kind == CK_APACHE) cam.eye = at(0.0f, seat ? 1.72f : 2.05f, seat ? -2.05f : -0.72f);
    else cam.eye = at(0.0f, 1.78f, -0.85f);
  }
  if (me.f & O_SLIDE) tilt += (0.03f - tilt) * ease(6, dt);
  if (kneel > 0.002f) me.pitch = mixf(me.pitch, -0.92f, kneel);
  cam.rot = lookQuat(me.yaw + side, clampv(me.pitch + climb + punch * punchUp + hurtKick + dip * 0.10f, -1.55f, 1.55f)) * eulerYXZ(std::sin(bobT) * 0.0016f * bw, std::sin(bobT * 0.5f) * 0.0022f * bw, tilt + arms.viewRoll + hurtRoll) * trembling();
  cam.fov = fov * PI / 180;
  // ---- the hands
  ArmsIn in;
  in.speed = ground ? sp : 0; in.moveF = -me.v.x * sy - me.v.z * cy; in.moveR = right; in.moveY = me.v.y;
  in.lookX = -std::remainder(me.yaw - lastYaw, TAU); in.lookY = me.pitch - lastPitch;
  lastYaw = me.yaw; lastPitch = me.pitch;
  in.ground = ground; in.aim = aim; in.sprint = run && !aim; in.crouch = me.st == CROUCHES; in.prone = me.st == LIES_DOWN; in.loaded = me.mag > 0; in.parts = me.parts; in.paint = me.paint; in.left = item == guns.c4 ? me.mag & 15 : 0; in.out = item == guns.c4 && me.mag & 16; in.burns = item == guns.torch && me.f & O_TORCH;
  if (world) {
    vec3 f = rotate(cam.rot, {0, 0, -1}), r = rotate(cam.rot, {1, 0, 0}), q = rotate(cam.rot, {0, 1, 0});
    RayHit h;
    for (auto [x, y] : {std::pair{0.0f, 0.0f}, {0.3f, -0.25f}}) { vec3 w = normalize(f + r * x + q * y); if (world->ray(cam.eye, w, 1.4f, h)) in.wall = std::min(in.wall, h.t * dot(w, f)); }
  }
  arms.update(dt, in);
  ads = arms.ads;
  scoped = arms.scoped();
  if (arms.caseOut) { vec3 way, at = arms.ejectAt(cam.eye, cam.rot, way); fx.casing(at, way, me.v, d && d->pellets > 1); }
}

// ---------------------------------------------------------------- and drawn
void Stage::weapon(const Held& h, const mat4& m, int parts, int paint, const LitAt& l, float radius) {
  Thing t;
  t.bank = h.bank; t.light = l.light; t.way = l.way; t.sun = l.sun; t.open = l.open; t.at = m.pos(); t.radius = radius; t.paint = paint;
  t.bones = t.was = models.bone(&m, 1);
  for (int k : h.whole) { t.mesh = k; models.add(t); }
  for (auto& f : h.fits) {
    if (f.slot > 3 || ((parts >> (f.slot * 2)) & 3) != f.k) continue;
    mat4 g = f.part < 0 ? m : m * translation(h.parts[f.part].base);
    t.bones = t.was = models.bone(&g, 1);
    for (auto& q : f.pieces) if (q.kind == 0) { t.mesh = q.mesh; models.add(t); }
  }
}
void Stage::draw(View& v) {
  v.cam = cam;
  v.storm = storm.at(clock);
  storm.draw(clock);
  models.begin();
  models.time = time;
  float zoom = std::tan(fovBase * PI / 360) / std::max(0.05f, std::tan(cam.fov / 2)) * (renderer.q.rich ? 1.0f : 0.72f);
  const vec3 fwd_ = rotate(cam.rot, {0, 0, -1});
  const float half_ = std::tan(cam.fov / 2), edge_ = 1 / std::sqrt(1 + half_ * half_ * (1 + sq((float)gpu.width / std::max(1, gpu.height))));
  for (size_t i = 0; i < now.size(); i++) {
    if (!(now[i].f & O_USED)) continue;
    bool own = (int)i == eyes.who && lastWho >= 0;
    if (!(now[i].f & O_ALIVE) && !men[i].in.dead) continue;
    men[i].hasGun = (now[i].f & O_ALIVE) != 0 && (!(now[i].f & O_BUSY) || now[i].what == 3);
    if (own && dist(men[i].in.pos, cam.eye) > 4) own = false;
    // (what is neither before us nor near enough to throw a shadow there is left out)
    const vec3 to_ = men[i].in.pos - cam.eye;
    const float l_ = length(to_);
    if (l_ > 700 || (l_ > 50 && !own && dot(to_, fwd_) < l_ * edge_ - 3)) continue;
    men[i].foe = !friendly((int)i);
    men[i].draw(cam.eye, zoom, 0, own);
  }
  for (auto& d : dead) d.m.draw(cam.eye, zoom);
  if (map) for (auto& c : craft) if (c.live && dist(c.p, cam.eye) < 700) {
    MeshOut mesh;
    const int body = matOf(c.kind == CK_JET ? "aircraft" : "olive"), dark = matOf("hall_dark"), tire = matOf("tire"), steel = matOf("hall_steel");
    auto box = [&](vec3 a, vec3 b, int mat) { bits::block(mesh, a, b, mat, 0.6f); };
    if (c.kind == CK_BIKE) {
      box({-0.12f, 0.35f, -0.7f}, {0.12f, 0.72f, 0.55f}, body);
      box({-0.16f, 0.62f, -0.15f}, {0.16f, 0.78f, 0.35f}, dark);
      bits::drum(mesh, {-0.0f, 0.32f, -0.72f}, -0.08f, 0.08f, 0.32f, 0.32f, tire, -1, 10);
      bits::drum(mesh, {0, 0.32f, 0.62f}, -0.08f, 0.08f, 0.32f, 0.32f, tire, -1, 10);
    } else if (c.kind == CK_HUMMER) {
      box({-1.05f, 0.35f, -2.2f}, {1.05f, 1.15f, 2.15f}, body);
      box({-0.95f, 1.15f, -0.7f}, {0.95f, 1.85f, 1.3f}, body);
      box({-0.08f, 1.85f, -0.1f}, {0.08f, 2.35f, 0.9f}, steel);
      box({-0.18f, 2.2f, -0.85f}, {0.18f, 2.38f, 0.2f}, dark);
      for (float x : {-1.05f, 1.05f}) for (float z : {-1.35f, 1.35f}) bits::drum(mesh, {x, 0.42f, z}, -0.16f, 0.16f, 0.42f, 0.42f, tire, -1, 10);
    } else if (c.kind == CK_APACHE) {
      box({-0.7f, 0.7f, -3.4f}, {0.7f, 2.1f, 2.6f}, body);
      box({-0.22f, 1.3f, 2.4f}, {0.22f, 1.7f, 6.4f}, body);
      box({-3.4f, 1.15f, -0.3f}, {3.4f, 1.4f, 0.7f}, dark);
      bits::drum(mesh, {0, 2.35f, -0.2f}, -0.08f, 0.08f, 0.18f, 0.18f, steel, -1, 8);
    } else {
      box({-0.55f, 0.7f, -4.6f}, {0.55f, 1.7f, 3.6f}, body);
      box({-5.2f, 0.95f, -0.4f}, {5.2f, 1.15f, 1.3f}, body);
      box({-0.08f, 1.7f, 2.2f}, {0.08f, 2.6f, 3.5f}, dark);
    }
    const vec3 f{-std::sin(c.yaw), 0, -std::cos(c.yaw)}, r{std::cos(c.yaw), 0, -std::sin(c.yaw)};
    float lit[7]; map->openAt(c.p + vec3(0, 1.2f, 0), lit);
    bits::put(mesh, c.p, r, {0, 1, 0}, -f, lit);
    if (c.kind == CK_APACHE) {
      MeshOut rotor;
      const float cs = std::cos(c.rotor), sn = std::sin(c.rotor);
      bits::block(rotor, {-5.6f, -0.04f, -0.12f}, {5.6f, 0.04f, 0.12f}, dark, 0.8f);
      bits::put(rotor, c.p + vec3(0, 2.4f, 0), r * cs + f * sn, {0, 1, 0}, f * cs - r * sn, lit);
    }
  }
  for (auto& c : parked) {
    if (c.car < (int)cars.size() && cars[c.car].how == 3) continue;
    float d = dist(c.mid, cam.eye) / std::max(1.0f, zoom);
    if (d > 260) continue;
    Thing t;
    t.bank = 2; t.layer = c.ride; t.mesh = rides[c.ride].mesh[d > 26]; t.bones = t.was = models.bone(&c.at, 1);
    t.light = c.light.light; t.way = c.light.way; t.sun = c.light.sun; t.open = c.light.open; t.tint = c.tint; t.paintAt = {shown ? 0.0f : 1.0f, shown ? 1.0f : 0.0f, 0}; t.at = c.mid; t.radius = 3.4f;
    models.add(t);
  }
  for (auto& s : scraps) {
    const Parked* c = nullptr;
    for (auto& p : parked) if (p.car == s.car) c = &p;
    if (!c || s.part >= rides[c->ride].parts.size() || dist(s.p, cam.eye) > 160 * zoom) continue;
    const CarPart& q = rides[c->ride].parts[s.part];
    mat4 at = trs(s.p, s.q) * translation(-q.box.mid());
    LitAt l = models.litAt(s.p + vec3(0, 0.35f, 0));
    Thing t;
    t.bank = 2; t.layer = c->ride; t.mesh = q.mesh; t.bones = t.was = models.bone(&at, 1);
    t.light = l.light; t.way = l.way; t.sun = l.sun; t.open = l.open; t.tint = c->tint; t.paintAt = {shown ? 0.0f : 1.0f, shown ? 1.0f : 0.0f, 0}; t.at = s.p; t.radius = length(q.box.half()) + 0.2f;
    t.hurt = sat(1 - (s.car < cars.size() ? cars[s.car].since : 0) / 11);
    models.add(t);
  }
  if (lastWho >= 0) arms.draw(cam.eye, cam.rot, models.litAt(cam.eye), 0, vec3(1.0f));
  // ---- what has been thrown, what was dropped, the bomb
  auto put = [&](const Thing1& t, const mat4& m, float r) { if (const Held* h = armory.held(t.item)) if (dist(t.p, cam.eye) < 70) weapon(*h, m, t.parts, t.paint, models.litAt(t.p + vec3(0, 0.2f, 0)), r); };
  for (auto& t : thrown) {
    // (put down: once the hands have come away from it. A claymore stands on its legs, a betty is in the ground up to its lid)
    if (t.how && t.item == guns.claymore) {
      if (dist(t.p, cam.eye) > 70) continue;
      mat4 g = trs(t.p + vec3(0, 0.045f, 0), axisAngle({0, 1, 0}, t.yaw));
      LitAt l = models.litAt(t.p + vec3(0, 0.25f, 0));
      Thing q;
      q.bank = 0; q.light = l.light; q.way = l.way; q.sun = l.sun; q.open = l.open; q.at = g.pos(); q.radius = 0.3f; q.bones = q.was = models.bone(&g, 1);
      for (int k : armory.stood) { q.mesh = k; models.add(q); }
      for (int i = 0; i < 2; i++) if (t.beam[i] > 0) { vec3 a, d; beamOf(t, i, a, d); fx.beam(a, a + d * t.beam[i], {1, 0.05f, 0.03f}, 0.0042f, 7); }
      continue;
    }
    // (C4, as large as it is: its lamp blinks, now and then)
    if (t.item == guns.c4 && armory.gear) {
      const float d = dist(t.p, cam.eye) / std::max(1.0f, zoom);
      if (d > 110) continue;
      const mat4 g = trs(t.p, t.q);
      const LitAt l = models.litAt(t.p + rotate(t.q, {0, 0.18f, 0}));
      Thing q;
      q.bank = 3; q.light = l.light; q.way = l.way; q.sun = l.sun; q.open = l.open; q.at = t.p; q.radius = 0.25f; q.bones = q.was = models.bone(&g, 1);
      q.mesh = armory.gear.pack[d < 4.5f ? 0 : d < 14 ? 1 : 2]; models.add(q);
      const bool lit = std::fmod(clock + (t.id % 16) * 0.21, 1.6) < 0.10;
      if (d < 26) { q.mesh = armory.gear.lamp; q.shine = lit ? 2.6f : 0.10f; q.shadow = false; models.add(q); }
      if (lit && d < 40) fx.glimmer(point(g, models.banks[3].list[armory.gear.lamp].box.mid()) + rotate(t.q, {0, 0.006f, 0}), vec3(1.0f, 0.05f, 0.03f) * 1.2f, 0.9f);
      continue;
    }
    if (t.item == guns.insert && armory.gear) {
      if (dist(t.p, cam.eye) > 60 * std::max(1.0f, zoom)) continue;
      const mat4 g = flareIn(t);
      const LitAt l = models.litAt(t.p + vec3(0, 0.15f, 0));
      const int f = !friendly(t.by);
      Thing q;
      q.bank = 3; q.light = l.light; q.way = l.way; q.sun = l.sun; q.open = l.open; q.at = t.p; q.radius = 0.2f; q.bones = q.was = models.bone(&g, 1);
      q.mesh = armory.gear.flarecap; models.add(q); q.mesh = armory.gear.flare; q.tint = FLARE_TUBE[f]; models.add(q);
      q.mesh = armory.gear.ember; q.tint = mix(FLARE_LIGHT[f], vec3(1.0f), 0.35f); q.shine = 6; q.shadow = false; models.add(q);
      continue;
    }
    if (t.item == guns.rpg && !t.how) {
      const Held* h = armory.held(t.item);
      const int part = h ? h->partOf("warhead") : -1;
      if (part < 0 || dist(t.p, cam.eye) > 260) continue;
      const Box3 b = models.banks[0].list[h->parts[part].mesh].box;
      const mat4 g = trs(t.p, t.q) * translation(-b.mid());
      const LitAt l = models.litAt(t.p);
      Thing q;
      q.bank = 0; q.light = l.light; q.way = l.way; q.sun = l.sun; q.open = l.open; q.at = t.p; q.radius = 0.5f; q.bones = q.was = models.bone(&g, 1); q.mesh = h->parts[part].mesh;
      models.add(q);
      continue;
    }
    // (a box, plates: on the ground, and large enough to be found)
    if (guns.lays(t.item)) { if (const Held* h = armory.held(t.item)) put(t, trs(t.p - vec3(0, (h->box.mid().y - h->box.half().y) * 1.4f, 0), axisAngle({0, 1, 0}, t.yaw + 0.5f), vec3(1.4f)), 0.5f); continue; }
    put(t, trs(t.how && t.how < 3 ? t.p - vec3(0, 0.026f, 0) : t.p, t.q), 0.3f);
  }
  for (auto& t : lying) put(t, trs(t.p + vec3(0, 0.035f, 0), axisAngle({0, 1, 0}, t.yaw) * axisAngle({0, 0, 1}, PI / 2)), 0.8f);
  // ---- the bomb: where it lies, or before whoever is just setting it (not under our own hands: there it is in front of us)
  auto pack = [&](vec3 at, float yaw, const std::string& line, bool lit, bool lamp, int key, float down) {
    float d = dist(at, cam.eye);
    if (d > 80) return;
    LitAt l = models.litAt(at + vec3(0, 0.25f, 0));
    mat4 g = trs(at, axisAngle({0, 1, 0}, yaw));
    std::vector<BombPart> parts;
    bombParts(parts, line, lit, lamp, key, down);
    if (d > 14) parts.resize(armory.bomb.body.size() + lit + lamp);
    for (auto& p : parts) {
      if (p.mesh < 0) continue;
      mat4 m = g * p.at;
      Thing q;
      q.bank = 0; q.mesh = p.mesh; q.light = l.light; q.way = l.way; q.sun = l.sun; q.open = l.open; q.at = at; q.radius = 0.3f; q.bones = q.was = models.bone(&m, 1);
      models.add(q);
    }
    if (lamp) { Flash f; f.at = at + vec3(0, 0.12f, 0); f.reach = 1.8f; f.color = vec3(1.0f, 0.06f, 0.03f) * 0.5f; if (v.lights.size() < 8) v.lights.push_back(f); }
  };
  int at_ = NOONE;   // (whoever is undoing it: what they type is what it shows)
  for (size_t i = 0; i < now.size(); i++) if (now[i].what == 2 && now[i].f & O_ALIVE) at_ = (int)i;
  if (bomb == Match::Bomb::LIES) pack(bombAt, bombYaw, "", false, false, -1, 0);
  if (bomb == Match::Bomb::CUT && bombT > 0) pack(bombAt, bombYaw, "", false, false, -1, 0);
  if (bomb == Match::Bomb::ARMED && !(at_ == eyes.who && lastWho >= 0)) { float p = beatOf(bombT); pack(bombAt, bombYaw, at_ != NOONE ? bombLine(2, now[at_].work, now[at_].code, bombT) : bombLine(0, 0, 0, bombT), true, std::fmod(bombT, p) > p - std::min(0.09f, p * 0.5f), -1, 0); }
  for (size_t i = 0; i < now.size(); i++) {
    const One& o = now[i];
    if (o.what != 1 || !(o.f & O_ALIVE) || ((int)i == eyes.who && lastWho >= 0) || o.work < 0.3f) continue;
    pack(o.p + lookDir(o.yaw, 0) * 0.6f, o.yaw, bombLine(1, o.work, o.code, 40), true, o.work > keyTime(1, o.code, CODE_LONG) && std::fmod(o.work, 0.25f) < 0.13f, -1, 0);
  }
  // ---- lumps on their way down
  for (auto& r : lumps) {
    auto it = rubble.find(r.id);
    if (it == rubble.end() || !it->second || dist(r.x, cam.eye) > 220) continue;
    mat3 R = toMat3(r.q);
    float o[7] = {1, 1, 1, 0, 0, 0, 1};
    if (map) map->openAt(r.x, o);
    for (int i = 0; i < 3; i++) {
      const MeshOut& s = (*it->second)[i];
      if (s.i.empty()) continue;
      MeshOut& to = renderer.loose[i];
      u32 base = (u32)to.v.size();
      to.v.insert(to.v.end(), s.v.begin(), s.v.end());
      for (size_t q = base; q < to.v.size(); q++) {
        WVert& w = to.v[q];
        w.pos = r.x + R * w.pos;
        vec3 n = R * vec3(w.n[0] / 127.0f, w.n[1] / 127.0f, w.n[2] / 127.0f);
        setNormal(w, n);
        w.light = packLight(vec3(o[0], o[1], o[2]) * std::max(0.05f, 1 + o[3] * n.x + o[4] * n.y + o[5] * n.z));
        w.sun = (u8)(sat(o[6]) * 255);
      }
      for (u32 x : s.i) to.i.push_back(base + x);
    }
  }
  flights.draw(cam, zoom);
  reef.frame(v.dt);
  hall.frame(clock, powerT, powerS, cam.eye, v.dt, yard);
  yard.frame((float)clock, cam.eye);
  fx.draw(v);
  hall.light(v);
  models.put();
}

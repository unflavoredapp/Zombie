#include "bots.h"
#include "../base/log.h"

static float wrapA(float a) { return std::remainder(a, TAU); }
static float yawTo(vec3 a, vec3 b) { return std::atan2(a.x - b.x, a.z - b.z); }

void BotMind::begin(Match& m, Player& p) {
  rng = Rng((u64)p.id * 7717 + m.def.seed * 131 + 5);
  float r = rng.f();
  skill = sat(m.def.skill * 0.75f + r * 0.4f - 0.05f);
  p.kit = Match::kitOf(p.name);
  // (few sit and wait: some of those with a scope, and one in ten of the others)
  camps = rng.chance(p.kit.klass == 3 ? 0.5f : 0.1f);
  temper = p.kit.klass == 3 ? 3 : camps ? 1 : rng.chance(0.6f) ? 0 : 2;
  nerve = rng.f(); grip = sat(mixf(0.30f, 0.80f, skill) + rng.f(-0.12f, 0.12f));
  p.card = rng.i(0, 9); p.pic = rng.i(0, 11); p.border = rng.i(0, 9);
}
void BotMind::newRound(Match& m) {
  way.clear(); hasGoal = holding = hasWatch = false; target = aimAt = NOONE; job = rng.i(0, 5); peekStep = 0; slideUntil = adsHold = 0; glance = glanceWant = 0; lookReady = false;
  for (auto& f : foes) f = {};
  heardT = -99; fleeT = 0;
  been.assign(m.places.size(), -99.0f);
  quietT = roundT = (float)m.time; hunchT = quietT + rng.f(6, 10);
}
void BotMind::heardShot(Match& m, const Player& by, vec3 at_, float loud) {
  const Player& p = m.pl[who];
  if (!p.alive || !m.foes(p, by) || (by.gm & GMB_GHOST)) return;
  float d = dist(p.p, at_), t = (float)m.time;
  if (d > loud) return;
  // (the nearer, the better he knows where it came from)
  float err = 1 + d * 0.16f * (1.2f - skill);
  heardAt = at_ + vec3(rng.gauss() * err, 0, rng.gauss() * err);
  heardT = t;
  Seen& f = foes[by.id];
  if (!f.now && t - f.t > 1.0f) { f.p = heardAt; f.v = {}; f.t = t - 1.5f; }
  // (whoever is not at something already goes and sees what it is)
  if (d < 40 && !camps && rng.chance(holding ? 0.25f : 0.08f)) hasGoal = holding = false, nextGoal = std::min(nextGoal, t + rng.f(0.1f, 0.5f));
}
void BotMind::heardDeath(Match& m, const Player& dead, int by) {
  if (dead.id < 128) foes[dead.id].now = false, foes[dead.id].t = -99;
  if (target == dead.id) target = NOONE;
  const Player& me = m.pl[who];
  if (by == who && me.alive) { nextGoal = std::min(nextGoal, (float)m.time + rng.f(0.2f, 0.9f)); }
  // (a mate falls near by: whoever did it is over there)
  else if (by != NOONE && me.alive && !m.foes(me, dead) && dist(me.p, dead.p) < 25 && m.foes(me, m.pl[by])) { Seen& f = foes[by]; if (m.time - f.t > 1) { f.p = m.pl[by].p + vec3(rng.gauss(), 0, rng.gauss()) * 3.0f; f.t = (float)m.time - 1; } }
}
int BotMind::kit(const Player& p) const { for (int s = 0; s < SLOTS; s++) if (p.slot[s].item && p.slot[s].item == guns.hp && p.slot[s].spare > 0) return s; return -1; }

// ---------------------------------------------------------------- what he sees
void BotMind::look(Match& m, Player& p) {
  vec3 eye = p.eyeAt(), way_ = lookDir(yaw, pitch);
  float best = -1e9f, t = (float)m.time;
  int pick = NOONE;
  for (auto& e : m.pl) {
    if (!e.used || e.id >= 128 || !m.foes(p, e)) continue;
    Seen& f = foes[e.id];
    if (!e.alive || (e.gm & GMB_GHOST)) { f.now = false; continue; }
    // (in a tank: nothing for a rifle. Whoever has a rocket for it goes for that first)
    const bool rides = e.ride != 255, rocket = p.slot[ZAP_SLOT].item == guns.rpg && p.slot[ZAP_SLOT].mag + p.slot[ZAP_SLOT].spare > 0;
    if (e.shut && !rocket) { f.now = false; continue; }
    vec3 d = e.p + vec3(0, e.eye() * 0.8f, 0) - eye;
    float l = length(d), c = dot(d / std::max(l, 0.01f), way_);
    // (from the corner of his eye only what is near or moving; past that nothing)
    const float far_ = p.kit.klass == 3 ? 420.0f : 130.0f;
    bool in = l < far_ && (c > 0.42f || (l < 5 && c > -0.2f) || (f.now && c > 0.1f)), sees = in && l < far_ * m.light(e.p) * (f.now ? 1.5f : 1) && (!m.war.on() || m.war.leaves(eye, e.p + vec3(0, 1, 0)) < (f.now ? 1.1f : 0.75f)) && m.sees(p, e);   // (in the dark he knows them only when they are near, or once he has them)
    if (sees) {
      if (!f.now) f.since = t;
      f.now = true; f.t = t; f.p = e.p; f.v = e.v;
      float s = 60 - l + (rides && rocket ? 45 : 0) + (e.id == target ? 14 : 0) + (p.lastFoe == e.id && p.hurtT < 2 ? 16 : 0) + (100 - e.hp) * 0.08f;
      if (s > best) best = s, pick = e.id;
    } else f.now = false;
  }
  // whom one of his has marked: he knows where that one is
  for (auto& e : m.pl) if (e.id < 128 && e.spotT > 0 && m.known(e, p.id) && m.foes(p, e) && !foes[e.id].now && t - foes[e.id].t > 1.2f && dist(e.p, p.p) < 70) { Seen& f = foes[e.id]; f.p = e.p; f.v = e.v; f.t = t; }
  // whoever struck him: he knows whence
  if (p.hurtT < 0.2f && p.lastFoe != NOONE && !foes[p.lastFoe].now) { Seen& f = foes[p.lastFoe]; f.p = m.pl[p.lastFoe].p + vec3(rng.gauss(), 0, rng.gauss()) * 1.5f; f.t = t - 0.4f; hasGoal = hasGoal && !holding; }
  if (pick != NOONE || p.hurtT < 0.3f) quietT = t;
  if (pick != target) {
    if (pick != NOONE) {
      float l = dist(p.p, m.pl[pick].p), c = dot(normalize(m.pl[pick].p + vec3(0, 1.2f, 0) - eye), way_);
      // (how long it takes him to know what he sees)
      reactT = mixf(0.46f, 0.18f, skill) + l * 0.003f + (1 - sat(c)) * 0.28f + (m.pl[pick].st != STANDS_UP ? 0.12f : 0) + (1 - m.light(m.pl[pick].p)) * 0.5f + rng.f(0, 0.14f);
      if (foes[pick].t - lostT < 1.2f && lostT > 0) reactT *= 0.4f;
      burst = 0; rest = 0;
    } else lostT = t;
    target = pick;
  }
}
// the places worth a look: he has been to one when he stands near it and sees it. His mates tell him of theirs
void BotMind::sweep(Match& m, Player& p) {
  float t = (float)m.time;
  if (been.size() != m.places.size()) been.assign(m.places.size(), -99.0f);
  for (size_t k = 0; k < m.places.size(); k++) {
    vec3 q = m.places[k] + vec3(0, 1.1f, 0);
    float d = dist(q, p.eyeAt());
    if (d > 15 || t - been[k] < 1 || (d > 4 && dot(normalize(q - p.eyeAt()), lookDir(yaw, 0)) < 0.3f) || !m.world.clear(p.eyeAt(), q)) continue;
    been[k] = t;
    if (m.def.mode != M_FFA) for (auto& o : m.minds) if (o.get() != this && m.pl[o->who].team == p.team && o->been.size() == been.size()) o->been[k] = std::max(o->been[k], t - 3);
  }
}

// ---------------------------------------------------------------- where he goes
bool BotMind::go(Match& m, Player& p, vec3 to) {
  way.clear(); at = 0;
  goal = to;
  hasGoal = m.nav.path(p.p, to, way, m.war.on() ? 9000 : 26000, temper == 0 && skill > 0.5f ? nullptr : &rng) || way.size() > 1;
  holding = false; stuckT = 0;
  return hasGoal;
}
// somewhere near where whoever is at `from` does not see him
bool BotMind::cover(Match& m, Player& p, vec3 from) {
  vec3 r, best;
  float bs = 1e9f;
  for (int i = 0; i < 12; i++) {
    if (!m.nav.random(rng, p.p, 11, r) || dist(r, p.p) < 1.5f || m.world.clear(from, r + vec3(0, 1.3f, 0))) continue;
    float s = dist(r, p.p) - 0.5f * dist(r, from);
    if (s < bs) bs = s, best = r;
  }
  return bs < 1e8f && go(m, p, best);
}
// somewhere he is not seen from `foe`, and a step to the side of it where he is
bool BotMind::corner(Match& m, Player& p, vec3 foe) {
  vec3 mark = foe + vec3(0, 1.25f, 0), hide = p.p, bestPeek;
  float bs = 1e9f;
  bool hidden = !m.world.clear(mark, p.eyeAt());
  if (hidden) hide = p.p;
  else {
    auto consider = [&](vec3 r) {
      if (dist(r, p.p) < 1.3f || std::fabs(r.y - p.p.y) > 2.4f || !m.world.fits(r + vec3(0, 0.05f, 0), 0.32f, 1.55f)) return;
      if (m.world.clear(mark, r + vec3(0, 1.2f, 0))) return;
      float s = dist(r, p.p) + 0.12f * dist(r, foe);
      if (s < bs) bs = s, hide = r;
    };
    for (int i = 0; i < 24; i++) { vec3 r; if (m.nav.random(rng, p.p, 22, r)) consider(r); }
    for (float rad = 2.6f; rad <= 16.0f; rad += 2.2f) {
      float a0 = rng.f() * TAU;
      for (int k = 0; k < 10; k++) {
        float a = a0 + k * TAU / 10;
        vec3 r = p.p + vec3(std::sin(a) * rad, 0.0f, std::cos(a) * rad);
        r.y = m.world.ground(r.x, r.z, p.p.y + 1.4f, 0.45f);
        if (!m.nav.line(p.p, r)) continue;
        consider(r);
      }
    }
    if (bs > 1e8f) return false;
  }
  vec3 away = hide - foe; away.y = 0;
  if (length2(away) < 0.01f) away = lookDir(p.yaw, 0);
  away = normalize(away);
  vec3 side = cross(away, vec3(0, 1, 0));
  float best = 1e9f;
  for (int s = -1; s <= 1; s += 2) for (float d = 0.7f; d <= 3.4f; d += 0.55f) {
    vec3 q = hide + side * (d * (float)s);
    q.y = m.world.ground(q.x, q.z, hide.y + 0.6f, 0.3f);
    if (!m.nav.line(hide, q) || !m.world.fits(q + vec3(0, 0.05f, 0), 0.32f, 1.7f)) continue;
    if (!m.world.clear(mark, q + vec3(0, 1.35f, 0))) continue;
    if (m.world.clear(mark, hide + vec3(0, 1.2f, 0)) && d < 1.2f) continue;
    if (d < best) best = d, bestPeek = q;
  }
  if (best > 1e8f) {
    // (no side step: a pace back toward them, once the wall no longer hides him)
    for (float d = 0.6f; d <= 3.2f; d += 0.5f) {
      vec3 q = hide - away * d;
      q.y = m.world.ground(q.x, q.z, hide.y + 0.6f, 0.3f);
      if (!m.nav.line(hide, q) || !m.world.clear(mark, q + vec3(0, 1.35f, 0))) continue;
      bestPeek = q; best = d; break;
    }
  }
  if (best > 1e8f) {
    bestPeek = hide - away * 1.15f;
    bestPeek.y = m.world.ground(bestPeek.x, bestPeek.z, hide.y + 0.6f, 0.3f);
  }
  hideAt = hide; peekAt = bestPeek; peekFoe = foe;
  return true;
}
void BotMind::peeking(Match& m, Player& p, Cmd& c) {
  float t = (float)m.time;
  static float told = -9;
  if (t > told + 2.5f) { told = t; logf("bot: cover and peek"); }
  vec3 to = peekStep == 1 || peekStep == 2 || peekStep == 4 ? hideAt : peekAt;
  if (peekStep == 2) {
    c.free = false; c.b |= BT_CROUCH;
    if (t > peekUntil) { peekStep = 3; peekUntil = t + rng.f(0.7f, 1.3f); if (!go(m, p, peekAt)) peekStep = 0; }
  } else {
    if (!hasGoal || dist(goal, to) > 0.7f) go(m, p, to);
    walk(m, p, c, true);
    if (peekStep == 1 && dist(p.p, to) > 4.0f && p.stamina > 16 && p.ground) c.b |= BT_SPRINT;
    if (dist(p.p, to) < 0.85f) {
      hasGoal = false; way.clear();
      if (peekStep == 1) { peekStep = 2; peekUntil = t + rng.f(0.35f, 0.8f); }
      else if (peekStep == 3) { peekStep = 4; peekUntil = t + rng.f(0.45f, 0.9f); hasGoal = false; }
      else if (peekStep == 4 && t > peekUntil) peekStep = 0;
      else if (peekStep == 4) c.b |= BT_CROUCH;
    }
  }
  if (peekStep == 3 && m.world.clear(p.eyeAt(), peekFoe + vec3(0, 1.2f, 0))) {
    sight(m, p, peekFoe, {}, 1.15f, aimAt == NOONE);
    trigger(m, p, c, peekFoe, 1.15f, true);
    c.b |= BT_AIM; adsHold = t + 0.8f;
  } else {
    vec3 q = peekFoe + vec3(0, 1.25f, 0) - p.eyeAt();
    wantYaw = std::atan2(-q.x, -q.z); wantPitch = std::atan2(q.y, std::max(0.4f, std::hypot(q.x, q.z)));
    if (peekStep == 2 || peekStep == 4) { c.b |= BT_AIM; adsHold = t + 0.8f; }
  }
}
// (of the side that has to undo it, whoever is nearest: he sees to it, the others see to those who would keep him from it)
static bool undoes(const Match& m, const Player& p) {
  if (m.bomb.s != Match::Bomb::ARMED || p.team == m.attackers) return false;
  float d = dist(p.p, m.bomb.p);
  for (auto& q : m.pl) if (q.used && q.alive && q.team == p.team && q.id != p.id) { float e = dist(q.p, m.bomb.p); if (e < d || (e == d && q.id < p.id)) return false; }
  return true;
}
// after them: where he last knew one to be, where it was loud, and else where nobody has looked for the longest. The longer it stays quiet, the surer he
// gets where the last of them has to be
bool BotMind::hunt(Match& m, Player& p) {
  if (m.war.on()) { march(m, p); return hasGoal; }
  float t = (float)m.time;
  int near_ = NOONE;
  float bd = 1e9f;
  for (auto& e : m.pl) if (e.used && e.alive && e.id < 128 && m.foes(p, e)) { Seen& f = foes[e.id]; if (t - f.t < 11 && dist(p.p, f.p) > 2.5f) { float d = dist(p.p, f.p) + (t - f.t) * 3; if (d < bd) bd = d, near_ = e.id; } }
  if (near_ != NOONE && rng.chance(0.9f)) {
    Seen& f = foes[near_];
    vec3 q = f.p + f.v * std::min(1.2f, t - f.t);
    // (straight at them, or round the side)
    if (temper == 2 || temper == 3 || rng.chance(0.3f)) { vec3 d = normalize(vec3(q.x - p.p.x, 0, q.z - p.p.z)), sd = cross(d, vec3(0, 1, 0)) * (rng.chance(0.5f) ? 9.0f : -9.0f); vec3 r; if (m.nav.random(rng, q + sd, 5, r)) q = r; }
    if (go(m, p, q)) { watch = f.p + vec3(0, 1.3f, 0); hasWatch = true; return true; }
  }
  if (t - heardT < 8 && dist(p.p, heardAt) > 4 && rng.chance(0.75f)) { vec3 r; if (m.nav.random(rng, heardAt, 5, r) && go(m, p, r)) return true; }
  if (t > hunchT) {
    hunchT = t + rng.f(5, 8.5f);
    float quiet = t - quietT;
    if (quiet > 9) {
      int e_ = NOONE;
      float d_ = 1e9f;
      for (auto& e : m.pl) if (e.used && e.alive && m.foes(p, e)) { float d = dist(e.p, p.p) * rng.f(0.7f, 1.3f); if (d < d_) d_ = d, e_ = e.id; }
      vec3 r;
      if (e_ != NOONE && m.nav.random(rng, m.pl[e_].p, std::max(5.0f, 30 - quiet * 0.9f), r) && go(m, p, r)) return true;
    }
  }
  int best = -1;
  float bs = -1e9f;
  for (size_t k = 0; k < m.places.size() && k < been.size(); k++) {
    float d = dist(m.places[k], p.p), s = std::min(70.0f, t - been[k]) - d * 0.75f + rng.f(0, 14);
    if (d < 5) continue;
    if (m.def.mode != M_FFA) for (auto& o : m.minds) if (o.get() != this && o->hasGoal && m.pl[o->who].alive && m.pl[o->who].team == p.team && dist(o->goal, m.places[k]) < 8) s -= 16;
    if (s > bs) bs = s, best = (int)k;
  }
  if (best >= 0) { been[best] = std::max(been[best], t - 40); if (go(m, p, m.places[best])) return true; }
  vec3 r;
  return m.nav.random(rng, p.p, 26, r) && go(m, p, r);
}
void BotMind::choose(Match& m, Player& p) {
  if (m.war.on()) { march(m, p); return; }
  const Json& a = m.arena();
  float t = (float)m.time, lv = m.level();
  auto P = [&](const Json& q) { return vec3(q[0].f(), lv + 0.1f, q[1].f()); };
  // (how long he stays where he comes to: whoever camps, long; anybody else for a look round)
  auto hold = [&](float secs, vec3 at_, bool see = true) { holdT = camps ? secs : std::min(secs, rng.f(0.3f, 1.8f)); watch = at_; hasWatch = see; };
  hasWatch = false;
  holdT = camps ? rng.f(3, 8) : rng.f(0, 0.9f);
  if (m.rounds_()) {
    const Json& b = a["bomb"];
    const auto& B = m.bomb;
    int side = p.team == m.attackers ? 0 : 1, mates = 0, mine = 0, theirs = 0;
    for (auto& q : m.pl) if (q.used && q.alive) { if (q.team != p.team) theirs++; else { if (q.id < p.id) mine++; mates++; } }
    // (one left of either side: that is what there is to do now)
    bool last = mates == 1 || theirs <= 1;
    if (side == 0) {
      // (it lies where the round began: one of them stays by it and sees whether anybody wants it, the others are off)
      if (B.s == Match::Bomb::LIES && B.fresh) { if (p.id == B.taker || last) { vec3 q = B.p + normalize(vec3(p.p.x - B.p.x, 0, p.p.z - B.p.z) + vec3(0.001f, 0, 0)) * 1.1f; if (go(m, p, q)) { hold(9, B.p); holdT = 1.2f; return; } } }
      else if (B.s == Match::Bomb::LIES && (last || mine % 3 == 0 || dist(p.p, B.p) < 18)) { if (go(m, p, B.p)) return; }
      if (B.s == Match::Bomb::ARMED) {
        const Json& keep = b["plan"][B.site]["keep"];
        const Json& k = keep[(size_t)rng.i(0, std::max(0, (int)keep.size() - 1))];
        vec3 q{k[0].f(), k[4].f() > 0 ? a["up"]["y"].f(lv) : lv, k[1].f()};
        if (go(m, p, q)) { hold(rng.f(8, 20), {k[2].f(), lv + 1.2f, k[3].f()}); if (!camps) holdT = rng.f(1.5f, 4.5f); return; }
      }
      int s = (int)((m.def.seed + m.round) % 2);
      if (!p.bomb && mine % 4 == 3) s ^= 1;
      const Json& site = b["sites"][s];
      vec3 to{site["x"].f(), lv, site["z"].f()};
      if (p.bomb && dist(p.p, to) < 2.4f) return;
      if (!p.bomb && (last || t - roundT > 45 || (mine % 4 == 2 && t - roundT > 14)) && hunt(m, p)) return;
      if (!p.bomb) to += vec3(rng.f(-6, 6), 0, rng.f(-6, 6));
      // by one of the ways there is, the first time
      const Json& ways = b["plan"][s]["ways"];
      if (!p.bomb && ways.size() && dist(p.p, to) > 30 && rng.chance(0.7f)) { const Json& w = ways[(size_t)(job % (int)ways.size())]; const Json& last_ = w[w.size() - 1]; if (go(m, p, P(last_))) { hold(rng.f(1, 5), to + vec3(0, 1.2f, 0)); return; } }
      go(m, p, to);
      hold(rng.f(2, 6), to + vec3(0, 1.2f, 0));
      return;
    }
    if (B.s == Match::Bomb::ARMED) {
      if (undoes(m, p)) { if (go(m, p, B.p)) return; }
      vec3 r;
      for (int i = 0; i < 8; i++) if (m.nav.random(rng, B.p, 9, r) && dist(r, B.p) > 2.5f && m.world.clear(r + vec3(0, 1.4f, 0), B.p + vec3(0, 0.8f, 0)) && go(m, p, r)) { hold(rng.f(3, 8), r + (r - B.p) * 3 + vec3(0, 1.3f, 0)); return; }
      if (go(m, p, B.p)) return;
    }
    // (some go out from the first on, the others when nothing has come for a while)
    if ((last || (!camps && (mine % 3 == 2 || t - roundT > 26 + 7 * (mine % 4)))) && hunt(m, p)) return;
    int s = mine % 2;
    if (heardT > t - 8 && rng.chance(0.4f)) { if (go(m, p, heardAt)) { hold(rng.f(2, 5), heardAt); return; } }
    const Json& hs = b["plan"][s]["hold"];
    // (each time another of them: he goes his rounds)
    const Json& k = hs[(size_t)((mine / 2 + job++) % std::max(1, (int)hs.size()))];
    vec3 q{k[0].f(), k[4].f() > 0 ? a["up"]["y"].f(lv) : lv, k[1].f()};
    if (go(m, p, q)) { hold(rng.f(12, 26), {k[2].f(), lv + 1.3f, k[3].f()}); if (!camps) holdT = rng.f(1.5f, 5); }
    return;
  }
  // ---- a place to shoot from, up high
  const Json& up = a["up"]["spots"];
  if (up.size() && rng.chance(temper == 3 ? 0.4f : camps ? 0.45f : 0.06f)) {
    const Json& k = up[(size_t)rng.i(0, (int)up.size() - 1)];
    if (go(m, p, {k[0].f(), a["up"]["y"].f(lv), k[1].f()})) { hold(rng.f(8, 24), {k[2].f(), lv + 1.3f, k[3].f()}); return; }
  }
  // ...or right on top of the house, at a hole down into it
  const Json& roof = a["top"]["spots"];
  if (roof.size() && rng.chance(temper == 3 ? 0.14f : 0.03f)) {
    const Json& k = roof[(size_t)rng.i(0, (int)roof.size() - 1)];
    if (go(m, p, {k[0].f(), a["top"]["y"].f(lv), k[1].f()})) { hold(rng.f(8, 20), {k[2].f(), lv + 1.3f, k[3].f()}); return; }
  }
  if (camps && a["posts"].size() && rng.chance(0.7f)) {
    const Json& posts = a["posts"];
    const Json& j = posts[(size_t)rng.i(0, (int)posts.size() - 1)];
    if (go(m, p, {j["x"].f(), j["y"].f(lv), j["z"].f()})) { hold(rng.f(6, 18), {}, false); return; }
  }
  hunt(m, p);
}
void BotMind::walk(Match& m, Player& p, Cmd& c, bool fight) {
  float t = (float)m.time;
  if (!hasGoal) return;
  while (at < way.size()) {
    vec3 d = way[at].p - p.p;
    float l = std::hypot(d.x, d.z);
    if (l < (at + 1 < way.size() ? 0.42f : 0.55f) && std::fabs(d.y) < 1.3f) at++; else break;
  }
  if (at >= way.size()) { holding = true; hasGoal = false; holdT += t; return; }
  // (the way goes on over his head: he has come down off it. Another one, from where he is now)
  if (p.ground && way[at].p.y - p.p.y > 1.5f && std::hypot(way[at].p.x - p.p.x, way[at].p.z - p.p.z) < (way[at].p.y - p.p.y) * 0.7f && t > againT) {
    againT = t + 0.7f;
    float until = holdT;
    bool see = hasWatch;
    if (!go(m, p, vec3(goal)) || at >= way.size()) { hasGoal = false; nextGoal = 0; return; }
    holdT = until; hasWatch = see;
  }
  const WayPoint& w = way[at];
  vec3 d = w.p - p.p;
  float l = std::hypot(d.x, d.z);
  // (over the place he is to come down on, and something still holds him up, a rail, an edge: on, the way he came or the way he goes next, till he falls)
  if (l < 0.6f && p.ground && p.p.y - w.p.y > 1.3f) {
    vec3 e = at > 0 && t - stuckT < 0.8f ? w.p - way[at - 1].p : at + 1 < way.size() && t - stuckT < 1.6f ? way[at + 1].p - w.p : lookDir(p.yaw, 0);
    e.y = 0;
    if (length2(e) > 0.01f) d = w.p + normalize(e) * 1.2f - p.p;
  }
  c.free = true; c.way = std::atan2(-d.x, -d.z);
  const float s_ = t - stuckT;
  // (on top of something no way leads over: straight off it, one way, until he is down)
  if (t < offT) { c.way = offWay; l = 9; if (!m.world.fits(p.p + lookDir(offWay, 0) * 0.3f, 0.3f, 1.75f)) c.b |= BT_CROUCH; if (p.p.y < offY - 0.5f) offT = 0; }
  else if (p.ground && t > nextOff) {
    nextOff = t + 0.4f;
    int n = m.nav.nodeAt(p.p, 0.6f);
    if (n < 0 || p.p.y - m.nav.place(n).y > 0.75f) {
      // (the way there is least to go, of eight: to where one comes down)
      float bl = 1e9f, a0 = rng.f() * TAU;
      for (int k = 0; k < 8; k++) {
        float a = a0 + k * TAU / 8;
        for (float q = 0.4f; q < 5; q += 0.4f) {
          vec3 e = p.p + lookDir(a, 0) * q;
          if (!m.world.fits(e + vec3(0, 0.05f, 0), 0.3f, 1.15f)) break;
          if (m.world.ground(e.x, e.z, p.p.y, 0.25f) < p.p.y - 0.6f) { if (q < bl) bl = q, offWay = a; break; }
        }
      }
      if (bl < 99) { offT = t + 0.35f + bl / 3.0f; offY = p.p.y; c.way = offWay; l = 9; }
    }
  }
  // (not in one another's shadow: a step aside from whoever goes there too, and he does not tread on the heels of the one before him)
  if (l > 0.5f && !(w.how & 3)) {
    vec3 off, dir = lookDir(c.way, 0);
    bool behind = false;
    for (auto& q : m.pl) {
      if (!q.used || !q.alive || q.id == p.id || std::fabs(q.p.y - p.p.y) > 1.2f) continue;
      vec3 e = p.p - q.p;
      e.y = 0;
      float g_ = length(e);
      if (g_ > 1.9f || g_ < 1e-3f) continue;
      off += e / g_ * ((1.9f - g_) / 1.9f);
      if (g_ < 1.5f && dot(e, dir) < -0.6f * g_ && dot(q.v, dir) > 1 && !fight) behind = true;
    }
    off -= dir * dot(off, dir);
    if (length2(off) > 0.01f) { vec3 to = normalize(dir + off * 0.9f); if (m.nav.line(p.p, p.p + to * 0.9f)) c.way = std::atan2(-to.x, -to.z); }
    if (behind && s_ < 0.4f) { c.free = false; return; }
  }
  if (w.how & 2 || (at + 1 < way.size() && way[at + 1].how & 2 && l < 1)) c.b |= BT_CROUCH;
  if (w.how & 1 && l < 1.15f && p.ground && !(p.was & BT_JUMP)) c.b |= BT_JUMP;
  if (w.how & 1 && !p.ground) c.b |= BT_JUMP;
  // (he runs unless somebody may be just round there; whoever runs from something runs anyway)
  bool calm = !fight && t - heardT > 1.6f && p.hurtT > 2, near_ = false;
  if (!fight) for (auto& f : foes) if (t - f.t < 6 && dist(f.p, p.p) < 13) { near_ = true; break; }
  if (((calm && !near_) || (temper == 0 && !fight && !near_) || t < fleeT) && p.stamina > 12 && l > 1.4f && !(w.how & 3) && !low && p.useT <= 0) c.b |= BT_SPRINT;
  // (nothing doing: over it, round it, another way)
  if (dist(vec3(p.p.x, 0, p.p.z), vec3(lastPos.x, 0, lastPos.z)) > 0.4f) { lastPos = p.p; stuckT = t; }
  if (stuckT == 0) stuckT = t;
  float s = t - stuckT;
  if (s > 0.45f && !(p.was & BT_JUMP) && p.ground) c.b |= BT_JUMP;
  if (s > 0.9f) c.way += std::sin(t * 3 + who) * 1.2f;
  if (s > 2.2f) { m.nav.shun(w.p); hasGoal = false; way.clear(); stuckT = t; nextGoal = 0; }   // (it does not go there, whatever the map says: round it, for a while)
}

// ---------------------------------------------------------------- his aim
// where he means to point it. What he sees is a moment old; he puts the sight there, off by more the further it had to go, sees that it is off and does
// it again a few times a second. Between that his hand goes on the way they were going. The gun climbs, and he holds some of it down, late
void BotMind::sight(Match& m, Player& p, vec3 foe, vec3 v, float h, bool anew) {
  if (anew) { for (auto& q : trail) q = foe - v * 0.1f; aimT = 0; holdYaw = holdPitch = 0; aimOffYaw = aimOffPitch = 0; baseYaw = yaw; basePitch = pitch; }
  trail[trailAt++ & 31] = foe;
  int late = (int)(mixf(14, 6, skill));
  auto was = [&](int k) { return trail[(trailAt - 1 - std::min(k, 31)) & 31]; };
  vec3 eye = p.eyeAt(), old = was(late), goes = (old - was(std::min(31, late + 8))) * (60.0f / 8);
  if (late + 8 > 31) goes = v;
  float l = std::max(1.0f, dist(old, p.p));
  const GunDef* d = guns.of(p.held().item);
  float ahead = late * TICK * 0.85f + (d && d->speed < 200 ? l / d->speed : 0);
  vec3 q = old + goes * ahead + vec3(0, h, 0) - eye;
  float y = std::atan2(-q.x, -q.z), x = std::atan2(q.y, std::hypot(q.x, q.z));
  // (the sight follows them; it does not jump to a new guess)
  float follow = ease(mixf(4.6f, 8.5f, skill), TICK);
  baseYaw = wrapA(baseYaw + wrapA(y - baseYaw) * follow);
  basePitch += (x - basePitch) * follow;
  if ((aimT -= TICK) <= 0) {
    aimT = mixf(0.7f, 0.42f, skill);
    float far = std::min(1.0f, std::hypot(wrapA(y - yaw), x - pitch));
    float wild = (mixf(0.014f, 0.005f, skill) + mixf(0.038f, 0.016f, skill) * far + mixf(0.06f, 0.028f, skill) / std::max(4.0f, l))
               * (1 + std::min(0.45f, length(goes) * 0.05f) + std::min(0.35f, length(p.v) * 0.03f)) * (p.hurtT < 0.4f ? 1.18f : 1) * (p.aiming ? 0.62f : 1);
    swingYaw = rng.gauss() * wild; swingPitch = rng.gauss() * wild * 0.5f;
  }
  float settle = ease(2.4f, TICK);
  aimOffYaw += (swingYaw - aimOffYaw) * settle; aimOffPitch += (swingPitch - aimOffPitch) * settle;
  // (a hand is never still, and the drift stays small)
  float th = ease(1.2f, TICK), kick = std::sqrt(2 * 1.2f * TICK), shake = mixf(0.0032f, 0.0012f, skill) * (1 + std::min(0.45f, length(p.v) * 0.06f)) * (p.aiming ? 0.45f : 1);
  driftYaw += -driftYaw * th + rng.gauss() * kick * shake; driftPitch += -driftPitch * th + rng.gauss() * kick * shake * 0.7f;
  if (d && !d->melee && !d->thrown) {
    float up = m.climbOf(p, *d, p.aiming) * grip, on = m.sideOf(p, *d, p.aiming) * grip * 0.55f, k = ease(mixf(5.5f, 11, skill), TICK);
    holdPitch += (up - holdPitch) * k; holdYaw += (on - holdYaw) * k;
  } else holdPitch = holdYaw = 0;
  wantYaw = baseYaw + aimOffYaw + driftYaw - holdYaw; wantPitch = basePitch + aimOffPitch + driftPitch - holdPitch;
}
// ...and when he pulls: as soon as it is about there, and then he lets it run, on them or beside them
void BotMind::trigger(Match& m, Player& p, Cmd& c, vec3 foe, float h, bool sees) {
  const GunDef* d = guns.of(p.held().item);
  if (!d || m.kindOf(p.held().item) != IK_GUN) { burst = 0; return; }
  vec3 q = foe + vec3(0, h, 0) - p.eyeAt();
  float l = length(q), y = std::atan2(-q.x, -q.z), x = std::atan2(q.y, std::hypot(q.x, q.z)), climb = m.climbOf(p, *d, p.aiming), side = m.sideOf(p, *d, p.aiming);
  float err = std::hypot(wrapA(yaw + side - y), pitch + climb - x), size = 0.30f / std::max(1.0f, l);
  bool scoped = d->hipSpread > 0, reaches = l < d->range * (d->pellets > 1 ? 0.62f : 0.95f);
  if (rest > 0) { rest -= TICK; return; }
  if (burst > 0) {
    burst -= TICK;
    // (it runs on past them; only when it points somewhere else altogether he lets go)
    if (err < 0.45f || !sees) { if (d->auto_ || !(p.was & BT_FIRE)) c.b |= BT_FIRE; }
    if (burst <= 0) rest = scoped ? rng.f(0.25f, 0.8f) : !d->auto_ ? rng.f(0.05f, 0.25f) : (l < 12 ? rng.f(0.05f, 0.22f) : rng.f(0.14f, 0.5f)) * mixf(1.5f, 0.85f, skill);
    return;
  }
  if (!sees || !reaches || reactT > 0) return;
  float close = scoped ? std::max(0.010f, size * 0.9f) : d->pellets > 1 ? std::max(0.05f, size * 1.4f) : std::max(mixf(0.075f, 0.035f, skill), size * 1.7f);
  if (err > close || (scoped && !p.aiming)) return;
  // how long: near by till it is empty, further off in bursts
  float run = l < 10 ? rng.f(0.7f, 2.0f) : l < 22 ? rng.f(0.40f, 1.2f) : l < 40 ? rng.f(0.22f, 0.65f) : rng.f(0.12f, 0.35f);
  burst = scoped ? 0.05f : d->pellets > 1 ? 0.05f : run * mixf(0.75f, 1.45f, nerve);
}
void BotMind::fightOn(Match& m, Player& p, Cmd& c, Player& foe) {
  float t = (float)m.time, l = dist(p.p, foe.p);
  const GunDef* d = guns.of(p.held().item);
  ItemKind k = m.kindOf(p.held().item);
  bool scoped = d && d->hipSpread > 0;
  // where to: the chest, and for a good one near enough now and then the head
  float h = foe.st == LIES_DOWN ? 0.3f : foe.st == CROUCHES ? 0.8f : skill > 0.7f && l < 25 && nerve > 0.5f ? 1.42f : 1.12f;
  if (!m.world.clear(p.eyeAt(), foe.p + vec3(0, h, 0))) h = foe.eye();
  // (a rocket at his feet, and as much higher as it falls on the way)
  if (p.held().item == guns.rpg) { if (m.world.clear(p.eyeAt(), foe.p + vec3(0, 0.3f, 0))) h = 0.35f; h += 1.5f * (l / 48) * (l / 48); }
  sight(m, p, foe.p, foe.v, h, aimAt != foe.id);
  aimAt = foe.id;
  reactT -= TICK;
  // ---- the weapon for it
  // (a heavy: a rocket now and then, not from too near. A sniper: somebody far off he marks for the others first)
  const Carry& tool = p.slot[ZAP_SLOT];
  if (t > nextTool && t > toolT && tool.item && reactT <= 0 && p.reloadT <= 0) {
    if (tool.item == guns.rpg && tool.mag > 0 && l > 13 && l < (foe.ride != 255 ? 130 : 75)) { nextTool = t + (foe.ride != 255 ? rng.f(3, 6) : rng.f(9, 22)); if (foe.ride != 255 || rng.chance(0.65f)) toolT = t + 3.4f; }
    if (tool.item == guns.spy && l > 26 && p.hurtT > 3 && foe.spotT <= 0) { nextTool = t + rng.f(8, 18); if (rng.chance(0.7f)) toolT = t + 2.8f; }
  }
  if (t < toolT && l > 9 && (tool.item == guns.rpg ? tool.mag > 0 : tool.item == guns.spy && foe.spotT <= 0 && p.hurtT > 0.6f)) { if (p.cur != ZAP_SLOT && p.switchT <= 0) c.slot = ZAP_SLOT; wantSlotT = t + 0.25f; }
  else if (p.cur == ZAP_SLOT && t > wantSlotT && p.useT <= 0) { c.slot = 0; wantSlotT = t + 0.6f; toolT = 0; }
  // (his submachine gun, if he has one: a sniper's when they are close, a heavy's when they are too far for the shotgun)
  if (k == IK_GUN && p.cur == 0 && d && (scoped ? l < 13 : d->pellets > 1 && l > 19) && t > wantSlotT && t > toolT)
    for (int s = 4; s < ZAP_SLOT; s++) if (p.slot[s].mag > 0 && m.kindOf(p.slot[s].item) == IK_GUN) { c.slot = s; wantSlotT = t + 1.6f; break; }
  if (k == IK_SPY) c.b |= BT_AIM;
  if (k != IK_GUN && k != IK_MELEE && t > wantSlotT && p.useT <= 0) { c.slot = 0; wantSlotT = t + 0.6f; }
  if (k == IK_MELEE && l > 3 && t > wantSlotT) { c.slot = p.slot[0].mag > 0 || p.slot[0].spare > 0 ? 0 : 1; wantSlotT = t + 0.6f; }
  if (k == IK_GUN && p.held().mag == 0 && l < 18 && p.cur == 0 && p.slot[1].mag > 0 && t > wantSlotT) { c.slot = 1; wantSlotT = t + 1.2f; }
  if (l < 1.9f && p.coolT <= 0 && reactT <= 0 && rng.chance(0.1f)) c.b |= BT_MELEE;
  if (k == IK_GUN && (l > 6 || scoped) && p.reloadT <= 0 && p.slideT <= 0) { c.b |= BT_AIM; adsHold = t + 0.9f; }
  trigger(m, p, c, foe.p, h, true);
  if (k == IK_MELEE && l < 2.2f && reactT <= 0 && p.coolT <= 0) c.b |= BT_FIRE;
  // ---- badly hurt, or nothing in it: out of their sight, and see to that there
  int med = kit(p);
  bool hurt = p.hp < (med >= 0 ? 46 : 26) && skill > 0.12f, bad = hurt || p.reloadT > 0.3f || (d && !d->melee && p.held().mag == 0);
  bool open = m.world.clear(foe.p + vec3(0, 1.25f, 0), p.eyeAt());
  if (peekStep == 0 && l > 6 && t > peekT && !camps && (bad || (open && l > 9 && l < 44 && !scoped) || (rest > 0.08f && l > 8 && l < 40 && !scoped))) {
    peekT = t + (bad ? rng.f(1.5f, 2.6f) : rng.f(2.8f, 4.8f));
    if (corner(m, p, foe.p)) {
      peekStep = 1; holdT = hurt && med >= 0 ? rng.f(2, 2.8f) : rng.f(0.45f, 1.1f);
      if (hurt && l > 9 && rng.chance(0.7f)) fleeT = t + rng.f(0.9f, 1.8f);
    }
  }
  if (peekStep) { peekFoe = foe.p; peeking(m, p, c); return; }
  if (l > 12 && l < 34 && !scoped && p.stamina > 18 && p.ground && p.reloadT <= 0 && open) {
    vec3 n = normalize(vec3(foe.p.x - p.p.x, 0, foe.p.z - p.p.z));
    if (m.nav.line(p.p, p.p + n * 1.2f)) { c.free = true; c.way = std::atan2(-n.x, -n.z); c.b |= BT_SPRINT; c.b &= ~BT_AIM; }
  }
  if (bad && hasGoal) { walk(m, p, c, true); return; }
  // ---- his feet: from side to side, down now and then
  if ((dodgeT -= TICK) <= 0) {
    dodgeT = rng.f(0.55f, 1.35f) * mixf(1.25f, 0.9f, skill);
    dodge = rng.chance(0.18f) ? 0 : rng.chance(0.5f) ? 1.0f : -1.0f;
    low = l > 12 && rng.chance(0.2f) && !scoped;
    if (scoped && p.aiming) dodge = rng.chance(0.75f) ? 0 : dodge;
  }
  // (a long way off, and it goes on: he does not stand there for it, he goes where he was going and shoots on the way)
  if (l > 22 && !scoped && t - foes[foe.id].since > (l > 40 ? 0.9f : 2.0f) && !camps) {
    if (!hasGoal && t > nextGoal) { nextGoal = t + rng.f(0.7f, 1.4f); hunt(m, p); }
    if (hasGoal) { walk(m, p, c, true); return; }
  }
  // (what he holds does not reach that far: nearer, by a way there is)
  if (float reach = k == IK_MELEE ? 2.0f : d ? d->range * (d->pellets > 1 ? 0.62f : 0.95f) : 99; l > reach) {
    if (!hasGoal && t > nextGoal) { nextGoal = t + rng.f(0.7f, 1.4f); go(m, p, foe.p); }
    if (hasGoal) { walk(m, p, c, true); return; }
  }
  vec3 fw = normalize(vec3(foe.p.x - p.p.x, 0, foe.p.z - p.p.z)), sd = cross(fw, vec3(0, 1, 0));
  float push_ = (k == IK_MELEE || (d && d->pellets > 1 && l > 7)) ? 1.0f : temper == 0 && l > 14 ? 0.7f : temper == 2 && l > 18 ? 0.35f : l < 5 ? -0.35f : 0;
  if (camps && l > 10) push_ = 0;
  vec3 mv = sd * dodge + fw * push_;
  if (length2(mv) > 0.01f) {
    // (not off an edge, not into a wall)
    vec3 n = normalize(mv), q2 = p.p + n * 0.9f;
    if (m.nav.line(p.p, q2)) { c.free = true; c.way = std::atan2(-n.x, -n.z); } else dodge = -dodge;
  }
  if (low) c.b |= BT_CROUCH;
}

// a medic, and one of his is down near by: him first. (One of us who is a medic too and right there is left to it for a while)
int BotMind::tends(Match& m, Player& p) {
  const float t = (float)m.time;
  if (!p.kit.medic || p.bomb) return NOONE;
  if (mend != NOONE && !m.saves(p, m.pl[mend])) mend = NOONE, mendT = 0;
  if (t < mendT) return mend;
  mendT = t + rng.f(0.25f, 0.45f);
  float best = 24;
  int k = NOONE;
  for (auto& q : m.pl) {
    if (!m.saves(p, q) || (q.id == mendBad && t < mendBadT)) continue;
    const float d = dist(p.p, q.fell) - (q.id == mend ? 4 : 0);
    // (is there time enough to get there)
    if (d > best || (q.helpedBy != p.id && d / 4.2f > DOWN_T - q.downT)) continue;
    bool others = false;
    for (auto& o : m.pl) if (o.id != p.id && m.saves(o, q)) { const float e = dist(o.p, q.fell); others |= o.bot ? e < d - 3 : e < 7 && q.downT < 5; }
    if (others) continue;
    best = d; k = q.id;
  }
  return mend = k;
}
const Thrown* BotMind::boxFor(const Match& m, const Player& p) const {
  const bool a = m.lacks(p, guns.ammobox), b = m.lacks(p, guns.plates);
  if (!a && !b) return nullptr;
  const Thrown* k = nullptr;
  float best = 14;
  for (auto& t : m.thrown) {
    if (!t.live || !(t.item == guns.ammobox ? a : t.item == guns.plates && b) || t.by == NOONE || (t.by != p.id && m.foes(m.pl[t.by], p)) || std::fabs(t.p.y - p.p.y) > 2.5f) continue;
    if (const float d = dist(t.p, p.p); d < best) best = d, k = &t;
  }
  return k;
}
// ---------------------------------------------------------------- C4: where one of them will come by, or onto a vehicle of theirs; and set off once they are at it
void BotMind::satchels(Match& m, Player& p, Cmd& c, bool fight) {
  const float t = (float)m.time;
  int s = -1;
  for (int k = 4; k < ZAP_SLOT; k++) if (p.slot[k].item == guns.c4) s = k;
  if (s < 0 || m.phase != Match::PLAY || p.actT > 0 || p.helpT > 0 || p.useT > 0 || p.bomb || p.ride != 255) { c4Want = 0; return; }
  if (t > c4T) {
    c4T = t + 0.10f;
    bool go = false;
    for (auto& b : m.thrown) {
      if (!b.live || !b.set || b.item != guns.c4 || b.by != p.id || b.goT > 0 || dist(b.p, p.p) < 6.4f) continue;
      for (auto& e : m.pl) if (e.used && e.alive && e.id < 128 && m.foes(p, e) && dist(e.p + vec3(0, 0.8f, 0), b.p) < 4.0f && (t - foes[e.id].t < 3 || rng.chance(0.08f + 0.14f * skill))) go = true;
      for (auto& q : m.craft) if (q.live() && nearCraft(q, b.p) < 2.4f) for (int w : q.who) if (w != NOONE && w < (int)m.pl.size() && m.foes(p, m.pl[w])) go = true;
    }
    if (go && !c4Go) c4GoT = t + rng.f(0.10f, 0.45f) * (1.3f - skill);
    c4Go = go;
  }
  if (c4Go && t > c4GoT && (!fight || (target != NOONE && dist(m.pl[target].p, p.p) > 9))) {
    if (p.cur != s) { if (p.switchT <= 0 && p.throwT < 0) c.slot = s; }
    else if (p.switchT <= 0 && p.coolT <= 0 && !(p.was & BT_AIM)) c.b |= BT_AIM;
    c.b &= ~(u32)BT_FIRE; wantSlotT = std::max(wantSlotT, t + 0.5f);
    return;
  }
  if (fight) { c4Want = 0; if (p.cur == s && p.throwT < 0 && p.switchT <= 0) c.slot = 0; return; }
  if (!c4Want && t > nextC4 && p.slot[s].spare > 0) {
    nextC4 = t + rng.f(0.5f, 1.0f);
    for (auto& q : m.craft) {
      if (!q.live() || dist(q.p, p.p) > 13 || dist(q.p, p.p) < 4 || q.foot().y > p.p.y + 3) continue;
      bool theirs = false;
      for (int w : q.who) theirs |= w != NOONE && w < (int)m.pl.size() && m.foes(p, m.pl[w]);
      if (!theirs || !m.world.clear(p.eyeAt(), q.p + vec3(0, 1.3f, 0))) continue;
      c4At = q.p + vec3(0, 1.0f, 0) + q.v * 0.55f; c4Want = 2;
    }
    // (one of theirs has gone behind something near by: after him with it)
    if (!c4Want && p.ground && p.reloadT <= 0) for (auto& e : m.pl) {
      if (!e.used || !e.alive || e.id >= 128 || !m.foes(p, e)) continue;
      const float ago = t - foes[e.id].t, l = dist(foes[e.id].p, p.p);
      if (ago < 0.4f || ago > 3 || l < 6.6f || l > 14 || std::fabs(foes[e.id].p.y - p.p.y) > 2.5f || !rng.chance(0.16f + 0.20f * skill)) continue;
      c4At = foes[e.id].p; c4Want = 2;
      break;
    }
    // (where he waits: before him, to the side somebody would come from)
    if (!c4Want && holding && !m.c4Out(p) && t - heardT > 1.0f && length2(p.v) < 0.1f && p.ground && p.reloadT <= 0 && rng.chance(0.30f + 0.35f * skill)) {
      const vec3 to = hasWatch ? watch : p.p + lookDir(yaw, 0) * 9, q{to.x - p.p.x, 0, to.z - p.p.z};
      if (const float l = length(q); l > 6) {
        c4At = p.p + q / l * clampv(l - 1, 6.6f, 9.5f);
        c4At.y = m.world.ground(c4At.x, c4At.z, p.p.y + 1, 0.1f);
        if (std::fabs(c4At.y - p.p.y) < 2.5f && m.world.clear(p.eyeAt(), c4At + vec3(0, 0.3f, 0))) c4Want = 1, holdT = std::max(holdT, t + 4);
      }
    }
    if (c4Want) c4Till = t + 3;
  }
  if (c4Want) {
    if (t > c4Till || p.slot[s].spare <= 0) c4Want = 0;
    else if (p.cur != s) { if (p.switchT <= 0 && p.throwT < 0) c.slot = s; wantSlotT = t + 2; }
    else {
      // (thrown so that it comes down there)
      const vec3 q = c4At - p.eyeAt();
      const float l = std::hypot(q.x, q.z), v = 11.5f, g = 13, rt = v * v * v * v - g * (g * l * l + 2 * q.y * v * v);
      wantYaw = std::atan2(-q.x, -q.z); wantPitch = rt > 0 ? std::atan2(v * v - std::sqrt(rt), g * l) - 0.10f : 0.55f;
      c.b &= ~(u32)(BT_FIRE | BT_AIM | BT_SPRINT);
      if (p.switchT <= 0 && p.throwT < 0 && p.coolT <= 0 && std::fabs(wrapA(yaw - wantYaw)) < 0.09f && std::fabs(pitch - wantPitch) < 0.09f && !(p.was & BT_FIRE)) { c.b |= BT_FIRE; c4Want = 0; wantSlotT = t + 1.0f; nextC4 = t + rng.f(6, 14); }
      return;
    }
  }
  if (p.cur == s && p.throwT < 0 && t > wantSlotT) c.slot = 0;
}
void BotMind::think(Match& m, Player& p) {
  Cmd& c = p.cmd;
  float t = (float)m.time;
  c.b = 0; c.free = false;
  if (!p.alive) { way.clear(); hasGoal = holding = false; target = aimAt = NOONE; peekStep = 0; yaw = p.yaw; pitch = 0; vy = vp = 0; quietT = t; lookReady = false; if (rng.chance(0.002f)) p.kit = m.kitFor(p.kit.klass, rng); return; }
  if (p.ride != 255) { crew(m, p, c); return; }
  if (p.aliveT < 0.05f) { boards = -1; yaw = p.yaw; pitch = 0; way.clear(); hasGoal = holding = false; nextGoal = 0; lastPos = p.p; stuckT = quietT = t; fleeT = 0; toolT = 0; nextTool = t + rng.f(4, 14); peekStep = 0; slideUntil = 0; lookReady = false; }
  if (t > nextLook) { nextLook = t + rng.f(0.08f, 0.14f); look(m, p); }
  if (t > nextSweep && !m.war.on()) { nextSweep = t + rng.f(0.4f, 0.6f); sweep(m, p); }
  Player* foe = target != NOONE ? &m.pl[target] : nullptr;
  bool fight = foe && foe->alive && foes[target].now;
  const Carry& h = p.held();
  const GunDef* d = guns.of(h.item);
  if (m.rounds_()) {
    // (the moment it is armed everybody thinks again; and whoever is to undo it does not stand about)
    bool lit = m.bomb.s == Match::Bomb::ARMED;
    if (m.phase == Match::WARMUP) goT = t;
    // (whoever was to see to the bomb has fallen before he got to it: the nearest of the others does)
    if (m.bomb.s == Match::Bomb::LIES && m.bomb.fresh && p.team == m.attackers && (m.bomb.taker == NOONE || !m.pl[m.bomb.taker].alive)) { m.bomb.taker = p.id; hasGoal = holding = false; nextGoal = 0; }
    if (lit && !litWas) { holding = hasGoal = false; nextGoal = t + rng.f(0.15f, 0.9f); }
    if (lit && holding && undoes(m, p)) { holding = false; nextGoal = 0; }
    litWas = lit;
    // (with a few seconds left he lets them shoot)
    if (fight && lit && m.bomb.t < 9 && p.actT > 0 && p.doing == 2) fight = false;
  }
  int med = kit(p);
  // (he runs for it: his back to them, till he is round a corner)
  if (fight && t < fleeT && hasGoal) { fight = false; low = false; }
  if (!fight && peekStep == 0 && target != NOONE && t - foes[target].t < 3.2f && t > peekT && dist(p.p, foes[target].p) < 42) {
    peekT = t + rng.f(1.4f, 2.4f);
    if (corner(m, p, foes[target].p)) peekStep = m.world.clear(p.eyeAt(), foes[target].p + vec3(0, 1.2f, 0)) ? 1 : 3;
  }
  if (peekStep && !fight) { peeking(m, p, c); static float told = -9; if (t > told + 2.0f) { told = t; logf("bot: cover and peek"); } }
  else if (fight) fightOn(m, p, c, *foe);
  else {
    low = false; aimAt = NOONE;
    // ---- at the bomb
    bool work = false;
    if (m.rounds_() && m.phase == Match::PLAY) {
      const auto& B = m.bomb;
      if (p.bomb) { const Json& s = m.arena()["bomb"]["sites"]; for (auto& q : s.list()) if (std::hypot(q["x"].f() - p.p.x, q["z"].f() - p.p.z) < 2.6f) work = true; }
      if (dist(p.p, B.p) < 1.6f && undoes(m, p)) work = true;
      // (it lies there: he takes it. In the first moments he leaves it to whoever is about, longer if one of us stands by it)
      if (B.s == Match::Bomb::LIES && p.team == m.attackers && dist(p.p, B.p) < 1.7f) {
        bool leaves = false;
        if (B.fresh) { float since = t - goT; leaves = since < B.waits; if (since < B.waits + 6) for (auto& q : m.pl) if (q.used && q.alive && !q.bot && q.team == p.team && dist(q.p, B.p) < 3.5f) leaves = true; }
        if (!leaves) c.b |= BT_USE;
      }
      if (work) { c.b |= BT_USE; hasGoal = false; wantPitch = -0.9f; wantYaw = yaw; if (B.s == Match::Bomb::ARMED) wantYaw = yawTo(p.p, B.p); }
    }
    // ---- one of his is down
    if (const int k = work ? NOONE : tends(m, p); k != NOONE) {
      const vec3 B = m.pl[k].fell;
      // (it is in his hands by the time he is there)
      if (dist(p.p, B) < 5 && p.useT <= 0 && p.throwT < 0) { if (p.cur != ZAP_SLOT && p.switchT <= 0) c.slot = ZAP_SLOT; wantSlotT = std::max(wantSlotT, t + 0.45f); }
      if (std::hypot(B.x - p.p.x, B.z - p.p.z) < 1.35f && std::fabs(B.y - p.p.y) < 1.1f) { work = true; hasGoal = holding = false; nextGoal = 0; c.b |= BT_USE; wantYaw = yawTo(p.p, B); wantPitch = -0.8f; }
      else if (t > mendGo) { mendGo = t + 0.8f; if (!hasGoal || dist(goal, B) > 0.8f) { if (go(m, p, B)) holdT = 0; else mendBad = k, mendBadT = t + 6, mend = NOONE; } }
      else if (holding) holding = false;
    }
    // ---- a box of ours near by, and he could do with what is in it: past it, on his way
    else if (!work && !p.bomb && t > lackT) if (const Thrown* b = boxFor(m, p)) {
      if (std::hypot(b->p.x - p.p.x, b->p.z - p.p.z) > LAY_R * 0.8f && t > mendGo) { mendGo = t + 0.8f; if (!hasGoal || dist(goal, b->p) > 0.8f) { if (go(m, p, b->p)) holdT = 0, holding = false; else lackT = t + 8; } }
    }
    if (!work) {
      if (holding && (t > holdT || p.hurtT < 0.3f)) { holding = false; nextGoal = 0; }
      // (a long way: the next stretch of it before this one is done, he does not stop between)
      if (boards < 0 && marching && hasGoal && at + 2 >= way.size() && std::hypot(goal.x - p.p.x, goal.z - p.p.z) < 5 && t > nextGoal) { nextGoal = t + 0.8f; march(m, p); }
      if (boards >= 0 && !toCraft(m, p, c)) boards = -1, hasGoal = holding = false;
      if (boards >= 0) {}
      else if (!hasGoal && !holding && t > nextGoal) { nextGoal = t + rng.f(0.25f, 0.6f); choose(m, p); }
      walk(m, p, c, false);
      // where he looks: at what he last saw, at what he watches, or the way he goes
      float bd = 6;
      int k = NOONE;
      for (auto& e : m.pl) if (e.used && e.alive && e.id < 128 && m.foes(p, e) && t - foes[e.id].t < bd && dist(foes[e.id].p, p.p) < 60) bd = t - foes[e.id].t, k = e.id;
      if (t < fleeT && hasGoal && at < way.size()) { vec3 q = way[at].p + vec3(0, 1.4f, 0) - p.eyeAt(); wantYaw = std::atan2(-q.x, -q.z); wantPitch = 0; }
      else if (k != NOONE && bd < 3.5f) {
        vec3 to = foes[k].p + foes[k].v * std::min(0.5f, bd) + vec3(0, 1.3f, 0), q = to - p.eyeAt();
        wantYaw = std::atan2(-q.x, -q.z); wantPitch = std::atan2(q.y, std::hypot(q.x, q.z));
        // (gone behind something: he goes on at the place for a moment, and some a little longer)
        if (bd < mixf(0.25f, 0.9f, nerve) && burst > 0) trigger(m, p, c, foes[k].p, 1.2f, false); else burst = 0;
        if (d && !d->melee && !d->thrown && dist(foes[k].p, p.p) > 11 && bd < 1.6f && !(c.b & BT_SPRINT) && p.reloadT <= 0) c.b |= BT_AIM;
      }
      else if (holding && hasWatch) { vec3 q = watch - p.eyeAt(); wantYaw = std::atan2(-q.x, -q.z) + 0.35f * std::sin(t * 0.7f + who); wantPitch = std::atan2(q.y, std::hypot(q.x, q.z)) * 0.8f; if (crouchT > 0) c.b |= BT_CROUCH; }
      else if (holding) { wantYaw = yaw + 0.035f * std::sin(t * 1.3f + who * 2.1f) * 1.6f; wantPitch = 0; }
      else if (at < way.size()) {
        size_t j = std::min(way.size() - 1, at + (dist(way[at].p, p.p) < 2.4f ? 1 : 0));
        vec3 q = way[j].p + vec3(0, 1.4f, 0) - p.eyeAt();
        wantYaw = std::atan2(-q.x, -q.z); wantPitch = clampv(std::atan2(q.y, std::max(1.0f, std::hypot(q.x, q.z))), -0.5f, 0.5f) * 0.7f;
        // (he looks to the sides as he goes, where somebody could be; not while he runs)
        if (t > glanceT) { glanceT = t + rng.f(0.9f, 1.8f); glanceWant = rng.chance(0.4f) ? rng.f(0.28f, 0.7f) * (rng.chance(0.5f) ? 1 : -1) : 0; }
        glance += (glanceWant - glance) * ease(2.4f, TICK);
        if (!(c.b & BT_SPRINT)) wantYaw += glance + 0.04f * std::sin(t * 0.7f + who * 1.7f);
      }
      crouchT = holding && camps && std::sin(t * 0.13f + who) > 0.2f ? 1 : 0;
      // ---- a moment to load, to change back, to take a shot, to throw something
      if (d && !d->melee && !d->thrown && h.mag < d->mag * 0.55f && h.spare > 0 && p.reloadT <= 0 && bd > 0.9f && burst <= 0 && !(p.was & BT_RELOAD)) c.b |= BT_RELOAD;
      // (patched up as soon as nobody has him in sight: he does not stop for it, unless he is round a corner already)
      bool ill = med >= 0 && p.hp < 58 && (bd > 0.8f || dist(foes[k].p, p.p) > 30);
      if (p.useT > 0) { fleeT = std::max(fleeT, t); }
      else if (ill) {
        if (p.cur != med) { if (t > wantSlotT && p.throwT < 0) { c.slot = med; wantSlotT = t + 0.5f; } }
        else if (p.switchT <= 0 && !(p.was & BT_FIRE)) c.b |= BT_FIRE;
      }
      else if (t > wantSlotT) {
        int want = p.slot[0].mag + p.slot[0].spare > 0 ? 0 : p.slot[1].mag + p.slot[1].spare > 0 ? 1 : 2;
        // (another rocket into it while it is quiet; a sniper who sits there looks about through his scope)
        const Carry& tool = p.slot[ZAP_SLOT];
        if (tool.item == guns.rpg && tool.mag == 0 && tool.spare > 0 && k == NOONE && t - heardT > 1) want = ZAP_SLOT;
        if (tool.item == guns.spy && holding && k == NOONE) { if (t > nextTool) nextTool = t + rng.f(12, 26), toolT = t + rng.f(3, 6); if (t < toolT) want = ZAP_SLOT; }
        if (p.cur != want && p.useT <= 0 && p.throwT < 0) { c.slot = want; wantSlotT = t + 1.0f; }
      }
      if (!ill && k != NOONE && t > nextNade && p.slot[3].spare > 0 && bd > 0.5f && bd < 3) {
        float l = dist(foes[k].p, p.p);
        if (l > 8 && l < 27 && rng.chance(0.012f + 0.01f * skill)) {
          nextNade = t + rng.f(9, 26);
          c.slot = 3; wantSlotT = t + 2.4f; peekT = t + 2;
        }
      }
      // ---- a charge where he waits, with nobody about: looking the way somebody would come from
      if (k == NOONE && holding && t > nextMine && t - heardT > 1.5f && length2(p.v) < 0.1f && p.ground && p.useT <= 0 && p.reloadT <= 0 && !p.bomb) {
        nextMine = t + rng.f(5, 12);
        for (int s = 4; s < SLOTS; s++) if ((guns.sets(p.slot[s].item) || p.slot[s].item == guns.insert) && p.slot[s].spare > 0 && rng.chance(0.35f + 0.4f * skill)) { c.slot = s; wantSlotT = t + 3.2f; holdT = std::max(holdT, t + 3.4f); break; }
      }
      // ---- a mechanic among his own: something for them, sooner when one of them needs it
      if (k == NOONE && t > nextLay && p.kit.lay[0] && m.phase == Match::PLAY && p.aliveT > 3 && t - heardT > 0.5f && p.ground && p.useT <= 0 && p.reloadT <= 0 && !p.bomb) {
        nextLay = t + rng.f(3, 7);
        for (int s = 4; s < ZAP_SLOT; s++) {
          const int it = p.slot[s].item;
          if (!guns.lays(it) || p.slot[s].spare <= 0 || (it == guns.plates && p.aliveT < 15)) continue;   // (plates not at the very start: nobody has been hit yet)
          int near = 0, need = m.lacks(p, it);
          for (auto& q : m.pl) if (q.used && q.alive && q.id != p.id && !m.foes(p, q) && dist(q.p, p.p) < 12) near++, need += m.lacks(q, it);
          bool there = false;
          for (auto& o : m.thrown) if (o.live && o.item == it && o.by != NOONE && (o.by == p.id || !m.foes(m.pl[o.by], p)) && dist(o.p, p.p) < 12) there = true;
          if (there || !need || !rng.chance(near ? 0.7f : 0.25f)) continue;
          c.slot = s; wantSlotT = t + 2.6f;
          break;
        }
      }
      if (guns.lays(h.item) && k == NOONE) { wantPitch = -0.45f; if (p.switchT <= 0 && p.throwT < 0 && p.coolT <= 0 && !(p.was & BT_FIRE)) c.b |= BT_FIRE; }
      if (h.item == guns.spy && p.switchT <= 0) c.b |= BT_AIM;
      if ((guns.sets(h.item) || h.item == guns.insert) && k == NOONE) { wantPitch = -0.35f; if (holding && hasWatch) wantYaw = yawTo(p.p, watch); if (p.switchT <= 0 && p.throwT < 0 && p.coolT <= 0 && std::fabs(wrapA(yaw - wantYaw)) < 0.2f && !(p.was & BT_FIRE)) c.b |= BT_FIRE; }
      if (m.kindOf(h.item) == IK_THROW && h.item != guns.c4 && !guns.placed(h.item) && p.switchT <= 0 && p.throwT < 0 && k != NOONE) {
        // (thrown so that it comes down there)
        vec3 q = foes[k].p - p.eyeAt();
        float l = std::hypot(q.x, q.z), v = 15.5f, g = 13, rt = v * v * v * v - g * (g * l * l + 2 * q.y * v * v);
        wantYaw = std::atan2(-q.x, -q.z);
        wantPitch = rt > 0 ? std::atan2(v * v - std::sqrt(rt), g * l) - 0.16f : 0.6f;
        if (std::fabs(wrapA(yaw - wantYaw)) < 0.08f && std::fabs(pitch - wantPitch) < 0.08f && !(p.was & BT_FIRE)) c.b |= BT_FIRE;
      }
      if (m.kindOf(h.item) == IK_THROW && h.item != guns.c4 && p.throwT < 0 && (guns.placed(h.item) ? k != NOONE || (t > wantSlotT && p.coolT <= 0) : k == NOONE && t > wantSlotT)) c.slot = 0;
    }
  }
  satchels(m, p, c, fight);
  // (a slide: he was running, and the crouch starts it)
  if (t < slideUntil) { c.b |= BT_CROUCH; c.b &= ~(BT_SPRINT | BT_AIM); }
  else if (p.sprinting && p.ground && p.slideT <= 0 && p.stamina > 12 && t > nextSlide && std::hypot(p.v.x, p.v.z) > 5.7f) {
    bool turn = false;
    if (hasGoal && at + 1 < way.size()) {
      vec3 a = way[at].p - p.p, b = way[at + 1].p - way[at].p;
      float la = std::hypot(a.x, a.z), lb = std::hypot(b.x, b.z);
      if (la > 0.2f && lb > 0.2f && (a.x * b.x + a.z * b.z) / (la * lb) < 0.72f && la < 7.5f) turn = true;
    }
    bool into = fight && foe && dist(p.p, foe->p) > 7 && dist(p.p, foe->p) < 26;
    bool run = (c.b & BT_SPRINT) || p.sprinting || (p.was & BT_SPRINT);
    if (run && (t < fleeT || turn || into || peekStep == 1 || (hasGoal && rng.chance(0.55f))) && rng.chance(0.16f + 0.08f * skill)) {
      c.b |= BT_CROUCH; c.b &= ~(BT_SPRINT | BT_AIM);
      slideUntil = t + 0.7f; nextSlide = t + rng.f(1.8f, 3.6f);
      static float told = -9;
      if (t > told + 2.0f) { told = t; logf("bot: slides, and others with him"); }
    }
  }
  if (c.b & BT_AIM) adsHold = std::max(adsHold, t + 0.35f);
  if (t < adsHold && p.slideT <= 0 && !(c.b & BT_SPRINT) && t >= slideUntil) c.b |= BT_AIM;
  // (the look goes where he means it, and the hand follows that, not every new angle at once)
  if (!lookReady) { lookYaw = yaw; lookPitch = pitch; lookReady = true; }
  float pace = fight || peekStep ? mixf(4.2f, 7.2f, skill) : t < fleeT ? 6.0f : 3.0f;
  lookYaw = wrapA(lookYaw + wrapA(wantYaw - lookYaw) * ease(pace, TICK));
  lookPitch += (wantPitch - lookPitch) * ease(pace, TICK);
  float K = fight || peekStep ? mixf(22, 48, skill) : 14, C = 2 * std::sqrt(K) * (fight || peekStep ? mixf(1.15f, 1.35f, skill) : 1.45f), ey = wrapA(lookYaw - yaw), ep = lookPitch - pitch;
  vy += (K * ey - C * vy) * TICK; vp += (K * ep - C * vp) * TICK;
  float most = fight || peekStep ? mixf(2.2f, 4.0f, skill) : t < fleeT ? 5.2f : 2.8f;
  vy = clampv(vy, -most, most); vp = clampv(vp, -most * 0.75f, most * 0.75f);
  yaw = wrapA(yaw + vy * TICK); pitch = clampv(pitch + vp * TICK, -1.4f, 1.4f);
  c.yaw = yaw; c.pitch = pitch;
}

void Match::skill(float s) { for (auto& q : minds) q->skill = sat(s), q->grip = sat(mixf(0.30f, 0.80f, q->skill)); }
void Match::bots() {
  // (what was fired since the last time is heard)
  for (; heard < ev.size(); heard++) { const Ev& e = ev[heard]; if (e.k == Ev::SHOT) for (auto& m : minds) if (m->who != e.who) m->heardShot(*this, pl[e.who], e.at, e.n ? 14.0f : 70.0f); }
  if (!craft.empty()) crews();
  for (auto& m : minds) { Player& p = pl[m->who]; if (!p.used) continue; if (p.alive && (frozen || (p.gm & (GMB_STILL | GMB_HELD)))) p.cmd.b = 0, p.cmd.free = false, p.cmd.slot = -1; else m->think(*this, p); }
  if (((int)(time * 60)) % 300 == 0) nav.calm(0.8f);
}

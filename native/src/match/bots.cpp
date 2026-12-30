#include "bots.h"

static float wrapA(float a) { return std::remainder(a, TAU); }
static float yawTo(vec3 a, vec3 b) { return std::atan2(a.x - b.x, a.z - b.z); }

void BotMind::begin(Match& m, Player& p) {
  rng = Rng((u64)p.id * 7717 + m.def.seed * 131 + 5);
  float r = rng.f();
  skill = sat(m.def.skill * 0.75f + r * 0.4f - 0.05f);
  temper = rng.i(0, 3);
  p.kit = Match::kitOf(p.name);
  if (p.kit.klass == 3) temper = 3; else if (temper == 3) temper = 0;   // (who carries a scope plays like it)
  p.card = rng.i(0, 9); p.pic = rng.i(0, 11); p.border = rng.i(0, 9);
}
void BotMind::newRound(Match& m) {
  way.clear(); hasGoal = holding = hasWatch = false; target = NOONE; job = rng.i(0, 5);
  for (auto& f : foes) f = {};
  heardT = -99;
  (void)m;
}
void BotMind::heardShot(Match& m, const Player& by, vec3 at, float loud) {
  const Player& p = m.pl[who];
  if (!p.alive || !m.foes(p, by)) return;
  float d = dist(p.p, at);
  if (d > loud) return;
  // (the nearer, the better he knows where it came from)
  float err = 1 + d * 0.16f * (1.2f - skill);
  heardAt = at + vec3(rng.gauss() * err, 0, rng.gauss() * err);
  heardT = (float)m.time;
  Seen& f = foes[by.id];
  if (!f.now && m.time - f.t > 1.0) { f.p = heardAt; f.v = {}; f.t = (float)m.time - 1.5f; }
  if (d < 22 && !holding && rng.chance(0.4f)) hasGoal = false;
}
void BotMind::heardDeath(Match& m, const Player& dead, int by) {
  if (dead.id < 128) foes[dead.id].now = false, foes[dead.id].t = -99;
  if (target == dead.id) target = NOONE;
  const Player& me = m.pl[who];
  if (by == who && me.alive) { nextGoal = std::min(nextGoal, (float)m.time + rng.f(0.3f, 1.4f)); }
  // (a mate falls near by: whoever did it is over there)
  else if (by != NOONE && me.alive && !m.foes(me, dead) && dist(me.p, dead.p) < 25 && m.foes(me, m.pl[by])) { Seen& f = foes[by]; if (m.time - f.t > 1) { f.p = m.pl[by].p + vec3(rng.gauss(), 0, rng.gauss()) * 3.0f; f.t = (float)m.time - 1; } }
}
// ---------------------------------------------------------------- what he sees
void BotMind::look(Match& m, Player& p) {
  vec3 eye = p.eyeAt(), way_ = lookDir(yaw, pitch);
  float best = -1e9f, t = (float)m.time;
  int pick = NOONE;
  for (auto& e : m.pl) {
    if (!e.used || e.id >= 128 || !m.foes(p, e)) continue;
    Seen& f = foes[e.id];
    if (!e.alive) { f.now = false; continue; }
    vec3 d = e.p + vec3(0, e.eye() * 0.8f, 0) - eye;
    float l = length(d), c = dot(d / std::max(l, 0.01f), way_);
    // (from the corner of his eye only what is near or moving; past that nothing)
    bool in = l < 130 && (c > 0.42f || (l < 5 && c > -0.2f) || (f.now && c > 0.1f)), sees = in && m.sees(p, e);
    if (sees) {
      if (!f.now) f.since = t;
      f.now = true; f.t = t; f.p = e.p; f.v = e.v;
      float s = 60 - l + (e.id == target ? 14 : 0) + (p.lastFoe == e.id && p.hurtT < 2 ? 16 : 0) + (100 - e.hp) * 0.08f;
      if (s > best) best = s, pick = e.id;
    } else f.now = false;
  }
  // whoever struck him: he knows whence
  if (p.hurtT < 0.2f && p.lastFoe != NOONE && !foes[p.lastFoe].now) { Seen& f = foes[p.lastFoe]; f.p = m.pl[p.lastFoe].p + vec3(rng.gauss(), 0, rng.gauss()) * 1.5f; f.t = t - 0.4f; hasGoal = hasGoal && !holding; }
  if (pick != target) {
    if (pick != NOONE) {
      float l = dist(p.p, m.pl[pick].p), c = dot(normalize(m.pl[pick].p + vec3(0, 1.2f, 0) - eye), way_);
      // (how long it takes him to know what he sees)
      reactT = mixf(0.42f, 0.15f, skill) + l * 0.003f + (1 - sat(c)) * 0.28f + (m.pl[pick].st != STANDS_UP ? 0.12f : 0) + rng.f(0, 0.12f);
      if (foes[pick].t - lostT < 1.2f && lostT > 0) reactT *= 0.4f;
      offX = rng.gauss() * (0.05f + 0.5f / std::max(6.0f, l)); offY = rng.gauss() * 0.03f;
      burst = 0; rest = 0;
    } else lostT = t;
    target = pick;
  }
}
// ---------------------------------------------------------------- where he goes
bool BotMind::go(Match& m, Player& p, vec3 to) {
  way.clear(); at = 0;
  goal = to;
  hasGoal = m.nav.path(p.p, to, way, 26000, temper == 0 && skill > 0.5f ? nullptr : &rng) || way.size() > 1;
  holding = false; stuckT = 0;
  return hasGoal;
}
// (of the side that has to undo it, whoever is nearest: he sees to it, the others see to those who would keep him from it)
static bool undoes(const Match& m, const Player& p) {
  if (m.bomb.s != Match::Bomb::ARMED || p.team == m.attackers) return false;
  float d = dist(p.p, m.bomb.p);
  for (auto& q : m.pl) if (q.used && q.alive && q.team == p.team && q.id != p.id) { float e = dist(q.p, m.bomb.p); if (e < d || (e == d && q.id < p.id)) return false; }
  return true;
}
void BotMind::choose(Match& m, Player& p) {
  const Json& a = m.arena();
  float t = (float)m.time, lv = m.level();
  auto P = [&](const Json& q) { return vec3(q[0].f(), lv + 0.1f, q[1].f()); };
  auto hold = [&](float secs, vec3 at_) { holdT = secs; watch = at_; hasWatch = true; };
  hasWatch = false;
  if (m.rounds_()) {
    const Json& b = a["bomb"];
    const auto& B = m.bomb;
    int side = p.team == m.attackers ? 0 : 1;
    int mates = 0, mine = 0;
    for (auto& q : m.pl) if (q.used && q.team == p.team) { if (q.id < p.id) mine++; mates++; }
    if (side == 0) {
      if (B.s == Match::Bomb::LIES && (mine % 3 == 0 || dist(p.p, B.p) < 18)) { if (go(m, p, B.p)) return; }
      if (B.s == Match::Bomb::ARMED) {
        const Json& keep = b["plan"][B.site]["keep"];
        const Json& k = keep[(size_t)rng.i(0, std::max(0, (int)keep.size() - 1))];
        vec3 q{k[0].f(), k[4].f() > 0 ? a["up"]["y"].f(lv) : lv, k[1].f()};
        if (go(m, p, q)) { hold(rng.f(8, 20), {k[2].f(), lv + 1.2f, k[3].f()}); return; }
      }
      int s = (int)((m.def.seed + m.round) % 2);
      if (!p.bomb && mine % 4 == 3) s ^= 1;
      const Json& site = b["sites"][s];
      vec3 to{site["x"].f(), lv, site["z"].f()};
      if (p.bomb && dist(p.p, to) < 2.4f) return;
      if (!p.bomb) to += vec3(rng.f(-6, 6), 0, rng.f(-6, 6));
      // by one of the ways there is, the first time
      const Json& ways = b["plan"][s]["ways"];
      if (!p.bomb && ways.size() && dist(p.p, to) > 30 && rng.chance(0.7f)) { const Json& w = ways[(size_t)(job % (int)ways.size())]; const Json& last = w[w.size() - 1]; if (go(m, p, P(last))) { hold(rng.f(1, 5), to + vec3(0, 1.2f, 0)); return; } }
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
    int s = mine % 2;
    if (heardT > t - 8 && rng.chance(0.4f)) { if (go(m, p, heardAt)) { hold(rng.f(2, 5), heardAt); return; } }
    const Json& hs = b["plan"][s]["hold"];
    const Json& k = hs[(size_t)((mine / 2 + job) % std::max(1, (int)hs.size()))];
    vec3 q{k[0].f(), k[4].f() > 0 ? a["up"]["y"].f(lv) : lv, k[1].f()};
    if (go(m, p, q)) hold(rng.f(14, 34), {k[2].f(), lv + 1.3f, k[3].f()});
    return;
  }
  // ---- whoever he saw or heard last
  int near_ = NOONE;
  float bd = 1e9f;
  for (auto& e : m.pl) if (e.used && e.alive && e.id < 128 && m.foes(p, e)) { Seen& f = foes[e.id]; if (t - f.t < 9) { float d = dist(p.p, f.p) + (t - f.t) * 4; if (d < bd) bd = d, near_ = e.id; } }
  if (near_ != NOONE && temper != 3 && rng.chance(temper == 1 ? 0.35f : 0.8f)) {
    vec3 q = foes[near_].p;
    if (temper == 2 || rng.chance(0.35f)) { vec3 d = normalize(vec3(q.x - p.p.x, 0, q.z - p.p.z)), sd = cross(d, vec3(0, 1, 0)) * (rng.chance(0.5f) ? 9.0f : -9.0f); vec3 r; if (m.nav.random(rng, q + sd, 5, r)) q = r; }
    if (go(m, p, q)) { hold(rng.f(0.6f, 2.5f), foes[near_].p + vec3(0, 1.3f, 0)); return; }
  }
  // ---- a place to shoot from, up high
  const Json& up = a["up"]["spots"];
  if (up.size() && rng.chance(temper == 3 ? 0.6f : temper == 1 ? 0.45f : 0.14f)) {
    const Json& k = up[(size_t)rng.i(0, (int)up.size() - 1)];
    if (go(m, p, {k[0].f(), a["up"]["y"].f(lv), k[1].f()})) { hold(rng.f(8, 26), {k[2].f(), lv + 1.3f, k[3].f()}); return; }
  }
  const Json &posts = a["posts"], &hot = a["hot"], &labels = a["labels"];
  for (int k = 0; k < 4; k++) {
    float r = rng.f();
    vec3 q;
    if (r < 0.45f && posts.size()) { const Json& j = posts[(size_t)rng.i(0, (int)posts.size() - 1)]; q = {j["x"].f(), j["y"].f(lv), j["z"].f()}; }
    else if (r < 0.8f && hot.size()) q = P(hot[(size_t)rng.i(0, (int)hot.size() - 1)]) + vec3(rng.f(-4, 4), 0, rng.f(-4, 4));
    else if (labels.size()) q = P(labels[(size_t)rng.i(0, (int)labels.size() - 1)]);
    else if (!m.nav.random(rng, p.p, 30, q)) continue;
    if (dist(p.p, q) < 8) continue;
    if (go(m, p, q)) { hold(temper == 1 ? rng.f(5, 16) : rng.f(0.4f, 3.5f), {}); hasWatch = false; return; }
  }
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
  if (w.how & 2 || (at + 1 < way.size() && way[at + 1].how & 2 && l < 1)) c.b |= BT_CROUCH;
  if (w.how & 1 && l < 1.15f && p.ground && !(p.was & BT_JUMP)) c.b |= BT_JUMP;
  if (w.how & 1 && !p.ground) c.b |= BT_JUMP;
  bool calm = !fight && t - heardT > 2.5f && p.hurtT > 3;
  if (!fight && (calm || temper == 0) && p.stamina > 12 && l > 1.6f && !(w.how & 3) && !low) c.b |= BT_SPRINT;
  // (nothing doing: over it, round it, another way)
  if (dist(vec3(p.p.x, 0, p.p.z), vec3(lastPos.x, 0, lastPos.z)) > 0.4f) { lastPos = p.p; stuckT = t; }
  if (stuckT == 0) stuckT = t;
  float s = t - stuckT;
  if (s > 0.45f && !(p.was & BT_JUMP) && p.ground) c.b |= BT_JUMP;
  if (s > 0.9f) c.way += std::sin(t * 3 + who) * 1.2f;
  if (s > 2.2f) { hasGoal = false; way.clear(); stuckT = t; nextGoal = 0; }
}
void BotMind::fightOn(Match& m, Player& p, Cmd& c, Player& foe) {
  float t = (float)m.time, l = dist(p.p, foe.p);
  Seen& f = foes[target];
  const GunDef* d = guns.of(p.held().item);
  ItemKind k = m.kindOf(p.held().item);
  vec3 eye = p.eyeAt();
  // where to: the chest, and for a good one at a distance he can manage, the head
  bool head = skill > 0.62f && l < 40 && (offT > 0.35f || l < 8);
  float hy = foe.st == LIES_DOWN ? 0.3f : foe.st == CROUCHES ? (head ? 1.25f : 0.8f) : (head ? 1.58f : 1.18f);
  vec3 to = foe.p + vec3(0, hy, 0);
  if (!m.world.clear(eye, to)) to = foe.p + vec3(0, foe.eye(), 0);
  float lead = d && d->speed < 200 ? l / d->speed : 0.02f;
  to += foe.v * lead * mixf(0.5f, 1.0f, skill);
  offT += TICK;
  // (his hand is never quite where he looks: off by more at first, by more while either moves)
  float wild = mixf(0.055f, 0.013f, skill) * (1 + std::min(2.0f, length(foe.v) * 0.12f) + std::min(1.2f, length(p.v) * 0.09f)) * (1 + 1.6f * std::exp(-offT * mixf(1.1f, 3.0f, skill))) * (p.hurtT < 0.35f ? 1.6f : 1);
  float th = ease(3.2f, TICK), kick = std::sqrt(2 * 3.2f * TICK);
  offX += -offX * th + rng.gauss() * kick * wild; offY += -offY * th + rng.gauss() * kick * wild * 0.7f;
  vec3 q = to - eye;
  wantYaw = std::atan2(-q.x, -q.z) + offX;
  wantPitch = std::atan2(q.y, std::hypot(q.x, q.z)) + offY;
  if (k == IK_GUN) wantPitch -= m.climbOf(p, *d, p.aiming) * mixf(0.55f, 0.95f, skill), wantYaw -= m.sideOf(p, *d, p.aiming) * mixf(0.3f, 0.9f, skill);
  float size = 0.34f / std::max(1.0f, l), err = std::hypot(wrapA(yaw - (std::atan2(-q.x, -q.z))), pitch - std::atan2(q.y, std::hypot(q.x, q.z)));
  reactT -= TICK;
  // ---- the weapon for it
  if (k != IK_GUN && k != IK_MELEE && t > wantSlotT) { c.slot = 0; wantSlotT = t + 0.6f; }
  if (k == IK_MELEE && l > 3 && t > wantSlotT) { c.slot = p.slot[0].mag > 0 || p.slot[0].spare > 0 ? 0 : 1; wantSlotT = t + 0.6f; }
  if (k == IK_GUN && p.held().mag == 0 && l < 18 && p.cur == 0 && p.slot[1].mag > 0 && t > wantSlotT) { c.slot = 1; wantSlotT = t + 1.2f; }
  if (l < 1.9f && p.coolT <= 0 && reactT <= 0 && rng.chance(0.1f)) c.b |= BT_MELEE;
  bool scoped = d && d->hipSpread > 0;
  if (k == IK_GUN && (l > 7 || scoped) && p.reloadT <= 0) c.b |= BT_AIM;
  if (k == IK_GUN && reactT <= 0) {
    float cone = size + m.spreadOf(p, *d, p.aiming) * 0.7f;
    bool on = err < std::max(0.012f, cone) * (d->pellets > 1 ? 1.5f : 1.15f) && (!scoped || p.aiming), inReach = l < d->range * (d->pellets > 1 ? 0.62f : 0.95f);
    if (rest > 0) rest -= TICK;
    else if (on && inReach) {
      if (burst <= 0) burst = l < 14 ? rng.f(0.5f, 1.4f) : l < 35 ? rng.f(0.25f, 0.6f) : rng.f(0.1f, 0.32f);
      if (d->auto_) c.b |= BT_FIRE; else if (!(p.was & BT_FIRE)) c.b |= BT_FIRE;
    }
    if (burst > 0 && (burst -= TICK) <= 0) rest = d->auto_ ? (l < 14 ? rng.f(0.05f, 0.16f) : rng.f(0.14f, 0.42f)) * mixf(1.4f, 0.8f, skill) : rng.f(0.02f, 0.18f);
  }
  if (k == IK_MELEE && l < 2.2f && reactT <= 0 && p.coolT <= 0) c.b |= BT_FIRE;
  // ---- his feet: from side to side, down now and then, off when it goes badly
  if ((dodgeT -= TICK) <= 0) {
    dodgeT = rng.f(0.25f, 0.95f) * mixf(1.5f, 0.85f, skill);
    dodge = rng.chance(0.18f) ? 0 : rng.chance(0.5f) ? 1.0f : -1.0f;
    low = l > 12 && rng.chance(0.22f) && !scoped;
    if (scoped && p.aiming) dodge = rng.chance(0.6f) ? 0 : dodge;
  }
  bool bad = (p.hp < 38 && skill > 0.3f) || p.reloadT > 0;
  if (bad && t > peekT) {
    // somewhere he cannot be seen from there
    peekT = t + 1.6f;
    vec3 r;
    for (int i = 0; i < 10; i++) if (m.nav.random(rng, p.p, 9, r) && !m.world.clear(foe.eyeAt(), r + vec3(0, 1.2f, 0))) { go(m, p, r); holdT = rng.f(1, 3); break; }
  }
  if (bad && hasGoal) { walk(m, p, c, true); return; }
  // (a long way off, and it goes on: he does not stand there for it, he goes where he was going and shoots on the way)
  if (l > 24 && !scoped && offT > (l > 40 ? 1.2f : 2.6f) + 1.5f * temper) {
    if (!hasGoal && t > nextGoal) { nextGoal = t + rng.f(0.7f, 1.4f); choose(m, p); }
    if (hasGoal) { walk(m, p, c, true); return; }
  }
  // (what he holds does not reach that far: nearer, by a way there is)
  if (float reach = k == IK_MELEE ? 2.0f : d ? d->range * (d->pellets > 1 ? 0.62f : 0.95f) : 99; l > reach) {
    if (!hasGoal && t > nextGoal) { nextGoal = t + rng.f(0.7f, 1.4f); go(m, p, foe.p); }
    if (hasGoal) { walk(m, p, c, true); return; }
  }
  vec3 fw = normalize(vec3(foe.p.x - p.p.x, 0, foe.p.z - p.p.z)), sd = cross(fw, vec3(0, 1, 0));
  float push_ = (k == IK_MELEE || (d && d->pellets > 1 && l > 9)) ? 1.0f : temper == 0 && l > 16 ? 0.55f : l < 5 ? -0.35f : 0;
  if (holding && temper != 0 && l > 10) push_ = 0;
  vec3 mv = sd * dodge + fw * push_;
  if (length2(mv) > 0.01f) {
    // (not off an edge, not into a wall)
    vec3 n = normalize(mv), q2 = p.p + n * 0.9f;
    if (m.nav.line(p.p, q2)) { c.free = true; c.way = std::atan2(-n.x, -n.z); } else dodge = -dodge;
  }
  if (low) c.b |= BT_CROUCH;
  (void)f;
}
void BotMind::think(Match& m, Player& p) {
  Cmd& c = p.cmd;
  float t = (float)m.time;
  c.b = 0; c.free = false;
  if (!p.alive) { way.clear(); hasGoal = holding = false; target = NOONE; yaw = p.yaw; pitch = 0; vy = vp = 0; if (rng.chance(0.002f)) p.kit = m.kitFor(p.kit.klass, rng); return; }
  if (p.aliveT < 0.05f) { yaw = p.yaw; pitch = 0; way.clear(); hasGoal = holding = false; nextGoal = 0; lastPos = p.p; stuckT = t; }
  if (t > nextLook) { nextLook = t + rng.f(0.08f, 0.14f); look(m, p); }
  Player* foe = target != NOONE ? &m.pl[target] : nullptr;
  bool fight = foe && foe->alive && foes[target].now;
  const Carry& h = p.held();
  const GunDef* d = guns.of(h.item);
  if (m.rounds_()) {
    // (the moment it is armed everybody thinks again; and whoever is to undo it does not stand about)
    bool lit = m.bomb.s == Match::Bomb::ARMED;
    if (lit && !litWas) { holding = hasGoal = false; nextGoal = t + rng.f(0.15f, 0.9f); }
    if (lit && holding && undoes(m, p)) { holding = false; nextGoal = 0; }
    litWas = lit;
    // (with a few seconds left he lets them shoot)
    if (fight && lit && m.bomb.t < 9 && p.actT > 0 && p.doing == 2) fight = false;
  }
  if (fight) fightOn(m, p, c, *foe);
  else {
    offT = 0; low = false;
    // ---- at the bomb
    bool work = false;
    if (m.rounds_() && m.phase == Match::PLAY) {
      const auto& B = m.bomb;
      if (p.bomb) { const Json& s = m.arena()["bomb"]["sites"]; for (auto& q : s.list()) if (std::hypot(q["x"].f() - p.p.x, q["z"].f() - p.p.z) < 2.6f) work = true; }
      if (dist(p.p, B.p) < 1.6f && undoes(m, p)) work = true;
      if (work) { c.b |= BT_USE; hasGoal = false; wantPitch = -0.9f; wantYaw = yaw; if (B.s == Match::Bomb::ARMED) wantYaw = yawTo(p.p, B.p); }
    }
    if (!work) {
      if (holding && (t > holdT || p.hurtT < 0.3f)) { holding = false; nextGoal = 0; }
      if (!hasGoal && !holding && t > nextGoal) { nextGoal = t + rng.f(0.35f, 0.8f); choose(m, p); }
      walk(m, p, c, false);
      // where he looks: at what he last saw, at what he watches, or the way he goes
      float bd = 6;
      int k = NOONE;
      for (auto& e : m.pl) if (e.used && e.alive && e.id < 128 && m.foes(p, e) && t - foes[e.id].t < bd && dist(foes[e.id].p, p.p) < 60) bd = t - foes[e.id].t, k = e.id;
      if (k != NOONE && bd < 3.5f) { vec3 q = foes[k].p + foes[k].v * std::min(0.5f, bd) + vec3(0, 1.3f, 0) - p.eyeAt(); wantYaw = std::atan2(-q.x, -q.z); wantPitch = std::atan2(q.y, std::hypot(q.x, q.z)); if (d && !d->melee && dist(foes[k].p, p.p) > 9 && holding) c.b |= BT_AIM; }
      else if (holding && hasWatch) { vec3 q = watch - p.eyeAt(); wantYaw = std::atan2(-q.x, -q.z) + 0.35f * std::sin(t * 0.7f + who); wantPitch = std::atan2(q.y, std::hypot(q.x, q.z)) * 0.8f; if (crouchT > 0) c.b |= BT_CROUCH; }
      else if (holding) { wantYaw = yaw + 0.012f * std::sin(t * 0.6f + who * 2.1f) * 1.6f; wantPitch = 0; }
      else if (at < way.size()) {
        size_t j = std::min(way.size() - 1, at + (dist(way[at].p, p.p) < 2.4f ? 1 : 0));
        vec3 q = way[j].p + vec3(0, 1.4f, 0) - p.eyeAt();
        wantYaw = std::atan2(-q.x, -q.z) + 0.22f * std::sin(t * 1.1f + who * 1.7f); wantPitch = clampv(std::atan2(q.y, std::max(1.0f, std::hypot(q.x, q.z))), -0.5f, 0.5f) * 0.7f;
        if (c.b & BT_SPRINT) wantYaw -= 0.22f * std::sin(t * 1.1f + who * 1.7f) * 0.8f;
      }
      crouchT = holding && temper != 0 && std::sin(t * 0.13f + who) > 0.2f ? 1 : 0;
      // ---- a moment to load, to change back, to take a shot, to throw something
      if (d && !d->melee && !d->thrown && h.mag < d->mag * 0.55f && h.spare > 0 && p.reloadT <= 0 && bd > 1.5f && !(p.was & BT_RELOAD)) c.b |= BT_RELOAD;
      if (t > wantSlotT) {
        int want = p.slot[0].mag + p.slot[0].spare > 0 ? 0 : p.slot[1].mag + p.slot[1].spare > 0 ? 1 : 2;
        if (p.kit.medic && p.hp < 45 && p.slot[4].spare > 0 && bd > 2) want = 4;
        if (p.cur != want && p.useT <= 0 && p.throwT < 0) { c.slot = want; wantSlotT = t + 1.0f; }
        else if (p.cur == 4 && p.switchT <= 0 && p.useT <= 0 && !(p.was & BT_FIRE)) c.b |= BT_FIRE;
      }
      if (k != NOONE && t > nextNade && p.slot[3].spare > 0 && bd > 0.5f && bd < 3) {
        float l = dist(foes[k].p, p.p);
        if (l > 8 && l < 27 && rng.chance(0.012f + 0.01f * skill)) {
          nextNade = t + rng.f(9, 26);
          c.slot = 3; wantSlotT = t + 2.4f; peekT = t + 2;
        }
      }
      // ---- a charge where he waits, with nobody about: looking the way somebody would come from
      if (k == NOONE && holding && t > nextMine && t - heardT > 1.5f && length2(p.v) < 0.1f && p.ground && p.useT <= 0 && p.reloadT <= 0 && !p.bomb) {
        nextMine = t + rng.f(5, 12);
        for (int s = 5; s < SLOTS; s++) if (guns.sets(p.slot[s].item) && p.slot[s].spare > 0 && rng.chance(0.35f + 0.4f * skill)) { c.slot = s; wantSlotT = t + 3.2f; holdT = std::max(holdT, t + 3.4f); break; }
      }
      if (guns.sets(h.item) && k == NOONE) { wantPitch = -0.35f; if (holding && hasWatch) wantYaw = yawTo(p.p, watch); if (p.switchT <= 0 && p.throwT < 0 && p.coolT <= 0 && std::fabs(wrapA(yaw - wantYaw)) < 0.2f && !(p.was & BT_FIRE)) c.b |= BT_FIRE; }
      if (m.kindOf(h.item) == IK_THROW && !guns.sets(h.item) && p.switchT <= 0 && p.throwT < 0 && k != NOONE) {
        // (thrown so that it comes down there)
        vec3 q = foes[k].p - p.eyeAt();
        float l = std::hypot(q.x, q.z), v = 15.5f, g = 13, rt = v * v * v * v - g * (g * l * l + 2 * q.y * v * v);
        wantYaw = std::atan2(-q.x, -q.z);
        wantPitch = rt > 0 ? std::atan2(v * v - std::sqrt(rt), g * l) - 0.16f : 0.6f;
        if (std::fabs(wrapA(yaw - wantYaw)) < 0.08f && std::fabs(pitch - wantPitch) < 0.08f && !(p.was & BT_FIRE)) c.b |= BT_FIRE;
      }
      if (m.kindOf(h.item) == IK_THROW && p.throwT < 0 && (guns.sets(h.item) ? k != NOONE || (t > wantSlotT && p.coolT <= 0) : k == NOONE && t > wantSlotT)) c.slot = 0;
    }
  }
  // ---- his hand on the mouse
  float K = fight ? mixf(130, 330, skill) : 42, C = 2 * std::sqrt(K) * (fight ? mixf(0.78f, 0.95f, skill) : 1.05f), ey = wrapA(wantYaw - yaw), ep = wantPitch - pitch;
  vy += (K * ey - C * vy) * TICK; vp += (K * ep - C * vp) * TICK;
  float most = fight ? mixf(7, 13, skill) : 5;
  vy = clampv(vy, -most, most); vp = clampv(vp, -most, most);
  yaw = wrapA(yaw + vy * TICK); pitch = clampv(pitch + vp * TICK, -1.4f, 1.4f);
  c.yaw = yaw; c.pitch = pitch;
}

void Match::bots() {
  // (what was fired since the last time is heard)
  for (; heard < ev.size(); heard++) { const Ev& e = ev[heard]; if (e.k == Ev::SHOT) for (auto& m : minds) if (m->who != e.who) m->heardShot(*this, pl[e.who], e.at, e.n ? 14.0f : 70.0f); }
  for (auto& m : minds) { Player& p = pl[m->who]; if (p.used) m->think(*this, p); }
  if (((int)(time * 60)) % 300 == 0) nav.calm(0.8f);
}

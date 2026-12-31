// Those who are no players, in vehicles: who goes for which of them, and what each of them does there - at the wheel, behind a gun, at a stick, on a seat with his own
// weapon in his hands.
#include "bots.h"
#include "../base/log.h"
#include <algorithm>

static float wrapA(float a) { return std::remainder(a, TAU); }
static float yawOf(vec3 d) { return std::atan2(-d.x, -d.z); }
static float pitchOf(vec3 d) { return std::atan2(d.y, std::hypot(d.x, d.z)); }

// ---------------------------------------------------------------- who goes for which
void Match::crews() {
  if (phase != PLAY || (int)std::lround(time * 60) % 24) return;
  for (auto& c : craft) {
    if (c.jam > 0) c.jam -= 24 * TICK;
    if (!c.live() || c.up().y < 0.4f || c.hp < 0.35f || length(c.v) > 3.2f || c.jam > 0) continue;
    const CraftDef& D = c.d();
    if (D.air() && c.on < 2) continue;
    const Pad& P = pads[(size_t)c.pad];
    const bool home = dist(c.p, P.at) < 14;
    int team = home ? P.team : c.team;
    bool ours = false;                       // a player sits in it
    for (int s = 0; s < D.seats; s++) if (c.who[s] != 255) team = pl[c.who[s]].team, ours |= !pl[c.who[s]].bot;
    if (team < 0) continue;
    // ---- a player of this side is about, and may want it: it is his for a while
    if (!ours && c.who[0] == 255 && home) {
      bool waits = false;
      for (auto& p : pl) if (p.used && !p.bot && p.team == team && p.ride == 255 && (p.alive ? dist(p.p, c.p) < 75 && c.age < 32 : c.age < 14)) waits = true;
      if (waits) continue;
    }
    // ---- so many of its seats are to be filled
    int want = c.kind == CK_TANK ? (c.id & 1 ? 4 : 2) : c.kind == CK_BIKE ? (c.id % 3 == 0 ? 2 : 1) : c.kind == CK_WASP ? (c.id & 1 ? 3 : 1) : D.seats;
    if (ours) want = D.seats;
    for (int s = 0; s < want; s++) {
      if (c.who[s] != 255) continue;
      bool claimed = false;
      for (auto& b : minds) claimed |= b->boards == c.id && b->boardSeat == s;
      if (claimed) continue;
      BotMind* best = nullptr;
      float bd = home ? 60.0f : ours ? 32.0f : 20.0f;
      for (auto& b : minds) {
        const Player& q = pl[(size_t)b->who];
        if (!q.used || !q.bot || !q.alive || q.team != team || q.ride != 255 || b->boards >= 0 || q.kit.klass == 3 || q.helpT > 0 || q.hurtT < 1.5f || b->target != NOONE || std::fabs(q.p.y - c.p.y) > 4) continue;
        // (a driver is no medic, and one who has just come in does not run back from the front for it)
        float d = dist(q.p, c.p) + (s == 0 && q.kit.klass == 2 ? 12 : 0) + (s > 1 && !ours && q.aliveT > 20 ? 10 : 0);
        if (d < bd) bd = d, best = b.get();
      }
      if (!best) break;
      best->boards = c.id; best->boardSeat = s; best->boardT = (float)time;
    }
  }
}
bool BotMind::toCraft(Match& m, Player& p, Cmd& c) {
  const float t = (float)m.time;
  if (boards >= (int)m.craft.size()) return false;
  Craft& k = m.craft[(size_t)boards];
  if (!k.live() || t - boardT > 20 || length(k.v) > 5 || (k.d().air() && k.on < 2) || k.hp < 0.3f) return false;
  int s = k.who[boardSeat] == 255 ? boardSeat : -1;
  for (int i = 0; i < k.d().seats; i++) if (k.who[i] != 255 && m.foes(p, m.pl[k.who[i]])) return false;
  if (s < 0) { for (int i = 0; i < k.d().seats && s < 0; i++) if (k.who[i] == 255) { bool of = false; for (auto& b : m.minds) of |= b.get() != this && b->boards == boards && b->boardSeat == i; if (!of) s = i; } if (s < 0) return false; boardSeat = s; }
  if (nearCraft(k, p.p + vec3(0, 1.0f, 0)) < 1.35f) {
    if (p.rideT > 0 || !m.board(p, boards, s)) return p.rideT > 0;
    boards = -1; hasGoal = holding = false; way.clear(); prey = NOONE; preyCraft = -1; preyT = 0; sitT = t; drive = {}; drive.goalT = 0; drive.last = k.p; drive.lastT = t;
    c.b = 0;
    return true;
  }
  if (t > nextGoal || !hasGoal) {
    nextGoal = t + 1.0f;
    const vec3 seat = k.at(k.seatAt(s)), side = normalize(vec3(p.p.x - k.p.x, 0, p.p.z - k.p.z) + vec3(1e-3f, 0, 0));
    vec3 to = seat + side * (k.d().wide + 0.6f);
    to.y = m.world.ground(to.x, to.z, k.foot().y + 0.6f, 0.2f);
    if (!go(m, p, to) && dist(p.p, k.p) > 6) return false;
    holdT = 0;
  }
  if (dist(p.p, k.p) > 7) c.b |= BT_SPRINT;
  return true;
}

// ---------------------------------------------------------------- whom a gun of it goes for
// the best there is about that way, no further round than half: a man, or one of their vehicles (then theirs is that)
int Match::preyOf(const Craft& c, vec3 from, vec3 way, float half, const Player& p, float far, int& theirs) const {
  struct One { float s; int who, craft; vec3 at; } l[6];
  int n = 0;
  auto put = [&](float s, int who, int k, vec3 at) { if (n < 6) l[n++] = {s, who, k, at}; else { int w = 0; for (int i = 1; i < 6; i++) if (l[i].s < l[w].s) w = i; if (l[w].s < s) l[w] = {s, who, k, at}; } };
  const float edge = std::cos(std::min(PI, half));
  for (auto& o : craft) {
    if (!o.live() || o.id == c.id || !o.crew()) continue;
    int w = 255;
    for (int s = 0; s < o.d().seats && w == 255; s++) w = o.who[s];
    if (w == 255 || !foes(p, pl[(size_t)w])) continue;
    const vec3 d = o.p - from;
    const float r = length(d);
    if (r > far * (o.d().air() ? 1.4f : 1.25f) || dot(d / std::max(r, 0.1f), way) < edge) continue;
    put(70 - r * 0.14f + (o.kind == CK_BIKE ? -15.0f : 0.0f), w, o.id, o.p);
  }
  for (auto& e : pl) {
    if (!e.used || !e.alive || e.ride != 255 || !foes(p, e) || e.gm & GMB_GHOST) continue;
    const vec3 at = e.p + vec3(0, e.eye() * 0.8f, 0), d = at - from;
    const float r = length(d);
    if (r > far || r < 3 || dot(d / r, way) < edge) continue;
    put(52 - r * 0.20f + (p.lastFoe == e.id && p.hurtT < 3 ? 14 : 0) + (e.shotT < 1.5f ? 6 : 0), e.id, -1, at);
  }
  for (int i = 1; i < n; i++) for (int j = i; j > 0 && l[j].s > l[j - 1].s; j--) std::swap(l[j], l[j - 1]);
  for (int i = 0; i < n && i < 4; i++) if ((!war.on() || war.leaves(from, l[i].at) < 0.9f) && world.clear(from, l[i].at)) { theirs = l[i].craft; return l[i].who; }
  theirs = -1;
  return NOONE;
}
void BotMind::gunner(Match& m, Player& p, Cmd& c, Craft& k, int mount) {
  const float t = (float)m.time;
  const MountDef& g = k.d().mount[mount];
  const vec3 pin = k.at(k.pin(mount)), bore = k.bore(mount), mid = rotate(k.q * (g.on >= 0 ? k.turned(g.on) : quat()), {-std::sin(g.yaw0), 0, -std::cos(g.yaw0)});
  const bool cannon = g.item == CI_CANNON;
  const float far = cannon ? 230.0f : 170.0f;
  c.aims = true;
  if (t > preyT) {
    preyT = t + rng.f(0.25f, 0.42f);
    const int was = prey;
    int craft_ = -1;
    prey = m.preyOf(k, pin + vec3(0, 0.3f, 0), mid, g.left >= PI ? PI : g.left + 0.25f, p, far, craft_);
    preyCraft = craft_;
    if (prey != was) { preySince = t; const float w = rng.f(0, TAU), r = mixf(0.050f, 0.020f, skill) * (craft_ < 0 ? 1.5f : 1.0f) * (prey == NOONE ? 1 : dist(m.pl[(size_t)prey].p, pin)); offX = std::cos(w) * r; offZ = std::sin(w) * r; }
  }
  if (t > offT_) { offT_ = t + rng.f(0.5f, 1.0f); const float w = rng.f(0, TAU), r = mixf(0.016f, 0.006f, skill) * (preyCraft < 0 ? 1.7f : 1.0f) * (prey == NOONE ? 1 : dist(m.pl[(size_t)prey].p, pin)); offX = offX * 0.35f + std::cos(w) * r; offZ = offZ * 0.35f + std::sin(w) * r; if (preyCraft >= 0 && m.craft[(size_t)preyCraft].d().air()) offX *= 1 + 0.045f * length(m.craft[(size_t)preyCraft].v), offZ *= 1 + 0.045f * length(m.craft[(size_t)preyCraft].v); }
  if (prey == NOONE || !m.pl[(size_t)prey].alive) {
    // (nobody: the way it goes, and a look round now and then)
    if (t > glanceT) { glanceT = t + rng.f(2.0f, 4.5f); glanceWant = rng.chance(0.55f) ? 0 : rng.f(-0.9f, 0.9f); }
    glance += (glanceWant - glance) * ease(1.2f, TICK);
    const float y = yawOf(mid) + (g.left >= PI ? glance : clampv(glance, -g.right, g.left));
    c.at = pin + lookDir(y, cannon ? 0.02f : -0.03f) * 120.0f;
    c.yaw = y; c.pitch = 0;
    c.slot = cannon ? 0 : -1;
    return;
  }
  const Player& e = m.pl[(size_t)prey];
  const float l = dist(e.p, pin), since = t - preySince, late = mixf(1.1f, 0.45f, skill);
  const Craft* o = preyCraft >= 0 ? &m.craft[(size_t)preyCraft] : nullptr;
  vec3 at = o ? o->p : e.p + vec3(0, e.eye() * 0.72f, 0);
  const vec3 v = o ? o->v : e.v;
  // ---- which of the two; a shell goes to their feet, ahead of them, and higher the further it is
  const bool shell = cannon && (o ? o->kind != CK_BIKE && !(o->d().air() && length(o->v) > 4) : l > 13 && (e.id * 7 + (int)(t / 6)) % 5 < 3) && k.gun[mount].left > 0;
  if (cannon) c.slot = shell ? 0 : 1;
  if (shell) { const GunDef* d = guns.of(CI_CANNON); const float T = l / d->rocketSpeed; at += v * T * 0.8f + vec3(0, 0.5f * d->drop * T * T, 0); if (!o) at.y -= 0.8f; }
  const vec3 off = vec3(offX, 0, offZ) + vec3(0, (offX + offZ) * 0.22f, 0);
  c.at = at + off * (1 + 2.2f * std::exp(-since * 1.4f));
  const vec3 to = c.at - pin;
  c.yaw = yawOf(to); c.pitch = pitchOf(to);
  // ---- and when he pulls: in bursts, not till it glows
  if (since < late || !(k.aim[mount].other ? k.aim[mount].load2 : k.aim[mount].load)) return;
  const float near_ = dot(normalize(to), bore), edge = shell ? 0.99993f : std::cos(std::max(0.020f, 0.8f / std::max(8.0f, l)));
  if (near_ < edge) return;
  if (shell) { if (l > 11 && !(p.was & BT_FIRE)) { bool safe = true; for (auto& q : m.pl) if (q.used && q.alive && !m.foes(p, q) && q.ride != k.id && dist(q.p, at) < 7) safe = false; if (safe) c.b |= BT_FIRE; } return; }
  if (t < restT) return;
  if (t > fireT) { fireT = t + rng.f(0.7f, 1.7f); restT = 0; }
  if (fireT - t < 0.05f) { restT = t + rng.f(0.25f, 0.8f) + (k.aim[mount].heat > 0.6f ? 0.7f : 0); fireT = 0; }
  if (k.aim[mount].heat < 0.86f) c.b |= BT_FIRE;
}

// ---------------------------------------------------------------- where to
int BotMind::frontFor(Match& m, const Player& p, vec3 at, bool byRoad) {
  int best = -1;
  float bs = -1e9f;
  for (size_t f = 0; f < m.war.fronts.size(); f++) {
    const Front& F = m.war.fronts[f];
    const float d = byRoad ? m.roads.far((int)f, at) : std::hypot(F.at.x - at.x, F.at.z - at.z) * 0.6f;
    if (d > 1e8f) continue;
    const bool ours = F.owner == p.team;
    const float s = (ours ? F.in[p.team ^ 1] ? 70.0f : 0.0f : F.owner < 0 ? 78.0f : 84.0f) + (F.fought ? 26.0f : 0.0f) + ((int)f == m.war.push[p.team] ? 34.0f : 0.0f) - d * 0.09f + rng.f(0, 34);
    if (s > bs) bs = s, best = (int)f;
  }
  return best;
}
// ---- at the wheel
void BotMind::driver(Match& m, Player& p, Cmd& c, Craft& k) {
  const float t = (float)m.time;
  const CraftDef& D = k.d();
  const bool tank = k.kind == CK_TANK;
  c.helm = true; c.go = c.turn = c.rise = c.side = 0;
  if (D.seat[p.seat].mount >= 0) gunner(m, p, c, k, D.seat[p.seat].mount); else c.yaw = k.yaw(), c.pitch = 0;
  if (drive.goal < 0 || t > drive.goalT) { drive.goal = frontFor(m, p, k.p, true); drive.goalT = t + rng.f(22, 40); }
  if (drive.goal < 0) { c.b |= BT_JUMP; return; }
  // ---- (he waits a moment for those who are on their way to it)
  if (t - sitT < 8) {
    bool waits = false;
    for (auto& b : m.minds) waits |= b->boards == k.id && dist(m.pl[(size_t)b->who].p, k.p) < 22;
    for (auto& q : m.pl) if (q.used && !q.bot && q.alive && q.ride == 255 && !m.foes(p, q) && dist(q.p, k.p) < 9) waits = true;
    if (waits) { c.b |= BT_JUMP; return; }
  }
  const Front& F = m.war.fronts[(size_t)drive.goal];
  const float d = std::hypot(F.at.x - k.p.x, F.at.z - k.p.z), v = dot(k.v, k.fwd());
  const bool there = d < F.r * (tank ? 0.62f : 0.80f) || m.roads.far(drive.goal, k.p) < 5;
  if (there) {
    c.b |= BT_JUMP;
    if (F.owner == p.team && !F.fought && F.since > 5 && t > drive.holdT) drive.goalT = 0;
    if (drive.holdT < t - 30) drive.holdT = t + rng.f(6, 14);
    // (a jeep has nothing for him to do there: out of it with the others, if it has a gun he stays with whoever is at that)
    if (!tank && std::fabs(v) < 1.2f && k.who[1] == 255 && t - sitT > 6 && F.owner != p.team) c.b |= BT_USE;
    return;
  }
  if (!m.roads.next(drive.goal, k.p, (tank ? 9.0f : 11.0f) + std::fabs(v) * 0.75f, drive.to)) { drive.goalT = std::min(drive.goalT, t + 1); c.b |= BT_JUMP; return; }
  // ---- round whatever else stands in the way
  vec3 to = drive.to;
  float slow = 1;
  const vec3 f = k.fwd(), r = k.right();
  for (auto& o : m.craft) if (o.id != k.id && o.state != CS_AWAY) {
    const vec3 q = o.p - k.p;
    const float a = dot(q, f), b = dot(q, r), w = D.wide + o.d().wide + 0.9f, reach = -D.front + o.d().rear + 3 + std::fabs(v) * 0.9f;
    if (a < 0.5f || a > reach || std::fabs(b) > w || std::fabs(q.y) > 4) continue;
    to += r * ((b > 0 ? -1.0f : 1.0f) * (w - std::fabs(b)) * 1.6f);
    // (one that goes the same way: behind it)
    if (dot(o.v, f) > 1.0f) slow = std::min(slow, sat((a - w - 3) / 14)); else slow = std::min(slow, 0.45f);
  }
  for (auto& q : m.pl) if (q.used && q.alive && q.ride == 255 && !m.foes(p, q)) { const vec3 e = q.p - k.p; const float a = dot(e, f); if (a > 0 && a < -D.front + 2 + std::fabs(v) * 0.8f && std::fabs(dot(e, r)) < D.wide + 0.5f && std::fabs(e.y) < 3) slow = std::min(slow, 0.25f); }
  // (they get out of its way, if it goes on at them for a while)
  drive.slowT = slow < 0.5f ? drive.slowT + TICK : 0;
  if (drive.slowT > 2) slow = std::max(slow, 0.6f);
  if (drive.slowT > 6) drive.slowT = 0;
  const vec3 l = rotate(conj(k.q), to - k.p);
  const float e = std::atan2(-l.x, -l.z), pace = length(k.v);
  // ---- round where it stands: back and forth, till it looks the right way; or it does not get on, back and a little to the side
  // (the side of a bridge, a bank: not over that)
  auto drops = [&](float way) {
    const vec3 q = k.at({0, 0.4f, way > 0 ? D.front - 1.3f - std::max(0.0f, v) * 0.55f : D.rear + 1.3f + std::max(0.0f, -v) * 0.55f});
    return q.y - m.world.ground(q.x, q.z, q.y + 0.5f, 0.3f) > 2.3f;
  };
  auto begin = [&](bool turns, float secs) { drive.turns = turns; drive.side = turns ? (e > 0 ? 1.0f : -1.0f) : rng.chance(0.5f) ? 1.0f : -1.0f; drive.backT = t + secs; drive.runT = t + 2.0f; drive.away = false; drive.stuckT = 0; };
  // (all of that has come to nothing: out, and on foot)
  if (dist(k.p, drive.last) > 4 || prey != NOONE) drive.last = k.p, drive.lastT = t;
  if (t - drive.lastT > 16) { k.jam = 40; c.b |= BT_USE; drive.lastT = t; return; }
  if (t < drive.backT) {
    if (drive.turns && std::fabs(e) < 0.8f) drive.backT = 0;
    drive.stuckT = pace < 0.45f ? drive.stuckT + TICK : 0;
    if (t > drive.runT || drive.stuckT > 0.55f || drops(drive.away ? 1.0f : -1.0f)) drive.away = !drive.away, drive.runT = t + 1.8f, drive.stuckT = 0;
    c.go = std::fabs(v) > 3 ? 0 : drive.away ? 0.6f : -0.7f;
    c.turn = tank ? drive.side : drive.away ? drive.side : -drive.side;
    return;
  }
  // ---- fast where there is room for it; a tank stops for somebody worth it
  if (tank) {
    c.turn = clampv(e * 2.2f, -1.0f, 1.0f);
    c.go = std::fabs(e) > 1.0f ? 0 : (1 - 0.7f * std::fabs(e)) * slow;
    if (prey != NOONE && t - preySince > 0.4f) c.go *= preyCraft >= 0 ? 0.0f : 0.45f;
  } else {
    if (std::fabs(e) > 1.75f) { begin(true, 9); return; }
    const u16 mat = m.def.map->groundMatAt(k.p.x, k.p.z);
    static const u16 TAR = (u16)matOf("tarmac");
    const float most = (k.kind == CK_BIKE ? 19.0f : mat == TAR ? 19.0f : 12.5f) * slow, want = std::max(3.0f, most * (1 - 0.8f * sat(std::fabs(e) * 1.1f)));
    c.turn = clampv(e * (k.kind == CK_BIKE ? 2.6f : 2.2f), -1.0f, 1.0f);
    c.go = clampv((want - v) * 0.35f, -0.8f, 1.0f);
  }
  if (slow < 0.05f || (v > 1 && drops(1))) c.go = 0, c.b |= BT_JUMP;
  if (c.go > 0.3f && pace < 0.7f) drive.stuckT += TICK; else if (pace > 1.5f) drive.stuckT = std::max(0.0f, drive.stuckT - TICK * 2);
  if (drive.stuckT > 1.8f) begin(false, rng.f(1.6f, 3.2f));
}

// ---- at a stick
void BotMind::pilot(Match& m, Player& p, Cmd& c, Craft& k) {
  const float t = (float)m.time;
  const CraftDef& D = k.d();
  c.helm = true; c.go = c.turn = c.rise = c.side = 0;
  auto under = [&](vec3 q) { return std::max(m.def.map->groundAt(q.x, q.z), m.def.map->waterTop(q.x, q.z)); };
  // (how high he is over the land here, and over what lies ahead)
  float g = under(k.p);
  const vec3 vh{k.v.x, 0, k.v.z};
  for (float s : {0.7f, 1.5f, 2.6f, 3.8f}) g = std::max(g, under(k.p + vh * s) - (s > 2 ? 4.0f : 0.0f));
  const float high = k.foot().y - g;
  if (drive.goal < 0 || t > drive.goalT) { drive.goal = frontFor(m, p, k.p, false); drive.goalT = t + rng.f(18, 34); }
  const vec3 F = drive.goal >= 0 ? m.war.fronts[(size_t)drive.goal].at : m.war.base[p.team];
  if (k.on >= 2 && t - sitT < 7) {
    bool waits = false;
    for (auto& b : m.minds) waits |= b->boards == k.id && dist(m.pl[(size_t)b->who].p, k.p) < 25;
    for (auto& q : m.pl) if (q.used && !q.bot && q.alive && q.ride == 255 && !m.foes(p, q) && dist(q.p, k.p) < 9) waits = true;
    if (waits) { c.yaw = k.yaw(); c.pitch = 0; return; }
  }
  const float yaw0 = k.yaw();
  auto nose = [&](float to, float up, float pace) { c.yaw = yaw0 + clampv(wrapA(to - yaw0), -pace, pace); c.pitch = up; };
  auto keep = [&](float want) { c.rise = clampv((want - high) * 0.12f - k.v.y * 0.05f, -0.7f, 1.0f); };
  // ---- whom he sees
  if (t > preyT) {
    preyT = t + rng.f(0.35f, 0.55f);
    const int was = prey;
    int craft_ = -1;
    prey = m.preyOf(k, k.p, k.fwd(), k.kind == CK_JET ? 1.3f : 2.4f, p, k.kind == CK_JET ? 420.0f : 260.0f, craft_);
    preyCraft = craft_;
    if (prey != was) { preySince = t; const float w = rng.f(0, TAU); offX = std::cos(w); offZ = std::sin(w); }
  }
  if (t > offT_) { offT_ = t + rng.f(0.5f, 1.0f); const float w = rng.f(0, TAU); offX = offX * 0.3f + std::cos(w) * 0.8f; offZ = offZ * 0.3f + std::sin(w) * 0.8f; }
  const Player* e = prey != NOONE && m.pl[(size_t)prey].alive ? &m.pl[(size_t)prey] : nullptr;
  const Craft* o = e && preyCraft >= 0 ? &m.craft[(size_t)preyCraft] : nullptr;
  if (e) preyAt = o ? o->p : e->p + vec3(0, 0.9f, 0);
  const vec3 to = e ? preyAt : F;
  const float l = std::hypot(to.x - k.p.x, to.z - k.p.z);
  auto shoots = [&](float gunFar, float rocketFar) {
    if (!e || t - preySince < mixf(1.0f, 0.4f, skill)) return;
    const vec3 d = to - k.p;
    const float r = length(d), on = dot(d / std::max(r, 1.0f), k.fwd());
    c.aims = true;
    c.at = to + vec3(offX, 0.2f, offZ) * (mixf(0.030f, 0.012f, skill) * r) + (o ? o->v : e->v) * (r / 135 * 0.7f);
    const auto& u = k.gun[0];
    const bool rockets = (o || (e->id + (int)(t / 5)) % 3 == 0) && u.left2 > 0 && r < rocketFar && r > 45;
    c.slot = rockets ? 1 : 0;
    if (r < gunFar && on > (rockets ? 0.985f : 0.955f) && (rockets || k.aim[0].heat < 0.85f)) c.b |= BT_FIRE;
  };
  if (k.kind == CK_JET) {
    // ---- high, and fast; down on somebody, past him and round again
    c.go = 1;
    const float s = length(k.v);
    if (s < 40 || high < 24) { nose(high < 24 ? yaw0 : yawOf(F - k.p), high < 24 ? 0.55f : 0.2f, 1.2f); c.rise = 1; return; }
    if (drive.away) { nose(yawOf(drive.to - k.p), high < 70 ? 0.32f : 0.02f, 3.2f); if (t > drive.runT || dist(vec3(drive.to.x, 0, drive.to.z), vec3(k.p.x, 0, k.p.z)) < 60) drive.away = false; return; }
    const vec3 d = to - k.p;
    float up = e ? pitchOf(d) : clampv((70 + 18.0f * p.team - high) * 0.012f, -0.3f, 0.35f), side = 0;
    if (high < 38 && !(o && o->d().air())) up = std::max(up, 0.25f);
    // (somebody comes the other way: past him)
    for (auto& q : m.craft) if (q.id != k.id && q.live() && q.d().air()) { const vec3 g_ = q.p - k.p; const float r = length(g_); if (r < 190 && r > 1 && dot(g_ / r, k.fwd()) > 0.93f && dot(k.v - q.v, g_ / r) > 30) up = p.team ? 0.45f : -0.05f, side = -0.7f; }
    nose(yawOf(d) + side, up, 3.2f);
    shoots(330, 260);
    if (l < 95) { drive.away = true; drive.runT = t + 6; const float a = yaw0 + rng.f(-0.9f, 0.9f); drive.to = k.p + vec3(-std::sin(a), 0, -std::cos(a)) * 330.0f; }
    return;
  }
  // ---- one of the others is close by: over him, or under him
  for (auto& q : m.craft) if (q.id != k.id && q.state != CS_AWAY && q.d().air()) {
    const vec3 g_ = q.p - k.p;
    if (std::hypot(g_.x, g_.z) > 26 || std::fabs(g_.y) > 13) continue;
    const bool over = std::fabs(g_.y) > 1.5f ? g_.y < 0 : k.id > q.id;
    c.rise = over ? 1.0f : high > 16 ? -1.0f : 0; c.go = 0; c.side = dot(g_, k.right()) > 0 ? -1.0f : 1.0f;
    nose(yaw0, 0, 0.1f);
    return;
  }
  // ---- up first
  if (high < 9 && length(vh) < 6) { nose(yawOf(F - k.p), 0, 0.5f); c.rise = 1; return; }
  // ---- at them, its nose on them, off to the side before it is over them, and round again
  keep(e && !drive.away ? clampv(l * 0.20f, 16.0f, 34.0f) : 32);
  if (drive.away) {
    const vec3 d = drive.to - k.p;
    nose(yawOf(d), -0.10f, 1.6f);
    c.go = std::max(0.0f, std::cos(wrapA(yawOf(d) - yaw0)));
    if (t > drive.runT || std::hypot(d.x, d.z) < 25) drive.away = false;
    return;
  }
  const vec3 d = to - k.p;
  nose(yawOf(d), e ? pitchOf(d) : -0.08f, 1.8f);
  c.go = std::max(0.0f, std::cos(wrapA(yawOf(d) - yaw0))) * (e ? l > 130 ? 1.0f : 0.35f : l > 90 ? 1.0f : 0.3f);
  if (!e && l < 60) c.side = 0.6f;
  shoots(230, 190);
  if (e && l < 48) { drive.away = true; drive.runT = t + rng.f(3.5f, 5.5f); const float a = yaw0 + rng.f(0.5f, 1.3f) * (rng.chance(0.5f) ? 1 : -1); drive.to = k.p + vec3(-std::sin(a), 0, -std::cos(a)) * 170.0f; }
  (void)D;
}

// ---------------------------------------------------------------- in one of them
void BotMind::crew(Match& m, Player& p, Cmd& c) {
  const float t = (float)m.time;
  c.helm = c.aims = false; c.seat = -1; c.slot = -1; c.b = 0;
  if (p.ride >= m.craft.size()) return;
  Craft& k = m.craft[p.ride];
  const CraftDef& D = k.d();
  const SeatDef& S = D.seat[p.seat];
  boards = -1; hasGoal = holding = marching = false; way.clear(); peekStep = 0; target = aimAt = NOONE; quietT = t;
  if (t - sitT > 1e5f || sitT > t) sitT = t;
  const bool low = !D.air() || k.on >= 2, slow = length(k.v) < 2.6f;
  // ---- nobody at the wheel: whoever has nothing else to do there goes over to it
  if (k.who[0] == 255 && p.rideT <= 0 && t - sitT > 1.0f && k.jam <= 0) {
    bool player = false;                      // (not under the nose of one of us who is just getting in)
    for (auto& q : m.pl) if (q.used && !q.bot && q.alive && !m.foes(p, q) && ((q.ride == 255 && dist(q.p, k.p) < 8) || (q.ride == p.ride && drive.thinkT < 6))) player = true;
    drive.thinkT += TICK;
    int first = -1;
    for (int s = D.seats - 1; s > 0; s--) if (k.who[s] != 255 && m.pl[k.who[s]].bot) { first = s; break; }
    if (first == p.seat && (!player || drive.thinkT > 7)) { drive = {}; drive.last = k.p; drive.lastT = t; c.seat = 0; }
  } else drive.thinkT = 0;
  // ---- out of it: it burns; or they are there, and he has only come along
  if (low && slow && t - sitT > 1.5f) {
    if (k.hp < 0.17f || (k.jam > 0 && !D.air())) c.b |= BT_USE;
    else if (S.job == SJ_RIDES && !D.air()) {
      bool there = k.who[0] == 255 && drive.thinkT > 9;
      for (auto& f : m.war.fronts) if (std::hypot(f.at.x - k.p.x, f.at.z - k.p.z) < f.r * 0.9f && (f.owner != p.team || f.fought)) there = true;
      if (there && slow) c.b |= BT_USE;
    }
    if (c.b & BT_USE && p.was & BT_USE) c.b &= ~(u32)BT_USE;
    if (c.b & BT_USE) { yaw = p.yaw; pitch = 0; nextGoal = 0; return; }
  }
  if (S.job == SJ_DRIVES) { if (D.air()) pilot(m, p, c, k); else driver(m, p, c, k); yaw = c.yaw; pitch = c.pitch; return; }
  if (S.mount >= 0) { gunner(m, p, c, k, S.mount); yaw = c.yaw; pitch = c.pitch; return; }
  // ---- on a seat, with his own weapon
  const vec3 eye = p.eyeAt(), f = rotate(k.q * k.seatTurn(p.seat), vec3(0, 0, -1));
  const GunDef* d = guns.of(p.held().item);
  if (t > preyT) {
    preyT = t + rng.f(0.35f, 0.6f);
    const int was = prey;
    int craft_ = -1;
    prey = d && d->id != guns.rpg ? m.preyOf(k, eye, f, std::max(S.left, S.right) + 0.1f, p, 95, craft_) : NOONE;
    if (prey != NOONE && m.pl[(size_t)prey].shut) prey = NOONE;
    if (prey != was) preySince = t, offX = rng.gauss() * 0.05f, offZ = rng.gauss() * 0.04f;
  }
  if (t > offT_) offT_ = t + rng.f(0.4f, 0.8f), offX = offX * 0.4f + rng.gauss() * mixf(0.022f, 0.009f, skill), offZ = offZ * 0.4f + rng.gauss() * mixf(0.016f, 0.007f, skill);
  float y = yawOf(f), x = -0.05f;
  const Player* e = prey != NOONE && m.pl[(size_t)prey].alive ? &m.pl[(size_t)prey] : nullptr;
  if (e) { const vec3 q = e->p + vec3(0, e->eye() * 0.75f, 0) - eye; y = yawOf(q) + offX; x = pitchOf(q) + offZ; }
  if (std::fabs(wrapA(yaw - p.yaw)) > 1.5f) yaw = p.yaw;
  yaw = wrapA(yaw + clampv(wrapA(y - yaw), -3.0f * TICK, 3.0f * TICK) + 0); pitch += clampv(x - pitch, -2.0f * TICK, 2.0f * TICK);
  c.yaw = yaw; c.pitch = pitch;
  if (d && p.held().mag == 0 && p.reloadT <= 0 && !(p.was & BT_RELOAD)) c.b |= BT_RELOAD;
  if (e && p.reloadT <= 0) {
    c.b |= BT_AIM;
    if (t - preySince > mixf(0.9f, 0.4f, skill) && std::fabs(wrapA(y - yaw)) < 0.07f && std::fabs(x - pitch) < 0.06f) {
      if (t > fireT && t > restT) fireT = t + rng.f(0.2f, 0.7f);
      if (t < fireT) { c.b |= BT_FIRE; if (fireT - t < 0.03f) restT = t + rng.f(0.2f, 0.7f); }
      if (d && !d->auto_ && p.was & BT_FIRE) c.b &= ~(u32)BT_FIRE;
    }
  }
}

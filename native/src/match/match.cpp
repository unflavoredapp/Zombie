#include "match.h"
#include "level.h"
#include "bots.h"
#include "../base/log.h"

const ModeInfo MODES[MODE_COUNT] = {{"tdm", "Team Deathmatch", "8v8", "First team to 75 kills"}, {"ffa", "Free-for-all", "FFA", "First to 25 kills"}, {"snd", "Search and Destroy", "8v8", "One life a round. Arm the bomb at A or B, or stop them"},
    {"dem", "Demolition", "8v8", "Blow up both missiles, or stop them"}, {"kc", "Kill Confirmed", "8v8", "Pick up the tags of whoever you drop"}, {"lock", "Lockdown", "26 squads", "The last squad up wins"},
    {"war", "Conquest", "60v60", "Take the points and hold them. The side that runs out of tickets loses"}};
const TeamInfo TEAMS[2] = {{"United States", 0x62b6ff}, {"Russia", 0xff6250}};
static constexpr float RESPAWN = 3, GUARD = 3, REGEN_AFTER = 4, REGEN_RATE = 30, TDM_TIME = 480, PREP = 7, COUNT = 5, ROUND_TIME = 180, FUSE = 40, ARM_T = 4.2f, WAR_TIME = 1500, WAR_BACK = 7, CUT_T = 6.4f, SITE_R = 2.7f, REACH = 1.7f, TAKE_R = 1.9f;

Match::Match() = default;
Match::~Match() = default;

void Match::start(const MatchDef& d) {
  def = d;
  heightsBack();
  rng = Rng(d.seed);
  time = 0; phase = WARMUP; phaseT = COUNT; waits = false; heldT = 0; winner = -1; round = 1;
  score[0] = score[1] = rounds[0] = rounds[1] = 0;
  thrown.clear(); dropped.clear(); ev.clear(); pl.clear(); minds.clear(); bangs.clear();
  pl.reserve(128);
  world.build(*d.map, *d.models);
  float hx = arena()["hx"].f(120), hz = arena()["hz"].f(120), top = level() + 16;
  const Json& B = arena()["bounds"];
  if (d.map->country()) nav.wet = d.map->river - 0.5f, nav.build(world, {B[0].f(), arena()["low"].f(0) - 4, B[1].f()}, {B[2].f(), arena()["high"].f(80) + 6, B[3].f()});
  else nav.wet = -99, nav.build(world, {-hx, level() - 3, -hz}, {hx, top, hz});
  goal = d.mode == M_FFA ? 25 : d.mode == M_BOMB ? 5 : d.mode == M_WAR ? clampv(d.players * 6, 60, 900) : 75;
  clock = d.mode == M_BOMB ? PREP : d.mode == M_WAR ? WAR_TIME : TDM_TIME;
  attackers = 0;
  bomb = {};
  begun = false; heard = 0;
  // ---- the places worth a look: posts, rooms, what is upstairs, where the bomb goes. None twice, and only what one can walk to
  places.clear();
  auto spot = [&](float x, float y, float z) {
    int n = nav.nodeAt({x, y + 0.2f, z});
    if (n < 0 || nav.reachable(n) != 1) return;
    vec3 p = nav.place(n);
    if (std::hypot(p.x - x, p.z - z) > 2.5f || std::fabs(p.y - y) > 1.5f) return;
    for (vec3 q : places) if (dist(p, q) < 5) return;
    places.push_back(p);
  };
  const Json& a = arena();
  float lv = level(), uy = a["up"]["y"].f(lv);
  // (the house is all of its rooms, the hall the one the show's lamps hang in)
  house = hall = {}; powerT = 0; powerS = 99;
  panel = a["breaker"].size() == 6; shows = a["heads"].size() > 0;
  if (panel) panelAt = {(a["breaker"][0].f() + a["breaker"][3].f()) / 2, (a["breaker"][1].f() + a["breaker"][4].f()) / 2 + 0.3f, (a["breaker"][2].f() + a["breaker"][5].f()) / 2};
  for (auto& r : a["rooms"].list()) {
    if (std::fabs(r[0].f()) > 45 || std::fabs(r[1].f()) > 45 || std::fabs(r[2].f()) > 45 || std::fabs(r[3].f()) > 45) continue;
    Box3 b;
    b.add({r[0].f(), lv + r[4].f() - 0.5f, r[1].f()}); b.add({r[2].f(), lv + r[5].f() + 1.2f, r[3].f()});
    house.add(b.lo); house.add(b.hi);
    if (shows && hall.empty() && b.holds({a["heads"][0][0].f(), lv + a["heads"][0][1].f(), a["heads"][0][2].f()})) hall = b;
  }
  for (auto& q : a["bomb"]["sites"].list()) spot(q["x"].f(), lv, q["z"].f());
  for (auto& q : a["labels"].list()) spot(q[0].f(), lv, q[1].f());
  for (auto& q : a["up"]["spots"].list()) spot(q[0].f(), uy, q[1].f());
  for (auto& q : a["top"]["spots"].list()) spot(q[0].f(), a["top"]["y"].f(lv), q[1].f());
  for (auto& s : a["bomb"]["plan"].list()) for (const char* k : {"hold", "keep"}) for (auto& q : s[k].list()) spot(q[0].f(), q[4].f() > 0 ? uy : lv, q[1].f());
  for (auto& q : a["hot"].list()) spot(q[0].f(), lv, q[1].f());
  for (auto& q : a["posts"].list()) spot(q["x"].f(), q["y"].f(lv), q["z"].f());
  // (and where all that leaves a gap, a square of the floor itself)
  if (!d.map->country()) for (float y : {lv, uy}) for (float x = -hx + 6; x < hx - 4; x += 9) for (float z = -hz + 6; z < hz - 4; z += 9) spot(x, y, z);
  war = {};
  if (d.mode == M_WAR) { warBegin(); places.clear(); for (int k = 0; k < 2; k++) for (auto& f : war.fronts) if ((int)f.ins.size() > k) places.push_back(f.ins[(size_t)k * 7 % f.ins.size()]); }
  craftBegin();
  chat.begin(this);
}
int Match::foeOf(int id) const { for (auto& q : minds) if (q->who == id) return q->target != NOONE && q->foes[q->target].now ? q->target : NOONE; return NOONE; }
bool Match::atPanel(const Player& p) const {
  vec3 d = panelAt - p.eyeAt();
  float l = length(d);
  return panel && powerT <= 0 && powerS > 5 && l < 2.1f && dot(d, lookDir(p.yaw, p.pitch)) > 0.55f * l;
}
float Match::light(vec3 p) const {
  if (powerT > 0 && house.holds(p)) return 0.22f;
  float s = shows ? ShowTime::at(time) : -1;
  return s > 1 && s < 22.5f && hall.holds(p) ? 0.4f : 1;
}
Player* Match::add(const std::string& name, int team, bool bot) {
  Player p;
  p.id = (int)pl.size(); p.used = true; p.bot = bot; p.name = name; p.look = (int)(hashStr(name) % 3);
  if (team < 0) { int n[2] = {0, 0}; for (auto& q : pl) if (q.used) n[q.team]++; team = n[0] <= n[1] ? 0 : 1; }
  p.team = p.side = team;
  if (def.mode == M_WAR) { int n = 0; for (auto& q : pl) n += q.used && q.team == team; p.squad = n / SQUAD; }
  p.ping = bot ? rng.i(18, 66) : 0;
  pl.push_back(p);
  Player& q = pl.back();
  if (bot) { minds.push_back(std::make_unique<BotMind>()); minds.back()->who = q.id; minds.back()->begin(*this, q); }
  return &q;
}

// ---------------------------------------------------------------- what they carry
static const char* CLASS_GUNS[5][3] = {{"AK47", "M4A1", "SAK21"}, {"MP5", "HONEY_BADGER", "MP5"}, {"MP5", "M4A1", "HONEY_BADGER"}, {"HUNTING_RIFLE", "H6", "HUNTING_RIFLE"}, {"SHOTGUN", "AA12", "DB_SHOTGUN"}};
Kit Match::kitOf(const std::string& name) {
  Rng r(hashStr(name) ^ 0x51f7);
  float u = r.f();
  return kitFor(u < 0.34f ? 0 : u < 0.54f ? 1 : u < 0.75f ? 2 : u < 0.87f ? 3 : 4, r);
}
Kit Match::kitFor(int k, Rng& r) {
  Kit o;
  o.klass = k;
  o.gun = guns.id(CLASS_GUNS[k][r.i(0, 2)]);
  static const char* SIDES[4] = {"PISTOL", "REVOLVER", "DEAGLE", "G34"};
  static const char* BLADES[6] = {"FISTS", "BAT", "MACHETE", "KNIFE", "KNIFE", "SPIKED_BAT"};
  o.side = guns.id(SIDES[r.i(0, 3)]); o.melee = guns.id(BLADES[r.i(0, 5)]);
  auto fit = [&](int g) { int b = 0; for (int s = 0; s < 4; s++) { int n = r.i(0, 3); if (r.chance(s == 0 ? 0.75f : 0.45f) && n && guns.takes(g, s, n)) b |= n << (s * 2); } return b; };
  o.parts = fit(o.gun); o.sideParts = fit(o.side);
  o.paint = r.chance(0.72f) ? r.i(1, 17) : 0; o.sidePaint = r.chance(0.5f) ? r.i(1, 17) : 0;
  o.medic = k == 2;
  o.ammo = k == 0 ? 1.5f : 1;
  if (r.chance(0.4f)) o.extra[0] = {guns.grenade, 2, 0, 0};
  o.extra[2] = {guns.hp, r.chance(0.4f) ? 2 : 1, 0, 0};
  if (k < 3 && r.chance(0.35f)) o.extra[1] = {r.chance(0.45f) ? guns.claymore : guns.betty, 2, 0, 0};
  if (k == 4 && r.chance(0.35f)) o.extra[0] = {guns.id(r.chance(0.6f) ? "MP5" : "HONEY_BADGER"), 1, 0, 0};
  if (k == 3) { o.extra[0] = {guns.c4, 2, 0, 0}; o.extra[1] = {guns.insert, 1, 0, 0}; }
  if (k == 0) { const bool a = r.chance(0.55f); o.lay[0] = a ? guns.ammobox : guns.plates; if (r.chance(0.5f)) o.lay[1] = a ? guns.plates : guns.ammobox; }
  return o;
}
void Match::give(Player& p) {
  const Kit& k = p.kit;
  for (auto& s : p.slot) s = {};
  auto gun = [&](int item, int parts, int paint, float mags) {
    Carry c;
    const GunDef* d = guns.of(item);
    c.item = item; c.parts = parts; c.paint = paint;
    if (d && !d->melee && !d->thrown) { c.mag = guns.magOf(*d, parts); c.spare = (int)std::lround(d->mag * mags * k.ammo); }
    return c;
  };
  const GunDef* d = guns.of(k.gun);
  p.slot[0] = gun(k.gun ? k.gun : guns.ak, k.parts, k.paint, d && d->mag <= 8 ? 6 : 5);
  p.slot[1] = gun(k.side ? k.side : guns.id("PISTOL"), k.sideParts, k.sidePaint, 4);
  p.slot[2] = gun(k.melee ? k.melee : guns.fists, 0, 0, 0);
  p.slot[3].item = guns.grenade; p.slot[3].spare = 2;
  if (k.medic) { p.slot[4].item = guns.hp; p.slot[4].spare = 2; }
  if (k.lay[0]) { p.slot[4].item = k.lay[0]; p.slot[4].spare = 1; }
  if (const int c = charges(k)) { p.slot[4].item = c; p.slot[4].spare = 2; }
  if (k.five.item) p.slot[4] = gun(k.five.item, k.five.parts, k.five.paint, 4);
  int at = 5;
  // (a submachine gun is in the sixth, where he has put it: his SP shots after it)
  const bool sub = k.extra[0].item && kindOf(k.extra[0].item) == IK_GUN;
  if (k.medic && k.sp && !sub) { p.slot[at].item = guns.sp; p.slot[at].spare = 2; at++; }
  for (auto& e : k.extra) if (e.item && at < ZAP_SLOT) {
    if (e.item == guns.grenade) { p.slot[3].spare += e.n; continue; }
    ItemKind kd = kindOf(e.item);
    if (kd == IK_GUN) p.slot[at] = gun(e.item, e.parts, e.paint, 4); else { p.slot[at].item = e.item; p.slot[at].spare = e.n; }
    at++;
  }
  if (k.medic && k.sp && sub && at < ZAP_SLOT) { p.slot[at].item = guns.sp; p.slot[at].spare = 2; at++; }
  if (k.lay[1] && at < ZAP_SLOT) { p.slot[at].item = k.lay[1]; p.slot[at].spare = 1; }
  if (k.medic) p.slot[ZAP_SLOT].item = guns.zap; else if (k.klass == 0) p.slot[ZAP_SLOT].item = guns.torch; else if (k.klass == 3) p.slot[ZAP_SLOT].item = guns.spy; else if (k.klass == 4 && guns.rpg) p.slot[ZAP_SLOT] = gun(guns.rpg, 0, 0, 2);
  for (auto& s : p.slot) s.full = s.spare;
  p.klass = k.klass;
}

// ---------------------------------------------------------------- in and out of the world
vec3 Match::spawnPlace(const Player& p, float& yaw) {
  if (def.mode == M_WAR) return warPlace(p, yaw);
  const Json& sp = arena()["spawns"];
  int end = def.mode == M_BOMB ? (p.team == attackers ? 0 : 1) : p.side;
  auto facing = [&](vec3 at) { vec3 c{0, 0, 0}; int n = 0; for (auto& e : pl) if (e.used && e.alive && foes(p, e)) c += e.p, n++; if (n) c = c / (float)n; vec3 d = c - at; return std::atan2(-d.x, -d.z); };
  std::vector<std::pair<vec3, float>> can;
  for (int s = 0; s < 2; s++) if (def.mode == M_FFA || s == end) for (auto& q : sp[s].list()) can.push_back({{q["x"].f(), q["y"].f(level()), q["z"].f()}, q["yaw"].f()});
  if (rounds_() && !can.empty()) {
    // one's own place among one's own
    int k = 0;
    for (auto& e : pl) { if (e.id == p.id) break; if (e.used && e.team == p.team) k++; }
    if (p.team == attackers && k < (int)ring.size()) { yaw = ring[k].second; return ring[k].first; }
    auto& c = can[k % can.size()];
    yaw = c.second;
    return c.first;
  }
  // (a place with squares before its two fronts: everybody comes in out there, looking at what he is about to run into)
  if (const Json& sq = arena()["squares"]; sq.size()) {
    for (int k = 0; k < 40; k++) {
      int e = def.mode == M_FFA ? (int)rng.i(0, 1) : end;
      const Json& r = sq[e][(size_t)rng.i(0, std::max(0, (int)sq[e].size() - 1))];
      int n = nav.nodeAt({rng.f(r[0].f(), r[2].f()), level() + 0.2f, rng.f(r[1].f(), r[3].f())});
      if (n < 0 || nav.reachable(n) != 1) continue;
      vec3 q = nav.place(n), f{0, 0, sp[e][0]["z"].f() * 0.55f};
      if (std::fabs(q.y - level()) < 0.6f) can.push_back({q, std::atan2(q.x - f.x, q.z - f.z)});
    }
    // (everybody for himself: that is only how it begins. After that anywhere, wherever nobody looks, or they would be waited for out there)
    if (def.mode == M_FFA && p.deaths > 0) for (int k = 0; k < 40; k++) {
      vec3 q;
      if (!nav.random(rng, {0, level() + 1, 0}, std::max(arena()["hx"].f(48), arena()["hz"].f(40)), q)) continue;
      // (looking the way there is most to see)
      float far_ = 0, yaw_ = 0, a0 = rng.f() * TAU;
      for (int i = 0; i < 8; i++) { RayHit h; float a = a0 + i * TAU / 8, l = world.ray(q + vec3(0, 1.4f, 0), lookDir(a, 0), 30, h) ? h.t : 30.0f; if (l > far_) far_ = l, yaw_ = a; }
      can.push_back({q, yaw_});
    }
    float best = -1e9f;
    size_t pick = 0;
    for (size_t k = 0; k < can.size(); k++) {
      vec3 q = can[k].first;
      float s = rng.f() * 14, nf = 1e9f, nm = 1e9f;
      bool seen = false;
      for (auto& e : pl) {
        if (!e.used || !e.alive || e.id == p.id) continue;
        float d = dist(e.p, q);
        if (foes(p, e)) { nf = std::min(nf, d); if (d < 60 && !seen && world.clear(e.eyeAt(), q + vec3(0, 1.4f, 0))) seen = true; }
        else nm = std::min(nm, d);
      }
      s += std::min(nf, 45.0f) * (def.mode == M_FFA ? 1.6f : 0.9f) - (nf < 12 ? 120 : 0) - (seen ? 60 : 0) - (nm < 1.3f ? 200 : 0);
      if (s > best) best = s, pick = k;
    }
    yaw = can[pick].second;
    return can[pick].first;
  }
  vec3 own;
  for (auto& c : can) own += c.first / (float)std::max<size_t>(1, can.size());
  // (anywhere behind one's own side's lines, out of sight of the other)
  size_t fixed = can.size();
  float hx = arena()["hx"].f(48), hz = arena()["hz"].f(40);
  for (int k = 0; k < 40; k++) { vec3 q; if (nav.random(rng, def.mode == M_FFA ? vec3(0, level() + 1, 0) : own, def.mode == M_FFA ? std::max(hx, hz) : 30, q)) can.push_back({q, 1e9f}); }
  float best = -1e9f;
  size_t pick = 0;
  for (size_t k = 0; k < can.size(); k++) {
    vec3 q = can[k].first;
    float s = rng.f() * 6, nf = 1e9f, nm = 1e9f;
    bool seen = false;
    for (auto& e : pl) {
      if (!e.used || !e.alive || e.id == p.id) continue;
      float d = dist(e.p, q);
      if (foes(p, e)) { nf = std::min(nf, d); if (d < 60 && !seen && world.clear(e.eyeAt(), q + vec3(0, 1.4f, 0))) seen = true; }
      else nm = std::min(nm, d);
    }
    if (nf < 12) s -= 120;
    s += std::min(nf, 45.0f) * 0.9f;
    if (seen) s -= 60;
    if (nm < 1.3f) s -= 200;
    if (def.mode != M_FFA) s -= std::max(0.0f, dist(q, own) - 10) * 0.35f;
    if (k < fixed) s += 6;
    if (s > best) best = s, pick = k;
  }
  yaw = can[pick].second < 1e8f ? can[pick].second : facing(can[pick].first);
  return can[pick].first;
}
void Match::spawn(Player& p, bool) {
  craftOut(p);
  float yaw = 0;
  p.p = spawnPlace(p, yaw);
  vec3 nest; float nestYaw = 0;
  if (p.kit.klass == 3 && insertion(p, nest, nestYaw)) {
    p.p = nest; yaw = nestYaw;
    logf("insert: %s comes back at %.0f %.0f", p.name.c_str(), nest.x, nest.z);
    for (auto& t : thrown) if (t.live && t.set && t.item == guns.insert && t.by == p.id) t.live = false;
  }
  p.p.y = world.ground(p.p.x, p.p.z, p.p.y + 0.4f, 0.2f) + 0.01f;
  p.v = {}; p.yaw = yaw; p.pitch = 0; p.cmd.yaw = yaw; p.cmd.pitch = 0; p.cmd.b = 0;
  p.st = STANDS_UP; p.ground = true; p.slideT = 0; p.sweptT = p.dryT = 0; p.stamina = 100; p.tired = false; p.sprinting = false; p.was = 0;
  p.hp = 100; p.hurtT = 99; p.alive = true; p.out = false; p.guardT = GUARD; p.aliveT = 0; p.heat = 0; p.reloadT = 0; p.useT = 0; p.meleeT = p.throwT = p.blowT = -1; p.coolT = 0; p.actT = 0; p.row = 0; p.armor = p.ammoT = p.plateT = 0; p.torch = false; p.spotT = p.spyT = 0; p.spotBy = NOONE;
  for (auto& h : p.hurts) h = {};
  p.downT = 99; p.helpT = 0; p.helps = p.helpedBy = NOONE; p.dropId = 0;
  give(p);
  p.cur = 0; p.back = 1; p.switchT = 0.42f;
  emit({Ev::SPAWN, p.id, NOONE, p.slot[0].item, 0, p.p, {}, {}, yaw});
}
void Match::heal(Player& p, float n) { p.hp = std::min(100.0f, p.hp + n); }
void Match::pay(Player& p, PayWhy why, int n) {
  p.score += n / 10;
  n *= p.gain;
  p.xp += n; p.xpAll += (u32)n; p.level = levelAt(p.xpAll).level;
  emit({Ev::PAY, p.id, NOONE, 0, n, {}, {}, {}, (float)why});
}
void Match::hurt(Player& p, float much, int by, int item, bool head, vec3 dir, vec3 at) {
  if (!p.alive || much <= 0 || phase == OVER || phase == WARMUP || p.guardT > 0 || (p.gm & (GMB_GOD | GMB_FLY))) return;
  if (rounds_() && phase == ROUND_OVER) return;
  if (by != NOONE && by != p.id && by < (int)pl.size() && (pl[by].gm & GMB_ONE)) much = p.hp + 1, p.armor = 0;
  // (his plates first: they cover his body, not his head, and nothing against a fall)
  const float all = much;
  if (p.armor > 0 && !head && by != NOONE) { const float k = std::min(p.armor, much); p.armor -= k; much -= k; }
  p.hp -= much;
  p.hurtT = 0;
  if (by != NOONE && by != p.id) {
    p.lastFoe = by;
    Player::Hurt* h = nullptr;
    for (auto& q : p.hurts) if (q.by == by) h = &q;
    if (!h) { h = &p.hurts[0]; for (auto& q : p.hurts) if (q.at < h->at) h = &q; *h = {by, 0, -99}; }
    h->much += all; h->at = (float)time;
    emit({Ev::MARK, by, p.id, item, p.hp <= 0 ? 2 : 1, at, {}, {}, head ? 1.0f : 0, all});
  }
  emit({Ev::HURT, p.id, by, item, 0, at, {}, dir, all});
  if (p.hp <= 0) die(p, by, item, head, dir);
}
void Match::die(Player& p, int by, int item, bool head, vec3 dir) {
  craftOut(p);
  p.hp = 0; p.armor = 0; p.torch = false; p.alive = false; p.deaths++; p.row = 0; p.killer = by; p.killedBy = item; p.killedHead = head; p.diedAt = p.p; p.diedOf = wentOff; p.respawnT = def.mode == M_WAR ? WAR_BACK : RESPAWN; p.actT = 0; p.front = -1; p.strayT = 0;
  p.aiming = false;
  if (rounds_()) p.out = true;
  p.downT = 0; p.helpT = 0; p.helps = p.helpedBy = NOONE;
  p.fell = {p.p.x, world.ground(p.p.x, p.p.z, p.p.y + 0.3f, 0.2f), p.p.z};
  const size_t lay = dropped.size();
  drop(p, p.cur < 2 ? p.cur : 0);
  p.dropId = dropped.size() > lay ? dropped.back().id : 0;
  if (p.bomb) { p.bomb = false; bomb.s = Bomb::LIES; bomb.fresh = false; bomb.yaw = p.yaw + 0.7f; bomb.p = {p.p.x, world.ground(p.p.x, p.p.z, p.p.y + 0.3f, 0.1f), p.p.z}; bomb.by = NOONE; emit({Ev::DROPPED, p.id, NOONE, 0, 1, bomb.p}); chat.dropped(bomb.p); }
  nav.markDanger(p.p, 60);
  Ev e{Ev::DEAD, p.id, by, item, head, p.p + vec3(0, 1, 0), {}, dir};
  e.b = (float)(ofThat + 1);
  const GunDef* d = guns.of(item);
  e.a = d ? d->power : 3;
  if (guns.blasts(item) || (d && d->rocketSpeed > 0)) e.a = 4;
  emit(e);
  if (by != NOONE && by != p.id) {
    Player& k = pl[by];
    k.kills++; k.row++; k.best = std::max(k.best, k.row);
    if (head) k.heads++;
    k.multi = time - k.multiT < 4 ? k.multi + 1 : 1; k.multiT = (float)time;
    pay(k, PAY_KILL, 500);
    if (head) pay(k, PAY_HEAD, 500);
    if (k.multi > 1) pay(k, PAY_MULTI, 500 * std::min(6, k.multi));
    if (def.mode == M_TDM) score[k.team]++;
    // (whoever had marked him for the others)
    if (p.spotT > 0 && p.spotBy != NOONE && p.spotBy != by && pl[p.spotBy].used && !foes(pl[p.spotBy], k)) pay(pl[p.spotBy], PAY_HELPED, 250);
    for (auto& h : p.hurts) if (h.by != NOONE && h.by != by && h.much > 8 && time - h.at < 8) { pl[h.by].assists++; pay(pl[h.by], PAY_ASSIST, 250); }
  } else if (def.mode == M_TDM && by == p.id) score[p.team ^ 1]++;
  p.spotT = 0;
  if (def.mode == M_WAR && phase == PLAY) score[p.team] = std::max(0, score[p.team] - 1);
  for (auto& m : minds) m->heardDeath(*this, p, by);
  chat.fell(p, by != NOONE ? &pl[by] : nullptr, head, guns.blasts(item) || (d && d->rocketSpeed > 0));
  if (rounds_()) { int up = 0, left = 0; for (auto& q : pl) if (q.used && q.alive) (q.team == p.team ? up : left)++; if (up == 1) chat.alone(p.team, left); }
}
// ---------------------------------------------------------------- a medic, and those who are down
bool Match::saves(const Player& p, const Player& q) const {
  if (def.mode == M_FFA || phase != PLAY || !p.kit.medic || !p.used || !p.alive || !q.used || q.alive || q.id == p.id || q.team != p.team) return false;
  return q.helpedBy == p.id || (q.helpedBy == NOONE && q.downT > 0.7f && q.downT < DOWN_T);
}
int Match::toHelp(const Player& p) const {
  if (!p.kit.medic || !p.alive || !p.ground || p.swim || p.sweptT > 0 || p.actT > 0 || p.bomb) return NOONE;
  // (the bomb first)
  if (rounds_() && (bomb.s == Bomb::LIES || bomb.s == Bomb::ARMED) && dist(p.p, bomb.p) < TAKE_R) return NOONE;
  int k = NOONE;
  float best = HELP_R;
  for (auto& q : pl) {
    if (!saves(p, q)) continue;
    vec3 d = q.fell - p.p;
    const float l = std::hypot(d.x, d.z), at = l - (q.id == p.helps ? 0.5f : 0);
    if (l > HELP_R || at > best || std::fabs(d.y) > 1.2f) continue;
    if (l > 0.9f && dot(vec3(d.x, 0, d.z), lookDir(p.yaw, 0)) < 0.25f * l) continue;
    if (!world.clear(p.p + vec3(0, 0.9f, 0), q.fell + vec3(0, 0.35f, 0))) continue;
    best = at; k = q.id;
  }
  return k;
}
void Match::help(Player& p, bool use) {
  const int k = use && zaps(p) ? toHelp(p) : NOONE;
  if (p.helps != k && p.helps != NOONE) { if (pl[p.helps].helpedBy == p.id) pl[p.helps].helpedBy = NOONE; p.helpT = 0; }
  p.helps = k;
  if (k == NOONE) { p.helpT = 0; return; }
  Player& q = pl[k];
  if (p.helpT <= 0) { q.helpedBy = p.id; p.reloadT = p.useT = 0; emit({Ev::REVIVE, q.id, p.id, 0, 0, q.fell}); }
  if ((p.helpT += TICK) < HELP_T) return;
  // he is up again: with what he had, half well, where he fell
  p.helpT = 0; p.helps = NOONE; p.revives++;
  for (auto& d : dropped) if (d.live && q.dropId && d.id == q.dropId) d.live = false;
  q.p = q.fell + vec3(0, 0.01f, 0); q.v = {}; q.st = CROUCHES; q.ground = true; q.slideT = 0; q.sweptT = q.dryT = 0; q.stamina = 60; q.tired = q.sprinting = q.swim = false; q.was = 0; q.cmd.b = 0; q.cmd.slot = -1;
  q.alive = true; q.out = false; q.ready = q.bot; q.hp = 50; q.hurtT = 0; q.guardT = 1.5f; q.aliveT = 0; q.heat = q.reloadT = q.useT = q.coolT = q.actT = 0; q.meleeT = q.throwT = -1; q.switchT = 0.6f; q.killer = NOONE;
  q.downT = 99; q.helpedBy = NOONE; q.dropId = 0;
  for (auto& h : q.hurts) h = {};
  emit({Ev::REVIVE, q.id, p.id, 0, 1, q.p, {}, {}, q.yaw});
  pay(p, PAY_REVIVE, 1000);
  chat.helped(q, p);
}
// ---------------------------------------------------------------- a mechanic, and what he puts down for the others
bool Match::lacks(const Player& p, int item) const {
  if (item == guns.plates) return p.plateT <= 0 && p.armor < ARMOR * 0.7f;
  if (p.ammoT > 0) return false;
  for (auto& s : p.slot) if (s.full > 0 && kindOf(s.item) == IK_GUN && s.spare <= s.full * 0.8f) return true;
  if (charges(p.kit) && p.slot[4].spare < p.slot[4].full) return true;
  return p.slot[3].full > 0 && p.slot[3].spare < p.slot[3].full;
}
void Match::supply(Thrown& t) {
  // (what it stood on is gone: down with it)
  const float g = world.ground(t.p.x, t.p.z, t.foot + 0.05f, 0.06f);
  if (g < t.foot - 0.05f) { t.foot = std::max(g, t.foot - 5 * TICK); t.p.y = t.foot; }
  if (t.t > LAY_T || t.left <= 0 || t.by == NOONE || !pl[t.by].used) { t.live = false; return; }
  if (phase != PLAY || t.t < 0.7f) return;
  for (auto& q : pl) {
    if (!q.used || !q.alive || (q.id != t.by && foes(pl[t.by], q)) || std::fabs(q.p.y - t.foot) > 1.3f || std::hypot(q.p.x - t.p.x, q.p.z - t.p.z) > LAY_R || !lacks(q, t.item)) continue;
    if (t.item == guns.plates) q.armor = ARMOR, q.plateT = TAKE_AGAIN;
    else {
      for (auto& s : q.slot) if (s.full > 0 && kindOf(s.item) == IK_GUN) s.spare = std::max(s.spare, s.full);
      // (and one grenade)
      if (Carry& s = q.slot[3]; s.full > 0 && s.spare < s.full) s.item = guns.grenade, s.spare++;
      if (Carry& s = q.slot[4]; charges(q.kit) && s.spare < s.full) s.item = charges(q.kit), s.spare++;
      q.ammoT = TAKE_AGAIN;
    }
    t.left--;
    emit({Ev::TOOK, q.id, t.by, t.item, 0, t.p});
    if (q.id != t.by) pay(pl[t.by], t.item == guns.plates ? PAY_PLATE : PAY_SUPPLY, 250);
    if (t.left <= 0) break;
  }
}
// ---------------------------------------------------------------- a sniper's scope: a moment on somebody, and all of his side see him, through walls too
void Match::spy(Player& p) {
  if ((p.spyT += TICK) < 0.35f || phase != PLAY) return;
  p.spyT = 0.2f;
  const vec3 o = p.eyeAt(), d = lookDir(p.yaw, p.pitch);
  Player* k = nullptr;
  float best = 1;
  for (auto& q : pl) {
    if (!q.used || !q.alive || !foes(p, q)) continue;
    const vec3 m = q.p + vec3(0, q.tall() * 0.6f, 0) - o;
    const float l = length(m);
    if (l > SPOT_FAR || l < 1 || dot(m, d) <= 0) continue;
    // (how far beside the middle of it he stands)
    const float off = length(m - d * dot(m, d)) / (0.8f + l * 0.012f);
    if (off < best && sees(p, q)) best = off, k = &q;
  }
  if (!k) return;
  const bool anew = k->spotT <= 0;
  k->spotT = SPOT_T; k->spotBy = p.id;
  if (!anew) return;
  emit({Ev::SPOTTED, k->id, p.id, guns.spy, 0, k->p});
  if (time - k->spotPaid > 20) { k->spotPaid = time; pay(p, PAY_SPOT, 50); }
}
bool Match::stays(const Player& p) const {
  if (p.helpedBy != NOONE) return true;
  if (p.respawnT < -5 || p.downT >= DOWN_T) return false;
  for (auto& q : pl) if (saves(q, p) && dist(q.p, p.fell) < 18) return true;
  return false;
}
void Match::drop(Player& p, int s) {
  Carry& c = p.slot[s];
  if (!c.item || kindOf(c.item) != IK_GUN) return;
  Dropped d;
  d.item = c.item; d.parts = c.parts; d.paint = c.paint; d.mag = c.mag; d.spare = c.spare; d.p = p.p + vec3(0, 0.5f, 0); d.yaw = p.yaw + rng.f(-1, 1); d.live = true; d.id = ids++;
  dropped.push_back(d);
}
bool Match::sees(const Player& a, const Player& b) const {
  vec3 o = a.eyeAt();
  if (world.clear(o, b.p + vec3(0, b.eye() + 0.02f, 0))) return true;
  return world.clear(o, b.p + vec3(0, b.tall() * 0.55f, 0));
}
void Match::say(Player& p, const std::string& t, bool team) { Ev e{Ev::SAY, p.id, NOONE, 0, team}; e.text = t; emit(e); }
int Match::placeOf(const Player& p) const { int k = 0; for (auto& q : pl) if (q.used && q.id != p.id && (q.score > p.score || (q.score == p.score && q.id < p.id))) k++; return k; }

// ---------------------------------------------------------------- a sixtieth of a second
void Match::step() {
  time += TICK;
  phaseT -= TICK;
  powerS += TICK;
  if (powerT > 0 && (powerT -= TICK) <= 0) { powerT = powerS = 0; world.power = true; emit({Ev::POWER, NOONE, NOONE, 0, 1, panelAt}); }
  if (phase == WARMUP && !begun) {
    waits = false;
    for (auto& p : pl) waits |= p.used && !p.bot && !p.picked;
    if (waits && (heldT += TICK) < 60) phaseT = rounds_() ? 0.5f : COUNT; else waits = false;
  }
  if (phase == WARMUP) {
    if (phaseT <= 0) { phase = PLAY; phaseT = 0; if (!rounds_()) clock = def.mode == M_WAR ? WAR_TIME : TDM_TIME; emit({Ev::GO}); if (rounds_()) { phase = WARMUP; nextRound(); } }
  } else if (phase == PLAY && !halted) clock -= TICK;
  bots();
  craftStep();
  bool hold = phase == WARMUP || phase == OVER;              // (nobody goes before the clock has run down)
  for (auto& p : pl) {
    if (!p.used) continue;
    if (!p.alive) {
      p.respawnT -= TICK; p.downT += TICK;
      if (p.helpedBy != NOONE && (!pl[p.helpedBy].alive || pl[p.helpedBy].helps != p.id)) p.helpedBy = NOONE;
      if (phase != OVER && !rounds_() && p.respawnT <= 0 && (p.bot ? !stays(p) : p.ready)) { p.ready = p.bot; if (def.mode == M_WAR && p.bot) for (auto& m : minds) if (m->who == p.id) { p.deployAt = m->deploy(*this, p); break; } spawn(p); }
      continue;
    }
    p.aliveT += TICK; p.hurtT += TICK; p.shotT += TICK;
    if (p.gm & GMB_AMMO) for (auto& s : p.slot) if (const ItemKind k = kindOf(s.item); k == IK_GUN) { if (const GunDef* d = guns.of(s.item)) s.mag = guns.magOf(*d, s.parts), s.spare = std::max(s.spare, s.full); } else if (k == IK_THROW || k == IK_SHOT) s.spare = std::max(s.spare, std::max(2, s.full));
    if (!world.belts.empty()) world.rides(p.p);
    if (p.guardT > 0 && phase != WARMUP) p.guardT -= TICK;
    if (p.ammoT > 0) p.ammoT -= TICK;
    if (p.plateT > 0) p.plateT -= TICK;
    for (auto& s : p.slot) if ((guns.lays(s.item) || (s.item == guns.c4 && !c4Out(p))) && s.spare < s.full && (s.backT += TICK) >= LAY_BACK) s.spare++, s.backT = 0;
    if (p.hp < 100 && p.hurtT > REGEN_AFTER) p.hp = std::min(100.0f, p.hp + REGEN_RATE * TICK);
    Cmd c = p.cmd;
    if (hold) c.b &= ~(BT_FWD | BT_BACK | BT_LEFT | BT_RIGHT | BT_JUMP | BT_FIRE | BT_SPRINT | BT_MELEE), c.free = false;
    if (c.b & BT_USE && !(p.was & BT_USE) && atPanel(p)) { powerT = DARK_T; powerS = 0; world.power = false; emit({Ev::POWER, p.id, NOONE, 0, 0, panelAt}); }
    help(p, c.b & (BT_USE | BT_FIRE));   // (only with the defibrillator in his hands)
    simulate(p, c);
    p.cmd.slot = -1;
    u32 by = NOBODY, what = 0;
    float k = world.crushed(p.p, p.v, 0.32f, p.tall(), by, what);
    if (p.struckT > 0) p.struckT -= TICK;
    if (k > 0.9f && (what != p.struckOf || p.struckT <= 0)) { p.struckOf = what; p.struckT = 0.8f; hurt(p, (k - 0.6f) * 12, by < pl.size() ? (int)by : NOONE, 0, false, {0, -1, 0}, p.p + vec3(0, 1.2f, 0)); }
  }
  // nobody stands in anybody
  for (size_t i = 0; i < pl.size(); i++) for (size_t j = i + 1; j < pl.size(); j++) {
    Player &a = pl[i], &b = pl[j];
    if (!a.alive || !b.alive || a.ride != 255 || b.ride != 255 || std::fabs(a.p.y - b.p.y) > 1.3f) continue;
    float dx = b.p.x - a.p.x, dz = b.p.z - a.p.z, d2 = dx * dx + dz * dz;
    if (d2 > 0.36f || d2 < 1e-6f) continue;
    float d = std::sqrt(d2), k = (0.6f - d) * 0.12f / d;
    vec3 qa = a.p - vec3(dx * k, 0, dz * k), qb = b.p + vec3(dx * k, 0, dz * k);
    if (world.fits(qa, 0.34f, a.tall())) a.p = qa;
    if (world.fits(qb, 0.34f, b.tall())) b.p = qb;
  }
  things();
  chat.tick();
  world.step(TICK);
  // (a car has come apart: a moment later its tank goes as well)
  for (auto& w : world.wrecks) { bangs.push_back({0.08f, w.at, w.by < pl.size() ? (int)w.by : NOONE}); emit({Ev::PANE, NOONE, NOONE, 0, 0, w.at, {}, {0, 1, 0}}); }
  world.wrecks.clear();
  for (size_t i = 0; i < bangs.size(); i++) if ((bangs[i].t -= TICK) <= 0) { Bang b = bangs[i]; bangs.erase(bangs.begin() + i--); blast(b.at, 6.4f, 135, b.by, guns.grenade, 1.4f); }
  // (what has changed of it: the ways bots know, a little of it at a time)
  for (auto& b : world.changed) nav.stale(b);
  world.changed.clear();
  nav.mend(world, 26);
  rules();
}
bool Match::dark(bool off) {
  if (!panel) return false;
  powerT = off ? DARK_T : 0; powerS = 0; world.power = !off;
  emit({Ev::POWER, NOONE, NOONE, 0, off ? 0 : 1, panelAt});
  return true;
}
void Match::end() {
  int who = -1;
  if (def.mode == M_FFA) { for (auto& p : pl) if (p.used && p.kills > 0 && (who < 0 || p.kills > pl[who].kills)) who = p.id; }
  else if (score[0] != score[1]) who = score[1] > score[0];
  finish(who);
}
void Match::finish(int team) {
  if (phase == OVER) return;
  phase = OVER; phaseT = 14; winner = team;
  // whoever did most of all, and of two the same whoever fell less
  best = NOONE;
  for (auto& p : pl) if (p.used && p.score > 0 && (best == NOONE || p.score > pl[best].score || (p.score == pl[best].score && p.deaths < pl[best].deaths))) best = p.id;
  if (best != NOONE) pay(pl[best], PAY_MVP, 2500);
  for (auto& p : pl) if (p.used) {
    bool won = def.mode == M_FFA ? p.id == team : p.team == team;
    if (won) pay(p, PAY_WIN, 5000);
    pay(p, PAY_MATCH, 1500);
    int place = placeOf(p), n = place == 0 ? 3000 : place == 1 ? 2000 : place == 2 ? 1000 : 0;
    if (p.kills >= 5) n += std::min(2000, 500 * (p.kills / std::max(1, p.deaths)));
    n += std::min(3000, 150 * p.assists);
    if (n) pay(p, PAY_PLAYED, n);
  }
  emit({Ev::OVER, NOONE, NOONE, 0, team});
  chat.over();
}
void Match::rules() {
  if (phase == OVER) return;
  if (rounds_()) { bombRules(); return; }
  if (def.mode == M_WAR) { warRules(); return; }
  if (phase != PLAY) return;
  if (def.mode == M_FFA) {
    int best = -1, most = -1;
    for (auto& p : pl) if (p.used && p.kills > most) most = p.kills, best = p.id;
    if (most >= goal || clock <= 0) finish(best);
    return;
  }
  if (score[0] >= goal || score[1] >= goal || clock <= 0) finish(score[0] == score[1] ? -1 : score[0] > score[1] ? 0 : 1);
}

// ---------------------------------------------------------------- search and destroy
void Match::nextRound() {
  attackers = ((round - 1) / 4) & 1;
  begun = true;
  bomb = {};
  if (powerT > 0) powerT = 0, powerS = 99, world.power = true;
  thrown.clear(); dropped.clear(); bangs.clear();
  if (round > 1) { world.reset(); world.build(*def.map, *def.models); float hx = arena()["hx"].f(120), hz = arena()["hz"].f(120); nav.build(world, {-hx, level() - 3, -hz}, {hx, level() + 16, hz}); std::fill(world.cellDirty.begin(), world.cellDirty.end(), 1); }
  for (auto& p : pl) if (p.used) { p.alive = false; p.bomb = false; }
  layBomb();
  for (auto& p : pl) if (p.used) spawn(p);
  phase = WARMUP; phaseT = PREP; clock = ROUND_TIME;
  for (auto& m : minds) m->newRound(*this);
  emit({Ev::ROUND, NOONE, NOONE, 0, round});
}
// the bomb lies on the ground where they come in, and they stand round it, every one as far from it as the next. Who wants it takes it
void Match::layBomb() {
  const Json& sp = arena()["spawns"][0];
  int n = 0, us = 0;
  for (auto& p : pl) if (p.used && p.team == attackers) n++, us += !p.bot;
  ring.clear();
  bomb = {};
  bomb.s = Bomb::LIES; bomb.fresh = true; bomb.yaw = rng.f() * TAU;
  if (!sp.size()) return;
  vec3 mid;
  for (auto& q : sp.list()) mid += vec3(q["x"].f(), 0, q["z"].f()) / (float)sp.size();
  mid.y = level();
  const float yaw = sp[0]["yaw"].f();
  const vec3 f = lookDir(yaw, 0), s = cross(f, vec3(0, 1, 0));
  // (behind it and to its sides, so that all of them look at it and at the way ahead; as wide as there is room for)
  float bs = -1;
  for (float R : {5.4f, 4.6f, 3.8f, 3.0f}) for (float on = 5; on > -4; on -= 1) for (float a = 1.45f; a > 0.9f; a -= 0.2f) {
    vec3 c = mid + f * on;
    c.y = world.ground(c.x, c.z, level() + 0.6f, 0.2f);
    if (std::fabs(c.y - level()) > 0.4f || nav.reachable(nav.nodeAt(c)) != 1) continue;
    std::vector<std::pair<vec3, float>> l;
    for (int k = 0; k < n; k++) {
      float w = n > 1 ? mixf(-a, a, k / (n - 1.0f)) : 0;
      vec3 q = c - (f * std::cos(w) + s * std::sin(w)) * R;
      q.y = world.ground(q.x, q.z, level() + 0.6f, 0.3f);
      if (std::fabs(q.y - level()) > 0.4f || nav.reachable(nav.nodeAt(q)) != 1 || !world.fits(q + vec3(0, 0.02f, 0), 0.36f, 1.8f) || !nav.line(q, c)) break;
      l.push_back({q, yaw});
    }
    float w = (l.size() == (size_t)n ? 100.0f : 0) + R * 2 + a - std::fabs(on - 2) * 0.3f;
    if (l.size() < (size_t)n || w <= bs) continue;
    bs = w; ring = l; bomb.p = c;
  }
  // (a narrow place: they stand in their row, and it lies before the middle of that)
  if (ring.empty()) { bomb.p = mid; for (float on : {3.0f, 2.0f, 1.0f, 0.0f}) { int k = nav.nodeAt(mid + f * on); if (nav.reachable(k) == 1) { bomb.p = nav.place(k); break; } } }
  // (if none of us wants it one of the others sees to it, after a while: any of them)
  std::vector<int> can;
  for (auto& p : pl) if (p.used && p.bot && p.team == attackers) can.push_back(p.id);
  if (!can.empty()) bomb.taker = can[rng.i(0, (int)can.size() - 1)];
  bomb.waits = us ? rng.f(5, 7) : rng.f(0.2f, 1.2f);
}
void Match::bombRules() {
  if (!begun) return;
  if (phase == WARMUP) { if (phaseT <= TICK) { phase = PLAY; clock = ROUND_TIME; emit({Ev::GO}); } return; }
  auto endRound = [&](int team, int how) {
    phase = ROUND_OVER; phaseT = 6; rounds[team]++; score[0] = rounds[0]; score[1] = rounds[1];
    for (auto& p : pl) if (p.used && p.team == team) pay(p, PAY_ROUND, 600);
    emit({Ev::ROUND, NOONE, NOONE, how, -1 - team});
    chat.round(team);
  };
  if (phase == ROUND_OVER) {
    if (bomb.s == Bomb::ARMED) bomb.s = Bomb::CUT;
    if (phaseT <= 0) { if (rounds[0] >= goal || rounds[1] >= goal) finish(rounds[0] > rounds[1] ? 0 : 1); else { round++; nextRound(); } }
    return;
  }
  const Json& sites = arena()["bomb"]["sites"];
  auto siteAt = [&](vec3 p) { for (int k = 0; k < (int)sites.size(); k++) if (std::hypot(sites[k]["x"].f() - p.x, sites[k]["z"].f() - p.z) < SITE_R + 0.6f && std::fabs(p.y - level()) < 2) return k; return -1; };
  int up[2] = {0, 0};
  for (auto& p : pl) if (p.used && p.alive) up[p.team]++;
  // picked up, armed, cut
  for (auto& p : pl) {
    if (!p.used || !p.alive) continue;
    bool use = (p.cmd.b & BT_USE) && p.ground;
    // (nobody gets it into his hands without wanting it)
    if (bomb.s == Bomb::LIES && use && p.team == attackers && dist(p.p, bomb.p) < TAKE_R) { bomb.s = Bomb::CARRIED; bomb.by = p.id; bomb.fresh = false; p.bomb = true; p.was |= BT_USE; emit({Ev::TAKEN, p.id, NOONE, 0, 1}); continue; }
    if (p.bomb && use && siteAt(p.p) >= 0) {
      if (p.actT <= 0) { p.doing = 1; p.code = (u32)rng.i(0, 9999999); emit({Ev::ARMED, p.id, NOONE, 0, 0, p.p}); chat.hands(p, true); }
      p.actT += TICK;
      if (p.actT >= ARM_T) {
        p.actT = 0; p.bomb = false; p.plants++;
        bomb.s = Bomb::ARMED; bomb.site = siteAt(p.p); bomb.by = p.id; bomb.t = FUSE; bomb.yaw = p.yaw; bomb.p = p.p + lookDir(p.yaw, 0) * 0.6f; bomb.p.y = world.ground(bomb.p.x, bomb.p.z, p.p.y + 0.2f, 0.1f);
        pay(p, PAY_ARM, 2000);
        emit({Ev::ARMED, p.id, NOONE, 0, 1, bomb.p});
        chat.armed(&p, bomb.site ? "at B" : "at A");
      }
    } else if (bomb.s == Bomb::ARMED && p.team != attackers && use && dist(p.p, bomb.p) < REACH) {
      if (p.actT <= 0) { p.doing = 2; p.code = (u32)rng.i(0, 9999999); emit({Ev::CUT, p.id, NOONE, 0, 0, p.p}); chat.hands(p, false); }
      p.actT += TICK;
      if (p.actT >= CUT_T) { p.actT = 0; p.cuts++; bomb.s = Bomb::CUT; pay(p, PAY_CUT, 3000); emit({Ev::CUT, p.id, NOONE, 0, 1, bomb.p}); endRound(attackers ^ 1, 2); return; }
    } else p.actT = 0;
  }
  if (bomb.s == Bomb::ARMED) {
    bomb.t -= TICK;
    if (bomb.t <= 0) {
      bomb.s = Bomb::BLOWN;
      emit({Ev::BLOWN, NOONE, bomb.by, 0, 0, bomb.p});
      world.blast(bomb.p + vec3(0, 0.4f, 0), 5.5f, 3, (u32)bomb.by);
      emit({Ev::BLAST, NOONE, bomb.by, 0, 1, bomb.p + vec3(0, 0.4f, 0), {}, {}, 11});
      for (auto& p : pl) if (p.used && p.alive) { float d = dist(p.p, bomb.p); if (d < 11) hurt(p, 240 * (1 - d / 11), bomb.by, 0, false, normalize(p.p - bomb.p + vec3(0, 0.5f, 0)), p.p); }
      endRound(attackers, 3);
      return;
    }
    if (!up[attackers ^ 1]) endRound(attackers, 0);
    return;
  }
  if (!up[attackers]) { endRound(attackers ^ 1, 0); return; }
  if (!up[attackers ^ 1]) { endRound(attackers, 0); return; }
  if (clock <= 0) endRound(attackers ^ 1, 1);
}

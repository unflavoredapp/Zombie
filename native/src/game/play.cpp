#include "play.h"
#include "settings.h"
#include "social.h"
#include "crowd.h"
#include "clans.h"
#include "../base/jobs.h"
#include <ctime>
#include <set>
#include "../match/bots.h"
#include "../engine/land.h"
#include "../base/log.h"
#include <cmath>

Play play;
static Json WORDS;
static constexpr float FALL = 0.85f, LEAD = 3.4f, TAIL = 0.9f, LEAST = 2, BEFORE = 1.3f, KEPT = 14, SEES = 90, SEES_OUT = 430, RUN = 7;

std::string mapTitle(const std::string& id) {
  static const std::map<std::string, std::string> N = {{"harrow", "Harrow Cross"}, {"meridian", "Meridian Hall"}, {"kestrel", "Kestrel Depot"}, {"frostpeak", "Frostpeak Station"}, {"pelican", "Pelican Rock"}, {"valley", "Stonewater"}};
  auto it = N.find(id);
  return it == N.end() ? id : it->second;
}
void Play::open(const Pack* a, const Pack* m_) {
  assets = a; maps = m_;
  Blob w = a->get("words.json");
  WORDS = Json::parse(std::string_view((const char*)w.p, w.n));
  std::vector<std::string> l;
  for (auto& n : WORDS["names"].list()) l.push_back(n.str());
  people.open(std::move(l));
}

// ---------------------------------------------------------------- in, out
void Play::start(Mode md, const std::string& map_, int players, float skill, const RoomOf* into, bool look, const std::string& whom) {
  leave();
  spect = look; follow = whom; lostT = 0; faultT = 25;
  gm = {}; backs.clear(); cutT = 0; gmFlew = gmKept = gmStuck = gmPull = gmPulled = false; gmHeld = gmOver = NOONE; m.pull = 1;
  mode = md; mapId = map_; mapName = mapTitle(map_);
  into_ = into ? *into : RoomOf{};
  crowd.begin(isGM(profile.name) && !spect);
  if (!sim) sim = std::make_unique<Worker>();
  loading = 0.03f; stageOfLoad = 0; warm = 0; cellT.clear(); cellWas.clear();
  goIn = false; readyT = 0; line.clear();
  feed.clear(); gains.clear(); chat.clear(); hurts.clear(); tape.clear(); said.clear(); reel = {}; runs.clear(); bests.clear();
  gainT = markT = listT = 99; gainSum = gainShown = gainKills = 0; banner = {}; killer = watching = NOONE; bigMap = boardUp = false; wantIn = false; classScreen = false; awarded = false; acc = shownK = 0; a = b = {};
  xpWas = xpNow = profile.xp;
  rec = {}; recRow = recLives = 0; recHit = -1;
  rec.map = map_; rec.mode = MODES[md].id; rec.level0 = profile.level();
  klass = profile.klass;
  warDelta = bonus = bonusPct = 0;
  fronts.clear(); tickets = 0; order = -1; asked = -2; deployAt = AT_BASE; frontT = 99;
  clearOut();
  def = {};
  def.mode = md; def.skill = skill; def.players = players; def.seed = (u32)(now() * 1000) ^ 0x5bd1e995;
  Kit kit = profile.kitOf(klass);
  std::string name = profile.name.empty() ? "Player" : profile.name;
  u32 xp = profile.xp;
  state(LOADING);
  std::unordered_map<std::string, u32> xpOf;
  for (auto& n : people.names) xpOf[n] = people.of(n).xp;
  std::set<std::string> friends;
  for (auto& n : social.those(FRIENDS)) friends.insert(n);
  if (const Clan* c = clans.mine()) for (auto& q : c->men) if (!q.name.empty()) friends.insert(q.name);     // (and on the side of our clan mates)
  sim->go([this, kit, name, xp, players, xpOf, friends]() mutable {
    if (!data || data->id != mapId) {
      auto d = std::make_unique<MapData>();
      if (!d->load(maps->get(mapId + ".map").reader())) { logf("play: no map %s", mapId.c_str()); stageOfLoad = -1; return; }
      d->id = mapId;
      data = std::move(d);
    }
    loading = 0.35f;
    if (models_.empty()) loadModels(assets->get("models.bin").reader(), models_);
    loading = 0.45f;
    def.map = data.get(); def.models = &models_;
    m.chat.load(WORDS, mapId);
    m.start(def);
    loading = 0.7f;
    // whoever is in it already, and a place for us on the side that is short
    const bool seats = !into_.who.empty(), on = seats && !into_.fresh, ffa = def.mode == M_FFA;
    Rng r(def.seed);
    RoomOf room = into_;
    if (seats) while ((int)room.who.size() >= players + spect) room.who.pop_back();
    else room.fill(r, players - 1 + spect);
    int n[2] = {0, 0};
    // (on the side our friends are on: if that one is full, one who is no friend goes over to the other)
    int side = 0, with[2] = {0, 0};
    if (!ffa && !spect && !room.fresh) {
      for (auto& s : room.who) if (friends.count(s.name)) with[s.team & 1]++;
      side = with[0] != with[1] ? with[1] > with[0] : 0;
    }
    for (auto& s : room.who) n[s.team]++;
    if (!ffa && with[0] != with[1]) { if (n[side] >= (players + 1) / 2) for (auto& s : room.who) if ((s.team & 1) == side && !friends.count(s.name)) { s.team ^= 1; n[side]--; n[side ^ 1]++; break; } }
    else side = n[0] <= n[1] ? 0 : 1;
    if (room.fresh) side = room.side & 1;
    Player* p = m.add(name, ffa ? 0 : side, false);
    me = p->id;
    p->picked = on || spect;             // (what is on already waits for nobody)
    p->admin = isGM(name);
    p->used = !spect;                    // (whoever only looks on is not in it: nobody counts him, nothing comes in for him)
    p->xpAll = xp; p->level = levelAt(xp).level; p->pic = profile.pic; p->border = profile.border; p->card = profile.card; p->kit = kit; p->klass = kit.klass; p->ping = 0;
    for (auto& s : room.who) {
      Player* q = m.add(s.name, ffa ? 0 : s.team, true);
      if (!q) break;
      q->xpAll = xpOf[s.name]; q->level = levelAt(q->xpAll).level; { Looks f = looksOf(s.name); q->pic = f.pic; q->border = f.border; q->card = f.card; }
      q->kills = s.kills; q->deaths = s.deaths; q->score = s.kills * 60;
    }
    // (a match that has been going on: as it stood, and the last of it for real, so that they are about)
    if (on) {
      m.score[0] = room.score[0]; m.score[1] = room.score[1];
      if (def.mode == M_WAR) { m.midway(); m.goal = room.goal(); }
      if (m.rounds_()) { m.rounds[0] = room.score[0]; m.rounds[1] = room.score[1]; m.round = 1 + room.score[0] + room.score[1]; }
      else {
        int steps = 20 * 60;
        m.clock = std::max(75.0f, room.clock);
        for (int i = 0; i < steps && m.phase != Match::OVER; i++) { m.step(); m.ev.clear(); m.clock += TICK; if (i % 60 == 0) loading = 0.7f + 0.15f * i / steps; }
      }
    }
    loading = 0.85f;
    stageOfLoad = 1;
  });
}
void Play::treesUp() { for (u32 t : treesDown) land.fell((int)t, {}, -1); treesDown.clear(); }
void Play::leave() {
  if (sim) sim->wait();
  treesUp();
  if (data && data->country() && !m.dug.empty()) {
    auto holes = m.dug;
    m.heightsBack();
    for (auto& h : holes) if (land.on()) land.dug(h.i0, h.j0, h.i1, h.j1);
    m.dug.clear();
  } else m.heightsBack();
  if (ranked) {
    if (show != NONE && show != LOADING && !awarded && !spect) rankedDone(false);
    ranked = false; foe = -1;
  }
  if (show != NONE && show != LOADING) {
    if (!awarded && recLives > 0) keep(MatchRec::LEFT);
    if (!spect) { profile.st.secs += matchTime; if (recLives > 0) social.saw(crowd.were(), rec.k, rec.d); }
    matchTime = 0; profile.save();
    // (what the others earned here is theirs)
    for (auto& p : m.pl) if (p.used && p.bot) { Soul& s = people.of(p.name); s.kills += p.kills; s.deaths += p.deaths; s.heads += p.heads; s.matches += m.phase == Match::OVER; if (p.xpAll > s.xp) s.xp = p.xpAll; if (m.phase == Match::OVER && (m.def.mode == M_FFA ? p.id == m.winner : p.team == m.winner)) s.wins++; }
    for (auto& s : into_.who) { Soul& q = people.of(s.name); q.kills -= s.kills; q.deaths -= s.deaths; }
    people.save();
    // (whoever was in it with us)
    if (!spect && m.phase == Match::OVER && me < (int)m.pl.size()) {
      std::vector<std::string> ours, theirs;
      for (auto& p : m.pl) if (p.used && p.bot) (m.def.mode != M_FFA && p.team == m.pl[me].team ? ours : theirs).push_back(p.name);
      const bool won = m.def.mode == M_FFA ? m.winner == me : m.winner == m.pl[me].team;
      social.played(m.def.mode == M_FFA ? theirs : ours, theirs, won);
      clans.played(m.def.mode == M_FFA ? theirs : ours, won || rec.k > 1.4f * rec.d + 4);
    }
  }
  clans.save();
  crowd.begin(false);
  stage.leave();
  sound.quiet();
  show = NONE;
}
void Play::state(Show s) {
  show = s; showT = 0;
  stage.mute = s == LOADING || s == NONE || s == JOIN;
}

void Play::clearOut() { for (auto& c : out.cells) for (auto& l : c.second.list) l.pos.free(), l.rest.free(), l.index.free(); out = {}; }
void Play::pals() {
  int n = 0;
  for (auto& p : m.pl) if (p.used && p.bot) { p.pal = social.bond(p.name) == FRIENDS || (devPal >> (p.id & 31) & 1); n += p.pal; }
  for (auto& p : m.pl) p.gain = n && (p.pal || p.id == me) ? 2 : 1;
}

// ---------------------------------------------------------------- on the other thread
void Play::moment(Moment& o) const {
  o.t = m.time;
  o.all.resize(m.pl.size());
  for (size_t i = 0; i < m.pl.size(); i++) {
    const Player& p = m.pl[i];
    One& q = o.all[i];
    q.p = p.p; q.v = p.v; q.yaw = p.yaw; q.pitch = p.pitch; q.hp = p.hp; q.heat = p.heat;
    const Carry& c = p.held();
    q.item = c.item; q.parts = c.parts; q.paint = c.paint; q.mag = (i16)c.mag; q.st = p.st; q.team = (u8)p.team; q.look = (u8)p.look; q.cur = (u8)p.cur; q.ride = p.ride; q.seat = p.seat;
    if (c.item == guns.c4) q.mag = (i16)(std::clamp(c.spare, 0, 15) | (m.charged(p) ? 16 : 0));   // (how many packs he has; is any of his out)
    q.what = p.actT > 0 ? (u8)p.doing : p.helpT > 0 ? 3 : 0; q.work = p.actT > 0 ? p.actT : p.helpT; q.code = p.code;
auto on = [](bool y, OneFlag f) { return y ? (u32)f : 0u; };
    q.f = on(p.used, O_USED) | on(p.alive, O_ALIVE) | on(p.ground, O_GROUND) | on(p.sprinting, O_SPRINT) | on(p.aiming, O_AIM) | on(p.slideT > 0, O_SLIDE) | on(p.bomb, O_BOMB) | on(p.reloadT > 0, O_LOADS) | on(p.actT > 0 || p.helpT > 0, O_BUSY) | on(p.swim, O_SWIM) | on(p.torch, O_TORCH);
  }
  for (auto& t : m.thrown) if (t.live) { Thing1 q; q.p = t.p; q.q = t.q; q.yaw = t.yaw; q.item = t.item; q.id = t.id; q.by = (u8)t.by; q.how = !t.set ? 0 : t.goT > 0 ? 3 : t.t >= CHARGE_ARM ? 2 : 1; o.thrown.push_back(q); }
  for (auto& t : m.dropped) if (t.live) { Thing1 q; q.p = t.p; q.yaw = t.yaw; q.item = t.item; q.parts = t.parts; q.paint = t.paint; q.id = t.id; o.lying.push_back(q); }
  for (auto& w : m.world.bodies) if (w.alive) o.lumps.push_back({w.id, w.x, w.q});
  for (auto& w : m.world.laid) o.lumps.push_back({w.id, w.x, w.q});
  o.cars.resize(m.world.cars.size());
  for (size_t c = 0; c < m.world.cars.size(); c++) {
    const Car& q = m.world.cars[c];
    o.cars[c] = {(u8)(q.gone ? 3 : q.burns > 0 ? 2 : q.hp < 50 ? 1 : 0), q.since};
    for (size_t i = 0; i < q.bits.size(); i++) {
      const Piece& p = m.world.pieces[q.bits[i]];
      if (p.state == GONE) continue;
      Scrap s;
      s.car = (u8)c; s.part = (u8)i; s.p = p.shape.pos; s.q = toQuat(p.shape.m);
      if (p.state == FALLS && p.body >= 0) { const Body& w = m.world.bodies[p.body]; s.p = w.x + rotate(w.q, s.p); s.q = normalize(w.q * s.q); }
      o.scraps.push_back(s);
    }
  }
  for (auto& q : m.world.belts) o.belts.push_back(q);
  o.powerT = m.powerT; o.powerS = m.powerS;
  o.bomb = m.rounds_() ? m.bomb.s : -1; o.bombAt = m.bomb.p; o.bombT = m.bomb.t; o.bombYaw = m.bomb.yaw;
  o.craft.assign(m.craft.begin(), m.craft.end());
}
void Play::run(int n) {
  double t0 = now();
  std::vector<Ev> e;
  for (int i = 0; i < n; i++) {
    m.step();
    m.take(e);
    for (auto& x : e) out.ev.push_back({m.time, std::move(x)});
    out.moments.emplace_back();
    moment(out.moments.back());
  }
  PhysWorld& w = m.world;
  out.phys.insert(out.phys.end(), w.events.begin(), w.events.end());
  w.events.clear();
  for (u32 id : w.freshBodies) for (auto& q : w.bodies) if (q.alive && q.id == id) { auto l = std::make_shared<std::array<MeshOut, 3>>(); PieceMesher::body(w, q, l->data()); out.fresh.push_back({id, l}); }
  w.freshBodies.clear();
  for (u32 id : w.endedBodies) out.ended.push_back(id);
  w.endedBodies.clear();
  for (u16 k : w.lampsNew) if (k < w.lampOn.size()) out.lamps.push_back({k, w.lampOn[k]});
  w.lampsNew.clear();
  if (w.flood.any && (w.flood.loose || w.flood.since != floodWas || w.flood.leaks.size() != leaksWere)) { floodWas = w.flood.since; leaksWere = w.flood.leaks.size(); out.flood = std::make_unique<FloodNow>(); out.flood->take(w.flood); }
  // the squares that look different now: the nearest first, as many as there is time for
  // (each of them no oftener than a few times a second, while things are still coming down in it; and what is to be done at once shared out)
  if (cellT.size() != w.cellDirty.size()) cellT.assign(w.cellDirty.size(), -9);
  std::vector<std::pair<float, int>> l;
  int nx = std::max(1, w.cellsX);
  for (int c = 0; c < (int)w.cellDirty.size(); c++) if (w.cellDirty[c] && m.time - cellT[c] > 0.13) { vec3 at{w.cellFrom + (c % nx + 0.5f) * w.cellSize, 0, w.cellFrom + (c / nx + 0.5f) * w.cellSize}, me_ = m.pl.empty() ? vec3() : m.pl[me].p; l.push_back({std::hypot(at.x - me_.x, at.z - me_.z), c}); }
  std::sort(l.begin(), l.end());
  const size_t many = std::min<size_t>(l.size(), 4), from = out.cells.size();
  out.cells.resize(from + many);
  for (size_t i = 0; i < many; i++) { int c = l[i].second; w.cellDirty[c] = 0; cellT[c] = m.time; out.cells[from + i].first = c; }
  if (cellWas.size() != w.cellDirty.size()) cellWas.assign(w.cellDirty.size(), nullptr);
  jobs().each((int)many, [&](int i) {
    auto& o = out.cells[from + i];
    auto now_ = std::make_shared<CellMesh>();
    PieceMesher::cell(w, o.first, *now_, cellWas[o.first].get());
    cellWas[o.first] = now_;
    o.second = Renderer::makeCell(now_->list);
  });
  out.ms = (float)((now() - t0) * 1000);
}

// ---------------------------------------------------------------- what it gave back
void Play::collect() {
  if (!m.dug.empty() && land.on()) { for (auto& h : m.dug) land.dug(h.i0, h.j0, h.i1, h.j1); m.dug.clear(); }
  // (trees on their way down)
  if (land.on()) {
    const auto& F = m.world.felled;
    if (F.size() < treesDown.size()) treesUp();
    for (size_t i = 0; i < F.size(); i++) { if (i >= treesDown.size()) treesDown.push_back(F[i].tree); else if (F[i].t > 5) continue; land.fell((int)F[i].tree, F[i].way, F[i].t); }
  }
  for (auto& mo : out.moments) {
    a = std::move(b); b = std::move(mo);
    if (tape.empty() || b.t - tape.back()->t > 0.03) tape.push_back(std::make_shared<const Moment>(b));
  }
  if (a.t < 0) a = b;
  while (!tape.empty() && tape.front()->t < b.t - KEPT) tape.pop_front();
  while (!said.empty() && said.front().first < b.t - KEPT) said.pop_front();
  for (auto& [id, mesh] : out.fresh) stage.rubble[id] = mesh;
  while (stage.rubble.size() > 420) { u32 oldest = ~0u; for (auto& [id, q] : stage.rubble) oldest = std::min(oldest, id); stage.rubble.erase(oldest); }
  for (auto& [k, on] : out.lamps) renderer.lampNow(k, on);
  if (out.flood) reef.show(std::move(*out.flood));
  bool now_ = show == LIVE || show == FALLING || show == WATCH || show == JOIN;
  for (auto& c : out.cells) {
    renderer.putCell(c.first, c.second);
    int nx = std::max(1, m.world.cellsX);
    float s = m.world.cellSize;
    Box3 q;
    q.lo = {m.world.cellFrom + (c.first % nx) * s, -100, m.world.cellFrom + (c.first / nx) * s}; q.hi = q.lo + vec3(s, 400, s);
    fx.check(m.world, q);
  }
  for (auto& [t, e] : out.ev) {
    said.push_back({t, e});
    if (now_) { stage.event(e, &m.world); if (!stage.mute) stage.sounds(e, &m.world); }
    happened(t, e);
  }
  for (auto& q : bests) if (q.due && b.t >= q.to) { cut(q.reel, q.from, q.to); q.due = false; }
  for (auto& e : out.phys) {
    if (e.kind == PhysEvent::CRACK) reef.crack(e.at, e.size, e.dir.z);
    if (!now_) continue;
    fx.phys(e);
    if (stage.mute) continue;
    float l = dist(e.at, stage.cam.eye);
    Say_ s;
    s.near = 5; s.far = 90; s.delay = l > 25 ? l / 343 : 0;
    if (e.kind == PhysEvent::THUD) { s.vol = clampv(0.25f + std::sqrt(e.n) * 0.02f, 0.2f, 1.1f); s.near = 4 + std::sqrt(e.n) * 0.1f; s.rate = rng.f(0.85f, 1.1f); sound.at("thud", e.at, s); if (e.n > 900) { s.vol *= 0.8f; sound.at("crumble", e.at, s); } }
    else if (e.kind == PhysEvent::GIVES) { s.near = 8; s.vol = 0.9f; s.rate = rng.f(0.85f, 1.05f); sound.at("groan", e.at, s); }
    else if (e.kind == PhysEvent::CHIPS && e.n > 5) { s.vol = std::min(0.8f, 0.15f + e.size * 0.35f); s.rate = rng.f(0.9f, 1.15f); sound.at(e.stuff == Stuff::WOOD ? "imp_wood_break" : "rubble", e.at, s); }
    else if (e.kind == PhysEvent::PANE) { s.vol = clampv(0.45f + 0.09f * e.n, 0.45f, 1.1f); s.rate = rng.f(0.92f, 1.08f) * (e.n > 3 ? 0.86f : 1.0f); s.near = 6; sound.at("imp_glass", e.at, s); if (e.n > 2.5f) { s.rate *= 1.2f; s.delay += 0.09f; s.vol *= 0.6f; sound.at("imp_glass", e.at, s); } }
    else if (e.kind == PhysEvent::CRACK) { s.vol = 0.9f; s.rate = rng.f(0.9f, 1.1f) * (0.85f + 0.2f * e.n); s.near = 6; sound.at("tank_crack", e.at, s); }
    else if (e.kind == PhysEvent::BURST) { s.vol = 1.25f; s.rate = rng.f(0.94f, 1.04f); s.near = 12; s.far = 130; sound.at("tank_burst", e.at, s); }
    else if (e.kind == PhysEvent::LAMP) { s.vol = e.n > 0.5f ? 0.4f : 0.8f; s.rate = rng.f(0.94f, 1.08f); sound.at(e.n > 0.5f ? "tank_crack" : "lamp_out", e.at, s); }
  }
  simMs += (out.ms - simMs) * 0.05f;
  out = {};
  pl = m.pl;
  if (me < (int)pl.size()) mine = pl[me];
  board.score[0] = m.score[0]; board.score[1] = m.score[1]; board.goal = m.goal; board.round = m.round; board.winner = m.winner; board.attackers = m.attackers; board.clock = m.clock; board.phaseT = m.phaseT; board.phase = m.phase; board.waits = m.waits; board.bomb = m.bomb; board.panel = me < (int)m.pl.size() && m.pl[me].alive && m.atPanel(m.pl[me]); board.help = me < (int)m.pl.size() && m.pl[me].used ? m.toHelp(m.pl[me]) : NOONE;
  { const int k = me < (int)m.pl.size() && m.pl[me].used ? m.own(m.pl[me]) : -1; board.take = k < 0 ? 0 : m.thrown[(size_t)k].item; board.charged = me < (int)m.pl.size() && m.charged(m.pl[me]);
    // (a vehicle he could get into, and where there)
    board.craft = me < (int)m.pl.size() && m.pl[me].used ? m.toBoard(m.pl[me]) : -1; board.seat = board.craft >= 0 ? m.seatFor(m.craft[(size_t)board.craft], m.pl[me]) : -1; }
  fronts.assign(m.war.fronts.begin(), m.war.fronts.end()); tickets = m.war.tickets;
  if (seen.size() < pl.size()) seen.resize(pl.size()), seenT.resize(pl.size(), 99), shotAt.resize(pl.size(), 99);
}

// ---------------------------------------------------------------- for the screens
void Play::happened(double t, const Ev& e) {
  auto name = [&](int k) { return k >= 0 && k < (int)m.pl.size() ? m.pl[k].name : std::string(); };
  auto tieOf = [&](int k) { if (me >= (int)m.pl.size() || k >= (int)m.pl.size()) return 0; const Player &q = m.pl[k], &us = m.pl[me]; return k == me ? 3 : q.pal ? 2 : mode == M_FFA || q.team != us.team ? 0 : mode == M_WAR && q.squad == us.squad ? 2 : 1; };
  switch (e.k) {
    case Ev::SHOT:
#if defined(DEV)
      if (e.item == guns.rpg) logf("rocket: %s", name(e.who).c_str());
#endif
      if (e.who < (int)shotAt.size() && !e.n) shotAt[e.who] = 0;
      if (const GunDef* d = guns.of(e.item); e.who == me && d && !d->melee && d->rocketSpeed <= 0 && m.phase != Match::ROUND_OVER) rec.guns[e.item].shots++;
      break;
    case Ev::RELOAD:
      if (e.who == me) if (const GunDef* d = guns.of(m.pl[me].held().item)) { const int full = guns.magOf(*d, m.pl[me].held().parts), left = m.pl[me].held().mag; if (full > 6 && left * 2 > full && left < full) crowd.sees(Crowd::RELOAD, left); }
      break;
    case Ev::DEAD: {
      const Player& d = m.pl[e.who];
      FeedLine f;
      f.who = d.name; f.whoTeam = d.team; f.item = e.item; f.head = e.n;
      f.whoTie = tieOf(e.who); if (e.by != NOONE) f.byTie = tieOf(e.by);
      if (e.by != NOONE && e.by != e.who) { const Player& k = m.pl[e.by]; f.by = k.name; f.byTeam = k.team; for (auto& s : k.slot) if (s.item == e.item) f.parts = s.parts, f.paint = s.paint; }
      if (ofCraft(e.item)) {
        // (which of them it was fired from: the one he is in; if he has left it by now, the one that has such a gun)
        const int r = e.b > 0 ? (int)e.b - 1 : e.by != NOONE ? m.pl[e.by].ride : 255;
        const bool in = r != 255 && r < (int)m.craft.size();
        f.craft = in ? m.craft[(size_t)r].kind : e.item == CI_CANNON || e.item == CI_COAX ? CK_TANK : e.item == CI_DOOR || e.item == CI_ROCKETS ? CK_WASP : e.item == CI_JETGUN ? CK_JET : CK_JEEP;
        f.paint = in ? m.craft[(size_t)r].paint : e.by != NOONE ? m.pl[e.by].team & 1 : 0;
      }
      f.mine = e.by == me || e.who == me;
#if defined(DEV)
      logf("dead: %s by %s, item %d, vehicle %d at %.0f %.0f %.0f", d.name.c_str(), name(e.by).c_str(), e.item, (int)e.b - 1, d.p.x, d.p.y, d.p.z);
#endif
      feed.push_back(f);
      if (feed.size() > 6) feed.pop_front();
      if (e.by != NOONE && e.by != e.who) { lastKillT = t; lastKillBy = e.by; lastKillItem = e.item; lastKill = {e.item, d.diedOf, d.p, d.yaw}; did(e.by, e.n ? 1.35f : 1, t); }
      if (e.who == me) {
        killer = e.by != NOONE && e.by != me ? e.by : NOONE; killedBy = e.item; killedHead = e.n; killedParts = f.parts; killedPaint = f.paint; killedCraft = f.craft; killedFar = killer != NOONE ? dist(m.pl[killer].p, d.p) : 0;
        killedHits = 0;
        for (auto& [at, q] : said) if (q.k == Ev::MARK && q.who == e.by && q.by == me && at > cameT) killedHits++;
        diedT = t; deadAt = d.p; deadYaw = yaw; myEnd = {e.item, d.diedOf, d.p, yaw};
        if (m.def.mode == M_WAR) nearest();
        wantIn = false; watching = NOONE; bigMap = false; if (mode == M_WAR) classScreen = false; dropHold = 0; prone = crouchOn = aimOn = sprintOn = false;
        profile.st.deaths++; rec.d++; recRow = 0;
        if (killer != NOONE) crowd.sees(Crowd::DOWN, 0, m.pl[killer].name);
        if (!over()) state(FALLING);
      }
      if (e.by == me && e.who != me) { profile.st.kills++; if (e.n) profile.st.heads++; profile.gunKills[e.item]++; profile.st.best = std::max(profile.st.best, m.pl[me].row); GunUse& u = rec.guns[e.item]; u.kills++; u.heads += e.n != 0; rec.k++; rec.heads += e.n != 0; rec.streak = std::max(rec.streak, ++recRow); if (recRow == 3 || recRow == 5 || (recRow > 5 && recRow % 4 == 0)) crowd.sees(Crowd::ROW, recRow); else crowd.sees(e.n ? Crowd::HEAD : Crowd::KILL); }
      break;
    }
    case Ev::SPAWN:
      if (e.who == me) cameT = t, recRow = 0, recLives++;
      if (e.who == me) { yaw = e.a; pitch = 0; prone = crouchOn = aimOn = false; wantSlot = -1; wantIn = false; classScreen = false; stick = 0; hurts.clear(); if (!over()) { state(LIVE); stage.cut(); } }
      break;
    case Ev::REVIVE:
#if defined(DEV)
      logf("revive: %s %s %s", name(e.by).c_str(), e.n ? "has brought back" : "sees to", name(e.who).c_str());
#if defined(DEV)
      if (tailOf >= 0 && !e.n) tailOf = e.by, tailD = 2.3f, tailA = m.pl[e.by].yaw + 225 * PI / 180;   // (the outside camera goes to whoever is at it)
#endif
#endif
      if (e.who == me && e.n) {
        const bool then_ = then();
        cameT = t; yaw = e.a; pitch = 0; prone = crouchOn = aimOn = false; wantSlot = -1; wantIn = false; classScreen = false; stick = 0; hurts.clear();
        if (!over()) { state(LIVE); stage.cut(); if (then_) for (auto& q : stage.men) { int l = q.look; q = Man(); q.look = l; } }
        banner = {"Back on your feet", "Revived by " + name(e.by), m.pl[me].team, 0, 2.8f};
        sound.here("go", {.vol = 0.5f, .bus = BUS_SCREEN});
      }
      break;
    case Ev::TOOK:
#if defined(DEV)
      logf("supply: %s takes %s of %s", name(e.who).c_str(), guns.made(e.item), name(e.by).c_str());
#endif
      if (e.who == me) tookT = 0, tookText = std::string(e.item == guns.plates ? "Armor plate" : "Ammo") + (e.by == me ? " from your own " + std::string(e.item == guns.plates ? "plates" : "box") : " from " + name(e.by));
      break;
    case Ev::SPOTTED:
#if defined(DEV)
      logf("spotted: %s marks %s", name(e.by).c_str(), name(e.who).c_str());
#endif
      if (e.by == me) sound.here("mark", {.vol = 0.6f, .rate = 1.35f, .echo = 0, .bus = BUS_SCREEN});
      break;
    case Ev::PAY:
      if ((int)e.a == PAY_REVIVE) did(e.who, 1.4f, t);
      if ((int)e.a == PAY_ARM || (int)e.a == PAY_CUT) did(e.who, 1.2f, t);
      if (e.who == me) {
        int why = (int)e.a;
        rec.xp += e.n;
#if defined(DEV)
        if (why == PAY_SPOT || why == PAY_HELPED) logf("paid: %s %d", why == PAY_SPOT ? "spotted" : "spot assist", e.n);
#endif
        if (why == PAY_ASSIST) rec.a++, profile.st.assists++;
        if (why == PAY_ARM) rec.plants++, profile.st.plants++;
        if (why == PAY_CUT) rec.cuts++, profile.st.cuts++;
        if (why == PAY_REVIVE) rec.revives++, profile.st.revives++;
        if (why == PAY_MVP) rec.mvp = true;
        // (a third kill makes a triple out of the double: each of them stands only under the most it came to)
        if (why == PAY_MULTI) { const int k = e.n / (500 * std::max(1, m.pl[me].gain)); if (k >= 2 && k <= 5) { rec.multi[k - 2]++; if (k > 2 && rec.multi[k - 3] > 0) rec.multi[k - 3]--; } }
        static const char* PAID[] = {"Enemy killed", "Headshot", "Multi-kill", "Teammate revived", "Flag taken", "Flag pulled down", "Victory", "Match played", "MVP", "Challenge", "Kill assist", "Enemy spotted", "Spot assist", "Performance", "Round won", "Bomb armed", "Bomb defused", "Hot zone", "Target destroyed", "Kill confirmed", "Kill denied", "Enemy down", "Point taken", "Point cleared", "Teammate resupplied", "Teammate armored", "Vehicle repaired", "Vehicle destroyed"};
        static const char* ROW[] = {"", "", "Double kill", "Triple kill", "Quad kill", "Penta kill", "Killing spree"};
        ScoreLine l;
        l.text = why == PAY_MULTI ? ROW[clampv(m.pl[me].multi, 2, 6)] : PAID[clampv(why, 0, (int)std::size(PAID) - 1)];
        l.n = e.n;
        l.big = why == PAY_KILL || why == PAY_CONFIRM || why == PAY_KNOCK || why == PAY_BLOWN || why == PAY_CUT || why == PAY_FRONT || why == PAY_CRAFT || why == PAY_WIN || why == PAY_MVP;
        if (gainT > 4.2f) { gains.clear(); gainSum = gainKills = 0; gainShown = 0; xpWas = profile.xp; }
        gains.push_front(l);
        if (gains.size() > 6) gains.pop_back();
        gainSum += e.n; gainT = 0;
        if (why == PAY_KILL) gainKills++;
        int lv = profile.level();
        profile.xp += (u32)e.n; xpNow = profile.xp;
        if (profile.level() > lv) { sound.here("level_up", {.vol = 0.7f, .bus = BUS_SCREEN}); banner = {rankName(profile.level()), "Level " + std::to_string(profile.level()), -1, 0, 3.4f}; }
      }
      break;
    case Ev::MARK:
      if (e.who == me) {
        markT = 0; markKind = e.n; markHead = e.a > 0;
        if (auto u = rec.guns.find(e.item); u != rec.guns.end() && u->second.hits < u->second.shots && t != recHit) u->second.hits++, recHit = t;
        if (e.n == 2) sound.here("mark_kill", {.vol = 0.8f, .echo = 0, .bus = BUS_SCREEN}); else sound.here(e.a > 0 ? "mark_head" : "mark", {.vol = 0.7f, .rate = rng.f(0.96f, 1.04f), .echo = 0, .bus = BUS_SCREEN});
      }
      break;
    case Ev::HURT: if (e.who == me && e.by != NOONE && e.by != me) { hurts.push_back({m.pl[e.by].p, 0, e.a}); if (hurts.size() > 6) hurts.erase(hurts.begin()); } break;
    case Ev::SAY:
      if (e.n && !spect && me < (int)m.pl.size() && m.pl[e.who].used && m.pl[e.who].team != m.pl[me].team) break;   // (what the others tell their own side is not for our ears)
      chat.push_back({name(e.who), e.text, m.pl[e.who].team, e.n != 0, false, m.pl[e.who].admin, 0}); chat.back().level = m.pl[e.who].level; chat.back().xp = e.who == me ? profile.xp : m.pl[e.who].xpAll; chat.back().watcher = !m.pl[e.who].used; chat.back().tie = tieOf(e.who); if (chat.size() > 40) chat.pop_front(); break;
    case Ev::GO: banner = {mapName, std::string(MODES[mode].name) + ". " + MODES[mode].goal, -1, 0, 4.6f, true}; if (m.rounds_()) banner = {m.pl[me].team == m.attackers ? "Attack" : "Defend", m.pl[me].team == m.attackers ? "Pick up the bomb and arm it at A or B" : "Keep them from A and B", m.pl[me].team, 0, 3.4f}; sound.here("go", {.vol = 0.7f, .bus = BUS_SCREEN}); break;
    case Ev::FRONT: {
      if (e.item < 0 || e.item >= (int)m.war.fronts.size()) break;
      const Front& f = m.war.fronts[e.item];
      const int us = m.pl[me].team, lost = e.n < 0 ? -1 - e.n : -1;
      if (e.n >= 0) { frontSay = f.name + (e.n == us ? " is ours" : " is theirs"); frontTeam = e.n; frontT = 0; sound.here(e.n == us ? "go" : "ui_no", {.vol = e.n == us ? 0.45f : 0.35f, .rate = e.n == us ? 1.12f : 0.8f, .echo = 0, .bus = BUS_SCREEN}); }
      else if (lost == us) { frontSay = "We are losing " + f.name; frontTeam = us ^ 1; frontT = 0; }
      break;
    }
    case Ev::POWER: if (!e.n) banner = {"Lights out", e.who == me ? "You have cut the power" : name(e.who) + " has cut the power", -1, 0, 3.2f}; break;
    case Ev::ROUND:
      // (every wall stands again: no hole, no scorch, nobody lies about)
      if (e.n > 1) { fx.clear(); stage.dead.clear(); }
      if (e.n > 0) banner = {"Round " + std::to_string(e.n), m.pl[me].team == m.attackers ? "You attack. The bomb lies in front of you" : "You defend", m.pl[me].team, 0, 4};
      else { int t_ = -1 - e.n; static const char* HOW[] = {"All of them are down", "Time ran out", "The bomb was defused", "The target is gone"}; banner = {t_ == m.pl[me].team ? "Round won" : "Round lost", HOW[clampv(e.item, 0, 3)], t_, 0, 5}; sound.here(t_ == m.pl[me].team ? "go" : "ui_no", {.vol = 0.7f, .bus = BUS_SCREEN}); }
      break;
    case Ev::ARMED: if (e.n) { banner = {"Bomb armed", "at " + std::string(m.bomb.site == 1 ? "B" : "A"), m.attackers, 0, 3}; } break;
    case Ev::OVER:
      diedT = t; watching = NOONE; classScreen = false;
      if (!awarded) { awarded = true; award(); }
      break;
    default: break;
  }
}
void Play::rankedDone(bool won) {
  const int us = me < (int)m.pl.size() ? m.pl[me].team & 1 : 0;
  warDelta = clans.fought(foe, won, m.score[us], m.score[us ^ 1], mode);
}
void Play::award() {
  if (spect) { bestId = m.best; sound.here("win", {.vol = 0.6f, .delay = 0.4f, .bus = BUS_MUSIC}); return; }
  profile.st.matches++;
  bool won = mode == M_FFA ? m.winner == me : m.winner == m.pl[me].team;
  if (won) profile.st.wins++; else if (m.winner >= 0) profile.st.losses++;
  if (ranked) rankedDone(won);
  // (what our clan pays on top: by its level, and once more for a clan mate on our side)
  if (const Clan* c = clans.mine()) {
    bonusPct = c->perk();
    for (auto& q : m.pl) if (q.used && q.id != me && (mode == M_FFA || q.team == m.pl[me].team) && clans.mate(q.name)) { bonusPct += Clans::WITH; break; }
    bonus = rec.xp * bonusPct / 100;
    rec.xp += bonus; profile.xp += (u32)bonus; xpNow = profile.xp;
  }
  bestId = m.best;
  keep(won ? MatchRec::WON : m.winner >= 0 ? MatchRec::LOST : MatchRec::DRAWN);
  sound.here(won ? "win" : "lose", {.vol = 0.8f, .delay = 0.4f, .bus = BUS_MUSIC});
  profile.save();
}

void Play::keep(MatchRec::Result r) {
  const Player& p = m.pl[me];
  rec.result = r; rec.at = (double)std::time(nullptr); rec.secs = matchTime;
  rec.id = std::to_string((long long)rec.at) + "-" + std::to_string(def.seed);
  if (mode == M_FFA) { rec.us = p.kills; for (auto& q : m.pl) if (q.used && q.id != me) rec.them = std::max(rec.them, q.kills); }
  else rec.us = m.score[p.team & 1], rec.them = m.score[(p.team & 1) ^ 1];
  rec.place = m.placeOf(p) + 1;
  for (auto& q : m.pl) rec.of += q.used;
  rec.level1 = profile.level(); rec.dinar = (int)(profile.xp / 10 - (profile.xp - std::min(profile.xp, (u32)rec.xp)) / 10);
  career.add(rec);
}

void Play::again_() {
  RoomOf r;
  tell(r);
  r.mode = mode; r.map = mapId; r.score[0] = r.score[1] = 0; r.over = 0; r.clock = 480;
  for (auto& s : r.who) s.kills = s.deaths = 0;
  const std::string whom = watching != NOONE && watching < (int)pl.size() ? pl[watching].name : follow;
  start((Mode)r.mode, r.map, r.players(), def.skill, &r, true, whom);
}

// ---------------------------------------------------------------- what the keys ask for
void Play::tell(RoomOf& r) const {
  r.who.clear();
  for (auto& p : m.pl) if (p.used && p.bot) r.who.push_back({p.name, m.def.mode == M_FFA ? (int)r.who.size() & 1 : p.team, p.kills, p.deaths, true});
  r.score[0] = m.score[0]; r.score[1] = m.score[1]; r.clock = m.clock; r.next = 2; r.over = m.phase == Match::OVER ? 6.0f : 0;
  if (m.def.mode == M_FFA) { r.score[0] = 0; for (auto& s : r.who) r.score[0] = std::max(r.score[0], s.kills); }
}
void Play::deploy(int k) {
  klass = profile.klass = clampv(k, 0, 4);
  wantIn = true;
  // (in the big war one waits on the chart, and may still change one's mind)
  classScreen = mode == M_WAR && show != LIVE && m.phase != Match::OVER;
  sound.here("ui_click", {.vol = 0.7f, .bus = BUS_SCREEN});
}
bool Play::canIn(int where) const { return me < (int)m.pl.size() && m.canDeploy(m.pl[me], where); }
void Play::nearest() {
  if (mode != M_WAR || me >= (int)m.pl.size()) return;
  deployAt = AT_BASE;
  float bd = dist(m.war.base[m.pl[me].team], deadAt);
  for (size_t k = 0; k < fronts.size(); k++) if (canIn((int)k) && !fronts[k].fought) { const float d = dist(fronts[k].at, deadAt); if (d < bd) bd = d, deployAt = (int)k; }
}
void Play::change() { if (spect) return; if (show == LIVE || show == WATCH) classScreen = !classScreen; }
void Play::skip() { if (show == FALLING) { state(WATCH); stage.cut(); watching = killer; classScreen = !m.rounds_(); } else if (then()) afterReplay(); }
void Play::again() { if (show == WATCH && killer != NOONE && toReplay(killer, myEnd)) state(REPLAY); else if (show == ENDED && bestReel()) { reel = bests[bestId].reel; if (toReplay(bestId, Left{})) state(MVP); } }
void Play::send(const std::string& t, bool team) { if (!t.empty() && sim) { sim->wait(); m.say(m.pl[me], t, team && !spect); const std::string low = lowered(t);
    if (isGM(profile.name) && (low.find("ban") != std::string::npos || low.find("stop") != std::string::npos || low.find("chill") != std::string::npos || low.find("mute") != std::string::npos)) m.chat.hear(m.pl[me], t);
    else {
      std::vector<std::string> l;
      const bool ours = team && !spect && mode != M_FFA;
      for (auto& q : m.pl) if (q.used && q.bot && (!ours || q.team == m.pl[me].team)) l.push_back(q.name);
      for (auto& r : social.retorts(t, l, isGM(profile.name))) backs.push_back({r.who, r.text, cutT + r.in, ours});
    }
    crowd.hears(t); } }
void Play::input(float dt, bool keys) {
  const Window& w = window;
  const Settings& s = settings;
  u32 b_ = 0;
  gmPull = false;
  if (show == LIVE && keys) {
    float base = stage.fovBase * PI / 180, zoom = std::min(1.0f, std::tan(stage.cam.fov / 2) / std::tan(base / 2)), k = 0.0022f * s.sens * zoom * (1 + (0.82f * s.aimSens - 1) * sat(stage.ads));
    if (mine.actT <= 0 && mine.helpT <= 0) { yaw -= w.dx * k; pitch = clampv(pitch - w.dy * k * (s.invert ? -1 : 1), -1.5f, 1.5f); }   // (at the bomb the eyes are on it)
    yaw = std::remainder(yaw, TAU);
    auto on = [&](Act a_, u32 bit) { if (s.down(w, a_)) b_ |= bit; if (s.was(w, a_)) stick |= bit; };
    if (rides(dt, w.dx != 0 || w.dy != 0)) {
      // ---- in a vehicle: the same keys drive it (A_CROUCH takes what flies down, A_JUMP up; on the ground that is the hand brake)
      on(A_FWD, BT_FWD); on(A_BACK, BT_BACK); on(A_LEFT, BT_LEFT); on(A_RIGHT, BT_RIGHT); on(A_JUMP, BT_JUMP); on(A_CROUCH, BT_CROUCH); on(A_FIRE, BT_FIRE); on(A_USE, BT_USE); on(A_RELOAD, BT_RELOAD);
      if (s.holdAim) on(A_AIM, BT_AIM); else { if (s.was(w, A_AIM)) aimOn = !aimOn; if (aimOn) b_ |= BT_AIM; }
      if (gm.grab) b_ &= ~BT_FIRE, stick &= ~BT_FIRE;
      crouchOn = sprintOn = prone = false; dropHold = 0;
      const CraftNow& c = m.craft[mine.ride];
      const SeatDef& S = c.d().seat[mine.seat];
      for (int k_ = 0; k_ < c.d().seats; k_++) if (w.was(VK_F1 + k_)) wantSeat = k_;
      if (S.job == SJ_DRIVES && s.was(w, A_VIEW)) { stage.within = !stage.within; sound.here("ui_click", {.vol = 0.35f, .bus = BUS_SCREEN}); }
      int turn = 0;
      for (u16 q : w.pressed) turn += q == s.keys[A_NEXT][0] || (s.keys[A_NEXT][1] && q == s.keys[A_NEXT][1]) ? 1 : q == s.keys[A_PREV][0] || (s.keys[A_PREV][1] && q == s.keys[A_PREV][1]) ? -1 : 0;
      const bool own = S.mount < 0 && S.job == SJ_RIDES;
      for (int k_ = 0; k_ < 2; k_++) if (s.was(w, (Act)(A_SLOT1 + k_)) && (!own || m.kindOf(mine.slot[k_].item) == IK_GUN)) wantSlot = k_, listT = own ? 0 : listT;
      if (turn && own) { const int o_ = mine.cur == 0 ? 1 : 0; if (m.kindOf(mine.slot[o_].item) == IK_GUN) wantSlot = o_, listT = 0; }
      if (turn && S.pose == SP_INSIDE && stage.me.f & O_AIM) stage.tenfold = turn < 0, turn = 0;   // (in its sight: nearer, further)
      if (turn && S.mount >= 0 && c.d().mount[S.mount].item2) wantSlot = wantSlot >= 0 ? wantSlot : c.aim[S.mount].other ? 0 : 1;
      Player& p_ = m.pl[me];
      p_.cmd.b = b_ | stick; p_.cmd.yaw = yaw; p_.cmd.pitch = pitch; p_.cmd.slot = wantSlot; p_.cmd.seat = wantSeat; p_.cmd.aims = S.mount >= 0;
      if (S.job == SJ_DRIVES && c.d().air()) sweep(c); else radar = -1;
      p_.cmd.at = S.mount >= 0 ? under(mine.ride) : vec3();
      if (keys && s.was(w, A_MAP)) bigMap = !bigMap;
      if (keys && s.was(w, A_ZOOMIN)) mapZoom = std::min(3.0f, mapZoom * 1.35f);
      if (keys && s.was(w, A_ZOOMOUT)) mapZoom = std::max(0.5f, mapZoom / 1.35f);
      boardUp = keys && s.down(w, A_BOARD);
      return;
    }
    on(A_FWD, BT_FWD); on(A_BACK, BT_BACK); on(A_LEFT, BT_LEFT); on(A_RIGHT, BT_RIGHT); on(A_JUMP, BT_JUMP); on(A_FIRE, BT_FIRE); on(A_RELOAD, BT_RELOAD); on(A_USE, BT_USE); on(A_MELEE, BT_MELEE);
    if (gm.grab) {   // (a game master moves people about: the trigger is his hand)
      gmPull = s.down(w, A_FIRE); b_ &= ~BT_FIRE; stick &= ~BT_FIRE;
      if (gmHeld != NOONE) for (u16 q : w.pressed) if (q == K_WHEELUP || q == K_WHEELDOWN) gmFar = clampv(gmFar * (q == K_WHEELUP ? 1.18f : 0.85f), 1.8f, 90.0f);
    }
    auto latch = [&](Act a_, u32 bit, bool hold, bool& state_) { if (hold) { on(a_, bit); state_ = false; } else { if (s.was(w, a_)) state_ = !state_; if (state_) b_ |= bit; } };
    latch(A_AIM, BT_AIM, s.holdAim, aimOn); latch(A_CROUCH, BT_CROUCH, s.holdCrouch, crouchOn); latch(A_SPRINT, BT_SPRINT, s.holdSprint, sprintOn);
    if (!(b_ & BT_FWD)) sprintOn = false;
    if (s.was(w, A_PRONE)) prone = !prone;
    if (prone && (s.was(w, A_JUMP) || s.was(w, A_CROUCH) || (b_ & BT_SPRINT && b_ & BT_FWD))) { prone = false; stick &= ~(BT_JUMP | BT_CROUCH); }
    if (prone) b_ |= BT_PRONE;
    // ---- what is in the hands
    auto has = [&](int k_) { const Carry& c = mine.slot[k_]; ItemKind q = m.kindOf(c.item); return c.item && (c.item == guns.c4 || (q != IK_THROW && q != IK_SHOT) || c.spare > 0); };
    auto take = [&](int k_) { if (k_ >= 0 && k_ < SLOTS && has(k_)) { wantSlot = k_; aimOn = false; } listT = 0; };
    for (int k_ = 0; k_ < SLOTS; k_++) if (s.was(w, (Act)(A_SLOT1 + k_))) take(k_);
    int at = wantSlot >= 0 ? wantSlot : mine.cur;
    if (gmHeld == NOONE) for (u16 q : w.pressed) {
      int d = q == s.keys[A_NEXT][0] || (s.keys[A_NEXT][1] && q == s.keys[A_NEXT][1]) ? 1 : q == s.keys[A_PREV][0] || (s.keys[A_PREV][1] && q == s.keys[A_PREV][1]) ? -1 : 0;
      if (!d) continue;
      if (stage.scoped) { stage.scope = clampv(stage.scope * (d < 0 ? 0.86f : 1.16f), 0.38f, 1.0f); continue; }
      for (int i = 0; i < SLOTS; i++) { at = (at + d + SLOTS) % SLOTS; if (has(at)) break; }
      take(at);
    }
    if (s.was(w, A_LAST)) take(mine.back);
    // the drop key has to be held a moment
    if (s.down(w, A_DROP)) { if (dropHold < 1 && (dropHold += dt / 0.45f) >= 1) { stick |= BT_DROP; dropHold = 2; } } else dropHold = 0;
  } else dropHold = 0;
  if (show == LIVE || show == WATCH) {
    if (keys && s.was(w, A_MAP)) bigMap = !bigMap;
    if (keys && s.was(w, A_ZOOMIN)) mapZoom = std::min(3.0f, mapZoom * 1.35f);
    if (keys && s.was(w, A_ZOOMOUT)) mapZoom = std::max(0.5f, mapZoom / 1.35f);
  }
  boardUp = keys && s.down(w, A_BOARD) && show != LOADING;
  Player& p = m.pl[me];
  p.cmd.b = b_ | stick; p.cmd.yaw = yaw; p.cmd.pitch = pitch; p.cmd.slot = wantSlot; p.cmd.seat = -1; p.cmd.aims = false;
}
// in a vehicle we do not turn quite by ourselves: with one on wheels goes the view of whoever is in it, and it comes back behind it once the mouse has rested a while
bool Play::rides(float dt, bool moved) {
  if (mine.ride >= m.craft.size() || !mine.alive || !m.craft[mine.ride].live()) { rideYaw = 99; rested = 0; return false; }
  int s = 0;
  const CraftNow* c = garage.of(me, &s);
  if (!c) { rideYaw = 99; return true; }
  const SeatDef& S = c->d().seat[s];
  const float at = c->yaw();
  rested = moved || rideYaw > 90 ? 0 : rested + dt;
  if (S.on < 0 && !(S.job == SJ_DRIVES && (c->d().air() || c->kind == CK_TANK))) {
    if (rideYaw < 90) yaw = std::remainder(yaw + std::remainder(at - rideYaw, TAU), TAU);
    if (S.job == SJ_DRIVES && rested > 1.4f && length(c->v) > 3) {
      const float back = dot(c->v, c->fwd()) < -1 ? 0.0f : 1.0f;
      yaw = std::remainder(yaw + std::remainder(at - yaw, TAU) * ease(2.4f, dt) * back, TAU); pitch += ((stage.within ? -0.20f : -0.10f) - pitch) * ease(1.8f, dt) * back;
    }
    if (S.job == SJ_RIDES) Match::hold(*c, s, yaw);
  }
  // (in: we look the way it does)
  if (rideYaw > 90) { yaw = S.job == SJ_RIDES ? garage.facing(*c, s) : S.mount >= 0 && S.on >= 0 ? std::atan2(-c->bore(S.mount).x, -c->bore(S.mount).z) : at; pitch = c->kind == CK_WASP || c->kind == CK_JET ? 0 : stage.within && S.job == SJ_DRIVES ? -0.20f : -0.10f; stage.cut(); }
  rideYaw = at;
  return true;
}
// what lies under the cross: past the one we are in ourselves
vec3 Play::under(int but) {
  const vec3 d = lookDir(yaw, pitch);
  vec3 o = stage.cam.eye;
  if (stage.outside) o += d * std::max(0.0f, dot(garage.now[(size_t)but].p - o, d) + 1.0f);
  float t = 1200;
  RayHit h;
  if (m.world.ray(o, d, t, h)) t = h.t;
  float u = 0;
  int which = -1;
  if (m.craftShot(o, d, t, u, which, but)) t = u;
  for (auto& q : m.pl) if (q.used && q.alive && !q.shut && q.ride != but && q.id != me) {
    const vec3 c = q.p + vec3(0, q.tall() * 0.55f, 0) - o;
    const float k = dot(c, d);
    if (k > 1 && k < t && length2(c - d * k) < 0.36f) t = k;
  }
  aimFar = dist(o + d * t, garage.now[(size_t)but].p);
  // (what its laser meets a little to either side of that: is it all one?)
  sightMany = false;
  if (stage.me.f & O_AIM) { vec3 s, u_; basisOf(d, s, u_); for (float k : {-1.0f, 1.0f}) { RayHit q; const float l = m.world.ray(o, normalize(d + s * (k * 0.004f)), 1200, q) ? q.t : 1200; sightMany |= std::fabs(l - t) > std::max(12.0f, t * 0.12f) && std::min(l, t) < 1100; } }
  return o + d * t;
}

// what else of theirs is in the air before its nose, and nothing in between: the one nearest to where that points
void Play::sweep(const CraftNow& own) {
  if (m.time < radarT && m.time > radarT - 1 && radar >= 0 && radar < (int)m.craft.size() && m.craft[(size_t)radar].live()) return;
  radarT = (float)m.time + 0.25f;
  const int was = radar;
  radar = -1;
  float best = 0.80f;
  const vec3 f = own.fwd();
  for (auto& o : m.craft) {
    if (!o.live() || !o.d().air() || !o.crew() || o.team == own.team || (o.on > 1 && length(o.v) < 2)) continue;
    const vec3 d = o.p - own.p;
    const float l = length(d), k = dot(d / std::max(1.0f, l), f) + (o.id == was ? 0.06f : 0.0f);
    if (l > 1300 || k < best || !m.world.clear(own.p + vec3(0, 2, 0), o.p + vec3(0, 1, 0))) continue;
    best = k; radar = o.id;
  }
}

// ---------------------------------------------------------------- the kill over again
void Play::cut(Reel& r, double t0, double t1) const {
  r.at.clear(); r.said.clear();
  for (auto& q : tape) if (q->t >= t0 && q->t <= t1) r.at.push_back(q);
  for (auto& q : said) if (q.first >= t0 && q.first <= t1) r.said.push_back(q);
}
// somebody has done something: with what else they did just now, is it the best they have done?
void Play::did(int who, float worth, double t) {
  if (who < 0) return;
  if ((int)runs.size() <= who) runs.resize(who + 1), bests.resize(who + 1);
  auto& r = runs[who];
  while (!r.empty() && t - r.front().t > RUN) r.pop_front();
  r.push_back({t, worth});
  float sum = 0;
  for (auto& q : r) sum += q.worth;
  Best& k = bests[who];
  if (sum <= k.worth) return;
  k.worth = sum; k.from = r.front().t - 2.6; k.to = t + 1.1; k.due = true;
}
bool Play::toReplay(int who, const Left& by) {
  seenOver = guns.sets(by.item) ? by : Left{};
  if (reel.at.size() < 4) return false;
  rt = rt0 = reel.at.front()->t; rt1 = reel.at.back()->t; rwho = who;
  replayLen = (float)std::max(0.1, rt1 - rt0);
  stage.cut();
  for (auto& q : stage.men) { int l = q.look; q = Man(); q.look = l; }
  return true;
}
// it has run out, or somebody has seen enough of it
void Play::afterReplay() {
  if (show == FINAL && bestReel()) { reel = bests[bestId].reel; if (toReplay(bestId, Left{})) { state(MVP); watching = bestId; return; } }
  bool end = show != REPLAY;
  state(end ? ENDED : WATCH);
  if (!end) { watching = killer; classScreen = !m.rounds_(); }
  stage.cut();
  for (auto& q : stage.men) { int l = q.look; q = Man(); q.look = l; }
}
void Play::replay(float dt) {
  double was = rt;
  rt += dt;
  replayAt = (float)((rt - rt0) / replayLen);
  auto& T = reel.at;
  size_t k = 0;
  while (k + 1 < T.size() && T[k + 1]->t <= rt) k++;
  size_t n = std::min(T.size() - 1, k + 1);
  float u = T[n]->t > T[k]->t ? sat((float)((rt - T[k]->t) / (T[n]->t - T[k]->t))) : 1;
  for (auto& [t, e] : reel.said) if (t > was && t <= rt) { stage.event(e, &m.world); stage.sounds(e, &m.world); }
  Eyes e;
  e.who = rwho;
  if (seenOver.item) { e.who = NOONE; e.cam = over(seenOver); }
  else if (rwho == NOONE || rwho >= (int)T[n]->all.size() || !(T[n]->all[rwho].f & O_ALIVE)) { e.who = NOONE; e.cam = stage.cam; }
  stage.show(*T[k], *T[n], u, dt, e);
}
Camera Play::over(const Left& c) const {
  vec3 m_ = c.of, d = m_ - c.at;
  m_.y = m.world.ground(m_.x, m_.z, m_.y + 0.2f, 0.05f);
  d.y = 0;
  float l = length(d);
  // (stood on it: from ahead of them)
  if (l < 0.7f) d = lookDir(c.yaw, 0);
  float from = std::atan2(d.x, d.z), near = l < 1.4f ? 2.4f : 1.35f, a = from, far = -1;
  for (float o : {0.0f, 0.4f, -0.4f, 0.8f, -0.8f, 1.3f, -1.3f, 1.9f, -1.9f, 2.6f, -2.6f, PI}) {
    RayHit h;
    float room = (m.world.ray(m_ + vec3(0, 0.6f, 0), normalize(vec3(std::sin(from + o), 0.2f, std::cos(from + o))), near + 0.3f, h) ? h.t : near + 0.3f) - 0.3f;
    if (room > far + 0.25f) far = room, a = from + o;
  }
  far = std::max(0.3f, far);
  Camera k;
  k.eye = m_ + vec3(std::sin(a) * far, 0.95f, std::cos(a) * far);
  vec3 to = normalize(vec3(mixf(m_.x, c.at.x, 0.55f), m_.y + 0.5f, mixf(m_.z, c.at.z, 0.55f)) - k.eye);
  k.rot = lookQuat(std::atan2(-to.x, -to.z), std::asin(to.y));
  k.fov = 72 * PI / 180;
  return k;
}
Camera Play::overview() const {
  Camera c;
  const Json& ar = data->meta["arena"];
  if (data->country()) {
    // (open country: slowly round its middle, over the river, the dam and the hills behind)
    const float a_ = 0.55f + 0.5f * std::sin((float)now() * 0.021f), R_ = 215;
    c.eye = {std::sin(a_) * R_, 0, 30 + std::cos(a_) * R_};
    c.eye.y = std::max(data->groundAt(c.eye.x, c.eye.z), data->river) + 52;
    const vec3 d_ = normalize(vec3(0, 14, -90) - c.eye);
    c.rot = lookQuat(std::atan2(-d_.x, -d_.z), std::asin(d_.y));
    c.fov = 62 * PI / 180;
    return c;
  }
  float hx = ar["hx"].f(60), hz = ar["hz"].f(50), y = ar["level"].f(3), t = (float)now() * 0.035f, r = std::min(hx, hz) * 0.95f + 8;
  c.eye = {std::sin(t) * r, y + 27, std::cos(t) * r};
  vec3 d = normalize(vec3(0, y + 1, 0) - c.eye);
  c.rot = lookQuat(std::atan2(-d.x, -d.z), std::asin(d.y));
  c.fov = 55 * PI / 180;
  // (a place with a roof over it is looked at from within: round what is in its middle)
  static const struct { const char* id; float z, r, up, to, fov; } INSIDE[] = {{"meridian", -3, 13.2f, 4.75f, 0.9f, 66}};
  for (auto& q : INSIDE) if (mapId == q.id) {
    c.eye = {std::sin(t) * q.r, y + q.up, q.z + std::cos(t) * q.r};
    d = normalize(vec3(0, y + q.to, q.z) - c.eye);
    c.rot = lookQuat(std::atan2(-d.x, -d.z), std::asin(d.y)); c.fov = q.fov * PI / 180;
  }
  return c;
}

// everything there is to see here, drawn once while the loading screen lies over it: what the card has to make ready for that - its shaders, its pictures - it
// makes ready now, and not in the middle of a fight
static constexpr int WARM = 34;
static constexpr float LOOKS = 5.5f;
bool Play::warmLeft() const { return warm < WARM; }
float Play::startsIn() const { return std::max(0.0f, LOOKS - showT); }
bool Play::warmUp() {
  if (warm >= WARM) return false;
  const int k = warm++ - 1;
  Moment q = b;
  Eyes e;
  const auto& P = m.places;
  auto put = [&](size_t i, vec3 at, float yaw_, int item, int parts, int paint) {
    if (i >= q.all.size()) return;
    One& o = q.all[i];
    o.f = O_USED | O_ALIVE | O_GROUND; o.p = at; o.p.y = m.world.ground(at.x, at.z, at.y + 0.5f, 0.2f); o.yaw = yaw_; o.hp = 100; o.item = item; o.parts = parts; o.paint = paint; o.mag = 30;
  };
  // ---- all round the place, from where one stands in it, and from above
  vec3 at = P.empty() ? vec3(0, m.level(), 0) : P[(size_t)(k * 7) % P.size()];
  const float turn = k * 2.4f;
  if (k % 6 == 5) e.cam = overview();
  else { e.cam.eye = at + vec3(0, 1.62f, 0); e.cam.rot = lookQuat(turn, -0.06f); e.cam.fov = settings.fov * PI / 180; }
  const vec3 f = lookDir(turn, 0), before = at + f * 5.0f + vec3(0, 1.2f, 0);
  // ---- whoever is in it, with what he carries
  if (k >= 6 && k < 12) for (size_t i = 0; i < m.pl.size(); i++) put(i, at + f * (3.0f + 1.2f * (i / 4)) + vec3(-f.z, 0, f.x) * ((i % 4) - 1.5f), turn + PI, m.pl[i].kit.gun, m.pl[i].kit.parts, m.pl[i].kit.paint);
  // ---- what is in our own hands, one after another
  if (k >= 12 && k < 24) {
    Player mine_ = m.pl[me];
    mine_.kit = profile.kitOf(klass);
    m.give(mine_);
    int n = 0;
    for (int s = 0; s < SLOTS; s++) if (mine_.slot[s].item && n++ == (k - 12) / 2) { put(me, at, turn, mine_.slot[s].item, mine_.slot[s].parts, mine_.slot[s].paint); q.all[me].cur = (u8)s; e.who = me; e.live = true; e.yaw = turn; }
  }
  // ---- and what a fight throws about
  static const Stuff ON[] = {Stuff::BRICK, Stuff::WOOD, Stuff::METAL, Stuff::GLASS, Stuff::EARTH, Stuff::TILE, Stuff::STONE};
  auto ev = [&](Ev::K kind, vec3 p, vec3 dir, float a_, Stuff st, int n = 0) { Ev x{kind, NOONE, NOONE, 0, n, p, p + f * 0.3f, dir, a_, 0, st}; stage.event(x, &m.world); };
  if (k % 3 == 1) for (int i = 0; i < 7; i++) ev(Ev::IMPACT, before + vec3(0, 0.1f * i - 0.4f, 0), -f, 1, ON[i]);
  if (k == 3 || k == 14) ev(Ev::BLAST, before, {}, 6.5f, Stuff::EARTH);
  if (k == 7 || k == 15) ev(Ev::FLESH, before, f, 1, Stuff::EARTH);
  if (k == 9) ev(Ev::HOLE, before, -f, 0.015f, Stuff::WOOD);
  if (k == 10) { PhysEvent x; x.kind = PhysEvent::PANE; x.stuff = Stuff::GLASS; x.at = before; x.dir = f; x.size = 1.2f; x.n = 1; fx.phys(x); }
  if (k == 16) fx.tracer(before, before + f * 30.0f, 1);
  if (k == 18) stage.storm.strikeAt(q.t + 0.01, 300, 1);
  // (the hall as it is in the middle of its show; the tank as its water runs out)
  if (k >= 20 && k < 23 && m.shows) q.t = ShowTime::FIRST + 11 + k * 0.1;
  if (k >= 24 && k < 27 && m.world.flood.any) { FloodNow w; w.take(m.world.flood); w.loose = true; w.since = 1; w.left = 0.5f; const size_t c = (size_t)w.nx * w.nz; w.h.assign(c, 0.2f); w.u.assign(c, 1.5f); w.v.assign(c, 0.5f); w.foam.assign(c, 0.4f); reef.show(std::move(w)); e.cam.eye = m.world.flood.tank.mid() + vec3(3, 0.6f, 9); e.cam.rot = lookQuat(0.3f, -0.15f); }
  stage.show(q, q, 1, 1 / 60.0f, e);
  fx.step(1 / 60.0f, &m.world);
  loading = 0.85f + 0.15f * k / WARM;
  return true;
}

bool Play::frame(float dt, bool keys) {
  if (show == NONE) return false;
  showT += dt;
  if (show == LOADING) {
    if (warm == 0) {
      if (sim->busy()) return true;
      if (stageOfLoad < 0) { state(NONE); return false; }
      renderer.setMap(*data, models_, maps->get(mapId + ".sky"), maps->get(mapId + ".rooms"));
      stage.match = &m;
      stage.fovBase = settings.fov;
      stage.begin(data.get(), &m.world, def.seed);
      moment(b);
      lineTeam = m.pl[me].team & 1;
      for (auto& q : m.pl) if (q.used) line.push_back({q.name, q.level, q.team == m.pl[me].team, q.id == me, q.bot && social.bond(q.name) == FRIENDS});
      warm = 1;
      return true;
    }
    if (warmUp()) return true;
    // (time to read what stands there, however fast the machine is - unless they would rather go in)
    loading = 1; readyT += dt;
    if (showT < LOOKS && !(goIn && readyT > 0.25f)) { warm = WARM; return true; }
    warm = 0;
    stage.begin(data.get(), &m.world, def.seed);
    stage.cam = overview();
    moment(b);
    a = b;
    clearOut();
    floodWas = -9; if (m.world.flood.any) { out.flood = std::make_unique<FloodNow>(); out.flood->take(m.world.flood); }
    collect();
    stage.teamOf = mine.team; stage.sides = mode != M_FFA;
    loading = 1;
    state(JOIN);
    classScreen = !m.rounds_() || m.phase == Match::WARMUP;
    if (spect) {
      state(WATCH); classScreen = false;
      for (auto& p : pl) if (p.used && p.name == follow) watching = p.id;
    }
    logf("match: %s on %s, %zu in it%s", MODES[mode].id, mapId.c_str(), m.pl.size() - spect, spect ? ", we watch" : "");
  }
  sim->wait();
  matchTime += dt;
  if ((palsT -= dt) <= 0) palsT = 0.5f, pals();
  collect();
  stage.fovBase = settings.fov;
  // ---- the last seconds before it begins are counted aloud
  if (show == LIVE && board.phase == Match::WARMUP && !board.waits) { int n = (int)std::ceil(board.phaseT); if (n != counted && n > 0 && n <= 5) sound.here("ui_click", {.vol = 0.5f, .rate = 0.72f, .echo = 0, .bus = BUS_SCREEN}); counted = n; } else counted = 0;
  // ---- those who watch us
  crowd.tick(dt, pl, chat);
  if (show == LIVE && board.phase == Match::PLAY && (faultT -= dt) <= 0) {
    faultT = 30;
    int shots = 0, hits = 0;
    for (auto& [id, u] : rec.guns) shots += u.shots, hits += u.hits;
    if (shots > 40 && hits * 4 < shots) crowd.sees(Crowd::MISSES, 100 * hits / shots);
  }
  // ---- time goes by for what is on the screen
  for (auto& f : feed) f.t += dt;
  while (!feed.empty() && feed.front().t > 6) feed.pop_front();
  for (auto& c : chat) c.t += dt;
  for (auto& h : hurts) h.t += dt;
  hurts.erase(std::remove_if(hurts.begin(), hurts.end(), [](const HurtFrom& h) { return h.t > 1.6f; }), hurts.end());
  for (auto& g : gains) g.t += dt;
  while (!gains.empty() && gains.back().t > 4.2f) gains.pop_back();
  gainT += dt; tookT += dt; markT += dt; listT += dt; banner.t += dt; frontT += dt;
  gainShown += (int)std::ceil((gainSum - gainShown) * ease(12, dt));
  for (auto& t : shotAt) t += dt;
  for (auto& t : seenT) t += dt;

  // ---- whose eyes
  Eyes e;
  bool ofThen = false;
  if (show == JOIN) { e.cam = overview(); }
  if (show == LIVE) { e.who = me; e.live = true; }
#if defined(DEV)
  if (devSafe && me < (int)m.pl.size()) m.pl[me].guardT = 3;
  if (show == LIVE && devRound >= 0 && devRound < (int)garage.now.size()) {
    const CraftNow& c = garage.now[(size_t)devRound];
    const float a_ = c.yaw() + devRA;
    const vec3 to = c.p + vec3(0, 0.35f, 0), d = normalize(vec3(std::sin(a_), 0.26f, std::cos(a_)));
    e.who = NOONE; e.live = false; e.cam.eye = to + d * devRD; e.cam.rot = lookQuat(std::atan2(d.x, d.z), std::asin(-d.y)); e.cam.fov = 50 * PI / 180;
    m.pl[me].guardT = 3;
  } else if (show == LIVE && devCam.fov > 0) { m.pl[me].guardT = 3; e.who = NOONE; e.live = false; e.cam = devCam; }
  else if (show == LIVE && tailOf >= 0 && tailOf < (int)b.all.size()) {
    m.pl[me].guardT = 3;
    if (tailOf < (int)stage.now.size()) {
      vec3 o = stage.now[tailOf].p + vec3(0, 1.05f, 0), d = normalize(vec3(std::sin(tailA), 0.22f, std::cos(tailA)));
      RayHit h;
      float l = m.world.ray(o, d, tailD + 0.2f, h) ? std::max(0.8f, h.t - 0.2f) : tailD;
      e.who = NOONE; e.live = false;
      e.cam.eye = o + d * l; e.cam.rot = lookQuat(std::atan2(d.x, d.z), std::asin(-d.y)); e.cam.fov = 55 * PI / 180;
    }
  }
#endif
  if (show == FALLING) {
    // back from where one stood: one sees oneself go down
    float u = smooth(0, 0.5f, showT), back = 2.5f * u;
    vec3 head = deadAt + vec3(0, mixf(1.55f, 1.25f, u), 0), way = -lookDir(deadYaw + 0.35f * u, 0) + vec3(0, 0.28f, 0);
    RayHit h;
    way = normalize(way);
    if (back > 0.05f && m.world.ray(head, way, back + 0.3f, h)) back = std::max(0.0f, h.t - 0.3f);
    e.cam.eye = head + way * back;
    vec3 d = deadAt + vec3(0, mixf(1.5f, 0.45f, u), 0) + lookDir(deadYaw, 0) * (1.6f * (1 - u)) - e.cam.eye;
    e.cam.rot = lookQuat(std::atan2(-d.x, -d.z), mixf(pitch, std::asin(clampv(d.y / std::max(0.1f, length(d)), -1.0f, 1.0f)), u));
    if (showT > FALL) {
      if (over()) {}
      else if (killer != NOONE) {
        // (from a little before the first round of theirs that struck)
        double first = diedT;
        for (auto& [t, q] : said) if (q.k == Ev::MARK && q.who == killer && q.by == me && t > diedT - LEAD) { first = std::min(first, t); }
        double t0 = std::min(diedT - LEAST, std::max(diedT - LEAD, first - BEFORE));
        cut(reel, t0, diedT + TAIL - 0.35);
        if (toReplay(killer, myEnd)) state(REPLAY); else { state(WATCH); watching = killer; classScreen = !m.rounds_(); }
      } else { state(WATCH); classScreen = !m.rounds_(); }
    }
  }
  if (then() && rt >= rt1) afterReplay();
  ofThen = then();
  if (show == WATCH && spect) {
    auto up = [&](int k) { return k != NOONE && k < (int)pl.size() && pl[k].used && pl[k].alive; };
    // (he is down: one stays where he fell for a moment, he may be back. In a round he is not)
    const int was = watching;
    lostT = up(watching) ? 0 : lostT + dt;
    if (!up(watching) && (watching == NOONE || lostT > (m.rounds_() ? 2.2f : 4.5f))) {
      int to = NOONE;
      for (auto& p : pl) if (up(p.id) && (to == NOONE || p.kills > pl[to].kills)) to = p.id;
      if (to != NOONE) watching = to;
    }
    if (keys && board.phase != Match::OVER) { int d = window.was(K_MOUSE1) ? 1 : window.was(K_MOUSE2) ? -1 : 0; if (d) for (int i = 0, k = watching == NOONE ? 0 : watching; i < (int)pl.size(); i++) { k = (k + d + (int)pl.size()) % (int)pl.size(); if (up(k)) { watching = k; break; } } }
    if (watching != was) { stage.cut(); lostT = 0; }
    if (up(watching)) {
      e.who = watching;
      // (we stand where he stands, on his side: what is near is made anew first, and the score is his)
      Player& u = m.pl[me];
      u.p = m.pl[watching].p; u.team = u.side = pl[watching].team; mine.team = u.team; stage.teamOf = u.team;
      if (u.admin && showT > 4) { if (heldEye != watching) heldEye = watching, heldT = 0; if ((heldT += dt) > 5 && heldT < 90) { m.chat.watched(watching); heldT = 100; } }
    } else { e.who = NOONE; e.cam = watching == NOONE ? overview() : stage.cam; }
  } else if (show == WATCH) {
    if (watching == NOONE || watching >= (int)pl.size() || !pl[watching].alive) {
      // (whoever it was is down too: one of ours, or anybody)
      int to = NOONE;
      for (auto& p : pl) if (p.used && p.alive && p.id != me && (to == NOONE || (p.team == mine.team && pl[to].team != mine.team))) if (!m.rounds_() || p.team == mine.team) to = p.id;
      if (to != watching) stage.cut();
      watching = to;
    }
    if (keys && m.rounds_()) { int d = window.was(K_MOUSE1) ? 1 : window.was(K_MOUSE2) ? -1 : 0; if (d) for (int i = 0, k = watching; i < (int)pl.size(); i++) { k = (k + d + (int)pl.size()) % (int)pl.size(); if (pl[k].alive && pl[k].team == mine.team && k != me) { watching = k; stage.cut(); break; } } }
    e.who = watching;
    if (watching == NOONE) e.cam = overview();
  }
  if (board.phase == Match::OVER && !over() && b.t - diedT > 1.5) {
    // it is over: the kill that ended it, then the best of whoever did most
    cut(reel, lastKillT - 4, lastKillT + 1.1);
    if (lastKillBy != NOONE && b.t - lastKillT < KEPT - 5 && toReplay(lastKillBy, lastKill)) { state(FINAL); watching = lastKillBy; }
    else { state(FINAL); afterReplay(); }
    ofThen = then();
  }
  if (show == ENDED) e.cam = overview();
  if (!ofThen) { input(dt, keys); e.yaw = yaw; e.pitch = pitch; }
  else { boardUp = keys && settings.down(window, A_BOARD); m.pl[me].cmd.b = 0; }

  if (ofThen) replay(dt); else stage.show(a, b, shownK, dt * gm.time, e);
  fx.step(dt * gm.time, &m.world);
  // ---- whom we see
  if ((seeT -= dt) <= 0 && show == LIVE) {
    seeT = 0.08f;
    vec3 f = rotate(stage.cam.rot, {0, 0, -1});
    float edge = std::cos(std::min(1.5f, stage.cam.fov * 0.5f * 1.9f));
    for (auto& p : pl) {
      if (!p.used || !p.alive || p.id == me || !m.foes(mine, p)) continue;
      vec3 d = p.p + vec3(0, 1.2f, 0) - stage.cam.eye;
      float l = length(d);
      if (l > (data->country() ? SEES_OUT : SEES) || dot(d, f) < edge * l || (m.war.on() && m.war.leaves(stage.cam.eye, p.p + vec3(0, 1, 0)) > 0.8f)) continue;
      if (m.world.clear(stage.cam.eye, p.p + vec3(0, p.eye(), 0)) || m.world.clear(stage.cam.eye, p.p + vec3(0, p.tall() * 0.55f, 0))) seenT[p.id] = 0;
    }
  }
  gmHold();
  cutT += dt;
  for (size_t i = 0; i < backs.size(); i++) if (cutT >= backs[i].at) { const Back q = backs[i]; backs.erase(backs.begin() + (long)i--); for (auto& p_ : m.pl) if (p_.used && p_.bot && p_.name == q.who) { m.say(p_, q.text, q.team); break; } }
  // ---- and on with it
  Player& p = m.pl[me];
  if (wantIn) p.picked = true;
  if (mode == M_WAR && deployAt != AT_BASE && !canIn(deployAt)) nearest();
  p.deployAt = deployAt;
  if (const int T = mode == M_WAR ? m.troopOf(p) : -1; T >= 0) { if (asked > -2) m.war.troops[T].order = asked; order = asked > -1 ? asked : m.war.troops[T].goal; asked = -2; } else order = -1;
  if (!p.alive && !m.rounds_()) { if (wantIn && p.respawnT <= 0.05f && m.phase != Match::OVER) { p.kit = profile.kitOf(klass); p.ready = true; } }
  else if (wantIn) { p.kit = profile.kitOf(klass); wantIn = false; }
  shownK = acc / TICK;
  acc += std::min(dt, 0.1f) * gm.time;
  int n = std::min(6, (int)(acc / TICK));
  if (n > 0) {
    acc -= n * TICK;
    if (acc > TICK) acc = 0;
    stick = 0; wantSlot = wantSeat = -1;
    sim->go([this, n] { run(n); });
  }
  return true;
}
void Play::draw(View& v) {
  v.lights.clear();
  stage.draw(v);
  v.look = Look();
  float hp = show == LIVE ? mine.hp : 100;
  v.look.hurt = std::max(sat((38 - hp) / 38) * 0.75f, stage.hurt * 0.6f);
  if (show == FALLING) v.look.hurt = 0.5f, v.look.color = 1 - 0.55f * sat(showT / FALL);
  if (then()) v.look.color = 0.86f, v.look.contrast = 1.05f, v.look.vignette = 0.5f, v.look.grain = 0.03f;
  if (stage.lastCut) v.cut = true, stage.lastCut = false;
}

// ---------------------------------------------------------------- what a game master may
void Play::gmHold() {
  if (!isGM(profile.name)) gm = {};
  if (me >= (int)m.pl.size()) return;
  Player& p = m.pl[me];
  p.gm = (gm.god ? GMB_GOD : 0) | (gm.ammo ? GMB_AMMO : 0) | (gm.run ? GMB_RUN : 0) | (gm.fly ? GMB_FLY : 0) | (gm.ghost ? GMB_GHOST : 0) | (gm.one ? GMB_ONE : 0) | (gm.rapid ? GMB_RAPID : 0) | (gm.steady ? GMB_STEADY : 0) | (gm.quick ? GMB_QUICK : 0);
  p.gmSpeed = gm.speed; p.gmJump = gm.jump;
  m.frozen = gm.freeze; m.halted = gm.halt; m.pull = gm.pull;
  gmGrab();
  // (down again: out of whatever he is in, and he does not break his neck)
  if (gmFlew && !gm.fly && p.alive) { p.v = {}; p.guardT = std::max(p.guardT, 4.0f); if (!m.world.fits(p.p, 0.34f, 1.8f)) gmPut(p, p.p, 400); }
  gmFlew = gm.fly;
}
void Play::gmGrab() {
  const bool click = gmPull && !gmPulled;
  gmPulled = gmPull; gmOver = NOONE;
  Player& p = m.pl[me];
  const bool can = gm.grab && show == LIVE && p.alive;
  if (gmHeld != NOONE) {
    Player& q = m.pl[gmHeld];
    if (!can || !q.used || !q.alive || (gmStuck ? click : !gmPull)) {
      q.gm &= ~GMB_HELD;
      if (q.alive) { q.v = {}; q.guardT = std::max(q.guardT, 2.5f); if (!m.world.fits(q.p, 0.34f, 1.8f)) gmPut(q, q.p, 400); }   // (he lands on his feet)
      logf("gm: let go of %s at %.1f %.1f %.1f", q.name.c_str(), q.p.x, q.p.y, q.p.z);
      gmHeld = NOONE; gmStuck = false;
      return;
    }
  }
  if (!can) return;
  const vec3 o = p.eyeAt(), d = lookDir(yaw, pitch);
  RayHit h;
  if (gmHeld == NOONE) {
    float best = gm.esp ? 300.0f : (m.world.ray(o, d, 300, h) ? h.t : 300.0f) + 0.6f;   // (through walls while he sees through them)
    for (auto& q : m.pl) {
      if (!q.used || !q.alive || q.id == me) continue;
      const vec3 c = q.p + vec3(0, q.tall() / 2, 0) - o;
      const float t = dot(c, d);
      if (t < 0.3f || t > best) continue;
      const vec3 off = c - d * t;
      if (std::hypot(off.x, off.z) > 0.5f + t * 0.012f || std::fabs(off.y) > q.tall() / 2 + 0.15f + t * 0.012f) continue;
      best = t; gmOver = q.id;
    }
    if (!click || gmOver == NOONE) return;
    gmHeld = gmOver; gmOver = NOONE; gmFar = clampv(best, 1.8f, 90.0f);
    logf("gm: took %s at %.1f %.1f %.1f", m.pl[gmHeld].name.c_str(), m.pl[gmHeld].p.x, m.pl[gmHeld].p.y, m.pl[gmHeld].p.z);
  }
  Player& q = m.pl[gmHeld];
  const float t = m.world.ray(o, d, gmFar + 0.5f, h) ? std::max(1.0f, h.t - 0.5f) : gmFar;
  vec3 at = o + d * t - vec3(0, 0.9f, 0);
  at.y = std::max(at.y, m.world.ground(at.x, at.z, at.y + 1.0f, 0.2f) + 0.02f);
  q.p = at; q.v = {}; q.gm |= GMB_HELD;
}
bool Play::gmPut(Player& q, vec3 at, int tries) {
  for (int i = 0; i < tries; i++) {
    const float r = 0.35f * std::sqrt((float)i), t = i * 2.4f, x = at.x + std::cos(t) * r, z = at.z + std::sin(t) * r, y = m.world.ground(x, z, at.y + 0.5f, 0.2f) + 0.02f;
    if (std::fabs(y - at.y) > (i < tries / 2 ? 2.5f : 30.0f) || !m.world.fits({x, y, z}, 0.34f, 1.8f)) continue;
    q.p = {x, y, z}; q.v = {}; q.slideT = 0;
    return true;
  }
  return false;
}
std::vector<std::pair<std::string, vec3>> Play::gmPlaces() const {
  std::vector<std::pair<std::string, vec3>> l;
  if (!data) return l;
  auto add = [&](std::string n, float x, float z) {
    if (n.empty()) return;
    n[0] = (char)toupper((u8)n[0]);
    for (auto& q : l) if (q.first == n) return;
    l.push_back({n, {x, data->country() ? data->groundAt(x, z) : m.level(), z}});
  };
  for (auto& f : fronts) l.push_back({f.letter + ": " + f.name, f.at});   // (a bridge is higher than the ground under it)
  if (mode == M_BOMB || mode == M_DEMO) { int k = 0; for (auto& s : m.arena()["bomb"]["sites"].list()) add(std::string("Bomb site ") + (char)('A' + k++), s["x"].f(), s["z"].f()); }
  for (auto& q : m.chat.named()) add(q.name, (q.x0 + q.x1) / 2, (q.z0 + q.z1) / 2);
  return l;
}
std::string Play::gmDo(const std::string& w, int who, float x) {
  if (!isGM(profile.name) || show == NONE || show == LOADING || !sim || me >= (int)m.pl.size()) return "";
  sim->wait();
  Player& p = m.pl[me];
  Player* q = who < (int)m.pl.size() && m.pl[who].used ? &m.pl[who] : nullptr;
  std::string s;
  auto fill = [](Player& a) { a.hp = 100; a.armor = ARMOR; a.stamina = 100; a.tired = false; };
  auto kill = [&](Player& a) { a.guardT = 0; if (a.alive) m.hurt(a, 1000, NOONE, 0, false, {0, -1, 0}, a.p); return !a.alive; };   // (by nobody: it is not counted for him)
  auto to = [&](const Player& a) { const vec3 back = lookDir(a.yaw, 0) * -1.6f; if (!gmPut(p, a.p + back)) return false; const vec3 d = a.p - p.p; yaw = p.yaw = std::atan2(-d.x, -d.z); return true; };
  const bool here = !spect && p.alive, needs = w == "heal" || w == "fill" || w == "gun" || w == "aim" || w == "foe" || w == "mate" || w == "save" || w == "back" || w == "place" || w == "goto" || w == "bring";
  if (needs && !here) s = spect ? "You are only watching" : "You are down";
  else if (w == "heal") fill(p), s = "Health and armor full";
  else if (w == "fill") { for (auto& c : p.slot) { if (const GunDef* d = guns.of(c.item); d && m.kindOf(c.item) == IK_GUN) c.mag = guns.magOf(*d, c.parts); c.spare = std::max(c.spare, c.full); } s = "Ammo full"; }
  else if (w == "spawn") { if (spect || m.phase == Match::OVER) s = "Not now"; else { classScreen = false; p.picked = true; p.kit = profile.kitOf(klass); m.spawn(p); s = "Respawned"; } }
  else if (w == "gun") {
    const GunDef* d = guns.of((int)x);
    if (d) { Carry c; c.item = d->id; c.parts = profile.partsOf(d->id); c.paint = profile.paintOf(d->id); c.mag = guns.magOf(*d, c.parts); c.spare = c.full = d->mag * 5; p.slot[0] = c; p.cur = 0; p.reloadT = 0; p.useT = 0; p.switchT = 0.3f; s = d->name + " in slot 1"; }
  } else if (w == "aim") {
    RayHit h;
    const vec3 d = lookDir(yaw, pitch), o = p.eyeAt();
    if (!m.world.ray(o, d, 600, h)) s = "Nothing there to stand on";
    else s = gmPut(p, o + d * std::max(0.0f, h.t - 0.45f)) ? "Teleported" : "No room there";
  } else if (w == "foe" || w == "mate") {
    Player* n = nullptr;
    for (auto& a : m.pl) if (a.used && a.alive && a.id != me && m.foes(p, a) == (w == "foe") && (!n || dist(a.p, p.p) < dist(n->p, p.p))) n = &a;
    s = !n ? "Nobody left" : to(*n) ? "Behind " + n->name : "No room there";
  } else if (w == "save") gmSpot = p.p, gmYaw = yaw, gmKept = true, s = "Spot saved";
  else if (w == "back") { if (!gmKept) s = "No spot saved yet"; else { s = gmPut(p, gmSpot) ? "Back at your spot" : "No room there"; yaw = p.yaw = gmYaw; } }
  else if (w == "place") { const auto l = gmPlaces(); if ((size_t)x < l.size()) s = gmPut(p, l[(size_t)x].second, 700) ? l[(size_t)x].first : "No room there"; }
  else if (w == "goto" && q) s = !q->alive ? q->name + " is down" : to(*q) ? "Behind " + q->name : "No room there";
  else if (w == "bring" && q) s = !q->alive ? q->name + " is down" : gmPut(*q, p.p + lookDir(yaw, 0) * 2.5f) ? "Brought " + q->name : "No room here";
  else if (w == "kill" && q) s = !q->alive ? q->name + " is down already" : kill(*q) ? "Killed " + q->name : "Not before the match starts";
  else if (w == "heal1" && q) { if (q->alive) fill(*q); s = q->alive ? q->name + " is full" : q->name + " is down"; }
  else if (w == "up" && q) { if (m.phase == Match::OVER) s = "The match is over"; else m.spawn(*q), s = "Respawned " + q->name; }
  else if (w == "still" && q) q->gm ^= GMB_STILL, s = q->name + (q->gm & GMB_STILL ? " is frozen" : " can move");
  else if (w == "pick" && q) { if (!q->alive) s = q->name + " is down"; else if (!here) s = "You are down"; else { if (gmHeld != NOONE) m.pl[gmHeld].gm &= ~GMB_HELD; gm.grab = true; gmHeld = who; gmStuck = true; gmFar = 5; s = "Click to drop " + q->name; } }
  else if (w == "vip" && q) {
    s = social.deed(x > 0 ? Social::VIP : Social::NOVIP, q->name, x);
    static const char* TY[] = {"NO WAY TYSM", "WAIT IM GOLD", "omg thank you", "best gm ever"}; static const char* ME[] = {"me next pls", "bro got vip mid match", "W", "how do i get that"};
    if (x > 0 && q->bot) { m.say(*q, TY[rng.i(0, 3)], false); for (int k = 0; k < 20; k++) if (Player& o = m.pl[(size_t)rng.i(0, (int)m.pl.size() - 1)]; o.used && o.bot && o.id != q->id) { m.say(o, ME[rng.i(0, 3)], false); break; } }
  }
  else if (w == "level" && q) { const int l = clampv((int)x, 1, LEVELS); people.of(q->name).xp = q->xpAll = xpFor(l); q->level = l; people.save(); s = q->name + " is level " + std::to_string(l); }
  else if ((w == "reset" || w == "restore") && q) {
    s = social.deed(w == "reset" ? Social::RESET : Social::RESTORE, q->name);
    q->xpAll = people.xpOf(q->name); q->level = people.level(q->name);
    if (q->bot) m.say(*q, w == "reset" ? "WAIT im level 1?? " + profile.name + " please give it back i didnt do anything" : "THANK YOU i will never complain again", false);
  }
  else if (w == "god" && q) q->gm ^= GMB_GOD, s = q->name + (q->gm & GMB_GOD ? " cannot be hurt" : " can be hurt");
  else if (w == "launch" && q) { if (!q->alive) s = q->name + " is down"; else q->v.y = 17, q->ground = false, s = "Up goes " + q->name; }
  else if (w == "boom" && q) { if (!q->alive) s = q->name + " is down"; else q->guardT = 0, m.boom(q->p + vec3(0, 0.5f, 0)), s = "Blew up " + q->name; }
  else if (w == "hand" && q) { if (m.kindOf(p.held().item) != IK_GUN) s = "Hold a gun first"; else { q->slot[0] = p.held(); q->cur = 0; q->reloadT = q->useT = 0; q->switchT = 0.3f; s = q->name + " has your gun"; } }
  else if (w == "team") { Player& a = q ? *q : p; if (mode != M_TDM) s = "Only in Team Deathmatch"; else if (m.phase == Match::OVER || (!q && spect)) s = "Not now"; else { a.team ^= 1; a.side ^= 1; m.spawn(a); s = (q ? q->name + " is" : std::string("You are")) + " on the other team"; } }
  else if (w == "class") { if (spect || m.phase == Match::OVER) s = "Not now"; else { klass = profile.klass = clampv((int)x, 0, 4); classScreen = false; p.picked = true; p.kit = profile.kitOf(klass); p.klass = klass; m.spawn(p); s = std::string("You are ") + CLASSES_[klass].name; } }
  else if (w == "mylevel") {   // (his dinar stay what they are)
    const int l = clampv((int)x, 1, LEVELS); const u32 xp = xpFor(l);
    profile.extraDinar += (long long)(profile.xp / 10) - (long long)(xp / 10);
    profile.xp = xpWas = xpNow = p.xpAll = xp; p.level = l; profile.save(); s = "You are level " + std::to_string(l);
  } else if (w == "dinar") profile.extraDinar += (long long)x, profile.save(), s = "Dinar added";
  else if (w == "skill") m.skill(x), s = "Bots changed";
  else if (w == "dark") s = m.dark(m.powerT <= 0) ? (m.powerT > 0 ? "Power cut" : "Power is back") : "No power to cut on this map";
  else if (w == "a:foes" || w == "a:mates") {
    if (!here) s = "You are down";
    else {
      const vec3 f = lookDir(yaw, 0), r{-f.z, 0, f.x};
      int n = 0;
      for (auto& a : m.pl) if (a.used && a.alive && a.id != me && m.foes(p, a) == (w == "a:foes") && gmPut(a, p.p + f * (3.0f + n / 6 * 1.3f) + r * ((n % 6 - 2.5f) * 1.2f), 250)) n++;
      s = "Brought " + std::to_string(n);
    }
  } else if (w == "a:heal") { for (auto& a : m.pl) if (a.used && a.alive) fill(a); s = "Everybody is full"; }
  else if (w == "a:launch") { int n = 0; for (auto& a : m.pl) if (a.used && a.alive && a.id != me && m.foes(p, a)) a.v.y = 17, a.ground = false, n++; s = "Launched " + std::to_string(n); }
  else if (w == "a:vip") { for (auto& a : m.pl) if (a.used && a.id != me) people.of(a.name).vip = x > 0, people.of(a.name).vipTill = x > 0 ? (double)std::time(nullptr) + x : 0; people.golden(); people.save(); s = x > 0 ? "Everybody here is VIP" : "Nobody else here is VIP"; }
  else if (w == "a:level") { const int l = clampv((int)x, 1, LEVELS); for (auto& a : m.pl) if (a.used && a.id != me) people.of(a.name).xp = a.xpAll = xpFor(l), a.level = l; people.save(); s = "Everybody is level " + std::to_string(l); }
  else if (w == "begin") { if (m.phase != Match::WARMUP) s = "It is on already"; else { for (auto& a : m.pl) a.picked = true; m.phaseT = 0; s = "Started"; } }
  else if (w == "clock") m.clock += x, s = "5 minutes more";
  else if (w == "score") m.score[(p.team ^ who) & 1] += (int)x, s = who ? "+5 for the enemy" : "+5 for your team";
  else if (w == "foes") { int n = 0; for (auto& a : m.pl) if (a.used && a.alive && a.id != me && m.foes(p, a)) n += kill(a); s = n ? "Killed " + std::to_string(n) : "Nobody to kill now"; }
  else if (w == "all") { int n = 0; if (m.phase != Match::OVER) for (auto& a : m.pl) if (a.used && !a.alive && a.bot) m.spawn(a), n++; s = "Respawned " + std::to_string(n); }
  else if (w == "end") m.end(), s = "Match ended";
  if (!s.empty()) logf("gm: %s: %s", w.c_str(), s.c_str());
  return s;
}

#if defined(DEV)
void Play::dev(const std::string& w, float x, float y, float z) {
  sim->wait();
  Player& p = m.pl[me];
  if (w == "front" && (size_t)x < m.war.fronts.size()) { const vec3 q = m.war.fronts[(size_t)x].at; p.p = {q.x + 4, m.world.ground(q.x + 4, q.z + 3, q.y + 1.0f, 0.2f) + 0.02f, q.z + 3}; p.v = {}; }   // to one of the points
  if (w == "tocar") {   // beside one of the cars, looking at its flank
    int k = 0;
    for (auto& c : data->meta["cars"].list()) if (k++ == (int)x) {
      const float a = c["ry"].f();
      const vec3 side{std::cos(a), 0, -std::sin(a)}, at = vec3(c["x"].f(), c["y"].f(), c["z"].f()) + side * 2.05f;
      p.p = {at.x, m.world.ground(at.x, at.z, at.y + 0.6f, 0.2f) + 0.02f, at.z}; p.v = {};
      yaw = std::atan2(side.x, side.z); pitch = -0.42f; p.yaw = yaw; p.pitch = pitch;
    }
  }
  if (w == "tp") { p.p = {x, m.world.ground(x, z, y + 0.4f, 0.2f) + 0.02f, z}; p.v = {}; }
  if (w == "die") { int k = (int)x; m.pl[me].guardT = 0; m.phase = Match::PLAY; m.hurt(m.pl[me], 200, k, m.pl[k].held().item, y > 0, normalize(m.pl[me].p - m.pl[k].p + vec3(0, 0.01f, 0)), m.pl[me].eyeAt()); }
  if (w == "gun") if (const GunDef* d = guns.of((int)x)) { Carry c; c.item = d->id; c.parts = (int)y; c.paint = (int)z; c.mag = guns.magOf(*d, c.parts); c.spare = c.full = d->mag * 5; p.slot[0] = c; p.cur = 0; p.reloadT = p.useT = 0; p.switchT = 0.05f; }   // that weapon, with that on it, in that paint
  if (w == "look") yaw = x * PI / 180, pitch = y * PI / 180, p.yaw = yaw, p.pitch = pitch;
  if (w == "goal") m.goal = (int)x;
  // one of ours falls before us (fall); one of ours is a medic and stands so far behind us (doc)
  if (w == "fall" || w == "doc") for (auto& q : m.pl) if (q.used && q.bot && q.alive && q.team == p.team && (w == "doc" || !q.kit.medic)) {
    const vec3 to = p.p + lookDir(p.yaw, 0) * (w == "fall" ? 1.3f : -std::max(2.0f, x));
    q.p = {to.x, m.world.ground(to.x, to.z, p.p.y + 0.5f, 0.2f) + 0.02f, to.z}; q.v = {}; q.guardT = 0;
    if (w == "doc") { q.kit = Match::kitFor(2, m.rng); m.give(q); if (y != 0) tailOf = q.id, tailA = p.yaw + y * PI / 180; break; }
    for (auto& f : m.pl) if (f.used && m.foes(q, f)) { m.hurt(q, 300, f.id, f.held().item, false, lookDir(p.yaw, 0), q.p + vec3(0, 1.2f, 0)); break; }
    break;
  }
  if (w == "mech") for (auto& q : m.pl) if (q.used && q.bot && q.alive && q.team == p.team) {
    const vec3 to = p.p + lookDir(p.yaw, 0) * x;
    q.p = {to.x, m.world.ground(to.x, to.z, p.p.y + 0.5f, 0.2f) + 0.02f, to.z}; q.v = {}; q.guardT = 0; q.kit = Match::kitFor(0, m.rng); m.give(q);
    if (z > 0) q.slot[0].item = guns.torch, q.kit.lay[0] = 0, q.cur = 0;   // (...with his torch out)
    if (y != 0) tailOf = q.id, tailD = 2.3f, tailA = p.yaw + y * PI / 180;
    break;
  }
  if (w == "man") for (auto& q : m.pl) if (q.used && q.bot && q.alive && q.team == p.team) {
    const vec3 to = p.p + lookDir(p.yaw, 0) * x;
    q.p = {to.x, m.world.ground(to.x, to.z, p.p.y + 0.5f, 0.2f) + 0.02f, to.z}; q.v = {}; q.guardT = 0; q.kit = Match::kitFor((int)z, m.rng); m.give(q);
    q.slot[0] = q.slot[2] = q.slot[ZAP_SLOT]; q.slot[1] = {}; q.cur = 2;
    if (y != 0) tailOf = q.id, tailD = 2.3f, tailA = p.yaw + y * PI / 180;
    break;
  }
  if (w == "foe") for (auto& q : m.pl) if (q.used && q.bot && q.alive && q.team != p.team) {   // one of theirs so far before us
    const vec3 to = p.p + lookDir(p.yaw, 0) * x;
    q.p = {to.x, m.world.ground(to.x, to.z, p.p.y + 0.5f, 0.2f) + 0.02f, to.z}; q.v = {}; q.guardT = 0;
    logf("foe: %s (%d)", q.name.c_str(), q.id);
    break;
  }
  // somebody so far before us with this in his hands (3 C4, 4 a flare), one of theirs (y 1); a flare of theirs, lit, so far before us
  if (w == "with") for (auto& q : m.pl) if (q.used && q.bot && q.alive && (q.team != p.team) == (z > 0)) {
    const vec3 to = p.p + lookDir(p.yaw, 0) * x + lookDir(p.yaw - PI / 2, 0) * (y < 4 ? -0.6f : 0.6f);
    q.p = {to.x, m.world.ground(to.x, to.z, p.p.y + 0.5f, 0.2f) + 0.02f, to.z}; q.v = {}; q.guardT = 0; q.yaw = p.yaw + PI * 0.8f; q.pitch = 0;
    for (auto& s : q.slot) s = {}, s.item = y < 4 ? guns.c4 : guns.insert, s.spare = s.full = 2;
    break;
  }
  if (w == "theirs") for (auto& q : m.pl) if (q.used && q.team != p.team) {
    Thrown t;
    const vec3 to = p.p + lookDir(p.yaw, 0) * x;
    t.item = guns.insert; t.by = q.id; t.p = {to.x, m.world.ground(to.x, to.z, p.p.y + 0.5f, 0.2f), to.z}; t.foot = t.p.y; t.yaw = p.yaw; t.set = t.rest = t.live = true; t.id = 900000;
    m.thrown.push_back(t);
    break;
  }
  if (w == "drain") for (auto& s : p.slot) if (s.full > 0 && m.kindOf(s.item) == IK_GUN) s.spare = s.full / 4;
  // vehicles: into the nearest of ours of a kind, into which seat (ride 2 0); one of them seen from outside, so far round it, how far off, how high (round 2 210 9: of kind 2); where they all are
  if (w == "ride") {
    int best = -1;
    for (auto& c : m.craft) if (c.live() && c.kind == (int)x && (c.team == p.team || c.team < 0) && (best < 0 || dist(c.p, p.p) < dist(m.craft[(size_t)best].p, p.p)) && (c.who[(size_t)y] == 255 || m.pl[c.who[(size_t)y]].bot)) best = c.id;
    if (best >= 0) { if (p.ride != 255) m.craftOut(p); p.rideT = 0; logf("ride: %d %s", best, m.board(p, best, (int)y) ? "in" : "no"); }
  }
  if (w == "round") { devRound = -1; float far_ = 1e9f; for (auto& c : m.craft) if (c.live() && c.kind == (int)x) { const float d = dist(c.p, p.p); if (d < far_) far_ = d, devRound = c.id; } devRA = y * PI / 180; devRD = z; }
  if (w == "crafts") for (auto& c : m.craft) logf("craft %d: %s of side %d, state %d, at %.1f %.1f %.1f yaw %.0f, crew %d", c.id, craftName(c.kind), c.team, c.state, c.p.x, c.p.y, c.p.z, c.yaw() * 57.3f, c.crew());
  if (w == "wreck") for (auto& c : m.craft) if (c.live() && c.kind == (int)x && dist(c.p, p.p) < 60) { m.craftHurt(c.id, y > 0 ? c.hpNow * y : 9999, NOONE, 0, c.p); break; }
  if (w == "crewed") for (auto& c : m.craft) if (c.live() && c.kind == (int)x && c.team == p.team) { int s_ = 0; for (auto& q : m.pl) if (q.used && q.bot && q.alive && q.team == p.team && q.ride == 255 && s_ < c.d().seats) { if (c.who[s_] == 255) m.board(q, c.id, s_); s_++; } break; }
  if (w == "safe") devSafe = x > 0;
  if (w == "own") { if ((size_t)x < m.war.fronts.size()) { Front& f = m.war.fronts[(size_t)x]; f.owner = (int)y; f.hold = y < 0 ? 0 : y > 0 ? 1.0f : -1.0f; f.since = 30; } }   // one of the places the war is for: whose
  if (w == "pack") { p.slot[5] = {}; p.slot[5].item = x < 1 ? guns.claymore : x < 2 ? guns.betty : x < 3 ? guns.pipe : x < 4 ? guns.c4 : guns.insert; p.slot[5].spare = p.slot[5].full = x < 4 ? 2 : 1; if (x > 3) p.kit.klass = 3; }   // a charge into the sixth slot
  if (w == "bomb" && x > 2.5f) {   // 3: one of our side with it in his hands, two metres before us
    m.phase = Match::PLAY; m.phaseT = 0; m.clock = 170; m.attackers = p.team; m.bomb = {};
    for (auto& q : m.pl) q.bomb = false;
    for (auto& q : m.pl) if (q.used && q.bot && q.team == p.team) { q.p = p.p + lookDir(p.yaw, 0) * 2; q.p.y = m.world.ground(q.p.x, q.p.z, p.p.y + 0.4f, 0.2f) + 0.02f; q.v = {}; q.bomb = true; m.bomb.by = q.id; break; }
  } else if (w == "bomb") {   // 0: into our hands; 1: armed, before us; 2: armed further off, for the others to undo
    m.phase = Match::PLAY; m.phaseT = 0; m.clock = 170;
    if (x < 1) { for (auto& q : m.pl) q.bomb = false; m.attackers = p.team; p.bomb = true; m.bomb = {}; m.bomb.by = me; }
    else { for (auto& q : m.pl) q.bomb = false; m.attackers = p.team ^ (x < 2 ? 1 : 0); m.bomb.s = Match::Bomb::ARMED; m.bomb.site = 0; m.bomb.t = 40; m.bomb.yaw = p.yaw; m.bomb.p = p.p + lookDir(p.yaw, 0) * (x < 2 ? 0.6f : 1.8f); m.bomb.p.y = m.world.ground(m.bomb.p.x, m.bomb.p.z, p.p.y + 0.2f, 0.1f); m.bomb.by = me; }
  }
  if (w == "strike") stage.storm.strikeAt(stage.clock + 0.02, x, y * PI / 180);   // lightning: so far off, that way
  if (w == "pal") devPal |= 1u << ((int)x & 31);   // somebody is to be a friend
  if (w == "tail") { tailOf = (int)x; tailD = y > 0 ? y : 3; tailA = z * PI / 180; }
  if (w == "cam") { devCam.eye = {x, y, z}; devCam.rot = lookQuat(p.yaw, p.pitch); devCam.fov = 58 * PI / 180; }   // from there, the way one looks (look yaw pitch, before it)
  if (w == "lens") devCam.fov = x * PI / 180;                     // how wide (0: our own eyes again)
  if (w == "skip") m.time += x;                                     // the match's clock so many seconds on
  if (w == "run") { std::vector<Ev> gone; for (int i = 0; i < (int)(x / TICK); i++) { m.step(); m.take(gone); m.world.events.clear(); } }   // so many seconds go by unseen
  if (w == "hot") {   // behind whoever is in the thick of it: so far, so much to one side (degrees), so high
    int best = -1; float bs = 0;
    for (auto& q : m.pl) if (q.used && q.alive && q.bot && (q.shotT < 3.5f || q.aiming) && q.p.y < data->groundAt(q.p.x, q.p.z) + 8) {
      const vec3 d = lookDir(q.yaw + y * PI / 180, 0), eye_ = q.p + vec3(0, z, 0) - d * x;
      if (eye_.y < data->groundAt(eye_.x, eye_.z) + 0.4f) continue;
      float s = 1;
      for (auto& o : m.pl) if (o.used && o.alive && o.id != q.id) { const vec3 t = o.p - eye_; const float l = length(t); if (l < 60 && l > 2 && dot(t / l, lookDir(q.yaw, 0)) > 0.82f) s += (l < 25 ? 2.0f : 1.0f) * (o.shotT < 1 ? 1.5f : 1); }
      if (s > bs) bs = s, best = q.id;
    }
    logf("hot: %d, %.1f", best, bs);
    if (best >= 0) { const Player& q = m.pl[best]; devCam.eye = q.p + vec3(0, z, 0) - lookDir(q.yaw + y * PI / 180, 0) * x; devCam.rot = lookQuat(q.yaw, std::min(q.pitch, 0.0f) * 0.5f - 0.04f); if (devCam.fov <= 0) devCam.fov = 58 * PI / 180; }
  }
  if (w == "who") for (size_t f = 0; f < m.war.fronts.size(); f++) for (auto& q : m.pl) if (q.used && q.alive && dist(q.p, m.war.fronts[f].at) < x) logf("who: %s %d side %d at %.1f %.1f %.1f yaw %.0f speed %.1f fired %.1f ago", m.war.fronts[f].name.c_str(), q.id, q.team, q.p.x, q.p.y, q.p.z, q.yaw * 180 / PI, length(q.v), q.shotT);
  if (w == "come") { int k = (int)x; if (k < (int)m.pl.size()) { m.pl[k].p = {y, m.world.ground(y, z, m.level() + 1, 0.2f) + 0.02f, z}; m.pl[k].v = {}; m.pl[k].guardT = 0; } }   // somebody else, to a place
  if (w == "nade") { Thrown t; t.item = guns.grenade; t.by = me; t.p = {x, y, z}; t.v = {0, -1, 0}; t.fuse = 0.1f; t.live = true; t.id = 90000 + (u32)(now() * 1000) % 9999; m.thrown.push_back(t); }
  if (w == "hit") { int k = (int)x; if (k < (int)m.pl.size()) m.hurt(m.pl[k], y, me, p.held().item, z > 0, lookDir(yaw, 0), m.pl[k].p + vec3(0, 1.5f, 0)); if (k < (int)m.pl.size()) logf("hit: %d has %.0f health, %.0f armor", k, m.pl[k].hp, m.pl[k].armor); }
}
#endif

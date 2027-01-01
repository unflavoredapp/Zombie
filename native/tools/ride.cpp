// Every vehicle driven and flown about with nobody looking: how fast it goes, how it turns, whether it stays on its feet; and whether those who are no players get
// anywhere with theirs.
//   ride <cooked dir> <map> <kind 0..5 | bots <seconds> <how many> | arms>      (arms: what C4, a rocket, a claymore and the torch do to each of them)
#define private public
#include "../src/match/match.h"
#undef private
#include "../src/match/bots.h"
#include "../src/base/log.h"
#include <cstring>
#include <map>

static Match M;
int main(int argc, char** argv) {
  if (argc < 4) return 1;
  std::string dir = argv[1], id = argv[2];
  Bytes a, b, c, w;
  readFile((dir + "/arms.bin").c_str(), a); readFile((dir + "/models.bin").c_str(), b); readFile((dir + "/" + id + ".map").c_str(), c);
  u32 n;
  std::memcpy(&n, &a[4], 4);
  guns.load(Json::parse(std::string_view((const char*)&a[8], n)));
  std::vector<Model> models;
  loadModels(Reader(b.data(), b.size()), models);
  static MapData m;
  if (!m.load(Reader(c.data(), c.size()))) return 2;
  if (readFile((dir + "/words.json").c_str(), w)) M.chat.load(Json::parse(std::string_view((const char*)w.data(), w.size())), id);
  MatchDef d;
  d.mode = M_WAR; d.map = &m; d.models = &models; d.seed = 3; d.skill = 0.55f;
  const bool bots = !strcmp(argv[3], "bots");
  const int many = bots ? argc > 5 ? atoi(argv[5]) : 60 : 2;
  d.players = many;
  M.start(d);
  std::vector<Ev> ev;
  if (!strcmp(argv[3], "arms")) {
    const int me = M.add("me", 0, false)->id;
    for (int s = 0; s < 200 || (M.phase == Match::WARMUP && s < 9000); s++) M.step();
    for (int kind = 0; kind < CRAFT_KINDS; kind++) for (int how = 0; how < 5; how++) {
      int k = -1;
      for (auto& c : M.craft) if (c.kind == kind && c.team == (how == 4 ? 0 : 1) && c.live()) { k = c.id; break; }
      if (k < 0) { std::printf("%-10s none left\n", craftName((CraftKind)kind)); continue; }
      Craft& c = M.craft[(size_t)k];
      Player& p = M.pl[me];
      if (!p.alive) M.spawn(p);
      c.hpNow = c.d().hp * (how == 4 ? 0.5f : 1); c.hp = c.hpNow / c.d().hp;
      const vec3 back = rotate(c.q, vec3(0, 0, 1));
      const float off = how < 2 ? 3.4f : how == 4 ? 1.1f : how == 3 ? 1.3f : 24.0f;
      p.p = c.p + back * (c.d().rear + off); p.p.y = M.world.ground(p.p.x, p.p.z, c.p.y + 2, 0.2f) + 0.02f; p.v = {}; p.ride = 255;
      const vec3 to = c.p - p.eyeAt();
      p.yaw = std::atan2(-to.x, -to.z); p.pitch = std::atan2(to.y, std::hypot(to.x, to.z)); p.cmd.yaw = p.yaw; p.cmd.pitch = p.pitch;
      const float was = c.hpNow;
      std::string t;
      if (how < 2) {
        // (one satchel; two)
        p.cur = 4; p.slot[4] = {}; p.slot[4].item = guns.c4; p.slot[4].spare = 3;
        for (int n = 0; n <= how; n++) { M.hurl(p); for (int s = 0; s < 40; s++) M.step(); }
        int on = 0;
        for (auto& q : M.thrown) if (q.live && q.item == guns.c4) on += q.on == k;
        M.blowC4(p);
        for (int s = 0; s < 40; s++) M.step();
        t = (how ? "two C4, " : "one C4, ") + std::to_string(on) + " on it";
      } else if (how == 2) { M.blast(c.p + back * (c.d().rear - 0.1f), 5.5f, 190, p.id, guns.rpg, 1); t = "a rocket into its back"; }
      else if (how == 3) { M.blast(c.p + back * (c.d().rear + 0.5f) - vec3(0, c.d().com.y - 0.1f, 0), 6.0f, 200, p.id, guns.claymore, 0); t = "a claymore behind it"; }
      else { p.torch = true; for (int s = 0; s < 120; s++) { p.torch = true; M.weld(p); } t = "two seconds of the torch"; }
      std::printf("%-10s %-26s %5.0f -> %5.0f of %.0f%s\n", craftName((CraftKind)kind), t.c_str(), was, c.hpNow, c.d().hp, c.live() ? "" : "   (gone)");
      for (int s = 0; s < 30; s++) M.step();
    }
    return 0;
  }
  if (bots) {
    for (int k = 0; k < many; k++) M.add("b" + std::to_string(k * 31 + 7), k & 1, true);
    const float secs = argc > 4 ? (float)atof(argv[4]) : 60;
    std::map<std::string, int> what, by;
    struct Trip { float went = 0, still = 0, top = 0, high = 0; vec3 last; int crews = 0; };
    std::vector<Trip> T(M.craft.size());
    for (size_t i = 0; i < T.size(); i++) T[i].last = M.craft[i].p;
    double t0 = now(), worst = 0;
    int blown = 0, boards = 0;
    for (int s = 0; s < (int)(secs * 60) && M.phase != Match::OVER; s++) {
      double t = now();
      M.step();
      worst = std::max(worst, now() - t);
      if (getenv("SLOW") && now() - t > 0.004) std::printf("  slow %.2f ms at %.1f s: changed pieces %zu bodies %d, nav mends\n", (now() - t) * 1000, M.time, M.world.pieces.size(), M.world.falling());
      M.take(ev);
      M.world.events.clear();
      for (auto& e : ev) {
        if (e.k == Ev::CRAFT && e.n == 2) { blown++; what[std::string("lost ") + craftName(M.craft[(size_t)e.item].kind) + (e.by == NOONE ? " by itself" : " to them")]++; if (getenv("TELL")) std::printf("  %4.0f s: %s %d of side %d gone at %.0f %.1f %.0f, v %.1f, by %d with %d\n", M.time, craftName(M.craft[(size_t)e.item].kind), e.item, M.craft[(size_t)e.item].team, e.at.x, e.at.y, e.at.z, length(e.to), e.by, M.craft[(size_t)e.item].lastItem); }
        if (e.k == Ev::BOARD && e.n) boards++;
        if (getenv("BUMPS") && e.k == Ev::GRIND && !e.n && e.item >= 0) { const Craft& q = M.craft[(size_t)e.item]; std::printf("   %.1f s: %s %d side %d into something at %.1f %.1f %.1f, how hard %.1f, hp %.2f, rider %.0f, at %.1f %.1f yaw %.0f v %.1f\n", M.time, craftName(q.kind), q.id, q.team, e.at.x, e.at.y, e.at.z, e.a / 0.3f, q.hp, q.who[0] == 255 ? 0.0f : M.pl[q.who[0]].hp, q.p.x, q.p.z, q.yaw() * 180 / PI, length(q.v)); }
        if (getenv("BUMPS") && e.k == Ev::DEAD && e.item == CI_RAM) std::printf("   %.1f s: %s is run over or crashed, by %d\n", M.time, M.pl[(size_t)e.who].name.c_str(), e.by);
        if (e.k == Ev::DEAD) { const GunDef* g = guns.of(e.item); by[g ? g->name : guns.made(e.item) ? guns.made(e.item) : "?"]++; }
      }
      for (size_t i = 0; i < T.size(); i++) if (auto& q = M.craft[i]; q.live()) {
        const float v = length(q.v);
        T[i].top = std::max(T[i].top, v); T[i].high = std::max(T[i].high, q.foot().y - m.groundAt(q.p.x, q.p.z));
        if (dist(q.p, T[i].last) < 5) T[i].went += dist(q.p, T[i].last);
        T[i].last = q.p;
        if (q.who[0] != 255 && v < 0.5f) T[i].still += TICK;
      } else T[i].last = q.p;
      if (getenv("STUCK") && s % 120 == 0) for (auto& q : M.craft) if (q.live() && q.who[0] != 255 && !q.d().air()) {
        static std::map<int, std::pair<vec3, int>> at; auto& w_ = at[q.id];
        if (dist(w_.first, q.p) > 1.2f) { w_ = {q.p, 0}; continue; }
        BotMind* b = nullptr; for (auto& b_ : M.minds) if (b_->who == q.who[0]) b = b_.get();
        const Cmd& c_ = M.pl[q.who[0]].cmd;
        if (!b || c_.b & BT_JUMP || ++w_.second < 3) continue;
        const vec3 l = rotate(conj(q.q), b->drive.to - q.p);
        std::printf("    %4.0f stuck %s %d at %.1f %.1f %.1f (ground %.1f) yaw %.0f, to %.1f %.1f %.1f (%.1f ahead %.1f left), go %.2f turn %.2f back %.1f goal %d far %.0f\n", M.time, craftName(q.kind), q.id, q.p.x, q.foot().y, q.p.z, m.groundAt(q.p.x, q.p.z), q.yaw() * 180 / PI, b->drive.to.x, b->drive.to.y, b->drive.to.z, -l.z, -l.x, c_.go, c_.turn, b->drive.backT - M.time, b->drive.goal, M.roads.far(b->drive.goal, q.p));
        for (int i = 0; i < q.d().hull; i++) { vec3 a = q.at({q.d().post[i].x, 0, q.d().post[i].y}) + vec3(0, q.d().climb - 0.45f, 0), e = a; u32 what = NOBODY; if (M.world.push(e, q.d().post[i].z + 0.05f, q.d().high - q.d().climb + 0.45f, &what)) { const Piece& P = M.world.pieces[what]; std::printf("        post %d against piece %u %s flags %x mass %.0f y %.1f..%.1f, out %.2f %.2f\n", i, what, stuffDef(P.stuff).name, P.flags, P.mass, P.box.lo.y, P.box.hi.y, e.x - a.x, e.z - a.z); } }
      }
      if (getenv("TRACK")) for (auto& q : M.craft) {      // the last few seconds of whatever goes down by itself
        static std::map<int, std::vector<std::string>> t_;
        auto& v_ = t_[q.id];
        if (q.live() && s % 20 == 0) {
          char b_[300]; BotMind* mi = nullptr; for (auto& w_ : M.minds) if (w_->who == q.who[0]) mi = w_.get();
          std::snprintf(b_, 300, "%.1f at %.1f %.1f %.1f yaw %.0f v %.1f on %d hp %.2f to %.0f %.1f %.0f go %.2f turn %.2f back %.1f turns %d away %d goal %d", M.time, q.p.x, q.foot().y, q.p.z, q.yaw() * 180 / PI, dot(q.v, q.fwd()), q.on, q.hp, mi ? mi->drive.to.x : 0, mi ? mi->drive.to.y : 0, mi ? mi->drive.to.z : 0, q.go, q.turn, mi ? mi->drive.backT - M.time : 0, mi ? mi->drive.turns : 0, mi ? mi->drive.away : 0, mi ? mi->drive.goal : -1);
          v_.push_back(b_); if (v_.size() > 36) v_.erase(v_.begin());
        }
        for (auto& e : ev) if (e.k == Ev::CRAFT && e.n == 2 && e.item == q.id && !q.d().air() && q.foot().y < 5) { std::printf("%s %d:\n", craftName(q.kind), q.id); for (auto& l_ : v_) std::printf("   %s\n", l_.c_str()); v_.clear(); }
      }
      if (getenv("TELL") && s % 600 == 0) for (auto& q : M.craft) if (q.live() && q.crew()) std::printf("  %4.0f s: %s %d side %d at %.0f %.1f %.0f (%.1f over it) v %.1f hp %.2f crew %d, goal %d\n", M.time, craftName(q.kind), q.id, q.team, q.p.x, q.p.y, q.p.z, q.foot().y - m.groundAt(q.p.x, q.p.z), length(q.v), q.hp, q.crew(), q.who[0] == 255 ? -9 : [&] { for (auto& b_ : M.minds) if (b_->who == q.who[0]) return b_->drive.goal; return -2; }());
    }
    std::printf("%.0f s in %.1f s, worst step %.2f ms; %d got in somewhere, %d blown up; tickets %d:%d\n", M.time, now() - t0, worst * 1000, boards, blown, M.score[0], M.score[1]);
    for (size_t i = 0; i < T.size(); i++) std::printf("  %-10s side %d went %5.0f m, top %4.1f m/s, high %5.1f, stood %3.0f s with somebody at the wheel\n", craftName(M.craft[i].kind), M.pads[i].team, T[i].went, T[i].top, T[i].high, T[i].still);
    for (auto& [k, v] : what) std::printf("  %s: %d\n", k.c_str(), v);
    for (auto& [k, v] : by) std::printf("  %s %d,", k.c_str(), v);
    std::printf("\n");
    return 0;
  }
  Player* p = M.add("me", 0, false); Player* q = M.add("him", 1, false);
  p->picked = q->picked = true; p->ready = q->ready = true;
  (void)q;
  for (int s = 0; s < 60 * 12; s++) M.step(), M.take(ev);
  const int kind = atoi(argv[3]);
  int k = -1;
  for (auto& o : M.craft) if (o.kind == kind && o.team == 0 && k < 0) k = o.id;
  if (k < 0) { std::printf("none\n"); return 0; }
  Craft& o = M.craft[(size_t)k];
  std::printf("%s stands at %.2f %.2f %.2f, up %.3f, on %d, v %.3f, alive %d\n", craftName(o.kind), o.p.x, o.p.y, o.p.z, o.up().y, o.on, length(o.v), p->alive);
  if (!p->alive) { M.spawn(*p); }
  if (argc > 5) { const float x = (float)atof(argv[4]), z = (float)atof(argv[5]); o.p = {x, m.groundAt(x, z) + o.d().com.y + 0.1f, z}; if (argc > 6) o.q = axisAngle({0, 1, 0}, (float)atof(argv[6]) * PI / 180); o.asleep = false; }
  p->p = o.p; p->rideT = 0;
  std::printf("board: %d\n", M.board(*p, k, 0));
  struct Do { float t; u32 b; float yaw, pitch; const char* what; };
  std::vector<Do> l;
  const float Y = o.yaw();
  if (kind == CK_JEEP || kind == CK_TANK || kind == CK_BIKE) l = {{0, 0, 0, 0, "waits"}, {1, BT_FWD, 0, 0, "forward"}, {9, BT_JUMP, 0, 0, "brakes"}, {12, BT_FWD | BT_LEFT, 0, 0, "round to the left"}, {20, 0, 0, 0, "rolls out"}, {23, BT_BACK, 0, 0, "backwards"}, {27, BT_JUMP, 0, 0, "stands"}, {30, 0, 0, 0, ""}};
  else if (kind == CK_JET) l = {{0, 0, 0, 0, "waits"}, {2, BT_JUMP, 0, 0, "up"}, {6, BT_FWD, 0, 0, "forward"}, {12, BT_FWD, 0, 0.35f, "climbs"}, {15, BT_FWD, 1.6f, 0, "round to the left"}, {21, BT_FWD, 1.6f, 0, "straight on"}, {24, BT_BACK, 1.6f, 0, "slower"}, {32, 0, 1.6f, 0, "hangs"}, {36, 0, 1.6f, 0, ""}};
  else l = {{0, 0, 0, 0, "waits"}, {3, BT_JUMP, 0, 0, "up"}, {7, BT_FWD, 0, 0, "forward"}, {15, 0, 0, 0, "lets go"}, {19, 0, 1.5f, 0, "nose round to the left"}, {22, 0, 1.5f, -0.4f, "looks down"}, {25, BT_RIGHT, 1.5f, 0, "to its right"}, {28, BT_CROUCH, 1.5f, 0, "down"}, {38, 0, 1.5f, 0, ""}};
  size_t at = 0;
  for (int s = 0; s < (int)(l.back().t * 60); s++) {
    while (at + 1 < l.size() && s * TICK >= l[at + 1].t) at++;
    const Do& D = l[at];
    if (std::fabs(s * TICK - D.t) < TICK * 0.6f) std::printf("--- %s\n", D.what);
    p->cmd = Cmd(); p->cmd.b = D.b; p->cmd.yaw = Y + D.yaw; p->cmd.pitch = D.pitch;
    M.step(); M.take(ev); M.world.events.clear();
    for (auto& e : ev) if (e.k == Ev::GRIND || e.k == Ev::CRAFT || e.k == Ev::BOARD) std::printf("    %5.2f %s n %d a %.2f at %.1f %.1f %.1f\n", s * TICK, e.k == Ev::GRIND ? "grind" : e.k == Ev::BOARD ? "board" : "craft", e.n, e.a, e.at.x, e.at.y, e.at.z);
    if (s % (getenv("EACH") ? atoi(getenv("EACH")) : 60) == 0) { const vec3 f = o.fwd(); std::printf("  %5.2f at %7.2f %6.2f %7.2f (%.2f over) v %5.2f fwd %5.2f up %5.2f yaw %6.1f pitch %5.1f roll %5.1f w %.2f on %d hp %.2f rotor %.2f steer %.2f rpm %.2f\n", s * TICK, o.p.x, o.p.y, o.p.z, o.foot().y - m.groundAt(o.p.x, o.p.z), length(o.v), dot(o.v, f), o.v.y, (o.yaw() - Y) * 180 / PI, std::asin(clampv(f.y, -1.0f, 1.0f)) * 180 / PI, std::asin(clampv(o.right().y, -1.0f, 1.0f)) * 180 / PI, length(o.w), o.on, o.hp, o.rotor, o.steer, o.rpm); }
    if (!o.live()) { std::printf("gone\n"); break; }
  }
  return 0;
}

// A match between bots with nobody looking, as fast as it goes: do they find each other, does anybody stand about, what does a step cost.
//   duel <cooked dir> <map> <mode 0..> <seconds> [bots] [skill]
#define private public
#include "../src/match/match.h"
#undef private
#include "../src/match/bots.h"
#include "../src/base/log.h"
#include "../src/engine/meshes.h"
#include <map>
#include <array>
#include <cstring>
// (the cars' parts, out of the file with their pictures)
static void loadCars(const std::string& file) {
  static Bytes f; if (!readFile(file.c_str(), f)) return;
  Reader r(f.data(), f.size()); r.take(4); static MeshBank bank; bank.load(r);
  u32 n = r.get<u32>();
  for (u32 q = 0; q < n && !r.bad; q++) { CarKind k; k.name = r.str(); r.get<vec3>(); r.get<vec3>(); u32 l = r.get<u32>(); for (u32 i = 0; i < l; i++) r.get<i32>(); u32 c = r.get<u32>(); for (u32 i = 0; i < c && !r.bad; i++) { CarPart p; p.name = r.str(); p.box.lo = r.get<vec3>(); p.box.hi = r.get<vec3>(); p.mass = r.get<float>(); p.mesh = r.get<i32>(); k.parts.push_back(p); } carKinds.push_back(k); }
}
int main(int argc, char** argv) {
  if (argc < 5) return 1;
  std::string dir = argv[1], id = argv[2];
  Bytes a, b, c;
  readFile((dir + "/arms.bin").c_str(), a); readFile((dir + "/models.bin").c_str(), b); readFile((dir + "/" + id + ".map").c_str(), c);
  u32 n;
  std::memcpy(&n, &a[4], 4);
  guns.load(Json::parse(std::string_view((const char*)&a[8], n)));
  std::vector<Model> models;
  loadModels(Reader(b.data(), b.size()), models);
  loadCars(dir + "/rides.bin");
  static MapData m;
  if (!m.load(Reader(c.data(), c.size()))) return 2;
  static Match M;
  Bytes words;
  if (readFile((dir + "/words.json").c_str(), words)) M.chat.load(Json::parse(std::string_view((const char*)words.data(), words.size())), id);
  int talk = getenv("TALK") ? atoi(getenv("TALK")) : 0;
  MatchDef d;
  d.mode = (Mode)atoi(argv[3]); d.map = &m; d.models = &models; d.seed = getenv("SEED") ? atoi(getenv("SEED")) : 3; d.skill = argc > 6 ? (float)atof(argv[6]) : 0.55f;
  int bots = argc > 5 ? atoi(argv[5]) : 16;
  d.players = bots;
  M.start(d);
  for (int k = 0; k < bots; k++) M.add("b" + std::to_string(k * 31 + d.seed * 977), d.mode == M_FFA ? 0 : k & 1, true);
  float secs = (float)atof(argv[4]);
  double worst = 0, t0 = now();
  std::vector<double> cost;
  std::map<int, int> count;
  std::vector<Ev> ev;
  std::vector<vec3> was(bots);
  std::vector<float> idle(bots), moved(bots);
  int healed = 0; float lastT = 0, lastN = 0, lastBegan = -1;
  int taken = 0, armed = 0, begun = 0, cut = 0, steps = (int)(secs * 60), hits = 0, shots = 0, stuck = 0;
  std::map<std::string, int> by;
  std::map<int, int> laid;   // (thrown; and of C4: stuck somewhere, set off)
  std::map<std::string, std::array<float, 2>> far_;
  std::map<std::array<int, 3>, int> stuckAt;
  std::vector<float> lives;
  for (int s = 0; s < steps && M.phase != Match::OVER; s++) {
    double t = now();
    M.step();
    t = now() - t;
    cost.push_back(t);
    worst = std::max(worst, t);
    M.take(ev);
    if (d.mode == M_BOMB) {
      int up_[2] = {0, 0};
      for (auto& p : M.pl) up_[p.team] += p.alive;
      bool one = M.phase == Match::PLAY && M.bomb.s != Match::Bomb::ARMED && (up_[0] == 1 || up_[1] == 1);
      if (one && lastBegan < 0) lastBegan = (float)M.time;
      if (!one && lastBegan >= 0) lastT += (float)M.time - lastBegan, lastN++, lastBegan = -1;
    }
    for (auto& e : ev) {
      count[e.k]++;
      if (e.k == Ev::SAY && talk-- > 0) std::printf("  %5.0f %s%s: %s\n", M.time, M.pl[e.who].name.c_str(), e.n ? " (team)" : "", e.text.c_str());
      if (e.k == Ev::FRONT) { taken++; if (getenv("FRONT")) std::printf("  %4.0f s %s %s  (%d:%d)\n", M.time, M.war.fronts[e.item].letter.c_str(), e.n < 0 ? "nobody's" : e.n ? "to 1" : "to 0", M.score[0], M.score[1]); }
      if (e.k == Ev::SHOT) shots++;
      if (e.k == Ev::THROW && e.n == 2) laid[e.item]++;
      if (e.k == Ev::CHARGE && e.item == guns.c4 && (e.n == 4 || e.n == 0)) laid[-1 - e.n]++;
      if (e.k == Ev::HEAL && !e.n) healed++;
      if (e.k == Ev::MARK) hits++;
      if (e.k == Ev::DEAD) { const GunDef* g = guns.of(e.item); by[g ? g->name : guns.made(e.item) ? std::string(guns.made(e.item)) : e.dir.y < -0.99f ? "(rubble)" : e.by == NOONE ? "(nobody)" : "(car or the like)"]++; lives.push_back(M.pl[e.who].aliveT); if (g && e.by != NOONE) { auto& w = far_[g->name]; const float l = dist(M.pl[e.by].p, M.pl[e.who].p); w[0] += l; w[1] = std::max(w[1], l); } }
      if (e.k == Ev::ROUND) std::printf("  round %d at %.0f s, %d:%d\n", e.n, M.time, M.rounds[0], M.rounds[1]);
      auto up = [&](int side) { int n = 0; for (auto& p : M.pl) n += p.used && p.alive && p.team == side; return n; };
      if (e.k == Ev::ARMED && e.n) std::printf("  armed at %.0f, %d against %d\n", M.time, up(M.attackers), up(M.attackers ^ 1)), armed++;
      if (e.k == Ev::CUT && !e.n) std::printf("  begins to undo it at %.0f, %.0f s left, %d against %d\n", M.time, M.bomb.t, up(M.attackers), up(M.attackers ^ 1)), begun++;
      if (e.k == Ev::CUT && e.n) std::printf("  cut at %.0f\n", M.time), cut++;
    }
    if (getenv("STUCK") && s % 120 == 0) for (int k = 0; k < bots; k++) {
      auto& p = M.pl[k]; auto& b = *M.minds[k];
      static std::map<int, vec3> wasAt; static std::map<int, int> same;
      if (!p.alive || dist(p.p, wasAt[k]) > 0.5f || b.holding) { wasAt[k] = p.p; same[k] = 0; continue; }
      if (++same[k] < 4) continue;
      stuckAt[{(int)std::lround(p.p.x), (int)std::lround(p.p.y), (int)std::lround(p.p.z)}]++;
      if (!strcmp(getenv("STUCK"), "0")) continue;
      std::printf("    stuck %s at %.2f %.2f %.2f, %.0f s, goal %d way %zu at %zu", p.name.c_str(), p.p.x, p.p.y, p.p.z, M.time, b.hasGoal, b.way.size(), b.at);
      for (size_t i = b.at; i < std::min(b.way.size(), b.at + 3); i++) std::printf(" > %.2f %.2f %.2f (%d)", b.way[i].p.x, b.way[i].p.y, b.way[i].p.z, b.way[i].how);
      std::printf(" b %x st %d ground %d v %.2f node %d of %d\n", p.cmd.b, p.st, p.ground, length(p.v), M.nav.nodeAt(p.p), M.nav.reachable(M.nav.nodeAt(p.p)));
      if (b.at < b.way.size()) {
        std::printf("      going there:");
        for (int i = 0; i <= 8; i++) { vec3 q = mix(p.p, b.way[b.at].p, i / 8.0f); float g = M.world.ground(q.x, q.z, p.p.y, 0.245f); std::printf(" %.2f,%.2f:%s%s g%.2f", q.x, q.z, M.world.fits({q.x, p.p.y, q.z}, 0.35f, 1.2f) ? "low" : "-", M.world.fits({q.x, p.p.y, q.z}, 0.35f, 1.8f) ? "+" : "", g); }
        std::printf(" stamina %.0f was %x\n", p.stamina, p.was);
      }
      if (b.target != NOONE && b.foes[b.target].now) { auto& e = M.pl[b.target]; auto& h = p.held(); std::printf("      at %s %.1f m off (%.1f %.1f %.1f), %s %d/%d, reload %.1f react %.2f, turned %.2f %.2f, clear %d, burst %.2f rest %.2f, use %.1f switch %.1f\n", e.name.c_str(), dist(p.p, e.p), e.p.x, e.p.y, e.p.z, guns.of(h.item) ? guns.of(h.item)->name.c_str() : "?", h.mag, h.spare, p.reloadT, b.reactT, std::remainder(b.yaw - b.wantYaw, TAU), b.pitch - b.wantPitch, M.world.clear(p.eyeAt(), e.eyeAt()), b.burst, b.rest, p.useT, p.switchT); }
    }
    if (getenv("BOMB") && s % 600 == 0 && d.mode == M_BOMB && M.phase == Match::PLAY && M.clock < 110) {
      static const char* S[] = {"lies", "carried", "armed", "undone", "gone"};
      std::printf("    %.0f s left: %s", M.clock, S[std::min(4, (int)M.bomb.s)]);
      if (M.bomb.s == Match::Bomb::LIES) std::printf(" at %.1f %.1f %.1f", M.bomb.p.x, M.bomb.p.y, M.bomb.p.z);
      for (auto& p : M.pl) if (p.used && p.alive && p.team == M.attackers) std::printf(" | %s%s %.0f %.1f %.0f", p.name.c_str(), p.bomb ? "*" : "", p.p.x, p.p.y, p.p.z);
      std::printf("\n");
    }
    if (s % 60 == 0) for (int k = 0; k < bots; k++) { auto& p = M.pl[k]; if (!p.alive) continue; float g = dist(p.p, was[k]); moved[k] += g; if (g < 0.3f) idle[k]++; was[k] = p.p; if (!M.world.fits(p.p, 0.2f, 0.5f) || p.p.y < (m.country() ? m.groundAt(p.p.x, p.p.z) - 1 : M.level() - 1.5f)) stuck++; }
  }
  if (d.mode == M_WAR) { std::printf("war: tickets %d, places changed hands %d times; at the end", M.war.tickets, taken); for (auto& f : M.war.fronts) std::printf(" %s:%d", f.letter.c_str(), f.owner); std::printf("\n"); }
  std::sort(cost.begin(), cost.end());
  double sum = 0;
  for (double x : cost) sum += x;
  std::printf("%.0f s of it in %.1f s: a step %.2f ms, 99%% under %.2f, worst %.2f\n", M.time, now() - t0, sum / cost.size() * 1000, cost[cost.size() * 99 / 100] * 1000, worst * 1000);
  std::printf("score %d:%d, winner %d, phase %d, shots %d, struck %d (%.0f%%), inside something %d\n", M.score[0], M.score[1], M.winner, M.phase, shots, hits, 100.0 * hits / std::max(1, shots), stuck);
  std::printf("C4: thrown %d, stuck %d, levers squeezed %d\n", laid[guns.c4], laid[-1], laid[-5]);
  std::printf("healed %d, places %zu\n", healed, M.places.size());
  if (lastN > 0) std::printf("one left: %.0f times, over after %.0f s\n", lastN, lastT / lastN);
  if (d.mode == M_BOMB) std::printf("armed %d, undoing begun %d, cut %d, rounds %d:%d\n", armed, begun, cut, M.rounds[0], M.rounds[1]);
  for (auto& [k, v] : by) std::printf("  %s %d (%.0f m, at most %.0f)", k.c_str(), v, far_[k][0] / v, far_[k][1]);
  std::printf("\n");
  for (auto& [k, v] : stuckAt) if (v > 1) std::printf("  STUCK %d s about %d %d %d\n", v * 2, k[0], k[1], k[2]);
  std::sort(lives.begin(), lives.end());
  if (!lives.empty()) std::printf("a life: half under %.0f s, longest %.0f\n", lives[lives.size() / 2], lives.back());
  for (int k = 0; k < std::min(bots, 16); k++) { auto& p = M.pl[k]; std::printf("  %-6s team %d kit %-14s kills %2d deaths %2d assists %2d  went %4.0f m, stood %3.0f s of %.0f\n", p.name.c_str(), p.team, guns.of(p.kit.gun) ? guns.of(p.kit.gun)->name.c_str() : "?", p.kills, p.deaths, p.assists, moved[k], idle[k], M.time); }
}

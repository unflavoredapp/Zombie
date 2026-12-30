// A match between bots with nobody looking, as fast as it goes: do they find each other, does anybody stand about, what does a step cost.
//   duel <cooked dir> <map> <mode 0..> <seconds> [bots] [skill]
#include "../src/match/match.h"
#include "../src/match/bots.h"
#include "../src/base/log.h"
#include <map>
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
  static MapData m;
  if (!m.load(Reader(c.data(), c.size()))) return 2;
  static Match M;
  Bytes words;
  if (readFile((dir + "/words.json").c_str(), words)) M.chat.load(Json::parse(std::string_view((const char*)words.data(), words.size())), id);
  int talk = getenv("TALK") ? atoi(getenv("TALK")) : 0;
  MatchDef d;
  d.mode = (Mode)atoi(argv[3]); d.map = &m; d.models = &models; d.seed = 3; d.skill = argc > 6 ? (float)atof(argv[6]) : 0.55f;
  M.start(d);
  int bots = argc > 5 ? atoi(argv[5]) : 16;
  for (int k = 0; k < bots; k++) M.add("bot" + std::to_string(k), d.mode == M_FFA ? 0 : k & 1, true);
  float secs = (float)atof(argv[4]);
  double worst = 0, t0 = now();
  std::vector<double> cost;
  std::map<int, int> count;
  std::vector<Ev> ev;
  std::vector<vec3> was(bots);
  std::vector<float> idle(bots), moved(bots);
  int steps = (int)(secs * 60), hits = 0, shots = 0, stuck = 0;
  std::map<std::string, int> by;
  std::vector<float> lives;
  for (int s = 0; s < steps && M.phase != Match::OVER; s++) {
    double t = now();
    M.step();
    t = now() - t;
    cost.push_back(t);
    worst = std::max(worst, t);
    M.take(ev);
    for (auto& e : ev) {
      count[e.k]++;
      if (e.k == Ev::SAY && talk-- > 0) std::printf("  %5.0f %s%s: %s\n", M.time, M.pl[e.who].name.c_str(), e.n ? " (team)" : "", e.text.c_str());
      if (e.k == Ev::SHOT) shots++;
      if (e.k == Ev::MARK) hits++;
      if (e.k == Ev::DEAD) { const GunDef* g = guns.of(e.item); by[g ? g->name : "?"]++; lives.push_back(M.pl[e.who].aliveT); }
      if (e.k == Ev::ROUND) std::printf("  round %d at %.0f s, %d:%d\n", e.n, M.time, M.rounds[0], M.rounds[1]);
      if (e.k == Ev::ARMED && e.n) std::printf("  armed at %.0f\n", M.time);
      if (e.k == Ev::CUT && e.n) std::printf("  cut at %.0f\n", M.time);
    }
    if (s % 60 == 0) for (int k = 0; k < bots; k++) { auto& p = M.pl[k]; if (!p.alive) continue; float g = dist(p.p, was[k]); moved[k] += g; if (g < 0.3f) idle[k]++; was[k] = p.p; if (!M.world.fits(p.p, 0.2f, 0.5f) || p.p.y < M.level() - 1.5f) stuck++; }
  }
  std::sort(cost.begin(), cost.end());
  double sum = 0;
  for (double x : cost) sum += x;
  std::printf("%.0f s of it in %.1f s: a step %.2f ms, 99%% under %.2f, worst %.2f\n", M.time, now() - t0, sum / cost.size() * 1000, cost[cost.size() * 99 / 100] * 1000, worst * 1000);
  std::printf("score %d:%d, winner %d, phase %d, shots %d, struck %d (%.0f%%), inside something %d\n", M.score[0], M.score[1], M.winner, M.phase, shots, hits, 100.0 * hits / std::max(1, shots), stuck);
  for (auto& [k, v] : by) std::printf("  %s %d", k.c_str(), v);
  std::printf("\n");
  std::sort(lives.begin(), lives.end());
  if (!lives.empty()) std::printf("a life: half under %.0f s, longest %.0f\n", lives[lives.size() / 2], lives.back());
  for (int k = 0; k < bots; k++) { auto& p = M.pl[k]; std::printf("  %-6s team %d kit %-14s kills %2d deaths %2d assists %2d  went %4.0f m, stood %3.0f s of %.0f\n", p.name.c_str(), p.team, guns.of(p.kit.gun) ? guns.of(p.kit.gun)->name.c_str() : "?", p.kills, p.deaths, p.assists, moved[k], idle[k], M.time); }
}

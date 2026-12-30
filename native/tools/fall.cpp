// Tries the breaking of things without drawing it: loads a map, sets charges off, and says what fell, what is left hanging, how long it took.
//   fall <cooked dir> <map> [seed]
#include "../src/phys/phys.h"
#include "../src/base/log.h"
#include <cstdio>
#include <map>
int main(int argc, char** argv) {
  std::string dir = argv[1], id = argv[2];
  Bytes a, b;
  if (!readFile((dir + "/models.bin").c_str(), a) || !readFile((dir + "/" + id + ".map").c_str(), b)) return 1;
  std::vector<Model> models;
  loadModels(Reader(a.data(), a.size()), models);
  static MapData m;
  if (!m.load(Reader(b.data(), b.size()))) return 2;
  static PhysWorld w;
  w.build(m, models);
  std::map<std::string, int> held;
  float worst = 0;
  int far = 0;
  for (auto& p : w.pieces) { if (p.flags & P_FIXED) held["fixed"]++; if (p.flags & P_HUNG) held[std::string("hung ") + matDefs()[p.mat].name]++; if (p.high >= 1e9f && !(p.flags & (P_FIXED | P_GHOST))) far++; worst = std::max(worst, p.strain); }
  for (auto& [k, n] : held) std::printf("  %s %d\n", k.c_str(), n);
  std::printf("nothing under %d, worst strain %.2f\n", far, worst);
  Rng r(argc > 3 ? atoi(argv[3]) : 1);
  auto run = [&](float secs, const char* what) {
    double t0 = now(), top = 0;
    int most = 0, n = (int)(secs * 60);
    std::map<int, int> ev;
    for (int i = 0; i < n; i++) { double s = now(); w.step(1 / 60.0f); top = std::max(top, now() - s); most = std::max(most, w.falling()); for (auto& e : w.events) ev[e.kind]++; w.events.clear(); }
    int st = 0, ly = 0, gone = 0, sh = 0, fl = 0, hang = 0;
    for (auto& p : w.pieces) { st += p.state == STANDS; ly += p.state == LIES; gone += p.state == GONE; fl += p.state == FALLS; sh += p.state == STANDS && p.flags & P_SHARD; hang += p.state == STANDS && p.high >= 1e9f && !(p.flags & (P_FIXED | P_GHOST)); }
    std::printf("%-26s stands %d (shards %d) lies %d falls %d gone %d hanging %d | bodies at most %d now %d | %.2f ms a step, worst %.1f ms | gives %d thuds %d\n", what, st, sh, ly, fl, gone, hang, most, w.falling(), (now() - t0) / n * 1000, top * 1000, ev[PhysEvent::GIVES], ev[PhysEvent::THUD]);
  };
  run(1, "as it was built");
  // one rocket into a wall
  std::vector<u32> walls;
  for (u32 k = 0; k < w.pieces.size(); k++) { auto& p = w.pieces[k]; if (p.flags & P_SOLID && !(p.flags & (P_FIXED | P_PROP)) && p.shape.volume() > 1.2f && (p.stuff == Stuff::PLASTER || p.stuff == Stuff::BRICK)) walls.push_back(k); }
  std::printf("%zu walls\n", walls.size());
  u32 k = walls[walls.size() / 3];
  vec3 at = w.pieces[k].mid;
  double t0 = now();
  w.blast(at + vec3(0, 0, 0.3f), 2.2f, 2, 1);
  std::printf("a rocket at %.1f %.1f %.1f (%s): %.2f ms\n", at.x, at.y, at.z, matDefs()[w.pieces[k].mat].name, (now() - t0) * 1000);
  run(3, "after one rocket");
  // everything round one house, foot by foot
  for (int i = 0; i < 14; i++) { float a = i * TAU / 14; vec3 q = at + vec3(std::cos(a) * 5, -0.6f, std::sin(a) * 5); w.blast(q, 2.2f, 2, 1); run(0.7f, "one more"); }
  run(8, "and then");
  t0 = now();
  for (int i = 0; i < 60; i++) { vec3 q = w.pieces[walls[r.i(0, (int)walls.size() - 1)]].mid; if (std::isfinite(q.x)) w.blast(q, 1.6f, 1, 1); w.step(1 / 60.0f); w.events.clear(); }
  std::printf("sixty grenades: %.1f ms\n", (now() - t0) * 1000);
  run(6, "after sixty grenades");
}

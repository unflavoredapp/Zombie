#include "people.h"
#include "../base/files.h"
#include "../base/log.h"
#include "names.h"
#include <sstream>

People people;
void People::load(const std::string& path) {
  file = path;
  Bytes b;
  if (!readFile(path.c_str(), b) || b.empty()) return;
  Json j = Json::parse(std::string_view((const char*)b.data(), b.size()));
  for (auto& p : j["players"].list()) {
    Soul& s = all[p[0].str()];
    s = {(u32)p[1].n, p[2].i(), p[3].i(), p[4].i(), p[5].i(), p[6].i(), p.size() > 7 ? p[7].i() : 0};
    if (p.size() > 10) s.vipTill = p[8].n, s.ban = p[9].n, s.mute = p[10].n;
    if (p.size() < 7) s.heads = s.kills / 6, s.matches = std::max(s.wins, s.kills / 12);   // (of before these were counted)
  }
  for (auto& p : j["reset"].list()) { Soul& s = was[p[0].str()]; s.xp = (u32)p[1].n; s.kills = p[2].i(); s.deaths = p[3].i(); s.wins = p[4].i(); s.heads = p[5].i(); s.matches = p[6].i(); }
  golden(); outs();
}
void People::open(std::vector<std::string> l) {
  std::istringstream in(FRESH_NAMES);
  size_t at = 0;
  while (at < l.size() && l[at] != "Casper") at++;
  for (std::string n; ++at < l.size() && in >> n;) { renamed[l[at]] = n; l[at] = n; }
  names = std::move(l);
  int moved = 0;
  for (auto& [was, is] : renamed) {
    auto it = all.find(was);
    if (it == all.end()) continue;
    const Soul s = it->second;
    all.erase(it);
    Soul& q = all[is];
    q.xp += s.xp; q.kills += s.kills; q.deaths += s.deaths; q.wins += s.wins; q.heads += s.heads; q.matches += s.matches; q.vip |= s.vip; q.vipTill = s.vipTill; q.ban = s.ban; q.mute = s.mute;
    moved++; dirty = true;
  }
  golden(); outs();
  if (moved) logf("people: %d of them go by a new name", moved);
}
void People::save() {
  if (file.empty() || !dirty) return;
  JsonOut o;
  o.open('{').key("players").open('[');
  for (auto& [n, s] : all) if (s.xp || s.vip || s.ban > 0) o.open('[').str(n).num(s.xp).num(s.kills).num(s.deaths).num(s.wins).num(s.heads).num(s.matches).num(s.vip).num(s.vipTill).num(s.ban).num(s.mute).close(']');
  o.close(']').key("reset").open('[');
  for (auto& [n, s] : was) o.open('[').str(n).num(s.xp).num(s.kills).num(s.deaths).num(s.wins).num(s.heads).num(s.matches).close(']');
  o.close(']').close('}');
  if (writeFile((file + ".new").c_str(), o.s.data(), o.s.size())) moveFile((file + ".new").c_str(), file.c_str());
  dirty = false;
}
std::vector<std::pair<std::string, Soul>> People::best(size_t n) const {
  std::vector<std::pair<std::string, Soul>> l(all.begin(), all.end());
  std::sort(l.begin(), l.end(), [](auto& a, auto& b) { return a.second.xp != b.second.xp ? a.second.xp > b.second.xp : a.first < b.first; });
  if (l.size() > n) l.resize(n);
  return l;
}
std::string People::someone(Rng& r, const std::vector<Seat>& but) const {
  for (int t = 0; t < 40 && !names.empty(); t++) {
    const std::string& n = t < 6 && !liked.empty() && r.chance(0.22f) ? liked[(size_t)r.i(0, (int)liked.size() - 1)] : names[(size_t)r.i(0, (int)names.size() - 1)];
    if (banned(n) || (t < 34 && taken && taken(n))) continue;
    if (std::none_of(but.begin(), but.end(), [&](const Seat& s) { return s.name == n; })) return n;
  }
  return "player" + std::to_string(r.i(100, 999));
}

void RoomOf::fill(Rng& r, int n) {
  while ((int)who.size() > n) who.erase(who.begin() + r.i(0, (int)who.size() - 1));
  while ((int)who.size() < n) { int c[2] = {0, 0}; for (auto& s : who) c[s.team]++; who.push_back({people.someone(r, who), c[0] <= c[1] ? 0 : 1}); }
  for (int t = 0; t < 40; t++) { int c[2] = {0, 0}; for (auto& s : who) c[s.team]++; if (std::abs(c[0] - c[1]) < 2) break; for (auto& s : who) if (c[s.team] > c[1 - s.team]) { s.team ^= 1; break; } }
}
void RoomOf::begin(Rng& r) {
  score[0] = score[1] = mode == M_WAR ? goal() : 0; clock = mode == M_WAR ? 1500 : 480; over = 0; next = r.f(1, 3);
  for (auto& s : who) s.kills = s.deaths = 0, s.up = true;
  fill(r, clampv((int)who.size() + r.i(-2, 2), most - 3, most));
}
// (how good each of them is: always the same)
static float handOf(const std::string& n) { return 0.5f + (float)(hashStr(n) % 997) / 997; }
void RoomOf::step(float dt, Rng& r) {
  if (over > 0) { if ((over -= dt) <= 0) begin(r); return; }
  clock -= dt;
  // (the big war: whoever holds fewer of the places loses by that alone; and that changes)
  const bool war = mode == M_WAR;
  if (war) { ebb += (r.gauss() * 0.9f - ebb * 0.02f) * std::sqrt(std::max(0.0f, dt)) * 0.3f; if ((bled += dt * 0.34f * std::fabs(ebb)) >= 1) { bled -= 1; score[ebb > 0]--; } }
  if ((next -= dt) > 0) return;
  bool ffa = mode == M_FFA, bomb = mode == M_BOMB;
  next = war ? r.f(0.3f, 1.7f) * 0.95f * 119 / std::max(20, players()) : bomb ? r.f(2.5f, 10) : (ffa ? 1.9f : 2.9f) * 16 / std::max(6, players()) * r.f(0.3f, 1.7f) * 0.5f;
  auto pick = [&](int team, bool best) -> Seat* {
    float all = 0;
    for (auto& s : who) if ((team < 0 || s.team == team) && s.up) all += best ? handOf(s.name) : 1.6f - handOf(s.name);
    float at = r.f() * all;
    for (auto& s : who) if ((team < 0 || s.team == team) && s.up && (at -= best ? handOf(s.name) : 1.6f - handOf(s.name)) <= 0) return &s;
    return nullptr;
  };
  Seat* a = pick(-1, true);
  if (!a) return;
  Seat* b = nullptr;
  for (int t = 0; t < 8 && (!b || b == a); t++) b = pick(ffa ? -1 : 1 - a->team, false);
  if (!b || b == a) return;
  a->kills++; b->deaths++;
  Soul &x = people.of(a->name), &y = people.of(b->name);
  x.kills++; y.deaths++; x.heads += r.chance(0.10f + 0.16f * handOf(a->name));
  people.give(a->name, x, 100 * (u32)r.i(5, 9));
  b->row = 0;
  if (++a->row == 7) people.heard.push_back({People::STREAK, a->name, a->row, no});
  int won = -1;
  if (ffa) { score[0] = std::max(score[0], a->kills); if (a->kills >= goal()) won = 0; }
  else if (war) { if (--score[b->team] <= 0 || score[a->team] <= 0) won = score[0] > score[1] ? 0 : 1; }
  else if (!bomb) { if (++score[a->team] >= goal()) won = a->team; }
  else {
    b->up = false;
    bool left = false;
    for (auto& s : who) left |= s.team == b->team && s.up;
    if (!left) { for (auto& s : who) s.up = true; next = r.f(9, 16); if (++score[a->team] >= goal()) won = a->team; }
  }
  if (clock <= 0 && !bomb && won < 0) won = score[0] >= score[1] ? 0 : 1;
  if (won < 0) return;
  over = r.f(8, 16);
  for (auto& s : who) { Soul& q = people.of(s.name); bool w = ffa ? &s == a : s.team == won; people.give(s.name, q, w ? 6500 : 1500); q.wins += w; q.matches++; s.row = 0; }
  // (one of them talks of it)
  const Seat& s = who[(size_t)r.i(0, (int)who.size() - 1)];
  if (!ffa) people.heard.push_back({s.team == won ? People::WON : People::LOST, s.name, 0, no});
}

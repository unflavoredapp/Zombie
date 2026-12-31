#include "clans.h"
#include "../base/files.h"
#include "../base/log.h"
#include "social.h"
#include <ctime>

Clans clans;
const char* const CLAN_RANKS[4] = {"Rookie", "Member", "Officer", "Master"};
double Clans::clock() { return (double)std::time(nullptr); }
static double soon(double a, double b, Rng& r) { return a + (b - a) * r.f(); }

// ---------------------------------------------------------------- what they carry on them
Ink Emblem::colour(int k) {
  static const u32 C[INKS] = {0x15191e, 0x3a434c, 0x8a949c, 0xf1f3f4, 0x7c1417, 0xcf2420, 0xf0602a, 0xf39c1c, 0xffd23a, 0xb9d63a, 0x3f9b36, 0x175a3a, 0x18a08c, 0x35c3ea, 0x2272d6, 0x17305f, 0x5a35b4, 0xb03bb0, 0xf27aa4, 0x7a4b28};
  return Ink(C[clampv(k, 0, INKS - 1)]);
}
static float bright(int k) { const Ink c = Emblem::colour(k); return 0.3f * c.r + 0.59f * c.g + 0.11f * c.b; }
Emblem Emblem::some(Rng& r) {
  Emblem e;
  e.field = (u8)r.i(0, FIELDS - 1); e.cut = r.chance(0.16f) ? 0 : (u8)r.i(1, CUTS - 1); e.sign = (u8)r.i(0, std::max(0, ui.signs - 1));
  // (the sign has to stand out from both)
  for (int t = 0; t < 60; t++) {
    for (auto& k : e.ink) k = (u8)r.i(0, INKS - 1);
    const float a = bright(e.ink[0]), b = bright(e.ink[1]), s = bright(e.ink[2]);
    if (e.ink[0] != e.ink[1] && std::fabs(s - a) > 0.38f && std::fabs(s - b) > 0.30f && std::fabs(a - b) < 0.45f) break;
  }
  return e;
}
void Emblem::draw(Box b, int level, float a) const { ui.badge(b, field, cut, sign, colour(ink[0]), colour(ink[1]), colour(ink[2]), level >= 20 ? 3 : level >= 10 ? 2 : level >= 5 ? 1 : 0, a); }

double Clan::needs(int l) { return l <= 1 ? 0 : 150000.0 * std::pow(l - 1.0, 1.7); }
int Clan::level() const { int l = 1; while (l < LEVELS_ && xp >= needs(l + 1)) l++; return l; }
float Clan::way() const { const int l = level(); return l >= LEVELS_ ? 1 : (float)((xp - needs(l)) / (needs(l + 1) - needs(l))); }

// ---------------------------------------------------------------- those there have always been
static const struct { const char *name, *tag, *motto; } FIRST[] = {
  {"Raven Guard", "RAVN", "We were here before you spawned."}, {"Iron Line", "IRON", "Hold it."}, {"Dust Kings", "DUST", "Harrow belongs to us."}, {"Nova Six", "NOVA", "Six in, six out."},
  {"Bolt Squad", "BOLT", "One shot is enough."}, {"Hawk Eye", "HAWK", "We saw you first."}, {"Night Shift", "NITE", "Up when you are not."}, {"Last Magazine", "LAST", "Make it count."},
  {"Cold Front", "COLD", "It gets worse before it gets better."}, {"Zero Dark", "ZERO", "Lights out."}, {"Viper Cell", "VIPR", "Quiet, then quick."}, {"Grim Company", "GRIM", "Nobody smiles on match day."},
  {"Red Lantern", "LNTN", "Follow the light."}, {"Old Dogs", "DOGS", "No new tricks needed."}, {"No Comms", "MUTE", "..."}, {"Salt Mine", "SALT", "We take it from you."},
  {"Ghost Lobby", "GHST", "You will not find us."}, {"Wolf Den", "WOLF", "Never alone."}, {"Full Send", "SEND", "Yes, all of us, right now."}, {"Blackout", "DARK", "We shoot the lamps first."},
  {"Fifth Round", "5TH", "We only wake up at match point."}, {"Stone Cold", "ROCK", "Steady hands."}, {"Kraken Crew", "KRKN", "Everything goes down in the end."}, {"Paper Tigers", "PAPR", "Scarier than we look."},
  {"High Ground", "HIGH", "We took the roof."}, {"Loose Cannons", "BOOM", "Grenades are a language."}, {"Hush Hush", "HUSH", "You did not hear it from us."}, {"Rust Belt", "RUST", "Built, not bought."},
  {"Sunday League", "SNDY", "Win or lose, food after."}, {"Dead Reckoning", "RCKN", "We always find the way."}, {"North Wind", "NRTH", "Dress warm."}, {"Crooked Arrow", "ARRW", "Close enough."},
  {"Ace High", "ACE", "Five down, none left."}, {"Basement Boys", "BSMT", "Mom says five more minutes."}, {"Thunder Road", "THDR", "Here before the sound is."}, {"Frozen Few", "FRZN", "Small, and hard to melt."},
  {"The Regulars", "REGS", "Same time, same place."}, {"Breach and Clear", "BRCH", "Doors are a suggestion."}};
void Clans::begin() {
  all.clear(); ours = -1;
  Rng r(20261231);
  auto l = people.names;
  for (size_t i = l.size(); i > 1; i--) std::swap(l[i - 1], l[(size_t)r.i(0, (int)i - 1)]);
  size_t at = 0;
  const double now_ = clock();
  for (auto& f : FIRST) {
    Clan c;
    c.id = (int)all.size(); c.name = f.name; c.tag = f.tag; c.motto = f.motto; c.em = Emblem::some(r);
    c.born = now_ - 86400 * soon(9, 160, r);
    const int n = clampv((int)std::lround(13.4f + 5.2f * r.gauss()), 6, 25);
    double sum = 0;
    for (int i = 0; i < n && at < l.size(); i++) {
      ClanMan m;
      m.name = l[at++];
      m.gave = (u32)(people.xpOf(m.name) * r.f(0.5f, 1.0f)) + (u32)r.i(4, 60) * 1000;
      m.since = std::max(c.born, now_ - 86400 * soon(0.5, 90, r)); m.seen = now_ - 3600 * soon(0.1, 60, r);
      sum += m.gave;
      c.men.push_back(m);
    }
    std::sort(c.men.begin(), c.men.end(), [](const ClanMan& a, const ClanMan& b) { return a.gave > b.gave; });
    for (size_t i = 0; i < c.men.size(); i++) c.men[i].rank = i == 0 ? MASTER : i < 1 + c.men.size() / 7 ? OFFICER : i < c.men.size() * 2 / 3 ? MEMBER : ROOKIE;
    c.men[0].since = c.born;
    c.xp = (u32)(sum * r.f(0.8f, 2.6f));
    c.rating = clampv((int)std::lround(1000 + 105 * r.gauss()), 760, 1330);
    c.entry = r.chance(0.36f) ? 0 : r.chance(0.8f) ? 1 : 2; c.from = c.entry == 0 ? r.i(1, 6) : 5 * r.i(1, 5);
    if (c.most() < (int)c.men.size()) c.xp = std::max(c.xp, (u32)Clan::needs(((int)c.men.size() - 17) / 2 + 1) + 1);
    all.push_back(c);
  }
  rng = r;
  // (and what they have done to each other so far)
  for (int i = 0; i < 230; i++) { const int a = r.i(0, (int)all.size() - 1); int b = r.i(0, (int)all.size() - 1); for (int k = 0; k < 12 && (b == a || std::abs(all[(size_t)a].rating - all[(size_t)b].rating) > 170); k++) b = r.i(0, (int)all.size() - 1); if (a != b) simulate(all[(size_t)a], all[(size_t)b], now_ - (230 - i) * 1500.0, false); }
  dirty = true;
}
void Clans::index() {
  in.clear();
  for (auto& c : all) if (!c.name.empty()) for (auto& m : c.men) { if (m.name.empty()) ours = c.id; else in[m.name] = c.id; }
}
int Clans::of(const std::string& n) const { if (n.empty() || n == profile.name) return ours; auto it = in.find(n); return it == in.end() ? -1 : it->second; }

// ---------------------------------------------------------------- kept
void Clans::load(const std::string& path) {
  file = path;
  rng = Rng((u64)std::time(nullptr) * 3 + 1);
  Bytes b;
  double last = 0;
  if (readFile(path.c_str(), b) && !b.empty()) {
    const Json j = Json::parse(std::string_view((const char*)b.data(), b.size()));
    last = j["at"].n;
    auto emblem = [](const Json& e) { Emblem o; o.field = (u8)e[0].i(); o.cut = (u8)e[1].i(); o.sign = (u8)e[2].i(); for (int i = 0; i < 3; i++) o.ink[i] = (u8)e[3 + i].i(); return o; };
    for (auto& q : j["clans"].list()) {
      Clan c;
      c.id = (int)all.size(); c.name = q["n"].str(); c.tag = q["t"].str(); c.motto = q["m"].str(); c.em = emblem(q["e"]);
      c.xp = (u32)q["x"].n; c.rating = q["r"].i(1000); c.wins = q["w"].i(); c.losses = q["l"].i(); c.row = q["s"].i(); c.entry = q["o"].i(1); c.from = q["f"].i(1); c.born = q["b"].n;
      for (auto& m : q["men"].list()) c.men.push_back({people.now(m[0].str()), (ClanRank)clampv(m[1].i(), 0, 3), (u32)m[2].n, (u32)m[3].n, m[4].n, m[5].n});
      for (auto& w : q["wars"].list()) c.wars.push_back({w[0].n, w[1].str(), w[2].str(), emblem(w[3]), w[4].i(), w[5].i(), w[6].i(), w[7].i(), w[8].i() != 0});
      for (auto& w : q["news"].list()) c.news.push_back({w[0].n, w[1].i(), w[2].str()});
      all.push_back(c);
    }
    week = j["week"].i();
    for (auto& g : j["goals"].list()) goals.push_back({g[0].i(), g[1].i(), g[2].i(), g[3].i()});
    for (auto& a : j["asks"].list()) asks.push_back({a[0].str(), a[1].n});
    for (auto& a : j["offers"].list()) offers.push_back({a[0].i(), a[1].str(), a[2].n});
    for (auto& a : j["sent"].list()) sent[a[0].str()] = a[1].n;
    for (auto& s : j["talk"].list()) talk.push_back({s[0].str(), s[1].str(), s[2].n, s[3].i() != 0});
    unread = j["unread"].i();
  }
  if (all.empty()) begin();
  index();
  // (one that was founded before there were any others)
  if (ours < 0 && profile.inClan()) { const std::string n = profile.clan, g = profile.clanTag; Clan c; c.id = (int)all.size(); c.name = n; c.tag = g; c.em = Emblem::some(rng); c.rating = profile.clanRank; c.wins = profile.clanWins; c.losses = profile.clanLosses; c.born = clock(); c.men.push_back({"", MASTER, 0, 0, clock(), clock()}); all.push_back(c); index(); goals_(); }
  if (const Clan* c = mine()) profile.clan = c->name, profile.clanTag = c->tag; else profile.clan.clear(), profile.clanTag.clear();
  // ---- it went on while nobody looked
  if (last > 0) {
    const double gone = std::min(clock() - last, 86400.0 * 4), hours = gone / 3600;
    const int n = std::min(90, (int)(hours * 3.2));
    std::vector<int> l;
    for (auto& c : all) if (!c.name.empty() && (c.id != ours || rank() < OFFICER)) l.push_back(c.id);
    for (int i = 0; i < n && l.size() > 2; i++) { const int a = l[(size_t)rng.i(0, (int)l.size() - 1)]; int b_ = a; for (int k = 0; k < 14; k++) { b_ = l[(size_t)rng.i(0, (int)l.size() - 1)]; if (b_ != a && std::abs(all[(size_t)a].rating - all[(size_t)b_].rating) < 180) break; } if (a != b_) simulate(all[(size_t)a], all[(size_t)b_], last + gone * (i + rng.f()) / n, false); }
    if (hours > 0.5) for (auto& c : all) for (auto& m : c.men) if (!m.name.empty() && rng.chance((float)std::min(0.75, hours * 0.09))) { const u32 x = (u32)(1000 * soon(3, 14, rng) * std::min(8.0, 0.5 + hours * 0.3)); m.gave += x; m.week += x; c.xp += x; m.seen = clock() - gone * rng.f() * 0.8; }
    if (hours > 2 && ours >= 0 && rank() >= OFFICER && mine()->entry < 2 && asks.size() < 3) askT = 6;
  }
  for (auto& c : all) tidy(c);
  if (weekOf(clock()) != week) goals_();
  poll();
  logf("clans: %d of them, %d people in them%s%s", (int)std::count_if(all.begin(), all.end(), [](const Clan& c) { return !c.name.empty(); }), (int)in.size(), ours >= 0 ? ", ours is " : "", ours >= 0 ? mine()->name.c_str() : "");
}
void Clans::save() {
  if (file.empty() || !dirty) return;
  dirty = false;
  JsonOut o;
  auto emblem = [&](const Emblem& e) { o.open('[').num(e.field).num(e.cut).num(e.sign); for (int k : e.ink) o.num(k); o.close(']'); };
  o.open('{').key("at").num(clock()).key("clans").open('[');
  for (auto& c : all) {
    o.open('{').key("n").str(c.name);
    if (!c.name.empty()) {
      o.key("t").str(c.tag).key("m").str(c.motto).key("e"); emblem(c.em);
      o.key("x").num(c.xp).key("r").num(c.rating).key("w").num(c.wins).key("l").num(c.losses).key("s").num(c.row).key("o").num(c.entry).key("f").num(c.from).key("b").num(std::floor(c.born));
      o.key("men").open('['); for (auto& m : c.men) o.open('[').str(m.name).num(m.rank).num(m.gave).num(m.week).num(std::floor(m.since)).num(std::floor(m.seen)).close(']'); o.close(']');
      o.key("wars").open('['); for (auto& w : c.wars) { o.open('[').num(std::floor(w.at)).str(w.tag).str(w.name); emblem(w.em); o.num(w.us).num(w.them).num(w.delta).num(w.mode).num(w.with).close(']'); } o.close(']');
      if (c.id == ours) { o.key("news").open('['); for (auto& w : c.news) o.open('[').num(std::floor(w.at)).num(w.kind).str(w.text).close(']'); o.close(']'); }
    }
    o.close('}');
  }
  o.close(']').key("week").num(week).key("goals").open('['); for (auto& g : goals) o.open('[').num(g.kind).num(g.need).num(g.have).num(g.pay).close(']');
  o.close(']').key("asks").open('['); for (auto& a : asks) o.open('[').str(a.name).num(std::floor(a.at)).close(']');
  o.close(']').key("offers").open('['); for (auto& a : offers) o.open('[').num(a.clan).str(a.by).num(std::floor(a.at)).close(']');
  o.close(']').key("sent").open('['); for (auto& [n, at] : sent) o.open('[').str(n).num(std::floor(at)).close(']');
  o.close(']').key("talk").open('['); for (size_t i = talk.size() > 70 ? talk.size() - 70 : 0; i < talk.size(); i++) o.open('[').str(talk[i].who).str(talk[i].text).num(std::floor(talk[i].at)).num(talk[i].system).close(']');
  o.close(']').key("unread").num(unread).close('}');
  if (writeFile((file + ".new").c_str(), o.s.data(), o.s.size())) moveFile((file + ".new").c_str(), file.c_str());
}
void Clans::tidy(Clan& c) { while (c.wars.size() > 24) c.wars.pop_back(); while (c.news.size() > 40) c.news.pop_back(); std::stable_sort(c.men.begin(), c.men.end(), [](const ClanMan& a, const ClanMan& b) { return a.rank != b.rank ? a.rank > b.rank : a.gave > b.gave; }); }
void Clans::report(Clan& c, int kind, const std::string& text) { c.news.push_front({clock(), kind, text}); if (c.news.size() > 40) c.news.pop_back(); dirty = true; }
void Clans::tell(const std::string& s, bool always) { if (always || !social.out) social.news.push_back(s); }
const std::vector<int>& Clans::ladder() const {
  if (t - rowsT > 1 || t < rowsT || rows.empty()) {
    rowsT = t; rows.clear();
    for (auto& c : all) if (!c.name.empty()) rows.push_back(c.id);
    std::sort(rows.begin(), rows.end(), [&](int a, int b) { const Clan &x = all[(size_t)a], &y = all[(size_t)b]; return x.rating != y.rating ? x.rating > y.rating : x.wins != y.wins ? x.wins > y.wins : a < b; });
  }
  return rows;
}
int Clans::place(int id) const { auto& l = ladder(); for (size_t i = 0; i < l.size(); i++) if (l[i] == id) return (int)i + 1; return (int)l.size(); }

// ---------------------------------------------------------------- what we have to do this week, all of us together
int Clans::weekOf(double at) { std::time_t q = (std::time_t)at; std::tm l = *std::localtime(&q); l.tm_mday -= (l.tm_wday + 6) % 7; l.tm_hour = l.tm_min = l.tm_sec = 0; l.tm_isdst = -1; return (int)(std::mktime(&l) / 86400); }
double Clans::weekEnds() const { std::time_t q = std::time(nullptr); std::tm l = *std::localtime(&q); l.tm_mday += 7 - (l.tm_wday + 6) % 7; l.tm_hour = l.tm_min = l.tm_sec = 0; l.tm_isdst = -1; return (double)std::mktime(&l); }
std::string Clans::goalText(const Goal& g) {
  const std::string n = thousands(g.need);
  switch (g.kind) { case KILLS: return "Get " + n + " kills together"; case HEADS: return "Get " + n + " headshot kills together"; case WINS: return "Win " + n + " matches together"; case MATCHES: return "Play " + n + " matches together"; default: return "Win " + n + " clan wars"; }
}
void Clans::goals_() {
  week = weekOf(clock());
  for (auto& c : all) for (auto& m : c.men) m.week = 0;
  goals.clear();
  dirty = true;
  const Clan* c = mine();
  if (!c) return;
  const int n = std::max(4, (int)c->men.size()), two = week / 7 % 3;
  goals.push_back({KILLS, 250 * n, 0, 3000});
  goals.push_back({two == 0 ? WINS : two == 1 ? HEADS : MATCHES, two == 0 ? 6 * n : two == 1 ? 45 * n : 12 * n, 0, 2500});
  goals.push_back({WARS, 3, 0, 4000});
}
void Clans::done(int kind, int n) {
  Clan* c = mine();
  if (!c || n <= 0) return;
  for (auto& g : goals) if (g.kind == kind && g.have < g.need) {
    g.have = std::min(g.need, g.have + n);
    if (g.have < g.need) continue;
    profile.extraDinar += g.pay; profile.save();
    c->xp += 60000;
    report(*c, 1, goalText(g) + ": done. " + thousands(g.pay) + " Dinar for everybody");
    tell("Clan goal reached: +" + thousands(g.pay) + " Dinar", true);
  }
}
// what everybody has earned since we last looked, wherever it was: their clan has it too
void Clans::poll() {
  const double now_ = clock();
  auto earned = [&](Clan& c, ClanMan& m, const Was& q) {
    auto [it, fresh] = was.try_emplace(m.name, q);
    if (fresh) return;
    Was& o = it->second;
    if (q.xp > o.xp && q.xp - o.xp < 600000) { const u32 x = q.xp - o.xp;     // (more than that is a gift, not earned)
      m.gave += x; m.week += x; m.seen = now_; const int l = c.level(); c.xp += x; if (c.id == ours && c.level() > l) { report(c, 1, c.name + " is level " + std::to_string(c.level()) + " now"); tell("Your clan is level " + std::to_string(c.level()), true); static const std::vector<const char*> UP = {"level {k}!!", "W clan", "lets gooo", "we are cooking", "next stop level {j}"}; react(UP, 2, 3, "", c.level()); } dirty = true; }
    if (c.id == ours) done(KILLS, q.kills - o.kills), done(HEADS, q.heads - o.heads), done(WINS, q.wins - o.wins), done(MATCHES, q.matches - o.matches);
    o = q;
  };
  for (auto& c : all) for (auto& m : c.men) {
    if (m.name.empty()) earned(c, m, {profile.xp, profile.st.kills, profile.st.heads, profile.st.wins, profile.st.matches});
    else { const Soul s = people.soul(m.name); earned(c, m, {s.xp, s.kills, s.heads, s.wins, s.matches}); }
  }
}

// ---------------------------------------------------------------- one against the other
static int fall(double a, double b, bool won, double k) { return (int)std::lround(k * ((won ? 1 : 0) - 1 / (1 + std::pow(10.0, (b - a) / 400)))); }
void Clans::simulate(Clan& a, Clan& b, double at, bool say) {
  const bool won = rng.chance((float)(1 / (1 + std::pow(10.0, (b.rating - a.rating) / 400.0)))), bomb = rng.chance(0.6f);
  const int hi = bomb ? 5 : 75, lo = bomb ? std::min(4, (int)(5 * std::pow(rng.f(), 0.7f))) : rng.i(41, 74), d = fall(a.rating, b.rating, won, 26);
  a.rating = clampv(a.rating + d, 300, 2600); b.rating = clampv(b.rating - d, 300, 2600);
  for (int k = 0; k < 2; k++) {
    Clan &x = k ? b : a, &y = k ? a : b;
    const bool w = (k == 0) == won;
    (w ? x.wins : x.losses)++;
    x.row = w ? std::max(0, x.row) + 1 : std::min(0, x.row) - 1;
    x.xp += w ? 60000 : 20000;
    x.wars.push_front({at, y.tag, y.name, y.em, w ? hi : lo, w ? lo : hi, k ? -d : d, bomb ? M_BOMB : M_TDM, false});
    if (x.wars.size() > 24) x.wars.pop_back();
    if (x.id != ours) continue;
    if (w) done(WARS, 1);
    x.news.push_front({at, w ? 1 : 2, std::string(w ? "Won against " : "Lost to ") + y.name + ", " + std::to_string(w ? hi : lo) + " : " + std::to_string(w ? lo : hi)});
    if (say) tell(std::string("Your clan ") + (w ? "beat " : "lost to ") + y.name);
  }
  rowsT = -9; dirty = true;
}
int Clans::foe(Rng& r) const {
  const Clan* c = mine();
  std::vector<std::pair<float, int>> l;
  for (auto& o : all) if (!o.name.empty() && o.id != ours && o.men.size() >= 6) l.push_back({(float)std::abs(o.rating - (c ? c->rating : 1000)) + r.f(0, 90) + (c && !c->wars.empty() && c->wars[0].tag == o.tag ? 220.0f : 0), o.id});
  std::sort(l.begin(), l.end());
  return l.empty() ? -1 : l[(size_t)r.i(0, std::min(2, (int)l.size() - 1))].second;
}
bool Clans::takes(int id, Rng& r) const { const Clan *a = mine(), *b = get(id); return a && b && r.chance(b->rating - a->rating > 260 ? 0.35f : 0.88f); }
std::vector<std::string> Clans::side(int id, int n, Rng& r) const {
  std::vector<std::string> o;
  const Clan* c = get(id);
  if (!c) return o;
  std::vector<std::pair<float, std::string>> l;
  for (auto& m : c->men) if (!m.name.empty() && !people.banned(m.name) && (id != ours || social.where(m.name) != Social::AWAY)) l.push_back({(float)people.level(m.name) + r.f(0, 6) + m.rank * 2, m.name});
  std::sort(l.rbegin(), l.rend());
  for (auto& q : l) if ((int)o.size() < n) o.push_back(q.second);
  // (too few of them about: hired hands out of the lobby, who are in no clan)
  for (auto& q : social.here) if ((int)o.size() < n && of(q) < 0 && !people.banned(q)) o.push_back(q);
  for (int t_ = 0; t_ < 600 && (int)o.size() < n && !people.names.empty(); t_++) { const std::string& q = people.names[(size_t)r.i(0, (int)people.names.size() - 1)]; if (of(q) < 0 && !people.banned(q) && std::find(o.begin(), o.end(), q) == o.end()) o.push_back(q); }
  return o;
}
static const std::vector<const char*> WAR_WON = {"GG", "easy", "that last round though", "who is next", "we are actually good??", "W", "clip that", "they were so quiet at the end", "top of the ladder soon", "{a} you were everywhere"};
static const std::vector<const char*> WAR_LOST = {"we go again", "my bad", "unlucky", "they were sweating so hard", "run it back", "i had no ammo the entire time", "ok who was watching B", "{a} it is fine, next one", "tough ones, respect"};
int Clans::fought(int id, bool won, int us, int them, int mode) {
  Clan* c = mine();
  if (!c || !get(id)) return 0;
  Clan& f = all[(size_t)id];
  const int d = fall(c->rating, f.rating, won, 34), was_ = c->level();
  c->rating = clampv(c->rating + d, 300, 2600); f.rating = clampv(f.rating - d, 300, 2600);
  (won ? c->wins : c->losses)++; (won ? f.losses : f.wins)++;
  c->row = won ? std::max(0, c->row) + 1 : std::min(0, c->row) - 1; f.row = won ? std::min(0, f.row) - 1 : std::max(0, f.row) + 1;
  c->xp += won ? 120000 : 40000; f.xp += won ? 20000 : 60000;
  c->wars.push_front({clock(), f.tag, f.name, f.em, us, them, d, mode, true}); f.wars.push_front({clock(), c->tag, c->name, c->em, them, us, -d, mode, false});
  report(*c, won ? 1 : 2, std::string(won ? "Won against " : "Lost to ") + f.name + ", " + std::to_string(us) + " : " + std::to_string(them));
  if (won) done(WARS, 1);
  if (c->level() > was_) report(*c, 1, c->name + " is level " + std::to_string(c->level()) + " now");
  react(won ? WAR_WON : WAR_LOST, 3, 5, profile.name);
  tidy(*c); tidy(f);
  rowsT = -9; dirty = true; save();
  logf("clan: %s %s %d:%d, rating %d (%+d)", won ? "beat" : "lost to", f.name.c_str(), us, them, c->rating, d);
  return d;
}

// ---------------------------------------------------------------- in and out
std::string Clans::why(const std::string& name, const std::string& tag, bool founding) const {
  if (founding && profile.level() < FROM) return "You need level " + std::to_string(FROM);
  if (founding && profile.dinar() < PRICE) return "It costs " + thousands(PRICE) + " Dinar";
  if (name.size() < 3) return "The name needs at least 3 letters";
  if (tag.size() < 2) return "The tag needs 2 to 4 letters or digits";
  if (tag == "GM" || lowered(name).find("[gm") != std::string::npos) return "That tag is taken";
  for (auto& c : all) if (!c.name.empty() && c.id != ours) { if (lowered(c.name) == lowered(name)) return "There is a clan of that name already"; if (c.tag == tag) return "[" + tag + "] belongs to " + c.name; }
  return "";
}
void Clans::enter(Clan& c, const std::string& n, ClanRank r) {
  leaveOut(n);
  c.men.push_back({n, r, 0, 0, clock(), clock()});
  if (n.empty()) { ours = c.id; profile.clan = c.name; profile.clanTag = c.tag; profile.save(); talk.clear(); asks.clear(); sent.clear(); offers.clear(); asked = -1; unread = calls = 0; was.erase(""); if (goals.empty() || r == MASTER) goals_(); was[""] = {profile.xp, profile.st.kills, profile.st.heads, profile.st.wins, profile.st.matches}; }
  else in[n] = c.id;
  dirty = true;
}
void Clans::leaveOut(const std::string& n) {
  const int id = of(n);
  if (id < 0) return;
  Clan& c = all[(size_t)id];
  const ClanMan* m = c.man(n);
  const bool head = m && m->rank == MASTER;
  std::erase_if(c.men, [&](const ClanMan& q) { return q.name == n; });
  if (n.empty()) ours = -1; else in.erase(n);
  if (c.men.empty()) { c.name.clear(); c.tag.clear(); }
  else if (head) { tidy(c); c.men[0].rank = MASTER; }
  dirty = true; rowsT = -9;
}
bool Clans::found(const std::string& name, const std::string& tag, const std::string& motto, const Emblem& e) {
  if (ours >= 0 || !why(name, tag, true).empty()) return false;
  profile.spent += PRICE;
  Clan c;
  c.id = (int)all.size(); c.name = name; c.tag = tag; c.motto = motto; c.em = e; c.born = clock();
  all.push_back(c);
  enter(all.back(), "", MASTER);
  report(all.back(), 1, profile.name + " founded the clan");
  askT = 9; rowsT = -9;
  save();
  logf("clan: %s [%s] founded", name.c_str(), tag.c_str());
  return true;
}
void Clans::change(const std::string& motto, const Emblem& e, int entry, int from) {
  Clan* c = mine();
  if (!c || rank() != MASTER) return;
  if (!(c->em == e)) report(*c, 0, "The clan has a new emblem");
  c->motto = motto; c->em = e; c->entry = clampv(entry, 0, 2); c->from = clampv(from, 1, LEVELS);
  dirty = true; save();
}
static const std::vector<const char*> IN_SAYS = {"hey everyone", "glad to be in", "finally a clan that plays", "whats up", "ty for letting me in", "ok who is the best shot here", "hi hi", "when is the next war"};
static const std::vector<const char*> IN_SEEN = {"welcome {a}", "yo {a}", "new blood lets go", "hope you can aim {a}", "ayy {a}", "{a} good to have you", "fresh rookie, be nice"};
static const std::vector<const char*> OUT_SEEN = {"rip {a}", "wait where did {a} go", "he was never on anyway", "noo {a}", "more room for us"};
static const std::vector<const char*> UP_SAYS = {"ty ty", "wait really??", "i wont let you down", "about time lol", "appreciate it"};
static const std::vector<const char*> UP_SEEN = {"grats {a}", "{a} we are so doomed", "deserved", "W {a}", "salute"};
static const std::vector<const char*> DOWN_SAYS = {"what did i do", "ok fair", "wow", "i was asleep", "noted"};
static const std::vector<const char*> KICKED = {"{c} kicked me lmao their loss", "looking for a clan, {c} is full of tryhards", "got removed from {c} for being too good", "anyone need a player? free agent now", "{c} threw me out. unbelievable"};
void Clans::apply(int id) {
  const Clan* c = get(id);
  if (!c || ours >= 0 || c->entry == 2 || profile.level() < c->from || (int)c->men.size() >= c->most()) return;
  if (c->entry == 0) {
    enter(all[(size_t)id], "");
    report(all[(size_t)id], 0, profile.name + " joined");
    tell("You are in " + c->name + " now");
    react(IN_SEEN, 2, 3, profile.name);
    save();
    return;
  }
  asked = id; askedT = clock() + soon(7, 24, rng);
}
void Clans::offer(size_t k, bool yes) {
  if (k >= offers.size()) return;
  const int id = offers[k].clan;
  offers.erase(offers.begin() + (long)k);
  dirty = true;
  if (!yes || ours >= 0 || !get(id)) return;
  enter(all[(size_t)id], "");
  report(all[(size_t)id], 0, profile.name + " joined");
  react(IN_SEEN, 3, 3, profile.name);
  save();
}
void Clans::leave() {
  Clan* c = mine();
  if (!c) return;
  const int id = c->id;
  report(*c, 0, profile.name + " left");
  leaveOut("");
  if (const Clan* o = get(id)) all[(size_t)id].news.push_front({clock(), 0, o->master() + " is the master now"});
  profile.clan.clear(); profile.clanTag.clear(); profile.save();
  goals.clear(); talk.clear(); asks.clear(); sent.clear(); unread = calls = 0; offerT = std::max(offerT, 200.0);
  save();
}
void Clans::disband() {
  Clan* c = mine();
  if (!c || rank() != MASTER) return;
  const int id = c->id;
  std::vector<std::string> l;
  for (auto& m : c->men) if (!m.name.empty()) l.push_back(m.name);
  for (auto& n : l) leaveOut(n);
  if (get(id)) leaveOut("");
  profile.clan.clear(); profile.clanTag.clear(); profile.save();
  goals.clear(); talk.clear(); asks.clear(); sent.clear(); unread = calls = 0;
  save();
}
std::string Clans::invite(const std::string& n) {
  const Clan* c = mine();
  if (!c || rank() < OFFICER) return "Only officers can invite";
  if (mate(n)) return n + " is in the clan already";
  if (sent.count(n)) return n + " has not answered yet";
  if (people.banned(n)) return n + " is banned";
  if ((int)c->men.size() >= c->most()) return "The clan is full. It has room for more on its next level";
  sent[n] = std::floor(clock() + (social.where(n) != Social::AWAY ? soon(5, 22, rng) : soon(40, 130, rng)));
  dirty = true;
  return "Invitation sent to " + n;
}
void Clans::answer(const std::string& n, bool yes) {
  Clan* c = mine();
  if (!c || rank() < OFFICER) return;
  std::erase_if(asks, [&](const Ask& a) { return a.name == n; });
  dirty = true;
  if (!yes || (int)c->men.size() >= c->most()) return;
  enter(*c, n);
  tidy(*c);
  report(*c, 0, n + " joined");
  line(IN_SAYS, n, soon(2, 5, rng)); react(IN_SEEN, 2, 6, n, 0, n);
}
void Clans::kick(const std::string& n) {
  Clan* c = mine();
  const ClanMan* m = c ? c->man(n) : nullptr;
  if (!m || n.empty() || rank() < OFFICER || m->rank >= rank()) return;
  const std::string name = c->name;
  leaveOut(n);
  report(*c, 2, n + " was removed");
  if (rng.chance(0.6f)) { std::string s = KICKED[(size_t)rng.i(0, (int)KICKED.size() - 1)]; if (const size_t i = s.find("{c}"); i != std::string::npos) s.replace(i, 3, name); dues.push_back({clock() + soon(4, 14, rng), "#" + n, s}); }
  react(OUT_SEEN, 1, 5, n);
}
void Clans::raise(const std::string& n, int by) {
  Clan* c = mine();
  ClanMan* m = c ? c->man(n) : nullptr;
  if (!m || n.empty() || rank() != MASTER || m->rank == MASTER) return;
  const int r = clampv((int)m->rank + by, 0, (int)OFFICER);
  if (r == m->rank) return;
  m->rank = (ClanRank)r;
  const std::string what = CLAN_RANKS[r];
  tidy(*c);
  report(*c, 0, n + " is " + (r == OFFICER ? "an " : "a ") + lowered(what) + " now");
  line(by > 0 ? UP_SAYS : DOWN_SAYS, n, soon(2, 6, rng));
  if (by > 0) react(UP_SEEN, 1, 6, n, 0, n);
}
void Clans::hand(const std::string& n) {
  Clan* c = mine();
  ClanMan *m = c ? c->man(n) : nullptr, *us = c ? c->man("") : nullptr;
  if (!m || !us || n.empty() || us->rank != MASTER) return;
  us->rank = OFFICER; m->rank = MASTER;
  tidy(*c);
  report(*c, 0, n + " is the master now");
  line(UP_SAYS, n, 4);
  save();
}

// ---------------------------------------------------------------- what is said among us
void Clans::later(const std::string& who, const std::string& text, double in_) { if (!text.empty()) dues.push_back({clock() + in_, who, text}); }
static std::string filled(const char* l, const std::string& a, int k) {
  std::string s = l;
  auto put = [&](const char* what, const std::string& with) { for (size_t i; (i = s.find(what)) != std::string::npos;) s.replace(i, 3, with); };
  put("{a}", spoken(a)); put("{k}", std::to_string(k)); put("{j}", std::to_string(k + 1));
  return s;
}
void Clans::line(const std::vector<const char*>& bank, const std::string& who, double in_, const std::string& a, int k) {
  const char* s = bank[(size_t)rng.i(0, (int)bank.size() - 1)];
  for (int i = 0; i < 8 && std::find(lately.begin(), lately.end(), s) != lately.end(); i++) s = bank[(size_t)rng.i(0, (int)bank.size() - 1)];
  lately.push_back(s);
  if (lately.size() > 14) lately.pop_front();
  later(who, filled(s, a, k), in_);
}
std::vector<std::string> Clans::about(const Clan& c) const { std::vector<std::string> l; for (auto& m : c.men) if (!m.name.empty() && social.where(m.name) != Social::AWAY && !people.banned(m.name) && !people.muted(m.name)) l.push_back(m.name); return l; }
void Clans::react(const std::vector<const char*>& bank, int many, double in_, const std::string& a, int k, const std::string& but) {
  const Clan* c = mine();
  if (!c) return;
  auto l = about(*c);
  std::erase(l, but);
  for (int i = 0; i < many && !l.empty(); i++) { const size_t q = (size_t)rng.i(0, (int)l.size() - 1); line(bank, l[q], in_, a, k); l.erase(l.begin() + (long)q); in_ += rng.f(1.2f, 5); }
}
void Clans::speak(const std::string& text) {
  const Clan* c = mine();
  if (!c || text.empty()) return;
  talk.push_back({"", text, clock(), false});
  std::erase_if(dues, [&](const Due& d) { return d.who[0] != '#'; });
  auto l = about(*c);
  if (!l.empty()) for (auto& r : social.retorts(text, l, isGM(profile.name))) later(r.who, r.text, r.in);
  dirty = true; talkT = 40;
}
void Clans::chatter() {
  static const std::vector<const char*> IDLE = {"anyone up for a war?", "snd in five minutes, who is in", "who is on tonight", "need two for conquest", "who took my spot in the lineup", "brb food", "stonewater with a full squad is something else", "can we do a war on meridian next", "my aim is so off today", "ok my aim is back",
      "somebody watch the kill cam of my last match, i beg you", "i am on the scar all week, do not judge me", "who sees the {k} kill game i just had", "practicing the c4 throw, it is art", "we should be higher on that ladder", "is {a} ever not online", "{a} teach me that peek", "{a} you owe me a rematch", "{a} carried last night", "good night all. ok one more"};
  static const std::vector<const char*> BACK = {"im in", "give me two minutes", "lol", "always", "after this match", "only if {a} plays medic", "no you", "facts", "say less", "tomorrow, i am cooked", "bet"};
  const Clan* c = mine();
  if (!c) return;
  auto l = about(*c);
  if (l.empty()) return;
  const std::string who = l[(size_t)rng.i(0, (int)l.size() - 1)];
  std::string a;
  for (int i = 0; i < 6 && (a.empty() || a == who); i++) { a = l[(size_t)rng.i(0, (int)l.size() - 1)]; if (rng.chance(0.2f)) a = profile.name; }
  if (a == who) a = profile.name;
  line(IDLE, who, 0, a, 14 + (int)(hashStr(who) % 13));
  if (rng.chance(0.6f)) { std::erase(l, who); if (!l.empty()) line(BACK, l[(size_t)rng.i(0, (int)l.size() - 1)], soon(4, 12, rng), who); }
}
void Clans::played(const std::vector<std::string>& l, bool well) {
  if (l.empty()) return;
  if (ours < 0) {
    if (offers.size() >= 3 || !rng.chance(well ? 0.45f : 0.14f)) return;
    for (int i = 0; i < 12; i++) { const std::string& n = l[(size_t)rng.i(0, (int)l.size() - 1)]; const Clan* c = clanOf(n); if (!c || (int)c->men.size() >= c->most() || profile.level() < c->from || std::any_of(offers.begin(), offers.end(), [&](const Offer& o) { return o.clan == c->id; })) continue; offers.push_back({c->id, n, clock()}); tell(c->name + " invites you to their clan"); dirty = true; return; }
  } else if (rank() >= OFFICER && mine()->entry < 2 && rng.chance(well ? 0.5f : 0.2f)) askT = std::min(askT, soon(5, 20, rng));
}

// ---------------------------------------------------------------- time goes by
void Clans::tick(float dt) {
  t += dt;
  if ((pollT += dt) > 4) { pollT = 0; poll(); if (weekOf(clock()) != week) goals_(); }
  if ((saveT += dt) > 60 && !social.out) saveT = 0, save();
  const double now_ = clock();
  for (size_t i = 0; i < dues.size(); i++) if (now_ >= dues[i].at) {
    const Due d = dues[i];
    dues.erase(dues.begin() + (long)i--);
    if (d.who[0] == '#') { if (!people.banned(d.who.substr(1)) && !people.muted(d.who.substr(1)) && !social.hush) social.channel.push_back({d.who.substr(1), d.text}); continue; }
    if (!mate(d.who)) continue;
    talk.push_back({d.who, d.text, now_, false});
    unread++; calls += named(lowered(d.text), profile.name); dirty = true;
  }
  while (talk.size() > 90) talk.pop_front();
  // ---- the others, among themselves
  if ((warT -= dt) <= 0) {
    warT = soon(50, 130, rng);
    const int a = rng.i(0, (int)all.size() - 1);
    if (get(a) && a != ours) for (int k = 0; k < 20; k++) { const int b = rng.i(0, (int)all.size() - 1); if (b == a || b == ours || !get(b) || std::abs(all[(size_t)a].rating - all[(size_t)b].rating) > 190) continue; simulate(all[(size_t)a], all[(size_t)b], now_, false); break; }
  }
  auto stray = [&](int from) { for (int i = 0; i < 60; i++) { const std::string& n = people.names[(size_t)rng.i(0, (int)people.names.size() - 1)]; if (of(n) < 0 && !people.banned(n) && people.level(n) >= from && !sent.count(n) && std::none_of(asks.begin(), asks.end(), [&](const Ask& q) { return q.name == n; }) && (i > 40 || social.where(n) != Social::AWAY)) return n; } return std::string(); };
  if ((moveT -= dt) <= 0 && !people.names.empty()) {
    moveT = soon(70, 170, rng);
    Clan& c = all[(size_t)rng.i(0, (int)all.size() - 1)];
    if (!c.name.empty() && (c.id != ours || rank() < OFFICER)) {
      if (rng.chance(0.55f) && (int)c.men.size() < c.most()) { if (const std::string n = stray(1); !n.empty()) { enter(c, n); if (c.id == ours) report(c, 0, n + " joined"), react(IN_SEEN, 1, 4, n, 0, n); } }
      else if (c.men.size() > 7) { const ClanMan m = c.men[(size_t)rng.i(1, (int)c.men.size() - 1)]; if (!m.name.empty() && m.rank < OFFICER) { leaveOut(m.name); if (c.id == ours) report(c, 0, m.name + " left"), react(OUT_SEEN, 1, 4, m.name); } }
    }
  }
  Clan* c = mine();
  if (!c) {
    if (askedT > 0 && asked >= 0 && now_ >= askedT) {
      const Clan* o = get(asked);
      const int id = asked;
      asked = -1;
      const float kd = profile.st.kills / (float)std::max(1, profile.st.deaths);
      if (o && (int)o->men.size() < o->most() && (isGM(profile.name) || rng.chance(clampv(0.55f + 0.02f * (profile.level() - o->from) + (kd > 1.6f ? 0.25f : kd < 0.7f ? -0.2f : 0), 0.2f, 0.96f)))) {
        enter(all[(size_t)id], ""); report(all[(size_t)id], 0, profile.name + " joined"); tell("You are in " + all[(size_t)id].name + " now"); react(IN_SEEN, 3, 3, profile.name); save();
      } else if (o) tell(o->name + " turned you down");
    }
    if ((offerT -= dt) <= 0) {
      offerT = soon(240, 560, rng);
      if (offers.size() < 2) for (int i = 0; i < 20; i++) { const Clan* o = get(rng.i(0, (int)all.size() - 1)); if (!o || (int)o->men.size() >= o->most() || profile.level() < o->from || std::any_of(offers.begin(), offers.end(), [&](const Offer& q) { return q.clan == o->id; })) continue; offers.push_back({o->id, o->master(), now_}); tell(o->name + " invites you to their clan"); dirty = true; break; }
    }
    return;
  }
  // ---- ours
  for (auto it = sent.begin(); it != sent.end();) {
    if (now_ < it->second) { ++it; continue; }
    const std::string n = it->first;
    it = sent.erase(it);
    dirty = true;
    const Clan* o = clanOf(n);
    const ClanMan* m = o ? o->man(n) : nullptr;
    float p = social.bond(n) == FRIENDS ? 0.95f : !o ? 0.74f : m && m->rank == MASTER ? 0.04f : 0.24f + 0.03f * (c->level() - o->level());
    if (isGM(profile.name)) p += 0.12f;
    if ((int)c->men.size() < c->most() && rng.chance(p)) { enter(*c, n); c = mine(); tidy(*c); report(*c, 0, n + " joined"); tell(n + " is in your clan now"); line(IN_SAYS, n, soon(2, 5, rng)); react(IN_SEEN, 2, 6, n, 0, n); }
    else tell(n + " does not want to join your clan");
  }
  if (rank() >= OFFICER && c->entry < 2 && (askT -= dt) <= 0 && !people.names.empty()) {
    askT = c->men.size() < 8 ? soon(40, 110, rng) : soon(110, 320, rng);
    if ((int)(c->men.size() + asks.size()) < c->most() && asks.size() < 5) if (const std::string n = stray(c->from); !n.empty()) {
      if (c->entry == 0) { enter(*c, n); c = mine(); tidy(*c); report(*c, 0, n + " joined"); tell(n + " joined your clan"); line(IN_SAYS, n, soon(2, 5, rng)); react(IN_SEEN, 1, 6, n, 0, n); }
      else { asks.push_back({n, now_}); tell(n + " wants to join your clan"); dirty = true; }
    }
  }
  // (one who is only in it: the others see to it, and see what he does)
  if (rank() < OFFICER) {
    if ((soloT -= dt) <= 0) { soloT = soon(420, 900, rng); if (const int f = foe(rng); f >= 0) simulate(*c, all[(size_t)f], now_, true); }
    if (ClanMan* us = c->man(""); us && ((us->rank == ROOKIE && us->gave > 250000) || (us->rank == MEMBER && us->gave > 2500000))) { us->rank = (ClanRank)(us->rank + 1); const std::string r = CLAN_RANKS[us->rank]; tidy(*c); report(*c, 1, profile.name + " is " + (r == "Officer" ? "an " : "a ") + lowered(r) + " now"); tell("You are " + std::string(r == "Officer" ? "an officer" : "a member") + " of " + c->name + " now"); react(UP_SEEN, 2, 4, profile.name); }
  }
  if ((talkT -= dt) <= 0) { talkT = soon(45, 150, rng); chatter(); }
}

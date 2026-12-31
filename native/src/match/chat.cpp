#include "chat.h"
#include "bots.h"

static constexpr float GAP = 3.4f, OWN_GAP = 16;
Nature natureOf(const std::string& n) {
  const u32 h = hashU32((u32)hashStr(n) ^ 0x6d2b79f5u) % 100;
  return h < 20 ? GLAZES : h < 41 ? TRASHES : h < 57 ? BAITS : h < 73 ? CHALLENGES : h < 83 ? PICKS : CHILLS;
}
bool isGM(const std::string& n) { return n.find("[GM]") != std::string::npos; }
std::string Chat::of_(const char* what, const Player& p) const { return what + std::to_string((int)natureOf(p.name)); }
// {n} whom it is about, {k} how many
static const struct { const char* what; std::vector<const char*> say; } MORE[] = {
  // ---- to each other
  {"dare", {"1v1 me {n}", "{n} ffa after this, just us", "bet you cant do that twice {n}", "{n} come find me again", "next one is mine {n}, watch", "{n} no nades no camping, you and me"}},
  {"bait", {"{n} is this your first day", "uninstall and get the money back {n}", "my grandma moves better {n}", "{n} was that your monitor turned off", "thanks for the free kill {n}", "{n} you can shoot back you know", "is {n} a bot lol"}},
  {"bit", {"im on 20 fps shut up {n}", "you got ONE kill {n} relax", "check the board {n}", "talk when youre positive {n}", "why are you typing, i was reloading", "ok {n} now im coming for you"}},
  {"cooking", {"{n} is cooking", "ok {n} we see you", "{n} is on {k}, somebody do something", "{n} different breed", "{k} for {n} holy", "gotta respect {n} right now"}},
  // ---- a game master is in it
  {"gmHere0", {"NO WAY {n} is in here", "yo {n} big fan", "best gm in my lobby lets go", "im on {n} side no matter what"}},
  {"gmHere1", {"gm in here, free kills", "red tag, easy target", "{n} im coming for you first", "gm in the lobby and still gonna lose"}},
  {"gmHere2", {"dont kill {n} or you get banned lol", "who invited the gm", "everyone let {n} win", "{n} is this a wellness check"}},
  {"gmHere3", {"{n} you and me this match", "first one to drop the gm wins", "{n} meet me in the middle"}},
  {"gmHere4", {"{n} fix the spawns while youre here", "gm here, take notes on this map pls"}},
  {"gmHere5", {"hey {n}", "o7 {n}", "gm in here, act normal", "hi {n} gl"}},
  {"gmBy0", {"honoured to die to {n}", "worth it, that was {n}", "killed by the goat", "{n} is just built different", "nice shot {n}!!"}},
  {"gmBy1", {"gm aimbot confirmed", "fuck off {n}", "tag buff is real", "{n} abusing powers lol", "lucky ass gm", "give me the tag and i hit that too"}},
  {"gmBy2", {"reported {n} to {n}", "gm hacks", "do i get my kd back if i ask nicely", "ban yourself {n}", "is there a gm for the gm"}},
  {"gmBy3", {"again {n}. again", "ok gm run that back", "1v1 {n} no tag", "that was one. first to 10 {n}"}},
  {"gmBy4", {"you were not even looking at me {n}", "bad angle but it worked i guess", "should have been a headshot {n}"}},
  {"gmBy5", {"gg {n}", "fair", "nice one {n}", "ok that was clean"}},
  {"gmGot0", {"im so sorry {n}", "{n} i didnt mean to!!", "my finger slipped {n}, still the goat", "forgive me {n}"}},
  {"gmGot1", {"gm down lol", "sit down {n}", "tag didnt help huh", "GET FUCKED {n}", "red name on the floor", "ban this {n}"}},
  {"gmGot2", {"am i banned now", "please dont ban me {n}", "screenshotting that kill", "i can put this on my cv", "someone tell {n} the respawn button works"}},
  {"gmGot3", {"1-0 {n}", "told you {n}", "that counts {n}. thats one", "{n} rematch? thought so"}},
  {"gmGot4", {"you peeked too wide {n}", "you reloaded at the wrong time {n}", "check your corners {n}"}},
  {"gmGot5", {"sorry {n} lol", "got the gm, wow", "gg {n}", "no hard feelings {n}"}},
  {"gmSays0", {"{n} is so right", "listen to him", "W gm", "yes sir", "love you {n}"}},
  {"gmSays1", {"less typing more aiming {n}", "nobody asked {n}", "typing gm = free kill", "cool story {n}", "say it when youre top of the board"}},
  {"gmSays2", {"is that an order", "ban me then", "{n} is typing while we play lol", "screenshotted"}},
  {"gmSays3", {"come say it to my face {n}", "prove it {n}", "bet. find me"}},
  {"gmSays4", {"ok but the spawns", "chat is not the objective {n}", "typo {n}"}},
  {"gmSays5", {"lol", "o7", "ok {n}", "haha", "true"}},
  {"gmCalm0", {"you heard {n}", "respect the tag"}}, {"gmCalm1", {"ok ok", "fine", "wasnt even bad"}}, {"gmCalm2", {"wasnt me", "who snitched", "i was joking"}},
  {"gmCalm3", {"ok ill talk with my gun then", "fine"}}, {"gmCalm4", {"about time", "thank you {n}"}}, {"gmCalm5", {"sorry {n}", "o7", "all good"}},
  {"gmEyes0", {"{n} is watching me im shaking", "hi {n}!! watch this", "gm on my screen lets gooo"}},
  {"gmEyes1", {"why is the gm watching me", "{n} go watch someone worse", "enjoy the show {n}"}},
  {"gmEyes2", {"im legit i swear", "gm watching, turning it off lol jk", "{n} its just good gaming chair"}},
  {"gmEyes3", {"watch and learn {n}", "take notes {n}", "come in and stop me {n}"}},
  {"gmEyes4", {"{n} tell me what im doing wrong", "dont judge the aim today {n}"}},
  {"gmEyes5", {"hi {n}", "oh no the gm is looking", "act normal act normal"}},
  {"helped", {"ty {n}", "thanks doc", "{n} you legend", "good medic", "back up, ty", "love a medic who actually revives", "saved me {n}"}},
  {"us0", {"fr", "so true", "W"}}, {"us1", {"nobody asked {n}", "less typing {n}", "ok {n}"}}, {"us2", {"is {n} ok", "thats what a bot would say"}}, {"us3", {"prove it {n}", "come at me {n}"}}, {"us4", {"eh not really", "source?"}}, {"us5", {"lol", "yeah", "haha true"}},
};
void Chat::load(const Json& w, const std::string& map) {
  lines.clear(); team.clear(); hot.clear(); places.clear();
  const Json& l = w["lines"];
  for (size_t i = 0; i < l.keys.size(); i++) for (auto& s : l.v[i].list()) lines[l.keys[i]].push_back(s.str());
  for (auto& q : MORE) { for (auto* s : q.say) lines[q.what].push_back(s); if (!std::strncmp(q.what, "gm", 2)) hot.insert(q.what); }
  for (const char* q : {"dare", "bait", "bit", "cooking"}) hot.insert(q);
  for (auto& s : w["team"].list()) team.insert(s.str());
  team.insert("helped");
  for (auto& s : w["sore"].list()) hot.insert(s.str());
  for (auto& p : w["places"][map].list()) places.push_back({p[0].f(), p[1].f(), p[2].f(), p[3].f(), p[4].str()});
}
void Chat::begin(Match* match) { m = match; queue.clear(); nemesis.clear(); of.assign(128, {}); said = 0; seenT[0] = seenT[1] = -9; rng = Rng(match->def.seed + 5); ticks = 0; calmT = -9; eyesT = -99; met = false; }
std::string Chat::place(vec3 p) const {
  for (auto& q : places) if (p.x >= q.x0 && p.x <= q.x1 && p.z >= q.z0 && p.z <= q.z1) return p.y > (m->def.map->country() ? m->def.map->groundAt(p.x, p.z) : m->level()) + 2.4f ? "upstairs " + q.name : q.name;
  return "";
}
std::string Chat::gun(const Player& p) const {
  const GunDef* d = guns.of(p.held().item);
  if (!d) return "gun";
  std::string n = d->name;
  bool keep = false;
  for (size_t i = 0; i < n.size(); i++) if (std::isdigit((u8)n[i]) || (i && std::isupper((u8)n[i]) && std::isupper((u8)n[i - 1]))) keep = true;
  if (!keep) for (auto& c : n) c = (char)std::tolower((u8)c);
  return n;
}
// (nobody types out all of a name: the word in it)
std::string Chat::shorter(const std::string& s) {
  size_t best = 0, n = 0;
  for (size_t i = 0; i < s.size();) { size_t j = i; while (j < s.size() && std::isalpha((u8)s[j]) && (j == i || !(std::isupper((u8)s[j]) && std::islower((u8)s[j - 1])))) j++; if (j - i >= 4 && j - i > n) best = i, n = j - i; i = std::max(i + 1, j); }
  std::string o = n ? s.substr(best, n) : s;
  for (auto& c : o) c = (char)std::tolower((u8)c);
  return o.substr(0, 12);
}
float Chat::sore(const Player& p) const { return std::min(0.5f, (float)((p.id * 5011) % 89) / 89 * 0.25f + std::max(0, p.deaths - p.kills) * 0.04f); }

bool Chat::say(Player* p, const char* what, const Words& w, float odds, std::function<bool()> still) {
  if (!on || !p || !p->bot) return false;
  bool h = hot.count(what) > 0;
  // (a game master has told them to stop it)
  if (h && m->time < calmT && std::strncmp(what, "gm", 2) && std::strcmp(what, "cooking")) return false;
  Of& o = of[p->id];
  if (queue.size() > (h ? 5u : 3u) || m->time < o.talkT - (h ? OWN_GAP * 0.7f : 0)) return false;
  // (how much of a talker it is: always the same one)
  float talks = 0.25f + (float)((p->id * 7919) % 97) / 97 * 1.1f;
  if (rng.f() > odds * talks) return false;
  auto it = lines.find(what);
  if (it == lines.end()) return false;
  std::vector<const std::string*> can;
  for (auto& s : it->second) if (!(s.find("{p}") != std::string::npos && w.p.empty()) && s != o.last) can.push_back(&s);
  if (can.empty()) return false;
  const std::string& line = *can[(size_t)rng.i(0, (int)can.size() - 1)];
  o.last = line;
  o.talkT = m->time + OWN_GAP * (0.6f + rng.f());
  std::string t;
  for (size_t i = 0; i < line.size(); i++) {
    if (line[i] == '{' && i + 2 < line.size() && line[i + 2] == '}') { char c = line[i + 1]; t += c == 'n' ? (isGM(w.n) ? w.n : shorter(w.n)) : c == 'p' ? w.p : c == 'g' ? w.g : c == 'k' ? std::to_string(w.k) : c == 'h' ? std::to_string(w.h) : ""; i += 2; }
    else t += line[i];
  }
  // (its manner: a capital and a full stop, all small, shouting)
  int manner = p->id % 7;
  if (manner == 0) { t[0] = (char)std::toupper((u8)t[0]); if (!std::strchr(".!?", t.back())) t += '.'; }
  else if (manner == 3 && rng.f() < 0.35f) for (auto& c : t) c = (char)std::toupper((u8)c);
  double at = std::max(said + GAP, m->time + 0.7 + t.size() * (0.045f + rng.f() * 0.03f));
  said = at;
  queue.push_back({p->id, t, team.count(what) > 0, at, std::move(still)});
  return true;
}
Player* Chat::one(int t, const std::function<bool(Player&)>& f) {
  std::vector<Player*> l;
  for (auto& p : m->pl) if (p.used && p.bot && (t < 0 || p.team == t) && p.shotT > 2 && p.hurtT > 2 && (!f || f(p))) l.push_back(&p);
  return l.empty() ? nullptr : l[(size_t)rng.i(0, (int)l.size() - 1)];
}
void Chat::tick() {
  if (!m) return;
  while (!queue.empty() && queue.front().at <= m->time) {
    Line q = std::move(queue.front());
    queue.pop_front();
    Player& p = m->pl[q.who];
    if (q.still && !q.still()) continue;
    // (fighting: it has no hand free. It is let go)
    if (p.alive && p.shotT < 1.2f) continue;
    m->say(p, q.text, q.team && m->def.mode != M_FFA);
  }
  if (++ticks % 10 || m->phase == Match::OVER) return;
  if (!met && m->time > 2.5) for (auto& p : m->pl) if (p.used && p.admin && p.alive) {
    met = true;
    Words w;
    w.n = p.name;
    for (int k = 0, n = 0; k < 9 && n < 3; k++) if (Player* q = one(-1); q && say(q, of_("gmHere", *q).c_str(), w, 3)) n++;
  }
  for (auto& p : m->pl) {
    if (!p.used || !p.bot) continue;
    Of& o = of[p.id];
    if (!p.alive) { o.stoodT = m->time; o.stood = p.p; continue; }
    if (dist(o.stood, p.p) > 5) { o.stood = p.p; o.stoodT = m->time; }
    if (m->time < o.talkT) continue;
    int foe = m->foeOf(p.id);
    if (foe != NOONE && foe != o.calledFoe) {
      o.calledFoe = foe;
      if (m->def.mode == M_FFA || m->time - seenT[p.team & 1] < 9) continue;
      Player& f = m->pl[foe];
      int k = 0;
      for (auto& q : m->pl) if (q.used && q.alive && m->foes(p, q) && dist(q.p, f.p) < 9) k++;
      Words w;
      w.p = place(f.p); w.k = k;
      if (!w.p.empty() && say(&p, k > 1 ? "seeMany" : "see", w, 0.5f)) seenT[p.team & 1] = m->time;
    } else if (p.hp < 40 && p.hurtT > 1 && !o.toldHurt) { o.toldHurt = true; int id = p.id; Words w; w.h = (int)std::ceil(p.hp); if (m->def.mode != M_FFA) say(&p, "hurt", w, 0.35f, [this, id] { return m->pl[id].alive && m->pl[id].hp < 60; }); }
    else if (p.hp > 80) o.toldHurt = false;
  }
}
void Chat::fell(Player& p, Player* by, bool head, bool blast) {
  if (!m) return;
  of[p.id].runs = 0;
  if (by && by->id != p.id) of[by->id].runs++;
  if (!by) return;
  if (by->id == p.id) { say(&p, "self", {}, 0.6f); return; }
  Words v;
  v.n = by->name; v.g = gun(*by); v.p = place(by->p);
  int &times = nemesis[(u32)p.id << 16 | (u32)by->id], id = by->id;
  times++;
  double sat_ = m->time - of[by->id].stoodT;
  float s = sore(p), d = dist(p.p, by->p);
  // (a game master, on either end of it: that is worth more than anything else about it)
  const Nature his = natureOf(p.name), theirs = natureOf(by->name);
  if (by->admin && rng.f() < 0.8f && say(&p, of_("gmBy", p).c_str(), v, 1.6f)) return;
  if (p.admin) { Words w; w.n = p.name; if (rng.f() < 0.85f && say(by, of_("gmGot", *by).c_str(), w, 2)) return; }
  if (int r = of[id].runs; r == 5 || r == 8 || r == 12) {
    Words w;
    w.n = by->name; w.k = r;
    Player* q = one(-1, [&](Player& x) { return x.id != id && natureOf(x.name) == GLAZES; });
    if (!q) q = one(-1, [&](Player& x) { return x.id != id; });
    if (say(q, "cooking", w, 1.3f)) return;
  }
  if (theirs == BAITS && by->bot && rng.f() < 0.3f) { Words w; w.n = p.name; if (say(by, "bait", w, 0.7f)) { say(&p, "bit", v, 0.8f, [this] { return m->phase != Match::OVER; }); return; } }
  auto answer = [&] { Words w; w.n = p.name; w.k = std::max(1, of[id].runs); say(by, "back", w, 0.35f, [this] { return m->phase != Match::OVER; }); };
  if (p.aliveT < 5 && say(&p, "spawned", v, 0.55f + s)) answer();
  else if (sat_ > 9 && say(&p, "camped", v, 0.55f + s)) answer();
  else if (times >= 3 && say(&p, "again", v, 0.5f)) times = 0;
  else if (his == CHALLENGES && rng.f() < 0.35f && say(&p, "dare", v, 0.7f)) answer();
  else if (blast && say(&p, "nades", v, 0.3f + s)) {}
  else if (rng.f() < 0.3f + s && say(&p, "rage", v, 0.45f)) answer();
  else if (by->hp < 35 && by->alive) say(&p, "diedHurt", v, 0.6f, [this, id] { return m->pl[id].alive && m->pl[id].hp < 60; });
  else if (d > 45) say(&p, "diedFar", v, 0.35f);
  else if (!v.p.empty()) say(&p, "died", v, 0.45f, [this, id] { return m->pl[id].alive; });
  // ...and whoever did it
  Words w;
  w.n = p.name; w.p = place(p.p); w.k = of[id].runs;
  int& back = nemesis[(u32)by->id << 16 | (u32)p.id];
  if (back >= 2 && say(by, "pay", w, 0.6f)) back = 0;
  else if (by->multi == 2) say(by, "double", w, 0.35f);
  else if (w.k >= 5 && w.k % 5 == 0) say(by, "spree", w, 0.7f);
  else if (rng.f() < 0.4f && say(by, "gloat", w, 0.14f)) {}
  else if (head) say(by, "head", w, 0.16f);
  else say(by, w.p.empty() ? "got" : "gotAt", w, 0.16f);
}
void Chat::helped(Player& p, Player& by) { if (!m) return; Words w; w.n = by.name; int id = p.id; say(&p, "helped", w, by.bot ? 0.45f : 1.5f, [this, id] { return m->pl[id].alive; }); }
void Chat::round(int won) { for (int t : {0, 1}) say(one(t), t == won ? "won" : "lost", {}, 0.55f); }
void Chat::armed(Player* p, const std::string& where) {
  Words w;
  w.p = where;
  if (p) say(p->bot ? p : one(p->team, [](Player& q) { return q.alive; }), "set", w, 1.2f);
  say(one(m->attackers ^ 1, [](Player& q) { return q.alive; }), "goCut", w, 1, [this] { return m->bomb.s == Match::Bomb::ARMED; });
}
void Chat::hands(Player& p, bool arming) { Words w; w.p = place(p.p); int id = p.id; say(&p, arming ? "arming" : "cutting", w, 1.1f, [this, id] { return m->pl[id].alive; }); }
void Chat::dropped(vec3 at) { Words w; w.p = place(at); say(one(m->attackers), "dropped", w, 0.9f, [this] { return m->bomb.s == Match::Bomb::LIES; }); }
void Chat::alone(int t, int left) {
  Player* last = nullptr;
  for (auto& p : m->pl) if (p.used && p.team == t && p.alive) last = &p;
  if (!last || !left) return;
  Words w;
  w.k = left; w.n = last->name;
  int id = last->id;
  if (last->bot) say(last, "last", w, 0.8f, [this, id] { return m->pl[id].alive; });
  else say(one(t, [](Player& q) { return !q.alive; }), "lastMate", w, 1.2f, [this, id] { return m->pl[id].alive; });
}
void Chat::front(int team, const std::string& letter) {
  Words w;
  w.p = letter;
  if (rng.chance(0.7f)) say(one(team), "front", w, 1.2f); else say(one(team ^ 1), "frontlost", w, 1.2f);
}
void Chat::over() { for (int i = 0; i < 3; i++) say(one(-1), "over", {}, 0.9f); }
void Chat::hear(Player& from, const std::string& t) {
  std::string s = t;
  for (auto& c : s) c = (char)std::tolower((u8)c);
  auto has = [&](std::initializer_list<const char*> l) { for (auto* q : l) { size_t a = s.find(q); if (a != std::string::npos && (a == 0 || !std::isalpha((u8)s[a - 1])) && (a + std::strlen(q) >= s.size() || !std::isalpha((u8)s[a + std::strlen(q)]))) return true; } return false; };
  Words w;
  w.n = from.name; w.k = 5;
  if (from.admin) {
    const bool calm = has({"chill", "stop", "mute", "ban", "banned", "warn", "warning", "behave", "enough", "quiet", "relax", "calm", "toxic", "kick"});
    if (calm) { calmT = m->time + 100; std::erase_if(queue, [](const Line& q) { return !q.team; }); }
    int n = 0;
    // (whoever he has named answers first)
    for (auto& p : m->pl) if (p.used && p.bot && n < 1 && s.find(shorter(p.name)) != std::string::npos) n += say(&p, of_(calm ? "gmCalm" : "gmSays", p).c_str(), w, 9);
    const int many = calm ? 3 : 2;
    for (int k = 0; k < 12 && n < many; k++) if (Player* p = one(-1)) n += say(p, of_(calm ? "gmCalm" : "gmSays", *p).c_str(), w, 5);
    return;
  }
  const char* what = has({"hi", "hey", "yo", "hello", "sup"}) ? "hello" : has({"nice", "good shot", "ns", "gj", "good job", "wp"}) ? "well" : has({"gg"}) ? "over" : has({"fuck", "shit", "bitch", "ass", "trash", "noob", "suck", "camp", "camper", "ez"}) ? "back" : nullptr;
  Player* p = one(-1);
  if (!p) return;
  if (what) say(p, what, w, 4); else if (rng.f() < 0.65f) say(p, of_("us", *p).c_str(), w, 4);
}
void Chat::watched(int who) {
  if (!m || who < 0 || who >= (int)m->pl.size() || m->time - eyesT < 20) return;
  Player& p = m->pl[who];
  Words w;
  for (auto& q : m->pl) if (q.admin) w.n = q.name;
  if (w.n.empty() || !p.bot) return;
  if (say(&p, of_("gmEyes", p).c_str(), w, 1.3f)) eyesT = m->time;
}

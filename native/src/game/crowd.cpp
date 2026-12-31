#include "crowd.h"
#include "play.h"
#include "social.h"

Crowd crowd;
// {n} us, {k} the number, {p} whoever it was
using Bank = std::vector<const char*>;
static const Bank SAYS[Crowd::WHATS][2] = {     // those who find fault; those who praise
  {{"lets see if {n} is any good", "came to see what the tag is about", "ok {n}, impress me", "here for the misses", "ive heard things. bad things"},
   {"front row for {n}", "came to watch the goat", "{n} pov lets go", "finally got a spot, hi {n}", "taking notes from {n} today"}},
  {{"he was half dead already", "took you long enough", "that guy was asleep", "my grandma hits that", "ok one. do it again", "slow but fine"},
   {"clean", "too good", "{n} is him", "how do you even do that", "easy for {n}", "that was so smooth", "goat"}},
  {{"lucky head", "you were aiming at the chest admit it", "even a broken clock", "no way that was on purpose"},
   {"RIGHT IN THE HEAD", "head hunter {n}", "one tap lets gooo", "that flick omg", "aim is unreal"}},
  {{"{k} and i still have notes", "ok {k} is decent. decent", "{k} in a row, against who though", "calm down its only {k}"},
   {"{k} IN A ROW", "{k}!! somebody stop {n}", "{n} is cooking, {k} already", "{k}. this is why he has the tag", "clip that, {k} straight"}},
  {{"LMAO", "gm down", "{p} just dropped the gm", "why would you peek that", "saw that coming from here", "{p} didnt even try", "and thats a red tag on the floor", "check your corners man"},
   {"unlucky {n}", "{p} got so lucky there", "lag for sure", "you had him", "shake it off {n}", "nt nt", "next one is yours"}},
  {{"reloading with {k} left, classic", "you had {k} rounds left. why", "stop reloading after every shot", "{k} bullets left and he reloads. every time"},
   {"always topped up, smart", "safe reload, good habit"}},
  {{"{k} percent accuracy btw", "the wall is dead, well done", "are you shooting at the birds", "{k} percent. im counting", "spray and pray huh"},
   {"suppressing fire, i see the vision", "warming up, dont worry {n}"}},
  {{"is he lost", "you can walk faster than that", "this is why i mute gms", "i would have pushed", "wrong way {n}", "whats the plan here exactly", "do something"},
   {"look at that positioning", "learning so much right now", "so patient", "best gm we ever had", "{n} makes it look easy", "i could watch this all day"}},
  {{"less typing more shooting", "he reads chat instead of the map", "oh he talks", "focus", "you typed that and somebody walked past you"},
   {"HE ANSWERED", "hi {n}!!", "gm noticed us", "love you {n}", "best gm fr"}},
  {{"seen enough", "ok im bored", "going to watch someone good"},
   {"gtg, ggs {n}", "have to eat, keep cooking {n}"}},
};

void Crowd::begin(bool o) {
  here.clear(); dues.clear(); seen.clear();
  on = o; t = 0; since = 99; saidT = -9;
  rng = Rng((u64)(now() * 1000) + 11);
  most = rng.i(3, 7);
  nextCome = rng.f(5, 12); nextQuiet = rng.f(35, 60);
}
void Crowd::say(One& o, What w, int n, const std::string& by, double in) {
  const Bank& b = SAYS[w][o.fan];
  const char* s = nullptr;
  for (int k = 0; k < 10; k++) { s = b[(size_t)rng.i(0, (int)b.size() - 1)]; if (std::find(lately.begin(), lately.end(), s) == lately.end()) break; }
  lately.push_back(s);
  if (lately.size() > 24) lately.pop_front();
  std::string out;
  for (size_t i = 0; s[i]; i++) {
    if (s[i] != '{' || !s[i + 1] || s[i + 2] != '}') { out += s[i]; continue; }
    out += s[i + 1] == 'n' ? spoken(profile.name) : s[i + 1] == 'k' ? std::to_string(n) : by.empty() ? std::string("he") : called(by);
    i += 2;
  }
  dues.push_back({t + in, o.name, out});
  o.talkT = t + rng.f(12, 24);
  saidT = t + in;
}
void Crowd::tick(float dt, const std::vector<Player>& in, std::deque<ChatLine>& chat) {
  if (!on) return;
  t += dt; since += dt;
  // ---- one comes: out of the lobby, and none who plays in it
  if (t > nextCome) {
    nextCome = t + rng.f(9, 34);
    if ((int)here.size() < most) for (int k = 0; k < 30 && !social.here.empty(); k++) {
      const std::string& n = social.here[(size_t)rng.i(0, (int)social.here.size() - 1)];
      bool taken = std::any_of(here.begin(), here.end(), [&](const One& o) { return o.name == n; }) || std::any_of(in.begin(), in.end(), [&](const Player& p) { return p.name == n; });
      if (taken) continue;
      One o;
      const Nature q = natureOf(n);
      o.name = n; o.fan = q == GLAZES || q == CHILLS; o.till = t + rng.f(120, 420);
      here.push_back(o);
      since = 0;
      if (std::find(seen.begin(), seen.end(), n) == seen.end()) seen.push_back(n);
      if (rng.chance(0.7f) && t - saidT > 3) say(here.back(), COMES, 0, "", rng.f(1.5f, 4));
      break;
    }
  }
  for (size_t i = 0; i < here.size(); i++) if (t > here[i].till) { if (rng.chance(0.5f)) say(here[i], LEAVES, 0, "", 0.1); here.erase(here.begin() + (long)i); since = 0; break; }
  if (t > nextQuiet) { nextQuiet = t + rng.f(28, 60); if (t - saidT > 12) sees(QUIET); }
  for (size_t i = 0; i < dues.size(); i++) {
    if (t < dues[i].at) continue;
    ChatLine c;
    c.name = dues[i].who; c.text = dues[i].text; c.watcher = true; c.level = people.level(c.name); c.xp = people.xpOf(c.name);
    chat.push_back(c);
    if (chat.size() > 40) chat.pop_front();
    dues.erase(dues.begin() + (long)i--);
  }
}
void Crowd::sees(What w, int n, const std::string& by) {
  if (!on || here.empty()) return;
  static const float ODDS[WHATS] = {0, 0.30f, 0.5f, 0.95f, 0.75f, 0.35f, 0.8f, 1, 1, 0};
  if (t - saidT < (w == ROW || w == DOWN ? 2.5 : 6) || !rng.chance(ODDS[w])) return;
  std::vector<One*> l;
  for (auto& o : here) if (t > o.talkT - (w == ROW || w == DOWN ? 14 : 0) && !(o.fan && (w == RELOAD || w == MISSES) && rng.chance(0.7f))) l.push_back(&o);
  if (l.empty()) return;
  One* a = l[(size_t)rng.i(0, (int)l.size() - 1)];
  say(*a, w, n, by, rng.f(1, 2.4f));
  // (and one of the others sees it another way)
  if (w != ROW && w != DOWN) return;
  for (One* b : l) if (b->fan != a->fan && rng.chance(0.5f)) { say(*b, w, n, by, rng.f(3.2f, 5.5f)); break; }
}
void Crowd::hears(const std::string& text) {
  if (!on || here.empty()) return;
  const std::string low = lowered(text);
  int said = 0;
  for (auto& o : here) if (named(low, o.name)) { say(o, HEARS, 0, "", rng.f(1.5f, 3)); said++; }
  for (int k = 0; k < 8 && said < 2; k++) { One& o = here[(size_t)rng.i(0, (int)here.size() - 1)]; if (o.talkT > t + 11) continue; say(o, HEARS, 0, "", rng.f(1.5f, 3) + said * 2.2); said++; }
}
std::vector<std::string> Crowd::were() const {
  std::vector<std::string> l;
  for (auto& o : here) l.push_back(o.name);
  return l;
}

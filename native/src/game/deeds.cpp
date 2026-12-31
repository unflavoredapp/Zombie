// What a game master does to the others - bans, mutes, gives VIP, says something to all - and what everybody makes of it.
#include "social.h"
#include "../base/log.h"
#include <ctime>

using Bank = std::vector<const char*>;
// {a} whom it has happened to, {m} the game master
static const Bank BAN_SEEN = {"LMAOOO {a} is GONE", "rip {a}", "W {m}", "the ban hammer is real", "{a} got deleted", "he had it coming", "NOOO not {a}", "holy he actually did it", "everyone act normal", "f for {a}", "{m} does not play around", "someone clip that", "bro said one thing too many", "ok im never typing again", "good. chat is clean now", "who is next lol", "i told him to stop", "{a} in shambles rn", "moment of silence for {a}"};
static const Bank BAN_ALL = {"FOREVER??", "forever is crazy", "he is never coming back", "{a} is making a new account rn", "that account had hours on it"};
static const Bank VIP_THANKS = {"WAIT WHAT", "NO WAY TY {m}", "OMG THANK YOU {m}", "{m} best gm ever i mean it", "look at my NAME", "im gold??? IM GOLD", "i will never log off again", "TYSM {m}", "screenshotting this"};
static const Bank VIP_SEEN = {"W {a}", "me next {m} pls", "how do i get that", "{a} is gold now, he will be unbearable", "what did {a} do for vip", "grats {a}", "favoritism smh", "{m} im right here", "the gold name looks so clean", "lucky", "{a} drop the secret", "i have been here for months and nothing", "ok {a} won the lottery", "jealous ngl", "{m} pick me next time"};
static const Bank VIP_LOST = {"{a} lost the gold LMAO", "back to normal with the rest of us {a}", "it was nice while it lasted {a}", "rip gold name", "welcome back to being poor {a}"};
static const Bank BACK_SAYS = {"im back", "i learned my lesson", "ty {m} wont happen again", "what did i miss", "longest wait of my life", "ok ill be nice now"};
static const Bank BACK_SEEN = {"HES BACK", "{a} is free", "welcome back {a}, behave", "{m} has mercy", "give it a day lol", "second chance arc"};
static const Bank MUTE_SEEN = {"{a} cant type LOL", "silence. finally", "{a} is typing... oh wait", "muted, lmao", "peace and quiet", "he is screaming into the void rn"};
static const Bank WARNED = {"my bad", "ok ok", "wasnt me", "sorry {m}", "i was joking", "understood"};
static const Bank WARN_SEEN = {"{a} is on thin ice", "ooooh", "last warning energy", "careful {a}", "{a} got a yellow card"};
static const Bank ROSE_SEEN = {"level {A} overnight huh {a}", "how is {a} level {A} now", "{m} can i get levels too", "that is one way to grind", "what {a} is level {A}??"};
static const Bank ALL_GOLD = {"EVERYONE IS GOLD", "WE ARE ALL VIP LETS GO", "{m} IS THE GOAT", "best day of this game", "is this real", "W W W W", "nobody log off", "TY {m}!!", "my name is GOLD", "greatest gm in history"};
static const Bank ALL_HEAR = {"heard", "yes sir", "ok {m}", "W announcement", "noted", "lets gooo", "everyone read that", "ok boss", "say less"};
static const Bank SHUT = {"we can talk again", "i was holding that in for so long", "freedom", "ok what did we miss"};
static const Bank BEGS = {"me me me", "{m} PLS", "pick me {m}", "i was here first", "who is getting vip??", "vip for one day pls, just one", "i will be so good {m}", "gold name would suit me", "dont give it to them, give it to me", "did someone say vip"};
constexpr double EVER = 9e9;

std::string lasts(double secs) {
  if (secs >= EVER / 2) return "forever";
  auto n = [](int k, const char* w) { return std::to_string(k) + " " + w + (k == 1 ? "" : "s"); };
  const int m = std::max(1, (int)std::ceil(secs / 60));
  return m >= 1440 ? n((m + 30) / 1440, "day") : m >= 60 ? n((m + 1) / 60, "hour") : n(m, "minute");
}
void Social::shout(int kind, const std::string& head, const std::string& text, bool wide) {
  Said s; s.text = text; s.system = true; s.big = kind;
  channel.push_back(s);
  if (wide) big = {kind, head, text}, bigT = 0;
  logf("gm: %s: %s", head.c_str(), text.c_str());
}
void Social::react(const Bank& bank, const std::string& whom, int many, double in) {
  std::vector<std::string> l{whom};
  std::vector<const char*> said_;
  for (int i = 0; i < many; i++) {
    const std::string w = somebody(-1, l);
    if (w.empty()) break;
    l.push_back(w);
    Part c; c.who[0] = whom;
    const char* s = fresh(bank);
    for (int k = 0; k < 9 && std::find(said_.begin(), said_.end(), s) != said_.end(); k++) s = bank[(size_t)rng.i(0, (int)bank.size() - 1)];
    said_.push_back(s);
    later(w, words(s, c), in);
    in += rng.f(0.5f, 2.6f);
  }
  nextLine = std::max(nextLine, t + in + 5);
}
void Social::reply(const Bank& bank, const std::string& who, double in) { Part c; c.who[0] = who; later(who, words(fresh(bank), c), in); }
void Social::beg() { react(BEGS, "", 5, 1.5); }
bool Social::may(const std::string& n) const { return !hush && !people.banned(n) && !people.muted(n); }

std::string Social::deed(Deed d, const std::string& n, double secs, const std::string& why) {
  if (!isGM(profile.name)) return "";
  const double now_ = clock(), till = secs >= EVER / 2 ? EVER : now_ + secs;
  const std::string by = profile.name, how = secs >= EVER / 2 ? "forever" : "for " + lasts(secs), because = why.empty() ? "" : ". Reason: " + why;
  auto quiet = [&](double s) { std::erase_if(dues, [](const Due& q) { return q.what == 2; }); calmT = std::max(calmT, t + s); };
  switch (d) {
    case BAN:
      people.of(n).ban = till; people.outs(); people.save();
      std::erase(here, n); at.erase(n);
      std::erase_if(dues, [&](const Due& q) { return q.who == n; });
      if (poker == n) poker.clear();
      if (kick) kick(n);
      quiet(150);
      shout(1, "BANNED", n + " was banned " + how + " by " + by + because);
      if (secs >= EVER / 2) react(BAN_ALL, n, 2, 1.5);
      react(BAN_SEEN, n, rng.i(6, 9), 1.2);
      missed(n);
      return n + " is banned " + how;
    case UNBAN:
      people.of(n).ban = 0; people.outs(); people.save();
      if (where(n) == AWAY) here.push_back(n);
      shout(3, "UNBANNED", by + " let " + n + " back in");
      reply(BACK_SAYS, n, 3); react(BACK_SEEN, n, 4, 1.5);
      return n + " may come back";
    case MUTE:
      people.of(n).mute = till; people.save();
      shout(1, "MUTED", n + " was muted " + how + " by " + by + because, false);
      react(MUTE_SEEN, n, 3, 1.5);
      return n + " is muted " + how;
    case UNMUTE: people.of(n).mute = 0; people.save(); shout(3, "UNMUTED", n + " can talk again", false); return n + " can talk again";
    case WARN:
      shout(1, "WARNING", by + " warned " + n + because, false);
      quiet(60); reply(WARNED, n, 2.5); react(WARN_SEEN, n, 3, 1.5);
      return "Warned " + n;
    case VIP: {
      people.vip(n, true, secs >= EVER / 2 ? 0 : till); people.save();
      shout(2, "NEW VIP", n + " got VIP " + how + " from " + by);
      if (where(n) != AWAY) reply(VIP_THANKS, n, 1.5), reply(VIP_THANKS, n, 9);
      react(VIP_SEEN, n, rng.i(5, 8), 2.2);
      if (where(n) != AWAY && bond(n) == NOTHING && rng.chance(0.4f)) dues.push_back({now_ + rng.f(12, 25), 3, n, ""});
      return n + " is VIP " + how;
    }
    case NOVIP: people.vip(n, false); people.save(); shout(1, "VIP TAKEN", by + " took VIP from " + n, false); react(VIP_LOST, n, 4, 1.5); return n + " is no VIP now";
    case LEVEL: {
      const int l = clampv((int)secs, 1, LEVELS);
      if (people.level(n) == l) return n + " is level " + std::to_string(l);
      people.of(n).xp = xpFor(l); people.save();
      shout(3, "LEVEL", by + " set " + n + " to level " + std::to_string(l), false);
      react(ROSE_SEEN, n, 2, 2);
      return n + " is level " + std::to_string(l);
    }
    case SAY: if (n.empty()) return "Type something first"; shout(2, "ANNOUNCEMENT", n); react(ALL_HEAR, "", 5, 2); return "Everybody has seen it";
    case VIPALL:
      for (auto& w : here) people.of(w).vip = 1, people.of(w).vipTill = secs >= EVER / 2 ? 0 : till;
      people.golden(); people.save(); quiet(0);
      shout(2, "VIP FOR EVERYBODY", by + " gave the whole lobby VIP " + how);
      react(ALL_GOLD, "", 10, 1);
      return "Everybody in the lobby is VIP";
    case GIFT: {
      const std::string w = somebody(-1, people.gold);
      return w.empty() ? "Nobody is here" : deed(VIP, w, secs);
    }
    case LOCK: hush = !hush; if (hush) quiet(0); shout(hush ? 1 : 3, hush ? "CHAT LOCKED" : "CHAT OPEN", hush ? "Only " + by + " can write now" : "Everybody can write again"); if (!hush) react(SHUT, "", 4, 1.5); return hush ? "Chat is locked" : "Chat is open";
    case RESET: return setBack(n, false);
    case RESTORE: return setBack(n, true);
    case WIPE: channel.clear(); std::erase_if(dues, [](const Due& q) { return q.what == 2; }); shout(3, "CLEARED", by + " cleared the chat", false); return "Chat cleared";
  }
  return "";
}
// what has run out
void Social::expire() {
  whine();
  const double now_ = clock();
  for (auto& n : std::vector<std::string>(people.gold)) if (const Soul s = people.soul(n); s.vipTill > 0 && now_ > s.vipTill) { people.vip(n, false); shout(3, "VIP OVER", "VIP of " + n + " has run out", false); if (where(n) != AWAY) react(VIP_LOST, n, 2, 3); }
  for (auto& n : std::vector<std::string>(people.out)) if (const Soul s = people.soul(n); s.ban <= now_) { people.of(n).ban = 0; people.outs(); if (where(n) == AWAY) here.push_back(n); shout(3, "BAN OVER", n + " may play again", false); reply(BACK_SAYS, n, 4); react(BACK_SEEN, n, 2, 3); }
}
std::vector<std::string> Social::playing() const { std::vector<std::string> l; for (auto& [n, r] : at) l.push_back(n); std::sort(l.begin(), l.end()); return l; }
// "/ban name 1d", "/vip name 7d", "/unban name"... written into the channel. False: it was not one of these
bool Social::order(const std::string& text) {
  if (text.size() < 2 || text[0] != '/' || !isGM(profile.name)) return false;
  std::vector<std::string> w;
  for (size_t i = 1; i <= text.size();) { size_t j = std::min(text.find(' ', i), text.size()); if (j > i) w.push_back(text.substr(i, j - i)); i = j + 1; }
  if (w.empty()) return false;
  const std::string c = lowered(w[0]);
  static const std::pair<const char*, Deed> C[] = {{"ban", BAN}, {"unban", UNBAN}, {"mute", MUTE}, {"unmute", UNMUTE}, {"vip", VIP}, {"unvip", NOVIP}, {"warn", WARN}, {"say", SAY}, {"clear", WIPE}, {"lock", LOCK}, {"vipall", VIPALL}, {"level", LEVEL}, {"reset", RESET}, {"restore", RESTORE}};
  for (auto& [word, d] : C) {
    if (c != word) continue;
    if (d == SAY) { deed(d, text.size() > 5 ? text.substr(5) : ""); return true; }
    if (d == WIPE || d == LOCK || d == VIPALL) { deed(d, "", 86400); return true; }
    std::string who;
    if (w.size() > 1) for (auto& n : people.names) if (lowered(n) == lowered(w[1])) who = n;
    if (who.empty()) { news.push_back(w.size() > 1 ? "Nobody is called " + w[1] : "Write a name after /" + c); return true; }
    double secs = d == MUTE ? 600 : 86400;
    if (w.size() > 2) { const double k = std::max(1, atoi(w[2].c_str())); const char u = (char)tolower((u8)w[2].back()); secs = d == LEVEL ? k : u == 'e' || u == 'r' ? EVER : k * (u == 'm' ? 60 : u == 'h' ? 3600 : 86400); }
    else if (d == LEVEL) { news.push_back("Write a level after the name"); return true; }
    deed(d, who, secs);
    return true;
  }
  news.push_back("There is no command /" + c);
  return true;
}

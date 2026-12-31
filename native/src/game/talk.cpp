// What they say back when somebody types: what it was about is looked for, and whoever answers does so in their own way. And what those say who have been
// set back to nothing.
#include "social.h"

using Bank = std::vector<const char*>;
using Keys = std::vector<const char*>;
// {a} who speaks, {b} another of them, {m} us, {U} {K} our level and kills to deaths, {g} their gun, {k} their kills to deaths; %t: what we typed, or a word of it
struct Topic { Keys keys; Bank kind, rude; };
static const std::vector<Topic> TOPICS = {
  // ---- are they real
  {{"are you a bot", "you a bot", "are you bots", "is this a bot", "yall bots", "you guys bots", "ai", "npc", "npcs"},
   {"beep boop, that is exactly what a bot would ask", "bro called the whole lobby npcs, thats actually hilarious", "if im a bot then why is my aim this bad"},
   {"calling people npcs with a {K} kd is crazy work", "you got outplayed so everyone is a bot now, thats copium", "npc behavior is typing that and thinking you ate"}},
  // ---- rows
  {{"shut up", "stfu", "shush", "be quiet", "stop talking", "nobody asked", "who asked"},
   {"dang ok, i was just talking", "alright alright i will let the gameplay do the yapping", "somebody woke up on the wrong side today"},
   {"make me, the chat box is free", "bro is malding over a text channel right now", "you typed that with your whole chest and nobody listened", "i live in your head rent free and the wifi is great"}},
  {{"ragebait", "rage bait", "bait", "baiting", "baited"},
   {"dont feed him, that is the most obvious bait i have seen today", "half this chat is ragebait and the other half falls for it", "i know its bait and i still want to reply, thats the sad part"},
   {"its only bait if it works, and look who is typing", "you bit so hard you took the hook, the line and the whole rod", "i would never ragebait you, you do it to yourself"}},
  {{"mad", "malding", "crying", "cry", "cope", "copium", "salty", "tilted", "crash out", "crashing out", "seething"},
   {"im not mad im just typing loudly", "take a breather man, its a game about toy soldiers", "somebody get this lobby a glass of water"},
   {"the only one crashing out in here is you and we are all watching", "that is a lot of copium for one message", "you say mad, i say im undefeated since breakfast"}},
  {{"ratio", "l take", "bad take", "wrong", "cap", "lying", "liar", "fake"},
   {"ok maybe that one was a bit of a reach", "no cap i have seen it with my own eyes", "let him cook, i want to see where this goes"},
   {"you cant ratio me, you have a {K} kd and three friends", "calling cap without proof is an L, sorry", "source? oh right, you made it up"}},
  {{"noob", "noobs", "trash", "bad", "suck", "sucks", "garbage", "ass", "dog", "dogwater", "clown", "bozo", "loser", "losers", "bum", "bums", "idiot", "stupid", "dumb", "mid", "washed", "weak", "terrible", "horrible", "worst"},
   {"that one actually hurt, im going to go sit in the training room", "ok but why did you have to say it in front of everyone", "we are all a little bit bad here, thats why its fun"},
   {"coming from a {K} kd that is almost a compliment", "you talk like you top frag but i have seen your scoreboard", "say that again after you hit more than two bullets in a row", "%t? bro is describing his own gameplay", "thats crazy because {b} told me the exact same thing about you", "big words for somebody i had to spectate out of pity"}},
  {{"hacker", "hackers", "hacking", "cheater", "cheaters", "cheating", "aimbot", "wallhack", "walls", "esp"},
   {"i thought so too, then i saw his replay and he is just built different", "if somebody is cheating just report it, the gm is right there", "i swear somebody shot me through a wall that wasnt even broken yet"},
   {"everybody is a cheater when you reload in the open, i get it", "its called aim, you should download it sometime", "he isnt hacking, you walked past him twice"}},
  {{"1v1", "duel", "fight me", "beat me", "beat you", "challenge", "square up"},
   {"i will watch that one with popcorn", "put me in the room as referee please", "i would play you but my confidence is already low today"},
   {"make the room and stop writing essays about it", "first to ten, {g} only, and no crying when its over", "you would need a second monitor just to see me coming", "bet, and the loser has to change his name"}},
  // ---- the game
  {{"vip", "gold name", "golden name"},
   {"me please {m}, i would look so good with a gold name", "i have been nice all week {m}, just saying, vip would be cool", "vip for one day and i will carry your whole team", "give it to {b}, he has been asking since yesterday"},
   {"{b} would sell his whole family for a gold name", "if {b} gets vip before me i am uninstalling", "gold name wont fix that aim but ok", "watch everybody start being nice to {m} all of a sudden"}},
  {{"who is the best", "whos the best", "best player", "who is better", "whos better", "who is good", "top player", "goat"},
   {"honestly its {b} and its not even that close", "i would say {b}, that guy plays like he pays rent here", "you are up there {m}, but {b} has been cooking all week"},
   {"me, next question", "its me, then a big gap, then {b}", "definitely not {b}, i farm him every single day"}},
  {{"harrow"}, {"harrow is lowkey the best map, every window is a story", "i know every brick on harrow and i still die at the crossing"}, {"harrow is for people who are scared of open fields, there i said it", "if you like harrow you have never held an angle longer than two seconds"}},
  {{"meridian"}, {"meridian with a full lobby is peak, i wont hear otherwise", "the escalators on meridian have killed me more than any player"}, {"meridian is a camping simulator with nice lighting", "people only like meridian because they can sit in one corner all game"}},
  {{"stonewater", "valley", "conquest", "war", "60v60"}, {"stonewater with 120 people is the most fun i have had in months", "im always the guy who runs to the bridge and dies, every single time"}, {"stonewater is a walking simulator until somebody snipes you from another country", "half my conquest team was picking flowers last game, i swear"}},
  {{"update", "patch", "new map", "new gun", "new class", "season", "coming out", "when is the next", "nerf", "buff"},
   {"please tell me there is something new coming, im begging", "the last update was a W, i just want one more map", "if you buff the {g} i will personally thank you every day"},
   {"cant wait for the update that nerfs your excuses", "nerf the {g}? just say you keep dying to it", "every patch you people cry and every patch i still win"}},
  {{"spawn", "spawns", "lag", "laggy", "ping", "bug", "bugs", "bugged", "glitch", "broken", "fps", "crash", "crashed"},
   {"it did that to me yesterday too, i thought it was my pc", "i just restart when it does that and pray", "yeah i got spawned next to a guy with a rocket, that was fun"},
   {"the only thing lagging is your decision making", "blaming the game again, thats a classic", "it runs fine here, maybe its a you problem"}},
  {{"sniper", "snipers", "sniping", "camper", "campers", "camping", "camp"},
   {"i try to play sniper and then i panic at any distance", "a good sniper on your team is actually so nice to have"},
   {"snipers sit in one window for eight minutes and call it skill", "its not camping if you keep walking into it"}},
  {{"rocket", "rockets", "heavy", "claymore", "claymores", "betty", "betties", "launcher"},
   {"heavy is so much fun, i dont even care that i blow myself up", "i have never once seen a claymore before it was too late"},
   {"rocket users press one button and call it a highlight", "you died to a claymore because you sprint everywhere with your eyes closed"}},
  {{"gun", "guns", "weapon", "weapons", "loadout", "class", "attachment", "attachments", "camo", "camos", "rifle", "smg", "shotgun", "ak", "m4", "m4a1", "ak47", "mp5", "deagle"},
   {"i have been running the {g} all week and it feels so clean", "try the {g} with a grip, it changed my life a little bit", "any gun works if you stop reloading after every bullet"},
   {"the gun isnt the problem, trust me, i watched you play", "i could drop you with the starter pistol and a broken mouse", "{g} or nothing, everything else is for people who miss"}},
  {{"level", "lvl", "rank", "xp", "grind", "grinding", "dinar", "money", "rich", "broke"},
   {"the grind is real, i play two games and my evening is gone", "im so broke in this game that even my camo is second hand", "play with friends, the double xp carries you"},
   {"level {U} and still asking questions like its day one", "level doesnt matter when i drop you in every lobby", "imagine grinding that hard for a {K} kd"}},
  {{"i won", "we won", "easy win", "ez", "gg", "ggs", "carried", "top frag", "clutch", "clutched", "ace"},
   {"gg, that is a W, i saw the end of it", "clip it or it didnt happen", "lets go, somebody in here is actually winning today"},
   {"ez against who, a lobby full of level twos", "you got carried and you know it", "one good game and bro is writing his autobiography"}},
  {{"i lost", "we lost", "i died", "lost again", "losing", "my team", "teammates", "0 kills"},
   {"it happens man, the next one is yours", "my last team was also just four people admiring the walls", "unlucky, go again, never end on a loss"},
   {"its always the team and never you, right", "skill issue, and i say that with love", "you lost? shocking, somebody write that down"}},
  // ---- the rest of life
  {{"how are you", "how are yall", "hows everyone", "how is everyone", "how you doing", "hows it going", "how are you guys", "you good", "yall good", "how was your day"},
   {"im good, just lost three in a row and pretending it didnt happen", "cant complain, got snacks and a full lobby", "doing better now that you are here, how about you {m}?", "tired but i said one more game two hours ago"},
   {"i was great until i read chat", "better than your aim, thanks for asking", "winning, so pretty good, you?"}},
  {{"wyd", "what are you doing", "what are yall doing", "whats everyone doing", "what you doing", "whatcha doing", "what are you guys doing"},
   {"sitting in the lobby pretending im about to queue", "waiting for {b} to finish his food so we can play", "just reading chat, its better than tv tonight"},
   {"farming people like you, taking a short break", "watching {b} lose an argument, its beautiful", "thinking about how free the last lobby was"}},
  {{"food", "eat", "eating", "hungry", "pizza", "burger", "snack", "snacks", "dinner", "lunch", "breakfast", "chicken"},
   {"dont talk about food, i have not moved from this chair since noon", "cold pizza at the desk is a five star meal and i will not argue", "now im hungry, thanks a lot"},
   {"eat something, maybe your aim comes back", "the only thing getting cooked tonight is you", "bro is thinking about food while his team is one down"}},
  {{"sleep", "tired", "bed", "gn", "good night", "goodnight", "going to sleep", "nap"},
   {"good night {m}, dont dream about the respawn screen", "sleep is just a long loading screen", "i should also go to bed but one more game cant hurt"},
   {"running away right when it was getting good, noted", "good night, your kd needs the rest"}},
  {{"bye", "cya", "gtg", "im off", "im leaving", "gotta go", "brb", "peace"},
   {"later {m}, it was fun, come back soon", "take care, we will keep the lobby warm", "nooo it gets boring when you leave"},
   {"rage quit confirmed", "finally, my turn to be the main character"}},
  {{"school", "homework", "work", "job", "boss", "teacher", "exam", "monday"},
   {"dont remind me, i have to be up in five hours", "i told my boss i was sick and then hit a personal best"},
   {"your job is losing to me and you never miss a day", "skipping homework for a {K} kd is a wild trade"}},
  {{"music", "song", "songs", "playlist", "listening"}, {"i play with rain sounds on and i have never been calmer", "one good song and suddenly im hitting everything"}, {"your playlist cannot be worse than your crosshair placement", "whatever you listen to, it is not helping"}},
  {{"bored", "boring", "dead chat", "chat is dead", "say something", "anyone here", "anybody here", "anyone on", "hello?"},
   {"we are here, we are just judging quietly", "then start a room and i will join, i mean it", "somebody say something wild, i need entertainment", "ok hot take to wake everyone up: knives are underrated"},
   {"chat was asleep because you were typing", "bored? come to a room and i will give you something to be upset about"}},
  // ---- being nice, being sorry
  {{"love you", "love yall", "i love", "best chat", "best lobby", "proud of", "appreciate", "good job", "nice job", "well done", "w chat", "good people", "you guys are great", "youre great", "nice", "great", "awesome", "amazing", "cool", "fire"},
   {"aw, thats going straight on my wall", "love you too {m}, now stop before {b} starts crying", "W message, the lobby needed that", "this is the nicest thing anyone said in here all week"},
   {"ok thats sweet but i am still going to farm you", "are you dying? why are we being nice", "dont get soft on me now {m}"}},
  {{"thanks", "thank you", "thx", "ty", "tysm"}, {"any time {m}", "of course, thats what we are here for", "no problem at all man"}, {"i accept payment in free kills", "put it in writing, i want to frame that"}},
  {{"sorry", "sry", "my bad", "mb", "apologize", "my fault"}, {"you are good, dont even worry about it", "forgiven, but only because you asked nicely"}, {"i will think about it and let you know in three to five days", "apology accepted, you are still bottom frag though"}},
  {{"lol", "lmao", "lmfao", "haha", "hahaha", "rofl", "xd", "kek"}, {"im glad someone else is laughing too, i thought i was losing it", "this chat is funnier than anything on tv", "i actually spat out my drink"}, {"laugh now, you are next", "he laughs because he doesnt know we mean him"}},
  {{"hi", "hey", "hello", "yo", "sup", "wsp", "whats up", "wassup", "good morning", "good evening", "im back", "hi chat", "hello chat", "hola"},
   {"yo {m}, good timing, it was getting way too quiet in here", "hey {m}, how is your day going?", "hello hello, are you playing or just hanging out?", "{m} is in chat, everybody sit up straight"},
   {"look who decided to show up", "oh hey, it is my favorite free kill", "hide your kd, {m} is here", "you are late, we already made fun of you"}},
};
static const Bank SAID_YES = {"thats what i wanted to hear", "say less, lets do it", "ok now i actually respect you", "W answer, no notes", "finally somebody with taste in this chat"};
static const Bank SAID_NO = {"wow ok, straight to the point", "that no had zero hesitation, im hurt", "come on, at least pretend to think about it", "fair, i would have said no too", "L answer but i respect the honesty"};
static const Bank WHO = {"its {b}, its always {b}", "im not naming names but it starts with {b}", "probably {b}, look how quiet he got", "i would bet my whole inventory on {b}"};
static const Bank WHEN = {"soon, and by soon i mean nobody knows", "right after {b} wins a fight, so never", "give it a week and then forget i said that", "tonight if we all stop yapping"};
static const Bank WHERE = {"wherever {b} is hiding, go the other way", "bottom of the scoreboard, usually", "check the room list, there is always a seat somewhere", "upstairs, its always upstairs"};
static const Bank WHY = {"because the universe has a sense of humor", "honestly i ask myself that every single match", "skill issue, thats the answer to most things", "because {b} touched something he shouldnt have"};
static const Bank HOW = {"practice, snacks and a little bit of luck", "you just have to lock in and stop overthinking it", "step one is dont do what {b} does", "nobody knows and at this point we are too scared to ask"};
static const Bank YESNO = {"yeah i would say so, but dont quote me on that", "nah, no way, not in this lobby", "ask {b}, he always has an opinion", "depends who you ask, i say yes", "fifty fifty, flip a coin", "absolutely not and i will die on this hill"};
static const Bank ECHO_KIND = {"ok but \"%t\" is lowkey a good point", "i was thinking about %t the other day, no joke", "ngl i did not expect somebody to bring up %t today", "wait go on, i want to hear more about %t", "you cant just say %t and leave us like that", "honestly fair, i can get behind that"};
static const Bank ECHO_RUDE = {"\"%t\" is crazy work, i am not going to lie", "bro really typed \"%t\" and pressed enter", "%t? put the keyboard down and lock in", "thats a level {U} take if i have ever seen one", "somebody clip \"%t\", i need this for later", "you lost aura just by typing that", "yap session number five today and its not even late"};
static const Bank ASIDE = {"{b} is about to crash out over that, watch", "dont listen to {b}, he says that to everybody", "{b} is glazing so hard i can see it from here", "{b} types all day and plays one match, ignore him", "for once i agree with {b} and i feel sick", "{b} let the man talk", "here comes {b} with another essay", "both of you are cooked, move on"};

static bool about(const std::string& low, const Keys& l, std::string* which = nullptr) {
  for (const char* w : l) for (size_t n = std::strlen(w), i = low.find(w); i != std::string::npos; i = low.find(w, i + 1)) if ((i == 0 || !isalnum((u8)low[i - 1])) && (i + n >= low.size() || !isalnum((u8)low[i + n]))) { if (which) *which = w; return true; }
  return false;
}
// is this one meant: by the whole of the name, or by how it begins
bool Social::means(const std::string& low, const std::string& name) {
  if (named(low, name)) return true;
  const std::string n = called(name);
  for (size_t i = 0; i < low.size();) {
    while (i < low.size() && !isalnum((u8)low[i])) i++;
    size_t j = i;
    while (j < low.size() && (isalnum((u8)low[j]) || low[j] == '_')) j++;
    static const Keys COMMON = {"chat", "mute", "ghost", "just", "dead", "cold", "slow", "that", "what", "this", "with", "gold", "good", "play", "love", "hate", "real", "best", "last", "late", "game"};
    const std::string w = low.substr(i, j - i);
    if (w.size() >= 4 && n.rfind(w, 0) == 0 && std::none_of(COMMON.begin(), COMMON.end(), [&](const char* q) { return w == q; })) return true;
    i = j + 1;
  }
  return false;
}
std::vector<Social::Retort> Social::retorts(const std::string& text, const std::vector<std::string>& crowd, bool gm) {
  std::vector<Retort> o;
  const std::string low = lowered(text);
  std::vector<std::string> l, rest;
  for (auto& n : crowd) if (n != profile.name && may(n)) { if (l.size() < 3 && means(low, n)) l.push_back(n); else rest.push_back(n); }
  // (the one we were talking with goes on, unless it is meant for all of them)
  const bool all = about(low, {"all", "everyone", "everybody", "yall", "guys", "chat", "anyone", "anybody", "who"}), his = !l.empty(), goes = !partner.empty() && t - partnerT < 50 && !all && rng.chance(0.7f);
  if (!his && goes) if (auto it = std::find(rest.begin(), rest.end(), partner); it != rest.end()) l.push_back(partner), rest.erase(it);
  size_t many = his ? l.size() + 1 + rng.chance(0.5f) : (gm ? 3 : 2) + rng.chance(0.5f);
  while (l.size() < many && !rest.empty()) { const size_t k = (size_t)rng.i(0, (int)rest.size() - 1); l.push_back(rest[k]); rest.erase(rest.begin() + (long)k); }
  if (l.empty()) return o;
  // ---- what it is about
  const Topic* topic = nullptr;
  std::string word;
  for (auto& q : TOPICS) if (about(low, q.keys, &word)) { topic = &q; break; }
  const bool asks = low.find('?') != std::string::npos;
  const bool yes = about(low, {"yes", "yeah", "yep", "yup", "sure", "ok", "okay", "bet", "fine", "true", "of course", "maybe"}), no = about(low, {"no", "nah", "nope", "never", "not really", "no way"});
  const Bank* plain = nullptr;
  if (!topic && (yes || no) && text.size() < 24) plain = yes ? &SAID_YES : &SAID_NO;
  else if (!topic) {
    auto begins = [&](std::initializer_list<const char*> w) { for (const char* q : w) if (low.rfind(std::string(q) + " ", 0) == 0 || (asks && about(low, {q}))) return true; return false; };
    if (begins({"who", "whos", "who's", "whose"})) plain = &WHO; else if (begins({"when", "whens"})) plain = &WHEN; else if (begins({"where", "wheres"})) plain = &WHERE; else if (begins({"why"})) plain = &WHY; else if (begins({"how"})) plain = &HOW;
    else if (asks || begins({"is", "are", "do", "does", "did", "can", "could", "should", "would", "will", "am"})) plain = &YESNO;
  }
  // (what of it is said back: all, when it is short, or the longest word)
  std::string echo = text;
  while (!echo.empty() && std::strchr(" .!?", echo.back())) echo.pop_back();
  if (echo.size() > 30) {
    static const Keys DULL = {"about", "after", "again", "because", "before", "being", "could", "doing", "every", "everybody", "everyone", "going", "gonna", "really", "should", "something", "somebody", "someone", "their", "there", "these", "thing", "things", "think", "those", "where", "which", "while", "would", "yourself"};
    std::string best;
    for (size_t i = 0; i < low.size();) { while (i < low.size() && !isalpha((u8)low[i])) i++; size_t j = i; while (j < low.size() && isalpha((u8)low[j])) j++; const std::string w = low.substr(i, j - i); if (w.size() > best.size() && std::none_of(DULL.begin(), DULL.end(), [&](const char* q) { return w == q; })) best = w; i = j + 1; }
    echo = best.size() > 3 ? best : "that";
  }
  double in = rng.f(1.2f, 2.4f);
  for (size_t i = 0; i < l.size(); i++) {
    const Nature n = natureOf(l[i]);
    const bool rude = (n == TRASHES || n == BAITS || n == CHALLENGES) && rng.chance(0.8f);
    Part c;
    c.who[0] = l[i];
    c.who[1] = i ? l[0] : crowd[(size_t)rng.i(0, (int)crowd.size() - 1)];
    for (int k = 0; k < 9 && (c.who[1] == l[i] || c.who[1] == profile.name); k++) c.who[1] = crowd[(size_t)rng.i(0, (int)crowd.size() - 1)];
    const bool aside = i > 0 && !(his && i < l.size() - 1) && rng.chance(0.34f);
    const Bank& b = aside ? ASIDE : topic ? (rude ? topic->rude : topic->kind) : plain ? *plain : rude ? ECHO_RUDE : ECHO_KIND;
    std::string s = fresh(b);
    const std::string e = topic ? word : echo;
    for (size_t k; (k = s.find("%t")) != std::string::npos;) s.replace(k, 2, e.empty() ? "that" : e);
    s = words(s, c);
    in += s.size() * 0.022;
    o.push_back({l[i], manner(l[i], s), in});
    in += rng.f(0.8f, 3.0f);
  }
  partner = l[0]; partnerT = t;
  return o;
}

// ---------------------------------------------------------------- those who have been set back
static const Bank RESET_SAYS = {"WAIT WHAT HAPPENED TO MY ACCOUNT", "im level 1??? i was level {x} a minute ago", "{m} NO NO NO NO", "why am i level 1. why am i level 1.", "TELL ME THIS IS A BUG", "all my kills are gone, all {y} of them"};
static const Bank PLEADS = {"{m} please give me my level back, i was level {x}, that took me months", "im literally on my knees {m}, just put me back", "what did i even do, at least tell me what i did", "{m} i will never type anything bad again, just restore my account", "i had {y} kills {m}. {y}. do you know how long that takes", "my friends dont even want to play with me now that im level 1", "ok i deserved it but not THIS much {m}", "{m} i can change, give me one more chance please", "im going to sit in this chat until you give it back", "i told my mom i was level {x} {m}, what do i tell her now", "this is actually unfair, {b} says way worse stuff than me", "i logged off and on five times and im still level 1, im going to cry", "take my camo, take my guns, just give me the level back"};
static const Bank PLEA_SEEN = {"bro is level 1 and begging in a public chat, thats so many levels of down bad", "just give it back to him {m}, i cant listen to this any more", "do NOT give it back {m}, this is the best content in weeks", "{a} went from level {x} to a tutorial player LMAO", "{a} is crashing out in real time and im eating popcorn", "somebody tell {a} how to play, he is new here", "free {a}, he has suffered enough", "nah let him grind it again, builds character"};
static const Bank RESET_SEEN = {"HE RESET HIM LMAOOO", "{a} got sent back to the tutorial", "level {x} to level 1 is actually brutal", "chat is this real", "imagine waking up level 1", "i am never upsetting {m} again", "that is worse than a ban honestly", "all that grinding for nothing, im sick for him", "W reset, he talked way too much"};
static const Bank PLEA_NO = {"WHYYY what did i ever do to you {m}", "you are actually evil {m}", "im going to ask again in a minute", "ok but what if i say please twice", "this is my villain origin story"};
static const Bank PLEA_YES = {"REALLY?? ok im waiting, press the button", "omg thank you, you wont regret it {m}", "are you serious or is this another joke {m}", "i knew you had a heart {m}"};
static const Bank GIVEN = {"IM BACK TO LEVEL {x} LETS GOOO", "THANK YOU {m}, i will name my first child after you", "i will never complain about spawns again, i promise", "oh my god i can breathe again, ty {m}"};
static const Bank GIVEN_SEEN = {"{m} has a heart after all", "he actually gave it back, W gm", "booo, i wanted to see him grind it again", "{a} is going to be so annoying now", "character development arc for {a}", "he cried and it worked, taking notes"};
static const Bank FREE = {"free {a}, he did nothing wrong", "its so quiet without {a}, i kind of miss him", "{m} when does {a} come back? asking for his fans", "{a} is texting me asking if you are still mad {m}", "i still think the {a} ban was a W", "day one without {a}: chat is healing"};

std::string Social::setBack(const std::string& n, bool back) {
  Part c;
  c.who[0] = n; c.who[1] = somebody(-1, {n});
  auto others = [&](const Bank& b, int many, double in) {
    std::vector<std::string> l{n};
    for (int i = 0; i < many; i++) { const std::string w = somebody(-1, l); if (w.empty()) break; l.push_back(w); later(w, words(fresh(b), c), in); in += rng.f(0.6f, 2.6f); }
    nextLine = std::max(nextLine, t + in + 6);
  };
  if (back) {
    auto it = people.was.find(n);
    if (it == people.was.end()) return n + " was not reset";
    const Soul w = it->second;
    Soul& s = people.of(n);
    s.xp += w.xp; s.kills += w.kills; s.deaths += w.deaths; s.wins += w.wins; s.heads += w.heads; s.matches += w.matches;
    people.was.erase(it); people.save();
    std::erase_if(sores, [&](const Sore& q) { return q.who == n && q.kind == 0; });
    std::erase_if(dues, [&](const Due& q) { return q.what == 2 && q.who == n; });
    c.x = people.level(n);
    shout(2, "RESTORED", profile.name + " gave " + n + " everything back: level " + std::to_string(c.x));
    later(n, words(fresh(GIVEN), c), 1.6); others(GIVEN_SEEN, 4, 2.5);
    return n + " has everything back";
  }
  Soul& s = people.of(n);
  const Soul had = s;
  if (!had.xp && !had.kills) return n + " has nothing to lose";
  c.x = levelAt(had.xp).level; c.y = had.kills;
  Soul& w = people.was[n];                 // (twice over: all of it is kept)
  w.xp += had.xp; w.kills += had.kills; w.deaths += had.deaths; w.wins += had.wins; w.heads += had.heads; w.matches += had.matches;
  s.xp = 0; s.kills = s.deaths = s.wins = s.heads = s.matches = 0;
  people.save();
  if (where(n) == AWAY && !people.banned(n)) here.push_back(n);   // (he has heard of it)
  std::erase_if(dues, [](const Due& q) { return q.what == 2; });
  shout(1, "RESET", profile.name + " reset " + n + " from level " + std::to_string(c.x) + " to level 1");
  later(n, words(fresh(RESET_SAYS), c), 1.2); later(n, words(fresh(RESET_SAYS), c), 4.5); others(RESET_SEEN, 6, 2);
  std::erase_if(sores, [&](const Sore& q) { return q.who == n && q.kind == 0; });
  sores.push_back({n, 0, 8, t + rng.f(14, 22), c.x, c.y});
  return n + " is level 1 now";
}
void Social::missed(const std::string& n) { sores.push_back({n, 1, 2, t + rng.f(50, 90), 0, 0}); }
// they do not leave it at that
void Social::whine() {
  if (out || hush) return;
  for (size_t i = 0; i < sores.size(); i++) {
    Sore& q = sores[i];
    if (t < q.next) continue;
    if (q.left-- <= 0 || (q.kind == 1 && !people.banned(q.who))) { sores.erase(sores.begin() + (long)i--); continue; }
    q.next = t + rng.f(28, 70);
    Part c;
    c.who[0] = q.who; c.x = q.x; c.y = q.y;
    if (q.kind == 1) { later(somebody(-1, {}), words(fresh(FREE), c), 0.5); continue; }
    if (!may(q.who)) continue;
    c.who[1] = somebody(-1, {q.who});
    later(q.who, words(fresh(PLEADS), c), 0.5);
    pleader = q.who; pleaT = t;
    if (rng.chance(0.65f)) later(c.who[1], words(fresh(PLEA_SEEN), c), 4 + rng.f(0, 3));
    nextLine = std::max(nextLine, t + 9);
  }
}
// we have said something, and it may be the answer he waits for
bool Social::pleaded(const std::string& low) {
  std::string n;
  for (auto& q : sores) if (q.kind == 0 && (means(low, q.who) || (q.who == pleader && t - pleaT < 35))) { n = q.who; break; }
  if (n.empty() || !may(n)) return false;
  const bool no = about(low, {"no", "nah", "nope", "never", "stop", "cry", "l", "dont", "deserved", "deserve", "too bad"}), yes = about(low, {"yes", "yeah", "ok", "okay", "fine", "sure", "alright", "maybe", "give it back", "restore"});
  if (!no && !yes && !means(low, n)) return false;
  Part c;
  c.who[0] = n; c.who[1] = somebody(-1, {n});
  for (auto& q : sores) if (q.who == n) c.x = q.x, c.y = q.y;
  later(n, words(fresh(no ? PLEA_NO : yes ? PLEA_YES : PLEADS), c), 2);
  later(c.who[1], words(fresh(PLEA_SEEN), c), 5);
  return true;
}

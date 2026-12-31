// What the lobby's channel is like when people are in it: they bait one another, call each other out, make a fuss of somebody, ask, moan, and they know a game
// master when one is about. Everybody has a nature that goes with their name (natureOf), so it is always the same people who start it.
// What they say of themselves and of others - level, gun, kills to deaths - is so.
#include "social.h"
#include <ctime>

using Bank = std::vector<const char*>;

// ---------------------------------------------------------------- what is said between them
// A..D: whoever takes part, W and L: who won and lost a duel; "~" some time goes by. One of those between the bars is said.
// {a} {b} {c} {d} their names, {A} {B} {C} their levels, {g} {h} the guns of A and B, {k} {q} the kills to deaths of A and B, {m} the game master, {w} {l} {s} a duel: winner, loser, the loser's points
enum Cast : u8 { ANY, A_OVER, B_OVER };         // A further on than B, B further on than A
struct Scene { int nature; Cast cast; bool mean, gm; const char* say[8]; };
static const Scene SCENES[] = {
  // ---- bait
  {BAITS, ANY, true, false, {"A:unpopular opinion, {h} kills dont count|if you main the {h} you cant aim, simple as that|{h} users are not real players", "B:i literally main the {h}|whats wrong with the {h}??|bro what did the {h} do to you", "A:yeah we can tell|that explains the {q} kd|exactly my point", "C:its bait dont answer him|{b} he got you so easy lol|and he bit. every time", "B:im not even mad|ok but my {h} still drops you|say that in a room {a}"}},
  {BAITS, ANY, true, false, {"A:this lobby is so free today|genuinely nobody here can aim|im bored, everyone here is bad", "B:you have a {k} kd|say that with a kd over {k}|bro youre level {A}", "A:and youre still typing to me|cool, still better than you|typed that with one hand", "C:both of you are bad lets be real|get a room. an actual one|popcorn"}},
  {BAITS, ANY, true, false, {"A:meridian is a map for campers|harrow is for people who cant handle meridian|snd is just tdm for scared people", "B:worst take ive read today|delete this|no way you typed that and pressed enter", "C:hes right though|nah {a} has a point|do not agree with him {b}", "A:thank you|see, {c} gets it|two against one, i win"}},
  {BAITS, ANY, true, false, {"A:i could beat {b} with the sound off|{b} is a bot confirmed|has anyone ever died to {b}? serious question", "B:why am i catching strays|??? i was just standing here|what did i do lol", "A:nothing. thats the problem|exist mostly|you know what you did", "D:LMAO|poor {b}|{b} minding his business and gets cooked"}},
  {BAITS, A_OVER, true, false, {"A:level {B} talking in chat is crazy|people under level {A} should be read only", "B:youre {A}, relax|wow {A}, you want a medal?|ok grandpa level {A}", "A:respect your elders|come back when youre {A}|scoreboard", "C:level {A} and still has a {k} kd btw|both of you get off chat and play"}},
  {BAITS, ANY, true, false, {"A:hot take, anyone who uses the {h} has never won a fair fight in their life|unpopular opinion but {h} players should have their own lobby so we dont have to see it", "B:this has to be ragebait, there is no way you believe that|bro woke up and chose to be wrong in public", "A:you replied in two seconds so it worked|its not bait if its true, look at your {q} kd", "C:{b} do NOT take the bait, he does this every day|{a} is farming you and you are letting him", "B:im not even mad i just think he should delete the game|im calm, im so calm, look how calm i am", "D:he is malding, i can hear the keyboard from here|{b} is about to crash out over a gun in a video game"}},
  {BAITS, ANY, true, false, {"A:ngl i think {b} is the most overrated player in this whole lobby|genuine question, has {b} ever finished a game with more kills than deaths", "B:i have a {q} kd, what are you even talking about|you say that every day and then dodge every room i make", "A:kd is just a number and yours is a small one|i dont dodge, i have standards", "C:the disrespect is actually crazy|somebody stop him he is already dead", "B:room, right now, and the loser logs off for the week|keep my name out of your mouth until you pass level {A}", "A:cant tonight, i have a life|he got so mad he wrote a whole paragraph"}},
  {BAITS, ANY, true, false, {"A:chat be honest, who here actually thinks they are good at this game|quick poll, who is the worst player online right now, i will start: {b}", "B:why is it always me, i was eating|i just got here man", "C:its {b} and i say that as his friend|i would vote {a}, he asked the question to feel better", "A:the people have spoken, take the L {b}|zero votes in your defence {b}, thats tough", "B:im going to remember every single one of you|you all lost aura for that"}},
  {TRASHES, ANY, true, false, {"A:i have never seen somebody miss as much as {b} did last game, it was art|{b} emptied a whole mag into a wall next to me, i was standing still", "B:my mouse was unplugged|it was lag, everybody knows it was lag", "A:the copium is strong with this one|it was lag for eight minutes straight?", "D:put him in the training room and lock the door|skill issue, next caller please", "B:i literally had more kills than you|check the scoreboard before you talk"}},
  {TRASHES, B_OVER, true, false, {"A:imagine being level {B} and still losing to me, a level {A}|level {B} with the game sense of a level 2, amazing", "B:you killed me one time from behind with help|one lucky kill and you made it your personality", "A:a kill is a kill, stay mad|living in your head rent free and the rent is due", "C:he has been talking about that kill since tuesday|{a} is going to put that on his gravestone"}},
  {GLAZES, B_OVER, false, false, {"A:i watched {b} for ten minutes and i learned more than in my whole life|if {b} made a guide i would read it twice, no joke", "C:the glaze is actually crazy, wipe your chin|bro is one compliment away from proposing", "A:im just respectful, you should try it|let me appreciate greatness in peace", "B:im screenshotting this for when im sad|thank you, finally somebody who gets it"}},
  {PICKS, ANY, false, false, {"A:can we talk about how nobody ever plays the objective, im losing my mind|i was alone on the point for three minutes, three, what were you all doing", "B:i was getting kills, thats my objective|i saw you on the point and thought you had it handled", "A:thats exactly the problem, that right there|im going to print that and hang it on my wall", "C:let him cook, he is right about this one|he says that and then camps the roof"}},
  {CHILLS, ANY, false, false, {"A:chat is this game actually good or am i just addicted|i said one more game four games ago, somebody send help", "B:both, its always both|the sun is coming up where i live and i regret nothing", "C:close the game and touch grass|grass has no respawn, i will stay here", "A:one more and then i swear im done|you are right, but also, one more"}},
  // ---- called out
  {CHALLENGES, ANY, false, false, {"A:{b} 1v1 me|{b}. ffa. right now|{b} you and me, first to 10", "B:any time|bet|make the room", "C:oh this is gonna be good|my money is on {b}|someone record this", "~", "W:10-{s} lol|that was free, 10-{s}|gg {l}, 10-{s}", "L:my mouse died mid fight|i was warming up|ok rematch, that doesnt count|gg fair, you got me", "D:{l} talked all that for {s} kills|{w} is him|ggs"}},
  {CHALLENGES, ANY, true, false, {"A:who thinks they can beat my {g}|1v1 {g} only, anyone?|open challenge, first to 10, {g} only", "B:youre level {A} calm down|with a {k} kd? sure ill take it|me. easy", "A:room is up {b}|lets go then {b}|no backing out {b}", "~", "W:10-{s}. next|{s}. you got {s}. sit down {l}|told you {l}, 10-{s}", "L:lag|you camped the whole thing|bro never left the corner", "C:always the corner|copium|say gg {l}"}},
  {CHALLENGES, ANY, true, false, {"A:{b} still waiting on that 1v1|{b} you ran last time", "B:i had to eat|i didnt run i had a life|busy", "A:for three days?|sure you did|scared", "C:{b} is so scared lol|he ducked you again|just play him {b}", "B:fine. after this one|ok tonight. no nades"}},
  {CHALLENGES, B_OVER, false, false, {"A:{b} youre level {B}, teach me or fight me|yo {b} 1v1? i wanna see what {B} looks like", "B:you sure? youre {A}|ok but no crying|come on then", "~", "W:gg 10-{s}|10-{s}, good fight", "L:worth it|i got {s} off him ill take that|ok thats a different game", "C:respect for trying|{l} did better than i would"}},
  // ---- made much of
  {GLAZES, B_OVER, false, false, {"A:how is {b} level {B} already|{b} is level {B}, does he sleep|not gonna lie {b} carried my last game", "B:lol ty|i have no job|just play the game", "A:humble too|the goat|this is why youre the best", "C:put the glaze away {a}|{a} is down so bad|get a room you two"}},
  {GLAZES, ANY, false, false, {"A:just watched {b} play, insane|{b} with the {h} is scary|{b} might be the best {h} in here", "B:appreciate it|was a good round thats all|stop it lol", "C:he hit three shots relax|{b} got lucky and {a} is writing poems|ive seen better", "A:hater|let me be happy|you wish you were {b}"}},
  {GLAZES, ANY, false, false, {"A:shoutout {b}, actual good teammate|{b} is the only one who plays the objective", "B:we take those|anytime|gg to you too", "D:wholesome lobby today|wow a nice message, screenshotting this"}},
  // ---- moaning
  {TRASHES, ANY, true, false, {"A:whoever was in my last team, uninstall|i had 0 help last game. zero|my team was four people looking at a wall", "B:i was in your team|you went negative", "A:then uninstall|im talking about you {b}|my point stands", "D:LOL|he said it with his chest|kd check {a}? {k}"}},
  {TRASHES, ANY, true, false, {"A:{b} your aim is ass|{b} go back to the range|{b} i died to you ONCE and it was luck", "B:cry about it|and youre still thinking about it|rent free", "A:rent free in a trash can|lucky shot and he writes a book", "C:you two again|every single day with you two|just kiss already"}},
  {PICKS, ANY, false, false, {"A:the {g} needs one more bullet and its perfect|who decided how fast the {g} reloads|{g} feels different today", "B:it feels different because you missed|skill issue|its the same as yesterday", "A:i was hitting those last week|im telling you something changed", "C:hes gonna blame the update|every week he says this|it was the lag right {a}"}},
  {PICKS, ANY, false, false, {"A:why does everyone reload after one shot|people sprint round corners then ask why they died|nobody checks upstairs. nobody", "B:guilty|i feel attacked|because its fun", "C:he has a point|ok coach|{a} with the free lessons"}},
  // ---- new, or been about for a while
  {CHILLS, B_OVER, false, false, {"A:how do i level up faster|im new, whats the best gun|is the {h} good? just started", "B:play with friends, its double xp|stick to one gun for a bit|use the {h}, thank me later", "A:ty|oh nice, thanks {b}", "D:welcome lol|dont listen to {b}|level {A}, good luck in there"}},
  {CHILLS, B_OVER, true, false, {"A:just hit level {A} lets go|level {A}!!", "B:thats cute, im {B}|i remember level {A}|only {B} here, no big deal", "C:let him have it {b}|nobody asked {b}|grats {a}"}},
  {CHILLS, ANY, false, false, {"A:one more then im off|last one i swear", "B:you said that an hour ago|sure|nobody has ever meant that", "~", "A:ok one more|im still here|that one didnt count", "B:knew it|LOL|see you at 4am"}},
  {CHILLS, ANY, false, false, {"A:did the roof just come down on anyone else|i blew up a car and myself, again|brought half the house down on my own team", "B:that was YOU?|i was under it|we lost because of that btw", "A:my bad|no regrets|it was funny though", "D:clip it|top 10 plays"}},
  {CHILLS, ANY, false, false, {"A:anyone else hungry|what are you all eating", "B:cold pizza|cereal, dont judge|sleep for dinner", "C:thats why your aim is like that|respect|real gamer hours"}},
  {TRASHES, B_OVER, true, false, {"A:{b} only level {B} because he never logs off|level {B} and still gets dropped by me", "B:{q} kd, check it|look at the board and come back|you have a {k} kd bro", "A:stats dont mean anything|numbers lie", "C:thats what {k} would say|said no one with good stats ever|oof"}},
  // ---- a game master is about
  {GLAZES, ANY, false, true, {"A:not glazing but {m} is the best gm we have had|{m} actually plays the game, respect|real ones know {m} carries this lobby", "B:not glazing, proceeds to glaze|bro wants mod so bad|put the glaze away {a}", "A:just saying facts|let me have this|its called respect", "C:hes gonna read this you know|{a} promotion any day now"}},
  {TRASHES, ANY, true, true, {"A:gms have the red tag and still cant aim|red tag doesnt give you aim btw|bet {m} wins half his fights with the tag", "B:say it to his face|hes in here you know|he can read {a}", "A:good|{m} 1v1 then|im not scared of a font colour", "D:rip {a}|nice knowing you {a}|been a pleasure {a}"}},
  {BAITS, ANY, true, true, {"A:what happens if i say something bad about {m}|{m} is only a gm because nobody else wanted it|gm tag is pay to win", "B:try it|DONT|go on. do it", "A:nvm|i didnt say anything|was asking for a friend", "C:hes so scared LOL|coward|the tag got him"}},
  {PICKS, ANY, false, true, {"A:{m} when is the next update|{m} can you look at the {g} pls|petition for {m} to fix spawns", "B:let the man play|he hears this 50 times a day", "A:51 now|i asked nicely|its feedback", "C:the spawns though|ok but he is right"}},
  {CHALLENGES, ANY, false, true, {"A:has anyone here actually beaten {m}|i wanna 1v1 {m} so bad", "B:youd get {s}|youre level {A}, dream on|he would watch the killcam and laugh", "C:id pay to see it|{m} do it|{m} say yes"}},
  {BAITS, ANY, false, true, {"A:{m} can i get vip for one day pls|what do i have to do for vip {m}|{m} vip for a day? asking for a friend", "B:dont beg|he gives it to people who dont ask|hes gonna ban you instead", "A:worth a try|the gold name would look so good on me|ill be good i swear", "C:{m} give it to me instead|everyone wants the gold|LMAO"}},
  {CHILLS, ANY, false, true, {"A:careful what you type, {m} can ban you from here|reminder that {m} has the ban button|{m} can ban any of us btw", "B:im behaving|i have never said anything bad ever|hi {m} love the game", "C:so who is getting banned today|dont give him ideas|chat got real polite"}},
  {TRASHES, ANY, true, true, {"A:{m} would never ban me|bet {m} has never pressed the ban button|ban me {m} i dare you", "B:DO NOT test him|delete that|bro has a death wish", "D:nice knowing you {a}|{a} speedrunning a ban|can i have your account {a}"}},
  {CHILLS, ANY, false, true, {"A:wait is {m} on|is that {m}", "B:red tag yeah|yep, act normal|everyone be cool", "C:ive been normal the whole time|too late for {a}|hi {m}"}},
};

// ---------------------------------------------------------------- what is said to us. One list for each nature: glazes, trashes, baits, challenges, picks, chills
static const Bank GM_COMES[NATURES] = {
  {"yooo {m} is here", "{m}!! the goat", "W gm just came on", "{m} best gm no debate", "lobby just got better, hi {m}"},
  {"oh great the police", "hide the chat its {m}", "red tag same bad aim", "{m} come to a room so i can drop you", "everyone act like you can aim, gm is here"},
  {"{m} ban {b} for being bad", "quick everyone report {b}", "gm on, watch {b} go quiet", "{m} do you get paid for this or is it just the tag"},
  {"{m} 1v1", "{m} you owe me a 1v1", "finally. {m} ffa?", "gm is on, who wants to beat him first"},
  {"{m} fix the spawns", "{m} question about the {g}", "oh good a gm, i have a list", "{m} are you reading reports today"},
  {"hey {m}", "gm in chat o7", "evening {m}", "yo {m}", "everyone be normal"},
};
static const Bank GM_TALKS[NATURES] = {
  {"the gm has spoken", "he actually talks to us", "W message", "say more {m}", "{m} is so real for that", "best gm. thats it thats the message", "facts from {m} as always"},
  {"red text doesnt make it true", "ok and? whats your kd", "nobody asked {m}", "tag bigger than your aim", "you type better than you shoot", "crazy talk from someone i drop every game"},
  {"is that an official statement", "screenshotting this", "ban me then", "{b} would never say that to you", "they let anyone have the tag huh", "say that again without the tag"},
  {"less typing more 1v1", "prove it in ffa", "bring that energy to a room", "first to 10, loser gives up the tag"},
  {"ok but when is the next update", "can we talk about the {g} though", "you missed a comma", "cool, now fix the spawns", "technically thats not right but ok"},
  {"lol", "true", "fair enough {m}", "o7", "real", "haha ok {m}"},
};
static const Bank GM_CALMS[NATURES] = {
  {"listen to {m}", "you heard him", "finally someone said it, ty {m}", "respect the tag guys"},
  {"ok ok relax", "it was {b} not me", "didnt even say anything bad", "fine. for now", "yes sir"},
  {"who snitched", "i was joking", "{b} started it", "wasnt me", "im literally an angel"},
  {"we can settle it in a room instead", "ok but i would still win", "fine, no more talking. just 1v1s"},
  {"about time", "rule 1, read the rules", "ive been saying this", "thank you, some of us are trying to read"},
  {"all good {m}", "sorry {m}", "o7", "back to the game then", "ok ok"},
};
static const Bank GM_NAMES[NATURES] = {      // he has said our name
  {"he said my name", "yes {m}?", "IM FAMOUS", "at your service {m}"},
  {"what", "what did i do now", "yeah thats me, the one that drops you", "keep my name out of the red text"},
  {"i didnt do it", "depends whos asking", "that was my brother", "whatever {b} told you is a lie"},
  {"you want the 1v1?", "say when {m}", "finally, lets go", "room?"},
  {"yes, and i have a question too", "present", "is this about my report"},
  {"yo", "hey {m}", "whats up {m}", "yeah?"},
};
static const Bank GM_THREATS = {"wait what did i do", "NO", "please i have a family", "it was a joke {m}", "ok ok im done", "my little brother typed that", "ill be good", "not the ban not the ban"};
static const Bank SEES_THREAT = {"LMAO", "rip {a}", "{a} got called out", "someone clip this", "nice knowing you {a}", "he had it coming", "{a} went quiet real fast"};
static const Bank GM_DUELS[NATURES] = {
  {"id lose but id be honoured", "you would win {m} no question", "nobody beats {m}"},
  {"free win, make the room", "bet. bring the tag so i can screenshot it", "ill embarrass you in front of everyone"},
  {"only if you promise not to ban me when you lose", "{b} said he would beat you easily", "loser loses the tag"},
  {"ME. right now", "been waiting for this", "room. now. {g} only", "first to 10, lets go {m}"},
  {"which map, which gun, what rules", "no nades or it doesnt count"},
  {"im good lol", "ill watch", "someone else please", "not today {m}"},
};
static const Bank US_TALKS[NATURES] = {      // the same to somebody without the tag
  {"real", "W message", "this guy gets it", "love that", "so true {m}"},
  {"nobody asked", "ok level {U}", "kd check", "go play", "typing instead of aiming i see", "who is this"},
  {"thats exactly what a level {U} would say", "say that again but slower", "you just made {b} mad", "i disagree because its you"},
  {"prove it", "1v1 me about it", "say it in ffa", "room?"},
  {"well actually", "not quite", "thats not how it works but ok", "source?"},
  {"lol", "yeah", "fair", "same honestly", "haha"},
};
static const Bank POKES[NATURES] = {         // out of nowhere, at us
  {"{m} a {K} kd is clean", "yo {m} saw you play earlier, nice", "{m} teach me", "level {U}, {m} is not playing around"},
  {"{m} i watched your last game and i want my ten minutes back", "{m} level {U} with a {K} kd, how do you even sleep at night", "{m} your aim is ass", "{m} i drop you every time", "{m} {K} kd lol", "how are you level {U} and still bad {m}"},
  {"{m} be honest, did somebody else play your last match for you, because that was not the same person", "{m} chat has a bet going that you cant get ten kills without dying, i said you cant", "{m} {b} just said he could beat you with one hand and honestly i believe him", "{m} someone said youre scared of ffa", "{m} is it true you only play with bots", "hey {m} {b} says hes better than you", "{m} real players dont use that class"},
  {"{m} 1v1 me", "{m} ffa, you and me", "{m} first to 10. scared?", "{m} i want a rematch"},
  {"{m} you reload too much", "{m} check upstairs next time", "{m} a {K} kd with that gun? hmm", "{m} you peek too wide"},
  {"{m} what are you playing tonight, tdm or the big map?", "{m} if you could add one thing to the game right now, what would it be?", "yo {m} you playing?", "{m} hows it going", "{m} coming for one more?"},
};
static const Bank POKED_BACK[NATURES] = {    // ...and we answered
  {"he replied!!", "youre too kind {m}", "told you all {m} is cool"},
  {"hit a nerve huh", "still typing, still bad", "say that when youre not on {K}", "stay mad"},
  {"and he took the bait", "too easy", "got you to answer didnt i", "relax im joking. mostly"},
  {"then make the room", "talk is cheap, room", "scared, got it", "ok after this one then"},
  {"just trying to help", "its free advice", "watch your own replay and tell me im wrong"},
  {"nice", "bet", "ok ill be around", "cool cool"},
};
static const Bank SAW[NATURES] = {           // they have watched our match: {x} kills, {y} deaths
  {"{x} kills from {m}, i was watching, insane", "just watched {m} go {x} and {y}. art", "best seat in the house, ggs {m}", "{m} with {x} kills. take notes people"},
  {"watched {m} die {y} times lmao", "{x} and {y}. thats the gm everyone", "id have doubled that {m}", "i want my time back after watching that"},
  {"{m} do they pay you per death? {y}", "{x} kills, how many were asleep", "not saying anything but {y} deaths"},
  {"{x} and {y}? i want that 1v1 now", "after watching that im not scared anymore {m}"},
  {"{x} and {y}. could have been more, he reloads too early", "notes for {m}: check corners, {y} deaths", "good but the positioning, hmm"},
  {"ggs {m}, fun to watch", "nice games {m}", "{x} kills, not bad at all"},
};

// ---------------------------------------------------------------- who is in it, what they say
static std::string ratio(int k, int d) { char b[16]; std::snprintf(b, sizeof b, "%.1f", k / (float)std::max(1, d)); return b; }
static std::string gunOf(const std::string& who) {
  const GunDef* d = guns.of(Match::kitOf(who).gun);
  std::string n = d ? d->name : "ak";
  for (char c : n) if (isdigit((u8)c)) return n;
  return lowered(n);
}
static bool about(const std::string& low, std::initializer_list<const char*> l) {
  for (const char* w : l) for (size_t n = std::strlen(w), i = low.find(w); i != std::string::npos; i = low.find(w, i + 1)) if ((i == 0 || !isalnum((u8)low[i - 1])) && (i + n >= low.size() || !isalnum((u8)low[i + n]))) return true;
  return false;
}
std::string Social::words(const std::string& l, const Part& c) {
  std::string o;
  auto name = [](const std::string& n) { return n.empty() ? std::string("someone") : called(n); };
  auto kd = [](const std::string& n) { Soul s = people.soul(n); return ratio(s.kills, s.deaths); };
  for (size_t i = 0; i < l.size(); i++) {
    if (l[i] != '{' || i + 2 >= l.size() || l[i + 2] != '}') { o += l[i]; continue; }
    const char k = l[i + 1];
    i += 2;
    switch (k) {
      case 'a': case 'b': case 'c': case 'd': o += name(c.who[k - 'a']); break;
      case 'A': case 'B': case 'C': o += std::to_string(people.level(c.who[k - 'A'])); break;
      case 'g': o += gunOf(c.who[0]); break;
      case 'h': o += gunOf(c.who[1]); break;
      case 'k': o += kd(c.who[0]); break;
      case 'q': o += kd(c.who[1]); break;
      case 'm': o += spoken(profile.name); break;
      case 'U': o += std::to_string(profile.level()); break;
      case 'K': o += ratio(profile.st.kills, profile.st.deaths); break;
      case 'w': o += name(c.won); break;
      case 'l': o += name(c.lost); break;
      case 's': o += std::to_string(c.points); break;
      case 'x': o += std::to_string(c.x); break;
      case 'y': o += std::to_string(c.y); break;
      default: break;
    }
  }
  return o;
}
// one of them that has not been heard for a while
const char* Social::fresh(const std::vector<const char*>& bank) {
  const char* s = nullptr;
  for (int t = 0; t < 12; t++) { s = bank[(size_t)rng.i(0, (int)bank.size() - 1)]; if (std::find(heardLately.begin(), heardLately.end(), s) == heardLately.end()) break; }
  heardLately.push_back(s);
  if (heardLately.size() > 70) heardLately.pop_front();
  return s;
}
void Social::later(const std::string& who, const std::string& text, double in) { if (!who.empty() && !text.empty()) dues.push_back({clock() + in, 2, who, manner(who, text)}); }
// somebody who is about, of that nature if there is one (-1: anybody), none of those
std::string Social::somebody(int nature, const std::vector<std::string>& but) {
  std::vector<const std::string*> l, any;
  for (auto& n : here) if (may(n) && std::find(but.begin(), but.end(), n) == but.end()) { any.push_back(&n); if (nature < 0 || natureOf(n) == nature) l.push_back(&n); }
  auto& from = l.empty() ? any : l;
  return from.empty() ? std::string() : *from[(size_t)rng.i(0, (int)from.size() - 1)];
}

// ---------------------------------------------------------------- a few of them, one after another. Gives how long it takes (0: nothing came of it)
double Social::scene(bool past) {
  const bool gm = isGM(profile.name) && !past, calm = t < calmT;
  if (here.size() < 6) return 0;
  std::vector<int> can;
  for (int i = 0; i < (int)std::size(SCENES); i++) {
    const Scene& s = SCENES[i];
    if ((s.gm && !gm) || (s.mean && calm) || std::find(lately.begin(), lately.end(), i) != lately.end()) continue;
    for (int n = s.gm ? 2 : 1; n > 0; n--) can.push_back(i);
  }
  if (can.empty()) return 0;
  const int at_ = can[(size_t)rng.i(0, (int)can.size() - 1)];
  const Scene& s = SCENES[at_];
  Part c;
  for (int t_ = 0; t_ < 14; t_++) {
    c.who[0] = somebody(s.nature, {});
    c.who[1] = somebody(-1, {c.who[0]});
    const int a = people.level(c.who[0]), b = people.level(c.who[1]);
    if (s.cast == ANY || (s.cast == A_OVER ? a > b && a > 2 : b > a && b > 3 && (a > 1 || !s.mean))) break;   // (nobody boasts of level 2)
    if (t_ == 13) return 0;
  }
  c.who[2] = somebody(-1, {c.who[0], c.who[1]});
  c.who[3] = somebody(-1, {c.who[0], c.who[1], c.who[2]});
  lately.push_back(at_);
  if (lately.size() > 11) lately.pop_front();
  // (who wins: whoever is further on, as a rule)
  auto hand = [](const std::string& n) { Soul q = people.soul(n); return people.level(n) + 6.0f * q.kills / std::max(1, q.deaths); };
  const float a = hand(c.who[0]), b = hand(c.who[1]);
  const bool first = rng.f() * (a + b) < a;
  c.won = c.who[first ? 0 : 1]; c.lost = c.who[first ? 1 : 0]; c.points = rng.i(2, 9);
  double in = 0, talks = 0;
  bool waited = false;
  for (const char* l : s.say) {
    if (!l) break;
    if (l[0] == '~') { if (past) break; in += rng.f(24, 50); waited = true; continue; }
    const std::string& who = l[0] == 'W' ? c.won : l[0] == 'L' ? c.lost : c.who[l[0] - 'A'];
    std::vector<std::string> or_;
    for (const char* q = l + 2;;) { const char* e = std::strchr(q, '|'); or_.push_back(e ? std::string(q, e) : std::string(q)); if (!e) break; q = e + 1; }
    const std::string text = words(or_[(size_t)rng.i(0, (int)or_.size() - 1)], c);
    if (past) { channel.push_back({who, manner(who, text)}); continue; }
    in += 1.6 + text.size() * 0.055 + rng.f(0, 2.6f);
    later(who, text, in);
    if (!waited) talks = in;                 // (while they play the others go on)
  }
  return past ? 1 : talks;
}

// ---------------------------------------------------------------- we have said something
void Social::heardUs(const std::string& text) {
  if (here.empty()) return;
  const std::string low = lowered(text);
  const bool gm = isGM(profile.name), asks = low.find('?') != std::string::npos;
  if (gm && about(low, {"vip", "gold"})) { beg(); return; }
  const bool calms = about(low, {"chill", "stop", "mute", "muted", "ban", "banned", "warn", "warning", "behave", "enough", "quiet", "relax", "calm", "toxic", "kick", "rules", "language", "cut it out"});
  const bool greets = about(low, {"hi", "hey", "hello", "yo", "sup", "wsp", "whats up", "good evening", "good morning", "im back"});
  const bool duel = about(low, {"1v1", "duel", "fight me", "ffa", "beat me", "challenge"});
  if (pleaded(low)) return;
  if (!(gm && calms)) {
    std::vector<std::string> crowd = here;
    for (auto it = channel.rbegin(); it != channel.rend() && crowd.size() < 60; ++it) if (!it->mine && !it->big && !it->name.empty() && std::find(crowd.begin(), crowd.end(), it->name) == crowd.end()) crowd.push_back(it->name);
    double last_ = 0;
    // (what they were saying to one another can wait)
    for (auto& d : dues) if (d.what == 2) d.at += 7;
    for (auto& r : retorts(text, crowd, gm)) dues.push_back({clock() + r.in, 2, r.who, r.text}), last_ = r.in;
    nextLine = std::max(nextLine, t + last_ + 6);
    poker.clear();
    return;
  }
  // (whoever was named, whether they are here or have only just said something)
  std::string named;
  auto look = [&](const std::string& n) { if (named.empty() && n != profile.name && ::named(low, n)) named = n; };
  for (auto it = channel.rbegin(); it != channel.rend(); ++it) look(it->name);
  for (auto& n : here) look(n);
  const bool answers = !poker.empty() && t - pokeT < 60;
  std::vector<std::string> l;
  if (!named.empty()) l.push_back(named);
  if (answers && poker != named) l.push_back(poker);
  size_t many = gm ? 2 + rng.chance(0.6f) + rng.chance(0.3f) : named.empty() && !answers ? (rng.chance(0.92f) ? 1 + rng.chance(0.4f) : 0) : 1 + rng.chance(0.35f);
  if (gm && calms) many = std::max<size_t>(many, 3);
  while (l.size() < many) { std::string n = somebody(gm && duel ? (rng.chance(0.6f) ? CHALLENGES : -1) : -1, l); if (n.empty()) break; l.push_back(n); }
  if (gm && calms) {
    calmT = t + rng.f(110, 170);
    // (what was about to be said is let go)
    std::erase_if(dues, [&](const Due& d) { return d.what == 2; });
    if (nextLine < t + 14) nextLine = t + 14;
  }
  double in = rng.f(1.6f, 3.4f);
  for (size_t i = 0; i < l.size(); i++) {
    const std::string& who = l[i];
    const Nature n = natureOf(who);
    Part c;
    c.who[0] = who; c.who[1] = somebody(-1, l);
    std::string s;
    const bool his = who == named;
    if (gm && calms && his) s = words(fresh(GM_THREATS), c);
    else if (gm && calms && !named.empty()) { c.who[0] = named; s = words(fresh(SEES_THREAT), c); }
    else if (gm && calms) s = words(fresh(GM_CALMS[n]), c);
    else if (answers && who == poker) s = words(fresh(POKED_BACK[n]), c);
    else if (gm && duel) s = words(fresh(GM_DUELS[n]), c);
    else if (gm && his && !asks) s = words(fresh(GM_NAMES[n]), c);
    else if (gm && greets) s = words(fresh(GM_COMES[n]), c);
    else if (his || asks || greets || duel || rng.chance(gm ? 0.2f : 0.45f)) { dues.push_back({clock() + in, 2, who, answer(who, text)}); in += rng.f(1.6f, 4.2f); continue; }
    else s = words(fresh((gm ? GM_TALKS : US_TALKS)[n]), c);
    later(who, s, in + s.size() * 0.03);
    in += rng.f(1.6f, 4.4f);
  }
  if (answers) poker.clear();
}
// a game master has come in: it goes round
void Social::greet() {
  std::vector<std::string> l;
  double in = rng.f(3, 6);
  for (int i = 0, n = rng.i(3, 5); i < n; i++) {
    std::string who = somebody(i == 0 ? GLAZES : i == 1 ? TRASHES : -1, l);
    if (who.empty()) break;
    l.push_back(who);
    Part c;
    c.who[0] = who; c.who[1] = somebody(-1, l);
    later(who, words(fresh(GM_COMES[natureOf(who)]), c), in);
    in += rng.f(1.8f, 5);
  }
  nextLine = std::max(nextLine, t + in + 4);
}
// somebody has something to say to us, and waits for what we make of it
void Social::poke() {
  const std::string who = somebody(rng.chance(0.75f) ? rng.i(GLAZES, PICKS) : -1, {});
  if (who.empty()) return;
  const Nature n = natureOf(who);
  if (t < calmT && n != GLAZES && n != CHILLS) return;
  Part c;
  c.who[0] = who; c.who[1] = somebody(-1, {who});
  later(who, words(fresh(POKES[n]), c), 1);
  poker = who; pokeT = t;
}
void Social::saw(const std::vector<std::string>& who, int kills, int deaths) {
  double in = rng.f(3, 6);
  int n = 0;
  for (auto& w : who) {
    if (n++ >= 3) break;
    if (where(w) == AWAY) here.push_back(w);
    Part c;
    c.who[0] = w; c.x = kills; c.y = deaths;
    later(w, words(fresh(SAW[natureOf(w)]), c), in);
    in += rng.f(3, 7);
  }
  nextLine = std::max(nextLine, t + in + 3);
}

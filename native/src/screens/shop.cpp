// The shop and the inventory: one window over the lobby. On the left oneself, by class, and the eight places of what one carries: a press on one slides out
// what may go in it. On the right the wall of cards: what is sold, or what is ours. Along the foot the one that is picked: what it is, what it does next to
// what one has, and what it costs.
#include "lobby.h"
#include "../game/app.h"
#include "../game/gallery.h"
#include <functional>
using namespace look;

namespace {
enum Kind : u8 { I_GUN, I_SIDE, I_MELEE, I_EXTRA, I_SLOT, I_PACK, I_OPTIC, I_MUZZLE, I_GRIP, I_MAG, I_CAMO, I_PIC, I_BORDER, I_CARD, I_NONE };
const char* const KEY[] = {"gun", "side", "melee", "extra", "slot", "pack", "optic", "muzzle", "grip", "mag", "camo", "pic", "border", "card"};
const char* const LIST[] = {"GUNS", "SIDEARMS", "MELEES", "EXTRAS", "SLOTS", "PACKS", "", "", "", "", "CAMOS", "PICS", "BORDERS", "CARDS"};
const char* const WHERE[] = {"Slot 1", "Slot 2", "Slot 3", "VIP, slot 6, 7, 8", "Extra slot", "Package", "Optic", "Muzzle", "Grip", "Magazine", "Camo", "Avatar", "Border", "Calling card"};
struct Item {
  Kind kind = I_NONE; int k = 0;
  bool operator==(const Item& o) const { return kind == o.kind && k == o.k; }
  explicit operator bool() const { return kind != I_NONE; }
};
bool isGun(Kind k) { return k == I_GUN || k == I_SIDE; }
bool isPart(Kind k) { return k >= I_OPTIC && k <= I_MAG; }
const Json& listOf(Kind k) { return isPart(k) ? profile.parts(k - I_OPTIC) : Profile::shop(LIST[k]); }
const Json& of(Item i) {
  if (i.kind == I_EXTRA && (i.k == Profile::EXTRA_C4 || i.k == Profile::EXTRA_INSERT)) return Profile::extraAt(i.k);
  return listOf(i.kind)[(size_t)i.k];
}
void eachExtra(const std::function<void(int)>& f) {
  for (int i = 0; i < (int)listOf(I_EXTRA).size(); i++) f(i);
  f(Profile::EXTRA_C4);
  f(Profile::EXTRA_INSERT);
}
std::string keyOf(Item i) { return i.kind == I_EXTRA && i.k == Profile::EXTRA_C4 ? std::string("c4") : KEY[i.kind] + std::to_string(i.k); }
Item itemOf(const std::string& key) {
  size_t n = key.find_first_of("0123456789");
  for (int k = 0; k < I_NONE; k++) if (key.substr(0, n) == KEY[k]) return {(Kind)k, atoi(key.c_str() + n)};
  return {};
}
int cls = 0;
bool sold(Item i) { return of(i).has("price"); }
bool mine(Item i) {
  if (i.kind == I_PACK) { for (auto& k : of(i)["items"].list()) if (!profile.own.count(k.str())) return false; return true; }
  if (i.kind == I_SLOT) return profile.isVip();
  if (i.kind == I_EXTRA && i.k == Profile::EXTRA_INSERT) return cls == 3;
  if (i.kind == I_EXTRA && i.k == Profile::EXTRA_C4) return cls == 3 || profile.own.count("c4") > 0;
  return !sold(i) || profile.own.count(keyOf(i)) > 0;
}
// (what this version has a use for: the rest is not shown)
bool works(Item i) {
  if (i.kind == I_SLOT) return false;   // (not for sale: they come with VIP)
  if (i.kind == I_EXTRA && i.k == Profile::EXTRA_INSERT) return cls == 3;
  if (i.kind == I_EXTRA) { const Json& o = of(i); int it = o["item"].i(); return i.k == 0 || o.has("ammo") || Profile::extra(o) != 0; (void)it; }
  if (i.kind == I_PACK) { for (auto& k : of(i)["items"].list()) { Item q = itemOf(k.str()); if (!q || !works(q)) return false; } return true; }
  return true;
}
int priceOf(Item i) {
  if (i.kind != I_PACK) return of(i)["price"].i();
  int n = 0;
  for (auto& k : of(i)["items"].list()) if (!profile.own.count(k.str())) n += of(itemOf(k.str()))["price"].i();
  return (int)std::lround(n * 0.8 / 100) * 100;
}
enum No : u8 { MAY, OWNED, TOO_LOW, TOO_POOR };
No whyNot(Item i) { return mine(i) ? OWNED : profile.level() < of(i)["level"].i(1) ? TOO_LOW : profile.dinar() < priceOf(i) ? TOO_POOR : MAY; }
bool pay(Item i) {
  if (whyNot(i) != MAY) return false;
  profile.spent += priceOf(i);
  if (i.kind == I_PACK) for (auto& k : of(i)["items"].list()) profile.own.insert(k.str()); else profile.own.insert(keyOf(i));
  profile.save();
  return true;
}

// ---------------------------------------------------------------- what is carried
constexpr int EX = 5;                    // the first of the places that are bought
struct Worn { Item it; int item = 0; explicit operator bool() const { return item != 0; } };
int pg = 0, sub[5] = {-1, -1, -1, -1, -1}, slot = 0, sorting = 0;
bool flying = false, sortOpen = false;
Item sel[2], asked;
float spin = 0, spun = 0, badT = 9;
std::string bad;
Scroll wallScroll, flyScroll;
Gallery::Figure man;
Profile::Pick& pick() { return profile.pick[cls]; }
bool inClass(int g) { for (int i = 0; i < CLASSES_[cls].count; i++) if (CLASSES_[cls].guns[i] == g) return true; return false; }
int mainGun() {
  const Profile::Pick& p = pick();
  if (inClass(p.gun) && mine({I_GUN, p.gun})) return p.gun;
  for (int i = 0; i < CLASSES_[cls].count; i++) if (mine({I_GUN, CLASSES_[cls].guns[i]})) return CLASSES_[cls].guns[i];
  return 0;
}
Item placed(int x) { return x >= 128 ? Item{I_SIDE, x - 128} : x >= 64 ? Item{I_GUN, x - 64} : Item{I_EXTRA, x}; }
int codeOf(Item i) { return i.kind == I_SIDE ? 128 + i.k : i.kind == I_GUN ? 64 + i.k : i.k; }
Item at(int place) {
  if (place == 0) return {I_GUN, mainGun()};
  if (place == 1) return {I_SIDE, mine({I_SIDE, pick().side}) ? pick().side : 0};
  if (place == 2) return {I_MELEE, mine({I_MELEE, pick().melee}) ? pick().melee : 5};
  if (place == 4) { Item i = placed(pick().five); return i.kind == I_GUN && mine(i) && !(i == Item{I_GUN, mainGun()}) ? i : Item{I_EXTRA, 0}; }
  if (place >= EX) { int worn[3]; profile.wornExtra(cls, worn); Item i = placed(worn[place - EX]); return mine(i) ? i : Item{I_EXTRA, 0}; }
  return {};
}
int gunOf(Item i) { return isGun(i.kind) || i.kind == I_MELEE ? of(i)["gun"].i() : 0; }
Item target() { Item i = slot < 2 || slot >= 4 ? at(slot) : at(0); return isGun(i.kind) ? i : at(0); }   // whose attachments and paint are worked on
bool fits(Item i) { return !isPart(i.kind) || !i.k || guns.takes(gunOf(target()), i.kind - I_OPTIC, i.k); }
// where it is worn: the number of its place, 100 (it is on), or 0
int used(Item i) {
  if (isPart(i.kind)) return ((profile.partsOf(gunOf(target())) >> ((i.kind - I_OPTIC) * 2)) & 3) == i.k ? 100 : 0;
  if (i.kind == I_CAMO) return profile.paintOf(gunOf(target())) == i.k ? 100 : 0;
  if (i.kind == I_PIC) return profile.pic == i.k ? 100 : 0;
  if (i.kind == I_BORDER) return profile.border == i.k ? 100 : 0;
  if (i.kind == I_CARD) return profile.card == i.k ? 100 : 0;
  for (int p : {0, 1, 2, 4, 5, 6, 7}) if (at(p) == i && !(i.kind == I_EXTRA && !i.k)) return p + 1;
  return 0;
}
void say(const std::string& t) { bad = t; badT = 0; }
void set(int gun, int parts, int paint) { profile.setup[gun] = {parts, paint}; profile.save(); }
void wear(int place, Item i) {
  if (place == 0 && i.kind == I_GUN && !inClass(i.k)) for (int c = 0; c < 5; c++) for (int q = 0; q < CLASSES_[c].count; q++) if (CLASSES_[c].guns[q] == i.k) { cls = c; c = 5; break; }
  if (place == 0) pick().gun = i.k;
  else if (place == 1) pick().side = i.k;
  else if (place == 2) pick().melee = i.k;
  else {
    if (isGun(i.kind) && at(i.kind == I_GUN ? 0 : 1) == i) { say(std::string("That is already in slot ") + (i.kind == I_GUN ? "1" : "2")); return; }
    if (i.kind == I_SIDE || (i.kind == I_GUN && (place > EX || !Profile::sub(i.k)))) { say("Only a submachine gun goes there, in slot 5 or 6"); return; }
    // (one submachine gun: in the fifth or the sixth)
    if (i.kind == I_GUN) { pick().five = 0; if (pick().extra[0] >= 64) pick().extra[0] = 0; }
    if (place == 4) pick().five = i.kind == I_GUN ? codeOf(i) : 0;
    else {
    for (int q = 0; q < 3; q++) if (q != place - EX && codeOf(i) && pick().extra[q] == codeOf(i)) pick().extra[q] = 0;
    pick().extra[place - EX] = codeOf(i); }
  }
  slot = place;
  profile.klass = cls;
  profile.save();
}

// ---------------------------------------------------------------- pictures
void photo(Box b, const Tex* t, int item, float a = 1) {
  if (t) { float k = std::min(b.w / Gallery::GW, b.h / Gallery::GH), w = Gallery::GW * k, h = Gallery::GH * k; ui.tex({b.x + (b.w - w) / 2, b.y + (b.h - h) / 2, w, h}, t->srv, Ink(1, 1, 1, a)); }
  else if (item) Hud::gunPic(b, item, Ink(1, 1, 1, a));
}
void coin(float x, float y, float s, Ink c = Ink(GOLD)) { ui.rect({x, y, s, s}, c); ui.text(x + s / 2, y + s * 0.80f, "D", F_SAIRA_BOLD, s * 0.86f, Ink(0x0a121a), MID_); }
int shopParts(const Json& o) { return (o["fit"].i() & 1 ? 1 : 0) | (o["quiet"] ? 1 << 2 : 0); }   // as it comes out of the shop
u32 hexOf(const std::string& s) { return s.size() == 7 ? (u32)std::strtoul(s.c_str() + 1, nullptr, 16) : 0x405060; }
void art(Box b, Item i, bool own) {
  const Json& o = of(i);
  switch (i.kind) {
    case I_GUN: case I_SIDE: { int g = o["gun"].i(); photo(b, gallery.weapon(g, own ? profile.partsOf(g) : shopParts(o), own ? profile.paintOf(g) : 0), g); break; }
    case I_MELEE: photo(b, gallery.weapon(o["gun"].i(), 0, 0), o["gun"].i()); break;
    case I_EXTRA: { int g = o["item"].i(); if (!g) break; if (guns.blasts(g)) photo(b, gallery.weapon(g, 0, 0), g); else Hud::gunPic({b.x + b.w * 0.2f, b.y + b.h * 0.08f, b.w * 0.6f, b.h * 0.84f}, g); break; }
    case I_SLOT: ui.textIn(b, std::to_string(i.k + EX + 1), F_OSWALD, std::min(54.0f, b.h * 0.7f), Ink(BRIGHT)); break;
    case I_PACK: {
      Ink a{hexOf(o["hue"][0].str())}, c{hexOf(o["hue"][1].str())};
      Box q = b.in(2);
      ui.panel(q, {a, a.mixed(Ink(0x05090d), 0.6f)});
      ui.shade({q.x, q.y + q.h - 3, q.w, 3}, c, c.fade(0));
      int gun = 0;
      for (auto& k : o["items"].list()) { Item it = itemOf(k.str()); if (isGun(it.kind) || it.kind == I_SIDE) gun = gunOf(it); }
      if (!gun) gun = guns.ak;
      photo(q, gallery.weapon(gun, 0, o["camo"].i()), gun);
      break;
    }
    case I_OPTIC: case I_MUZZLE: case I_GRIP: case I_MAG: if (i.k) photo(b, gallery.part(i.kind - I_OPTIC, i.k), 0); else ui.pic({b.x + b.w / 2 - 14, b.y + b.h / 2 - 14, 28, 28}, "ico-xmark", Ink(DIM)); break;
    case I_CAMO: { int g = gunOf(target()); photo(b, gallery.weapon(g, profile.partsOf(g), i.k), g); break; }
    case I_PIC: case I_BORDER: { float s = std::min(b.w, b.h) - 6; Box q{b.x + (b.w - s) / 2, b.y + 3, s, s}; ui.pic(q, "pic-" + std::to_string(i.kind == I_PIC ? i.k : profile.pic)); if (i.kind == I_BORDER) ui.pic(q, "border-" + std::to_string(i.k)); break; }
    case I_CARD: { const Pic* p = ui.picture("strip-" + std::to_string(i.k)); if (!p) break; float k = std::min((b.w - 8) / p->w, (b.h - 8) / p->h); ui.pic({b.x + (b.w - p->w * k) / 2, b.y + (b.h - p->h * k) / 2, p->w * k, p->h * k}, "strip-" + std::to_string(i.k)); break; }
    default: break;
  }
}
// ---------------------------------------------------------------- numbers: the match's own
float score(float x, float worst) { return clampv(1 - std::sqrt(std::max(0.0f, x) / worst), 0.01f, 0.99f); }
void bars(int gun, int parts, float o[4]) {
  const GunDef* d = guns.of(gun);
  if (!d) { o[0] = o[1] = o[2] = o[3] = 0; return; }
  Player p;
  p.ground = true;
  p.slot[p.cur].item = gun; p.slot[p.cur].parts = parts;
  PartsFx f = guns.fx(parts, false);
  o[0] = std::sqrt(d->damage * d->pellets * f.dmg / 200);
  o[1] = 60 / std::max(d->rate, d->pellets > 1 && !d->auto_ ? 0.2f : 0.0f) / 850;
  o[2] = score(Match::spreadOf(p, *d, true), 0.04f);
  p.heat = 8;
  o[3] = score(Match::climbOf(p, *d, true), 0.12f);
}
void blows(Item i, float o[4]) {
  const GunDef* d = guns.of(gunOf(i));
  float x = of(i)["x"].f(1);
  if (!d) { o[0] = o[1] = o[2] = o[3] = 0; return; }
  o[0] = d->damage * x / 80; o[1] = d->altDamage * x / 140; o[2] = 0.28f / d->rate; o[3] = (d->range - 1.4f) / 1.1f;
}
void panel(Box b) { ui.panel(b, {Ink(0x0b151e, 0.96f), Ink(0x0b151e, 0.96f), 0, 1, Ink(0x3b5c72, 0.75f)}); }
}

// ---------------------------------------------------------------- the window
void Lobby::shop(Box, bool own, float dt) {
  struct PageOf { const char* name; std::vector<std::pair<Kind, const char*>> kinds; };
  static const PageOf PAGES[5] = {{"Weapons", {}}, {"Items", {{I_EXTRA, "Gear"}, {I_SLOT, "Slots"}}}, {"Packages", {{I_PACK, ""}}}, {"Attachments", {{I_OPTIC, "Optic"}, {I_MUZZLE, "Muzzle"}, {I_GRIP, "Grip"}, {I_MAG, "Magazine"}, {I_CAMO, "Camo"}}}, {"Character", {{I_PIC, "Avatar"}, {I_BORDER, "Border"}, {I_CARD, "Calling card"}}}};
  static const char* SORTS[5] = {"All", "I can buy now", "By level", "By price", "Not mine yet"};
  badT += dt;
  spun += (spin - spun) * ease(7, dt);
  if (shopPick == -1) { cls = clampv(profile.klass, 0, 4); slot = 0; flying = sortOpen = false; asked = {}; shopPick = 0; if (own && pg == 2) pg = 0; if (shopTab) pg = shopTab, shopTab = 0; if (!sel[0]) sel[0] = {I_GUN, 8}; sel[1] = at(0); }
  if (own && pg == 2) pg = 0;
  bool under = ui.blocked;               // (the settings lie over it)
  ui.rect({0, 0, ui.W, ui.H}, Ink(0x03070b, 0.66f));
  float w = 1200, h = std::min(ui.H - 56, 700.0f), x = (ui.W - w) / 2, y = (ui.H - h) / 2;
  Box win{x, y, w, h};
  bool shut = ui.pressed && !asked && !win.has(ui.mx, ui.my);
  ui.glow(win, Ink(0, 0, 0, 0.8f), 30);
  ui.panel(win, {Ink(0x0f1c28, 0.985f), Ink(0x0a131b, 0.985f), 0, 1.2f, Ink(0x4f8db4, 0.95f)});
  ui.blocked = under || asked;
  // ---- its top
  ui.panel({x + 1, y + 1, w - 2, 46}, {Ink(0x14293a), Ink(0x0f1d29)}); ui.rect({x + 1, y + 47, w - 2, 1}, Ink(0x3b5c72, 0.8f));
  for (int i = 0; i < 2; i++) {
    bool on = (i == 1) == own;
    Box b{x + 16 + i * 126.0f, y + 1, i ? 160.0f : 124.0f, 46};
    bool hot = ui.hot(b);
    if (on) { ui.panel(b, {Ink(0x25526f), Ink(0x15303f)}); ui.rect({b.x, b.y, b.w, 2.4f}, Ink(CYAN)); }
    Ink c = on ? Ink(0xffffff) : Ink(hot ? 0xd6e6ef : 0x7f98a6);
    if (i) ui.pic({b.x + 24, b.y + 14, 18, 18}, "bag", c); else coin(b.x + 26, b.y + 16, 14, c);
    ui.text(b.x + (i ? 52 : 50), b.y + 30, i ? "INVENTORY" : "SHOP", F_OSWALD_LIGHT, 17, c);
    if (!on && clicked(b)) { page_(i); return; }
  }
  if (button({x + w - 102, y + 9, 86, 29}, "CLOSE", S_PLAIN, 13) || shut) { page_(2); return; }
  ui.text(x + w - 118, y + 29, thousands(profile.dinar()) + " Dinar", F_SAIRA_BOLD, 14.5f, Ink(GOLD), RIGHT_);

  float top = y + 58, foot = 138, up = h - 58 - 12 - foot - 14, lx = x + 16, lw = 540;
  // ---------------------------------------------------------------- oneself
  panel({lx, top, lw, up});
  for (int k = 0; k < 5; k++) {
    Box b{lx + 1 + k * (lw - 2) / 5, top + 1, (lw - 2) / 5, 32};
    bool on = k == cls, hot = ui.hot(b);
    if (on) { ui.panel(b, {Ink(0x1d4158), Ink(0x153041)}); ui.rect({b.x, b.y + b.h - 2, b.w, 2}, Ink(CYAN)); } else if (hot) ui.rect(b, Ink(0x1d4158, 0.5f));
    std::string n = "0" + std::to_string(k + 1);
    float nw = ui.width(n, F_SAIRA, 13) + 7 + ui.width(upper(CLASSES_[k].name), F_SAIRA, 13.5f), nx = b.x + (b.w - nw) / 2;
    ui.text(nx, b.y + 21, n, F_SAIRA, 13, Ink(on ? BRIGHT : 0x5b7d93)); ui.text(nx + nw, b.y + 21, upper(CLASSES_[k].name), F_SAIRA, 13.5f, Ink(on ? 0xffffff : 0x9db3c0), RIGHT_);
    if (!on && clicked(b)) cls = k, slot = 0, flying = false, profile.klass = k, profile.save(), sel[1] = at(0);
  }
  Box mb{lx + 1, top + 34, 330, up - 35};
  ui.glow({mb.x + 70, mb.y + 60, mb.w - 140, mb.h - 130}, Ink(0x2b6d96, 0.40f), 70, 60);
  Item cur = sel[own], show = isGun(cur.kind) || cur.kind == I_MELEE ? cur : isPart(cur.kind) || cur.kind == I_CAMO ? target() : at(slot < 3 ? slot : 0);
  {
    int g = gunOf(show), parts = isGun(show.kind) ? (mine(show) ? profile.partsOf(g) : shopParts(of(show))) : 0, paint = isGun(show.kind) && mine(show) ? profile.paintOf(g) : 0;
    if (isPart(cur.kind) && fits(cur)) { int s = (cur.kind - I_OPTIC) * 2; parts = (parts & ~(3 << s)) | cur.k << s; }
    if (cur.kind == I_CAMO) paint = cur.k;
    man.turn = spun;
    gallery.figure(man, (int)(mb.w * ui.U), (int)(mb.h * ui.U), dt, 1, g, parts, paint, 1.04f, 0.02f);
    if (man.tex) ui.tex(mb, man.tex.srv);
  }
  for (int d = 0; d < 2; d++) {
    Box b{d ? mb.x + mb.w - 40 : mb.x + 8, mb.y + mb.h / 2 - 22, 32, 44};
    Ink c(ui.hot(b) ? 0xffffff : CYAN);
    float cx = b.x + 16, cy = b.y + 22, s = d ? 1.0f : -1.0f;
    ui.line(cx - 6 * s, cy - 10, cx + 6 * s, cy, 3.4f, c); ui.line(cx + 6 * s, cy, cx - 6 * s, cy + 10, 3.4f, c);
    if (clicked(b)) spin += d ? PI / 4 : -PI / 4;
  }
  // the eight places
  float px = lx + 334, pw = lw - 337, ph = (up - 35 - 4 - 7 * 3) / 8;
  Box flyBox{lx + lw + 6, top, 256, up};
  for (int k = 0, at_ = 0; k < 8; k++) {
    if (k >= EX && !mine({I_SLOT, k - EX})) continue;   // (not theirs: it is only in the shop)
    Box b{px, top + 36 + at_++ * (ph + 3), pw, ph};
    bool fixed = k == 3, on = slot == k && flying, five = k == 4 && isGun(at(4).kind), medic = cls == 2 && !five;
    Item i = at(k);
    const int lay = cls == 0 ? profile.kitOf(0).lay[0] : Match::charges(profile.kitOf(cls));
    bool none = (k == 4 && !medic && !lay && !five) || (k >= EX && i == Item{I_EXTRA, 0});
    bool hot = !fixed && ui.hot(b);
    ui.panel(b, {on ? Ink(0x2f7ba6, 0.95f) : Ink(hot ? 0x2a4a61 : 0x1d3445, 0.95f), on ? Ink(0x245f82, 0.95f) : Ink(hot ? 0x203c50 : 0x142633, 0.95f), 0, on ? 1.6f : 1, Ink(on ? 0xbfe8ff : 0x3b5c72, 0.8f)});
    ui.text(b.x + 7, b.y + 15, std::to_string(k + 1), F_SAIRA, 13, Ink(GOLD));
    {
      std::string n = k == 3 ? "Grenade" : k == 4 && !five ? (medic ? "HP shot" : lay == guns.claymore ? "Claymores" : lay == guns.betty ? "Bouncing betties" : lay ? guns.made(lay) : "Empty") : none ? "Empty" : of(i)["name"].str();
      Box pb{b.x + 74, b.y + 2, b.w - 96, b.h - 4};
      if (k == 3) photo(pb, gallery.weapon(guns.grenade, 0, 0), guns.grenade); else if (k == 4 && medic) Hud::gunPic(pb, guns.hp); else if (k == 4 && lay && !five) Hud::gunPic(pb, lay); else if (!none) art(pb, i, true);
      ui.text(b.x + 7, b.y + ph - 7, n, F_SAIRA, 13, Ink(none ? 0x6f8896 : 0xffffff), LEFT_, 0, 0.8f);
      if (!fixed) { float ax = b.x + b.w - 11, ay = b.y + ph / 2; Ink c(on ? 0xffffff : CYAN); ui.line(ax - 2, ay - 4.5f, ax + 2.4f, ay, 1.8f, c); ui.line(ax + 2.4f, ay, ax - 2, ay + 4.5f, 1.8f, c); }
    }
    if (!fixed && clicked(b)) {
      flying = !(slot == k && flying); slot = k; flyScroll = {};
      if (own && !none) sel[1] = i, pg = 0;
    }
  }

  // ---------------------------------------------------------------- the wall
  bool keep = ui.blocked;
  if (flying && ui.cursor && flyBox.has(ui.mx, ui.my)) ui.blocked = true;
  float wx = lx + lw + 16, ww = x + w - 16 - wx, wy = top;
  {
    int n = own ? 4 : 5, c = 0;
    float bw = (ww - (n - 1) * 3) / n;
    for (int p = 0; p < 5; p++) {
      if (own && p == 2) continue;
      Box b{wx + c++ * (bw + 3), wy, bw, 33};
      bool on = p == pg, hot = ui.hot(b);
      ui.panel(b, {on ? Ink(0x23597a) : Ink(hot ? 0x1b3547 : 0x101d28), on ? Ink(0x1a4560) : Ink(hot ? 0x142938 : 0x0c161f), 0, 1, Ink(on ? CYAN : LINE, on ? 1 : 0.7f)});
      ui.textIn(b, PAGES[p].name, F_SAIRA, 14.5f, Ink(on ? 0xffffff : 0xa9c0cd));
      if (!on && clicked(b)) pg = p, wallScroll = {}, sortOpen = false;
    }
  }
  // which of them
  std::vector<std::pair<std::string, int>> subs{{"All", -1}};
  if (pg == 0) { for (int k = 0; k < 5; k++) subs.push_back({CLASSES_[k].name, k}); subs.push_back({"Sidearms", 5}); subs.push_back({"Melee", 6}); }
  else if (PAGES[pg].kinds.size() > 1) for (int k = 0; k < (int)PAGES[pg].kinds.size(); k++) if (PAGES[pg].kinds[k].first != I_SLOT) subs.push_back({PAGES[pg].kinds[k].second, k});
  float sx = wx + 8;
  for (auto& [name, k] : subs) {
    float tw = ui.width(name, F_SAIRA, 13.5f);
    Box b{sx - 7, wy + 38, tw + 14, 25};
    bool on = sub[pg] == k;
    ui.text(sx, wy + 55, name, F_SAIRA, 13.5f, Ink(on ? BRIGHT : ui.hot(b) ? 0xffffff : 0x9db3c0));
    if (on) ui.rect({b.x, b.y + b.h - 1.6f, b.w, 1.6f}, Ink(CYAN));
    if (clicked(b)) sub[pg] = k, wallScroll = {};
    sx += tw + 19;
  }
  Box sb{x + w - 16 - 116, wy + 39, 116, 23};
  if (!own) {
    ui.text(sb.x - 8, wy + 55, "Sort", F_SAIRA, 13, Ink(0x9db3c0), RIGHT_);
    ui.panel(sb, {Ink(0x070d13), Ink(0x070d13), 0, 1, Ink(ui.hot(sb) ? BRIGHT : LINE)});
    ui.textIn({sb.x + 9, sb.y, sb.w - 20, sb.h}, SORTS[sorting], F_SAIRA, 13, Ink(0xffffff), LEFT_);
    ui.line(sb.x + sb.w - 15, sb.y + 9, sb.x + sb.w - 11, sb.y + 13.5f, 1.6f, Ink(0xffffff)); ui.line(sb.x + sb.w - 11, sb.y + 13.5f, sb.x + sb.w - 7, sb.y + 9, 1.6f, Ink(0xffffff));
    if (clicked(sb)) sortOpen = !sortOpen;
  }
  if (sortOpen && ui.cursor && Box{sb.x, sb.y, sb.w, sb.h * 6 + 4}.has(ui.mx, ui.my)) ui.blocked = true;
  // the cards
  std::vector<Item> list;
  auto put = [&](Kind k, int i) { Item it{k, i}; if (!works(it)) return; if (own ? !(mine(it) && fits(it) && (i || !(isPart(k) || k == I_EXTRA || k == I_CAMO)) && k != I_SLOT) : !sold(it) && k != I_PACK) return; list.push_back(it); };
  int s = sub[pg];
  if (pg == 0) {
    if (s < 0 || s < 5) for (int i = 0; i < (int)listOf(I_GUN).size(); i++) { bool in_ = s < 0; if (s >= 0) for (int q = 0; q < CLASSES_[s].count; q++) in_ |= CLASSES_[s].guns[q] == i; if (in_) put(I_GUN, i); }
    if (s < 0 || s == 5) for (int i = 0; i < (int)listOf(I_SIDE).size(); i++) put(I_SIDE, i);
    if (s < 0 || s == 6) for (int i = 0; i < (int)listOf(I_MELEE).size(); i++) put(I_MELEE, i);
  } else for (int q = 0; q < (int)PAGES[pg].kinds.size(); q++) if (s < 0 || s == q) {
    if (PAGES[pg].kinds[q].first == I_EXTRA) eachExtra([&](int i) { put(I_EXTRA, i); });
    else for (int i = 0; i < (int)listOf(PAGES[pg].kinds[q].first).size(); i++) put(PAGES[pg].kinds[q].first, i);
  }
  if (!own) {
    if (sorting == 1) std::erase_if(list, [](Item i) { return whyNot(i) != MAY; });
    if (sorting == 4) std::erase_if(list, [](Item i) { return mine(i); });
    if (sorting == 3) std::stable_sort(list.begin(), list.end(), [](Item a, Item b) { return priceOf(a) < priceOf(b); });
    else if (sorting) std::stable_sort(list.begin(), list.end(), [](Item a, Item b) { return of(a)["level"].i(1) < of(b)["level"].i(1); });
  }
  if (std::find(list.begin(), list.end(), sel[own]) == list.end() && !list.empty()) { sel[own] = list[0]; for (auto& i : list) if (used(i)) { sel[own] = i; break; } }
  Box g{wx, wy + 69, ww, up - 69};
  float cw = (ww - 8 - 2 * 8) / 3, ch = std::max(108.0f, (g.h - 2 * 8) / 3), all = std::ceil(list.size() / 3.0f) * (ch + 8) - 8;
  scrolled(g, wallScroll, all);
  bool doit = false;
  for (size_t n = 0; n < list.size(); n++) {
    Item i = list[n];
    Box c{g.x + (n % 3) * (cw + 8), g.y + (n / 3) * (ch + 8) - wallScroll.at, cw, ch};
    if (c.y > g.y + g.h || c.y + c.h < g.y) continue;
    const Json& o = of(i);
    bool on = i == sel[own], have = mine(i), hot = ui.hot(c);
    No no = whyNot(i);
    if (on) ui.glow(c, Ink(0x2fb2ec, 0.35f), 12);
    ui.panel(c, {Ink(0x0b141c), Ink(0x0b141c), 0, on ? 1.8f : 1, Ink(on ? 0xbfe8ff : hot ? 0x6fa7c8 : 0x2c4555, on ? 1 : 0.8f)});
    ui.text(c.x + 9, c.y + 16.5f, ui.cut(o["name"].str(), F_SAIRA, 13.5f, cw - 60), F_SAIRA, 13.5f, Ink(0xffffff));
    Box pb{c.x + 1, c.y + 24, cw - 2, ch - 24 - 25};
    ui.panel(pb, {Ink(on ? 0x3d8fbd : hot ? 0x2a5876 : 0x1f3f55, 0.95f), Ink(on ? 0x1d5475 : 0x101f2b, 0.95f)});
    if (isGun(i.kind)) {
      static const char* T[4] = {"take-optic", "take-muzzle", "take-grip", "take-mag"};
      for (int q = 0; q < 4; q++) { bool takes = false; for (int z = 1; z < 4; z++) takes |= guns.takes(gunOf(i), q, z); ui.pic({pb.x + 7, pb.y + 5 + q * (pb.h - 8) / 4, 11, 11}, T[q], takes ? Ink(on ? 0xffffff : CYAN) : Ink(0x5f7785, 0.55f)); }
    }
    art({pb.x + (isGun(i.kind) ? 24 : 8), pb.y + 3, pb.w - (isGun(i.kind) ? 32 : 16), pb.h - 6}, i, own);
    if (!own && no == TOO_LOW) ui.rect(pb, Ink(0x060b10, 0.45f));
    float fy = c.y + ch - 8;
    ui.text(c.x + 9, fy, (i.kind == I_GUN && Profile::sub(i.k) ? "Slot 1, 5, 6" : WHERE[i.kind]), F_SAIRA, 12.5f, Ink(0xb4c6d0));
    int u = used(i);
    float fx = c.x + cw - 9;
    if (u) ui.text(fx, fy, u < 100 ? "In slot " + std::to_string(u) : "In use", F_SAIRA, 12.5f, Ink(GREEN), RIGHT_);
    else if (own) { const GunDef* d = guns.of(gunOf(i)); if (isGun(i.kind) && d) ui.text(fx, fy, std::to_string(guns.magOf(*d, profile.partsOf(d->id))) + " rounds", F_SAIRA, 12.5f, Ink(0xffffff), RIGHT_); }
    else if (have) ui.text(fx, fy, "Owned", F_SAIRA, 12.5f, Ink(GREEN), RIGHT_);
    else if (no == TOO_LOW) ui.text(fx, fy, "Level " + std::to_string(o["level"].i(1)), F_SAIRA, 12.5f, Ink(0xff9a7a), RIGHT_);
    else { coin(fx - 10, fy - 10, 10); ui.text(fx - 15, fy, thousands(priceOf(i)), F_SAIRA, 13, Ink(GOLD), RIGHT_); }
    if (!own && i.kind == I_PACK && !have) { ui.rect({c.x + cw - 44, c.y + 4, 38, 16}, Ink(0xb8332a)); ui.textIn({c.x + cw - 44, c.y + 4, 38, 16}, "-20%", F_SAIRA_BOLD, 11, Ink(0xffffff)); }
    if (doubled(c)) sel[own] = i, doit = true; else if (clicked(c)) sel[own] = i, badT = 9;
  }
  if (list.empty()) ui.text(g.x + 12, g.y + 30, own ? "Nothing of this kind is yours yet. Look in the shop." : sorting == 1 ? "Nothing here for your Dinar and level yet." : "You have all of it.", F_SAIRA, 14, Ink(DIM));
  ui.unclip();
  scrollBar(g, wallScroll, all);
  ui.blocked = keep;
  if (sortOpen && !own) {
    for (int i = 0; i < 5; i++) {
      Box b{sb.x, sb.y + (i + 1) * sb.h + 1, sb.w, sb.h};
      bool hot = ui.hot(b);
      ui.panel(b, {Ink(hot ? 0x23597a : 0x0b151e), Ink(hot ? 0x23597a : 0x0b151e), 0, 0.8f, Ink(LINE)});
      ui.textIn({b.x + 9, b.y, b.w, b.h}, SORTS[i], F_SAIRA, 13, Ink(i == sorting ? BRIGHT : 0xffffff), LEFT_);
      if (clicked(b)) sorting = i, sortOpen = false, wallScroll = {};
    }
    if (ui.pressed && !ui.hot(sb)) sortOpen = false;
  }

  // ---------------------------------------------------------------- along the foot
  float fy = y + h - 14 - foot;
  Box purse{lx, fy, 203, foot}, it{lx + 216, fy, 324, foot}, says{lx + 553, fy, 372, foot}, deal{lx + 938, fy, x + w - 16 - lx - 938, foot};
  for (Box b : {purse, it, says, deal}) panel(b);
  {
    int have = 0, n = 0;
    for (int k = 0; k < I_NONE; k++) if (k != I_PACK) {
      auto one = [&](int i) { if (works({(Kind)k, i}) && sold({(Kind)k, i})) n++, have += mine({(Kind)k, i}); };
      if (k == I_EXTRA) eachExtra(one); else for (int i = 0; i < (int)listOf((Kind)k).size(); i++) one(i);
    }
    const std::pair<const char*, std::string> L[3] = {{"Dinar", thousands(profile.dinar())}, {"Level", std::to_string(profile.level()) + ", " + rankName(profile.level())}, {"Owned", std::to_string(have) + " of " + std::to_string(n)}};
    for (int i = 0; i < 3; i++) { Box r{purse.x + 10, purse.y + 14 + i * 38.0f, purse.w - 20, 32}; ui.rect(r, Ink(0x142533, 0.9f)); ui.textIn({r.x + 10, r.y, 80, r.h}, L[i].first, F_SAIRA, 13, Ink(0xa9c0cd), LEFT_); ui.textIn({r.x + 60, r.y, r.w - 69, r.h}, ui.cut(L[i].second, F_SAIRA, 13, r.w - 74), F_SAIRA, 13, Ink(i ? 0xffffff : GOLD), RIGHT_); }
  }
  cur = sel[own];
  if (cur) {
    const Json& o = of(cur);
    bool have = mine(cur);
    No no = whyNot(cur);
    ui.panel({it.x + 1, it.y + 1, it.w - 2, 30}, {Ink(0x1a3547), Ink(0x142a39)});
    ui.text(it.x + 12, it.y + 21, o["name"].str(), F_SAIRA, 15, Ink(0xffffff));
    ui.text(it.x + it.w - 12, it.y + 21, cur.kind == I_PACK ? "Package" : have ? "Inventory: in" : "Inventory: out", F_SAIRA, 13, Ink(have ? GREEN : 0x9db3c0), RIGHT_);
    art({it.x + 30, it.y + 34, it.w - 60, it.h - 38}, cur, have);
    // what it does, next to what one has
    float a[4], b[4];
    const char* const* names;
    static const char *const GUNB[4] = {"Damage", "Speed", "Accuracy", "Control"}, *const BLOWB[4] = {"Damage", "Heavy", "Speed", "Reach"};
    bool bar = false, than = false;
    names = GUNB;
    int ammo = 0;
    if (isGun(cur.kind)) {
      int gun = gunOf(cur), parts = have ? profile.partsOf(gun) : shopParts(o);
      Item to = at(cur.kind == I_GUN ? 0 : 1);
      bars(gun, parts, a); bar = true;
      if (!(to == cur)) bars(gunOf(to), profile.partsOf(gunOf(to)), b), than = true;
      ammo = guns.magOf(*guns.of(gun), parts);
    } else if (isPart(cur.kind) && fits(cur)) {
      int gun = gunOf(target()), p = profile.partsOf(gun), z = (cur.kind - I_OPTIC) * 2;
      bars(gun, (p & ~(3 << z)) | cur.k << z, a); bars(gun, p & ~(3 << z), b); bar = than = true;
      ammo = guns.magOf(*guns.of(gun), (p & ~(3 << z)) | cur.k << z);
    } else if (cur.kind == I_MELEE) { names = BLOWB; blows(cur, a); bar = true; if (!(at(2) == cur)) blows(at(2), b), than = true; }
    float ty = says.y + 24;
    if (bar) for (int i = 0; i < 4; i++) {
      int pc = (int)std::lround(100 * clampv(a[i], 0.03f, 1.0f)), by = than ? pc - (int)std::lround(100 * clampv(b[i], 0.03f, 1.0f)) : 0;
      ui.text(says.x + 18, ty, names[i], F_SAIRA, 13.5f, Ink(0xffffff));
      for (int q = 0; q < 28; q++) ui.rect({says.x + 100 + q * 5.9f, ty - 8.5f, 4.4f, 8}, q < pc * 28 / 100.0f ? Ink(CYAN) : Ink(0x22323e));
      ui.text(says.x + 312, ty, std::to_string(pc) + "%", F_SAIRA, 13.5f, Ink(0xffffff), RIGHT_);
      if (by) ui.text(says.x + 322, ty, (by > 0 ? "+" : "\xE2\x88\x92") + std::to_string(std::abs(by)), F_SAIRA, 13.5f, Ink(by > 0 ? GREEN : RED));
      ty += 19;
    }
    if (bar) ty += 3;
    std::string text;
    if (ammo) text = std::to_string(ammo) + " rounds a magazine. ";
    text += o.has("note") ? o["note"].str() : o.has("blurb") ? o["blurb"].str() + (o["blurb"].str().back() == '.' ? "" : ".") : "";
    if (cur.kind == I_EXTRA) text += " You have it every life. Goes in slot 6, 7 or 8.";
    if (cur.kind == I_SLOT) text = "One more place to carry gear. It stays yours.";
    if (cur.kind == I_CAMO) text = "For every gun you own.";
    if (cur.kind == I_PIC) text = "The picture others see on your card.";
    if (cur.kind == I_BORDER) text = "It goes round your picture.";
    if (cur.kind == I_CARD) text = "What whoever you shoot sees you by.";
    if (cur.kind == I_PACK) {
      float bx = says.x + 14;
      for (auto& k : o["items"].list()) { Item q = itemOf(k.str()); Box bb{bx, says.y + 12, 82, 62}; ui.panel(bb, {Ink(0x142533), Ink(0x0d1a24), 0, 1, Ink(LINE, 0.6f)}); art({bb.x + 3, bb.y + 2, bb.w - 6, bb.h - 18}, q, false); ui.textIn({bb.x, bb.y + bb.h - 16, bb.w, 14}, ui.cut(of(q)["name"].str(), F_SAIRA, 10.5f, bb.w - 4), F_SAIRA, 10.5f, Ink(profile.own.count(k.str()) ? GREEN : 0xd6e3ea)); bx += 87; }
      ty = says.y + 92;
    }
    for (auto& l : ui.wrap(text, F_SAIRA, 13.5f, says.w - 34)) { ui.text(says.x + 18, ty, l, F_SAIRA, 13.5f, Ink(0xc7d6de)); ty += 17; }
    // what to do about it
    Box act{deal.x + 14, deal.y + deal.h - 46, deal.w - 28, 34};
    float dy = deal.y + 24;
    auto line = [&](const std::string& s, Ink c, float size = 13) { for (auto& l : ui.wrap(s, F_SAIRA, size, deal.w - 28)) { ui.text(deal.x + 14, dy, l, F_SAIRA, size, c); dy += size + 3.5f; } };
    if (badT < 4) line(bad, Ink(0xff9a7a));
    else if (!have) {
      coin(deal.x + 14, dy - 13, 15); ui.text(deal.x + 36, dy, thousands(priceOf(cur)), F_SAIRA_BOLD, 18, Ink(GOLD)); dy += 21;
      if (no == TOO_LOW) line("Sold from level " + std::to_string(o["level"].i(1)) + ". You are level " + std::to_string(profile.level()) + ".", Ink(0xff9a7a));
      else if (no == TOO_POOR) line("You need " + thousands(priceOf(cur) - profile.dinar()) + " more Dinar.", Ink(0xff9a7a));
      else line("You will have " + thousands(profile.dinar() - priceOf(cur)) + " left.", Ink(0xa9c0cd));
    }
    if (!have) { if (button(act, "BUY", S_GOLD, 16, no == MAY) || (doit && no == MAY)) asked = cur; }
    else if (cur.kind == I_PACK || cur.kind == I_SLOT) { if (badT >= 4) line("Yours", Ink(0xffffff), 14); button(act, "OWNED", S_PLAIN, 16, false); }
    else if (!fits(cur)) { if (badT >= 4) line("It does not go on your " + of(target())["name"].str() + ". Pick another weapon on the left.", Ink(0xff9a7a)); button(act, "USE", S_MAIN, 16, false); }
    else {
      int u = used(cur);
      bool on_ = isPart(cur.kind) || cur.kind == I_CAMO;
      int gun = gunOf(target()), parts = profile.partsOf(gun), paint = profile.paintOf(gun), z = (cur.kind - I_OPTIC) * 2;
      int place = (slot == 4 || slot == EX) && cur.kind == I_GUN && Profile::sub(cur.k) ? slot : slot >= EX && cur.kind == I_EXTRA ? slot : cur.kind == I_GUN ? 0 : cur.kind == I_SIDE ? 1 : cur.kind == I_MELEE ? 2 : EX;
      if (cur.kind == I_EXTRA && slot < EX) { for (int q = 0; q < 3; q++) if (mine({I_SLOT, q}) && !pick().extra[q]) { place = EX + q; break; } }
      if (badT >= 4) { line(u && u < 100 ? "In slot " + std::to_string(u) : on_ ? "On your " + of(target())["name"].str() : u ? "You wear it" : "Yours", Ink(0xffffff), 14); if (!u && !on_ && cur.kind <= I_EXTRA) line("Goes into slot " + std::to_string(place + 1) + (place == 0 && !inClass(cur.k) ? " of the class that carries it." : "."), Ink(0xa9c0cd)); }
      bool off = u && (on_ || (u >= EX && u < 100));
      if (button(act, off ? "TAKE OFF" : u ? "IN USE" : "USE", off ? S_PLAIN : S_MAIN, 16, off || !u) || (doit && !u)) {
        if (isPart(cur.kind)) set(gun, (parts & ~(3 << z)) | (u ? 0 : cur.k) << z, paint);
        else if (cur.kind == I_CAMO) set(gun, parts, u ? 0 : cur.k);
        else if (cur.kind == I_PIC) profile.pic = cur.k, profile.save();
        else if (cur.kind == I_BORDER) profile.border = cur.k, profile.save();
        else if (cur.kind == I_CARD) profile.card = cur.k, profile.save();
        else if (off) (u == 5 ? pick().five : pick().extra[u - 1 - EX]) = 0, profile.save();
        else wear(place, cur);
      }
    }
  }

  // ---------------------------------------------------------------- what may go into the place that is pressed
  if (flying && slot != 3) {
    ui.glow(flyBox, Ink(0, 0, 0, 0.7f), 18);
    ui.panel(flyBox, {Ink(0x0c1822, 0.99f), Ink(0x0c1822, 0.99f), 0, 1.4f, Ink(0xbfe8ff, 0.9f)});
    ui.panel({flyBox.x + 1, flyBox.y + 1, flyBox.w - 2, 32}, {Ink(0x2f7ba6), Ink(0x245f82)});
    ui.text(flyBox.x + 13, flyBox.y + 22, "SLOT " + std::to_string(slot + 1) + ": ITEM LIST", F_SAIRA, 13.5f, Ink(0xffffff));
    std::vector<Item> l;
    if (slot == 2) for (int i = 0; i < (int)listOf(I_MELEE).size(); i++) l.push_back({I_MELEE, i});
    if (slot >= EX) eachExtra([&](int i) { l.push_back({I_EXTRA, i}); });
    if (slot == 0) for (int i = 0; i < CLASSES_[cls].count; i++) l.push_back({I_GUN, CLASSES_[cls].guns[i]});
    if (slot == 4) l.push_back({I_EXTRA, 0});
    if (slot == 4 || slot == EX) for (int i = 0; i < (int)listOf(I_GUN).size(); i++) if (Profile::sub(i) && i != mainGun()) l.push_back({I_GUN, i});
    if (slot == 1) for (int i = 0; i < (int)listOf(I_SIDE).size(); i++) l.push_back({I_SIDE, i});
    std::erase_if(l, [](Item i) { return !mine(i) || !works(i); });
    Box in_{flyBox.x + 6, flyBox.y + 39, flyBox.w - 12, flyBox.h - 45};
    float rh = 60;
    scrolled(in_, flyScroll, l.size() * (rh + 5) - 5);
    for (size_t n = 0; n < l.size(); n++) {
      Item i = l[n];
      Box b{in_.x, in_.y + n * (rh + 5) - flyScroll.at, in_.w - 5, rh};
      if (b.y > in_.y + in_.h || b.y + rh < in_.y) continue;
      bool on = at(slot) == i, hot = ui.hot(b);
      ui.panel(b, {Ink(hot ? 0x25475c : 0x182b3a), Ink(hot ? 0x1b3546 : 0x111f2a), 0, on ? 1.8f : 1, Ink(on ? CYAN : 0x2c4555)});
      if (i.kind != I_EXTRA || i.k) art({b.x + 88, b.y + 3, b.w - 94, rh - 12}, i, true);
      ui.text(b.x + 9, b.y + rh - 9, slot == 4 && i.kind == I_EXTRA && cls != 1 ? "What your class has" : of(i)["name"].str(), F_SAIRA, 14, Ink(0xffffff), LEFT_, 0, 1);
      int u = used(i);
      if (on) ui.text(b.x + b.w - 7, b.y + 14, "In use", F_SAIRA, 12, Ink(GREEN), RIGHT_, 0, 1); else if (u) ui.text(b.x + b.w - 7, b.y + 14, "In slot " + std::to_string(u), F_SAIRA, 12, Ink(GOLD), RIGHT_, 0, 1);
      if (clicked(b)) { flying = false; if (!on) wear(slot, i); if (own) sel[1] = i.kind == I_EXTRA && !i.k ? at(0) : i; }
    }
    ui.unclip();
    scrollBar(in_, flyScroll, l.size() * (rh + 5) - 5);
    if (ui.pressed && !flyBox.has(ui.mx, ui.my)) flying = false;
  }

  // ---------------------------------------------------------------- are you sure
  ui.blocked = under;
  if (asked) {
    ui.rect(win, Ink(0x03070b, 0.62f));
    Box q{x + w / 2 - 190, y + h / 2 - 135, 380, 270};
    ui.glow(q, Ink(0, 0, 0, 0.8f), 24);
    ui.panel(q, {Ink(0x12222f), Ink(0x0b151e), 0, 1.4f, Ink(0x7fd6ff)});
    header({q.x + 1, q.y + 1, q.w - 2, 38}, "Buy " + of(asked)["name"].str() + "?", 17);
    art({q.x + 60, q.y + 48, q.w - 120, 116}, asked, false);
    ui.text(q.x + q.w / 2, q.y + 190, thousands(priceOf(asked)) + " Dinar. You will have " + thousands(profile.dinar() - priceOf(asked)) + " left.", F_SAIRA, 14, Ink(0xd6e3ea), MID_);
    if (button({q.x + 18, q.y + q.h - 54, 166, 38}, "CANCEL", S_PLAIN, 16) || (ui.pressed && !q.has(ui.mx, ui.my))) asked = {};
    else if (button({q.x + q.w - 184, q.y + q.h - 54, 166, 38}, "BUY", S_GOLD, 16)) { if (pay(asked)) { ui.sound = "ui_buy"; if (isGun(asked.kind) || asked.kind == I_MELEE || asked.kind == I_EXTRA) sel[1] = asked; } asked = {}; }
  }
}

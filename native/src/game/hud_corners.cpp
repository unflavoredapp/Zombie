// What stands in the corners of the picture: who got whom (top right), the map with ours beside it (bottom left), what is said over it, and who looks on (top left).
#include "hud.h"
#include "crowd.h"
#include "people.h"
#include "settings.h"

static const Ink WHITE{1, 1, 1, 1};
static const char* const CLASS[5] = {"cls-assault", "cls-scout", "cls-medic", "cls-sniper", "cls-heavy"};
// what somebody is to us: theirs red, ours blue, our squad and our friends green, ourselves white
Ink tieInk(int tie) { static const u32 C[4] = {0xff7a68, 0x74c6ff, 0x8af07a, 0xffffff}; return Ink(C[clampv(tie, 0, 3)]); }

// ---------------------------------------------------------------- the map
Box Hud::mapBox() { constexpr float S = 160; return {16, ui.H - 16 - S, S, S}; }
void Hud::corner(Play& p) {
  const Box m = mapBox();
  ui.glow({m.x + 2, m.y + 2, m.w - 4, m.h - 4}, Ink(0, 0, 0, 0.44f), 9);
  minimap(p, m, (p.map()->country() ? 170 : 46) / p.mapZoom, false, true);
  ui.panel(m, {Ink(0, 0, 0, 0), Ink(0, 0, 0, 0), 0, 1, Ink(0xbfe6f2, 0.24f)});
  // (which keys it listens to: said once, when a match begins)
  const float a = sat((11 - seenT) * 1.4f);
  if (a < 0.01f || p.spect) return;
  float x = m.x;
  const float y = m.y - 7;
  auto cap = [&](const std::string& k) { const float w = std::max(11.0f, ui.width(k, F_SAIRA_BOLD, 9.5f) + 5); ui.rect({x, y - 9, w, 11}, Ink(0x2bb8cc, 0.95f * a)); ui.textIn({x, y - 9, w, 11}, k, F_SAIRA_BOLD, 9.5f, WHITE.fade(a)); x += w + 3; };
  x += ui.text(x, y, "Zoom", F_SAIRA_BOLD, 10, Ink(0xe6f0f4, a), LEFT_, 0, 1) + 5; cap(settings.label(A_ZOOMIN)); cap(settings.label(A_ZOOMOUT));
  x += 9;
  x += ui.text(x, y, "Entire map", F_SAIRA_BOLD, 10, Ink(0xe6f0f4, a), LEFT_, 0, 1) + 5; cap(settings.label(A_MAP));
}

// ---------------------------------------------------------------- ours, beside it: what each of them is, how he is. Ourselves at the foot, a size larger
void Hud::mates(Play& p) {
  if (p.spect || p.mode == M_FFA || p.me >= (int)p.pl.size()) return;
  const bool war = p.mode == M_WAR;
  std::vector<const Player*> l;
  for (auto& q : p.pl) if (q.used && q.id != p.me && q.team == p.mine.team && (!war || q.squad == p.mine.squad)) l.push_back(&q);
  if (!war) std::stable_sort(l.begin(), l.end(), [](const Player* a, const Player* b) { return a->pal > b->pal; });
  if (l.size() > 7) l.resize(7);
  l.push_back(&p.pl[p.me]);
  const Box M = mapBox();
  const bool tight = l.size() > 5, to = war && p.order >= 0 && p.order < (int)p.fronts.size();
  const float x = M.x + M.w + 14, foot = M.y + M.h, OWN = tight ? 27 : 31, step = tight ? (M.h - OWN) / (l.size() - 1) : 32, all = OWN + (l.size() - 1) * step + (war ? 17 : 0);
  // (so that it can be read over snow and over sand: a dark that is gone before one sees where it ends)
  ui.band({M.x + M.w, foot - all - 10, 236, all + 16}, Ink(0x04080b, 0.46f), Ink(0x04080b, 0.46f), {0, 16, 190, 10});
  int there = 0;
  for (auto* q : l) there += q->alive && to && q->front == p.order;
  for (size_t i = 0; i < l.size(); i++) {
    const Player& q = *l[l.size() - 1 - i];
    const bool me = q.id == p.me, low = q.alive && q.hp < 35;
    const Ink full = me ? Ink(0xf4faf2) : tieInk(war || q.pal ? 2 : 1), c = q.alive ? full : Ink(0x98a3a9);
    const float h = me ? 3.6f : tight ? 1.8f : 2.4f, w = me ? 118 : tight ? 66 : 76, fs = me ? 15.5f : tight ? 12 : 13.5f, is = me ? 14 : tight ? 11 : 12.5f;
    const float by = foot - h - (i ? OWN + (i - 1) * step : 0), ty = by - (me ? 6.5f : tight ? 3.8f : 5), my = ty - fs * 0.35f;
    // what he is (or that he is down), which of the squad, his name
    float tx = x;
    ui.pic({tx + 7 - is / 2, my - is / 2, is, is}, q.alive ? CLASS[clampv(q.klass, 0, 4)] : "ico-skull", c);
    tx += 19;
    if (war) {
      int no = 1;
      for (auto* o : l) no += o->id < q.id;
      const float r = me ? 7 : 6.4f;
      ui.panel({tx - 1, my - r, 2 * r, 2 * r}, {c, c, r}); ui.textIn({tx - 1, my - r, 2 * r, 2 * r}, std::to_string(no), F_SAIRA_BOLD, r * 1.62f, Ink(0x0b1510));
      tx += 2 * r + 4;
    }
    ui.rect({tx, my - fs * 0.42f, 1, fs * 0.84f}, c.fade(0.45f));
    tx += 6;
    tx += ui.text(tx, ty, ui.cut(q.name, F_SAIRA_BOLD, fs, 132), F_SAIRA_BOLD, fs, c, LEFT_, 0.005f, 1);
    if (!q.alive && q.respawnT > 0 && p.mode != M_BOMB) ui.text(tx + 8, ty, std::to_string((int)std::ceil(q.respawnT)), F_SAIRA_BOLD, fs - 1, Ink(0xd6dee2), LEFT_, 0, 1);
    // how he is
    ui.rect({x, by, w, h}, c.fade(q.alive ? 0.24f : 0.16f));
    if (q.alive) { const float hp = me ? hpShown : q.hp; if (!low) ui.glow({x, by, w * sat(hp / 100), h}, full.fade(0.30f), 3); ui.rect({x, by, w * sat(hp / 100), h}, low ? Ink(0xff6a4e) : full); }
    // whether he is where we are all to go: there, or on his way
    if (to && q.alive) {
      const float mx = x + w + 10, yy = by + h / 2;
      if (q.front == p.order) { PanelLook d{full, full}; d.turn = PI / 4; ui.panel({mx - 2.8f, yy - 2.8f, 5.6f, 5.6f}, d); }
      else if (!me) { ui.line(mx - 3.4f, yy - 0.2f, mx - 0.9f, yy + 2.4f, 1.5f, full); ui.line(mx - 0.9f, yy + 2.4f, mx + 3.8f, yy - 3, 1.5f, full); }
    }
  }
  if (!war) return;
  const float hy = foot - all + 14;
  float hx = x + ui.text(x, hy, squadName(p.mine.squad), F_SAIRA_BOLD, 11.5f, tieInk(2), LEFT_, 0.04f, 1) + 9;
  if (to) ui.text(hx, hy, std::string(p.fronts[p.order].owner == p.mine.team ? "DEFEND " : "ATTACK ") + p.fronts[p.order].letter + "   " + std::to_string(there) + "/" + std::to_string(l.size()), F_SAIRA_BOLD, 11.5f, Ink(0xe6edf1), LEFT_, 0.02f, 1);
}

// ---------------------------------------------------------------- who got whom: what is new comes in at the foot, what is old gives up its place
void Hud::feed(Play& p) {
  const float R = ui.W - 20;
  float y = 28;
  for (auto& f : p.feed) {
    const float go = sat((6 - f.t) * 2.5f), a = go * sat(f.t * 8 + 0.2f), fs = 13.5f;
    auto ink = [&](int tie, int team) { return (p.spect && p.mode != M_FFA ? teamInk(team) : tieInk(tie)).fade(a); };
    const float vw = ui.width(f.who, F_SAIRA_BOLD, fs, 0.01f), kw = f.by.empty() ? 0 : ui.width(f.by, F_SAIRA_BOLD, fs, 0.01f), gw = 54, hw = f.head ? 18 : 0, all = vw + 9 + hw + gw + (kw > 0 ? 9 + kw : 0);
    float x = R - all + 10 * (1 - sat(f.t * 7));
    if (f.mine) ui.band({x - 34, y - 14, all + 54, 19}, Ink(0x0d3440, 0.72f * a), Ink(0x0d3440, 0.72f * a), {46, 0, 26, 0});
    if (kw > 0) { ui.text(x, y, f.by, F_SAIRA_BOLD, fs, ink(f.byTie, f.byTeam), LEFT_, 0.01f, 1); x += kw + 9; }
    if (!f.item && f.by.empty()) ui.pic({x + gw - 15, y - 12, 14, 14}, "ico-skull", Ink(0xdfe8ec, a));     // (nobody: a fall, the water)
    else if (f.craft >= 0) craftPic({x - 2, y - 17.5f, gw + 4, 25}, f.craft, f.paint, Ink(1.3f, 1.3f, 1.3f, a));
    else if (!gunPic({x, y - 15.5f, gw, 21}, f.item ? f.item : guns.fists, f.item ? Ink(1.45f, 1.45f, 1.45f, a) : Ink(1, 1, 1, a))) ui.text(x + gw / 2, y, "got", F_SAIRA, 12, Ink(0xc8d4d8, a), MID_, 0, 1);
    x += gw;
    if (f.head) { ui.pic({x + 6, y - 11, 12, 12}, "ico-headshot", Ink(0xffc44d, a)); x += hw; }
    ui.text(x + 9, y, f.who, F_SAIRA_BOLD, fs, ink(f.whoTie, f.whoTeam), LEFT_, 0.01f, 1);
    y += 20.5f * smooth(0, 1, go);
  }
}

// ---------------------------------------------------------------- what is said, over the map
void Hud::chat(Play& p) {
  const float x = 16;
  float y = mapBox().y - 24;
  if (typing) {
    const std::string who = typingTeam ? "Team" : "All";
    ui.panel({x, y - 15, 330, 20}, {Ink(0x081016, 0.86f), Ink(0x081016, 0.86f), 0, 1, Ink(TEAL, 0.7f)});
    float q = x + 6;
    q += ui.text(q, y - 1, who + ":", F_SAIRA_BOLD, 12, Ink(TEAL)) + 6;
    std::string t = line;
    while (ui.width(t, F_SAIRA, 12) > 270 && t.size() > 1) t.erase(0, 1);
    q += ui.text(q, y - 1, t, F_SAIRA, 12, WHITE);
    if (std::fmod(ui.time, 1.0f) < 0.55f) ui.rect({q + 1, y - 12, 1.4f, 13}, WHITE);
    y -= 24;
  }
  int shown = 0;
  for (auto it = p.chat.rbegin(); it != p.chat.rend() && shown < 6; ++it, shown++) {
    const float a = typing ? 1 : sat((9 - it->t) * 1.5f);
    if (a <= 0) break;
    const std::string say = (it->side ? "[Team] " : "") + it->text;
    const auto rows = ui.wrap(say, F_SAIRA, 11.5f, 300);
    const bool badge = it->level > 0 && !it->system;
    const float in = badge ? 17 : 0, tag = it->watcher ? ui.width("WATCHING", F_SAIRA_BOLD, 8.5f) + 11 : 0;
    const float h = 16.0f * rows.size() + 3, nw = ui.width(it->name, F_SAIRA_BOLD, 11.5f) + in + tag;
    float w = nw + 14;
    for (auto& r : rows) w = std::max(w, nw + 18 + ui.width(r, F_SAIRA, 11.5f));
    y -= h + 2;
    ui.shade({x, y, w + 24, h}, Ink(0x0a0f12, 0.62f * a), Ink(0x0a0f12, 0.05f * a));
    const Ink ni = it->system ? Ink(0xe2d94a, a) : it->watcher ? Ink(0xb9a6ff, a) : p.spect ? (p.mode == M_FFA ? Ink(0xf0dca0, a) : teamInk(it->team).mixed(WHITE, 0.35f).fade(a)) : tieInk(it->tie).fade(a);
    if (badge) rank(x + 5, y + 1.6f, 13, it->level, a, dashesOf(it->xp));
    if (tag > 0) { ui.panel({x + 5 + in, y + 3.5f, tag - 4, 11}, {Ink(0x4b3a8f, 0.9f * a), Ink(0x4b3a8f, 0.9f * a), 2}); ui.textIn({x + 5 + in, y + 3.5f, tag - 4, 11}, "WATCHING", F_SAIRA_BOLD, 8.5f, Ink(0xe6defF, a)); }
    ui.text(x + 6 + in + tag, y + 13, it->name + ":", F_SAIRA_BOLD, 11.5f, ni, LEFT_, 0, 1);
    for (size_t i = 0; i < rows.size(); i++) ui.text(x + 12 + nw, y + 13 + 16 * i, rows[i], F_SAIRA, 11.5f, Ink(0xf2f5f6, a), LEFT_, 0, 1);
  }
}

// ---------------------------------------------------------------- who looks on while we play: how many, and for a while after one of them has come or gone, who
void Hud::watched(Play& p) {
  if (crowd.here.empty()) return;
  const float x = 12, a = std::max(p.boardUp ? 1.0f : 0.0f, sat((7 - crowd.since) * 2));
  float y = 30;
  const std::string n = std::to_string(crowd.here.size()) + " watching you";
  const float w = ui.width(n, F_SAIRA_BOLD, 11.5f) + 28;
  ui.panel({x, y, w, 18}, {Ink(0x4b3a8f, 0.88f), Ink(0x33276a, 0.88f), 2});
  ui.pic({x + 7, y + 3.5f, 11, 11}, "ico-eye", WHITE); ui.textIn({x + 22, y, w - 26, 18}, n, F_SAIRA_BOLD, 11.5f, WHITE, LEFT_);
  y += 22;
  if (a > 0.01f) for (auto it = crowd.here.rbegin(); it != crowd.here.rend(); ++it) {
    const float nw = ui.width(it->name, F_SAIRA_BOLD, 11.5f);
    ui.shade({x, y, nw + 46, 18}, Ink(0x0a0f12, 0.7f * a), Ink(0x0a0f12, 0));
    rank(x + 5, y + 1.6f, 13, people.level(it->name), a, dashesOf(people.xpOf(it->name)));
    ui.text(x + 25, y + 13, it->name, F_SAIRA_BOLD, 11.5f, Ink(0xd9cfff, a), LEFT_, 0, 1);
    y += 19;
  }
}

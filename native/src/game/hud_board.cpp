// Everybody in a match, side by side. It hangs from the bar at the top and is as see-through as that: no frame, its sides fade into the picture.
#include "hud.h"
#include "social.h"
#include "clans.h"

static const Ink WHITE{1, 1, 1, 1}, CAPTION{0x9fd3de}, LIT{0x43dcef};
static std::string upper_(std::string s) { for (auto& c : s) if ((u8)c < 128) c = (char)toupper((u8)c); return s; }
// the wide figures of the bar at the top, a little fatter than they are cut
static float wide(float x, float y, const std::string& t, float size, Ink c, Align al) {
  const float o = size * 0.0125f, w = ui.text(x - o, y - o, t, F_MICHROMA, size, c, al, -0.05f, 1);
  ui.text(x + o, y - o, t, F_MICHROMA, size, c, al, -0.05f); ui.text(x - o, y + o, t, F_MICHROMA, size, c, al, -0.05f); ui.text(x + o, y + o, t, F_MICHROMA, size, c, al, -0.05f);
  return w;
}
// a line, or a band of light, that is strongest somewhere along it and gone at both its ends
static void beam(Box b, Ink c, float at = 0.5f) { ui.band(b, c, c, {b.w * at, 0, b.w * (1 - at), 0}); }

// how many there are: with sixty a side it needs all the room there is
static bool sixty(const Play& p) { int n = 0; for (auto& q : p.pl) n += q.used; return p.mode != M_FFA && n > 40; }
bool Hud::boardCovers(const Play& p) const { return sixty(p); }

void Hud::scoreboard(Play& p, float a) {
  if (a < 0.01f) return;
  const bool ffa = p.mode == M_FFA, war = p.mode == M_WAR, end = p.show == Play::ENDED, many = sixty(p);
  // ---- the sides stand as they do in the bar above it
  const int first = war ? p.mine.team & 1 : 0;
  std::vector<const Player*> l[2];
  for (auto& q : p.pl) if (q.used) l[ffa || q.team == first ? 0 : 1].push_back(&q);
  for (auto& v : l) std::sort(v.begin(), v.end(), [](const Player* m, const Player* n) { return m->kills != n->kills ? m->kills > n->kills : m->deaths != n->deaths ? m->deaths < n->deaths : m->id < n->id; });
  size_t rows = std::max(l[0].size(), l[1].size());
  // (sixty a side: two columns for each, and at the end the best of them, ourselves always among those)
  if (many && end) for (auto& v : l) if (v.size() > 40) { const Player* us = nullptr; for (size_t k = 40; k < v.size(); k++) if (v[k]->id == p.me) us = v[k]; v.resize(40); if (us) v[39] = us; }
  if (many) rows = (std::max(l[0].size(), l[1].size()) + 1) / 2;
  const float X = ui.W / 2, W = std::min(ui.W - 92, ffa ? 600.0f : many ? 1190.0f : 836.0f), x = X - W / 2, HEAD = end && !ffa ? 66 : 38, FOOT = 36, SIDE = many ? 36 : 50;
  const float top = end ? 96 : war ? 82 : 78, room = ui.H - top - (end ? 132 : many ? 40 : 112), rh = std::min(33.0f, (room - HEAD - FOOT) / std::max<size_t>(1, rows)), all = HEAD + rows * rh + FOOT, y = top - 8 * (1 - a);
  // ---- what it lies on: the teal of the bar, in the big war ours a little blue and theirs a little red. (At the end the picture behind is dark already)
  const float thick = end ? 0.86f : 0.72f;
  ui.pane({x - SIDE, y, W + 2 * SIDE, all}, war ? Ink(0x0b2742, thick) : Ink(0x0a2c36, thick), war ? Ink(0x37161a, thick) : Ink(0x0a2c36, thick), {many ? 44.0f : 84.0f, 8, many ? 44.0f : 84.0f, 20}, a);
  const float cw = ffa ? W : W / 2;
  for (int s = 0; s < (ffa ? 1 : 2); s++) {
    const int team = ffa ? 0 : s ? 1 - first : first;
    const float gapL = s ? 16 : 0, gapR = s || ffa ? 0 : 16, cx = x + s * cw + gapL, w = cw - gapL - gapR;     // (each of the two halves, clear of the middle)
    const Ink t = ffa ? LIT : teamInk(team);
    // ---- whose it is, and over the figures what they are. At the end, when there is no bar above it, what they have
    const float hy = y + (HEAD > 40 ? 30 : 24);
    if (!ffa) {
      const float is = HEAD > 40 ? 32 : 25;
      const float mx = cx + 19, my = hy - (HEAD > 40 ? 7 : 5.6f), nx = std::max(cx + 41, mx + is * 0.62f + 10);   // (over the badges, over the names)
      const Clan* own = p.ranked ? clans.get(team == (p.mine.team & 1) ? clans.ours : p.foe) : nullptr;      // (one clan against another)
      if (own) own->em.draw({mx - is * 0.6f, my - is * 0.6f, is * 1.2f, is * 1.2f}, own->level(), a);
      else if (war) flag({mx - is * 0.62f, my - is * 0.35f, is * 1.24f, is * 0.7f}, team, a);
      else { ui.glow({mx - is * 0.36f, my - is * 0.36f, is * 0.72f, is * 0.72f}, t.fade(0.26f * a), 12, 12); ui.pic({mx - is / 2, my - is / 2, is, is}, "sign-" + std::to_string(team), t.mixed(WHITE, 0.42f).fade(a)); }
      ui.text(nx, hy, own ? upper_(own->name) : upper_(sideName(team, p.mode)), F_SAIRA_BOLD, HEAD > 40 ? 19 : 15.5f, t.mixed(WHITE, 0.45f).fade(a), LEFT_, 0.035f, 1);
      if (end) wide(cx + w - 14, hy + 2.5f, std::to_string(p.board.score[team]), 24, WHITE.fade(a), RIGHT_);
    } else ui.text(cx + 14, hy, "FREE-FOR-ALL", F_SAIRA_BOLD, 15.5f, t.mixed(WHITE, 0.45f).fade(a), LEFT_, 0.035f, 1);
    beam({cx - 12, y + HEAD - 4, w + 24, 1.3f}, t.fade(0.75f * a), 0.3f);
    // ---- one below the other. Sixty of them: in two columns, without how long the way to each of them is
    const int cols = many ? 2 : 1, n = many ? 3 : 4;
    const float w1 = w / cols, step = many ? 27 : 43, cy = y + HEAD, fs = clampv(rh * 0.45f + 0.4f, many ? 10.0f : 11.5f, many ? 12.5f : 15.0f);
    static const char* const H[4] = {"K", "A", "D", "PING"};
    auto col = [&](float bx, int i) { return bx + w1 - 14 - (n - 1 - i) * step + (i < 3 && n == 4 ? -4 : 0); };
    for (int c = 0; c < cols; c++) for (int i = 0; i < n; i++) ui.text(col(cx + c * w1, i), y + HEAD - (HEAD > 40 ? 11 : 14), H[i], F_SAIRA_BOLD, many ? 9.5f : 10.5f, CAPTION.fade(0.85f * a), RIGHT_, 0.02f, 1);
    for (size_t k = 0; k < l[s].size(); k++) {
      const Player* q = l[s][k];
      const float bx = cx + (int)(k / rows) * w1, by = cy + (k % rows) * rh, na = (q->alive || end ? 1.0f : 0.42f) * a, ty = by + rh / 2 + fs * 0.36f, is = std::min(22.0f, rh * 0.68f);
      const bool me = q->id == p.me, four = war && s == 0 && q->squad == p.mine.squad, pal = !ffa && q->team == p.mine.team && q->pal;
      // (ourselves: a band of light behind it. Our squad: a faint green one)
      if (me) { beam({bx - 14, by, w1 + 22, rh}, LIT.fade(0.40f * a), 0.12f); beam({bx - 14, by, w1 + 22, 1}, LIT.fade(0.55f * a), 0.12f); beam({bx - 14, by + rh - 1, w1 + 22, 1}, LIT.fade(0.55f * a), 0.12f); }
      else if (four) beam({bx - 8, by + 0.5f, w1 + 8, rh - 1}, Ink(0x3fe06a, 0.20f * a), 0.12f);
      if (k % rows) beam({bx, by - 0.4f, w1 - 4, 0.8f}, WHITE.fade(0.11f * a));
      float nx = bx + 8;
      if (ffa) { ui.text(nx + 13, ty, std::to_string(k + 1), F_SAIRA_BOLD, fs - 1.5f, CAPTION.fade(0.75f * na), RIGHT_); nx += 22; }
      rank(nx, by + rh / 2 - is * 0.60f, is, q->level, na, dashesOf(q->xpAll));
      nx += is + (many ? 7 : 11);
      if (const std::string g = clans.tagOf(q->name); !g.empty()) nx += ui.text(nx, ty, g, F_SAIRA_BOLD, fs, (clans.mate(q->name) || me ? Ink(0xffd97a) : CAPTION).fade(0.92f * na), LEFT_, 0, 1) + (many ? 3 : 5);
      ui.text(nx, ty, ui.cut(q->name, F_SAIRA_BOLD, fs, col(bx, 0) - nx - (many ? 18 : 25)), F_SAIRA_BOLD, fs, (four || pal ? Ink(0xb9ffc8) : WHITE).fade(na), LEFT_, 0, 1);
      const int V[4] = {q->kills, q->assists, q->deaths, std::max(1, q->ping)};
      for (int i = 0; i < n; i++) ui.text(col(bx, i), ty, std::to_string(V[i]), i == 3 ? F_SAIRA : F_SAIRA_BOLD, i == 3 ? fs - 2 : fs, (i == 0 ? WHITE : i == 3 ? q->ping > 120 ? Ink(0xffb27a) : CAPTION : Ink(0xcfe3ea)).fade(na), RIGHT_, 0, 1);
    }
  }
  // ---- where. (What is played, and to how many, stands in the bar)
  ui.text(X, y + all - 17, (end || war ? std::string(MODES[p.mode].name) + "  \xC2\xB7  " : std::string()) + p.mapName, F_SAIRA_BOLD, 11.5f, CAPTION.fade(0.8f * a), MID_, 0.02f, 1);
}

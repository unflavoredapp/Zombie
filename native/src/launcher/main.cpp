// The launcher: what is new, what there is to play, whether every file is as it was made - and then the game.
#include "../base/files.h"
#include "../base/json.h"
#include "../base/version.h"
#include "../engine/packs.h"
#include "../engine/ui.h"
#include "../engine/window.h"
#include "../game/settings.h"
#include "../match/level.h"
#include "../screens/parts.h"
#include <atomic>
#include <mutex>
#include <shellapi.h>
#include <thread>
#include "files.inc"   // FILES: every file of the game, how long it is, its check sum (native/build.sh writes it)
using namespace look;

static const wchar_t* GAME = L"Game.exe";
struct News { std::string date, kind, title, text; };
struct Offer { const char *map, *mode, *place, *text; int pic; bool fresh; };   // pic: which of the map's large pictures
static const Offer OFFERS[] = {
    {"valley", "Conquest", "Stonewater", "60 v 60. Seven points in a valley under a dam. The side that runs out of tickets loses.", 0, true},
    {"harrow", "Team Deathmatch", "Harrow Cross", "8 v 8. Everybody comes back. The first team to 75 kills has it.", 1, false},
    {"harrow", "Search and Destroy", "Harrow Cross", "8 v 8. One life a round. Arm the bomb at A or B, or stop them.", 0, false},
    {"harrow", "Free-for-all", "Harrow Cross", "Sixteen of you, everybody against everybody. The first to 25 kills.", 2, false},
    {"meridian", "Search and Destroy", "Meridian Hall", "8 v 8. Close corners, lifts, and ducts behind the walls.", 2, false},
    {"kestrel", "Demolition", "Kestrel Depot", "8 v 8. Two missiles to blow up, or to keep standing. Everybody comes back.", 0, false},
    {"frostpeak", "Kill Confirmed", "Frostpeak Station", "8 v 8. Whoever goes down drops their tags. Pick them up to score.", 0, false},
    {"pelican", "Lockdown", "Pelican Rock", "Squads of four drop onto a prison island. Be the last one standing.", 0, false}};
static std::string pictureOf(const Offer& o) { const std::string n = "load-" + std::string(o.map) + "-" + std::to_string(o.pic); return ui.picture(n) ? n : "map-" + std::string(o.map); }
// (what is newer than the news in look.dll: for a build that cannot make that anew)
static const std::vector<News> FRESH = {
    {"30.12.2026", "Chat", "Game masters are watching", "A [GM] can ban, mute, reset a player to level 1 or give VIP for a day or longer. Everybody in the lobby sees it when it happens."},
    {"30.12.2026", "Chat", "World chat talks back", "Write something and they answer what you wrote, in the lobby and in a match. Some of them only want to get you going."},
    {"30.12.2026", "Class", "Snipers carry binoculars", "Press 9 and hold fire to look through them. Whoever you spot gets a red box in your binoculars and a red arrow for your whole team, for eight seconds. Slot 5 has two claymores."},
    {"30.12.2026", "Class", "Heavies carry a rocket launcher", "It is on 9, with three rockets. Slot 5 has two bouncing betties."},
    {"30.12.2026", "Slots", "Every class has its own guns", "Main guns belong to their class. Slot 5 takes what your class has or a submachine gun. Slots 6, 7 and 8 come with VIP."},
    {"30.12.2026", "Class", "Assault is now the Mechanic", "He puts an ammo box or armor plates on the ground for his side, or both if he has a slot open. Whenever a teammate helps himself, the Mechanic is paid 250 XP. Armor takes the hits to the body before your health does. His blowtorch is on 9: it is for vehicles, once there are any."},
    {"30.12.2026", "Class", "Medics carry a defibrillator", "Press 9 to take it out. Stand over a teammate who is down and hold E or fire: it charges for three seconds, and one shock puts them back on their feet. Let go early and it starts again. You need it in your hands: a medic can no longer bring anybody back without it."}};
// who plays here: out of their own file, only to be shown
struct Me { bool is = false, vip = false; std::string name; u32 xp = 0; int pic = 0, border = 0, kills = 0, deaths = 0, wins = 0, matches = 0; };
static Me whoIsIt() {
  Me o;
  Bytes b;
  if (!readFile(besideExe("data\\profile.json").c_str(), b)) return o;
  const Json j = Json::parse(std::string_view((const char*)b.data(), b.size()));
  const Json& s = j["stats"];
  o.name = j["name"].str(); o.is = !o.name.empty(); o.vip = j["vip"].i() || o.name.find("[GM]") != std::string::npos; o.xp = (u32)std::max(0, j["xp"].i());
  o.pic = clampv(j["pic"].i(), 0, 11); o.border = clampv(j["border"].i(), 0, 9);
  o.kills = s["kills"].i(); o.deaths = s["deaths"].i(); o.wins = s["wins"].i(); o.matches = s["matches"].i();
  return o;
}

// ---------------------------------------------------------------- the files
static u32 crcOf(u32 c, const u8* p, size_t n) {
  static u32 T[8][256];
  static bool made = false;
  if (!made) {
    for (u32 i = 0; i < 256; i++) { u32 v = i; for (int k = 0; k < 8; k++) v = v & 1 ? 0xEDB88320u ^ v >> 1 : v >> 1; T[0][i] = v; }
    for (u32 i = 0; i < 256; i++) for (int k = 1; k < 8; k++) T[k][i] = T[0][T[k - 1][i] & 255] ^ T[k - 1][i] >> 8;
    made = true;
  }
  c = ~c;
  while (n >= 8) { u32 a, b; std::memcpy(&a, p, 4); std::memcpy(&b, p + 4, 4); a ^= c; c = T[7][a & 255] ^ T[6][a >> 8 & 255] ^ T[5][a >> 16 & 255] ^ T[4][a >> 24] ^ T[3][b & 255] ^ T[2][b >> 8 & 255] ^ T[1][b >> 16 & 255] ^ T[0][b >> 24]; p += 8; n -= 8; }
  while (n--) c = T[0][(c ^ *p++) & 255] ^ c >> 8;
  return ~c;
}
struct Check {
  std::atomic<float> now{0}, all{0};
  std::atomic<int> state{0};              // 0 at it, 1 all is well, 2 something is not
  std::mutex m;
  std::string say = "Getting ready", stage = "Checking the files (step 1 of 2)";
  void tell(const std::string& a, const std::string& b = "") { std::lock_guard<std::mutex> l(m); say = a; if (!b.empty()) stage = b; }
  void get(std::string& a, std::string& b) { std::lock_guard<std::mutex> l(m); a = say; b = stage; }
} check;
static std::thread worker;
static void lookThrough() {
  double sum = 0, done = 0;
  for (auto& f : FILES) sum += (double)f.size;
  Bytes buf(4 << 20);
  std::string bad;
  int gone = 0;
  for (auto& f : FILES) {
    check.now = 0;
    check.tell(f.name);
    FILE* h = openFile(besideExe(f.name).c_str(), "rb");
    u32 c = 0;
    u64 n = 0;
    if (h) {
      for (size_t k; (k = std::fread(buf.data(), 1, buf.size(), h)) > 0;) { c = crcOf(c, buf.data(), k); n += k; check.now = f.size ? (float)((double)n / (double)f.size) : 1; check.all = (float)((done + (double)n) / sum * 0.94); }
      std::fclose(h);
    }
    if (!h || n != f.size || c != f.crc) { gone++; if (bad.empty()) bad = f.name; logf("launcher: %s is %s", f.name, !h ? "not there" : n != f.size ? "of another length" : "not as it was made"); }
    done += (double)f.size;
  }
  if (gone) { check.tell(bad + (gone > 1 ? " and " + std::to_string(gone - 1) + " more are" : " is") + " missing or damaged. Put the game's files back, then try again.", "The log file, under Options, says more"); check.state = 2; return; }
  // (Windows goes through a new file the first time it is opened as a program: better here, where one sees something happen, than in the dark)
  double t0 = now();
  for (auto& f : FILES) if (f.size > 4000000) { check.tell(std::string("Windows is looking through ") + f.name); if (HMODULE m = LoadLibraryW(wide(besideExe(f.name)).c_str())) FreeLibrary(m); }
  logf("launcher: opened them in %.1f s", now() - t0);
  check.now = 1;
  check.tell(gpu.card.empty() ? "Graphics card" : gpu.card, "Looking at the graphics card (step 2 of 2)");
  check.all = 1;
  std::this_thread::sleep_for(std::chrono::milliseconds(250));
  check.tell("Everything is there", "Up to date");
  check.state = 1;
}
static void begin() { if (worker.joinable()) worker.join(); check.now = check.all = 0; check.state = 0; check.tell("Getting ready", "Checking the files (step 1 of 2)"); worker = std::thread(lookThrough); }

// ---------------------------------------------------------------- the game
static HANDLE child = nullptr;
static float childT = 0;
static bool launch() {
  std::wstring exe = wide(besideExe("")) + GAME, cmd = L"\"" + exe + L"\"", dir = wide(besideExe(""));
  STARTUPINFOW s{};
  s.cb = sizeof s;
  PROCESS_INFORMATION p{};
  if (!CreateProcessW(exe.c_str(), cmd.data(), nullptr, nullptr, FALSE, 0, nullptr, dir.c_str(), &s, &p)) { logf("launcher: the game does not begin (%lu)", GetLastError()); return false; }
  AllowSetForegroundWindow(p.dwProcessId);
  CloseHandle(p.hThread);
  child = p.hProcess; childT = 0;
  return true;
}
// ---------------------------------------------------------------- a new version, laid beside this one
// update\ holds the files that are new, update\ready.txt their names and check sums (written last: without it nothing is touched). What is in use can still be
// given another name: the old ones go to old\, the new ones take their places, and we begin again as the new launcher.
static bool takeUpdate() {
  Bytes list;
  if (!readFile(besideExe("update\\ready.txt").c_str(), list) || list.empty()) return false;
  std::vector<std::pair<std::string, u32>> l;
  std::string t((const char*)list.data(), list.size());
  for (size_t p = 0; p < t.size();) {
    size_t q = t.find('\n', p);
    if (q == std::string::npos) q = t.size();
    std::string one = t.substr(p, q - p);
    p = q + 1;
    while (!one.empty() && (u8)one.back() <= 32) one.pop_back();
    size_t k = one.find(' ');
    if (k != std::string::npos && one.find_first_of("/\\:") == std::string::npos) l.push_back({one.substr(k + 1), (u32)std::strtoul(one.c_str(), nullptr, 16)});
  }
  if (l.empty()) return false;
  // (all of them whole, or none)
  for (auto& [name, crc] : l) {
    Bytes b;
    if (!readFile(besideExe(("update\\" + name).c_str()).c_str(), b) || crcOf(0, b.data(), b.size()) != crc) { logf("launcher: the update is not whole: %s", name.c_str()); return false; }
  }
  CreateDirectoryW(wide(besideExe("old")).c_str(), nullptr);
  for (auto& [name, crc] : l) {
    std::wstring at = wide(besideExe(name.c_str())), from = wide(besideExe(("update\\" + name).c_str())), old = wide(besideExe(("old\\" + name).c_str()));
    if (GetFileAttributesW(at.c_str()) != INVALID_FILE_ATTRIBUTES && !MoveFileExW(at.c_str(), old.c_str(), MOVEFILE_REPLACE_EXISTING)) { logf("launcher: %s stays as it is (%lu)", name.c_str(), GetLastError()); continue; }
    if (!MoveFileExW(from.c_str(), at.c_str(), MOVEFILE_REPLACE_EXISTING)) { logf("launcher: the new %s does not go in (%lu)", name.c_str(), GetLastError()); MoveFileExW(old.c_str(), at.c_str(), 0); }
  }
  DeleteFileW(wide(besideExe("update\\ready.txt")).c_str());
  logf("launcher: %zu new files", l.size());
  std::wstring exe = wide(besideExe(GAME_NAME ".exe")), cmd = L"\"" + exe + L"\" new", dir = wide(besideExe(""));
  STARTUPINFOW s{};
  s.cb = sizeof s;
  PROCESS_INFORMATION p{};
  if (!CreateProcessW(exe.c_str(), cmd.data(), nullptr, nullptr, FALSE, 0, nullptr, dir.c_str(), &s, &p)) return false;
  AllowSetForegroundWindow(p.dwProcessId);
  return true;
}
static void clearOld() {  // (what the last update left: none of it is in use any more)
  WIN32_FIND_DATAW f;
  std::wstring dir = wide(besideExe("old\\"));
  HANDLE h = FindFirstFileW((dir + L"*").c_str(), &f);
  if (h == INVALID_HANDLE_VALUE) return;
  do if (!(f.dwFileAttributes & FILE_ATTRIBUTE_DIRECTORY)) DeleteFileW((dir + f.cFileName).c_str()); while (FindNextFileW(h, &f));
  FindClose(h);
  RemoveDirectoryW(dir.substr(0, dir.size() - 1).c_str());
}
static void sweep(Box b, const std::string& pic, Ink c = {}) {
  const Pic* p = ui.picture(pic);
  if (!p) { ui.rect(b, Ink(0x0b141c)); return; }
  float k = std::max(b.w / p->w, b.h / p->h), w = b.w / (p->w * k), h = b.h / (p->h * k);
  ui.pic(b, pic, c, 0, 0, {(1 - w) / 2, (1 - h) / 2, w, h});
}

int WINAPI WinMain(HINSTANCE, HINSTANCE, LPSTR line, int) {
  bool anew = line && std::strstr(line, "new");         // (begun by the launcher before us, which is still on its way out)
  HANDLE only = CreateMutexW(nullptr, TRUE, GAME_WIDE L"-launcher");
  if (anew && GetLastError() == ERROR_ALREADY_EXISTS) WaitForSingleObject(only, 5000);
  else if (GetLastError() == ERROR_ALREADY_EXISTS) { if (HWND w = FindWindowW(GAME_WIDE, GAME_WIDE L" launcher")) { ShowWindow(w, SW_RESTORE); SetForegroundWindow(w); } return 0; }
  if (HWND w = FindWindowW(GAME_WIDE, GAME_WIDE)) { ShowWindow(w, SW_SHOW); SetForegroundWindow(w); return 0; }  // (it is running already)
  CreateDirectoryW(wide(besideExe("data")).c_str(), nullptr);
  moveFile(besideExe("data\\launcher.txt").c_str(), besideExe("data\\launcher-last.txt").c_str());
  logOpen(besideExe("data\\launcher.txt").c_str());
  if (!anew && takeUpdate()) { ReleaseMutex(only); return 0; }
  clearOld();
  settings.load(besideExe("data\\settings.json"));
  window.frameless = true; window.fixed = true;
  int W = 1080, H = 676;
#if defined(DEV)
  if (const char* e = getenv("OG_SIZE")) sscanf(e, "%dx%d", &W, &H);
#endif
  static Pack pack, pics;
  if (!mount(pack, "look.dll") || !mount(pics, "screens.dll")) { MessageBoxW(nullptr, L"look.dll or screens.dll is missing or damaged. Put the game's files back into this folder.", GAME_WIDE, MB_ICONERROR); return 1; }
  pack.next = &pics;
  if (!window.open(GAME_NAME " launcher", W, H, Window::WINDOWED)) return 1;
  if (!gpu.open(window.wnd, window.w, window.h) || !gpu.shaders(pack.get("shaders.bin")) || !ui.open(pack)) { MessageBoxW(window.wnd, L"This graphics card has no Direct3D 11. The game needs it.", GAME_WIDE, MB_ICONERROR); return 1; }
  std::vector<News> news;
  { Blob b = pack.get("news.json"); Json j = Json::parse(std::string_view((const char*)b.p, b.n)); for (auto& n : j.list()) news.push_back({n[0].str(), n[1].str(), n[2].str(), n[3].str()}); }
  news.insert(news.begin(), FRESH.begin(), FRESH.end());
  const Me me = whoIsIt();
  if (me.vip) ui.vip(me.name);
  std::vector<const Offer*> offers;
  for (auto& o : OFFERS) if (GetFileAttributesW(wide(besideExe(("map_" + std::string(o.map) + ".dll").c_str())).c_str()) != INVALID_FILE_ATTRIBUTES) offers.push_back(&o);
  int page = 0, shown = 0, read = 0, there = -1, before = -1;   // there: the picture that stands behind it all, before: the one it comes over
  float shownT = 0, all = 0, over = 1, tabs0 = 0, tabs1 = 0;
  std::vector<float> age(offers.size());
  bool turned = false, unsaved = false;                 // (turned: they have looked at one themselves, it stays)
  Scroll scroll;
  begin();
  window.barHeight = (int)(64 * std::min(window.h / 720.0f, window.w / 1180.0f));
  window.onBar = [&](int x, int) { return x > window.w - (int)(110 * ui.U) || (x > tabs0 * ui.U && x < tabs1 * ui.U); };
  double last = now();
#if defined(DEV)
  float devT = 0; std::string snap; int snapWait = 0;
#endif
  while (window.pump()) {
    double t = now();
    float dt = (float)clampv(t - last, 0.0001, 0.1);
    last = t;
    if (window.resized) gpu.resize(window.w, window.h);
    ui.mx = window.mx / ui.U; ui.my = window.my / ui.U; ui.wheel = window.wheel; ui.down = window.down[K_MOUSE1]; ui.pressed = window.was(K_MOUSE1);
    ui.keys.assign(window.pressed.begin(), window.pressed.end());
    ui.begin(dt);
    float w = ui.W, h = ui.H;
    shownT += dt;
    if (!turned && offers.size() > 1 && shownT > 7) { shown = (shown + 1) % (int)offers.size(); shownT = 0; }
    int st = check.state;
    all += (check.all - all) * ease(14, dt);

    // ---- the place behind it all: one goes over into the next, and each comes slowly nearer
    const float edge = 36, foot = h - 92;                 // where the bar along the foot begins
    ui.rect({0, 0, w, h}, Ink(0x060b11));
    if (offers.empty()) sweep({0, 0, w, h}, "front-back");
    else {
      if (shown != there) { before = there; there = shown; over = 0; age[(size_t)shown] = 0; }
      over = std::min(1.0f, over + dt / 0.8f);
      auto behind = [&](int i, float a) { if (i < 0) return; float& g_ = age[(size_t)i]; g_ += dt; const float g = 1.02f + std::min(g_, 14.0f) * 0.004f; sweep({w * (1 - g) / 2, h * (1 - g) / 2, w * g, h * g}, pictureOf(*offers[(size_t)i]), Ink(1, 1, 1, a)); };
      if (over < 1) behind(before, 1);
      behind(there, before < 0 ? 1 : smooth(0, 1, over));
    }
    if (page == 0) { ui.shade({0, 0, w * 0.62f, h}, Ink(0x05090e, 0.72f), Ink(0x05090e, 0)); ui.panel({0, h - 420, w, 420}, {Ink(0x05090e, 0), Ink(0x05090e, 0.94f)}); } else ui.rect({0, 0, w, h}, Ink(0x05090e, 0.78f));
    ui.panel({0, 0, w, 120}, {Ink(0x05090e, 0.90f), Ink(0x05090e, 0)});
    auto pane = [&](Box b, float a = 0.86f) { ui.panel(b, {Ink(0x0d1b27, a), Ink(0x080f16, a), 0, 1, Ink(LINE, 0.7f)}); };
    auto title = [&](float x, float y, const char* s) { ui.rect({x, y - 13, 3, 14}, Ink(0xffb02e)); ui.text(x + 11, y, s, F_OSWALD, 16, Ink(0xffffff), LEFT_, 0.03f); };

    // ---- the bar at the top: the name, the pages, the window's own buttons
    float x = edge + logo({edge, 18, 200, 27}, LEFT_) + 34;
    static const char* P[4] = {"PLAY", "NEWS", "CONTROLS", "OPTIONS"};
    tabs0 = x;
    for (int i = 0; i < 4; i++) {
      const float tw = ui.width(P[i], F_OSWALD, 17, 0.04f) + 34;
      Box b{x, 10, tw, 46};
      const bool on = page == i, hot = ui.hot(b);
      ui.textIn(b, P[i], F_OSWALD, 17, Ink(on ? 0xffffff : hot ? 0xdfeaf1 : 0x93a9b7), MID_, 0.04f, 1);
      if (on || hot) ui.rect({x + 15, 53, tw - 30, 3}, Ink(on ? 0xffb02e : 0x5f7f94, on ? 1 : 0.8f));
      if (clicked(b) && !on) page = i, scroll = {};
      x += tw;
    }
    tabs1 = x;
    ui.text(w - 110, 38, "Closed beta " OG_VERSION, F_SAIRA, 12.5f, Ink(0x93a9b7), RIGHT_);
    if (iconButton({w - 92, 17, 34, 30}, "ico-arrowRight", false, 60)) ShowWindow(window.wnd, SW_MINIMIZE);
    ui.rect({w - 81, 35, 12, 1.8f}, Ink(0xdfe7ec));
    if (iconButton({w - 50, 17, 34, 30}, "ico-xmark", false, 9)) break;

    if (page == 0) {
      // ---- what there is to play
      const float rw = 330, rx = w - edge - rw, ch = 84, cy = foot - 22 - ch;
      if (!offers.empty()) {
        const Offer& o = *offers[(size_t)shown];
        const float in = sat(over * 1.6f), y = cy - 30;
        float tx = edge + 2;
        if (o.fresh) { ui.rect({tx, y - 113, 44, 22}, Ink(0xffb02e, in)); ui.textIn({tx, y - 113, 44, 22}, "NEW", F_OSWALD, 14, Ink(0x1c1203, in)); tx += 56; }
        ui.text(tx, y - 95, upper(o.mode), F_OSWALD, 20, Ink(0xffc542, in), LEFT_, 0.03f, 1.4f);
        ui.text(edge, y - 28, upper(o.place), F_OSWALD, 64, Ink(0xffffff, in), LEFT_, 0.01f, 2.4f);
        ui.text(edge + 2, y, ui.cut(o.text, F_SAIRA, 16, rx - edge - 40), F_SAIRA, 16, Ink(0xdbe6ee, in), LEFT_, 0, 1.2f);
        const float gap = 8, tw = std::min(174.0f, (rx - 28 - edge - gap * (offers.size() - 1)) / offers.size());
        for (size_t i = 0; i < offers.size(); i++) {
          Box b{edge + i * (tw + gap), cy, tw, ch};
          const bool on = (int)i == shown, hot = ui.hot(b);
          const float lit = on ? 1.0f : hot ? 0.92f : 0.55f;
          sweep(b, pictureOf(*offers[i]), Ink(lit, lit, lit));
          ui.panel({b.x, b.y + 22, b.w, ch - 22}, {Ink(0x040a10, 0), Ink(0x040a10, 0.92f)});
          ui.text(b.x + 10, b.y + ch - 26, ui.cut(offers[i]->mode, F_OSWALD_LIGHT, 15, tw - 18), F_OSWALD_LIGHT, 15, Ink(0xffffff), LEFT_, 0, 1.2f); ui.text(b.x + 10, b.y + ch - 10, offers[i]->place, F_SAIRA, 12, Ink(0xb9cbd7), LEFT_, 0, 1);
          ui.panel(b, {Ink(0, 0, 0, 0), Ink(0, 0, 0, 0), 0, on ? 1.8f : 1.0f, on ? Ink(0xffb02e) : Ink(hot ? 0x9fc3d8 : 0x2b4152)});
          if (on && !turned && offers.size() > 1) ui.rect({b.x, b.y + ch - 3, b.w * sat(shownT / 7), 3}, Ink(0xffb02e));   // (how long until the next)
          if (clicked(b)) shown = (int)i, shownT = 0, turned = true;
        }
      }
      // ---- who plays here
      Box c{rx, 84, rw, 176};
      pane(c);
      if (me.is) {
        const LevelAt l = levelAt(me.xp);
        Box q{c.x + 14, c.y + 14, 68, 68};
        ui.pic(q, "pic-" + std::to_string(me.pic)); ui.pic(q, "border-" + std::to_string(me.border));
        const float tx = c.x + 96;
        ui.text(tx, c.y + 34, ui.cut(me.name, F_SAIRA_BOLD, 19, c.w - 110), F_SAIRA_BOLD, 19, Ink(0xffffff), LEFT_, 0, 1);
        ui.pic({tx, c.y + 44, 28, 28}, "rank-" + std::to_string(clampv(l.level, 1, 119)));
        ui.text(tx + 36, c.y + 63, "Level " + std::to_string(l.level), F_SAIRA_BOLD, 14, Ink(0xdbe7ee));
        ui.rect({tx, c.y + 78, c.w - 112, 4}, Ink(0x263743)); ui.rect({tx, c.y + 78, (c.w - 112) * l.frac(), 4}, Ink(CYAN));
        ui.rect({c.x + 14, c.y + 104, c.w - 28, 1}, Ink(LINE, 0.5f));
        char kd[16]; std::snprintf(kd, sizeof kd, "%.2f", me.kills / (double)std::max(1, me.deaths));
        const std::pair<const char*, std::string> S[4] = {{"K/D", kd}, {"Kills", thousands(me.kills)}, {"Wins", thousands(me.wins)}, {"Matches", thousands(me.matches)}};
        for (int i = 0; i < 4; i++) { const float fx = c.x + 14 + (i + 0.5f) * (c.w - 28) / 4; ui.text(fx, c.y + 138, S[i].second, F_SAIRA_BOLD, 20, Ink(0xffffff), MID_); ui.text(fx, c.y + 158, S[i].first, F_SAIRA, 12.5f, Ink(DIM), MID_); }
      } else {
        title(c.x + 16, c.y + 34, "WELCOME");
        float y = c.y + 64;
        for (auto& s : ui.wrap("You pick your name when the game opens. After that your level and your numbers stand here.", F_SAIRA, 14.5f, c.w - 32)) { ui.text(c.x + 16, y, s, F_SAIRA, 14.5f, Ink(0xc3d3df)); y += 21; }
      }
      // ---- and what is new
      Box n{rx, c.y + c.h + 12, rw, cy + ch - c.y - c.h - 12};
      pane(n);
      title(n.x + 16, n.y + 31, "WHAT IS NEW");
      const float rh = 47;
      const int most = std::min((int)news.size(), (int)((n.h - 46 - 40) / rh));
      for (int i = 0; i < most; i++) {
        Box r{n.x + 1, n.y + 46 + i * rh, n.w - 2, rh};
        const bool hot = ui.hot(r);
        if (hot) ui.rect(r, Ink(0x2f6f97, 0.35f));
        ui.rect({r.x + 15, r.y, r.w - 30, 1}, Ink(LINE, 0.35f));
        ui.text(r.x + 15, r.y + 19, news[(size_t)i].kind, F_SAIRA_BOLD, 11.5f, Ink(0xffc542)); ui.text(r.x + r.w - 15, r.y + 19, news[(size_t)i].date, F_SAIRA, 11.5f, Ink(DIM), RIGHT_);
        ui.text(r.x + 15, r.y + 37, ui.cut(news[(size_t)i].title, F_SAIRA_BOLD, 14, r.w - 30), F_SAIRA_BOLD, 14, Ink(hot ? 0xffffff : 0xe1ebf1));
        if (clicked(r)) page = 1, read = i, scroll = {};
      }
      if (button({n.x + 1, n.y + n.h - 35, n.w - 2, 34}, "All news", S_FLAT, 13)) page = 1, scroll = {};
    } else {
      Box m{edge, 84, w - 2 * edge, foot - 22 - 84};
      pane(m, 0.90f);
      if (page == 1 && !news.empty()) {
        // ---- the news: all of it to the left, what is being read to the right
        read = clampv(read, 0, (int)news.size() - 1);
        Box l{m.x + 1, m.y + 1, 430, m.h - 2};
        const float rh = 52, tall = news.size() * rh;
        scrolled(l, scroll, tall);
        for (size_t i = 0; i < news.size(); i++) {
          Box r{l.x, l.y - scroll.at + i * rh, l.w, rh};
          if (r.y + rh < l.y || r.y > l.y + l.h) continue;
          const bool on = (int)i == read, hot = ui.hot(r);
          if (on) { ui.rect(r, Ink(0x1f4a68, 0.75f)); ui.rect({r.x, r.y, 3, rh}, Ink(0xffb02e)); } else if (hot) ui.rect(r, Ink(0x2f6f97, 0.28f));
          ui.text(r.x + 18, r.y + 21, news[i].kind, F_SAIRA_BOLD, 11.5f, Ink(0xffc542)); ui.text(r.x + r.w - 20, r.y + 21, news[i].date, F_SAIRA, 11.5f, Ink(DIM), RIGHT_);
          ui.text(r.x + 18, r.y + 40, ui.cut(news[i].title, F_SAIRA_BOLD, 14.5f, r.w - 40), F_SAIRA_BOLD, 14.5f, Ink(on || hot ? 0xffffff : 0xd3e0e8));
          ui.rect({r.x + 18, r.y + rh - 1, r.w - 38, 1}, Ink(LINE, 0.3f));
          if (clicked(r)) read = (int)i;
        }
        ui.unclip();
        scrollBar(l, scroll, tall);
        ui.rect({l.x + l.w + 1, m.y + 1, 1, m.h - 2}, Ink(LINE, 0.6f));
        const News& q = news[(size_t)read];
        const float tx = l.x + l.w + 34, tw = m.x + m.w - tx - 34;
        float y = m.y + 46;
        ui.text(tx + ui.text(tx, y, upper(q.kind), F_OSWALD, 15, Ink(0xffc542), LEFT_, 0.03f) + 14, y, q.date, F_SAIRA, 13.5f, Ink(DIM));
        y += 42;
        for (auto& s : ui.wrap(q.title, F_OSWALD, 32, tw)) { ui.text(tx, y, s, F_OSWALD, 32, Ink(0xffffff)); y += 40; }
        y += 4;
        for (auto& s : ui.wrap(q.text, F_SAIRA, 17, tw)) { ui.text(tx, y, s, F_SAIRA, 17, Ink(0xc6d5df)); y += 26; }
      } else if (page == 2) {
        // ---- every key there is, as it is set now
        const float cw = (m.w - 48) / 3, rh = 29;
        float kx = m.x + 24, y = m.y + 40;
        std::string group;
        for (int a = 0; a < A_COUNT; a++) {
          if (group != ACTS[a].group) {
            if (a && (y > m.y + m.h - 200 || group == "Combat" || group == "Movement")) kx += cw, y = m.y + 40; else if (a) y += 26;
            group = ACTS[a].group;
            title(kx, y, upper(group).c_str()); y += 14;
          }
          const std::string key = settings.label((Act)a);
          const float kw = std::max(34.0f, ui.width(key, F_SAIRA_BOLD, 12.5f) + 18);
          ui.panel({kx, y + 3, kw, rh - 6}, {Ink(0x24394a), Ink(0x15232f), 3, 1, Ink(0x4b6d85)}); ui.textIn({kx, y + 3, kw, rh - 6}, key, F_SAIRA_BOLD, 12.5f, Ink(0xffffff));
          ui.textIn({kx + std::max(112.0f, kw + 12), y, cw - 130, rh}, ACTS[a].label, F_SAIRA, 14, Ink(0xc6d5df), LEFT_);
          y += rh;
        }
        ui.text(m.x + 24, m.y + m.h - 20, "Change any of them in the game, under Settings.", F_SAIRA, 13, Ink(DIM));
      } else if (page == 3) {
        // ---- what can be set before the game is there
        const float cw = (m.w - 48 - 60) / 2;
        float lx = m.x + 24, y = m.y + 40;
        title(lx, y, "PICTURE");
        if (tick(lx, y + 34, "Full screen", settings.full, 15)) unsaved = true;
        if (tick(lx, y + 66, "Wait for the screen (no tearing, a little slower to react)", settings.vsync, 15)) unsaved = true;
        if (tick(lx, y + 98, "Show frames per second", settings.showFps, 15)) unsaved = true;
        ui.text(lx, y + 142, "Quality", F_SAIRA_BOLD, 15, Ink(TEXT));
        int q = !settings.chosen && gpu.cardMemory < 600 ? 0 : settings.quality;     // (what the game itself would take)
        if (choice({lx, y + 154, std::min(cw, 360.0f), 30}, {"Low", "Medium", "High"}, q)) settings.quality = q, settings.chosen = true, unsaved = true;
        ui.text(lx, y + 206, "Low is the fastest. High lights every corner.", F_SAIRA, 13, Ink(DIM));
        ui.text(lx, y + 226, ui.cut("Your graphics card: " + (gpu.card.empty() ? std::string("unknown") : gpu.card), F_SAIRA, 13, cw), F_SAIRA, 13, Ink(DIM));
        title(lx, y + 278, "FILES");
        if (button({lx, y + 294, 150, 34}, "Check files", S_PLAIN, 13, st != 0 && !child)) begin();
        if (button({lx + 160, y + 294, 150, 34}, "Log file", S_PLAIN, 13)) ShellExecuteW(window.wnd, L"open", wide(besideExe("data\\log.txt")).c_str(), nullptr, nullptr, SW_SHOW);
        if (button({lx + 320, y + 294, 150, 34}, "Game folder", S_PLAIN, 13)) ShellExecuteW(window.wnd, L"open", wide(besideExe("")).c_str(), nullptr, nullptr, SW_SHOW);
        lx += cw + 60;
        title(lx, y, "SOUND");
        const std::pair<const char*, float*> V[4] = {{"Everything", &settings.volume}, {"Weapons and the world", &settings.effects}, {"Voices", &settings.voices}, {"Music", &settings.music}};
        for (int i = 0; i < 4; i++) {
          const float sy = y + 36 + i * 54;
          ui.text(lx, sy, V[i].first, F_SAIRA_BOLD, 15, Ink(TEXT)); ui.text(lx + cw, sy, std::to_string((int)std::lround(*V[i].second * 100)) + "%", F_SAIRA_BOLD, 14, Ink(0xc6d5df), RIGHT_);
          if (slider({lx, sy + 12, cw, 16}, *V[i].second, 0, 1)) unsaved = true;
        }
        ui.text(lx, y + 268, "Everything else is in the game, under Settings.", F_SAIRA, 13, Ink(DIM));
      }
    }
    if (unsaved && !ui.down) settings.save(), unsaved = false;

    // ---- along the foot: whether it is ready, and the way in
    std::string say, stage;
    check.get(say, stage);
    ui.rect({0, foot, w, h - foot}, Ink(0x070d13, 0.94f)); ui.rect({0, foot, w, 1}, Ink(LINE, 0.7f));
    const float bh = 60, by = foot + (h - foot - bh) / 2;
    Box go{w - edge - 270, by, 270, bh};
    const bool can = st == 1 && !child, hot = can && ui.hot(go);
    const float tx = edge + 26, tw = go.x - 30 - (st == 2 ? 130 : 0) - tx;
    const Ink lamp(child || st == 0 ? CYAN : st == 1 ? GREEN : RED);
    ui.glow({edge, foot + 34, 10, 10}, lamp.fade(0.5f), 9, 5); ui.panel({edge, foot + 34, 10, 10}, {lamp, lamp, 5});
    if (st == 0) {
      ui.text(tx, foot + 38, "CHECKING THE GAME'S FILES", F_OSWALD, 17, Ink(0xffffff), LEFT_, 0.02f); ui.text(tx + tw, foot + 38, std::to_string((int)std::lround(all * 100)) + "%", F_SAIRA_BOLD, 15, Ink(0xffffff), RIGHT_);
      ui.rect({tx, foot + 48, tw, 5}, Ink(0xffffff, 0.13f)); ui.rect({tx, foot + 48, tw * sat(all), 5}, Ink(CYAN));
      ui.text(tx, foot + 72, ui.cut(say, F_SAIRA, 12.5f, tw), F_SAIRA, 12.5f, Ink(DIM));
    } else {
      const auto rows = st == 2 ? ui.wrap(say, F_SAIRA_BOLD, 14.5f, tw) : std::vector<std::string>{};
      if (st == 1) { ui.text(tx, foot + 45, child ? "STARTING THE GAME" : "READY TO PLAY", F_OSWALD, 19, Ink(0xffffff), LEFT_, 0.02f); ui.text(tx, foot + 66, "All files checked, " OG_VERSION " is complete", F_SAIRA, 13, Ink(DIM)); }
      for (size_t i = 0; i < rows.size() && i < 2; i++) ui.text(tx, foot + 34 + i * 19, rows[i], F_SAIRA_BOLD, 14.5f, Ink(0xff9d8c));
      if (st == 2) ui.text(tx, foot + 34 + std::min<size_t>(2, rows.size()) * 19, stage, F_SAIRA, 13, Ink(DIM));
      if (st == 2 && button({go.x - 130, by + 12, 110, 36}, "Try again", S_PLAIN, 13.5f)) begin();
    }
    if (can) { if (hot) ui.glow(go, Ink(0xffa726, 0.45f), 16); ui.panel(go, {Ink(hot ? 0xffe2a8 : 0xffd27a), Ink(hot ? 0xf59a1c : 0xe0860a), 0, 1.2f, Ink(0xffe3a6)}); ui.rect({go.x + 1, go.y + 1, go.w - 2, 1.4f}, Ink(0xffffff, 0.5f)); } else ui.panel(go, {Ink(0x22313d), Ink(0x17222c), 0, 1.2f, Ink(0x3d566b)});
    ui.textIn(go, child ? "STARTING" : st == 0 ? "CHECKING" : "PLAY", F_OSWALD, 30, can ? Ink(0x1c1203) : Ink(0x71899b), MID_, 0.04f);
    bool enter = false;
    for (int k : ui.keys) if (k == VK_RETURN) enter = true;
    if (can && (clicked(go) || enter) && !launch()) { check.tell("The game does not begin. Something keeps Windows from starting it.", "The log file, under Options, says more"); check.state = 2; }
    ui.panel({0, 0, w, h}, {Ink(0, 0, 0, 0), Ink(0, 0, 0, 0), 0, 1.2f, Ink(0x3f5a70)});
#if defined(DEV)
    devT += dt;
    if (const char* e = getenv("OG_SNAP")) { static bool done = false; if (!done && devT > 2.5f) { done = true; snap = e; snapWait = 3; } }
    if (const char* e = getenv("OG_PAGE")) page = atoi(e); if (const char* e = getenv("OG_SHOWN")) shown = atoi(e), turned = true;
#endif
    ui.end();
#if defined(DEV)
    if (!snap.empty() && --snapWait <= 0) { std::vector<u8> rgb; if (gpu.grab(gpu.back, rgb)) { FILE* f = openFile(snap.c_str(), "wb"); if (f) { std::fprintf(f, "P6\n%d %d\n255\n", gpu.width, gpu.height); std::fwrite(rgb.data(), 1, rgb.size(), f); std::fclose(f); } } snap.clear(); if (getenv("OG_GO")) launch(); else break; }
#endif
    gpu.present(1);
    if (!window.front && !child) Sleep(40);
    // ---- the game is on its way: we go when it is there
    if (child) {
      childT += dt;
      HWND g = FindWindowW(GAME_WIDE, GAME_WIDE);
      if (g && IsWindowVisible(g)) { logf("launcher: the game is up after %.1f s", childT); break; }
      if (WaitForSingleObject(child, 0) == WAIT_OBJECT_0) { DWORD c = 0; GetExitCodeProcess(child, &c); CloseHandle(child); child = nullptr; logf("launcher: the game went away again (%lu)", c); check.tell("The game closed by itself while it was starting.", "The log file, under Options, says more"); check.state = 2; }
    }
  }
  if (unsaved) settings.save();
  ShowWindow(window.wnd, SW_HIDE);
  if (worker.joinable()) worker.detach();
  logf("launcher: done");
  std::fflush(nullptr);
  ExitProcess(0);
}

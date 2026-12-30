// The launcher: what is new, what there is to play, whether every file is as it was made - and then the game.
#include "../base/files.h"
#include "../base/json.h"
#include "../base/version.h"
#include "../engine/packs.h"
#include "../engine/ui.h"
#include "../engine/window.h"
#include "../game/settings.h"
#include "../screens/parts.h"
#include <atomic>
#include <mutex>
#include <shellapi.h>
#include <thread>
#include "files.inc"   // FILES: every file of the game, how long it is, its check sum (native/build.sh writes it)
using namespace look;

static const wchar_t* GAME = L"Game.exe";
struct News { std::string date, kind, title, text; float open = 0; bool on = false; };
struct Offer { const char *map, *mode, *place, *text; bool fresh; };
static const Offer OFFERS[] = {
    {"valley", "Conquest", "Stonewater", "60 v 60. Seven points in a valley under a dam. The side that runs out of tickets loses.", true},
    {"harrow", "Team Deathmatch", "Harrow Cross", "8 v 8. Everybody comes back. The first team to 75 kills has it.", false},
    {"harrow", "Search and Destroy", "Harrow Cross", "8 v 8. One life a round. Arm the bomb at A or B, or stop them.", false},
    {"harrow", "Free-for-all", "Harrow Cross", "Sixteen of you, everybody against everybody. The first to 25 kills.", false},
    {"meridian", "Search and Destroy", "Meridian Hall", "8 v 8. Close corners, lifts, and ducts behind the walls.", false},
    {"kestrel", "Demolition", "Kestrel Depot", "8 v 8. Two missiles to blow up, or to keep standing. Everybody comes back.", false},
    {"frostpeak", "Kill Confirmed", "Frostpeak Station", "8 v 8. Whoever goes down drops their tags. Pick them up to score.", false},
    {"pelican", "Lockdown", "Pelican Rock", "Squads of four drop onto a prison island. Be the last one standing.", false}};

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
  if (gone) { check.tell(bad + (gone > 1 ? " and " + std::to_string(gone - 1) + " more are" : " is") + " missing or damaged. Put the game's files back, then try again.", "Log file, above, says more"); check.state = 2; return; }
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
  if (!news.empty()) news[0].on = true;
  std::vector<const Offer*> offers;
  for (auto& o : OFFERS) if (GetFileAttributesW(wide(besideExe(("map_" + std::string(o.map) + ".dll").c_str())).c_str()) != INVALID_FILE_ATTRIBUTES) offers.push_back(&o);
  int page = 0, shown = 0;
  float shownT = 0, all = 0, one = 0;
  bool turned = false;                                  // (they have looked at one themselves: it stays)
  Scroll scroll;
  begin();
  window.barHeight = (int)(56 * std::min(window.h / 720.0f, window.w / 1180.0f));
  window.onBar = [&](int x, int) { return x > window.w - (int)(110 * ui.U); };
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
    all += (check.all - all) * ease(14, dt); one += (check.now - one) * ease(22, dt);

    // ---- behind it all, and the bar at the top
    sweep({0, 0, w, h}, "front-back", Ink(0.42f, 0.46f, 0.52f)); ui.rect({0, 0, w, h}, Ink(0x060b11, 0.55f));
    ui.panel({0, 0, w, 56}, {Ink(0x2a3e50, 0.98f), Ink(0x0a121a, 0.98f)}); ui.rect({0, 55.4f, w, 1.2f}, Ink(0x3f5a70));
    ui.pic({16, 10, 36, 36}, "emblem");
    float x = 60 + logo({60, 15.5f, 200, 25}, LEFT_) + 16;
    ui.panel({x, 20, 86, 19}, {Ink(0x145c68), Ink(0x0a2832), 0, 1, Ink(0x2fa3b4)}); ui.textIn({x, 20, 86, 19}, "CLOSED BETA", F_SAIRA_BOLD, 11, Ink(0xa8ecf8));
    ui.text(x + 98, 34, "version " OG_VERSION, F_SAIRA, 13, Ink(0x7f98ab));
    if (iconButton({w - 92, 13, 34, 30}, "ico-arrowRight", false, 60)) ShowWindow(window.wnd, SW_MINIMIZE);
    ui.rect({w - 81, 31, 12, 1.8f}, Ink(0xdfe7ec));
    if (iconButton({w - 50, 13, 34, 30}, "ico-xmark", false, 9)) break;
    // ---- the pages
    static const char* P[3] = {"News", "Controls", "Options"};
    for (int i = 0; i < 3; i++) { bool on = page == i; Box b{20 + i * 146.0f, on ? 66.0f : 71.0f, 144, on ? 40.0f : 35.0f}; if (button(b, P[i], on ? S_TABON : S_TAB, 15) && !on) page = i, scroll = {}; }
    if (button({w - 130, 71, 110, 35}, "Log file", S_TAB, 14)) ShellExecuteW(window.wnd, L"open", wide(besideExe("data\\log.txt")).c_str(), nullptr, nullptr, SW_SHOW);
    Box m{20, 106, w - 40, h - 106 - 124};
    plate(m, 0.95f);
    // ---- what there is to play
    float aw = 640;
    if (!offers.empty()) {
      shown = clampv(shown, 0, (int)offers.size() - 1);
      const Offer& o = *offers[shown];
      Box a{m.x + 4, m.y + 4, aw - 4, m.h - 8 - 88};
      ui.clip(a);
      std::string pic = "launch-" + std::string(o.map) + (ui.picture("launch-" + std::string(o.map) + "-" + std::to_string(shown)) ? "-" + std::to_string(shown) : "");
      float grow = 1.02f + std::min(shownT, 9.0f) * 0.004f;
      Box z{a.x - a.w * (grow - 1) / 2, a.y - a.h * (grow - 1) / 2, a.w * grow, a.h * grow};
      sweep(z, ui.picture(pic) ? pic : "map-" + std::string(o.map));
      ui.unclip();
      ui.panel({a.x, a.y + a.h * 0.45f, a.w, a.h * 0.55f}, {Ink(0x040a10, 0), Ink(0x040a10, 0.92f)});
      if (o.fresh) { ui.rect({a.x + 20, a.y + 18, 58, 25}, Ink(0xffb02e)); ui.textIn({a.x + 20, a.y + 18, 58, 25}, "NEW", F_OSWALD, 15, Ink(0x1c1203)); }
      ui.text(a.x + 22, a.y + a.h - 86, o.mode, F_OSWALD, 20, Ink(0xffc542), LEFT_, 0, 1.4f);
      ui.text(a.x + 21, a.y + a.h - 38, o.place, F_OSWALD, 46, Ink(0xffffff), LEFT_, 0, 1.8f);
      ui.text(a.x + 22, a.y + a.h - 15, o.text, F_SAIRA, 14.5f, Ink(0xdbe6ee), LEFT_, 0, 1.2f);
      float tw = (aw - 4 - 3 * (offers.size() - 1)) / offers.size();
      tw = std::min(tw, 209.0f);
      for (size_t i = 0; i < offers.size(); i++) {
        Box b{m.x + 4 + i * (tw + 3), a.y + a.h + 4, tw, 84};
        bool on = (int)i == shown, hot = ui.hot(b);
        const std::string how = offers[i]->mode;
        sweep(b, std::string(offers[i]->map) == "harrow" ? how == "Team Deathmatch" ? "card-tdm" : how == "Free-for-all" ? "card-ffa" : "card-snd" : "map-" + std::string(offers[i]->map), on ? Ink(1, 1, 1) : hot ? Ink(0.95f, 0.95f, 0.95f) : Ink(0.62f, 0.62f, 0.62f));
        ui.panel({b.x, b.y + 30, b.w, 54}, {Ink(0x040a10, 0), Ink(0x040a10, 0.85f)});
        ui.panel(b, {Ink(0, 0, 0, 0), Ink(0, 0, 0, 0), 0, on ? 2.0f : 1.0f, on ? Ink(CYAN) : Ink(hot ? 0x4fc3f2 : 0x1c2c3a)});
        ui.text(b.x + 9, b.y + 60, ui.cut(offers[i]->mode, F_OSWALD_LIGHT, 15, tw - 14), F_OSWALD_LIGHT, 15, Ink(0xffffff), LEFT_, 0, 1.2f); ui.text(b.x + 9, b.y + 76, offers[i]->place, F_SAIRA, 12, Ink(0xc3d3df), LEFT_, 0, 1);
        if (clicked(b)) shown = (int)i, shownT = 0, turned = true;
      }
    }
    // ---- beside it: one of the pages
    ui.rect({m.x + aw + 4, m.y + 1, 1, m.h - 2}, Ink(0x35526b));
    Box s{m.x + aw + 24, m.y + 18, m.w - aw - 40, m.h - 30};
    if (page == 0) {
      ui.text(s.x, s.y + 14, "Latest news and updates", F_OSWALD, 18, Ink(CYAN));
      Box l{s.x, s.y + 28, s.w, s.h - 28};
      float tall = 0;
      for (auto& n : news) { n.open += ((n.on ? 1.0f : 0.0f) - n.open) * ease(16, dt); tall += 40 + n.open * (ui.wrap(n.text, F_SAIRA, 13.5f, l.w - 18).size() * 18 + 8); }
      scrolled(l, scroll, tall);
      float y = l.y - scroll.at;
      for (auto& n : news) {
        auto lines = ui.wrap(n.text, F_SAIRA, 13.5f, l.w - 18);
        float hh = 40 + n.open * (lines.size() * 18 + 8);
        Box r{l.x, y, l.w - 10, hh};
        if (y + hh > l.y && y < l.y + l.h) {
          bool hot = ui.hot(r);
          float dx = ui.text(l.x, y + 25, n.date, F_SAIRA, 13, Ink(0x7f98ab)) + 8;
          dx += ui.text(l.x + dx, y + 25, "[" + n.kind + "]", F_SAIRA, 13, Ink(0xffc542)) + 7;
          ui.text(l.x + dx, y + 25, ui.cut(n.title, F_SAIRA_BOLD, 13.5f, l.w - 16 - dx), F_SAIRA_BOLD, 13.5f, Ink(hot || n.on ? 0xffffff : 0xdde8ef));
          if (n.open > 0.02f) { ui.clip({l.x, y + 34, l.w, hh - 38}); for (size_t i = 0; i < lines.size(); i++) ui.text(l.x, y + 48 + i * 18.0f, lines[i], F_SAIRA, 13.5f, Ink(0xa5b8c6, n.open)); ui.unclip(); }
          ui.rect({l.x, y + hh - 1, l.w - 12, 1}, Ink(0x1a2a37));
          if (clicked(r)) { bool on = !n.on; for (auto& q : news) q.on = false; n.on = on; }
        }
        y += hh;
      }
      ui.unclip();
      scrollBar(l, scroll, tall);
    } else if (page == 1) {
      ui.text(s.x, s.y + 14, "Controls", F_OSWALD, 18, Ink(CYAN));
      static const Act A[] = {A_FWD, A_SPRINT, A_JUMP, A_CROUCH, A_PRONE, A_FIRE, A_AIM, A_RELOAD, A_USE, A_MELEE, A_LAST, A_DROP, A_BOARD, A_MAP, A_CHAT};
      float y = s.y + 44;
      for (Act a : A) { std::string k = a == A_FWD ? settings.label(A_FWD) + " " + settings.label(A_LEFT) + " " + settings.label(A_BACK) + " " + settings.label(A_RIGHT) : settings.label(a); ui.text(s.x, y, k, F_SAIRA_BOLD, 14, Ink(0xffc542)); ui.text(s.x + 130, y, a == A_FWD ? "Move" : ACTS[a].label, F_SAIRA, 14, Ink(0xdde8ef)); y += 23; }
      ui.text(s.x, y + 6, "Change any of them in the game, under Settings.", F_SAIRA, 13, Ink(0xa5b8c6));
    } else {
      ui.text(s.x, s.y + 14, "Options", F_OSWALD, 18, Ink(CYAN));
      if (tick(s.x, s.y + 50, "Play on the whole screen", settings.full, 15)) settings.save();
      float y = s.y + 84;
      for (const char* l : {"Off, the game opens in a window.", "Picture, sound and keys are in the game, under Settings."}) { ui.text(s.x, y, l, F_SAIRA, 13.5f, Ink(0xa5b8c6)); y += 20; }
    }
    // ---- along the foot
    std::string say, stage;
    check.get(say, stage);
    float fy = h - 124 + 18, bx = 88, bw = w - 40 - 250 - 60 - 74;
    auto bar = [&](float y, const char* n, float k, Ink a, Ink b) {
      ui.text(22, y + 9.5f, n, F_SAIRA, 13.5f, Ink(0xb9ccd9));
      ui.panel({bx, y, bw, 11}, {Ink(0x0a1118), Ink(0x0a1118), 0, 1, Ink(0x35526b)}); if (k > 0.002f) ui.panel({bx + 1.5f, y + 1.5f, (bw - 3) * sat(k), 8}, {a, b});
      ui.text(bx + bw + 44, y + 9.5f, std::to_string((int)std::lround(k * 100)) + "%", F_SAIRA_BOLD, 13.5f, Ink(0xb9ccd9), RIGHT_);
    };
    bar(fy, "Current", one, Ink(0xff5247), Ink(0xc8140e)); ui.text(bx, fy + 29, ui.cut(say, F_SAIRA, 12.5f, bw + 40), F_SAIRA, 12.5f, Ink(st == 2 ? 0xff8a7a : 0x7f98ab));
    bar(fy + 42, "Total", all, Ink(0x6fcdf5), Ink(0x1b7fae)); ui.text(bx, fy + 71, stage, F_SAIRA, 12.5f, Ink(0x7f98ab));
    Box go{w - 20 - 250, h - 124 + 14, 250, 62};
    bool can = st == 1 && !child, hot = can && ui.hot(go);
    if (can) { ui.panel(go, {Ink(hot ? 0xffe6b4 : 0xffd98a), Ink(hot ? 0xec9a1c : 0xd98608), 0, 1.2f, Ink(0xffe3a6)}); ui.rect({go.x + 1, go.y + 1, go.w - 2, 1.4f}, Ink(0xffffff, 0.5f)); } else ui.panel(go, {Ink(0x2b3c4a), Ink(0x1a2733), 0, 1.2f, Ink(0x3d566b)});
    ui.textIn(go, child ? "STARTING" : "LAUNCH", F_OSWALD, 29, can ? Ink(0x1c1203) : Ink(0x71899b));
    bool enter = false;
    for (int k : ui.keys) if (k == VK_RETURN) enter = true;
    if (can && (clicked(go) || enter) && !launch()) { check.tell("The game does not begin. Something keeps Windows from starting it.", "Log file, above, says more"); check.state = 2; }
    if (button({go.x, go.y + go.h + 6, go.w, 27}, st == 2 ? "Try again" : "Check files", S_PLAIN, 12.5f, st != 0 && !child)) begin();
    ui.panel({0, 0, w, h}, {Ink(0, 0, 0, 0), Ink(0, 0, 0, 0), 0, 1.2f, Ink(0x3f5a70)});
#if defined(DEV)
    devT += dt;
    if (const char* e = getenv("OG_SNAP")) { static bool done = false; if (!done && devT > 2.5f) { done = true; snap = e; snapWait = 3; } }
    if (const char* e = getenv("OG_PAGE")) page = atoi(e);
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
      if (WaitForSingleObject(child, 0) == WAIT_OBJECT_0) { DWORD c = 0; GetExitCodeProcess(child, &c); CloseHandle(child); child = nullptr; logf("launcher: the game went away again (%lu)", c); check.tell("The game closed by itself while it was starting.", "Log file, above, says more"); check.state = 2; }
    }
  }
  ShowWindow(window.wnd, SW_HIDE);
  if (worker.joinable()) worker.detach();
  logf("launcher: done");
  std::fflush(nullptr);
  ExitProcess(0);
}

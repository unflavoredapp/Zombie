#include "../screens/lobby.h"
#include "app.h"
#include "../screens/screens.h"
extern "C" __declspec(dllimport) unsigned __stdcall timeBeginPeriod(unsigned);
extern "C" __declspec(dllimport) unsigned __stdcall timeEndPeriod(unsigned);
#include <cstdlib>

App app;

bool App::open(const Pack* a, const Pack* m) {
  assets = a; maps = m;
  int w = 1280, h = 720;
#if defined(DEV)
  if (const char* e = getenv("OG_SIZE")) { sscanf(e, "%dx%d", &w, &h); settings.full = false; window.frameless = true; }
#endif
  if (!window.open("oneshotGG", w, h, settings.full ? Window::FULL : Window::WINDOWED)) return false;
  renderer.q = settings.picture();
  if (!renderer.open(window.wnd, window.w, window.h, *assets)) { MessageBoxW(window.wnd, L"This graphics card has no Direct3D 11. The game needs it.", L"oneshotGG", MB_ICONERROR); return false; }
  // (a card that is part of the processor: begun on low, unless told otherwise)
  if (!settings.chosen && gpu.cardMemory < 600) { settings.quality = 0; renderer.q = settings.picture(); renderer.resize(window.w, window.h); }
  if (!ui.open(*assets) || !stage.open(*assets)) return false;
  guns.load(armory.info);
  sound.open(*assets);
  apply();
  profile.load(besideExe("data\\profile.json"));
  people.load(besideExe("data\\players.json"));
  play.open(assets, maps);
  screens_.open();
  logf("app: %s, %u MB, %d x %d at %d Hz, quality %d", gpu.card.c_str(), gpu.cardMemory, window.w, window.h, window.refresh(), settings.quality);
  timeBeginPeriod(1);
  last = now();
#if defined(DEV)
  if (const char* e = getenv("OG_DT")) devDt = (float)atof(e), look = devDt <= 0;
  if (const char* e = getenv("OG_DO")) { std::string s = e; for (size_t p = 0; p < s.size();) { size_t q = s.find(';', p); if (q == std::string::npos) q = s.size(); std::string one = s.substr(p, q - p); size_t c = one.find(':'); if (c != std::string::npos) todo.push_back({atof(one.c_str()), one.substr(c + 1)}); p = q + 1; } }
#endif
  return true;
}
void App::apply() {
  Quality q = settings.picture();
  if (!settings.scale) q.scale = clampv(renderer.q.scale, 60, 100);   // (it finds its own)
  bool anew = q.scale != renderer.q.scale || q.aniso != renderer.q.aniso || q.shadows != renderer.q.shadows || q.ao != renderer.q.ao || q.rich != renderer.q.rich;
  renderer.q = q;
  if (anew) renderer.resize(window.w, window.h);
  if ((window.now == Window::FULL) != settings.full) window.mode(settings.full ? Window::FULL : Window::WINDOWED);
  sound.all = settings.volume; sound.vol[BUS_FX] = settings.effects; sound.vol[BUS_VOICE] = settings.voices; sound.vol[BUS_MUSIC] = settings.music; sound.vol[BUS_SCREEN] = settings.effects;
}
void App::close() {
  play.leave();
  settings.save(); profile.save(); people.save();
  sound.close();
  timeEndPeriod(1);
  renderer.close();
  window.close();
}
void App::tellPace(float dt) {
  took.push_back(dt * 1000);
  if ((tookT += dt) < 20) return;
  tookT = 0;
  std::sort(took.begin(), took.end());
  double sum = 0;
  for (float t : took) sum += t;
  size_t n = took.size();
  auto at = [&](double k) { return took[std::min(n - 1, (size_t)(k * n))]; };
  std::string how;
  for (auto& s : gpu.spent) if (s.ms > 0.15f) { char b[64]; std::snprintf(b, sizeof b, " %s %.1f", s.what, s.ms); how += b; }
  logf("pace: %.0f a second, a frame %.1f ms, 99%% under %.1f, worst %.1f; card %.1f ms (%s), match %.2f ms, %d draws, %d triangles, %d x %d at %d%%, quality %d", 1000 * n / sum, sum / n, at(0.99), took.back(), gpu.spentAll, how.c_str(), play.simMs, renderer.draws, renderer.tris, window.w, window.h, renderer.q.scale, settings.quality);
  took.clear();
}
void App::keepUp(float dt) {
  if (settings.scale || gpu.spent.empty()) return;
  since++;
  slowCard += (gpu.spentAll - slowCard) * 0.06f; slowFrame += (dt * 1000 - slowFrame) * 0.06f;
  if (since < 40) { if (since == 1) slowCard = gpu.spentAll, slowFrame = dt * 1000; return; }
  // what does not change with the size, what does
  float stays = 1.2f, grows = 0;
  for (auto& s : gpu.spent) { std::string_view w = s.what; float k = w == "shadows" ? 1.0f : w == "models" ? 0.45f : w == "finish" ? 0.6f : w == "depth" ? 0.6f : 0; stays += s.ms * k; grows += s.ms * (1 - k); }
  float now_ = renderer.q.scale / 100.0f, hz = settings.cap ? (float)settings.cap : clampv(window.refresh() * 1.15f, 75.0f, 144.0f), want = 1000 / hz * 0.95f;
  float full = grows / std::max(0.05f, now_ * now_), best = std::sqrt(std::max(0.05f, want - stays) / std::max(0.2f, full));
  int to = clampv((int)std::lround(best * 20) * 5, 60, 100);
  bool late = slowFrame > want * 1.05f && slowCard > slowFrame * 0.6f;
  fits = to > renderer.q.scale ? fits + dt : 0;
  if (to < renderer.q.scale && late) { renderer.rescale(to); since = 0; }
  else if (fits > 4) { renderer.rescale(renderer.q.scale + 5); since = 0; fits = 0; }
}
void App::pace(double t0) {
  if (settings.cap <= 0) return;
  double end = t0 + 1.0 / settings.cap;
  while (end - now() > 0.002) Sleep(1);
  while (now() < end) YieldProcessor();
}
bool App::frame() {
  double t0 = now();
  if (!window.pump() || out) return false;
  float dt = (float)clampv(t0 - last, 0.0001, 0.25);
  last = t0;
#if defined(DEV)
  if (devDt > 0) dt = devDt;
  devT += dt;
  script();
#endif
  if (window.resized) renderer.resize(window.w, window.h);
  slow += (dt - slow) * 0.06f;
  fps = 1 / std::max(1e-4f, slow);
  sound.front = window.front;
  // ---- the mouse to the screens
  ui.mx = window.mx / ui.U; ui.my = window.my / ui.U; ui.wheel = window.wheel;
  ui.down = window.down[K_MOUSE1]; ui.pressed = window.was(K_MOUSE1); ui.typed = window.typed;
  ui.keys.assign(window.pressed.begin(), window.pressed.end());

  bool busy = screens_.wantsMouse();
  bool on = play.show != Play::NONE && play.show != Play::LOADING;
  window.hold(on && !busy && window.front && !play.over());
  play.frame(dt, on && !busy && window.front);
  on = play.show != Play::NONE && play.show != Play::LOADING;

  view.dt = dt; view.time += dt; view.cut = false;
  bool drawn = true;
#if defined(DEV)
  drawn = look;
  ui.dry = !look;
#endif
  if (on && drawn) {
    play.draw(view);
    renderer.world(view);
    renderer.finish(view);
    for (auto& l : renderer.loose) { l.v.clear(); l.i.clear(); }
    renderer.soften();
  } else if (drawn) renderer.blank(vec3(0.03f, 0.035f, 0.04f));
  else for (auto& l : renderer.loose) { l.v.clear(); l.i.clear(); }
  ui.begin(dt);
  if (on) hud.draw(play, fps);
  screens_.draw(dt);
  if (!ui.sound.empty()) sound.here(ui.sound, {.vol = 0.8f, .echo = 0, .bus = BUS_SCREEN});
  ui.end();
#if defined(DEV)
  if (drawn && !snap.empty() && --snapWait <= 0) { renderer.snap(snap.c_str()); logf("snap %s: %d draws, %d triangles, sim %.2f ms, gpu %.1f", snap.c_str(), renderer.draws, renderer.tris, play.simMs, gpu.spentAll); snap.clear(); look = devDt <= 0; }
#endif
  if (on && drawn) gpu.timeEnd();
  // (a screen of the lobby is drawn as often as it is shown and no more: the machine is to keep quiet there)
  if (drawn) gpu.present(settings.vsync || !on ? 1 : 0);
  if (on) { pace(t0); tellPace(dt); keepUp(dt); }
  if (gpu.lost) { logf("app: the card went away"); return false; }
  return true;
}

#if defined(DEV)
// (for whoever builds this: things done at given moments, pictures taken)
void App::script() {
  static int held[K_COUNT] = {};
  for (size_t i = 0; i < todo.size(); i++) {
    if (todo[i].at > devT) continue;
    std::string s = todo[i].what;
    // (held up until something has come about)
    if (s.rfind("wait ", 0) == 0) {
      std::string w = s.substr(5);
      bool yes = w == "dead" ? play.show == Play::FALLING : w == "replay" ? play.show == Play::REPLAY : w == "watch" ? play.show == Play::WATCH : w == "over" ? play.show == Play::ENDED : w == "final" ? play.show == Play::FINAL : w == "mvp" ? play.show == Play::MVP : w == "kill" ? play.gainKills > 0 && play.gainT < 0.2f : w == "join" ? play.show == Play::JOIN : w == "live" ? play.show == Play::LIVE : w == "seen" ? [&] { for (size_t q = 0; q < play.seenT.size(); q++) if (play.seenT[q] < 0.05f) return true; return false; }() : true;
      if (!yes) { devT = todo[i].at; break; }
    }
    todo.erase(todo.begin() + i--);
    logf("dev %.2f: %s", devT, s.c_str());
    char w[4][64] = {};
    int n = sscanf(s.c_str(), "%63s %63s %63s %63s", w[0], w[1], w[2], w[3]);
    std::string c = w[0];
    auto keyOf = [](const std::string& k) { if (k == "lmb") return (int)K_MOUSE1; if (k == "rmb") return (int)K_MOUSE2; if (k == "space") return VK_SPACE; if (k == "shift") return VK_LSHIFT; if (k == "ctrl") return VK_LCONTROL; if (k == "tab") return VK_TAB; if (k == "esc") return VK_ESCAPE; if (k == "down") return (int)K_WHEELDOWN; if (k == "enter") return VK_RETURN; return (int)toupper(k[0]); };
    if (c == "play") { Mode m = M_TDM; for (int k = 0; k < 6; k++) if (MODES[k].id == std::string(w[1])) m = (Mode)k; play.start(m, w[2], n > 3 ? atoi(w[3]) : 16, 0.5f); while (play.show == Play::LOADING) { play.frame(0.001f, false); Sleep(5); } }
    else if (c == "ok") play.deploy(atoi(w[1]));
    else if (c == "hold") { int k = keyOf(w[1]); held[k] = 1; window.down[k] = true; window.pressed.push_back((u16)k); }
    else if (c == "let") { int k = keyOf(w[1]); held[k] = 0; window.down[k] = false; }
    else if (c == "key") window.pressed.push_back((u16)keyOf(w[1]));
    else if (c == "turn") { window.dx += (float)atof(w[1]); window.dy += (float)atof(w[2]); }
    else if (c == "mouse") { window.mx = atoi(w[1]); window.my = atoi(w[2]); }
    else if (c == "quality") { settings.quality = atoi(w[1]); settings.scale = n > 2 ? atoi(w[2]) : 100; settings.chosen = true; apply(); }
    else if (c == "click") { window.mx = atoi(w[1]); window.my = atoi(w[2]); window.pressed.push_back((u16)K_MOUSE1); }
    else if (c == "snap") { snap = std::string("Z:\\tmp\\ar\\") + w[1] + ".ppm"; snapWait = 7; look = true; }
    else if (c == "tp" || (c == "look" && play.show != Play::NONE) || c == "die" || c == "goal" || c == "nade" || c == "hit" || c == "seen") play.dev(c, (float)atof(w[1]), (float)atof(w[2]), (float)atof(w[3]));
    else if (c == "ape") { apeTill = devT + (float)atof(w[1]); ape = Rng((u32)atoi(w[2]) + 1); }   // presses about at random for so long (seconds, which one)
    else if (c == "quit") out = true;
    else screens_.dev(c, w[1], w[2]);
  }
  if (devT < apeTill) {
    static int lx = 0, ly = 0;
    static float said = 0;
    static const int KEYS[] = {VK_ESCAPE, VK_TAB, VK_SPACE, VK_RETURN, 'W', 'A', 'S', 'D', 'R', 'E', 'G', 'M', 'T', 'Y', 'B', '1', '2', '3', '4', '5', '6', '7', '8', 'C', 'Z', 'Q', 'F', VK_LSHIFT, VK_LCONTROL, K_WHEELDOWN, K_WHEELUP, K_MOUSE2, K_MOUSE1};
    float u = ape.f();
    if (u < 0.30f) { lx = ape.i(0, window.w - 1); ly = ape.i(0, window.h - 1); }
    window.mx = lx; window.my = ly;
    if (u < 0.45f) window.pressed.push_back((u16)K_MOUSE1), window.down[K_MOUSE1] = true; else window.down[K_MOUSE1] = ape.f() < 0.3f;
    if (u > 0.45f && u < 0.62f) { int k = KEYS[ape.i(0, (int)std::size(KEYS) - 1)]; window.pressed.push_back((u16)k); window.down[k] = ape.f() < 0.5f; }
    if (ape.f() < 0.05f) { window.dx += ape.f(-400, 400); window.dy += ape.f(-150, 150); }
    if (ape.f() < 0.03f) window.wheel += ape.f() < 0.5f ? -1 : 1;
    if (ape.f() < 0.02f) { window.typed.push_back((char)ape.i(32, 122)); }
    out = false;
    if (devT > said) { said = devT + 20; logf("ape %.0f: show %d page %d", devT, (int)play.show, lobby.where()); }
  }
  for (int k = 0; k < K_COUNT; k++) if (held[k]) window.down[k] = true;
  if (devDt > 0) { window.front = true; window.held = true; }
}
#endif

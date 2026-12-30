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
  logf("app: %s, %u MB, %d x %d, quality %d", gpu.card.c_str(), gpu.cardMemory, window.w, window.h, settings.quality);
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
  bool anew = q.scale != renderer.q.scale || q.shadows != renderer.q.shadows || q.ao != renderer.q.ao || q.rich != renderer.q.rich;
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
  logf("pace: %.0f a second, a frame %.1f ms, 99%% under %.1f, worst %.1f; card %.1f ms (%s), match %.2f ms, %d draws, %d triangles, %d x %d at %d%%, quality %d", 1000 * n / sum, sum / n, at(0.99), took.back(), gpu.spentAll, how.c_str(), play.simMs, renderer.draws, renderer.tris, window.w, window.h, settings.scale, settings.quality);
  took.clear();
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
  if (on) { pace(t0); tellPace(dt); }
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
      bool yes = w == "dead" ? play.show == Play::FALLING : w == "replay" ? play.show == Play::REPLAY : w == "watch" ? play.show == Play::WATCH : w == "over" ? play.show == Play::ENDED : w == "final" ? play.show == Play::FINAL : w == "kill" ? play.gainKills > 0 && play.gainT < 0.2f : w == "join" ? play.show == Play::JOIN : w == "live" ? play.show == Play::LIVE : w == "seen" ? [&] { for (size_t q = 0; q < play.seenT.size(); q++) if (play.seenT[q] < 0.05f) return true; return false; }() : true;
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
    else if (c == "click") { window.mx = atoi(w[1]); window.my = atoi(w[2]); window.pressed.push_back((u16)K_MOUSE1); }
    else if (c == "snap") { snap = std::string("Z:\\tmp\\ar\\") + w[1] + ".ppm"; snapWait = 7; look = true; }
    else if (c == "tp" || c == "die" || c == "goal" || c == "nade" || c == "hit" || c == "seen") play.dev(c, (float)atof(w[1]), (float)atof(w[2]), (float)atof(w[3]));
    else if (c == "quit") out = true;
    else screens_.dev(c, w[1], w[2]);
  }
  for (int k = 0; k < K_COUNT; k++) if (held[k]) window.down[k] = true;
  if (devDt > 0) { window.front = true; window.held = true; }
}
#endif

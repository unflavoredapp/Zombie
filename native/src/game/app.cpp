#include "../screens/lobby.h"
#include "../base/files.h"
#include "../base/json.h"
#include "../base/version.h"
#include "social.h"
#include "clans.h"
#include "career.h"
#include "app.h"
#include "../engine/land.h"
#include "../screens/screens.h"
#include "../screens/gm.h"
extern "C" __declspec(dllimport) unsigned __stdcall timeBeginPeriod(unsigned);
extern "C" __declspec(dllimport) unsigned __stdcall timeEndPeriod(unsigned);
#include <cstdlib>

App app;

#if defined(DEV)
// where the pictures go that OG_DO asks for (OG_SHOTS: a folder; none: /tmp/ar, as wine has it)
static std::string shotsTo() { const char* e = getenv("OG_SHOTS"); return e ? std::string(e) + "\\" : "Z:\\tmp\\ar\\"; }
#endif

bool App::open(const Pack* a, const Pack* m) {
  assets = a; maps = m;
  int w = 1280, h = 720;
#if defined(DEV)
  if (const char* e = getenv("OG_SIZE")) { sscanf(e, "%dx%d", &w, &h); settings.full = false; window.frameless = true; }
#endif
  if (!window.open(GAME_NAME, w, h, settings.full ? Window::FULL : Window::WINDOWED)) return false;
  renderer.q = settings.picture();
  if (!renderer.open(window.wnd, window.w, window.h, *assets)) { MessageBoxW(window.wnd, L"This graphics card has no Direct3D 11. The game needs it.", GAME_WIDE, MB_ICONERROR); return false; }
  // (a card that is part of the processor: begun on low, unless told otherwise)
  if (!settings.chosen && gpu.cardMemory < 600) { settings.quality = 0; renderer.q = settings.picture(); renderer.resize(window.w, window.h); }
  if (!ui.open(*assets) || !stage.open(*assets)) return false;
  guns.load(armory.info);
  sound.open(*assets);
  apply();
  profile.load(besideExe("data\\profile.json"));
  career.load(besideExe("data\\"));
  people.load(besideExe("data\\players.json"));
  play.open(assets, maps);
  { Blob w = assets->get("words.json"); social.load(besideExe("data\\friends.json"), Json::parse(std::string_view((const char*)w.p, w.n))); }
  clans.load(besideExe("data\\clans.json"));
  { Blob t = assets->get("tips.json"); screens_.open(Json::parse(std::string_view((const char*)t.p, t.n))); }
  logf("app: %s, %u MB, %d x %d at %d Hz, quality %d", gpu.card.c_str(), gpu.cardMemory, window.w, window.h, window.refresh(), settings.quality);
  timeBeginPeriod(1);
  last = now();
#if defined(DEV)
  if (const char* e = getenv("OG_DT")) devDt = (float)atof(e), look = devDt <= 0;
  if (getenv("OG_DO") && !getenv("OG_NAME")) screens_.nameT = 9;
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
  settings.save(); profile.save(); people.save(); social.save(); clans.save();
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
  { const double n_ = std::max(1, spentN) / 1000.0; logf("pace: this processor: playing %.2f ms, who is where %.2f, telling the card %.2f, screens %.2f", spentOn[0] / n_, spentOn[1] / n_, spentOn[2] / n_, spentOn[3] / n_); for (double& s : spentOn) s = 0; spentN = 0; }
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
// Does this machine's card draw what it should? Behind the loading screen every map is looked at from all over: where something stands and comes out with no light at
// all, something is wrong with how the card takes what it is given. The worst of these views are drawn again in other ways, until they come out whole
void App::tryOut() {
  Trial& T = trial;
  if (!play.warmLeft()) {
    if (T.done || T.seen.empty()) return;
    T.done = true;
    std::sort(T.seen.begin(), T.seen.end(), [](const Trial::Seen& a, const Trial::Seen& b) { return a.t.black > b.t.black; });
    const int n = std::min(4, (int)T.seen.size());
    float all = 0, was = 0;
    for (auto& a : T.seen) all += a.t.black / T.seen.size();
    for (int i = 0; i < n; i++) was += T.seen[i].t.black / n;
    auto again = [&] { float b = 0; for (int i = 0; i < n; i++) { renderer.world(T.seen[i].v); b += renderer.tally().black / n; } return b; };
    auto& W = renderer.ways;
    W = {};
    W.ownDepth = true;
    const float own = again();
    logf("check: %s from %d places, %.2f%% black; the worst of them %.2f%%, each thing measured as it is drawn %.2f%%", play.mapId.c_str(), (int)T.seen.size(), all * 100, was * 100, own * 100);
    float now_ = own;
    if (was - own < 0.002f) W.ownDepth = false, now_ = was;
    else logf("check: this card does not draw a thing twice in the same place: measured as it is drawn from now on");
    if (now_ > 0.015f) {
      W.noEcho = true;
      const float a = again();
      W.plainLight = true;
      const float b = again();
      logf("check: nothing mirrored %.2f%%, the simple light %.2f%%", a * 100, b * 100);
      if (a < now_ * 0.5f) W.plainLight = false;
      else if (b >= now_ * 0.5f) W.noEcho = W.plainLight = false;
    }
    renderer.world(view);
    T.seen.clear();
    return;
  }
  if (T.map != play.mapId || T.done) { T = Trial(); T.map = play.mapId; }
  if (!play.warmPlain()) return;
  const Renderer::Tally t = renderer.tally();
  if (t.solid > 0.2f) T.seen.push_back({view, t});
}
// ...and now and then in the middle of it all
void App::lookOut(float dt) {
  auto& L = watch;
  if (L.map != play.mapId) { L = {}; L.map = play.mapId; }
  Renderer::Tally t;
  if (L.asked) {
    if (!renderer.tallyTold(t)) return;
    L.asked = false;
    if (t.solid < 0.2f) return;
    if (L.trying) {
      L.trying = false;
      // (if it is as black drawn the other way, then it is as black as that there)
      const bool better = t.black < L.was * 0.5f;
      logf("check: %.1f%% black in the middle of it, %.1f%% measured as it is drawn: %s", L.was * 100, t.black * 100, better ? "so from now on" : "that is how it is");
      if (!better) renderer.ways.ownDepth = false, L.wait = 60;
    } else if (t.black > 0.02f && !renderer.ways.ownDepth) { L.was = t.black; L.trying = L.want = true; renderer.ways.ownDepth = true; }
    return;
  }
  L.wait -= dt;
  if (L.want || L.wait <= 0) { L.want = false; if (!L.trying) L.wait = 5; L.asked = true; renderer.tallyAsk(); }
}
// The first time a map is seen by a new version of the game, it keeps what it made of it, small: whoever has to find out what is wrong on somebody's machine sees
// there what that machine drew
void App::keepLook() {
#if defined(DEV)
  const int LOOK_EVERY = getenv("OG_FULL") ? 1 : 3;
#else
  const int LOOK_EVERY = 3;
#endif
  const std::string which = play.mapId + " " OG_VERSION, mark = besideExe(("data\\check-" + play.mapId + ".txt").c_str());
  if (kept.done == which) return;
  if (kept.now != which) {
    kept.now = which; kept.n = 0;
    Bytes b;
    if (readFile(mark.c_str(), b) && std::string(b.begin(), b.end()) == which) { kept.done = which; return; }
    CreateDirectoryW(wide(besideExe("data\\check")).c_str(), nullptr);
  }
  if (!play.warmLeft()) { kept.done = which; writeFile(mark.c_str(), which.data(), which.size()); return; }
  if (!play.warmPlain() || kept.n >= 12) return;
  renderer.picture(besideExe(("data\\check\\" + play.mapId + "-" + std::to_string(kept.n++) + ".bmp").c_str()), LOOK_EVERY);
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

  // (the arrows and Enter are the game master's menu's while it is open: he does not walk with them)
  if (gmPanel.open) for (int k : {VK_UP, VK_DOWN, VK_LEFT, VK_RIGHT, VK_RETURN, VK_BACK}) { window.down[k] = false; std::erase(window.pressed, (u16)k); }
  if (gmPanel.open && gmPanel.typing) std::erase_if(window.pressed, [](u16 k) { return (k >= '0' && k <= '9') || (k >= VK_NUMPAD0 && k <= VK_NUMPAD9); });   // (a number for the menu, not a weapon)
  bool busy = screens_.wantsMouse();
  bool on = play.show != Play::NONE && play.show != Play::LOADING;
  window.hold(on && !busy && window.front && !play.over());
  const double p0 = now();
#if defined(DEV)
  if (scene.on) {
    std::vector<std::pair<float, Ev>> now_, later;
    for (auto& q : scene.then) (devT - scene.t0 >= q.first ? now_ : later).push_back(q);
    scene.then = later;
    for (auto& q : now_) stage.event(q.second, stage.match ? &stage.match->world : nullptr);
    scene.at.t += dt;
    stage.show(scene.at, scene.at, 1, dt, scene.eyes);
    fx.step(dt, stage.match ? &stage.match->world : nullptr);
  } else
  if (devKeys) play.frame(dt, on && !busy); else   // (a script holds a key, whichever window is in front)
#endif
  play.frame(dt, on && !busy && window.front);
  const double p1 = now();
  double p2 = p1, p3 = p1;
  on = play.show != Play::NONE && play.show != Play::LOADING;

  view.dt = dt; view.time += dt; view.cut = false;
  bool drawn = true;
#if defined(DEV)
  drawn = look;
  ui.dry = !look;
#endif
  if (on && drawn) {
    play.draw(view);
    p2 = now();
#if defined(DEV)
    if (scene.on) { view.time = 100 + (float)(devT - scene.t0); view.look = scene.look; view.fixedExposure = scene.exposure; for (auto& f : scene.lamps) view.lights.push_back(f); }
#endif
    renderer.world(view);
    lookOut(dt);
    renderer.finish(view);
    for (auto& l : renderer.loose) { l.v.clear(); l.i.clear(); }
    renderer.soften();
    p3 = now();
  } else if (drawn && play.warming()) {
    view.cut = true;
    play.draw(view);
    renderer.world(view);
    tryOut();
    renderer.finish(view);
    for (auto& l : renderer.loose) { l.v.clear(); l.i.clear(); }
    keepLook();
  } else if (drawn) renderer.blank(vec3(0.03f, 0.035f, 0.04f));
  else for (auto& l : renderer.loose) { l.v.clear(); l.i.clear(); }
  ui.begin(dt);
#if defined(DEV)
  if (!scene.on && !bare)
#endif
  { if (on) hud.draw(play, fps); screens_.draw(dt); }
  // (F12: a picture of it, beside the game)
  for (int k : window.pressed) if (k == VK_F12) shoot = true;
  if (!ui.sound.empty()) sound.here(ui.sound, {.vol = 0.8f, .echo = 0, .bus = BUS_SCREEN});
  ui.end();
#if defined(DEV)
#if defined(DEV)
  // (a strip of pictures, one every so many frames)
  if (drawn && stripLeft > 0 && ++stripN % stripEvery == 0) { renderer.snap((shotsTo() + strip + std::to_string(stripAt++) + ".ppm").c_str()); if (--stripLeft == 0) look = devDt <= 0; }
#endif
  if (drawn && !snap.empty() && --snapWait <= 0) { renderer.snap(snap.c_str()); logf("snap %s: %d draws, %d triangles, sim %.2f ms, gpu %.1f", snap.c_str(), renderer.draws, renderer.tris, play.simMs, gpu.spentAll); { std::string how; int d = 0, n = 0; for (auto& q : renderer.parts_) { how += std::string("  ") + q.what + " " + std::to_string((q.tris - n) / 1000) + "k/" + std::to_string(q.draws - d); d = q.draws; n = q.tris; } auto& L = land.seen; logf("     %s; land: %d squares, trees %d near %d mid %d far, %d bushes, %d tufts; %zu things", how.c_str(), L.chunks, L.near_, L.mid, L.far_, L.bushes, L.tufts, models.howMany()); } snap.clear(); look = devDt <= 0; }
#endif
  if (shoot && drawn) {
    shoot = false;
    CreateDirectoryW(wide(besideExe("pictures")).c_str(), nullptr);
    SYSTEMTIME s;
    GetLocalTime(&s);
    char name_[64];
    std::snprintf(name_, sizeof name_, "pictures\\%04d-%02d-%02d %02d-%02d-%02d.bmp", s.wYear, s.wMonth, s.wDay, s.wHour, s.wMinute, s.wSecond);
    if (renderer.picture(besideExe(name_))) { logf("app: %s", name_); sound.here("ui_click", {.vol = 0.8f, .echo = 0, .bus = BUS_SCREEN}); }
  }
  if (on && drawn) { gpu.timeEnd(); const double p4 = now(); spentOn[0] += p1 - p0; spentOn[1] += p2 - p1; spentOn[2] += p3 - p2; spentOn[3] += p4 - p3; spentN++; }
  // (a screen of the lobby is drawn as often as it is shown and no more: the machine is to keep quiet there)
  if (drawn) gpu.present(settings.vsync || !on ? 1 : 0);
  if (on) { pace(t0); tellPace(dt); keepUp(dt); }
  if (gpu.lost) { logf("app: the card went away"); return false; }
  return true;
}

#if defined(DEV)
// (for whoever builds this: things done at given moments, pictures taken)
void App::pose(const std::string& file) {
  Bytes b;
  if (!readFile(file.c_str(), b)) { logf("scene: no %s", file.c_str()); return; }
  Json j = Json::parse(std::string_view((const char*)b.data(), b.size()));
  scene = {};
  scene.on = true; scene.t0 = devT;
  const Json& c = j["cam"];
  scene.eyes.cam.eye = {c[0].f(), c[1].f(), c[2].f()}; scene.eyes.cam.rot = lookQuat(c[3].f() * PI / 180, c[4].f() * PI / 180) * axisAngle({0, 0, 1}, c[6].f() * PI / 180); scene.eyes.cam.fov = c[5].f(50) * PI / 180;
  scene.at.t = 1; scene.at.bomb = -1;
  for (auto& q : j["men"].list()) {
    One o;
    const Json& p = q["p"];
    o.p = {p[0].f(), p[1].f(), p[2].f()}; o.yaw = q["yaw"].f() * PI / 180; o.pitch = q["pitch"].f() * PI / 180; o.hp = 100;
    const Json& v = q["v"];
    if (v) o.v = {v[0].f(), v[1].f(), v[2].f()};
    o.item = q["item"].i(); o.parts = q["parts"].i(); o.paint = q["paint"].i(); o.mag = 30; o.st = (u8)q["st"].i(); o.team = (u8)q["team"].i(); o.look = (u8)q["look"].i();
    o.f = O_USED | O_ALIVE | O_GROUND | (q["aim"] ? O_AIM : 0) | (q["run"] ? O_SPRINT : 0) | (q["slide"] ? O_SLIDE : 0) | (q["loads"] ? O_LOADS : 0);
    if (q["air"]) o.f &= ~O_GROUND;
    scene.at.all.push_back(o);
  }
  // things against whatever is seen at that place of the picture: hung on a wall, laid on a floor. at: across, up (-1..1); turn: degrees; muzzle to the left (left: 1) or the right
  float th = std::tan(scene.eyes.cam.fov / 2), tw = th * window.w / window.h;
  for (auto& q : j["things"].list()) {
    const Held* h = armory.held(q["item"].i());
    if (!h) continue;
    Thing1 t;
    t.item = q["item"].i(); t.parts = q["parts"].i(); t.paint = q["paint"].i(); t.id = 80000 + (u32)scene.at.thrown.size();
    vec3 d = normalize(rotate(scene.eyes.cam.rot, vec3(q["at"][0].f() * tw, q["at"][1].f() * th, -1))), n{0, 1, 0}, at = scene.eyes.cam.eye + d * 2;
    RayHit r;
    if (stage.match && stage.match->world.ray(scene.eyes.cam.eye, d, 30, r)) at = scene.eyes.cam.eye + d * r.t, n = r.n;
    if (q["d"]) at = scene.eyes.cam.eye + d * q["d"].f(), n = -rotate(scene.eyes.cam.rot, vec3(0, 0, -1));
    vec3 right = rotate(scene.eyes.cam.rot, vec3(1, 0, 0)), up = rotate(scene.eyes.cam.rot, vec3(0, 1, 0));
    right = normalize(right - n * dot(right, n)); up = normalize(cross(n, right)); if (dot(up, rotate(scene.eyes.cam.rot, vec3(0, 1, 0))) < 0) up = -up;
    float a = q["turn"].f() * PI / 180;
    bool l = q["left"].i(1);
    vec3 way = (l ? -right : right), top = up;
    vec3 w2 = way * std::cos(a) + top * std::sin(a), y = normalize(cross(cross(w2, top), w2));
    mat3 m; m.c[2] = -w2; m.c[1] = y; m.c[0] = cross(m.c[1], m.c[2]);
    t.q = toQuat(m);
    Box3 b = h->box;
    if (b.lo.x > b.hi.x) b.lo = vec3(-0.02f), b.hi = vec3(0.02f);
    vec3 mid = (b.lo + b.hi) * 0.5f, ext = b.hi - b.lo;
    if (q["mid"]) mid = {q["mid"][0].f(), q["mid"][1].f(), q["mid"][2].f()};
    logf("thing %d: %.2f %.2f %.2f .. %.2f %.2f %.2f", t.item, b.lo.x, b.lo.y, b.lo.z, b.hi.x, b.hi.y, b.hi.z);
    t.p = at + n * (ext.x * 0.5f + q["off"].f(0.012f)) - rotate(t.q, mid);
    scene.at.thrown.push_back(t);
  }
  for (auto& q : j["lamps"].list()) { Flash f{}; f.at = {q["p"][0].f(), q["p"][1].f(), q["p"][2].f()}; f.reach = q["reach"].f(6); f.color = {q["c"][0].f(), q["c"][1].f(), q["c"][2].f()}; if (q["way"]) f.way = normalize(vec3(q["way"][0].f(), q["way"][1].f(), q["way"][2].f())), f.edge = q["edge"].f(0.6f); scene.lamps.push_back(f); }
  for (auto& q : j["then"].list()) {
    Ev e{};
    std::string k = q["k"].str();
    e.k = k == "shot" ? Ev::SHOT : k == "blast" ? Ev::BLAST : k == "impact" ? Ev::IMPACT : Ev::TRACE;
    e.who = q["who"].i(NOONE); e.item = q["item"].i(); e.a = q["a"].f(1);
    if (e.who < (int)scene.at.all.size()) { const One& o = scene.at.all[e.who]; e.item = o.item; e.at = o.p + vec3(0, 1.5f, 0) + lookDir(o.yaw, o.pitch) * 0.8f; e.dir = lookDir(o.yaw, o.pitch); }
    if (q["at"]) e.at = {q["at"][0].f(), q["at"][1].f(), q["at"][2].f()};
    if (q["to"]) e.to = {q["to"][0].f(), q["to"][1].f(), q["to"][2].f()};
    scene.then.push_back({q["t"].f(), e});
  }
  const Json& l = j["look"];
  scene.look.vignette = l["vignette"].f(0.2f); scene.look.contrast = l["contrast"].f(1.05f); scene.look.color = l["color"].f(1); scene.look.glow = l["glow"].f(0.08f); scene.look.grain = 0; scene.exposure = l["exposure"].f(0);
  stage.cut();
}
void App::script() {
  static int held[K_COUNT] = {}, heldX = -1, heldY = 0;
  if (heldX >= 0) window.mx = heldX, window.my = heldY;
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
    auto keyOf = [](const std::string& k) { if (k.size() == 2 && k[0] == 'f' && k[1] > '0' && k[1] <= '9') return VK_F1 + (k[1] - '1'); if (k == "lmb") return (int)K_MOUSE1; if (k == "rmb") return (int)K_MOUSE2; if (k == "space") return VK_SPACE; if (k == "shift") return VK_LSHIFT; if (k == "ctrl") return VK_LCONTROL; if (k == "tab") return VK_TAB; if (k == "esc") return VK_ESCAPE; if (k == "down") return (int)K_WHEELDOWN; if (k == "enter") return VK_RETURN; if (k == "f12") return VK_F12; if (k == "aup") return VK_UP; if (k == "adown") return VK_DOWN; if (k == "aleft") return VK_LEFT; if (k == "aright") return VK_RIGHT; if (k == "back") return VK_BACK; if (k == "tilde") return VK_OEM_3; return (int)toupper(k[0]); };
    if (c == "start") { Mode m = M_TDM; for (int k = 0; k < MODE_COUNT; k++) if (MODES[k].id == std::string(w[1])) m = (Mode)k; play.start(m, w[2], n > 3 ? atoi(w[3]) : 16, 0.5f); }   // (as a player does it: with its loading screen)
    if (c == "play") { Mode m = M_TDM; for (int k = 0; k < MODE_COUNT; k++) if (MODES[k].id == std::string(w[1])) m = (Mode)k; play.start(m, w[2], n > 3 ? atoi(w[3]) : 16, 0.5f); while (play.show == Play::LOADING) { play.enter(); play.frame(0.001f, false); Sleep(1); } }
    else if (c == "ok") play.deploy(atoi(w[1]));
    else if (c == "hold") { int k = keyOf(w[1]); held[k] = 1; window.down[k] = true; window.pressed.push_back((u16)k); }
    else if (c == "let") { int k = keyOf(w[1]); held[k] = 0; window.down[k] = false; }
    else if (c == "bare") bare = atoi(w[1]) != 0;                      // nothing but the picture
    else if (c == "type") { for (const char* q = w[1]; *q; q++) window.typed.push_back(*q == '_' ? ' ' : *q); }
    else if (c == "wheel") { const float n_ = (float)atof(w[1]); window.wheel += n_; window.pressed.push_back((u16)(n_ > 0 ? K_WHEELUP : K_WHEELDOWN)); }
    else if (c == "key") window.pressed.push_back((u16)keyOf(w[1])), tapped = true;
    else if (c == "turn") { window.dx += (float)atof(w[1]); window.dy += (float)atof(w[2]); }
    else if (c == "mouse") { heldX = atoi(w[1]); heldY = atoi(w[2]); }
    else if (c == "quality") { settings.quality = atoi(w[1]); settings.scale = n > 2 ? atoi(w[2]) : 100; settings.chosen = true; apply(); }
    else if (c == "click") { window.mx = atoi(w[1]); window.my = atoi(w[2]); window.pressed.push_back((u16)K_MOUSE1); }
    else if (c == "strip") { strip = w[1]; stripLeft = atoi(w[2]); stripEvery = std::max(1, n > 3 ? atoi(w[3]) : 3); stripAt = stripN = 0; look = true; }
    else if (c == "snap") { snap = shotsTo() + w[1] + ".ppm"; snapWait = 7; look = true; }
    else if (c == "tp" || c == "gun" || (c == "look" && play.show != Play::NONE) || c == "die" || c == "fall" || c == "doc" || c == "mech" || c == "man" || c == "foe" || c == "drain" || c == "with" || c == "front" || c == "tocar" || c == "theirs" || c == "goal" || c == "nade" || c == "hit" || c == "seen" || c == "pack" || c == "come" || c == "tail" || c == "ride" || c == "round" || c == "crafts" || c == "wreck" || c == "crewed" || c == "pal" || c == "bomb" || c == "strike" || c == "safe" || c == "own" || c == "skip" || c == "run" || c == "hot" || c == "who" || c == "cam" || c == "lens") play.dev(c, (float)atof(w[1]), (float)atof(w[2]), (float)atof(w[3]));
    else if (c == "ape") { apeTill = devT + (float)atof(w[1]); ape = Rng((u32)atoi(w[2]) + 1); apeHome = n > 3; }   // presses about at random for so long (seconds, which one)
    else if (c == "scene") pose(w[1]);
    else if (c == "rest") Sleep((DWORD)(atof(w[1]) * 1000));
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
    if (apeHome && play.show != Play::NONE && play.show != Play::LOADING && ape.f() < 0.02f) screens_.dev("leave", "", "");
    if (devT > said) { said = devT + 20; logf("ape %.0f: show %d page %d", devT, (int)play.show, lobby.where()); }
  }
  devKeys = tapped; tapped = false;
  for (int k = 0; k < K_COUNT; k++) if (held[k]) window.down[k] = devKeys = true;
  if (devDt > 0) { window.front = true; window.held = true; }
}
#endif

// A window on a map for whoever builds this: draws it from a place and writes what it sees to a file.
//   look.exe <pack> <map> <out prefix> <w> <h> x y z yaw pitch [x y z yaw pitch ...]
//   LOOK_ARMS="M4A1,parts,paint,what,secs[,aim]": our own hands (what: idle, fire, reload, blow, throw, hp)
//   LOOK_MEN="AK47,x,y,z,yaw,what,secs,speed;...": soldiers (what: stand, walk, run, low, lie, reload, dead...)
#include "../engine/render.h"
#include "../engine/models.h"
#include "../phys/phys.h"
#include "arms.h"
#include "bodies.h"
#include <cstdlib>
static Models& models_() { return ::models; }  // (main has a list of that name)
int main(int argc, char** argv) {
  if (argc < 11) return 1;
  Bytes file;
  if (!readFile(argv[1], file)) return 2;
  Pack pack;
  if (!pack.open(file.data())) return 3;
  int w = atoi(argv[4]), h = atoi(argv[5]);
  WNDCLASSA c{};
  c.lpfnWndProc = DefWindowProcA; c.hInstance = GetModuleHandleA(nullptr); c.lpszClassName = "look";
  RegisterClassA(&c);
  HWND wnd = CreateWindowA("look", "look", WS_POPUP | WS_VISIBLE, 0, 0, w, h, nullptr, nullptr, c.hInstance, nullptr);
  if (const char* e = getenv("LOOK_LOW")) if (atoi(e)) { renderer.q.rich = false; }
  if (!renderer.open(wnd, w, h, pack)) return 4;
  std::vector<Model> models;
  loadModels(pack.get("models.bin").reader(), models);
  static MapData m;
  std::string id = argv[2];
  if (!m.load(pack.get(id + ".map").reader())) { logf("no map"); return 5; }
  renderer.setMap(m, models, pack.get(id + ".sky"));
  static PhysWorld W;
  if (const char* e = getenv("LOOK_BOOM")) {  // x,y,z,radius,power,seconds after; ...
    W.build(m, models);
    std::string s = e;
    for (size_t p = 0; p < s.size();) {
      size_t q = s.find(';', p);
      if (q == std::string::npos) q = s.size();
      float v[6] = {0, 0, 0, 2, 1, 1};
      sscanf(s.substr(p, q - p).c_str(), "%f,%f,%f,%f,%f,%f", v, v + 1, v + 2, v + 3, v + 4, v + 5);
      W.blast({v[0], v[1], v[2]}, v[3], v[4], 1);
      for (int i = 0; i < v[5] * 60; i++) W.step(1 / 60.0f);
      p = q + 1;
    }
    for (int c = 0; c < (int)W.cellDirty.size(); c++) if (W.cellDirty[c]) { MeshOut l[3]; PieceMesher::cell(W, c, l); renderer.setCell(c, l); }
    for (auto& B : W.bodies) if (B.alive) {
      MeshOut l[3];
      PieceMesher::body(W, B, l);
      mat3 R = toMat3(B.q);
      float o[7];
      m.openAt(B.x, o);
      for (int i = 0; i < 3; i++) {
        u32 base = (u32)renderer.loose[i].v.size();
        for (auto& v : l[i].v) { v.pos = B.x + R * v.pos; vec3 n = R * vec3(v.n[0] / 127.0f, v.n[1] / 127.0f, v.n[2] / 127.0f); setNormal(v, n); v.light = packLight(vec3(o[0], o[1], o[2]) * std::max(0.05f, 1 + o[3] * n.x + o[4] * n.y + o[5] * n.z)); v.sun = (u8)(sat(o[6]) * 255); renderer.loose[i].v.push_back(v); }
        for (u32 x : l[i].i) renderer.loose[i].i.push_back(base + x);
      }
    }
  }
  armory.load(pack.get("arms.bin"), models_().banks[0]);
  bodies.load(pack.get("bodies.bin"), models_().banks[1]);
  bool moving = models_().open(pack);
  if (moving) models_().hook();
  auto split = [](std::string t, char c) { std::vector<std::string> o; size_t p = 0; while (p <= t.size()) { size_t q = t.find(c, p); if (q == std::string::npos) q = t.size(); o.push_back(t.substr(p, q - p)); p = q + 1; } return o; };
  static Arms arms;
  ArmsIn ai;
  std::vector<std::string> aw;
  if (const char* e = getenv("LOOK_ARMS")) {
    aw = split(e, ',');
    while (aw.size() < 6) aw.push_back("0");
    arms.set(armory.idOf(aw[0]), true);
    ai.parts = atoi(aw[1].c_str()); ai.paint = atoi(aw[2].c_str()); ai.aim = atoi(aw[5].c_str());
    for (int i = 0; i < 90; i++) arms.update(1 / 60.0f, ai);
    float secs = (float)atof(aw[4].c_str());
    if (aw[3] == "fire") arms.fire(false);
    if (aw[3] == "reload") arms.reload(2.3f, false, true, false);
    if (aw[3] == "reload0") arms.reload(2.3f, false, true, true);
    if (aw[3] == "shell") arms.reload(0.6f, true, true, false);
    if (aw[3] == "blow") arms.melee(false);
    if (aw[3] == "throw") arms.toss();
    if (aw[3] == "hp") arms.holdShot(0);
    if (aw[3] == "use") arms.holdShot(0), arms.useShot(0, 1.95f);
    if (aw[3] == "run") ai.sprint = true, ai.speed = 7;
    for (float t = 0; t < secs; t += 1 / 60.0f) arms.update(1 / 60.0f, ai);
  }
  static std::vector<Man> men;
  if (const char* e = getenv("LOOK_MEN")) for (auto& q : split(e, ';')) {
    auto f = split(q, ',');
    if (f.size() < 8) continue;
    Man b;
    BodyIn in;
    b.look = (int)men.size();
    in.item = armory.idOf(f[0]); in.pos = {(float)atof(f[1].c_str()), (float)atof(f[2].c_str()), (float)atof(f[3].c_str())}; in.yaw = (float)atof(f[4].c_str()) * PI / 180;
    float secs = (float)atof(f[6].c_str()), sp = (float)atof(f[7].c_str());
    vec3 fw = lookDir(in.yaw, 0);
    in.vel = fw * sp; in.sprint = f[5] == "run"; in.crouch = f[5] == "low"; in.prone = f[5] == "lie";
    for (int i = 0; i < 90; i++) b.step(1 / 60.0f, in);
    if (f[5] == "reload") b.reload(2.3f);
    if (f[5] == "blow") b.blow();
    if (f[5] == "fire") b.fire();
    if (f[5] == "dead") { b.die(-fw, 1.6f, false); in.dead = true; }
    for (float t = 0; t < secs; t += 1 / 60.0f) b.step(1 / 60.0f, in);
    men.push_back(b);
  }
  int k = 0;
  for (int a = 6; a + 4 < argc; a += 5, k++) {
    View v;
    v.cam.eye = {(float)atof(argv[a]), (float)atof(argv[a + 1]), (float)atof(argv[a + 2])};
    v.cam.rot = lookQuat((float)atof(argv[a + 3]) * PI / 180, (float)atof(argv[a + 4]) * PI / 180);
    v.cam.fov = 60 * PI / 180;
    int frames = getenv("LOOK_FRAMES") ? atoi(getenv("LOOK_FRAMES")) : 10;
    double t0 = now();
    for (int i = 0; i < frames; i++) {
      v.cut = i < 2; v.dt = i < 5 ? 1.0f : 0.1f; v.time = i * 0.016f;
      models_().begin();
      models_().time = v.time;
      for (auto& b : men) b.draw(v.cam.eye, 1);
      if (!aw.empty()) { LitAt l = models_().litAt(v.cam.eye); arms.draw(v.cam.eye, v.cam.rot, l, 0, vec3(1.0f)); }
      models_().put();
      renderer.world(v);
      renderer.finish(v);
      if (i == frames - 1) renderer.snap((std::string(argv[3]) + std::to_string(k) + ".ppm").c_str());
      gpu.timeEnd();
      gpu.present(0);
    }
    logf("view %d: %.2f s a frame, %d draws, %d triangles, exposure %.3f", k, (now() - t0) / frames, renderer.draws, renderer.tris, renderer.exposure);
  }
  return 0;
}

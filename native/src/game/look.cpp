// A window on a map for whoever builds this: draws it from a place and writes what it sees to a file.
//   look.exe <pack> <map> <out prefix> <w> <h> x y z yaw pitch [x y z yaw pitch ...]
#include "../engine/render.h"
#include "../phys/phys.h"
#include <cstdlib>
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

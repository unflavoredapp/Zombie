// A window on a map for whoever builds this: draws it from a place and writes what it sees to a file.
//   look.exe <pack> <map> <out prefix> <w> <h> x y z yaw pitch [x y z yaw pitch ...]
#include "../engine/render.h"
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

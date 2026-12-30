// Draws the world: what stands still, what moves, the sky, the light on it all, and the finished picture onto the screen.
#pragma once
#include "../world/map.h"
#include "../world/materials.h"
#include "gpu.h"
#include <array>
#include <functional>

struct Camera {
  vec3 eye;
  quat rot;
  float fov = 1.2f;  // top to foot
};
struct Flash { vec3 at; float reach; vec3 color; vec3 way{0, 0, 0}; float edge = 0; bool beam = false; };
struct Look { float glow = 0.06f, vignette = 0.34f, sharp = 0.5f, grain = 0.012f, hurt = 0, flash = 0, color = 1, black = 0; vec3 tint{1, 1, 1}; float contrast = 1.0f; };
struct Quality {
  int shadows = 2;      // 0 none that move with you, 1 plain, 2 fine
  bool ao = true;       // the dark of corners
  bool smooth = true;   // over time
  bool rich = true;     // worn corners and all
  bool sharpSurfaces = true;
  int scale = 100;      // of the screen's own size, in hundredths
  int aniso = 6;        // how well what lies at a slant is read
};
struct View {
  Camera cam;
  float time = 0, dt = 0.016f;
  std::vector<Flash> lights;
  Look look;
  bool cut = false;     // somewhere else than the last frame: nothing of it carries over
  float fixedExposure = 0;
};

// one square of the map as the card holds it
struct Cell {
  struct List { Buf pos, rest, index; u32 count = 0; bool wide = false; } list[3];
  Box3 box;
  bool on = false;
};

class Renderer {
 public:
  Quality q;
  bool open(HWND wnd, int w, int h, const Pack& assets);
  void close();
  void resize(int w, int h);
  void rescale(int hundredths);       // the world drawn smaller or larger than the screen, from the next frame on
  void setMap(const MapData& m, const std::vector<Model>& models, Blob sky, Blob rooms);
  // a square of the map drawn anew (its mesh is made elsewhere, on any thread)
  void setCell(int k, const MeshOut lists[3]) { putCell(k, makeCell(lists)); }
  static Cell makeCell(const MeshOut lists[3]);
  void putCell(int k, Cell c);
  int cellOf(vec3 p) const;
  // whatever is loose this frame (rubble in the air, cases): corners in the world, each with its light; three lists as a map's
  MeshOut loose[3];
  void world(const View& v);          // all of it, into the picture
  void finish(const View& v);         // ...and onto the screen: what is drawn after this lies over it (the game's own screens)
  void soften();                      // ...what is on the screen, blurred: what a panel lets through (after finish)
  void blank(vec3 c);                 // no world: one colour
  Tex& blurred() { return soft[0]; }
  vec3 skyColor() const { return env.skyUp; }
  int draws = 0, tris = 0;
  float exposure = 1;
  bool snap(const char* ppm);         // the screen as it is, into a file (for tests)

  // for the others that draw into the same picture (models.cpp, fx.cpp)
  struct FrameData {
    mat4 viewProj, steady, last, inv, view, sun[4];
    vec4 sunSplit, sunTexel;
    vec3 eye; float time;
    vec3 sunDir; float expose;
    vec3 sunCol; float dt;
    vec3 fogCol; float fogK;
    vec3 skyUp; float fogBase;
    vec2 screen, invScreen;
    vec2 nudge; float nearZ; float frameNo;
    vec3 right; float tanX;
    vec3 up; float tanY;
    vec3 fwd; float viewSun;
    vec4 lightAt[8], lightCol[8], lightWay[8];
    u32 lights; float wet, snowy, indoor;
  };
  CBuf<FrameData> frame;
  Frustum eyeSees;
  Tex color, depth, moved;  // the picture as it is drawn (before the screen)
  int rw = 0, rh = 0;       // its size
  MapData const* map = nullptr;
  Env env;
  std::function<void(int cascade, const Frustum&, const mat4&)> moreShadows;
  std::function<void()> ownShadow;             // ...the weapon in our own hands, onto itself (the fourth picture)
  std::function<void()> moreDepth, moreSolid, moreClear;  // what else is drawn among the solid things, and among what is seen through
  std::function<void()> effects;               // smoke, sparks, streaks: after all of that
  Tex& shadowMap() { return shadow; }

 private:
  struct Mats { vec4 tint[256], look[256], more[256]; };
  struct PostData { vec4 px, a, b, c, d; };
  // the rooms of a place with a roof (common.hlsli): the grid that says which is where, how far each goes, where it was looked at from
  static constexpr int ROOMS = 40;
  struct RoomData { vec4 from, step, lo[ROOMS], hi[ROOMS], eye[ROOMS]; };
  CBuf<RoomData> rooms;
  Tex roomCube, roomGrid;
  CBuf<Mats> mats;
  CBuf<mat4> cast;
  CBuf<PostData> post;
  std::vector<vec3> tints;
  std::vector<int> cutLayer;
  std::vector<Cell> cells;
  int nx = 0, nz = 0;
  float cellSize = 16, cellFrom = 0;
  Tex surfCol, surfWay, surfCut, lights, lightWays, skyPic, skyRaw, skyBox, noise, white, blackTex;
  Tex shadow, half, ao, aoSoft, hist[2], bloom[6], soft[2], tiny;
  ID3D11Texture2D* tinyRead[3] = {};
  int histAt = 0, tinyAt = 0;
  bool histOk = false, shadowsOld = true;
  float histExpose = 1, tinyExpose[3] = {1, 1, 1};
  mat4 lastSteady;
  int frameNo = 0, cutLeft = 6;
  ID3D11InputLayout *inWorld = nullptr, *inPos = nullptr, *inCut = nullptr;
  struct { Buf pos, rest, index; u32 count = 0, room = 0, roomI = 0; } looseBuf[3];
  void putLoose();
  void drawLoose(int list, int pass);
  void makeTargets();
  void makePictures();
  void loadSurfaces(Blob b, Blob more);
  void makeNoise();
  void makeSky(Blob b);
  void makeRooms(Blob b);
  void shadows(const View& v);
  void drawCells(int list, const Frustum& f, int pass, const std::vector<int>& order);
  std::vector<int> nearFirst(vec3 eye, const Frustum& f);
  void pass(const char* ps, Tex& to, int level, ID3D11ShaderResourceView* t0, int sw, int sh, ID3D11ShaderResourceView* t1 = nullptr);
  void expose(const View& v);
};
extern Renderer renderer;

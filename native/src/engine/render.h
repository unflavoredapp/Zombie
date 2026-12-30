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
// a storm over the place: what its sky does this moment (game/storm.h)
struct StormNow {
  bool on = false;
  vec3 sky{0, 0, 0};                  // what all of it gives, as a face that lies open to it sees it
  float flash = 0;                    // how much of that is lightning
  vec3 way{0, 1, 0}, bolt{0, 0, 0};   // towards where that is; what comes from there alone, on a face square to it
  float near = 0;                     // 0 beyond the hills .. 1 overhead
  float rain = 0;                     // how hard it rains (1: as hard as it can)
  vec2 wind{0, 0};                    // m the rain goes sideways for each it falls
  float house = 1;                    // how much of its own light the place has on
};
struct View {
  StormNow storm;
  Camera cam;
  float time = 0, dt = 0.016f;
  std::vector<Flash> lights;
  Look look;
  bool cut = false;     // somewhere else than the last frame: nothing of it carries over
  float fixedExposure = 0;
};

// one square of the map as the card holds it
struct Cell {
  struct List { Buf pos, rest, index; u32 count = 0, from[3] = {}, many[3] = {}; bool wide = false; } list[3];   // from, many: near by, far off, further off still
  Box3 box;
  bool on = false;
  u8 less = 0;                  // which of those it is just now
};

class Land;
class Renderer {
  friend class Land;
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
  struct Part_ { const char* what; int draws, tris; };
  std::vector<Part_> parts_;          // ...what of it was for what, up to each of these
  void mark(const char* what) { gpu.timeMark(what); parts_.push_back({what, draws, tris}); }
  float exposure = 1;
  bool snap(const char* ppm);         // the screen as it is, into a file (for tests)
  bool picture(const std::string& bmp, int every = 1, float* black = nullptr);
  // does this card draw what it should? Of the picture just drawn (between world and finish): how much of it something stands in; how much of that came out with no
  // light at all; how much is no number. Asked now, one waits for it; asked for later (tallyAsk), it is there a few frames on (tallyTold)
  struct Tally { float solid = 0, black = 0, odd = 0; };
  Tally tally();
  void tallyAsk();
  bool tallyTold(Tally& t);
  // (for a card that does not: each thing is measured as it is drawn, and not all of it beforehand; wet floors mirror nothing of the picture; the simpler light)
  struct Ways { bool ownDepth = false, noEcho = false, plainLight = false; } ways;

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
    u32 lights = 0; float house = 1, storm = 0, raining = 0;
    vec4 skyNow, rainFrom, rainTop, bolt;
    vec4 fit;                         // the light pictures' width by their height; 1: lamps can go out
    vec4 openFrom, openStep;          // the grid of points in the open: where it begins, 1 / its size
    vec4 echo;                        // 1: wet floors mirror the picture itself; 1 / what the last one was multiplied by
    vec4 tank, tankMore, floodFrom, floodMore{0, 0, 1, 1};   // the great tank and what has run out of it (game/reef.cpp)
    vec4 dimLo[2], dimHi[2], dimCol[2];   // where the place's own light is down for a while (game/show.cpp)
    vec4 gale, skySpot[4];            // the wind; where the searchlights meet the clouds (game/yard.cpp)
    vec4 country;                     // open country: half of it across, 1 / all of it; 1: this is some (engine/land.cpp)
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
  std::function<void()> reefSolid, reefWater, reefGlass;   // the great tank: what is in it, among the solid things; the water; the cracks in its glass
  std::function<void()> yardWater, yardShafts;            // fountains, with whatever else is seen through; beams of light in the air (game/yard.cpp)
  std::function<void()> effects;               // smoke, sparks, streaks: after all of that
  Tex& shadowMap() { return shadow; }
  Tex& noisePic() { return noise; }
  vec3 sunWay{0, 1, 0}, sunNow{0, 0, 0};       // what comes from one side now: the sun, or a bolt of lightning
  bool stormy = false;                         // this map has a storm over it
  // ---- where rounds have gone right through: one sees through there. In at a, out at b, how wide at either end; which way the face looks it went in by
  struct Hole { vec3 a; float ra; vec3 b; float rb; vec3 n; float z; vec3 col; float sun; vec3 light; float zero; };
  std::vector<Hole> holes;
  bool holesOld = false;
  // ---- lamps that go out: how much of each still shines (from the match). What that leaves of the light everywhere is worked out here
  void lampNow(int lamp, float on);
  float lampLeft(vec3 p) const;                // how much of its light a place in the open still has
  float roomLeft(int room) const { return room >= 0 && room < ROOMS ? rooms.v.eye[room].w : 1; }
  Tex flood;                                   // how deep water stands on the floor (whoever moves it fills it: game/reef.cpp)
  vec4 rainFrom, rainTop;                      // (as the shaders have them: common.hlsli)

 private:
  struct Mats { vec4 tint[256], look[256], more[256]; };
  struct PostData { vec4 px, a, b, c, d; };
  // the rooms of a place with a roof (common.hlsli): the grid that says which is where, how far each goes, where it was looked at from
  static constexpr int ROOMS = 40;
  struct RoomData { vec4 from, step, lo[ROOMS], hi[ROOMS], eye[ROOMS]; };
  CBuf<RoomData> rooms;
  Tex roomCube, roomGrid, roomFlash;
  CBuf<Mats> mats;
  CBuf<mat4> cast;
  CBuf<PostData> post;
  std::vector<vec3> tints;
  std::vector<int> cutLayer;
  std::vector<Cell> cells;
  int nx = 0, nz = 0;
  float cellSize = 16, cellFrom = 0;
  Tex surfCol, surfWay, surfCut, lights, lightWays, skyPic, skyRaw, skyBox, noise, white, blackTex;
  Tex shadow, half, ao, aoSoft, hist[2], bloom[6], soft[2], tiny, count;
  ID3D11Texture2D* countRead = nullptr;
  bool counting = false;
  ID3D11Texture2D* tinyRead[3] = {};
  int histAt = 0, tinyAt = 0;
  bool histOk = false, shadowsOld = true;
  float keptTexel[3] = {0.01f, 0.03f, 0.1f};
  float histExpose = 1, tinyExpose[3] = {1, 1, 1};
  mat4 lastSteady;
  int frameNo = 0, cutLeft = 6;
  // ---- the rain: what it falls on, seen from above; how wet it has made what lies open; the lamps it is seen by
  struct RainData { vec4 box, size, lampAt[12], lampTint; };
  CBuf<RainData> rain;
  Tex rainMap, rainFirst, wet[2], behind;
  std::vector<vec4> outside;
  bool rainOld = false, rainNew = true;
  float rainWait = 0, wetWait = 0;
  int wetAt = 0;
  void makeRain(const MapData& m);
  // (which lamps give the light at each dot, how much of it each; what is left of it, a dot each; the same for the open, a point each)
  std::vector<float> lampOn, openLeft;
  Tex shareWho, shareMuch, levels, left, leftOpen;
  std::vector<std::vector<u16>> lampTiles;   // the squares of the light picture, 64 dots wide, a lamp has a hand in
  std::vector<u8> tileOld;
  std::vector<std::vector<u32>> roomPoints;
  bool lampsOld = false;
  int tilesX = 0;
  void makeLamps(const MapData& m);
  Buf holeList;
  Tex holeHash;
  std::vector<u8> holed;                     // squares there is one in
  void holesWork();
  void drawHoles();
  void lampsWork();
  void rainFalls(const View& v);
  void drawRain(const View& v);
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
  void drawCells(int list, const Frustum& f, int pass, const std::vector<int>& order, int less = 0);   // less: no more of them than that (0 near by .. 2)
  std::vector<int> nearFirst(vec3 eye, const Frustum& f);
  void pass(const char* ps, Tex& to, int level, ID3D11ShaderResourceView* t0, int sw, int sh, ID3D11ShaderResourceView* t1 = nullptr);
  void expose(const View& v);
};
extern Renderer renderer;

// The graphics card, by way of Direct3D 11: pictures, buffers, shaders, and the few ways of drawing the game needs.
#pragma once
#include "../base/files.h"
#include "../base/log.h"
#include "../base/pack.h"
#include "../base/vec.h"
#ifndef NOMINMAX
#define NOMINMAX
#endif
#include <d3d11_1.h>
#include <dxgi1_5.h>
#undef near
#undef far
#undef FAR
#undef NEAR
#define FAR
#define NEAR
#include <string>
#include <unordered_map>

template <class T> inline void drop(T*& p) { if (p) { p->Release(); p = nullptr; } }

struct Tex {
  ID3D11Resource* res = nullptr;
  ID3D11ShaderResourceView* srv = nullptr;
  std::vector<ID3D11RenderTargetView*> rtv;   // one a layer (and mip)
  std::vector<ID3D11DepthStencilView*> dsv;
  int w = 0, h = 0, layers = 1, mips = 1;
  DXGI_FORMAT fmt = DXGI_FORMAT_UNKNOWN;
  void free() { for (auto& r : rtv) drop(r); for (auto& d : dsv) drop(d); rtv.clear(); dsv.clear(); drop(srv); drop(res); w = h = 0; }
  explicit operator bool() const { return res != nullptr; }
};
struct Buf {
  ID3D11Buffer* b = nullptr;
  ID3D11ShaderResourceView* srv = nullptr;
  u32 bytes = 0, stride = 0;
  void free() { drop(srv); drop(b); bytes = 0; }
};
enum TexUse { TU_SHOW = 0, TU_TARGET = 1, TU_DEPTH = 2, TU_CUBE = 4, TU_CHANGE = 8, TU_LIST = 16 /* one of a list to the shader, though it is alone */ };

class Gpu {
 public:
  ID3D11Device* dev = nullptr;
  ID3D11DeviceContext* ctx = nullptr;
  IDXGISwapChain1* swap = nullptr;
  Tex back;
  int width = 0, height = 0;
  bool tearing = false, flip = false;
  std::string card;
  u32 cardMemory = 0;  // MB of its own
  bool lost = false;

  bool open(HWND wnd, int w, int h);
  void close();
  void resize(int w, int h);
  void present(int everyNth);  // 0: at once
  bool shaders(Blob b);

  Tex texture(int w, int h, DXGI_FORMAT f, int use, int layers = 1, int mips = 1, const D3D11_SUBRESOURCE_DATA* data = nullptr, int samples = 1);
  Buf buffer(const void* data, u32 bytes, u32 bind, u32 stride = 0, bool changes = false);
  void* map(Buf& b);
  void unmap(Buf& b);
  void fill(Buf& b, const void* p, u32 n);

  ID3D11VertexShader* vs(const char* name, std::string_view* code = nullptr);
  ID3D11PixelShader* ps(const char* name);
  ID3D11InputLayout* layout(const char* vsName, const D3D11_INPUT_ELEMENT_DESC* d, int n);

  enum Blend { SOLID, ALPHA, PREMUL, ADD, NOCOLOR, BLEND_COUNT };
  enum Depth { D_WRITE, D_TEST, D_EQUAL, D_OFF, D_SHADOW, DEPTH_COUNT };
  enum Raster { R_BACK, R_BOTH, R_SHADOW, R_SHADOWBOTH, R_DECAL, R_CLIP, R_AGAIN, R_AGAINBOTH, RASTER_COUNT };   // (AGAIN: what has been measured already, a hair nearer)
  void state(Blend b, Depth d, Raster r);
  void targets(ID3D11RenderTargetView* a, ID3D11DepthStencilView* d, int w, int h, ID3D11RenderTargetView* b = nullptr);
  void vsTex(int slot, ID3D11ShaderResourceView* s) { ctx->VSSetShaderResources(slot, 1, &s); }
  void psTex(int slot, ID3D11ShaderResourceView* s) { ctx->PSSetShaderResources(slot, 1, &s); }
  void clearTex(int from, int n) { ID3D11ShaderResourceView* z[16] = {}; ctx->PSSetShaderResources(from, n, z); }
  void cb(int slot, const Buf& b) { ctx->VSSetConstantBuffers(slot, 1, &b.b); ctx->PSSetConstantBuffers(slot, 1, &b.b); }
  void use(ID3D11VertexShader* v, ID3D11PixelShader* p, ID3D11InputLayout* l);
  void triangle() { ctx->Draw(3, 0); }
  void bindSamplers();
  void aniso(int n);

  // what the card spends on each pass, a few frames late
  void timeStart();
  void timeMark(const char* what);
  void timeEnd();
  struct Spent { const char* what; float ms; };
  std::vector<Spent> spent;
  float spentAll = 0;

  bool grab(Tex& t, std::vector<u8>& rgb);  // the picture itself, for a screenshot

 private:
  std::unordered_map<std::string, std::string_view> code;
  std::unordered_map<std::string, ID3D11VertexShader*> vss;
  std::unordered_map<std::string, ID3D11PixelShader*> pss;
  ID3D11BlendState* blends[BLEND_COUNT] = {};
  ID3D11DepthStencilState* depths[DEPTH_COUNT] = {};
  ID3D11RasterizerState* rasters[RASTER_COUNT] = {};
  ID3D11SamplerState* samplers[5] = {};
  int curB = -1, curD = -1, curR = -1;
  struct Watch { ID3D11Query* span = nullptr; std::vector<ID3D11Query*> at; std::vector<const char*> what; int n = 0; bool live = false; } watch[4];
  int watchAt = 0;
  void makeBack();
  void makeStates();
};
extern Gpu gpu;

// numbers for a shader that change every time they are used
template <class T> struct CBuf {
  Buf b;
  T v{};
  void make() { static_assert(sizeof(T) % 16 == 0); b = gpu.buffer(nullptr, sizeof(T), D3D11_BIND_CONSTANT_BUFFER, 0, true); }
  void put(int slot) { gpu.fill(b, &v, sizeof(T)); gpu.cb(slot, b); }
};

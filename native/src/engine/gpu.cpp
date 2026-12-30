#include "gpu.h"

Gpu gpu;

#define TRY(x, what) do { HRESULT hr_ = (x); if (FAILED(hr_)) { logf("gpu: %s failed (%08lx)", what, (unsigned long)hr_); } } while (0)

bool Gpu::open(HWND wnd, int w, int h) {
  HMODULE d3d = LoadLibraryA("d3d11.dll"), dx = LoadLibraryA("dxgi.dll");
  if (!d3d || !dx) { logf("gpu: no Direct3D 11 here"); return false; }
  auto create = (PFN_D3D11_CREATE_DEVICE)(void*)GetProcAddress(d3d, "D3D11CreateDevice");
  typedef HRESULT(WINAPI * MakeFactory)(REFIID, void**);
  auto makeFactory = (MakeFactory)(void*)GetProcAddress(dx, "CreateDXGIFactory1");
  if (!create || !makeFactory) return false;
  IDXGIFactory2* fac = nullptr;
  makeFactory(__uuidof(IDXGIFactory2), (void**)&fac);
  if (!fac) return false;
  // the strongest card there is: the one with the most memory of its own (a laptop's built-in one has next to none)
  IDXGIAdapter1 *best = nullptr, *a = nullptr;
  SIZE_T most = 0;
  for (UINT i = 0; fac->EnumAdapters1(i, &a) != DXGI_ERROR_NOT_FOUND; i++) {
    DXGI_ADAPTER_DESC1 d{};
    a->GetDesc1(&d);
    char name[160];
    WideCharToMultiByte(CP_UTF8, 0, d.Description, -1, name, sizeof name, nullptr, nullptr);
    logf("gpu: %s, %u MB of its own, %u MB shared%s", name, (unsigned)(d.DedicatedVideoMemory >> 20), (unsigned)(d.SharedSystemMemory >> 20), d.Flags & DXGI_ADAPTER_FLAG_SOFTWARE ? " (software)" : "");
    if (!(d.Flags & DXGI_ADAPTER_FLAG_SOFTWARE) && (!best || d.DedicatedVideoMemory > most)) { drop(best); best = a; most = d.DedicatedVideoMemory; card = name; cardMemory = (u32)(d.DedicatedVideoMemory >> 20); }
    else a->Release();
  }
  D3D_FEATURE_LEVEL want[] = {D3D_FEATURE_LEVEL_11_1, D3D_FEATURE_LEVEL_11_0}, got{};
  HRESULT r = create(best, best ? D3D_DRIVER_TYPE_UNKNOWN : D3D_DRIVER_TYPE_HARDWARE, nullptr, 0, want, 2, D3D11_SDK_VERSION, &dev, &got, &ctx);
  if (r == E_INVALIDARG) r = create(best, best ? D3D_DRIVER_TYPE_UNKNOWN : D3D_DRIVER_TYPE_HARDWARE, nullptr, 0, want + 1, 1, D3D11_SDK_VERSION, &dev, &got, &ctx);
  if (FAILED(r)) r = create(nullptr, D3D_DRIVER_TYPE_HARDWARE, nullptr, 0, want + 1, 1, D3D11_SDK_VERSION, &dev, &got, &ctx);
  if (FAILED(r)) { r = create(nullptr, D3D_DRIVER_TYPE_WARP, nullptr, 0, want + 1, 1, D3D11_SDK_VERSION, &dev, &got, &ctx); card = "Windows software rendering"; }
  if (FAILED(r)) { logf("gpu: no card that can draw this (%08lx)", (unsigned long)r); drop(best); drop(fac); return false; }
  logf("gpu: drawing with %s, level %x", card.c_str(), (unsigned)got);
  // (the factory the device came from)
  IDXGIDevice1* dd = nullptr;
  if (SUCCEEDED(dev->QueryInterface(__uuidof(IDXGIDevice1), (void**)&dd))) {
    dd->SetMaximumFrameLatency(1);
    IDXGIAdapter* ad = nullptr;
    if (SUCCEEDED(dd->GetAdapter(&ad))) { IDXGIFactory2* f2 = nullptr; if (SUCCEEDED(ad->GetParent(__uuidof(IDXGIFactory2), (void**)&f2))) { drop(fac); fac = f2; } ad->Release(); }
    dd->Release();
  }
  IDXGIFactory5* f5 = nullptr;
  if (SUCCEEDED(fac->QueryInterface(__uuidof(IDXGIFactory5), (void**)&f5))) { BOOL t = FALSE; if (SUCCEEDED(f5->CheckFeatureSupport(DXGI_FEATURE_PRESENT_ALLOW_TEARING, &t, sizeof t))) tearing = t; f5->Release(); }
  DXGI_SWAP_CHAIN_DESC1 s{};
  s.Width = w; s.Height = h; s.Format = DXGI_FORMAT_R8G8B8A8_UNORM; s.SampleDesc.Count = 1; s.BufferUsage = DXGI_USAGE_RENDER_TARGET_OUTPUT | DXGI_USAGE_SHADER_INPUT;
  s.BufferCount = 2; s.Scaling = DXGI_SCALING_STRETCH; s.SwapEffect = DXGI_SWAP_EFFECT_FLIP_DISCARD; s.Flags = tearing ? DXGI_SWAP_CHAIN_FLAG_ALLOW_TEARING : 0;
  flip = true;
  r = fac->CreateSwapChainForHwnd(dev, wnd, &s, nullptr, nullptr, &swap);
  if (FAILED(r)) { s.SwapEffect = DXGI_SWAP_EFFECT_DISCARD; s.BufferCount = 1; s.Flags = 0; flip = tearing = false; r = fac->CreateSwapChainForHwnd(dev, wnd, &s, nullptr, nullptr, &swap); }
  if (FAILED(r)) { logf("gpu: no place on the screen to draw (%08lx)", (unsigned long)r); drop(best); drop(fac); return false; }
  fac->MakeWindowAssociation(wnd, DXGI_MWA_NO_ALT_ENTER | DXGI_MWA_NO_WINDOW_CHANGES);
  drop(best); drop(fac);
  width = w; height = h;
  makeBack();
  makeStates();
  return true;
}
void Gpu::makeBack() {
  ID3D11Texture2D* t = nullptr;
  if (FAILED(swap->GetBuffer(0, __uuidof(ID3D11Texture2D), (void**)&t))) return;
  back.res = t; back.w = width; back.h = height; back.fmt = DXGI_FORMAT_R8G8B8A8_UNORM;
  ID3D11RenderTargetView* v = nullptr;
  TRY(dev->CreateRenderTargetView(t, nullptr, &v), "the screen's view");
  back.rtv.push_back(v);
  if (FAILED(dev->CreateShaderResourceView(t, nullptr, &back.srv))) back.srv = nullptr;  // (it is read back for what lies blurred behind a panel)
}
void Gpu::resize(int w, int h) {
  if (!swap || w < 8 || h < 8 || (w == width && h == height)) return;
  ctx->OMSetRenderTargets(0, nullptr, nullptr);
  back.free();
  ctx->Flush();
  TRY(swap->ResizeBuffers(0, w, h, DXGI_FORMAT_UNKNOWN, tearing ? DXGI_SWAP_CHAIN_FLAG_ALLOW_TEARING : 0), "resizing");
  width = w; height = h;
  makeBack();
}
void Gpu::present(int nth) {
  HRESULT r = swap->Present(nth, nth == 0 && tearing ? DXGI_PRESENT_ALLOW_TEARING : 0);
  if (r == DXGI_ERROR_DEVICE_REMOVED || r == DXGI_ERROR_DEVICE_RESET) { if (!lost) logf("gpu: the card was lost (%08lx)", (unsigned long)dev->GetDeviceRemovedReason()); lost = true; }
  curB = curD = curR = -1;
}
void Gpu::close() {
  if (ctx) ctx->ClearState();
  back.free();
  for (auto& [k, v] : vss) drop(v);
  for (auto& [k, p] : pss) drop(p);
  drop(swap); drop(ctx); drop(dev);
}
bool Gpu::shaders(Blob b) {
  Reader r = b.reader();
  if (r.get<u32>() != 0x4853474f) return false;
  u32 n = r.get<u32>();
  for (u32 i = 0; i < n; i++) { std::string s = r.str(); u32 k = r.get<u32>(); const u8* p = r.take(k); if (p) code[s] = std::string_view((const char*)p, k); }
  return !r.bad;
}
ID3D11VertexShader* Gpu::vs(const char* name, std::string_view* out) {
  auto c = code.find(name);
  if (c == code.end()) { logf("gpu: no shader %s", name); return nullptr; }
  if (out) *out = c->second;
  auto& v = vss[name];
  if (!v) TRY(dev->CreateVertexShader(c->second.data(), c->second.size(), nullptr, &v), name);
  return v;
}
ID3D11PixelShader* Gpu::ps(const char* name) {
  auto c = code.find(name);
  if (c == code.end()) { logf("gpu: no shader %s", name); return nullptr; }
  auto& p = pss[name];
  if (!p) TRY(dev->CreatePixelShader(c->second.data(), c->second.size(), nullptr, &p), name);
  return p;
}
ID3D11InputLayout* Gpu::layout(const char* vsName, const D3D11_INPUT_ELEMENT_DESC* d, int n) {
  std::string_view c;
  vs(vsName, &c);
  ID3D11InputLayout* l = nullptr;
  if (!c.empty()) TRY(dev->CreateInputLayout(d, n, c.data(), c.size(), &l), vsName);
  return l;
}
void Gpu::use(ID3D11VertexShader* v, ID3D11PixelShader* p, ID3D11InputLayout* l) { ctx->IASetInputLayout(l); ctx->VSSetShader(v, nullptr, 0); ctx->PSSetShader(p, nullptr, 0); }

Tex Gpu::texture(int w, int h, DXGI_FORMAT f, int use, int layers, int mips, const D3D11_SUBRESOURCE_DATA* data, int samples) {
  Tex t;
  t.w = w; t.h = h; t.layers = layers; t.mips = mips; t.fmt = f;
  D3D11_TEXTURE2D_DESC d{};
  d.Width = w; d.Height = h; d.MipLevels = mips; d.ArraySize = layers; d.SampleDesc.Count = samples;
  DXGI_FORMAT view = f, depth = f;
  d.Format = f;
  if (use & TU_DEPTH) {
    if (f == DXGI_FORMAT_D32_FLOAT) { d.Format = DXGI_FORMAT_R32_TYPELESS; view = DXGI_FORMAT_R32_FLOAT; }
    if (f == DXGI_FORMAT_D16_UNORM) { d.Format = DXGI_FORMAT_R16_TYPELESS; view = DXGI_FORMAT_R16_UNORM; }
  }
  d.BindFlags = D3D11_BIND_SHADER_RESOURCE | (use & TU_TARGET ? D3D11_BIND_RENDER_TARGET : 0) | (use & TU_DEPTH ? D3D11_BIND_DEPTH_STENCIL : 0);
  d.Usage = data && !(use & (TU_TARGET | TU_CHANGE)) ? D3D11_USAGE_IMMUTABLE : D3D11_USAGE_DEFAULT;
  if (use & TU_CUBE) d.MiscFlags = D3D11_RESOURCE_MISC_TEXTURECUBE;
  ID3D11Texture2D* q = nullptr;
  HRESULT r = dev->CreateTexture2D(&d, data, &q);
  if (FAILED(r)) { logf("gpu: a picture of %d x %d x %d (%d) failed (%08lx)", w, h, layers, (int)f, (unsigned long)r); return t; }
  t.res = q;
  D3D11_SHADER_RESOURCE_VIEW_DESC v{};
  v.Format = view;
  if (use & TU_CUBE && layers > 6) { v.ViewDimension = D3D11_SRV_DIMENSION_TEXTURECUBEARRAY; v.TextureCubeArray.MipLevels = mips; v.TextureCubeArray.NumCubes = layers / 6; }
  else if (use & TU_CUBE) { v.ViewDimension = D3D11_SRV_DIMENSION_TEXTURECUBE; v.TextureCube.MipLevels = mips; }
  else if (layers > 1 || use & TU_LIST) { v.ViewDimension = D3D11_SRV_DIMENSION_TEXTURE2DARRAY; v.Texture2DArray.MipLevels = mips; v.Texture2DArray.ArraySize = layers; }
  else { v.ViewDimension = D3D11_SRV_DIMENSION_TEXTURE2D; v.Texture2D.MipLevels = mips; }
  TRY(dev->CreateShaderResourceView(q, &v, &t.srv), "a picture's view");
  if (use & TU_TARGET) for (int m = 0; m < mips; m++) for (int k = 0; k < layers; k++) {
    D3D11_RENDER_TARGET_VIEW_DESC rd{};
    rd.Format = f;
    if (layers > 1) { rd.ViewDimension = D3D11_RTV_DIMENSION_TEXTURE2DARRAY; rd.Texture2DArray.MipSlice = m; rd.Texture2DArray.FirstArraySlice = k; rd.Texture2DArray.ArraySize = 1; }
    else { rd.ViewDimension = D3D11_RTV_DIMENSION_TEXTURE2D; rd.Texture2D.MipSlice = m; }
    ID3D11RenderTargetView* x = nullptr;
    TRY(dev->CreateRenderTargetView(q, &rd, &x), "a target");
    t.rtv.push_back(x);
  }
  if (use & TU_DEPTH) for (int k = 0; k < layers; k++) {
    D3D11_DEPTH_STENCIL_VIEW_DESC dd{};
    dd.Format = depth;
    if (layers > 1) { dd.ViewDimension = D3D11_DSV_DIMENSION_TEXTURE2DARRAY; dd.Texture2DArray.FirstArraySlice = k; dd.Texture2DArray.ArraySize = 1; }
    else dd.ViewDimension = D3D11_DSV_DIMENSION_TEXTURE2D;
    ID3D11DepthStencilView* x = nullptr;
    TRY(dev->CreateDepthStencilView(q, &dd, &x), "a depth target");
    t.dsv.push_back(x);
  }
  return t;
}
Buf Gpu::buffer(const void* data, u32 bytes, u32 bind, u32 stride, bool changes) {
  Buf o;
  if (!bytes) return o;
  D3D11_BUFFER_DESC d{};
  d.ByteWidth = bind == D3D11_BIND_CONSTANT_BUFFER ? (bytes + 15) & ~15u : bytes;
  d.BindFlags = bind;
  d.Usage = changes ? D3D11_USAGE_DYNAMIC : data ? D3D11_USAGE_IMMUTABLE : D3D11_USAGE_DEFAULT;
  d.CPUAccessFlags = changes ? D3D11_CPU_ACCESS_WRITE : 0;
  if (bind == D3D11_BIND_SHADER_RESOURCE) { d.MiscFlags = D3D11_RESOURCE_MISC_BUFFER_STRUCTURED; d.StructureByteStride = stride; }
  D3D11_SUBRESOURCE_DATA s{};
  s.pSysMem = data;
  HRESULT r = dev->CreateBuffer(&d, data ? &s : nullptr, &o.b);
  if (FAILED(r)) { logf("gpu: a buffer of %u bytes failed (%08lx)", bytes, (unsigned long)r); return o; }
  o.bytes = bytes; o.stride = stride;
  if (bind == D3D11_BIND_SHADER_RESOURCE) TRY(dev->CreateShaderResourceView(o.b, nullptr, &o.srv), "a buffer's view");
  return o;
}
void* Gpu::map(Buf& b) {
  D3D11_MAPPED_SUBRESOURCE m{};
  if (!b.b || FAILED(ctx->Map(b.b, 0, D3D11_MAP_WRITE_DISCARD, 0, &m))) return nullptr;
  return m.pData;
}
void Gpu::unmap(Buf& b) { ctx->Unmap(b.b, 0); }
void Gpu::fill(Buf& b, const void* p, u32 n) {
  if (void* q = map(b)) { std::memcpy(q, p, std::min(n, b.bytes)); unmap(b); }
}

void Gpu::makeStates() {
  auto blend = [&](Blend k, bool on, D3D11_BLEND s, D3D11_BLEND d, D3D11_BLEND sa, D3D11_BLEND da, u8 mask) {
    D3D11_BLEND_DESC b{};
    auto& t = b.RenderTarget[0];
    t.BlendEnable = on; t.SrcBlend = s; t.DestBlend = d; t.BlendOp = D3D11_BLEND_OP_ADD; t.SrcBlendAlpha = sa; t.DestBlendAlpha = da; t.BlendOpAlpha = D3D11_BLEND_OP_ADD; t.RenderTargetWriteMask = mask;
    TRY(dev->CreateBlendState(&b, &blends[k]), "a blend");
  };
  blend(SOLID, false, D3D11_BLEND_ONE, D3D11_BLEND_ZERO, D3D11_BLEND_ONE, D3D11_BLEND_ZERO, 15);
  blend(ALPHA, true, D3D11_BLEND_SRC_ALPHA, D3D11_BLEND_INV_SRC_ALPHA, D3D11_BLEND_ONE, D3D11_BLEND_INV_SRC_ALPHA, 15);
  blend(PREMUL, true, D3D11_BLEND_ONE, D3D11_BLEND_INV_SRC_ALPHA, D3D11_BLEND_ONE, D3D11_BLEND_INV_SRC_ALPHA, 15);
  blend(ADD, true, D3D11_BLEND_ONE, D3D11_BLEND_ONE, D3D11_BLEND_ONE, D3D11_BLEND_ONE, 15);
  blend(NOCOLOR, false, D3D11_BLEND_ONE, D3D11_BLEND_ZERO, D3D11_BLEND_ONE, D3D11_BLEND_ZERO, 0);
  auto depth = [&](Depth k, bool on, bool write, D3D11_COMPARISON_FUNC f) {
    D3D11_DEPTH_STENCIL_DESC d{};
    d.DepthEnable = on; d.DepthWriteMask = write ? D3D11_DEPTH_WRITE_MASK_ALL : D3D11_DEPTH_WRITE_MASK_ZERO; d.DepthFunc = f;
    TRY(dev->CreateDepthStencilState(&d, &depths[k]), "a depth test");
  };
  depth(D_WRITE, true, true, D3D11_COMPARISON_GREATER_EQUAL);
  depth(D_TEST, true, false, D3D11_COMPARISON_GREATER_EQUAL);
  depth(D_EQUAL, true, false, D3D11_COMPARISON_EQUAL);
  depth(D_OFF, false, false, D3D11_COMPARISON_ALWAYS);
  depth(D_SHADOW, true, true, D3D11_COMPARISON_LESS);
  auto raster = [&](Raster k, D3D11_CULL_MODE c, int bias, float slope, bool clip, bool scissor) {
    D3D11_RASTERIZER_DESC d{};
    d.FillMode = D3D11_FILL_SOLID; d.CullMode = c; d.FrontCounterClockwise = TRUE; d.DepthBias = bias; d.SlopeScaledDepthBias = slope; d.DepthClipEnable = clip; d.ScissorEnable = scissor;
    TRY(dev->CreateRasterizerState(&d, &rasters[k]), "a raster state");
  };
  raster(R_BACK, D3D11_CULL_BACK, 0, 0, true, false);
  raster(R_BOTH, D3D11_CULL_NONE, 0, 0, true, false);
  raster(R_SHADOW, D3D11_CULL_BACK, 2, 1.6f, false, false);
  raster(R_SHADOWBOTH, D3D11_CULL_NONE, 3, 2.2f, false, false);
  raster(R_DECAL, D3D11_CULL_NONE, 200, 1.5f, true, false);
  raster(R_CLIP, D3D11_CULL_NONE, 0, 0, true, true);
  // (a few of the smallest steps there are, by how near the triangle comes: a card that works a corner out a bit differently the second time would leave black what it
  // then takes to lie behind itself)
  raster(R_AGAIN, D3D11_CULL_BACK, 4, 0.02f, true, false);
  raster(R_AGAINBOTH, D3D11_CULL_NONE, 4, 0.02f, true, false);
  auto sampler = [&](int k, D3D11_FILTER f, D3D11_TEXTURE_ADDRESS_MODE a, int aniso, D3D11_COMPARISON_FUNC c) {
    D3D11_SAMPLER_DESC d{};
    d.Filter = f; d.AddressU = d.AddressV = d.AddressW = a; d.MaxAnisotropy = aniso; d.ComparisonFunc = c; d.MaxLOD = D3D11_FLOAT32_MAX;
    for (float& b : d.BorderColor) b = 1;
    TRY(dev->CreateSamplerState(&d, &samplers[k]), "a sampler");
  };
  sampler(0, D3D11_FILTER_ANISOTROPIC, D3D11_TEXTURE_ADDRESS_WRAP, 6, D3D11_COMPARISON_NEVER);
  sampler(1, D3D11_FILTER_MIN_MAG_MIP_LINEAR, D3D11_TEXTURE_ADDRESS_CLAMP, 1, D3D11_COMPARISON_NEVER);
  sampler(2, D3D11_FILTER_MIN_MAG_MIP_POINT, D3D11_TEXTURE_ADDRESS_CLAMP, 1, D3D11_COMPARISON_NEVER);
  sampler(3, D3D11_FILTER_COMPARISON_MIN_MAG_LINEAR_MIP_POINT, D3D11_TEXTURE_ADDRESS_BORDER, 1, D3D11_COMPARISON_LESS_EQUAL);
  sampler(4, D3D11_FILTER_MIN_MAG_MIP_LINEAR, D3D11_TEXTURE_ADDRESS_WRAP, 1, D3D11_COMPARISON_NEVER);
}
void Gpu::aniso(int n) {
  D3D11_SAMPLER_DESC d{};
  d.Filter = D3D11_FILTER_ANISOTROPIC; d.AddressU = d.AddressV = d.AddressW = D3D11_TEXTURE_ADDRESS_WRAP; d.MaxAnisotropy = (UINT)clampv(n, 1, 16); d.ComparisonFunc = D3D11_COMPARISON_NEVER; d.MaxLOD = D3D11_FLOAT32_MAX;
  ID3D11SamplerState* s = nullptr;
  if (SUCCEEDED(dev->CreateSamplerState(&d, &s))) { drop(samplers[0]); samplers[0] = s; }
}
void Gpu::bindSamplers() { ctx->PSSetSamplers(0, 5, samplers); ctx->VSSetSamplers(0, 5, samplers); }
void Gpu::state(Blend b, Depth d, Raster r) {
  static const float z[4] = {0, 0, 0, 0};
  if (b != curB) { ctx->OMSetBlendState(blends[b], z, ~0u); curB = b; }
  if (d != curD) { ctx->OMSetDepthStencilState(depths[d], 0); curD = d; }
  if (r != curR) { ctx->RSSetState(rasters[r]); curR = r; }
}
void Gpu::targets(ID3D11RenderTargetView* a, ID3D11DepthStencilView* d, int w, int h, ID3D11RenderTargetView* b) {
  ID3D11RenderTargetView* v[2] = {a, b};
  ctx->OMSetRenderTargets(b ? 2 : a ? 1 : 0, v, d);
  D3D11_VIEWPORT p{0, 0, (float)w, (float)h, 0, 1};
  ctx->RSSetViewports(1, &p);
}

void Gpu::timeStart() {
  Watch& w = watch[watchAt];
  if (!w.span) { D3D11_QUERY_DESC d{D3D11_QUERY_TIMESTAMP_DISJOINT, 0}; dev->CreateQuery(&d, &w.span); }
  if (w.live && w.span) {
    D3D11_QUERY_DATA_TIMESTAMP_DISJOINT j{};
    if (ctx->GetData(w.span, &j, sizeof j, D3D11_ASYNC_GETDATA_DONOTFLUSH) == S_OK && !j.Disjoint) {
      std::vector<u64> t(w.n);
      bool all = true;
      for (int i = 0; i < w.n; i++) all &= ctx->GetData(w.at[i], &t[i], 8, D3D11_ASYNC_GETDATA_DONOTFLUSH) == S_OK;
      if (all && w.n > 1) {
        spent.clear();
        for (int i = 1; i < w.n; i++) spent.push_back({w.what[i], (float)((double)(t[i] - t[i - 1]) / j.Frequency * 1000)});
        spentAll = (float)((double)(t[w.n - 1] - t[0]) / j.Frequency * 1000);
      }
    }
  }
  w.n = 0; w.live = true;
  if (w.span) ctx->Begin(w.span);
  timeMark("");
}
void Gpu::timeMark(const char* what) {
  Watch& w = watch[watchAt];
  if (w.n >= (int)w.at.size()) { ID3D11Query* q = nullptr; D3D11_QUERY_DESC d{D3D11_QUERY_TIMESTAMP, 0}; dev->CreateQuery(&d, &q); w.at.push_back(q); w.what.push_back(what); }
  w.what[w.n] = what;
  if (w.at[w.n]) ctx->End(w.at[w.n]);
  w.n++;
}
void Gpu::timeEnd() {
  if (watch[watchAt].span) ctx->End(watch[watchAt].span);
  watchAt = (watchAt + 1) % 4;
}
bool Gpu::grab(Tex& t, std::vector<u8>& rgb) {
  D3D11_TEXTURE2D_DESC d{};
  ((ID3D11Texture2D*)t.res)->GetDesc(&d);
  d.Usage = D3D11_USAGE_STAGING; d.BindFlags = 0; d.CPUAccessFlags = D3D11_CPU_ACCESS_READ; d.MiscFlags = 0;
  ID3D11Texture2D* s = nullptr;
  if (FAILED(dev->CreateTexture2D(&d, nullptr, &s))) return false;
  ctx->CopyResource(s, t.res);
  D3D11_MAPPED_SUBRESOURCE m{};
  bool ok = SUCCEEDED(ctx->Map(s, 0, D3D11_MAP_READ, 0, &m));
  if (ok) {
    rgb.resize((size_t)d.Width * d.Height * 3);
    for (UINT y = 0; y < d.Height; y++) { const u8* p = (const u8*)m.pData + (size_t)y * m.RowPitch; for (UINT x = 0; x < d.Width; x++) for (int k = 0; k < 3; k++) rgb[((size_t)y * d.Width + x) * 3 + k] = p[x * 4 + k]; }
    ctx->Unmap(s, 0);
  }
  s->Release();
  return ok;
}

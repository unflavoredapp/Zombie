// Compiles the shaders (native/shaders/*.hlsl) with the system's own compiler, once, here: the game carries them ready made.
// Each file says what is in it, a line for each:   //! <profile> <entry> [NAME=VALUE...]   -> 'entry' (or 'entry:NAME=VALUE,...' where there are any)
//   shc.exe <shader dir> <out file>      (run with Microsoft's d3dcompiler_47.dll beside it)
#include <windows.h>
#include <d3dcompiler.h>
#include <cstdio>
#include <string>
#include <vector>
#include <algorithm>

static std::string dirOf;
struct Inc : ID3DInclude {
  HRESULT __stdcall Open(D3D_INCLUDE_TYPE, LPCSTR name, LPCVOID, LPCVOID* data, UINT* n) override {
    FILE* f = fopen((dirOf + "\\" + name).c_str(), "rb");
    if (!f) return E_FAIL;
    fseek(f, 0, SEEK_END);
    long k = ftell(f);
    fseek(f, 0, SEEK_SET);
    char* b = (char*)malloc(k + 1);
    *n = (UINT)fread(b, 1, k, f);
    fclose(f);
    *data = b;
    return S_OK;
  }
  HRESULT __stdcall Close(LPCVOID d) override { free((void*)d); return S_OK; }
};

int main(int argc, char** argv) {
  if (argc < 3) return 1;
  dirOf = argv[1];
  HMODULE dll = LoadLibraryA("d3dcompiler_47.dll");
  auto compile = (pD3DCompile)(void*)GetProcAddress(dll, "D3DCompile");
  auto strip = (HRESULT(WINAPI*)(LPCVOID, SIZE_T, UINT, ID3DBlob**))(void*)GetProcAddress(dll, "D3DStripShader");
  if (!compile) { printf("no compiler\n"); return 1; }
  struct Out { std::string name; std::vector<char> code; };
  std::vector<Out> all;
  std::vector<std::string> files;
  WIN32_FIND_DATAA fd;
  HANDLE h = FindFirstFileA((dirOf + "\\*.hlsl").c_str(), &fd);
  if (h != INVALID_HANDLE_VALUE) { do files.push_back(fd.cFileName); while (FindNextFileA(h, &fd)); FindClose(h); }
  std::sort(files.begin(), files.end());
  int bad = 0;
  Inc inc;
  for (auto& file : files) {
    FILE* f = fopen((dirOf + "\\" + file).c_str(), "rb");
    std::string src;
    char buf[4096];
    for (size_t k; (k = fread(buf, 1, sizeof buf, f)) > 0;) src.append(buf, k);
    fclose(f);
    for (size_t p = 0; (p = src.find("//! ", p)) != std::string::npos;) {
      size_t e = src.find('\n', p);
      std::string line = src.substr(p + 4, e - p - 4);
      p = e;
      std::vector<std::string> w;
      for (size_t a = 0; a < line.size();) { size_t b = line.find_first_of(" \r", a); if (b == std::string::npos) b = line.size(); if (b > a) w.push_back(line.substr(a, b - a)); a = b + 1; }
      if (w.size() < 2) continue;
      std::vector<std::string> names, vals;
      std::string key = w[1];
      for (size_t i = 2; i < w.size(); i++) { size_t q = w[i].find('='); names.push_back(w[i].substr(0, q)); vals.push_back(q == std::string::npos ? "1" : w[i].substr(q + 1)); key += (i == 2 ? ":" : ",") + w[i]; }
      std::vector<D3D_SHADER_MACRO> macros;
      for (size_t i = 0; i < names.size(); i++) macros.push_back({names[i].c_str(), vals[i].c_str()});
      macros.push_back({nullptr, nullptr});
      ID3DBlob *code = nullptr, *err = nullptr;
      HRESULT r = compile(src.data(), src.size(), file.c_str(), macros.data(), &inc, w[1].c_str(), w[0].c_str(), D3DCOMPILE_OPTIMIZATION_LEVEL3 | D3DCOMPILE_ENABLE_STRICTNESS, 0, &code, &err);
      if (err) { std::string t((char*)err->GetBufferPointer(), err->GetBufferSize()); if (FAILED(r) || t.find("warning X3") == std::string::npos || getenv("SHC_WARN")) printf("%s %s: %s\n", file.c_str(), key.c_str(), t.c_str()); err->Release(); }
      if (FAILED(r) || !code) { bad++; continue; }
      ID3DBlob* small = nullptr;
      if (strip && SUCCEEDED(strip(code->GetBufferPointer(), code->GetBufferSize(), 7, &small)) && small) { code->Release(); code = small; }
      all.push_back({key, std::vector<char>((char*)code->GetBufferPointer(), (char*)code->GetBufferPointer() + code->GetBufferSize())});
      code->Release();
    }
  }
  if (bad) { printf("%d shaders failed\n", bad); return 1; }
  FILE* o = fopen(argv[2], "wb");
  unsigned n = (unsigned)all.size();
  fwrite("OGSH", 1, 4, o); fwrite(&n, 4, 1, o);
  size_t total = 0;
  for (auto& a : all) { unsigned short l = (unsigned short)a.name.size(); unsigned k = (unsigned)a.code.size(); fwrite(&l, 2, 1, o); fwrite(a.name.data(), 1, l, o); fwrite(&k, 4, 1, o); fwrite(a.code.data(), 1, k, o); total += k; }
  fclose(o);
  printf("%u shaders, %zu bytes\n", n, total);
}

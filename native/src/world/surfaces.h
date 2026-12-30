// The painted surfaces (tools/surfaces.cpp) as everybody else knows them: how many metres each is across, and which layer of the pictures it is.
#pragma once
#include "../base/vec.h"
struct SurfaceInfo { const char* name; float size; };
extern const SurfaceInfo SURFACES[];
extern const int SURFACE_COUNT;
int surfaceOf(std::string_view name);
float surfaceSize(const char* name);

inline int wrapIndex(int i, int n) { i %= n; return i < 0 ? i + n : i; }
// a flat outline as triangles (its ears cut off one by one)
std::vector<u32> triangulate(const std::vector<vec2>& p);

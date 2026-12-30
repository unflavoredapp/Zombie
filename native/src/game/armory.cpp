#include "armory.h"
#include "../base/log.h"

Armory armory;

int slotNamed(std::string_view s) { return s == "optic" ? 0 : s == "muzzle" ? 1 : s == "grip" ? 2 : s == "mag" ? 3 : 4; }

void HeldClip::at(float u, const float*& a, const float*& b, float& t) const {
  float f = sat(u) * (frames - 1);
  int i = std::min((int)f, std::max(0, frames - 2));
  t = frames > 1 ? f - i : 0;
  a = d + (size_t)i * per();
  b = frames > 1 ? a + per() : a;
}
static vec3 v3(const float* p) { return {p[0], p[1], p[2]}; }
static quat q4(const float* p) { return {p[0], p[1], p[2], p[3]}; }
void HeldClip::root(float u, vec3& p, quat& q) const {
  const float *a, *b;
  float t;
  at(u, a, b, t);
  p = mix(v3(a), v3(b), t); q = nlerp(q4(a + 3), q4(b + 3), t);
}
HeldClip::Part HeldClip::part(float u, int k) const {
  const float *a, *b;
  float t;
  at(u, a, b, t);
  int w = sized ? 11 : 8;
  a += 7 + k * w; b += 7 + k * w;
  Part o;
  o.on = (t < 0.5f ? a[0] : b[0]) > 0.5f;
  if ((a[0] > 0.5f) != (b[0] > 0.5f)) { if (a[0] > 0.5f) b = a; else a = b; }  // (it comes or goes here: nothing in between)
  o.p = mix(v3(a + 1), v3(b + 1), t); o.q = nlerp(q4(a + 4), q4(b + 4), t);
  o.s = sized ? mix(v3(a + 8), v3(b + 8), t) : vec3(1.0f);
  return o;
}
HandAt HeldClip::hand(float u, int side, int* poseB, float* mixed) const {
  const float *a, *b;
  float t;
  at(u, a, b, t);
  int o = per() - 22 + side * 11;
  a += o; b += o;
  int pa, pb;
  std::memcpy(&pa, a, 4); std::memcpy(&pb, b, 4);
  if (pa < 0 && pb >= 0) { a = b; pa = pb; if (t < 0.5f) return {}; }
  if (pb < 0 && pa >= 0) { b = a; pb = pa; if (t >= 0.5f) return {}; }
  HandAt h;
  h.pose = pa;
  h.p = mix(v3(a + 1), v3(b + 1), t); h.q = nlerp(q4(a + 4), q4(b + 4), t); h.elbow = mix(v3(a + 8), v3(b + 8), t);
  if (poseB) *poseB = pb;
  if (mixed) *mixed = t;
  return h;
}

static vec3 vecOf(const Json& j) { return {j[0].f(), j[1].f(), j[2].f()}; }
static void six(const Json& j, float* o) { for (int k = 0; k < 6; k++) o[k] = j[k].f(); }

bool Armory::load(Blob b, MeshBank& bank) {
  Reader r = b.reader();
  const u8* head = r.take(4);
  if (!head || std::memcmp(head, "OGA2", 4)) { logf("armory: no weapons"); return false; }
  u32 nj = r.get<u32>();
  const u8* t = r.take(nj);
  if (!t) return false;
  info = Json::parse(std::string_view((const char*)t, nj));
  r.align(4, b.p);
  bank.load(r);
  u32 n = r.get<u32>();
  list.resize(n);
  for (u32 k = 0; k < n; k++) {
    Held& h = list[k];
    h.key = r.str(); h.id = (int)r.get<u32>();
    at[h.id] = (int)k;
    u32 np = r.get<u32>();
    for (u32 p = 0; p < np; p++) {
      HeldPart q;
      q.name = r.str(); q.base = r.get<vec3>(); q.mesh = r.get<i32>();
      q.loose = q.name == "shell" || q.name == "round" || q.name == "case" || q.name == "loader";
      if (!q.loose && q.name != "arrow") { Box3 x = bank.list[q.mesh].box; if (!x.empty()) { x.lo += q.base; x.hi += q.base; h.box.add(x); } }
      h.parts.push_back(q);
    }
    u32 nw = r.get<u32>();
    for (u32 p = 0; p < nw; p++) h.whole.push_back(r.get<i32>());
  }
  for (auto& h : list) if (h.whole.size() == 1) { h.less[0] = lessOf(bank, h.whole[0], 0.016f); h.less[1] = lessOf(bank, h.whole[0], 0.045f); }
  for (int& k : bomb.key) k = -1;
  for (int& k : bomb.letter) k = -1;
  n = r.get<u32>();
  for (u32 k = 0; k < n; k++) {
    std::string name = r.str();
    u32 m = r.get<u32>();
    for (u32 p = 0; p < m; p++) { bool clear = r.get<u8>(); int mesh = r.get<i32>(); if (k < 2) shots[k].meshes.push_back({mesh, clear}); else if (name == "CLAYMORE_SET") stood.push_back(mesh);
      else if (name == "C4_BODY") bomb.body.push_back(mesh);
      else if (name == "C4_LCD") bomb.lcd = mesh;
      else if (name == "C4_LAMP") bomb.lamp = mesh;
      else if (name.rfind("C4_K", 0) == 0) bomb.key[clampv(atoi(name.c_str() + 4), 0, 11)] = mesh;
      else if (name.rfind("C4_L", 0) == 0 && name.size() == 5) bomb.letter[name[4] & 127] = mesh; }
  }
  for (int k = 0; k < 2; k++) { upper[k] = r.get<i32>(); fore[k] = r.get<i32>(); }
  hand = r.get<i32>();
  n = r.get<u32>();
  poses.resize(n);
  for (auto& p : poses) for (auto& m : p) { for (int c = 0; c < 4; c++) { vec3 v = r.get<vec3>(); m.m[c * 4] = v.x; m.m[c * 4 + 1] = v.y; m.m[c * 4 + 2] = v.z; m.m[c * 4 + 3] = c == 3; } }
  // ---- how they move (first how much of it there is: their numbers are kept in one piece)
  n = r.get<u32>();
  struct Row { int item; std::string name; HeldClip c; size_t at; };
  std::vector<Row> rows(n);
  for (auto& q : rows) {
    q.item = r.get<i32>(); q.name = r.str(); q.c.secs = r.get<float>(); q.c.frames = (int)r.get<u32>(); q.c.parts = (int)r.get<u32>(); q.c.sized = r.get<u8>();
    r.get<u8>(); r.get<u16>();
    size_t w = (size_t)q.c.frames * q.c.per();
    q.at = moves.size();
    const u8* p = r.take(w * 4);
    if (!p) return false;
    moves.resize(q.at + w);
    std::memcpy(&moves[q.at], p, w * 4);
  }
  for (auto& q : rows) {
    q.c.d = &moves[q.at];
    if (q.item >= 0) { auto it = at.find(q.item); if (it != at.end()) list[it->second].clips[q.name] = q.c; }
    else { int k = q.name[0] == 'S'; (q.name.find("_use") != std::string::npos ? shots[k].use : shots[k].hold) = q.c; }
  }
  // ---- what goes on them
  n = r.get<u32>();
  for (u32 k = 0; k < n; k++) {
    int id = (int)r.get<u32>();
    Held& h = list[at[id]];
    h.dot = r.get<float>() > 0.5f; h.dotY = r.get<float>(); h.dotZ = r.get<float>(); h.dotView = r.get<float>();
    u32 nc = r.get<u32>();
    for (u32 c = 0; c < nc; c++) { int p = h.partOf(r.str()); int m = r.get<i32>(); if (p >= 0) h.parts[p].cut = m; }
    u32 no = r.get<u32>();
    for (u32 o = 0; o < no; o++) {
      Fitting f;
      f.slot = (u8)slotNamed(r.str()); f.k = (u8)r.get<u32>(); f.part = h.partOf(r.str());
      u32 nm = r.get<u32>();
      for (u32 m = 0; m < nm; m++) { FitPiece p; p.kind = r.get<u8>(); p.mesh = r.get<i32>(); f.pieces.push_back(p); }
      h.fits.push_back(f);
    }
  }
  n = r.get<u32>();
  for (u32 k = 0; k < n; k++) {
    Shown s;
    s.slot = (u8)slotNamed(r.str()); s.k = (u8)r.get<u32>();
    u32 nm = r.get<u32>();
    for (u32 m = 0; m < nm; m++) { FitPiece p; p.kind = r.get<u8>(); p.mesh = r.get<i32>(); s.pieces.push_back(p); }
    shown.push_back(s);
  }
  if (r.bad) { logf("armory: the weapons are cut short"); return false; }
  if (const Json& c = info["c4"]) {
    for (int k = 0; k < 12; k++) bomb.keyAt[k] = vecOf(c["keys"][k]);
    bomb.line = {c["line"]["x"].f(), c["line"]["y"].f(), c["line"]["z"].f()}; bomb.pitch = c["line"]["pitch"].f(0.0126f);
    auto hand_ = [&](const Json& j) { Bombpack::Hand h; h.pose = j["pose"].i(-1); const Json& q = j["q"]; h.q = quat(q[0].f(), q[1].f(), q[2].f(), q[3].f()); if (j["tip"]) h.tip = vecOf(j["tip"]); if (j["p"]) h.p = vecOf(j["p"]); return h; };
    bomb.point = hand_(c["point"]); bomb.press = hand_(c["press"]); bomb.left = hand_(c["left"]); bomb.flat = c["flat"]["pose"].i(-1);
  }
  for (auto& w : info["weapons"].list()) {
    auto it = at.find(w["id"].i());
    if (it == at.end()) continue;
    Held& h = list[it->second];
    const Json& c = w["cfg"];
    const std::string& kd = c["kind"].str();
    h.kind = c["fists"] ? HK_FISTS : kd == "rifle" ? HK_RIFLE : kd == "shotgun" ? HK_SHOTGUN : kd == "pistol" ? HK_PISTOL : kd == "melee" ? HK_MELEE : kd == "throw" ? HK_THROW : HK_OTHER;
    six(c["hip"], h.hip); six(c["sprint"], h.sprint);
    h.adsZ = c["adsZ"].f(-0.2f); h.adsPitch = c["adsPitch"].f(); h.adsFov = c["adsFov"].f();
    h.kickZ = c["recoil"]["z"].f(); h.kickX = c["recoil"]["rx"].f(); h.kickY = c["recoil"]["ry"].f();
    h.muzzle = vecOf(w["muzzle"]); h.sight = vecOf(w["sight"]); h.leftHand = vecOf(w["leftHand"]); h.magAt = vecOf(w["magAt"]);
    h.hasEject = w["eject"].kind == Json::LIST; h.eject = vecOf(w["eject"]);
    h.bolt = (bool)c["bolt"]; h.scope = (bool)c["scope"]; h.single = (bool)c["single"]; h.crossbow = (bool)c["crossbow"]; h.rpg = (bool)c["rpg"]; h.slideLock = (bool)c["slideLock"]; h.set = (bool)c["set"];
    h.chargeFire = !(c["chargeFire"].kind == Json::BOOL && c["chargeFire"].n == 0);
    h.flash = c["flash"].str(); h.casing = c["casing"].str();
    h.reloadEach = (bool)info["stats"][std::to_string(h.id)]["reloadEach"];
    const Json& nm = info["names"][std::to_string(h.id)];
    h.name = nm.kind == Json::STR ? nm.str() : h.key;
    h.reach = h.box.empty() ? 0.4f : -(h.box.lo.z + h.hip[2]);
  }
  logf("armory: %zu things to hold, %zu meshes, %.1f MB of moves", list.size(), bank.list.size(), moves.size() * 4 / 1e6);
  return true;
}

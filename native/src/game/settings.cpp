#include "settings.h"
#include "../base/json.h"

Settings settings;
const ActDef ACTS[A_COUNT] = {
    {"forward", "Move forward", "Movement", {'W', VK_UP}}, {"back", "Move back", "Movement", {'S', VK_DOWN}}, {"left", "Step left", "Movement", {'A', VK_LEFT}}, {"right", "Step right", "Movement", {'D', VK_RIGHT}},
    {"jump", "Jump, climb over", "Movement", {VK_SPACE, 0}}, {"sprint", "Sprint", "Movement", {VK_LSHIFT, 0}}, {"crouch", "Crouch, slide", "Movement", {VK_LCONTROL, 'C'}}, {"prone", "Lie down", "Movement", {'X', 0}},
    {"fire", "Fire", "Combat", {K_MOUSE1, 0}}, {"aim", "Aim down the sights", "Combat", {K_MOUSE2, VK_LMENU}}, {"reload", "Reload", "Combat", {'R', 0}}, {"use", "Use, revive, arm or defuse", "Combat", {'E', 0}}, {"melee", "Strike", "Combat", {'V', K_MOUSE4}}, {"drop", "Drop weapon (hold)", "Combat", {'G', 0}},
    {"last", "Last weapon", "Combat", {'Q', 0}}, {"next", "Next weapon", "Combat", {K_WHEELDOWN, 0}}, {"prev", "Previous weapon", "Combat", {K_WHEELUP, 0}},
    {"slot1", "Primary weapon", "Weapons", {'1', 0}}, {"slot2", "Sidearm", "Weapons", {'2', 0}}, {"slot3", "Melee", "Weapons", {'3', 0}}, {"slot4", "Grenade", "Weapons", {'4', 0}}, {"slot5", "Slot 5", "Weapons", {'5', 0}}, {"slot6", "Slot 6", "Weapons", {'6', 0}}, {"slot7", "Slot 7", "Weapons", {'7', 0}}, {"slot8", "Slot 8", "Weapons", {'8', 0}}, {"slot9", "Tool of your class", "Weapons", {'9', 0}},
    {"board", "Scoreboard (hold)", "Screen", {VK_TAB, 0}}, {"map", "Entire map", "Screen", {'M', 0}}, {"zoomin", "Map: closer", "Screen", {VK_OEM_PLUS, VK_ADD}}, {"zoomout", "Map: further", "Screen", {VK_OEM_MINUS, VK_SUBTRACT}}, {"chat", "Chat to all", "Screen", {'Y', VK_RETURN}}, {"teamchat", "Chat to the team", "Screen", {'T', 0}}, {"class", "Change class", "Screen", {'B', 0}}, {"view", "Vehicle: from inside or behind", "Screen", {'V', 0}}};

Settings::Settings() { for (int a = 0; a < A_COUNT; a++) for (int k = 0; k < 2; k++) keys[a][k] = ACTS[a].key[k]; }
void Settings::load(const std::string& path) {
  file = path;
  Bytes b;
  if (!readFile(path.c_str(), b)) return;
  Json j = Json::parse(std::string_view((const char*)b.data(), b.size()));
  auto num = [&](const char* k, float& v, float lo, float hi) { if (j.has(k)) v = clampv(j[k].f(v), lo, hi); };
  auto yes = [&](const char* k, bool& v) { if (j.has(k)) v = (bool)j[k]; };
  auto whole = [&](const char* k, int& v, int lo, int hi) { if (j.has(k)) v = clampv(j[k].i(v), lo, hi); };
  num("sens", sens, 0.05f, 4); num("aimSens", aimSens, 0.2f, 3); num("fov", fov, 60, 100); num("shake", shake, 0, 1);
  num("volume", volume, 0, 1); num("effects", effects, 0, 1); num("voices", voices, 0, 1); num("music", music, 0, 1);
  yes("invert", invert); yes("holdAim", holdAim); yes("holdCrouch", holdCrouch); yes("holdSprint", holdSprint); yes("bob", bob); yes("vsync", vsync); yes("full", full); yes("showFps", showFps); yes("botVoices", botVoices); yes("chosen", chosen);
  whole("quality", quality, 0, 2); if (j["v"].i() >= 2) whole("scale", scale, 0, 100); whole("cap", cap, 0, 500);
  server = j["server"].str();
  const Json& k = j["keys"];
  for (int a = 0; a < A_COUNT; a++) if (k.has(ACTS[a].id)) for (int i = 0; i < 2; i++) keys[a][i] = (u16)clampv(k[ACTS[a].id][i].i(), 0, K_COUNT - 1);
}
void Settings::save() const {
  if (file.empty()) return;
  JsonOut o;
  o.open('{');
  o.key("sens").num(sens).key("aimSens").num(aimSens).key("fov").num(fov).key("shake").num(shake);
  o.key("volume").num(volume).key("effects").num(effects).key("voices").num(voices).key("music").num(music);
  o.key("invert").yes(invert).key("holdAim").yes(holdAim).key("holdCrouch").yes(holdCrouch).key("holdSprint").yes(holdSprint).key("bob").yes(bob).key("vsync").yes(vsync).key("full").yes(full).key("showFps").yes(showFps).key("botVoices").yes(botVoices).key("chosen").yes(chosen);
  o.key("v").num(2).key("quality").num(quality).key("scale").num(scale).key("cap").num(cap).key("server").str(server);
  o.key("keys").open('{');
  for (int a = 0; a < A_COUNT; a++) o.key(ACTS[a].id).open('[').num(keys[a][0]).num(keys[a][1]).close(']');
  o.close('}').close('}');
  writeFile(file.c_str(), o.s.data(), o.s.size());
}
Quality Settings::picture() const {
  Quality q;
  q.scale = scale ? clampv(scale, 50, 100) : 100;
  q.shadows = quality == 0 ? 1 : 2;
  q.ao = quality >= 1; q.rich = quality >= 1; q.smooth = true;
  q.sharpSurfaces = quality >= 1;
  q.aniso = quality == 0 ? 3 : quality == 1 ? 6 : 10;
  return q;
}

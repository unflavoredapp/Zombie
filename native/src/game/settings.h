// What the player has set: keys, mouse, picture, sound. Kept in data/settings.json beside the game.
#pragma once
#include "../engine/render.h"
#include "../engine/window.h"

enum Act : u8 {
  A_FWD, A_BACK, A_LEFT, A_RIGHT, A_JUMP, A_SPRINT, A_CROUCH, A_PRONE,
  A_FIRE, A_AIM, A_RELOAD, A_USE, A_MELEE, A_DROP, A_LAST, A_NEXT, A_PREV,
  A_SLOT1, A_SLOT2, A_SLOT3, A_SLOT4, A_SLOT5, A_SLOT6, A_SLOT7, A_SLOT8, A_SLOT9,
  A_BOARD, A_MAP, A_ZOOMIN, A_ZOOMOUT, A_CHAT, A_TEAMCHAT, A_CLASS, A_VIEW, A_COUNT
};
struct ActDef { const char *id, *label, *group; u16 key[2]; };
extern const ActDef ACTS[A_COUNT];

struct Settings {
  u16 keys[A_COUNT][2];
  float sens = 0.5f, aimSens = 1, fov = 75;
  bool invert = false, holdAim = true, holdCrouch = true, holdSprint = true, bob = true;
  float shake = 1;
  int quality = 1;             // 0 low, 1 medium, 2 high
  int scale = 0;               // of the screen's own size, in hundredths (0: as much of it as keeps it smooth)
  bool vsync = false, full = true, showFps = true;
  int cap = 0;                 // frames a second at the most (0: as many as there are)
  float volume = 0.5f, effects = 0.9f, voices = 0.9f, music = 0.5f;
  bool botVoices = true;
  bool chosen = false;         // the picture's quality has been set by hand (else: by what card it is)
  std::string server;
  Settings();
  void load(const std::string& path);
  void save() const;
  bool down(const Window& w, Act a) const { return (keys[a][0] && w.down[keys[a][0]]) || (keys[a][1] && w.down[keys[a][1]]); }
  bool was(const Window& w, Act a) const { return (keys[a][0] && w.was(keys[a][0])) || (keys[a][1] && w.was(keys[a][1])); }
  std::string label(Act a) const { return keyName(keys[a][0] ? keys[a][0] : keys[a][1]); }
  Quality picture() const;

 private:
  std::string file;
};
extern Settings settings;

#include "lobby.h"
#include "../game/app.h"
Lobby lobby;
const std::vector<MapOf> MAPS = {{"harrow", {M_TDM, M_FFA, M_BOMB}}};
void Lobby::open() {}
void Lobby::back() {}
void Lobby::draw(float, bool&) {}
void Lobby::dev(const std::string&, const std::string&, const std::string&) {}

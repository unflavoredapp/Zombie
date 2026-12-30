#include "yard.h"
#include "bits.h"
#include "../phys/phys.h"

static constexpr float CLOUDS = 130;            // m over the ground (shaders/sky.hlsl has the same)

void Yard::begin(const MapData* m) {
  end();
  map = m; wait = 0;
  jets.clear(); lights.clear(); shafts.clear();
  const Json& A = m->meta["arena"];
  const float y = A["level"].f(0);
  for (auto& q : A["jets"].list()) if (jets.size() < JETS) jets.push_back({{q[0].f(), y + q[1].f(), q[2].f()}, {q[3].f(), q[4].f(), q[5].f()}});
  for (auto& q : A["beams"].list()) lights.push_back({q[0].f(), y + q[1].f(), q[2].f()});
  lost.assign(lights.size(), 0);
  if (lights.empty()) return;
  // a searchlight: a foot of steel, a fork that turns on it, a drum that tilts in that
  foot = fork = head = {};
  const int dark = matOf("hall_dark"), steel = matOf("hall_steel"), lens = matOf("flood_lamp");
  bits::block(foot, {-0.62f, -0.55f, -0.62f}, {0.62f, 0.10f, 0.62f}, dark); bits::block(foot, {-0.40f, 0.10f, -0.40f}, {0.40f, 0.20f, 0.40f}, steel);
  bits::block(fork, {-0.56f, 0.20f, -0.17f}, {0.56f, 0.30f, 0.17f}, dark); for (float s : {-1.0f, 1.0f}) bits::block(fork, {s * 0.52f - 0.04f, 0.28f, -0.13f}, {s * 0.52f + 0.04f, 1.10f, 0.13f}, dark);
  bits::drum(head, {0, 0, 0}, -0.40f, 0.34f, 0.34f, 0.45f, dark, -1, 20); bits::drum(head, {0, 0, 0}, 0.335f, 0.345f, 0.42f, 0.42f, lens, lens, 20); bits::drum(head, {0, 0, 0}, 0.22f, 0.42f, 0.465f, 0.465f, steel, -1, 20);
}
void Yard::end() {
  sound.stop(hum, 0.4f); hum = 0;
  renderer.yardWater = renderer.yardShafts = nullptr;
  for (auto& s : renderer.frame.v.skySpot) s = {0, 0, 1, 0};
  map = nullptr;
}
void Yard::look(const PhysWorld& w, float dt) {
  if (!map || (wait -= dt) > 0) return;
  wait = 0.6f;
  // (a basin with a hole in it, a roof that has come down)
  for (auto& j : jets) j.dry = w.ground(j.p.x, j.p.z, j.p.y + 0.4f, 0.04f) < j.p.y - 0.12f;
  for (size_t i = 0; i < lights.size(); i++) lost[i] = w.ground(lights[i].x, lights[i].z, lights[i].y + 0.4f, 0.2f) < lights[i].y - 1.6f;
}
void Yard::frame(float time, vec3 eye) {
  auto& F = renderer.frame.v;
  if (!map) return;
  if (!data.b.b) data.make();
  if (!renderer.yardShafts) { renderer.yardWater = [this] { water(); }; renderer.yardShafts = [this] { beams(); }; }
  auto& D = data.v;
  for (size_t i = 0; i < jets.size(); i++) { D.from[i] = {jets[i].p, jets[i].dry ? -1.0f : renderer.lampLeft(jets[i].p + vec3(0, 0.6f, 0))}; D.fast[i] = {jets[i].v, jets[i].p.y - 0.02f}; }
  // ---- the searchlights: each on its own round, two and two against one another
  for (int i = 0; i < 4; i++) F.skySpot[i] = {0, 0, 1, 0};
  for (size_t i = 0; i < lights.size() && i < 4; i++) {
    if (lost[i]) continue;
    const vec3 p = lights[i];
    const float s = p.x < 0 ? -1.0f : 1.0f, q = p.z < 0 ? -1.0f : 1.0f, t = time * 0.21f + (q > 0 ? 0 : 1.7f);
    const float yaw = s * (0.55f * std::sin(t) + 0.25f * std::sin(t * 0.37f + 1)), lean = 0.52f + 0.22f * std::sin(t * 0.73f + s * 0.8f);
    // (out over the square, away from the house)
    vec3 way = normalize(vec3(std::sin(yaw) * std::sin(lean), std::cos(lean), q * std::cos(yaw) * std::sin(lean)));
    vec3 at = p + vec3(0, 0.86f, 0), X = normalize(cross(vec3(0, 1, 0), way)), Y = cross(way, X), Z0 = normalize(cross(X, vec3(0, 1, 0)));
    shafts.push_back({at + way * 0.36f, way, 95, 0.028f, 0.42f, vec3(0.80f, 0.90f, 1.0f) * 1.15f});
    const float up = (F.fogBase + CLOUDS - at.y) / std::max(0.2f, way.y);
    F.skySpot[i] = {at.x + way.x * up, at.z + way.z * up, 9.0f, 0.55f};
    if (dist(p, eye) < 130) {
      float o[7] = {1, 1, 1, 0, 0, 0, 1};
      map->openAt(p + vec3(0, 1.4f, 0), o);
      bits::put(foot, p, {1, 0, 0}, {0, 1, 0}, {0, 0, 1}, o); bits::put(fork, p, X, {0, 1, 0}, Z0, o); bits::put(head, at, X, Y, way, o);
    }
  }
  // ---- the beams, those that are looked at from nearest first
  std::vector<std::pair<float, int>> near_;
  for (size_t i = 0; i < shafts.size(); i++) { const Shaft& s = shafts[i]; float t = clampv(dot(eye - s.at, s.way), 0.0f, s.far); near_.push_back({dist(eye, s.at + s.way * t), (int)i}); }
  std::sort(near_.begin(), near_.end());
  shown = (int)std::min<size_t>(BEAMS, near_.size());
  for (int i = 0; i < shown; i++) { const Shaft& s = shafts[near_[i].second]; D.beamAt[i] = {s.at, s.far}; D.beamWay[i] = {s.way, s.opens}; D.beamCol[i] = {s.col, s.wide}; }
  shafts.clear();
}
void Yard::water() {
  if (jets.empty()) return;
  Box3 b;
  for (auto& j : jets) b.add(j.p);
  b.grow(3);
  if (!renderer.eyeSees.sees(b)) return;
  data.put(1);
  gpu.state(Gpu::PREMUL, Gpu::D_TEST, Gpu::R_BOTH);
  gpu.ctx->IASetPrimitiveTopology(D3D11_PRIMITIVE_TOPOLOGY_TRIANGLESTRIP);
  gpu.use(gpu.vs("foam_vs"), gpu.ps("foam_ps"), nullptr);
  gpu.ctx->DrawInstanced(4, (UINT)jets.size(), 0, 0);
  gpu.ctx->IASetPrimitiveTopology(D3D11_PRIMITIVE_TOPOLOGY_TRIANGLELIST);
  gpu.use(gpu.vs("jet_vs"), gpu.ps("jet_ps"), nullptr);
  gpu.ctx->DrawInstanced(18 * 6, (UINT)jets.size() * 2, 0, 0);
  renderer.draws += 2;
}
void Yard::beams() {
  if (!shown) return;
  data.put(1);
  gpu.targets(renderer.color.rtv[0], nullptr, renderer.rw, renderer.rh);
  gpu.psTex(2, renderer.depth.srv);
  gpu.state(Gpu::ADD, Gpu::D_OFF, Gpu::R_BOTH);
  gpu.ctx->IASetPrimitiveTopology(D3D11_PRIMITIVE_TOPOLOGY_TRIANGLESTRIP);
  gpu.use(gpu.vs("shaft_vs"), gpu.ps("shaft_ps"), nullptr);
  gpu.ctx->DrawInstanced(4, (UINT)shown, 0, 0);
  gpu.ctx->IASetPrimitiveTopology(D3D11_PRIMITIVE_TOPOLOGY_TRIANGLELIST);
  gpu.psTex(2, nullptr);
  gpu.targets(renderer.color.rtv[0], renderer.depth.dsv[0], renderer.rw, renderer.rh);
  renderer.draws++;
}
void Yard::sounds(vec3 ear, bool mute) {
  float best = 1e9f;
  vec3 at;
  for (auto& j : jets) if (!j.dry) { float d = dist(j.p, ear); if (d < best) best = d, at = j.p; }
  const bool on = !mute && best < 60;
  if (on && !hum) { Say_ s; s.vol = 0.01f; s.near = 4; s.far = 42; s.loop = true; s.echo = 0.1f; hum = sound.at("fountain", at, s); }
  else if (!on && hum) { sound.stop(hum, 0.5f); hum = 0; }
  if (hum) { sound.move(hum, at); sound.level(hum, 0.5f, 1); }
}

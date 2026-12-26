import "./styles.css";
import { createAudio } from "./audio.js";
import { createGame } from "./game.js";
import { createInput, isTouchPreferred } from "./input.js";
import { grantRun, loadProfile, saveProfile } from "./store.js";
import { createUI } from "./ui.js";
import { isStudioMount } from "./routes.js";

const canvas = document.getElementById("view");
const uiRoot = document.getElementById("ui");
const touchRoot = document.getElementById("touch");
const rotate = document.getElementById("rotate");
const vignette = document.getElementById("vignette");

const profile = loadProfile();
if (isTouchPreferred() && profile.settings.quality === "medium" && !localStorage.getItem("survive-quality-set")) {
  profile.settings.quality = "low";
  profile.settings.shadows = false;
  saveProfile(profile);
}

const audio = createAudio(() => profile.settings);
const input = createInput(canvas, touchRoot, () => profile.settings);

let pendingStart = null;
let settingsReturn = "title";

const ui = createUI(uiRoot, profile, {
  inventory() {
    return game.inventory();
  },
  craft(id) {
    const result = game.craft(id);
    saveProfile(profile);
    return result;
  },
  buy(id) {
    const result = game.buy(id);
    saveProfile(profile);
    return result;
  },
  openInventory() {
    game.openOverlay();
    ui.showInventory("inventory");
  },
  openMap() {
    game.openOverlay();
    ui.showInventory("map");
  },
  openSupplies() {
    game.openOverlay();
    ui.showSupplies();
  },
  studioState() {
    return game.studioState();
  },
  setGodMode(on) {
    game.setGodMode(on);
  },
  setNoClip(on) {
    game.setNoClip(on);
  },
  setOneHit(on) {
    game.setOneHit(on);
  },
  setFog(density) {
    game.setFog(density);
  },
  setDifficulty(id) {
    game.setDifficulty(id);
  },
  studioGrant(id, amount) {
    const result = game.grant(id, amount);
    saveProfile(profile);
    return result;
  },
  giveUp() {
    game.giveUp();
  },
  ping() {
    game.ping();
  },
  radio() {
    game.radio();
  },
  waypoint(point) {
    game.setWaypoint(point);
  },
  track(id) {
    game.setTracked(id);
  },
  equip(slot) {
    game.equip(slot);
  },
  uiSound() {
    audio.unlock();
    audio.ui();
  },
  start(options) {
    beginRun(options);
  },
  openSettings() {
    settingsReturn = ui.screen === "pause" || ui.screen === "hud" ? "pause" : "title";
    ui.openSettingsTab("controls");
    input.setUiMode(true);
  },
  closeSettings() {
    if (settingsReturn === "pause" && game.running) {
      ui.setScreen("pause");
      input.setUiMode(true);
    } else {
      ui.setScreen("title");
      game.enterAttract();
    }
  },
  settingsChanged() {
    audio.applyVolumes();
    input.layoutTouch();
    game.resize();
    localStorage.setItem("survive-quality-set", "1");
  },
  toMenu() {
    game.enterAttract();
    input.setUiMode(true);
  },
  resume() {
    ui.setScreen("hud");
    game.resume();
  },
  abandon() {
    game.enterAttract();
    ui.setScreen("title");
  },
  coachDone() {
    if (pendingStart) {
      const options = pendingStart;
      pendingStart = null;
      launch(options);
    }
  },
});

const game = createGame({
  canvas,
  profile,
  audio,
  input,
  onHud(state) {
    vignette.classList.toggle("hurt", !!state.hurt || !!state.downed);
    if (state.pause) ui.setScreen("pause");
    else ui.setHud(state);
    document.body.classList.toggle("touch-device", isTouchPreferred() || input.touchEnabled());
    document.body.classList.toggle("touch-play", game.running && !game.paused && input.touchEnabled());
  },
  onEnd(result) {
    const granted = grantRun(profile, result);
    ui.showEnd({ ...result, xp: granted.xpGain, skulls: granted.skullGain });
  },
  onBench() {
    ui.showInventory("crafting");
  },
  onInventory() {
    ui.showInventory("inventory");
  },
  onMap() {
    ui.showInventory("map");
  },
  onSupplies() {
    ui.showSupplies();
  },
  onAchieve(def) {
    saveProfile(profile);
    void def;
  },
});

function launch(options) {
  audio.unlock();
  ui.showLoading();
  fit();
  window.setTimeout(() => {
    ui.setScreen("hud");
    game.startRun(options);
    fit();
    if (isStudioMount()) {
      window.setTimeout(() => {
        game.openOverlay();
        ui.showSupplies();
      }, 80);
    }
  }, 2200);
}

function beginRun(options) {
  audio.unlock();
  const wantsTouch = profile.settings.touch === "on" || (profile.settings.touch === "auto" && isTouchPreferred());
  if (wantsTouch && !profile.coached) {
    pendingStart = options;
    ui.showCoach();
    return;
  }
  launch(options);
}

function fit() {
  const vv = window.visualViewport;
  const w = vv ? vv.width : window.innerWidth;
  const h = vv ? vv.height : window.innerHeight;
  document.documentElement.style.setProperty("--vvh", `${h}px`);
  document.documentElement.style.setProperty("--vvw", `${w}px`);
  document.documentElement.style.setProperty("--vv-top", `${vv ? vv.offsetTop : 0}px`);
  document.documentElement.style.setProperty("--vv-left", `${vv ? vv.offsetLeft : 0}px`);
  canvas.style.width = `${w}px`;
  canvas.style.height = `${h}px`;
  game.resize();
  const portraitPhone = isTouchPreferred() && h > w && Math.min(w, h) < 900;
  const playing = game.running && !game.paused && ui.screen === "hud";
  rotate.hidden = true;
  void portraitPhone;
  document.body.classList.toggle("touch-device", isTouchPreferred() || input.touchEnabled());
  document.body.classList.toggle("touch-play", playing && input.touchEnabled());
}

window.addEventListener("resize", fit);
window.addEventListener("orientationchange", fit);
if (window.visualViewport) window.visualViewport.addEventListener("resize", fit);

document.addEventListener("gesturestart", (e) => e.preventDefault());
document.body.addEventListener(
  "touchmove",
  (e) => {
    if (e.target.closest && e.target.closest(".screen, .modal, .overlay, .pause-panel, .pack-screen, .pack-body, .sheet, .summary-screen")) return;
    if (game.running) e.preventDefault();
  },
  { passive: false }
);

ui.setScreen("title");
game.enterAttract();
fit();
if (isStudioMount()) {
  profile.coached = true;
  beginRun({ mode: "escape", difficulty: "nightfall", studio: true });
}

window.__survive = {
  profile,
  start: (options) => launch(options || { mode: "escape", difficulty: "ember" }),
  debug: () => game.debug(),
  openControls() {
    ui.openSettingsTab("controls");
  },
  forceNight() {
    game.forceNight();
  },
  hurt(amount) {
    game.debugHurt(amount);
  },
  killFx() {
    game.debugKillFx();
  },
  spawnFront() {
    game.debugSpawnFront();
  },
  studio: () => game.studioState(),
  grant: (id, amount) => game.grant(id, amount),
  god(on) {
    game.setGodMode(on !== false);
  },
  noclip(on) {
    game.setNoClip(on !== false);
  },
  melee() {
    game.debugMelee();
  },
};

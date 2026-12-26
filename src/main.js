import "./styles.css";
import { createMatch } from "./match.js";
import { WEAPONS } from "./weapons.js";

const canvas = document.getElementById("view");
const ui = document.getElementById("ui");
const touch = { x: 0, z: 0 };
let match = null;
let screen = "menu";
let pick = "vale";

function menu() {
  screen = "menu";
  ui.innerHTML = `<section class="menu">
    <p class="kicker">Browser shooter · bots fill empty seats</p>
    <h1>drillgg</h1>
    <p class="tag">10-player Deathmatch. 5v5 Domination. No install.</p>
    <label>Loadout
      <select id="gun">${WEAPONS.map((gun) => `<option value="${gun.id}" ${gun.id === pick ? "selected" : ""}>${gun.name} · ${gun.kind}</option>`).join("")}</select>
    </label>
    <button data-mode="deathmatch">Deathmatch</button>
    <button data-mode="domination">Domination</button>
    <p class="muted">Desktop: WASD move, mouse look, click fire, right mouse aim, R reload. Phone: left stick, drag to look, Fire.</p>
  </section>`;
  ui.querySelector("#gun").addEventListener("change", (e) => {
    pick = e.target.value;
  });
  ui.querySelectorAll("[data-mode]").forEach((button) => {
    button.addEventListener("click", () => begin(button.dataset.mode));
  });
}

function begin(mode) {
  screen = "play";
  ui.innerHTML = playHud();
  bindTouch();
  match.setWeapon(pick);
  match.start(mode);
}

function playHud() {
  return `<div class="hud">
    <canvas id="minimap" width="140" height="140"></canvas>
    <div class="score" id="score"></div>
    <div class="feed" id="feed"></div>
    <div class="vitals"><b id="hp">100</b><span id="ammo"></span></div>
    <div class="cross">+</div>
    <div class="touch-layer">
      <div class="stick" id="stick"><i></i></div>
      <button id="fire">Fire</button>
      <button id="aim">Aim</button>
      <button id="reload">Reload</button>
    </div>
    <div class="over" id="over" hidden></div>
  </div>`;
}

function bindTouch() {
  const stick = ui.querySelector("#stick");
  const knob = stick.querySelector("i");
  let sid = null;
  let lookId = null;
  let lx = 0;
  let ly = 0;
  stick.addEventListener("pointerdown", (e) => {
    sid = e.pointerId;
    stick.setPointerCapture(e.pointerId);
  });
  stick.addEventListener("pointermove", (e) => {
    if (e.pointerId !== sid) return;
    const rect = stick.getBoundingClientRect();
    const dx = e.clientX - (rect.left + rect.width / 2);
    const dy = e.clientY - (rect.top + rect.height / 2);
    const len = Math.hypot(dx, dy) || 1;
    const mag = Math.min(1, len / 42);
    touch.x = (dx / len) * mag;
    touch.z = (dy / len) * mag;
    knob.style.transform = `translate(${touch.x * 28}px, ${touch.z * 28}px)`;
  });
  const endStick = (e) => {
    if (e.pointerId !== sid) return;
    sid = null;
    touch.x = 0;
    touch.z = 0;
    knob.style.transform = "translate(0, 0)";
  };
  stick.addEventListener("pointerup", endStick);
  stick.addEventListener("pointercancel", endStick);
  canvas.addEventListener("pointerdown", (e) => {
    if (e.pointerType === "mouse") return;
    lookId = e.pointerId;
    lx = e.clientX;
    ly = e.clientY;
  });
  canvas.addEventListener("pointermove", (e) => {
    if (e.pointerId !== lookId) return;
    match.look(e.clientX - lx, e.clientY - ly);
    lx = e.clientX;
    ly = e.clientY;
  });
  canvas.addEventListener("pointerup", (e) => {
    if (e.pointerId === lookId) lookId = null;
  });
  ui.querySelector("#fire").addEventListener("pointerdown", () => match.setFire(true));
  ui.querySelector("#fire").addEventListener("pointerup", () => match.setFire(false));
  ui.querySelector("#aim").addEventListener("pointerdown", () => match.setAds(true));
  ui.querySelector("#aim").addEventListener("pointerup", () => match.setAds(false));
  ui.querySelector("#reload").addEventListener("click", () => match.reload());
}

function paint(hud) {
  if (screen !== "play") return;
  const score = ui.querySelector("#score");
  if (!score) return;
  const clock = `${Math.floor(hud.time / 60)}:${String(Math.floor(hud.time % 60)).padStart(2, "0")}`;
  if (hud.match === "deathmatch") score.innerHTML = `<b>DEATHMATCH</b><span>${clock}</span><span>YOU ${hud.kills}</span>`;
  else score.innerHTML = `<b>DOMINATION</b><span>${clock}</span><span>${Math.floor(hud.allyScore)} – ${Math.floor(hud.rivalScore)}</span>`;
  ui.querySelector("#hp").textContent = String(Math.ceil(hud.health));
  ui.querySelector("#ammo").textContent = `${hud.gun.name}  ${hud.mag} / ${hud.reserve}`;
  ui.querySelector("#feed").innerHTML = hud.feed.map((line) => `<div>${line}</div>`).join("");
  const over = ui.querySelector("#over");
  if (hud.mode === "over") {
    over.hidden = false;
    over.innerHTML = `<strong>${hud.over}</strong><button id="again">Back</button>`;
    over.querySelector("#again").onclick = () => menu();
  }
  drawMinimap(hud);
}

function drawMinimap(hud) {
  const canvasMap = ui.querySelector("#minimap");
  if (!canvasMap) return;
  const ctx = canvasMap.getContext("2d");
  ctx.fillStyle = "#1b2428";
  ctx.fillRect(0, 0, 140, 140);
  const plot = (x, z) => [70 + x * 1.35, 70 + z * 1.35];
  if (hud.match === "domination") {
    for (const point of hud.points) {
      const [x, y] = plot(point.x, point.z);
      ctx.fillStyle = point.owner === "ally" ? "#4d8dff" : point.owner === "rival" ? "#e25b45" : "#d7c27a";
      ctx.fillRect(x - 4, y - 4, 8, 8);
      ctx.fillStyle = "#fff";
      ctx.fillText(point.id, x + 6, y + 3);
    }
  }
  for (const actor of hud.actors) {
    if (!actor.alive) continue;
    const [x, y] = plot(actor.x, actor.z);
    ctx.fillStyle = actor.name === "You" ? "#f2f2f2" : actor.team === "rival" ? "#e25b45" : "#d7c27a";
    ctx.beginPath();
    ctx.arc(x, y, actor.name === "You" ? 3.5 : 2.4, 0, Math.PI * 2);
    ctx.fill();
  }
}

match = createMatch(canvas, {
  touchMove: touch,
  onHud: paint,
});
menu();
window.__drillgg = {
  start: (mode) => begin(mode || "deathmatch"),
  hud: () => match.hud(),
};

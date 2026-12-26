import "./styles.css";
import { createOutbreak } from "./outbreak.js";
import { MAPS } from "./maps.js";

const canvas = document.getElementById("view");
const ui = document.getElementById("ui");
const touch = { x: 0, z: 0 };
let game = null;

function menu() {
  ui.innerHTML = `<section class="menu">
    <p class="kicker">Co-op campaign · bots · missions</p>
    <h1>Ztranded</h1>
    <p class="tag">Three survivors follow you. Clear each map's mission and get out.</p>
    <div class="maps">${MAPS.map((map) => `<button data-map="${map.id}"><b>${map.name}</b><span>${map.blurb}</span></button>`).join("")}</div>
    <p class="muted">WASD move, mouse look, click fire, R reload, E revive a downed bot, Shift sprint.</p>
  </section>`;
  ui.querySelectorAll("[data-map]").forEach((button) => {
    button.onclick = () => begin(button.dataset.map);
  });
}

function begin(mapId) {
  ui.innerHTML = `<div class="hud">
    <canvas id="minimap" width="140" height="140"></canvas>
    <div class="score" id="score"></div>
    <div class="mission" id="mission"></div>
    <div class="feed" id="feed"></div>
    <div class="squad" id="squad"></div>
    <div class="vitals"><b id="hp">100</b><span id="ammo"></span></div>
    <div class="prompt" id="prompt"></div>
    <div class="cross">+</div>
    <div class="touch-layer">
      <div class="stick" id="stick"><i></i></div>
      <button id="fire">Fire</button>
      <button id="use">Use</button>
    </div>
    <div class="over" id="over" hidden></div>
  </div>`;
  bindTouch();
  game.start(mapId);
}

function bindTouch() {
  const stick = ui.querySelector("#stick");
  if (!stick) return;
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
  canvas.addEventListener("pointerdown", (e) => {
    if (e.pointerType === "mouse") return;
    lookId = e.pointerId;
    lx = e.clientX;
    ly = e.clientY;
  });
  canvas.addEventListener("pointermove", (e) => {
    if (e.pointerId !== lookId) return;
    game.look(e.clientX - lx, e.clientY - ly);
    lx = e.clientX;
    ly = e.clientY;
  });
  ui.querySelector("#fire").onpointerdown = () => game.setFire(true);
  ui.querySelector("#fire").onpointerup = () => game.setFire(false);
  ui.querySelector("#use").onpointerdown = () => game.setUse(true);
  ui.querySelector("#use").onpointerup = () => game.setUse(false);
}

function paint(hud) {
  const score = ui.querySelector("#score");
  if (!score) return;
  score.textContent = `${hud.map}   ${hud.kills} kills`;
  const mission = ui.querySelector("#mission");
  mission.innerHTML = `<b>${hud.objective}</b><span>Step ${Math.min(hud.step + 1, hud.steps)} / ${hud.steps}</span>${hud.hold ? `<i style="width:${Math.round(hud.hold * 100)}%"></i>` : ""}`;
  ui.querySelector("#hp").textContent = String(Math.ceil(hud.hp));
  ui.querySelector("#ammo").textContent = hud.reload ? "RELOAD" : `${hud.mag} / ${hud.reserve}`;
  ui.querySelector("#prompt").textContent = hud.prompt;
  ui.querySelector("#feed").innerHTML = hud.feed.map((line) => `<div>${line}</div>`).join("");
  ui.querySelector("#squad").innerHTML = hud.bots.map((bot) => `<div class="${bot.down ? "down" : ""}">${bot.name} ${bot.down ? "DOWN" : Math.ceil(bot.hp)}</div>`).join("");
  drawMinimap(hud);
}

function drawMinimap(hud) {
  const map = ui.querySelector("#minimap");
  if (!map) return;
  const ctx = map.getContext("2d");
  ctx.fillStyle = "#152026";
  ctx.fillRect(0, 0, 140, 140);
  const plot = (x, z) => [70 + x * 0.7, 70 + z * 0.7];
  for (const zombie of hud.zombies) {
    const [x, y] = plot(zombie.x, zombie.z);
    ctx.fillStyle = "#7dba62";
    ctx.fillRect(x - 1, y - 1, 3, 3);
  }
  for (const bot of hud.bots) {
    const [x, y] = plot(bot.x, bot.z);
    ctx.fillStyle = bot.down ? "#c45b4a" : "#4d8dff";
    ctx.fillRect(x - 2, y - 2, 4, 4);
  }
  if (hud.goal) {
    const [x, y] = plot(hud.goal.x, hud.goal.z);
    ctx.fillStyle = "#e0b15a";
    ctx.fillRect(x - 3, y - 3, 6, 6);
  }
  const me = plot(hud.x, hud.z);
  ctx.fillStyle = "#fff";
  ctx.fillRect(me[0] - 3, me[1] - 3, 6, 6);
}

function ended(result) {
  const over = ui.querySelector("#over");
  if (!over) return;
  over.hidden = false;
  over.innerHTML = `<strong>${result.won ? "Mission complete" : "The run is over"}</strong><p>${result.map}. ${result.kills} kills. Survivors standing: ${result.bots.join(", ") || "none"}.</p><button id="again">Maps</button>`;
  over.querySelector("#again").onclick = () => menu();
}

game = createOutbreak(canvas, {
  touchMove: touch,
  onHud: paint,
  onEnd: ended,
});
menu();
window.__outbreak = {
  start: (id) => begin(id || "ward"),
  hud: () => game.hud(),
  warp: (x, z) => game.warp(x, z),
  face: (yaw) => game.face(yaw),
};

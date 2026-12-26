import "./styles.css";
import { createWorldGame } from "./match.js";
import { emptySong, playSong } from "./song.js";

const canvas = document.getElementById("view");
const ui = document.getElementById("ui");
const touch = { x: 0, z: 0 };
let game = null;
let song = emptySong();
let pocketKey = "";
const SAVE = "drillgg-life";

function loadLife() {
  try {
    return JSON.parse(localStorage.getItem(SAVE) || "null");
  } catch {
    return null;
  }
}

function menu() {
  const life = loadLife();
  ui.innerHTML = `<section class="menu">
    <p class="kicker">Chicago · open world · one life</p>
    <h1>drillgg</h1>
    <p class="tag">You hit the block with a name, $10, a Black & Mild, some Reggie dirt bud, a half-drank beer, and a Hi-Point with no clip and no ammo.</p>
    <label>Name <input id="name" maxlength="16" value="${life && life.alive ? life.name : "Rook"}" /></label>
    <button id="start">${life && life.alive ? "Continue life" : "Start a life"}</button>
    <p class="muted">WASD move, mouse look, click to try the empty gun, 1-3 to use what is in your pockets, E to crew up or open the studio. Opps can catch you. Die and that life is over.</p>
  </section>`;
  ui.querySelector("#start").onclick = () => {
    const name = ui.querySelector("#name").value.trim() || "Rook";
    const saved = life && life.alive ? { ...life, name } : null;
    begin(name, saved);
  };
}

function begin(name, saved) {
  showHud();
  game.start(name, saved);
  saveLife();
}

function studio() {
  ui.innerHTML = `<section class="menu studio">
    <p class="kicker">Song session</p>
    <h1>drillgg</h1>
    <label>Title <input id="title" maxlength="24" value="${song.title}" /></label>
    <label>Hook <input id="hook" maxlength="48" value="${song.hook}" /></label>
    <label>BPM <input id="bpm" type="number" min="120" max="160" value="${song.bpm}" /></label>
    ${["kick", "snare", "hat"].map((lane) => `<div class="lane"><b>${lane}</b>${song[lane].map((on, i) => `<button data-lane="${lane}" data-step="${i}" class="${on ? "on" : ""}"></button>`).join("")}</div>`).join("")}
    <button id="play">Play beat</button>
    <button id="save">Save song</button>
    <button id="leave">Back to the block</button>
  </section>`;
  ui.querySelectorAll("[data-lane]").forEach((button) => {
    button.onclick = () => {
      const lane = button.dataset.lane;
      const step = Number(button.dataset.step);
      song[lane][step] = !song[lane][step];
      button.classList.toggle("on", song[lane][step]);
    };
  });
  ui.querySelector("#play").onclick = () => {
    song.title = ui.querySelector("#title").value || song.title;
    song.hook = ui.querySelector("#hook").value || song.hook;
    song.bpm = Number(ui.querySelector("#bpm").value) || 142;
    playSong(song);
  };
  ui.querySelector("#save").onclick = () => {
    song.title = ui.querySelector("#title").value || song.title;
    song.hook = ui.querySelector("#hook").value || song.hook;
    song.bpm = Number(ui.querySelector("#bpm").value) || 142;
    game.saveSong(song);
    song = emptySong();
    showHud();
  };
  ui.querySelector("#leave").onclick = () => {
    game.resume();
    showHud();
  };
}

function showHud() {
  pocketKey = "";
  ui.innerHTML = `<div class="hud">
    <canvas id="minimap" width="140" height="140"></canvas>
    <div class="score" id="score"></div>
    <div class="feed" id="feed"></div>
    <div class="vitals"><b id="hp">100</b><span id="meta"></span></div>
    <div class="pockets" id="pockets"></div>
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
  ui.querySelector("#use").onclick = () => game.use();
}

function paint(hud) {
  const score = ui.querySelector("#score");
  if (!score) return;
  const gun = hud.gun.clip ? `${hud.gun.name} ${hud.gun.ammo}` : "no clip";
  score.innerHTML = `<b>${hud.name}</b><span>$${hud.cash}</span><span>Day ${hud.day}</span><span>${hud.crew.length} crew</span><span>${hud.songs} songs</span>`;
  ui.querySelector("#hp").textContent = String(Math.ceil(hud.hp));
  ui.querySelector("#meta").textContent = `ONE LIFE · ${hud.gun.name} · ${gun}`;
  ui.querySelector("#prompt").textContent = hud.prompt;
  ui.querySelector("#feed").innerHTML = hud.feed.map((line) => `<div>${line}</div>`).join("");
  const pockets = ui.querySelector("#pockets");
  const nextKey = hud.pockets.map((item) => item.id).join(",");
  if (pockets && nextKey !== pocketKey) {
    pocketKey = nextKey;
    pockets.innerHTML = `<b>Pockets</b>${hud.pockets.map((item, i) => `<button data-item="${item.id}">${i + 1}  ${item.name}</button>`).join("") || "<span>Empty</span>"}`;
    pockets.querySelectorAll("[data-item]").forEach((button) => {
      button.onclick = () => {
        game.useItem(button.dataset.item);
        saveLife();
      };
    });
  }
  drawMinimap(hud);
  if (hud.alive) saveLife(hud);
}

function saveLife(hud = game?.hud()) {
  if (!hud || !hud.alive || hud.mode === "menu") return;
  localStorage.setItem(SAVE, JSON.stringify({
    name: hud.name,
    alive: true,
    hp: hud.hp,
    cash: hud.cash,
    gun: hud.gun,
    pockets: hud.pockets,
    day: hud.day,
    dayT: hud.dayT,
    songs: hud.songList || [],
  }));
}

function drawMinimap(hud) {
  const map = ui.querySelector("#minimap");
  if (!map) return;
  const ctx = map.getContext("2d");
  ctx.fillStyle = "#152026";
  ctx.fillRect(0, 0, 140, 140);
  const plot = (x, z) => [70 + x * 0.55, 70 + z * 0.55];
  const studio = plot(hud.studio.x, hud.studio.z);
  ctx.fillStyle = "#e08a2c";
  ctx.fillRect(studio[0] - 3, studio[1] - 3, 6, 6);
  for (const who of hud.people) {
    if (!who.alive) continue;
    const [x, y] = plot(who.x, who.z);
    ctx.fillStyle = who.role === "opp" ? "#e25b45" : who.role === "joined" ? "#4d8dff" : "#d7c27a";
    ctx.fillRect(x - 2, y - 2, 4, 4);
  }
  const me = plot(hud.x, hud.z);
  ctx.fillStyle = "#fff";
  ctx.fillRect(me[0] - 3, me[1] - 3, 6, 6);
}

function died(summary) {
  localStorage.removeItem(SAVE);
  const over = ui.querySelector("#over");
  if (!over) return;
  over.hidden = false;
  over.innerHTML = `<strong>${summary.name} is out</strong><p>Lasted to day ${summary.day}. Wallet $${summary.cash}. Songs: ${summary.songs.join(", ") || "none"}. Crew: ${summary.crew.join(", ") || "none"}.</p><button id="again">New life</button>`;
  over.querySelector("#again").onclick = () => menu();
}

game = createWorldGame(canvas, {
  touchMove: touch,
  onHud: paint,
  onStudio: studio,
  onDeath: died,
});
menu();
window.__drillgg = {
  start: (name) => begin(name || "Rook"),
  hud: () => game.hud(),
  use: () => game.use(),
  useItem: (id) => game.useItem(id),
  hurt: () => game.summary(),
};

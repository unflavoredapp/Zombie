import { ACHIEVEMENTS, ACTIONS, CRAFT_CATS, CROSSHAIRS, LIGHTS, LOADOUTS, MAT_LABELS, PART_LABELS, PERKS, PLACES, RECIPE_CATS, RECIPES, SUPPLIES, SURVIVORS, levelFromXp } from "./data.js";
import { prettyCode } from "./input.js";
import { resetBinds, saveProfile } from "./store.js";

export function createUI(root, profile, handlers) {
  let screen = "title";
  let settingsTab = "display";
  let listening = null;
  let host = { mode: "escape", difficulty: "nightfall" };
  let hudState = null;
  let endState = null;
  let coach = false;
  let recipeCat = "all";
  let recipeId = "rope";
  let achieveCat = "all";
  let runTab = "inventory";
  let craftId = "padded";
  let craftCat = "armor";
  let note = "";
  let mapZoom = 1;
  let mapFocus = { x: 0, z: 0 };
  let deathLeft = 6;
  let deathTimer = 0;

  function stopDeathTimer() {
    if (deathTimer) window.clearInterval(deathTimer);
    deathTimer = 0;
  }

  function startDeathTimer() {
    stopDeathTimer();
    deathTimer = window.setInterval(() => {
      deathLeft -= 1;
      if (deathLeft <= 0) {
        stopDeathTimer();
        screen = "end";
        render();
        return;
      }
      const foot = root.querySelector(".death-foot span");
      const bar = root.querySelector(".death-bar i");
      if (foot) foot.textContent = `WATCHING THE OTHERS IN ${deathLeft} S`;
      if (bar) bar.style.width = `${Math.max(8, (deathLeft / 6) * 100)}%`;
    }, 1000);
  }

  function setScreen(name) {
    screen = name;
    listening = null;
    stopDeathTimer();
    render();
  }

  function ranked() {
    return levelFromXp(profile.xp);
  }

  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, (ch) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    }[ch]));
  }

  function topbar() {
    const r = ranked();
    return `<div class="topbar">
      <div class="skulls">${profile.skulls || 0} SKULLS</div>
      <div class="chip"><strong>${escapeHtml(profile.name)}</strong><span>Level ${r.level} · ${r.into}/${r.need} XP</span></div>
      <button class="linkish" data-go="settings">Settings</button>
    </div>`;
  }

  function sheetTabs(active) {
    const tabs = [
      ["perks", "Perks"],
      ["loadout", "Loadout"],
      ["locker", "Locker"],
      ["recipes", "Recipes"],
      ["achievements", "Achievements"],
    ];
    return `<div class="sheet-head"><div class="sheet-tabs">${tabs.map(([id, label]) => `<button data-go="${id}" class="${active === id ? "active" : ""}">${label}</button>`).join("")}</div><button class="close-x" data-go="title">×</button></div>`;
  }

  function titleScreen() {
    return `<section class="screen">
      ${topbar()}
      <p class="kicker">Co-op survival horror · 1-4 players</p>
      <h1 class="title">SURVIVE<em>THE NIGHT</em></h1>
      <p class="tag">Scavenge by day. Board up by night. Fix the car. Get out.</p>
      <div class="menu-list">
        <button class="menu-btn primary" data-act="quick">Quick Play</button>
        <button class="menu-btn" data-go="lobbies">Find Lobbies</button>
        <button class="menu-btn" data-go="host">Host Expedition</button>
        <button class="menu-btn" data-go="squad">Your Squad <small>local</small></button>
      </div>
      <div class="subnav">
        <button data-go="survivors">Survivors</button>
        <button data-go="perks">Perks</button>
        <button data-go="loadout">Loadout</button>
        <button data-go="recipes">Recipes</button>
        <button data-go="achievements">Achievements</button>
        <button data-go="locker">Locker</button>
        <button data-go="leaderboard">Leaderboard</button>
      </div>
    </section>`;
  }

  function hostScreen() {
    return `<section class="screen panel-screen">${topbar()}<div class="panel">
      <p class="kicker">Harlan Valley · Nightfall</p>
      <h2>/ HOST EXPEDITION</h2>
      <div class="row" style="margin-top:12px">
        <button class="card ${host.mode === "escape" ? "selected" : ""}" data-mode="escape"><strong>Escape</strong><span>Fix the car, cross the bridge, fly out or drive out.</span></button>
        <button class="card ${host.mode === "endless" ? "selected" : ""}" data-mode="endless"><strong>Endless Horde</strong><span>No way out. Survive wave after wave.</span></button>
        <button class="card ${host.mode === "royale" ? "selected" : ""}" data-mode="royale"><strong>Zombie Royale</strong><span>The horde starts early. Last as long as you can.</span></button>
      </div>
      <p class="muted">Difficulty</p>
      <div class="seg">${["ember", "nightfall", "blackout"].map((d) => `<button data-diff="${d}" class="${host.difficulty === d ? "active" : ""}">${d}</button>`).join("")}</div>
      <div class="backbar"><button class="ghost" data-go="title">Back</button><button class="menu-btn primary" data-act="host-start">Create and start</button></div>
    </div></section>`;
  }

  function overlay(active, body) {
    return `<section class="overlay">${topbar()}<div class="sheet">${sheetTabs(active)}<div class="sheet-body">${body}</div></div></section>`;
  }

  function survivorsScreen() {
    const cards = SURVIVORS.map((s) => `<button class="card ${profile.survivor === s.id ? "selected" : ""}" data-survivor="${s.id}"><div class="portrait"></div><strong>${s.name}</strong><span>${s.role}</span><p class="muted">${s.blurb}</p></button>`).join("");
    return `<section class="screen panel-screen">${topbar()}<div class="panel"><h2>SURVIVORS</h2><div class="cards">${cards}</div><div class="backbar"><button class="ghost" data-go="title">Back</button></div></div></section>`;
  }

  function perksScreen() {
    const cards = PERKS.map((p) => {
      const owned = profile.perks.includes(p.id);
      const locked = profile.level < p.level;
      return `<button class="card ${owned ? "selected" : ""}" data-perk="${p.id}" ${locked ? "disabled" : ""}><strong>${p.name}</strong><span>${p.branch} · level ${p.level}</span><p class="muted">${p.blurb}</p></button>`;
    }).join("");
    return overlay("perks", `<h2>PERKS</h2><p class="muted">Level ${profile.level}. Points ${profile.perkPoints}.</p><div class="cards">${cards}</div>`);
  }

  function loadoutScreen() {
    const cards = LOADOUTS.map((item) => `<button class="card ${profile.loadout === item.id ? "selected" : ""}" data-loadout="${item.id}"><strong>${item.name}</strong><p class="muted">${item.blurb}</p></button>`).join("");
    return overlay("loadout", `<h2>LOADOUT</h2><div class="cards">${cards}</div>`);
  }

  function lockerScreen() {
    const cards = LIGHTS.map((item) => `<button class="card ${profile.light === item.id ? "selected" : ""}" data-light="${item.id}" ${profile.level < item.level ? "disabled" : ""}><strong>${item.name}</strong><span>Flashlight</span></button>`).join("");
    return overlay("locker", `<h2>LOCKER</h2><div class="cards">${cards}</div>`);
  }

  function recipesScreen() {
    const learned = profile.recipes || [];
    const list = RECIPES.filter((r) => recipeCat === "all" || r.cat === recipeCat);
    const selected = RECIPES.find((r) => r.id === recipeId) || RECIPES[0];
    const known = learned.includes(selected.id);
    return overlay("recipes", `
      <div class="row"><h2>LEARNED ${learned.length} / ${RECIPES.length}</h2><span class="grow"></span><span class="skulls">${profile.skulls || 0} SKULLS</span></div>
      <div class="progress"><i style="width:${(learned.length / RECIPES.length) * 100}%"></i></div>
      <p class="muted">Learn a recipe once with skulls, then craft it in every run.</p>
      <div class="filter">${RECIPE_CATS.map(([id, label]) => `<button data-rcat="${id}" class="${recipeCat === id ? "active" : ""}">${label}</button>`).join("")}</div>
      <div class="recipe-layout">
        <div class="cards">${list.map((r) => `<button class="card ${recipeId === r.id ? "selected" : ""}" data-recipe="${r.id}"><div class="icon"></div><strong>${r.name}</strong><span>${learned.includes(r.id) ? "Learned" : r.cost}</span></button>`).join("")}</div>
        <div class="detail">
          <h2>${selected.name}</h2>
          <p class="muted">${selected.cat}</p>
          <p>${selected.blurb}</p>
          <p class="muted">Required materials</p>
          <p>${Object.entries(selected.mats).map(([k, v]) => `${v} ${k}`).join(" · ")}</p>
          <p class="muted">Made by hand, anywhere after it is learned. A workbench crafts it during a run.</p>
          <button class="gold" data-learn="${selected.id}" ${known || (profile.skulls || 0) < selected.cost ? "disabled" : ""}>${known ? "Learned" : `Learn for ${selected.cost}`}</button>
        </div>
      </div>`);
  }

  function achievementsScreen() {
    const owned = profile.achievements || [];
    const list = ACHIEVEMENTS.filter((a) => achieveCat === "all" || a.cat === achieveCat);
    const pct = Math.round((owned.length / ACHIEVEMENTS.length) * 100);
    return overlay("achievements", `
      <div class="row"><h2>UNLOCKED ${owned.length} / ${ACHIEVEMENTS.length}</h2><span class="grow"></span><span>${pct}% complete</span></div>
      <div class="progress"><i style="width:${pct}%"></i></div>
      <div class="filter">${[["all", "All"], ["progression", "Progression"], ["combat", "Combat"], ["places", "Places"], ["survival", "Survival"], ["social", "Social"]].map(([id, label]) => `<button data-acat="${id}" class="${achieveCat === id ? "active" : ""}">${label}</button>`).join("")}</div>
      <div class="achieve-grid">${list.map((a) => `<article class="achieve ${owned.includes(a.id) ? "" : "locked"}"><div class="badge"></div><div><strong>${a.name}</strong><p class="muted">${a.blurb}</p><span>${owned.includes(a.id) ? "Unlocked" : "Locked"}</span></div></article>`).join("")}</div>`);
  }

  function leaderboardScreen() {
    const rows = (profile.runs || []).map((run, i) => `<tr><td>${i + 1}</td><td>${run.mode}</td><td>${run.nights}</td><td>${run.kills}</td><td>${run.escaped ? "Escaped" : "Fell"}</td><td>${run.xp}</td></tr>`).join("");
    return `<section class="screen panel-screen">${topbar()}<div class="panel"><h2>LEADERBOARD</h2><p class="muted">Best nights ${profile.bestNights}. Best kills ${profile.bestKills}.</p><table><thead><tr><th>#</th><th>Mode</th><th>Nights</th><th>Kills</th><th>End</th><th>XP</th></tr></thead><tbody>${rows || `<tr><td colspan="6">No expeditions yet.</td></tr>`}</tbody></table><div class="backbar"><button class="ghost" data-go="title">Back</button></div></div></section>`;
  }

  function squadScreen() {
    return `<section class="screen panel-screen">${topbar()}<div class="panel"><h2>YOUR SQUAD</h2><p class="muted">Your survivor stays on this device. A friend can open the same page and run their own valley.</p><label>Name <input id="player-name" maxlength="18" value="${escapeHtml(profile.name)}" /></label><div class="backbar"><button class="ghost" data-go="title">Back</button></div></div></section>`;
  }

  function lobbiesScreen() {
    return `<section class="screen panel-screen">${topbar()}<div class="panel"><h2>FIND LOBBIES</h2><p class="muted">No expeditions are listed from other devices. Quick Play starts a local run.</p><button class="menu-btn primary" data-act="quick">Quick Play</button><div class="backbar"><button class="ghost" data-go="title">Back</button></div></div></section>`;
  }

  function settingRow(label, help, control) {
    return `<div class="setting"><div><strong>${label}</strong><p>${help}</p></div><div>${control}</div></div>`;
  }
  function seg(name, value, options) {
    return `<div class="seg">${options.map((opt) => `<button data-set="${name}" data-val="${opt.id}" class="${String(value) === String(opt.id) ? "active" : ""}">${opt.label}</button>`).join("")}</div>`;
  }

  function settingsBody() {
    const s = profile.settings;
    if (settingsTab === "display") {
      return [
        settingRow("Quality", "Shadows, trees, and view distance.", seg("quality", s.quality, [{ id: "low", label: "Low" }, { id: "medium", label: "Medium" }, { id: "high", label: "High" }, { id: "ultra", label: "Ultra" }])),
        settingRow("Field of view", "Wider shows more of the valley.", `<input data-range="fov" type="range" min="60" max="95" value="${s.fov}" /> ${s.fov}`),
        settingRow("Render scale", "Lower this if the phone runs warm.", `<input data-range="renderScale" type="range" min="0.6" max="1" step="0.05" value="${s.renderScale}" />`),
        settingRow("Film grain", "Picture noise over the night.", `<input data-range="grain" type="range" min="0" max="0.7" step="0.05" value="${s.grain}" />`),
        settingRow("Shadows", "Off is kinder to iPhone Safari.", seg("shadows", s.shadows ? "on" : "off", [{ id: "off", label: "Off" }, { id: "on", label: "On" }])),
      ].join("");
    }
    if (settingsTab === "audio") {
      return [
        settingRow("Master", "Overall volume.", `<input data-range="master" type="range" min="0" max="1" step="0.01" value="${s.master}" />`),
        settingRow("Music", "Night drone.", `<input data-range="music" type="range" min="0" max="1" step="0.01" value="${s.music}" />`),
        settingRow("Effects", "Shots, steps, and boards.", `<input data-range="effects" type="range" min="0" max="1" step="0.01" value="${s.effects}" />`),
      ].join("");
    }
    if (settingsTab === "controls") {
      return `
        ${settingRow("Touch controls", "Auto turns them on for a phone. On keeps them visible. Off hides them.", seg("touch", s.touch, [{ id: "auto", label: "Auto" }, { id: "on", label: "On" }, { id: "off", label: "Off" }]))}
        ${settingRow("Touch look speed", "How far the view turns when you drag.", `<input data-range="touchLook" type="range" min="0.4" max="2.2" step="0.05" value="${s.touchLook}" /> ${Number(s.touchLook).toFixed(2)}`)}
        ${settingRow("Button size", "Larger buttons are easier to hit.", `<input data-range="buttonSize" type="range" min="0.8" max="1.4" step="0.05" value="${s.buttonSize}" />`)}
        ${settingRow("Left-handed", "Moves the stick and buttons.", seg("leftHanded", s.leftHanded ? "on" : "off", [{ id: "off", label: "Right" }, { id: "on", label: "Left" }]))}
        ${settingRow("Mouse sensitivity", "Desktop look speed.", `<input data-range="sensitivity" type="range" min="0.3" max="2.5" step="0.05" value="${s.sensitivity}" />`)}
        ${settingRow("Aim sensitivity", "Look speed while aiming.", `<input data-range="aimSensitivity" type="range" min="0.2" max="2" step="0.05" value="${s.aimSensitivity}" />`)}
        ${settingRow("Invert look", "Flip vertical look.", seg("invertY", s.invertY ? "on" : "off", [{ id: "off", label: "Off" }, { id: "on", label: "On" }]))}
        <div class="seg">${CROSSHAIRS.map((c) => `<button data-set="crosshair" data-val="${c.id}" class="${s.crosshair === c.id ? "active" : ""}">${c.name}</button>`).join("")}</div>`;
    }
    if (settingsTab === "keys") {
      let group = "";
      const rows = [];
      for (const action of ACTIONS) {
        if (action.group !== group) {
          group = action.group;
          rows.push(`<h3>${group}</h3>`);
        }
        const pair = s.binds[action.id] || ["", ""];
        rows.push(`<span>${action.label}</span><button class="keycap ${listening === action.id + ":0" ? "listening" : ""}" data-bind="${action.id}" data-slot="0">${prettyCode(pair[0])}</button><button class="keycap ${listening === action.id + ":1" ? "listening" : ""}" data-bind="${action.id}" data-slot="1">${prettyCode(pair[1])}</button>`);
      }
      return `<p class="muted">Click a key, then press the new key. Esc cancels. Backspace clears.</p><div class="bind-grid">${rows.join("")}</div><div class="backbar"><button class="ghost" data-act="reset-binds">Reset keys</button></div>`;
    }
    return `<p class="muted">Best nights ${profile.bestNights}. Best kills ${profile.bestKills}. Skulls ${profile.skulls || 0}.</p>`;
  }

  function settingsScreen() {
    const tabs = [["display", "Display"], ["audio", "Audio"], ["controls", "Mouse, aim, and touch"], ["keys", "Keys"], ["record", "Your record"]];
    return `<section class="screen panel-screen"><div class="panel">
      <div class="row"><h2>SETTINGS</h2><span class="grow"></span><button class="linkish" data-act="close-settings">Close</button></div>
      <div class="settings-tabs">${tabs.map(([id, label]) => `<button data-tab="${id}" class="${settingsTab === id ? "active" : ""}">${label}</button>`).join("")}</div>
      ${settingsBody()}
      <div class="backbar"><button class="ghost" data-act="close-settings">Back</button><button class="gold" data-act="close-settings">Done</button></div>
    </div></section>`;
  }

  function loadingScreen() {
    return `<section class="load-screen"><div><div class="mode">ESCAPE</div><h1>HARLAN VALLEY</h1><p>The island the car broke down on.</p></div>
      <div class="load-tip"><strong>SHAPING THE LAND</strong><p>Tip: Starting the engine wakes the valley.</p></div></section>`;
  }

  function compassHtml(yaw) {
    const deg = ((-yaw * 180) / Math.PI + 360) % 360;
    const bits = [];
    for (let at = 0; at < 360; at += 15) {
      let delta = at - deg;
      if (delta > 180) delta -= 360;
      if (delta < -180) delta += 360;
      const x = 50 + delta * 1.15;
      if (x < -4 || x > 104) continue;
      const cardinal = { 0: "N", 45: "NE", 90: "E", 135: "SE", 180: "S", 225: "SW", 270: "W", 315: "NW" }[at];
      bits.push(`<span class="${cardinal ? "card" : "tick"}" style="left:${x}%">${cardinal || at}</span>`);
    }
    bits.push(`<i class="you-mark" style="left:50%">You</i>`);
    return bits.join("");
  }

  function clock(sec) {
    const s = Math.max(0, Math.floor(sec || 0));
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
  }

  function partIcons(parts) {
    return Object.keys(PART_LABELS).map((id) => `<span class="part ${parts && parts[id] ? "got" : ""}" title="${PART_LABELS[id]}"></span>`).join("");
  }

  function weaponLabel(h) {
    if (h.downed) return "UNARMED";
    if (h.weapon === "rifle") return "RIFLE";
    if (h.weapon === "pistol") return "PISTOL";
    return "KNIFE";
  }

  function ammoLabel(h) {
    if (h.downed) return "";
    if (h.weapon === "rifle") return `${h.rifleMag || 0} / ${h.rifleReserve || 0}`;
    if (h.weapon === "pistol") return `${h.mag || 0} / ${h.reserve || 0}`;
    return "Melee";
  }

  function hudScreen() {
    const h = hudState || {};
    const hp = Math.max(0, Math.min(100, ((h.health || 0) / (h.maxHealth || 100)) * 100));
    const nightfall = h.phase === "day" ? h.remain || 0 : 0;
    const arc = h.phase === "day" ? Math.max(0, Math.min(1, nightfall / 70)) : 0;
    return `<div class="hud ${h.downed ? "is-down" : ""}">
      <div class="perf" id="perf-line">${(h.map && h.map.x ? h.map.x : 0).toFixed(0)}, ${(h.map && h.map.z ? h.map.z : 0).toFixed(0)}</div>
      <div class="compass" id="compass">${compassHtml(h.yaw || 0)}</div>
      <div class="minimap-wrap"><canvas id="minimap" width="180" height="180"></canvas><b class="north-tag">N</b></div>
      <div class="objective-card">
        <div class="obj-head"><strong>ESCAPE</strong><span id="car-count">${h.carCount || 0}/7</span></div>
        <p id="obj-text">${escapeHtml(h.objective || "Scavenge and find the car supplies before dark.")}</p>
        <div class="part-row" id="part-row">${partIcons(h.carParts)}</div>
        <p class="muted" id="bridge-line">Then drive over the old bridge to the airfield.</p>
      </div>
      <div class="day-card">
        <div class="night-arc"><i id="night-arc" style="width:${Math.round(arc * 100)}%"></i></div>
        <b id="day-label">${h.phase === "night" ? "NIGHT" : "DAY"} ${h.dayIndex || 1}</b>
        <div id="nightfall">${h.phase === "day" ? `NIGHTFALL IN ${clock(nightfall)}` : `DAWN IN ${clock(h.remain || 0)}`}</div>
        <div class="muted" id="skull-line">${h.skulls || 0} SKULLS · ${h.bandages || 0} BANDAGES</div>
      </div>
      <div class="day-banner" id="day-banner" ${h.banner ? "" : "hidden"}><h2 id="banner-day">${(h.phase || "day").toUpperCase()} ${h.dayIndex || 1}</h2><p id="banner-msg">${escapeHtml(h.message || "")}</p></div>
      <div class="crosshair ${h.crosshair || "classic"} ${h.hit ? "hit" : ""} ${h.hitKind === "kill" ? "kill" : ""}"></div>
      <div class="kill-skull ${h.killSkull ? "show" : ""}" aria-hidden="true"><svg viewBox="0 0 64 64"><path fill="#ff2f28" d="M32 4c-13 0-22 10-22 22 0 8 4 14 9 18v7h7v-5h4v5h4v-5h4v5h7v-7c5-4 9-10 9-18C54 14 45 4 32 4zM23 29a5 5 0 1 1 0-10 5 5 0 0 1 0 10zm18 0a5 5 0 1 1 0-10 5 5 0 0 1 0 10zM24 42h16l-3 8H27z"/></svg></div>
      <div class="loot-toast ${h.toast ? "show" : ""}" id="loot-toast">${escapeHtml(h.toast || "")}</div>
      <div class="prompt" id="prompt-line" ${h.prompt ? "" : "hidden"}>${escapeHtml(h.prompt || "")}<br><span class="muted">Hold Use</span></div>
      ${h.downed ? `<div class="downed"><div class="down-ring" id="bleed-num">${clock(h.bleed || 0)}</div><h2>YOU'RE DOWN</h2><p id="down-dist">Bleedout <span id="bleed-left">${Math.max(0, h.bleed || 0).toFixed(0)}</span>s</p><div class="down-actions"><button data-act="radio">Radio</button><button data-act="ping">Ping</button></div><p class="muted">Crawl: pistol only</p><button class="give" data-act="give-up">Give up</button></div>` : ""}
      <div class="vitals">
        <div class="vital-row"><span id="hp-num">+ ${Math.round(h.health || 0)}</span><div class="bar hp"><i id="hp-bar" style="width:${hp}%"></i></div></div>
        <div class="vital-row"><span class="ammo-mini" id="side-ammo">${h.reserve || 0}</span><div class="bar stam"><i id="stam-bar" style="width:${h.stamina || 0}%"></i></div></div>
        <div class="muted" id="stam-num">Armor ${Math.round(h.armor || 0)}</div>
      </div>
      <div class="weapon-card">
        <div class="gun-sil ${h.weapon || "knife"}" id="gun-sil"></div>
        <b id="weapon-name">${weaponLabel(h)}</b>
        <div id="ammo-line">${ammoLabel(h)}</div>
        <div class="slots"><span class="${h.weapon === "knife" ? "on" : ""}">1</span><span class="${h.weapon === "pistol" ? "on" : ""}">2</span><span class="${h.weapon === "rifle" ? "on" : ""}">3</span></div>
      </div>
      <button class="scrap-chip" data-act="open-supplies">Scrap Metal <b id="scrap-count">${h.scrap || 0}</b></button>
      <div class="hud-actions"><button data-act="open-inv">Inventory</button><button data-act="open-map">Map</button><button data-act="open-supplies">Supplies</button></div>
    </div>`;
  }

  function drawMinimap(h) {
    const canvas = root.querySelector("#minimap");
    if (!canvas || !h || !h.map) return;
    const ctx = canvas.getContext("2d");
    const w = canvas.width;
    ctx.clearRect(0, 0, w, w);
    ctx.fillStyle = "#d7c49a";
    ctx.beginPath();
    ctx.arc(w / 2, w / 2, w / 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(90,70,40,0.35)";
    ctx.stroke();
    const scale = 1.35;
    const plot = (x, z, color, r) => {
      const px = w / 2 + (x - h.map.x) * scale;
      const py = w / 2 + (z - h.map.z) * scale;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fill();
    };
    plot(7.2, 9.5, "#d7c39a", 3);
    plot(0, -10, "#c4a078", 3);
    for (const item of h.map.loot || []) plot(item.x, item.z, item.kind in PART_LABELS ? "#e23b32" : "#efe6d6", item.kind in PART_LABELS ? 2.4 : 1.6);
    for (const z of h.map.zombies || []) plot(z.x, z.z, "#e23b32", 2.2);
    if (h.map.waypoint) plot(h.map.waypoint.x, h.map.waypoint.z, "#7dcea0", 3);
    if (h.map.ping) plot(h.map.ping.x, h.map.ping.z, "#f0d27a", 3);
    ctx.save();
    ctx.translate(w / 2, w / 2);
    ctx.rotate(-h.map.yaw);
    ctx.fillStyle = "#1d4e89";
    ctx.beginPath();
    ctx.moveTo(0, -6);
    ctx.lineTo(4, 5);
    ctx.lineTo(-4, 5);
    ctx.fill();
    ctx.restore();
  }

  function runCatOf(recipe) {
    if (recipe.runCat) return recipe.runCat;
    if (recipe.cat === "melee") return "weapons";
    if (recipe.cat === "firearms") return "ammo";
    if (recipe.cat === "healing") return "meds";
    return "utility";
  }

  function craftList() {
    return RECIPES.filter((r) => {
      const known = (profile.recipes || []).includes(r.id) || r.id === "padded" || r.id === "pack" || r.id === "kevlar";
      if (!known) return false;
      return craftCat === "all" || runCatOf(r) === craftCat;
    });
  }

  function inventoryScreen() {
    const inv = handlers.inventory ? handlers.inventory() : {};
    const h = hudState || {};
    const nightfall = h.phase === "day" ? h.remain || 0 : 0;
    const recipe = RECIPES.find((r) => r.id === craftId) || RECIPES.find((r) => r.id === "padded") || RECIPES[0];
    const slots = [
      ["knife", "Knife", "1", inv.weapon === "knife"],
      ["pistol", "Pistol", "2", inv.weapon === "pistol"],
      ["rifle", inv.hasRifle ? "Rifle" : "Empty", "3", inv.weapon === "rifle"],
      ["", "Empty", "4", false],
      ["", "Armor", "", (inv.armor || 0) > 0],
      ["", inv.pack ? "Pack" : "Empty", "", !!inv.pack],
    ];
    const bag = [
      ["Bandage", inv.bandages || 0],
      ["Cloth", inv.cloth || 0],
      ["Duct Tape", inv.tape || 0],
      ["Leather", inv.leather || 0],
      ["Wood", inv.wood || 0],
      ["Scrap", inv.scrap || 0],
      ["Fuel", inv.fuel || 0],
      ["Ammo", inv.reserve || 0],
      ["Rope", inv.rope || 0],
      ["Powder", inv.powder || 0],
    ].filter(([, n]) => n > 0);
    while (bag.length < (inv.pack ? 24 : 16)) bag.push(["", 0]);
    const body = runTab === "map" ? mapBody() : runTab === "achievements" ? achievementsBody() : runTab === "perks" ? perksBody() : runTab === "crafting" ? craftBody(inv, recipe) : `
      <div class="pack-layout">
        <div>
          <h2>EQUIPPED GEAR</h2>
          <div class="gear-row">${slots.map(([slot, name, key, on]) => `<button class="gear ${on ? "on" : ""}" data-equip="${slot}"><span>${key}</span><strong>${name}</strong></button>`).join("")}</div>
          <p class="muted">Quick use · Bandages ${inv.bandages || 0}</p>
          <h2>BACKPACK ${bag.filter(([, n]) => n > 0).length} / ${inv.pack ? 24 : 16}</h2>
          <div class="bag pack-grid">${bag.map(([name, n]) => `<div class="bag-slot ${name ? "" : "empty"}"><span>${name}</span><b>${n || ""}</b></div>`).join("")}</div>
          <p class="muted">+10 slots with a backpack · craft one at a workbench</p>
        </div>
        ${craftBody(inv, recipe)}
      </div>`;
    return `<section class="overlay run-sheet pack-screen">
      <div class="pack-top">
        <div class="sheet-tabs">
          ${[["inventory", "Inventory"], ["crafting", "Crafting"], ["perks", "Perks"], ["map", "Map"], ["achievements", "Achievements"]].map(([id, label]) => `<button data-run="${id}" class="${runTab === id ? "active" : ""}">${label}</button>`).join("")}
        </div>
        <div class="pack-meta"><b>${h.phase === "night" ? "NIGHT" : "DAY"} ${h.dayIndex || 1}</b><span>${h.phase === "day" ? `NIGHTFALL IN ${clock(nightfall)}` : `DAWN IN ${clock(h.remain || 0)}`}</span><span>${inv.skulls || 0} skulls</span><button class="close-x" data-act="resume">×</button></div>
      </div>
      <div class="pack-body">${body}</div>
      <div class="pack-foot muted">Double-click use / equip · I inventory · M map · Esc close</div>
    </section>`;
  }

  function perksBody() {
    const owned = profile.perks || [];
    return `<div class="cards">${PERKS.map((p) => `<article class="card ${owned.includes(p.id) ? "selected" : ""}"><strong>${p.name}</strong><span>${p.branch}</span><p class="muted">${p.blurb}</p></article>`).join("")}</div>`;
  }

  function craftBody(inv, recipe) {
    const locked = recipe.id === "kevlar" && !(profile.recipes || []).includes("kevlar");
    const missing = Object.entries(recipe.mats).filter(([k, v]) => (inv[k] || 0) < v);
    const benchOk = !recipe.bench || inv.nearBench;
    return `<div class="craft-pane">
      <div class="craft-head"><h2>CRAFTING</h2><span class="${benchOk ? "muted" : "warn"}">${benchOk ? "Workbench nearby" : "No workbench or campfire nearby"}</span></div>
      <div class="filter">${CRAFT_CATS.map(([id, label]) => `<button data-ccat="${id}" class="${craftCat === id ? "active" : ""}">${label}</button>`).join("")}</div>
      <div class="craft-split">
        <div class="craft-list">${craftList().map((r) => `<button class="craft-row ${craftId === r.id ? "selected" : ""}" data-craftpick="${r.id}"><strong>${r.name}</strong>${r.id === "kevlar" && !(profile.recipes || []).includes("kevlar") ? `<span>${r.cost}</span>` : ""}</button>`).join("")}</div>
        <div class="detail craft-detail">
          <p class="kicker">${(recipe.runCat || recipe.cat || "").toUpperCase()}</p>
          <h2>${recipe.name}</h2>
          <p class="muted">${recipe.bench ? "Armor at a workbench" : "Made by hand"}</p>
          <p>${recipe.blurb}</p>
          <p class="muted">Required materials</p>
          ${Object.entries(recipe.mats).map(([k, v]) => `<p class="${(inv[k] || 0) < v ? "warn" : ""}">${MAT_LABELS[k] || k} <b>${inv[k] || 0} / ${v}</b></p>`).join("")}
          ${missing.map(([k]) => `<p class="warn">Missing ${MAT_LABELS[k] || k}</p>`).join("")}
          ${recipe.bench && !benchOk ? `<p class="warn">Requires a nearby workbench</p>` : ""}
          ${locked ? `<p class="warn">Locked · learn for ${recipe.cost} skulls</p>` : ""}
          <div class="craft-actions">
            <button class="ghost" data-track="${recipe.id}">Track</button>
            <button class="gold" data-craft="${recipe.id}" ${locked || missing.length || !benchOk ? "disabled" : ""}>Craft</button>
          </div>
          <p class="muted">${escapeHtml(note)}</p>
        </div>
      </div>
    </div>`;
  }

  function achievementsBody() {
    const owned = profile.achievements || [];
    return `<div class="achieve-grid">${ACHIEVEMENTS.map((a) => `<article class="achieve ${owned.includes(a.id) ? "" : "locked"}"><div class="badge"></div><div><strong>${a.name}</strong><p class="muted">${a.blurb}</p></div></article>`).join("")}</div>`;
  }

  function distTo(h, x, z) {
    if (!h.map) return 0;
    return Math.round(Math.hypot(x - h.map.x, z - h.map.z));
  }

  function mapBody() {
    const h = hudState || {};
    const parts = h.carParts || {};
    const count = h.carCount || 0;
    const leads = PLACES.filter((p) => p.kind === "lead" || p.kind === "car").map((p) => ({ ...p, dist: distTo(h, p.x, p.z) })).sort((a, b) => a.dist - b.dist);
    return `<div class="map-layout">
      <div class="map-pane">
        <canvas id="bigmap" width="560" height="560"></canvas>
        <div class="map-tools">
          <button data-act="map-in">+</button>
          <button data-act="map-out">−</button>
          <button data-act="map-me">Back to me</button>
        </div>
      </div>
      <div class="map-side">
        <h2>HARLAN VALLEY</h2>
        <div class="car-line"><strong>THE CAR</strong><span>${count} / 7</span></div>
        <div class="part-row big">${Object.entries(PART_LABELS).map(([id, label]) => `<span class="part ${parts[id] ? "got" : ""}" title="${label}"><i></i><em>${label}</em></span>`).join("")}</div>
        <h3>LEADS · NEAREST FIRST</h3>
        <div class="lead-list">${leads.map((lead) => `<button class="lead" data-lead="${lead.id}"><strong>${lead.name}</strong><span>${lead.sub}</span><b>${lead.dist} m</b></button>`).join("")}</div>
        <h3>BRING THEM TO THE CAR</h3>
        <button class="lead" data-lead="car"><strong>Your Car</strong><span>The Breakdown</span><b>${distTo(h, 7.2, 9.5)} m</b></button>
        <h3>SURVIVORS · 1 UP</h3>
        <p>${escapeHtml(profile.name)} · ${distTo(h, h.map ? h.map.x : 0, h.map ? h.map.z : 0)} m</p>
        <div class="map-key muted">You · Survivor · Supply on the ground · Car part · Waypoint · Workbench · Pings · danger · loot</div>
      </div>
    </div>`;
  }

  function mapPoint(canvas, x, z) {
    const scale = 5.2 * mapZoom;
    return {
      px: canvas.width / 2 + (x - mapFocus.x) * scale,
      py: canvas.height / 2 + (z - mapFocus.z) * scale,
    };
  }

  function drawBigMap() {
    const canvas = root.querySelector("#bigmap");
    const h = hudState;
    if (!canvas || !h || !h.map) return;
    const ctx = canvas.getContext("2d");
    const w = canvas.width;
    const hgt = canvas.height;
    ctx.fillStyle = "#d7c49a";
    ctx.fillRect(0, 0, w, hgt);
    ctx.fillStyle = "#cbb892";
    for (let i = 0; i < 180; i++) ctx.fillRect((i * 47) % w, (i * 91) % hgt, 2, 2);
    ctx.strokeStyle = "rgba(90,70,40,0.28)";
    ctx.lineWidth = 1;
    for (let i = 0; i <= 8; i++) {
      const p = 28 + i * ((w - 56) / 8);
      ctx.beginPath(); ctx.moveTo(p, 24); ctx.lineTo(p, hgt - 18); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(24, p); ctx.lineTo(w - 18, p); ctx.stroke();
    }
    ctx.fillStyle = "#5a4630";
    ctx.font = "12px sans-serif";
    "ABCDEFGH".split("").forEach((letter, i) => ctx.fillText(letter, 40 + i * ((w - 70) / 8), 16));
    for (let i = 1; i <= 8; i++) ctx.fillText(String(i), 8, 40 + (i - 1) * ((hgt - 60) / 8));

    ctx.strokeStyle = "#8d7350";
    ctx.lineWidth = 6;
    const roadA = mapPoint(canvas, 8, -28);
    const roadB = mapPoint(canvas, 8, 30);
    ctx.beginPath(); ctx.moveTo(roadA.px, roadA.py); ctx.lineTo(roadB.px, roadB.py); ctx.stroke();
    const railA = mapPoint(canvas, -30, 2);
    const railB = mapPoint(canvas, 30, 2);
    ctx.strokeStyle = "#6d5a40";
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(railA.px, railA.py); ctx.lineTo(railB.px, railB.py); ctx.stroke();

    ctx.fillStyle = "#6f8eaa";
    const water = mapPoint(canvas, 34, 28);
    ctx.beginPath();
    ctx.ellipse(water.px, water.py, 70 * mapZoom, 46 * mapZoom, 0.4, 0, Math.PI * 2);
    ctx.fill();

    const mark = (x, z, color, label) => {
      const p = mapPoint(canvas, x, z);
      ctx.fillStyle = color;
      ctx.fillRect(p.px - 5, p.py - 5, 10, 10);
      if (label && mapZoom > 0.85) {
        ctx.fillStyle = "#3a2c1c";
        ctx.font = "11px sans-serif";
        ctx.fillText(label, p.px + 8, p.py + 4);
      }
    };
    for (const place of PLACES) mark(place.x, place.z, place.kind === "car" ? "#333" : "#5a4330", place.name.replace("Search ", ""));
    for (const item of h.map.loot || []) {
      const p = mapPoint(canvas, item.x, item.z);
      ctx.fillStyle = item.kind in PART_LABELS ? "#a33" : "#efe6d6";
      ctx.beginPath(); ctx.arc(p.px, p.py, 3, 0, Math.PI * 2); ctx.fill();
    }
    if (h.map.waypoint) mark(h.map.waypoint.x, h.map.waypoint.z, "#2e8b57", "Waypoint");
    const you = mapPoint(canvas, h.map.x, h.map.z);
    ctx.fillStyle = "#c0392b";
    ctx.beginPath(); ctx.arc(you.px, you.py, 6, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#3a2c1c";
    ctx.fillText("You", you.px + 8, you.py - 6);

    if (!canvas.dataset.bound) {
      canvas.dataset.bound = "1";
      canvas.addEventListener("click", (ev) => {
        const rect = canvas.getBoundingClientRect();
        const px = ((ev.clientX - rect.left) / rect.width) * canvas.width;
        const py = ((ev.clientY - rect.top) / rect.height) * canvas.height;
        const scale = 5.2 * mapZoom;
        const x = mapFocus.x + (px - canvas.width / 2) / scale;
        const z = mapFocus.z + (py - canvas.height / 2) / scale;
        if (handlers.waypoint) handlers.waypoint({ x, z });
        if (hudState && hudState.map) hudState.map.waypoint = { x, z };
        drawBigMap();
      });
      canvas.addEventListener("wheel", (ev) => {
        ev.preventDefault();
        mapZoom = Math.max(0.7, Math.min(2.4, mapZoom + (ev.deltaY < 0 ? 0.15 : -0.15)));
        drawBigMap();
      }, { passive: false });
    }
  }

  function suppliesScreen() {
    return `<div class="modal"><div class="panel"><h2>SUPPLIES</h2><p class="muted">${profile.skulls || 0} skulls</p><div class="supply-list">${SUPPLIES.map((s) => `<button data-buy="${s.id}"><span>${s.name}<br><small>${s.blurb}</small></span><b>${s.cost}</b></button>`).join("")}</div><p class="muted">${escapeHtml(note)}</p><button class="gold" data-act="resume">Close</button></div></div>`;
  }

  function pauseModal() {
    return `<div class="modal"><div class="panel"><h2>PAUSED</h2><div class="menu-list"><button class="menu-btn primary" data-act="resume">Resume</button><button class="menu-btn" data-act="open-inv">Inventory</button><button class="menu-btn" data-go="settings">Settings</button><button class="menu-btn" data-act="abandon">Leave run</button></div></div></div>`;
  }

  function endModal() {
    const e = endState || {};
    if (!e.escaped) {
      const mins = Math.floor((e.seconds || 0) / 60);
      const secs = String((e.seconds || 0) % 60).padStart(2, "0");
      const killXp = (e.kills || 0) * 6;
      const nightXp = (e.nights || 0) * 40;
      return `<section class="summary-screen">
        <div class="summary-top">
          <div><p class="kicker">GAME OVER · DAY ${e.day || e.nights || 1}</p><h1>EVERYONE DIED</h1><p>Every survivor has fallen.</p></div>
          <div class="summary-stats"><div><b>${e.nights || 0}</b><span>NIGHTS SURVIVED</span></div><div><b>${e.kills || 0}</b><span>TEAM KILLS</span></div><div><b>${mins}:${secs}</b><span>RUN TIME</span></div></div>
        </div>
        <div class="body-count"><span>TEAM BODY COUNT</span><span>${e.kills || 0} KILLS TOGETHER</span></div>
        <div class="body-row"><span>${escapeHtml(profile.name)}</span><span>You</span><b>${e.kills || 0}</b></div>
        <div class="summary-cols">
          <div>
            <p class="kicker">YOUR RUN</p>
            <b class="big-n">${e.nights || 0}</b><span> nights survived</span>
            <p>${e.kills || 0} kills · ${e.damage || 0} damage taken · best ${e.headshots || 0} headshots</p>
            <div class="night-bars">${[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => `<i class="${n < (e.nights || 0) ? "on" : ""}"></i>`).join("")}</div>
          </div>
          <div>
            <p class="kicker">EARNED · THIS RUN</p>
            <p><b class="big-n">+${e.xp || 0}</b> XP</p><p><b class="big-n">${e.skulls || 0}</b> SKULLS</p>
            <p>Nights <b>+${nightXp}</b></p>
            <p>Kills <b>+${killXp}</b> · Headshots <b>+${(e.headshots || 0) * 2}</b></p>
          </div>
          <div class="dead-card">
            <p class="kicker">THE DEAD</p>
            <div class="walker-face" aria-hidden="true"></div>
            <p class="muted">YOU LAST FELL TO · DAY ${e.day || 1}</p>
            <h2>WALKER</h2>
            <p>Slow and clumsy on its own, deadly in a crowd. Go for the head.</p>
          </div>
        </div>
        <div class="summary-foot">
          <span class="muted">Next run starts on its own from the menu. Game over starts on its own.</span>
          <button class="ghost" data-act="invite">Invite</button>
          <button class="gold" data-go="title">Leave game</button>
        </div>
      </section>`;
    }
    return `<div class="modal"><div class="panel"><h2>YOU GOT OUT</h2><p>Nights ${e.nights || 0} · Kills ${e.kills || 0} · XP ${e.xp || 0}</p><button class="gold" data-go="title">Back to menu</button></div></div>`;
  }

  function deathFlash() {
    const e = endState || {};
    return `<div class="modal death"><div class="panel death-card">
      <h2>YOU DIED</h2>
      <div class="death-row"><div class="walker-face" aria-hidden="true"></div><div><p class="kicker">KILLED BY</p><h3>WALKER</h3><p class="muted">${escapeHtml(e.killer || "Walker")}</p></div></div>
      <p class="kicker">NEXT TIME</p>
      <p>Slow and clumsy on its own, deadly in a crowd. Go for the head, or shoot its legs to trip it or leave it crawling.</p>
      <div class="death-bar"><i style="width:${Math.max(8, (deathLeft / 6) * 100)}%"></i></div>
      <p class="death-foot"><span>WATCHING THE OTHERS IN ${deathLeft} S</span><span>THE NEXT DAWN BRINGS YOU BACK</span></p>
      <button class="gold" data-act="show-summary">Continue</button>
    </div></div>`;
  }

  function coachModal() {
    return `<div class="modal"><div class="panel"><h2>CONTROLS</h2><p>On iPhone, turn sideways. Drag the left side to walk and the right side to look. Fire, aim, reload, jump, crouch, use, and light sit on the buttons. Inventory and Map are on the HUD, or I and M.</p><button class="gold" data-act="coach-done">Start</button></div></div>`;
  }

  function render() {
    document.documentElement.style.setProperty("--grain", String(profile.settings.grain ?? 0.3));
    let html = "";
    if (screen === "title") html = titleScreen();
    else if (screen === "host") html = hostScreen();
    else if (screen === "survivors") html = survivorsScreen();
    else if (screen === "perks") html = perksScreen();
    else if (screen === "loadout") html = loadoutScreen();
    else if (screen === "locker") html = lockerScreen();
    else if (screen === "recipes") html = recipesScreen();
    else if (screen === "achievements") html = achievementsScreen();
    else if (screen === "leaderboard") html = leaderboardScreen();
    else if (screen === "squad") html = squadScreen();
    else if (screen === "lobbies") html = lobbiesScreen();
    else if (screen === "settings") html = settingsScreen();
    else if (screen === "loading") html = loadingScreen();
    else if (screen === "hud") html = hudScreen();
    else if (screen === "pause") html = hudScreen() + pauseModal();
    else if (screen === "inventory") html = hudScreen() + inventoryScreen();
    else if (screen === "supplies") html = hudScreen() + suppliesScreen();
    else if (screen === "died") html = deathFlash();
    else if (screen === "end") html = endModal();
    if (coach) html += coachModal();
    root.innerHTML = html;
    root.style.pointerEvents = screen === "loading" ? "none" : "auto";
    if (screen === "hud" || screen === "pause" || screen === "died") drawMinimap(hudState);
    if (screen === "inventory") {
      drawMinimap(hudState);
      drawBigMap();
    }
    const name = root.querySelector("#player-name");
    if (name) name.addEventListener("change", () => {
      profile.name = name.value.trim().slice(0, 18) || "Survivor";
      saveProfile(profile);
    });
  }

  function setText(id, value) {
    const node = root.querySelector(id);
    if (node) node.textContent = value;
  }

  function paintHud() {
    const hud = root.querySelector(".hud");
    if (!hud || !hudState) {
      render();
      return;
    }
    const h = hudState;
    const down = root.querySelector(".downed");
    if (!!h.downed !== !!down) {
      render();
      return;
    }
    const compass = root.querySelector("#compass");
    if (compass) compass.innerHTML = compassHtml(h.yaw || 0);
    drawMinimap(h);
    const nightfall = h.phase === "day" ? h.remain || 0 : 0;
    setText("#car-count", `${h.carCount || 0}/7`);
    setText("#obj-text", h.objective || "");
    setText("#perf-line", `${h.map ? h.map.x.toFixed(0) : 0}, ${h.map ? h.map.z.toFixed(0) : 0}`);
    setText("#day-label", `${h.phase === "night" ? "NIGHT" : "DAY"} ${h.dayIndex || 1}`);
    setText("#nightfall", h.phase === "day" ? `NIGHTFALL IN ${clock(nightfall)}` : `DAWN IN ${clock(h.remain || 0)}`);
    setText("#skull-line", `${h.skulls || 0} SKULLS · ${h.bandages || 0} BANDAGES`);
    setText("#banner-day", `${(h.phase || "day").toUpperCase()} ${h.dayIndex || 1}`);
    setText("#banner-msg", h.message || "");
    const banner = root.querySelector("#day-banner");
    if (banner) banner.hidden = !h.banner;
    setText("#hp-num", `+ ${Math.round(h.health || 0)}`);
    setText("#stam-num", `Armor ${Math.round(h.armor || 0)}`);
    setText("#side-ammo", String(h.weapon === "rifle" ? h.rifleReserve || 0 : h.reserve || 0));
    setText("#scrap-count", String(h.scrap || 0));
    setText("#weapon-name", weaponLabel(h));
    setText("#ammo-line", ammoLabel(h));
    const toast = root.querySelector("#loot-toast");
    if (toast) {
      toast.textContent = h.toast || "";
      toast.classList.toggle("show", !!h.toast);
    }
    const parts = root.querySelector("#part-row");
    if (parts) parts.innerHTML = partIcons(h.carParts);
    const arc = root.querySelector("#night-arc");
    if (arc) arc.style.width = `${h.phase === "day" ? Math.round(Math.max(0, Math.min(1, nightfall / 70)) * 100) : 0}%`;
    const sil = root.querySelector("#gun-sil");
    if (sil) sil.className = `gun-sil ${h.downed ? "none" : h.weapon || "knife"}`;
    const hp = root.querySelector("#hp-bar");
    if (hp) hp.style.width = `${Math.max(0, Math.min(100, ((h.health || 0) / (h.maxHealth || 100)) * 100))}%`;
    const stam = root.querySelector("#stam-bar");
    if (stam) stam.style.width = `${h.stamina || 0}%`;
    const prompt = root.querySelector("#prompt-line");
    if (prompt) {
      prompt.hidden = !h.prompt;
      prompt.childNodes[0].textContent = h.prompt || "";
    }
    const bleed = root.querySelector("#bleed-num");
    if (bleed) bleed.textContent = clock(h.bleed || 0);
    const bleedLeft = root.querySelector("#bleed-left");
    if (bleedLeft) bleedLeft.textContent = Math.max(0, h.bleed || 0).toFixed(0);
    const skull = root.querySelector(".kill-skull");
    if (skull) skull.classList.toggle("show", !!h.killSkull);
    const cross = root.querySelector(".crosshair");
    if (cross) {
      cross.classList.toggle("hit", !!h.hit);
      cross.classList.toggle("kill", h.hitKind === "kill");
    }
  }

  root.addEventListener("click", (e) => {
    const btn = e.target.closest("button");
    if (!btn) return;
    handlers.uiSound();
    if (btn.dataset.go) {
      if (btn.dataset.go === "settings") handlers.openSettings();
      else setScreen(btn.dataset.go);
      if (btn.dataset.go === "title") {
        stopDeathTimer();
        handlers.toMenu();
      }
      return;
    }
    if (btn.dataset.tab) { settingsTab = btn.dataset.tab; render(); return; }
    if (btn.dataset.set) {
      const key = btn.dataset.set;
      let val = btn.dataset.val;
      if (key === "shadows" || key === "leftHanded" || key === "invertY") val = val === "on";
      profile.settings[key] = val;
      saveProfile(profile);
      handlers.settingsChanged();
      render();
      return;
    }
    if (btn.dataset.mode) { host.mode = btn.dataset.mode; render(); return; }
    if (btn.dataset.diff) { host.difficulty = btn.dataset.diff; render(); return; }
    if (btn.dataset.survivor) { profile.survivor = btn.dataset.survivor; saveProfile(profile); render(); return; }
    if (btn.dataset.loadout) { profile.loadout = btn.dataset.loadout; saveProfile(profile); render(); return; }
    if (btn.dataset.light) { profile.light = btn.dataset.light; saveProfile(profile); render(); return; }
    if (btn.dataset.perk) {
      const perk = PERKS.find((p) => p.id === btn.dataset.perk);
      if (!perk || profile.perks.includes(perk.id) || profile.level < perk.level || profile.perkPoints < 1) return;
      profile.perks.push(perk.id);
      profile.perkPoints -= 1;
      saveProfile(profile);
      render();
      return;
    }
    if (btn.dataset.recipe) { recipeId = btn.dataset.recipe; render(); return; }
    if (btn.dataset.rcat) { recipeCat = btn.dataset.rcat; render(); return; }
    if (btn.dataset.acat) { achieveCat = btn.dataset.acat; render(); return; }
    if (btn.dataset.learn) {
      const recipe = RECIPES.find((r) => r.id === btn.dataset.learn);
      if (!recipe || profile.recipes.includes(recipe.id) || (profile.skulls || 0) < recipe.cost) return;
      profile.skulls -= recipe.cost;
      profile.recipes.push(recipe.id);
      saveProfile(profile);
      render();
      return;
    }
    if (btn.dataset.run) { runTab = btn.dataset.run; render(); return; }
    if (btn.dataset.craftpick) { craftId = btn.dataset.craftpick; render(); return; }
    if (btn.dataset.ccat) { craftCat = btn.dataset.ccat; render(); return; }
    if (btn.dataset.track) { if (handlers.track) handlers.track(btn.dataset.track); note = "Tracking " + (RECIPES.find((r) => r.id === btn.dataset.track) || {}).name; render(); return; }
    if (btn.dataset.equip) { if (handlers.equip) handlers.equip(btn.dataset.equip); render(); return; }
    if (btn.dataset.lead) {
      const place = PLACES.find((p) => p.id === btn.dataset.lead);
      if (place && handlers.waypoint) handlers.waypoint({ x: place.x, z: place.z });
      if (place && hudState && hudState.map) hudState.map.waypoint = { x: place.x, z: place.z };
      mapFocus = place ? { x: place.x, z: place.z } : mapFocus;
      mapZoom = 1.6;
      render();
      return;
    }
    if (btn.dataset.craft) { note = handlers.craft(btn.dataset.craft) || ""; render(); return; }
    if (btn.dataset.buy) { note = handlers.buy(btn.dataset.buy) || ""; render(); return; }
    if (btn.dataset.bind) { listening = `${btn.dataset.bind}:${btn.dataset.slot}`; render(); return; }
    const act = btn.dataset.act;
    if (act === "quick") handlers.start({ mode: "escape", difficulty: "nightfall" });
    if (act === "host-start") handlers.start(host);
    if (act === "resume") handlers.resume();
    if (act === "abandon") handlers.abandon();
    if (act === "close-settings") handlers.closeSettings();
    if (act === "reset-binds") { resetBinds(profile); render(); }
    if (act === "coach-done") { coach = false; profile.coached = true; saveProfile(profile); handlers.coachDone(); }
    if (act === "open-inv") handlers.openInventory();
    if (act === "open-map") handlers.openMap();
    if (act === "open-supplies") handlers.openSupplies();
    if (act === "give-up") handlers.giveUp();
    if (act === "radio" && handlers.radio) handlers.radio();
    if (act === "ping" && handlers.ping) handlers.ping();
    if (act === "map-in") { mapZoom = Math.min(2.4, mapZoom + 0.25); drawBigMap(); }
    if (act === "map-out") { mapZoom = Math.max(0.7, mapZoom - 0.25); drawBigMap(); }
    if (act === "map-me") {
      mapFocus = hudState && hudState.map ? { x: hudState.map.x, z: hudState.map.z } : { x: 0, z: 0 };
      mapZoom = 1.8;
      drawBigMap();
    }
    if (act === "invite") { note = "A friend can open this same page on their own device."; }
    if (act === "show-summary") { stopDeathTimer(); screen = "end"; render(); }
  });

  root.addEventListener("input", (e) => {
    const input = e.target;
    if (!input.dataset.range) return;
    profile.settings[input.dataset.range] = Number(input.value);
    saveProfile(profile);
    handlers.settingsChanged();
  });

  window.addEventListener("keydown", (e) => {
    if (!listening) return;
    e.preventDefault();
    const [action, slot] = listening.split(":");
    if (e.code === "Escape") { listening = null; render(); return; }
    const pair = profile.settings.binds[action] || ["", ""];
    pair[Number(slot)] = e.code === "Backspace" ? "" : e.code;
    profile.settings.binds[action] = pair;
    saveProfile(profile);
    listening = null;
    render();
  });

  return {
    setScreen,
    render,
    showCoach() { coach = true; render(); },
    showLoading() { screen = "loading"; render(); },
    setHud(next) {
      hudState = next;
      if (next && next.pause) { screen = "pause"; render(); return; }
      if (screen === "hud") paintHud();
    },
    showInventory(tab) { runTab = tab || "inventory"; screen = "inventory"; render(); },
    showSupplies() { screen = "supplies"; render(); },
    showEnd(result) {
      endState = result;
      screen = result.escaped ? "end" : "died";
      deathLeft = 6;
      render();
      if (!result.escaped) startDeathTimer();
    },
    get screen() { return screen; },
    openSettingsTab(tab) { settingsTab = tab; screen = "settings"; render(); },
  };
}

import { ACHIEVEMENTS, ACTIONS, CRAFT_CATS, CROSSHAIRS, LIGHTS, LOADOUTS, MAT_LABELS, PART_LABELS, PERKS, PLACES, RECIPE_CATS, RECIPES, SURVIVORS, levelFromXp, xpForLevel } from "./data.js";
import { STUDIO_CATS, studioItems } from "./studio.js";
import { STUDIO_ASSETS } from "./mapstore.js";
import { icon, itemIcon, portraitArt, walkerArt } from "./icons.js";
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
  let perkPick = PERKS[0].id;
  let showSurvivors = false;
  let achieveQuery = "";
  let achieveShow = "any";
  let studioCat = "all";
  let studioQuery = "";
  let studioRecent = [];
  let studioPick = "";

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
    const runs = (profile.runs || []).length;
    const escaped = (profile.runs || []).filter((run) => run.escaped).length;
    return `<div class="topbar">
      <div class="profile">
        ${portraitArt(profile.survivor, "avatar")}
        <div><strong>${escapeHtml(profile.name).toUpperCase()}</strong><span>LEVEL ${r.level} · ${runs} RUNS · ${escaped} ESCAPED</span></div>
      </div>
      <span class="skulls" title="Zombie skulls">${profile.skulls || 0}</span>
      <span class="skulls" title="Achievements">${(profile.achievements || []).length}</span>
      <button class="gear-btn" data-go="settings" aria-label="Settings">⚙</button>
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

  function art(mood) {
    return `<div class="scene-art" data-mood="${mood}"></div>`;
  }

  function titleScreen() {
    return `<section class="screen">
      ${art("menu")}
      ${topbar()}
      <p class="kicker">Co-op survival horror · 1-4 players</p>
      <h1 class="title"><span>SURVIVE</span><em>THE NIGHT</em></h1>
      <p class="tag">Scavenge by day. Board up by night. Fix the car. Get out.</p>
      <div class="menu-list">
        <button class="menu-btn primary" data-act="quick"><i>▶</i> Quick Play</button>
        <button class="menu-btn" data-go="lobbies"><i>⌕</i> Find Lobbies</button>
        <button class="menu-btn" data-go="host"><i>⚑</i> Host Expedition</button>
        <button class="menu-btn" data-go="squad"><i>☺</i> Your Squad <small>local</small></button>
        <button class="menu-btn" data-act="open-studio"><i>▣</i> Studio</button>
      </div>
      <div class="subnav">
        <button data-go="survivors">Survivors</button>
        <button data-go="perks">Perks</button>
        <button data-go="loadout">Loadout</button>
        <button data-go="recipes">Recipes · ${profile.skulls || 0}</button>
        <button data-go="locker">Locker</button>
        <button data-go="achievements">Achievements</button>
        <button data-go="leaderboard">Leaderboard</button>
      </div>
      <div class="menu-foot"><span>NO EXPEDITIONS ACTIVE · START ONE</span><span><button data-go="leaderboard">Leaderboard</button> · More</span></div>
    </section>`;
  }

  function hostScreen() {
    const modeName = host.mode === "endless" ? "ENDLESS HORDE" : host.mode === "royale" ? "ZOMBIE ROYALE" : "ESCAPE";
    return `<section class="screen">${art("host")}${topbar()}
      <p class="kicker">Harlan Valley</p>
      <h1 class="title" style="font-size:clamp(40px,6vw,72px)"><span>HOST EXPEDITION</span></h1>
      <p class="tag">A friend can open this same page and run their own valley.</p>
      <div class="host-grid">
        <div>
          <button class="host-card ${host.mode === "escape" ? "selected" : ""}" data-mode="escape"><strong>ESCAPE</strong><p class="muted">Fix the car, cross the bridge, fly out or drive out.</p></button>
          <button class="host-card ${host.mode === "endless" ? "selected" : ""}" data-mode="endless"><strong>ENDLESS HORDE</strong><p class="muted">No way out. Survive wave after wave, for the leaderboard.</p></button>
          <button class="host-card ${host.mode === "royale" ? "selected" : ""}" data-mode="royale"><strong>ZOMBIE ROYALE</strong><p class="muted">Last squad standing on the Calder Coast. The horde out for everyone.</p></button>
        </div>
        <div class="host-side">
          <p class="kicker">Your game · ready to make</p>
          <h2>${modeName} · HARLAN VALLEY</h2>
          <p>Difficulty <b>${host.difficulty}</b></p>
          <div class="seg">${["ember", "nightfall", "blackout"].map((d) => `<button data-diff="${d}" class="${host.difficulty === d ? "active" : ""}">${d}</button>`).join("")}</div>
          <p class="muted">Survivors · up to 4</p>
          <p class="muted">Who can join · invite only</p>
          <button class="menu-btn primary" data-act="host-start">Create and start</button>
        </div>
      </div>
      <div class="backbar"><button class="ghost" data-go="title">Back</button></div>
    </section>`;
  }

  function overlay(active, body) {
    return `<section class="overlay table-mood">${art("table")}<div class="sheet">${sheetTabs(active)}<div class="sheet-body">${body}</div></div></section>`;
  }

  function survivorsScreen() {
    const picked = SURVIVORS.find((s) => s.id === profile.survivor) || SURVIVORS[0];
    const cards = SURVIVORS.map((s) => `<button class="card ${profile.survivor === s.id ? "selected" : ""}" data-survivor="${s.id}">${portraitArt(s.id, "portrait")}<strong>${s.name}</strong><span>${s.role}</span></button>`).join("");
    return `<section class="overlay table-mood">${art("table")}<div class="sheet"><div class="sheet-head"><strong>SURVIVORS</strong><span class="grow"></span><button class="close-x" data-go="title">×</button></div><div class="sheet-body recipe-layout"><div><p class="kicker">THE CREW</p><div class="cards">${cards}</div></div><div class="detail">${portraitArt(picked.id, "portrait tall")}<p class="kicker">PLAYING AS</p><h2>${picked.name}</h2><p>${picked.role}</p><p class="muted">${picked.blurb}</p><button class="gold" data-go="title">Done</button></div></div></div></section>`;
  }

  function perksScreen() {
    const r = ranked();
    const branches = ["Survivor", "Support", "Movement", "Gunner", "Scavenger"];
    const picked = PERKS.find((p) => p.id === perkPick) || PERKS[0];
    const owned = profile.perks.includes(picked.id);
    const locked = profile.level < picked.level;
    const nodes = PERKS.map((p) => {
      const have = profile.perks.includes(p.id);
      return `<button class="perk-node ${perkPick === p.id ? "selected" : ""} ${have ? "owned" : ""}" data-perkpick="${p.id}"><span class="ico-wrap">${icon("skull")}</span><span><strong>${p.name}</strong><br><span class="muted">${p.branch} · LV ${p.level}</span><br><span class="muted">${p.blurb}</span></span></button>`;
    }).join("");
    return overlay("perks", `
      <div class="row"><h2>LEVEL ${r.level}</h2><span class="muted">${r.into} / ${r.need} XP to level ${r.level + 1}</span><span class="grow"></span><span class="muted">${profile.perks.length} spent · ${profile.perkPoints} point</span></div>
      <div class="filter">${branches.map((b) => `<button class="${picked.branch === b ? "active" : ""}" data-perkbranch="${b}">${b}</button>`).join("")}</div>
      <div class="perk-layout">
        <div class="perk-tree">${nodes}</div>
        <div class="detail">
          <p class="kicker">${picked.branch} · tier · level ${picked.level}</p>
          <h2>${picked.name}</h2>
          <p>${picked.blurb}</p>
          <p class="muted">Needs a point. ${owned ? "Owned." : locked ? `Next point at level ${picked.level}.` : "Available."}</p>
          <button class="gold" data-perk="${picked.id}" ${owned || locked || profile.perkPoints < 1 ? "disabled" : ""}>${owned ? "Owned" : `Take ${picked.name}`}</button>
        </div>
      </div>`);
  }

  function loadoutScreen() {
    const cards = LOADOUTS.map((item) => `<button class="card ${profile.loadout === item.id ? "selected" : ""}" data-loadout="${item.id}"><div class="ico-wrap">${itemIcon(item.name)}</div><strong>${item.name}</strong><p class="muted">${item.blurb}</p></button>`).join("");
    return overlay("loadout", `<div class="row"><h2>EQUIPPED GEAR</h2><span class="grow"></span><span class="skulls">${profile.skulls || 0} SKULLS</span></div><p class="muted">These three go into every run.</p><div class="cards">${cards}</div>`);
  }

  function lockerScreen() {
    const cards = LIGHTS.map((item) => `<button class="card ${profile.light === item.id ? "selected" : ""}" data-light="${item.id}" ${profile.level < item.level ? "disabled" : ""}><div class="ico-wrap">${icon("sun")}</div><strong>${item.name}</strong><span>Flashlight · level ${item.level}</span></button>`).join("");
    return overlay("locker", `<div class="row"><h2>LOCKER</h2><span class="grow"></span><span class="skulls">${profile.skulls || 0}</span></div><div class="filter"><button class="active">This week</button><button>Lights</button></div><div class="recipe-layout"><div class="cards">${cards}</div><div class="detail"><p class="kicker">FLASHLIGHT</p><h2>${(LIGHTS.find((l) => l.id === profile.light) || LIGHTS[0]).name}</h2><p class="muted">Worn on every run you play.</p></div></div>`);
  }

  function recipesScreen() {
    const learned = profile.recipes || [];
    const list = RECIPES.filter((r) => recipeCat === "all" || r.cat === recipeCat);
    const selected = RECIPES.find((r) => r.id === recipeId) || RECIPES[0];
    const known = learned.includes(selected.id);
    const groups = RECIPE_CATS.filter(([id]) => id !== "all");
    const cardsFor = (items) => items.map((r) => `<button class="card ${recipeId === r.id ? "selected" : ""}" data-recipe="${r.id}"><div class="ico-wrap">${itemIcon(r.name)}</div><strong>${r.name}</strong><span>${learned.includes(r.id) ? "Learned" : r.cost}</span></button>`).join("");
    return overlay("recipes", `
      <div class="row"><h2>LEARNED ${learned.length} / ${RECIPES.length}</h2><span class="grow"></span><span class="skulls">${profile.skulls || 0} ZOMBIE SKULLS</span></div>
      <div class="progress"><i style="width:${(learned.length / RECIPES.length) * 100}%"></i></div>
      <p class="muted">Learn a recipe once with Zombie Skulls and craft it in every run.</p>
      <div class="filter">${RECIPE_CATS.map(([id, label]) => `<button data-rcat="${id}" class="${recipeCat === id ? "active" : ""}">${label}</button>`).join("")}</div>
      <div class="recipe-layout">
        <div>${recipeCat === "all" ? groups.map(([id, label]) => {
          const items = RECIPES.filter((r) => r.cat === id);
          return `<p class="kicker">${label} ${items.filter((r) => learned.includes(r.id)).length} / ${items.length}</p><div class="cards">${cardsFor(items)}</div>`;
        }).join("") : `<div class="cards">${cardsFor(list)}</div>`}</div>
        <div class="detail">
          <div class="ico-wrap" style="height:90px">${itemIcon(selected.name)}</div>
          <h2>${selected.name}</h2>
          <p class="kicker">${selected.cat}</p>
          <p>${selected.blurb}</p>
          <p class="muted">Required materials</p>
          <p>${Object.entries(selected.mats).map(([k, v]) => `${v} ${MAT_LABELS[k] || k}`).join(" · ")}</p>
          <p class="muted">Made at · ${selected.bench ? "Workbench" : "By hand, anywhere"}</p>
          <button class="gold" data-learn="${selected.id}" ${known || (profile.skulls || 0) < selected.cost ? "disabled" : ""}>${known ? "Learned" : `Learn for ${selected.cost}`}</button>
          ${known ? "" : `<p class="muted">Leaves you ${(profile.skulls || 0) - selected.cost} skulls.</p>`}
        </div>
      </div>`);
  }

  function achieveProgress(a) {
    const stats = profile.stats || {};
    if (a.id === "scrapper") return Math.min(a.goal, stats.scrap || 0);
    if (a.id === "timber") return Math.min(a.goal, stats.wood || 0);
    if (a.id === "regular") return Math.min(a.goal, stats.runs || 0);
    if (a.id === "oneshot") return Math.min(a.goal, stats.headshots || 0);
    return (profile.achievements || []).includes(a.id) ? a.goal : 0;
  }

  function achievementsScreen() {
    const owned = profile.achievements || [];
    const query = achieveQuery.trim().toLowerCase();
    const list = ACHIEVEMENTS.filter((a) => {
      if (achieveCat !== "all" && a.cat !== achieveCat) return false;
      const have = owned.includes(a.id);
      if (achieveShow === "unlocked" && !have) return false;
      if (achieveShow === "locked" && have) return false;
      if (query && !(`${a.name} ${a.blurb}`.toLowerCase().includes(query))) return false;
      return true;
    });
    const pct = Math.round((owned.length / ACHIEVEMENTS.length) * 100);
    const next = ACHIEVEMENTS.filter((a) => !owned.includes(a.id)).slice(0, 3);
    return overlay("achievements", `
      <div class="row"><h2>UNLOCKED ${owned.length} / ${ACHIEVEMENTS.length}</h2><div class="progress grow"><i style="width:${pct}%"></i></div><span>${pct}% complete</span><span class="muted">Your legacy in the valley.</span></div>
      <p class="kicker">Next to unlock</p>
      <div class="next-row">${next.map((a) => {
        const got = achieveProgress(a);
        return `<article class="next-card"><span class="tier">${(a.tier || "bronze").toUpperCase()}</span><strong>${a.name}</strong><p class="muted">${a.blurb}</p><div class="bar"><i style="width:${Math.max(6, (got / a.goal) * 100)}%"></i></div><span class="muted">${got} / ${a.goal}</span></article>`;
      }).join("") || `<p class="muted">Every badge is unlocked.</p>`}</div>
      <div class="filter">${[["all", "All"], ["progression", "Progression"], ["combat", "Combat"], ["places", "Places"], ["survival", "Survival"], ["social", "Social"]].map(([id, label]) => `<button data-acat="${id}" class="${achieveCat === id ? "active" : ""}">${label}</button>`).join("")}
        ${[["any", "Any"], ["unlocked", "Unlocked"], ["locked", "Locked"]].map(([id, label]) => `<button data-ashow="${id}" class="${achieveShow === id ? "active" : ""}">${label}</button>`).join("")}
        <input id="achieve-search" maxlength="24" placeholder="Search" value="${escapeHtml(achieveQuery)}" />
      </div>
      <p class="kicker">Collection ${owned.length} / ${ACHIEVEMENTS.length}</p>
      <div class="achieve-grid">${list.map((a) => `<article class="achieve ${owned.includes(a.id) ? "" : "locked"}"><div class="badge">${owned.includes(a.id) ? "✓" : "◆"}</div><div><strong>${a.name}</strong><p class="muted">${a.blurb}</p><span>${(a.tier || "bronze").toUpperCase()} · ${owned.includes(a.id) ? "Unlocked" : "Locked"}</span></div></article>`).join("")}</div>`);
  }

  function leaderboardScreen() {
    const rows = (profile.runs || []).map((run, i) => `<tr><td>${i + 1}</td><td>${escapeHtml(profile.name)}</td><td>${run.mode}</td><td>${run.nights}</td><td>${run.kills}</td><td>${run.escaped ? "1" : "0"}</td><td>${run.xp}</td></tr>`).join("");
    return `<section class="overlay table-mood">${art("table")}<div class="sheet"><div class="sheet-head"><strong>LEADERBOARD</strong><span class="muted">All players · all time</span><span class="grow"></span><button class="close-x" data-go="title">×</button></div><div class="sheet-body"><div class="filter"><button class="active">Lifetime</button><button>Endless Horde</button></div><p class="muted">Best nights ${profile.bestNights}. Best kills ${profile.bestKills}.</p><table><thead><tr><th>#</th><th>Player</th><th>Mode</th><th>Nights</th><th>Kills</th><th>Wins</th><th>XP</th></tr></thead><tbody>${rows || `<tr><td colspan="7">No expeditions yet.</td></tr>`}</tbody></table><div class="backbar"><button class="ghost" data-go="title">Back</button></div></div></div></section>`;
  }

  function squadScreen() {
    return `<section class="screen">${art("squad")}${topbar()}<h1 class="title" style="font-size:clamp(40px,6vw,72px)"><span>YOUR SQUAD</span></h1><p class="tag">0 of 3 playing now</p><div class="panel"><h2>OFFLINE</h2><p class="muted">Your survivor stays on this device. A friend can open the same page and run their own valley.</p><label>Name <input id="player-name" maxlength="18" value="${escapeHtml(profile.name)}" /></label><div class="backbar"><button class="ghost" data-go="title">Back</button></div></div></section>`;
  }

  function lobbiesScreen() {
    return `<section class="screen">${art("menu")}${topbar()}<h1 class="title" style="font-size:clamp(40px,6vw,72px)"><span>FIND LOBBIES</span></h1><p class="tag">No expeditions are listed from other devices. Quick Play starts a local run.</p><button class="menu-btn primary" data-act="quick">Quick Play</button><div class="backbar"><button class="ghost" data-go="title">Back</button></div></section>`;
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
    const tabs = [["display", "Display"], ["audio", "Audio & voice"], ["controls", "Mouse & aim"], ["keys", "Keys & controls"], ["record", "Your record"]];
    return `<section class="overlay table-mood">${art("table")}<div class="sheet">
      <div class="sheet-head"><strong>SETTINGS</strong><span class="muted">Changes apply at once.</span><span class="grow"></span><button class="close-x" data-act="close-settings">×</button></div>
      <div class="settings-tabs" style="padding:8px 12px 0">${tabs.map(([id, label]) => `<button data-tab="${id}" class="${settingsTab === id ? "active" : ""}">${label}</button>`).join("")}</div>
      <div class="sheet-body">${settingsBody()}<div class="backbar"><button class="ghost" data-act="close-settings">Back</button><button class="gold" data-act="close-settings">Done</button></div></div>
    </div></section>`;
  }

  function loadingScreen() {
    return `<section class="load-screen">${art("load")}<div class="load-copy"><div class="mode">ESCAPE</div><h1>HARLAN VALLEY</h1><p>The island the car broke down on.</p></div>
      <div class="load-bar"><strong>SHAPING THE LAND</strong><i></i></div>
      <div class="load-tip"><strong>TIP</strong><p>Starting the engine wakes the valley.<br>Fortify the car before you start it.</p></div></section>`;
  }

  function compassHtml(yaw, h) {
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
    if (h && h.map) {
      for (const mark of PLACES) {
        const ang = (Math.atan2(mark.x - h.map.x, -(mark.z - h.map.z)) * 180) / Math.PI;
        let delta = ang - deg;
        if (delta > 180) delta -= 360;
        if (delta < -180) delta += 360;
        const x = 50 + delta * 1.15;
        if (x < 4 || x > 96) continue;
        const dist = Math.round(Math.hypot(mark.x - h.map.x, mark.z - h.map.z));
        bits.push(`<span class="dist" style="left:${x}%">${dist}m</span>`);
      }
    }
    return bits.join("");
  }

  function clock(sec) {
    const s = Math.max(0, Math.floor(sec || 0));
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
  }

  function partIcons(parts, fuel) {
    const order = ["toolbox", "tire", "battery", "plugs", "belt", "scrapkit", "jerry"];
    return order.map((id) => {
      const got = parts && parts[id];
      const count = id === "jerry" ? `<b>${fuel || 0}/3</b>` : "";
      return `<span class="part ${got ? "got" : "miss"}" title="${PART_LABELS[id]}">${icon(id)}${count}</span>`;
    }).join("");
  }

  function dayArc(h, nightfall) {
    const t = h.phase === "day" ? Math.max(0, Math.min(1, 1 - nightfall / 264)) : 1;
    const sunX = 10 + t * 140;
    const sunY = 28 - Math.sin(t * Math.PI) * 16;
    return `<svg class="day-arc" viewBox="0 0 160 40" aria-hidden="true">
      <path fill="#1c2220" d="M0 40 L0 28 L6 30 L10 18 L14 29 L20 22 L24 31 L30 16 L34 28 L40 20 L46 30 L52 14 L56 27 L62 19 L68 30 L74 17 L80 29 L86 15 L92 28 L98 20 L104 30 L110 18 L116 29 L122 21 L128 30 L134 16 L140 28 L146 22 L152 30 L160 24 L160 40 Z"/>
      <circle cx="${sunX.toFixed(1)}" cy="${sunY.toFixed(1)}" r="3.2" fill="#f0d27a"/>
    </svg>`;
  }

  function weaponLabel(h) {
    if (h.downed) return "UNARMED";
    if (h.weapon === "rifle") return "AK-47";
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
    const armorPct = h.armorMax ? Math.round(((h.armor || 0) / h.armorMax) * 100) : 0;
    const ammoMag = h.weapon === "rifle" ? h.rifleMag || 0 : h.weapon === "pistol" ? h.mag || 0 : "";
    const ammoRes = h.weapon === "rifle" ? h.rifleReserve || 0 : h.weapon === "pistol" ? h.reserve || 0 : "";
    const ammoCal = h.weapon === "rifle" ? "7.62" : h.weapon === "pistol" ? "9mm" : "Melee";
    return `<div class="hud ${h.downed ? "is-down" : ""}">
      <div class="perf" id="perf-line">1/1 · 16 ms · 60 fps</div>
      <div class="compass" id="compass">${compassHtml(h.yaw || 0, h)}</div>
      <i class="compass-needle" aria-hidden="true"></i>
      <button type="button" class="minimap-wrap" data-act="open-map" aria-label="Open map"><canvas id="minimap" width="180" height="180"></canvas></button>
      <div class="objective-card">
        <div class="obj-head"><strong><i class="car-mark"></i> ESCAPE</strong><span id="car-count">${h.carCount || 0}/7</span></div>
        <p id="obj-text">${escapeHtml(h.objective || "Scavenge and find the car supplies before dark.")}</p>
        <div class="part-row" id="part-row">${partIcons(h.carParts, h.fuel)}</div>
        <p class="bridge-line" id="bridge-line">Then: drive over the old bridge to the airfield.</p>
      </div>
      <div class="day-card">
        ${dayArc(h, nightfall)}
        <b id="day-label">${h.phase === "night" ? "NIGHT" : "DAY"} ${h.dayIndex || 1}</b>
        <div id="nightfall">${h.phase === "day" ? `NIGHTFALL IN ${clock(nightfall)}` : `DAWN IN ${clock(h.remain || 0)}`}</div>
        <div class="day-counts"><span id="skull-line"><i class="mini-skull"></i>${h.skulls || 0} SKULLS</span><span id="bandage-line"><i class="mini-cross"></i>${h.bandages || 0} BANDAGES</span></div>
      </div>
      <div class="day-banner" id="day-banner" hidden><h2 id="banner-day">${(h.phase || "day").toUpperCase()} ${h.dayIndex || 1}</h2><p id="banner-msg">${escapeHtml(h.message || "Your car died on Route 9. Find the supplies, fix it, drive out.")}</p></div>
      <div class="place-tag" id="place-tag" ${h.banner ? "" : "hidden"}><em>ESCAPE</em><strong>HARLAN VALLEY</strong><span class="muted">The island the car broke down on</span></div>
      <div class="crosshair ${h.crosshair || "classic"} ${h.hit ? "hit" : ""} ${h.hitKind === "kill" ? "kill" : ""}"></div>
      <div class="kill-skull ${h.killSkull ? "show" : ""}" aria-hidden="true"><svg viewBox="0 0 64 64"><path fill="#ff2f28" d="M32 4c-13 0-22 10-22 22 0 8 4 14 9 18v7h7v-5h4v5h4v-5h4v5h7v-7c5-4 9-10 9-18C54 14 45 4 32 4zM23 29a5 5 0 1 1 0-10 5 5 0 0 1 0 10zm18 0a5 5 0 1 1 0-10 5 5 0 0 1 0 10zM24 42h16l-3 8H27z"/></svg></div>
      <div class="loot-toast ${h.toast ? "show" : ""}" id="loot-toast">${escapeHtml(h.toast || "")}</div>
      <div class="prompt" id="prompt-line" ${h.prompt ? "" : "hidden"}>${escapeHtml(h.prompt || "")}<br><span class="muted">Hold Use</span></div>
      ${h.downed ? `<div class="downed"><div class="down-card"><div class="down-ring" id="bleed-num">${Math.max(0, h.bleed || 0).toFixed(0)}</div><h2>YOU'RE DOWN</h2><p id="down-dist">Bleedout <span id="bleed-left">${Math.max(0, h.bleed || 0).toFixed(0)}</span>s</p><div class="down-actions"><button data-act="radio">Radio</button><button data-act="ping">Ping</button></div><p class="muted">Crawl: pistol only</p><button class="give" data-act="give-up">Give up</button></div></div>` : ""}
      <div class="vitals">
        <div class="vital-name"><span class="who-mark"></span><b>${escapeHtml(profile.name || "Survivor")}</b><i class="stam-track"><i id="stam-bar" style="width:${h.stamina || 0}%"></i></i><em id="stam-num">${Math.round(h.traveled || 0)}m</em></div>
        <div class="vital-hp"><span id="hp-num">+ ${Math.round(h.health || 0)}</span><div class="hp-segs"><i id="hp-bar" style="width:${hp}%"></i></div><span class="vital-side"><b id="vital-skulls">${h.skulls || 0}</b><b id="vital-bandages">${h.bandages || 0}</b></span></div>
        <div class="vital-armor"><span class="armor-mark"></span><b id="armor-num">${armorPct}%</b></div>
        <span id="side-ammo" hidden>${ammoMag}</span>
      </div>
      <div class="weapon-card">
        <div class="weapon-top">
          <div class="weapon-art" id="gun-sil">${icon(h.downed ? "skull" : h.weapon === "rifle" ? "rifle" : h.weapon === "pistol" ? "pistol" : "knife")}</div>
          <div>
            <b id="weapon-name">${weaponLabel(h)}</b>
            <div class="ammo-big"><strong id="ammo-mag">${ammoMag}</strong><span id="ammo-line">/ ${ammoRes}</span></div>
            <small id="ammo-cal">${ammoCal}</small>
          </div>
        </div>
        <div class="slots">
          <button type="button" class="${h.weapon === "knife" ? "on" : ""}" data-equip="knife"><i>1</i>${icon("knife")}</button>
          <button type="button" class="${h.weapon === "pistol" ? "on" : ""}" data-equip="pistol"><i>2</i>${icon("pistol")}</button>
          <button type="button" class="${h.weapon === "rifle" ? "on" : ""}" data-equip="rifle"><i>3</i>${icon("rifle")}</button>
        </div>
      </div>
      <div class="hud-actions">
        <button type="button" data-act="open-inv">Inventory</button>
        <button type="button" data-act="open-map">Map</button>
      </div>
      ${showSurvivors ? `<aside class="surv-panel"><div class="surv-head"><strong>SURVIVORS</strong><span>0 down · 1 up · 0 out</span></div><p class="kicker">Standing</p><div class="surv-row">${portraitArt(profile.survivor, "avatar")}<div><strong>${escapeHtml(profile.name)}</strong><div class="muted">${h.phase === "night" ? "Holding the cabin" : "by the car"}</div></div><b>${Math.round(h.health || 0)}<small> HP</small></b></div><p class="muted">Click to pin a survivor</p></aside>` : ""}
    </div>`;
  }

  function drawMinimap(h) {
    const canvas = root.querySelector("#minimap");
    if (!canvas || !h || !h.map) return;
    const ctx = canvas.getContext("2d");
    const w = canvas.width;
    ctx.clearRect(0, 0, w, w);
    ctx.fillStyle = "#e4d3ae";
    ctx.beginPath();
    ctx.arc(w / 2, w / 2, w / 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.save();
    ctx.beginPath();
    ctx.arc(w / 2, w / 2, w / 2 - 8, 0, Math.PI * 2);
    ctx.clip();
    for (let i = 0; i < 220; i++) {
      ctx.fillStyle = `rgba(120,96,60,${0.04 + (i % 5) * 0.015})`;
      ctx.fillRect((i * 47) % w, (i * 29) % w, 2, 2);
    }
    const scale = 1.7;
    const toMap = (x, z) => [w / 2 + (x - h.map.x) * scale, w / 2 + (z - h.map.z) * scale];
    ctx.strokeStyle = "rgba(92, 68, 38, 0.55)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    const road = [[8, -28], [8, 28]];
    road.forEach(([x, z], i) => {
      const [px, py] = toMap(x, z);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.stroke();
    ctx.lineWidth = 2;
    ctx.beginPath();
    [[-22, -6], [0, -10], [18, -16], [22, 14]].forEach(([x, z], i) => {
      const [px, py] = toMap(x, z);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.stroke();
    ctx.fillStyle = "rgba(70, 52, 30, 0.72)";
    ctx.font = "9px Oswald, sans-serif";
    ctx.textAlign = "center";
    for (const place of PLACES) {
      const [px, py] = toMap(place.x, place.z);
      const label = place.id === "camp" ? "camp" : place.id === "car" ? "car" : place.id;
      ctx.fillText(label, px, py - 5);
    }
    const plot = (x, z, color, r) => {
      const [px, py] = toMap(x, z);
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fill();
    };
    for (const item of h.map.loot || []) plot(item.x, item.z, item.kind in PART_LABELS ? "#c0392b" : "#efe6d6", item.kind in PART_LABELS ? 2.4 : 1.5);
    for (const z of h.map.zombies || []) plot(z.x, z.z, "#e23b32", 2.2);
    if (h.map.waypoint) plot(h.map.waypoint.x, h.map.waypoint.z, "#2e8b57", 3);
    if (h.map.ping) plot(h.map.ping.x, h.map.ping.z, "#f0d27a", 3);
    ctx.restore();
    ctx.save();
    ctx.translate(w / 2, w / 2);
    ctx.strokeStyle = "rgba(70, 52, 30, 0.7)";
    ctx.fillStyle = "#3a2c1c";
    ctx.font = "10px Oswald, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (let deg = 0; deg < 360; deg += 15) {
      const a = ((deg - 90) * Math.PI) / 180;
      const inner = deg % 90 === 0 ? w / 2 - 14 : w / 2 - 11;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * inner, Math.sin(a) * inner);
      ctx.lineTo(Math.cos(a) * (w / 2 - 7), Math.sin(a) * (w / 2 - 7));
      ctx.stroke();
    }
    ctx.fillText("N", 0, -w / 2 + 16);
    ctx.restore();
    ctx.save();
    ctx.translate(w / 2, w / 2);
    ctx.rotate(-h.map.yaw);
    ctx.fillStyle = "#1d4e89";
    ctx.strokeStyle = "#f4f7fb";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, -8);
    ctx.lineTo(5.5, 6);
    ctx.lineTo(-5.5, 6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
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
      ["knife", "Knife", "1", inv.weapon === "knife", "knife"],
      ["pistol", "Pistol", "2", inv.weapon === "pistol", "pistol"],
      ["rifle", inv.hasRifle ? "Rifle" : "Empty", "3", inv.weapon === "rifle", inv.hasRifle ? "rifle" : ""],
      ["", "Empty", "4", false, ""],
      ["", "Armor", "", (inv.armor || 0) > 0, "armor"],
      ["", inv.pack ? "Pack" : "Empty", "", !!inv.pack, "pack"],
    ];
    const bag = [
      ["Bandage", inv.bandages || 0, "Bandage"],
      ["Cloth", inv.cloth || 0, "Cloth"],
      ["Duct Tape", inv.tape || 0, "Duct Tape"],
      ["Leather", inv.leather || 0, "Leather"],
      ["Wood", inv.wood || 0, "Wood"],
      ["Scrap", inv.scrap || 0, "Scrap"],
      ["Fuel", inv.fuel || 0, "Fuel"],
      ["Ammo", inv.reserve || 0, "Ammo"],
      ["Rope", inv.rope || 0, "Rope"],
      ["Powder", inv.powder || 0, "Powder"],
    ].filter(([, n]) => n > 0);
    while (bag.length < (inv.pack ? 24 : 16)) bag.push(["", 0, ""]);
    const body = runTab === "map" ? mapBody() : runTab === "achievements" ? achievementsBody() : runTab === "perks" ? perksBody() : runTab === "crafting" ? craftBody(inv, recipe) : `
      <div class="pack-layout">
        <div>
          <h2>EQUIPPED GEAR</h2>
          <div class="gear-row">${slots.map(([slot, name, key, on, artName]) => `<button class="gear ${on ? "on" : ""}" data-equip="${slot}"><span>${key}</span>${artName ? icon(artName) : ""}<strong>${name}</strong></button>`).join("")}</div>
          <p class="kicker">QUICK USE</p>
          <div class="quick-row"><span>${icon("bandage")}<b>${inv.bandages || 0}</b></span><span>${icon("ammo")}</span><span></span><span></span></div>
          <h2>BACKPACK ${bag.filter(([, n]) => n > 0).length} / ${inv.pack ? 24 : 16}</h2>
          <div class="pack-grid">${bag.map(([name, n, artName]) => `<div class="bag-slot ${name ? "" : "empty"}">${artName ? itemIcon(artName) : ""}<span>${name}</span><b>${n || ""}</b></div>`).join("")}</div>
          <p class="muted">+10 slots with a backpack · craft one at a workbench</p>
        </div>
        ${craftBody(inv, recipe)}
      </div>`;
    return `<section class="overlay run-sheet pack-screen table-mood">
      <div class="pack-top">
        <div class="sheet-tabs">
          ${[["inventory", "Inventory"], ["crafting", "Crafting"], ["perks", "Perks"], ["map", "Map"], ["achievements", "Achievements"]].map(([id, label]) => `<button data-run="${id}" class="${runTab === id ? "active" : ""}">${label}</button>`).join("")}
        </div>
        <div class="pack-meta"><b>${h.phase === "night" ? "NIGHT" : "DAY"} ${h.dayIndex || 1}</b><span>${h.phase === "day" ? `NIGHTFALL IN ${clock(nightfall)}` : `DAWN IN ${clock(h.remain || 0)}`}</span><span>${inv.skulls || h.skulls || 0}</span><span>${inv.bandages || 0}</span><button class="close-x" data-act="resume">×</button></div>
      </div>
      <div class="pack-body">${body}</div>
      <div class="pack-foot"><span>DOUBLE-CLICK Use / Equip</span><span>RIGHT-CLICK Options</span><span>1 Split stack</span><span>G Drop</span><span>T Salvage</span><span>SPACE Craft</span><span>ESC Close</span></div>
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
        <div class="craft-list">${craftList().map((r) => `<button class="craft-row ${craftId === r.id ? "selected" : ""}" data-craftpick="${r.id}">${itemIcon(r.name)}<strong>${r.name}</strong>${r.id === "kevlar" && !(profile.recipes || []).includes("kevlar") ? `<span>${r.cost}</span>` : ""}</button>`).join("")}</div>
        <div class="detail craft-detail">
          <div class="ico-wrap" style="height:56px">${itemIcon(recipe.name)}</div>
          <p class="kicker">${(recipe.runCat || recipe.cat || "").toUpperCase()}</p>
          <h2>${recipe.name}</h2>
          <p>${recipe.blurb}</p>
          <p class="muted">Required materials</p>
          ${Object.entries(recipe.mats).map(([k, v]) => `<div class="mat-line ${(inv[k] || 0) < v ? "warn" : ""}"><span>${(inv[k] || 0) < v ? "! " : ""}${MAT_LABELS[k] || k}</span><b>${inv[k] || 0} / ${v}</b></div>`).join("")}
          ${missing.length ? `<p class="warn">Missing ${missing.map(([k]) => MAT_LABELS[k] || k).join(", ")}</p>` : ""}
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
    return `<div class="achieve-grid">${ACHIEVEMENTS.map((a) => `<article class="achieve ${owned.includes(a.id) ? "" : "locked"}"><div class="badge">${owned.includes(a.id) ? "✓" : "◆"}</div><div><strong>${a.name}</strong><p class="muted">${a.blurb}</p></div></article>`).join("")}</div>`;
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
        <canvas id="bigmap" width="640" height="640"></canvas>
        <div class="map-tools">
          <button data-act="map-in">+</button>
          <button data-act="map-out">−</button>
          <button data-act="map-me">Back to me</button>
        </div>
      </div>
      <div class="map-side">
        <h2>HARLAN VALLEY</h2>
        <div class="car-line"><strong>THE CAR</strong><span>${count} / 7</span></div>
        <div class="part-row big">${Object.entries(PART_LABELS).map(([id, label]) => `<span class="part ${parts[id] ? "got" : ""}" title="${label}">${icon(id === "scrapkit" ? "scrapkit" : id)}<em>${label}</em></span>`).join("")}</div>
        <h3>LEADS · NEAREST FIRST</h3>
        <div class="lead-list">${leads.map((lead) => `<button class="lead" data-lead="${lead.id}"><strong>${lead.name}</strong><span>${lead.sub}</span><b>${lead.dist} m</b></button>`).join("")}</div>
        <h3>BRING THEM TO THE CAR</h3>
        <button class="lead" data-lead="car"><strong>Your Car</strong><span>The Breakdown</span><b>${distTo(h, 7.2, 9.5)} m</b></button>
        <h3>SURVIVORS · 1 UP</h3>
        <div class="surv-row">${portraitArt(profile.survivor, "avatar")}<div><strong>${escapeHtml(profile.name)}</strong><div class="muted">In the open</div></div><b>${distTo(h, h.map?.x || 0, h.map?.z || 0)} m</b></div>
        <div class="map-key"><span>You</span><span>Survivor</span><span>Supply on the ground</span><span>Car part</span><span>Your car</span><span>Supply drop</span><span>Your waypoint</span><span>Workbench</span><span>Pings</span><span>Danger · loot</span></div>
      </div>
    </div>`;
  }

  function mapPoint(canvas, x, z) {
    const scale = 8.2 * mapZoom;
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
    ctx.fillStyle = "#6f93a6";
    ctx.fillRect(0, 0, w, hgt);

    const island = [
      [0.18, 0.22], [0.34, 0.1], [0.52, 0.08], [0.7, 0.14], [0.84, 0.26],
      [0.9, 0.42], [0.86, 0.6], [0.78, 0.74], [0.62, 0.86], [0.42, 0.9],
      [0.24, 0.82], [0.12, 0.66], [0.1, 0.46], [0.12, 0.32],
    ];
    ctx.beginPath();
    island.forEach(([x, y], i) => {
      const px = x * w;
      const py = y * hgt;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.closePath();
    ctx.fillStyle = "#e6d3aa";
    ctx.fill();
    ctx.save();
    ctx.clip();
    for (let i = 0; i < 900; i++) {
      ctx.fillStyle = `rgba(${120 + (i % 40)}, ${96 + (i % 30)}, ${58}, ${0.04 + (i % 4) * 0.02})`;
      ctx.fillRect((i * 73) % w, (i * 41) % hgt, 2, 2);
    }
    ctx.strokeStyle = "rgba(120,92,54,0.28)";
    ctx.lineWidth = 1;
    for (let i = 0; i < 9; i++) {
      ctx.beginPath();
      ctx.ellipse(w * 0.5, hgt * 0.48, 36 + i * 26, 28 + i * 22, 0.18, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.strokeStyle = "rgba(96,74,44,0.35)";
    for (let i = 0; i <= 8; i++) {
      const p = 26 + i * ((w - 52) / 8);
      ctx.beginPath(); ctx.moveTo(p, 22); ctx.lineTo(p, hgt - 16); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(22, p); ctx.lineTo(w - 16, p); ctx.stroke();
    }
    ctx.restore();

    ctx.fillStyle = "#5a4630";
    ctx.font = "12px sans-serif";
    "ABCDEFGH".split("").forEach((letter, i) => ctx.fillText(letter, 36 + i * ((w - 64) / 8), 16));
    for (let i = 1; i <= 8; i++) ctx.fillText(String(i), 8, 36 + (i - 1) * ((hgt - 52) / 8));

    const road = (ax, az, bx, bz, color, width, dash) => {
      const a = mapPoint(canvas, ax, az);
      const b = mapPoint(canvas, bx, bz);
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.setLineDash(dash || []);
      ctx.beginPath();
      ctx.moveTo(a.px, a.py);
      ctx.lineTo(b.px, b.py);
      ctx.stroke();
      ctx.setLineDash([]);
    };
    ctx.save();
    ctx.beginPath();
    island.forEach(([x, y], i) => {
      const px = x * w;
      const py = y * hgt;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.closePath();
    ctx.clip();
    road(8, -28, 8, 28, "#8a6a3e", 6);
    road(-24, 2, 26, 4, "#6d5a40", 2, [7, 4]);
    road(-20, -8, 16, -14, "#9a7a4c", 3);
    road(-14, 12, 10, 18, "#9a7a4c", 3);
    road(16, -14, 20, 12, "#9a7a4c", 3);
    ctx.restore();

    const mark = (x, z, color, label) => {
      const p = mapPoint(canvas, x, z);
      ctx.fillStyle = color;
      ctx.fillRect(p.px - 5, p.py - 5, 10, 10);
      ctx.strokeStyle = "#2a2118";
      ctx.strokeRect(p.px - 5, p.py - 5, 10, 10);
      if (label && mapZoom > 0.85) {
        ctx.fillStyle = "#3a2c1c";
        ctx.font = "11px sans-serif";
        ctx.fillText(label, p.px + 8, p.py + 4);
      }
    };
    for (const place of PLACES) mark(place.x, place.z, place.kind === "car" ? "#2a2420" : place.kind === "lead" ? "#8d3a32" : "#5a4330", place.name.replace("Search ", ""));
    for (const item of h.map.loot || []) {
      const p = mapPoint(canvas, item.x, item.z);
      ctx.fillStyle = item.kind in PART_LABELS ? "#c0392b" : "#f4efe4";
      ctx.beginPath(); ctx.arc(p.px, p.py, 3, 0, Math.PI * 2); ctx.fill();
    }
    if (h.map.waypoint) mark(h.map.waypoint.x, h.map.waypoint.z, "#2e8b57", "Waypoint");
    const you = mapPoint(canvas, h.map.x, h.map.z);
    ctx.strokeStyle = "#c0392b";
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(you.px, you.py, 9, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = "#c0392b";
    ctx.beginPath(); ctx.arc(you.px, you.py, 4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#3a2c1c";
    ctx.font = "12px sans-serif";
    ctx.fillText("You", you.px + 12, you.py - 6);

    ctx.strokeStyle = "rgba(40,32,22,0.7)";
    ctx.beginPath();
    ctx.arc(w - 28, 28, 12, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = "#3a2c1c";
    ctx.font = "11px sans-serif";
    ctx.fillText("N", w - 32, 32);

    if (!canvas.dataset.bound) {
      canvas.dataset.bound = "1";
      canvas.addEventListener("click", (ev) => {
        const rect = canvas.getBoundingClientRect();
        const px = ((ev.clientX - rect.left) / rect.width) * canvas.width;
        const py = ((ev.clientY - rect.top) / rect.height) * canvas.height;
        const scale = 8.2 * mapZoom;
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

  function xpToReach(level) {
    let xp = 0;
    for (let i = 1; i < level; i++) xp += xpForLevel(i);
    return xp;
  }

  function editorScreen() {
    const studio = handlers.editorState ? handlers.editorState() : { maps: [], tool: "place", asset: "crate", count: 0 };
    const q = String(studio.query || "").trim().toLowerCase();
    const assets = STUDIO_ASSETS.filter((item) => !q || `${item.name} ${item.id}`.toLowerCase().includes(q));
    const selected = studio.selected;
    return `<section class="studio-shell">
      <aside class="studio-dock">
        <header class="studio-dock-head">
          <p class="kicker">Harlan Valley</p>
          <h1>STUDIO</h1>
          <p class="muted">Place the valley assets, add onto this map, or start a new one. Saved maps load when you play.</p>
        </header>
        <label class="studio-name">Map <input id="studio-map-name" maxlength="28" value="${escapeHtml(studio.name || "Harlan Valley")}" /></label>
        <div class="studio-map-list">
          ${(studio.maps || []).map((map) => `<button type="button" class="${map.id === studio.active ? "on" : ""}" data-map-pick="${map.id}"><strong>${escapeHtml(map.name)}</strong><em>${map.base === "blank" ? "New map" : "Harlan Valley"} · ${map.count}</em></button>`).join("")}
        </div>
        <div class="studio-row">
          <button type="button" data-act="map-valley">Add to valley</button>
          <button type="button" data-act="map-blank">New map</button>
          <button type="button" data-act="map-delete">Clear map</button>
        </div>
        <div class="studio-row">
          <button type="button" class="${studio.tool === "place" ? "on" : ""}" data-studio-tool="place">Place</button>
          <button type="button" class="${studio.tool === "select" ? "on" : ""}" data-studio-tool="select">Select</button>
          <button type="button" class="${studio.tool === "move" ? "on" : ""}" data-studio-tool="move">Move</button>
        </div>
        <input id="studio-asset-search" type="search" placeholder="Search assets" value="${escapeHtml(studio.query || "")}" />
        <div class="studio-asset-grid">
          ${assets.map((item) => `<button type="button" class="${studio.asset === item.id ? "on" : ""}" data-studio-asset="${item.id}">${escapeHtml(item.name)}</button>`).join("")}
        </div>
        <p class="studio-note">${studio.ready ? `${studio.count} placed` : "Loading valley assets…"}${selected ? ` · selected ${escapeHtml(assetLabel(selected.asset))}` : ""}</p>
        <div class="studio-row">
          <button type="button" data-act="studio-rotate">Rotate</button>
          <button type="button" data-act="studio-bigger">Bigger</button>
          <button type="button" data-act="studio-smaller">Smaller</button>
          <button type="button" data-act="studio-dup">Duplicate</button>
          <button type="button" data-act="studio-del">Delete</button>
        </div>
        <div class="studio-fly">
          <button type="button" data-fly="z" data-fly-val="-1">Forward</button>
          <button type="button" data-fly="z" data-fly-val="1">Back</button>
          <button type="button" data-fly="x" data-fly-val="-1">Left</button>
          <button type="button" data-fly="x" data-fly-val="1">Right</button>
          <button type="button" data-fly="up" data-fly-val="1">Up</button>
          <button type="button" data-fly="up" data-fly-val="-1">Down</button>
        </div>
        <div class="studio-row">
          <button type="button" class="gold" data-act="studio-play">Play this map</button>
          <button type="button" data-act="studio-export">Export</button>
          <button type="button" data-act="studio-import">Import</button>
          <button type="button" data-act="studio-leave">Leave</button>
        </div>
        <input id="studio-import-file" type="file" accept="application/json,.json" hidden />
        <p class="studio-keys">Drag to look. WASD fly. Space rises, Ctrl drops. Click the ground to place. R rotates, Delete removes.</p>
      </aside>
    </section>`;
  }

  function assetLabel(id) {
    const item = STUDIO_ASSETS.find((entry) => entry.id === id);
    return item ? item.name : id;
  }

  function studioBody() {
    const studio = handlers.studioState ? handlers.studioState() : {};
    if (studioCat === "powers") {
      return `<div class="studio-tools">
        <button class="${studio.godMode ? "on" : ""}" data-studio-flag="god">${studio.godMode ? "God Mode On" : "God Mode"}</button>
        <button class="${studio.noClip ? "on" : ""}" data-studio-flag="clip">${studio.noClip ? "No Clip On" : "No Clip"}</button>
        <button class="${studio.oneHit ? "on" : ""}" data-studio-flag="hit">${studio.oneHit ? "One Hit On" : "One Hit Kills"}</button>
        <button data-studio-grant="healself">Full Heal</button>
        <button data-studio-grant="giveall">Give Everything</button>
        <button data-studio-grant="clearz">Clear Zombies</button>
      </div>`;
    }
    if (studioCat === "level") {
      const ranked = levelFromXp(profile.xp || 0);
      return `<div class="studio-tools">
        <p>Level ${ranked.level} · ${profile.xp || 0} XP · ${profile.skulls || 0} skulls</p>
        <label>Level <input id="studio-level" type="number" min="1" max="40" value="${ranked.level}" /></label>
        <label>XP <input id="studio-xp" type="number" min="0" value="${profile.xp || 0}" /></label>
        <label>Skulls <input id="studio-skulls" type="number" min="0" value="${profile.skulls || 0}" /></label>
        <button data-act="studio-apply-level">Apply</button>
        <button data-act="studio-level-up">Level up</button>
      </div>`;
    }
    if (studioCat === "achieve") {
      const owned = profile.achievements || [];
      return `<div class="studio-achieve">${ACHIEVEMENTS.map((a) => `<button class="spawn-card ${owned.includes(a.id) ? "picked" : ""}" data-studio-achieve="${a.id}"><strong>${a.name}</strong><em>${owned.includes(a.id) ? "Unlocked" : "Locked"}</em></button>`).join("")}
        <button data-act="studio-unlock-all">Unlock all</button>
        <button data-act="studio-lock-all">Lock all</button>
      </div>`;
    }
    if (studioCat === "time") {
      return `<div class="studio-tools">
        <button data-studio-grant="day">Force Day</button>
        <button data-studio-grant="night">Force Night</button>
        <button data-studio-diff="ember">Ember</button>
        <button data-studio-diff="nightfall">Nightfall</button>
        <button data-studio-diff="blackout">Blackout</button>
        <label>Fog <input id="studio-fog" type="range" min="0" max="80" value="${Math.round((studio.fog == null ? 0.03 : studio.fog) * 1000)}" /></label>
        <button data-act="studio-fog-reset">Reset fog</button>
        <p class="muted">${studio.phase || "day"} ${studio.dayIndex || 1} · ${studio.difficulty || "nightfall"}</p>
      </div>`;
    }
    const items = studioItems(studioCat, studioQuery, studioRecent);
    if (!items.length) return `<p class="muted">Nothing in this list.</p>`;
    return `<div class="spawn-grid">${items.map((item) => `<button class="spawn-card ${studioPick === item.id ? "picked" : ""}" data-studio-grant="${item.id}" data-amount="${item.amount}">${itemIcon(item.icon)}<strong>${item.name}</strong><em>${item.blurb}</em><b>+${item.amount}</b></button>`).join("")}</div>`;
  }

  function suppliesScreen() {
    const studio = handlers.studioState ? handlers.studioState() : {};
    const counts = Object.fromEntries(STUDIO_CATS.map(([id]) => [id, studioItems(id, "", studioRecent).length]));
    return `<div class="modal spawn-modal"><div class="spawn-panel studio-panel">
      <div class="studio-powers">
        <button class="${studio.godMode ? "on" : ""}" data-studio-flag="god">God Mode</button>
        <button class="${studio.noClip ? "on" : ""}" data-studio-flag="clip">No Clip</button>
        <button class="${studio.oneHit ? "on" : ""}" data-studio-flag="hit">One Hit</button>
        <button data-studio-grant="giveall">Give All</button>
        <button data-studio-catjump="level">Level / XP</button>
        <button data-studio-catjump="achieve">Achievements</button>
      </div>
      <div class="row"><h2>SPAWN</h2><span class="admin-tag">ADMIN</span><span class="grow"></span><span class="skulls">${profile.skulls || 0} skulls</span><button class="close-x" data-act="resume">×</button></div>
      <div class="studio-search">
        <input id="studio-search" type="search" placeholder="Search weapons, items, zombies…" value="${escapeHtml(studioQuery)}" />
        <button data-studio-catjump="all">All</button>
        <button data-studio-catjump="weapons">Weapons</button>
        <button data-studio-catjump="ammo">Ammo</button>
        <button data-studio-catjump="heal">Healing</button>
      </div>
      <div class="spawn-layout">
        <div class="spawn-cats">${STUDIO_CATS.map(([id, label]) => `<button data-studio-cat="${id}" class="${studioCat === id ? "active" : ""}">${label}<small>${counts[id] || ""}</small></button>`).join("")}</div>
        <div class="spawn-list">${studioBody()}</div>
      </div>
      <p class="muted studio-note">${escapeHtml(note) || "Click a card to put it on your survivor. Shift-click gives the listed stack."}</p>
      <p class="studio-keys"><kbd>B</kbd> close · <kbd>Enter</kbd> spawn · <kbd>Shift</kbd>+<kbd>Enter</kbd> spawn stack · <kbd>Tab</kbd> category · <kbd>Esc</kbd> close</p>
    </div></div>`;
  }

  function pauseModal() {
    const h = hudState || {};
    const remain = clock(h.remain || 0);
    const phaseLine = h.phase === "night" ? `DAWN IN ${remain}` : `NIGHT 1 IN ${remain}`;
    return `<div class="pause-layer">
      <aside class="pause-panel">
        <p class="pause-live"><i></i> LIVE · DAY ${h.dayIndex || 1} · ${phaseLine}</p>
        <h2>${escapeHtml(profile.name).toUpperCase()}'S GAME</h2>
        <p class="pause-meta"><span>F756E8</span> NIGHTFALL (STANDARD) · PUBLIC · 1 UP</p>
        <button class="gold pause-back" data-act="resume"><span>→ BACK TO THE GAME</span><kbd>ENTER</kbd></button>
        <p class="kicker">Squad</p>
        <button class="pause-row" data-act="copy-link"><span>Invite friends</span><small>COPY LINK</small></button>
        <button class="pause-row" data-act="toggle-surv"><span>Friends</span><small><b class="new-pip">4</b> NEW · 0 ONLINE</small></button>
        <p class="kicker">Progress</p>
        <button class="pause-row" data-act="open-inv"><span>Inventory</span><small>GEAR · CRAFT</small></button>
        <button class="pause-row" data-act="open-map"><span>Map</span><small>HARLAN VALLEY</small></button>
        <button class="pause-row" data-act="open-inv"><span>Perks</span><small>LV ${ranked().level}</small></button>
        <button class="pause-row" data-run="achievements"><span>Achievements</span><small>${(profile.achievements || []).length} / ${ACHIEVEMENTS.length}</small></button>
        <button class="pause-row pause-idle"><span>The Undead</span><small>22 / 22 SEEN</small></button>
        <button class="pause-row pause-idle"><span>Field notes</span><small>TONIGHT · TRACKED</small></button>
        <p class="kicker">Options</p>
        <button class="pause-row" data-go="settings"><span>Settings</span><small>MOUSE · SOUND · VIDEO</small></button>
        <button class="pause-row" data-go="settings"><span>Keys & controls</span><small>EVERY CONTROL</small></button>
        <button class="pause-leave" data-act="abandon">← LEAVE GAME</button>
        <p class="pause-note">Leaving at once. What you found drops for the team; your starting kit goes with you. You're the only one here, so the run ends.</p>
        <p class="pause-keys"><kbd>↑</kbd><kbd>↓</kbd> SELECT (STOPS AT THE ENDS) · <kbd>ENTER</kbd> OPEN</p>
      </aside>
      <button class="click-play" data-act="resume">→ CLICK ANYWHERE HERE TO PLAY</button>
    </div>`;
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
            ${walkerArt()}
            <p class="muted">YOU LAST FELL TO · DAY ${e.day || 1}</p>
            <h2>WALKER</h2>
            <p>Slow and clumsy on its own, deadly in a crowd. Go for the head.</p>
          </div>
        </div>
        <div class="summary-foot">
          <span class="muted">Next run starts from the menu.</span>
          <button class="ghost" data-act="invite">Invite</button>
          <button class="gold" data-go="title">Leave game</button>
        </div>
      </section>`;
    }
    return `<div class="modal"><div class="panel"><h2>YOU GOT OUT</h2><p>Nights ${e.nights || 0} · Kills ${e.kills || 0} · XP ${e.xp || 0}</p><button class="gold" data-go="title">Back to menu</button></div></div>`;
  }

  function deathFlash() {
    const e = endState || {};
    return `${hudScreen()}<div class="modal death"><div class="panel death-card">
      <h2>YOU DIED</h2>
      <div class="death-row">${walkerArt()}<div><p class="kicker">KILLED BY</p><h3>WALKER</h3><p class="muted">${escapeHtml(e.killer || "Walker")}</p></div></div>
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

  function paintArt() {
    // The menu now looks through to the live 3D road behind this fade.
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
    else if (screen === "studio") html = editorScreen();
    if (coach) html += coachModal();
    root.innerHTML = html;
    root.style.pointerEvents = screen === "loading" || screen === "studio" ? "none" : "auto";
    paintArt();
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
    const mapName = root.querySelector("#studio-map-name");
    if (mapName) {
      mapName.addEventListener("change", () => {
        if (handlers.renameMap) handlers.renameMap(mapName.value);
      });
    }
    const assetSearch = root.querySelector("#studio-asset-search");
    if (assetSearch) {
      assetSearch.addEventListener("input", () => {
        if (handlers.setStudioQuery) handlers.setStudioQuery(assetSearch.value);
        render();
        const again = root.querySelector("#studio-asset-search");
        if (again) {
          again.focus();
          again.setSelectionRange(again.value.length, again.value.length);
        }
      });
    }
    const importFile = root.querySelector("#studio-import-file");
    if (importFile) {
      importFile.addEventListener("change", () => {
        const file = importFile.files && importFile.files[0];
        if (!file || !handlers.importMap) return;
        file.text().then((text) => {
          handlers.importMap(text);
          render();
        }).catch(() => {});
      });
    }
    root.querySelectorAll("[data-fly]").forEach((btn) => {
      const axis = btn.dataset.fly;
      const value = Number(btn.dataset.flyVal) || 0;
      const stop = () => { if (handlers.setStudioHold) handlers.setStudioHold(axis, 0); };
      btn.addEventListener("pointerdown", (ev) => {
        ev.preventDefault();
        if (handlers.setStudioHold) handlers.setStudioHold(axis, value);
      });
      btn.addEventListener("pointerup", stop);
      btn.addEventListener("pointerleave", stop);
      btn.addEventListener("pointercancel", stop);
    });
    const studioSearch = root.querySelector("#studio-search");
    if (studioSearch) {
      studioSearch.addEventListener("input", () => {
        studioQuery = studioSearch.value;
        if (studioCat !== "all" && studioCat !== "recent") studioCat = "all";
        render();
        const again = root.querySelector("#studio-search");
        if (again) {
          again.focus();
          again.setSelectionRange(again.value.length, again.value.length);
        }
      });
    }
    const fog = root.querySelector("#studio-fog");
    if (fog) {
      fog.addEventListener("input", () => {
        if (handlers.setFog) handlers.setFog(Number(fog.value) / 1000);
      });
    }
    const search = root.querySelector("#achieve-search");
    if (search) {
      search.addEventListener("input", () => {
        achieveQuery = search.value;
        render();
        const again = root.querySelector("#achieve-search");
        if (again) {
          again.focus();
          again.setSelectionRange(again.value.length, again.value.length);
        }
      });
    }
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
    if (compass) compass.innerHTML = compassHtml(h.yaw || 0, h);
    drawMinimap(h);
    const nightfall = h.phase === "day" ? h.remain || 0 : 0;
    setText("#car-count", `${h.carCount || 0}/7`);
    setText("#obj-text", h.objective || "");
    setText("#day-label", `${h.phase === "night" ? "NIGHT" : "DAY"} ${h.dayIndex || 1}`);
    setText("#nightfall", h.phase === "day" ? `NIGHTFALL IN ${clock(nightfall)}` : `DAWN IN ${clock(h.remain || 0)}`);
    const skullLine = root.querySelector("#skull-line");
    if (skullLine) skullLine.innerHTML = `<i class="mini-skull"></i>${h.skulls || 0} SKULLS`;
    const bandageLine = root.querySelector("#bandage-line");
    if (bandageLine) bandageLine.innerHTML = `<i class="mini-cross"></i>${h.bandages || 0} BANDAGES`;
    setText("#vital-skulls", String(h.skulls || 0));
    setText("#vital-bandages", String(h.bandages || 0));
    const perf = root.querySelector("#perf-line");
    if (perf) {
      const now = performance.now();
      const dt = paintHud.prev ? now - paintHud.prev : 16;
      paintHud.prev = now;
      const frameMs = Math.min(dt, 100);
      paintHud.fps = paintHud.fps ? paintHud.fps * 0.85 + (1000 / Math.max(8, frameMs)) * 0.15 : 30;
      perf.textContent = `1/1 · ${frameMs.toFixed(0)} ms · ${Math.round(paintHud.fps)} fps`;
    }
    setText("#banner-day", `${(h.phase || "day").toUpperCase()} ${h.dayIndex || 1}`);
    setText("#banner-msg", h.message || "");
    const banner = root.querySelector("#day-banner");
    if (banner) banner.hidden = !h.banner;
    const place = root.querySelector("#place-tag");
    if (place) place.hidden = !h.banner;
    setText("#hp-num", `+ ${Math.round(h.health || 0)}`);
    const armorPct = h.armorMax ? Math.round(((h.armor || 0) / h.armorMax) * 100) : 0;
    setText("#stam-num", `${Math.round(h.traveled || 0)}m`);
    setText("#armor-num", `${armorPct}%`);
    const magNow = h.weapon === "rifle" ? h.rifleMag || 0 : h.mag || 0;
    const resNow = h.weapon === "rifle" ? h.rifleReserve || 0 : h.reserve || 0;
    setText("#side-ammo", String(magNow));
    setText("#weapon-name", weaponLabel(h));
    setText("#ammo-mag", h.weapon === "knife" || h.downed ? "" : String(magNow));
    setText("#ammo-line", h.weapon === "knife" || h.downed ? "" : `/ ${resNow}`);
    setText("#ammo-cal", h.weapon === "rifle" ? "7.62" : h.weapon === "pistol" ? "9mm" : "Melee");
    const toast = root.querySelector("#loot-toast");
    if (toast) {
      toast.textContent = h.toast || "";
      toast.classList.toggle("show", !!h.toast);
    }
    const parts = root.querySelector("#part-row");
    if (parts) parts.innerHTML = partIcons(h.carParts, h.fuel);
    const sil = root.querySelector("#gun-sil");
    if (sil) sil.innerHTML = icon(h.downed ? "skull" : h.weapon === "rifle" ? "rifle" : h.weapon === "pistol" ? "pistol" : "knife");
    root.querySelectorAll(".slots [data-equip]").forEach((slot) => {
      slot.classList.toggle("on", slot.dataset.equip === h.weapon);
    });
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
    if (bleed) bleed.textContent = Math.max(0, h.bleed || 0).toFixed(0);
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
    if (screen === "pause" && !e.target.closest("button") && e.target.closest(".pause-layer")) {
      handlers.resume();
      return;
    }
    const btn = e.target.closest("button");
    if (!btn) return;
    handlers.uiSound();
    if (btn.dataset.perkpick) { perkPick = btn.dataset.perkpick; render(); return; }
    if (btn.dataset.perkbranch) {
      const first = PERKS.find((p) => p.branch === btn.dataset.perkbranch);
      if (first) perkPick = first.id;
      render();
      return;
    }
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
    if (btn.dataset.ashow) { achieveShow = btn.dataset.ashow; render(); return; }
    if (btn.dataset.learn) {
      const recipe = RECIPES.find((r) => r.id === btn.dataset.learn);
      if (!recipe || profile.recipes.includes(recipe.id) || (profile.skulls || 0) < recipe.cost) return;
      profile.skulls -= recipe.cost;
      profile.recipes.push(recipe.id);
      saveProfile(profile);
      render();
      return;
    }
    if (btn.dataset.run) {
      runTab = btn.dataset.run;
      if (screen === "pause") handlers.openInventory();
      else render();
      return;
    }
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
    if (btn.dataset.mapPick && handlers.selectMap) { handlers.selectMap(btn.dataset.mapPick); render(); return; }
    if (btn.dataset.studioTool && handlers.setStudioTool) { handlers.setStudioTool(btn.dataset.studioTool); render(); return; }
    if (btn.dataset.studioAsset && handlers.setStudioAsset) { handlers.setStudioAsset(btn.dataset.studioAsset); render(); return; }
    if (btn.dataset.studioCat) { studioCat = btn.dataset.studioCat; render(); return; }
    if (btn.dataset.studioCatjump) { studioCat = btn.dataset.studioCatjump; render(); return; }
    if (btn.dataset.studioFlag) {
      const studio = handlers.studioState ? handlers.studioState() : {};
      if (btn.dataset.studioFlag === "god" && handlers.setGodMode) handlers.setGodMode(!studio.godMode);
      if (btn.dataset.studioFlag === "clip" && handlers.setNoClip) handlers.setNoClip(!studio.noClip);
      if (btn.dataset.studioFlag === "hit" && handlers.setOneHit) handlers.setOneHit(!studio.oneHit);
      render();
      return;
    }
    if (btn.dataset.studioGrant) {
      const id = btn.dataset.studioGrant;
      const stack = e.shiftKey ? Number(btn.dataset.amount || 1) : Number(btn.dataset.amount || 1);
      studioPick = id;
      studioRecent = [id, ...studioRecent.filter((item) => item !== id)].slice(0, 12);
      note = handlers.studioGrant ? handlers.studioGrant(id, stack) : "";
      render();
      return;
    }
    if (btn.dataset.studioAchieve) {
      const id = btn.dataset.studioAchieve;
      const owned = profile.achievements || [];
      profile.achievements = owned.includes(id) ? owned.filter((item) => item !== id) : [...owned, id];
      saveProfile(profile);
      render();
      return;
    }
    if (btn.dataset.studioDiff && handlers.setDifficulty) {
      handlers.setDifficulty(btn.dataset.studioDiff);
      note = `Difficulty ${btn.dataset.studioDiff}.`;
      render();
      return;
    }
    if (btn.dataset.bind) { listening = `${btn.dataset.bind}:${btn.dataset.slot}`; render(); return; }
    const act = btn.dataset.act;
    if (act === "quick") handlers.start({ mode: "escape", difficulty: "nightfall" });
    if (act === "open-studio" && handlers.openStudio) handlers.openStudio();
    if (act === "studio-leave" && handlers.leaveStudio) handlers.leaveStudio();
    if (act === "studio-play" && handlers.playStudio) handlers.playStudio();
    if (act === "map-valley" && handlers.createMap) { handlers.createMap("valley"); render(); }
    if (act === "map-blank" && handlers.createMap) { handlers.createMap("blank"); render(); }
    if (act === "map-delete" && handlers.deleteMap) { handlers.deleteMap(); render(); }
    if (act === "studio-rotate" && handlers.studioRotate) { handlers.studioRotate(); render(); }
    if (act === "studio-bigger" && handlers.studioScale) { handlers.studioScale(0.15); render(); }
    if (act === "studio-smaller" && handlers.studioScale) { handlers.studioScale(-0.15); render(); }
    if (act === "studio-dup" && handlers.studioDuplicate) { handlers.studioDuplicate(); render(); }
    if (act === "studio-del" && handlers.studioDelete) { handlers.studioDelete(); render(); }
    if (act === "studio-export" && handlers.exportMap) handlers.exportMap();
    if (act === "studio-import") {
      const file = root.querySelector("#studio-import-file");
      if (file) file.click();
    }
    if (act === "host-start") handlers.start(host);
    if (act === "resume") handlers.resume();
    if (act === "copy-link") {
      const link = location.href;
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(link).catch(() => {});
      note = "Link copied.";
    }
    if (act === "abandon") handlers.abandon();
    if (act === "close-settings") handlers.closeSettings();
    if (act === "reset-binds") { resetBinds(profile); render(); }
    if (act === "coach-done") { coach = false; profile.coached = true; saveProfile(profile); handlers.coachDone(); }
    if (act === "open-inv") handlers.openInventory();
    if (act === "open-map") handlers.openMap();
    if (act === "open-supplies") handlers.openSupplies();
    if (act === "studio-unlock-all") { profile.achievements = ACHIEVEMENTS.map((a) => a.id); saveProfile(profile); render(); }
    if (act === "studio-lock-all") { profile.achievements = []; saveProfile(profile); render(); }
    if (act === "studio-level-up") {
      const next = Math.min(40, (profile.level || 1) + 1);
      profile.xp = xpToReach(next);
      profile.level = next;
      saveProfile(profile);
      render();
    }
    if (act === "studio-apply-level") {
      const levelEl = root.querySelector("#studio-level");
      const xpEl = root.querySelector("#studio-xp");
      const skullEl = root.querySelector("#studio-skulls");
      const level = Math.max(1, Math.min(40, Number(levelEl && levelEl.value) || 1));
      profile.xp = Math.max(0, Number(xpEl && xpEl.value) || xpToReach(level));
      if (levelEl && Number(levelEl.value) !== levelFromXp(profile.xp).level) profile.xp = xpToReach(level);
      profile.level = levelFromXp(profile.xp).level;
      profile.skulls = Math.max(0, Number(skullEl && skullEl.value) || 0);
      saveProfile(profile);
      note = `Level ${profile.level}.`;
      render();
    }
    if (act === "studio-fog-reset" && handlers.setFog) { handlers.setFog(null); render(); }
    if (act === "toggle-surv") { showSurvivors = !showSurvivors; render(); }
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
    if (screen === "supplies" && !listening) {
      if (e.code === "Escape" || e.code === "KeyB") {
        e.preventDefault();
        handlers.resume();
        return;
      }
      if (e.code === "Tab") {
        e.preventDefault();
        const ids = STUDIO_CATS.map(([id]) => id);
        const at = Math.max(0, ids.indexOf(studioCat));
        studioCat = ids[(at + (e.shiftKey ? ids.length - 1 : 1)) % ids.length];
        render();
        return;
      }
      if (e.code === "Enter" && studioPick && handlers.studioGrant) {
        e.preventDefault();
        const item = studioItems("all", "", []).find((entry) => entry.id === studioPick);
        note = handlers.studioGrant(studioPick, e.shiftKey && item ? item.amount : item ? item.amount : 1);
        render();
        return;
      }
    }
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
    showLoading() {
      screen = "loading";
      render();
      window.setTimeout(() => {
        const label = root.querySelector(".load-bar strong");
        if (label && screen === "loading") label.textContent = "WARMING UP SHADERS";
      }, 1000);
    },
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
    refreshStudio() {
      if (screen === "studio") render();
    },
    openSettingsTab(tab) { settingsTab = tab; screen = "settings"; render(); },
  };
}

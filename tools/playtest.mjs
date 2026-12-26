import fs from "fs";
import puppeteer from "puppeteer-core";

const url = process.argv[2] || "http://127.0.0.1:5173/ztranded/";
const maps = ["ward", "rail", "dock"];

function note(list, severity, text) {
  list.push({ severity, text });
}

async function hud(page) {
  return page.evaluate(() => window.__outbreak.hud());
}

async function fps(page) {
  return page.evaluate(() => new Promise((resolve) => {
    let frames = 0;
    const start = performance.now();
    function tick(now) {
      frames += 1;
      if (now - start > 1200) resolve(Math.round(frames / ((now - start) / 1000)));
      else requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  }));
}

async function overlaps(page) {
  return page.evaluate(() => {
    const names = ["#minimap", ".mission", ".squad", ".vitals", ".gunhud", ".clock", "#stick", "#fire", "#use"];
    const boxes = names.map((sel) => {
      const el = document.querySelector(sel);
      if (!el) return null;
      const style = getComputedStyle(el);
      if (style.display === "none") return null;
      const r = el.getBoundingClientRect();
      return { sel, left: r.left, top: r.top, right: r.right, bottom: r.bottom };
    }).filter(Boolean);
    const hits = [];
    for (let i = 0; i < boxes.length; i++) {
      for (let j = i + 1; j < boxes.length; j++) {
        const a = boxes[i];
        const b = boxes[j];
        const hit = !(a.right < b.left || a.left > b.right || a.bottom < b.top || a.top > b.bottom);
        if (hit) hits.push(a.sel + " overlaps " + b.sel);
      }
    }
    return hits;
  });
}

async function playMap(page, mapId, findings) {
  await page.goto(url, { waitUntil: "networkidle0", timeout: 30000 });
  await page.waitForSelector("[data-map]", { timeout: 20000 });
  await page.click(`[data-map="${mapId}"]`);
  await new Promise((r) => setTimeout(r, 700));
  const start = await hud(page);
  const rate = await fps(page);
  if (rate < 30) note(findings, "high", `${start.map} ran at ${rate} fps in the test browser.`);
  if (start.bots.length !== 3) note(findings, "high", `${start.map} started with ${start.bots.length} bots instead of 3.`);

  const began = Date.now();
  let last = start;
  let stuck = 0;
  let shots = 0;
  await page.keyboard.down("KeyW");
  await page.mouse.down();
  while (Date.now() - began < 70000) {
    const state = await hud(page);
    if (state.mode !== "play") {
      last = state;
      break;
    }
    const goal = state.goal;
    const dx = goal.x - state.x;
    const dz = goal.z - state.z;
    const dist = Math.hypot(dx, dz);
    const holding = state.objective.toLowerCase().includes("hold");
    if (!holding || dist > 4) {
      await page.evaluate((yaw) => window.__outbreak.face(yaw), Math.atan2(-dx, -dz));
    } else {
      const threat = state.zombies.slice().sort((a, b) => Math.hypot(a.x - state.x, a.z - state.z) - Math.hypot(b.x - state.x, b.z - state.z))[0];
      if (threat) await page.evaluate((yaw) => window.__outbreak.face(yaw), Math.atan2(-(threat.x - state.x), -(threat.z - state.z)));
      await page.keyboard.up("KeyW");
    }
    if (state.mag <= 0) await page.keyboard.press("KeyR");
    if (Math.hypot(state.x - last.x, state.z - last.z) < 0.08 && (!holding || dist > 4)) stuck += 1;
    else stuck = 0;
    if (stuck === 8) {
      await page.keyboard.down("KeyD");
      await new Promise((r) => setTimeout(r, 350));
      await page.keyboard.up("KeyD");
    }
    if (stuck > 18) {
      note(findings, "high", `${state.map} got stuck near ${state.x.toFixed(1)}, ${state.z.toFixed(1)} while trying to ${state.objective}.`);
      break;
    }
    shots += 1;
    last = state;
    if (!holding || dist > 4) await page.keyboard.down("KeyW");
    await new Promise((r) => setTimeout(r, 140));
  }
  await page.keyboard.up("KeyW");
  await page.mouse.up();
  const end = await hud(page);
  const over = await page.evaluate(() => document.querySelector("#over")?.innerText || "");
  if (end.mode === "dead" || over.includes("run is over")) note(findings, "high", `${start.map} killed the playtest bot. HP ended at ${Math.round(end.hp)}.`);
  if (!over.includes("Mission complete")) note(findings, "medium", `${start.map} was not finished. Last objective: ${end.objective}.`);
  if (end.bots.some((bot) => bot.down)) note(findings, "medium", `${start.map} left a bot down: ${end.bots.filter((bot) => bot.down).map((bot) => bot.name).join(", ")}.`);
  if (end.reserve === 0 && end.mag === 0) note(findings, "medium", `${start.map} ran the rifle dry.`);
  return {
    map: start.map,
    fps: rate,
    seconds: Math.round((Date.now() - began) / 1000),
    kills: end.kills,
    hp: Math.round(end.hp),
    step: end.step,
    steps: end.steps,
    finished: over.includes("Mission complete"),
    botsDown: end.bots.filter((bot) => bot.down).map((bot) => bot.name),
  };
}

const browser = await puppeteer.launch({
  executablePath: "/usr/bin/google-chrome",
  headless: "new",
  args: ["--no-sandbox", "--use-gl=angle", "--use-angle=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist"],
});
const page = await browser.newPage();
const errors = [];
page.on("pageerror", (error) => errors.push(String(error)));
await page.setViewport({ width: 1280, height: 720 });

const findings = [];
const runs = [];
for (const mapId of maps) runs.push(await playMap(page, mapId, findings));
if (errors.length) note(findings, "high", "The page threw: " + errors.join(" | "));

await page.setViewport({ width: 844, height: 390, isMobile: true, hasTouch: true });
await page.goto(url, { waitUntil: "networkidle0" });
await page.click("[data-map=ward]");
await new Promise((r) => setTimeout(r, 600));
const phoneHits = await overlaps(page);
for (const hit of phoneHits) note(findings, "medium", "Phone HUD: " + hit + ".");
await page.screenshot({ path: "/opt/cursor/artifacts/ztranded-playtest-phone.png" });

const desktop = await page.evaluate(() => window.__outbreak.hud());
if (desktop.zombies.length < 8) note(findings, "low", "Very few zombies were alive by the end of the phone check.");

const report = { url, runs, findings };
fs.writeFileSync("/tmp/ztranded-playtest.json", JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
await browser.close();

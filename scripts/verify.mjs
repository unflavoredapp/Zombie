import puppeteer from "puppeteer-core";
import fs from "node:fs";

const out = "/tmp/survive-verify";
fs.mkdirSync(out, { recursive: true });

const browser = await puppeteer.launch({
  executablePath: "/usr/bin/google-chrome",
  headless: "new",
  args: ["--no-sandbox", "--use-gl=angle", "--use-angle=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist"],
});

const errors = [];
const page = await browser.newPage();
page.on("pageerror", (err) => errors.push(String(err)));
page.on("console", (msg) => {
  if (msg.type() === "error") errors.push(msg.text());
});

await page.setViewport({ width: 1280, height: 720 });
await page.goto("http://127.0.0.1:5173/", { waitUntil: "domcontentloaded", timeout: 60000 });
await page.evaluate(() => localStorage.clear());
await page.reload({ waitUntil: "domcontentloaded", timeout: 60000 });
await page.waitForSelector("h1.title");
await page.screenshot({ path: `${out}/01-menu.png` });

await page.click('[data-go="recipes"]');
await page.waitForSelector(".sheet");
await page.screenshot({ path: `${out}/02-recipes.png` });
const recipesText = await page.$eval(".sheet", (el) => el.textContent);

await page.click('[data-go="achievements"]');
await page.waitForSelector(".achieve-grid");
await page.screenshot({ path: `${out}/03-achievements.png` });

await page.click('[data-go="title"]');
await page.click('[data-act="quick"]');
await page.waitForSelector(".load-screen");
await page.screenshot({ path: `${out}/04-loading.png` });
await page.waitForFunction(() => window.__survive.debug().mode === "run", { timeout: 10000 });
await new Promise((r) => setTimeout(r, 1600));
await page.screenshot({ path: `${out}/05-hud.png` });
const hudText = await page.evaluate(() => document.body.innerText);

const before = await page.evaluate(() => window.__survive.debug());
await page.keyboard.down("KeyW");
await new Promise((r) => setTimeout(r, 1200));
await page.keyboard.up("KeyW");
const afterMove = await page.evaluate(() => window.__survive.debug());

await page.keyboard.press("KeyI");
await page.waitForSelector(".run-sheet");
await page.screenshot({ path: `${out}/06-inventory.png` });
const invText = await page.evaluate(() => document.body.innerText);
await page.click('[data-run="map"]');
await new Promise((r) => setTimeout(r, 100));
await page.screenshot({ path: `${out}/07-map.png` });
const mapText = await page.evaluate(() => document.body.innerText);
await page.click('[data-act="resume"]');
await page.waitForFunction(() => window.__survive.debug().mode === "run");

await page.evaluate(() => {
  window.__survive.spawnFront();
  window.__survive.melee();
});
await new Promise((r) => setTimeout(r, 320));
await page.screenshot({ path: `${out}/08a-kill.png` });
const killShown = await page.$eval(".kill-skull", (el) => el.classList.contains("show"));
const hitShown = await page.$eval(".crosshair", (el) => el.classList.contains("hit") || el.classList.contains("kill"));
const kills = await page.evaluate(() => window.__survive.debug().kills || 0);
await page.evaluate(() => window.__survive.hurt(200));
await page.waitForSelector(".downed");
await page.screenshot({ path: `${out}/08-downed.png` });
await page.click('[data-act="give-up"]');
await page.waitForSelector(".death-card");
await page.screenshot({ path: `${out}/09-died.png` });
const died = await page.evaluate(() => document.body.innerText.includes("YOU DIED"));
await page.click('[data-act="show-summary"]');
await page.waitForSelector(".summary-screen");
await page.screenshot({ path: `${out}/09b-summary.png` });
const summary = await page.evaluate(() => document.body.innerText.includes("EVERYONE DIED") && document.body.innerText.includes("WALKER"));

const phone = await browser.newPage();
phone.on("pageerror", (err) => errors.push("phone " + String(err)));
await phone.setViewport({ width: 844, height: 390, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
await phone.goto("http://127.0.0.1:5173/", { waitUntil: "domcontentloaded", timeout: 60000 });
await phone.evaluate(() => localStorage.clear());
await phone.reload({ waitUntil: "domcontentloaded", timeout: 60000 });
await phone.click('[data-act="quick"]');
const coach = await phone.$('[data-act="coach-done"]');
if (coach) await coach.click();
await phone.waitForFunction(() => window.__survive.debug().mode === "run", { timeout: 10000 });
await new Promise((r) => setTimeout(r, 1600));
const phoneBefore = await phone.evaluate(() => window.__survive.debug());
await phone.touchscreen.touchStart(150, 280);
await phone.touchscreen.touchMove(150, 230);
await new Promise((r) => setTimeout(r, 700));
await phone.touchscreen.touchEnd();
const phoneAfter = await phone.evaluate(() => window.__survive.debug());
await phone.screenshot({ path: `${out}/10-iphone.png` });

const report = {
  recipes: recipesText.includes("LEARNED") && recipesText.includes("Rope"),
  hud: hudText.includes("ESCAPE") && hudText.includes("NIGHTFALL"),
  inventory: invText.includes("EQUIPPED GEAR") && invText.includes("Padded Jacket"),
  map: mapText.includes("HARLAN VALLEY") && mapText.includes("THE CAR"),
  moved: Math.hypot(afterMove.x - before.x, afterMove.z - before.z),
  died,
  killShown,
  hitShown,
  kills,
  summary,
  phoneMove: Math.hypot(phoneAfter.x - phoneBefore.x, phoneAfter.z - phoneBefore.z),
  phoneTouch: phoneAfter.touch,
  errors,
};
console.log(JSON.stringify(report, null, 2));
await browser.close();
if (errors.length || !report.recipes || !report.hud || !report.inventory || !report.map || report.moved < 0.3 || !died || !summary || !killShown || !hitShown || kills < 1 || report.phoneMove < 0.2) process.exit(1);

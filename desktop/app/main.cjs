// oneshotGG on the desktop: the launcher (launcher.html) and the game's own window. The game is the same server and page as ever, kept in ../../game:
// the launcher checks its files, starts the server on this PC and loads the lobby out of sight, and Launch puts it on the whole screen.
const { app, BrowserWindow, ipcMain, shell, session, Menu } = require('electron');
const { spawn } = require('node:child_process');
const { createServer } = require('node:net');
const { existsSync, mkdirSync, readFileSync, writeFileSync, createWriteStream, statSync } = require('node:fs');
const { join } = require('node:path');

const HOME = process.env.ONESHOT_HOME || join(__dirname, '..', '..'); // where the .exe is
const GAME = join(HOME, 'game'), DATA = join(HOME, 'data');
const NODE = process.platform === 'win32' ? join(HOME, 'node', 'node.exe') : process.env.ONESHOT_NODE || 'node';
const PORT0 = 3310; // (always the same one if it can be had: what the page keeps - settings, loadout - is kept by address)
app.setName('oneshotGG');
app.setPath('userData', join(DATA, 'app'));
// the faster of two graphics chips, sound from the first moment, and no slowing down while something is over it
app.commandLine.appendSwitch('force_high_performance_gpu');
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
app.commandLine.appendSwitch('disable-renderer-backgrounding');
Menu.setApplicationMenu(null);

let launcher = null, game = null, server = null, origin = '', quitting = false, busy = false, ready = false;
const tell = (what, v) => launcher && !launcher.isDestroyed() && launcher.webContents.send(what, v);
const optionsAt = join(DATA, 'launcher.json');
const options = () => {
  try {
    return { fullscreen: true, ...JSON.parse(readFileSync(optionsAt, 'utf8')) };
  } catch {
    return { fullscreen: true };
  }
};
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => {
    const w = game?.isVisible() ? game : launcher;
    if (w?.isMinimized()) w.restore();
    w?.focus();
  });
  app.whenReady().then(open);
}

function open() {
  mkdirSync(DATA, { recursive: true });
  session.defaultSession.setPermissionRequestHandler((wc, what, done, d) => done(!!origin && (d.requestingUrl || wc.getURL()).startsWith(`${origin}/`) && ['pointerLock', 'fullscreen', 'media', 'clipboard-sanitized-write', 'keyboardLock'].includes(what)));
  launcher = new BrowserWindow({ width: 800, height: 580, frame: false, resizable: false, maximizable: false, show: false, backgroundColor: '#0b1016', title: 'oneshotGG', icon: join(__dirname, 'icon.png'), webPreferences: { preload: join(__dirname, 'preload.cjs'), sandbox: true } });
  launcher.loadFile(join(__dirname, 'launcher.html'));
  launcher.once('ready-to-show', () => (launcher.show(), prepare()));
  launcher.on('closed', () => {
    launcher = null;
    if (!game?.isVisible()) app.quit();
  });
}

// ---------------------------------------------------------------- the bars
// each file there and as long as it should be (or, asked for, the same byte for byte)
async function check(deep) {
  const { createHash } = require('node:crypto');
  const { readFile } = require('node:fs/promises');
  const list = JSON.parse(readFileSync(join(GAME, 'files.json'), 'utf8')), bad = [];
  let done = 0, told = 0;
  const all = list.reduce((s, f) => s + f[1], 0) || 1;
  for (const [name, size, sum] of list) {
    const at = join(GAME, name);
    let ok = existsSync(at) && statSync(at).size === size;
    if (ok && deep) ok = createHash('sha256').update(await readFile(at)).digest('hex').slice(0, 16) === sum;
    if (!ok) bad.push(name);
    done += size;
    if (done - told > all / 60) (told = done), tell('bar', { now: done / all, all: (done / all) * 0.3, text: name.split('/').pop() }), await wait(8);
  }
  return bad;
}
const free = (port) => new Promise((r) => {
  const s = createServer();
  s.once('error', () => r(false));
  s.listen(port, () => s.close(() => r(true)));
});
async function serve() {
  let port = PORT0;
  while (!(await free(port)) && port < PORT0 + 20) port++;
  const log = createWriteStream(join(DATA, 'log.txt'));
  log.on('error', () => {});
  const p = (server = spawn(NODE, ['run.mjs'], { cwd: GAME, windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'], env: { ...process.env, PORT: String(port), NODE_ENV: 'development', DATABASE_URL: `pglite:${join(DATA, 'pglite')}`, HANDOFF: '0', DEV_ADMIN: '1' } }));
  let gone = null;
  p.on('error', (err) => (gone = err.message));
  p.on('exit', (code) => {
    gone ??= `it stopped (code ${code})`;
    if (server !== p) return;
    server = null;
    if (!quitting && ready) failed('The game server stopped.');
  });
  p.stdin.on('error', () => {});
  p.stdout.pipe(log, { end: false });
  p.stderr.pipe(log, { end: false });
  const at = `http://localhost:${port}`, t0 = Date.now();
  while (Date.now() - t0 < 120000) {
    if (gone) throw new Error(`The game server did not start: ${gone}`);
    if (await fetch(`${at}/status`).then((r) => r.ok, () => false)) return at;
    const k = 1 - Math.exp(-(Date.now() - t0) / 5000);
    tell('bar', { now: k, all: 0.3 + k * 0.4, text: 'The first start on a PC takes the longest' });
    await wait(150);
  }
  throw new Error('The game server took too long to start');
}
// the lobby, loaded in its window before it is shown
function load() {
  const o = options();
  const w = (game = new BrowserWindow({ width: 1280, height: 720, show: false, backgroundColor: '#05080b', title: 'oneshotGG', icon: join(__dirname, 'icon.png'), webPreferences: { preload: join(__dirname, 'preload.cjs'), sandbox: true, backgroundThrottling: false } }));
  w.whole = o.fullscreen;
  const c = w.webContents;
  c.setWindowOpenHandler(({ url }) => (/^https:\/\//.test(url) && shell.openExternal(url), { action: 'deny' }));
  c.on('will-navigate', (e, url) => !url.startsWith(`${origin}/`) && e.preventDefault());
  c.on('before-input-event', (e, k) => {
    if (k.type !== 'keyDown') return;
    if (k.key === 'F11') w.setFullScreen(!w.isFullScreen()), e.preventDefault();
    // (out of the match's menu: a page may not take the mouse back on an Esc of its own, so it is pressed for it as a click would be)
    else if (k.key === 'Escape' && !k.isAutoRepeat) c.executeJavaScript('window.oneshotEsc?.()', true).catch(() => {});
    // (keys that would close or zoom the page)
    else if (k.control && /^(w|r|\+|-|=|0)$/i.test(k.key)) e.preventDefault();
  });
  c.on('render-process-gone', (_, d) => d.reason !== 'clean-exit' && !quitting && failed(`The game closed by itself (${d.reason}).`));
  w.on('closed', () => {
    game = null;
    if (!quitting && ready) app.quit();
  });
  return new Promise((ok, no) => {
    let k = 0;
    const iv = setInterval(() => ((k += (1 - k) * 0.06), tell('bar', { now: k, all: 0.7 + k * 0.3, text: 'The lobby, soldiers and guns' })), 90);
    c.once('did-finish-load', () => setTimeout(() => (clearInterval(iv), ok()), 700));
    c.once('did-fail-load', (_, code, why) => (clearInterval(iv), no(new Error(`The lobby did not load: ${why}`))));
    w.loadURL(`${origin}/`);
  });
}
async function prepare(deep = false) {
  if (busy || game?.isVisible()) return;
  busy = true;
  try {
    tell('stage', { n: 1, text: deep ? 'Checking every file' : 'Checking files' });
    const bad = await check(deep);
    if (bad.length) throw new Error(`${bad.length} file${bad.length === 1 ? ' is' : 's are'} missing or damaged (${bad.slice(0, 2).join(', ')}${bad.length > 2 ? '…' : ''}). Install the game again.`);
    if (!server) (ready = false), tell('stage', { n: 2, text: 'Starting the server' }), (origin = await serve());
    if (!game) tell('stage', { n: 3, text: 'Loading the game' }), await load();
    ready = true;
    tell('bar', { now: 1, all: 1, text: 'Ready' });
    tell('ready', true);
  } catch (err) {
    failed(err.message);
  }
  busy = false;
}
function failed(text) {
  ready = false;
  if (game) game.destroy(), (game = null);
  if (!launcher) return app.quit();
  launcher.show();
  tell('failed', text);
}

// ---------------------------------------------------------------- what the two pages may ask
const from = (e, w) => w && !w.isDestroyed() && e.sender === w.webContents;
ipcMain.on('launch', (e) => {
  if (!from(e, launcher) || !ready || !game) return;
  if (options().fullscreen) game.setFullScreen(true);
  else game.maximize();
  game.show();
  game.focus();
  launcher.hide();
});
ipcMain.on('check', (e) => from(e, launcher) && (tell('ready', false), prepare(true)));
ipcMain.on('again', (e) => from(e, launcher) && prepare());
ipcMain.on('min', (e) => from(e, launcher) && launcher.minimize());
ipcMain.on('quit', (e) => (from(e, launcher) || from(e, game)) && app.quit());
ipcMain.on('log', (e) => from(e, launcher) && shell.showItemInFolder(join(DATA, 'log.txt')));
ipcMain.on('options', (e, o) => from(e, launcher) && writeFileSync(optionsAt, JSON.stringify({ fullscreen: !!o?.fullscreen })));
ipcMain.handle('about', (e) => (from(e, launcher) ? { options: options(), version: app.getVersion(), news: JSON.parse(readFileSync(join(__dirname, 'news.json'), 'utf8')) } : null));

app.on('window-all-closed', () => app.quit());
// the server is asked to put its things away (its input closes: game/run.mjs), and waited for a moment
app.on('before-quit', (e) => {
  if (quitting) return;
  quitting = true;
  const p = server;
  if (!p) return;
  e.preventDefault();
  for (const w of [game, launcher]) w && !w.isDestroyed() && w.hide();
  const end = () => (clearTimeout(t), app.quit());
  const t = setTimeout(() => (p.kill(), end()), 6000);
  p.once('exit', end);
  p.stdin.end();
});

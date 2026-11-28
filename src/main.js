// Procesul principal Electron: fereastra transparentă în care trăiește Turbo Granny.
//
// Fereastra are exact mărimea animăluțului și se mută pe ecran (mers, cădere, tras cu mouse-ul).
// Pixelii transparenți lasă click-urile să treacă la ce e dedesubt.

const { app, BrowserWindow, ipcMain, screen, Menu, Tray, nativeImage, powerMonitor } = require('electron');
const path = require('path');
const fs = require('fs');
const { spawn } = require('child_process');
const SPRITES = require('../sprites/sprites.js');

const PET = SPRITES.turboGranny;
const SPRITE_SIZE = PET.size;
const SCALES = [1, 2, 3, 4];
const SCALE_NAMES = ['Mică', 'Medie', 'Mare', 'Foarte mare'];

let win = null;
let tray = null;
let scale = 2; // se alege la pornire după ecran
let dragTimer = null;

if (!app.requestSingleInstanceLock()) app.quit();

// ── setări păstrate între porniri (mărimea, dacă se plimbă) ─────
const settingsFile = () => path.join(app.getPath('userData'), 'settings.json');
let settings = { scale: null, walk: true, music: true };
function loadSettings() {
  try { settings = { ...settings, ...JSON.parse(fs.readFileSync(settingsFile(), 'utf8')) }; } catch { /* prima pornire */ }
}
function saveSettings() {
  try { fs.writeFileSync(settingsFile(), JSON.stringify(settings, null, 2)); } catch (e) { console.error('Nu pot salva setările:', e.message); }
}
function sendCommand(cmd, data) {
  if (win) win.webContents.send('pet:command', cmd, data);
}

// ── mingea aurie ────────────────────────────────────────────────
// Are fereastra ei, mică, transparentă și prin care trec click-urile. Zboară spre cursor
// (îl urmărește, deci îl nimerește chiar dacă muți mouse-ul), face "POW", cade, sare, se rostogolește.
const BALL = SPRITES.ball;
let ballWin = null, ball = null, ballTimer = null;

function ballSize() { return Math.ceil((BALL.size * scale) / currentDisplay().scaleFactor); }

function ensureBallWindow() {
  if (ballWin && !ballWin.isDestroyed()) return;
  const s = ballSize();
  ballWin = new BrowserWindow({
    width: s, height: s, transparent: true, backgroundColor: '#00000000', frame: false, resizable: false,
    focusable: false, skipTaskbar: true, alwaysOnTop: true, hasShadow: false, show: false,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true },
  });
  ballWin.setIgnoreMouseEvents(true);
  ballWin.setAlwaysOnTop(true, 'floating');
  ballWin.loadFile(path.join(__dirname, 'renderer', 'ball.html'));
}

function ballFrame(name) {
  if (ball.frame === name) return;
  ball.frame = name;
  ballWin.webContents.send('ball:frame', name);
}
function placeBall() { ballWin.setPosition(Math.round(ball.x - ball.size / 2), Math.round(ball.y - ball.size / 2)); }

function throwBall(x, y, dir) {
  ensureBallWindow();
  const s = ballSize();
  ballWin.setResizable(true); ballWin.setSize(s, s); ballWin.setResizable(false);
  ballWin.webContents.send('pet:config', renderConfig());
  ball = { x, y, vx: dir * 600, vy: -450, state: 'fly', t: 0, dist: 0, size: s, frame: null };
  ballFrame('ball0');
  placeBall();
  ballWin.showInactive();
  clearInterval(ballTimer);
  let last = Date.now();
  ballTimer = setInterval(() => {
    const now = Date.now();
    stepBall(Math.min(0.05, (now - last) / 1000));
    last = now;
  }, 16);
}

function stepBall(dt) {
  if (!ball || !ballWin || ballWin.isDestroyed()) return;
  const s = ball.size, r = s * 0.4;
  const display = screen.getDisplayNearestPoint({ x: Math.round(ball.x), y: Math.round(ball.y) });
  const wa = display.workArea, db = display.bounds;
  ball.t += dt;

  if (ball.state === 'fly') {
    const c = screen.getCursorScreenPoint();
    const dx = c.x - ball.x, dy = c.y - ball.y, d = Math.hypot(dx, dy) || 1;
    if (d < r + 4) {                                   // POW! a nimerit mouse-ul
      ball.x = c.x; ball.y = c.y;
      ball.state = 'pow'; ball.t = 0;
      ball.vx = -Math.sign(ball.vx || 1) * 260; ball.vy = -380;
      ballFrame('pow'); placeBall();
      sendCommand('ball-hit');
      return;
    }
    const speed = Math.min(1500, 650 + ball.t * 900);  // accelerează pe drum
    const k = Math.min(1, dt * 5);                     // cât de repede se întoarce spre cursor
    ball.vx += ((dx / d) * speed - ball.vx) * k;
    ball.vy += ((dy / d) * speed - ball.vy) * k;
    if (ball.t > 6) ball.state = 'fall';               // n-a prins mouse-ul: renunță și cade
  } else if (ball.state === 'pow') {
    if (ball.t < 0.3) return;                          // steluța stă pe loc o clipă
    ball.state = 'fall'; ball.t = 0;
  } else {
    ball.vy += 2600 * dt;                              // gravitație
  }

  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;

  // marginile ecranului (în zbor poate ajunge și peste bara de activități)
  const area = ball.state === 'fly' ? db : wa;
  const minX = area.x + s / 2, maxX = area.x + area.width - s / 2;
  const top = area.y + s / 2, floor = area.y + area.height - s / 2;
  if (ball.x < minX) { ball.x = minX; ball.vx = Math.abs(ball.vx) * 0.6; }
  if (ball.x > maxX) { ball.x = maxX; ball.vx = -Math.abs(ball.vx) * 0.6; }
  if (ball.y < top) { ball.y = top; ball.vy = Math.abs(ball.vy) * 0.5; }
  if (ball.y > floor) {
    ball.y = floor;
    if (ball.state === 'fly') ball.vy = -Math.abs(ball.vy) * 0.5;
    else {
      ball.vy = -Math.abs(ball.vy) * 0.5;              // sare
      ball.vx *= 0.85;
      if (Math.abs(ball.vy) < 140) { ball.vy = 0; ball.state = 'roll'; }
    }
  }
  if (ball.state === 'roll') {                         // se rostogolește până se oprește
    ball.y = floor; ball.vy = 0;
    ball.vx *= Math.max(0, 1 - 2.5 * dt);
    if (Math.abs(ball.vx) < 12) {
      ball.state = 'rest';
      clearInterval(ballTimer); ballTimer = null;
      placeBall();
      sendCommand('ball-landed', { x: ball.x });
      return;
    }
  }

  ball.dist += Math.hypot(ball.vx, ball.vy) * dt;
  const n = Math.floor(ball.dist / (s * 0.3)) % 4;
  ballFrame('ball' + (ball.vx < 0 ? (4 - n) % 4 : n));
  placeBall();
}

function pickBall() {
  clearInterval(ballTimer); ballTimer = null;
  ball = null;
  if (ballWin && !ballWin.isDestroyed()) ballWin.hide();
}

const SLEEP_AFTER = Number(process.env.GRANNY_SLEEP_AFTER) || 60;   // secunde fără mouse/tastatură până adoarme
let asleepForIdle = false;

// ── muzica de pe calculator ─────────────────────────────────────
// Un script PowerShell întreabă Windows dacă se redă ceva (Spotify, YouTube, player...)
// și scrie "playing" / "stopped". Citim doar starea, nu și ce melodie e.
let mediaProc = null;
function startMediaWatch() {
  if (mediaProc || !settings.music) return;
  const script = path.join(__dirname, 'media-watch.ps1').replace('app.asar', 'app.asar.unpacked');
  mediaProc = spawn('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', script, '-ParentPid', String(process.pid)], { windowsHide: true });
  let buf = '';
  mediaProc.stdout.on('data', d => {
    buf += d;
    let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i).trim();
      buf = buf.slice(i + 1);
      if (line === 'playing') sendCommand('music-start');
      if (line === 'stopped') sendCommand('music-stop');
    }
  });
  mediaProc.on('error', e => console.error('Nu pot porni urmărirea muzicii:', e.message));
  mediaProc.on('exit', () => { mediaProc = null; });
}
function stopMediaWatch() {
  if (mediaProc) { mediaProc.kill(); mediaProc = null; }
  sendCommand('music-stop');
}
function setMusicWatch(on) {
  settings.music = on;
  saveSettings();
  if (on) startMediaWatch(); else stopMediaWatch();
  refreshTrayMenu();
}

function setWalk(on) {
  settings.walk = on;
  saveSettings();
  if (win) win.webContents.send('pet:settings', { walk: settings.walk });
  refreshTrayMenu();
}

// `scale` = câți pixeli reali de ecran are un pixel din desen (1, 2 sau 3).
// Lucrăm în pixeli reali ca desenul să rămână clar și la scalare Windows de 125% / 150%.
function sizing(display) {
  const pixel = scale;
  return { pixel, dip: Math.ceil((SPRITE_SIZE * pixel) / display.scaleFactor), scaleFactor: display.scaleFactor };
}

function currentDisplay() {
  const b = win.getBounds();
  return screen.getDisplayNearestPoint({ x: Math.round(b.x + b.width / 2), y: Math.round(b.y + b.height / 2) });
}

function geometry() {
  const b = win.getBounds();
  const wa = currentDisplay().workArea; // ecranul fără bara de activități
  return {
    x: b.x, y: b.y, width: b.width, height: b.height,
    floorY: wa.y + wa.height - b.height,
    minX: wa.x, maxX: wa.x + wa.width - b.width,
  };
}

function renderConfig() {
  const s = sizing(currentDisplay());
  return { spriteSize: SPRITE_SIZE, pixel: s.pixel, scaleFactor: s.scaleFactor, scale };
}

function setBounds(bounds) {
  win.setResizable(true);
  win.setBounds(bounds);
  win.setResizable(false);
}

function setScale(s) {
  scale = s;
  settings.scale = s;
  saveSettings();
  const b = win.getBounds();
  const { dip } = sizing(currentDisplay());
  const centerX = b.x + b.width / 2;
  const bottom = b.y + b.height;
  setBounds({ x: Math.round(centerX - dip / 2), y: Math.round(bottom - dip), width: dip, height: dip });
  win.webContents.send('pet:config', renderConfig());
  refreshTrayMenu();
}

function bringBack() {
  const display = screen.getPrimaryDisplay();
  const { dip } = sizing(display);
  const wa = display.workArea;
  setBounds({ x: wa.x + wa.width - dip - 160, y: wa.y + wa.height - dip, width: dip, height: dip });
  win.webContents.send('pet:config', renderConfig());
}

function menuTemplate() {
  return [
    { label: 'Turbo Granny', enabled: false },
    { type: 'separator' },
    { label: 'TURBO!', click: () => sendCommand('turbo') },
    { label: 'Ascultă muzică', click: () => sendCommand('music') },
    { label: 'Stai pe telefon', click: () => sendCommand('phone') },
    { label: 'Dă-i să mănânce', click: () => sendCommand('eat') },
    { label: 'Aruncă mingea în mouse', click: () => sendCommand('ball') },
    { label: 'Culcă-te acum', click: () => sendCommand('nap') },
    { label: 'Trezește-o', click: () => sendCommand('wake') },
    { type: 'separator' },
    { label: 'Ascultă cu mine muzica de pe calculator', type: 'checkbox', checked: settings.music, click: item => setMusicWatch(item.checked) },
    {
      label: 'Mărime',
      submenu: SCALES.map((s, i) => ({
        label: `${SCALE_NAMES[i]} (${SPRITE_SIZE * s} px)`, type: 'radio', checked: scale === s, click: () => setScale(s),
      })),
    },
    { label: 'Se plimbă singură', type: 'checkbox', checked: settings.walk, click: item => setWalk(item.checked) },
    { label: 'Adu-o înapoi pe ecran', click: bringBack },
    { label: 'Pornește odată cu Windows', type: 'checkbox', checked: startsWithWindows(), click: item => setStartWithWindows(item.checked) },
    { type: 'separator' },
    { label: 'Ieșire', click: () => app.quit() },
  ];
}

function refreshTrayMenu() {
  if (tray) tray.setContextMenu(Menu.buildFromTemplate(menuTemplate()));
}

// Pornirea odată cu Windows. În modul de dezvoltare, Windows trebuie să știe și folderul aplicației.
const loginArgs = app.isPackaged ? [] : [app.getAppPath()];
function startsWithWindows() {
  return app.getLoginItemSettings({ path: process.execPath, args: loginArgs }).openAtLogin;
}
function setStartWithWindows(on) {
  app.setLoginItemSettings({ openAtLogin: on, path: process.execPath, args: loginArgs });
  refreshTrayMenu();
}

function createWindow() {
  const display = screen.getPrimaryDisplay();
  // mărimea salvată; la prima pornire: pe ecrane cu scalare mare o facem puțin mai mare
  scale = SCALES.includes(settings.scale) ? settings.scale : (display.scaleFactor >= 1.75 ? 3 : 2);
  const { dip } = sizing(display);
  const wa = display.workArea;

  win = new BrowserWindow({
    width: dip,
    height: dip,
    x: wa.x + wa.width - dip - 160,
    y: wa.y + wa.height - dip,
    transparent: true,
    backgroundColor: '#00000000',
    frame: false,
    resizable: false,
    maximizable: false,
    minimizable: false,
    fullscreenable: false,
    hasShadow: false,
    alwaysOnTop: true,
    skipTaskbar: true,
    focusable: false, // nu fură focusul de la ce scrii
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  win.setAlwaysOnTop(true, 'floating');
  win.setIgnoreMouseEvents(true, { forward: true });
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  win.once('ready-to-show', () => win.showInactive());

  // Mesajele din renderer apar și în terminal (util când ceva nu merge).
  win.webContents.on('console-message', e => console.log('[renderer]', e.message));
  win.webContents.on('render-process-gone', (_e, details) => console.error('[renderer] a căzut:', details.reason));
}

// ── comunicarea cu fereastra ────────────────────────────────────
ipcMain.handle('pet:config', () => renderConfig());
ipcMain.handle('pet:geometry', () => geometry());
ipcMain.handle('pet:settings', () => ({ walk: settings.walk }));
ipcMain.handle('pet:cursor', () => screen.getCursorScreenPoint());
ipcMain.on('ball:throw', (_e, x, y, dir) => throwBall(x, y, dir));
ipcMain.on('ball:pick', () => pickBall());

ipcMain.on('pet:move', (_e, x, y) => {
  if (win && !dragTimer) win.setPosition(Math.round(x), Math.round(y));
});

ipcMain.on('pet:ignore-mouse', (_e, ignore) => {
  if (!win) return;
  if (ignore) win.setIgnoreMouseEvents(true, { forward: true });
  else win.setIgnoreMouseEvents(false);
});

// Tragerea cu mouse-ul o face procesul principal: fereastra urmărește cursorul
// chiar dacă mouse-ul o ia înainte.
ipcMain.on('pet:drag-start', () => {
  if (!win || dragTimer) return;
  const cursor = screen.getCursorScreenPoint();
  const [wx, wy] = win.getPosition();
  const offset = { x: cursor.x - wx, y: cursor.y - wy };
  dragTimer = setInterval(() => {
    const c = screen.getCursorScreenPoint();
    win.setPosition(c.x - offset.x, c.y - offset.y);
  }, 8);
});

ipcMain.handle('pet:drag-end', () => {
  clearInterval(dragTimer);
  dragTimer = null;
  return geometry();
});

ipcMain.on('pet:menu', () => {
  if (win) Menu.buildFromTemplate(menuTemplate()).popup({ window: win });
});

// ── pornire ─────────────────────────────────────────────────────
app.whenReady().then(() => {
  loadSettings();
  createWindow();

  tray = new Tray(nativeImage.createFromPath(path.join(__dirname, '..', 'assets', 'tray.png')));
  tray.setToolTip('Turbo Granny');
  refreshTrayMenu();

  // muzica: pornim urmărirea după ce s-a încărcat fereastra, ca să nu pierdem primul "playing"
  win.webContents.once('did-finish-load', () => setTimeout(startMediaWatch, 1500));

  // Somn: după SLEEP_AFTER secunde fără mouse/tastatură se culcă; când te întorci, se trezește.
  setInterval(() => {
    const idle = powerMonitor.getSystemIdleTime();
    if (!asleepForIdle && idle >= SLEEP_AFTER) { asleepForIdle = true; sendCommand('sleep'); }
    else if (asleepForIdle && idle < 2) { asleepForIdle = false; sendCommand('wake'); }
  }, 2000);

  // pentru teste: GRANNY_TEST="nap@3000,wake@9000" trimite comenzi la momentele date (ms)
  for (const item of (process.env.GRANNY_TEST || '').split(',').filter(Boolean)) {
    const [cmd, ms] = item.split('@');
    setTimeout(() => sendCommand(cmd), Number(ms) || 0);
  }

  screen.on('display-metrics-changed', () => win && setScale(scale));
  screen.on('display-removed', () => win && bringBack());
});

app.on('second-instance', () => win && bringBack());
app.on('window-all-closed', () => app.quit());
app.on('will-quit', () => { if (mediaProc) mediaProc.kill(); });

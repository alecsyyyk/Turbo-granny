// "Creierul" lui Turbo Granny: ce animație rulează, cum merge, cum cade, cum reacționează la mouse.
//
// Stări:
//   idle  — stă, respiră, clipește, se uită chiorâș; din când în când pleacă la plimbare
//   walk  — se plimbă pe bara de activități
//   ready → turbo → skid → tired — TURBO: se uită chiorâș, fuge peste tot ecranul, frânează, gâfâie
//   sleepy → sleep → wake — cască, doarme întinsă pe spate (Zzz, bulă la nas), se trezește
//   sitdown → music → standup — se așază cu căști și dă din cap (și când chiar asculți muzică pe PC)
//   sitdown → phone → standup — se așază și stă pe telefon, morocănoasă
//   sitdown → eat → standup — se așază și mănâncă un sandvici (3 mușcături)
//   ballReady → ballThrow → ballWatch (→ ballCheer) → fetch → ballGot — aruncă mingea în mouse și o aduce
//   held  — o ții cu mouse-ul (e furioasă)
//   fall  — i-ai dat drumul în aer, cade până pe bara de activități
//   land  — aterizează (se turtește puțin)
//   poke  — ai dat click pe ea (se enervează)

const PET = window.PET_SPRITES.turboGranny;
const PALETTE = PET.palettes.clasic;
const GRAVITY = 2600;            // px/s²
const CLICK_TOLERANCE = 4;       // px: sub atât e click, peste e tras
const WALK_SPEED = 0.5;          // cât din lățimea ei merge într-o secundă
const IDLE_MIN = 4000, IDLE_MAX = 12000;   // cât stă pe loc între plimbări (ms)
const TURBO_SPEED = 6;           // de câte ori mai repede decât mersul
const TURBO_CHANCE = 0.2;        // din câte plecări una e TURBO
const READY_MS = 700, SKID_MS = 450, TIRED_MS = 1800;
const NAP_CHANCE = 0.07;         // din câte decizii una e un pui de somn
const NAP_MIN = 20000, NAP_MAX = 40000;
const SLEEPY_MS = 2400, WAKE_MS = 1050;
const MUSIC_CHANCE = 0.08;       // din câte decizii una e o pauză de muzică
const MUSIC_MIN = 20000, MUSIC_MAX = 40000;
const SITDOWN_MS = 450, STANDUP_MS = 550;
const PHONE_CHANCE = 0.08;       // din câte decizii una e o pauză pe telefon
const PHONE_MIN = 20000, PHONE_MAX = 45000;
const EAT_CHANCE = 0.06;         // din câte decizii una e o gustare
const EAT_MS = PET.animations.eat.reduce((sum, [, ms]) => sum + ms, 0);   // mănâncă tot sandviciul o dată
const BALL_CHANCE = 0.06;        // din câte decizii una e aruncatul mingii
const BALL_READY_MS = 1250, BALL_THROW_MS = 450, BALL_CHEER_MS = 1200, BALL_GOT_MS = 1300;
const FETCH_SPEED = 2.2;         // aleargă după minge de 2,2 ori mai repede decât la plimbare

const canvas = document.getElementById('pet');
const ctx = canvas.getContext('2d');

let cfg = null;
let settings = { walk: true };
let cache = {};                  // cadrele desenate gata, la mărimea curentă

// ── desen ───────────────────────────────────────────────────────
function buildCache() {
  cache = {};
  const P = cfg.pixel;
  for (const [name, grid] of Object.entries(PET.frames)) {
    const c = document.createElement('canvas');
    c.width = c.height = cfg.spriteSize * P;
    const x = c.getContext('2d');
    for (let py = 0; py < grid.length; py++) {
      for (let px = 0; px < grid[py].length; px++) {
        const ch = grid[py][px];
        if (ch === '.') continue;
        x.fillStyle = PALETTE[ch];
        x.fillRect(px * P, py * P, P, P);
      }
    }
    cache[name] = c;
  }
}

function applyConfig(c) {
  cfg = c;
  canvas.width = canvas.height = c.spriteSize * c.pixel;
  const css = (c.spriteSize * c.pixel) / c.scaleFactor;
  canvas.style.width = canvas.style.height = css + 'px';
  buildCache();
  drawn = null;
}

let drawn = null;
function draw(frame, flip) {
  const key = frame + (flip ? '>' : '<');
  if (key === drawn) return;
  drawn = key;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.save();
  if (flip) { ctx.translate(canvas.width, 0); ctx.scale(-1, 1); }   // cadrele de mers privesc spre stânga
  ctx.drawImage(cache[frame], 0, 0);
  ctx.restore();
}

// ── animații ────────────────────────────────────────────────────
const player = {
  name: null, step: 0, t: 0,
  play(name) {
    if (this.name === name) return;
    this.name = name; this.step = 0; this.t = 0;
  },
  update(dt) {
    const seq = PET.animations[this.name];
    this.t += dt;
    while (this.t >= seq[this.step][1]) {
      this.t -= seq[this.step][1];
      this.step = (this.step + 1) % seq.length;
    }
  },
  frame() { return PET.animations[this.name][this.step][0]; },
};

// ── stări ───────────────────────────────────────────────────────
let state = 'idle';
let stateTime = 0;
let geo = null;                  // poziția ferestrei + podeaua + marginile ecranului
let vy = 0;
let facing = -1;                 // -1 = spre stânga, 1 = spre dreapta
let walkTarget = 0;
let idleFor = 0;                 // cât mai stă pe loc până pleacă la plimbare
let skidV = 0;                   // viteza cu care alunecă la frână
let napFor = 0;                  // cât durează puiul de somn (0 = până te întorci la calculator)
let sitActivity = 'music';       // ce face după ce se așază: 'music' sau 'phone'
let activityFor = 0;             // cât durează (0 la muzică = cât timp cântă ceva pe calculator)
let musicPlaying = false;        // se redă muzică pe calculator chiar acum
let ballOut = false;             // mingea e aruncată (zboară sau stă pe jos)
let ballRestX = null;            // unde s-a oprit mingea (x pe ecran), ca s-o aducă

const rand = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.min(Math.max(v, a), b);
const petWidth = () => (cfg.spriteSize * cfg.pixel) / cfg.scaleFactor;
// stările desenate cu fața spre stânga; spre dreapta le întoarcem în oglindă
const SIDE_STATES = ['walk', 'turbo', 'skid', 'ballReady', 'ballThrow', 'ballWatch', 'ballCheer', 'fetch'];
const flipped = () => SIDE_STATES.includes(state) && facing > 0;
const onFloor = () => geo && geo.y >= geo.floorY - 1;

function setState(s) {
  if (s !== state) console.log('stare:', s, geo ? `x=${Math.round(geo.x)}` : '');
  state = s;
  stateTime = 0;
  player.play(s);
  if (s === 'idle') idleFor = rand(IDLE_MIN, IDLE_MAX);
}

function startWalk() {
  const w = petWidth();
  const dist = w * rand(1.5, 5);
  // alege direcția cu mai mult loc, dar nu mereu
  const leftRoom = geo.x - geo.minX, rightRoom = geo.maxX - geo.x;
  facing = Math.random() < rightRoom / Math.max(1, leftRoom + rightRoom) ? 1 : -1;
  walkTarget = clamp(geo.x + facing * dist, geo.minX, geo.maxX);
  if (Math.abs(walkTarget - geo.x) < w * 0.5) {         // lipită de margine: ia-o în partea cealaltă
    facing = -facing;
    walkTarget = clamp(geo.x + facing * dist, geo.minX, geo.maxX);
  }
  setState('walk');
}

// TURBO: fuge până aproape de capătul celălalt al ecranului
function startTurbo() {
  const w = petWidth();
  const leftRoom = geo.x - geo.minX, rightRoom = geo.maxX - geo.x;
  facing = rightRoom > leftRoom ? 1 : -1;
  walkTarget = facing > 0 ? geo.maxX - rand(0, 1.2) * w : geo.minX + rand(0, 1.2) * w;
  if (Math.abs(walkTarget - geo.x) < 2 * w) return startWalk();   // n-are loc de fugă
  setState('ready');
}

// somn: `nap` = pui de somn cu durată; altfel doarme până te întorci la calculator
function startSleep(nap) {
  if (!onFloor() || !['idle', 'walk', 'tired', 'poke', 'land'].includes(state)) return;
  napFor = nap ? rand(NAP_MIN, NAP_MAX) : 0;
  setState('sleepy');
}

// se așază și face ceva: `activity` = 'music' | 'phone', `duration` în ms (0 = cât cântă muzica)
function startSit(activity, duration) {
  if (!onFloor() || !['idle', 'walk', 'tired', 'poke', 'land', 'wake'].includes(state)) return;
  sitActivity = activity;
  activityFor = duration;
  setState('sitdown');
}
// muzică: `timed` = pauză de muzică cu durată; altfel stă cât timp cântă ceva pe calculator
const startMusic = timed => startSit('music', timed ? rand(MUSIC_MIN, MUSIC_MAX) : 0);
const startPhone = () => startSit('phone', rand(PHONE_MIN, PHONE_MAX));
const startEat = () => startSit('eat', EAT_MS);

// mingea: se întoarce spre mouse și o aruncă
async function startBall() {
  if (ballOut || !onFloor() || !['idle', 'walk', 'tired', 'poke', 'land', 'wake'].includes(state)) return;
  const c = await window.pet.cursor();
  facing = c.x < geo.x + petWidth() / 2 ? -1 : 1;
  setState('ballReady');
}

// fuge după minge acolo unde s-a oprit
function startFetch() {
  walkTarget = clamp(ballRestX - petWidth() / 2, geo.minX, geo.maxX);
  facing = walkTarget < geo.x ? -1 : 1;
  setState('fetch');
}

function afterRelease(g) {
  geo = g;
  geo.x = clamp(geo.x, geo.minX, geo.maxX);            // nu o lăsa în afara ecranului
  if (geo.y < geo.floorY - 1) {
    vy = 0;
    setState('fall');
  } else {
    geo.y = geo.floorY;
    window.pet.move(geo.x, geo.y);
    setState('land');
  }
}

function update(dt) {
  stateTime += dt;
  switch (state) {
    case 'idle':
      if (ballRestX !== null && onFloor()) { startFetch(); break; }       // mingea e pe jos: o aduce
      if (musicPlaying && onFloor() && stateTime > 1500) { startMusic(false); break; }
      if (onFloor() && stateTime > idleFor) {
        const r = Math.random();
        if (r < NAP_CHANCE) startSleep(true);
        else if (r < NAP_CHANCE + MUSIC_CHANCE) startMusic(true);
        else if (r < NAP_CHANCE + MUSIC_CHANCE + PHONE_CHANCE) startPhone();
        else if (r < NAP_CHANCE + MUSIC_CHANCE + PHONE_CHANCE + EAT_CHANCE) startEat();
        else if (r < NAP_CHANCE + MUSIC_CHANCE + PHONE_CHANCE + EAT_CHANCE + BALL_CHANCE) startBall();
        else if (!settings.walk) idleFor = stateTime + rand(IDLE_MIN, IDLE_MAX);
        else if (r < NAP_CHANCE + MUSIC_CHANCE + PHONE_CHANCE + EAT_CHANCE + BALL_CHANCE + TURBO_CHANCE) startTurbo();
        else startWalk();
      }
      break;
    case 'sleepy':
      if (stateTime > SLEEPY_MS) setState('sleep');
      break;
    case 'sleep':
      if (napFor && stateTime > napFor) setState('wake');
      break;
    case 'wake':
      if (stateTime > WAKE_MS) setState('idle');
      break;
    case 'sitdown':
      if (stateTime > SITDOWN_MS) setState(sitActivity);
      break;
    case 'music':
      if (activityFor ? stateTime > activityFor : !musicPlaying) setState('standup');
      break;
    case 'phone':
    case 'eat':
      if (stateTime > activityFor) setState('standup');
      break;
    case 'ballReady':
      if (stateTime > BALL_READY_MS) {
        setState('ballThrow');
        const w = petWidth();
        window.pet.throwBall(geo.x + w * (facing < 0 ? 0.18 : 0.82), geo.y + w * 0.66, facing);
        ballOut = true;
        ballRestX = null;
      }
      break;
    case 'ballThrow':
      if (stateTime > BALL_THROW_MS) setState('ballWatch');
      break;
    case 'ballWatch':
      if (ballRestX !== null) startFetch();
      break;
    case 'ballCheer':
      if (stateTime > BALL_CHEER_MS) { if (ballRestX !== null) startFetch(); else setState('ballWatch'); }
      break;
    case 'fetch': {
      geo.x += facing * petWidth() * WALK_SPEED * FETCH_SPEED * (dt / 1000);
      const arrived = facing < 0 ? geo.x <= walkTarget : geo.x >= walkTarget;
      if (arrived) geo.x = walkTarget;
      window.pet.move(geo.x, geo.y);
      if (arrived) {
        window.pet.pickBall();
        ballOut = false;
        ballRestX = null;
        setState('ballGot');
      }
      break;
    }
    case 'ballGot':
      if (stateTime > BALL_GOT_MS) setState('idle');
      break;
    case 'standup':
      if (stateTime > STANDUP_MS) setState('idle');
      break;
    case 'ready':
      if (stateTime > READY_MS) setState('turbo');
      break;
    case 'turbo': {
      geo.x += facing * petWidth() * WALK_SPEED * TURBO_SPEED * (dt / 1000);
      const arrived = facing < 0 ? geo.x <= walkTarget : geo.x >= walkTarget;
      if (arrived) {
        skidV = petWidth() * WALK_SPEED * TURBO_SPEED * 0.5;
        setState('skid');
      }
      window.pet.move(geo.x, geo.y);
      break;
    }
    case 'skid':
      // alunecă și încetinește până se oprește
      geo.x = clamp(geo.x + facing * skidV * (dt / 1000), geo.minX, geo.maxX);
      skidV = Math.max(0, skidV - (petWidth() * WALK_SPEED * TURBO_SPEED * 0.5 * dt) / SKID_MS);
      window.pet.move(geo.x, geo.y);
      if (stateTime > SKID_MS) setState('tired');
      break;
    case 'tired':
      if (stateTime > TIRED_MS) setState('idle');
      break;
    case 'walk': {
      if (!settings.walk) { setState('idle'); break; }
      geo.x += facing * petWidth() * WALK_SPEED * (dt / 1000);
      const arrived = facing < 0 ? geo.x <= walkTarget : geo.x >= walkTarget;
      if (arrived) geo.x = walkTarget;
      window.pet.move(geo.x, geo.y);
      if (arrived) setState('idle');
      break;
    }
    case 'fall': {
      vy += GRAVITY * (dt / 1000);
      geo.y += vy * (dt / 1000);
      if (geo.y >= geo.floorY) {
        geo.y = geo.floorY;
        setState('land');
      }
      window.pet.move(geo.x, geo.y);
      break;
    }
    case 'land':
      if (stateTime > 380) setState('idle');
      break;
    case 'poke':
      if (stateTime > 1500) setState('idle');
      break;
  }
  player.update(dt);
}

// ── mouse: click-urile trec prin pixelii transparenți ───────────
let ignoring = true;
function setIgnore(v) {
  if (v === ignoring) return;
  ignoring = v;
  window.pet.setIgnoreMouse(v);
}

function opaqueAt(clientX, clientY) {
  if (!cfg || !player.name) return false;
  const r = canvas.getBoundingClientRect();
  let sx = Math.floor(((clientX - r.left) * cfg.scaleFactor) / cfg.pixel);
  const sy = Math.floor(((clientY - r.top) * cfg.scaleFactor) / cfg.pixel);
  if (flipped()) sx = cfg.spriteSize - 1 - sx;
  const row = PET.frames[player.frame()][sy];
  return !!row && sx >= 0 && sx < row.length && row[sx] !== '.';
}

window.addEventListener('mousemove', e => {
  if (state !== 'held') setIgnore(!opaqueAt(e.clientX, e.clientY));
});
document.addEventListener('mouseleave', () => {
  if (state !== 'held') setIgnore(true);
});

let down = null;
canvas.addEventListener('pointerdown', e => {
  if (e.button !== 0 || !opaqueAt(e.clientX, e.clientY)) return;
  canvas.setPointerCapture(e.pointerId);
  down = { x: e.screenX, y: e.screenY };
  window.pet.dragStart();
  setState('held');
});

canvas.addEventListener('pointerup', async e => {
  if (state !== 'held' || !down) return;
  const moved = Math.hypot(e.screenX - down.x, e.screenY - down.y) > CLICK_TOLERANCE;
  down = null;
  const g = await window.pet.dragEnd();
  if (moved) afterRelease(g);
  else { geo = g; setState('poke'); }
});

window.addEventListener('contextmenu', e => {
  e.preventDefault();
  window.pet.showMenu();
});

// ── pornire ─────────────────────────────────────────────────────
let last = performance.now();
function loop(now) {
  const dt = Math.min(now - last, 100);
  last = now;
  update(dt);
  draw(player.frame(), flipped());
  requestAnimationFrame(loop);
}

(async () => {
  applyConfig(await window.pet.config());
  settings = await window.pet.settings();
  geo = await window.pet.geometry();
  window.pet.onConfig(async c => {
    applyConfig(c);
    geo = await window.pet.geometry();
  });
  window.pet.onSettings(s => { settings = s; });
  window.pet.onCommand((cmd, data) => {
    if (cmd === 'ball') startBall();                        // din meniu
    if (cmd === 'ball-hit' && (state === 'ballWatch' || state === 'ballThrow')) setState('ballCheer');
    if (cmd === 'ball-landed') ballRestX = data.x;
    if (cmd === 'turbo' && onFloor() && ['idle', 'walk', 'land', 'poke', 'tired'].includes(state)) startTurbo();
    if (cmd === 'sleep') startSleep(false);                 // nu mai folosești calculatorul
    if (cmd === 'nap') startSleep(true);                    // din meniu
    if (cmd === 'wake' && (state === 'sleep' || state === 'sleepy')) setState('wake');
    if (cmd === 'music') startMusic(true);                  // din meniu
    if (cmd === 'phone') startPhone();                      // din meniu
    if (cmd === 'eat') startEat();                          // din meniu
    if (cmd === 'music-start') {
      musicPlaying = true;
      const listening = state === 'music' || (state === 'sitdown' && sitActivity === 'music');
      if (listening) activityFor = 0;                       // stă cât cântă
      else startMusic(false);                               // (dacă e pe telefon, vine după)
    }
    if (cmd === 'music-stop') musicPlaying = false;
  });
  setState('idle');
  requestAnimationFrame(loop);
  console.log('Turbo Granny a pornit:', JSON.stringify(cfg));
})();

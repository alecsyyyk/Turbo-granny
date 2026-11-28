// Desenează Turbo Granny din forme rotunde și le transformă în pixeli.
//
//   npm run sprites             → rezoluția implicită (80 × 80)
//   node tools/draw-granny.js 96
//
// Scrie: sprites/sprites.js            (cadrele folosite de aplicație)
//        design/turbo-granny.png       (toate cadrele, pentru verificare)
//        design/rezolutii.png          (aceeași poză la 48 / 64 / 80 / 96 px)
//        assets/icon.ico, tray*.png    (iconițele cu capul ei)
//
// Coordonatele sunt într-un pătrat 100 × 100, indiferent de rezoluție (y crește în jos).
// Fiecare parte (cap, urechi, corp...) e o formă cu culoare, umbră și contur de 1 pixel.

const fs = require('fs');
const path = require('path');
const { encodePNG } = require('../src/png');

const ROOT = path.join(__dirname, '..');
const DEFAULT_SIZE = Number(process.argv[2]) || 80;

// ── paleta (o literă = o culoare) ───────────────────────────────
const PALETTE = {
  o: '#3b3436', // contur
  b: '#fdfcfa', // blană
  s: '#e9e5ea', // umbră deschisă
  t: '#d2cad4', // umbră închisă (cearcăne)
  m: '#857a82', // mustăți, riduri
  r: '#d9473a', // roșu: urechi, pata de pe cap
  d: '#a82a2f', // roșu închis
  g: '#3a8f4c', // zgarda verde
  y: '#f2c531', // clopoțel
  u: '#cf9a22', // clopoțel în umbră
  h: '#fff2b0', // luciu auriu
  a: '#e9bd5a', // monedă
  z: '#c99a3e', // monedă în umbră
  k: '#3b2a1c', // scrisul de pe monedă
  e: '#2f3250', // pupile
  w: '#ffffff', // albul ochilor
  p: '#f09aab', // pernuțe roz
  v: '#8fd0ff', // transpirație
  l: '#8f7ae6', // căști, note muzicale
  j: '#6a55c8', // căști în umbră
  i: '#e0457b', // telefonul roz
  x: '#b32d5c', // telefonul în umbră
  f: '#d9853a', // chifla
  q: '#a85f22', // chifla în umbră
  n: '#6a3518', // tăiței
  c: '#8fd14f', // salată
};

// ── forme ───────────────────────────────────────────────────────
const ellipse = (cx, cy, rx, ry, rot = 0) => {
  const c = Math.cos(rot), s = Math.sin(rot);
  return (x, y) => {
    const dx = x - cx, dy = y - cy;
    const lx = dx * c + dy * s, ly = -dx * s + dy * c;
    return (lx * lx) / (rx * rx) + (ly * ly) / (ry * ry) <= 1;
  };
};
// ou: mai îngust sus, mai lat jos
const egg = (cx, cy, rxTop, rxBottom, ry, n = 2) => (x, y) => {
  const t = Math.min(1, Math.max(0, (y - (cy - ry)) / (2 * ry)));
  const rx = rxTop + (rxBottom - rxTop) * t;
  return Math.abs((x - cx) / rx) ** n + Math.abs((y - cy) / ry) ** n <= 1;
};
const and = (a, b) => (x, y) => a(x, y) && b(x, y);
const capsule = (ax, ay, bx, by, r) => (x, y) => distToSeg(x, y, ax, ay, bx, by) <= r;

function distToSeg(px, py, ax, ay, bx, by) {
  const vx = bx - ax, vy = by - ay;
  const t = Math.max(0, Math.min(1, ((px - ax) * vx + (py - ay) * vy) / (vx * vx + vy * vy)));
  return Math.hypot(px - (ax + t * vx), py - (ay + t * vy));
}
function inPoly(pts, x, y) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i], [xj, yj] = pts[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
// poligon cu colțuri rotunjite (poligonul "umflat" cu raza r)
const roundPoly = (pts, r) => (x, y) => {
  if (inPoly(pts, x, y)) return true;
  for (let i = 0; i < pts.length; i++) {
    const [ax, ay] = pts[i], [bx, by] = pts[(i + 1) % pts.length];
    if (distToSeg(x, y, ax, ay, bx, by) <= r) return true;
  }
  return false;
};

// ── rasterizare ─────────────────────────────────────────────────
function rasterShape(shape, N) {
  const m = new Uint8Array(N * N), k = 100 / N, SS = 4;
  for (let py = 0; py < N; py++) for (let px = 0; px < N; px++) {
    let c = 0;
    for (let j = 0; j < SS; j++) for (let i = 0; i < SS; i++) {
      if (shape((px + (i + 0.5) / SS) * k, (py + (j + 0.5) / SS) * k)) c++;
    }
    if (c >= (SS * SS) / 2) m[py * N + px] = 1;
  }
  return m;
}
function erode(m, N) {
  const out = new Uint8Array(N * N);
  for (let y = 1; y < N - 1; y++) for (let x = 1; x < N - 1; x++) {
    const i = y * N + x;
    if (m[i] && m[i - 1] && m[i + 1] && m[i - N] && m[i + N]) out[i] = 1;
  }
  return out;
}

function render(parts, N) {
  const grid = new Array(N * N).fill('.');
  const k = 100 / N;
  for (const part of parts) {
    if (part.lines) { drawLines(grid, N, part); continue; }
    const mask = rasterShape(part.shape, N);
    if (part.clip) {
      const cm = rasterShape(part.clip, N);
      const clip = part.clipInterior ? erode(cm, N) : cm;
      for (let i = 0; i < mask.length; i++) mask[i] &= clip[i];
    }
    const ignore = part.outlineIgnore ? rasterShape(part.outlineIgnore, N) : null;
    for (let py = 0; py < N; py++) for (let px = 0; px < N; px++) {
      const i = py * N + px;
      if (!mask[i]) continue;
      const x = (px + 0.5) * k, y = (py + 0.5) * k;
      let key = typeof part.fill === 'function' ? part.fill(x, y) : part.fill;
      if (part.light && !part.shape(x - part.light.d, y - part.light.d)) key = part.light.key;
      if (part.shade && !part.shape(x + part.shade.d, y + part.shade.d)) key = part.shade.key;
      const edge = (nx, ny) => nx < 0 || ny < 0 || nx >= N || ny >= N || (!mask[ny * N + nx] && !(ignore && ignore[ny * N + nx]));
      if (part.outline === 'all' && (edge(px - 1, py) || edge(px + 1, py) || edge(px, py - 1) || edge(px, py + 1))) key = 'o';
      if (part.outline === 'bottom' && edge(px, py + 1)) key = 'o';
      grid[i] = key;
    }
  }
  return grid;
}

// linii de 1 pixel (thick = 2 pixeli). mirror = desenează și oglinda față de mijloc.
function drawLines(grid, N, part) {
  const plot = (x, y) => {
    const pts = part.thick ? [[x, y], [x, y - 1]] : [[x, y]];
    for (const [a, b] of pts) {
      if (a >= 0 && b >= 0 && a < N && b < N) grid[b * N + a] = part.key;
      if (part.mirror) { const ma = N - 1 - a; if (ma >= 0 && b >= 0 && ma < N && b < N) grid[b * N + ma] = part.key; }
    }
  };
  for (const pl of part.lines) {
    for (let s = 0; s < pl.length - 1; s++) {
      const X0 = (pl[s][0] * N) / 100 - 0.5, Y0 = (pl[s][1] * N) / 100 - 0.5;
      const X1 = (pl[s + 1][0] * N) / 100 - 0.5, Y1 = (pl[s + 1][1] * N) / 100 - 0.5;
      const steps = Math.max(1, Math.ceil(Math.max(Math.abs(X1 - X0), Math.abs(Y1 - Y0))));
      for (let t = 0; t <= steps; t++) plot(Math.round(X0 + ((X1 - X0) * t) / steps), Math.round(Y0 + ((Y1 - Y0) * t) / steps));
    }
  }
}

function arc(fn, n = 12) { const pts = []; for (let i = 0; i <= n; i++) pts.push(fn(i / n)); return pts; }

// ── personajul ──────────────────────────────────────────────────
// Proporții măsurate pe poza de referință din față (stă în picioare):
// urechi mari (~20%), cap lat (~40%), corp (~30%), picioare scurte (~10%).
// Toate coordonatele de mai jos sunt în pătratul 100 × 100.
const HEAD = { cx: 50, cy: 39.3, rxTop: 25, rxBottom: 30, ry: 19.4, n: 2.4 };  // puțin mai lat la obraji
const BODY = { cx: 50, cy: 74, rxTop: 13, rxBottom: 14.5, ry: 15.5, n: 2.6 };
const COIN = { cx: 50, cy: 75, rx: 5.8, ry: 10.6 };
const LEGS = { x: 42.6, top: 86, bottom: 95.5, r: 4 };
const EYES = { dx: 13.4, cy: 38, rx: 8.4, ry: 6 };
const FACE_R = 32;        // fața stă pe o "sferă" cu raza asta; așa se poate întoarce capul
const TURN_ANGLE = 0.3;   // cât își întoarce capul când merge (radiani)

// pose: { headDy, squash, bob, turn, eyes: 'open'|'closed'|'side'|'angry', look, anger,
//         legs: [{dx, lift}, {dx, lift}], arms: [unghiStânga, unghiDreapta],
//         lean, mouth: 'open'|'tongue'|'yawn', sweat, speed: [linii], dust: [[x, y, r]],
//         bodyDx, lying, bubble, drool, zzz: [[x, y, mărime]],
//         sit, headphones, notes: [[x, y, 1|2]], phone, phoneDy, lookY, mouth: 'frown'|'chew',
//         armLen, food: { x, y, bites }, ball: { x, y, r }, ballPaws }
function buildParts(pose = {}) {
  const hy = pose.headDy || 0;
  const sq = pose.squash || 0;
  const bob = pose.bob || 0;                     // tot corpul în sus (negativ) sau jos
  const turn = pose.turn || 0;                   // -1 = se uită spre stânga
  const phi = turn * TURN_ANGLE;
  const legs = pose.legs || [{ dx: 0, lift: 0 }, { dx: 0, lift: 0 }];
  const arms = pose.arms || [0, 0];
  const hdy = hy + bob;                          // cât coboară/urcă tot capul
  const lean = pose.lean || 0;                   // capul în față (negativ = spre stânga)
  const bx = pose.bodyDx || 0;                   // corpul mutat față de cap (pentru culcat)
  const parts = [];

  const shiftXY = (part, dx, dy) => {
    if (part.lines) return { ...part, lines: part.lines.map(pl => pl.map(([x, y]) => [x + dx, y + dy])) };
    const mv = s => s && ((x, y) => s(x - dx, y - dy));
    return { ...part, shape: mv(part.shape), clip: mv(part.clip), outlineIgnore: mv(part.outlineIgnore) };
  };
  const up = part => shiftXY(part, lean, hdy);
  const mirrorX = side => x => (side < 0 ? x : 100 - x);

  // întoarcerea feței: un punct de pe față se mișcă pe sferă cu unghiul phi
  const fwd = x => 50 + FACE_R * Math.sin(Math.asin(Math.max(-1, Math.min(1, (x - 50) / FACE_R))) + phi);
  const back = x => {
    const u = (x - 50) / FACE_R;
    if (Math.abs(u) >= 1) return NaN;
    const a = Math.asin(u) - phi;
    return Math.abs(a) > Math.PI / 2 ? NaN : 50 + FACE_R * Math.sin(a);
  };
  const turnPart = part => {
    if (!phi) return part;
    if (part.lines) {
      const all = part.mirror ? [...part.lines, ...part.lines.map(pl => pl.map(([x, y]) => [100 - x, y]))] : part.lines;
      return { ...part, mirror: false, lines: all.map(pl => pl.map(([x, y]) => [fwd(x), y])) };
    }
    const tr = s => s && ((x, y) => { const bx = back(x); return !Number.isNaN(bx) && s(bx, y); });
    return { ...part, shape: tr(part.shape), clip: tr(part.clip) };
  };

  const headV = (x, y) => {
    const yy = y - hdy;
    const t = Math.min(1, Math.max(0, (yy - (HEAD.cy - HEAD.ry)) / (2 * HEAD.ry)));
    const rx = HEAD.rxTop + (HEAD.rxBottom - HEAD.rxTop) * t;
    return Math.abs((x - lean - HEAD.cx) / rx) ** HEAD.n + Math.abs((yy - HEAD.cy) / HEAD.ry) ** HEAD.n;
  };
  const head = (x, y) => headV(x + lean, y + hdy) <= 1; // forma capului nemutată (up() o mută)
  const headWorld = (x, y) => headV(x, y) <= 1;        // forma capului unde e de fapt
  const headS = (x, y) => headV(x, y) ** (1 / HEAD.n); // 1 = marginea capului
  const chinY = HEAD.cy + HEAD.ry + hdy;

  // linii de viteză (în spatele ei)
  if (pose.speed) parts.push({ key: 'o', lines: pose.speed });

  // urechi mari, în spatele capului
  for (const side of [-1, 1]) {
    const x = mirrorX(side);
    const ex = -turn * 0.8 + lean;
    parts.push(shiftXY({ grp: 'head', shape: roundPoly([[x(24.5), 30], [x(28.6), 1.9], [x(43), 18.6]], 2.2), fill: 'b', outline: 'all' }, ex, hdy));
    parts.push(shiftXY({ grp: 'head', shape: roundPoly([[x(28.6), 24], [x(30.2), 9.4], [x(38.4), 19.6]], 1), fill: 'r', shade: { key: 'd', d: 1.2 } }, ex, hdy));
  }

  // picioare (sub corp, ca să iasă de sub el); lift = cât e ridicată lăbuța
  const feet = [];
  if (!pose.sit) [-1, 1].forEach((side, i) => {
    const L = legs[i];
    const fx = mirrorX(side)(LEGS.x) + L.dx + bx;
    const topX = mirrorX(side)(LEGS.x) + L.dx * 0.4 + bx;
    feet.push({ fx, lift: L.lift });
    parts.push({ shape: capsule(topX, LEGS.top + bob, fx, LEGS.bottom - L.lift, LEGS.r), fill: 'b', shade: { key: 's', d: 1.4 }, outline: 'all' });
  });

  // corp
  const body = egg(BODY.cx + bx, BODY.cy + sq * 0.4 + bob, BODY.rxTop + sq * 0.4, BODY.rxBottom + sq * 0.5, BODY.ry - sq * 0.4, BODY.n);
  parts.push({ shape: body, outline: 'all', fill: (x, y) => (headS(x, y) < 1.4 ? 's' : 'b'), shade: { key: 's', d: 2 } });

  // zgarda groasă: roșu sus, verde jos, urmează curba bărbiei
  parts.push({
    shape: (x, y) => body(x, y) && headS(x, y) > 0.97 && headS(x, y) <= 1.3,
    fill: (x, y) => (headS(x, y) <= 1.18 ? 'r' : 'g'),
    shade: { key: 'd', d: 1 },
    outline: 'bottom',
  });

  // așezată: tălpile spre noi, cu pernuțele roz
  if (pose.sit) {
    for (const side of [-1, 1]) {
      const fx = mirrorX(side)(40.4) + bx;
      parts.push({ shape: ellipse(fx, 94.8, 5.8, 4.6), fill: 'b', shade: { key: 's', d: 1.2 }, outline: 'all' });
      parts.push({ shape: ellipse(fx, 96.2, 2.5, 1.8), fill: 'p' });
      for (const t of [-2.8, 0, 2.8]) parts.push({ shape: ellipse(fx + t, 92.4 + Math.abs(t) * 0.25, 1.2, 1.1), fill: 'p' });
    }
  }

  // lăbuțele picioarelor; cea ridicată își arată pernuțele roz
  for (const { fx, lift } of feet) {
    const py = 96.6 - lift;
    if (lift > 2) {
      parts.push({ shape: ellipse(fx, py, 4.9, 3.6), fill: 'b', outline: 'all' });
      parts.push({ shape: ellipse(fx, py + 0.9, 1.9, 1.3), fill: 'p' });
      for (const t of [-2.2, 0, 2.2]) parts.push({ shape: ellipse(fx + t, py - 1.5 + Math.abs(t) * 0.25, 1, 0.9), fill: 'p' });
    } else {
      parts.push({ shape: ellipse(fx, py, 4.8, 3), fill: 'b', shade: { key: 's', d: 1.2 }, outline: 'all' });
      parts.push({ lines: [[[fx - 1.2, py + 1.2], [fx - 1.2, py + 2.6]], [[fx + 1.2, py + 1.2], [fx + 1.2, py + 2.6]]], key: 'm' });
    }
  }

  // brațe lungi și drepte, pe lângă corp; în mers se leagănă
  [-1, 1].forEach((side, i) => {
    const rot = -side * 0.1 + arms[i];
    // brațul se rotește din umăr
    const shx = mirrorX(side)(35.2) + bx, shy = 61 + sq * 0.3 + bob;
    const al = pose.armLen || 10.4;                  // jumătate din lungimea brațului
    const ax = shx - al * Math.sin(rot), ay = shy + al * Math.cos(rot);
    parts.push({ shape: ellipse(ax, ay, 4.2, al, rot), fill: 'b', shade: { key: 's', d: 1.2 }, outline: 'all' });
    // degetele, la capătul de jos al brațului
    const tipX = ax - al * Math.sin(rot), tipY = ay + al * Math.cos(rot);
    const along = [-Math.sin(rot), Math.cos(rot)], across = [Math.cos(rot), Math.sin(rot)];
    parts.push({
      key: 'm',
      lines: [-1.2, 1.2].map(o => [
        [tipX + across[0] * o - along[0] * 1.6, tipY + across[1] * o - along[1] * 1.6],
        [tipX + across[0] * o - along[0] * 0.3, tipY + across[1] * o - along[1] * 0.3],
      ]),
    });
  });

  // moneda lungă 千万両 (scrisul e desenat pentru o monedă cu centrul la 81.6 și raza 11.6)
  const cdx = turn * 3.2 + bx;
  const ccy = COIN.cy + sq * 0.3 + bob;
  const crx = COIN.rx * (1 - 0.15 * Math.abs(turn));
  parts.push({ shape: ellipse(COIN.cx + cdx, ccy, crx, COIN.ry), fill: 'a', shade: { key: 'z', d: 1.3 }, light: { key: 'h', d: 1 }, outline: 'all' });
  const gs = COIN.ry / 11.6;
  const gx = 0.86 * (crx / COIN.rx);
  const glyph = pl => pl.map(([x, y]) => [50 + cdx + (x - 50) * gs * gx, ccy + (y - 81.6) * gs]);
  parts.push({
    key: 'k',
    lines: [
      [[52.4, 73.6], [47.8, 74.6]], [[45.6, 76.4], [54.4, 76.4]], [[50, 74.6], [50, 79.6]],         // 千
      [[45.6, 81.4], [54.4, 81.4]], [[49.2, 81.4], [47.2, 86]], [[49.6, 83.4], [53.2, 83.4], [52.6, 86]], // 万
      [[45.6, 88.4], [54.4, 88.4]], [[47, 88.4], [47, 91]], [[53, 88.4], [53, 91]], [[50, 88.4], [50, 90.6]], // 両
    ].map(glyph),
  });

  // telefonul roz cu pete galbene, ținut cu ambele lăbuțe (vedem spatele lui)
  if (pose.phone) {
    const pcx = 50, pcy = 71 + bob + (pose.phoneDy || 0), tilt = -0.12;
    const c = Math.cos(tilt), si = Math.sin(tilt);
    const loc = (x, y) => [(x - pcx) * c + (y - pcy) * si, -(x - pcx) * si + (y - pcy) * c];
    const rect = roundPoly([[-5.2, -8.2], [5.2, -8.2], [5.2, 8.2], [-5.2, 8.2]], 2);
    const phone = (x, y) => rect(...loc(x, y));
    parts.push({ shape: phone, fill: 'i', shade: { key: 'x', d: 1.4 }, outline: 'all' });
    const spot = (lx, ly, rx, ry) => (x, y) => { const [u, v] = loc(x, y); return ((u - lx) / rx) ** 2 + ((v - ly) / ry) ** 2 <= 1; };
    for (const [lx, ly, rx, ry] of [[-2.2, -2.6, 2.2, 1.4], [2.4, 2, 2, 1.5], [-2.2, 5.6, 1.8, 1.2]]) {
      parts.push({ shape: spot(lx, ly, rx, ry), fill: 'y', clip: phone, clipInterior: true });
    }
    parts.push({ shape: spot(2.6, -5.6, 1.2, 1.5), fill: 'o', clip: phone, clipInterior: true });   // camera
    for (const side of [-1, 1]) {
      parts.push({ shape: ellipse(pcx + side * 6.3, pcy + 1.5 - side * 0.7, 2.8, 3.3), fill: 'b', shade: { key: 's', d: 1 }, outline: 'all' });
    }
  }

  // capul (peste corp)
  parts.push(up({ grp: 'head', shape: head, fill: 'b', shade: { key: 's', d: 2.2 }, outline: 'all' }));

  // căști: banda peste cap (sub moț) și cupele mari pe lângă cap
  if (pose.headphones) {
    const outer = ellipse(50, 39.3, 27.6, 21.4), inner = ellipse(50, 39.3, 25.2, 19.2);
    parts.push(up({ grp: 'head', shape: (x, y) => outer(x, y) && !inner(x, y) && y < 37, fill: 'l', outline: 'all' }));
    for (const side of [-1, 1]) {
      parts.push(up({ grp: 'head', shape: ellipse(mirrorX(side)(23.4), 41, 4.4, 6.4), fill: 'l', shade: { key: 'j', d: 1.4 }, light: { key: 'w', d: 1.2 }, outline: 'all' }));
    }
  }

  // moțul roșu de pe creștet: iese în sus între urechi, fără contur acolo unde intră în cap
  parts.push(shiftXY({
    grp: 'head',
    shape: roundPoly([[46.4, 16], [53.6, 16], [53.6, 22], [46.4, 22]], 2.4),
    fill: 'd', light: { key: 'r', d: 1.4 }, outline: 'all', outlineIgnore: (x, y) => head(x + turn * 3, y),
  }, turn * 3 + lean, hdy));

  // clopoțelul, sub bărbie, deasupra monedei
  const by = chinY + 3.9 - hy * 0.5;
  parts.push({ shape: ellipse(50 + turn * 3 + lean * 0.8 + bx * 0.85, by, 2.9, 2.9), fill: 'y', shade: { key: 'u', d: 1 }, light: { key: 'h', d: 1 }, outline: 'all' });

  // fața (desenată din față; turnPart o întoarce, up() o mută cu capul)
  const F = [];
  F.push({ lines: [[[25, 44.6], [37.6, 46.4]], [[24.4, 48.2], [37.6, 48.4]], [[25.2, 52], [37.6, 50.4]]], key: 'm', mirror: true }); // mustăți
  F.push({ shape: roundPoly([[48.4, 45.4], [51.6, 45.4], [50, 47.2]], 0.6), fill: 'o' });                                            // nas
  if (pose.mouth === 'chew') {
    F.push({ shape: ellipse(50, 49.8, 1.5, 1.3), fill: 'o' });
  } else if (pose.mouth === 'yawn') {
    const mouth = ellipse(50, 51, 3.4, 3.2);
    F.push({ shape: mouth, fill: 'o' });
    F.push({ shape: ellipse(50, 53, 2.4, 1.4), fill: 'p', clip: mouth, clipInterior: true });
  } else if (pose.mouth === 'open' || pose.mouth === 'tongue') {
    const mouth = ellipse(50, 50.2, 2.4, 2);
    F.push({ shape: mouth, fill: 'o' });
    if (pose.mouth === 'tongue') F.push({ shape: ellipse(50, 52.6, 1.9, 1.9), fill: 'p', outline: 'all' });
    else F.push({ shape: ellipse(50, 51.4, 1.6, 1), fill: 'p', clip: mouth, clipInterior: true });
  } else if (pose.eyes === 'angry' || pose.mouth === 'frown') {
    F.push({ lines: [[[50, 47.6], [50, 49], [46.4, 51.4]]], key: 'o', mirror: true });
  } else {
    F.push({ lines: [[[50, 47.6], [50, 49.2], [48, 50.8], [46, 49.8]]], key: 'o', mirror: true });                                    // ω
    F.push({ lines: [arc(t => [46 + t * 4, 54.4 + 1.1 * Math.sin((t * Math.PI) / 2)])], key: 'm', mirror: true });                   // bărbie
  }
  F.push({ lines: [[[44, 29.4], [45.6, 32.4]]], key: 'm', mirror: true });                                                           // riduri
  if (pose.anger) {
    F.push({
      key: 'r',
      lines: [[[58.6, 24.6], [60.4, 25.2], [60.8, 23.4]], [[62.8, 23.4], [63.2, 25.2], [65, 25.6]],
              [[58.6, 29.2], [60.4, 28.6], [60.8, 30.4]], [[65, 28.2], [63.2, 28.6], [62.8, 30.4]]],
    });
  }
  for (const side of [-1, 1]) F.push(...eyeParts(side, pose));
  if (pose.bubble) {
    const r = pose.bubble;
    F.push({ shape: ellipse(53.4 + r * 0.6, 45.6 - r * 0.2, r, r), fill: 'v', light: { key: 'w', d: r * 0.45 }, outline: 'all' });
  }
  if (pose.drool) F.push({ shape: ellipse(44, 51.4, 2.6, 1.3), fill: 'v', light: { key: 'w', d: 0.7 }, outline: 'all' });
  for (const [sx, sy] of pose.sweat || []) {
    F.push({
      shape: (x, y) => roundPoly([[sx, sy - 4.4], [sx - 2.3, sy + 0.4], [sx + 2.3, sy + 0.4]], 0.4)(x, y) || ellipse(sx, sy + 1, 2.6, 2.6)(x, y),
      fill: 'v', light: { key: 'w', d: 0.9 }, outline: 'all',
    });
  }
  for (const part of F) {
    let p = up(turnPart(part));
    if (part.clipHead) p = { ...p, clip: p.clip ? and(p.clip, headWorld) : headWorld, clipInterior: true }; // ochiul din spate se ascunde după obraz
    parts.push({ ...p, grp: 'head' });
  }

  // culcată: corpul se rotește cu un sfert de cerc (orizontal), capul doar se lasă pe spate.
  // Amândouă se rotesc în jurul gâtului, ca să rămână lipite.
  if (pose.lying) {
    const P0 = [50, HEAD.cy + HEAD.ry], T = [52, 62];
    const mk = deg => {
      const a = (deg * Math.PI) / 180, ca = Math.cos(a), sa = Math.sin(a);
      return {
        fw: ([x, y]) => [T[0] + (x - P0[0]) * ca - (y - P0[1]) * sa, T[1] + (x - P0[0]) * sa + (y - P0[1]) * ca],
        bk: (x, y) => { const X = x - T[0], Y = y - T[1]; return [P0[0] + X * ca + Y * sa, P0[1] - X * sa + Y * ca]; },
      };
    };
    const R = { head: mk(pose.headTilt ?? -35), body: mk(-90) };
    for (let i = 0; i < parts.length; i++) {
      const p = parts[i], r = R[p.grp || 'body'];
      const wrap = f => f && ((x, y) => f(...r.bk(x, y)));
      if (p.lines) {
        const all = p.mirror ? [...p.lines, ...p.lines.map(pl => pl.map(([x, y]) => [100 - x, y]))] : p.lines;
        parts[i] = { ...p, mirror: false, lines: all.map(pl => pl.map(r.fw)) };
      } else {
        parts[i] = { ...p, shape: wrap(p.shape), clip: wrap(p.clip), outlineIgnore: wrap(p.outlineIgnore),
                     fill: typeof p.fill === 'function' ? wrap(p.fill) : p.fill };
      }
    }
  }
  // Zzz: un Z alb cu umbră închisă, ca să se vadă pe orice fundal
  for (const [zx, zy, zs] of pose.zzz || []) {
    const z = (ox, oy) => [[zx + ox, zy + oy], [zx + zs + ox, zy + oy], [zx + ox, zy + zs + oy], [zx + zs + ox, zy + zs + oy]];
    parts.push({ key: 'o', thick: true, lines: [z(0.9, 0.9)] });
    parts.push({ key: 'w', thick: true, lines: [z(0, 0)] });
  }

  // sandviciul cu tăiței (yakisoba-pan): chiflă, salată, tăiței; fiecare mușcătură îl scurtează
  if (pose.food) {
    const { x: fx, y: fy, bites = 0 } = pose.food;
    const k = 1.6;                                   // mărimea sandviciului
    const whole = (x, y) => {
      for (let i = 0; i < bites; i++) if (Math.hypot(x - (fx + 7.6 * k - i * 3 * k), y - (fy - 1.4 * k)) < 3 * k) return false;
      return true;
    };
    parts.push({ shape: and(ellipse(fx, fy, 7.6 * k, 3.6 * k), whole), fill: 'f', shade: { key: 'q', d: 1.4 }, outline: 'all' });
    parts.push({ shape: and(ellipse(fx - 4.4 * k, fy - 2.2 * k, 2.6 * k, 1.5 * k), whole), fill: 'c' });
    parts.push({ shape: and(ellipse(fx + 4 * k, fy - 2.4 * k, 2.4 * k, 1.5 * k), whole), fill: 'c' });
    parts.push({ shape: and(ellipse(fx, fy - 2.8 * k, 5.4 * k, 2 * k), whole), fill: 'n', light: { key: 'q', d: 1 }, outline: 'all' });
    for (const side of [-1, 1]) {
      const px = fx + side * 7.2 * k - (side > 0 ? Math.min(bites, 2) * 2.6 * k : 0);
      parts.push({ shape: ellipse(px, fy + 1.2, 3, 3.4), fill: 'b', shade: { key: 's', d: 1 }, outline: 'all' });
    }
  }

  // mingea aurie în lăbuțe
  if (pose.ball) {
    const { x: gx, y: gy, r } = pose.ball;
    const ball = ellipse(gx, gy, r, r);
    parts.push({ shape: ball, fill: 'y', shade: { key: 'u', d: r * 0.28 }, light: { key: 'h', d: r * 0.2 }, outline: 'all' });
    parts.push({ shape: ellipse(gx - r * 0.38, gy - r * 0.42, r * 0.24, r * 0.17, -0.5), fill: 'w' });
    if (pose.ballPaws) {
      for (const side of [-1, 1]) {
        parts.push({ shape: ellipse(gx + side * r * 0.95, gy + r * 0.2, 3, 3.4), fill: 'b', shade: { key: 's', d: 1 }, outline: 'all' });
      }
    }
  }

  // note muzicale: 1 = ♪, 2 = ♫
  for (const [nx, ny, kind] of pose.notes || []) {
    const heads = kind === 2 ? [[nx, ny], [nx + 5, ny - 1]] : [[nx, ny]];
    for (const [hx, hy2] of heads) parts.push({ shape: ellipse(hx, hy2, 2.2, 1.6, -0.4), fill: 'l', outline: 'all' });
    const stems = heads.map(([hx, hy2]) => [[hx + 1.8, hy2 - 0.6], [hx + 1.8, hy2 - 6.4]]);
    parts.push({ key: 'o', lines: stems });
    if (kind === 2) parts.push({ key: 'o', thick: true, lines: [[[nx + 1.8, ny - 6.4], [nx + 6.8, ny - 7.4]]] });
    else parts.push({ key: 'o', lines: [[[nx + 1.8, ny - 6.4], [nx + 4.2, ny - 4.4]]] });
  }

  // nori de praf (peste tot)
  for (const [dx, dy, r] of pose.dust || []) {
    const puff = ellipse(dx, dy, r, r * 0.8);
    parts.push({ shape: puff, fill: 'b', shade: { key: 's', d: r * 0.4 }, outline: 'all' });
  }
  return parts;
}

// ochii: mari și rotunzi, pupilă uriașă, contur gros sus și trei gene scurte
function eyeParts(side, pose) {
  const cx = 50 + side * EYES.dx, cy = EYES.cy;
  const out = side;                         // spre colțul exterior
  const ex = (d, y) => [cx + out * d, y];
  const P = [];

  if (pose.eyes === 'closed') {
    P.push({ key: 'o', thick: true, lines: [arc(t => { const u = t * 2 - 1; return [cx + u * 8, cy + 1 + 1.4 * (1 - u * u)]; })] });
    P.push({ key: 'o', lines: [-1.4, 1, 3.4].map(d => [ex(d, cy + 0.4), ex(d + 0.5, cy - 2)]) });
    return P;
  }

  if (pose.eyes === 'angry') {              // > <
    P.push({ key: 'o', thick: true, lines: [[ex(6.4, cy - 4.4), ex(-5.4, cy), ex(6.4, cy + 4)]] });
    return P;
  }

  if (pose.eyes === 'side') {               // pleoapă grea, privire chiorâșă
    const lid = cy - 1;
    const white = and(ellipse(cx, cy, EYES.rx, EYES.ry - 1), (x, y) => y > lid);
    P.push({ shape: ellipse(cx + out * 0.4, cy + 6.4, 6, 1.4), fill: 't' });                         // cearcăn
    P.push({ shape: ellipse(cx - out * 3, cy - 8, 5, 1.5, out * 0.3), fill: 't' });                  // încruntare
    P.push({ shape: white, fill: 'w', outline: 'all', clipHead: true });
    P.push({ shape: ellipse(cx + (pose.look ?? -3.4), lid + 2.2 + (pose.lookY || 0), 3.6, 3.4), fill: 'e', clip: white, clipInterior: true, clipHead: true });
    P.push({ key: 'o', thick: true, lines: [[ex(-8.4, lid + 0.2), ex(8.6, lid - 0.3)]] });
    P.push({ key: 'o', lines: [-2, 1, 4].map(d => [ex(d, lid - 0.8), ex(d + 0.6, lid - 3.4)]) });
    return P;
  }

  // deschiși
  const white = ellipse(cx, cy, EYES.rx, EYES.ry);
  P.push({ shape: white, fill: 'w', outline: 'all', clipHead: true });
  const pupil = ellipse(cx - out * 0.9 + (pose.look || 0), cy - 0.5 + (pose.lookY || 0), 5, 5.1);
  P.push({ shape: pupil, fill: 'e', clip: white, clipInterior: true, clipHead: true });
  P.push({ key: 'o', lines: [arc(t => { const u = t * 2 - 1; return [cx + u * 7.6, cy - EYES.ry * Math.sqrt(Math.max(0, 1 - u * u * 0.9)) + 0.2]; })] }); // contur gros sus
  P.push({ key: 'o', lines: [-1.6, 0.6, 2.8].map(d => [ex(d, cy - EYES.ry - 0.4), ex(d + 0.5, cy - EYES.ry - 2.8)]) });                  // gene
  return P;
}

// ── cadre și animații ───────────────────────────────────────────
// Cadrele de mers și de fugă sunt desenate cu fața spre STÂNGA; spre dreapta le întoarce aplicația în oglindă.
const WALK = { eyes: 'open', turn: -1, look: -1.6 };
const RUN = { eyes: 'side', look: -3.6, turn: -1, lean: -2.6, mouth: 'open' };
// somn: întinsă pe spate, brațele și picioarele desfăcute, cu bale
// muzică: stă jos, cu căști, ochii închiși, dă din cap în ritm
const MUSIC = { sit: true, bob: 9, headphones: true, eyes: 'closed' };
// telefon: stă jos, ține telefonul cu ambele lăbuțe, se uită în jos morocănoasă
const PHONE = { sit: true, bob: 9, phone: true, eyes: 'side', look: 0, lookY: 0.9, mouth: 'frown', arms: [-0.8, 0.8] };
// mâncare: stă jos cu sandviciul în lăbuțe (brațe scurtate, ca să țină aproape)
const EAT = { sit: true, bob: 9, armLen: 6.4 };
const HOLD = [-0.39, 0.39], BITE = [-2.57, 2.57];
const chest = b => ({ x: 50, y: 80, bites: b }), mouth = b => ({ x: 50.5, y: 64, bites: b });
// mingea: o ține la piept, ia avânt, o aruncă spre mouse, se bucură, o aduce înapoi
const CHEST_BALL = { x: 50, y: 77, r: 11.9 };
const SLEEP = { lying: true, eyes: 'closed', mouth: 'open', drool: true,
                arms: [-0.1, -1.1], legs: [{ dx: -3, lift: 0 }, { dx: 3, lift: 0 }] };
const POSES = {
  stand:   { eyes: 'open' },
  breathe: { eyes: 'open', headDy: 1.4, squash: 1 },
  blink:   { eyes: 'closed' },
  grumpy:  { eyes: 'side', look: -2.8 },
  angry:   { eyes: 'angry', anger: true },

  // mers: pas — trecere — pas — trecere
  walk1:   { ...WALK, legs: [{ dx: -2.6, lift: 0 }, { dx: 2, lift: 0.8 }], arms: [-0.22, 0.3] },
  walk2:   { ...WALK, bob: -1.3, legs: [{ dx: -0.6, lift: 0 }, { dx: -0.6, lift: 3.8 }], arms: [0, 0] },
  walk3:   { ...WALK, legs: [{ dx: 2, lift: 0.8 }, { dx: -2.6, lift: 0 }], arms: [0.3, -0.22] },
  walk4:   { ...WALK, bob: -1.3, legs: [{ dx: -0.6, lift: 3.8 }, { dx: -0.6, lift: 0 }], arms: [0, 0] },

  // TURBO: pași uriași, aplecată în față, linii de viteză și praf în spate
  run1: { ...RUN, bob: -0.6, legs: [{ dx: -5, lift: 1.4 }, { dx: 4.6, lift: 2.6 }], arms: [0.6, -0.5],
          speed: [[[68, 30], [90, 30]], [[72, 52], [97, 52]], [[70, 64], [93, 64]], [[74, 80], [98, 80]]],
          dust: [[70, 94.6, 4.6], [79, 96.4, 3.4], [86, 97.6, 2]] },
  run2: { ...RUN, bob: -2, legs: [{ dx: -1, lift: 0 }, { dx: 1, lift: 4.6 }], arms: [0.2, -0.2],
          speed: [[[72, 36], [94, 36]], [[76, 58], [98, 58]], [[70, 70], [88, 70]], [[78, 86], [97, 86]]],
          dust: [[80, 95.6, 3.2], [88, 97.2, 2]] },
  run3: { ...RUN, bob: -0.6, legs: [{ dx: 4.6, lift: 2.6 }, { dx: -5, lift: 1.4 }], arms: [-0.5, 0.6],
          speed: [[[70, 26], [86, 26]], [[74, 48], [95, 48]], [[72, 66], [98, 66]], [[70, 78], [90, 78]]],
          dust: [[69, 94.8, 4.2], [77.6, 96.4, 3.2], [85, 97.6, 2.2]] },
  run4: { ...RUN, bob: -2, legs: [{ dx: 1, lift: 4.6 }, { dx: -1, lift: 0 }], arms: [-0.2, 0.2],
          speed: [[[76, 40], [97, 40]], [[70, 56], [90, 56]], [[74, 74], [96, 74]], [[80, 90], [98, 90]]],
          dust: [[84, 96.4, 2.8], [91, 97.8, 1.6]] },

  // frâna: picioarele înainte, capul pe spate, praful zboară în față
  skid:  { eyes: 'open', look: -3, turn: -1, lean: 2.4, mouth: 'open',
           legs: [{ dx: -5.4, lift: 0 }, { dx: 1, lift: 0 }], arms: [-0.5, -0.4],
           dust: [[25, 94.2, 5], [16, 95.8, 3.8], [8.6, 97.4, 2.4]] },

  // gâfâie după fugă, cu limba scoasă și transpirație
  pant1: { eyes: 'closed', mouth: 'tongue', headDy: 1.4, squash: 1, sweat: [[72, 30], [28.5, 34]] },
  pant2: { eyes: 'closed', mouth: 'tongue', sweat: [[72.4, 28.4], [28, 32.4]] },

  // îi vine somn: ochi grei, cască
  drowsy: { eyes: 'side', look: 0 },
  yawn:   { eyes: 'closed', mouth: 'yawn', headDy: 1, squash: 1 },

  // doarme: bula de la nas crește și scade, Zzz urcă
  sleep1: { ...SLEEP, bubble: 1.4, zzz: [[69, 30, 4]] },
  sleep2: { ...SLEEP, bubble: 2.6, zzz: [[67, 26, 4], [75, 14, 6]] },
  sleep3: { ...SLEEP, bubble: 3.6, squash: 1, zzz: [[75, 8, 6], [67, 22, 4]] },
  sleep4: { ...SLEEP, bubble: 2.2, squash: 1, zzz: [[77, 3, 6]] },

  // se așază (tălpile spre noi) și ascultă muzică
  sitOpen: { sit: true, bob: 9, eyes: 'open' },
  music1:  { ...MUSIC, lean: -1.2, notes: [[84, 26, 1]] },
  music2:  { ...MUSIC, headDy: 1.2, notes: [[86, 18, 1], [8, 28, 2]] },
  music3:  { ...MUSIC, lean: 1.2, notes: [[88, 10, 1], [6, 20, 2]] },
  music4:  { ...MUSIC, headDy: 1.2, notes: [[7, 12, 2], [84, 26, 1]] },

  // pe telefon: derulează, clipește, uneori face ochii mari
  phone1:     { ...PHONE },
  phone2:     { ...PHONE, phoneDy: -0.7, look: 0.8 },
  phoneBlink: { ...PHONE, eyes: 'closed' },
  phoneWow:   { ...PHONE, eyes: 'open', look: 0, lookY: 1.4, mouth: 'open' },

  // mănâncă: se uită la sandvici, mușcă, mestecă fericită (de 3 ori), apoi e sătulă
  eatLook: { ...EAT, eyes: 'open', look: 0, lookY: 1.6, mouth: 'open', food: chest(0), arms: HOLD },
  bite0:   { ...EAT, eyes: 'closed', mouth: 'yawn', food: mouth(0), arms: BITE },
  chewA0:  { ...EAT, eyes: 'closed', mouth: 'chew', food: chest(1), arms: HOLD },
  chewB0:  { ...EAT, eyes: 'closed', headDy: 0.9, food: chest(1), arms: HOLD },
  bite1:   { ...EAT, eyes: 'closed', mouth: 'yawn', food: mouth(1), arms: BITE },
  chewA1:  { ...EAT, eyes: 'closed', mouth: 'chew', food: chest(2), arms: HOLD },
  chewB1:  { ...EAT, eyes: 'closed', headDy: 0.9, food: chest(2), arms: HOLD },
  bite2:   { ...EAT, eyes: 'closed', mouth: 'yawn', food: mouth(2), arms: BITE },
  chewA2:  { ...EAT, eyes: 'closed', mouth: 'chew', food: chest(3), arms: HOLD },
  chewB2:  { ...EAT, eyes: 'closed', headDy: 0.9, food: chest(3), arms: HOLD },
  full:    { sit: true, bob: 9, eyes: 'closed', squash: 1 },

  // mingea
  ballHold:  { eyes: 'side', look: 0, ball: CHEST_BALL, ballPaws: true, armLen: 9.4, arms: [-0.29, 0.29] },
  ballWind:  { turn: -1, lean: 2.4, eyes: 'side', look: -3, ball: { x: 63, y: 66, r: 11.9 }, ballPaws: true,
               armLen: 9.1, arms: [-1.28, -0.97] },
  ballThrow: { turn: -1, lean: -3, eyes: 'angry', mouth: 'open', armLen: 9, arms: [1.76, 1.87],
               speed: [[[3, 60], [15, 62]], [[1, 70], [14, 70]], [[3, 80], [15, 78]]] },
  ballWatch: { turn: -1, eyes: 'open', look: -3, lookY: -1.2, mouth: 'open' },
  ballCheer: { turn: -1, eyes: 'side', look: -3, mouth: 'open', arms: [0.3, -1.9] },
  ballGot:   { eyes: 'closed', mouth: 'open', ball: CHEST_BALL, ballPaws: true, armLen: 9.4, arms: [-0.29, 0.29] },
};

const ANIMATIONS = {
  idle:  [['stand', 900], ['breathe', 900], ['stand', 900], ['breathe', 900], ['blink', 140],
          ['stand', 900], ['breathe', 900], ['stand', 600], ['grumpy', 2000], ['stand', 600],
          ['blink', 140], ['stand', 900], ['breathe', 900]],
  walk:  [['walk1', 150], ['walk2', 150], ['walk3', 150], ['walk4', 150]],
  ready: [['grumpy', 700]],
  turbo: [['run1', 60], ['run2', 60], ['run3', 60], ['run4', 60]],
  skid:  [['skid', 450]],
  tired: [['pant1', 170], ['pant2', 170]],
  sleepy: [['drowsy', 700], ['yawn', 1000], ['drowsy', 400], ['blink', 300]],
  sleep: [['sleep1', 650], ['sleep2', 650], ['sleep3', 800], ['sleep4', 650]],
  wake:  [['blink', 250], ['stand', 250], ['blink', 150], ['stand', 400]],
  sitdown: [['sitOpen', 450]],
  music:   [['music1', 320], ['music2', 320], ['music3', 320], ['music4', 320]],
  standup: [['sitOpen', 300], ['stand', 250]],
  eat:     [['eatLook', 700],
            ['bite0', 350], ['chewA0', 260], ['chewB0', 260], ['chewA0', 260], ['chewB0', 260],
            ['bite1', 350], ['chewA1', 260], ['chewB1', 260], ['chewA1', 260], ['chewB1', 260],
            ['bite2', 350], ['chewA2', 260], ['chewB2', 260], ['chewA2', 260], ['chewB2', 260],
            ['full', 1500]],
  ballReady: [['ballHold', 900], ['ballWind', 350]],
  ballThrow: [['ballThrow', 450]],
  ballWatch: [['ballWatch', 1000]],
  ballCheer: [['ballCheer', 1200]],
  fetch:     [['walk1', 100], ['walk2', 100], ['walk3', 100], ['walk4', 100]],
  ballGot:   [['ballGot', 1300]],
  phone:   [['phone1', 900], ['phone2', 700], ['phone1', 900], ['phone2', 700], ['phoneBlink', 150],
            ['phone1', 900], ['phone2', 700], ['phoneWow', 1300], ['phone1', 900], ['phone2', 700]],
  held:  [['angry', 1000]],
  fall:  [['angry', 1000]],
  land:  [['breathe', 140], ['stand', 140], ['breathe', 100]],
  poke:  [['blink', 100], ['angry', 1400]],
};

function toRows(grid, N) { const rows = []; for (let y = 0; y < N; y++) rows.push(grid.slice(y * N, (y + 1) * N).join('')); return rows; }
function renderPose(name, N) {
  const rows = toRows(render(buildParts(POSES[name]), N), N);
  if (!POSES[name].lying) return rows;
  // culcată: o lipim de marginea de jos
  let bottom = N - 1;
  while (bottom > 0 && !/[^.]/.test(rows[bottom])) bottom--;
  const shift = N - 1 - bottom;
  return shift > 0 ? [...Array(shift).fill('.'.repeat(N)), ...rows.slice(0, N - shift)] : rows;
}

function renderAll(N) {
  const frames = {};
  for (const name of Object.keys(POSES)) frames[name] = renderPose(name, N);
  // lipește tălpile de marginea de jos
  let bottom = N - 1;
  while (bottom > 0 && !/[^.]/.test(frames.stand[bottom])) bottom--;
  const shift = N - 1 - bottom;
  if (shift > 0) for (const name of Object.keys(frames)) {
    frames[name] = [...Array(shift).fill('.'.repeat(N)), ...frames[name].slice(0, N - shift)];
  }
  return frames;
}

// ── PNG-uri și iconițe ──────────────────────────────────────────
const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));

// pune cadrele pe rânduri (perRow pe rând), aliniate jos în celula lor
function sheet(items, file, { bg = [150, 140, 145], perRow = items.length } = {}) {
  const PAD = 18;
  const cell = Math.max(...items.map(it => it.rows.length * it.scale));
  const rowsCount = Math.ceil(items.length / perRow);
  const cols = Math.min(perRow, items.length);
  const W = PAD + cols * (cell + PAD), H = PAD + rowsCount * (cell + PAD);
  const buf = Buffer.alloc(W * H * 4);
  for (let i = 0; i < W * H; i++) { buf[i * 4] = bg[0]; buf[i * 4 + 1] = bg[1]; buf[i * 4 + 2] = bg[2]; buf[i * 4 + 3] = 255; }
  items.forEach(({ rows, scale }, idx) => {
    const N = rows.length;
    const ox = PAD + (idx % perRow) * (cell + PAD) + Math.floor((cell - N * scale) / 2);
    const oy = PAD + Math.floor(idx / perRow) * (cell + PAD) + (cell - N * scale);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const ch = rows[y][x];
      if (ch === '.') continue;
      if (!PALETTE[ch]) throw new Error(`literă necunoscută '${ch}'`);
      const rgb = hex(PALETTE[ch]);
      for (let dy = 0; dy < scale; dy++) for (let dx = 0; dx < scale; dx++) {
        const i = ((oy + y * scale + dy) * W + ox + x * scale + dx) * 4;
        buf[i] = rgb[0]; buf[i + 1] = rgb[1]; buf[i + 2] = rgb[2];
      }
    }
  });
  fs.writeFileSync(file, encodePNG(W, H, buf));
}

// capul decupat, centrat într-un pătrat de `target` pixeli
function headCrop(N) {
  const rows = renderPose('stand', N);
  const chin = Math.ceil(((HEAD.cy + HEAD.ry) * N) / 100);
  let minX = N, maxX = -1, minY = N, maxY = -1;
  for (let y = 0; y <= chin && y < N; y++) for (let x = 0; x < N; x++) {
    if (rows[y][x] === '.') continue;
    minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y);
  }
  return { rows, minX, minY, w: maxX - minX + 1, h: maxY - minY + 1 };
}
let headFraction = null;
function headIcon(target) {
  const up = target >= 128 ? Math.round(target / 64) : 1;   // iconițele mari = pixeli mai mari
  const fit = Math.floor(target / up);
  if (!headFraction) { const r = headCrop(100); headFraction = Math.max(r.w, r.h) / 100; }
  let N = Math.floor(fit / headFraction) + 1;
  let c = headCrop(N);
  while ((c.w > fit || c.h > fit) && N > 8) c = headCrop(--N);
  const buf = Buffer.alloc(target * target * 4);
  const ox = Math.floor((fit - c.w) / 2), oy = Math.floor((fit - c.h) / 2);
  for (let y = 0; y < c.h; y++) for (let x = 0; x < c.w; x++) {
    const ch = c.rows[c.minY + y][c.minX + x];
    if (ch === '.') continue;
    const rgb = hex(PALETTE[ch]);
    for (let dy = 0; dy < up; dy++) for (let dx = 0; dx < up; dx++) {
      const i = (((oy + y) * up + dy) * target + (ox + x) * up + dx) * 4;
      buf[i] = rgb[0]; buf[i + 1] = rgb[1]; buf[i + 2] = rgb[2]; buf[i + 3] = 255;
    }
  }
  return encodePNG(target, target, buf);
}

function writeIco(file, sizes) {
  const pngs = sizes.map(s => headIcon(s));
  const header = Buffer.alloc(6 + 16 * sizes.length);
  header.writeUInt16LE(0, 0); header.writeUInt16LE(1, 2); header.writeUInt16LE(sizes.length, 4);
  let offset = header.length;
  sizes.forEach((s, i) => {
    const e = 6 + 16 * i;
    header[e] = s >= 256 ? 0 : s; header[e + 1] = s >= 256 ? 0 : s;
    header.writeUInt16LE(1, e + 4); header.writeUInt16LE(32, e + 6);
    header.writeUInt32LE(pngs[i].length, e + 8); header.writeUInt32LE(offset, e + 12);
    offset += pngs[i].length;
  });
  fs.writeFileSync(file, Buffer.concat([header, ...pngs]));
}

// ── mingea aurie (fereastra ei separată, care zboară spre mouse) ──
// Are aceeași mărime de pixel ca Turbo Granny, ca să se potrivească.
const BALL_SIZE = 24;
function buildBallParts(kind) {
  if (kind === 'pow') {                    // steluța de la impact
    const pts = [];
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2 - Math.PI / 2, r = i % 2 ? 21 : 47;
      pts.push([50 + r * Math.cos(a), 50 + r * Math.sin(a)]);
    }
    return [
      { shape: roundPoly(pts, 1), fill: 'y', light: { key: 'h', d: 6 }, outline: 'all' },
      { shape: ellipse(50, 50, 13, 13), fill: 'w' },
    ];
  }
  const ball = ellipse(50, 50, 40, 40);
  const a = (kind * Math.PI) / 4;          // dunga se rotește când se rostogolește
  const dx = Math.cos(a) * 30, dy = Math.sin(a) * 30;
  return [
    { shape: ball, fill: 'y', shade: { key: 'u', d: 11 }, light: { key: 'h', d: 9 }, outline: 'all' },
    { key: 'u', thick: true, lines: [[[50 - dx, 50 - dy + 2], [50 + dx, 50 + dy + 2]]] },
    { shape: ellipse(35, 33, 9, 6.5, -0.5), fill: 'w' },
  ];
}
const ballFrames = {};
for (const k of [0, 1, 2, 3]) ballFrames['ball' + k] = toRows(render(buildBallParts(k), BALL_SIZE), BALL_SIZE);
ballFrames.pow = toRows(render(buildBallParts('pow'), BALL_SIZE), BALL_SIZE);

// ── scrie fișierele ─────────────────────────────────────────────
const frames = renderAll(DEFAULT_SIZE);
const q = s => `'${s}'`;
const js = `// ─────────────────────────────────────────────────────────────
// Desktop Pet — sprite-uri pixel art (${DEFAULT_SIZE} × ${DEFAULT_SIZE})
// FIȘIER GENERAT de tools/draw-granny.js (npm run sprites). Modifică desenul acolo.
//
// Fiecare cadru = rânduri de litere; o literă = un pixel, '.' = transparent.
// Litere: o contur · b blană · s/t umbre · m mustăți · r/d roșu · g verde
//         y/u/h clopoțel · a/z monedă · k scris · e pupile · w alb · p roz
// Animațiile sunt liste de [numeCadru, durată în ms].
// ─────────────────────────────────────────────────────────────

const PET_SPRITES = {
  turboGranny: {
    label: 'Turbo Granny',
    size: ${DEFAULT_SIZE},
    palettes: {
      clasic: { ${Object.entries(PALETTE).map(([k, v]) => `${k}: ${q(v)}`).join(', ')} },
    },
    frames: {
${Object.entries(frames).map(([n, g]) => `      ${n}: [\n${g.map(r => `        ${q(r)},`).join('\n')}\n      ],`).join('\n')}
    },
    animations: {
${Object.entries(ANIMATIONS).map(([n, seq]) => `      ${n}: [${seq.map(([f, ms]) => `[${q(f)}, ${ms}]`).join(', ')}],`).join('\n')}
    },
  },
  ball: {
    size: ${BALL_SIZE},
    frames: {
${Object.entries(ballFrames).map(([n, g]) => `      ${n}: [\n${g.map(r => `        ${q(r)},`).join('\n')}\n      ],`).join('\n')}
    },
  },
};

if (typeof window !== 'undefined') window.PET_SPRITES = PET_SPRITES;
if (typeof module !== 'undefined') module.exports = PET_SPRITES;
`;
fs.writeFileSync(path.join(ROOT, 'sprites', 'sprites.js'), js);

fs.mkdirSync(path.join(ROOT, 'design'), { recursive: true });
const big = Math.max(1, Math.round(384 / DEFAULT_SIZE));
sheet(Object.values(frames).map(rows => ({ rows, scale: big })), path.join(ROOT, 'design', 'turbo-granny.png'), { perRow: 8 });
// vitrina pentru README: câte un cadru din fiecare activitate
const SHOWCASE = ['stand', 'walk2', 'run1', 'sleep3', 'music2', 'phone1', 'chewA0', 'ballThrow'];
sheet(SHOWCASE.map(n => ({ rows: frames[n], scale: 3 })), path.join(ROOT, 'design', 'vitrina.png'), { bg: [236, 232, 240], perRow: 4 });
sheet([48, 64, 80, 96].map(n => ({ rows: renderAll(n).stand, scale: Math.round(384 / n) })), path.join(ROOT, 'design', 'rezolutii.png'));

fs.mkdirSync(path.join(ROOT, 'assets'), { recursive: true });
writeIco(path.join(ROOT, 'assets', 'icon.ico'), [16, 24, 32, 48, 64, 128, 256]);
fs.writeFileSync(path.join(ROOT, 'assets', 'tray.png'), headIcon(16));
fs.writeFileSync(path.join(ROOT, 'assets', 'tray@2x.png'), headIcon(32));
fs.writeFileSync(path.join(ROOT, 'assets', 'icon.png'), headIcon(256));

console.log(`OK: ${Object.keys(frames).length} cadre ${DEFAULT_SIZE}×${DEFAULT_SIZE} → sprites/sprites.js, design/*.png, assets/icon.ico`);

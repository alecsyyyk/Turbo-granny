// Fereastra mingii aurii: desenează cadrul pe care i-l spune procesul principal
// (mingea care se rostogolește sau steluța "POW" când lovește mouse-ul).
const BALL = window.PET_SPRITES.ball;
const PALETTE = window.PET_SPRITES.turboGranny.palettes.clasic;

const canvas = document.getElementById('ball');
const ctx = canvas.getContext('2d');
let cfg = null;
let current = 'ball0';

function draw() {
  if (!cfg) return;
  const P = cfg.pixel, grid = BALL.frames[current];
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  for (let y = 0; y < grid.length; y++) {
    for (let x = 0; x < grid[y].length; x++) {
      const ch = grid[y][x];
      if (ch === '.') continue;
      ctx.fillStyle = PALETTE[ch];
      ctx.fillRect(x * P, y * P, P, P);
    }
  }
}

function applyConfig(c) {
  cfg = c;
  canvas.width = canvas.height = BALL.size * c.pixel;
  const css = (BALL.size * c.pixel) / c.scaleFactor;
  canvas.style.width = canvas.style.height = css + 'px';
  draw();
}

(async () => {
  applyConfig(await window.pet.config());
  window.pet.onConfig(applyConfig);
  window.pet.onBallFrame(name => {
    if (name === current || !BALL.frames[name]) return;
    current = name;
    draw();
  });
})();

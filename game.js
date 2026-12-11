const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

let W = 0, H = 0, dpr = 1;
function resize() {
  dpr = Math.min(window.devicePixelRatio || 1, 2);
  W = window.innerWidth;
  H = window.innerHeight;
  canvas.width = W * dpr;
  canvas.height = H * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener('resize', resize);
resize();

// ==================== PERSISTENT SAVE DATA ====================
const LEVELS_PER_GAME = 15;
const GAME_KEYS = ['sort', 'snake', 'breaker', 'memory', 'catcher'];

function emptyProgressMap() {
  const obj = {};
  GAME_KEYS.forEach((k) => {
    obj[k] = { unlocked: 1, stars: {} };
  });
  return obj;
}

const DEFAULT_SAVE = {
  progress: emptyProgressMap(),
  selectedTheme: 0,
  settings: {
    sfx: true,
    music: true,
    fastAnim: false,
    symbols: false,
    dpad: true
  }
};

let saveData = loadSave();
function loadSave() {
  try {
    const raw = localStorage.getItem('prismQuest5in1_v1');
    if (!raw) return JSON.parse(JSON.stringify(DEFAULT_SAVE));
    const parsed = JSON.parse(raw);
    const mergedProgress = emptyProgressMap();
    GAME_KEYS.forEach((k) => {
      if (parsed.progress && parsed.progress[k]) {
        mergedProgress[k] = {
          unlocked: parsed.progress[k].unlocked || 1,
          stars: parsed.progress[k].stars || {}
        };
      }
    });
    return {
      progress: mergedProgress,
      selectedTheme: parsed.selectedTheme || 0,
      settings: { ...DEFAULT_SAVE.settings, ...(parsed.settings || {}) }
    };
  } catch {
    return JSON.parse(JSON.stringify(DEFAULT_SAVE));
  }
}

function writeSave() {
  try {
    localStorage.setItem('prismQuest5in1_v1', JSON.stringify(saveData));
  } catch {}
}

function getGameStars(key) {
  return Object.values(saveData.progress[key].stars).reduce((a, b) => a + b, 0);
}

function getTotalStars() {
  return GAME_KEYS.reduce((sum, k) => sum + getGameStars(k), 0);
}

function recordLevelWin(key, lvl, earnedStars) {
  const prog = saveData.progress[key];
  const prev = prog.stars[lvl] || 0;
  if (earnedStars > prev) prog.stars[lvl] = earnedStars;
  if (lvl >= prog.unlocked && lvl < LEVELS_PER_GAME) {
    prog.unlocked = lvl + 1;
  }
  writeSave();
}

// ==================== WEB AUDIO ENGINE ====================
let audioCtx = null;
let musicInterval = null;
let chordStep = 0;

function initAudio() {
  if (!audioCtx) {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume();
  }
  startAmbientMusic();
}

function startAmbientMusic() {
  if (musicInterval) return;
  const chords = [
    [261.63, 329.63, 392.00],
    [220.00, 261.63, 329.63],
    [174.61, 220.00, 261.63],
    [196.00, 246.94, 293.66]
  ];
  musicInterval = setInterval(() => {
    if (!saveData.settings.music || !audioCtx || audioCtx.state !== 'running') return;
    const now = audioCtx.currentTime;
    const chord = chords[chordStep % chords.length];
    chordStep++;
    chord.forEach((freq) => {
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.018, now + 0.6);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + 2.6);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(now);
      osc.stop(now + 2.7);
    });
  }, 2800);
}

function playSfx(type, pitchShift = 0) {
  if (!saveData.settings.sfx || !audioCtx) return;
  const now = audioCtx.currentTime;
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.connect(gain);
  gain.connect(audioCtx.destination);

  if (type === 'select') {
    osc.type = 'sine';
    osc.frequency.setValueAtTime(520 + pitchShift * 60, now);
    osc.frequency.exponentialRampToValueAtTime(680 + pitchShift * 60, now + 0.08);
    gain.gain.setValueAtTime(0.15, now);
    gain.gain.exponentialRampToValueAtTime(0.005, now + 0.08);
    osc.start(now);
    osc.stop(now + 0.08);
  } else if (type === 'drop' || type === 'eat' || type === 'pop') {
    osc.type = 'triangle';
    const base = 360 + pitchShift * 55;
    osc.frequency.setValueAtTime(base, now);
    osc.frequency.exponentialRampToValueAtTime(base * 1.65, now + 0.13);
    gain.gain.setValueAtTime(0.19, now);
    gain.gain.exponentialRampToValueAtTime(0.005, now + 0.13);
    osc.start(now);
    osc.stop(now + 0.13);
  } else if (type === 'bounce') {
    osc.type = 'sine';
    osc.frequency.setValueAtTime(290, now);
    osc.frequency.exponentialRampToValueAtTime(420, now + 0.07);
    gain.gain.setValueAtTime(0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.005, now + 0.07);
    osc.start(now);
    osc.stop(now + 0.07);
  } else if (type === 'invalid' || type === 'crash') {
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(200, now);
    osc.frequency.linearRampToValueAtTime(85, now + 0.25);
    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.005, now + 0.25);
    osc.start(now);
    osc.stop(now + 0.25);
  } else if (type === 'completeTube') {
    osc.type = 'sine';
    osc.frequency.setValueAtTime(587.33, now);
    osc.frequency.exponentialRampToValueAtTime(880, now + 0.22);
    gain.gain.setValueAtTime(0.2, now);
    gain.gain.exponentialRampToValueAtTime(0.005, now + 0.22);
    osc.start(now);
    osc.stop(now + 0.22);
  } else if (type === 'win') {
    [523.25, 659.25, 783.99, 1046.5].forEach((f, idx) => {
      const o = audioCtx.createOscillator();
      const g = audioCtx.createGain();
      o.type = 'triangle';
      o.frequency.setValueAtTime(f, now + idx * 0.09);
      g.gain.setValueAtTime(0.18, now + idx * 0.09);
      g.gain.exponentialRampToValueAtTime(0.005, now + idx * 0.09 + 0.35);
      o.connect(g);
      g.connect(audioCtx.destination);
      o.start(now + idx * 0.09);
      o.stop(now + idx * 0.09 + 0.35);
    });
  }
}

// ==================== THEMES & GEMS ====================
const THEMES = [
  {
    name: 'Cosmic Twilight',
    reqStars: 0,
    bgTop: '#0F0C29',
    bgMid: '#241B4B',
    bgBot: '#302B63',
    accent: '#FFD166',
    snakeHead: '#00F5D4',
    snakeBody: '#00BBF9',
    tubeGlass: 'rgba(255, 255, 255, 0.11)',
    tubeBorder: 'rgba(255, 255, 255, 0.35)'
  },
  {
    name: 'Sakura Sunset',
    reqStars: 20,
    bgTop: '#2B122E',
    bgMid: '#591F46',
    bgBot: '#8A3059',
    accent: '#FF9EBB',
    snakeHead: '#FFE5EC',
    snakeBody: '#FF7096',
    tubeGlass: 'rgba(255, 230, 240, 0.13)',
    tubeBorder: 'rgba(255, 190, 215, 0.42)'
  },
  {
    name: 'Emerald Royal',
    reqStars: 45,
    bgTop: '#071E22',
    bgMid: '#123C42',
    bgBot: '#1D5B5E',
    accent: '#64DFDF',
    snakeHead: '#B5FFFC',
    snakeBody: '#06D6A0',
    tubeGlass: 'rgba(200, 255, 245, 0.11)',
    tubeBorder: 'rgba(130, 245, 230, 0.38)'
  },
  { name: 'Ocean Abyss', reqStars: 70, bgTop: '#020B1F', bgMid: '#06264A', bgBot: '#0A4A7A', accent: '#48CAE4', snakeHead: '#CAF0F8', snakeBody: '#00B4D8', tubeGlass: 'rgba(200,240,255,0.11)', tubeBorder: 'rgba(144,224,239,0.4)' },
  { name: 'Lava Forge', reqStars: 95, bgTop: '#1A0505', bgMid: '#4A0E0E', bgBot: '#8C1C13', accent: '#FFB703', snakeHead: '#FFE8A3', snakeBody: '#FB8500', tubeGlass: 'rgba(255,220,180,0.11)', tubeBorder: 'rgba(255,183,3,0.4)' },
  { name: 'Arctic Aurora', reqStars: 120, bgTop: '#06121F', bgMid: '#123A4A', bgBot: '#1F6F6B', accent: '#B8F2E6', snakeHead: '#FFFFFF', snakeBody: '#7FFFD4', tubeGlass: 'rgba(230,255,250,0.12)', tubeBorder: 'rgba(184,242,230,0.45)' },
  { name: 'Neon Synthwave', reqStars: 150, bgTop: '#0B0019', bgMid: '#2D0B4E', bgBot: '#6A0D83', accent: '#FF2A6D', snakeHead: '#05D9E8', snakeBody: '#D1F7FF', tubeGlass: 'rgba(255,200,255,0.1)', tubeBorder: 'rgba(255,42,109,0.45)' },
  { name: 'Golden Desert', reqStars: 180, bgTop: '#2B1B0E', bgMid: '#6B3E1D', bgBot: '#B5762C', accent: '#FFE066', snakeHead: '#FFF6D5', snakeBody: '#F4A259', tubeGlass: 'rgba(255,240,200,0.12)', tubeBorder: 'rgba(255,224,102,0.45)' }
];

const GEMS = [
  { main: '#FF4D6D', light: '#FF8FA3', symbol: '◆' },
  { main: '#00BBF9', light: '#72EFDD', symbol: '●' },
  { main: '#FEE440', light: '#FFF3B0', symbol: '▲' },
  { main: '#06D6A0', light: '#80FFDB', symbol: '■' },
  { main: '#9B5DE5', light: '#D8BBFF', symbol: '★' },
  { main: '#FF8500', light: '#FFB703', symbol: '✚' },
  { main: '#F15BB5', light: '#FFAFCC', symbol: '⬟' },
  { main: '#4CC9F0', light: '#BDE0FE', symbol: '✦' }
];

const GAMES_META = [
  { key: 'sort',    title: 'GEM SORT',        tag: 'Color Puzzle',  color: '#FFD166', fg: '#140E26' },
  { key: 'snake',   title: 'CRYSTAL SNAKE',   tag: 'Arcade Snake',  color: '#06D6A0', fg: '#0B1E1A' },
  { key: 'breaker', title: 'PRISM BREAKER',   tag: 'Brick Smash',   color: '#00BBF9', fg: '#071926' },
  { key: 'memory',  title: 'STARLIGHT MEMORY',tag: 'Mind Sequence', color: '#C77DFF', fg: '#1A0B2E' },
  { key: 'catcher', title: 'SKY GEM CATCHER', tag: 'Reflex Catch',  color: '#FF7096', fg: '#260A14' }
];

// ==================== SHARED NAVIGATION & EFFECTS ====================
let screen = 'MENU'; // MENU, LEVELS, THEMES, SETTINGS, PLAY, WIN, OVER
let activeGameKey = 'sort';
let activeLevelNum = 1;
let prevScreen = 'MENU';
let particles = [];
let ambientStars = [];
let animTime = 0;
let confirmReset = false;

for (let i = 0; i < 55; i++) {
  ambientStars.push({
    x: Math.random(),
    y: Math.random(),
    r: 0.7 + Math.random() * 1.8,
    phase: Math.random() * Math.PI * 2
  });
}

function spawnBurst(x, y, color, count = 18) {
  for (let i = 0; i < count; i++) {
    const ang = (Math.PI * 2 * i) / count + Math.random() * 0.3;
    const spd = 1.5 + Math.random() * 4.2;
    particles.push({
      x, y,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd - 1,
      r: 2.5 + Math.random() * 3.5,
      color,
      life: 1
    });
  }
}

function seededRandom(seed) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return function () {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function startLevelForGame(key, lvl) {
  activeGameKey = key;
  activeLevelNum = lvl;
  particles = [];
  screen = 'PLAY';
  if (key === 'sort') initSortLevel(lvl);
  else if (key === 'snake') initSnakeLevel(lvl);
  else if (key === 'breaker') initBreakerLevel(lvl);
  else if (key === 'memory') initMemoryLevel(lvl);
  else if (key === 'catcher') initCatcherLevel(lvl);
}

// ==================== GAME 1: GEM SORT ====================
const TUBE_CAP = 4;
let tubes = [], sortHistory = [], selectedTube = -1, sortMoves = 0, sortParMoves = 10, tubeRects = [], flyingGem = null;

function initSortLevel(lvl) {
  let numColors = 3, emptyTubes = 2;
  if (lvl === 1) { numColors = 2; emptyTubes = 1; }
  else if (lvl <= 3) { numColors = 3; emptyTubes = 2; }
  else if (lvl <= 7) { numColors = 4; emptyTubes = 2; }
  else if (lvl <= 11) { numColors = 5; emptyTubes = 2; }
  else { numColors = 6; emptyTubes = 2; }

  const rng = seededRandom(lvl * 9973 + 131);
  const pool = [];
  for (let c = 0; c < numColors; c++) for (let k = 0; k < TUBE_CAP; k++) pool.push(c);

  let built = [], valid = false, attempts = 0;
  while (!valid && attempts < 40) {
    attempts++;
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    built = [];
    for (let t = 0; t < numColors; t++) built.push(pool.slice(t * TUBE_CAP, (t + 1) * TUBE_CAP));
    valid = built.every((t) => !(t[0] === t[1] && t[1] === t[2] && t[2] === t[3]));
  }
  for (let e = 0; e < emptyTubes; e++) built.push([]);

  tubes = built.map((t) => [...t]);
  sortParMoves = numColors * 4 + 2;
  sortHistory = [];
  selectedTube = -1;
  sortMoves = 0;
  flyingGem = null;
}

function isTubeSolved(t) {
  return t.length === TUBE_CAP && t.every((c) => c === t[0]);
}

function canMoveTube(fromIdx, toIdx) {
  if (fromIdx === toIdx) return false;
  const src = tubes[fromIdx], dst = tubes[toIdx];
  if (src.length === 0 || dst.length >= TUBE_CAP) return false;
  if (dst.length === 0) return true;
  return src[src.length - 1] === dst[dst.length - 1];
}

function executeSortMove(fromIdx, toIdx) {
  const src = tubes[fromIdx], dst = tubes[toIdx];
  const colorIdx = src[src.length - 1];
  let count = 0;
  for (let i = src.length - 1; i >= 0; i--) {
    if (src[i] === colorIdx && dst.length + count < TUBE_CAP) count++;
    else break;
  }
  sortHistory.push(tubes.map((t) => [...t]));
  const fromRect = tubeRects[fromIdx], toRect = tubeRects[toIdx];
  for (let k = 0; k < count; k++) { src.pop(); dst.push(colorIdx); }
  sortMoves++;

  if (fromRect && toRect) {
    flyingGem = {
      colorIdx,
      sx: fromRect.x + fromRect.w / 2, sy: fromRect.y - 14,
      ex: toRect.x + toRect.w / 2, ey: toRect.y + 18,
      progress: 0
    };
  }

  if (isTubeSolved(dst)) {
    playSfx('completeTube');
    if (toRect) spawnBurst(toRect.x + toRect.w / 2, toRect.y + 20, GEMS[colorIdx].main, 22);
  } else playSfx('drop');

  if (tubes.every((t) => t.length === 0 || isTubeSolved(t))) {
    setTimeout(() => {
      const earned = sortMoves <= sortParMoves ? 3 : sortMoves <= sortParMoves + 5 ? 2 : 1;
      recordLevelWin('sort', activeLevelNum, earned);
      playSfx('win');
      screen = 'WIN';
    }, 300);
  }
}

// ==================== GAME 2: CRYSTAL SNAKE ====================
const GRID_COLS = 16, GRID_ROWS = 16;
let snake = [], snakeDir = { x: 1, y: 0 }, nextSnakeDir = { x: 1, y: 0 };
let snakeFood = { x: 10, y: 8, colorIdx: 0 }, snakeObstacles = [];
let snakeEaten = 0, snakeTarget = 5, snakeScore = 0, snakeTimer = 0, snakeElapsed = 0;

function initSnakeLevel(lvl) {
  snakeEaten = 0;
  snakeTarget = Math.min(4 + lvl, 18);
  snakeScore = 0;
  snakeElapsed = 0;
  snakeTimer = 0;
  snake = [{ x: 5, y: 8 }, { x: 4, y: 8 }, { x: 3, y: 8 }];
  snakeDir = { x: 1, y: 0 };
  nextSnakeDir = { x: 1, y: 0 };

  snakeObstacles = [];
  const wallCount = lvl === 1 ? 0 : Math.min(1 + lvl, 16);
  const rng = seededRandom(lvl * 4327 + 71);
  let tries = 0;
  while (snakeObstacles.length < wallCount && tries < 200) {
    tries++;
    const wx = Math.floor(rng() * GRID_COLS);
    const wy = Math.floor(rng() * GRID_ROWS);
    if (wy === 8 && wx >= 2 && wx <= 9) continue;
    if (!snakeObstacles.some((o) => o.x === wx && o.y === wy)) snakeObstacles.push({ x: wx, y: wy });
  }
  spawnSnakeFood();
}

function spawnSnakeFood() {
  for (let i = 0; i < 200; i++) {
    const fx = Math.floor(Math.random() * GRID_COLS);
    const fy = Math.floor(Math.random() * GRID_ROWS);
    if (!snake.some((s) => s.x === fx && s.y === fy) && !snakeObstacles.some((o) => o.x === fx && o.y === fy)) {
      snakeFood = { x: fx, y: fy, colorIdx: Math.floor(Math.random() * GEMS.length) };
      return;
    }
  }
}

function setSnakeDir(dx, dy) {
  if (dx === -snakeDir.x && dy === -snakeDir.y) return;
  nextSnakeDir = { x: dx, y: dy };
}

function getArenaRect() {
  const topSpace = 122;
  const botSpace = saveData.settings.dpad ? 148 : 24;
  const availH = Math.max(200, H - topSpace - botSpace);
  const availW = Math.max(200, W - 24);
  return { x: 12, y: topSpace, w: availW, h: availH };
}

function updateSnake(dt) {
  if (screen !== 'PLAY' || activeGameKey !== 'snake') return;
  snakeElapsed += dt;
  snakeTimer += dt;
  const interval = Math.max(0.08, 0.155 - activeLevelNum * 0.004) * (saveData.settings.fastAnim ? 0.85 : 1);
  if (snakeTimer < interval) return;
  snakeTimer = 0;

  snakeDir = nextSnakeDir;
  let nx = snake[0].x + snakeDir.x;
  let ny = snake[0].y + snakeDir.y;
  if (nx < 0) nx = GRID_COLS - 1;
  if (nx >= GRID_COLS) nx = 0;
  if (ny < 0) ny = GRID_ROWS - 1;
  if (ny >= GRID_ROWS) ny = 0;

  if (snake.some((s, i) => i > 0 && s.x === nx && s.y === ny) || snakeObstacles.some((o) => o.x === nx && o.y === ny)) {
    playSfx('crash');
    screen = 'OVER';
    return;
  }

  snake.unshift({ x: nx, y: ny });
  if (nx === snakeFood.x && ny === snakeFood.y) {
    playSfx('eat', snakeEaten);
    snakeEaten++;
    snakeScore += 10;
    const ar = getArenaRect();
    const cell = Math.floor(Math.min(ar.w / GRID_COLS, ar.h / GRID_ROWS));
    const bx = ar.x + (ar.w - cell * GRID_COLS) / 2;
    const by = ar.y + (ar.h - cell * GRID_ROWS) / 2;
    spawnBurst(bx + (nx + 0.5) * cell, by + (ny + 0.5) * cell, GEMS[snakeFood.colorIdx].main, 16);

    if (snakeEaten >= snakeTarget) {
      const earned = snakeElapsed <= snakeTarget * 3.2 ? 3 : snakeElapsed <= snakeTarget * 4.8 ? 2 : 1;
      recordLevelWin('snake', activeLevelNum, earned);
      playSfx('win');
      screen = 'WIN';
      return;
    }
    spawnSnakeFood();
  } else {
    snake.pop();
  }
}

// ==================== GAME 3: PRISM BREAKER ====================
let paddle = { x: 0, w: 96, h: 14 };
let ball = { x: 0, y: 0, vx: 0, vy: 0, r: 9 };
let bricks = [];
let breakerScore = 0;
let paddleTargetX = null;

function initBreakerLevel(lvl) {
  const ar = getArenaRect();
  breakerScore = 0;
  paddle.w = Math.max(70, Math.min(115, ar.w * 0.26));
  paddle.x = ar.x + (ar.w - paddle.w) / 2;
  paddleTargetX = null;

  const spd = (240 + lvl * 16) * (saveData.settings.fastAnim ? 1.2 : 1);
  ball = {
    x: ar.x + ar.w / 2,
    y: ar.y + ar.h - 48,
    vx: spd * 0.65,
    vy: -spd,
    r: 9
  };

  const rows = Math.min(3 + Math.floor((lvl + 1) / 3), 7);
  const cols = Math.min(5 + Math.floor(lvl / 4), 8);
  const gap = 6;
  const bw = (ar.w - gap * (cols + 1)) / cols;
  const bh = 20;
  bricks = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      bricks.push({
        x: ar.x + gap + c * (bw + gap),
        y: ar.y + 24 + r * (bh + gap),
        w: bw,
        h: bh,
        colorIdx: (r + c) % GEMS.length,
        alive: true
      });
    }
  }
}

function updateBreaker(dt) {
  if (screen !== 'PLAY' || activeGameKey !== 'breaker') return;
  const ar = getArenaRect();
  const py = ar.y + ar.h - 24;

  if (paddleTargetX !== null) {
    paddle.x += (paddleTargetX - paddle.w / 2 - paddle.x) * 0.25;
  }
  paddle.x = Math.max(ar.x, Math.min(ar.x + ar.w - paddle.w, paddle.x));

  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;

  if (ball.x - ball.r < ar.x) { ball.x = ar.x + ball.r; ball.vx = Math.abs(ball.vx); playSfx('bounce'); }
  if (ball.x + ball.r > ar.x + ar.w) { ball.x = ar.x + ar.w - ball.r; ball.vx = -Math.abs(ball.vx); playSfx('bounce'); }
  if (ball.y - ball.r < ar.y) { ball.y = ar.y + ball.r; ball.vy = Math.abs(ball.vy); playSfx('bounce'); }

  if (ball.y + ball.r > ar.y + ar.h) {
    playSfx('crash');
    screen = 'OVER';
    return;
  }

  // Paddle hit
  if (
    ball.vy > 0 &&
    ball.y + ball.r >= py &&
    ball.y - ball.r <= py + paddle.h &&
    ball.x >= paddle.x &&
    ball.x <= paddle.x + paddle.w
  ) {
    const hitOffset = ((ball.x - (paddle.x + paddle.w / 2)) / (paddle.w / 2));
    const speed = Math.hypot(ball.vx, ball.vy);
    const angle = hitOffset * 1.05;
    ball.vx = Math.sin(angle) * speed;
    ball.vy = -Math.cos(angle) * speed;
    ball.y = py - ball.r;
    playSfx('bounce');
  }

  // Brick hits
  let remaining = 0;
  for (const b of bricks) {
    if (!b.alive) continue;
    remaining++;
    if (
      ball.x + ball.r > b.x &&
      ball.x - ball.r < b.x + b.w &&
      ball.y + ball.r > b.y &&
      ball.y - ball.r < b.y + b.h
    ) {
      b.alive = false;
      remaining--;
      ball.vy = -ball.vy;
      breakerScore += 15;
      playSfx('pop', breakerScore / 15);
      spawnBurst(b.x + b.w / 2, b.y + b.h / 2, GEMS[b.colorIdx].main, 12);
      break;
    }
  }

  if (remaining === 0) {
    recordLevelWin('breaker', activeLevelNum, 3);
    playSfx('win');
    screen = 'WIN';
  }
}

// ==================== GAME 4: STARLIGHT MEMORY ====================
let memSeq = [], memPlayerIdx = 0, memPhase = 'SHOW', memShowTimer = 0, memActiveTile = -1, memRound = 1, memTargetRounds = 3;

function initMemoryLevel(lvl) {
  memRound = 1;
  memTargetRounds = Math.min(2 + Math.ceil(lvl / 3), 7);
  startMemoryRound();
}

function startMemoryRound() {
  const seqLen = memRound + 2 + Math.floor(activeLevelNum / 5);
  memSeq = [];
  for (let i = 0; i < seqLen; i++) memSeq.push(Math.floor(Math.random() * 6));
  memPlayerIdx = 0;
  memPhase = 'SHOW';
  memShowTimer = 0;
  memActiveTile = -1;
}

function updateMemory(dt) {
  if (screen !== 'PLAY' || activeGameKey !== 'memory' || memPhase !== 'SHOW') return;
  memShowTimer += dt;
  const stepDur = saveData.settings.fastAnim ? 0.36 : 0.55;
  const idx = Math.floor(memShowTimer / stepDur);
  const inStep = (memShowTimer % stepDur) / stepDur;

  if (idx < memSeq.length) {
    const nextActive = inStep < 0.68 ? memSeq[idx] : -1;
    if (nextActive !== -1 && nextActive !== memActiveTile) {
      playSfx('select', nextActive);
    }
    memActiveTile = nextActive;
  } else {
    memActiveTile = -1;
    memPhase = 'INPUT';
  }
}

function handleMemoryTileTap(tileIdx) {
  if (memPhase !== 'INPUT') return;
  memActiveTile = tileIdx;
  setTimeout(() => { if (memActiveTile === tileIdx) memActiveTile = -1; }, 180);

  if (memSeq[memPlayerIdx] === tileIdx) {
    playSfx('drop', tileIdx);
    spawnBurst(W / 2, H * 0.5, GEMS[tileIdx].main, 12);
    memPlayerIdx++;
    if (memPlayerIdx >= memSeq.length) {
      if (memRound >= memTargetRounds) {
        recordLevelWin('memory', activeLevelNum, 3);
        playSfx('win');
        screen = 'WIN';
      } else {
        memRound++;
        memPhase = 'WAIT';
        setTimeout(() => { if (screen === 'PLAY' && activeGameKey === 'memory') startMemoryRound(); }, 550);
      }
    }
  } else {
    playSfx('crash');
    screen = 'OVER';
  }
}

// ==================== GAME 5: SKY GEM CATCHER ====================
let basket = { x: 0, w: 88, h: 18 };
let basketTargetX = null;
let fallingItems = [];
let catchCount = 0, catchTarget = 10, catchSpawnTimer = 0;

function initCatcherLevel(lvl) {
  const ar = getArenaRect();
  basket.w = Math.max(72, Math.min(108, ar.w * 0.24));
  basket.x = ar.x + (ar.w - basket.w) / 2;
  basketTargetX = null;
  fallingItems = [];
  catchCount = 0;
  catchTarget = Math.min(8 + lvl * 2, 30);
  catchSpawnTimer = 0.3;
}

function updateCatcher(dt) {
  if (screen !== 'PLAY' || activeGameKey !== 'catcher') return;
  const ar = getArenaRect();
  const by = ar.y + ar.h - 28;

  if (basketTargetX !== null) {
    basket.x += (basketTargetX - basket.w / 2 - basket.x) * 0.25;
  }
  basket.x = Math.max(ar.x, Math.min(ar.x + ar.w - basket.w, basket.x));

  catchSpawnTimer -= dt;
  const spawnGap = Math.max(0.35, 0.92 - activeLevelNum * 0.035) * (saveData.settings.fastAnim ? 0.8 : 1);
  if (catchSpawnTimer <= 0) {
    catchSpawnTimer = spawnGap;
    const isHazard = activeLevelNum >= 2 && Math.random() < Math.min(0.18 + activeLevelNum * 0.015, 0.38);
    fallingItems.push({
      x: ar.x + 24 + Math.random() * Math.max(20, ar.w - 48),
      y: ar.y + 12,
      vy: (155 + activeLevelNum * 12) * (saveData.settings.fastAnim ? 1.2 : 1),
      r: 14,
      colorIdx: Math.floor(Math.random() * GEMS.length),
      isHazard
    });
  }

  for (let i = fallingItems.length - 1; i >= 0; i--) {
    const it = fallingItems[i];
    it.y += it.vy * dt;

    if (
      it.y + it.r >= by &&
      it.y - it.r <= by + basket.h &&
      it.x >= basket.x - 8 &&
      it.x <= basket.x + basket.w + 8
    ) {
      fallingItems.splice(i, 1);
      if (it.isHazard) {
        playSfx('crash');
        screen = 'OVER';
        return;
      }
      catchCount++;
      playSfx('eat', catchCount);
      spawnBurst(it.x, by, GEMS[it.colorIdx].main, 14);
      if (catchCount >= catchTarget) {
        recordLevelWin('catcher', activeLevelNum, 3);
        playSfx('win');
        screen = 'WIN';
        return;
      }
      continue;
    }

    if (it.y - it.r > ar.y + ar.h) {
      fallingItems.splice(i, 1);
    }
  }
}

// ==================== UI DRAWING ====================
let uiButtons = [];
function registerBtn(id, x, y, w, h, onClick) {
  uiButtons.push({ id, x, y, w, h, onClick });
}

function drawRoundedRect(x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

function drawPillButton(id, text, cx, cy, w, h, bg, fg, onClick, subtext = '') {
  const x = cx - w / 2, y = cy - h / 2;
  registerBtn(id, x, y, w, h, onClick);

  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  drawRoundedRect(x + 3, y + 9, w - 6, h, h / 2);
  ctx.fill();
  ctx.fillStyle = bg.startsWith('#') ? shade(bg, 0.55) : 'rgba(0,0,0,0.38)';
  drawRoundedRect(x, y + 5, w, h, h / 2);
  ctx.fill();

  ctx.fillStyle = bg;
  drawRoundedRect(x, y, w, h, h / 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  drawRoundedRect(x + 6, y + 3, w - 12, h * 0.4, h / 4);
  ctx.fill();

  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 1.4;
  ctx.stroke();

  ctx.fillStyle = fg;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (subtext) {
    ctx.font = 'bold 16px sans-serif';
    ctx.fillText(text, cx, cy - 8);
    ctx.font = '12px sans-serif';
    ctx.globalAlpha = 0.85;
    ctx.fillText(subtext, cx, cy + 10);
    ctx.globalAlpha = 1;
  } else {
    ctx.font = 'bold 16px sans-serif';
    ctx.fillText(text, cx, cy + 1);
  }
}

function drawGemUnit(cx, cy, radius, colorIdx) {
  const gem = GEMS[colorIdx % GEMS.length];
  const grad = ctx.createRadialGradient(cx - radius * 0.3, cy - radius * 0.3, radius * 0.1, cx, cy, radius);
  grad.addColorStop(0, gem.light);
  grad.addColorStop(0.55, gem.main);
  grad.addColorStop(1, '#120C24');

  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath();
  ctx.ellipse(cx + radius * 0.15, cy + radius * 1.05, radius * 0.85, radius * 0.25, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = 'rgba(255,255,255,0.45)';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.beginPath();
  ctx.ellipse(cx - radius * 0.35, cy - radius * 0.42, radius * 0.28, radius * 0.16, -0.6, 0, Math.PI * 2);
  ctx.fill();

  if (saveData.settings.symbols) {
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `bold ${Math.round(radius * 0.9)}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(gem.symbol, cx, cy + 1);
  }
}

function drawBackground(theme) {
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, theme.bgTop);
  grad.addColorStop(0.55, theme.bgMid);
  grad.addColorStop(1, theme.bgBot);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  for (const s of ambientStars) {
    const alpha = 0.25 + 0.55 * (0.5 + 0.5 * Math.sin(animTime * 1.4 + s.phase));
    ctx.fillStyle = `rgba(255, 255, 255, ${alpha.toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(s.x * W, s.y * H, s.r, 0, Math.PI * 2);
    ctx.fill();
  }
  const hz = H * 0.62, a = screen === 'PLAY' ? 0.07 : 0.22;
  ctx.save(); ctx.strokeStyle = theme.accent; ctx.lineWidth = 1; ctx.globalAlpha = a;
  for (let i = -12; i <= 12; i++) { ctx.beginPath(); ctx.moveTo(W / 2 + i * W * 0.03, hz); ctx.lineTo(W / 2 + i * W * 0.32, H); ctx.stroke(); }
  const off = (animTime * 0.25) % 1;
  for (let j = 0; j < 10; j++) { const t = (j + off) / 10, yy = hz + (H - hz) * t * t; ctx.globalAlpha = a * t; ctx.beginPath(); ctx.moveTo(0, yy); ctx.lineTo(W, yy); ctx.stroke(); }
  ctx.restore();
}

function shade(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  return 'rgb(' + [n >> 16, (n >> 8) & 255, n & 255].map((v) => Math.max(0, Math.min(255, Math.round(v * f)))).join(',') + ')';
}

function drawCrystal3D(cx, cy, size, color, spin) {
  const V = [[0, -1.4, 0], [0, 1.4, 0], [1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1]];
  const F = [[0, 2, 4], [0, 4, 3], [0, 3, 5], [0, 5, 2], [1, 4, 2], [1, 3, 4], [1, 5, 3], [1, 2, 5]];
  const ry = animTime * 0.9 + spin, rx = 0.35, cyR = Math.cos(ry), syR = Math.sin(ry), cxR = Math.cos(rx), sxR = Math.sin(rx);
  const P = V.map(([x, y, z]) => { const x1 = x * cyR + z * syR, z1 = -x * syR + z * cyR; return [x1, y * cxR - z1 * sxR, y * sxR + z1 * cxR]; });
  const faces = F.map((f) => {
    const [a, b, c] = f.map((k) => P[k]);
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const len = Math.hypot(...n) || 1;
    return { pts: [a, b, c], z: (a[2] + b[2] + c[2]) / 3, light: (n[0] * -0.4 + n[1] * -0.6 + n[2] * -0.7) / len };
  }).sort((p, q) => q.z - p.z);
  for (const f of faces) {
    ctx.fillStyle = shade(color, 0.45 + Math.max(0, f.light) * 0.9);
    ctx.beginPath();
    f.pts.forEach(([x, y], k) => (k ? ctx.lineTo : ctx.moveTo).call(ctx, cx + x * size, cy + y * size));
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.lineWidth = 0.8; ctx.stroke();
  }
}

function draw3DText(text, x, y, size, color, depth) {
  ctx.font = `900 ${size}px 'Segoe UI', system-ui, sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (let d = depth; d > 0; d--) { ctx.fillStyle = `rgba(0,0,0,${0.15 + d * 0.05})`; ctx.fillText(text, x, y + d); }
  ctx.fillStyle = color; ctx.fillText(text, x, y);
}

function drawHeaderBar(title, showBack, backTarget) {
  const theme = THEMES[saveData.selectedTheme];
  if (showBack) {
    drawPillButton('back', '← Back', 60, 32, 88, 36, 'rgba(255,255,255,0.14)', '#FFFFFF', () => {
      playSfx('select');
      confirmReset = false;
      screen = backTarget;
    });
  }
  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 20px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, W / 2, 32);

  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  drawRoundedRect(W - 104, 14, 88, 36, 18);
  ctx.fill();
  ctx.fillStyle = theme.accent;
  ctx.font = 'bold 15px sans-serif';
  ctx.fillText(`★ ${getTotalStars()}`, W - 60, 33);
}

// ==================== SCREENS ====================
function renderMenu() {
  const theme = THEMES[saveData.selectedTheme];
  const cxOff = Math.min(160, W * 0.42), bobC = Math.sin(animTime * 1.6) * 3;
  drawCrystal3D(W / 2 - cxOff, 50 + bobC, Math.min(18, W * 0.045), theme.accent, 0);
  drawCrystal3D(W / 2 + cxOff, 50 - bobC, Math.min(18, W * 0.045), theme.snakeBody, 1.5);
  draw3DText('PRISM QUEST', W / 2, 54, Math.min(48, W * 0.11), theme.accent, 7);
  ctx.font = 'bold 13px sans-serif'; ctx.fillStyle = 'rgba(255,255,255,0.78)';
  ctx.fillText(`★ ${getTotalStars()} / ${LEVELS_PER_GAME * 15}   •   5 Games   •   75 Levels`, W / 2, 92);
  const cardW = Math.min(390, W * 0.9), x = (W - cardW) / 2, gap = 14, depth = 7, top = 114;
  const cardH = Math.max(58, Math.min(96, (H - top - 84 - gap * 4) / 5 - depth));
  GAMES_META.forEach((gm, idx) => {
    const y = top + idx * (cardH + depth + gap) + Math.sin(animTime * 1.2 + idx * 1.1) * 2;
    const stars = getGameStars(gm.key), unlocked = saveData.progress[gm.key].unlocked;
    registerBtn(`game_${gm.key}`, x, y, cardW, cardH + depth, () => {
      initAudio(); playSfx('select', idx); activeGameKey = gm.key; screen = 'LEVELS';
    });
    ctx.fillStyle = 'rgba(0,0,0,0.35)'; drawRoundedRect(x + 6, y + depth + 6, cardW - 12, cardH, 22); ctx.fill();
    ctx.fillStyle = shade(gm.color, 0.55); drawRoundedRect(x, y + depth, cardW, cardH, 22); ctx.fill();
    const g = ctx.createLinearGradient(0, y, 0, y + cardH);
    g.addColorStop(0, shade(gm.color, 1.15)); g.addColorStop(1, shade(gm.color, 0.82));
    ctx.fillStyle = g; drawRoundedRect(x, y, cardW, cardH, 22); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.22)'; drawRoundedRect(x + 8, y + 5, cardW - 16, cardH * 0.36, 16); ctx.fill();
    const ir = cardH * 0.3, ix = x + 20 + ir, iy = y + cardH / 2;
    ctx.fillStyle = 'rgba(0,0,0,0.22)'; ctx.beginPath(); ctx.arc(ix, iy, ir + 7, 0, Math.PI * 2); ctx.fill();
    drawGemUnit(ix, iy + Math.sin(animTime * 2 + idx) * 1.5, ir, [2, 3, 1, 4, 6][idx]);
    const tx = ix + ir + 18, bw = Math.max(40, x + cardW - 70 - tx);
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillStyle = gm.fg;
    ctx.font = `900 ${Math.min(19, cardW * 0.05)}px sans-serif`; ctx.fillText(gm.title, tx, iy - cardH * 0.2);
    ctx.font = '600 12px sans-serif'; ctx.globalAlpha = 0.8;
    ctx.fillText(`${gm.tag}  •  Lvl ${unlocked}/15  •  ★ ${stars}`, tx, iy + 2); ctx.globalAlpha = 1;
    ctx.fillStyle = 'rgba(0,0,0,0.22)'; drawRoundedRect(tx, iy + cardH * 0.2, bw, 7, 4); ctx.fill();
    if (stars > 0) { ctx.fillStyle = gm.fg; drawRoundedRect(tx, iy + cardH * 0.2, Math.max(7, bw * stars / 45), 7, 4); ctx.fill(); }
    const px = x + cardW - 34;
    ctx.fillStyle = gm.fg; ctx.beginPath(); ctx.arc(px, iy, 19, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = gm.color; ctx.beginPath(); ctx.moveTo(px - 5, iy - 8); ctx.lineTo(px + 9, iy); ctx.lineTo(px - 5, iy + 8); ctx.fill();
  });
  const bw = cardW * 0.48, by = H - 44;
  drawPillButton('themes_btn', '🎨 THEMES', W / 2 - cardW * 0.26, by, bw, 48, 'rgba(255,255,255,0.16)', '#FFFFFF', () => {
    initAudio(); playSfx('select'); screen = 'THEMES';
  });
  drawPillButton('settings_btn', '⚙️ SETTINGS', W / 2 + cardW * 0.26, by, bw, 48, 'rgba(255,255,255,0.16)', '#FFFFFF', () => {
    initAudio(); playSfx('select'); prevScreen = 'MENU'; screen = 'SETTINGS';
  });
}

function renderLevels() {
  const theme = THEMES[saveData.selectedTheme];
  const meta = GAMES_META.find((g) => g.key === activeGameKey) || GAMES_META[0];
  const prog = saveData.progress[activeGameKey];
  drawHeaderBar(`${meta.title} LEVELS`, true, 'MENU');

  const cols = 3;
  const rows = Math.ceil(LEVELS_PER_GAME / cols);
  const gap = 12;
  const gridW = Math.min(330, W * 0.86);
  const cellW = (gridW - gap * (cols - 1)) / cols;
  const cellH = Math.min(72, (H - 115 - gap * (rows - 1)) / rows);
  const startX = (W - gridW) / 2;
  const startY = 76;

  for (let i = 0; i < LEVELS_PER_GAME; i++) {
    const lvl = i + 1;
    const r = Math.floor(i / cols), c = i % cols;
    const x = startX + c * (cellW + gap);
    const y = startY + r * (cellH + gap);
    const unlocked = lvl <= prog.unlocked;
    const earned = prog.stars[lvl] || 0;

    if (unlocked) {
      registerBtn(`lvl_${lvl}`, x, y, cellW, cellH, () => {
        playSfx('select');
        startLevelForGame(activeGameKey, lvl);
      });
    }

    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    drawRoundedRect(x, y + 5, cellW, cellH, 14);
    ctx.fill();
    ctx.fillStyle = unlocked ? (earned > 0 ? 'rgba(255,209,102,0.22)' : 'rgba(255,255,255,0.16)') : 'rgba(255,255,255,0.05)';
    drawRoundedRect(x, y, cellW, cellH, 14);
    ctx.fill();
    ctx.strokeStyle = lvl === prog.unlocked ? theme.accent : 'rgba(255,255,255,0.2)';
    ctx.lineWidth = lvl === prog.unlocked ? 2 : 1;
    ctx.stroke();

    ctx.fillStyle = unlocked ? '#FFFFFF' : 'rgba(255,255,255,0.32)';
    ctx.font = 'bold 18px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(unlocked ? String(lvl) : '🔒', x + cellW / 2, y + cellH * 0.42);

    if (unlocked) {
      ctx.fillStyle = earned > 0 ? theme.accent : 'rgba(255,255,255,0.4)';
      ctx.font = '12px sans-serif';
      ctx.fillText('★'.repeat(earned) + '☆'.repeat(3 - earned), x + cellW / 2, y + cellH * 0.76);
    }
  }
}

function renderThemes() {
  const totalStars = getTotalStars();
  drawHeaderBar('THEMES & SKINS', true, 'MENU');
  const cardW = Math.min(340, W * 0.86), cardH = Math.min(100, (H - 90) / THEMES.length - 10), startY = 76 + cardH / 2;

  THEMES.forEach((t, idx) => {
    const cy = startY + idx * (cardH + 10);
    const x = W / 2 - cardW / 2, y = cy - cardH / 2;
    const unlocked = totalStars >= t.reqStars;
    const active = saveData.selectedTheme === idx;

    registerBtn(`theme_${idx}`, x, y, cardW, cardH, () => {
      if (unlocked) { saveData.selectedTheme = idx; writeSave(); playSfx('completeTube'); }
      else playSfx('invalid');
    });

    ctx.fillStyle = shade(t.bgTop, 0.6);
    drawRoundedRect(x, y + 6, cardW, cardH, 18);
    ctx.fill();
    const g = ctx.createLinearGradient(x, y, x + cardW, y + cardH);
    g.addColorStop(0, t.bgTop); g.addColorStop(1, t.bgBot);
    ctx.fillStyle = g;
    drawRoundedRect(x, y, cardW, cardH, 18);
    ctx.fill();
    ctx.strokeStyle = active ? t.accent : 'rgba(255,255,255,0.28)';
    ctx.lineWidth = active ? 3 : 1.5;
    ctx.stroke();

    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 19px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(t.name, x + 22, cy - 13);
    ctx.fillStyle = unlocked ? t.accent : '#CBD5E1';
    ctx.font = '14px sans-serif';
    ctx.fillText(active ? '✓ Equipped' : unlocked ? 'Tap to Equip' : `Requires ★ ${t.reqStars} Stars`, x + 22, cy + 16);
  });
}

function renderSettings() {
  const theme = THEMES[saveData.selectedTheme];
  drawHeaderBar('SETTINGS', true, prevScreen);

  const items = [
    { key: 'sfx', label: 'Sound Effects (SFX)', val: saveData.settings.sfx },
    { key: 'music', label: 'Ambient Music', val: saveData.settings.music },
    { key: 'fastAnim', label: 'Fast Speed Mode', val: saveData.settings.fastAnim },
    { key: 'symbols', label: 'Gem Symbols Assist', val: saveData.settings.symbols },
    { key: 'dpad', label: 'Snake On-Screen D-Pad', val: saveData.settings.dpad }
  ];

  const rowW = Math.min(360, W * 0.88), rowH = 48, startY = H * 0.21;
  items.forEach((item, idx) => {
    const cy = startY + idx * 60;
    const x = W / 2 - rowW / 2, y = cy - rowH / 2;
    registerBtn(`set_${item.key}`, x, y, rowW, rowH, () => {
      initAudio();
      saveData.settings[item.key] = !saveData.settings[item.key];
      writeSave();
      playSfx('select');
    });

    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    drawRoundedRect(x, y, rowW, rowH, 14);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 15px sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(item.label, x + 16, cy);

    const pillW = 58, pillH = 28, px = x + rowW - pillW - 14, py = cy - pillH / 2;
    ctx.fillStyle = item.val ? theme.accent : 'rgba(255,255,255,0.22)';
    drawRoundedRect(px, py, pillW, pillH, 14);
    ctx.fill();
    ctx.fillStyle = item.val ? '#140E26' : '#FFFFFF';
    ctx.font = 'bold 12px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(item.val ? 'ON' : 'OFF', px + pillW / 2, cy + 1);
  });

  drawPillButton('reset_prog', confirmReset ? 'TAP AGAIN TO CONFIRM RESET' : 'RESET ALL PROGRESS', W / 2, startY + items.length * 60 + 20, rowW, 46, confirmReset ? '#EF4444' : 'rgba(239,68,68,0.24)', '#FFFFFF', () => {
    if (!confirmReset) { confirmReset = true; playSfx('invalid'); }
    else { saveData = JSON.parse(JSON.stringify(DEFAULT_SAVE)); writeSave(); confirmReset = false; playSfx('select'); }
  });
}

function drawTopPlayBar(statusLine) {
  const theme = THEMES[saveData.selectedTheme];
  const meta = GAMES_META.find((g) => g.key === activeGameKey);

  drawPillButton('menu_btn', '☰', 36, 32, 44, 38, 'rgba(255,255,255,0.14)', '#FFFFFF', () => { playSfx('select'); screen = 'MENU'; });
  drawPillButton('lvl_list_btn', 'Levels', 86, 32, 64, 38, 'rgba(255,255,255,0.14)', '#FFFFFF', () => { playSfx('select'); screen = 'LEVELS'; });
  drawPillButton('restart_btn', '↻', 136, 32, 42, 38, 'rgba(255,255,255,0.14)', '#FFFFFF', () => { playSfx('select'); startLevelForGame(activeGameKey, activeLevelNum); });
  drawPillButton('gear_btn', '⚙', W - 36, 32, 44, 38, 'rgba(255,255,255,0.14)', '#FFFFFF', () => { playSfx('select'); prevScreen = 'PLAY'; screen = 'SETTINGS'; });

  ctx.fillStyle = meta ? meta.color : theme.accent;
  ctx.font = 'bold 19px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`${meta ? meta.title : ''} • LVL ${activeLevelNum}`, W / 2, 78);

  ctx.fillStyle = 'rgba(255,255,255,0.82)';
  ctx.font = '14px sans-serif';
  ctx.fillText(statusLine, W / 2, 102);
}

function renderSortPlay() {
  drawTopPlayBar(`Moves: ${sortMoves}  •  3★ Target: ≤ ${sortParMoves}`);
  drawPillButton('undo_btn', '↩ Undo', W - 88, 78, 74, 32, 'rgba(255,255,255,0.14)', '#FFFFFF', () => {
    if (sortHistory.length === 0 || flyingGem) return;
    tubes = sortHistory.pop(); selectedTube = -1; sortMoves = Math.max(0, sortMoves - 1); playSfx('select');
  });

  const theme = THEMES[saveData.selectedTheme];
  const total = tubes.length;
  const row1 = total <= 4 ? total : Math.ceil(total / 2);
  const rows = total - row1 > 0 ? [row1, total - row1] : [row1];
  const maxCols = Math.max(...rows);
  const gapX = Math.min(22, Math.max(10, W * 0.03));
  const tubeW = Math.min(60, Math.max(38, (W - 32 - gapX * (maxCols - 1)) / maxCols));
  const tubeH = Math.min(195, Math.max(135, (H - 190) / rows.length));
  const gemR = Math.min(tubeW * 0.37, (tubeH - 24) / (TUBE_CAP * 2.15));

  tubeRects = [];
  let idxCounter = 0;
  rows.forEach((cnt, rIdx) => {
    const rowW = cnt * tubeW + (cnt - 1) * gapX;
    const startX = (W - rowW) / 2;
    const cy = rows.length === 1 ? H * 0.54 : H * (0.38 + rIdx * 0.34);
    const topY = cy - tubeH / 2;

    for (let c = 0; c < cnt; c++) {
      const idx = idxCounter++;
      const tx = startX + c * (tubeW + gapX);
      const isSel = selectedTube === idx;
      const ty = topY + (isSel ? -16 : 0);
      tubeRects[idx] = { x: tx, y: topY, w: tubeW, h: tubeH };

      registerBtn(`tube_${idx}`, tx - 6, topY - 22, tubeW + 12, tubeH + 28, () => {
        initAudio();
        if (flyingGem) return;
        if (selectedTube === -1) {
          if (tubes[idx].length > 0) { selectedTube = idx; playSfx('select'); }
          else playSfx('invalid');
        } else if (selectedTube === idx) {
          selectedTube = -1; playSfx('select');
        } else if (canMoveTube(selectedTube, idx)) {
          const from = selectedTube; selectedTube = -1; executeSortMove(from, idx);
        } else if (tubes[idx].length > 0) {
          selectedTube = idx; playSfx('select');
        } else {
          selectedTube = -1; playSfx('invalid');
        }
      });

      ctx.fillStyle = theme.tubeGlass;
      drawRoundedRect(tx, ty, tubeW, tubeH, tubeW / 2);
      ctx.fill();
      ctx.strokeStyle = isSel ? theme.accent : isTubeSolved(tubes[idx]) ? '#06D6A0' : theme.tubeBorder;
      ctx.lineWidth = isSel || isTubeSolved(tubes[idx]) ? 3 : 1.8;
      ctx.stroke();

      const slotH = (tubeH - 22) / TUBE_CAP;
      tubes[idx].forEach((colIdx, sIdx) => {
        const lift = isSel && sIdx === tubes[idx].length - 1 ? 14 : 0;
        drawGemUnit(tx + tubeW / 2, ty + tubeH - 14 - slotH * (sIdx + 0.5) - lift, gemR, colIdx);
      });
    }
  });

  if (flyingGem) {
    flyingGem.progress += saveData.settings.fastAnim ? 0.22 : 0.12;
    const t = Math.min(1, flyingGem.progress);
    drawGemUnit(flyingGem.sx + (flyingGem.ex - flyingGem.sx) * t, flyingGem.sy + (flyingGem.ey - flyingGem.sy) * t + Math.sin(t * Math.PI) * -50, 15, flyingGem.colorIdx);
    if (t >= 1) flyingGem = null;
  }
}

function renderSnakePlay() {
  drawTopPlayBar(`Gems: ${snakeEaten} / ${snakeTarget}  •  Score: ${snakeScore}`);
  const theme = THEMES[saveData.selectedTheme];
  const ar = getArenaRect();
  const cell = Math.floor(Math.min(ar.w / GRID_COLS, ar.h / GRID_ROWS));
  const bw = cell * GRID_COLS, bh = cell * GRID_ROWS;
  const bx = ar.x + (ar.w - bw) / 2, by = ar.y + (ar.h - bh) / 2;

  ctx.fillStyle = 'rgba(10,8,26,0.55)';
  drawRoundedRect(bx - 3, by - 3, bw + 6, bh + 6, 12);
  ctx.fill();
  ctx.strokeStyle = theme.tubeBorder;
  ctx.lineWidth = 2;
  ctx.stroke();

  for (const obs of snakeObstacles) {
    ctx.fillStyle = '#EF4444';
    drawRoundedRect(bx + obs.x * cell + 2, by + obs.y * cell + 2, cell - 4, cell - 4, 4);
    ctx.fill();
  }

  drawGemUnit(bx + (snakeFood.x + 0.5) * cell, by + (snakeFood.y + 0.5) * cell, cell * 0.38 + Math.sin(animTime * 5) * 1.4, snakeFood.colorIdx);

  for (let i = snake.length - 1; i >= 0; i--) {
    const seg = snake[i];
    ctx.fillStyle = i === 0 ? theme.snakeHead : theme.snakeBody;
    ctx.globalAlpha = i === 0 ? 1 : Math.max(0.45, 1 - i * 0.03);
    drawRoundedRect(bx + seg.x * cell + 1.5, by + seg.y * cell + 1.5, cell - 3, cell - 3, i === 0 ? 7 : 5);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  if (saveData.settings.dpad) {
    const cy = H - 72, cx = W / 2, s = 42, off = 46;
    drawPillButton('dp_u', '▲', cx, cy - off * 0.72, s, s, 'rgba(255,255,255,0.16)', '#FFFFFF', () => setSnakeDir(0, -1));
    drawPillButton('dp_d', '▼', cx, cy + off * 0.72, s, s, 'rgba(255,255,255,0.16)', '#FFFFFF', () => setSnakeDir(0, 1));
    drawPillButton('dp_l', '◀', cx - off * 1.12, cy, s, s, 'rgba(255,255,255,0.16)', '#FFFFFF', () => setSnakeDir(-1, 0));
    drawPillButton('dp_r', '▶', cx + off * 1.12, cy, s, s, 'rgba(255,255,255,0.16)', '#FFFFFF', () => setSnakeDir(1, 0));
  }
}

function renderBreakerPlay() {
  drawTopPlayBar(`Score: ${breakerScore}  •  Drag or Move to aim paddle`);
  const theme = THEMES[saveData.selectedTheme];
  const ar = getArenaRect();
  const py = ar.y + ar.h - 24;

  ctx.fillStyle = 'rgba(10,8,26,0.5)';
  drawRoundedRect(ar.x, ar.y, ar.w, ar.h, 14);
  ctx.fill();
  ctx.strokeStyle = theme.tubeBorder;
  ctx.lineWidth = 2;
  ctx.stroke();

  for (const b of bricks) {
    if (!b.alive) continue;
    ctx.fillStyle = GEMS[b.colorIdx].main;
    drawRoundedRect(b.x, b.y, b.w, b.h, 6);
    ctx.fill();
  }

  ctx.fillStyle = theme.accent;
  drawRoundedRect(paddle.x, py, paddle.w, paddle.h, 7);
  ctx.fill();

  drawGemUnit(ball.x, ball.y, ball.r, 1);
}

function renderMemoryPlay() {
  const hint = memPhase === 'SHOW' ? 'Watch the glowing gems...' : memPhase === 'INPUT' ? 'Repeat the sequence!' : 'Get ready...';
  drawTopPlayBar(`Round ${memRound} / ${memTargetRounds}  •  ${hint}`);
  const ar = getArenaRect();
  const cols = 3, rows = 2, gap = 14;
  const gridW = Math.min(320, ar.w - 20);
  const tileW = (gridW - gap * (cols - 1)) / cols;
  const tileH = Math.min(115, (ar.h - 40 - gap) / rows);
  const startX = (W - gridW) / 2;
  const startY = ar.y + (ar.h - (rows * tileH + gap)) / 2;

  for (let i = 0; i < 6; i++) {
    const r = Math.floor(i / cols), c = i % cols;
    const x = startX + c * (tileW + gap);
    const y = startY + r * (tileH + gap);
    const lit = memActiveTile === i;

    registerBtn(`mem_${i}`, x, y, tileW, tileH, () => {
      initAudio();
      handleMemoryTileTap(i);
    });

    ctx.fillStyle = lit ? GEMS[i].light : 'rgba(255,255,255,0.12)';
    drawRoundedRect(x, y, tileW, tileH, 18);
    ctx.fill();
    ctx.strokeStyle = GEMS[i].main;
    ctx.lineWidth = lit ? 4 : 2;
    ctx.stroke();

    drawGemUnit(x + tileW / 2, y + tileH / 2, Math.min(tileW, tileH) * 0.28, i);
  }
}

function renderCatcherPlay() {
  drawTopPlayBar(`Caught: ${catchCount} / ${catchTarget}  •  Avoid red bombs!`);
  const theme = THEMES[saveData.selectedTheme];
  const ar = getArenaRect();
  const by = ar.y + ar.h - 28;

  ctx.fillStyle = 'rgba(10,8,26,0.5)';
  drawRoundedRect(ar.x, ar.y, ar.w, ar.h, 14);
  ctx.fill();
  ctx.strokeStyle = theme.tubeBorder;
  ctx.lineWidth = 2;
  ctx.stroke();

  for (const it of fallingItems) {
    if (it.isHazard) {
      ctx.fillStyle = '#EF4444';
      ctx.beginPath();
      ctx.arc(it.x, it.y, it.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 14px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('✕', it.x, it.y + 1);
    } else {
      drawGemUnit(it.x, it.y, it.r, it.colorIdx);
    }
  }

  ctx.fillStyle = theme.accent;
  drawRoundedRect(basket.x, by, basket.w, basket.h, 9);
  ctx.fill();
}

function renderEndScreen(isWin) {
  if (activeGameKey === 'sort') renderSortPlay();
  else if (activeGameKey === 'snake') renderSnakePlay();
  else if (activeGameKey === 'breaker') renderBreakerPlay();
  else if (activeGameKey === 'memory') renderMemoryPlay();
  else if (activeGameKey === 'catcher') renderCatcherPlay();

  const theme = THEMES[saveData.selectedTheme];
  ctx.fillStyle = 'rgba(10,7,22,0.82)';
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';

  const btnW = Math.min(240, W * 0.72);
  if (isWin) {
    const earned = saveData.progress[activeGameKey].stars[activeLevelNum] || 3;
    ctx.fillStyle = theme.accent;
    ctx.font = 'bold 34px sans-serif';
    ctx.fillText(`LEVEL ${activeLevelNum} CLEARED!`, W / 2, H * 0.28);
    ctx.font = '44px sans-serif';
    ctx.fillText('★'.repeat(earned) + '☆'.repeat(3 - earned), W / 2, H * 0.39);

    if (activeLevelNum < LEVELS_PER_GAME) {
      drawPillButton('next_l', 'NEXT LEVEL →', W / 2, H * 0.53, btnW, 52, theme.accent, '#140E26', () => {
        playSfx('select');
        startLevelForGame(activeGameKey, activeLevelNum + 1);
      });
    }
    drawPillButton('all_l', 'LEVEL SELECT', W / 2, H * 0.64, btnW, 48, 'rgba(255,255,255,0.16)', '#FFFFFF', () => {
      playSfx('select'); screen = 'LEVELS';
    });
  } else {
    ctx.fillStyle = '#FF4D6D';
    ctx.font = 'bold 34px sans-serif';
    ctx.fillText('TRY AGAIN!', W / 2, H * 0.31);
    drawPillButton('retry_l', 'REPLAY LEVEL', W / 2, H * 0.48, btnW, 52, '#06D6A0', '#0B1E1A', () => {
      playSfx('select'); startLevelForGame(activeGameKey, activeLevelNum);
    });
    drawPillButton('menu_l', 'MAIN MENU', W / 2, H * 0.59, btnW, 48, 'rgba(255,255,255,0.16)', '#FFFFFF', () => {
      playSfx('select'); screen = 'MENU';
    });
  }
}

// ==================== INPUTS ====================
let touchStartX = 0, touchStartY = 0;

function updatePaddleOrBasket(clientX) {
  const rect = canvas.getBoundingClientRect();
  const x = clientX - rect.left;
  if (activeGameKey === 'breaker') paddleTargetX = x;
  if (activeGameKey === 'catcher') basketTargetX = x;
}

function handlePointer(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  const x = clientX - rect.left, y = clientY - rect.top;
  for (let i = uiButtons.length - 1; i >= 0; i--) {
    const b = uiButtons[i];
    if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) {
      b.onClick();
      return true;
    }
  }
  return false;
}

canvas.addEventListener('mousedown', (e) => {
  handlePointer(e.clientX, e.clientY);
  if (screen === 'PLAY') updatePaddleOrBasket(e.clientX);
});

canvas.addEventListener('mousemove', (e) => {
  if (screen === 'PLAY') updatePaddleOrBasket(e.clientX);
});

canvas.addEventListener('touchstart', (e) => {
  e.preventDefault();
  if (e.touches && e.touches[0]) {
    touchStartX = e.touches[0].clientX;
    touchStartY = e.touches[0].clientY;
    handlePointer(touchStartX, touchStartY);
    if (screen === 'PLAY') updatePaddleOrBasket(touchStartX);
  }
}, { passive: false });

canvas.addEventListener('touchmove', (e) => {
  if (screen === 'PLAY' && e.touches && e.touches[0]) {
    updatePaddleOrBasket(e.touches[0].clientX);
  }
}, { passive: false });

canvas.addEventListener('touchend', (e) => {
  if (screen === 'PLAY' && activeGameKey === 'snake' && e.changedTouches && e.changedTouches[0]) {
    const dx = e.changedTouches[0].clientX - touchStartX;
    const dy = e.changedTouches[0].clientY - touchStartY;
    if (Math.max(Math.abs(dx), Math.abs(dy)) > 24) {
      if (Math.abs(dx) > Math.abs(dy)) setSnakeDir(dx > 0 ? 1 : -1, 0);
      else setSnakeDir(0, dy > 0 ? 1 : -1);
    }
  }
});

window.addEventListener('keydown', (e) => {
  if (screen !== 'PLAY') return;
  if (activeGameKey === 'snake') {
    if (e.code === 'ArrowUp' || e.code === 'KeyW') { e.preventDefault(); setSnakeDir(0, -1); }
    else if (e.code === 'ArrowDown' || e.code === 'KeyS') { e.preventDefault(); setSnakeDir(0, 1); }
    else if (e.code === 'ArrowLeft' || e.code === 'KeyA') { e.preventDefault(); setSnakeDir(-1, 0); }
    else if (e.code === 'ArrowRight' || e.code === 'KeyD') { e.preventDefault(); setSnakeDir(1, 0); }
  } else if (activeGameKey === 'breaker' || activeGameKey === 'catcher') {
    const step = 36;
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
      if (activeGameKey === 'breaker') paddleTargetX = (paddle.x + paddle.w / 2) - step;
      else basketTargetX = (basket.x + basket.w / 2) - step;
    } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
      if (activeGameKey === 'breaker') paddleTargetX = (paddle.x + paddle.w / 2) + step;
      else basketTargetX = (basket.x + basket.w / 2) + step;
    }
  }
});

// ==================== MAIN LOOP ====================
let lastTime = performance.now();
let pageHidden = false;
document.addEventListener('visibilitychange', () => {
  pageHidden = document.hidden;
  if (audioCtx) { if (pageHidden) audioCtx.suspend(); else audioCtx.resume(); }
  lastTime = performance.now();
});
function frame(now) {
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  animTime += dt * 1.8;
  uiButtons = [];

  if (screen === 'PLAY' && !pageHidden) {
    if (activeGameKey === 'snake') updateSnake(dt);
    else if (activeGameKey === 'breaker') updateBreaker(dt);
    else if (activeGameKey === 'memory') updateMemory(dt);
    else if (activeGameKey === 'catcher') updateCatcher(dt);
  }

  const theme = THEMES[saveData.selectedTheme];
  drawBackground(theme);

  if (screen === 'MENU') renderMenu();
  else if (screen === 'LEVELS') renderLevels();
  else if (screen === 'THEMES') renderThemes();
  else if (screen === 'SETTINGS') renderSettings();
  else if (screen === 'PLAY') {
    if (activeGameKey === 'sort') renderSortPlay();
    else if (activeGameKey === 'snake') renderSnakePlay();
    else if (activeGameKey === 'breaker') renderBreakerPlay();
    else if (activeGameKey === 'memory') renderMemoryPlay();
    else if (activeGameKey === 'catcher') renderCatcherPlay();
  } else if (screen === 'WIN' || screen === 'OVER') {
    renderEndScreen(screen === 'WIN');
  }

  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.x += p.vx; p.y += p.vy; p.vy += 0.14; p.life -= 0.025;
    if (p.life <= 0) { particles.splice(i, 1); continue; }
    ctx.globalAlpha = p.life;
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
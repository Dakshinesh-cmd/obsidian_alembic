/**
 * OBSIDIAN ALEMBIC
 * A 2D Dark Fantasy Alchemical Arcade Game
 */

const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

// --- DOM Elements ---
const hud = document.getElementById('hud');
const hudLevel = document.getElementById('hud-level');
const hudProgress = document.getElementById('hud-progress');
const hudElixirs = document.getElementById('hud-elixirs');
const hudTimer = document.getElementById('hud-timer');
const tempBarFill = document.getElementById('temp-bar-fill');
const tempValue = document.getElementById('temp-value');
const tutorialBanner = document.getElementById('tutorial-banner');
const tutorialText = document.getElementById('tutorial-text');

const screens = {
  menu: document.getElementById('screen-menu'),
  instructions: document.getElementById('screen-instructions'),
  levelComplete: document.getElementById('screen-level-complete'),
  gameover: document.getElementById('screen-gameover'),
  pause: document.getElementById('screen-pause'),
  victory: document.getElementById('screen-victory'),
};

// --- Web Audio API Sound Engine ---
class SoundEngine {
  constructor() {
    this.muted = false;
    this.ctx = null;
  }

  init() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) this.ctx = new AudioCtx();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
  }

  playTone(freq, type, duration, vol = 0.12, slideTo = null) {
    if (this.muted || !this.ctx) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, this.ctx.currentTime);
    if (slideTo) {
      osc.frequency.exponentialRampToValueAtTime(slideTo, this.ctx.currentTime + duration);
    }
    gain.gain.setValueAtTime(vol, this.ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + duration);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start();
    osc.stop(this.ctx.currentTime + duration);
  }

  playJump() { this.playTone(240, 'sine', 0.15, 0.1, 480); }
  playElixir() {
    this.playTone(523.25, 'triangle', 0.12, 0.14, 783.99);
    setTimeout(() => this.playTone(783.99, 'sine', 0.18, 0.12, 1046.5), 70);
  }
  playBridgeConnect() { this.playTone(330, 'sine', 0.25, 0.14, 660); }
  playBridgeFail() { this.playTone(150, 'sawtooth', 0.2, 0.1, 90); }
  playShatter() { this.playTone(120, 'square', 0.22, 0.12, 55); }
  playAlembic() {
    this.playTone(440, 'triangle', 0.2, 0.14, 880);
    setTimeout(() => this.playTone(660, 'sine', 0.28, 0.14, 1320), 100);
  }
  playOverheat() { this.playTone(180, 'sawtooth', 0.45, 0.15, 60); }
  playWin() {
    [523, 659, 784, 1046].forEach((f, i) => {
      setTimeout(() => this.playTone(f, 'triangle', 0.22, 0.13), i * 110);
    });
  }
}

const sound = new SoundEngine();

// --- Game State ---
const STATE = {
  MENU: 'MENU',
  PLAYING: 'PLAYING',
  PAUSED: 'PAUSED',
  LEVEL_COMPLETE: 'LEVEL_COMPLETE',
  GAMEOVER: 'GAMEOVER',
  VICTORY: 'VICTORY',
};

let gameState = STATE.MENU;
let currentLevel = 1;
let levelTime = 0;
let totalTime = 0;
let flaskTemp = 25;
let selectedBlock = null;
let screenShake = 0;
let animFrameId = null;
let lastTimestamp = 0;

const keys = {};
let particles = [];
let ambientParticles = [];
let crystals = [];

// --- Player ---
const player = {
  x: 60,
  y: 440,
  w: 28,
  h: 40,
  vx: 0,
  vy: 0,
  speed: 260,
  jumpForce: -520,
  gravity: 1350,
  onGround: false,
  facing: 1,
  animTimer: 0,
};

// --- Level Data ---
let platforms = [];
let polarityBlocks = [];
let bridges = [];
let elixirs = [];
let alembics = [];
let lavaVents = [];
let tutorialSteps = [];

function initBackgroundDecor() {
  crystals = [
    { x: 110, y: 575, h: 70, w: 24, color: '#7e22ce' },
    { x: 260, y: 575, h: 50, w: 18, color: '#0891b2' },
    { x: 470, y: 575, h: 85, w: 28, color: '#9333ea' },
    { x: 720, y: 575, h: 60, w: 22, color: '#06b6d4' },
    { x: 960, y: 575, h: 75, w: 26, color: '#a855f7' },
  ];
  ambientParticles = Array.from({ length: 40 }, () => ({
    x: Math.random() * canvas.width,
    y: Math.random() * canvas.height,
    r: 1.5 + Math.random() * 2.5,
    vy: -15 - Math.random() * 25,
    alpha: 0.2 + Math.random() * 0.5,
    color: Math.random() > 0.5 ? '#c084fc' : '#22d3ee',
  }));
}

function loadLevel(lvl) {
  currentLevel = lvl;
  levelTime = 0;
  flaskTemp = 25;
  selectedBlock = null;
  bridges = [];
  particles = [];
  screenShake = 0;

  player.vx = 0;
  player.vy = 0;
  player.onGround = false;

  if (lvl === 1) {
    // Level 1 – The First Condensation (Single-lane tutorial quarry)
    player.x = 55;
    player.y = 440;

    platforms = [
      { x: 20, y: 500, w: 210, h: 24, type: 'solid' },
      { x: 380, y: 470, w: 170, h: 22, type: 'solid' },
      { x: 610, y: 420, w: 120, h: 20, type: 'shatter', timer: 0, shattered: false, maxTimer: 1.1 },
      { x: 790, y: 390, w: 270, h: 24, type: 'solid' },
    ];

    polarityBlocks = [
      { id: '1a', x: 215, y: 465, r: 16, polarity: '+' },
      { id: '1b', x: 385, y: 445, r: 16, polarity: '-' },
      { id: '1c', x: 535, y: 435, r: 16, polarity: '+' },
      { id: '1d', x: 615, y: 395, r: 16, polarity: '-' },
    ];

    elixirs = [
      { x: 150, y: 460, r: 12, collected: false },
      { x: 465, y: 430, r: 12, collected: false },
      { x: 850, y: 350, r: 12, collected: false },
    ];

    alembics = [
      { x: 985, y: 325, w: 46, h: 65, activated: false },
    ];

    lavaVents = [
      { x: 300, y: 565, w: 50 },
      { x: 750, y: 565, w: 40 },
    ];

    tutorialSteps = [
      'Move with A/D or Arrow Keys. Jump with SPACE. Collect the first Pure Elixir!',
      'Click a (+) Cyan block and then a (-) Orange block to form a stable obsidian bridge!',
      'Watch your Flask Temp! Cracked obsidian platforms shatter shortly after you step on them.',
      'Collect all 3 Pure Elixirs and press E at the glowing Alembic Chamber to finish!',
    ];
    showTutorial(tutorialSteps[0]);
  } else {
    // Level 2 – Split Lane Challenge
    player.x = 45;
    player.y = 450;

    platforms = [
      // Start
      { x: 15, y: 510, w: 150, h: 24, type: 'solid' },
      // Lower Lane
      { x: 290, y: 500, w: 150, h: 20, type: 'solid' },
      { x: 540, y: 485, w: 130, h: 20, type: 'shatter', timer: 0, shattered: false, maxTimer: 0.75 },
      { x: 760, y: 485, w: 280, h: 22, type: 'solid' },
      // Upper Lane
      { x: 200, y: 360, w: 130, h: 20, type: 'moving', baseX: 200, range: 65, speed: 1.6, dir: 1 },
      { x: 450, y: 300, w: 140, h: 20, type: 'solid' },
      { x: 670, y: 260, w: 120, h: 20, type: 'shatter', timer: 0, shattered: false, maxTimer: 0.75 },
      { x: 860, y: 230, w: 210, h: 22, type: 'solid' },
    ];

    polarityBlocks = [
      // Lower bridge
      { id: '2a', x: 155, y: 478, r: 15, polarity: '+' },
      { id: '2b', x: 295, y: 475, r: 15, polarity: '-' },
      // Mid-to-upper connector
      { id: '2c', x: 420, y: 468, r: 15, polarity: '+' },
      { id: '2d', x: 455, y: 275, r: 15, polarity: '-' },
      // Upper lane bridge
      { id: '2e', x: 580, y: 270, r: 15, polarity: '+' },
      { id: '2f', x: 675, y: 238, r: 15, polarity: '-' },
      // Decoy same-polarity trap
      { id: '2g', x: 340, y: 330, r: 15, polarity: '+' },
    ];

    elixirs = [
      { x: 110, y: 470, r: 12, collected: false },
      { x: 365, y: 460, r: 12, collected: false },
      { x: 830, y: 445, r: 12, collected: false },
      { x: 515, y: 260, r: 12, collected: false },
      { x: 920, y: 190, r: 12, collected: false },
    ];

    alembics = [
      { x: 980, y: 420, w: 46, h: 65, activated: false },
      { x: 1005, y: 165, w: 46, h: 65, activated: false },
    ];

    lavaVents = [
      { x: 220, y: 565, w: 55 },
      { x: 490, y: 565, w: 60 },
      { x: 700, y: 565, w: 55 },
    ];

    showTutorial('Split Lane Challenge! Collect all 5 Elixirs and activate BOTH Alembic Chambers!');
  }

  updateHUD();
}

function showTutorial(msg) {
  tutorialText.textContent = msg;
  tutorialBanner.classList.remove('hidden');
}

function hideTutorial() {
  tutorialBanner.classList.add('hidden');
}

// --- Screen Management ---
function showScreen(name) {
  Object.values(screens).forEach((s) => s.classList.add('hidden'));
  if (name && screens[name]) {
    screens[name].classList.remove('hidden');
  }
}

function startLevel(lvl) {
  sound.init();
  showScreen(null);
  hud.classList.remove('hidden');
  loadLevel(lvl);
  gameState = STATE.PLAYING;
}

function triggerGameOver(reason) {
  gameState = STATE.GAMEOVER;
  sound.playOverheat();
  document.getElementById('gameover-reason').textContent = reason;
  showScreen('gameover');
}

function triggerLevelComplete() {
  sound.playWin();
  totalTime += levelTime;
  if (currentLevel === 1) {
    gameState = STATE.LEVEL_COMPLETE;
    document.getElementById('level-complete-stats').innerHTML =
      `Time: <strong>${formatTime(levelTime)}</strong> | Peak Temp: <strong>${Math.round(flaskTemp)}%</strong>`;
    showScreen('levelComplete');
  } else {
    gameState = STATE.VICTORY;
    document.getElementById('victory-stats').innerHTML =
      `Total Time: <strong>${formatTime(totalTime)}</strong> | All 8 Pure Elixirs Distilled!`;
    showScreen('victory');
  }
}

// --- Particles ---
function spawnParticles(x, y, color, count = 14, speed = 120) {
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const spd = (0.3 + Math.random() * 0.7) * speed;
    particles.push({
      x,
      y,
      vx: Math.cos(angle) * spd,
      vy: Math.sin(angle) * spd,
      life: 0.5 + Math.random() * 0.5,
      maxLife: 1,
      r: 2 + Math.random() * 3.5,
      color,
    });
  }
}

// --- Input Handling ---
window.addEventListener('keydown', (e) => {
  keys[e.code] = true;

  if (e.code === 'Escape') {
    if (gameState === STATE.PLAYING) {
      gameState = STATE.PAUSED;
      showScreen('pause');
    } else if (gameState === STATE.PAUSED) {
      gameState = STATE.PLAYING;
      showScreen(null);
    }
  }

  if (e.code === 'KeyR' && (gameState === STATE.PLAYING || gameState === STATE.GAMEOVER || gameState === STATE.PAUSED)) {
    startLevel(currentLevel);
  }

  if (e.code === 'KeyE' && gameState === STATE.PLAYING) {
    tryActivateAlembic();
  }
});

window.addEventListener('keyup', (e) => {
  keys[e.code] = false;
});

canvas.addEventListener('mousedown', (e) => {
  if (gameState !== STATE.PLAYING) return;
  sound.init();
  const rect = canvas.getBoundingClientRect();
  const scaleX = canvas.width / rect.width;
  const scaleY = canvas.height / rect.height;
  const mx = (e.clientX - rect.left) * scaleX;
  const my = (e.clientY - rect.top) * scaleY;

  for (const blk of polarityBlocks) {
    const dist = Math.hypot(mx - blk.x, my - blk.y);
    if (dist <= blk.r + 10) {
      handleBlockClick(blk);
      return;
    }
  }
  selectedBlock = null;
});

function handleBlockClick(blk) {
  if (!selectedBlock) {
    selectedBlock = blk;
    spawnParticles(blk.x, blk.y, blk.polarity === '+' ? '#22d3ee' : '#fb923c', 8, 60);
    return;
  }

  if (selectedBlock.id === blk.id) {
    selectedBlock = null;
    return;
  }

  // Opposite polarity -> form stable bridge!
  if (selectedBlock.polarity !== blk.polarity) {
    const exists = bridges.some(
      (b) => (b.a.id === selectedBlock.id && b.b.id === blk.id) || (b.a.id === blk.id && b.b.id === selectedBlock.id)
    );
    if (!exists) {
      bridges.push({ a: selectedBlock, b: blk, progress: 0 });
      sound.playBridgeConnect();
      spawnParticles((selectedBlock.x + blk.x) / 2, (selectedBlock.y + blk.y) / 2, '#c084fc', 20, 140);
      flaskTemp = Math.min(100, flaskTemp + 3.5); // Vapor condensation heat
      if (currentLevel === 1) showTutorial(tutorialSteps[2]);
    }
  } else {
    // Same polarity -> cannot form bridge
    sound.playBridgeFail();
    spawnParticles(blk.x, blk.y, '#ef4444', 12, 100);
    showTutorial('Same polarity blocks repel! Connect (+) Cyan with (-) Orange.');
  }
  selectedBlock = null;
}

function tryActivateAlembic() {
  const allElixirsCollected = elixirs.every((el) => el.collected);
  for (const al of alembics) {
    const dist = Math.hypot(player.x + player.w / 2 - (al.x + al.w / 2), player.y + player.h / 2 - (al.y + al.h / 2));
    if (dist < 65 && !al.activated) {
      if (!allElixirsCollected) {
        showTutorial('Collect all Pure Elixirs before activating the Alembic Chamber!');
        sound.playBridgeFail();
        return;
      }
      al.activated = true;
      sound.playAlembic();
      spawnParticles(al.x + al.w / 2, al.y + al.h / 2, '#22d3ee', 28, 170);
      if (alembics.every((a) => a.activated)) {
        triggerLevelComplete();
      }
    }
  }
}

// --- Update Loop ---
function update(dt) {
  if (gameState !== STATE.PLAYING) return;

  levelTime += dt;
  if (screenShake > 0) screenShake = Math.max(0, screenShake - dt * 25);

  // Temperature mechanics
  const baseHeatRate = currentLevel === 1 ? 1.6 : 2.9;
  flaskTemp += baseHeatRate * dt;

  for (const vent of lavaVents) {
    if (Math.abs(player.x - vent.x) < vent.w && player.y > 460) {
      flaskTemp += 4.5 * dt;
    }
  }

  if (flaskTemp >= 100) {
    flaskTemp = 100;
    updateHUD();
    triggerGameOver('The alchemical flask overheated!');
    return;
  }

  // Player horizontal movement
  player.vx = 0;
  if (keys['KeyA'] || keys['ArrowLeft']) {
    player.vx = -player.speed;
    player.facing = -1;
  }
  if (keys['KeyD'] || keys['ArrowRight']) {
    player.vx = player.speed;
    player.facing = 1;
  }

  if (keys['Space'] && player.onGround) {
    player.vy = player.jumpForce;
    player.onGround = false;
    sound.playJump();
  }

  player.vy += player.gravity * dt;
  player.x += player.vx * dt;
  player.y += player.vy * dt;
  player.animTimer += dt * 6;

  // Keep player inside horizontal bounds
  if (player.x < 0) player.x = 0;
  if (player.x + player.w > canvas.width) player.x = canvas.width - player.w;

  // Update moving & shattering platforms
  player.onGround = false;
  for (const p of platforms) {
    if (p.type === 'moving') {
      p.x += p.speed * 45 * p.dir * dt;
      if (p.x > p.baseX + p.range) p.dir = -1;
      if (p.x < p.baseX - p.range) p.dir = 1;
    }
    if (p.type === 'shatter' && p.timer > 0 && !p.shattered) {
      p.timer += dt;
      if (p.timer >= p.maxTimer) {
        p.shattered = true;
        screenShake = 8;
        sound.playShatter();
        spawnParticles(p.x + p.w / 2, p.y + p.h / 2, '#a855f7', 22, 160);
      }
    }
    if (p.shattered) continue;

    // Platform collision (landing from above)
    if (
      player.vy >= 0 &&
      player.x + player.w > p.x &&
      player.x < p.x + p.w &&
      player.y + player.h >= p.y &&
      player.y + player.h <= p.y + p.h + 14
    ) {
      player.y = p.y - player.h;
      player.vy = 0;
      player.onGround = true;
      if (p.type === 'shatter' && p.timer === 0) {
        p.timer = 0.01;
      }
    }
  }

  // Bridge collision
  for (const b of bridges) {
    if (b.progress < 1) b.progress = Math.min(1, b.progress + dt * 3.5);
    const minX = Math.min(b.a.x, b.b.x);
    const maxX = Math.max(b.a.x, b.b.x);
    if (player.vy >= 0 && player.x + player.w > minX && player.x < maxX) {
      const t = (player.x + player.w / 2 - b.a.x) / (b.b.x - b.a.x || 1);
      const clampedT = Math.max(0, Math.min(1, t));
      const bridgeY = b.a.y + (b.b.y - b.a.y) * clampedT;
      if (player.y + player.h >= bridgeY - 8 && player.y + player.h <= bridgeY + 16) {
        player.y = bridgeY - player.h;
        player.vy = 0;
        player.onGround = true;
      }
    }
  }

  // Collect Pure Elixirs
  for (const el of elixirs) {
    if (el.collected) continue;
    const dist = Math.hypot(player.x + player.w / 2 - el.x, player.y + player.h / 2 - el.y);
    if (dist < el.r + 20) {
      el.collected = true;
      sound.playElixir();
      flaskTemp = Math.max(15, flaskTemp - 12); // Cooling effect
      spawnParticles(el.x, el.y, '#22d3ee', 18, 130);
      if (currentLevel === 1 && elixirs.filter((e) => e.collected).length === 1) {
        showTutorial(tutorialSteps[1]);
      } else if (currentLevel === 1 && elixirs.every((e) => e.collected)) {
        showTutorial(tutorialSteps[3]);
      }
    }
  }

  // Lava fall check
  if (player.y + player.h >= 575) {
    triggerGameOver('You fell into the molten volcanic lava!');
    return;
  }

  // Update particles
  particles = particles.filter((pt) => {
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.life -= dt;
    return pt.life > 0;
  });

  for (const ap of ambientParticles) {
    ap.y += ap.vy * dt;
    if (ap.y < -10) {
      ap.y = canvas.height + 10;
      ap.x = Math.random() * canvas.width;
    }
  }

  updateHUD();
}

function updateHUD() {
  hudLevel.textContent = `LEVEL ${currentLevel}`;
  const collected = elixirs.filter((e) => e.collected).length;
  hudElixirs.textContent = `${collected} / ${elixirs.length}`;
  const actAlembics = alembics.filter((a) => a.activated).length;
  hudProgress.textContent = `ALEMBIC: ${actAlembics}/${alembics.length}`;
  hudTimer.textContent = `TIME: ${formatTime(levelTime)}`;

  const pct = Math.round(flaskTemp);
  tempBarFill.style.width = `${pct}%`;
  tempValue.textContent = `${pct}%`;
}

function formatTime(sec) {
  const m = Math.floor(sec / 60).toString().padStart(2, '0');
  const s = Math.floor(sec % 60).toString().padStart(2, '0');
  return `${m}:${s}`;
}

// --- Render Loop ---
function render() {
  ctx.save();
  if (screenShake > 0) {
    ctx.translate((Math.random() - 0.5) * screenShake, (Math.random() - 0.5) * screenShake);
  }

  // Background gradient
  const bgGrad = ctx.createLinearGradient(0, 0, 0, canvas.height);
  bgGrad.addColorStop(0, '#090414');
  bgGrad.addColorStop(0.65, '#190a2e');
  bgGrad.addColorStop(1, '#3b0d16');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Crystal formations
  for (const c of crystals) {
    ctx.fillStyle = c.color;
    ctx.globalAlpha = 0.35;
    ctx.beginPath();
    ctx.moveTo(c.x, c.y);
    ctx.lineTo(c.x + c.w / 2, c.y - c.h);
    ctx.lineTo(c.x + c.w, c.y);
    ctx.closePath();
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Ambient vapor particles
  for (const ap of ambientParticles) {
    ctx.fillStyle = ap.color;
    ctx.globalAlpha = ap.alpha;
    ctx.beginPath();
    ctx.arc(ap.x, ap.y, ap.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Lava river
  const lavaGrad = ctx.createLinearGradient(0, 570, 0, canvas.height);
  lavaGrad.addColorStop(0, '#f97316');
  lavaGrad.addColorStop(0.5, '#ef4444');
  lavaGrad.addColorStop(1, '#7f1d1d');
  ctx.fillStyle = lavaGrad;
  ctx.fillRect(0, 575, canvas.width, 45);

  // Platforms
  for (const p of platforms) {
    if (p.shattered) continue;
    ctx.save();
    if (p.type === 'shatter' && p.timer > 0) {
      ctx.translate((Math.random() - 0.5) * 4, 0);
    }
    ctx.fillStyle = p.type === 'shatter' ? '#3b0764' : '#1e1035';
    ctx.strokeStyle = p.type === 'shatter' ? '#f43f5e' : '#7e22ce';
    ctx.lineWidth = 2;
    ctx.fillRect(p.x, p.y, p.w, p.h);
    ctx.strokeRect(p.x, p.y, p.w, p.h);
    ctx.restore();
  }

  // Bridges
  for (const b of bridges) {
    const endX = b.a.x + (b.b.x - b.a.x) * b.progress;
    const endY = b.a.y + (b.b.y - b.a.y) * b.progress;
    ctx.strokeStyle = '#c084fc';
    ctx.lineWidth = 8;
    ctx.shadowColor = '#22d3ee';
    ctx.shadowBlur = 12;
    ctx.beginPath();
    ctx.moveTo(b.a.x, b.a.y);
    ctx.lineTo(endX, endY);
    ctx.stroke();
    ctx.shadowBlur = 0;
  }

  // Polarity Blocks
  for (const blk of polarityBlocks) {
    const isSel = selectedBlock && selectedBlock.id === blk.id;
    const color = blk.polarity === '+' ? '#22d3ee' : '#fb923c';
    ctx.shadowColor = color;
    ctx.shadowBlur = isSel ? 22 : 12;
    ctx.fillStyle = '#140826';
    ctx.strokeStyle = color;
    ctx.lineWidth = isSel ? 3.5 : 2;
    ctx.beginPath();
    ctx.arc(blk.x, blk.y, blk.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.shadowBlur = 0;

    ctx.fillStyle = color;
    ctx.font = 'bold 18px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(blk.polarity, blk.x, blk.y + 1);
  }

  // Pure Elixirs
  for (const el of elixirs) {
    if (el.collected) continue;
    const bob = Math.sin(performance.now() * 0.005 + el.x) * 4;
    ctx.shadowColor = '#22d3ee';
    ctx.shadowBlur = 14;
    ctx.fillStyle = '#22d3ee';
    ctx.beginPath();
    ctx.arc(el.x, el.y + bob, el.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
  }

  // Alembic Chambers
  for (const al of alembics) {
    ctx.shadowColor = al.activated ? '#22d3ee' : '#a855f7';
    ctx.shadowBlur = al.activated ? 22 : 12;
    ctx.fillStyle = al.activated ? '#0891b2' : '#3b0764';
    ctx.strokeStyle = al.activated ? '#67e8f9' : '#c084fc';
    ctx.lineWidth = 2.5;
    ctx.fillRect(al.x, al.y, al.w, al.h);
    ctx.strokeRect(al.x, al.y, al.w, al.h);
    ctx.shadowBlur = 0;
  }

  // Player (Alchemist)
  const bob = player.onGround ? Math.sin(player.animTimer) * 1.5 : 0;
  ctx.shadowColor = '#c084fc';
  ctx.shadowBlur = 12;
  ctx.fillStyle = '#9333ea';
  ctx.fillRect(player.x, player.y + bob, player.w, player.h);
  ctx.fillStyle = '#22d3ee';
  ctx.fillRect(player.x + (player.facing > 0 ? 16 : 4), player.y + 8 + bob, 8, 8);
  ctx.shadowBlur = 0;

  // Active particles
  for (const pt of particles) {
    ctx.fillStyle = pt.color;
    ctx.globalAlpha = Math.max(0, pt.life);
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.restore();
}

function gameLoop(timestamp) {
  const dt = Math.min(0.05, (timestamp - lastTimestamp) / 1000 || 0);
  lastTimestamp = timestamp;
  update(dt);
  render();
  animFrameId = requestAnimationFrame(gameLoop);
}

// --- Button Bindings ---
document.getElementById('btn-play').onclick = () => startLevel(1);
document.getElementById('btn-instructions').onclick = () => showScreen('instructions');
document.getElementById('btn-back-menu').onclick = () => showScreen('menu');
document.getElementById('btn-exit').onclick = () => {
  showTutorial('Thanks for playing OBSIDIAN ALEMBIC! You may close this tab.');
};

document.getElementById('btn-next-level').onclick = () => startLevel(2);
document.getElementById('btn-replay-level').onclick = () => startLevel(currentLevel);
document.getElementById('btn-lc-menu').onclick = () => {
  gameState = STATE.MENU;
  hud.classList.add('hidden');
  showScreen('menu');
};

document.getElementById('btn-retry').onclick = () => startLevel(currentLevel);
document.getElementById('btn-go-menu').onclick = () => {
  gameState = STATE.MENU;
  hud.classList.add('hidden');
  showScreen('menu');
};

document.getElementById('btn-resume').onclick = () => {
  gameState = STATE.PLAYING;
  showScreen(null);
};
document.getElementById('btn-pause-restart').onclick = () => startLevel(currentLevel);
document.getElementById('btn-pause-menu').onclick = () => {
  gameState = STATE.MENU;
  hud.classList.add('hidden');
  showScreen('menu');
};

document.getElementById('btn-play-again').onclick = () => {
  totalTime = 0;
  startLevel(1);
};
document.getElementById('btn-victory-menu').onclick = () => {
  gameState = STATE.MENU;
  hud.classList.add('hidden');
  showScreen('menu');
};

document.getElementById('btn-pause').onclick = () => {
  if (gameState === STATE.PLAYING) {
    gameState = STATE.PAUSED;
    showScreen('pause');
  }
};
document.getElementById('btn-restart').onclick = () => startLevel(currentLevel);
document.getElementById('btn-sound').onclick = (e) => {
  sound.muted = !sound.muted;
  e.target.textContent = sound.muted ? '🔇' : '🔊';
};

// Initialize
initBackgroundDecor();
lastTimestamp = performance.now();
animFrameId = requestAnimationFrame(gameLoop);

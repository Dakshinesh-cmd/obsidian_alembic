/**
 * OBSIDIAN ALEMBIC - 2D Alchemical Arcade Game
 * Built with HTML5 Canvas, CSS3, and Vanilla JavaScript
 */

const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

// UI Elements
const hud = document.getElementById('hud');
const hudLevel = document.getElementById('hud-level');
const hudElixirs = document.getElementById('hud-elixirs');
const hudTempBar = document.getElementById('hud-temp-bar');
const hudTempText = document.getElementById('hud-temp-text');
const hudTimer = document.getElementById('hud-timer');
const notificationBanner = document.getElementById('notification-banner');

const screens = {
  menu: document.getElementById('screen-menu'),
  instructions: document.getElementById('screen-instructions'),
  pause: document.getElementById('screen-pause'),
  levelComplete: document.getElementById('screen-level-complete'),
  gameover: document.getElementById('screen-gameover'),
  victory: document.getElementById('screen-victory'),
};

// ==========================================
// 1. PROCEDURAL AUDIO ENGINE (Web Audio API)
// ==========================================
class SoundEngine {
  constructor() {
    this.enabled = true;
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

  playTone(freq, type, duration, vol = 0.15, slideTo = null) {
    if (!this.enabled) return;
    this.init();
    if (!this.ctx) return;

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

  jump() { this.playTone(260, 'sine', 0.16, 0.12, 480); }
  collect() {
    this.playTone(587, 'triangle', 0.12, 0.16, 880);
    setTimeout(() => this.playTone(880, 'sine', 0.18, 0.14, 1174), 80);
  }
  selectBlock() { this.playTone(420, 'sine', 0.08, 0.1); }
  bridgeForm() {
    this.playTone(330, 'triangle', 0.2, 0.15, 660);
    setTimeout(() => this.playTone(660, 'sine', 0.25, 0.14, 990), 90);
  }
  mismatch() { this.playTone(150, 'sawtooth', 0.2, 0.12, 95); }
  shatter() { this.playTone(110, 'square', 0.25, 0.16, 45); }
  alembic() {
    this.playTone(440, 'sine', 0.15, 0.15, 660);
    setTimeout(() => this.playTone(660, 'sine', 0.2, 0.15, 880), 120);
  }
  overheat() { this.playTone(180, 'sawtooth', 0.4, 0.18, 70); }
  win() {
    [523, 659, 784, 1046].forEach((f, i) => {
      setTimeout(() => this.playTone(f, 'triangle', 0.22, 0.16), i * 110);
    });
  }
}

const sfx = new SoundEngine();

// ==========================================
// 2. GAME STATE & CONFIGURATION
// ==========================================
const STATE = {
  MENU: 'MENU',
  PLAYING: 'PLAYING',
  PAUSED: 'PAUSED',
  LEVEL_COMPLETE: 'LEVEL_COMPLETE',
  GAME_OVER: 'GAME_OVER',
  VICTORY: 'VICTORY',
};

let gameState = STATE.MENU;
let currentLevelIndex = 0;
let levelTime = 0;
let totalTime = 0;
let flaskTemp = 20;
let screenShake = 0;
let selectedBlock = null;
let notifyTimer = 0;
let lastFrameTime = performance.now();

const keys = {};
const particles = [];
const ambientParticles = [];

// Player object
const player = {
  x: 60,
  y: 450,
  w: 28,
  h: 40,
  vx: 0,
  vy: 0,
  speed: 270,
  jumpForce: -520,
  onGround: false,
  facing: 1,
  animTimer: 0,
};

// Active level runtime data
let levelData = null;

// ==========================================
// 3. LEVEL DEFINITIONS
// ==========================================
function getLevelConfigs() {
  return [
    // LEVEL 1: The First Condensation (Guided Tutorial)
    {
      name: 'Level 1 – The First Condensation',
      shortName: 'Level 1',
      heatRate: 2.2, // % per second
      spawn: { x: 55, y: 470 },
      tutorialMessages: [
        { x: 0, maxX: 280, text: 'Use A/D or Arrows to move, Space to Jump. Collect all 3 Pure Elixirs!' },
        { x: 280, maxX: 640, text: 'Click a (+) Orange block and a (-) Cyan block to forge an energy bridge!' },
        { x: 640, maxX: 1100, text: 'Watch your Flask Temp! Stand by the Alembic Chamber and press E when ready.' },
      ],
      platforms: [
        { x: 20, y: 520, w: 240, h: 24, type: 'solid' },
        { x: 310, y: 470, w: 150, h: 20, type: 'solid' },
        { x: 630, y: 430, w: 170, h: 20, type: 'solid' },
        { x: 860, y: 380, w: 200, h: 24, type: 'solid' },
      ],
      polarityBlocks: [
        { id: 'L1_P1', x: 230, y: 485, r: 16, polarity: '+' },
        { id: 'L1_N1', x: 315, y: 435, r: 16, polarity: '-' },
        { id: 'L1_P2', x: 440, y: 435, r: 16, polarity: '+' },
        { id: 'L1_N2', x: 635, y: 395, r: 16, polarity: '-' },
      ],
      bridges: [],
      elixirs: [
        { x: 160, y: 480, collected: false },
        { x: 385, y: 430, collected: false },
        { x: 715, y: 390, collected: false },
      ],
      alembics: [
        { x: 960, y: 325, w: 48, h: 55, activated: false },
      ],
      vaporVents: [
        { x: 520, y: 550 },
        { x: 820, y: 550 },
      ],
    },

    // LEVEL 2: Split Lane Challenge
    {
      name: 'Level 2 – Split Lane Challenge',
      shortName: 'Level 2',
      heatRate: 3.6, // Faster condensation/heating
      spawn: { x: 45, y: 470 },
      tutorialMessages: [
        { x: 0, maxX: 1100, text: 'Split Lanes! Collect all 5 Elixirs & activate BOTH Alembic Chambers (E).' },
      ],
      platforms: [
        // Start platform
        { x: 20, y: 520, w: 170, h: 22, type: 'solid' },
        // Lower lane
        { x: 260, y: 500, w: 140, h: 20, type: 'unstable', broken: false, timer: 0, respawn: 0 },
        { x: 480, y: 480, w: 150, h: 20, type: 'moving', baseX: 480, range: 60, speed: 1.6, dir: 1 },
        { x: 740, y: 470, w: 140, h: 20, type: 'solid' },
        { x: 930, y: 450, w: 140, h: 22, type: 'solid' },
        // Upper lane
        { x: 210, y: 360, w: 130, h: 20, type: 'solid' },
        { x: 420, y: 300, w: 140, h: 20, type: 'unstable', broken: false, timer: 0, respawn: 0 },
        { x: 650, y: 260, w: 150, h: 20, type: 'moving', baseX: 650, range: 70, speed: 2.0, dir: -1 },
        { x: 890, y: 230, w: 170, h: 22, type: 'solid' },
      ],
      polarityBlocks: [
        { id: 'L2_P1', x: 170, y: 485, r: 16, polarity: '+' },
        { id: 'L2_N1', x: 270, y: 465, r: 16, polarity: '-' },
        { id: 'L2_N2', x: 220, y: 325, r: 16, polarity: '-' },
        { id: 'L2_P2', x: 330, y: 325, r: 16, polarity: '+' },
        { id: 'L2_N3', x: 430, y: 265, r: 16, polarity: '-' },
        { id: 'L2_P3', x: 750, y: 435, r: 16, polarity: '+' },
        { id: 'L2_N4', x: 935, y: 415, r: 16, polarity: '-' },
      ],
      bridges: [],
      elixirs: [
        { x: 325, y: 460, collected: false },
        { x: 555, y: 440, collected: false },
        { x: 275, y: 320, collected: false },
        { x: 490, y: 260, collected: false },
        { x: 725, y: 220, collected: false },
      ],
      alembics: [
        { x: 990, y: 395, w: 46, h: 55, activated: false },
        { x: 960, y: 175, w: 46, h: 55, activated: false },
      ],
      vaporVents: [
        { x: 230, y: 550 },
        { x: 600, y: 550 },
        { x: 870, y: 550 },
      ],
    },
  ];
}

// ==========================================
// 4. LEVEL MANAGEMENT & HELPERS
// ==========================================
function loadLevel(index) {
  const configs = getLevelConfigs();
  currentLevelIndex = index;
  levelData = JSON.parse(JSON.stringify(configs[index]));

  player.x = levelData.spawn.x;
  player.y = levelData.spawn.y;
  player.vx = 0;
  player.vy = 0;
  player.onGround = false;

  levelTime = 0;
  flaskTemp = 20;
  selectedBlock = null;
  particles.length = 0;
  screenShake = 0;

  hudLevel.textContent = levelData.shortName;
  updateHUD();
  showNotification(levelData.name, 2600);
}

function showNotification(msg, duration = 2200) {
  notificationBanner.textContent = msg;
  notificationBanner.classList.remove('hidden');
  notifyTimer = duration / 1000;
}

function showScreen(screenKey) {
  Object.values(screens).forEach((el) => el.classList.add('hidden'));
  if (screenKey && screens[screenKey]) {
    screens[screenKey].classList.remove('hidden');
  }
}

function startGame() {
  sfx.init();
  totalTime = 0;
  loadLevel(0);
  gameState = STATE.PLAYING;
  hud.classList.remove('hidden');
  showScreen(null);
}

function triggerGameOver(reason) {
  sfx.overheat();
  gameState = STATE.GAME_OVER;
  document.getElementById('gameover-reason').textContent = reason;
  showScreen('gameover');
}

function triggerLevelComplete() {
  sfx.win();
  totalTime += levelTime;
  if (currentLevelIndex + 1 < getLevelConfigs().length) {
    gameState = STATE.LEVEL_COMPLETE;
    document.getElementById('level-complete-stats').textContent =
      `Completed in ${formatTime(levelTime)} | Peak Flask Temp: ${Math.round(flaskTemp)}%`;
    showScreen('levelComplete');
  } else {
    gameState = STATE.VICTORY;
    document.getElementById('victory-stats').textContent =
      `All Elixirs Isolated! Total Time: ${formatTime(totalTime)}`;
    showScreen('victory');
  }
}

function formatTime(sec) {
  const m = Math.floor(sec / 60).toString().padStart(2, '0');
  const s = Math.floor(sec % 60).toString().padStart(2, '0');
  return `${m}:${s}`;
}

function updateHUD() {
  if (!levelData) return;
  const collected = levelData.elixirs.filter((e) => e.collected).length;
  const total = levelData.elixirs.length;
  hudElixirs.textContent = `${collected} / ${total}`;

  const tempClamped = Math.min(100, Math.max(0, flaskTemp));
  hudTempBar.style.width = `${tempClamped}%`;
  hudTempText.textContent = `${Math.round(tempClamped)}%`;
  hudTempText.style.color = tempClamped > 80 ? '#f87171' : '#f8fafc';

  hudTimer.textContent = formatTime(levelTime);
}

// ==========================================
// 5. PARTICLES
// ==========================================
function spawnParticles(x, y, color, count = 12, speed = 120) {
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const spd = (0.3 + Math.random() * 0.7) * speed;
    particles.push({
      x,
      y,
      vx: Math.cos(angle) * spd,
      vy: Math.sin(angle) * spd - 20,
      life: 0.4 + Math.random() * 0.5,
      maxLife: 0.9,
      size: 2 + Math.random() * 3,
      color,
    });
  }
}

function initAmbientParticles() {
  for (let i = 0; i < 35; i++) {
    ambientParticles.push({
      x: Math.random() * canvas.width,
      y: Math.random() * canvas.height,
      vy: -15 - Math.random() * 25,
      size: 1.5 + Math.random() * 2.5,
      alpha: 0.2 + Math.random() * 0.5,
      color: Math.random() > 0.5 ? '#c084fc' : '#fb923c',
    });
  }
}

// ==========================================
// 6. INPUT HANDLING
// ==========================================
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

  if (e.code === 'KeyR' && gameState === STATE.PLAYING) {
    loadLevel(currentLevelIndex);
  }

  if (e.code === 'KeyE' && gameState === STATE.PLAYING) {
    tryActivateAlembic();
  }
});

window.addEventListener('keyup', (e) => {
  keys[e.code] = false;
});

canvas.addEventListener('mousedown', (e) => {
  if (gameState !== STATE.PLAYING || !levelData) return;
  const rect = canvas.getBoundingClientRect();
  const scaleX = canvas.width / rect.width;
  const scaleY = canvas.height / rect.height;
  const mx = (e.clientX - rect.left) * scaleX;
  const my = (e.clientY - rect.top) * scaleY;

  for (const block of levelData.polarityBlocks) {
    const dist = Math.hypot(mx - block.x, my - block.y);
    if (dist <= block.r + 10) {
      handlePolarityClick(block);
      return;
    }
  }
});

function handlePolarityClick(block) {
  if (!selectedBlock) {
    selectedBlock = block;
    sfx.selectBlock();
    spawnParticles(block.x, block.y, block.polarity === '+' ? '#fb923c' : '#22d3ee', 8, 70);
    return;
  }

  if (selectedBlock.id === block.id) {
    selectedBlock = null;
    return;
  }

  // Check opposite polarity
  if (selectedBlock.polarity !== block.polarity) {
    const exists = levelData.bridges.some(
      (b) =>
        (b.a.id === selectedBlock.id && b.b.id === block.id) ||
        (b.a.id === block.id && b.b.id === selectedBlock.id)
    );
    if (!exists) {
      levelData.bridges.push({ a: selectedBlock, b: block, progress: 0 });
      sfx.bridgeForm();
      spawnParticles((selectedBlock.x + block.x) / 2, (selectedBlock.y + block.y) / 2, '#a855f7', 18, 140);
      showNotification('Stable Alchemical Bridge Forged!', 1500);
    }
    selectedBlock = null;
  } else {
    // Same polarity cannot connect
    sfx.mismatch();
    spawnParticles(block.x, block.y, '#ef4444', 12, 90);
    showNotification('Same polarity cannot form a bridge! Match (+) with (-).', 1800);
    selectedBlock = null;
  }
}

function tryActivateAlembic() {
  const allCollected = levelData.elixirs.every((e) => e.collected);
  for (const al of levelData.alembics) {
    const near =
      player.x + player.w > al.x - 20 &&
      player.x < al.x + al.w + 20 &&
      player.y + player.h > al.y - 20 &&
      player.y < al.y + al.h + 20;

    if (near) {
      if (!allCollected) {
        sfx.mismatch();
        showNotification('Collect all Pure Elixirs before activating the Alembic!', 2000);
        return;
      }
      if (!al.activated) {
        al.activated = true;
        sfx.alembic();
        spawnParticles(al.x + al.w / 2, al.y + al.h / 2, '#22d3ee', 25, 160);
        if (levelData.alembics.every((a) => a.activated)) {
          triggerLevelComplete();
        } else {
          showNotification('Alembic Chamber Activated! Activate the remaining chamber.', 2200);
        }
      }
      return;
    }
  }
}

// ==========================================
// 7. UPDATE & PHYSICS LOOP
// ==========================================
function update(dt) {
  if (notifyTimer > 0) {
    notifyTimer -= dt;
    if (notifyTimer <= 0) notificationBanner.classList.add('hidden');
  }

  if (screenShake > 0) {
    screenShake = Math.max(0, screenShake - dt * 25);
  }

  // Update ambient particles
  for (const p of ambientParticles) {
    p.y += p.vy * dt;
    if (p.y < -10) {
      p.y = canvas.height + 10;
      p.x = Math.random() * canvas.width;
    }
  }

  // Update effect particles
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.life -= dt;
    if (p.life <= 0) particles.splice(i, 1);
  }

  if (gameState !== STATE.PLAYING || !levelData) return;

  levelTime += dt;

  // Flask temperature rises over time
  flaskTemp += levelData.heatRate * dt;
  if (flaskTemp >= 100) {
    flaskTemp = 100;
    updateHUD();
    triggerGameOver('Your alchemical flask overheated!');
    return;
  }

  // Player horizontal movement
  let moveDir = 0;
  if (keys['KeyA'] || keys['ArrowLeft']) moveDir -= 1;
  if (keys['KeyD'] || keys['ArrowRight']) moveDir += 1;

  player.vx = moveDir * player.speed;
  if (moveDir !== 0) {
    player.facing = moveDir;
    player.animTimer += dt * 10;
  }

  // Jump
  if (keys['Space'] && player.onGround) {
    player.vy = player.jumpForce;
    player.onGround = false;
    sfx.jump();
    spawnParticles(player.x + player.w / 2, player.y + player.h, '#c084fc', 6, 60);
  }

  // Gravity
  player.vy += 1250 * dt;
  if (player.vy > 750) player.vy = 750;

  player.x += player.vx * dt;
  player.y += player.vy * dt;

  // Keep player inside horizontal bounds
  if (player.x < 0) player.x = 0;
  if (player.x + player.w > canvas.width) player.x = canvas.width - player.w;

  // Update platforms (moving & unstable)
  for (const plat of levelData.platforms) {
    if (plat.type === 'moving') {
      plat.x += plat.speed * 45 * plat.dir * dt;
      if (plat.x > plat.baseX + plat.range) plat.dir = -1;
      if (plat.x < plat.baseX - plat.range) plat.dir = 1;
    } else if (plat.type === 'unstable') {
      if (plat.broken) {
        plat.respawn -= dt;
        if (plat.respawn <= 0) {
          plat.broken = false;
          plat.timer = 0;
        }
      } else if (plat.timer > 0) {
        plat.timer -= dt;
        if (plat.timer <= 0) {
          plat.broken = true;
          plat.respawn = 4.0;
          screenShake = 8;
          sfx.shatter();
          spawnParticles(plat.x + plat.w / 2, plat.y + plat.h / 2, '#9333ea', 16, 150);
        }
      }
    }
  }

  // Platform collision (landing from above)
  player.onGround = false;
  if (player.vy >= 0) {
    for (const plat of levelData.platforms) {
      if (plat.type === 'unstable' && plat.broken) continue;
      const prevBottom = player.y + player.h - player.vy * dt;
      if (
        player.x + player.w > plat.x + 4 &&
        player.x < plat.x + plat.w - 4 &&
        prevBottom <= plat.y + 8 &&
        player.y + player.h >= plat.y
      ) {
        player.y = plat.y - player.h;
        player.vy = 0;
        player.onGround = true;
        if (plat.type === 'unstable' && plat.timer === 0) {
          plat.timer = 0.65; // Shatters after 0.65s
        }
      }
    }

    // Bridge collision (solid energy bridges)
    for (const br of levelData.bridges) {
      if (br.progress < 1) br.progress = Math.min(1, br.progress + dt * 3.5);
      const minX = Math.min(br.a.x, br.b.x);
      const maxX = Math.max(br.a.x, br.b.x);
      if (player.x + player.w > minX && player.x < maxX) {
        const t = (player.x + player.w / 2 - br.a.x) / (br.b.x - br.a.x || 1);
        const clampedT = Math.max(0, Math.min(1, t));
        const bridgeY = br.a.y + (br.b.y - br.a.y) * clampedT;
        const prevBottom = player.y + player.h - player.vy * dt;
        if (prevBottom <= bridgeY + 12 && player.y + player.h >= bridgeY - 4) {
          player.y = bridgeY - player.h;
          player.vy = 0;
          player.onGround = true;
        }
      }
    }
  }

  // Collect Elixirs
  for (const el of levelData.elixirs) {
    if (!el.collected) {
      const dist = Math.hypot(player.x + player.w / 2 - el.x, player.y + player.h / 2 - el.y);
      if (dist < 28) {
        el.collected = true;
        flaskTemp = Math.max(10, flaskTemp - 12); // Cooling effect
        sfx.collect();
        spawnParticles(el.x, el.y, '#22d3ee', 16, 130);
      }
    }
  }

  // Lava hazard check
  if (player.y + player.h >= 565) {
    triggerGameOver('You fell into the glowing volcanic lava!');
    return;
  }

  updateHUD();
}

// ==========================================
// 8. RENDERING
// ==========================================
function render() {
  ctx.save();
  if (screenShake > 0) {
    ctx.translate((Math.random() - 0.5) * screenShake, (Math.random() - 0.5) * screenShake);
  }

  // Background gradient
  const bgGrad = ctx.createLinearGradient(0, 0, 0, canvas.height);
  bgGrad.addColorStop(0, '#0f071a');
  bgGrad.addColorStop(0.65, '#1d0d2e');
  bgGrad.addColorStop(1, '#3b0a14');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Distant volcanic crystals
  ctx.fillStyle = 'rgba(139, 92, 246, 0.12)';
  for (let i = 0; i < 6; i++) {
    const cx = 100 + i * 190;
    ctx.beginPath();
    ctx.moveTo(cx, 565);
    ctx.lineTo(cx + 30, 380 + (i % 2) * 50);
    ctx.lineTo(cx + 60, 565);
    ctx.fill();
  }

  // Ambient vapor particles
  for (const p of ambientParticles) {
    ctx.globalAlpha = p.alpha;
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  if (levelData) {
    // Draw Bridges
    for (const br of levelData.bridges) {
      const ex = br.a.x + (br.b.x - br.a.x) * br.progress;
      const ey = br.a.y + (br.b.y - br.a.y) * br.progress;
      ctx.strokeStyle = '#c084fc';
      ctx.lineWidth = 8;
      ctx.shadowColor = '#22d3ee';
      ctx.shadowBlur = 14;
      ctx.beginPath();
      ctx.moveTo(br.a.x, br.a.y);
      ctx.lineTo(ex, ey);
      ctx.stroke();
      ctx.shadowBlur = 0;
    }

    // Draw Platforms
    for (const plat of levelData.platforms) {
      if (plat.type === 'unstable' && plat.broken) continue;

      ctx.fillStyle = plat.type === 'unstable' ? '#3b1548' : plat.type === 'moving' ? '#1e293b' : '#1a1026';
      ctx.strokeStyle = plat.type === 'unstable' ? '#f43f5e' : plat.type === 'moving' ? '#22d3ee' : '#7e22ce';
      ctx.lineWidth = 2;
      ctx.fillRect(plat.x, plat.y, plat.w, plat.h);
      ctx.strokeRect(plat.x, plat.y, plat.w, plat.h);
    }

    // Draw Polarity Blocks
    for (const block of levelData.polarityBlocks) {
      const isPos = block.polarity === '+';
      const isSelected = selectedBlock && selectedBlock.id === block.id;
      ctx.shadowColor = isPos ? '#fb923c' : '#22d3ee';
      ctx.shadowBlur = isSelected ? 22 : 12;
      ctx.fillStyle = isPos ? '#7c2d12' : '#164e63';
      ctx.beginPath();
      ctx.arc(block.x, block.y, block.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = isSelected ? 3 : 2;
      ctx.strokeStyle = isPos ? '#fb923c' : '#22d3ee';
      ctx.stroke();
      ctx.shadowBlur = 0;

      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 18px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(block.polarity, block.x, block.y + 1);
    }

    // Draw Elixirs
    const pulse = Math.sin(performance.now() * 0.005) * 4;
    for (const el of levelData.elixirs) {
      if (el.collected) continue;
      ctx.shadowColor = '#22d3ee';
      ctx.shadowBlur = 15;
      ctx.fillStyle = '#06b6d4';
      ctx.beginPath();
      ctx.arc(el.x, el.y + pulse, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#cffafe';
      ctx.beginPath();
      ctx.arc(el.x - 3, el.y + pulse - 3, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
    }

    // Draw Alembic Chambers
    for (const al of levelData.alembics) {
      ctx.shadowColor = al.activated ? '#22d3ee' : '#a855f7';
      ctx.shadowBlur = al.activated ? 22 : 10;
      ctx.fillStyle = al.activated ? '#0e7490' : '#2e1065';
      ctx.strokeStyle = al.activated ? '#22d3ee' : '#c084fc';
      ctx.lineWidth = 2;
      ctx.fillRect(al.x, al.y, al.w, al.h);
      ctx.strokeRect(al.x, al.y, al.w, al.h);
      ctx.shadowBlur = 0;

      ctx.fillStyle = '#fff';
      ctx.font = '12px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(al.activated ? 'ACTIVE' : 'ALEMBIC [E]', al.x + al.w / 2, al.y - 8);
    }

    // Draw Player (Alchemist)
    ctx.fillStyle = '#a855f7';
    ctx.fillRect(player.x, player.y + 10, player.w, player.h - 10);
    ctx.fillStyle = '#22d3ee';
    ctx.beginPath();
    ctx.arc(player.x + player.w / 2, player.y + 8, 10, 0, Math.PI * 2);
    ctx.fill();
    // Visor
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(player.x + (player.facing > 0 ? 14 : 6), player.y + 5, 8, 5);

    // Tutorial message for Level 1
    if (levelData.tutorialMessages) {
      for (const msg of levelData.tutorialMessages) {
        if (player.x >= msg.x && player.x <= msg.maxX) {
          ctx.fillStyle = 'rgba(15, 8, 26, 0.85)';
          ctx.fillRect(canvas.width / 2 - 330, 14, 660, 32);
          ctx.strokeStyle = '#7e22ce';
          ctx.strokeRect(canvas.width / 2 - 330, 14, 660, 32);
          ctx.fillStyle = '#e9d5ff';
          ctx.font = '13px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(msg.text, canvas.width / 2, 34);
          break;
        }
      }
    }
  }

  // Draw Lava River
  const lavaWave = Math.sin(performance.now() * 0.004) * 5;
  const lavaGrad = ctx.createLinearGradient(0, 560, 0, canvas.height);
  lavaGrad.addColorStop(0, '#fb923c');
  lavaGrad.addColorStop(0.5, '#ea580c');
  lavaGrad.addColorStop(1, '#991b1b');
  ctx.fillStyle = lavaGrad;
  ctx.fillRect(0, 565 + lavaWave * 0.4, canvas.width, 60);

  // Effect particles
  for (const p of particles) {
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  ctx.restore();
}

// ==========================================
// 9. MAIN LOOP & UI BINDINGS
// ==========================================
function gameLoop(now) {
  const dt = Math.min(0.05, (now - lastFrameTime) / 1000);
  lastFrameTime = now;

  update(dt);
  render();
  requestAnimationFrame(gameLoop);
}

// Button Event Listeners
document.getElementById('btn-play').addEventListener('click', startGame);
document.getElementById('btn-instructions').addEventListener('click', () => showScreen('instructions'));
document.getElementById('btn-back-menu').addEventListener('click', () => showScreen('menu'));
document.getElementById('btn-exit').addEventListener('click', () => {
  showNotification('Thanks for playing OBSIDIAN ALEMBIC!', 2500);
});

document.getElementById('btn-pause').addEventListener('click', () => {
  if (gameState === STATE.PLAYING) {
    gameState = STATE.PAUSED;
    showScreen('pause');
  }
});
document.getElementById('btn-resume').addEventListener('click', () => {
  gameState = STATE.PLAYING;
  showScreen(null);
});
document.getElementById('btn-restart').addEventListener('click', () => loadLevel(currentLevelIndex));
document.getElementById('btn-pause-restart').addEventListener('click', () => {
  loadLevel(currentLevelIndex);
  gameState = STATE.PLAYING;
  showScreen(null);
});
document.getElementById('btn-pause-menu').addEventListener('click', () => {
  gameState = STATE.MENU;
  hud.classList.add('hidden');
  showScreen('menu');
});

document.getElementById('btn-next-level').addEventListener('click', () => {
  loadLevel(currentLevelIndex + 1);
  gameState = STATE.PLAYING;
  showScreen(null);
});
document.getElementById('btn-replay-level').addEventListener('click', () => {
  loadLevel(currentLevelIndex);
  gameState = STATE.PLAYING;
  showScreen(null);
});

document.getElementById('btn-retry').addEventListener('click', () => {
  loadLevel(currentLevelIndex);
  gameState = STATE.PLAYING;
  showScreen(null);
});
document.getElementById('btn-gameover-menu').addEventListener('click', () => {
  gameState = STATE.MENU;
  hud.classList.add('hidden');
  showScreen('menu');
});

document.getElementById('btn-play-again').addEventListener('click', startGame);
document.getElementById('btn-victory-menu').addEventListener('click', () => {
  gameState = STATE.MENU;
  hud.classList.add('hidden');
  showScreen('menu');
});

document.getElementById('btn-sound').addEventListener('click', (e) => {
  sfx.enabled = !sfx.enabled;
  e.target.textContent = sfx.enabled ? '🔊 Sound: ON' : '🔇 Sound: OFF';
});

// Initialize
initAmbientParticles();
requestAnimationFrame(gameLoop);

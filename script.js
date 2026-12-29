(() => {
  const canvas = document.getElementById("game-canvas");
  const ctx = canvas.getContext("2d");

  const scoreEl = document.getElementById("score-val");
  const comboEl = document.getElementById("combo-val");
  const shiftEl = document.getElementById("shift-val");
  const livesEl = document.getElementById("lives-val");
  const gravityEl = document.getElementById("gravity-val");
  const actionsEl = document.getElementById("actions-val");
  const bandEl = document.getElementById("band-val");
  const integrityBar = document.getElementById("integrity-bar");
  const integrityVal = document.getElementById("integrity-val");
  const muteBtn = document.getElementById("mute-btn");

  const startOverlay = document.getElementById("start-overlay");
  const gameoverOverlay = document.getElementById("gameover-overlay");
  const startBtn = document.getElementById("start-btn");
  const restartBtn = document.getElementById("restart-btn");
  const nextLevelBtn = document.getElementById("next-level-btn");
  const endBadgeEl = document.getElementById("end-badge");
  const endTitleEl = document.getElementById("end-title");
  const instructionsBtn = document.getElementById("instructions-btn");
  const levelsBtn = document.getElementById("levels-btn");
  const backFromInstructions = document.getElementById("back-from-instructions");
  const backFromLevels = document.getElementById("back-from-levels");
  const menuMain = document.getElementById("menu-main");
  const menuInstructions = document.getElementById("menu-instructions");
  const menuLevels = document.getElementById("menu-levels");
  const selectedLevelLabel = document.getElementById("selected-level-label");
  const levelCards = document.querySelectorAll(".level-card");
  const swatches = document.querySelectorAll(".swatch");
  const kilnTempEl = document.getElementById("kiln-temp-val");
  const kilnStatusEl = document.getElementById("kiln-status");
  const kilnCoolBtn = document.getElementById("kiln-cool-btn");
  const kilnStokeBtn = document.getElementById("kiln-stoke-btn");

  const FILAMENT_COLORS = {
    red: "#ff4d4d",
    blue: "#4da6ff",
    yellow: "#ffd93d",
    green: "#4cd964",
  };
  const GRAVITY_DIRS = [
    { gx: 0, gy: 1, label: "↓ DOWN" },
    { gx: -1, gy: 0, label: "← LEFT" },
    { gx: 0, gy: -1, label: "↑ UP" },
    { gx: 1, gy: 0, label: "→ RIGHT" },
  ];

  const finalScoreEl = document.getElementById("final-score");
  const finalComboEl = document.getElementById("final-combo");
  const finalScannedEl = document.getElementById("final-scanned");
  const finalTempEl = document.getElementById("final-temp");

  // Audio synthesizer (Web Audio API)
  let audioCtx = null;
  let muted = false;
  let musicOsc = null;
  let musicGain = null;

  function ensureAudio() {
    if (!audioCtx && !muted) {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (AudioContext) audioCtx = new AudioContext();
    }
    if (audioCtx && audioCtx.state === "suspended") {
      audioCtx.resume();
    }
  }

  function startMusic() {
    if (muted || !audioCtx || musicOsc) return;
    musicOsc = audioCtx.createOscillator();
    musicGain = audioCtx.createGain();
    musicOsc.type = "triangle";
    musicOsc.frequency.setValueAtTime(55, audioCtx.currentTime);
    musicGain.gain.setValueAtTime(0.025, audioCtx.currentTime);
    musicOsc.connect(musicGain);
    musicGain.connect(audioCtx.destination);
    musicOsc.start();
  }

  function stopMusic() {
    if (musicOsc) {
      musicOsc.stop();
      musicOsc.disconnect();
      musicOsc = null;
      musicGain = null;
    }
  }

  function playLevelUpSound() {
    [440, 554, 659, 880].forEach((freq, idx) => {
      setTimeout(() => playTone(freq, 0.18, "sine", 0.08), idx * 90);
    });
  }

  function playTone(freq, duration, type = "sine", gainVal = 0.08) {
    if (muted || !audioCtx) return;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
    gain.gain.setValueAtTime(gainVal, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duration);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start();
    osc.stop(audioCtx.currentTime + duration);
  }

  muteBtn.addEventListener("click", () => {
    muted = !muted;
    muteBtn.textContent = muted ? "🔇" : "🔊";
    if (muted) {
      stopMusic();
    } else if (state.running) {
      ensureAudio();
      startMusic();
    }
  });

  // Game state
  const state = {
    running: false,
    width: 0,
    height: 0,
    score: 0,
    combo: 1,
    maxCombo: 1,
    scanned: 0,
    validActions: 0,
    gravityIndex: 0,
    peakTemp: 0,
    startShift: 1,
    shift: 1,
    integrity: 100,
    bandMin: 850,
    bandMax: 1150,
    kilnTemp: 980,
    embers: [],
    fragileCores: [],
    drafts: [],
    sparks: [],
    ambientSparks: [],
    popups: [],
    ventWaves: [],
    spawnTimer: 0,
    draftTimer: 2.5,
    playerInvuln: 0,
    ventCooldown: 0,
    pointer: { x: 0, y: 0, down: false },
    player: { x: 0, y: 0, radius: 18, speed: 290, angle: 0 },
    activeFilament: "red",
    keys: {},
    spaceDown: false,
    lastTime: 0,
    time: 0,
  };

  function resize() {
    const rect = canvas.parentElement.getBoundingClientRect();
    state.width = rect.width;
    state.height = rect.height;
    canvas.width = rect.width;
    canvas.height = rect.height;
    if (state.pointer.x === 0 && state.pointer.y === 0) {
      state.pointer.x = state.width / 2;
      state.pointer.y = state.height / 2;
    }
    if (state.player.x === 0 && state.player.y === 0) {
      state.player.x = state.width / 2;
      state.player.y = state.height * 0.72;
    }
  }
  window.addEventListener("resize", resize);
  resize();

  function rand(min, max) {
    return Math.random() * (max - min) + min;
  }

  function tempToColor(temp) {
    if (temp < 550) return "#5c4a42";
    if (temp < state.bandMin) return "#d95326";
    if (temp <= state.bandMax) return "#ff9f2e";
    if (temp < 1350) return "#ffe066";
    return "#ff4d6d";
  }

  function spawnEmber() {
    const margin = 60;
    const isCore = Math.random() < 0.16;
    const radius = isCore ? rand(26, 32) : rand(18, 25);
    const startTemp = rand(580, 920);
    const heatRate = rand(38, 72) * (1 + (state.shift - 1) * 0.14);
    const filament = FILAMENT_KEYS[Math.floor(Math.random() * FILAMENT_KEYS.length)];

    state.embers.push({
      x: rand(margin, Math.max(margin + 10, state.width - margin)),
      y: rand(margin, Math.max(margin + 10, state.height - margin)),
      vx: rand(-22, 22),
      vy: rand(-26, -6),
      radius,
      temp: startTemp,
      heatRate,
      isCore,
      filament,
      scanProgress: 0,
      pulse: rand(0, Math.PI * 2),
    });
  }

  function spawnSparks(x, y, color, count = 12) {
    if (state.sparks.length > 120) {
      state.sparks.splice(0, state.sparks.length - 120);
    }
    for (let i = 0; i < count; i++) {
      const angle = rand(0, Math.PI * 2);
      const speed = rand(40, 160);
      state.sparks.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: rand(0.35, 0.75),
        maxLife: 0.75,
        color,
        size: rand(1.5, 3.5),
      });
    }
  }

  function addPopup(x, y, text, color) {
    state.popups.push({ x, y, text, color, life: 1.0 });
  }

  function triggerVent() {
    if (!state.running || state.ventCooldown > 0) return;
    ensureAudio();
    state.ventCooldown = 1.6;
    state.ventWaves.push({
      x: state.pointer.x,
      y: state.pointer.y,
      radius: 10,
      maxRadius: 150,
      life: 0.45,
    });
    playTone(220, 0.25, "triangle", 0.09);

    for (const ember of state.embers) {
      const dist = Math.hypot(ember.x - state.pointer.x, ember.y - state.pointer.y);
      if (dist <= 150) {
        ember.temp = Math.max(450, ember.temp - 260);
        spawnSparks(ember.x, ember.y, "#7be0ff", 6);
      }
    }
  }

  function updateHUD() {
    scoreEl.textContent = state.score.toLocaleString();
    comboEl.textContent = `x${state.combo}`;
    shiftEl.textContent = state.shift;
    const livesCount = Math.max(0, Math.ceil(state.integrity / 34));
    livesEl.textContent = "♥".repeat(livesCount) + "♡".repeat(3 - livesCount);
    gravityEl.textContent = GRAVITY_DIRS[state.gravityIndex].label;
    const gravInterval = state.shift >= 3 ? 3 : 5;
    actionsEl.textContent = `${state.validActions % gravInterval} / ${gravInterval}`;
    bandEl.textContent = `${state.bandMin}°C – ${state.bandMax}°C`;
    const pct = Math.max(0, Math.min(100, Math.round(state.integrity)));
    integrityVal.textContent = `${pct}%`;
    integrityBar.style.width = `${pct}%`;

    kilnTempEl.textContent = `${Math.round(state.kilnTemp)}°C`;
    if (state.kilnTemp < state.bandMin) {
      kilnStatusEl.textContent = "UNDER-FIRED";
      kilnStatusEl.className = "kiln-status cold";
    } else if (state.kilnTemp > state.bandMax) {
      kilnStatusEl.textContent = "OVER-FIRED";
      kilnStatusEl.className = "kiln-status hot";
    } else {
      kilnStatusEl.textContent = "OPTIMAL";
      kilnStatusEl.className = "kiln-status optimal";
    }
  }

  function startGame() {
    ensureAudio();
    state.running = true;
    state.score = 0;
    state.combo = 1;
    state.maxCombo = 1;
    state.scanned = 0;
    state.validActions = 0;
    state.gravityIndex = 0;
    state.peakTemp = 0;
    state.shift = state.startShift;
    state.integrity = 100;
    state.kilnTemp = 980;
    state.embers = [];
    state.drafts = [];
    state.fragileCores = [
      { x: state.width * 0.24, y: state.height * 0.26, hp: 100, radius: 22 },
      { x: state.width * 0.5, y: state.height * 0.2, hp: 100, radius: 22 },
      { x: state.width * 0.76, y: state.height * 0.26, hp: 100, radius: 22 },
    ];
    state.sparks = [];
    state.popups = [];
    state.ventWaves = [];
    state.spawnTimer = 0.2;
    state.draftTimer = 2.5;
    state.playerInvuln = 0;
    state.ventCooldown = 0;
    state.player.x = state.width / 2;
    state.player.y = state.height * 0.72;

    startOverlay.classList.remove("active");
    gameoverOverlay.classList.remove("active");
    startMusic();
    updateHUD();
  }

  function endGame(won = false) {
    state.running = false;
    stopMusic();
    finalScoreEl.textContent = state.score.toLocaleString();
    finalComboEl.textContent = `x${state.maxCombo}`;
    finalScannedEl.textContent = state.scanned;
    finalTempEl.textContent = `${Math.round(state.peakTemp)}°C`;

    if (won) {
      endBadgeEl.textContent = `LEVEL ${state.startShift} CLEARED`;
      endBadgeEl.className = "badge";
      endTitleEl.textContent = state.startShift >= 3 ? "FORGE MASTERED!" : "LEVEL COMPLETE";
      nextLevelBtn.style.display = state.startShift < 3 ? "block" : "none";
      playLevelUpSound();
    } else {
      endBadgeEl.textContent = "THERMAL CONTAINMENT LOST";
      endBadgeEl.className = "badge danger";
      endTitleEl.textContent = "SHIFT ENDED";
      nextLevelBtn.style.display = "none";
      playTone(130, 0.45, "sawtooth", 0.1);
    }
    gameoverOverlay.classList.add("active");
  }

  function getPyrometerNodes() {
    const { width, height, embers } = state;
    const avgTemp =
      embers.length > 0
        ? embers.reduce((sum, e) => sum + e.temp, 0) / embers.length
        : 650;
    const peakTemp =
      embers.length > 0
        ? Math.max(...embers.map((e) => e.temp))
        : 700;

    const nodes = [
      { label: "NODE A • HEARTH", x: 54, temp: avgTemp },
      { label: "NODE B • CRUCIBLE", x: width - 54, temp: peakTemp },
    ];
    if (state.shift >= 2) {
      nodes.push({ label: "NODE C • ANVIL", x: 142, temp: (avgTemp + peakTemp) / 2 });
    }
    if (state.shift >= 3) {
      nodes.push({ label: "NODE D • FLUE", x: width - 142, temp: state.kilnTemp });
    }
    const y = height - 92;
    return nodes.map((n) => ({ ...n, y, rx: n.x - 36, ry: y - 68, rw: 72, rh: 142 }));
  }

  function resolveCircleRect(circle, rx, ry, rw, rh) {
    const closestX = Math.max(rx, Math.min(circle.x, rx + rw));
    const closestY = Math.max(ry, Math.min(circle.y, ry + rh));
    const dx = circle.x - closestX;
    const dy = circle.y - closestY;
    const dist = Math.hypot(dx, dy);
    if (dist < circle.radius && dist > 0.0001) {
      const push = circle.radius - dist;
      circle.x += (dx / dist) * push;
      circle.y += (dy / dist) * push;
    }
  }

  function resolveCircleCircle(a, bx, by, br) {
    const dx = a.x - bx;
    const dy = a.y - by;
    const dist = Math.hypot(dx, dy);
    const minDist = a.radius + br;
    if (dist < minDist && dist > 0.0001) {
      const push = minDist - dist;
      a.x += (dx / dist) * push;
      a.y += (dy / dist) * push;
      return true;
    }
    return false;
  }

  function update(dt) {
    if (!state.running) return;

    state.ventCooldown = Math.max(0, state.ventCooldown - dt);
    state.playerInvuln = Math.max(0, state.playerInvuln - dt);
    const nextShift = state.startShift + Math.floor(state.scanned / 8);
    if (nextShift > state.shift) {
      state.shift = nextShift;
      addPopup(state.width / 2, state.height * 0.28, `LEVEL ${state.shift} REACHED!`, "#ffd166");
      playLevelUpSound();
    }

    // Narrower target band in Level 3 for advanced Pyrometer challenge
    if (state.shift >= 3) {
      state.bandMin = 900;
      state.bandMax = 1100;
    } else {
      state.bandMin = 850;
      state.bandMax = 1150;
    }

    // Kiln temperature drift & integrity feedback
    state.kilnTemp = Math.max(450, Math.min(1500, state.kilnTemp + (12 + state.shift * 3) * dt));
    if (state.kilnTemp > 1250 || state.kilnTemp < 700) {
      state.integrity -= 3.2 * dt;
    }

    // Fragile cores: damaged by excessive furnace/kiln temperatures (> 1150°C)
    for (let i = state.fragileCores.length - 1; i >= 0; i--) {
      const core = state.fragileCores[i];
      if (state.kilnTemp > state.bandMax) {
        const excess = (state.kilnTemp - state.bandMax) / 100;
        core.hp -= (4.5 + excess * 6) * dt;
      } else if (state.kilnTemp >= state.bandMin) {
        core.hp = Math.min(100, core.hp + 2.0 * dt);
      }

      if (core.hp <= 0) {
        state.integrity -= 20;
        state.combo = 1;
        addPopup(core.x, core.y, "CORE SHATTERED!", "#ff3b30");
        spawnSparks(core.x, core.y, "#7be0ff", 24);
        playTone(140, 0.35, "sawtooth", 0.1);
        state.fragileCores.splice(i, 1);
      }
    }

    // Player movement (Keyboard WASD/Arrows + smooth Mouse follow when no keys held)
    let moveX = 0;
    let moveY = 0;
    if (state.keys["KeyW"] || state.keys["ArrowUp"]) moveY -= 1;
    if (state.keys["KeyS"] || state.keys["ArrowDown"]) moveY += 1;
    if (state.keys["KeyA"] || state.keys["ArrowLeft"]) moveX -= 1;
    if (state.keys["KeyD"] || state.keys["ArrowRight"]) moveX += 1;

    if (moveX !== 0 || moveY !== 0) {
      const len = Math.hypot(moveX, moveY);
      state.player.x += (moveX / len) * state.player.speed * dt;
      state.player.y += (moveY / len) * state.player.speed * dt;
    } else {
      const dx = state.pointer.x - state.player.x;
      const dy = state.pointer.y - state.player.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 6) {
        const step = Math.min(dist, state.player.speed * 0.75 * dt);
        state.player.x += (dx / dist) * step;
        state.player.y += (dy / dist) * step;
      }
    }

    state.player.x = Math.max(state.player.radius, Math.min(state.width - state.player.radius, state.player.x));
    state.player.y = Math.max(state.player.radius, Math.min(state.height - state.player.radius, state.player.y));
    state.player.angle = Math.atan2(state.pointer.y - state.player.y, state.pointer.x - state.player.x);

    // Accurate collisions: Player vs Pyrometer Nodes
    for (const node of getPyrometerNodes()) {
      resolveCircleRect(state.player, node.rx, node.ry, node.rw, node.rh);
    }

    // Player vs Blast Furnace Hearth (dangerous core zone)
    const furnaceR = Math.min(state.width * 0.34, 240);
    const fx = state.width / 2;
    const fy = state.height + 10;
    if (resolveCircleCircle(state.player, fx, fy, furnaceR * 0.72)) {
      if (state.playerInvuln <= 0) {
        state.playerInvuln = 0.9;
        state.integrity -= 10;
        addPopup(state.player.x, state.player.y - 20, "FURNACE HEAT!", "#ff6b35");
        spawnSparks(state.player.x, state.player.y, "#ffae34", 12);
        playTone(170, 0.2, "sawtooth", 0.07);
      }
    }

    // Player vs Fragile Cores (solid obstacle)
    for (const core of state.fragileCores) {
      resolveCircleCircle(state.player, core.x, core.y, core.radius);
    }

    // Player vs Overheated Embers (dangerous zone)
    for (const ember of state.embers) {
      if (
        ember.temp >= 1200 &&
        state.playerInvuln <= 0 &&
        Math.hypot(ember.x - state.player.x, ember.y - state.player.y) <= ember.radius + state.player.radius
      ) {
        state.playerInvuln = 0.85;
        state.integrity -= 8;
        state.combo = 1;
        addPopup(state.player.x, state.player.y - 20, "SCORCHED!", "#ff4d6d");
        spawnSparks(state.player.x, state.player.y, "#ff4d6d", 12);
        playTone(180, 0.2, "square", 0.07);
      }
    }

    const spawnInterval = Math.max(0.65, 1.85 - (state.shift - 1) * 0.12);
    state.spawnTimer -= dt;
    if (state.spawnTimer <= 0 && state.embers.length < 14) {
      spawnEmber();
      state.spawnTimer = spawnInterval;
    }

    // Charcoal drafts in Level 2 and Level 3 (shift >= 2)
    if (state.shift >= 2) {
      state.draftTimer -= dt;
      if (state.draftTimer <= 0) {
        const count = state.shift >= 3 ? 2 : 1;
        for (let k = 0; k < count; k++) {
          const horizontal = state.shift >= 3 ? k === 0 : Math.random() < 0.5;
          const fromStart = Math.random() < 0.5;
          const speed = state.shift >= 3 ? 380 : 270;
          const lane = horizontal
            ? rand(80, Math.max(120, state.height - 80))
            : rand(100, Math.max(140, state.width - 100));
          state.drafts.push({
            horizontal,
            fromStart,
            lane,
            pos: horizontal ? (fromStart ? -40 : state.width + 40) : (fromStart ? -40 : state.height + 40),
            vx: horizontal ? (fromStart ? speed : -speed) : 0,
            vy: horizontal ? 0 : (fromStart ? speed : -speed),
            radius: state.shift >= 3 ? 32 : 28,
            warnTimer: state.shift >= 3 ? 1.15 : 1.35,
          });
        }
        state.draftTimer = state.shift >= 3 ? 2.8 : 4.6;
      }
    }

    for (let i = state.drafts.length - 1; i >= 0; i--) {
      const d = state.drafts[i];
      if (d.warnTimer > 0) {
        d.warnTimer -= dt;
        continue;
      }
      d.pos += (d.horizontal ? d.vx : d.vy) * dt;
      const dx = d.horizontal ? d.pos : d.lane;
      const dy = d.horizontal ? d.lane : d.pos;

      // Collision with player
      if (
        state.playerInvuln <= 0 &&
        Math.hypot(dx - state.player.x, dy - state.player.y) <= d.radius + state.player.radius
      ) {
        state.playerInvuln = 1.0;
        state.integrity -= 12;
        state.combo = 1;
        addPopup(state.player.x, state.player.y - 20, "CHARCOAL DRAFT!", "#ff6b6b");
        spawnSparks(state.player.x, state.player.y, "#555", 16);
        playTone(150, 0.25, "sawtooth", 0.08);
      }

      if (
        (d.horizontal && (d.pos < -80 || d.pos > state.width + 80)) ||
        (!d.horizontal && (d.pos < -80 || d.pos > state.height + 80))
      ) {
        state.drafts.splice(i, 1);
      }
    }

    const scanning = state.pointer.down || state.spaceDown;
    let activeEmber = null;
    let bestDist = Infinity;

    const grav = GRAVITY_DIRS[state.gravityIndex];
    for (const ember of state.embers) {
      ember.vx += grav.gx * 18 * dt;
      ember.vy += grav.gy * 18 * dt;
      ember.x += ember.vx * dt;
      ember.y += ember.vy * dt;
      ember.pulse += dt * 4;
      ember.temp += ember.heatRate * dt;

      if (ember.temp > state.peakTemp) state.peakTemp = ember.temp;

      if (ember.x < ember.radius || ember.x > state.width - ember.radius) ember.vx *= -1;
      if (ember.y < ember.radius || ember.y > state.height - ember.radius) ember.vy *= -1;

      const dist = Math.hypot(ember.x - state.pointer.x, ember.y - state.pointer.y);
      if (dist <= ember.radius + 26 && dist < bestDist) {
        bestDist = dist;
        activeEmber = ember;
      }
    }

    for (let i = state.embers.length - 1; i >= 0; i--) {
      const ember = state.embers[i];

      if (scanning && ember === activeEmber) {
        ember.scanProgress += dt * (ember.isCore ? 1.4 : 1.9);
        if (ember.scanProgress >= 1) {
          const inBand = ember.temp >= state.bandMin && ember.temp <= state.bandMax;
          const colorMatch = ember.filament === state.activeFilament;
          if (inBand && colorMatch) {
            const base = ember.isCore ? 300 : 100;
            const pts = Math.round(base * 1.5) * state.combo;
            state.score += pts;
            state.scanned += 1;
            state.validActions += 1;
            state.combo = Math.min(12, state.combo + 1);
            state.maxCombo = Math.max(state.maxCombo, state.combo);
            state.integrity = Math.min(100, state.integrity + 5);
            addPopup(ember.x, ember.y, `MATCH +${pts}`, FILAMENT_COLORS[ember.filament]);
            spawnSparks(ember.x, ember.y, FILAMENT_COLORS[ember.filament], 18);
            playTone(540 + state.combo * 35, 0.14, "sine", 0.08);

            const gravInterval = state.shift >= 3 ? 3 : 5;
            if (state.validActions % gravInterval === 0) {
              const step = state.shift >= 3 ? 1 + (state.validActions % 2) : 1;
              state.gravityIndex = (state.gravityIndex + step) % 4;
              addPopup(
                state.width / 2,
                state.height * 0.35,
                `GRAVITY SHIFT (${GRAVITY_DIRS[state.gravityIndex].label})`,
                "#7be0ff"
              );
              playTone(660, 0.22, "triangle", 0.09);
            }
          } else if (inBand) {
            state.combo = 1;
            state.integrity -= 6;
            addPopup(ember.x, ember.y, "COLOR MISMATCH!", "#ff9f43");
            spawnSparks(ember.x, ember.y, "#ff9f43", 10);
            playTone(230, 0.18, "triangle", 0.06);
          } else {
            state.combo = 1;
            state.integrity -= 10;
            addPopup(ember.x, ember.y, "OFF-BAND!", "#ff6b6b");
            spawnSparks(ember.x, ember.y, "#ff4d6d", 10);
            playTone(190, 0.2, "square", 0.06);
          }
          state.embers.splice(i, 1);
          continue;
        }
      } else {
        ember.scanProgress = Math.max(0, ember.scanProgress - dt * 1.4);
      }

      // Overheat explosion
      if (ember.temp >= 1450) {
        state.integrity -= ember.isCore ? 20 : 14;
        state.combo = 1;
        addPopup(ember.x, ember.y, "THERMAL SURGE!", "#ff3b30");
        spawnSparks(ember.x, ember.y, "#ff3b30", 22);
        playTone(110, 0.3, "sawtooth", 0.09);
        state.embers.splice(i, 1);
      }
    }

    for (let i = state.sparks.length - 1; i >= 0; i--) {
      const s = state.sparks[i];
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.life -= dt;
      if (s.life <= 0) state.sparks.splice(i, 1);
    }

    for (let i = state.popups.length - 1; i >= 0; i--) {
      const p = state.popups[i];
      p.y -= 36 * dt;
      p.life -= dt;
      if (p.life <= 0) state.popups.splice(i, 1);
    }

    for (let i = state.ventWaves.length - 1; i >= 0; i--) {
      const w = state.ventWaves[i];
      w.radius += (w.maxRadius / 0.45) * dt;
      w.life -= dt;
      if (w.life <= 0) state.ventWaves.splice(i, 1);
    }

    // Ambient rising forge sparks
    if (state.ambientSparks.length < 36 && Math.random() < 0.45) {
      state.ambientSparks.push({
        x: rand(state.width * 0.15, state.width * 0.85),
        y: state.height - rand(10, 50),
        vx: rand(-14, 14),
        vy: rand(-55, -24),
        life: rand(1.4, 3.0),
        maxLife: 3.0,
        size: rand(1, 2.4),
      });
    }
    for (let i = state.ambientSparks.length - 1; i >= 0; i--) {
      const a = state.ambientSparks[i];
      a.x += a.vx * dt + Math.sin(state.time * 3 + i) * 6 * dt;
      a.y += a.vy * dt;
      a.life -= dt;
      if (a.life <= 0 || a.y < 0) state.ambientSparks.splice(i, 1);
    }

    updateHUD();
    if (state.scanned >= 8) {
      endGame(true);
      return;
    }
    if (state.integrity <= 0) {
      state.integrity = 0;
      updateHUD();
      endGame(false);
    }
  }

  function drawForgeEnvironment() {
    const { width, height, time } = state;
    const flicker = 0.92 + Math.sin(time * 7.3) * 0.05 + Math.cos(time * 13.1) * 0.03;

    // Dark metallic workshop wall
    const wallGrad = ctx.createLinearGradient(0, 0, 0, height);
    wallGrad.addColorStop(0, "#0b0a0b");
    wallGrad.addColorStop(0.55, "#151213");
    wallGrad.addColorStop(1, "#1e120d");
    ctx.fillStyle = wallGrad;
    ctx.fillRect(0, 0, width, height);

    // Brushed steel vertical seams & rivets
    const panelW = 140;
    ctx.strokeStyle = "rgba(255, 255, 255, 0.035)";
    ctx.lineWidth = 1;
    for (let x = panelW; x < width; x += panelW) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
      ctx.stroke();

      ctx.fillStyle = "rgba(255, 210, 170, 0.06)";
      for (let y = 36; y < height - 80; y += 90) {
        ctx.beginPath();
        ctx.arc(x - 8, y, 2, 0, Math.PI * 2);
        ctx.arc(x + 8, y, 2, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Glowing furnace hearth at bottom center
    const fx = width / 2;
    const fy = height;
    const furnaceR = Math.min(width * 0.34, 240);

    const hearthGlow = ctx.createRadialGradient(fx, fy, 10, fx, fy, furnaceR * 2.1 * flicker);
    hearthGlow.addColorStop(0, "rgba(255, 190, 70, 0.42)");
    hearthGlow.addColorStop(0.35, "rgba(255, 85, 20, 0.2)");
    hearthGlow.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = hearthGlow;
    ctx.fillRect(0, 0, width, height);

    // Iron furnace arch
    ctx.save();
    ctx.fillStyle = "#161314";
    ctx.strokeStyle = "#332926";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(fx, fy + 10, furnaceR * 0.72, Math.PI, 0);
    ctx.lineTo(fx + furnaceR * 0.72, fy + 10);
    ctx.lineTo(fx - furnaceR * 0.72, fy + 10);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Roaring furnace core
    const coreGrad = ctx.createRadialGradient(fx, fy, 6, fx, fy, furnaceR * 0.56 * flicker);
    coreGrad.addColorStop(0, "#fff8dc");
    coreGrad.addColorStop(0.35, "#ffae34");
    coreGrad.addColorStop(0.75, "#d93814");
    coreGrad.addColorStop(1, "rgba(40, 10, 5, 0.9)");
    ctx.fillStyle = coreGrad;
    ctx.beginPath();
    ctx.arc(fx, fy + 10, furnaceR * 0.56, Math.PI, 0);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Ambient rising sparks
    for (const a of state.ambientSparks) {
      ctx.globalAlpha = Math.max(0, (a.life / a.maxLife) * 0.65);
      ctx.fillStyle = "#ffaa44";
      ctx.beginPath();
      ctx.arc(a.x, a.y, a.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawForgeGrid() {
    const { width, height, time } = state;
    const cols = 6;
    const rows = 6;
    const maxGridSize = Math.min(width * 0.62, height * 0.62, 420);
    const gap = Math.round(maxGridSize * 0.035);
    const cellSize = Math.floor((maxGridSize - gap * (cols - 1)) / cols);
    const totalW = cellSize * cols + gap * (cols - 1);
    const totalH = cellSize * rows + gap * (rows - 1);
    const startX = Math.round((width - totalW) / 2);
    const startY = Math.round((height - totalH) / 2) - 10;

    ctx.save();
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const x = startX + c * (cellSize + gap);
        const y = startY + r * (cellSize + gap);
        const wave = 0.65 + 0.35 * Math.sin(time * 2.2 + r * 0.55 + c * 0.55);

        ctx.shadowColor = `rgba(255, 130, 40, ${0.45 * wave})`;
        ctx.shadowBlur = 12;

        const cellGrad = ctx.createLinearGradient(x, y, x + cellSize, y + cellSize);
        cellGrad.addColorStop(0, `rgba(255, 145, 55, ${0.14 * wave})`);
        cellGrad.addColorStop(1, `rgba(180, 55, 18, ${0.12 * wave})`);
        ctx.fillStyle = cellGrad;
        ctx.fillRect(x, y, cellSize, cellSize);

        ctx.shadowBlur = 0;
        ctx.strokeStyle = `rgba(255, 170, 80, ${0.42 * wave})`;
        ctx.lineWidth = 1.5;
        ctx.strokeRect(x + 0.5, y + 0.5, cellSize - 1, cellSize - 1);
      }
    }
    ctx.restore();
  }

  function drawPlayer() {
    if (!state.running) return;
    const { x, y, radius, angle } = state.player;
    // Charcoal drafts in Level 2 and Level 3 (shift >= 2)
    if (state.shift >= 2) {
      state.draftTimer -= dt;
      if (state.draftTimer <= 0) {
        const count = state.shift >= 3 ? 2 : 1;
        for (let k = 0; k < count; k++) {
          const horizontal = state.shift >= 3 ? k === 0 : Math.random() < 0.5;
          const fromStart = Math.random() < 0.5;
          const speed = state.shift >= 3 ? 380 : 270;
          const lane = horizontal
            ? rand(80, Math.max(120, state.height - 80))
            : rand(100, Math.max(140, state.width - 100));
          state.drafts.push({
            horizontal,
            fromStart,
            lane,
            pos: horizontal ? (fromStart ? -40 : state.width + 40) : (fromStart ? -40 : state.height + 40),
            vx: horizontal ? (fromStart ? speed : -speed) : 0,
            vy: horizontal ? 0 : (fromStart ? speed : -speed),
            radius: state.shift >= 3 ? 32 : 28,
            warnTimer: state.shift >= 3 ? 1.15 : 1.35,
          });
        }
        state.draftTimer = state.shift >= 3 ? 2.8 : 4.6;
      }
    }

    for (let i = state.drafts.length - 1; i >= 0; i--) {
      const d = state.drafts[i];
      if (d.warnTimer > 0) {
        d.warnTimer -= dt;
        continue;
      }
      d.pos += (d.horizontal ? d.vx : d.vy) * dt;
      const dx = d.horizontal ? d.pos : d.lane;
      const dy = d.horizontal ? d.lane : d.pos;

      // Collision with player
      if (
        state.playerInvuln <= 0 &&
        Math.hypot(dx - state.player.x, dy - state.player.y) <= d.radius + state.player.radius
      ) {
        state.playerInvuln = 1.0;
        state.integrity -= 12;
        state.combo = 1;
        addPopup(state.player.x, state.player.y - 20, "CHARCOAL DRAFT!", "#ff6b6b");
        spawnSparks(state.player.x, state.player.y, "#555", 16);
        playTone(150, 0.25, "sawtooth", 0.08);
      }

      if (
        (d.horizontal && (d.pos < -80 || d.pos > state.width + 80)) ||
        (!d.horizontal && (d.pos < -80 || d.pos > state.height + 80))
      ) {
        state.drafts.splice(i, 1);
      }
    }

    const scanning = state.pointer.down || state.spaceDown;

    // Pyrometer beam from player to reticle when scanning
    if (scanning) {
      ctx.save();
      ctx.strokeStyle = "rgba(76, 217, 100, 0.55)";
      ctx.lineWidth = 2.5;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.moveTo(x + Math.cos(angle) * radius, y + Math.sin(angle) * radius);
      ctx.lineTo(state.pointer.x, state.pointer.y);
      ctx.stroke();
      ctx.restore();
    }

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);

    // Outer metallic armor ring
    ctx.fillStyle = "#262122";
    ctx.strokeStyle = "#ff8c32";
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Pyrometer lance barrel
    ctx.fillStyle = "#3a3130";
    ctx.strokeStyle = "#ffd166";
    ctx.lineWidth = 1.5;
    ctx.fillRect(radius - 4, -4, 14, 8);
    ctx.strokeRect(radius - 4, -4, 14, 8);

    // Glowing visor core
    ctx.fillStyle = FILAMENT_COLORS[state.activeFilament] || "#ffb347";
    ctx.beginPath();
    ctx.arc(4, 0, 6, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  function drawPyrometerNodes() {
    const { bandMin, bandMax, time } = state;
    const nodes = getPyrometerNodes();
    const meterH = 96;
    const meterW = 12;

    for (const node of nodes) {
      const y = node.y;
      const norm = Math.max(0, Math.min(1, (node.temp - 400) / 1100));
      const color = tempToColor(node.temp);
      const flicker = 0.88 + 0.12 * Math.sin(time * 9 + node.x);

      ctx.save();

      // Node housing
      ctx.fillStyle = "rgba(18, 14, 14, 0.9)";
      ctx.strokeStyle = "rgba(255, 140, 50, 0.35)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(node.x - 36, y - 68, 72, 142, 10);
      ctx.fill();
      ctx.stroke();

      // Glowing filament indicator
      ctx.shadowColor = color;
      ctx.shadowBlur = 14 * norm * flicker;
      ctx.strokeStyle = color;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(node.x, y - 42, 11, Math.PI * 0.85, Math.PI * 0.15, false);
      ctx.stroke();
      ctx.shadowBlur = 0;

      // Temperature meter track
      const mx = node.x - meterW / 2;
      const my = y - 18;
      ctx.fillStyle = "rgba(255, 255, 255, 0.08)";
      ctx.fillRect(mx, my, meterW, meterH);

      // Target band marker on meter
      const bandTopNorm = (bandMax - 400) / 1100;
      const bandBotNorm = (bandMin - 400) / 1100;
      const bandY = my + meterH * (1 - bandTopNorm);
      const bandH = meterH * (bandTopNorm - bandBotNorm);
      ctx.fillStyle = "rgba(76, 217, 100, 0.25)";
      ctx.fillRect(mx - 3, bandY, meterW + 6, bandH);

      // Live meter fill
      const fillH = meterH * norm;
      ctx.fillStyle = color;
      ctx.fillRect(mx, my + meterH - fillH, meterW, fillH);

      // Labels
      ctx.fillStyle = "#b09585";
      ctx.font = "bold 9px Segoe UI, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(node.label, node.x, y - 56);

      ctx.fillStyle = "#fff3e8";
      ctx.font = "bold 11px Consolas, monospace";
      ctx.fillText(`${Math.round(node.temp)}°C`, node.x, y + meterH - 4);

      ctx.restore();
    }
  }

  function drawFragileCores() {
    const overheating = state.kilnTemp > state.bandMax;
    for (const core of state.fragileCores) {
      const hpRatio = Math.max(0, core.hp / 100);
      const color = overheating ? "#ff4d4d" : "#7be0ff";

      ctx.save();
      ctx.translate(core.x, core.y);

      // Crystal hexagon
      ctx.fillStyle = overheating ? "rgba(255, 77, 77, 0.22)" : "rgba(123, 224, 255, 0.18)";
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (Math.PI / 3) * i - Math.PI / 6;
        const px = Math.cos(a) * core.radius;
        const py = Math.sin(a) * core.radius;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Integrity ring
      ctx.strokeStyle = hpRatio > 0.4 ? "#4cd964" : "#ff3b30";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, core.radius + 6, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * hpRatio);
      ctx.stroke();

      ctx.fillStyle = "#fff3e8";
      ctx.font = "bold 10px Consolas, monospace";
      ctx.textAlign = "center";
      ctx.fillText(`${Math.round(core.hp)}%`, 0, 4);

      ctx.restore();
    }
  }

  function drawDrafts() {
    for (const d of state.drafts) {
      ctx.save();
      if (d.warnTimer > 0) {
        const pulse = 0.25 + 0.25 * Math.sin(state.time * 16);
        ctx.fillStyle = `rgba(255, 80, 40, ${pulse})`;
        ctx.strokeStyle = "rgba(255, 140, 50, 0.7)";
        ctx.lineWidth = 1.5;
        ctx.setLineDash([8, 6]);
        if (d.horizontal) {
          ctx.fillRect(0, d.lane - d.radius, state.width, d.radius * 2);
          ctx.strokeRect(0, d.lane - d.radius, state.width, d.radius * 2);
        } else {
          ctx.fillRect(d.lane - d.radius, 0, d.radius * 2, state.height);
          ctx.strokeRect(d.lane - d.radius, 0, d.radius * 2, state.height);
        }
      } else {
        const dx = d.horizontal ? d.pos : d.lane;
        const dy = d.horizontal ? d.lane : d.pos;
        const grad = ctx.createRadialGradient(dx, dy, 4, dx, dy, d.radius * 1.4);
        grad.addColorStop(0, "rgba(30, 26, 26, 0.95)");
        grad.addColorStop(0.6, "rgba(80, 40, 25, 0.7)");
        grad.addColorStop(1, "rgba(0, 0, 0, 0)");
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(dx, dy, d.radius * 1.4, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = "#ff6b35";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(dx, dy, d.radius * 0.75, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  function draw() {
    drawForgeEnvironment();
    drawForgeGrid();
    drawPyrometerNodes();
    drawFragileCores();
    drawDrafts();

    // Vent waves
    for (const w of state.ventWaves) {
      ctx.save();
      ctx.strokeStyle = `rgba(123, 224, 255, ${w.life * 1.6})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(w.x, w.y, w.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Embers
    let hoveredEmber = null;
    let bestDist = Infinity;

    for (const ember of state.embers) {
      const dist = Math.hypot(ember.x - state.pointer.x, ember.y - state.pointer.y);
      if (dist <= ember.radius + 26 && dist < bestDist) {
        bestDist = dist;
        hoveredEmber = ember;
      }

      const color = tempToColor(ember.temp);
      const glowRadius = ember.radius * (1.7 + Math.sin(ember.pulse) * 0.12);
      const grad = ctx.createRadialGradient(ember.x, ember.y, 2, ember.x, ember.y, glowRadius);
      grad.addColorStop(0, "#fff5e6");
      grad.addColorStop(0.35, color);
      grad.addColorStop(1, "rgba(0,0,0,0)");

      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(ember.x, ember.y, glowRadius, 0, Math.PI * 2);
      ctx.fill();

      // Filament color ring
      ctx.strokeStyle = FILAMENT_COLORS[ember.filament] || "#ffd166";
      ctx.lineWidth = ember.isCore ? 3.2 : 2.2;
      ctx.beginPath();
      ctx.arc(ember.x, ember.y, ember.radius * 0.72, 0, Math.PI * 2);
      ctx.stroke();

      // Scan progress arc
      if (ember.scanProgress > 0) {
        ctx.strokeStyle = "#4cd964";
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.arc(
          ember.x,
          ember.y,
          ember.radius + 8,
          -Math.PI / 2,
          -Math.PI / 2 + Math.PI * 2 * ember.scanProgress
        );
        ctx.stroke();
      }

      // Temperature label
      ctx.fillStyle = "#fff3e8";
      ctx.font = "bold 12px Consolas, monospace";
      ctx.textAlign = "center";
      ctx.fillText(`${Math.round(ember.temp)}°C`, ember.x, ember.y + ember.radius + 18);
    }

    // Sparks
    for (const s of state.sparks) {
      ctx.globalAlpha = Math.max(0, s.life / s.maxLife);
      ctx.fillStyle = s.color;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Popups
    for (const p of state.popups) {
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.fillStyle = p.color;
      ctx.font = "bold 15px Segoe UI, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(p.text, p.x, p.y);
    }
    ctx.globalAlpha = 1;

    // Pyrometer reticle
    drawPlayer();
    if (state.running) {
      ctx.save();
      ctx.fillStyle = "rgba(18, 14, 14, 0.85)";
      ctx.strokeStyle = "rgba(255, 140, 50, 0.35)";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.roundRect(14, 14, 146, 28, 6);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#ffd166";
      ctx.font = "bold 11px Consolas, monospace";
      ctx.textAlign = "left";
      ctx.fillText(`GRAVITY: ${GRAVITY_DIRS[state.gravityIndex].label}`, 24, 32);
      ctx.restore();
    }
    if (state.running) {
      const { x, y } = state.pointer;
      // Charcoal drafts in Level 2 and Level 3 (shift >= 2)
    if (state.shift >= 2) {
      state.draftTimer -= dt;
      if (state.draftTimer <= 0) {
        const count = state.shift >= 3 ? 2 : 1;
        for (let k = 0; k < count; k++) {
          const horizontal = state.shift >= 3 ? k === 0 : Math.random() < 0.5;
          const fromStart = Math.random() < 0.5;
          const speed = state.shift >= 3 ? 380 : 270;
          const lane = horizontal
            ? rand(80, Math.max(120, state.height - 80))
            : rand(100, Math.max(140, state.width - 100));
          state.drafts.push({
            horizontal,
            fromStart,
            lane,
            pos: horizontal ? (fromStart ? -40 : state.width + 40) : (fromStart ? -40 : state.height + 40),
            vx: horizontal ? (fromStart ? speed : -speed) : 0,
            vy: horizontal ? 0 : (fromStart ? speed : -speed),
            radius: state.shift >= 3 ? 32 : 28,
            warnTimer: state.shift >= 3 ? 1.15 : 1.35,
          });
        }
        state.draftTimer = state.shift >= 3 ? 2.8 : 4.6;
      }
    }

    for (let i = state.drafts.length - 1; i >= 0; i--) {
      const d = state.drafts[i];
      if (d.warnTimer > 0) {
        d.warnTimer -= dt;
        continue;
      }
      d.pos += (d.horizontal ? d.vx : d.vy) * dt;
      const dx = d.horizontal ? d.pos : d.lane;
      const dy = d.horizontal ? d.lane : d.pos;

      // Collision with player
      if (
        state.playerInvuln <= 0 &&
        Math.hypot(dx - state.player.x, dy - state.player.y) <= d.radius + state.player.radius
      ) {
        state.playerInvuln = 1.0;
        state.integrity -= 12;
        state.combo = 1;
        addPopup(state.player.x, state.player.y - 20, "CHARCOAL DRAFT!", "#ff6b6b");
        spawnSparks(state.player.x, state.player.y, "#555", 16);
        playTone(150, 0.25, "sawtooth", 0.08);
      }

      if (
        (d.horizontal && (d.pos < -80 || d.pos > state.width + 80)) ||
        (!d.horizontal && (d.pos < -80 || d.pos > state.height + 80))
      ) {
        state.drafts.splice(i, 1);
      }
    }

    const scanning = state.pointer.down || state.spaceDown;
      ctx.save();
      ctx.strokeStyle = scanning ? "#4cd964" : "#ffb347";
      ctx.lineWidth = 1.8;

      ctx.beginPath();
      ctx.arc(x, y, 22, 0, Math.PI * 2);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(x - 30, y);
      ctx.lineTo(x - 12, y);
      ctx.moveTo(x + 12, y);
      ctx.lineTo(x + 30, y);
      ctx.moveTo(x, y - 30);
      ctx.lineTo(x, y - 12);
      ctx.moveTo(x, y + 12);
      ctx.lineTo(x, y + 30);
      ctx.stroke();

      if (hoveredEmber) {
        ctx.fillStyle = "#ffd166";
        ctx.font = "bold 12px Consolas, monospace";
        ctx.textAlign = "left";
        ctx.fillText(`PYRO: ${Math.round(hoveredEmber.temp)}°C`, x + 28, y - 18);
      }
      ctx.restore();
    }
  }

  function loop(ts) {
    const dt = Math.min(0.05, (ts - state.lastTime) / 1000 || 0);
    state.lastTime = ts;
    state.time += dt;
    update(dt);
    draw();
    requestAnimationFrame(loop);
  }

  // Input handlers
  canvas.addEventListener("pointermove", (e) => {
    const rect = canvas.getBoundingClientRect();
    state.pointer.x = e.clientX - rect.left;
    state.pointer.y = e.clientY - rect.top;
  });

  canvas.addEventListener("pointerdown", (e) => {
    if (e.button === 2) {
      triggerVent();
      return;
    }
    ensureAudio();
    state.pointer.down = true;
  });

  window.addEventListener("pointerup", () => {
    state.pointer.down = false;
  });

  canvas.addEventListener("contextmenu", (e) => e.preventDefault());

  window.addEventListener("keydown", (e) => {
    state.keys[e.code] = true;
    if (e.code === "Space") {
      e.preventDefault();
      state.spaceDown = true;
    } else if (e.key === "e" || e.key === "E") {
      triggerVent();
    } else if (e.key === "1") {
      setFilament("red");
    } else if (e.key === "2") {
      setFilament("blue");
    } else if (e.key === "3") {
      setFilament("yellow");
    } else if (e.key === "4") {
      setFilament("green");
    } else if (e.key === "q" || e.key === "Q") {
      const idx = (FILAMENT_KEYS.indexOf(state.activeFilament) + 1) % FILAMENT_KEYS.length;
      setFilament(FILAMENT_KEYS[idx]);
    } else if (e.key === "z" || e.key === "Z") {
      adjustKiln(-65);
    } else if (e.key === "x" || e.key === "X") {
      adjustKiln(65);
    }
  });

  window.addEventListener("keyup", (e) => {
    state.keys[e.code] = false;
    if (e.code === "Space") {
      state.spaceDown = false;
    }
  });

  function showMenuView(view) {
    menuMain.classList.remove("active");
    menuInstructions.classList.remove("active");
    menuLevels.classList.remove("active");
    view.classList.add("active");
  }

  instructionsBtn.addEventListener("click", () => showMenuView(menuInstructions));
  levelsBtn.addEventListener("click", () => showMenuView(menuLevels));
  backFromInstructions.addEventListener("click", () => showMenuView(menuMain));
  backFromLevels.addEventListener("click", () => showMenuView(menuMain));

  levelCards.forEach((card) => {
    card.addEventListener("click", () => {
      levelCards.forEach((c) => c.classList.remove("active"));
      card.classList.add("active");
      state.startShift = Number(card.dataset.shift) || 1;
      selectedLevelLabel.textContent = card.dataset.label;
      showMenuView(menuMain);
    });
  });

  function adjustKiln(delta) {
    if (!state.running) return;
    ensureAudio();
    state.kilnTemp = Math.max(450, Math.min(1500, state.kilnTemp + delta));
    playTone(delta > 0 ? 340 : 210, 0.12, "triangle", 0.07);
    addPopup(
      state.player.x,
      state.player.y - 24,
      delta > 0 ? `STOKE +${delta}°C` : `COOL ${delta}°C`,
      delta > 0 ? "#ff9f2e" : "#7be0ff"
    );
    updateHUD();
  }

  kilnCoolBtn.addEventListener("click", () => adjustKiln(-65));
  kilnStokeBtn.addEventListener("click", () => adjustKiln(65));

  function setFilament(color) {
    state.activeFilament = color;
    swatches.forEach((s) => {
      s.classList.toggle("active", s.dataset.color === color);
    });
    playTone(420, 0.06, "sine", 0.04);
  }

  swatches.forEach((s) => {
    s.addEventListener("click", () => setFilament(s.dataset.color));
  });

  startBtn.addEventListener("click", startGame);
  restartBtn.addEventListener("click", startGame);
  nextLevelBtn.addEventListener("click", () => {
    if (state.startShift < 3) {
      state.startShift += 1;
    }
    startGame();
  });

  requestAnimationFrame(loop);
})();

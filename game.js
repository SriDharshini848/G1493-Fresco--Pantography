(() => {
  "use strict";

  const canvas = document.querySelector("#game-canvas");
  const ctx = canvas.getContext("2d");
  const slider = document.querySelector("#scale-slider");
  const scaleValue = document.querySelector("#scale-value");
  const scaleHint = document.querySelector("#scale-hint");
  const timerValue = document.querySelector("#timer-value");
  const timerFill = document.querySelector("#timer-fill");
  const timerCaption = document.querySelector("#timer-caption");
  const scoreValue = document.querySelector("#score-value");
  const bestValue = document.querySelector("#best-value");
  const pauseButton = document.querySelector("#pause-button");
  const restartButton = document.querySelector("#restart-button");
  const soundButton = document.querySelector("#sound-button");
  const homeLink = document.querySelector("#home-link");
  const liveRegion = document.querySelector("#live-region");

  const W = canvas.width;
  const H = canvas.height;
  const BOARD = { x: 357, y: 112, w: 706, h: 470 };
  const STORE_KEY = "g1493-fresco-pantograph-v1";
  const themes = [
    { name: "Beginner Fresco", subtitle: "THE APPRENTICE'S FIRST DOME", color: "#b86b48", accent: "#edbd70", current: 0, dry: 92 },
    { name: "Dual Target Challenge", subtitle: "THE PAIRED TRANSEPT", color: "#5c8b87", accent: "#cda35d", current: 0.25, dry: 82 },
    { name: "Tide Current Trials", subtitle: "THE TURNING LAGOON", color: "#4b8fa1", accent: "#e1bc6c", current: 0.5, dry: 72 },
    { name: "Master Fresco Challenge", subtitle: "THE HIGH SCAFFOLD", color: "#7772a0", accent: "#efad65", current: 0.72, dry: 64 },
    { name: "Grand Master Fresco Finale", subtitle: "THE IMMORTAL CUPOLA", color: "#a35550", accent: "#f0c875", current: 0.95, dry: 57 }
  ];
  const patterns = [
    [[.13,.53],[.30,.53],[.48,.53],[.68,.53],[.87,.53]],
    [[.14,.72],[.34,.43],[.52,.62],[.70,.32],[.87,.48]],
    [[.13,.34],[.32,.34],[.32,.68],[.54,.68],[.54,.36],[.86,.36]],
    [[.13,.69],[.32,.43],[.51,.64],[.70,.39],[.87,.61]],
    [[.14,.50],[.29,.50],[.42,.30],[.57,.30],[.72,.60],[.87,.60]],
    [[.14,.68],[.29,.32],[.48,.52],[.65,.32],[.86,.68]]
  ];
  const phaseNames = [
    ["The First Stroke", "The Steady Hand", "A Measured Arc", "The Scaffolder's Mark", "Lime Before Sunset", "Apprentice's Seal"],
    ["Twin Cartoni", "The Forked Nave", "Paired Saints", "Split Scaffold", "Twofold Halo", "The Joined Vault"],
    ["First Ebb", "Lantern Flood", "Crosscurrent", "Reversing Channel", "Tide Marks", "When the Moon Turns"],
    ["High Scaffold", "The Celestial Grid", "The Long Vault", "Counterweight", "The Vanishing Point", "The Master's Hand"],
    ["Double Corona", "Storm over the Cupola", "The Turning Saints", "Last Lime", "The Golden Reversal", "The Infinite Dome"]
  ];

  function makePhases(levelIndex) {
    return Array.from({ length: 6 }, (_, index) => {
      const number = levelIndex * 6 + index;
      const dual = levelIndex > 0 && (index === 1 || index === 4 || (levelIndex === 4 && index === 0));
      const pattern = patterns[(index + levelIndex) % patterns.length];
      const path = pattern.map(([x, y], i) => ({
        x: clamp(.5 + (x - .5) * (1 + levelIndex * .055) + (index % 2 ? levelIndex * .009 : -levelIndex * .007) + ((number % 3) - 1) * .022 * (i % 2 ? 1 : -1), .11, .89),
        y: clamp(.5 + (y - .5) * (1 + levelIndex * .07) + (index % 3 - 1) * .012 * (i % 2 ? -1 : 1), .12, .88)
      }));
      const obstacles = Math.min(1 + levelIndex + Math.floor(index / 2), 5);
      return {
        number, name: phaseNames[levelIndex][index], dual, path,
        scale: Number((0.82 + levelIndex * 0.27 + (index % 3) * 0.13).toFixed(2)),
        duration: themes[levelIndex].dry - index * 2 - (levelIndex ? 4 : 0),
        obstacles, current: themes[levelIndex].current * ((index % 2) ? 1 : -1),
        speed: 0.42 + levelIndex * 0.14 + index * 0.035
      };
    });
  }
  const levels = themes.map((theme, index) => ({ ...theme, phases: makePhases(index) }));
  const allPhases = levels.flatMap(level => level.phases);
  let saved = loadProgress();
  let screen = "menu";
  let phaseIndex = 0;
  let phase = allPhases[0];
  let phaseState = "ready";
  let stateBeforePause = "ready";
  let remaining = phase.duration;
  let phaseScore = 0;
  let score = Number(saved.score) || 0;
  let best = Number(saved.best) || 0;
  let unlocked = Math.max(1, Math.min(5, Number(saved.unlocked) || 1));
  let completed = Math.max(0, Math.min(30, Number(saved.completed) || 0));
  let scale = 1;
  let progress = 0;
  let pointerDown = false;
  let mouseDown = false;
  let pointer = { x: BOARD.x + BOARD.w * .13, y: BOARD.y + BOARD.h * .53 };
  let keys = new Set();
  let obstacles = [];
  let lastTime = 0;
  let animationTime = 0;
  let overlay = null;
  let muted = false;
  let audio = null;
  let musicTimer = null;
  let musicStep = 0;
  let tide = 1;
  let tideClock = 0;
  let feedback = "";
  let feedbackUntil = 0;

  function loadProgress() {
    try {
      const progressData = JSON.parse(localStorage.getItem(STORE_KEY) || "{}");
      return progressData && typeof progressData === "object" && !Array.isArray(progressData) ? progressData : {};
    }
    catch (error) {
      console.warn("Saved fresco progress could not be read.", error);
      return {};
    }
  }

  function persistProgress() {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify({ score, best, unlocked, completed }));
      document.querySelector("#save-status").textContent = "Your progress is kept in this browser.";
    } catch (error) {
      document.querySelector("#save-status").textContent = "Browser storage is unavailable; progress won't persist.";
      console.warn("Fresco progress could not be saved.", error);
    }
  }

  function announce(message) { liveRegion.textContent = message; }
  function hasMovementKey() {
    return ["w", "a", "s", "d", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].some(key => keys.has(key));
  }
  function clamp(value, min, max) { return Math.max(min, Math.min(max, value)); }
  function currentLevelIndex() { return Math.floor(phaseIndex / 6); }
  function phaseFor(index) { return allPhases[clamp(index, 0, allPhases.length - 1)]; }
  function boardPoint(point) { return { x: BOARD.x + point.x * BOARD.w, y: BOARD.y + point.y * BOARD.h }; }
  function idealScale() { return phase.scale; }
  function scaleIsReady() { return Math.abs(scale - idealScale()) <= 0.075; }

  function initializeObstacles() {
    const start = targetPath()[0];
    obstacles = Array.from({ length: phase.obstacles }, (_, index) => {
      const seed = (phase.number * 19 + index * 37) % 97;
      const obstacle = {
        x: BOARD.x + BOARD.w * (.24 + ((seed * 7) % 55) / 100),
        y: BOARD.y + BOARD.h * (.20 + ((seed * 11) % 59) / 100),
        radius: 11 + (index % 3) * 3,
        axis: index % 2 ? "y" : "x",
        range: 24 + (index % 3) * 12,
        offset: seed / 97 * Math.PI * 2,
        speed: .8 + index * .12
      };
      if (Math.hypot(obstacle.x - start.x, obstacle.y - start.y) < 70) {
        obstacle.x = BOARD.x + BOARD.w * .93;
        obstacle.y = BOARD.y + BOARD.h * .91;
      }
      return obstacle;
    });
  }

  function startPhase(index, showOverlay = false) {
    phaseIndex = clamp(index, 0, 29);
    phase = phaseFor(phaseIndex);
    scale = 1;
    slider.value = String(scale);
    phaseState = "ready";
    remaining = phase.duration;
    phaseScore = 0;
    progress = 0;
    pointerDown = false;
    mouseDown = false;
    keys.clear();
    tide = phase.current < 0 ? -1 : 1;
    tideClock = 0;
    overlay = showOverlay ? { type: "phase", title: `Movement ${phase.number + 1}`, text: "The studio is ready. Set the pantograph to its marked scale, then trace the gilded guide." } : null;
    initializeObstacles();
    pointer = targetPath()[0];
    updateHud();
    announce(`${levels[currentLevelIndex()].name}, movement ${phase.number + 1} of 30.`);
    if (showOverlay) screen = "play";
  }

  function updateHud() {
    scaleValue.textContent = `${scale.toFixed(2)}×`;
    scaleHint.textContent = scaleIsReady() ? "The arms are aligned. Begin your stroke." : `Target ratio ${idealScale().toFixed(2)}× · adjust to align`;
    slider.setAttribute("aria-valuetext", `${scale.toFixed(2)} times`);
    timerValue.textContent = `${Math.ceil(Math.max(0, remaining))}s`;
    const ratio = phase.duration ? clamp(remaining / phase.duration, 0, 1) : 0;
    timerFill.style.width = `${ratio * 100}%`;
    timerFill.classList.toggle("warning", ratio < .27);
    timerCaption.textContent = phaseState === "ready" ? "The lime is fresh. Your time begins with the first stroke." : ratio < .27 ? "The plaster is setting — finish the tracing." : "The lime is soft; steady work leaves a finer impression.";
    scoreValue.textContent = String(score);
    bestValue.textContent = String(best);
    const pauseState = phaseState === "paused" ? "paused" : "active";
    if (pauseButton.dataset.state !== pauseState) {
      pauseButton.innerHTML = phaseState === "paused" ? "▶ <span>Resume</span>" : "Ⅱ <span>Pause</span>";
      pauseButton.dataset.state = pauseState;
    }
    document.title = `Movement ${phase.number + 1} · G1493: Fresco Pantograph`;
  }

  function beginTracing() {
    if (!scaleIsReady()) {
      feedback = "ALIGN THE BRASS SCALE FIRST";
      feedbackUntil = animationTime + 1.8;
      sound("wrong");
      return false;
    }
    if (phaseState === "ready") {
      phaseState = "drawing";
      remaining = phase.duration;
    }
    return phaseState === "drawing";
  }

  function targetPath(lane = 0) {
    const offset = lane ? .22 : 0;
    return phase.path.map(point => boardPoint({
      x: clamp(point.x + offset, .1, .9),
      y: lane ? .5 + (point.y - .5) * .68 : point.y
    }));
  }

  function projectToSegment(point, a, b) {
    const dx = b.x - a.x, dy = b.y - a.y;
    const lengthSq = dx * dx + dy * dy;
    const t = lengthSq ? clamp(((point.x - a.x) * dx + (point.y - a.y) * dy) / lengthSq, 0, 1) : 0;
    const projected = { x: a.x + dx * t, y: a.y + dy * t };
    return { distance: Math.hypot(point.x - projected.x, point.y - projected.y), t };
  }

  function traceTolerance() {
    const canvasWidth = canvas.clientWidth || W;
    return Math.max(28, 14 * W / canvasWidth);
  }

  function updateTrace() {
    if (screen !== "play" || phaseState !== "drawing" || !pointerDown) return;
    const laneCount = phase.dual ? 2 : 1;
    const laneProgress = progress * laneCount;
    const lane = Math.min(Math.floor(laneProgress), laneCount - 1);
    const localProgress = laneProgress - lane;
    const path = targetPath(lane);
    const segmentIndex = Math.min(Math.floor(localProgress * (path.length - 1)), path.length - 2);
    const projection = projectToSegment(pointer, path[segmentIndex], path[segmentIndex + 1]);
    const totalProgress = (lane + (segmentIndex + projection.t) / (path.length - 1)) / laneCount;
    if (projection.distance <= traceTolerance() && totalProgress >= progress) {
      const advance = totalProgress - progress;
      progress = totalProgress >= .995 ? 1 : Math.min(1, totalProgress);
      phaseScore += advance * 40 * (1 - projection.distance / traceTolerance());
      feedback = "A TRUE LINE";
      feedbackUntil = animationTime + .45;
      if (progress === 1) winPhase();
    } else {
      if (animationTime > feedbackUntil) {
        feedback = "RETURN TO THE GILDED GUIDE";
        feedbackUntil = animationTime + .6;
      }
    }
  }

  function moveStylus(dx, dy, dt) {
    if (screen !== "play" || !["ready", "drawing"].includes(phaseState)) return;
    const speed = 220 * dt;
    const currentX = phaseState === "ready" && progress === 0 ? targetPath()[0].x : pointer.x;
    const currentY = phaseState === "ready" && progress === 0 ? targetPath()[0].y : pointer.y;
    pointer.x = clamp(currentX + dx * speed * (1 + tide * phase.current * .4), BOARD.x + 8, BOARD.x + BOARD.w - 8);
    pointer.y = clamp(currentY + dy * speed, BOARD.y + 8, BOARD.y + BOARD.h - 8);
    pointerDown = true;
    beginTracing();
    updateTrace();
  }

  function winPhase() {
    if (phaseState === "won") return;
    phaseState = "won";
    pointerDown = false;
    const timeBonus = Math.round(remaining * 12);
    const accuracyBonus = Math.round(phaseScore * 2);
    const award = 250 + timeBonus + accuracyBonus;
    score += award;
    best = Math.max(best, score);
    completed = Math.max(completed, phaseIndex + 1);
    if (phaseIndex < 29) unlocked = Math.max(unlocked, Math.floor((phaseIndex + 1) / 6) + 1);
    persistProgress();
    sound("win");
    announce(`${phase.name} completed. ${award} points awarded.`);
    overlay = {
      type: phaseIndex % 6 === 5 && phaseIndex < 29 ? "level" : phaseIndex === 29 ? "victory" : "phase",
      title: phaseIndex === 29 ? "A Masterwork for the Ages" : phaseIndex % 6 === 5 ? `${levels[currentLevelIndex()].name} Complete` : "A Stroke Well Laid",
      text: `Fresco set in harmony. Precision and time earned ${award} points.`,
      award
    };
    updateHud();
  }

  function losePhase(reason) {
    if (phaseState === "lost" || phaseState === "won") return;
    phaseState = "lost";
    pointerDown = false;
    sound("wrong");
    announce(reason === "time" ? "The plaster has set. Restart the movement." : "The stylus hit a scaffold. Restart the movement.");
    overlay = { type: "lost", title: reason === "time" ? "The Lime Has Set" : "The Scaffolding Shifts", text: reason === "time" ? "The plaster dried before the pattern was complete. Restart the movement and work steadily." : "The stylus struck the moving scaffold. The fresco is lost; begin the movement again." };
    updateHud();
  }

  function nextPhase() {
    overlay = null;
    if (phaseIndex >= 29) {
      screen = "victory";
      return;
    }
    startPhase(phaseIndex + 1);
    screen = "play";
  }

  function restartPhase() {
    if (screen === "menu" || screen === "levels" || screen === "victory") {
      startPhase(Math.min(completed, 29));
      screen = "play";
      return;
    }
    startPhase(phaseIndex);
    screen = "play";
  }

  function pauseGame() {
    if (screen !== "play") return;
    if (phaseState === "paused") phaseState = stateBeforePause;
    else if (phaseState === "ready" || phaseState === "drawing") {
      stateBeforePause = phaseState;
      phaseState = "paused";
    }
    else return;
    overlay = phaseState === "paused" ? { type: "paused", title: "The Studio Rests", text: "Your fresco is safe. Resume when you are ready to return to the dome." } : null;
    updateHud();
  }

  function startLevel(index) {
    const levelIndex = clamp(index, 0, unlocked - 1);
    const firstPhase = levelIndex * 6;
    startPhase(Math.max(firstPhase, Math.min(firstPhase + 5, completed)));
    screen = "play";
    sound("click");
    startMusic();
  }

  function setScale(value) {
    scale = clamp(Number(value), .7, 2.4);
    slider.value = scale.toFixed(2);
    updateHud();
  }

  function sound(type) {
    if (muted) return;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return;
      audio = audio || new AudioContext();
      if (audio.state === "suspended") audio.resume();
      const oscillator = audio.createOscillator();
      const gain = audio.createGain();
      const now = audio.currentTime;
      const notes = type === "win" ? [523.25, 659.25, 783.99] : type === "wrong" ? [180, 130] : [392];
      oscillator.type = type === "wrong" ? "triangle" : "sine";
      oscillator.frequency.setValueAtTime(notes[0], now);
      if (notes.length > 1) oscillator.frequency.exponentialRampToValueAtTime(notes[notes.length - 1], now + .18);
      gain.gain.setValueAtTime(.0001, now);
      gain.gain.exponentialRampToValueAtTime(type === "click" ? .025 : .07, now + .025);
      gain.gain.exponentialRampToValueAtTime(.0001, now + (type === "win" ? .38 : .2));
      oscillator.connect(gain); gain.connect(audio.destination);
      oscillator.start(now); oscillator.stop(now + .4);
    } catch (error) {
      console.warn("Audio playback is unavailable.", error);
    }
  }

  function startMusic() {
    if (musicTimer || muted) return;
    musicTimer = window.setInterval(() => {
      if (muted || document.hidden || !audio || screen !== "play" || phaseState === "paused") return;
      const notes = [196, 246.94, 293.66, 246.94, 220, 261.63, 329.63, 261.63];
      const oscillator = audio.createOscillator();
      const gain = audio.createGain();
      const now = audio.currentTime;
      oscillator.type = "sine";
      oscillator.frequency.value = notes[musicStep++ % notes.length];
      gain.gain.setValueAtTime(.0001, now);
      gain.gain.exponentialRampToValueAtTime(.012, now + .12);
      gain.gain.exponentialRampToValueAtTime(.0001, now + .65);
      oscillator.connect(gain); gain.connect(audio.destination);
      oscillator.start(now); oscillator.stop(now + .7);
    }, 750);
  }

  function toggleSound() {
    muted = !muted;
    soundButton.innerHTML = muted ? "♫ <span>Sound off</span>" : "♫ <span>Sound on</span>";
    soundButton.setAttribute("aria-label", muted ? "Turn sound on" : "Turn sound off");
    if (muted && musicTimer) {
      window.clearInterval(musicTimer);
      musicTimer = null;
    } else {
      startMusic();
      sound("click");
    }
  }

  function roundedRect(x, y, w, h, r, fill, stroke) {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.stroke(); }
  }

  function drawArchitecture() {
    const gradient = ctx.createLinearGradient(0, 0, W, H);
    gradient.addColorStop(0, "#3d2c25"); gradient.addColorStop(.55, "#291e1a"); gradient.addColorStop(1, "#171311");
    ctx.fillStyle = gradient; ctx.fillRect(0, 0, W, H);
    ctx.save();
    ctx.strokeStyle = "rgba(223,183,117,.13)"; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(555, 145, 420, 294, 0, Math.PI, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(555, 145, 360, 250, 0, Math.PI, Math.PI * 2); ctx.stroke();
    for (let i = -4; i <= 4; i++) {
      ctx.beginPath(); ctx.moveTo(555, 145); ctx.quadraticCurveTo(555 + i * 120, 115, 555 + i * 115, 145); ctx.stroke();
    }
    ctx.restore();
    ctx.fillStyle = "rgba(12,9,8,.38)"; ctx.fillRect(0, 0, W, 76);
    ctx.strokeStyle = "rgba(219,177,106,.22)"; ctx.beginPath(); ctx.moveTo(0, 76); ctx.lineTo(W, 76); ctx.stroke();
    const activeLevel = levels[currentLevelIndex()];
    ctx.fillStyle = "#d5b67b"; ctx.font = "600 12px 'DM Sans', sans-serif";
    ctx.textAlign = "left"; ctx.fillText(activeLevel.name.toUpperCase(), 30, 30);
    ctx.fillStyle = "#b5a285"; ctx.font = "10px 'DM Sans', sans-serif";
    ctx.fillText(activeLevel.subtitle, 30, 49);
    ctx.textAlign = "center"; ctx.fillStyle = "#f0e2c6"; ctx.font = "500 18px 'Cormorant Garamond', serif";
    ctx.fillText(`MOVEMENT ${phase.number + 1}  /  30`, 550, 32);
    ctx.fillStyle = "#c4ab80"; ctx.font = "10px 'DM Sans', sans-serif";
    ctx.fillText(`${phase.name.toUpperCase()}  ·  ${completed} IMPRESSIONS SEALED`, 550, 51);
    drawProgressBar();
  }

  function drawProgressBar() {
    const x = 915, y = 30, width = 151;
    ctx.textAlign = "right"; ctx.fillStyle = "#b19a78"; ctx.font = "9px 'DM Sans', sans-serif";
    ctx.fillText(`LEVEL ${currentLevelIndex() + 1} OF 5`, x, y - 10);
    roundedRect(x - width, y, width, 5, 3, "rgba(239,220,181,.18)");
    roundedRect(x - width, y, width * (phaseIndex % 6 + (phaseState === "won" ? 1 : 0)) / 6, 5, 3, "#d2a35a");
  }

  function drawBlueprint() {
    roundedRect(28, 102, 300, 481, 5, "rgba(29,22,18,.77)", "rgba(211,167,93,.35)");
    ctx.textAlign = "left"; ctx.fillStyle = "#e0c895"; ctx.font = "600 11px 'DM Sans', sans-serif";
    ctx.fillText("CARTONE  ·  MINIATURE", 47, 128);
    ctx.fillStyle = "#a99472"; ctx.font = "10px 'Cormorant Garamond', serif";
    ctx.fillText(`Transfer ratio  ${idealScale().toFixed(2)} : 1`, 47, 147);
    const box = { x: 51, y: 174, w: 255, h: 266 };
    ctx.fillStyle = "#d5bd8c"; ctx.globalAlpha = .12; ctx.fillRect(box.x, box.y, box.w, box.h); ctx.globalAlpha = 1;
    ctx.strokeStyle = "rgba(224,195,139,.25)"; ctx.strokeRect(box.x, box.y, box.w, box.h);
    const normalized = phase.path.map(p => ({ x: box.x + p.x * box.w, y: box.y + p.y * box.h }));
    ctx.beginPath();
    normalized.forEach((p, index) => index ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y));
    ctx.strokeStyle = "#e4c78d"; ctx.lineWidth = 2; ctx.setLineDash([5, 4]); ctx.stroke(); ctx.setLineDash([]);
    normalized.forEach((p, index) => {
      ctx.beginPath(); ctx.arc(p.x, p.y, index === 0 ? 5 : 3.3, 0, Math.PI * 2);
      ctx.fillStyle = index === 0 ? "#a5c994" : "#e4c78d"; ctx.fill();
    });
    const patternLabels = ["A", "B", "C", "D", "E", "F"];
    ctx.fillStyle = "#ae9874"; ctx.font = "9px 'DM Sans', sans-serif";
    normalized.forEach((p, i) => ctx.fillText(patternLabels[i], p.x + 7, p.y - 7));
    drawBlueprintRosette(177, 506, 25);
    ctx.textAlign = "center"; ctx.fillStyle = "#bbaa8d"; ctx.font = "italic 13px 'Cormorant Garamond', serif";
    ctx.fillText(phase.dual ? "doppio motivo · two passages" : "pricked cartoon · follow the guide", 178, 552);
    ctx.fillStyle = "#847358"; ctx.font = "9px 'DM Sans', sans-serif";
    ctx.fillText("SCALE THE ARM BEFORE YOU BEGIN", 178, 569);
  }

  function drawBlueprintRosette(cx, cy, radius) {
    ctx.save(); ctx.translate(cx, cy); ctx.strokeStyle = "rgba(220,190,135,.4)"; ctx.lineWidth = 1;
    for (let i = 0; i < 8; i++) {
      ctx.rotate(Math.PI / 4);
      ctx.beginPath(); ctx.ellipse(0, radius * .55, radius * .26, radius * .55, 0, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.beginPath(); ctx.arc(0, 0, 3, 0, Math.PI * 2); ctx.fillStyle = "#c7a969"; ctx.fill();
    ctx.restore();
  }

  function drawDome() {
    const palette = themes[currentLevelIndex()];
    const g = ctx.createRadialGradient(690, 325, 22, 710, 344, 460);
    g.addColorStop(0, "#e4d4a9"); g.addColorStop(.45, "#c8ae7f"); g.addColorStop(1, "#83694b");
    roundedRect(BOARD.x, BOARD.y, BOARD.w, BOARD.h, 5, g, "rgba(238,207,144,.72)");
    ctx.save();
    ctx.beginPath(); ctx.roundRect(BOARD.x, BOARD.y, BOARD.w, BOARD.h, 5); ctx.clip();
    ctx.globalAlpha = .075;
    ctx.fillStyle = palette.color;
    ctx.fillRect(BOARD.x, BOARD.y, BOARD.w, BOARD.h);
    ctx.globalAlpha = 1;
    const motif = ctx.createLinearGradient(BOARD.x, BOARD.y, BOARD.x, BOARD.y + BOARD.h);
    motif.addColorStop(0, "rgba(255,248,221,.09)"); motif.addColorStop(1, "rgba(62,40,28,.12)");
    ctx.fillStyle = motif; ctx.fillRect(BOARD.x, BOARD.y, BOARD.w, BOARD.h);
    ctx.strokeStyle = "rgba(101,69,43,.12)"; ctx.lineWidth = 1;
    for (let i = 0; i < 8; i++) {
      const x = BOARD.x + i * BOARD.w / 7;
      ctx.beginPath(); ctx.moveTo(x, BOARD.y); ctx.quadraticCurveTo(x + 46, BOARD.y + BOARD.h * .5, x, BOARD.y + BOARD.h); ctx.stroke();
    }
    for (let row = 0; row < 7; row++) {
      const y = BOARD.y + 15 + row * 67;
      ctx.beginPath(); ctx.moveTo(BOARD.x, y); ctx.quadraticCurveTo(BOARD.x + BOARD.w * .5, y + (row % 2 ? 9 : -9), BOARD.x + BOARD.w, y); ctx.stroke();
    }
    drawRosette(BOARD.x + BOARD.w / 2, BOARD.y + BOARD.h / 2);
    ctx.restore();
    ctx.textAlign = "left"; ctx.fillStyle = "#edddbd"; ctx.font = "600 10px 'DM Sans', sans-serif";
    ctx.fillText("DOME WALL  ·  FRESCO", BOARD.x + 14, BOARD.y - 11);
    ctx.textAlign = "right"; ctx.fillStyle = "#c3ae8a"; ctx.font = "9px 'DM Sans', sans-serif";
    ctx.fillText("SCALE  " + scale.toFixed(2) + "×", BOARD.x + BOARD.w - 12, BOARD.y - 11);
  }

  function drawRosette(cx, cy) {
    ctx.save(); ctx.translate(cx, cy);
    ctx.strokeStyle = "rgba(129,76,51,.1)"; ctx.fillStyle = "rgba(149,79,51,.055)";
    ctx.lineWidth = 1.6;
    for (let i = 0; i < 12; i++) {
      ctx.rotate(Math.PI / 6); ctx.beginPath(); ctx.ellipse(0, 76, 19, 76, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }
    ctx.beginPath(); ctx.arc(0, 0, 21, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
  }

  function drawTarget() {
    drawDome();
    const lanes = phase.dual ? 2 : 1;
    for (let lane = 0; lane < lanes; lane++) {
      const path = targetPath(lane);
      ctx.beginPath(); path.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y));
      ctx.strokeStyle = "rgba(82,53,33,.34)"; ctx.lineWidth = phase.dual ? 2 : 3; ctx.setLineDash([8, 8]); ctx.stroke(); ctx.setLineDash([]);
      ctx.beginPath(); path.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y));
      ctx.strokeStyle = lane === 0 ? "rgba(255,236,190,.9)" : "rgba(255,236,190,.55)";
      ctx.lineWidth = lane === 0 ? 2.1 : 1.4; ctx.setLineDash([6, 6]); ctx.stroke(); ctx.setLineDash([]);
      path.forEach((p, index) => {
        ctx.beginPath(); ctx.arc(p.x, p.y, index === 0 ? 8 : 5, 0, Math.PI * 2);
        ctx.fillStyle = index === 0 ? "rgba(147,194,132,.95)" : "rgba(246,222,171,.94)"; ctx.fill();
        ctx.strokeStyle = "#604833"; ctx.lineWidth = 1; ctx.stroke();
      });
      {
        const segmentCount = path.length - 1;
        const laneProgress = clamp(progress * lanes - lane, 0, 1);
        const visibleSegments = Math.floor(laneProgress * segmentCount);
        const fractional = laneProgress * segmentCount - visibleSegments;
        ctx.beginPath(); ctx.moveTo(path[0].x, path[0].y);
        for (let i = 1; i <= visibleSegments && i < path.length; i++) ctx.lineTo(path[i].x, path[i].y);
        if (visibleSegments < segmentCount && fractional > 0) {
          const a = path[visibleSegments], b = path[visibleSegments + 1];
          ctx.lineTo(a.x + (b.x - a.x) * fractional, a.y + (b.y - a.y) * fractional);
        }
        ctx.strokeStyle = themes[currentLevelIndex()].color; ctx.lineWidth = 5; ctx.lineCap = "round"; ctx.stroke(); ctx.lineCap = "butt";
      }
    }
    drawObstacles();
    drawTide();
    drawStylus();
  }

  function obstaclePosition(obstacle) {
    const oscillation = Math.sin(animationTime * obstacle.speed + obstacle.offset) * obstacle.range;
    return { x: obstacle.x + (obstacle.axis === "x" ? oscillation : 0), y: obstacle.y + (obstacle.axis === "y" ? oscillation : 0) };
  }

  function drawObstacles() {
    obstacles.forEach(obstacle => {
      const p = obstaclePosition(obstacle);
      ctx.beginPath(); ctx.arc(p.x, p.y, obstacle.radius + 5, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(58,37,26,.17)"; ctx.fill();
      ctx.beginPath(); ctx.arc(p.x, p.y, obstacle.radius, 0, Math.PI * 2);
      const g = ctx.createRadialGradient(p.x - 4, p.y - 5, 2, p.x, p.y, obstacle.radius);
      g.addColorStop(0, "#d5c6a5"); g.addColorStop(.55, "#8d7a61"); g.addColorStop(1, "#544738");
      ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = "#544536"; ctx.lineWidth = 2; ctx.stroke();
      ctx.beginPath(); ctx.arc(p.x, p.y, obstacle.radius + 3, 0, Math.PI * 2); ctx.strokeStyle = "rgba(71,54,38,.36)"; ctx.lineWidth = 1; ctx.stroke();
    });
  }

  function drawTide() {
    if (Math.abs(phase.current) < .1) return;
    const direction = phaseState === "drawing" ? tide : (phase.current < 0 ? -1 : 1);
    ctx.save(); ctx.globalAlpha = .42;
    for (let i = 0; i < 4; i++) {
      const y = BOARD.y + 30 + i * 20;
      const offset = ((animationTime * (18 + i * 5) * direction) % 80 + 80) % 80;
      ctx.beginPath(); ctx.moveTo(BOARD.x + 90 + offset, y);
      ctx.quadraticCurveTo(BOARD.x + 112 + offset, y - 8, BOARD.x + 130 + offset, y);
      ctx.strokeStyle = "#f2e7cb"; ctx.lineWidth = 1.4; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(BOARD.x + 127 + offset, y - 3);
      ctx.lineTo(BOARD.x + 132 + offset, y); ctx.lineTo(BOARD.x + 127 + offset, y + 3);
      ctx.stroke();
    }
    ctx.restore();
    ctx.textAlign = "right"; ctx.fillStyle = "#715e44"; ctx.font = "9px 'DM Sans', sans-serif";
    ctx.fillText(direction < 0 ? "EBB  ←" : "FLOOD  →", BOARD.x + BOARD.w - 12, BOARD.y + 17);
  }

  function drawStylus() {
    const p = pointer;
    ctx.save();
    ctx.strokeStyle = "rgba(71,48,34,.76)"; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(p.x - 2, p.y + 9); ctx.lineTo(p.x + 12, p.y - 13); ctx.stroke();
    ctx.strokeStyle = "#e0bb70"; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(p.x - 3, p.y + 7); ctx.lineTo(p.x + 11, p.y - 15); ctx.stroke();
    ctx.beginPath(); ctx.arc(p.x, p.y, 7, 0, Math.PI * 2);
    ctx.fillStyle = phaseState === "drawing" ? "#a34235" : "#477a68"; ctx.fill();
    ctx.strokeStyle = "#f2ddb0"; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.restore();
  }

  function drawScreenOverlay() {
    if (screen === "menu") return drawMenu();
    if (screen === "levels") return drawLevels();
    if (screen === "victory") return drawVictory();
    if (overlay) drawOverlay(overlay);
  }

  function drawOverlay(data) {
    ctx.fillStyle = "rgba(18,13,11,.75)"; ctx.fillRect(0, 0, W, H);
    const box = { x: 260, y: 190, w: 580, h: 268 };
    roundedRect(box.x, box.y, box.w, box.h, 6, "rgba(48,34,27,.98)", "rgba(221,179,103,.8)");
    ctx.strokeStyle = "rgba(221,179,103,.25)"; ctx.strokeRect(box.x + 9, box.y + 9, box.w - 18, box.h - 18);
    drawBlueprintRosette(box.x + box.w / 2, box.y + 49, 18);
    ctx.textAlign = "center"; ctx.fillStyle = "#e6ca94"; ctx.font = "500 32px 'Cormorant Garamond', serif";
    ctx.fillText(data.title, W / 2, box.y + 100);
    ctx.fillStyle = "#d0bea0"; ctx.font = "14px 'Cormorant Garamond', serif";
    wrapText(data.text, W / 2, box.y + 130, 470, 21);
    const primary = data.type === "paused" ? "RESUME STUDIO" : data.type === "lost" ? "TRY AGAIN" : data.type === "level" ? "NEXT LEVEL" : data.type === "victory" ? "VIEW MASTERWORK" : "NEXT MOVEMENT";
    buttonVisual(W / 2 - 112, box.y + 194, 224, 40, primary, true);
    ctx.fillStyle = "#aa9675"; ctx.font = "10px 'DM Sans', sans-serif";
    ctx.fillText("ENTER  ·  CONTINUE", W / 2, box.y + 251);
  }

  function drawMenu() {
    drawBackdropPanel();
    ctx.textAlign = "center";
    ctx.fillStyle = "#d5af6c"; ctx.font = "600 12px 'DM Sans', sans-serif"; ctx.fillText("✦  FLORENCE · ANNO DOMINI 1493  ✦", W / 2, 188);
    ctx.fillStyle = "#f3e5c4"; ctx.font = "500 61px 'Cormorant Garamond', serif"; ctx.fillText("Fresco Pantograph", W / 2, 258);
    ctx.fillStyle = "#c2a876"; ctx.font = "italic 18px 'Cormorant Garamond', serif"; ctx.fillText("A Renaissance dome, thirty movements, one master's hand.", W / 2, 294);
    drawBlueprintRosette(W / 2, 366, 37);
    ctx.fillStyle = "#d8c8a9"; ctx.font = "14px 'Cormorant Garamond', serif";
    ctx.fillText("Align the brass scale. Read the current. Trace the master's cartoon", W / 2, 431);
    ctx.fillText("before the lime plaster sets.", W / 2, 452);
    buttonVisual(W / 2 - 135, 494, 270, 49, completed ? "CONTINUE RESTORATION" : "ENTER THE STUDIO", true);
    buttonVisual(W / 2 - 105, 557, 210, 39, "CHOOSE A DOME", false);
    ctx.fillStyle = "#9d8764"; ctx.font = "10px 'DM Sans', sans-serif";
    ctx.fillText(`RESTORATION  ${completed} / 30  ·  SCORE  ${score}`, W / 2, 624);
  }

  function drawBackdropPanel() {
    ctx.fillStyle = "rgba(17,12,10,.79)"; ctx.fillRect(0, 76, W, H - 76);
    ctx.strokeStyle = "rgba(211,167,93,.48)"; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.roundRect(158, 111, 784, 520, 8); ctx.stroke();
    ctx.strokeStyle = "rgba(211,167,93,.16)";
    ctx.beginPath(); ctx.roundRect(168, 121, 764, 500, 5); ctx.stroke();
  }

  function drawLevels() {
    drawBackdropPanel();
    ctx.textAlign = "center"; ctx.fillStyle = "#d5af6c"; ctx.font = "600 11px 'DM Sans', sans-serif";
    ctx.fillText("CHOOSE YOUR DOME", W / 2, 161);
    ctx.fillStyle = "#f1e2c1"; ctx.font = "500 38px 'Cormorant Garamond', serif";
    ctx.fillText("Five chapters of the restoration", W / 2, 205);
    levels.forEach((level, index) => {
      const x = 210, y = 234 + index * 67, unlockedLevel = index < unlocked;
      roundedRect(x, y, 680, 55, 4, unlockedLevel ? "rgba(117,84,48,.22)" : "rgba(32,25,22,.55)", unlockedLevel ? "rgba(211,167,93,.45)" : "rgba(130,113,89,.18)");
      ctx.textAlign = "left"; ctx.fillStyle = unlockedLevel ? "#ead7ae" : "#786a58";
      ctx.font = "500 20px 'Cormorant Garamond', serif"; ctx.fillText(`${String(index + 1).padStart(2, "0")}  ${level.name}`, x + 17, y + 25);
      ctx.fillStyle = unlockedLevel ? "#ac9979" : "#62584c"; ctx.font = "9px 'DM Sans', sans-serif";
      ctx.fillText(`${level.subtitle}  ·  SIX MOVEMENTS`, x + 18, y + 42);
      ctx.textAlign = "right"; ctx.fillStyle = unlockedLevel ? "#d8b873" : "#786a58";
      ctx.font = "10px 'DM Sans', sans-serif";
      ctx.fillText(unlockedLevel ? `${Math.max(0, Math.min(6, completed - index * 6))} / 6 SEALED` : "SEALED", x + 660, y + 32);
    });
    ctx.textAlign = "center"; ctx.fillStyle = "#9d8764"; ctx.font = "10px 'DM Sans', sans-serif";
    ctx.fillText("ESC  ·  BACK TO THE STUDIO", W / 2, 600);
  }

  function drawVictory() {
    drawBackdropPanel();
    ctx.textAlign = "center"; ctx.fillStyle = "#d9b469"; ctx.font = "600 12px 'DM Sans', sans-serif";
    ctx.fillText("A FLORENTINE MASTERPIECE", W / 2, 211);
    ctx.fillStyle = "#f0e1c0"; ctx.font = "500 48px 'Cormorant Garamond', serif";
    ctx.fillText("The dome remembers your hand.", W / 2, 277);
    drawBlueprintRosette(W / 2, 363, 56);
    ctx.fillStyle = "#ccba9a"; ctx.font = "17px 'Cormorant Garamond', serif";
    ctx.fillText("Thirty movements. Five restored domes. One enduring fresco.", W / 2, 458);
    ctx.fillStyle = "#deb96f"; ctx.font = "600 18px 'DM Sans', sans-serif";
    ctx.fillText(`FINAL SCORE  ${score}`, W / 2, 500);
    buttonVisual(W / 2 - 113, 545, 226, 44, "RETURN TO THE STUDIO", true);
  }

  function buttonVisual(x, y, w, h, label, active) {
    roundedRect(x, y, w, h, 4, active ? "rgba(149,101,48,.54)" : "rgba(67,50,37,.55)", active ? "rgba(225,183,104,.82)" : "rgba(203,165,101,.44)");
    ctx.textAlign = "center"; ctx.fillStyle = active ? "#f2dfb6" : "#d8c4a0";
    ctx.font = "600 11px 'DM Sans', sans-serif"; ctx.fillText(label, x + w / 2, y + h / 2 + 4);
  }

  function wrapText(text, x, y, maxWidth, lineHeight) {
    const words = text.split(" ");
    const lines = [];
    let line = "";
    words.forEach(word => {
      const test = line ? `${line} ${word}` : word;
      if (ctx.measureText(test).width > maxWidth && line) { lines.push(line); line = word; }
      else line = test;
    });
    if (line) lines.push(line);
    lines.forEach((part, index) => ctx.fillText(part, x, y + index * lineHeight));
  }

  function render() {
    drawArchitecture();
    drawBlueprint();
    drawTarget();
    drawScreenOverlay();
  }

  function tick(timestamp) {
    const dt = lastTime ? Math.min((timestamp - lastTime) / 1000, .05) : 0;
    lastTime = timestamp;
    animationTime = timestamp / 1000;
    if (screen === "play") updateGame(dt);
    render();
    window.requestAnimationFrame(tick);
  }

  function updateGame(dt) {
    if (phaseState === "drawing" || phaseState === "ready") {
      if (phaseState === "drawing") {
        remaining -= dt;
        tideClock += dt;
      }
      if (Math.abs(phase.current) >= .5 && tideClock >= Math.max(3.2, 8 - currentLevelIndex())) {
        tide = -tide; tideClock = 0;
        feedback = tide < 0 ? "THE EBB TURNS" : "THE FLOOD TURNS";
        feedbackUntil = animationTime + 1.2;
        sound("click");
      }
      const dx = Number(keys.has("ArrowRight") || keys.has("d")) - Number(keys.has("ArrowLeft") || keys.has("a"));
      const dy = Number(keys.has("ArrowDown") || keys.has("s")) - Number(keys.has("ArrowUp") || keys.has("w"));
      if (dx || dy) moveStylus(dx, dy, dt);
      if (phaseState === "drawing" && pointerDown && phase.current) {
        pointer.x = clamp(pointer.x + tide * phase.current * 11 * dt, BOARD.x + 8, BOARD.x + BOARD.w - 8);
        updateTrace();
      }
      const collision = phaseState === "drawing" && obstacles.some(obstacle => {
        const p = obstaclePosition(obstacle);
        return Math.hypot(p.x - pointer.x, p.y - pointer.y) < obstacle.radius + 8;
      });
      if (collision) losePhase("collision");
      if (phaseState === "drawing" && remaining <= 0) losePhase("time");
    }
  }

  function canvasPoint(event) {
    const rect = canvas.getBoundingClientRect();
    return { x: (event.clientX - rect.left) * W / rect.width, y: (event.clientY - rect.top) * H / rect.height };
  }

  function hit(x, y, rect) { return x >= rect.x && x <= rect.x + rect.w && y >= rect.y && y <= rect.y + rect.h; }

  function handleCanvasClick(point) {
    if (screen === "menu") {
      if (point.y >= 485 && point.y <= 550) {
        startPhase(Math.min(completed, 29), true);
        screen = "play"; overlay = null; sound("click"); startMusic();
      } else if (point.y >= 550) { screen = "levels"; sound("click"); }
      return;
    }
    if (screen === "levels") {
      if (point.y >= 234 && point.y < 569) {
        const index = Math.floor((point.y - 234) / 67);
        if (index >= 0 && index < unlocked) startLevel(index);
      }
      return;
    }
    if (screen === "victory") {
      screen = "menu";
      return;
    }
    if (overlay) {
      if (hit(point.x, point.y, { x: 438, y: 384, w: 224, h: 40 })) {
        if (overlay.type === "paused") { phaseState = stateBeforePause; overlay = null; }
        else if (overlay.type === "lost") restartPhase();
        else if (overlay.type === "victory") screen = "victory";
        else nextPhase();
        updateHud();
      }
      return;
    }
    if (hit(point.x, point.y, BOARD)) {
      const destination = phaseState === "ready" && progress === 0 ? targetPath()[0] : pointer;
      pointer = { x: point.x, y: point.y };
      pointerDown = true;
      if (Math.hypot(point.x - destination.x, point.y - destination.y) > 40 && phaseState === "ready") {
        pointer = { ...destination };
        feedback = "BEGIN AT THE GREEN SEAL";
        feedbackUntil = animationTime + 1.5;
        sound("wrong");
        return;
      }
      beginTracing();
    }
  }

  canvas.addEventListener("pointerdown", event => {
    event.preventDefault();
    canvas.setPointerCapture(event.pointerId);
    const point = canvasPoint(event);
    if (screen === "play" && !overlay && hit(point.x, point.y, BOARD)) {
      const destination = phaseState === "ready" && progress === 0 ? targetPath()[0] : pointer;
      if (Math.hypot(point.x - destination.x, point.y - destination.y) <= 40) {
        pointer = point; mouseDown = true; pointerDown = true; beginTracing();
      } else {
        pointer = { ...destination };
        feedback = "BEGIN AT THE GREEN SEAL";
        feedbackUntil = animationTime + 1.5;
        sound("wrong");
      }
    }
  });
  canvas.addEventListener("pointermove", event => {
    if (!mouseDown || screen !== "play" || overlay) return;
    pointer = canvasPoint(event);
    updateTrace();
  });
  canvas.addEventListener("pointerup", () => { mouseDown = false; pointerDown = hasMovementKey(); });
  canvas.addEventListener("pointercancel", () => { mouseDown = false; pointerDown = hasMovementKey(); });
  canvas.addEventListener("click", event => {
    if (screen !== "play" || overlay || !hit(canvasPoint(event).x, canvasPoint(event).y, BOARD)) handleCanvasClick(canvasPoint(event));
  });

  slider.addEventListener("input", () => setScale(slider.value));
  slider.addEventListener("change", () => sound("click"));
  pauseButton.addEventListener("click", pauseGame);
  restartButton.addEventListener("click", () => { restartPhase(); sound("click"); });
  soundButton.addEventListener("click", toggleSound);
  homeLink.addEventListener("click", event => {
    event.preventDefault();
    screen = "menu";
    overlay = null;
    pointerDown = false;
    mouseDown = false;
    keys.clear();
  });

  document.addEventListener("keydown", event => {
    const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
    const arrowKeys = ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"];
    const adjustingSlider = event.target === slider && arrowKeys.includes(event.key);
    if (adjustingSlider) {
      event.preventDefault();
      const direction = event.key === "ArrowRight" || event.key === "ArrowUp" ? 1 : -1;
      setScale(scale + direction * Number(slider.step));
      return;
    }
    if (arrowKeys.includes(event.key) || event.key === " ") event.preventDefault();
    if (key === "Escape") {
      if (screen === "levels") screen = "menu";
      else if (phaseState === "paused") pauseGame();
      else if (screen === "play") {
        screen = "menu";
        overlay = null;
        pointerDown = false;
        mouseDown = false;
        keys.clear();
      }
      return;
    }
    if (key === " " && screen === "play") { pauseGame(); return; }
    if (key === "r") { restartPhase(); return; }
    if (key === "+" || key === "=") { setScale(scale + .02); return; }
    if (key === "-" || key === "_") { setScale(scale - .02); return; }
    if (["w", "a", "s", "d", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(key)) keys.add(key);
    if (key === "Enter" && overlay) {
      if (overlay.type === "paused") { phaseState = stateBeforePause; overlay = null; }
      else if (overlay.type === "lost") restartPhase();
      else if (overlay.type === "victory") screen = "victory";
      else nextPhase();
      updateHud();
    }
  });
  document.addEventListener("keyup", event => {
    const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
    keys.delete(key);
    pointerDown = mouseDown || hasMovementKey();
  });
  window.addEventListener("blur", () => { keys.clear(); mouseDown = false; pointerDown = false; });

  function drawFeedback() {
    if (feedback && animationTime < feedbackUntil) {
      ctx.textAlign = "center"; ctx.fillStyle = "#f4d28c"; ctx.font = "600 11px 'DM Sans', sans-serif";
      ctx.shadowColor = "#402515"; ctx.shadowBlur = 7;
      ctx.fillText(feedback, BOARD.x + BOARD.w / 2, BOARD.y + BOARD.h - 17);
      ctx.shadowBlur = 0;
    }
  }

  const originalRender = render;
  render = function renderWithFeedback() { originalRender(); drawFeedback(); };

  window.setInterval(() => {
    if (screen === "play" && phaseState === "drawing") updateHud();
  }, 250);
  updateHud();
  window.requestAnimationFrame(tick);
})();

// Main wiring: canvas setup, fixed-step loop, screen machine, keyboard and
// mouse edges, sound triggers, best-score persistence, and the ?shot=
// screenshot mode (stages a deterministic scene, renders once, stops).

import { BEST_KEY, FIELD, STEP } from './config.js';
import { attachInput, createInput, isSprinting, moveVector } from './input.js';
import {
  resumeAudio, setMuted, sfxCaught, sfxDecoy, sfxGobble, sfxHide, sfxHurt,
  sfxLunge, sfxPeck, sfxStep, sfxWin, setOvenHum, createAudio,
} from './audio.js';
import {
  SCREEN_END, SCREEN_PLAY, SCREEN_TITLE, SCREEN_UPGRADE, applyUpgrade,
  createState, distanceMetres,
} from './state.js';
import {
  EVENT_CAUGHT, EVENT_DAY_DONE, EVENT_DECOY, EVENT_ESCAPED, EVENT_GOBBLE,
  EVENT_HIDE, EVENT_HURT, EVENT_LUNGE, EVENT_THROW, nextDay, spawnEnemies,
  startDay, stepWorld,
} from './world.js';
import { render, screenButtons } from './render.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const statusEl = document.getElementById('status');
const ctx = canvas.getContext('2d');

const params = new URLSearchParams(window.location.search);
const seedParam = Number(params.get('seed'));
const seed = Number.isFinite(seedParam) ? seedParam : 20261127;
const shotName = params.get('shot');
const shotMode = shotName !== null;

const state = createState(seed);
state.best = Number(window.localStorage.getItem(BEST_KEY) || 0);
spawnEnemies(state);
// Debug handle for headless play-testing (read-only from the console).
window.__gobble = state;

const input = createInput();
attachInput(input, canvas);
const audio = createAudio();

let paused = false;
let last = performance.now();
let acc = 0;
let stepCount = 0;

function saveBest() {
  if (state.score > state.best) {
    state.best = state.score;
    window.localStorage.setItem(BEST_KEY, String(state.best));
  }
}

function startRun() {
  resumeAudio(audio);
  state.lives = 3;
  state.score = 0;
  state.bestDistancePx = 0;
  state.feats = new Set();
  state.ownedUpgrades = [];
  state.mods = {
    speedMul: 1, staminaMax: 100, detectMul: 1, decoys: 1,
    livesBonus: 0, magnet: false, scoreMul: 1,
  };
  state.outcome = null;
  state.endless = false;
  startDay(state, 0);
  state.screen = SCREEN_PLAY;
  sfxGobble(audio);
}

function startEndless() {
  startRun();
  state.endless = true;
  state.dayIndex = 3;
  startDay(state, 3);
  state.screen = SCREEN_PLAY;
}

function handleEvents(events) {
  for (const ev of events) {
    if (ev === EVENT_GOBBLE) sfxGobble(audio);
    else if (ev === EVENT_HIDE) sfxHide(audio);
    else if (ev === EVENT_DECOY) sfxDecoy(audio);
    else if (ev === EVENT_LUNGE) sfxLunge(audio);
    else if (ev === EVENT_THROW) sfxLunge(audio);
    else if (ev === EVENT_HURT) sfxHurt(audio);
    else if (ev === EVENT_CAUGHT) { sfxCaught(audio); saveBest(); state.screen = SCREEN_END; }
    else if (ev === EVENT_ESCAPED) { sfxWin(audio); saveBest(); state.screen = SCREEN_END; }
    else if (ev === EVENT_DAY_DONE) { state.screen = SCREEN_UPGRADE; }
  }
  if (state.screen === SCREEN_PLAY) {
    setOvenHum(audio, state.nearOven ? state.player.heat / 100 : 0);
  } else {
    setOvenHum(audio, 0);
  }
}

/** One fixed step of play, from the current held keys. */
function stepPlay() {
  const mv = moveVector(input);
  const snap = {
    x: mv.x,
    y: mv.y,
    sprint: isSprinting(input),
    hideToggle: false,
    decoy: null,
    gobble: false,
  };
  if (pending.hide) { snap.hideToggle = true; pending.hide = false; }
  if (pending.gobble) { snap.gobble = true; pending.gobble = false; }
  if (pending.decoyAt) {
    snap.decoy = pending.decoyAt;
    pending.decoyAt = null;
  }
  if (input.click) {
    // Click on the field drops a decoy there (if one is carried).
    snap.decoy = { x: input.click.x, y: input.click.y };
    input.click = null;
  }
  const beforeCorn = state.stats.corn;
  const events = stepWorld(state, snap, STEP);
  if (state.stats.corn > beforeCorn) sfxPeck(audio);
  stepCount += 1;
  if (stepCount % 24 === 0 && (mv.x !== 0 || mv.y !== 0)) sfxStep(audio);
  handleEvents(events);
  updateStatus();
}

function updateStatus() {
  if (!statusEl) return;
  if (state.screen === SCREEN_PLAY) {
    statusEl.textContent = `Day ${state.dayIndex + 1}. Score ${state.score}. `
      + `Distance ${distanceMetres(state)} metres. Lives ${state.lives}. `
      + `Stamina ${Math.round(state.player.stamina)}.`;
  } else if (state.screen === SCREEN_END) {
    statusEl.textContent = state.outcome === 'escaped'
      ? `Escaped! Final score ${state.score}. Press R to play again.`
      : `Caught. Final score ${state.score}. Press R to play again.`;
  } else {
    statusEl.textContent = 'The Great Gobble Escape. Press Enter to start.';
  }
}

const pending = { hide: false, gobble: false, decoyAt: null };

function clickAt(x, y) {
  // Buttons first.
  for (const b of screenButtons(state)) {
    if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) {
      return handleButton(b.id);
    }
  }
  if (state.screen === SCREEN_TITLE && state.showHowTo) {
    if (x >= 540 && x <= 740 && y >= 470 && y <= 514) state.showHowTo = false;
    return;
  }
  return false;
}

function handleButton(id) {
  if (id === 'start') { startRun(); return true; }
  if (id === 'howto') { state.showHowTo = true; return true; }
  if (id === 'again') { startRun(); return true; }
  if (id === 'endless') { startEndless(); return true; }
  if (id === 'title') { state.screen = SCREEN_TITLE; return true; }
  if (id.startsWith('upgrade:')) {
    applyUpgrade(state, id.slice('upgrade:'.length));
    nextDay(state);
    state.screen = SCREEN_PLAY;
    return true;
  }
  return false;
}

window.addEventListener('keydown', (e) => {
  if (e.repeat) return;
  if (shotMode) return;
  if (e.code === 'KeyM') {
    setMuted(audio, !audio.muted);
    return;
  }
  if (e.code === 'KeyP' && state.screen === SCREEN_PLAY) {
    paused = !paused;
    return;
  }
  if (state.screen === SCREEN_TITLE) {
    if (e.code === 'Enter' || e.code === 'Space') { startRun(); return; }
    if (e.code === 'Escape') { state.showHowTo = false; return; }
    return;
  }
  if (state.screen === SCREEN_UPGRADE) {
    const n = ['Digit1', 'Digit2', 'Digit3'].indexOf(e.code);
    if (n >= 0 && state.upgradeChoices[n]) {
      applyUpgrade(state, state.upgradeChoices[n].id);
      nextDay(state);
      state.screen = SCREEN_PLAY;
    }
    return;
  }
  if (state.screen === SCREEN_END) {
    if (e.code === 'KeyR' || e.code === 'Enter') { startRun(); return; }
    if (e.code === 'KeyE') { startEndless(); return; }
    return;
  }
  // Play screen edges.
  if (e.code === 'KeyH') pending.hide = true;
  if (e.code === 'KeyG') pending.gobble = true;
  if (e.code === 'KeyQ') {
    pending.decoyAt = {
      x: state.player.x - state.cameraX + state.player.facing * 70,
      y: state.player.y,
    };
  }
});

canvas.addEventListener('pointerdown', (e) => {
  if (shotMode) return;
  resumeAudio(audio);
  const rect = canvas.getBoundingClientRect();
  const x = (e.clientX - rect.left) * (FIELD.width / rect.width);
  const y = (e.clientY - rect.top) * (FIELD.height / rect.height);
  clickAt(x, y);
});

function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (!paused && state.screen === SCREEN_PLAY) {
    acc += dt;
    while (acc >= STEP) {
      stepPlay();
      acc -= STEP;
      if (state.screen !== SCREEN_PLAY) { acc = 0; break; }
    }
  } else if (state.screen !== SCREEN_PLAY) {
    // Title / upgrade / end screens still animate (time passes for clouds).
    state.time += dt;
  }
  render(ctx, state);
  if (paused && state.screen === SCREEN_PLAY) {
    ctx.fillStyle = 'rgba(20,12,4,0.6)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.fillStyle = '#fff6e6';
    ctx.font = '800 44px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('PAUSED — press P to run again', FIELD.width / 2, FIELD.height / 2);
  }
  if (!shotMode) window.requestAnimationFrame(frame);
}

function fitCanvas() {
  const scale = Math.min(window.innerWidth / FIELD.width, window.innerHeight / FIELD.height);
  canvas.style.width = `${Math.floor(FIELD.width * scale)}px`;
  canvas.style.height = `${Math.floor(FIELD.height * scale)}px`;
}
window.addEventListener('resize', fitCanvas);
fitCanvas();

// Screenshot mode: stage the scene deterministically, draw once, stop.
if (shotMode) {
  const result = stageShot(shotName, state);
  state.screen = result.screen;
  render(ctx, state);
  updateStatus();
  window.__shotReady = true;
} else {
  updateStatus();
  window.requestAnimationFrame(frame);
}

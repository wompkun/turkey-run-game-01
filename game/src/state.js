// Game state: one plain object per run, created by createState and mutated
// only by world.js. No DOM here, so node can import this file for tests.

import {
  CHARACTERS, DAYS, FEATS, LIVES_START, OVEN, PLAYER, UPGRADES, ZONES,
} from './config.js';
import { makeRng, range, rangeInt } from './random.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_UPGRADE = 'upgrade';
export const SCREEN_END = 'end';

/** Build the route for one day: zones, cover, fences, ovens, pickups. */
export function buildRoute(rng, dayIndex) {
  const day = DAYS[dayIndex];
  const length = day.length;
  const zoneLen = length / ZONES.length;
  const fences = [];
  const haystacks = [];
  const cornRows = [];
  const ovens = [];
  const pickups = [];
  // Fences with a gap the turkey must find: one per zone boundary.
  for (let z = 0; z < ZONES.length - 1; z += 1) {
    const x = (z + 1) * zoneLen;
    const gapY = range(rng, 180, 560);
    fences.push({ x, gapY, gapH: 130, zone: z });
  }
  // Haystacks (hide cover) in barn + yard zones.
  for (let i = 0; i < 10; i += 1) {
    haystacks.push({ x: range(rng, 300, length - 300), y: range(rng, 180, 560), r: 52 });
  }
  // Corn rows (slow cover) in the cornfield zone.
  const cornX0 = zoneLen;
  for (let i = 0; i < 7; i += 1) {
    cornRows.push({ x: cornX0 + range(rng, 60, zoneLen - 120), y: range(rng, 150, 560), w: 70, h: 150 });
  }
  // Ovens: in the kitchen zone, plus a couple of stray ones on later days.
  const kitchenX0 = zoneLen * 4;
  for (let i = 0; i < day.ovens; i += 1) {
    ovens.push({
      x: kitchenX0 + 120 + i * ((zoneLen - 260) / Math.max(1, day.ovens)),
      y: range(rng, 200, 480),
      w: OVEN.width,
      h: OVEN.height,
    });
  }
  if (dayIndex >= 1) {
    ovens.push({ x: zoneLen * 3 + 300, y: range(rng, 200, 480), w: OVEN.width, h: OVEN.height });
  }
  // Pickups scattered along the route.
  for (let i = 0; i < 46; i += 1) {
    pickups.push({ kind: 'corn', x: range(rng, 200, length - 120), y: range(rng, 150, 580), taken: false });
  }
  for (let i = 0; i < 14; i += 1) {
    pickups.push({ kind: 'apple', x: range(rng, zoneLen * 2 + 100, length - 120), y: range(rng, 150, 580), taken: false });
  }
  for (let i = 0; i < 3; i += 1) {
    pickups.push({ kind: 'feather', x: range(rng, 400, length - 200), y: range(rng, 150, 580), taken: false });
  }
  for (let i = 0; i < 3; i += 1) {
    pickups.push({ kind: 'disguise', x: range(rng, 400, length - 200), y: range(rng, 150, 580), taken: false });
  }
  for (let i = 0; i < 4; i += 1) {
    pickups.push({ kind: 'decoy', x: range(rng, 300, length - 200), y: range(rng, 150, 580), taken: false });
  }
  return { length, zoneLen, fences, haystacks, cornRows, ovens, pickups };
}

/** Three upgrade choices for the day break, drawn from the pool. */
export function drawUpgrades(rng, owned) {
  const pool = UPGRADES.filter((u) => !owned.includes(u.id));
  const out = [];
  while (out.length < 3 && pool.length > 0) {
    out.push(pool.splice(Math.floor(rng() * pool.length), 1)[0]);
  }
  return out;
}

export function createState(seed) {
  const rng = makeRng(seed);
  const dayIndex = 0;
  const route = buildRoute(rng, dayIndex);
  return {
    seed,
    rng,
    screen: SCREEN_TITLE,
    dayIndex,
    endless: false,
    route,
    // The turkey.
    player: {
      x: 90, y: 380, vx: 0, vy: 0,
      stamina: PLAYER.staminaMax,
      heat: 0,
      hidden: false,
      invulnerable: 0,
      facing: 1,
      stepPhase: 0,
      gobbleTimer: 0,
    },
    // Upgrades the player owns (ids) and their live multipliers.
    ownedUpgrades: [],
    mods: { speedMul: 1, staminaMax: PLAYER.staminaMax, detectMul: 1, decoys: 1, livesBonus: 0, magnet: false, scoreMul: 1 },
    lives: LIVES_START,
    score: 0,
    distancePx: 0,
    bestDistancePx: 0,
    // Enemies, spawned by world.js.
    farmer: null,
    hands: [],
    chef: null,
    knives: [],
    decoys: [],
    // Counters for feats and the HUD.
    stats: {
      corn: 0, apples: 0, feathers: 0, hiddenTime: 0, decoysUsed: 0,
      lungesDodged: 0, knivesDodged: 0, sprintPx: 0, dayStartLives: LIVES_START,
      chefDodges: 0, dayHits: 0,
    },
    feats: new Set(),
    featQueue: [], // newly unlocked feats, shown as toasts
    // Run outcome.
    outcome: null, // 'escaped' | 'caught'
    endReason: '',
    time: 0,
    dayTime: 0,
    cameraX: 0,
    shake: 0,
    toast: null,
    toastTimer: 0,
    upgradeChoices: [],
    // Daisy the Duck's warnings.
    daisyWarn: 0,
    // Endless mode scaling after the finale.
    endlessLevel: 0,
    // Best score, loaded by main.js from localStorage.
    best: 0,
  };
}

/** Which zone the player is in (0..4), from route position. */
export function zoneAt(state) {
  const z = Math.floor(state.player.x / state.route.zoneLen);
  return Math.max(0, Math.min(ZONES.length - 1, z));
}

export function zoneName(state) {
  return ZONES[zoneAt(state)].name;
}

/** Distance in whole metres, from route pixels. */
export function distanceMetres(state) {
  return Math.floor(state.bestDistancePx / 6);
}

export function unlockFeat(state, id) {
  if (state.feats.has(id)) return false;
  const feat = FEATS.find((f) => f.id === id);
  if (!feat) return false;
  state.feats.add(id);
  state.featQueue.push(feat);
  state.toast = `Feat unlocked: ${feat.name} — ${feat.blurb}`;
  state.toastTimer = 3;
  return true;
}

/** Apply an upgrade by id to the run's modifiers. */
export function applyUpgrade(state, id) {
  const def = UPGRADES.find((u) => u.id === id);
  if (!def) return false;
  def.apply(state.mods);
  state.ownedUpgrades.push(id);
  if (id === 'hearty') state.lives = Math.min(5, state.lives + 1);
  if (id === 'lungs') state.player.stamina = state.mods.staminaMax;
  return true;
}

export function dayDef(state) {
  return DAYS[Math.min(state.dayIndex, DAYS.length - 1)];
}

export function isFinale(state) {
  return state.dayIndex >= DAYS.length - 1 && !state.endless;
}

export { CHARACTERS, rangeInt };

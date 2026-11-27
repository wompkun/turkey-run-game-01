// World simulation: one fixed step of the escape. Pure logic — no DOM,
// no canvas — so node tests can drive it. main.js feeds it input snapshots
// and render.js draws the state it produces.
//
// Input snapshot: { x, y, sprint, hideToggle, decoy, gobble }
//   x, y: movement vector (-1..1); sprint: bool; hideToggle: bool (H pressed);
//   decoy: {x, y} in field coords to drop a decoy at, or null; gobble: bool.
// Returns: array of event strings for this step.

import {
  CHEF, COVER, DAYS, DECOY, FARMER, FIELD, KNIFE, LIVES_MAX, OVEN,
  PICKUP, PLAYER, PX_PER_METRE, SCORE,
} from './config.js';
import { canSee, daisyWarning, makeChef, makeFarmer, makeHand, stepChaser } from './ai.js';
import { buildRoute, dayDef, drawUpgrades, isFinale, unlockFeat, zoneAt } from './state.js';
import { range } from './random.js';

export const EVENT_DAY_DONE = 'day-done';
export const EVENT_ESCAPED = 'escaped';
export const EVENT_CAUGHT = 'caught';
export const EVENT_HURT = 'hurt';
export const EVENT_LUNGE = 'lunge';
export const EVENT_THROW = 'throw';
export const EVENT_GOBBLE = 'gobble';
export const EVENT_HIDE = 'hide';
export const EVENT_DECOY = 'decoy';
export const EVENT_FEAT = 'feat';

function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

function inCover(state, x, y) {
  for (const h of state.route.haystacks) {
    if (dist(x, y, h.x, h.y) < h.r + COVER.hideRadius * 0.4) return true;
  }
  for (const c of state.route.cornRows) {
    if (x > c.x - c.w / 2 && x < c.x + c.w / 2 && y > c.y - c.h / 2 && y < c.y + c.h / 2) return true;
  }
  return false;
}

function inCornSlow(state, x, y) {
  for (const c of state.route.cornRows) {
    if (x > c.x - c.w / 2 && x < c.x + c.w / 2 && y > c.y - c.h / 2 && y < c.y + c.h / 2) return true;
  }
  return false;
}

/** Spawn the day's chasers. */
export function spawnEnemies(state) {
  const day = dayDef(state);
  const L = state.route.length;
  const farmer = makeFarmer(420, 300, day.farmerSpeed);
  farmer.routeLength = L;
  state.farmer = farmer;
  state.hands = [];
  if (day.hands >= 1) {
    const mabel = makeHand(L * 0.55, 250, 'Mabel');
    mabel.routeLength = L;
    state.hands.push(mabel);
  }
  if (day.hands >= 2) {
    const gus = makeHand(L * 0.75, 500, 'Gus');
    gus.routeLength = L;
    state.hands.push(gus);
  }
  state.chef = null;
  if (day.chef) {
    const chef = makeChef(L * 0.88, 320);
    chef.routeLength = L;
    state.chef = chef;
  }
  state.knives = [];
  state.decoys = [];
}

/** Start (or restart) a day: fresh route, fresh enemies, player at the coop. */
export function startDay(state, dayIndex) {
  state.dayIndex = dayIndex;
  state.route = buildRoute(state.rng, dayIndex);
  state.player.x = 90;
  state.player.y = 380;
  state.player.vx = 0;
  state.player.vy = 0;
  state.player.stamina = state.mods.staminaMax;
  state.player.heat = 0;
  state.player.hidden = false;
  state.player.invulnerable = 0;
  state.stats.dayStartLives = state.lives;
  state.stats.dayHits = 0;
  state.dayTime = 0;
  state.cameraX = 0;
  spawnEnemies(state);
}

function loseLife(state, events, reason) {
  state.lives -= 1;
  state.stats.dayHits += 1;
  state.player.invulnerable = 2;
  state.player.heat = 0;
  state.player.hidden = false;
  state.shake = 0.4;
  if (state.lives <= 0) {
    state.outcome = 'caught';
    state.endReason = reason;
    events.push(EVENT_CAUGHT);
  } else {
    // Knocked back toward the coop end of the current zone, farmer reset.
    state.player.x = Math.max(90, state.player.x - 260);
    state.player.y = 380;
    if (state.farmer) {
      state.farmer.state = 'patrol';
      state.farmer.x = Math.max(90, state.player.x - 320);
      state.farmer.y = 300;
    }
    events.push(EVENT_HURT);
  }
}

function addScore(state, points) {
  state.score += Math.round(points * state.mods.scoreMul);
}

export function stepWorld(state, input, dt) {
  const events = [];
  const p = state.player;
  const day = dayDef(state);
  state.time += dt;
  state.dayTime += dt;
  if (p.invulnerable > 0) p.invulnerable -= dt;
  if (state.shake > 0) state.shake -= dt;
  if (state.toastTimer > 0) state.toastTimer -= dt;
  if (p.gobbleTimer > 0) p.gobbleTimer -= dt;

  // --- Hiding: H toggles hide while standing in cover (haystack / corn). ---
  if (input.hideToggle) {
    if (!p.hidden && inCover(state, p.x, p.y)) {
      p.hidden = true;
      events.push(EVENT_HIDE);
    } else if (p.hidden) {
      p.hidden = false;
    }
  }
  if (p.hidden && !inCover(state, p.x, p.y)) p.hidden = false;
  if (p.hidden) state.stats.hiddenTime += dt;

  // --- Movement (hidden turkeys do not move). ---
  const sprinting = input.sprint && p.stamina > 1 && (input.x !== 0 || input.y !== 0) && !p.hidden;
  let speed = (sprinting ? PLAYER.sprint : PLAYER.walk) * state.mods.speedMul;
  if (inCornSlow(state, p.x, p.y)) speed *= 0.62; // corn rows slow you down
  if (sprinting) {
    p.stamina = Math.max(0, p.stamina - PLAYER.sprintDrain * dt);
    state.stats.sprintPx += speed * dt;
  } else {
    p.stamina = Math.min(state.mods.staminaMax, p.stamina + PLAYER.staminaRegen * dt);
  }
  const oldX = p.x;
  const oldY = p.y;
  p.x += input.x * speed * dt;
  p.y += input.y * speed * dt;
  if (input.x !== 0) p.facing = input.x > 0 ? 1 : -1;
  p.stepPhase += (Math.abs(input.x) + Math.abs(input.y)) * dt * 10;

  // --- Fences: blocked except through the gap. ---
  for (const f of state.route.fences) {
    const crossed = (oldX < f.x && p.x >= f.x) || (oldX > f.x && p.x <= f.x);
    if (crossed && Math.abs(p.y - f.gapY) > f.gapH / 2) {
      p.x = oldX; // bumped into the fence
      state.toast = 'A fence! Find the gap — follow the broken rails.';
      state.toastTimer = 1.2;
    }
  }
  p.x = Math.max(40, Math.min(state.route.length - 40, p.x));
  p.y = Math.max(FIELD.top + 24, Math.min(FIELD.groundY - 24, p.y));

  // --- Distance + score. ---
  if (p.x > state.bestDistancePx) {
    addScore(state, (p.x - state.bestDistancePx) * 0.12 * SCORE.perMetre / PX_PER_METRE);
    state.bestDistancePx = p.x;
  }

  // --- Gobble taunt: brief speed burst, farmers glance over. ---
  if (input.gobble && p.gobbleTimer <= 0) {
    p.gobbleTimer = 1.2;
    p.stamina = Math.min(state.mods.staminaMax, p.stamina + 8);
    events.push(EVENT_GOBBLE);
  }

  // --- Decoys: drop a straw turkey; chasers go for it instead. ---
  if (input.decoy && state.mods.decoys > 0) {
    const d = input.decoy;
    const wx = state.cameraX + d.x;
    const wy = d.y;
    if (dist(wx, wy, p.x, p.y) < 420) {
      state.decoys.push({ x: wx, y: wy, t: DECOY.duration, eaten: false });
      state.mods.decoys -= 1;
      state.stats.decoysUsed += 1;
      addScore(state, SCORE.decoyUsed);
      events.push(EVENT_DECOY);
      if (state.stats.decoysUsed === 3) unlockFeat(state, 'decoy3');
    }
  }
  for (const d of state.decoys) d.t -= dt;
  state.decoys = state.decoys.filter((d) => d.t > 0 && !d.eaten);

  // --- Ovens: heat builds near them; at 100 you lose a life. ---
  let nearOven = false;
  for (const o of state.route.ovens) {
    const d = dist(p.x, p.y, o.x, o.y);
    if (d < OVEN.radius + 30) {
      nearOven = true;
      p.heat = Math.min(100, p.heat + OVEN.heatRate * dt * (1 - d / (OVEN.radius + 60)));
      if (p.heat >= 100) loseLife(state, events, 'The oven heat caught up with Gobble.');
    }
  }
  if (!nearOven) p.heat = Math.max(0, p.heat - OVEN.coolRate * dt);
  state.nearOven = nearOven;

  // --- Pickups (magnet pulls corn and apples in). ---
  for (const pk of state.route.pickups) {
    if (pk.taken) continue;
    let d = dist(p.x, p.y, pk.x, pk.y);
    if (state.mods.magnet && (pk.kind === 'corn' || pk.kind === 'apple') && d < 130) {
      pk.x += ((p.x - pk.x) / d) * 260 * dt;
      pk.y += ((p.y - pk.y) / d) * 260 * dt;
      d = dist(p.x, p.y, pk.x, pk.y);
    }
    const r = PICKUP[pk.kind] ? PICKUP[pk.kind].radius : 16;
    if (d < r + PLAYER.radius) {
      pk.taken = true;
      if (pk.kind === 'corn') {
        state.stats.corn += 1;
        addScore(state, PICKUP.corn.points);
        if (state.stats.corn === 1) unlockFeat(state, 'first-corn');
        if (state.stats.corn === 10) unlockFeat(state, 'corn10');
        if (state.stats.corn === 50) unlockFeat(state, 'corn50');
      } else if (pk.kind === 'apple') {
        state.stats.apples += 1;
        addScore(state, PICKUP.apple.points);
        if (state.stats.apples === 10) unlockFeat(state, 'apple10');
      } else if (pk.kind === 'feather') {
        state.stats.feathers += 1;
        addScore(state, PICKUP.feather.points);
        unlockFeat(state, 'feather');
      } else if (pk.kind === 'disguise') {
        state.mods.detectMul *= 0.8;
        addScore(state, 60);
      } else if (pk.kind === 'decoy') {
        state.mods.decoys += 1;
        addScore(state, 30);
      }
    }
  }

  // --- Enemies. ---
  const chasers = [state.farmer, ...state.hands, state.chef].filter(Boolean);
  for (const e of chasers) {
    const ev = stepChaser(state, e, dt);
    if (ev === 'lunge') events.push(EVENT_LUNGE);
    if (ev === 'throw') events.push(EVENT_THROW);
    if (ev === 'caught') loseLife(state, events, `${e.name} caught Gobble with the carving knife.`);
  }
  // A lunge that ends without a catch is a dodge worth points.
  if (state.farmer) {
    if (state.farmer.state === 'lunge' && !state._lungeArmed) {
      state._lungeArmed = true;
      state._lungeHits = state.stats.dayHits;
    }
    if (state.farmer.state !== 'lunge' && state._lungeArmed) {
      state._lungeArmed = false;
      if (state._lungeHits === state.stats.dayHits) {
        state.stats.lungesDodged += 1;
        addScore(state, SCORE.lungeDodge);
        unlockFeat(state, 'dodge-lunge');
      }
    }
  }

  // --- Thrown knives. ---
  for (const k of state.knives) {
    k.x += k.vx * dt;
    k.y += k.vy * dt;
    k.spin += dt * 12;
    const d = dist(k.x, k.y, p.x, p.y);
    if (d < 150) k.close = true;
    if (d < KNIFE.radius + PLAYER.radius && p.invulnerable <= 0) {
      k.hit = true;
      loseLife(state, events, 'A thrown carving knife caught Gobble.');
    }
  }
  for (const k of state.knives.filter((k) => k.hit || k.x < -60 || k.x > state.route.length + 60 || k.y < 0 || k.y > FIELD.height + 60)) {
    if (!k.hit && k.close) {
      state.stats.knivesDodged += 1;
      addScore(state, SCORE.knifeDodge);
      unlockFeat(state, 'dodge-knife5');
      if (k.chef) {
        state.stats.chefDodges += 1;
        unlockFeat(state, 'chef-dodge');
      }
    }
  }
  state.knives = state.knives.filter((k) => !k.hit && k.x > -60 && k.x < state.route.length + 60 && k.y > 0 && k.y < FIELD.height + 60);

  // --- Daisy the Duck warns when Bram closes in. ---
  state.daisyWarn = daisyWarning(state) ? Math.max(state.daisyWarn, 1.5) : Math.max(0, state.daisyWarn - dt);

  // --- Feats from counters. ---
  const metres = Math.floor(state.bestDistancePx / PX_PER_METRE);
  if (metres >= 100) unlockFeat(state, 'dist100');
  if (metres >= 500) unlockFeat(state, 'dist500');
  if (metres >= 1000) unlockFeat(state, 'dist1000');
  if (state.stats.hiddenTime >= 10) unlockFeat(state, 'hide10');
  if (state.stats.sprintPx / PX_PER_METRE >= 500) unlockFeat(state, 'sprint500');
  if (state.score >= 5000) unlockFeat(state, 'score5000');
  if (state.stats.knivesDodged >= 5) unlockFeat(state, 'dodge-knife5');
  if (state.featQueue.length > 0) {
    state.featQueue = [];
    events.push(EVENT_FEAT);
  }

  // --- Camera follows the turkey. ---
  const targetCam = Math.max(0, Math.min(state.route.length - FIELD.width, p.x - FIELD.width * 0.42));
  state.cameraX += (targetCam - state.cameraX) * Math.min(1, dt * 6);

  // --- Day complete? Reach the forest gate at the route's end. ---
  if (state.outcome === null && p.x >= state.route.length - 70) {
    if (isFinale(state) && !state.endless) {
      addScore(state, SCORE.finaleBonus);
      unlockFeat(state, 'finale');
      state.outcome = 'escaped';
      state.endReason = 'Gobble slipped into the forest as the Thanksgiving ovens cooled. Free at last!';
      events.push(EVENT_ESCAPED);
    } else if (state.endless) {
      // Endless: a longer, harder route; keep running.
      state.endlessLevel += 1;
      state.route = buildRoute(state.rng, Math.min(3, state.dayIndex));
      state.route.length += state.endlessLevel * 600;
      p.x = 90;
      state.bestDistancePx = Math.max(state.bestDistancePx, 0);
      spawnEnemies(state);
    } else {
      addScore(state, SCORE.dayBonus);
      unlockFeat(state, `day${state.dayIndex + 1}`);
      if (state.stats.dayHits === 0) unlockFeat(state, 'no-hit-day');
      state.upgradeChoices = drawUpgrades(state.rng, state.ownedUpgrades);
      events.push(EVENT_DAY_DONE);
    }
  }

  return events;
}

/** Advance to the next day after the player picks an upgrade. */
export function nextDay(state) {
  const next = Math.min(state.dayIndex + 1, DAYS.length - 1);
  startDay(state, next);
}

export { CHEF, FARMER, range };

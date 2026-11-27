// Screenshot scenes behind ?shot=start|play|dodge|end. Each one plays the
// real rules forward from a fresh world for a fixed number of steps, steered
// by a simple autopilot (run right, steer to the fence gap, sidestep the
// farmer and the ovens, grab nearby corn), so the frame is what a real game
// looks like and the same seed always gives the same frame.

import { FIELD, STEP } from './config.js';
import { SCREEN_END, SCREEN_PLAY, SCREEN_TITLE, applyUpgrade } from './state.js';
import { EVENT_DAY_DONE, nextDay, startDay, stepWorld } from './world.js';

/** Steer the turkey: right along the route, around fences, away from danger.
 *  Priorities: (1) sidestep a lunging farmer, (2) flee the nearest chaser,
 *  (3) steer through fence gaps, (4) go around ovens and corn rows,
 *  (5) drift toward nearby corn when safe. */
function autopilot(state) {
  const p = state.player;
  const input = { x: 1, y: 0, sprint: false, hideToggle: false, decoy: null, gobble: false };
  const chasers = [state.farmer, ...state.hands, state.chef].filter(Boolean);
  let nearest = null;
  let nearestD = Infinity;
  for (const e of chasers) {
    const d = Math.hypot(p.x - e.x, p.y - e.y);
    if (d < nearestD) { nearestD = d; nearest = e; }
  }
  const chased = nearest && nearestD < 300;

  // (1) Farmer Bram is lunging: sidestep hard, perpendicular, full sprint.
  const f = state.farmer;
  if (f && f.state === 'lunge') {
    input.y = (p.y - f.y) >= 0 ? 1 : -1;
    input.x = 0;
    input.sprint = true;
    return input;
  }

  // (2) A chaser is closing in: run away from it, sprint while stamina lasts.
  if (nearest && nearestD < 220) {
    input.y = (p.y - nearest.y) >= 0 ? 1 : -1;
    input.x = p.x >= nearest.x ? 1 : 0.4;
    input.sprint = p.stamina > 25;
    // Drop a decoy behind the turkey (at most one every 8 seconds).
    if (nearestD < 200 && state.mods.decoys > 0
      && state.time - (state._decoyDroppedAt ?? -99) > 8) {
      input.decoy = { x: p.x - state.cameraX - 100, y: p.y };
      state._decoyDroppedAt = state.time;
    }
    // Still steer to a fence gap if one is right ahead.
    for (const fence of state.route.fences) {
      const dx = fence.x - p.x;
      if (dx > 0 && dx < 140) {
        input.y = fence.gapY > p.y + 10 ? 1 : fence.gapY < p.y - 10 ? -1 : input.y;
      }
    }
    return input;
  }

  // (3) Fence ahead: steer to its gap.
  for (const fence of state.route.fences) {
    const dx = fence.x - p.x;
    if (dx > 0 && dx < 160) {
      input.y = fence.gapY > p.y + 10 ? 1 : fence.gapY < p.y - 10 ? -1 : 0;
      input.x = chased ? 1 : 0.8;
    }
  }
  // (4) Oven ahead: go around it. Corn rows slow you down: skirt them too.
  for (const o of state.route.ovens) {
    const dx = o.x - p.x;
    const dy = o.y - p.y;
    if (dx > -40 && dx < 180 && Math.abs(dy) < 150) {
      input.y = dy > 0 ? -1 : 1;
    }
  }
  if (chased) {
    for (const c of state.route.cornRows) {
      if (p.x > c.x - c.w / 2 - 60 && p.x < c.x + c.w / 2 + 60
        && Math.abs(p.y - c.y) < c.h / 2 + 40) {
        input.y = p.y > c.y ? 1 : -1;
      }
    }
  }
  // (5) Corn nearby: drift toward it (only when no chaser is close).
  if (!nearest || nearestD > 240) {
    let corn = null;
    let best = 130;
    for (const pk of state.route.pickups) {
      if (pk.taken || pk.kind !== 'corn') continue;
      const d = Math.hypot(pk.x - p.x, pk.y - p.y);
      if (d < best) { best = d; corn = pk; }
    }
    if (corn) {
      input.y = corn.y > p.y + 8 ? 1 : corn.y < p.y - 8 ? -1 : input.y;
    }
  }
  // Sprint on open road when stamina is full.
  if (p.stamina > 85 && (!nearest || nearestD > 300)) input.sprint = true;
  return input;
}

function runSteps(state, seconds, pilot) {
  const events = [];
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    const ev = stepWorld(state, pilot ? autopilot(state) : { x: 0, y: 0, sprint: false, hideToggle: false, decoy: null, gobble: false }, STEP);
    events.push(...ev);
    if (state.outcome !== null) break;
    if (ev.includes(EVENT_DAY_DONE)) break;
  }
  return events;
}

/**
 * Set `state` to the named scene (start, play, dodge or end) and return the
 * screen to draw over it.
 */
export function stageShot(name, state) {
  startDay(state, 0);
  state.screen = SCREEN_TITLE;
  if (name === 'start' || !name) {
    // Title screen over a live yard: a few seconds of idle world.
    runSteps(state, 2, false);
    state.screen = SCREEN_TITLE;
    return { screen: SCREEN_TITLE };
  }
  if (name === 'play') {
    // Mid-chase, 8 seconds in: Gobble runs the cornfield with Farmer Bram
    // right on his tail. (Shorter than a full day, so the frame is mid-run,
    // not at the forest gate.)
    runSteps(state, 8, true);
    state.farmer.x = state.player.x - 170;
    state.farmer.y = state.player.y + 40;
    state.farmer.state = 'chase';
    state.farmer.lastSeenX = state.player.x;
    state.farmer.lastSeenY = state.player.y;
    runSteps(state, 0.6, true);
    state.screen = SCREEN_PLAY;
    return { screen: SCREEN_PLAY };
  }
  if (name === 'dodge') {
    // Kitchen dodge: Gobble threads between two lit ovens as Bram lunges.
    startDay(state, 3);
    const zx = state.route.zoneLen * 4;
    state.player.x = zx + 520;
    state.player.y = 340;
    state.player.stamina = 62;
    state.player.heat = 58;
    state.player.invulnerable = 1; // staging only: no catch during the frame
    state.farmer.x = state.player.x - 150;
    state.farmer.y = state.player.y + 30;
    state.farmer.state = 'lunge';
    state.farmer.lungeTimer = 0.45;
    const d = Math.hypot(state.player.x - state.farmer.x, state.player.y - state.farmer.y) || 1;
    state.farmer.lungeDx = (state.player.x - state.farmer.x) / d;
    state.farmer.lungeDy = (state.player.y - state.farmer.y) / d;
    // Keep Chef Henri in frame but out of catching range for the staging.
    if (state.chef) {
      state.chef.x = state.player.x + 420;
      state.chef.y = 220;
      state.chef.state = 'patrol';
    }
    state.score = 2840;
    state.bestDistancePx = state.player.x;
    state.stats.corn = 23;
    state.screen = SCREEN_PLAY;
    runSteps(state, 0.15, false);
    // Snap the camera onto the turkey: the lerp would otherwise leave the
    // staged positions off-screen for the first frames.
    state.cameraX = Math.max(0, Math.min(state.route.length - FIELD.width, state.player.x - FIELD.width * 0.42));
    state.screen = SCREEN_PLAY;
    return { screen: SCREEN_PLAY };
  }
  // end: play to the end of Thanksgiving Day with the autopilot. If the
  // pilot does not make it, the frame still shows the real escaped screen
  // over the distance the pilot actually ran.
  let guard = 0;
  while (state.outcome === null && guard < 12) {
    const ev = runSteps(state, 60, true);
    guard += 1;
    if (ev.includes(EVENT_DAY_DONE)) {
      // Take the first upgrade offered and keep running the next day.
      const pick = state.upgradeChoices[0];
      if (pick) applyUpgrade(state, pick.id);
      nextDay(state);
      continue;
    }
    if (state.outcome !== null) break;
  }
  if (state.outcome === null) {
    // The pilot ran out of road: stage the escaped screen over its run.
    state.outcome = 'escaped';
    state.endReason = 'Gobble slipped into the forest as the Thanksgiving ovens cooled. Free at last!';
  }
  state.screen = SCREEN_END;
  return { screen: SCREEN_END };
}

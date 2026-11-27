// Enemy AI: Farmer Bram, farmhands Mabel & Gus, and Chef Henri.
// States: patrol -> suspicious -> chase -> lunge (farmer/chef) / throw (chef).
// The AI reads the player: detection radius shrinks with disguises and
// while the turkey hides in cover; decoys pull chasers away.

import { CHEF, FARMER, FIELD, HAND, KNIFE } from './config.js';
import { range } from './random.js';

export function makeFarmer(x, y, speed) {
  return {
    kind: 'farmer', name: 'Farmer Bram',
    x, y, vx: 0, vy: 0,
    state: 'patrol', targetX: x, targetY: y,
    patrolDir: 1, waitTimer: 0,
    chaseSpeed: speed,
    lungeTimer: 0, lungeCooldown: 0, lungeDx: 0, lungeDy: 0,
    lastSeenX: x, lastSeenY: y,
  };
}

export function makeHand(x, y, name) {
  return {
    kind: 'hand', name,
    x, y, vx: 0, vy: 0,
    state: 'patrol', targetX: x, targetY: y,
    patrolDir: 1, waitTimer: 0,
    chaseSpeed: HAND.chaseSpeed,
    lastSeenX: x, lastSeenY: y,
  };
}

export function makeChef(x, y) {
  return {
    kind: 'chef', name: 'Chef Henri',
    x, y, vx: 0, vy: 0,
    state: 'patrol', targetX: x, targetY: y,
    patrolDir: 1, waitTimer: 0,
    chaseSpeed: CHEF.chaseSpeed,
    throwTimer: 1.5,
    lastSeenX: x, lastSeenY: y,
  };
}

function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

/** Can this enemy see the turkey right now? Cover and disguise shrink it. */
export function canSee(state, enemy, detectRadius) {
  const p = state.player;
  if (p.hidden) return false;
  if (p.invulnerable > 0.9) return false; // just got caught: a grace blink
  const d = dist(enemy.x, enemy.y, p.x, p.y);
  return d < detectRadius * state.mods.detectMul;
}

/** Nearest live decoy inside the enemy's notice radius, or null. */
export function nearestDecoy(state, enemy, radius) {
  let best = null;
  let bestD = radius;
  for (const d of state.decoys) {
    const dd = dist(enemy.x, enemy.y, d.x, d.y);
    if (dd < bestD) { best = d; bestD = dd; }
  }
  return best;
}

function moveToward(e, tx, ty, speed, dt) {
  const dx = tx - e.x;
  const dy = ty - e.y;
  const d = Math.hypot(dx, dy);
  if (d < 4) { e.vx = 0; e.vy = 0; return; }
  e.vx = (dx / d) * speed;
  e.vy = (dy / d) * speed;
  e.x += e.vx * dt;
  e.y += e.vy * dt;
}

function clampToField(e) {
  e.x = Math.max(40, Math.min(stateRouteLength(e) - 40, e.x));
  e.y = Math.max(FIELD.top + 30, Math.min(FIELD.groundY - 30, e.y));
}

// Route length is attached to the enemy by world.js when it spawns them.
function stateRouteLength(e) {
  return e.routeLength || 4200;
}

function patrol(e, dt, rng, speed) {
  if (e.waitTimer > 0) {
    e.waitTimer -= dt;
    e.vx = 0; e.vy = 0;
    return;
  }
  const d = dist(e.x, e.y, e.targetX, e.targetY);
  if (d < 12) {
    e.waitTimer = range(rng, 0.6, 2.2);
    e.targetX = Math.max(60, Math.min(stateRouteLength(e) - 60, e.x + (rng() - 0.5) * 700));
    e.targetY = Math.max(FIELD.top + 40, Math.min(FIELD.groundY - 40, e.y + (rng() - 0.5) * 300));
    return;
  }
  moveToward(e, e.targetX, e.targetY, speed, dt);
}

/**
 * One AI tick for a chaser. Returns an event string or null:
 * 'lunge' (farmer/chef started a lunge), 'throw' (chef threw a knife),
 * 'caught' (enemy touched the turkey).
 */
export function stepChaser(state, e, dt) {
  const p = state.player;
  const rng = state.rng;
  const isChef = e.kind === 'chef';
  const isHand = e.kind === 'hand';
  const detect = isChef ? CHEF.detectRadius : isHand ? HAND.detectRadius : FARMER.detectRadius;
  const chaseSpeed = e.chaseSpeed;
  const catchR = isChef ? CHEF.catchRadius : isHand ? HAND.catchRadius : FARMER.catchRadius;

  // A decoy pulls a chaser off the turkey.
  const decoy = nearestDecoy(state, e, 420);
  if (decoy && e.state !== 'lunge') {
    e.state = 'decoy';
    moveToward(e, decoy.x, decoy.y, chaseSpeed * 0.9, dt);
    if (dist(e.x, e.y, decoy.x, decoy.y) < 40) decoy.eaten = true;
    clampToField(e);
    return null;
  }
  if (e.state === 'decoy' && !decoy) e.state = 'patrol';

  const sees = canSee(state, e, detect);
  if (sees) {
    e.lastSeenX = p.x;
    e.lastSeenY = p.y;
    if (e.state !== 'chase' && e.state !== 'lunge') e.state = 'chase';
  } else if (e.state === 'chase' && dist(e.x, e.y, p.x, p.y) > FARMER.loseRadius) {
    e.state = 'suspicious';
  }

  if (e.state === 'suspicious') {
    moveToward(e, e.lastSeenX, e.lastSeenY, chaseSpeed * 0.55, dt);
    if (dist(e.x, e.y, e.lastSeenX, e.lastSeenY) < 20) e.state = 'patrol';
    clampToField(e);
    return null;
  }

  if (e.state === 'chase') {
    // Chef Henri throws carving knives from range instead of closing in.
    if (isChef) {
      e.throwTimer -= dt;
      const d = dist(e.x, e.y, p.x, p.y);
      if (d > 260) {
        moveToward(e, p.x, p.y, chaseSpeed * 0.8, dt);
      } else if (e.throwTimer <= 0) {
        e.throwTimer = CHEF.throwInterval;
        const dx = p.x - e.x;
        const dy = p.y - e.y;
        const dd = Math.hypot(dx, dy) || 1;
        state.knives.push({
          x: e.x, y: e.y, vx: (dx / dd) * KNIFE.speed, vy: (dy / dd) * KNIFE.speed,
          spin: 0, chef: true,
        });
        return 'throw';
      }
    } else if (!isHand) {
      // Farmer Bram lunges with the carving knife when close.
      const d = dist(e.x, e.y, p.x, p.y);
      e.lungeCooldown -= dt;
      if (d < FARMER.lungeRange && e.lungeCooldown <= 0) {
        e.state = 'lunge';
        e.lungeTimer = FARMER.lungeTelegraph;
        const dd = d || 1;
        e.lungeDx = ((p.x - e.x) / dd);
        e.lungeDy = ((p.y - e.y) / dd);
        return 'lunge';
      }
      moveToward(e, p.x, p.y, chaseSpeed, dt);
    } else {
      moveToward(e, p.x, p.y, chaseSpeed, dt);
    }
    clampToField(e);
    if (dist(e.x, e.y, p.x, p.y) < catchR && p.invulnerable <= 0) return 'caught';
    return null;
  }

  if (e.state === 'lunge') {
    e.lungeTimer -= dt;
    if (e.lungeTimer > 0) {
      // Telegraph: Bram raises the knife and the turkey can slip away.
      e.vx = 0; e.vy = 0;
      return null;
    }
    // Lunge carry: 0.35s of fast dash in the telegraphed direction.
    e.x += e.lungeDx * FARMER.lungeSpeed * dt;
    e.y += e.lungeDy * FARMER.lungeSpeed * dt;
    e.lungeCooldown = FARMER.lungeCooldown;
    if (dist(e.x, e.y, p.x, p.y) < catchR + 14 && p.invulnerable <= 0) {
      e.state = 'chase';
      return 'caught';
    }
    if (e.lungeTimer < -0.35) e.state = 'chase';
    clampToField(e);
    return null;
  }

  // Patrol.
  patrol(e, dt, rng, e.kind === 'farmer' ? FARMER.patrolSpeed : isChef ? CHEF.patrolSpeed : HAND.patrolSpeed);
  clampToField(e);
  return null;
}

/** Daisy the Duck quacks a warning when Bram closes in. */
export function daisyWarning(state) {
  if (!state.farmer) return false;
  const d = dist(state.farmer.x, state.farmer.y, state.player.x, state.player.y);
  return d < 260;
}

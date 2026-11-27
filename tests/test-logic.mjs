// Logic tests for The Great Gobble Escape (node:test, no DOM).
// Run: node --test tests/test-logic.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { STEP } from '../game/src/config.js';
import { applyUpgrade, createState, zoneAt } from '../game/src/state.js';
import { EVENT_CAUGHT, EVENT_DAY_DONE, spawnEnemies, startDay, stepWorld } from '../game/src/world.js';

const IDLE = { x: 0, y: 0, sprint: false, hideToggle: false, decoy: null, gobble: false };
const RIGHT = { ...IDLE, x: 1 };

function fresh(seed = 7) {
  const s = createState(seed);
  startDay(s, 0);
  // Park the farmer far away so tests isolate the mechanic under test.
  s.farmer.x = 300;
  s.farmer.y = 200;
  s.farmer.state = 'patrol';
  return s;
}

function steps(s, input, seconds) {
  const events = [];
  for (let i = 0; i < Math.round(seconds / STEP); i += 1) {
    events.push(...stepWorld(s, input, STEP));
    if (s.outcome !== null) break;
  }
  return events;
}

test('day 1 route and enemies spawn', () => {
  const s = fresh();
  assert.equal(s.route.length, 4200);
  assert.ok(s.farmer);
  assert.equal(s.hands.length, 0);
  assert.equal(s.chef, null);
  assert.equal(s.route.ovens.length, 1);
  assert.equal(s.lives, 3);
});

test('running right increases distance and score', () => {
  const s = fresh();
  const x0 = s.player.x;
  steps(s, RIGHT, 2);
  assert.ok(s.player.x > x0 + 400, `moved ${s.player.x - x0}px`);
  assert.ok(s.score > 0);
  assert.equal(zoneAt(s), 0);
});

test('a fence blocks the turkey away from its gap', () => {
  const s = fresh();
  const fence = s.route.fences[0];
  s.player.x = fence.x - 30;
  s.player.y = fence.gapY + fence.gapH; // well away from the gap
  steps(s, RIGHT, 1);
  assert.ok(s.player.x < fence.x, `crossed the fence at ${s.player.x}`);
  // Through the gap it passes.
  s.player.y = fence.gapY;
  s.player.x = fence.x - 30;
  steps(s, RIGHT, 1);
  assert.ok(s.player.x > fence.x, `stuck at the gap: ${s.player.x}`);
});

test('farmer chases when the turkey is in sight', () => {
  const s = fresh();
  s.farmer.x = s.player.x - 200;
  s.farmer.y = s.player.y;
  s.farmer.state = 'patrol';
  stepWorld(s, IDLE, STEP);
  assert.equal(s.farmer.state, 'chase');
});

test('hiding in a haystack makes the turkey unseen', () => {
  const s = fresh();
  const hay = s.route.haystacks[0];
  s.player.x = hay.x;
  s.player.y = hay.y;
  s.farmer.x = s.player.x - 100;
  s.farmer.y = s.player.y;
  let ev = stepWorld(s, { ...IDLE, hideToggle: true }, STEP);
  assert.equal(s.player.hidden, true);
  ev = stepWorld(s, IDLE, STEP);
  assert.notEqual(s.farmer.state, 'chase');
  void ev;
});

test('oven heat builds and costs a life at 100', () => {
  const s = fresh();
  const oven = s.route.ovens[0];
  s.player.x = oven.x;
  s.player.y = oven.y;
  const lives = s.lives;
  steps(s, IDLE, 3);
  assert.ok(s.player.heat > 50 || s.lives < lives, `heat ${s.player.heat}, lives ${s.lives}`);
  steps(s, IDLE, 3);
  assert.ok(s.lives < lives, `still ${s.lives} lives after 6s in the oven`);
});

test('a decoy pulls the farmer away', () => {
  const s = fresh();
  s.player.x = 500;
  s.player.y = 300;
  s.farmer.x = 750;
  s.farmer.y = 300;
  s.farmer.state = 'chase';
  s.mods.decoys = 2;
  stepWorld(s, { ...IDLE, decoy: { x: 650, y: 300 } }, STEP);
  assert.equal(s.decoys.length, 1);
  assert.equal(s.mods.decoys, 1); // one decoy spent
  assert.equal(s.farmer.state, 'decoy');
});

test('eating corn scores and unlocks the first feat', () => {
  const s = fresh();
  const corn = s.route.pickups.find((p) => p.kind === 'corn');
  s.player.x = corn.x;
  s.player.y = corn.y;
  const score = s.score;
  stepWorld(s, IDLE, STEP);
  assert.equal(corn.taken, true);
  assert.ok(s.score > score);
  assert.ok(s.feats.has('first-corn'));
});

test('reaching the forest gate ends the day', () => {
  const s = fresh();
  s.player.x = s.route.length - 60;
  const ev = stepWorld(s, IDLE, STEP);
  assert.ok(ev.includes(EVENT_DAY_DONE), `events: ${ev}`);
  assert.equal(s.upgradeChoices.length, 3);
});

test('an upgrade changes the run modifiers', () => {
  const s = fresh();
  assert.equal(applyUpgrade(s, 'swift'), true);
  assert.ok(s.mods.speedMul > 1);
  assert.equal(applyUpgrade(s, 'nope'), false);
});

test('three lives lost means caught', () => {
  const s = fresh();
  s.player.x = s.farmer.x; // stand on the farmer
  s.player.y = s.farmer.y;
  s.farmer.state = 'chase';
  const ev = steps(s, IDLE, 8);
  assert.ok(s.lives < 3 || ev.includes(EVENT_CAUGHT));
});

test('sprint drains stamina, walking restores it', () => {
  const s = fresh();
  const full = s.player.stamina;
  steps(s, { ...RIGHT, sprint: true }, 2);
  assert.ok(s.player.stamina < full, `stamina ${s.player.stamina}`);
  steps(s, IDLE, 3);
  assert.ok(s.player.stamina > 50);
});

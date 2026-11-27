// The Great Gobble Escape — every tuning number, colour, name and list in
// one place. The playfield is a fixed 1280x720 logical area; the renderer
// scales it to the window, so no rule depends on the screen size.

export const FIELD = { width: 1280, height: 720, top: 96, groundY: 648 };

/** Fixed simulation step, in seconds: 60 updates a second. */
export const STEP = 1 / 60;

export const TITLE =
  'The Great Gobble Escape — 5 Farm Zones, 3 Days to Thanksgiving, 6 Named Characters, 8 Disguises & Power-Ups, 20 Feats';

export const PLAYER = {
  radius: 26,
  walk: 300,
  sprint: 470,
  accel: 2400,
  staminaMax: 100,
  sprintDrain: 30, // per second
  staminaRegen: 20, // per second, while not sprinting
  hideDrain: 0,
};

export const LIVES_START = 3;
export const LIVES_MAX = 5;

/** Route length in px for each day; day 4 is Thanksgiving, the finale. */
export const DAYS = [
  { name: 'Day 1 — Monday', length: 4200, farmerSpeed: 250, hands: 0, ovens: 1, knives: 0 },
  { name: 'Day 2 — Tuesday', length: 4800, farmerSpeed: 275, hands: 1, ovens: 2, knives: 1 },
  { name: 'Day 3 — Wednesday', length: 5400, farmerSpeed: 300, hands: 2, ovens: 3, knives: 2 },
  { name: 'Thanksgiving Day — The Finale', length: 6000, farmerSpeed: 320, hands: 2, ovens: 5, knives: 3, chef: true },
];

/** The five farm zones, in route order; each zone is a slice of the route. */
export const ZONES = [
  { name: 'Coop Yard', blurb: 'Home. Gobble slips the coop fence at dawn.', sky: '#f7b267', ground: '#c98f4e', grass: '#8a9a4b' },
  { name: 'Cornfield', blurb: 'Tall corn rows — perfect cover, slow going.', sky: '#f2a65a', ground: '#b98a45', grass: '#6f7d2e' },
  { name: 'Apple Orchard', blurb: 'Falling apples. Farmer Bram patrols the rows.', sky: '#ee9b4d', ground: '#a87c3f', grass: '#7d8f3e' },
  { name: 'Red Barn', blurb: 'Haystacks to hide in. Mabel and Gus sweep the yard.', sky: '#e88f4a', ground: '#9c6b38', grass: '#8a7a35' },
  { name: 'Farmhouse Kitchen', blurb: 'The ovens are lit. Chef Henri waits with his carving knife.', sky: '#dd7f3e', ground: '#8d5a34', grass: '#6b5a2e' },
];

/** Named characters. 6 in all: the turkey, the farmer, two farmhands,
 *  the head chef (the hidden critic of Thanksgiving), and a duck ally. */
export const CHARACTERS = {
  turkey: { name: 'Gobble', role: 'The turkey — you. Escaping becoming dinner.' },
  farmer: { name: 'Farmer Bram', role: 'Owns the farm. Chases with a carving knife.' },
  hand1: { name: 'Mabel', role: 'Farmhand. Sweeps the barn yard, slow but steady.' },
  hand2: { name: 'Gus', role: 'Farmhand. Guards the orchard gate.' },
  chef: { name: 'Chef Henri', role: 'Head chef of Thanksgiving. The hidden critic. Fast, throws knives.' },
  duck: { name: 'Daisy the Duck', role: 'Ally. Quacks a warning when Bram is near.' },
};

export const FARMER = {
  patrolSpeed: 130,
  chaseSpeed: 335, // below the turkey sprint (470), above the walk (300)
  detectRadius: 340,
  loseRadius: 520,
  lungeRange: 110,
  lungeTelegraph: 0.45, // seconds of warning before the lunge
  lungeSpeed: 720,
  lungeCooldown: 1.6,
  catchRadius: 46,
};

export const HAND = {
  patrolSpeed: 105,
  chaseSpeed: 265,
  detectRadius: 260,
  catchRadius: 44,
};

export const CHEF = {
  patrolSpeed: 150,
  chaseSpeed: 360,
  detectRadius: 380,
  throwInterval: 2.6,
  throwSpeed: 520,
  catchRadius: 46,
};

/** Thrown carving knives (Chef Henri, day 2+). */
export const KNIFE = { speed: 520, radius: 14, damageLives: 1 };

/** Ovens: standing in the heat builds heat; at 100 you lose a life. */
export const OVEN = { width: 120, height: 150, heatRate: 55, coolRate: 40, radius: 95 };

export const PICKUP = {
  corn: { points: 10, radius: 16 },
  apple: { points: 25, radius: 16 },
  feather: { points: 100, radius: 18 },
  disguise: { radius: 18 },
  decoy: { radius: 18 },
};

export const DECOY = { duration: 6, radius: 22, distractRadius: 420 };

/** Hiding: haystacks and corn rows. Hidden while still inside cover. */
export const COVER = { hideRadius: 46 };

/** Upgrades offered between days — pick 1 of 3. 8 in the pool. */
export const UPGRADES = [
  { id: 'swift', name: 'Swift Feet', blurb: '+12% run speed', apply: (u) => { u.speedMul *= 1.12; } },
  { id: 'lungs', name: 'Deep Lungs', blurb: '+40 max stamina', apply: (u) => { u.staminaMax += 40; } },
  { id: 'straw', name: 'Straw Hat Disguise', blurb: 'Farmers spot you 25% later', apply: (u) => { u.detectMul *= 0.75; } },
  { id: 'chicken', name: 'Chicken Costume', blurb: 'Farmers spot you 40% later', apply: (u) => { u.detectMul *= 0.6; } },
  { id: 'decoys', name: 'Decoy Pouch', blurb: '+2 straw-turkey decoys', apply: (u) => { u.decoys += 2; } },
  { id: 'hearty', name: 'Hearty Appetite', blurb: '+1 life (max 5)', apply: (u) => { u.livesBonus += 1; } },
  { id: 'magnet', name: 'Corn Magnet', blurb: 'Corn and apples drift to you', apply: (u) => { u.magnet = true; } },
  { id: 'charm', name: 'Golden Feather Charm', blurb: '+25% score from everything', apply: (u) => { u.scoreMul *= 1.25; } },
];

/** 20 feats. Each has an id, a name and a short line for the end screen. */
export const FEATS = [
  { id: 'first-corn', name: 'First Peck', blurb: 'Eat your first corn cob.' },
  { id: 'corn10', name: 'Corn Hoarder', blurb: 'Eat 10 corn cobs.' },
  { id: 'corn50', name: 'Corn Baron', blurb: 'Eat 50 corn cobs in one escape.' },
  { id: 'apple10', name: 'Orchard Raider', blurb: 'Eat 10 apples.' },
  { id: 'feather', name: 'Golden Feather', blurb: 'Find a golden feather.' },
  { id: 'dist100', name: 'First 100m', blurb: 'Run 100 metres from the coop.' },
  { id: 'dist500', name: 'Half Kilometre', blurb: 'Run 500 metres in one escape.' },
  { id: 'dist1000', name: 'Marathon Gobble', blurb: 'Run 1,000 metres in one escape.' },
  { id: 'hide10', name: 'Haystack Ghost', blurb: 'Stay hidden for 10 seconds in total.' },
  { id: 'decoy3', name: 'Decoy Master', blurb: 'Drop 3 straw-turkey decoys.' },
  { id: 'dodge-lunge', name: 'Close Call', blurb: 'Dodge Farmer Bram’s knife lunge.' },
  { id: 'dodge-knife5', name: 'Knife Dodger', blurb: 'Dodge 5 thrown carving knives.' },
  { id: 'day1', name: 'Monday Survivor', blurb: 'Escape Day 1.' },
  { id: 'day2', name: 'Tuesday Survivor', blurb: 'Escape Day 2.' },
  { id: 'day3', name: 'Wednesday Survivor', blurb: 'Escape Day 3.' },
  { id: 'finale', name: 'Thanksgiving Escape', blurb: 'Escape on Thanksgiving Day itself.' },
  { id: 'no-hit-day', name: 'Untouched', blurb: 'Finish a day without losing a life.' },
  { id: 'sprint500', name: 'Wind in the Feathers', blurb: 'Sprint 500 metres in total.' },
  { id: 'chef-dodge', name: 'Chef Dodger', blurb: 'Dodge one of Chef Henri’s thrown knives.' },
  { id: 'score5000', name: 'Five Thousand', blurb: 'Score 5,000 points in one escape.' },
];

export const SCORE = {
  perMetre: 2,
  lungeDodge: 50,
  knifeDodge: 40,
  dayBonus: 500,
  finaleBonus: 2000,
  decoyUsed: 15,
};

export const PALETTE = {
  skyTop: '#f9c784',
  skyMid: '#f2a65a',
  skyLow: '#e07b39',
  sun: '#fff3c4',
  cloud: 'rgba(255, 244, 214, 0.85)',
  hillFar: '#b5763a',
  hillNear: '#96602e',
  fence: '#7a4a26',
  fenceLight: '#9c6b38',
  hay: '#e8c15a',
  hayDark: '#c9a13b',
  cornStalk: '#5d7a26',
  cornLeaf: '#7fa33a',
  cornCob: '#f2c94c',
  appleTree: '#4a6b2a',
  apple: '#d9392b',
  barnRed: '#b03a2e',
  barnDark: '#7e2a20',
  barnRoof: '#6e2b22',
  kitchenWall: '#e8d9b0',
  kitchenTile: '#cbb98a',
  ovenBody: '#3d3d46',
  ovenFire: '#ff7b24',
  ovenGlow: 'rgba(255, 123, 36, 0.35)',
  turkeyBody: '#8a5a30',
  turkeyDark: '#6b4423',
  turkeyTail: ['#a0522d', '#d2691e', '#e8a33c', '#7a3b1e', '#c97b2d'],
  turkeyHead: '#e8e0d0',
  turkeyBeak: '#e8a33c',
  wattle: '#e5534b',
  farmerShirt: '#4a7fb5',
  farmerOveralls: '#3a5a7a',
  farmerSkin: '#e8b98a',
  farmerHat: '#d9c27a',
  handShirt: '#6b8e5a',
  chefWhite: '#f2ede2',
  chefHat: '#ffffff',
  knifeBlade: '#d7dde6',
  knifeHandle: '#4a3220',
  panel: 'rgba(43, 24, 10, 0.88)',
  panelEdge: '#e8a33c',
  text: '#fff6e6',
  muted: '#e8c98a',
  danger: '#ff5a3c',
  good: '#7ddb6a',
  stamina: '#7ddb6a',
  heat: '#ff7b24',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'great-gobble-escape.best';

/** Metres per pixel of route, for the HUD distance. */
export const PX_PER_METRE = 6;

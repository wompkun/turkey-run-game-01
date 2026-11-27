# The Great Gobble Escape — Implementation Plan

> Skill: writing-plans (native execution — implementer is this session).

**Goal:** A complete original turkey-escape game for turkey-run-game-01, built locally only.

**Architecture:** Plain 2D canvas game, ES modules, no libraries, no network.
Fixed 1280x720 logical field, camera scrolls a long farm route. Pure-logic
modules (config/random/state/ai/world) have no DOM access so node can test
them; render.js draws, main.js wires DOM + loop, shots.js stages
deterministic screenshot scenes from `?shot=`.

**Tech Stack:** Node 24 (kit asks 22.18+), vanilla JS canvas, WebAudio procedural
sound, headless Chromium (Playwright cache) + PIL for screenshots.

## Global Constraints (from kit/competition.yaml)

- game/ plain files, ≤993 entries, ≤48 MiB total; game/index.html ≤1 MiB,
  regular file; every reference a `data:` URI or a file inside game/.
- screenshots: 3–4 files, each ≤256 KiB, long side ≤1280, short side ≥480.
- dossier text cap 160 KiB (keep total game source well under it).
- vendor/makefun-game.ts copied unchanged; LICENSE MIT + SPDX; main.ts (Node)
  copies game/ + screenshots/ to MAKEFUN_OUTPUT_DIR and writes dossier.json.
- Player is a turkey escaping Thanksgiving dinner; chased by the farmer;
  dodging the oven and the carving knife; title screen, play HUD (score /
  distance / lives), end screen (caught or escaped) with restart.
- All code written by hand in this session. No repo/push/submit (parent does it).

## File map (one job each)

- `game/index.html` — canvas + status line, loads `./src/main.js`.
- `game/src/config.js` — tuning, palette, 5 zones, 6 named characters,
  8 upgrades, 20 feats, title numbers.
- `game/src/random.js` — mulberry32 seeded RNG.
- `game/src/input.js` — keyboard + mouse state, click-to-decoy point.
- `game/src/audio.js` — WebAudio procedural SFX + banjo loop, muteable.
- `game/src/state.js` — create/reset state, days, zones, feats, upgrades.
- `game/src/ai.js` — farmer/farmhand/chef AI: patrol, chase, lunge, thrown knife.
- `game/src/world.js` — step(): movement, stamina/heat, cover/hide, decoys,
  pickups, collisions, scoring, day-complete / caught / escaped.
- `game/src/render.js` — all canvas drawing: terrain per zone, characters,
  oven, HUD, title/upgrade/end screens.
- `game/src/shots.js` — `stageShot(name, world)` for start/play/dodge/end.
- `game/src/main.js` — loop, screen machine, wiring, `?shot=` + `?seed=`.
- `tests/test-logic.mjs` — node tests for world/state (TDD-light).
- `main.ts`, `vendor/makefun-game.ts`, `LICENSE`, `README.md`,
  `.makefun/owner.json`, `tools/serve.mjs`, `tools/shots.mjs`.

## Tasks

### 1. config + random + input + audio
Files: config.js, random.js, input.js, audio.js. Test: node import check.

### 2. state + ai + world (pure logic)
Files: state.js, ai.js, world.js. Interfaces: `createWorld(seed)`,
`stepWorld(w, input, dt)`, events bitmask (CAUGHT/ESCAPED/DAY_DONE/FEAT).
Test: tests/test-logic.mjs — zone advance, farmer chase trigger, oven heat
life loss, decoy distracts, day completion, scoring.

### 3. render + main + index.html
Files: render.js, main.js, index.html. Check: loads with no console error,
title screen draws, play starts on Enter/click.

### 4. shots.js + screenshot tooling
Files: shots.js, tools/serve.mjs, tools/shots.mjs (headless chrome + PIL
JPEG). Check: 4 shots 1280x720, each ≤256 KiB, visually verified by reading
the files; title / mid-chase / oven-dodge / escaped end.

### 5. main.ts + README + owner.json + verification
Run `MAKEFUN_OUTPUT_DIR=out node main.ts`; dossier.json written; game
within gates; headless play-test (simulate input, no console errors);
node tests pass. Report file list + line counts + verification results.

## Review Focus

- Farmer must be beatable: chase speed < turkey sprint, lunge telegraphed.
- Oven heat must be survivable: heat falls outside zone, warning before damage.
- Autopilot in shots.js must actually reach the end screen (cap steps, force
  fallback) or the end screenshot is fake — verify by reading the image.
- No `http:` reference anywhere in game/; no file outside game/ loaded.
- Dossier source text must fit 160 KiB — check dossier.json size.

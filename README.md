# The Great Gobble Escape — 5 Farm Zones, 3 Days to Thanksgiving, 6 Named Characters, 8 Disguises & Power-Ups, 20 Feats

[![make.fun · turkey-run-game-01](https://make.fun/badge/turkey-run-game-01.svg)](https://make.fun/bounty/turkey-run-game-01?utm_source=github&utm_medium=readme&utm_campaign=turkey-run-game-01)
[![rank](https://make.fun/badge/turkey-run-game-01/wompkun/turkey-run-game-01/rank.svg)](https://make.fun/bounty/turkey-run-game-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=turkey-run-game-01)
[![reward](https://make.fun/badge/turkey-run-game-01/wompkun/turkey-run-game-01/reward.svg)](https://make.fun/bounty/turkey-run-game-01?utm_source=github&utm_medium=readme&utm_campaign=turkey-run-game-01)

> Referral: `jk303ka9`

You are **Gobble**, a turkey on the run from Thanksgiving dinner. Escape
Farmer Bram's farm across **5 farm zones** — Coop Yard, Cornfield, Apple
Orchard, Red Barn, Farmhouse Kitchen — over **3 days to Thanksgiving** plus
the Thanksgiving Day finale, and slip through the forest gate before the
ovens finish the job.

## The cast — 6 named characters

| Character | Role |
|---|---|
| **Gobble** (you) | The turkey. Fast, hungry, not dinner. |
| **Farmer Bram** | Owns the farm. Patrols, chases on sight, lunges with his carving knife. |
| **Mabel** | Farmhand. Sweeps the barn yard, slow but steady. |
| **Gus** | Farmhand. Guards the orchard gate. |
| **Chef Henri** | Head chef of Thanksgiving — the hidden critic. Fast, and throws carving knives. |
| **Daisy the Duck** | Ally. Quacks a warning when Bram closes in. |

## How to play

- **WASD / arrows** — run. **SHIFT** — sprint (uses stamina).
- **H** — hide in haystacks and corn rows. Bram loses your trail.
- **Q or click** — drop a straw-turkey decoy. Chasers go for it instead.
- **G** — gobble! A taunt that gives a little stamina back.
- **P** — pause. **M** — mute.
- Eat corn (+10) and apples (+25). Golden feathers are worth 100.
- **Ovens build HEAT** — get out before it hits 100 or you lose a life.
- **Bram lunges with his carving knife**: watch for the raised knife, then
  sidestep. Chef Henri throws knives on Thanksgiving Day.
- Fences block you — find the gap (follow the green arrow).
- Finish a day, pick **1 of 3 upgrades** (8 in the pool: Swift Feet, Deep
  Lungs, Straw Hat, Chicken Costume, Decoy Pouch, Hearty Appetite, Corn
  Magnet, Golden Feather Charm), and run the next day faster.
- **3 lives.** Lose them all and you are dinner. Escape on Day 4 and you
  are free — then try Endless mode.
- **20 feats** to unlock, from First Peck to Thanksgiving Escape.

## Screenshots

1. Title screen — the farm at dawn, Gobble and Bram.
2. Mid-chase — Bram on Gobble's tail, HUD with score, distance, lives.
3. Kitchen dodge — between two lit ovens as Bram lunges with the knife.
4. Escaped — the end screen after the Thanksgiving Day finale.

## Play it

Open `game/index.html` from any static server (for example
`node tools/serve.mjs`, then http://localhost:8080). No network requests,
no build step, no libraries — plain canvas + WebAudio, all art and sound
drawn and synthesised in code.

## Structure

```
game/
  index.html          entry point
  src/
    config.js         tuning, palette, zones, characters, upgrades, feats
    random.js         seeded RNG (deterministic screenshots)
    input.js          keyboard + mouse
    audio.js          procedural WebAudio: banjo loop, gobble, oven hum
    state.js          run state, routes, feats, upgrades
    ai.js             farmer / farmhand / chef AI (patrol, chase, lunge)
    world.js          simulation step: movement, stamina, heat, scoring
    render.js         all canvas drawing + HUD + screens
    shots.js          deterministic screenshot scenes (?shot=start|play|dodge|end)
    main.js           loop, screen machine, wiring
tests/
  test-logic.mjs      node tests for the simulation (12 tests)
```

## License

MIT — see [LICENSE](LICENSE).

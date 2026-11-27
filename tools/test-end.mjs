// Dev-only trace: run the end-shot staging in node and print the outcome.
import { createState } from '../game/src/state.js';
import { stageShot } from '../game/src/shots.js';
const s = createState(7);
const r = stageShot('end', s);
console.log('screen:', r.screen, '| outcome:', s.outcome, '| reason:', s.endReason);
console.log('day:', s.dayIndex, 'lives:', s.lives, 'score:', s.score, 'feats:', s.feats.size, 'dist m:', Math.floor(s.bestDistancePx / 6));

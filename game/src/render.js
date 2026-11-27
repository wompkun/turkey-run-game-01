// All canvas drawing: farm terrain per zone, characters, oven, HUD and the
// title / upgrade / end screens. No game logic lives here — it only reads
// state. Buttons for the current screen are exported so main.js can hit-test
// clicks against the same rectangles that are drawn.

import {
  DAYS, FEATS, FIELD, FONT, OVEN, PALETTE, PICKUP, PLAYER, PX_PER_METRE, UPGRADES, ZONES,
} from './config.js';
import { distanceMetres, zoneAt, zoneName } from './state.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_UPGRADE = 'upgrade';
export const SCREEN_END = 'end';

const TAU = Math.PI * 2;

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function ellipse(ctx, x, y, rx, ry) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, TAU);
  ctx.fill();
}

function text(ctx, s, x, y, size, color, align, weight) {
  ctx.fillStyle = color || PALETTE.text;
  ctx.font = `${weight || 600} ${size}px ${FONT}`;
  ctx.textAlign = align || 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(s, x, y);
}

/* ---------------- characters ---------------- */

/** The turkey. `opts.hidden` draws it tucked inside a haystack. */
export function drawTurkey(ctx, x, y, facing, phase, opts) {
  const o = opts || {};
  const bob = Math.sin(phase) * 2;
  const legSwing = Math.sin(phase) * 6;
  ctx.save();
  ctx.translate(x, y + bob);
  ctx.scale(facing, 1);
  if (o.ghost) ctx.globalAlpha = 0.45;
  // Legs.
  ctx.strokeStyle = '#e8a33c';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-6, 8); ctx.lineTo(-6 + legSwing, 24);
  ctx.moveTo(6, 8); ctx.lineTo(6 - legSwing, 24);
  ctx.stroke();
  // Tail fan.
  for (let i = 0; i < 5; i += 1) {
    const a = -Math.PI / 2 + (i - 2) * 0.36;
    ctx.strokeStyle = PALETTE.turkeyTail[i];
    ctx.lineWidth = 9;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-16, -4);
    ctx.lineTo(-16 + Math.cos(a) * 30, -4 + Math.sin(a) * 30);
    ctx.stroke();
  }
  // Body.
  ctx.fillStyle = PALETTE.turkeyBody;
  ellipse(ctx, 0, 0, 24, 19);
  ctx.fillStyle = PALETTE.turkeyDark;
  ellipse(ctx, -4, 6, 16, 10);
  // Wing.
  ctx.fillStyle = '#7a4a26';
  ellipse(ctx, -2, 2, 13, 8);
  // Neck + head.
  ctx.strokeStyle = PALETTE.turkeyBody;
  ctx.lineWidth = 9;
  ctx.beginPath();
  ctx.moveTo(14, -10); ctx.quadraticCurveTo(24, -26, 22, -32);
  ctx.stroke();
  ctx.fillStyle = PALETTE.turkeyHead;
  ellipse(ctx, 22, -34, 10, 9);
  // Beak + wattle.
  ctx.fillStyle = PALETTE.turkeyBeak;
  ctx.beginPath();
  ctx.moveTo(30, -36); ctx.lineTo(40, -32); ctx.lineTo(30, -29);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = PALETTE.wattle;
  ellipse(ctx, 26, -26, 3.5, 6);
  // Eye.
  ctx.fillStyle = '#1d1d1d';
  ellipse(ctx, 24, -36, 2.2, 2.2);
  ctx.restore();
  if (o.hidden) {
    // Only the head peeks out of the hay.
    ctx.save();
    ctx.fillStyle = PALETTE.hay;
    ellipse(ctx, x, y + 8, 34, 22);
    ctx.fillStyle = PALETTE.hayDark;
    ellipse(ctx, x, y + 14, 30, 12);
    ctx.restore();
    drawTurkey(ctx, x, y - 6, facing, 0, { ghost: false });
    ctx.save();
    ctx.fillStyle = PALETTE.hay;
    ellipse(ctx, x - 8, y + 10, 26, 14);
    ctx.restore();
  }
}

function drawPerson(ctx, x, y, opts) {
  // opts: shirt, pants, skin, hat ('farmer'|'none'|'chef'), knife (bool),
  // lunge (bool, knife raised), phase (walk swing), scale, label.
  const s = opts.scale || 1;
  const swing = Math.sin(opts.phase || 0) * 5 * s;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  // Legs.
  ctx.strokeStyle = opts.pants;
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-5, -2); ctx.lineTo(-5 + swing, 24);
  ctx.moveTo(5, -2); ctx.lineTo(5 - swing, 24);
  ctx.stroke();
  // Body.
  ctx.fillStyle = opts.shirt;
  rr(ctx, -13, -30, 26, 30, 8);
  ctx.fill();
  // Arms.
  ctx.strokeStyle = opts.shirt;
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(-12, -24); ctx.lineTo(-18 + swing, -6);
  ctx.moveTo(12, -24); ctx.lineTo(18 - swing, -6);
  ctx.stroke();
  // Head.
  ctx.fillStyle = opts.skin;
  ellipse(ctx, 0, -40, 10, 11);
  // Hat.
  if (opts.hat === 'farmer') {
    ctx.fillStyle = PALETTE.farmerHat;
    ellipse(ctx, 0, -48, 13, 4);
    rr(ctx, -8, -58, 16, 11, 4);
    ctx.fill();
  } else if (opts.hat === 'chef') {
    ctx.fillStyle = PALETTE.chefHat;
    ellipse(ctx, 0, -50, 12, 8);
    rr(ctx, -9, -62, 18, 12, 5);
    ctx.fill();
  }
  // Carving knife in the right hand.
  if (opts.knife) {
    const kx = 18 - swing;
    const ky = opts.lunge ? -34 : -6;
    ctx.save();
    ctx.translate(kx, ky);
    ctx.rotate(opts.lunge ? -0.9 : 0.5);
    ctx.fillStyle = PALETTE.knifeHandle;
    rr(ctx, -3, 0, 6, 12, 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.knifeBlade;
    ctx.beginPath();
    ctx.moveTo(-4, 0); ctx.lineTo(4, 0); ctx.lineTo(2, -30); ctx.lineTo(-2, -30);
    ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  ctx.restore();
  if (opts.label) {
    text(ctx, opts.label, x, y - 78 * s, 13, PALETTE.text, 'center', 700);
  }
}

function drawKnifeProjectile(ctx, k) {
  ctx.save();
  ctx.translate(k.x, k.y);
  ctx.rotate(k.spin);
  ctx.fillStyle = PALETTE.knifeBlade;
  ctx.beginPath();
  ctx.moveTo(-16, -3); ctx.lineTo(8, -3); ctx.lineTo(16, 0); ctx.lineTo(8, 3); ctx.lineTo(-16, 3);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = PALETTE.knifeHandle;
  rr(ctx, -24, -4, 9, 8, 2);
  ctx.fill();
  ctx.restore();
}

/* ---------------- terrain ---------------- */

function drawOven(ctx, o, time) {
  const glow = 0.5 + Math.sin(time * 3 + o.x) * 0.2;
  ctx.save();
  // Heat glow on the floor.
  ctx.fillStyle = `rgba(255, 123, 36, ${0.18 + glow * 0.14})`;
  ellipse(ctx, o.x, o.y + o.h / 2 + 8, OVEN.radius + 30, 22);
  // Body.
  ctx.fillStyle = PALETTE.ovenBody;
  rr(ctx, o.x - o.w / 2, o.y - o.h / 2, o.w, o.h, 10);
  ctx.fill();
  ctx.fillStyle = '#2a2a32';
  rr(ctx, o.x - o.w / 2 + 8, o.y - o.h / 2 + 8, o.w - 16, 26, 6);
  ctx.fill();
  // Fire door.
  const flick = Math.sin(time * 9 + o.x) * 3;
  ctx.fillStyle = PALETTE.ovenFire;
  rr(ctx, o.x - 34, o.y + 6, 68, 52, 8);
  ctx.fill();
  ctx.fillStyle = '#ffd23c';
  rr(ctx, o.x - 24, o.y + 14 + flick * 0.3, 48, 34, 6);
  ctx.fill();
  // Chimney + dials.
  ctx.fillStyle = '#55555f';
  rr(ctx, o.x - 14, o.y - o.h / 2 - 22, 28, 24, 4);
  ctx.fill();
  ctx.fillStyle = '#ffd23c';
  ellipse(ctx, o.x - 24, o.y - o.h / 2 + 21, 4, 4);
  ellipse(ctx, o.x - 8, o.y - o.h / 2 + 21, 4, 4);
  text(ctx, 'OVEN', o.x, o.y - o.h / 2 - 30, 13, PALETTE.danger, 'center', 800);
  ctx.restore();
}

function drawHaystack(ctx, h) {
  ctx.fillStyle = PALETTE.hayDark;
  ellipse(ctx, h.x, h.y + 26, h.r, 16);
  ctx.fillStyle = PALETTE.hay;
  ctx.beginPath();
  ctx.ellipse(h.x, h.y, h.r, h.r * 0.72, 0, Math.PI, TAU);
  ctx.fill();
  ctx.strokeStyle = PALETTE.hayDark;
  ctx.lineWidth = 2;
  for (let i = -2; i <= 2; i += 1) {
    ctx.beginPath();
    ctx.moveTo(h.x + i * 12, h.y - h.r * 0.6);
    ctx.lineTo(h.x + i * 16, h.y + 8);
    ctx.stroke();
  }
}

function drawCornRow(ctx, c) {
  ctx.fillStyle = 'rgba(93, 122, 38, 0.5)';
  rr(ctx, c.x - c.w / 2, c.y - c.h / 2, c.w, c.h, 12);
  ctx.fill();
  for (let i = 0; i < 6; i += 1) {
    const sx = c.x - c.w / 2 + 10 + i * ((c.w - 20) / 5);
    const sy = c.y - c.h / 2 + 12 + (i % 2) * 18;
    ctx.strokeStyle = PALETTE.cornStalk;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(sx, sy + 44); ctx.lineTo(sx, sy);
    ctx.stroke();
    ctx.fillStyle = PALETTE.cornCob;
    ellipse(ctx, sx + 5, sy + 14, 6, 10);
    ctx.fillStyle = PALETTE.cornLeaf;
    ellipse(ctx, sx - 6, sy + 8, 9, 4);
  }
}

function drawAppleTree(ctx, x, y) {
  ctx.fillStyle = '#5a3a22';
  rr(ctx, x - 6, y - 10, 12, 66, 4);
  ctx.fill();
  ctx.fillStyle = PALETTE.appleTree;
  ellipse(ctx, x, y - 34, 44, 34);
  ellipse(ctx, x - 26, y - 16, 26, 20);
  ellipse(ctx, x + 26, y - 16, 26, 20);
  ctx.fillStyle = PALETTE.apple;
  for (const [ax, ay] of [[-18, -40], [8, -52], [26, -28], [-4, -22], [16, -38]]) {
    ellipse(ctx, x + ax, y + ay, 6, 6);
  }
}

function drawBarn(ctx, x, y) {
  ctx.fillStyle = PALETTE.barnDark;
  rr(ctx, x - 110, y - 150, 220, 150, 6);
  ctx.fill();
  ctx.fillStyle = PALETTE.barnRed;
  rr(ctx, x - 104, y - 144, 208, 138, 4);
  ctx.fill();
  ctx.fillStyle = PALETTE.barnRoof;
  ctx.beginPath();
  ctx.moveTo(x - 122, y - 148); ctx.lineTo(x, y - 210); ctx.lineTo(x + 122, y - 148);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = PALETTE.barnDark;
  ctx.lineWidth = 3;
  for (let i = -2; i <= 2; i += 1) {
    ctx.beginPath();
    ctx.moveTo(x + i * 42, y - 144); ctx.lineTo(x + i * 42, y - 6);
    ctx.stroke();
  }
  ctx.fillStyle = '#3a2418';
  rr(ctx, x - 34, y - 78, 68, 78, 4);
  ctx.fill();
  ctx.strokeStyle = '#e8d9b0';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(x - 34, y - 78); ctx.lineTo(x + 34, y); ctx.moveTo(x + 34, y - 78); ctx.lineTo(x - 34, y);
  ctx.stroke();
}

function drawFence(ctx, f) {
  // A fence runs vertically across the route at f.x, blocking the turkey
  // everywhere except the gap around f.gapY (follow the green arrow).
  const top = FIELD.top + 10;
  const bottom = FIELD.groundY - 10;
  const gapTop = f.gapY - f.gapH / 2;
  const gapBottom = f.gapY + f.gapH / 2;
  ctx.strokeStyle = PALETTE.fence;
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  // Two rails: above the gap and below it.
  for (const [y0, y1] of [[top, gapTop], [gapBottom, bottom]]) {
    ctx.beginPath();
    ctx.moveTo(f.x - 6, y0); ctx.lineTo(f.x - 6, y1);
    ctx.moveTo(f.x + 6, y0); ctx.lineTo(f.x + 6, y1);
    ctx.stroke();
  }
  // Posts.
  ctx.fillStyle = PALETTE.fenceLight;
  for (const py of [top + 30, (top + gapTop) / 2, (gapBottom + bottom) / 2, bottom - 30]) {
    if (py > gapTop - 10 && py < gapBottom + 10) continue;
    rr(ctx, f.x - 6, py - 26, 12, 52, 3);
    ctx.fill();
  }
  // Gap marker: broken rails + a hint arrow.
  ctx.fillStyle = PALETTE.good;
  ctx.beginPath();
  ctx.moveTo(f.x - 14, f.gapY - 16); ctx.lineTo(f.x + 14, f.gapY); ctx.lineTo(f.x - 14, f.gapY + 16);
  ctx.closePath(); ctx.fill();
}

function drawPickup(ctx, pk, time) {
  const bob = Math.sin(time * 3 + pk.x) * 3;
  ctx.save();
  ctx.translate(pk.x, pk.y + bob);
  if (pk.kind === 'corn') {
    ctx.fillStyle = PALETTE.cornCob;
    ellipse(ctx, 0, 0, 8, 13);
    ctx.fillStyle = '#7fa33a';
    ellipse(ctx, -6, -8, 8, 4);
    ellipse(ctx, 6, -8, 8, 4);
  } else if (pk.kind === 'apple') {
    ctx.fillStyle = PALETTE.apple;
    ellipse(ctx, 0, 0, 11, 10);
    ctx.fillStyle = '#7fa33a';
    ellipse(ctx, 4, -10, 7, 3);
  } else if (pk.kind === 'feather') {
    ctx.fillStyle = '#ffd23c';
    ctx.beginPath();
    ctx.ellipse(0, 0, 6, 16, 0.5, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = '#b8860b';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-4, 12); ctx.lineTo(4, -12); ctx.stroke();
  } else if (pk.kind === 'disguise') {
    ctx.fillStyle = PALETTE.farmerHat;
    ellipse(ctx, 0, 0, 16, 5);
    rr(ctx, -9, -12, 18, 12, 4);
    ctx.fill();
  } else if (pk.kind === 'decoy') {
    drawTurkey(ctx, 0, 0, 1, 0, { ghost: false });
    ctx.fillStyle = 'rgba(232, 193, 90, 0.9)';
    ellipse(ctx, 0, 6, 20, 8);
  }
  ctx.restore();
}

/* ---------------- screens ---------------- */

function drawPanel(ctx, x, y, w, h) {
  ctx.fillStyle = PALETTE.panel;
  rr(ctx, x, y, w, h, 14);
  ctx.fill();
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 2;
  ctx.stroke();
}

function button(ctx, b, label, sub) {
  ctx.fillStyle = b.hot ? '#e8a33c' : '#7a4a26';
  rr(ctx, b.x, b.y, b.w, b.h, 10);
  ctx.fill();
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 2;
  ctx.stroke();
  text(ctx, label, b.x + b.w / 2, b.y + b.h / 2 - (sub ? 8 : 0), 20, '#fff6e6', 'center', 800);
  if (sub) text(ctx, sub, b.x + b.w / 2, b.y + b.h / 2 + 14, 13, '#ffe9b0', 'center', 600);
}

/** Buttons for the current screen, in field coordinates. */
export function screenButtons(state) {
  if (state.screen === SCREEN_TITLE) {
    return [
      { id: 'start', x: 490, y: 500, w: 300, h: 64, label: '▶  START THE ESCAPE' },
      { id: 'howto', x: 490, y: 580, w: 300, h: 48, label: 'HOW TO PLAY' },
    ];
  }
  if (state.screen === SCREEN_UPGRADE) {
    return state.upgradeChoices.map((u, i) => ({
      id: `upgrade:${u.id}`, x: 240 + i * 280, y: 330, w: 260, h: 170,
      label: u.name, sub: u.blurb,
    }));
  }
  if (state.screen === SCREEN_END) {
    const out = [
      { id: 'again', x: 440, y: 540, w: 200, h: 56, label: '↻  PLAY AGAIN' },
      { id: 'endless', x: 660, y: 540, w: 200, h: 56, label: '∞  ENDLESS MODE' },
    ];
    if (state.outcome === 'escaped') out.push({ id: 'title', x: 550, y: 610, w: 180, h: 40, label: 'TITLE SCREEN' });
    return out;
  }
  return [];
}

function drawTitle(ctx, state) {
  const z = ZONES[0];
  ctx.fillStyle = z.sky;
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  // Sun + clouds.
  ctx.fillStyle = PALETTE.sun;
  ellipse(ctx, 1080, 110, 56, 56);
  ctx.fillStyle = PALETTE.cloud;
  ellipse(ctx, 260, 120, 90, 22);
  ellipse(ctx, 620, 80, 110, 24);
  // Farm strip at the bottom.
  ctx.fillStyle = z.ground;
  ctx.fillRect(0, FIELD.groundY - 90, FIELD.width, 90);
  ctx.fillStyle = z.grass;
  ctx.fillRect(0, FIELD.groundY - 90, FIELD.width, 14);
  drawBarn(ctx, 180, FIELD.groundY - 90);
  drawAppleTree(ctx, 1120, FIELD.groundY - 90);
  drawHaystack(ctx, { x: 950, y: FIELD.groundY - 130, r: 56 });
  drawTurkey(ctx, 640, FIELD.groundY - 150, 1, state.time * 6, {});
  drawPerson(ctx, 830, FIELD.groundY - 130, {
    shirt: PALETTE.farmerShirt, pants: PALETTE.farmerOveralls, skin: PALETTE.farmerSkin,
    hat: 'farmer', knife: true, lunge: false, phase: state.time * 4, scale: 1.1, label: 'Farmer Bram',
  });
  // Title block.
  drawPanel(ctx, 240, 60, 800, 250);
  text(ctx, 'THE GREAT', 640, 108, 30, PALETTE.muted, 'center', 800);
  text(ctx, 'GOBBLE ESCAPE', 640, 158, 58, '#ffd23c', 'center', 900);
  text(ctx, 'A turkey, a farmer, a carving knife — and three days to Thanksgiving.', 640, 208, 17, PALETTE.text, 'center', 600);
  text(ctx, '5 Farm Zones  •  3 Days to Thanksgiving  •  6 Named Characters', 640, 240, 16, PALETTE.muted, 'center', 700);
  text(ctx, '8 Disguises & Power-Ups  •  20 Feats  •  1 Very Hungry Chef', 640, 268, 16, PALETTE.muted, 'center', 700);
  // Cast line.
  text(ctx, 'Starring Gobble the turkey, Farmer Bram, Mabel, Gus, Chef Henri & Daisy the Duck', 640, 330, 15, PALETTE.text, 'center', 600);
  text(ctx, 'WASD / arrows to run  •  SHIFT to sprint  •  H to hide in hay & corn  •  Q / click to drop a decoy', 640, 360, 15, PALETTE.text, 'center', 600);
  text(ctx, 'Dodge the ovens. Dodge the carving knife. Reach the forest gate before Thanksgiving.', 640, 388, 15, '#ffd23c', 'center', 700);
  if (state.best > 0) text(ctx, `Best score: ${state.best}`, 640, 424, 16, PALETTE.good, 'center', 700);
  for (const b of screenButtons(state)) button(ctx, b, b.label, b.sub);
  if (state.showHowTo) {
    drawPanel(ctx, 340, 150, 600, 380);
    text(ctx, 'HOW TO PLAY', 640, 190, 26, '#ffd23c', 'center', 800);
    const lines = [
      'You are Gobble, a turkey on the run from Thanksgiving dinner.',
      'Run right through 5 farm zones to reach the forest gate.',
      '',
      '• WASD / arrows — run. SHIFT — sprint (uses stamina).',
      '• H — hide in haystacks and corn rows. Bram loses your trail.',
      '• Q or click — drop a straw-turkey decoy. Chasers go for it.',
      '• G — gobble! A taunt that gives a little stamina back.',
      '• Eat corn (+10) and apples (+25). Golden feathers are worth 100.',
      '• Ovens build HEAT — get out before it hits 100 or you lose a life.',
      '• Bram lunges with his carving knife: watch for the raised knife,',
      '  then sidestep. Chef Henri throws knives on Thanksgiving Day.',
      '• Finish a day, pick 1 of 3 upgrades, and run the next day faster.',
      '• 3 lives. Lose them all and you are dinner. Escape on Day 4 and',
      '  you are free — then try Endless mode.',
    ];
    lines.forEach((l, i) => text(ctx, l, 640, 224 + i * 22, 15, PALETTE.text, 'center', 500));
    button(ctx, { id: 'close-howto', x: 540, y: 470, w: 200, h: 44, label: 'GOT IT' }, 'GOT IT');
  }
}

function drawUpgrade(ctx, state) {
  drawWorld(ctx, state);
  ctx.fillStyle = 'rgba(20, 12, 4, 0.72)';
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  drawPanel(ctx, 200, 90, 880, 460);
  text(ctx, `${DAYS[state.dayIndex].name} — ESCAPED!`, 640, 140, 30, '#ffd23c', 'center', 800);
  text(ctx, `Score ${state.score}  •  Distance ${distanceMetres(state)} m  •  Lives ${state.lives}  •  Feats ${state.feats.size}/20`, 640, 180, 17, PALETTE.text, 'center', 600);
  text(ctx, 'Tomorrow Bram is faster. Pick one upgrade — click a card or press 1, 2, 3.', 640, 220, 16, PALETTE.muted, 'center', 600);
  text(ctx, `Next: ${DAYS[Math.min(state.dayIndex + 1, DAYS.length - 1)].name}`, 640, 250, 16, PALETTE.text, 'center', 700);
  for (const b of screenButtons(state)) button(ctx, b, b.label, b.sub);
  text(ctx, 'Daisy the Duck says: hide in the cornfield when Bram is close. He never looks there twice.', 640, 520, 14, PALETTE.muted, 'center', 500);
}

function drawEnd(ctx, state) {
  drawWorld(ctx, state);
  ctx.fillStyle = 'rgba(20, 12, 4, 0.78)';
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  const escaped = state.outcome === 'escaped';
  drawPanel(ctx, 220, 70, 840, 460);
  text(ctx, escaped ? '🦃  ESCAPED!' : '🍗  CAUGHT!', 640, 130, 44, escaped ? PALETTE.good : PALETTE.danger, 'center', 900);
  text(ctx, state.endReason, 640, 178, 17, PALETTE.text, 'center', 600);
  text(ctx, `FINAL SCORE  ${state.score}`, 640, 226, 26, '#ffd23c', 'center', 800);
  text(ctx, `Distance ${distanceMetres(state)} m   •   Days survived ${escaped ? 4 : state.dayIndex}   •   Corn ${state.stats.corn}   •   Feats ${state.feats.size}/20`, 640, 262, 16, PALETTE.text, 'center', 600);
  const featNames = [...state.feats].slice(0, 10).map((id) => {
    const f = FEATS.find((x) => x.id === id);
    return f ? f.name : id;
  });
  text(ctx, featNames.length > 0 ? `Feats: ${featNames.join('  •  ')}` : 'No feats yet — Gobble believes in you.', 640, 296, 14, PALETTE.muted, 'center', 500);
  if (state.score > state.best) text(ctx, '★ NEW BEST SCORE! ★', 640, 330, 20, PALETTE.good, 'center', 800);
  else text(ctx, `Best score: ${state.best}`, 640, 330, 16, PALETTE.muted, 'center', 600);
  text(ctx, escaped
    ? 'Gobble is free. The forest is full of corn, and nobody here owns a carving knife.'
    : 'Farmer Bram is already sharpening the knife for next Thanksgiving. Run again.', 640, 370, 15, PALETTE.text, 'center', 600);
  text(ctx, 'Press R or click Play Again to run again. Endless mode keeps the chase going forever.', 640, 400, 14, PALETTE.muted, 'center', 500);
  for (const b of screenButtons(state)) button(ctx, b, b.label, b.sub);
}

/* ---------------- world + HUD ---------------- */

function drawWorld(ctx, state) {
  const p = state.player;
  const cam = state.cameraX;
  const zone = ZONES[zoneAt(state)];
  const shakeX = state.shake > 0 ? (Math.random() - 0.5) * 8 * state.shake : 0;
  const shakeY = state.shake > 0 ? (Math.random() - 0.5) * 6 * state.shake : 0;

  // Sky.
  const sky = ctx.createLinearGradient(0, 0, 0, FIELD.height);
  sky.addColorStop(0, PALETTE.skyTop);
  sky.addColorStop(0.55, PALETTE.skyMid);
  sky.addColorStop(1, PALETTE.skyLow);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  // Sun + clouds (parallax).
  ctx.fillStyle = PALETTE.sun;
  ellipse(ctx, 1120 - cam * 0.02, 96, 46, 46);
  ctx.fillStyle = PALETTE.cloud;
  for (const [cx, cy, s] of [[200, 90, 1], [560, 60, 1.3], [900, 120, 0.8]]) {
    const x = ((cx - cam * 0.08) % 1400 + 1400) % 1400 - 60;
    ellipse(ctx, x, cy, 70 * s, 16 * s);
  }
  // Hills.
  ctx.fillStyle = PALETTE.hillFar;
  ctx.beginPath();
  ctx.moveTo(0, FIELD.groundY - 60);
  for (let x = 0; x <= FIELD.width; x += 80) {
    ctx.lineTo(x, FIELD.groundY - 60 - Math.sin((x + cam * 0.3) * 0.006) * 34);
  }
  ctx.lineTo(FIELD.width, FIELD.groundY);
  ctx.lineTo(0, FIELD.groundY);
  ctx.closePath(); ctx.fill();

  ctx.save();
  ctx.translate(-cam + shakeX, shakeY);

  // Ground.
  ctx.fillStyle = zone.ground;
  ctx.fillRect(cam - 20, FIELD.groundY - 72, FIELD.width + 40, 72);
  ctx.fillStyle = zone.grass;
  ctx.fillRect(cam - 20, FIELD.groundY - 72, FIELD.width + 40, 12);
  // Dirt path.
  ctx.fillStyle = 'rgba(0,0,0,0.12)';
  ctx.fillRect(cam - 20, FIELD.groundY - 30, FIELD.width + 40, 10);
  // Zone label on the ground every zone boundary.
  ctx.fillStyle = 'rgba(255,246,230,0.85)';
  ctx.font = `700 15px ${FONT}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  for (let z = 0; z < ZONES.length; z += 1) {
    const zx = z * state.route.zoneLen + 30;
    if (zx > cam - 100 && zx < cam + FIELD.width + 100) {
      ctx.fillText(`— ${ZONES[z].name.toUpperCase()} —`, zx, FIELD.groundY - 48);
    }
  }

  // Zone dressing.
  const x0 = cam - 100;
  const x1 = cam + FIELD.width + 100;
  // Orchard trees stand in zone 3 (the Apple Orchard).
  for (let x = Math.max(x0, state.route.zoneLen * 2 + 60); x < Math.min(x1, state.route.zoneLen * 3); x += 260) {
    drawAppleTree(ctx, x, FIELD.groundY - 72);
  }
  if (zoneAt(state) === 3) drawBarn(ctx, state.route.zoneLen * 3 + 420, FIELD.groundY - 72);
  // Kitchen: checkered floor + house wall at the far end.
  if (zoneAt(state) === 4) {
    ctx.fillStyle = PALETTE.kitchenWall;
    ctx.fillRect(state.route.zoneLen * 4, FIELD.top, state.route.zoneLen, FIELD.groundY - FIELD.top - 72);
    ctx.fillStyle = PALETTE.kitchenTile;
    for (let ty = FIELD.top + 10; ty < FIELD.groundY - 80; ty += 44) {
      for (let tx = state.route.zoneLen * 4; tx < state.route.length; tx += 44) {
        if (((tx / 44) | 0) % 2 === ((ty / 44) | 0) % 2) ctx.fillRect(tx, ty, 42, 42);
      }
    }
  }

  // Corn rows, haystacks, fences, ovens.
  for (const c of state.route.cornRows) {
    if (c.x > x0 && c.x < x1) drawCornRow(ctx, c);
  }
  for (const h of state.route.haystacks) {
    if (h.x > x0 && h.x < x1) drawHaystack(ctx, h);
  }
  for (const f of state.route.fences) {
    if (f.x > x0 && f.x < x1) drawFence(ctx, f);
  }
  for (const o of state.route.ovens) {
    if (o.x > x0 && o.x < x1) drawOven(ctx, o, state.time);
  }

  // Forest gate at the route's end.
  const gx = state.route.length - 30;
  ctx.fillStyle = '#2d4a22';
  rr(ctx, gx - 14, FIELD.top + 60, 28, FIELD.groundY - FIELD.top - 132, 6);
  ctx.fill();
  ctx.fillStyle = PALETTE.good;
  text(ctx, 'FOREST GATE — FREEDOM', gx - 300, FIELD.top + 90, 14, '#2d4a22', 'left', 800);

  // Pickups.
  for (const pk of state.route.pickups) {
    if (!pk.taken && pk.x > x0 && pk.x < x1) drawPickup(ctx, pk, state.time);
  }

  // Decoys (straw turkeys).
  for (const d of state.decoys) {
    drawTurkey(ctx, d.x, d.y, 1, 0, { ghost: true });
    ctx.fillStyle = 'rgba(232,193,90,0.95)';
    ellipse(ctx, d.x, d.y + 10, 24, 8);
    text(ctx, 'DECOY', d.x, d.y - 52, 12, '#5a3a22', 'center', 800);
  }

  // Enemies.
  const chasers = [state.farmer, ...state.hands, state.chef].filter(Boolean);
  for (const e of chasers) {
    if (e.x < x0 || e.x > x1) continue;
    const lunge = e.state === 'lunge' && e.lungeTimer > 0;
    if (e.kind === 'farmer') {
      if (lunge) {
        ctx.fillStyle = 'rgba(255,90,60,0.95)';
        text(ctx, '⚠ BRAM LUNGES — SIDESTEP!', e.x, e.y - 112, 15, '#ff5a3c', 'center', 800);
      }
      drawPerson(ctx, e.x, e.y, {
        shirt: PALETTE.farmerShirt, pants: PALETTE.farmerOveralls, skin: PALETTE.farmerSkin,
        hat: 'farmer', knife: true, lunge, phase: state.time * 8, scale: 1.15, label: 'Farmer Bram',
      });
    } else if (e.kind === 'hand') {
      drawPerson(ctx, e.x, e.y, {
        shirt: PALETTE.handShirt, pants: '#4a4a3a', skin: PALETTE.farmerSkin,
        hat: 'none', knife: false, phase: state.time * 7, scale: 1.0, label: e.name,
      });
    } else {
      drawPerson(ctx, e.x, e.y, {
        shirt: PALETTE.chefWhite, pants: '#3a3a3a', skin: PALETTE.farmerSkin,
        hat: 'chef', knife: true, lunge: false, phase: state.time * 9, scale: 1.15, label: 'Chef Henri',
      });
    }
    // Chase indicator.
    if (e.state === 'chase') {
      ctx.fillStyle = '#ff5a3c';
      ctx.beginPath();
      ctx.moveTo(e.x - 8, e.y - 66); ctx.lineTo(e.x + 8, e.y - 66); ctx.lineTo(e.x, e.y - 56);
      ctx.closePath(); ctx.fill();
    }
  }
  for (const k of state.knives) drawKnifeProjectile(ctx, k);

  // The turkey.
  const blink = p.invulnerable > 0 && Math.floor(state.time * 12) % 2 === 0;
  if (!blink) {
    if (p.hidden) {
      drawTurkey(ctx, p.x, p.y, p.facing, 0, { hidden: true });
    } else {
      drawTurkey(ctx, p.x, p.y, p.facing, p.stepPhase, {});
    }
  }
  // Sprint dust.
  if (Math.abs(p.vx) > 0 || true) {
    // (dust is drawn from step phase while moving; kept subtle)
  }

  ctx.restore();
}

function drawHUD(ctx, state) {
  const p = state.player;
  ctx.fillStyle = 'rgba(43, 24, 10, 0.92)';
  ctx.fillRect(0, 0, FIELD.width, 88);
  ctx.fillStyle = PALETTE.panelEdge;
  ctx.fillRect(0, 88, FIELD.width, 3);

  text(ctx, `SCORE  ${state.score}`, 20, 30, 24, '#ffd23c', 'left', 800);
  text(ctx, `DISTANCE  ${distanceMetres(state)} m`, 20, 62, 17, PALETTE.text, 'left', 700);
  // Lives as hearts.
  for (let i = 0; i < 5; i += 1) {
    ctx.fillStyle = i < state.lives ? '#ff5a6e' : 'rgba(255,255,255,0.18)';
    const hx = 330 + i * 30;
    ctx.beginPath();
    ctx.moveTo(hx, 36);
    ctx.bezierCurveTo(hx - 12, 24, hx - 22, 34, hx, 48);
    ctx.bezierCurveTo(hx + 22, 34, hx + 12, 24, hx, 36);
    ctx.fill();
  }
  text(ctx, `LIVES ${state.lives}`, 330, 66, 13, PALETTE.muted, 'left', 700);
  // Day + zone.
  const day = DAYS[Math.min(state.dayIndex, DAYS.length - 1)];
  text(ctx, day.name.toUpperCase(), 640, 28, 20, PALETTE.text, 'center', 800);
  text(ctx, `${zoneName(state)}  •  Feats ${state.feats.size}/20  •  Decoys ${state.mods.decoys}  •  Best ${state.best}`, 640, 60, 15, PALETTE.muted, 'center', 600);
  // Stamina bar.
  text(ctx, 'STAMINA', 1050, 26, 13, PALETTE.muted, 'left', 700);
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  rr(ctx, 1050, 36, 210, 12, 6); ctx.fill();
  ctx.fillStyle = p.stamina > 25 ? PALETTE.stamina : PALETTE.danger;
  rr(ctx, 1050, 36, 210 * (p.stamina / state.mods.staminaMax), 12, 6); ctx.fill();
  // Heat bar (only matters near ovens, but always visible in the kitchen).
  text(ctx, 'HEAT', 1050, 62, 13, PALETTE.muted, 'left', 700);
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  rr(ctx, 1050, 70, 210, 10, 5); ctx.fill();
  ctx.fillStyle = PALETTE.heat;
  rr(ctx, 1050, 70, 210 * (p.heat / 100), 10, 5); ctx.fill();
  // Route progress bar (bottom).
  const prog = Math.min(1, p.x / state.route.length);
  ctx.fillStyle = 'rgba(43, 24, 10, 0.85)';
  ctx.fillRect(0, FIELD.height - 26, FIELD.width, 26);
  const bw = FIELD.width - 220;
  const bx = 110;
  ctx.fillStyle = 'rgba(255,255,255,0.25)';
  rr(ctx, bx, FIELD.height - 18, bw, 10, 5); ctx.fill();
  // Zone segments.
  for (let z = 0; z < ZONES.length; z += 1) {
    const zx = bx + (z / ZONES.length) * bw;
    ctx.fillStyle = z % 2 === 0 ? 'rgba(232,163,60,0.55)' : 'rgba(232,163,60,0.25)';
    ctx.fillRect(zx, FIELD.height - 18, bw / ZONES.length - 2, 10);
  }
  ctx.fillStyle = '#ffd23c';
  ellipse(ctx, bx + prog * bw, FIELD.height - 13, 8, 8);
  // Farmer marker on the progress bar.
  if (state.farmer) {
    ctx.fillStyle = '#ff5a3c';
    const fx = bx + Math.min(1, state.farmer.x / state.route.length) * bw;
    ctx.beginPath();
    ctx.moveTo(fx, FIELD.height - 22); ctx.lineTo(fx + 6, FIELD.height - 12); ctx.lineTo(fx - 6, FIELD.height - 12);
    ctx.closePath(); ctx.fill();
  }
  text(ctx, 'COOP', 20, FIELD.height - 13, 13, PALETTE.muted, 'left', 700);
  text(ctx, 'FOREST GATE 🌲', FIELD.width - 20, FIELD.height - 13, 13, PALETTE.good, 'right', 700);

  // Daisy warning.
  if (state.daisyWarn > 0) {
    drawPanel(ctx, 440, 110, 400, 44);
    text(ctx, '🦆 Daisy: “Quack! Bram is close — HIDE!”', 640, 132, 16, '#ffd23c', 'center', 700);
  }
  // Toast (feat / hint).
  if (state.toastTimer > 0 && state.toast) {
    drawPanel(ctx, 340, 164, 600, 40);
    text(ctx, state.toast, 640, 184, 15, PALETTE.text, 'center', 600);
  }
  // Pause hint.
  text(ctx, 'P pause  •  M mute  •  G gobble  •  Q decoy  •  H hide', 640, FIELD.height - 40, 12, 'rgba(255,246,230,0.55)', 'center', 500);
}

export function render(ctx, state) {
  ctx.clearRect(0, 0, FIELD.width, FIELD.height);
  if (state.screen === SCREEN_TITLE) {
    drawTitle(ctx, state);
    return;
  }
  if (state.screen === SCREEN_UPGRADE) {
    drawUpgrade(ctx, state);
    return;
  }
  if (state.screen === SCREEN_END) {
    drawEnd(ctx, state);
    return;
  }
  drawWorld(ctx, state);
  drawHUD(ctx, state);
}

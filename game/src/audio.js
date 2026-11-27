// Procedural WebAudio sound: no audio files, everything is synthesised.
// A banjo-ish pluck loop, a gobble, footsteps, oven hum, a catch sting and
// a win fanfare. Silent until the first user gesture (AudioContext rules).

const BANJO_NOTES = [392, 494, 587, 659, 784, 587, 494, 392]; // G B D E G D B G
const BANJO_BEAT = 0.22;

export function createAudio() {
  return {
    ctx: null,
    master: null,
    musicGain: null,
    muted: false,
    musicTimer: null,
    noteIndex: 0,
    ovenNodes: null,
    started: false,
  };
}

function ensure(audio) {
  if (audio.ctx) return true;
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    audio.ctx = new Ctx();
    audio.master = audio.ctx.createGain();
    audio.master.gain.value = audio.muted ? 0 : 0.5;
    audio.master.connect(audio.ctx.destination);
    audio.musicGain = audio.ctx.createGain();
    audio.musicGain.gain.value = 0.16;
    audio.musicGain.connect(audio.master);
    return true;
  } catch {
    return false;
  }
}

export function resumeAudio(audio) {
  if (!ensure(audio)) return;
  if (audio.ctx.state === 'suspended') audio.ctx.resume().catch(() => {});
  if (!audio.started) {
    audio.started = true;
    startMusic(audio);
  }
}

export function setMuted(audio, muted) {
  audio.muted = muted;
  if (audio.master) audio.master.gain.value = muted ? 0 : 0.5;
}

function pluck(audio, freq, when, dur, vol) {
  const t = when;
  const osc = audio.ctx.createOscillator();
  const gain = audio.ctx.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(freq, t);
  gain.gain.setValueAtTime(vol, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
  osc.connect(gain);
  gain.connect(audio.musicGain);
  osc.start(t);
  osc.stop(t + dur + 0.05);
}

function startMusic(audio) {
  const tick = () => {
    if (!audio.ctx) return;
    const now = audio.ctx.currentTime + 0.05;
    const note = BANJO_NOTES[audio.noteIndex % BANJO_NOTES.length];
    pluck(audio, note, now, 0.5, 0.5);
    if (audio.noteIndex % 2 === 0) pluck(audio, note / 2, now, 0.6, 0.25);
    audio.noteIndex += 1;
    audio.musicTimer = window.setTimeout(tick, BANJO_BEAT * 1000);
  };
  tick();
}

function blip(audio, freq, dur, type, vol, slideTo) {
  if (!audio.ctx || audio.muted) return;
  const t = audio.ctx.currentTime;
  const osc = audio.ctx.createOscillator();
  const gain = audio.ctx.createGain();
  osc.type = type || 'sine';
  osc.frequency.setValueAtTime(freq, t);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  gain.gain.setValueAtTime(vol || 0.3, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
  osc.connect(gain);
  gain.connect(audio.master);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

/** The turkey's gobble: three fast descending chirps. */
export function sfxGobble(audio) {
  if (!audio.ctx || audio.muted) return;
  [0, 0.09, 0.18].forEach((d, i) => {
    window.setTimeout(() => blip(audio, 700 - i * 120, 0.12, 'sawtooth', 0.12, 320), d * 1000);
  });
}

export function sfxPeck(audio) {
  blip(audio, 880, 0.07, 'triangle', 0.22, 440);
}

export function sfxStep(audio) {
  blip(audio, 140 + Math.random() * 40, 0.05, 'sine', 0.07, 90);
}

export function sfxHide(audio) {
  blip(audio, 300, 0.25, 'sine', 0.15, 180);
}

export function sfxDecoy(audio) {
  blip(audio, 520, 0.15, 'triangle', 0.2, 780);
}

export function sfxLunge(audio) {
  blip(audio, 220, 0.3, 'sawtooth', 0.2, 90);
}

export function sfxHurt(audio) {
  blip(audio, 330, 0.35, 'sawtooth', 0.3, 110);
  window.setTimeout(() => blip(audio, 220, 0.3, 'sawtooth', 0.25, 80), 120);
}

export function sfxWin(audio) {
  if (!audio.ctx || audio.muted) return;
  [523, 659, 784, 1047].forEach((f, i) => {
    window.setTimeout(() => blip(audio, f, 0.4, 'triangle', 0.25), i * 140);
  });
}

export function sfxCaught(audio) {
  if (!audio.ctx || audio.muted) return;
  [392, 330, 262, 196].forEach((f, i) => {
    window.setTimeout(() => blip(audio, f, 0.35, 'sawtooth', 0.18), i * 160);
  });
}

/** Oven hum while the player stands near an oven; call with a level 0..1. */
export function setOvenHum(audio, level) {
  if (!audio.ctx) return;
  if (level <= 0.02) {
    if (audio.ovenNodes) {
      try { audio.ovenNodes.gain.gain.value = 0; } catch { /* already stopped */ }
    }
    return;
  }
  if (!audio.ovenNodes) {
    const osc = audio.ctx.createOscillator();
    const gain = audio.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.value = 55;
    gain.gain.value = 0;
    const filter = audio.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 220;
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(audio.master);
    osc.start();
    audio.ovenNodes = { osc, gain };
  }
  audio.ovenNodes.gain.gain.setTargetAtTime(level * 0.12, audio.ctx.currentTime, 0.1);
}

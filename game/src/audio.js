// audio.js — tiny WebAudio synth: engine hum, countdown beeps, pickups,
// boosts, spins and a finish jingle. No audio files, everything is generated.

let ctx = null;
let engineOsc = null;
let engineGain = null;
let muted = false;

export function initAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  engineOsc = ctx.createOscillator();
  engineOsc.type = 'sawtooth';
  engineGain = ctx.createGain();
  engineGain.gain.value = 0;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 720;
  engineOsc.connect(filter).connect(engineGain).connect(ctx.destination);
  engineOsc.start();
}

export function setMuted(m) {
  muted = m;
  if (engineGain) engineGain.gain.value = 0;
}
export function isMuted() { return muted; }

// Engine pitch follows the player's speed and boost state.
export function engineSound(speedFrac, boosting, racing) {
  if (!ctx || muted) return;
  const t = ctx.currentTime;
  const freq = 62 + speedFrac * 165 + (boosting ? 46 : 0);
  engineOsc.frequency.setTargetAtTime(freq, t, 0.06);
  engineGain.gain.setTargetAtTime(racing ? 0.028 + speedFrac * 0.03 : 0, t, 0.09);
}

function tone(freq, dur, type = 'sine', vol = 0.14, slideTo = null, delay = 0) {
  if (!ctx || muted) return;
  const t = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t + dur);
  gain.gain.setValueAtTime(vol, t);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(gain).connect(ctx.destination);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

export const sfx = {
  countBeep(final) { tone(final ? 880 : 440, final ? 0.42 : 0.18, 'square', 0.10); },
  pickup() { tone(660, 0.1, 'triangle', 0.16); tone(990, 0.16, 'triangle', 0.16, null, 0.07); },
  turbo() { tone(240, 0.55, 'sawtooth', 0.10, 980); },
  bubble() { tone(520, 0.3, 'sine', 0.14, 840); },
  oil() { tone(300, 0.25, 'sine', 0.12, 140); },
  spark() { tone(1240, 0.3, 'square', 0.07, 620); },
  spin() { tone(720, 0.6, 'triangle', 0.16, 160); },
  blocked() { tone(392, 0.18, 'triangle', 0.16); tone(587, 0.24, 'triangle', 0.16, null, 0.09); },
  pad() { tone(440, 0.4, 'sawtooth', 0.09, 1180); },
  lap() { tone(784, 0.14, 'triangle', 0.15); tone(1046, 0.22, 'triangle', 0.15, null, 0.11); },
  bump() { tone(120, 0.12, 'square', 0.10, 70); },
  finish() { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.34, 'triangle', 0.17, null, i * 0.14)); },
};

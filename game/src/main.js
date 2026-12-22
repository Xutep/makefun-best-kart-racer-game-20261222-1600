// main.js — Neon Harbor Kart GP shell: game state, keyboard/mouse input,
// the fixed-step race loop, kart collisions, boost pads, particles, race
// phases (title, countdown, race, finish) and staged screenshot scenes.

import { makeItemBoxes, makeBoostPads, makeScenery, trackPoint, TOTAL_LAPS } from './track.js';
import { makeKart, stepKart, aiInput, rankKarts, speedOf } from './karts.js';
import { makeItemState, useItem, stepItems, ITEMS } from './items.js';
import { render } from './render.js';
import { initAudio, engineSound, sfx, setMuted, isMuted } from './audio.js';

const canvas = document.getElementById('game');
const g = canvas.getContext('2d');
const statusEl = document.getElementById('status');

let W = 1280, H = 800;
function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  W = window.innerWidth;
  H = window.innerHeight;
  canvas.width = Math.round(W * dpr);
  canvas.height = Math.round(H * dpr);
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener('resize', resize);
resize();

const keys = new Set();
const game = {
  phase: 'title', // title | countdown | race | paused | finish
  karts: [], boxes: [], pads: [], scenery: makeScenery(),
  items: makeItemState(), particles: [], standings: [],
  now: 0, raceTime: 0, countdown: 0, lastCountBeep: 9,
  message: '', messageUntil: 0, messageColor: '#ffd23f',
  mouse: { x: -1, y: -1 }, startButton: null, finishAt: 0,
};

function resetRace() {
  game.karts = Array.from({ length: 8 }, (_, i) => makeKart(i));
  // Grid order shuffled a little each race; the player starts 4th.
  const order = [2, 5, 0, 1, 6, 3, 7, 4];
  game.karts.forEach((k, i) => { k.place = order[i] + 1; });
  game.boxes = makeItemBoxes();
  game.pads = makeBoostPads();
  game.items = makeItemState();
  game.particles = [];
  game.raceTime = 0;
  game.message = '';
  game.standings = rankKarts(game.karts);
}

function say(text, color = '#ffd23f', seconds = 2.2) {
  game.message = text;
  game.messageColor = color;
  game.messageUntil = game.now + seconds;
  statusEl.textContent = text;
}

function startCountdown() {
  resetRace();
  game.phase = 'countdown';
  game.countdown = 3.6;
  game.lastCountBeep = 9;
  initAudio();
}

function playerInput() {
  const up = keys.has('arrowup') || keys.has('w');
  const down = keys.has('arrowdown') || keys.has('s');
  const left = keys.has('arrowleft') || keys.has('a');
  const right = keys.has('arrowright') || keys.has('d');
  return {
    throttle: up ? 1 : down ? -1 : 0,
    steer: (right ? 1 : 0) - (left ? 1 : 0),
    drift: keys.has('shift'),
  };
}

function spawnParticles(x, y, color, count, speed, life, r, alpha = 0.5) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const s = speed * (0.35 + Math.random() * 0.85);
    game.particles.push({
      x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s,
      life: life * (0.6 + Math.random() * 0.7), maxLife: life,
      r: r * (0.6 + Math.random() * 0.9), color, alpha,
    });
  }
  if (game.particles.length > 420) game.particles.splice(0, game.particles.length - 420);
}

function stepParticles(dt) {
  for (const p of game.particles) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= Math.exp(-2.2 * dt);
    p.vy *= Math.exp(-2.2 * dt);
    p.life -= dt;
  }
  game.particles = game.particles.filter((p) => p.life > 0);
}

// Kart-to-kart bumps: soft circle push-apart with a little speed exchange.
function collideKarts() {
  const ks = game.karts;
  for (let i = 0; i < ks.length; i++) {
    for (let j = i + 1; j < ks.length; j++) {
      const a = ks[i], b = ks[j];
      const dx = b.x - a.x, dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const min = 52;
      if (d > 0.01 && d < min) {
        const push = (min - d) / 2;
        const nx = dx / d, ny = dy / d;
        a.x -= nx * push; a.y -= ny * push;
        b.x += nx * push; b.y += ny * push;
        const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
        if (rel < 0) {
          a.vx += nx * rel * 0.55; a.vy += ny * rel * 0.55;
          b.vx -= nx * rel * 0.55; b.vy -= ny * rel * 0.55;
          if ((a.id === 0 || b.id === 0) && Math.abs(rel) > 90) sfx.bump();
          spawnParticles((a.x + b.x) / 2, (a.y + b.y) / 2, '#ffe9a8', 5, 130, 0.4, 5, 0.8);
        }
      }
    }
  }
}

function stepRace(dt) {
  game.raceTime += dt;
  const now = game.raceTime;
  game.now = now;
  const player = game.karts[0];
  const playerProgress = player.progress;

  for (const k of game.karts) {
    let input;
    if (k.id === 0) {
      input = game.phase === 'race' ? playerInput() : { throttle: 0, steer: 0, drift: false };
      if (k.finished) input = { throttle: 0.55, steer: aiInput(k, game.items.oils, now, 0).steer, drift: false };
    } else {
      const gap = playerProgress - k.progress; // >0: AI behind the player
      input = aiInput(k, game.items.oils, now, Math.max(-1, Math.min(1, gap * 2.2)));
      if (k.finished) input.throttle = 0.5;
      // AI spends its item a few seconds after picking it up.
      if (k.item) {
        k.itemTimer -= dt;
        if (k.itemTimer <= 0) {
          const fired = useItem(k, game.karts, game.items, now);
          if (fired === 'turbo') spawnParticles(k.x, k.y, '#ffb03a', 12, 160, 0.6, 7, 0.8);
          k.itemTimer = 2.5 + Math.random() * 3.5;
        }
      }
    }
    const wasLap = k.lap;
    const wasFinished = k.finished;
    stepKart(k, input, dt, now);
    if (k.id === 0 && k.lap !== wasLap && !k.finished) {
      if (k.lap === TOTAL_LAPS) { say('🏁 FINAL LAP!', '#ffd23f', 2.6); sfx.lap(); }
      else { say(`LAP ${k.lap}`, '#9fd8ff', 1.8); sfx.lap(); }
    }
    if (k.id === 0 && k.finished && !wasFinished) {
      game.phase = 'finish';
      game.finishAt = now;
      sfx.finish();
      spawnParticles(k.x, k.y - 30, '#ffd23f', 60, 320, 1.4, 6, 0.95);
      spawnParticles(k.x, k.y - 30, '#57c8ff', 45, 260, 1.3, 5, 0.95);
      spawnParticles(k.x, k.y - 30, '#ff7ab0', 45, 280, 1.35, 5, 0.95);
      statusEl.textContent = `Finished in place ${k.place}`;
    }
    // Drift smoke and boost sparks.
    if (k.drifting && speedOf(k) > 180) {
      spawnParticles(k.x - Math.cos(k.angle) * 22, k.y - Math.sin(k.angle) * 22,
        k.driftCharge > 0.55 ? '#ffb03a' : '#dfe9f2', 2, 60, 0.55, 9, 0.42);
    }
    if (now < k.boostUntil) {
      spawnParticles(k.x - Math.cos(k.angle) * 36, k.y - Math.sin(k.angle) * 36,
        '#ff9a3d', 1, 40, 0.35, 7, 0.7);
    }
  }

  collideKarts();

  // Boost pads.
  for (const pad of game.pads) {
    for (const k of game.karts) {
      if (Math.hypot(k.x - pad.x, k.y - pad.y) < 46 && now >= k.boostUntil - 0.4) {
        if (now < k.boostUntil) continue;
        k.boostUntil = now + 1.15;
        if (k.id === 0) sfx.pad();
        spawnParticles(pad.x, pad.y, '#ffb03a', 10, 170, 0.5, 6, 0.85);
      }
    }
  }

  const events = [];
  stepItems(game.items, game.karts, game.boxes, dt, now, events);
  for (const ev of events) {
    const [kind, idStr, item] = ev.split(':');
    const k = game.karts[Number(idStr)];
    if (kind === 'pickup') {
      spawnParticles(k.x, k.y - 16, ITEMS[item].color, 12, 150, 0.6, 6, 0.9);
      if (k.id === 0) { sfx.pickup(); say(`${ITEMS[item].icon} ${ITEMS[item].label}!  [SPACE]`, ITEMS[item].color, 1.6); }
    } else if (kind === 'spin') {
      spawnParticles(k.x, k.y - 14, '#ffffff', 16, 200, 0.7, 6, 0.9);
      if (k.id === 0) { sfx.spin(); say('💫 SPUN OUT!', '#ff7ab0', 1.8); }
      else if (game.karts[0].place > k.place) say(`${k.name} spun out!`, '#9fd8ff', 1.5);
    } else if (kind === 'blocked') {
      spawnParticles(k.x, k.y - 14, '#57c8ff', 14, 180, 0.6, 6, 0.9);
      if (k.id === 0) { sfx.blocked(); say('◎ BUBBLE SAVED YOU!', '#57c8ff', 1.8); }
    }
  }

  game.standings = rankKarts(game.karts);
  stepParticles(dt);
  engineSound(Math.min(1, speedOf(player) / 610), now < player.boostUntil, game.phase === 'race');
}

// ---- input ----------------------------------------------------------------

window.addEventListener('keydown', (e) => {
  const key = e.key.toLowerCase();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) e.preventDefault();
  if (e.repeat) return;
  keys.add(key === ' ' ? 'space' : key);
  initAudio();
  if (key === ' ' && game.phase === 'race') {
    const fired = useItem(game.karts[0], game.karts, game.items, game.raceTime);
    if (fired) {
      sfx[fired]();
      if (fired === 'turbo') spawnParticles(game.karts[0].x, game.karts[0].y, '#ffb03a', 16, 190, 0.6, 7, 0.9);
    }
  }
  if (key === 'enter' && (game.phase === 'title' || game.phase === 'finish')) startCountdown();
  if (key === 'r' && game.phase !== 'title') startCountdown();
  if (key === 'p') {
    if (game.phase === 'race') game.phase = 'paused';
    else if (game.phase === 'paused') game.phase = 'race';
  }
  if (key === 'm') setMuted(!isMuted());
});
window.addEventListener('keyup', (e) => {
  const key = e.key.toLowerCase();
  keys.delete(key === ' ' ? 'space' : key);
});
canvas.addEventListener('mousemove', (e) => { game.mouse.x = e.clientX; game.mouse.y = e.clientY; });
canvas.addEventListener('click', (e) => {
  initAudio();
  const b = game.startButton;
  if (b && (game.phase === 'title' || game.phase === 'finish') &&
      e.clientX > b.x && e.clientX < b.x + b.w && e.clientY > b.y && e.clientY < b.y + b.h) {
    startCountdown();
  }
});
// Touch: left/right halves steer, top half accelerates, tap item slot fires.
canvas.addEventListener('touchstart', (e) => {
  initAudio();
  if (game.phase === 'title' || game.phase === 'finish') { startCountdown(); return; }
  for (const t of e.changedTouches) {
    if (t.clientX > W - 200 && t.clientY > H - 160) {
      const fired = useItem(game.karts[0], game.karts, game.items, game.raceTime);
      if (fired) sfx[fired]();
    } else if (t.clientX < W / 2) keys.add('a');
    else keys.add('d');
    keys.add('w');
  }
  e.preventDefault();
}, { passive: false });
canvas.addEventListener('touchend', (e) => {
  keys.delete('a'); keys.delete('d'); keys.delete('w');
  e.preventDefault();
}, { passive: false });

// ---- staged screenshot scenes (?shot=grid|race|items|finish) ---------------
// Deterministic poses of the real game state, used for the entry screenshots
// and by anyone who wants to see each phase without racing to it.

function placeKart(k, frac, side, speed) {
  const p = trackPoint(frac, side);
  k.x = p.x; k.y = p.y; k.angle = p.angle; k.hint = p.idx;
  k.vx = Math.cos(p.angle) * speed;
  k.vy = Math.sin(p.angle) * speed;
  k.frac = ((frac % 1) + 1) % 1;
  k.progress = (k.lap - 1) + k.frac;
}

function stageShot(name) {
  resetRace();
  game.now = 42;
  game.raceTime = 42;
  if (name === 'grid') {
    game.phase = 'countdown';
    game.countdown = 2.2;
    game.raceTime = 0;
    game.now = 0;
    game.karts[0].item = null;
  } else if (name === 'race') {
    game.phase = 'race';
    game.raceTime = 37.2;
    game.now = 37.2;
    const spots = [
      [0.628, -18, 470], [0.641, 30, 430], [0.612, -38, 415], [0.598, 44, 445],
      [0.585, -46, 405], [0.572, 12, 395], [0.652, 8, 400], [0.558, -20, 380],
    ];
    game.karts.forEach((k, i) => {
      k.lap = 2; k.checkpoint = 2; k.lapStart = 19;
      placeKart(k, spots[i][0], spots[i][1], spots[i][2]);
      k.progress = 1 + spots[i][0];
    });
    const player = game.karts[0];
    player.boostUntil = game.now + 1.2;
    player.drifting = true;
    player.driftCharge = 0.9;
    player.item = 'spark';
    player.bestLap = 18.1;
    game.karts[1].item = 'bubble';
    game.karts[1].shieldUntil = game.now + 5;
    game.karts[3].item = 'oil';
    say('🏁 LAP 2 — P3, SPARK READY!', '#ffd23f', 99);
  } else if (name === 'items') {
    game.phase = 'race';
    game.raceTime = 49.5;
    game.now = 49.5;
    const spots = [
      [0.335, 0, 430], [0.352, -30, 410], [0.366, 26, 400], [0.322, 48, 420],
      [0.310, -48, 390], [0.298, 10, 380], [0.380, -8, 395], [0.286, -24, 370],
    ];
    game.karts.forEach((k, i) => {
      k.lap = 3; k.checkpoint = 1; k.lapStart = 37;
      placeKart(k, spots[i][0], spots[i][1], spots[i][2]);
      k.progress = 2 + spots[i][0];
    });
    const player = game.karts[0];
    player.item = 'turbo';
    player.bestLap = 17.9;
    game.karts[1].shieldUntil = game.now + 6;
    game.karts[2].spinUntil = game.now + 0.8;
    game.karts[2].angle += 1.9;
    const oilSpot = trackPoint(0.344, 18);
    game.items.oils.push({ x: oilSpot.x, y: oilSpot.y, owner: 3, born: game.now - 2, r: 30 });
    const sparkSpot = trackPoint(0.358, -22);
    game.items.sparks.push({
      x: sparkSpot.x, y: sparkSpot.y,
      vx: Math.cos(sparkSpot.angle) * 600, vy: Math.sin(sparkSpot.angle) * 600,
      targetId: 2, owner: 0, born: game.now - 0.4,
    });
    say('✦ FINAL LAP — ITEMS FLYING!', '#ff7ab0', 99);
  } else if (name === 'finish') {
    game.phase = 'finish';
    game.raceTime = 54.8;
    game.now = 54.8;
    const spots = [
      [0.004, -10, 380], [0.988, 34, 420], [0.976, -40, 405], [0.963, 20, 395],
      [0.950, -18, 385], [0.938, 42, 375], [0.925, -34, 365], [0.912, 8, 355],
    ];
    game.karts.forEach((k, i) => {
      k.lap = 3; k.checkpoint = 3; k.lapStart = 37;
      placeKart(k, spots[i][0], spots[i][1], spots[i][2]);
      k.progress = 2 + (spots[i][0] < 0.5 ? 1 + spots[i][0] : spots[i][0]);
    });
    const player = game.karts[0];
    player.finished = true;
    player.finishTime = 54.8;
    player.bestLap = 17.9;
    player.boostUntil = game.now + 1;
    spawnParticles(player.x, player.y - 40, '#ffd23f', 50, 300, 2.5, 6, 0.95);
    spawnParticles(player.x, player.y - 40, '#57c8ff', 40, 250, 2.5, 5, 0.95);
    spawnParticles(player.x, player.y - 40, '#ff7ab0', 40, 270, 2.5, 5, 0.95);
    for (const p of game.particles) { p.life = p.maxLife; }
  }
  game.standings = rankKarts(game.karts);
}

// ---- main loop --------------------------------------------------------------

const shot = new URLSearchParams(location.search).get('shot');
if (shot) {
  stageShot(shot);
} else {
  resetRace();
  game.phase = 'title';
}

let last = performance.now();
let accumulator = 0;
function frame(t) {
  requestAnimationFrame(frame);
  let dt = Math.min(0.1, (t - last) / 1000);
  last = t;
  if (shot) {
    // Staged scenes hold their pose; only ambient animation advances.
    game.now += dt * 0.35;
    stepParticles(dt * 0.35);
    render(g, game, W, H);
    return;
  }
  if (game.phase === 'title' || game.phase === 'finish') {
    game.now += dt;
    stepParticles(dt);
    if (game.phase === 'finish') {
      // Rivals keep cruising home behind the results panel.
      accumulator += dt;
      while (accumulator > 1 / 60) { stepRace(1 / 60); accumulator -= 1 / 60; }
      game.phase = 'finish';
    }
  } else if (game.phase === 'countdown') {
    game.now += dt;
    game.countdown -= dt;
    const beep = Math.ceil(game.countdown - 0.6);
    if (beep !== game.lastCountBeep && beep >= 0) {
      game.lastCountBeep = beep;
      sfx.countBeep(beep === 0);
    }
    if (game.countdown <= 0) {
      game.phase = 'race';
      game.raceTime = 0;
      for (const k of game.karts) k.lapStart = 0;
      say('GO!', '#37d67a', 1.2);
    }
  } else if (game.phase === 'race') {
    accumulator += dt;
    const step = 1 / 60;
    let guard = 0;
    while (accumulator >= step && guard < 6) {
      stepRace(step);
      accumulator -= step;
      guard++;
      if (game.phase !== 'race') break;
    }
    if (guard >= 6) accumulator = 0;
  }
  render(g, game, W, H);
}
requestAnimationFrame(frame);

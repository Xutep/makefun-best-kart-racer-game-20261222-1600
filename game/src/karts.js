// karts.js — the eight racers: names, colours, kart physics (drive, drift,
// boost, spin), lap/checkpoint bookkeeping and the AI drivers.

import { CENTRE, SAMPLES, TRACK_WIDTH, TOTAL_LAPS, nearestSample, onShortcut, trackPoint } from './track.js';

export const RACERS = [
  { name: 'YOU', body: '#ffcf3f', trim: '#e63b2e', helmet: '#fff3d6' },
  { name: 'MIRA', body: '#ff5d8f', trim: '#7a1f4d', helmet: '#ffe3ee' },
  { name: 'BOZZ', body: '#3fa7ff', trim: '#123a6b', helmet: '#dff1ff' },
  { name: 'PICO', body: '#37d67a', trim: '#0d5c33', helmet: '#e2ffe9' },
  { name: 'NOVA', body: '#b06bff', trim: '#3d1a73', helmet: '#efe4ff' },
  { name: 'TANK', body: '#ff8a3d', trim: '#7a3205', helmet: '#ffead6' },
  { name: 'WREN', body: '#2ee6d6', trim: '#075e57', helmet: '#dcfffa' },
  { name: 'OTTO', body: '#f2f2f2', trim: '#3a3f4a', helmet: '#ffffff' },
];

const TOP_SPEED = 430;        // world units per second on road
const BOOST_SPEED = 610;
const REVERSE_SPEED = 150;

export function makeKart(i) {
  // Two-by-two starting grid just behind the line; the player starts 4th.
  const slot = [3, 0, 5, 1, 6, 2, 7, 4][i];
  const row = Math.floor(slot / 2), col = slot % 2;
  const frac = 0.995 - row * 0.011;
  const side = col === 0 ? -42 : 42;
  const p = trackPoint(frac, side);
  return {
    id: i, ...RACERS[i],
    x: p.x, y: p.y, angle: p.angle, vx: 0, vy: 0,
    hint: p.idx, side, frac: ((frac % 1) + 1) % 1,
    lap: 1, checkpoint: 0, progress: -row * 0.011 - (col ? 0.001 : 0),
    finished: false, finishTime: 0, place: i + 1,
    item: null, shieldUntil: 0, boostUntil: 0, spinUntil: 0, spinDir: 1,
    driftCharge: 0, drifting: false, offroad: false, wrongWay: false,
    aiSkill: 0.9 + ((i * 37) % 10) / 55, aiLane: (i % 3 - 1) * 34,
    aiWobble: i * 1.7, itemTimer: 2 + i, lastLapTime: 0, bestLap: 0, lapStart: 0,
    wheelSpin: 0, steerVis: 0,
  };
}

export function speedOf(k) { return Math.hypot(k.vx, k.vy); }
export function forwardSpeed(k) { return k.vx * Math.cos(k.angle) + k.vy * Math.sin(k.angle); }

// One physics step. `input` = {throttle:-1..1, steer:-1..1, drift:boolean}.
export function stepKart(k, input, dt, now) {
  const spinning = now < k.spinUntil;
  const fx = Math.cos(k.angle), fy = Math.sin(k.angle);
  let fSpeed = k.vx * fx + k.vy * fy;
  let latX = k.vx - fx * fSpeed, latY = k.vy - fy * fSpeed;

  const near = nearestSample(k.x, k.y, k.hint);
  k.hint = near.idx; k.side = near.side;
  const onRoad = Math.abs(near.side) < TRACK_WIDTH / 2 || onShortcut(k.x, k.y);
  k.offroad = !onRoad;

  const boosting = now < k.boostUntil;
  let top = boosting ? BOOST_SPEED : TOP_SPEED * (k.id === 0 ? 1 : k.aiSkill);
  if (k.offroad && !boosting) top = Math.min(top, 215);

  if (spinning) {
    k.angle += k.spinDir * 9.5 * dt;
    k.vx *= Math.pow(0.12, dt); k.vy *= Math.pow(0.12, dt);
    k.drifting = false; k.driftCharge = 0;
  } else {
    // Steering bites harder at speed, and much harder while drifting.
    const steerAuthority = Math.min(1, Math.abs(fSpeed) / 130);
    const wantDrift = input.drift && Math.abs(input.steer) > 0.1 && fSpeed > 190;
    k.drifting = wantDrift;
    const turnRate = (wantDrift ? 3.15 : 2.05) * steerAuthority * (fSpeed < 0 ? -1 : 1);
    k.angle += input.steer * turnRate * dt;
    k.steerVis += ((input.steer * 0.5) - k.steerVis) * Math.min(1, dt * 12);

    if (wantDrift) {
      k.driftCharge = Math.min(1.6, k.driftCharge + dt);
    } else if (k.driftCharge > 0) {
      // Releasing a held drift fires the mini-turbo it charged.
      if (k.driftCharge > 0.55) k.boostUntil = Math.max(k.boostUntil, now + 0.45 + k.driftCharge * 0.55);
      k.driftCharge = 0;
    }

    const accel = boosting ? 560 : 350;
    if (input.throttle > 0) {
      if (fSpeed < top) { k.vx += fx * accel * input.throttle * dt; k.vy += fy * accel * input.throttle * dt; }
    } else if (input.throttle < 0) {
      if (fSpeed > 24) { k.vx -= fx * 520 * dt; k.vy -= fy * 520 * dt; }       // brake
      else if (fSpeed > -REVERSE_SPEED) { k.vx -= fx * 240 * dt; k.vy -= fy * 240 * dt; } // reverse
    }
  }

  // Grip: kill sideways slide fast on road, slower while drifting (the slide
  // is the point), and drag everything toward the surface top speed.
  fSpeed = k.vx * fx + k.vy * fy;
  latX = k.vx - fx * fSpeed; latY = k.vy - fy * fSpeed;
  const grip = k.drifting ? 2.1 : 9.5;
  const latKeep = Math.exp(-grip * dt);
  let newF = fSpeed;
  if (newF > top) newF += (top - newF) * Math.min(1, dt * (boosting ? 1.2 : 2.4));
  const drag = k.offroad ? 0.55 : 0.16;
  newF *= Math.exp(-drag * dt * (input.throttle > 0 ? 0.35 : 1));
  k.vx = fx * newF + latX * latKeep;
  k.vy = fy * newF + latY * latKeep;

  k.x += k.vx * dt;
  k.y += k.vy * dt;
  k.wheelSpin += newF * dt * 0.09;

  updateProgress(k, now);
}

// Lap and checkpoint bookkeeping: three gates a lap must be visited in order
// before the line counts, so cutting across the harbour never farms laps.
function updateProgress(k, now) {
  const near = nearestSample(k.x, k.y, k.hint);
  k.hint = near.idx; k.side = near.side;
  const prevFrac = k.frac;
  k.frac = near.frac;
  const gates = [0.25, 0.5, 0.75];
  if (k.checkpoint < 3 && Math.abs(near.frac - gates[k.checkpoint]) < 0.06 && Math.abs(near.side) < TRACK_WIDTH * 1.7) {
    k.checkpoint++;
  }
  // Crossing the line forward (frac wraps 0.99 -> 0.01) with all gates taken.
  if (prevFrac > 0.9 && near.frac < 0.1) {
    if (k.checkpoint >= 3 && !k.finished) {
      k.checkpoint = 0;
      const lapTime = now - k.lapStart;
      if (k.lapStart > 0) {
        k.lastLapTime = lapTime;
        if (!k.bestLap || lapTime < k.bestLap) k.bestLap = lapTime;
      }
      k.lapStart = now;
      if (k.lap >= TOTAL_LAPS) { k.finished = true; k.finishTime = now; }
      else k.lap++;
    }
  }
  if (prevFrac < 0.1 && near.frac > 0.9 && k.checkpoint === 0) {
    // Reversed back over the line: give the lap back, never below lap 1.
    if (k.lap > 1) { k.lap--; k.checkpoint = 3; }
  }
  k.progress = (k.lap - 1) + near.frac + k.checkpoint * 0.001;
  const p = CENTRE.pts[near.idx];
  const dot = k.vx * p.tx + k.vy * p.ty;
  k.wrongWay = dot < -60 && speedOf(k) > 80;
}

// Rank karts: finished first by time, then by race progress.
export function rankKarts(karts) {
  const sorted = [...karts].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.progress - a.progress;
  });
  sorted.forEach((k, i) => { k.place = i + 1; });
  return sorted;
}

function angleDelta(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

// AI driver: chase a lookahead point on the centreline in its own lane,
// brake for sharp bends, drift the long ones, dodge oil it can see.
export function aiInput(k, oils, now, rubberBand) {
  const speed = speedOf(k);
  const look = Math.floor(22 + speed * 0.085);
  const targetIdx = (k.hint + look) % SAMPLES;
  const tp = CENTRE.pts[targetIdx];
  let lane = k.aiLane + Math.sin(now * 0.35 + k.aiWobble) * 13;
  if (Math.abs(k.side) > 40) lane = Math.max(-58, Math.min(58, -k.side * 0.95)); // steer back to the road
  let tx = tp.x + tp.nx * lane, ty = tp.y + tp.ny * lane;

  for (const oil of oils) {
    const d = Math.hypot(oil.x - k.x, oil.y - k.y);
    if (d < 150) { tx += (k.x - oil.x) * 0.9; ty += (k.y - oil.y) * 0.9; }
  }

  const want = Math.atan2(ty - k.y, tx - k.x);
  const delta = angleDelta(want, k.angle);
  const steer = Math.max(-1, Math.min(1, delta * 2.6));

  // Curvature ahead decides the throttle: sample the tangent swing.
  const ahead = CENTRE.pts[(k.hint + 48) % SAMPLES];
  const bend = Math.abs(angleDelta(Math.atan2(ahead.ty, ahead.tx), Math.atan2(tp.ty, tp.tx)));
  let throttle = 1;
  const cornerSpeed = Math.max(165, 440 - bend * 300);
  if (speed > cornerSpeed + 30 && bend > 0.3) throttle = bend > 0.8 && speed > cornerSpeed + 110 ? -0.35 : 0.1;
  if (Math.abs(delta) > 1.15) throttle = Math.min(throttle, 0.4); // pointing wrong: creep and turn
  if (k.offroad) throttle = 1;

  const drift = Math.abs(delta) > 0.62 && speed > 260 && bend > 0.5;
  // Rubber-banding keeps the pack honest but beatable: leaders ease a touch,
  // stragglers find a little extra, both capped well below player top speed.
  k.aiSkill = Math.max(0.86, Math.min(1.02, k.aiSkill + rubberBand * 0.0006));
  return { throttle, steer, drift };
}

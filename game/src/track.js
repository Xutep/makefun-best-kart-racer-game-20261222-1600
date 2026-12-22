// track.js — the Neon Harbor circuit: a closed spline, its sampled centreline,
// checkpoints, item-box spots, boost pads, the dock shortcut and scenery anchors.

export const TRACK_WIDTH = 168;
export const TOTAL_LAPS = 3;

// Control points of the harbour loop (world units). The start/finish straight
// runs along the south quay; the circuit climbs past the container yard, loops
// the lighthouse point, dives through the warehouse S-bends and comes home.
const CONTROL = [
  [0, 620], [520, 640], [980, 560], [1240, 300], [1260, -60],
  [1040, -360], [700, -430], [430, -300], [470, -40], [250, 160],
  [-60, 120], [-330, -60], [-380, -420], [-700, -640], [-1080, -560],
  [-1280, -240], [-1180, 120], [-900, 330], [-560, 420], [-300, 590],
];

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return [
    0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

// Sample the spline into an evenly usable centreline with tangents and normals.
export function buildCentreline(samplesPerSegment = 36) {
  const pts = [];
  const n = CONTROL.length;
  for (let i = 0; i < n; i++) {
    const p0 = CONTROL[(i - 1 + n) % n], p1 = CONTROL[i];
    const p2 = CONTROL[(i + 1) % n], p3 = CONTROL[(i + 2) % n];
    for (let j = 0; j < samplesPerSegment; j++) {
      const [x, y] = catmullRom(p0, p1, p2, p3, j / samplesPerSegment);
      pts.push({ x, y, tx: 0, ty: 0, nx: 0, ny: 0, dist: 0 });
    }
  }
  let total = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    a.dist = total;
    total += Math.hypot(b.x - a.x, b.y - a.y);
  }
  for (let i = 0; i < pts.length; i++) {
    const prev = pts[(i - 1 + pts.length) % pts.length];
    const next = pts[(i + 1) % pts.length];
    const dx = next.x - prev.x, dy = next.y - prev.y;
    const len = Math.hypot(dx, dy) || 1;
    pts[i].tx = dx / len; pts[i].ty = dy / len;
    pts[i].nx = -pts[i].ty; pts[i].ny = pts[i].tx;
  }
  return { pts, length: total };
}

export const CENTRE = buildCentreline();
export const SAMPLES = CENTRE.pts.length;

// Point on the centreline at a fractional lap position, offset sideways.
export function trackPoint(frac, side = 0) {
  const idx = ((Math.floor(frac * SAMPLES) % SAMPLES) + SAMPLES) % SAMPLES;
  const p = CENTRE.pts[idx];
  return { x: p.x + p.nx * side, y: p.y + p.ny * side, angle: Math.atan2(p.ty, p.tx), idx };
}

// Nearest centreline sample near a kart's last known index (windowed search).
export function nearestSample(x, y, hint) {
  let best = hint, bestD = Infinity;
  for (let k = -70; k <= 90; k++) {
    const i = (((hint + k) % SAMPLES) + SAMPLES) % SAMPLES;
    const p = CENTRE.pts[i];
    const d = (p.x - x) * (p.x - x) + (p.y - y) * (p.y - y);
    if (d < bestD) { bestD = d; best = i; }
  }
  const p = CENTRE.pts[best];
  const side = (x - p.x) * p.nx + (y - p.y) * p.ny;
  return { idx: best, side, dist: Math.sqrt(bestD), frac: best / SAMPLES };
}

// The dock shortcut: a plank pier cutting the warehouse S-bend. Riding it is
// legal road (no off-road slowdown) but narrow, with two boost pads as reward.
export const SHORTCUT = (() => {
  const a = trackPoint(0.375, 0);
  const b = trackPoint(0.465, 0);
  return { ax: a.x, ay: a.y, bx: b.x, by: b.y, width: 74 };
})();

export function distToSegment(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  const len2 = dx * dx + dy * dy || 1;
  let t = ((px - ax) * dx + (py - ay) * dy) / len2;
  t = Math.max(0, Math.min(1, t));
  const cx = ax + dx * t, cy = ay + dy * t;
  return { dist: Math.hypot(px - cx, py - cy), t };
}

export function onShortcut(x, y) {
  return distToSegment(x, y, SHORTCUT.ax, SHORTCUT.ay, SHORTCUT.bx, SHORTCUT.by).dist < SHORTCUT.width / 2;
}

// Item boxes in rows across the road at four places on the lap.
export const ITEM_ROWS = [0.10, 0.33, 0.57, 0.82];
export function makeItemBoxes() {
  const boxes = [];
  for (const frac of ITEM_ROWS) {
    for (const side of [-52, 0, 52]) {
      const p = trackPoint(frac, side);
      boxes.push({ x: p.x, y: p.y, frac, active: true, respawnAt: 0, spin: Math.random() * 6.28 });
    }
  }
  // Two brave boxes guard the shortcut pier.
  for (const t of [0.35, 0.7]) {
    boxes.push({
      x: SHORTCUT.ax + (SHORTCUT.bx - SHORTCUT.ax) * t,
      y: SHORTCUT.ay + (SHORTCUT.by - SHORTCUT.ay) * t,
      frac: 0.42, active: true, respawnAt: 0, spin: t * 9,
    });
  }
  return boxes;
}

// Boost pads: a pair on the home straight, one at the lighthouse exit,
// and two on the shortcut pier.
export function makeBoostPads() {
  const pads = [];
  for (const [frac, side] of [[0.032, -40], [0.032, 40], [0.665, 0], [0.205, -34], [0.205, 34]]) {
    const p = trackPoint(frac, side);
    pads.push({ x: p.x, y: p.y, angle: p.angle });
  }
  const ang = Math.atan2(SHORTCUT.by - SHORTCUT.ay, SHORTCUT.bx - SHORTCUT.ax);
  for (const t of [0.22, 0.55, 0.86]) {
    pads.push({
      x: SHORTCUT.ax + (SHORTCUT.bx - SHORTCUT.ax) * t,
      y: SHORTCUT.ay + (SHORTCUT.by - SHORTCUT.ay) * t,
      angle: ang,
    });
  }
  return pads;
}

// Deterministic scenery: container stacks, lamps, buoys and palms placed off
// the racing surface so every run of the harbour looks the same.
export function makeScenery() {
  let seed = 20261222;
  const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
  const items = [];
  const kinds = ['container', 'lamp', 'palm', 'crate', 'buoy', 'container', 'lamp', 'palm'];
  for (let i = 0; i < 170; i++) {
    const frac = rnd();
    const side = (TRACK_WIDTH / 2 + 95 + rnd() * 320) * (rnd() < 0.5 ? -1 : 1);
    const p = trackPoint(frac, side);
    if (onShortcut(p.x, p.y)) continue;
    items.push({ kind: kinds[Math.floor(rnd() * kinds.length)], x: p.x, y: p.y, rot: rnd() * 6.28, hue: Math.floor(rnd() * 6), s: 0.8 + rnd() * 0.7 });
  }
  return items;
}

// World bounds, for the minimap.
export const BOUNDS = (() => {
  let minX = 1e9, minY = 1e9, maxX = -1e9, maxY = -1e9;
  for (const p of CENTRE.pts) {
    minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
    minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y);
  }
  return { minX: minX - 160, minY: minY - 160, maxX: maxX + 160, maxY: maxY + 160 };
})();

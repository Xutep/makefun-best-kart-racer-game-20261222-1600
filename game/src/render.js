// render.js — all drawing: the neon harbour, track ribbon with kerbs and
// start line, shortcut pier, item boxes, boost pads, oil, sparks, detailed
// top-down karts with drift smoke and boost flames, plus the HUD (position,
// lap counter, item slot, minimap, standings, countdown, overlays).

import { CENTRE, TRACK_WIDTH, TOTAL_LAPS, SHORTCUT, BOUNDS } from './track.js';
import { ITEMS } from './items.js';
import { speedOf } from './karts.js';

const CONTAINER_COLORS = ['#e4572e', '#2e86e4', '#29b473', '#e4b62e', '#8e44ad', '#e45a84'];

export function formatTime(sec) {
  if (!sec || sec < 0) return '--:--.-';
  const m = Math.floor(sec / 60);
  const s = sec - m * 60;
  return `${m}:${s < 10 ? '0' : ''}${s.toFixed(1)}`;
}

function roundRect(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

// ---- world ----------------------------------------------------------------

function drawWater(g, view, now) {
  const grad = g.createLinearGradient(view.x, view.y, view.x, view.y + view.h);
  grad.addColorStop(0, '#0d2f4a');
  grad.addColorStop(1, '#082238');
  g.fillStyle = grad;
  g.fillRect(view.x, view.y, view.w, view.h);
  // Drifting wave dashes on a deterministic grid.
  g.strokeStyle = 'rgba(120,200,255,0.16)';
  g.lineWidth = 3;
  g.lineCap = 'round';
  const step = 150;
  const x0 = Math.floor(view.x / step) * step, y0 = Math.floor(view.y / step) * step;
  for (let x = x0; x < view.x + view.w; x += step) {
    for (let y = y0; y < view.y + view.h; y += step) {
      const wob = Math.sin(now * 1.3 + (x * 0.013) + (y * 0.017)) * 12;
      g.beginPath();
      g.moveTo(x + wob, y);
      g.lineTo(x + 44 + wob, y);
      g.stroke();
    }
  }
}

function traceCentreline(g) {
  const pts = CENTRE.pts;
  g.beginPath();
  g.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) g.lineTo(pts[i].x, pts[i].y);
  g.closePath();
}

function drawLandAndTrack(g, now) {
  // Quay apron under the whole circuit, then the asphalt ribbon.
  g.lineJoin = 'round';
  g.lineCap = 'round';
  traceCentreline(g);
  g.strokeStyle = '#274b5e';
  g.lineWidth = TRACK_WIDTH + 190;
  g.stroke();
  traceCentreline(g);
  g.strokeStyle = '#2f6b52';
  g.lineWidth = TRACK_WIDTH + 96;
  g.stroke();
  // Red/white kerbs peeking out from under the asphalt edge.
  traceCentreline(g);
  g.strokeStyle = '#d8402f';
  g.lineWidth = TRACK_WIDTH + 22;
  g.stroke();
  g.save();
  g.setLineDash([46, 46]);
  g.lineDashOffset = 46;
  traceCentreline(g);
  g.strokeStyle = '#f4f1e8';
  g.lineWidth = TRACK_WIDTH + 22;
  g.stroke();
  g.restore();
  traceCentreline(g);
  g.strokeStyle = '#39424f';
  g.lineWidth = TRACK_WIDTH;
  g.stroke();
  // Worn racing line + centre dashes.
  traceCentreline(g);
  g.strokeStyle = 'rgba(255,255,255,0.05)';
  g.lineWidth = TRACK_WIDTH * 0.62;
  g.stroke();
  g.save();
  g.setLineDash([34, 52]);
  traceCentreline(g);
  g.strokeStyle = 'rgba(255,224,130,0.55)';
  g.lineWidth = 5;
  g.stroke();
  g.restore();
  drawShortcutPier(g);
  drawStartLine(g);
  drawCheckpointGates(g, now);
}

function drawShortcutPier(g) {
  const { ax, ay, bx, by, width } = SHORTCUT;
  const ang = Math.atan2(by - ay, bx - ax);
  g.save();
  g.translate(ax, ay);
  g.rotate(ang);
  const len = Math.hypot(bx - ax, by - ay);
  g.fillStyle = '#6d4a2f';
  g.fillRect(-30, -width / 2 - 10, len + 60, width + 20);
  g.fillStyle = '#8a5f3a';
  g.fillRect(-30, -width / 2, len + 60, width);
  g.strokeStyle = 'rgba(60,36,18,0.55)';
  g.lineWidth = 3;
  for (let x = -10; x < len + 30; x += 42) {
    g.beginPath(); g.moveTo(x, -width / 2); g.lineTo(x, width / 2); g.stroke();
  }
  // Neon edge ropes so the shortcut reads at speed.
  g.strokeStyle = '#ffd23f';
  g.lineWidth = 5;
  g.setLineDash([18, 14]);
  g.beginPath(); g.moveTo(-30, -width / 2 - 6); g.lineTo(len + 30, -width / 2 - 6); g.stroke();
  g.beginPath(); g.moveTo(-30, width / 2 + 6); g.lineTo(len + 30, width / 2 + 6); g.stroke();
  g.setLineDash([]);
  g.restore();
}

function drawStartLine(g) {
  const p = CENTRE.pts[0];
  const ang = Math.atan2(p.ty, p.tx);
  g.save();
  g.translate(p.x, p.y);
  g.rotate(ang);
  const rows = 3, cols = 8, cw = TRACK_WIDTH / cols, ch = 15;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      g.fillStyle = (r + c) % 2 ? '#14181f' : '#f7f4ea';
      g.fillRect(-rows * ch / 2 + r * ch, -TRACK_WIDTH / 2 + c * cw, ch, cw);
    }
  }
  // Gantry posts + banner shadow across the line.
  g.fillStyle = '#1d2733';
  g.fillRect(-9, -TRACK_WIDTH / 2 - 34, 18, 30);
  g.fillRect(-9, TRACK_WIDTH / 2 + 4, 18, 30);
  g.fillStyle = 'rgba(10,18,28,0.35)';
  g.fillRect(-16, -TRACK_WIDTH / 2 - 30, 32, TRACK_WIDTH + 60);
  g.fillStyle = '#ffd23f';
  g.font = 'bold 25px "Trebuchet MS", Verdana, sans-serif';
  g.textAlign = 'center';
  g.save();
  g.translate(0, 0);
  g.rotate(Math.PI / 2);
  g.fillText('★ NEON HARBOR GP ★', 0, 9);
  g.restore();
  g.restore();
}

function drawCheckpointGates(g, now) {
  for (const frac of [0.25, 0.5, 0.75]) {
    const p = CENTRE.pts[Math.floor(frac * CENTRE.pts.length)];
    const pulse = 0.35 + 0.2 * Math.sin(now * 3 + frac * 20);
    g.strokeStyle = `rgba(87,200,255,${pulse})`;
    g.lineWidth = 7;
    g.beginPath();
    g.moveTo(p.x - p.nx * TRACK_WIDTH / 2, p.y - p.ny * TRACK_WIDTH / 2);
    g.lineTo(p.x + p.nx * TRACK_WIDTH / 2, p.y + p.ny * TRACK_WIDTH / 2);
    g.stroke();
  }
}

function drawScenery(g, scenery, view) {
  for (const s of scenery) {
    if (s.x < view.x - 140 || s.x > view.x + view.w + 140 || s.y < view.y - 140 || s.y > view.y + view.h + 140) continue;
    g.save();
    g.translate(s.x, s.y);
    if (s.kind === 'container') {
      g.rotate(s.rot);
      g.fillStyle = 'rgba(0,0,0,0.3)';
      g.fillRect(-52 * s.s + 7, -24 * s.s + 9, 104 * s.s, 48 * s.s);
      g.fillStyle = CONTAINER_COLORS[s.hue];
      g.fillRect(-52 * s.s, -24 * s.s, 104 * s.s, 48 * s.s);
      g.strokeStyle = 'rgba(0,0,0,0.35)';
      g.lineWidth = 3;
      for (let i = -4; i <= 4; i++) {
        g.beginPath(); g.moveTo(i * 11 * s.s, -24 * s.s); g.lineTo(i * 11 * s.s, 24 * s.s); g.stroke();
      }
      g.strokeStyle = 'rgba(255,255,255,0.5)';
      g.strokeRect(-52 * s.s, -24 * s.s, 104 * s.s, 48 * s.s);
    } else if (s.kind === 'lamp') {
      const glow = g.createRadialGradient(0, 0, 2, 0, 0, 74);
      glow.addColorStop(0, 'rgba(255,214,120,0.5)');
      glow.addColorStop(1, 'rgba(255,214,120,0)');
      g.fillStyle = glow;
      g.beginPath(); g.arc(0, 0, 74, 0, 6.29); g.fill();
      g.fillStyle = '#ffe9b0';
      g.beginPath(); g.arc(0, 0, 8, 0, 6.29); g.fill();
      g.fillStyle = '#22303e';
      g.beginPath(); g.arc(0, 0, 4, 0, 6.29); g.fill();
    } else if (s.kind === 'palm') {
      g.strokeStyle = '#1e7a4a';
      g.lineWidth = 7;
      g.lineCap = 'round';
      for (let i = 0; i < 7; i++) {
        const a = s.rot + i * 0.9;
        g.beginPath();
        g.moveTo(0, 0);
        g.quadraticCurveTo(Math.cos(a) * 30 * s.s, Math.sin(a) * 30 * s.s, Math.cos(a) * 52 * s.s, Math.sin(a) * 52 * s.s + 12);
        g.stroke();
      }
      g.fillStyle = '#7a5230';
      g.beginPath(); g.arc(0, 0, 9 * s.s, 0, 6.29); g.fill();
    } else if (s.kind === 'crate') {
      g.rotate(s.rot);
      g.fillStyle = '#9a6b3f';
      g.fillRect(-24 * s.s, -24 * s.s, 48 * s.s, 48 * s.s);
      g.strokeStyle = '#5f3f20';
      g.lineWidth = 4;
      g.strokeRect(-24 * s.s, -24 * s.s, 48 * s.s, 48 * s.s);
      g.beginPath();
      g.moveTo(-24 * s.s, -24 * s.s); g.lineTo(24 * s.s, 24 * s.s);
      g.moveTo(24 * s.s, -24 * s.s); g.lineTo(-24 * s.s, 24 * s.s);
      g.stroke();
    } else if (s.kind === 'buoy') {
      g.fillStyle = '#ff5d47';
      g.beginPath(); g.arc(0, 0, 15 * s.s, 0, 6.29); g.fill();
      g.fillStyle = '#fff';
      g.beginPath(); g.arc(0, 0, 8 * s.s, 0, 6.29); g.fill();
      g.strokeStyle = 'rgba(160,220,255,0.5)';
      g.lineWidth = 3;
      g.beginPath(); g.arc(0, 0, 26 * s.s, 0, 6.29); g.stroke();
    } else { // sign
      g.rotate(s.rot);
      g.fillStyle = '#123a5e';
      roundRect(g, -44, -17, 88, 34, 8); g.fill();
      g.strokeStyle = '#57c8ff'; g.lineWidth = 3; g.stroke();
      g.fillStyle = '#bfe9ff';
      g.font = 'bold 17px "Trebuchet MS", Verdana, sans-serif';
      g.textAlign = 'center';
      g.fillText('HARBOR →', 0, 6);
    }
    g.restore();
  }
}

function drawBoostPads(g, pads, now) {
  for (const pad of pads) {
    g.save();
    g.translate(pad.x, pad.y);
    g.rotate(pad.angle);
    const pulse = 0.75 + 0.25 * Math.sin(now * 6);
    g.fillStyle = `rgba(255,140,30,${0.85 * pulse})`;
    roundRect(g, -34, -30, 68, 60, 10); g.fill();
    g.fillStyle = '#ffe9a8';
    for (const off of [-16, 8]) {
      g.beginPath();
      g.moveTo(off - 10, -20); g.lineTo(off + 14, 0); g.lineTo(off - 10, 20);
      g.lineTo(off - 2, 0);
      g.closePath(); g.fill();
    }
    g.restore();
  }
}

function drawItemBoxes(g, boxes, now) {
  for (const box of boxes) {
    if (!box.active) continue;
    const bob = Math.sin(now * 3.2 + box.spin) * 5;
    g.save();
    g.translate(box.x, box.y + bob);
    const glow = g.createRadialGradient(0, 0, 4, 0, 0, 52);
    glow.addColorStop(0, 'rgba(255,120,220,0.45)');
    glow.addColorStop(1, 'rgba(255,120,220,0)');
    g.fillStyle = glow;
    g.beginPath(); g.arc(0, 0, 52, 0, 6.29); g.fill();
    g.rotate(Math.sin(now * 2 + box.spin) * 0.35);
    const grad = g.createLinearGradient(-24, -24, 24, 24);
    grad.addColorStop(0, '#ff8ad8');
    grad.addColorStop(0.5, '#7a5cff');
    grad.addColorStop(1, '#2ec5ff');
    g.fillStyle = grad;
    roundRect(g, -25, -25, 50, 50, 11); g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.9)';
    g.lineWidth = 3.5;
    g.stroke();
    g.fillStyle = '#ffffff';
    g.font = 'bold 34px "Trebuchet MS", Verdana, sans-serif';
    g.textAlign = 'center';
    g.fillText('?', 0, 13);
    g.restore();
  }
}

function drawOilsAndSparks(g, state, now) {
  for (const oil of state.oils) {
    g.save();
    g.translate(oil.x, oil.y);
    g.fillStyle = 'rgba(24,16,44,0.88)';
    g.beginPath();
    g.ellipse(0, 0, oil.r + 8, oil.r - 2, oil.x * 0.01, 0, 6.29);
    g.fill();
    g.fillStyle = 'rgba(150,110,255,0.35)';
    g.beginPath();
    g.ellipse(-8, -6, 15, 8, -0.5, 0, 6.29);
    g.fill();
    g.restore();
  }
  for (const s of state.sparks) {
    const glow = g.createRadialGradient(s.x, s.y, 2, s.x, s.y, 40);
    glow.addColorStop(0, 'rgba(255,190,230,0.95)');
    glow.addColorStop(0.4, 'rgba(255,90,170,0.65)');
    glow.addColorStop(1, 'rgba(255,90,170,0)');
    g.fillStyle = glow;
    g.beginPath(); g.arc(s.x, s.y, 40, 0, 6.29); g.fill();
    g.fillStyle = '#fff';
    g.font = 'bold 26px "Trebuchet MS", Verdana, sans-serif';
    g.textAlign = 'center';
    g.fillText('✦', s.x, s.y + 9);
  }
  for (const p of state.popups) {
    const age = now - p.born;
    g.save();
    g.globalAlpha = Math.max(0, 1 - age / 1.4);
    g.fillStyle = p.color;
    g.font = 'bold 25px "Trebuchet MS", Verdana, sans-serif';
    g.textAlign = 'center';
    g.strokeStyle = 'rgba(8,14,24,0.85)';
    g.lineWidth = 5;
    const y = p.y - age * 42;
    g.strokeText(p.text, p.x, y);
    g.fillText(p.text, p.x, y);
    g.restore();
  }
}

// ---- karts ----------------------------------------------------------------

export function drawKart(g, k, now, isPlayer) {
  g.save();
  g.translate(k.x, k.y);
  // Shadow first, unrotated offset.
  g.fillStyle = 'rgba(4,10,18,0.38)';
  g.beginPath();
  g.ellipse(5, 9, 34, 21, k.angle, 0, 6.29);
  g.fill();
  g.rotate(k.angle);

  const boosting = now < k.boostUntil;
  if (boosting) {
    const flick = 1 + Math.sin(now * 42 + k.id * 3) * 0.28;
    for (const side of [-11, 11]) {
      const flame = g.createLinearGradient(-30, side, -30 - 58 * flick, side);
      flame.addColorStop(0, 'rgba(255,240,170,0.95)');
      flame.addColorStop(0.45, 'rgba(255,140,40,0.85)');
      flame.addColorStop(1, 'rgba(255,60,40,0)');
      g.fillStyle = flame;
      g.beginPath();
      g.moveTo(-28, side - 8);
      g.lineTo(-30 - 60 * flick, side);
      g.lineTo(-28, side + 8);
      g.closePath(); g.fill();
    }
  }

  // Wheels (front pair steers).
  g.fillStyle = '#161a20';
  const wheel = (x, y, steer) => {
    g.save(); g.translate(x, y); g.rotate(steer);
    roundRect(g, -11, -6, 22, 12, 5); g.fill();
    g.fillStyle = '#3c4654';
    roundRect(g, -5, -3, 10, 6, 3); g.fill();
    g.fillStyle = '#161a20';
    g.restore();
  };
  wheel(21, -22, k.steerVis);
  wheel(21, 22, k.steerVis);
  wheel(-21, -23, 0);
  wheel(-21, 23, 0);

  // Chassis: nose, side pods, seat, rear wing.
  g.fillStyle = k.trim;
  roundRect(g, -34, -19, 30, 38, 8); g.fill();            // rear wing block
  g.fillStyle = k.body;
  g.beginPath();                                          // main body
  g.moveTo(36, 0);
  g.quadraticCurveTo(34, -15, 14, -17);
  g.lineTo(-18, -19);
  g.quadraticCurveTo(-30, -18, -30, -8);
  g.lineTo(-30, 8);
  g.quadraticCurveTo(-30, 18, -18, 19);
  g.lineTo(14, 17);
  g.quadraticCurveTo(34, 15, 36, 0);
  g.closePath(); g.fill();
  g.strokeStyle = 'rgba(10,16,26,0.45)';
  g.lineWidth = 2.5;
  g.stroke();
  g.fillStyle = k.trim;                                   // nose stripe
  g.beginPath();
  g.moveTo(36, 0); g.lineTo(10, -7); g.lineTo(10, 7);
  g.closePath(); g.fill();
  g.fillStyle = 'rgba(255,255,255,0.85)';                 // number roundel
  g.beginPath(); g.arc(16, 0, 8.5, 0, 6.29); g.fill();
  g.fillStyle = '#16202e';
  g.font = 'bold 12px "Trebuchet MS", Verdana, sans-serif';
  g.textAlign = 'center';
  g.fillText(String(k.id + 1), 16, 4.5);
  // Driver: suit shoulders + helmet with visor.
  g.fillStyle = k.trim;
  g.beginPath(); g.ellipse(-6, 0, 13, 14, 0, 0, 6.29); g.fill();
  g.fillStyle = k.helmet;
  g.beginPath(); g.arc(-4, 0, 11, 0, 6.29); g.fill();
  g.strokeStyle = 'rgba(10,16,26,0.4)';
  g.lineWidth = 2;
  g.stroke();
  g.fillStyle = '#1c2f45';
  g.beginPath(); g.ellipse(2, 0, 6.5, 8.5, 0, -1.25, 1.25); g.fill();
  g.fillStyle = k.body;
  g.fillRect(-13, -3, 7, 6);
  // Exhausts.
  g.fillStyle = '#59636f';
  g.fillRect(-36, -14, 7, 6);
  g.fillRect(-36, 8, 7, 6);

  if (now < k.shieldUntil) {
    g.strokeStyle = `rgba(87,200,255,${0.65 + 0.3 * Math.sin(now * 7)})`;
    g.lineWidth = 4;
    g.fillStyle = 'rgba(87,200,255,0.13)';
    g.beginPath(); g.arc(0, 0, 47, 0, 6.29); g.fill(); g.stroke();
  }
  g.restore();

  // Name plate + player marker, always upright.
  g.save();
  g.translate(k.x, k.y);
  if (isPlayer) {
    const bob = Math.sin(now * 5) * 3;
    g.fillStyle = '#ffd23f';
    g.beginPath();
    g.moveTo(0, -58 + bob);
    g.lineTo(-11, -76 + bob);
    g.lineTo(11, -76 + bob);
    g.closePath(); g.fill();
    g.strokeStyle = 'rgba(10,16,26,0.6)';
    g.lineWidth = 2;
    g.stroke();
  }
  g.font = 'bold 16px "Trebuchet MS", Verdana, sans-serif';
  g.textAlign = 'center';
  g.lineWidth = 4;
  g.strokeStyle = 'rgba(8,14,24,0.8)';
  const label = `${k.place} ${k.name}`;
  g.strokeText(label, 0, -40);
  g.fillStyle = isPlayer ? '#ffd23f' : '#ffffff';
  g.fillText(label, 0, -40);
  if (k.item) {
    g.fillStyle = ITEMS[k.item].color;
    g.beginPath(); g.arc(34, -46, 12, 0, 6.29); g.fill();
    g.strokeStyle = 'rgba(8,14,24,0.8)';
    g.lineWidth = 2.5; g.stroke();
    g.fillStyle = '#16202e';
    g.font = 'bold 14px "Trebuchet MS", Verdana, sans-serif';
    g.fillText(ITEMS[k.item].icon, 34, -41);
  }
  g.restore();
}

export function drawParticles(g, particles) {
  for (const p of particles) {
    g.save();
    g.globalAlpha = Math.max(0, p.life / p.maxLife) * (p.alpha ?? 0.5);
    g.fillStyle = p.color;
    g.beginPath();
    g.arc(p.x, p.y, p.r, 0, 6.29);
    g.fill();
    g.restore();
  }
}

// ---- HUD ------------------------------------------------------------------

function panel(g, x, y, w, h) {
  g.fillStyle = 'rgba(8,18,32,0.72)';
  roundRect(g, x, y, w, h, 14); g.fill();
  g.strokeStyle = 'rgba(120,200,255,0.4)';
  g.lineWidth = 2;
  g.stroke();
}

function drawMinimap(g, game, x, y, w, h) {
  panel(g, x, y, w, h);
  const scale = Math.min((w - 24) / (BOUNDS.maxX - BOUNDS.minX), (h - 24) / (BOUNDS.maxY - BOUNDS.minY));
  const ox = x + (w - (BOUNDS.maxX - BOUNDS.minX) * scale) / 2;
  const oy = y + (h - (BOUNDS.maxY - BOUNDS.minY) * scale) / 2;
  const sx = (wx) => ox + (wx - BOUNDS.minX) * scale;
  const sy = (wy) => oy + (wy - BOUNDS.minY) * scale;
  g.beginPath();
  CENTRE.pts.forEach((p, i) => { if (i === 0) g.moveTo(sx(p.x), sy(p.y)); else g.lineTo(sx(p.x), sy(p.y)); });
  g.closePath();
  g.strokeStyle = 'rgba(255,255,255,0.85)';
  g.lineWidth = 5;
  g.lineJoin = 'round';
  g.stroke();
  g.strokeStyle = 'rgba(255,210,63,0.8)';
  g.lineWidth = 2.5;
  g.beginPath();
  g.moveTo(sx(SHORTCUT.ax), sy(SHORTCUT.ay));
  g.lineTo(sx(SHORTCUT.bx), sy(SHORTCUT.by));
  g.stroke();
  for (const k of game.karts) {
    g.fillStyle = k.body;
    g.beginPath(); g.arc(sx(k.x), sy(k.y), k.id === 0 ? 6 : 4.5, 0, 6.29); g.fill();
    g.strokeStyle = '#0a1626';
    g.lineWidth = 1.8;
    g.stroke();
  }
}

export function drawHud(g, game, W, H) {
  const player = game.karts[0];
  const now = game.now;
  g.textAlign = 'left';

  // Position + lap, top-left.
  panel(g, 18, 16, 252, 104);
  g.fillStyle = '#ffd23f';
  g.font = 'bold 58px "Trebuchet MS", Verdana, sans-serif';
  const suffix = ['st', 'nd', 'rd'][player.place - 1] || 'th';
  g.fillText(`${player.place}${suffix}`, 34, 76);
  g.fillStyle = '#ffffff';
  g.font = 'bold 27px "Trebuchet MS", Verdana, sans-serif';
  g.fillText(`LAP ${Math.min(player.lap, TOTAL_LAPS)}/${TOTAL_LAPS}`, 150, 58);
  g.fillStyle = '#9fd8ff';
  g.font = 'bold 19px "Trebuchet MS", Verdana, sans-serif';
  g.fillText(formatTime(game.raceTime), 150, 88);
  if (player.bestLap) {
    g.fillStyle = '#7ee2a8';
    g.font = 'bold 16px "Trebuchet MS", Verdana, sans-serif';
    g.fillText(`best ${formatTime(player.bestLap)}`, 34, 108);
  }

  // Standings, right side.
  const rows = game.standings;
  panel(g, W - 196, 16, 178, 34 + rows.length * 27);
  g.fillStyle = '#9fd8ff';
  g.font = 'bold 16px "Trebuchet MS", Verdana, sans-serif';
  g.fillText('STANDINGS', W - 178, 40);
  rows.forEach((k, i) => {
    const y = 66 + i * 27;
    g.fillStyle = k.body;
    roundRect(g, W - 178, y - 13, 16, 16, 4); g.fill();
    g.fillStyle = k.id === 0 ? '#ffd23f' : '#ffffff';
    g.font = `bold 18px "Trebuchet MS", Verdana, sans-serif`;
    g.fillText(`${i + 1}. ${k.name}`, W - 154, y);
    g.fillStyle = '#9fd8ff';
    g.font = 'bold 15px "Trebuchet MS", Verdana, sans-serif';
    g.textAlign = 'right';
    g.fillText(k.finished ? formatTime(k.finishTime) : `L${Math.min(k.lap, TOTAL_LAPS)}`, W - 30, y);
    g.textAlign = 'left';
  });

  // Item slot + speed, bottom-right.
  panel(g, W - 196, H - 148, 178, 130);
  g.fillStyle = '#9fd8ff';
  g.font = 'bold 15px "Trebuchet MS", Verdana, sans-serif';
  g.fillText('ITEM  [SPACE]', W - 178, H - 122);
  if (player.item) {
    const item = ITEMS[player.item];
    g.fillStyle = item.color;
    roundRect(g, W - 178, H - 112, 64, 56, 12); g.fill();
    g.fillStyle = '#16202e';
    g.font = 'bold 34px "Trebuchet MS", Verdana, sans-serif';
    g.textAlign = 'center';
    g.fillText(item.icon, W - 146, H - 74);
    g.textAlign = 'left';
    g.fillStyle = '#ffffff';
    g.font = 'bold 21px "Trebuchet MS", Verdana, sans-serif';
    g.fillText(item.label, W - 104, H - 86);
    g.fillStyle = '#9fd8ff';
    g.font = '15px "Trebuchet MS", Verdana, sans-serif';
    g.fillText(item.hint, W - 104, H - 64);
  } else {
    g.strokeStyle = 'rgba(255,255,255,0.35)';
    g.lineWidth = 2.5;
    g.setLineDash([7, 6]);
    roundRect(g, W - 178, H - 112, 64, 56, 12); g.stroke();
    g.setLineDash([]);
    g.fillStyle = '#9fd8ff';
    g.font = 'bold 18px "Trebuchet MS", Verdana, sans-serif';
    g.fillText('grab a ?', W - 104, H - 86);
    g.font = '15px "Trebuchet MS", Verdana, sans-serif';
    g.fillText('item box', W - 104, H - 64);
  }
  const kmh = Math.round(speedOf(player) * 0.42);
  g.fillStyle = now < player.boostUntil ? '#ffb03a' : '#ffffff';
  g.font = 'bold 30px "Trebuchet MS", Verdana, sans-serif';
  g.fillText(`${kmh}`, W - 178, H - 30);
  g.fillStyle = '#9fd8ff';
  g.font = 'bold 15px "Trebuchet MS", Verdana, sans-serif';
  g.fillText('km/h', W - 112, H - 30);
  if (player.driftCharge > 0.08) {
    g.fillStyle = 'rgba(255,255,255,0.22)';
    roundRect(g, W - 178, H - 22, 142, 8, 4); g.fill();
    g.fillStyle = player.driftCharge > 0.55 ? '#ffb03a' : '#57c8ff';
    roundRect(g, W - 178, H - 22, 142 * Math.min(1, player.driftCharge / 1.2), 8, 4); g.fill();
  }

  drawMinimap(g, game, 18, H - 168, 272, 150);

  // Centre message (lap calls, item hits, wrong way).
  if (game.message && now < game.messageUntil) {
    g.save();
    g.textAlign = 'center';
    g.font = 'bold 44px "Trebuchet MS", Verdana, sans-serif';
    g.lineWidth = 8;
    g.strokeStyle = 'rgba(8,14,24,0.85)';
    g.strokeText(game.message, W / 2, 104);
    g.fillStyle = game.messageColor || '#ffd23f';
    g.fillText(game.message, W / 2, 104);
    g.restore();
  }
  if (player.wrongWay && game.phase === 'race') {
    g.save();
    g.textAlign = 'center';
    g.font = 'bold 40px "Trebuchet MS", Verdana, sans-serif';
    g.fillStyle = '#ff5d47';
    g.lineWidth = 8;
    g.strokeStyle = 'rgba(8,14,24,0.85)';
    g.strokeText('⚠ WRONG WAY ⚠', W / 2, H - 60);
    g.fillText('⚠ WRONG WAY ⚠', W / 2, H - 60);
    g.restore();
  }
}

export function drawCountdown(g, game, W, H) {
  const t = game.countdown; // 3.99 .. 0
  const label = t > 0.6 ? String(Math.ceil(t - 0.6)) : 'GO!';
  g.save();
  g.textAlign = 'center';
  const scale = 1 + (t % 1) * 0.25;
  g.translate(W / 2, H / 2 - 170);
  g.scale(scale, scale);
  g.font = 'bold 104px "Trebuchet MS", Verdana, sans-serif';
  g.lineWidth = 16;
  g.strokeStyle = 'rgba(8,14,24,0.9)';
  g.strokeText(label, 0, 44);
  g.fillStyle = label === 'GO!' ? '#37d67a' : '#ffd23f';
  g.fillText(label, 0, 44);
  g.restore();
  // Start lights.
  const lit = t > 2.6 ? 1 : t > 1.6 ? 2 : 3;
  for (let i = 0; i < 3; i++) {
    g.fillStyle = 'rgba(8,18,32,0.8)';
    g.beginPath(); g.arc(W / 2 - 64 + i * 64, 84, 27, 0, 6.29); g.fill();
    g.fillStyle = label === 'GO!' ? '#37d67a' : (i < lit ? '#ff5d47' : '#3a4656');
    g.beginPath(); g.arc(W / 2 - 64 + i * 64, 84, 20, 0, 6.29); g.fill();
  }
}

export function drawTitle(g, game, W, H) {
  g.fillStyle = 'rgba(5,13,26,0.55)';
  g.fillRect(0, 0, W, H);
  g.save();
  g.textAlign = 'center';
  g.font = 'bold 76px "Trebuchet MS", Verdana, sans-serif';
  g.lineWidth = 12;
  g.strokeStyle = 'rgba(8,14,24,0.9)';
  g.strokeText('NEON HARBOR', W / 2, H * 0.30);
  g.fillStyle = '#ffd23f';
  g.fillText('NEON HARBOR', W / 2, H * 0.30);
  g.font = 'bold 54px "Trebuchet MS", Verdana, sans-serif';
  g.strokeText('KART GP', W / 2, H * 0.30 + 62);
  g.fillStyle = '#57c8ff';
  g.fillText('KART GP', W / 2, H * 0.30 + 62);
  g.font = 'bold 23px "Trebuchet MS", Verdana, sans-serif';
  g.fillStyle = '#ffffff';
  g.fillText('8 karts · 3 laps · items, drifts and a dock shortcut', W / 2, H * 0.30 + 112);
  g.font = '20px "Trebuchet MS", Verdana, sans-serif';
  g.fillStyle = '#cfe9ff';
  const lines = [
    'Drive:  W A S D  or  arrow keys        Drift: hold SHIFT while steering, release for mini-turbo',
    'Item:  SPACE        Pause: P        Mute: M        Restart: R',
    'Grab ? boxes for Turbo, Bubble, Oil and Seeker Spark. The pier shortcut is fast — and narrow.',
  ];
  lines.forEach((line, i) => g.fillText(line, W / 2, H * 0.58 + i * 32));
  // Start button (also clickable with the mouse).
  const bw = 300, bh = 66, bx = W / 2 - bw / 2, by = H * 0.58 + 118;
  const hover = game.mouse.x > bx && game.mouse.x < bx + bw && game.mouse.y > by && game.mouse.y < by + bh;
  g.fillStyle = hover ? '#37d67a' : '#29b473';
  roundRect(g, bx, by, bw, bh, 16); g.fill();
  g.strokeStyle = '#ffffff';
  g.lineWidth = 3;
  g.stroke();
  g.fillStyle = '#ffffff';
  g.font = 'bold 32px "Trebuchet MS", Verdana, sans-serif';
  g.fillText('▶  START RACE', W / 2, by + 44);
  game.startButton = { x: bx, y: by, w: bw, h: bh };
  g.restore();
}

export function drawFinish(g, game, W, H) {
  g.fillStyle = 'rgba(5,13,26,0.62)';
  g.fillRect(0, 0, W, H);
  const player = game.karts[0];
  g.save();
  g.textAlign = 'center';
  const headline = player.place === 1 ? '🏆 YOU WIN!' : `FINISHED ${player.place}${['st', 'nd', 'rd'][player.place - 1] || 'th'}`;
  g.font = 'bold 72px "Trebuchet MS", Verdana, sans-serif';
  g.lineWidth = 12;
  g.strokeStyle = 'rgba(8,14,24,0.9)';
  g.strokeText(headline, W / 2, H * 0.22);
  g.fillStyle = player.place === 1 ? '#ffd23f' : '#ffffff';
  g.fillText(headline, W / 2, H * 0.22);
  g.font = 'bold 24px "Trebuchet MS", Verdana, sans-serif';
  g.fillStyle = '#cfe9ff';
  g.fillText(`Your time ${formatTime(player.finishTime)}   ·   best lap ${formatTime(player.bestLap)}`, W / 2, H * 0.22 + 44);

  const rows = game.standings;
  const pw = 460, ph = 56 + rows.length * 40, px = W / 2 - pw / 2, py = H * 0.32;
  panel(g, px, py, pw, ph);
  rows.forEach((k, i) => {
    const y = py + 46 + i * 40;
    g.fillStyle = k.body;
    roundRect(g, px + 26, y - 17, 22, 22, 6); g.fill();
    g.textAlign = 'left';
    g.fillStyle = k.id === 0 ? '#ffd23f' : '#ffffff';
    g.font = 'bold 24px "Trebuchet MS", Verdana, sans-serif';
    g.fillText(`${i + 1}.  ${k.name}${i === 0 ? '  🏆' : ''}`, px + 62, y);
    g.textAlign = 'right';
    g.fillStyle = '#9fd8ff';
    g.font = 'bold 21px "Trebuchet MS", Verdana, sans-serif';
    g.fillText(k.finished ? formatTime(k.finishTime) : `lap ${Math.min(k.lap, TOTAL_LAPS)}`, px + pw - 28, y);
    g.textAlign = 'center';
  });
  const bw = 320, bh = 60, bx = W / 2 - bw / 2, by = py + ph + 26;
  const hover = game.mouse.x > bx && game.mouse.x < bx + bw && game.mouse.y > by && game.mouse.y < by + bh;
  g.fillStyle = hover ? '#37d67a' : '#29b473';
  roundRect(g, bx, by, bw, bh, 16); g.fill();
  g.strokeStyle = '#ffffff';
  g.lineWidth = 3;
  g.stroke();
  g.fillStyle = '#ffffff';
  g.font = 'bold 29px "Trebuchet MS", Verdana, sans-serif';
  g.fillText('↻  RACE AGAIN (R)', W / 2, by + 40);
  game.startButton = { x: bx, y: by, w: bw, h: bh };
  g.restore();
}

// Whole-frame render: camera follows the player with lookahead.
export function render(g, game, W, H) {
  const player = game.karts[0];
  const zoom = Math.max(0.62, Math.min(1.05, Math.min(W, H) / 860));
  const camX = player.x + player.vx * 0.32;
  const camY = player.y + player.vy * 0.32;
  const view = { x: camX - W / zoom / 2, y: camY - H / zoom / 2, w: W / zoom, h: H / zoom };

  g.save();
  g.scale(zoom, zoom);
  g.translate(-view.x, -view.y);
  drawWater(g, view, game.now);
  drawLandAndTrack(g, game.now);
  drawScenery(g, game.scenery, view);
  drawBoostPads(g, game.pads, game.now);
  drawItemBoxes(g, game.boxes, game.now);
  drawOilsAndSparks(g, game.items, game.now);
  drawParticles(g, game.particles);
  const byY = [...game.karts].sort((a, b) => a.y - b.y);
  for (const k of byY) drawKart(g, k, game.now, k.id === 0);
  g.restore();

  if (game.phase !== 'title') drawHud(g, game, W, H);
  if (game.phase === 'countdown') drawCountdown(g, game, W, H);
  if (game.phase === 'title') drawTitle(g, game, W, H);
  if (game.phase === 'finish') drawFinish(g, game, W, H);
  if (game.phase === 'paused') {
    g.fillStyle = 'rgba(5,13,26,0.55)';
    g.fillRect(0, 0, W, H);
    g.save();
    g.textAlign = 'center';
    g.font = 'bold 64px "Trebuchet MS", Verdana, sans-serif';
    g.fillStyle = '#ffffff';
    g.fillText('PAUSED', W / 2, H / 2);
    g.font = 'bold 24px "Trebuchet MS", Verdana, sans-serif';
    g.fillStyle = '#cfe9ff';
    g.fillText('Press P to resume · R to restart', W / 2, H / 2 + 48);
    g.restore();
  }
}

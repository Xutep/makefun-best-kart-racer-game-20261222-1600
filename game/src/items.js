// items.js — item boxes and the four items: Turbo (boost), Bubble (shield),
// Oil Slick (drop behind) and Seeker Spark (homes to the kart ahead, spins
// it exactly once unless a Bubble eats the hit).

export const ITEMS = {
  turbo:  { label: 'TURBO',  icon: '»', color: '#ffcf3f', hint: 'instant boost' },
  bubble: { label: 'BUBBLE', icon: '◎', color: '#57c8ff', hint: 'blocks one hit' },
  oil:    { label: 'OIL',    icon: '●', color: '#c9a7ff', hint: 'drop behind' },
  spark:  { label: 'SPARK',  icon: '✦', color: '#ff7ab0', hint: 'seeks ahead' },
};

// Comeback-weighted draw: leaders mostly get defence, the back of the pack
// gets the toys that close gaps.
export function drawItem(place, fieldSize, rnd = Math.random) {
  const back = (place - 1) / Math.max(1, fieldSize - 1); // 0 leader .. 1 last
  const table = [
    ['oil', 0.34 - back * 0.18],
    ['bubble', 0.30 - back * 0.10],
    ['turbo', 0.22 + back * 0.28],
    ['spark', 0.14 + back * 0.34],
  ];
  let roll = rnd() * table.reduce((s, [, w]) => s + w, 0);
  for (const [name, w] of table) { roll -= w; if (roll <= 0) return name; }
  return 'turbo';
}

export function makeItemState() {
  return { oils: [], sparks: [], popups: [] };
}

// Fire a kart's held item. Returns a short event string for sound/messages.
export function useItem(k, karts, state, now) {
  if (!k.item || k.finished) return null;
  const item = k.item;
  k.item = null;
  if (item === 'turbo') {
    k.boostUntil = Math.max(k.boostUntil, now + 1.7);
    return 'turbo';
  }
  if (item === 'bubble') {
    k.shieldUntil = now + 9;
    return 'bubble';
  }
  if (item === 'oil') {
    const bx = k.x - Math.cos(k.angle) * 46, by = k.y - Math.sin(k.angle) * 46;
    state.oils.push({ x: bx, y: by, owner: k.id, born: now, r: 30 });
    return 'oil';
  }
  if (item === 'spark') {
    // Target: the nearest kart ahead in the standings, else straight fire.
    const ahead = karts.filter((o) => o.id !== k.id && !o.finished && o.progress > k.progress)
      .sort((a, b) => a.progress - b.progress)[0];
    state.sparks.push({
      x: k.x + Math.cos(k.angle) * 34, y: k.y + Math.sin(k.angle) * 34,
      vx: Math.cos(k.angle) * 520, vy: Math.sin(k.angle) * 520,
      targetId: ahead ? ahead.id : -1, owner: k.id, born: now,
    });
    return 'spark';
  }
  return null;
}

// Advance oils, sparks and pickups; apply hits. `events` collects strings
// like "spin:3" / "blocked:1" / "pickup:0:turbo" for the shell to announce.
export function stepItems(state, karts, boxes, dt, now, events) {
  for (const box of boxes) {
    if (!box.active && now >= box.respawnAt) box.active = true;
    if (!box.active) continue;
    box.spin += dt * 2.4;
    for (const k of karts) {
      if (k.item || k.finished) continue;
      if (Math.hypot(k.x - box.x, k.y - box.y) < 42) {
        box.active = false;
        box.respawnAt = now + 6;
        k.item = drawItem(k.place, karts.length);
        events.push(`pickup:${k.id}:${k.item}`);
        state.popups.push({ x: box.x, y: box.y - 30, text: ITEMS[k.item].label, color: ITEMS[k.item].color, born: now });
        break;
      }
    }
  }

  state.oils = state.oils.filter((oil) => now - oil.born < 26);
  for (const oil of state.oils) {
    for (const k of karts) {
      if (k.finished || now < k.spinUntil) continue;
      if (oil.owner === k.id && now - oil.born < 1.2) continue;
      if (Math.hypot(k.x - oil.x, k.y - oil.y) < oil.r + 16) {
        if (now < k.shieldUntil) {
          k.shieldUntil = 0;
          oil.born = -999; // consumed by the bubble
          events.push(`blocked:${k.id}`);
        } else {
          k.spinUntil = now + 1.15;
          k.spinDir = (k.id % 2 ? 1 : -1);
          oil.born = -999;
          events.push(`spin:${k.id}`);
        }
      }
    }
  }
  state.oils = state.oils.filter((oil) => oil.born > -100);

  const liveSparks = [];
  for (const s of state.sparks) {
    const target = karts.find((k) => k.id === s.targetId);
    if (target && !target.finished) {
      const want = Math.atan2(target.y - s.y, target.x - s.x);
      const cur = Math.atan2(s.vy, s.vx);
      let d = want - cur;
      while (d > Math.PI) d -= Math.PI * 2;
      while (d < -Math.PI) d += Math.PI * 2;
      const turn = Math.max(-3.4 * dt, Math.min(3.4 * dt, d));
      const sp = Math.min(760, Math.hypot(s.vx, s.vy) + 420 * dt);
      s.vx = Math.cos(cur + turn) * sp;
      s.vy = Math.sin(cur + turn) * sp;
    }
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    let dead = now - s.born > 6;
    for (const k of karts) {
      if (dead || k.id === s.owner || k.finished || now < k.spinUntil) continue;
      if (Math.hypot(k.x - s.x, k.y - s.y) < 40) {
        if (now < k.shieldUntil) {
          k.shieldUntil = 0;
          events.push(`blocked:${k.id}`);
        } else {
          k.spinUntil = now + 1.3;
          k.spinDir = (k.id % 2 ? -1 : 1);
          events.push(`spin:${k.id}`);
        }
        dead = true;
      }
    }
    if (!dead) liveSparks.push(s);
  }
  state.sparks = liveSparks;
  state.popups = state.popups.filter((p) => now - p.born < 1.4);
}

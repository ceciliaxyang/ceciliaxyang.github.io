/* The start screen's shuffle: hands mixing the face-down tiles, as in Mahjong Coach (its landing shuffle,
   pushShuffle in mahjong-coach/js/deal-anim.js, ported here to the table picture).

   A hand presses on a group of neighbouring tiles and shoves it a short way (a couple of tile-widths, turning it a
   little); any tile in its way is pushed aside, and pushes the tiles it meets in turn. Pushes start every so often
   in different parts of the pile, overlapping in time (at most three at once). Tiles only ever slide along the
   table: each is a solid rectangle at its own angle (its face, swept along its 3D side) and none ever overlaps
   another. If the tiles ahead are jammed, the hand moves on less (or waits) rather than squeezing them. Pushed tiles
   keep the angle they lie at, and once the mixing has loosened the pile, hands gather the stray tiles at its edge
   back in, so it keeps its size.

   Works in the picture's own units. pieces: [{ x, y, rot, hw, hh }] (the middle of each face, its half size before
   turning, its angle in degrees); draw(p) puts a piece where it now is; side: the [x, y] its 3D side runs along.
   pushShuffle(...) runs until stop(), which ends it at once (the tiles stay where they are). */
function pushShuffle(pieces, draw, side, w) {
  const n = pieces.length, GAP = 0.4, EPS = 0.01;   // room kept clear between tiles; rounding tolerance
  const [vx, vy] = side, vl = Math.hypot(vx, vy) || 1;
  // a tile's footprint: its face, swept along its side. Its reach along an axis (ux, uy): the face's half extent
  // plus half the side's (the middle shifts by the other half, the same for every tile, so it cancels out)
  const sx = -vy / vl, sy = vx / vl;   // the axis across the side's sweep
  // each tile's cos and sin, worked out again only when it has turned
  const trig = (p) => { if (p._r !== p.rot) { const r = (p.rot * Math.PI) / 180; p._r = p.rot; p._c = Math.cos(r); p._s = Math.sin(r); } return p; };
  const ext = (p, ux, uy) => (p.hw + GAP / 2) * Math.abs(p._c * ux + p._s * uy) +
    (p.hh + GAP / 2) * Math.abs(-p._s * ux + p._c * uy) + Math.abs(vx * ux + vy * uy) / 2;
  const AX = new Float64Array(10);   // the five axes to test two tiles on: each one's sides, and the sweep's
  const fillAxes = (a, b) => { AX[0] = a._c; AX[1] = a._s; AX[2] = -a._s; AX[3] = a._c; AX[4] = b._c; AX[5] = b._s; AX[6] = -b._s; AX[7] = b._c; AX[8] = sx; AX[9] = sy; };
  const cx = pieces.reduce((m, p) => m + p.x, 0) / n, cy = pieces.reduce((m, p) => m + p.y, 0) / n;
  const rx = Math.max(...pieces.map(p => Math.abs(p.x - cx))), ry = Math.max(...pieces.map(p => Math.abs(p.y - cy)));
  const pile = { cx, cy, rx, ry, w };
  const norm = (g) => Math.hypot((g.x - pile.cx) / pile.rx, (g.y - pile.cy) / pile.ry);
  const spread = () => pieces.reduce((m, g) => m + norm(g), 0) / n;
  const spread0 = spread();
  const edge0 = Math.max(...pieces.map(norm));   // the pile's edge as it started

  /* how far b must move to be clear of a ({ x, y }), or null if they don't touch (separating-axis test) */
  function overlap(a, b) {
    trig(a); trig(b); fillAxes(a, b);
    const dx = b.x - a.x, dy = b.y - a.y;
    let best = Infinity, bx = 0, by = 0;
    for (let k = 0; k < 10; k += 2) {
      const ux = AX[k], uy = AX[k + 1], d = dx * ux + dy * uy, o = ext(a, ux, uy) + ext(b, ux, uy) - Math.abs(d);
      if (o <= EPS) return null;   // touching (or a rounding error's worth) is fine
      if (o < best) { best = o; const sg = d < 0 ? -1 : 1, q = o + EPS; bx = ux * q * sg; by = uy * q * sg; }
    }
    return { x: bx, y: by };
  }
  const near = (a, b) => Math.abs(a.x - b.x) < w * 2.5 && Math.abs(a.y - b.y) < w * 2.5;
  // tiles bucketed by where they lie, so each one only checks the tiles around it instead of all of them
  const CELL = w * 2.5;
  const cellX = (g) => Math.floor(g.x / CELL) + 512, cellY = (g) => Math.floor(g.y / CELL) + 512;
  function buckets() {
    const m = new Map();
    for (let i = 0; i < n; i++) { const k = cellX(pieces[i]) * 1024 + cellY(pieces[i]), b = m.get(k); if (b) b.push(i); else m.set(k, [i]); }
    return m;
  }
  function around(m, g) {
    const x = cellX(g), y = cellY(g), out = [];
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) { const b = m.get((x + dx) * 1024 + y + dy); if (b) for (const i of b) out.push(i); }
    return out;
  }
  /* how far b must move along (ux, uy) to be clear of a, or Infinity if moving that way can't clear it */
  function along(a, b, ux, uy) {
    trig(a); trig(b); fillAxes(a, b);
    const dx = b.x - a.x, dy = b.y - a.y;
    let best = Infinity;
    for (let k = 0; k < 10; k += 2) {
      const ax = AX[k], ay = AX[k + 1], d = dx * ax + dy * ay, o = ext(a, ax, ay) + ext(b, ax, ay) - Math.abs(d);
      const rate = (ux * ax + uy * ay) * (d < 0 ? -1 : 1);   // how fast moving along u opens this gap
      if (rate > 0.05) best = Math.min(best, (o + EPS) / rate);
    }
    return best;
  }

  /* push every overlapping tile clear. Pushes travel outward from the hand: tiles under it never give way, and
     between two loose tiles the one further from the hand (in steps of touching tiles) gives way. Returns true
     once nothing overlaps. Only tiles that have just moved can overlap anything (the pile was clear before), so
     each pass checks just those against their neighbours: with 144 tiles, checking every pair would take too long
     on a phone. */
  function settle(held, dirOf, start = held) {
    let dirty = new Set(start), depth = null;
    for (let pass = 0; pass < 30; pass++) {
      const cells = buckets();
      // how far each tile is from the hand, in steps of touching tiles (worked out again every few passes)
      if (pass % 4 === 0) {
      depth = new Array(n).fill(Infinity); const queue = [...held];
      held.forEach((i) => { depth[i] = 0; });
      for (let q = 0; q < queue.length; q++) {
        const i = queue[q];
        for (const j of around(cells, pieces[i])) {
          if (depth[j] !== Infinity || !near(pieces[i], pieces[j]) || !overlap(pieces[i], pieces[j])) continue;
          depth[j] = depth[i] + 1; queue.push(j);
        }
      }
      }
      const next = new Set(), seen = new Set();
      for (const d of [...dirty].sort((x, y) => x - y)) for (const k of around(cells, pieces[d])) {
        if (k === d) continue;
        const i = Math.min(d, k), j = Math.max(d, k), key = i * n + j;
        if (seen.has(key) || (held.has(i) && held.has(j))) continue;
        seen.add(key);
        const a = pieces[i], b = pieces[j];
        if (!near(a, b)) continue;
        const m = overlap(a, b);
        if (!m) continue;
        next.add(i); next.add(j);
        // a tile the hand's group runs into is pushed on the way the hand is going (as a palm shoves it), so it
        // can't get wedged between two of the group's tiles; tiles further on are pushed the shortest way clear
        const hi = held.has(i), hj = held.has(j);
        if (hi || hj) {
          const [h, l] = hi ? [a, b] : [b, a];
          const [ux, uy] = dirOf(hi ? i : j);
          const t = along(h, l, ux, uy);
          if (t < w * 3) { l.x += ux * t; l.y += uy * t; continue; }
        }
        if (depth[i] < depth[j]) { b.x += m.x; b.y += m.y; }
        else if (depth[j] < depth[i]) { a.x -= m.x; a.y -= m.y; }
        else { a.x -= m.x / 2; a.y -= m.y / 2; b.x += m.x / 2; b.y += m.y / 2; }
      }
      if (!next.size) return true;
      dirty = next;
    }
    return false;
  }
  const snap = () => pieces.map((g) => [g.x, g.y, g.rot]);
  // the heap was laid out by the faces alone: first nudge apart any tiles whose sides touch a neighbour
  settle(new Set(), () => [0, 0], pieces.keys());
  pieces.forEach((g) => draw(g, g));
  const restore = (st) => st.forEach(([x, y, rot], i) => Object.assign(pieces[i], { x, y, rot }));

  /* A new hand: where it presses, which tiles move with it, and which way. Avoids tiles another hand is already
     moving, and keeps a little away from the other hands. Returns null if there's no room for one right now. */
  function newHand(busy, others) {
    let a0, hand, tang, dist;
    const spin = (Math.random() - 0.5) * 30;
    // which way the pile as a whole has drifted, and any tile that has strayed past its edge
    const free = [...pieces.keys()].filter((i) => !busy.has(i));
    const mx = pieces.reduce((m, g) => m + g.x, 0) / n - pile.cx, my = pieces.reduce((m, g) => m + g.y, 0) / n - pile.cy;
    const drift = Math.hypot(mx, my);
    const strays = free.filter((i) => norm(pieces[i]) > edge0 * 1.02).sort((i, j) => norm(pieces[j]) - norm(pieces[i]));
    for (let attempt = 0; attempt < 6; attempt++) {
      if (strays.length && attempt < 3) {
        // a stray first: brought straight back inside the pile's edge
        const out = pieces[strays[Math.min(attempt, strays.length - 1)]];
        hand = { x: out.x, y: out.y };
        tang = Math.atan2(pile.cy - out.y, pile.cx - out.x) + (Math.random() - 0.5) * 0.3;
        dist = Math.min(4, Math.max(1.8, (norm(out) - edge0 * 0.8) * Math.min(pile.rx, pile.ry) / w)) * w;
      } else if (drift > w * 0.4) {
        // the pile has drifted one way: tiles on that side are pushed back towards the middle
        const ux = mx / drift, uy = my / drift;
        const sideTiles = free.slice().sort((i, j) => ((pieces[j].x - pile.cx) * ux + (pieces[j].y - pile.cy) * uy) - ((pieces[i].x - pile.cx) * ux + (pieces[i].y - pile.cy) * uy));
        const g = pieces[sideTiles[Math.floor(Math.random() * Math.min(6, sideTiles.length))]];
        if (!g) return null;
        hand = { x: g.x, y: g.y };
        tang = Math.atan2(-uy, -ux) + (Math.random() - 0.5) * 0.5;
        dist = (2 + Math.random()) * w;
      } else if (spread() > spread0 * 1.04 && Math.random() < 0.75) {
        // gathering: once the mixing has loosened the pile, a hand sweeps stray tiles at its edge back in
        const out = pieces.filter((g, i) => !busy.has(i)).sort((a, b) => norm(b) - norm(a))[Math.floor(Math.random() * 4)];
        if (!out) return null;
        hand = { x: out.x, y: out.y };
        tang = Math.atan2(pile.cy - out.y, pile.cx - out.x) + (Math.random() - 0.5) * 0.5;
        dist = Math.min(4, Math.max(1.6, (norm(out) - 0.5) * 5)) * w;
      } else {
        // mixing: a spot in the pile, a group pushed a couple of tile-widths, mostly round the pile (nearer the
        // edge, a little more inward)
        a0 = Math.random() * Math.PI * 2;
        const rr = 0.2 + Math.random() * 0.6;
        hand = { x: pile.cx + Math.cos(a0) * rr * pile.rx, y: pile.cy + Math.sin(a0) * rr * pile.ry };
        const turn = (Math.random() < 0.5 ? 1 : -1) * (Math.PI / 2) * (1.15 - rr) + (Math.random() - 0.5) * 0.6;
        // from straight in (0) to round the pile (±90°); if the pile has drawn in tighter than it started, from
        // straight out instead, so it keeps its size both ways
        tang = a0 + (spread() < spread0 * 0.94 ? 0 : Math.PI) + turn;
        if (drift > w * 0.15) {
          // lean the push against any drift, so mixing never carries the pile off one way
          const lean = Math.min(1.2, drift / w);
          const ux = Math.cos(tang) - (mx / drift) * lean, uy = Math.sin(tang) - (my / drift) * lean;
          tang = Math.atan2(uy, ux);
        }
        dist = (1.8 + Math.random() * 1.4) * w;
      }
      if (others.every((o) => Math.hypot(o.x - hand.x, o.y - hand.y) > w * 5)) break;
      if (attempt === 5) return null;
    }
    // everything under the palm moves with it: the few tiles nearest the hand, plus any tile that sits among them
    // (otherwise one left behind in the middle of the group would be squeezed from both sides)
    const byDist = [...pieces.keys()].filter((i) => !busy.has(i))
      .sort((i, j) => Math.hypot(pieces[i].x - hand.x, pieces[i].y - hand.y) - Math.hypot(pieces[j].x - hand.x, pieces[j].y - hand.y));
    let group = byDist.slice(0, 4 + Math.floor(Math.random() * 4));
    for (let grew = true; grew;) {
      const gx0 = group.reduce((m, i) => m + pieces[i].x, 0) / group.length, gy0 = group.reduce((m, i) => m + pieces[i].y, 0) / group.length;
      const reach = Math.max(...group.map((i) => Math.hypot(pieces[i].x - gx0, pieces[i].y - gy0))) + w * 0.6;
      const more = byDist.filter((i) => !group.includes(i) && Math.hypot(pieces[i].x - gx0, pieces[i].y - gy0) < reach);
      grew = more.length > 0 && group.length < 12;
      if (grew) group = group.concat(more).slice(0, 12);
    }
    const k = group.length;
    const from = group.map((i) => ({ x: pieces[i].x, y: pieces[i].y, rot: pieces[i].rot }));
    const gx = from.reduce((m, f) => m + f.x, 0) / k, gy = from.reduce((m, f) => m + f.y, 0) / k;
    const dur = 650 + Math.random() * 250;
    return {
      x: hand.x, y: hand.y, group, dir: [Math.cos(tang), Math.sin(tang)], dur, age: 0, done: 0,
      // the group moves as one piece: along the push, turning a little about its middle
      place(e) {
        const ph = (spin * e * Math.PI) / 180, c = Math.cos(ph), sn = Math.sin(ph);
        const ox = Math.cos(tang) * dist * e, oy = Math.sin(tang) * dist * e;
        group.forEach((gi, m) => {
          const dx = from[m].x - gx, dy = from[m].y - gy;
          Object.assign(pieces[gi], { x: gx + dx * c - dy * sn + ox, y: gy + dx * sn + dy * c + oy, rot: from[m].rot + spin * e });
        });
      },
    };
  }

  // Several hands at once: a new push starts every so often, often before the last has finished (at most three
  // going at a time). Every frame each hand moves on as far as it can without squeezing any tile, so if two
  // groups would run into each other, one of them simply waits.
  const hands = [];
  let running = true, nextStart = performance.now() + 350, raf = 0;
  let state = snap();
  const ease = (p) => (p < 0.5 ? 2 * p * p : 1 - (-2 * p + 2) ** 2 / 2);
  // a tile shoved aside by a group glides the last bit of the way (about 30ms) instead of snapping; tiles under a
  // hand are drawn exactly where they are, so the pushing itself stays crisp
  const shown = pieces.map((g) => ({ x: g.x, y: g.y, rot: g.rot }));
  const paint = (dt, held) => {
    const k = 1 - Math.exp(-dt / 30);
    pieces.forEach((g, i) => {
      const d = shown[i], ex = g.x - d.x, ey = g.y - d.y, er = g.rot - d.rot;
      if (held.has(i) || (Math.abs(ex) < 0.02 && Math.abs(ey) < 0.02 && Math.abs(er) < 0.05)) {
        if (d.x !== g.x || d.y !== g.y || d.rot !== g.rot) { Object.assign(d, { x: g.x, y: g.y, rot: g.rot }); draw(g, d); }
        return;
      }
      d.x += ex * k; d.y += ey * k; d.rot += er * k;
      draw(g, d);
    });
  };
  let last = performance.now();
  const shuffleList = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const frame = (now) => {
    if (!running) return;
    const dt = Math.min(50, now - last);   // a long pause (a background tab) doesn't turn into one big step
    last = now;
    if (now >= nextStart && hands.length < 3) {
      const busy = new Set(hands.flatMap((h) => h.group));
      const h = newHand(busy, hands);
      if (h) hands.push(h);
      nextStart = now + 280 + Math.random() * 420;
    }
    const owner = new Map();
    hands.forEach((h) => h.group.forEach((i) => owner.set(i, h)));
    const held = new Set(owner.keys());
    const dirOf = (i) => owner.get(i).dir;
    for (const h of shuffleList(hands.slice())) {
      // the push keeps to its own clock. If it was held up, it catches up at no more than three times its fastest
      // pace, so it hurries rather than jumps. It tries all the way, then half, then a quarter; if even that would
      // squeeze a tile it waits this frame. Once this frame has used its share of time, the hands left wait for the
      // next one, so a frame never stalls
      h.age += dt;
      const e = ease(Math.min(1, h.age / h.dur)), target = Math.min(e, h.done + (6 * dt) / h.dur);
      for (const tryE of performance.now() - now > 10 ? [] : [target, h.done + (target - h.done) / 2, h.done + (target - h.done) / 4]) {
        restore(state);
        h.place(tryE);
        // two hands' groups can't push each other: if this one would touch another's, it waits
        const blocked = h.group.some((i) => hands.some((o) => o !== h && o.group.some((j) => near(pieces[i], pieces[j]) && overlap(pieces[i], pieces[j]))));
        if (!blocked && settle(held, dirOf)) { h.done = tryE; state = snap(); break; }
      }
      restore(state);
      if (h.done >= 0.999 || h.age > h.dur * 1.6) h.over = true;   // there, or held up long enough to leave it
    }
    for (let q = hands.length - 1; q >= 0; q--) if (hands[q].over) hands.splice(q, 1);
    paint(dt, held);
    raf = requestAnimationFrame(frame);
  };
  raf = requestAnimationFrame(frame);
  // Get started: the mixing stops where it is (the picture then glides the tiles on to the first step's heap)
  return { stop: () => { running = false; cancelAnimationFrame(raf); } };
}

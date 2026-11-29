/* The top-down table picture. It shows the table for any step and sub-step, and moves smoothly between them.
   Tiles use Mahjong Coach's colours: jade-green backs with a light rim along the top, ivory faces with the real
   tile art (js/tiles.js). Every tile shows its edge the same way, below it, as seen from the dealer's seat.
   The dealer (East) sits at the bottom. Walls have 18 stacks; index 0 is that player's leftmost stack, and going
   clockwise round the table means a lower index.

   How it moves, so it reads as one continuous scene rather than a slideshow:
   - The 72 stacks are the same objects from start to finish. They sit in a block, get mixed, gather into each
     player's pile, line up into rows and push together into the walls, gliding from place to place.
   - Dealt tiles fly from the wall stack they came from into the hand; replacements fly from the back of the wall.
   - Everything else (dice, the counting marker, the dealer's token, labels) carries a key: a piece with the same
     key as one already showing glides to its new place, a new one fades in (or flies in from where it came from),
     and one that's gone fades out. */

const TABLE = (() => {
  const W = 11, C = 170, NS = 'http://www.w3.org/2000/svg';
  const OUT = [[0, 28], [28, 0], [0, -28], [-28, 0]];           // walls sit back while being built (clear of the pile)
  // At the split, the long piece slides back toward its own left end, which runs free past the corner (the right
  // end touches the next wall, so nothing can slide that way without overlapping it)
  const TO_LEFT_END = [[-10, 0], [0, 10], [10, 0], [0, -10]];   // a clear gap at the split
  const HAND = [0, 1, 2, 10, 11, 12, 13, 21, 22, 22, 27, 31, 31, 33];   // a sample hand, face up in front of the dealer
  const FLOWERS = [34];                                          // the example: only the dealer draws a flower, just the one
  // play: whose turns are shown after the dealer's discard, what each discards, and where (in front of each player)
  const TURNS = [1, 2, 3], PLAYED = [8, 19, 29];
  const DISCARD_AT = [[C, C + 44], [C + 44, C], [C, C - 44], [C - 44, C]];

  // Tiles are 2:3, like Mahjong Coach's. In a wall they lie face down with the short side along the wall, so from
  // above each stack is a narrow rectangle running toward the middle of the table.
  const LONG = 15;                                              // a tile's long side (its short side is W - 1 = 10)
  // The walls meet in a pinwheel (a # shape), as at a real table. The inside of the square is IN to IN2; each wall
  // is 18 stacks long (198): one end touches the next wall's inside edge, the other runs past the corner.
  const IN = 87, IN2 = 253, LEN = 18 * W;
  // Seen from a little in front, each stack shows its top face and, below it, the sides of its two tiles
  // (a green back and an ivory body each, T thick), so you can see the wall is 2 high.
  const T = 4.6, G = T / 3;                                    // a tile's thickness, and its green back's share (1/3; the white body the other 2/3)
  function stackRect(seat, i) {                                 // one stack's top face: x, y, width, height
    if (seat === 0) return [IN2 - LEN + i * W, IN2, W - 1, LONG];                    // bottom: East
    if (seat === 1) return [IN2, IN + LEN - (i + 1) * W, LONG, W - 1];               // right: South
    if (seat === 2) return [IN + LEN - (i + 1) * W, IN - LONG - 2 * T, W - 1, LONG]; // top: West
    return [IN - LONG, IN2 - LEN + i * W, LONG, W - 1];                              // left: North
  }
  /* THE PROJECTION. Every solid thing on the table (wall stacks, loose tiles, hands, discards, dice) is a block, drawn
     the same way, as if from one seat: its top face where it lies, and its height running from the top toward its
     base along E (down the page and a little to the right). So every block shows the faces that look that way, its
     near side and its right-hand side, and only those, however it's turned. */
  const E = [.5, 1];
  const turnVec = ([x, y], deg) => { const a = deg * Math.PI / 180, c = Math.cos(a), n = Math.sin(a); return [x * c - y * n, x * n + y * c]; };
  const rectPts = (x, y, w, h) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];   // clockwise on the page
  const pt = (q, e, z) => `${(q[0] + e[0] * z).toFixed(2)},${(q[1] + e[1] * z).toFixed(2)}`;
  // colours for a block's sides (the first of each pair; the second is kept for a darker right-hand face)
  const GREEN = ['#0b5a43', '#084534'], IVORY = ['#e9e8e0', '#d6d5cc'], IVORY_UP = ['#d9d8ce', '#c6c5bb'];   // (the old sides: see WHITE_SIDE etc. below)
  const RR = 1.8;                                               // how round a tile's corners are
  // A block's body: its rounded top outline swept down along E, as one rounded shape, so its sides meet its top
  // exactly and every corner, top and bottom, is round. bands are its layers down from the top, [from, to, colours,
  // class], each drawn as the sweep from one depth to the next (deepest first, so the nearer layers sit over it).
  // r: how far the piece will be turned, so its height still runs along E on the page.
  function hull(ps) {                                           // convex hull, clockwise on the page
    const p = ps.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]), cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
    const lo = [], up = [];
    for (const q of p) { while (lo.length > 1 && cr(lo[lo.length - 2], lo[lo.length - 1], q) <= 1e-9) lo.pop(); lo.push(q); }
    for (const q of p.reverse()) { while (up.length > 1 && cr(up[up.length - 2], up[up.length - 1], q) <= 1e-9) up.pop(); up.push(q); }
    const out = lo.slice(0, -1).concat(up.slice(0, -1));
    // make it run clockwise on the page (y down): a positive shoelace sum
    const area = out.reduce((a, q, i) => { const nq = out[(i + 1) % out.length]; return a + q[0] * nq[1] - nq[0] * q[1]; }, 0);
    return area > 0 ? out : out.reverse();
  }
  function roundHull(centres, rr) {                             // the hull of circles of radius rr at these centres
    const h = hull(centres), n = h.length, f = v => v.toFixed(2);
    if (n < 2) return '';
    const N = h.map((a, i) => { const b = h[(i + 1) % n], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1; return [dy / l, -dx / l]; });
    let d = `M${f(h[0][0] + rr * N[n - 1][0])},${f(h[0][1] + rr * N[n - 1][1])}`;
    for (let i = 0; i < n; i++) {
      const a = h[i], b = h[(i + 1) % n], nn = N[i], nx = N[(i + 1) % n];
      d += `A${rr},${rr} 0 0 1 ${f(a[0] + rr * nn[0])},${f(a[1] + rr * nn[1])}L${f(b[0] + rr * nn[0])},${f(b[1] + rr * nn[1])}`;
    }
    return d + 'Z';
  }
  // stroke: an outline round each layer (the dice keep one; tiles, as in Mahjong Coach, have none)
  function body(x, y, w, h, rr, bands, r = 0, stroke = null) {
    const e = turnVec(E, -r), cs = z => [[x + rr, y + rr], [x + w - rr, y + rr], [x + w - rr, y + h - rr], [x + rr, y + h - rr]].map(([a, b]) => [a + e[0] * z, b + e[1] * z]);
    return bands.slice().reverse().map(([z0, z1, col, cls]) =>
      `<path${cls ? ` class="${cls}"` : ''} d="${roundHull(cs(z0).concat(cs(z1)), rr)}" fill="${col[0]}"${stroke ? ` stroke="${stroke}" stroke-width=".3"` : ''}/>`).join('');
  }
  /* The tiles' sides, as Mahjong Coach draws them: no outline; a face-up tile shows its white body (2/3 of its
     thickness) then its green back layer (1/3) with a thin dark rim at the bottom, a face-down one its green back
     on top then the white body, with a light grey rim. Under every tile a soft shadow (two faint layers, a little
     past its bottom edge: like Coach's blurred one, without the cost of blurring 144 tiles). */
  const WHITE_SIDE = ['#dcdcd6'], GREEN_UP = ['#18744f'], RIM_UP = ['#0a4a33'], GREEN_DOWN = ['#0b5a40'], RIM_DOWN = ['#c2c2ba'];
  const RIM = .4, shadow = (z, cls = '') => [[RIM + z * .5, z + RIM + 1.4, ['rgba(0,0,0,.06)'], cls], [RIM + z * .5, z + RIM + 2.8, ['rgba(0,0,0,.035)'], cls]];
  // the layers of a 2-high stack, face down (green back, ivory body, twice: t2 is the top tile, t1 the bottom one)
  const STACK2 = [[0, G, GREEN_DOWN, 't2'], [G, T, WHITE_SIDE, 't2'], [T, T + G, GREEN_DOWN, 't1'], [T + G, 2 * T, WHITE_SIDE, 't1'], [2 * T, 2 * T + RIM, RIM_DOWN, 't1'], ...shadow(2 * T, 't1')];
  // a faded wall (not the one being broken) in solid pale colours: see-through stacks would show each other's
  // hidden sides
  // a face-up tile (the starting screen, before the tiles flip): its ivory body on top, its green back underneath
  const STACK1_UP = [[T, 2 * T - G, WHITE_SIDE, 't1'], [2 * T - G, 2 * T, GREEN_UP, 't1'], [2 * T, 2 * T + RIM, RIM_UP, 't1'], ...shadow(2 * T, 't1')];
  const PALE_GREEN = ['#bcd3ca'], PALE_IVORY = ['#f1f0ec'];
  const STACK2_PALE = [[0, G, PALE_GREEN, 't2'], [G, T, PALE_IVORY, 't2'], [T, T + G, PALE_GREEN, 't1'], [T + G, 2 * T, PALE_IVORY, 't1'], [2 * T, 2 * T + RIM, ['#e2e1db'], 't1']];
  const thick = (w, h) => T * Math.min(w, h) / 10;              // a tile's thickness goes with its size
  const down1 = t => [[0, t * G / T, GREEN_DOWN, ''], [t * G / T, t, WHITE_SIDE, ''], [t, t + RIM, RIM_DOWN, ''], ...shadow(t)];          // one tile, face down
  const up1 = t => [[0, t - t * G / T, WHITE_SIDE, ''], [t - t * G / T, t, GREEN_UP, ''], [t, t + RIM, RIM_UP, ''], ...shadow(t)]; // one tile, face up
  // a green back's top: the jade, a soft sheen fading down from its top edge, and a faint catch of light along that edge
  const jadeTop = (x, y, w, h, cls = '') => `<rect class="face${cls}" x="${x}" y="${y}" width="${w}" height="${h}" rx="${RR}" fill="url(#jade)"/>` +
    `<rect x="${x + .5}" y="${y + .5}" width="${w - 1}" height="${(h * .42).toFixed(2)}" rx="${RR - .5}" fill="url(#gleam)"/>` +
    `<rect x="${x + 1.4}" y="${y + .35}" width="${w - 2.8}" height=".35" rx=".18" fill="rgba(190,245,220,.16)"/>`;
  // a wall stack: its sides (filled in by render, which knows how the stack is turned) and its top. A single tile
  // ("single") hides the top tile's layers and its top drops one tile along E.
  const stack = (x, y, w, h, extra = '') => `<g ${extra}><g class="sd"></g><g class="fc">${jadeTop(x, y, w, h)}</g></g>`;
  // one loose tile of the top layer, drawn around (0, 0); once it sits on its stack only its top shows (the stack
  // underneath draws the sides)
  const tile = (w, h, r = 0, topOnly = false, up = null) => `<g class="stk single-tile"${up === null ? '' : ` style="--d: ${flipDelay(up)}s"`}>` +
    `${topOnly ? '' : body(-w / 2, -h / 2, w, h, RR, down1(T), r)}${topOnly || up === null ? '' : `<g class="up">${body(-w / 2, -h / 2, w, h, RR, up1(T), r)}</g>`}` +
    `<g class="fc">${jadeTop(-w / 2, -h / 2, w, h)}${up === null ? '' : upTop(-w / 2, -h / 2, w, h, KINDS[up])}</g></g>`;
  /* The starting screen shows the tiles face up first, then they flip face down. KINDS: a whole set (4 of each of
     the 34 tiles and the 8 flowers), mixed up, one for each of the 144 tiles (0–71 the stacks' bottom tiles, 72–143
     the top layer). upTop: a tile's face-up top, laid over its green back until it flips (its art turned to run
     along the tile). Each tile flips a moment after the one before, in a random order, over a second and a half. */
  const KINDS = (() => {
    const a = []; for (let k = 0; k < 34; k++) a.push(k, k, k, k); for (let k = 34; k < 42; k++) a.push(k);
    const rnd = rng(42); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  })();
  const FLIP_ORDER = (() => {                                   // each tile's own turn to flip, in a random order
    const a = [...Array(144).keys()], rnd = rng(9);
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  })();
  const flipDelay = n => (FLIP_ORDER[n] / 143 * 1.5).toFixed(2);   // spread over 1.5s
  // a face-up tile's top, as Mahjong Coach draws it: white fading to porcelain, with a faint hairline just inside its
  // edge (Coach's inset 1px at 5% black: about a 36th of a tile's width)
  const ivoryTop = (x, y, w, h) => { const hw = Math.min(w, h) / 36 / 2;
    return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${RR}" fill="url(#ivory)"/>` +
      `<rect x="${(x + hw).toFixed(2)}" y="${(y + hw).toFixed(2)}" width="${(w - 2 * hw).toFixed(2)}" height="${(h - 2 * hw).toFixed(2)}" rx="${(RR - hw).toFixed(2)}" fill="none" stroke="rgba(0,0,0,.05)" stroke-width="${(2 * hw).toFixed(2)}"/>`; };
  const upTop = (x, y, w, h, k) => {
    const turn = w > h ? -90 : 0, aw = turn ? h : w, ah = turn ? w : h;
    return `<g class="up">${ivoryTop(x, y, w, h)}` +
      `<g transform="translate(${x + w / 2} ${y + h / 2}) rotate(${turn})"><svg x="${-aw * .44}" y="${-ah * .42}" width="${aw * .88}" height="${ah * .84}" viewBox="0 0 60 80">${faceBody(k)}</svg></g></g>`;
  };
  /* One frame of a tile turning over (TableView.flipTiles). The tile is a block 2hw × 2hh × T: p, q across its face,
     σ up through it (+T/2 its face, -T/2 its green back). It turns about its long axis by th, so σ and the short
     axis trade places, and its middle sits as high as it must to clear the table. Every point maps to the page by
     one affine map (B its footprint's middle, height up the page along -E), so its faces are drawn with a matrix
     and its sides as the hull of its outline at two heights, the far end first, as body() does. */
  const FLIP_TURN = .8;                                          // the share of the time spent turning; then the bounce
  function flipFrame(j, u) {
    const { p, dir } = j, hw = p.hw, hh = p.hh;
    let th = Math.PI, hop = 0, v = 1;
    if (u < FLIP_TURN) { v = u / FLIP_TURN; th = Math.PI * (.35 * v * v * (3 - 2 * v) + .65 * v * v); }   // slow to tip, fast to fall
    else { const b = (u - FLIP_TURN) / (1 - FLIP_TURN); hop = .7 * Math.sin(Math.PI * b) * (1 - b); }
    const lift = 1.4 * Math.sin(Math.PI * v) * (u < FLIP_TURN ? 1 : 0);   // the hand lifts it a little more as it turns
    const r = (p.rot + j.yaw * Math.sin(Math.PI * Math.min(v, 1)) * (u < FLIP_TURN ? 1 : 0)) * Math.PI / 180;
    const P = [Math.cos(r), Math.sin(r)], Q = [-Math.sin(r), Math.cos(r)];
    const aboutQ = hw <= hh, A = aboutQ ? P : Q, ha = aboutQ ? hw : hh;
    const c = Math.cos(dir * th), sn = Math.sin(dir * th);
    const H = ha * Math.abs(sn) + T / 2 * Math.abs(c) + lift + hop;   // the middle's height
    const Ua = [A[0] * c - E[0] * sn, A[1] * c - E[1] * sn], Us = [-A[0] * sn - E[0] * c, -A[1] * sn - E[1] * c];
    const Up = aboutQ ? Ua : P, Uq = aboutQ ? Q : Ua;
    const drift = dir * ha * .25 * Math.sin(th);                       // it moves a little toward the side it falls to
    const O = [p.x + E[0] * T - E[0] * H + A[0] * drift, p.y + E[1] * T - E[1] * H + A[1] * drift];
    const at = (a, b, z) => [O[0] + Up[0] * a + Uq[0] * b + Us[0] * z, O[1] + Up[1] * a + Uq[1] * b + Us[1] * z];
    const rr = Math.min(RR, hw, hh), outline = (z, f = at) => {
      const pts = [];
      for (const [sx, sy] of [[1, 1], [-1, 1], [-1, -1], [1, -1]]) for (let k = 0; k <= 3; k++) {
        const a = k / 3 * Math.PI / 2; pts.push(f(sx * (hw - rr + rr * Math.cos(a)), sy * (hh - rr + rr * Math.sin(a)), z));
      }
      return pts;
    };
    const path = pts => 'M' + hull(pts).map(q => q[0].toFixed(2) + ',' + q[1].toFixed(2)).join('L') + 'Z';
    const band = (z0, z1, col, f = at) => `<path d="${path(outline(z0, f).concat(outline(z1, f)))}" fill="${col}"/>`;
    // the shadow, on the table under it (as shadow() draws it under a tile at rest), fainter the higher it is
    const ground = (a, b, z) => { const q = at(a, b, z); return [q[0] + E[0] * (H + z), q[1] + E[1] * (H + z)]; };
    const fp = outline(T / 2, ground).concat(outline(-T / 2, ground)), k = Math.max(.35, 1 - (H - T / 2) / 6);
    const shift = (pts, d) => pts.map(q => [q[0] + E[0] * d, q[1] + E[1] * d]);
    let o = `<path d="${path(shift(fp, -1.9).concat(shift(fp, 4.2)))}" fill="rgba(0,0,0,${(.035 * k).toFixed(3)})"/>` +
      `<path d="${path(shift(fp, -1.9).concat(shift(fp, 1.8)))}" fill="rgba(0,0,0,${(.06 * k).toFixed(3)})"/>`;
    const faceUp = Up[0] * Uq[1] - Up[1] * Uq[0] > 0, lo = -T / 2, g = lo + G;
    const m = (X, Y, z) => { const q = at(0, 0, z); return `matrix(${X[0].toFixed(4)} ${X[1].toFixed(4)} ${Y[0].toFixed(4)} ${Y[1].toFixed(4)} ${q[0].toFixed(2)} ${q[1].toFixed(2)})`; };
    if (faceUp) {
      o += band(lo - RIM, lo, RIM_UP[0]) + band(lo, g, GREEN_UP[0]) + band(g, T / 2, WHITE_SIDE[0]);
      o += `<g transform="${m(Up, Uq, T / 2)}">${upTop(-hw, -hh, 2 * hw, 2 * hh, KINDS[p.n])}</g>`;
    } else {
      const neg = X => [-X[0], -X[1]];
      o += band(T / 2, T / 2 + RIM, RIM_DOWN[0]) + band(g, T / 2, WHITE_SIDE[0]) + band(lo, g, GREEN_DOWN[0]);
      o += `<g transform="${aboutQ ? m(neg(Up), Uq, lo) : m(Up, neg(Uq), lo)}">${jadeTop(-hw, -hh, 2 * hw, 2 * hh)}</g>`;
    }
    return o;
  }
  // back of the table first: blocks whose rows overlap go left to right, otherwise top to bottom of the page
  const behind = (a, b) => {
    const [ax, ay, , ah] = stackRect(...a), [bx, by, , bh] = stackRect(...b);
    const overlap = Math.min(ay + ah, by + bh) - Math.max(ay, by);
    return overlap > 2 ? ax - bx : ay - by;
  };
  const WALL_ORDER = [];
  for (let s = 0; s < 4; s++) for (let i = 0; i < 18; i++) WALL_ORDER.push([s, i]);
  WALL_ORDER.sort(behind);
  const centre = (s, i) => { const [x, y, w, h] = stackRect(s, i); return [x + w / 2, y + h / 2]; };
  const text = (x, y, t, a = '') => `<text x="${x}" y="${y}" text-anchor="middle" ${a}>${t}</text>`;
  // the counts on the table (round the table, along the wall, the dice total, each player's pile), as Figma's
  // Setup / Number: Instrument Serif Regular at 14px on a phone (the picture is drawn at 0.856px a unit)
  const NUM = 'font-family="&apos;Instrument Serif&apos;, Georgia, serif" font-size="16.4" font-weight="400"';

  /* The pile of face-down tiles, mixed up: a round heap at random angles, every tile in a spot of its own, edges and
     all, so no two overlap. It grows from the middle out: each tile goes in the free spot nearest the middle out of
     many random tries. Worked out once per seed (the same heap every time).
     As at a real table, each player builds their first row from the outside of the heap on their side (the 72 tiles
     furthest out, split by side), and the second layer from what's left in the middle, which is why the heap shrinks
     as the first rows go out. pile(sd) gives { bottom: spot of each stack's tile, top: spot of each top-layer tile },
     indexed seat * 18 + index, each [x, y, turn]. */
  function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  // what a tile covers on the page when lying at (x, y) turned by deg: its top and its sweep down along E
  function footprint(x, y, deg) {
    const pts = [[-5.5, -8], [5.5, -8], [5.5, 8], [-5.5, 8]].map(q => { const [u, v] = turnVec(q, deg); return [x + u, y + v]; });
    return hull(pts.concat(pts.map(([u, v]) => [u + E[0] * T, v + E[1] * T])));
  }
  function apart(A, B) {                                        // separating-axis test for two convex outlines
    for (const P of [A, B]) for (let i = 0; i < P.length; i++) {
      const a = P[i], b = P[(i + 1) % P.length], nx = b[1] - a[1], ny = a[0] - b[0];
      let amin = Infinity, amax = -Infinity, bmin = Infinity, bmax = -Infinity;
      for (const q of A) { const d = q[0] * nx + q[1] * ny; amin = Math.min(amin, d); amax = Math.max(amax, d); }
      for (const q of B) { const d = q[0] * nx + q[1] * ny; bmin = Math.min(bmin, d); bmax = Math.max(bmax, d); }
      if (amax < bmin || bmax < amin) return true;
    }
    return false;
  }
  const piles = new Map();
  function pile(sd) {
    if (piles.has(sd)) return piles.get(sd);
    const rand = rng(sd * 7919 + 144), spots = [], outl = [];
    let reach = 10;
    while (spots.length < 144) {
      let best = null;
      for (let t = 0; t < 250; t++) {
        const a = rand() * Math.PI * 2, d = Math.sqrt(rand()) * (reach + 14), deg = rand() * 180 - 90;
        if (best && d >= best.d) continue;
        const x = C + Math.cos(a) * d, y = C + Math.sin(a) * d, fp = footprint(x, y, deg);
        if (spots.every(([sx, sy], i) => Math.abs(sx - x) > 24 || Math.abs(sy - y) > 26 || apart(outl[i], fp))) best = { x, y, deg, d, fp };
      }
      if (!best) { reach += 2; continue; }
      spots.push([best.x, best.y, best.deg]); outl.push(best.fp); reach = Math.max(reach, best.d);
    }
    // outermost half for the first rows, the middle for the second layer; each split by side of the table, then
    // ordered along that player's wall, so tiles go to the nearest places
    const dist = q => Math.hypot(q[0] - C, q[1] - C), byDist = spots.slice().sort((a, b) => dist(b) - dist(a));
    const share = group => {
      const out = new Array(72), ang = q => (Math.atan2(q[1] - C, q[0] - C) * 180 / Math.PI + 135 + 360) % 360;
      const sorted = group.slice().sort((a, b) => ang(a) - ang(b));
      // angles from the top-left corner, going clockwise on the page: West's side, South's, East's (the dealer), North's
      [2, 1, 0, 3].forEach((seat, n) => {
        const mine = sorted.slice(n * 18, n * 18 + 18);
        const along = [q => q[0], q => -q[1], q => -q[0], q => q[1]][seat];   // order of the stacks along that wall
        mine.sort((a, b) => along(a) - along(b)).forEach((q, i) => out[seat * 18 + i] = q);
      });
      return out;
    };
    const res = { bottom: share(byDist.slice(0, 72)), top: share(byDist.slice(72)) };
    piles.set(sd, res);
    return res;
  }
  // where each stack sits before the walls exist: g is 0–71 (seat * 18 + index)
  function loose(step, sub, o, s, i) {
    const g = s * 18 + i, turn = s % 2 ? 90 : 0;               // side walls' stacks turn to match the others
    if (step === 0 || (step === 1 && sub === 0)) {             // a neat block in the middle
      const col = g % 9, row = Math.floor(g / 9);
      return [C + (col - 4) * 13, C + (row - 3.5) * 19, turn];
    }
    if (step === 1) {                                           // mixed up: the bottom layer's spots in the whole pile
      const [x, y, r] = pile(o.seed || 0).bottom[g], k = o.spread || 1;   // spread: the starting screen's looser heap
      return [C + (x - C) * k, C + (y - C) * k, r + turn];
    }
    // each player's 36 tiles (18 stacks), gathered in front of them in two rows of nine
    const u = (i % 9 - 4) * 12, v = (Math.floor(i / 9) - .5) * 19;
    return [[C + u, 232 + v], [232 + v, C - u], [C - u, 108 - v], [108 - v, C + u]][s].concat(0);
  }

  // a tile lying face down, drawn around (0, 0): green top with a light rim, its sides below like any block
  const lying = (w, h) => body(-w / 2, -h / 2, w, h, RR, down1(thick(w, h))) + jadeTop(-w / 2, -h / 2, w, h);
  // a face-up tile: its sides (ivory body, green back underneath), then its ivory top with the real art. turn: which
  // way the art faces (0 toward the dealer; 90 / -90 / 180 for tiles in front of the other players)
  const face = (x, y, w, h, k, turn = 0) => {
    const sideways = Math.abs(turn) === 90, aw = sideways ? h : w, ah = sideways ? w : h;   // the art's own width and height
    return `<g data-art="${k}" data-turn="${turn}" data-w="${w}" data-h="${h}">${body(x, y, w, h, RR, up1(thick(w, h)))}` +
      `${ivoryTop(x, y, w, h)}` +
      `<g transform="translate(${x + w / 2} ${y + h / 2}) rotate(${turn})"><svg x="${-aw * .44}" y="${-ah * .42}" width="${aw * .88}" height="${ah * .84}" viewBox="0 0 60 80">${faceBody(k)}</svg></g></g>`;
  };
  // Hong Kong dice: ivory cubes, with the 1 and 4 in red. Drawn around (0, 0), the same way as everything else.
  const PIPS = { 1: [[.5, .5]], 2: [[.28, .28], [.72, .72]], 3: [[.25, .25], [.5, .5], [.75, .75]],
    4: [[.28, .28], [.72, .28], [.28, .72], [.72, .72]], 5: [[.26, .26], [.74, .26], [.5, .5], [.26, .74], [.74, .74]],
    6: [[.28, .24], [.72, .24], [.28, .5], [.72, .5], [.28, .76], [.72, .76]] };
  /* A die: an ivory cube with rounded edges, drawn like every other block. Its top shows the number rolled; its two
     visible sides show their own numbers (opposite faces add up to 7), squashed onto the sides. The sides are shaded
     (the right-hand one darker), the top has a soft sheen and a light rim, and the pips are cut in: dark in the middle,
     lighter at the edge. */
  const PIP = (n, cls) => `url(#${n === 1 || n === 4 ? 'pipRed' : 'pipDark'})`;
  function pipsAt(n, size, r) {                                 // pips for face n on a size × size square at 0, 0
    return PIPS[n].map(([px, py]) => `<circle cx="${(px * size).toFixed(2)}" cy="${(py * size).toFixed(2)}" r="${(size * (n === 1 ? .15 : .085) * r).toFixed(2)}" fill="${PIP(n)}"/>`).join('');
  }
  function die(n, s = 18) {
    const x = -s / 2, y = -s / 2, H = s * .5, rr = s * .2, ex = E[0] * H, ey = E[1] * H;
    if (n === '?') n = 1;
    const near = [2, 3, 1, 5, 4, 6].find(v => v !== n && v !== 7 - n), right = [3, 1, 2, 6, 4, 5].find(v => v !== n && v !== 7 - n && v !== near && v !== 7 - near);
    // the body, then each visible side face (a sheared square, inset to sit inside the rounded edges) with its pips
    let o = body(x, y, s, s, rr, [[0, H, ['#cfcdc3'], '']], 0, 'rgba(0,0,0,.12)');
    const face = (ox, oy, ux, uy, k, fill) => `<g transform="matrix(${ux[0]} ${ux[1]} ${uy[0] / s} ${uy[1] / s} ${ox} ${oy})">` +
      `<rect x="${rr * .6}" y="0" width="${s - rr * 1.2}" height="${s}" fill="${fill}"/>${pipsAt(k, s, .8)}</g>`;
    // near face: across the bottom edge, down along E · right face: down the right edge, along E
    o += face(x, y + s, [1, 0], [ex, ey], near, 'url(#dieNear)');
    o += `<g transform="matrix(0 1 ${ex / s} ${ey / s} ${x + s} ${y})"><rect x="${rr * .6}" y="0" width="${s - rr * 1.2}" height="${s}" fill="url(#dieRight)"/>${pipsAt(right, s, .8)}</g>`;
    o += `<rect x="${x}" y="${y}" width="${s}" height="${s}" rx="${rr}" fill="url(#dieTop)" stroke="rgba(0,0,0,.1)" stroke-width=".4"/>` +
         `<rect x="${x + .8}" y="${y + .6}" width="${s - 1.6}" height="${s - 1.6}" rx="${rr - .6}" fill="none" stroke="rgba(255,255,255,.9)" stroke-width=".7"/>` +
         `<g transform="translate(${x} ${y})">${pipsAt(n, s, 1)}</g>`;
    return o;
  }
  // one keyed piece at (x, y), optionally turned (r, degrees) and scaled (sc); from: [x, y] it flies in from
  const tf = (x, y, r = 0, sc = 1) => `translate(${x}px, ${y}px) rotate(${r}deg) scale(${sc})`;
  // path: a list of [x, y, r, sc] it travels through on arrival (a one-off motion, like a dice throw)
  // fade: also fade in while flying in · exit: [x, y] it drifts to as it fades out
  const K = (key, x, y, inner, { r = 0, sc = 1, cls = '', from = null, path = null, fade = false, exit = null } = {}) =>
    `<g data-k="${key}" style="transform: ${tf(x, y, r, sc)}"${from ? ` data-from="${tf(from[0], from[1], from[2] || 0, from[3] || 1)}"` : ''}` +
    `${fade ? ' data-fade="1"' : ''}${exit ? ` data-exit="${tf(exit[0], exit[1])}"` : ''}` +
    `${path ? ` data-path="${path.map(p => tf(...p)).join('|')}"` : ''}><g class="${cls}">${inner}</g></g>`;
  /* Player labels, as in Figma (step 2): a small circle with the seat's wind, and the name under it in small grey
     words (a 32px circle, 8px over the name). The dealer (or whoever's lit up: the wall being broken, whose turn it is) has a red circle with the wind in
     white. Sizes are Figma's pixels in the picture's units (the 368-unit table is 315px wide on a phone: ×1.17). At
     the sides, East · Dealer goes on two lines to fit. SEAT_AT: the middle of each circle. */
  // (out at the edges of the picture, as in Figma: past the table's own margin, so the svg lets them show)
  // (East · Dealer 7 lower than Figma's frame 2, and your hand row 7 higher, for room between them)
  const SEAT_AT = [[C, 344.6], [362.2, C - 13.4], [C, -24.5], [-22.2, C - 13.4]], SEAT_ROT = [0, 0, 0, 0];
  // (the same place whether or not hands are on the table: at the edges they're clear of them)
  const seatAt = (s, hands) => SEAT_AT[s];
  // count: during the deal, how many tiles the player ends up with, in red in their label (as in Figma's step 5): after
  // the name at the top and bottom, on a line of its own under it at the sides
  // On a phone the picture is 315px wide; on desktop it's drawn much bigger, so the labels are scaled back down to
  // the size they are on a phone (the tiles get the extra room). The size the picture will settle at, from the layout
  // (not measured, since it may be mid-transition): see the desktop rules in style.css.
  const labelScale = () => {
    if (!matchMedia('(min-width: 860px)').matches) return 1;
    const visualW = Math.min(innerWidth, 1280) - 440, size = Math.min(visualW - 136, innerHeight - 48 - 24);
    return Math.min(1, 315 / size);
  };
  // busy: it's this player's turn in play: three dots pulse in the circle in place of their wind (style.css)
  const seatLabel = (s, wind, dealer, hot, [x, y] = SEAT_AT[s], count = 0, busy = false) => {
    const words = dealer ? 'East · Dealer' : SEATS[wind];
    const lines = s % 2 && dealer ? ['East ·', 'Dealer'] : [words];   // at the sides, on two lines, the interpunct after the wind
    const name = `font-size="14" font-weight="500" letter-spacing="-.002em" fill="#222"`;   // 12px, as in Figma's Setup / Player label
    const tiles = count ? `${count} tiles` : '';
    const red = `${NUM} fill="var(--red)"`;   // the tile counts, like the other counts on the table (Setup / Number)
    const inner = `<circle r="18.7" fill="${hot ? 'var(--red)' : 'rgba(223, 220, 214, .4)'}"/>` +
      (busy ? [-5.6, 0, 5.6].map(dx => `<circle class="dot" cx="${dx}" cy="0" r="1.9" fill="#fff"/>`).join('')
        : text(0, 4.1, WINDS[wind], `font-size="11.7" font-weight="500" fill="${hot ? '#fff' : '#222'}"`)) +
      lines.map((l, j) => `<text x="0" y="${39.2 + j * 14}" text-anchor="middle" ${name}>${l}${tiles && !(s % 2) && j === lines.length - 1 ? ` <tspan ${red}>${tiles}</tspan>` : ''}</text>`).join('') +
      (tiles && s % 2 ? `<text x="0" y="${39.2 + lines.length * 14 + 3.5}" text-anchor="middle" ${red}>${tiles}</text>` : '');
    // (keyed by seat and name only, so lighting up is redrawn in place: one red label at a time, no crossfade)
    return K(`seat${s}:${words}`, x, y, inner, { r: SEAT_ROT[s], sc: labelScale() });
  };
  // Figma's Setup / Flower marker (24 × 24): five red petals round a white middle
  const FLOWER = [[12, 7.37], [16.4, 10.58], [14.73, 15.74], [9.27, 15.74], [7.59, 10.58]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3.94" fill="#c8302c"/>`).join('') +
    '<circle cx="12" cy="12" r="2.74" fill="#fff"/>';
  const midLabel = (words, y = C + 4, size = 14) => words ? K(`mid:${words}`, C, y, text(0, 0, words, `font-size="${size}" font-weight="600" fill="var(--text)"`)) : '';

  class TableView {
    constructor(svg) {
      svg.setAttribute('viewBox', '-14 -14 368 368');   // a margin round the table for each player's total under their name
      svg.innerHTML = `<defs>
          <linearGradient id="jade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#127a5b"/><stop offset="1" stop-color="#0d6649"/></linearGradient>
          <radialGradient id="dieTop" cx=".35" cy=".3" r=".9"><stop offset="0" stop-color="#ffffff"/><stop offset=".7" stop-color="#f6f5f0"/><stop offset="1" stop-color="#e9e8e1"/></radialGradient>
          <linearGradient id="dieNear" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ecebe4"/><stop offset="1" stop-color="#d3d1c8"/></linearGradient>
          <linearGradient id="dieRight" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d9d7ce"/><stop offset="1" stop-color="#c3c1b7"/></linearGradient>
          <radialGradient id="pipDark" cx=".4" cy=".35" r=".7"><stop offset="0" stop-color="#000"/><stop offset=".75" stop-color="#1b1b1b"/><stop offset="1" stop-color="#5a5a5a"/></radialGradient>
          <radialGradient id="pipRed" cx=".4" cy=".35" r=".7"><stop offset="0" stop-color="#9e0d14"/><stop offset=".75" stop-color="#c8141c"/><stop offset="1" stop-color="#e86a6e"/></radialGradient>
          <linearGradient id="jadePale" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#c9ddd5"/><stop offset="1" stop-color="#bed4cb"/></linearGradient>
          <linearGradient id="jadeLite" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6fb89c"/><stop offset="1" stop-color="#5aa58a"/></linearGradient>
          <linearGradient id="gleam" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#b4f0d7" stop-opacity=".16"/><stop offset=".35" stop-color="#b4f0d7" stop-opacity=".06"/><stop offset="1" stop-color="#b4f0d7" stop-opacity="0"/></linearGradient>
          <linearGradient id="ivory" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#f7f7f5"/></linearGradient>
        </defs><g class="walls"></g><g class="over"></g>`;
      this.svg = svg;
      this.over = svg.querySelector('.over');
      this.stacks = [[], [], [], []];
      const walls = svg.querySelector('.walls');
      // All 72 stacks, drawn from the back of the table forward so a nearer block always covers the sides of one
      // behind it: by how far down the page each sits, and side by side (overlapping rows), left to right.
      WALL_ORDER.forEach(([s, i]) => {
        const [x, y, w, h] = stackRect(s, i);
        walls.insertAdjacentHTML('beforeend', stack(x, y, w, h, 'class="stk"'));
        const g = walls.lastElementChild;
        // it turns about the middle of its top (not of its whole outline, which takes in its sides)
        g.style.transformBox = 'view-box'; g.style.transformOrigin = `${x + w / 2}px ${y + h / 2}px`;
        this.stacks[s][i] = g;
      });
    }

    /* Swap in the new pieces: keep and move the ones whose key is still there; new ones fly in from where they
       came from (data-from) or fade in; old ones fade out. */
    /* gather (a new hand): the tiles in the hands, the discards and the tiles drawn don't fade out; each loose tile of
       the new heap starts where one of them was, so they slide into the heap (the stacks slide there from the walls) */
    place(markup, gather = false) {
      const tmp = document.createElementNS(NS, 'g');
      tmp.innerHTML = markup;
      const old = new Map(), added = [];
      [...this.over.children].forEach(e => old.set(e.dataset.k, e));
      const was = gather ? [...old.values()].filter(e => !e.dataset.leaving && /^(h\d|dc|dr)/.test(e.dataset.k) && getComputedStyle(e).opacity !== '0') : [];
      [...tmp.children].forEach(n => {
        const k = n.dataset.k, e = old.get(k);
        if (e) {
          old.delete(k);
          delete e.dataset.leaving; e.style.opacity = '';
          e.style.transform = n.style.transform;
          if (e.innerHTML !== n.innerHTML) e.innerHTML = n.innerHTML;
        } else {
          const to = n.style.transform;
          if (n.dataset.path) {           // travels its path once, ending where it rests
            this.over.appendChild(n);
            const steps = n.dataset.path.split('|'), offs = [0, .38, .55, .72, .86];
            n.animate([...steps.map((t, j) => ({ transform: t, offset: offs[j] })), { transform: to, offset: 1 }],
              { duration: 1150, easing: 'cubic-bezier(.3, .7, .4, 1)' });
            return;
          }
          const from = /^top/.test(k) && was.length ? was.shift() : null;
          if (from) { n.style.transform = from.style.transform; old.delete(from.dataset.k); from.remove(); }
          else if (n.dataset.from) { n.style.transform = n.dataset.from; if (n.dataset.fade) n.style.opacity = '0'; } else n.style.opacity = '0';
          this.over.appendChild(n);
          added.push([n, to]);
        }
      });
      // let the browser see the new pieces where they start before sending them on (a layout read does it)
      if (added.length) { this.over.getBoundingClientRect(); added.forEach(([n, to]) => { n.style.opacity = ''; n.style.transform = to; }); }
      old.forEach(e => {
        if (e.dataset.leaving) return;
        e.dataset.leaving = '1'; e.style.opacity = '0';
        if (e.dataset.exit) e.style.transform = e.dataset.exit;
        setTimeout(() => { if (e.dataset.leaving) e.remove(); }, 450);
      });
    }

    // step, sub: where you are. dice: the three dice.
    // o (optional) draws the moments in between, for animations:
    //   seed: another shuffle layout · tumble, t: dice mid-roll, frame t · land: dice just landed
    //   spread: the mixed-up heap that much looser (the starting screen: room for the hands to push tiles about)
    //   layers: show the two layers of each wall separately (the bottom row, then the top layer placed on it)
    //   gather: a new hand: the hands' and discards' tiles slide into the heap (see place)
    //   up: the loose tiles face up (the starting screen; the svg's faceup class shows them, and taking it off flips them)
    //   count: how far the count round the table has got · lit: how many stacks counted from the right
    //   stacks, hands, label: how many stacks have been dealt, each hand's size, and the words in the middle
    /* The start screen's push-shuffle (js/shuffle.js) moves the loose tiles itself, frame by frame. pieces(seed): every
       loose tile of that heap (as render drew it: step 1, layers) as { x, y, rot, hw, hh }, x, y the middle of its
       face, hw × hh its half size before turning. movePiece(p): draws a piece where it now is. A tile's sides follow
       how it's turned, so they're redrawn once it has turned a couple of degrees. */
    pieces(seed, spread = 1) {
      const out = [], o = { seed, spread };
      for (const [s, i] of WALL_ORDER) {
        const [x, y, w, h] = stackRect(s, i), [lx, ly, r] = loose(1, 1, o, s, i);
        out.push({ kind: 'stack', n: s * 18 + i, el: this.stacks[s][i], x: lx, y: ly, rot: r, hw: w / 2, hh: h / 2, rect: [x, y, w, h], drawn: r });
      }
      for (const [s, i] of WALL_ORDER) {
        const [, , w, h] = stackRect(s, i);
        let [x, y, r] = pile(seed).top[s * 18 + i]; if (s % 2) r += 90;
        x = C + (x - C) * spread; y = C + (y - C) * spread;
        out.push({ kind: 'top', n: 72 + s * 18 + i, el: this.over.querySelector(`[data-k="top${s}-${i}"]`), x, y, rot: r, hw: w / 2, hh: h / 2, rect: [0, 0, w, h], drawn: r });
      }
      return out.filter(p => p.el);
    }
    movePiece(p, at = p) {   // at: where it's drawn, if not exactly where it is ({ x, y, rot })
      const [x0, y0, w, h] = p.rect, turned = Math.abs(at.rot - p.drawn) > 2;
      if (p.kind === 'stack') {
        const [cx, cy] = [x0 + w / 2, y0 + h / 2];
        p.el.style.transform = `translate(${(at.x - cx - E[0] * T).toFixed(2)}px, ${(at.y - cy - E[1] * T).toFixed(2)}px) rotate(${at.rot.toFixed(2)}deg)`;
        if (turned) {
          const e = turnVec(E, -at.rot);
          p.el.querySelector('.fc').style.transform = `translate(${(e[0] * T).toFixed(2)}px, ${(e[1] * T).toFixed(2)}px)`;
          p.el.querySelector('.sd').innerHTML = body(x0, y0, w, h, RR, STACK2, at.rot);
          p.el.dataset.r = `${at.rot}|false|false`; p.drawn = at.rot;
        }
      } else {
        p.el.style.transform = `translate(${at.x.toFixed(2)}px, ${at.y.toFixed(2)}px) rotate(${at.rot.toFixed(2)}deg) scale(1)`;
        if (turned) { p.el.firstChild.innerHTML = tile(w, h, at.rot); p.drawn = at.rot; }
      }
    }

    /* The starting screen's flip: each loose tile turns over as a solid block would at a real table. Lifted at one
       edge, it rolls over its long side, rising only as far as it must to clear the table (so its white and green side
       goes by), tips up slowly and then falls, landing with a little bounce, each one toward a side of its own and
       a little skewed on the way. Its shadow stays on the table, narrowing and fading as the tile lifts. Each tile,
       while it turns, is drawn frame by frame in a layer of its own over the heap (its block worked out in 3D and
       seen as everything else is, along E), then put back face down. seed, spread: as pieces(). */
    flipTiles(seed, spread = 1) {
      const ps = this.pieces(seed, spread), layer = document.createElementNS(NS, 'g');
      layer.setAttribute('class', 'flips'); this.svg.appendChild(layer);
      const rnd = rng(77), DUR = 620, SPAN = 1500;
      const jobs = ps.map(p => ({ p, start: FLIP_ORDER[p.n] / 143 * SPAN, dir: rnd() < .5 ? -1 : 1, yaw: (rnd() - .5) * 16, state: 0 }));
      const t0 = performance.now(); let raf = 0;
      const frame = now => {
        const t = now - t0; let out = '', left = 0;
        for (const j of jobs) {
          if (j.state === 2) continue;
          const u = (t - j.start) / DUR;
          if (u < 0) { left++; continue; }
          if (u >= 1) { j.state = 2; j.p.el.classList.add('down'); j.p.el.style.visibility = ''; continue; }
          if (j.state === 0) { j.state = 1; j.p.el.style.visibility = 'hidden'; }
          left++; out += flipFrame(j, u);
        }
        layer.innerHTML = out;
        if (left) raf = requestAnimationFrame(frame); else layer.remove();
      };
      raf = requestAnimationFrame(frame);
      return { stop: () => { cancelAnimationFrame(raf); layer.remove(); jobs.forEach(j => { j.p.el.style.visibility = ''; }); } };
    }

    render(step, sub, dice, o = {}) {
      // how far the walls sit back while being built: from the second hand on, when the players' names show round the
      // table during the build, only half as far, so they stay clear of the names
      const BACK = this.laterHand ? OUT.map(([x, y]) => [x / 2, y / 2]) : OUT;
      // the next hand keeps the table as play left it; only the seat names (and who deals) change
      if (step === 8) { o = { ...o, play: 6, nextHand: sub }; step = 7; sub = 2; }
      // Seats on the page are fixed (0 is the bottom: whoever holds the phone, 1 right, 2 top, 3 left). The dealer
      // sits at D (this.dealer), and everything that starts from the dealer (the dice, the count, the deal, turns)
      // starts there; "relative" seats count round from the dealer: 0 the dealer, 1 on their right, and so on.
      const D = this.dealer || 0, phys = rel => (rel + D) % 4;
      const total = dice[0] + dice[1] + dice[2], bs = phys((total - 1) % 4), bi = 18 - total;
      // seen straight down while the tiles are loose; tipped toward you (sides showing) once the rows are built
      this.svg.classList.toggle('flat', step <= 1 || (step === 2 && sub === 0));

      // stacks dealt so far, counted clockwise from the split; seq[n] is the n-th stack taken
      const seq = [];
      for (let n = 0, s = bs, i = bi - 1; n < 32; n++, i--) { if (i < 0) { s = (s + 3) % 4; i = 17; } seq.push([s, i]); }
      // tiles dealt so far (53 in all: 14 + 13 × 3): every two empties a stack, and an odd one leaves half a stack
      const hands = o.hands ?? (step === 6 ? [[4, 0, 0, 0], [12, 12, 12, 12], [14, 13, 13, 13]][sub] : [14, 13, 13, 13]);
      // once play starts, each turn draws one more tile from the same place, carrying on clockwise
      const draws = step === 7 && sub === 2 ? Math.ceil((o.play || 0) / 2) : 0;
      const tilesOut = (step < 6 ? 0 : hands.reduce((a, b) => a + b, 0)) + draws;
      const full = Math.floor(tilesOut / 2), half = tilesOut % 2 ? seq[full].join(':') : null;
      const dealt = new Set(seq.slice(0, full).map(([s, i]) => s + ':' + i));

      // the walls (and, before they exist, the loose tiles)
      const loosePhase = step <= 1 || (step === 2 && sub === 0);
      for (let s = 0; s < 4; s++) {
        const [ox, oy] = step === 2 && sub >= 1 ? BACK[s] : [0, 0];   // walls sit back while being built
        for (let i = 0; i < 18; i++) {
          let lite = step === 2 && sub === 1 && !o.layers, counted = false, op = step === 0 ? 0 : 1, shift = [ox, oy], r = 0;
          if (loosePhase) {
            const [lx, ly, lr] = loose(step, sub, o, s, i), [cx, cy] = centre(s, i);
            // (a loose tile is one high, so its top drops a tile's thickness along E: start it that much back, so its
            // top lands on its own spot in the pile)
            shift = [lx - cx - E[0] * T, ly - cy - E[1] * T]; r = lr;
          }
          const pale = ((step === 4 && sub === 2) || step === 5) && s !== bs;   // only the wall to break stays strong
          // the short piece right of the split: counted out in red, then lighter while the wall breaks (only in that step)
          if (step === 5 && s === bs && i >= bi) { if (sub === 0) counted = i >= 18 - (o.lit ?? total); else lite = true; }
          if (((step === 5 && sub === 1) || step >= 6) && s === bs && i < bi) shift = TO_LEFT_END[s];
          if (dealt.has(s + ':' + i)) op = 0;   // taken: gone from the wall, no ghost
          // replacements come from the end of the wall: the stack just right of the split
          // (one flower: one replacement, the top tile of that stack, so it's left one high)
          const replaced = step === 7 && sub >= 1 && s === bs && i === bi;
          const g = this.stacks[s][i], top = g.querySelector('.face');
          // one tile high: loose in the middle, a first row with its second layer still to come, or a half-taken stack
          const single = replaced || loosePhase || (!!o.layers && step === 2 && sub === 1) || half === s + ':' + i;
          g.classList.toggle('single', single);
          // its sides follow how it's turned, so its height always runs along E on the page
          const faceUp = !!o.up && loosePhase;
          if (g.dataset.r !== `${r}|${pale}|${faceUp}`) {
            const [x, y, w, h] = stackRect(s, i);
            g.querySelector('.sd').innerHTML = body(x, y, w, h, RR, pale ? STACK2_PALE : STACK2, r) +
              (faceUp ? `<g class="up">${body(x, y, w, h, RR, STACK1_UP, r)}</g>` : '');   // face up: its sides the other way round
            g.dataset.r = `${r}|${pale}|${faceUp}`;
          }
          // face up on the starting screen, until the tiles flip
          const fc = g.querySelector('.fc'), upG = fc.querySelector('.up');
          if (faceUp) { if (!upG) { fc.insertAdjacentHTML('beforeend', upTop(...stackRect(s, i), KINDS[s * 18 + i])); g.style.setProperty('--d', flipDelay(s * 18 + i) + 's'); } }
          else if (upG) upG.remove();
          const e = turnVec(E, -r);
          g.querySelector('.fc').style.transform = single ? `translate(${(e[0] * T).toFixed(2)}px, ${(e[1] * T).toFixed(2)}px)` : '';
          top.style.fill = pale ? 'url(#jadePale)' : lite ? 'url(#jadeLite)' : 'url(#jade)';
          top.style.stroke = counted ? 'var(--red)' : 'none';
          top.style.strokeWidth = counted ? '1.4' : '0';
          g.style.opacity = op;
          g.classList.toggle('gone', op < .1);
          g.style.transform = `translate(${shift[0]}px, ${shift[1]}px) rotate(${r}deg)`;
        }
      }

      const opt = o; o = '';

      // the top layer of each wall, as its own tiles: loose in the scattered group until it's placed on its row
      if (opt.layers && step >= 1 && step <= 3) {
        // in the same back-to-front order as the walls
        for (const [s, i] of WALL_ORDER) {
          const [, , w, h] = stackRect(s, i), [cx, cy] = centre(s, i);
          let x, y, r = 0, placed = false;
          // the top layer: the rest of the full pile, then (once the first layer has gone to the walls) a smaller pile
          // the top layer stays in the middle of the heap until it goes onto the rows
          if (step === 1 || (step === 2 && sub <= 1)) {
            [x, y, r] = pile(opt.seed || 0).top[s * 18 + i];
            if (step === 1 && opt.spread) { x = C + (x - C) * opt.spread; y = C + (y - C) * opt.spread; }
          }
          else { const [ox, oy] = step === 2 ? BACK[s] : [0, 0]; x = cx + ox; y = cy + oy; placed = true; }
          if (!placed && s % 2) r += 90;   // side walls' tiles turn to match the others
          // once on its stack, only its top: the stack underneath (now 2 high) draws the sides
          o += K(`top${s}-${i}`, x, y, tile(w, h, r, placed, opt.up && !placed ? 72 + s * 18 + i : null), { r });
        }
      }

      // seats
      if (step === 0 && (sub < 2 || sub === 3)) {               // sub 3: a dealer picked without dice (simple mode)
        [[C, 312], [312, C], [C, 28], [28, C]].forEach(([x, y], s) => {
          o += K(`chair${s}`, x, y, `<circle r="15" fill="#fff" stroke="var(--line)" stroke-width="1.5"/>`);
        });
        if (sub === 1 || sub === 3) o += K('token', C, 312, `<circle r="15" fill="var(--red)"/><text y="5" text-anchor="middle" font-family="${SERIF}" font-size="15" font-weight="700" fill="#fff">東</text>`, { cls: 'pop' });
        if (sub === 3) o += K('dealer', C, 288, text(0, 0, 'DEALER', 'font-size="11" font-weight="600" letter-spacing=".04em" fill="var(--red)"'));
      } else if (opt.nextHand !== undefined) {
        // next hand. 0: the dealer won (or nobody did) and deals again · 1: the player on the dealer's right lights up
        // · 2: every seat name moves round one, so they're the new East and dealer
        const nh = opt.nextHand, next = nh === 2 ? phys(1) : D, right = phys(1);
        SEAT_AT.forEach((_, s) => {
          const wind = (s - next + 4) % 4, dealer = wind === 0;
          // who deals next lights up: the dealer, when they won or nobody did (they deal again); when someone else won,
          // the player on the dealer's right
          o += seatLabel(s, wind, dealer, nh === 0 ? dealer : nh === 1 && s === right, seatAt(s, true));
        });
      } else if (step >= 4 || (this.laterHand && step >= 1)) {   // no seat names while the walls are built, until the dealer is known (from the second hand on)
        // during play, whoever's turn it is lights up
        // (the dealer first, while they make the first discard; then each player as they draw and discard)
        const turn = step === 7 && sub === 2 ? (opt.play ? phys(TURNS[Math.ceil(opt.play / 2) - 1]) : D) : null;
        // dealing: whoever took the latest tiles (seats counted from the dealer): 4 tiles each for three rounds, then
        // one each, then the dealer's extra one
        const dealt = step === 6 ? hands.reduce((a, b) => a + b, 0) : 0;
        const taker = !dealt ? null : dealt <= 48 ? Math.floor((dealt - 1) / 4) % 4 : dealt <= 52 ? dealt - 49 : 0;
        SEAT_AT.forEach((_, s) => {
          const wind = (s - D + 4) % 4, dealer = wind === 0;
          // who's lit (one at a time): rolling the dice, the dealer; finding and breaking the wall, the wall's player
          // (once the count lands there); dealing, whoever is taking tiles; swapping flowers, nobody; in play, whoever's
          // turn it is; otherwise the dealer
          const hot = turn !== null ? s === turn : step === 4 ? (sub === 0 ? dealer : sub === 2 && s === bs) : step === 5 ? s === bs : step === 6 ? taker !== null && s === phys(taker) : step === 7 ? false : dealer;
          o += seatLabel(s, wind, dealer, hot, seatAt(s, step >= 6), step === 6 ? (dealer ? 14 : 13) : 0, turn !== null && s === turn && opt.play !== 6);   // the hand each ends with, from the start; in play, the dots for whoever's turn it is, until the last discard, when North's wind comes back (so it doesn't load forever)
        });
      }
      if (step === 0 && sub === 2) {   // counter-clockwise arrow
        o += K('ccw', 0, 0, `<path d="M ${C + 46} ${C + 30} A 56 56 0 1 0 ${C + 30} ${C + 46}" fill="none" stroke="var(--muted)" stroke-width="1.5" stroke-dasharray="3 4"/>
              <path d="M ${C + 38} ${C + 25} l 9 6 l 3 -10" fill="none" stroke="var(--muted)" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>`);
        o += midLabel('counter-clockwise', C + 4, 11);
      }
      // dice. A throw (opt.tumble) starts in the dealer's hand at the bottom of the table: each die flies up, spins,
      // bounces twice (it grows while it's in the air) and lands in a row, its face flickering until it settles.
      if (step === 0 && sub === 1) [0, 1, 2].forEach(k => o += K(`d${k}`, C - 33 + k * 33, C - 3, die('?')));
      if (step === 4 && sub === 0 && opt.pick) o += K('token', C, 226, `<circle r="15" fill="var(--red)"/><text y="5" text-anchor="middle" font-family="${SERIF}" font-size="15" font-weight="700" fill="#fff">東</text>`, { cls: 'pop' });
      if (step === 4 && sub === 0 && !opt.pick) {
        const throwing = !!opt.tumble;
        dice.forEach((d, k) => {
          const x = C - 33 + k * 33, y = C - 3, spin = [1, -1, 1][k];
          // in the hand → high in the air → first bounce → up a little → second bounce → (rests at x, y)
          // (written for a dealer at the bottom, then turned round to wherever the dealer sits)
          const from = (dx, dy) => { const [u, v] = turnVec([dx, dy], -90 * D); return [x + u, y + v]; };
          const path = [[...from(C - 14 + k * 14 - x, 236 - y), spin * -340 - k * 40, 1.5], [...from([-10, 6, 14][k], 34), spin * -130, 1.05],
            [...from([-3, 1, 5][k], 18), spin * -70, 1.22], [...from([4, -3, -5][k], 6), spin * -22, 1], [...from([2, -1, -2][k], 2), spin * -8, 1.07]];
          o += K(`d${k}`, x, y, die(d), throwing ? { path } : {});
        });
        if (!throwing) o += K('sum', C, C + 34, text(0, 0, `${total}`, `${NUM} fill="var(--text)"`));
      }
      if (step === 2 && sub === 0) [[C, 270], [270, C], [C, 70], [70, C]].forEach(([x, y], s) => o += K(`pl${s}`, x, y, text(0, 5, '36', `${NUM} fill="var(--text)"`)));
      // building the wall: a caption in Instrument Serif under the bottom wall, as in Figma's step 1: "18 across" once
      // the first layer is down (nothing while the tiles are still a pile), then "× 2 layers" comes in beside it with
      // the second layer (the two halves are separate
      // so the first slides over as the second fades in). It keeps one spot, below the walls as they're built.
      // (not on the starting screen or the next hand's reshuffle, which draw the loose pile this way too: spread)
      if ((step === 2 && sub >= 1 || step === 3 && sub === 0) && !opt.spread) {
        const both = step === 3 || sub >= 2, y = 297 + BACK[0][1];   // (under the bottom wall where it sits back while it's built, and it stays there as the walls push in)
        const serif = 'font-family="Instrument Serif, Georgia, serif" font-size="16.4" letter-spacing="-.23" fill="#222"';
        const A = 46.7, B = 51.4, GAP = 2.3, left = C - (A + (both ? GAP + B : 0)) / 2;
        o += K('cap:across', left + A / 2, y, `<text x="0" y="5" text-anchor="middle" ${serif}>18 across</text>`);
        if (both) o += K('cap:layers', left + A + GAP + B / 2, y, `<text x="0" y="5" text-anchor="middle" ${serif}>× 2 layers</text>`);
      }
      // counting round the table, from the dealer: each player's number shows the latest count to reach them
      if (step === 4 && sub >= 1) {
        const pos = [[C, 230], [230, C + 6], [C, 116], [110, C + 6]], last = [0, 0, 0, 0];
        const upTo = opt.count ?? total, at = (upTo - 1) % 4, done = upTo === total;
        for (let n = 1; n <= upTo; n++) last[(n - 1) % 4] = n;
        last.forEach((n, rel) => {
          if (!n) return;
          const s = phys(rel), now = rel === at, col = done && s === bs ? 'var(--red)' : now ? 'var(--text)' : 'var(--faint)';
          const [x, y] = pos[s];
          o += K(`c${s}:${n}`, x, y, text(0, 0, n, `${NUM} fill="${col}"`), { from: [x, y + 12], fade: true, exit: [x, y - 12] });
        });
      }
      // counting stacks from the right end of the broken wall: the number travels along with the count
      if (step === 5 && sub === 0) {
        const lit = opt.lit ?? total, [cx, cy] = centre(bs, 18 - lit);   // (lit stacks are outlined in red, above)
        const [ix, iy] = [[0, -22], [-26, 0], [0, 24], [26, 0]][bs];
        // a plain number, like the counts round the table, ticking over as the count goes along
        o += K(`lit:${lit}`, cx + ix, cy + iy, text(0, 5, lit, `${NUM} fill="var(--red)"`), { fade: true, from: [cx + ix, cy + iy + 8], exit: [cx + ix, cy + iy - 8] });
      }
      // hands: tiles fly from the wall stack they were taken from; the dealer's are face up, the others' stand
      if (step >= 6) {
        const n = hands;
        // which stack the j-th tile in seat s's hand came from: 2 stacks a turn, East, South, West, North, 3 rounds,
        // then one tile each (two stacks shared) and East's extra from the next
        const fromStack = (s, j) => {
          const m = j < 12 ? 2 * (4 * Math.floor(j / 4) + s) + Math.floor((j % 4) / 2) : j === 12 ? 24 + (s >= 2 ? 1 : 0) : 26;
          const [ws, wi] = seq[Math.min(m, 26)], [x, y] = centre(ws, wi);
          return [x, y];
        };
        const tw = W - 1, th = LONG, row = 281 + th / 2;   // every tile is the wall's size; the row sits below the side walls' near ends, clear of the label under it
        // the others' tiles lie face down in a row in front of them, lengthwise like their wall. Each hand fills from
        // the back of the table forward, so every tile covers the sides of the one behind it.
        const HANDBACK = [null, lying(th, tw), lying(tw, th), lying(th, tw)];
        // the bottom player's hand lies face up (they're holding the phone); the others' face down
        const VIEW_END = [C - 100, row], END = [VIEW_END, [298, C + 80], [C + 80, 40], [43, C + 80]];   // just past the end of each hand
        const discarding = step === 7 && sub === 2;
        n.forEach((cnt, rel) => {
          const s = phys(rel);
          if (s === 0) {
            // step 7: the last tile of their full hand (14 for the dealer, 13 otherwise) is a flower, set aside at the
            // right and replaced from the end of the wall; then, if they're the dealer, their last tile goes out as the
            // first discard
            const NF = FLOWERS.length, fullHand = rel === 0 ? 14 : 13, keep = fullHand - NF, flowering = step === 7, dealerDiscards = discarding && rel === 0;
            const inRow = flowering ? (sub >= 1 ? fullHand - (dealerDiscards ? 1 : 0) : keep) : cnt;
            const x0 = C - ((inRow + (flowering ? NF : 0)) * (tw + 1) + (flowering ? 6 : 0)) / 2 + tw / 2;
            // (so they're already in hand when the flowers step sets them aside, at the right of the row)
            // while swapping flowers, the flower set aside shows bigger, so it's easy to see (back to its size after)
            const big = flowering && sub < 2 ? 1.6 : 1;
            for (let j = 0; j < cnt; j++) {
              const flower = j >= keep, at = flowering && flower ? x0 + (inRow + j - keep) * (tw + 1) + 6 + (big > 1 ? 4 : 0) : x0 + j * (tw + 1);
              o += K(`h0-${j}`, at, row, face(-tw / 2, -th / 2, tw, th, flower ? FLOWERS[j - keep] : HAND[j]), { from: fromStack(rel, j), sc: flowering && flower ? big : 1 });
            }
            if (flowering && sub >= 1) FLOWERS.forEach((_, f) => {
              const j = keep + f;
              o += dealerDiscards && f === NF - 1 ? K(`rep${f}`, ...DISCARD_AT[0], face(-tw / 2, -th / 2, tw, th, HAND[13]))
                : K(`rep${f}`, x0 + j * (tw + 1), row, face(-tw / 2, -th / 2, tw, th, HAND[j]), { from: centre(bs, bi) });
            });
            return;
          }
          // the dealer, when they're not the bottom player, discards first from the end of their hand
          const shown = discarding && rel === 0 ? cnt - 1 : cnt;
          for (let k = 0; k < shown; k++) {
            const off = (k - (cnt - 1) / 2) * W, from = fromStack(rel, k);
            if (s === 1) o += K(`h1-${k}`, 298, C + off, HANDBACK[1], { from });
            if (s === 2) o += K(`h2-${k}`, C + off, 40, HANDBACK[2], { from });
            if (s === 3) o += K(`h3-${k}`, 43, C + off, HANDBACK[3], { from });
          }
          if (discarding && rel === 0) o += K(`dd${s}`, ...DISCARD_AT[s], s % 2 ? face(-th / 2, -tw / 2, th, tw, 33, [0, -90, 180, 90][s]) : face(-tw / 2, -th / 2, tw, th, 33, 180), { from: END[s] });
        });
        // play: after the dealer's discard, the next three players round (on the dealer's right first) each draw the
        // next tile from the wall (it joins the end of their hand), then discard one face up in front of them.
        // opt.play counts the moves: 1 the first draws, 2 they discard, 3 the next draws, and so on.
        if (step === 7 && sub === 2 && opt.play !== undefined) {
          TURNS.forEach((rel, t) => {
            const s = phys(rel), drewAt = 2 * t + 1, end = END[s];
            const [ws, wi] = seq[Math.floor((53 + t) / 2)];
            if (opt.play === drewAt) o += K(`dr${s}`, ...end, s === 0 ? face(-tw / 2, -th / 2, tw, th, PLAYED[t]) : HANDBACK[s], { from: centre(ws, wi) });
            if (opt.play > drewAt) o += K(`dc${s}`, ...DISCARD_AT[s], s % 2 ? face(-th / 2, -tw / 2, th, tw, PLAYED[t], [0, -90, 180, 90][s]) : face(-tw / 2, -th / 2, tw, th, PLAYED[t], s ? 180 : 0), { from: end });
          });
        }
      }
      // dealing: an arrow flashes beside the wall the deal is taking from, pointing the way it goes, as the deal
      // starts and again each time it moves on to the next wall (keyed by the wall, so each one flashes once)
      if (step === 6) {   // (kept on to the end, so the last wall's flash plays out)
        const ws = seq[Math.min(full, 26)][0], at = 8;
        // a thin black arrow beside the middle of the wall, on the inside of the square (clear of the wall's tops and its sides, which
        // run down the page along E): past half the wall's depth, its sides' reach that way, and a little gap
        const [cx, cy] = centre(ws, 8.5), [dx, dy] = [[-1, 0], [0, 1], [1, 0], [0, -1]][ws], inward = [[0, -1], [-1, 0], [0, 1], [1, 0]][ws];
        const [, , sw, sh] = stackRect(ws, at), depth = ws % 2 ? sw : sh;
        const off = depth / 2 + Math.max(0, E[0] * inward[0] + E[1] * inward[1]) * 2 * T + 10;
        o += K(`dealdir${ws}`, cx + inward[0] * off, cy + inward[1] * off,
          `<path pathLength="1" d="M -16 0 H 15.5 M 12 -2.6 L 15.5 0 L 12 2.6" fill="none" stroke="var(--text)" stroke-width=".8" stroke-linecap="round" stroke-linejoin="round"/>`,
          { r: Math.atan2(dy, dx) * 180 / Math.PI, cls: 'deal-arrow' });   // (it draws itself on and drifts the way the deal goes: style.css)
      }
      // where flowers are replaced from: Figma's flower marker by the end of the wall, just past the split, which stays
      // put for the rest of the hand (no outlines or arrows on the wall, as in Figma's steps 6 and 7)
      if (step === 7 && (opt.flowers || sub >= 1) && opt.nextHand === undefined) {   // (not once the hand is over)
        const [cx, cy] = centre(bs, bi), cw = [[-1, 0], [0, 1], [1, 0], [0, -1]][bs];
        const k = (T + G) / 2, side = bs % 2 ? [E[0] * k, 0] : [0, E[1] * k];   // centred on the wall's green as it looks (its top and the green of its sides, which show down and to the right), across the wall
        o += K('flowerspot', cx + cw[0] * 17.3 + side[0], cy + cw[1] * 17.3 + side[1], `<g transform="translate(-12 -12)">${FLOWER}</g>`, { cls: 'bloom' });   // it blooms in (style.css)
      }
      this.place(o, !!opt.gather);
    }
  }
  // the pips alone, for the dice buttons in the steps
  const diePips = n => `<svg viewBox="0 0 100 100" aria-hidden="true">${PIPS[n].map(([px, py]) =>
    `<circle cx="${px * 100}" cy="${py * 100}" r="${n === 1 ? 15 : 8.5}" fill="${n === 1 || n === 4 ? '#c8141c' : '#111'}"/>`).join('')}</svg>`;
  // the drawing pieces, for exporting the design (e.g. to Figma)
  const parts = { body, jadeTop, face, die, lying, faceBody, STACK2, STACK2_PALE, up1, down1, thick, E, T, G, W, LONG, RR, C, stackRect, PIPS };
  return { TableView, diePips, parts };
})();

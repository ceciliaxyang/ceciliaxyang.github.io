// Guanyin mahjong tile: line art in the style of the carved, paint-filled strokes on real tiles.
// Run: node mahjong-coach/art/guanyin-tile.mjs  → writes one SVG per direction and preview.html beside this file.
// Drawn in the tiles' 60x80 face box, from two gongbi portraits: the praying one (veil, downcast eyes,
// palms together) and the sunset one (round halo, raised hand in blessing, mountains).
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const TILE = { red: "#c8141c", green: "#00803d", blue: "#0b3fa8", ink: "#111111" };
const FACE = "#ffffff";

/* A carved brush stroke along a cubic: it lands thin, swells, then lifts off to a point. */
function cub(p, t) {
  const u = 1 - t;
  return [0, 1].map((k) => u * u * u * p[0][k] + 3 * u * u * t * p[1][k] + 3 * u * t * t * p[2][k] + t * t * t * p[3][k]);
}
function brush(p, w, a = 0.25, b = 0.4) {
  const n = 32, L = [], R = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const [x, y] = cub(p, t), [x2, y2] = cub(p, Math.min(1, t + 0.01)), [x0, y0] = cub(p, Math.max(0, t - 0.01));
    let dx = x2 - x0, dy = y2 - y0;
    const l = Math.hypot(dx, dy) || 1;
    dx /= l; dy /= l;
    let f = t < a ? t / a : t > 1 - b ? (1 - t) / b : 1;
    f = Math.pow(Math.max(0, f), 0.55) * (0.8 + 0.2 * Math.sin(Math.PI * t));
    const h = Math.max(0.06, (w * f) / 2);
    L.push([x - dy * h, y + dx * h]);
    R.push([x + dy * h, y - dx * h]);
  }
  return "M" + [...L, ...R.reverse()].map((q) => `${q[0].toFixed(2)} ${q[1].toFixed(2)}`).join(" L") + "Z";
}

/* Each direction draws with its own palette (C) and line weight (K). */
let C = TILE, K = 1;
const st = (p, w, c, a, b) => `<path d="${brush(p, w * K, a, b)}" fill="${c}"/>`;
const mx = (p) => p.map(([x, y]) => [60 - x, y]);
const pair = (p, w, c, a, b) => st(p, w, c, a, b) + st(mx(p), w, c, a, b);

/* Halo: a full ring in two brush strokes; the veil's white ground hides the top of it. */
const halo = (cy = 30, r = 22, w = 1.15) =>
  st([[30, cy + r], [30 + r * 1.33, cy + r], [30 + r * 1.33, cy - r], [30, cy - r]], w, C.red, 0.12, 0.12) +
  st([[30, cy + r], [30 - r * 1.33, cy + r], [30 - r * 1.33, cy - r], [30, cy - r]], w, C.red, 0.12, 0.12);

const VEIL_SHAPE = "M30 4.2 C22 3.6 15.2 9 14.4 21 C13.6 33 12.6 44 7.8 55 C5.4 61 4.4 70 4.6 80 L55.4 80 C55.6 70 54.6 61 52.2 55 C47.4 44 46.4 33 45.6 21 C44.8 9 38 3.6 30 4.2Z";
function veil() {
  let s = `<path d="${VEIL_SHAPE}" fill="${FACE}"/>`;
  // outer edge: peaks over the head, falls over the shoulders and flares to the bottom
  s += pair([[30, 4.2], [22, 3.6], [15.2, 9], [14.4, 21]], 1.35, C.blue, 0.1, 0.25);
  s += pair([[14.4, 20.4], [13.6, 33], [12.6, 44], [7.8, 55]], 1.35, C.blue, 0.2, 0.25);
  s += pair([[8, 54.4], [5.4, 61], [4.4, 70], [4.6, 79]], 1.25, C.blue, 0.2, 0.45);
  // the soft crest of its front edge over the crown
  s += pair([[22.5, 11.4], [25, 8.6], [27.6, 9.8], [30, 8.8]], 0.8, C.blue, 0.3, 0.3);
  // inner edge, framing the hair, then hanging past the shoulders
  s += pair([[22.5, 11.4], [19.6, 14], [19, 20], [19.4, 27]], 1.0, C.blue, 0.2, 0.15);
  s += pair([[19.4, 26.6], [19.8, 36], [18.6, 45], [14.6, 54]], 1.0, C.blue, 0.15, 0.4);
  // one long fold down each side
  s += pair([[16.6, 30], [16.2, 40], [14.4, 50], [10.4, 60]], 0.7, C.blue, 0.35, 0.5);
  return s;
}

function head() {
  let s = "";
  // hair: a solid inked mass swept up under the veil, with fine strands cut into it
  s += `<path d="M22.9 32.2 C22.4 27 25.6 23.4 30 23.4 C34.4 23.4 37.6 27 37.1 32.2 L38.6 37.4 C40.4 31 40.6 21 38.1 16.2 C35.4 12.4 24.6 12.4 21.9 16.2 C19.4 21 19.6 31 21.4 37.4 Z" fill="${C.ink}"/>`;
  s += pair([[29, 23.6], [26, 22.8], [23.6, 25.4], [22.6, 29.6]], 0.32, FACE, 0.3, 0.5);
  s += pair([[28.6, 21.2], [25, 20.4], [22.4, 23], [21.6, 28]], 0.28, FACE, 0.3, 0.5);
  // crown: a small lotus on a white ground, green petals round a red jewel
  s += `<ellipse cx="30" cy="17.4" rx="5.4" ry="3.6" fill="${FACE}"/>`;
  s += `<circle cx="30" cy="17.4" r="1.75" fill="none" stroke="${C.green}" stroke-width="${0.7 * K}"/><circle cx="30" cy="17.4" r="0.75" fill="${C.red}"/>`;
  s += pair([[28, 18.4], [26.4, 19.2], [25, 18.2], [24.8, 16.4]], 0.75, C.green, 0.2, 0.35);
  s += pair([[28.4, 15.8], [27.6, 14.2], [28.4, 13.2], [29.6, 13.6]], 0.65, C.green, 0.2, 0.35);
  s += `<circle cx="30" cy="13.3" r="0.6" fill="${C.red}"/>`;
  // face: a fine contour from the temples round the full chin; ears with long lobes
  s += pair([[23, 31.6], [22.8, 37], [25, 42.6], [30, 44.6]], 0.6, C.ink, 0.25, 0.1);
  s += pair([[22.1, 32.4], [20.4, 32.8], [20.6, 36.6], [21.8, 39.8]], 0.5, C.ink, 0.3, 0.4);
  // long fine brows, the red dot between them
  s += pair([[23.7, 30.9], [24.9, 29.6], [27.2, 29.5], [28.7, 30.3]], 0.55, C.ink, 0.3, 0.55);
  s += `<circle cx="30" cy="30.6" r="0.72" fill="${C.red}"/>`;
  // downcast eyes: a lid that dips with a flick at the outer corner, and a fine line under it
  s += pair([[28.5, 33.6], [27.3, 34.7], [25.3, 34.7], [24, 33.3]], 0.75, C.ink, 0.2, 0.35);
  s += pair([[27.6, 35.6], [26.8, 35.9], [25.8, 35.9], [25, 35.5]], 0.3, C.ink, 0.3, 0.4);
  // nose, mouth, chin
  s += st([[30.6, 32.6], [31, 35], [31.3, 37], [30.2, 37.6]], 0.45, C.ink, 0.3, 0.3);
  s += st([[28.9, 37.9], [29.5, 38.1], [30.5, 38.1], [31.1, 37.9]], 0.35, C.ink, 0.3, 0.3);
  s += `<path d="M27.9 40.3 C28.8 39.5 29.5 39.6 30 40 C30.5 39.6 31.2 39.5 32.1 40.3 C31 41.6 29 41.6 27.9 40.3Z" fill="${C.red}"/>`;
  s += st([[28.4, 42.8], [29.3, 43.2], [30.7, 43.2], [31.6, 42.8]], 0.3, C.ink, 0.3, 0.3);
  // neck and its fold
  s += pair([[26.6, 43.6], [26.8, 45.6], [26.6, 47.2], [25.8, 48.6]], 0.55, C.ink, 0.2, 0.4);
  s += st([[27.2, 46.6], [29, 47.3], [31, 47.3], [32.8, 46.6]], 0.35, C.ink, 0.3, 0.3);
  return s;
}

function necklace() {
  let s = pair([[19.6, 46.6], [21.6, 51], [25.4, 53.6], [30, 54]], 0.75, C.blue, 0.2, 0.15); // robe neckline
  for (let i = 0; i <= 12; i++) {
    const [x, y] = cub([[23.6, 48.4], [25.6, 52.6], [34.4, 52.6], [36.4, 48.4]], i / 12);
    s += `<circle cx="${x.toFixed(2)}" cy="${y.toFixed(2)}" r="0.55" fill="${C.green}"/>`;
  }
  s += `<path d="M30 51.9 C31.2 53 31.1 54.6 30 55.2 C28.9 54.6 28.8 53 30 51.9Z" fill="${C.red}"/>`;
  s += `<path d="M26.6 51.3 C27.4 52 27.4 53 26.6 53.5 C25.8 53 25.8 52 26.6 51.3Z" fill="${C.green}"/>`;
  s += `<path d="M33.4 51.3 C34.2 52 34.2 53 33.4 53.5 C32.6 53 32.6 52 33.4 51.3Z" fill="${C.green}"/>`;
  return s;
}

/* Palms together in prayer, sleeves falling from the wrists. */
function prayingHands() {
  let s = "";
  s += pair([[30, 56.4], [26.6, 57.2], [24.9, 61.6], [25.3, 67.6]], 0.7, C.ink, 0.12, 0.2);
  s += pair([[25.3, 67.2], [25.5, 70], [26.2, 72], [27, 74]], 0.62, C.ink, 0.2, 0.4);
  s += st([[30, 57], [30.1, 62], [30, 67], [30, 72]], 0.42, C.ink, 0.2, 0.4);
  // fingers, a little longer each, and the thumbs folded along the palms
  for (const [y, x] of [[59.2, 27.6], [61.2, 26.4], [63.3, 25.6]]) s += pair([[x, y + 0.5], [x + 1, y + 0.2], [28.4, y - 0.1], [29.6, y - 0.4]], 0.34, C.ink, 0.3, 0.4);
  s += pair([[29.6, 64.4], [28, 65.4], [27.8, 68.2], [29.3, 70]], 0.45, C.ink, 0.25, 0.35);
  s += pair([[26.6, 71.2], [22, 71.8], [18.4, 74.2], [15.8, 80]], 0.95, C.blue, 0.15, 0.45);
  s += pair([[27.6, 74.4], [25, 75.2], [23, 77.2], [22.2, 80]], 0.7, C.blue, 0.2, 0.5);
  s += pair([[21.6, 54], [20.2, 59], [19.8, 63.6], [20.8, 69]], 0.65, C.blue, 0.3, 0.45);
  return s;
}

/* Her right hand raised in blessing (fingers up, palm out), with a green bangle and a falling sleeve. */
function blessingHand() {
  const line = (d, w = 0.55) => `<path d="${d}" fill="none" stroke="${C.ink}" stroke-width="${w * K}" stroke-linecap="round" stroke-linejoin="round"/>`;
  let s = `<path d="M13.4 68 L12.6 57.4 C12.6 55.6 14.6 55.6 14.6 57.4 L14.6 55 C14.6 53.2 16.6 53.2 16.6 55 L16.8 54.6 C16.8 52.8 18.8 52.8 18.8 54.6 L18.8 58.6 C19.6 57.6 21 57.6 21 59 L20.6 63 C20.2 66 18.8 67.6 18 69 Z" fill="${FACE}"/>`;
  s += line("M13.4 68 L12.6 57.4 C12.6 55.6 14.6 55.6 14.6 57.4");          // little finger and palm edge
  s += line("M14.6 58.6 L14.6 55 C14.6 53.2 16.6 53.2 16.6 55 L16.7 58.4");  // ring finger
  s += line("M16.7 55.2 C16.8 52.8 18.8 52.8 18.8 54.6 L18.8 59.4");         // middle finger
  s += line("M18.8 59.4 C19.6 57.6 21 57.6 21 59 L20.6 63 C20.2 66 18.8 67.6 18 69"); // thumb
  s += line("M18.8 60.6 C17.6 61 17.2 62.4 18.2 63.2", 0.4);                  // thumb meets finger
  s += line("M14.4 64.6 C15.6 65.4 17 65.2 18 64.4", 0.35);                    // palm crease
  s += st([[12.8, 68.6], [14.4, 69.8], [16.8, 69.8], [18.4, 69]], 0.95, C.green, 0.2, 0.2); // bangle
  s += st([[12.6, 70], [9, 72.6], [6.6, 76], [5.6, 80]], 1.0, C.blue, 0.15, 0.4);
  s += st([[18.4, 70], [19.2, 73], [20.6, 76.6], [22.6, 80]], 0.9, C.blue, 0.15, 0.4);
  return s;
}

/* Far ridges behind her, engraved in green with a few texture strokes. */
function mountains() {
  let s = "";
  for (const [p, w] of [
    [[[60, 52], [56, 46], [54, 44], [51, 47.6]], 0.9], [[[51.8, 47], [49, 49], [48.4, 52], [47.4, 56]], 0.8],
    [[[60, 60], [57.4, 56], [55.6, 55], [53, 58]], 0.75],
    [[[0, 48], [3, 43.4], [5.4, 42.4], [8.6, 46]], 0.9], [[[8, 45.4], [9.6, 47], [10.4, 50], [11.4, 53]], 0.8],
  ]) s += st(p, w, C.green, 0.2, 0.4);
  for (const [x, y] of [[54.2, 47], [55.6, 49.4], [4.2, 45.6], [5.6, 48.2], [56.6, 58]])
    s += st([[x, y], [x - 0.4, y + 0.8], [x - 0.8, y + 1.6], [x - 1.3, y + 2.4]], 0.45, C.green, 0.3, 0.4);
  return s;
}

/* Robe below the neckline for the blessing pose: the veil's ends and a sash. */
function robe() {
  let s = pair([[22, 54], [21.6, 60], [22.6, 68], [24.6, 80]], 0.7, C.blue, 0.3, 0.4);
  s += st([[24, 62], [27, 64], [33, 64], [36, 62]], 0.8, C.blue, 0.2, 0.2);
  s += st([[30, 64.4], [29.6, 69], [30.6, 74], [29.4, 80]], 0.6, C.blue, 0.2, 0.4);
  return s;
}

/* Carved look: each groove is a touch darker on its upper-left wall, and the paint isn't perfectly even. */
const DEFS = `<defs><filter id="carve" x="-5%" y="-5%" width="110%" height="110%">
<feOffset in="SourceAlpha" dx="0.18" dy="0.22" result="o"/>
<feComposite in="SourceAlpha" in2="o" operator="out" result="wall"/>
<feFlood flood-color="#000" flood-opacity=".35"/><feComposite in2="wall" operator="in" result="shade"/>
<feTurbulence type="fractalNoise" baseFrequency="1.6" numOctaves="2" seed="4" result="n"/>
<feDisplacementMap in="SourceGraphic" in2="n" scale="0.28" result="rough"/>
<feMerge><feMergeNode in="rough"/><feMergeNode in="shade"/></feMerge></filter></defs>`;
const wrap = (art) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 60 80">${DEFS}<g filter="url(#carve)">${art}</g></svg>`;
const kai = `'LXGW WenKai TC','Kaiti TC','STKaiti','KaiTi',serif`;

const DIRECTIONS = [
  {
    id: "a-prayer", name: "A · Prayer",
    note: "The praying portrait: veil, downcast eyes, palms together. All four tile inks.",
    draw() { C = TILE; K = 1; return halo() + veil() + head() + necklace() + prayingHands(); },
  },
  {
    id: "b-blessing", name: "B · Blessing at sunset",
    note: "The sunset portrait: a big red sun-halo, raised hand, green mountains behind.",
    draw() {
      C = TILE; K = 1;
      return mountains() + halo(29, 24, 1.4) + veil() + head() + necklace() + robe() + blessingHand();
    },
  },
  {
    id: "c-one-ink", name: "C · One ink, close up",
    note: "Just her face, cropped close and carved in one blue, like a 1 Bamboo or a dragon; only the dot and lips stay red.",
    draw() {
      C = { red: TILE.red, green: TILE.blue, blue: TILE.blue, ink: TILE.blue }; K = 0.85;
      return `<g transform="translate(30 41) scale(1.62) translate(-30 31)"><g transform="translate(0 -62)">${halo(30, 21, 0.9) + veil() + head() + necklace()}</g></g>`;
    },
  },
  {
    id: "d-bonus", name: "D · Bonus tile",
    note: "Laid out like the flower and season tiles: a smaller figure with her name, 觀音, carved in red in the corner.",
    draw() {
      C = TILE; K = 1.1;
      const fig = `<g transform="translate(-4 10) scale(0.88)">${halo() + veil() + head() + necklace() + prayingHands()}</g>`;
      const name = ["觀", "音"].map((ch, i) => `<text x="52.5" y="${10.5 + i * 10}" font-size="9.6" text-anchor="middle" font-family="${kai}" font-weight="700" fill="${TILE.red}">${ch}</text>`).join("");
      return fig + name;
    },
  },
];

const here = dirname(fileURLToPath(import.meta.url));
const tile = (svg, w) => `<div class="tile" style="--w:${w}px">${svg.replace("<svg ", '<svg class="f" ')}</div>`;
let rows = "";
for (const d of DIRECTIONS) {
  const svg = wrap(d.draw());
  writeFileSync(join(here, `guanyin-${d.id}.svg`), svg);
  rows += `<section><h2>${d.name}</h2><p>${d.note}</p><div class="row">${tile(svg, 300)}${tile(svg, 64)}${tile(svg, 40)}</div></section>`;
}
writeFileSync(join(here, "preview.html"), `<!doctype html><meta charset="utf-8"><title>Guanyin tile directions</title>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=LXGW+WenKai+TC:wght@700&display=block&text=%E8%A7%80%E9%9F%B3">
<style>body{margin:0;background:#2f6e57;color:#eef5f1;display:grid;grid-template-columns:repeat(2,1fr);gap:28px;padding:32px;font:13px/1.4 system-ui}
h2{font-size:15px;margin:0 0 4px}p{margin:0 0 18px;opacity:.8;min-height:54px}.row{display:flex;gap:18px;align-items:flex-end}
.tile{width:var(--w);height:calc(var(--w)*1.333);border-radius:calc(var(--w)*.16);background:linear-gradient(#fff,#f3f1ea);flex-shrink:0;
box-shadow:inset 0 0 0 1px rgba(0,0,0,.05),0 calc(var(--w)*.14) 0 #dcd9cf,0 calc(var(--w)*.14 + 1px) 0 #c2c2ba,0 calc(var(--w)*.2) calc(var(--w)*.3) rgba(0,0,0,.25);margin-bottom:calc(var(--w)*.15)}
.f{display:block;width:100%;height:100%;padding:8% 6%;box-sizing:border-box;overflow:hidden}</style>
${rows}`);

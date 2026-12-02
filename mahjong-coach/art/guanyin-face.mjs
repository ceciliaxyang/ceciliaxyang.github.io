// Guanyin tile, round 2: the three-quarter praying portrait (head turned and bowed to her right, full cheeks,
// small chin, veil, palms together). Same carved-stroke look as guanyin-tile.mjs; the four variants differ only
// in how the face shape is drawn.
// Run: node mahjong-coach/art/guanyin-face.mjs → writes guanyin-face-*.svg and face-preview.html beside this file.
//
// Points are traced in the reference painting's own pixels (680 wide) and mapped onto the 60x80 tile face.
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const RED = "#c8141c", GREEN = "#00803d", BLUE = "#0b3fa8", INK = "#111111", FACE = "#ffffff";
const S = 0.07;
const R = ([x, y]) => [30 + (x - 320) * S, y * S - 1.15];
const f2 = (n) => n.toFixed(2);

function cub(p, t) {
  const u = 1 - t;
  return [0, 1].map((k) => u * u * u * p[0][k] + 3 * u * u * t * p[1][k] + 3 * u * t * t * p[2][k] + t * t * t * p[3][k]);
}
/* A carved stroke along a chain of cubics (reference px). width(t) gives the full width at t in 0..1. */
function sweep(chain, width) {
  const segs = [];
  for (let i = 0; i + 3 < chain.length; i += 3) segs.push(chain.slice(i, i + 4).map(R));
  const pts = [];
  for (let s = 0; s < segs.length; s++) for (let i = s ? 1 : 0; i <= 24; i++) pts.push(cub(segs[s], i / 24));
  const L = [], Rr = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    let dx = b[0] - a[0], dy = b[1] - a[1];
    const l = Math.hypot(dx, dy) || 1;
    dx /= l; dy /= l;
    const h = Math.max(0.05, width(i / (pts.length - 1)) / 2);
    L.push([pts[i][0] - dy * h, pts[i][1] + dx * h]);
    Rr.push([pts[i][0] + dy * h, pts[i][1] - dx * h]);
  }
  return "M" + [...L, ...Rr.reverse()].map((q) => `${f2(q[0])} ${f2(q[1])}`).join(" L") + "Z";
}
/* The usual brush: lands thin, swells, lifts off to a point. */
const taper = (w, a = 0.25, b = 0.4) => (t) => {
  let f = t < a ? t / a : t > 1 - b ? (1 - t) / b : 1;
  return w * Math.pow(Math.max(0, f), 0.55) * (0.8 + 0.2 * Math.sin(Math.PI * t));
};
const st = (chain, w, c, a, b) => `<path d="${sweep(chain, taper(w, a, b))}" fill="${c}"/>`;
/* A closed shape traced in reference px: "M x y C x y x y x y ..." */
const shape = (d, fill) => {
  const path = `<path d="${d.replace(/(-?\d+\.?\d*)[ ,](-?\d+\.?\d*)/g, (m, x, y) => R([+x, +y]).map(f2).join(" "))}" fill="${fill}"/>`;
  // white grounds sit outside the carve filter, so their edges don't leave grey seams
  return fill === FACE ? `</g>${path}<g filter="url(#carve)">` : path;
};
const dot = (p, r, c) => { const [x, y] = R(p); return `<circle cx="${f2(x)}" cy="${f2(y)}" r="${r}" fill="${c}"/>`; };

/* ---------- the figure, shared by every variant ---------- */

const halo = () => {
  const [cx, cy] = R([310, 400]), r = 22, k = r * 1.33;
  const arc = (sx) => `<path d="${sweep0([[cx, cy + r], [cx + sx * k, cy + r], [cx + sx * k, cy - r], [cx, cy - r]], taper(1.15, 0.12, 0.12))}" fill="${RED}"/>`;
  return arc(1) + arc(-1);
};
// sweep in tile units (for the halo, which is placed in tile space)
function sweep0(p, width) {
  const L = [], Rr = [];
  for (let i = 0; i <= 48; i++) {
    const t = i / 48, q = cub(p, t), a = cub(p, Math.max(0, t - 0.01)), b = cub(p, Math.min(1, t + 0.01));
    let dx = b[0] - a[0], dy = b[1] - a[1];
    const l = Math.hypot(dx, dy) || 1, h = width(t) / 2;
    dx /= l; dy /= l;
    L.push([q[0] - dy * h, q[1] + dx * h]); Rr.push([q[0] + dy * h, q[1] - dx * h]);
  }
  return "M" + [...L, ...Rr.reverse()].map((q) => `${f2(q[0])} ${f2(q[1])}`).join(" L") + "Z";
}

// the figure's outline, filled white so the halo passes behind her
const SILHOUETTE = "M135 195 C140 120 230 70 330 75 C420 80 470 130 500 230 C530 350 550 480 575 600 C610 720 640 830 665 922 L690 1160 L20 1160 C20 1050 30 940 60 860 C120 760 190 680 240 615 C200 585 182 520 190 445 L160 330 Z";

function veil() {
  let s = shape(SILHOUETTE, FACE);
  // outer edge, from the curl at her left temple over the head and down the right shoulder
  s += st([[150, 330], [120, 280], [118, 220], [135, 195], [150, 120], [230, 72], [330, 75]], 1.3, BLUE, 0.15, 0.05);
  s += st([[330, 75], [420, 80], [475, 130], [500, 230], [530, 350], [550, 480], [575, 600]], 1.35, BLUE, 0.05, 0.15);
  s += st([[575, 600], [610, 720], [640, 830], [665, 922], [680, 1000], [688, 1080], [690, 1160]], 1.25, BLUE, 0.1, 0.4);
  // the folded front edge, a little inside the outer edge
  s += st([[160, 300], [150, 250], [160, 200], [190, 165], [240, 120], [320, 108], [380, 125]], 0.85, BLUE, 0.3, 0.35);
  // the opening on her right, past the hair and down the shoulder
  s += st([[340, 175], [410, 170], [460, 230], [478, 330], [490, 450], [492, 560], [500, 680]], 1.0, BLUE, 0.2, 0.1);
  s += st([[500, 680], [510, 800], [535, 950], [555, 1160]], 0.95, BLUE, 0.1, 0.45);
  // left side, falling from behind her cheek past the hands
  s += st([[238, 612], [190, 680], [120, 760], [62, 860], [30, 940], [20, 1050], [20, 1160]], 1.25, BLUE, 0.15, 0.4);
  // folds
  s += st([[515, 380], [535, 500], [555, 640], [590, 790]], 0.7, BLUE, 0.35, 0.5);
  s += st([[520, 700], [545, 820], [575, 960], [600, 1100]], 0.7, BLUE, 0.35, 0.5);
  s += st([[215, 700], [165, 770], [120, 860], [95, 980]], 0.7, BLUE, 0.35, 0.5);
  return s;
}

function hair() {
  let s = shape("M185 440 C180 390 210 345 270 335 C330 325 395 345 415 400 C423 425 424 440 420 452 L448 456 C455 520 460 570 462 612 C474 540 482 420 472 330 C462 240 400 190 320 175 C250 165 185 200 165 260 C150 320 165 400 185 440 Z", INK);
  // fine strands cut into the hair, swept back from the hairline
  s += st([[200, 400], [215, 360], [255, 335], [310, 330]], 0.3, FACE, 0.3, 0.5);
  s += st([[350, 330], [390, 340], [415, 375], [425, 410]], 0.28, FACE, 0.3, 0.5);
  s += st([[185, 330], [200, 280], [250, 250], [300, 245]], 0.28, FACE, 0.3, 0.5);
  // crown: a round medallion with flowers on a white ground
  s += shape("M175 250 C175 200 215 185 255 188 C305 192 345 220 345 265 C345 300 300 318 255 318 C210 318 175 295 175 250 Z", FACE);
  const [cx, cy] = R([248, 255]);
  s += `<circle cx="${f2(cx)}" cy="${f2(cy)}" r="2.3" fill="none" stroke="${GREEN}" stroke-width="0.75"/><circle cx="${f2(cx)}" cy="${f2(cy)}" r="1.2" fill="none" stroke="${GREEN}" stroke-width="0.4"/>`;
  s += dot([248, 255], 0.55, RED) + dot([310, 238], 0.7, RED) + dot([322, 285], 0.6, RED) + dot([208, 195], 0.55, RED);
  s += st([[290, 225], [305, 210], [322, 215], [330, 232]], 0.6, GREEN, 0.25, 0.35);
  s += st([[200, 300], [190, 285], [188, 262], [196, 245]], 0.6, GREEN, 0.25, 0.35);
  s += st([[280, 300], [300, 305], [320, 300], [335, 290]], 0.55, GREEN, 0.25, 0.35);
  return s;
}

/* Features: brows, the red dot, downcast eyes, nose, lips. The same in every variant. */
function features(nose = true) {
  let s = "";
  s += st([[192, 452], [205, 440], [230, 436], [256, 442]], 0.5, INK, 0.3, 0.5);
  s += st([[292, 441], [315, 432], [345, 428], [373, 434]], 0.55, INK, 0.3, 0.5);
  s += dot([277, 412], 0.72, RED);
  // lids dip, with a flick at the outer corner; the near eye is longer
  s += st([[203, 482], [214, 494], [236, 499], [253, 492]], 0.62, INK, 0.15, 0.3);
  s += st([[290, 490], [312, 499], [342, 494], [373, 470]], 0.75, INK, 0.3, 0.12);
  s += st([[218, 507], [228, 510], [240, 509], [248, 505]], 0.25, INK, 0.3, 0.4);
  s += st([[305, 508], [320, 512], [338, 509], [352, 500]], 0.28, INK, 0.3, 0.4);
  // nose: the bridge rises out of her left brow, then the tip and nostril
  if (nose) s += st([[262, 488], [262, 510], [256, 530], [258, 545]], 0.3, INK, 0.4, 0.3);
  s += st([[252, 548], [262, 558], [282, 558], [292, 548]], 0.42, INK, 0.25, 0.3);
  // lips: a small bow, the near corner a touch lower
  s += shape("M262 580 C270 573 278 569 285 573 C291 569 300 570 314 578 C305 592 275 596 262 580 Z", RED);
  s += st([[266, 580], [280, 582], [296, 581], [310, 579]], 0.22, "#7a0a0f", 0.3, 0.3);
  return s;
}

function ear() {
  let s = shape("M420 445 C440 440 452 460 448 500 C446 525 440 545 438 565 C430 560 422 540 420 520 Z", FACE);
  s += st([[420, 445], [440, 440], [452, 462], [448, 500], [446, 525], [440, 548], [438, 568]], 0.5, INK, 0.2, 0.25);
  s += st([[428, 470], [438, 480], [438, 500], [432, 512]], 0.3, INK, 0.3, 0.4);
  s += shape("M440 568 C448 575 449 590 441 598 C433 590 434 575 440 568 Z", GREEN); // jade earring
  return s;
}

function neckAndJewels() {
  let s = "";
  s += st([[425, 600], [428, 640], [440, 680], [458, 705]], 0.55, INK, 0.2, 0.4);           // near side of the neck
  s += st([[320, 688], [360, 700], [405, 698], [440, 686]], 0.32, INK, 0.3, 0.3);           // neck rings
  s += st([[335, 715], [370, 723], [410, 721], [445, 710]], 0.28, INK, 0.3, 0.3);
  for (let i = 0; i <= 14; i++) {
    const [x, y] = cub([[255, 690], [300, 752], [400, 768], [462, 712]], i / 14);
    s += dot([x, y], 0.55, GREEN);
  }
  s += shape("M345 752 C360 765 358 785 345 795 C332 785 330 765 345 752 Z", RED);
  s += shape("M402 755 C412 764 412 778 402 785 C392 778 392 764 402 755 Z", GREEN);
  s += shape("M445 735 C454 744 454 757 445 763 C436 757 436 744 445 735 Z", GREEN);
  s += st([[255, 700], [300, 790], [400, 830], [495, 760]], 0.75, BLUE, 0.2, 0.2);           // robe neckline
  return s;
}

function hands() {
  let s = shape("M232 700 C212 730 200 800 205 870 C208 930 215 980 225 1040 L338 1040 C348 980 352 920 345 850 C335 780 300 720 262 698 C250 692 240 694 232 700 Z", FACE);
  s += st([[250, 696], [232, 700], [212, 730], [200, 800], [205, 870], [208, 930], [215, 985], [226, 1040]], 0.68, INK, 0.08, 0.2);
  s += st([[250, 696], [262, 698], [300, 720], [335, 780], [345, 850], [352, 920], [346, 985], [338, 1040]], 0.68, INK, 0.05, 0.2);
  s += st([[247, 708], [258, 780], [268, 880], [278, 1020]], 0.4, INK, 0.15, 0.4);           // between the palms
  for (const [y, len] of [[728, 50], [762, 62], [800, 72]]) s += st([[262, y], [262 + len * 0.4, y + 6], [262 + len * 0.75, y + 14], [262 + len, y + 24]], 0.32, INK, 0.3, 0.4);
  s += st([[272, 868], [300, 880], [305, 930], [286, 965]], 0.42, INK, 0.25, 0.35);         // thumb
  s += st([[212, 820], [228, 812], [240, 820], [248, 840]], 0.3, INK, 0.3, 0.4);             // far hand's fingers
  // sleeves falling from the wrists
  s += st([[226, 1040], [170, 1060], [110, 1100], [80, 1160]], 0.95, BLUE, 0.15, 0.45);
  s += st([[338, 1040], [400, 1065], [450, 1110], [470, 1160]], 0.95, BLUE, 0.15, 0.45);
  return s;
}

/* ---------- the face shape: four ways to draw it ---------- */
// Far cheek (her right, the side she turns towards), chin, near cheek running up to the ear.
const FAR = [[190, 445], [180, 520], [198, 585], [240, 615]];
const CHIN = [[240, 615], [262, 638], [292, 646], [318, 638]];
const NEAR = [[318, 638], [356, 630], [400, 610], [418, 580], [424, 566], [426, 555], [424, 545]];
const DOUBLE_CHIN = [[298, 656], [340, 662], [388, 650], [420, 624]];

const FACES = {
  // one even line all the way round, closed under the chin
  closed: () => st([...FAR, ...CHIN.slice(1), ...NEAR.slice(1)], 0.62, INK, 0.05, 0.08),

  // gongbi "lost and found": a hairline along the far cheek, the chin, and only the lower jaw on the near side,
  // where the light hits; a fine second chin below
  broken: () =>
    st([...FAR, ...CHIN.slice(1)], 0.48, INK, 0.25, 0.35) +
    st([[330, 636], [366, 628], [404, 606], [422, 560]], 0.45, INK, 0.3, 0.5) +
    st(DOUBLE_CHIN, 0.3, INK, 0.3, 0.4),

  // full-moon face: cheeks pushed out, a heavy near jaw, a firm double chin
  moon: () => {
    const c = [305, 520], k = 1.07;
    const grow = (pts) => pts.map(([x, y]) => [c[0] + (x - c[0]) * k, c[1] + (y - c[1]) * k]);
    return st(grow([...FAR, ...CHIN.slice(1)]), 0.6, INK, 0.15, 0.05) +
      `<path d="${sweep(grow([...CHIN.slice(-1), ...NEAR.slice(1)]), (t) => 0.55 + 0.55 * Math.sin(Math.PI * Math.min(1, t * 1.3)) * (1 - t * 0.5))}" fill="${INK}"/>` +
      st(grow(DOUBLE_CHIN), 0.5, INK, 0.2, 0.3) +
      st([[300, 678], [345, 686], [395, 678], [430, 660]], 0.3, INK, 0.3, 0.4);
  },

  // one calligraphic sweep: starts heavy at the ear, thins along the jaw, presses again at the chin,
  // and lifts off to a hairline up the far cheek; the nose joins the brow in one stroke
  sweep: () => {
    const chain = [...NEAR].reverse().concat([...CHIN].reverse().slice(1), [...FAR].reverse().slice(1));
    const w = (t) => 0.25 + 0.95 * Math.exp(-((t - 0.08) ** 2) / 0.006) + 0.75 * Math.exp(-((t - 0.5) ** 2) / 0.01) + 0.25 * (1 - t);
    return `<path d="${sweep(chain, (t) => w(t) * Math.min(1, (1 - t) / 0.15))}" fill="${INK}"/>` +
      st([[236, 440], [254, 440], [264, 472], [258, 515], [254, 535], [256, 545], [260, 548]], 0.36, INK, 0.1, 0.2);
  },
};

const VARIANTS = [
  { id: "closed", name: "1 · Closed contour", note: "One even line all the way round, like the outline of a character's stroke.", face: FACES.closed },
  { id: "broken", name: "2 · Lost and found", note: "Gongbi style: a hairline far cheek and chin, only the lower jaw on the lit side, a fine second chin.", face: FACES.broken },
  { id: "moon", name: "3 · Full moon", note: "Cheeks pushed out and a heavy near jaw: the round, full face of the painting, a bit exaggerated.", face: FACES.moon },
  { id: "sweep", name: "4 · One brush sweep", note: "A single pressed-and-lifted stroke from ear to chin to temple; the nose grows out of her brow.", face: FACES.sweep, nose: false },
];

const DEFS = `<defs><filter id="carve" x="-5%" y="-5%" width="110%" height="110%">
<feOffset in="SourceAlpha" dx="0.18" dy="0.22" result="o"/>
<feComposite in="SourceAlpha" in2="o" operator="out" result="wall"/>
<feFlood flood-color="#000" flood-opacity=".35"/><feComposite in2="wall" operator="in" result="shade"/>
<feTurbulence type="fractalNoise" baseFrequency="1.6" numOctaves="2" seed="4" result="n"/>
<feDisplacementMap in="SourceGraphic" in2="n" scale="0.28" result="rough"/>
<feMerge><feMergeNode in="rough"/><feMergeNode in="shade"/></feMerge></filter></defs>`;

const here = dirname(fileURLToPath(import.meta.url));
const tile = (svg, w) => `<div class="tile" style="--w:${w}px">${svg.replace("<svg ", '<svg class="f" ')}</div>`;
let rows = "";
for (const v of VARIANTS) {
  const art = halo() + veil() + hair() + ear() + v.face() + features(v.nose !== false) + neckAndJewels() + hands();
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 60 80">${DEFS}<g filter="url(#carve)">${art}</g></svg>`;
  writeFileSync(join(here, `guanyin-face-${v.id}.svg`), svg);
  const face = svg.replace('viewBox="0 0 60 80"', 'viewBox="17.5 20 24 30" class="face"');
  rows += `<section><h2>${v.name}</h2><p>${v.note}</p><div class="row">${tile(svg, 230)}${face}<div class="small">${tile(svg, 64)}${tile(svg, 40)}</div></div></section>`;
}
writeFileSync(join(here, "face-preview.html"), `<!doctype html><meta charset="utf-8"><title>Guanyin face shapes</title>
<style>body{margin:0;background:#2f6e57;color:#eef5f1;display:grid;grid-template-columns:repeat(2,1fr);gap:28px;padding:32px;font:13px/1.4 system-ui}
h2{font-size:15px;margin:0 0 4px}p{margin:0 0 18px;opacity:.8;min-height:36px}.row{display:flex;gap:18px;align-items:flex-end}.face{width:240px;height:300px;background:#fff;border-radius:16px;flex-shrink:0}.small{display:flex;flex-direction:column;gap:14px;align-items:center}
.tile{width:var(--w);height:calc(var(--w)*1.333);border-radius:calc(var(--w)*.16);background:linear-gradient(#fff,#f3f1ea);flex-shrink:0;
box-shadow:inset 0 0 0 1px rgba(0,0,0,.05),0 calc(var(--w)*.14) 0 #dcd9cf,0 calc(var(--w)*.14 + 1px) 0 #c2c2ba,0 calc(var(--w)*.2) calc(var(--w)*.3) rgba(0,0,0,.25);margin-bottom:calc(var(--w)*.15)}
.f{display:block;width:100%;height:100%;padding:8% 6%;box-sizing:border-box;overflow:hidden}</style>
${rows}`);

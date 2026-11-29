/* Mahjong Setup: the table picture on top, the steps below in one of two views:
   the timeline (every step down a line; the selected one opens to its instruction) or step by step (one at a time,
   with Back and Next). Either way, selecting a step plays its animation. The picture is one table throughout:
   moving on a step carries on from where the last animation ended. */

const KEY = 'mahjong-setup:v3';
const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ═════════ state ═════════ */
// hand: which hand of the game this is; prev: who won the last one (so the steps can say who deals now)
// dealerSeat: where the dealer sits, seen from the phone holder (0 them, 1 on their right, 2 opposite, 3 on their left)
const state = { step: 0, view: 0, dice: [3, 5, 2], winner: 'you', hand: 1, prev: null, dealerSeat: 0 };
try {
  const saved = JSON.parse(localStorage.getItem(KEY));
  if (saved) Object.assign(state, { step: saved.step || 0, view: 0, dice: saved.dice || state.dice, winner: saved.winner || 'you', hand: saved.hand || 1, prev: saved.prev ?? null, dealerSeat: saved.dealerSeat || 0 });
} catch (e) { /* start fresh */ }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* storage blocked: progress just isn't kept */ } };

const total = () => state.dice[0] + state.dice[1] + state.dice[2];
const diceFor = t => { const a = Math.min(6, t - 2), b = Math.min(6, t - a - 1); return [a, b, t - a - b]; };
const breakSeat = () => (total() - 1) % 4;
const last = STEPS.length - 1;
const WINNERS = [['you', 'Dealer'], ['other', 'Someone else'], ['draw', 'No one']];

const actions = {
  pick(i) { state.step = i; },
  view(v) { state.view = v; },   // (the switch is hidden for now, so this isn't reachable)
  next() { if (state.step < last) state.step++; else actions.newHand(); },
  // the next hand: back to building the wall, remembering how this one ended. The phone stays with the same person
  // all game, so the picture is always drawn from their seat, and the dealer moves round it.
  newHand() {
    // someone other than the dealer won: the deal passes to the player on the dealer's right
    if (state.winner === 'other') state.dealerSeat = (state.dealerSeat + 1) % 4;
    state.prev = state.winner; state.hand = (state.hand || 1) + 1; state.winner = 'you'; state.step = 0;
  },
  prev() { if (state.step > 0) state.step--; },
  // the dice total, 3 to 18; the picture throws three dice that add up to it
  total(d) { state.dice = diceFor(Math.min(18, Math.max(3, total() + d))); },
  winner(k) { state.winner = WINNERS[k][0]; },
};
/* Starting the next hand, in the step list: the list goes back to the top as every step closes, then the new hand's
   note (who deals) and the first step open together. opening: 1 while all the steps are closed (and the last hand's
   note, if any, goes), 0 the rest of the time. */
let opening = 0, openTimers = [];
// A scroll to the top driven frame by frame (eased, about half a second): the browser's own smooth scroll stops short
// when the list gets shorter under it, as it does while a card closes
let scrolling = 0;
function scrollToTop(el, ms = 480) {
  cancelAnimationFrame(scrolling);
  const from = el.scrollTop, t0 = performance.now();
  if (from <= 0) return;
  const ease = p => 1 - (1 - p) ** 3;
  const step = now => {
    const p = Math.min(1, (now - t0) / ms);
    el.scrollTop = Math.min(from * (1 - ease(p)), el.scrollHeight - el.clientHeight);
    if (p < 1) scrolling = requestAnimationFrame(step);
  };
  scrolling = requestAnimationFrame(step);
}
function act(name, arg) {
  openTimers.forEach(clearTimeout); openTimers = []; opening = 0; cancelAnimationFrame(scrolling);
  const before = { step: state.step, dice: total(), winner: state.winner };
  if (name === 'newHand') {
    opening = 1;
    scrollToTop($('#timeline'));   // straight back to the top, the last card closing as it goes
    actions.newHand(); save(); render();
    reshuffle();
    openTimers = [setTimeout(() => { opening = 0; render(); }, 550)];   // then the new hand's note and the first step open together
    return;
  }
  actions[name](arg); save(); render();
  if (state.step !== before.step) picture(state.step);
  else if (total() !== before.dice || state.winner !== before.winner) picture(state.step, 'redo');
}

/* ═════════ the picture ═════════
   Only one animation ever runs (more than one at a time is too much for the Claude iPhone app).
   Next step, back, or any jump: the tiles glide from the last picture into that step's start, then it plays.
   ('hold': fade to the last picture instead, without playing.) */
const $ = s => document.querySelector(s);
const svg = $('#table');
const table = new TABLE.TableView(svg);
let player = null, shown = null, fading = null;

function picture(i, how) {
  stopReshuffle();
  table.dealer = state.dealerSeat; table.laterHand = state.hand > 1;   // from the second hand on, the seats are known from the start
  clearTimeout(fading); fading = null;
  if (player) player.pause();
  if (!how) how = shown === null ? 'fade' : 'glide';   // any step, in order or not: the tiles glide from the last picture into this step's start, then it plays
  if (how === 'redo') how = STEPS[i].dice ? 'end' : 'glide';   // new dice just change the faces; a new winner replays
  if (REDUCED) how = 'hold';
  shown = i;
  const tl = ANIM.TIMELINES[STEPS[i].tl](state.dice, { winner: state.winner });
  const start = () => {
    player = new ANIM.Player(table, svg, tl, state.dice, () => {},
      { start: how === 'fade' ? 'snap' : how === 'hold' ? 'end' : how, snap: how === 'hold', loop: false, onEnd: controls });
    if (how === 'glide' || how === 'fade') player.play();
    controls();
  };
  if (how !== 'fade' && how !== 'hold') return start();
  svg.classList.add('fade');
  fading = setTimeout(() => { fading = null; start(); svg.getBoundingClientRect(); svg.classList.remove('fade'); }, 200);
}

// the picture's play, pause and replay icons are Figma's (Setup / Play button); replay is a word with its icon
const ICONS = {
  pause: '<svg viewBox="0 0 8 11"><path d="M7.5 0V10.5H4.5V0H7.5ZM3 0V10.5H0V0H3Z" fill="currentColor"/></svg>',
  play: '<svg viewBox="0 0 10 11"><path d="M1.128.102C.955.002.753-.026.559.025.399.067.257.161.156.292.055.424 0 .585 0 .75v9.195c0 .132.035.261.101.375.066.114.161.209.276.274.114.066.244.1.376.1.132 0 .261-.035.375-.101l7.881-4.598c.113-.066.206-.161.271-.274.065-.114.1-.242.1-.373 0-.131-.034-.26-.099-.373-.065-.114-.159-.208-.272-.275L1.128.102Z" fill="currentColor"/></svg>',
  list: '<svg viewBox="-2 -2 16 16" aria-hidden="true"><path fill="currentColor" d="M11.25 8.81C11.66 8.81 12 9.15 12 9.56V11.25C12 11.66 11.66 12 11.25 12H.75C.34 12 0 11.66 0 11.25V9.56C0 9.15.34 8.81.75 8.81H11.25ZM1.13 10.88H10.88V9.94H1.13V10.88ZM11.25 3.94C11.66 3.94 12 4.27 12 4.69V7.31C12 7.73 11.66 8.06 11.25 8.06H.75C.34 8.06 0 7.73 0 7.31V4.69C0 4.27.34 3.94.75 3.94H11.25ZM1.13 6.94H10.88V5.06H1.13V6.94ZM11.25 0C11.66 0 12 .34 12 .75V2.44C12 2.85 11.66 3.19 11.25 3.19H.75C.34 3.19 0 2.85 0 2.44V.75C0 .34.34 0 .75 0H11.25ZM1.13 2.06H10.88V1.13H1.13V2.06Z"/></svg>',   // Figma's All steps icon (12px, in the 16px space)
  step: '<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="2.5" y="2" width="11" height="12" rx="2.5" fill="none" stroke="currentColor" stroke-width="1.6"/><rect x="5" y="5" width="6" height="1.6" rx=".8" fill="currentColor"/><rect x="5" y="8.2" width="4" height="1.6" rx=".8" fill="currentColor"/></svg>',
  replay: '<svg viewBox="0 0 11 11"><path d="M1.5 0V1.577A5.25 5.25 0 1 1 .054 6.002H1.575A3.75 3.75 0 1 0 2.25 3H4.5V4.5H1.5A1.5 1.5 0 0 1 .004 3.113L0 3V0H1.5Z" fill="currentColor"/></svg><span>Replay</span>',
};
function controls() {
  const b = $('#pp'), kind = !player ? 'play' : player.playing ? 'pause' : player.atEnd() ? 'replay' : 'play';
  b.innerHTML = ICONS[kind];
  b.classList.toggle('word', kind === 'replay');
  b.setAttribute('aria-label', { pause: 'Pause', play: 'Play', replay: 'Play again' }[kind]);
}
$('#pp').addEventListener('click', () => {
  if (!player) return;
  if (player.playing) player.pause();
  else if (player.atEnd()) return picture(shown, 'fade');
  else player.play();
  controls();
});

/* ═════════ live bits under some steps ═════════ */
function extra(i) {
  const lands = breakSeat() === 0 ? 'the dealer' : SEATS[breakSeat()];
  const tl = STEPS[i].tl;
  if (tl === 'roll')
    return `<div class="choose"><span class="clbl">Your total (optional)</span><div class="stepper">
      <button data-act="total" data-arg="-1" aria-label="Lower" ${total() === 3 ? 'disabled' : ''}>−</button><output aria-live="polite">${total()}</output>
      <button data-act="total" data-arg="1" aria-label="Higher" ${total() === 18 ? 'disabled' : ''}>+</button></div></div>`;
  // the roll as three little dice (a loose heap, tipped a little), then where the count lands, the seat in red
  if (tl === 'wall') return `<div class="roll"><span class="mini-dice" aria-hidden="true">${state.dice.map(d => `<span class="die sm">${TABLE.diePips(d)}</span>`).join('')}</span>
    <span class="roll-t">${total()} lands on <span class="seat">${lands}</span></span></div>`;
  if (tl === 'next')
    return `<div class="choose who"><span class="clbl">Who won?</span><div class="chips">${WINNERS.map(([k, l], j) =>
      `<button class="chip ${k === state.winner ? 'on' : ''}" data-act="winner" data-arg="${j}" aria-pressed="${k === state.winner}">${l}</button>`).join('')}</div></div>`;
  return '';
}

/* ═════════ render ═════════ */
// a step's words and its inputs; on the next hand, who won comes first
const say = (i, again = false) => STEPS[i].winner
  ? `${extra(i)}<p class="after">${STEPS[i].byWinner?.[state.winner] ?? STEPS[i].text}</p>` +
    (again ? '<button class="next-step again" data-act="newHand">Start the next hand</button>' : '')
  : `<p>${stepText(i)}</p>${STEPS[i].note ? `<p class="aside"><b>Note:</b> ${STEPS[i].note}</p>` : ''}${extra(i)}` +
    (again ? '<button class="next-step" data-act="next">Next step</button>' : '');   // in the step list: on to the next step
// a step's words, as they read in this hand (after the first, some steps already know who deals)
function stepText(i) {
  const st = STEPS[i];
  return state.hand > 1 && st.later ? st.later[state.prev === 'other' ? 'new' : 'same'] : st.text;
}
// from the second hand on: which hand it is, and who's dealing after the last one
// as in Figma's Setup / Hand note: the dealer's 東 in a red ring, then which hand and who deals (a second, grey line when it's someone new)
const DEALER_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="11.25" fill="none" stroke="var(--red)" stroke-width="1.5"/><text x="12" y="16" text-anchor="middle" font-size="11" font-weight="500" fill="var(--red)">東</text></svg>';   // the dealer's 東, outlined (a filled red circle is a lit player at the table)
const handNote = () => state.hand > 1 ? `<div class="hand-note${state.prev === 'other' ? ' new' : ''}">${DEALER_ICON}<p><b>Hand ${state.hand} — ${state.prev === 'other'
  ? 'New dealer</b><br>Whoever sat on the last dealer’s right is now East' : 'Same dealer</b>'}</p></div>` : '';

function render() {
  const { step, view } = state, st = STEPS[step];

  // the floating toggle: all steps or one at a time, the current one filled
  document.querySelectorAll('#fab button').forEach((b, v) => {
    if (!b.firstChild) b.innerHTML = v === 0 ? ICONS.list : ICONS.step;
    b.setAttribute('aria-pressed', v === view);
  });
  $('.panel').classList.toggle('stepview', view === 1);
  $('#timeline').hidden = view !== 0;
  $('#detail').hidden = view !== 1;

  // timeline: titles only, except the selected step. The rows are built once and then only updated,
  // so the selected one can open (and the last one close) smoothly
  const tl = $('#timeline');
  if (!tl.firstChild) tl.innerHTML = `<div class="note-slot"></div><ol class="tl">${STEPS.map((s, i) => `
    <li class="vrow"><button class="pick" data-act="pick" data-arg="${i}"><span class="dot">${i + 1}</span><b>${s.t}</b></button>
      <div class="full"><div></div></div></li>`).join('')}</ol><button class="dev-link" id="dev-open" aria-label="Developer settings" tabindex="-1"></button>`;
  // the hand note opens and closes (see opening): while every step is closed it keeps the last hand's words as it goes
  const slot = tl.querySelector('.note-slot'), note = handNote();
  if (opening !== 1) slot.innerHTML = `<div>${note}</div>`;
  slot.classList.toggle('shown', opening !== 1 && !!note);
  tl.querySelectorAll('.vrow').forEach((row, i) => {
    const on = !opening && i === step, full = row.querySelector('.full');
    row.classList.toggle('on', on);
    if (on) { row.setAttribute('aria-current', 'step'); full.firstChild.innerHTML = say(i, true); }
    else row.removeAttribute('aria-current');
    full.inert = !on;
  });
  // bring the open step up to the top of the list once it has finished opening: measured as it settles, so a card that's still growing isn't taken for its final size
  // (scrolled by hand, up and down only: scrollIntoView could also push the panel sideways on iPhone)
  if (view === 0) {
    const row = tl.querySelector('.vrow.on');
    const show = () => {
      if (!row || !row.classList.contains('on')) return;
      // the first step (as a new hand starts): right back to the top of the list, the hand note above it included
      if (state.step === 0) { if (tl.scrollTop > 0) tl.scrollTo({ top: 0, behavior: 'smooth' }); return; }
      // the open step up at the top of the list, just under its faded top edge (32 deep), or as far as the list goes
      const top = row.getBoundingClientRect().top - tl.getBoundingClientRect().top + tl.scrollTop;
      const to = Math.max(0, Math.min(top - 32, tl.scrollHeight - tl.clientHeight));
      if (Math.abs(to - tl.scrollTop) > 1) tl.scrollTo({ top: to, behavior: 'smooth' });
      // (only when it has moved sideways: setting it at all would stop the smooth scroll above)
      if ($('.panel').scrollLeft) $('.panel').scrollLeft = 0;
      if (tl.scrollLeft) tl.scrollLeft = 0;
    };
    // watch the cards while one opens and the last one closes (a card closing above it moves it up): each time any of
    // them changes size, check again once they've all held still a moment
    if (row) {
      let t = 0;
      const ro = new ResizeObserver(() => { clearTimeout(t); t = setTimeout(show, 80); });
      tl.querySelectorAll('.vrow').forEach(r => ro.observe(r));
      setTimeout(() => ro.disconnect(), 2500);
      t = setTimeout(show, 80);
    }
  }

  // step by step
  $('#detail').innerHTML = `
    ${handNote()}<div class="d-top"><span>Step ${step + 1} of ${STEPS.length}</span></div>
    <h2>${st.t}</h2>
    <div class="say">${say(step)}</div>
    <div class="nav">
      <button class="btn light" data-act="prev" ${step === 0 ? 'disabled' : ''}>Back</button>
      <button class="btn" data-act="next">${step === last ? 'Start the next hand' : 'Next step'}</button>
    </div>`;
}

// the list fades out at its top only once it has been scrolled
document.querySelectorAll('.pane').forEach(p => p.addEventListener('scroll', () => p.classList.toggle('scrolled', p.scrollTop > 2), { passive: true }));
document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]'); if (!el) return;
  act(el.dataset.act, el.dataset.arg === undefined ? undefined : +el.dataset.arg);
});
document.addEventListener('keydown', e => {
  if (e.target.closest('input, textarea') || $('.app').classList.contains('start')) return;
  if (e.key === 'ArrowRight' || e.key === 'ArrowDown') { e.preventDefault(); act('next'); }
  if ((e.key === 'ArrowLeft' || e.key === 'ArrowUp') && state.step > 0) { e.preventDefault(); act('prev'); }
});

/* ═════════ the next hand ═════════
   The same tiles, not a new picture: everything on the table slides into a loose heap in the middle, face down (the
   tiles from the hands and discards among them), hands mix it as on the starting screen (js/shuffle.js), and the
   wall gets built from it. */
let reshuffling = [];
// the heap a little looser than the first step's (room for the hands), but not so loose it runs into the players' names
const REMIX_SPREAD = 1.07;
function reshuffle() {
  if (REDUCED) return picture(0);
  stopReshuffle(); clearTimeout(fading); fading = null;
  if (player) player.pause();
  player = null; shown = 0;
  table.dealer = state.dealerSeat; table.laterHand = true;
  table.render(1, 1, state.dice, { seed: MIXES[0], layers: true, spread: REMIX_SPREAD, gather: true });
  controls();
  reshuffling = [
    setTimeout(() => {
      svg.classList.add('pushing');
      const { E, T } = TABLE.parts;
      mixing = pushShuffle(table.pieces(MIXES[0], REMIX_SPREAD), (p, at) => table.movePiece(p, at), [E[0] * T, E[1] * T], 10);
    }, 700),
    // then the mixing stops where it is and the heap settles into the first step's, and the wall gets built
    setTimeout(() => picture(0, 'glide'), 4700),
  ];
}
function stopReshuffle() {
  if (!reshuffling.length) return;
  reshuffling.forEach(clearTimeout); reshuffling = [];
  if (mixing) mixing.stop(); mixing = null;
  svg.classList.remove('pushing');
}

/* ═════════ the starting screen ═════════
   The tiles lie face up in a heap, flip face down, and then hands keep mixing them, pushing groups of tiles about
   without any ever sliding over another, as in Mahjong Coach (js/shuffle.js). Get started: the last mix is the first step's heap, the picture shrinks back to its place with the
   tiles in it, the steps come up underneath, and the wall gets built. */
const MIXES = [3, 11, 5, 13, 9, 7];   // 7: the heap the first step starts from
// the starting heap a little looser than the first step's, so the hands have room to push tiles about (packed as
// tight, most pushes jam, and working them out takes too long on a phone)
const SPREAD = 1.15;
let mixing = null, flipping = [], flipper = null;
function intro() {
  table.dealer = state.dealerSeat; table.laterHand = false;
  let k = 0;
  const mix = (snap, up = false) => {
    if (snap) svg.classList.add('snap');
    table.render(1, 1, state.dice, { seed: MIXES[k % (MIXES.length - 1)], layers: true, up, spread: SPREAD });
    if (snap) { svg.getBoundingClientRect(); requestAnimationFrame(() => svg.classList.remove('snap')); }
  };
  // the tiles start face up, then flip face down one after another, and then the mixing starts
  if (!REDUCED) svg.classList.add('faceup');
  svg.classList.add('fade'); mix(true, !REDUCED);
  requestAnimationFrame(() => requestAnimationFrame(() => svg.classList.remove('fade')));
  if (REDUCED) return;
  flipping = [
    // each tile turns over as a block would, one after another (table.flipTiles)
    setTimeout(() => { flipper = table.flipTiles(MIXES[0], SPREAD); }, 1400),
    // then hands mix them, pushing groups of tiles about without any ever sliding over another (js/shuffle.js)
    setTimeout(() => {
      flipper = null; svg.classList.remove('faceup'); svg.classList.add('pushing');
      const { E, T } = TABLE.parts, pieces = table.pieces(MIXES[0], SPREAD);
      mixing = pushShuffle(pieces, (p, at) => table.movePiece(p, at), [E[0] * T, E[1] * T], 10);
    }, 3600),
  ];
}
$('#go').addEventListener('click', () => {
  flipping.forEach(clearTimeout); if (flipper) flipper.stop(); flipper = null; if (mixing) mixing.stop(); mixing = null;
  svg.classList.remove('faceup', 'pushing');
  // always a fresh game: hand 1, with you (the bottom of the picture) as East and the dealer, and a roll of 10
  Object.assign(state, { step: 0, view: 0, hand: 1, prev: null, winner: 'you', dealerSeat: 0, dice: [3, 5, 2] }); table.dealer = 0; table.laterHand = false;   // (the dice back to 3, 5, 2: a total of 10)
  save(); render();
  $('.app').classList.remove('start');
  picture(0, 'glide');   // the tiles glide into the first step's heap as the picture settles, then the wall gets built
  $('#timeline').scrollTop = 0;
});

/* ═════════ developer settings ═════════
   Kept on this device, apart from the game: how the steps are shown, as cards (the default) or as the timeline.
   Opened by tapping three times, quickly, in the empty space under the last step (an invisible strip the width of
   the list). */
const DEV_KEY = 'mahjong-setup-dev';
const dev = (() => { try { return { steps: 'cards', ...JSON.parse(localStorage.getItem(DEV_KEY)) }; } catch (e) { return { steps: 'cards' }; } })();
const applyDev = () => $('.app').classList.toggle('cards', dev.steps === 'cards');
applyDev();
// (hidden: an invisible spot under the last step, tapped three times within a second and a half)
// (each tap counted once, from the touch itself on a phone (touchend), or the click elsewhere; a click that just
// follows a touch is the same tap)
let devTaps = [], lastTouch = 0;
const devTap = e => {
  if (!e.target.closest('#dev-open')) return;
  const now = Date.now();
  if (e.type === 'touchend') { lastTouch = now; e.preventDefault(); } else if (now - lastTouch < 700) return;
  devTaps = devTaps.filter(t => now - t < 1500).concat(now);
  if (devTaps.length < 3) return;
  devTaps = [];
  const d = $('#dev'); d.querySelector(`input[value="${dev.steps}"]`).checked = true;
  if (d.showModal) d.showModal(); else d.setAttribute('open', '');
};
document.addEventListener('touchend', devTap, { passive: false });
document.addEventListener('click', devTap);
$('#dev').addEventListener('change', e => {
  if (e.target.name !== 'steps') return;
  dev.steps = e.target.value; applyDev();
  try { localStorage.setItem(DEV_KEY, JSON.stringify(dev)); } catch (err) { /* storage blocked: it lasts until the page closes */ }
});

render();
intro();
// Safari draws text in an svg in the fallback font if the web font arrives after it, and doesn't redraw it when the
// font comes in: once Instrument Serif (the counts and the caption on the table) has loaded, every bit of the table's
// text is laid out again (style.css: a property that changes nothing visible, so it has to be redone)
document.fonts.load('400 16px "Instrument Serif"').then(() => svg.classList.add('fonts-in'), () => {});

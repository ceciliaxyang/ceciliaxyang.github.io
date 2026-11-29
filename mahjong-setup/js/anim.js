/* Animations for each setup step, as timelines of moments.
   A moment is one thing that happens, with a caption; its frames are the table pictures it plays through
   (s: [old step, sub-step] for TableView.render, o: its in-between options, ms: how long the frame holds).
   Each timeline takes the dice so the counting and breaking match the roll. */

const ANIM = (() => {
  const total = d => d[0] + d[1] + d[2];
  const seat = d => SEATS[(total(d) - 1) % 4];
  // made-up dice for the tumble, before they land
  const TUMBLE = [[2, 6, 4], [5, 1, 3], [6, 3, 1], [1, 4, 6], [4, 2, 5], [3, 6, 2]];

  const TIMELINES = {
    // the tiles start face down in one scattered group; each player lines up a row, puts a second layer on top,
    // and the four walls push together
    build: d => [
      { cap: 'All the tiles start face down in a scattered group', frames: [{ s: [1, 1], o: { seed: 7, layers: true }, ms: 1800 }] },
      { cap: 'Each player lines up a row of 18 in front of them', frames: [{ s: [2, 1], o: { seed: 7, layers: true }, ms: 1800 }] },
      { cap: 'Another 18 go on top of each row', frames: [{ s: [2, 2], o: { seed: 7, layers: true }, ms: 1800 }] },
      { cap: 'Push the four walls into a square', frames: [{ s: [3, 0], o: { seed: 7, layers: true }, ms: 2200 }] },
    ],
    // pick the dealer, then the throw: the faces flicker while the dice fly (the motion itself is one CSS animation)
    roll: d => [
      { cap: 'The dealer (East) rolls three dice', frames: [...TUMBLE, ...TUMBLE.slice(0, 2)].map(t => ({ s: [4, 0], dice: t, o: { tumble: true }, ms: 115 })) },
      { cap: `Add them up: ${total(d)}`, frames: [{ s: [4, 0], o: { tumble: true }, ms: 300 }, { s: [4, 0], ms: 2200 }] },
    ],
    wall: d => [
      { cap: 'Count round the table, starting with the dealer',
        frames: Array.from({ length: total(d) }, (_, k) => ({ s: [4, 1], o: { count: k + 1 }, ms: 450 })) },
      { cap: `${total(d)} lands on ${seat(d) === 'East' ? 'the dealer: break their own wall' : seat(d) + ': break their wall'}`, frames: [{ s: [4, 2], ms: 2200 }] },
    ],
    split: d => [
      { cap: `${seat(d) === 'East' ? 'The dealer’s' : seat(d) + '’s'} wall`, frames: [{ s: [4, 2], ms: 1000 }] },
      { cap: `Count ${total(d)} stacks from the right end of ${seat(d)}’s wall`,
        frames: Array.from({ length: total(d) }, (_, k) => ({ s: [5, 0], o: { lit: k + 1 }, ms: 320 })) },
      { cap: 'Split the wall there', frames: [{ s: [5, 1], ms: 2000 }] },
    ],
    deal: d => {
      // turns go East, South, West, North; each takes 2 stacks (4 tiles), 3 times round, until everyone has 12
      const hands = [0, 0, 0, 0], frames = [], last = [];
      const at = () => ({ hands: [...hands] });
      for (let r = 0; r < 3; r++) for (let p = 0; p < 4; p++) { hands[p] += 4; frames.push({ s: [6, 0], o: at(), ms: 800 }); }   // (a little slower than it was: 600)
      frames[frames.length - 1].ms = 1500;
      [0, 1, 2, 3, 0].forEach((p, k) => { hands[p] += 1; last.push({ s: [6, 0], o: at(), ms: k === 4 ? 2400 : 800 }); });
      return [{ cap: 'Starting with the dealer, each player takes 2 stacks at a time, until everyone has 12', frames },
              { cap: 'One more tile each, and the dealer takes 2: the dealer has 14, everyone else 13', frames: last }];
    },
    flowers: d => [
      { cap: 'Everyone has their tiles', frames: [{ s: [6, 2], ms: 1200 }] },
      { cap: 'Put any flowers face up', frames: [{ s: [7, 0], ms: 1400 }] },
      { cap: 'Replacements come from the end of the wall, just right of the split', frames: [{ s: [7, 0], o: { flowers: true }, ms: 1800 }] },
      { cap: 'Take one for each flower; the next would come from the stack after it', frames: [{ s: [7, 1], o: { flowers: true }, ms: 2400 }] },
    ],
    // who won decides it: the dealer or nobody → the dealer deals again; anyone else → the deal passes to the dealer's right
    next: (d, { winner = 'you' } = {}) => winner !== 'other'
      ? [{ cap: winner === 'you' ? 'The dealer won, so they deal again' : 'Nobody won, so the dealer deals again', frames: [{ s: [8, 0], ms: 2600 }] }]
      : [{ cap: 'Another player won, so the deal passes to the player on the dealer’s right', frames: [{ s: [8, 1], ms: 2400 }] },
         { cap: 'They’re the new East, and every seat name moves round one', frames: [{ s: [8, 2], ms: 2600 }] }],
    // the dealer discards, then South, West and North each draw the next tile from the wall and discard
    start: d => [
      { cap: 'Ready to play', frames: [{ s: [7, 1], ms: 1200 }] },
      { cap: 'The dealer discards first', frames: [{ s: [7, 2], ms: 1200 }] },
      { cap: 'Turns go counter-clockwise. Each player draws the next tile from the wall, here', frames: [{ s: [7, 2], o: { draw: true, play: 0 }, ms: 1000 }] },
      // (a little longer after each discard, before the next player draws: 1.4s)
      { cap: 'South draws, then discards', frames: [1, 2].map(p => ({ s: [7, 2], o: { draw: true, play: p }, ms: p === 2 ? 1400 : 1000 })) },
      { cap: 'Then West, then North: the wall is drawn clockwise', frames: [3, 4, 5, 6].map(p => ({ s: [7, 2], o: { draw: true, play: p }, ms: p === 6 ? 2600 : p === 4 ? 1400 : 1000 })) },
    ],
  };

  /* Plays a timeline in a TableView. onMoment(index, moment) is called as each moment starts.
     opt.start: 'snap' jumps to the first picture (the storyboard), 'glide' moves there from whatever the table shows
     (the app, carrying on from the step before), 'end' glides straight to the last picture and holds (opt.snap: jumps there).
     opt.loop: start over at the end (the storyboard) or stop and call opt.onEnd (the app). */
  class Player {
    constructor(view, svg, timeline, dice, onMoment, opt = {}) {
      Object.assign(this, { view, svg, timeline, dice, onMoment, m: 0, f: 0, playing: false, timer: null,
                            loop: opt.loop !== false, onEnd: opt.onEnd || (() => {}) });
      const start = opt.start || 'snap';
      if (start === 'end') this.show(timeline.length - 1, timeline[timeline.length - 1].frames.length - 1, !!opt.snap);
      else this.show(0, 0, start === 'snap');
    }
    frame() { return this.timeline[this.m].frames[this.f]; }
    atEnd() { return this.m === this.timeline.length - 1 && this.f === this.timeline[this.m].frames.length - 1; }
    show(m, f, snap = false) {
      this.m = m; this.f = f;
      const fr = this.frame();
      if (snap) { this.svg.classList.add('snap'); if (m === 0 && f === 0) this.view.over.innerHTML = ''; }
      this.view.render(fr.s[0], fr.s[1], fr.dice || this.dice, fr.o || {});
      if (snap) { this.svg.getBoundingClientRect(); requestAnimationFrame(() => this.svg.classList.remove('snap')); }
      if (f === 0 || snap || this.atEnd()) this.onMoment(m, this.timeline[m]);
    }
    tick() {
      clearTimeout(this.timer);
      if (!this.playing) return;
      this.timer = setTimeout(() => {
        let { m, f } = this;
        if (f + 1 < this.timeline[m].frames.length) f++;
        else if (m + 1 < this.timeline.length) { m++; f = 0; }
        else if (this.loop) { this.timer = setTimeout(() => { this.show(0, 0, true); this.tick(); }, 900); return; }
        else { this.playing = false; this.onEnd(); return; }
        this.show(m, f);
        this.tick();
      }, this.frame().ms);
    }
    play() { this.playing = true; this.tick(); }
    pause() { this.playing = false; clearTimeout(this.timer); }
    jump(m) { this.pause(); this.show(m, this.timeline[m].frames.length - 1, true); }
    restart() { this.show(0, 0, true); this.play(); }
  }

  return { TIMELINES, Player };
})();

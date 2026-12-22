(() => {
  const FOODS = window.FOODS, COLS = window.FOOD_COLUMNS;
  const byId = Object.fromEntries(FOODS.map(f => [f.id, f]));
  const KEY = 'food-scale-game-v1', OLD_KEY = 'food-scale-chart-v1';
  const $ = id => document.getElementById(id);
  // In the iPhone/iPad app (Capacitor), a food landing in a column gives a little buzz; the website has none.
  const NATIVE = !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
  if (NATIVE) document.documentElement.classList.add('native');
  const buzz = (right) => { if (NATIVE && window.Capacitor.nativePromise) (right ? window.Capacitor.nativePromise('Haptics', 'notification', { type: 'SUCCESS' }) : window.Capacitor.nativePromise('Haptics', 'impact', { style: 'LIGHT' })).catch(() => {}); };
  const board = $('board'), q = $('q'), results = $('results'), tray = $('tray'), pileEl = $('pile'), sheet = $('sheet');

  // chart: foods already sorted (always shown in their right column), in the order they were sorted.
  // Each column shows its newest food at the top.
  // pile: foods waiting in the bottom sheet. first: for each sorted food, the column of its first guess
  // (older saves hold true/false: was the first guess right?).
  let chart = [], pile = [], first = {};
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (s) { chart = s.chart.filter(id => byId[id]); pile = s.pile.filter(id => byId[id] && !chart.includes(id)); first = s.first || {}; }
    else chart = JSON.parse(localStorage.getItem(OLD_KEY) || '[]').map(i => i.id).filter(id => byId[id]);
  } catch (e) {}
  // Background try-outs (bg-options.html): ?bg=<name> shows the game in that background with a few foods already
  // sorted, and never touches the saved game.
  const PREVIEW_BG = new URLSearchParams(location.search).get('bg');
  if (PREVIEW_BG) {
    document.documentElement.dataset.bg = PREVIEW_BG;
    chart = ['soda', 'candy', 'cupcake', 'potato-chips', 'pizza-pepperoni', 'mac-and-cheese', 'pretzels', 'sushi', 'taco', 'cheese', 'broccoli', 'strawberries', 'banana', 'carrots'].filter(id => byId[id]);
    pile = []; first = {}; chart.forEach(id => first[id] = byId[id].col);
  }
  // Progress is kept in the browser's storage, and in the iPhone/iPad app also in the device's own app storage
  // (Capacitor Preferences), which iOS never clears, so closing or reloading the app never loses it.
  const keep = (k, v) => {
    if (PREVIEW_BG) return;
    try { localStorage.setItem(k, v); } catch (e) {}
    if (NATIVE && window.Capacitor.nativePromise) window.Capacitor.nativePromise('Preferences', 'set', { key: k, value: v }).catch(() => {});
  };
  let savedAt = 0;
  try { savedAt = JSON.parse(localStorage.getItem(KEY) || '{}').at || 0; } catch (e) {}
  const save = () => { savedAt = Date.now(); keep(KEY, JSON.stringify({ chart, pile, first, at: savedAt })); };
  // Every first guess from every game, kept for Tricky foods (the grown-ups page). Starting over or playing again
  // clears the game but not this. food id -> list of first guesses (columns 1-5), newest last, at most 20 each.
  const HIST_KEY = 'food-scale-first-guesses';
  let hist = {};
  try { const h = JSON.parse(localStorage.getItem(HIST_KEY) || '{}'); if (h && typeof h === 'object') hist = h; } catch (e) {}
  const histCount = h => Object.values(h || {}).reduce((n, a) => n + (Array.isArray(a) ? a.length : 0), 0);
  function remember(id, n) { (hist[id] = hist[id] || []).push(n); if (hist[id].length > 20) hist[id].shift(); keep(HIST_KEY, JSON.stringify(hist)); }
  // Points, for the first guess only: 3 for exactly right, 1 for one column away.
  const POINTS = { exact: 3, close: 1 };
  function pointsFor(id) {
    const g = first[id];
    if (g === true) return POINTS.exact;
    if (typeof g !== 'number') return 0;
    const d = Math.abs(g - byId[id].col);
    return d === 0 ? POINTS.exact : d === 1 ? POINTS.close : 0;
  }
  const score = () => chart.reduce((sum, id) => sum + pointsFor(id), 0);
  function showScore(bump) {
    const n = score(), el = $('score');
    $('score-n').textContent = n; el.setAttribute('aria-label', `${n} point${n === 1 ? '' : 's'}`);
    if (bump) { el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); }
  }
  // Food wheel (see Food wheel below): on unless it was switched off in Settings (?wheel forces it on).
  const WHEEL_KEY = 'food-scale-wheel';
  let wheel = true; // the food wheel is always on (its Settings switch was removed)
  const pileSize = () => wheel ? wheelSize().slots : innerWidth < 600 ? 5 : 8; // the wheel is filled all the way round
  // Top the pile up with foods that haven't been sorted yet, picked at random.
  function refill() {
    const left = FOODS.map(f => f.id).filter(id => !chart.includes(id) && !pile.includes(id));
    while (pile.length < pileSize() && left.length) pile.push(left.splice(Math.floor(Math.random() * left.length), 1)[0]);
  }

  function picture(food, cls) {
    const img = document.createElement('img');
    img.src = `stickers/${food.id}.webp`; img.alt = ''; img.draggable = false; img.width = 256; img.height = 256;
    if (cls) img.className = cls;
    img.onerror = () => { const b = document.createElement('div'); b.className = 'blob'; b.textContent = food.name[0]; img.replaceWith(b); };
    return img;
  }

  // ---------- Board ----------
  COLS.forEach(c => {
    const col = document.createElement('section');
    col.className = 'col'; col.dataset.n = c.n; col.setAttribute('aria-label', `${c.n}, ${c.name}`);
    col.innerHTML = `<div class="col-head"><div class="col-num">${c.n}</div><div class="col-name">${c.name}</div><div class="stars" aria-hidden="true">${'★'.repeat(c.n)}</div></div><div class="col-body"></div>`;
    board.appendChild(col);
  });
  const bodyOf = n => board.querySelector(`.col[data-n="${n}"] .col-body`);

  // Picture ingredients: a small corner badge of what was added or done to a food (sugar, frying, salt, white flour)
  const ADD_ICON = {
    S: '<svg viewBox="0 0 28 28"><g transform="translate(14 14) scale(.86) translate(-14 -15.5)"><path d="M2.5 23C5 15 9.5 8 14 8s9 7 11.5 15z" fill="#f2f5f8" stroke="#8794a1" stroke-width="1.8" stroke-linejoin="round"/><g fill="#9aa6b2"><rect x="12" y="12" width="2.4" height="2.4" transform="rotate(20 12 12)"/><rect x="9" y="17" width="2.4" height="2.4" transform="rotate(40 9 17)"/><rect x="16" y="16" width="2.4" height="2.4" transform="rotate(10 16 16)"/></g></g></svg>', // a pile of sugar
    F: '<svg viewBox="0 0 28 28"><path d="M14 3.5c4.2 6 7.2 9.6 7.2 13.2a7.2 7.2 0 0 1-14.4 0c0-3.6 3-7.2 7.2-13.2z" fill="#f3c74a" stroke="#a87b00" stroke-width="2"/><path d="M10.8 17.5a3.2 3.2 0 0 0 3.2 3.2" stroke="#fff" stroke-width="2" fill="none" stroke-linecap="round"/></svg>',
    L: '<svg viewBox="0 0 28 28"><path d="M8.5 11h11l-1.2 13.5h-8.6z" fill="#e9eef3" stroke="#5f6b78" stroke-width="2" stroke-linejoin="round"/><path d="M8.5 11c0-4.2 2.2-6.5 5.5-6.5s5.5 2.3 5.5 6.5z" fill="#c3ccd6" stroke="#5f6b78" stroke-width="2"/><circle cx="12.3" cy="8" r="1.1" fill="#5f6b78"/><circle cx="15.7" cy="8" r="1.1" fill="#5f6b78"/></svg>',
    W: '<svg viewBox="0 0 28 28"><g transform="translate(14 14) scale(.9) translate(-14 -16)"><path d="M14 26V8" stroke="#8794a1" stroke-width="2.4"/><g fill="#eef1f4" stroke="#8794a1" stroke-width="1.6"><ellipse cx="11" cy="10" rx="2.8" ry="4" transform="rotate(-25 11 10)"/><ellipse cx="17" cy="10" rx="2.8" ry="4" transform="rotate(25 17 10)"/><ellipse cx="11" cy="16" rx="2.8" ry="4" transform="rotate(-25 11 16)"/><ellipse cx="17" cy="16" rx="2.8" ry="4" transform="rotate(25 17 16)"/></g></g></svg>', // pale wheat: white flour or white rice
    // The healthier twin's badge: what it is made from, instead of what was added
    G: '<svg viewBox="0 0 28 28"><g transform="translate(14 14) scale(.9) translate(-14 -16)"><path d="M14 26V8" stroke="#8a5a14" stroke-width="2.4"/><g fill="#d9a441" stroke="#8a5a14" stroke-width="1.4"><ellipse cx="11" cy="10" rx="2.8" ry="4" transform="rotate(-25 11 10)"/><ellipse cx="17" cy="10" rx="2.8" ry="4" transform="rotate(25 17 10)"/><ellipse cx="11" cy="16" rx="2.8" ry="4" transform="rotate(-25 11 16)"/><ellipse cx="17" cy="16" rx="2.8" ry="4" transform="rotate(25 17 16)"/></g></g></svg>', // brown wheat: whole grain
    X: '<svg viewBox="0 0 28 28"><rect x="5" y="12" width="18" height="12" fill="#fff" stroke="#8a1f1f" stroke-width="2"/><path d="M3.5 12.5L5.5 5h17l2 7.5z" fill="#e24b4a" stroke="#8a1f1f" stroke-width="2" stroke-linejoin="round"/><path d="M10 5l-.6 7.5M14 5v7.5M18 5l.6 7.5" stroke="#fff" stroke-width="2"/><rect x="11.5" y="16.5" width="5" height="7.5" fill="#8a1f1f"/></svg>', // a restaurant: fast food
    H: '<svg viewBox="0 0 28 28"><path d="M3.5 14L14 4.5 24.5 14H21.5V24h-15V14z" fill="#c0dd97" stroke="#3b6d11" stroke-width="2" stroke-linejoin="round"/><path d="M3.5 14L14 4.5 24.5 14" fill="none" stroke="#3b6d11" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"/><rect x="11.8" y="16.5" width="4.6" height="7.5" fill="#3b6d11"/></svg>', // a house: made at home
    R: '<svg viewBox="0 0 28 28"><path d="M14 9c-2-2.2-6.5-2.4-8.5 1-2.2 3.8-.6 10 2.6 13 1.8 1.6 3.6 1.4 5.9.4 2.3 1 4.1 1.2 5.9-.4 3.2-3 4.8-9.2 2.6-13-2-3.4-6.5-3.2-8.5-1z" fill="#e24b4a" stroke="#8a1f1f" stroke-width="1.6" stroke-linejoin="round"/><path d="M14 9c0-2.5.6-4.2 2-5.5" stroke="#6b4a1c" stroke-width="1.8" fill="none" stroke-linecap="round"/><path d="M15 6.5c2.5-2.2 5.5-1.8 6.5-1-1.5 2.2-4.2 2.6-6.5 1z" fill="#7cb342" stroke="#3b6d11" stroke-width="1"/></svg>', // an apple: only real fruit
    M: '<svg viewBox="0 0 28 28"><path d="M10 3.5h8v3l2.5 4v13.5c0 .8-.7 1.5-1.5 1.5H9c-.8 0-1.5-.7-1.5-1.5V10.5l2.5-4z" fill="#fff" stroke="#185fa5" stroke-width="1.8" stroke-linejoin="round"/><path d="M7.5 14h13v6h-13z" fill="#85b7eb"/><path d="M10 6.5h8" stroke="#185fa5" stroke-width="1.6"/></svg>', // a milk bottle: just milk
  };
  function sticker(food, label, pop) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'food' + (pop ? ' pop' : ''); b.dataset.id = food.id;
    b.setAttribute('aria-label', `${food.name}${food.type ? ', ' + food.type : ''}. ${label}`);
    b.appendChild(picture(food));
    const adds = (window.FOOD_ADDS || {})[food.id];
    if (adds) { const k = document.createElement('i'); k.className = 'adds'; k.setAttribute('aria-hidden', 'true'); k.innerHTML = [...adds].map(c => ADD_ICON[c]).join(''); b.appendChild(k); }
    const name = document.createElement('span'); name.textContent = food.name; b.appendChild(name);
    if (food.type) { const t = document.createElement('small'); t.textContent = food.type; b.appendChild(t); }
    return b;
  }
  function render(popId) {
    COLS.forEach(c => {
      const body = bodyOf(c.n); body.textContent = '';
      chart.filter(id => byId[id].col === c.n).reverse().forEach(id => body.appendChild(sticker(byId[id], `Column ${c.n}, ${c.name}`, id === popId)));
    });
    lapCols();
    pileEl.textContent = '';
    // the wheel shows only as many foods as fit round it (more may be waiting if the screen got smaller)
    (wheel ? pile.slice(0, pileSize()) : pile).forEach(id => pileEl.appendChild(sticker(byId[id], 'In the pile. Press 1 to 5 to put it in a column', id === popId)));
    // Last in the pile: a button that brings in another handful of foods, while there are any left.
    if (!wheel && FOODS.length > chart.length + pile.length) {
      const more = document.createElement('button');
      more.type = 'button'; more.className = 'more'; more.id = 'more';
      more.innerHTML = '<span class="plus" aria-hidden="true"></span><span>More foods</span>';
      pileEl.appendChild(more);
    }
    const n = chart.length;
    $('tray-sub').textContent = pile.length ? 'Drag each food into its column' : chart.length === FOODS.length ? 'You sorted every food!' : 'Search for a food to add it';
    $('clear').disabled = !n; // nothing to start over yet
    showScore();
    if (wheel) layoutWheel();
  }

  // ---------- Search ----------
  let hits = [], sel = -1;
  const norm = s => s.toLowerCase().replace(/[^a-z0-9 ]/g, '');
  FOODS.forEach(f => { f.hay = norm(`${f.name} ${f.type} ${f.words}`).split(/\s+/); f.nameN = norm(f.name); });

  function search(text) {
    const words = norm(text).split(/\s+/).filter(Boolean);
    if (!words.length) return [];
    return FOODS.map(f => {
      if (!words.every(w => f.hay.some(h => h.startsWith(w)))) return null;
      const score = (f.nameN.startsWith(words[0]) ? 0 : f.nameN.includes(words[0]) ? 1 : 2);
      return { f, score };
    }).filter(Boolean).sort((a, b) => a.score - b.score || b.f.col - a.f.col).slice(0, 12).map(x => x.f);
  }

  function showResults() {
    hits = search(q.value); sel = hits.length ? 0 : -1;
    results.textContent = '';
    if (!q.value.trim()) { closeResults(); return; }
    if (!hits.length) {
      const li = document.createElement('li'); li.className = 'none';
      li.textContent = "We don't know that food yet. Try another word!"; results.appendChild(li);
    }
    hits.forEach((f, i) => {
      const li = document.createElement('li');
      li.setAttribute('role', 'option'); li.id = 'hit-' + i; li.dataset.i = i; li.setAttribute('aria-selected', i === sel);
      li.appendChild(picture(f));
      const t = document.createElement('div'); t.textContent = f.name;
      if (f.type) { const s = document.createElement('small'); s.textContent = f.type; t.appendChild(s); }
      li.appendChild(t);
      if (chart.includes(f.id)) { const on = document.createElement('span'); on.className = 'on'; on.textContent = 'Sorted'; li.appendChild(on); }
      results.appendChild(li);
    });
    results.hidden = false; q.setAttribute('aria-expanded', 'true');
  }
  function closeResults() { results.hidden = true; q.setAttribute('aria-expanded', 'false'); }
  function mark() { [...results.children].forEach((li, i) => li.setAttribute('aria-selected', i === sel)); results.children[sel]?.scrollIntoView({ block: 'nearest' }); }

  // Picking a food from search puts it at the front of the pile (or shows its card if it's sorted already).
  function pick(food) {
    q.value = ''; closeResults(); q.blur(); top.classList.remove('searching');
    if (chart.includes(food.id)) { openSheet(food.id); return; }
    pile = [food.id, ...pile.filter(id => id !== food.id)]; save(); render(food.id);
    pileEl.scrollTop = 0; if (wheel) spinTo(0);
  }

  // Search sits in the top bar. On phones it's tucked into the Settings menu and opens across the top bar.
  const top = document.querySelector('.top');
  $('search-item').onclick = () => { openSettings(false); top.classList.add('searching'); q.focus(); };
  q.addEventListener('blur', () => { if (!q.value.trim()) top.classList.remove('searching'); });
  q.addEventListener('input', showResults);
  q.addEventListener('focus', () => { if (q.value.trim()) showResults(); });
  q.addEventListener('keydown', e => {
    if (e.key === 'ArrowDown' && hits.length) { sel = (sel + 1) % hits.length; mark(); e.preventDefault(); }
    else if (e.key === 'ArrowUp' && hits.length) { sel = (sel - 1 + hits.length) % hits.length; mark(); e.preventDefault(); }
    else if (e.key === 'Enter' && hits[sel]) { pick(hits[sel]); e.preventDefault(); }
    else if (e.key === 'Escape') { closeResults(); q.value = ''; q.blur(); top.classList.remove('searching'); }
  });
  results.addEventListener('pointerdown', e => e.preventDefault()); // keep the keyboard up while choosing
  results.addEventListener('click', e => { const li = e.target.closest('li[data-i]'); if (li) pick(hits[+li.dataset.i]); });
  document.addEventListener('pointerdown', e => { if (!e.target.closest('.search')) closeResults(); });

  // ---------- Celebrations: sparkles and a chime ----------
  // Exactly right: a big burst of coloured sparkles from the sticker, a ring, the column glows, and a rising chime.
  // One column away: a small gold burst and two soft notes.
  const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const SPARK = ['★', '✦', '✧', '✦', '•'], TINTS = ['#ffb703', '#ff4a5a', '#ff9426', '#ffcf1f', '#38c25a', '#5ab0ff', '#ff7fa8'];
  function burst(x, y, count, big) {
    for (let i = 0; i < count; i++) {
      const s = document.createElement('span'); s.className = 'spark'; s.textContent = big ? SPARK[i % SPARK.length] : '✦';
      const a = (i / count) * Math.PI * 2 + Math.random() * .5, d = (big ? 70 : 45) + Math.random() * (big ? 70 : 30);
      s.style.left = x + 'px'; s.style.top = y + 'px';
      s.style.color = big ? TINTS[i % TINTS.length] : '#ffb703';
      s.style.fontSize = (big ? 14 + Math.random() * 14 : 12 + Math.random() * 6) + 'px';
      s.style.setProperty('--dx', Math.cos(a) * d + 'px'); s.style.setProperty('--dy', Math.sin(a) * d - (big ? 20 : 0) + 'px');
      s.style.animationDuration = (big ? 0.8 + Math.random() * 0.5 : 0.7) + 's';
      document.body.appendChild(s); setTimeout(() => s.remove(), 1400);
    }
  }
  function celebrate(el, exact) {
    chime(exact);
    if (calm() || !el) return;
    const r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
    burst(x, y, exact ? 24 : 8, exact);
    if (!exact) return;
    const ring = document.createElement('span'); ring.className = 'ring';
    ring.style.left = x + 'px'; ring.style.top = y + 'px';
    document.body.appendChild(ring); setTimeout(() => ring.remove(), 800);
    const col = el.closest('.col'); col?.classList.remove('cheer'); void col?.offsetWidth; col?.classList.add('cheer');
    const sc = $('score').getBoundingClientRect(); setTimeout(() => burst(sc.left + sc.width / 2, sc.top + sc.height / 2, 8, false), 250);
  }

  // The chime is made in the page (Web Audio), so it needs no sound files and works offline. Settings has a Sound switch.
  const SOUND_KEY = 'food-scale-sound';
  let soundOn = true, audio = null;
  try { soundOn = localStorage.getItem(SOUND_KEY) !== 'off'; } catch (e) {}
  function showSound() { const b = $('sound'); b.querySelector('.ml').textContent = soundOn ? 'Sound: On' : 'Sound: Off'; b.setAttribute('aria-pressed', soundOn); }
  $('sound').onclick = () => { soundOn = !soundOn; keep(SOUND_KEY, soundOn ? 'on' : 'off'); showSound(); if (soundOn) chime(true); };
  showSound();
  // The wheel's tick: a tiny, soft wooden click, quiet and short. At most one every 40ms when spun fast.
  let lastTick = 0, wheelSlot = null;
  function wheelTick() {
    if (!soundOn) return;
    const now = performance.now(); if (now - lastTick < 40) return; lastTick = now;
    try {
      audio = audio || new (window.AudioContext || window.webkitAudioContext)();
      if (audio.state === 'suspended') audio.resume();
      const t = audio.currentTime + 0.005, o = audio.createOscillator(), g = audio.createGain(), f = audio.createBiquadFilter();
      o.type = 'triangle'; o.frequency.setValueAtTime(1900, t); o.frequency.exponentialRampToValueAtTime(900, t + 0.03);
      f.type = 'bandpass'; f.frequency.value = 1500; f.Q.value = 1.2;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.05, t + 0.002); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.045);
      o.connect(f).connect(g).connect(audio.destination); o.start(t); o.stop(t + 0.06);
    } catch (e) {}
  }
  // Not quite right: a soft wooden (marimba) sound, never a buzzer. Both end on a rising note, so they sound
  // like "ooh, nearly!" and "try the next one!", not "wrong". close: one column away. Otherwise further off.
  function missSound(close) {
    if (!soundOn) return;
    try {
      audio = audio || new (window.AudioContext || window.webkitAudioContext)();
      if (audio.state === 'suspended') audio.resume();
      const notes = close ? [[659.25, 0], [783.99, 0.11]] : [[392, 0], [523.25, 0.13]], vol = close ? 0.13 : 0.11;
      notes.forEach(([f, at]) => {
        const t = audio.currentTime + 0.01 + at;
        [[1, vol, 0.35], [4, vol * 0.12, 0.06]].forEach(([mult, v, len]) => { // the note, plus a quick woody tick on top
          const o = audio.createOscillator(), g = audio.createGain();
          o.type = 'sine'; o.frequency.value = f * mult;
          g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
          o.connect(g).connect(audio.destination); o.start(t); o.stop(t + len + 0.05);
        });
      });
    } catch (e) {}
  }
  function chime(exact) {
    if (!exact) return missSound(true);
    if (!soundOn) return;
    try {
      audio = audio || new (window.AudioContext || window.webkitAudioContext)();
      if (audio.state === 'suspended') audio.resume();
      const notes = exact ? [1046.5, 1318.5, 1568, 2093] : [784, 1046.5], gap = exact ? 0.07 : 0.1, vol = exact ? 0.16 : 0.1;
      notes.forEach((f, i) => {
        const t = audio.currentTime + 0.01 + i * gap;
        [['sine', 1, vol], ['triangle', 2, vol * 0.25]].forEach(([type, mult, v]) => { // a bell: the note plus a faint octave
          const o = audio.createOscillator(), g = audio.createGain();
          o.type = type; o.frequency.value = f * mult;
          g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + (exact ? 0.6 : 0.4));
          o.connect(g).connect(audio.destination); o.start(t); o.stop(t + 0.7);
        });
      });
    } catch (e) {}
  }

  // For a wrong guess n: just the reason, a catch if the guess was too high, the good part if too low.
  // Never where the food goes: the chart already shows that.
  function wrongWhy(food, n) {
    return n > food.col ? food.catch : food.good; // straight to the reason: "Good try!" already says it was off
  }

  // ---------- Why card ----------
  let openId = null, lastFocus = null;
  // guess: the column the food was just dropped in (leave out to simply show the food's card).
  function openSheet(id, guess) {
    const food = byId[id], col = COLS[food.col - 1];
    openId = id; lastFocus = document.activeElement;
    const old = sheet.querySelector('.sheet > img, .sheet > .blob'), pic = picture(food); pic.id = 'sheet-img'; old.replaceWith(pic);
    $('sheet-name').textContent = food.name; $('sheet-type').textContent = food.type;
    const badge = $('sheet-badge'); badge.dataset.n = food.col; badge.innerHTML = `<b>${food.col}</b>${col.name}`; badge.removeAttribute('aria-label');
    const v = $('sheet-verdict'), right = guess === food.col;
    v.hidden = !guess; v.className = 'verdict ' + (right ? 'right' : 'wrong');
    v.textContent = right ? 'You got it!' : Math.abs(guess - food.col) === 1 ? 'So close!' : 'Good try!';
    $('sheet-why').textContent = !guess || right ? food.why : wrongWhy(food, guess);
    sheet.hidden = false; $('sheet-ok').focus();
    flipOpen(id);
  }
  function closeSheet() {
    if (sheet.hidden || flipping) return;
    flipClose(() => { sheet.hidden = true; openId = null; lastFocus?.focus?.(); });
  }

  // The card flips: the food you tapped in its column turns over, and its other side is the card. On close the
  // card turns back over into the food in its spot (Cecilia, 21 Dec 2026). The food in the column hides while its
  // card is open, so it is never on screen twice. Foods off screen, and Reduce Motion, get the plain rise instead.
  let flipFrom = null, flipping = false;
  const FLIP = { duration: 560, easing: 'cubic-bezier(.45, 0, .25, 1)' };
  function flipPath(src, card) { // the same move for the food and the card, so they meet edge-on halfway
    const S = src.getBoundingClientRect(), R = card.getBoundingClientRect();
    const dx = (S.left + S.width / 2) - (R.left + R.width / 2), dy = (S.top + S.height / 2) - (R.top + R.height / 2), k = S.width / R.width;
    const at = (t, deg) => `perspective(1400px) translate(${dx * (1 - t)}px, ${dy * (1 - t)}px) scale(${k + (1 - k) * t}) rotateY(${deg}deg)`;
    const ck = R.width / S.width; // the food, measured from its own size
    const fat = (t, deg) => `perspective(1400px) translate(${-dx * t}px, ${-dy * t}px) scale(${1 + (ck - 1) * t}) rotateY(${deg}deg)`;
    return { S, at, fat };
  }
  function flipGhost(img, S) {
    const g = img.cloneNode(true); g.removeAttribute('id'); g.className = 'flip-ghost'; g.setAttribute('aria-hidden', 'true');
    Object.assign(g.style, { left: S.left + 'px', top: S.top + 'px', width: S.width + 'px', height: S.height + 'px' });
    document.body.appendChild(g); return g;
  }
  function flipSource(id) {
    if (calm()) return null;
    const el = board.querySelector(`.food[data-id="${id}"]`), img = el && el.querySelector('img, .blob');
    if (!img) return null;
    const r = img.getBoundingClientRect();
    return r.width && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth ? { el, img } : null;
  }
  function flipOpen(id) {
    const card = sheet.querySelector('.sheet'); card.style.animation = '';
    const src = flipSource(id); flipFrom = src;
    if (!src) return;
    card.style.animation = 'none';
    const { S, at, fat } = flipPath(src.img, card), g = flipGhost(src.img, S);
    src.el.style.visibility = 'hidden'; flipping = true;
    g.animate([{ transform: fat(0, 0) }, { transform: fat(.5, 90), offset: .5 }, { transform: fat(1, 180) }], { ...FLIP, fill: 'forwards' });
    sheet.animate([{ opacity: 0 }, { opacity: 1 }], { duration: FLIP.duration * .6, easing: 'ease-out' });
    card.animate([{ transform: at(0, -180) }, { transform: at(.5, -90), offset: .5 }, { transform: at(1, 0) }], FLIP)
      .finished.then(() => { g.remove(); flipping = false; }, () => { g.remove(); flipping = false; });
  }
  function flipClose(done) {
    const src = flipFrom; flipFrom = null;
    const back = () => { if (src) src.el.style.visibility = ''; };
    if (!src || calm() || !src.el.isConnected) { back(); done(); return; }
    const card = sheet.querySelector('.sheet');
    src.el.style.visibility = 'hidden';
    const { S, at, fat } = flipPath(src.img, card), g = flipGhost(src.img, S);
    flipping = true;
    g.animate([{ transform: fat(1, -180) }, { transform: fat(.5, -90), offset: .5 }, { transform: fat(0, 0) }], { ...FLIP, fill: 'forwards' });
    sheet.animate([{ opacity: 1 }, { opacity: 0 }], { duration: FLIP.duration, easing: 'ease-in', fill: 'forwards' });
    card.animate([{ transform: at(1, 0) }, { transform: at(.5, 90), offset: .5 }, { transform: at(0, 180) }], { ...FLIP, fill: 'forwards' })
      .finished.then(() => { back(); g.remove(); done(); sheet.getAnimations().forEach(a => a.cancel()); card.getAnimations().forEach(a => a.cancel()); flipping = false; });
  }
  $('sheet-ok').onclick = closeSheet;
  sheet.addEventListener('click', e => { if (e.target === sheet) closeSheet(); });
  document.addEventListener('keydown', e => {
    if (sheet.hidden) return;
    if (e.key === 'Escape') closeSheet();
    if (e.key === 'Tab') { $('sheet-ok').focus(); e.preventDefault(); } // keep focus on the card's one button
  });

  // A food is dropped on a column. It always lands in its right column; a toast says if the guess was right.
  function guess(id, n) {
    const food = byId[id];
    // Safety net: a food that is already sorted should never still be on the wheel. If it is, redraw the wheel.
    if (chart.includes(id) && pileEl.querySelector(`.food[data-id="${id}"]`)) { pile = pile.filter(x => !chart.includes(x)); refill(); save(); render(); return; }
    let won = null; // points this drop earns: only a food's very first guess counts
    if (!chart.includes(id)) {
      if (!(id in first)) { first[id] = n; won = pointsFor(id); remember(id, n); }
      // On the wheel, the foods after the sorted one slide along to close the gap, and a new food joins at the
      // end of the line (refill adds it there).
      const spot = pile.indexOf(id), had = pile.length;
      pile = pile.filter(x => x !== id);
      chart.push(id); refill();
      if (wheel && spot >= 0) closeGap(spot, pile.length === had ? pile.length - 1 : -1); // the newcomer just appears in its place
      save(); render(id);
      if (won) showScore(true);
      const el = board.querySelector(`.food[data-id="${id}"]`);
      el?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      if (n === food.col) celebrate(el, true);
      else if (Math.abs(n - food.col) === 1) celebrate(el, false);
      else missSound(false);
    } else if (n === food.col) return;
    buzz(n === food.col);
    showToast(id, n, won);
    if (won !== null && chart.length === FOODS.length) setTimeout(finale, 1100); // that was the last food!
  }

  // ---------- All sorted: a full-screen celebration ----------
  // The child's own sorted foods rain down, with the score, a fanfare, and a way to play again.
  const BEST_KEY = 'food-scale-best'; // highest score for sorting every food
  // Scoreboard: the 10 highest scores, each with when it happened and how many foods were sorted. A game goes on
  // the board when it ends: every food sorted, or Start over with some points.
  const SCORES_KEY = 'food-scale-scores';
  const getScores = () => { try { const s = JSON.parse(localStorage.getItem(SCORES_KEY) || '[]'); return Array.isArray(s) ? s : []; } catch (e) { return []; } };
  const topTen = list => list.filter(s => s && s.pts > 0).sort((a, b) => b.pts - a.pts || a.at - b.at).slice(0, 10);
  function addScore() { // returns the new score's place on the board (1 = top), or 0 if it didn't make the board
    const pts = score(); if (!pts) return 0;
    const entry = { pts, at: Date.now(), n: chart.length, of: FOODS.length };
    const board = topTen([...getScores(), entry]);
    keep(SCORES_KEY, JSON.stringify(board));
    return board.indexOf(entry) + 1;
  }
  function when(at) {
    const d = new Date(at), now = new Date(), day = 864e5;
    const time = d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
    const sameDay = (a, b) => a.toDateString() === b.toDateString();
    if (sameDay(d, now)) return `Today, ${time}`;
    if (sameDay(d, new Date(now - day))) return `Yesterday, ${time}`;
    return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', ...(d.getFullYear() !== now.getFullYear() && { year: 'numeric' }) }) + `, ${time}`;
  }
  function showScores(highlight, live) {
    const board = topTen(getScores());
    // live: the game being played now. It shows in its place among the best games, marked "Now".
    const now = live && score(), place = now ? board.filter(s => s.pts >= now).length + 1 : 0;
    const pop = document.createElement('div'); pop.className = 'finale scores'; pop.setAttribute('role', 'dialog'); pop.setAttribute('aria-modal', 'true'); pop.setAttribute('aria-label', 'Leaderboard');
    const need = place > 10 ? board[9].pts - now + 1 : 0;
    const sub = !now ? '' : place === 1 ? `You're <b>#1</b> right now!` : place <= 10 ? `You're <b>#${place}</b> right now` : `<b>${need}</b> more point${need === 1 ? '' : 's'} to get on the board`;
    pop.innerHTML = `<div class="finale-card"><h2>Leaderboard</h2>${sub ? `<p class="scores-sub">${sub}</p>` : ''}${board.length || now ? '<ol class="scores-list"></ol>' : '<p>No scores yet. Sort some foods, and your best games will show up here!</p>'}
      <div class="finale-btns"><button type="button" class="btn scores-close">Done</button></div></div>`;
    const ol = pop.querySelector('ol');
    const nowRow = rank => {
      const li = document.createElement('li'); li.className = 'now';
      li.innerHTML = `<span class="scores-rank">${rank <= 3 ? ['🥇', '🥈', '🥉'][rank - 1] : rank <= 10 ? rank : '–'}</span><span class="scores-when">Now<small>${chart.length} food${chart.length === 1 ? '' : 's'} sorted so far</small></span><span class="scores-pts"><span aria-hidden="true">★</span> ${now}</span>`;
      return li;
    };
    const shown = place && place <= 10 ? board.slice(0, 9) : board; // the game now takes one of the ten places
    shown.forEach((s, i) => {
      if (place === i + 1) ol.appendChild(nowRow(place));
      i = place && i + 1 >= place ? i + 1 : i;
      const li = document.createElement('li'); if (highlight && s.at === highlight) li.className = 'new';
      li.innerHTML = `<span class="scores-rank">${i < 3 ? ['🥇', '🥈', '🥉'][i] : i + 1}</span><span class="scores-when"></span><span class="scores-pts"><span aria-hidden="true">★</span> ${s.pts}</span>`;
      const w = li.querySelector('.scores-when'), sub = document.createElement('small');
      w.textContent = when(s.at); sub.textContent = s.n < s.of ? `${s.n} foods sorted` : 'All foods sorted'; w.appendChild(sub);
      ol.appendChild(li);
    });
    if (place && !ol.querySelector('.now')) ol.appendChild(nowRow(place)); // last on the board, or below it
    document.body.appendChild(pop);
    ol?.querySelector('.now')?.scrollIntoView({ block: 'center' });
    requestAnimationFrame(() => pop.classList.add('in'));
    const close = () => { pop.classList.remove('in'); setTimeout(() => pop.remove(), 300); };
    pop.querySelector('.scores-close').onclick = close;
    pop.onclick = e => { if (e.target === pop) close(); };
    pop.querySelector('.scores-close').focus();
  }
  // Tapping the points opens the leaderboard, showing where this game's score would rank.
  const scoreEl = $('score'); scoreEl.tabIndex = 0;
  scoreEl.onclick = () => showScores(0, true);
  scoreEl.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); showScores(0, true); } };
  function finale() {
    hideToast();
    const exact = chart.filter(id => pointsFor(id) === POINTS.exact).length, pts = score();
    let best = 0; try { best = +localStorage.getItem(BEST_KEY) || 0; } catch (e) {}
    const record = pts > best; if (record) keep(BEST_KEY, String(pts));
    const place = addScore(), placedAt = place ? topTen(getScores())[place - 1].at : 0;
    const fin = document.createElement('div'); fin.className = 'finale'; fin.setAttribute('role', 'dialog'); fin.setAttribute('aria-modal', 'true'); fin.setAttribute('aria-label', 'You sorted every food!');
    fin.innerHTML = `<div class="finale-rain" aria-hidden="true"></div>
      <div class="finale-card">
        <div class="finale-stars" aria-hidden="true">★ ★ ★</div>
        <h2>You sorted<br>every food!</h2>
        ${record ? '<div class="finale-record">🏆 New record!</div>' : ''}
        <div class="finale-score"><span aria-hidden="true">★</span> ${pts} points</div>
        ${record ? (best ? `<p class="finale-best">Your old best was ${best}</p>` : '') : `<p class="finale-best">Your best is ${best}</p>`}
        <p>${exact} of ${FOODS.length} exactly right</p>
        <div class="finale-btns"><button type="button" class="btn finale-again">Play again</button><button type="button" class="link finale-close">See my chart</button>${place ? `<button type="button" class="link finale-scores">Leaderboard${place <= 10 ? ` (you're #${place})` : ''}</button>` : ''}</div>
      </div>`;
    document.body.appendChild(fin);
    const rain = fin.querySelector('.finale-rain');
    if (!calm()) {
      const ids = [...chart].sort(() => Math.random() - 0.5).slice(0, 36);
      ids.forEach((id, i) => {
        const img = picture(byId[id], 'drop');
        img.onerror = () => img.remove(); // a food still waiting for its photo stays out of the rain
        img.style.left = (Math.random() * 100) + '%';
        img.style.setProperty('--r', (Math.random() * 720 - 360) + 'deg');
        img.style.width = img.style.height = (56 + Math.random() * 48) + 'px';
        img.style.animationDelay = (i * 0.11 + Math.random() * 0.2) + 's';
        img.style.animationDuration = (2.6 + Math.random() * 1.6) + 's';
        rain.appendChild(img);
      });
      for (let k = 0; k < 4; k++) setTimeout(() => burst(innerWidth * (0.2 + 0.6 * Math.random()), innerHeight * (0.25 + 0.3 * Math.random()), 22, true), 200 + k * 380);
    }
    fanfare(); try { window.Capacitor?.nativePromise?.('Haptics', 'notification', { type: 'SUCCESS' }); } catch (e) {}
    requestAnimationFrame(() => fin.classList.add('in'));
    const close = () => { fin.classList.remove('in'); setTimeout(() => fin.remove(), 300); };
    fin.querySelector('.finale-close').onclick = close;
    if (place) fin.querySelector('.finale-scores').onclick = () => showScores(placedAt);
    fin.querySelector('.finale-again').onclick = () => { close(); chart = []; pile = []; first = {}; refill(); save(); render(); showScore(); if (wheel) layoutWheel(); };
    fin.querySelector('.finale-again').focus();
  }
  function fanfare() { // a bright little tune: up the scale, then a big chord
    if (!soundOn) return;
    try {
      audio = audio || new (window.AudioContext || window.webkitAudioContext)();
      if (audio.state === 'suspended') audio.resume();
      const notes = [[523.25, 0], [659.25, .12], [783.99, .24], [1046.5, .36], [783.99, .52], [1046.5, .64], [1318.5, .64], [1568, .64]];
      notes.forEach(([f, at]) => {
        const t = audio.currentTime + 0.02 + at, last = at > 0.6;
        const o = audio.createOscillator(), g = audio.createGain();
        o.type = 'triangle'; o.frequency.value = f;
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(last ? 0.08 : 0.12, t + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t + (last ? 1.4 : 0.3));
        o.connect(g).connect(audio.destination); o.start(t); o.stop(t + 1.5);
      });
    } catch (e) {}
  }

  // ---------- Toast ----------
  // After a drop, a small note above the pile says if the guess was right, and why not if it was wrong.
  // Tapping the note opens the food's card.
  const toast = $('toast'); let toastTimer = 0, toastFor = null;
  function showToast(id, n, won) {
    const food = byId[id], col = COLS[food.col - 1], right = n === food.col;
    toastFor = { id, n };
    // A toast already showing: a copy of it lifts up and fades away behind, while the new one drops in over it.
    const swap = !toast.hidden && toast.classList.contains('in') && !calm() && !toast.style.transform;
    if (swap) {
      const old = toast.cloneNode(true); old.removeAttribute('id'); old.setAttribute('aria-hidden', 'true');
      old.style.zIndex = 59; old.style.pointerEvents = 'none'; old.style.transition = 'none';
      document.body.appendChild(old);
      old.animate([{ transform: 'translate(-50%, 0) scale(1)', opacity: 1 }, { transform: 'translate(-50%, -14px) scale(.9)', opacity: 0 }],
        { duration: 260, easing: 'cubic-bezier(.4, 0, 1, 1)', fill: 'forwards' });
      setTimeout(() => old.remove(), 320); // gone even if the animation never got to run
    }
    toast.textContent = ''; toast.className = 'toast ' + (right ? 'right' : 'wrong');
    toast.appendChild(picture(food));
    const t = document.createElement('span'), head = document.createElement('strong');
    head.textContent = right ? 'You got it!' : Math.abs(n - food.col) === 1 ? 'So close!' : 'Good try!';
    t.appendChild(head);
    t.append(right ? ` ${food.why}` : ` ${wrongWhy(food, n)}`);
    toast.appendChild(t);
    if (won) { const p = document.createElement('em'); p.className = 'pts'; p.innerHTML = `<span class="score-star" aria-hidden="true">★</span>+${won}`; toast.appendChild(p); } // points sit at the right end
    fitToast(); toast.hidden = false; void toast.offsetWidth; toast.classList.add('in');
    if (swap) toast.animate([{ transform: 'translate(-50%, 22px) scale(.94)', opacity: 0 }, { transform: 'translate(-50%, -3px) scale(1.015)', opacity: 1, offset: .65 }, { transform: 'translate(-50%, 0) scale(1)', opacity: 1 }],
      { duration: 420, delay: 70, easing: 'cubic-bezier(.2, .8, .3, 1)', fill: 'backwards' }); // a little bounce as it lands
    clearTimeout(toastTimer); toastTimer = setTimeout(hideToast, right ? 3500 : 9000);
  }
  function hideToast() { clearTimeout(toastTimer); toast.classList.remove('in'); toast.hidden = true; toastFor = null; }
  toast.onclick = () => { if (swiped) return; const f = toastFor; if (!f) return; hideToast(); openSheet(f.id, f.n); };
  // Swipe the toast up to dismiss it. It follows the finger; let go past a short distance and it flies away.
  let swipeY = null, swipeDy = 0, swipeT = 0, swiped = false;
  toast.addEventListener('pointerdown', e => {
    swipeY = e.clientY; swipeDy = 0; swipeT = performance.now(); swiped = false;
    toast.setPointerCapture(e.pointerId); toast.style.transition = 'none'; clearTimeout(toastTimer);
  });
  toast.addEventListener('pointermove', e => {
    if (swipeY == null) return;
    const dy = e.clientY - swipeY; swipeDy = dy < 0 ? dy : dy / 4; // upward follows, downward resists
    if (Math.abs(dy) > 6) swiped = true;
    toast.style.transform = `translate(-50%, ${swipeDy}px)`;
  });
  const endSwipe = () => {
    if (swipeY == null) return; swipeY = null;
    const fast = swipeDy < -15 && swipeDy / (performance.now() - swipeT) < -0.4;
    toast.style.transition = '';
    if (swipeDy < -40 || fast) {
      toast.style.transform = `translate(-50%, calc(-100% - 40px))`; toast.style.opacity = '0';
      setTimeout(() => { hideToast(); toast.style.transform = ''; toast.style.opacity = ''; }, 250);
    } else {
      toast.style.transform = '';
      if (toastFor) toastTimer = setTimeout(hideToast, 4000);
    }
    setTimeout(() => { swiped = false; }, 0);
  };
  toast.addEventListener('pointerup', endSwipe);
  toast.addEventListener('pointercancel', endSwipe);
  function toPile(id) {
    if (!chart.includes(id)) return;
    hideToast(); chart = chart.filter(x => x !== id); pile = [id, ...pile]; save(); render(id);
  }

  $('clear').onclick = () => {
    if (chart.length < FOODS.length) addScore(); // a finished game is already on the board
    hideToast(); chart = []; pile = []; first = {}; refill(); save(); render(); openSettings(false);
  };

  // ---------- Settings (top right): Start over and Picture credits live in its little menu ----------
  const setBtn = $('settings-btn'), setMenu = $('settings-menu');
  function openSettings(on) {
    if (on) $('grown-btn').hidden = !trickyFoods(true).length; // Tricky foods shows only once there's a tricky food to see
    setMenu.hidden = !on; setBtn.setAttribute('aria-expanded', on);
  }
  setBtn.onclick = () => openSettings(setMenu.hidden);
  document.addEventListener('pointerdown', e => { if (!e.target.closest('.settings')) openSettings(false); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !setMenu.hidden) { openSettings(false); setBtn.focus(); } });

  // ---------- Picture credits: a full-height sheet, like the ones in iPhone apps ----------
  // It slides up from the bottom over a dimmed page. Swipe it down (from the top bar, or from the list when it is
  // scrolled to the top), tap the dimmed page, press Done or Escape, and it slides away.
  // makeSheet(name, title, html, fill): a sheet like Picture credits. fill(body) runs each time it opens.
  function makeSheet(name, title, html, fill) {
    const wrap = document.createElement('div'); wrap.className = 'psheet-wrap psheet-' + name; wrap.hidden = true;
    wrap.innerHTML = `<div class="psheet-dim"></div><section class="psheet" role="dialog" aria-modal="true" aria-labelledby="psheet-title-${name}">
      <div class="psheet-top"><span class="psheet-grab" aria-hidden="true"></span><h2 id="psheet-title-${name}">${title}</h2><button type="button" class="psheet-done">Done</button></div>
      <div class="psheet-body">${html}</div></section>`;
    document.body.appendChild(wrap);
    const sheetEl = wrap.querySelector('.psheet'), dim = wrap.querySelector('.psheet-dim'), body = wrap.querySelector('.psheet-body'), top = wrap.querySelector('.psheet-top');
    let lastFocus = null;
    // Moving the sheet: y is how far down it has been pulled, in pixels
    const setY = (y, animate) => {
      sheetEl.style.transition = dim.style.transition = animate ? '' : 'none';
      sheetEl.style.transform = y ? `translateY(${y}px)` : '';
      dim.style.opacity = y ? String(Math.max(0, 1 - y / sheetEl.offsetHeight)) : '';
    };
    const open = () => {
      lastFocus = document.activeElement; fill(body); wrap.hidden = false; body.scrollTop = 0;
      setY(0, true); void sheetEl.offsetWidth; wrap.classList.add('open');
      document.documentElement.classList.add('psheet-on');
      wrap.querySelector('.psheet-done').focus({ preventScroll: true });
    };
    const close = () => {
      if (wrap.hidden || !wrap.classList.contains('open')) return;
      setY(0, true); wrap.classList.remove('open'); document.documentElement.classList.remove('psheet-on');
      const done = () => { if (!wrap.classList.contains('open')) wrap.hidden = true; };
      sheetEl.addEventListener('transitionend', done, { once: true }); setTimeout(done, 600);
      lastFocus?.focus?.({ preventScroll: true });
    };
    // Letting go: a quick flick down, or pulled more than a quarter of the way, closes it; otherwise it springs back
    const release = (y, v) => {
      if (v > 0.5 || y > sheetEl.offsetHeight * 0.25) { sheetEl.style.transition = dim.style.transition = ''; sheetEl.style.transform = ''; dim.style.opacity = ''; close(); }
      else setY(0, true);
    };
    let pull = null;
    const start = (yy) => ({ y0: yy, y: 0, t: performance.now(), last: yy, v: 0, on: false });
    const move = (yy) => {
      const now = performance.now(), dt = Math.max(1, now - pull.t);
      pull.v = 0.7 * pull.v + 0.3 * ((yy - pull.last) / dt); pull.last = yy; pull.t = now;
      pull.y = Math.max(0, yy - pull.y0); setY(pull.y, false);
    };
    // The top bar always drags the sheet
    top.addEventListener('pointerdown', e => { if (e.target.closest('button')) return; pull = start(e.clientY); pull.on = true; top.setPointerCapture(e.pointerId); });
    top.addEventListener('pointermove', e => { if (pull?.on) move(e.clientY); });
    const topUp = () => { if (!pull?.on) return; const p = pull; pull = null; release(p.y, p.v); };
    top.addEventListener('pointerup', topUp); top.addEventListener('pointercancel', topUp);
    // The list drags the sheet only when it is scrolled to the very top and the finger moves down
    body.addEventListener('touchstart', e => { pull = start(e.touches[0].clientY); pull.atTop = body.scrollTop <= 0; }, { passive: true });
    body.addEventListener('touchmove', e => {
      if (!pull || !pull.atTop) return;
      const yy = e.touches[0].clientY;
      if (!pull.on) { if (yy - pull.y0 < 4) { if (yy < pull.y0) pull.atTop = false; return; } pull.on = true; pull.y0 = yy; }
      e.preventDefault(); move(yy);
    }, { passive: false });
    const bodyUp = () => { if (!pull) return; const p = pull; pull = null; if (p.on) release(p.y, p.v); };
    body.addEventListener('touchend', bodyUp); body.addEventListener('touchcancel', bodyUp);
    dim.onclick = close;
    wrap.querySelector('.psheet-done').onclick = close;
    wrap.addEventListener('keydown', e => { if (e.key === 'Escape') { e.stopPropagation(); close(); } });
    return { open, close };
  }
  let credits = null, creditsFilled = false;
  function fillCredits(body) {
    if (creditsFilled) return; creditsFilled = true;
    fetch('stickers/credits.json').then(r => r.json()).then(c => {
      const ul = body.querySelector('.psheet-list');
      FOODS.forEach(f => {
        const cr = c[f.id]; if (!cr) return;
        // Plain text, no links: nothing in the app leads outside it (Apple's Kids section).
        const li = document.createElement('li'), img = document.createElement('img'), txt = document.createElement('div');
        img.src = `stickers/${f.id}.webp`; img.alt = ''; img.loading = 'lazy'; img.width = img.height = 44;
        const line = (cls, t) => { const el = document.createElement('span'); el.className = cls; el.textContent = t; txt.appendChild(el); };
        line('cr-name', `${f.name}${f.type ? ' (' + f.type + ')' : ''}`);
        const lic = cr.source === 'Unsplash' ? '' : cr.license === 'Public domain' ? ', public domain' : `, ${cr.license}`;
        line('cr-by', cr.by ? `Photo by ${cr.by}${lic}` : `Public domain`);
        line('cr-src', cr.file ? `${cr.source}: ${cr.file}` : cr.source);
        li.append(img, txt); ul.appendChild(li);
      });
    }).catch(() => { creditsFilled = false; });
  }
  const creditsSheet = () => credits || (credits = makeSheet('credits', 'Picture credits',
    '<p>The food stickers are cut out from photos on Wikimedia Commons and Unsplash. Below is who took each photo, its license, and where to find the original.</p><ul class="psheet-list"></ul>', fillCredits));
  $('credits-btn').onclick = () => { openSettings(false); creditsSheet().open(); };

  // ---------- Tricky foods (for grown-ups) ----------
  // In the Settings menu, once there is something to show. It lists the foods a child put in a different column
  // on their first try, in two groups: thought it was healthier, and thought it was less healthy. Most off first.
  // Nothing leaves the device.
  $('grown-btn').onclick = () => { openSettings(false); trickySheet().open(); };
  let tricky = null, trickyAll = true;
  function trickyFoods(all) {
    const out = [];
    FOODS.forEach(f => {
      const tries = all ? (hist[f.id] || []) : (typeof first[f.id] === 'number' && chart.includes(f.id) ? [first[f.id]] : []);
      const misses = tries.filter(g => typeof g === 'number' && g !== f.col);
      if (!misses.length) return;
      const g = misses[misses.length - 1]; // the latest miss is the one shown
      out.push({ f, g, times: misses.length, off: Math.abs(g - f.col) });
    });
    return out.sort((a, b) => b.off - a.off || b.times - a.times || a.f.name.localeCompare(b.f.name));
  }
  function fillTricky(body) {
    body.querySelectorAll('.tricky-tabs button').forEach(b => b.setAttribute('aria-pressed', (b.dataset.all === '1') === trickyAll));
    const list = body.querySelector('.tricky-list'), items = trickyFoods(trickyAll);
    list.textContent = '';
    if (!items.length) {
      list.innerHTML = `<p class="tricky-empty">${(trickyAll ? histCount(hist) : Object.keys(first).length) ? 'No tricky foods yet. Every first guess was right!' : 'Nothing here yet. Foods show up here after your kid sorts them.'}</p>`;
      return;
    }
    [['Thought it was healthier', x => x.g > x.f.col], ['Thought it was less healthy', x => x.g < x.f.col]].forEach(([title, keepIt]) => {
      const group = items.filter(keepIt); if (!group.length) return;
      const h = document.createElement('h3'); h.className = 'tricky-group'; h.textContent = title; list.appendChild(h);
      group.forEach(({ f, g, times }) => {
        // The food on a little board of the five columns: it sits in its real column, and a gray ghost of it
        // sits in the column they guessed (Cecilia's pick, 21 Dec 2026).
        const row = document.createElement('div'); row.className = 'tricky-food';
        row.innerHTML = `<div class="tricky-head"><h4></h4>${times > 1 ? `<span class="tricky-times">${times} times</span>` : ''}</div>
          <div class="tricky-board" role="img"></div>`;
        row.querySelector('h4').textContent = f.name + (f.type ? ` (${f.type})` : '');
        const boardEl = row.querySelector('.tricky-board');
        boardEl.setAttribute('aria-label', `First guess ${COLS[g - 1].name}. Really ${COLS[f.col - 1].name}.`);
        COLS.forEach((c, k) => {
          const n = k + 1, cell = document.createElement('div');
          cell.className = 'tricky-cell' + (n === f.col ? ' real' : n === g ? ' guess' : ''); cell.dataset.n = n;
          if (n === f.col || n === g) cell.appendChild(picture(f));
          const name = document.createElement('span'); name.textContent = c.name; cell.appendChild(name);
          boardEl.appendChild(cell);
        });
        list.appendChild(row);
      });
    });
  }
  const trickySheet = () => {
    if (tricky) return tricky;
    tricky = makeSheet('tricky', 'Tricky foods',
      `<div class="tricky-tabs" role="group" aria-label="Which games"><button type="button" data-all="1">All games</button><button type="button" data-all="0">This game</button></div>
      <div class="tricky-list"></div>`, fillTricky);
    const body = document.querySelector('.psheet-tricky .psheet-body');
    body.querySelectorAll('.tricky-tabs button').forEach(b => b.onclick = () => { trickyAll = b.dataset.all === '1'; fillTricky(body); });
    return tricky;
  };

  // ---------- Drag and drop (mouse, finger or pen) ----------
  let drag = null;
  // The dragged food is 230% of a food sitting in a column, but never wider than 30% of the screen: on a phone the
  // column foods are already big for the screen, so 230% there was too much (about 132px on an iPhone, 182px on an iPad).
  const GHOST_SIZE = 2.3, GHOST_MAX = .3;
  // A drag that loses its finger (a second finger, the app going to the background, the browser taking over the
  // touch) is cleared away, so a sticker never stays stuck in mid-air or faded.
  function clearStray() {
    document.querySelectorAll('.ghost').forEach(g => g.remove());
    document.querySelectorAll('.food.lifted').forEach(f => f.classList.remove('lifted'));
    document.querySelectorAll('.col.over, .tray.over').forEach(t => t.classList.remove('over'));
  }
  function dropDrag() { if (drag) { const d = drag; drag = null; try { d.el.releasePointerCapture?.(d.pid); } catch (e) {} } clearStray(); }
  addEventListener('blur', dropDrag);
  document.addEventListener('visibilitychange', () => { if (document.hidden) dropDrag(); });
  document.addEventListener('pointerdown', e => {
    if (drag) { if (e.pointerId !== drag.pid) return; dropDrag(); } // one sticker at a time: ignore a second finger
    clearStray();
    if (e.wheelCaught) return; // that finger stopped a turning wheel; it is not a tap on a food
    const el = e.target.closest('.food'); if (!el || e.button > 0) return;
    sayName(el.dataset.id);
    drag = { el, id: el.dataset.id, placed: board.contains(el), x: e.clientX, y: e.clientY, pid: e.pointerId, moving: false, ghost: null, target: null };
  });
  // On the food wheel, a sideways swipe spins the wheel; pulling a food up lifts it off to drag.
  let spin = null, spunAt = 0;
  pileEl.addEventListener('pointerdown', e => {
    if (!wheel || e.button > 0) return;
    // A finger that lands while the wheel is still turning only catches the wheel: it never picks up or taps a food.
    const caught = !!anim; if (caught) e.wheelCaught = true;
    stopSpin();
    spin = { x: e.clientX, y: e.clientY, pid: e.pointerId, rot0: rot, on: false, last: side ? e.clientY : e.clientX, t: performance.now(), t0: performance.now(), v: 0, caught, onFood: !caught && !!e.target.closest('.food') };
  });
  window.addEventListener('pointermove', e => {
    if (!spin || e.pointerId !== spin.pid) return;
    // dx runs along the wheel, dy away from it (towards the columns). The side wheel turns with up and down.
    const dx = side ? e.clientY - spin.y : e.clientX - spin.x, dy = side ? e.clientX - spin.x : e.clientY - spin.y;
    if (!spin.on) {
      const phone = innerWidth < 600;
      if (Math.hypot(dx, dy) < (spin.onFood ? (phone ? 14 : 12) : 8)) return;
      // Started on a food: it's a drag unless the finger slides almost flat sideways straight away.
      // Any real upward pull, or holding the food a moment first, lifts the food instead of spinning.
      // On phones a thumb swipe curves upward a lot, so it takes a much steeper pull (or a longer hold) to lift a food.
      const toFood = spin.onFood ? (dy < 0 && -dy > Math.abs(dx) * (phone ? 1 : 0.35)) || performance.now() - spin.t0 > (phone ? 400 : 250) : Math.abs(dx) < Math.abs(dy);
      if (toFood) { spin = null; return; } // leave it to the food drag
      spin.on = true; drag = null;
    }
    const now = performance.now(), dt = Math.max(1, now - spin.t);
    const along = side ? e.clientY : e.clientX;
    spin.v = 0.7 * spin.v + 0.3 * ((along - spin.last) / dt); spin.last = along; spin.t = now;
    rot = spin.rot0 - dx / wheelGeo.r; layoutWheel();
    e.preventDefault();
  }, { capture: true, passive: false });
  window.addEventListener('pointerup', e => {
    if (!spin || e.pointerId !== spin.pid) return;
    const s = spin; spin = null;
    if (!s.on) { if (s.caught) snap(); return; } // caught mid-turn and let go: settle on the nearest food
    spunAt = performance.now(); // a spin is not a tap: don't let it press More foods
    coast(-s.v / wheelGeo.r);
  }, true);
  window.addEventListener('pointercancel', e => { if (spin && e.pointerId === spin.pid) { spin = null; snap(); } }, true);
  window.addEventListener('pointermove', e => {
    if (!drag || e.pointerId !== drag.pid) return;
    if (!drag.moving) {
      if (spin && !spin.on && spin.pid === e.pointerId) return; // the wheel is still working out if this is a spin or a drag
      if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 8) return;
      drag.moving = true; drag.el.classList.add('lifted');
      try { drag.el.setPointerCapture(drag.pid); } catch (e) {} // keep getting this finger's moves wherever it goes
      const g = document.createElement('div'); g.className = 'ghost'; g.appendChild(picture(byId[drag.id])); document.body.appendChild(g); drag.ghost = g;
      // The food in the hand is GHOST_SIZE times a food sitting in a column (Cecilia), so it grows and shrinks with the layout
      const inCol = board.querySelector('.col .food img')?.getBoundingClientRect().width;
      drag.size = Math.round(Math.min(inCol ? inCol * GHOST_SIZE : 110, innerWidth * GHOST_MAX)); g.style.width = drag.size + 'px';
    }
    drag.ghost.style.transform = `translate(${e.clientX - drag.size / 2}px, ${e.clientY - drag.size * .56}px)`;
    const under = document.elementFromPoint(e.clientX, e.clientY);
    const target = under?.closest('.col') || (drag.placed && under?.closest('.tray')) || null;
    if (target !== drag.target) { drag.target?.classList.remove('over'); target?.classList.add('over'); drag.target = target; }
    e.preventDefault();
  }, { passive: false });
  function endDrag(e, cancelled) {
    if (!drag || e.pointerId !== drag.pid) return;
    const d = drag; drag = null;
    try { d.el.releasePointerCapture?.(d.pid); } catch (err) {}
    if (!d.moving) { if (!cancelled) { if (d.placed) openSheet(d.id); else nudge(d.el); } return; }
    clearStray();
    if (cancelled || !d.target) return;
    if (d.target === tray) toPile(d.id); else guess(d.id, +d.target.dataset.n);
  }
  // A tap on a pile food wiggles it, as a hint that it wants to be dragged.
  function nudge(el) { el.classList.remove('nudge'); void el.offsetWidth; el.classList.add('nudge'); }
  window.addEventListener('pointerup', e => endDrag(e, false));
  window.addEventListener('pointercancel', e => endDrag(e, true));
  document.addEventListener('lostpointercapture', e => { if (drag && drag.moving && e.pointerId === drag.pid) endDrag(e, true); });
  // Keyboard: Enter or Space on a sticker opens its card (pointer taps are handled above).
  board.addEventListener('click', e => { const el = e.target.closest('.food'); if (el && e.detail === 0) openSheet(el.dataset.id); });
  // Keyboard: Delete sends a sorted food back to the pile; 1 to 5 on a pile food puts it in that column.
  board.addEventListener('keydown', e => {
    const el = e.target.closest('.food'); if (!el) return;
    if (e.key === 'Delete' || e.key === 'Backspace') { toPile(el.dataset.id); e.preventDefault(); }
  });
  pileEl.addEventListener('keydown', e => {
    const el = e.target.closest('.food'); if (!el) return;
    if (e.key >= '1' && e.key <= '5') { guess(el.dataset.id, +e.key); e.preventDefault(); }
  });

  // More foods: add another handful to the end of the pile and open the pile up so they show.
  pileEl.addEventListener('click', e => {
    if (!e.target.closest('.more') || performance.now() - spunAt < 400) return;
    const left = FOODS.map(f => f.id).filter(id => !chart.includes(id) && !pile.includes(id));
    const added = [];
    for (let i = pileSize(); i > 0 && left.length; i--) added.push(left.splice(Math.floor(Math.random() * left.length), 1)[0]);
    pile.push(...added); save(); render();
    if (wheel) { spinTo(pile.indexOf(added[0])); return; }
    setBig(true);
    pileEl.querySelector(`.food[data-id="${added[0]}"]`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  });
  // The pile opens taller to show more foods at once, and closes again.
  const toggle = $('tray-toggle');
  function setBig(on) {
    tray.classList.toggle('big', on); toggle.setAttribute('aria-expanded', on);
    toggle.setAttribute('aria-label', on ? 'Show less of the food pile' : 'Show more of the food pile');
  }
  toggle.onclick = () => setBig(!tray.classList.contains('big'));
  // The pile can only open taller when its foods (and More foods) take more than one row.
  function checkRows() {
    if (wheel) { toggle.hidden = true; return; }
    const kids = [...pileEl.children], many = kids.some(k => k.offsetTop !== kids[0].offsetTop);
    toggle.hidden = !many;
    if (!many && tray.classList.contains('big')) setBig(false);
  }
  new MutationObserver(checkRows).observe(pileEl, { childList: true });
  new ResizeObserver(checkRows).observe(pileEl);

  // ---------- Food wheel (trial): the pile as a big wheel along the bottom, full of foods all the way round ----------
  // Switched on in Settings (or with ?wheel). It spins round and round with no end; the food at the top is a bit
  // bigger. The wheel is cut out as a circle, and runs off the bottom of the screen.
  let rot = 0, anim = 0, wheelGeo = { r: 300, step: .25 };
  // A phone held sideways: the wheel stands on the right edge instead, turning up and down, so the columns get
  // the whole height of the short screen.
  const sideMQ = matchMedia('(orientation: landscape) and (max-height: 560px)');
  let side = sideMQ.matches;
  document.documentElement.classList.toggle('wheel-side', side);
  sideMQ.addEventListener?.('change', () => {
    side = sideMQ.matches; document.documentElement.classList.toggle('wheel-side', side);
    stopSpin(); rot = 0; wheelGeo.bunched = false; pileW = 0;
    if (wheel) { render(); fitWheel(); } lapCols();
  });
  const TAU = Math.PI * 2, wrap = a => a - TAU * Math.floor((a + Math.PI) / TAU); // an angle, kept between -half and +half a turn
  const wheelItems = () => [...pileEl.querySelectorAll('.food')];
  function wheelSize() {
    const W = pileEl.clientWidth || innerWidth, phone = innerWidth < 600 || side;
    const L = side ? (pileEl.clientHeight || innerHeight) : W; // how long the wheel's visible edge is
    const R = Math.max(300, Math.min(L * 0.8, 760)), r = R - (phone ? 58 : 66), gap = side ? 100 : phone ? 76 : 104; // side: each food's name sits under it, so more room
    return { W, R, r, slots: Math.max(6, Math.floor(TAU * r / gap)) }; // slots: how many foods fill the rim
  }
  function layoutWheel() {
    const { W, R, r, slots } = wheelSize(), items = wheelItems(), top = 26; if (!pileEl.clientWidth || !items.length) return;
    // A full wheel: foods spread evenly all the way round, so there are no empty spots, and it spins forever.
    // Only a few foods left: they sit side by side in one bunch (easy to find), and the wheel stops at either end.
    const n = items.length, bunched = n < slots, step = bunched ? TAU / slots : TAU / n;
    if (bunched) {
      if (!wheelGeo.bunched) rot = Math.floor((n - 1) / 2) * step; // just became a bunch: put its middle food at the top
      rot = Math.min(Math.max(rot, -0.45 * step), (n - 1 + 0.45) * step);
    }
    wheelGeo = { r, step, n, bunched };
    const slot = Math.round(rot / step); // a soft tick each time a food passes the middle
    if (wheelSlot !== null && slot !== wheelSlot && (spin?.on || anim)) wheelTick();
    wheelSlot = slot;
    const H = pileEl.clientHeight; // side wheel: its centre sits off the right edge, level with the middle
    pileEl.style.clipPath = side ? `circle(${R + 28}px at ${top + R}px 50%)` : `circle(${R + 28}px at 50% ${top + R}px)`;
    let disc = pileEl.querySelector('.wheel-disc');
    if (!disc) { disc = document.createElement('div'); disc.className = 'wheel-disc'; disc.setAttribute('aria-hidden', 'true'); pileEl.appendChild(disc); }
    disc.style.width = disc.style.height = 2 * R + 'px';
    disc.style.transform = side ? `translate(${top}px, ${H / 2 - R}px) rotate(${-rot}rad)` : `translate(${W / 2 - R}px, ${top}px) rotate(${-rot}rad)`;
    items.forEach((el, i) => {
      const k = i >= gap.from && i !== gap.last ? i + gap.amt : i; // while closing a gap, later foods start one place further on
      const a = bunched ? k * step - rot : wrap(k * step - rot), w = el.offsetWidth;
      const x = side ? top + R - r * Math.cos(a) : W / 2 + r * Math.sin(a), y = side ? H / 2 + r * Math.sin(a) : top + R - r * Math.cos(a);
      const s = 1 + 0.14 * Math.max(0, 1 - Math.abs(a) / step);
      el.style.transformOrigin = `50% ${w / 2}px`;
      el.style.transform = side ? `translate(${x - w / 2}px, ${y - w / 2}px)` : `translate(${x - w / 2}px, ${y - w / 2}px) rotate(${a}rad)`; // side: foods stay upright
      el.style.setProperty('--s', s); // only the picture grows at the top; every name stays the same size
      el.style.visibility = Math.abs(a) > 1.7 ? 'hidden' : ''; // the bottom half is off screen anyway
      if (!side) arcName(el, r, w);
    });
  }
  // On the wheel, each food's name curves along the circle, like writing round the rim of a plate.
  // It is drawn once per food and wheel size; spinning only turns it with its food. Long names go on two lines,
  // the second on a slightly smaller circle.
  const measure = document.createElement('canvas').getContext('2d');
  document.fonts?.ready.then(() => { wheelItems().forEach(el => delete el.dataset.arc); if (wheel) layoutWheel(); }); // measure again with the real font
  function arcName(el, r, w) {
    const span = el.querySelector('span'); if (!span) return;
    const key = r + '|' + w + '|' + span.textContent; if (el.dataset.arc === key) return;
    el.dataset.arc = key; el.querySelector('svg.arc')?.remove();
    const cs = getComputedStyle(span), fs = parseFloat(cs.fontSize), lh = fs * 1.12;
    measure.font = `400 ${fs}px ${cs.fontFamily}`;
    const lines = []; let cur = '';
    for (const word of span.textContent.split(/\s+/)) {
      const t = cur ? cur + ' ' + word : word;
      if (cur && measure.measureText(t).width > w - 8) { lines.push(cur); cur = word; } else cur = t;
    }
    if (cur) lines.push(cur);
    const cx = w / 2, cy = w / 2 + r, base = span.offsetTop + fs * 0.82; // the wheel's centre, in this food's own frame
    const NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('class', 'arc'); svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('width', w); svg.setAttribute('height', w); svg.style.fontSize = fs + 'px';
    lines.forEach((line, i) => {
      const rho = cy - base - i * lh, half = Math.min(1.2, (w * 1.6) / rho); // radius of this line, and how far round its path runs
      const id = 'arc-' + Math.random().toString(36).slice(2);
      const p = document.createElementNS(NS, 'path'); p.id = id;
      p.setAttribute('d', `M ${cx - rho * Math.sin(half)} ${cy - rho * Math.cos(half)} A ${rho} ${rho} 0 0 1 ${cx + rho * Math.sin(half)} ${cy - rho * Math.cos(half)}`);
      p.setAttribute('fill', 'none');
      const t = document.createElementNS(NS, 'text'), tp = document.createElementNS(NS, 'textPath');
      tp.setAttribute('href', '#' + id); tp.setAttribute('startOffset', '50%'); tp.setAttribute('text-anchor', 'middle'); tp.textContent = line;
      t.appendChild(tp); svg.append(p, t);
    });
    el.appendChild(svg);
  }
  function stopSpin() { cancelAnimationFrame(anim); anim = 0; }
  // A food left the wheel at place `from`: everything after it glides back one place to fill the gap.
  let gap = { from: Infinity, amt: 0, last: -1 }, gapAnim = 0;
  function closeGap(from, last) {
    cancelAnimationFrame(gapAnim); gap = { from, amt: 1, last };
    const t0 = performance.now(), ms = calm() ? 1 : 380;
    const tick = now => {
      const k = Math.min(1, (now - t0) / ms); gap.amt = Math.pow(1 - k, 3); // eases in, slows at the end
      if (k >= 1) gap = { from: Infinity, amt: 0, last: -1 };
      layoutWheel(); if (k < 1) gapAnim = requestAnimationFrame(tick); else gapAnim = 0;
    };
    gapAnim = requestAnimationFrame(tick);
  }
  function animateTo(target) {
    stopSpin(); const from = rot, t0 = performance.now(), ms = calm() ? 1 : 420;
    const tick = now => { const k = Math.min(1, (now - t0) / ms), e = 1 - Math.pow(1 - k, 3); rot = from + (target - from) * e; layoutWheel(); if (k < 1) anim = requestAnimationFrame(tick); else anim = 0; };
    anim = requestAnimationFrame(tick);
  }
  function snap() { const g = wheelGeo; let k = Math.round(rot / g.step); if (g.bunched) k = Math.min(Math.max(k, 0), g.n - 1); animateTo(k * g.step); }
  function spinTo(i) { const g = wheelGeo; animateTo(g.bunched ? Math.max(0, i) * g.step : rot + wrap(Math.max(0, i) * g.step - rot)); } // the short way round
  function coast(v) { // v: radians per ms; slows down, then settles on the nearest food
    stopSpin(); if (calm()) { snap(); return; }
    let last = performance.now();
    const tick = now => {
      const dt = now - last; last = now; const before = rot + v * dt; rot = before; v *= Math.pow(0.994, dt);
      layoutWheel();
      if (rot !== before) v = 0; // a bunch of foods: stopped at its end
      if (Math.abs(v) > 0.00004) anim = requestAnimationFrame(tick); else { anim = 0; snap(); }
    };
    anim = requestAnimationFrame(tick);
  }
  pileEl.addEventListener('focusin', e => { if (!wheel) return; const i = wheelItems().indexOf(e.target.closest('.food')); if (i >= 0) spinTo(i); });
  function setWheel(on) {
    wheel = on; keep(WHEEL_KEY, 'on');
    tray.classList.toggle('wheel', on); document.documentElement.classList.toggle('wheel-on', on); setBig(false); stopSpin();
    pileEl.querySelector('.wheel-disc')?.remove(); pileEl.style.clipPath = '';
    if (on) { refill(); save(); }
    else if (pile.length > pileSize()) { pile = pile.slice(0, pileSize()); save(); } // back to a small pile
    rot = 0; wheelGeo.bunched = false; render();
    if (!on) wheelItems().forEach(el => { el.style.transform = el.style.transformOrigin = el.style.visibility = ''; });
    checkRows();
  }
  // Sorted foods show just their picture; a switch in Settings shows their names too.
  const NAMES_KEY = 'food-scale-names';
  let names = false;
  try { names = localStorage.getItem(NAMES_KEY) === 'on'; } catch (e) {}
  function setNames(on, quiet) {
    names = on; if (!quiet) keep(NAMES_KEY, on ? 'on' : 'off');
    document.documentElement.classList.toggle('col-names', on);
    const b = $('names-btn'); b.querySelector('.ml').textContent = on ? 'Names in columns: On' : 'Names in columns: Off'; b.setAttribute('aria-pressed', on);
  }
  $('names-btn').onclick = () => { setNames(!names); lapCols(); };
  // Read aloud: touching a food says its name, in the device's own voice (works offline). Off to start with.
  const SPEAK_KEY = 'food-scale-speak';
  let speakOn = false, spoke = { id: null, at: 0 };
  try { speakOn = localStorage.getItem(SPEAK_KEY) === 'on'; } catch (e) {}
  // The most natural English voice the device has: a downloaded Premium or Enhanced voice if there is one
  // (Settings > Accessibility > Spoken Content > Voices), then the gentler built-in voices, then any English one.
  function bestVoice() {
    const all = (window.speechSynthesis?.getVoices() || []).filter(v => /^en/i.test(v.lang));
    const score = v => (/premium/i.test(v.name) ? 40 : /enhanced/i.test(v.name) ? 30 : 0)
      + (/^(Ava|Zoe|Samantha|Allison|Susan|Evan|Nathan|Serena|Kate|Karen|Moira|Tessa)/i.test(v.name) ? 10 : 0)
      + (/^en[-_]US/i.test(v.lang) ? 3 : 0) + (v.localService ? 1 : 0)
      - (/compact|novelty|Albert|Bad News|Bahh|Bells|Boing|Bubbles|Cellos|Wobble|Jester|Organ|Superstar|Trinoids|Whisper|Zarvox|Fred|Junior|Ralph|Grandma|Grandpa|Rocko|Shelley|Flo|Eddy|Reed|Sandy/i.test(v.name) ? 50 : 0);
    return all.sort((a, b) => score(b) - score(a))[0] || null;
  }
  function sayName(id) {
    if (!speakOn || !byId[id]) return;
    const now = Date.now(); if (spoke.id === id && now - spoke.at < 1500) return; // not again while it's still saying it
    spoke = { id, at: now };
    playClip(id, () => speakText(byId[id].name));
  }
  // Recorded names (voices/<id>.mp4, the Kokoro "Heart" voice). If a clip is missing, the device's voice says it.
  let clip = null;
  function playClip(id, fallback) {
    try { if (clip) { clip.pause(); clip = null; } speechSynthesis?.cancel(); } catch (e) {}
    const a = new Audio(`voices/${id}.mp4`); clip = a;
    a.onerror = () => { if (clip === a) fallback(); };
    a.play().catch(() => { if (clip === a) fallback(); });
  }
  function speakText(text) {
    if (!window.speechSynthesis) return;
    try {
      speechSynthesis.cancel(); // a new food interrupts the last one, so voices never pile up
      const u = new SpeechSynthesisUtterance(text), v = bestVoice();
      if (v) u.voice = v; u.lang = v ? v.lang : 'en-US';
      speechSynthesis.speak(u);
    } catch (e) {}
  }
  function setSpeak(on, quiet) {
    speakOn = on; if (!quiet) keep(SPEAK_KEY, on ? 'on' : 'off');
    const b = $('speak-btn'); b.querySelector('.ml').textContent = on ? 'Read aloud: On' : 'Read aloud: Off'; b.setAttribute('aria-pressed', on);
    if (!on) try { speechSynthesis.cancel(); } catch (e) {}
  }
  setSpeak(speakOn, true);
  $('speak-btn').onclick = () => { setSpeak(!speakOn); if (speakOn) { spoke = { id: null, at: 0 }; playClip('_on', () => speakText("Read aloud is on. When you tap a food, I'll say its name.")); } };
  // A column that is getting full squeezes its stickers together so more fit on screen: each row slides up over
  // the one above, just enough to fit, but always leaving at least 46px of every sticker showing to tap.
  function lapCols() {
    const bottom = innerHeight - (wheel && side ? 12 : wheel ? tray.offsetHeight * 0.55 : tray.offsetHeight);
    COLS.forEach(c => {
      const body = bodyOf(c.n), items = [...body.children];
      items.forEach(el => el.style.marginTop = '');
      if (items.length < 2) return;
      const top0 = items[0].offsetTop, perRow = items.filter(el => el.offsetTop === top0).length;
      const rows = Math.ceil(items.length / perRow), h = items[0].offsetHeight, gap = 4;
      const avail = bottom - (body.getBoundingClientRect().top + scrollY) - 12;
      const need = rows * h + (rows - 1) * gap;
      if (rows < 2 || need <= avail) return;
      const lap = Math.min(h - 46, h * 0.45, (need - avail) / (rows - 1));
      if (lap <= 0) return;
      items.forEach((el, i) => { if (i >= perRow) el.style.marginTop = `${-lap}px`; });
    });
  }
  setNames(names, true);
  // Background colour, picked in Settings from Cecilia's five favourites. Cream to start with.
  const THEME_KEY = 'food-scale-bg';
  const THEMES = [['cream', 'Cream'], ['sunshine', 'Sunshine'], ['rainbow', 'Rainbow'], ['peach', 'Peach'], ['lavender', 'Lavender']];
  let theme = 'cream';
  try { const t = localStorage.getItem(THEME_KEY); if (THEMES.some(([k]) => k === t)) theme = t; } catch (e) {}
  const swatches = $('bg-swatches');
  THEMES.forEach(([k, label]) => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = `bg-swatch bg-${k}`; b.dataset.theme = k; b.setAttribute('role', 'radio'); b.setAttribute('aria-label', label); b.title = label;
    b.onclick = () => setTheme(k);
    swatches.appendChild(b);
  });
  function setTheme(k, quiet) {
    theme = k; if (!quiet) keep(THEME_KEY, k);
    document.documentElement.dataset.theme = k;
    swatches.querySelectorAll('.bg-swatch').forEach(b => b.setAttribute('aria-checked', b.dataset.theme === k));
  }
  setTheme(theme, true);
  // The wheel is laid out from the pile's width, so whenever that width changes (rotating the iPad, the app
  // window settling at launch, Split View), lay it out again: otherwise it stays centred on the old width.
  let pileW = 0;
  new ResizeObserver(() => { const k = pileEl.clientWidth + 'x' + pileEl.clientHeight; if (!wheel || k === pileW) return; pileW = k; fitWheel(); }).observe(pileEl);
  addEventListener('resize', () => { lapCols(); if (wheel) fitWheel(); }); // a bigger screen holds a bigger wheel
  // When the screen changes size (turning the phone), the wheel holds a different number of foods. Fill it up, or take
  // the extras off, so foods never bunch up on top of each other after turning back upright.
  function fitWheel() {
    if (pile.length < pileSize()) { refill(); save(); }
    if (wheelItems().length !== Math.min(pile.length, pileSize())) render(); else layoutWheel();
  }

  // Once the page scrolls and the column names stick to the top, they square off and cover all the way up,
  // so no food peeks out above or beside them.
  const checkStuck = () => {
    const h = board.querySelector('.col-head'); if (!h) return;
    const stuck = h.getBoundingClientRect().top <= parseFloat(getComputedStyle(h).top) + 0.5 && scrollY > 0;
    document.documentElement.classList.toggle('cols-stuck', stuck);
    if (stuck) board.querySelectorAll('.col-head').forEach(c => { const r = c.getBoundingClientRect(); c.style.setProperty('--x', r.left + 'px'); c.style.setProperty('--y', r.top + 'px'); });
  };
  addEventListener('scroll', checkStuck, { passive: true }); addEventListener('resize', checkStuck);

  // Keep the page clear of the bottom sheet, however tall it is.
  const fit = () => document.body.style.setProperty('--tray', tray.offsetHeight + 'px');
  new ResizeObserver(fit).observe(tray);
  // Toasts line up with the five columns: same left and right edges.
  const fitToast = () => { const r = board.getBoundingClientRect(); if (!r.width) return; const st = document.documentElement.style;
    st.setProperty('--board-w', r.width + 'px'); st.setProperty('--board-c', (r.left + r.width / 2) + 'px'); };
  new ResizeObserver(fitToast).observe(board); addEventListener('resize', fitToast);

  refill(); save();
  if (wheel) { refill(); save(); }
  render(); setWheel(wheel);

  // In the app: if the device's own storage has newer progress than the browser storage (iOS can clear that),
  // bring it back. Same for the Sound and Food wheel switches.
  if (NATIVE && window.Capacitor.nativePromise) {
    const get = k => window.Capacitor.nativePromise('Preferences', 'get', { key: k }).then(r => r && r.value).catch(() => null);
    get(KEY).then(v => {
      let s = null; try { s = JSON.parse(v || 'null'); } catch (e) {}
      if (!s || !Array.isArray(s.chart) || (s.at || 0) <= savedAt) { save(); return; } // ours is newest: copy it over
      chart = s.chart.filter(id => byId[id]); pile = (s.pile || []).filter(id => byId[id] && !chart.includes(id)); first = s.first || {};
      savedAt = s.at; try { localStorage.setItem(KEY, v); } catch (e) {}
      refill(); render();
    });
    get(SOUND_KEY).then(v => { if (v && (v === 'on') !== soundOn) { soundOn = v === 'on'; try { localStorage.setItem(SOUND_KEY, v); } catch (e) {} showSound(); } });
    get(NAMES_KEY).then(v => { if (v && (v === 'on') !== names) setNames(v === 'on'); });
    get(SPEAK_KEY).then(v => { if (v && (v === 'on') !== speakOn) setSpeak(v === 'on', true); });
    get(THEME_KEY).then(v => { if (v && v !== theme && THEMES.some(([k]) => k === v)) { setTheme(v, true); try { localStorage.setItem(THEME_KEY, v); } catch (e) {} } });
    get(SCORES_KEY).then(v => { // join the device's board with this one
      let s = []; try { s = JSON.parse(v || '[]'); } catch (e) {}
      if (!Array.isArray(s) || !s.length) return;
      const seen = new Set(), board = topTen([...getScores(), ...s].filter(x => x && !seen.has(x.at) && seen.add(x.at)));
      keep(SCORES_KEY, JSON.stringify(board));
    });
    get(HIST_KEY).then(v => { // the device's guesses win if it has more of them (the browser storage was cleared)
      let h = null; try { h = JSON.parse(v || 'null'); } catch (e) {}
      if (h && typeof h === 'object' && histCount(h) > histCount(hist)) { hist = h; try { localStorage.setItem(HIST_KEY, v); } catch (e) {} }
    });
    get(BEST_KEY).then(v => { try { if (v && +v > (+localStorage.getItem(BEST_KEY) || 0)) localStorage.setItem(BEST_KEY, v); } catch (e) {} });
  }
  // Material try-outs (material-options.html): ?bg=cream&mat=<name>&show=toast|menu
  if (PREVIEW_BG) {
    const P = new URLSearchParams(location.search);
    if (P.get('mat')) document.documentElement.dataset.mat = P.get('mat');
    if (P.get('show') === 'toast') setTimeout(() => { showToast('broccoli', 5, 3); clearTimeout(toastTimer); }, 300);
    if (P.get('show') === 'menu') setTimeout(() => openSettings(true), 300);
  }
})();

// ---------- Opening animation ----------
// The letters of "Food Sort" in the title font. The ones a real food looks like are drawn as that food (donut o,
// orange o, kiwi o, celery r), flat, with no shading or shadows; the rest stay plain type (Cecilia's pick, 21 Dec 2026). They all tumble in jumbled,
// sort themselves into order, and the foods turn into plain letters too. Then the word glides up into the title (Cecilia, 21 Dec 2026). Tap to skip. Not shown with Reduce Motion on, or with ?nointro.
(function intro() {
  const h1 = document.querySelector('h1');
  if (!h1 || matchMedia('(prefers-reduced-motion: reduce)').matches || /[?&]nointro\b/.test(location.search)) return;
  // Each food is cut from the font's own letter (Unbounded 700 at 100px, baseline at y 0), so it is exactly the
  // shape of the letter it turns into. Same style as the strawberry O we tried in the title: flat colors, no outlines,
  // a darker shade on the right, and the strawberry's two greens for leaves, which may poke out of the letter.
  let cid = 0;
  const G1 = '#45b356', G2 = '#2f9442', FONT = 'font-family="Unbounded, sans-serif" font-weight="700" font-size="100"';
  const glyph = (ch, extra = '') => `<text x="0" y="0" ${FONT} ${extra}>${ch}</text>`;
  // inside: drawn only inside the letter; outside: drawn on top, may poke out
  const cut = (ch, base, inside, outside = '') => { const id = 'ifs' + (++cid);
    return `<clipPath id="${id}">${glyph(ch)}</clipPath>${glyph(ch, `fill="${base}"`)}<g clip-path="url(#${id})">${inside}</g>${outside}`; };
  const rim = (ch, c, w) => glyph(ch, `fill="none" stroke="${c}" stroke-width="${w}"`); // a band just inside the letter's edge
  const leaf = (x, y, deg, len, wid, c) => `<path transform="translate(${x} ${y}) rotate(${deg})" d="M0 0C${wid} ${len * .2} ${wid * .7} ${len} 0 ${len}C${-wid * .7} ${len} ${-wid} ${len * .2} 0 0Z" fill="${c}"/>`;
  const sprinkle = ([x, y, r, c]) => `<rect x="${x - 4}" y="${y - 1.6}" width="8" height="3.2" rx="1.6" fill="${c}" transform="rotate(${r} ${x} ${y})"/>`;
  const seeds = (n, rx, ry) => Array.from({ length: n }, (_, i) => { const a = i / n * Math.PI * 2; return `<ellipse cx="${(39.6 + Math.cos(a) * rx).toFixed(1)}" cy="${(-28.6 + Math.sin(a) * ry).toFixed(1)}" rx="1.9" ry="2.6" fill="#2b2412"/>`; }).join('');
  const plain = ch => glyph(ch, 'fill="#222222"'); // letters with no food that looks like them stay plain type
  const O = '<ellipse cx="39.6" cy="-28.6" rx="36.6" ry="30.2"/>'; // the outside of the font's o, filled in: a whole fruit
  const whole = (base, inside, outside = '') => { const id = 'ifs' + (++cid);
    return `<clipPath id="${id}">${O}</clipPath><g fill="${base}">${O}</g><g clip-path="url(#${id})">${inside}</g>${outside}`; };
  const FOODS = [
    ['F', 77, plain('F')],
    ['o', 79, cut('o', '#f78fb8', rim('o', '#e8a65c', 13) + '' + [[18, -44, 30, '#ffd23f'], [44, -51, -20, '#5ec4f0'], [64, -36, 70, '#fff'], [60, -14, -25, '#7bd389'], [36, -6, 10, '#5ec4f0'], [14, -20, -60, '#fff']].map(sprinkle).join(''))],
    ['o', 79, whole('#f7962b', '<circle cx="26" cy="-40" r="1.6" fill="#ffb35c"/><circle cx="34" cy="-46" r="1.6" fill="#ffb35c"/><circle cx="22" cy="-28" r="1.6" fill="#ffb35c"/>', leaf(40, -57, 200, 18, 10, G2) + leaf(40, -57, 150, 20, 11, G1))],
    ['d', 83, plain('d')],
    [' ', 25, ''],
    ['S', 84, plain('S')],
    ['o', 79, whole('#7a5a32', '<ellipse cx="39.6" cy="-28.6" rx="31.5" ry="25.5" fill="#8cc63f"/><ellipse cx="39.6" cy="-28.6" rx="9" ry="7.5" fill="#f1f5d6"/>' + seeds(12, 17, 13.5))],
    ['r', 55, cut('r', '#a8d672', '<path d="M10-52v48M17-52v48" stroke="#c6e79c" stroke-width="2.2" stroke-linecap="round"/>', leaf(40, -54, 245, 22, 10, G2) + leaf(44, -54, 215, 18, 9, G1))],
    ['t', 60, plain('t')]
  ];

  const root = document.documentElement; root.classList.add('intro-on');
  const ov = document.createElement('div'); ov.className = 'intro'; ov.setAttribute('aria-hidden', 'true');
  const word = document.createElement('div'); word.className = 'intro-word';
  const cs = getComputedStyle(h1), ls = parseFloat(cs.letterSpacing) / parseFloat(cs.fontSize) || -0.025;
  word.style.letterSpacing = ls + 'em';
  const slots = FOODS.map(([ch]) => { const el = document.createElement('span'); el.className = 'intro-letter'; el.textContent = ch === ' ' ? '\u00a0' : ch; word.appendChild(el); return el; });
  const mark = document.createElement('span'); mark.style.cssText = 'display:inline-block;width:0;height:0'; word.prepend(mark); // shows where the baseline is
  ov.appendChild(word); document.body.appendChild(ov);
  let done = false; const anims = [];
  const finish = () => { if (done) return; done = true; anims.forEach(a => { try { a.cancel(); } catch (e) {} }); root.classList.remove('intro-on'); ov.remove(); };
  // ?introdebug (used by tools/intro-player.html): the animation stays on screen at its end, can't be tapped away,
  // and hands its parts to the player so it can pause, replay and scrub through it.
  const DEBUG = /[?&]introdebug\b/.test(location.search);
  let started = false;
  if (!DEBUG) ov.addEventListener('pointerdown', () => { if (!done) finish(); });
  const fontReady = document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve();
  Promise.race([fontReady, new Promise(r => setTimeout(r, 1200))]).then(() => { if (!done) { started = true; play(); } });
  setTimeout(() => { if (!started) finish(); }, 4000); // never stuck

  function play() {
    const W = innerWidth, H = innerHeight, fs = parseFloat(getComputedStyle(word).fontSize), base = mark.getBoundingClientRect().bottom;
    const NS = 'http://www.w3.org/2000/svg', order = FOODS.map((f, i) => i).filter(i => FOODS[i][2]);
    const U = Math.min(W * 0.27, H * 0.17, 190), PILE = [[-1, -1.25], [0.15, -1.45], [1.15, -0.85], [-1.2, 0.05], [0, -0.1], [1.2, 0.4], [-0.55, 1.2], [0.7, 1.3]];
    const MIX = [4, 7, 1, 5, 0, 3, 6, 2]; // which pile spot each food tumbles to: out of order, so it has to sort
    slots.forEach(s => { s.style.opacity = 0; });
    order.forEach((i, k) => {
      const [, adv, art] = FOODS[i], r = slots[i].getBoundingClientRect();
      const svg = document.createElementNS(NS, 'svg'); svg.setAttribute('class', 'intro-food'); svg.setAttribute('viewBox', `0 -80 ${adv} 84`);
      svg.innerHTML = art; // our own drawings, written above
      const w = fs * adv / 100, h = fs * 0.84, left = r.left, top = base - fs * 0.8;
      Object.assign(svg.style, { left: left + 'px', top: top + 'px', width: w + 'px', height: h + 'px' });
      ov.appendChild(svg);
      const [px, py] = PILE[MIX[k]], dx = W / 2 + px * U - (left + w / 2), dy = H / 2 + py * U - (top + h / 2);
      const rot = (k % 2 ? 1 : -1) * (12 + (k * 7) % 18), pile = `translate(${dx}px, ${dy}px) rotate(${rot}deg) scale(1.35)`;
      anims.push(svg.animate([
        { transform: `translate(${dx}px, ${dy - 70}px) rotate(${rot * 2}deg) scale(.2)`, opacity: 0 },
        { transform: `translate(${dx}px, ${dy}px) rotate(${rot}deg) scale(1.5)`, opacity: 1, offset: .7 },
        { transform: pile, opacity: 1 }
      ], { duration: 460, delay: k * 90, easing: 'cubic-bezier(.3, .7, .3, 1)', fill: 'both' }));
      anims.push(svg.animate([ // hop into its place in the word
        { transform: pile },
        { transform: `translate(0, 0) rotate(${-rot * .15}deg) scale(1.05)`, offset: .75 },
        { transform: 'none' }
      ], { duration: 720, delay: 1300 + k * 60, easing: 'cubic-bezier(.45, 0, .25, 1)', fill: 'forwards' }));
      const t = 2500 + k * 70; // a beat to see the food word, then each food turns into its letter
      anims.push(svg.animate([{ transform: 'none', opacity: 1 }, { transform: 'scale(.92)', opacity: 0 }], { duration: 320, delay: t, easing: 'ease-in', fill: 'forwards' }));
      anims.push(slots[i].animate([{ opacity: 0, transform: 'scale(1.08)' }, { opacity: 1, transform: 'none' }], { duration: 320, delay: t, easing: 'ease-out', fill: 'forwards' }));
    });
    // last: the word glides into the title while the screen behind it fades away
    const end = 2500 + order.length * 70 + 500;
    // Line up the baselines, not the box tops: the title's line is taller than its letters, so matching tops
    // left the word too high and it jumped down when the real title appeared.
    const hm = document.createElement('span'); hm.style.cssText = 'display:inline-block;width:0;height:0'; h1.prepend(hm);
    const hBase = hm.getBoundingClientRect().bottom; hm.remove();
    const hr = h1.getBoundingClientRect(), now = word.getBoundingClientRect(), sc = hr.width / now.width;
    const ty = hBase - now.top - sc * (base - now.top);
    const glide = word.animate([{ transform: 'none' }, { transform: `translate(${hr.left - now.left}px, ${ty}px) scale(${sc})` }],
      { duration: 620, delay: end, easing: 'cubic-bezier(.5, 0, .2, 1)', fill: 'forwards' });
    anims.push(glide, ov.animate([{ backgroundColor: getComputedStyle(ov).backgroundColor }, { backgroundColor: 'transparent' }], { duration: 520, delay: end + 120, fill: 'forwards' }));
    if (DEBUG) { anims.forEach(a => a.persist && a.persist()); window.__intro = { anims, total: end + 660 }; } // keep every step, so it can scrub back
    else glide.finished.then(finish, () => {});
  }
})();

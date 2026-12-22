// App Store screenshots of Food Sort, at Apple's sizes: iPhone 6.9-inch (1320 x 2868) and iPad 13-inch (2064 x 2752).
// Opens the game in headless Chrome with a game already under way, made of the most photogenic food stickers
// (Cecilia, 21 Dec 2026), and saves five screens per device:
//   1 the board with foods sorted   2 a right guess and its message   3 a food card flipped open
//   4 Tricky foods                  5 the opening animation's food word
//
// Run:  node scripts/capture-store.mjs [out folder] [site url]
//   (defaults: ./store-shots and http://localhost:3140/, the local server in tools/serve.py)
// Needs Google Chrome in /Applications and Node 22 or later (for its built-in WebSocket). Not part of the site or app.

import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync, mkdtempSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const OUT = process.argv[2] || 'store-shots';
const SITE = process.argv[3] || 'http://localhost:3140/';
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const PORT = 9334;

// [slug, width, height, pixel ratio]: these multiply out to Apple's required screenshot sizes
const DEVICES = [['iphone', 440, 956, 3], ['ipad', 1032, 1376, 2]];

// The game in the pictures. Columns are listed newest first, as the game shows them (the newest food is on top).
const SORTED = {
  1: ['cupcake', 'lollipop', 'donut', 'ice-cream', 'cotton-candy', 'gummy-bears'],
  2: ['egg-tart', 'lemonade', 'mooncake', 'frozen-yogurt', 'fried-chicken', 'chocolate-dark'],
  3: ['pizza-pepperoni', 'waffles', 'mac-and-cheese', 'muffin', 'orange-juice', 'hot-dog'],
  4: ['sushi', 'taco', 'burger-homemade', 'pizza-homemade', 'dumplings', 'cheese'],
  5: ['strawberries', 'watermelon', 'broccoli', 'avocado', 'banana', 'grapes'],
};
// More for the iPad, whose taller columns would otherwise look empty
const IPAD_MORE = {
  1: ['cake', 'cookies', 'brownie', 'soda'],
  2: ['apple-pie', 'hot-chocolate', 'honey', 'potato-chips'],
  3: ['pancakes', 'chocolate-milk', 'corn-dog', 'banana-bread'],
  4: ['pho', 'bao', 'popcorn', 'fruit-pop'],
  5: ['pineapple', 'kiwi', 'mango', 'salmon'],
};
// The wheel shows its first foods and, wrapping round on the left, its last ones; the ones between stay out of
// sight. So the prettiest go at both ends, and every other food fills the middle: the wheel is always full, and the
// game never adds a random food at the end where it would show.
const WHEEL_START = ['cherries', 'blueberries', 'salmon', 'cake', 'apple', 'pineapple', 'bubble-tea', 'tomato', 'kiwi',
  'raspberries', 'mango', 'dragon-fruit', 'peach', 'shrimp', 'pho'];
const WHEEL_END = ['milkshake', 'carrots', 'bell-pepper', 'orange', 'lychee', 'cookies', 'churros', 'eggs', 'corn', 'edamame', 'bok-choy'];
const ALL_IDS = [...readFileSync(new URL('../js/foods.js', import.meta.url), 'utf8').matchAll(/^  \['([a-z0-9-]+)', /gm)].map(m => m[1]);
// Tricky foods: first guesses from earlier games (food -> guesses)
const HISTORY = { 'bubble-tea': [4], pancakes: [5, 5], avocado: [3], sushi: [2], popcorn: [2] };

function seedScript(slug, slots = 60) {
  const chart = [], first = {};
  // chart is in sorting order (oldest first), so the newest of each column goes last
  [1, 2, 3, 4, 5].forEach(n => [...SORTED[n], ...(slug === 'ipad' ? IPAD_MORE[n] : [])].reverse().forEach(id => { chart.push(id); first[id] = n; }));
  const hist = { ...HISTORY }; chart.forEach(id => { if (!hist[id]) hist[id] = [first[id]]; });
  const free = id => !chart.includes(id);
  const start = WHEEL_START.filter(free), end = WHEEL_END.filter(free);
  // exactly as many as the wheel holds (measured first), so the last ones are the pretty end ones
  const middle = ALL_IDS.filter(id => free(id) && !start.includes(id) && !end.includes(id));
  const fromEnd = Math.min(end.length, Math.max(0, slots - start.length));
  const pile = [...start, ...middle, ...end].slice(0, Math.max(0, slots - fromEnd)).concat(end.slice(end.length - fromEnd));
  const game = { chart, pile, first, at: Date.now() };
  return `try {
    localStorage.setItem('food-scale-game-v1', ${JSON.stringify(JSON.stringify(game))});
    localStorage.setItem('food-scale-first-guesses', ${JSON.stringify(JSON.stringify(hist))});
    localStorage.setItem('food-scale-sound', 'off');
  } catch (e) {}`;
}

const sleep = ms => new Promise(r => setTimeout(r, ms));

async function main() {
  mkdirSync(OUT, { recursive: true });
  const profile = mkdtempSync(join(tmpdir(), 'fs-store-'));
  const chrome = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`,
    '--hide-scrollbars', '--no-first-run', '--no-default-browser-check', '--autoplay-policy=no-user-gesture-required', 'about:blank'], { stdio: 'ignore' });
  let ws;
  try {
    let info;
    for (let i = 0; i < 50 && !info; i++) { try { info = await (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json(); } catch { await sleep(200); } }
    if (!info) throw new Error('Chrome did not start');
    ws = new WebSocket(info.webSocketDebuggerUrl);
    await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
    let id = 0; const waiting = new Map();
    ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id && waiting.has(m.id)) { const { res, rej } = waiting.get(m.id); waiting.delete(m.id); m.error ? rej(new Error(m.error.message)) : res(m.result); } };
    const send = (method, params = {}, sessionId) => new Promise((res, rej) => { const n = ++id; waiting.set(n, { res, rej }); ws.send(JSON.stringify({ id: n, method, params, sessionId })); });

    for (const [slug, w, h, dpr] of DEVICES) {
      let slots = 60;
      // each screen in a fresh private window, so nothing carries over from the last one
      // headless Chrome now and then stalls on a window: give each screen 45 seconds, then try it again
      const shot = async (...a) => {
        for (let tries = 0; ; tries++) {
          let timer; const ok = await Promise.race([shotOnce(...a).then(() => true), new Promise(r => { timer = setTimeout(() => r(false), 45000); })]);
          clearTimeout(timer); if (ok) return;
          if (tries >= 2) throw new Error(`stuck on ${a[0]}`);
          console.error(`retrying ${a[0]}`);
        }
      };
      const shotOnce = async (name, query, act) => {
        const { browserContextId } = await send('Target.createBrowserContext');
        const { targetId } = await send('Target.createTarget', { url: 'about:blank', browserContextId });
        const { sessionId: s } = await send('Target.attachToTarget', { targetId, flatten: true });
        await send('Page.enable', {}, s); await send('Runtime.enable', {}, s); await send('Page.bringToFront', {}, s);
        await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: dpr, mobile: true }, s);
        await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 }, s);
        await send('Page.addScriptToEvaluateOnNewDocument', { source: seedScript(slug, slots) }, s);
        await send('Page.navigate', { url: SITE + query }, s);
        await sleep(2500);
        const run = async (js, wait = 0) => { const r = await send('Runtime.evaluate', { expression: `(async () => { ${js} })()`, awaitPromise: true, returnByValue: true }, s); if (wait) await sleep(wait); return r.result.value; };
        await run(`await document.fonts.ready; document.querySelectorAll('img').forEach(i => i.loading = 'eager');
          await Promise.all([...document.images].map(i => i.complete ? 0 : new Promise(r => { i.onload = i.onerror = r; })));`);
        if (act) await act(run, (m, params) => send(m, params, s));
        if (name) {
          // the newest window to the front first: a window left behind can stall the screenshot
          await send('Page.bringToFront', {}, s); await sleep(200);
          const { data } = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false }, s);
          const file = join(OUT, `${slug}-${name}.png`); writeFileSync(file, Buffer.from(data, 'base64')); console.log(file);
        }
        await send('Target.closeTarget', { targetId }); await send('Target.disposeBrowserContext', { browserContextId });
      };
      // first, how many foods this wheel holds
      await shot(null, '?nointro', async run => { slots = (await run(`return document.querySelectorAll('#pile .food').length;`)); });
      await shot('1-board', '?nointro');
      // a finger mid-drag: cherries (blueberries on iPad, where they sit in the middle of the wheel) lifted off the wheel and held over Super healthy, which lights up; the finger is just inside its left edge so the food hangs over the line
      // a finger mid-drag: cherries (blueberries on iPad, where they sit in the middle of the wheel) lifted off the wheel and held over Super healthy, which lights up; the finger is just inside its left edge so the food hangs over the line
      // (pointer events made in the page: a real touch held down stalls the headless screenshot)
      await shot('2-dragging', '?nointro', run => run(`
        const el = document.querySelector('#pile .food[data-id="${slug === 'ipad' ? 'blueberries' : 'cherries'}"]'), r = el.getBoundingClientRect();
        const q = document.querySelector('.col[data-n="5"]').getBoundingClientRect();
        const x0 = r.x + r.width / 2, y0 = r.y + r.height / 2, x1 = q.x + 16, y1 = q.y + q.height * ${slug === 'ipad' ? .6 : .76};
        const ev = (type, x, y, on) => (on || window).dispatchEvent(new PointerEvent(type, { pointerId: 7, pointerType: 'touch', isPrimary: true, clientX: x, clientY: y, bubbles: true, cancelable: true }));
        ev('pointerdown', x0, y0, el);
        for (let i = 1; i <= 24; i++) { const t = i / 24; ev('pointermove', x0 + (x1 - x0) * t * t, y0 + (y1 - y0) * Math.sqrt(t)); await new Promise(r => setTimeout(r, 16)); }`, 600));
      await shot('3-food-card', '?nointro', run => run(`
        document.querySelector('.board .food[data-id="watermelon"]').dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 0 }));`, 1200));
      await shot('4-tricky-foods', '?nointro', run => run(`
        document.getElementById('settings-btn').click(); document.getElementById('grown-btn').click();`, 1200));
      await shot('5-opening', '?introdebug', run => run(`
        for (let i = 0; i < 100 && !window.__intro; i++) await new Promise(r => setTimeout(r, 50));
        window.__intro.anims.forEach(a => { a.pause(); a.currentTime = 2420; });`, 300));
    }
  } finally {
    try { ws?.close(); } catch {}
    chrome.kill(); await sleep(300);
    try { rmSync(profile, { recursive: true, force: true }); } catch {}
  }
}
main().catch(e => { console.error(e); process.exit(1); });

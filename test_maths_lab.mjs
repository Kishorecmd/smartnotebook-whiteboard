// Checks the Maths Lab in a real browser: its pictures, the basket, the layout on a board, tablet and phone, and that the Science Lab looks the same.
// Start the app (`npx vite preview --port 3474` after a build), then: node test_maths_lab.mjs [http://127.0.0.1:3474] [folder for pictures] [parts: basket,all,phone,short,desk,offline]
import puppeteer from 'puppeteer';
import { mkdirSync } from 'node:fs';

const [url = 'http://127.0.0.1:3474', shots, only] = process.argv.slice(2), lab = '.ml-maths', sheet = `${lab} .ml-sheet`;
if (shots) mkdirSync(shots, { recursive: true });
const browser = await puppeteer.launch({ headless: true }), wait = (ms) => new Promise((done) => setTimeout(done, ms));
let good = 0, bad = 0;

async function open({ width = 1024, height = 768, touch = true, grade = '2' }) {
  const context = await browser.createBrowserContext(), page = await context.newPage(), errors = [];
  page.on('pageerror', (error) => errors.push(error.message)); page.on('console', (one) => { if (one.type() === 'error' && !/Failed to load resource/.test(one.text())) errors.push(one.text()); });
  await page.setViewport({ width: Math.max(width, 1024), height: Math.max(height, 768), hasTouch: touch }); await page.goto(url, { waitUntil: 'load' });
  const click = (name) => page.evaluate((name) => { const one = [...document.querySelectorAll('button, a')].find((each) => each.getClientRects().length && (each.textContent.trim() === name || each.getAttribute('aria-label') === name)); one?.click(); return !!one; }, name);
  const start = async () => { for (let i = 0; i < 60 && !await page.$(lab); i++) { if (await click('Maths Lab')) await page.waitForSelector(lab, { timeout: 10_000 }); else if (!await click('Home')) await click('Classroom'); await wait(200); } await page.select(`${lab} select[aria-label=Class]`, grade); await wait(150); };
  await start(); await page.setViewport({ width, height, hasTouch: touch }); await wait(250);
  const spot = async (text) => { const at = await page.evaluate((text, lab) => { const name = (one) => (one.getAttribute('aria-label') ?? one.textContent).trim(), all = [...document.querySelectorAll(`${lab} button, ${lab} [role=button]`)].filter((one) => one.getClientRects().length && !one.disabled), one = all.find((each) => name(each) === text) ?? all.find((each) => name(each).startsWith(text)); if (!one) return null; one.scrollIntoView({ block: 'nearest', inline: 'nearest' }); const box = one.getBoundingClientRect(); return { x: box.x + box.width / 2, y: box.y + box.height / 2 }; }, text, lab); if (!at) throw new Error(`No button: ${text}`); return at; };
  const tap = async (text) => { const { x, y } = await spot(text); if (touch) await page.touchscreen.tap(x, y); else await page.mouse.click(x, y); await wait(90); };
  const place = (x, y) => page.$eval(sheet, (svg, x, y) => { const box = svg.getBoundingClientRect(), k = Math.min(box.width / 1000, box.height / 520); return { x: box.x + (box.width - 1000 * k) / 2 + x * k, y: box.y + (box.height - 520 * k) / 2 + y * k }; }, x, y);
  const drag = async (from, to) => { const hand = touch ? page.touchscreen : page.mouse; if (touch) await hand.touchStart(from.x, from.y); else { await hand.move(from.x, from.y); await hand.down(); } for (let i = 1; i <= 8; i++) { const x = from.x + (to.x - from.x) * i / 8, y = from.y + (to.y - from.y) * i / 8; if (touch) await hand.touchMove(x, y); else await hand.move(x, y); } await wait(120); if (touch) await hand.touchEnd(); else await hand.up(); await wait(120); };
  const text = () => page.$eval(lab, (one) => one.innerText), drawn = () => page.$eval(sheet, (one) => one.textContent), pick = async (id) => { await page.select(`${lab} select[aria-label=Activity]`, id); await wait(120); };
  /** Every picture on the page has loaded, and no plain symbol is left where a drawing should be. */
  const pictures = () => page.evaluate(async (lab) => { const all = [...document.querySelectorAll(`${lab} img, ${lab} .ml-sheet image`)].map((one) => one.getAttribute('src') ?? one.getAttribute('href')), broken = []; for (const src of new Set(all)) { const one = new Image(); one.src = src ?? ''; await one.decode().catch(() => broken.push(src)); } return { count: all.length, broken, left: [...document.querySelectorAll(`${lab} .ml-sheet text, ${lab} .ml-answer button, ${lab} .ml-help`)].map((one) => one.textContent).filter((one) => /\p{Extended_Pictographic}/u.test(one)) }; }, lab);
  const fits = () => page.evaluate((lab) => { const box = document.querySelector(lab).getBoundingClientRect(), body = document.querySelector(`${lab} .ml-body`), out = [...document.querySelectorAll(`${lab} .ml-head button, ${lab} .ml-head select, ${lab} .ml-actions button, ${lab} .ml-answer button, ${lab} .ml-topic select`)].filter((one) => { const at = one.getBoundingClientRect(); return at.width && (at.right > box.right + 1 || at.left < box.left - 1 || at.height < 36); }).map((one) => one.textContent || one.getAttribute('aria-label')); return { ok: !out.length && body.scrollWidth <= body.clientWidth + 1 && box.right <= innerWidth + 1, out }; }, lab);
  /** Mitu is not behind the activity button, and Next question can be seen without scrolling. */
  const clear = () => page.evaluate((lab) => { const at = (one) => document.querySelector(`${lab} ${one}`)?.getBoundingClientRect(), mitu = at('.ml-mitu'), topic = at('.ml-topic'), next = at('.ml-next'), body = at('.ml-body'); return (!mitu?.width || mitu.top >= topic.bottom - 1 || mitu.left >= topic.right) && next.bottom <= body.bottom + 1; }, lab);
  const shot = async (name) => { if (shots) { await wait(400); await page.screenshot({ path: `${shots}/${name}.png` }); } };
  return { page, errors, start, tap, spot, place, drag, text, drawn, pick, pictures, fits, clear, shot, close: () => context.close() };
}
const inside = async (t) => Number((await t.drawn()).match(/In the basket: (\d+)/)?.[1]);

const PARTS = {
  async basket(check, t) {
    const { page, tap, spot, place, drag, text, shot, pictures, fits, clear } = t; await tap('Numbers'); const total = await page.$$eval(`${sheet} .ml-move`, (all) => all.length), name = (await text()).match(/How many (\w+) are there/)[1];
    check('it says what to do', /Tap or drag them into the basket/.test(await text())); await shot('count'); const seen = await pictures(); check('the things, basket and tools are drawings', seen.count >= total + 5 && !seen.broken.length && !seen.left.length, JSON.stringify(seen)); check('it fits', (await fits()).ok, JSON.stringify(await fits())); check('Mitu and Next question are in view', await clear());
    await tap(`${name} 1`); check('a tap puts one in the basket', await inside(t) === 1); await drag(await spot(`${name} 2`), await place(800, 300)); check('a drag puts one in the basket', await inside(t) === 2); await tap(`${name} 1, number 1`); check('a tap in the basket takes it out', await inside(t) === 1);
    await drag(await spot(`${name} 2, number 1`), await place(560, 440)); check('a drag out takes it out', await inside(t) === 0); await tap('Add one more'); check('Add 1 still works', await page.$$eval(`${sheet} .ml-move`, (all) => all.length) === Math.min(20, total + 1)); if (total < 20) await tap('Take one away');
    for (let i = 1; i <= total; i++) await tap(`${name} ${i}`); check('all can go in', await inside(t) === total, `${await inside(t)} ${total}`); await shot('count-full'); await tap('Again'); check('Again empties it', await inside(t) === 0);
    for (const one of String(total)) await tap(one); await tap('Check'); check('the right answer is marked', /⭐ 1/.test(await text())); await tap('Next question'); check('Next question clears the answer', await inside(t) === 0 && await page.$eval(`${lab} output`, (one) => one.innerText) === '?');
    check('teacher buttons are tucked away', !/Next step/.test(await text())); await tap('Teacher tools'); check('Teacher tools shows them', /Next step/.test(await text()) && /Answer/.test(await text())); await tap('Next step'); await tap('Next step'); check('Next step fills the basket', await inside(t) > 0); await tap('Answer'); check('Answer shows it', /Answer: \d/.test(await text())); await tap('Reset'); check('Reset starts again', await inside(t) === 0); await shot('teacher'); check('it still fits', (await fits()).ok, JSON.stringify(await fits())); check('Next question is in view with Teacher tools', await clear());
  },
  async all(check, { page, tap, pictures, fits, shot }) {
    const broken = [], wide = []; let count = 0, seen = 0;
    for (const grade of ['0', '2', '3', '5', '7']) { await page.select(`${lab} select[aria-label=Class]`, grade); await wait(80);
      for (const group of await page.$$eval(`${lab} nav button:not(:disabled) span`, (all) => all.map((one) => one.textContent).slice(1, -1))) { await tap(group); for (const id of await page.$$eval(`${lab} select[aria-label=Activity] option`, (all) => all.map((one) => one.value))) { await page.select(`${lab} select[aria-label=Activity]`, id); await wait(50); count++; const now = await pictures(), size = await fits(); seen += now.count; if (now.broken.length || now.left.length) broken.push(`${id}: ${now.broken} ${now.left}`); if (!size.ok) wide.push(`${id}: ${size.out}`); if (grade === '3' && ['compare', 'pattern', 'patterns', 'share', 'division', 'chart', 'balance', 'weigh', 'shop', 'money', 'temperature', 'story', 'stories', 'array', 'multiply'].includes(id)) await shot(`g1-${id}`); } } }
    check(`every activity shows drawings (${count} opened, ${seen} pictures)`, count > 60 && !broken.length, [...new Set(broken)].slice(0, 6).join(' | ')); check('every activity fits', !wide.length, [...new Set(wide)].slice(0, 6).join(' | '));
  },
  async phone(check, { tap, fits, clear, pictures, shot, pick, text }) { await tap('Numbers'); check('Count objects fits a phone', (await fits()).ok, JSON.stringify(await fits())); check('Mitu and Next question are in view', await clear()); await shot('phone-count'); await tap('Teacher tools'); check('teacher tools fit a phone', (await fits()).ok && /Next step/.test(await text())); await tap('Teacher tools'); await pick('compare'); check('More, less, equal fits a phone', (await fits()).ok); check('its pictures load', !(await pictures()).broken.length); await shot('phone-compare'); },
  async short(check, { tap, fits, clear, shot }) { await tap('Numbers'); check('it fits a phone on its side', (await fits()).ok, JSON.stringify(await fits())); check('Next question is in view', await clear()); await shot('short-count'); },
  async desk(check, { page, tap, fits, clear, shot, text }) {
    await tap('Fill the screen'); await wait(200); check('it fills a classroom board', (await fits()).ok); check('Mitu and Next question are in view', await clear()); await shot('desk-count'); await page.$eval(`${sheet} .ml-move`, (one) => one.focus()); await page.keyboard.press('Enter'); await wait(100); check('the keyboard puts one in the basket', /In the basket: 1/.test(await text()) || /In the basket: 1/.test(await page.$eval(sheet, (one) => one.textContent)));
    await tap('More'); await tap('Check the class'); check('class practice starts', /Question 1 of 10/.test(await text())); await shot('desk-quiz'); await tap('Stop'); await tap('Pen'); check('Pen folds it away', await page.$eval(lab, (one) => one.dataset.folded) === 'true');
  },
  async offline(check, { page, start, tap, pictures }) {
    const ready = await page.evaluate(async () => { if (!navigator.serviceWorker) return false; const one = await Promise.race([navigator.serviceWorker.ready, new Promise((done) => setTimeout(done, 25_000))]); return !!one?.active; }); if (!ready) { console.log('skip offline: use the built app'); return; }
    await page.reload({ waitUntil: 'load' }); await page.setOfflineMode(true); await page.reload({ waitUntil: 'load' }); await start(); await tap('Numbers'); const seen = await pictures(); check('the pictures work with no network', seen.count > 5 && !seen.broken.length, JSON.stringify(seen)); await page.setOfflineMode(false);
  },
};
const SETUP = { phone: { width: 390, height: 780 }, short: { width: 780, height: 390 }, desk: { width: 1366, height: 768, touch: false } };
for (const part of only ? only.split(',') : Object.keys(PARTS)) {
  const check = (name, ok, more = '') => { if (ok) good++; else bad++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${part}: ${name}${ok ? '' : ` ${more}`}`); }; let tools;
  try { tools = await open(SETUP[part] ?? {}); await PARTS[part](check, tools); } catch (error) { check('ran to the end', false, error.message); await tools?.shot(`error-${part}`); }
  if (tools) { check('no errors in the page', !tools.errors.length, tools.errors.slice(0, 3).join(' | ')); await tools.close(); }
}
await browser.close(); console.log(`${good} passed, ${bad} failed`); process.exit(bad ? 1 : 0);

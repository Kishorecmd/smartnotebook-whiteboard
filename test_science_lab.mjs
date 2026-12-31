// Checks Science Lab in a real browser, by touch at tablet size: topics keep their work, hidden models wait,
// and experiments save, open, delete and make a report.
// Start the app (`npx vite --port 3472`, or `npx vite preview --port 3472` after a build), then: node test_science_lab.mjs [http://127.0.0.1:3472] [folder for pictures]
import puppeteer from 'puppeteer';
import { mkdirSync } from 'node:fs';

const [url = 'http://127.0.0.1:3472', shots] = process.argv.slice(2);
if (shots) mkdirSync(shots, { recursive: true });
const browser = await puppeteer.launch({ headless: true }), page = await browser.newPage(), errors = [], outside = [];
let bad = 0;
const check = (name, ok, more = '') => { if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ` ${more}`}`); };
const wait = (ms) => new Promise((done) => setTimeout(done, ms));
page.on('pageerror', (error) => errors.push(error.message));
page.on('console', (one) => { if (one.type() === 'error' && !/Failed to load resource/.test(one.text())) errors.push(one.text()); });
page.on('request', (one) => { if (one.method() !== 'GET' && !one.url().startsWith('blob:')) outside.push(`${one.method()} ${one.url()}`); });
await page.setViewport({ width: 1024, height: 768, hasTouch: true, isMobile: false });
await page.evaluateOnNewDocument(() => { const make = URL.createObjectURL.bind(URL); URL.createObjectURL = (blob) => { if (blob.type === 'text/html') blob.text().then((text) => { window.reportText = text; }); return make(blob); }; });
await page.goto(url, { waitUntil: 'load' });

const lab = '.sl-lab';
/** Opens the lab the way a teacher does: Home, then Science Lab. */
const openLab = async () => {
  const click = (name) => page.evaluate((name) => { const one = [...document.querySelectorAll('button, a')].find((each) => each.getClientRects().length && (each.textContent.trim() === name || each.getAttribute('aria-label') === name)); one?.click(); return !!one; }, name);
  for (let i = 0; i < 40 && !await page.$(lab); i++) { if (!await click('Science Lab') && !await click('Home')) await click('Classroom'); await wait(300); }
  await page.waitForSelector(`${lab} .ml-body`, { timeout: 5000 }); await wait(400);
};
/** Taps a button by its words, its label, or both. */
const tap = async (text, inside = lab) => {
  const spot = await page.evaluate((text, inside) => {
    const name = (one) => (one.getAttribute('aria-label') ?? one.textContent).trim(), seen = (one) => one.getClientRects().length > 0 && !one.disabled;
    const all = [...document.querySelectorAll(`${inside} button, ${inside} [role=button]`)].filter(seen), one = all.find((each) => name(each) === text) ?? all.find((each) => name(each).startsWith(text));
    if (!one) return null;
    one.scrollIntoView({ block: 'nearest', inline: 'nearest' }); const box = one.getBoundingClientRect(); return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  }, text, inside);
  if (!spot) throw new Error(`No button: ${text}`);
  await page.touchscreen.tap(spot.x, spot.y); await wait(90);
};
const label = () => page.$eval(`${lab} .ml-sheet`, (one) => one.getAttribute('aria-label')), text = () => page.$eval(lab, (one) => one.innerText), nav = `${lab} nav`;
const day = async () => Number((await label()).match(/Day (\d+)/)?.[1]);
const shot = async (name) => { if (shots) await page.screenshot({ path: `${shots}/${name}.png` }); };
const fits = async (where) => { const out = await page.evaluate((lab) => { const box = document.querySelector(lab).getBoundingClientRect(); return { wide: box.right <= innerWidth + 1 && box.left >= -1 && [...document.querySelectorAll(`${lab} .ml-head button, ${lab} .ml-actions button`)].every((one) => !one.getClientRects().length || one.getBoundingClientRect().right <= box.right + 1), small: [...document.querySelectorAll(`${lab} button`)].filter((one) => one.getClientRects().length && Math.min(one.getBoundingClientRect().height, one.getBoundingClientRect().width) < 38).map((one) => one.getAttribute('aria-label') ?? one.textContent) }; }, lab); check(`${where}: fits, and every button is big enough to touch`, out.wide && !out.small.length, JSON.stringify(out)); };

try {
  await openLab();
  await page.select(`${lab} select`, '5'); await wait(200);
  for (let i = 0; i < 7; i++) await tap('Next day');
  const seven = await label();
  check('Day 7 shows height with leaves, stem and health', /Plant A is 5\.8 cm\. Leaves: green\. Stem: strong\. Health: healthy\. Plant B is 8\.2 cm\. Leaves: pale yellow\. Stem: thin, weak\. Health: weak/.test(seven), seven);
  check('the lab explains the taller plant', (await text()).includes('Height alone does not show health.'));
  await shot('1-day-7'); await fits('plants');
  await tap('Record'); await tap('Plant B: Shade'); await tap('Next step');
  const before = await label();

  await tap('Experiment', nav); check('Experiment opens', (await text()).includes('Think like a scientist'));
  await tap('Light for plants'); await tap('Predict'); await tap('Vote for Sunny window'); await tap('Record', `${lab} .ml-sheet`);
  for (const [i, name] of ['Sunny window', 'Dark cupboard'].entries()) { for (const trial of [1, 2, 3]) for (let n = 0; n < 3 + i; n++) await tap(`${name}, trial ${trial}: more`); for (const what of ['leaf colour', 'stem', 'health']) for (let n = 0; n < 1 + i * 2; n++) await tap(`${name}, ${what}`); }
  await shot('2-record'); await tap('Conclude'); const conclusion = await text();
  check('the conclusion is decided by health', conclusion.includes('Our prediction matched') && conclusion.includes('Taller: Dark cupboard') && conclusion.includes('Height alone does not show health.'), conclusion.slice(0, 900)); await shot('3-conclude');
  await tap('Question', `${lab} .ml-sheet`); await tap('Toy car ramp'); await tap('Light for plants'); await tap('Conclude'); check('looking at another test keeps the votes and results', (await text()).includes('Our prediction matched'));

  await tap('Plants', nav); check('Plants → Experiment → Plants keeps the days and settings', await label() === before, `${await label()} / ${before}`);
  check('the switch did not replay old steps', (await page.$eval(`${lab} [aria-label="Plant B: Shade"]`, (one) => one.getAttribute('aria-pressed'))) === 'true');
  await tap('Results'); check('the reading is still in Results with what was seen', (await text()).includes('pale yellow')); await shot('4-results'); await fits('results'); await tap('Back to the model');
  await tap('Experiment', nav); check('Experiment keeps its stage and results', (await text()).includes('Our prediction matched'));

  await tap('Plants', nav); await tap('Reset'); check('Reset starts again', await day() === 0);
  await tap('Play'); await wait(2300); const running = await day(); await tap('Experiment', nav); await wait(2500); await tap('Plants', nav);
  const returned = await day(); check('a hidden model does not run on', running > 0 && returned - running <= 1, `${running} → ${returned}`); await wait(1500); check('it waits for Play when the class comes back', await day() === returned);
  await tap('Play'); await tap('More', nav); await wait(2200); await tap('More', nav); const more = await day(); check('More also stops the clock and keeps the plant', more >= returned && more - returned <= 2, `${returned} → ${more}`); await tap('Pause');
  await tap('How leaves make food'); await tap('Experiment', nav); await tap('Plants', nav); check('the topic comes back too', (await text()).includes('How leaves make food') && (await label()) === 'A leaf making food'); await tap('Grow a plant');

  await tap('Forces', nav); await tap('Ramp and friction'); await tap('Let go'); await wait(500); await tap('Fold away'); const where = () => page.evaluate(() => [...document.querySelectorAll('.sl-lab .ml-sheet g[transform*="rotate"]')][0]?.getAttribute('transform'));
  await wait(150); const held = await where(); await wait(1500); check('a rolling car waits while the lab is folded', held === await where(), `${held} / ${await where()}`); await tap('Open Science Lab'); await wait(3200); check('and finishes afterwards', /rolled/.test(await label()), await label());

  await tap('Plants', nav); await tap('Grow a plant'); for (let i = 0; i < 3; i++) await tap('Next day'); const saved = await label();
  await tap('Results'); await page.type(`${lab} input`, 'We saw that <B> was pale'); await tap('Add'); await tap('Save experiment', `${lab} .sl-results`); check('Save says so', (await text()).includes('Saved on this device'));
  await tap('Report'); await wait(400); const report = await page.evaluate(() => window.reportText ?? ''); check('the report has settings, readings and observations', report.includes('Plant B') && report.includes('pale yellow') && report.includes('&#60;B&#62; was pale') && report.includes('color-scheme:light'), report.slice(0, 300));
  if (shots) { const paper = await browser.newPage(); await paper.setContent(report); await paper.screenshot({ path: `${shots}/7-report.png`, fullPage: true }); await paper.close(); await page.bringToFront(); }
  await tap('Back to the model'); await tap('Next day'); await tap('More', nav); await shot('5-saved'); await fits('saved list');
  await tap('Open Grow a plant'); check('opening over unsaved work asks first', (await text()).includes('Replace the unsaved work')); await tap('Go back'); await tap('More', nav); check('Go back keeps the work', await label() !== saved); await tap('More', nav);
  await tap('Open Grow a plant'); await tap('Yes, open'); check('Open brings back the same day', await label() === saved, await label());

  await page.reload({ waitUntil: 'load' }); await openLab(); await tap('More', nav); await tap('Open Grow a plant'); check('it is still there after the page is loaded again', await label() === saved, await label()); check('with its reading and observation', await (async () => { await tap('Results'); const all = await text(); return all.includes('Day 7') && all.includes('<B> was pale'); })()); await tap('Back to the model');
  await page.evaluate(() => { Storage.prototype.setItem = () => { throw new DOMException('full', 'QuotaExceededError'); }; }); await tap('Next day'); const work = await label(); await tap('Save changes to this experiment'); check('a full device is explained and nothing is lost', (await text()).includes('no room left') && await label() === work); check('the message can be seen without scrolling', await page.evaluate(() => { const one = document.querySelector('.sl-message'), box = one.getBoundingClientRect(); return one.contains(document.elementFromPoint(box.x + 30, box.y + box.height / 2)); })); await shot('6-full');
  await tap('More', nav); await tap('Delete Grow a plant'); check('Delete asks first', (await text()).includes('Delete it from this device?')); await tap('Yes, delete'); check('Delete removes it', (await text()).includes('Nothing is saved yet'));
  await tap('More', nav); await tap('Close Science Lab'); await openLab(); check('Close clears the lab', await day() === 0);
  await page.setViewport({ width: 390, height: 780, hasTouch: true, isMobile: false }); await wait(400); await shot('8-phone'); await fits('phone');
} catch (error) { check('the check ran to its end', false, error.message); await shot('stopped'); }
check('no errors on the page', !errors.length, errors.slice(0, 4).join(' | '));
check('nothing was sent out', !outside.length, outside.join(' | '));
await browser.close();
console.log(bad ? `${bad} failed` : 'All passed'); process.exit(bad ? 1 : 0);

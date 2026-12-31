// Checks the solar system, magnets, circuits, light and the challenges in a real browser: touch, pinch, mouse, wheel, keyboard,
// a phone, less motion and no network. Start the app (`npx vite preview --port 3472` after a build), then:
// node test_science_phase3.mjs [http://127.0.0.1:3472] [folder for pictures] [parts, such as space,magnet,circuit,light,desk,phone,calm,offline]
import puppeteer from 'puppeteer';
import { mkdirSync } from 'node:fs';

const [url = 'http://127.0.0.1:3472', shots, only] = process.argv.slice(2), lab = '.sl-lab', nav = `${lab} nav`, sheet = `${lab} .ml-sheet`;
if (shots) mkdirSync(shots, { recursive: true });
const browser = await puppeteer.launch({ headless: true });
let bad = 0, good = 0;
const wait = (ms) => new Promise((done) => setTimeout(done, ms));

async function open({ width = 1024, height = 768, touch = true, grade = '7', calm = false }) {
  const context = await browser.createBrowserContext(), page = await context.newPage(), errors = [];
  page.on('pageerror', (error) => errors.push(error.message)); page.on('console', (one) => { if (one.type() === 'error' && !/Failed to load resource/.test(one.text())) errors.push(one.text()); });
  await page.setViewport({ width: Math.max(width, 1024), height: Math.max(height, 768), hasTouch: touch });
  if (calm) await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
  await page.evaluateOnNewDocument(() => { const make = URL.createObjectURL.bind(URL); URL.createObjectURL = (blob) => { if (blob.type === 'text/html') blob.text().then((text) => { window.reportText = text; }); return make(blob); }; });
  await page.goto(url, { waitUntil: 'load' });
  const click = (name) => page.evaluate((name) => { const one = [...document.querySelectorAll('button, a')].find((each) => each.getClientRects().length && (each.textContent.trim() === name || each.getAttribute('aria-label') === name)); one?.click(); return !!one; }, name);
  const start = async () => { for (let i = 0; i < 60 && !await page.$(lab); i++) { if (await click('Science Lab')) await page.waitForSelector(lab, { timeout: 10_000 }); else if (!await click('Home')) await click('Classroom'); await wait(200); } await page.waitForSelector(`${lab} .ml-body`, { timeout: 5000 }); await page.select(`${lab} select`, grade); await wait(200); };
  await start(); await page.setViewport({ width, height, hasTouch: touch }); await wait(250);
  const spot = async (text, inside = lab) => {
    const found = await page.evaluate((text, inside) => {
      const name = (one) => (one.getAttribute('aria-label') ?? one.textContent).trim(), all = [...document.querySelectorAll(`${inside} button, ${inside} [role=button]`)].filter((one) => one.getClientRects().length && !one.disabled), one = all.find((each) => name(each) === text) ?? all.find((each) => name(each).startsWith(text));
      if (!one) return null;
      one.scrollIntoView({ block: 'nearest', inline: 'nearest' }); const box = one.getBoundingClientRect(); return { x: box.x + box.width / 2, y: box.y + box.height / 2, width: box.width, height: box.height };
    }, text, inside);
    if (!found) throw new Error(`No button: ${text}`);
    return found;
  };
  const press = async ({ x, y }) => { if (touch) await page.touchscreen.tap(x, y); else await page.mouse.click(x, y); await wait(90); };
  const tap = async (text, inside) => press(await spot(text, inside));
  /** A place on the drawing, which is 1000 wide and 520 tall. */
  const place = (x, y) => page.$eval(sheet, (svg, x, y) => { svg.scrollIntoView({ block: 'nearest' }); const box = svg.getBoundingClientRect(), k = Math.min(box.width / 1000, box.height / 520); return { x: box.x + (box.width - 1000 * k) / 2 + x * k, y: box.y + (box.height - 520 * k) / 2 + y * k }; }, x, y);
  const drag = async (from, to, steps = 8) => {
    const hand = touch ? page.touchscreen : page.mouse;
    if (touch) await hand.touchStart(from.x, from.y); else { await hand.move(from.x, from.y); await hand.down(); }
    for (let i = 1; i <= steps; i++) { const x = from.x + (to.x - from.x) * i / steps, y = from.y + (to.y - from.y) * i / steps; if (touch) await hand.touchMove(x, y); else await hand.move(x, y); }
    await wait(120); // A child stops before letting go. Chrome takes a tap straight after a flick as "stop", not as a tap.
    if (touch) await hand.touchEnd(); else await hand.up();
    await wait(120);
  };
  const label = () => page.$eval(sheet, (one) => one.getAttribute('aria-label')), text = () => page.$eval(lab, (one) => one.innerText), drawn = () => page.$eval(sheet, (one) => one.textContent), html = () => page.$eval(sheet, (one) => one.innerHTML);
  const shot = async (name) => { if (shots) { await wait(350); await page.screenshot({ path: `${shots}/${name}.png` }); } };
  return { page, errors, start, spot, tap, place, drag, label, text, drawn, html, shot, close: () => context.close() };
}

const PARTS = {
  async space(check, { page, tap, spot, place, drag, label, drawn, html, shot }) {
    await tap('Space', nav); await tap('Solar system');
    const paths = () => page.$$eval(`${sheet} path[stroke="#7488b8"]`, (all) => all.map((one) => one.getAttribute('d')).join()), wide = (d) => { const xs = d.split(',')[0] && [...d.matchAll(/[ML]([\d.-]+) /g)].map((one) => Number(one[1])); return Math.max(...xs) - Math.min(...xs); }, first = await paths(), one = await place(180, 380), saturn = await spot('Saturn', sheet);
    check('the paths say they are not to scale', /not to scale/i.test(await drawn()) && /Not to scale/.test(await label()));
    await drag(one, await place(180, 230)); const tipped = await paths(), moved = await spot('Saturn', sheet); check('a finger tips the paths in 3D', tipped !== first);
    await drag(await place(120, 100), await place(420, 100)); const round = await spot('Saturn', sheet); check('a finger turns the planets round the Sun', Math.hypot(round.x - moved.x, round.y - moved.y) > 15 && saturn.x !== round.x); check('dragging does not choose a planet', !/^Saturn|^Earth|^Mars/.test(await label())); await shot('solar-turned');
    const cdp = await page.createCDPSession(), mid = await place(350, 240), pinch = async (gap, type) => { await cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: mid.x - gap, y: mid.y, id: 1 }, { x: mid.x + gap, y: mid.y, id: 2 }] }); await wait(25); }, before = wide(await paths());
    await pinch(40, 'touchStart'); for (const gap of [50, 62, 76, 90]) await pinch(gap, 'touchMove'); await pinch(0, 'touchEnd'); await wait(100); const after = wide(await paths()); check('two fingers zoom in', after > before * 1.4, `${before} ${after}`);
    await tap('Reset view'); check('Reset view puts it back', await paths() === first); await tap('Zoom in'); check('the + button zooms in', wide(await paths()) > wide(first) * 1.15); await tap('Reset view');
    await tap('Earth', sheet); check('a tap still chooses a planet', (await label()).startsWith('Earth.')); await tap('Zoom to planet'); const face = await html(); await drag(await place(250, 240), await place(420, 200)); check('a finger turns the close-up planet', await html() !== face); check('the close-up says its size is not to scale', /size is not to scale/.test(await drawn())); await shot('solar-close-up');
    for (let i = 0; i < 3; i++) await tap('Next planet'); check('the next planets follow in order', (await label()).startsWith('Saturn, close up')); await shot('solar-saturn');
    await tap('Compare sizes'); const sizes = await page.$$eval(`${sheet} [aria-label$="Earths wide"]`, (all) => all.map((one) => Number([...one.querySelectorAll('circle')].find((each) => each.getAttribute('fill').startsWith('#')).getAttribute('r')))); check('all eight planets are to scale', sizes.length === 8 && Math.abs(sizes[4] / sizes[2] - 11.21) < 0.02 && Math.abs(sizes[0] / sizes[2] - 0.3825) < 0.01, sizes.join()); check('and it says so', /True scale/.test(await drawn())); await shot('solar-sizes');
    await tap('Two planets'); check('two planets are compared', /Saturn is 9\.4 times as wide as Earth/.test(await label()), await label()); await tap('First planet: before'); check('another planet can be chosen', /Jupiter is 11\.2 times as wide as Earth/.test(await label())); await shot('solar-two');
    await tap('Paths'); const still = await paths(); await drag(await place(120, 100), await place(300, 200)); await tap('Moon phases'); await tap('Solar system'); check('the turned view is kept when we come back', await paths() !== still);
  },
  async magnet(check, { page, tap, spot, place, drag, label, drawn, shot }) {
    await tap('Forces', nav); await tap('Magnets'); check('it says what to drag and where', /Drag the magnet to the dotted box/.test(await drawn()) && /Move it here/.test(await drawn()) && /Next: Iron nail/.test(await label())); await shot('magnet-start');
    const magnet = await spot('Magnet.', sheet); await drag(magnet, await place(156, 272)); await wait(600); check('a finger brings the magnet to the nail, which is attracted', /Attracted/.test(await drawn()) && /Next: Wood/.test(await label()), await label()); await shot('magnet-nail');
    for (let i = 0; i < 5; i++) await tap('Magnet.', sheet); await wait(500); const all = await drawn(); check('two of six things are attracted', /All six/.test(await label()) && (all.match(/Attracted/g) ?? []).length === 2 && (all.match(/Not attracted/g) ?? []).length === 4, all.slice(0, 300));
    await tap('Two magnets'); const far = await label(); await drag(await spot('Left magnet', sheet), await place(446, 230)); check('different poles attract', /Too far/.test(far) && /Attraction/.test(await label()), await label()); await shot('magnet-attract'); await tap('Turn right magnet round'); await tap('Left magnet', sheet); check('the same poles repel', /Repulsion/.test(await label())); await wait(500); await shot('magnet-repel');
    const arrow = () => page.$eval(`${sheet} path[fill="#1d4f8f"]`, (one) => one.getAttribute('transform')), moving = async () => { const one = await arrow(); await wait(300); return one !== await arrow(); };
    await tap('Magnetic field'); check('the field lines move', await moving()); await tap('Pause the arrows'); check('Pause stops them', !await moving()); await shot('magnet-field'); await tap('Play the arrows'); check('Play starts them again', await moving()); await tap('Pause the arrows');
    await drag(await spot('Compass', sheet), await place(330, 250)); const needle = await page.$eval(`${sheet} [aria-label^="Compass"] g g`, (one) => Number(one.getAttribute('transform').match(/rotate\(([\d.-]+)/)[1])); check('the compass points away from the north pole', Math.abs(Math.abs(needle) - 180) < 12, String(needle));
  },
  async circuit(check, { page, tap, spot, place, drag, label, text, shot }) {
    await tap('Energy', nav); await tap('Build a circuit');
    const box = [[330, 70], [610, 70], [330, 316], [610, 316]], branch = [[330, 70], [330, 316], [560, 193], [760, 193]], tray = (id) => place(74 + id * 106, 441), put = async (id, to) => drag(await tray(id), await place(...to)), judge = async () => { await tap('Check it'); return page.$eval(`${lab} .ml-help p`, (one) => [one.dataset.mark, one.innerText]); };
    await put(4, box[2]); const mine = await label(); check('the class’s own circuit works', /It works/.test(mine), mine);
    await tap('Challenge'); let got = await judge(); check('an unfinished circuit gets a helpful reason', got[0] === 'wrong' && /still a gap/.test(got[1]), got.join()); await tap('Hint'); check('there is a hint', /Hint: Drag a wire/.test(await text())); await shot('circuit-1');
    await put(8, box[2]); got = await judge(); check('closing the path is right, with the reason', got[0] === 'right' && /path is complete/.test(got[1]), got.join()); await shot('circuit-1-right');
    await tap('Next challenge'); await put(0, box[3]); got = await judge(); check('the missing battery is found', got[0] === 'right', got.join()); await tap('Next challenge');
    await tap('Shine brightly'); check('a wrong answer can be tried again', await page.$eval(`${lab} .ml-help p`, (one) => one.dataset.mark) === 'wrong'); await tap('Try again'); await tap('Stay off'); check('the right answer explains why', /With a gap, no electricity/.test(await text())); await tap('Next challenge');
    await tap('Switch', sheet); got = await judge(); check('the switch turns the bulb off', got[0] === 'right', got.join()); await tap('Next challenge');
    await put(0, box[0]); await put(4, box[1]); await put(5, box[2]); await put(7, box[3]); got = await judge(); check('an open switch is noticed', /switch is open/.test(got[1]), got.join()); await tap('Switch', sheet); got = await judge(); check('the switch runs the motor', got[0] === 'right', got.join()); await tap('Next challenge');
    await put(0, box[0]); await put(2, box[1]); await put(3, box[2]); await put(7, box[3]); got = await judge(); check('two bulbs light in series', got[0] === 'right', got.join()); await shot('circuit-series'); await tap('Challenge 9'); await tap('Parallel', sheet);
    await put(0, branch[0]); await put(7, branch[1]); await put(2, branch[2]); got = await judge(); check('one empty branch is not enough', got[0] === 'wrong', got.join()); await put(3, branch[3]); got = await judge(); check('two bulbs light in parallel', got[0] === 'right', got.join()); await shot('circuit-parallel'); await tap('Next challenge');
    await drag(await place(...branch[3]), await tray(3)); got = await judge(); check('the other bulb still shines', got[0] === 'right', got.join()); await tap('Next challenge'); await put(4, branch[1]); got = await judge(); check('one switch controls both', got[0] === 'right', got.join());
    check('progress is counted', /9 of 12 done/.test(await text()), (await text()).match(/\d+ of \d+ done/)?.[0]); await tap('Close the challenge'); check('the class’s own circuit is still there', await label() === mine, await label());
    await tap('Conductors'); await tap('Build a circuit'); await tap('Challenge'); check('progress is kept after leaving', /9 of 12 done/.test(await text())); await tap('Reset'); await tap('Challenge'); await tap('Next step'); check('Next step leaves the challenge', !/of 12 done/.test(await text()) && /pushes electricity/.test(await text()));
    await page.select(`${lab} select`, '4'); await wait(200); await tap('Build a circuit'); await tap('Challenge'); check('Grade 2 gets only the first two levels', /of 5 done/.test(await text()), (await text()).match(/\d+ of \d+ done/)?.[0]);
  },
  async light(check, { page, tap, spot, place, drag, label, text, drawn, shot }) {
    await tap('Energy', nav); await tap('Light and shadow'); check('cardboard has a dark shadow with a height', /Cardboard is opaque.*dark and 31 cm tall/.test(await label()), await label()); await shot('light-card'); await tap('Record');
    await tap('Object: Tracing paper'); check('tracing paper has a faint shadow', /translucent.*faint and 31 cm tall/.test(await label())); await shot('light-tracing'); await tap('Record');
    await tap('Object: Clear glass'); check('the last record does not stay beside another material', !/Written down/.test(await text())); check('clear glass has no measurable shadow', /transparent.*no measurable shadow/.test(await label()) && !/\d+ cm/.test(await drawn()) && /N\/A/.test(await drawn()), await drawn()); await shot('light-glass'); await drag(await place(480, 230), await place(300, 230)); check('and none when it is moved near the torch', !/\d+ cm/.test(await drawn())); await tap('Record'); check('Record says N/A', /Shadow height N\/A/.test(await text()), (await text()).match(/Written down.*/)?.[0]);
    await tap('Results'); const table = await page.$$eval(`${lab} td`, (all) => all.map((one) => one.innerText)); check('the table has two heights and one N/A', table.filter((one) => one.startsWith('31')).length === 2 && table.some((one) => one.startsWith('N/A')), table.join('|')); check('the graph has two bars and N/A', await page.$eval(`${lab} figure svg`, (one) => one.querySelectorAll('rect').length === 2 && one.textContent.includes('N/A'))); await shot('light-results');
    await tap('Report'); await wait(400); const report = await page.evaluate(() => window.reportText); check('the report has N/A and no height for glass', /N\/A/.test(report) && !/null|undefined/.test(report) && /No measurable shadow/i.test(report)); await tap('Close this message'); await tap('Save experiment', `${lab} .sl-results`); await tap('Close this message'); await tap('Back to the model');
    await tap('Object: All three'); check('all three are compared', /Cardboard: dark shadow, \d+ cm tall\. Tracing paper: faint shadow, \d+ cm tall\. Clear glass: no measurable shadow/.test(await label()), await label()); await shot('light-three');
    await tap('More', nav); await tap('Open Light and shadow'); await tap('Yes, open'); await wait(300); check('the saved glass opens again as glass', /Clear glass.*no measurable shadow/.test(await label()), await label());
    await tap('Challenge'); await tap('Check it'); check('a wrong material gets a reason', /Which one blocks all the light/.test(await text())); await tap('Object: Cardboard'); await tap('Check it'); check('cardboard is right', /Cardboard is opaque/.test(await text())); await shot('light-challenge');
    await tap('Mirror and reflection'); await tap('Challenge'); await tap('Check it'); check('the mirror has challenges', /leaves at 40°/.test(await text())); await tap('Conductors'); await tap('Challenge'); check('conductors have challenges', /of 3 done/.test(await text()));
  },
  async desk(check, { page, tap, spot, place, drag, label, html, text, shot }) {
    await tap('Space', nav); await tap('Solar system'); const paths = () => page.$$eval(`${sheet} path[stroke="#7488b8"]`, (all) => all.map((one) => one.getAttribute('d')).join()), first = await paths();
    await drag(await place(180, 380), await place(260, 250)); check('the mouse turns the paths', await paths() !== first); await tap('Reset view'); const mid = await place(350, 240); await page.mouse.move(mid.x, mid.y); await page.mouse.wheel({ deltaY: -200 }); await wait(100); check('the wheel zooms', await paths() !== first); await tap('Reset view'); check('Reset view works', await paths() === first);
    await page.$eval(`${lab} .sl-turn`, (one) => one.focus()); await page.keyboard.press('ArrowDown'); await wait(60); const down = await paths(); await page.keyboard.press('+'); await wait(60); check('the keyboard turns and zooms', down !== first && await paths() !== down);
    await tap('Reset view'); await tap('Play'); await wait(400); const one = await html(); await wait(300); check('the planets travel', await html() !== one); await tap('Pause');
    await tap('Challenge'); await tap('Mars', sheet); await tap('Check it'); check('a wrong planet is named', /That is Mars/.test(await text())); await tap('Earth', sheet); await tap('Check it'); check('the right planet is explained', /We live on Earth/.test(await text())); await shot('desk-challenge'); await tap('Next challenge'); check('the next challenge opens the view it needs', /to scale/.test(await label()), await label());
    await tap('Fill the screen'); await wait(200); await shot('desk-large'); const size = await page.$eval(lab, (one) => ({ over: one.scrollWidth - one.clientWidth, body: one.querySelector('.ml-body').scrollHeight - one.querySelector('.ml-body').clientHeight })); check('the full screen fits', size.over < 2 && size.body < 2, JSON.stringify(size));
    await tap('Forces', nav); await tap('Magnets'); await page.$eval(`${sheet} [aria-label^="Magnet."]`, (one) => one.focus()); await page.keyboard.press('Enter'); await wait(100); await shot('desk-magnet'); check('the keyboard moves the magnet', /Next: Wood/.test(await label()), await label());
  },
  async phone(check, { page, tap, label, text, spot, place, drag, shot }) {
    for (const [group, name, words] of [['Space', 'Solar system', ['Paths', 'Zoom in', 'Reset view']], ['Forces', 'Magnets', ['Test things', 'Magnetic field']], ['Energy', 'Light and shadow', ['Object: Clear glass', 'Object: All three']], ['Energy', 'Build a circuit', ['Take apart', 'Parallel']]]) {
      await tap(group, nav); await tap(name); const sizes = []; for (const one of words) sizes.push(await spot(one, `${lab} .sl-below`)); check(`${name}: buttons are big enough for fingers`, sizes.every((one) => one.height >= 44 && one.width >= 44)); check(`${name}: nothing is wider than the phone`, await page.evaluate((lab) => { const box = document.querySelector(lab), body = box.querySelector('.ml-body'); return box.getBoundingClientRect().right <= innerWidth + 1 && body.scrollWidth <= body.clientWidth + 1; }, lab));
      await tap('Challenge'); const row = await page.$$eval(`${lab} .sl-task button`, (all) => all.map((one) => { const box = one.getBoundingClientRect(); return [box.height, box.left, box.right]; })); check(`${name}: the challenge fits`, row.length > 2 && row.every(([h, left, right]) => h >= 36 && left >= 0 && right <= 391)); await shot(`phone-${name.toLowerCase().replaceAll(' ', '-')}`); await tap('Close the challenge');
    }
    await tap('Light and shadow'); await tap('Object: Clear glass'); check('the words under the picture say there is no shadow', /No measurable shadow/.test(await page.$eval(`${lab} .sl-below`, (one) => one.innerText))); await tap('Object: Cardboard'); const before = await label(); await page.$eval(`${lab} .sl-below input`, (one) => one.focus()); await page.keyboard.press('ArrowLeft'); await wait(80); check('the slider under the picture works', await label() !== before);
  },
  async calm(check, { page, tap, shot }) {
    await tap('Forces', nav); await tap('Magnets'); await tap('Magnetic field'); const arrow = () => page.$eval(`${sheet} path[fill="#1d4f8f"]`, (one) => one.getAttribute('transform')), changes = async () => { let n = 0, last = await arrow(); for (let i = 0; i < 24; i++) { await wait(100); const now = await arrow(); if (now !== last) n++; last = now; } return n; };
    check('with less motion the lines wait for Play', await changes() === 0); await tap('Play the arrows'); const n = await changes(); check('and then move in slow, still steps', n >= 1 && n <= 4, String(n)); await tap('Pause the arrows'); check('and pause', await changes() === 0);
  },
  async offline(check, { page, start, tap, label, text }) {
    const ready = await page.evaluate(async () => { if (!navigator.serviceWorker) return false; const one = await Promise.race([navigator.serviceWorker.ready, new Promise((done) => setTimeout(done, 25_000))]); return !!one?.active; });
    if (!ready) { console.log('skip offline: this address has no offline copy (use the built app)'); return; }
    await page.reload({ waitUntil: 'load' }); await page.setOfflineMode(true); await page.reload({ waitUntil: 'load' }); await start();
    await tap('Space', nav); await tap('Solar system'); await tap('Compare sizes'); check('the solar system works with no network', /to scale/.test(await label())); await tap('Energy', nav); await tap('Light and shadow'); await tap('Object: Clear glass'); check('light and shadow works with no network', /no measurable shadow/.test(await label())); await tap('Challenge'); check('challenges work with no network', /done/.test(await text())); await page.setOfflineMode(false);
  } };
const SETUP = { desk: { width: 1366, height: 768, touch: false }, phone: { width: 390, height: 780 }, calm: { calm: true } };
for (const part of only ? only.split(',') : Object.keys(PARTS)) {
  const check = (name, ok, more = '') => { if (ok) good++; else bad++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${part}: ${name}${ok ? '' : ` ${more}`}`); };
  let tools;
  try { tools = await open(SETUP[part] ?? {}); await PARTS[part](check, tools); } catch (error) { check('ran to the end', false, error.message); await tools?.shot(`error-${part}`); }
  if (tools) { check('no errors in the page', !tools.errors.length, tools.errors.slice(0, 3).join(' | ')); await tools.close(); }
}
await browser.close();
console.log(`${good} passed, ${bad} failed`);
process.exit(bad ? 1 : 0);

// Drives the real app in a phone-sized browser against the fake sheet.
const { chromium, devices } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const test = require('node:test'), assert = require('node:assert'), fake = require('./fake-google');
const types = { html: 'text/html', js: 'text/javascript', css: 'text/css', png: 'image/png', svg: 'image/svg+xml', webmanifest: 'application/manifest+json', woff2: 'font/woff2' };
const SHOTS = process.env.SHOTS;
test('two phones, two sheets, offline logging, edit, delete, restore', async () => {
  const srv = http.createServer((q, r) => { const f = path.join(__dirname, '../docs', q.url === '/' ? 'index.html' : q.url.split('?')[0]);
    fs.readFile(f, (e, d) => { r.writeHead(e ? 404 : 200, { 'content-type': types[f.split('.').pop()] || '' }); r.end(d); }); }).listen(0);
  const base = `http://localhost:${srv.address().port}/`, browser = await chromium.launch(), errors = [];
  const sheets = { me: fake(), partner: fake(), other: fake() };
  async function phone() {
    const c = await browser.newContext({ ...devices['iPhone 14'], defaultBrowserType: undefined });
    await c.route('https://script.google.com/**', r => r.fulfill({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*' },
      body: sheets[r.request().url().split('/')[5]].post(r.request().postData()) }));
    const p = await c.newPage(); p.setDefaultTimeout(5000); p.on('dialog', d => d.accept());
    p.on('pageerror', e => errors.push(e.message)); p.on('console', m => m.type() === 'error' && !/ERR_INTERNET/.test(m.text()) && errors.push(m.text()));
    await p.goto(base); return p;
  }
  const nav = (p, n) => p.locator('nav').getByText(n).click();
  const shot = (p, n) => SHOTS && p.screenshot({ path: `${SHOTS}/${n}.png` });
  async function connect(p, who) {
    await nav(p, 'Settings'); await p.fill('#conn', `https://script.google.com/macros/s/${who}/exec#${sheets[who].props.KEY}`);
    await p.click('[data-a=connect]'); await p.getByText('Up to date.').waitFor();
  }
  try {
    const p = await phone(); await shot(p, 'start'); await nav(p, 'History'); assert.equal(await p.locator('a.link').count(), 0); await p.getByText('No Google Sheet connected.').waitFor(); await shot(p, 'unconnected'); await connect(p, 'me'); await shot(p, 'settings');
    await p.evaluate(() => navigator.serviceWorker.ready); await p.reload();
    await p.context().setOffline(true); await p.reload();             // opens with no signal
    await p.getByText('Push', { exact: true }).click();
    await p.locator('[data-f=s-w]').first().fill('62,5'); await p.locator('.tick').first().click();
    assert.equal(await p.locator('[data-f=s-w]').nth(1).inputValue(), '62.5'); // carried to the next set
    assert.ok(await p.locator('#rest').isVisible()); await shot(p, 'workout');
    await p.reload(); assert.equal(await p.locator('[data-f=s-w]').first().inputValue(), '62.5'); // survives a restart
    await p.click('[data-a=pick]'); await p.fill('#find', 'Sled <b>'); await p.click('[data-a=p-new]');
    await p.click('[data-a=finish]'); await p.getByText('On this phone only', { exact: true }).waitFor(); await p.getByText('1 workout on this phone only.').waitFor(); await p.getByText('You are offline').waitFor(); await p.waitForTimeout(3700); await shot(p, 'unsynced');
    assert.equal(sheets.me.rows('Sets').length, 0);
    await p.context().setOffline(false); await p.getByText('In Google Sheet', { exact: true }).waitFor(); await p.getByText('Everything is in your Google Sheet.').waitFor();
    assert.equal(sheets.me.rows('Sets').length, 1); assert.equal(sheets.me.rows('Sets')[0][6], 62.5);
    await shot(p, 'history');
    await nav(p, 'Workout'); await p.getByText('Push', { exact: true }).click();
    assert.equal(await p.locator('[data-f=s-w]').first().inputValue(), '62.5');  // pre-filled from last time
    await p.click('[data-a=discard]');
    await nav(p, 'History'); await p.click('[data-a=open]'); await p.locator('[data-f=s-w]').first().fill('65'); await p.click('[data-a=e-save]');
    await p.waitForFunction(() => !JSON.parse(localStorage.gymlog3).workouts[0].dirty); assert.equal(sheets.me.rows('Sets')[0][6], 65);
    const p2 = await phone(); await connect(p2, 'partner'); await nav(p2, 'History'); await p2.getByText('Finished workouts appear here').waitFor();
    assert.equal(sheets.partner.rows('Sets').length, 0);
    const p3 = await phone(); await connect(p3, 'me'); await nav(p3, 'History'); await p3.getByText('65 kg × 8 reps').waitFor(); // replacement phone
    await nav(p, 'History'); await p.click('[data-a=open]'); await p.click('[data-a=e-del]');
    await p.waitForFunction(() => !JSON.parse(localStorage.gymlog3).deleted.length); assert.equal(sheets.me.rows('Sets').length, 0);
    await nav(p, 'Routines'); await p.click('[data-a=r-new]'); await p.fill('[data-f=r-name]', 'Quick'); await p.click('[data-a=pick]'); await p.locator('[data-a=p-add]').first().click();
    await p.click('[data-a=r-save]'); await p.waitForFunction(() => !JSON.parse(localStorage.gymlog3).routinesRev);
    assert.ok(sheets.me.rows('Routines').some(r => r[0] === 'Quick'));
    const bg = () => p.evaluate(() => getComputedStyle(document.body).backgroundColor), DARK = 'rgb(0, 0, 0)', LIGHT = 'rgb(255, 255, 255)';
    await nav(p, 'Settings'); await p.click('[data-k=theme][data-v=dark]'); assert.equal(await bg(), DARK); await shot(p, 'dark-settings');
    await p.reload(); assert.equal(await bg(), DARK); await p.waitForFunction(() => document.querySelector('header img').naturalWidth > 0); await shot(p, 'dark-start');
    await p.emulateMedia({ colorScheme: 'dark' }); await nav(p, 'Settings'); await p.click('[data-k=theme][data-v=light]'); assert.equal(await bg(), LIGHT);
    await p.click('[data-k=theme][data-v=auto]'); assert.equal(await bg(), DARK); await p.emulateMedia({ colorScheme: 'light' }); assert.equal(await bg(), LIGHT);
    await nav(p, 'History'); await shot(p, 'empty-light'); await nav(p, 'Workout'); await shot(p, 'start-light');
    assert.ok(await p.evaluate(() => document.fonts.ready.then(() => document.fonts.check('700 20px "Barlow Condensed"'))));
    for (const width of [320, 375, 390, 430]) {                               // nothing runs off the side
      await p.setViewportSize({ width, height: 700 });
      for (const t of ['Workout', 'History', 'Routines', 'Settings']) { await nav(p, t);
        assert.deepEqual(await p.evaluate(() => [...document.querySelectorAll('main *, nav *')].filter(e => e.getBoundingClientRect().right > innerWidth + 1 || (e.matches('h1,button') && e.scrollWidth > e.clientWidth + 1)).map(e => e.outerHTML.slice(0, 80))), [], `${t} at ${width}px`); }
      if (width === 320) { await nav(p, 'Workout'); await shot(p, 'small'); }
    }
    const p4 = await phone(); await connect(p4, 'other'); await nav(p4, 'Workout'); await p4.getByText('Start empty workout').click();
    const add = async (find, kind) => { await p4.click('[data-a=pick]'); await p4.fill('#find', find); await p4.locator(kind ? `[data-kind="${kind}"]` : '[data-a=p-add]').first().click(); };
    const card = n => p4.locator('section.card').nth(n), first = (n, f) => card(n).locator(`[data-f=${f}]`).first(), tick = n => card(n).locator('.tick').first().click();
    await add('plank'); assert.equal(await card(0).locator('[data-f=s-w],[data-f=s-r]').count(), 0);
    await tick(0); await p4.getByText('Enter the time first').waitFor();
    await first(0, 'time').fill('1'); await card(0).locator('[data-f=time]').nth(1).fill('30'); await tick(0);
    await add('pull up'); assert.equal(await card(1).locator('[data-f=s-w],[data-f=time]').count(), 0); await first(1, 's-r').fill('9'); await tick(1);
    await add('Farmer carry', 'Weight and time'); await first(2, 's-w').fill('24'); await card(2).locator('[data-f=time]').nth(1).fill('90'); await tick(2);
    assert.equal(await first(2, 'time').inputValue(), '1');                 // 90 sec becomes 1 min 30 sec
    await add('squat'); await first(3, 's-r').fill('5'); await tick(3); await p4.getByText('Enter the weight first').waitFor();
    await first(3, 's-w').fill('100'); await tick(3); await p4.evaluate(() => scrollTo(0, 0)); await shot(p4, 'kinds'); if (SHOTS) await p4.screenshot({ path: `${SHOTS}/kinds-full.png`, fullPage: true });
    await p4.click('[data-a=finish]'); await p4.getByText('24 kg for 1 min 30 sec').waitFor(); await p4.getByText('9 reps').waitFor();
    await p4.waitForFunction(() => !JSON.parse(localStorage.gymlog3).workouts[0].dirty);
    assert.deepEqual(sheets.other.rows('Sets').slice(0, 4).map(r => [r[3], r[6], r[7], r[8]]), [['Time only', '', '', 90], ['Reps only', '', 9, ''], ['Weight and time', 24, '', 90], ['Weight and reps', 100, 5, '']]);
    await nav(p4, 'Settings'); await p4.click('[data-k=unit][data-v=lb]'); await nav(p4, 'History'); await p4.getByText('220.5 lb × 5 reps').waitFor(); await shot(p4, 'history-lb');
    await nav(p4, 'Workout'); await p4.getByText('Legs', { exact: true }).click(); await first(0, 's-w').fill('135'); await tick(0);
    assert.equal(await first(0, 's-w').inputValue(), '135'); await card(1).locator('[data-f=x-kind]').selectOption('Time only'); assert.equal(await card(1).locator('[data-f=time]').count(), 6);
    await p4.click('[data-a=finish]'); await p4.waitForFunction(() => JSON.parse(localStorage.gymlog3).workouts.every(w => !w.dirty));
    assert.equal(sheets.other.rows('Sets')[4][6], 61.235); assert.equal(sheets.other.rows('Exercises').find(r => r[0] === 'Romanian Deadlift')[2], 'Time only');
    await nav(p4, 'Workout'); await p4.getByText('Legs', { exact: true }).click(); await first(0, 's-w').fill('225'); await tick(0);
    await p4.getByText('New best: Squat').waitFor(); await p4.waitForTimeout(350); await shot(p4, 'best');
    if (SHOTS) { await p4.evaluate(() => { restEnd = Date.now() + 40000; }); await p4.waitForTimeout(3600); await shot(p4, 'rest-mid'); await p4.click('[data-a=pick]'); await shot(p4, 'picker'); await p4.click('[data-a=p-close]'); }
    await p4.click('[data-a=discard]');
    const p5 = await phone(); await connect(p5, 'partner'); await nav(p5, 'Workout'); assert.equal(await p5.evaluate(() => S.theme + (document.documentElement.dataset.theme || '')), 'auto');
    await p5.getByText('Start empty workout').click();
    const add5 = async n => { await p5.click('[data-a=pick]'); await p5.fill('#find', n); await p5.locator('[data-a=p-add]').first().click(); }, f5 = (n, f, k = 0) => p5.locator('section.card').nth(n).locator(`[data-f=${f}]`).nth(k), t5 = (n, k = 0) => p5.locator('section.card').nth(n).locator('.tick').nth(k).click();
    await add5('treadmill'); await f5(0, 'time').fill('25'); await t5(0); await p5.getByText('Enter the distance first').waitFor();
    await f5(0, 's-d').fill('5'); await t5(0); await f5(0, 's-d', 1).fill('5'); await f5(0, 'time', 2).fill('24'); await t5(0, 1); await p5.getByText('New best: Treadmill Run').waitFor();
    await add5('rowing'); await f5(1, 's-d').fill('500'); await f5(1, 'time', 1).fill('110'); await t5(1);
    await add5('farmers'); await f5(2, 's-w').fill('32'); await f5(2, 's-d').fill('40'); await t5(2); await p5.waitForTimeout(3600); await shot(p5, 'distance');
    await p5.click('[data-a=finish]'); for (const t of ['5 km in 25 min, 5 km in 24 min', '500 m in 1 min 50 sec', '32 kg for 40 m']) await p5.getByText(t).waitFor();
    await p5.waitForFunction(() => !S.workouts[0].dirty); assert.deepEqual(sheets.partner.rows('Sets').map(r => [r[6], r[8], r[9]]), [['', 1500, 5000], ['', 1440, 5000], ['', 110, 500], [32, '', 40]]);
    await p5.click('[data-a=open]'); await f5(0, 'x-unit').selectOption('m'); assert.equal(await f5(0, 's-d').inputValue(), '5000'); await p5.click('[data-a=e-save]');
    await p5.waitForFunction(() => !S.workouts[0].dirty && !S.newExercises.length); assert.equal(sheets.partner.rows('Sets')[0][9], 5000);
    assert.equal(sheets.partner.rows('Exercises').find(r => r[0] === 'Treadmill Run')[3], 'm'); await p5.waitForTimeout(3600); await shot(p5, 'synced');
    assert.equal(await p5.locator('[data-a=sync]').count(), 0);                       // nothing waiting, no button
    for (const kg of [36, 32]) { sheets.partner.tabs.Sets.g[4][6] = kg; await nav(p5, 'Settings'); await p5.click('[data-a=sync]'); await nav(p5, 'History'); await p5.getByText(`${kg} kg for 40 m`).waitFor(); }
    assert.equal(await p5.locator('a.link').getAttribute('href'), 'https://docs.google.com/spreadsheets/d/test/edit'); await nav(p5, 'Settings'); assert.equal(await p5.evaluate(() => S.rest), 60); await p5.locator('h2', { hasText: 'Units' }).scrollIntoViewIfNeeded(); await p5.evaluate(() => scrollTo(0, 1e4)); assert.ok(await p5.getByText('Gym Log v' + await p5.evaluate(() => VERSION), { exact: true }).isVisible()); await shot(p5, 'units');
    await p5.click('[data-k=distance][data-v=imperial]'); await p5.click('[data-k=time][data-v=sec]'); await nav(p5, 'History');
    for (const t of ['5468.1 yd in 1500 sec', '32 kg for 43.7 yd']) await p5.getByText(t).waitFor();
    await nav(p5, 'Workout'); await p5.getByText('Start empty workout').click(); await add5('exercise bike'); await f5(0, 's-d').fill('3.1'); await f5(0, 'time').fill('600'); await t5(0);
    assert.equal(await f5(0, 's-d').inputValue(), '3.1'); assert.equal(await p5.locator('[data-f=time]').count(), 3); await p5.click('[data-a=finish]');
    await p5.waitForFunction(() => S.workouts.length === 2 && S.workouts.every(w => !w.dirty)); assert.deepEqual(sheets.partner.rows('Sets')[4].slice(8, 10), [600, 4988.97]); // stored in metric
    await nav(p5, 'Settings'); await p5.click('[data-k=distance][data-v=metric]'); await p5.click('[data-k=time][data-v=min]');
    await nav(p5, 'Routines'); await p5.locator('[data-a=r-edit]').first().click(); await p5.click('[data-a=pick]'); await p5.fill('#find', 'rowing'); await p5.locator('[data-a=p-add]').first().click();
    await p5.locator('[data-f=r-dist]').fill('2000'); await p5.click('[data-a=r-save]'); await p5.getByText('Rowing Machine: 3 sets of 2000 m').waitFor();
    const push = () => p5.locator('[data-a=r-edit]').first().click(), kind0 = p5.locator('[data-f=r-kind]').first(), squat = () => p5.evaluate(() => S.exercises.find(x => x.name === 'Bench Press').kind);
    await push(); await kind0.selectOption('Time only'); assert.equal(await p5.locator('.item').first().locator('[data-f=time]').count(), 2);
    await p5.click('[data-a=r-cancel]'); assert.equal(await squat(), 'Weight and reps');                                   // cancel undoes it
    await push(); assert.equal(await kind0.inputValue(), 'Weight and reps'); await kind0.selectOption('Weight and distance');
    await p5.locator('[data-f=r-unit]').first().selectOption('km'); await p5.locator('[data-f=r-dist]').first().fill('1.5'); await shot(p5, 'routine-kind');
    await p5.click('[data-a=r-save]'); await p5.getByText('Bench Press: 3 sets of 1.5 km').waitFor(); assert.equal(await squat(), 'Weight and distance');
    await p5.waitForFunction(() => !S.routinesRev && !S.newExercises.length); assert.deepEqual(sheets.partner.rows('Exercises').find(r => r[0] === 'Bench Press').slice(2, 4), ['Weight and distance', 'km']);
    assert.equal(sheets.partner.rows('Routines')[0][5], 1500); assert.ok(await p5.evaluate(() => S.routines.every(r => r.items.every(x => !('kind' in x)))));
    await nav(p5, 'Workout'); await p5.getByText('Push', { exact: true }).click(); assert.equal(await f5(0, 's-d').inputValue(), '1.5');
    // − and + buttons, and filling in from last time
    const p6 = await phone(), set6 = (n, k) => p6.locator('section.card').nth(n).locator('.set').nth(k), val = (n, k, f, b = 0) => set6(n, k).locator(`[data-f=${f}]`).nth(b).inputValue();
    const tap6 = async (n, k, label, times = 1) => { for (let q = 0; q < times; q++) await set6(n, k).getByLabel(label).click(); };
    const add6 = async n => { await p6.click('[data-a=pick]'); await p6.fill('#find', n); await p6.locator('[data-a=p-add]').first().click(); };
    const fits = async why => { for (const width of [320, 360, 375, 390, 430]) { await p6.setViewportSize({ width, height: 800 });
      assert.deepEqual(await p6.evaluate(() => [...document.querySelectorAll('main *')].filter(e => e.getBoundingClientRect().right > innerWidth + 1 || (e.matches('.set input, .set .field') && e.scrollWidth > e.clientWidth)).map(e => e.outerHTML.slice(0, 120))), [], `${why} at ${width}px`); if (width === 320) await shot(p6, 'steps-320'); } await p6.setViewportSize({ width: 390, height: 800 }); };
    await nav(p6, 'Workout'); await p6.getByText('Start empty workout').click(); for (const n of ['bench', 'plank', 'treadmill']) await add6(n);
    await tap6(0, 0, 'Take off 0.5 kg'); assert.equal(await val(0, 0, 's-w'), ''); await tap6(0, 0, 'Add 0.5 kg'); assert.equal(await val(0, 0, 's-w'), '0.5');
    await tap6(0, 0, 'Take off 0.5 kg', 3); assert.equal(await val(0, 0, 's-w'), '0');                                     // never below zero
    for (const [k, w, r] of [[0, 100, 8], [1, 102.5, 7], [2, 105, 6]]) { await set6(0, k).locator('[data-f=s-w]').fill(String(w)); await set6(0, k).locator('[data-f=s-r]').fill(String(r)); }
    await tap6(0, 0, 'Add 0.5 kg', 2); assert.equal(await val(0, 0, 's-w'), '101'); assert.equal(await p6.evaluate(() => JSON.parse(localStorage.gymlog3).active.exercises[0].sets[0].w), 101);
    await tap6(1, 0, 'Add 10 seconds', 5); await tap6(1, 0, 'Take off 1 minute'); assert.equal(await val(1, 0, 'time', 1), '50'); // keeps the 50 seconds
    await tap6(1, 0, 'Add 10 seconds'); assert.deepEqual([await val(1, 0, 'time'), await val(1, 0, 'time', 1)], ['1', '0']); await tap6(1, 0, 'Add 1 minute'); await tap6(1, 0, 'Take off 10 seconds'); // 1:50
    await set6(1, 1).locator('[data-f=time]').nth(1).fill('45'); await tap6(1, 1, 'Add 10 seconds'); assert.equal(await val(1, 1, 'time', 1), '55');
    await tap6(0, 2, 'Add 1 rep', 7); assert.equal(await val(0, 2, 's-r'), '13'); await tap6(0, 2, 'Take off 1 rep', 7); assert.equal(await val(0, 2, 's-r'), '6');
    await tap6(2, 0, 'Add 1 km', 2); assert.equal(await val(2, 0, 's-d'), '2'); await set6(2, 0).locator('[data-f=s-d]').fill('0.5'); await tap6(2, 0, 'Take off 1 km'); assert.equal(await val(2, 0, 's-d'), '0.5');
    await set6(2, 0).locator('[data-f=s-d]').fill('9.25'); await tap6(2, 0, 'Add 1 km'); assert.equal(await p6.evaluate(() => S.active.exercises[2].sets[0].d), 10250);
    await add6('farmers'); await tap6(3, 0, 'Add 10 m', 4); await tap6(3, 0, 'Take off 10 m'); assert.equal(await val(3, 0, 's-d'), '30'); await set6(3, 0).locator('[data-f=s-w]').fill('102.5'); await set6(2, 0).locator('[data-f=time]').first().fill('55'); await fits('steppers'); await p6.evaluate(() => scrollTo(0, 0)); await shot(p6, 'steps');
    if (SHOTS) await p6.screenshot({ path: `${SHOTS}/steps-full.png`, fullPage: true });
    for (const [n, k] of [[0, 0], [0, 1], [0, 2], [1, 0], [1, 1], [2, 0]]) await set6(n, k).locator('.tick').click();
    assert.equal(await set6(0, 0).locator('[data-a=s-step]').count(), 0); await p6.click('[data-a=finish]');
    await nav(p6, 'Workout'); await p6.getByText('Push', { exact: true }).click(); assert.deepEqual([await val(0, 0, 's-w'), await val(0, 1, 's-w'), await val(0, 2, 's-w'), await val(0, 2, 's-r')], ['101', '102.5', '105', '6']);
    await add6('plank'); assert.deepEqual([await val(4, 0, 'time'), await val(4, 0, 'time', 1), await val(4, 1, 'time', 1)], ['1', '50', '55']);
    const kind6 = p6.locator('section.card').nth(4).locator('[data-f=x-kind]'); await kind6.selectOption('Reps only'); await kind6.selectOption('Time only'); assert.equal(await val(4, 0, 'time', 1), '50'); // refilled
    await p6.click('[data-a=discard]'); await nav(p6, 'Settings'); await p6.click('[data-k=unit][data-v=lb]'); await p6.click('[data-k=time][data-v=sec]');
    await nav(p6, 'Workout'); await p6.getByText('Start empty workout').click(); await add6('bench'); await set6(0, 0).locator('[data-f=s-w]').fill('135'); await tap6(0, 0, 'Add 1 lb', 10); assert.equal(await val(0, 0, 's-w'), '145');
    await add6('plank'); await tap6(1, 0, 'Add 10 seconds'); assert.equal(await val(1, 0, 'time'), '120'); await p6.evaluate(() => { S.distance = 'imperial'; render(); }); await add6('rowing'); await tap6(2, 0, 'Add 10 yd', 3); assert.equal(await val(2, 0, 's-d'), '30'); await add6('exercise bike'); await tap6(3, 0, 'Add 1 mi', 3); assert.equal(await val(3, 0, 's-d'), '3'); await fits('lb and seconds'); await p6.click('[data-a=discard]');
    await nav(p4, 'Routines'); await p4.locator('[data-a=r-edit]').nth(2).click(); await shot(p4, 'routine');
    assert.deepEqual(errors, []);
  } finally { await browser.close(); srv.close(); }
});

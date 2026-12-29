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
    const p = await phone(); await shot(p, 'start'); await connect(p, 'me'); await shot(p, 'settings');
    await p.evaluate(() => navigator.serviceWorker.ready); await p.reload();
    await p.context().setOffline(true); await p.reload();             // opens with no signal
    await p.getByText('Push', { exact: true }).click();
    await p.locator('[data-f=s-w]').first().fill('62,5'); await p.locator('.tick').first().click();
    assert.equal(await p.locator('[data-f=s-w]').nth(1).inputValue(), '62.5'); // carried to the next set
    assert.ok(await p.locator('#rest').isVisible()); await shot(p, 'workout');
    await p.reload(); assert.equal(await p.locator('[data-f=s-w]').first().inputValue(), '62.5'); // survives a restart
    await p.click('[data-a=pick]'); await p.fill('#find', 'Sled <b>'); await p.click('[data-a=p-new]');
    await p.click('[data-a=finish]'); await p.getByText('waiting to sync').waitFor();
    assert.equal(sheets.me.rows('Sets').length, 0);
    await p.context().setOffline(false); await p.getByText('waiting to sync').waitFor({ state: 'detached' });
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
    await nav(p, 'Settings'); await p.click('[data-a=theme][data-t=dark]'); assert.equal(await bg(), DARK); await shot(p, 'dark-settings');
    await p.reload(); assert.equal(await bg(), DARK); await p.waitForFunction(() => document.querySelector('header img').naturalWidth > 0); await shot(p, 'dark-start');
    await p.emulateMedia({ colorScheme: 'dark' }); await nav(p, 'Settings'); await p.click('[data-a=theme][data-t=light]'); assert.equal(await bg(), LIGHT);
    await p.click('[data-a=theme][data-t=auto]'); assert.equal(await bg(), DARK); await p.emulateMedia({ colorScheme: 'light' }); assert.equal(await bg(), LIGHT);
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
    assert.deepEqual(sheets.other.rows('Sets').map(r => [r[3], r[6], r[7], r[8]]), [['Time only', '', '', 90], ['Reps only', '', 9, ''], ['Weight and time', 24, '', 90], ['Weight and reps', 100, 5, '']]);
    await nav(p4, 'Settings'); await p4.selectOption('[data-f=unit]', 'lb'); await nav(p4, 'History'); await p4.getByText('220.5 lb × 5 reps').waitFor(); await shot(p4, 'history-lb');
    await nav(p4, 'Workout'); await p4.getByText('Legs', { exact: true }).click(); await first(0, 's-w').fill('135'); await tick(0);
    assert.equal(await first(0, 's-w').inputValue(), '135'); await card(1).locator('[data-f=x-kind]').selectOption('Time only'); assert.equal(await card(1).locator('[data-f=time]').count(), 6);
    await p4.click('[data-a=finish]'); await p4.waitForFunction(() => JSON.parse(localStorage.gymlog3).workouts.every(w => !w.dirty));
    assert.equal(sheets.other.rows('Sets')[4][6], 61.235); assert.equal(sheets.other.rows('Exercises').find(r => r[0] === 'Romanian Deadlift')[2], 'Time only');
    await nav(p4, 'Workout'); await p4.getByText('Legs', { exact: true }).click(); await first(0, 's-w').fill('225'); await tick(0);
    await p4.getByText('New best: Squat').waitFor(); await p4.waitForTimeout(350); await shot(p4, 'best');
    if (SHOTS) { await p4.evaluate(() => { restEnd = Date.now() + 40000; }); await p4.waitForTimeout(3600); await shot(p4, 'rest-mid'); await p4.click('[data-a=pick]'); await shot(p4, 'picker'); await p4.click('[data-a=p-close]'); }
    await p4.click('[data-a=discard]');
    await nav(p4, 'Routines'); await p4.locator('[data-a=r-edit]').nth(2).click(); await shot(p4, 'routine');
    assert.deepEqual(errors, []);
  } finally { await browser.close(); srv.close(); }
});

// Drives the real app in a phone-sized browser against the fake sheet.
const { chromium, devices } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const test = require('node:test'), assert = require('node:assert'), fake = require('./fake-google');
const types = { html: 'text/html', js: 'text/javascript', css: 'text/css', png: 'image/png', webmanifest: 'application/manifest+json' };
const SHOTS = process.env.SHOTS;
test('two phones, two sheets, offline logging, edit, delete, restore', async () => {
  const srv = http.createServer((q, r) => { const f = path.join(__dirname, '../docs', q.url === '/' ? 'index.html' : q.url.split('?')[0]);
    fs.readFile(f, (e, d) => { r.writeHead(e ? 404 : 200, { 'content-type': types[f.split('.').pop()] || '' }); r.end(d); }); }).listen(0);
  const base = `http://localhost:${srv.address().port}/`, browser = await chromium.launch(), errors = [];
  const sheets = { me: fake(), partner: fake() };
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
    assert.equal(sheets.me.rows('Sets').length, 1); assert.equal(sheets.me.rows('Sets')[0][5], 62.5);
    await shot(p, 'history');
    await nav(p, 'Workout'); await p.getByText('Push', { exact: true }).click();
    assert.equal(await p.locator('[data-f=s-w]').first().inputValue(), '62.5');  // pre-filled from last time
    await p.click('[data-a=discard]');
    await nav(p, 'History'); await p.click('[data-a=open]'); await p.locator('[data-f=s-w]').first().fill('65'); await p.click('[data-a=e-save]');
    await p.waitForFunction(() => !JSON.parse(localStorage.gymlog).workouts[0].dirty); assert.equal(sheets.me.rows('Sets')[0][5], 65);
    const p2 = await phone(); await connect(p2, 'partner'); await nav(p2, 'History'); await p2.getByText('Finished workouts appear here').waitFor();
    assert.equal(sheets.partner.rows('Sets').length, 0);
    const p3 = await phone(); await connect(p3, 'me'); await nav(p3, 'History'); await p3.getByText('65×8').waitFor(); // replacement phone
    await nav(p, 'History'); await p.click('[data-a=open]'); await p.click('[data-a=e-del]');
    await p.waitForFunction(() => !JSON.parse(localStorage.gymlog).deleted.length); assert.equal(sheets.me.rows('Sets').length, 0);
    await nav(p, 'Routines'); await p.click('[data-a=r-new]'); await p.fill('[data-f=r-name]', 'Quick'); await p.click('[data-a=pick]'); await p.locator('[data-a=p-add]').first().click();
    await p.click('[data-a=r-save]'); await p.waitForFunction(() => !JSON.parse(localStorage.gymlog).routinesRev);
    assert.ok(sheets.me.rows('Routines').some(r => r[0] === 'Quick'));
    assert.deepEqual(errors, []);
  } finally { await browser.close(); srv.close(); }
});

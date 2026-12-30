// Opens the real app in a phone-sized browser against the fake sheet. Shared by the browser tests.
const { chromium, devices } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const fake = require('./fake-google');
const types = { html: 'text/html', js: 'text/javascript', css: 'text/css', png: 'image/png', svg: 'image/svg+xml', webmanifest: 'application/manifest+json', woff2: 'font/woff2' };
const SHOTS = process.env.SHOTS;
module.exports = async () => {
  const srv = http.createServer((q, r) => { const f = path.join(__dirname, '../docs', q.url === '/' ? 'index.html' : q.url.split('?')[0]);
    fs.readFile(f, (e, d) => { r.writeHead(e ? 404 : 200, { 'content-type': types[f.split('.').pop()] || '' }); r.end(d); }); }).listen(0);
  const base = `http://localhost:${srv.address().port}/`, browser = await chromium.launch(), errors = [];
  const sheets = { me: fake(), partner: fake(), other: fake(), body: fake() };
  async function phone() {
    const c = await browser.newContext({ ...devices['iPhone 14'], defaultBrowserType: undefined });
    await c.route('https://script.google.com/**', r => r.fulfill({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*' },
      body: sheets[r.request().url().split('/')[5]].post(r.request().postData()) }));
    const p = await c.newPage(); p.setDefaultTimeout(5000); p.on('dialog', d => d.accept());
    p.on('pageerror', e => errors.push(e.message)); p.on('console', m => m.type() === 'error' && !/ERR_INTERNET/.test(m.text()) && errors.push(m.text()));
    await p.goto(base); return p;
  }
  const fin = async p => { await p.click('[data-a=finish]'); await p.locator('#show .scene').click(); await p.click('[data-a=show-close]'); };
  const nav = (p, n) => p.locator('nav').getByText(n).click();
  const shot = (p, n) => SHOTS && p.screenshot({ path: `${SHOTS}/${n}.png` });
  async function connect(p, who) {
    await nav(p, 'Settings'); await p.fill('#conn', `https://script.google.com/macros/s/${who}/exec#${sheets[who].props.KEY}`);
    await p.click('[data-a=connect]'); await p.getByText('Up to date.').waitFor();
  }
  return { phone, nav, fin, shot, connect, sheets, errors, async close() { await browser.close(); srv.close(); } };
};

const test = require('node:test'), assert = require('node:assert'), fake = require('./fake-google'), setup = require('./browser');
// Thursday 31 December 2026, 15:00. Invented timetable.
const NOW = new Date(2026, 11, 31, 15, 0), ROWS = [
  ['Monday', 'CIRCUITS', '19:00', '19:45', 45, 'Ann Lee', 'Studio 1', 48], ['Thursday', 'SPIN', '18:30', '19:00', 30, 'Bo Day', 'Studio 2', 48],
  ['Saturday', 'YOGA (Flow)', '09:00', '10:00', 60, 'Ann Lee', 'Studio 1', ''], ['Saturday', 'YOGA', '15:00', '16:00', 60, "Cy O'Dea", 'Studio 1', 48],
  ['Saturday', 'SPIN', '15:01', '', '', '', '', 48], ['Sunday', 'SPIN', '08:00', '08:30', 30, 'Bo Day', 'Studio 2', 72]];
const fill = (g, rows) => rows.forEach(r => g.tabs.Classes.g.push([...r]));

test('the timetable is read, and mistakes are named without stopping the sync', () => {
  const g = fake(); assert.deepEqual(g.call({}).classes, []);
  fill(g, [ROWS[0], [], ['Funday', 'X', '10:00'], ['Tue', 'TYPED', '6:30 pm', '7.15', '', '', '', 72], ['Friday', '', '25:00', '', '', '', '', 'two days'], ['Friday', 'BLANK', '06:05:00']]);
  const r = g.call({}); assert.equal(r.ok, true);
  assert.deepEqual(r.classes, [{ day: 0, name: 'CIRCUITS', start: '19:00', end: '19:45', instructor: 'Ann Lee', studio: 'Studio 1', ahead: 48 },
    { day: 1, name: 'TYPED', start: '18:30', end: '07:15', instructor: '', studio: '', ahead: 72 }, { day: 4, name: 'BLANK', start: '06:05', end: '', instructor: '', studio: '', ahead: 48 }]);
  assert.deepEqual(r.classProblems, ['Row 4: check the day.', 'Row 6: check the class, start time, book ahead hours.']);
  const before = JSON.stringify(g.tabs.Classes.g); g.call({}); assert.equal(JSON.stringify(g.tabs.Classes.g), before);   // never written to
  g.tabs.Classes.g[0][2] = 'Begins'; const bad = g.call({}); assert.equal(bad.ok, true); assert.match(bad.classProblems[0], /headings/);
  delete g.tabs.Classes; assert.deepEqual(g.call({}).classes, []); assert.equal(g.tabs.Classes.g[0][0], 'Day');          // a sheet from before classes
});

test('classes: next bookable week, filters and reminders', async () => {
  const { phone, nav, shot, connect, sheets, errors, close } = await setup();
  try {
    const p = await phone(); await nav(p, 'Classes'); await p.getByText('Connect a sheet').waitFor();
    fill(sheets.me, ROWS); await p.clock.setFixedTime(NOW); await connect(p, 'me'); await nav(p, 'Classes'); await shot(p, 'classes');
    const list = () => p.locator('main').evaluate(m => [...m.querySelectorAll('h2,.class')].map(e => e.matches('h2') ? e.textContent : e.querySelector('div').innerText.split('\n').slice(0, 2).join(' ')));
    // Each once. Already bookable ones (including the one opening this very minute) show the week after.
    assert.deepEqual(await list(), ['Booking opens today', 'SPIN Sat 2 Jan, 15:01', 'Booking opens Sat 2 Jan', 'CIRCUITS Mon 4 Jan, 19:00 to 19:45', 'Booking opens Tue 5 Jan', 'SPIN Thu 7 Jan, 18:30 to 19:00',
      'Booking opens Thu 7 Jan', 'SPIN Sun 10 Jan, 08:00 to 08:30', 'YOGA (Flow) Sat 9 Jan, 09:00 to 10:00', 'YOGA Sat 9 Jan, 15:00 to 16:00']);
    const sent = async i => { await p.evaluate(() => { navigator.share = d => { window.shared = d; return Promise.reject(new DOMException('', 'AbortError')); }; });
      await p.locator('.class [data-a=remind]').nth(i).click(); const d = await p.evaluate(() => shared); assert.deepEqual(Object.keys(d), ['text']);
      assert.equal(new URL(await p.evaluate(t => shortcutLink(t), d.text)).searchParams.get('text'), d.text); return JSON.parse(d.text); };
    assert.deepEqual(await sent(1), { title: 'Book CIRCUITS, Mon 4 Jan 19:00', notes: 'Ann Lee, Studio 1', when: '2 January 2027 19:00' });
    assert.deepEqual(await sent(3), { title: 'Book SPIN, Sun 10 Jan 08:00', notes: 'Bo Day, Studio 2', when: '7 January 2027 08:00' });     // 72 hours
    // Book now: only what is open and has not started, by class time, with nothing to be reminded of.
    const view = t => p.locator('.seg').getByText(t, { exact: true }).click();
    await view('Book now'); assert.deepEqual(await list(), ['today', 'SPIN Thu 31 Dec, 18:30 to 19:00', 'Sat 2 Jan', 'YOGA (Flow) Sat 2 Jan, 09:00 to 10:00', 'YOGA Sat 2 Jan, 15:00 to 16:00', 'Sun 3 Jan', 'SPIN Sun 3 Jan, 08:00 to 08:30']);
    assert.equal(await p.locator('.class [data-a=remind]').count(), 0); await shot(p, 'book-now');
    await p.clock.setFixedTime(new Date(2026, 11, 31, 18, 30)); await p.evaluate(() => render()); assert.equal((await list())[0], 'Sat 2 Jan');   // started, so gone
    await p.evaluate(() => { S.classes = S.classes.filter(c => c.day === 0); render(); }); await p.getByText('Nothing is open for booking').waitFor();
    await p.clock.setFixedTime(NOW); await p.evaluate(() => sync()); await view('Opening soon'); assert.equal((await list()).length, 10);
    const chip = t => p.locator('.chips').getByText(t, { exact: true }).click(), names = () => p.locator('.class b').allTextContents();
    await p.click('[data-a=c-filters]'); assert.equal(await p.locator('.chips').nth(2).innerText(), 'Morning\nAfternoon\nEvening'); await shot(p, 'class-filters');
    await chip('YOGA'); assert.deepEqual(await names(), ['YOGA']); await chip('YOGA (Flow)'); assert.equal((await names()).length, 2);
    await chip('Morning'); assert.deepEqual(await names(), ['YOGA (Flow)']); await chip("Cy O'Dea"); await p.getByText('No classes match').waitFor();
    await chip("Cy O'Dea"); await p.getByText('Show 1 class', { exact: true }).click(); assert.equal(await p.locator('.chips').count(), 0);
    await p.reload(); await nav(p, 'Classes'); await p.getByText('YOGA, YOGA (Flow), Morning').waitFor(); assert.deepEqual(await names(), ['YOGA (Flow)']);   // remembered
    await p.click('[data-a=c-clear]'); assert.equal((await names()).length, 6);
    await p.clock.setFixedTime(new Date(NOW.getTime() + 60000)); await p.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    await p.waitForFunction(() => !document.querySelector('main').textContent.includes('Sat 2 Jan, 15:01')); assert.equal((await names()).length, 6);
    // The timetable changes in the sheet; a filter for something that has gone is ignored.
    await p.evaluate(() => { S.classFilter = { name: ['CIRCUITS'] }; }); sheets.me.tabs.Classes.g.splice(1, 1); sheets.me.tabs.Classes.g.push(['Monday', 'NEW']);
    await p.evaluate(() => sync()); await p.getByText('Row 7: check the start time.').waitFor(); assert.equal((await names()).length, 5); await shot(p, 'class-problem');
    for (const width of [320, 390]) { await p.setViewportSize({ width, height: 700 }); for (const open of [0, 1]) {
      if (open) await p.locator('[data-a=c-filters]').first().click();
      assert.deepEqual(await p.evaluate(() => [...document.querySelectorAll('main *, nav *')].filter(e => e.getBoundingClientRect().right > innerWidth + 1).map(e => e.outerHTML.slice(0, 80))), [], `${width}px`); } 
      await p.locator('[data-a=c-filters]').first().click(); }
    // A script from before classes: workouts still sync and the tab explains itself.
    const post = sheets.partner.post; sheets.partner.post = b => { const { classes, classProblems, ...r } = JSON.parse(post(b)); return JSON.stringify(r); };
    const old = await phone(); await connect(old, 'partner'); await nav(old, 'Classes'); await old.getByText('needs the latest script').waitFor(); await shot(old, 'class-old-script');
    assert.deepEqual(errors, []);
  } finally { await close(); }
});

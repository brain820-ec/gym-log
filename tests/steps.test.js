const test = require('node:test'), assert = require('node:assert'), setup = require('./browser'), { SHOTS } = process.env;
test('plus and minus buttons, and filling in from last time', async () => {
  const { phone, nav, fin, shot, connect, sheets, errors, close } = await setup();
  try {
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
    assert.equal(await set6(0, 0).locator('[data-a=s-step]').count(), 0); await fin(p6);
    await nav(p6, 'Workout'); await p6.getByText('Push', { exact: true }).click(); assert.deepEqual([await val(0, 0, 's-w'), await val(0, 1, 's-w'), await val(0, 2, 's-w'), await val(0, 2, 's-r')], ['101', '102.5', '105', '6']);
    await add6('plank'); assert.deepEqual([await val(4, 0, 'time'), await val(4, 0, 'time', 1), await val(4, 1, 'time', 1)], ['1', '50', '55']);
    const kind6 = p6.locator('section.card').nth(4).locator('[data-f=x-kind]'); await kind6.selectOption('Reps only'); await kind6.selectOption('Time only'); assert.equal(await val(4, 0, 'time', 1), '50'); // refilled
    await p6.click('[data-a=discard]'); await nav(p6, 'Settings'); await p6.click('[data-k=unit][data-v=lb]'); await p6.click('[data-k=time][data-v=sec]');
    await nav(p6, 'Workout'); await p6.getByText('Start empty workout').click(); await add6('bench'); await set6(0, 0).locator('[data-f=s-w]').fill('135'); await tap6(0, 0, 'Add 1 lb', 10); assert.equal(await val(0, 0, 's-w'), '145');
    await add6('plank'); await tap6(1, 0, 'Add 10 seconds'); assert.equal(await val(1, 0, 'time'), '120'); await p6.evaluate(() => { S.distance = 'imperial'; render(); }); await add6('rowing'); await tap6(2, 0, 'Add 10 yd', 3); assert.equal(await val(2, 0, 's-d'), '30'); await add6('exercise bike'); await tap6(3, 0, 'Add 1 mi', 3); assert.equal(await val(3, 0, 's-d'), '3'); await fits('lb and seconds'); await p6.click('[data-a=discard]');
    assert.deepEqual(errors, []);
  } finally { await close(); }
});

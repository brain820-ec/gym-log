const test = require('node:test'), assert = require('node:assert'), setup = require('./browser'), { SHOTS } = process.env;
test('body map and finishing animation', async () => {
  const { phone, nav, fin, shot, connect, sheets, errors, close } = await setup();
  try {
    // body map and finishing animation
    const p7 = await phone(), lvl = (root, n) => p7.locator(`${root} [data-n="${n}"]`).first().getAttribute('class'); await connect(p7, 'body');
    await nav(p7, 'Workout'); await p7.getByText('Push', { exact: true }).click();
    for (const k of [0, 1, 2]) { await p7.locator('[data-f=s-w]').nth(k).fill('60'); await p7.locator('.tick').nth(k).click(); }
    await p7.click('[data-a=pick]'); await p7.fill('#find', 'legs'); assert.equal(await p7.locator('[data-a=p-add]', { hasText: 'Squat' }).count(), 1); await p7.fill('#find', 'Dumbbell curl'); assert.equal(await p7.inputValue('#muscle'), 'Biceps'); await p7.getByText('Also works: Forearms').waitFor(); await p7.fill('#find', 'Goblet squat'); await p7.selectOption('#muscle', 'Glutes'); await p7.getByText('Also works: Quads, Adductors, Lower back').waitFor(); await shot(p7, 'helps'); await p7.fill('#find', ''); await p7.click('[data-a=p-close]'); await p7.click('[data-a=pick]'); await p7.fill('#find', 'Dumbbell curl'); // guessed from the name
    await p7.fill('#find', 'Zottman'); assert.equal(await p7.inputValue('#muscle'), ''); await p7.selectOption('#muscle', 'Forearms'); await shot(p7, 'new-muscle'); await p7.click('[data-kind="Reps only"]');
    await p7.locator('section.card').last().locator('[data-f=s-r]').first().fill('10'); await p7.locator('section.card').last().locator('.tick').first().click();
    await p7.click('[data-a=pick]'); await p7.fill('#find', 'Mystery <i>'); await p7.click('[data-kind="Reps only"]'); await p7.locator('section.card').last().locator('[data-f=s-r]').first().fill('10'); await p7.locator('section.card').last().locator('.tick').first().click();
    await p7.click('[data-a=finish]'); await p7.waitForTimeout(500); await shot(p7, 'beat'); await p7.waitForTimeout(1750); await shot(p7, 'roar'); await p7.locator('.after').waitFor(); await p7.waitForTimeout(1500); await shot(p7, 'after');
    assert.match(await p7.locator('.after').innerText(), /1,440\s+kg lifted/); assert.equal(await lvl('.after', 'Chest'), 'm l3'); assert.equal(await lvl('.after', 'Triceps'), 'm l2'); assert.equal(await lvl('.after', 'Quads'), 'm l0');
    await p7.getByText('in the Muscle group column').waitFor(); await p7.getByText('Not on the map: Mystery <i>.').waitFor(); await p7.click('[data-a=show-close]'); await p7.getByText('Not trained: back, core, legs.').waitFor(); await shot(p7, 'week');
    await p7.waitForFunction(() => !S.newExercises.length); assert.equal(sheets.body.rows('Exercises').find(r => r[0] === 'Zottman')[1], 'Forearms');   // saved in the existing Group column
    sheets.body.tabs.Exercises.g.find(r => r[0] === 'Mystery <i>')[1] = 'glutes'; await nav(p7, 'Settings'); await p7.click('[data-a=sync]'); await p7.waitForFunction(() => S.exercises.some(x => x.group === 'glutes')); // corrected in the sheet
    await nav(p7, 'History'); await p7.click('[data-a=open]'); await p7.getByText('Mostly chest').waitFor(); await shot(p7, 'opened'); await p7.click('button.body'); assert.notEqual(await lvl('#show', 'Glutes'), 'm l0'); assert.equal(await p7.getByText('Not on the map').count(), 0); await shot(p7, 'full');
    await p7.click('[data-a=show-close]'); await p7.fill('[data-f=w-date]', '2020-01-01'); await p7.click('[data-a=e-save]'); await p7.getByText('No workouts yet.').waitFor();                   // old workouts leave the week
    for (const width of [320, 390]) { await p7.setViewportSize({ width, height: 700 }); assert.deepEqual(await p7.evaluate(() => [...document.querySelectorAll('main *')].filter(e => e.getBoundingClientRect().right > innerWidth + 1).map(e => e.outerHTML.slice(0, 80))), []); }
    await p7.emulateMedia({ reducedMotion: 'reduce' }); await nav(p7, 'Workout'); await p7.getByText('Push', { exact: true }).click(); await p7.locator('.tick').first().click(); await p7.click('[data-a=finish]');
    assert.equal(await p7.locator('.scene').count(), 0); await p7.locator('.after').waitFor(); await p7.click('[data-a=show-close]');
    const p8 = await phone(); await p8.route('**/body.js', r => r.abort()); await p8.reload(); await nav(p8, 'Workout'); await p8.getByText('Push', { exact: true }).click(); await p8.locator('[data-f=s-w]').first().fill('50'); await p8.locator('.tick').first().click(); // still works without it
    await p8.click('[data-a=finish]'); await p8.getByText('Workout saved').waitFor(); await p8.getByText('50 kg × 8 reps').waitFor(); errors.splice(0, errors.length, ...errors.filter(e => !/ERR_FAILED/.test(e)));
    assert.deepEqual(errors, []);
  } finally { await close(); }
});

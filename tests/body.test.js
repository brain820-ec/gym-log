const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const docs = f => fs.readFileSync(path.join(__dirname, '../docs', f), 'utf8'), ctx = { self: {} }; vm.runInNewContext(docs('body.js'), ctx);
const { worked, muscles, score, maps, untouched } = ctx.self.Body, first = (n, g) => worked(n, g)[0];
test('every built-in exercise is on the map, and every muscle can be drawn', () => {
  const groups = /const groups = (\{[\s\S]*?\n\});/.exec(docs('app.js'))[1];
  for (const n of Object.values(vm.runInNewContext(`(${groups})`)).flat()) { assert.ok(worked(n).length, n); worked(n).forEach(m => assert.ok(muscles.includes(m), `${n}: ${m}`)); }
  muscles.forEach(m => assert.ok(maps({}).includes(`data-n="${m}"`), m));
});
test('added exercises are guessed from the name, unless the sheet says otherwise', () => {
  const cases = { 'Hammer Curl': 'Biceps', 'Lying Leg Curl': 'Hamstrings', 'Goblet Squat': 'Quads', 'Push Ups': 'Chest', 'Dumbbell Shoulder Press': 'Shoulders', 'Chin Up': 'Lats', 'Dumbbell Row': 'Upper back', 'Skull Crusher': 'Triceps', 'Hanging Leg Raise': 'Abs', 'Outdoor Run': 'Quads', 'Bulgarian Split Squat': 'Quads', 'Seated Calf Raise': 'Calves', 'Sumo Deadlift': 'Lower back', 'Rear Delt Fly': 'Shoulders', 'Leg Press Calf Raise': 'Calves', 'Crunches': 'Abs', 'Upright Row': 'Shoulders', 'Hanging Knee Raise': 'Abs', 'Throwing': undefined };
  for (const [n, m] of Object.entries(cases)) assert.equal(first(n), m, n);
  assert.equal(first('Hammer Curl', 'forearms'), 'Forearms'); assert.equal(first('Thing', 'Legs'), 'Quads'); assert.equal(first('Thing', ''), undefined); assert.equal(first('Thing', 'Chest'), 'Chest');
});
test('warm-ups and unticked sets do not count', () => {
  const s = (done, type) => ({ done, type }), r = score([{ exercises: [{ name: 'Bench Press', sets: [s(true, 'Warm-up'), s(true, 'Working'), s(true, 'Working'), s(false, 'Working')] }] }], () => '');
  assert.equal(r.sets.Chest, 2); assert.equal(r.sets.Triceps, 1); assert.equal(untouched(r.sets).join(), 'Back,Core,Legs');
});

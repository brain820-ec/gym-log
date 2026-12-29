const test = require('node:test'), assert = require('node:assert'), fake = require('./fake-google');
const W = (id, date, o = {}) => ({ id, name: '5/3/1', date, startedAt: date + 'T18:00:00.000Z', endedAt: date + 'T19:00:00.000Z', unit: 'kg',
  exercises: [{ name: '=HACK()', notes: 'ok', sets: [{ id: id + 's', type: 'Working', w: 100, r: 5, done: true }] }], ...o });
test('rejects a wrong key', () => assert.equal(JSON.parse(fake().post({ key: 'x' })).ok, false));
test('round-trips text safely, sorts, and is idempotent', () => {
  const g = fake();
  g.call({ workouts: [W('b', '2026-12-29')] }); g.call({ workouts: [W('b', '2026-12-29'), W('a', '2026-12-20')] });
  const r = g.call({});
  assert.deepEqual(r.workouts, [W('a', '2026-12-20'), W('b', '2026-12-29')]);
  assert.equal(g.rows('Sets').length, 2);
  assert.equal(g.rows('Sets')[1][9], 116.7);
  assert.equal(g.rows('Sets')[1][11].toISOString().slice(0, 10), '2026-12-28');
});
test('deletes only the named workout', () => {
  const g = fake(); g.call({ workouts: [W('a', '2026-12-20'), W('b', '2026-12-29')] });
  assert.deepEqual(g.call({ deleted: ['a'] }).workouts.map(w => w.id), ['b']); assert.equal(g.rows('Sets').length, 1);
});
test('hand-typed rows and edits are picked up; unreadable rows survive', () => {
  const g = fake(); g.call({ workouts: [W('a', '2026-12-20')] });
  const sh = g.tabs.Sets; sh.g[1][5] = 120;
  sh.g.push([new Date('2026-12-22'), 'Legs', 'Squat', 1, '', 80, 5], ['no date', '', 'Squat', 1, '', 80, 5]);
  const r = g.call({}); assert.equal(r.workouts.length, 2); assert.equal(g.rows('Sets')[0][9], 140);
  assert.equal(g.rows('Sets')[2][0], 'no date');
  assert.deepEqual(g.call({}).workouts, r.workouts);
});
test('exercises are not duplicated and routines are replaced', () => {
  const g = fake(), n = g.call({}).exercises.length;
  assert.equal(g.call({ newExercises: [{ name: 'squat' }, { name: 'Sled' }] }).exercises.length, n + 1);
  const rs = [{ name: 'A', items: [{ name: 'Sled', sets: 4, reps: 10 }] }];
  assert.deepEqual(g.call({ routines: rs }).routines, rs); assert.deepEqual(g.call({}).routines, rs);
});
test('timed sets round-trip and exercises remember their measure', () => {
  const g = fake(), w = W('a', '2026-12-20', { exercises: [{ name: 'Plank', notes: '', timed: true, sets: [{ id: 'p', type: 'Working', w: '', r: '', t: 90, done: true }] }] });
  assert.deepEqual(g.call({ workouts: [w] }).workouts, [w]); assert.equal(g.rows('Sets')[0][16], 90);
  const m = (r, n) => r.exercises.find(x => x.name === n).timed;
  assert.equal(m(g.call({}), 'Plank'), true); assert.equal(m(g.call({}), 'Squat'), false);
  assert.equal(m(g.call({ newExercises: [{ name: 'Squat', timed: true }] }), 'Squat'), true); assert.equal(m(g.call({}), 'Squat'), true);
});
test('a sheet from the first version upgrades in place', () => {
  const g = fake(); g.call({ workouts: [W('a', '2026-12-20')] });
  g.tabs.Sets.g.forEach(r => { r.length = 16; }); g.tabs.Exercises.g.forEach(r => { r.length = 2; });
  const r = g.call({}); assert.deepEqual(r.workouts, [W('a', '2026-12-20')]);
  assert.equal(r.exercises.find(x => x.name === 'Plank').timed, true); assert.equal(g.tabs.Sets.g[0][16], 'Time (s)');
});
test('two people have separate keys and data', () => {
  const a = fake(), b = fake(); a.call({ workouts: [W('a', '2026-12-20')] });
  assert.notEqual(a.props.KEY, b.props.KEY); assert.equal(b.call({}).workouts.length, 0);
  assert.equal(JSON.parse(b.post({ key: a.props.KEY })).ok, false);
});

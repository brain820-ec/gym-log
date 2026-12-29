const test = require('node:test'), assert = require('node:assert'), fake = require('./fake-google');
const W = (id, date, o = {}) => ({ id, name: '5/3/1', date, startedAt: date + 'T18:00:00.000Z', endedAt: date + 'T19:00:00.000Z', 
  exercises: [{ name: '=HACK()', kind: 'Weight and reps', notes: 'ok', sets: [{ id: id + 's', type: 'Working', w: 100, r: 5, done: true }] }], ...o });
test('rejects a wrong key', () => assert.equal(JSON.parse(fake().post({ key: 'x' })).ok, false));
test('round-trips text safely, sorts, and is idempotent', () => {
  const g = fake();
  g.call({ workouts: [W('b', '2026-12-29')] }); g.call({ workouts: [W('b', '2026-12-29'), W('a', '2026-12-20')] });
  const r = g.call({});
  assert.deepEqual(r.workouts, [W('a', '2026-12-20'), W('b', '2026-12-29')]);
  assert.equal(g.rows('Sets').length, 2);
  assert.equal(g.rows('Sets')[1][11], 116.7);
  assert.equal(g.rows('Sets')[1][13].toISOString().slice(0, 10), '2026-12-28');
});
test('deletes only the named workout', () => {
  const g = fake(); g.call({ workouts: [W('a', '2026-12-20'), W('b', '2026-12-29')] });
  assert.deepEqual(g.call({ deleted: ['a'] }).workouts.map(w => w.id), ['b']); assert.equal(g.rows('Sets').length, 1);
});
test('hand-typed rows and edits are picked up; unreadable rows survive', () => {
  const g = fake(); g.call({ workouts: [W('a', '2026-12-20')] });
  const sh = g.tabs.Sets; sh.g[1][6] = 120;
  sh.g.push([new Date('2026-12-22'), 'Legs', 'Squat', '', 1, '', 80, 5], ['no date', '', 'Squat', '', 1, '', 80, 5]);
  const r = g.call({}); assert.equal(r.workouts.length, 2); assert.equal(g.rows('Sets')[0][11], 140);
  assert.equal(g.rows('Sets')[2][0], 'no date');
  assert.deepEqual(g.call({}).workouts, r.workouts);
});
test('exercises are not duplicated and routines are replaced', () => {
  const g = fake(), n = g.call({}).exercises.length;
  assert.equal(g.call({ newExercises: [{ name: 'squat' }, { name: 'Sled' }] }).exercises.length, n + 1);
  const rs = [{ name: 'A', items: [{ name: 'Sled', sets: 4, reps: '', time: 40, distance: '' }] }];
  assert.deepEqual(g.call({ routines: rs }).routines, rs); assert.deepEqual(g.call({}).routines, rs);
});
test('each kind fills only its own columns and round-trips', () => {
  const g = fake(), sets = { 'Weight and reps': { w: 60, r: 8 }, 'Reps only': { r: 12 }, 'Time only': { t: 90 }, 'Weight and time': { w: 20, t: 45 },
    'Distance and time': { t: 1500, d: 5000 }, 'Distance only': { d: 400 }, 'Weight and distance': { w: 24, d: 40 } };
  const w = W('a', '2026-12-20', { exercises: Object.entries(sets).map(([kind, v], i) => ({ name: 'X' + i, kind, notes: '', sets: [{ id: 'p' + i, type: 'Working', done: true, ...v }] })) });
  assert.deepEqual(g.call({ workouts: [w] }).workouts, [w]);
  assert.deepEqual(g.rows('Sets').map(r => [r[3], r[6], r[7], r[8], r[9], r[11], r[12]]), [['Weight and reps', 60, 8, '', '', 76, 480],
    ['Reps only', '', 12, '', '', '', ''], ['Time only', '', '', 90, '', '', ''], ['Weight and time', 20, '', 45, '', '', ''],
    ['Distance and time', '', '', 1500, 5000, '', ''], ['Distance only', '', '', '', 400, '', ''], ['Weight and distance', 24, '', '', 40, '', '']]);
});
test('typed rows get their kind from the filled cells; ambiguous ones are left alone', () => {
  const g = fake(), d = new Date('2026-12-22'), row = (w, r, t, k = '') => [d, 'Mix', 'X' + w + r + t, k, 1, '', w, r, t];
  g.tabs.Sets.g.push(row('', '', 30), row(10, '', 30), row('', 9, ''), row(50, 5, '', 'Time only'), row(1, 2, 3), row('', '', '1:30'));
  assert.deepEqual(g.call({}).workouts[0].exercises.map(x => x.kind), ['Time only', 'Weight and time', 'Reps only', 'Weight and reps']);
  assert.equal(g.rows('Sets').length, 6); assert.equal(g.rows('Sets')[5][8], '1:30');
});
test('a sheet made before distance upgrades in place', () => {
  const g = fake(), w = W('a', '2026-12-20'); g.call({ workouts: [w], newExercises: [{ name: 'Sled', kind: 'Reps only' }] });
  g.tabs.Sets.g.forEach(r => r.splice(9, 1)); g.tabs.Routines.g.forEach(r => { r.length = 5; });
  g.tabs.Exercises.g = g.tabs.Exercises.g.filter(r => !r[3] || r[0] === 'Exercise').map(r => r.slice(0, 3)); g.tabs.Exercises.g.forEach((r, i, all) => { all[i] = r; });
  const ex = g.tabs.Exercises.g; g.tabs.Exercises.getRange(1, 1, 30, 4).clearContent(); ex.forEach((r, i) => g.tabs.Exercises.getRange(i + 1, 1, 1, 3).setValues([r]));
  const r = g.call({}); assert.equal(r.ok, true, r.error); assert.deepEqual(r.workouts, [w]); assert.equal(g.tabs.Sets.g[0][9], 'Distance (m)'); assert.equal(g.tabs.Routines.g[0][5], 'Target distance (m)');
  assert.equal(r.exercises.filter(x => x.name === 'Treadmill Run').length, 1); assert.deepEqual(g.call({}), r);
});
test('exercises remember what they track', () => {
  const g = fake(), k = (r, n) => r.exercises.find(x => x.name === n).kind;
  assert.equal(k(g.call({}), 'Plank'), 'Time only'); assert.equal(k(g.call({}), 'Pull Up'), 'Reps only'); assert.equal(k(g.call({}), 'Squat'), 'Weight and reps');
  assert.equal(k(g.call({ newExercises: [{ name: 'Squat', kind: 'Time only' }] }), 'Squat'), 'Time only'); assert.equal(k(g.call({}), 'Squat'), 'Time only');
});
test('a mismatched app or altered headings stop the sync before anything is written', () => {
  const g = fake(); assert.equal(g.call({ format: 3, workouts: [W('a', '2026-12-20')] }).ok, false);
  g.tabs.Sets.g[0][6] = 'Weight'; assert.match(g.call({ workouts: [W('a', '2026-12-20')] }).error, /headings/); assert.equal(g.rows('Sets').length, 0);
});
test('two people have separate keys and data', () => {
  const a = fake(), b = fake(); a.call({ workouts: [W('a', '2026-12-20')] });
  assert.notEqual(a.props.KEY, b.props.KEY); assert.equal(b.call({}).workouts.length, 0);
  assert.equal(JSON.parse(b.post({ key: a.props.KEY })).ok, false);
});

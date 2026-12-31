'use strict';
const VERSION = '1.7.0';
const STORE = 'gymlog3';
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const uid = () => crypto.randomUUID();
const clone = o => JSON.parse(JSON.stringify(o));
const num = v => { const t = String(v).trim().replace(',', '.'); return t === '' || !Number.isFinite(+t) || +t < 0 ? '' : +t; };
const localDay = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const niceDay = s => new Date(s + 'T12:00:00').toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
const clock = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
/* ---------- units ---------- */
// What an exercise can track, and which measurements that uses: w = weight, r = reps, t = time, d = distance.
// Weight is always held in kg, time in seconds and distance in metres. Metric is always what is stored; the unit
// settings only change how a number is shown and typed.
const KINDS = { 'Weight and reps': ['w', 'r'], 'Reps only': ['r'], 'Time only': ['t'], 'Weight and time': ['w', 't'],
  'Distance and time': ['d', 't'], 'Distance only': ['d'], 'Weight and distance': ['w', 'd'] };
const FORMAT = 4, LB = 2.2046226, METRES = { m: 1, km: 1000, yd: 0.9144, mi: 1609.344 };
const kindOf = name => S.exercises.find(x => x.name === name)?.kind || 'Weight and reps';
const round = (n, dp) => +(+n).toFixed(dp);
const showWeight = kg => kg === '' || kg == null ? '' : S.unit === 'lb' ? round(kg * LB, 1) : round(kg, 2);
const readWeight = v => { const n = num(v); return n !== '' && S.unit === 'lb' ? round(n / LB, 3) : n; };
// Each exercise is measured in m (short) or km (long). With imperial chosen those appear as yd and mi.
const shownUnit = u => S.distance === 'imperial' ? { m: 'yd', km: 'mi' }[u] : u;
const metricUnit = (name, kind) => S.exercises.find(x => x.name === name)?.unit || (kind === 'Weight and distance' ? 'm' : 'km');
const unitOf = (name, kind) => shownUnit(metricUnit(name, kind));
const showDistance = (d, unit) => d === '' || d == null ? '' : round(d / METRES[unit], unit === 'm' || unit === 'yd' ? 1 : 3);
const readDistance = (v, unit) => { const n = num(v); return n === '' ? '' : round(n * METRES[unit], 2); };
const span = t => S.time === 'sec' ? `${round(t, 1)} sec` : [t >= 60 && `${Math.floor(t / 60)} min`, (t % 60 || t < 60) && `${round(t % 60, 1)} sec`].filter(Boolean).join(' ');
const reps = n => `${n} rep${+n === 1 ? '' : 's'}`;
const setText = (s, kind, u) => ({
  'Weight and reps': () => `${showWeight(s.w)} ${S.unit} × ${reps(s.r)}`, 'Reps only': () => reps(s.r),
  'Time only': () => span(s.t), 'Weight and time': () => `${showWeight(s.w)} ${S.unit} for ${span(s.t)}`,
  'Distance and time': () => `${showDistance(s.d, u)} ${u} in ${span(s.t)}`, 'Distance only': () => `${showDistance(s.d, u)} ${u}`,
  'Weight and distance': () => `${showWeight(s.w)} ${S.unit} for ${showDistance(s.d, u)} ${u}`
})[kind]();
/** "3 sets of 60 kg × 8 reps, 55 kg × 10 reps" */
function setsText(sets, kind, name) {
  const runs = [], u = unitOf(name, kind);
  sets.forEach(s => { const t = setText(s, kind, u), l = runs[runs.length - 1]; if (l && l.t === t) l.n++; else runs.push({ t, n: 1 }); });
  return runs.map(r => r.n > 1 ? `${r.n} sets of ${r.t}` : r.t).join(', ');
}
/** A number box with its unit printed inside it. */
const field = (value, unit, label, attrs, mode = 'numeric') =>
  `<label class="field"><input inputmode="${mode}" autocomplete="off" aria-label="${esc(label)}" ${attrs} value="${esc(value ?? '')}"><span aria-hidden="true">${unit}</span></label>`;
/** What the time boxes show: [seconds] or [minutes, seconds]. */
const timeParts = t => t === '' || t == null ? ['', ''].slice(S.time === 'sec') : S.time === 'sec' ? [round(t, 1)] : [Math.floor(t / 60) || '', round(t % 60, 1)];
/** wrap(box, amount, unit) can add − and + buttons around each box. */
const timeFields = (t, label, attrs, wrap = box => box) => {
  const at = `${attrs} placeholder="0"`, [a, b] = timeParts(t);
  return `<div class="times">${S.time === 'sec' ? wrap(field(a, 'sec', label + ', in seconds', at), 10, 'seconds')
    : wrap(field(a, 'min', label + ', minutes', at), 60, 'minute') + wrap(field(b, 'sec', label + ', seconds', at), 10, 'seconds')}</div>`;
};
/** A box between − and + buttons. "by" is in the unit shown, or in seconds for time. */
const stepper = (m, at, set) => (box, by, unit) => { const n = `${by === 60 ? 1 : by} ${unit}, set ${set}`;
  return `<div class="step ${m}"><button data-a="s-step" ${at} data-m="${m}" data-by="${-by}" aria-label="Take off ${n}">−</button>${box}<button data-a="s-step" ${at} data-m="${m}" data-by="${by}" aria-label="Add ${n}">+</button></div>`; };
function readTime(input) {
  const [s, m = ''] = [...input.closest('.times').querySelectorAll('input')].map(x => num(x.value)).reverse();
  return m === '' && s === '' ? '' : (+m || 0) * 60 + (+s || 0);
}
const kindSelect = (kind, attrs) => `<select ${attrs}>${Object.keys(KINDS).map(k => `<option ${k === kind ? 'selected' : ''}>${k}</option>`).join('')}</select>`;
const oneRep = s => !(+s.r >= 1) ? 0 : +s.r === 1 ? +s.w : +s.w * (1 + s.r / 30);

const groups = {
  Chest: ['Bench Press', 'Incline Dumbbell Press', 'Cable Fly'], Shoulders: ['Overhead Press', 'Lateral Raise'], 'Upper back': ['Face Pull'],
  Back: ['Pull Up', 'Lat Pulldown', 'Barbell Row', 'Seated Cable Row', 'Deadlift'],
  Legs: ['Squat', 'Leg Press', 'Romanian Deadlift', 'Leg Curl', 'Leg Extension', 'Hip Thrust', 'Calf Raise'],
  Arms: ['Bicep Curl', 'Tricep Pushdown'], Core: ['Plank', 'Cable Crunch'],
  Cardio: ['Treadmill Run', 'Exercise Bike', 'Rowing Machine'], 'Full body': ['Farmers Carry']
};
const special = { Plank: ['Time only'], 'Pull Up': ['Reps only'], 'Treadmill Run': ['Distance and time', 'km'], 'Exercise Bike': ['Distance and time', 'km'],
  'Rowing Machine': ['Distance and time', 'm'], 'Farmers Carry': ['Weight and distance', 'm'] };
const rt = (name, ...items) => ({ name, items: items.map(([n, sets, reps]) => ({ name: n, sets, reps, time: '', distance: '' })) });
const fresh = () => ({
  theme: 'auto', cardio: true, unit: 'kg', distance: 'metric', time: 'min', rest: 60, conn: '', sheetUrl: '', lastSync: '', workouts: [], deleted: [], active: null, edit: null, newExercises: [], routinesRev: 0,
  classes: null, classProblems: [], classFilter: {}, // classes is null until the sheet's script sends a timetable
  exercises: Object.entries(groups).flatMap(([group, ns]) => ns.map(name => ({ name, group, kind: special[name]?.[0] || 'Weight and reps', unit: special[name]?.[1] || '' }))),
  routines: [
    rt('Push', ['Bench Press', 3, 8], ['Overhead Press', 3, 8], ['Lateral Raise', 3, 12], ['Tricep Pushdown', 3, 12]),
    rt('Pull', ['Lat Pulldown', 3, 10], ['Barbell Row', 3, 8], ['Face Pull', 3, 15], ['Bicep Curl', 3, 12]),
    rt('Legs', ['Squat', 3, 8], ['Romanian Deadlift', 3, 10], ['Leg Curl', 3, 12], ['Calf Raise', 3, 15])]
});

let S = fresh();
try { S = { ...S, ...JSON.parse(localStorage.getItem(STORE) || '{}') }; } catch { /* unreadable: start clean */ }
if (!JSON.parse(localStorage.getItem(STORE) || '{"cardio":1}').cardio) { // saved before distance existed: offer the new exercises
  if (S.rest === 90) S.rest = 60; // the old default
  S.exercises.push(...fresh().exercises.filter(x => x.unit && !S.exercises.some(y => y.name === x.name)));
}
let tab = 'workout', routineEdit = null, filtering = false, bookNow = false, restEnd = 0, restFull = 1, syncing = false, syncError = '', audio, wake, toastTimer;

function save() {
  try { localStorage.setItem(STORE, JSON.stringify(S)); }
  catch { toast('This phone is out of storage. Your last change was not saved.'); }
}
function toast(m, best) {
  $('#toast').textContent = m; $('#toast').classList.toggle('best', !!best); $('#toast').classList.add('on');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => $('#toast').classList.remove('on'), 3500);
}

/* ---------- workouts ---------- */
const current = () => S.edit || S.active;
const newest = () => [...S.workouts].sort((a, b) => (b.date + b.startedAt).localeCompare(a.date + a.startedAt));
function previous(name, w, kind) {
  for (const old of newest()) {
    if (old.id === w.id || (w === S.edit && old.date + old.startedAt > w.date + w.startedAt)) continue;
    const sets = old.exercises.filter(x => x.name === name && x.kind === kind).flatMap(x => x.sets).filter(s => s.type !== 'Warm-up');
    if (sets.length) return sets;
  }
  return [];
}
function makeExercise(name, w, target = {}) {
  const kind = kindOf(name), prev = previous(name, w, kind), n = target.sets || prev.length || 3;
  return { name, kind, notes: '', sets: Array.from({ length: n }, (_, i) => {
    const p = prev[i] || prev[prev.length - 1] || { w: '', r: target.reps ?? '', t: target.time ?? '', d: target.distance ?? '' };
    const s = { id: uid(), type: 'Working', done: false };
    KINDS[kind].forEach(m => { s[m] = p[m] ?? ''; });
    return s;
  }) };
}
function start(r) {
  const now = new Date();
  const w = { id: uid(), name: r ? r.name : 'Workout', date: localDay(now), startedAt: now.toISOString(), endedAt: '', exercises: [] };
  if (r) w.exercises = r.items.map(i => makeExercise(i.name, w, i));
  S.active = w; keepAwake();
}
/** Keeps only ticked sets and queues the workout for the sheet. */
function store(w) {
  const old = S.workouts.find(x => x.id === w.id);
  w.exercises.forEach(x => { x.sets = x.sets.filter(s => s.done); });
  w.exercises = w.exercises.filter(x => x.sets.length);
  w.name = w.name.trim() || 'Workout';
  w.dirty = ((old && old.dirty) || 0) + 1;
  S.workouts = S.workouts.filter(x => x.id !== w.id).concat(w);
}
const doneCount = w => w.exercises.reduce((n, x) => n + x.sets.filter(s => s.done).length, 0);
const pending = () => S.workouts.filter(w => w.dirty).length + S.deleted.length + S.newExercises.length + (S.routinesRev ? 1 : 0);

/* ---------- sync ---------- */
function parseCode(c) {
  const m = /^(https:\/\/script\.google\.com\/\S+\/exec)#(\w{20,})$/.exec(c.trim());
  return m && { url: m[1], key: m[2] };
}
async function sync(manual) {
  const c = parseCode(S.conn);
  if (!c || syncing) return;
  if (!navigator.onLine) { if (manual) toast('You are offline. It will sync when you reconnect.'); return; }
  syncing = true; syncError = ''; if (tab === 'settings' || (tab === 'history' && !S.edit)) render();
  const sent = { conn: S.conn, rev: S.routinesRev, deleted: [...S.deleted], ex: clone(S.newExercises), w: clone(S.workouts.filter(w => w.dirty)) };
  try {
    let j;
    try {
      // text/plain avoids a cross-origin preflight, which Apps Script cannot answer.
      const res = await fetch(c.url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, signal: AbortSignal.timeout(45000),
        body: JSON.stringify({ format: FORMAT, key: c.key, deleted: sent.deleted, newExercises: sent.ex, workouts: sent.w.map(({ dirty, ...w }) => w), routines: sent.rev ? S.routines : null }) });
      j = await res.json();
    } catch { throw new Error('Could not reach your sheet. If this keeps happening, check that the deployment allows access to "Anyone".'); }
    if (!j.ok) throw new Error(j.error || 'The sheet refused the sync.');
    if (j.format !== FORMAT) throw new Error('Your sheet has an older script. Set it up again with the latest Code.gs.');
    if (S.conn === sent.conn) {
      const revs = new Map(sent.w.map(w => [w.id, w.dirty]));
      S.deleted = S.deleted.filter(id => !sent.deleted.includes(id));
      // Anything changed on the phone while the sync was running stays queued.
      const keep = S.workouts.filter(w => w.dirty && w.dirty !== revs.get(w.id));
      const skip = new Set([...S.deleted, ...keep.map(w => w.id)]);
      S.workouts = j.workouts.filter(w => !skip.has(w.id)).concat(keep);
      S.newExercises = S.newExercises.filter(x => !sent.ex.some(y => y.name === x.name && y.kind === x.kind && y.unit === x.unit));
      const waiting = new Set(S.newExercises.map(x => x.name));
      S.exercises = j.exercises.filter(x => !waiting.has(x.name)).concat(S.newExercises);
      if (S.routinesRev === sent.rev) { S.routinesRev = 0; S.routines = j.routines; }
      S.classes = Array.isArray(j.classes) ? j.classes : null; S.classProblems = j.classProblems || []; // older scripts send neither
      S.sheetUrl = /^https:\/\/docs\.google\.com\//.test(j.sheetUrl) ? j.sheetUrl : '';
      S.lastSync = new Date().toISOString();
      save();
      if (manual) toast('Synced with your sheet');
    }
  } catch (e) { syncError = e.message; if (manual) toast(e.message); }
  syncing = false;
  // Do not redraw under someone who is typing.
  if (!document.activeElement?.matches('input,textarea,select') && !$('#picker').open) render();
}

/* ---------- rest timer ---------- */
function beep() {
  if (!audio) return;
  [0, .3, .6].forEach(t => {
    const o = audio.createOscillator(), g = audio.createGain();
    o.frequency.value = 880; g.gain.value = .3; o.connect(g).connect(audio.destination);
    o.start(audio.currentTime + t); o.stop(audio.currentTime + t + .18);
  });
}
function startRest() {
  if (!+S.rest) return;
  try { audio = audio || new AudioContext(); audio.resume(); } catch { /* no sound available */ }
  restFull = S.rest * 1000; restEnd = Date.now() + restFull; drawRest();
}
function drawRest() {
  const el = $('#rest'), left = Math.ceil((restEnd - Date.now()) / 1000);
  if (restEnd && left <= 0) { restEnd = 0; beep(); navigator.vibrate?.([200, 100, 200]); toast('Rest over. Next set!'); }
  if (!restEnd) { el.hidden = true; el.innerHTML = ''; return; }
  if (el.hidden) { el.hidden = false; el.innerHTML = '<div class="drain"></div><button data-a="rest" data-d="-15">−15s</button><b role="timer"></b><button data-a="rest" data-d="15">+15s</button><button data-a="rest" data-d="0">Skip</button>'; }
  el.querySelector('b').textContent = clock(left);
  restFull = Math.max(restFull, restEnd - Date.now());
  el.querySelector('.drain').style.transform = `scaleX(${(restEnd - Date.now()) / restFull})`;
}
setInterval(drawRest, 250);
async function keepAwake() {
  if (S.active && !document.hidden) { try { wake = await navigator.wakeLock?.request('screen'); } catch { /* unsupported or low battery */ } }
  else { wake?.release().catch(() => {}); wake = null; }
}

/* ---------- muscles worked ---------- */
// body.js draws the map and the finishing animation. Everything else works without it.
{ const s = document.createElement('script'); s.src = 'body.js'; s.onload = () => { if (tab === 'history' && !document.activeElement?.matches('input,select')) render(); }; document.head.append(s); }
const muscleScore = list => Body.score(list, name => S.exercises.find(x => x.name === name)?.group);
function lastWeek() {
  const from = new Date(); from.setDate(from.getDate() - 6);
  return S.workouts.filter(w => w.date >= localDay(from) && w.date <= localDay(new Date()));
}
/** A small body map with a line of text. Tap it for the full size and the sets per muscle. */
function muscleCard(of) {
  if (!self.Body) return '';
  const list = of === 'week' ? lastWeek() : [S.edit], { sets } = muscleScore(list), top = Body.ranked(sets).slice(0, 3).map(x => x[0]), not = Body.untouched(sets);
  const text = of === 'week' ? !list.length ? 'No workouts yet.' : `${list.length} workout${list.length > 1 ? 's' : ''}.${not.length ? ` Not trained: ${not.join(', ').toLowerCase()}.` : ' You have trained everything.'}` : top.length ? `Mostly ${top.join(', ').toLowerCase()}.` : 'Nothing to show for these exercises.';
  return `<button class="body" data-a="muscles" data-of="${of}">${Body.maps(sets)}<span><b>${of === 'week' ? 'Last 7 days' : 'Muscles worked'}</b><span class="mute">${text}</span></span></button>`;
}
const musclesFull = list => { const { sets, missing } = muscleScore(list);
  return `${Body.maps(sets)}${Body.bars(sets)}${missing.length ? `<p class="mute">Not on the map: ${esc(missing.join(', '))}. To add ${missing.length > 1 ? 'them' : 'it'}, type the main muscle in the Muscle group column of your sheet's Exercises tab.</p>` : ''}`; };
const show = document.createElement('dialog'); show.id = 'show'; document.body.append(show);
let beating = null;
show.addEventListener('close', () => { beating?.stop(); beating = null; show.className = ''; show.innerHTML = ''; });
/** The gorilla beats its chest, then the totals appear and the muscles light up. */
async function celebrate(w) {
  const done = w.exercises.flatMap(x => x.sets), lifted = w.exercises.filter(x => x.kind === 'Weight and reps').flatMap(x => x.sets).reduce((n, s) => n + s.w * s.r, 0);
  const far = done.reduce((n, s) => n + (+s.d || 0), 0), min = Math.max(1, Math.round((new Date(w.endedAt) - new Date(w.startedAt)) / 6e4)), du = shownUnit('km');
  const facts = [lifted && [Math.round(S.unit === 'lb' ? lifted * LB : lifted), S.unit + ' lifted'], far && [round(far / METRES[du], 1), du], [done.length, `set${done.length > 1 ? 's' : ''}`], [min, 'min']].filter(Boolean);
  const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
  show.className = 'party'; show.setAttribute('aria-label', 'Workout finished');
  show.innerHTML = `<svg class="scene" viewBox="0 0 360 640" preserveAspectRatio="xMidYMid slice" aria-hidden="true"></svg><div class="after" hidden><h1>${esc(w.name)} done</h1><dl>${facts.map(([n, t]) => `<div><dd>${n.toLocaleString()}</dd><dt>${t}</dt></div>`).join('')}</dl>${musclesFull([w])}<button class="pri wide" data-a="show-close">Done</button></div>`;
  show.showModal();
  const after = show.querySelector('.after'), parts = [...after.querySelectorAll('.m')], final = parts.map(p => p.getAttribute('class'));
  if (!calm) { parts.forEach(p => p.setAttribute('class', 'm l0')); beating = Body.beat(show.querySelector('.scene')); await beating.over; beating = null; }
  if (!show.open || !after.isConnected) return;
  show.querySelector('.scene').remove(); after.hidden = false; after.querySelector('button').focus({ preventScroll: true });
  if (!calm) [1, 2, 3].forEach(l => setTimeout(() => parts.forEach((p, i) => { if (final[i] === 'm l' + l) p.setAttribute('class', final[i]); }), 150 + l * 230));
}
show.addEventListener('click', () => beating?.stop());

/* ---------- classes ---------- */
// The timetable comes from the sheet and is never changed here. Days count from Monday = 0.
// Dates are always written in English, because the shortcut reads them.
const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const hm = d => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
const shortDay = d => `${DAYS[(d.getDay() + 6) % 7].slice(0, 3)} ${d.getDate()} ${MONTHS[d.getMonth()].slice(0, 3)}`;
/** The dates of a weekly class that can be booked now, then the first one whose booking has not opened yet. */
function classDates(c, now) {
  const open = [], [h, m] = c.start.split(':');
  for (let day = now.getDate() + (c.day - (now.getDay() + 6) % 7 + 7) % 7; ; day += 7) {
    const at = new Date(now.getFullYear(), now.getMonth(), day, h, m), opens = new Date(at - c.ahead * 36e5);
    if (opens > now) return { open, next: { ...c, at, opens } };
    if (at > now) open.push({ ...c, at, opens });
  }
}
const partOfDay = c => c.start < '12' ? 'Morning' : c.start < '17' ? 'Afternoon' : 'Evening';
const FILTERS = [['name', 'Class', c => c.name], ['day', 'Day', c => DAYS[c.day], DAYS], ['time', 'Time', partOfDay, ['Morning', 'Afternoon', 'Evening']], ['who', 'Instructor', c => c.instructor]];
/** Every filter with the choices the timetable offers. A saved choice that has left the timetable is ignored. */
const classFilters = () => FILTERS.map(([key, title, of, order]) => {
  const found = new Set(S.classes.map(of).filter(Boolean)), options = order ? order.filter(o => found.has(o)) : [...found].sort((a, b) => a.localeCompare(b));
  return { key, title, of, options, on: options.filter(o => S.classFilter[key]?.includes(o)) };
});
/** What the "Gym Log Reminder" shortcut reads. */
const reminder = c => JSON.stringify({
  title: `Book ${c.name}, ${shortDay(c.at)} ${hm(c.at)}`, notes: [c.instructor, c.studio].filter(Boolean).join(', '),
  when: `${c.opens.getDate()} ${MONTHS[c.opens.getMonth()]} ${c.opens.getFullYear()} ${hm(c.opens)}` });
const shortcutLink = text => 'shortcuts://run-shortcut?name=Gym%20Log%20Reminder&input=text&text=' + encodeURIComponent(text);
function dayName(d, now) {
  const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1), day = localDay(d);
  return day === localDay(now) ? 'today' : day === localDay(tomorrow) ? 'tomorrow' : shortDay(d);
}
function classList() {
  const now = new Date(), filters = classFilters(), on = filters.flatMap(f => f.on);
  const list = S.classes.filter(c => filters.every(f => !f.on.length || f.on.includes(f.of(c)))).flatMap(c => { const d = classDates(c, now); return bookNow ? d.open : d.next; }).sort((a, b) => (bookNow ? 0 : a.opens - b.opens) || a.at - b.at || a.name.localeCompare(b.name));
  const count = `${list.length} class${list.length === 1 ? '' : 'es'}`; let heading = '';
  return `<div class="seg finder">${[[false, 'Opening soon'], [true, 'Book now']].map(([v, t]) => `<button data-a="c-view" data-v="${v ? 1 : ''}" aria-pressed="${bookNow === v}">${t}</button>`).join('')}</div>
    <div class="row finder"><p class="grow">${on.length ? `<b>${esc(on.join(', '))}</b>` : 'All classes'}</p>${on.length ? '<button class="txt" data-a="c-clear">Clear</button>' : ''}<button data-a="c-filters" aria-expanded="${filtering}">Filters</button></div>
    ${filtering ? `<div class="filters">${filters.filter(f => f.options.length).map(f => `<fieldset><legend>${f.title}</legend><div class="chips">${f.options.map(o =>
      `<button data-a="c-filter" data-k="${f.key}" data-v="${esc(o)}" aria-pressed="${f.on.includes(o)}">${esc(o)}</button>`).join('')}</div></fieldset>`).join('')}
      <button class="pri wide" data-a="c-filters">Show ${count}</button></div>` : ''}
    ${list.length ? '' : `<p class="mute">${on.length ? 'No classes match these filters.' : 'Nothing is open for booking right now.'}</p>`}
    ${list.map(c => { const h = bookNow ? dayName(c.at, now) : 'Booking opens ' + dayName(c.opens, now), first = h !== heading; heading = h;
      return `${first ? `<h2 class="opens">${h}</h2>` : ''}<div class="class"><div><b>${esc(c.name)}</b>${shortDay(c.at)}, ${hm(c.at)}${c.end ? ` to ${esc(c.end)}` : ''}<br><span class="mute">${bookNow ? esc(c.instructor) : `${c.instructor ? esc(c.instructor) + '. ' : ''}Opens at ${hm(c.opens)}.`}</span></div>
        ${bookNow ? '' : `<button data-a="remind" data-text="${esc(reminder(c))}" aria-label="Remind me to book ${esc(c.name)}, ${shortDay(c.at)} ${hm(c.at)}">Remind me</button>`}</div>`; }).join('')}`;
}
// Moves a class on to its next week when its booking opens while the list is on screen.
let classesShown = '';
setInterval(() => { if (tab === 'classes' && !document.hidden && views.classes() !== classesShown) render(); }, 15000);

/* ---------- screens ---------- */
/** The one measure a routine sets a target for. */
const targetOf = kind => ['d', 't', 'r'].find(m => KINDS[kind].includes(m));
function targetText(i) {
  const kind = kindOf(i.name), u = unitOf(i.name, kind), aim = targetOf(kind);
  const t = aim === 'd' ? i.distance && `${showDistance(i.distance, u)} ${u}` : aim === 't' ? i.time && span(i.time) : i.reps && reps(i.reps);
  return `${i.sets} set${+i.sets === 1 ? '' : 's'}${t ? ' of ' + t : ''}`;
}
/** The menus for what an exercise tracks and, for distance, short or long units. */
const tracksRow = (name, kind, unit, f, i) => `<label class="kind">Tracks ${kindSelect(kind, `data-f="${f}-kind" data-i="${i}" aria-label="What ${esc(name)} tracks"`)}${KINDS[kind].includes('d')
  ? `<select class="du" data-f="${f}-unit" data-i="${i}" aria-label="Distance unit for ${esc(name)}">${['m', 'km'].map(u => `<option value="${u}" ${u === unit ? 'selected' : ''}>${shownUnit(u)}</option>`).join('')}</select>` : ''}</label>`;
/** While a routine is being edited, each item carries its own copy of how it is measured. Saving applies it. */
const draftItem = i => ({ ...i, kind: kindOf(i.name), unit: metricUnit(i.name, kindOf(i.name)) });
const defaultTarget = kind => ({ reps: '', time: '', distance: '', ...{ r: { reps: 10 }, t: { time: 30 }, d: {} }[targetOf(kind)] });
const choice = (title, key, options) => `<fieldset><legend>${title}</legend><div class="seg">${options.map(([v, n]) =>
  `<button data-a="choose" data-k="${key}" data-v="${v}" aria-pressed="${S[key] === v}">${n}</button>`).join('')}</div></fieldset>`;
/** Solid mark: safely in the sheet. Hollow mark: only on this phone. */
const syncMark = synced => `<span class="sync ${synced ? 'in' : ''}">${synced ? 'In Google Sheet' : 'On this phone only'}</span>`;
function syncStatus() {
  const n = pending(), w = S.workouts.filter(x => x.dirty).length;
  const count = !S.conn && !S.workouts.length ? 'Workouts will be saved on this phone only.' : w ? `${w} workout${w > 1 ? 's' : ''} on this phone only.` : n ? `${n} other change${n > 1 ? 's' : ''} on this phone only.` : 'Everything is in your Google Sheet.';
  const why = !S.conn ? 'No Google Sheet connected.' : syncing ? 'Syncing now…' : syncError ? 'The last sync failed. See Settings.' : n && !navigator.onLine ? 'You are offline. It will sync when you reconnect.'
    : S.lastSync ? `Last synced ${new Date(S.lastSync).toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}.` : 'Not synced yet.';
  return `<div class="status ${S.conn && !n ? 'in' : ''}"><p><b>${count}</b><br><span class="mute">${esc(why)}</span></p>${!S.conn ? '<button data-a="tab" data-t="settings">Connect</button>' : n && !syncing ? '<button data-a="sync">Sync now</button>' : ''}</div>`;
}
const views = {
  workout() {
    if (S.active) return editor(S.active, false);
    const last = newest()[0];
    return `<header class="hero"><img src="gorilla.svg" alt=""><h1>Start a workout</h1></header><p class="mute">${last ? `Last: ${esc(last.name)}, ${niceDay(last.date)}` : 'Pick a routine or start empty.'}</p>
      ${S.routines.map((r, i) => `<button class="tap" data-a="start" data-i="${i}"><b>${esc(r.name)}</b><span class="mute">${esc(r.items.map(x => x.name).join(', '))}</span></button>`).join('')}
      <button class="pri wide" data-a="start">Start empty workout</button>`;
  },
  history() {
    if (S.edit) return editor(S.edit, true);
    const list = newest();
    return `<h1>History</h1>${syncStatus()}${S.sheetUrl ? `<a class="link" href="${esc(S.sheetUrl)}" target="_blank" rel="noopener">Open Google Sheet</a>` : ''}${list.length ? muscleCard('week') : '<div class="empty"><img src="gorilla-face.svg" alt=""><h2>Nothing logged yet</h2><p class="mute">Finished workouts appear here.</p></div>'}
      ${list.map(w => `<button class="tap" data-a="open" data-id="${esc(w.id)}"><b>${esc(w.name)}</b><span class="mute">${niceDay(w.date)}</span>${syncMark(!w.dirty)}
        ${w.exercises.map((x, k) => `${k ? '<br>' : ''}${esc(x.name)} <span class="mute">${esc(setsText(x.sets, x.kind, x.name))}</span>`).join('')}</button>`).join('')}`;
  },
  routines() {
    const r = routineEdit && routineEdit.r;
    if (!r) return `<h1>Routines</h1>${S.routinesRev ? syncStatus() : ''}${S.routines.map((x, i) => `<button class="tap" data-a="r-edit" data-i="${i}"><b>${esc(x.name)}</b><span class="mute">${esc(x.items.map(y => `${y.name}: ${targetText(y)}`).join(', '))}</span></button>`).join('')}
      <button class="pri wide" data-a="r-new">New routine</button>`;
    return `<h1>Edit routine</h1><label>Name<input data-f="r-name" value="${esc(r.name)}"></label>
      <div class="card">${r.items.map((x, i) => `<div class="item"><div class="row"><b class="grow">${esc(x.name)}</b><button class="txt bad" data-a="r-rm" data-i="${i}" aria-label="Remove ${esc(x.name)}">Remove</button></div>
        ${tracksRow(x.name, x.kind, x.unit, 'r', i)}
        <div class="fields">${field(x.sets, 'sets', 'Sets of ' + x.name, `data-f="r-sets" data-i="${i}"`)}${{
          d: () => field(showDistance(x.distance, shownUnit(x.unit)), shownUnit(x.unit), 'Target distance for ' + x.name, `data-f="r-dist" data-i="${i}"`, 'decimal'),
          t: () => timeFields(x.time, 'Target time for ' + x.name, `data-f="time" data-k="routine" data-i="${i}"`),
          r: () => field(x.reps, 'reps', 'Target reps for ' + x.name, `data-f="r-reps" data-i="${i}"`)
        }[targetOf(x.kind)]()}</div></div>`).join('')}
      <p class="mute">Changing what an exercise tracks applies everywhere you use it, once you save.</p>
      <button class="wide" data-a="pick">Add exercise</button></div>
      <button class="pri wide" data-a="r-save">Save routine</button><button class="wide" data-a="r-cancel">Cancel</button>
      ${routineEdit.i >= 0 ? '<button class="txt bad wide" data-a="r-del">Delete routine</button>' : ''}`;
  },
  classes() {
    const sheet = S.sheetUrl ? `<a class="link" href="${esc(S.sheetUrl)}" target="_blank" rel="noopener">Open Google Sheet</a>` : '';
    return '<h1>Classes</h1>' + (!S.conn ? '<p>Your class timetable comes from your Google Sheet.</p><button class="pri wide" data-a="tab" data-t="settings">Connect a sheet</button>'
      : !S.classes ? `<p>${S.lastSync ? 'Your sheet needs the latest script to show classes. Everything else works without it.' : 'Your timetable appears after the first sync.'}</p>${S.lastSync ? `<p class="mute">In Apps Script, replace the code with the latest Code.gs. Then choose Deploy, Manage deployments, Edit, New version, and sync again.</p>${sheet}` : ''}<button class="wide" data-a="sync">Sync now</button>`
      : `${S.classProblems.length ? `<div class="err">Not shown, from the Classes tab of your sheet:<br>${S.classProblems.map(esc).join('<br>')}</div>` : ''}${S.classes.length ? classList() : `<p>Fill in the Classes tab of your sheet, then sync.</p>${sheet}<button class="wide" data-a="sync">Sync now</button>`}`);
  },
  settings() {
    const n = pending();
    return `<h1>Settings</h1><div class="card"><h2>Google Sheet</h2>
      <p>${!S.conn ? 'Not connected. Workouts are stored on this phone only.' : syncing ? 'Syncing…' : n ? `${n} change${n > 1 ? 's' : ''} waiting to sync.` : 'Up to date.'}</p>
      ${S.lastSync ? `<p class="mute">Last synced ${esc(new Date(S.lastSync).toLocaleString())}</p>` : ''}${syncError ? `<p class="err">${esc(syncError)}</p>` : ''}
      <label>Connection code<input id="conn" type="password" autocomplete="off" autocapitalize="off" placeholder="Paste from the Setup tab" value="${esc(S.conn)}"></label>
      <button class="pri wide" data-a="connect">${S.conn ? 'Update connection' : 'Connect'}</button>
      ${S.conn ? `<button class="wide" data-a="sync" ${syncing ? 'disabled' : ''}>Sync now</button>` : ''}</div>
      <div class="card"><h2>Preferences</h2>
      ${choice('Appearance', 'theme', [['auto', 'Auto'], ['light', 'Light'], ['dark', 'Dark']])}
      <fieldset><legend>Rest between sets</legend>${timeFields(S.rest, 'Rest between sets', 'data-f="time" data-k="rest"')}<p class="mute">Set to 0 to turn the timer off.</p></fieldset></div>
      <div class="card"><h2>Units</h2>
      ${choice('Weight', 'unit', [['kg', 'kg'], ['lb', 'lb']])}
      ${choice('Distance', 'distance', [['metric', 'km and m'], ['imperial', 'mi and yd']])}
      ${choice('Time', 'time', [['min', 'min and sec'], ['sec', 'sec only']])}
      <p class="mute">Change these any time and your history converts too. Your sheet always stores kg, metres and seconds.</p></div>
      <button class="txt bad wide" data-a="erase">Erase this phone's data</button>
      <p class="version mute">Gym Log v${VERSION}</p>`;
  }
};
function editor(w, past) {
  return `<label class="first">Workout name<input data-f="w-name" value="${esc(w.name)}"></label>
    ${past ? `<label>Date<input type="date" data-f="w-date" value="${esc(w.date)}"></label>${muscleCard('edit')}` : `<p class="mute">Started ${new Date(w.startedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}. Tap a set number to mark a warm-up.</p>`}
    ${w.exercises.map((x, i) => {
      const prev = previous(x.name, w, x.kind), has = m => KINDS[x.kind].includes(m), du = unitOf(x.name, x.kind); let n = 0;
      return `<section class="card"><div class="row"><h2 class="grow">${esc(x.name)}</h2><button class="txt bad" data-a="x-rm" data-i="${i}" aria-label="Remove ${esc(x.name)}">Remove</button></div>
      ${tracksRow(x.name, x.kind, metricUnit(x.name, x.kind), 'x', i)}
      ${prev.length ? `<p class="mute">Last time: ${esc(setsText(prev, x.kind, x.name))}</p>` : ''}
      ${x.sets.map((s, j) => { const l = s.type === 'Warm-up' ? 'W' : ++n, at = `data-i="${i}" data-j="${j}"`, step = (m, box, by, unit) => s.done ? box : stepper(m, at, l)(box, by, unit);
        // A ticked set has no buttons, so a stray tap cannot change it. Its boxes can still be typed in.
        return `<div class="set ${s.done ? 'done' : 'open'}">
        <button data-a="s-type" ${at} aria-label="Set ${l}, ${s.type}. Tap to change type">${l}</button>
        <div class="fields ${!s.done && (has('t') || has('d')) && KINDS[x.kind].length > 1 ? 'two' : ''}">${has('w') ? step('w', field(showWeight(s.w), S.unit, `Weight in ${S.unit}, set ${l}`, `data-f="s-w" ${at}`, 'decimal'), S.unit === 'lb' ? 1 : .5, S.unit) : ''}${has('r') ? step('r', field(s.r, 'reps', `Reps, set ${l}`, `data-f="s-r" ${at}`), 1, 'rep') : ''}${has('d') ? step('d', field(showDistance(s.d, du), du, `Distance in ${du}, set ${l}`, `data-f="s-d" ${at}`, 'decimal'), du === 'km' || du === 'mi' ? 1 : 10, du) : ''}${has('t') ? timeFields(s.t, `Time, set ${l}`, `data-f="time" data-k="set" ${at}`, s.done ? undefined : stepper('t', at, l)) : ''}</div>
        <button class="tick" data-a="s-done" ${at} aria-pressed="${s.done}" aria-label="Set ${l} done">✓</button></div>`; }).join('')}
      <div class="row"><button class="txt" data-a="s-add" data-i="${i}">Add set</button>${x.sets.length > 1 ? `<button class="txt" data-a="s-rm" data-i="${i}">Remove last set</button>` : ''}</div>
      <input aria-label="Notes for ${esc(x.name)}" placeholder="Notes" data-f="x-notes" data-i="${i}" value="${esc(x.notes)}"></section>`;
    }).join('')}
    <button class="wide" data-a="pick">Add exercise</button>
    <button class="pri wide" data-a="${past ? 'e-save' : 'finish'}">${past ? 'Save changes' : 'Finish workout'}</button>
    ${past ? '<button class="wide" data-a="e-cancel">Cancel</button><button class="txt bad wide" data-a="e-del">Delete workout</button>' : '<button class="txt bad wide" data-a="discard">Discard workout</button>'}`;
}
const icon = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><path d="${d}"/></svg>`;
const icons = {
  workout: icon('M2 9v6M6 5v14M18 5v14M22 9v6M6 12h12'), history: icon('M12 3a9 9 0 1 1-9 9M3 5v7h7M12 7v6h5'),
  routines: icon('M4 4h16v16H4zM8 9h8M8 15h8'), classes: icon('M4 5h16v15H4zM4 10h16M8 2v5M16 2v5'), settings: icon('M3 7h9M18 7h3M12 3.5h6v7h-6zM3 17h3M12 17h9M6 13.5h6v7H6z')
};
function render() {
  $('#main').innerHTML = views[tab]();
  if (tab === 'classes') classesShown = views.classes();
  $('#nav').innerHTML = ['workout', 'history', 'routines', 'classes', 'settings'].map(t => `<button data-a="tab" data-t="${t}" ${t === tab ? 'aria-current="page"' : ''}>${icons[t]}${t[0].toUpperCase() + t.slice(1)}</button>`).join('');
}
let pickedMuscle; // chosen by hand for a new exercise, otherwise guessed from its name
function openPicker() {
  pickedMuscle = undefined;
  $('#picker').innerHTML = '<div class="row"><input class="grow" id="find" placeholder="Search or type a new exercise" aria-label="Search exercises"><button data-a="p-close">Close</button></div><div class="list"></div>';
  drawPicker(); $('#picker').showModal();
}
function drawPicker() {
  const q = $('#find').value.trim(), hit = S.exercises.filter(x => [x.name, x.group, self.Body ? Body.areaOf(x.group) : ''].some(t => t.toLowerCase().includes(q.toLowerCase())));
  const exact = S.exercises.some(x => x.name.toLowerCase() === q.toLowerCase());
  $('#picker .list').innerHTML = (q && !exact ? `<fieldset><legend>Add “${esc(q)}”. What does it track?</legend>${self.Body ? `<label class="kind">Main muscle <select id="muscle">${Body.worked(q).length ? '' : '<option value="">Not sure</option>'}${Body.muscles.map(m => `<option ${m === (pickedMuscle ?? Body.worked(q)[0]) ? 'selected' : ''}>${m}</option>`).join('')}</select></label><p class="mute" id="helps"></p>` : ''}${Object.keys(KINDS).map(k => `<button data-a="p-new" data-kind="${k}">${k}</button>`).join('')}</fieldset>` : '') +
    hit.map(x => `<button data-a="p-add" data-n="${esc(x.name)}">${esc(x.name)} <span class="mute">${esc([x.group, x.kind].filter(Boolean).join(' · '))}</span></button>`).join('');
  drawHelps();
}
/** Says which other muscles a new exercise will count towards. */
function drawHelps() {
  const main = $('#muscle'); if (!main) return;
  const help = Body.worked($('#find').value.trim(), main.value).slice(1);
  $('#helps').textContent = help.length ? `Also works: ${help.join(', ')}` : '';
}
function choose(name) {
  if (tab === 'routines') routineEdit.r.items.push(draftItem({ name, sets: 3, ...defaultTarget(kindOf(name)) }));
  else { const w = current(); w.exercises.push(makeExercise(name, w)); }
  $('#picker').close();
}

// Is set a better than set b? Mixed kinds only compare with sets that were at least as heavy or as far.
const beats = {
  'Weight and reps': (a, b) => oneRep(a) > oneRep(b), 'Reps only': (a, b) => +a.r > +b.r, 'Time only': (a, b) => +a.t > +b.t,
  'Weight and time': (a, b) => +b.w < +a.w || +a.t > +b.t, 'Distance only': (a, b) => +a.d > +b.d,
  'Weight and distance': (a, b) => +b.w < +a.w || +a.d > +b.d, 'Distance and time': (a, b) => +b.d < +a.d || +a.t < +b.t
};

/* ---------- actions ---------- */
const toTop = () => scrollTo(0, 0);
const act = {
  tab(d) { tab = d.t; filtering = false; toTop(); },
  remind(d) {
    // From the share menu the shortcut runs on top of this app. Its own link would switch to Shortcuts, with no way back.
    const direct = () => { location.href = shortcutLink(d.text); };
    if (!navigator.share) direct();
    else navigator.share({ text: d.text }).catch(e => { if (!['AbortError', 'InvalidStateError'].includes(e.name)) direct(); }); // closed, or already open
    return false;
  },
  'c-view'(d) { bookNow = !!d.v; },
  'c-filters'() { filtering = !filtering; toTop(); },
  'c-filter'(d) { const on = S.classFilter[d.k] || []; S.classFilter[d.k] = on.includes(d.v) ? on.filter(v => v !== d.v) : on.concat(d.v); },
  'c-clear'() { S.classFilter = {}; },
  start(d) { start(d.i === undefined ? null : S.routines[d.i]); toTop(); },
  pick() { openPicker(); return false; },
  'p-close'() { $('#picker').close(); return false; },
  'p-add'(d) { choose(d.n); },
  'p-new'(d) {
    const x = { name: $('#find').value.trim().replace(/"/g, ''), group: $('#muscle')?.value || '', kind: d.kind, unit: '' };
    if (!x.name) return;
    S.exercises.push(x); S.newExercises.push(x); choose(x.name);
  },
  'x-rm'(d) { const w = current(); if (!w.exercises[d.i].sets.some(s => s.done) || confirm(`Remove ${w.exercises[d.i].name} and its sets?`)) w.exercises.splice(d.i, 1); },
  's-type'(d) { const s = current().exercises[d.i].sets[d.j]; s.type = s.type === 'Warm-up' ? 'Working' : 'Warm-up'; },
  's-add'(d) {
    const x = current().exercises[d.i], l = x.sets[x.sets.length - 1] || {}, s = { id: uid(), type: 'Working', done: false };
    KINDS[x.kind].forEach(m => { s[m] = l[m] ?? ''; });
    x.sets.push(s);
  },
  's-rm'(d) { current().exercises[d.i].sets.pop(); },
  's-step'(d, button) {
    const x = current().exercises[d.i], s = x.sets[d.j], by = +d.by, row = button.closest('.set'), du = unitOf(x.name, x.kind);
    const now = d.m === 'w' ? showWeight(s.w) : d.m === 'd' ? showDistance(s.d, du) : s[d.m], next = round(+(now || 0) + by, 3);
    if (by < 0 && (now === '' || now == null)) return false;
    // Less than one whole minute, km or mile left: leave it alone rather than wipe it.
    if (next < 0 && (by === -60 || (d.m === 'd' && by === -1))) return false;
    const n = Math.max(0, next);
    s[d.m] = d.m === 'w' ? readWeight(n) : d.m === 'd' ? readDistance(n, du) : n;
    const parts = { w: () => [showWeight(s.w)], r: () => [s.r], d: () => [showDistance(s.d, du)], t: () => timeParts(s.t) }[d.m]();
    row.querySelectorAll(d.m === 't' ? '[data-f=time]' : `[data-f=s-${d.m}]`).forEach((box, k) => { box.value = parts[k]; });
    save(); return false;                                  // boxes updated in place, so quick repeated taps never miss
  },
  's-done'(d) {
    const w = current(), x = w.exercises[d.i], s = x.sets[d.j];
    if (s.done) { s.done = false; return; }
    const missing = KINDS[x.kind].find(m => m === 'w' ? s.w === '' : m === 'd' ? !(+s.d > 0) : !(+s[m] >= 1));
    if (missing) { toast({ w: 'Enter the weight first. For bodyweight, change Tracks to “Reps only” or “Time only”.', r: 'Enter the reps first', t: 'Enter the time first', d: 'Enter the distance first' }[missing]); return false; }
    if (!S.edit) {
      const past = S.workouts.concat(w).flatMap(o => o.exercises).filter(o => o.name === x.name && o.kind === x.kind).flatMap(o => o.sets).filter(o => o.done && o.type !== 'Warm-up');
      if (s.type !== 'Warm-up' && past.length && past.every(o => beats[x.kind](s, o))) toast(`New best: ${x.name}. Beast.`, true);
      startRest();
    }
    s.done = true;
    if (s.type !== 'Warm-up' && s.w !== undefined) x.sets.slice(+d.j + 1).forEach(n => { if (n.w === '' && !n.done) n.w = s.w; });
  },
  finish() {
    const w = S.active, all = w.exercises.reduce((n, x) => n + x.sets.length, 0), n = doneCount(w);
    if (!n) { toast('Tick at least one set, or discard the workout'); return false; }
    if (n < all && !confirm(`${all - n} set${all - n > 1 ? 's are' : ' is'} not ticked and won't be saved. Finish anyway?`)) return false;
    w.endedAt = new Date().toISOString(); store(w); S.active = null; restEnd = 0; keepAwake(); tab = 'history'; toTop();
    if (self.Body) celebrate(w); else toast('Workout saved');
    setTimeout(sync);
  },
  muscles(d) {
    show.setAttribute('aria-label', 'Muscles worked');
    show.innerHTML = `<div class="row"><h2 class="grow">${d.of === 'week' ? 'Last 7 days' : 'Muscles worked'}</h2><button data-a="show-close">Close</button></div>${musclesFull(d.of === 'week' ? lastWeek() : [S.edit])}<p class="mute">Solid means worked hardest. A set counts fully for the main muscle and half for the ones that help.</p>`;
    show.showModal(); return false;
  },
  'show-close'() { show.close(); return false; },
  discard() { if (!confirm('Discard this workout? It cannot be recovered.')) return false; S.active = null; restEnd = 0; keepAwake(); },
  open(d) { S.edit = clone(S.workouts.find(w => w.id === d.id)); toTop(); },
  'e-save'() {
    if (!doneCount(S.edit)) { toast('No ticked sets left. Delete the workout instead.'); return false; }
    store(S.edit); S.edit = null; toTop(); setTimeout(sync);
  },
  'e-cancel'() { S.edit = null; },
  'e-del'() {
    if (!confirm('Delete this workout from your phone and your sheet?')) return false;
    S.workouts = S.workouts.filter(w => w.id !== S.edit.id); S.deleted.push(S.edit.id); S.edit = null; toTop(); setTimeout(sync);
  },
  'r-edit'(d) { const r = clone(S.routines[d.i]); r.items = r.items.map(draftItem); routineEdit = { i: +d.i, r }; toTop(); },
  'r-new'() { routineEdit = { i: -1, r: { name: '', items: [] } }; toTop(); },
  'r-rm'(d) { routineEdit.r.items.splice(d.i, 1); },
  'r-cancel'() { routineEdit = null; },
  'r-save'() {
    const { i, r } = routineEdit; r.name = r.name.trim();
    if (!r.name || !r.items.length) { toast('Add a name and at least one exercise'); return false; }
    if (S.routines.some((x, k) => k !== i && x.name === r.name)) { toast('You already have a routine with that name'); return false; }
    r.items.forEach(x => { x.sets = Math.min(20, Math.max(1, Math.round(x.sets) || 3)); });
    r.items.forEach(x => {
      if (x.kind !== kindOf(x.name) || (KINDS[x.kind].includes('d') && x.unit !== metricUnit(x.name, x.kind))) remember(x.name, { kind: x.kind, unit: KINDS[x.kind].includes('d') ? x.unit : '' });
      delete x.kind; delete x.unit;
    });
    if (i < 0) S.routines.push(r); else S.routines[i] = r;
    S.routinesRev++; routineEdit = null; toTop(); setTimeout(sync);
  },
  'r-del'() { if (!confirm('Delete this routine?')) return false; S.routines.splice(routineEdit.i, 1); S.routinesRev++; routineEdit = null; setTimeout(sync); },
  connect() {
    const c = $('#conn').value.trim();
    if (!parseCode(c)) { toast('That code does not look right. Copy the whole of step 3 from the Setup tab.'); return false; }
    if (S.conn && c !== S.conn) {
      if (parseCode(c).url !== parseCode(S.conn).url && !confirm('This is a different sheet. The workouts on this phone will be added to it. If it belongs to someone else, cancel and erase this phone\'s data first.')) return false;
      S.workouts.forEach(w => { w.dirty = (w.dirty || 0) + 1; });
    }
    if (c !== S.conn) S.sheetUrl = '';
    S.conn = c; navigator.storage?.persist?.(); setTimeout(() => sync(true));
  },
  choose(d) { S[d.k] = d.v; if (d.k === 'theme') applyTheme(d.v); },
  sync() { sync(true); return false; },
  erase() {
    const n = pending();
    if (!confirm(`Erase everything on this phone? ${n ? `${n} change(s) NOT yet in a sheet will be lost.` : 'Your Google Sheet is not affected.'}`)) return false;
    S = { ...fresh(), theme: S.theme }; routineEdit = null; restEnd = 0; syncError = ''; keepAwake();
  },
  rest(d) { restEnd = +d.d ? restEnd + d.d * 1000 : 0; drawRest(); return false; }
};
document.addEventListener('click', e => {
  const b = e.target.closest('[data-a]');
  if (b && act[b.dataset.a](b.dataset, b) !== false) { save(); render(); }
});
function setKind(x, kind) {
  if (x.sets.some(s => s.done) && !confirm('The ticked sets will need checking and ticking again. Continue?')) return;
  x.kind = kind;
  x.sets.forEach(s => { s.done = false; ['w', 'r', 't', 'd'].forEach(m => { if (KINDS[kind].includes(m)) s[m] ??= ''; else delete s[m]; }); });
  const prev = previous(x.name, current(), kind);       // fill what is now blank from the last time it was tracked this way
  if (prev.length) x.sets.forEach((s, i) => KINDS[kind].forEach(m => { if (s[m] === '') s[m] = (prev[i] || prev[prev.length - 1])[m] ?? ''; }));
  if (S.edit) return; // correcting an old workout does not change the exercise from now on
  remember(x.name, { kind });
}
/** The same exercise can appear twice in a routine, so every copy changes together. */
function measureItem(name, change) {
  routineEdit.r.items.filter(x => x.name === name).forEach(x => {
    const aim = targetOf(x.kind); Object.assign(x, change);
    if (!change.kind) return;
    if (targetOf(x.kind) !== aim) Object.assign(x, defaultTarget(x.kind));
    x.unit = metricUnit(name, x.kind);
  });
}
/** Changes how an exercise is measured from now on, here and in the sheet. */
function remember(name, change) {
  const e = { group: '', kind: 'Weight and reps', unit: '', ...S.exercises.find(y => y.name === name), name, ...change };
  S.exercises = S.exercises.map(y => y.name === name ? e : y);
  if (!S.exercises.includes(e)) S.exercises.push(e);
  S.newExercises = S.newExercises.filter(y => y.name !== name).concat(e);
}
document.addEventListener('input', e => {
  const t = e.target, { f, i, j } = t.dataset;
  if (t.id === 'find') return drawPicker();
  if (t.id === 'muscle') { pickedMuscle = t.value; return drawHelps(); }
  if (!f) return;
  const w = current(), v = t.value;
  if (f === 's-w') w.exercises[i].sets[j].w = readWeight(v);
  else if (f === 's-d') w.exercises[i].sets[j].d = readDistance(v, unitOf(w.exercises[i].name, w.exercises[i].kind));
  else if (f === 'r-dist') { const x = routineEdit.r.items[i]; x.distance = readDistance(v, shownUnit(x.unit)); }
  else if (f === 'r-kind' || f === 'r-unit') { measureItem(routineEdit.r.items[i].name, f === 'r-kind' ? { kind: v } : { unit: v }); return render(); }
  else if (f === 'x-unit') { remember(w.exercises[i].name, { unit: v }); save(); return render(); }
  else if (f === 's-r') w.exercises[i].sets[j].r = num(v);
  else if (f === 'time') {
    const s = readTime(t), k = t.dataset.k;
    if (k === 'set') w.exercises[i].sets[j].t = s; else if (k === 'routine') routineEdit.r.items[i].time = s; else S.rest = s || 0;
  } else if (f === 'x-kind') { setKind(w.exercises[i], v); save(); return render(); }
  else if (f === 'x-notes') w.exercises[i].notes = v;
  else if (f === 'w-name') w.name = v;
  else if (f === 'w-date') { if (v) w.date = v; }
  else if (f === 'r-name') routineEdit.r.name = v;
  else if (f === 'r-sets') routineEdit.r.items[i].sets = num(v);
  else if (f === 'r-reps') routineEdit.r.items[i].reps = num(v);
  save();
});
addEventListener('online', () => sync());
addEventListener('offline', () => { if (tab === 'history' && !S.edit) render(); });
document.addEventListener('visibilitychange', () => { if (!document.hidden) { if (tab === 'classes') render(); keepAwake(); sync(); } });
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
render(); keepAwake(); sync();

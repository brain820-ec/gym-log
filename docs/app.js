'use strict';
const STORE = 'gymlog';
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const uid = () => crypto.randomUUID();
const clone = o => JSON.parse(JSON.stringify(o));
const num = v => { const t = String(v).trim().replace(',', '.'); return t === '' || !Number.isFinite(+t) || +t < 0 ? '' : +t; };
const localDay = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const niceDay = s => new Date(s + 'T12:00:00').toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
const clock = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
/** Accepts seconds, or minutes and seconds such as 1:30. */
const secs = v => { const m = /^\s*(\d+):([0-5]?\d)\s*$/.exec(v); return m ? m[1] * 60 + +m[2] : num(v); };
const span = t => t < 60 ? `${t}s` : clock(Math.round(t));
const isTimed = name => !!S.exercises.find(x => x.name === name)?.timed;
const setText = (s, timed) => timed ? `${s.w ? s.w + '×' : ''}${span(s.t)}` : `${s.w === '' ? 'BW' : s.w}×${s.r}`;
const oneRep = s => !(+s.r >= 1) ? 0 : +s.r === 1 ? +s.w : +s.w * (1 + s.r / 30);

const groups = {
  Chest: ['Bench Press', 'Incline Dumbbell Press', 'Cable Fly'], Shoulders: ['Overhead Press', 'Lateral Raise', 'Face Pull'],
  Back: ['Pull Up', 'Lat Pulldown', 'Barbell Row', 'Seated Cable Row', 'Deadlift'],
  Legs: ['Squat', 'Leg Press', 'Romanian Deadlift', 'Leg Curl', 'Leg Extension', 'Hip Thrust', 'Calf Raise'],
  Arms: ['Bicep Curl', 'Tricep Pushdown'], Core: ['Plank', 'Cable Crunch']
};
const rt = (name, ...items) => ({ name, items: items.map(([n, sets, reps]) => ({ name: n, sets, reps })) });
const fresh = () => ({
  v: 2, theme: 'auto', sheetVersion: 0, unit: 'kg', rest: 90, conn: '', lastSync: '', workouts: [], deleted: [], active: null, edit: null, newExercises: [], routinesRev: 0,
  exercises: Object.entries(groups).flatMap(([group, ns]) => ns.map(name => ({ name, group, timed: name === 'Plank' }))),
  routines: [
    rt('Push', ['Bench Press', 3, 8], ['Overhead Press', 3, 8], ['Lateral Raise', 3, 12], ['Tricep Pushdown', 3, 12]),
    rt('Pull', ['Lat Pulldown', 3, 10], ['Barbell Row', 3, 8], ['Face Pull', 3, 15], ['Bicep Curl', 3, 12]),
    rt('Legs', ['Squat', 3, 8], ['Romanian Deadlift', 3, 10], ['Leg Curl', 3, 12], ['Calf Raise', 3, 15])]
});

let S = fresh();
try {
  const saved = JSON.parse(localStorage.getItem(STORE) || 'null');
  if (saved) {
    S = { ...S, ...saved, v: 2 };
    if (!saved.v) S.exercises.forEach(x => { if (x.name === 'Plank') x.timed = true; }); // saved before timed exercises existed
  }
} catch { /* unreadable: start clean */ }
let tab = 'workout', routineEdit = null, restEnd = 0, syncing = false, syncError = '', audio, wake, toastTimer;

function save() {
  try { localStorage.setItem(STORE, JSON.stringify(S)); }
  catch { toast('This phone is out of storage. Your last change was not saved.'); }
}
function toast(m) {
  $('#toast').textContent = m; $('#toast').classList.add('on');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => $('#toast').classList.remove('on'), 3500);
}

/* ---------- workouts ---------- */
const current = () => S.edit || S.active;
const newest = () => [...S.workouts].sort((a, b) => (b.date + b.startedAt).localeCompare(a.date + a.startedAt));
function previous(name, w, timed) {
  for (const old of newest()) {
    if (old.id === w.id || old.unit !== w.unit || old.date + old.startedAt > w.date + w.startedAt) continue;
    const sets = old.exercises.filter(x => x.name === name && !!x.timed === timed).flatMap(x => x.sets).filter(s => s.type !== 'Warm-up');
    if (sets.length) return sets;
  }
  return [];
}
function makeExercise(name, w, sets, reps) {
  const timed = isTimed(name), prev = previous(name, w, timed), n = sets || prev.length || 3;
  return { name, notes: '', ...(timed && { timed }), sets: Array.from({ length: n }, (_, i) => {
    const p = prev[i] || prev[prev.length - 1] || {};
    return { id: uid(), type: 'Working', w: p.w ?? '', ...(timed ? { r: '', t: p.t ?? reps ?? '' } : { r: p.r ?? reps ?? '' }), done: false };
  }) };
}
function start(r) {
  const now = new Date();
  const w = { id: uid(), name: r ? r.name : 'Workout', date: localDay(now), startedAt: now.toISOString(), endedAt: '', unit: S.unit, exercises: [] };
  if (r) w.exercises = r.items.map(i => makeExercise(i.name, w, i.sets, i.reps));
  S.active = w; keepAwake();
}
/** Keeps only ticked sets and queues the workout for the sheet. */
function store(w) {
  const old = S.workouts.find(x => x.id === w.id);
  w.exercises.forEach(x => { x.sets = x.sets.filter(s => s.done); x.sets.forEach(s => { if (x.timed) s.r = ''; else delete s.t; }); });
  w.exercises = w.exercises.filter(x => x.sets.length);
  w.name = w.name.trim() || 'Workout';
  w.dirty = ((old && old.dirty) || 0) + 1;
  S.workouts = S.workouts.filter(x => x.id !== w.id).concat(w);
}
const doneCount = w => w.exercises.reduce((n, x) => n + x.sets.filter(s => s.done).length, 0);
const pending = () => S.workouts.filter(w => w.dirty).length + S.deleted.length + S.newExercises.length + (S.routinesRev ? 1 : 0);

/* ---------- sync ---------- */
const hasTime = w => w.exercises.some(x => x.timed);
const OLD_SHEET = 'Your sheet needs the updated script before timed exercises can sync. They are safe on this phone until then.';
function parseCode(c) {
  const m = /^(https:\/\/script\.google\.com\/\S+\/exec)#(\w{20,})$/.exec(c.trim());
  return m && { url: m[1], key: m[2] };
}
async function sync(manual) {
  const c = parseCode(S.conn);
  if (!c || syncing) return;
  if (!navigator.onLine) { if (manual) toast('You are offline. It will sync when you reconnect.'); return; }
  syncing = true; syncError = ''; if (tab === 'settings') render();
  const sent = { conn: S.conn, rev: S.routinesRev, deleted: [...S.deleted], // A sheet on the old script would drop the times, so hold those back until it reports the new version.
    ex: clone(S.newExercises.filter(x => S.sheetVersion >= 2 || !x.timed)), w: clone(S.workouts.filter(w => w.dirty && (S.sheetVersion >= 2 || !hasTime(w)))) };
  let again = false;
  try {
    let j;
    try {
      // text/plain avoids a cross-origin preflight, which Apps Script cannot answer.
      const res = await fetch(c.url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, signal: AbortSignal.timeout(45000),
        body: JSON.stringify({ key: c.key, deleted: sent.deleted, newExercises: sent.ex, workouts: sent.w.map(({ dirty, ...w }) => w), routines: sent.rev ? S.routines : null }) });
      j = await res.json();
    } catch { throw new Error('Could not reach your sheet. If this keeps happening, check that the deployment allows access to "Anyone".'); }
    if (!j.ok) throw new Error(j.error || 'The sheet refused the sync.');
    if (S.conn === sent.conn) {
      const revs = new Map(sent.w.map(w => [w.id, w.dirty]));
      S.deleted = S.deleted.filter(id => !sent.deleted.includes(id));
      // Anything changed on the phone while the sync was running stays queued.
      const keep = S.workouts.filter(w => w.dirty && w.dirty !== revs.get(w.id));
      const skip = new Set([...S.deleted, ...keep.map(w => w.id)]);
      S.workouts = j.workouts.filter(w => !skip.has(w.id)).concat(keep);
      S.newExercises = S.newExercises.filter(x => !sent.ex.some(y => y.name === x.name && y.timed === x.timed));
      const old = new Map(S.exercises.map(x => [x.name, x.timed])), waiting = new Set(S.newExercises.map(x => x.name));
      S.exercises = j.exercises.map(x => ({ ...x, timed: x.timed ?? !!old.get(x.name) })).filter(x => !waiting.has(x.name)).concat(S.newExercises);
      again = (j.version || 1) >= 2 && S.sheetVersion < 2 && (S.newExercises.length > 0 || S.workouts.some(w => w.dirty));
      S.sheetVersion = j.version || 1;
      if (S.sheetVersion < 2 && (S.newExercises.some(x => x.timed) || S.workouts.some(w => w.dirty && hasTime(w)))) syncError = OLD_SHEET;
      if (S.routinesRev === sent.rev) { S.routinesRev = 0; S.routines = j.routines; }
      S.lastSync = new Date().toISOString();
      save();
      if (manual && !again) toast(syncError || 'Synced with your sheet');
    }
  } catch (e) { syncError = e.message; if (manual) toast(e.message); }
  syncing = false;
  if (again) return sync(manual);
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
  restEnd = Date.now() + S.rest * 1000; drawRest();
}
function drawRest() {
  const el = $('#rest'), left = Math.ceil((restEnd - Date.now()) / 1000);
  if (restEnd && left <= 0) { restEnd = 0; beep(); navigator.vibrate?.([200, 100, 200]); toast('Rest over. Next set!'); }
  if (!restEnd) { el.hidden = true; el.innerHTML = ''; return; }
  if (el.hidden) { el.hidden = false; el.innerHTML = '<button data-a="rest" data-d="-15">−15s</button><b role="timer"></b><button data-a="rest" data-d="15">+15s</button><button data-a="rest" data-d="0">Skip</button>'; }
  el.querySelector('b').textContent = clock(left);
}
setInterval(drawRest, 250);
async function keepAwake() {
  if (S.active && !document.hidden) { try { wake = await navigator.wakeLock?.request('screen'); } catch { /* unsupported or low battery */ } }
  else { wake?.release().catch(() => {}); wake = null; }
}

/* ---------- screens ---------- */
const views = {
  workout() {
    if (S.active) return editor(S.active, false);
    const last = newest()[0];
    return `<header><img src="logo.svg" alt="">Gym Log</header><h1>Start a workout</h1><p class="mute">${last ? `Last: ${esc(last.name)}, ${niceDay(last.date)}` : 'Pick a routine or start empty.'}</p>
      ${S.routines.map((r, i) => `<button class="card tap" data-a="start" data-i="${i}"><b>${esc(r.name)}</b><span class="mute">${esc(r.items.map(x => x.name).join(', '))}</span></button>`).join('')}
      <button class="pri wide" data-a="start">Start empty workout</button>`;
  },
  history() {
    if (S.edit) return editor(S.edit, true);
    const list = newest();
    return `<h1>History</h1>${list.length ? '' : '<p class="mute">Finished workouts appear here.</p>'}
      ${list.map(w => `<button class="card tap" data-a="open" data-id="${esc(w.id)}"><b>${esc(w.name)}</b><span class="mute">${niceDay(w.date)}${w.dirty && S.conn ? ' · waiting to sync' : ''}</span>
        ${w.exercises.map(x => `<br>${esc(x.name)} <span class="mute">${esc(x.sets.map(s => setText(s, x.timed)).join(', '))}</span>`).join('')}</button>`).join('')}`;
  },
  routines() {
    const r = routineEdit && routineEdit.r;
    if (!r) return `<h1>Routines</h1>${S.routines.map((x, i) => `<button class="card tap" data-a="r-edit" data-i="${i}"><b>${esc(x.name)}</b><span class="mute">${esc(x.items.map(y => `${y.name} ${y.sets}×${y.reps ? (isTimed(y.name) ? span(y.reps) : y.reps) : '?'}`).join(', '))}</span></button>`).join('')}
      <button class="pri wide" data-a="r-new">New routine</button>`;
    return `<h1>Edit routine</h1><label>Name<input data-f="r-name" value="${esc(r.name)}"></label>
      <div class="card"><div class="item mute"><span>Exercise</span><span>Sets</span><span>Reps or secs</span><span></span></div>
      ${r.items.map((x, i) => `<div class="item"><span>${esc(x.name)}</span><input inputmode="numeric" aria-label="Sets of ${esc(x.name)}" data-f="r-sets" data-i="${i}" value="${esc(x.sets)}">
        <input inputmode="numeric" aria-label="${isTimed(x.name) ? 'Seconds' : 'Reps'} of ${esc(x.name)}" data-f="r-reps" data-i="${i}" value="${esc(x.reps)}"><button data-a="r-rm" data-i="${i}" aria-label="Remove ${esc(x.name)}">✕</button></div>`).join('')}
      <button class="wide" data-a="pick">Add exercise</button></div>
      <button class="pri wide" data-a="r-save">Save routine</button><button class="wide" data-a="r-cancel">Cancel</button>
      ${routineEdit.i >= 0 ? '<button class="txt bad wide" data-a="r-del">Delete routine</button>' : ''}`;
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
      <fieldset><legend>Appearance</legend><div class="seg">${[['auto', 'Auto'], ['light', 'Light'], ['dark', 'Dark']].map(([t, n]) => `<button data-a="theme" data-t="${t}" aria-pressed="${S.theme === t}">${n}</button>`).join('')}</div></fieldset>
      <label>Weight unit<select data-f="unit">${['kg', 'lb'].map(u => `<option ${S.unit === u ? 'selected' : ''}>${u}</option>`).join('')}</select></label>
      <label>Rest between sets, in seconds (0 turns it off)<input inputmode="numeric" data-f="rest" value="${esc(S.rest)}"></label></div>
      <button class="txt bad wide" data-a="erase">Erase this phone's data</button>`;
  }
};
function editor(w, past) {
  return `<label class="first">Workout name<input data-f="w-name" value="${esc(w.name)}"></label>
    ${past ? `<label>Date<input type="date" data-f="w-date" value="${esc(w.date)}"></label>` : `<p class="mute">Started ${new Date(w.startedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}. Tap a set number to mark a warm-up.</p>`}
    ${w.exercises.map((x, i) => {
      const prev = previous(x.name, w, !!x.timed); let n = 0;
      return `<section class="card"><div class="row"><h2 class="grow">${esc(x.name)}</h2><button class="txt bad" data-a="x-rm" data-i="${i}" aria-label="Remove ${esc(x.name)}">Remove</button></div>
      ${prev.length ? `<p class="mute">Last time: ${esc(prev.map(s => setText(s, x.timed)).join(', '))}</p>` : ''}
      <div class="set head"><span>Set</span><span>${x.timed ? 'Added ' : ''}${esc(w.unit)}</span><span>${x.timed ? 'Seconds' : 'Reps'}</span><span>Done</span></div>
      ${x.sets.map((s, j) => { const l = s.type === 'Warm-up' ? 'W' : ++n; return `<div class="set ${s.done ? 'done' : ''}">
        <button data-a="s-type" data-i="${i}" data-j="${j}" aria-label="Set ${l}, ${s.type}. Tap to change type">${l}</button>
        <input inputmode="decimal" aria-label="Weight, set ${l}" data-f="s-w" data-i="${i}" data-j="${j}" value="${esc(s.w)}">
        <input inputmode="numeric" aria-label="${x.timed ? 'Seconds' : 'Reps'}, set ${l}" data-f="${x.timed ? 's-t' : 's-r'}" data-i="${i}" data-j="${j}" value="${esc(x.timed ? s.t : s.r)}">
        <button class="tick" data-a="s-done" data-i="${i}" data-j="${j}" aria-pressed="${s.done}" aria-label="Set ${l} done">✓</button></div>`; }).join('')}
      <div class="row"><button class="txt" data-a="s-add" data-i="${i}">Add set</button>${x.sets.length > 1 ? `<button class="txt" data-a="s-rm" data-i="${i}">Remove last set</button>` : ''}</div>
      <input aria-label="Notes for ${esc(x.name)}" placeholder="Notes" data-f="x-notes" data-i="${i}" value="${esc(x.notes)}">
      <button class="txt" data-a="x-timed" data-i="${i}">${x.timed ? 'Measure in reps instead' : 'Measure in time instead'}</button></section>`;
    }).join('')}
    <button class="wide" data-a="pick">Add exercise</button>
    <button class="pri wide" data-a="${past ? 'e-save' : 'finish'}">${past ? 'Save changes' : 'Finish workout'}</button>
    ${past ? '<button class="wide" data-a="e-cancel">Cancel</button><button class="txt bad wide" data-a="e-del">Delete workout</button>' : '<button class="txt bad wide" data-a="discard">Discard workout</button>'}`;
}
function render() {
  $('#main').innerHTML = views[tab]();
  $('#nav').innerHTML = ['workout', 'history', 'routines', 'settings'].map(t => `<button data-a="tab" data-t="${t}" ${t === tab ? 'aria-current="page"' : ''}>${t[0].toUpperCase() + t.slice(1)}</button>`).join('');
}
function openPicker() {
  $('#picker').innerHTML = '<div class="row"><input class="grow" id="find" placeholder="Search or type a new exercise" aria-label="Search exercises"><button data-a="p-close">Close</button></div><div class="list"></div>';
  drawPicker(); $('#picker').showModal();
}
function drawPicker() {
  const q = $('#find').value.trim(), hit = S.exercises.filter(x => (x.name + ' ' + x.group).toLowerCase().includes(q.toLowerCase()));
  const exact = S.exercises.some(x => x.name.toLowerCase() === q.toLowerCase());
  $('#picker .list').innerHTML = (q && !exact ? '<button class="pri" data-a="p-new">Add “' + esc(q) + '”</button><button data-a="p-new" data-timed="1">Add “' + esc(q) + '” as a timed exercise</button>' : '') +
    hit.map(x => `<button data-a="p-add" data-n="${esc(x.name)}">${esc(x.name)} <span class="mute">${esc(x.group)}</span></button>`).join('');
}
function choose(name) {
  if (tab === 'routines') routineEdit.r.items.push({ name, sets: 3, reps: isTimed(name) ? 30 : 10 });
  else { const w = current(); w.exercises.push(makeExercise(name, w)); }
  $('#picker').close();
}

/* ---------- actions ---------- */
const toTop = () => scrollTo(0, 0);
const act = {
  tab(d) { tab = d.t; toTop(); },
  start(d) { start(d.i === undefined ? null : S.routines[d.i]); toTop(); },
  pick() { openPicker(); return false; },
  'p-close'() { $('#picker').close(); return false; },
  'p-add'(d) { choose(d.n); },
  'p-new'(d) {
    const x = { name: $('#find').value.trim().replace(/"/g, ''), group: '', timed: !!d.timed };
    if (!x.name) return;
    S.exercises.push(x); S.newExercises.push(x); choose(x.name);
  },
  'x-rm'(d) { const w = current(); if (!w.exercises[d.i].sets.some(s => s.done) || confirm(`Remove ${w.exercises[d.i].name} and its sets?`)) w.exercises.splice(d.i, 1); },
  'x-timed'(d) {
    const x = current().exercises[d.i], timed = !x.timed;
    if (x.sets.some(s => s.done) && !confirm('The ticked sets will need re-entering. Continue?')) return false;
    x.timed = timed; x.sets.forEach(s => { s.done = false; if (timed) s.t ??= ''; });
    // Remember the choice for this exercise from now on.
    const e = { group: '', ...S.exercises.find(y => y.name === x.name), name: x.name, timed };
    S.exercises = S.exercises.filter(y => y.name !== x.name).concat(e);
    S.newExercises = S.newExercises.filter(y => y.name !== x.name).concat(e);
  },
  's-type'(d) { const s = current().exercises[d.i].sets[d.j]; s.type = s.type === 'Warm-up' ? 'Working' : 'Warm-up'; },
  's-add'(d) { const x = current().exercises[d.i], l = x.sets[x.sets.length - 1]; x.sets.push({ id: uid(), type: 'Working', w: l?.w ?? '', r: l?.r ?? '', ...(x.timed && { t: l?.t ?? '' }), done: false }); },
  's-rm'(d) { current().exercises[d.i].sets.pop(); },
  's-done'(d) {
    const w = current(), x = w.exercises[d.i], s = x.sets[d.j];
    if (s.done) { s.done = false; return; }
    if (!(+(x.timed ? s.t : s.r) >= 1)) { toast(x.timed ? 'Enter the time first' : 'Enter the reps first'); return false; }
    if (!S.edit) {
      const past = S.workouts.filter(o => o.unit === w.unit).concat(w).flatMap(o => o.exercises).filter(o => o.name === x.name && !!o.timed === !!x.timed).flatMap(o => o.sets).filter(o => o.done && o.type !== 'Warm-up');
      const score = o => x.timed ? (+o.w >= +s.w ? +o.t : 0) : oneRep(o); // a longer hold only counts against equal or heavier ones
      if (s.type !== 'Warm-up' && past.length && score(s) > Math.max(...past.map(score))) toast(`New best for ${x.name}!`);
      startRest();
    }
    s.done = true;
    if (s.type !== 'Warm-up') x.sets.slice(+d.j + 1).forEach(n => { if (n.w === '' && !n.done) n.w = s.w; });
  },
  finish() {
    const w = S.active, all = w.exercises.reduce((n, x) => n + x.sets.length, 0), n = doneCount(w);
    if (!n) { toast('Tick at least one set, or discard the workout'); return false; }
    if (n < all && !confirm(`${all - n} set${all - n > 1 ? 's are' : ' is'} not ticked and won't be saved. Finish anyway?`)) return false;
    w.endedAt = new Date().toISOString(); store(w); S.active = null; restEnd = 0; keepAwake(); tab = 'history'; toTop();
    toast('Workout saved'); setTimeout(sync);
  },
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
  'r-edit'(d) { routineEdit = { i: +d.i, r: clone(S.routines[d.i]) }; toTop(); },
  'r-new'() { routineEdit = { i: -1, r: { name: '', items: [] } }; toTop(); },
  'r-rm'(d) { routineEdit.r.items.splice(d.i, 1); },
  'r-cancel'() { routineEdit = null; },
  'r-save'() {
    const { i, r } = routineEdit; r.name = r.name.trim();
    if (!r.name || !r.items.length) { toast('Add a name and at least one exercise'); return false; }
    if (S.routines.some((x, k) => k !== i && x.name === r.name)) { toast('You already have a routine with that name'); return false; }
    r.items.forEach(x => { x.sets = Math.min(20, Math.max(1, Math.round(x.sets) || 3)); });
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
    S.conn = c; S.sheetVersion = 0; navigator.storage?.persist?.(); setTimeout(() => sync(true));
  },
  theme(d) { S.theme = d.t; applyTheme(d.t); },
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
  if (b && act[b.dataset.a](b.dataset) !== false) { save(); render(); }
});
document.addEventListener('input', e => {
  const t = e.target, { f, i, j } = t.dataset;
  if (t.id === 'find') return drawPicker();
  if (!f) return;
  const w = current(), v = t.value;
  if (f === 's-w') w.exercises[i].sets[j].w = num(v);
  else if (f === 's-r') w.exercises[i].sets[j].r = num(v);
  else if (f === 's-t') w.exercises[i].sets[j].t = secs(v);
  else if (f === 'x-notes') w.exercises[i].notes = v;
  else if (f === 'w-name') w.name = v;
  else if (f === 'w-date') { if (v) w.date = v; }
  else if (f === 'r-name') routineEdit.r.name = v;
  else if (f === 'r-sets') routineEdit.r.items[i].sets = num(v);
  else if (f === 'r-reps') routineEdit.r.items[i].reps = num(v);
  else if (f === 'unit') S.unit = v;
  else if (f === 'rest') S.rest = num(v) || 0;
  save();
});
addEventListener('online', () => sync());
document.addEventListener('visibilitychange', () => { if (!document.hidden) { keepAwake(); sync(); } });
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
render(); keepAwake(); sync();

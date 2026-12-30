'use strict';
// The body map and the finishing animation. app.js loads this file and carries on without it if it is missing.
(() => {
/* ---------- drawing: the right half of each figure, mirrored for the left ---------- */
const skin='M100 12C116 12 124 24 123 42C127 42 127 52 122 56C120 66 116 72 113 75L113 86C118 95 132 98 144 102C160 106 167 118 168 134C172 150 173 162 176 176C183 192 189 208 192 226C199 234 201 248 197 260C194 266 188 264 186 257C182 248 180 238 180 230C171 214 163 200 157 184C153 172 150 160 149 150C149 168 142 186 139 204C141 218 147 230 149 246C152 272 149 300 142 326C147 346 147 366 141 388C138 404 136 416 136 428C141 436 147 442 145 448L119 448C118 436 120 424 119 412C116 390 113 368 115 346C116 338 114 330 113 322C108 296 104 272 102 252L100 250';
const delt='M145 105C158 107 165 118 165 134C159 136 153 134 150 130C151 120 149 112 145 105Z',upper='M151 135C156 139 162 139 166 138C170 152 171 164 171 174C165 179 160 175 157 168C153 158 150 148 151 135Z',fore='M160 178C164 182 170 182 174 179C181 194 187 208 189 224L182 227C174 212 164 196 160 178Z';
const front={Traps:['M115 86C119 94 130 98 141 102L116 101Z'],Chest:['M102 108C116 103 130 104 142 109C148 120 148 134 140 141C128 149 112 148 102 140Z'],Shoulders:[delt],Biceps:[upper],Forearms:[fore],
 Abs:['M102 145C108 149 114 151 120 152L120 166L102 166Z','M102 169H120V184H102Z','M102 187H120L119 204H102Z','M102 207H119C118 224 110 238 102 246Z','M124 153C132 152 140 148 145 145C145 164 139 184 136 204C137 214 140 220 143 230C134 226 126 218 123 208Z'],
 Quads:['M145 238C149 262 147 292 139 319C134 316 131 308 130 298C133 276 138 256 145 238Z','M140 234C134 256 128 278 127 301C122 304 117 296 114 284C112 262 119 246 140 234Z','M112 290C116 301 121 307 127 306C128 316 126 325 120 325C115 316 113 304 112 290Z'],
 Adductors:['M104 252C110 249 117 243 124 237C115 249 110 264 111 280C107 272 105 262 104 252Z'],Calves:['M140 334C144 350 144 370 137 392C133 376 134 352 140 334Z','M118 338C115 356 117 376 122 396C126 378 125 354 118 338Z']};
const back={Traps:['M102 78L111 80C113 94 126 100 141 104C131 111 121 121 115 134C110 150 106 162 102 172Z'],Shoulders:[delt],'Upper back':['M122 128C128 117 135 111 143 108C148 115 149 126 147 141C138 139 128 135 122 128Z'],Triceps:['M151 135C154 138 157 139 159 139C162 152 163 164 163 176C160 174 158 171 157 168C153 158 150 148 151 135Z','M162 139L166 138C170 152 171 164 171 174C170 176 168 177 166 177C166 164 165 152 162 139Z'],Forearms:[fore],
 Lats:['M119 133C128 140 138 143 147 145C147 166 141 186 137 202C128 200 118 194 112 186C108 181 105 177 105 174C110 164 114 148 119 133Z'],'Lower back':['M102 179C106 187 114 197 124 203C121 212 112 218 102 225Z'],
 Glutes:['M102 231C110 219 126 210 138 208C146 224 151 240 146 255C136 267 116 267 103 254Z'],Hamstrings:['M146 262C149 284 145 304 139 325C133 316 130 296 130 268C136 267 142 265 146 262Z','M126 269C127 290 126 310 121 326C115 312 108 288 105 262C112 266 119 269 126 269Z'],
 Calves:['M140 332C146 350 145 368 139 384C132 380 130 360 131 338Z','M128 338C129 362 127 380 121 387C115 372 114 352 117 334Z']};
const areas = { Chest: ['Chest'], Back: ['Lats', 'Upper back', 'Traps', 'Lower back'], Shoulders: ['Shoulders'], Arms: ['Biceps', 'Triceps', 'Forearms'], Core: ['Abs'],
  Legs: ['Quads', 'Hamstrings', 'Glutes', 'Calves', 'Adductors'] };
const muscles = Object.values(areas).flat();
const half = (parts, level) => `<path class="skin" d="${skin}"/>` + Object.entries(parts).map(([n, ds]) => ds.map(d => `<path class="m l${level[n] || 0}" data-n="${n}" d="${d}"/>`).join('')).join('');
const figure = (parts, level, label) => { const h = half(parts, level); return `<svg viewBox="-4 6 208 448" role="img" aria-label="${label}">${h}<g transform="translate(200 0) scale(-1 1)">${h}</g></svg>`; };

/* ---------- which muscles an exercise works: the first is the main one, the rest help ---------- */
const known = {
  'Bench Press': ['Chest', 'Triceps', 'Shoulders'], 'Incline Dumbbell Press': ['Chest', 'Shoulders', 'Triceps'], 'Cable Fly': ['Chest', 'Shoulders'],
  'Overhead Press': ['Shoulders', 'Triceps', 'Traps'], 'Lateral Raise': ['Shoulders', 'Traps'], 'Face Pull': ['Upper back', 'Shoulders', 'Traps'],
  'Pull Up': ['Lats', 'Biceps', 'Upper back', 'Forearms'], 'Lat Pulldown': ['Lats', 'Biceps', 'Upper back'], 'Barbell Row': ['Upper back', 'Lats', 'Biceps', 'Lower back'],
  'Seated Cable Row': ['Upper back', 'Lats', 'Biceps'], Deadlift: ['Glutes', 'Lower back', 'Hamstrings', 'Traps', 'Quads', 'Forearms'],
  Squat: ['Quads', 'Glutes', 'Adductors', 'Lower back'], 'Leg Press': ['Quads', 'Glutes', 'Adductors'], 'Romanian Deadlift': ['Hamstrings', 'Glutes', 'Lower back'],
  'Leg Curl': ['Hamstrings', 'Calves'], 'Leg Extension': ['Quads'], 'Hip Thrust': ['Glutes', 'Hamstrings'], 'Calf Raise': ['Calves'],
  'Bicep Curl': ['Biceps', 'Forearms'], 'Tricep Pushdown': ['Triceps'], Plank: ['Abs', 'Shoulders'], 'Cable Crunch': ['Abs'],
  'Treadmill Run': ['Quads', 'Calves', 'Hamstrings', 'Glutes'], 'Exercise Bike': ['Quads', 'Hamstrings', 'Glutes', 'Calves'],
  'Rowing Machine': ['Quads', 'Upper back', 'Lats', 'Biceps', 'Hamstrings'], 'Farmers Carry': ['Forearms', 'Traps', 'Abs']
};
// For exercises people add themselves. The first match wins, so the more specific names come first.
const guesses = [
  [/leg curl|hamstring|nordic|good ?morning/, 'Leg Curl'], [/leg ext/, 'Leg Extension'], [/calf|calves/, 'Calf Raise'], [/hip thrust|glute|bridge|kickback(?!.*tri)/, 'Hip Thrust'],
  [/romanian|\brdl\b|stiff/, 'Romanian Deadlift'], [/deadlift/, 'Deadlift'], [/squat|lunge|leg press|step.?up|sled/, 'Squat'], [/adductor/, ['Adductors']],
  [/\bdelts?\b|lateral|side raise|front raise|upright row/, 'Lateral Raise'], [/tricep|skull|push.?down|close.?grip/, 'Tricep Pushdown'], [/incline/, 'Incline Dumbbell Press'], [/\bfly|flye|pec/, 'Cable Fly'], [/overhead|shoulder|military|arnold/, 'Overhead Press'],
  [/bench|chest|push.?up|press.?up|\bdips?\b/, 'Bench Press'], [/shrug/, ['Traps', 'Forearms']],
  [/pull.?down/, 'Lat Pulldown'], [/pull.?up|chin.?up/, 'Pull Up'], [/face pull/, 'Face Pull'], [/\browing|\berg\b/, 'Rowing Machine'], [/\brows?\b/, 'Barbell Row'],
  [/wrist|forearm|grip/, ['Forearms']], [/curl/, 'Bicep Curl'], [/back ext|hyperext/, ['Lower back', 'Glutes', 'Hamstrings']],
  [/plank|crunch|sit.?up|\babs?\b|core|(leg|knee) raise|twist|hollow/, 'Plank'], [/bike|cycl|spin/, 'Exercise Bike'], [/\brun|treadmill|jog|sprint|walk|stair|elliptical|cross.?trainer/, 'Treadmill Run'], [/carry/, 'Farmers Carry']
];
const guess = name => { const g = guesses.find(([re]) => re.test(name.toLowerCase())); return !g ? [] : Array.isArray(g[1]) ? g[1] : known[g[1]]; };
// Every sheet starts with "Shoulders" beside Face Pull, so there it is the broad group and not someone's correction.
const starting = { 'Face Pull': 'shoulders' };
/** The main muscle, then the ones that help. A muscle named in the sheet's "Muscle group" column becomes the main one and
    the rest still help. A broad group ("Legs") is only used when the name says nothing better. */
function worked(name, group = '') {
  const typed = group.trim().toLowerCase(), same = list => list.find(m => m.toLowerCase() === typed), base = known[name] || guess(name);
  const main = starting[name] === typed ? undefined : same(muscles), area = same(Object.keys(areas));
  if (main) return [main, ...base.filter(m => m !== main)];
  if (!known[name] && area && !areas[area].includes(base[0])) return areas[area].slice(0, 3);
  return base;
}
/** Ticked sets per muscle, leaving out warm-ups: 1 for the main muscle, half for the ones that help. */
function score(workouts, groupOf) {
  const sets = {}, missing = new Set();
  workouts.forEach(w => w.exercises.forEach(x => {
    const n = x.sets.filter(s => s.done && s.type !== 'Warm-up').length, list = worked(x.name, groupOf(x.name));
    if (n && !list.length) missing.add(x.name);
    if (n) list.forEach((m, i) => { sets[m] = (sets[m] || 0) + (i ? n / 2 : n); });
  }));
  return { sets, missing: [...missing] };
}
const ranked = sets => Object.entries(sets).sort((a, b) => b[1] - a[1]);
function levels(sets) {
  const top = Math.max(...Object.values(sets));
  return Object.fromEntries(Object.entries(sets).map(([m, v]) => [m, v / top > .7 ? 3 : v / top > .35 ? 2 : 1]));
}
const maps = sets => `<div class="maps">${figure(front, levels(sets), 'Front of body')}${figure(back, levels(sets), 'Back of body')}</div>`;
const bars = sets => `<div class="bars">${ranked(sets).map(([m, v], i, all) => `<div><span>${m}</span><svg viewBox="0 0 100 10" preserveAspectRatio="none" aria-hidden="true"><rect width="${v / all[0][1] * 100}" height="10"/></svg><em>${v} set${v === 1 ? '' : 's'}</em></div>`).join('')}</div>`;
const untouched = sets => Object.keys(areas).filter(a => !areas[a].some(m => sets[m] >= 1));

/* ---------- chest beat ---------- */
const face = `<g transform="translate(-256 -252)"><circle cx="124" cy="246" r="30" fill="var(--ink)"/><circle cx="388" cy="246" r="30" fill="var(--ink)"/><circle cx="122" cy="246" r="14" fill="var(--bg)"/><circle cx="390" cy="246" r="14" fill="var(--bg)"/>
<path d="M256 78C318 78 350 124 360 186C394 214 406 264 396 316C384 390 326 426 256 426C186 426 128 390 116 316C106 264 118 214 152 186C162 124 194 78 256 78Z" fill="var(--ink)"/>
<path d="M256 226C232 198 174 200 172 240C171 264 186 276 188 292C160 318 162 392 256 394C350 392 352 318 324 292C326 276 341 264 340 240C338 200 280 198 256 226Z" fill="var(--bg)"/>
<path d="M170 212L246 240M342 212L266 240" stroke="var(--ink)" stroke-width="26" stroke-linecap="round"/>
<circle cx="213" cy="250" r="12" fill="var(--ink)"/><circle cx="299" cy="250" r="12" fill="var(--ink)"/>
<path d="M256 280C232 276 212 290 214 306C216 322 240 322 256 312C272 322 296 322 298 306C300 290 280 276 256 280Z" fill="var(--ink)"/><path d="M206 354Q256 340 306 354" fill="none" stroke="var(--ink)" stroke-width="13" stroke-linecap="round"/></g>`;
const fist = `<g stroke="var(--bg)" stroke-width="10" fill="var(--ink)" paint-order="stroke"><path d="M-30 20L-44 190H44L30 20Z"/><rect x="-46" y="-42" width="92" height="78" rx="24"/></g><path d="M-22 -40V-14M0 -42V-14M22 -40V-14" stroke="var(--bg)" stroke-width="7" stroke-linecap="round"/>`;
const art = `<g class="shake"><path d="M-20 660C-20 470 60 400 180 400C300 400 380 470 380 660V1200H-20Z" fill="var(--ink)"/><path d="M180 440V1200M70 540C100 580 150 580 180 552C210 580 260 580 290 540" fill="none" stroke="var(--bg)" stroke-width="10" stroke-linecap="round"/>
  <g transform="translate(180 275) scale(.82)"><g class="head">${face}<g transform="translate(0 92)"><g class="mouth" transform="scale(0)"><rect x="-62" y="-34" width="124" height="82" rx="34" fill="var(--ink)"/><path d="M-46 -33L-34 0L-22 -34ZM22 -34L34 0L46 -33ZM-38 47L-27 20L-16 48ZM16 48L27 20L38 47Z" fill="var(--bg)"/></g></g></g></g>
  <g class="fl">${fist}</g><g class="fr">${fist}</g><g transform="translate(180 70)"><g class="word" opacity="0"><text text-anchor="middle">Done</text></g></g><g class="fx"></g></g>`;
/** Plays inside the given <svg>. Resolves when it ends, or as soon as stop() is called. */
function beat(svg) {
  let live = true, end; const over = new Promise(r => { end = r; });
  svg.innerHTML = art;
  const $ = c => svg.querySelector('.' + c), go = (el, k, o) => el.animate(k, { fill: 'both', duration: 300, ...o });
  const wait = ms => new Promise((r, no) => setTimeout(() => live ? r() : no(live), ms));
  const add = (tag, at) => { const e = document.createElementNS('http://www.w3.org/2000/svg', tag); Object.entries(at).forEach(([k, v]) => e.setAttribute(k, v)); $('fx').append(e); return e; };
  const slam = 'cubic-bezier(.7,0,1,.4)', shake = n => go($('shake'), [0, -n, n * .8, -n * .5, n * .3, 0].map((y, i) => ({ transform: `translate(${i % 2 ? n * .4 : i ? -n * .3 : 0}px,${y}px)` })).concat({ transform: 'none' }), {});
  const ring = (x, y) => go(add('circle', { cx: x, cy: y, r: 10, fill: 'none', stroke: 'var(--ink)', 'stroke-width': 0 }), [{ r: '10px', strokeWidth: 16 }, { r: '230px', strokeWidth: 0 }], { duration: 560, easing: 'ease-out' });
  const chips = () => { for (let i = 0; i < 20; i++) {
    const s = 6 + i % 4 * 4, a = Math.PI * (1 + (i + .5) / 20), d = 120 + i * 37 % 110, to = (k, y, deg) => `translate(${180 + Math.cos(a) * d * k}px,${y}px) rotate(${deg}deg)`;
    go(add('rect', { width: s, height: s, fill: 'var(--ink)' }), [{ transform: to(0, 330, 0) }, { transform: to(1, 330 + Math.sin(a) * d, 200), easing: 'ease-in', offset: .45 }, { transform: to(1.5, 1100, 500) }], { duration: 1000, easing: 'ease-out' });
  } };
  (async () => {
    const at = ([y, x]) => ({ transform: `translate(${x}px,${y}px) rotate(${x < 180 ? 24 : -24}deg)` }), fists = [['fl', [430, 40], [505, 112]], ['fr', [430, 320], [505, 248]]];
    fists.forEach(([c, up]) => go($(c), [at(up), at(up)], { duration: 1 }));
    await wait(250);
    for (let i = 0; i < 4; i++) {
      const [c, up, hit] = fists[i % 2];
      go($(c), [at(up), at(hit)], { duration: 110, easing: slam }); await wait(110);
      ring(hit[1], hit[0]); shake(9); go($('head'), [{ transform: 'none' }, { transform: `translate(0,-10px) rotate(${i % 2 ? 3 : -3}deg)` }, { transform: 'none' }], { duration: 200 }); await wait(90);
      go($(c), [at(hit), at(up)], { duration: 130 }); await wait(150);
    }
    go($('mouth'), [{ transform: 'scale(0)' }, { transform: 'scale(1.15)' }, { transform: 'scale(1)' }], { duration: 220 });
    go($('head'), [{ transform: 'none' }, { transform: 'scale(1.12) translate(0,-6px)' }], { duration: 200 });
    go($('word'), [{ opacity: 1, transform: 'scale(3)' }, { opacity: 1, transform: 'scale(1)' }], { duration: 170, easing: slam });
    shake(14); chips(); svg.classList.add('flash'); await wait(90); svg.classList.remove('flash'); await wait(950); end();
  })().catch(e => { if (e !== false) throw e; });
  return { over, stop() { live = false; end(); } };
}
self.Body = { muscles, worked, score, ranked, maps, bars, untouched, beat };
})();

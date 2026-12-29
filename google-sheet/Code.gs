/**
 * Gym Log: Google Sheets backend.
 * Paste into Extensions > Apps Script in your own sheet, run setup(), then deploy as a web app.
 * The line below limits this script to the one spreadsheet it is attached to.
 * @OnlyCurrentDoc
 */

// What an exercise can track, and which measurements that uses. The app uses the same names.
var KINDS = { 'Weight and reps': ['w', 'r'], 'Reps only': ['r'], 'Time only': ['t'], 'Weight and time': ['w', 't'] };
var FORMAT = 3;

// Every measurement has its own column with its unit in the heading. Weights are always kg; the app converts for lb.
var SETS_HEAD = ['Date', 'Workout', 'Exercise', 'Tracks', 'Set', 'Set type', 'Weight (kg)', 'Reps', 'Time (seconds)', 'Notes',
  'Est. 1RM (kg)', 'Volume (kg)', 'Week starting', 'Started', 'Finished', 'Workout ID', 'Set ID'];
var EX_HEAD = ['Exercise', 'Muscle group', 'Tracks'];
var RT_HEAD = ['Routine', 'Exercise', 'Sets', 'Target reps', 'Target time (seconds)'];

var SEED_EX = [
  ['Bench Press', 'Chest'], ['Incline Dumbbell Press', 'Chest'], ['Cable Fly', 'Chest'],
  ['Overhead Press', 'Shoulders'], ['Lateral Raise', 'Shoulders'], ['Face Pull', 'Shoulders'],
  ['Pull Up', 'Back', 'Reps only'], ['Lat Pulldown', 'Back'], ['Barbell Row', 'Back'], ['Seated Cable Row', 'Back'],
  ['Deadlift', 'Back'], ['Squat', 'Legs'], ['Leg Press', 'Legs'], ['Romanian Deadlift', 'Legs'],
  ['Leg Curl', 'Legs'], ['Leg Extension', 'Legs'], ['Hip Thrust', 'Legs'], ['Calf Raise', 'Legs'],
  ['Bicep Curl', 'Arms'], ['Tricep Pushdown', 'Arms'], ['Plank', 'Core', 'Time only'], ['Cable Crunch', 'Core']
].map(function (r) { return [r[0], r[1], r[2] || 'Weight and reps']; });
var SEED_RT = [
  ['Push', 'Bench Press', 3, 8], ['Push', 'Overhead Press', 3, 8], ['Push', 'Lateral Raise', 3, 12], ['Push', 'Tricep Pushdown', 3, 12],
  ['Pull', 'Lat Pulldown', 3, 10], ['Pull', 'Barbell Row', 3, 8], ['Pull', 'Face Pull', 3, 15], ['Pull', 'Bicep Curl', 3, 12],
  ['Legs', 'Squat', 3, 8], ['Legs', 'Romanian Deadlift', 3, 10], ['Legs', 'Leg Curl', 3, 12], ['Legs', 'Calf Raise', 3, 15]
].map(function (r) { return r.concat(''); });

/** Run once. Safe to run again: it only creates what is missing. */
function setup() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  makeTab_(ss, 'Sets', SETS_HEAD, []);
  makeTab_(ss, 'Exercises', EX_HEAD, SEED_EX);
  makeTab_(ss, 'Routines', RT_HEAD, SEED_RT);
  makeProgress_(ss);
  makeSetupTab_(ss);
}

function makeTab_(ss, name, head, rows) {
  var sh = ss.getSheetByName(name);
  if (sh) return sh;
  sh = ss.insertSheet(name);
  sh.getRange(1, 1, 1, head.length).setValues([head]).setFontWeight('bold');
  sh.setFrozenRows(1);
  if (rows.length) sh.getRange(2, 1, rows.length, head.length).setValues(rows);
  if (name === 'Sets') {
    sh.getRange('A2:A').setNumberFormat('yyyy-mm-dd');
    sh.getRange('M2:M').setNumberFormat('yyyy-mm-dd');
    sh.getRange('K1:Q').setFontColor('#888888');
  }
  if (name === 'Exercises') {
    sh.getRange('C2:C').setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(Object.keys(KINDS), true).build());
  }
  return sh;
}

function makeSetupTab_(ss) {
  var props = PropertiesService.getScriptProperties();
  var key = props.getProperty('KEY');
  var fresh = !key; // also true in a copy of someone else's sheet, which must not reuse their key
  if (fresh) {
    key = (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '');
    props.setProperty('KEY', key);
  }
  var sh = ss.getSheetByName('Setup') || ss.insertSheet('Setup');
  sh.getRange('A1:A4').setValues([['Connect your phone'], ['1. Paste your web app URL here'],
    ['2. Your private key (automatic)'], ['3. Copy this into the app']]);
  sh.getRange('A1').setFontWeight('bold');
  if (fresh) sh.getRange('B2').setValue('');
  sh.getRange('B3').setValue(key);
  sh.getRange('B4').setFormula('=IF(B2="","Paste the URL in step 1 first",TRIM(B2)&"#"&B3)');
  sh.getRange('A6').setValue('Treat the code like a password: anyone who has it can read and change this workout log.');
  sh.setColumnWidth(1, 240);
  sh.setColumnWidth(2, 600);
}

function makeProgress_(ss) {
  if (ss.getSheetByName('Progress')) return;
  var sh = ss.insertSheet('Progress');
  sh.getRange('A1:A2').setValues([['Exercise'], ['Tracks']]).setFontWeight('bold');
  sh.getRange('B1').setValue('Bench Press').setBackground('#fff2cc');
  sh.getRange('B1').setDataValidation(SpreadsheetApp.newDataValidation()
    .requireValueInRange(ss.getSheetByName('Exercises').getRange('A2:A'), true).build());
  sh.getRange('B2').setFormula('=IFERROR(VLOOKUP(B1,Exercises!A:C,3,FALSE),"")');
  sh.getRange('C1').setValue('Pick an exercise in the yellow cell');

  // The table and chart show only what the chosen exercise tracks. Column B is always its main measure.
  var end = ' where F = \'Working\' and D = \'"&B2&"\' and C = """&B1&""" group by A order by A label A \'Date\', ';
  var pick = {
    'Weight and reps': "select A, max(K), max(G), max(H), sum(L)" + end + "max(K) 'Est. 1RM (kg)', max(G) 'Heaviest (kg)', max(H) 'Most reps', sum(L) 'Volume (kg)'",
    'Reps only': "select A, max(H), sum(H)" + end + "max(H) 'Most reps', sum(H) 'Total reps'",
    'Time only': "select A, max(I), sum(I)" + end + "max(I) 'Longest (seconds)', sum(I) 'Total (seconds)'",
    'Weight and time': "select A, max(G), max(I)" + end + "max(G) 'Heaviest (kg)', max(I) 'Longest (seconds)'"
  };
  var ifs = Object.keys(pick).map(function (k) { return 'B2="' + k + '","' + pick[k] + '"'; }).join(',');
  sh.getRange('A4').setFormula('=IFERROR(QUERY(Sets!A:Q,IFS(' + ifs + '),1),"No sets yet")');
  sh.getRange('G4').setFormula('=IFERROR(QUERY(Sets!A:Q,"select M, sum(L), count(C) where F = \'Working\' group by M order by M label M \'Week starting\', sum(L) \'Volume (kg)\', count(C) \'Sets\'",1),"No sets yet")');
  sh.getRange('K4').setFormula('=IFERROR(QUERY(Sets!A:Q,"select C, max(G), max(K), max(H), max(I), max(A) where F = \'Working\' group by C order by C label C \'Personal records\', max(G) \'Heaviest (kg)\', max(K) \'Best est. 1RM (kg)\', max(H) \'Most reps\', max(I) \'Longest (seconds)\', max(A) \'Last done\'",1),"No sets yet")');
  ['A5:A', 'G5:G', 'P5:P'].forEach(function (r) { sh.getRange(r).setNumberFormat('yyyy-mm-dd'); });
  sh.getRange('A4:P4').setFontWeight('bold');
  sh.insertChart(sh.newChart().asLineChart().addRange(sh.getRange('A4:B500')).setNumHeaders(1)
    .setTitle('Progress for the chosen exercise').setPosition(4, 18, 0, 0).build());
  sh.insertChart(sh.newChart().asColumnChart().addRange(sh.getRange('G4:H500')).setNumHeaders(1)
    .setTitle('Weekly volume (kg), all exercises').setPosition(23, 18, 0, 0).build());
}

function doGet() { return json_({ ok: true, message: 'Gym Log is running. Paste the code from the Setup tab into the app.' }); }

function doPost(e) {
  try {
    var req = JSON.parse(e.postData.contents);
    var key = PropertiesService.getScriptProperties().getProperty('KEY');
    if (!key || req.key !== key) return json_({ ok: false, error: 'Wrong key. Copy the code from the Setup tab again.' });
    if (req.format !== FORMAT) return json_({ ok: false, error: 'The app and this sheet use different versions. Close and reopen the app, and check the sheet has the latest Code.gs.' });
    var lock = LockService.getScriptLock();
    lock.waitLock(20000);
    try {
      var res = sync_(req);
      SpreadsheetApp.flush();
      return json_(res);
    } finally { lock.releaseLock(); }
  } catch (err) {
    return json_({ ok: false, error: String(err && err.message || err) });
  }
}

function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

/** Applies the phone's changes, then returns the whole log so the phone matches the sheet. */
function sync_(req) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var tz = ss.getSpreadsheetTimeZone();
  var sets = tab_(ss, 'Sets', SETS_HEAD), exs = tab_(ss, 'Exercises', EX_HEAD), rts = tab_(ss, 'Routines', RT_HEAD);

  var log = readSets_(sets, tz);
  var incoming = req.workouts || [], gone = {};
  (req.deleted || []).forEach(function (id) { gone[id] = true; });
  incoming.forEach(function (w) { gone[w.id] = true; });
  var workouts = log.workouts.filter(function (w) { return !gone[w.id]; }).concat(incoming);
  workouts.sort(function (a, b) {
    var x = a.date + a.startedAt, y = b.date + b.startedAt;
    return x < y ? -1 : x > y ? 1 : 0;
  });
  if (log.stale || workouts.length !== log.workouts.length || incoming.length) writeSets_(sets, workouts, log.extras);

  var exRows = body_(exs, 3).filter(function (r) { return str_(r[0]); });
  var known = {};
  exRows.forEach(function (r) { known[str_(r[0]).toLowerCase()] = true; });
  var add = (req.newExercises || []).filter(function (x) {
    var k = String(x.name).toLowerCase();
    if (known[k]) return false;
    return (known[k] = true);
  }).map(function (x) { return [x.name, x.group || '', kind_(x.kind)]; });
  var changed = {};
  (req.newExercises || []).forEach(function (x) { changed['$' + String(x.name).toLowerCase()] = kind_(x.kind); });
  exRows.forEach(function (r) { r[2] = changed['$' + str_(r[0]).toLowerCase()] || r[2]; });
  body_(exs, 3).forEach(function (r, i) {
    var k = changed['$' + str_(r[0]).toLowerCase()];
    if (k && k !== r[2]) exs.getRange(i + 2, 3, 1, 1).setValues([[k]]);
  });
  if (add.length) exs.getRange(exs.getLastRow() + 1, 1, add.length, 3).setValues(add.map(safe_));

  if (req.routines) {
    var rows = [];
    req.routines.forEach(function (r) {
      r.items.forEach(function (i) { rows.push([r.name, i.name, num_(i.sets), num_(i.reps), num_(i.time)]); });
    });
    replace_(rts, rows.map(safe_), RT_HEAD.length);
  }

  var routines = [], byName = {};
  body_(rts, RT_HEAD.length).forEach(function (r) {
    var n = str_(r[0]), x = str_(r[1]);
    if (!n || !x) return;
    if (!byName['$' + n]) routines.push(byName['$' + n] = { name: n, items: [] });
    byName['$' + n].items.push({ name: x, sets: Number(r[2]) || 3, reps: Number(r[3]) || '', time: Number(r[4]) || '' });
  });

  return {
    ok: true, format: FORMAT, workouts: workouts, routines: routines,
    exercises: exRows.concat(add).map(function (r) { return { name: str_(r[0]), group: str_(r[1]), kind: kind_(r[2]) }; })
  };
}

function readSets_(sh, tz) {
  var out = [], byId = {}, manual = {}, extras = [], seen = {}, stale = false;
  body_(sh, SETS_HEAD.length).forEach(function (r) {
    if (r.every(function (c) { return c === ''; })) return;
    var date = day_(r[0], tz), ex = str_(r[2]), kind = tracks_(str_(r[3]), r[6], r[7], r[8]);
    // Never drop a row we cannot read: keep it, untouched, at the bottom of the tab.
    if (!date || !ex || !kind) { extras.push(r); return; }
    if (kind !== r[3]) stale = true;
    var name = str_(r[1]) || 'Workout', id = str_(r[15]);
    if (!id) { // typed straight into the sheet
      stale = true;
      var k = date + '|' + name;
      id = manual[k] || (manual[k] = Utilities.getUuid());
    }
    var w = byId['$' + id];
    if (!w) {
      var started = str_(r[13]) || date + 'T12:00:00.000Z';
      w = byId['$' + id] = { id: id, name: name, date: date, startedAt: started, endedAt: str_(r[14]) || started, exercises: [] };
      out.push(w);
    }
    var last = w.exercises[w.exercises.length - 1];
    if (!last || last.name !== ex || last.kind !== kind) w.exercises.push(last = { name: ex, kind: kind, notes: '', sets: [] });
    if (!last.notes) last.notes = str_(r[9]);
    var sid = str_(r[16]);
    if (!sid || seen[sid]) { sid = Utilities.getUuid(); stale = true; }
    seen[sid] = true;
    var s = { id: sid, type: str_(r[5]) === 'Warm-up' ? 'Warm-up' : 'Working', done: true }, cell = { w: r[6], r: r[7], t: r[8] };
    KINDS[kind].forEach(function (m) { s[m] = cell[m]; });
    last.sets.push(s);
    var d = derived_(s, kind, date);
    if (d[0] !== r[10] || d[1] !== r[11] || d[2] !== day_(r[12], tz)) stale = true; // edited by hand
  });
  return { workouts: out, extras: extras, stale: stale };
}

/** What a row tracks. Uses the Tracks column if it fits the numbers present, otherwise works it out from them. */
function tracks_(kind, w, r, t) {
  var has = { w: w !== '', r: r !== '', t: t !== '' };
  if ([w, r, t].some(function (v) { return v !== '' && typeof v !== 'number'; })) return '';
  if (KINDS[kind] && ['w', 'r', 't'].every(function (m) { return !has[m] || KINDS[kind].indexOf(m) >= 0; })) return kind;
  if (has.r === has.t) return ''; // neither, or both: cannot tell
  return has.t ? (has.w ? 'Weight and time' : 'Time only') : (has.w ? 'Weight and reps' : 'Reps only');
}

function writeSets_(sh, workouts, extras) {
  var rows = [];
  workouts.forEach(function (w) {
    if (!/^\d{4}-\d\d-\d\d$/.test(w.date)) throw new Error('Bad workout date');
    w.exercises.forEach(function (x) {
      var kind = kind_(x.kind), uses = function (m, v) { return KINDS[kind].indexOf(m) >= 0 ? num_(v) : ''; };
      x.sets.forEach(function (s, i) {
        var d = derived_(s, kind, w.date);
        var row = safe_([w.date, w.name, x.name, kind, i + 1, s.type === 'Warm-up' ? 'Warm-up' : 'Working',
          uses('w', s.w), uses('r', s.r), uses('t', s.t), i === 0 ? x.notes || '' : '', d[0], d[1], d[2], w.startedAt, w.endedAt, w.id, s.id]);
        // Dates go in unquoted so Sheets stores real dates, which the charts need.
        row[0] = w.date; row[12] = d[2];
        rows.push(row);
      });
    });
  });
  replace_(sh, rows.concat(extras), SETS_HEAD.length);
}

/** Estimated one-rep max (Epley) and volume, both only for weight and reps, then the Monday of that week. */
function derived_(s, kind, date) {
  var d = new Date(date + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() - (d.getUTCDay() + 6) % 7);
  var week = d.toISOString().slice(0, 10);
  if (kind !== 'Weight and reps') return ['', '', week];
  var w = Number(s.w) || 0, r = Number(s.r) || 0;
  var one = r < 1 ? 0 : r === 1 ? w : w * (1 + r / 30);
  return [Math.round(one * 10) / 10, Math.round(w * r * 100) / 100, week];
}

function kind_(v) { return KINDS[str_(v)] ? str_(v) : 'Weight and reps'; }
function tab_(ss, name, head) {
  var sh = ss.getSheetByName(name);
  if (!sh) throw new Error('The "' + name + '" tab is missing. Run setup again in Apps Script.');
  if (sh.getRange(1, 1, 1, head.length).getValues()[0].join('|') !== head.join('|')) throw new Error('The headings in the "' + name + '" tab have changed or are from an older version. Restore them, or set up a new sheet.');
  return sh;
}
function body_(sh, cols) {
  var n = sh.getLastRow() - 1;
  return n > 0 ? sh.getRange(2, 1, n, cols).getValues() : [];
}
/** Writes the new rows before clearing leftovers, so a failure cannot leave the tab empty. */
function replace_(sh, rows, cols) {
  var before = sh.getLastRow() - 1;
  if (rows.length) {
    var need = rows.length + 1 - sh.getMaxRows();
    if (need > 0) sh.insertRowsAfter(sh.getMaxRows(), need);
    sh.getRange(2, 1, rows.length, cols).setValues(rows);
  }
  if (before > rows.length) sh.getRange(rows.length + 2, 1, before - rows.length, cols).clearContent();
}
/** A leading apostrophe makes Sheets keep text as text: "5/3/1" is not a date and "=..." is not a formula. */
function safe_(row) { return row.map(function (c) { return typeof c === 'string' && c !== '' ? "'" + c : c; }); }
function str_(v) { return Object.prototype.toString.call(v) === '[object Date]' ? v.toISOString() : String(v === null || v === undefined ? '' : v).replace(/^'/, '').trim(); }
function num_(v) { return v === '' || v === null || v === undefined || !isFinite(Number(v)) ? '' : Number(v); }
function day_(v, tz) {
  if (Object.prototype.toString.call(v) === '[object Date]') return Utilities.formatDate(v, tz, 'yyyy-MM-dd');
  var m = /^'?(\d{4}-\d\d-\d\d)/.exec(String(v));
  return m ? m[1] : '';
}

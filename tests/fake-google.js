// Minimal in-memory stand-in for the parts of Google Apps Script that Code.gs uses.
const fs = require('fs'), vm = require('vm'), crypto = require('crypto'), path = require('path');
module.exports = function () {
  const tabs = {}, props = {};
  const put = v => {
    if (typeof v !== 'string') return v ?? '';
    if (v[0] === "'") return v.slice(1);
    if (/^\d{4}-\d\d-\d\d$/.test(v)) return new Date(v + 'T00:00:00Z');
    if (/^\d+\/\d+\/\d+$/.test(v)) return new Date(0);         // Sheets would turn 5/3/1 into a date
    if (v[0] === '=') return '#FORMULA';
    return v;
  };
  const chain = extra => new Proxy(extra || {}, { get: (t, k, p) => k in t ? t[k] : () => p });
  function sheet() {
    const g = [];
    const sh = {
      g, getLastRow() { for (let i = g.length; i; i--) if ((g[i - 1] || []).some(c => c !== '' && c !== undefined)) return i; return 0; },
      getMaxRows: () => 1000, insertColumnAfter(c) { g.forEach(r => { while (r.length < c) r.push(''); r.splice(c, 0, ''); }); },
      getRange(r, c, n = 1, m = 1) {
        if (typeof r === 'string') { const a = /^([A-Z])(\d+)/.exec(r); c = a[1].charCodeAt(0) - 64; r = +a[2]; }
        const range = chain({
          setValues(v) { v.forEach((row, i) => { if (typeof arguments[1] === 'undefined' && row.length !== m && m !== 1) throw Error('size'); row.forEach((x, j) => { (g[r - 1 + i] ||= [])[c - 1 + j] = put(x); }); }); return range; },
          setValue(v) { (g[r - 1] ||= [])[c - 1] = put(v); return range; },
          getValues: () => Array.from({ length: n }, (_, i) => Array.from({ length: m }, (_, j) => (g[r - 1 + i] || [])[c - 1 + j] ?? '')),
          getDisplayValues: () => range.getValues().map(row => row.map(String)),
          clearContent() { for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) if (g[r - 1 + i]) g[r - 1 + i][c - 1 + j] = ''; return range; }
        });
        return range;
      }
    };
    return chain(sh);
  }
  const ss = { getSheetByName: n => tabs[n] || null, insertSheet: n => (tabs[n] = sheet()), getUrl: () => 'https://docs.google.com/spreadsheets/d/test/edit', getSpreadsheetTimeZone: () => 'UTC' };
  const ctx = vm.createContext({
    SpreadsheetApp: { getActiveSpreadsheet: () => ss, flush() {}, newDataValidation: () => chain() },
    PropertiesService: { getScriptProperties: () => ({ getProperty: k => props[k] || null, setProperty: (k, v) => { props[k] = v; } }) },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    Utilities: { getUuid: () => crypto.randomUUID(), formatDate: d => d.toISOString().slice(0, 10) },
    ContentService: { MimeType: { JSON: 1 }, createTextOutput: t => ({ setMimeType: () => t }) }
  });
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../google-sheet/Code.gs'), 'utf8'), ctx);
  ctx.setup();
  return { tabs, props, setup: ctx.setup, post: b => ctx.doPost({ postData: { contents: typeof b === 'string' ? b : JSON.stringify(b) } }),
    call(b) { return JSON.parse(this.post({ format: 4, key: props.KEY, ...b })); }, rows: n => tabs[n].g.slice(1).filter(r => r.some(c => c !== '')) };
};

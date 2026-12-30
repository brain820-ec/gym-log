const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const version = /const VERSION = '(\d+\.\d+\.\d+)'/.exec(read('docs/app.js'))[1];
test('the version matches everywhere', () => {
  assert.ok(read('docs/sw.js').includes(`'gym-log-${version}'`), 'docs/sw.js cache name');
  const entry = read('CHANGELOG.md').split(/^## /m).find(s => s.startsWith(version + ' '));
  assert.match(entry || '', /\*\*Google Sheet:\*\*/, 'CHANGELOG.md entry with a Google Sheet line');
});
test('Code.gs has not changed without warning people', () => {
  // People run their own copies. If this fails, follow "Google Sheet changes" in CLAUDE.md before updating the fingerprint.
  assert.equal(crypto.createHash('sha256').update(read('google-sheet/Code.gs')).digest('hex'), '73412d9e8c9a365913ad929e5efc6018fab81c9d2bbeddc18a4dc0833ba33ee7');
});

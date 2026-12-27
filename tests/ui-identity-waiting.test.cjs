'use strict';
/* tests/ui-identity-waiting.test.cjs — a register row that waits for web code (tools/vendor/ui-identity/ui-identity.cjs).
 * PROTECTS  such a row is neither a live row nor an orphan while no element carries its code, and it fails as soon as one does.
 */
const assert = require('assert');
const fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process');
const CENSUS = path.join(__dirname, '..', 'tools', 'vendor', 'ui-identity', 'ui-identity.cjs');

/** the census of a one-script web against a register with one waiting row */
function census(script) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'uiid-waiting-'));
  try {
    fs.mkdirSync(path.join(dir, 'public', 'app'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'public', 'app', 'one.js'), script);
    const register = path.join(dir, 'SCREENS.json');
    fs.writeFileSync(register, JSON.stringify({ screens: { 'Control › Pay • Later': { code: 'EMP001-B30', source: 'ui-stamp', waiting: 'held web work' } } }));
    const code = 'const d=require(process.argv[1]);console.log(JSON.stringify({orphans:d.metric.orphans,waiting:d.waiting,onPage:d.waiting_on_page}))';
    const out = cp.execFileSync(process.execPath, ['-e', code, CENSUS], { env: Object.assign({}, process.env, { UIID_WEB: dir, UIID_REG: register }), encoding: 'utf8' });
    return JSON.parse(out.trim().split('\n').pop());
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

assert.deepStrictEqual(census("var html = '';\n"), { orphans: 0, waiting: 1, onPage: [] });
console.log('ok  a waiting row with no element is neither live nor an orphan, and is counted');
assert.deepStrictEqual(census('var html = \'<button data-cbsid="EMP001-B30" type="button">Later</button>\';\n'), { orphans: 0, waiting: 1, onPage: ['EMP001-B30'] });
console.log('ok  a waiting code on an element is named as a failure');

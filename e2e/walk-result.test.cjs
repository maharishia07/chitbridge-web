'use strict';
// @type: unit
/* walk-result.test.cjs - e2e/lib/walk-result.cjs writes walk-result/1: endpoint keys in the register's shape, a step row, a values cell, the file name the coverage reader scans.
   No browser. CARD 29-qa-test-tooling-ux-locale-and-design-system. Run: node e2e/walk-result.test.cjs (CI runs it). */
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const W = require('./lib/walk-result.cjs');
assert.strictEqual(W.endpointKey('get', 'https://x.example/api/books/entries/123e4567-e89b-12d3-a456-426614174000/reverse?x=1'), 'GET /api/books/entries/:id/reverse');
assert.strictEqual(W.endpointKey('POST', '/api/books/fx-rates'), 'POST /api/books/fx-rates');
assert.strictEqual(W.routeOf('https://x.example/accounts.html#bank', 'http://x'), 'accounts.html#bank');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wr-'));
const run = W.create({ dir, name: 'unit', box: 'sit-test', country: 'AU' });
run.row('S1', 'a step', 'PASS', 'saw it', { endpoints: [{ key: 'GET /api/books/pl', status: 200 }] });
run.value('F1', 'sales', '1,000.00', 'pl', ['1,000.00'], 'ok');
run.write({ note: 'x' });
const out = JSON.parse(fs.readFileSync(path.join(dir, 'walk-result-unit.json'), 'utf8'));
assert.strictEqual(out.schema, 'walk-result/1');
assert.strictEqual(out.steps.length, 1);
assert.strictEqual(out.steps[0].verdict, 'PASS');
assert.strictEqual(out.steps[0].endpoints[0].key, 'GET /api/books/pl');
assert.strictEqual(out.values[0].state, 'ok');
assert.strictEqual(out.note, 'x');
fs.rmSync(dir, { recursive: true, force: true });
/* somebody must write the file: each walk the writer's header names loads it, opens a record and writes it (26 Dec: the circle walk had stopped, so no run of it carried a commit) */
const header = fs.readFileSync(path.join(__dirname, 'lib', 'walk-result.cjs'), 'utf8');
const callers = ((/CALLED BY:([^\n]*?)\.\s+SHAs/.exec(header) || [])[1] || '').match(/e2e\/[\w.-]+\.cjs/g) || [];
assert.ok(callers.includes('e2e/walk-circle-fresh.cjs'), 'the writer header names its callers: ' + callers.join(', '));
for (const caller of callers) {
  const code = fs.readFileSync(path.join(__dirname, '..', caller), 'utf8');
  assert.ok(/require\('\.\/lib\/walk-result\.cjs'\)\.create\(/.test(code), caller + ' opens no walk result record');
  assert.ok(/\.write\(\)/.test(code), caller + ' never writes its walk result file');
}
console.log('walk-result.test: ok');

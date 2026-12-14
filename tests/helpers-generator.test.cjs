/* tests/helpers-generator.test.cjs — tools/helpers.cjs on the hostile fixture (tests/fixtures/helpers-api): what a row is, and is not.
 * OWNS      the proof that the helper register finds callers by the require graph and by nothing else.
 * CALLED BY the web test runner · by hand: node tests/helpers-generator.test.cjs
 * FLOW      tools/helpers.cjs --repo api --root <fixture> ──▶ rows ──▶ asserted row by row
 * CARD      qa/helper-register
 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const fixture = path.join(__dirname, 'fixtures', 'helpers-api');
const run = spawnSync(process.execPath, [path.join(__dirname, '..', 'tools', 'helpers.cjs'), '--repo', 'api', '--root', fixture, '--write'], { encoding: 'utf8', windowsHide: true });
assert.strictEqual(run.status, 0, run.stderr);
const reg = JSON.parse(fs.readFileSync(path.join(fixture, 'docs', 'HELPERS.json'), 'utf8'));
const row = (file, name) => reg.helpers.find((r) => r.file === file && r.name === name);
const keys = reg.helpers.map((r) => r.file + '#' + r.name).sort();

assert.deepStrictEqual(keys, ['lib/core.js#aliasInFn', 'lib/core.js#inlineOnly', 'lib/core.js#localDestructure', 'lib/core.js#renamed', 'lib/core.js#shared', 'lib/core.js#viaIndex', 'lib/d.js#shared'], 'only functions called from 2+ other files are rows');
assert.deepStrictEqual(row('lib/core.js', 'renamed').callers, ['lib/b.js', 'lib/c.js'], 'a destructure with a rename still credits the caller');
assert.deepStrictEqual(row('lib/core.js', 'inlineOnly').callers, ['lib/h.js', 'lib/i.js'], 'an inline require(...).name( inside a function credits the caller');
assert.deepStrictEqual(row('lib/core.js', 'localDestructure').callers, ['lib/j.js', 'lib/k.js'], 'a destructured require inside a function credits the caller');
assert.deepStrictEqual(row('lib/core.js', 'aliasInFn').callers, ['lib/l.js', 'lib/m.js'], 'an alias required inside a function credits the caller');
assert.deepStrictEqual(row('lib/core.js', 'viaIndex').callers, ['lib/e.js', 'lib/g.js'], 'an index.js that only re-exports credits the file behind it');
for (const gone of ['testOnly', 'list', 'keyOnly', 'oneCaller', 'nested']) assert.ok(!reg.helpers.some((r) => r.name === gone), gone + ' is not a row (test-only, own-local, key-only, one caller, nested)');
assert.deepStrictEqual(row('lib/core.js', 'shared').callers, ['lib/b.js', 'lib/c.js'], 'a clone in another file takes no callers from the original');
assert.strictEqual(row('lib/d.js', 'shared').status, 'duplicate-of lib/core.js#shared', 'the same body in two files is a clone row, kept');
assert.strictEqual(row('lib/core.js', 'shared').reached_by_tests[0], 'tests/names.js', 'a test naming a helper is listed as reaching it, never counted as a caller');
assert.deepStrictEqual(row('lib/core.js', 'shared').own_tests, [], 'a test not named after the module is reached-by only, not an own test');
assert.ok(reg.helpers.every((r) => /^HLP-A-[0-9a-f]{8}$/.test(r.id)), 'an id comes from file and name: no minting step');
console.log('helpers-generator: ok (' + reg.helpers.length + ' rows)');

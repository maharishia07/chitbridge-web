#!/usr/bin/env node
// @type: unit
/**
 * seams-index-cache.test.cjs — a seam SEARCH reads a cached index: the second search of an unchanged code state does not rescan (the owner, 16 Dec 2026:
 * six lanes searching at once scanned every source file six times). A changed file is a miss; --write never uses the cache.
 * Throw-away fixture folders and cache folder; no checkout, no network.
 * CALLED BY .github/workflows/ci.yml (Offline guards).
 *   node tests/seams-index-cache.test.cjs
 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { cachedRows, scanCounter } = require('../tools/seams.cjs');

const base = fs.mkdtempSync(path.join(os.tmpdir(), 'seams-cache-'));
const web = path.join(base, 'web'), api = path.join(base, 'api'), cache = path.join(base, 'cache');
const put = (file, text) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, text); };
put(path.join(web, 'public', 'app.html'), '<html></html>\n');
put(path.join(web, 'public', 'app', 'cart.js'), '// the cart\nfunction freightTotal(lines) { return lines.length; }\n');
put(path.join(web, 'public', 'app', 'a.js'), 'var x = freightTotal([1]);\n');
put(path.join(api, 'routes', 'noop.js'), 'module.exports = {};\n');

const first = cachedRows(web, api, cache);
assert.strictEqual(first.hit, false, 'first search scans');
assert.strictEqual(scanCounter.real, 1);
const second = cachedRows(web, api, cache);
assert.strictEqual(second.hit, true, 'second search of the same state reads the cache');
assert.strictEqual(scanCounter.real, 1, 'a second search does not rescan');
assert.deepStrictEqual(second.rows, first.rows, 'the cached rows equal the scanned rows');
put(path.join(web, 'public', 'app', 'b.js'), 'var y = freightTotal([2]);\n');
const third = cachedRows(web, api, cache);
assert.strictEqual(third.hit, false, 'a changed code state is a miss');
assert.strictEqual(scanCounter.real, 2);
assert.strictEqual(third.rows.find((row) => row.name === 'freightTotal').users.length, 2, 'the rescan sees the new caller');
fs.rmSync(base, { recursive: true, force: true });
console.log('  ok  seams search: one scan per code state (3 cases)');

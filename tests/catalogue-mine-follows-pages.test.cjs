/* tests/catalogue-mine-follows-pages.test.cjs: the shop's saved catalogue list (GET /api/assist/catalogue-mine, api answers ONE default page, PG finish batch 3, 4 Dec 2026) is read to the end.
 * HAND CASES: both readers in app.html ask catalogueMine through apiEveryPage over `catalogues`; none reads it with a bare api('catalogueMine'). Reads the page source (the loop itself is held by api-every-page). */
'use strict';
const fs = require('fs'), path = require('path'), assert = require('assert');
const page = fs.readFileSync(path.join(__dirname, '..', 'public', 'app.html'), 'utf8');
const code = page.replace(/\/\*[\s\S]*?\*\//g, '');
let fail = 0;
const t = (name, fn) => { try { fn(); console.log('  ok  ' + name); } catch (e) { fail++; console.log('  FAIL ' + name + '\n      ' + e.message); } };
t('both readers use apiEveryPage over catalogues', () => {
  const found = page.match(/apiEveryPage\(\s*'catalogueMine'\s*,\s*'catalogues'\s*\)/g) || [];
  assert.strictEqual(found.length, 2, 'two reads, found ' + found.length);
});
t('no bare api(catalogueMine)', () => assert.ok(!/\bapi\(\s*'catalogueMine'/.test(code)));
console.log(fail ? fail + ' failed' : 'all ok');
process.exitCode = fail ? 1 : 0;

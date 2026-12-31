'use strict';
/**
 * tests/books-limit-contract-1204.test.cjs — CW-01 (4 Dec): the Bank screen painted "limit must be at most 200." because three web callers asked GET /api/books/ledger/:account with limit=500 after the api capped the page at its contract's max (lib/bounds.js LIMIT_MAX, the ONE number).
 * HAND CASES: (1) no api('books…') call in public/app carries a numeric `limit:` (or a constant that resolves to one) above LIMIT_MAX; (2) a whole-range read (CBPageMore.readAllPages) hard-codes no limit, it takes the one the helper hands it; (3) the helper's PAGE_LIMIT is a whole number inside 1..LIMIT_MAX and is the size every request asks; the old `limit: 500` lines fail (1) and (2).
 * LIMIT_MAX is read from the api checkout (CB_API_DIR or ../chitbridge-api, lib/bounds.js); with no checkout beside this repo (1) and the upper bound of (3) compare nothing and say so, (2) still holds.
 * The Day book is left out of (1): it clamps limit (limitOf), it never refuses it; only routes with queryBounds refuse.
 * OWNS    the proof that no web caller of a bounded /api/books/* list asks a page above the contract.
 * CALLED BY npm test (tests/*.test.cjs)       CARD    16-finance/bank-reconciliation-and-bank-rails
 */
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const ROOT = path.join(__dirname, '..'), APP = path.join(ROOT, 'public', 'app');
const apiDir = process.env.CB_API_DIR || path.join(ROOT, '..', 'chitbridge-api');
const boundsFile = path.join(apiDir, 'lib', 'bounds.js');
const MAX = fs.existsSync(boundsFile) ? Number((/const LIMIT_MAX\s*=\s*(\d+)/.exec(fs.readFileSync(boundsFile, 'utf8')) || [])[1]) : null;
const found = [];
for (const name of fs.readdirSync(APP).filter((f) => f.endsWith('.js'))) {
  const text = fs.readFileSync(path.join(APP, name), 'utf8');
  text.split('\n').forEach((line, i) => {
    if (!/api\('books[A-Za-z]*'/.test(line) || /booksDaybook/.test(line)) return;
    for (const m of line.matchAll(/\blimit:\s*([A-Za-z_][\w.]*|\d+)/g)) {
      const word = m[1], named = /^[A-Za-z_]\w*$/.test(word) && new RegExp('\\b' + word + '\\s*=\\s*(\\d+)').exec(text);
      found.push({ at: name + ':' + (i + 1), word, value: /^\d+$/.test(word) ? Number(word) : named ? Number(named[1]) : null, whole: /readAllPages\(/.test(line) });
    }
  });
}
if (MAX == null) console.log('  NOT CHECKED (api checkout not beside this repo): the cap itself is not compared here; the no-hard-coded-limit step still holds)');
else {
  const over = found.filter((f) => f.value != null && f.value > MAX);
  assert.deepStrictEqual(over.map((f) => f.at + ' limit ' + f.value), [], 'a books call asks a page above the contract max ' + MAX);
  console.log('  ok  no books call asks a limit above ' + MAX + ' (' + found.length + ' limits read)');
}
const hard = found.filter((f) => f.whole && /^\d+$/.test(f.word));
assert.deepStrictEqual(hard.map((f) => f.at), [], 'a whole-range read hard-codes its page size (let CBPageMore.readAllPages hand it over)');
console.log('  ok  no whole-range read hard-codes a limit');
const ctx = {}; ctx.window = ctx; vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(APP, 'page-more.js'), 'utf8'), ctx);
const PAGE = ctx.CBPageMore.PAGE_LIMIT, asked = [];
assert.ok(Number.isInteger(PAGE) && PAGE >= 1 && (MAX == null || PAGE <= MAX), 'PAGE_LIMIT ' + PAGE + ' is outside 1..' + MAX);
ctx.CBPageMore.readAllPages((after, limit) => { asked.push(limit); return Promise.resolve({ lines: [] }); }, 'lines').then(() => {
  assert.deepStrictEqual(asked, [PAGE]);
  console.log('  ok  readAllPages hands the page size ' + PAGE + ' to every request\n\nall ok');
}).catch((e) => { console.log('  FAIL ' + e.message); process.exitCode = 1; });

/* tests/books-lists-follow-pages.test.cjs: the books lists the api now answers a page at a time (api #1692: health `waiting`, `recurring`, `fx-rates`) are read to the end, never page 1 only (PG finish, 4 Dec 2026).
 * HAND CASES: the Waiting list read (bkHealthLoad) goes through apiEveryPage over `waiting`; the recurring list (peRecList) and the rates list (fxLoad) go through CBPageMore.readAllPages, which follows `next`;
 * none of the three screens reads its list with a bare api(key). Reads the screen source (the page loop itself is held by page-more and api-every-page tests). */
'use strict';
const fs = require('fs'), path = require('path'), assert = require('assert');
const app = (name) => fs.readFileSync(path.join(__dirname, '..', 'public', 'app', name), 'utf8');
let fail = 0;
const t = (name, fn) => { try { fn(); console.log('  ok  ' + name); } catch (e) { fail++; console.log('  FAIL ' + name + '\n      ' + e.message); } };
t('the Waiting list reads every page of /health', () => {
  const source = app('cap-books-cheques.js');
  assert.ok(/apiEveryPage\(\s*'booksHealth'\s*,\s*'waiting'\s*\)/.test(source));
  assert.ok(!/await api\(\s*'booksHealth'\s*\)/.test(source));
});
t('the recurring list follows next', () => {
  const source = app('cap-period-accruals.js');
  assert.ok(/readAllPages\([^\n]*api\(\s*'perRecList'[^\n]*'recurring'\)/.test(source));
  assert.ok(!/await api\(\s*'perRecList'\s*\)/.test(source));
});
t('the rates list follows next; the suggestion read asks one row', () => {
  const source = app('cap-fx.js');
  assert.ok(/readAllPages\([^\n]*api\(\s*'booksFxRates'[^\n]*'rates'\)/.test(source));
  assert.ok(/suggest_for: dayKey, limit: 1/.test(source));
  assert.ok(!/return api\(\s*'booksFxRates'\s*\)/.test(source));
});
console.log(fail ? fail + ' failed' : 'all ok'); process.exit(fail ? 1 : 0);

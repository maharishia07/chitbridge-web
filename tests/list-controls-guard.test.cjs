/* tests/list-controls-guard.test.cjs: the guard (tools/list-controls-guard.cjs) bites both ways: a screen that hand-rolls a select-all, sort or search is found; a screen that calls the one pager, a comment, and the pager's own files are quiet; the ratchet fails a NEW offender and a stale baseline row.
 * CARD      29-qa-test-tooling-ux-locale-and-design-system/paged-reads
 * HAND CASES: own selectAll / sortRows / searchRows found; CBPageMore.selectAllMatching quiet; a comment that names selectAll quiet; page-more.js exempt; check(): new offender fails, baseline row that no longer matches fails, equal passes. */
'use strict';
const assert = require('assert');
const { CONTROLS, OWNERS, check, withoutComments } = require('../tools/list-controls-guard.cjs');
let fail = 0;
const t = (name, fn) => { try { fn(); console.log('  ok  ' + name); } catch (e) { fail++; console.log('  FAIL ' + name + '\n      ' + e.message); } };
const kinds = (source) => Object.keys(CONTROLS).filter((kind) => CONTROLS[kind].test(withoutComments(source)));
t('a screen with its own select-all, sort and search is found', () => {
  assert.deepStrictEqual(kinds('function selectAll(box) { rows.forEach(tick); }'), ['select-all']);
  assert.deepStrictEqual(kinds('var sortRows = function (key) { rows.sort(by(key)); };'), ['sort']);
  assert.deepStrictEqual(kinds('function searchRows(text) { return rows.filter(match(text)); }'), ['search']);
});
t('a screen that calls the one pager is quiet', () => assert.deepStrictEqual(kinds('pager.selectAllMatching().then(paint); pager.sortBy("name"); pager.search(text);'), []));
t('a comment that names a control is quiet', () => assert.deepStrictEqual(kinds('/* no selectAll( of its own */ // function sortRows(\nvar x = 1;'), []));
t("the pager's own files are the one implementation", () => assert.ok(OWNERS.has('public/app/page-more.js') && OWNERS.has('public/app/page-more-nav.js') && OWNERS.has('public/app/page-more-ui.js')));
t('the ratchet: a new offender fails, a stale baseline row fails, the same passes', () => {
  assert.deepStrictEqual(check({ 'public/app/a.js': ['sort'] }, {}), { added: ['public/app/a.js · sort'], gone: [] });
  assert.deepStrictEqual(check({}, { 'public/app/a.js': ['sort'] }), { added: [], gone: ['public/app/a.js · sort'] });
  assert.deepStrictEqual(check({ 'public/app/a.js': ['sort'] }, { 'public/app/a.js': ['sort'] }), { added: [], gone: [] });
});
console.log(fail ? fail + ' failed' : 'all ok'); process.exitCode = fail ? 1 : 0;

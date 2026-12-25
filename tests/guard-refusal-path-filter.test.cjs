/* guard-refusal-path-filter.test.cjs
 * OWNS      the proof of e2e/guard-refusal-path.cjs's filter: what it leaves out, and that a screen sentence without the server's reason is still found.
 * CALLED BY web-ci's unit run (tests/*.test.cjs).
 */
'use strict';
const assert = require('assert');
const { hitsIn, IGNORE_FILE } = require('../e2e/guard-refusal-path.cjs');
let passed = 0;
const ok = (condition, words) => { assert(condition, words); passed++; console.log('  ok  ' + words); };
const onFailure = (line) => ['load().catch(function (failure) {', line, '});'].join('\n');

ok(hitsIn(onFailure("  box.textContent = tx('Could not load your sales.');")).length === 1, 'a screen sentence without the reason is found');
ok(hitsIn(onFailure("  toast('Something went wrong');")).length === 1, 'so is a toast');
ok(hitsIn(onFailure("  bkQuiet('bank-chart', new Error('the chart helper did not load'));")).length === 0, 'words that only go to the quiet log are not a screen');
ok(hitsIn(onFailure("  box.textContent = tx('Could not load your sales.') + ' ' + failure.message;")).length === 0, "a sentence that carries the server's reason is not generic");
ok(IGNORE_FILE.test('app/list-lab-page.js') && !IGNORE_FILE.test('app/label-page.js'), "a lab page's script is a dev page; a page that only sounds like one is not");
console.log(passed + ' passed');

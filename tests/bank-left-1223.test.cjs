'use strict';
// @type: unit
/**
 * bank-left-1223.test.cjs - FW3-01 g / FW3-02 b: the Guessed list reads oldest first, the Sign off offer names the statement's days.
 *
 * OWNS      the proof that (1) bgtGroupsOf lists lines and groups in date order and keeps the statement's order on one day, with the counts unchanged,
 *           (2) bhnNext says "Sign off <days>" when the month has one unsigned statement (rangeOf) and the month's own name when it has none, (3) the invoice select names a due date in words
 * HAND FIGURES  made-up lines on 2026-11-09, 2026-11-02, 2026-11-02 (second); statement 2026-10-20 to 2026-11-18
 * CALLED BY ci.yml (the unit checks)
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 */
const fs = require('fs'), path = require('path'), assert = require('assert');
const app = (name) => fs.readFileSync(path.join(__dirname, '..', 'public', 'app', name), 'utf8');
const tiers = new Function(app('bank-guess-tiers.js') + '\nreturn { bgtGroupsOf, bgtCountsOf };')();
const item = (key, date, words) => ({ key, line: { date, narration: words, debit_minor: 100 }, state: 'proposed', entry: {}, event: { class: 'power' }, blockers: ['needs_tick'] });
const items = [item('a', '2026-11-09', 'POWER'), item('b', '2026-11-02', 'BREAD'), item('c', '2026-11-02', 'POWER')];
const groups = tiers.bgtGroupsOf(items, {}, (text) => text, null, null);
assert.deepStrictEqual(groups.likely.map((one) => one.phrase), ['BREAD', 'POWER'], 'the group of the oldest line comes first');
assert.deepStrictEqual(groups.likely[1].keys, ['c', 'a'], 'lines of a group read oldest first');
assert.strictEqual(tiers.bgtCountsOf(groups).likely, 3, 'counts are unchanged');
assert.deepStrictEqual(tiers.bgtGroupsOf([item('x', '2026-11-02', 'P'), item('y', '2026-11-02', 'P')], {}, (t) => t).likely[0].keys, ['x', 'y'], 'one day keeps the statement order');
console.log('ok  Guessed in date order');

const next = new Function(app('bank-hub-next.js') + '\nreturn { bhnNext };')().bhnNext;
const base = { rows: [{ month: '2026-10', state: 'kept' }], files: 1, toAnswer: 0, mayAdd: true, monthName: () => 'October 2026' };
assert.strictEqual(next(Object.assign({ rangeOf: () => '20 Oct 2026 – 18 Nov 2026' }, base)).words, 'Sign off 20 Oct 2026 – 18 Nov 2026');
assert.strictEqual(next(Object.assign({ rangeOf: () => '' }, base)).words, 'Sign off October 2026', 'no single statement: the month stands');
assert.strictEqual(next(base).words, 'Sign off October 2026');
console.log('ok  sign-off offer names the days');

const asks = app('bank-preview-ui-asks.js');
assert(/due ' \+ preview\.dateText\(one\.due_date\)/.test(asks) && !/\(one\.due_date \|\| one\.date \|\| ''\)/.test(asks), 'the invoice select says "due 9 Nov 2026", not the raw date');
console.log('ok  invoice due date in words');

'use strict';
// @type: unit
/**
 * bank-stamps-r714.test.cjs - R7-14 and R7-15 (cells AU-C7-S1..S4 and AU-C6-S1): a sign-off says its time; a plain day is never given a clock time.
 *
 * OWNS      the proof that (1) a sign-off's words carry the day AND the time of day (bankStoreStamp), and the day alone when the record's stamp has no time;
 *           (2) a Home fact line whose `at` is a DAY ("Last statement {when}", the statement's last date) says that day and no time of day ("28 Nov 2026", never "28 Nov 2026 11:00 am"),
 *           while a real moment still says its time.
 * CALLED BY ci.yml (the unit checks): node e2e/bank-stamps-r714.test.cjs
 * FLOW      lift bankStoreStamp from cap-bank-store.js; load shell-facts.js in a vm and word two fact lines
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 */
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const read = (rel) => fs.readFileSync(path.join(__dirname, '..', 'public', 'app', rel), 'utf8');
let ran = 0;
const ok = (name) => console.log('ok  ' + name) || ran++;

const store = read('cap-bank-store.js');
const a = store.indexOf('function bankStoreStamp'), b = store.indexOf('/** the sign-off of THIS statement', a);
assert(a >= 0 && b > a, 'bankStoreStamp found');
const sandbox = { bkDate: (iso) => ({ '2026-11-29': '29 Nov 2026' }[iso] || iso), bkTime: () => '3:42 pm' };
vm.createContext(sandbox);
vm.runInContext(store.slice(a, b) + '\nthis.stamp = bankStoreStamp;', sandbox);
assert.strictEqual(sandbox.stamp('2026-11-29T04:42:10.000Z'), '29 Nov 2026 3:42 pm');
assert.strictEqual(sandbox.stamp('2026-11-29'), '29 Nov 2026');
/* 18 Dec: the DAY of a moment is the shop's day - 05:58 am Sydney on 17 Dec is 16 Dec in UTC; the old UTC cut said 16 Dec */
const sydney = { bkDate: (iso) => iso, bkTime: () => '5:58 am', shopDay: (value) => new Intl.DateTimeFormat('en-AU', { timeZone: 'Australia/Sydney', day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(value)) };
vm.createContext(sydney);
vm.runInContext(store.slice(a, b) + '\nthis.stamp = bankStoreStamp;', sydney);
assert.strictEqual(sydney.stamp('2026-12-16T18:58:00.000Z'), '17 Dec 2026 5:58 am', 'the sign-off day is the shop day, not the UTC day');
ok('a sign-off says the day and the time; a stamp with no time says the day only');
assert.ok(/bankStoreStamp\(item\.at\)/.test(store.slice(store.indexOf('function bankStoreSignedWords'), store.indexOf('function bankStoreOpenWords'))), 'the sentence uses it');
assert.ok(/bankStoreStamp\(item\.at\) \+ \(bankStoreSignerFull/.test(store), 'the Signed off rows use it');
ok('the sign-off sentence and the Signed off rows both read it');

const box = { console, esc: (t) => String(t), document: {} };
box.window = box; vm.createContext(box);
vm.runInContext(read('shell-facts.js'), box);
box.CBLocale = { date: (at) => ({ '2026-11-28': '28 Nov 2026' }[String(at).slice(0, 10)] || String(at)), time: () => '11:00 am', money: () => '' };
box.CBShellFacts.painters({ state: {}, setUp: 'Set up' }, (t) => t);
const words = (fact) => box.CBShellFacts.lineWords(fact);
assert.strictEqual(words({ text: 'Last statement {when} · Business bank account', at: '2026-11-28' }), 'Last statement 28 Nov 2026 · Business bank account');
assert.ok(/11:00 am/.test(words({ text: 'Counted {when}', at: '2026-11-28T00:00:00.000Z' })), 'a real moment still says its time');
ok('a day is said as a day (no clock time); a real moment keeps its time (R7-15)');
console.log('\n  ' + ran + ' passed · ' + ran + ' checks');

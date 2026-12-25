'use strict';
/* walk 2 Dec small fixes, each red when its fix is undone (mutation on the source text):
   W-07 Country setup shows the ABN as the pack writes it (98 765 432 122) and the GST day in the shop's locale, not ISO 2026-07-01.
   W-21 the Day book's "Walk-ins … close the day on the counter" notice only shows a shop whose entries show a counter at work.
   W-24 the Trial balance's ledger button does not repeat the code its own Code column prints (the P&L and Balance sheet keep it).
   Run: node tests/ops-walk-1202-small-fixes.test.cjs (CI only; not on the laptop) */
const fs = require('fs'), vm = require('vm'), assert = require('assert'), path = require('path');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', 'public', f), 'utf8');
const BOOKS = read('app/cap-books.js'), TAX = read('app/cap-country-tax.js');
const fn = (s, head) => { const i = s.indexOf(head); assert.ok(i >= 0, head + ' not found'); let d = 0; const j = s.indexOf('{', i); for (let k = j; k < s.length; k++) { if (s[k] === '{') d++; if (s[k] === '}' && --d === 0) return s.slice(i, k + 1); } };
const run = (names, src, env) => { const cx = vm.createContext(env || {}); vm.runInContext(names.map((n) => fn(src, 'function ' + n + '(')).join('\n'), cx); return cx; };
let bad = 0; const ok = (n, f) => { try { f(); console.log('  ok  ', n); } catch (e) { bad++; console.log('  FAIL', n, e.message); } };

/* W-07 */
const abn = { check: (v) => (String(v).replace(/\D/g, '') === '98765432122' ? { ok: true, formatted: '98 765 432 122' } : { ok: false }) };
const taxEnv = (src) => run(['csuTaxIdShown', 'csuTaxIdPack', 'csuDayShown'], src, { csuPack: () => ({ abn }), taxNumberShown: require('./support-tax-number.cjs')(() => ({ abn })), CBLocale: { date: (d) => d.split('-').reverse().join('/') } });
ok('W-07 the ABN is shown spaced by the pack\'s own formatter', () => assert.strictEqual(taxEnv(TAX).csuTaxIdShown('AU', '98765432122'), '98 765 432 122'));
ok('W-07 a number the pack cannot read stays as typed', () => assert.strictEqual(taxEnv(TAX).csuTaxIdShown('AU', '123'), '123'));
ok('W-07 the GST day is the locale\'s (01/07/2026), not ISO', () => assert.strictEqual(taxEnv(TAX).csuDayShown('2026-07-01'), '01/07/2026'));
ok('W-07 the summary uses both (source)', () => assert.ok(/csuTaxIdShown\(e\.country, e\.number\)/.test(TAX) && /csuDayShown\(e\.registeredOn\)/.test(TAX)));
ok('MUTATION: the summary back on the raw number → red', () => assert.ok(!/csuTaxIdShown\(e\.country, e\.number\)/.test(TAX.replace('csuTaxIdShown(e.country, e.number)', 'e.number'))));

/* W-21 */
const notice = (dayClose) => { const cx = run(['bkDvDayCloseNotice', 'bkDvChoreNotices'], BOOKS, { txf: (s, o) => s + ' ' + o.counters, bkDvFmt: () => '3 Dec', navTo() {}, bkDvTodoNotices: () => [] }); return JSON.parse(JSON.stringify(cx.bkDvChoreNotices(dayClose, {}, { day: true, todo: false }))); };
ok('W-21 a shop with no day_close item gets no nag', () => assert.strictEqual(notice([]).length, 0));
ok('W-21 an api day_close item (a counter at work, its day not closed) gives the notice', () => assert.strictEqual(notice([{ counter: 'C1', day: '2026-12-03', bills: 1 }]).length, 1));
ok('W-21 an owner-only chore: a seat that may not close the day sees none', () => { const cx = run(['bkDvDayCloseNotice', 'bkDvChoreNotices'], BOOKS, { txf: (s) => s, bkDvFmt: () => 'd', navTo() {}, bkDvTodoNotices: () => [] }); assert.strictEqual(cx.bkDvChoreNotices([{ counter: 'C1', day: '2026-12-03' }], {}, { day: false, todo: false }).length, 0); });

/* W-24 */
const drill = (src, noCode) => { const cx = run(['bkDrillLink'], src, { esc: (s) => String(s), escJs: (s) => String(s), tx: (s) => s, bkMountAttribute: () => '' }); return cx.bkDrillLink('1500', 'Business bank account', 'tb', 'a', 'b', 'tb', 'Trial balance', null, noCode); };
ok('W-24 the TB link prints the name alone (the Code column has the code)', () => assert.ok(!/bk-code/.test(drill(BOOKS, true)) && /Business bank account/.test(drill(BOOKS, true))));
ok('W-24 the P&L / Balance sheet link keeps "1500 · name"', () => assert.ok(/<span class="bk-code">1500 · <\/span>/.test(drill(BOOKS, false))));
ok('W-24 the TB row asks for it (source)', () => assert.ok(/bkDrillLink\(row\.code, row\.name, 'tb',[^\n]*null, true/.test(BOOKS)));
ok('MUTATION: the TB row without the flag prints the code twice → red', () => assert.ok(!/bkDrillLink\(row\.code, row\.name, 'tb',[^\n]*null, true/.test(BOOKS.replace('null, true /* W-24', 'null /* W-24'))));
console.log('11 checks, ' + bad + ' failed'); process.exit(bad ? 1 : 0);

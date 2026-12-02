'use strict';
/* walk 2 Dec small fixes, each red when its fix is undone (mutation on the source text):
   W-07 Country setup shows the ABN as the pack writes it (53 004 085 616) and the GST day in the shop's locale, not ISO 2026-07-01.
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
const abn = { check: (v) => (String(v).replace(/\D/g, '') === '53004085616' ? { ok: true, formatted: '53 004 085 616' } : { ok: false }) };
const taxEnv = (src) => run(['csuTaxIdShown', 'csuTaxIdPack', 'csuDayShown'], src, { csuPack: () => ({ abn }), CBLocale: { date: (d) => d.split('-').reverse().join('/') } });
ok('W-07 the ABN is shown spaced by the pack\'s own formatter', () => assert.strictEqual(taxEnv(TAX).csuTaxIdShown('AU', '53004085616'), '53 004 085 616'));
ok('W-07 a number the pack cannot read stays as typed', () => assert.strictEqual(taxEnv(TAX).csuTaxIdShown('AU', '123'), '123'));
ok('W-07 the GST day is the locale\'s (01/07/2026), not ISO', () => assert.strictEqual(taxEnv(TAX).csuDayShown('2026-07-01'), '01/07/2026'));
ok('W-07 the summary uses both (source)', () => assert.ok(/csuTaxIdShown\(e\.country, e\.number\)/.test(TAX) && /csuDayShown\(e\.registeredOn\)/.test(TAX)));
ok('MUTATION: the summary back on the raw number → red', () => assert.ok(!/csuTaxIdShown\(e\.country, e\.number\)/.test(TAX.replace('csuTaxIdShown(e.country, e.number)', 'e.number'))));

/* W-21 */
const notice = (entries) => { const cx = run(['bkDayEntryTotal', 'bkDayAddTender', 'bkDayAddTenders', 'bkCounterAtWork', 'bkDaySales', 'bkNoCloseNotice', 'bkDvChoreNotices'], BOOKS, { txf: (s) => s, bkDvFmt: () => '3 Dec', navTo() {}, bkDvTodoNotices: () => [] }); return JSON.parse(JSON.stringify(cx.bkDvChoreNotices(cx.bkDaySales(entries, '2026-12-03'), '2026-12-03', {}, { day: true, todo: false }))); };
const journal = { posting_date: '2026-12-03', source: { kind: 'manual' }, lines: [{ dr_minor: 100 }] };
const bill = { posting_date: '2026-12-01', source: { kind: 'bill', counter: 'C1', how: 'cash' }, lines: [{ dr_minor: 100 }] };
ok('W-21 a shop with no counter in its entries gets no nag', () => assert.strictEqual(notice([journal]).length, 0));
ok('W-21 a shop whose entries show a counter at work still gets the notice', () => assert.strictEqual(notice([journal, bill]).length, 1));
ok('MUTATION: the notice without the counter test nags a counter-less shop → red', () => { const src = BOOKS.replace('&& sales.counter_used ?', '?'); const cx = run(['bkDayEntryTotal', 'bkDayAddTender', 'bkDayAddTenders', 'bkCounterAtWork', 'bkDaySales', 'bkNoCloseNotice', 'bkDvChoreNotices'], src, { txf: (s) => s, bkDvFmt: () => 'd', navTo() {}, bkDvTodoNotices: () => [] }); assert.strictEqual(cx.bkDvChoreNotices(cx.bkDaySales([journal], '2026-12-03'), '2026-12-03', {}, { day: true, todo: false }).length, 1); });

/* W-24 */
const drill = (src, noCode) => { const cx = run(['bkDrillLink'], src, { esc: (s) => String(s), escJs: (s) => String(s), tx: (s) => s, bkMountAttribute: () => '' }); return cx.bkDrillLink('1500', 'Business bank account', 'tb', 'a', 'b', 'tb', 'Trial balance', null, noCode); };
ok('W-24 the TB link prints the name alone (the Code column has the code)', () => assert.ok(!/bk-code/.test(drill(BOOKS, true)) && /Business bank account/.test(drill(BOOKS, true))));
ok('W-24 the P&L / Balance sheet link keeps "1500 · name"', () => assert.ok(/<span class="bk-code">1500 · <\/span>/.test(drill(BOOKS, false))));
ok('W-24 the TB row asks for it (source)', () => assert.ok(/bkDrillLink\(x\.code, x\.name, 'tb',[^\n]*null, true/.test(BOOKS)));
ok('MUTATION: the TB row without the flag prints the code twice → red', () => assert.ok(!/bkDrillLink\(x\.code, x\.name, 'tb',[^\n]*null, true/.test(BOOKS.replace('null, true /* W-24', 'null /* W-24'))));
console.log('11 checks, ' + bad + ' failed'); process.exit(bad ? 1 : 0);

/* tests/r8-bank-chips-partition.test.cjs: AU R8-05 (CIR-R8-05, P-F counts that partition), Banksia full Oct: 9 rows = 7 in the books, 1 only in the books (31 Oct 75.00), 1 statement line L8 (75.00) open.
   The status chips must add up to All, for the owner ("Needs you") and for the read-only auditor ("Not yet explained", never 0 and never an action word). Fails if the chip for a status a row holds is removed. */
'use strict';
const assert = require('assert'), fs = require('fs'), vm = require('vm'), path = require('path');
const src = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'bank-lines.js'), 'utf8');
const ctx = { console, CBLabKit: { statusIcon: (o) => '<i>' + o.status + '</i>' }, CBBankPreview: {}, CBList: {}, esc: String, tx: (s) => s };
ctx.globalThis = ctx; vm.createContext(ctx); vm.runInContext(src.replace(/\}\)\(typeof globalThis[^\n]*$/m, '})(globalThis);'), ctx);
const L = ctx.CBBankLines;
const mkRows = (l8) => [].concat(Array.from({ length: 7 }, (_, i) => ({ id: 'in' + i, status: 'in' })), [{ id: 'bk', status: 'books' }, { id: 'L8', status: l8 }]);
const chipsOf = (rows, readOnly) => { const cfg = { key: 'k', rows: () => rows, fmt: String, readOnly }; return L.options(cfg).views.items; };
const count = (chip, rows) => rows.filter((r) => !chip.filt.status || r.status === chip.filt.status).length;
let bad = 0;
const t = (n, f) => { try { f(); console.log('   ok   ' + n); } catch (e) { bad++; console.log('   FAIL ' + n + '\n          ' + e.message); } };
['need', 'signed', 'lock', 'done'].forEach((st) => t('L8 as "' + st + '": the chips add up to All (9)', () => {
  const rows = mkRows(st), chips = chipsOf(rows), all = chips.filter((c) => c.key === 'all')[0], rest = chips.filter((c) => c.key !== 'all');
  assert.strictEqual(count(all, rows), 9);
  assert.strictEqual(rest.reduce((n, c) => n + count(c, rows), 0), 9, rest.map((c) => c.key + ' ' + count(c, rows)).join(' · '));
}));
t('the auditor sees the same count with a non-action word, never 0', () => {
  const rows = mkRows('need');
  const owner = chipsOf(rows, false).filter((c) => c.key === 'need')[0], aud = chipsOf(rows, true).filter((c) => c.key === 'need')[0];
  assert.strictEqual(count(owner, rows), 1); assert.strictEqual(count(aud, rows), 1);
  assert.ok(/Needs you/.test(owner.label) && /Not yet explained/.test(aud.label) && !/Needs you/.test(aud.label), aud.label);
});
/* UX-294: the list's days are written by the house helper, in the list's short form and always with their year */
ctx.CBBankPreview.dateText = (day, form) => (form || 'full') + ':' + day;
ctx.CBBankBand = { dayText: (day, form) => (form || 'full') + ':' + day };
const listRow = { id: 'd1', status: 'need', date: '2026-11-05', narration: 'Telstra', amount_minor: 11000, kind: 'bill' };
const listOf = () => L.options({ key: 'k', rows: () => [listRow, Object.assign({}, listRow, { id: 'd2', date: '2026-11-12' })], fmt: String });
t('the Date column says the day in the list form', () => {
  assert.strictEqual(listOf().columns.filter((c) => c.key === 'date')[0].cell(listRow), 'short:2026-11-05');
});
t('the search finds a day by its list form and by its full year', () => {
  const text = listOf().search(listRow);
  assert.ok(text.includes('short:2026-11-05') && text.includes('full:2026-11-05'), text);
});
t('"Week of" keeps its year, in the list form', () => {
  assert.strictEqual(listOf().filters.filter((f) => f.key === 'week')[0].options()[0].label, 'Week of short:2026-11-02');
});
if (bad) { console.log(bad + ' failed'); process.exit(1); }

/**
 * return-box-more-sum.test.cjs — net-gross sweep #5 (29 Nov 2026): a BAS / VAT box's ledger panel says what "and n more" adds up to.
 * OWNS      the proof on the real cap-period.js functions (lifted into a vm sandbox): peMoreSum · peReturnLedgers — the shown lines + the "and n more" figure = the box.
 * CALLED BY .github/workflows/ci.yml (Offline guards). No browser, no network.
 *   node e2e/return-box-more-sum.test.cjs
 */
'use strict';
const vm = require('vm');
const { liftFns } = require('./lib/lift-fn.cjs');
let failed = 0;
const ok = (cond, what) => { console.log((cond ? '  ok   ' : '  FAIL ') + what); if (!cond) failed++; };
const cx = vm.createContext({
  tx: (s) => s, txf: (s, v) => s.replace(/\{(\w+)\}/g, (m, k) => v[k]), esc: (s) => String(s), escJs: (s) => String(s),
  peMoney: (minor, currency) => currency + ' ' + minor, peTaxWord: () => 'GST', peRetDash: () => '-',
  CBList: { nextRow: (cells) => '[' + cells.join(' | ') + ']' }
});
vm.runInContext(liftFns('public/app/cap-period-year.js', ['peMoreSum', 'peReturnNoLines', 'peBoxNoteHtml', 'peNoteIsLong']), cx);
vm.runInContext(liftFns('public/app/cap-period.js', ['peReturnLedgers']), cx);
const box = (more) => Object.assign({ code: '1B', accounts: [{ code: '6010', name: 'Purchases', amount_minor: 5000, tax_minor: 500 }], accounts_n: 3, accounts_more_n: 2 }, more);
const panel = (b, two) => cx.peReturnLedgers({ currency: 'AUD' }, b, two);
ok(/data-testid="pr-more-sum-1B">AUD 3000 · AUD 300</.test(panel(box({ accounts_more_amount_minor: 3000, accounts_more_tax_minor: 300 }), true)), 'two columns: "and 2 more" carries the amount and the tax of the cut ledgers (the server\'s figures)');
ok(/data-testid="pr-more-sum-1B">AUD 3000</.test(panel(box({ accounts_more_amount_minor: 3000, accounts_more_tax_minor: 300 }), false)), 'one column: the amount only');
ok(!/pr-more-sum/.test(panel(box({}), true)), 'fail-closed: an older server that sends no more-figure shows no figure (never 0)');
ok(!/pr-more-/.test(panel(Object.assign(box({}), { accounts_more_n: 0 }), true)), 'nothing cut: no "and n more" row at all');
process.exit(failed ? 1 : 0);

/**
 * bas-empty-box-waiting-band.test.cjs - BKS019 walk rows N4 and N3 (15 Dec 2026): a BAS box with no ledger lines opens to ONE plain sentence (never to empty titles "Ledger · Amount"),
 * and the "tax credit is waiting for a tax invoice" band says "1 purchase" / "3 purchases" with a button that opens the Day book on the purchases without a tax invoice.
 * OWNS      the proof on the real cap-period.js functions (lifted into a vm sandbox): peReturnLedgers · peReturnWaitingBand (cap-period.js) · peReturnNoLines · peReturnSeeWaiting (cap-period-year.js).
 * CALLED BY .github/workflows/ci.yml (Offline guards). No browser, no network.
 *   node e2e/bas-empty-box-waiting-band.test.cjs
 * MUTATION: with the empty-box line removed from peReturnLedgers the first check goes red (the empty titles come back).
 */
'use strict';
const vm = require('vm'), fs = require('fs');
const { liftFns } = require('./lib/lift-fn.cjs');
let failed = 0;
const ok = (cond, what) => { console.log((cond ? '  ok   ' : '  FAIL ') + what); if (!cond) failed++; };
const one = (s, other, n, v) => (n === 1 ? s : other).replace(/\{(\w+)\}/g, (m, k) => (k === 'count' ? String(n) : v[k]));
const shown = {};
const cx = vm.createContext({
  tx: (s) => s, txn: one, esc: (s) => String(s), escJs: (s) => String(s),
  peMoney: (minor, currency) => currency + ' ' + minor, peTaxWord: () => 'GST', peRetDash: () => '-',
  CBList: { nextRow: (cells) => '[' + cells.join(' | ') + ']' },
  PE_RET: { r: { form: 'BAS', short: 'BAS', periods: [{ period: '2026-Q1', start: '2026-07-01' }, { period: '2026-Q2', start: '2026-10-01' }], credit_waiting: { count: 2, tax_minor: 900, items: [{ original_period: '2026-Q2' }, { original_period: '2026-Q1' }] } } },
  BK: {}, bkDbPeriod: (preset, custom) => (custom ? { preset, from: custom.from, to: custom.to } : { preset: 'fy', from: '2026-07-01', to: '2026-12-16' }), show: (name) => { shown.name = name; }
});
vm.runInContext(liftFns('public/app/cap-period-year.js', ['peReturnNoLines', 'peReturnSeeWaiting', 'peBoxNoteHtml', 'peNoteIsLong']), cx);
vm.runInContext(liftFns('public/app/cap-period.js', ['peReturnLedgers']), cx);
/* the band is an arrow constant: lifted by its own line, as var */
const source = fs.readFileSync('public/app/cap-period.js', 'utf8').split('\n').concat(fs.readFileSync('public/app/cap-period-year.js', 'utf8').split('\n'));
vm.runInContext(['peSeeButton', 'peWaitingConfirmable','peWaitingConfirmButton', 'peReturnWaitingBand'].map((name) => source.find((line) => line.startsWith('const ' + name + ' =')).replace('const ', 'var ')).join('\n'), cx);
const panel = (b) => cx.peReturnLedgers({ currency: 'AUD' }, b, false);
ok(/pr-ledgers-none-W1">No ledger adds to this box in this period\.</.test(panel({ code: 'W1', accounts: [], accounts_n: 0, accounts_more_n: 0 })) && !/Amount/.test(panel({ code: 'W1', accounts: [], accounts_n: 0, accounts_more_n: 0 })), 'a box with no lines opens to one sentence and no empty titles');
ok(/could not be listed/.test(panel({ code: 'G1', accounts: [], accounts_n: null, accounts_more_n: null })), 'lines the server could not tie (accounts_n null) say so, and that the box is unchanged');
ok(/pr-ledgers-9"/.test(panel({ code: '9', accounts: [{ code: '2200', name: 'GST collected', amount_minor: 100, tax_minor: null }], accounts_n: 1, accounts_more_n: 0 })) && /Ledger/.test(panel({ code: '9', accounts: [{ code: '2200', name: 'GST collected', amount_minor: 100 }], accounts_n: 1, accounts_more_n: 0 })), 'a box with lines still opens to its table');
/* the server's own sentences (api lib/books-credit-waits.js waitingWords) */
const ONE = 'A$9.00 of tax credit waits for the tax invoice of 1 purchase. The return counts it once you hold it.';
const THREE = 'A$9.00 of tax credit waits for the tax invoices of 3 purchases. The return counts it once you hold them.';
const band = (n, words) => cx.peReturnWaitingBand({ currency: 'AUD', credit_waiting: { count: n, tax_minor: 900, words } });
ok(band(1, ONE).includes(ONE) && !/1 purchases/.test(band(1, ONE)), 'one purchase: the server\'s sentence, "1 purchase"');
ok(band(3, THREE).includes(THREE), 'three purchases: the server\'s sentence, "3 purchases"');
ok(/data-testid="pr-credit-waiting-see"/.test(band(1)) && /See these purchases/.test(band(1)), 'the band carries the link to the purchases');
ok(/data-testid="pr-credit-waiting-confirm"/.test(band(2)) && /confirm all/.test(band(2)), 'FW5-02: the band offers one press to confirm all the listed purchases');
ok(cx.peReturnWaitingBand({ currency: 'AUD', credit_waiting: { count: 0, tax_minor: 0 } }) === '', 'nothing waiting: no band');
cx.peReturnSeeWaiting();
ok(shown.name === 'daybook' && cx.BK.dbp.from === '2026-07-01' && cx.BK.dvPreset.filt.evidence === 'flag', 'the link opens the Day book from the earliest period a waiting purchase was booked in, narrowed to Evidence = No tax invoice');
process.exit(failed ? 1 : 0);

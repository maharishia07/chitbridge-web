'use strict';
// @type: unit
/**
 * g1-tax-registration.test.cjs - G1 (Task-17 re-score 4 Dec 2026): a shop that said "not registered" gets no tax words; one web reader decides.
 *
 * OWNS      the proof of CBTaxReg (app/tax-registration.js): registered true / false / unknown (never said, failed read, no flag), one shared read, a failure not remembered;
 *           the How we are doing tiles both ways (registered keeps "Income, tax out" and "tax in", not registered says "Income" and no tax note, unknown keeps the words);
 *           and the GUARD: every app file that paints a listed tax word either asks CBTaxReg or is named in PENDING (the screens still to move; the list may only shrink).
 * CALLED BY ci.yml (QA gate, beside w3-01-register-keeps-typing); by hand: node e2e/g1-tax-registration.test.cjs
 * FLOW      vm: load tax-registration.js with a fake api; extract the overview tile functions and run them on the walk's own answer (income 12,000.00); scan public/app for the listed words
 * CARD      28-platform-and-operations/country-setup
 */
const fs = require('fs'), path = require('path'), vm = require('vm');
const appDir = path.join(__dirname, '..', 'public', 'app');
const read = (file) => fs.readFileSync(path.join(appDir, file), 'utf8');
let failures = 0;
const check = (ok, message) => { console.log((ok ? '  ok ' : '  FAIL ') + message); if (!ok) failures++; };

(async () => {
  /* the reader */
  let reply = { tax: { registered: false } }, calls = 0, fail = false;
  const box = { Promise, Date, console, api: async () => { calls++; if (fail) throw new Error('403'); return reply; } };
  box.window = box;
  vm.createContext(box);
  vm.runInContext(read('tax-registration.js'), box);
  const T = box.CBTaxReg;
  check((await T.read()) === false && T.showsTaxWords(false) === false, 'the owner said not registered: false, no tax words');
  await T.read(); await T.read();
  check(calls === 1, 'three reads in a minute are one call to the server');
  T.reset(); reply = { tax: { registered: true } };
  check((await T.read()) === true && T.showsTaxWords(true) === true, 'registered: true, tax words kept');
  T.reset(); reply = { tax: {} };
  check((await T.read()) === null && T.showsTaxWords(null) === true, 'never said: null, tax words kept (the safe side)');
  T.reset(); fail = true; calls = 0;
  check((await T.read()) === null, 'a failed read answers unknown');
  fail = false; reply = { tax: { registered: false } };
  check((await T.read()) === false && calls === 2, 'a failed read is not remembered: the next ask reads again');

  /* the How we are doing tiles, both ways, on the walk's own figure (income 12,000.00 through a journal) */
  const src = read('cap-books-overview.js');
  const take = (name) => { const m = new RegExp('(?:async )?function ' + name + '\\([^)]*\\) \\{[\\s\\S]*?\\n\\}\\n').exec(src); if (!m) throw new Error('missing ' + name); return m[0]; };
  const names = ['ovTaxFree', 'ovNote', 'ovTile', 'ovTiles', 'ovChange', 'ovSplitNote', 'ovAmountSaid', 'ovHeldNote', 'ovAheadNote', 'ovCashWide', 'ovMoney'];
  const tiles = { OVERVIEW: { reg: null, answer: { currency: 'INR' } }, CBTaxReg: T, esc: (t) => String(t), tx: (t) => t, bkSoldLabel: () => 'Sales', bkSoldLabelFrom: () => 'Sales', bkMoney: (m) => String(m / 100), bkChangePct: () => '', bkSharePct: () => '', OV_CODES: {}, ovChange: null, ovDeps: () => ({}), MC: { basisWords: (kind) => (kind === 'sold' ? 'tax in' : kind === 'income' ? 'tax out' : ''), withBasis: (label, kind) => label + (kind === 'income' ? ', tax out' : '') } }; /* the G3 basis helper, as mis-charts.js words it */
  vm.createContext(tiles);
  vm.runInContext(names.map(take).join('\n'), tiles);
  const answer = { period: { word: 'ytd' }, sales: { minor: 1200000 }, income: { minor: 1200000 }, profit: { minor: 1200000 }, currency: 'INR' };
  const htmlFor = (reg) => { tiles.OVERVIEW.reg = reg; return vm.runInContext('ovTiles(' + JSON.stringify(answer) + ')', tiles); };
  const notRegistered = htmlFor(false), registered = htmlFor(true), unknown = htmlFor(null);
  check(!/tax out|tax in/i.test(notRegistered) && /Income/.test(notRegistered), 'not registered: the income tile says Income, no "tax out", no "tax in" note');
  check(/Income, tax out/.test(registered) && /tax in/.test(registered), 'registered: "Income, tax out" and the sales note "tax in" stay');
  check(/Income, tax out/.test(unknown) && /tax in/.test(unknown), 'unknown: the tax words stay');
  check(!/Sales by month, tax in/.test(vm.runInContext('(OVERVIEW.reg = false, ovTaxFree("Sales by month, tax in"))', tiles)), 'a chart title drops ", tax in" for a not-registered shop');

  /* ACC-577: what a customer paid ahead is said under the figure, by the sheet's row name; an answer without it (an older api) says nothing */
  const ahead = vm.runInContext('ovAheadNote(' + JSON.stringify({ minor: 2310000, ahead_minor: 90000, ahead_name: 'Customer deposits' }) + ')', tiles);
  check(ahead === 'Customer deposits 900' && vm.runInContext('ovAheadNote({ minor: 2220000 })', tiles) === '', 'the paid-ahead note: ' + ahead);

  /* the Returns tab (NW-15 / CW-06), both ways: India not registered says "no return to lodge", registered and unknown keep the GSTR rail */
  const fsrc = read('cap-finance-returns.js');
  const frPaintSrc = /function frPaintUnregistered\(node\) \{[\s\S]*?\n\}\n/.exec(fsrc)[0] + /function frPaint\(\) \{[\s\S]*?\n\}\n/.exec(fsrc)[0];
  const paintFor = (reg) => {
    const node = { innerHTML: '', className: '' };
    const ctx = { RETURNS_TAB: { state: 'ready', code: 'IN', pack: { id: 'IN', name: 'India' }, reg }, CBTaxReg: T, document: { getElementById: () => node }, esc: (t) => String(t), tx: (t) => t, txf: (t, v) => t.replace('{tax}', v.tax), packWord: () => 'GST', packRegForm: () => ({ railReturn: true }), frPaintRail: (n) => { n.innerHTML = 'RAIL GSTR-1 and GSTR-3B'; }, frCard: (h) => h };
    vm.createContext(ctx); vm.runInContext(frPaintSrc + '\nfrPaint();', ctx);
    return node.innerHTML;
  };
  check(/not registered for GST, so there is no return to lodge/.test(paintFor(false)) && !/GSTR/.test(paintFor(false)), 'Returns tab, IN not registered: the no-return words, no GSTR files');
  check(/RAIL GSTR/.test(paintFor(true)) && /RAIL GSTR/.test(paintFor(null)), 'Returns tab, IN registered or unknown: the GSTR rail as before');

  /* THE GUARD: a listed tax word in an app file needs CBTaxReg beside it, or the file is named here (to move) */
  const WORDS = ['Income, tax out', 'If zero, why', 'GSTR-1 and GSTR-3B'];
  const PENDING = {
    'cap-standards.js': 'exempt: the standards page documents the rule, it is not a shop screen'
  };
  const code = (f) => read(f).replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, ''); /* comments do not paint */
  const painters = fs.readdirSync(appDir).filter((f) => f.endsWith('.js') && !/^strings-/.test(f)).filter((f) => WORDS.some((w) => code(f).includes(w)));
  const stray = painters.filter((f) => !read(f).includes('CBTaxReg') && !PENDING[f]);
  check(stray.length === 0, 'no app file paints a listed tax word without CBTaxReg or a PENDING row (found: ' + stray.join(', ') + ')');
  const stale = Object.keys(PENDING).filter((f) => read(f).includes('CBTaxReg'));
  check(stale.length === 0, 'a PENDING file that now asks CBTaxReg is taken off the list (found: ' + stale.join(', ') + ')');
  process.exit(failures ? 1 : 0);
})();

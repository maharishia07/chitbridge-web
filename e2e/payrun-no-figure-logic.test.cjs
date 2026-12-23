'use strict';
// @type: unit
/**
 * payrun-no-figure-logic.test.cjs - payroll build S04 (23 Dec 2026): the Pay run screen paints what the server sent and works nothing out.
 * CARD 17-people-employees-hr-and-payroll/payroll-wage-advances-payslip-pay
 *   1 SOURCE: public/app/cap-payrun.js does no arithmetic on a figure (no + - * / % on a *_minor value, no Math., no parseFloat) and moves money only through CBMoney.toMajor.
 *   2 PAINTING (the real file in a vm, stand-in money unit): HAND CASE 10 as the server sends it (Jun Abara 326923/68200/39231/258723, Kit Lowen 224200/57400/26904/166800, Mel Soren 200000/30000/24000/170000,
 *     totals 751123/155600/90135/595523 = 7,511.23 / 1,556.00 / 901.35 / 5,955.23) shows exactly those figures and no other number; a refused line shows the server's sentence and code, no figure; no totals says so in words.
 *   3 FLAG: the button is drawn only when flags.payroll_suite is 'on' (a missing flag, 'off' and a failed policy read draw nothing).
 *   4 UNDO: a source that adds two figures (the old "sum it here" shortcut) fails check 1.
 *   node e2e/payrun-no-figure-logic.test.cjs   (CI only)
 */
const fs = require('fs'), vm = require('vm'), path = require('path'), assert = require('assert');
const FILE = path.join(__dirname, '..', 'public', 'app', 'cap-payrun.js');
const src = fs.readFileSync(FILE, 'utf8');

/** the lines of a source that do arithmetic on a figure (a *_minor value beside an operator, a Math call, parseFloat, a Number() of a figure) */
const arithmetic = (text) => text.split('\n').map((line, at) => [line.replace(/\/\*.*?\*\//g, '').replace(/'[^']*'/g, "''"), at + 1])
  .filter(([line]) => /_minor\s*[-+*/%]|[-+*/%]\s*[a-z_.]*_minor|Math\.|parseFloat|Number\(\s*[a-z_.]*_minor/.test(line.replace(/^\s*\*.*/, ''))).map(([, at]) => at);
assert.deepStrictEqual(arithmetic(src), [], 'cap-payrun.js does arithmetic on a figure at line(s) ' + arithmetic(src).join(','));
assert.ok(/CBMoney\.toMajor\(minor, cur\)/.test(src), 'money moves through the one unit');
assert.ok(arithmetic('var net = line.gross_minor - line.withheld_minor;').length === 1, 'UNDO: the sum-it-here shortcut is caught');
assert.ok(arithmetic('var total = a.gross_minor + b.gross_minor;').length === 1, 'UNDO: adding two figures is caught');

function load() {
  const root = { document: { getElementById: () => null }, CBEmployees: { inPlace: {} }, tx: (t) => t, esc: (t) => String(t), CBMoney: { toMajor: (minor) => minor / 100 }, fmtMoney: (major, cur) => cur + ' ' + major.toFixed(2) };
  root.window = root;
  vm.runInNewContext(src, root, { filename: 'cap-payrun.js' });
  return root;
}
const root = load();
const LINES = [
  { person_id: 'a', gross_minor: 326923, withheld_minor: 68200, super_minor: 39231, net_minor: 258723 },
  { person_id: 'b', gross_minor: 224200, withheld_minor: 57400, super_minor: 26904, net_minor: 166800 },
  { person_id: 'c', gross_minor: 200000, withheld_minor: 30000, super_minor: 24000, net_minor: 170000 }
];
const WANT = [['AUD 3269.23', 'AUD 682.00', 'AUD 392.31', 'AUD 2587.23'], ['AUD 2242.00', 'AUD 574.00', 'AUD 269.04', 'AUD 1668.00'], ['AUD 2000.00', 'AUD 300.00', 'AUD 240.00', 'AUD 1700.00']];
LINES.forEach((line, at) => {
  const html = root.CBPayRun.lineHtml(line, 'AUD');
  WANT[at].forEach((figure) => assert.ok(html.indexOf(figure) >= 0, 'line ' + at + ' shows ' + figure + ': ' + html));
  assert.strictEqual((html.match(/AUD [\d.]+/g) || []).length, 4, 'line ' + at + ' shows four figures and no other');
});
const totals = root.CBPayRun.totalsHtml({ by_currency: [{ currency: 'AUD', n: 3, gross_minor: 751123, withheld_minor: 155600, super_minor: 90135, net_minor: 595523 }] });
['AUD 7511.23', 'AUD 1556.00', 'AUD 901.35', 'AUD 5955.23'].forEach((figure) => assert.ok(totals.indexOf(figure) >= 0, 'totals show ' + figure + ': ' + totals));
const refused = root.CBPayRun.lineHtml({ person_id: 'd', refused: { code: 'PAY_CALC_NO_PAY', reason: 'No pay details are kept for this person.' } }, 'AUD');
assert.ok(/data-cb-error-code="PAY_CALC_NO_PAY"/.test(refused) && /No pay details are kept/.test(refused) && !/AUD [\d.]+/.test(refused), 'a refused line shows the server sentence and code, no figure');
assert.ok(/every line is worked out/.test(root.CBPayRun.totalsHtml(null)), 'no totals is said in words');
assert.strictEqual(root.CBPayRun.lineHtml(LINES[0], ''), root.CBPayRun.lineHtml(LINES[0], '').replace(/AUD [\d.]+/g, '\u2014'), 'no currency: a dash, never a minor-unit number as a major one');
assert.ok(!/326923/.test(root.CBPayRun.lineHtml(LINES[0], '')), 'a minor-unit figure is never painted');

/** the button is drawn only for an explicit 'on' */
function barFor(answer, fail) {
  const r = load();
  let inserted = 0;
  const node = { insertAdjacentHTML() { inserted++; } };
  r.CBEmployees.inPlace = { call: () => (fail ? Promise.reject(new Error('x')) : Promise.resolve(answer)), actRow: () => '<button id="emp_payrun"></button>' };
  r.CBPayRun.bar(node);
  return new Promise((resolve) => setTimeout(() => resolve(inserted), 10));
}
(async () => {
  assert.strictEqual(await barFor({ flags: { payroll_suite: 'on' } }), 1, 'on: the button is drawn');
  assert.strictEqual(await barFor({ flags: { payroll_suite: 'off' } }), 0, 'off: nothing');
  assert.strictEqual(await barFor({ flags: {} }), 0, 'missing: nothing');
  assert.strictEqual(await barFor({}), 0, 'no flags: nothing');
  assert.strictEqual(await barFor(null, true), 0, 'a failed policy read: nothing');
  console.log('payrun-no-figure-logic: ok');
})().catch((err) => { console.log('FAIL ' + err.message); process.exit(1); });
